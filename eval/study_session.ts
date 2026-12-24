// The session timer of the peer study (07 CHA-45a; 05 sections 5.6-5.7): one block of questions in its own terminal tab.
// Each question is written to the block file before it is shown (crash safety; study_chat.ts reads it for the open
// question), timed with a monotonic clock, closed at the cap after a wrap-up, and answered with an answer, an evidence
// location and a confidence rating. Node standard library plus config.ts (ChaError, exit codes) through study_protocol.ts.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { createInterface, type Interface } from 'node:readline';
import { ChaError, exitCode } from '../src/core/config';
import {
  append, blockOf, blockPath, DEFAULTS, dropUnfinishedLine, errorLine, loadProtocol, openQuestion, participantArg, plain, positionArg,
  readRecords, setFile, sha256, stamp, studyArgs, TOOLS_COMMIT, type StudyRecord,
} from './study_protocol';

export interface PeerQuestion { id: string; type: string; question: string }
const TYPES = ['locate', 'trace', 'explain', 'impact', 'ownership', 'unanswerable'];

/**
 * A peer set as the timer needs it: its bytes must hash to protocol.json's value (an edited file never slips into a
 * session); per line an id (unique), a type and a question of at most 2,000 characters. The full schema check is the
 * questions test.
 */
export function loadPeerSet(file: string, expected: string): PeerQuestion[] {
  const bad = (rule: string) => new ChaError('invalid', 'bad_question_file', `${basename(file)}: ${rule}.`);
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch {
    throw bad('the file cannot be read');
  }
  if (sha256(bytes) !== expected) throw bad('its SHA-256 differs from protocol.json (the file changed after it was hashed)');
  const ids = new Set<string>();
  return bytes.toString('utf8').split('\n').flatMap((line, i) => {
    if (line.trim() === '') return [];
    let q: Record<string, unknown>;
    try { q = JSON.parse(line) as Record<string, unknown>; } catch { throw bad(`line ${i + 1} is not JSON`); }
    if (typeof q.id !== 'string' || q.id === '' || ids.has(q.id)) throw bad(`line ${i + 1}: id must be a unique non-empty string`);
    if (typeof q.type !== 'string' || !TYPES.includes(q.type)) throw bad(`line ${i + 1}: unknown type`);
    if (typeof q.question !== 'string' || q.question.trim() === '' || q.question.length > 2_000) throw bad(`line ${i + 1}: question must be 1-2,000 characters`);
    ids.add(q.id);
    return [{ id: q.id, type: q.type, question: q.question }];
  });
}

/** Participant-facing text (frozen with the study materials; the facilitator script quotes the timeout line, 05:815). */
export const TEXT = {
  question: (i: number, n: number) => `Question ${i} of ${n}:`,
  skipHint: 'Type /skip to skip a question.',
  answer: 'Answer: ',
  evidence: 'Evidence (File.java:120-148 or File.java#method; - if none): ',
  evidenceHint: 'Please give File.java:120-148 or File.java#method (several separated by ;), or - if none.',
  confidence: 'Confidence 1-5 (5 = very sure): ',
  confidenceHint: 'Please type a whole number from 1 to 5.',
  timeout: (seconds: number) => `Time is up for this question. You have ${seconds} seconds to finish typing.`,
  done: 'Block complete. Please tell the facilitator.',
  practiceDone: 'Practice complete.',
  closed: 'The input closed during a question: run the same command again with --resume.',
};

// Q-S4: one normalised evidence format for every condition (05:876), checked at entry; `-` means none.
const LOCATION = /^[^\s:#]+\.[A-Za-z0-9]+(?::\d+(?:-\d+)?|#[A-Za-z_$][\w$]*)?$/;
export const validEvidence = (s: string): boolean => s === '-' || s.split(/[;,]/).every((x) => LOCATION.test(x.trim()));

export interface LineReader { ask(prompt: string, signal: AbortSignal): Promise<string> }

/**
 * The timer's input: `ask` shows a prompt and resolves with the next non-blank line (a blank line re-prompts, so an LN
 * participant's habitual second Enter never records a blank field). With a terminal (`discard`), lines typed before a
 * prompt appears are dropped when it does, and the lines of the input chunk that answers a prompt (a multi-line paste) form
 * one field, joined by spaces, so none is dropped as type-ahead (05:792). Piped input keeps one line per field (tests).
 * Rejects when `signal` aborts or the input closes.
 */
export function lineReader(rl: Interface, discard: boolean): LineReader {
  const queue: string[] = [];
  let waiting: { resolve: (line: string) => void; reject: (e: Error) => void } | undefined;
  let burst: string[] | undefined;
  let closed = false;
  const closedError = () => new ChaError('cancelled', 'input_closed', TEXT.closed);
  rl.on('line', (line) => {
    if (burst) return void burst.push(line);
    const w = waiting;
    waiting = undefined;
    if (!w) queue.push(line);
    else if (!discard) w.resolve(line);
    else { // readline emits a chunk's lines synchronously: the rest of the chunk arrives before the next macrotask
      const lines = (burst = [line]);
      setImmediate(() => {
        burst = undefined;
        w.resolve(lines.filter((l) => l.trim() !== '').join(' '));
      });
    }
  });
  rl.on('close', () => {
    closed = true;
    waiting?.reject(closedError());
    waiting = undefined;
  });
  const next = (signal: AbortSignal) => new Promise<string>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason as Error);
    const queued = queue.shift();
    if (queued !== undefined) return resolve(queued);
    if (closed) return reject(closedError());
    const onAbort = () => {
      waiting = undefined;
      reject(signal.reason as Error);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    waiting = {
      resolve: (line) => { signal.removeEventListener('abort', onAbort); resolve(line); },
      reject: (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    };
  });
  return {
    async ask(prompt, signal) {
      if (discard) queue.length = 0;
      for (;;) {
        rl.setPrompt(prompt);
        rl.prompt();
        const line = await next(signal);
        if (line.trim() !== '') return line;
      }
    },
  };
}

const SKIP = new Error('/skip'); // a sentinel: thrown out of the field loop, never shown

export interface BlockOptions {
  questions: PeerQuestion[]; rl: Interface; lines: LineReader; out: NodeJS.WritableStream; write: (record: object) => void;
  capMs: number; wrapupMs: number; now?: () => number; start?: number;
}

/**
 * 05 section 5.6 per question: display record, then the question; at the cap the wrap-up warning; at cap + wrap-up the
 * text typed so far goes into the current field and the question closes. An answer submitted in the wrap-up is a timeout
 * with its full text (05:792). No countdown and no pause between questions (05 specifies neither).
 * The partial-text capture needs a terminal (piped input leaves rl.line empty): a unit test fakes one; the pilot checks
 * the real VS Code terminal.
 */
export async function runBlock(o: BlockOptions): Promise<void> {
  const { questions, rl, lines, out, write, capMs, wrapupMs, now = () => performance.now(), start = 0 } = o;
  for (let i = start; i < questions.length; i++) {
    const q = questions[i]!;
    write({ type: 'display', question_id: q.id, index: i + 1, ...stamp() });
    out.write(`\n${TEXT.question(i + 1, questions.length)}\n${plain(q.question)}\n${i === start ? `${TEXT.skipHint}\n` : ''}`);
    const t0 = now();
    const abort = new AbortController();
    let timedOut = false;
    let partial = '';
    const warn = setTimeout(() => {
      timedOut = true;
      out.write(`\n${TEXT.timeout(wrapupMs / 1000)}\n`);
      rl.prompt(true);
    }, capMs);
    const close = setTimeout(() => {
      partial = rl.line;
      if (rl.terminal) { // clear the line, or the next question's prompt would show the text and submit it again
        rl.write(null, { ctrl: true, name: 'e' });
        rl.write(null, { ctrl: true, name: 'u' });
      }
      abort.abort();
    }, capMs + wrapupMs);
    const a = { answer: '', evidence: '', confidence: null as number | null, skip: false };
    let field: 'answer' | 'evidence' | 'confidence' = 'answer';
    const read = async (prompt: string, ok: (s: string) => boolean, hint: string) => {
      for (;;) {
        const s = (await lines.ask(prompt, abort.signal)).trim();
        if (s === '/skip') throw SKIP;
        if (ok(s)) return s;
        out.write(`${hint}\n`);
      }
    };
    try {
      a.answer = await read(TEXT.answer, () => true, '');
      field = 'evidence';
      const evidence = await read(TEXT.evidence, validEvidence, TEXT.evidenceHint);
      a.evidence = evidence === '-' ? '' : evidence;
      field = 'confidence';
      a.confidence = Number(await read(TEXT.confidence, (s) => /^[1-5]$/.test(s), TEXT.confidenceHint));
    } catch (e) {
      if (e === SKIP) {
        a.skip = true;
      } else if (abort.signal.aborted) {
        const text = partial.trim();
        if (field === 'confidence') a.confidence = /^[1-5]$/.test(text) ? Number(text) : null;
        else if (text !== '-') a[field] = text;
      } else {
        throw e; // the input closed: the display stays open for --resume
      }
    } finally {
      clearTimeout(warn);
      clearTimeout(close);
    }
    const elapsed = Math.round(now() - t0);
    write({ type: 'answer', question_id: q.id, index: i + 1, ...stamp(), elapsed_ms: elapsed, answer: a.answer, evidence: a.evidence,
      confidence: a.confidence, timeout: timedOut || abort.signal.aborted, skip: a.skip, interrupted: false });
  }
}

const USAGE = `usage: node dist/study_session.js run --participant <S01..S99|PILOT> --position <1|2|3> [--resume] [--vsix <file.vsix>]
                                   [--machine <label>] [--protocol <file>] [--data <dir>]
       node dist/study_session.js practice --position <1|2|3> [--protocol <file>]
The session timer of the peer study (05 section 5.6). Block files go to <data>/<code>/block<k>.jsonl and are never overwritten.`;

interface Io { input: NodeJS.ReadableStream; output: NodeJS.WritableStream }

function terminal(io: Io) {
  const tty = Boolean((io.input as { isTTY?: boolean }).isTTY);
  const rl = createInterface({ input: io.input, output: io.output, terminal: tty });
  return { rl, lines: lineReader(rl, tty) };
}

async function run(args: string[], env: NodeJS.ProcessEnv, io: Io): Promise<number> {
  const v = studyArgs(args, {
    participant: { type: 'string' }, position: { type: 'string' }, resume: { type: 'boolean' }, vsix: { type: 'string' },
    machine: { type: 'string' }, protocol: { type: 'string' }, data: { type: 'string' },
  });
  const protocol = loadProtocol(v.protocol ?? DEFAULTS.protocol);
  const block = blockOf(protocol, participantArg(v.participant), positionArg(v.position));
  const set = setFile(protocol, block.set);
  const questions = loadPeerSet(set.file, set.sha256);
  const file = blockPath(resolve(v.data ?? DEFAULTS.data), block.participant, block.position);
  const records: StudyRecord[] = readRecords(file);
  if (existsSync(file) && !v.resume) {
    throw new ChaError('invalid', 'file_exists', `${file} exists and is never overwritten: add --resume to continue that block.`);
  }
  if (v.resume && !existsSync(file)) throw new ChaError('not_found', 'no_block', `${file} does not exist: there is nothing to resume.`);
  if (records.some((r) => r.type === 'block_end')) throw new ChaError('invalid', 'file_exists', `${file} is a complete block.`);

  const vscode = env.TERM_PROGRAM_VERSION ?? null; // set by VS Code's integrated terminal
  const vsix = v.vsix === undefined ? null : sha256(readFileSync(v.vsix));
  const deviations: string[] = []; // 05:682-683: a logged deviation, never a refusal
  if (protocol.vscode_version !== '' && vscode !== protocol.vscode_version) {
    deviations.push(`VS Code ${vscode ?? 'unknown (not the integrated terminal?)'} instead of the protocol's ${protocol.vscode_version}`);
  }
  if (protocol.vsix_sha256 !== '' && vsix !== protocol.vsix_sha256) deviations.push(`VSIX SHA-256 ${vsix ?? 'not given (--vsix)'} differs from the protocol's`);
  for (const d of deviations) io.output.write(`DEVIATION: ${plain(d)}\n`);
  const environment = { vscode, vsix_sha256: vsix, machine: v.machine ?? 'laptop-1', tools: TOOLS_COMMIT, deviations };

  mkdirSync(dirname(file), { recursive: true });
  const write = (record: object) => append(file, record);
  let start = 0;
  if (v.resume) {
    dropUnfinishedLine(file); // readRecords ignored that fragment; the first recovery write must not join it
    const open = openQuestion(records);
    const shown = records.filter((r) => r.type === 'display');
    if (open !== null) {
      write({ type: 'answer', question_id: open, index: shown.filter((r) => r.question_id === open).at(-1)!.index, ...stamp(), elapsed_ms: null,
        answer: '', evidence: '', confidence: null, timeout: true, skip: false, interrupted: true });
    }
    write({ type: 'resume', ...stamp(), ...environment });
    const ids = new Set(shown.map((r) => r.question_id));
    start = questions.findIndex((q) => !ids.has(q.id));
    if (start === -1) start = questions.length;
  } else {
    write({ type: 'block_start', ...stamp(), participant: block.participant, sequence: block.sequence, position: block.position,
      condition: block.condition, set: block.set, questions_file: basename(set.file), questions_sha256: set.sha256, cap_s: protocol.cap_s,
      wrapup_s: protocol.wrapup_s, ...environment });
  }
  const { rl, lines } = terminal(io);
  try {
    await runBlock({ questions, rl, lines, out: io.output, write, capMs: protocol.cap_s * 1000, wrapupMs: protocol.wrapup_s * 1000, start });
  } finally {
    rl.close();
  }
  write({ type: 'block_end', ...stamp() });
  io.output.write(`\n${TEXT.done}\n`);
  return 0;
}

/** 05:785-786: the position's PetClinic practice question under the same timer; nothing is written. */
async function practice(args: string[], io: Io): Promise<number> {
  const v = studyArgs(args, { position: { type: 'string' }, protocol: { type: 'string' } });
  const protocol = loadProtocol(v.protocol ?? DEFAULTS.protocol);
  const position = positionArg(v.position);
  const question = protocol.practice[position - 1]!;
  if (question.trim() === '') throw new ChaError('invalid', 'bad_protocol', `protocol.json: practice question ${position} must be filled in first.`);
  const { rl, lines } = terminal(io);
  try {
    await runBlock({ questions: [{ id: 'practice', type: 'locate', question }], rl, lines, out: io.output, write: () => undefined,
      capMs: protocol.cap_s * 1000, wrapupMs: protocol.wrapup_s * 1000 });
  } finally {
    rl.close();
  }
  io.output.write(`\n${TEXT.practiceDone}\n`);
  return 0;
}

/** In-process entry for tests: returns the exit code (04 section 5.4). */
export async function main(argv: string[], env: NodeJS.ProcessEnv = process.env, io: Io = { input: process.stdin, output: process.stdout }): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === 'run') return await run(rest, env, io);
    if (command === 'practice') return await practice(rest, io);
    io.output.write(`${USAGE}\n`);
    return command === '--help' || command === 'help' ? 0 : 2;
  } catch (e) {
    io.output.write(`${errorLine('study_session', e)}\n`);
    return exitCode(e);
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
