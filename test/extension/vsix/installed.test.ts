// NFR-15, TC-108 and TC-136 on the packaged file (07 CHA-85, CHA-86): the VSIX as an installed extension, not the repository's
// copy. Runs only in the vsix configuration (.vscode-test.mjs installed(), CHA_VSIX set). Standalone: vscode and Node built-ins
// only, so nothing from the repository's own build loads into this host. setup.js's fetch guard fails the run on any request.
import * as assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';

interface Manifest {
  version: string;
  contributes: { commands: { command: string }[] };
}

describe('the installed VSIX (NFR-15, TC-108, TC-136)', () => {
  let ext: vscode.Extension<unknown>;
  let manifest: Manifest;

  before(async () => {
    const found = vscode.extensions.getExtension('cha-local.cha');
    assert.ok(found, 'cha-local.cha is installed in the test host');
    ext = found;
    manifest = ext.packageJSON as Manifest;
    await ext.activate();
  });

  it('is the installed copy: in the test extensions folder, with no source, tests, evaluation tools or CLI bundle', () => {
    const path = ext.extensionPath.replaceAll('\\', '/');
    assert.ok(path.endsWith(`/.vscode-test/extensions/cha-local.cha-${manifest.version}`), path);
    for (const p of ['src', 'test', 'eval', 'node_modules', join('dist', 'cli.js')]) assert.ok(!existsSync(join(ext.extensionPath, p)), p);
    assert.deepEqual(readdirSync(join(ext.extensionPath, 'dist')).filter((f) => f.startsWith('study_')), []);
  });

  it('runs in Production mode, so activate() returns no test accessor (E8), and creates no database file (TC-108, NFR-16)', () => {
    assert.equal(ext.exports, undefined);
    const storage = process.env.CHA_VSIX_STORAGE ?? '';
    assert.ok(storage, 'CHA_VSIX_STORAGE is set by the vsix configuration');
    assert.deepEqual((existsSync(storage) ? readdirSync(storage) : []).filter((f) => f.endsWith('.sqlite')), []);
  });

  it('registers every contributed command', async () => {
    const registered = new Set(await vscode.commands.getCommands(true));
    assert.deepEqual(manifest.contributes.commands.map((c) => c.command).filter((id) => !registered.has(id)), []);
  });

  it('passes the W0 spikes from its own dist/ and grammars/ (TC-137 to TC-139)', async () => {
    const result = await vscode.commands.executeCommand<{ ok: boolean }>('cha._spike');
    assert.ok(result.ok, JSON.stringify(result, null, 2));
  });
});
