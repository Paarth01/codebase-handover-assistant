// CHA-80, the Gemini API key and the author-hash salt in SecretStorage (FR-48, SEC-13, SEC-17; the X parts of TC-119 and
// TC-89 that W3 can run). A fake key with a random suffix, so the leak search matches nothing else (06 section 3.4). The
// record-mode parts (TC-129, the host's GEMINI_API_KEY ignored with a fetch count) are in content/cloud.test.ts (CHA-82).
import * as assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as vscode from 'vscode';
import { API_KEY, SALT_KEY } from '../../../src/extension/state';
import { expected, filesUnder, freshSuite, indexHistory, logCount, logText, messages, sql, stub, workspaceDb } from '../helpers';

describe('Gemini API key and author salt in SecretStorage (CHA-80; FR-48, SEC-13, SEC-17)', () => {
  const api = freshSuite();
  const key = `cha-test-key-${randomUUID()}`;
  let root = '';
  let dbFile = '';

  before(async () => {
    ({ root, dbFile } = await workspaceDb(api()));
    await api().secrets.delete(API_KEY);
    // SecretStorage outlives freshSuite's storage folder: an earlier suite's index made a salt, so this suite's is not first.
    await api().secrets.delete(SALT_KEY);
    assert.equal(await api().secrets.get(SALT_KEY), undefined);
  });
  after(() => api().secrets.delete(API_KEY));

  /** Runs CHA: Set Gemini API Key with the input box answering `input`; returns the box's options and the messages. */
  async function setKey(input: string | undefined) {
    const options: vscode.InputBoxOptions[] = [];
    const restore = stub('showInputBox', ((o: vscode.InputBoxOptions) => {
      options.push(o);
      return Promise.resolve(input);
    }) as never);
    const shown = await messages(() => vscode.commands.executeCommand('cha.apiKey.set')).finally(restore);
    return { options, ...shown };
  }

  it('TC-119: empty, blank or dismissed input stores nothing', async () => {
    for (const input of ['', '   ', undefined]) assert.deepEqual((await setKey(input)).info, ['No key entered; nothing was stored.']);
    assert.equal(await api().secrets.get(API_KEY), undefined);
  });

  it('TC-119: Set takes a masked input and stores the key in SecretStorage; empty input later leaves it unchanged', async () => {
    const before = logText(api());
    const { options, info } = await setKey(`  ${key} `);
    assert.equal(options.length, 1);
    assert.deepEqual([options[0]!.password, options[0]!.ignoreFocusOut, options[0]!.value], [true, true, undefined]);
    assert.deepEqual(info, ['Gemini API key stored in SecretStorage.']);
    assert.equal(await api().secrets.get(API_KEY), key);
    for (const input of ['', undefined]) await setKey(input);
    assert.equal(await api().secrets.get(API_KEY), key);
    await logCount(api(), 'event=api_key action=set', before, 1); // empty input logs nothing
  });

  it('TC-89 (X part): the first index creates the salt in SecretStorage; e-mails are HMAC-SHA-256 keyed with it, no "@" stored', async () => {
    const before = logText(api());
    await indexHistory();
    // Also the flush barrier for the next test's leak search: the channel writes its file with a delay.
    await logCount(api(), 'event=index snapshot=', before, 1);
    const salt = await api().secrets.get(SALT_KEY);
    assert.match(salt ?? '', /^[0-9a-f]{64}$/);
    const authors = sql(dbFile, (db) => db.prepare('SELECT * FROM authors').all() as Record<string, unknown>[]);
    assert.equal(authors.length, 6);
    const avery = createHmac('sha256', salt!).update('avery@fixture.invalid').digest('hex');
    assert.deepEqual(authors.filter((a) => a.email_hash === avery).map((a) => a.display_name), ['Avery Lane']);
    assert.deepEqual(authors.filter((a) => Object.values(a).some((v) => String(v).includes('@'))), []);
  });

  it('TC-119 and TC-89: neither the key nor the salt is in a settings file, the database, the log or the Ask view', async () => {
    const salt = (await api().secrets.get(SALT_KEY))!;
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
    const view = api().askView.webview()!;
    const shown = await api().askView.snapshot();
    assert.match(shown.text, new RegExp(`Indexed at commit ${expected<{ heads: { history: string } }>().heads.history}\\. Model provider: cloud\\.`)); // S13
    // SecretStorage's own encrypted store is not searched; every settings.json of the user folder is.
    const user = dirname(dirname(api().globalStorageUri.fsPath));
    const settings = filesUnder(user, (name) => name === 'settings.json');
    assert.ok(settings.length > 0, user);
    assert.equal(existsSync(join(root, '.vscode', 'settings.json')), false); // nothing written into the workspace (C21)
    const storage = filesUnder(api().globalStorageUri.fsPath);
    assert.ok(storage.some(([f]) => f === dbFile));
    const logs = filesUnder(api().logUri.fsPath); // this suite's index line is in the file (the previous test waited for it)
    assert.ok(logs.length > 0);
    const places: [string, string][] = [...settings, ...storage, ...logs, ['webview html', view.html], ['Ask view text', shown.text]];
    for (const [where, text] of places) {
      assert.ok(!text.includes(key), `the key is in ${where}`);
      assert.ok(!text.includes(salt), `the salt is in ${where}`);
    }
  });

  it('Clear removes the key and keeps the salt (E11: the salt belongs to the installation)', async () => {
    const salt = await api().secrets.get(SALT_KEY);
    const before = logText(api());
    const { info } = await messages(() => vscode.commands.executeCommand('cha.apiKey.clear'));
    assert.deepEqual(info, ['Gemini API key cleared.']);
    assert.equal(await api().secrets.get(API_KEY), undefined);
    assert.equal(await api().secrets.get(SALT_KEY), salt);
    await logCount(api(), 'event=api_key action=clear', before, 1);
  });
});
