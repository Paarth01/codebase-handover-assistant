// src/extension/host.ts, the scaffolding the commands share (04 sections 3.13.1, 3.13.7 and 5.4; Week 3 E3, E8). The tsc
// build of host.ts runs here against a stand-in context, in the content workspace, with the real vscode API.
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { ChaError, parseConfig } from '../../../src/core/config';
import { repoRoot } from '../../../src/core/git';
import { generateJson } from '../../../src/core/llm';
import { open, upsertSnapshot } from '../../../src/core/store';
import { currentRepo, initHost, modelMode, readSettings, report, startModel, userMessage } from '../../../src/extension/host';
import { repoKey } from '../../../src/extension/state';
import { expected, fetchAttempts, freshSuite, stub, withEnv } from '../helpers';

describe('host.ts: repository, settings, model start and messages (E3, E8)', () => {
  freshSuite();
  const storage = mkdtempSync(join(tmpdir(), 'cha-host-'));
  before(() => initHost({
    globalStorageUri: vscode.Uri.file(storage), subscriptions: [], secrets: { get: () => Promise.resolve(undefined) },
  } as unknown as vscode.ExtensionContext));
  after(() => rmSync(storage, { recursive: true, force: true }));

  it('currentRepo: the one folder, keyed on repoRoot()\'s path, under global storage; no file is created (A5-A7)', async () => {
    const root = await repoRoot(vscode.workspace.workspaceFolders![0]!.uri.fsPath);
    const repo = await currentRepo();
    assert.deepEqual(repo, { root, dbFile: join(vscode.Uri.file(storage).fsPath, `${repoKey(root)}.sqlite`) }); // fsPath: lower-case drive
    assert.equal(existsSync(repo.dbFile), false);
  });

  it('readSettings: the manifest defaults pass parseConfig; tier and block follow the user settings (DD-16)', async () => {
    const { settings } = expected<{ settings: Record<string, unknown> }>();
    assert.deepEqual(parseConfig(readSettings()), parseConfig(settings));
    const cha = vscode.workspace.getConfiguration('cha');
    await cha.update('gemini.tier', 'paid', vscode.ConfigurationTarget.Global);
    await cha.update('blockCloudProviders', true, vscode.ConfigurationTarget.Global);
    assert.deepEqual([readSettings()['gemini.tier'], readSettings().blockCloudProviders], ['paid', true]);
  });

  it('modelMode and startModel: replay, record and live (E3 ended), with the key from SecretStorage only; no request', async () => {
    const config = parseConfig(readSettings());
    (await startModel(config))(); // replay with the recorder's folder, as the host was started; released at once
    const cassettes = join(vscode.Uri.file(storage).fsPath, 'cassettes'); // fsPath: lower-case drive
    assert.deepEqual(await withEnv({ CHA_CASSETTE_DIR: undefined }, modelMode), { mode: 'replay', dir: cassettes });
    for (const mode of ['live', 'record']) { // the stand-in context's SecretStorage is empty; the host variable is never read
      await withEnv({ CHA_LLM_MODE: mode, GEMINI_API_KEY: `cha-test-key-${randomUUID()}` }, () => assert.rejects(startModel(config), { code: 'no_api_key' }));
    }
    await withEnv({ CHA_LLM_MODE: 'REPLAY' }, () => assert.rejects(startModel(config), { code: 'bad_setting', message: /CHA_LLM_MODE/ }));
    await withEnv({ CHA_CASSETTE_DIR: 'eval/cassettes' }, () => assert.rejects(startModel(config), { code: 'bad_setting' }));
    assert.deepEqual(fetchAttempts(), []);
  });

  it('R1 (4.4.6): a start refused for a missing key leaves llm.ts as the running command configured it', async () => {
    const config = parseConfig(readSettings());
    const dir = join(storage, `r1-${randomUUID()}`); // absolute, and no cassette in it
    const miss = (e: ChaError) => e.code === 'cassette_miss' && e.message.includes(dir);
    await withEnv({ CHA_CASSETTE_DIR: dir }, async () => (await startModel(config))()); // replay, as a running index configured it
    // Positive control: this test's llm.ts is the module host.ts configured (one instance, design F3), or the next check means nothing.
    await assert.rejects(generateJson('p', {}), miss);
    await withEnv({ CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: dir }, () => assert.rejects(startModel(config), { code: 'no_api_key' }));
    await assert.rejects(generateJson('p', {}), miss); // still configured: not "configure() must be called"
    assert.deepEqual(fetchAttempts(), []);
  });

  it('userMessage and report: command titles for CLI commands, a kind-based message, internal errors kept in the log', () => {
    const conflict = new ChaError('conflict', 'reindex_needed', 'Remove it with cha purge and index again with cha index.');
    assert.equal(userMessage(conflict), 'Remove it with CHA: Purge Index and index again with CHA: Index Repository.');
    assert.equal(userMessage(new ChaError('cancelled', 'cancelled', 'Indexing was cancelled.')), '');
    assert.equal(userMessage(new Error('disk on fire')), 'Internal error; see the CHA output channel.');
    const shown: string[] = [];
    const show = (kind: string) => ((m: string) => { shown.push(`${kind}: ${m}`); return Promise.resolve(undefined); }) as never;
    const restore = [stub('showWarningMessage', show('warning')), stub('showErrorMessage', show('error'))];
    try {
      report(new ChaError('policy', 'private_unpaid', 'Private repository (SEC-01).'));
      report(new ChaError('not_found', 'not_indexed', 'Repository not indexed: run cha index first.'));
      report(new ChaError('cancelled', 'cancelled', 'Cancelled.'));
    } finally {
      for (const r of restore) r();
    }
    assert.deepEqual(shown, ['warning: Private repository (SEC-01).', 'error: Repository not indexed: run CHA: Index Repository first.']);
  });

  it('userMessage: module_root_mismatch names cha.moduleRoot, not a CLI-only remedy (E8, 04 section 5.4)', () => {
    const db = open(join(storage, 'module-root.sqlite'), { create: true });
    try {
      const snap = { repo_root: '/repo', sha: 'a'.repeat(40), commit_time_ms: 0, visibility: 'public', embed_model: 'm', embed_dim: 4,
        embed_prefix_version: 'none', grammar_versions: '{}', module_root: 'src', index_prefix: '' } as const;
      upsertSnapshot(db, snap);
      let text = '';
      assert.throws(() => upsertSnapshot(db, { ...snap, module_root: '' }), (e) => { text = userMessage(e); return true; });
      assert.equal(text, 'Snapshot 1 was indexed with module root "src": set cha.moduleRoot to it again to use this snapshot.');
    } finally {
      db.close();
    }
  });

  it('userMessage: no message forms a [label](command:…) link, which a notification would render (SEC-15, SEC-W3-2)', () => {
    const text = userMessage(new ChaError('invalid', 'bad_path', '[Open](command:workbench.action.reloadWindow).ts is unsafe.'));
    assert.ok(!text.includes(']('), text);
  });

  it('readSettings: a workspace folder\'s own cha.blockCloudProviders blocks too (DD-16, SEC-W3-1)', async () => {
    await vscode.workspace.getConfiguration('cha').update('blockCloudProviders', undefined, vscode.ConfigurationTarget.Global);
    assert.equal(readSettings().blockCloudProviders, false);
    // A multi-root window has no fixture here: the folder-level value is stubbed where VS Code would return it.
    const ws = vscode.workspace as { getConfiguration: typeof vscode.workspace.getConfiguration };
    const real = ws.getConfiguration;
    const folder = vscode.workspace.workspaceFolders![0]!.uri.toString();
    ws.getConfiguration = ((section?: string, scope?: vscode.ConfigurationScope | null) =>
      section === 'cha' && scope instanceof vscode.Uri && scope.toString() === folder
        ? { inspect: () => ({ key: 'cha.blockCloudProviders', workspaceFolderValue: true }) }
        : real(section, scope)) as typeof real;
    try {
      assert.equal(readSettings().blockCloudProviders, true);
    } finally {
      ws.getConfiguration = real;
    }
  });
});
