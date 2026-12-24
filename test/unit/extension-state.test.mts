// src/extension/state.ts: the vscode-free extension helpers (04 section 3.13.1 repoKey; SEC-13 author salt, E11; the status
// bar's text and menu, FR-45 and E9; the key input, FR-48).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  getOrCreateSalt, indexSentence, indexState, keyFromInput, plain, progressMessage, repoKey, SALT_KEY, STAGE_LABELS, STATUS_MENU, statusText,
  statusTooltip, type IndexState,
} from '../../src/extension/state.js';

const SHA = 'af0eade17a4cfabd51b19075c25cc8045a2dda68';
const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { contributes: { commands: { command: string; title: string }[] } };

/** A SecretStorage stand-in that counts stores. */
function secrets() {
  const map = new Map<string, string>();
  let stores = 0;
  return {
    map, stores: () => stores,
    get: (k: string) => Promise.resolve(map.get(k)),
    store: (k: string, v: string) => { stores++; map.set(k, v); return Promise.resolve(); },
  };
}

describe('extension state (state.ts)', () => {
  it('repoKey: the first 16 hex digits of SHA-256 over the root, stable per root', () => {
    expect(repoKey('/home/u/repo')).toBe('955a1c43bce17738'); // sha256('/home/u/repo'), first 16 hex digits
    expect(repoKey('c:\\dev\\repo')).not.toBe(repoKey('C:\\dev\\repo')); // repoRoot()'s spelling, never the fsPath's
  });

  it('getOrCreateSalt: 32 random bytes as hex under cha.authorSalt, created once and then kept (SEC-13)', async () => {
    const a = secrets();
    const salt = await getOrCreateSalt(a);
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    expect(a.map.get(SALT_KEY)).toBe(salt);
    expect(await getOrCreateSalt(a)).toBe(salt);
    expect(a.stores()).toBe(1);
    expect(await getOrCreateSalt(secrets())).not.toBe(salt);
  });

  it('keyFromInput: empty, blank and dismissed input store nothing; a key is trimmed (FR-48)', () => {
    expect([undefined, '', '   '].map(keyFromInput)).toEqual([undefined, undefined, undefined]);
    expect(keyFromInput('  k  ')).toBe('k');
  });

  it('indexState: this window\'s run wins, then the newest row; a row left indexing has no percentage (E9, C11)', () => {
    const row = (status: string, error: string | null = null) => ({ status, sha: SHA, error });
    expect(indexState(row('ready'), 40)).toEqual({ kind: 'indexing', pct: 40 });
    expect(indexState(undefined, 0)).toEqual({ kind: 'indexing', pct: 0 });
    expect(indexState(undefined)).toEqual({ kind: 'none' });
    expect(indexState(row('ready'))).toEqual({ kind: 'ready', sha: SHA });
    expect(indexState(row('failed', 'cancelled'))).toEqual({ kind: 'failed', error: 'cancelled' });
    expect(indexState(row('indexing'))).toEqual({ kind: 'indexing' });
  });

  it('statusText: every FR-45 state, cloud or local from cha.provider, the blocked flag (TC-116 renderer)', () => {
    const text = (index: IndexState, provider?: unknown, blocked = false) => statusText({ index, provider, blocked, keySet: true });
    expect(text({ kind: 'none' })).toBe('CHA: not indexed · cloud');
    expect(text({ kind: 'indexing', pct: 42.9 })).toBe('CHA: indexing 42% · cloud');
    expect(text({ kind: 'indexing' })).toBe('CHA: indexing · cloud');
    expect(text({ kind: 'ready', sha: SHA }, 'gemini')).toBe(`CHA: ready @${SHA.slice(0, 7)} · cloud`);
    expect(text({ kind: 'failed', error: 'cancelled' })).toBe('CHA: failed · cloud');
    expect(text({ kind: 'no_repo', reason: 'Open a folder.' })).toBe('CHA: no repository · cloud');
    expect(text({ kind: 'none' }, 'ollama')).toBe('CHA: not indexed · local');
    expect(text({ kind: 'none' }, 'gemini', true)).toBe('CHA: not indexed · cloud · cloud blocked');
    expect(text({ kind: 'none' }, 'ollama', true)).toBe('CHA: not indexed · local · cloud blocked');
  });

  it('statusTooltip: index detail, provider, block and whether a key is set, never a key (the signature takes none)', () => {
    const tip = (index: IndexState, keySet: boolean, provider: unknown = 'gemini', blocked = false) => statusTooltip({ index, provider, blocked, keySet });
    expect(tip({ kind: 'ready', sha: SHA }, true).split('\n')).toEqual([`Indexed at commit ${SHA}.`, 'Provider: Gemini (cloud).',
      'Cloud providers: allowed.', 'Gemini API key: set.', 'Click for CHA actions.']);
    expect(tip({ kind: 'none' }, false, 'ollama', true).split('\n').slice(0, 4)).toEqual(['Not indexed: run CHA: Index Repository.',
      'Provider: Ollama (local; not built in this version).', 'Cloud providers: blocked for this workspace.', 'Gemini API key: not set.']);
    expect(tip({ kind: 'failed', error: 'cancelled' }, false)).toMatch(/^Indexing failed \(cancelled\)\. Run CHA: Index Repository to resume/);
    expect(tip({ kind: 'failed', error: null }, false)).toMatch(/^Indexing failed \(no reason recorded\)/);
    expect(tip({ kind: 'indexing' }, false)).toMatch(/^Indexing incomplete: interrupted, or running in another window\./);
    expect(tip({ kind: 'indexing', pct: 60 }, false)).toMatch(/^Indexing: 60%\.\n/);
    expect(indexSentence({ kind: 'no_repo', reason: 'Open a folder that holds a git repository first.' })).toBe('Open a folder that holds a git repository first.');
  });

  it('indexSentence: a database that cannot be read gives its reason, not the re-index advice, which cannot help (F4)', () => {
    const s = indexSentence({ kind: 'failed', error: 'schema_mismatch', reason: 'Purge and re-index' });
    expect(s).toBe('The index database could not be read (schema_mismatch): Purge and re-index');
    expect(s).not.toMatch(/Run CHA: Index Repository/);
  });

  it('progressMessage: the stage label and the percentage of the progress notification; an unknown stage shows its name (UC-01 step 8, CHA-83)', () => {
    expect(Object.keys(STAGE_LABELS)).toEqual(['inventory', 'chunk', 'mine', 'analysis', 'embed']); // core's STAGES, in order
    expect(progressMessage('embed', 93)).toBe('Embedding chunks (93%)');
    expect(progressMessage('inventory', 0)).toBe('Listing files (0%)');
    expect(progressMessage('later', 5)).toBe('later (5%)');
  });

  it('plain: no repository path or message forms a [label](command:…) link in a notification (SEC-15, SEC-W3-2)', () => {
    expect(plain('[Open](command:workbench.action.x?%7B%7D).ts')).toBe('[Open] (command:workbench.action.x?%7B%7D).ts');
    expect(plain('a](b](c')).not.toContain('](');
    expect(plain('src/owner/OwnerService.java')).toBe('src/owner/OwnerService.java');
  });

  it('STATUS_MENU: Index, Switch Provider, Set and Clear API Key with their contributed titles; no Recheck before FR-31', () => {
    const titles = new Map(manifest.contributes.commands.map((c) => [c.command, c.title]));
    expect(STATUS_MENU.map((m) => m.command)).toEqual(['cha.index', 'cha.provider.switch', 'cha.apiKey.set', 'cha.apiKey.clear']);
    expect(STATUS_MENU.map((m) => m.label)).toEqual(STATUS_MENU.map((m) => titles.get(m.command)));
  });
});
