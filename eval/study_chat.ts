// The peer study's LLM-only condition LN (07 CHA-45a; FR-36; 05 section 5.2): a plain chat in the integrated terminal, so
// unvalidated model output never enters the extension (SEC-05). Each message goes through redact.outbound (gate and every
// redaction rule) and llm.generateJson (NFR-06), with the current question's earlier turns and nothing else: no repository
// content, no tools, no retrieval. The reply is printed as plain text. The session file records every turn with the exact
// redacted text sent (SEC-10); the raw participant message is never written anywhere.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Ajv } from 'ajv';
import { ChaError, exitCode, llmModeFromEnv, parseConfig, type Config } from '../src/core/config';
import { configure, generateJson } from '../src/core/llm';
import { egressNotice, gate, GEMINI_TERMS, outbound, policyFor, type Policy } from '../src/core/redact';
import {
  append, blockOf, blockPath, DEFAULTS, dropUnfinishedLine, errorLine, loadProtocol, openQuestion, participantArg, plain, positionArg,
  readRecords, stamp, studyArgs, TOOLS_COMMIT,
} from './study_protocol';

/** 05:698, verbatim. */
export const CHAT_SCHEMA = { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] };
const validReply = new Ajv().compile<{ reply: string }>(CHAT_SCHEMA);
export const PASTE_GAP_MS = 50; // Q-S2 (proposed)
export const PASTE_CHARS = 200; // 05:693 (proposed there)
export const CHARS_PER_TOKEN = 4; // answer.ts's estimate; not imported, because answer.ts loads retrieval and store
/** Typed by the facilitator on a line of its own: ends the chat (an unsent message is discarded, never sent). */
export const END_COMMAND = '/end';

export interface Turn { message: string; reply: string | null }
/** 05:696: the current question's turns, oldest first. Q-S5: no preamble. */
export const chatPrompt = (turns: Turn[]): string =>
  turns.flatMap((t) => [`Participant: ${t.message}`, ...(t.reply === null ? [] : [`Assistant: ${t.reply}`])]).join('\n');
/** 05:693: more than one line, or longer than PASTE_CHARS. */
export const isPaste = (m: string): boolean => m.includes('\n') || m.length > PASTE_CHARS;

/**
 * The message rule (Q-S2): lines collect into one message; an empty line ends it unless more input follows within
 * `gapMs` (a paste with blank lines arrives as one burst). `flush` sends what is buffered at once; `discard` drops it
 * (Ctrl+C, /end); `end` (end of input) sends an ended message whose gap is still running, and an unended one only if `all`.
 * ponytail: a paste the terminal splits into chunks more than 50 ms apart at a blank line ends early; the rest becomes the
 * next message. Pilot check (05:856); upgrade path: bracketed paste mode.
 */
export function collector(onMessage: (m: string) => void, gapMs = PASTE_GAP_MS) {
  let buffer: string[] = [];
  let timer: NodeJS.Timeout | undefined;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const flush = () => {
    stop();
    while (buffer.length > 0 && buffer.at(-1)!.trim() === '') buffer.pop();
    const message = buffer.join('\n');
    buffer = [];
    if (message !== '') onMessage(message);
  };
  const discard = () => {
    stop();
    buffer = [];
  };
  return {
    line(l: string): void {
      stop();
      if (l.trim() !== '') buffer.push(l);
      else if (buffer.length > 0) {
        buffer.push(l);
        timer = setTimeout(flush, gapMs);
      }
    },
    flush,
    discard,
    end(all: boolean): void {
      if (all || timer !== undefined) flush();
      else discard();
    },
  };
}

/**
 * The study settings profile (05:684): plain JSON; the `cha.` keys, prefix stripped, through parseConfig, so the chat uses
 * the generation model and input budget the extension uses in the CHA block, and a missing model ID fails (NFR-07).
 */
export function configFromSettings(file: string): Config {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new ChaError('invalid', 'bad_setting', `${file} must be readable and plain JSON, no comments.`);
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ChaError('invalid', 'bad_setting', `${file} must hold one JSON object.`);
  return parseConfig(Object.fromEntries(Object.entries(raw).filter(([k]) => k.startsWith('cha.')).map(([k, v]) => [k.slice(4), v])));
}

/** Participant-facing text, frozen with the study materials (the facilitator script and the LN cheat sheet quote the banner). */
export const TEXT = {
  banner: 'Chat. Your messages are sent to Google\'s Gemini API: never type personal information. End each message with an empty line.',
  newQuestion: '(New question: earlier messages are not sent.)',
  noReply: 'The assistant gave no usable reply. Please send your message again.',
  unavailable: (code: string) => `The assistant is unavailable right now (${code}). Please tell the facilitator.`,
  tooLong: (max: number) => `This message is too long to send (over ${max} characters). Please shorten it.`,
  dropped: '(The oldest messages for this question no longer fit and are not sent.)',
  questionEnded: '(This message was typed for a question that has ended, so it was not sent.)',
  interrupted: '(The message you were typing was discarded and not sent. To end the chat, please ask the facilitator.)',
  replay: (mode: string) => `study_chat: CHA_LLM_MODE=${mode} (test mode, no model calls)`,
};

const USAGE = `usage: node dist/study_chat.js --participant <S01..S99|PILOT> --position <1|2|3> [--protocol <file>] [--data <dir>] [--settings <file>]
environment: GEMINI_API_KEY (live), CHA_LLM_MODE (live, the default, or replay; never record), CHA_CASSETTE_DIR (replay)
The LN condition's chat (05 section 5.2). The facilitator ends it by typing ${END_COMMAND} on a line of its own.`;

interface Io { input: NodeJS.ReadableStream; output: NodeJS.WritableStream }
interface Session { config: Config; policy: Policy; timerFile: string; chatFile: string }

/** Start-up in spec order; every refusal happens before anything is written or sent. */
function start(argv: string[], env: NodeJS.ProcessEnv): Session & { mode: string } {
  const v = studyArgs(argv, { participant: { type: 'string' }, position: { type: 'string' }, protocol: { type: 'string' },
    data: { type: 'string' }, settings: { type: 'string' } });
  const { mode, cassetteDir } = llmModeFromEnv(env);
  // 05:702: participant text is never committed, so never recorded into a cassette.
  if (mode === 'record') throw new ChaError('invalid', 'bad_setting', 'study_chat never records cassettes: CHA_LLM_MODE must be live or replay.');
  const block = blockOf(loadProtocol(v.protocol ?? DEFAULTS.protocol), participantArg(v.participant), positionArg(v.position));
  if (block.condition !== 'LN') {
    throw new ChaError('invalid', 'wrong_condition', `Block ${block.position} of ${block.participant} is condition ${block.condition}: the chat runs only in the LN block.`);
  }
  const config = configFromSettings(v.settings ?? DEFAULTS.settings);
  // Only the public evaluation module and PetClinic are in the study (05:1036). Participants accept the egress terms
  // through the information sheet and the banner (05:687, 05:1049), so noticeAccepted stays true, as in the CLI; live mode
  // also prints the CLI's egress notice on stderr (SEC-16c, main).
  const policy = policyFor(config, 'public');
  gate(policy);
  configure(config, env.GEMINI_API_KEY, mode, cassetteDir); // the key's only reader and only destination (FR-48, SEC-17)
  const data = resolve(v.data ?? DEFAULTS.data);
  const chatFile = blockPath(data, block.participant, block.position, '.chat.jsonl');
  mkdirSync(dirname(chatFile), { recursive: true });
  // Append-only: a restart appends a second chat_start (a deviation the facilitator logs), never refuses; a record cut short
  // by a crash is cut off first, so chat_start never joins it.
  dropUnfinishedLine(chatFile);
  append(chatFile, { type: 'chat_start', ...stamp(), participant: block.participant, position: block.position, condition: 'LN',
    provider: config.provider, model: config.generationModel, mode, tools: TOOLS_COMMIT });
  return { config, policy, timerFile: blockPath(data, block.participant, block.position), chatFile, mode };
}

/** The loop: messages are answered strictly one after another; input typed meanwhile collects into the next message. */
function chat(s: Session, io: Io, gapMs: number): Promise<number> {
  const out = io.output;
  const rl = createInterface({ input: io.input, output: io.output, terminal: Boolean((io.input as { isTTY?: boolean }).isTTY) });
  rl.setPrompt('> ');
  let closed = false;
  const prompt = () => { if (!closed) rl.prompt(); };
  let history: Turn[] = [];
  let question: string | null | undefined;
  let n = 0;

  const openNow = () => openQuestion(readRecords(s.timerFile));

  /** One message, bound to `asked`, the question open when it was accepted (or the error reading it then). */
  async function turn(message: string, asked: string | null | Error): Promise<void> {
    const record = {
      type: 'turn', ...stamp(), question_id: null as string | null, n: 0, lines: message.split('\n').length, chars: message.length,
      paste: isPaste(message), sent: null as string | null, redactions: {} as Record<string, number>, reply: null as string | null,
      error: null as string | null, raw: null as string | null, tokens_in: null as number | null, tokens_out: null as number | null,
      attempts: null as number | null, latency_ms: null as number | null, dropped_turns: 0,
    };
    try {
      if (asked instanceof Error) throw asked;
      record.question_id = asked;
      if (openNow() !== asked) { // its question ended while it waited: never sent, logged or kept under the next one
        record.error = 'question_ended';
        out.write(`${TEXT.questionEnded}\n`);
        return;
      }
      if (asked !== question) { // 05:696: a new history at each question
        if (history.length > 0) out.write(`${TEXT.newQuestion}\n`);
        [history, n, question] = [[], 0, asked];
      }
      record.n = ++n;
      const max = s.config.maxInputTokens * CHARS_PER_TOKEN; // Q-S8: CHA's own budget (NFR-03)
      // On the redacted prompt as sent: a placeholder can be longer than what it replaces. The question's oldest turns leave
      // once it is over budget, or one long exchange would block every later message; a message over it alone is refused and
      // the history kept. ponytail: one redaction pass of the whole prompt per dropped turn (usually one); redact each turn
      // once and join the results if a pilot shows long questions slowing the chat.
      const redacted = (drop: number) => outbound([chatPrompt([...history.slice(drop), { message, reply: null }])], s.policy);
      let drop = 0;
      let r = await redacted(0);
      while (r.texts[0]!.length > max) {
        if (drop === history.length) {
          record.error = 'too_long';
          out.write(`${TEXT.tooLong(max)}\n`);
          return;
        }
        r = await redacted(++drop);
      }
      history.splice(0, drop);
      record.dropped_turns = drop;
      if (drop > 0) out.write(`${TEXT.dropped}\n`);
      const { texts: [sent], counts } = r;
      [record.sent, record.redactions] = [sent!, counts]; // SEC-10: logged whether or not the call succeeds
      const t0 = performance.now();
      try {
        const r = await generateJson(sent!, CHAT_SCHEMA);
        [record.tokens_in, record.tokens_out, record.attempts] = [r.tokensIn ?? null, r.tokensOut ?? null, r.attempts];
        if (!validReply(r.data)) { // SEC-05 (03:729): raw model text is never shown; kept locally for diagnosis
          [record.error, record.raw] = ['invalid_reply', r.raw];
          out.write(`${TEXT.noReply}\n`);
          return;
        }
        record.reply = plain(r.data.reply); // Q-S1: plain text; a terminal renders no Markdown
      } finally {
        record.latency_ms = Math.round(performance.now() - t0);
      }
      history.push({ message, reply: record.reply });
      out.write(`Assistant:\n${record.reply}\n`);
    } catch (e) {
      record.error = e instanceof ChaError ? e.code : 'internal_error';
      out.write(`${TEXT.unavailable(record.error)}\n`); // the code only: never an error body
    } finally {
      append(s.chatFile, record);
    }
  }

  return new Promise((done) => {
    let chain = Promise.resolve();
    const messages = collector((m) => {
      let asked: string | null | Error; // read on acceptance, not when the turn comes: the timer may move on meanwhile
      try { asked = openNow(); } catch (e) { asked = e as Error; }
      chain = chain.then(() => turn(m, asked)).catch((e: unknown) => { out.write(`${errorLine('study_chat', e)}\n`); }).then(prompt);
    }, gapMs);
    rl.on('line', (l) => {
      if (l.trim() === END_COMMAND) {
        messages.discard();
        rl.close();
        return;
      }
      messages.line(l);
      prompt();
    });
    // A terminal's Ctrl+C: drop the unsent message and the line being typed, and stay open (the facilitator ends the chat).
    rl.on('SIGINT', () => {
      messages.discard();
      rl.write(null, { ctrl: true, name: 'e' });
      rl.write(null, { ctrl: true, name: 'u' });
      out.write(`\n${TEXT.interrupted}\n`);
      prompt();
    });
    // End of input. Piped input (tests, the bundle smoke): what is buffered is sent. A terminal closes on Ctrl+D at an empty
    // line: an unended message is abandoned text, never sent (F11). ponytail: Ctrl+D still ends the chat; reopen the
    // interface if the pilot shows participants pressing it.
    rl.on('close', () => {
      closed = true;
      messages.end(!rl.terminal);
      void chain.then(() => {
        append(s.chatFile, { type: 'chat_end', ...stamp() });
        done(0);
      });
    });
    prompt();
  });
}

/** In-process entry for tests: returns the exit code (04 section 5.4). */
export function main(argv: string[], env: NodeJS.ProcessEnv = process.env, io: Io = { input: process.stdin, output: process.stdout },
  opts: { pasteGapMs?: number } = {}): Promise<number> {
  if (argv[0] === '--help' || argv[0] === 'help') {
    io.output.write(`${USAGE}\n`);
    return Promise.resolve(0);
  }
  let s: ReturnType<typeof start>;
  try {
    s = start(argv, env);
  } catch (e) {
    io.output.write(`${errorLine('study_chat', e)}\n`);
    return Promise.resolve(exitCode(e));
  }
  if (s.mode !== 'live') io.output.write(`${TEXT.replay(s.mode)}\n`);
  else process.stderr.write(`cha: notice: ${egressNotice(s.config.geminiTier)} Data terms: ${GEMINI_TERMS}\n`); // SEC-16c: cha.ts's words
  io.output.write(`${TEXT.banner}\n`);
  return chat(s, io, opts.pasteGapMs ?? PASTE_GAP_MS);
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
