// CHA-84: CHA: Purge Index (SEC-09, UC-10; TC-85's extension part) and the FR-50 pairs of TC-124 in the content workspace:
// Index ↔ `cha index`, Ask ↔ `cha ask`, Purge ↔ `cha purge`. The CLI side is the recorder's: the same fixtures, settings
// and cassettes, run through the CLI's main() (design Q10). Tables compare row by row without timestamps, durations and
// author hashes (helpers.parityRows). One ordered file: each step starts from the database the step before left.
import * as assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import * as vscode from 'vscode';
import { repoRoot } from '../../../src/core/git';
import type { RepoRow } from '../../../src/core/store';
import { repoKey, SALT_KEY } from '../../../src/extension/state';
import { EXT, expected, fetchAttempts, freshSuite, logCount, logText, parityRows, ROOT, stub, withUi } from '../helpers';

interface Snapshot { id: number; sha: string; status: string; error: string | null; stats: Record<string, unknown>; warnings: unknown[] }
interface Expected {
  questions: { answer: string; refusal: string; xss: string };
  cli: { content: { index: { snapshot: Snapshot }; purge: { db: string; removed: string[]; notice: string } } };
}
const MARKUP = 'src/main/java/org/fixture/xss/Markup.java';
const PURGED = 'The index this answer came from was purged, so its citations no longer open. Index the repository again to ask.';

/**
 * The siblings TC-85 plants beside a database: empty journals (as purge.test.mts) and one pack file.
 * ponytail: duplicated in record.mts (the ESM recorder cannot import these CommonJS helpers, which load vscode).
 */
function plantPurgeSiblings(db: string): string[] {
  for (const suffix of ['-journal', '-wal', '-shm']) writeFileSync(db + suffix, '');
  mkdirSync(db.replace(/\.sqlite$/, '.packs'), { recursive: true });
  writeFileSync(join(db.replace(/\.sqlite$/, '.packs'), 'owner-v1.md'), '# Owner\n');
  return [db.replace(/\.sqlite$/, '.packs'), `${db}-journal`, `${db}-wal`, `${db}-shm`, db];
}

/** deactivate() of the bundle module the host loaded (found by its path in require's cache), so it sees this window's run. */
function deactivate(): Promise<unknown> | undefined {
  const main = join(ROOT, 'dist', 'extension.js').toLowerCase();
  const key = Object.keys(require.cache).find((k) => k.toLowerCase() === main);
  assert.ok(key, `the host has not loaded ${main}`);
  return (require.cache[key]!.exports as { deactivate(): Promise<unknown> | undefined }).deactivate();
}

/** Paths relative to their database, so the two front ends' purges compare. */
const shape = (db: string, paths: string[]) => paths.map((p) => p.replace(db.replace(/\.sqlite$/, ''), '<db>'));
const stats = (s: Record<string, unknown>) => {
  const copy = { ...s };
  delete copy.stage_ms;
  return copy;
};

describe('CHA: Purge Index and the FR-50 pairs (CHA-84; SEC-09, UC-10, TC-85, TC-124)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  const cliDb = join(EXT, 'cli-content.sqlite');
  let root = '';
  let dbFile = '';
  let planted: string[] = [];

  before(async () => {
    root = await repoRoot(vscode.workspace.workspaceFolders![0]!.uri.fsPath);
    dbFile = join(api().globalStorageUri.fsPath, `${repoKey(root)}.sqlite`);
  });

  const index = () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index');
  const purge = () => vscode.commands.executeCommand<string[] | undefined>('cha.purge');
  const receive = (msg: unknown) => api().askView.receive(msg);
  const viewText = async () => {
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
    return (await api().askView.snapshot()).text;
  };

  it('TC-124 Index ↔ cha index: every table equal but timestamps and author hashes, and the same snapshot result', async () => {
    const { result, shown } = await withUi('public', index);
    assert.deepEqual([result?.status, shown.warning, shown.error], ['ready', [], []]);
    const [ext, cli] = [parityRows(dbFile), parityRows(cliDb)];
    assert.deepEqual(ext.qa_log, []);
    delete ext.qa_log;
    delete cli.qa_log; // the CLI's database also holds the three asks
    assert.deepEqual(ext, cli);
    const r = result!;
    const snap = exp.cli.content.index.snapshot;
    assert.deepEqual({ id: r.id, sha: r.sha, status: r.status, error: r.error, stats: stats(JSON.parse(r.stats) as Record<string, unknown>),
      warnings: JSON.parse(r.warnings) as unknown }, { ...snap, stats: stats(snap.stats) });
    assert.deepEqual(fetchAttempts(), []);
  });

  it('TC-124 Ask ↔ cha ask: the recorder\'s three questions in its order leave the same database, qa_log included', async () => {
    await viewText();
    for (const [i, q] of [exp.questions.answer, exp.questions.refusal, exp.questions.xss].entries()) {
      assert.equal(await receive({ type: 'ask', requestId: `r-parity-${i}`, question: q }), undefined);
    }
    assert.deepEqual(parityRows(dbFile), parityRows(cliDb));
    assert.deepEqual(fetchAttempts(), []);
  });

  it('TC-85, UC-10 1a: the modal names the repository and the database file; dismissed, nothing is deleted', async () => {
    planted = plantPurgeSiblings(dbFile);
    const before = logText(api());
    const { result, shown } = await withUi(undefined, purge);
    assert.equal(result, undefined);
    assert.equal(shown.modals.length, 1);
    const [m] = shown.modals;
    assert.equal(m!.modal, true);
    assert.equal(m!.message, `Purge CHA's index of ${root}? Database file: ${basename(dbFile)}`); // design F7
    for (const p of planted) assert.ok(m!.detail?.includes(p), p); // the full paths it would remove
    assert.deepEqual([shown.info, shown.warning, shown.error], [[], [], []]);
    // All but the -wal and -shm, which are SQLite's: the status refresh after the modal closes the WAL file last, removing them.
    for (const p of planted.filter((f) => !/-(wal|shm)$/.test(f))) assert.ok(existsSync(p), p);
    await logCount(api(), 'event=purge result=dismissed', before, 1);
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    const opened = await withUi(undefined, () => receive({ type: 'open', ref: 'q3c0k0' })); // the xss answer still opens
    assert.deepEqual([opened.result, opened.shown.warning, opened.shown.error], [undefined, [], []]);
    assert.equal(relative(vscode.window.activeTextEditor?.document.uri.fsPath ?? '', join(root, MARKUP)), '');
  });

  it('TC-85, SEC-09, TC-124 Purge ↔ cha purge: confirmed, the same paths go; the notice; not indexed; salt kept; refs unbound', async () => {
    const salt = await api().secrets.get(SALT_KEY);
    assert.ok(salt);
    planted = plantPurgeSiblings(dbFile); // again: closing the WAL file last (the refresh, the citation's open) removed -wal and -shm
    const before = logText(api());
    const { result, shown } = await withUi(undefined, purge, 'Purge');
    const cli = exp.cli.content.purge;
    assert.deepEqual(shape(dbFile, result ?? []), shape(cli.db, cli.removed));
    assert.deepEqual(shape(dbFile, result ?? []), ['<db>.packs', '<db>.sqlite-journal', '<db>.sqlite-wal', '<db>.sqlite-shm', '<db>.sqlite']);
    for (const p of planted) assert.equal(existsSync(p), false, p);
    assert.deepEqual(shown.info, [`CHA: purged the index of ${root}. ${cli.notice}`]);
    assert.deepEqual([shown.warning, shown.error], [[], []]);
    assert.equal(api().status.text, 'CHA: not indexed · cloud'); // UC-10 step 3, refreshed by the command itself
    assert.equal(await api().secrets.get(SALT_KEY), salt); // E11
    await logCount(api(), 'event=purge removed=5', before, 1);
    // 04:26 (G6): the purged database's refs resolve nowhere, without trying the deleted file (no "not indexed" message).
    const opened = await withUi(undefined, () => receive({ type: 'open', ref: 'q3c0k0' }));
    assert.deepEqual([opened.result, opened.shown.warning, opened.shown.error], ['unknown_ref', [], []]);
    const text = await viewText();
    assert.ok(text.includes(PURGED), text);
    assert.doesNotMatch(text, /Answer at commit/);
    assert.match(text, /Not indexed: run CHA: Index Repository\./); // the state line
    assert.deepEqual(fetchAttempts(), []);
  });

  it('UC-10 1b: a second purge is an error naming the missing file; no modal, nothing deleted', async () => {
    const { result, shown } = await withUi(undefined, purge, 'Purge');
    assert.equal(result, undefined);
    assert.deepEqual(shown.modals, []);
    assert.equal(shown.error.length, 1);
    assert.ok(shown.error[0]!.includes('nothing was deleted') && shown.error[0]!.includes(dbFile), shown.error[0]);
  });

  it('Q9: Purge while this window indexes is refused (conflict), before any modal; the index then ends ready', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let reached = false;
    const restore = stub('withProgress', ((_o: unknown, task: (p: unknown, t: vscode.CancellationToken) => Thenable<unknown>) => {
      reached = true; // after setIndexing(0): this window's run is published
      return gate.then(() => task({ report: () => undefined }, new vscode.CancellationTokenSource().token));
    }) as never);
    let indexing: ReturnType<typeof withUi<RepoRow | undefined>> | undefined;
    try {
      indexing = withUi('public', index); // the database is gone, so the visibility is declared again
      for (let i = 0; i < 200 && !reached; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(reached, 'the index never reached its progress notification');
      const { result, shown } = await withUi(undefined, purge, 'Purge');
      assert.equal(result, undefined);
      assert.deepEqual([shown.warning, shown.modals, shown.error], [['An index is running in this window: cancel it or let it end, then purge.'], [], []]);
    } finally {
      release();
      restore();
    }
    assert.equal((await indexing).result?.status, 'ready');
    assert.ok(existsSync(dbFile));
  });

  it('B1-1 (A8): a second Index refused while one runs leaves the run\'s handle, so deactivate() aborts it and returns its settling', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let reached = false;
    const restore = stub('withProgress', ((_o: unknown, task: (p: unknown, t: vscode.CancellationToken) => Thenable<unknown>) => {
      reached = true;
      return gate.then(() => task({ report: () => undefined }, new vscode.CancellationTokenSource().token));
    }) as never);
    let first: ReturnType<typeof withUi<RepoRow | undefined>> | undefined;
    let settling: Promise<unknown> | undefined;
    try {
      first = withUi(undefined, index); // the ready snapshot's file declares the visibility
      for (let i = 0; i < 200 && !reached; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(reached, 'the index never reached its progress notification');
      const second = await withUi(undefined, index);
      assert.deepEqual([second.result, second.shown.warning], [undefined, ['An index is already running in this window: wait for it to end.']]);
      settling = deactivate();
      assert.ok(settling instanceof Promise, 'deactivate() found no run: the refused Index cleared the running one\'s handle');
    } finally {
      release();
      restore();
    }
    await settling;
    const { result, shown } = await first;
    assert.deepEqual([result, shown.warning, shown.error], [undefined, [], []]); // aborted before its stages: cancelled shows nothing
    assert.equal(api().status.text, `CHA: ready @${exp.cli.content.index.snapshot.sha.slice(0, 7)} · cloud`); // the ready row stays
  });

  it('A8: deactivate() while the run reads its salt aborts it and returns its settling; no notification, the ready row stays', async () => {
    const secrets = api().secrets;
    const original = secrets.get.bind(secrets);
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let reached = false;
    secrets.get = async (key: string) => { // the extension's own SecretStorage object (TestApi.secrets)
      if (key === SALT_KEY) {
        reached = true;
        await gate;
      }
      return original(key);
    };
    let notifications = 0;
    const restore = stub('withProgress', (() => { notifications++; return Promise.resolve(undefined); }) as never);
    try {
      const first = withUi(undefined, index);
      for (let i = 0; i < 200 && !reached; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(reached, 'the index never read the salt');
      const settling = deactivate();
      assert.ok(settling instanceof Promise, 'deactivate() found no run while it read the salt');
      release();
      await settling;
      // The stub stays until the command has settled, so a progress notification after the salt read is counted.
      const { result, shown } = await first;
      assert.deepEqual([result, shown.warning, shown.error, notifications], [undefined, [], [], 0]);
    } finally {
      release();
      secrets.get = original;
      restore();
    }
    assert.equal(api().status.text, `CHA: ready @${exp.cli.content.index.snapshot.sha.slice(0, 7)} · cloud`);
  });

  it('Q11: Purge with the Ask view hidden keeps a marker in workspaceState, so the view\'s next ready (also after a reload) shows the notice', async () => {
    await viewText();
    assert.equal(await receive({ type: 'ask', requestId: 'r-parity-hidden', question: exp.questions.answer }), undefined); // binds this database
    await vscode.commands.executeCommand('workbench.action.closeSidebar');
    const { result, shown } = await withUi(undefined, purge, 'Purge');
    assert.equal(result?.at(-1), dbFile, JSON.stringify(shown));
    assert.equal(api().workspaceState.get('cha.purgedNotice'), true);
    const text = await viewText();
    assert.ok(text.includes(PURGED), text);
    assert.equal(api().workspaceState.get('cha.purgedNotice'), undefined);
  });

  it('Q11b: with no latest result (as after a window reload), the marker alone makes the next ready show the notice', async () => {
    await vscode.commands.executeCommand('workbench.action.closeSidebar');
    const before = logText(api());
    const asking = receive({ type: 'ask', requestId: 'r-parity-cancelled', question: exp.questions.answer });
    await receive({ type: 'cancel', requestId: 'r-parity-cancelled' }); // while it runs, so latest is cleared
    await asking;
    await logCount(api(), 'event=ask_cancel', before, 1); // the cancel found it running (no answer is bound after the purge)
    await api().workspaceState.update('cha.purgedNotice', true);
    const text = await viewText();
    assert.ok(text.includes(PURGED), text);
    assert.equal(api().workspaceState.get('cha.purgedNotice'), undefined);
  });
});
