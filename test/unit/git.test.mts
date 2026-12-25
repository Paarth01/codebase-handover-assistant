import * as cp from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blobReader, changedFiles, commitTimeMs, findGit, git, GitError, gitStream, lsTree, repoRoot, resolveCommit, showBlob } from '../../src/core/git.js';
import { CONTENT_COMMIT_1, FRESH, HEADS } from '../fixtures/heads.mjs';

// Git spy: every process git.ts starts is recorded (06 section 2: "the git spy").
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const spawned = () => [...vi.mocked(cp.execFile).mock.calls, ...vi.mocked(cp.spawn).mock.calls] as unknown as
  [string, string[], { env: NodeJS.ProcessEnv }][];

const RC = resolve('.fixtures/repo-config');
const HISTORY = resolve('.fixtures/history');
const CONTENT = resolve('.fixtures/content');
const RC_HEAD = HEADS['repo-config'];
const HISTORY_HEAD = HEADS.history;
const CONTENT_HEAD = CONTENT_COMMIT_1;
const UNKNOWN = '0123456789abcdef0123456789abcdef01234567';
const LOG = join(RC, '.git', 'cha-markers.log');
const markers = () => (existsSync(LOG) ? readFileSync(LOG, 'utf8').split(/\r?\n/).filter(Boolean) : []);
const MINING = ['log', '--use-mailmap', '--no-merges', '--find-renames', '--numstat', '-z', '--reverse',
  '--format=%x1e%H%x00%at%x00%aN%x00%aE'];

beforeEach(() => {
  rmSync(LOG, { force: true });
  vi.mocked(cp.execFile).mockClear();
  vi.mocked(cp.spawn).mockClear();
});
// SEC-07, the runtime half of TC-72: no process git.ts starts in any test here is given a shell option.
afterEach(() => {
  for (const [, , options] of spawned()) expect(options ?? {}).not.toHaveProperty('shell');
});

describe('git hardened against repository-local configuration (TQ-14, TC-133, SEC-07)', () => {
  // Positive control: without CHA's options the fixture's programs do run, so an empty log below means something.
  it('plain git runs the programs the fixture names', () => {
    const plain = (args: string[]) => {
      rmSync(LOG, { force: true });
      try { cp.execFileSync('git', args, { cwd: RC, stdio: 'ignore', timeout: 30_000 }); } catch { /* exit code irrelevant */ }
      return markers();
    };
    expect(plain(['cat-file', '-e', `${UNKNOWN}^{commit}`])).toContain('uploadpack'); // lazy fetch from the promisor remote
    expect(plain(['show', '-s', '--format=%ct', RC_HEAD])).toContain('gpg'); // log.showSignature on a signed commit
    expect(plain(['log', '--numstat', RC_HEAD])).toContain('gpg');
    expect(plain(['log', '-p', RC_HEAD])).not.toEqual([]); // diff driver, textconv or filter programs
    expect(plain(['diff', `${RC_HEAD}~2`, RC_HEAD])).not.toEqual([]);
  });

  it('runs none of them through any git call CHA makes', async () => {
    const root = await repoRoot(RC);
    expect(await resolveCommit(root, RC_HEAD)).toBe(RC_HEAD);
    await expect(resolveCommit(root, UNKNOWN)).rejects.toMatchObject({ kind: 'invalid', code: 'sha_not_found' });
    expect(await commitTimeMs(root, RC_HEAD)).toBe(Date.UTC(2026, 0, 9, 9));
    const reader = blobReader(root);
    for (const e of (await lsTree(root, RC_HEAD)).filter((t) => t.type === 'blob')) await reader.read(RC_HEAD, e.path);
    reader.close();
    await git(root, ['show', `${RC_HEAD}:a.txt`]);
    await git(root, ['log', '-p', RC_HEAD]);
    await git(root, ['diff', '-z', '--name-status', '-M', `${RC_HEAD}~2`, RC_HEAD]);
    await git(root, ['diff', `${RC_HEAD}~2`, RC_HEAD]);
    // TC-133, the recheck's reads (FR-31): changedFiles between two commits, then showBlob at the newer one
    expect([...(await changedFiles(root, await resolveCommit(root, `${RC_HEAD}~2`), RC_HEAD)).entries()]).toEqual([['a.txt', { kind: 'modified' }]]);
    for await (const chunk of gitStream(root, [...MINING, RC_HEAD])) expect(chunk.length).toBeGreaterThan(0);
    // Mining's own form: inside the git directory, with the .mailmap pinned to the SHA (gitmine.ts)
    for await (const chunk of gitStream(join(RC, '.git'), [...MINING, RC_HEAD], [`mailmap.blob=${RC_HEAD}:.mailmap`, 'mailmap.file='])) {
      expect(chunk.length).toBeGreaterThan(0);
    }
    expect(markers()).toEqual([]);
  });

  it('puts the chosen options on every call and drops inherited GIT_* variables and CHA\'s secrets (the git spy)', async () => {
    process.env.GIT_DIR = join(HISTORY, '.git'); // would silently point git at another repository
    // Fake marker values: git and any program it starts must never see the key or the salt (SEC-13, SEC-17).
    const secrets = { GEMINI_API_KEY: 'cha-test-not-a-key', CHA_SALT: 'cha-test-salt', GOOGLE_API_KEY: 'cha-test-not-a-key' };
    Object.assign(process.env, secrets);
    try {
      expect(await resolveCommit(RC, RC_HEAD)).toBe(RC_HEAD);
      await git(RC, ['diff', '-z', '--name-status', `${RC_HEAD}~2`, RC_HEAD]);
      const reader = blobReader(RC);
      await reader.read(RC_HEAD, 'a.txt');
      reader.close();
    } finally {
      delete process.env.GIT_DIR;
      for (const k of Object.keys(secrets)) delete process.env[k];
    }
    const calls = spawned();
    expect(calls).toHaveLength(3);
    for (const [file, argv, { env }] of calls) {
      expect(file).toBe(findGit());
      expect(argv.slice(0, 4)).toEqual(['-c', 'core.fsmonitor=false', '-c', 'log.showSignature=false']);
      expect(env).toMatchObject({ GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' });
      expect(Object.keys(env).filter((k) => k.toUpperCase() === 'GIT_DIR' || k in secrets)).toEqual([]);
      expect(Object.values(env)).not.toContain('cha-test-not-a-key');
    }
    expect(calls[1]?.[1].slice(4, 7)).toEqual(['diff', '--no-ext-diff', '--no-textconv']);
  });

  it('reads the committed blob even when refs/replace swaps it (FR-01)', async () => {
    const reader = blobReader(RC);
    expect((await reader.read(RC_HEAD, 'a.txt')).toString()).toBe('one\n// change 3\n');
    reader.close();
    expect((await git(RC, ['show', `${RC_HEAD}:a.txt`])).toString()).toBe('one\n// change 3\n');
    expect((await lsTree(RC, RC_HEAD)).find((e) => e.path === 'a.txt')?.size).toBe(16);
  });

  it('refuses any git command outside the read-only list, before starting a process', async () => {
    for (const sub of ['status', 'checkout', 'fetch', 'config', 'constructor', '-c']) {
      await expect(git(RC, [sub])).rejects.toThrow(/read-only/);
    }
    await expect(git(RC, [])).rejects.toThrow(/read-only/);
    // Per-call settings: only mailmap.blob and mailmap.file
    for (const c of ['core.fsmonitor=x', 'alias.log=!sh', 'mailmap.blobx=y', 'x.mailmap.file=y']) {
      await expect(gitStream(RC, ['log'], [c]).next()).rejects.toThrow(/mailmap/);
    }
    expect(spawned()).toEqual([]);
  });
});

describe('git binary resolution (04 section 3.3; 8.8 W1 check)', () => {
  const fakeDir = resolve('.fixtures/fake-git-bin');
  const fakeName = process.platform === 'win32' ? 'git.exe' : 'git';

  it('skips relative and empty PATH entries, honours absolute ones', () => {
    mkdirSync(fakeDir, { recursive: true });
    writeFileSync(join(fakeDir, fakeName), '#!/bin/sh\nexit 0\n');
    chmodSync(join(fakeDir, fakeName), 0o755);
    const real = findGit();
    expect(findGit(['.fixtures/fake-git-bin', '', '.', dirname(real)].join(delimiter))).toBe(real);
    expect(findGit([fakeDir, dirname(real)].join(delimiter))).toBe(join(fakeDir, fakeName)); // the entry type is what matters
    expect(() => findGit(['.fixtures/fake-git-bin', '.'].join(delimiter))).toThrow(/not found on PATH/);
  });

  it('never runs a git program lying inside the folder it works in', async () => {
    const real = findGit();
    await expect(git(dirname(dirname(real)), ['rev-parse', '--git-dir'])).rejects.toThrow(/inside the repository folder/);
  });
});

describe('git queries for the snapshot and the inventory (CHA-12, CHA-13)', () => {
  it('finds the work-tree root from a subfolder and refuses folders outside a work tree', async () => {
    expect(await repoRoot(join(HISTORY, 'src', 'owner'))).toBe(HISTORY);
    await expect(repoRoot(join(HISTORY, '.git'))).rejects.toMatchObject({ kind: 'invalid', code: 'bad_repo' });
  });

  it('resolves HEAD to the full SHA and gives the committer time', async () => {
    expect(await resolveCommit(HISTORY, 'HEAD')).toBe(HISTORY_HEAD);
    expect(await commitTimeMs(HISTORY, HISTORY_HEAD)).toBe(Date.UTC(2026, 0, 30, 9));
    await expect(resolveCommit(HISTORY, `${RC_HEAD}`)).rejects.toMatchObject({ code: 'sha_not_found' });
    await expect(commitTimeMs(HISTORY, 'HEAD')).rejects.toMatchObject({ code: 'bad_sha' });
  });

  it('parses ls-tree -r -l -z, including a symlink and a submodule entry', async () => {
    expect(await lsTree(RC, RC_HEAD)).toEqual([
      { mode: '100644', type: 'blob', oid: 'f510e868850b9a9a292240f4ae1e8fce2921af7c', size: 22, path: '.gitattributes' },
      { mode: '100644', type: 'blob', oid: expect.stringMatching(/^[0-9a-f]{40}$/) as unknown as string, size: 16, path: 'a.txt' },
      { mode: '120000', type: 'blob', oid: '8d14cbf983b3fad683171c9418998d9f68340823', size: 5, path: 'link' },
      { mode: '160000', type: 'commit', oid: '232a967865c7b8a30c687aae89b33f606c7ac8e7', size: null, path: 'sub' },
    ]);
    const history = await lsTree(HISTORY, HISTORY_HEAD);
    expect(history.map((e) => e.path)).toContain('src/owner/OwnerService.java');
    expect(history.map((e) => e.path)).not.toContain('src/owner/OwnerManager.java'); // renamed away
  });

  it('cat-file --batch bytes equal git show for every fixture file (8.8 W1 check)', async () => {
    for (const [dir, sha] of [[HISTORY, HISTORY_HEAD], [CONTENT, CONTENT_HEAD], [RC, RC_HEAD]] as const) {
      const reader = blobReader(dir);
      for (const e of (await lsTree(dir, sha)).filter((t) => t.type === 'blob')) {
        expect((await reader.read(sha, e.path)).equals(await git(dir, ['show', `${sha}:${e.path}`])), e.path).toBe(true);
      }
      reader.close();
    }
  });

  it('showBlob reads one file at the SHA through the hardened wrapper, bytes unchanged (04 section 3.3)', async () => {
    const path = 'src/main/java/org/fixture/text/Crlf.java';
    const bytes = await showBlob(CONTENT, HEADS.content, path);
    expect(bytes.toString('utf8')).toMatch(/^package org\.fixture\.text;\r\n\r\npublic class Crlf \{\r\n/); // CRLF kept (TC-40)
    const reader = blobReader(CONTENT);
    expect(bytes.equals(await reader.read(HEADS.content, path))).toBe(true);
    reader.close();
    const shows = spawned().filter(([, argv]) => argv.includes('show'));
    expect(shows.map(([, argv]) => argv.slice(4))).toEqual([['show', '--no-ext-diff', '--no-textconv', `${HEADS.content}:${path}`, '--']]);
    expect((await showBlob(RC, RC_HEAD, 'a.txt')).toString()).toBe('one\n// change 3\n'); // not the refs/replace blob (FR-01)
    expect(markers()).toEqual([]);
  });

  it('showBlob reads a path past Windows MAX_PATH: the trailing -- stops git stat-ing <sha>:<path> as a file name', async () => {
    // Without --, git's ambiguity check lstat()s the object name; on Windows past 260 characters that dies with
    // "failed to stat ... Filename too long" (exit 128). The commit is made with fast-import: no long path on disk.
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 'cha-git-')));
    const path = `${'d'.repeat(110)}/${'f'.repeat(110)}.txt`;
    try {
      cp.execFileSync('git', ['init', '-q', repo]);
      cp.execFileSync('git', ['-C', repo, 'fast-import', '--quiet'],
        { input: `commit refs/heads/main\ncommitter t <t@t.invalid> 0 +0000\ndata 0\nM 100644 inline ${path}\ndata 3\nhi\n\n` });
      const sha = cp.execFileSync('git', ['-C', repo, 'rev-parse', 'refs/heads/main'], { encoding: 'utf8' }).trim();
      expect((await showBlob(repo, sha, path)).toString()).toBe('hi\n');
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it('changedFiles: one diff -z --name-status -M between two commits, keyed by the older path (04 section 3.11.4, verified W5)', async () => {
    const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
    const JAVA = 'src/main/java/org/fixture';
    expect(await changedFiles(CONTENT, HEADS.content, FRESH[5])).toEqual(new Map([
      [`${JAVA}/broken/Broken.java`, { kind: 'deleted' }],
      [OWNER, { kind: 'modified' }],
      [`${JAVA}/text/Tabs.java`, { kind: 'renamed', newPath: `${JAVA}/text/Tabbed.java` }],
      ['src/main/python/fixture/users.py', { kind: 'modified' }],
      ['src/main/resources/application.properties', { kind: 'modified' }],
    ]));
    expect(spawned().map(([, argv]) => argv.slice(4))).toEqual([
      ['diff', '--no-ext-diff', '--no-textconv', '-z', '--name-status', '-M', HEADS.content, FRESH[5], '--']]);
    expect(await changedFiles(CONTENT, FRESH[0], HEADS.content)).toEqual(new Map([[OWNER, { kind: 'modified' }]])); // backwards too
    expect(await changedFiles(CONTENT, HEADS.content, HEADS.content)).toEqual(new Map());
    expect(await changedFiles(CONTENT, CONTENT_COMMIT_1, HEADS.content)).toEqual(new Map()); // A (added) is never cited: skipped
  });

  it('changedFiles: a short SHA is bad_sha before git starts; a commit the clone lacks is sha_not_found (git exit 128)', async () => {
    await expect(changedFiles(CONTENT, 'HEAD', FRESH[0])).rejects.toMatchObject({ code: 'bad_sha' });
    await expect(changedFiles(CONTENT, HEADS.content, 'fresh')).rejects.toMatchObject({ code: 'bad_sha' });
    expect(spawned()).toEqual([]);
    await expect(changedFiles(HISTORY, HEADS.content, FRESH[0])).rejects.toMatchObject({ kind: 'invalid', code: 'sha_not_found' });
  });

  it('showBlob refuses a short SHA or an unsafe path before starting git, and a missing path is a GitError', async () => {
    await expect(showBlob(CONTENT, 'HEAD', 'README.md')).rejects.toMatchObject({ code: 'bad_sha' });
    for (const path of ['', '../README.md', './README.md', '/etc/passwd', 'a\\b', 'C:/x']) {
      await expect(showBlob(CONTENT, HEADS.content, path), path).rejects.toThrow(/Unreadable object name/);
    }
    expect(spawned()).toEqual([]);
    await expect(showBlob(CONTENT, HEADS.content, 'src/Missing.java')).rejects.toBeInstanceOf(GitError);
  });

  it('blob reader rejects missing paths, trees and unsafe names, and stays in step', async () => {
    const reader = blobReader(HISTORY);
    await expect(reader.read(HISTORY_HEAD, 'no/such/file.java')).rejects.toBeInstanceOf(GitError);
    await expect(reader.read(HISTORY_HEAD, 'src')).rejects.toThrow(/tree/);
    await expect(reader.read(HISTORY_HEAD, 'a\nb')).rejects.toThrow(/Unreadable/);
    await expect(reader.read('HEAD', 'README.md')).rejects.toThrow(/Unreadable/);
    expect((await reader.read(HISTORY_HEAD, 'README.md')).toString()).toMatch(/^# Fixture repository\n/);
    reader.close();
  });

  it('blob reader rejects reads once git cat-file has stopped, instead of waiting forever', async () => {
    const reader = blobReader(HISTORY);
    expect((await reader.read(HISTORY_HEAD, 'README.md')).length).toBeGreaterThan(0);
    const child = vi.mocked(cp.spawn).mock.results.at(-1)?.value as cp.ChildProcess;
    await new Promise((done) => { child.once('close', done); child.kill(); }); // git exits between two reads
    const waiting = new Promise((done) => setTimeout(done, 2_000, 'still waiting').unref());
    await expect(Promise.race([reader.read(HISTORY_HEAD, 'README.md'), waiting])).rejects.toBeInstanceOf(GitError);
  });

  it('keeps trailing whitespace of the top folder name: only git\'s newline is removed', async () => {
    // U+00A0 can end a folder name on Windows too, and String.prototype.trim removes it.
    const repo = join(realpathSync.native(mkdtempSync(join(tmpdir(), 'cha-git-'))), 'repo\u00a0');
    try {
      mkdirSync(repo);
      cp.execFileSync('git', ['init', '-q', repo]);
      expect(await repoRoot(repo)).toBe(repo);
    } finally {
      rmSync(dirname(repo), { recursive: true, force: true });
    }
  });

  it('streams git log, fails on a git error, and stops git when the reader stops early', async () => {
    let text = '';
    for await (const chunk of gitStream(HISTORY, [...MINING, HISTORY_HEAD])) text += chunk.toString('utf8');
    expect(text.split('\x1e').filter(Boolean)).toHaveLength(30);
    await expect((async () => { for await (const chunk of gitStream(HISTORY, ['log', UNKNOWN])) text += chunk.toString(); })())
      .rejects.toBeInstanceOf(GitError);
    // About 2.4 MB of output, far beyond a pipe buffer: git is still writing when the reader stops.
    for await (const chunk of gitStream(HISTORY, ['log', `--format=${'%H'.repeat(2_000)}`, HISTORY_HEAD])) {
      expect(chunk.length).toBeGreaterThan(0);
      break;
    }
    const child = vi.mocked(cp.spawn).mock.results.at(-1)?.value as cp.ChildProcess;
    const exited = () => child.exitCode !== null || child.signalCode !== null;
    for (let i = 0; i < 50 && !exited(); i++) await new Promise((r) => setTimeout(r, 100));
    expect(exited()).toBe(true); // no orphaned git process
  });
});
// The TC-72 source scan (SEC-07) lives with the other source scans in repo-rules.test.mts.
