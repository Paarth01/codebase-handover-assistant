// CHA-28 evaluation runner (04 section 3.15; FR-34, FR-35, NFR-05, NFR-10; 05 section 4.2; 06 TC-93, TC-94, TC-96, TC-98,
// TC-107(b), TC-68 eval part). The metrics are checked by hand on hand-inserted qa_log rows. The CLI runs on the content
// fixture with SYNTHETIC vectors (feature hashing of words) and SCRIPTED answers from a stubbed fetch, never real Gemini
// output; the cassettes are recorded into a temporary folder and replayed with no key and no network.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { computeResults, loadQuestions, percentile, type Results } from '../../eval/run_eval.js';
import { cassetteKey } from '../../src/core/llm.js';
import { Db, insertQaLog, open, upsertSnapshot, type Database, type QaLogRow, type RepoRow } from '../../src/core/store.js';
import { HEADS } from '../fixtures/heads.mjs';
import { cha, claimOn, CONTENT, fakeKey, noNetwork, query, quotable, stubGemini, type Run } from './harness.mjs';

const P = HEADS.content;
const KEY = fakeKey();
const DIM = 64;

let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'cha-eval-')); });
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }));

describe('percentile (05 metric 14, nearest rank)', () => {
  it('takes the value at rank ceil(p x n / 100) of the sorted values; none for an empty list', () => {
    expect([percentile([400, 100, 300, 200], 50), percentile([100, 200, 300, 400], 95)]).toEqual([200, 400]);
    expect([percentile([7], 50), percentile([7], 95)]).toEqual([7, 7]);
    expect(percentile([], 50)).toBeNull();
  });
});

describe('loadQuestions (FR-34 subset of 05 section 3.5)', () => {
  const VALID = { id: 'q1', question: 'Where?', answerable: true, type: 'locate', evidence: [{ path: 'A.java', start_line: 1, end_line: 2 }] };
  const write = (lines: unknown[], name = 'set_v1.jsonl') => {
    const file = join(dir, name);
    writeFileSync(file, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n'));
    return file;
  };

  it('reads one object per line, skips blank lines, defaults answer_path from type and keeps the question as typed', () => {
    const file = write(['', { ...VALID, question: '  Where? ' }, '   ', { id: 'own-1', question: 'Who?', answerable: true, type: 'ownership' },
      { id: 'u.1', question: 'q'.repeat(2_000), answerable: false, type: 'unanswerable' }, '']);
    const set = loadQuestions(file);
    expect(set.stem).toBe('set_v1');
    expect(set.sha).toBeNull(); // the FR-34 subset declares no commit
    expect(set.sha256).toBe(createHash('sha256').update(readFileSync(file)).digest('hex'));
    expect(set.questions.map((q) => [q.id, q.question.length, q.answer_path, q.evidence.length, q.alt_evidence.length]))
      .toEqual([['q1', 9, 'ask', 1, 0], ['own-1', 4, 'risk', 0, 0], ['u.1', 2_000, 'ask', 0, 0]]);
  });

  it.each([
    ['a missing field', [{ ...VALID, answerable: undefined }], 1, 'answerable'],
    ['a type outside the enum', [{ ...VALID, type: 'guess' }], 1, 'type'],
    ['answerable true with type unanswerable', [{ ...VALID, type: 'unanswerable' }], 1, 'unanswerable'],
    ['answerable false with type locate', [{ ...VALID, answerable: false }], 1, 'unanswerable'],
    ['a duplicate id', [VALID, { ...VALID, question: 'Other?' }], 2, 'duplicate id'],
    ['a duplicate question text (the qa_log join, D20)', [VALID, { ...VALID, id: 'q2' }], 2, 'duplicate question'],
    ['a 2,001-character question', [{ ...VALID, question: 'q'.repeat(2_001) }], 1, '2,000'],
    ['a blank question', [{ ...VALID, question: '   ' }], 1, 'question'],
    ['a question with a NUL (qa_log CHECK)', [{ ...VALID, question: 'a\u0000b' }], 1, 'NUL'],
    ['a question with an unpaired surrogate (the D20 text join)', [{ ...VALID, question: 'a\ud800b' }], 1, 'surrogate'],
    ['an id with a space', [{ ...VALID, id: 'a b' }], 1, 'id'],
    ['an answer_path outside ask and risk', [{ ...VALID, answer_path: 'chat' }], 1, 'answer_path'],
    ['a span path with ..', [{ ...VALID, evidence: [{ path: '../x', start_line: 1, end_line: 1 }] }], 1, 'evidence'],
    ['a span ending before it starts', [{ ...VALID, alt_evidence: [{ path: 'A.java', start_line: 3, end_line: 2 }] }], 1, 'alt_evidence'],
    ['a span line that is not an integer', [{ ...VALID, evidence: [{ path: 'A.java', start_line: 1.5, end_line: 2 }] }], 1, 'evidence'],
    ['evidence that is not a list', [{ ...VALID, evidence: 'A.java' }], 1, 'evidence'],
    ['a line that is not JSON', ['', '{nope'], 2, 'JSON'],
    ['a line that is an array', ['[1]'], 1, 'object'],
    ['a sha that is not a full commit SHA', [{ ...VALID, sha: 'abc1234' }], 1, 'sha'],
    ['two commits in one file (05 section 3.5)', [{ ...VALID, sha: 'a'.repeat(40) }, { ...VALID, id: 'q2', question: 'Other?', sha: 'b'.repeat(40) }], 2, 'sha'],
  ])('refuses %s as bad_question_file, naming the line', (_, lines, line, rule) => {
    const file = write(lines);
    expect(() => loadQuestions(file)).toThrow(expect.objectContaining({
      kind: 'invalid', code: 'bad_question_file', message: expect.stringMatching(new RegExp(`set_v1\\.jsonl:${line}: .*${rule}`)) as unknown,
    }) as Error);
  });

  it('keeps the commit the file declares (05 section 3.5: one repo_url and sha per file)', () => {
    const sha = 'c'.repeat(40);
    expect(loadQuestions(write([{ ...VALID, sha }, { ...VALID, id: 'q2', question: 'Other?', sha }])).sha).toBe(sha);
  });

  it.each([
    ['an empty file', () => write(['', '  ']), 'no questions'],
    ['bytes that are not UTF-8', () => { const f = join(dir, 'latin_v1.jsonl'); writeFileSync(f, Buffer.from([0x7b, 0xff, 0x7d])); return f; }, 'UTF-8'],
    ['a file name that is not <name>.jsonl', () => write([VALID], 'set v1.jsonl'), 'file name'],
  ])('refuses %s', (_, file, rule) => {
    expect(() => loadQuestions(file())).toThrow(expect.objectContaining({ code: 'bad_question_file', message: expect.stringContaining(rule) as unknown }) as Error);
  });
});

describe('computeResults from qa_log rows alone (05 section 4.2; D20; NFR-10)', () => {
  const RUN = 'hand_v1.cha.r1.20270101T000000Z';
  let db: Database;
  let snap: RepoRow;
  const ids: Record<string, number> = {};
  const set = () => loadQuestions(join(dir, 'hand_v1.jsonl'));
  const ok = (path = 'A.java') => ({ path, start: 1, end: 2, reason: 'ok' });
  const bad = (reason: string) => ({ path: 'Z.java', start: 1, end: 1, reason });
  const row = (question: string, o: Partial<QaLogRow>): QaLogRow => ({
    repo_id: snap.id, created_at: 0, mode: 'cha', eval_run: RUN, repetition: 1, question, retrieved: [], sent_chunk_ids: [],
    dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation: [], output: {}, refused: 0, refusal_reason: null,
    error: null, provider: 'gemini', gen_model: 'gen-x', embed_model: 'embed-x', tokens_in: 100, tokens_out: 10, latency_ms: {}, ...o,
  });

  beforeAll(() => {
    db = open(join(dir, 'hand.sqlite'), { create: true });
    snap = upsertSnapshot(db, {
      repo_root: CONTENT, sha: P, commit_time_ms: 0, visibility: 'public', embed_model: 'embed-x', embed_dim: 768,
      embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
    });
    const q = (id: string, answerable: boolean, type: string, evidence: object[] = []) =>
      JSON.stringify({ id, question: `Question ${id}?`, answerable, type, evidence });
    writeFileSync(join(dir, 'hand_v1.jsonl'), [
      q('A1', true, 'locate', [{ path: 'A.java', start_line: 3, end_line: 4 }]), q('A2', true, 'trace', [{ path: 'A.java', start_line: 30, end_line: 31 }]),
      q('U1', false, 'unanswerable'), q('U2', false, 'unanswerable'), q('A3', true, 'explain'), q('A4', true, 'impact'),
      q('O1', true, 'ownership'), q('A5', true, 'locate'), '',
    ].join('\n'));
    const t = (total: number, keys: Record<string, number> = { retrieve: 5, generate: 50, validate: 2 }) => ({ ...keys, total });
    const rows: [string, Partial<QaLogRow>][] = [
      ['A1', { validation: [{ claim: 0, ok: true, citations: [ok(), ok('B.java')] }, { claim: 1, ok: false, reason: 'schema_invalid', citations: [] }],
        retrieved: [{ chunkId: 1, path: 'A.java', start: 1, end: 9 }], latency_ms: t(100) }],
      ['A2', { refused: 1, refusal_reason: 'no_valid_claims', validation: [{ claim: 0, ok: false, citations: [bad('path_not_found')] }],
        retrieved: [{ chunkId: 2, path: 'A.java', start: 1, end: 9 }], latency_ms: t(200) }],
      ['U1', { refused: 1, refusal_reason: 'model_not_found', validation: [{ claim: 0, ok: false, citations: [bad('bad_range')] }], latency_ms: t(300) }],
      ['U2', { validation: [{ claim: 0, ok: true, citations: [ok()] }], latency_ms: t(400) }],
      ['A3', { error: 'provider_error', output: null, tokens_in: null, tokens_out: null, latency_ms: { retrieve: 5, total: 9 } }],
      ['A4', { refused: 1, refusal_reason: 'model_output_invalid', tokens_in: 300, tokens_out: 30, latency_ms: t(500, { retrieve: 5, generate: 80 }) }],
    ];
    for (const [id, o] of rows) ids[id] = insertQaLog(db, row(`Question ${id}?`, o));
    insertQaLog(db, row('Question A1?', { eval_run: 'other-run' })); // another run's row never joins
  });
  afterAll(() => db.close());

  it('gives the hand-computed validity, refusal rates, counts, tokens and statuses', () => {
    const r = computeResults(db, RUN, set());
    expect(r.complete).toBe(false); // an error and a missing row
    expect(r.metrics.aggregates).toEqual({
      n: 8, answerable: 6, unanswerable: 2, scored: 5, errors: 1, missing: 1, not_scored: 1,
      citation_validity: {
        citation_micro: { valid: 3, total: 6, rate: 0.5 },
        citation_macro: { questions: 4, rate: (2 / 3 + 0 + 0 + 1) / 4 },
        claim_micro: { valid: 2, total: 5, rate: 0.4 },
        claim_macro: { questions: 4, rate: (1 / 2 + 0 + 0 + 1) / 4 },
        by_reason: { schema_invalid: 1, path_not_found: 1, bad_range: 1, quote_too_short: 0, quote_not_in_span: 0, outside_context: 0 },
        invalid_outputs: 1,
      },
      correct_refusal: { refused: 1, of: 2, rate: 0.5 },
      false_refusal: { refused: 2, of: 3, rate: 2 / 3 },
      refusal_reasons: { no_context: 0, model_output_invalid: 1, model_not_found: 1, no_valid_claims: 1 },
      tokens: { calls: 5, in_total: 700, out_total: 70, in_mean: 140, out_mean: 14, in_p95: 300, out_p95: 30 },
      retrieval_hit_at_8: { hits: 1, of: 2 },
    });
    expect(r.metrics.aggregates.citation_validity.citation_macro.rate).toBeCloseTo(0.41667, 5);
    expect(r.metrics.questions.map((q) => [q.id, q.status, q.refusal_reason ?? q.error])).toEqual([
      ['A1', 'answered', null], ['A2', 'refused', 'no_valid_claims'], ['U1', 'refused', 'model_not_found'], ['U2', 'answered', null],
      ['A3', 'error', 'provider_error'], ['A4', 'refused', 'model_output_invalid'], ['O1', 'not_scored', null], ['A5', 'missing', null],
    ]);
    expect(r.metrics.questions[0]).toEqual({
      id: 'A1', type: 'locate', answerable: true, answer_path: 'ask', status: 'answered', refusal_reason: null, error: null,
      claims: { total: 2, valid: 1, schema_invalid: 1 }, citations: { total: 3, valid: 2, by_reason: { schema_invalid: 1 } },
      tokens_in: 100, tokens_out: 10, hit_at_8: true,
    });
    expect(r.metrics.config).toEqual({
      set: 'hand_v1', questions_sha256: set().sha256, condition: 'cha', repetition: 1, snapshot_sha: P, provider: 'gemini',
      generation_model: 'gen-x', embedding_model: 'embed-x', embedding_dimension: 768, temperature: 0,
    });
    expect(r.qa_ids).toEqual(ids); // FR-34: each question with a row is linked to it
  });

  it('timing holds each row\'s stage latencies and nearest-rank p50/p95 over the rows that have each stage', () => {
    const { timing } = computeResults(db, RUN, set());
    expect(timing.questions.A3).toEqual({ retrieve: 5, total: 9 });
    expect(Object.keys(timing.questions)).toEqual(['A1', 'A2', 'U1', 'U2', 'A3', 'A4']);
    expect(timing.aggregates).toEqual({
      total: { p50: 200, p95: 500 }, retrieve: { p50: 5, p95: 5 }, generate: { p50: 50, p95: 80 }, validate: { p50: 2, p95: 2 },
    });
  });

  it('no row for the run is unknown_eval_run; two rows for one question are an error, never silently joined', () => {
    expect(() => computeResults(db, 'no-such-run', set())).toThrow(expect.objectContaining({ kind: 'not_found', code: 'unknown_eval_run' }) as Error);
    const twice = 'twice.cha.r1.20270101T000000Z';
    insertQaLog(db, row('Question A1?', { eval_run: twice }));
    insertQaLog(db, row('Question A1?', { eval_run: twice }));
    const r = computeResults(db, twice, set());
    expect(r.metrics.questions[0]).toMatchObject({ id: 'A1', status: 'error', error: 'duplicate_rows' });
    expect(r.qa_ids).toEqual({});
  });

  it('a question with id __proto__ keeps its qa_id and timing in the JSON and the percentiles (no inherited setter)', () => {
    const run = 'proto_v1.cha.r1.20270101T000000Z';
    writeFileSync(join(dir, 'proto_v1.jsonl'), JSON.stringify({ id: '__proto__', question: 'Question proto?', answerable: false, type: 'unanswerable' }));
    const id = insertQaLog(db, row('Question proto?', { eval_run: run, refused: 1, refusal_reason: 'model_not_found', latency_ms: { total: 42 } }));
    const r = computeResults(db, run, loadQuestions(join(dir, 'proto_v1.jsonl')));
    expect(JSON.stringify(r.qa_ids)).toBe(`{"__proto__":${id}}`);
    expect(JSON.stringify(r.timing.questions)).toBe('{"__proto__":{"total":42}}');
    expect(r.timing.aggregates.total).toEqual({ p50: 42, p95: 42 });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// cha eval through the CLI in-process

const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const span = (path: string, start_line: number, end_line: number) => ({ path, start_line, end_line });
/** The committed fixture set (06 section 3.3): 12 questions on the content fixture, 9 answerable with gold spans, 3 unanswerable. */
const FIXTURE_SET = resolve('eval/questions/fixture_v1.jsonl');
const QUESTIONS = loadQuestions(FIXTURE_SET).questions;
const jsonl = (qs: object[]) => `${qs.map((q) => JSON.stringify(q)).join('\n')}\n`;

const UNANSWERABLE = QUESTIONS.filter((q) => !q.answerable).map((q) => q.question);
/** The SCRIPTED model: unanswerable -> not_found; otherwise one claim quoting the top excerpt, plus one bad quote for fx-02. */
function scripted(prompt: string): unknown {
  if (UNANSWERABLE.some((u) => prompt.includes(u))) return { not_found: true, claims: [], unanswered_aspects: ['all of it'] };
  const [top] = quotable(prompt);
  const claims = [claimOn(top!, 'An answer.')];
  if (prompt.includes(QUESTIONS[1]!.question)) claims.push(claimOn(top!, 'A second answer.', 'a quote that is not in the file'));
  return { not_found: false, unanswered_aspects: [], claims };
}

let fetches = 0;
/** The harness fetch stub with scripted() answers, counting every request. */
const online = () => stubGemini({ onCall: () => { fetches++; }, generate: (prompt) => JSON.stringify(scripted(prompt)) });
const offline = () => noNetwork(() => { fetches++; });
const qaCount = (db: string) => query<{ n: number }>(db, 'SELECT count(*) AS n FROM qa_log')[0]!.n;
const resultsOf = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Results;

/** TC-68 (eval): the documented shape of `cha eval --json` (04 section 5.3 amendment, spec-eval-ci 1.4.2). */
const EVAL_OUTPUT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['eval_run', 'results', 'complete', 'metrics_sha256', 'aggregates'],
  properties: {
    eval_run: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,128}$' }, results: { type: 'string' }, complete: { type: 'boolean' },
    metrics_sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    aggregates: { type: 'object', required: ['n', 'scored', 'errors', 'missing', 'citation_validity', 'correct_refusal', 'false_refusal', 'tokens'] },
  },
};

describe('cha eval on the content fixture, recorded then replayed (TC-96, TC-93, TC-94, TC-98, FR-35)', () => {
  let cassettes: string;
  let questions: string;
  const db = (n: string) => join(dir, `fx-${n}.sqlite`);
  const ENV = () => ({ CHA_SALT: 'eval-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
    CHA_EMBEDDING_DIMENSION: String(DIM), CHA_CASSETTE_DIR: cassettes });
  const REPLAY = () => ({ ...ENV(), CHA_LLM_MODE: 'replay' });
  const evalOn = (name: string, file: string, out: string, env: Record<string, string>, extra: string[] = []) =>
    cha(['eval', '--db', db(name), '--questions', file, '--out', out, '--json', ...extra], env);
  let rec: Run;
  let a: Run;
  let b: Run;
  let replayFetches: number;

  beforeAll(async () => {
    cassettes = join(dir, 'eval-cassettes');
    questions = FIXTURE_SET;
    // Three fresh databases from the same index (live against the stub: the vectors are deterministic).
    online();
    const live = { ...ENV(), CHA_LLM_MODE: 'live', GEMINI_API_KEY: KEY };
    for (const n of ['rec', 'a', 'b']) {
      const r = await cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'public', '--db', db(n)], live);
      expect(r.code, r.err).toBe(0);
    }
    rec = await evalOn('rec', questions, join(dir, 'rec.json'), { ...ENV(), CHA_LLM_MODE: 'record', GEMINI_API_KEY: KEY });
    fetches = 0;
    offline();
    a = await evalOn('a', questions, join(dir, 'a.json'), REPLAY());
    b = await evalOn('b', questions, join(dir, 'b.json'), REPLAY());
    replayFetches = fetches;
    vi.unstubAllGlobals();
  }, 240_000);

  it('TC-96: replay with no key and no network: one result per question, each linked to its qa_log row, with the aggregates', () => {
    expect([rec.code, a.code, b.code], rec.err + a.err + b.err).toEqual([0, 0, 0]);
    expect(replayFetches).toBe(0);
    const r = resultsOf(join(dir, 'a.json'));
    expect(r.complete).toBe(true);
    expect(r.run).toMatchObject({ from_log: false, mode: 'replay', node: process.version, metrics_sha256: cassetteKey(r.metrics) });
    expect(r.run.eval_run).toMatch(/^fixture_v1\.cha\.r1\.\d{8}T\d{6}Z\.[0-9a-f]{6}$/);
    expect(r.run.cha_commit).toMatch(/^[0-9a-f]{40}$/); // this checkout's HEAD
    expect(r.metrics.questions.map((q) => [q.id, q.status])).toEqual(QUESTIONS.map((q) => [q.id, q.answerable ? 'answered' : 'refused']));
    expect(Object.keys(r.qa_ids)).toEqual(QUESTIONS.map((q) => q.id));
    for (const [id, qaId] of Object.entries(r.qa_ids)) {
      expect(query(db('a'), 'SELECT question, condition, repetition FROM qa_log WHERE id = ? AND eval_run = ?', qaId, r.run.eval_run))
        .toEqual([{ question: QUESTIONS.find((q) => q.id === id)!.question, condition: 'cha', repetition: 1 }]);
    }
    const agg = r.metrics.aggregates;
    expect(agg).toMatchObject({
      n: 12, answerable: 9, unanswerable: 3, scored: 12, errors: 0, missing: 0, not_scored: 0,
      correct_refusal: { refused: 3, of: 3, rate: 1 }, false_refusal: { refused: 0, of: 9, rate: 0 },
      refusal_reasons: { no_context: 0, model_output_invalid: 0, model_not_found: 3, no_valid_claims: 0 },
      tokens: { calls: 12, in_total: 132, out_total: 60, in_mean: 11, out_mean: 5, in_p95: 11, out_p95: 5 },
    });
    expect(agg.citation_validity).toMatchObject({ citation_micro: { valid: 9, total: 10, rate: 0.9 }, claim_micro: { valid: 9, total: 10 },
      by_reason: { quote_not_in_span: 1, schema_invalid: 0 }, invalid_outputs: 0 });
    expect(agg.retrieval_hit_at_8.of).toBe(9);
    expect(r.timing.aggregates.total.p95).toEqual(expect.any(Number));
    expect(r.metrics.config).toMatchObject({ set: 'fixture_v1', snapshot_sha: P, generation_model: 'fixture-gen-model', embedding_dimension: DIM });
    // Ids, enums, counts and times only: no question, repository or model text (SEC-08).
    const text = readFileSync(join(dir, 'a.json'), 'utf8');
    for (const s of [QUESTIONS[0]!.question, 'An answer.', 'findOwnerById', 'public ']) expect(text).not.toContain(s);
    expect(a.err.split('\n').filter((l) => l.startsWith('cha: event=eval '))).toHaveLength(12);
    expect(a.err).toMatch(/cha: event=eval id=fx-10 qa_id=\d+ refused=1 error=- total_ms=\d+/);
  });

  it('TC-68 (eval): --json is one line that validates against the documented shape and names the results file', () => {
    const out = JSON.parse(a.out) as { eval_run: string; results: string; metrics_sha256: string };
    expect(new Ajv().validate(EVAL_OUTPUT_SCHEMA, out)).toBe(true);
    expect(a.out.split('\n')).toEqual([expect.stringMatching(/^\{.*\}$/), '']);
    expect(out).toMatchObject({ results: join(dir, 'a.json'), complete: true, metrics_sha256: resultsOf(join(dir, 'a.json')).run.metrics_sha256 });
  });

  it('TC-93 (NFR-05): the record run and two replays on fresh databases give the same metrics hash; qa_ids may differ', () => {
    const [r0, r1, r2] = ['rec', 'a', 'b'].map((n) => resultsOf(join(dir, `${n}.json`)));
    expect(r1!.run.metrics_sha256).toBe(r0!.run.metrics_sha256);
    expect(r2!.run.metrics_sha256).toBe(r0!.run.metrics_sha256);
    expect(r2!.metrics).toEqual(r1!.metrics);
    expect(r0!.run.mode).toBe('record');
    expect(rec.err).toContain('notice: redacted chunk text and questions are sent to the Gemini API');
  });

  it('TC-94 (NFR-10): with the results file deleted, --from-log rebuilds identical metrics and timing with no model configuration or call', async () => {
    const file = join(dir, 'a.json');
    const before = resultsOf(file);
    const rows = qaCount(db('a'));
    rmSync(file);
    fetches = 0;
    offline();
    // Live mode with no key and no model settings: llm.configure() would refuse (no_api_key), so it never runs.
    const r = await evalOn('a', questions, file, { CHA_LLM_MODE: 'live' }, ['--from-log', before.run.eval_run]);
    expect(r.code, r.err).toBe(0);
    const after = resultsOf(file);
    expect(after.metrics).toEqual(before.metrics);
    expect(after.timing).toEqual(before.timing);
    expect(after.qa_ids).toEqual(before.qa_ids);
    expect(after.run).toMatchObject({ eval_run: before.run.eval_run, from_log: true, mode: null, cassette_dir: null, metrics_sha256: before.run.metrics_sha256 });
    expect([qaCount(db('a')), fetches]).toEqual([rows, 0]);
    expect(r.err).not.toMatch(/CHA_LLM_MODE=|notice:|event=eval/);
  });

  it('--baseline (NFR-05): a matching metrics object passes; a changed one exits 1 naming both hashes and the first difference, results still written', async () => {
    const { metrics, run } = resultsOf(join(dir, 'b.json'));
    writeFileSync(join(dir, 'good-baseline.json'), `${JSON.stringify(metrics, null, 2)}\n`);
    const changed = { ...metrics, aggregates: { ...metrics.aggregates, false_refusal: { refused: 1, of: 9, rate: 1 / 9 } } };
    writeFileSync(join(dir, 'bad-baseline.json'), JSON.stringify(changed));
    const good = await evalOn('b', questions, join(dir, 'b-good.json'), REPLAY(), ['--from-log', run.eval_run, '--baseline', join(dir, 'good-baseline.json')]);
    expect(good.code, good.err).toBe(0);
    const bad = await evalOn('b', questions, join(dir, 'b-bad.json'), REPLAY(), ['--from-log', run.eval_run, '--baseline', join(dir, 'bad-baseline.json')]);
    expect(bad.code).toBe(1);
    expect(JSON.parse(bad.out)).toMatchObject({ error: { kind: 'conflict', code: 'baseline_mismatch',
      message: expect.stringContaining('aggregates.false_refusal') as unknown } });
    expect(bad.err).toContain(run.metrics_sha256);
    expect(bad.err).toContain(cassetteKey(changed));
    expect(resultsOf(join(dir, 'b-bad.json')).run.metrics_sha256).toBe(run.metrics_sha256);
  });

  it('TC-98 (FR-35): one generation cassette deleted: exit 1, the key named, that question an error row, the rest scored, no request', async () => {
    const missing = join(dir, 'cassettes-missing-one');
    cpSync(cassettes, missing, { recursive: true });
    const target = QUESTIONS[3]!.question;
    const gone = readdirSync(missing).find((f) => f.endsWith('.json')
      && (JSON.parse(readFileSync(join(missing, f), 'utf8')) as { request: { prompt: string } }).request.prompt.includes(target))!;
    rmSync(join(missing, gone));
    const key = gone.slice(0, -'.json'.length);
    const file = join(dir, 'fixture_miss.jsonl'); // its own stem, so its eval_run differs from the runs above
    writeFileSync(file, jsonl(QUESTIONS));
    fetches = 0;
    offline();
    const r = await evalOn('a', file, join(dir, 'miss.json'), { ...REPLAY(), CHA_CASSETTE_DIR: missing });
    expect(r.code).toBe(1);
    expect(fetches).toBe(0);
    expect(r.err).toContain(key);
    expect(r.err).toContain('cha: event=eval id=fx-04 qa_id=- refused=- error=cassette_miss');
    expect(r.err).toContain('incomplete');
    expect(JSON.parse(r.out)).toMatchObject({ complete: false });
    const res = resultsOf(join(dir, 'miss.json'));
    expect(res.complete).toBe(false);
    expect(res.metrics.questions[3]).toMatchObject({ id: 'fx-04', status: 'error', error: 'cassette_miss' });
    expect(res.metrics.aggregates).toMatchObject({ errors: 1, scored: 11 });
    expect(query(db('a'), 'SELECT error, output FROM qa_log WHERE id = ?', res.qa_ids['fx-04']!)).toEqual([{ error: 'cassette_miss', output: null }]);
  });

  it('gold-span pre-flight (05 section 3.3): a skipped file or a span beyond the file is bad_question_file before any request or row', async () => {
    const rows = qaCount(db('a'));
    for (const [name, evidence] of [['huge_v1', span('data/huge.txt', 1, 2)], ['beyond_v1', span(OWNER, 20, 99)]] as const) {
      const file = join(dir, `${name}.jsonl`);
      writeFileSync(file, jsonl([{ ...QUESTIONS[0], evidence: [evidence] }]));
      fetches = 0;
      online();
      const r = await evalOn('a', file, join(dir, `${name}.json`), { ...ENV(), CHA_LLM_MODE: 'live', GEMINI_API_KEY: KEY });
      expect(r.code).toBe(2);
      expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'invalid', code: 'bad_question_file', message: expect.stringContaining('fx-01') as unknown } });
      expect([fetches, qaCount(db('a')), existsSync(join(dir, `${name}.json`))]).toEqual([0, rows, false]);
    }
  });

  it('a question file pinned to another commit is sha_mismatch before any request or row (05 section 3.5)', async () => {
    const file = join(dir, 'pinned_v1.jsonl');
    const other = 'f'.repeat(40);
    writeFileSync(file, jsonl(QUESTIONS.map((q) => ({ ...q, sha: other }))));
    const rows = qaCount(db('a'));
    fetches = 0;
    offline();
    const r = await evalOn('a', file, join(dir, 'pinned.json'), REPLAY());
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'invalid', code: 'sha_mismatch', message: expect.stringContaining(other) as unknown } });
    expect(r.err).toContain(P);
    expect([fetches, qaCount(db('a')), existsSync(join(dir, 'pinned.json'))]).toEqual([0, rows, false]);
  });

  it('two runs started in the same second get their own eval_run and complete apart; a taken id is eval_run_exists before any request', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
    try {
      offline();
      const one = await evalOn('b', questions, join(dir, 'same-1.json'), REPLAY());
      const two = await evalOn('b', questions, join(dir, 'same-2.json'), REPLAY());
      expect([one.code, two.code], one.err + two.err).toEqual([0, 0]);
      const [r1, r2] = [resultsOf(join(dir, 'same-1.json')), resultsOf(join(dir, 'same-2.json'))];
      expect(r1.run.eval_run).toMatch(/^fixture_v1\.cha\.r1\.20270101T000000Z\.[0-9a-f]{6}$/);
      expect(r2.run.eval_run).not.toBe(r1.run.eval_run);
      expect([r1.complete, r2.complete]).toEqual([true, true]);
      // Force the first run's suffix: the third start is refused before any request, row or results file.
      const uuid = vi.spyOn(crypto, 'randomUUID').mockReturnValue(`${r1.run.eval_run.slice(-6)}00-0000-4000-8000-000000000000` as ReturnType<typeof crypto.randomUUID>);
      const rows = qaCount(db('b'));
      fetches = 0;
      const r = await evalOn('b', questions, join(dir, 'same-3.json'), REPLAY());
      uuid.mockRestore();
      expect(r.code).toBe(1);
      expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'conflict', code: 'eval_run_exists', message: expect.stringContaining(r1.run.eval_run) as unknown } });
      expect([fetches, qaCount(db('b')), existsSync(join(dir, 'same-3.json'))]).toEqual([0, rows, false]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a snapshot indexed before the analysis stage (Week 1 code kept .mailmap chunks) is reindex_needed before any request; --from-log still reads it', async () => {
    const run = (sql: string, ...params: string[]) => { const d = new Db(db('b')); try { d.prepare(sql).run(...params); } finally { d.close(); } };
    const [{ stats }] = query<{ stats: string }>(db('b'), 'SELECT stats FROM repos') as [{ stats: string }];
    run("UPDATE repos SET stats = json_remove(stats, '$.doa_files')");
    try {
      const rows = qaCount(db('b'));
      fetches = 0;
      offline();
      const r = await evalOn('b', questions, join(dir, 'old.json'), REPLAY());
      expect(r.code).toBe(1);
      expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'conflict', code: 'reindex_needed' } });
      expect([fetches, qaCount(db('b')), existsSync(join(dir, 'old.json'))]).toEqual([0, rows, false]);
      const rebuilt = await evalOn('b', questions, join(dir, 'old-from-log.json'), REPLAY(), ['--from-log', resultsOf(join(dir, 'b.json')).run.eval_run]);
      expect(rebuilt.code, rebuilt.err).toBe(0);
    } finally {
      run('UPDATE repos SET stats = ?', stats);
    }
  });

  const Q = () => ['--questions', questions];
  it.each([
    ['TC-107(b): --questions naming a folder', () => ['--questions', dir], 'bad_argument'],
    ['no --questions', () => [], 'bad_argument'],
    ['an --out that exists (never overwritten)', () => [...Q(), '--out', join(dir, 'exists.json')], 'file_exists'],
    ['an --out that is not .json', () => [...Q(), '--out', join(dir, 'x.txt')], 'bad_argument'],
    ['an --out in a missing folder', () => [...Q(), '--out', join(dir, 'no-such-folder', 'x.json')], 'bad_argument'],
    ['--condition no_retrieval (FR-36 is M3)', () => [...Q(), '--condition', 'no_retrieval'], 'not_built'],
    ['--condition outside DD-13', () => [...Q(), '--condition', 'best'], 'bad_argument'],
    ['--run 0', () => [...Q(), '--run', '0'], 'bad_argument'],
    ['--snapshot abc', () => [...Q(), '--snapshot', 'abc'], 'bad_argument'],
    ['--from-log with a path character', () => [...Q(), '--from-log', '../x'], 'bad_argument'],
    ['--from-log with --run', () => [...Q(), '--from-log', 'x', '--run', '2'], 'bad_argument'],
    ['--from-log naming no run', () => [...Q(), '--from-log', 'nope'], 'unknown_eval_run'],
    ['--from-log naming no run, as long as the longest eval_run (124 characters)', () => [...Q(), '--from-log', 'x'.repeat(124)], 'unknown_eval_run'],
    ['--baseline naming a folder', () => [...Q(), '--baseline', dir], 'bad_argument'],
    ['--baseline holding no JSON object', () => [...Q(), '--baseline', questions], 'bad_argument'],
    ['--judge (M5, not declared)', () => [...Q(), '--judge'], 'bad_argument'],
    ['a positional argument', () => [...Q(), 'extra'], 'bad_argument'],
  ])('%s exits 2 with %s, before any request, row or file', async (_, extra, code) => {
    writeFileSync(join(dir, 'exists.json'), '{}\n');
    const rows = qaCount(db('a'));
    fetches = 0;
    online();
    const args = extra();
    const r = await cha(['eval', '--db', db('a'), ...args, ...(args.includes('--out') ? [] : ['--out', join(dir, 'never.json')]), '--json'], REPLAY());
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code } });
    expect([fetches, qaCount(db('a')), existsSync(join(dir, 'never.json'))]).toEqual([0, rows, false]);
  });

  it('database errors: a missing file exits 2 (not_indexed); a --db that is not SQLite exits 1', async () => {
    const run = (file: string) => cha(['eval', '--db', file, '--questions', questions, '--out', join(dir, 'never.json'), '--json'], REPLAY());
    const missing = await run(join(dir, 'missing.sqlite'));
    expect([missing.code, (JSON.parse(missing.out) as { error: { code: string } }).error.code]).toEqual([2, 'not_indexed']);
    mkdirSync(join(dir, 'junk'), { recursive: true });
    writeFileSync(join(dir, 'junk', 'j.sqlite'), 'this is not a database '.repeat(50));
    expect((await run(join(dir, 'junk', 'j.sqlite'))).code).toBe(1);
  });
});
