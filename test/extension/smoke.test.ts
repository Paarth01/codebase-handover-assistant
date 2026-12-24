// Extension smoke test (TC-108, 07 CHA-72) plus the W0 spikes inside the extension host (TC-137 to TC-139) and the host's
// harness checks (TC-98 fetch guard; no key or salt in the host, E11). Runs first in each test-cli configuration.
import * as assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { fetchAttempts } from './helpers';

interface Manifest {
  activationEvents?: string[];
  contributes: { commands: { command: string }[] };
}
const ROOT = join(__dirname, '..', '..', '..'); // out/test/extension -> repository root
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Manifest;

describe('CHA extension smoke test', () => {
  let storage = '';

  before(async () => {
    const extension = vscode.extensions.getExtension('cha-local.cha');
    assert.ok(extension, 'extension cha-local.cha is installed in the test host');
    const api = (await extension.activate()) as { globalStorageUri: vscode.Uri } | undefined;
    assert.ok(api, 'activate() returns the test accessor in Test mode');
    storage = api.globalStorageUri.fsPath;
  });

  it('has no "*" activation event', () => {
    assert.ok(!(manifest.activationEvents ?? []).includes('*'));
  });

  it('TC-120 trusted half (SEC-14, CHA-81): the harness runs trusted (--disable-workspace-trust), so every suite exercises CHA with trust granted', () => {
    assert.equal(vscode.workspace.isTrusted, true);
  });

  it('registers every contributed command', async () => {
    const registered = new Set(await vscode.commands.getCommands(true));
    const missing = manifest.contributes.commands.map((c) => c.command).filter((id) => !registered.has(id));
    assert.deepEqual(missing, []);
  });

  it('creates no database file on activation (NFR-16)', () => {
    const files = existsSync(storage) ? readdirSync(storage) : [];
    assert.deepEqual(files.filter((f) => f.endsWith('.sqlite')), []);
  });

  it('receives CHA_LLM_MODE from the test runner (04 section 8.8)', () => {
    assert.equal(process.env.CHA_LLM_MODE, 'replay');
  });

  it('has no Gemini key and no salt in the host environment (E11: the extension reads SecretStorage only)', () => {
    assert.equal(process.env.GEMINI_API_KEY, undefined);
    assert.equal(process.env.CHA_SALT, undefined);
  });

  it('TC-98 (X part): the fetch guard refuses and records a request, and the list can be cleared', async () => {
    await assert.rejects(fetch('https://example.invalid/'), /fetch guard/);
    assert.deepEqual(fetchAttempts(), ['https://example.invalid/']);
    fetchAttempts().length = 0;
  });

  it('passes the W0 spikes inside the extension host', async () => {
    const result = await vscode.commands.executeCommand<{ ok: boolean; sqlite: { sqliteVersion: string } }>('cha._spike');
    // Recorded for 07 Appendix A (CHA-68): the runtime the spikes actually ran in.
    console.log(`W0 spike record: VS Code ${vscode.version}, Node ${process.versions.node}, SQLite ${result.sqlite.sqliteVersion}`);
    assert.ok(result.ok, JSON.stringify(result, null, 2));
  });
});
