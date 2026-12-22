import * as cp from 'node:child_process';
import { createHmac } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { mine, mineHistory, type MineContext } from '../../src/core/gitmine.js';
import { inventory } from '../../src/core/ingest.js';
import { open, upsertSnapshot, type Database, type NewSnapshot, type RepoRow } from '../../src/core/store.js';

// Git spy (06 section 2): every process git.ts starts is recorded.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, spawn: vi.fn(real.spawn) };
});

const HISTORY = resolve('.fixtures/history');
const HEAD = 'af0eade17a4cfabd51b19075c25cc8045a2dda68';
const SALT = 'unit-test-salt'; // a fixed test value, as CHA_SALT is in CI (04 section 5.3)
const hmac = (email: string, salt = SALT) => createHmac('sha256', salt).update(email).digest('hex');
const day = (n: number) => Date.UTC(2026, 0, n, 9); // fixture commit n (06 section 3.1)

const CONFIG = parseConfig({ generationModel: 'g', embeddingModel: 'e', moduleRoot: 'src' });
const SNAPSHOT: NewSnapshot = {
  repo_root: HISTORY, sha: HEAD, commit_time_ms: day(30), visibility: 'public', embed_model: 'm', embed_dim: 4,
  embed_prefix_version: 'none', grammar_versions: '{}', module_root: 'src', index_prefix: '',
};

let dir: string;
let db: Database;
let ctx: MineContext;

/** A snapshot row with its files rows from the real inventory stage, as `cha index` runs them before mining. */
async function inventoried(indexPrefix = ''): Promise<RepoRow> {
  const snapshot = upsertSnapshot(db, { ...SNAPSHOT, index_prefix: indexPrefix });
  await inventory({ db, snapshot, root: HISTORY, config: { ...CONFIG, indexPrefix }, stats: {} });
  return snapshot;
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cha-gitmine-'));
  db = open(join(dir, 'history.sqlite'), { create: true });
  ctx = { db, snapshot: await inventoried(), root: HISTORY, salt: SALT, config: CONFIG, stats: {} };
  vi.mocked(cp.spawn).mockClear();
});
afterEach(async () => {
  if (db.isOpen) db.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

type Row = { path: string; name: string; fa: number; dl: number; ac: number; added: number; deleted: number; last: number };
const shares = (repoId = ctx.snapshot.id) => db.prepare(`SELECT f.path, a.display_name AS name, fa.created_file AS fa, fa.changes AS dl,
    fa.others_changes AS ac, fa.lines_added AS added, fa.lines_deleted AS deleted, fa.last_change_at AS last
  FROM file_authorship fa JOIN files f ON f.id = fa.file_id JOIN authors a ON a.id = fa.author_id
  WHERE fa.repo_id = ? ORDER BY f.path, a.id`).all(repoId) as Row[];
const authors = () => db.prepare('SELECT display_name, email_hash, is_bot, first_commit_at, last_commit_at FROM authors ORDER BY id').all();

describe('git history mining on the history fixture (06 section 3.2)', () => {
  it('records FA, DL and AC per file and author as in the commit plan (TC-16, TC-17, TC-18)', async () => {
    await mine(ctx);
    // [path, author, FA, DL, AC]: 06 section 3.2's table for F1-F6, plus the files DOA leaves out of scope.
    expect(shares().map((r) => [r.path, r.name, r.fa, r.dl, r.ac])).toEqual([
      ['.mailmap', 'Avery Lane', 1, 1, 0],
      ['README.md', 'Avery Lane', 1, 1, 1],
      ['README.md', 'Casey Hart', 0, 1, 1],
      ['src/owner/OwnerDefaults.java', 'Avery Lane', 0, 1, 1], // AC 1, not 2: the bot's commit is not counted
      ['src/owner/OwnerDefaults.java', 'dependabot[bot]', 1, 1, 2], // stored for the excluded list, is_bot = 1
      ['src/owner/OwnerDefaults.java', 'Blake Moss', 0, 1, 1],
      ['src/owner/OwnerMapper.java', 'Avery Lane', 1, 3, 1], // commits 6 and 16 by "A. Lane" count for Avery
      ['src/owner/OwnerMapper.java', 'Casey Hart', 0, 1, 3],
      ['src/owner/OwnerService.java', 'Avery Lane', 1, 4, 1], // commits 3 and 4 were to OwnerManager.java
      ['src/owner/OwnerService.java', 'Blake Moss', 0, 1, 4],
      ['src/owner/OwnerValidator.java', 'Avery Lane', 0, 2, 4],
      ['src/owner/OwnerValidator.java', 'Casey Hart', 1, 2, 4],
      ['src/owner/OwnerValidator.java', 'Blake Moss', 0, 2, 4],
      ['src/vet/VetRepository.java', 'Asha Rao', 1, 1, 1],
      ['src/vet/VetRepository.java', 'Asha Rae', 0, 1, 1],
      ['src/vet/VetSchedule.java', 'Avery Lane', 1, 1, 5],
      ['src/vet/VetSchedule.java', 'Blake Moss', 0, 5, 1],
    ]); // vendor/lib/thirdparty.js is skipped as vendored, so it has no rows (FR-02: mining uses non-skipped files)
    // The rename commit's numstat (3 added, 2 deleted) and the last change follow the lineage too.
    expect(shares().find((r) => r.path === 'src/owner/OwnerService.java' && r.name === 'Avery Lane'))
      .toMatchObject({ added: 11 + 1 + 3 + 1, deleted: 2, last: day(15) });
    expect(db.prepare('SELECT path, revisions FROM files ORDER BY path').all()).toEqual([
      { path: '.mailmap', revisions: 1 }, { path: 'README.md', revisions: 2 },
      { path: 'src/owner/OwnerDefaults.java', revisions: 2 }, { path: 'src/owner/OwnerMapper.java', revisions: 4 },
      { path: 'src/owner/OwnerService.java', revisions: 5 }, { path: 'src/owner/OwnerValidator.java', revisions: 6 },
      { path: 'src/vet/VetRepository.java', revisions: 2 }, { path: 'src/vet/VetSchedule.java', revisions: 6 },
      { path: 'vendor/lib/thirdparty.js', revisions: 0 },
    ]);
    expect(ctx.stats).toEqual({ commits: 30, authors: 6 });
  });

  it('merges .mailmap identities, keeps near-identical names apart and orders authors by first commit (TC-17, FR-11)', async () => {
    await mine(ctx);
    expect(authors()).toEqual([
      { display_name: 'Avery Lane', email_hash: hmac('avery@fixture.invalid'), is_bot: 0, first_commit_at: day(1), last_commit_at: day(26) },
      { display_name: 'Casey Hart', email_hash: hmac('casey@fixture.invalid'), is_bot: 0, first_commit_at: day(7), last_commit_at: day(30) },
      { display_name: 'dependabot[bot]', email_hash: hmac('dependabot@fixture.invalid'), is_bot: 1, first_commit_at: day(9), last_commit_at: day(9) },
      { display_name: 'Blake Moss', email_hash: hmac('blake@fixture.invalid'), is_bot: 0, first_commit_at: day(10), last_commit_at: day(29) },
      { display_name: 'Asha Rao', email_hash: hmac('asha.rao@fixture.invalid'), is_bot: 0, first_commit_at: day(11), last_commit_at: day(11) },
      { display_name: 'Asha Rae', email_hash: hmac('asha.rae@fixture.invalid'), is_bot: 0, first_commit_at: day(18), last_commit_at: day(18) },
    ]);
  });

  it('runs the FR-10 log command through git.ts, streamed, in the git directory (TC-16, the git spy)', async () => {
    await mine(ctx);
    const calls = vi.mocked(cp.spawn).mock.calls as unknown as [string, string[], { cwd: string }][];
    expect(calls.map(([, argv]) => argv.slice(4))).toEqual([[
      '--work-tree=.', '-c', `mailmap.blob=${HEAD}:.mailmap`, '-c', 'mailmap.file=',
      'log', '--no-ext-diff', '--no-textconv', '--use-mailmap', '--no-merges', '--find-renames', '--raw', '--numstat', '-z', '--reverse',
      '--date-order', '--root', '--encoding=UTF-8', '--format=%x1e%H%x00%P%x00%at%x00%aN%x00%aE', HEAD, '--',
    ]]);
    expect(resolve(calls[0]![2].cwd)).toBe(join(HISTORY, '.git'));
  });

  it('takes the .mailmap at the SHA and ignores the work tree and repository log settings (FR-01, NFR-04)', async () => {
    await mine(ctx);
    const expected = { shares: shares(), authors: authors() };
    const copy = join(dir, 'history');
    cpSync(HISTORY, copy, { recursive: true });
    // Uncommitted: drops the A. Lane merge and renames Blake. A repository mailmap.file renames Casey.
    writeFileSync(join(copy, '.mailmap'), 'Zed <blake@fixture.invalid>\n');
    writeFileSync(join(dir, 'other.mailmap'), 'Yve <casey@fixture.invalid>\n');
    const git = (...args: string[]) => cp.execFileSync('git', ['-C', copy, ...args], { encoding: 'utf8' });
    git('config', 'mailmap.file', join(dir, 'other.mailmap'));
    expect(git('log', '--use-mailmap', '--format=%aN', HEAD)).toMatch(/Zed[\s\S]*A\. Lane|A\. Lane[\s\S]*Zed/); // positive control
    expect(git('log', '--use-mailmap', '--format=%aN', HEAD)).toContain('Yve');
    git('config', 'log.showRoot', 'false'); // drops the root commit's numstat (README.md's creation)
    git('config', 'i18n.logOutputEncoding', 'UTF-16LE'); // NUL bytes in every field
    await mine({ ...ctx, root: copy });
    expect({ shares: shares(), authors: authors() }).toEqual(expected);
  });

  it('takes the .mailmap at the SHA when the repository config sets core.worktree (FR-01, NFR-04)', async () => {
    await mine(ctx);
    const expected = { shares: shares(), authors: authors() };
    const copy = join(dir, 'history');
    cpSync(HISTORY, copy, { recursive: true });
    writeFileSync(join(copy, '.mailmap'), 'Zed <blake@fixture.invalid>\n'); // uncommitted
    cp.execFileSync('git', ['-C', copy, 'config', 'core.worktree', copy]);
    // Positive control: inside the git directory, with the blob pinned, plain git still reads the work tree's file.
    const pinned = ['-c', `mailmap.blob=${HEAD}:.mailmap`, '-c', 'mailmap.file=', 'log', '--use-mailmap', '--format=%aN', HEAD];
    expect(cp.execFileSync('git', pinned, { cwd: join(copy, '.git'), encoding: 'utf8' })).toContain('Zed');
    await mine({ ...ctx, root: copy });
    expect({ shares: shares(), authors: authors() }).toEqual(expected);
  });

  // Carol renames a.txt to b.txt on main; Bob edits a.txt on a branch that forked before; Dana re-creates a.txt on main.
  it.each([
    ['the merge comes before the re-creation', false],
    ['the re-creation comes before the branch edit, so the log lists it first', true],
  ])('keeps a parallel branch\'s edit to a renamed file with the file it became, and a re-created old path apart (%s)', async (_, early) => {
    const repo = join(dir, 'merge');
    mkdirSync(repo);
    writeFileSync(join(dir, 'empty.gitconfig'), '');
    const g = (n: number, who: string, ...args: string[]) => {
      const [email, date] = [`${who.toLowerCase()}@fixture.invalid`, `2026-01-0${n}T09:00:00Z`];
      return cp.execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8', env: {
        ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'empty.gitconfig'), GIT_AUTHOR_NAME: who,
        GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: who, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date,
      } });
    };
    g(1, 'Alice', 'init', '-q', '-b', 'main');
    writeFileSync(join(repo, 'a.txt'), 'one\ntwo\nthree\n');
    g(1, 'Alice', 'add', 'a.txt');
    g(1, 'Alice', 'commit', '-qm', 'create a.txt');
    g(1, 'Alice', 'branch', 'side');
    g(2, 'Carol', 'mv', 'a.txt', 'b.txt');
    g(2, 'Carol', 'commit', '-qm', 'rename a.txt to b.txt');
    const recreate = (n: number) => {
      writeFileSync(join(repo, 'a.txt'), 'new\n');
      g(n, 'Dana', 'add', 'a.txt');
      g(n, 'Dana', 'commit', '-qm', 'a new a.txt');
    };
    if (early) recreate(3);
    const n = early ? 4 : 3;
    g(n, 'Bob', 'checkout', '-q', 'side');
    writeFileSync(join(repo, 'a.txt'), 'one\ntwo\nTHREE\n');
    g(n, 'Bob', 'commit', '-qam', 'edit a.txt'); // later than the rename, so the log lists it after
    g(n + 1, 'Carol', 'checkout', '-q', 'main');
    if (early) {
      // main still has an a.txt, so git sees no rename and a.txt conflicts; the merge keeps Dana's file and puts Bob's edit in b.txt.
      expect(() => g(5, 'Carol', 'merge', '-q', '--no-ff', '--no-edit', 'side')).toThrow();
      writeFileSync(join(repo, 'a.txt'), 'new\n');
      writeFileSync(join(repo, 'b.txt'), 'one\ntwo\nTHREE\n');
      g(5, 'Carol', 'add', 'a.txt', 'b.txt');
      g(5, 'Carol', 'commit', '-q', '--no-edit');
      expect(g(5, 'Carol', 'log', '--no-merges', '--reverse', '--date-order', '--format=%an')).toBe('Alice\nCarol\nDana\nBob\n');
    } else {
      g(4, 'Carol', 'merge', '-q', '--no-ff', '--no-edit', 'side');
      expect(readFileSync(join(repo, 'b.txt'), 'utf8')).toBe('one\ntwo\nTHREE\n'); // the clean merge carried Bob's edit
      recreate(5); // linear history: a new file at the old path
    }
    db.close();
    db = open(join(dir, 'merge.sqlite'), { create: true }); // one database file per repository
    const snapshot = upsertSnapshot(db, { ...SNAPSHOT, repo_root: repo, sha: g(5, 'Dana', 'rev-parse', 'HEAD').trim() });
    await inventory({ db, snapshot, root: repo, config: CONFIG, stats: {} });
    await mine({ ...ctx, db, snapshot, root: repo });
    expect(shares(snapshot.id).map((r) => [r.path, r.name, r.fa, r.dl, r.ac, r.added, r.deleted])).toEqual([
      ['a.txt', 'Dana', 1, 1, 0, 1, 0],
      ['b.txt', 'Alice', 1, 1, 2, 3, 0],
      ['b.txt', 'Carol', 0, 1, 2, 0, 0],
      ['b.txt', 'Bob', 0, 1, 2, 1, 1],
    ]);
  });

  it('mines files outside the index prefix too, with the rows of a run without one (FR-02, TC-106)', async () => {
    await mine(ctx);
    const prefixed = await inventoried('src/vet');
    await mine({ ...ctx, snapshot: prefixed });
    expect(shares(prefixed.id)).toEqual(shares());
    const outside = db.prepare(`SELECT DISTINCT f.path FROM file_authorship fa JOIN files f ON f.id = fa.file_id
      WHERE fa.repo_id = ? AND f.in_index_prefix = 0 ORDER BY f.path`).all(prefixed.id) as { path: string }[];
    expect(outside.map((r) => r.path)).toContain('src/owner/OwnerService.java');
  });

  it('stores no e-mail address anywhere: only keyed hashes, names without "@" (TC-89, SEC-13)', async () => {
    await mine({ ...ctx, salt: 'another salt' });
    const avery = () => db.prepare("SELECT email_hash FROM authors WHERE display_name = 'Avery Lane'").get();
    expect(avery()).toEqual({ email_hash: hmac('avery@fixture.invalid', 'another salt') }); // keyed by the salt it is given
    await mine(ctx);
    expect(avery()).toEqual({ email_hash: hmac('avery@fixture.invalid') });
    for (const row of db.prepare('SELECT * FROM authors').all()) {
      for (const value of Object.values(row)) expect(String(value)).not.toContain('@');
    }
    db.close();
    const bytes = readFileSync(join(dir, 'history.sqlite')).toString('latin1');
    expect(bytes).toContain('Avery Lane'); // positive control: the authors are in the file
    expect(bytes).not.toContain('fixture.invalid');
    expect(bytes).not.toContain('A. Lane'); // the alias exists only as its .mailmap target
  });

  it('rewrites on a re-run, and keeps rows only for paths with a files row', async () => {
    db.prepare("DELETE FROM files WHERE path = 'README.md'").run(); // as if the SHA no longer had it
    await mine(ctx);
    const first = shares();
    await mine(ctx);
    expect(shares()).toEqual(first);
    expect(first.map((r) => r.path)).not.toContain('README.md');
    expect(first.map((r) => r.path)).not.toContain('src/owner/OwnerManager.java'); // renamed away in commit 5
  });

  it('stops at a commit boundary when cancelled, and refuses an empty salt', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(mine({ ...ctx, signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
    expect(db.prepare('SELECT count(*) AS n FROM authors').get()).toEqual({ n: 0 });
    await expect(mine({ ...ctx, salt: '' })).rejects.toMatchObject({ code: 'bad_setting' });
  });
});

// Canned `git log -z --numstat` output (06 section 2.1), also fed in 1- and 3-byte chunks so that headers, rename
// records and a two-byte UTF-8 character are split across chunk boundaries.
const sha = (n: number) => n.toString(16).padStart(40, '0');
const header = (n: number, name: string, email: string) => `\x1e${sha(n)}\0${n > 1 ? sha(n - 1) : ''}\0${n * 86_400}\0${name}\0${email}\0`;
async function* chunked(text: string, size = 3): AsyncGenerator<Buffer> {
  const buf = Buffer.from(text, 'utf8');
  for (let i = 0; i < buf.length; i += size) {
    await Promise.resolve(); // chunks arrive asynchronously, as from the git process
    yield buf.subarray(i, i + size);
  }
}

describe('git log parsing and lineage on canned output', () => {
  const LOG = header(1, 'zoe', 'Z@X.invalid') + '\n2\t0\ta.txt\x003\t0\tb.txt\x00-\t-\tbin.dat\x001\t0\tt\tab\nc.txt\0'
    + header(2, 'Zoë', 'z@x.invalid') // empty commit; the same e-mail in another case
    + header(3, 'Bo', 'bo@x.invalid') + '\n0\t0\t\0a.txt\0b.txt\x000\t0\t\0b.txt\0a.txt\0' // a swap
    + header(4, 'me@host', 'm@x.invalid') + '\n1\t1\t\0gone.txt\0c.txt\0' // rename from a path never seen
    + header(5, 'ci', 'ci-bot@x.invalid') + '\n5\t5\ta.txt\0';

  it.each([1, 3, 10_000])('parses renames, binary counts and odd paths, and follows a swap (%i-byte chunks)', async (size) => {
    const h = await mineHistory(chunked(LOG, size), SALT, ['*[bot]', '*-bot@*']);
    expect(h.commits).toBe(5);
    const zoe = hmac('z@x.invalid');
    const me = hmac('m@x.invalid');
    expect(h.authors.map((a) => [a.display_name, a.is_bot, a.first_commit_at, a.last_commit_at])).toEqual([
      ['Zoë', 0, 86_400_000, 2 * 86_400_000], // one author for Z@X and z@x; the latest name
      ['Bo', 0, 3 * 86_400_000, 3 * 86_400_000],
      [`author-${me.slice(0, 8)}`, 0, 4 * 86_400_000, 4 * 86_400_000], // a name with "@" is replaced
      ['ci', 1, 5 * 86_400_000, 5 * 86_400_000], // bot by its e-mail
    ]);
    const row = (path: string, hash: string) => h.rows.find((r) => r.path === path && r.email_hash === hash);
    expect(row('b.txt', zoe)).toMatchObject({ created_file: 1, changes: 1, lines_added: 2, others_changes: 1 }); // was a.txt
    expect(row('a.txt', zoe)).toMatchObject({ created_file: 1, changes: 1, lines_added: 3, others_changes: 1 }); // was b.txt
    expect(row('a.txt', hmac('ci-bot@x.invalid'))).toMatchObject({ created_file: 0, changes: 1, lines_added: 5, lines_deleted: 5, others_changes: 2 });
    expect(row('bin.dat', zoe)).toMatchObject({ lines_added: 0, lines_deleted: 0, changes: 1 });
    expect(row('t\tab\nc.txt', zoe)).toMatchObject({ created_file: 1, lines_added: 1 });
    expect(row('c.txt', me)).toMatchObject({ created_file: 1, changes: 1, lines_added: 1, lines_deleted: 1, others_changes: 0 });
    expect(h.rows.map((r) => r.path).sort()).toEqual(['a.txt', 'a.txt', 'a.txt', 'b.txt', 'b.txt', 'bin.dat', 'c.txt', 't\tab\nc.txt']);
  });

  it('fails on truncated or malformed output without quoting a field', async () => {
    const cut = LOG.slice(0, LOG.indexOf('bo@x') + 2);
    await expect(mineHistory(chunked(cut), SALT, [])).rejects.toThrow(/^git log output ended inside a record$/);
    await expect(mineHistory(chunked(`${header(1, 'A', 'a@x.invalid')}\nnot a record\0`), SALT, [])).rejects.toThrow(/^Unexpected git log record$/);
    await expect(mineHistory(chunked('\x1eHEAD\0\x001\0A\0a@x.invalid\0'), SALT, [])).rejects.toThrow(/^Unexpected git log header$/);
  });
});
