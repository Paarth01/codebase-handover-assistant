// src/extension/state.ts: the vscode-free extension helpers (04 section 3.13.1 repoKey; SEC-13 author salt, E11; the status
// bar's text and menu, FR-45 and E9; the key input, FR-48).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { QuestionCounts, QuestionView } from '../../src/core/pack.js';
import type { Freshness, RecheckResult } from '../../src/core/validator.js';
import {
  answerDue, getOrCreateSalt, headTrigger, indexSentence, indexState, keyFromInput, pickText, plain, progressMessage, questionTree, repoKey, SALT_KEY,
  STAGE_LABELS, STATUS_MENU, staleItems, statusText, statusTooltip, type IndexState, type QuestionNode,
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

  it('STATUS_MENU: Index, Recheck Citations, Switch Provider, Set and Clear API Key with their contributed titles (FR-45, 04 section 3.13.6)', () => {
    const titles = new Map(manifest.contributes.commands.map((c) => [c.command, c.title]));
    expect(STATUS_MENU.map((m) => m.command)).toEqual(['cha.index', 'cha.recheck', 'cha.provider.switch', 'cha.apiKey.set', 'cha.apiKey.clear']);
    expect(STATUS_MENU.map((m) => m.label)).toEqual(STATUS_MENU.map((m) => titles.get(m.command)));
  });
});

// CHA-88 (FR-45, FR-47; 04 section 3.13.8): the `moved` state, the HEAD hook's decision and the stale-claims list.
describe('HEAD moved (CHA-88)', () => {
  const HEAD = '08c6335fbd1c737c0f3b32c7bdca500b032b2be0';
  const row = (status: string) => ({ status, sha: SHA, error: null });

  it('indexState: a recheck at a HEAD other than the newest ready snapshot\'s commit is `moved` with its stale count; this window\'s run and a failed row still win', () => {
    expect(indexState(row('ready'), undefined, { head: HEAD, stale: 3 })).toEqual({ kind: 'moved', sha: SHA, head: HEAD, stale: 3 });
    expect(indexState(row('ready'), undefined, { head: SHA, stale: 0 })).toEqual({ kind: 'ready', sha: SHA });
    expect(indexState(row('failed'), undefined, { head: HEAD, stale: 3 })).toEqual({ kind: 'failed', error: null });
    expect(indexState(row('ready'), 10, { head: HEAD, stale: 3 })).toEqual({ kind: 'indexing', pct: 10 });
  });

  it('statusText and indexSentence: `HEAD moved: n stale` (n citations, H4), and the commit, the new HEAD and the count in words', () => {
    const moved = (stale: number): IndexState => ({ kind: 'moved', sha: SHA, head: HEAD, stale });
    expect(statusText({ index: moved(3), provider: 'ollama', blocked: false, keySet: false })).toBe('CHA: HEAD moved: 3 stale · local');
    expect(statusText({ index: moved(0), provider: 'gemini', blocked: true, keySet: false })).toBe('CHA: HEAD moved: 0 stale · cloud · cloud blocked');
    expect(indexSentence(moved(3))).toBe(`Indexed at commit ${SHA}. HEAD is now 08c6335: 3 stale citations in stored answers and packs `
      + '(CHA: Recheck Citations checks again).');
    expect(indexSentence(moved(1))).toContain('HEAD is now 08c6335: 1 stale citation in stored');
  });

  const DB = 'a.sqlite';
  const last = { dbFile: DB, head: SHA, stale: 0, dues: 2 };
  it.each<[string, Parameters<typeof headTrigger>[0], string, string | undefined, ReturnType<typeof headTrigger>]>([
    ['no recheck in this window yet', { dues: 0 }, DB, SHA, 'start'],
    ['the last recheck was of another database', { last, dues: 2 }, 'b.sqlite', SHA, 'start'],
    ['HEAD moved', { last, dues: 2 }, DB, HEAD, 'head'],
    ['an answer came after HEAD left its snapshot (H6)', { last, dues: 3 }, DB, SHA, 'due'],
    ['nothing new', { last, dues: 2 }, DB, SHA, undefined],
    ['HEAD unreadable (unborn, mid-rebase)', { last, dues: 3 }, DB, undefined, undefined],
    ['the HEAD whose recheck failed (UC-07 2a)', { last, failedAt: HEAD, dues: 2 }, DB, HEAD, undefined],
    ['HEAD moved on from a failed one', { last, failedAt: SHA, dues: 2 }, DB, HEAD, 'head'],
  ])('headTrigger: %s', (_, state, dbFile, head, want) => {
    expect(headTrigger(state, dbFile, head)).toBe(want);
  });

  it.each<[string, Parameters<typeof answerDue>[0], number, boolean]>([
    ['no recheck in this window yet: the start recheck reads it', undefined, 0, false],
    ['HEAD is at its snapshot\'s commit', last, 0, false],
    ['HEAD has left its snapshot\'s commit', { ...last, head: HEAD }, 0, true],
    ['the start recheck runs, its rows maybe read before it', undefined, 1, true],
    ['a recheck runs, still marked at its snapshot\'s commit', last, 1, true],
  ])('answerDue (H6): %s', (_, at, running, want) => {
    expect(answerDue(at, running, SHA)).toBe(want);
  });

  it('pickText: model text for a quick pick has no C0/C1 controls, cannot render a codicon, and is cut to 200 characters', () => {
    expect(pickText('a\u0000b\u0007c\u009bd\nnext\u007f')).toBe('abcdnext');
    expect(pickText('$(alert) and $\u0001(x)')).toBe('$ (alert) and $ (x)');
    expect(pickText('x'.repeat(300))).toBe('x'.repeat(200));
  });

  it('staleItems: one item per stale claim, labelled with its first stale citation\'s reason; answers carry the claim text and qa_id, packs their module and version (H5)', () => {
    const cite = (path: string, extra: Freshness) => ({ path, start_line: 4, end_line: 5, ...extra });
    const r: RecheckResult = {
      checked_sha: HEAD, snapshots: [1], skipped: 0, counts: { citations: 5, valid: 1, moved: 1, stale: 3, span_changed: 1, file_moved: 1, file_deleted: 1 },
      answers: [
        { qa_id: 4, snapshot: 1, stale: true, claims: [
          { status: 'moved', citations: [cite('a/A.java', { status: 'moved', new_start: 9, new_end: 10 })] },
          { status: 'stale', citations: [cite('a/V.java', { status: 'valid' }), cite('a/T.java', { status: 'stale', reason: 'file_moved', new_path: 'a/U.java' }),
            cite('a/D.java', { status: 'stale', reason: 'file_deleted' })] },
        ] },
        { qa_id: 5, snapshot: 1, stale: true, claims: [{ status: 'stale', citations: [cite('a/$(x).java', { status: 'stale', reason: 'file_deleted' })] }] },
      ],
      packs: [{ pack_id: 2, snapshot: 1, module: 'owner', version: 3, status: 'reviewed', stale: true,
        claims: [{ status: 'stale', citations: [cite('a/P.java', { status: 'stale', reason: 'span_changed', occurrences: 0 })] }] }],
    };
    const text = (qa: number, claim: number) => (qa === 4 && claim === 1 ? `Moved\u0007 $(alert) ${'y'.repeat(300)}` : undefined);
    expect(staleItems(r, text)).toEqual([
      { label: 'stale: file_moved', description: 'a/T.java:4-5 → a/U.java', detail: pickText(`Moved $(alert) ${'y'.repeat(300)}`), qaId: 4 },
      { label: 'stale: file_deleted', description: 'a/$ (x).java:4-5', qaId: 5 },
      { label: 'stale: span_changed', description: 'pack owner v3', detail: 'a/P.java:4-5' },
    ]);
  });
});

// CHA-78 (FR-44, FR-29; 04 section 3.13.5): the Open Questions tree from core's listQuestions and questionCounts (FR-50).
describe('Open Questions tree (CHA-78)', () => {
  const q = (id: number, module: string, status: QuestionView['status'], extra: Partial<QuestionView> = {}): QuestionView => ({
    id, module, source: 'risk', risk_kind: 'no_clear_author', priority: 2, question: `Q${id}?`, files: [`src/${module}/F${id}.java`, 'src/x/Y.java'],
    status, answer_text: null, answerer_role: null, status_changed_at: null, created_at: 1, ...extra,
  });
  const zero = { open: 0, answered: 0, escalated: 0, dropped: 0 };
  const questions = [
    q(1, 'a', 'open', { source: 'refusal', risk_kind: null, files: [] }), q(4, 'a', 'open'),
    q(2, 'a', 'answered', { answer_text: 'Ask ops.', answerer_role: 'outgoing expert', status_changed_at: Date.UTC(2026, 0, 2, 13) }),
    q(3, 'b', 'dropped', { risk_kind: 'island', answer_text: 'Removed.', answerer_role: 'KT lead', status_changed_at: Date.UTC(2026, 0, 3) }),
  ];
  // The counts are core's, shown as given (b's open count is not recounted from the list).
  const counts: QuestionCounts[] = [{ module: 'a', ...zero, open: 2, answered: 1 }, { module: 'b', ...zero, open: 5, dropped: 1 }];
  const tree = questionTree(questions, counts);
  const walk = (nodes: QuestionNode[]): QuestionNode[] => nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);

  it('modules in core\'s order with their four counts; the four status groups always, empty ones without children', () => {
    expect(tree.map((m) => [m.kind, m.label, m.description])).toEqual([
      ['module', 'a', '2 open · 0 escalated · 1 answered · 0 dropped'], ['module', 'b', '5 open · 0 escalated · 0 answered · 1 dropped']]);
    expect(tree[0]!.children!.map((g) => [g.kind, g.label, g.status, g.description, g.children?.length])).toEqual([
      ['status', 'open', 'open', '2', 2], ['status', 'escalated', 'escalated', '0', undefined],
      ['status', 'answered', 'answered', '1', 1], ['status', 'dropped', 'dropped', '0', undefined]]);
    expect(tree[1]!.children!.map((g) => g.children?.map((n) => n.id))).toEqual([undefined, undefined, undefined, [3]]);
  });

  it('questions in core\'s order: id, status, first file as path (none without files), kind and file, tooltip with the note', () => {
    const open = tree[0]!.children![0]!.children!;
    expect(open.map((n) => [n.kind, n.id, n.status, n.label, n.path, n.description])).toEqual([
      ['question', 1, 'open', 'Q1?', undefined, 'refusal'], ['question', 4, 'open', 'Q4?', 'src/a/F4.java', 'no clear author · src/a/F4.java']]);
    expect(open[0]!.tooltip).toBe('Q1?\nFiles: none\nStatus: open');
    expect(tree[0]!.children![2]!.children![0]!.tooltip)
      .toBe('Q2?\nFiles: src/a/F2.java, src/x/Y.java\nStatus: answered\nAnswer: Ask ops. (outgoing expert, 2026-01-02)');
    expect(tree[1]!.children![3]!.children![0]!.tooltip).toBe('Q3?\nFiles: src/b/F3.java, src/x/Y.java\nStatus: dropped\nReason: Removed. (KT lead, 2026-01-03)');
  });

  it('TC-58 (tree part): no completion or sign-off text or field anywhere; plain strings only', () => {
    expect(walk(tree).flatMap((n) => [n.label, n.description ?? '', n.tooltip ?? '', ...Object.keys(n)]).filter((s) => /sign.?off|complete/i.test(s))).toEqual([]);
    expect(questionTree([], [])).toEqual([]);
  });
});
