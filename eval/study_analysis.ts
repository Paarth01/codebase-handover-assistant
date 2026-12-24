// The peer-study analysis (07 CHA-45b; 05 sections 5.3, 5.10, 6.2-6.6, 9.1-9.2), frozen with `study-protocol-frozen`
// (05:905): the Latin-square assignment with recorded seeds, the blind grading sheet of session answers, the second
// grader's stratified sample, Cohen's kappa (T19), CHA asks per question from a session's qa_log, and the RQ1 statistics.
// Plain TypeScript statistics (05:567): median, nearest-rank percentiles, a seeded bootstrap and kappa. Grading sheets, keys
// and graded copies hold participants' answers, so they live in the git-ignored data folder; the analyse JSON holds no
// answer, evidence or chat text and is the only output that may be committed (05:1026).
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ChaError, exitCode } from '../src/core/config';
import { mulberry32 } from '../src/core/secret-samples';
import { open, type Database } from '../src/core/store';
import { csv, goldCells, loadQuestions, parseCsv, percentile, SHEET_COLUMNS, type Question, type QuestionSet } from './run_eval';
import {
  blockOf, blockPath, CONDITIONS, DEFAULTS, errorLine, loadProtocol, participantArg, positionArg, readRecords, ROOT, SEQUENCES, setFile,
  SETS, sha256, studyArgs, TOOLS_COMMIT, type AnswerRecord, type Block, type Protocol, type Sequence, type StudyCondition, type StudyRecord,
  type StudySet,
} from './study_protocol';

// ---------------------------------------------------------------------------------------------------------------------
// Statistics (05:567: a few lines each, tested on hand-computed examples)

/** Fisher-Yates on a copy. */
export function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 05:731-736: participants 1-6 get S1-S6 in a seeded random order, 7-9 get S1-S3 likewise, 10 gets S4; the pilot S1 (05:852). */
export function assign(seed: number): Record<string, Sequence> {
  const rand = mulberry32(seed);
  const order = [...shuffled(Object.keys(SEQUENCES) as Sequence[], rand), ...shuffled(['S1', 'S2', 'S3'] as Sequence[], rand), 'S4' as const];
  return { PILOT: 'S1', ...Object.fromEntries(order.map((s, i) => [`S${String(i + 1).padStart(2, '0')}`, s])) };
}

/** The mean of the middle two for an even count; null for none. */
export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** 05 section 6.3: resample with replacement from one seeded stream; the nearest-rank 2.5th and 97.5th percentiles. */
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

/** Unweighted Cohen's kappa over any categories (05:439, 05:879): null when there are no pairs or p_e is 1. */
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

/**
 * 05:878: per stratum (sorted), its rows sorted and shuffled from one seeded stream, keeping ceil(share x size); the kept
 * rows in order. ponytail: per-stratum ceilings give at least the share in every stratum but more rows in all (36 of 108 for
 * 18 strata of 6); largest-remainder allocation gives exactly ceil(share x N) if the second grader's time is short (Q-S6).
 */
export function stratifiedSample(rows: readonly { row: string; stratum: string }[], share: number, seed: number): string[] {
  const rand = mulberry32(seed);
  const kept: string[] = [];
  for (const stratum of [...new Set(rows.map((r) => r.stratum))].sort()) {
    const ids = rows.filter((r) => r.stratum === stratum).map((r) => r.row).sort();
    kept.push(...shuffled(ids, rand).slice(0, Math.ceil(share * ids.length - 1e-9))); // 0.2 x 15 is 3.0000000000000004
  }
  return kept.sort();
}

export type Status = 'met' | 'missed' | 'not_run';
/** 05 section 9.2, rules 1-4 in order. Rule 3 also needs three of T4, T5, T7 and T8 (automated runs): the report applies it. */
export function rq1(n: number, medianR: number | null, lo: number | null, s: { T1: Status; T2: Status; T3: Status }):
  'incomplete' | 'failure' | 'success_if_g1' | 'partial' {
  if (n < 6 || medianR === null) return 'incomplete';
  if (medianR <= 0 || s.T2 === 'missed' || s.T3 === 'missed') return 'failure';
  if (s.T1 === 'met' && lo !== null && lo > 0 && s.T2 === 'met' && s.T3 === 'met') return 'success_if_g1';
  return 'partial';
}

// ---------------------------------------------------------------------------------------------------------------------
// Files

const KEY_COLUMNS = ['row', 'code', 'participant', 'sequence', 'position', 'condition', 'set', 'question_id', 'questions_sha256'] as const;
const badGrade = (file: string, row: string | null, rule: string) =>
  new ChaError('invalid', 'bad_grade_file', `${basename(file)}${row === null ? '' : ` row ${row}`}: ${rule}.`);
const cell = (s = '') => s.trim().replace(/^'(?=[=+\-@])/, ''); // undo csvField's formula guard, as importGrades

/** A CSV with the named columns (exact header names, any order, extra columns kept in `body`). */
function readCsv<C extends string>(file: string, columns: readonly C[]) {
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch {
    throw new ChaError('not_found', 'no_file', `${file} cannot be read.`);
  }
  const [header = [], ...body] = parseCsv(bytes.toString('utf8'));
  const at = columns.map((c) => header.map((h) => h.trim()).indexOf(c));
  const missing = columns.filter((_, i) => at[i] === -1);
  if (missing.length > 0) throw badGrade(file, null, `no column ${missing.join(', ')}`);
  return { sha256: sha256(bytes), header, body, rows: body.map((r) => Object.fromEntries(columns.map((c, i) => [c, cell(r[at[i]!])])) as Record<C, string>) };
}

/** Every output is a new file (wx): nothing is ever overwritten. */
function writeNew(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  try {
    writeFileSync(file, text, { flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new ChaError('invalid', 'file_exists', `${file} exists and is never overwritten.`);
    throw e;
  }
}
const refuseExisting = (...files: string[]) => {
  for (const f of files) if (existsSync(f)) throw new ChaError('invalid', 'file_exists', `${f} exists and is never overwritten.`);
};

/** Sheets, keys and samples hold participants' answers: inside the checkout only under the git-ignored folders (05:1026). */
function privateOut(file: string): string {
  const f = resolve(file);
  const rel = relative(ROOT, f).replaceAll('\\', '/');
  if (!rel.startsWith('../') && !isAbsolute(rel) && !/^eval\/study\/(data|private)\//.test(rel)) {
    throw new ChaError('invalid', 'bad_argument', `${file} is inside the CHA checkout: sheets and keys hold participants' answers, so they go under eval/study/data/ (git-ignored).`);
  }
  return f;
}

// ---------------------------------------------------------------------------------------------------------------------
// sheet (05:876): the blind grading sheet of session answers, in FR-37's columns so graders use one format and one rubric

/** Each location reduced to its file name (05:876's File.java:120-148 form). ponytail: two files of one name in different folders look alike; keep the last folder too if the module has such names. */
const fileNames = (evidence: string) => evidence.split(/[;,]/).map((x) => x.trim().replace(/^.*[\\/]/, '')).filter(Boolean).join('; ');
const sheetAnswer = (a: AnswerRecord) =>
  (a.skip ? '[skipped]' : `${a.answer.trim() || '[no answer]'}${a.evidence.trim() ? ` [${fileNames(a.evidence)}]` : ''}`);
const answersOf = (records: StudyRecord[]) => records.filter((r) => r.type === 'answer') as unknown as AnswerRecord[];

export function studySheet(protocol: Protocol, data: string, participants: string[]): { sheet: string; key: string; rows: number } {
  const sets = new Map<StudySet, QuestionSet>();
  const questionSet = (set: StudySet) => {
    const { file, sha256: hash } = setFile(protocol, set);
    const qs = sets.get(set) ?? loadQuestions(file);
    if (qs.sha256 !== hash) throw new ChaError('invalid', 'bad_question_file', `${basename(file)}: its SHA-256 differs from protocol.json.`);
    sets.set(set, qs);
    return qs;
  };
  const codes = new Set<string>();
  const lines: { code: string; block: Block; q: Question; sha: string; a: AnswerRecord }[] = [];
  for (const participant of participants) {
    for (const position of [1, 2, 3]) {
      const file = blockPath(data, participant, position);
      if (!existsSync(file)) continue;
      const block = blockOf(protocol, participant, position);
      const records = readRecords(file);
      const answers = answersOf(records);
      const answered = new Set(answers.map((a) => a.question_id));
      if (records.some((r) => r.type === 'display' && !answered.has(r.question_id as string))) {
        throw new ChaError('invalid', 'block_open', `${file}: a question was shown but never answered: run study_session.js run --resume, or record a deviation.`);
      }
      const qs = questionSet(block.set);
      if (records.find((r) => r.type === 'block_start')?.questions_sha256 !== qs.sha256) { // the key names the revision shown
        throw new ChaError('invalid', 'bad_session_file', `${file}: its block_start records another questions_sha256 than protocol.json's set ${block.set}: its answers were shown from another revision of the set.`);
      }
      let code: string;
      do {
        code = Array.from({ length: 3 }, () => String.fromCharCode(65 + randomInt(26))).join('');
      } while (codes.has(code) || code === 'CHA' || /^(IG|LN)/.test(code)); // a code never spells or starts a condition name
      codes.add(code);
      for (const a of answers) {
        const q = qs.questions.find((x) => x.id === a.question_id);
        if (!q) throw new ChaError('invalid', 'bad_session_file', `${file}: question ${a.question_id} is not in set ${block.set}.`);
        lines.push({ code, block, q, sha: qs.sha256, a });
      }
    }
  }
  for (let i = lines.length - 1; i > 0; i--) { // crypto Fisher-Yates, as exportSheet
    const j = randomInt(i + 1);
    [lines[i], lines[j]] = [lines[j]!, lines[i]!];
  }
  const name = (i: number) => `r${String(i + 1).padStart(3, '0')}`;
  return {
    sheet: csv([[...SHEET_COLUMNS], ...lines.map(({ code, q, a }, i) => [name(i), code, ...goldCells(q), sheetAnswer(a), '', '', '', ''])]),
    key: csv([[...KEY_COLUMNS], ...lines.map(({ code, block: b, q, sha }, i) => [name(i), code, b.participant, b.sequence, b.position, b.condition, b.set, q.id, sha])]),
    rows: lines.length,
  };
}

/** 05:878: the second grader's rows, stratified by condition and question type, grades blanked, in row order. */
export function sampleSheet(sheetFile: string, keyFile: string, seed: number, share: number): { text: string; rows: number; strata: Record<string, number> } {
  const sheet = readCsv(sheetFile, ['row', 'type'] as const);
  const condition = new Map(readCsv(keyFile, ['row', 'condition'] as const).rows.map((k) => [k.row, k.condition]));
  const strata = sheet.rows.map((r) => {
    const c = condition.get(r.row);
    if (c === undefined) throw badGrade(sheetFile, r.row, 'not in the key');
    return { row: r.row, stratum: `${c}|${r.type}` };
  });
  const picked = new Set(stratifiedSample(strata, share, seed));
  const blank = ['accuracy', 'support', 'facts_present', 'notes'].map((c) => sheet.header.map((h) => h.trim()).indexOf(c));
  const kept = sheet.body.map((r, i) => ({ r, id: sheet.rows[i]!.row })).filter(({ id }) => picked.has(id)).sort((x, y) => x.id.localeCompare(y.id))
    .map(({ r }) => r.map((v, i) => (blank.includes(i) ? '' : v)));
  const counts: Record<string, number> = {};
  for (const s of strata) if (picked.has(s.row)) counts[s.stratum] = (counts[s.stratum] ?? 0) + 1;
  return { text: csv([sheet.header, ...kept]), rows: kept.length, strata: counts };
}

/** 05:879 (T19): grader 1's pre-discussion sheet (`a`) against grader 2's sample (`b`), joined on row; blanks skipped and counted. */
export function kappaOf(aFile: string, bFile: string, column: 'accuracy' | 'support') {
  const a = readCsv(aFile, ['row', column] as const);
  const b = readCsv(bFile, ['row', column] as const);
  const first = new Map<string, string>();
  for (const r of a.rows) {
    if (first.has(r.row)) throw badGrade(aFile, r.row, 'listed twice');
    first.set(r.row, r[column]);
  }
  const norm = (file: string, row: string, v: string): string | null => {
    if (v === '') return null;
    if (column === 'accuracy') {
      if (!/^[012](\.0*)?$/.test(v)) throw badGrade(file, row, 'accuracy must be 0, 1 or 2');
      return String(Number(v));
    }
    const s = v.toLowerCase();
    if (s !== 'yes' && s !== 'no') throw badGrade(file, row, 'support must be yes, no or blank');
    return s;
  };
  const pairs: [string, string][] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const r of b.rows) {
    const x = first.get(r.row);
    if (x === undefined) throw badGrade(bFile, r.row, `not in ${basename(aFile)}`);
    if (seen.has(r.row)) throw badGrade(bFile, r.row, 'listed twice');
    seen.add(r.row);
    const [p, q] = [norm(aFile, r.row, x), norm(bFile, r.row, r[column])];
    if (p === null || q === null) skipped++;
    else pairs.push([p, q]);
  }
  const k = cohensKappa(pairs);
  return { column, ...k, skipped, verdict: k.kappa === null ? 'undefined' : k.kappa >= 0.6 ? 'ok' : 'regrade' };
}

// ---------------------------------------------------------------------------------------------------------------------
// asks (05:780, 05:823): CHA asks per question from the session's index copy, read-only

/** Start times of the Ask view's questions (mode cha, no evaluation run), oldest first. answer.ts sets created_at when an ask starts. */
export function askTimes(db: Database): number[] {
  return (db.prepare("SELECT created_at AS t FROM qa_log WHERE mode = 'cha' AND eval_run IS NULL ORDER BY id").all() as unknown as { t: number }[])
    .map((r) => r.t);
}

/**
 * Each ask counts for the question whose window [display, answer] holds its start time (both Date.now(), the clock of
 * created_at); others count as outside. ponytail: attribution by time only; an ask started inside a window counts there
 * even if its answer arrives after the submit.
 */
export function askCounts(times: readonly number[], records: StudyRecord[]): { counts: Record<string, number>; outside: number } {
  const shown = new Map<string, number>();
  const windows: { id: string; from: number; to: number }[] = [];
  for (const r of records) {
    if (r.type === 'display') shown.set(r.question_id as string, r.at_ms as number);
    if (r.type === 'answer') windows.push({ id: r.question_id as string, from: shown.get(r.question_id as string) ?? (r.at_ms as number), to: r.at_ms as number });
  }
  const counts = Object.fromEntries(windows.map((w) => [w.id, 0]));
  let outside = 0;
  for (const t of times) {
    const w = windows.find((x) => x.from <= t && t <= x.to);
    if (w) counts[w.id]! += 1;
    else outside++;
  }
  return { counts, outside };
}

// ---------------------------------------------------------------------------------------------------------------------
// analyse (05 sections 6.2-6.6, 9.1-9.2)

/** 05 section 6.6. Withdrawal (rule 4) deletes the data instead; pilot rows (rule 7) are refused. */
export interface Exclusions {
  participants?: { participant: string; rule: number; reason: string }[];
  blocks?: { participant: string; condition: string; rule: number; reason: string }[];
  questions?: { question_id: string; rule: number; reason: string }[];
}

/** Shape, then every entry against the key: one that matches no key row excludes nothing, so a typo (S4 for S04) is refused. */
function checkExclusions(x: unknown, key: readonly Record<'participant' | 'condition' | 'question_id', string>[]): Required<Exclusions> {
  const bad = (rule: string) => new ChaError('invalid', 'bad_exclusions', `exclusions: ${rule} (05 section 6.6).`);
  if (x !== undefined && (typeof x !== 'object' || x === null || Array.isArray(x))) throw bad('must be one JSON object');
  const o = (x ?? {}) as Record<string, unknown>;
  const kind = Object.keys(o).find((k) => !['participants', 'blocks', 'questions'].includes(k));
  if (kind !== undefined) throw bad(`unknown kind ${kind} (only participants, blocks and questions)`);
  const list = (k: string, ok: (e: Record<string, unknown>) => boolean, rule: string) => {
    const v = o[k] ?? [];
    if (!Array.isArray(v) || !v.every((e) => typeof e === 'object' && e !== null && typeof (e as { reason?: unknown }).reason === 'string'
        && (e as { reason: string }).reason.trim() !== '' && ok(e as Record<string, unknown>))) throw bad(`${k}: ${rule}`);
    return v as never[];
  };
  const ex: Required<Exclusions> = {
    participants: list('participants', (e) => typeof e.participant === 'string' && e.rule === 1, 'each needs participant, rule 1 and a reason'),
    blocks: list('blocks', (e) => typeof e.participant === 'string' && (CONDITIONS as readonly unknown[]).includes(e.condition) && (e.rule === 2 || e.rule === 3),
      'each needs participant, condition, rule 2 or 3 and a reason'),
    questions: list('questions', (e) => typeof e.question_id === 'string' && e.rule === 6, 'each needs question_id, rule 6 and a reason'),
  };
  const unmatched = [
    ...ex.participants.filter((e) => !key.some((k) => k.participant === e.participant)).map((e) => e.participant),
    ...ex.blocks.filter((e) => !key.some((k) => k.participant === e.participant && k.condition === e.condition)).map((e) => `${e.participant} ${e.condition} block`),
    ...ex.questions.filter((e) => !key.some((k) => k.question_id === e.question_id)).map((e) => e.question_id),
  ];
  if (unmatched.length > 0) throw bad(`no key row matches ${unmatched.join(', ')}`);
  return ex;
}

/** One answer row of the results: ids, enums, counts and times only (no answer, evidence or chat text). */
export interface StudyAnswer {
  participant: string; sequence: string; position: number; condition: StudyCondition; set: string; question_id: string; type: string;
  index: number; score: number; elapsed_ms: number | null; t_ms: number; timeout: boolean; skip: boolean; confidence: number | null;
  ln_messages: number | null; ln_pastes: number | null; cha_asks: number | null; excluded: number | null;
}
interface Summary { n: number; median: number | null; lo: number | null; hi: number | null; above_zero: number; values: Record<string, number> }
interface Points { points: number; max: number; rate: number | null }
type ByCondition<T> = Partial<Record<StudyCondition, T>>;

export interface StudyResults {
  protocol_sha256: string; sheet_sha256: string; key_sha256: string; tools: string; cap_s: number;
  bootstrap: { seed: number; resamples: number }; exclusions: Required<Exclusions>; answers: StudyAnswer[];
  participants: { participant: string; sequence: string; paired: boolean; fastest: StudyCondition[]; conditions: ByCondition<{ n: number; T_ms: number; A: number }> }[];
  primary: Summary; secondary: { cha_vs_ln: Summary; ln_vs_ig: Summary }; accuracy: Summary;
  confident_wrong: Record<StudyCondition, { count: number; of: number; rate: number | null }>;
  by_type: Record<string, ByCondition<Points>>;
  sensitivity: { correct_only: Summary; score_1_correct: Summary };
  cumulative: ({ s: number } & Record<StudyCondition, { correct: number; of: number }>)[];
  checks: { by_position: Record<string, { n: number; median_t_ms: number | null }>; by_set: Record<string, Points>;
    cha_halves: { first: { n: number; median_t_ms: number | null }; rest: { n: number; median_t_ms: number | null } } };
  usage: Record<string, { ln_messages: number | null; ln_pastes: number | null; cha_asks: number | null }>;
  statuses: { T1: Status; T2: Status; T3: Status; T11: Status };
  rq1: ReturnType<typeof rq1>;
}

export interface AnalyseInput { protocol: Protocol; protocolSha256: string; data: string; sheetFile: string; keyFile: string; exclusions?: Exclusions }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const sumOrNull = (xs: (number | null)[]) => (xs.some((x) => x !== null) ? sum(xs.filter((x): x is number => x !== null)) : null);
const ratio = (n: number, of: number) => (of > 0 ? n / of : null);
const EPS = 1e-9; // targets compare decimal margins with binary floats

/**
 * The RQ1 statistics from a graded sheet (final scores after discussion, 05:881), its key and the session files. Validation
 * as importGrades: exact header names, every key row graded once with its code and question_id, accuracy 0/1/2, each key
 * row's questions_sha256 equal to the protocol's, and each key row joined to exactly one answer record.
 */
export function analyse(o: AnalyseInput): StudyResults {
  const { protocol } = o;
  const cap = protocol.cap_s * 1000;
  const key = readCsv(o.keyFile, KEY_COLUMNS);
  const sheet = readCsv(o.sheetFile, ['row', 'code', 'question_id', 'type', 'accuracy'] as const);
  const keyed = new Map<string, Record<(typeof KEY_COLUMNS)[number], string>>();
  for (const k of key.rows) {
    const bad = (rule: string) => badGrade(o.keyFile, k.row, rule);
    if (keyed.has(k.row)) throw bad('listed twice');
    if (k.participant === 'PILOT') throw bad('a PILOT row: pilot data are never analysed (05 section 6.6 rule 7)');
    if (!(CONDITIONS as readonly string[]).includes(k.condition) || !(SETS as readonly string[]).includes(k.set) || !/^[1-3]$/.test(k.position)) {
      throw bad('condition, set or position is not valid');
    }
    if (k.questions_sha256 !== protocol.sets[k.set as StudySet].sha256) throw bad(`questions_sha256 differs from protocol.json's set ${k.set}`);
    keyed.set(k.row, k);
  }
  const ex = checkExclusions(o.exclusions, key.rows);
  const grades = new Map<string, { accuracy: number; type: string }>();
  for (const s of sheet.rows) {
    const bad = (rule: string) => badGrade(o.sheetFile, s.row, rule);
    const k = keyed.get(s.row);
    if (!k) throw bad('not in the key');
    if (grades.has(s.row)) throw bad('graded twice');
    if (s.code !== k.code || s.question_id !== k.question_id) throw bad('code or question_id differs from the key');
    if (!/^[012](\.0*)?$/.test(s.accuracy)) throw bad('accuracy must be 0, 1 or 2');
    grades.set(s.row, { accuracy: Number(s.accuracy), type: s.type });
  }
  const ungraded = [...keyed.keys()].find((r) => !grades.has(r));
  if (ungraded !== undefined) throw badGrade(o.sheetFile, ungraded, 'missing: every key row is graded once');

  const files = new Map<string, unknown>();
  const once = <T>(file: string, read: () => T): T => {
    if (!files.has(file)) files.set(file, read());
    return files.get(file) as T;
  };
  /** LN messages (turns not refused as too long or as queued past their question's end) and pastes per question (05:823, 05:693). */
  const chatCounts = (p: string, k: number) => once(blockPath(o.data, p, k, '.chat.jsonl'), () => {
    const counts = new Map<string, { messages: number; pastes: number }>();
    for (const t of readRecords(blockPath(o.data, p, k, '.chat.jsonl'))) {
      if (t.type !== 'turn' || t.error === 'too_long' || t.error === 'question_ended' || typeof t.question_id !== 'string') continue;
      const c = counts.get(t.question_id) ?? { messages: 0, pastes: 0 };
      counts.set(t.question_id, { messages: c.messages + 1, pastes: c.pastes + (t.paste === true ? 1 : 0) });
    }
    return counts;
  });
  const askFile = (p: string, k: number) => once(blockPath(o.data, p, k, '.asks.json'), () => {
    const f = blockPath(o.data, p, k, '.asks.json');
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { counts: Record<string, number> }).counts : null;
  });
  const excluded = (p: string, c: string, q: string) =>
    (ex.participants.some((e) => e.participant === p) ? 1 : null)
    ?? (ex.questions.some((e) => e.question_id === q) ? 6 : null)
    ?? ex.blocks.find((e) => e.participant === p && e.condition === c)?.rule ?? null;

  const answers: StudyAnswer[] = key.rows.map((k) => {
    const position = Number(k.position);
    const records = once(blockPath(o.data, k.participant, position), () => readRecords(blockPath(o.data, k.participant, position)));
    const matches = answersOf(records).filter((a) => a.question_id === k.question_id);
    if (matches.length !== 1) {
      throw badGrade(o.keyFile, k.row, `${matches.length} answer records for ${k.question_id} in block ${position} of ${k.participant} (exactly 1 needed)`);
    }
    const start = records.find((r) => r.type === 'block_start');
    if (start?.condition !== undefined && start.condition !== k.condition) throw badGrade(o.keyFile, k.row, 'condition differs from the block file');
    const a = matches[0]!;
    const condition = k.condition as StudyCondition;
    const score = a.skip ? 0 : grades.get(k.row)!.accuracy; // 05:793: a skip is incorrect, whatever the grade
    const chat = condition === 'LN' ? chatCounts(k.participant, position).get(k.question_id) ?? { messages: 0, pastes: 0 } : null;
    const asks = condition === 'CHA' ? askFile(k.participant, position) : null;
    return {
      participant: k.participant, sequence: k.sequence, position, condition, set: k.set, question_id: k.question_id, type: grades.get(k.row)!.type,
      index: a.index, score, elapsed_ms: a.elapsed_ms, t_ms: score === 2 && !a.timeout && !a.skip && a.elapsed_ms !== null ? a.elapsed_ms : cap,
      timeout: a.timeout, skip: a.skip, confidence: a.confidence, ln_messages: chat?.messages ?? null, ln_pastes: chat?.pastes ?? null,
      cha_asks: asks === null ? null : asks[k.question_id] ?? 0, excluded: excluded(k.participant, condition, k.question_id),
    };
  }).sort((x, y) => x.participant.localeCompare(y.participant) || x.position - y.position || x.index - y.index);

  const valid = answers.filter((a) => a.excluded === null);
  const blockOfP = (p: string, c: StudyCondition) => valid.filter((a) => a.participant === p && a.condition === c);
  const blockT = (p: string, c: StudyCondition, t: (a: StudyAnswer) => number | null) =>
    median(blockOfP(p, c).map(t).filter((x): x is number => x !== null));
  const people = [...new Set(answers.filter((a) => a.excluded !== 1).map((a) => a.participant))].sort();
  const participants = people.map((p) => {
    const conditions: ByCondition<{ n: number; T_ms: number; A: number }> = {};
    for (const c of CONDITIONS) {
      const xs = blockOfP(p, c);
      if (xs.length > 0) conditions[c] = { n: xs.length, T_ms: median(xs.map((a) => a.t_ms))!, A: sum(xs.map((a) => a.score)) / (2 * xs.length) };
    }
    const best = Math.min(...Object.values(conditions).map((x) => x.T_ms));
    return { participant: p, sequence: answers.find((a) => a.participant === p)!.sequence, paired: Object.keys(conditions).length >= 2,
      fastest: CONDITIONS.filter((c) => conditions[c]?.T_ms === best), conditions };
  });
  const paired = participants.filter((p) => p.paired).map((p) => p.participant); // rule 5: fewer than 2 valid blocks leave
  const { seed, resamples } = { seed: protocol.seeds.bootstrap, resamples: protocol.bootstrap_resamples };
  const summary = (values: Record<string, number>): Summary => {
    const xs = Object.values(values);
    return { n: xs.length, median: median(xs), ...bootstrap(xs, median, resamples, seed), above_zero: xs.filter((v) => v > 0).length, values };
  };
  /** R_p = 1 - T_num / T_den over participants with both blocks valid and T_den > 0 (05:913). */
  const reduction = (num: StudyCondition, den: StudyCondition, t: (a: StudyAnswer) => number | null) => {
    const values: Record<string, number> = {};
    for (const p of paired) {
      const [x, y] = [blockT(p, num, t), blockT(p, den, t)];
      if (x !== null && y !== null && y > 0) values[p] = 1 - x / y;
    }
    return summary(values);
  };
  const correct = (a: StudyAnswer, min: number) => a.score >= min && !a.timeout && !a.skip && a.elapsed_ms !== null;
  const primary = reduction('CHA', 'IG', (a) => a.t_ms);
  const accuracyValues: Record<string, number> = {};
  for (const p of participants) {
    const [cha, ig] = [p.conditions.CHA, p.conditions.IG];
    if (p.paired && cha && ig) accuracyValues[p.participant] = cha.A - ig.A;
  }
  const accuracy = summary(accuracyValues);
  const points = (xs: StudyAnswer[]): Points => ({ points: sum(xs.map((a) => a.score)), max: 2 * xs.length, rate: ratio(sum(xs.map((a) => a.score)), 2 * xs.length) });
  const perCondition = <T>(f: (xs: StudyAnswer[]) => T) => Object.fromEntries(CONDITIONS.map((c) => [c, f(valid.filter((a) => a.condition === c))])) as Record<StudyCondition, T>;
  const confidentWrong = perCondition((xs) => {
    const count = xs.filter((a) => a.score === 0 && a.confidence !== null && a.confidence >= 4).length; // 05:920
    return { count, of: xs.length, rate: ratio(count, xs.length) };
  });
  const byType: Record<string, ByCondition<Points>> = {};
  for (const type of [...new Set(valid.map((a) => a.type))].sort()) {
    const entries = CONDITIONS.map((c) => [c, valid.filter((a) => a.type === type && a.condition === c)] as const);
    byType[type] = Object.fromEntries(entries.filter(([, xs]) => xs.length > 0).map(([c, xs]) => [c, points(xs)]));
  }
  const steps = [...Array.from({ length: Math.ceil(protocol.cap_s / 30) - 1 }, (_, i) => 30 * (i + 1)), protocol.cap_s];
  const medianT = (xs: StudyAnswer[]) => ({ n: xs.length, median_t_ms: median(xs.map((a) => a.t_ms)) });
  const halves = { first: [] as StudyAnswer[], rest: [] as StudyAnswer[] };
  for (const p of people) {
    const xs = blockOfP(p, 'CHA').sort((x, y) => x.index - y.index);
    halves.first.push(...xs.slice(0, Math.ceil(xs.length / 2)));
    halves.rest.push(...xs.slice(Math.ceil(xs.length / 2)));
  }
  const status = (ok: boolean | null): Status => (ok === null ? 'not_run' : ok ? 'met' : 'missed');
  const [cwCha, cwIg] = [confidentWrong.CHA.rate, confidentWrong.IG.rate];
  const [ownCha, ownIg] = [byType.ownership?.CHA?.rate ?? null, byType.ownership?.IG?.rate ?? null];
  const statuses = {
    T1: status(primary.median === null ? null : primary.median >= 0.25 - EPS),
    T2: status(accuracy.median === null ? null : accuracy.median >= -0.05 - EPS),
    T3: status(cwCha === null || cwIg === null ? null : cwCha - cwIg <= 0.05 + EPS),
    T11: status(ownCha === null || ownIg === null ? null : ownCha >= ownIg - EPS),
  };
  return {
    protocol_sha256: o.protocolSha256, sheet_sha256: sheet.sha256, key_sha256: key.sha256, tools: TOOLS_COMMIT, cap_s: protocol.cap_s,
    bootstrap: { seed, resamples }, exclusions: ex, answers, participants, primary,
    secondary: { cha_vs_ln: reduction('CHA', 'LN', (a) => a.t_ms), ln_vs_ig: reduction('LN', 'IG', (a) => a.t_ms) },
    accuracy, confident_wrong: confidentWrong, by_type: byType,
    sensitivity: { // 05:941
      correct_only: reduction('CHA', 'IG', (a) => (correct(a, 2) ? a.elapsed_ms : null)),
      score_1_correct: reduction('CHA', 'IG', (a) => (correct(a, 1) ? a.elapsed_ms : cap)),
    },
    cumulative: steps.map((s) => ({ s, ...perCondition((xs) => ({ correct: xs.filter((a) => correct(a, 2) && a.elapsed_ms! <= s * 1000).length, of: xs.length })) })),
    checks: {
      by_position: Object.fromEntries([1, 2, 3].map((k) => [String(k), medianT(valid.filter((a) => a.position === k))])),
      by_set: Object.fromEntries(SETS.map((s) => [s, points(valid.filter((a) => a.set === s))])),
      cha_halves: { first: medianT(halves.first), rest: medianT(halves.rest) },
    },
    usage: Object.fromEntries(people.map((p) => {
      const xs = valid.filter((a) => a.participant === p);
      return [p, { ln_messages: sumOrNull(xs.map((a) => a.ln_messages)), ln_pastes: sumOrNull(xs.map((a) => a.ln_pastes)), cha_asks: sumOrNull(xs.map((a) => a.cha_asks)) }];
    })),
    statuses, rq1: rq1(primary.n, primary.median, primary.lo, statuses),
  };
}

/** Tables 1-5 of the report (05:1188-1192) with statuses, sensitivity, checks, usage and exclusions; every number with its n. */
export function studyMarkdown(r: StudyResults): string {
  const f = (x: number | null | undefined, d = 3) => (x === null || x === undefined ? 'n/a' : String(Number(x.toFixed(d))));
  const s = (ms: number | null | undefined) => (ms === null || ms === undefined ? 'n/a' : f(ms / 1000, 1));
  const ci = (x: Summary) => `${f(x.median)} [${f(x.lo)}, ${f(x.hi)}]`;
  const pts = (x: Points | undefined) => (x ? `${x.points}/${x.max} (${f(x.rate)})` : 'n/a');
  const out = [
    '## RQ1 peer study (05 section 6)', '',
    `Cap ${r.cap_s} s; bootstrap ${r.bootstrap.resamples} resamples, seed ${r.bootstrap.seed}; tools ${r.tools}.`, '',
    'Table 1: per participant, median t (s) and accuracy by condition (familiarity band added by hand)', '',
    '| Participant | Sequence | IG T | IG A | LN T | LN A | CHA T | CHA A | Measured fastest | Paired |', '|---|---|---|---|---|---|---|---|---|---|',
    ...r.participants.map((p) => `| ${p.participant} | ${p.sequence} | ${CONDITIONS.map((c) => `${s(p.conditions[c]?.T_ms)} | ${f(p.conditions[c]?.A)}`).join(' | ')} | ${p.fastest.join(', ')} | ${p.paired ? 'yes' : 'no (rule 5)'} |`),
    '', 'Table 2: share answered correctly by each step (05 section 6.5)', '', '| s | IG | LN | CHA |', '|---|---|---|---|',
    ...r.cumulative.map((c) => `| ${c.s} | ${CONDITIONS.map((k) => `${c[k].correct} of ${c[k].of}`).join(' | ')} |`),
    '', 'Table 3: median R_p with 95% bootstrap interval', '', '| Comparison | n | Median [95% interval] | Above 0 |', '|---|---|---|---|',
    ...([['CHA vs IG (primary)', r.primary], ['CHA vs LN', r.secondary.cha_vs_ln], ['LN vs IG', r.secondary.ln_vs_ig],
      ['Accuracy A_CHA - A_IG', r.accuracy], ['Sensitivity (a): correct answers only', r.sensitivity.correct_only],
      ['Sensitivity (b): score >= 1 correct', r.sensitivity.score_1_correct]] as const)
      .map(([name, x]) => `| ${name} | ${x.n} | ${ci(x)} | ${x.above_zero} of ${x.n} |`),
    '', 'Table 4: accuracy by question type and condition (points/max)', '', '| Type | IG | LN | CHA |', '|---|---|---|---|',
    ...Object.entries(r.by_type).map(([t, x]) => `| ${t} | ${CONDITIONS.map((c) => pts(x[c])).join(' | ')} |`),
    '', 'Table 5: confident-wrong (score 0, confidence 4 or 5)', '', '| Condition | Count | Of | Rate |', '|---|---|---|---|',
    ...CONDITIONS.map((c) => `| ${c} | ${r.confident_wrong[c].count} | ${r.confident_wrong[c].of} | ${f(r.confident_wrong[c].rate)} |`),
    '', `Statuses: T1 ${r.statuses.T1}, T2 ${r.statuses.T2}, T3 ${r.statuses.T3}, T11 ${r.statuses.T11}. RQ1: ${r.rq1}`
      + ' (success also needs three of T4, T5, T7 and T8 from the automated runs).',
    '', 'Checks: median t (s) by position, accuracy by set, CHA block halves', '',
    ...Object.entries(r.checks.by_position).map(([k, x]) => `- position ${k}: ${s(x.median_t_ms)} (n ${x.n})`),
    ...Object.entries(r.checks.by_set).map(([k, x]) => `- set ${k}: ${pts(x)}`),
    `- CHA first half ${s(r.checks.cha_halves.first.median_t_ms)} (n ${r.checks.cha_halves.first.n}), rest ${s(r.checks.cha_halves.rest.median_t_ms)} (n ${r.checks.cha_halves.rest.n})`,
    '', 'Usage: LN messages and pastes, CHA asks', '', '| Participant | LN messages | LN pastes | CHA asks |', '|---|---|---|---|',
    ...Object.entries(r.usage).map(([p, u]) => `| ${p} | ${f(u.ln_messages)} | ${f(u.ln_pastes)} | ${f(u.cha_asks)} |`),
    '', 'Exclusions (05 section 6.6)', '',
    ...[...r.exclusions.participants.map((e) => `- ${e.participant}, rule ${e.rule}: ${e.reason}`),
      ...r.exclusions.blocks.map((e) => `- ${e.participant} ${e.condition} block, rule ${e.rule}: ${e.reason}`),
      ...r.exclusions.questions.map((e) => `- ${e.question_id}, rule ${e.rule}: ${e.reason}`)],
  ];
  return `${out.join('\n')}\n`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Commands

const USAGE = `usage: node dist/study_analysis.js assign  [--seed <n>] [--bootstrap-seed <n>] [--grader2-seed <n>] [--out <protocol.json>]
       node dist/study_analysis.js sheet   [--participants S01,S02,... | --pilot] [--out-sheet <file>] [--out-key <file>] [--protocol <file>] [--data <dir>]
       node dist/study_analysis.js sample  --sheet <sheet.csv> --key <key.csv> --seed <n> [--share 0.2] [--out <file>]
       node dist/study_analysis.js kappa   --a <graded_g1.csv> --b <graded_g2.csv> [--column accuracy|support] [--json]
       node dist/study_analysis.js asks    --db <session-copy.sqlite> --participant <code> --position <k> [--protocol <file>] [--data <dir>]
       node dist/study_analysis.js analyse --sheet <graded.csv> --key <key.csv> [--exclusions <file.json>] [--out <results.json>] [--protocol <file>] [--data <dir>]
Sheets, keys and graded copies hold participants' answers: they stay under the git-ignored eval/study/data/ (default <data>/grading/).
Only the analyse JSON (no answer, evidence or chat text) may be committed. Outputs are new files: nothing is overwritten.`;

const seedArg = (v: string | undefined, name: string): number => {
  if (v === undefined) return randomInt(2 ** 32);
  if (!/^\d{1,10}$/.test(v) || Number(v) > 2 ** 32 - 1) throw new ChaError('invalid', 'bad_argument', `${name} must be an integer from 0 to 4294967295.`);
  return Number(v);
};
const required = (v: string | undefined, name: string): string => {
  if (v === undefined || v === '') throw new ChaError('invalid', 'bad_argument', `${name} is required.`);
  return v;
};

function command(argv: string[], out: NodeJS.WritableStream): number {
  const [name, ...args] = argv;
  if (name === 'assign') {
    const v = studyArgs(args, { seed: { type: 'string' }, 'bootstrap-seed': { type: 'string' }, 'grader2-seed': { type: 'string' }, out: { type: 'string' } });
    const seeds = { assignment: seedArg(v.seed, '--seed'), bootstrap: seedArg(v['bootstrap-seed'], '--bootstrap-seed'), grader2: seedArg(v['grader2-seed'], '--grader2-seed') };
    const file = resolve(v.out ?? DEFAULTS.protocol);
    const protocol: Protocol = { version: 1, cap_s: 240, wrapup_s: 20, vscode_version: '', vsix_sha256: '',
      sets: { A: { file: '', sha256: '' }, B: { file: '', sha256: '' }, C: { file: '', sha256: '' } }, practice: ['', '', ''],
      bootstrap_resamples: 10_000, seeds, participants: assign(seeds.assignment) };
    writeNew(file, `${JSON.stringify(protocol, null, 2)}\n`);
    out.write(`protocol ${file}\nassignment seed ${seeds.assignment}, bootstrap seed ${seeds.bootstrap}, grader2 seed ${seeds.grader2}\n`
      + `${Object.entries(protocol.participants).map(([p, s]) => `${p} ${s}`).join(', ')}\nFill in the sets, practice questions, VS Code version and VSIX hash, then commit it.\n`);
    return 0;
  }
  if (name === 'sheet') {
    const v = studyArgs(args, { participants: { type: 'string' }, pilot: { type: 'boolean' }, 'out-sheet': { type: 'string' }, 'out-key': { type: 'string' },
      protocol: { type: 'string' }, data: { type: 'string' } });
    const protocol = loadProtocol(v.protocol ?? DEFAULTS.protocol);
    const data = resolve(v.data ?? DEFAULTS.data);
    const codes = v.pilot ? ['PILOT'] : v.participants?.split(',').map((p) => participantArg(p.trim()))
      ?? Object.keys(protocol.participants).filter((p) => p !== 'PILOT' && existsSync(join(data, p))).sort();
    const [sheetFile, keyFile] = [privateOut(v['out-sheet'] ?? join(data, 'grading', 'sheet.csv')), privateOut(v['out-key'] ?? join(data, 'grading', 'key.csv'))];
    refuseExisting(sheetFile, keyFile);
    const r = studySheet(protocol, data, codes);
    writeNew(sheetFile, r.sheet);
    writeNew(keyFile, r.key);
    out.write(`sheet ${sheetFile} (${r.rows} rows)\nkey ${keyFile}: keep it from the graders until grading and the agreement check are done.\n`);
    return 0;
  }
  if (name === 'sample') {
    const v = studyArgs(args, { sheet: { type: 'string' }, key: { type: 'string' }, seed: { type: 'string' }, share: { type: 'string' }, out: { type: 'string' } });
    const seed = seedArg(required(v.seed, '--seed (protocol.json seeds.grader2)'), '--seed');
    const share = Number(v.share ?? '0.2');
    if (!(share > 0 && share <= 1)) throw new ChaError('invalid', 'bad_argument', '--share must be above 0 and at most 1.');
    const file = privateOut(v.out ?? join(DEFAULTS.data, 'grading', 'sheet_g2.csv'));
    refuseExisting(file);
    const r = sampleSheet(required(v.sheet, '--sheet'), required(v.key, '--key'), seed, share);
    writeNew(file, r.text);
    out.write(`sample ${file}: ${r.rows} rows\n${Object.entries(r.strata).map(([k, n]) => `  ${k}: ${n}`).join('\n')}\n`);
    return 0;
  }
  if (name === 'kappa') {
    const v = studyArgs(args, { a: { type: 'string' }, b: { type: 'string' }, column: { type: 'string' }, json: { type: 'boolean' } });
    const column = v.column ?? 'accuracy';
    if (column !== 'accuracy' && column !== 'support') throw new ChaError('invalid', 'bad_argument', '--column must be accuracy or support.');
    const k = kappaOf(required(v.a, '--a'), required(v.b, '--b'), column);
    const f = (x: number | null) => (x === null ? 'n/a' : x.toFixed(3));
    out.write(v.json ? `${JSON.stringify(k)}\n` : `${column}: n ${k.n} (${k.skipped} skipped: blank in either sheet)\nexact agreement ${k.agree} of ${k.n} (${f(k.p_o)})\n`
      + `p_e ${f(k.p_e)}\nkappa ${f(k.kappa)}\nT19: ${k.verdict}\n`);
    return 0;
  }
  if (name === 'asks') {
    const v = studyArgs(args, { db: { type: 'string' }, participant: { type: 'string' }, position: { type: 'string' }, protocol: { type: 'string' }, data: { type: 'string' } });
    const block = blockOf(loadProtocol(v.protocol ?? DEFAULTS.protocol), participantArg(v.participant), positionArg(v.position));
    if (block.condition !== 'CHA') {
      throw new ChaError('invalid', 'wrong_condition', `Block ${block.position} of ${block.participant} is condition ${block.condition}: asks are counted for the CHA block only.`);
    }
    const data = resolve(v.data ?? DEFAULTS.data);
    const records = readRecords(blockPath(data, block.participant, block.position));
    if (records.length === 0) throw new ChaError('not_found', 'no_block', `No block file for block ${block.position} of ${block.participant} under ${data}.`);
    const db = open(resolve(required(v.db, '--db')), { create: false });
    let times: number[];
    try {
      times = askTimes(db);
    } finally {
      db.close();
    }
    const r = askCounts(times, records);
    const file = blockPath(data, block.participant, block.position, '.asks.json');
    writeNew(file, `${JSON.stringify(r)}\n`);
    out.write(`asks ${file}: ${Object.entries(r.counts).map(([q, n]) => `${q} ${n}`).join(', ')}; outside every question ${r.outside}\n`);
    return 0;
  }
  if (name === 'analyse') {
    const v = studyArgs(args, { sheet: { type: 'string' }, key: { type: 'string' }, exclusions: { type: 'string' }, out: { type: 'string' },
      protocol: { type: 'string' }, data: { type: 'string' } });
    const protocolFile = v.protocol ?? DEFAULTS.protocol;
    const protocol = loadProtocol(protocolFile);
    let exclusions: Exclusions | undefined;
    if (v.exclusions !== undefined) {
      try {
        exclusions = JSON.parse(readFileSync(v.exclusions, 'utf8')) as Exclusions;
      } catch {
        throw new ChaError('invalid', 'bad_exclusions', `${v.exclusions} must be readable JSON.`);
      }
    }
    if (v.out !== undefined) refuseExisting(resolve(v.out));
    const r = analyse({ protocol, protocolSha256: sha256(readFileSync(protocolFile)), data: resolve(v.data ?? DEFAULTS.data),
      sheetFile: required(v.sheet, '--sheet'), keyFile: required(v.key, '--key'), exclusions });
    if (v.out !== undefined) writeNew(resolve(v.out), `${JSON.stringify(r, null, 2)}\n`);
    out.write(studyMarkdown(r));
    return 0;
  }
  out.write(`${USAGE}\n`);
  return name === '--help' || name === 'help' ? 0 : 2;
}

/** In-process entry for tests: returns the exit code (04 section 5.4). */
export function main(argv: string[], out: NodeJS.WritableStream = process.stdout): Promise<number> {
  try {
    return Promise.resolve(command(argv, out));
  } catch (e) {
    out.write(`${errorLine('study_analysis', e)}\n`);
    return Promise.resolve(exitCode(e));
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
