// End to end through the CLI in-process (06 level C): cha index runs inventory, chunk, mine and embed on the content
// fixture, and cha ask --retrieve-only ranks chunks (FR-07, FR-08, FR-18, NFR-10, SEC-01, SEC-03).
// The cassettes are recorded inside this file against a stubbed fetch whose vectors are SYNTHETIC (feature hashing of
// words), never real Gemini output; they live in a temporary folder and are replayed with no key and no network.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { parseConfig } from '../../src/core/config.js';
import { embedChunks, embedLimits } from '../../src/core/embed.js';
import { splitIdentifiers, splitLines } from '../../src/core/ingest.js';
import * as llm from '../../src/core/llm.js';
import { search } from '../../src/core/retrieval.js';
import { spikeSecretSamples } from '../../src/core/spikes.js';
import { Db, getSnapshot, insertChunks, insertFiles, open, pendingChunks, upsertSnapshot } from '../../src/core/store.js';
import { UNCOMMITTED_EDIT } from '../fixtures/build.mjs';

vi.mock('../../src/core/llm.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/llm.js')>();
  return { ...real, generateJson: vi.fn(real.generateJson) };
});

const CONTENT = resolve('.fixtures/content');
const P = 'd2fface777a18aa4776d41fb090d10659db9b269'; // content HEAD (test/unit/fixtures.test.mts)
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const KEY = `cha-test-key-${randomUUID()}`; // fake, with a random suffix (06 section 3.4)
const DIM = 64;
const QUESTION = 'Where is an owner found by id?';
const HISTORY = resolve('.fixtures/history');
const HISTORY_HEAD = 'af0eade17a4cfabd51b19075c25cc8045a2dda68';
// Runs of 16+ key-like characters (as in redact.test), so multi-line planted values are checked too. AWS access key
// IDs and GCP private_key_id are identifiers the preset keeps (W1 measurement).
const leakedRuns = (value: string, text: string) => (value.match(/[A-Za-z0-9+/]{16,}/g) ?? [])
  .filter((run) => text.includes(run) && !/^(AKIA[A-Z2-7]{16}|[0-9a-f]{40})$/.test(run));
const porcelain = () => execFileSync('git', ['--no-optional-locks', '-C', CONTENT, 'status', '--porcelain'], { encoding: 'utf8' });

let dir: string;
let cassettes: string;
const ENV = () => ({
  CHA_SALT: 'e2e-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
  CHA_EMBEDDING_DIMENSION: String(DIM), CHA_CASSETTE_DIR: cassettes,
});
const REPLAY = () => ({ ...ENV(), CHA_LLM_MODE: 'replay' });
const LIVE = () => ({ ...ENV(), CHA_LLM_MODE: 'live', GEMINI_API_KEY: KEY });

/** SYNTHETIC vectors: words and identifier parts hashed into `dim` buckets, unnormalised, never zero. */
function syntheticVector(text: string, dim: number): number[] {
  const v: number[] = Array.from({ length: dim }, (_, i) => (i === 0 ? 0.01 : 0));
  for (const w of `${splitIdentifiers(text)} ${text.toLowerCase()}`.split(/[^a-z0-9]+/).filter(Boolean)) {
    const i = createHash('sha256').update(w).digest().readUInt32BE(0) % dim;
    v[i] = v[i]! + 1;
  }
  return v;
}

interface Call { url: string; key: string | null; body: string; texts: string[]; dims: number[] }
let calls: Call[];
/** The fetch stub of 06 section 3.5: records each request; `fail(n)` makes the n-th call (1-based) an HTTP 400. */
function stubEmbedder(fail: (n: number) => boolean = () => false) {
  vi.stubGlobal('fetch', (url: string | URL, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? init.body : '';
    const requests = (JSON.parse(body) as { requests: { content: { parts: { text: string }[] }; outputDimensionality: number }[] }).requests;
    calls.push({
      url: String(url), key: new Headers(init.headers).get('x-goog-api-key'), body,
      texts: requests.map((r) => r.content.parts.map((p) => p.text).join('')), dims: requests.map((r) => r.outputDimensionality),
    });
    const ok = !fail(calls.length);
    const json = ok ? { embeddings: requests.map((r) => ({ values: syntheticVector(r.content.parts[0]!.text, r.outputDimensionality) })) }
      : { error: { code: 400, message: 'scripted failure', status: 'INVALID_ARGUMENT' } };
    return Promise.resolve(new Response(JSON.stringify(json), { status: ok ? 200 : 400, headers: { 'content-type': 'application/json' } }));
  });
}

/** Runs the CLI in-process with stdout and stderr captured. */
async function cha(argv: string[], env: Record<string, string>) {
  let out = '';
  let err = '';
  const o = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
  const e = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
  try {
    return { code: await main(argv, env, WASM), out, err };
  } finally {
    o.mockRestore();
    e.mockRestore();
  }
}
const index = (db: string, env: Record<string, string>, extra: string[] = []) =>
  cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'public', '--db', db, '--json', ...extra], env);
const ask = (db: string, env: Record<string, string>, question = QUESTION, extra: string[] = []) =>
  cha(['ask', question, '--retrieve-only', '--db', db, '--json', ...extra], env);

interface Hit { rank: number; path: string; start_line: number; end_line: number; symbol: string | null; fts_rank: number | null; vector_rank: number | null }
const hits = (out: string) => (JSON.parse(out) as { results: Hit[] }).results;
function query<T>(db: string, sql: string, ...params: (string | number)[]): T[] {
  const d = new Db(db, { readOnly: true });
  try { return d.prepare(sql).all(...params) as T[]; } finally { d.close(); }
}
const snapshotRow = (db: string) => query<{ status: string; error: string | null; stats: string }>(db, 'SELECT * FROM repos ORDER BY id DESC LIMIT 1')[0]!;

let recordDb: string;
let replayDb: string;
let recorded: { index: Awaited<ReturnType<typeof cha>>; ask: Awaited<ReturnType<typeof cha>>; calls: Call[] };
let replayed: { index: Awaited<ReturnType<typeof cha>>; ask: Awaited<ReturnType<typeof cha>>; calls: number };
let statusBefore: string;

beforeAll(async () => {
  statusBefore = porcelain();
  dir = mkdtempSync(join(tmpdir(), 'cha-e2e-'));
  cassettes = join(dir, 'cassettes');
  recordDb = join(dir, 'record.sqlite');
  replayDb = join(dir, 'replay.sqlite');
  // Record: fake key, stubbed fetch.
  calls = [];
  stubEmbedder();
  const env = { ...ENV(), CHA_LLM_MODE: 'record', GEMINI_API_KEY: KEY };
  recorded = { index: await index(recordDb, env), ask: await ask(recordDb, env), calls };
  vi.unstubAllGlobals();
  // Replay: no key, on a fresh database; any fetch is counted (and would fail).
  calls = [];
  vi.stubGlobal('fetch', () => { calls.push({} as Call); return Promise.reject(new Error('network')); });
  replayed = { index: await index(replayDb, REPLAY()), ask: await ask(replayDb, REPLAY()), calls: 0 };
  replayed.calls = calls.length;
  vi.unstubAllGlobals();
}, 180_000);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(llm.generateJson).mockClear();
  embedLimits.batch = 50;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('cha index then cha ask --retrieve-only, recorded and replayed (M1 exit; TC-29, FR-18, FR-35)', () => {
  it('replay with no key and no network reaches ready and returns findOwnerById first with path:start-end', () => {
    expect(recorded.index.code, recorded.index.err).toBe(0);
    expect(replayed.index.code, replayed.index.err).toBe(0);
    expect(JSON.parse(replayed.index.out)).toMatchObject({ snapshot: { status: 'ready', error: null } });
    expect(replayed.calls).toBe(0);
    expect(replayed.ask.code, replayed.ask.err).toBe(0);
    const [first] = hits(replayed.ask.out);
    expect(first).toMatchObject({ rank: 1, path: OWNER, start_line: 4, end_line: 6, symbol: 'findOwnerById', fts_rank: 1, vector_rank: 1 });
    expect(hits(replayed.ask.out).length).toBeLessThanOrEqual(8);
    expect(replayed.ask.out).toBe(recorded.ask.out); // deterministic: same ranking on a freshly built database
  });

  it('the plain-text output lists path:start-end; no generation call happens (TC-29)', async () => {
    const r = await cha(['ask', QUESTION, '--retrieve-only', '--db', replayDb], REPLAY());
    expect(r.code).toBe(0);
    expect(r.out).toContain(`1. ${OWNER}:4-6 findOwnerById (full-text rank 1, vector rank 1)`);
    expect(r.out).toContain(P);
    expect(vi.mocked(llm.generateJson)).not.toHaveBeenCalled();
  });

  it('TC-01 (FR-01): chunks hold the content committed at P, not the uncommitted edit, and the work tree is untouched', () => {
    expect(statusBefore).toContain(` M ${OWNER}`); // positive control: the fixture's work tree differs from P
    expect(readFileSync(join(CONTENT, OWNER), 'utf8')).toContain(UNCOMMITTED_EDIT);
    expect(porcelain()).toBe(statusBefore);
    expect(query(replayDb, 'SELECT path FROM chunks WHERE instr(text, ?) > 0', UNCOMMITTED_EDIT)).toEqual([]);
    const committed = splitLines(execFileSync('git', ['-C', CONTENT, 'show', `${P}:${OWNER}`], { encoding: 'utf8' }));
    const chunks = query<{ start_line: number; end_line: number; text: string }>(replayDb, 'SELECT start_line, end_line, text FROM chunks WHERE path = ?', OWNER);
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) expect(c.text).toBe(committed.slice(c.start_line - 1, c.end_line).join('\n'));
  });

  it('a question with no full-text token uses the vector list alone', async () => {
    stubEmbedder();
    calls = [];
    const r = await ask(replayDb, LIVE(), 'what is it');
    expect(r.code, r.err).toBe(0);
    expect(hits(r.out).length).toBeGreaterThan(0);
    expect(hits(r.out).every((h) => h.fts_rank === null && h.vector_rank !== null)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.texts).toEqual(['task: code retrieval | query: what is it']);
  });
});

describe('embedding stage (CHA-19; TC-09, TC-15, SEC-03, SEC-10)', () => {
  const chunkCount = (db: string) => query<{ n: number }>(db, 'SELECT count(*) AS n FROM chunks')[0]!.n;

  it('TC-09(a): every chunk has the model, dimension, prefix version and a normalised 4 x dim byte BLOB', () => {
    const rows = query<{ embed_model: string; embed_dim: number; embed_prefix_version: string; embedding: Uint8Array }>(replayDb,
      'SELECT embed_model, embed_dim, embed_prefix_version, embedding FROM chunks');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r).toMatchObject({ embed_model: 'gemini-embedding-2', embed_dim: DIM, embed_prefix_version: 'gemini-embedding-2:v1' });
      expect(r.embedding.byteLength).toBe(4 * DIM);
      const v = new Float32Array(r.embedding.slice().buffer);
      expect(Math.hypot(...v)).toBeCloseTo(1, 5);
    }
  });

  it('TC-09(b): one input per chunk in batches of 50, each with the document prefix; the key only in its header', () => {
    const embedCalls = recorded.calls.slice(0, -1); // the last call is the question
    const n = chunkCount(recordDb);
    expect(embedCalls).toHaveLength(Math.ceil(n / 50));
    expect(embedCalls.map((c) => c.texts.length)).toEqual(embedCalls.map((_, i) => Math.min(50, n - 50 * i)));
    const texts = embedCalls.flatMap((c) => c.texts);
    expect(texts).toContain(`title: ${OWNER} findOwnerById | text:     public Owner findOwnerById(int id) {\n        return null;\n    }`);
    for (const c of recorded.calls) {
      expect(c.url).toBe('https://generativelanguage.googleapis.com/v1/models/gemini-embedding-2:batchEmbedContents');
      expect(c.dims.every((d) => d === DIM)).toBe(true);
      expect(c.key).toBe(KEY);
      expect(c.url + c.body).not.toContain(KEY);
    }
    expect(texts.every((t) => /^title: \S.* \| text: /s.test(t))).toBe(true);
    expect(recorded.calls.at(-1)!.texts).toEqual([`task: code retrieval | query: ${QUESTION}`]);
  });

  it('security: SEC-03: no planted secret and no .env or .pem content leaves the machine; cassettes hold no key', () => {
    const sent = recorded.calls.map((c) => c.body).join('\n');
    for (const value of [...spikeSecretSamples().map((s) => s.value), 'oncall-team@corp.invalid']) {
      expect(sent).not.toContain(JSON.stringify(value).slice(1, -1));
      expect(leakedRuns(value, sent)).toEqual([]);
    }
    expect(sent).toContain('[REDACTED:');
    expect(sent).not.toMatch(/STRIPE_SECRET_KEY|keys\/dev\.pem|title: \.env/);
    const files = readdirSync(cassettes);
    expect(files.length).toBe(recorded.calls.length);
    for (const f of files) {
      const text = gunzipSync(readFileSync(join(cassettes, f))).toString('utf8');
      expect(text).not.toContain(KEY);
      expect(text).not.toMatch(/x-goog-api-key/i);
    }
  });

  it('TC-15 / NFR-10: the repos row holds per-stage durations, file, chunk and embedding-call counts', () => {
    const stats = JSON.parse(snapshotRow(recordDb).stats) as Record<string, unknown>;
    const n = chunkCount(recordDb);
    expect(Object.keys(stats.stage_ms as object)).toEqual(['inventory', 'chunk', 'mine', 'embed']);
    expect(stats).toMatchObject({
      files: expect.any(Number) as unknown, files_skipped: expect.objectContaining({ secret_path: 2 }) as unknown,
      files_chunked: expect.any(Number) as unknown, chunks: expect.any(Object) as unknown, commits: 2, authors: 1,
      embedding_calls: Math.ceil(n / 50), embedded: n, embed_redactions: {},
    });
  });

  it('security: SEC-16(c): record and live print the egress notice and the cassette folder; replay sends nothing and prints no notice', () => {
    expect(recorded.index.err).toContain('notice: redacted chunk text and questions are sent to the Gemini API');
    expect(recorded.index.err).toContain(`cassettes in ${cassettes}`);
    expect(replayed.index.err).not.toContain('notice:');
    expect(replayed.index.err).toContain('CHA_LLM_MODE=replay');
  });
});

describe('index status and resume (FR-08, TC-12) and model changes (FR-07, TC-11)', () => {
  it('a provider failure after the first batch leaves the snapshot failed; ask says not ready with 0 calls; a re-run completes it', async () => {
    const db = join(dir, 'resume.sqlite');
    embedLimits.batch = 10; // the fixture's chunks then need 3 batches
    calls = [];
    stubEmbedder((n) => n === 2);
    const failed = await index(db, LIVE());
    expect(failed.code).toBe(1);
    expect(JSON.parse(failed.out)).toMatchObject({ error: { kind: 'provider', code: 'provider_error' } });
    expect(snapshotRow(db)).toMatchObject({ status: 'failed', error: 'provider_error' });
    expect(query<{ n: number }>(db, 'SELECT count(embedding) AS n FROM chunks')[0]!.n).toBe(10); // the first batch was kept

    calls = [];
    const notReady = await ask(db, LIVE());
    expect(notReady.code).toBe(1);
    expect(JSON.parse(notReady.out)).toMatchObject({ error: { kind: 'conflict', code: 'not_ready' } });
    const named = await ask(db, LIVE(), QUESTION, ['--snapshot', '1']);
    expect(named.code).toBe(1);
    expect(JSON.parse(named.out)).toMatchObject({ error: { code: 'not_ready', message: expect.stringContaining('failed (provider_error)') as unknown } });
    expect(calls).toHaveLength(0);

    stubEmbedder();
    const resumed = await index(db, LIVE());
    expect(resumed.code, resumed.err).toBe(0);
    expect(snapshotRow(db)).toMatchObject({ status: 'ready', error: null });
    const count = (d: string) => query<{ n: number; keys: number; embedded: number }>(d,
      "SELECT count(*) AS n, count(DISTINCT path || ':' || start_line || ':' || end_line || ':' || kind) AS keys, count(embedding) AS embedded FROM chunks")[0];
    expect(count(db)).toEqual(count(replayDb));
    const missing = Math.ceil((count(db)!.n - 10) / 10); // only the chunks the failed run did not store
    expect(calls).toHaveLength(missing);
    expect(JSON.parse(snapshotRow(db).stats)).toMatchObject({ embedding_calls: missing, embedded: count(db)!.n });
    expect(query(db, 'SELECT id FROM repos')).toHaveLength(1);
  });

  it.each([
    ['another embedding model', { CHA_EMBEDDING_MODEL: 'fixture-embed-model-b' }],
    ['another dimension', { CHA_EMBEDDING_DIMENSION: '32' }],
  ])('TC-11: %s: ask exits 1 with a re-index message and makes no model call', async (_, change) => {
    stubEmbedder();
    calls = [];
    const r = await ask(replayDb, { ...LIVE(), ...change });
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'conflict', code: 'reindex_needed' } });
    expect(r.err).toContain('re-index');
    expect(calls).toHaveLength(0);
  });

  it('TC-11: re-indexing with the new dimension creates a second snapshot, and ask uses it', async () => {
    const db = join(dir, 'switch.sqlite');
    stubEmbedder();
    expect((await index(db, LIVE())).code).toBe(0);
    expect((await index(db, { ...LIVE(), CHA_EMBEDDING_DIMENSION: '32' })).code).toBe(0);
    expect(query(db, 'SELECT id, embed_dim FROM repos ORDER BY id')).toEqual([{ id: 1, embed_dim: DIM }, { id: 2, embed_dim: 32 }]);
    const r = await ask(db, { ...LIVE(), CHA_EMBEDDING_DIMENSION: '32' }, QUESTION);
    expect(r.code, r.err).toBe(0);
    expect(JSON.parse(r.out)).toMatchObject({ snapshot: { id: 2 } });
    expect((await ask(db, LIVE(), QUESTION, ['--snapshot', '1'])).code).toBe(0);
    calls = [];
    const mismatch = await ask(db, { ...LIVE(), CHA_EMBEDDING_DIMENSION: '32' }, QUESTION, ['--snapshot', '1']);
    expect(mismatch.code).toBe(1);
    expect(JSON.parse(mismatch.out)).toMatchObject({ error: { code: 'reindex_needed' } });
    expect(calls).toHaveLength(0);
  });

  it('security: TC-74(a) ask on a private snapshot with the unpaid tier stops before any request', async () => {
    const db = join(dir, 'private.sqlite');
    stubEmbedder();
    const paid = { ...LIVE(), CHA_GEMINI_TIER: 'paid' };
    expect((await cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'private', '--db', db], paid)).code).toBe(0);
    calls = [];
    const r = await ask(db, LIVE());
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'policy', code: 'private_unpaid' } });
    expect(calls).toHaveLength(0);
    expect((await ask(db, paid)).code).toBe(0); // TC-74(d): the declared paid tier is allowed
  });

  it('security: TC-89 (SEC-13): cha index on the history fixture prints no e-mail address, as JSON or as text', async () => {
    const db = join(dir, 'history.sqlite');
    const argv = ['index', '--repo', HISTORY, '--sha', HISTORY_HEAD, '--visibility', 'public', '--db', db];
    stubEmbedder();
    const json = await cha([...argv, '--json'], LIVE());
    expect(json.code, json.err).toBe(0);
    expect(JSON.parse(json.out)).toMatchObject({ snapshot: { status: 'ready', stats: { commits: 30, authors: 6 } } });
    const text = await cha(argv, LIVE()); // ready: printed as text, unchanged
    expect(text.out).toContain('ready');
    for (const output of [json.out, json.err, text.out, text.err]) {
      expect(output).not.toContain('@');
      expect(output).not.toContain('fixture.invalid');
    }
  });

  it('a ready snapshot is returned unchanged by a re-run, with no model call', async () => {
    stubEmbedder();
    calls = [];
    const r = await index(replayDb, LIVE());
    expect(r.code).toBe(0);
    expect(calls).toHaveLength(0);
  });
});

describe('security: SEC-01 gate inside the embedding stage (TC-74 a, defence in depth)', () => {
  /** A snapshot with one pending chunk, written straight to the store (so its text skipped the chunk stage's redaction). */
  function oneChunk(name: string, visibility: 'public' | 'private', text: string) {
    const db = open(join(dir, `${name}.sqlite`), { create: true });
    const snapshot = upsertSnapshot(db, {
      repo_root: CONTENT, sha: P, commit_time_ms: 0, visibility, embed_model: 'm', embed_dim: 4,
      embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
    });
    const fileId = insertFiles(db, snapshot.id, [{ path: 'a.txt', module: '(root)', language: 'txt', size_bytes: 1, line_count: 1, skip_reason: null, in_index_prefix: 1 }]).get('a.txt')!;
    insertChunks(db, snapshot.id, [{ file_id: fileId, path: 'a.txt', kind: 'window', symbol: null, language: 'txt', start_line: 1, end_line: 1, text, redactions: 0, tokens: '' }]);
    calls = [];
    stubEmbedder();
    llm.configure(parseConfig({ generationModel: 'g', embeddingModel: 'm', embeddingDimension: 4 }), KEY, 'live', cassettes);
    return { db, snapshot };
  }

  it('the second redaction pass runs on every outbound text, and its counts reach the stats (SEC-03)', async () => {
    const { db, snapshot } = oneChunk('second-pass', 'public', 'mail ops-lead@corp.invalid now');
    try {
      const stats: Record<string, unknown> = {};
      await embedChunks({ db, snapshot, policy: { provider: 'gemini', tier: 'unpaid', visibility: 'public', cloudBlocked: false, noticeAccepted: true }, stats, warnings: [] });
      expect(calls[0]!.texts).toEqual(['mail [REDACTED:email] now']);
      expect(stats).toMatchObject({ embedding_calls: 1, embedded: 1, embed_redactions: { email: 1 } });
    } finally {
      db.close();
    }
  });

  it('a cancelled run stops at the batch boundary with error cancelled and no request (04 section 3.4.6)', async () => {
    const { db, snapshot } = oneChunk('cancel', 'public', 'x');
    try {
      const policy = { provider: 'gemini', tier: 'unpaid', visibility: 'public', cloudBlocked: false, noticeAccepted: true } as const;
      await expect(embedChunks({ db, snapshot, policy, stats: {}, warnings: [], signal: AbortSignal.abort() }))
        .rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
      expect(calls).toHaveLength(0);
    } finally {
      db.close();
    }
  });

  it.each([
    ['private + unpaid', { visibility: 'private', tier: 'unpaid', cloudBlocked: false }, 'private_unpaid'],
    ['cloud blocked', { visibility: 'public', tier: 'paid', cloudBlocked: true }, 'cloud_blocked'],
  ] as const)('%s stops before any request and leaves the chunk pending', async (_, p, code) => {
    const { db, snapshot } = oneChunk(`gate-${code}`, p.visibility, 'x');
    try {
      const policy = { provider: 'gemini', tier: p.tier, visibility: p.visibility, cloudBlocked: p.cloudBlocked, noticeAccepted: true } as const;
      await expect(embedChunks({ db, snapshot, policy, stats: {}, warnings: [] })).rejects.toMatchObject({ kind: 'policy', code });
      expect(calls).toHaveLength(0);
      expect(pendingChunks(db, snapshot.id, 10)).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});

describe('security: the query side passes the choke point (04 section 3.9.1, SEC-01, SEC-03)', () => {
  it('a question holding an e-mail address is sent redacted', async () => {
    stubEmbedder();
    calls = [];
    const r = await ask(replayDb, LIVE(), 'Who reads ops-lead@corp.invalid mail?');
    expect(r.code, r.err).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.texts).toEqual(['task: code retrieval | query: Who reads [REDACTED:email] mail?']);
    expect(calls[0]!.body).not.toContain('ops-lead');
  });

  it('search() itself refuses a private snapshot on the unpaid tier before any request', async () => {
    stubEmbedder();
    calls = [];
    llm.configure(parseConfig({ generationModel: 'g', embeddingModel: 'gemini-embedding-2', embeddingDimension: DIM }), KEY, 'live', cassettes);
    const db = open(replayDb, { create: false });
    try {
      const policy = { provider: 'gemini', tier: 'unpaid', visibility: 'private', cloudBlocked: false, noticeAccepted: true } as const;
      await expect(search(db, getSnapshot(db, 1), QUESTION, policy)).rejects.toMatchObject({ kind: 'policy', code: 'private_unpaid' });
      expect(calls).toHaveLength(0);
      expect(await search(db, getSnapshot(db, 1), QUESTION, { ...policy, visibility: 'public' })).not.toEqual([]); // positive control
      expect(calls).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});

describe('cha ask input checks (FR-32, SEC-06)', () => {
  it.each([
    ['no --retrieve-only (M2)', ['ask', QUESTION, '--db', 'x.sqlite'], 'not_built'],
    ['no question', ['ask', '--retrieve-only', '--db', 'x.sqlite'], 'bad_argument'],
    ['two questions', ['ask', 'a', 'b', '--retrieve-only', '--db', 'x.sqlite'], 'bad_argument'],
    ['an empty question', ['ask', '  ', '--retrieve-only', '--db', 'x.sqlite'], 'bad_argument'],
    ['a question over 2,000 characters', ['ask', 'q'.repeat(2_001), '--retrieve-only', '--db', 'x.sqlite'], 'question_too_long'],
    ['no --db', ['ask', QUESTION, '--retrieve-only'], 'bad_argument'],
    ['a --snapshot that is not an ID', ['ask', QUESTION, '--retrieve-only', '--db', 'x.sqlite', '--snapshot', '1;'], 'bad_argument'],
    ['an unknown option', ['ask', QUESTION, '--retrieve-only', '--db', 'x.sqlite', '--frobnicate'], 'bad_argument'],
  ])('%s exits 2', async (_, argv, code) => {
    const r = await cha([...argv.map((a) => (a === 'x.sqlite' ? join(dir, 'missing.sqlite') : a)), '--json'], REPLAY());
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code } });
  });

  it('a missing database or unknown snapshot exits 2; a missing CHA_EMBEDDING_MODEL is a settings error', async () => {
    expect(JSON.parse((await ask(join(dir, 'missing.sqlite'), REPLAY())).out)).toMatchObject({ error: { kind: 'not_found', code: 'not_indexed' } });
    const unknown = await ask(replayDb, REPLAY(), QUESTION, ['--snapshot', '99']);
    expect(unknown.code).toBe(2);
    expect(JSON.parse(unknown.out)).toMatchObject({ error: { code: 'unknown_snapshot' } });
    expect((await ask(replayDb, { ...REPLAY(), CHA_EMBEDDING_MODEL: '' })).code).toBe(2);
  });

  it('a question of exactly 2,000 characters is accepted (TC-70 boundary)', async () => {
    stubEmbedder();
    calls = [];
    const r = await ask(replayDb, LIVE(), 'q'.repeat(2_000));
    expect(r.code, r.err).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('live mode without a key is refused before any request (no_api_key)', async () => {
    stubEmbedder();
    calls = [];
    const r = await ask(replayDb, { ...ENV(), CHA_LLM_MODE: 'live' });
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'policy', code: 'no_api_key' } });
    expect(calls).toHaveLength(0);
  });
});
