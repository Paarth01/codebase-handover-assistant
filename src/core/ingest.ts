// Index stages of 04 section 3.4: file inventory (FR-02, SEC-03), Java symbol chunks (FR-03), line windows (FR-05)
// and identifier tokens for full-text search (FR-06). Content comes from the git object store, never the work tree.
// The embedding stage, the only one that sends anything off the machine, is embed.ts. indexSnapshot runs every stage
// in order for both front ends (FR-50).
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { setImmediate as yieldToLoop, setTimeout as nextTurn } from 'node:timers/promises';
import { Language, Parser, Query, type Node, type Tree } from 'web-tree-sitter';
import { analyse } from './analysis';
import { ChaError, isFullSha, prefixVersion, safeRelPath, wildcardMatch, type Config } from './config';
import { embedChunks } from './embed';
import { blobReader, commitTimeMs, lsTree, repoRoot, resolveCommit, type TreeEntry } from './git';
import { mine } from './gitmine';
import { gate, redact, type Policy } from './redact';
import {
  acceptNotice, assertFtsInSync, getSnapshot, insertChunks, insertFiles, lockDatabase, open, setStats, setStatus, upsertSnapshot, type ChunkRow, type Database,
  type FileRow, type RepoRow, type SkipReason, type Visibility,
} from './store';

// Code constants (04 section 8.6; all proposed).
const MAX_FILE_BYTES = 1_000_000;
const BINARY_SNIFF_BYTES = 8_192;
const MAX_LINE_CHARS = 5_000;
const MAX_SYMBOL_LINES = 150;
const WINDOW_LINES = 60;
const WINDOW_STEP = 50;
const BATCH_ROWS = 500;

let ready: Promise<void> | undefined;

/** Loads the web-tree-sitter runtime once per process. The caller passes the .wasm path (04 R9). */
export function initParser(runtimeWasm: string): Promise<void> {
  ready ??= Parser.init({ locateFile: () => runtimeWasm });
  return ready;
}

const PROBES = [
  {
    lang: 'java',
    file: 'tree-sitter-java.wasm',
    query: '(method_declaration name: (identifier) @name) @method',
    source: 'class A {\n  void findOwnerById() {}\n  int count() { return 0; }\n}\n',
  },
  {
    lang: 'python',
    file: 'tree-sitter-python.wasm',
    query: '(function_definition name: (identifier) @name) @function',
    source: 'def get_user_name(uid):\n    return uid\n\nclass B:\n    def save(self):\n        pass\n',
  },
] as const;

/**
 * W0 spike 2 (TQ-12, TC-138): the runtime and both vendored grammars load, and a symbol query returns
 * names with zero-based rows. Kept as a permanent smoke test. Parser, tree and query live on the WASM
 * heap, so they are freed explicitly even when parsing fails.
 */
export async function treeSitterProbe(runtimeWasm: string, grammarDir: string) {
  await initParser(runtimeWasm);
  const results = [];
  for (const p of PROBES) {
    const language = await Language.load(join(grammarDir, p.file));
    const parser = new Parser();
    const query = new Query(language, p.query);
    let tree: Tree | null = null;
    try {
      parser.setLanguage(language);
      tree = parser.parse(p.source);
      if (!tree) throw new Error(`tree-sitter returned no tree for ${p.lang}`);
      const names = query
        .captures(tree.rootNode)
        .filter((c) => c.name === 'name')
        .map((c) => ({ name: c.node.text, row: c.node.startPosition.row }));
      results.push({ lang: p.lang, abi: language.abiVersion, names });
    } finally {
      tree?.delete();
      query.delete();
      parser.delete();
    }
  }
  return results;
}

// ---------------------------------------------------------------------------------------------------------------
// Text helpers (04 section 3.4.2). validator.ts reads files with the same decode() and splitLines().

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** UTF-8, or Latin-1 when that fails (every byte maps to a character); a leading UTF-8 byte-order mark is dropped. */
export function decode(bytes: Uint8Array): string {
  const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try {
    return utf8.decode(body);
  } catch {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('latin1');
  }
}

/** Lines as git and editors count them: split on \n only, one trailing \r removed per line, no element after a final \n. */
export function splitLines(text: string): string[] {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines.map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
}

// ---------------------------------------------------------------------------------------------------------------
// Inventory (04 section 3.4.2, FR-02, SEC-03)

const LANGUAGES: Record<string, string> = { '.java': 'java', '.py': 'python', '.cbl': 'cobol', '.cob': 'cobol', '.cpy': 'cobol' };

/** Language from the file extension; other files are labelled by their extension, or `text` without one. */
export function languageOf(path: string): string {
  const ext = posix.extname(path).toLowerCase();
  return LANGUAGES[ext] ?? (ext.slice(1) || 'text');
}

/**
 * The first folder below the module root. A file outside the root, or directly in it, takes its top-level folder;
 * a file at the repository root is `(root)`.
 */
export function moduleOf(path: string, moduleRoot: string): string {
  const root = moduleRoot.replace(/\/+$/, '');
  const below = root === '' ? path : path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined;
  if (below?.includes('/')) return below.slice(0, below.indexOf('/'));
  return path.includes('/') ? path.slice(0, path.indexOf('/')) : '(root)';
}

/** DD-12: a path is under the index prefix when the prefix is empty, or names the path or one of its folders. */
export function underPrefix(path: string, indexPrefix: string): boolean {
  const prefix = indexPrefix.replace(/\/+$/, '');
  return prefix === '' || path === prefix || path.startsWith(`${prefix}/`);
}

// Control characters and `"` (DD-06). U+FFFD marks a file name that was not UTF-8 and cannot be read back (git.ts lsTree).
const UNSAFE_PATH = /[\u0000-\u001f\u007f-\u009f"\ufffd]/;

/**
 * The skip rules that need no content, in the order of 04 section 3.4.2. A path the validator cannot cite (a backslash,
 * a drive prefix, a `.`, `..` or empty segment: safeRelPath) is unsafe too, so every chunk sent can be cited (FR-21).
 * SEC-03's `.env*` and `*.pem` apply to every path segment and ignore case, so a `.env/` folder and `KEY.PEM` are excluded
 * too; so is `.mailmap`, whose names and e-mails never go to a model (SEC-13; mining reads it from the SHA, not the index).
 * ponytail: other files can hold names too (AUTHORS, `@author` tags), which SEC-13 leaves out of scope.
 */
export function pathSkip(e: TreeEntry, vendorPatterns: string[]): SkipReason | null {
  if (e.type !== 'blob' || (e.mode !== '100644' && e.mode !== '100755')) return 'not_regular';
  if (UNSAFE_PATH.test(e.path) || !safeRelPath(e.path)) return 'unsafe_path';
  if (e.path.toLowerCase().split('/').some((s) => s.startsWith('.env') || s.endsWith('.pem') || s === '.mailmap')) return 'secret_path';
  if ((e.size ?? 0) > MAX_FILE_BYTES) return 'too_large';
  if (vendorPatterns.some((p) => wildcardMatch(p, e.path))) return 'vendored';
  return null;
}

/** What a stage needs from the index run; IndexContext (below) is a superset. */
export interface StageContext {
  db: Database;
  snapshot: RepoRow;
  root: string;
  config: Pick<Config, 'moduleRoot' | 'indexPrefix' | 'vendorPatterns'>;
  stats: Record<string, unknown>;
  signal?: AbortSignal; // Cancel: checked at every batch boundary (04 section 3.4.6)
  progress?: (fraction: number) => void; // the running stage's share done, 0-1; set by runStages
}

const cancelled = () => new ChaError('cancelled', 'cancelled', 'Indexing was cancelled; a re-run resumes.');

/**
 * A batch boundary (04 sections 3.4.6 and 3.4.7; CHA-83): Cancel stops here, outside any transaction, and the stage reports
 * its share done. ponytail: no explicit yield here; the file loops yield on each blob read (a cat-file stdout event). Add
 * `await yieldToLoop()` in the callers if TC-125 ever flags inventory or chunk.
 */
function boundary(ctx: Pick<StageContext, 'signal' | 'progress'>, done: number, total: number): void {
  if (ctx.signal?.aborted) throw cancelled();
  ctx.progress?.(done / total);
}

/** A file the chunk stage reads: not skipped and under the index prefix. */
export interface IndexedFile { id: number; path: string; language: string }

/**
 * Inventory stage: one `files` row per entry tracked at the SHA, with skip reason, language, line count, module and
 * index-prefix flag (DD-12: files outside the prefix keep their row for git mining). Returns the files to chunk.
 * ponytail: every kept blob is read here (content skip rules, line count) and again by chunkFiles; merge the two
 * stages if read time ever matters.
 */
export async function inventory(ctx: StageContext): Promise<IndexedFile[]> {
  const { db, snapshot, root, config, stats } = ctx;
  const rows: FileRow[] = [];
  const reader = blobReader(root);
  try {
    const entries = await lsTree(root, snapshot.sha);
    for (const [k, e] of entries.entries()) {
      let skip = pathSkip(e, config.vendorPatterns);
      let lineCount: number | null = null;
      if (!skip) {
        const blob = await reader.read(snapshot.sha, e.path);
        const lines = blob.subarray(0, BINARY_SNIFF_BYTES).includes(0) ? undefined : splitLines(decode(blob));
        if (!lines) skip = 'binary';
        else if (lines.some((l) => l.length > MAX_LINE_CHARS)) skip = 'long_lines';
        else lineCount = lines.length;
      }
      rows.push({
        path: e.path, module: moduleOf(e.path, config.moduleRoot), language: languageOf(e.path), size_bytes: e.size ?? 0,
        line_count: lineCount, skip_reason: skip, in_index_prefix: underPrefix(e.path, config.indexPrefix) ? 1 : 0,
      });
      boundary(ctx, k + 1, entries.length);
    }
  } finally {
    reader.close();
  }
  const ids = new Map<string, number>();
  for (let i = 0; i < rows.length; i += BATCH_ROWS) {
    for (const [path, id] of insertFiles(db, snapshot.id, rows.slice(i, i + BATCH_ROWS))) ids.set(path, id);
    await yieldToLoop();
  }
  const skipped: Partial<Record<SkipReason, number>> = {};
  for (const r of rows) if (r.skip_reason) skipped[r.skip_reason] = (skipped[r.skip_reason] ?? 0) + 1;
  const kept = rows.filter((r) => r.skip_reason === null);
  Object.assign(stats, { files: rows.length, files_skipped: skipped, outside_index_prefix: kept.filter((r) => !r.in_index_prefix).length });
  return kept.filter((r) => r.in_index_prefix).map((r) => ({ id: ids.get(r.path)!, path: r.path, language: r.language ?? 'text' }));
}

// ---------------------------------------------------------------------------------------------------------------
// Chunking (04 section 3.4.3, R1-R8)

/** Lines are 1-based and inclusive (R8). */
export interface Span { kind: 'symbol' | 'window'; symbol: string | null; start: number; end: number }

// Node types checked against the vendored tree-sitter-java 0.23.5 grammar at W1 (R2).
const TYPES = new Set(['class_declaration', 'interface_declaration', 'enum_declaration', 'record_declaration', 'annotation_type_declaration']);
const MEMBERS = new Set(['method_declaration', 'constructor_declaration', 'compact_constructor_declaration']);
const COMMENTS = new Set(['line_comment', 'block_comment']);

/** R8 start line, moved up over directly preceding comments (R4): no blank line between, each on its own line. */
function firstLine(node: Node): number {
  let row = node.startPosition.row;
  for (let c = node.previousSibling; c && COMMENTS.has(c.type); c = c.previousSibling) {
    if (c.endPosition.row < row - 1) break; // a blank line between
    if (c.previousSibling && c.previousSibling.endPosition.row === c.startPosition.row) break; // trails code on its line
    row = c.startPosition.row;
  }
  return row + 1;
}

/** R8 end line: a node that ends at a line break (column 0) ends on the line before. */
const lastLine = (node: Node): number => (node.endPosition.column === 0 ? node.endPosition.row : node.endPosition.row + 1);

const symbolSpan = (node: Node): Span =>
  ({ kind: 'symbol', symbol: node.childForFieldName('name')?.text ?? null, start: firstLine(node), end: lastLine(node) });

/**
 * Symbol spans of a Java file that parsed without errors (R2-R4), in document order. A member chunk is a method or
 * constructor with its comments. A type chunk runs from the type's first line (its comments included) to the line
 * before its first member or nested type (R3). Only type bodies are walked, so classes inside method bodies or field
 * initialisers stay inside their enclosing chunk.
 */
export function javaSymbols(root: Node): Span[] {
  const out: Span[] = [];
  const visit = (container: Node) => {
    for (const node of container.namedChildren) {
      if (node.type === 'enum_body_declarations') visit(node); // an enum's members sit one level below its body
      else if (MEMBERS.has(node.type)) out.push(symbolSpan(node));
      else if (TYPES.has(node.type)) {
        const type = symbolSpan(node);
        out.push(type);
        const first = out.length;
        const body = node.childForFieldName('body');
        if (body) visit(body);
        if (out.length > first) type.end = out[first]!.start - 1;
        if (type.end < type.start) out.splice(first - 1, 1); // the first member starts on the type's first line
      }
    }
  };
  visit(root);
  return out;
}

/** R6: windows of 60 lines, starting every 50 lines; the last one ends at `end`. */
export function windows(start: number, end: number): Span[] {
  const out: Span[] = [];
  for (let s = start; ; s += WINDOW_STEP) {
    const e = Math.min(s + WINDOW_LINES - 1, end);
    out.push({ kind: 'window', symbol: null, start: s, end: e });
    if (e === end) return out;
  }
}

/**
 * The chunks of one file from its symbol spans (none for other languages and for parse errors): R5 replaces a symbol
 * over 150 lines with windows over the same range; R7 windows every maximal run of lines outside all symbols that holds
 * a non-blank line, trimmed of blank lines at both ends; then the coverage assertion. One chunk per (kind, start, end),
 * the first one kept, sorted by start, end and kind.
 */
export function chunkSpans(lines: string[], symbols: Span[]): Span[] {
  const blank = (line: number) => lines[line - 1]!.trim() === '';
  const inSymbol = new Uint8Array(lines.length + 2);
  const spans: Span[] = [];
  for (const s of symbols) {
    inSymbol.fill(1, s.start, s.end + 1);
    spans.push(...(s.end - s.start + 1 > MAX_SYMBOL_LINES ? windows(s.start, s.end) : [s]));
  }
  for (let line = 1; line <= lines.length; line++) {
    if (inSymbol[line] || blank(line)) continue;
    let runEnd = line;
    while (runEnd < lines.length && !inSymbol[runEnd + 1]) runEnd++;
    let end = runEnd;
    while (blank(end)) end--;
    spans.push(...windows(line, end));
    line = runEnd;
  }
  const seen = new Set<string>();
  const out: Span[] = [];
  for (const s of spans) {
    const key = `${s.kind}:${s.start}:${s.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  out.sort((a, b) => a.start - b.start || a.end - b.end || a.kind.localeCompare(b.kind));
  const covered = new Uint8Array(lines.length + 2);
  for (const s of out) covered.fill(1, s.start, s.end + 1);
  for (let line = 1; line <= lines.length; line++) {
    if (!covered[line] && !blank(line)) throw new Error(`Coverage check failed: line ${line} lies in no chunk (R7)`);
  }
  return out;
}

let java: Promise<Parser> | undefined;

/** One Java parser per process; the .wasm paths come from the front end (R9), so parsing never needs the network. */
function javaParser(runtimeWasm: string, grammarDir: string): Promise<Parser> {
  java ??= (async () => {
    await initParser(runtimeWasm);
    const parser = new Parser();
    parser.setLanguage(await Language.load(join(grammarDir, 'tree-sitter-java.wasm')));
    return parser;
  })();
  return java;
}

/** Symbol spans for one file; [] (so line windows only) for other languages and for a parse with errors (R1). */
async function symbolsOf(text: string, language: string, wasm: WasmPaths): Promise<{ symbols: Span[]; parseError: boolean }> {
  if (language !== 'java') return { symbols: [], parseError: false }; // Python stays on windows at baseline (07 rung 5, CHA-54)
  const tree = (await javaParser(wasm.runtimeWasm, wasm.grammarDir)).parse(text);
  try {
    if (!tree || tree.rootNode.hasError) return { symbols: [], parseError: true };
    return { symbols: javaSymbols(tree.rootNode), parseError: false };
  } finally {
    tree?.delete();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Identifier tokens and the MATCH builder (04 section 3.4.4, FR-06)

const IDENT = /[A-Za-z_][A-Za-z0-9_]*/g;
const PART = /[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+/g;

/** findOwnerById -> "find owner by id findownerbyid"; get_user_name -> "get user name getusername" */
export function splitIdentifiers(text: string): string {
  const out: string[] = [];
  for (const ident of text.match(IDENT) ?? []) {
    const parts = (ident.match(PART) ?? []).map((p) => p.toLowerCase());
    if (parts.length > 1) out.push(...parts, parts.join(''));
  }
  return out.join(' ');
}

/** chunks_fts.tokens: identifier sub-tokens of path, symbol and text, plus the path's segments. */
export function ftsTokens(path: string, symbol: string | null, text: string): string {
  return `${splitIdentifiers(`${path} ${symbol ?? ''} ${text}`)} ${path.split('/').join(' ')}`.trim();
}

// Question words with no meaning in code (proposed).
const STOP_WORDS = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'from', 'how', 'i',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'what', 'when', 'where', 'which', 'who', 'why', 'with']);

/**
 * The FTS5 MATCH string for a question: identifier sub-tokens plus lower-case words, minus stop words, keeping only
 * [a-z0-9] tokens, de-duplicated and sorted, each in double quotes, joined with OR (store.ftsSearch binds it). No other
 * character of the question reaches MATCH, so no FTS5 syntax can be injected. Empty when no token is left: retrieval
 * then uses the vector list alone (04 section 3.7).
 */
export function ftsQuery(question: string): string {
  const words = `${splitIdentifiers(question)} ${question.toLowerCase()}`.split(/[^a-z0-9]+/);
  return [...new Set(words.filter((w) => w !== '' && !STOP_WORDS.has(w)))].sort().map((w) => `"${w}"`).join(' OR ');
}

// ---------------------------------------------------------------------------------------------------------------
// Chunk stage

export interface WasmPaths { runtimeWasm: string; grammarDir: string }

// ponytail: placeholders already in the source are subtracted, so only redaction's own count; one swallowed by a redacted
// range is then missed. Have redact() return its ranges if audit figures need that case.
const placeholders = (text: string) => text.split('[REDACTED:').length - 1;

/**
 * Chunk stage (FR-03, FR-05, FR-06; 04 sections 3.4.3, 3.4.4 and 4.3). Each file is parsed from its raw text and
 * redacted whole, once, with its path (SEC-03, 04 section 3.9.2); chunk text is the redacted lines (DD-09), and
 * `redactions` counts the placeholders redaction added to it. Rows go through store.insertChunks in batches of 500
 * with their FTS tokens, and the stage ends with the chunks/chunks_fts sync assertion.
 */
export async function chunkFiles(ctx: Omit<StageContext, 'config'>, files: IndexedFile[], wasm: WasmPaths): Promise<void> {
  const { db, snapshot, root, stats } = ctx;
  const counts = { symbol: 0, window: 0, parse_errors: 0 };
  const pending: ChunkRow[] = [];
  const reader = blobReader(root);
  try {
    for (const [k, f] of files.entries()) {
      const text = decode(await reader.read(snapshot.sha, f.path));
      const lines = splitLines(text);
      const redacted = splitLines((await redact(text, f.path)).text);
      if (redacted.length !== lines.length) throw new Error(`Redaction changed the line count of ${f.path}`);
      const { symbols, parseError } = await symbolsOf(text, f.language, wasm);
      if (parseError) counts.parse_errors++;
      for (const s of chunkSpans(lines, symbols)) {
        const chunkText = redacted.slice(s.start - 1, s.end).join('\n');
        const added = placeholders(chunkText) - placeholders(lines.slice(s.start - 1, s.end).join('\n'));
        counts[s.kind]++;
        pending.push({
          file_id: f.id, path: f.path, kind: s.kind, symbol: s.symbol, language: f.language, start_line: s.start, end_line: s.end,
          text: chunkText, redactions: Math.max(0, added), tokens: ftsTokens(f.path, s.symbol, chunkText),
        });
      }
      while (pending.length >= BATCH_ROWS) {
        insertChunks(db, snapshot.id, pending.splice(0, BATCH_ROWS));
        await yieldToLoop();
      }
      boundary(ctx, k + 1, files.length);
    }
    insertChunks(db, snapshot.id, pending);
  } finally {
    reader.close();
  }
  assertFtsInSync(db, snapshot.id);
  Object.assign(stats, { files_chunked: files.length, chunks: { symbol: counts.symbol, window: counts.window }, parse_errors: counts.parse_errors });
}

// ---------------------------------------------------------------------------------------------------------------
// One index run (04 section 3.4.1). CHA: Index Repository and `cha index` both call indexSnapshot (FR-50).

/** The parser runtime and vendored grammar versions (package.json, grammars/README.md; 04 R9 and 4.2). */
export const GRAMMAR_VERSIONS = JSON.stringify({ 'web-tree-sitter': '0.27.3', java: '0.23.5', python: '0.25.0' });

export interface IndexRequest {
  repo: string; // a folder of the work tree; the snapshot keys on git's toplevel
  sha: string; // a full SHA: the CLI takes it as given, the extension resolves HEAD
  visibility: Visibility;
  dbFile: string; // created only after every check
  config: Config;
  salt: string; // the author e-mail HMAC key (SEC-13): CHA_SALT in the CLI, SecretStorage in the extension
  wasm: WasmPaths;
  noticeAt?: number; // SEC-16c: when the extension's egress notice was accepted, recorded before any model call (CHA-82 D2-A)
  // Whether dbFile existed when the extension read its visibility and notice, before the lock; the CLI leaves it unset.
  expectDb?: boolean;
}

export interface IndexContext {
  db: Database;
  snapshot: RepoRow;
  root: string;
  config: Config;
  salt: string;
  policy: Policy; // SEC-01 and SEC-16 inputs; the gate runs before the row and again before every model call
  wasm: WasmPaths;
  files: IndexedFile[]; // set by the inventory stage, read by the chunk stage
  stats: Record<string, unknown>; // stages add counts; durations go to stats.stage_ms
  warnings: object[]; // confidence warnings (04 section 3.6.5)
  signal?: AbortSignal; // Cancel: checked between stages and at every batch boundary (files, commits, embedding batches)
  progress?: (fraction: number) => void; // the running stage's share done, 0-1; set by runStages
}
type Stage = (ctx: IndexContext) => void | Promise<void>;

// 04 section 3.4.1 step 4, in order.
const STAGES: [name: string, run: Stage][] = [
  ['inventory', async (ctx) => { ctx.files = await inventory(ctx); }],
  ['chunk', (ctx) => chunkFiles(ctx, ctx.files, ctx.wasm)],
  ['mine', mine],
  ['analysis', analyse], // CHA-22/23: DOA columns and confidence warnings, from the mined rows
  ['embed', embedChunks],
];

/**
 * The running stage and the overall share done, 0-100 (CHA-83): at each stage's start, at batch boundaries whenever the
 * whole percent changes, and ('embed', 100) at the end. Stages weigh equally.
 * ponytail: equal stage weights, so the percentage moves unevenly (embedding dominates live runs); weight by stats.stage_ms if
 * the pace matters. Mining reports nothing inside the stage: the log's length is unknown until it is read.
 */
export type IndexProgress = (stage: string, percent: number) => void;

/** The stages on a snapshot row that is not ready. On any error the row becomes failed with the code; a re-run resumes (FR-08). */
async function runStages(ctx: IndexContext, onProgress?: IndexProgress): Promise<void> {
  const stageMs: Record<string, number> = {};
  ctx.stats.stage_ms = stageMs;
  let last = '';
  const report = (stage: string, pct: number) => { // only when the stage or the whole percent changes
    if (`${stage}:${pct}` === last) return;
    last = `${stage}:${pct}`;
    onProgress?.(stage, pct);
  };
  try {
    for (const [i, [name, run]] of STAGES.entries()) {
      // NFR-17 (TC-125): a timer turn between stages, so one stage's last synchronous step (mine's tail) and the next stage's
      // first (analysis, which is synchronous) never form one. Not setImmediate: a stage that ends in an I/O callback would
      // run the next one in the same loop turn's check phase, before any timer or host message.
      await nextTurn(0);
      if (ctx.signal?.aborted) throw cancelled();
      const at = (f: number) => Math.floor((100 * (i + Math.min(f, 1))) / STAGES.length);
      ctx.progress = (f) => report(name, at(f));
      report(name, at(0));
      const start = performance.now();
      await run(ctx);
      stageMs[name] = Math.round(performance.now() - start);
      setStats(ctx.db, ctx.snapshot.id, ctx.stats, ctx.warnings);
    }
    report(STAGES[STAGES.length - 1]![0], 100);
    if (ctx.signal?.aborted) throw cancelled(); // a Cancel at the last report: not ready, the vectors stay for the re-run
    setStatus(ctx.db, ctx.snapshot.id, 'ready');
  } catch (e) {
    setStatus(ctx.db, ctx.snapshot.id, 'failed', e instanceof ChaError ? e.code : 'internal_error');
    throw e;
  }
}

/**
 * One index (04 section 3.4.1): the SHA and visibility, then the gate, before any git call, file or row; then the commit
 * check, <db>.lock for the whole run (store.lockDatabase: index_running while any process, this one included, indexes or
 * purges the file), the database file, the snapshot row and the stages. A ready snapshot is returned unchanged. The front
 * end has configured llm.ts; the gate runs again before every embedding batch.
 */
export async function indexSnapshot(req: IndexRequest, policy: Policy, onProgress?: IndexProgress, signal?: AbortSignal): Promise<RepoRow> {
  if (!isFullSha(req.sha)) {
    throw new ChaError('invalid', 'bad_sha', 'The commit must be a full lowercase hexadecimal SHA (40 or 64 digits) (FR-01).');
  }
  if (req.visibility !== 'public' && req.visibility !== 'private') {
    throw new ChaError('invalid', 'bad_argument', 'The visibility must be public or private (SEC-01).');
  }
  gate(policy); // before any row exists: indexing ends with the embedding stage, a cloud call (SEC-01, SEC-16)
  // The commit must exist in the user's clone; CHA never fetches (FR-01).
  const root = await repoRoot(req.repo);
  if ((await resolveCommit(root, req.sha)) !== req.sha) throw new ChaError('invalid', 'sha_not_found', `${req.sha} is not a commit in ${root}.`);
  const commitTime = await commitTimeMs(root, req.sha);
  if (signal?.aborted) throw cancelled(); // a Cancel during the git checks: no file and no row
  const release = lockDatabase(req.dbFile);
  try {
    // A purge or an index in another process between the caller's read and the lock: no stale visibility or lost notice.
    if (req.expectDb !== undefined && existsSync(req.dbFile) !== req.expectDb) {
      throw new ChaError('conflict', 'index_changed', 'The index was purged or created while Index started: run Index again.');
    }
    const db = open(req.dbFile, { create: true });
    try {
      const { config } = req;
      const snapshot = upsertSnapshot(db, {
        repo_root: root, sha: req.sha, commit_time_ms: commitTime, visibility: req.visibility,
        embed_model: config.embeddingModel, embed_dim: config.embeddingDimension,
        embed_prefix_version: prefixVersion(config.provider, config.embeddingModel),
        grammar_versions: GRAMMAR_VERSIONS, module_root: config.moduleRoot, index_prefix: config.indexPrefix,
      });
      if (req.noticeAt !== undefined) acceptNotice(db, req.noticeAt); // on the row before the stages' first model call
      if (snapshot.status !== 'ready') {
        await runStages({ db, snapshot, root, config, salt: req.salt, policy, wasm: req.wasm, files: [], stats: {}, warnings: [], signal }, onProgress);
      }
      return getSnapshot(db, snapshot.id);
    } finally {
      db.close();
    }
  } finally {
    release();
  }
}
