// CHA-82 in the content workspace, record mode (06 TC-121 (a, b), TC-122, TC-129, TC-109 (c); 04 sections 3.8, 3.13.3,
// 3.13.7): the block (also switched on during a prompt, while the notice is open or a command runs), the egress notice, the key from
// SecretStorage only, and Cancel or a hidden view during a slow response.
// The host's fetch is the fake Gemini (design F3, F5: synthetic vectors, scripted answers), so nothing leaves the machine;
// cassettes go to a temporary folder. One ordered describe: the Index of the first tests is the database the Asks read. Each
// Ask asks its own question, whose scripted claim names it, so no check reads an answer an earlier test left in the view.
// #7 runs last: it deletes the SecretStorage key, and VS Code 1.151.1 read a key deleted and stored again at once as missing
// for a moment (an Ask 85 ms later got no_api_key in 2 of 3 runs), so no test after it needs the key.
// Pack files (TC-129's last place) are searched by history/packs.test.ts R3 (CHA-89).
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as vscode from 'vscode';
import type { RepoRow } from '../../../src/core/store';
import { API_KEY } from '../../../src/extension/state';
import { claimOn, quotable } from '../../fake-gemini';
import {
  fakeGemini, fetchAttempts, filesUnder, freshSuite, GEMINI_HOST, logCount, logText, messages, setEnv, sql, stub, withEnv, withUi,
  workspaceDb, type FakeGeminiHandle,
} from '../helpers';

const KEY = `cha-test-key-${randomUUID()}`; // set through CHA: Set Gemini API Key
const HOST_KEY = `cha-test-key-${randomUUID()}`; // GEMINI_API_KEY in the host's environment, which CHA never reads (#7)
const SEND = 'Send to Gemini';
const BLOCKED = 'Cloud providers are blocked for this workspace. No local provider is available in this build (SEC-02 not built).';
const BLOCKED_RUN = 'Cloud providers are now blocked for this workspace (cha.blockCloudProviders): CHA stopped its running Index, Ask or pack '
  + 'generation and sends nothing more. A request already sent cannot be recalled.';
const DECLINED = 'Data-egress notice not accepted.';
const NO_KEY = 'No Gemini API key: run "CHA: Set Gemini API Key", or set GEMINI_API_KEY for the CLI.';
const question = (n: number) => `Where is an owner found by id? case-${n}`;
/** One verified claim quoting the first excerpt shown, named after the question's case. */
const generate = (prompt: string) => JSON.stringify({
  not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, `Claim ${/case-(\d+)/.exec(prompt)?.[1] ?? 'none'}.`)],
});
const SLOW = (url: string) => url.includes(':generateContent');

describe('Cloud-provider controls in record mode (CHA-82; SEC-16, SEC-17, SEC-18)', () => {
  const api = freshSuite();
  let root = '';
  let dbFile = '';
  let cassettes = '';
  let fake: FakeGeminiHandle | undefined;
  let undoEnv = () => {};

  before(async () => {
    ({ root, dbFile } = await workspaceDb(api()));
    cassettes = mkdtempSync(join(tmpdir(), 'cha-cloud-'));
    const restore = stub('showInputBox', () => Promise.resolve(KEY)); // TC-129: set through the command
    await messages(() => vscode.commands.executeCommand('cha.apiKey.set')).finally(restore);
    undoEnv = setEnv({ CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: cassettes });
    fake = fakeGemini({ generate });
  });
  after(async () => {
    fake?.restore();
    undoEnv();
    await api().secrets.delete(API_KEY);
    rmSync(cassettes, { recursive: true, force: true });
  });

  const calls = () => fake!.calls;
  const index = () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index');
  const update = (key: string, value: unknown) => vscode.workspace.getConfiguration('cha').update(key, value, vscode.ConfigurationTarget.Global);
  const sqliteFiles = () => (existsSync(api().globalStorageUri.fsPath) ? readdirSync(api().globalStorageUri.fsPath) : []).filter((f) => f.endsWith('.sqlite'));
  const noticeAt = () => sql(dbFile, (db) => (db.prepare('SELECT max(cloud_notice_at) AS t FROM repos').get() as { t: number | null }).t);
  const qaRows = () => sql(dbFile, (db) => (db.prepare('SELECT count(*) AS n FROM qa_log').get() as { n: number }).n);
  /** The Ask view shown and loaded, so its snapshot reads the live document. */
  async function view(): Promise<void> {
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
  }
  /** Asks question(n) through the webview's own path; a modal answers `modal`. Returns what was shown and the view's text. */
  async function ask(n: number, modal?: string) {
    await view();
    const { shown } = await withUi(undefined, () => api().askView.receive({ type: 'ask', requestId: `c${n}-${randomUUID()}`, question: question(n) }), modal);
    return { shown, text: (await api().askView.snapshot()).text };
  }

  it('#1 TC-121 (a): with cloud providers blocked, Index is refused naming the block, before the notice, any file or request', async () => {
    await update('blockCloudProviders', true);
    try {
      const n = calls().length;
      const { result, shown } = await withUi('public', index, SEND);
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.error, shown.modals], [[BLOCKED], [], []]);
      assert.equal(calls().length, n);
      assert.deepEqual(sqliteFiles(), []);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#2 TC-121 (b): a declined notice indexes nothing: no request, no file', async () => {
    const before = logText(api());
    const n = calls().length;
    const { result, shown } = await withUi('public', index); // the modal is dismissed
    assert.equal(result, undefined);
    assert.deepEqual(shown.modals.map((m) => m.modal), [true]);
    assert.deepEqual([shown.warning, shown.error], [[DECLINED], []]);
    assert.equal(calls().length, n);
    assert.deepEqual(sqliteFiles(), []);
    await logCount(api(), 'event=notice action=decline', before, 1);
  });

  /**
   * Runs fn inside withUi with the egress modal answered Send to Gemini (or, with `dismiss`, dismissed) only after the block is
   * switched on, as a user may do while it is open (SEC-16a). Other warnings go to withUi's stub, so its `shown` records them.
   */
  async function blockInModal<T>(fn: () => Thenable<T>, dismiss = false): Promise<T> {
    const outer = vscode.window.showWarningMessage as (...a: unknown[]) => Thenable<unknown>;
    const restore = stub('showWarningMessage', async (message: string, ...rest: unknown[]) => {
      const [options] = rest;
      if (typeof options !== 'object' || options === null || !('modal' in options)) return outer(message, ...rest);
      await update('blockCloudProviders', true);
      return dismiss ? undefined : SEND;
    });
    try {
      return await fn();
    } finally {
      restore();
    }
  }

  it('#2b TC-121 (a), SEC-16a: the block switched on while the notice is open refuses Index after it: no request, no file', async () => {
    try {
      const n = calls().length;
      const { result, shown } = await withUi('public', () => blockInModal(index));
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.error], [[BLOCKED], []]);
      assert.equal(calls().length, n);
      assert.deepEqual(sqliteFiles(), []);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#2c TC-121 (a), SEC-16a: the block switched on during the visibility pick refuses Index before the notice: no modal, no request, no file', async () => {
    try {
      const n = calls().length;
      const { result, shown } = await withUi('public', async () => {
        const outer = vscode.window.showQuickPick as (...a: unknown[]) => Thenable<unknown>; // withUi's stub: answers public
        const restore = stub('showQuickPick', (async (...a: unknown[]) => {
          await update('blockCloudProviders', true);
          return outer(...a);
        }) as never);
        try {
          return await index();
        } finally {
          restore();
        }
      }, SEND);
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.error, shown.modals], [[BLOCKED], [], []]);
      assert.equal(calls().length, n);
      assert.deepEqual(sqliteFiles(), []);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#2d TC-121 (a), SEC-16a: the block switched on while the notice is open, the notice then dismissed, refuses Index naming the block', async () => {
    try {
      const n = calls().length;
      const { result, shown } = await withUi('public', () => blockInModal(index, true));
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.error], [[BLOCKED], []]); // the block, read again right after the modal, comes first
      assert.equal(calls().length, n);
      assert.deepEqual(sqliteFiles(), []);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#3 TC-121 (b), SEC-16c: the notice names the provider, what is sent and the terms; accepted, Index embeds and remembers it', async () => {
    const before = logText(api());
    const n = calls().length;
    const { result, shown } = await withUi('public', index, SEND);
    assert.deepEqual([shown.warning, shown.error], [[], []]);
    assert.equal(result?.status, 'ready', JSON.stringify(result));
    assert.equal(shown.modals.length, 1);
    const { message, detail, modal } = shown.modals[0]!;
    assert.equal(modal, true);
    assert.equal(message, `CHA: send code from ${basename(root)} to the Gemini API?`);
    for (const part of ['Redacted chunk text and questions are sent to the Gemini API (declared tier unpaid).', 'https://aistudio.google.com/docs/terms']) {
      assert.ok(detail?.includes(part), part);
    }
    const sent = calls().slice(n);
    assert.ok(sent.length > 0);
    assert.deepEqual(sent.filter((c) => !c.url.includes(':batchEmbedContents')).map((c) => c.url), []);
    assert.notEqual(noticeAt(), null);
    await logCount(api(), 'event=notice action=accept', before, 1);
  });

  it('#4 TC-121 (b): later commands show no notice: a second Index and an Ask', async () => {
    const n = calls().length;
    const again = await withUi(undefined, index, SEND);
    assert.deepEqual([again.result?.status, again.shown.picks, again.shown.modals], ['ready', [], []]);
    const { shown, text } = await ask(4, SEND);
    assert.deepEqual([shown.modals, shown.warning, shown.error], [[], [], []]);
    assert.ok(text.includes('Claim 4.'), text);
    assert.ok(calls().slice(n).some((c) => c.url.includes(':generateContent')));
  });

  it('#4b TC-121 (a), SEC-16a: the block switched on mid-index aborts it: no further embedding request, a warning, failed (cancelled)', async () => {
    const embeds = (h: FakeGeminiHandle) => h.calls.filter((c) => c.url.includes(':batchEmbedContents')).length;
    await update('embeddingDimension', 32); // a new snapshot, so this Index embeds again; DD-15 keeps the Asks on the first
    const slow = fakeGemini({ generate, hold: (url) => url.includes(':batchEmbedContents') });
    try {
      const indexing = withUi(undefined, index);
      await slow.reached();
      assert.equal(embeds(slow), 1);
      await update('blockCloudProviders', true);
      const { result, shown } = await indexing;
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.error], [[BLOCKED_RUN], []]); // the run's own cancelled shows nothing
      assert.equal(embeds(slow), 1); // the held request only: no batch after the block
    } finally {
      slow.restore();
      await update('blockCloudProviders', undefined);
      await update('embeddingDimension', undefined);
    }
    const row = sql(dbFile, (db) => ({ ...db.prepare('SELECT status, error FROM repos WHERE embed_dim = 32').get() }));
    assert.deepEqual(row, { status: 'failed', error: 'cancelled' });
  });

  it('#5 TC-121 (a): with cloud providers blocked, Ask shows the block and writes no row; no request', async () => {
    await update('blockCloudProviders', true);
    try {
      const [rows, n] = [qaRows(), calls().length];
      const { shown, text } = await ask(5, SEND);
      assert.ok(text.includes(`Error: ${BLOCKED}`), text);
      assert.deepEqual(shown.modals, []);
      assert.deepEqual([qaRows(), calls().length], [rows, n]);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#5b TC-121 (a), SEC-16a: the block switched on while an Ask\'s notice is open refuses it: no row, no request, no acceptance', async () => {
    sql(dbFile, (db) => db.prepare('UPDATE repos SET cloud_notice_at = NULL').run(), true);
    await view();
    try {
      const [rows, n] = [qaRows(), calls().length];
      await withUi(undefined, () => blockInModal(() => api().askView.receive({ type: 'ask', requestId: `c5b-${randomUUID()}`, question: question(13) })));
      const { text } = await api().askView.snapshot();
      // The settings listener stops the Ask while the modal is open (BLOCKED_RUN), or the gate after it refuses (BLOCKED).
      assert.match(text, /Error: Cloud providers are (now )?blocked for this workspace/);
      assert.deepEqual([qaRows(), calls().length, noticeAt()], [rows, n, null]);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('#6 SEC-16c: an Ask on a repository with no acceptance asks; declined, no row and no request; accepted, an answer and it is kept', async () => {
    sql(dbFile, (db) => db.prepare('UPDATE repos SET cloud_notice_at = NULL').run(), true);
    const [rows, n] = [qaRows(), calls().length];
    const declined = await ask(6);
    assert.equal(declined.shown.modals.length, 1);
    assert.ok(declined.text.includes(`Error: ${DECLINED}`), declined.text);
    assert.deepEqual([qaRows(), calls().length, noticeAt()], [rows, n, null]);
    const accepted = await ask(6, SEND);
    assert.equal(accepted.shown.modals.length, 1);
    assert.ok(accepted.text.includes('Claim 6.'), accepted.text);
    assert.notEqual(noticeAt(), null);
  });

  /**
   * Starts question(n) with its generation held by `slow`. Once it waits there, returns the running Ask (wrapped: an async
   * function would adopt it); otherwise fails saying what the view shows.
   */
  async function heldAsk(slow: FakeGeminiHandle, requestId: string, n: number) {
    const asking = withUi(undefined, () => api().askView.receive({ type: 'ask', requestId, question: question(n) }), SEND);
    try {
      await slow.reached();
    } catch (e) {
      await asking;
      throw new Error(`${(e as Error).message}; the view shows: ${(await api().askView.snapshot()).text}`);
    }
    return { asking };
  }

  it('#8 TC-109 (c): Cancel during a slow response shows no answer, logs the cancellation and stores the row as cancelled', async () => {
    await view();
    const before = logText(api());
    const slow = fakeGemini({ generate, hold: SLOW });
    try {
      const { asking } = await heldAsk(slow, 'c8', 8);
      await api().askView.receive({ type: 'cancel', requestId: 'c8' });
      await asking;
    } finally {
      slow.restore();
    }
    assert.doesNotMatch((await api().askView.snapshot()).text, /Claim 8\./);
    await logCount(api(), 'event=ask_cancel', before, 1);
    const row = sql(dbFile, (db) => ({ ...db.prepare('SELECT error, output FROM qa_log WHERE question = ? ORDER BY id DESC LIMIT 1').get(question(8)) }));
    assert.deepEqual(row, { error: 'cancelled', output: null });
  });

  it('#9 04 section 3.13.3: an answer that arrives while the view is hidden shows when the view is shown again', async () => {
    await view();
    const slow = fakeGemini({ generate, hold: SLOW });
    try {
      const { asking } = await heldAsk(slow, 'c9', 9);
      await vscode.commands.executeCommand('workbench.action.closeSidebar');
      slow.release();
      await asking;
    } finally {
      slow.restore();
    }
    await view();
    const { text } = await api().askView.snapshot();
    assert.ok(text.includes('Claim 9.') && text.includes('Answer at commit'), text);
  });

  it('#9b CHA-84 Q9: Purge while an Ask holds its database open is refused (conflict), before any modal; the Ask then answers', async () => {
    await view();
    const slow = fakeGemini({ generate, hold: SLOW });
    try {
      const { asking } = await heldAsk(slow, 'c11', 11);
      const { result, shown } = await withUi(undefined, () => vscode.commands.executeCommand<string[] | undefined>('cha.purge'), 'Purge');
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.modals, shown.error], [['An Ask is running in this window: let it end, then purge.'], [], []]);
      slow.release();
      await asking;
    } finally {
      slow.restore();
    }
    assert.ok(existsSync(dbFile));
    const { text } = await api().askView.snapshot();
    assert.ok(text.includes('Claim 11.'), text);
  });

  it('#9c TC-121 (a), SEC-16a: the block switched on during a slow response stops the Ask: a warning, the reason in the view, no answer', async () => {
    await view();
    const slow = fakeGemini({ generate, hold: SLOW });
    try {
      const { asking } = await heldAsk(slow, 'c12', 12);
      await update('blockCloudProviders', true);
      const { shown } = await asking;
      assert.deepEqual([shown.warning, shown.error], [[BLOCKED_RUN], []]);
      assert.equal(slow.calls.filter((c) => SLOW(c.url)).length, 1); // the held generation only
    } finally {
      slow.restore();
      await update('blockCloudProviders', undefined);
    }
    const { text } = await api().askView.snapshot();
    assert.ok(text.includes(`Error: ${BLOCKED_RUN}`), text);
    assert.doesNotMatch(text, /Claim 12\./);
    const row = sql(dbFile, (db) => ({ ...db.prepare('SELECT error, output FROM qa_log WHERE question = ? ORDER BY id DESC LIMIT 1').get(question(12)) }));
    assert.deepEqual(row, { error: 'cancelled', output: null });
  });

  it('#10 TC-129, TC-122 (record part): requests go to the Gemini host only, with the SecretStorage key in the header only; no key is stored', async () => {
    const before = logText(api());
    const n = calls().length;
    const { text } = await withEnv({ GEMINI_API_KEY: HOST_KEY }, () => ask(10, SEND)); // both keys exist: SecretStorage's is used
    assert.ok(text.includes('Claim 10.'), text);
    await logCount(api(), 'event=ask qa_id=', before, 1); // the log file holds this Ask: the flush barrier for the search below
    assert.ok(calls().length > n);
    assert.deepEqual(calls().filter((c) => !c.url.startsWith(GEMINI_HOST)).map((c) => c.url), []); // SEC-18
    assert.deepEqual(fetchAttempts(), []);
    assert.deepEqual(calls().filter((c) => c.key !== KEY).map((c) => c.url), []); // SEC-17: never GEMINI_API_KEY
    const keys = [KEY, HOST_KEY];
    assert.deepEqual(calls().filter((c) => keys.some((k) => c.url.includes(k) || c.body.includes(k))).map((c) => c.url), []);
    // 06 section 3.4: settings, CHA's storage, the cassettes (gunzipped), the log, qa_log, the webview. SecretStorage's own store is not searched.
    const user = dirname(dirname(api().globalStorageUri.fsPath));
    const settings = filesUnder(user, (name) => name === 'settings.json');
    assert.ok(settings.length > 0, user);
    assert.equal(existsSync(join(root, '.vscode', 'settings.json')), false); // nothing written into the workspace (C21)
    const tapes = filesUnder(cassettes).map(([f, t]): [string, string] => [f, f.endsWith('.gz') ? gunzipSync(readFileSync(f)).toString('latin1') : t]);
    assert.ok(tapes.some(([, t]) => t.includes(question(10))), 'positive control: the cassettes hold the request text');
    const qa = sql(dbFile, (db) => JSON.stringify(db.prepare('SELECT * FROM qa_log').all()));
    const places: [string, string][] = [...settings, ...filesUnder(api().globalStorageUri.fsPath), ...tapes, ...filesUnder(api().logUri.fsPath),
      ['qa_log', qa], ['webview html', api().askView.webview()!.html], ['Ask view text', text]];
    for (const [where, t] of places) for (const k of keys) assert.ok(!t.includes(k), `a key is in ${where}`);
  });

  it('#7 04 section 3.8, SEC-17: GEMINI_API_KEY in the host and no SecretStorage key: Index and Ask refuse no_api_key; no request', async () => {
    await api().secrets.delete(API_KEY); // not stored again: see the header
    await withEnv({ GEMINI_API_KEY: HOST_KEY }, async () => {
      const [rows, n] = [qaRows(), calls().length];
      const { shown } = await withUi(undefined, index, SEND);
      assert.deepEqual([shown.warning, shown.error], [[NO_KEY], []]);
      const asked = await ask(7, SEND);
      assert.ok(asked.text.includes(`Error: ${NO_KEY}`), asked.text);
      assert.deepEqual([qaRows(), calls().length], [rows, n]);
    });
    assert.deepEqual(fetchAttempts(), []);
  });
});
