// Deterministic citation checks (04 section 3.11; FR-21, FR-22, FR-23, SEC-06). No model call, no filesystem path join:
// paths are looked up in `files` and content is read with `git show <sha>:<path>`, redacted exactly as at indexing.
import { ChaError, safeRelPath } from './config';
import { GitError, showBlob } from './git';
import { decode, splitLines } from './ingest';
import { redact, type Excerpt } from './redact';
import { indexedLineCount, type Database, type RepoRow } from './store';

// 04 section 8.6 (all proposed). Prompt rule 2 (answer.ts) states the same numbers to the model.
export const MIN_QUOTE = 10; // non-whitespace characters (FR-22)
export const MAX_SPAN = 60; // lines (FR-21, DD-07)
export const MAX_QUOTE = 400; // characters, checked here because Gemini ignores maxLength (04 section 3.10.2, D12)

export type Reason = 'ok' | 'schema_invalid' | 'path_not_found' | 'bad_range' | 'quote_too_short' | 'quote_not_in_span' | 'outside_context';
export interface Verdict { reason: Reason; detail?: 'span_too_long'; quoteNorm?: string; quoteStart?: number; quoteEnd?: number }
export interface Citation { path: string; start_line: number; end_line: number; quote: string }
/** Line counts from `files` (no git) and redacted lines at the SHA (git show), cached for one answer. */
export interface Source { lineCount(path: string): number | undefined; lines(path: string): Promise<string[]> }
/** The excerpts sent in this request (FR-23, D10); null when no context was sent (no_retrieval, FR-36). */
export type Context = readonly Pick<Excerpt, 'path' | 'start_line' | 'end_line'>[] | null;

// The prompt's own numbering (redact.wrap), if the model copied it into a quote.
// ponytail: a real line starting with "digits|" loses that text too (a false rejection, never a false pass).
const LINE_PREFIX = /^\s*\d+\| ?/gm;

/** 04 section 3.11.1: NFC, U+FEFF deleted, every whitespace run one space, ends trimmed; case and punctuation kept. */
export function norm(s: string): string {
  return s.normalize('NFC').replace(/\uFEFF/g, '').split(/\s+/).filter(Boolean).join(' ');
}

/**
 * Each occurrence of `q` (normalised) as [first, last] 0-based indexes into `lines`: lines are normalised, blank ones
 * dropped, the rest joined by single spaces; a hit may start or end mid-token, and occurrences may overlap.
 */
export function findQuote(lines: readonly string[], q: string): [number, number][] {
  if (q === '') return [];
  const index: number[] = []; // line index of each kept line
  const starts: number[] = []; // its offset in `text`
  let text = '';
  lines.forEach((l, i) => {
    const n = norm(l);
    if (n === '') return;
    if (text !== '') text += ' ';
    index.push(i);
    starts.push(text.length);
    text += n;
  });
  const lineAt = (offset: number): number => { // the last kept line starting at or before `offset` (binary search)
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return index[lo]!;
  };
  const hits: [number, number][] = [];
  for (let o = text.indexOf(q); o >= 0; o = text.indexOf(q, o + 1)) hits.push([lineAt(o), lineAt(o + q.length - 1)]);
  return hits;
}

/** True if [s, e] lies inside the union of `ranges`; touching or overlapping ranges merge (04 section 3.11.2). */
export function covered(ranges: readonly (readonly [number, number])[], s: number, e: number): boolean {
  let reach = s; // first line not yet covered
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    if (a > reach) return false; // a gap before line `reach`
    reach = Math.max(reach, b + 1);
    if (reach > e) return true;
  }
  return false;
}

const shapeOk = (c: unknown): c is Citation => {
  const x = c as Partial<Citation> | null;
  return typeof x === 'object' && x !== null && typeof x.path === 'string' && Number.isInteger(x.start_line)
    && Number.isInteger(x.end_line) && typeof x.quote === 'string' && x.quote.length <= MAX_QUOTE;
};

/**
 * Checks in the fixed order of 04 section 3.11.2 (shape, path, range, quote length, quote in span, context); the first
 * failure is the reason. Never throws for a bad citation; only reading the file can throw (an environment fault).
 * ponytail: paths are compared exactly, so an NFD spelling of an NFC path in git is path_not_found (conservative).
 */
export async function checkCitation(c: unknown, src: Source, context: Context): Promise<Verdict> {
  if (!shapeOk(c)) return { reason: 'schema_invalid' };
  const n = safeRelPath(c.path) ? src.lineCount(c.path) : undefined; // both before any git call (TC-45)
  if (n === undefined) return { reason: 'path_not_found' };
  const { start_line: s, end_line: e } = c;
  if (!(1 <= s && s <= e && e <= n)) return { reason: 'bad_range' };
  if (e - s + 1 > MAX_SPAN) return { reason: 'bad_range', detail: 'span_too_long' };
  const q = norm(c.quote.replace(LINE_PREFIX, ''));
  if ([...q.replaceAll(' ', '')].length < MIN_QUOTE) return { reason: 'quote_too_short' }; // code points
  const hit = findQuote((await src.lines(c.path)).slice(s - 1, e), q)[0];
  if (!hit) return { reason: 'quote_not_in_span' };
  if (context && !covered(context.filter((x) => x.path === c.path).map((x) => [x.start_line, x.end_line] as const), s, e)) {
    return { reason: 'outside_context' };
  }
  return { reason: 'ok', quoteNorm: q, quoteStart: s + hit[0], quoteEnd: s + hit[1] };
}

/** DD-01: exact duplicates removed; valid only with 1-3 citations, every one ok. The claim's Ajv shape stays in answer.ts. */
export async function checkClaim(citations: readonly unknown[], src: Source, context: Context):
    Promise<{ ok: boolean; citations: unknown[]; verdicts: Verdict[] }> {
  const seen = new Set<string | undefined>();
  const unique = citations.filter((c) => {
    const x = c as Partial<Citation> | null;
    const key = JSON.stringify(typeof x === 'object' && x !== null ? [x.path, x.start_line, x.end_line, x.quote] : x);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const verdicts: Verdict[] = [];
  for (const c of unique) verdicts.push(await checkCitation(c, src, context)); // in order: a file is read once, then cached
  return { ok: unique.length >= 1 && unique.length <= 3 && verdicts.every((v) => v.reason === 'ok'), citations: unique, verdicts };
}

/**
 * Index-time text of one blob (ingest.chunkFiles): decode, redact the whole text with its repository path, split.
 * ponytail: outbound() redacts the prompt a second time with no path; a placeholder only that pass adds is absent here,
 * so a quote containing it fails quote_not_in_span (safe direction). Revisit if eval failure analysis shows it.
 */
export async function redactedLines(bytes: Uint8Array, path: string): Promise<string[]> {
  return splitLines((await redact(decode(bytes), path)).text);
}

/** The Source for one answer on a snapshot: `files` lookup, git show at the snapshot SHA, one read per file. */
export function snapshotSource(db: Database, snapshot: RepoRow, root = snapshot.repo_root): Source {
  const cache = new Map<string, Promise<string[]>>();
  const lineCount = (p: string) => indexedLineCount(db, snapshot.id, p);
  const read = async (p: string): Promise<string[]> => {
    const n = lineCount(p);
    if (n === undefined) throw new Error(`${JSON.stringify(p)} is not an indexed file of snapshot ${snapshot.id}`);
    let bytes: Buffer;
    try {
      bytes = await showBlob(root, snapshot.sha, p);
    } catch (e) {
      // git exits 128 for an object it cannot find: the clone lacks the commit (spec-validator G7). A timeout stays a GitError.
      if (e instanceof GitError && e.exitCode === 128) {
        throw new ChaError('invalid', 'sha_not_found', `Commit ${snapshot.sha} is not readable in ${root}: pass --repo with a clone that has it.`);
      }
      throw e;
    }
    const lines = await redactedLines(bytes, p);
    if (lines.length !== n) throw new Error(`Line count of ${JSON.stringify(p)} differs from the index`); // a bug, as in chunkFiles
    return lines;
  };
  return {
    lineCount,
    lines(p) {
      let got = cache.get(p);
      if (!got) cache.set(p, (got = read(p)));
      return got;
    },
  };
}
