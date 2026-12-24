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
import { HEADS } from '../fixtures/heads.mjs';

// Git spy (06 section 2): every process git.ts starts is recorded.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, spawn: vi.fn(real.spawn) };
});

const HISTORY = resolve('.fixtures/history');
const HEAD = HEADS.history;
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
    ]); // vendor/lib/thirdparty.js (vendored) and .mailmap (SEC-13) are skipped, so they have no rows (FR-02: mining uses non-skipped files)
    // The rename commit's numstat (3 added, 2 deleted) and the last change follow the lineage too.
    expect(shares().find((r) => r.path === 'src/owner/OwnerService.java' && r.name === 'Avery Lane'))
      .toMatchObject({ added: 11 + 1 + 3 + 1, deleted: 2, last: day(15) });
    expect(db.prepare('SELECT path, revisions FROM files ORDER BY path').all()).toEqual([
      { path: '.mailmap', revisions: 0 }, { path: 'README.md', revisions: 2 },
      { path: 'src/owner/OwnerDefaults.java', revisions: 2 }, { path: 'src/owner/OwnerMapper.java', revisions: 4 },
      { path: 'src/owner/OwnerService.java', revisions: 5 }, { path: 'src/owner/OwnerValidator.java', revisions: 6 },
      { path: 'src/vet/VetRepository.java', revisions: 2 }, { path: 'src/vet/VetSchedule.java', revisions: 6 },
      { path: 'vendor/lib/thirdparty.js', revisions: 0 },
    ]);
    // FR-16 input: each kept file starts its own lineage in its own commit, so the first in path order wins the tie:
    // README.md, born in commit 1. OwnerService.java counts for commit 3, where it was born as OwnerManager.java.
    const commit = (n: number) => cp.execFileSync('git', ['-C', HISTORY, 'rev-list', '--reverse', HEAD], { encoding: 'utf8' }).split('\n')[n - 1];
    expect(ctx.stats).toEqual({ commits: 30, authors: 6, largest_add: { sha: commit(1), added: 1, files: 7 } });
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
      'log', '--no-ext-diff', '--no-textconv', '--use-mailmap', '--diff-merges=first-parent', '--find-renames', '--raw', '--no-abbrev',
      '--numstat', '-z', '--reverse', '--date-order', '--root', '--encoding=UTF-8', '--format=%x1e%H%x00%P%x00%at%x00%aN%x00%aE', HEAD, '--',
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

  /** A scratch repository at dir/merge; g(n, who, ...args) runs git as `who` on 2026-01-0n with no user or system config. */
  function scratch() {
    const repo = join(dir, 'merge');
    mkdirSync(repo);
    writeFileSync(join(dir, 'empty.gitconfig'), '');
    const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'empty.gitconfig') };
    const g = (n: number, who: string, ...args: string[]) => {
      const [email, date] = [`${who.toLowerCase()}@fixture.invalid`, `2026-01-0${n}T09:00:00Z`];
      return cp.execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8', env: {
        ...env, GIT_AUTHOR_NAME: who, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: who, GIT_COMMITTER_EMAIL: email,
        GIT_COMMITTER_DATE: date,
      } });
    };
    const put = (path: string, text: string) => writeFileSync(join(repo, path), text);
    g(1, 'Alice', 'init', '-q', '-b', 'main');
    put('a.txt', 'one\ntwo\nthree\n');
    g(1, 'Alice', 'add', 'a.txt');
    g(1, 'Alice', 'commit', '-qm', 'create a.txt');
    return {
      g, put,
      /** git plumbing with `input` on stdin, for objects porcelain cannot make (raw file names, broken dates). */
      feed: (input: string, ...args: string[]) => cp.execFileSync('git', args, { cwd: repo, input, encoding: 'utf8', env }).trim(),
      rename: (n: number) => { g(n, 'Carol', 'mv', 'a.txt', 'b.txt'); g(n, 'Carol', 'commit', '-qm', 'rename a.txt to b.txt'); },
      recreate: (n: number) => { put('a.txt', 'new\n'); g(n, 'Dana', 'add', 'a.txt'); g(n, 'Dana', 'commit', '-qm', 'a new a.txt'); },
      edit: (n: number) => { put('a.txt', 'one\ntwo\nTHREE\n'); g(n, 'Bob', 'commit', '-qam', 'edit the original a.txt'); },
      /** Merges `branch` as Mel; a.txt conflicts, as git sees no rename while both sides have an a.txt. The result keeps
       * Dana's a.txt and puts Bob's edit in b.txt. */
      conflicted: (n: number, branch: string) => {
        expect(() => g(n, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', branch)).toThrow();
        put('a.txt', 'new\n');
        put('b.txt', 'one\ntwo\nTHREE\n');
        g(n, 'Mel', 'add', 'a.txt', 'b.txt');
        g(n, 'Mel', 'commit', '-q', '--no-edit');
      },
      /** Mines HEAD into a database file of its own (one per repository): [path, author, FA, DL, AC, added, deleted]. */
      mined: async () => {
        db.close();
        db = open(join(dir, 'merge.sqlite'), { create: true });
        const snapshot = upsertSnapshot(db, { ...SNAPSHOT, repo_root: repo, sha: g(1, 'Alice', 'rev-parse', 'HEAD').trim() });
        await inventory({ db, snapshot, root: repo, config: CONFIG, stats: {} });
        const stats: Record<string, unknown> = {};
        await mine({ ...ctx, db, snapshot, root: repo, stats });
        return { rows: shares(snapshot.id).map((r) => [r.path, r.name, r.fa, r.dl, r.ac, r.added, r.deleted]),
          stats: { commits: stats.commits, authors: stats.authors } }; // largest_add is checked on the history fixture
      },
    };
  }
  // Alice creates a.txt; Carol renames it to b.txt; Dana creates a new a.txt; Bob edits the original a.txt on a
  // parallel branch. Bob's edit belongs to b.txt, the re-created a.txt is Dana's alone, and a merge is no one's change.
  const RENAMED = [
    ['b.txt', 'Alice', 1, 1, 2, 3, 0],
    ['b.txt', 'Carol', 0, 1, 2, 0, 0],
    ['b.txt', 'Bob', 0, 1, 2, 1, 1],
  ];

  it('keeps a parallel branch\'s edit to a renamed file with the file it became, merged before the re-creation', async () => {
    const s = scratch();
    s.g(1, 'Alice', 'branch', 'side');
    s.rename(2);
    s.g(3, 'Bob', 'checkout', '-q', 'side');
    s.edit(3); // later than the rename, so the log lists it after
    s.g(4, 'Mel', 'checkout', '-q', 'main');
    s.g(4, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'side');
    expect(readFileSync(join(dir, 'merge', 'b.txt'), 'utf8')).toBe('one\ntwo\nTHREE\n'); // the clean merge carried Bob's edit
    s.recreate(5);
    expect(await s.mined()).toEqual({ rows: [['a.txt', 'Dana', 1, 1, 0, 1, 0], ...RENAMED], stats: { commits: 4, authors: 4 } });
  });

  it('keeps the branch edit with the renamed file when the log lists the re-creation first', async () => {
    const s = scratch();
    s.g(1, 'Alice', 'branch', 'side');
    s.rename(2);
    s.recreate(3);
    s.g(4, 'Bob', 'checkout', '-q', 'side');
    s.edit(4);
    s.g(5, 'Mel', 'checkout', '-q', 'main');
    s.conflicted(5, 'side');
    expect(s.g(5, 'Mel', 'log', '--no-merges', '--reverse', '--date-order', '--format=%an')).toBe('Alice\nCarol\nDana\nBob\n');
    expect(await s.mined()).toEqual({ rows: [['a.txt', 'Dana', 1, 1, 0, 1, 0], ...RENAMED], stats: { commits: 4, authors: 4 } });
  });

  it('follows the branch edit\'s ancestry through the merge it forked from', async () => {
    const s = scratch();
    s.g(1, 'Alice', 'checkout', '-q', '-b', 'unrelated');
    s.put('other.txt', 'other\n');
    s.g(2, 'Eve', 'add', 'other.txt');
    s.g(2, 'Eve', 'commit', '-qm', 'an unrelated file');
    s.g(3, 'Mel', 'checkout', '-q', 'main');
    s.g(3, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'unrelated');
    s.g(3, 'Mel', 'branch', 'side'); // forks from the merge
    s.rename(4);
    s.recreate(5);
    s.g(6, 'Bob', 'checkout', '-q', 'side');
    s.edit(6);
    expect(s.g(6, 'Bob', 'rev-parse', '--verify', '-q', 'HEAD~1^2')).toMatch(/^[0-9a-f]{40}\n$/); // Bob's parent is a merge
    s.g(7, 'Mel', 'checkout', '-q', 'main');
    s.conflicted(7, 'side');
    expect(await s.mined()).toEqual({
      rows: [['a.txt', 'Dana', 1, 1, 0, 1, 0], ...RENAMED, ['other.txt', 'Eve', 1, 1, 0, 1, 0]],
      stats: { commits: 5, authors: 5 },
    });
  });

  it('gives a path the lineage of the merge parent whose version it kept', async () => {
    // The mirror case: the rename and the re-creation are on the branch, Bob's edit on main. The merge keeps the
    // branch's a.txt, so Erin's later edit on main belongs to Dana's file, not to the one main had before the merge.
    const s = scratch();
    s.g(1, 'Alice', 'checkout', '-q', '-b', 'side');
    s.rename(2);
    s.recreate(3);
    s.g(4, 'Bob', 'checkout', '-q', 'main');
    s.edit(4);
    s.conflicted(5, 'side');
    s.put('a.txt', 'newer\n');
    s.g(6, 'Erin', 'commit', '-qam', 'edit the new a.txt');
    expect(await s.mined()).toEqual({
      rows: [['a.txt', 'Dana', 1, 1, 1, 1, 0], ['a.txt', 'Erin', 0, 1, 1, 1, 1], ...RENAMED],
      stats: { commits: 5, authors: 5 },
    });
  });

  it('follows a file that a merge brought from its second parent through a later rename', async () => {
    // Bob's p.txt reaches main in a pull-request merge; Carol renames it; Hal edits p.txt on a branch cut at that merge.
    const s = scratch();
    s.g(1, 'Alice', 'checkout', '-q', '-b', 'feature');
    s.put('p.txt', 'alpha one\nalpha two\nalpha three\nalpha four\nalpha five\n');
    s.g(2, 'Bob', 'add', 'p.txt');
    s.g(2, 'Bob', 'commit', '-qm', 'create p.txt');
    s.g(3, 'Mel', 'checkout', '-q', 'main');
    s.g(3, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'feature');
    s.g(3, 'Mel', 'branch', 'stale');
    s.g(4, 'Carol', 'mv', 'p.txt', 'q.txt');
    s.g(4, 'Carol', 'commit', '-qm', 'rename p.txt to q.txt');
    s.g(5, 'Hal', 'checkout', '-q', 'stale');
    s.put('p.txt', 'alpha one\nalpha two\nalpha three\nalpha four\nalpha five\nalpha six\n');
    s.g(5, 'Hal', 'commit', '-qam', 'edit p.txt');
    s.g(6, 'Mel', 'checkout', '-q', 'main');
    s.g(6, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'stale'); // git carries Hal's edit into q.txt
    expect(await s.mined()).toEqual({
      rows: [
        ['a.txt', 'Alice', 1, 1, 0, 3, 0],
        ['q.txt', 'Bob', 1, 1, 2, 5, 0], ['q.txt', 'Carol', 0, 1, 2, 0, 0], ['q.txt', 'Hal', 0, 1, 2, 1, 0],
      ],
      stats: { commits: 4, authors: 4 },
    });
  });

  it('starts a new lineage for a new file at a path that only another branch had renamed a file onto', async () => {
    // Carol renames a.txt to b.txt on a branch and Dana renames it back; meanwhile Bob creates an unrelated b.txt on main.
    const s = scratch();
    s.g(1, 'Alice', 'branch', 'side');
    s.g(2, 'Carol', 'checkout', '-q', 'side');
    s.rename(2);
    s.g(3, 'Bob', 'checkout', '-q', 'main');
    s.put('b.txt', 'bob one\nbob two\n');
    s.g(3, 'Bob', 'add', 'b.txt');
    s.g(3, 'Bob', 'commit', '-qm', 'a new b.txt');
    s.g(4, 'Dana', 'checkout', '-q', 'side');
    s.g(4, 'Dana', 'mv', 'b.txt', 'a.txt');
    s.g(4, 'Dana', 'commit', '-qm', 'rename b.txt back to a.txt');
    s.g(5, 'Mel', 'checkout', '-q', 'main');
    s.g(5, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'side'); // the branch's net change is nothing
    expect(await s.mined()).toEqual({
      rows: [
        ['a.txt', 'Alice', 1, 1, 2, 3, 0], ['a.txt', 'Carol', 0, 1, 2, 0, 0], ['a.txt', 'Dana', 0, 1, 2, 0, 0],
        ['b.txt', 'Bob', 1, 1, 0, 2, 0],
      ],
      stats: { commits: 4, authors: 4 },
    });
  });

  it('counts a commit once for a lineage whose file the merge kept under two names', async () => {
    // Carol renames a.txt to b.txt and Bob to c.txt; the merge keeps both, and Dan edits both in one commit.
    const s = scratch();
    s.g(1, 'Alice', 'branch', 'side');
    s.rename(2);
    s.g(3, 'Bob', 'checkout', '-q', 'side');
    s.g(3, 'Bob', 'mv', 'a.txt', 'c.txt');
    s.g(3, 'Bob', 'commit', '-qm', 'rename a.txt to c.txt');
    s.g(4, 'Mel', 'checkout', '-q', 'main');
    expect(() => s.g(4, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'side')).toThrow(); // rename/rename conflict
    s.put('b.txt', 'one\ntwo\nthree\n');
    s.put('c.txt', 'one\ntwo\nthree\n');
    s.g(4, 'Mel', 'add', '-A');
    s.g(4, 'Mel', 'commit', '-q', '--no-edit');
    s.put('b.txt', 'one\ntwo\nthree\nfour\n');
    s.put('c.txt', 'one\ntwo\nthree\nfour\n');
    s.g(5, 'Dan', 'commit', '-qam', 'edit both copies');
    const shared = (path: string) => [
      [path, 'Alice', 1, 1, 3, 3, 0], [path, 'Carol', 0, 1, 3, 0, 0], [path, 'Bob', 0, 1, 3, 0, 0], [path, 'Dan', 0, 1, 3, 2, 0],
    ];
    expect(await s.mined()).toEqual({ rows: [...shared('b.txt'), ...shared('c.txt')], stats: { commits: 4, authors: 4 } });
  });

  it('gives files of a subtree import the lineage they had in the imported history, even when the app has the same bytes', async () => {
    // Bob's library is an unrelated history whose LICENSE matches Alice's byte for byte; Mel imports it under libs/core/.
    const s = scratch();
    const license = 'Permission is granted\nto use this\n';
    s.put('LICENSE', license);
    s.g(1, 'Alice', 'add', 'LICENSE');
    s.g(1, 'Alice', 'commit', '-qm', 'add LICENSE');
    s.g(2, 'Bob', 'checkout', '-q', '--orphan', 'lib');
    s.g(2, 'Bob', 'rm', '-rqf', '.');
    s.put('LICENSE', license);
    s.put('lib.py', 'def lib():\n    return 1\n');
    s.g(2, 'Bob', 'add', 'LICENSE', 'lib.py');
    s.g(2, 'Bob', 'commit', '-qm', 'the library');
    s.g(3, 'Mel', 'checkout', '-q', 'main');
    s.g(3, 'Mel', 'merge', '-q', '-s', 'ours', '--no-commit', '--allow-unrelated-histories', 'lib');
    s.g(3, 'Mel', 'read-tree', '--prefix=libs/core/', '-u', 'lib');
    s.g(3, 'Mel', 'commit', '-qm', 'import the library under libs/core');
    s.put('libs/core/LICENSE', `${license}and to share it\n`);
    s.g(4, 'Dan', 'commit', '-qam', 'edit the imported LICENSE');
    expect(await s.mined()).toEqual({
      rows: [
        ['LICENSE', 'Alice', 1, 1, 0, 2, 0],
        ['a.txt', 'Alice', 1, 1, 0, 3, 0],
        ['libs/core/LICENSE', 'Bob', 1, 1, 1, 2, 0], ['libs/core/LICENSE', 'Dan', 0, 1, 1, 1, 0],
        ['libs/core/lib.py', 'Bob', 1, 1, 0, 2, 0],
      ],
      stats: { commits: 4, authors: 3 },
    });
  });

  it('does not take a moved file\'s lineage from a same-content file the merge keeps in place', async () => {
    // tools/new.txt has the same bytes as Nia's lib/new.txt and stays put; Ola's mode change makes it the newer record.
    const s = scratch();
    const text = 'nia one\nnia two\nnia three\n';
    mkdirSync(join(dir, 'merge', 'lib'));
    mkdirSync(join(dir, 'merge', 'tools'));
    s.g(1, 'Alice', 'mv', 'a.txt', 'lib/x.txt');
    s.put('tools/new.txt', text);
    s.g(1, 'Alice', 'add', 'tools/new.txt');
    s.g(1, 'Alice', 'commit', '-qm', 'lib/x.txt and tools/new.txt');
    s.g(1, 'Alice', 'branch', 'side');
    s.g(2, 'Carol', 'mv', 'lib', 'src');
    s.g(2, 'Carol', 'commit', '-qm', 'rename lib to src');
    s.g(3, 'Nia', 'checkout', '-q', 'side');
    s.put('lib/new.txt', text);
    s.g(3, 'Nia', 'add', 'lib/new.txt');
    s.g(3, 'Nia', 'commit', '-qm', 'add lib/new.txt');
    s.g(4, 'Ola', 'checkout', '-q', 'main');
    s.g(4, 'Ola', 'update-index', '--chmod=+x', 'tools/new.txt');
    s.g(4, 'Ola', 'commit', '-qm', 'make tools/new.txt executable');
    s.g(5, 'Mel', '-c', 'merge.directoryRenames=true', 'merge', '-q', '--no-ff', '--no-edit', 'side');
    expect(readFileSync(join(dir, 'merge', 'src', 'new.txt'), 'utf8')).toBe(text);
    expect(await s.mined()).toEqual({
      rows: [
        ['src/new.txt', 'Nia', 1, 1, 0, 3, 0],
        ['src/x.txt', 'Alice', 1, 2, 1, 3, 0], ['src/x.txt', 'Carol', 0, 1, 2, 0, 0],
        ['tools/new.txt', 'Alice', 1, 1, 1, 3, 0], ['tools/new.txt', 'Ola', 0, 1, 1, 0, 0],
      ],
      stats: { commits: 5, authors: 4 },
    });
  });

  it('keeps the lineage of a file a merge moved by directory-rename detection', async () => {
    // Carol renames lib/ to src/ on main while Nia adds lib/new.txt on a branch; the merge puts it at src/new.txt. Cat's
    // copy with the same bytes, on a branch merged later, is listed before that merge but is not one of its parents' files.
    const s = scratch();
    s.g(1, 'Alice', 'mv', 'a.txt', 'x.txt');
    mkdirSync(join(dir, 'merge', 'lib'));
    s.g(1, 'Alice', 'mv', 'x.txt', 'lib/x.txt');
    s.g(1, 'Alice', 'commit', '-qm', 'move a.txt to lib/x.txt');
    s.g(1, 'Alice', 'branch', 'side');
    s.g(2, 'Carol', 'mv', 'lib', 'src');
    s.g(2, 'Carol', 'commit', '-qm', 'rename lib to src');
    s.g(3, 'Nia', 'checkout', '-q', 'side');
    s.put('lib/new.txt', 'nia one\nnia two\nnia three\n');
    s.g(3, 'Nia', 'add', 'lib/new.txt');
    s.g(3, 'Nia', 'commit', '-qm', 'add lib/new.txt');
    s.g(4, 'Cat', 'checkout', '-q', '-b', 'copy', 'side~1');
    mkdirSync(join(dir, 'merge', 'tools'));
    s.put('tools/new.txt', 'nia one\nnia two\nnia three\n');
    s.g(4, 'Cat', 'add', 'tools/new.txt');
    s.g(4, 'Cat', 'commit', '-qm', 'a copy of the same text');
    s.g(5, 'Mel', 'checkout', '-q', 'main');
    s.g(5, 'Mel', '-c', 'merge.directoryRenames=true', 'merge', '-q', '--no-ff', '--no-edit', 'side');
    expect(readFileSync(join(dir, 'merge', 'src', 'new.txt'), 'utf8')).toBe('nia one\nnia two\nnia three\n');
    s.g(6, 'Mel', 'merge', '-q', '--no-ff', '--no-edit', 'copy');
    expect(await s.mined()).toEqual({
      rows: [
        ['src/new.txt', 'Nia', 1, 1, 0, 3, 0],
        ['src/x.txt', 'Alice', 1, 2, 1, 3, 0], ['src/x.txt', 'Carol', 0, 1, 2, 0, 0],
        ['tools/new.txt', 'Cat', 1, 1, 0, 3, 0],
      ],
      stats: { commits: 5, authors: 4 },
    });
  });

  it('keeps files whose names are not UTF-8 apart by their bytes', async () => {
    // Ann adds caf\351.txt and Bob caf\350.txt (Latin-1 é and è: both "caf\ufffd.txt" if read as UTF-8); Cat renames
    // Bob's file to café.txt in UTF-8, the text Ann's bytes would give if read as Latin-1, so each row's name must come
    // from its own bytes. A Windows work tree cannot hold such names, so fast-import writes the commits.
    const s = scratch();
    const commit = (n: number, who: string, change: string) =>
      `commit refs/heads/main\ncommitter ${who} <${who.toLowerCase()}@fixture.invalid> ${day(n) / 1000} +0000\ndata 0\n${change}\n`;
    s.feed('reset refs/heads/main\nfrom refs/heads/main^0\n\n' // each commit then follows the one before
      + commit(2, 'Ann', 'M 100644 inline "caf\\351.txt"\ndata 4\nann\n')
      + commit(3, 'Bob', 'M 100644 inline "caf\\350.txt"\ndata 8\nbob\nbob\n')
      + commit(4, 'Cat', 'R "caf\\350.txt" "caf\\303\\251.txt"'), 'fast-import', '--quiet');
    expect(s.g(4, 'Cat', 'ls-tree', '-z', '--name-only', 'HEAD~1')).toBe('a.txt\0caf\ufffd.txt\0caf\ufffd.txt\0'); // positive control
    expect(await s.mined()).toEqual({
      rows: [['a.txt', 'Alice', 1, 1, 0, 3, 0], ['café.txt', 'Bob', 1, 1, 1, 2, 0], ['café.txt', 'Cat', 0, 1, 1, 0, 0]],
      stats: { commits: 4, authors: 4 },
    });
  });

  it('mines commits whose dates git cannot parse or that overflow at time 0, but not an author line git cannot split', async () => {
    // git fsck's badDate (Cy) and missingSpaceBeforeDate (Dan, no date at all): git log prints an empty %at for both.
    // badDateOverflow (Fay): git prints the digits, which exceed a safe integer of milliseconds.
    const s = scratch();
    const commit = (n: number, who: string, path: string, ident: string) => {
      s.put(path, `${who}\n`);
      s.g(n, who, 'add', path);
      const object = `tree ${s.g(n, who, 'write-tree').trim()}\nparent ${s.g(n, who, 'rev-parse', 'HEAD').trim()}\n`
        + `author ${ident}\ncommitter ${ident}\n\nbroken ident\n`;
      s.g(n, who, 'update-ref', 'HEAD', s.feed(object, 'hash-object', '-t', 'commit', '-w', '--literally', '--stdin'));
    };
    commit(2, 'Cy', 'a.txt', 'Cy <cy@fixture.invalid> -5 +0000');
    commit(3, 'Dan', 'b.txt', 'Dan <dan@fixture.invalid>');
    commit(4, 'Fay', 'c.txt', 'Fay <fay@fixture.invalid> 99999999999999999999 +0000');
    expect(s.g(4, 'Fay', 'log', '--format=[%at]')).toBe(`[99999999999999999999]\n[]\n[]\n[${day(1) / 1000}]\n`); // positive control
    expect(await s.mined()).toEqual({
      rows: [['a.txt', 'Alice', 1, 1, 1, 3, 0], ['a.txt', 'Cy', 0, 1, 1, 1, 3], ['b.txt', 'Dan', 1, 1, 0, 1, 0], ['c.txt', 'Fay', 1, 1, 0, 1, 0]],
      stats: { commits: 4, authors: 4 },
    });
    expect(authors()).toMatchObject([{ display_name: 'Alice', first_commit_at: day(1) }, { display_name: 'Cy', first_commit_at: 0, last_commit_at: 0 },
      { display_name: 'Dan', first_commit_at: 0, last_commit_at: 0 }, { display_name: 'Fay', first_commit_at: 0, last_commit_at: 0 }]);
    // fsck missingEmail: git prints the %aN and %aE placeholders as text, which would otherwise be one made-up author.
    commit(5, 'Eve', 'd.txt', `Eve eve@fixture.invalid ${day(5) / 1000} +0000`);
    expect(s.g(5, 'Eve', 'log', '-1', '--use-mailmap', '--format=[%at][%aN][%aE]')).toBe('[][%aN][%aE]\n'); // positive control
    await expect(s.mined()).rejects.toThrow(/^Unexpected git log header$/);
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
    // Lineage births (FR-16): the swap keeps commit 1; a rename from a path never seen starts a lineage in its commit.
    expect(Object.fromEntries(h.born)).toEqual({ 'a.txt': sha(1), 'b.txt': sha(1), 'bin.dat': sha(1), 't\tab\nc.txt': sha(1), 'c.txt': sha(4) });
  });

  it('fails on truncated or malformed output without quoting a field', async () => {
    const cut = LOG.slice(0, LOG.indexOf('bo@x') + 2);
    await expect(mineHistory(chunked(cut), SALT, [])).rejects.toThrow(/^git log output ended inside a record$/);
    await expect(mineHistory(chunked(`${header(1, 'A', 'a@x.invalid')}\nnot a record\0`), SALT, [])).rejects.toThrow(/^Unexpected git log record$/);
    await expect(mineHistory(chunked('\x1eHEAD\0\x001\0A\0a@x.invalid\0'), SALT, [])).rejects.toThrow(/^Unexpected git log header$/);
    await expect(mineHistory(chunked(`\x1e${sha(1)}\0\0-5\0A\0a@x.invalid\0`), SALT, [])).rejects.toThrow(/^Unexpected git log header$/);
    await expect(mineHistory(chunked(`\x1e${sha(1)}\0\0\0%aN\0%aE\0`), SALT, [])).rejects.toThrow(/^Unexpected git log header$/);
  });
});
