// CHA-79, the status bar (FR-45; TC-116 M3 parts) in the history workspace: every state reachable in W3, in sequence, the
// key indicator and the click menu. `HEAD moved` (CHA-88) and Recheck (CHA-41), M4, are tested in fresh/freshness.test.ts;
// `failed` is set with SQL here, the stub-failure path is CHA-86 (W4).
import * as assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import * as vscode from 'vscode';
import { Db } from '../../../src/core/store';
import { API_KEY, STATUS_MENU } from '../../../src/extension/state';
import { expected, freshSuite, holdGit, indexHistory, messages, sql, stub, workspaceDb } from '../helpers';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Status bar in the history workspace (CHA-79; FR-45, TC-116)', () => {
  const api = freshSuite();
  const short = expected<{ heads: { history: string } }>().heads.history.slice(0, 7);
  let dbFile = '';

  before(async () => ({ dbFile } = await workspaceDb(api())));
  after(() => api().secrets.delete(API_KEY));

  // Only for changes no listener sees (SQL edits, a deleted file): every other step waits for the item to refresh itself.
  const text = async () => {
    await api().refreshStatus();
    return api().status.text;
  };
  const tooltip = () => api().status.tooltip as string;
  /** Waits up to 5 s, without calling refreshStatus, until get() matches: a listener must refresh the item (T12). */
  async function settled(get: () => string, want: string | RegExp): Promise<string> {
    const ok = (s: string) => (typeof want === 'string' ? s === want : want.test(s));
    for (let i = 0; i < 50 && !ok(get()); i++) await sleep(100);
    return get();
  }
  const shows = async (want: string) => assert.equal(await settled(() => api().status.text, want), want);
  const update = (key: string, value: unknown) => vscode.workspace.getConfiguration('cha').update(key, value, vscode.ConfigurationTarget.Global);
  const setRow = (status: string, error: string | null) =>
    sql(dbFile, (db) => db.prepare('UPDATE repos SET status = ?, error = ?').run(status, error), true);

  it('fresh: not indexed and cloud; the item runs cha.statusMenu (S7)', async () => {
    assert.equal(await text(), 'CHA: not indexed · cloud');
    assert.equal(typeof api().status.tooltip, 'string');
    assert.match(tooltip(), /^Not indexed: run CHA: Index Repository\.\nProvider: Gemini \(cloud\)\.\nCloud providers: allowed\.\nGemini API key: not set\./);
    assert.equal(api().status.command, 'cha.statusMenu');
  });

  it('indexing n% while this window indexes (stage-level), then ready @<short SHA>; meanwhile the Ask view says the same, the tree pauses and a second index is refused', async () => {
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
    const seen = new Set<string>();
    let done = false;
    // Held at mining's first git call (after listing and chunking reported progress), so the run is certainly still going
    // when the second index comes: on a fast runner the history fixture otherwise indexes before it (PR #90 CI).
    const gate = holdGit((args) => args.includes('--absolute-git-dir'));
    const run = indexHistory().finally(() => { done = true; });
    try {
      await gate.reached();
    } catch (e) {
      gate.release();
      throw e;
    }
    const watch = (async () => {
      while (!done) {
        seen.add(api().status.text);
        await sleep(2);
      }
    })();
    while (!done && !api().status.text.startsWith('CHA: indexing')) await sleep(2);
    assert.equal(done, false, 'the index ended before it was seen running');
    // S13 (R5): the Ask view's state line follows the status bar during the run, not only at its end.
    const view = (await api().askView.snapshot()).text;
    // T18: while this window indexes, the tree reads nothing.
    assert.deepEqual(await api().risk.provider.getChildren(), []);
    assert.equal(api().risk.view()?.message, 'Indexing… the tree refreshes when it finishes.');
    // R1: a second index, here after a change of the embedding model, is refused before it touches the running index's
    // model configuration; otherwise the running index's embedding stage asks for the other model and misses its cassette.
    let second: Awaited<ReturnType<typeof messages>>;
    try {
      await update('embeddingModel', 'cha-test-other-embedding');
      second = await messages(() => vscode.commands.executeCommand('cha.index'));
      // R1, the Ask half: an Ask with the other embedding model stops at the snapshot pick, before startModel, which would
      // refuse it too; had it configured llm.ts, the running index's embedding stage would miss its cassette and `await run`
      // would fail. The Index half (an Ask in flight) is content/index-ask.test.ts's R1 test.
      assert.equal(await api().askView.receive({ type: 'ask', requestId: 'r-during-index', question: 'Who owns the owner module?' }), undefined);
    } finally {
      await update('embeddingModel', undefined);
      gate.release();
    }
    assert.deepEqual(second.warning, ['An index is already running in this window: wait for it to end.']);
    await run; // fails on any warning or error of the first index
    await watch;
    assert.match(view, /Indexing: \d+%\. Model provider: cloud\./);
    // Above 0%: the run's first refresh shows 0% whatever the stage callback does (onProgress).
    assert.ok([...seen].some((t) => /^CHA: indexing [1-9]\d*% · cloud$/.test(t)), [...seen].join(' | '));
    assert.equal(api().status.text, `CHA: ready @${short} · cloud`); // the index's own last refresh, before the command returned
    assert.match(tooltip(), /^Indexed at commit [0-9a-f]{40}\./);
    assert.match((await api().askView.snapshot()).text, /Indexed at commit [0-9a-f]{40}\. Model provider: cloud\./);
  });

  it('local from cha.provider (SEC-02 not built), cloud again when reset', async () => {
    await update('provider', 'ollama');
    await shows(`CHA: ready @${short} · local`);
    assert.match(tooltip(), /Provider: Ollama \(local; not built in this version\)\./);
    await update('provider', undefined);
    await shows(`CHA: ready @${short} · cloud`);
  });

  it('cloud blocked when cha.blockCloudProviders is true (DD-16)', async () => {
    await update('blockCloudProviders', true);
    await shows(`CHA: ready @${short} · cloud · cloud blocked`);
    assert.match(tooltip(), /Cloud providers: blocked for this workspace\./);
    await update('blockCloudProviders', undefined);
    await shows(`CHA: ready @${short} · cloud`);
  });

  it('failed, with its reason in the tooltip; a row left indexing shows no percentage (C11)', async () => {
    setRow('failed', 'cancelled');
    assert.equal(await text(), 'CHA: failed · cloud');
    assert.match(tooltip(), /^Indexing failed \(cancelled\)\. Run CHA: Index Repository to resume/);
    setRow('indexing', null);
    assert.equal(await text(), 'CHA: indexing · cloud');
    assert.match(tooltip(), /^Indexing incomplete: interrupted, or running in another window\./);
    setRow('ready', null);
    assert.equal(await text(), `CHA: ready @${short} · cloud`);
  });

  it('CHA-88: the HEAD hook stays armed while an older ready snapshot remains under a newer failed one, never while the newest indexes', async () => {
    assert.equal(await text(), `CHA: ready @${short} · cloud`);
    assert.equal(api().head.armed(), true);
    setRow('failed', 'cancelled'); // no ready snapshot left
    assert.equal(await text(), 'CHA: failed · cloud');
    assert.equal(api().head.armed(), false);
    setRow('ready', null);
    const newer = (status: string, error: string | null) => sql(dbFile, (db) => db.prepare(`INSERT INTO repos (repo_root, sha, commit_time_ms,
      visibility, embed_model, embed_dim, embed_prefix_version, grammar_versions, module_root, index_prefix, status, error, created_at,
      updated_at) SELECT repo_root, sha, commit_time_ms, visibility, embed_model, embed_dim, embed_prefix_version, grammar_versions,
      module_root, 'newer/', ?, ?, created_at + 1, updated_at FROM repos`).run(status, error), true);
    const drop = () => sql(dbFile, (db) => db.prepare("DELETE FROM repos WHERE index_prefix = 'newer/'").run(), true);
    try {
      newer('failed', 'cancelled');
      assert.equal(await text(), 'CHA: failed · cloud'); // the newer index's failure stays visible
      assert.equal(api().head.armed(), true); // and the older ready snapshot is still rechecked
      drop();
      newer('indexing', null);
      assert.equal(await text(), 'CHA: indexing · cloud');
      assert.equal(api().head.armed(), false);
    } finally {
      drop();
    }
    assert.equal(await text(), `CHA: ready @${short} · cloud`);
  });

  it('a database CHA cannot read: failed with the reason, not the re-index advice (F4); another writer locks a rollback-journal file only: indexing (R2)', async () => {
    sql(dbFile, (db) => db.exec('PRAGMA user_version = 99'), true);
    try {
      assert.equal(await text(), 'CHA: failed · cloud');
      // Q12 (Week 4 design F6): purgePlan refuses another schema version (SEC-09), so the advice is to delete it by hand.
      assert.ok(tooltip().startsWith(`The index database could not be read (schema_mismatch): Database ${dbFile} has schema version 99, not 1: `
        + 'another CHA version wrote it, and purge refuses it. Delete the file by hand, then index again.\n'), tooltip());
    } finally {
      sql(dbFile, (db) => db.exec('PRAGMA user_version = 1'), true);
    }
    const writer = new Db(dbFile);
    writer.exec('BEGIN EXCLUSIVE'); // as an index in another window holds it while it commits
    try {
      assert.equal(await text(), `CHA: ready @${short} · cloud`); // Index writes WAL (store.ts open): readers never wait for a writer
    } finally {
      writer.exec('ROLLBACK');
    }
    writer.exec('PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE'); // a file indexed before WAL: a rollback journal locks readers out
    try {
      assert.equal(await text(), 'CHA: indexing · cloud'); // after the 5 s busy timeout
      assert.match(tooltip(), /^Indexing incomplete: interrupted, or running in another window\./);
    } finally {
      writer.exec('ROLLBACK; PRAGMA journal_mode = WAL');
      writer.close();
    }
    assert.equal(await text(), `CHA: ready @${short} · cloud`);
  });

  it('with a key set the tooltip says so and never shows the key (S5); cleared, it says not set', async () => {
    const key = `cha-test-key-${randomUUID()}`;
    const restore = stub('showInputBox', () => Promise.resolve(key));
    await messages(() => vscode.commands.executeCommand('cha.apiKey.set')).finally(restore);
    assert.match(await settled(tooltip, /Gemini API key: set\./), /Gemini API key: set\./);
    for (const s of [api().status.text, tooltip(), api().status.name ?? '']) {
      assert.ok(!s.includes(key) && !s.includes(key.slice(-12)), s);
    }
    await messages(() => vscode.commands.executeCommand('cha.apiKey.clear'));
    assert.match(await settled(tooltip, /Gemini API key: not set\./), /Gemini API key: not set\./);
  });

  it('click: a quick pick with Index, Recheck Citations, Switch Provider, Set and Clear API Key (04 section 3.13.6), running the pick', async () => {
    const picks: string[][] = [];
    const restore = stub('showQuickPick', ((items: vscode.QuickPickItem[]) => {
      picks.push(items.map((i) => i.label));
      return Promise.resolve(items.find((i) => i.label === 'Clear Gemini API Key'));
    }) as never);
    const shown = await messages(() => vscode.commands.executeCommand(api().status.command as string)).finally(restore);
    assert.deepEqual(picks, [STATUS_MENU.map((m) => m.label)]);
    assert.deepEqual(picks[0], ['Index Repository', 'Recheck Citations', 'Switch Provider', 'Set Gemini API Key', 'Clear Gemini API Key']);
    assert.deepEqual(shown.info, ['Gemini API key cleared.']); // the picked command ran
  });

  it('the database deleted: not indexed again (S8)', async () => {
    rmSync(dbFile);
    assert.equal(await text(), 'CHA: not indexed · cloud');
  });
});
