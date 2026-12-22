import * as cp from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { Db } from '../../src/core/store.js';

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const gitCalls = () => vi.mocked(cp.execFile).mock.calls.length + vi.mocked(cp.spawn).mock.calls.length;

const CONTENT = resolve('.fixtures/content');
const CONTENT_HEAD = 'ecde2e6300c21b50e94d7a102231870ae5c7a1bf';
// Replay from a folder with no cassettes: a valid run completes inventory, chunk and mine, then the embed stage stops
// with cassette_miss before any request. Full runs to `ready` are in e2e.test.mts.
const ENV = {
  CHA_SALT: 'unit-test-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'fixture-embed-model',
  CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: resolve('.fixtures', 'no-cassettes'),
};
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const run = (argv: string[], env: Record<string, string>) => main(argv, env, WASM);

let dir: string;
let db: string;
let out: string;
let err: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-cli-'));
  db = join(dir, 'c.sqlite');
  out = '';
  err = '';
  vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
  vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
  vi.mocked(cp.execFile).mockClear();
  vi.mocked(cp.spawn).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const index = (extra: string[] = [], env: Record<string, string> = {}) =>
  run(['index', '--repo', CONTENT, '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', db, ...extra], { ...ENV, ...env });
const withSha = (sha: string, extra: string[] = []) =>
  run(['index', '--repo', CONTENT, '--sha', sha, '--visibility', 'public', '--db', db, ...extra], ENV);
const rows = () => {
  const d = new Db(db, { readOnly: true });
  try { return d.prepare('SELECT * FROM repos ORDER BY id').all(); } finally { d.close(); }
};

/** Exit 2 with no database file and no git process: rejected before any side effect (SEC-06, SEC-07). */
async function refusedEarly(run: Promise<number>) {
  expect(await run).toBe(2);
  expect(existsSync(db)).toBe(false);
  expect(gitCalls()).toBe(0);
}

describe('cha index: a valid run creates the snapshot row (FR-01, FR-08, CHA-12)', () => {
  it('records the pinned snapshot; a failing stage leaves it failed with the code and the earlier stages\' stats', async () => {
    expect(await index(['--json'])).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'provider', code: 'cassette_miss' } });
    expect(rows()).toEqual([expect.objectContaining({
      id: 1, repo_root: CONTENT, sha: CONTENT_HEAD, commit_time_ms: Date.UTC(2026, 0, 1, 9), visibility: 'public',
      embed_model: 'fixture-embed-model', embed_dim: 768, embed_prefix_version: 'none', module_root: '', index_prefix: '',
      grammar_versions: '{"java":"0.23.5","python":"0.25.0"}', status: 'failed', error: 'cassette_miss',
    })]);
    expect(Object.keys((JSON.parse(rows()[0]!.stats as string) as { stage_ms: object }).stage_ms)).toEqual(['inventory', 'chunk', 'mine']);
  });

  it('a re-run reuses the same row; a later --visibility that differs is refused (DD-17)', async () => {
    await index();
    await index();
    expect(rows()).toHaveLength(1);
    expect(await index(['--visibility', 'private'], { CHA_GEMINI_TIER: 'paid' })).toBe(2);
    expect(err).toContain('first indexed as public');
    expect(rows()).toHaveLength(1);
  });

  it('a different embedding dimension or index prefix is a new snapshot', async () => {
    await index();
    await index(['--index-prefix', 'src/main'], { CHA_EMBEDDING_DIMENSION: '1536' });
    await index(['--index-prefix', 'src/main/'], { CHA_EMBEDDING_DIMENSION: '1536' }); // the same prefix: no third row
    expect(rows().map((r) => [r.embed_dim, r.index_prefix])).toEqual([[768, ''], [1536, 'src/main']]);
  });

  it('a re-run with another module root is refused, naming the stored one, and changes nothing', async () => {
    await index();
    const before = rows();
    expect(await index(['--module-root', 'src/main/java/org/fixture', '--json'])).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'conflict', code: 'module_root_mismatch', message: expect.stringContaining('module root ""') as unknown } });
    expect(rows()).toEqual(before);
  });

  it('refuses to index another repository into the same database file, adding no row (04 section 4)', async () => {
    await index();
    expect(await run(['index', '--repo', resolve('.fixtures/history'), '--sha', 'af0eade17a4cfabd51b19075c25cc8045a2dda68',
      '--visibility', 'public', '--db', db, '--json'], ENV)).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'invalid', code: 'repo_mismatch' } });
    expect(rows()).toEqual([expect.objectContaining({ repo_root: CONTENT })]);
  });

  it('allows a private repository on the declared paid tier (TC-74 d)', async () => {
    expect(await index(['--visibility', 'private'], { CHA_GEMINI_TIER: 'paid' })).toBe(1);
    expect(rows()).toEqual([expect.objectContaining({ visibility: 'private', error: 'cassette_miss' })]);
  });

  it('accepts --repo as a subfolder of the work tree and records the root', async () => {
    await run(['index', '--repo', join(CONTENT, 'src'), '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', db], ENV);
    expect(rows()[0]).toMatchObject({ repo_root: CONTENT });
  });
});

describe('cha index refuses bad input before any git call or row (TC-02, TC-70, TC-71, TC-106, SEC-06, SEC-07)', () => {
  it.each([
    'main', 'v1.0', 'ecde2e6', CONTENT_HEAD.slice(0, 39), `${CONTENT_HEAD}a`, 'g'.repeat(40), CONTENT_HEAD.toUpperCase(), '--output=x',
  ])('--sha=%s', async (sha) => refusedEarly(run(['index', '--repo', CONTENT, `--sha=${sha}`, '--visibility', 'public', '--db', db], ENV)));

  it.each([
    [['--sha', '--output=x']], // parseArgs refuses an option-looking value
    [['--module-root', '-c']],
    [['--module-root=-c']],
    [['--index-prefix=-x']],
    [['--index-prefix', '../x']],
    [['--index-prefix', '/abs']],
    [['--module-root', 'src/../../x']],
    [['--index-prefix', 'a\\b']],
    [['--index-prefix', './src']], // would match no git path: every file outside the prefix, 0 chunks
    [['--index-prefix', 'src//main']],
    [['--index-prefix', 'src/.']],
    [['--unknown']],
    [['positional']],
    [['--mailmap', CONTENT]], // a directory
    [['--mailmap', join(CONTENT, 'missing.mailmap')]],
  ])('%j', async (extra) => refusedEarly(index(extra)));

  it.each([
    ['--repo missing', ['index', '--sha', CONTENT_HEAD, '--visibility', 'public']],
    ['--visibility missing (SEC-01)', ['index', '--repo', CONTENT, '--sha', CONTENT_HEAD]],
    ['--visibility outside its enum', ['index', '--repo', CONTENT, '--sha', CONTENT_HEAD, '--visibility', 'internal']],
    ['--sha missing', ['index', '--repo', CONTENT, '--visibility', 'public']],
    ['--repo a file', ['index', '--repo', resolve('package.json'), '--sha', CONTENT_HEAD, '--visibility', 'public']],
    ['--repo a missing folder', ['index', '--repo', join(CONTENT, 'nope'), '--sha', CONTENT_HEAD, '--visibility', 'public']],
    ['--db not .sqlite', ['index', '--repo', CONTENT, '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', join(tmpdir(), 'cha-cli-unused.db')]],
    ['--db in a missing folder', ['index', '--repo', CONTENT, '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', join(tmpdir(), 'cha-no-such-folder', 'c.sqlite')]],
  ])('%s', async (_, argv) => refusedEarly(run([...argv, ...(argv.includes('--db') ? [] : ['--db', db])], ENV)));

  it.each([
    ['CHA_SALT unset (SEC-13)', { CHA_SALT: '' }],
    ['TC-10: dimension 3072', { CHA_EMBEDDING_DIMENSION: '3072' }],
    ['TC-10: dimension 1537', { CHA_EMBEDDING_DIMENSION: '1537' }],
    ['TC-74 c: provider ollama', { CHA_PROVIDER: 'ollama' }],
    ['provider outside its enum', { CHA_PROVIDER: 'openai' }],
    ['tier outside its enum', { CHA_GEMINI_TIER: 'free' }],
    ['CHA_LLM_MODE outside its enum', { CHA_LLM_MODE: 'fake' }],
    ['no embedding model (NFR-07)', { CHA_EMBEDDING_MODEL: '' }],
    ['cloud blocked (SEC-16)', { CHA_BLOCK_CLOUD: '1' }],
  ])('%s', async (_, env) => refusedEarly(index([], env)));

  it('--mailmap naming a valid file is refused as not built, before any side effect (TC-107)', async () => {
    const file = join(dir, 'aliases.mailmap');
    writeFileSync(file, 'Avery Lane <avery@fixture.invalid> A. Lane <alane@fixture.invalid>\n');
    await refusedEarly(index(['--mailmap', file, '--json']));
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'invalid', code: 'not_built' } });
  });

  it('a missing CHA_SALT exits 2 even when the variable is absent', async () => {
    const noSalt: Record<string, string> = { ...ENV };
    delete noSalt.CHA_SALT;
    await refusedEarly(run(['index', '--repo', CONTENT, '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', db], noSalt));
    expect(err).toContain('CHA_SALT');
  });

  it('TC-74 a: a private repository on the unpaid tier (the default) stops before any request or row', async () => {
    await refusedEarly(index(['--visibility', 'private', '--json']));
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'policy', code: 'private_unpaid' } });
    expect(err).toContain('unpaid Gemini tier');
  });

  it('a folder outside any git work tree exits 2 without a row', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'cha-not-a-repo-'));
    try {
      expect(await run(['index', '--repo', outside, '--sha', CONTENT_HEAD, '--visibility', 'public', '--db', db, '--json'], ENV)).toBe(2);
      expect(JSON.parse(out)).toMatchObject({ error: { code: 'bad_repo' } });
      expect(existsSync(db)).toBe(false);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('a well-formed SHA that is not in the clone exits 2 without a row (CHA never fetches)', async () => {
    expect(await withSha('0123456789abcdef0123456789abcdef01234567', ['--json'])).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { code: 'sha_not_found' } });
    expect(existsSync(db)).toBe(false);
  });
});

describe('CLI contract (FR-32, 04 section 5.4)', () => {
  it('a --db file that is not SQLite exits 1', async () => {
    writeFileSync(db, 'this is not a database '.repeat(50));
    expect(await index()).toBe(1);
  });

  it('commands not built yet exit 2; usage and help', async () => {
    for (const command of ['risk', 'pack', 'recheck', 'eval', 'purge']) expect(await run([command], ENV)).toBe(2);
    expect(err).toContain('not built yet');
    expect(await run([], ENV)).toBe(2);
    expect(await run(['frobnicate'], ENV)).toBe(2);
    expect(await run(['--help'], ENV)).toBe(0);
    expect(out).toContain('cha index --repo');
  });

  it('error output is one line on stderr, without control characters, and JSON on stdout with --json', async () => {
    expect(await index(['--\u001b[31mevil\nline', '--json'])).toBe(2); // parseArgs echoes the unknown option
    expect(err.trimEnd().split('\n')).toHaveLength(1);
    expect(err).toContain('evil');
    expect(err).not.toContain('\u001b');
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'invalid', code: 'bad_argument' } });
  });

  it('--json is read as parseArgs reads it: after -- it is the question, not the option', async () => {
    expect(await run(['ask', '--retrieve-only', '--db', db, '--', '--json'], ENV)).toBe(2);
    expect(out).toBe('');
    expect(err).toContain('not indexed');
    expect(await run(['ask', '--retrieve-only', '--json', '--db', db, '--', 'q'], ENV)).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'not_found', code: 'not_indexed' } });
  });
});
