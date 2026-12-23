// The runner behind `cha eval` (04 section 3.15; FR-34, NFR-05, NFR-10). It asks each `ask`-path question through
// answer.ask() with its eval_run, then computes every metric from qa_log alone, so live, record, replay and --from-log
// runs share one computation path. No model call of its own. Results hold ids, enums, counts and times only: no
// question, repository or model text (SEC-08).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ask, type AskOptions, type RefusalReason } from '../src/core/answer';
import { ChaError, isFullSha, safeRelPath } from '../src/core/config';
import { cassetteKey as canonicalSha256 } from '../src/core/llm';
import type { Policy } from '../src/core/redact';
import { evalRunRows, getSnapshot, indexedLineCount, type Database, type RepoRow } from '../src/core/store';
import type { Reason } from '../src/core/validator';

export type QuestionType = 'locate' | 'trace' | 'explain' | 'impact' | 'ownership' | 'unanswerable';
const TYPES: readonly string[] = ['locate', 'trace', 'explain', 'impact', 'ownership', 'unanswerable'] satisfies QuestionType[];
export interface Span { path: string; start_line: number; end_line: number }
/** FR-34's subset of 05 section 3.5; other fields of a line are ignored here (the schema test checks them). */
export interface Question {
  id: string; question: string; answerable: boolean; type: QuestionType; answer_path: 'ask' | 'risk';
  evidence: Span[]; alt_evidence: Span[];
}
/** `sha`: the commit the file declares (05 section 3.5, one per file), or null for the FR-34 subset, which declares none. */
export interface QuestionSet { questions: Question[]; sha256: string; stem: string; sha: string | null }

const REASONS = ['schema_invalid', 'path_not_found', 'bad_range', 'quote_too_short', 'quote_not_in_span', 'outside_context'] as const satisfies readonly Reason[];
const REFUSALS = ['no_context', 'model_output_invalid', 'model_not_found', 'no_valid_claims'] as const satisfies readonly RefusalReason[];
const MAX_QUESTION = 2_000; // qa_log.question CHECK, as checkQuestion

/**
 * FR-34 subset checks (05 section 3.5): one JSON object per UTF-8 line, blank lines skipped; id, question, answerable,
 * type; answerable false exactly for type unanswerable (05:291); answer_path ask or risk, default risk for ownership;
 * gold spans with safe relative paths and 1 <= start <= end; a declared sha is a full commit SHA, the same on every line
 * that has one. Ids and question texts are unique: qa_log rows join their question on (eval_run, question text) (D20).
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
    const spans = (key: 'evidence' | 'alt_evidence'): Span[] => {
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
      evidence: spans('evidence'), alt_evidence: spans('alt_evidence'),
    };
    if (ids.has(q.id)) throw fail(line, `duplicate id ${q.id}`);
    if (texts.has(q.question)) throw fail(line, 'duplicate question text (rows join their question by its text)');
    ids.add(q.id);
    texts.add(q.question);
    questions.push(q);
  }
  if (questions.length === 0) throw fail(null, 'no questions');
  return { questions, sha256: createHash('sha256').update(bytes).digest('hex'), stem: name.slice(0, -'.jsonl'.length), sha };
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
 * Asks each `ask`-path question once, in file order, with the run's eval_run and repetition. ask() writes one row per
 * question, errors included; an error is logged and the run goes on, except a policy refusal, which stops it. An
 * eval_run that already has rows is refused before the first question, so two runs never merge (eval_run_exists).
 */
export async function runQuestions(db: Database, snapshot: RepoRow, questions: Question[], opts: {
  config: AskOptions['config']; policy: Policy; evalRun: string; repetition: number; log: (line: string) => void;
}): Promise<void> {
  if (evalRunRows(db, opts.evalRun).length > 0) {
    throw new ChaError('conflict', 'eval_run_exists', `This database already has qa_log rows for eval run ${opts.evalRun}: run cha eval again.`);
  }
  for (const q of questions.filter((x) => x.answer_path === 'ask')) {
    const t = performance.now();
    const ms = () => Math.round(performance.now() - t);
    try {
      const r = await ask(db, snapshot, q.question, { config: opts.config, policy: opts.policy, evalRun: opts.evalRun, repetition: opts.repetition });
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

type Status = 'answered' | 'refused' | 'error' | 'missing' | 'not_scored';
export interface QuestionResult {
  id: string; type: QuestionType; answerable: boolean; answer_path: 'ask' | 'risk'; status: Status;
  refusal_reason: string | null; error: string | null;
  claims: { total: number; valid: number; schema_invalid: number } | null;
  citations: { total: number; valid: number; by_reason: Record<string, number> } | null;
  tokens_in: number | null; tokens_out: number | null; hit_at_8: boolean | null;
}
/** One qa_log.validation entry (D13): a claim dropped as schema_invalid, or a claim with one verdict per citation. */
interface Entry { ok: boolean; reason?: string; citations: { reason: string }[] }
interface Retrieved { path: string; start: number; end: number }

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

/** 05 metric 2 (k = 8): a gold or alternative span shares a path and at least one line with a retrieved chunk. */
function hitAt8(q: Question, retrieved: Retrieved[]): boolean | null {
  const gold = [...q.evidence, ...q.alt_evidence];
  if (!q.answerable || gold.length === 0) return null;
  return retrieved.slice(0, 8).some((r) => gold.some((s) => s.path === r.path && r.start <= s.end_line && s.start_line <= r.end));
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
  const hits = scored.flatMap((q) => (q.hit_at_8 === null ? [] : [q.hit_at_8]));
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
    tokens: {
      calls: tokensIn.length, in_total: total(tokensIn), out_total: total(tokensOut), in_mean: mean(tokensIn), out_mean: mean(tokensOut),
      in_p95: percentile(tokensIn, 95), out_p95: percentile(tokensOut, 95),
    },
    retrieval_hit_at_8: { hits: hits.filter(Boolean).length, of: hits.length },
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
  const questions = set.questions.map((q): QuestionResult => {
    const base = {
      id: q.id, type: q.type, answerable: q.answerable, answer_path: q.answer_path, refusal_reason: null, error: null,
      claims: null, citations: null, tokens_in: null, tokens_out: null, hit_at_8: null,
    };
    if (q.answer_path === 'risk') return { ...base, status: 'not_scored' }; // RQ4 routing to riskReport is CHA-35/CHA-43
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
    return {
      ...own, status: r.refused ? 'refused' : 'answered', ...score(JSON.parse(r.validation) as Entry[]),
      hit_at_8: hitAt8(q, JSON.parse(r.retrieved) as Retrieved[]),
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
