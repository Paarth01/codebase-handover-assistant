// The runner behind `cha eval` (04 section 3.15; FR-34, FR-36, FR-37, NFR-05, NFR-10). It asks each `ask`-path question
// through answer.ask() (condition cha) or answer.askNoRetrieval() (no_retrieval) with its eval_run, then computes every
// metric from qa_log alone, so live, record, replay and --from-log runs share one computation path. No model call of its
// own. Results hold ids, enums, counts and times only: no question, repository or model text (SEC-08). The blind grading
// sheet (FR-37) is the one output with text; its key maps the codes back to conditions.
import { createHash, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ask, askNoRetrieval, rawClaims, type AskOptions, type AskResult, type RefusalReason } from '../src/core/answer';
import { ChaError, isFullSha, safeRelPath } from '../src/core/config';
import { cassetteKey as canonicalSha256 } from '../src/core/llm';
import type { Policy } from '../src/core/redact';
import { mulberry32 } from '../src/core/secret-samples';
import { evalRunRows, getSnapshot, indexedLineCount, type Database, type EvalRow, type RepoRow } from '../src/core/store';
import type { Reason } from '../src/core/validator';

export type QuestionType = 'locate' | 'trace' | 'explain' | 'impact' | 'ownership' | 'unanswerable';
const TYPES: readonly string[] = ['locate', 'trace', 'explain', 'impact', 'ownership', 'unanswerable'] satisfies QuestionType[];
/** FR-36's conditions built so far (DD-13 lists the rest; cha eval refuses them as not_built). */
export const BUILT_CONDITIONS = ['cha', 'no_retrieval'] as const;
export type Condition = (typeof BUILT_CONDITIONS)[number];
export interface Span { path: string; start_line: number; end_line: number }
/**
 * FR-34's subset of 05 section 3.5, plus the gold answer and facts the grading sheet shows (empty when absent); other
 * fields of a line are ignored here (the schema test checks them).
 */
export interface Question {
  id: string; question: string; answerable: boolean; type: QuestionType; answer_path: 'ask' | 'risk';
  evidence: Span[]; alt_evidence: Span[]; gold_answer: string; gold_facts: string[]; key_facts: number[];
}
/**
 * `sha` and `repoUrl`: the commit and repository the file declares (05 section 3.5, one each per file), or null for the
 * FR-34 subset, which declares neither. repoUrl names the repository in the no_retrieval prompt (Q1).
 */
export interface QuestionSet { questions: Question[]; sha256: string; stem: string; sha: string | null; repoUrl: string | null }

const REASONS = ['schema_invalid', 'path_not_found', 'bad_range', 'quote_too_short', 'quote_not_in_span', 'outside_context'] as const satisfies readonly Reason[];
const REFUSALS = ['no_context', 'model_output_invalid', 'model_not_found', 'no_valid_claims'] as const satisfies readonly RefusalReason[];
const MAX_QUESTION = 2_000; // qa_log.question CHECK, as checkQuestion

/**
 * FR-34 subset checks (05 section 3.5): one JSON object per UTF-8 line, blank lines skipped; id, question, answerable,
 * type; answerable false exactly for type unanswerable (05:291); answer_path ask or risk, default risk for ownership;
 * gold spans with safe relative paths and 1 <= start <= end; a declared sha is a full commit SHA and a declared repo_url an
 * https URL of at most 200 characters or fixture:content, each the same on every line that has one. Ids and question
 * texts are unique: qa_log rows join their question on (eval_run, question text) (D20).
 * Every failure is ChaError('invalid', 'bad_question_file', '<file>:<line>: <rule>').
 */
export function loadQuestions(file: string): QuestionSet {
  const fail = (line: number | null, rule: string) =>
    new ChaError('invalid', 'bad_question_file', `${file}${line === null ? '' : `:${line}`}: ${rule}.`);
  const name = basename(file);
  if (!/^[A-Za-z0-9._-]{1,80}\.jsonl$/.test(name)) throw fail(null, 'the file name must be <letters, digits, ".", "_" or "-">.jsonl');
  const bytes = readFileSync(file);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw fail(null, 'the file is not UTF-8');
  }
  const questions: Question[] = [];
  const ids = new Set<string>();
  const texts = new Set<string>();
  let sha: string | null = null;
  let repoUrl: string | null = null;
  for (const [i, raw] of text.split('\n').entries()) {
    const line = i + 1;
    if (raw.trim() === '') continue;
    let o: unknown;
    try {
      o = JSON.parse(raw);
    } catch {
      throw fail(line, 'not valid JSON');
    }
    if (typeof o !== 'object' || o === null || Array.isArray(o)) throw fail(line, 'each line must be one JSON object');
    const r = o as Record<string, unknown>;
    if (typeof r.id !== 'string' || !/^[A-Za-z0-9._-]{1,100}$/.test(r.id)) throw fail(line, 'id must be 1-100 letters, digits, ".", "_" or "-"');
    if (typeof r.question !== 'string' || r.question.trim() === '' || r.question.length > MAX_QUESTION) {
      throw fail(line, 'question must be a non-blank string of at most 2,000 characters');
    }
    // As checkQuestion: a NUL breaks the qa_log CHECK, and a lone surrogate does not survive SQLite's UTF-8 round
    // trip, so its rows would never join this question (D20).
    if (r.question.includes('\0')) throw fail(line, 'question must not contain a NUL character');
    if (Buffer.from(r.question, 'utf8').toString('utf8') !== r.question) throw fail(line, 'question must not contain an unpaired surrogate');
    if (typeof r.answerable !== 'boolean') throw fail(line, 'answerable must be true or false');
    if (typeof r.type !== 'string' || !TYPES.includes(r.type)) throw fail(line, `type must be one of ${TYPES.join(', ')}`);
    if ((r.type === 'unanswerable') === r.answerable) throw fail(line, 'answerable must be false exactly when type is unanswerable');
    const answerPath = r.answer_path ?? (r.type === 'ownership' ? 'risk' : 'ask');
    if (answerPath !== 'ask' && answerPath !== 'risk') throw fail(line, 'answer_path must be ask or risk');
    if (r.sha !== undefined) {
      if (typeof r.sha !== 'string' || !isFullSha(r.sha)) throw fail(line, 'sha must be a full lowercase hexadecimal commit SHA');
      if (sha !== null && r.sha !== sha) throw fail(line, `sha differs from ${sha} (one commit per file, 05 section 3.5)`);
      sha = r.sha;
    }
    if (r.repo_url !== undefined) {
      if (typeof r.repo_url !== 'string' || !/^(https:\/\/\S{1,200}|fixture:content)$/.test(r.repo_url)) {
        throw fail(line, 'repo_url must be an https URL of at most 200 characters, or fixture:content');
      }
      if (repoUrl !== null && r.repo_url !== repoUrl) throw fail(line, `repo_url differs from ${repoUrl} (one repository per file, 05 section 3.5)`);
      repoUrl = r.repo_url;
    }
    const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const spans =(key: 'evidence' | 'alt_evidence'): Span[] => {
      const list = r[key] ?? [];
      if (!Array.isArray(list)) throw fail(line, `${key} must be a list of {path, start_line, end_line}`);
      return list.map((s: unknown) => {
        const x = (s ?? {}) as Partial<Span>;
        if (typeof x.path !== 'string' || !safeRelPath(x.path) || !Number.isInteger(x.start_line) || !Number.isInteger(x.end_line)
            || !(1 <= x.start_line! && x.start_line! <= x.end_line!)) {
          throw fail(line, `${key} spans need a relative path and integer lines with 1 <= start_line <= end_line`);
        }
        return { path: x.path, start_line: x.start_line!, end_line: x.end_line! };
      });
    };
    const q: Question = {
      id: r.id, question: r.question, answerable: r.answerable, type: r.type as QuestionType, answer_path: answerPath,
      evidence: spans('evidence'), alt_evidence: spans('alt_evidence'), gold_answer: typeof r.gold_answer === 'string' ? r.gold_answer : '',
      gold_facts: strings(r.gold_facts), key_facts: Array.isArray(r.key_facts) ? r.key_facts.filter((k): k is number => Number.isInteger(k)) : [],
    };
    if (ids.has(q.id)) throw fail(line, `duplicate id ${q.id}`);
    if (texts.has(q.question)) throw fail(line, 'duplicate question text (rows join their question by its text)');
    ids.add(q.id);
    texts.add(q.question);
    questions.push(q);
  }
  if (questions.length === 0) throw fail(null, 'no questions');
  return { questions, sha256: createHash('sha256').update(bytes).digest('hex'), stem: name.slice(0, -'.jsonl'.length), sha, repoUrl };
}

/** 05 section 3.5: a file that declares its commit is scored only on a snapshot of that commit. Before any model call. */
export function checkSha(set: QuestionSet, snapshot: RepoRow): void {
  if (set.sha !== null && set.sha !== snapshot.sha) {
    throw new ChaError('invalid', 'sha_mismatch', `The question file is pinned to commit ${set.sha}, but snapshot ${snapshot.id} is at `
      + `${snapshot.sha}: index that commit, or name its snapshot with --snapshot.`);
  }
}

/** 05 section 3.3: every gold span is an indexed file of the snapshot with end_line <= its line count. Before any model call. */
export function checkSpans(db: Database, snapshotId: number, questions: Question[]): void {
  for (const q of questions) {
    for (const s of [...q.evidence, ...q.alt_evidence]) {
      const n = indexedLineCount(db, snapshotId, s.path);
      if (n === undefined || s.end_line > n) {
        throw new ChaError('invalid', 'bad_question_file', `Question ${q.id}: gold span ${s.path}:${s.start_line}-${s.end_line} is `
          + `${n === undefined ? 'not an indexed file' : `beyond the file's ${n} lines`} of snapshot ${snapshotId} (05 section 3.3).`);
      }
    }
  }
}

/**
 * Asks each `ask`-path question once, in file order, with the run's eval_run, repetition and condition (no_retrieval with
 * the file's repo_url). Each ask writes one row per question, errors included; an error is logged and the run goes on,
 * except a policy refusal, which stops it. An eval_run that already has rows is refused before the first question, so
 * two runs never merge (eval_run_exists).
 */
export async function runQuestions(db: Database, snapshot: RepoRow, questions: Question[], opts: {
  config: AskOptions['config']; policy: Policy; evalRun: string; repetition: number; log: (line: string) => void;
  condition?: Condition; repoUrl?: string | null;
}): Promise<void> {
  if (evalRunRows(db, opts.evalRun).length > 0) {
    throw new ChaError('conflict', 'eval_run_exists', `This database already has qa_log rows for eval run ${opts.evalRun}: run cha eval again.`);
  }
  const base = { config: opts.config, policy: opts.policy, evalRun: opts.evalRun, repetition: opts.repetition };
  for (const q of questions.filter((x) => x.answer_path === 'ask')) {
    const t = performance.now();
    const ms = () => Math.round(performance.now() - t);
    try {
      const r = opts.condition === 'no_retrieval'
        ? await askNoRetrieval(db, snapshot, q.question, { ...base, repoUrl: opts.repoUrl ?? null })
        : await ask(db, snapshot, q.question, base);
      opts.log(`event=eval id=${q.id} qa_id=${r.qa_id} refused=${r.refused ? 1 : 0} error=- total_ms=${ms()}`);
    } catch (e) {
      if (e instanceof ChaError && e.kind === 'policy') throw e;
      opts.log(`event=eval id=${q.id} qa_id=- refused=- error=${e instanceof ChaError ? e.code : 'internal_error'} total_ms=${ms()}`);
      opts.log(e instanceof Error ? e.message : String(e));
    }
  }
}

/** 05 metric 14: nearest rank, the value at rank ceil(p x n / 100) of the sorted values; null for none. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(1, Math.ceil((p * sorted.length) / 100)) - 1]!;
}

/**
 * 05 section 6.3: resample with replacement from one seeded stream; the nearest-rank 2.5th and 97.5th percentiles. Shared by
 * study_analysis.ts (the study's intervals) and final_metrics.ts (05 section 6.7) from here, as cohensKappa is.
 */
export function bootstrap(values: readonly number[], stat: (xs: number[]) => number | null, resamples: number, seed: number):
  { lo: number | null; hi: number | null } {
  if (values.length === 0) return { lo: null, hi: null };
  const rand = mulberry32(seed);
  const stats: number[] = [];
  for (let r = 0; r < resamples; r++) {
    const s = stat(Array.from(values, () => values[Math.floor(rand() * values.length)]!));
    if (s !== null) stats.push(s);
  }
  return { lo: percentile(stats, 2.5), hi: percentile(stats, 97.5) };
}

/**
 * Unweighted Cohen's kappa over any categories (05:439, 05:879): null when there are no pairs or p_e is 1. Shared by
 * study_analysis.ts (T19) and judge.ts (T6) from here, as percentile is: judge.ts is bundled into dist/cli.js, which must
 * not take study_analysis.ts's entry point with it (design F11).
 */
export function cohensKappa(pairs: readonly (readonly [string, string])[]):
  { n: number; agree: number; p_o: number | null; p_e: number | null; kappa: number | null } {
  const n = pairs.length;
  if (n === 0) return { n, agree: 0, p_o: null, p_e: null, kappa: null };
  const agree = pairs.filter(([a, b]) => a === b).length;
  const share = (side: 0 | 1, c: string) => pairs.filter((p) => p[side] === c).length / n;
  const p_e = [...new Set(pairs.flat())].reduce((sum, c) => sum + share(0, c) * share(1, c), 0);
  const p_o = agree / n;
  return { n, agree, p_o, p_e, kappa: p_e === 1 ? null : (p_o - p_e) / (1 - p_e) };
}

type Status = 'answered' | 'refused' | 'error' | 'missing' | 'not_scored';
export interface QuestionResult {
  id: string; type: QuestionType; answerable: boolean; answer_path: 'ask' | 'risk'; status: Status;
  refusal_reason: string | null; error: string | null;
  claims: { total: number; valid: number; schema_invalid: number } | null;
  citations: { total: number; valid: number; by_reason: Record<string, number> } | null;
  tokens_in: number | null; tokens_out: number | null; hit_at_8: { fused: boolean; fts: boolean; vector: boolean } | null;
}
/** One qa_log.validation entry (D13): a claim dropped as schema_invalid, or a claim with one verdict per citation. */
interface Entry { ok: boolean; reason?: string; citations: { reason: string }[] }
interface Retrieved { path: string; start: number; end: number; ftsRank?: number | null; vecRank?: number | null }

const rate = (n: number, of: number) => (of > 0 ? n / of : null);
const mean = (xs: number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** 05 metric 1: a claim dropped as schema_invalid counts as one failing citation. */
function score(validation: Entry[]): Pick<QuestionResult, 'claims' | 'citations'> {
  const byReason: Record<string, number> = {};
  let citations = 0;
  let valid = 0;
  for (const c of validation) {
    for (const reason of c.reason === 'schema_invalid' ? ['schema_invalid'] : c.citations.map((x) => x.reason)) {
      citations++;
      if (reason === 'ok') valid++;
      else byReason[reason] = (byReason[reason] ?? 0) + 1;
    }
  }
  return {
    claims: { total: validation.length, valid: validation.filter((c) => c.ok).length, schema_invalid: validation.filter((c) => c.reason === 'schema_invalid').length },
    citations: { total: citations, valid, by_reason: byReason },
  };
}

/**
 * 05 metric 2 (k = 8), per list (CHA-43): a gold or alternative span shares a path and at least one line with a chunk
 * ranked 8 or better in that list: the fused order (position in qa_log.retrieved), the full-text rank or the vector rank.
 * Rows written before CHA-43 kept only the fused top 8, so their fts and vector values undercount.
 */
function hitAt8(q: Question, retrieved: Retrieved[]): QuestionResult['hit_at_8'] {
  const gold = [...q.evidence, ...q.alt_evidence];
  if (!q.answerable || gold.length === 0) return null;
  const hit = (r: Retrieved) => gold.some((s) => s.path === r.path && r.start <= s.end_line && s.start_line <= r.end);
  const top = (rank: number | null | undefined) => typeof rank === 'number' && rank <= 8;
  return {
    fused: retrieved.slice(0, 8).some(hit), fts: retrieved.some((r) => top(r.ftsRank) && hit(r)), vector: retrieved.some((r) => top(r.vecRank) && hit(r)),
  };
}

/** 05 section 4.2 over the scored questions (answered or refused); errors and missing rows are counted, never dropped (05 section 6.6). */
function aggregate(qs: QuestionResult[]) {
  const scored = qs.filter((q) => q.status === 'answered' || q.status === 'refused');
  const withClaims = scored.filter((q) => (q.claims?.total ?? 0) > 0);
  const claims = (f: (c: NonNullable<QuestionResult['claims']>) => number) => (q: QuestionResult) => (q.claims ? f(q.claims) : 0);
  const cites = (f: (c: NonNullable<QuestionResult['citations']>) => number) => (q: QuestionResult) => (q.citations ? f(q.citations) : 0);
  const refusals = (list: QuestionResult[]) => {
    const refused = list.filter((q) => q.status === 'refused').length;
    return { refused, of: list.length, rate: rate(refused, list.length) };
  };
  const tokensIn = qs.flatMap((q) => (q.tokens_in === null ? [] : [q.tokens_in]));
  const tokensOut = qs.flatMap((q) => (q.tokens_out === null ? [] : [q.tokens_out]));
  const hitRate = (list: 'fused' | 'fts' | 'vector') => {
    const hits = scored.flatMap((q) => (q.hit_at_8 === null ? [] : [q.hit_at_8[list]]));
    return { hits: hits.filter(Boolean).length, of: hits.length };
  };
  const citationValid = total(scored.map(cites((c) => c.valid)));
  const citationTotal = total(scored.map(cites((c) => c.total)));
  const claimValid = total(scored.map(claims((c) => c.valid)));
  const claimTotal = total(scored.map(claims((c) => c.total)));
  return {
    n: qs.length,
    answerable: qs.filter((q) => q.answerable).length,
    unanswerable: qs.filter((q) => !q.answerable).length,
    scored: scored.length,
    errors: qs.filter((q) => q.status === 'error').length,
    missing: qs.filter((q) => q.status === 'missing').length,
    not_scored: qs.filter((q) => q.status === 'not_scored').length,
    citation_validity: {
      citation_micro: { valid: citationValid, total: citationTotal, rate: rate(citationValid, citationTotal) },
      citation_macro: { questions: withClaims.length, rate: mean(withClaims.map((q) => cites((c) => c.valid / c.total)(q))) },
      claim_micro: { valid: claimValid, total: claimTotal, rate: rate(claimValid, claimTotal) },
      claim_macro: { questions: withClaims.length, rate: mean(withClaims.map((q) => claims((c) => c.valid / c.total)(q))) },
      by_reason: Object.fromEntries(REASONS.map((k) => [k, total(scored.map((q) => q.citations?.by_reason[k] ?? 0))])),
      invalid_outputs: scored.filter((q) => q.refusal_reason === 'model_output_invalid').length,
    },
    correct_refusal: refusals(scored.filter((q) => !q.answerable)),
    false_refusal: refusals(scored.filter((q) => q.answerable)),
    refusal_reasons: Object.fromEntries(REFUSALS.map((k) => [k, scored.filter((q) => q.refusal_reason === k).length])),
    // 05 metric 4 for no_retrieval: refused by the validator alone, so answered for the refusal rates (always 0 for cha).
    validator_only_refusals: scored.filter((q) => q.status === 'answered' && q.refusal_reason !== null).length,
    tokens: {
      calls: tokensIn.length, in_total: total(tokensIn), out_total: total(tokensOut), in_mean: mean(tokensIn), out_mean: mean(tokensOut),
      in_p95: percentile(tokensIn, 95), out_p95: percentile(tokensOut, 95),
    },
    retrieval_hit_at_8: { fused: hitRate('fused'), fts: hitRate('fts'), vector: hitRate('vector') },
  };
}
export type Aggregates = ReturnType<typeof aggregate>;

export interface Metrics {
  config: {
    set: string; questions_sha256: string; condition: string; repetition: number; snapshot_sha: string; provider: string | null;
    generation_model: string | null; embedding_model: string | null; embedding_dimension: number; temperature: 0;
  };
  questions: QuestionResult[];
  aggregates: Aggregates;
}
type Percentiles = { p50: number | null; p95: number | null };
export interface Timing {
  questions: Record<string, Record<string, number>>;
  aggregates: { total: Percentiles; retrieve: Percentiles; generate: Percentiles; validate: Percentiles };
}
export interface RunInfo {
  eval_run: string; from_log: boolean; mode: 'live' | 'record' | 'replay' | null; questions_file: string; cassette_dir: string | null;
  cha_commit: string; node: string; started_at: number; finished_at: number; metrics_sha256: string;
}
/** D20: the results file. The NFR-05 hash and the baseline cover `metrics` only; `run`, `timing` and `qa_ids` vary by run. */
export interface Results { run: RunInfo; metrics: Metrics; timing: Timing; qa_ids: Record<string, number>; complete: boolean }

/**
 * Everything but `run`, from the qa_log rows of one eval run (NFR-10), for live, replay and --from-log alike. Rows join
 * their question by exact text; config comes from the rows and the snapshot row, never from the current environment.
 */
export function computeResults(db: Database, evalRun: string, set: QuestionSet): Omit<Results, 'run'> {
  const rows = evalRunRows(db, evalRun);
  const first = rows[0];
  if (!first) throw new ChaError('not_found', 'unknown_eval_run', `This database has no qa_log rows for eval run ${evalRun}.`);
  const byText = new Map<string, typeof rows>();
  for (const r of rows) byText.set(r.question, [...(byText.get(r.question) ?? []), r]);
  // Null prototypes: a question id `__proto__` is an own key here, not the inherited setter (same JSON).
  const timing: Timing['questions'] = Object.create(null) as Timing['questions'];
  const qaIds: Record<string, number> = Object.create(null) as Record<string, number>;
  const noRetrieval = first.condition === 'no_retrieval';
  const questions = set.questions.map((q): QuestionResult => {
    const base = {
      id: q.id, type: q.type, answerable: q.answerable, answer_path: q.answer_path, refusal_reason: null, error: null,
      claims: null, citations: null, tokens_in: null, tokens_out: null, hit_at_8: null,
    };
    if (q.answer_path === 'risk') return { ...base, status: 'not_scored' }; // RQ4: scored by hand against cha risk (04 section 3.15)
    const found = byText.get(q.question) ?? [];
    if (found.length === 0) return { ...base, status: 'missing' };
    // Each eval_run is new when its run starts (a random suffix, and runQuestions refuses one with rows), so this needs
    // a row written by hand, or two runs started together drawing one suffix (1 in 16.7 million): flagged, never joined.
    if (found.length > 1) return { ...base, status: 'error', error: 'duplicate_rows' };
    const r = found[0]!;
    qaIds[q.id] = r.id;
    timing[q.id] = JSON.parse(r.latency_ms) as Record<string, number>;
    const own = { ...base, refusal_reason: r.refusal_reason, error: r.error, tokens_in: r.tokens_in, tokens_out: r.tokens_out };
    if (r.error !== null) return { ...own, status: 'error' };
    const validation = JSON.parse(r.validation) as Entry[];
    // 05 metric 4: for no_retrieval, refused means the model refused (not_found, invalid output twice, or no claim that
    // passes the schema); a refusal by the validator alone is an answer here, counted in validator_only_refusals.
    const validatorOnly = noRetrieval && r.refusal_reason === 'no_valid_claims' && validation.some((e) => e.reason !== 'schema_invalid');
    return {
      ...own, status: r.refused && !validatorOnly ? 'refused' : 'answered', ...score(validation),
      hit_at_8: noRetrieval ? null : hitAt8(q, JSON.parse(r.retrieved) as Retrieved[]),
    };
  });
  const stage = (k: string): Percentiles => {
    const values = Object.values(timing).flatMap((t) => (typeof t[k] === 'number' ? [t[k]] : []));
    return { p50: percentile(values, 50), p95: percentile(values, 95) };
  };
  const aggregates = aggregate(questions);
  const snapshot = getSnapshot(db, first.repo_id);
  return {
    metrics: {
      config: {
        set: set.stem, questions_sha256: set.sha256, condition: first.condition, repetition: first.repetition, snapshot_sha: snapshot.sha,
        provider: first.provider, generation_model: first.gen_model, embedding_model: first.embed_model,
        embedding_dimension: snapshot.embed_dim, temperature: 0, // llm.generateJson always sends temperature 0 (05 section 4.1)
      },
      questions,
      aggregates,
    },
    timing: { questions: timing, aggregates: { total: stage('total'), retrieve: stage('retrieve'), generate: stage('generate'), validate: stage('validate') } },
    qa_ids: qaIds,
    complete: aggregates.errors === 0 && aggregates.missing === 0,
  };
}

/** NFR-05: SHA-256 of the canonical JSON of `metrics` (keys sorted at every level; the cassette-key function). */
export const metricsSha256 = (metrics: Metrics): string => canonicalSha256(metrics);

/** NFR-05: undefined when `metrics` hash-equals the baseline, else a message naming both hashes and the first difference. */
export function baselineMismatch(metrics: Metrics, baseline: object): string | undefined {
  const [ours, theirs] = [metricsSha256(metrics), canonicalSha256(baseline)];
  if (ours === theirs) return undefined;
  const same = (a: unknown, b: unknown) => canonicalSha256({ v: a }) === canonicalSha256({ v: b });
  const base = baseline as Partial<Metrics>;
  const question = metrics.questions.find((q, i) => !same(q, base.questions?.[i]));
  const key = (Object.keys(metrics.aggregates) as (keyof Aggregates)[]).find((k) => !same(metrics.aggregates[k], base.aggregates?.[k]));
  const where = question ? `question ${question.id}` : key ? `aggregates.${key}` : 'config or the question list';
  return `Metrics sha256 ${ours} differ from the baseline's ${theirs}; first difference: ${where}.`;
}

// ---------------------------------------------------------------------------------------------------------------
// FR-37 blind grading (CHA-43, 05 section 5.10): a sheet of one or more complete runs' answers, each run under a random
// code, rows shuffled, with a separate key; then the graded sheet back in, as rates per condition.

export const SHEET_COLUMNS = ['row', 'code', 'question_id', 'type', 'question', 'gold_answer', 'gold_facts', 'gold_evidence', 'answer',
  'accuracy', 'support', 'facts_present', 'notes'] as const;
const KEY_COLUMNS = ['row', 'code', 'condition', 'eval_run', 'qa_id', 'question_id', 'questions_sha256'] as const;
/** Sheet answers with no claim to show; eval/rubric.md scores them. */
export const STATES_NOT_IN_CODE = '[states: not in the code]';
export const NO_USABLE_ANSWER = '[no usable answer]';

/**
 * One CSV field, always quoted, `"` doubled (RFC 4180). The sheet holds model text and opens in a spreadsheet, so CR, LF
 * and tab fold to a space, other C0 and C1 characters go, and a field starting with =, +, - or @ gets a leading '
 * (formula injection).
 */
function csvField(value: string | number): string {
  const s = String(value).replace(/[\r\n\t]/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
}
/** UTF-8 with a BOM, so spreadsheets read it as UTF-8, and CRLF line ends. */
export const csv = (rows: (string | number)[][]) => `\ufeff${rows.map((r) => r.map(csvField).join(',')).join('\r\n')}\r\n`;

/** RFC 4180 records as a spreadsheet may save them: BOM dropped, CRLF or LF, quoted or bare fields; blank lines skipped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = text.startsWith('\ufeff') ? 1 : 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') {
        field += c;
      } else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.push([...row, field]);
      [row, field] = [[], ''];
    } else {
      field += c;
    }
  }
  rows.push([...row, field]);
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const ref = (s: { path: string; start_line: number; end_line: number }) => `${s.path}:${s.start_line}-${s.end_line}`;
const numbered = (items: string[]) => items.map((x, i) => `${i + 1}. ${x}`).join(' | ');
/** A sheet row's question cells, question_id to gold_evidence (FR-37; the peer-study sheet of study_analysis.ts uses them too). */
export const goldCells = (q: Question): string[] => [q.id, q.type, q.question, q.gold_answer,
  numbered(q.gold_facts.map((f, k) => (q.key_facts.includes(k) ? `${f} [key]` : f))),
  [...q.evidence.map(ref), ...q.alt_evidence.map((s) => `alt ${ref(s)}`)].join('; ')];

/**
 * A row's answer as graders see it: for cha the verified claims of its output only (no unsupported claim, lead, excerpt or
 * CHA wording); for no_retrieval every claim of the final response that passes the schema, citations as given. A refusal
 * shows STATES_NOT_IN_CODE (for no_retrieval the model's own only, 05 metric 4); no_retrieval output invalid twice shows
 * NO_USABLE_ANSWER.
 */
function sheetAnswer(r: EvalRow): string {
  const claims = (list: { text: string; citations: { path: string; start_line: number; end_line: number }[] }[]) =>
    numbered(list.map((c) => `${c.text} [${c.citations.map(ref).join('; ')}]`));
  if (r.condition !== 'no_retrieval') {
    const out = JSON.parse(r.output!) as AskResult;
    return out.refused ? STATES_NOT_IN_CODE : claims(out.claims);
  }
  const last = rawClaims((JSON.parse(r.raw_responses) as { raw: string }[]).at(-1)?.raw ?? '');
  if (!last) return NO_USABLE_ANSWER;
  return last.notFound || last.claims.length === 0 ? STATES_NOT_IN_CODE : claims(last.claims);
}

/**
 * FR-37 export (TC-101): one sheet row per `ask`-path question per run, every run complete for the set (else
 * run_incomplete), each run under its own random code of three letters, rows shuffled (crypto Fisher-Yates). The sheet
 * holds no condition, eval_run, qa_id, refusal reason, model, time or token count; the key maps each row to them and
 * names the question file's sha256, the revision graded against.
 */
export function exportSheet(db: Database, set: QuestionSet, runs: string[]): { sheet: string; key: string; rows: number } {
  const byId = new Map(set.questions.map((q) => [q.id, q]));
  const codes = new Set<string>();
  const lines: { code: string; run: string; row: EvalRow; q: Question }[] = [];
  for (const run of runs) {
    const { complete, qa_ids: qaIds } = computeResults(db, run, set);
    if (!complete) {
      throw new ChaError('conflict', 'run_incomplete', `Eval run ${run} has an error or a missing row for ${set.stem}: only a complete run is graded (05 section 6.6).`);
    }
    let code: string;
    do {
      code = Array.from({ length: 3 }, () => String.fromCharCode(65 + randomInt(26))).join('');
    } while (codes.has(code) || code === 'CHA'); // a code never spells a condition (DD-13's only three-letter name is cha)
    codes.add(code);
    const rows = new Map(evalRunRows(db, run).map((r) => [r.id, r]));
    for (const [id, qaId] of Object.entries(qaIds)) lines.push({ code, run, row: rows.get(qaId)!, q: byId.get(id)! });
  }
  for (let i = lines.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [lines[i], lines[j]] = [lines[j]!, lines[i]!];
  }
  const name = (i: number) => `r${String(i + 1).padStart(3, '0')}`;
  const sheet = lines.map(({ code, row, q }, i) => [name(i), code, ...goldCells(q), sheetAnswer(row), '', '', '', '']);
  const key = lines.map(({ code, run, row, q }, i) => [name(i), code, row.condition, run, row.id, q.id, set.sha256]);
  return { sheet: csv([[...SHEET_COLUMNS], ...sheet]), key: csv([[...KEY_COLUMNS], ...key]), rows: lines.length };
}

export interface ConditionGrades {
  eval_runs: string[]; rows: number;
  accuracy: { points: number; max: number; rate: number | null }; // 05 metric 3: points / (2 x rows)
  support: { yes: number; no: number; rate: number | null }; // yes / (yes + no); rows with no citation are blank
  fact_recall: { questions: number; rate: number | null }; // 05 metric 7 over answerable rows; null unless all are counted
}
/** The grades results file (05 section 4.7: recomputable from the committed sheet and key, which the hashes name). */
export interface Grades { sheet_sha256: string; key_sha256: string; questions_sha256: string; conditions: Record<string, ConditionGrades> }

/** A grade-file error naming the file and the row (FR-37's import and the judge's inputs, judge.ts). */
export const badGradeFile = (file: string, row: string | null, rule: string) =>
  new ChaError('invalid', 'bad_grade_file', `${basename(file)}${row === null ? '' : ` row ${row}`}: ${rule}.`);

/** A CSV's named columns per row (exact header names, any order, extra columns ignored), cells trimmed, and its sha256. */
export function readColumns<C extends string>(file: string, columns: readonly C[]) {
  const bytes = readFileSync(file);
  const [header = [], ...body] = parseCsv(bytes.toString('utf8'));
  const at = columns.map((c) => header.map((h) => h.trim()).indexOf(c));
  const missing = columns.filter((_, i) => at[i] === -1);
  if (missing.length > 0) throw badGradeFile(file, null, `no column ${missing.join(', ')}`);
  const cell = (s = '') => s.trim().replace(/^'(?=[=+\-@])/, ''); // undo csvField's formula guard
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    rows: body.map((r) => Object.fromEntries(columns.map((c, i) => [c, cell(r[at[i]!])])) as Record<C, string>),
  };
}

export type KeyRow = Record<(typeof KEY_COLUMNS)[number], string>;
/** An FR-37 key: each row once, of this question file's sha256, a built condition and a question of the set. */
export function readKey(set: QuestionSet, keyFile: string): { sha256: string; rows: KeyRow[]; byRow: Map<string, KeyRow> } {
  const questions = new Set(set.questions.map((q) => q.id));
  const key = readColumns(keyFile, KEY_COLUMNS);
  const byRow = new Map<string, KeyRow>();
  for (const k of key.rows) {
    if (byRow.has(k.row)) throw badGradeFile(keyFile, k.row, 'listed twice');
    if (k.questions_sha256 !== set.sha256) {
      throw badGradeFile(keyFile, k.row, `questions_sha256 differs from ${set.stem}'s: the sheet was graded against another revision of the questions`);
    }
    if (!(BUILT_CONDITIONS as readonly string[]).includes(k.condition)) throw badGradeFile(keyFile, k.row, `unknown condition ${k.condition}`);
    if (!questions.has(k.question_id)) throw badGradeFile(keyFile, k.row, `question ${k.question_id} is not in ${set.stem}`);
    byRow.set(k.row, k);
  }
  return { ...key, byRow };
}

/**
 * FR-37 import (TC-101): the graded sheet joined to its key by `row`, then rates per condition. Header names match exactly,
 * in any order, extra columns ignored; rows in any order. Every key row names this question file's sha256 and is graded
 * exactly once with its code and question_id; accuracy is 0, 1 or 2; support yes, no or blank; facts_present blank or 0
 * to the question's gold facts. Anything else is bad_grade_file, naming the file and the row.
 */
export function importGrades(set: QuestionSet, sheetFile: string, keyFile: string): Grades {
  const bad = badGradeFile;
  const questions = new Map(set.questions.map((q) => [q.id, q]));
  const { byRow: keyed, ...key } = readKey(set, keyFile);
  const sheet = readColumns(sheetFile, ['row', 'code', 'question_id', 'accuracy', 'support', 'facts_present'] as const);
  const graded = new Map<string, { accuracy: number; support: string; facts: number | null }>();
  for (const s of sheet.rows) {
    const k = keyed.get(s.row);
    if (!k) throw bad(sheetFile, s.row, 'not in the key');
    if (graded.has(s.row)) throw bad(sheetFile, s.row, 'graded twice');
    if (s.code !== k.code || s.question_id !== k.question_id) throw bad(sheetFile, s.row, 'code or question_id differs from the key');
    if (!/^[012](\.0*)?$/.test(s.accuracy)) throw bad(sheetFile, s.row, 'accuracy must be 0, 1 or 2');
    const support = s.support.toLowerCase();
    if (!['yes', 'no', ''].includes(support)) throw bad(sheetFile, s.row, 'support must be yes, no or blank');
    const most = questions.get(k.question_id)!.gold_facts.length;
    const facts = s.facts_present === '' ? null : /^\d+(\.0*)?$/.test(s.facts_present) ? Number(s.facts_present) : NaN;
    if (facts !== null && !(facts <= most)) throw bad(sheetFile, s.row, `facts_present must be blank or 0 to ${most}`);
    graded.set(s.row, { accuracy: Number(s.accuracy), support, facts });
  }
  const ungraded = [...keyed.keys()].find((r) => !graded.has(r));
  if (ungraded !== undefined) throw bad(sheetFile, ungraded, 'missing: every key row is graded once');

  const conditions: Record<string, ConditionGrades> = {};
  for (const c of BUILT_CONDITIONS) {
    const rows = key.rows.filter((k) => k.condition === c).map((k) => ({ ...graded.get(k.row)!, run: k.eval_run, q: questions.get(k.question_id)! }));
    if (rows.length === 0) continue;
    const points = total(rows.map((r) => r.accuracy));
    const [yes, no] = ['yes', 'no'].map((v) => rows.filter((r) => r.support === v).length) as [number, number];
    const answerable = rows.filter((r) => r.q.answerable);
    conditions[c] = {
      eval_runs: [...new Set(rows.map((r) => r.run))].sort(), rows: rows.length,
      accuracy: { points, max: 2 * rows.length, rate: rate(points, 2 * rows.length) },
      support: { yes, no, rate: rate(yes, yes + no) },
      fact_recall: {
        questions: answerable.length,
        rate: answerable.every((r) => r.facts !== null && r.q.gold_facts.length > 0) ? mean(answerable.map((r) => r.facts! / r.q.gold_facts.length)) : null,
      },
    };
  }
  return { sheet_sha256: sheet.sha256, key_sha256: key.sha256, questions_sha256: set.sha256, conditions };
}
