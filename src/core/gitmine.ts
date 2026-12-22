// Git history mining (04 section 3.5; FR-10, FR-11, SEC-13): authors and per-file authorship at the pinned SHA.
// DOA and truck factor are analysis.ts (CHA-22, CHA-23); this module only records their inputs.
import { createHmac } from 'node:crypto';
import { ChaError, isFullSha, wildcardMatch, type Config } from './config';
import { git, gitStream } from './git';
import { keptPaths, replaceAuthorship, type AuthorRow, type AuthorshipRow, type Database, type RepoRow } from './store';

// FR-10's command, oldest commit first; git.ts adds --no-ext-diff and --no-textconv after `log`. --root and
// --encoding=UTF-8 override log.showRoot=false (which drops the root commit's numstat) and i18n.logOutputEncoding
// (which re-encodes names), so the user's git configuration cannot change the result (checked on git 2.43, W1).
// --raw adds each file's status, which tells a new file (A) from an edit; numstat alone cannot. %P and --date-order
// (no parent listed after its child, even with clock skew) let the lineage follow each commit's own ancestry.
const LOG = ['log', '--use-mailmap', '--no-merges', '--find-renames', '--raw', '--numstat', '-z', '--reverse', '--date-order',
  '--root', '--encoding=UTF-8', '--format=%x1e%H%x00%P%x00%at%x00%aN%x00%aE'];

interface Change { path: string; from: string | undefined; added: number; deleted: number }
interface Commit { sha: string; parent: string | undefined; timeMs: number; name: string; email: string; changes: Change[]; created: Set<string> }

const truncated = () => new Error('git log output ended inside a record');

/** The stream's NUL-terminated fields, each decoded once complete (a UTF-8 character can span two chunks). */
async function* fields(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  let rest = Buffer.alloc(0);
  for await (const chunk of chunks) {
    const buf = Buffer.concat([rest, chunk]);
    let start = 0;
    for (let nul = buf.indexOf(0); nul >= 0; nul = buf.indexOf(0, start)) {
      yield buf.toString('utf8', start, nul);
      start = nul + 1;
    }
    rest = buf.subarray(start);
  }
  if (rest.length > 0) throw truncated();
}

/**
 * Commits from `git log -z --numstat` with the LOG format; layout checked on fixtures with git 2.43 (W1):
 * "\x1e<sha>\0<parent shas>\0<at>\0<aN>\0<aE>\0", then, if files changed, "\n", per file the --raw record
 * ":<mode> <mode> <oid> <oid> <status>\0<path>\0" (status R<score> has "<old path>\0<new path>\0"), and then per file
 * "<added>\t<deleted>\t<path>\0", or "<added>\t<deleted>\t\0<old path>\0<new path>\0" for a rename. Binary files show "-" for both counts.
 * An empty commit is its header alone. Header values and rename paths are taken by position, so no name or
 * path can break the parse. Errors never quote a field: an e-mail must not reach a log (SEC-13).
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
      const parents = (await next()).split(' ').filter(Boolean); // a root commit has none; --no-merges leaves at most one
      const at = await next();
      if (!isFullSha(sha) || !parents.every(isFullSha) || !/^\d+$/.test(at)) throw new Error('Unexpected git log header');
      commit = { sha, parent: parents[0], timeMs: Number(at) * 1000, name: await next(), email: await next(), changes: [], created: new Set() };
      continue;
    }
    const raw = /^\n?:\d+ \d+ [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(field);
    if (raw) {
      if (!commit) throw new Error('Unexpected git log record');
      const path = await next();
      if (raw[1] === 'A') commit.created.add(path);
      else if (raw[1] === 'R' || raw[1] === 'C') await next(); // the numstat record carries the rename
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

export interface History { commits: number; authors: AuthorRow[]; rows: AuthorshipRow[] }

/**
 * Folds the log, oldest commit first, into authors (in order of first appearance) and one row per file
 * lineage and author (04 section 3.5). Authors are grouped by the HMAC-SHA-256 of the lowercased e-mail,
 * keyed by the salt (SEC-13); the raw address is never kept. FA is the author of the commit in which a
 * lineage first appears; DL their commits to it; AC the other non-bot authors' commits (FR-11). Bot rows are
 * kept, so they can be listed as excluded identities.
 * A change counts for the lineage its path had in the commit's own parent, found on the first-parent chain, so an
 * edit from a branch that forked before a rename counts for the renamed file even when the log lists a re-created
 * old path first; a new file (status A) starts its own lineage. The rows are the paths as the log leaves them.
 * ponytail: the --raw status is read only for A, so a path deleted and later re-added continues its old lineage
 * (and its creator). End the lineage on status D if that matters. The walk stops at a merge (--no-merges leaves
 * its parents out) and then takes the path's state in log order; list merges with --diff-merges=first-parent if that matters.
 */
export async function mineHistory(log: AsyncIterable<Buffer>, salt: string, botPatterns: string[], signal?: AbortSignal): Promise<History> {
  if (salt === '') throw new ChaError('invalid', 'bad_setting', 'The author-hash salt is empty; author e-mails are never hashed without a key (SEC-13).');
  const authors = new Map<string, AuthorRow>();
  const lineage = new Map<string, Lineage>(); // path -> its history in log order; a rename moves the entry
  const position = new Map<string, number>(); // sha -> its place in the log
  const firstParent: (number | undefined)[] = []; // place -> its parent's place, when the log listed the parent
  // path -> the commits that changed its lineage (null: renamed away). Changes that keep it are marked only once the
  // path has had two states, so a path that only ever had one needs no walk.
  const marks = new Map<string, { first: number; last: Lineage | null; mixed: boolean; at: Map<number, Lineage | null> }>();
  const mark = (path: string, i: number, l: Lineage | null) => {
    const m = marks.get(path);
    if (!m) marks.set(path, { first: i, last: l, mixed: false, at: new Map([[i, l]]) });
    else if (m.mixed || m.last !== l) {
      m.mixed = true;
      m.last = l;
      m.at.set(i, l);
    }
  };
  /** The path's lineage in the parent of commit i: the nearest mark on its first-parent chain (places only decrease). */
  const inParent = (path: string, i: number): Lineage | undefined => {
    const m = marks.get(path);
    if (!m?.mixed) return m?.last ?? undefined;
    for (let p = firstParent[i]; p !== undefined && p >= m.first; p = firstParent[p]) {
      if (m.at.has(p)) return m.at.get(p) ?? undefined;
    }
    return undefined;
  };
  let count = 0;
  for await (const c of commits(log)) {
    if (signal?.aborted) throw new ChaError('cancelled', 'cancelled', 'Indexing was cancelled.');
    const i = count++;
    firstParent.push(c.parent === undefined ? undefined : position.get(c.parent));
    position.set(c.sha, i);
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
      return l;
    };
    // A commit's renames move together, so a swap (a -> b, b -> a) keeps each file's own history. The old path's
    // log-order entry goes only if it is the lineage that moved (not a file re-created there on another branch).
    const renames = c.changes.filter((f) => f.from !== undefined);
    const moved = renames.map((f) => inParent(f.from!, i) ?? lineage.get(f.from!));
    renames.forEach((f, k) => {
      if (lineage.get(f.from!) === moved[k]) lineage.delete(f.from!);
      mark(f.from!, i, null);
    });
    const here = new Map<string, Lineage>();
    renames.forEach((f, k) => {
      const l = moved[k] ?? start();
      lineage.set(f.path, l);
      here.set(f.path, l);
    });
    for (const f of c.changes) {
      let l = here.get(f.path) ?? (c.created.has(f.path) ? lineage.get(f.path) : inParent(f.path, i) ?? lineage.get(f.path));
      if (!l) lineage.set(f.path, (l = start()));
      mark(f.path, i, l);
      const s = l.get(hash) ?? { created_file: 0, changes: 0, lines_added: 0, lines_deleted: 0, last_change_at: c.timeMs };
      if (born.has(l)) s.created_file = 1;
      s.changes++;
      s.lines_added += f.added;
      s.lines_deleted += f.deleted;
      s.last_change_at = Math.max(s.last_change_at, c.timeMs);
      l.set(hash, s);
    }
  }
  const isBot = (h: string) => authors.get(h)?.is_bot === 1;
  const rows: AuthorshipRow[] = [];
  for (const [path, l] of lineage) {
    let human = 0;
    for (const [h, s] of l) if (!isBot(h)) human += s.changes;
    for (const [h, s] of l) rows.push({ path, email_hash: h, ...s, others_changes: human - (isBot(h) ? 0 : s.changes) });
  }
  return { commits: count, authors: [...authors.values()], rows };
}

/** What the mining stage needs; the CLI's IndexContext fits as it is. */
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
  const kept = new Set(keptPaths(db, snapshot.id));
  replaceAuthorship(db, snapshot.id, history.authors, history.rows.filter((r) => kept.has(r.path)));
  Object.assign(ctx.stats, { commits: history.commits, authors: history.authors.length });
}
