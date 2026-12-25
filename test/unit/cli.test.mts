import * as cp from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { analyse, RISK_REPORT_SCHEMA, type RiskReport } from '../../src/core/analysis.js';
import { parseConfig, settingsFromEnv } from '../../src/core/config.js';
import { mine } from '../../src/core/gitmine.js';
import { inventory } from '../../src/core/ingest.js';
import { Db, open, setStats, setStatus, upsertSnapshot } from '../../src/core/store.js';
import { CONTENT_COMMIT_1, HEADS } from '../fixtures/heads.mjs';

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const gitCalls = () => vi.mocked(cp.execFile).mock.calls.length + vi.mocked(cp.spawn).mock.calls.length;

const CONTENT = resolve('.fixtures/content');
const CONTENT_HEAD = CONTENT_COMMIT_1;
// Replay from a folder with no cassettes: a valid run completes inventory, chunk and mine, then the embed stage stops
// with cassette_miss before any request. Full runs to `ready` are in e2e.test.mts.
const ENV = {
  CHA_SALT: 'unit-test-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'fixture-embed-model',
  CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: resolve('.fixtures', 'no-cassettes'),
};
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const WEB_TREE_SITTER = (JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> }).devDependencies['web-tree-sitter'];
const run =(argv: string[], env: Record<string, string>) => main(argv, env, WASM);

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
      grammar_versions: `{"web-tree-sitter":"${WEB_TREE_SITTER}","java":"0.23.5","python":"0.25.0"}`, status: 'failed', error: 'cassette_miss',
    })]); // TC-93: the parser runtime and grammar versions are recorded in the index metadata
    expect(Object.keys((JSON.parse(rows()[0]!.stats as string) as { stage_ms: object }).stage_ms)).toEqual(['inventory', 'chunk', 'mine', 'analysis']);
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
    expect(await run(['index', '--repo', resolve('.fixtures/history'), '--sha', HEADS.history,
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

  it('usage and help; every command is built (pack: pack.test.mts)', async () => {
    expect(await run(['pack'], ENV)).toBe(2); // no action: bad_argument
    expect(err).toContain('cha pack takes exactly one action');
    expect(await run([], ENV)).toBe(2);
    expect(await run(['frobnicate'], ENV)).toBe(2);
    expect(await run(['--help'], ENV)).toBe(0);
    expect(out).toContain('cha index --repo');
    expect(out).toContain('cha risk --db');
    expect(out).toContain('cha recheck --db <file.sqlite> --sha <full sha> [--repo <path>] [--json]'); // FR-31 (recheck.test.mts)
    expect(out).toContain('cha eval --db <file.sqlite> --questions <file.jsonl> [--run <n>] [--from-log <eval_run>] [--condition cha|no_retrieval]');
    expect(out).toContain('cha eval --db <file.sqlite> --questions <file.jsonl> --export-sheet <sheet.csv> --key <key.csv>');
    expect(out).toContain('cha eval --questions <file.jsonl> --import-grades <sheet.csv> --key <key.csv> [--out <file.json>] [--json]');
    expect(out).toContain('cha purge --db <file.sqlite> --yes [--json]');
    expect(out).toContain('Not built yet: index --mailmap.');
    expect(out).toContain('cha pack --module <name> --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]');
    expect(out).toContain('cha ask "<question>" [--retrieve-only] --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]');
    expect(out).not.toContain('ask without --retrieve-only');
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

describe('cha ask without --retrieve-only (CHA-27; FR-25, FR-32, SEC-06, D18)', () => {
  const QUESTION = 'Where is an owner found by id?';
  const gitArgs = () => vi.mocked(cp.execFile).mock.calls.map((c) => (c[1] as string[]).join(' '));
  const qaRows = () => {
    const d = new Db(db, { readOnly: true });
    try { return d.prepare('SELECT mode, refused, refusal_reason, error FROM qa_log ORDER BY id').all(); } finally { d.close(); }
  };
  let fetches: number;

  // A ready content snapshot at P from the inventory alone: 0 chunks, so an ask is refused no_context with no model call.
  // stats.doa_files marks a snapshot indexed by Week 2 code, which has the analysis stage and skips .mailmap.
  beforeEach(async () => {
    const d = open(db, { create: true });
    try {
      const snapshot = upsertSnapshot(d, {
        repo_root: CONTENT, sha: HEADS.content, commit_time_ms: Date.UTC(2026, 0, 2, 9), visibility: 'public',
        embed_model: ENV.CHA_EMBEDDING_MODEL, embed_dim: 768, embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
      });
      await inventory({ db: d, snapshot, root: CONTENT, config: parseConfig(settingsFromEnv(ENV)), stats: {} });
      setStats(d, snapshot.id, { doa_files: 0 }, []);
      setStatus(d, snapshot.id, 'ready');
    } finally {
      d.close();
    }
    vi.mocked(cp.execFile).mockClear();
    vi.mocked(cp.spawn).mockClear();
    fetches = 0;
    vi.stubGlobal('fetch', () => { fetches++; return Promise.reject(new Error('network')); });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('checks the snapshot commit in its clone with one git call, then refuses (exit 0) with one qa_log row', async () => {
    expect(await run(['ask', QUESTION, '--db', db], ENV)).toBe(0);
    expect(out).toBe(`Not found in the codebase at commit ${HEADS.content}.\n`);
    expect(gitArgs()).toEqual([expect.stringContaining(`rev-parse --verify --quiet --end-of-options ${HEADS.content}^{commit}`)]);
    expect([vi.mocked(cp.spawn).mock.calls.length, fetches]).toEqual([0, 0]);
    expect(qaRows()).toEqual([{ mode: 'cha', refused: 1, refusal_reason: 'no_context', error: null }]);
  });

  it('refuses a snapshot indexed by Week 1 code (no stats.doa_files; it may hold .mailmap chunks) before any git process, model call or row; --retrieve-only still reads it', async () => {
    const d = new Db(db);
    try { d.prepare("UPDATE repos SET stats = '{}'").run(); } finally { d.close(); }
    expect(await run(['ask', QUESTION, '--db', db, '--json'], ENV)).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'conflict', code: 'reindex_needed', message: expect.stringContaining('cha purge') as unknown } });
    expect([gitCalls(), fetches, qaRows()]).toEqual([0, 0, []]);
    out = '';
    expect(await run(['ask', QUESTION, '--retrieve-only', '--db', db], ENV)).toBe(0);
    expect(out).toContain('no chunks found');
  });

  it.each([
    ['a clone without the snapshot commit', () => resolve('.fixtures/history'), 'sha_not_found'],
    ['a folder outside any git work tree', () => dir, 'bad_repo'],
  ])('--repo naming %s exits 2 before any model call or row', async (_, repo, code) => {
    expect(await run(['ask', QUESTION, '--db', db, '--repo', repo(), '--json'], ENV)).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { kind: 'invalid', code } });
    expect([fetches, qaRows()]).toEqual([0, []]);
  });

  it('TC-68: a --db file that is not SQLite exits 1 before any git process or model call', async () => {
    const junk = join(dir, 'junk.sqlite');
    writeFileSync(junk, 'this is not a database '.repeat(50));
    expect(await run(['ask', QUESTION, '--db', junk, '--json'], ENV)).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ error: { code: 'internal_error' } });
    expect([gitCalls(), fetches]).toEqual([0, 0]);
  });

  it.each([
    ['--repo a missing folder', ['--repo', join(CONTENT, 'nope')]],
    ['--repo a file', ['--repo', resolve('package.json')]],
    ['TC-107(a): --condition', ['--condition', 'fts_only']],
    ['TC-107(a): --condition no_retrieval (only cha eval takes it, FR-36)', ['--condition', 'no_retrieval']],
  ])('%s is bad_argument before any git process', async (_, extra) => {
    expect(await run(['ask', QUESTION, '--db', db, '--json', ...extra], ENV)).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { code: 'bad_argument' } });
    expect([gitCalls(), fetches, qaRows()]).toEqual([0, 0, []]);
  });
});

describe('cha risk (CHA-24; FR-13, FR-17, FR-32; TC-21, TC-26, TC-68, TC-70)', () => {
  const HISTORY = resolve('.fixtures/history');
  const valid = new Ajv().compile(RISK_REPORT_SCHEMA);
  const risk = (extra: string[], env: Record<string, string> = ENV) => run(['risk', '--db', db, ...extra], env);
  const sql = (statement: string, ...params: string[]) => {
    const d = new Db(db);
    try { d.prepare(statement).run(...params); } finally { d.close(); }
  };
  let fetches: number;

  // A ready history snapshot with module root src, from the stages before embedding (cha risk reads no vector), with
  // the embedding settings ENV selects (DD-15). The git spy is cleared afterwards: cha risk itself must start no git.
  beforeEach(async () => {
    const d = open(db, { create: true });
    try {
      const snapshot = upsertSnapshot(d, {
        repo_root: HISTORY, sha: HEADS.history, commit_time_ms: Date.UTC(2026, 0, 30, 9), visibility: 'public',
        embed_model: ENV.CHA_EMBEDDING_MODEL, embed_dim: 768, embed_prefix_version: 'none', grammar_versions: '{}', module_root: 'src', index_prefix: '',
      });
      const ctx = { db: d, snapshot, root: HISTORY, salt: ENV.CHA_SALT, config: parseConfig({ ...settingsFromEnv(ENV), moduleRoot: 'src' }),
        stats: {} as Record<string, unknown>, warnings: [] as object[] };
      await inventory(ctx);
      await mine(ctx);
      analyse(ctx);
      setStats(d, snapshot.id, ctx.stats, ctx.warnings);
      setStatus(d, snapshot.id, 'ready');
    } finally {
      d.close();
    }
    vi.mocked(cp.execFile).mockClear();
    vi.mocked(cp.spawn).mockClear();
    fetches = 0;
    vi.stubGlobal('fetch', () => { fetches++; return Promise.reject(new Error('network')); });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('TC-21: --module owner --json gives 3 knowledge islands (75%) and 1 no clear author (25%), with no git, request or notice', async () => {
    expect(await risk(['--module', 'owner', '--json'])).toBe(0);
    const r = JSON.parse(out) as RiskReport;
    expect(r.module).toBe('owner');
    expect(r.modules).toEqual([expect.objectContaining({ module: 'owner', files: 4, knowledge_islands: 3, islands_pct: 75, no_clear_author: 1, no_clear_author_pct: 25 })]);
    expect(r.files.map((f) => f.path)).toEqual(['src/owner/OwnerDefaults.java', 'src/owner/OwnerMapper.java', 'src/owner/OwnerService.java', 'src/owner/OwnerValidator.java']);
    expect(r.truck_factor).toEqual({ value: null, status: 'inconclusive', authors_to_consult: [] }); // thin history (FR-16)
    expect(valid(r)).toBe(true);
    expect(out.split('\n')).toEqual([expect.stringMatching(/^\{.*\}$/), '']); // one JSON line
    expect([gitCalls(), fetches, err]).toEqual([0, 0, '']);
  });

  it('TC-26: --json validates against the schema and lists every module and non-skipped file exactly once', async () => {
    expect(await risk(['--json'])).toBe(0);
    const r = JSON.parse(out) as RiskReport;
    expect(valid(r), JSON.stringify(valid.errors)).toBe(true);
    const d = new Db(db, { readOnly: true });
    try {
      const kept = d.prepare('SELECT path, module FROM files WHERE skip_reason IS NULL ORDER BY path').all() as { path: string; module: string }[];
      expect(r.files.map((f) => f.path)).toEqual(kept.map((k) => k.path));
      expect(r.modules.map((m) => m.module).sort()).toEqual([...new Set(kept.map((k) => k.module))].sort());
    } finally {
      d.close();
    }
    expect(r.files.filter((f) => f.main_author).every((f) => typeof f.main_author_inactive === 'boolean')).toBe(true);
    expect(r.files.map((f) => [f.path, f.hotspot_rank])).toEqual([['README.md', 1], ['src/owner/OwnerDefaults.java', 4], ['src/owner/OwnerMapper.java', 3], // CHA-37, TC-24 (b)
      ['src/owner/OwnerService.java', 2], ['src/owner/OwnerValidator.java', 1], ['src/vet/VetRepository.java', 2], ['src/vet/VetSchedule.java', 1]]);
    expect(r.excluded_identities).toEqual(['dependabot[bot]']); // TC-18
  });

  it('TC-22, TC-26: with the thin-history check bypassed, the truck factor is computed, people by name, and validates', async () => {
    sql("UPDATE repos SET warnings = json_remove(warnings, '$[0]')"); // thin_history is the first warning
    expect(await risk(['--json'])).toBe(0);
    const r = JSON.parse(out) as RiskReport;
    expect(r.truck_factor).toEqual({ value: 2, status: 'computed', authors_to_consult: ['Avery Lane', 'Casey Hart'] });
    expect(r.modules.map((m) => [m.module, m.truck_factor.value])).toEqual([['owner', 1], ['vet', 3], ['(root)', null]]);
    expect(valid(r), JSON.stringify(valid.errors)).toBe(true);
    out = '';
    expect(await risk([])).toBe(0);
    expect(out).toContain('Truck factor (repository): 2. People to consult: Avery Lane, Casey Hart.');
    expect([gitCalls(), fetches, err]).toEqual([0, 0, '']);
  });

  it('prints Markdown by default', async () => {
    expect(await risk([])).toBe(0);
    expect(out).toContain('# Knowledge risk');
    expect(out).toContain('| owner | 4 | 3 (75%) | 0 | 1 (25%) | inconclusive |');
    expect(out).toContain('| src/vet/VetRepository.java | vet | 1 | Asha Rao | 2026-01-11 | yes | no | 2 |');
    expect(out).toContain('Excluded identities (bots): dependabot\\[bot\\]');
    expect([gitCalls(), fetches, err]).toEqual([0, 0, '']);
  });

  it('escapes DEL and C1 control characters in JSON and strips them from Markdown (D3, SEC-05)', async () => {
    sql('UPDATE authors SET display_name = ? WHERE display_name = ?', 'Avery\u009b[31mLane\u007f', 'Avery Lane');
    expect(await risk(['--json'])).toBe(0);
    expect(out).not.toMatch(/[\u007f-\u009f]/);
    expect(out).toContain('Avery\\u009b[31mLane\\u007f');
    expect((JSON.parse(out) as RiskReport).files.find((f) => f.path === 'src/owner/OwnerService.java')!.main_author!.display_name)
      .toBe('Avery\u009b[31mLane\u007f');
    out = '';
    expect(await risk([])).toBe(0);
    expect(out).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    expect(out).toContain('| Avery\\[31mLane |');
  });

  it.each([
    ['an unknown option', ['--frobnicate'], 'bad_argument'],
    ['a positional argument', ['owner'], 'bad_argument'],
    ['an empty --module', ['--module', ''], 'bad_argument'],
    ['--snapshot 0', ['--snapshot', '0'], 'bad_argument'],
    ['--snapshot abc', ['--snapshot', 'abc'], 'bad_argument'],
    ['an absent --snapshot', ['--snapshot', '99'], 'unknown_snapshot'],
    ['an unknown module (SEC-06)', ['--module', 'nope'], 'unknown_module'],
  ])('%s exits 2 (TC-70)', async (_, extra, code) => {
    expect(await risk([...extra, '--json'])).toBe(2);
    expect(JSON.parse(out)).toMatchObject({ error: { code } });
    expect(gitCalls()).toBe(0);
  });

  it('settings and database errors exit 2 or 1 as 04 section 5.4 says (TC-68)', async () => {
    const code = async (argv: string[], env: Record<string, string> = ENV) => {
      out = '';
      const exit = await run([...argv, '--json'], env);
      return [exit, (JSON.parse(out) as { error: { code: string } }).error.code];
    };
    expect(await code(['risk'])).toEqual([2, 'bad_argument']); // no --db
    expect(await code(['risk', '--db', db], { ...ENV, CHA_GENERATION_MODEL: '' })).toEqual([2, 'bad_setting']);
    expect(await code(['risk', '--db', join(dir, 'missing.sqlite')])).toEqual([2, 'not_indexed']);
    new Db(join(dir, 'empty.sqlite')).close(); // SQLite, user_version 0
    expect(await code(['risk', '--db', join(dir, 'empty.sqlite')])).toEqual([2, 'not_indexed']);
    writeFileSync(join(dir, 'junk.sqlite'), 'this is not a database '.repeat(50));
    expect(await code(['risk', '--db', join(dir, 'junk.sqlite')])).toEqual([1, 'internal_error']);
    expect(await code(['risk', '--db', db], { ...ENV, CHA_EMBEDDING_MODEL: 'another-model' })).toEqual([1, 'reindex_needed']);
    sql("UPDATE repos SET status = 'failed', error = 'cassette_miss'");
    expect(await code(['risk', '--db', db])).toEqual([1, 'not_ready']);
    expect(await code(['risk', '--db', db, '--snapshot', '1'])).toEqual([1, 'not_ready']);
    expect([gitCalls(), fetches]).toEqual([0, 0]);
  });
});
