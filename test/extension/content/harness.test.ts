// The content configuration's harness (Week 3 E4): the host replays the recorder's cassettes in the content fixture, and a
// window function replaced by a test is the one the bundled extension calls (TQ-19). Feature suites (CHA-92, CHA-74 to
// CHA-76) join this folder.
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import { EXT, expected, fetchAttempts, freshSuite, stub } from '../helpers';

describe('content workspace harness (E4)', () => {
  const api = freshSuite();

  it('starts with empty CHA storage (06 section 2.2)', () => {
    assert.equal(existsSync(api().globalStorageUri.fsPath), false);
  });

  it('replays from the recorded cassette folder, given as an absolute path (04 section 3.8.1)', () => {
    assert.equal(process.env.CHA_LLM_MODE, 'replay');
    const dir = process.env.CHA_CASSETTE_DIR ?? '';
    assert.equal(relative(dir, join(EXT, 'cassettes')), '', `CHA_CASSETTE_DIR is ${dir}`);
    assert.ok(readdirSync(dir).length > 0, 'the pretest recorder wrote cassettes');
  });

  it('opens the content fixture at the HEAD the recorder indexed', () => {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
    const head = execFileSync('git', ['-C', folder, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    assert.equal(head, expected<{ heads: { content: string } }>().heads.content);
  });

  it('TQ-19: a window function replaced in a test is the one the extension calls', async () => {
    const shown: string[] = [];
    const restore = stub('showInformationMessage', (message: string) => { shown.push(message); return Promise.resolve(undefined); });
    try {
      await vscode.commands.executeCommand('cha.apiKey.clear'); // harmless here: no key is set in the content suite
    } finally {
      restore();
    }
    assert.deepEqual(shown, ['Gemini API key cleared.']);
    assert.deepEqual(fetchAttempts(), []);
  });
});
