// Shared parts of the peer-study tools (07 CHA-45a, CHA-45b; 05 sections 5.3-5.7): protocol.json, the Latin-square sequences,
// the session-file formats and their readers. No entry point (design F11): study_session.ts, study_chat.ts and
// study_analysis.ts each bundle this module, and an entry-point check inlined into a bundle would be true in all three.
// Node standard library and config.ts only, so the timer and the chat never load node:sqlite.
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, truncateSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { ChaError } from '../src/core/config';

export const CONDITIONS = ['IG', 'LN', 'CHA'] as const;
export type StudyCondition = (typeof CONDITIONS)[number];
export const SETS = ['A', 'B', 'C'] as const;
export type StudySet = (typeof SETS)[number];
/** 05:722-729: block positions 1-3 of each sequence, as (condition, question set). */
export const SEQUENCES = {
  S1: [['IG', 'A'], ['LN', 'B'], ['CHA', 'C']], S2: [['LN', 'C'], ['CHA', 'A'], ['IG', 'B']],
  S3: [['CHA', 'B'], ['IG', 'C'], ['LN', 'A']], S4: [['CHA', 'C'], ['LN', 'B'], ['IG', 'A']],
  S5: [['IG', 'B'], ['CHA', 'A'], ['LN', 'C']], S6: [['LN', 'A'], ['IG', 'C'], ['CHA', 'B']],
} as const satisfies Record<string, readonly (readonly [StudyCondition, StudySet])[]>;
export type Sequence = keyof typeof SEQUENCES;
export const PARTICIPANT = /^(PILOT|S\d{2})$/;

/**
 * The CHA checkout: eval/ (under Vitest) and dist/ (bundles) both sit one level below it. Defaults are absolute, because
 * the participant's terminal starts in the evaluation repository, whose working tree must stay clean (05:688).
 */
export const ROOT = join(__dirname, '..');
export const DEFAULTS = {
  protocol: join(ROOT, 'eval', 'study', 'protocol.json'),
  data: join(ROOT, 'eval', 'study', 'data'), // git-ignored; local and never synced (05:1026-1027)
  settings: join(ROOT, 'eval', 'study', 'settings.json'),
};

declare const CHA_TOOLS_COMMIT: string | undefined;
/**
 * The commit the study tools were built from, recorded in every block and chat start (design F11: they may change after
 * the pilot until `study-protocol-frozen`). esbuild.mjs defines it; "source" when run unbundled, as under Vitest.
 */
export const TOOLS_COMMIT = typeof CHA_TOOLS_COMMIT === 'string' ? CHA_TOOLS_COMMIT : 'source';

export const sha256 = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex');
/**
 * C0 and C1 control characters except newline and tab (as cha.ts cleanText): no escape sequence reaches the terminal.
 * ponytail: bidi controls (U+202A-U+202E, U+2066-U+2069) stay; add them here if a pilot reply shows reordered text.
 */
export const plain = (s: string): string => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
/** Wall-clock time of a record: comparable with qa_log.created_at (Date.now()); elapsed times use a monotonic clock. */
export const stamp = () => {
  const ms = Date.now();
  return { at: new Date(ms).toISOString(), at_ms: ms };
};
/** One JSON Lines record. A single append per record, so a reader sees whole lines or an unfinished last line. */
export const append = (file: string, record: object): void => appendFileSync(file, `${JSON.stringify(record)}\n`);

/** protocol.json, version 1 (spec 2.2): frozen with `study-protocol-frozen` (05:905). */
export interface Protocol {
  version: 1; cap_s: number; wrapup_s: number; vscode_version: string; vsix_sha256: string;
  sets: Record<StudySet, { file: string; sha256: string }>; practice: string[]; bootstrap_resamples: number;
  seeds: { assignment: number; bootstrap: number; grader2: number }; participants: Record<string, Sequence>;
}

/** Validates the fields; set files, hashes and versions may still be blank (`assign` writes them so). Errors name the field, never a value. */
export function loadProtocol(file: string): Protocol {
  const bad = (field: string, rule: string) => new ChaError('invalid', 'bad_protocol', `${file}: ${field} ${rule}.`);
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    throw new ChaError('not_found', 'no_protocol', `${file} cannot be read: write it with study_analysis.js assign.`);
  }
  let p: Record<string, unknown>;
  try {
    p = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw bad('the file', 'must be JSON');
  }
  const obj = (v: unknown, field: string) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw bad(field, 'must be an object');
    return v as Record<string, unknown>;
  };
  const int = (v: unknown, field: string, min: number, max: number) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw bad(field, `must be an integer from ${min} to ${max}`);
  };
  const str = (v: unknown, field: string) => {
    if (typeof v !== 'string') throw bad(field, 'must be a string');
  };
  obj(p, 'the file');
  if (p.version !== 1) throw bad('version', 'must be 1');
  int(p.cap_s, 'cap_s', 60, 900);
  int(p.wrapup_s, 'wrapup_s', 0, 120);
  int(p.bootstrap_resamples, 'bootstrap_resamples', 1_000, 100_000);
  str(p.vscode_version, 'vscode_version');
  str(p.vsix_sha256, 'vsix_sha256');
  const sets = obj(p.sets, 'sets');
  for (const s of SETS) {
    const set = obj(sets[s], `sets.${s}`);
    str(set.file, `sets.${s}.file`);
    str(set.sha256, `sets.${s}.sha256`);
  }
  if (!Array.isArray(p.practice) || p.practice.length !== 3 || !p.practice.every((x) => typeof x === 'string')) {
    throw bad('practice', 'must be a list of 3 strings');
  }
  const seeds = obj(p.seeds, 'seeds');
  for (const k of ['assignment', 'bootstrap', 'grader2']) int(seeds[k], `seeds.${k}`, 0, 2 ** 32 - 1);
  for (const [code, sequence] of Object.entries(obj(p.participants, 'participants'))) {
    if (!PARTICIPANT.test(code)) throw bad('participants', 'keys must be PILOT or S followed by two digits');
    if (typeof sequence !== 'string' || !Object.hasOwn(SEQUENCES, sequence)) throw bad(`participants.${code}`, 'must be one of S1-S6');
  }
  return p as unknown as Protocol;
}

export interface Block { participant: string; position: number; sequence: Sequence; condition: StudyCondition; set: StudySet }

/** The block a participant does at a position (05:713-736). */
export function blockOf(p: Protocol, participant: string, position: number): Block {
  const sequence = Object.hasOwn(p.participants, participant) ? p.participants[participant] : undefined;
  if (sequence === undefined) throw new ChaError('invalid', 'bad_argument', 'The participant code is not in protocol.json.');
  if (!Number.isInteger(position) || position < 1 || position > 3) throw new ChaError('invalid', 'bad_argument', 'The position must be 1, 2 or 3.');
  const [condition, set] = SEQUENCES[sequence][position - 1]!;
  return { participant, position, sequence, condition, set };
}

/** A set's file (absolute, or relative to the checkout) and hash; both must be filled before a session or a sheet. */
export function setFile(p: Protocol, set: StudySet): { file: string; sha256: string } {
  const { file, sha256: hash } = p.sets[set];
  if (file.trim() === '' || !/^[0-9a-f]{64}$/.test(hash)) {
    throw new ChaError('invalid', 'bad_protocol', `protocol.json: sets.${set}.file and sets.${set}.sha256 must be filled in first.`);
  }
  return { file: resolve(ROOT, file), sha256: hash };
}

/** `<data>/<code>/block<k>.jsonl` (timer), `.chat.jsonl` (chat) or `.asks.json` (asks). */
export const blockPath = (data: string, code: string, position: number, ext = '.jsonl'): string => join(data, code, `block${position}${ext}`);

export type StudyRecord = { type: string } & Record<string, unknown>;
export interface DisplayRecord { type: 'display'; question_id: string; index: number; at: string; at_ms: number }
export interface AnswerRecord {
  type: 'answer'; question_id: string; index: number; at: string; at_ms: number; elapsed_ms: number | null; answer: string;
  evidence: string; confidence: number | null; timeout: boolean; skip: boolean; interrupted: boolean;
}

/**
 * A session file's records: [] for a missing file. A last line with no newline is ignored: the timer may be mid-append
 * while the chat reads. A malformed complete line is bad_session_file naming the file and line.
 * ponytail: two processes share one folder through append-only files and this rule, with no lock; a record longer than one
 * write could be read torn once. Add a lock file if a pilot ever shows one.
 */
export function readRecords(file: string): StudyRecord[] {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
  const lines = text.split('\n');
  lines.pop();
  return lines.map((line, i) => {
    let r: unknown;
    try { r = JSON.parse(line); } catch { r = undefined; }
    if (typeof r !== 'object' || r === null || typeof (r as { type?: unknown }).type !== 'string') {
      throw new ChaError('invalid', 'bad_session_file', `${file}:${i + 1}: not a session record.`);
    }
    return r as StudyRecord;
  });
}

/**
 * Before a restarted tool appends to its own session file: cuts off an unterminated last line (a record cut short by a
 * crash), keeping every complete record, so the next record starts a line of its own and never makes it malformed.
 */
export function dropUnfinishedLine(file: string): void {
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw e;
  }
  if (bytes.length > 0 && bytes.at(-1) !== 0x0a) truncateSync(file, bytes.lastIndexOf(0x0a) + 1);
}

/** The question on screen: the last display with no later answer for it, else null. */
export function openQuestion(records: StudyRecord[]): string | null {
  let open: string | null = null;
  for (const r of records) {
    if (r.type === 'display') open = r.question_id as string;
    else if (r.type === 'answer' && r.question_id === open) open = null;
  }
  return open;
}

/** Strict parseArgs; its own errors become bad_argument (exit 2). */
export function studyArgs<T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, strict: true, allowPositionals: false }).values;
  } catch (e) {
    throw new ChaError('invalid', 'bad_argument', (e as Error).message);
  }
}
export function participantArg(v: unknown): string {
  if (typeof v !== 'string' || !PARTICIPANT.test(v)) throw new ChaError('invalid', 'bad_argument', '--participant must be PILOT or S followed by two digits.');
  return v;
}
export function positionArg(v: unknown): number {
  if (typeof v !== 'string' || !/^[1-3]$/.test(v)) throw new ChaError('invalid', 'bad_argument', '--position must be 1, 2 or 3.');
  return Number(v);
}
/** One line for the terminal: the tool, the error code and its message (no stack; never a key: llm.ts scrubs its messages). */
export const errorLine = (tool: string, e: unknown): string =>
  plain(`${tool}: ${e instanceof ChaError ? `${e.code}: ${e.message}` : `internal_error: ${e instanceof Error ? e.message : String(e)}`}`).replace(/\n/g, ' ');
