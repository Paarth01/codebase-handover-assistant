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
import { computeResults, loadQuestions, NO_USABLE_ANSWER, percentile, STATES_NOT_IN_CODE, type Results } from '../../eval/run_eval.js';
import { importedBy, main as repoTools, select } from '../../eval/repo_tools.js';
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
      validator_only_refusals: 0,
      tokens: { calls: 5, in_total: 700, out_total: 70, in_mean: 140, out_mean: 14, in_p95: 300, out_p95: 30 },
      // Rows written before CHA-43 hold no list ranks, so only the fused list can hit.
      retrieval_hit_at_8: { fused: { hits: 1, of: 2 }, fts: { hits: 0, of: 2 }, vector: { hits: 0, of: 2 } },
    });
    expect(r.metrics.aggregates.citation_validity.citation_macro.rate).toBeCloseTo(0.41667, 5);
    expect(r.metrics.questions.map((q) => [q.id, q.status, q.refusal_reason ?? q.error])).toEqual([
      ['A1', 'answered', null], ['A2', 'refused', 'no_valid_claims'], ['U1', 'refused', 'model_not_found'], ['U2', 'answered', null],
      ['A3', 'error', 'provider_error'], ['A4', 'refused', 'model_output_invalid'], ['O1', 'not_scored', null], ['A5', 'missing', null],
    ]);
    expect(r.metrics.questions[0]).toEqual({
      id: 'A1', type: 'locate', answerable: true, answer_path: 'ask', status: 'answered', refusal_reason: null, error: null,
      claims: { total: 2, valid: 1, schema_invalid: 1 }, citations: { total: 3, valid: 2, by_reason: { schema_invalid: 1 } },
      tokens_in: 100, tokens_out: 10, hit_at_8: { fused: true, fts: false, vector: false },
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
// CHA-43 on two hand-inserted runs of one set: 05 metric 4 for no_retrieval, per-list hit@8, and FR-37's sheet (TC-101)

describe('CHA-43 on hand-inserted runs: metric 4, per-list hit@8 and the blind grading sheet (TC-101)', () => {
  const CHA_RUN = 'grade_v1.cha.r1.20270101T000000Z.aaaaaa';
  const NR_RUN = 'grade_v1.no_retrieval.r1.20270101T000000Z.bbbbbb';
  const BIG_RUN = 'grade_v1.cha.r2.20270101T000000Z.cccccc'; // complete, with a 1 MB answer
  let file: string;
  let dbFile: string;
  const set = () => loadQuestions(file);
  const out = (name: string) => join(dir, name);
  const grading = (args: string[]) => cha(['eval', '--questions', file, ...args, '--json'], {});
  const exportArgs = (sheet: string, key: string, runs = [CHA_RUN, NR_RUN]) =>
    ['--db', dbFile, '--export-sheet', sheet, '--key', key, ...runs.flatMap((r) => ['--from-log', r])];

  beforeAll(() => {
    const q = (id: string, type: string, extra: object = {}) =>
      JSON.stringify({ id, question: `Grade question ${id}?`, answerable: type !== 'unanswerable', type, repo_url: 'https://example.invalid/r', ...extra });
    file = join(dir, 'grade_v1.jsonl');
    writeFileSync(file, [
      q('G1', 'locate', { gold_answer: 'It is looked up.', gold_facts: ['fact a', 'fact b'], key_facts: [0],
        evidence: [span('A.java', 3, 4)], alt_evidence: [span('B.java', 1, 2)] }),
      q('G2', 'trace', { gold_answer: '-1 is returned', gold_facts: ['minus one'], key_facts: [0], evidence: [span('C.java', 10, 12)] }),
      q('G3', 'explain', { gold_answer: 'g3', gold_facts: ['c'], key_facts: [0], evidence: [span('C.java', 1, 5)] }),
      q('G4', 'unanswerable'),
      q('G5', 'impact', { gold_answer: 'g5', gold_facts: ['x', 'y', 'z'], key_facts: [0, 1], evidence: [span('D.java', 1, 1)] }),
      q('O1', 'ownership'), // risk path: neither run nor sheet
    ].join('\n'));
    dbFile = join(dir, 'grade.sqlite');
    const db = open(dbFile, { create: true });
    const snap = upsertSnapshot(db, {
      repo_root: CONTENT, sha: P, commit_time_ms: 0, visibility: 'public', embed_model: 'embed-x', embed_dim: 768,
      embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
    });
    const row = (run: string, id: string, o: Partial<QaLogRow>): QaLogRow => ({
      repo_id: snap.id, created_at: 0, mode: 'cha', eval_run: run, repetition: 1, question: `Grade question ${id}?`, retrieved: [],
      sent_chunk_ids: [], dropped_chunk_ids: [], prompt: 'p', redactions: {}, raw_responses: [], validation: [], output: null, refused: 0,
      refusal_reason: null, error: null, provider: 'gemini', gen_model: 'gen-x', embed_model: 'embed-x', tokens_in: 1, tokens_out: 1,
      latency_ms: { total: 1 }, ...o,
    });
    const at = (path: string, start_line: number, end_line: number) => ({ path, start_line, end_line, verdict: 'ok', excerpt: ['x'] });
    const shown = (...claims: [string, ReturnType<typeof at>[]][]) =>
      ({ snapshot: { id: snap.id, sha: P }, refused: false, claims: claims.map(([text, citations]) => ({ text, citations })), unsupported: [], refusal: null, notice: 'n' });
    const refusal = (reason: string) => ({ snapshot: { id: snap.id, sha: P }, refused: true, claims: [], unsupported: [], refusal: { reason, message: 'm', leads: ['A.java'] }, notice: 'n' });
    const entry = (reason = 'ok') => ({ claim: 0, ok: reason === 'ok', citations: [{ path: 'A.java', start: 1, end: 1, reason }] });
    const schemaInvalid = { claim: 0, ok: false, reason: 'schema_invalid', citations: [] };
    const ret = (path: string, start: number, end: number, ftsRank: number | null, vecRank: number | null) => ({ chunkId: 1, path, start, end, ftsRank, vecRank, score: 0 });
    const raw = (claims: unknown[], notFound = false) => ({ raw: JSON.stringify({ not_found: notFound, claims, unanswered_aspects: [] }), attempts: 1 });
    const said = (text: string, path: string, s: number, e: number) => ({ text, citations: [{ path, start_line: s, end_line: e, quote: 'some quote text' }] });
    const nr = (o: Partial<QaLogRow>): Partial<QaLogRow> => ({ mode: 'no_retrieval', condition: 'no_retrieval', refused: o.refusal_reason ? 1 : 0, ...o });
    const rows: [string, string, Partial<QaLogRow>][] = [
      // cha. G1: the gold chunk is fused 10th, full-text 9th, vector 3rd; G3: fused 1st, full-text 2nd.
      [CHA_RUN, 'G1', { output: shown(['=cmd|x\nline\ttab\u0007bell', [at('A.java', 3, 4)]]), validation: [entry()],
        retrieved: [...Array.from({ length: 9 }, (_, i) => ret(`N${i}.java`, 1, 1, i < 8 ? i + 1 : null, i < 8 ? null : 1)), ret('A.java', 1, 9, 9, 3)] }],
      [CHA_RUN, 'G2', { output: refusal('no_valid_claims'), refused: 1, refusal_reason: 'no_valid_claims', validation: [entry('path_not_found')] }],
      [CHA_RUN, 'G3', { output: shown(['first', [at('C.java', 1, 5)]], ['second', [at('C.java', 1, 2), at('D.java', 3, 3)]]),
        validation: [entry(), entry()], retrieved: [ret('C.java', 1, 5, 2, null)] }],
      [CHA_RUN, 'G4', { output: refusal('model_not_found'), refused: 1, refusal_reason: 'model_not_found' }],
      [CHA_RUN, 'G5', { output: shown(['impact claim', [at('D.java', 1, 1)]]), validation: [entry()] }],
      // no_retrieval (metric 4): answered; invalid twice; refused by the validator alone; not_found; no claim passing the schema.
      [NR_RUN, 'G1', nr({ raw_responses: [raw([said('nr g1', 'A.java', 3, 4), { text: '', citations: [] }])], validation: [entry(), schemaInvalid] })],
      [NR_RUN, 'G2', nr({ raw_responses: [{ raw: 'nope' }, { raw: 'still nope' }], refusal_reason: 'model_output_invalid' })],
      [NR_RUN, 'G3', nr({ raw_responses: [raw([said('nr g3 wrong', 'C.java', 1, 5)])], validation: [entry('quote_not_in_span')], refusal_reason: 'no_valid_claims' })],
      [NR_RUN, 'G4', nr({ raw_responses: [raw([], true)], refusal_reason: 'model_not_found' })],
      [NR_RUN, 'G5', nr({ raw_responses: [raw([{ text: 'no citations' }])], validation: [schemaInvalid], refusal_reason: 'no_valid_claims' })],
      ['zero-entries', 'G5', nr({ raw_responses: [raw([])], refusal_reason: 'no_valid_claims' })], // an incomplete run, too
      ...['G1', 'G2', 'G3', 'G4', 'G5'].map((id): [string, string, Partial<QaLogRow>] =>
        [BIG_RUN, id, { output: shown([id === 'G1' ? 'x'.repeat(1_000_000) : id, [at('A.java', 1, 1)]]) }]),
    ];
    for (const [run, id, o] of rows) insertQaLog(db, row(run, id, o));
    db.close();
  });

  it('05 metric 4: a no_retrieval refusal counts only when the model refused; a validator-only refusal is answered and counted apart', () => {
    const db = open(dbFile, { create: false });
    try {
      const r = computeResults(db, NR_RUN, set());
      expect(r.metrics.config.condition).toBe('no_retrieval');
      expect(r.metrics.questions.map((q) => [q.id, q.status, q.refusal_reason, q.hit_at_8])).toEqual([
        ['G1', 'answered', null, null], ['G2', 'refused', 'model_output_invalid', null], ['G3', 'answered', 'no_valid_claims', null],
        ['G4', 'refused', 'model_not_found', null], ['G5', 'refused', 'no_valid_claims', null], ['O1', 'not_scored', null, null],
      ]);
      expect(r.metrics.aggregates).toMatchObject({
        validator_only_refusals: 1, correct_refusal: { refused: 1, of: 1 }, false_refusal: { refused: 2, of: 4 },
        retrieval_hit_at_8: { fused: { hits: 0, of: 0 }, fts: { hits: 0, of: 0 }, vector: { hits: 0, of: 0 } },
      });
      expect(computeResults(db, 'zero-entries', set()).metrics.questions[4]).toMatchObject({ id: 'G5', status: 'refused' }); // zero entries
      // cha keeps every refusal; it has no validator-only refusals.
      expect(computeResults(db, CHA_RUN, set()).metrics.aggregates).toMatchObject({ validator_only_refusals: 0, false_refusal: { refused: 1, of: 4 } });
    } finally {
      db.close();
    }
  });

  it('05 metric 2 per list: a gold chunk fused 10th, full-text 9th and vector 3rd hits the vector list only', () => {
    const db = open(dbFile, { create: false });
    try {
      const r = computeResults(db, CHA_RUN, set());
      expect(r.metrics.questions.map((q) => [q.id, q.hit_at_8])).toEqual([
        ['G1', { fused: false, fts: false, vector: true }], ['G2', { fused: false, fts: false, vector: false }],
        ['G3', { fused: true, fts: true, vector: false }], ['G4', null], ['G5', { fused: false, fts: false, vector: false }], ['O1', null],
      ]);
      expect(r.metrics.aggregates.retrieval_hit_at_8).toEqual({ fused: { hits: 1, of: 4 }, fts: { hits: 1, of: 4 }, vector: { hits: 1, of: 4 } });
    } finally {
      db.close();
    }
  });

  /** The sheet's or key's rows; every field is quoted and no field holds a line break, as exportSheet writes them. */
  const readCsv = (f: string) => readFileSync(f, 'utf8').replace(/^\ufeff/, '').split('\r\n').filter(Boolean)
    .map((l) => [...l.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map((m) => m[1]!.replaceAll('""', '"')));
  /** As a spreadsheet saves a sheet: a BOM, CRLF, quotes only where needed. */
  const writeCsv = (f: string, rows: string[][]) => writeFileSync(f,
    `\ufeff${rows.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(',')).join('\r\n')}\r\n`);
  // The hand grades by condition and question: accuracy, support, facts_present.
  const GRADES: Record<string, Record<string, [string, string, string]>> = {
    cha: { G1: ['2.0', 'YES', '2'], G2: ['0', '', '0'], G3: ['1', 'no', '1'], G4: ['2', '', ''], G5: ['1', 'yes', '1'] },
    no_retrieval: { G1: ['1', 'no', '1'], G2: ['0', '', '0'], G3: ['0', 'No', '0'], G4: ['2', '', ''], G5: ['0', '', ''] },
  };
  let sheet: string[][];
  let key: string[][];
  let graded: string[][];

  it('TC-101 export: 10 shuffled rows under two codes, the key apart; no condition, run, qa_id or reason in the sheet; cells made inert', async () => {
    const r = await grading(exportArgs(out('s.csv'), out('k.csv')));
    expect(r.code, r.err).toBe(0);
    expect(JSON.parse(r.out)).toEqual({ sheet: out('s.csv'), key: out('k.csv'), rows: 10 });
    const text = readFileSync(out('s.csv'), 'utf8');
    expect(text.startsWith('\ufeff"row","code","question_id",')).toBe(true);
    expect(text.split('\r\n')).toHaveLength(12); // header, 10 rows, the final CRLF
    [sheet, key] = [readCsv(out('s.csv')), readCsv(out('k.csv'))];
    expect(sheet[0]).toEqual(['row', 'code', 'question_id', 'type', 'question', 'gold_answer', 'gold_facts', 'gold_evidence', 'answer',
      'accuracy', 'support', 'facts_present', 'notes']);
    expect(key[0]).toEqual(['row', 'code', 'condition', 'eval_run', 'qa_id', 'question_id', 'questions_sha256']);
    const [rows, keys] = [sheet.slice(1), key.slice(1)];
    expect(keys.every((k) => k[6] === set().sha256)).toBe(true); // the revision graded against
    expect(rows.map((x) => x[0])).toEqual(Array.from({ length: 10 }, (_, i) => `r${String(i + 1).padStart(3, '0')}`));
    expect(keys.map((k) => [k[0], k[1], k[5]])).toEqual(rows.map((x) => [x[0], x[1], x[2]]));
    for (const leak of ['no_retrieval', CHA_RUN, NR_RUN, 'no_valid_claims', 'model_not_found', 'model_output_invalid', 'gen-x', 'embed-x']) {
      expect(text).not.toContain(leak);
    }
    expect(rows.flat().filter((c) => c === 'cha')).toEqual([]);
    const qaIds = keys.map((k) => k[4]!);
    expect(rows.every((x) => x.every((c, i) => i === 0 || !qaIds.includes(c)))).toBe(true); // no qa_id anywhere, not even as a row number
    // Two codes of three letters, each mapping to one condition and one run.
    const codes = new Map(keys.map((k) => [k[1]!, `${k[2]} ${k[3]}`]));
    expect([...codes.keys()].every((c) => /^[A-Z]{3}$/.test(c))).toBe(true);
    expect([...codes.values()].sort()).toEqual([`cha ${CHA_RUN}`, `no_retrieval ${NR_RUN}`]);
    expect(keys.map((k) => `${k[2]} ${k[5]}`)).not.toEqual(['cha G1', 'cha G2', 'cha G3', 'cha G4', 'cha G5',
      'no_retrieval G1', 'no_retrieval G2', 'no_retrieval G3', 'no_retrieval G4', 'no_retrieval G5']); // shuffled (1 in 3.6 million to fail)
    const answer = (condition: string, id: string) => {
      const k = keys.find((x) => x[2] === condition && x[5] === id)!;
      return rows.find((x) => x[0] === k[0])!;
    };
    const cell = (condition: string, id: string, column: string) => answer(condition, id)[sheet[0]!.indexOf(column)];
    expect(['G1', 'G2', 'G3', 'G4', 'G5'].map((id) => cell('cha', id, 'answer'))).toEqual([
      '1. =cmd|x line tabbell [A.java:3-4]', STATES_NOT_IN_CODE, '1. first [C.java:1-5] | 2. second [C.java:1-2; D.java:3-3]',
      STATES_NOT_IN_CODE, '1. impact claim [D.java:1-1]',
    ]);
    expect(['G1', 'G2', 'G3', 'G4', 'G5'].map((id) => cell('no_retrieval', id, 'answer'))).toEqual([
      '1. nr g1 [A.java:3-4]', NO_USABLE_ANSWER, '1. nr g3 wrong [C.java:1-5]', STATES_NOT_IN_CODE, STATES_NOT_IN_CODE,
    ]);
    expect(answer('cha', 'G1').slice(2, 8)).toEqual(['G1', 'locate', 'Grade question G1?', 'It is looked up.', '1. fact a [key] | 2. fact b',
      'A.java:3-4; alt B.java:1-2']);
    expect(cell('cha', 'G2', 'gold_answer')).toBe("'-1 is returned"); // formula injection: a leading - is prefixed
    expect(answer('cha', 'G1').slice(9)).toEqual(['', '', '', '']);
  });

  it('TC-101 import: rates per condition equal the hand calculation; a sorted sheet with extra columns imports the same', async () => {
    const col = (name: string) => sheet[0]!.indexOf(name);
    graded = [sheet[0]!, ...sheet.slice(1).map((x) => {
      const k = key.find((y) => y[0] === x[0])!;
      const [accuracy, support, facts] = GRADES[k[2]!]![k[5]!]!;
      const y = [...x];
      [y[col('accuracy')], y[col('support')], y[col('facts_present')], y[col('notes')]] = [accuracy, support, facts, 'graded, "with" a comma'];
      return y;
    })];
    writeCsv(out('graded.csv'), graded);
    const r = await grading(['--import-grades', out('graded.csv'), '--key', out('k.csv'), '--out', out('grades.json')]);
    expect(r.code, r.err).toBe(0);
    const hash = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
    const expected = {
      sheet_sha256: hash(out('graded.csv')), key_sha256: hash(out('k.csv')), questions_sha256: set().sha256,
      conditions: {
        cha: { eval_runs: [CHA_RUN], rows: 5, accuracy: { points: 6, max: 10, rate: 0.6 }, support: { yes: 2, no: 1, rate: 2 / 3 },
          fact_recall: { questions: 4, rate: expect.closeTo((2 / 2 + 0 / 1 + 1 / 1 + 1 / 3) / 4, 12) as unknown } }, // summed in shuffled order
        no_retrieval: { eval_runs: [NR_RUN], rows: 5, accuracy: { points: 3, max: 10, rate: 0.3 }, support: { yes: 0, no: 2, rate: 0 },
          fact_recall: { questions: 4, rate: null } }, // G5 has no facts_present
      },
    };
    expect(JSON.parse(readFileSync(out('grades.json'), 'utf8'))).toEqual(expected);
    expect(JSON.parse(r.out)).toEqual({ results: out('grades.json'), conditions: expected.conditions });

    const id = col('question_id');
    const sorted = [[...graded[0]!, 'extra'], ...graded.slice(1).sort((a, b) => (a[id]! < b[id]! ? -1 : a[id]! > b[id]! ? 1 : 0)).map((x) => [...x, 'e'])];
    writeCsv(out('sorted.csv'), sorted);
    const again = await cha(['eval', '--questions', file, '--import-grades', out('sorted.csv'), '--key', out('k.csv'), '--out', out('sorted.json')], {});
    expect(again.code, again.err).toBe(0);
    expect((JSON.parse(readFileSync(out('sorted.json'), 'utf8')) as { conditions: unknown }).conditions).toEqual(expected.conditions);
    expect(again.out).toContain('cha: 5 rows, accuracy 6/10 = 60.0%, support 2/3 = 66.7%, fact recall 58.3%\n');
    expect(again.out).toContain('no_retrieval: 5 rows, accuracy 3/10 = 30.0%, support 0/2 = 0.0%, fact recall n/a\n');
  });

  it.each([
    ['a duplicated row', (g: string[][]) => [...g, g[3]!], 'r003: graded twice'],
    ['a missing row', (g: string[][]) => g.filter((x) => x[0] !== 'r007'), 'r007: missing'],
    ['accuracy 3', (g: string[][]) => g.map((x) => (x[0] === 'r002' ? [...x.slice(0, 9), '3', ...x.slice(10)] : x)), 'r002: accuracy'],
    ['support maybe', (g: string[][]) => g.map((x) => (x[0] === 'r004' ? [...x.slice(0, 10), 'maybe', ...x.slice(11)] : x)), 'r004: support'],
    ['facts_present above the gold facts', (g: string[][]) => g.map((x) => (x[0] === 'r005' ? [...x.slice(0, 11), '4', ...x.slice(12)] : x)), 'r005: facts_present'],
    ['a changed code', (g: string[][]) => g.map((x) => (x[0] === 'r006' ? [x[0], `${x[1]}Z`, ...x.slice(2)] : x)), 'r006: code'],
    ['a row the key lacks', (g: string[][]) => [...g, ['r099', ...g[1]!.slice(1)]], 'r099: not in the key'],
    ['no accuracy column', (g: string[][]) => g.map((x) => [...x.slice(0, 9), ...x.slice(10)]), 'no column accuracy'],
  ])('TC-101: %s is bad_grade_file naming the file and row, and writes nothing', async (_, change, message) => {
    writeCsv(out('bad.csv'), change(graded));
    const r = await grading(['--import-grades', out('bad.csv'), '--key', out('k.csv'), '--out', out('bad.json')]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'invalid', code: 'bad_grade_file', message: expect.stringContaining(`bad.csv${message.startsWith('r') ? ' row ' : ': '}${message}`) as unknown } });
    expect(existsSync(out('bad.json'))).toBe(false);
  });

  it('TC-101: a key exported from another revision of the questions is bad_grade_file naming the key and row, and writes nothing', async () => {
    mkdirSync(out('edited'));
    const edited = join(out('edited'), 'grade_v1.jsonl'); // same stem, a gold fact changed
    writeFileSync(edited, readFileSync(file, 'utf8').replace('fact b', 'fact b, edited'));
    const r = await cha(['eval', '--questions', edited, '--import-grades', out('graded.csv'), '--key', out('k.csv'), '--out', out('edited.json'), '--json'], {});
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code: 'bad_grade_file', message: expect.stringContaining('k.csv row r001: ') as unknown } });
    expect(JSON.parse(r.out)).toMatchObject({ error: { message: expect.stringContaining('another revision of the questions') as unknown } });
    expect(existsSync(out('edited.json'))).toBe(false);
  });

  it('SEC-06: an export over the 1 MB that --import-grades reads back is bad_argument and writes neither file', async () => {
    const r = await grading(exportArgs(out('s3.csv'), out('k3.csv'), [BIG_RUN]));
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code: 'bad_argument', message: expect.stringContaining('fewer questions') as unknown } });
    expect([existsSync(out('s3.csv')), existsSync(out('k3.csv'))]).toEqual([false, false]);
    const two = await grading(exportArgs(out('s4.csv'), out('k4.csv'), [CHA_RUN, BIG_RUN]));
    expect(JSON.parse(two.out)).toMatchObject({ error: { code: 'bad_argument', message: expect.stringContaining('fewer --from-log') as unknown } });
    expect([existsSync(out('s4.csv')), existsSync(out('k4.csv'))]).toEqual([false, false]);
  });

  it.each([
    ['TC-101: an incomplete run (an error or a missing row)', () => exportArgs(out('s2.csv'), out('k2.csv'), [CHA_RUN, 'zero-entries']), 1, 'run_incomplete'],
    ['TC-101: an existing sheet', () => exportArgs(out('s.csv'), out('k2.csv')), 2, 'file_exists'],
    ['TC-101: an existing key', () => exportArgs(out('s2.csv'), out('k.csv')), 2, 'file_exists'],
    ['TC-101: an existing grades file', () => ['--import-grades', out('graded.csv'), '--key', out('k.csv'), '--out', out('grades.json')], 2, 'file_exists'],
    ['a run named twice', () => exportArgs(out('s2.csv'), out('k2.csv'), [CHA_RUN, CHA_RUN]), 2, 'bad_argument'],
    ['--export-sheet with no run', () => exportArgs(out('s2.csv'), out('k2.csv'), []), 2, 'bad_argument'],
    ['--export-sheet with --condition', () => [...exportArgs(out('s2.csv'), out('k2.csv')), '--condition', 'cha'], 2, 'bad_argument'],
    ['--export-sheet that is not .csv', () => exportArgs(out('s2.txt'), out('k2.csv')), 2, 'bad_argument'],
    ['--export-sheet with no --key', () => ['--db', dbFile, '--export-sheet', out('s2.csv'), '--from-log', CHA_RUN], 2, 'bad_argument'],
    ['--import-grades with --db', () => ['--import-grades', out('graded.csv'), '--key', out('k.csv'), '--db', dbFile], 2, 'bad_argument'],
    ['--import-grades naming a missing file', () => ['--import-grades', out('none.csv'), '--key', out('k.csv')], 2, 'bad_argument'],
    ['--import-grades naming a file that is not .csv', () => ['--import-grades', file, '--key', out('k.csv')], 2, 'bad_argument'],
    ['--key without a grading mode', () => ['--db', dbFile, '--from-log', CHA_RUN, '--key', out('k.csv')], 2, 'bad_argument'],
    ['two --from-log runs without --export-sheet', () => ['--db', dbFile, '--from-log', CHA_RUN, '--from-log', NR_RUN], 2, 'bad_argument'],
  ])('%s exits %i with %s and writes no file', async (_, args, exit, code) => {
    const r = await grading(args());
    expect(r.code).toBe(exit);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code } });
    expect([existsSync(out('s2.csv')), existsSync(out('k2.csv'))]).toEqual([false, false]);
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
const FIND = 'public Owner findOwnerById(int id) {'; // OwnerController.java line 4 at P
/**
 * The SCRIPTED model: unanswerable -> not_found; otherwise one claim quoting the top excerpt, plus one bad quote for fx-02.
 * A no_retrieval prompt (no excerpts) gets a claim "from memory" on OwnerController.java line 4, which no excerpt covers;
 * fx-02 adds a misquote and fx-03 has only the misquote.
 */
function scripted(prompt: string): unknown {
  if (UNANSWERABLE.some((u) => prompt.includes(u))) return { not_found: true, claims: [], unanswered_aspects: ['all of it'] };
  if (prompt.includes('No repository excerpts are given.')) {
    const known = { text: 'Remembered.', citations: [{ path: OWNER, start_line: 4, end_line: 4, quote: FIND }] };
    const wrong = { text: 'Misremembered.', citations: [{ path: OWNER, start_line: 4, end_line: 4, quote: 'public Owner findOwnerByName(String name) {' }] };
    const claims = prompt.includes(QUESTIONS[2]!.question) ? [wrong] : prompt.includes(QUESTIONS[1]!.question) ? [known, wrong] : [known];
    return { not_found: false, unanswered_aspects: [], claims };
  }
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

/** TC-68 (eval): the documented shape of `cha eval --json` (04 section 5.3). */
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
    expect(agg.retrieval_hit_at_8.fused.of).toBe(9);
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
    expect(rec.err).toContain('notice: Redacted chunk text and questions are sent to the Gemini API');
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

  it('TC-100 (FR-36): --condition no_retrieval records, then replays hash-equal, with no embedding request; FR-23 skipped, FR-22 kept', async () => {
    const ops: string[] = [];
    stubGemini({ onCall: (c) => { ops.push(c.op); }, generate: (prompt) => JSON.stringify(scripted(prompt)) });
    const nr = ['--condition', 'no_retrieval'];
    const recorded = await evalOn('rec', questions, join(dir, 'nr-rec.json'), { ...ENV(), CHA_LLM_MODE: 'record', GEMINI_API_KEY: KEY }, nr);
    fetches = 0;
    offline();
    const replayed = await evalOn('a', questions, join(dir, 'nr-a.json'), REPLAY(), nr);
    expect([recorded.code, replayed.code], recorded.err + replayed.err).toEqual([0, 0]);
    expect([ops, fetches]).toEqual([Array<string>(12).fill('generate'), 0]); // no query embedding, and the replay sends nothing
    const [r0, r1] = [resultsOf(join(dir, 'nr-rec.json')), resultsOf(join(dir, 'nr-a.json'))];
    expect(r1.run.metrics_sha256).toBe(r0.run.metrics_sha256);
    expect(r1.run.eval_run).toMatch(/^fixture_v1\.no_retrieval\.r1\./);
    expect(r1.metrics.config).toMatchObject({ condition: 'no_retrieval', generation_model: 'fixture-gen-model' });
    expect(r1.metrics.questions.map((q) => q.hit_at_8)).toEqual(Array<null>(12).fill(null));
    expect(r1.metrics.questions.find((q) => q.id === 'fx-03')).toMatchObject({ status: 'answered', refusal_reason: 'no_valid_claims' });
    const none = { hits: 0, of: 0 };
    expect(r1.metrics.aggregates).toMatchObject({
      n: 12, scored: 12, errors: 0, validator_only_refusals: 1, correct_refusal: { refused: 3, of: 3 }, false_refusal: { refused: 0, of: 9 },
      refusal_reasons: { no_context: 0, model_output_invalid: 0, model_not_found: 3, no_valid_claims: 1 },
      retrieval_hit_at_8: { fused: none, fts: none, vector: none },
    });
    // 8 of 10 citations verify although no excerpt was sent (FR-23 skipped); the two misquotes fail FR-22.
    expect(r1.metrics.aggregates.citation_validity).toMatchObject({ citation_micro: { valid: 8, total: 10 }, by_reason: { quote_not_in_span: 2, outside_context: 0 } });
    const rows = query<{ mode: string; condition: string; retrieved: string; output: string | null; latency_ms: string; prompt: string }>(db('a'),
      'SELECT mode, condition, retrieved, output, latency_ms, prompt FROM qa_log WHERE eval_run = ?', r1.run.eval_run);
    expect(rows).toHaveLength(12);
    for (const row of rows) {
      expect(row).toMatchObject({ mode: 'no_retrieval', condition: 'no_retrieval', retrieved: '[]', output: null });
      expect(Object.keys(JSON.parse(row.latency_ms) as object)).not.toContain('retrieve');
      expect(row.prompt).toContain(`repository (fixture:content) at commit ${P}`);
      expect(row.prompt).not.toContain(CONTENT);
    }
    const plain =await cha(['eval', '--db', db('a'), '--questions', questions, '--out', join(dir, 'nr-plain.json'), '--from-log', r1.run.eval_run], REPLAY());
    expect(plain.out).toContain('correct refusal 3/3 = 100.0%, false refusal 0/9 = 0.0%, validator-only refusals 1\n');
  });

  it('TC-100 inspection (SEC-05, DD-13): the manifest names no condition; askNoRetrieval is called only under eval/', () => {
    const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { contributes: object };
    expect(JSON.stringify(manifest.contributes)).not.toMatch(/no_retrieval|fts_only|vector_only|validator_off|refusal_off|cha_local|condition/i);
    const sources = ['src', 'eval'].flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }))
      .filter((e) => e.isFile() && e.name.endsWith('.ts')).map((e) => join(e.parentPath, e.name).replaceAll('\\', '/'));
    expect(sources.filter((f) => readFileSync(f, 'utf8').includes('askNoRetrieval')).sort()).toEqual(['eval/run_eval.ts', 'src/core/answer.ts']);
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
    ['TC-100: --condition fts_only (an ablation, CHA-65)', () => [...Q(), '--condition', 'fts_only'], 'not_built'],
    ['--condition validator_off (an ablation, CHA-65)', () => [...Q(), '--condition', 'validator_off'], 'not_built'],
    ['--condition outside DD-13', () => [...Q(), '--condition', 'best'], 'bad_argument'],
    ['--run 0', () => [...Q(), '--run', '0'], 'bad_argument'],
    ['--snapshot abc', () => [...Q(), '--snapshot', 'abc'], 'bad_argument'],
    ['--from-log with a path character', () => [...Q(), '--from-log', '../x'], 'bad_argument'],
    ['--from-log with --run', () => [...Q(), '--from-log', 'x', '--run', '2'], 'bad_argument'],
    ['--from-log with --condition (the rows name it)', () => [...Q(), '--from-log', 'x', '--condition', 'no_retrieval'], 'bad_argument'],
    ['--from-log with an unbuilt --condition', () => [...Q(), '--from-log', 'x', '--condition', 'fts_only'], 'bad_argument'],
    ['--from-log naming no run', () => [...Q(), '--from-log', 'nope'], 'unknown_eval_run'],
    ['--from-log naming no run, as long as the longest eval_run (124 characters)', () => [...Q(), '--from-log', 'x'.repeat(124)], 'unknown_eval_run'],
    ['--baseline naming a folder', () => [...Q(), '--baseline', dir], 'bad_argument'],
    ['--baseline holding no JSON object', () => [...Q(), '--baseline', questions], 'bad_argument'],
    ['--judge without --key and --labels (judge.test.mts: CHA-63)', () => [...Q(), '--judge'], 'bad_argument'],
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

// ---------------------------------------------------------------------------------------------------------------
// CHA-34's selection helper (05 section 2.2, E14), on the history fixture only (never an evaluation repository, 05 3.7)

describe('eval/repo_tools.ts select on the history fixture (CHA-34, 05 section 2.2)', () => {
  const HISTORY = resolve('.fixtures/history');

  it('counts Java and kept files, commits, non-bot authors and the largest birth share per directory (06 section 3.2 by hand)', async () => {
    const out = await select(HISTORY, HEADS.history, ['src/vet', 'src/owner']);
    // vet: one commit started 1 of its 2 files (not more than half, so not imported); owner: 1 of 4. Both fail the size
    // and depth criteria, so the wider margin (owner) sorts first.
    expect(out.map((c) => [c.dir, c.java_files, c.kept_files, c.java_share, c.commits, c.non_bot_authors, c.largest_birth_share, c.imported, c.margin]))
      .toEqual([['src/owner', 4, 4, 1, 18, 3, 0.25, false, 0.25], ['src/vet', 2, 2, 1, 8, 4, 0.5, false, 0]]);
    expect(out[0]).toMatchObject({ last_commit: '2026-01-27', recent: true, subareas: [], // commit 27; 28-30 touch vet and README
      passes: { bounded: false, depth: false, native: true, recent: true } });
    expect(await select(HISTORY, HEADS.history, ['src'])).toEqual([expect.objectContaining({ dir: 'src', java_files: 6,
      subareas: [{ dir: 'owner', java_files: 4 }, { dir: 'vet', java_files: 2 }] })]);
    expect(await select(HISTORY, HEADS.history)).toEqual([]); // no directory holds 50-300 Java files
  });

  it('decides imported history on exact counts as FR-16 does, not on the rounded share (501 of 1001 rounds to 0.5)', () => {
    expect([importedBy(501, 1001), importedBy(1, 2), importedBy(2, 3)]).toEqual([true, false, true]);
  });

  it('prints counts, shares, dates and directory names only: no author name, DOA, island or truck factor (05 section 3.7 rule 3)', async () => {
    let out = '';
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
    try {
      expect(await repoTools(['select', '--repo', HISTORY, '--sha', HEADS.history, '--dir', 'src/owner', '--dir', 'src/vet'])).toBe(0);
    } finally {
      spy.mockRestore();
    }
    expect((JSON.parse(out) as { candidates: unknown[] }).candidates).toHaveLength(2);
    for (const name of ['Avery', 'Casey', 'Blake', 'Asha', 'dependabot', '@']) expect(out).not.toContain(name);
    expect(out).not.toMatch(/doa|island|truck|owner_|author_/i);
  });

  const S = HEADS.history;
  it.each([
    ['an unsafe --dir', ['select', '--repo', HISTORY, '--sha', S, '--dir', '../x']],
    ['a --dir with no kept file', ['select', '--repo', HISTORY, '--sha', S, '--dir', 'src/nope']],
    ['a short --sha', ['select', '--repo', HISTORY, '--sha', S.slice(0, 7)]],
    ['no --sha', ['select', '--repo', HISTORY]],
    ['a mode other than select', ['filtered-files', '--repo', HISTORY, '--sha', S]],
  ])('refuses %s with exit 2 and a message on stderr', async (_, argv) => {
    let err = '';
    const spy = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
    try {
      expect(await repoTools(argv)).toBe(2);
    } finally {
      spy.mockRestore();
    }
    expect(err).toMatch(/^repo_tools: /);
  });
});
