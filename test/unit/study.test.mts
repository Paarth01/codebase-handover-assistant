// Peer-study tooling (07 CHA-45a and CHA-45b, code parts; design F11): TC-132 for eval/study_chat.ts (06:541; FR-36, NFR-06,
// SEC-03, SEC-05, SEC-10), the session timer eval/study_session.ts (05 sections 5.6-5.7), the Latin-square assignment
// (05 section 5.3) and eval/study_analysis.ts on dummy data (05 sections 6.2-6.6 and 9.2; 05:567). Synthetic question files,
// session files and a temporary database only: no repository, no network, no key (fakeKey() and the fake Gemini API).
// Hand-computed expectations are written here, not computed by the code under test.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PassThrough, Writable } from 'node:stream';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as analysis from '../../eval/study_analysis.js';
import * as chat from '../../eval/study_chat.js';
import { blockOf, blockPath, CONDITIONS, DEFAULTS, loadProtocol, openQuestion, readRecords, SEQUENCES, SETS, type Protocol,
  type StudyCondition } from '../../eval/study_protocol.js';
import * as session from '../../eval/study_session.js';
import { csv, parseCsv, SHEET_COLUMNS } from '../../eval/run_eval.js';
import { ChaError, parseConfig } from '../../src/core/config.js';
import { configure, generateJson } from '../../src/core/llm.js';
import { egressNotice, GEMINI_TERMS, outbound, policyFor } from '../../src/core/redact.js';
import { search } from '../../src/core/retrieval.js';
import { mulberry32 } from '../../src/core/secret-samples.js';
import { insertQaLog, open, upsertSnapshot, type QaLogRow } from '../../src/core/store.js';
import { allText, fakeKey, leakedRuns, noNetwork, planted, stubGemini, type GeminiCall } from './harness.mjs';

vi.mock('../../src/core/retrieval.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/retrieval.js')>();
  return { ...real, search: vi.fn(real.search) };
});

const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const jsonl = (rows: object[]) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');
/** A writable that keeps everything written to it. */
function sink() {
  const s = { text: '', stream: new Writable({ write(chunk, _encoding, done) { s.text += String(chunk); done(); } }) };
  return s;
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const code = (e: unknown) => (e instanceof ChaError ? e.code : String(e));
const thrown = (fn: () => unknown) => { try { fn(); } catch (e) { return e; } throw new Error('did not throw'); };

let root: string;
beforeAll(() => { root = mkdtempSync(join(tmpdir(), 'cha-study-')); });
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Synthetic peer sets A-C: two questions each, the second an ownership question (05:921). */
function writeSets(dir: string): Protocol['sets'] {
  mkdirSync(dir, { recursive: true });
  return Object.fromEntries(SETS.map((s) => {
    const file = join(dir, `peer_${s.toLowerCase()}_v1.jsonl`);
    const text = jsonl([
      { id: `${s}-1`, question: `Where is synthetic thing ${s}?`, answerable: true, type: 'locate', gold_answer: `In ${s}Thing.java`,
        gold_facts: ['the thing'], key_facts: [0], evidence: [{ path: `src/${s}Thing.java`, start_line: 1, end_line: 5 }] },
      { id: `${s}-2`, question: `Who maintains synthetic module ${s}?`, answerable: true, type: 'ownership', gold_answer: 'Dev One' },
    ]);
    writeFileSync(file, text);
    return [s, { file, sha256: sha(text) }];
  })) as Protocol['sets'];
}
/** protocol.json with S01-S06 on S1-S6 in order (so S01's block 2 is LN with set B) and PILOT on S1. */
function writeProtocol(dir: string, change: (p: Protocol) => void = () => undefined): string {
  const p: Protocol = {
    version: 1, cap_s: 240, wrapup_s: 20, vscode_version: '', vsix_sha256: '', sets: writeSets(join(dir, 'sets')),
    practice: ['Practice one?', 'Practice two?', 'Practice three?'], bootstrap_resamples: 1000,
    seeds: { assignment: 1, bootstrap: 7654321, grader2: 2468013 },
    participants: { PILOT: 'S1', S01: 'S1', S02: 'S2', S03: 'S3', S04: 'S4', S05: 'S5', S06: 'S6' },
  };
  change(p);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'protocol.json');
  writeFileSync(file, JSON.stringify(p));
  return file;
}

// -------------------------------------------------------------------------------------------------------------------
describe('TC-132: eval/study_chat.ts, the LN condition (FR-36, NFR-06, SEC-03, SEC-05, SEC-10; 05 section 5.2)', () => {
  const MODELS = { 'cha.generationModel': 'fixture-gen-model', 'cha.embeddingModel': 'fixture-embed-model' };
  const cfg = parseConfig({ generationModel: 'fixture-gen-model', embeddingModel: 'fixture-embed-model' });
  let dir: string;
  let protocolFile: string;
  let data: string;
  let n = 0;
  const settings = (extra: object = {}) => {
    const file = join(dir, `settings-${++n}.json`);
    writeFileSync(file, JSON.stringify({ ...MODELS, ...extra }));
    return file;
  };
  const timerFile = () => blockPath(data, 'S01', 2);
  const chatFile = () => blockPath(data, 'S01', 2, '.chat.jsonl');
  const turns = () => readRecords(chatFile()).filter((r) => r.type === 'turn');
  const display = (id: string) => ({ type: 'display', question_id: id, index: 1, at: 'x', at_ms: Date.now() });

  function start(env: Record<string, string>, o: { argv?: string[]; settingsFile?: string; input?: PassThrough } = {}) {
    const input = o.input ?? new PassThrough();
    const out = sink();
    const argv = o.argv ?? ['--participant', 'S01', '--position', '2', '--protocol', protocolFile, '--data', data,
      '--settings', o.settingsFile ?? settings()];
    const done = chat.main(argv, env, { input, output: out.stream }, { pasteGapMs: 0 });
    /** Sends one message (05:695: an empty line ends it) and waits for its turn record. */
    const say = async (message: string) => {
      const before = turns().length;
      input.write(`${message}\n\n`);
      await vi.waitFor(() => expect(turns()).toHaveLength(before + 1), { timeout: 10_000 });
    };
    return { input, out, done, say };
  }
  const live = (o: { onCall?: (c: GeminiCall) => void; generate?: (p: string) => string; fail?: (c: GeminiCall) => Response | undefined } = {}) => {
    const calls: GeminiCall[] = [];
    stubGemini({ onCall: (c) => { calls.push(c); o.onCall?.(c); }, generate: o.generate ?? (() => JSON.stringify({ reply: 'ok' })), fail: o.fail });
    return calls;
  };

  beforeAll(() => {
    dir = join(root, 'chat');
    protocolFile = writeProtocol(dir);
  });
  beforeEach(() => {
    data = mkdtempSync(join(dir, 'data-'));
    mkdirSync(join(data, 'S01'));
    writeFileSync(timerFile(), jsonl([{ type: 'block_start' }, display('B-1')]));
  });

  it('TC-132: a scripted two-turn session in replay mode answers both turns with no key and no request', async () => {
    const cassettes = join(dir, 'cassettes');
    configure(cfg, fakeKey(), 'record', cassettes);
    const replies: Record<string, string> = { 'Participant: m1': 'r1', 'Participant: m1\nAssistant: r1\nParticipant: m2': 'r2' };
    stubGemini({ generate: (p) => JSON.stringify({ reply: replies[p] }) });
    for (const history of [[{ message: 'm1', reply: null }], [{ message: 'm1', reply: 'r1' }, { message: 'm2', reply: null }]]) {
      const { texts: [sent] } = await outbound([chat.chatPrompt(history)], policyFor(cfg, 'public'));
      await generateJson(sent!, chat.CHAT_SCHEMA);
    }
    vi.unstubAllGlobals();
    let fetches = 0;
    noNetwork(() => { fetches++; });
    const c = start({ CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: cassettes });
    await c.say('m1');
    await c.say('m2');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(c.out.text).toContain(chat.TEXT.replay('replay'));
    expect(c.out.text).toContain(chat.TEXT.banner);
    expect(c.out.text).toContain('Assistant:\nr1\n');
    expect(c.out.text).toContain('Assistant:\nr2\n');
    expect(fetches).toBe(0);
    expect(turns().map((t) => [t.question_id, t.n, t.tokens_in, t.tokens_out, t.attempts, t.error])).toEqual([
      ['B-1', 1, 11, 5, 1, null], ['B-1', 2, 11, 5, 1, null]]);
    const records = readRecords(chatFile());
    expect(records[0]).toEqual({ type: 'chat_start', at: expect.any(String) as unknown, at_ms: expect.any(Number) as unknown, participant: 'S01', position: 2,
      condition: 'LN', provider: 'gemini', model: 'fixture-gen-model', mode: 'replay', tools: 'source' });
    expect(records.at(-1)).toMatchObject({ type: 'chat_end' });
  });

  it('TC-132: calls only generateJson through llm.ts: every request a generation to the Gemini host; no embedding, no retrieval', async () => {
    const calls = live();
    const c = start({ GEMINI_API_KEY: fakeKey() });
    await c.say('m1');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(calls.map((x) => [x.op, x.url.startsWith('https://generativelanguage.googleapis.com/')])).toEqual([['generate', true]]);
    expect(vi.mocked(search)).not.toHaveBeenCalled();
    expect(c.out.text).not.toContain(chat.TEXT.replay('replay'));
  });

  it('SEC-16c: live mode prints the shared egress notice on stderr before the first call, as the CLI does', async () => {
    const events: string[] = [];
    const err = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { events.push(String(s)); return true; });
    try {
      live({ onCall: () => events.push('call') });
      const c = start({ GEMINI_API_KEY: fakeKey() });
      await c.say('m1');
      c.input.end();
      expect(await c.done).toBe(0);
    } finally {
      err.mockRestore();
    }
    expect(events).toEqual([`cha: notice: ${egressNotice(cfg.geminiTier)} Data terms: ${GEMINI_TERMS}\n`, 'call']);
  });

  it('A2-4: when the question\'s history no longer fits the budget, the oldest turns are dropped (counted, said) and the message is sent', async () => {
    const prompts: string[] = [];
    live({ onCall: (x) => prompts.push(x.texts[0]!) });
    const c = start({ GEMINI_API_KEY: fakeKey() }, { settingsFile: settings({ 'cha.maxInputTokens': 1000 }) });
    const [a, b] = ['alpha '.repeat(400).trim(), 'beta '.repeat(400).trim()]; // 2,399 and 1,999 characters
    await c.say(a);
    await c.say(b); // with a's turn the prompt is 13 + 2,399 + 15 + 13 + 1,999 = 4,439 characters, over 4,000
    await c.say('c');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(prompts).toEqual([`Participant: ${a}`, `Participant: ${b}`, `Participant: ${b}\nAssistant: ok\nParticipant: c`]);
    expect(turns().map((t) => [t.error, t.dropped_turns])).toEqual([[null, 0], [null, 1], [null, 0]]);
    expect(c.out.text.split(chat.TEXT.dropped)).toHaveLength(2);
  });

  it('A2-5: on a terminal, Ctrl+D never sends an unfinished message (an ended one was sent); the chat ends', async () => {
    const calls = live();
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => undefined });
    const c = start({ GEMINI_API_KEY: fakeKey() }, { input });
    input.write('sent\r\r');
    await vi.waitFor(() => expect(turns()).toHaveLength(1), { timeout: 10_000 });
    input.write('unfinished\r');
    await settle();
    input.write('\u0004');
    expect(await c.done).toBe(0);
    expect(calls.map((x) => x.texts[0])).toEqual(['Participant: sent']);
    expect(readRecords(chatFile()).at(-1)).toMatchObject({ type: 'chat_end' });
  });

  it('05:696: one history per question; a new question starts a new history, said once', async () => {
    const prompts: string[] = [];
    live({ onCall: (x) => prompts.push(x.texts[0]!), generate: () => JSON.stringify({ reply: `r${prompts.length}` }) });
    const c = start({ GEMINI_API_KEY: fakeKey() });
    await c.say('m1');
    await c.say('m2');
    appendFileSync(timerFile(), jsonl([{ type: 'answer', question_id: 'B-1' }, display('B-2')]));
    await c.say('m3');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(prompts).toEqual(['Participant: m1', 'Participant: m1\nAssistant: r1\nParticipant: m2', 'Participant: m3']);
    expect(c.out.text.split(chat.TEXT.newQuestion)).toHaveLength(2);
    expect(turns().map((t) => [t.question_id, t.n, t.paste, t.lines, t.chars])).toEqual([
      ['B-1', 1, false, 1, 2], ['B-1', 2, false, 1, 2], ['B-2', 1, false, 1, 2]]);
  });

  it('05:696: a message belongs to the question open when it was accepted; one still queued when that question ends is never sent', async () => {
    const prompts: string[] = [];
    live({ onCall: (x) => prompts.push(x.texts[0]!) });
    const fake = globalThis.fetch;
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    let requests = 0;
    vi.stubGlobal('fetch', async (...a: Parameters<typeof fetch>) => { requests++; await held; return fake(...a); });
    const c = start({ GEMINI_API_KEY: fakeKey() });
    c.input.write('m1\n\n');
    await vi.waitFor(() => expect(requests).toBe(1), { timeout: 10_000 });
    c.input.write('m2\n\n'); // accepted while m1's reply is awaited, with B-1 open
    await new Promise((r) => setTimeout(r, 50));
    appendFileSync(timerFile(), jsonl([{ type: 'answer', question_id: 'B-1' }, display('B-2')]));
    release();
    await vi.waitFor(() => expect(turns()).toHaveLength(2), { timeout: 10_000 });
    await c.say('m3');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(prompts).toEqual(['Participant: m1', 'Participant: m3']);
    expect(turns().map((t) => [t.question_id, t.n, t.error, t.sent])).toEqual([
      ['B-1', 1, null, 'Participant: m1'], ['B-1', 0, 'question_ended', null], ['B-2', 1, null, 'Participant: m3']]);
    expect(c.out.text.split(chat.TEXT.questionEnded)).toHaveLength(2);
  });

  it('SEC-05 (Q-S1): the reply is printed as plain text, control characters removed but tab and newline, Markdown and HTML literal', async () => {
    const reply = 'A\u001b[31mred\u009b2J\rB\u0007\tTab\nLine ![x](https://example.invalid/?d=1) <script>x</script>';
    live({ generate: () => JSON.stringify({ reply }) });
    const c = start({ GEMINI_API_KEY: fakeKey() });
    await c.say('m1');
    c.input.end();
    expect(await c.done).toBe(0);
    const shown = c.out.text.slice(c.out.text.indexOf('Assistant:'));
    expect(shown).toContain('Assistant:\nA[31mred2JB\tTab\nLine ![x](https://example.invalid/?d=1) <script>x</script>\n');
    expect(shown).not.toMatch(/[\u001b\u009b\r\u0007]/);
    expect(turns()[0]).toMatchObject({ reply: 'A[31mred2JB\tTab\nLine ![x](https://example.invalid/?d=1) <script>x</script>' });
  });

  it('SEC-05: invalid model output is never shown: no JSON, no reply field, a non-string reply; the history is unchanged', async () => {
    const outputs = ['not json MARKER', '{"text":"MARKER"}', '{"reply":7}', JSON.stringify({ reply: 'fine' })];
    const prompts: string[] = [];
    live({ onCall: (x) => prompts.push(x.texts[0]!), generate: () => outputs[prompts.length - 1]! });
    const c = start({ GEMINI_API_KEY: fakeKey() });
    for (const m of ['m1', 'm2', 'm3', 'm4']) await c.say(m);
    c.input.end();
    expect(await c.done).toBe(0);
    expect(c.out.text).not.toContain('MARKER');
    expect(c.out.text.split(chat.TEXT.noReply)).toHaveLength(4);
    expect(prompts).toEqual(['Participant: m1', 'Participant: m2', 'Participant: m3', 'Participant: m4']);
    expect(turns().map((t) => [t.error, t.raw, t.sent, t.reply])).toEqual([
      ['invalid_reply', 'not json MARKER', 'Participant: m1', null], ['invalid_reply', '{"text":"MARKER"}', 'Participant: m2', null],
      ['invalid_reply', '{"reply":7}', 'Participant: m3', null], [null, null, 'Participant: m4', 'fine']]);
  });

  it('SEC-03 and SEC-10: a pasted secret and an e-mail address are redacted before sending and before logging', async () => {
    const calls = live();
    const [secret] = planted();
    const message = `${secret!}\nmail oncall-team@corp.invalid please`;
    const c = start({ GEMINI_API_KEY: fakeKey() });
    await c.say(message);
    c.input.end();
    expect(await c.done).toBe(0);
    for (const value of [secret!, 'oncall-team@corp.invalid']) {
      expect(leakedRuns(value, calls[0]!.body)).toEqual([]);
      expect(leakedRuns(value, allText(data))).toEqual([]);
    }
    expect(calls[0]!.body).not.toContain('oncall-team@corp.invalid');
    expect(allText(data)).not.toContain('oncall-team@corp.invalid');
    const [turn] = turns();
    expect(turn!.sent).toContain('[REDACTED:');
    expect(turn).toMatchObject({ paste: true, lines: message.split('\n').length, chars: message.length,
      redactions: expect.objectContaining({ email: 1 }) as unknown });
  });

  it('SEC-17 and SEC-10: the key goes only to the request header; no body, output or session file holds it', async () => {
    const key = fakeKey();
    const calls = live();
    const c = start({ GEMINI_API_KEY: key });
    await c.say('m1');
    await c.say('m2');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(calls.map((x) => x.key)).toEqual([key, key]);
    expect(calls.map((x) => x.body).join('\n')).not.toContain(key.slice('cha-test-key-'.length));
    expect(c.out.text).not.toContain(key);
    expect(allText(data)).not.toContain(key.slice('cha-test-key-'.length));
  });

  it('05:702: CHA_LLM_MODE=record is refused before anything is written; no request, no cassette', async () => {
    let fetches = 0;
    noNetwork(() => { fetches++; });
    const cassettes = join(data, 'never');
    const c = start({ CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: cassettes, GEMINI_API_KEY: fakeKey() });
    c.input.end();
    expect(await c.done).toBe(2);
    expect(c.out.text).toMatch(/^study_chat: bad_setting: study_chat never records cassettes/);
    expect([fetches, existsSync(chatFile()), existsSync(cassettes)]).toEqual([0, false, false]);
  });

  it('SEC-16a: the gate refuses first when cloud providers are blocked: no request, nothing written', async () => {
    let fetches = 0;
    noNetwork(() => { fetches++; });
    const c = start({ GEMINI_API_KEY: fakeKey() }, { settingsFile: settings({ 'cha.blockCloudProviders': true }) });
    c.input.end();
    expect(await c.done).toBe(2);
    expect(c.out.text).toContain('cloud_blocked');
    expect([fetches, existsSync(chatFile())]).toEqual([0, false]);
  });

  it.each([
    ['an IG block (S01 position 1)', ['--participant', 'S01', '--position', '1'], 'wrong_condition'],
    ['a participant not in the protocol', ['--participant', 'S09', '--position', '2'], 'bad_argument'],
    ['a malformed participant code', ['--participant', 'S1', '--position', '2'], 'bad_argument'],
    ['position 4', ['--participant', 'S01', '--position', '4'], 'bad_argument'],
  ])('runs only in the LN block: %s is refused', async (_, args, error) => {
    const c = start({ GEMINI_API_KEY: fakeKey() }, { argv: [...args, '--protocol', protocolFile, '--data', data, '--settings', settings()] });
    c.input.end();
    expect(await c.done).toBe(2);
    expect(c.out.text).toContain(`study_chat: ${error}:`);
    expect(existsSync(chatFile())).toBe(false);
  });

  it('settings: comments are refused as not plain JSON; a missing model ID is bad_setting (NFR-07: no default)', () => {
    const commented = join(dir, 'commented.json');
    writeFileSync(commented, '{ // the study profile\n "cha.generationModel": "x" }');
    expect(() => chat.configFromSettings(commented)).toThrow(/plain JSON, no comments/);
    expect(code(thrown(() => chat.configFromSettings(settings({ 'cha.generationModel': '' }))))).toBe('bad_setting');
    expect(chat.configFromSettings(settings({ 'cha.maxInputTokens': 2000, 'editor.fontSize': 16 }))).toMatchObject({
      generationModel: 'fixture-gen-model', maxInputTokens: 2000 });
  });

  it('NFR-03 parity (Q-S8): a prompt over maxInputTokens x 4 characters is refused locally; nothing is sent', async () => {
    const calls = live();
    const c = start({ GEMINI_API_KEY: fakeKey() }, { settingsFile: settings({ 'cha.maxInputTokens': 1000 }) });
    await c.say('x'.repeat(4001));
    c.input.end();
    expect(await c.done).toBe(0);
    expect(c.out.text).toContain(chat.TEXT.tooLong(4000));
    expect(calls).toEqual([]);
    expect(turns()[0]).toMatchObject({ error: 'too_long', sent: null, paste: true, chars: 4001 });
  });

  it('NFR-03 parity: the budget holds for the redacted prompt as sent (a placeholder can be longer than what it replaces)', async () => {
    const prompts: string[] = [];
    live({ onCall: (x) => prompts.push(x.texts[0]!) });
    const c = start({ GEMINI_API_KEY: fakeKey() }, { settingsFile: settings({ 'cha.maxInputTokens': 1000 }) });
    const mails = (n: number) => Array(n).fill('a@b.io').join(' '); // 6 characters each, 16 as [REDACTED:email]
    const b = 'b'.repeat(1500);
    await c.say(mails(150)); // 1,049 characters, 2,549 redacted: fits alone
    await c.say(b); // with a's turn 2,590 characters before redaction but 4,090 after: a's turn is dropped
    await c.say(mails(300)); // 2,099 characters, 5,099 redacted: over the budget on its own; the history stays
    await c.say('d');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(prompts).toEqual([`Participant: ${Array(150).fill('[REDACTED:email]').join(' ')}`, `Participant: ${b}`,
      `Participant: ${b}\nAssistant: ok\nParticipant: d`]);
    expect(turns().map((t) => [t.error, t.dropped_turns, t.sent === null])).toEqual([[null, 0, false], [null, 1, false], ['too_long', 0, true], [null, 0, false]]);
    expect(c.out.text).toContain(chat.TEXT.tooLong(4000));
  });

  it('a restart cuts off an unfinished last line of the chat file (a record cut short by a crash) before chat_start; complete records stay', async () => {
    live();
    const before = jsonl([{ type: 'chat_start' }, { type: 'turn', question_id: 'B-1', error: null }]);
    writeFileSync(chatFile(), `${before}{"type":"tu`);
    const c = start({ GEMINI_API_KEY: fakeKey() });
    c.input.write('m1\n\n');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(readFileSync(chatFile(), 'utf8').startsWith(`${before}{"type":"chat_start",`)).toBe(true);
    expect(readRecords(chatFile()).map((r) => r.type)).toEqual(['chat_start', 'turn', 'chat_start', 'turn', 'chat_end']);
  });

  it('a provider error shows only its code; the record keeps the redacted text sent (SEC-10); the next message is answered', async () => {
    let failed = false;
    const calls = live({ fail: () => (failed ? undefined : (failed = true, new Response('{"error":{"message":"BODYTEXT"}}',
      { status: 400, headers: { 'content-type': 'application/json' } }))) });
    const c = start({ GEMINI_API_KEY: fakeKey() });
    await c.say('m1');
    await c.say('m2');
    c.input.end();
    expect(await c.done).toBe(0);
    expect(calls).toHaveLength(2);
    expect(c.out.text).toContain(chat.TEXT.unavailable('provider_error'));
    expect(c.out.text).not.toContain('BODYTEXT');
    expect(c.out.text).toContain('Assistant:\nok\n');
    expect(turns().map((t) => [t.error, t.sent, t.reply])).toEqual([['provider_error', 'Participant: m1', null], [null, 'Participant: m2', 'ok']]);
  });

  it('a terminal Ctrl+C discards the unsent message and the line being typed, and does not quit; the facilitator ends with /end', async () => {
    const calls = live();
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => undefined });
    const c = start({ GEMINI_API_KEY: fakeKey() }, { input });
    input.write('first line of a regretted paste\r');
    await settle();
    input.write('half typed');
    await settle();
    input.write('\u0003');
    await settle();
    expect(c.out.text).toContain(chat.TEXT.interrupted);
    input.write('next message\r\r'); // sent alone: the discarded line and the half-typed text are not part of it
    await vi.waitFor(() => expect(turns()).toHaveLength(1), { timeout: 10_000 });
    input.write(`${chat.END_COMMAND}\r`); // recognised: the half-typed text was cleared from the line
    expect(await c.done).toBe(0);
    expect(calls.map((x) => x.texts[0])).toEqual(['Participant: next message']);
    expect(readRecords(chatFile()).at(-1)).toMatchObject({ type: 'chat_end' });
    expect(chat.TEXT.banner).not.toMatch(/Ctrl\+C|quit/i);
  });

  it('Q-S2: the collector ends a message at an empty line unless more input follows within the gap', () => {
    vi.useFakeTimers();
    const got: string[] = [];
    const c = chat.collector((m) => got.push(m), 50);
    for (const l of ['a', '', 'b', '']) c.line(l); // a paste with a blank line arrives as one burst
    vi.advanceTimersByTime(50);
    expect(got).toEqual(['a\n\nb']);
    c.line('a');
    c.line('');
    vi.advanceTimersByTime(49);
    expect(got).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(got).toEqual(['a\n\nb', 'a']);
    c.line('');
    vi.advanceTimersByTime(100);
    expect(got).toHaveLength(2);
    c.line('a');
    c.flush();
    expect(got).toEqual(['a\n\nb', 'a', 'a']);
    c.line('dropped');
    c.discard();
    c.flush();
    vi.advanceTimersByTime(100);
    expect(got).toHaveLength(3);
    // End of input (A2-5): an ended message whose gap is still running is sent; an unended one only for piped input (all).
    c.line('ended');
    c.line('');
    c.end(false);
    c.line('unended');
    c.end(false);
    c.line('piped');
    c.end(true);
    vi.advanceTimersByTime(100);
    expect(got.slice(3)).toEqual(['ended', 'piped']);
  });

  it('05:693: a message of more than one line or more than 200 characters is a paste', () => {
    expect([chat.isPaste('x\ny'), chat.isPaste('x'.repeat(201)), chat.isPaste('x'.repeat(200))]).toEqual([true, true, false]);
  });

  it('TC-132 inspection: nothing under src/ or in the manifest reaches the study tools; each tool imports only its allowed modules', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Record<string, unknown>;
    for (const field of ['contributes', 'activationEvents', 'scripts', 'files']) expect(JSON.stringify(pkg[field] ?? null)).not.toMatch(/study/i);
    const src = readdirSync('src', { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name)).filter((f) => readFileSync(f, 'utf8').includes('study_'));
    expect(src).toEqual([]);
    const imports = (file: string) => [...readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)].map((m) => m[1]!)
      .filter((m) => !m.startsWith('node:')).sort();
    expect(imports('eval/study_chat.ts')).toEqual(['../src/core/config', '../src/core/llm', '../src/core/redact', './study_protocol', 'ajv']);
    expect(imports('eval/study_session.ts')).toEqual(['../src/core/config', './study_protocol']);
    expect(imports('eval/study_protocol.ts')).toEqual(['../src/core/config']);
    // design F11: only study_protocol.ts is shared; no entry bundles another entry's `require.main === module` block.
    expect(imports('eval/study_analysis.ts').filter((m) => /study_(chat|session|analysis)/.test(m))).toEqual([]);
    for (const f of ['eval/study_chat.ts', 'eval/study_session.ts', 'eval/study_analysis.ts']) {
      expect(readFileSync(f, 'utf8').match(/require\.main === module/g)).toHaveLength(1);
    }
    expect(readFileSync('eval/study_protocol.ts', 'utf8')).not.toMatch(/require\.main/);
  });
});

// -------------------------------------------------------------------------------------------------------------------
describe('the session timer, eval/study_session.ts (05 sections 5.3, 5.6, 5.7)', () => {
  let dir: string;
  let protocolFile: string;
  let protocol: Protocol;
  let data: string;
  const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] as ('setTimeout' | 'clearTimeout' | 'Date' | 'performance')[] };
  const run = (code: string, position: number, extra: string[] = [], file = protocolFile) =>
    ['run', '--participant', code, '--position', String(position), '--protocol', file, '--data', data, ...extra];
  function start(argv: string[], env: Record<string, string> = {}) {
    const input = new PassThrough();
    const out = sink();
    return { input, out, done: session.main(argv, env, { input, output: out.stream }) };
  }
  const records = (code = 'S03', position = 1) => readRecords(blockPath(data, code, position));

  beforeAll(() => {
    dir = join(root, 'session');
    protocolFile = writeProtocol(dir);
    protocol = loadProtocol(protocolFile);
  });
  beforeEach(() => { data = mkdtempSync(join(dir, 'data-')); });

  it('05:717-720: SEQUENCES is balanced: each condition and set twice per position, each pair twice, six condition orders', () => {
    const rows = Object.values(SEQUENCES);
    expect(rows).toHaveLength(6);
    for (let pos = 0; pos < 3; pos++) {
      for (const c of CONDITIONS) expect(rows.filter((r) => r[pos]![0] === c)).toHaveLength(2);
      for (const s of SETS) expect(rows.filter((r) => r[pos]![1] === s)).toHaveLength(2);
    }
    for (const c of CONDITIONS) for (const s of SETS) expect(rows.flat().filter(([x, y]) => x === c && y === s)).toHaveLength(2);
    expect(new Set(rows.map((r) => r.map(([c]) => c).join(' '))).size).toBe(6);
  });

  it('blockOf: S03 (sequence S3) at position 1 is CHA with set B; an unknown code and position 4 are refused', () => {
    expect(blockOf(protocol, 'S03', 1)).toEqual({ participant: 'S03', position: 1, sequence: 'S3', condition: 'CHA', set: 'B' });
    expect(blockOf(protocol, 'PILOT', 2)).toMatchObject({ sequence: 'S1', condition: 'LN', set: 'B' });
    expect(code(thrown(() => blockOf(protocol, 'S99', 1)))).toBe('bad_argument');
    expect(code(thrown(() => blockOf(protocol, 'S03', 4)))).toBe('bad_argument');
  });

  it.each([
    ['cap_s', (p: Record<string, unknown>) => { p.cap_s = 30; }],
    ['seeds.bootstrap', (p: Record<string, unknown>) => { p.seeds = { assignment: 1, bootstrap: -1, grader2: 1 }; }],
    ['participants.S01', (p: Record<string, unknown>) => { p.participants = { S01: 'S7' }; }],
    ['participants', (p: Record<string, unknown>) => { p.participants = { X1: 'S1' }; }],
    ['practice', (p: Record<string, unknown>) => { p.practice = ['one']; }],
    ['version', (p: Record<string, unknown>) => { p.version = 2; }],
  ])('loadProtocol refuses a bad %s with bad_protocol, naming the field and never the value', (field, change) => {
    const folder = join(dir, 'S7 X1 30 -1'); // the message starts with the file's path, which may hold any text (mkdtemp)
    mkdirSync(folder, { recursive: true });
    const file = join(folder, `bad-${field}.json`);
    const p = JSON.parse(readFileSync(protocolFile, 'utf8')) as Record<string, unknown>;
    change(p);
    writeFileSync(file, JSON.stringify(p));
    const e = thrown(() => loadProtocol(file));
    expect(code(e)).toBe('bad_protocol');
    const message = (e as Error).message;
    expect(message.startsWith(`${file}: `)).toBe(true);
    expect(message.slice(file.length)).toContain(field);
    expect(message.slice(file.length)).not.toMatch(/S7|X1|\b30\b|-1/);
  });

  it('a normal block: block_start with the environment; each display written before its answer; elapsed is the monotonic time', async () => {
    vi.useFakeTimers({ ...FAKE, now: new Date('2027-02-06T09:00:00Z') });
    const t = start(run('S03', 1), { TERM_PROGRAM_VERSION: '1.151.1' });
    await settle();
    expect(records()).toEqual([
      { type: 'block_start', at: '2027-02-06T09:00:00.000Z', at_ms: Date.parse('2027-02-06T09:00:00Z'), participant: 'S03', sequence: 'S3',
        position: 1, condition: 'CHA', set: 'B', questions_file: 'peer_b_v1.jsonl', questions_sha256: protocol.sets.B.sha256, cap_s: 240,
        wrapup_s: 20, vscode: '1.151.1', vsix_sha256: null, machine: 'laptop-1', tools: 'source', deviations: [] },
      { type: 'display', question_id: 'B-1', index: 1, at: '2027-02-06T09:00:00.000Z', at_ms: Date.parse('2027-02-06T09:00:00Z') },
    ]);
    expect(t.out.text).toContain(`Question 1 of 2:\nWhere is synthetic thing B?\n${session.TEXT.skipHint}\n`);
    vi.advanceTimersByTime(61_234);
    t.input.write('It is in BThing.java\nsrc/BThing.java:1-5\n4\n');
    await settle();
    const [, shown, answered] = records();
    expect(answered).toEqual({ type: 'answer', question_id: 'B-1', index: 1, at: '2027-02-06T09:01:01.234Z', at_ms: (shown!.at_ms as number) + 61_234,
      elapsed_ms: 61_234, answer: 'It is in BThing.java', evidence: 'src/BThing.java:1-5', confidence: 4, timeout: false, skip: false, interrupted: false });
    expect(records()[3]).toMatchObject({ type: 'display', question_id: 'B-2', index: 2 });
    expect(t.out.text.split(session.TEXT.skipHint)).toHaveLength(2); // the hint only with the first question
    t.input.write('Dev One\n-\n3\n');
    expect(await t.done).toBe(0);
    expect(records().slice(4).map((r) => r.type)).toEqual(['answer', 'block_end']);
    expect(records()[4]).toMatchObject({ question_id: 'B-2', answer: 'Dev One', evidence: '', confidence: 3, elapsed_ms: 0 });
    expect(t.out.text).toContain(session.TEXT.done);
  });

  it('re-prompts a bad evidence or confidence; blank lines are ignored at every prompt (an LN double Enter records nothing)', async () => {
    const t = start(run('S03', 1));
    t.input.write('ans one\n\nline 40\nOwner.java#find\n\n7\n4\n\n\nans two\na/B.java:1-2; C.java\n5\n');
    expect(await t.done).toBe(0);
    expect(records().filter((r) => r.type === 'answer').map((r) => [r.answer, r.evidence, r.confidence])).toEqual([
      ['ans one', 'Owner.java#find', 4], ['ans two', 'a/B.java:1-2; C.java', 5]]);
    expect(t.out.text.split(session.TEXT.evidenceHint)).toHaveLength(2);
    expect(t.out.text.split(session.TEXT.confidenceHint)).toHaveLength(2);
    expect(['File.java:120-148', 'File.java#method', 'a/b/Owner.java:40', '-', 'A.java; B.kt#x, C.ts:1-2'].every(session.validEvidence)).toBe(true);
    expect(['', 'line 40', 'File.java:', 'File:1-2', 'A.java;', 'File.java#1x'].some(session.validEvidence)).toBe(false);
  });

  it('05:793: /skip at any field records a skip and moves on', async () => {
    const t = start(run('S03', 1));
    t.input.write('/skip\nkept answer\n-\n /skip \n');
    expect(await t.done).toBe(0);
    expect(records().filter((r) => r.type === 'answer').map((r) => [r.skip, r.answer, r.evidence, r.confidence, r.timeout])).toEqual([
      [true, '', '', null, false], [true, 'kept answer', '', null, false]]);
  });

  it('05:792 and 05:815: the cap warns with the wrap-up text; a submit in the wrap-up is a timeout with its full text; the hard close keeps completed fields', async () => {
    vi.useFakeTimers(FAKE);
    const t = start(run('S03', 1));
    await settle();
    vi.advanceTimersByTime(240_000);
    expect(t.out.text).toContain(session.TEXT.timeout(20));
    vi.advanceTimersByTime(5_000);
    t.input.write('late but complete\nB.java:1\n2\n');
    await settle();
    expect(records()[2]).toMatchObject({ question_id: 'B-1', answer: 'late but complete', evidence: 'B.java:1', confidence: 2, timeout: true,
      elapsed_ms: 245_000, interrupted: false });
    t.input.write('partial answer\n');
    await settle();
    vi.advanceTimersByTime(260_000);
    expect(await t.done).toBe(0);
    expect(records()[4]).toMatchObject({ question_id: 'B-2', answer: 'partial answer', evidence: '', confidence: null, timeout: true,
      skip: false, elapsed_ms: 260_000 });
    expect(records().at(-1)!.type).toBe('block_end');
  });

  it('in a terminal, the hard close keeps the text typed so far and clears it from the line, so it never joins the next answer', async () => {
    vi.useFakeTimers(FAKE);
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => undefined });
    const out = sink();
    const done = session.main(run('S03', 1), {}, { input, output: out.stream });
    await settle();
    input.write('half an answer');
    await settle();
    vi.advanceTimersByTime(260_000);
    await settle();
    for (const line of ['next\r', '-\r', '3\r']) { // one at a time: a terminal drops lines typed before their prompt
      input.write(line);
      await settle();
    }
    expect(await done).toBe(0);
    expect(records().filter((r) => r.type === 'answer').map((r) => [r.answer, r.timeout])).toEqual([['half an answer', true], ['next', false]]);
  });

  it('A2-1: in a terminal, a multi-line paste at a prompt is one field: no pasted line is dropped as type-ahead', async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => undefined });
    const out = sink();
    const done = session.main(run('S03', 1), {}, { input, output: out.stream });
    await settle();
    for (const chunk of ['part one\rpart two\r\rpart three\r', '-\r', '3\r', 'next\r', '-\r', '3\r']) { // the paste is one chunk
      input.write(chunk);
      await settle();
    }
    expect(await done).toBe(0);
    expect(records().filter((r) => r.type === 'answer').map((r) => [r.answer, r.evidence, r.confidence])).toEqual([
      ['part one part two part three', '', 3], ['next', '', 3]]);
  });

  it('a block file is never overwritten; --resume closes a dangling question as interrupted and never shows it again', async () => {
    const file = blockPath(data, 'S03', 1);
    mkdirSync(join(data, 'S03'));
    writeFileSync(file, jsonl([{ type: 'block_start', participant: 'S03' }, { type: 'display', question_id: 'B-1', index: 1, at: 'x', at_ms: 1 }]));
    const again = start(run('S03', 1));
    expect(await again.done).toBe(2);
    expect(again.out.text).toContain('file_exists');
    const t = start(run('S03', 1, ['--resume', '--machine', 'laptop-2']));
    t.input.write('second answer\n-\n5\n');
    expect(await t.done).toBe(0);
    expect(records().slice(2)).toEqual([
      { type: 'answer', question_id: 'B-1', index: 1, at: expect.any(String) as unknown, at_ms: expect.any(Number) as unknown, elapsed_ms: null, answer: '',
        evidence: '', confidence: null, timeout: true, skip: false, interrupted: true },
      { type: 'resume', at: expect.any(String) as unknown, at_ms: expect.any(Number) as unknown, vscode: null, vsix_sha256: null, machine: 'laptop-2', tools: 'source', deviations: [] },
      expect.objectContaining({ type: 'display', question_id: 'B-2', index: 2 }),
      expect.objectContaining({ type: 'answer', question_id: 'B-2', answer: 'second answer' }),
      expect.objectContaining({ type: 'block_end' }),
    ]);
    expect(t.out.text).not.toContain('synthetic thing B');
    const done = start(run('S03', 1, ['--resume']));
    expect(await done.done).toBe(2);
    expect(done.out.text).toContain('file_exists');
  });

  it('--resume first cuts off an unfinished last line (a record cut short by a crash), keeping every complete record', async () => {
    const file = blockPath(data, 'S03', 1);
    mkdirSync(join(data, 'S03'));
    const complete = jsonl([{ type: 'block_start', participant: 'S03' }, { type: 'display', question_id: 'B-1', index: 1, at: 'x', at_ms: 1 }]);
    writeFileSync(file, `${complete}{"type":"answer","question_id":"B-`);
    const t = start(run('S03', 1, ['--resume']));
    t.input.write('second answer\n-\n5\n');
    expect(await t.done).toBe(0);
    expect(readFileSync(file, 'utf8').startsWith(`${complete}{"type":"answer","question_id":"B-1",`)).toBe(true);
    expect(records().map((r) => [r.type, r.question_id ?? null])).toEqual([['block_start', null], ['display', 'B-1'], ['answer', 'B-1'],
      ['resume', null], ['display', 'B-2'], ['answer', 'B-2'], ['block_end', null]]);
  });

  it('the input closing mid-question leaves the question open for --resume (exit 1, nothing answered)', async () => {
    const t = start(run('S03', 1));
    await settle();
    t.input.end();
    expect(await t.done).toBe(1);
    expect(t.out.text).toContain('--resume');
    expect(records().map((r) => r.type)).toEqual(['block_start', 'display']);
    expect(openQuestion(records())).toBe('B-1');
  });

  it('a set file edited after hashing is bad_question_file; a blank set file is bad_protocol', async () => {
    const edited = writeProtocol(join(dir, 'edited'));
    appendFileSync(loadProtocol(edited).sets.B.file, '\n');
    const t = start(run('S03', 1, [], edited));
    expect(await t.done).toBe(2);
    expect(t.out.text).toContain('bad_question_file');
    const blank = writeProtocol(join(dir, 'blank'), (p) => { p.sets.B = { file: '', sha256: '' }; });
    const u = start(run('S03', 1, [], blank));
    expect(await u.done).toBe(2);
    expect(u.out.text).toContain('bad_protocol');
    expect(existsSync(join(data, 'S03'))).toBe(false);
  });

  it('05:682-683: a different VS Code version or VSIX is printed and recorded as a deviation, not refused', async () => {
    const vsix = join(dir, 'other.vsix');
    writeFileSync(vsix, 'not the study build');
    const file = writeProtocol(join(dir, 'pinned'), (p) => { p.vscode_version = '1.151.1'; p.vsix_sha256 = 'a'.repeat(64); });
    const t = start(run('S03', 1, ['--vsix', vsix], file), { TERM_PROGRAM_VERSION: '1.150.0' });
    await settle();
    expect(t.out.text.match(/^DEVIATION: /gm)).toHaveLength(2);
    expect(records()[0]).toMatchObject({ vscode: '1.150.0', vsix_sha256: sha('not the study build'),
      deviations: [expect.stringContaining('1.150.0'), expect.stringContaining('VSIX')] });
    t.input.end();
    expect(await t.done).toBe(1);
  });

  it('practice shows the position\'s practice question under the same timer and writes nothing', async () => {
    const before = existsSync(DEFAULTS.data);
    const t = start(['practice', '--position', '2', '--protocol', protocolFile]);
    t.input.write('an answer\n-\n3\n');
    expect(await t.done).toBe(0);
    expect(t.out.text).toContain('Question 1 of 1:\nPractice two?\n');
    expect(t.out.text).toContain(session.TEXT.practiceDone);
    expect(readdirSync(data)).toEqual([]);
    expect(existsSync(DEFAULTS.data)).toBe(before);
  });

  it('readRecords and openQuestion: a missing file, an unfinished last line, a malformed line, the open question', () => {
    const file = join(data, 'r.jsonl');
    expect(readRecords(file)).toEqual([]);
    writeFileSync(file, `${jsonl([{ type: 'display', question_id: 'q1' }, { type: 'answer', question_id: 'q1' }, { type: 'display', question_id: 'q2' }])}{"type":"ans`);
    expect(readRecords(file)).toHaveLength(3);
    expect(openQuestion(readRecords(file))).toBe('q2');
    expect(openQuestion(readRecords(file).slice(0, 2))).toBeNull();
    writeFileSync(file, `${jsonl([{ type: 'display' }])}not json\n`);
    const e = thrown(() => readRecords(file));
    expect([code(e), (e as Error).message]).toEqual(['bad_session_file', expect.stringContaining(`${file}:2`)]);
  });

  it('type-ahead: with a terminal, lines queued before a prompt are dropped when it appears', async () => {
    const input = new PassThrough();
    const rl = createInterface({ input, terminal: false });
    const lines = session.lineReader(rl, true);
    input.write('typed early\n');
    await settle();
    const next = lines.ask('Answer: ', new AbortController().signal);
    input.write('\nanswer\n');
    expect(await next).toBe('answer');
    rl.close();
  });
});

// -------------------------------------------------------------------------------------------------------------------
describe('assignment and the statistics (05 sections 5.3, 6.2-6.5; T19)', () => {
  it('mulberry32 is pinned, so recorded seeds keep reproducing', () => {
    const rand = mulberry32(1);
    expect([rand(), rand(), rand()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  });

  it('assign: S01-S06 a permutation of S1-S6, S07-S09 of S1-S3, S10 S4, PILOT S1; reproducible from the seed', () => {
    const sorted = (xs: string[]) => [...xs].sort();
    for (const seed of [0, 1, 1234567, 2 ** 32 - 1]) {
      const a = analysis.assign(seed);
      expect(Object.keys(a).sort()).toEqual(['PILOT', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10']);
      expect(sorted(['S01', 'S02', 'S03', 'S04', 'S05', 'S06'].map((p) => a[p]!))).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
      expect(sorted(['S07', 'S08', 'S09'].map((p) => a[p]!))).toEqual(['S1', 'S2', 'S3']);
      expect([a.S10, a.PILOT]).toEqual(['S4', 'S1']);
      expect(analysis.assign(seed)).toEqual(a);
    }
    expect(analysis.assign(1)).not.toEqual(analysis.assign(2));
    expect(analysis.shuffled([1, 2, 3, 4, 5], mulberry32(9)).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('the assign command writes the protocol template once, with the seeds, and never overwrites it', async () => {
    const file = join(root, 'assign', 'protocol.json');
    const out = sink();
    expect(await analysis.main(['assign', '--seed', '1', '--bootstrap-seed', '2', '--grader2-seed', '3', '--out', file], out.stream)).toBe(0);
    const p = loadProtocol(file);
    expect([p.participants, p.seeds, p.cap_s, p.wrapup_s, p.bootstrap_resamples]).toEqual([analysis.assign(1), { assignment: 1, bootstrap: 2, grader2: 3 }, 240, 20, 10_000]);
    expect(out.text).toContain('assignment seed 1');
    const again = sink();
    expect(await analysis.main(['assign', '--out', file], again.stream)).toBe(2);
    expect(again.text).toContain('file_exists');
    const random = join(root, 'assign', 'random.json');
    expect(await analysis.main(['assign', '--out', random], sink().stream)).toBe(0);
    expect(Object.values(loadProtocol(random).seeds).every((s) => Number.isInteger(s))).toBe(true);
    expect(await analysis.main(['assign', '--seed', '4294967296', '--out', join(root, 'assign', 'x.json')], sink().stream)).toBe(2);
  });

  it('median: odd, even (mean of the middle two), empty', () => {
    expect([analysis.median([3, 1, 2]), analysis.median([4, 1, 3, 2]), analysis.median([])]).toEqual([2, 2.5, null]);
  });

  it('cohensKappa: TC-102\'s yes/no table, a 0/1/2 table, and one shared category', () => {
    const times = (n: number, pair: readonly [string, string]) => Array.from({ length: n }, () => pair);
    const tc102 = analysis.cohensKappa([...times(5, ['yes', 'yes']), ...times(2, ['no', 'no']), ...times(2, ['yes', 'no']), ['no', 'yes']]);
    expect(tc102).toMatchObject({ n: 10, agree: 7 });
    expect([tc102.p_o, tc102.p_e, tc102.kappa]).toEqual([expect.closeTo(0.7, 9), expect.closeTo(0.54, 9), expect.closeTo(0.348, 3)]);
    const a = [2, 2, 2, 1, 1, 0, 0, 2, 1, 0];
    const b = [2, 2, 1, 1, 0, 0, 0, 2, 1, 1];
    const graded = analysis.cohensKappa(a.map((x, i) => [String(x), String(b[i])] as const));
    expect([graded.agree, graded.p_o, graded.p_e, graded.kappa]).toEqual([7, expect.closeTo(0.7, 9), expect.closeTo(0.33, 9), expect.closeTo(0.552, 3)]);
    expect(analysis.cohensKappa(times(4, ['2', '2']))).toEqual({ n: 4, agree: 4, p_o: 1, p_e: 1, kappa: null });
    expect(analysis.cohensKappa([])).toEqual({ n: 0, agree: 0, p_o: null, p_e: null, kappa: null });
  });

  it('bootstrap: reproducible from the seed; lo <= median <= hi; both bounds are medians of some resample; none for no values', () => {
    const values = [1, 2, 3, 4, 5];
    const ci = analysis.bootstrap(values, analysis.median, 2000, 42);
    expect(analysis.bootstrap(values, analysis.median, 2000, 42)).toEqual(ci);
    expect(ci.lo! <= 3 && 3 <= ci.hi!).toBe(true);
    expect(values).toEqual(expect.arrayContaining([ci.lo, ci.hi])); // an odd resample's median is one of the values
    expect(ci.lo).toBeLessThan(ci.hi!);
    expect(analysis.bootstrap([], analysis.median, 100, 1)).toEqual({ lo: null, hi: null });
  });

  it('bootstrap, hand-computed (05:567, 05:927): R resamples of values.length items each; the 95% cut-offs are nearest ranks 25 and 975 of 1,000', () => {
    const values = [4, 8, 15];
    let calls = 0;
    const ci = analysis.bootstrap(values, (xs) => {
      expect(xs).toHaveLength(3);
      expect(xs.every((x) => values.includes(x))).toBe(true);
      return ++calls; // the r-th resample's statistic is r, so the sorted statistics are 1, 2, ..., 1000
    }, 1000, 1);
    expect(calls).toBe(1000);
    expect(ci).toEqual({ lo: 25, hi: 975 }); // ranks ceil(2.5 x 1000 / 100) = 25 and ceil(97.5 x 1000 / 100) = 975
  });

  it('stratifiedSample: ceil(share) per stratum, reproducible; a stratum of 1 keeps 1; no float overshoot', () => {
    const rows = Array.from({ length: 108 }, (_, i) => ({ row: `r${String(i + 1).padStart(3, '0')}`, stratum: `s${i % 18}` }));
    const picked = analysis.stratifiedSample(rows, 0.2, 99);
    expect(picked).toHaveLength(36);
    expect(new Set(picked).size).toBe(36);
    for (let s = 0; s < 18; s++) expect(picked.filter((r) => rows.find((x) => x.row === r)!.stratum === `s${s}`)).toHaveLength(2);
    expect(analysis.stratifiedSample(rows, 0.2, 99)).toEqual(picked);
    expect(picked).toEqual([...picked].sort());
    expect(analysis.stratifiedSample([{ row: 'r1', stratum: 'x' }], 0.2, 1)).toEqual(['r1']);
    expect(analysis.stratifiedSample(Array.from({ length: 15 }, (_, i) => ({ row: `r${i}`, stratum: 'x' })), 0.2, 1)).toHaveLength(3); // 0.2 x 15 is 3.0000000000000004
  });

  it.each([
    [[5, 0.5, 'met', 0.1, 'met', 'met'], 'incomplete'],
    [[6, 0, 'missed', -0.2, 'met', 'met'], 'failure'],
    [[6, 0.4, 'met', 0.1, 'missed', 'met'], 'failure'],
    [[6, 0.4, 'met', 0.1, 'met', 'missed'], 'failure'],
    [[6, 0.4, 'met', 0.1, 'met', 'met'], 'success_if_g1'],
    [[6, 0.4, 'met', 0, 'met', 'met'], 'partial'],
    [[6, 0.2, 'missed', 0.05, 'met', 'met'], 'partial'],
  ] as const)('9.2 rule order: (n, median, T1, lo, T2, T3) = %j gives %s', ([n, median, t1, lo, t2, t3], outcome) => {
    expect(analysis.rq1(n, median, lo, { T1: t1, T2: t2, T3: t3 })).toBe(outcome);
  });
});

// -------------------------------------------------------------------------------------------------------------------
// The dummy study (05:567, 07:382). Cap 240 s; S01-S06 on S1-S6. Per block (q1 locate, q2 ownership):
//   IG  (2, 80 s, conf 3), (0, 50 s, conf 4 for S01-S03, 2 for S04-S06), but S06's q2 scores 1: T_IG = median(80, 240) = 160.
//   LN  (2, 120 s), (2, 120 s), but S01's q2 is a skip graded 2 by mistake (score 0, t = cap): T_LN = 120, S01 180.
//   CHA as below; S02's q2 scored 2 but submitted in the wrap-up (timeout, t = cap); S04's q2 has no answer text.
//            answers            T_CHA  R_p = 1 - T_CHA/160   A_CHA  A_IG  d_p
//   S01  (2,60) (2,100)           80    0.5                  1.0    0.5   0.5
//   S02  (2,100) (2,250 timeout) 170   -0.0625               1.0    0.5   0.5
//   S03  (2,80) (0,70 conf 5)    160    0                    0.5    0.5   0
//   S04  (2,160) (0,100 conf 1)  200   -0.25                 0.5    0.5   0
//   S05  (2,30) (2,50)            40    0.75                 1.0    0.5   0.5
//   S06  (2,60) (2,100)           80    0.5                  1.0    0.75  0.25
// Primary: median of [-0.25, -0.0625, 0, 0.5, 0.5, 0.75] = 0.25 (T1 met at the boundary), faster 3 of 6. d_p median 0.375.
interface Dummy { score: number; s: number; conf?: number | null; timeout?: boolean; skip?: boolean; text?: string }
const CHA_DUMMY: Record<string, [Dummy, Dummy]> = {
  S01: [{ score: 2, s: 60 }, { score: 2, s: 100 }], S02: [{ score: 2, s: 100 }, { score: 2, s: 250, timeout: true }],
  S03: [{ score: 2, s: 80 }, { score: 0, s: 70, conf: 5 }], S04: [{ score: 2, s: 160 }, { score: 0, s: 100, conf: 1, text: '' }],
  S05: [{ score: 2, s: 30 }, { score: 2, s: 50 }], S06: [{ score: 2, s: 60 }, { score: 2, s: 100 }],
};
const dummy = (p: string, c: StudyCondition): [Dummy, Dummy] =>
  c === 'IG' ? [{ score: 2, s: 80, conf: 3 }, p === 'S06' ? { score: 1, s: 50, conf: 2 } : { score: 0, s: 50, conf: ['S01', 'S02', 'S03'].includes(p) ? 4 : 2 }]
    : c === 'LN' ? [{ score: 2, s: 120 }, p === 'S01' ? { score: 2, s: 30, skip: true, conf: null } : { score: 2, s: 120 }]
      : CHA_DUMMY[p]!;
const PEOPLE = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06'];
let answerCount = 0;

/** Writes every block file of the dummy study, S01's LN chat file and S01's CHA asks file. */
function writeDummyStudy(protocol: Protocol, data: string): void {
  for (const [i, p] of PEOPLE.entries()) {
    mkdirSync(join(data, p), { recursive: true });
    for (const position of [1, 2, 3]) {
      const b = blockOf(protocol, p, position);
      let at = Date.UTC(2027, 1, 6) + (i * 3 + position) * 3_600_000;
      const records: object[] = [{ type: 'block_start', at: 'x', participant: p, sequence: b.sequence, position, condition: b.condition, set: b.set,
        questions_sha256: protocol.sets[b.set].sha256 }];
      for (const [k, d] of dummy(p, b.condition).entries()) {
        const id = `${b.set}-${k + 1}`;
        records.push({ type: 'display', question_id: id, index: k + 1, at: 'x', at_ms: at });
        at += d.s * 1000;
        records.push({ type: 'answer', question_id: id, index: k + 1, at: 'x', at_ms: at, elapsed_ms: d.s * 1000,
          answer: d.skip ? '' : d.text ?? `Dummy answer text number ${++answerCount}`, evidence: d.skip || d.text === '' ? '' : `src/deep/path/Secret${k + 1}.java:1-2`,
          confidence: d.conf === undefined ? 3 : d.conf, timeout: d.timeout ?? false, skip: d.skip ?? false, interrupted: false });
        at += 10_000;
      }
      records.push({ type: 'block_end' });
      writeFileSync(blockPath(data, p, position), jsonl(records));
    }
  }
  const turn = (question_id: string, paste: boolean, error: string | null) =>
    ({ type: 'turn', question_id, paste, error, sent: error === 'too_long' || error === 'question_ended' ? null : 'CHAT-TEXT-SENT', reply: 'CHAT-TEXT-REPLY' });
  writeFileSync(blockPath(data, 'S01', 2, '.chat.jsonl'), jsonl([{ type: 'chat_start' }, turn('B-1', false, null), turn('B-1', true, 'provider_error'),
    turn('B-1', true, 'too_long'), turn('B-1', true, 'question_ended'), turn('B-2', false, null), { type: 'chat_end' }]));
  writeFileSync(blockPath(data, 'S01', 3, '.asks.json'), JSON.stringify({ counts: { 'C-1': 2, 'C-2': 1 }, outside: 0 }));
}

/** The sheet graded as the dummy study says; `change` edits rows (header first) before writing. */
function grade(sheetFile: string, keyFile: string, out: string, change: (sheet: string[][], key: string[][]) => void = () => undefined): string {
  const sheet = parseCsv(readFileSync(sheetFile, 'utf8'));
  const key = parseCsv(readFileSync(keyFile, 'utf8'));
  const col = (rows: string[][], name: string) => rows[0]!.indexOf(name);
  for (const k of key.slice(1)) {
    const [participant, condition, id] = [k[col(key, 'participant')]!, k[col(key, 'condition')] as StudyCondition, k[col(key, 'question_id')]!];
    const row = sheet.find((r) => r[0] === k[0])!;
    row[col(sheet, 'accuracy')] = String(dummy(participant, condition)[Number(id.slice(2)) - 1]!.score);
  }
  change(sheet, key);
  writeFileSync(out, csv(sheet));
  return out;
}

describe('eval/study_analysis.ts on the dummy study (05 sections 5.10, 6.2-6.6, 9.2; 07 CHA-45b)', () => {
  let dir: string;
  let protocolFile: string;
  let protocol: Protocol;
  let data: string;
  let sheetFile: string;
  let keyFile: string;
  let graded: string;
  const studyOf = (exclusions?: analysis.Exclusions, sheet = graded, key = keyFile) =>
    analysis.analyse({ protocol, protocolSha256: sha(readFileSync(protocolFile)), data, sheetFile: sheet, keyFile: key, exclusions });

  beforeAll(async () => {
    dir = join(root, 'analysis');
    protocolFile = writeProtocol(dir);
    protocol = loadProtocol(protocolFile);
    data = join(dir, 'data');
    writeDummyStudy(protocol, data);
    const out = sink();
    expect(await analysis.main(['sheet', '--protocol', protocolFile, '--data', data], out.stream), out.text).toBe(0);
    [sheetFile, keyFile] = [join(data, 'grading', 'sheet.csv'), join(data, 'grading', 'key.csv')];
    graded = grade(sheetFile, keyFile, join(dir, 'graded.csv'));
  });

  it('sheet: SHEET_COLUMNS, one row per answer; blind (no code, sequence, position, condition or time); one code per block; evidence reduced', async () => {
    const sheet = parseCsv(readFileSync(sheetFile, 'utf8'));
    const key = parseCsv(readFileSync(keyFile, 'utf8'));
    expect(sheet[0]).toEqual([...SHEET_COLUMNS]);
    expect(key[0]).toEqual(['row', 'code', 'participant', 'sequence', 'position', 'condition', 'set', 'question_id', 'questions_sha256']);
    expect([sheet.length, key.length]).toEqual([37, 37]);
    expect(sheet.slice(1).map((r) => r[0]).sort()).toEqual(key.slice(1).map((r) => r[0]).sort());
    expect(sheet.slice(1).map((r) => r[0]).sort()).toEqual(Array.from({ length: 36 }, (_, i) => `r${String(i + 1).padStart(3, '0')}`));
    for (const cell of sheet.slice(1).flatMap((r) => [r[0], ...r.slice(2)])) {
      expect(cell).not.toMatch(/\bS0\d\b|\bS[1-6]\b|\b(IG|LN|CHA)\b|\b20\d\d-\d\d-\d\d|\d{13}/);
    }
    const blocks = new Map<string, Set<string>>();
    for (const k of key.slice(1)) blocks.set(`${k[2]} ${k[4]}`, (blocks.get(`${k[2]} ${k[4]}`) ?? new Set()).add(k[1]!));
    expect([...blocks.values()].every((codes) => codes.size === 1)).toBe(true);
    const codes = [...blocks.values()].map((c) => [...c][0]!);
    expect(new Set(codes).size).toBe(18);
    expect(codes.every((c) => /^[A-Z]{3}$/.test(c) && c !== 'CHA' && !/^(IG|LN)/.test(c))).toBe(true);
    const answers = sheet.slice(1).map((r) => r[SHEET_COLUMNS.indexOf('answer')]!);
    expect(answers.filter((a) => a.startsWith('Dummy answer text number')).every((a) => / \[Secret[12]\.java:1-2\]$/.test(a))).toBe(true);
    expect(answers.join('\n')).not.toContain('src/deep');
    expect(answers.filter((a) => a === '[skipped]')).toHaveLength(1);
    expect(answers.filter((a) => a === '[no answer]')).toHaveLength(1);
    expect(sheet.slice(1).every((r) => ['accuracy', 'support', 'facts_present', 'notes'].every((c) => r[SHEET_COLUMNS.indexOf(c as 'notes')] === ''))).toBe(true);
    const gold = sheet.slice(1).find((r) => r[2] === 'B-1')!;
    expect(gold.slice(2, 8)).toEqual(['B-1', 'locate', 'Where is synthetic thing B?', 'In BThing.java', '1. the thing [key]', 'src/BThing.java:1-5']);
    const again = sink();
    expect(await analysis.main(['sheet', '--protocol', protocolFile, '--data', data], again.stream)).toBe(2);
    expect(again.text).toContain('file_exists');
  });

  it('sheet refusals: a block with an unanswered question is block_open; a sheet inside the checkout outside eval/study/data is refused', async () => {
    const open = join(dir, 'open-data');
    mkdirSync(join(open, 'S01'), { recursive: true });
    writeFileSync(blockPath(open, 'S01', 1), jsonl([{ type: 'block_start' }, { type: 'display', question_id: 'A-1', index: 1, at: 'x', at_ms: 1 }]));
    const out = sink();
    expect(await analysis.main(['sheet', '--protocol', protocolFile, '--data', open], out.stream)).toBe(2);
    expect(out.text).toContain('block_open');
    const inside = sink();
    expect(await analysis.main(['sheet', '--protocol', protocolFile, '--data', data, '--out-sheet', 'eval/study/sheet.csv',
      '--out-key', join(dir, 'k.csv')], inside.stream)).toBe(2);
    expect(inside.text).toContain('eval/study/data');
    expect(existsSync('eval/study/sheet.csv') || existsSync(join(dir, 'k.csv'))).toBe(false);
  });

  it('sheet refuses a block whose block_start names another questions_sha256 than protocol.json\'s set (another revision): nothing written', async () => {
    const other = join(dir, 'other-revision');
    writeDummyStudy(protocol, other);
    const file = blockPath(other, 'S02', 3);
    writeFileSync(file, readFileSync(file, 'utf8').replace(protocol.sets[blockOf(protocol, 'S02', 3).set].sha256, 'e'.repeat(64)));
    const out = sink();
    expect(await analysis.main(['sheet', '--protocol', protocolFile, '--data', other], out.stream)).toBe(2);
    expect(out.text).toContain(`bad_session_file: ${file}: `);
    expect(out.text).toContain('questions_sha256');
    expect(existsSync(join(other, 'grading'))).toBe(false);
  });

  it('the analysis of the dummy study matches the hand calculation', () => {
    const r = studyOf();
    expect(r.primary).toMatchObject({ n: 6, median: 0.25, above_zero: 3 });
    expect(r.primary.values).toEqual({ S01: 0.5, S02: -0.0625, S03: 0, S04: -0.25, S05: 0.75, S06: 0.5 });
    // Seed 7654321, 1,000 resamples: recomputed outside the code under test (a separate mulberry32, median and nearest rank,
    // checked against the pinned mulberry32 values above). Both bounds are resample medians: (-0.25 - 0.0625) / 2 and (0.5 + 0.75) / 2.
    expect([r.primary.lo, r.primary.hi]).toEqual([-0.15625, 0.625]);
    expect(r.rq1).toBe('partial'); // T1-T3 met, but the interval is not entirely above 0 (9.2 rule 3)
    expect(r.accuracy).toMatchObject({ n: 6, median: 0.375, values: { S01: 0.5, S02: 0.5, S03: 0, S04: 0, S05: 0.5, S06: 0.25 } });
    expect(r.confident_wrong).toEqual({ IG: { count: 3, of: 12, rate: 0.25 }, LN: { count: 0, of: 12, rate: 0 }, CHA: { count: 1, of: 12, rate: 1 / 12 } });
    expect(r.by_type).toEqual({
      locate: { IG: { points: 12, max: 12, rate: 1 }, LN: { points: 12, max: 12, rate: 1 }, CHA: { points: 12, max: 12, rate: 1 } },
      ownership: { IG: { points: 1, max: 12, rate: 1 / 12 }, LN: { points: 10, max: 12, rate: 10 / 12 }, CHA: { points: 8, max: 12, rate: 8 / 12 } },
    });
    expect(r.statuses).toEqual({ T1: 'met', T2: 'met', T3: 'met', T11: 'met' });
    expect(r.secondary.ln_vs_ig).toMatchObject({ n: 6, median: 0.25, above_zero: 5, values: { S01: -0.125 } });
    expect(r.secondary.cha_vs_ln.median).toBeCloseTo(0, 12);
    expect(r.secondary.cha_vs_ln.values.S01).toBeCloseTo(5 / 9, 12);
    // Sensitivity (a), correct answers only: T_IG = 80; T_CHA S01 80, S02 100 (its timeout drops), S03 80, S04 160, S05 40, S06 80.
    expect(r.sensitivity.correct_only).toMatchObject({ n: 6, median: 0, values: { S01: 0, S02: -0.25, S03: 0, S04: -1, S05: 0.5, S06: 0 } });
    // Sensitivity (b), score >= 1 correct: S06's IG q2 (score 1, 50 s) now counts: T_IG = 65, R = 1 - 80/65.
    expect(r.sensitivity.score_1_correct.values.S06).toBeCloseTo(1 - 80 / 65, 12);
    expect(r.sensitivity.score_1_correct.median).toBeCloseTo((-0.0625 + 0) / 2, 12);
    const at = (s: number) => r.cumulative.find((c) => c.s === s)!;
    expect(r.cumulative.map((c) => c.s)).toEqual([30, 60, 90, 120, 150, 180, 210, 240]);
    expect(at(30)).toEqual({ s: 30, IG: { correct: 0, of: 12 }, LN: { correct: 0, of: 12 }, CHA: { correct: 1, of: 12 } });
    expect(at(60)).toMatchObject({ IG: { correct: 0 }, CHA: { correct: 4 } });
    expect(at(240)).toEqual({ s: 240, IG: { correct: 6, of: 12 }, LN: { correct: 11, of: 12 }, CHA: { correct: 9, of: 12 } });
    expect(r.checks.by_position['1']).toEqual({ n: 12, median_t_ms: 120_000 });
    expect(r.checks.cha_halves).toEqual({ first: { n: 6, median_t_ms: 70_000 }, rest: { n: 6, median_t_ms: 170_000 } });
    expect(r.checks.by_set.A).toEqual({ points: 20, max: 24, rate: 20 / 24 }); // S01 IG 2, S02 CHA 4, S03 LN 4, S04 IG 2, S05 CHA 4, S06 LN 4
    expect(r.participants.find((p) => p.participant === 'S06')).toEqual({ participant: 'S06', sequence: 'S6', paired: true, fastest: ['CHA'],
      conditions: { IG: { n: 2, T_ms: 160_000, A: 0.75 }, LN: { n: 2, T_ms: 120_000, A: 1 }, CHA: { n: 2, T_ms: 80_000, A: 1 } } });
    expect(r.usage.S01).toEqual({ ln_messages: 3, ln_pastes: 1, cha_asks: 3 });
    expect(r.usage.S02).toEqual({ ln_messages: 0, ln_pastes: 0, cha_asks: null });
    const row = (p: string, q: string) => r.answers.find((a) => a.participant === p && a.question_id === q)!;
    expect(row('S01', 'B-1')).toMatchObject({ condition: 'LN', ln_messages: 2, ln_pastes: 1, cha_asks: null, score: 2, t_ms: 120_000 });
    expect(row('S01', 'B-2')).toMatchObject({ skip: true, score: 0, t_ms: 240_000, ln_messages: 1 });
    expect(row('S01', 'C-1')).toMatchObject({ condition: 'CHA', cha_asks: 2, ln_messages: null });
    expect(row('S02', 'A-2')).toMatchObject({ condition: 'CHA', score: 2, timeout: true, elapsed_ms: 250_000, t_ms: 240_000 });
    expect(r.answers).toHaveLength(36);
    expect(analysis.studyMarkdown(r)).toContain('| S01 |');
  });

  it('exclusions (05 section 6.6): rule 1, rule 3, rule 6, and a participant left with one valid block', () => {
    const s04 = studyOf({ participants: [{ participant: 'S04', rule: 1, reason: 'had read the repository' }] });
    expect([s04.primary.n, s04.rq1, s04.participants.map((p) => p.participant)]).toEqual([5, 'incomplete', ['S01', 'S02', 'S03', 'S05', 'S06']]);
    expect(s04.answers.filter((a) => a.participant === 'S04').every((a) => a.excluded === 1)).toBe(true);
    const ln = studyOf({ blocks: [{ participant: 'S06', condition: 'LN', rule: 3, reason: '429 errors for 6 minutes' }] });
    expect([ln.primary.n, ln.secondary.ln_vs_ig.n, ln.secondary.cha_vs_ln.n]).toEqual([6, 5, 5]);
    const q = studyOf({ questions: [{ question_id: 'A-2', rule: 6, reason: 'gold answer wrong' }] });
    expect(q.answers.filter((a) => a.question_id === 'A-2').map((a) => a.excluded)).toEqual([6, 6, 6, 6, 6, 6]);
    // A-2 is IG for S01 and S04: 10 IG answers, 4 IG ownership answers; S02's and S03's confident-wrong answers stay.
    expect([q.cumulative.at(-1)!.IG.of, q.by_type.ownership!.IG!.max, q.confident_wrong.IG]).toEqual([10, 8, { count: 2, of: 10, rate: 0.2 }]);
    const one = studyOf({ blocks: [{ participant: 'S05', condition: 'CHA', rule: 2, reason: 'used web search' },
      { participant: 'S05', condition: 'LN', rule: 3, reason: 'outage' }] });
    expect([one.primary.n, one.secondary.ln_vs_ig.n, one.accuracy.n]).toEqual([5, 5, 5]);
    expect(one.participants.find((p) => p.participant === 'S05')).toMatchObject({ conditions: { IG: { n: 2 } } });
    expect(Object.keys(one.participants.find((p) => p.participant === 'S05')!.conditions)).toEqual(['IG']);
    expect(code(thrown(() => studyOf({ blocks: [{ participant: 'S05', condition: 'CHA', rule: 1, reason: 'x' }] })))).toBe('bad_exclusions');
  });

  it.each([
    ['a participant in no key row (S4 for S04)', { participants: [{ participant: 'S4', rule: 1, reason: 'had read the repository' }] }, 'S4'],
    ['a block in no key row', { blocks: [{ participant: 'S07', condition: 'LN', rule: 3, reason: 'outage' }] }, 'S07 LN'],
    ['a question in no key row', { questions: [{ question_id: 'A-9', rule: 6, reason: 'gold answer wrong' }] }, 'A-9'],
    ['an unknown kind (participant for participants)', { participant: [{ participant: 'S04', rule: 1, reason: 'x' }] }, 'participant'],
  ])('A2-3: an exclusion that changes nothing is refused (a typo never silently keeps the data): %s', (_, exclusions, named) => {
    const e = thrown(() => studyOf(exclusions as analysis.Exclusions));
    expect(code(e)).toBe('bad_exclusions');
    expect((e as Error).message).toContain(named);
  });

  it.each([
    ['a PILOT row in the key', (_: string[][], key: string[][]) => { key[1]![2] = 'PILOT'; }, 'key'],
    // Another position holds another set, so (participant, position, question_id) matches no answer record.
    ['a key row with no block record', (_: string[][], key: string[][]) => { key[1]![4] = String((Number(key[1]![4]) % 3) + 1); }, 'key'],
    ['accuracy 3', (sheet: string[][]) => { sheet[1]![SHEET_COLUMNS.indexOf('accuracy')] = '3'; }, 'sheet'],
    ['a set hash differing from the protocol', (_: string[][], key: string[][]) => { key[1]![8] = 'f'.repeat(64); }, 'key'],
    ['a row graded twice', (sheet: string[][]) => { sheet.push([...sheet[1]!]); }, 'sheet'],
  ])('analyse refuses %s with bad_grade_file naming the file and row', (_, change, which) => {
    const sheet = join(dir, 'refused-sheet.csv');
    const key = join(dir, 'refused-key.csv');
    rmSync(sheet, { force: true });
    const keyRows = parseCsv(readFileSync(keyFile, 'utf8'));
    grade(sheetFile, keyFile, sheet, (s) => change(s, keyRows));
    writeFileSync(key, csv(keyRows));
    const e = thrown(() => studyOf(undefined, sheet, key));
    expect(code(e)).toBe('bad_grade_file');
    expect((e as Error).message).toMatch(new RegExp(`^refused-${which}\\.csv row r\\d{3}`));
  });

  it('the analyse command prints the tables and writes JSON with no answer, evidence or chat text (anonymised, 05:1026)', async () => {
    const outFile = join(dir, 'results.json');
    const out = sink();
    expect(await analysis.main(['analyse', '--sheet', graded, '--key', keyFile, '--protocol', protocolFile, '--data', data, '--out', outFile],
      out.stream), out.text).toBe(0);
    expect(out.text).toContain('Table 3');
    const json = readFileSync(outFile, 'utf8');
    expect(json).not.toMatch(/Dummy answer|Secret\d|CHAT-TEXT|synthetic thing|In [ABC]Thing|Dev One/);
    expect(JSON.parse(json)).toMatchObject({ protocol_sha256: sha(readFileSync(protocolFile)), sheet_sha256: sha(readFileSync(graded)),
      key_sha256: sha(readFileSync(keyFile)), cap_s: 240, bootstrap: { seed: 7654321, resamples: 1000 }, primary: { n: 6 } });
    expect(await analysis.main(['analyse', '--sheet', graded, '--key', keyFile, '--protocol', protocolFile, '--data', data, '--out', outFile],
      sink().stream)).toBe(2);
  });

  it('sample: a stratified share per condition and type with the grades blanked, reproducible from the seed (05:878)', async () => {
    const out = (n: string) => join(dir, n);
    const s = sink();
    expect(await analysis.main(['sample', '--sheet', graded, '--key', keyFile, '--seed', '2468013', '--out', out('g2a.csv')], s.stream), s.text).toBe(0);
    expect(await analysis.main(['sample', '--sheet', graded, '--key', keyFile, '--seed', '2468013', '--out', out('g2b.csv')], sink().stream)).toBe(0);
    const rows = parseCsv(readFileSync(out('g2a.csv'), 'utf8'));
    expect(readFileSync(out('g2a.csv'), 'utf8')).toBe(readFileSync(out('g2b.csv'), 'utf8'));
    expect(rows[0]).toEqual([...SHEET_COLUMNS]);
    expect(rows).toHaveLength(1 + 12); // 6 strata (3 conditions x 2 types) of 6 rows: ceil(1.2) = 2 each
    expect(rows.slice(1).map((r) => r[0])).toEqual(rows.slice(1).map((r) => r[0]).sort());
    expect(rows.slice(1).every((r) => r[SHEET_COLUMNS.indexOf('accuracy')] === '')).toBe(true);
    expect(s.text).toContain('12 rows');
    expect(await analysis.main(['sample', '--sheet', graded, '--key', keyFile, '--out', out('g2c.csv')], sink().stream)).toBe(2); // the seed is required
  });

  it('kappa: joins on row, skips blanks (counted), accuracy and support columns, a JSON line, T19 verdict (05:879)', async () => {
    const write = (name: string, rows: string[][]) => { const f = join(dir, name); writeFileSync(f, csv(rows)); return f; };
    const a = write('ka.csv', [['row', 'accuracy', 'support'], ['r001', '2', 'yes'], ['r002', '1', 'no'], ['r003', '0', ''], ['r004', '', '']]);
    const b = write('kb.csv', [['row', 'accuracy', 'support'], ['r001', '2', 'yes'], ['r002', '0', 'YES'], ['r004', '1', 'no'], ['r003', '0.0', '']]);
    const out = sink();
    expect(await analysis.main(['kappa', '--a', a, '--b', b, '--json'], out.stream)).toBe(0);
    const k = JSON.parse(out.text) as Record<string, number | string>;
    expect(k).toMatchObject({ column: 'accuracy', n: 3, skipped: 1, agree: 2, verdict: 'regrade' });
    expect([k.p_o, k.p_e, k.kappa]).toEqual([expect.closeTo(2 / 3, 9), expect.closeTo(1 / 3, 9), expect.closeTo(0.5, 9)]);
    const support = sink();
    expect(await analysis.main(['kappa', '--a', a, '--b', b, '--column', 'support'], support.stream)).toBe(0);
    expect(support.text).toContain('n 2 (2 skipped: blank in either sheet)');
    const missing = write('kc.csv', [['row', 'accuracy'], ['r009', '2']]);
    const bad = sink();
    expect(await analysis.main(['kappa', '--a', a, '--b', missing], bad.stream)).toBe(2);
    expect(bad.text).toContain('bad_grade_file');
  });

  it('asks: CHA asks per question by start time (qa_log.created_at), outside counted, eval rows ignored; only for a CHA block (05:823)', async () => {
    const askData = join(dir, 'ask-data');
    mkdirSync(join(askData, 'S03'), { recursive: true });
    // S03's block 1 is CHA with set B: B-1 shown 1000-5000 ms, B-2 shown 6000-9000 ms.
    writeFileSync(blockPath(askData, 'S03', 1), jsonl([{ type: 'block_start' },
      { type: 'display', question_id: 'B-1', at_ms: 1000 }, { type: 'answer', question_id: 'B-1', at_ms: 5000 },
      { type: 'display', question_id: 'B-2', at_ms: 6000 }, { type: 'answer', question_id: 'B-2', at_ms: 9000 }, { type: 'block_end' }]));
    const dbFile = join(dir, 'session-copy.sqlite');
    const db = open(dbFile, { create: true });
    const snap = upsertSnapshot(db, { repo_root: dir, sha: 'a'.repeat(40), commit_time_ms: 0, visibility: 'public', embed_model: 'embed-x',
      embed_dim: 768, embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '' });
    const ask = (created_at: number, total: number, o: Partial<QaLogRow> = {}) => insertQaLog(db, {
      repo_id: snap.id, created_at, mode: 'cha', eval_run: null, repetition: 1, question: `q at ${created_at}`, retrieved: [], sent_chunk_ids: [],
      dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation: [], output: null, refused: 0, refusal_reason: null,
      error: null, provider: 'gemini', gen_model: 'gen-x', embed_model: 'embed-x', tokens_in: null, tokens_out: null, latency_ms: { total }, ...o });
    ask(1500, 100);
    ask(4900, 3000); // started in B-1's window, answered after its submit: still B-1's
    ask(6100, 3000); // started just after B-2's display: B-2's (start time minus latency would put it in B-1's window)
    ask(5500, 100); // between the questions
    ask(2000, 100, { eval_run: 'fixture.cha.r1.20270101T000000Z.aaaaaa' });
    db.close();
    const out = sink();
    const args = (position: number) => ['asks', '--db', dbFile, '--participant', 'S03', '--position', String(position), '--protocol', protocolFile, '--data', askData];
    expect(await analysis.main(args(1), out.stream), out.text).toBe(0);
    expect(JSON.parse(readFileSync(blockPath(askData, 'S03', 1, '.asks.json'), 'utf8'))).toEqual({ counts: { 'B-1': 2, 'B-2': 1 }, outside: 1 });
    const ig = sink();
    expect(await analysis.main(args(2), ig.stream)).toBe(2);
    expect(ig.text).toContain('wrong_condition');
  });

  it('every command has --help and an unknown command prints the usage with exit 2', async () => {
    const help = sink();
    expect(await analysis.main(['--help'], help.stream)).toBe(0);
    expect(help.text).toMatch(/^usage: node dist\/study_analysis\.js assign/);
    expect(await analysis.main(['nope'], sink().stream)).toBe(2);
  });
});
