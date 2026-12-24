// Git history mining (04 section 3.5; FR-10, FR-11, SEC-13): authors and per-file authorship at the pinned SHA.
// DOA and truck factor are analysis.ts (CHA-22, CHA-23); this module only records their inputs.
import { isUtf8 } from 'node:buffer';
import { createHmac } from 'node:crypto';
import { ChaError, isFullSha, wildcardMatch, type Config } from './config';
import { git, gitStream } from './git';
import { keptFiles, replaceAuthorship, type AuthorRow, type AuthorshipRow, type Database, type RepoRow } from './store';

// FR-10's command, oldest commit first; git.ts adds --no-ext-diff and --no-textconv after `log`. --root and
// --encoding=UTF-8 override log.showRoot=false (which drops the root commit's numstat) and i18n.logOutputEncoding
// (which re-encodes names), so the user's git configuration cannot change the result (checked on git 2.43, W1).
// --raw adds each file's status, which tells a new file (A) from an edit; numstat alone cannot. %P and --date-order
// (no parent listed after its child, even with clock skew) let the lineage follow each commit's own ancestry.
// Merges are listed, unlike FR-10's --no-merges, but never count as anyone's change: --diff-merges=first-parent gives
// each merge one diff, against its first parent, so the walk can pass through it. --no-abbrev gives full blob ids,
// which tell whether a merge kept another parent's version of a file.
// ponytail: git diffs every merge, with rename detection; 600 back-merges that each carry a 1000-file inexact rename
// took 37 s of git time (W1 probe; NFR-02 allows 30 min). Read merges in a second log with --no-renames if that matters.
const LOG = ['log', '--use-mailmap', '--diff-merges=first-parent', '--find-renames', '--raw', '--no-abbrev', '--numstat', '-z',
  '--reverse', '--date-order', '--root', '--encoding=UTF-8', '--format=%x1e%H%x00%P%x00%at%x00%aN%x00%aE'];

interface Change { path: string; from: string | undefined; added: number; deleted: number }
/** A commit and its diff against its first parent; status and blob are each changed path's --raw status and new blob id. */
interface Commit {
  sha: string; parents: string[]; timeMs: number; name: string; email: string;
  changes: Change[]; status: Map<string, string>; blob: Map<string, string>;
}

const truncated = () => new Error('git log output ended inside a record');

/**
 * The stream's NUL-terminated fields as Latin-1 strings, one character per byte, so a file name that is not UTF-8 keeps
 * its bytes and cannot collide with another (UTF-8 decoding turns every invalid byte into U+FFFD). `text` decodes a
 * name or e-mail; mineHistory decodes paths on output.
 */
async function* fields(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  let rest = Buffer.alloc(0);
  for await (const chunk of chunks) {
    const buf = Buffer.concat([rest, chunk]);
    let start = 0;
    for (let nul = buf.indexOf(0); nul >= 0; nul = buf.indexOf(0, start)) {
      yield buf.toString('latin1', start, nul);
      start = nul + 1;
    }
    rest = buf.subarray(start);
  }
  if (rest.length > 0) throw truncated();
}

/** A field's bytes as UTF-8 (--encoding=UTF-8 re-encodes names and e-mails). */
const text = (field: string) => Buffer.from(field, 'latin1').toString('utf8');

/**
 * Commits from `git log -z --numstat` with the LOG format; layout checked on fixtures with git 2.43 (W1):
 * "\x1e<sha>\0<parent shas>\0<at>\0<aN>\0<aE>\0", then, if files changed, "\n", per file the --raw record
 * ":<mode> <mode> <oid> <oid> <status>\0<path>\0" (status R<score> has "<old path>\0<new path>\0"), and then per file
 * "<added>\t<deleted>\t<path>\0", or "<added>\t<deleted>\t\0<old path>\0<new path>\0" for a rename. Binary files show "-" for both counts.
 * An empty commit, or a merge with its first parent's tree, is its header alone. Header values and rename paths are
 * taken by position, so no name or path can break the parse. Errors never quote a field: an e-mail must not reach a log (SEC-13).
 * git prints an empty %at for an author date it cannot read (none, or a malformed date or time zone: fsck badDate, badTimezone,
 * missingSpaceBeforeDate); such a commit counts as time 0. So does a date too large for a safe integer of milliseconds
 * (fsck badDateOverflow, which git's own %ad shows as 1970), so stored times stay integers. An author line git cannot
 * split (fsck missingEmail) also prints %aN and %aE as literal text; that is still an error, so such commits never merge
 * into one made-up author.
 */
async function* commits(chunks: AsyncIterable<Buffer>): AsyncGenerator<Commit> {
  const it = fields(chunks);
  const next = async (): Promise<string> => {
    const r = await it.next();
    if (r.done) throw truncated();
    return r.value;
  };
  let commit: Commit | undefined;
  for await (const field of it) {
    if (field.startsWith('\x1e')) {
      if (commit) yield commit;
      const sha = field.slice(1);
      const parents = (await next()).split(' ').filter(Boolean); // a root commit has none
      const at = await next();
      const [name, email] = [text(await next()), text(await next())];
      const unsplit = at === '' && name === '%aN' && email === '%aE'; // git's output for an author line it cannot split
      if (!isFullSha(sha) || !parents.every(isFullSha) || !/^\d*$/.test(at) || unsplit) throw new Error('Unexpected git log header');
      const ms = Number(at) * 1000; // 0 for an empty %at
      commit = { sha, parents, timeMs: Number.isSafeInteger(ms) ? ms : 0, name, email, changes: [], status: new Map(), blob: new Map() };
      continue;
    }
    const raw = /^\n?:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) ([A-Z])\d*$/.exec(field);
    if (raw) {
      if (!commit) throw new Error('Unexpected git log record');
      let path = await next();
      if (raw[2] === 'R' || raw[2] === 'C') path = await next(); // the numstat record carries the old path
      commit.status.set(path, raw[2]!);
      commit.blob.set(path, raw[1]!);
      continue;
    }
    const m = /^\n?(\d+|-)\t(\d+|-)\t(.*)$/s.exec(field);
    if (!commit || !m) throw new Error('Unexpected git log record');
    let path = m[3]!;
    let from: string | undefined;
    if (path === '') {
      from = await next();
      path = await next();
    }
    const count = (s: string | undefined) => (s === '-' ? 0 : Number(s));
    commit.changes.push({ path, from, added: count(m[1]), deleted: count(m[2]) });
  }
  if (commit) yield commit;
}

type Share = Omit<AuthorshipRow, 'path' | 'email_hash' | 'others_changes'>;
type Lineage = Map<string, Share>; // e-mail hash -> that author's share of one file's history

/** `born`: path at the SHA -> the commit that started its lineage (FR-16's imported-history check). */
export interface History { commits: number; authors: AuthorRow[]; rows: AuthorshipRow[]; born: Map<string, string> }

/**
 * Folds the log, oldest commit first, into authors (in order of first appearance) and one row per file
 * lineage and author (04 section 3.5). Authors are grouped by the HMAC-SHA-256 of the lowercased e-mail,
 * keyed by the salt (SEC-13); the raw address is never kept. FA is the author of the commit in which a
 * lineage first appears; DL their commits to it; AC the other non-bot authors' commits (FR-11). Bot rows are
 * kept, so they can be listed as excluded identities.
 * A change counts for the lineage its path had in the commit's own parent, found by walking first parents, so an
 * edit from a branch that forked before a rename counts for the renamed file whatever order the log lists them in; a
 * new file (status A) starts its own lineage, and a commit is one change to a lineage however many of its paths it
 * touches. A merge is no one's change. Each path its first-parent diff changed takes the lineage of another parent whose
 * version (blob) it kept; else the first parent's (for a rename, the old path's); else, for a path the first parent
 * lacked, another parent's; else that of a same-named file with that blob in another parent (a move the merge made, as
 * git's directory-rename detection and subtree imports do). The rows are the paths as they stand at the snapshot SHA.
 * Lineages are keyed by a path's bytes, so two names that are not UTF-8 stay apart; such names get no row.
 * ponytail: a delete (D) does not end a lineage, so a path deleted and later re-added continues its old lineage (and
 * its creator); record D as null if that matters. Every change is recorded, so memory grows with the history's file
 * changes; that keeps each walk down to the path's previous change on its chain.
 */
export async function mineHistory(log: AsyncIterable<Buffer>, salt: string, botPatterns: string[], signal?: AbortSignal): Promise<History> {
  if (salt === '') throw new ChaError('invalid', 'bad_setting', 'The author-hash salt is empty; author e-mails are never hashed without a key (SEC-13).');
  const authors = new Map<string, AuthorRow>();
  // ponytail: a lineage a merge invents for a move with no source has no birth, so its file counts for no commit.
  const birth = new Map<Lineage, string>(); // lineage -> the commit that started it
  const position = new Map<string, number>(); // sha -> its place in the log
  const firstParent: (number | undefined)[] = []; // place -> its first parent's place
  // path -> every commit that changed it, with the lineage it then had (null: renamed away) and its blob. While they all
  // name one lineage that is the answer; once they differ, a walk down first parents finds the commit's own.
  type Entry = [Lineage | null, string | undefined];
  const paths = new Map<string, { first: number; latest: number; last: Lineage | null; mixed: boolean; at: Map<number, Entry> }>();
  const withBlob = new Map<string, Set<string>>(); // blob id -> every path that has had it
  const present = (blob: string | undefined): blob is string => blob !== undefined && !/^0+$/.test(blob); // not deleted
  const record = (path: string, i: number, l: Lineage | null, blob: string | undefined) => {
    const p = paths.get(path);
    if (!p) paths.set(path, { first: i, latest: i, last: l, mixed: false, at: new Map([[i, [l, blob]]]) });
    else {
      p.mixed ||= p.last !== l;
      p.latest = i;
      p.last = l;
      p.at.set(i, [l, blob]);
    }
    if (present(blob)) withBlob.set(blob, (withBlob.get(blob) ?? new Set()).add(path));
  };
  /** The path's record at the commit in `place`: the nearest one on its first-parent chain (places only decrease). */
  const find = (path: string, place: number | undefined): Entry | undefined => {
    const p = paths.get(path);
    for (let q = place; p && q !== undefined && q >= p.first; q = firstParent[q]) {
      const e = p.at.get(q);
      if (e) return e;
    }
    return undefined;
  };
  /** The path's lineage at the commit in `place`, for a path that exists there. */
  const at = (path: string, place: number | undefined): Lineage | undefined => {
    const p = paths.get(path);
    return (p?.mixed ? find(path, place)?.[0] : p?.last) ?? undefined;
  };
  /** The path's lineage and blob at the commit in `place`, if the path exists there. */
  const live = (path: string, place: number | undefined): [Lineage, string] | undefined => {
    const [l, blob] = find(path, place) ?? [];
    return l && present(blob) ? [l, blob] : undefined;
  };
  /**
   * For a path no parent had, a move the merge made (git's directory-rename detection keeps the file name): the lineage
   * of a file with that name and blob in another parent that the merge does not keep in place. `taken` holds the paths
   * the merge changed and the sources already picked (the pick joins it); `removed`, the paths its diff deletes or
   * renames away. Any other path keeps the first parent's file, so a candidate whose lineage that is stayed put.
   * Candidates sharing a longer path tail come first, then the most recently changed, and only they are walked.
   */
  const movedFrom = (path: string, blob: string | undefined, parents: (number | undefined)[], taken: Set<string>,
    removed: Set<string>): Lineage | undefined => {
    if (!present(blob)) return undefined;
    const segments = path.split('/').reverse();
    const tail = (q: string) => {
      const other = q.split('/').reverse();
      let n = 0;
      while (n < segments.length && segments[n] === other[n]) n++;
      return n; // 0 for another file name
    };
    const ranked = [...(withBlob.get(blob) ?? [])].filter((q) => !taken.has(q)).map((q) => [q, tail(q), paths.get(q)!.latest] as const)
      .filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1] || y[2] - x[2]);
    for (const [q] of ranked) {
      const e = parents.slice(1).map((p) => live(q, p)).find((e) => e?.[1] === blob);
      if (e && (removed.has(q) || live(q, parents[0])?.[0] !== e[0])) {
        taken.add(q);
        return e[0];
      }
    }
    return undefined;
  };
  let count = 0;
  for await (const c of commits(log)) {
    if (signal?.aborted) throw new ChaError('cancelled', 'cancelled', 'Indexing was cancelled.');
    const i = firstParent.length;
    const parents = c.parents.map((p) => position.get(p));
    firstParent.push(parents[0]);
    position.set(c.sha, i);

    if (parents.length > 1) {
      const gone: string[] = [];
      const set: [string, Lineage | null, string | undefined][] = [];
      const moves: [string, string | undefined][] = [];
      for (const f of c.changes) {
        const [status, blob] = [c.status.get(f.path), c.blob.get(f.path)];
        if (f.from !== undefined) gone.push(f.from);
        if (status === 'D') {
          set.push([f.path, at(f.path, parents[0]) ?? null, blob]); // a delete keeps the lineage (see the ponytail note)
          continue;
        }
        const mine = f.from !== undefined ? at(f.from, parents[0]) : status === 'A' ? undefined : at(f.path, parents[0]);
        const others = parents.slice(1).map((q) => live(f.path, q)).filter((e): e is [Lineage, string] => e !== undefined && e[0] !== mine);
        // Another parent's version kept byte for byte wins; with nothing from the first parent, any other parent's.
        const kept = others.find(([, b]) => b === blob) ?? (mine ? undefined : others[0]);
        const l = kept?.[0] ?? mine;
        if (l) set.push([f.path, l, blob]);
        else moves.push([f.path, blob]);
      }
      // Deepest first, so nested files of a moved directory each take their own source.
      const taken = new Set(c.changes.filter((f) => c.status.get(f.path) !== 'D').map((f) => f.path));
      const removed = new Set([...gone, ...c.changes.filter((f) => c.status.get(f.path) === 'D').map((f) => f.path)]);
      moves.sort(([a], [b]) => b.split('/').length - a.split('/').length);
      for (const [path, blob] of moves) set.push([path, movedFrom(path, blob, parents, taken, removed) ?? new Map<string, Share>(), blob]);
      for (const path of gone) record(path, i, null, undefined);
      for (const [path, l, blob] of set) record(path, i, l, blob);
      continue;
    }
    count++;
    const hash = createHmac('sha256', salt).update(c.email.toLowerCase()).digest('hex');
    const name = c.name.includes('@') || c.name.trim() === '' ? `author-${hash.slice(0, 8)}` : c.name;
    const bot = botPatterns.some((p) => wildcardMatch(p, c.name) || wildcardMatch(p, c.email));
    const a = authors.get(hash);
    if (!a) {
      authors.set(hash, { display_name: name, email_hash: hash, is_bot: bot ? 1 : 0, first_commit_at: c.timeMs, last_commit_at: c.timeMs });
    } else {
      a.display_name = name; // the latest name this e-mail used
      if (bot) a.is_bot = 1;
      a.first_commit_at = Math.min(a.first_commit_at, c.timeMs);
      a.last_commit_at = Math.max(a.last_commit_at, c.timeMs);
    }

    const born = new Set<Lineage>();
    const start = (): Lineage => {
      const l: Lineage = new Map();
      born.add(l);
      birth.set(l, c.sha);
      return l;
    };
    // A commit's renames move together, so a swap (a -> b, b -> a) keeps each file's own history.
    const renames = c.changes.filter((f) => f.from !== undefined);
    const moved = renames.map((f) => at(f.from!, parents[0]));
    for (const f of renames) record(f.from!, i, null, undefined);
    const here = new Map<string, Lineage>();
    renames.forEach((f, k) => {
      const l = moved[k] ?? start();
      record(f.path, i, l, c.blob.get(f.path));
      here.set(f.path, l);
    });
    const counted = new Set<Lineage>(); // a commit is one change to a lineage, however many of its paths it touches
    for (const f of c.changes) {
      let l = here.get(f.path);
      if (!l) {
        // A new file continues a lineage only where this commit's own ancestry deleted the path (see the ponytail note).
        l = (c.status.get(f.path) === 'A' ? find(f.path, parents[0])?.[0] : at(f.path, parents[0])) ?? start();
        record(f.path, i, l, c.blob.get(f.path));
      }
      const s = l.get(hash) ?? { created_file: 0, changes: 0, lines_added: 0, lines_deleted: 0, last_change_at: c.timeMs };
      if (born.has(l)) s.created_file = 1;
      if (!counted.has(l)) s.changes++;
      counted.add(l);
      s.lines_added += f.added;
      s.lines_deleted += f.deleted;
      s.last_change_at = Math.max(s.last_change_at, c.timeMs);
      l.set(hash, s);
    }
  }
  const isBot = (h: string) => authors.get(h)?.is_bot === 1;
  const rows: AuthorshipRow[] = [];
  const bornAt = new Map<string, string>();
  const head = firstParent.length - 1;
  for (const raw of paths.keys()) {
    const l = at(raw, head);
    const bytes = Buffer.from(raw, 'latin1');
    // A name that is not UTF-8 has no row: the inventory reads it as U+FFFD and skips it (unsafe_path, ingest.ts).
    if (!l || !isUtf8(bytes)) continue;
    const path = bytes.toString('utf8');
    const sha = birth.get(l);
    if (sha) bornAt.set(path, sha);
    let human = 0;
    for (const [h, s] of l) if (!isBot(h)) human += s.changes;
    for (const [h, s] of l) rows.push({ path, email_hash: h, ...s, others_changes: human - (isBot(h) ? 0 : s.changes) });
  }
  return { commits: count, authors: [...authors.values()], rows, born: bornAt };
}

/** What the mining stage needs; ingest.ts's IndexContext fits as it is. */
export interface MineContext {
  db: Database;
  snapshot: RepoRow;
  root: string;
  salt: string;
  config: Pick<Config, 'botPatterns'>;
  stats: Record<string, unknown>;
  signal?: AbortSignal;
}

/**
 * Index stage `mine` (04 section 3.4.1 step 4): mines the history reachable from the snapshot's SHA and
 * replaces its authors and file_authorship rows in one transaction; files.revisions follows (store.ts).
 * Runs after the inventory: only files at the SHA without a skip reason keep authorship (FR-02), whether
 * or not they lie under the index prefix.
 * The .mailmap is the one at the SHA (FR-01, NFR-04): in a work tree git reads `<work tree>/.mailmap` first, so
 * the log runs inside the git directory, which git.ts makes the work tree for this call (--work-tree=., so a core.worktree
 * setting cannot bring the work tree back), with mailmap.blob pinned to `<sha>:.mailmap` and mailmap.file emptied
 * (a user's global mailmap.file would otherwise apply). git.ts's binary check ran against the work tree for the
 * rev-parse just before. Checked on git 2.43 (W1; the core.worktree case in gitmine.test.mts).
 * ponytail: a .mailmap put by hand inside the git directory is still read, and a user setting
 * safe.bareRepository=explicit makes git 2.43 refuse to run inside the git directory (later git may exempt .git
 * folders: not checked); parse the .mailmap blob in CHA if either matters.
 */
export async function mine(ctx: MineContext): Promise<void> {
  const { db, snapshot } = ctx;
  if (!isFullSha(snapshot.sha)) throw new ChaError('invalid', 'bad_sha', 'Expected a full hexadecimal commit SHA.');
  const gitDir = (await git(ctx.root, ['rev-parse', '--absolute-git-dir'])).toString('utf8').replace(/\n$/, '');
  const log = gitStream(gitDir, [...LOG, snapshot.sha, '--'], [`mailmap.blob=${snapshot.sha}:.mailmap`, 'mailmap.file=']);
  const history = await mineHistory(log, ctx.salt, ctx.config.botPatterns, ctx.signal);
  const kept = keptFiles(db, snapshot.id).map((f) => f.path);
  const keep = new Set(kept);
  await replaceAuthorship(db, snapshot.id, history.authors, history.rows.filter((r) => keep.has(r.path)), ctx.signal);
  // FR-16 input: the commit that started the most kept files' lineages (a renamed file counts for its creation), the
  // first on a tie in path order; analysis.ts warns when it is more than half the kept files.
  const added = new Map<string, number>();
  for (const path of kept) {
    const sha = history.born.get(path);
    if (sha) added.set(sha, (added.get(sha) ?? 0) + 1);
  }
  let largest: { sha: string; added: number; files: number } | undefined;
  for (const [sha, n] of added) if (!largest || n > largest.added) largest = { sha, added: n, files: kept.length };
  Object.assign(ctx.stats, { commits: history.commits, authors: history.authors.length, ...(largest && { largest_add: largest }) });
}
