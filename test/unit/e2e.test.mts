// End to end through the CLI in-process (06 level C): cha index runs inventory, chunk, mine, analysis and embed on the content
// fixture, cha ask --retrieve-only ranks chunks, and cha ask answers or refuses (FR-07, FR-08, FR-18, FR-24 to FR-26,
// NFR-10, SEC-01, SEC-03, SEC-05, SEC-10).
// The cassettes are recorded inside this file against a stubbed fetch whose vectors are SYNTHETIC (feature hashing of
// words) and whose generated answers are SCRIPTED, never real Gemini output; they live in a temporary folder and are
// replayed with no key and no network.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Ajv } from 'ajv';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NOTICE, type AskResult } from '../../src/core/answer.js';
import { parseConfig } from '../../src/core/config.js';
import { embedChunks, embedLimits } from '../../src/core/embed.js';
import { splitLines } from '../../src/core/ingest.js';
import * as llm from '../../src/core/llm.js';
import { search } from '../../src/core/retrieval.js';
import { getSnapshot, insertChunks, insertFiles, open, pendingChunks, upsertSnapshot } from '../../src/core/store.js';
import { UNCOMMITTED_EDIT } from '../fixtures/build.mjs';
import { HEADS } from '../fixtures/heads.mjs';
import { cha, claimOn, CONTENT, determinismTables, fakeKey, fileText, leakedRuns, noNetwork, planted, query, quotable, stubGemini, type GeminiCall } from './harness.mjs';

vi.mock('../../src/core/llm.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/llm.js')>();
  return { ...real, generateJson: vi.fn(real.generateJson) };
});

const P = HEADS.content;
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const KEY = fakeKey();
const DIM = 64;
const QUESTION = 'Where is an owner found by id?';
const HISTORY = resolve('.fixtures/history');
const HISTORY_HEAD = HEADS.history;
const porcelain = () => execFileSync('git', ['--no-optional-locks', '-C', CONTENT, 'status', '--porcelain'], { encoding: 'utf8' });

let dir: string;
let cassettes: string;
const ENV = () => ({
  CHA_SALT: 'e2e-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
  CHA_EMBEDDING_DIMENSION: String(DIM), CHA_CASSETTE_DIR: cassettes,
});
const REPLAY = () => ({ ...ENV(), CHA_LLM_MODE: 'replay' });
const LIVE = () => ({ ...ENV(), CHA_LLM_MODE: 'live', GEMINI_API_KEY: KEY });

let calls: GeminiCall[];
const isGenerate = (c: GeminiCall) => c.url.includes(':generateContent');
const NOT_FOUND = { not_found: true, claims: [], unanswered_aspects: ['all of it'] };
/** The SCRIPTED model: the JSON answer for a prompt, or a Response to send as it is (an HTTP error). */
let generate: (prompt: string) => unknown = () => NOT_FOUND;

/** The harness fetch stub recording into `calls`; `fail(n)` makes the n-th call (1-based) an HTTP 400 if it is an embedding. */
const stubEmbedder = (fail: (n: number) => boolean = () => false) => stubGemini({
  onCall: (c) => calls.push(c),
  generate: (prompt) => { const out = generate(prompt); return out instanceof Response ? out : JSON.stringify(out); },
  fail: (c) => (c.op === 'embed' && fail(calls.length)
    ? Response.json({ error: { code: 400, message: 'scripted failure', status: 'INVALID_ARGUMENT' } }, { status: 400 }) : undefined),
});
const index = (db: string, env: Record<string, string>, extra: string[] = []) =>
  cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'public', '--db', db, '--json', ...extra], env);
const ask = (db: string, env: Record<string, string>, question = QUESTION, extra: string[] = []) =>
  cha(['ask', question, '--retrieve-only', '--db', db, '--json', ...extra], env);

interface Hit { rank: number; path: string; start_line: number; end_line: number; symbol: string | null; fts_rank: number | null; vector_rank: number | null }
const hits = (out: string) => (JSON.parse(out) as { results: Hit[] }).results;
const snapshotRow = (db: string) => query<{ status: string; error: string | null; stats: string }>(db, 'SELECT * FROM repos ORDER BY id DESC LIMIT 1')[0]!;
/** A qa_log row as stored: JSON columns are text. */
interface QaRow {
  id: number; repo_id: number; mode: string; question: string; retrieved: string; sent_chunk_ids: string; prompt: string | null;
  redactions: string; raw_responses: string; validation: string; output: string | null; refused: number; refusal_reason: string | null;
  error: string | null; provider: string; gen_model: string | null; embed_model: string; tokens_in: number | null; latency_ms: string;
}
const lastQa = (db: string) => query<QaRow>(db, 'SELECT * FROM qa_log ORDER BY id DESC LIMIT 1')[0]!;
const qaCount = (db: string) => query<{ n: number }>(db, 'SELECT count(*) AS n FROM qa_log')[0]!.n;

let recordDb: string;
let replayDb: string;
let recorded: { index: Awaited<ReturnType<typeof cha>>; ask: Awaited<ReturnType<typeof cha>>; calls: GeminiCall[] };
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
  noNetwork(() => calls.push({} as GeminiCall));
  replayed = { index: await index(replayDb, REPLAY()), ask: await ask(replayDb, REPLAY()), calls: 0 };
  replayed.calls = calls.length;
  vi.unstubAllGlobals();
}, 180_000);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(llm.generateJson).mockClear();
  embedLimits.batch = 50;
  generate = () => NOT_FOUND;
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

  it('D16 (M2 acceptance step 4): each retrieve-only ask wrote one retrieve_only row with no generation fields', () => {
    for (const db of [recordDb, replayDb]) {
      const rows = query<QaRow>(db, 'SELECT * FROM qa_log ORDER BY id LIMIT 1');
      expect(rows[0]).toMatchObject({ mode: 'retrieve_only', question: QUESTION, gen_model: null, output: null, prompt: null,
        refused: 0, error: null, provider: 'gemini', embed_model: 'gemini-embedding-2', raw_responses: '[]' });
      expect((JSON.parse(rows[0]!.retrieved) as object[])[0]).toEqual({ chunkId: expect.any(Number) as unknown, path: OWNER, start: 4, end: 6,
        ftsRank: 1, vecRank: 1, score: 1 / 61 + 1 / 61 });
      expect(Object.keys(JSON.parse(rows[0]!.latency_ms) as object)).toEqual(['retrieve', 'total']);
    }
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
    for (const value of planted()) {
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
    expect(Object.keys(stats.stage_ms as object)).toEqual(['inventory', 'chunk', 'mine', 'analysis', 'embed']);
    expect(stats).toMatchObject({
      files: expect.any(Number) as unknown, files_skipped: expect.objectContaining({ secret_path: 2 }) as unknown,
      files_chunked: expect.any(Number) as unknown, chunks: expect.any(Object) as unknown, commits: 2, authors: 1,
      embedding_calls: Math.ceil(n / 50), embedded: n, embed_redactions: {},
    });
  });

  it('security: SEC-16(c): record and live print the egress notice and the cassette folder; replay sends nothing and prints no notice', () => {
    expect(recorded.index.err).toContain('cha: notice: Redacted chunk text and questions are sent to the Gemini API (declared tier unpaid). '
      + 'The unpaid tier may use inputs to improve Google products, and people may review them. Data terms: https://aistudio.google.com/docs/terms\n');
    // The CLI keeps no memory of acceptance (03 SEC-16c): only the extension records repos.cloud_notice_at.
    expect(query<{ t: number | null }>(recordDb, 'SELECT cloud_notice_at AS t FROM repos')).toEqual([{ t: null }]);
    expect(recorded.index.err).toContain(`cassettes in ${cassettes}`);
    expect(replayed.index.err).not.toContain('notice:');
    expect(replayed.index.err).toContain('CHA_LLM_MODE=replay');
  });
});

describe('index status and resume (FR-08, TC-12) and model changes (FR-07, TC-11)', () => {
  it('a provider failure after the first batch leaves the snapshot failed; ask says not ready with 0 calls; a re-run completes it', async () => {
    const db = join(dir, 'resume.sqlite');
    embedLimits.batch = 10; // the fixture's chunks then need more than 2 batches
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

  it('security: TC-89 (SEC-13): cha index and cha risk on the history fixture print no e-mail address, as JSON or as text', async () => {
    const db = join(dir, 'history.sqlite');
    const argv = ['index', '--repo', HISTORY, '--sha', HISTORY_HEAD, '--visibility', 'public', '--db', db];
    stubEmbedder();
    const json = await cha([...argv, '--json'], LIVE());
    expect(json.code, json.err).toBe(0);
    expect(JSON.parse(json.out)).toMatchObject({ snapshot: { status: 'ready', stats: { commits: 30, authors: 6 },
      warnings: [{ code: 'thin_history' }, { code: 'possible_alias', names: ['Asha Rao', 'Asha Rae'] }] } });
    const text = await cha(argv, LIVE()); // ready: printed as text, unchanged
    expect(text.out).toContain('ready');
    const riskJson = await cha(['risk', '--db', db, '--json'], REPLAY());
    const riskText = await cha(['risk', '--db', db], REPLAY());
    expect([riskJson.code, riskText.code]).toEqual([0, 0]);
    expect(riskText.out).toContain('Avery Lane'); // positive control: names do appear, in contact fields
    for (const output of [json.out, json.err, text.out, text.err, riskJson.out, riskJson.err, riskText.out, riskText.err]) {
      expect(output).not.toContain('@');
      expect(output).not.toContain('fixture.invalid');
    }
  });

  it.each([
    ['history', HISTORY, HISTORY_HEAD, ['--module-root', 'src'], [{ module: 'owner', islands_pct: 75 }, { module: 'vet', islands_pct: 50 }, { module: '(root)' }]],
    ['content', CONTENT, P, [], [{ module: 'src' }, { module: '(root)' }, { module: 'config' }]],
  ])('TC-27 (NFR-04): the %s fixture indexed into two new files gives the same chunks, DOA rows and risk report', async (name, repo, sha, extra, modules) => {
    const dbs = [join(dir, `${name}-a.sqlite`), join(dir, `${name}-b.sqlite`)];
    const reports: string[] = [];
    for (const db of dbs) {
      stubEmbedder();
      const indexed = await cha(['index', '--repo', repo, '--sha', sha, '--visibility', 'public', '--db', db, ...extra], LIVE());
      expect(indexed.code, indexed.err).toBe(0);
      const r = await cha(['risk', '--db', db, '--json'], REPLAY());
      expect(r.code, r.err).toBe(0);
      reports.push(r.out);
    }
    expect(reports[1]).toBe(reports[0]);
    expect(JSON.parse(reports[0]!)).toMatchObject({ modules });
    const [a, b] = dbs.map(determinismTables);
    expect(b).toEqual(a);
    expect([a!.chunks.length, a!.authorship.length]).not.toContain(0); // the diff compares real rows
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
    // D19 (SEC-10): search() returns the query's counts and the row records them; the question is stored as typed (D5).
    expect(lastQa(replayDb)).toMatchObject({ mode: 'retrieve_only', question: 'Who reads ops-lead@corp.invalid mail?', redactions: '{"email":1}' });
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
      expect((await search(db, getSnapshot(db, 1), QUESTION, { ...policy, visibility: 'public' })).hits).not.toEqual([]); // positive control
      expect(calls).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});

describe('cha ask input checks (FR-32, SEC-06)', () => {
  it.each([
    ['TC-107(a): --condition fts_only (only cha eval takes it)', ['ask', QUESTION, '--db', 'x.sqlite', '--condition', 'fts_only'], 'bad_argument'],
    ['TC-107(a): --condition validator_off', ['ask', QUESTION, '--db', 'x.sqlite', '--condition', 'validator_off'], 'bad_argument'],
    ['a --repo that is not a directory (D18)', ['ask', QUESTION, '--db', 'x.sqlite', '--repo', 'x.sqlite'], 'bad_argument'],
    ['an empty question without --retrieve-only', ['ask', ' ', '--db', 'x.sqlite'], 'bad_argument'],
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

  it('TC-119 (C): a key in the repository\'s .vscode/settings.json is ignored; only GEMINI_API_KEY counts (SEC-17)', async () => {
    const copy = join(dir, 'settings-repo');
    cpSync(CONTENT, copy, { recursive: true });
    mkdirSync(join(copy, '.vscode'), { recursive: true });
    writeFileSync(join(copy, '.vscode', 'settings.json'), JSON.stringify({ 'cha.geminiApiKey': fakeKey(), 'cha.apiKey': fakeKey() }));
    stubEmbedder();
    calls = [];
    const cwd = process.cwd();
    process.chdir(copy);
    try {
      const r = await cha(['index', '--repo', copy, '--sha', P, '--visibility', 'public', '--db', join(dir, 'settings.sqlite'), '--json'],
        { ...ENV(), CHA_LLM_MODE: 'record' });
      expect(r.code).toBe(2);
      expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'policy', code: 'no_api_key' } });
    } finally { process.chdir(cwd); }
    expect(calls).toHaveLength(0);
  });
});

/** TC-68 (ask): the documented shape of `cha ask --json` (AskResult, answer.ts), kept here for Ajv (04 section 5.3). */
const ASK_OUTPUT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['qa_id', 'snapshot', 'refused', 'claims', 'unsupported', 'refusal', 'notice'],
  properties: {
    qa_id: { type: 'integer', minimum: 1 },
    snapshot: { type: 'object', additionalProperties: false, required: ['id', 'sha'], properties: { id: { type: 'integer' }, sha: { type: 'string', pattern: '^[0-9a-f]{40}$' } } },
    refused: { type: 'boolean' },
    claims: {
      type: 'array', maxItems: 8,
      items: {
        type: 'object', additionalProperties: false, required: ['text', 'citations'],
        properties: {
          text: { type: 'string', minLength: 1, maxLength: 500 },
          citations: {
            type: 'array', minItems: 1, maxItems: 3,
            items: {
              type: 'object', additionalProperties: false, required: ['path', 'start_line', 'end_line', 'verdict', 'excerpt'],
              properties: {
                path: { type: 'string' }, start_line: { type: 'integer', minimum: 1 }, end_line: { type: 'integer', minimum: 1 },
                verdict: { type: 'string', const: 'ok' }, excerpt: { type: 'array', minItems: 1, maxItems: 60, items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
    unsupported: {
      type: 'array', maxItems: 8,
      items: { type: 'object', additionalProperties: false, required: ['text', 'reasons'], properties: { text: { type: 'string', maxLength: 500 }, reasons: { type: 'array', minItems: 1, items: { type: 'string' } } } },
    },
    refusal: {
      anyOf: [{ type: 'null' }, {
        type: 'object', additionalProperties: false, required: ['reason', 'message', 'leads'],
        properties: {
          reason: { type: 'string', enum: ['no_context', 'model_output_invalid', 'model_not_found', 'no_valid_claims'] },
          message: { type: 'string' }, leads: { type: 'array', maxItems: 5, items: { type: 'string' } },
        },
      }],
    },
    notice: { type: 'string', const: NOTICE },
  },
};

describe('cha ask: verified answers, refusals and the qa_log row (CHA-26/27; FR-24 to FR-26, SEC-05, SEC-10, NFR-10)', () => {
  const askOutput = new Ajv().compile(ASK_OUTPUT_SCHEMA);
  const BILLING = 'How is the monthly billing invoice charged?'; // unanswerable: no fixture file is about billing
  const TABS = 'src/main/java/org/fixture/text/Tabs.java';

  it('TC-47: --json gives 2 verified claims with the redacted lines at P, 1 unsupported claim, the SHA and the notice; replay is identical', async () => {
    const answers = join(dir, 'answer-cassettes'); // its own folder: the SEC-03 test above counts the index cassettes
    generate = (prompt) => {
      const [a, b] = quotable(prompt);
      return { not_found: false, unanswered_aspects: [], claims: [claimOn(a!, 'First.'), claimOn(b!, 'Second.'), claimOn(a!, 'Third.', 'a quote that is not in the file')] };
    };
    stubEmbedder();
    calls = [];
    const rec = await cha(['ask', QUESTION, '--db', recordDb, '--json'], { ...ENV(), CHA_LLM_MODE: 'record', GEMINI_API_KEY: KEY, CHA_CASSETTE_DIR: answers });
    const sent = calls;
    vi.unstubAllGlobals();
    calls = [];
    noNetwork(() => calls.push({} as GeminiCall));
    const rep = await cha(['ask', QUESTION, '--db', replayDb, '--json'], { ...REPLAY(), CHA_CASSETTE_DIR: answers });
    expect([rec.code, rep.code], rec.err + rep.err).toEqual([0, 0]);
    expect(calls).toHaveLength(0);

    const r = JSON.parse(rep.out) as AskResult;
    expect(askOutput(r), JSON.stringify(askOutput.errors)).toBe(true);
    expect(rep.out.split('\n')).toEqual([expect.stringMatching(/^\{.*\}$/), '']); // one JSON line
    expect(r).toMatchObject({ snapshot: { id: 1, sha: P }, refused: false, refusal: null, notice: NOTICE });
    expect(r.claims.map((c) => c.text)).toEqual(['First.', 'Second.']);
    expect(r.unsupported).toEqual([{ text: 'Third.', reasons: ['quote_not_in_span'] }]);
    // Each excerpt is the cited line as read at P (the redacted file line the model was shown), not the model's trimmed quote.
    const shown = quotable(sent.find(isGenerate)!.texts[0]!);
    expect(r.claims.map((c) => c.citations)).toEqual(shown.slice(0, 2).map((l) => [{ path: l.path, start_line: l.n, end_line: l.n, verdict: 'ok', excerpt: [l.text] }]));
    const committed = splitLines(execFileSync('git', ['-C', CONTENT, 'show', `${P}:${OWNER}`], { encoding: 'utf8' }));
    expect(r.claims[0]!.citations[0]).toMatchObject({ path: OWNER, start_line: 4, excerpt: [committed[3]] }); // findOwnerById ranks first
    const { qa_id: recordedId, ...recorded } = JSON.parse(rec.out) as AskResult;
    const { qa_id: replayedId, ...replayed } = r;
    expect(replayed).toEqual(recorded);
    expect([recordedId, replayedId]).toEqual([lastQa(recordDb).id, lastQa(replayDb).id]);

    // SEC-10 (TC-86, ask part): every request matches the qa_log row; the fake key is only ever in the request header.
    const row = lastQa(recordDb);
    expect(sent.filter(isGenerate).map((c) => c.texts[0])).toEqual([row.prompt]);
    expect(sent.filter((c) => !isGenerate(c)).flatMap((c) => c.texts)).toEqual([`task: code retrieval | query: ${QUESTION}`]);
    expect(sent.filter(isGenerate).map((c) => c.url)).toEqual(['https://generativelanguage.googleapis.com/v1/models/fixture-gen-model:generateContent']);
    expect(row).toMatchObject({ provider: 'gemini', gen_model: 'fixture-gen-model', redactions: '{}', tokens_in: 11 });
    for (const c of sent) {
      expect(c.key).toBe(KEY);
      expect(c.url + c.body).not.toContain(KEY);
      expect(c.body).not.toMatch(/"tools"|functionDeclarations/); // TC-81: no tools
    }
    const stored = readdirSync(dir).filter((f) => f.startsWith('record.sqlite')).map((f) => readFileSync(join(dir, f)).toString('latin1'));
    const cassetteText = readdirSync(answers).map((f) => fileText(join(answers, f), 'utf8'));
    expect(cassetteText).toHaveLength(2); // the query embedding and the generation
    for (const text of [...stored, ...cassetteText]) {
      expect(text).not.toContain(KEY);
      expect(text).not.toMatch(/x-goog-api-key/i);
    }
  });

  it('TC-48: an unanswerable question is refused naming the SHA, with at most 5 unverified leads and no path:line', async () => {
    stubEmbedder();
    const before = qaCount(replayDb);
    const r = await cha(['ask', BILLING, '--db', replayDb], LIVE());
    expect(r.code, r.err).toBe(0);
    expect(r.out.startsWith(`Not found in the codebase at commit ${P}.\n\nunverified leads (retrieved files, not checked):\n`)).toBe(true);
    expect(r.out).not.toMatch(/[\w./-]+:\d+/);
    const leads = r.out.split('\n').filter((l) => l.startsWith('- '));
    expect(leads.length).toBeGreaterThan(0);
    expect(leads.length).toBeLessThanOrEqual(5);
    expect(r.out).not.toContain('all of it'); // unanswered_aspects are logged, not shown (D15)
    expect(qaCount(replayDb)).toBe(before + 1);
    expect(lastQa(replayDb)).toMatchObject({ question: BILLING, refused: 1, refusal_reason: 'model_not_found', error: null });

    const json = await cha(['ask', BILLING, '--db', replayDb, '--json'], LIVE());
    const parsed = JSON.parse(json.out) as AskResult;
    expect(askOutput(parsed), JSON.stringify(askOutput.errors)).toBe(true);
    expect(parsed).toMatchObject({ refused: true, claims: [], unsupported: [], refusal: { reason: 'model_not_found', message: `Not found in the codebase at commit ${P}.` } });
  });

  it('TC-50: a snapshot whose files are all skipped (0 chunks) is refused no_context with 0 requests and no leads', async () => {
    const db = join(dir, 'assets-only.sqlite');
    stubEmbedder();
    calls = [];
    const indexed = await index(db, LIVE(), ['--index-prefix', 'assets']); // only logo.png: binary
    expect(indexed.code, indexed.err).toBe(0);
    expect(query(db, 'SELECT count(*) AS n FROM chunks')).toEqual([{ n: 0 }]);
    const r = await cha(['ask', QUESTION, '--db', db], LIVE());
    expect(r.code, r.err).toBe(0);
    expect(r.out).toBe(`Not found in the codebase at commit ${P}.\n`);
    expect(vi.mocked(llm.generateJson)).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
    expect(lastQa(db)).toMatchObject({ refused: 1, refusal_reason: 'no_context', prompt: null, retrieved: '[]' });
  });

  it('TC-51: 3 asks (2 answers, 1 refusal) write 3 rows with every field filled where it applies', async () => {
    const db = join(dir, 'three-asks.sqlite');
    stubEmbedder();
    expect((await index(db, LIVE())).code).toBe(0);
    generate = (prompt) => (prompt.includes('billing') ? NOT_FOUND : { not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'An answer.')] });
    const questions = [QUESTION, 'How are owners counted?', BILLING];
    for (const q of questions) expect((await cha(['ask', q, '--db', db], LIVE())).code).toBe(0);
    const rows = query<QaRow>(db, 'SELECT * FROM qa_log ORDER BY id');
    expect(rows.map((r) => [r.question, r.refused, r.refusal_reason])).toEqual([[QUESTION, 0, null], [questions[1], 0, null], [BILLING, 1, 'model_not_found']]);
    for (const r of rows) {
      expect(r).toMatchObject({ repo_id: 1, mode: 'cha', provider: 'gemini', gen_model: 'fixture-gen-model', embed_model: 'gemini-embedding-2', error: null, tokens_in: 11 });
      expect(Object.keys((JSON.parse(r.retrieved) as object[])[0]!)).toEqual(['chunkId', 'path', 'start', 'end', 'ftsRank', 'vecRank', 'score']);
      expect((JSON.parse(r.sent_chunk_ids) as number[]).length).toBeGreaterThan(0);
      expect(r.prompt).toContain(`<<<QUESTION-`);
      expect(JSON.parse(r.raw_responses)).toEqual([expect.objectContaining({ tokensIn: 11, tokensOut: 5, attempts: 1 })]);
      expect(JSON.parse(r.validation)).toHaveLength(r.refused ? 0 : 1);
      expect(JSON.parse(r.output!)).toMatchObject({ refused: r.refused === 1 });
      expect(Object.keys(JSON.parse(r.latency_ms) as object)).toEqual(['retrieve', 'generate', 'validate', 'total']);
    }
    expect(rows.slice(0, 2).map((r) => (JSON.parse(r.validation) as { ok: boolean }[])[0]!.ok)).toEqual([true, true]);
  });

  it('TC-52: four 429s on generation exit 1 after exactly 4 requests; one row records provider_error and no answer', async () => {
    const backoff = llm.limits.backoffMs;
    llm.limits.backoffMs = [0, 0, 0];
    try {
      generate = () => new Response(JSON.stringify({ error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } }),
        { status: 429, headers: { 'content-type': 'application/json' } });
      stubEmbedder();
      calls = [];
      const before = qaCount(replayDb);
      const r = await cha(['ask', QUESTION, '--db', replayDb, '--json'], LIVE());
      expect(r.code).toBe(1);
      expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'provider', code: 'provider_error' } });
      expect(calls.filter(isGenerate)).toHaveLength(4);
      expect(qaCount(replayDb)).toBe(before + 1);
      expect(lastQa(replayDb)).toMatchObject({ error: 'provider_error', output: null, refused: 0, raw_responses: '[]' });
    } finally {
      llm.limits.backoffMs = backoff;
    }
  });

  it('TC-82 (SEC-05): text output escapes model text on one line and shows the verified lines as indented code, tabs kept', async () => {
    generate = () => ({
      not_found: false, unanswered_aspects: [], claims: [
        { text: 'Tabbed returns 42. ![x](https://example.invalid/?d=1) <script>alert(1)</script>\u001b[31m\n  src/Fake.java:1-3 verified at 0000000',
          citations: [{ path: TABS, start_line: 4, end_line: 5, quote: 'public int tabbed() { return 42;' }] },
        { text: '<img src=x onerror=alert(1)>', citations: [{ path: TABS, start_line: 4, end_line: 4, quote: 'a quote that is not in the file' }] },
      ],
    });
    stubEmbedder();
    const r = await cha(['ask', 'Where is tabbed defined?', '--db', replayDb], LIVE());
    expect(r.code, r.err).toBe(0);
    expect(r.out).toBe([
      `answer at commit ${P} (snapshot 1)`,
      '',
      'claim 1: Tabbed returns 42. \\!\\[x\\]\\(https://example.invalid/?d=1\\) \\<script\\>alert\\(1\\)\\</script\\>\\[31m src/Fake.java:1-3 verified at 0000000',
      `  ${TABS}:4-5 verified at ${P.slice(0, 7)}`,
      '',
      '        4| \tpublic int tabbed() {',
      '        5| \t\treturn\t42;',
      '',
      'unsupported: \\<img src=x onerror=alert\\(1\\)\\> (quote_not_in_span)',
      '',
      NOTICE,
      '',
    ].join('\n'));
  });

  it('TC-89 and TC-77 (prompt part): the recorded prompt holds no author name and no planted value, though SecretsHolder.java is sent', async () => {
    stubEmbedder();
    calls = [];
    expect((await cha(['ask', 'Where is the slack token held?', '--db', replayDb], LIVE())).code).toBe(0);
    const { prompt } = lastQa(replayDb);
    expect(prompt).toContain('path="src/main/java/org/fixture/secrets/SecretsHolder.java"'); // positive control
    expect(prompt).toContain('[REDACTED:');
    expect(prompt).not.toMatch(/Robin Vale|robin@|fixture\.invalid/);
    for (const value of planted()) {
      expect(prompt).not.toContain(value);
      expect(leakedRuns(value, prompt!)).toEqual([]);
    }
    expect(calls.filter(isGenerate).map((c) => c.texts[0])).toEqual([prompt]);
  });

  it('D18: --repo naming a clone without the snapshot commit is sha_not_found before any request, notice or row; a subfolder of the clone works', async () => {
    stubEmbedder();
    calls = [];
    const before = qaCount(replayDb);
    const r = await cha(['ask', QUESTION, '--db', replayDb, '--repo', HISTORY, '--json'], LIVE());
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'invalid', code: 'sha_not_found' } });
    expect(r.err).not.toContain('notice:');
    expect(calls).toHaveLength(0);
    expect(qaCount(replayDb)).toBe(before);
    const ok = await cha(['ask', QUESTION, '--db', replayDb, '--repo', join(CONTENT, 'src')], LIVE());
    expect(ok.code, ok.err).toBe(0);
  });
});
