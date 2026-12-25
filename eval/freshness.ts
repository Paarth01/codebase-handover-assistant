// CHA-62 (07 section 6; 05 section 4.5 (a); T12): the synthetic-edit measurement of the FR-31 recheck. `plan` reads the stored
// claims at s0 from the student's index (read only), keeps quotes found exactly once at s0 (05:519), samples about 10 citations per
// edit type with a recorded seed, builds each edit with its expected recheck result (gold by construction), and writes plan.json
// and a git fast-import stream, one commit per edit on its own local branch from s0. The student imports the stream into a scratch
// clone. `score` checks every edit branch against the plan, rechecks each edit commit with the core recheck() (the function behind
// `cha recheck`) on a temporary copy of the index, and computes precision, recall and reason accuracy (05:535; any miss is a bug).
// No model call, key or network. The tool runs only git.ts's read-only commands, so it cannot commit or push: the import is the
// student's one command, in a clone the guard accepts, from a shell plan accepts (no GIT_DIR, GIT_COMMON_DIR or GIT_OBJECT_DIRECTORY,
// which the import would follow; PR #94 review). Not bundled by esbuild.mjs; build a one-off bundle into dist/ (git-ignored), so
// study_protocol's ROOT is the CHA checkout (the flags mirror esbuild.mjs):
//   npx esbuild eval/freshness.ts --bundle --platform=node --format=cjs --external:node:sqlite
//     --alias:web-tree-sitter=./node_modules/web-tree-sitter/web-tree-sitter.cjs --outfile=dist/freshness.js
//   node dist/freshness.js plan --db <index.sqlite> --sha <s0> --clone <scratch clone> --out <folder> [--seed <n>] [--per-type <n>]
//   git -C <scratch clone> fast-import --quiet --date-format=raw < <folder>/edits.fi      (where plan ran: cmd.exe or Git Bash, never PowerShell)
//   node dist/freshness.js score --db <index.sqlite> --clone <scratch clone> --out <folder>
// llm.ts and web-tree-sitter are bundled through ingest.ts and pack.ts, but no model call or parser start is reachable from here.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, posix, relative, resolve } from 'node:path';
import { ChaError, exitCode, isFullSha } from '../src/core/config';
import { commitTimeMs, git, GitError, lsTree, repoRoot, resolveCommit, showBlob } from '../src/core/git';
import { inside, realish as real } from '../src/core/pack';
import { mulberry32 } from '../src/core/secret-samples';
import { Db, freshnessRows, listSnapshots } from '../src/core/store';
import { findQuote, norm, okClaims, recheck, redactedLines, type Freshness, type StoredCitation } from '../src/core/validator';
import { errorLine, ROOT, sha256, studyArgs } from './study_protocol';

/** 05:525-533, in the table's order. */
export const EDIT_TYPES = ['insert_above', 'move_block', 'edit_inside_quote', 'edit_cited_outside_quote', 'edit_elsewhere', 'rename', 'delete'] as const;
export type EditType = (typeof EDIT_TYPES)[number];
type Excluded = 'not_regular' | 'not_utf8' | 'not_unique' | 'inconsistent';
type Op = { kind: 'modify'; bytes: Buffer } | { kind: 'rename'; newPath: string } | { kind: 'delete' };
interface Target { kind: 'answer' | 'pack'; id: number; claim: number; citation: number }
interface PlanEdit {
  k: number; branch: string; type: EditType; target: Target; citation: { path: string; start: number; end: number; quote_start: number; quote_end: number };
  params: Record<string, unknown>; expected: Freshness; precondition: boolean; after_blob: string | null;
}
interface Plan { version: 1; tool: 'freshness'; s0: string; seed: number; per_type: number; pool: object; sampled_claims: number; edits: PlanEdit[] }
interface Scored { k: number; type: EditType; expected: Freshness; got: Freshness }

const MARK = (k: number) => `CHA-SYNTHETIC-EDIT ${k}`;
const WHO = 'CHA synthetic edit <synthetic-edit@cha.invalid>';
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const UTF8 = new TextDecoder('utf-8', { fatal: true });
const utf8ok = (b: Uint8Array) => {
  try {
    UTF8.decode(b);
    return true;
  } catch {
    return false;
  }
};
const term = (l: Buffer) => (l.at(-1) !== 0x0a ? '' : l.at(-2) === 0x0d ? '\r\n' : '\n');
const lineRange = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const pick = <T>(xs: readonly T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)]!;
/** The j-th rename of a plan: a sibling name, then a cha_moved/ folder, so both "rename" and "move" occur (05:532). */
const renamed = (path: string, j: number) => {
  if (j % 2 === 1) return `cha_moved/${path}`;
  const ext = posix.extname(path);
  return `${path.slice(0, path.length - ext.length)}_cha_renamed${ext}`;
};
const claimKey = (t: Target) => `${t.kind} ${t.id} ${t.claim}`;
/** git's object id of a blob (SHA-1, or SHA-256 for a 64-digit s0), so score checks an edit without reading it. */
const blobId = (bytes: Buffer, s0: string) => createHash(s0.length === 64 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
/** Code-unit order, never a locale's, so the seeded sample is the same on every machine. */
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byCitation = (a: StoredCitation, b: StoredCitation) => cmp(a.path, b.path) || a.start - b.start || a.end - b.end
  || a.quoteStart - b.quoteStart || a.quoteEnd - b.quoteEnd || cmp(a.quoteNorm, b.quoteNorm);

/**
 * Which edit types a citation allows, or why it is left out: a file that is not UTF-8 (ingest decodes it as Latin-1 as a whole, so an
 * edit elsewhere could change the quote's text), a quote not found exactly once at s0 (05:519), or one found at other lines than
 * recorded (the stored claim does not fit s0). `redacted` = the file's index-time lines at s0; `tracked` = the paths at s0.
 */
export function eligible(c: StoredCitation, bytes: Buffer, redacted: readonly string[], tracked: { has(path: string): boolean }): EditType[] | Excluded {
  if (!utf8ok(bytes)) return 'not_utf8';
  const hits = findQuote(redacted, c.quoteNorm);
  if (hits.length !== 1) return 'not_unique';
  const n = redacted.length;
  if (hits[0]![0] !== c.quoteStart - 1 || hits[0]![1] !== c.quoteEnd - 1 || c.end > n || c.start > c.quoteStart || c.quoteEnd > c.end) return 'inconsistent';
  return EDIT_TYPES.filter((t) => (t === 'move_block' || t === 'edit_elsewhere' ? c.end - c.start + 1 < n
    : t === 'edit_cited_outside_quote' ? c.start < c.quoteStart || c.quoteEnd < c.end
      : t === 'rename' ? !tracked.has(renamed(c.path, 0)) && !tracked.has(renamed(c.path, 1)) : true));
}

/**
 * One edit on the file's bytes at s0 and its expected Freshness (05:525-533, traced through validator.recheckCitation). Lines are the
 * bytes after each \n (a BOM is kept first); a replaced line keeps its own terminator, inserted lines take the one of the line they
 * go before, and every line but the last ends with one (the file's first terminator, or \n). `quoteAt` = the quote's 1-based lines
 * after a content edit, null when the edit removes it: the precondition plan checks. `renames` = renames already in the plan.
 */
export function applyEdit(bytes: Buffer, c: StoredCitation, redacted: readonly string[], type: EditType, k: number, renames: number, rand: () => number):
    { op: Op; params: Record<string, unknown>; expected: Freshness; quoteAt?: [number, number] | null } {
  const bom = bytes.subarray(0, 3).equals(BOM) ? BOM : Buffer.alloc(0);
  const lines: Buffer[] = [];
  for (let i = bom.length; i < bytes.length;) {
    const nl = bytes.indexOf(0x0a, i);
    const next = nl < 0 ? bytes.length : nl + 1;
    lines.push(bytes.subarray(i, next));
    i = next;
  }
  const n = lines.length;
  const fileTerm = lines.map(term).find(Boolean) ?? '\n';
  const modify = (out: Buffer[]): Op => ({ kind: 'modify', bytes: Buffer.concat([bom,
    ...out.map((l, i) => (i < out.length - 1 && !term(l) ? Buffer.concat([l, Buffer.from(fileTerm)]) : l))]) });
  const replace = (i: number) => modify(lines.map((l, j) => (j === i - 1 ? Buffer.from(MARK(k) + term(l)) : l)));
  const { start, end, quoteStart: qs, quoteEnd: qe } = c;
  switch (type) {
    case 'insert_above': {
      const count = 1 + Math.floor(rand() * 5);
      const added = lineRange(1, count).map((i) => Buffer.from(`${MARK(k)} line ${i}${term(lines[start - 1]!)}`));
      return { op: modify([...lines.slice(0, start - 1), ...added, ...lines.slice(start - 1)]), params: { lines: count },
        expected: { status: 'moved', new_start: start + count, new_end: end + count }, quoteAt: [qs + count, qe + count] };
    }
    case 'move_block': { // to the end of the file, or to the top when the block is already last
      const block = lines.slice(start - 1, end);
      const rest = [...lines.slice(0, start - 1), ...lines.slice(end)];
      const dest = end < n ? n - block.length + 1 : 1;
      return { op: modify(end < n ? [...rest, ...block] : [...block, ...rest]), params: { to: end < n ? 'end' : 'top' },
        expected: { status: 'moved', new_start: dest, new_end: dest + end - start }, quoteAt: [qs + dest - start, qe + dest - start] };
    }
    case 'edit_inside_quote': { // every non-blank quote line holds part of the only occurrence
      const i = pick(lineRange(qs, qe).filter((j) => norm(redacted[j - 1] ?? '') !== ''), rand);
      return { op: replace(i), params: { line: i }, expected: { status: 'stale', reason: 'span_changed', occurrences: 0 }, quoteAt: null };
    }
    case 'edit_cited_outside_quote':
    case 'edit_elsewhere': { // one line replaced, so no line count changes: both clauses of 05:531
      const i = pick(type === 'edit_elsewhere' ? lineRange(1, n).filter((j) => j < start || j > end) : lineRange(start, end).filter((j) => j < qs || j > qe), rand);
      return { op: replace(i), params: { line: i }, expected: { status: 'valid' }, quoteAt: [qs, qe] };
    }
    case 'rename': {
      const newPath = renamed(c.path, renames);
      return { op: { kind: 'rename', newPath }, params: { new_path: newPath }, expected: { status: 'stale', reason: 'file_moved', new_path: newPath } };
    }
    case 'delete':
      return { op: { kind: 'delete' }, params: {}, expected: { status: 'stale', reason: 'file_deleted' } };
  }
}

const ratio = (a: number, b: number) => (b === 0 ? null : a / b);
/** Positive = stale (05:535). */
function confusion(pairs: readonly (readonly [expected: boolean, got: boolean])[]) {
  const count = (e: boolean, g: boolean) => pairs.filter(([x, y]) => x === e && y === g).length;
  const [tp, fp, fn, tn] = [count(true, true), count(false, true), count(true, false), count(false, false)];
  return { tp, fp, fn, tn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
}
const FIELDS = ['status', 'reason', 'new_start', 'new_end', 'new_path', 'occurrences'] as const;
const exact = (a: Freshness, b: Freshness) => FIELDS.every((f) => (a as Record<string, unknown>)[f] === (b as Record<string, unknown>)[f]);
const reasonOf = (f: Freshness) => (f.status === 'stale' ? f.reason : undefined);

/**
 * 05:535 over the targeted citations: precision, recall, and reason accuracy (the reason alone, over true positives); moved rows are
 * also checked for the shifted range. T12 is met only when all three are exactly 1 (05:1144). Every row that is not exact (another
 * reason, count, path or range, or valid read as moved) is listed in `bugs`, since the check is deterministic (05:536).
 */
export function score(rows: readonly Scored[]) {
  const c = confusion(rows.map((r) => [r.expected.status === 'stale', r.got.status === 'stale']));
  const reasonCorrect = rows.filter((r) => r.expected.status === 'stale' && r.got.status === 'stale' && reasonOf(r.got) === reasonOf(r.expected)).length;
  const reasonAccuracy = ratio(reasonCorrect, c.tp);
  const moved = rows.filter((r) => r.expected.status === 'moved');
  return {
    n: rows.length, ...c, reason_accuracy: reasonAccuracy, reason_correct: reasonCorrect,
    moved_range: { n: moved.length, correct: moved.filter((r) => exact(r.expected, r.got)).length },
    exact: { n: rows.length, correct: rows.filter((r) => exact(r.expected, r.got)).length },
    by_type: Object.fromEntries(EDIT_TYPES.map((t) => {
      const of = rows.filter((r) => r.type === t);
      return [t, { n: of.length, exact: of.filter((r) => exact(r.expected, r.got)).length }];
    })) as Record<EditType, { n: number; exact: number }>,
    t12: c.precision === 1 && c.recall === 1 && reasonAccuracy === 1 ? 'met' as const : 'missed' as const,
    bugs: rows.filter((r) => !exact(r.expected, r.got)).map((r) => r.k),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The index and the scratch clone

/**
 * The student's index, read only: store.open's read-write handle would, closing last, checkpoint a WAL another connection left
 * into the file (a read-only one may leave an empty -wal and -shm, which the next cha command removes, as store.purgePaths notes).
 * ponytail: no schema check (store.open's): a file that is not a CHA index fails on its first query (exit 1).
 */
const readIndex = (file: string) => {
  if (!existsSync(file)) throw new ChaError('not_found', 'not_indexed', 'Repository not indexed');
  return new Db(file, { readOnly: true, timeout: 5_000 });
};

/**
 * The ready snapshots at s0 and their recheck rows (store.freshnessRows: cha answers and packs not superseded), without answers
 * outside an evaluation run (eval_run NULL: interactive asks; 05:518's pool is the cha run on the evaluation set and the packs).
 */
function indexAt(dbFile: string, s0: string) {
  const db = readIndex(dbFile);
  try {
    const snaps = listSnapshots(db).filter((s) => s.status === 'ready' && s.sha === s0).reverse();
    if (snaps.length === 0) throw new ChaError('not_found', 'no_snapshot', `No ready snapshot at ${s0} in ${basename(dbFile)}.`);
    const adHoc = new Set((db.prepare('SELECT id FROM qa_log WHERE eval_run IS NULL').all() as { id: number }[]).map((r) => r.id));
    const all = snaps.flatMap((s) => freshnessRows(db, s.id));
    const rows = all.filter((r) => r.kind === 'pack' || !adHoc.has(r.id));
    return { original: snaps[0]!.repo_root, snapshots: snaps.map((s) => s.id), rows, adHocRows: all.length - rows.length };
  } finally {
    db.close();
  }
}

const same = (a: string, b: string) => relative(a, b) === '';

/**
 * The scratch clone's top folder, after the checks that keep the edits out of every repository that matters: not the indexed working
 * tree or a folder inside it, no shared git directory with it (a worktree), no remote, push setting or include in its config, `--out` outside the clone,
 * the indexed repository and the CHA checkout (edits.fi holds the repository's code; 05:322: the CHA repository is public), and edit
 * branches only where they belong. If the indexed folder is gone (or no longer a work tree), only the path test applies to it, and
 * `say` states so (spec 3.4).
 * ponytail: only the repository's own config file is read; a remote or include in the global or system config, or in
 * config.worktree, is not seen. The tool still cannot push: git.ts runs read-only commands only, with every transport blocked.
 */
async function scratchClone(clone: string, original: string, out: string, phase: 'plan' | 'score', say: (s: string) => void): Promise<string> {
  const top = await repoRoot(clone);
  const originalTop = await repoRoot(original).catch(() => undefined);
  if (originalTop === undefined) {
    say(`warning: the indexed repository ${original} is not a git work tree here: only the path check guards it (no worktree or edits_in_original check)`);
  }
  const [realTop, realOriginal] = [real(top), real(originalTop ?? original)];
  if (inside(realTop, realOriginal)) {
    throw new ChaError('policy', 'original_tree', `${top} is the indexed working tree or inside it: clone the repository to a scratch folder outside it.`);
  }
  const commonDir = async (dir: string) => real((await git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir'])).toString('utf8').replace(/\n$/, ''));
  const common = await commonDir(top);
  if (originalTop !== undefined && same(common, await commonDir(originalTop))) {
    throw new ChaError('policy', 'shared_git_dir', `${top} shares its git directory with the indexed repository (a worktree): use a separate clone.`);
  }
  const config = readFileSync(join(common, 'config'), 'utf8');
  if (/^\s*\[\s*(remote|include|includeif)\b/im.test(config) || /^\s*(pushurl|pushremote|pushdefault)\s*=/im.test(config)) {
    throw new ChaError('policy', 'remote_configured', `${top} has a remote, push or include setting: run git -C "${top}" remote remove origin, and remove the rest.`);
  }
  if (!existsSync(join(ROOT, 'eval', 'freshness.ts'))) {
    throw new ChaError('invalid', 'bad_install', `Run the tool from a bundle in the CHA checkout's dist/ folder (${ROOT} is not the checkout).`);
  }
  const o = real(out);
  const checkout = real(ROOT);
  const where = inside(o, realTop) ? 'the scratch clone' : inside(o, realOriginal) ? 'the indexed repository'
    : inside(o, checkout) && !/^eval\/study\/(data|private)\//.test(`${relative(checkout, o).replaceAll('\\', '/')}/`) ? 'the CHA checkout' : undefined;
  if (where) {
    throw new ChaError('invalid', 'bad_argument', `--out ${out} is inside ${where}: edits.fi holds the repository's code, so choose a folder outside it `
      + '(inside the CHA checkout only under the git-ignored eval/study/data/ or eval/study/private/).');
  }
  const editBranches = async (dir: string) => (await git(dir, ['rev-parse', '--branches=cha-edit'])).toString('utf8').trim() !== '';
  if (phase === 'plan' && (await editBranches(top))) {
    throw new ChaError('invalid', 'edit_branches_exist', `${top} already has cha-edit/ branches: use a fresh scratch clone.`);
  }
  if (phase === 'score' && originalTop !== undefined && (await editBranches(originalTop))) {
    throw new ChaError('policy', 'edits_in_original', `${originalTop} has cha-edit/ branches: the stream was imported into the indexed repository. Delete those branches.`);
  }
  return top;
}

const refuseExisting = (...files: string[]) => {
  for (const f of files) if (existsSync(f)) throw new ChaError('invalid', 'file_exists', `${f} exists and is never overwritten.`);
};
/**
 * score's results.partial.json may replace only an earlier one: a regular file with one link (no symlink, junction or hard link to
 * the index or another file) holding a partial result. Anything else there, the index itself as --db too, is refused before scoring.
 */
const refuseUnlessPartial = (f: string) => {
  const st = lstatSync(f, { throwIfNoEntry: false });
  if (!st) return;
  let earlier = false;
  try {
    const j = st.isFile() && st.nlink === 1 ? JSON.parse(readFileSync(f, 'utf8')) as { tool?: unknown; complete?: unknown } : undefined;
    earlier = j?.tool === 'freshness' && j.complete === false;
  } catch {
    earlier = false;
  }
  if (!earlier) throw new ChaError('invalid', 'file_exists', `${f} exists and is not an earlier partial result (a link, the index or another file): it is never overwritten.`);
};
const quoted = (p: string) => `"${p.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n')}"`; // fast-import's C-style path quoting
const dataBlock = (b: Buffer) => [Buffer.from(`data ${b.length}\n`), b, Buffer.from('\n')];

// ---------------------------------------------------------------------------------------------------------------------
// plan

export async function plan(o: { db: string; sha: string; clone: string; out: string; seed: number; perType: number }, say: (s: string) => void): Promise<void> {
  const { original, snapshots, rows, adHocRows } = indexAt(o.db, o.sha);
  const top = await scratchClone(o.clone, original, o.out, 'plan', say);
  await resolveCommit(top, o.sha); // sha_not_found when the clone lacks s0
  const [planFile, streamFile] = [join(o.out, 'plan.json'), join(o.out, 'edits.fi')];
  refuseExisting(planFile, streamFile);

  const pool = { rows: rows.length, ad_hoc_rows: adHocRows, skipped_rows: 0, claims: 0, citations: 0, unique: 0, eligible: 0, eligible_claims: 0,
    excluded: { not_regular: 0, not_utf8: 0, not_unique: 0, inconsistent: 0 } as Record<Excluded, number>,
    eligible_by_type: Object.fromEntries(EDIT_TYPES.map((t) => [t, 0])) as Record<EditType, number> };
  const unique = new Map<string, StoredCitation & { target: Target }>(); // the first row of a repeated citation (runs 1-3, packs)
  for (const row of rows) {
    let claims: StoredCitation[][] | undefined;
    try {
      claims = okClaims(JSON.parse(row.claims));
    } catch {
      claims = undefined;
    }
    if (!claims) {
      pool.skipped_rows++;
      continue;
    }
    for (const [claim, cs] of claims.entries()) {
      pool.claims++;
      for (const [citation, c] of cs.entries()) {
        pool.citations++;
        const key = JSON.stringify([c.path, c.start, c.end, c.quoteStart, c.quoteEnd, c.quoteNorm]);
        if (!unique.has(key)) unique.set(key, { ...c, target: { kind: row.kind, id: row.id, claim, citation } });
      }
    }
  }
  pool.unique = unique.size;

  const tree = new Map((await lsTree(top, o.sha)).map((e) => [e.path, e]));
  const files = new Map<string, Promise<{ bytes: Buffer; redacted: string[] }>>();
  const read = (p: string) => {
    let got = files.get(p);
    if (!got) files.set(p, (got = showBlob(top, o.sha, p).then(async (bytes) => ({ bytes, redacted: await redactedLines(bytes, p) }))));
    return got;
  };
  const candidates: { c: StoredCitation & { target: Target }; types: EditType[] }[] = [];
  for (const c of [...unique.values()].sort(byCitation)) {
    const mode = tree.get(c.path)?.mode;
    const file = mode === '100644' || mode === '100755' ? await read(c.path) : undefined;
    const e = file ? eligible(c, file.bytes, file.redacted, tree) : 'not_regular';
    if (typeof e === 'string') {
      pool.excluded[e]++;
      continue;
    }
    candidates.push({ c, types: e });
    for (const t of e) pool.eligible_by_type[t]++;
  }
  pool.eligible = candidates.length;
  pool.eligible_claims = new Set(candidates.map((x) => claimKey(x.c.target))).size;
  if (candidates.length === 0) throw new ChaError('not_found', 'no_claims', `No stored claim at ${o.sha} is eligible (05:519): nothing to edit.`);

  // One seeded stream: a sort key per candidate and type, then each edit's own draws, in order. Each type picks one citation at a
  // time, of a claim with the fewest edits so far (earlier types and this type's earlier picks), lowest key first: 07's one edit per
  // claim where the pool allows, and a claim reused only when no eligible claim with fewer edits is left.
  // ponytail: a scan of the type's candidates per pick (per-type x pool); a heap if the pool ever reaches many thousands.
  const rand = mulberry32(o.seed);
  const short: string[] = [];
  const uses = new Map<string, number>();
  const usesOf = (c: { target: Target }) => uses.get(claimKey(c.target)) ?? 0;
  const picked: { c: StoredCitation & { target: Target }; type: EditType }[] = [];
  for (const type of EDIT_TYPES) {
    const left = candidates.filter((x) => x.types.includes(type)).map((x) => ({ c: x.c, r: rand() }));
    const n = Math.min(o.perType, left.length);
    if (n < o.perType) short.push(`${type}: ${n} eligible citations, fewer than --per-type ${o.perType}`);
    for (let j = 0; j < n; j++) {
      const best = left.reduce((b, x, i) => ((usesOf(x.c) - usesOf(left[b]!.c) || x.r - left[b]!.r) < 0 ? i : b), 0);
      const { c } = left.splice(best, 1)[0]!;
      picked.push({ c, type });
      uses.set(claimKey(c.target), usesOf(c) + 1);
    }
  }
  const sampledClaims = uses.size;
  const warnings = [...(pool.eligible_claims < 60 ? [`only ${pool.eligible_claims} eligible claims, fewer than 60 (05:518, proposed)`] : []),
    ...(sampledClaims < 60 ? [`the edits target ${sampledClaims} distinct claims, fewer than 60 (07 CHA-62)`] : []), ...short];

  const t0 = (await commitTimeMs(top, o.sha)) / 1000;
  const width = String(picked.length).length;
  const edits: PlanEdit[] = [];
  const stream: Buffer[] = [];
  let renames = 0;
  for (const [i, { c, type }] of picked.entries()) {
    const k = i + 1;
    const { bytes, redacted } = await read(c.path);
    const e = applyEdit(bytes, c, redacted, type, k, renames, rand);
    if (type === 'rename') renames++;
    // The gold's precondition (findQuote over the edited index-time lines): the quote once at the constructed lines, or gone for an
    // edit inside it. A failure (a quote across a junction a move made, a redaction that changed) is kept and flagged, never dropped.
    let precondition = true;
    if (e.op.kind === 'modify') {
      const hits = findQuote(await redactedLines(e.op.bytes, c.path), c.quoteNorm);
      precondition = utf8ok(e.op.bytes) && (e.quoteAt ? hits.length === 1 && hits[0]![0] + 1 === e.quoteAt[0] && hits[0]![1] + 1 === e.quoteAt[1] : hits.length === 0);
      if (!precondition) warnings.push(`edit ${k} (${type}): the precondition failed; triage it as a possible gold error`);
    }
    const branch = `cha-edit/${String(k).padStart(width, '0')}`;
    edits.push({ k, branch, type, target: c.target, citation: { path: c.path, start: c.start, end: c.end, quote_start: c.quoteStart, quote_end: c.quoteEnd },
      params: e.params, expected: e.expected, precondition, after_blob: e.op.kind === 'modify' ? blobId(e.op.bytes, o.sha) : e.op.kind === 'rename' ? tree.get(c.path)!.oid : null });
    const when = `${t0 + k} +0000`;
    stream.push(Buffer.from(`commit refs/heads/${branch}\nauthor ${WHO} ${when}\ncommitter ${WHO} ${when}\n`),
      ...dataBlock(Buffer.from(`cha synthetic edit ${k}: ${type} ${c.path}\n`)), Buffer.from(`from ${o.sha}\n`));
    if (e.op.kind === 'modify') stream.push(Buffer.from(`M ${tree.get(c.path)!.mode} inline ${quoted(c.path)}\n`), ...dataBlock(e.op.bytes));
    else if (e.op.kind === 'rename') stream.push(Buffer.from(`R ${quoted(c.path)} ${quoted(e.op.newPath)}\n\n`));
    else stream.push(Buffer.from(`D ${quoted(c.path)}\n\n`));
  }

  const out: Plan & { snapshots: number[]; warnings: string[] } = { version: 1, tool: 'freshness', s0: o.sha, snapshots, seed: o.seed,
    per_type: o.perType, pool, sampled_claims: sampledClaims, warnings, edits };
  mkdirSync(o.out, { recursive: true });
  writeFileSync(planFile, `${JSON.stringify(out, null, 2)}\n`, { flag: 'wx' }); // ids, paths, lines and hashes: no repository text
  writeFileSync(streamFile, Buffer.concat(stream), { flag: 'wx' }); // the repository's code: delete it with the scratch clone
  say(`plan: ${edits.length} edits (seed ${o.seed}, ${o.perType} per type) from ${pool.eligible} eligible citations of ${pool.eligible_claims} claims`);
  for (const w of warnings) say(`warning: ${w}`);
  say(`plan ${resolve(planFile)}`);
  say(`next, in this shell (cmd.exe or Git Bash, not PowerShell): git -C "${top}" fast-import --quiet --date-format=raw < "${resolve(streamFile)}"`);
}

// ---------------------------------------------------------------------------------------------------------------------
// score

export async function scoreRun(o: { db: string; clone: string; out: string }, say: (s: string) => void): Promise<void> {
  const [planFile, resultsFile, partialFile] = [join(o.out, 'plan.json'), join(o.out, 'results.json'), join(o.out, 'results.partial.json')];
  let text: Buffer;
  let p: Plan;
  try {
    text = readFileSync(planFile);
    p = JSON.parse(text.toString('utf8')) as Plan;
  } catch {
    throw new ChaError('invalid', 'bad_plan', `${planFile} is missing or not JSON: run plan first.`);
  }
  if (p?.version !== 1 || p.tool !== 'freshness' || !Array.isArray(p.edits)) throw new ChaError('invalid', 'bad_plan', `${planFile} is not a freshness plan (version 1).`);
  refuseExisting(resultsFile);
  refuseUnlessPartial(partialFile);
  const { original } = indexAt(o.db, p.s0);
  const top = await scratchClone(o.clone, original, o.out, 'score', say);

  // Every branch is checked before any recheck: its parent is s0 and the edited path holds the planned blob (or is gone). rev-parse
  // --verify exits 1, quietly, only for a missing path; any other git failure stays an error.
  // ponytail: the rest of the tree is not compared (the stream is the tool's own, from s0 with only the listed operation);
  // compare lsTree of both commits if a tampered branch is ever suspected.
  const shas: string[] = [];
  const blobAt = (sha: string, path: string) => git(top, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${sha}:${path}`])
    .then((b) => b.toString('utf8').trim(), (e: unknown) => {
      if (e instanceof GitError && e.exitCode === 1) return null;
      throw e;
    });
  for (const e of p.edits) {
    const sha = await resolveCommit(top, `refs/heads/${e.branch}`).catch(() => {
      throw new ChaError('invalid', 'edit_missing', `Branch ${e.branch} is not in ${top}: run plan's fast-import step there.`);
    });
    const parent = await resolveCommit(top, `${sha}^1`).catch(() => '');
    const newPath = e.type === 'rename' ? String(e.params.new_path) : undefined;
    const ok = parent === p.s0 && (newPath === undefined ? (await blobAt(sha, e.citation.path)) === e.after_blob
      : (await blobAt(sha, e.citation.path)) === null && (await blobAt(sha, newPath)) === e.after_blob);
    if (!ok) throw new ChaError('invalid', 'edit_mismatch', `Branch ${e.branch} does not hold edit ${e.k} of the plan: import edits.fi into a fresh scratch clone.`);
    shas.push(sha);
  }

  // The recheck writes freshness and stale, so it runs on a copy (VACUUM INTO: consistent, WAL included); the index keeps its values.
  const startedAt = new Date().toISOString();
  const work = mkdtempSync(join(tmpdir(), 'cha-freshness-'));
  const copy = join(work, 'index.sqlite');
  const results: (Scored & Record<string, unknown>)[] = [];
  try {
    const db = readIndex(o.db);
    try {
      db.prepare('VACUUM INTO ?').run(copy);
    } finally {
      db.close();
    }
    // recheck() takes every ready snapshot: on the copy, those not at s0 (outside the plan's pool) are marked failed, so another
    // snapshot's diff (its commit may be absent from the clone) cannot stop T12, and r.counts cover s0's snapshots only (PR #94 review).
    const w = new Db(copy);
    try {
      w.prepare("UPDATE repos SET status = 'failed', error = 'not at s0: left out of the freshness recheck' WHERE status = 'ready' AND sha <> ?").run(p.s0);
    } finally {
      w.close();
    }
    for (const [i, e] of p.edits.entries()) {
      const r = await recheck(copy, shas[i]!, { root: top });
      const t = e.target;
      const claim = (t.kind === 'answer' ? r.answers.find((a) => a.qa_id === t.id) : r.packs.find((x) => x.pack_id === t.id))?.claims[t.claim];
      const cite = claim?.citations[t.citation];
      if (!claim || !cite || cite.path !== e.citation.path || cite.start_line !== e.citation.start || cite.end_line !== e.citation.end) {
        throw new ChaError('invalid', 'plan_mismatch', `The ${t.kind} ${t.id} citation of edit ${e.k} is not in the index as planned: the index changed after plan.`);
      }
      const got = Object.fromEntries(Object.entries(cite).filter(([key]) => !['path', 'start_line', 'end_line'].includes(key))) as Freshness;
      results.push({ k: e.k, type: e.type, branch: e.branch, edit_sha: shas[i], target: t, path: e.citation.path, expected: e.expected, got,
        claim_status: claim.status, same_path_siblings: claim.citations.filter((x) => x.path === e.citation.path).length - 1,
        precondition: e.precondition, counts: r.counts });
    }
  } catch (err) {
    try { // a failed write is a warning: the scoring error and its exit code are kept (PR #94 review)
      rmSync(partialFile, { force: true }); // absent or an earlier one (refuseUnlessPartial); a new file is never written through a link
      writeFileSync(partialFile, `${JSON.stringify({ version: 1, tool: 'freshness', complete: false, edits: results }, null, 2)}\n`, { flag: 'wx' });
    } catch (writeErr) {
      say(`warning: partial result not written: ${writeErr instanceof Error ? writeErr.message : String(writeErr)}`);
    }
    throw err;
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  }

  const m = score(results);
  const { t12, bugs, ...metrics } = m;
  const preconditionFailed = p.edits.filter((e) => !e.precondition).map((e) => e.k);
  // 05:521 scores "the claim that edit targets"; this tool scores the targeted citation (FR-31's statuses are per citation) and
  // reports the claim-level matrix beside it: the claim's worst status against the target's expected status. A claim with another
  // citation in the target's file is left out (counted): the edit can rightly make that sibling stale, which is no miss.
  const kept = results.filter((r) => r.same_path_siblings === 0);
  const claimLevel = { ...confusion(kept.map((r) => [r.expected.status === 'stale', r.claim_status === 'stale'])), excluded_same_path: results.length - kept.length };
  const distinctClaims = new Set(p.edits.map((e) => claimKey(e.target))).size;
  writeFileSync(resultsFile, `${JSON.stringify({ version: 1, tool: 'freshness', s0: p.s0, seed: p.seed, per_type: p.per_type, plan_sha256: sha256(text),
    complete: true, started_at: startedAt, finished_at: new Date().toISOString(), pool: p.pool,
    edits: results.map((r) => ({ ...r, exact: !bugs.includes(r.k) })),
    metrics: { ...metrics, distinct_claims: distinctClaims, claim_level: claimLevel }, t12, bugs, precondition_failed: preconditionFailed }, null, 2)}\n`, { flag: 'wx' });
  const f = (x: number | null) => (x === null ? 'n/a' : x.toFixed(3));
  say(`T12 (05 4.5 a): precision ${f(m.precision)} (${m.tp}/${m.tp + m.fp}), recall ${f(m.recall)} (${m.tp}/${m.tp + m.fn}), `
    + `reason accuracy ${f(m.reason_accuracy)} (${m.reason_correct}/${m.tp}): ${t12}`);
  say(`confusion: TP ${m.tp}, FP ${m.fp}, FN ${m.fn}, TN ${m.tn}; moved ranges ${m.moved_range.correct}/${m.moved_range.n} correct; `
    + `exact ${m.exact.correct}/${m.exact.n}; ${distinctClaims} distinct claims; bugs: ${bugs.length > 0 ? bugs.join(', ') : 'none'}`
    + (preconditionFailed.length > 0 ? ` (precondition failed: ${preconditionFailed.join(', ')})` : ''));
  say(`claim level (each target's claim, worst citation): TP ${claimLevel.tp}, FP ${claimLevel.fp}, FN ${claimLevel.fn}, TN ${claimLevel.tn}; `
    + `${claimLevel.excluded_same_path} left out (another citation in the target's file)`);
  say(`results ${resolve(resultsFile)}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Entry point

const USAGE = 'usage: freshness plan --db <index> --sha <s0> --clone <scratch clone> --out <folder> [--seed <n>] [--per-type <n>]\n'
  + '       freshness score --db <index> --clone <scratch clone> --out <folder>';
const PATHS = { db: { type: 'string' }, clone: { type: 'string' }, out: { type: 'string' } } as const;
const required = (v: string | undefined): string => {
  if (v === undefined) throw new ChaError('invalid', 'bad_argument', USAGE);
  return v;
};
const integer = (v: string | undefined, fallback: number, min: number, max: number, name: string): number => {
  if (v === undefined) return fallback;
  const x = /^\d+$/.test(v) ? Number(v) : NaN;
  if (!(x >= min && x <= max)) throw new ChaError('invalid', 'bad_argument', `${name} must be an integer from ${min} to ${max}.`);
  return x;
};

/** `plan` or `score`; errors on stderr as `freshness: <code>: <message>`; exit 0 (T12 met or missed alike), 2 or 1. */
export async function main(argv: string[], out: NodeJS.WritableStream = process.stdout, env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const say = (s: string) => { out.write(`${s}\n`); };
  try {
    const [sub, ...rest] = argv;
    if (sub === 'plan') {
      const v = studyArgs(rest, { ...PATHS, sha: { type: 'string' }, seed: { type: 'string' }, 'per-type': { type: 'string' } });
      const [db, sha, clone, dir] = [required(v.db), required(v.sha), required(v.clone), required(v.out)];
      if (!isFullSha(sha)) throw new ChaError('invalid', 'bad_sha', '--sha must be the snapshot\'s full lowercase commit SHA.');
      const seed = integer(v.seed, 1, 0, 4_294_967_295, '--seed');
      const perType = integer(v['per-type'], 10, 1, 1_000, '--per-type');
      // git.ts drops these for the tool's own commands, but the student's fast-import would follow them (an empty one too) away from
      // the scratch clone (PR #94 review): refused before anything is written. Windows' process.env matches any case.
      const redirects = ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY'].filter((k) => env[k] !== undefined);
      if (redirects.length > 0) {
        throw new ChaError('invalid', 'git_env', `Unset ${redirects.join(', ')} in this shell first: the fast-import step would follow them instead of the scratch clone.`);
      }
      await plan({ db, sha, clone, out: dir, seed, perType }, say);
    } else if (sub === 'score') {
      const v = studyArgs(rest, PATHS);
      await scoreRun({ db: required(v.db), clone: required(v.clone), out: required(v.out) }, say);
    } else {
      throw new ChaError('invalid', 'bad_argument', USAGE);
    }
    return 0;
  } catch (e) {
    process.stderr.write(`${errorLine('freshness', e)}\n`);
    return exitCode(e);
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
