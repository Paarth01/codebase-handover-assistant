// CHA-82 settings (FR-49, SEC-06; the extension halves of TC-123 and TC-10) and CHA: Switch Provider (UC-09; 04 section
// 3.13.6; DD-16; TC-121 (a)) in the history workspace, replaying, so no model call. Settings change at the Global target only
// (C21); each test puts back what it changed.
import * as assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import * as vscode from 'vscode';
import { parseConfig } from '../../../src/core/config';
import type { RepoRow } from '../../../src/core/store';
import { readSettings } from '../../../src/extension/host';
import { chaProcesses, fetchAttempts, freshSuite, messages, stub, withUi, type Shown } from '../helpers';

const MODEL_KEYS = ['provider', 'generationModel', 'embeddingModel', 'embeddingDimension'];

describe('Settings validation and Switch Provider (CHA-82; FR-49, SEC-06, SEC-16a, UC-09, DD-16)', () => {
  const api = freshSuite();
  const cha = () => vscode.workspace.getConfiguration('cha');
  const update = (key: string, value: unknown) => cha().update(key, value, vscode.ConfigurationTarget.Global);
  const globals = (keys = MODEL_KEYS) => keys.map((k) => cha().inspect(k)?.globalValue);
  const index = () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index');
  const sqliteFiles = () => (existsSync(api().globalStorageUri.fsPath) ? readdirSync(api().globalStorageUri.fsPath) : []).filter((f) => f.endsWith('.sqlite'));
  const status = async () => {
    await api().refreshStatus(); // queued after the change's own refresh
    return api().status.text;
  };

  /** CHA: Switch Provider with the quick pick answering `pick` and the input boxes answering `inputs` in turn. */
  async function switchProvider(pick: string | undefined, inputs: (string | undefined)[] = []) {
    const picks: { labels: string[]; placeHolder: string | undefined }[] = [];
    const boxes: vscode.InputBoxOptions[] = [];
    const restore = [
      stub('showQuickPick', ((items: vscode.QuickPickItem[], o?: vscode.QuickPickOptions) => {
        picks.push({ labels: items.map((i) => i.label), placeHolder: o?.placeHolder });
        return Promise.resolve(items.find((i) => i.label === pick));
      }) as never),
      stub('showInputBox', ((o: vscode.InputBoxOptions) => {
        boxes.push(o);
        return Promise.resolve(inputs[boxes.length - 1]);
      }) as never),
    ];
    try {
      return { ...(await messages(() => vscode.commands.executeCommand('cha.provider.switch'))), picks, boxes };
    } finally {
      for (const r of restore) r();
    }
  }

  // The order before the folder pick (D10) shows only in a multi-root window: multi/dd16.test.ts. Here the repository root is
  // cached since activation (host.ts roots), so `processes` is 0 whichever comes first; it catches a check moved past
  // resolveCommit only.
  it('TC-123, TC-10, FR-49: an invalid setting refuses Index with an error naming it (never its value), before any prompt, file or request', async () => {
    const cases: [string, unknown][] = [['ollama.baseUrl', 'http://192.0.2.1:11434'], ['ollama.baseUrl', 'https://example.invalid'],
      ['provider', 'openai'], ['embeddingDimension', 1537], ['embeddingDimension', 3072], ['indexPrefix', '../x'], ['maxInputTokens', -1]];
    for (const [key, value] of cases) {
      const what = `${key}=${String(value)}`;
      await update(key, value);
      try {
        let shown!: Shown;
        const processes = await chaProcesses(async () => { ({ shown } = await withUi('public', index)); });
        assert.equal(shown.error.length, 1, what);
        assert.ok(shown.error[0]!.startsWith(`cha.${key} `), `${what}: ${shown.error[0]}`);
        assert.ok(!shown.error[0]!.includes(String(value)), what);
        assert.deepEqual([shown.picks, shown.warning, shown.modals, processes], [[], [], [], 0], what);
      } finally {
        await update(key, undefined);
      }
    }
    assert.deepEqual(sqliteFiles(), []);
    assert.deepEqual(fetchAttempts(), []);
  });

  it('TC-123: an Ask with an invalid setting shows the error naming it in the view; no file', async () => {
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
    await update('ollama.baseUrl', 'https://example.invalid');
    try {
      await api().askView.receive({ type: 'ask', requestId: 's1', question: 'Where is an owner found by id?' });
      assert.match((await api().askView.snapshot()).text, /Error: cha\.ollama\.baseUrl /);
    } finally {
      await update('ollama.baseUrl', undefined);
    }
    assert.deepEqual(sqliteFiles(), []);
  });

  it('TC-10: cha.embeddingDimension 1536 is accepted on read (1537 and 3072 are refused above)', async () => {
    await update('embeddingDimension', 1536);
    try {
      assert.equal(parseConfig(readSettings()).embeddingDimension, 1536);
    } finally {
      await update('embeddingDimension', undefined);
    }
  });

  it('UC-09, DD-16: Switch Provider to Gemini asks the model IDs and the dimension, pre-filled, and writes them at user level after validation', async () => {
    const now = ['generationModel', 'embeddingModel', 'embeddingDimension'].map((k) => String(cha().get(k)));
    await update('provider', 'ollama');
    assert.match(await status(), / · local$/);
    try {
      const r = await switchProvider('gemini', ['cha-test-gen', ' cha-test-embed ', '1536']);
      assert.deepEqual(r.picks.map((p) => p.labels), [['gemini', 'ollama']]);
      assert.deepEqual(r.boxes.map((b) => b.value), now);
      assert.deepEqual([r.info.length, r.warning, r.error], [1, [], []]);
      assert.deepEqual(globals(), ['gemini', 'cha-test-gen', 'cha-test-embed', 1536]);
      assert.deepEqual(MODEL_KEYS.map((k) => cha().inspect(k)?.workspaceValue), [undefined, undefined, undefined, undefined]);
      assert.match(await status(), / · cloud$/);
    } finally {
      for (const k of MODEL_KEYS) await update(k, undefined);
    }
  });

  it('SEC-06: an invalid dimension, or a prompt dismissed at any step, writes nothing', async () => {
    await update('provider', 'ollama');
    try {
      const before = globals();
      const bad = await switchProvider('gemini', ['cha-test-gen', 'cha-test-embed', '1537']);
      assert.equal(bad.error.length, 1);
      assert.ok(bad.error[0]!.startsWith('cha.embeddingDimension '), bad.error[0]);
      assert.deepEqual(globals(), before);
      for (const inputs of [[undefined], ['cha-test-gen', undefined], ['cha-test-gen', 'cha-test-embed', undefined]]) {
        const r = await switchProvider('gemini', inputs);
        assert.deepEqual([r.boxes.length, r.info, r.error, globals()], [inputs.length, [], [], before], JSON.stringify(inputs));
      }
      const none = await switchProvider(undefined); // the quick pick dismissed
      assert.deepEqual([none.boxes.length, none.info, globals()], [0, [], before]);
    } finally {
      await update('provider', undefined);
    }
  });

  it('UC-09 1b, FR-45, TC-116: Switch Provider to ollama writes cha.provider only; the status shows local and Index stops naming cha.provider', async () => {
    const before = globals();
    try {
      const r = await switchProvider('ollama');
      assert.deepEqual([r.boxes.length, r.info.length, r.error], [0, 1, []]);
      assert.deepEqual(globals(), ['ollama', ...before.slice(1)]);
      assert.match(await status(), / · local$/);
      const { shown } = await withUi('public', index);
      assert.deepEqual([shown.error, shown.picks], [['cha.provider: ollama is not built in this version (SEC-02).'], []]);
    } finally {
      await update('provider', undefined);
    }
  });

  it('TC-121 (a), UC-09 1a: with cloud providers blocked, Switch Provider does not offer Gemini and says why', async () => {
    await update('blockCloudProviders', true);
    try {
      const r = await switchProvider(undefined);
      assert.deepEqual(r.picks.map((p) => p.labels), [['ollama']]);
      assert.match(r.picks[0]!.placeHolder ?? '', /cha\.blockCloudProviders/);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });
});
