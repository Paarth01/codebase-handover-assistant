// CHA-89, handover packs in the editor (FR-46, FR-30, SEC-11; UC-05; TC-117, TC-124's pack pair, TC-85's M4 part, TC-129's
// pack part) in the history workspace, module root src, module owner (design D1). The replay describe repeats the recorder's
// chain (test/extension/record.mts: Generate, the reviewer's edit, Approve, Export) through the commands and compares it with
// the CLI's (FR-50); the record-mode describe covers the cloud controls on Generate (SEC-16, SEC-17).
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as vscode from 'vscode';
import { DRAFT_BANNER, packFileName, packsDir, type PackView } from '../../../src/core/pack';
import { API_KEY } from '../../../src/extension/state';
import { claimOn, quotable } from '../../fake-gemini';
import {
  expected, fakeGemini, fetchAttempts, filesUnder, freshSuite, GEMINI_HOST, holdGit, indexHistory, inputs, logCount, logText, messages,
  packDate, packHistory, parityRows, setEnv, sql, stub, withUi, workspaceDb, type FakeGeminiHandle,
} from '../helpers';

interface Expected {
  heads: { history: string };
  packs: { module: string; role: string; editSuffix: string; cli: { db: string; generated: { pack: PackView; file: string }; exported: string } };
}
type Made = { id: number; version: number; file: string } | undefined;

const generate = () => vscode.commands.executeCommand<Made>('cha.pack.generate');
const approve = () => vscode.commands.executeCommand<number | undefined>('cha.pack.approve');
const exportPack = () => vscode.commands.executeCommand<string | undefined>('cha.pack.export');
const purge = () => vscode.commands.executeCommand<string[] | undefined>('cha.purge');
const update = (key: string, value: unknown) => vscode.workspace.getConfiguration('cha').update(key, value, vscode.ConfigurationTarget.Global);
/** Reverts and closes every editor (no save prompt), as the last step of each describe and before a Purge (critique). */
const closeEditors = () => vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor')
  .then(() => vscode.commands.executeCommand('workbench.action.closeAllEditors'));
const NOT_DRAFT = 'Open a draft handover pack in the editor (CHA: Generate Handover Pack), then run CHA: Approve Handover Pack.';
const NOT_REVIEWED = 'No reviewed handover pack to export: approve a draft first (CHA: Approve Handover Pack). Drafts are never exported (SEC-11).';
const PACK_RUNNING = 'A handover pack or open-question command is running in this window: let it end, then purge.';
const OUTSIDE = "Export to a file outside CHA's storage folder.";

describe('Handover packs in the editor, replay (CHA-89; FR-46, FR-30, SEC-11, TC-117)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  let root = '';
  let dbFile = '';
  let storage = '';
  let status0 = '';
  let v1 = { id: 0, version: 0, file: '' };
  let approvedBytes = '';

  before(async () => {
    ({ root, dbFile } = await workspaceDb(api()));
    storage = api().globalStorageUri.fsPath;
  });

  const gitStatus = () => execFileSync('git', ['-C', root, 'status', '--porcelain', '--ignored', '--untracked-files=all'], { encoding: 'utf8' });
  const rows = () => sql(dbFile, (db) => db.prepare('SELECT id, version, status, markdown, reviewed_markdown, reviewed_at FROM packs ORDER BY id').all() as
    { id: number; version: number; status: string; markdown: string; reviewed_markdown: string | null; reviewed_at: number | null }[]);
  const show = async (file: string) => vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(file)), { preview: false });

  it('P1: not indexed, Generate shows "Repository not indexed", asks nothing and writes nothing (04 section 3.13.1)', async () => {
    status0 = gitStatus();
    const { result, shown } = await withUi('owner', generate);
    assert.equal(result, undefined);
    assert.deepEqual([shown.error, shown.warning, shown.picks, shown.modals], [['Repository not indexed'], [], [], []]);
    assert.equal(existsSync(packsDir(dbFile)), false);
  });

  it('P2 TC-117: Generate writes draft v1 into CHA storage (never the working tree) and opens it, the DRAFT banner first', async () => {
    const before = logText(api());
    v1 = (await packHistory(api()))!;
    assert.deepEqual([v1.id, v1.version], [1, 1]);
    assert.equal(relative(storage, v1.file), join(basename(packsDir(dbFile)), packFileName('owner', 1)));
    const doc = vscode.window.activeTextEditor!.document;
    assert.equal(relative(doc.uri.fsPath, v1.file), '');
    assert.ok(doc.lineAt(0).text.startsWith(DRAFT_BANNER), doc.lineAt(0).text);
    assert.equal(packDate(doc.getText()), packDate(readFileSync(exp.packs.cli.generated.file, 'utf8'))); // the CLI's draft (FR-50)
    assert.equal(gitStatus(), status0); // SEC-11: nothing written into the working tree
    assert.deepEqual(rows().map((r) => [r.id, r.status]), [[1, 'draft']]);
    assert.deepEqual(fetchAttempts(), []);
    await logCount(api(), 'event=pack action=generate pack=1 version=1', before, 1);
  });

  it('P3 TC-117, UC-05 7a: Export with only a draft is refused (pack_not_reviewed); no save dialog, nothing written', async () => {
    let dialogs = 0;
    const restore = stub('showSaveDialog', () => { dialogs++; return Promise.resolve(undefined); });
    try {
      const { result, shown } = await withUi('owner v1', exportPack);
      assert.deepEqual([result, shown.error, shown.picks, dialogs], [undefined, [NOT_REVIEWED], [], 0]);
    } finally {
      restore();
    }
  });

  it('P4 UC-05 6b: Approve with a working-tree file active is refused (not_pack_draft); no role prompt, the row stays a draft', async () => {
    await show(join(root, 'src/owner/OwnerService.java'));
    const box = inputs('KT lead');
    try {
      const { result, shown } = await withUi(undefined, approve);
      assert.deepEqual([result, shown.error, box.titles], [undefined, [NOT_DRAFT], []]);
    } finally {
      box.restore();
    }
    assert.deepEqual(rows().map((r) => r.status), ['draft']);
  });

  it('P5 FR-46, UC-05 6a: Approve saves an unsaved edit first; the role prompt dismissed, the edit stays and nothing is approved', async () => {
    const editor = await show(v1.file);
    const line = editor.document.lineAt(2); // `# Handover pack: owner`, as the recorder's edit
    assert.match(line.text, /^# Handover pack: /);
    assert.ok(await editor.edit((e) => e.insert(line.range.end, exp.packs.editSuffix)));
    assert.equal(editor.document.isDirty, true);
    const box = inputs(undefined);
    try {
      const { result, shown } = await withUi(undefined, approve);
      assert.deepEqual([result, shown.error, shown.warning, box.titles], [undefined, [], [], ['CHA: Approve Handover Pack']]);
    } finally {
      box.restore();
    }
    assert.equal(editor.document.isDirty, false);
    assert.ok(readFileSync(v1.file, 'utf8').includes(`# Handover pack: owner${exp.packs.editSuffix}\n`));
    assert.deepEqual(rows().map((r) => [r.status, r.reviewed_markdown]), [['draft', null]]);
  });

  it('P6 TC-117, FR-30: Approve stores the edited text as reviewed and replaces the banner in the open file with core\'s', async () => {
    const before = logText(api());
    const box = inputs(` ${exp.packs.role} `);
    let result: number | undefined;
    try {
      ({ result } = await withUi(undefined, approve));
    } finally {
      box.restore();
    }
    assert.equal(result, 1);
    const [row] = rows();
    assert.equal(row!.status, 'reviewed');
    assert.ok(row!.reviewed_markdown!.includes(`# Handover pack: owner${exp.packs.editSuffix}\n`));
    assert.ok(row!.markdown.startsWith(DRAFT_BANNER)); // the generated text is kept
    const doc = vscode.window.activeTextEditor!.document;
    assert.equal(relative(doc.uri.fsPath, v1.file), '');
    assert.equal(doc.isDirty, false);
    assert.equal(doc.getText(), row!.reviewed_markdown);
    approvedBytes = readFileSync(v1.file, 'utf8');
    assert.equal(approvedBytes, row!.reviewed_markdown);
    // The banner is core's (role, date, SHA), as the CLI's approval wrote it.
    const cli = sql(exp.packs.cli.db, (db) => db.prepare('SELECT reviewed_markdown AS m FROM packs WHERE id = 1').get() as { m: string }).m;
    assert.equal(packDate(doc.lineAt(0).text), packDate(cli.split('\n')[0]!));
    assert.ok(doc.lineAt(0).text.includes(`by ${exp.packs.role} on `) && doc.lineAt(0).text.includes(`\`${exp.heads.history}\``), doc.lineAt(0).text);
    await logCount(api(), 'event=pack action=approve pack=1', before, 1);
  });

  it('P7 FR-30: Approve again names its status; the reviewed text is never overwritten and no role is asked', async () => {
    const [was] = rows();
    const box = inputs('someone else');
    try {
      const { result, shown } = await withUi(undefined, approve);
      assert.deepEqual([result, shown.error, box.titles], [undefined,
        ['This handover pack is already reviewed: run CHA: Generate Handover Pack to start a new version.'], []]);
    } finally {
      box.restore();
    }
    assert.deepEqual(rows(), [was]);
  });

  it('P8 TC-124 pack pair (FR-50): every table equals the CLI\'s after the same Ask, Generate, edit and Approve', () => {
    assert.deepEqual(parityRows(dbFile), parityRows(exp.packs.cli.db)); // timestamps, author hashes and banner dates excluded
  });

  it('P9 TC-117: Export writes the reviewed text where the user picks, never over a file without confirmation, never into CHA storage', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cha-export-'));
    let target = vscode.Uri.file(join(dir, 'owner.md'));
    const dest = target.fsPath; // the dialog's path, as CHA receives it
    const defaults: (vscode.Uri | undefined)[] = [];
    const restore = stub('showSaveDialog', (o?: vscode.SaveDialogOptions) => { defaults.push(o?.defaultUri); return Promise.resolve(target); });
    try {
      const first = await withUi('owner v1', exportPack);
      assert.deepEqual([first.result, first.shown.picks, first.shown.error, first.shown.modals], [dest, [['owner v1']], [], []]);
      assert.deepEqual(first.shown.info, [`CHA: exported owner v1 to ${dest}.`]);
      assert.equal(readFileSync(dest, 'utf8'), rows()[0]!.reviewed_markdown);
      assert.equal(packDate(readFileSync(dest, 'utf8')), packDate(exp.packs.cli.exported)); // the CLI's export (FR-50)
      assert.equal(relative(defaults[0]!.fsPath, join(homedir(), packFileName('owner', 1))), ''); // offered in the home folder, never the working tree
      writeFileSync(dest, 'x');
      const kept = await withUi('owner v1', exportPack); // the replace modal dismissed
      assert.deepEqual([kept.result, kept.shown.modals.map((m) => [m.message, m.detail])], [undefined, [['Replace owner.md?', dest]]]);
      assert.equal(readFileSync(dest, 'utf8'), 'x');
      const replaced = await withUi('owner v1', exportPack, 'Replace');
      assert.equal(replaced.result, dest);
      assert.equal(readFileSync(dest, 'utf8'), rows()[0]!.reviewed_markdown);
      target = vscode.Uri.file(join(packsDir(dbFile), 'export.md'));
      const refused = await withUi('owner v1', exportPack);
      assert.deepEqual([refused.result, refused.shown.error], [undefined, ["Export to a file outside CHA's storage folder."]]);
      assert.equal(existsSync(target.fsPath), false);
    } finally {
      restore();
      rmSync(dir, { recursive: true, force: true });
    }
    assert.equal(gitStatus(), status0);
  });

  it('P9b SEC-11: Export through a link into CHA storage is refused (a folder link to it, a file link into it); nothing is written there', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cha-export-'));
    const folderLink = join(dir, 'to-storage');
    symlinkSync(packsDir(dbFile), folderLink, 'junction'); // no privilege needed on Windows; a plain folder link elsewhere
    let target = vscode.Uri.file(join(folderLink, 'export.md')); // a new file: its nearest existing ancestor is the link
    const restore = stub('showSaveDialog', () => Promise.resolve(target));
    try {
      const refused = await withUi('owner v1', exportPack);
      assert.deepEqual([refused.result, refused.shown.error], [undefined, [OUTSIDE]]);
      assert.equal(existsSync(join(packsDir(dbFile), 'export.md')), false);
      const fileLink = join(dir, 'linked.md'); // an existing destination that is itself a link to the draft file
      try {
        symlinkSync(v1.file, fileLink, 'file');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EPERM') throw e;
        console.log('P9b: no symlink privilege on this machine; the file-link case runs on the Linux runner');
        return;
      }
      target = vscode.Uri.file(fileLink);
      const replaced = await withUi('owner v1', exportPack, 'Replace');
      assert.deepEqual([replaced.result, replaced.shown.error, replaced.shown.modals], [undefined, [OUTSIDE], []]);
    } finally {
      restore();
      unlinkSync(folderLink); // the link only, never the folder it points to
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('P9c SEC-11: a version superseded while the save dialog or the Replace modal is open is not exported; nothing is written', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cha-export-'));
    const dest = join(dir, 'owner.md');
    const supersede = (on: boolean) => sql(dbFile, (db) => db.prepare('UPDATE packs SET status = ? WHERE id = 1').run(on ? 'superseded' : 'reviewed'), true);
    let restore = stub('showSaveDialog', () => { supersede(true); return Promise.resolve(vscode.Uri.file(dest)); });
    try {
      const dialog = await withUi('owner v1', exportPack);
      assert.equal(dialog.result, undefined);
      assert.match(dialog.shown.error.join('\n'), /^Pack 1 is superseded: only a reviewed version can be exported \(SEC-11\)\./);
      assert.equal(existsSync(dest), false);
      supersede(false);
      writeFileSync(dest, 'x');
      restore();
      restore = stub('showSaveDialog', () => Promise.resolve(vscode.Uri.file(dest)));
      const modal = await withUi('owner v1', () => { // Replace chosen while v1 is superseded elsewhere
        const undo = stub('showWarningMessage', () => { supersede(true); return Promise.resolve('Replace'); });
        return exportPack().then((r) => { undo(); return r; }, (e: unknown) => { undo(); throw e; });
      });
      assert.equal(modal.result, undefined);
      assert.match(modal.shown.error.join('\n'), /^Pack 1 is superseded: /);
      assert.equal(readFileSync(dest, 'utf8'), 'x');
    } finally {
      restore();
      supersede(false);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('P10 FR-30, TC-59 (extension half): a new Generate opens draft v2; v1 stays reviewed, its file unchanged; Export lists v1 only', async () => {
    const { result, shown } = await withUi('owner', generate);
    assert.deepEqual([result?.id, result?.version, shown.warning, shown.error], [2, 2, [], []]);
    assert.equal(relative(vscode.window.activeTextEditor!.document.uri.fsPath, result!.file), '');
    assert.ok(vscode.window.activeTextEditor!.document.lineAt(0).text.startsWith(DRAFT_BANNER));
    assert.equal(readFileSync(v1.file, 'utf8'), approvedBytes);
    assert.deepEqual(rows().map((r) => [r.id, r.status]), [[1, 'reviewed'], [2, 'draft']]);
    const listed = await withUi(undefined, exportPack); // the pick dismissed
    assert.deepEqual([listed.result, listed.shown.picks], [undefined, [['owner v1']]]);
  });

  it('P10b P13 (G6): a stale file holding the next version\'s name is never overwritten; a warning, nothing opens, the draft row is kept', async () => {
    const stale = join(packsDir(dbFile), packFileName('owner', 3));
    writeFileSync(stale, 'x');
    const active = vscode.window.activeTextEditor!.document.uri.fsPath;
    const { result, shown } = await withUi('owner', generate);
    assert.equal(result, undefined);
    assert.deepEqual(shown.error, []);
    assert.equal(shown.warning.length, 1);
    assert.ok(shown.warning[0]!.startsWith('Pack 3 (v3) is stored, but ') && shown.warning[0]!.includes('already exists and is never overwritten'),
      shown.warning[0]);
    assert.equal(readFileSync(stale, 'utf8'), 'x');
    assert.equal(vscode.window.activeTextEditor!.document.uri.fsPath, active);
    assert.deepEqual(rows().map((r) => [r.id, r.status]), [[1, 'reviewed'], [2, 'draft'], [3, 'draft']]);
  });

  it('P11 D5: Purge while Generate runs is refused (pack_running), before any modal; Generate then writes v4', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let reached = false;
    const restore = stub('withProgress', ((_o: unknown, task: (p: unknown, t: vscode.CancellationToken) => Thenable<unknown>) => {
      reached = true;
      return gate.then(() => task({ report: () => undefined }, new vscode.CancellationTokenSource().token));
    }) as never);
    let generating: ReturnType<typeof withUi<Made>> | undefined;
    try {
      generating = withUi('owner', generate);
      for (let i = 0; i < 200 && !reached; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(reached, 'Generate never reached its progress notification');
      const { result, shown } = await withUi(undefined, purge, 'Purge');
      assert.deepEqual([result, shown.warning, shown.modals, shown.error], [undefined, [PACK_RUNNING], [], []]);
    } finally {
      release();
      restore();
    }
    assert.equal((await generating).result?.version, 4);
    assert.ok(existsSync(dbFile));
  });

  it('P11b FR-46, UC-05 step 6: Approve from a draft\'s editor title (its URI) approves that draft, not the active one; a URI not open is refused', async () => {
    const [v2, v3, v4] = [2, 3, 4].map((v) => vscode.Uri.file(join(packsDir(dbFile), packFileName('owner', v))));
    assert.equal(relative(vscode.window.activeTextEditor!.document.uri.fsPath, v4!.fsPath), '');
    assert.ok(vscode.workspace.textDocuments.some((d) => d.uri.toString() === v2!.toString())); // its tab, open since P10
    const approveUri = (uri: vscode.Uri) => vscode.commands.executeCommand<number | undefined>('cha.pack.approve', uri);
    const box = inputs(exp.packs.role);
    try {
      const notOpen = await withUi(undefined, () => approveUri(v3!));
      assert.deepEqual([notOpen.result, notOpen.shown.error, box.titles], [undefined, [NOT_DRAFT], []]);
      const { result, shown } = await withUi(undefined, () => approveUri(v2!));
      assert.deepEqual([result, shown.error, box.titles], [2, [], ['CHA: Approve Handover Pack']]);
    } finally {
      box.restore();
    }
    assert.deepEqual(rows().map((r) => [r.version, r.status]), [[1, 'superseded'], [2, 'reviewed'], [3, 'draft'], [4, 'draft']]);
  });

  it('P12 TC-85 (M4), SEC-09: Purge removes the pack folder with the database; not indexed; the Open Questions tree is empty', async () => {
    // No pack tab open over the folder (critique; Windows with a tab open is a manual check). Their documents are not waited
    // for: VS Code 1.151.1 keeps each openTextDocument's model for 3 minutes, so they stay in workspace.textDocuments that long
    // (measured: 180 s after the tabs closed).
    await closeEditors();
    const { result, shown } = await withUi(undefined, purge, 'Purge');
    assert.ok(shown.modals[0]?.detail?.includes(packsDir(dbFile)), JSON.stringify(shown));
    assert.equal(result?.[0], packsDir(dbFile), JSON.stringify(shown));
    assert.equal(result?.at(-1), dbFile);
    assert.deepEqual([existsSync(packsDir(dbFile)), existsSync(dbFile), shown.error, shown.warning], [false, false, [], []]);
    assert.equal(api().status.text, 'CHA: not indexed · cloud');
    assert.deepEqual(await api().questions.provider.getChildren(), []);
    assert.equal(gitStatus(), status0);
  });
});

const SEND = 'Send to Gemini';
const BLOCKED = 'Cloud providers are blocked for this workspace. No local provider is available in this build (SEC-02 not built).';
const BLOCKED_RUN = 'Cloud providers are now blocked for this workspace (cha.blockCloudProviders): CHA stopped its running Index, Ask or pack '
  + 'generation and sends nothing more. A request already sent cannot be recalled.';
const DECLINED = 'Data-egress notice not accepted.';
const MODEL_RUNNING = 'An Ask or handover pack with other model settings is running in this window: try again when it ends.';
const SLOW = (url: string) => url.includes(':generateContent');
/** The summary's scripted reply: one verified claim on the first excerpt shown (synthetic). */
const packReply = (prompt: string) => JSON.stringify({ not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'Owner records.')] });

describe('Generate Handover Pack in record mode (CHA-89; SEC-16, SEC-17, TC-129 pack part)', () => {
  const api = freshSuite();
  const KEY = `cha-test-key-${randomUUID()}`;
  let dbFile = '';
  let cassettes = '';
  let fake: FakeGeminiHandle | undefined;
  let undoEnv = () => {};

  before(async () => {
    ({ dbFile } = await workspaceDb(api()));
    await indexHistory(); // in replay, so the record-mode Generate is the first cloud call (the notice is asked)
    cassettes = mkdtempSync(join(tmpdir(), 'cha-pack-'));
    const restore = stub('showInputBox', () => Promise.resolve(KEY));
    await messages(() => vscode.commands.executeCommand('cha.apiKey.set')).finally(restore);
    undoEnv = setEnv({ CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: cassettes });
    fake = fakeGemini({ generate: packReply });
  });
  after(async () => {
    fake?.restore();
    undoEnv();
    await api().secrets.delete(API_KEY);
    rmSync(cassettes, { recursive: true, force: true });
  });

  const calls = () => fake!.calls;
  const count = (table: string) => sql(dbFile, (db) => (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n);
  const noticeAt = () => sql(dbFile, (db) => (db.prepare('SELECT max(cloud_notice_at) AS t FROM repos').get() as { t: number | null }).t);

  it('R1 TC-121 (a), SEC-16a: blocked, Generate warns with the block before the module pick or notice; no request, no row', async () => {
    await update('blockCloudProviders', true);
    try {
      const n = calls().length;
      const { result, shown } = await withUi('owner', generate, SEND);
      assert.deepEqual([result, shown.warning, shown.error, shown.picks, shown.modals], [undefined, [BLOCKED], [], [], []]);
      assert.deepEqual([calls().length, count('packs'), count('qa_log')], [n, 0, 0]);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('R2 SEC-16c: the notice declined, nothing is sent or stored', async () => {
    const n = calls().length;
    const { result, shown } = await withUi('owner', generate); // the modal dismissed
    assert.deepEqual([result, shown.warning, shown.error, shown.picks, shown.modals.length], [undefined, [DECLINED], [], [['owner', 'vet', '(root)']], 1]);
    assert.deepEqual([calls().length, count('packs'), count('qa_log'), noticeAt()], [n, 0, 0, null]);
  });

  it('R3 TC-129 (pack part), SEC-17: accepted, v1 is written; requests to Gemini only, the key in the header only and in no file', async () => {
    const before = logText(api());
    const n = calls().length;
    const { result, shown } = await withUi('owner', generate, SEND);
    assert.deepEqual([result?.version, shown.warning, shown.error, shown.modals.length], [1, [], [], 1]);
    await logCount(api(), 'event=pack action=generate', before, 1); // the log file holds it: the flush barrier for the search
    const sent = calls().slice(n);
    assert.ok(sent.some((c) => SLOW(c.url)));
    assert.deepEqual(sent.filter((c) => !c.url.startsWith(GEMINI_HOST) || c.key !== KEY).map((c) => c.url), []);
    assert.deepEqual(sent.filter((c) => c.url.includes(KEY) || c.body.includes(KEY)).map((c) => c.url), []);
    assert.deepEqual(fetchAttempts(), []);
    assert.notEqual(noticeAt(), null);
    const tapes = filesUnder(cassettes).map(([f, t]): [string, string] => [f, f.endsWith('.gz') ? gunzipSync(readFileSync(f)).toString('latin1') : t]);
    const packFiles = filesUnder(packsDir(dbFile));
    assert.equal(packFiles.length, 1); // positive control: the pack file is searched
    for (const [where, t] of [...filesUnder(api().globalStorageUri.fsPath), ...tapes, ...filesUnder(api().logUri.fsPath)]) {
      assert.ok(!t.includes(KEY), `the key is in ${where}`);
    }
  });

  it('R4 SEC-16a: the block switched on while Generate awaits the commit check aborts it before any generation request', async () => {
    const sha = expected<Expected>().heads.history;
    const held = holdGit((args) => args.some((a) => a.startsWith(sha)));
    const [n, packs] = [calls().length, count('packs')];
    const before = logText(api());
    let generating: ReturnType<typeof withUi<Made>> | undefined;
    try {
      generating = withUi('owner', generate, SEND);
      await held.reached();
      await update('blockCloudProviders', true);
      await logCount(api(), 'event=block action=abort index=false ask=false pack=true', before, 1); // aborted while held
    } finally {
      held.release();
    }
    try {
      const { result, shown } = await generating;
      assert.deepEqual([result, shown.warning, shown.error], [undefined, [BLOCKED_RUN], []]);
      assert.deepEqual([calls().length, count('packs')], [n, packs]);
    } finally {
      await update('blockCloudProviders', undefined);
    }
  });

  it('R4b R1: an Ask and a Generate with other model settings never run together, in either order; with the same settings they do', async () => {
    const before = logText(api());
    const packs = count('packs');
    const ask = (requestId: string) => api().askView.receive({ type: 'ask', requestId, question: 'Who maintains the owner module?' });
    const other = () => update('generationModel', 'cha-test-other-generation');
    const generations = (h: FakeGeminiHandle) => h.calls.filter((c) => SLOW(c.url)).length;
    // An Ask in flight (its generation request held): a Generate with another generation model is refused before any request.
    let slow = fakeGemini({ generate: packReply, hold: SLOW });
    try {
      const asking = ask('r-r1-ask');
      await slow.reached();
      await other();
      try {
        const refused = await withUi('owner', generate, SEND);
        assert.deepEqual([refused.result, refused.shown.warning, refused.shown.error], [undefined, [MODEL_RUNNING], []]);
        assert.equal(generations(slow), 1); // the Ask's only
      } finally {
        await update('generationModel', undefined);
      }
      slow.release();
      assert.equal(await asking, undefined);
    } finally {
      slow.restore();
    }
    // A Generate in flight: an Ask with another generation model is refused; one with the same settings runs alongside.
    slow = fakeGemini({ generate: packReply, hold: SLOW });
    try {
      const generating = withUi('owner', generate, SEND);
      await slow.reached();
      await other();
      try {
        assert.equal(await ask('r-r1-other'), undefined);
      } finally {
        await update('generationModel', undefined);
      }
      await logCount(api(), 'code=model_running', before, 2);
      assert.equal(generations(slow), 1);
      const same = ask('r-r1-same');
      for (let i = 0; i < 200 && generations(slow) < 2; i++) await new Promise((r) => setTimeout(r, 50));
      assert.equal(generations(slow), 2); // the Ask's generation request was sent while the Generate's is held
      await update('blockCloudProviders', true); // stops both, so no pack row or file is written
      assert.deepEqual((await generating).shown.warning, [BLOCKED_RUN]);
      await same;
    } finally {
      slow.restore();
      await update('blockCloudProviders', undefined);
    }
    assert.equal(count('packs'), packs);
  });

  it('R5 a second Generate is refused while one runs; the block then stops the running one: no row, no file, the qa_log row cancelled', async () => {
    const slow = fakeGemini({ generate: packReply, hold: SLOW });
    const packs = count('packs');
    try {
      const first = withUi('owner', generate, SEND);
      await slow.reached();
      const second = await withUi('owner', generate, SEND);
      assert.deepEqual([second.result, second.shown.warning, second.shown.picks],
        [undefined, ['A handover pack is already being generated in this window: wait for it to end.'], []]);
      await update('blockCloudProviders', true);
      const { result, shown } = await first;
      assert.deepEqual([result, shown.warning, shown.error], [undefined, [BLOCKED_RUN], []]);
      assert.equal(slow.calls.filter((c) => SLOW(c.url)).length, 1); // the held request only
    } finally {
      slow.restore();
      await update('blockCloudProviders', undefined);
    }
    assert.equal(count('packs'), packs);
    assert.equal(filesUnder(packsDir(dbFile)).length, 1); // v1's only
    const last = sql(dbFile, (db) => ({ ...db.prepare('SELECT mode, error FROM qa_log ORDER BY id DESC LIMIT 1').get() }));
    assert.deepEqual(last, { mode: 'pack', error: 'cancelled' });
    await closeEditors(); // the last test: no pack tab open when freshSuite removes the storage folder
  });
});
