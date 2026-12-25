// Deterministic citation checks (04 section 3.11; FR-21, FR-22, FR-23, SEC-06). No model call, no filesystem path join:
// paths are looked up in `files` and content is read with `git show <sha>:<path>`, redacted exactly as at indexing.
import { ChaError, isFullSha, safeRelPath } from './config';
import { changedFiles, GitError, resolveCommit, showBlob, type Change } from './git';
import { decode, splitLines } from './ingest';
import { redact, type Excerpt } from './redact';
import { freshnessRows, indexedLineCount, listSnapshots, open, setFreshness, type Database, type FreshnessRow, type RepoRow } from './store';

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
      // git exits 128 for an object it cannot find: the clone lacks the commit (04 section 5.4). A timeout stays a GitError.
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

// ---------------------------------------------------------------------------------------------------------------
// FR-31 freshness recheck (04 section 3.11.4; CHA-41): stored citations re-checked at a newer commit, always relative to the
// snapshot SHA, never chained. No model call.

export type CitationStatus = 'valid' | 'moved' | 'stale';
export type Freshness = { status: 'valid' } | { status: 'moved'; new_start: number; new_end: number }
  | { status: 'stale'; reason: 'span_changed'; occurrences: number } | { status: 'stale'; reason: 'file_moved'; new_path: string }
  | { status: 'stale'; reason: 'file_deleted' };
export type CitationFreshness = { path: string; start_line: number; end_line: number } & Freshness;
export interface ClaimFreshness { status: CitationStatus; citations: CitationFreshness[] }
/**
 * qa_log.freshness and packs.freshness: the latest recheck only. NULL means "as verified at the snapshot SHA".
 * ponytail: no history (04 section 11); a rechecks table is the upgrade, a schema change (user_version 2 and a migration).
 */
export interface StoredFreshness { checked_sha: string; checked_at: number; claims: ClaimFreshness[] }
/** One citation of an ok claim as qa_log.validation stores it (answer.ts): the cited range and the quote's normalised text and lines. */
export interface StoredCitation { path: string; start: number; end: number; quoteNorm: string; quoteStart: number; quoteEnd: number }

const isLine = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1;
const parsed = (text: string | null): unknown => {
  try {
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
};
type Loose = Record<string, unknown> | null | undefined;

/**
 * The ok claims of a qa_log.validation array, in order, each with its citations: the claims the answer showed (answer.ts keeps
 * the ok claims in order). packs.claims holds only the ok entries and reads the same. Failed entries are dropped first,
 * unchecked: they lack quoteNorm and may cite any raw model path. Undefined for a malformed ok entry: no citations, a path
 * that is not a safe relative path, a line that is not a positive integer, an empty quoteNorm.
 */
export function okClaims(validation: unknown): StoredCitation[][] | undefined {
  if (!Array.isArray(validation)) return undefined;
  const claims: StoredCitation[][] = [];
  for (const entry of validation as Loose[]) {
    if (entry?.ok !== true) continue;
    const cites = entry.citations as Loose[];
    if (!Array.isArray(cites) || cites.length === 0 || !cites.every((c) => typeof c?.path === 'string' && safeRelPath(c.path)
      && isLine(c.start) && isLine(c.end) && typeof c.quoteNorm === 'string' && c.quoteNorm !== '' && isLine(c.quoteStart) && isLine(c.quoteEnd))) {
      return undefined;
    }
    claims.push((cites as unknown as StoredCitation[]).map(({ path, start, end, quoteNorm, quoteStart, quoteEnd }) =>
      ({ path, start, end, quoteNorm, quoteStart, quoteEnd })));
  }
  return claims;
}

/** A stored citation as checkCitation takes it, for re-validating stored claims (packs-core TC-54); norm is idempotent. */
export const asCitation = (c: StoredCitation): Citation => ({ path: c.path, start_line: c.start, end_line: c.end, quote: c.quoteNorm });

/** Worst first: stale, then moved, then valid. */
export const worst = (s: CitationStatus[]): CitationStatus => (s.includes('stale') ? 'stale' : s.includes('moved') ? 'moved' : 'valid');

/**
 * 04 section 3.11.4's recheckCitation: the decision uses the recorded quote lines, not the cited range. Only a modified
 * file is read. A moved range keeps its length; one that would leave the file, or no longer hold the quote, is stale.
 * git's T (now a symlink or submodule) is span_changed with no read: `git show` of a submodule fails.
 */
export async function recheckCitation(c: StoredCitation, change: Change | undefined, readNew: (p: string) => Promise<string[]>): Promise<Freshness> {
  if (!change) return { status: 'valid' };
  if (change.kind === 'deleted') return { status: 'stale', reason: 'file_deleted' };
  if (change.kind === 'renamed') return { status: 'stale', reason: 'file_moved', new_path: change.newPath };
  if (change.kind === 'type') return { status: 'stale', reason: 'span_changed', occurrences: 0 };
  const lines = await readNew(c.path);
  const hits = findQuote(lines, c.quoteNorm);
  if (hits.length === 1) {
    const [a, b] = [hits[0]![0] + 1, hits[0]![1] + 1];
    const d = a - c.quoteStart;
    if (d === 0 && b === c.quoteEnd) return { status: 'valid' };
    const [s, e] = [c.start + d, c.end + d];
    if (s >= 1 && e <= lines.length && s <= a && b <= e) return { status: 'moved', new_start: s, new_end: e };
  }
  return { status: 'stale', reason: 'span_changed', occurrences: hits.length };
}

const citationFits = (x: Loose, c: StoredCitation): boolean => {
  if (x?.path !== c.path || x.start_line !== c.start || x.end_line !== c.end) return false;
  if (x.status === 'valid') return true;
  if (x.status === 'moved') return isLine(x.new_start) && isLine(x.new_end);
  return x.status === 'stale' && (x.reason === 'file_deleted' || (x.reason === 'span_changed' && Number.isInteger(x.occurrences))
    || (x.reason === 'file_moved' && typeof x.new_path === 'string' && safeRelPath(x.new_path)));
};

/**
 * A row's stored freshness when it is a well-formed result at `sha` for these claims (their paths and ranges, each claim its
 * worst status); undefined otherwise, so a tampered or older-format value is recomputed, never trusted.
 */
export function storedFreshness(text: string | null, sha: string, claims: StoredCitation[][]): StoredFreshness | undefined {
  const f = parsed(text) as Loose;
  const got = f?.claims as Loose[] | undefined;
  const fits = f?.checked_sha === sha && Number.isInteger(f.checked_at) && Array.isArray(got) && got.length === claims.length
    && claims.every((cs, j) => {
      const cites = got[j]?.citations as Loose[] | undefined;
      return Array.isArray(cites) && cites.length === cs.length && cs.every((c, k) => citationFits(cites[k], c))
        && got[j]!.status === worst(cites.map((x) => x!.status as CitationStatus));
    });
  return fits ? (f as unknown as StoredFreshness) : undefined;
}

export interface RecheckResult {
  checked_sha: string;
  snapshots: number[]; // the ready snapshots rechecked, oldest first
  counts: { citations: number; valid: number; moved: number; stale: number; span_changed: number; file_moved: number; file_deleted: number };
  answers: { qa_id: number; snapshot: number; stale: boolean; claims: ClaimFreshness[] }[];
  packs: { pack_id: number; snapshot: number; module: string; version: number; status: string; stale: boolean; claims: ClaimFreshness[] }[];
  skipped: number; // rows whose stored claims are malformed, left as they are
}

/**
 * FR-31 (04 section 3.11.4), the one core function behind cha recheck, CHA: Recheck Citations and the HEAD hook (FR-50): the
 * answers and packs of every ready snapshot (FR-08) in the file, at `newSha`. The database is open only in the synchronous read
 * and write phases, never across an await (E6). Every git read comes before the write, so a failure (an unknown commit, a
 * clone that lacks the snapshot commit, a git timeout) writes nothing. One diff per snapshot and one read per changed path,
 * only when a row needs them; a row already checked at `newSha` is reused, and only rows whose values change are written.
 * `checked_at` is when the recheck started (`now`), and setFreshness never writes over a row a later-started recheck already
 * wrote, so an older recheck that ends last (another process's included) cannot undo a newer one.
 * ponytail: a row checked at a commit is never recomputed there (deterministic for a pair of commits); add --force if the
 * redaction rules ever change without a re-index. The ordering rides on stored checked_at values: a newer recheck that leaves a
 * row as it was (reused, or NULL at the snapshot SHA) leaves no later time on it, so an older one still running can write that
 * row; a per-file recheck sequence or lock is the upgrade if that race shows up.
 */
export async function recheck(dbFile: string, newSha: string, opts: { root?: string; now?: number } = {}): Promise<RecheckResult> {
  if (!isFullSha(newSha)) throw new ChaError('invalid', 'bad_sha', 'The commit must be a full lowercase hexadecimal SHA (40 or 64 digits) (FR-01).');
  const started = opts.now ?? Date.now(); // checked_at: taken before the read, so setFreshness can order overlapping rechecks
  let snaps: RepoRow[];
  let rows: FreshnessRow[][];
  let db = open(dbFile, { create: false });
  try {
    const all = listSnapshots(db).reverse();
    snaps = all.filter((s) => s.status === 'ready');
    const newest = all.at(-1);
    if (!newest) throw new ChaError('not_found', 'not_indexed', 'Repository not indexed: run cha index first.');
    if (snaps.length === 0) { // pickSnapshot's wording
      throw new ChaError('conflict', 'not_ready', `Snapshot ${newest.id} is ${newest.status}${newest.error ? ` (${newest.error})` : ''}, `
        + 'not ready: re-run cha index to complete it.');
    }
    rows = snaps.map((s) => freshnessRows(db, s.id));
  } finally {
    db.close();
  }
  const root = opts.root ?? snaps[0]!.repo_root; // one repository per file (upsertSnapshot)
  if ((await resolveCommit(root, newSha)) !== newSha) throw new ChaError('invalid', 'sha_not_found', `${newSha} is not a commit in ${root}.`);

  const result: RecheckResult = { checked_sha: newSha, snapshots: snaps.map((s) => s.id), answers: [], packs: [], skipped: 0,
    counts: { citations: 0, valid: 0, moved: 0, stale: 0, span_changed: 0, file_moved: 0, file_deleted: 0 } };
  const writes: Parameters<typeof setFreshness>[1] = [];
  const reads = new Map<string, Promise<string[]>>(); // the same redaction as at indexing (04 section 3.9)
  const readNew = (p: string): Promise<string[]> => {
    let got = reads.get(p);
    if (!got) reads.set(p, (got = showBlob(root, newSha, p).then((bytes) => redactedLines(bytes, p))));
    return got;
  };
  for (const [i, snap] of snaps.entries()) {
    const atSnapshot = snap.sha === newSha;
    let diff: Promise<Map<string, Change>> | undefined;
    for (const row of rows[i]!) {
      const claims = okClaims(parsed(row.claims));
      if (!claims) {
        result.skipped++;
        continue;
      }
      const kept = atSnapshot ? undefined : storedFreshness(row.freshness, newSha, claims);
      let out = kept?.claims;
      if (!out) {
        const changes = atSnapshot ? new Map<string, Change>() : await (diff ??= changedFiles(root, snap.sha, newSha));
        out = [];
        for (const cs of claims) {
          const citations: CitationFreshness[] = [];
          for (const c of cs) citations.push({ path: c.path, start_line: c.start, end_line: c.end, ...await recheckCitation(c, changes.get(c.path), readNew) });
          out.push({ status: worst(citations.map((x) => x.status)), citations });
        }
      }
      const freshness = atSnapshot ? null : kept ? row.freshness : JSON.stringify({ checked_sha: newSha, checked_at: started, claims: out } satisfies StoredFreshness);
      const stale = out.some((c) => c.status === 'stale');
      if (freshness !== row.freshness || Number(stale) !== row.stale) writes.push({ kind: row.kind, id: row.id, created_at: row.created_at, freshness, stale: stale ? 1 : 0 });
      for (const x of out.flatMap((c) => c.citations)) {
        result.counts.citations++;
        result.counts[x.status]++;
        if (x.status === 'stale') result.counts[x.reason]++;
      }
      if (row.kind === 'answer') result.answers.push({ qa_id: row.id, snapshot: snap.id, stale, claims: out });
      else result.packs.push({ pack_id: row.id, snapshot: snap.id, module: row.module!, version: row.version!, status: row.status!, stale, claims: out });
    }
  }
  if (writes.length > 0) {
    db = open(dbFile, { create: false }); // a purge meanwhile: not_indexed, nothing written; a re-created row: the created_at guard
    try {
      setFreshness(db, writes, started);
    } finally {
      db.close();
    }
  }
  return result;
}
