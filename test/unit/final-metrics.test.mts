// CHA-50 final system metrics (07 CHA-50; 05 sections 4.1, 4.2 metrics 1-5 and 14-16, 4.6, 6.7, 9.1-9.2; NFR-01, NFR-02,
// NFR-03, NFR-12, NFR-13). Every database is temporary, with hand-inserted qa_log and repos rows and fake model IDs; every
// expectation is computed by hand. No model call, no key, no evaluation repository.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadPrices, main, summarise, summaryMarkdown, type Prices } from '../../eval/final_metrics.js';
import { bootstrap, computeResults, loadQuestions } from '../../eval/run_eval.js';
import { bootstrap as studyBootstrap } from '../../eval/study_analysis.js'; // unbundled under Vitest, so its main guard stays false here
import { sha256 } from '../../eval/study_protocol.js';
import { insertQaLog, open, setStats, upsertSnapshot, type Database, type QaLogRow } from '../../src/core/store.js';

let root: string;
beforeAll(() => { root = mkdtempSync(join(tmpdir(), 'cha-final-')); });
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));

interface Q { id: string; answerable?: boolean; type?: string; evidence?: object[] }
/** One row: `claims` lists each claim's citation verdicts; tokens default to 100 in and 10 out, with one reply. */
interface Spec { claims?: string[][]; refused?: string; error?: string; total?: number; tin?: number | null; tout?: number | null; replies?: object[] }
const SHA = 'a'.repeat(40);
const ok1 = (n: number) => Array.from({ length: n }, () => ['ok']);

let fixtures = 0;
const opened: Database[] = [];
afterAll(() => { for (const db of opened) if (db.isOpen) db.close(); });

function fixture(questions: Q[], o: { name?: string; sha?: string } = {}) {
  const dir = join(root, `f${++fixtures}`);
  const repo = join(dir, 'repo');
  mkdirSync(repo, { recursive: true });
  const file = join(dir, o.name ?? 'eval_v1.jsonl');
  writeFileSync(file, questions.map((q) => JSON.stringify({
    id: q.id, question: `Question ${q.id}?`, answerable: q.answerable ?? true, type: q.type ?? (q.answerable === false ? 'unanswerable' : 'locate'),
    evidence: q.evidence ?? [], ...(o.sha ? { sha: o.sha } : {}),
  })).join('\n'));
  const dbFile = join(dir, 'final.sqlite');
  const db = open(dbFile, { create: true });
  opened.push(db);
  const snapshot = (indexPrefix = '') => upsertSnapshot(db, {
    repo_root: repo, sha: SHA, commit_time_ms: 0, visibility: 'public', embed_model: 'embed-x', embed_dim: 768, embed_prefix_version: 'none',
    grammar_versions: '{}', module_root: '', index_prefix: indexPrefix,
  }, 1_000);
  const snap = snapshot();
  const add = (run: string, condition: 'cha' | 'no_retrieval', repetition: number, spec: Record<string, Spec>, base: Partial<QaLogRow> = {}) => {
    for (const [id, s] of Object.entries(spec)) {
      const tin = s.tin === undefined ? 100 : s.tin;
      const tout = s.tout === undefined ? 10 : s.tout;
      insertQaLog(db, {
        repo_id: snap.id, created_at: 0, mode: condition, condition, eval_run: run, repetition, question: `Question ${id}?`,
        retrieved: [{ chunkId: 1, path: 'A.java', start: 1, end: 9 }], sent_chunk_ids: [], dropped_chunk_ids: [], prompt: null, redactions: {},
        raw_responses: s.replies ?? (tin === null ? [] : [{ raw: '{}', tokensIn: tin, tokensOut: tout, attempts: 1 }]),
        validation: (s.claims ?? []).map((reasons, claim) => ({
          claim, ok: reasons.every((r) => r === 'ok'), citations: reasons.map((reason) => ({ path: 'A.java', start: 1, end: 2, reason })),
        })),
        output: s.error ? null : {}, refused: s.refused ? 1 : 0, refusal_reason: s.refused ?? null, error: s.error ?? null,
        provider: 'gemini', gen_model: 'gen-x', embed_model: 'embed-x', tokens_in: tin, tokens_out: tout,
        latency_ms: { retrieve: 10, generate: 100, validate: 1, total: s.total ?? 1_000 }, ...base,
      });
    }
  };
  const summary = (runs: string[], more: Partial<Parameters<typeof summarise>[0]> = {}) =>
    summarise({ db, dbFile, set: loadQuestions(file), runs, seed: 7, ...more });
  return { dir, repo, file, dbFile, db, snap, snapshot, add, summary };
}

/** A sink for main's stdout or stderr. */
function sink() {
  const s = { text: '', stream: new Writable({ write(chunk, _encoding, done) { s.text += String(chunk); done(); } }) };
  return s;
}

// F1's database: three cha runs (run 2 incomplete) and one no_retrieval run on 6 ask-path questions and 1 ownership question.
const R1 = 'eval_v1.cha.r1.20270115T100000Z.aaaaaa';
const R2 = 'eval_v1.cha.r2.20270212T100000Z.bbbbbb';
const R3 = 'eval_v1.cha.r3.20270213T100000Z.cccccc';
const NR1 = 'eval_v1.no_retrieval.r1.20270115T110000Z.dddddd';
const F1_QUESTIONS: Q[] = [
  { id: 'A1', evidence: [{ path: 'A.java', start_line: 3, end_line: 4 }] }, { id: 'A2', type: 'trace', evidence: [{ path: 'B.java', start_line: 1, end_line: 2 }] },
  { id: 'A3', type: 'explain' }, { id: 'A4', type: 'impact' }, { id: 'U1', answerable: false }, { id: 'U2', answerable: false }, { id: 'O1', type: 'ownership' },
];
function f1() {
  const f = fixture(F1_QUESTIONS);
  // Run 1: citations 5/7, claims 4/6, correct refusal 1/2, false refusal 1/4, hit 1/2; totals 1-6 s.
  f.add(R1, 'cha', 1, {
    A1: { claims: ok1(2), total: 1_000 }, A2: { claims: [['ok', 'path_not_found']], total: 2_000 }, A3: { claims: ok1(1), total: 3_000 },
    A4: { claims: [['bad_range']], refused: 'no_valid_claims', total: 4_000 }, U1: { refused: 'model_not_found', total: 5_000 }, U2: { claims: ok1(1), total: 6_000 },
  });
  // Run 2, incomplete (an error row and a missing row): citations 4/5, claims 3/4, correct 1/1, false 0/3; the error row's 90 s counts.
  f.add(R2, 'cha', 2, {
    A1: { claims: [['ok'], ['bad_range']], total: 1_000 }, A2: { claims: [['ok', 'ok']], total: 2_000 }, A3: { error: 'provider_error', total: 90_000 },
    A4: { claims: ok1(1), total: 4_000 }, U1: { refused: 'model_not_found', total: 5_000 },
  });
  // Run 3: everything valid, both unanswerable refused; totals 1.5-6.5 s.
  f.add(R3, 'cha', 3, {
    A1: { claims: ok1(2), total: 1_500 }, A2: { claims: [['ok', 'ok']], total: 2_500 }, A3: { claims: ok1(1), total: 3_500 }, A4: { claims: ok1(1), total: 4_500 },
    U1: { refused: 'model_not_found', total: 5_500 }, U2: { refused: 'model_not_found', total: 6_500 },
  });
  // no_retrieval: citations 3/5; A2 refused by the validator alone, so answered (05 metric 4); correct refusal 1/2, false 0/4.
  f.add(NR1, 'no_retrieval', 1, {
    A1: { claims: ok1(1) }, A2: { claims: [['path_not_found']], refused: 'no_valid_claims' }, A3: { claims: ok1(1) }, A4: { claims: ok1(1) },
    U1: { refused: 'model_not_found' }, U2: { claims: [['path_not_found']] },
  });
  return f;
}

describe('F1 run 1 plus the min-max over the runs (05 sections 4.1, 6.7; NFR-12, NFR-13)', () => {
  it('gives run 1, the min and max over the runs (incomplete run 2 included) and run 1\'s counts', () => {
    const s = f1().summary([R1, R2, R3, NR1]);
    const cha = s.conditions.cha!;
    expect(cha.runs).toEqual([
      { eval_run: R1, repetition: 1, errors: 0, missing: 0 }, { eval_run: R2, repetition: 2, errors: 1, missing: 1 },
      { eval_run: R3, repetition: 3, errors: 0, missing: 0 },
    ]);
    const m = cha.metrics;
    expect(m.scored).toEqual({ run1: 6, min: 4, max: 6, runs: 3 }); // the ownership question stays out
    expect(m.citation_validity).toEqual({ run1: 5 / 7, min: 5 / 7, max: 1, runs: 3 });
    expect(m.claim_validity).toEqual({ run1: 4 / 6, min: 4 / 6, max: 1, runs: 3 });
    expect(m.citation_macro).toEqual({ run1: 3.5 / 5, min: 3.5 / 5, max: 1, runs: 3 });
    expect(m.claim_macro).toEqual({ run1: 3 / 5, min: 3 / 5, max: 1, runs: 3 });
    expect(m.correct_refusal).toEqual({ run1: 0.5, min: 0.5, max: 1, runs: 3 });
    expect(m.false_refusal).toEqual({ run1: 0.25, min: 0, max: 0.25, runs: 3 });
    expect(m.hit_at_8).toEqual({ run1: 0.5, min: 0.5, max: 0.5, runs: 3 });
    expect([m.reason_path_not_found, m.reason_bad_range, m.reason_schema_invalid])
      .toEqual([{ run1: 1, min: 0, max: 1, runs: 3 }, { run1: 1, min: 0, max: 1, runs: 3 }, { run1: 0, min: 0, max: 0, runs: 3 }]);
    expect(m.latency_total_p50).toEqual({ run1: 3_000, min: 3_000, max: 4_000, runs: 3 });
    expect(m.latency_total_p95).toEqual({ run1: 6_000, min: 6_000, max: 90_000, runs: 3 }); // run 2's error row counts (05:551)
    expect(cha.counts.citations).toMatchObject({ valid: 5, total: 7 });
    expect(cha.counts.correct_refusal).toEqual({ refused: 1, of: 2, rate: 0.5 });
    expect(cha.counts.false_refusal).toEqual({ refused: 1, of: 4, rate: 0.25 });
    expect(cha.counts.hit_at_8).toEqual({ hits: 1, of: 2 });

    const nr = s.conditions.no_retrieval!;
    expect(nr.metrics.hit_at_8).toEqual({ run1: null, min: null, max: null, runs: 1 });
    expect(nr.metrics.citation_validity).toEqual({ run1: 0.6, min: 0.6, max: 0.6, runs: 1 });
    expect([nr.metrics.false_refusal!.run1, nr.metrics.validator_only_refusals!.run1]).toEqual([0, 1]);
    expect(s.differences!.citation_validity.diff).toBeCloseTo(5 / 7 - 0.6, 12);
    expect([s.differences!.correct_refusal.diff, s.differences!.false_refusal.diff, s.differences!.false_refusal.questions]).toEqual([0, 0.25, 4]);
  });

  it('prints counts next to rates, the runs with their errors, and "run 1 only" for a single run (05:1339)', () => {
    const md = summaryMarkdown(f1().summary([R1, R2, R3, NR1]));
    expect(md).toContain(`${R2} (cha, run 2): errors 1, missing 1`);
    expect(md).toMatch(/\| cha \| citation validity \(micro\) \| 0\.714 \(5\/7\) \| \[[0-9.]+, [0-9.]+\] \| 0\.714-1\.000 \(3 runs\) \|/);
    expect(md).toMatch(/\| no_retrieval \| citation validity \(micro\) \| 0\.600 \(3\/5\) \| .* \| run 1 only; run-to-run variation was not measured \|/);
    expect(md).toContain('| cha | false refusal | 0.250 (1/4) |');
    expect(md).toContain('| cha | failing citations: bad_range | 1 |  | 0-1 (3 runs) |'); // counts, not rates
    expect(md).toContain(`The min-max includes incomplete runs (${R2})`);
    expect(md).toContain('qa_log records neither'); // mode and commit are the student's check (05 section 4.1)
  });
});

describe('F2 refused before any number', () => {
  it('refuses an incomplete run 1 (05 section 6.6), as main with exit 1', () => {
    const f = f1();
    const bad = 'eval_v1.cha.r1.20270116T100000Z.eeeeee';
    f.add(bad, 'cha', 1, { A1: { claims: ok1(1) } });
    expect(() => f.summary([bad])).toThrow(expect.objectContaining({ kind: 'conflict', code: 'run_incomplete' }) as Error);
    const [out, err] = [sink(), sink()];
    expect(main(['--db', f.dbFile, '--questions', f.file, '--from-log', bad, '--seed', '1'], out.stream, err.stream)).toBe(1);
    expect(err.text).toMatch(/^final_metrics: run_incomplete: .*\n$/);
  });

  it.each([
    ['two cha runs with repetition 1', (f: ReturnType<typeof f1>) => {
      f.add('eval_v1.cha.r1.x', 'cha', 1, Object.fromEntries(['A1', 'A2', 'A3', 'A4', 'U1', 'U2'].map((id) => [id, { claims: ok1(1) }])));
      return [R1, 'eval_v1.cha.r1.x'];
    }, 'repetition 1'],
    ['a condition with only a run 2', () => [R2], 'no run 1 of cha'],
    ['another generation model', (f: ReturnType<typeof f1>) => {
      f.add('eval_v1.no_retrieval.r2.x', 'no_retrieval', 2, { A1: {} }, { gen_model: 'gen-y' });
      return [R1, NR1, 'eval_v1.no_retrieval.r2.x'];
    }, 'generation_model'],
    ['another provider', (f: ReturnType<typeof f1>) => {
      f.add('eval_v1.cha.r2.x', 'cha', 2, { A1: {} }, { provider: 'ollama' });
      return [R1, 'eval_v1.cha.r2.x'];
    }, 'provider'],
    ['another snapshot at the same SHA (another index prefix)', (f: ReturnType<typeof f1>) => {
      f.add('eval_v1.cha.r2.x', 'cha', 2, { A1: {} }, { repo_id: f.snapshot('mod/').id });
      return [R1, 'eval_v1.cha.r2.x'];
    }, 'snapshot'],
  ])('refuses %s as bad_argument', (_, runs, rule) => {
    const f = f1();
    expect(() => f.summary(runs(f))).toThrow(expect.objectContaining({ code: 'bad_argument', message: expect.stringContaining(rule) as unknown }) as Error);
  });

  it('refuses an unknown run, and a question file pinned to another commit (05 section 3.5)', () => {
    const f = f1();
    expect(() => f.summary(['nope'])).toThrow(expect.objectContaining({ code: 'unknown_eval_run' }) as Error);
    const g = fixture([{ id: 'A1' }], { sha: 'b'.repeat(40) });
    g.add('eval_v1.cha.r1.y', 'cha', 1, { A1: { claims: ok1(1) } });
    expect(() => g.summary(['eval_v1.cha.r1.y'])).toThrow(expect.objectContaining({ code: 'sha_mismatch' }) as Error);
  });

  it.each([
    ['a duplicate --from-log', ['--from-log', R1, '--from-log', R1, '--seed', '1']],
    ['no --from-log', ['--seed', '1']],
    ['a run name with a slash', ['--from-log', 'a/b', '--seed', '1']],
    ['a seed of -1', ['--from-log', R1, '--seed', '-1']],
    ['a seed of 4294967296', ['--from-log', R1, '--seed', '4294967296']],
    ['no seed', ['--from-log', R1]],
  ])('main refuses %s as bad_argument (exit 2)', (_, args) => {
    const f = f1();
    const [out, err] = [sink(), sink()];
    expect(main(['--db', f.dbFile, '--questions', f.file, ...args], out.stream, err.stream)).toBe(2);
    expect(err.text).toMatch(/^final_metrics: bad_argument: [^\n]*\n$/);
    expect(out.text).toBe('');
  });
});

describe('F3 cost per question (NFR-03; 05 metric 15, section 4.6)', () => {
  const RUN = 'eval_v1.cha.r1.20261231T235959Z.ffffff'; // started before the table's effective date
  const PRICES: Prices = { effective: '2027-01-01', source: null, read_on: null, currency: 'USD', models: { 'gen-x': { input_per_million: 1.5, output_per_million: 7.5 } } };
  function f3() {
    const f = fixture([{ id: 'C1' }, { id: 'C2' }, { id: 'C3', answerable: false }, { id: 'C4' }]);
    f.add(RUN, 'cha', 1, {
      C1: { claims: ok1(1), tin: 1_000, tout: 100 }, C2: { claims: ok1(1), tin: 2_000, tout: 0 },
      C3: { refused: 'no_context', tin: null, tout: null }, // no prompt sent: not priced (D5)
      C4: { claims: ok1(1), tin: 3_000, tout: 200, replies: [{ raw: '{}', tokensIn: 1_000, tokensOut: 100 }, { raw: '{}', tokensIn: 2_000, tokensOut: 100 }] },
    });
    return f;
  }

  it('prices each question with tokens: mean and nearest-rank p95, 6 decimals, with a warning for a run before the table', () => {
    const s = f3().summary([RUN], { prices: { table: PRICES, file: '/x/prices.json', sha256: 'e'.repeat(64) } });
    const c = s.conditions.cha!;
    // 0.00225, 0.003 and 0.006
    expect(c.metrics.cost_mean!.run1).toBeCloseTo(0.00375, 12);
    expect(c.metrics.cost_p95!.run1).toBeCloseTo(0.006, 12);
    expect(c.counts.cost_questions).toBe(3);
    expect(s.prices).toEqual({ file: 'prices.json', sha256: 'e'.repeat(64), effective: '2027-01-01', source: null, read_on: null, currency: 'USD' });
    const md = summaryMarkdown(s);
    expect(md).toMatch(/\| cha \| 3 \| 0\.003750 \| 0\.006000 \|/);
    expect(md).toContain(`run ${RUN} started on 2026-12-31, before the price table's effective date 2027-01-01`);
  });

  it('leaves cost out without --prices, and refuses a run whose generation model has no price', () => {
    const f = f3();
    const s = f.summary([RUN]);
    expect([s.conditions.cha!.metrics.cost_mean!.run1, s.conditions.cha!.metrics.cost_p95!.run1, s.prices]).toEqual([null, null, null]);
    expect(summaryMarkdown(s)).toContain('cost not computed (no --prices)');
    const other = { ...PRICES, models: { 'gen-y': { input_per_million: 1, output_per_million: 1 } } };
    expect(() => f.summary([RUN], { prices: { table: other, file: 'p.json', sha256: '' } }))
      .toThrow(expect.objectContaining({ code: 'bad_prices', message: expect.stringContaining(`no price for the generation model of run ${RUN}`) as unknown }) as Error);
  });

  it('loadPrices keeps the numbers and echoes the descriptive fields', () => {
    const file = join(root, 'prices.json');
    writeFileSync(file, JSON.stringify({ ...PRICES, source: 'https://example.test/pricing', read_on: '2027-02-15', extra: 1 }));
    expect(loadPrices(file)).toEqual({ ...PRICES, source: 'https://example.test/pricing', read_on: '2027-02-15' });
  });

  it.each([
    ['a negative price', { ...PRICES, models: { 'gen-x': { input_per_million: -1, output_per_million: 1 } } }, 'models.gen-x.input_per_million'],
    ['a missing output price', { ...PRICES, models: { 'gen-x': { input_per_million: 1 } } }, 'models.gen-x.output_per_million'],
    ['no model', { ...PRICES, models: {} }, 'models'],
    ['no effective date', { ...PRICES, effective: ' ' }, 'effective'],
    ['a file that is not an object', [1], 'one JSON object'],
  ])('loadPrices refuses %s as bad_prices, naming the field', (_, table, field) => {
    const file = join(root, 'bad-prices.json');
    writeFileSync(file, JSON.stringify(table));
    expect(() => loadPrices(file)).toThrow(expect.objectContaining({ code: 'bad_prices', message: expect.stringContaining(field) as unknown }) as Error);
  });
});

describe('F4 T16 per reply (NFR-03; 05 T16)', () => {
  const run = (k: number) => `eval_v1.cha.r1.2027011${k}T100000Z.t16000`;
  const f = () => fixture([{ id: 'A1' }, { id: 'A2' }]);

  it('checks each reply, not the summed row: 11,000 and 11,500 in one row and exactly 12,000 are within', () => {
    const g = f();
    g.add(run(1), 'cha', 1, {
      A1: { claims: ok1(1), tin: 22_500, replies: [{ raw: '{}', tokensIn: 11_000 }, { raw: '{}', tokensIn: 11_500 }] },
      A2: { claims: ok1(1), tin: 12_000, replies: [{ raw: '{}', tokensIn: 12_000 }] },
    });
    const s = g.summary([run(1)]);
    expect(s.conditions.cha!.replies).toEqual({ counted: 3, within: 3, over: 0, unknown: 0, max_tokens_in: 12_000 });
    expect(s.targets.T16).toMatchObject({ status: 'met', reason: null });
  });

  it('misses on one reply of 12,001; is not run with a reply without a count, or with no reply at all', () => {
    const g = f();
    g.add(run(2), 'cha', 1, { A1: { claims: ok1(1), tin: 12_001 }, A2: { claims: ok1(1) } });
    g.add(run(3), 'cha', 1, { A1: { claims: ok1(1), replies: [{ raw: '{}' }] }, A2: { claims: ok1(1), tin: 5_000 } });
    g.add(run(4), 'cha', 1, { A1: { refused: 'no_context', tin: null }, A2: { refused: 'no_context', tin: null } });
    expect(g.summary([run(2)]).targets.T16).toMatchObject({ status: 'missed' });
    const s3 = g.summary([run(3)]);
    expect(s3.conditions.cha!.replies).toEqual({ counted: 1, within: 1, over: 0, unknown: 1, max_tokens_in: 5_000 });
    expect(s3.targets.T16).toMatchObject({ status: 'not_run', reason: '1 of 2 replies have no token count' });
    expect(g.summary([run(4)]).targets.T16).toMatchObject({ status: 'not_run', reason: 'no generation reply' });
  });

  it('reports no_retrieval\'s replies too, and states the fixed 12,000 in the Markdown', () => {
    const s = f1().summary([R1, NR1]);
    expect(s.conditions.no_retrieval!.replies).toEqual({ counted: 6, within: 6, over: 0, unknown: 0, max_tokens_in: 100 });
    expect(summaryMarkdown(s)).toContain('no_retrieval, run 1: 6 of 6 replies within 12,000 prompt tokens');
  });
});

describe('F5 T14 latency (NFR-01; 05 metric 14)', () => {
  it('meets at p50 10 s and p95 30 s (nearest rank), misses at 30,001 ms; a later run changes only the min-max', () => {
    const f = fixture([{ id: 'A1' }, { id: 'A2' }]);
    f.add('eval_v1.cha.r1.a', 'cha', 1, { A1: { claims: ok1(1), total: 10_000 }, A2: { claims: ok1(1), total: 30_000 } });
    f.add('eval_v1.cha.r1.b', 'cha', 1, { A1: { claims: ok1(1), total: 10_000 }, A2: { claims: ok1(1), total: 30_001 } });
    f.add('eval_v1.cha.r2.a', 'cha', 2, { A1: { claims: ok1(1), total: 20_000 }, A2: { claims: ok1(1), total: 50_000 } });
    const met = f.summary(['eval_v1.cha.r1.a', 'eval_v1.cha.r2.a']);
    expect(met.targets.T14).toMatchObject({ status: 'met', values: { p50_ms: 10_000, p95_ms: 30_000 } });
    expect(met.conditions.cha!.metrics.latency_total_p95).toEqual({ run1: 30_000, min: 30_000, max: 50_000, runs: 2 });
    expect(f.summary(['eval_v1.cha.r1.b']).targets.T14).toMatchObject({ status: 'missed' });
  });
});

describe('F6 indexing table and T15 (NFR-02; 05 metric 16, Table 19)', () => {
  const STAGE_MS = { inventory: 1_000, chunk: 2_000, mine: 3_000, analysis: 500, embed: 60_000 };
  const RUN = 'eval_v1.cha.r1.idx';
  function f6() {
    const f = fixture([{ id: 'A1' }]);
    f.add(RUN, 'cha', 1, { A1: { claims: ok1(1) } });
    const stats = (o: object, updatedAt = 71_000) => setStats(f.db, f.snap.id, {
      stage_ms: STAGE_MS, files: 10, files_skipped: { binary: 1, too_large: 2 }, files_chunked: 7, chunks: { symbol: 100, window: 20 },
      embedding_calls: 3, embedded: 120, ...o,
    }, [], updatedAt);
    return { ...f, stats };
  }

  it('lists stage times, the total, the limiting stage, wall time and counts; met within 30 minutes', () => {
    const f = f6();
    f.stats({});
    const s = f.summary([RUN]);
    expect(s.indexing).toEqual([{
      no: 1, db: 'final.sqlite', snapshot: f.snap.id, sha: SHA, status: 'indexing', index_prefix: '', evaluated: true, stage_ms: STAGE_MS,
      total_ms: 66_500, limiting_stage: 'embed', wall_ms: 70_000, files: 10, files_skipped: 3, files_chunked: 7, chunks: 120,
      embedding_calls: 3, embedded: 120, resumed: false,
    }]);
    expect(s.targets.T15).toMatchObject({ status: 'met', values: { total_ms: 66_500, wall_ms: 70_000 } });
    expect(summaryMarkdown(s)).toContain('inventory 1.0; chunk 2.0; mine 3.0; analysis 0.5; embed 60.0');
  });

  it('after a resumed index: met on the wall time, missed on the stage total, else not run with both bounds (D6)', () => {
    const f = f6();
    f.stats({ embedding_calls: 2 }); // 2 < ceil(120 / 50): the embed stage covers the last run only
    const s = f.summary([RUN]);
    expect([s.indexing[0]!.resumed, s.targets.T15.status]).toEqual([true, 'met']);
    f.stats({ embedding_calls: 2 }, 1_000 + 3_000_000);
    expect(f.summary([RUN]).targets.T15).toMatchObject({ status: 'not_run', reason: expect.stringMatching(/resumed.*66\.5 s.*3000\.0 s/) as unknown });
    f.stats({ embedding_calls: 2, stage_ms: { ...STAGE_MS, embed: 1_800_000 } }, 1_000 + 3_000_000);
    expect(f.summary([RUN]).targets.T15).toMatchObject({ status: 'missed', reason: expect.stringContaining('embed') as unknown });
  });

  it('an undetected resume (a run cancelled before its embed): over 30 minutes of wall time is not run with both bounds, not met (05 4.6)', () => {
    const f = f6();
    f.stats({}, 1_000 + 3_000_000); // a full embed's 3 calls, so not detected; 50 minutes from first start to ready
    const s = f.summary([RUN]);
    expect([s.indexing[0]!.resumed, s.targets.T15.status]).toEqual([false, 'not_run']);
    expect(s.targets.T15.reason).toMatch(/66\.5 s.*3000\.0 s/);
  });

  it('misses over 30 minutes naming the limiting stage; not run without stage times', () => {
    const f = f6();
    f.stats({ stage_ms: { ...STAGE_MS, mine: 2_000_000 } }, 3_000_000);
    expect(f.summary([RUN]).targets.T15).toMatchObject({ status: 'missed', reason: 'limiting stage: mine' });
    setStats(f.db, f.snap.id, { files: 10 }, [], 2_000);
    expect(f.summary([RUN]).targets.T15).toMatchObject({ status: 'not_run', reason: 'no stage durations recorded' });
  });

  it('main lists every snapshot of --index files once, numbered, never evaluated', () => {
    const f = f6();
    f.stats({});
    const other = fixture([{ id: 'X' }]);
    const [out, err] = [sink(), sink()];
    const outFile = join(f.dir, 'summary.json');
    expect(main(['--db', f.dbFile, '--questions', f.file, '--from-log', RUN, '--seed', '3', '--index', other.dbFile, '--index', other.dbFile,
      '--index', f.dbFile, '--out', outFile], out.stream, err.stream)).toBe(0);
    const s = JSON.parse(readFileSync(outFile, 'utf8')) as ReturnType<typeof summarise>;
    expect(s.indexing.map((r) => [r.no, r.db, r.evaluated])).toEqual([[1, 'final.sqlite', true], [2, 'final.sqlite', false]]);
  });

  it('main opens --db and --index read only: each file and its uncheckpointed WAL stay byte-identical (PR #94 review)', () => {
    const f = f6();
    f.db.exec('PRAGMA wal_autocheckpoint = 0'); // f.db stays open, so every write so far is still in the WAL
    f.stats({});
    const copies = ['a.sqlite', 'b.sqlite'].map((n) => join(f.dir, n));
    for (const c of copies) for (const s of ['', '-wal']) copyFileSync(f.dbFile + s, c + s); // no -shm, as a crash leaves it
    const bytes = () => copies.flatMap((c) => [c, `${c}-wal`].map((x) => sha256(readFileSync(x))));
    const before = bytes();
    const [out, err] = [sink(), sink()];
    expect(main(['--db', copies[0]!, '--questions', f.file, '--from-log', RUN, '--seed', '3', '--index', copies[1]!], out.stream, err.stream), err.text).toBe(0);
    expect(bytes()).toEqual(before); // a read-write close would have checkpointed each WAL into its file and deleted it
  });
});

describe('F7 statuses at the boundaries (05 sections 9.1, 9.2)', () => {
  const ANSWERABLE = Array.from({ length: 10 }, (_, i) => `A${i}`);
  const UNANSWERABLE = ['U1', 'U2', 'U3', 'U4', 'U5'];
  function rows(falseRefusals: number, refusedU: number, extraBad: number): Record<string, Spec> {
    return Object.fromEntries([
      ...ANSWERABLE.map((id, i): [string, Spec] => [id, i < falseRefusals
        ? (i < extraBad ? { claims: [['bad_range']], refused: 'no_valid_claims' } : { refused: 'no_context', tin: null })
        : { claims: ok1(1) }]),
      ...UNANSWERABLE.map((id, i): [string, Spec] => [id, i < refusedU ? { refused: 'model_not_found' } : {}]),
    ]);
  }
  const qs = (withU = true) => [...ANSWERABLE.map((id) => ({ id })), ...(withU ? UNANSWERABLE.map((id) => ({ id, answerable: false })) : [])];

  it('meets at 9 of 10 citations, 4 of 5 refusals and 1 of 10 false refusals; misses just past each', () => {
    const f = fixture(qs());
    f.add('eval_v1.cha.r1.met', 'cha', 1, rows(1, 4, 1)); // citations 9/10, CRR 4/5, FRR 1/10
    f.add('eval_v1.cha.r1.miss', 'cha', 1, rows(2, 3, 1)); // citations 8/9, CRR 3/5, FRR 2/10
    const met = f.summary(['eval_v1.cha.r1.met']).targets;
    expect([met.T4.status, met.T7.status, met.T8.status]).toEqual(['met', 'met', 'met']);
    expect(met.T4).toMatchObject({ values: { rate: 0.9, valid: 9, total: 10 }, value: '0.900 (9/10)' });
    const missed = f.summary(['eval_v1.cha.r1.miss']).targets;
    expect([missed.T4.status, missed.T7.status, missed.T8.status]).toEqual(['missed', 'missed', 'missed']);
  });

  it('is not run without scored unanswerable questions, outside the evaluation set, or without a cha run', () => {
    const noU = fixture(qs(false));
    noU.add('eval_v1.cha.r1.nou', 'cha', 1, rows(1, 0, 1));
    expect(noU.summary(['eval_v1.cha.r1.nou']).targets.T7).toMatchObject({ status: 'not_run', reason: 'no scored unanswerable question' });

    const dev = fixture(qs(), { name: 'dev_v1.jsonl' });
    dev.add('dev_v1.cha.r1.x', 'cha', 1, rows(1, 4, 1));
    dev.add('dev_v1.no_retrieval.r1.x', 'no_retrieval', 1, rows(1, 4, 1));
    const t = dev.summary(['dev_v1.cha.r1.x']).targets;
    expect(Object.values(t).map((x) => x.status)).toEqual(Array(6).fill('not_run'));
    expect(t.T4.reason).toMatch(/^not the evaluation set/);
    expect(Object.values(dev.summary(['dev_v1.no_retrieval.r1.x']).targets).map((x) => x.reason)).toEqual(Array(6).fill(expect.stringMatching(/^not the evaluation set/)));

    const nr = fixture(qs());
    nr.add('eval_v1.no_retrieval.r1.x', 'no_retrieval', 1, rows(1, 4, 1));
    expect(Object.values(nr.summary(['eval_v1.no_retrieval.r1.x']).targets).map((x) => x.reason)).toEqual(Array(6).fill('no run of condition cha'));
  });
});

describe('F8 bootstrap intervals over questions (05 sections 4.7, 6.7)', () => {
  it('is [1, 1] when every citation is valid and every unanswerable question refused', () => {
    const f = fixture([{ id: 'A1' }, { id: 'A2' }, { id: 'U1', answerable: false }, { id: 'U2', answerable: false }]);
    f.add('eval_v1.cha.r1.all', 'cha', 1, { A1: { claims: ok1(1) }, A2: { claims: [['ok', 'ok']] }, U1: { refused: 'model_not_found' }, U2: { refused: 'model_not_found' } });
    const s = f.summary(['eval_v1.cha.r1.all']);
    expect(s.conditions.cha!.intervals.citation_validity).toEqual({ lo: 1, hi: 1 });
    expect(s.conditions.cha!.intervals.correct_refusal).toEqual({ lo: 1, hi: 1 });
    expect(s.conditions.cha!.intervals.hit_at_8).toEqual({ lo: null, hi: null }); // no gold span
  });

  it('is reproducible from the recorded seed, brackets each run-1 rate, and uses study_analysis\'s bootstrap', () => {
    const f = f1();
    const s = f.summary([R1, NR1]);
    expect(f.summary([R1, NR1])).toEqual(s);
    expect(s.bootstrap).toEqual({ seed: 7, resamples: 10_000 });
    for (const c of ['cha', 'no_retrieval'] as const) {
      for (const k of ['citation_validity', 'correct_refusal', 'false_refusal'] as const) {
        const { lo, hi } = s.conditions[c]!.intervals[k];
        const rate = s.conditions[c]!.metrics[k]!.run1!;
        expect(lo! <= rate && rate <= hi!).toBe(true);
      }
    }
    // no_retrieval's validator-only refusal is an answer in the interval too (05 metric 4), so FRR's interval is [0, 0].
    expect(s.conditions.no_retrieval!.intervals.false_refusal).toEqual({ lo: 0, hi: 0 });
    for (const k of ['citation_validity', 'correct_refusal', 'false_refusal'] as const) {
      const d = s.differences![k];
      expect(d.lo! <= d.diff! && d.diff! <= d.hi!).toBe(true);
    }
    const scored = computeResults(f.db, R1, loadQuestions(f.file)).metrics.questions.filter((q) => q.status === 'answered' || q.status === 'refused');
    const ratio = (ix: number[]) => {
      const [v, t] = ix.reduce(([a, b], i) => [a + scored[i]!.citations!.valid, b + scored[i]!.citations!.total], [0, 0]);
      return t > 0 ? v / t : null;
    };
    expect(studyBootstrap).toBe(bootstrap); // one helper for the study's intervals (05 section 6.3) and these (6.7)
    expect(s.conditions.cha!.intervals.citation_validity).toEqual(bootstrap(scored.map((_, i) => i), ratio, 10_000, 7));
  });
});

describe('F9 main end to end', () => {
  it('prints the sections with aggregates only, writes the JSON once, and refuses an --out inside the repository', () => {
    const f = f1();
    const args = ['--db', f.dbFile, '--questions', f.file, '--from-log', R1, '--from-log', R2, '--from-log', R3, '--from-log', NR1, '--seed', '7'];
    const outFile = join(f.dir, 'summary.json');
    const [out, err] = [sink(), sink()];
    expect(main([...args, '--out', outFile], out.stream, err.stream)).toBe(0);
    for (const h of ['## Final system metrics', '### Runs', '### Table A', '### Differences', '### Table 17', '### Table 18', '### T16', '### Table 19', '### Targets']) {
      expect(out.text).toContain(h);
    }
    expect(out.text).toContain('final.sqlite');
    expect(out.text).not.toContain('Question A1?');
    expect(out.text).not.toContain(f.repo);
    expect(err.text).toBe('');
    const written = readFileSync(outFile, 'utf8');
    expect(JSON.parse(written)).toEqual(JSON.parse(JSON.stringify(f.summary([R1, R2, R3, NR1]))));

    const again = [sink(), sink()];
    expect(main([...args, '--out', outFile], again[0]!.stream, again[1]!.stream)).toBe(2);
    expect(again[1]!.text).toMatch(/^final_metrics: file_exists: [^\n]*\n$/);
    expect(readFileSync(outFile, 'utf8')).toBe(written);

    const inside = join(f.repo, 'summary.json');
    const e = [sink(), sink()];
    expect(main([...args, '--out', inside], e[0]!.stream, e[1]!.stream)).toBe(2);
    expect(e[1]!.text).toMatch(/^final_metrics: bad_argument: .*evaluation repository[^\n]*\n$/);
    expect(existsSync(inside)).toBe(false);

    const link = join(f.dir, 'link'); // a link (a junction on Windows) to the repository: refused as the repository itself
    symlinkSync(f.repo, link, process.platform === 'win32' ? 'junction' : 'dir');
    const l = [sink(), sink()];
    const code = main([...args, '--out', join(link, 'summary.json')], l[0]!.stream, l[1]!.stream);
    expect(code, l[1]!.text).toBe(2);
    expect(l[1]!.text).toMatch(/^final_metrics: bad_argument: .*evaluation repository[^\n]*\n$/);
    expect(existsSync(inside)).toBe(false);
  });

  it.each([
    ['--out in a missing folder', (d: string) => ['--out', join(d, 'nope', 's.json')]],
    ['--out with a .txt name', (d: string) => ['--out', join(d, 's.txt')]],
    ['an unknown flag', () => ['--verbose']],
    ['a --db that is not a file', (d: string) => ['--db', d]],
  ])('refuses %s with exit 2 and one error line', (_, extra) => {
    const f = f1();
    const [out, err] = [sink(), sink()];
    expect(main(['--db', f.dbFile, '--questions', f.file, '--from-log', R1, '--seed', '1', ...extra(f.dir)], out.stream, err.stream)).toBe(2);
    expect(err.text).toMatch(/^final_metrics: bad_argument: [^\n]*\n$/);
  });

  it('--help prints the usage and exits 0', () => {
    const [out, err] = [sink(), sink()];
    expect(main(['--help'], out.stream, err.stream)).toBe(0);
    expect(out.text).toMatch(/^usage: node .*final_metrics\.js --db/);
  });
});

describe('F10 no other tool\'s main inside the bundle (04 Week 4 notes; esbuild.mjs)', () => {
  it('imports nothing from study_analysis, study_chat, study_session or repo_tools', () => {
    const src = readFileSync(join('eval', 'final_metrics.ts'), 'utf8');
    expect(src).not.toMatch(/from '\.\/(study_analysis|study_chat|study_session|repo_tools)'/);
    expect(src).toMatch(/from '\.\/run_eval'/); // positive control: the pattern sees this file's imports
  });
});
