import * as vscode from 'vscode';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { RepoRow, Visibility } from '../core/store';
import { abortAsk, askViewApi, postStatus, registerAskView, type AskViewApi } from './askView';
import { ASK_RUNNING, askConflict, currentRepo, indexingPct, initHost, log, modelMode, pickedFolder, prepareModel, readSettings, readStatus,
  report, setIndexing, userMessage } from './host';
import { refreshRisk, registerRiskView, riskViewApi, type RiskViewApi } from './riskView';
import { API_KEY, getOrCreateSalt, keyFromInput, STATUS_MENU, statusText, statusTooltip } from './state';

// Must-feature commands as W0 stubs (07 CHA-71). Should-feature commands are contributed when built (07 section 11.2).
const STUB_COMMANDS = ['cha.provider.switch', 'cha.purge'];

const emptyTree: vscode.TreeDataProvider<vscode.TreeItem> = {
  getChildren: () => [],
  getTreeItem: (item) => item,
};

/** What activate() returns in Test mode only (04 section 3.13.1; E8). Feature tracks add their handles here. */
export interface TestApi {
  globalStorageUri: vscode.Uri;
  logUri: vscode.Uri; // the CHA Output channel's file is <logUri>/CHA.log
  askView: AskViewApi;
  risk: RiskViewApi;
  status: vscode.StatusBarItem;
  refreshStatus(): Promise<void>;
  secrets: vscode.SecretStorage;
}

let status: vscode.StatusBarItem | undefined;
let statusQueue = Promise.resolve();

/**
 * FR-45 (E9): reads the state and renders the status bar item and the Ask view's state line from that one read (S13). Calls
 * run one after another, so the last call's state is the one shown and a caller that awaits sees its own result. The item is
 * hidden when there is no repository (S12).
 */
function refreshStatus(): Promise<void> {
  statusQueue = statusQueue.then(async () => {
    try {
      const s = await readStatus();
      if (status && s.index.kind === 'no_repo') status.hide();
      else if (status) {
        status.text = statusText(s);
        status.tooltip = statusTooltip(s); // a plain string: never the key, which Status cannot hold
        status.show();
      }
      await postStatus(s); // posted in the same turn as the item is set, before any later refresh's post
    } catch (e) {
      userMessage(e); // the Output line only: a refresh runs on every settings or secret change, so it never pops up
    }
  });
  return statusQueue;
}

/** UC-01 step 2 (SEC-01, DD-17): asked on the first index of a repository only; dismissing it declares nothing. */
async function pickVisibility(): Promise<Visibility | undefined> {
  const pick = await vscode.window.showQuickPick([
    { label: 'public', detail: 'Publicly available code. Redacted excerpts may go to the Gemini unpaid tier.' },
    { label: 'private', detail: 'Private or client code. Needs cha.gemini.tier set to paid (SEC-01).' },
  ], { title: 'CHA: Repository visibility', placeHolder: 'Declared once per repository; purge the index to change it', ignoreFocusOut: true });
  return pick?.label as Visibility | undefined;
}

/**
 * CHA-92, CHA: Index Repository (FR-01, FR-50; 04 sections 3.4.1 and 3.13.2): HEAD of the repository, resolved to its full
 * SHA, indexed by the same core call as `cha index`. Every check and prompt comes before the salt and the database file;
 * a ready snapshot comes back unchanged and any other resumes (FR-08). Returns the snapshot row (tests, CHA-84).
 * While it runs, the status bar shows the stage-level percentage and no view reads the database (T18, E9).
 * ponytail: no progress notification or Cancel yet (CHA-83 adds them and passes a signal to indexSnapshot).
 */
async function indexRepository(context: vscode.ExtensionContext): Promise<RepoRow | undefined> {
  let started = false;
  const picked = pickedFolder(); // a new pick stays when the command stops before indexing, so the views follow it too
  try {
    const [{ ChaError, parseConfig }, { resolveCommit }, store, { gate, policyFor }, { indexSnapshot }] = await Promise.all([
      import('../core/config.js'), import('../core/git.js'), import('../core/store.js'), import('../core/redact.js'), import('../core/ingest.js')]);
    // One index per window, so the percentage and the read pause belong to one run. Checked first, so a refused index changes
    // neither the picked folder nor llm.ts's configuration under the running one (R1), and again below, after the awaits.
    const running = () => new ChaError('conflict', 'index_running', 'An index is already running in this window: wait for it to end.');
    if (indexingPct() !== undefined) throw running();
    const repo = await currentRepo({ pick: true });
    const config = parseConfig(readSettings());
    // R1: before the visibility prompt; startModel checks again, synchronously with the run's state below.
    if (askConflict(config)) throw new ChaError('conflict', 'ask_running', ASK_RUNNING);
    await modelMode(); // E3: replay only until CHA-82, refused before the visibility prompt
    const sha = await resolveCommit(repo.root, 'HEAD'); // FR-01: content is read at this SHA, never the work tree
    let visibility: Visibility | undefined;
    if (existsSync(repo.dbFile)) {
      const db = store.open(repo.dbFile, { create: false });
      try {
        visibility = store.listSnapshots(db)[0]?.visibility; // DD-17: the first declaration binds every later snapshot
      } finally {
        db.close();
      }
    }
    visibility ??= await pickVisibility();
    if (!visibility) {
      void vscode.window.showInformationMessage('Indexing cancelled: no visibility was declared.');
      return undefined;
    }
    // noticeAccepted: safe only while startModel refuses every mode but replay (E3); CHA-82 reads repos.cloud_notice_at.
    const policy = policyFor(config, visibility, true);
    gate(policy); // SEC-01 before the salt and any file; indexSnapshot checks again
    const startModel = await prepareModel(config); // every await of the model start, the key read after the prompt
    if (indexingPct() !== undefined) throw running(); // nothing awaits between these checks and the set
    startModel(true); // R1: refused (ask_running) before any progress shows, else reserves the run and configures llm.ts
    started = true;
    setIndexing(0);
    void refreshStatus();
    refreshRisk();
    const salt = await getOrCreateSalt(context.secrets);
    mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
    const wasm = { runtimeWasm: join(context.extensionPath, 'dist', 'web-tree-sitter.wasm'), grammarDir: join(context.extensionPath, 'grammars') };
    const snapshot = await indexSnapshot({ repo: repo.root, sha, visibility, dbFile: repo.dbFile, config, salt, wasm }, policy, (_stage, pct) => {
      setIndexing(pct);
      void refreshStatus();
    });
    log(`event=index snapshot=${snapshot.id} status=${snapshot.status} sha=${sha.slice(0, 7)}`);
    void vscode.window.showInformationMessage(`CHA: indexed ${sha.slice(0, 7)} (snapshot ${snapshot.id}).`);
    return snapshot;
  } catch (e) {
    report(e);
    return undefined;
  } finally {
    if (started) setIndexing(undefined);
    if (started || pickedFolder() !== picked) {
      await refreshStatus(); // the Ask view's state line too
      refreshRisk();
    }
  }
}

/** CHA-80, CHA: Set Gemini API Key (FR-48, SEC-17): a masked input, stored in SecretStorage only; never echoed or logged. */
async function setApiKey(secrets: vscode.SecretStorage): Promise<void> {
  const key = keyFromInput(await vscode.window.showInputBox({
    title: 'CHA: Set Gemini API Key', password: true, ignoreFocusOut: true,
    prompt: 'Stored in VS Code SecretStorage only: never in settings, the index database or logs.',
  }));
  if (!key) {
    void vscode.window.showInformationMessage('No key entered; nothing was stored.');
    return;
  }
  await secrets.store(API_KEY, key);
  log('event=api_key action=set');
  void vscode.window.showInformationMessage('Gemini API key stored in SecretStorage.');
}

/** CHA-80, CHA: Clear Gemini API Key (FR-48). The author-hash salt stays: it belongs to the installation (SEC-13, E11). */
async function clearApiKey(secrets: vscode.SecretStorage): Promise<void> {
  await secrets.delete(API_KEY);
  log('event=api_key action=clear');
  void vscode.window.showInformationMessage('Gemini API key cleared.');
}

/** Registers only; opens no database and loads no grammar or secret scanner (NFR-16). */
export function activate(context: vscode.ExtensionContext): TestApi | undefined {
  initHost(context);
  for (const id of STUB_COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () =>
        vscode.window.showInformationMessage(`${id} is not built yet (Week 0 scaffold).`)),
    );
  }
  status = vscode.window.createStatusBarItem('cha.status', vscode.StatusBarAlignment.Left);
  status.name = 'CHA';
  status.command = 'cha.statusMenu';
  context.subscriptions.push(
    status,
    vscode.commands.registerCommand('cha.index', () => indexRepository(context)),
    vscode.commands.registerCommand('cha.apiKey.set', () => setApiKey(context.secrets)),
    vscode.commands.registerCommand('cha.apiKey.clear', () => clearApiKey(context.secrets)),
    vscode.commands.registerCommand('cha.statusMenu', async () => { // FR-45: the status bar item's click (internal)
      const pick = await vscode.window.showQuickPick(STATUS_MENU.map((m) => ({ ...m })), { title: 'CHA' });
      if (pick) await vscode.commands.executeCommand(pick.command);
    }),
    registerAskView(context, refreshStatus),
    registerRiskView(),
    vscode.window.registerTreeDataProvider('cha.questions', emptyTree),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('cha')) return;
      void refreshStatus();
      refreshRisk();
    }),
    // currentRepo() depends on the folders: a second folder, or the picked one removed, changes what every view shows.
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void refreshStatus();
      refreshRisk();
    }),
    context.secrets.onDidChange((e) => {
      if (e.key === API_KEY) void refreshStatus();
    }),
    // W0 spikes inside the extension host (TC-137 to TC-139). Registered, not contributed: not in the palette.
    // Core is imported lazily so activation never loads node:sqlite, web-tree-sitter or secretlint (NFR-16).
    vscode.commands.registerCommand('cha._spike', async () => {
      const { runSpikes } = await import('../core/spikes.js');
      return runSpikes({
        runtimeWasm: join(context.extensionPath, 'dist', 'web-tree-sitter.wasm'),
        grammarDir: join(context.extensionPath, 'grammars'),
        dbFile: join(context.globalStorageUri.fsPath, 'spike', 'probe.db'),
      });
    }),
  );
  // C12: the first state is read after activate() returns (one git rev-parse; an existing database read, never written).
  setTimeout(() => void refreshStatus(), 0);
  // Test accessor: only in Test mode, so the shipped extension exposes nothing extra (04 section 3.13.1).
  return context.extensionMode === vscode.ExtensionMode.Test
    ? { globalStorageUri: context.globalStorageUri, logUri: context.logUri, askView: askViewApi, risk: riskViewApi, status, refreshStatus, secrets: context.secrets }
    : undefined;
}

/**
 * 04 section 3.13.1 (A8): aborts a running Ask. Each command closes its own database (E6), so no connection is left open here.
 * ponytail: a running index is not aborted until CHA-83 passes indexSnapshot a signal; the host process ends with it, and the
 * row left `indexing` resumes on the next index (FR-08).
 */
export function deactivate(): void {
  abortAsk();
}
