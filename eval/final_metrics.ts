// CHA-50 (07 CHA-50; 05 sections 4.1, 4.2 metrics 1-5 and 14-16, 4.6, 6.7, 9.1-9.2): the final system metrics for the
// evaluation report, from qa_log and the repos rows alone: run 1 plus the min-max over the runs of each condition, bootstrap
// intervals over questions (and paired cha minus no_retrieval differences), cost per question from a price table the student
// supplies, prompts within 12,000 tokens (T16), indexing durations, and T4, T7, T8, T14, T15 and T16 marked met, missed or not
// run. Every per-run number comes from run_eval's computeResults. No model call, no key, no git. Aggregates only: no question,
// answer, model text or path. Not bundled into dist/; run it from a one-off bundle:
//   npx esbuild eval/final_metrics.ts --bundle --platform=node --format=cjs --outfile=<tmp>/final_metrics.js
//   node <tmp>/final_metrics.js --db <eval.sqlite> --questions <set.jsonl> --from-log <eval_run> [--from-log <eval_run>]...
//        --seed <n> [--prices <prices.json>] [--index <other.sqlite>]... [--out <summary.json>]
// prices.json: {"effective": "YYYY-MM-DD", "source": "...", "read_on": "...", "currency": "USD",
//               "models": {"<qa_log.gen_model>": {"input_per_million": n, "output_per_million": n}}}
// Never import study_analysis, study_chat, study_session or repo_tools here: their main would run inside this bundle.
import { lstatSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { ChaError, exitCode } from '../src/core/config';
import { embedLimits } from '../src/core/embed';
import { inside, realish } from '../src/core/pack';
import { evalRunRows, getSnapshot, listSnapshots, open, type Database } from '../src/core/store';
import { bootstrap, checkSha, computeResults, loadQuestions, percentile, type QuestionResult, type QuestionSet, type Results } from './run_eval';
import { errorLine, plain, sha256, studyArgs } from './study_protocol';

type Status = 'met' | 'missed' | 'not_run';
type Run = Omit<Results, 'run'>;
export interface Prices { effective: string; source: string | null; read_on: string | null; currency: string | null;
  models: Record<string, { input_per_million: number; output_per_million: number }> }
export interface Across { run1: number | null; min: number | null; max: number | null; runs: number }
export interface Interval { lo: number | null; hi: number | null }
export interface Replies { counted: number; within: number; over: number; unknown: number; max_tokens_in: number | null }
export interface IndexRow {
  no: number; db: string; snapshot: number; sha: string; status: string; index_prefix: string; evaluated: boolean;
  stage_ms: Record<string, number> | null; total_ms: number | null; limiting_stage: string | null; wall_ms: number;
  files: number | null; files_skipped: number | null; files_chunked: number | null; chunks: number | null;
  embedding_calls: number | null; embedded: number | null; resumed: boolean;
}
export interface Target { value: string; values: Record<string, number | null>; target: string; status: Status; reason: string | null }
const TARGETS = {
  T4: 'citation validity >= 0.90', T7: 'correct refusal >= 0.80', T8: 'false refusal <= 0.10', T14: 'p50 <= 10 s and p95 <= 30 s',
  T15: 'indexing <= 30 min', T16: 'every prompt <= 12,000 tokens',
} as const;
type TargetId = keyof typeof TARGETS;

const RESAMPLES = 10_000; // as protocol.json's bootstrap_resamples
const BUDGET = 12_000; // 05 T16: cha.maxInputTokens' default; qa_log does not record a run's CHA_MAX_INPUT_TOKENS
const T15_MS = 1_800_000;
const EPS = 1e-9; // targets compare decimal margins with binary floats (as study_analysis.ts)
const RUN_NAME = /^[A-Za-z0-9._-]{1,128}$/; // as cha.ts
const MB = 1_048_576;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ratio = (n: number, of: number) => (of > 0 ? n / of : null);
const mean = (xs: number[]) => ratio(sum(xs), xs.length);
const bad = (message: string) => new ChaError('invalid', 'bad_argument', message);
const scored = (q: QuestionResult) => q.status === 'answered' || q.status === 'refused';

/** 05 section 4.2's rates as ratios of sums over scored questions; `refused` as computeResults' status (metric 4's exception). */
interface Rate { keep: (q: QuestionResult) => boolean; num: (q: QuestionResult) => number; den: (q: QuestionResult) => number }
const refused = (q: QuestionResult) => (q.status === 'refused' ? 1 : 0);
const one = () => 1;
const RATES = {
  citation_validity: { keep: () => true, num: (q) => q.citations?.valid ?? 0, den: (q) => q.citations?.total ?? 0 },
  correct_refusal: { keep: (q) => !q.answerable, num: refused, den: one },
  false_refusal: { keep: (q) => q.answerable, num: refused, den: one },
  hit_at_8: { keep: (q) => q.hit_at_8 !== null, num: (q) => (q.hit_at_8?.fused ? 1 : 0), den: one },
} satisfies Record<string, Rate>;
type Paired = Exclude<keyof typeof RATES, 'hit_at_8'>;
const rateOf = (m: Rate, qs: QuestionResult[], ix: number[]) => ratio(sum(ix.map((i) => m.num(qs[i]!))), sum(ix.map((i) => m.den(qs[i]!))));
const indexes = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Each row's replies (answer.ts pushes one per generation attempt): only `tokensIn` is read, never the raw text. */
function replies(db: Database, run: string): Replies {
  const entries = evalRunRows(db, run).flatMap((r) => JSON.parse(r.raw_responses) as { tokensIn?: unknown }[]);
  const counted = entries.flatMap((e) => (typeof e.tokensIn === 'number' ? [e.tokensIn] : []));
  const over = counted.filter((n) => n > BUDGET).length;
  return { counted: counted.length, within: counted.length - over, over, unknown: entries.length - counted.length,
    max_tokens_in: counted.length > 0 ? Math.max(...counted) : null };
}

/** 05 metric 15 per question with tokens (D5): thinking tokens are in tokens_out and priced as output. Null without a price. */
function costs(r: Run, price: Prices['models'][string] | undefined): number[] | null {
  if (!price) return null;
  return r.metrics.questions.flatMap((q) => (q.tokens_in === null ? []
    : [(q.tokens_in * price.input_per_million + (q.tokens_out ?? 0) * price.output_per_million) / 1e6]));
}

/** One run's row of the per-run table; every value an accessor over computeResults' output. */
function values(r: Run, price: Prices['models'][string] | undefined): Record<string, number | null> {
  const a = r.metrics.aggregates;
  const cv = a.citation_validity;
  const hit = a.retrieval_hit_at_8.fused;
  const c = costs(r, price);
  return {
    scored: a.scored, citation_validity: cv.citation_micro.rate, citation_macro: cv.citation_macro.rate, claim_validity: cv.claim_micro.rate,
    claim_macro: cv.claim_macro.rate, correct_refusal: a.correct_refusal.rate, false_refusal: a.false_refusal.rate,
    validator_only_refusals: a.validator_only_refusals, hit_at_8: ratio(hit.hits, hit.of),
    ...Object.fromEntries(Object.entries(cv.by_reason).map(([k, n]) => [`reason_${k}`, n])),
    ...Object.fromEntries(Object.entries(r.timing.aggregates).flatMap(([k, p]) => [[`latency_${k}_p50`, p.p50], [`latency_${k}_p95`, p.p95]])),
    tokens_in_mean: a.tokens.in_mean, tokens_out_mean: a.tokens.out_mean,
    cost_mean: c && mean(c), cost_p95: c && percentile(c, 95),
  };
}

function across(xs: (number | null)[]): Across {
  const known = xs.filter((x): x is number => x !== null);
  return { run1: xs[0] ?? null, min: known.length > 0 ? Math.min(...known) : null, max: known.length > 0 ? Math.max(...known) : null, runs: xs.length };
}

interface Stats {
  stage_ms?: Record<string, number>; files?: number; files_skipped?: Record<string, number>; files_chunked?: number;
  chunks?: { symbol: number; window: number }; embedding_calls?: number; embedded?: number;
}
/**
 * 05 metric 16 for every snapshot of one database file. A resumed index (ingest.ts resets stats per run; a resumed embed starts
 * at the embedded count) has fewer embedding calls than a full embed's ceil(embedded / batch). ponytail: detects a resumed embed
 * only (a run cancelled before its embed leaves no trace, so T15 trusts the stage total only for Missed); a stats history per
 * run is the upgrade.
 */
function indexRows(db: Database, no: number, file: string, evaluated?: number): IndexRow[] {
  return listSnapshots(db).map((s) => {
    const st = JSON.parse(s.stats) as Stats;
    const stage = st.stage_ms ?? null;
    const calls = st.embedding_calls ?? null;
    const embedded = st.embedded ?? null;
    return {
      no, db: basename(file), snapshot: s.id, sha: s.sha, status: s.status, index_prefix: s.index_prefix, evaluated: s.id === evaluated,
      stage_ms: stage, total_ms: stage && sum(Object.values(stage)),
      limiting_stage: stage && (Object.entries(stage).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null), wall_ms: s.updated_at - s.created_at,
      files: st.files ?? null, files_skipped: st.files_skipped ? sum(Object.values(st.files_skipped)) : null, files_chunked: st.files_chunked ?? null,
      chunks: st.chunks ? st.chunks.symbol + st.chunks.window : null, embedding_calls: calls, embedded,
      resumed: calls !== null && embedded !== null && calls < Math.ceil(embedded / embedLimits.batch),
    };
  });
}

const f3 = (x: number | null) => (x === null ? 'n/a' : x.toFixed(3));
const sec = (ms: number | null) => (ms === null ? 'n/a' : (ms / 1000).toFixed(1));
const money = (x: number | null) => (x === null ? 'n/a' : x.toFixed(6));

interface ConditionSummary {
  runs: { eval_run: string; repetition: number; errors: number; missing: number }[];
  metrics: Record<string, Across>;
  counts: { citations: { valid: number; total: number }; claims: { valid: number; total: number }; macro_questions: number;
    correct_refusal: { refused: number; of: number; rate: number | null }; false_refusal: { refused: number; of: number; rate: number | null };
    hit_at_8: { hits: number; of: number }; cost_questions: number | null };
  intervals: Record<keyof typeof RATES, Interval>;
  replies: Replies;
}
export interface Summary {
  questions_file: string; questions_sha256: string; set: string; db: string; snapshot: number; snapshot_sha: string;
  provider: string | null; generation_model: string | null; embedding_model: string | null;
  bootstrap: { seed: number; resamples: number };
  prices: (Omit<Prices, 'models'> & { file: string; sha256: string }) | null;
  warnings: string[];
  conditions: Record<string, ConditionSummary>;
  differences: Record<Paired, Interval & { diff: number | null; questions: number }> | null; // cha minus no_retrieval, run 1
  indexing: IndexRow[];
  targets: Record<TargetId, Target>;
}

/** 05 section 9.2 statuses (decision D2: run 1 of condition cha decides; the min-max is printed beside it). */
function targets(stem: string, cha: { run: Run; replies: Replies } | undefined, ix: IndexRow): Record<TargetId, Target> {
  const t = (id: TargetId, values: Target['values'], value: string, status: Status, reason: string | null = null): Target =>
    ({ value, values, target: TARGETS[id], status, reason });
  const all = (reason: string) => Object.fromEntries((Object.keys(TARGETS) as TargetId[]).map((id) => [id, t(id, {}, '', 'not_run', reason)])) as Record<TargetId, Target>;
  if (!/^eval_v\d+$/.test(stem)) return all('not the evaluation set: development and other sets are never headline results (05 section 10, rule 6)');
  if (!cha) return all('no run of condition cha');
  const a = cha.run.metrics.aggregates;
  const rate = (id: TargetId, c: { rate: number | null }, n: number, of: number, ok: (x: number) => boolean, none: string, names: [string, string]) =>
    t(id, { rate: c.rate, [names[0]]: n, [names[1]]: of }, `${f3(c.rate)} (${n}/${of})`, c.rate === null ? 'not_run' : ok(c.rate) ? 'met' : 'missed', c.rate === null ? none : null);
  const cm = a.citation_validity.citation_micro;
  const { p50, p95 } = cha.run.timing.aggregates.total;
  const r = cha.replies;
  const total = ix.total_ms;
  // 05 4.6, resumed index: the stage times cover the last run only, and a run cancelled before its embed is not detected
  // (indexRows). So the stage total alone decides only Missed; Met needs the wall time (first start to ready) within 30
  // minutes; otherwise the time outside every stage may be an earlier run, so Not run with both bounds.
  const bounds = `lower bound ${sec(total)} s, upper bound (wall time) ${sec(ix.wall_ms)} s`;
  const t15: [Status, string | null] = total === null ? ['not_run', 'no stage durations recorded']
    : total > T15_MS ? ['missed', `limiting stage: ${ix.limiting_stage}${ix.resumed ? ' (index resumed: the stage times are a lower bound)' : ''}`]
      : ix.wall_ms <= T15_MS ? ['met', ix.resumed ? 'index resumed: met on the wall time, an upper bound' : null]
        : ['not_run', `${ix.resumed ? 'index resumed: the stage times cover the last run only'
          : 'wall time over 30 minutes: the stage times may cover only the last run of a resumed index'}; ${bounds}`];
  const replies = r.counted + r.unknown;
  const t16: [Status, string | null] = r.over > 0 ? ['missed', null] : replies === 0 ? ['not_run', 'no generation reply']
    : r.unknown > 0 ? ['not_run', `${r.unknown} of ${replies} replies have no token count`] : ['met', null];
  return {
    T4: rate('T4', cm, cm.valid, cm.total, (x) => x >= 0.9 - EPS, 'no citation in run 1', ['valid', 'total']),
    T7: rate('T7', a.correct_refusal, a.correct_refusal.refused, a.correct_refusal.of, (x) => x >= 0.8 - EPS, 'no scored unanswerable question', ['refused', 'of']),
    T8: rate('T8', a.false_refusal, a.false_refusal.refused, a.false_refusal.of, (x) => x <= 0.1 + EPS, 'no scored answerable question', ['refused', 'of']),
    T14: t('T14', { p50_ms: p50, p95_ms: p95 }, `p50 ${sec(p50)} s, p95 ${sec(p95)} s`, p50 === null || p95 === null ? 'not_run'
      : p50 <= 10_000 && p95 <= 30_000 ? 'met' : 'missed', p50 === null ? 'no latency recorded' : null),
    T15: t('T15', { total_ms: total, wall_ms: ix.wall_ms }, `total ${sec(total)} s, wall ${sec(ix.wall_ms)} s`, ...t15),
    T16: t('T16', { ...r }, `${r.within} of ${r.counted} replies within (${r.over} over, ${r.unknown} without a count)`, ...t16),
  };
}

/**
 * The summary of `runs` (eval_run ids of one database): every run on one snapshot, provider and pair of models (never pooled,
 * 05 section 10, rule 4); per condition one run per repetition, with a run 1 that is complete (graded runs are, 05 section 6.6).
 * Runs 2-3 may be incomplete: their errors and missing rows are shown, never dropped (05:399).
 */
export function summarise(o: { db: Database; dbFile: string; set: QuestionSet; runs: string[]; seed: number;
  prices?: { table: Prices; file: string; sha256: string }; index?: { db: Database; file: string }[] }): Summary {
  if (o.runs.length === 0) throw bad('Name at least one eval run.');
  const runs = o.runs.map((id) => {
    const r = computeResults(o.db, id, o.set);
    const c = r.metrics.config;
    return { id, r, key: { snapshot: evalRunRows(o.db, id)[0]!.repo_id, provider: c.provider, generation_model: c.generation_model, embedding_model: c.embedding_model } };
  });
  const first = runs[0]!;
  for (const x of runs) {
    for (const [field, v] of Object.entries(x.key)) {
      const w = first.key[field as keyof typeof first.key];
      if (v !== w) throw bad(`Eval runs ${first.id} and ${x.id} differ in ${field} (${w} and ${v}): runs are never pooled (05 section 10, rule 4).`);
    }
  }
  const snapshot = getSnapshot(o.db, first.key.snapshot);
  checkSha(o.set, snapshot);
  const conditions = new Map<string, typeof runs>();
  for (const x of runs) conditions.set(x.r.metrics.config.condition, [...(conditions.get(x.r.metrics.config.condition) ?? []), x]);
  for (const [c, xs] of conditions) {
    xs.sort((x, y) => x.r.metrics.config.repetition - y.r.metrics.config.repetition);
    const reps = xs.map((x) => x.r.metrics.config.repetition);
    const twice = reps.find((n, i) => reps.indexOf(n) !== i);
    if (twice !== undefined) throw bad(`Two runs of ${c} have repetition ${twice}: pass only the reported one.`);
    if (reps[0] !== 1) throw bad(`There is no run 1 of ${c}: each condition is reported as run 1 plus the min-max (05 section 4.1).`);
    if (!xs[0]!.r.complete) {
      throw new ChaError('conflict', 'run_incomplete', `Eval run ${xs[0]!.id} has an error or a missing row: run 1 is the graded run and must be complete (05 section 6.6).`);
    }
  }
  const warnings: string[] = [];
  const price = (x: (typeof runs)[number]) => {
    if (!o.prices) return undefined;
    const model = x.r.metrics.config.generation_model;
    if (model === null || !Object.hasOwn(o.prices.table.models, model)) {
      throw new ChaError('invalid', 'bad_prices', `${basename(o.prices.file)}: no price for the generation model of run ${x.id}.`);
    }
    const day = /\.(\d{4})(\d{2})(\d{2})T\d{6}Z\./.exec(x.id); // cha eval's ids carry their UTC start (05:313)
    const started = day && `${day[1]}-${day[2]}-${day[3]}`;
    if (started && /^\d{4}-\d{2}-\d{2}$/.test(o.prices.table.effective) && started < o.prices.table.effective) {
      warnings.push(`run ${x.id} started on ${started}, before the price table's effective date ${o.prices.table.effective} (05 section 4.6).`);
    }
    return o.prices.table.models[model];
  };
  const ci = (m: Rate, qs: QuestionResult[]) => bootstrap(indexes(qs.length), (ix) => rateOf(m, qs, ix), RESAMPLES, o.seed);
  const summaries: Record<string, ConditionSummary> = {};
  const firstRuns: Record<string, Run> = {};
  for (const [c, xs] of conditions) {
    const vals = xs.map((x) => values(x.r, price(x)));
    const run1 = xs[0]!.r;
    const a = run1.metrics.aggregates;
    const qs = run1.metrics.questions.filter(scored);
    firstRuns[c] = run1;
    summaries[c] = {
      runs: xs.map((x) => ({ eval_run: x.id, repetition: x.r.metrics.config.repetition, errors: x.r.metrics.aggregates.errors, missing: x.r.metrics.aggregates.missing })),
      metrics: Object.fromEntries(Object.keys(vals[0]!).map((k) => [k, across(vals.map((v) => v[k] ?? null))])),
      counts: {
        citations: a.citation_validity.citation_micro, claims: a.citation_validity.claim_micro, macro_questions: a.citation_validity.citation_macro.questions,
        correct_refusal: a.correct_refusal, false_refusal: a.false_refusal, hit_at_8: a.retrieval_hit_at_8.fused,
        cost_questions: o.prices ? run1.metrics.questions.filter((q) => q.tokens_in !== null).length : null,
      },
      intervals: Object.fromEntries(Object.entries(RATES).map(([k, m]) => [k, ci(m, qs.filter(m.keep))])) as ConditionSummary['intervals'],
      replies: replies(o.db, xs[0]!.id),
    };
  }
  // 05 section 6.7: conditions compared as differences with intervals, resampling the same questions for both (paired).
  const [cha, nr] = [firstRuns.cha?.metrics.questions, firstRuns.no_retrieval?.metrics.questions];
  const differences = cha && nr ? Object.fromEntries((['citation_validity', 'correct_refusal', 'false_refusal'] as const).map((k) => {
    const m: Rate = RATES[k];
    const both = indexes(cha.length).filter((i) => scored(cha[i]!) && scored(nr[i]!) && m.keep(cha[i]!));
    const [A, B] = [both.map((i) => cha[i]!), both.map((i) => nr[i]!)];
    const d = (ix: number[]) => {
      const [x, y] = [rateOf(m, A, ix), rateOf(m, B, ix)];
      return x === null || y === null ? null : x - y;
    };
    return [k, { diff: d(indexes(both.length)), ...bootstrap(indexes(both.length), d, RESAMPLES, o.seed), questions: both.length }];
  })) as Summary['differences'] : null;
  const indexing = [indexRows(o.db, 1, o.dbFile, snapshot.id), ...(o.index ?? []).map((x, i) => indexRows(x.db, i + 2, x.file))].flat();
  const evaluated = indexing.find((x) => x.evaluated)!;
  return {
    questions_file: `${o.set.stem}.jsonl`, questions_sha256: o.set.sha256, set: o.set.stem, db: basename(o.dbFile), snapshot: snapshot.id,
    snapshot_sha: snapshot.sha, provider: first.key.provider, generation_model: first.key.generation_model, embedding_model: first.key.embedding_model,
    bootstrap: { seed: o.seed, resamples: RESAMPLES },
    prices: o.prices ? { file: basename(o.prices.file), sha256: o.prices.sha256, effective: o.prices.table.effective, source: o.prices.table.source,
      read_on: o.prices.table.read_on, currency: o.prices.table.currency } : null,
    warnings, conditions: summaries, differences, indexing,
    targets: targets(o.set.stem, firstRuns.cha && { run: firstRuns.cha, replies: summaries.cha!.replies }, evaluated),
  };
}

/** The report's tables as Markdown (05 section 10: every rate with its counts; control characters removed). */
export function summaryMarkdown(s: Summary): string {
  const range = (a: Across | undefined, f: (x: number | null) => string) =>
    !a ? 'n/a' : a.runs === 1 ? 'run 1 only; run-to-run variation was not measured' : `${f(a.min)}-${f(a.max)} (${a.runs} runs)`;
  const iv = (i: Interval | undefined) => (!i || i.lo === null ? 'n/a' : `[${f3(i.lo)}, ${f3(i.hi)}]`);
  const conds = Object.entries(s.conditions);
  const ev = s.indexing.find((x) => x.evaluated)!;
  const p = s.prices;
  const out = [
    '## Final system metrics (05 sections 4.1, 4.2, 4.6, 9.2)', '',
    `Questions: ${s.questions_file} (sha256 ${s.questions_sha256}); database ${s.db}; snapshot ${s.snapshot} at ${s.snapshot_sha}.`,
    `Provider ${s.provider ?? 'none'}; generation model ${s.generation_model ?? 'none'}; embedding model ${s.embedding_model ?? 'none'}.`,
    `Bootstrap: ${s.bootstrap.resamples} resamples over questions, seed ${s.bootstrap.seed}.`,
    p ? `Prices: ${p.file} (sha256 ${p.sha256}), effective ${p.effective}, read on ${p.read_on ?? 'n/a'}, source ${p.source ?? 'n/a'}, currency ${p.currency ?? 'n/a'}.`
      : 'Prices: cost not computed (no --prices).',
    ...s.warnings.map((w) => `Warning: ${w}`),
    `Embedding tokens: not recorded by CHA (index: ${ev.embedding_calls ?? 'n/a'} calls, ${ev.embedded ?? 'n/a'} chunks embedded).`,
    '', '### Runs', '',
    ...conds.flatMap(([c, x]) => x.runs.map((r) => `- ${r.eval_run} (${c}, run ${r.repetition}): errors ${r.errors}, missing ${r.missing}`)),
    '', 'Check in each results file that run.mode is live and that runs 2-3 have run 1\'s run.cha_commit (05 section 4.1): qa_log records neither.',
    '', '### Table A: validity, refusal and retrieval, run 1 with counts (Tables 7, 10, 11)', '',
    '| Condition | Metric | Run 1 (counts) | 95% interval (run 1) | Min-max |', '|---|---|---|---|---|',
  ];
  for (const [c, x] of conds) {
    const k = x.counts;
    const row = (label: string, key: string, run1: string, interval = '', f = f3) => out.push(`| ${c} | ${label} | ${run1} | ${interval} | ${range(x.metrics[key], f)} |`);
    row('citation validity (micro)', 'citation_validity', `${f3(x.metrics.citation_validity!.run1)} (${k.citations.valid}/${k.citations.total})`, iv(x.intervals.citation_validity));
    row('citation validity (macro)', 'citation_macro', `${f3(x.metrics.citation_macro!.run1)} (${k.macro_questions} questions)`);
    row('claim validity (micro)', 'claim_validity', `${f3(x.metrics.claim_validity!.run1)} (${k.claims.valid}/${k.claims.total})`);
    row('claim validity (macro)', 'claim_macro', `${f3(x.metrics.claim_macro!.run1)} (${k.macro_questions} questions)`);
    row('correct refusal', 'correct_refusal', `${f3(k.correct_refusal.rate)} (${k.correct_refusal.refused}/${k.correct_refusal.of})`, iv(x.intervals.correct_refusal));
    row('false refusal', 'false_refusal', `${f3(k.false_refusal.rate)} (${k.false_refusal.refused}/${k.false_refusal.of})`, iv(x.intervals.false_refusal));
    row('validator-only refusals', 'validator_only_refusals', String(x.metrics.validator_only_refusals!.run1), '', String);
    row('hit at 8 (fused)', 'hit_at_8', `${f3(x.metrics.hit_at_8!.run1)} (${k.hit_at_8.hits}/${k.hit_at_8.of})`, iv(x.intervals.hit_at_8));
    for (const key of Object.keys(x.metrics).filter((m) => m.startsWith('reason_'))) {
      row(`failing citations: ${key.slice('reason_'.length)}`, key, String(x.metrics[key]!.run1), '', String);
    }
  }
  const incomplete = conds.flatMap(([, x]) => x.runs.filter((r) => r.errors + r.missing > 0).map((r) => r.eval_run));
  if (incomplete.length > 0) {
    out.push('', `The min-max includes incomplete runs (${incomplete.join(', ')}): their error and missing rows are counted above and stay out of every rate (05 section 4.2).`);
  }
  if (s.differences) {
    out.push('', '### Differences, cha minus no_retrieval (run 1, paired over the same questions; 05 section 6.7)', '',
      '| Metric | Difference | 95% interval | Questions |', '|---|---|---|---|',
      ...Object.entries(s.differences).map(([k, d]) => `| ${k.replace('_', ' ')} | ${f3(d.diff)} | ${iv(d)} | ${d.questions} |`));
  }
  out.push('', '### Table 17: latency in seconds, nearest rank (05 metric 14)', '',
    '| Condition | Stage | p50 run 1 | p95 run 1 | p50 min-max | p95 min-max |', '|---|---|---|---|---|---|',
    ...conds.flatMap(([c, x]) => ['total', 'retrieve', 'generate', 'validate'].map((st) => {
      const [m50, m95] = [x.metrics[`latency_${st}_p50`], x.metrics[`latency_${st}_p95`]];
      return `| ${c} | ${st} | ${sec(m50?.run1 ?? null)} | ${sec(m95?.run1 ?? null)} | ${range(m50, sec)} | ${range(m95, sec)} |`;
    })),
    '', `Provider ${s.provider ?? 'none'} only; a local provider is never pooled here, and SEC-02 is Not built (07 DL-22). Latency holds for live runs only: qa_log does not record whether a run was live, recorded or replayed.`,
    '', `### Table 18: cost per question${p ? ` in ${p.currency ?? 'the table\'s currency'}` : ''} (05 metric 15)`, '',
    '| Condition | Questions priced (run 1) | Mean run 1 | p95 run 1 | Mean min-max | p95 min-max | Tokens in, mean | Tokens out, mean |', '|---|---|---|---|---|---|---|---|',
    ...conds.map(([c, x]) => `| ${c} | ${x.counts.cost_questions ?? 'n/a'} | ${money(x.metrics.cost_mean!.run1)} | ${money(x.metrics.cost_p95!.run1)} | ${range(x.metrics.cost_mean, money)} | ${range(x.metrics.cost_p95, money)} | ${f3(x.metrics.tokens_in_mean!.run1)} | ${f3(x.metrics.tokens_out_mean!.run1)} |`),
    '', p ? 'At the table\'s prices (paid tier, 05 section 4.6); thinking tokens are priced as output; questions without tokens (no prompt sent) are not priced.' : 'Cost not computed (no --prices).',
    '', '### T16: prompts within the token budget (05 T16)', '',
    ...conds.map(([c, x]) => `- ${c}, run 1: ${x.replies.within} of ${x.replies.counted} replies within 12,000 prompt tokens (${x.replies.over} over, ${x.replies.unknown} without a count); largest ${x.replies.max_tokens_in ?? 'n/a'}.`),
    '', 'T16 uses 05\'s fixed 12,000, not the run\'s CHA_MAX_INPUT_TOKENS (qa_log does not record it), and is decided on condition cha.',
    '', '### Table 19: indexing per snapshot (05 metric 16)', '',
    '| # | Database | Snapshot | SHA | Status | Prefix | Stages (s) | Total s | Wall s | Files | Skipped | Chunked | Chunks | Embedding calls | Embedded | Resumed | Evaluated |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...s.indexing.map((r) => `| ${r.no} | ${r.db} | ${r.snapshot} | ${r.sha.slice(0, 12)} | ${r.status} | ${r.index_prefix || '(all)'} | `
      + `${r.stage_ms ? Object.entries(r.stage_ms).map(([k, ms]) => `${k} ${sec(ms)}`).join('; ') : 'n/a'} | ${sec(r.total_ms)} | ${sec(r.wall_ms)} | `
      + `${[r.files, r.files_skipped, r.files_chunked, r.chunks, r.embedding_calls, r.embedded].map((n) => n ?? 'n/a').join(' | ')} | ${r.resumed ? 'yes' : 'no'} | ${r.evaluated ? 'yes' : 'no'} |`),
    '', '### Targets (05 sections 9.1, 9.2)', '', '| Target | Value | Target | Status | Reason |', '|---|---|---|---|---|',
    ...Object.entries(s.targets).map(([id, t]) => `| ${id} | ${t.value || 'n/a'} | ${t.target} | ${t.status} | ${t.reason ?? ''} |`),
    '', 'Missed targets need their cause in the report (05 section 9.2); rule 3 also needs T5 (support labels, CHA-49).');
  return plain(`${out.join('\n')}\n`);
}

/** The student's price table: only the numbers and a date are checked; descriptive fields are echoed (null when absent). */
export function loadPrices(file: string): Prices {
  const fail = (rule: string) => new ChaError('invalid', 'bad_prices', `${basename(file)}: ${rule}.`);
  let o: unknown;
  try {
    o = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw fail('not valid JSON');
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) throw fail('the file must be one JSON object');
  const p = o as Record<string, unknown>;
  if (typeof p.effective !== 'string' || p.effective.trim() === '') throw fail('effective must name the date the prices apply from (05 section 4.6)');
  const models = p.models;
  if (typeof models !== 'object' || models === null || Array.isArray(models) || Object.keys(models).length === 0) throw fail('models must map each generation model to its prices');
  for (const [id, m] of Object.entries(models)) {
    for (const k of ['input_per_million', 'output_per_million']) {
      const x = (m as Record<string, unknown> | null)?.[k];
      if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) throw fail(`models.${id}.${k} must be a finite number of at least 0`);
    }
  }
  const text = (x: unknown) => (typeof x === 'string' ? x : null);
  return { effective: p.effective, source: text(p.source), read_on: text(p.read_on), currency: text(p.currency), models: models as Prices['models'] };
}

const USAGE = `usage: node <tmp>/final_metrics.js --db <eval.sqlite> --questions <set.jsonl> --from-log <eval_run> [--from-log <eval_run>]...
         --seed <n> [--prices <prices.json>] [--index <other.sqlite>]... [--out <summary.json>]
Reads qa_log and repos rows only: no model call, no key, no git. Prints Markdown; --out also writes the JSON summary,
never overwritten and never inside the evaluation repository.`;

function existing(value: string | undefined, flag: string, ext: string, max = Infinity): string {
  const file = resolve(value ?? '');
  const st = value === undefined ? undefined : statSync(file, { throwIfNoEntry: false });
  if (!st?.isFile() || st.size > max || !file.endsWith(ext)) throw bad(`${flag} must name an existing regular ${ext} file${max < Infinity ? ' of at most 1 MB' : ''}.`);
  return file;
}

/** In-process entry for tests: the Markdown on `out`, one error line on `err`; returns the exit code. */
export function main(argv: string[], out: NodeJS.WritableStream = process.stdout, err: NodeJS.WritableStream = process.stderr): number {
  const dbs: Database[] = [];
  try {
    const v = studyArgs(argv, { db: { type: 'string' }, questions: { type: 'string' }, 'from-log': { type: 'string', multiple: true }, seed: { type: 'string' },
      prices: { type: 'string' }, index: { type: 'string', multiple: true }, out: { type: 'string' }, help: { type: 'boolean' } });
    if (v.help) {
      out.write(`${USAGE}\n`);
      return 0;
    }
    const dbFile = existing(v.db, '--db', '.sqlite');
    const set = loadQuestions(existing(v.questions, '--questions', '.jsonl', MB));
    const runs = v['from-log'] ?? [];
    if (runs.length === 0 || !runs.every((r) => RUN_NAME.test(r)) || new Set(runs).size !== runs.length) {
      throw bad('--from-log must name each eval run once: at most 128 letters, digits, ".", "_" or "-".');
    }
    if (v.seed === undefined || !/^\d{1,10}$/.test(v.seed) || Number(v.seed) > 2 ** 32 - 1) throw bad('--seed must be an integer from 0 to 4294967295.');
    const pricesFile = v.prices === undefined ? undefined : existing(v.prices, '--prices', '.json', MB);
    const prices = pricesFile === undefined ? undefined : { table: loadPrices(pricesFile), file: pricesFile, sha256: sha256(readFileSync(pricesFile)) };
    const indexFiles = [...new Set((v.index ?? []).map((f) => existing(f, '--index', '.sqlite')))].filter((f) => f !== dbFile);
    const outFile = v.out === undefined ? undefined : resolve(v.out);
    if (outFile !== undefined) {
      if (!outFile.endsWith('.json') || !statSync(dirname(outFile), { throwIfNoEntry: false })?.isDirectory()) throw bad('--out must name a .json file in an existing folder.');
      if (lstatSync(outFile, { throwIfNoEntry: false })) throw new ChaError('invalid', 'file_exists', `${outFile} exists: it is never overwritten.`);
    }
    // Read only, --index too: a read-write close checkpoints an index's WAL into the file (PR #94 review).
    const db = open(dbFile, { create: false, readOnly: true });
    dbs.push(db);
    // One database file holds one repository (store.ts upsertSnapshot); real paths, so a link or 8.3 name into it is seen too.
    if (outFile !== undefined && listSnapshots(db).some((s) => inside(realish(outFile), realish(s.repo_root)))) {
      throw bad('--out must not be inside the evaluation repository (05 section 3.7).');
    }
    const index = indexFiles.map((file) => {
      const d = open(file, { create: false, readOnly: true });
      dbs.push(d);
      return { db: d, file };
    });
    const s = summarise({ db, dbFile, set, runs, seed: Number(v.seed), prices, index });
    if (outFile !== undefined) writeFileSync(outFile, `${JSON.stringify(s, null, 2)}\n`, { flag: 'wx' });
    out.write(summaryMarkdown(s));
    return 0;
  } catch (e) {
    err.write(`${errorLine('final_metrics', e)}\n`);
    return exitCode(e);
  } finally {
    for (const d of dbs) d.close();
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
