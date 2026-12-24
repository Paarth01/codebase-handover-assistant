// DD-16 checked in a real multi-root window (04 section 8.8; design F1, spec D8). The `multi` configuration opens the generated
// .fixtures/multi/cha.code-workspace: its workspace settings declare provider ollama, the paid tier and no block, and folder `a`
// blocks cloud providers in its own .vscode/settings.json. Plain folders, no git, nothing written into a fixture (C21).
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { parseConfig } from '../../../src/core/config';
import type { TestApi } from '../../../src/extension/extension';
import { cloudBlocked, readSettings } from '../../../src/extension/host';
import { activate, messages, stub } from '../helpers';

describe('DD-16 in a multi-root workspace (CHA-82; SEC-01, SEC-16a)', () => {
  let api: TestApi;
  before(async () => { api = await activate(); });
  const cha = () => vscode.workspace.getConfiguration('cha');

  it('provider and tier come from user settings only: VS Code reads the workspace values, CHA ignores them', () => {
    assert.deepEqual(vscode.workspace.workspaceFolders?.map((f) => f.name), ['a', 'b']);
    assert.deepEqual([cha().inspect('provider')?.workspaceValue, cha().inspect('gemini.tier')?.workspaceValue], ['ollama', 'paid']);
    const raw = readSettings();
    assert.deepEqual([raw.provider, raw['gemini.tier']], [undefined, undefined]);
    assert.deepEqual([parseConfig(raw).provider, parseConfig(raw).geminiTier], ['gemini', 'unpaid']);
  });

  it('one folder\'s cha.blockCloudProviders blocks the window, although the workspace says false', () => {
    const [a] = vscode.workspace.workspaceFolders!;
    assert.equal(cha().inspect('blockCloudProviders')?.workspaceValue, false);
    assert.equal(vscode.workspace.getConfiguration('cha', a!.uri).inspect('blockCloudProviders')?.workspaceFolderValue, true);
    assert.deepEqual([readSettings().blockCloudProviders, cloudBlocked(), parseConfig(readSettings()).blockCloud], [true, true, true]);
  });

  it('through the bundle: Switch Provider offers only ollama (UC-09 1a)', async () => {
    const labels: string[][] = [];
    const restore = stub('showQuickPick', ((items: vscode.QuickPickItem[]) => {
      labels.push(items.map((i) => i.label));
      return Promise.resolve(undefined);
    }) as never);
    try {
      await messages(() => vscode.commands.executeCommand('cha.provider.switch'));
    } finally {
      restore();
    }
    assert.deepEqual(labels, [['ollama']]);
  });

  it('D10 (TC-123): an invalid setting stops Index and Ask before the folder question, naming the setting (CHA-82)', async () => {
    let picks = 0;
    const restore = stub('showWorkspaceFolderPick', () => { picks++; return Promise.resolve(undefined); });
    await cha().update('maxInputTokens', -1, vscode.ConfigurationTarget.Global);
    try {
      const index = await messages(() => vscode.commands.executeCommand('cha.index'));
      assert.equal(index.error.length, 1, JSON.stringify(index));
      assert.ok(index.error[0]!.startsWith('cha.maxInputTokens '), index.error[0]);
      await vscode.commands.executeCommand('cha.ask.focus');
      await api.askView.ready();
      await api.askView.receive({ type: 'ask', requestId: 'd10', question: 'Where is an owner found by id?' });
      const { text } = await api.askView.snapshot();
      assert.match(text, /Error: cha\.maxInputTokens /);
      assert.doesNotMatch(text, /Error: Several folders are open/); // the state line above says it, from the status read
      assert.equal(picks, 0); // in the other order Index asks which folder first, and Ask says several folders are open
    } finally {
      restore();
      await cha().update('maxInputTokens', undefined, vscode.ConfigurationTarget.Global);
    }
  });
});
