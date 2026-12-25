// CHA-89, handover packs in the editor (FR-46, FR-30, SEC-11; UC-05; 04 sections 3.13.9 and 6.4): CHA: Generate, Approve and
// Export Handover Pack, each the same core call as `cha pack` (FR-50). The extension never builds pack Markdown: core writes the
// draft into <globalStorageUri>/<repoKey>.packs/ (never the working tree), and core's approve returns the reviewed text, which
// is written back only to the draft's own file. Registration starts no process and opens no database (NFR-16).
import { existsSync, lstatSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import * as vscode from 'vscode';
import type { Database } from '../core/store';
import { acceptEgress, cloudBlocked, currentRepo, log, modelMode, readSettings, recheckDue, report, startModel } from './host';
import { pickText, plain } from './state';

let busy = 0; // pack and question commands running in this window, from their start to their end
/** Purge refuses (pack_running) while a pack or question command runs in this window (D5). */
export const packBusy = (): boolean => busy > 0;

/**
 * Runs one pack or question command, so CHA: Purge Index in this window cannot fall between its database work and its file
 * write, or between a question's prompts and its UPDATE (D5).
 * ponytail: another window or a CLI is not seen; pack commands take no <db>.lock (P15), as Ask takes none. On Windows their
 * open handle makes that purge fail (purge_incomplete); on POSIX a pack file written after it stays in a .packs folder with no
 * database until the next Index and Purge.
 */
export async function packCommand<T>(fn: () => Promise<T>): Promise<T> {
  busy++;
  try {
    return await fn();
  } finally {
    busy--;
  }
}

let running: AbortController | undefined; // this window's Generate, published at its start (as Ask's inflight)

/** deactivate() and the block switched on (SEC-16a): aborts a running Generate, which then sends nothing more. Whether one ran. */
export function abortPack(): boolean {
  if (!running || running.signal.aborted) return false;
  running.abort();
  return true;
}

const inside = (p: string, dir: string) => {
  const r = relative(dir, p);
  return r === '' || (r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r));
};
/** `p` through every link: its real path, or for a path that does not exist (a new file) its nearest existing ancestor's. */
function realPath(p: string): string {
  try {
    return realpathSync.native(p);
  } catch {
    const up = dirname(p);
    return up === p ? p : join(realPath(up), basename(p));
  }
}
/**
 * SEC-11 (D3): whether an export to `p` lands in CHA's storage folder through any link, a link that is itself the destination
 * included; a dangling link, whose target realpath cannot show, counts as inside.
 * ponytail: checked right before each write, not atomically with it (a link swapped in between is not seen).
 */
const intoStorage = (p: string, storage: string): boolean =>
  (lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink() === true && !existsSync(p)) || inside(realPath(p), realPath(storage));
const day = (ms: number | null) => new Date(ms ?? 0).toISOString().slice(0, 10);
type Store = typeof import('../core/store');
/** Opens the database, runs fn and closes it: no handle outlives a prompt here (E6). */
function inDb<T>(store: Store, dbFile: string, fn: (db: Database) => T): T {
  const db = store.open(dbFile, { create: false });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/**
 * CHA: Generate Handover Pack (FR-27, FR-46): Ask's checks in Ask's order (askView.ts) around a module pick, then core's
 * generate under a cancellable progress notification (D12). One per window: a second is refused (pack_running). Its
 * AbortController is published first, so the block (stopCloudRuns) and deactivate() abort it from any await on; the block is
 * read again after the notice and once more after the model start, right before the run (SEC-16a). Returns the draft (tests).
 */
async function generatePack(refresh: () => void): Promise<{ id: number; version: number; file: string } | undefined> {
  const controller = running ? undefined : new AbortController();
  if (controller) running = controller;
  let db: Database | undefined;
  let release: (() => void) | undefined;
  try {
    const [config, store, redact, git, pack, { riskReport }] = await Promise.all([import('../core/config.js'), import('../core/store.js'),
      import('../core/redact.js'), import('../core/git.js'), import('../core/pack.js'), import('../core/analysis.js')]);
    if (!controller) throw new config.ChaError('conflict', 'pack_running', 'A handover pack is already being generated in this window: wait for it to end.');
    const alive = () => { // aborted at an await (the block's warning, or deactivate): nothing more is shown or sent
      if (controller.signal.aborted) throw new config.ChaError('cancelled', 'cancelled', 'Pack generation was cancelled.');
    };
    const cfg = config.parseConfig(readSettings()); // a settings error asks nothing (TC-123)
    const repo = await currentRepo();
    const { mode } = await modelMode(); // a bad CHA_LLM_MODE or cassette folder, before any prompt
    alive();
    db = store.open(repo.dbFile, { create: false });
    const snapshot = store.pickSnapshot(db, cfg); // DD-15
    store.requireAnalysed(snapshot);
    const gateNow = (accepted = true) => {
      const policy = redact.policyFor({ ...cfg, blockCloud: cloudBlocked() }, snapshot.visibility, accepted);
      redact.gate(policy);
      return policy;
    };
    gateNow(); // SEC-16a, SEC-01: a blocked workspace is not asked for a module
    const pick = await vscode.window.showQuickPick(riskReport(db, snapshot).modules.map((m) => ({
      label: pickText(m.module), description: `${m.files} source files · ${m.knowledge_islands} knowledge islands`, module: m.module,
    })), { title: 'CHA: Generate Handover Pack', placeHolder: 'Module for the handover pack', ignoreFocusOut: true });
    alive();
    if (!pick) return undefined;
    pack.checkGenerate(db, snapshot, pick.module, { dbFile: repo.dbFile }); // unknown_module, P11: before the notice
    gateNow();
    const notice = mode !== 'replay' && store.noticeAcceptedAt(db) === null; // SEC-16c; replay sends nothing
    const accepted = !notice || await acceptEgress(cfg, snapshot.repo_root);
    alive();
    gateNow(accepted); // declined: notice_not_accepted, before any row or request
    if (notice) store.acceptNotice(db);
    await git.resolveCommit(snapshot.repo_root, snapshot.sha); // D18: the validator reads cited lines at the SHA
    alive();
    release = await startModel(cfg, controller.signal); // R1, last: refused while an index or an Ask runs with other settings
    alive();
    const policy = gateNow(accepted); // after the last await: from here on stopCloudRuns aborts the run instead
    const r = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'CHA: Generating a handover pack', cancellable: true }, // no repository text
      async (_p, token) => {
        const stop = token.onCancellationRequested(() => controller.abort());
        try {
          return await pack.generate(db!, snapshot, pick.module, { dbFile: repo.dbFile, config: cfg, policy, root: snapshot.repo_root, signal: controller.signal });
        } finally {
          stop.dispose();
        }
      });
    db.close();
    db = undefined;
    log(`event=pack action=generate pack=${r.pack.id} version=${r.pack.version}`); // IDs only, never the module name (04 section 9)
    recheckDue(snapshot.sha); // H6, as an Ask's answer: HEAD has left the snapshot's commit, so the hook rechecks this pack too
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(r.file)), { preview: false });
    void vscode.window.showInformationMessage(`CHA: draft v${r.pack.version} of the ${plain(r.pack.module)} handover pack. Review and edit it, `
      + 'save, then run CHA: Approve Handover Pack.');
    return { id: r.pack.id, version: r.pack.version, file: r.file };
  } finally {
    if (controller && running === controller) running = undefined;
    release?.();
    db?.close();
    refresh(); // new questions (FR-28), also after a failure past the commit (pack_file_exists, pack_write_failed)
  }
}

/**
 * UC-05 6b: the draft's database from the document's own place, exactly <storage>/<16 hex>.packs/<name>: Approve works on the
 * draft of any repository indexed here, whichever folder is picked; anything else is not a draft.
 */
function draftTarget(storage: string, uri: vscode.Uri): { dbFile: string; name: string } | undefined {
  const parts = uri.scheme === 'file' ? relative(storage, uri.fsPath).split(sep) : [];
  return parts.length === 2 && /^[0-9a-f]{16}\.packs$/.test(parts[0]!)
    ? { dbFile: join(storage, parts[0]!.replace(/\.packs$/, '.sqlite')), name: parts[1]! } : undefined;
}

/**
 * CHA: Approve Handover Pack (FR-30, FR-46; UC-05 steps 5-6): the draft whose editor title button was clicked (`uri`, which
 * need not be the active editor), else the active draft, saved first (07:619), the reviewer role asked, then core's approve on
 * the saved text (the same call as `cha pack --approve`), whose reviewed text replaces the document and is saved (D4). A role
 * dismissed leaves the saved edits in the draft (UC-05 6a). Returns the pack ID (tests).
 * ponytail: edits made to the file after approval are not stored, and Export copies the approved text; refusing to save a
 * reviewed file is the upgrade path.
 */
async function approvePack(storage: string, uri?: vscode.Uri): Promise<number | undefined> {
  const [{ ChaError }, store, pack] = await Promise.all([import('../core/config.js'), import('../core/store.js'), import('../core/pack.js')]);
  const doc = uri ? vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString()) : vscode.window.activeTextEditor?.document;
  const target = doc && draftTarget(storage, doc.uri);
  const notDraft = () => new ChaError('invalid', 'not_pack_draft',
    'Open a draft handover pack in the editor (CHA: Generate Handover Pack), then run CHA: Approve Handover Pack.');
  if (!doc || !target) throw notDraft();
  const row = inDb(store, target.dbFile, (db) => pack.listPacks(db).find((p) => pack.packFileName(p.module, p.version) === target.name));
  if (!row) throw notDraft();
  if (row.status !== 'draft') {
    throw new ChaError('invalid', 'pack_not_draft', `This handover pack is already ${row.status}: run CHA: Generate Handover Pack to start a new version.`);
  }
  const save = async () => {
    if (doc.isClosed) throw new ChaError('conflict', 'pack_not_saved', 'The draft was closed, so nothing was approved.');
    if (doc.isDirty && !(await doc.save())) throw new ChaError('conflict', 'pack_not_saved', 'The draft could not be saved, so nothing was approved.');
  };
  await save();
  const role = (await vscode.window.showInputBox({
    title: 'CHA: Approve Handover Pack', prompt: 'Reviewer role, for example KT lead (a role, not a name)', ignoreFocusOut: true,
    validateInput: (v) => (v.trim() ? undefined : 'Enter the reviewer role.'),
  }))?.trim();
  if (!role) return undefined;
  await save(); // edited or closed while the prompt was open
  const text = doc.getText();
  const { reviewedMarkdown } = inDb(store, target.dbFile, (db) => pack.approve(db, row.id, text, role)); // re-checks the status
  log(`event=pack action=approve pack=${row.id}`);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(doc.positionAt(0), doc.positionAt(text.length)), reviewedMarkdown);
  if (!(await vscode.workspace.applyEdit(edit)) || !(await doc.save())) {
    throw new ChaError('conflict', 'pack_not_saved', 'Approved and stored, but the open file could not be updated: CHA: Export Handover Pack copies the reviewed text.');
  }
  void vscode.window.showInformationMessage(`CHA: ${plain(row.module)} v${row.version} approved as reviewed by ${plain(role)}. `
    + 'CHA: Export Handover Pack can now copy it.');
  return row.id;
}

/**
 * CHA: Export Handover Pack (FR-46, SEC-11; D2, D3): a reviewed version of the current repository, picked (drafts are never
 * listed), its text from core's exportReviewed (the same call as `cha pack --export`), written where the user saves it,
 * outside CHA's storage folder through any link (a stray file there makes Purge refuse the folder), never over a file without
 * CHA's own confirmation. The text and the destination are checked again right before each write, after the dialog and after
 * Replace: a version superseded meanwhile (another window, the CLI) is refused (SEC-11). Returns the written path (tests).
 * ponytail: a native save dialog asks about replacing too, so a replace is confirmed twice (manual check, 04 section 8.8).
 */
async function exportPack(storage: string): Promise<string | undefined> {
  const [{ ChaError }, store, pack] = await Promise.all([import('../core/config.js'), import('../core/store.js'), import('../core/pack.js')]);
  const repo = await currentRepo();
  const reviewed = inDb(store, repo.dbFile, (db) => pack.listPacks(db, 'reviewed'));
  if (reviewed.length === 0) {
    throw new ChaError('invalid', 'pack_not_reviewed',
      'No reviewed handover pack to export: approve a draft first (CHA: Approve Handover Pack). Drafts are never exported (SEC-11).');
  }
  const pick = await vscode.window.showQuickPick(reviewed.map((p) => ({
    label: pickText(`${p.module} v${p.version}`), description: pickText(`reviewed by ${p.reviewer_role ?? ''} on ${day(p.reviewed_at)}`), id: p.id,
  })), { title: 'CHA: Export Handover Pack', placeHolder: 'Reviewed version to export', ignoreFocusOut: true });
  if (!pick) return undefined;
  const reviewedText = () => inDb(store, repo.dbFile, (db) => pack.exportReviewed(db, pick.id)); // refuses one superseded meanwhile
  const { pack: row } = reviewedText();
  const dest = await vscode.window.showSaveDialog({
    title: 'CHA: Export Handover Pack', saveLabel: 'Export', filters: { Markdown: ['md'] },
    defaultUri: vscode.Uri.file(join(homedir(), pack.packFileName(row.module, row.version))),
  });
  if (!dest) return undefined;
  const p = dest.fsPath;
  const write = (flag: 'w' | 'wx') => { // after every prompt: the destination and the version again
    if (dest.scheme !== 'file' || intoStorage(p, storage)) throw new ChaError('invalid', 'bad_destination', "Export to a file outside CHA's storage folder.");
    writeFileSync(p, reviewedText().markdown, { flag });
  };
  try {
    write('wx'); // never overwrites (07:619)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    const replace = await vscode.window.showWarningMessage(`Replace ${plain(basename(p))}?`, { modal: true, detail: plain(p) }, 'Replace');
    if (replace !== 'Replace') return undefined;
    write('w');
  }
  log(`event=pack action=export pack=${row.id}`);
  void vscode.window.showInformationMessage(`CHA: exported ${plain(pick.label)} to ${plain(p)}.`); // a module name is repository text (SEC-15)
  return p;
}

/**
 * Registered by activate() with the Open Questions tree's refresh: the three commands, each inside packCommand.
 * ponytail: a pack tab left open after Purge shows its file deleted; saving it writes that one file into a .packs folder with
 * no database, which the next Index and Purge remove (D6). Closing CHA's pack tabs in Purge is the upgrade path.
 */
export function registerPacks(context: vscode.ExtensionContext, refreshQuestions: () => void): vscode.Disposable {
  const run = <T>(fn: () => Promise<T>) => packCommand(async () => {
    try {
      return await fn();
    } catch (e) {
      // cancelled shows nothing; pack_file_exists and pack_write_failed (P13) as warnings, opening nothing.
      // ponytail: their draft row has no file, so Approve cannot reach it; `cha pack --show <id>` prints it, and the next
      // Generate makes the next version.
      report(e);
      return undefined;
    }
  });
  const storage = () => context.globalStorageUri.fsPath;
  return vscode.Disposable.from(
    vscode.commands.registerCommand('cha.pack.generate', () => run(() => generatePack(refreshQuestions))),
    // From the editor title, VS Code passes the clicked editor's URI (PX-1); from the palette, nothing.
    vscode.commands.registerCommand('cha.pack.approve', (arg?: unknown) => run(() => approvePack(storage(), arg instanceof vscode.Uri ? arg : undefined))),
    vscode.commands.registerCommand('cha.pack.export', () => run(() => exportPack(storage()))),
  );
}
