import * as vscode from 'vscode';
import { existsSync, mkdirSync } from 'node:fs';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import type { RepoRow, Visibility } from '../core/store';
import { abortAsk, askHoldsDb, askViewApi, forgetDatabase, postStatus, registerAskView, type AskViewApi } from './askView';
import { acceptEgress, ASK_RUNNING, askConflict, cloudBlocked, currentRepo, indexingPct, initHost, log, modelMode, pickedFolder, prepareModel,
  readSettings, readStatus, report, setIndexing, setRechecked, userMessage } from './host';
import { abortPack, packBusy, registerPacks } from './packs';
import { questionsViewApi, refreshQuestions, registerQuestionsView, type QuestionsViewApi } from './questionsView';
import { armHead, headApi, registerRecheck } from './recheck';
import { refreshRisk, registerRiskView, riskViewApi, type RiskViewApi } from './riskView';
import { API_KEY, getOrCreateSalt, keyFromInput, plain, progressMessage, STATUS_MENU, statusText, statusTooltip } from './state';

/** Both trees reload after Index (its start and end), Purge, and a settings or folder change (04:1175). */
const refreshTrees = (): void => {
  refreshRisk();
  refreshQuestions();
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
  workspaceState: vscode.Memento; // the Ask view's answer binding and purge marker (askView.ts)
  head: { pause(on: boolean): void; armed(): boolean }; // CHA-88's HEAD hook, paused by freshSuite() (recheck.ts)
  questions: QuestionsViewApi; // CHA-78's Open Questions tree (questionsView.ts)
}

let status: vscode.StatusBarItem | undefined;
let statusQueue = Promise.resolve();
// CHA-83: this window's index run (one at a time), so deactivate() can abort it and wait for its row to be written.
let indexRun: { abort: AbortController; done: Promise<unknown> } | undefined;

/**
 * FR-45 (E9): reads the state and renders the status bar item and the Ask view's state line from that one read (S13). Calls
 * run one after another, so the last call's state is the one shown and a caller that awaits sees its own result. The item is
 * hidden when there is no repository (S12).
 */
function refreshStatus(): Promise<void> {
  statusQueue = statusQueue.then(async () => {
    try {
      const s = await readStatus();
      // CHA-88: the HEAD hook polls while a ready snapshot exists (also an older one under a newer failed index, which the bar
      // still shows), never while the newest row is indexing
      armHead(s.anyReady === true && s.index.kind !== 'indexing');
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
 * CHA-83 (UC-01 steps 8 and 8a, NFR-17): a progress notification shows the stage and the batch-level percentage, which the
 * status bar shows too, and its Cancel aborts the run at the next batch boundary (failed, cancelled; nothing else is shown).
 * While it runs no view reads the database (T18, E9).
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
    const config = parseConfig(readSettings()); // a settings error asks nothing and starts no git process (TC-123)
    const repo = await currentRepo({ pick: true });
    // R1: before the visibility prompt; startModel checks again, synchronously with the run's state below.
    if (askConflict(config)) throw new ChaError('conflict', 'ask_running', ASK_RUNNING);
    const { mode } = await modelMode(); // a bad CHA_LLM_MODE or cassette folder, before any prompt
    const sha = await resolveCommit(repo.root, 'HEAD'); // FR-01: content is read at this SHA, never the work tree
    let visibility: Visibility | undefined;
    let noticeAt: number | null = null;
    const hadDb = existsSync(repo.dbFile); // read without the lock: indexSnapshot checks it again under it (expectDb)
    if (hadDb) {
      const db = store.open(repo.dbFile, { create: false });
      try {
        visibility = store.listSnapshots(db)[0]?.visibility; // DD-17: the first declaration binds every later snapshot
        noticeAt = store.noticeAcceptedAt(db);
      } finally {
        db.close();
      }
    }
    visibility ??= await pickVisibility();
    if (!visibility) {
      void vscode.window.showInformationMessage('Indexing cancelled: no visibility was declared.');
      return undefined;
    }
    // SEC-16a (the block read again after the prompts above) and SEC-01 first, so a refused index shows no notice
    gate(policyFor({ ...config, blockCloud: cloudBlocked() }, visibility));
    const notice = mode !== 'replay' && noticeAt === null; // SEC-16c: replay sends nothing
    const accepted = !notice || await acceptEgress(config, repo.root);
    // Declined: notice_not_accepted, before the key, the salt, any file or request; the block read again first (SEC-16a), so
    // one switched on while the modal was open refuses here, before the key read, whichever button was chosen.
    gate(policyFor({ ...config, blockCloud: cloudBlocked() }, visibility, accepted));
    const acceptedAt = Date.now();
    const startModel = await prepareModel(config); // every await of the model start, the key read after every prompt
    // SEC-16a: the block read again after every prompt and await, so one switched on meanwhile refuses here; from the run's
    // start below, the settings listener (stopCloudRuns) aborts it instead. indexSnapshot checks again.
    const policy = policyFor({ ...config, blockCloud: cloudBlocked() }, visibility, accepted);
    gate(policy);
    if (indexingPct() !== undefined) throw running(); // nothing awaits between these checks and the set
    startModel(true); // R1: refused (ask_running) before any progress shows, else reserves the run and configures llm.ts
    started = true;
    setIndexing(0);
    void refreshStatus();
    refreshTrees();
    // Registered at once, so deactivate() or the block aborts the run, and waits for it, from the salt read on (A8).
    const abort = new AbortController();
    const indexing = (async () => {
      const salt = await getOrCreateSalt(context.secrets);
      if (abort.signal.aborted) throw new ChaError('cancelled', 'cancelled', 'Indexing was cancelled.'); // no notification, no git
      mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
      const wasm = { runtimeWasm: join(context.extensionPath, 'dist', 'web-tree-sitter.wasm'), grammarDir: join(context.extensionPath, 'grammars') };
      // SEC-16c (CHA-82 D2-A): an accepted notice is recorded on the snapshot row before the first embedding call.
      const req = { repo: repo.root, sha, visibility, dbFile: repo.dbFile, config, salt, wasm, expectDb: hadDb, ...(notice && { noticeAt: acceptedAt }) };
      // After startModel(true), so no prompt sits inside the notification. The title is the short SHA only, never repository text.
      return vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `CHA: Indexing ${sha.slice(0, 7)}`, cancellable: true },
        async (progress, token) => {
          const stop = token.onCancellationRequested(() => abort.abort()); // 04 section 3.13.2: the token drives an AbortController
          let shown = 0;
          try {
            return await indexSnapshot(req, policy, (stage, pct) => {
              setIndexing(pct);
              void refreshStatus();
              progress.report({ message: progressMessage(stage, pct), increment: pct - shown });
              shown = pct;
            }, abort.signal);
          } finally {
            stop.dispose();
          }
        });
    })();
    indexRun = { abort, done: indexing.then(() => undefined, () => undefined) };
    const snapshot = await indexing;
    log(`event=index snapshot=${snapshot.id} status=${snapshot.status} sha=${sha.slice(0, 7)}`);
    void vscode.window.showInformationMessage(`CHA: indexed ${sha.slice(0, 7)} (snapshot ${snapshot.id}).`);
    return snapshot;
  } catch (e) {
    report(e);
    return undefined;
  } finally {
    if (started) { // only the call that reserved the run: a refused second Index keeps the running one's handle (deactivate)
      indexRun = undefined;
      setIndexing(undefined);
      setRechecked(undefined); // CHA-88: a new snapshot is rechecked afresh by the hook's next tick
    }
    if (started || pickedFolder() !== picked) {
      await refreshStatus(); // the Ask view's state line too
      refreshTrees();
    }
  }
}

/**
 * CHA-84, CHA: Purge Index (SEC-09, UC-10; 04 section 4.5): the same store.purgePlan and store.purge as `cha purge` (FR-50).
 * The plan is checked before the modal, so a missing or foreign file is reported without asking, and every planned path
 * must lie under CHA's storage folder. One modal names the repository and the database file, with the full paths in its
 * detail; nothing is deleted unless it is confirmed. Refused while this window indexes or an Ask holds the database open,
 * the only commands that keep it open across an await (E6); checked again after the modal, and nothing awaits between that
 * check and the delete. The key and the author-hash salt stay (E11). Returns the removed paths (tests).
 * An index in another window or a CLI holds <db>.lock, so purgePlan and purge refuse it too (index_running; store.ts).
 * ponytail: another window's open Ask takes no lock and is not detected (04 section 11): on Windows the delete fails with
 * purge_incomplete (run it again).
 */
async function purgeIndex(context: vscode.ExtensionContext): Promise<string[] | undefined> {
  try {
    const [{ ChaError }, store] = await Promise.all([import('../core/config.js'), import('../core/store.js')]);
    const busy = () => {
      if (indexingPct() !== undefined) throw new ChaError('conflict', 'index_running', 'An index is running in this window: cancel it or let it end, then purge.');
      if (askHoldsDb()) throw new ChaError('conflict', 'ask_running', 'An Ask is running in this window: let it end, then purge.');
      // CHA-89, CHA-78 (D5): a pack or question command, between its database work and its file write or UPDATE (packs.ts)
      if (packBusy()) throw new ChaError('conflict', 'pack_running', 'A handover pack or open-question command is running in this window: let it end, then purge.');
    };
    busy();
    const repo = await currentRepo({ pick: true }); // several folders: which repository to purge
    const plan = store.purgePlan(repo.dbFile); // not_indexed, not_cha_database, a busy file: before any question
    const storage = context.globalStorageUri.fsPath; // 04 section 4.5: every path lies under CHA's storage folder
    if (!plan.every((p) => { const r = relative(storage, p); return r !== '' && !isAbsolute(r) && r.split(sep)[0] !== '..'; })) {
      throw new Error('A purge path lies outside CHA\'s storage folder.');
    }
    const choice = await vscode.window.showWarningMessage(
      `Purge CHA's index of ${plain(repo.root)}? Database file: ${plain(basename(repo.dbFile))}`,
      { modal: true, detail: `Deletes:\n${plan.map(plain).join('\n')}\nThe Gemini API key and the author-hash salt stay.` },
      'Purge');
    if (choice !== 'Purge') {
      log('event=purge result=dismissed');
      return undefined;
    }
    busy(); // an index or Ask may have started while the modal was open
    const removed = store.purge(repo.dbFile); // synchronous: nothing else runs before it ends
    setRechecked(undefined); // CHA-88: no `HEAD moved: n` from the purged file after a re-index
    log(`event=purge removed=${removed.length}`);
    await forgetDatabase(repo.dbFile);
    void vscode.window.showInformationMessage(`CHA: purged the index of ${plain(repo.root)}. ${store.PROVIDER_COPIES_NOTICE}`);
    return removed;
  } catch (e) {
    report(e);
    return undefined;
  } finally {
    await refreshStatus(); // the status bar and the Ask view's state line: not indexed (UC-10 step 3); also after a new folder pick
    refreshTrees();
  }
}

/**
 * CHA-82, CHA: Switch Provider (UC-09; 04 section 3.13.6): cha.provider at user level (DD-16). Gemini also asks the model IDs
 * and the dimension, pre-filled with the current values and validated together before anything is written (SEC-06). Gemini is
 * not offered while cloud providers are blocked (SEC-16a); ollama writes the provider only while SEC-02 is not built (D6).
 * ponytail: writes at user level; a workspace value of a model setting still wins in that workspace (get() merges levels).
 */
async function switchProvider(): Promise<void> {
  try {
    const blocked = cloudBlocked();
    const pick = await vscode.window.showQuickPick([
      ...(blocked ? [] : [{ label: 'gemini', description: 'cloud' }]),
      { label: 'ollama', description: 'local: not built in this version (SEC-02)' },
    ], {
      title: 'CHA: Switch Provider', ignoreFocusOut: true,
      placeHolder: blocked ? 'Cloud providers are blocked for this workspace (cha.blockCloudProviders): Gemini cannot be selected.' : 'Model provider',
    });
    if (!pick) return;
    const cha = vscode.workspace.getConfiguration('cha');
    const user = vscode.ConfigurationTarget.Global;
    if (pick.label === 'ollama') {
      await cha.update('provider', 'ollama', user);
      log('event=provider action=switch provider=ollama');
      void vscode.window.showInformationMessage('cha.provider is ollama, which is not built in this version (SEC-02): CHA stops with a settings error until you switch back to Gemini.');
      return;
    }
    const values: Record<string, unknown> = { provider: 'gemini' };
    for (const [key, prompt] of [['generationModel', 'Gemini generation model ID'], ['embeddingModel', 'Gemini embedding model ID (a change needs a re-index)'],
      ['embeddingDimension', 'Embedding dimension, 1 to 1536 (a change needs a re-index)']] as const) {
      const v = (await vscode.window.showInputBox({ title: 'CHA: Switch Provider', prompt, value: String(cha.get(key) ?? ''), ignoreFocusOut: true }))?.trim();
      if (v === undefined) return;
      values[key] = key === 'embeddingDimension' && /^\d{1,9}$/.test(v) ? Number(v) : v; // digits only, as the CLI reads it; else parseConfig refuses
    }
    const { parseConfig } = await import('../core/config.js');
    parseConfig({ ...readSettings(), ...values }); // throws bad_setting naming the setting: nothing is written
    for (const [key, value] of Object.entries(values)) await cha.update(key, value, user);
    log('event=provider action=switch provider=gemini');
    void vscode.window.showInformationMessage('Provider: Gemini. If the embedding model or dimension changed, run CHA: Index Repository again.');
  } catch (e) {
    report(e);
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

const BLOCKED_RUN = 'Cloud providers are now blocked for this workspace (cha.blockCloudProviders): CHA stopped its running Index, Ask or pack '
  + 'generation and sends nothing more. A request already sent cannot be recalled.';

/**
 * SEC-16a on running commands: the block switched on while this window indexes or asks aborts both, so no further embedding
 * batch or model request is sent, and says why (a warning, and the Ask's error in the view). The index ends failed (cancelled)
 * and resumes on a re-run once the block is off (FR-08).
 * ponytail: a request already sent cannot be recalled; the abort only stops waiting for its answer.
 */
function stopCloudRuns(): void {
  const index = indexRun !== undefined && !indexRun.abort.signal.aborted;
  indexRun?.abort.abort();
  const ask = abortAsk(BLOCKED_RUN);
  const pack = abortPack(); // CHA-89: a Generate, from its first await on
  if (!index && !ask && !pack) return;
  log(`event=block action=abort index=${index} ask=${ask} pack=${pack}`);
  void vscode.window.showWarningMessage(BLOCKED_RUN);
}

/** Registers only; opens no database and loads no grammar or secret scanner (NFR-16). */
export function activate(context: vscode.ExtensionContext): TestApi | undefined {
  initHost(context);
  status =vscode.window.createStatusBarItem('cha.status', vscode.StatusBarAlignment.Left);
  status.name = 'CHA';
  status.command = 'cha.statusMenu';
  context.subscriptions.push(
    status,
    vscode.commands.registerCommand('cha.index', () => indexRepository(context)),
    vscode.commands.registerCommand('cha.purge', () => purgeIndex(context)),
    vscode.commands.registerCommand('cha.provider.switch', switchProvider),
    vscode.commands.registerCommand('cha.apiKey.set', () => setApiKey(context.secrets)),
    vscode.commands.registerCommand('cha.apiKey.clear', () => clearApiKey(context.secrets)),
    vscode.commands.registerCommand('cha.statusMenu', async () => { // FR-45: the status bar item's click (internal)
      const pick = await vscode.window.showQuickPick(STATUS_MENU.map((m) => ({ ...m })), { title: 'CHA' });
      if (pick) await vscode.commands.executeCommand(pick.command);
    }),
    registerAskView(context, refreshStatus),
    registerRecheck(refreshStatus), // CHA-41's cha.recheck and CHA-88's HEAD hook (its interval's disposable)
    registerRiskView(),
    registerQuestionsView(), // CHA-78's Open Questions tree and its commands
    registerPacks(context, refreshQuestions), // CHA-89's Generate, Approve and Export Handover Pack
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('cha')) return;
      if (cloudBlocked()) stopCloudRuns();
      void refreshStatus();
      refreshTrees();
    }),
    // currentRepo() depends on the folders: a second folder, or the picked one removed, changes what every view shows.
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void refreshStatus();
      refreshTrees();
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
    ? {
      globalStorageUri: context.globalStorageUri, logUri: context.logUri, askView: askViewApi, risk: riskViewApi, status, refreshStatus,
      secrets: context.secrets, workspaceState: context.workspaceState, head: headApi, questions: questionsViewApi,
    }
    : undefined;
}

/**
 * 04 section 3.13.1 (A8): aborts a running Ask and this window's index, and returns the index's settling (within NFR-17's
 * 2 s), so its row ends `failed (cancelled)` and its database closes. Each command closes its own database (E6).
 * ponytail: whether VS Code waits for the returned promise is not in the typings (unverified); if it does not, the row stays
 * `indexing` and resumes on the next index (FR-08).
 */
export function deactivate(): Promise<unknown> | undefined {
  abortAsk();
  abortPack(); // as Ask's: its settling is not awaited

  indexRun?.abort.abort();
  return indexRun?.done;
}
