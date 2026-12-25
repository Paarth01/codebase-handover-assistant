// What every extension command shares (04 sections 3.13.1, 3.13.2 and 5.4; Week 3 E3, E8): the current repository and
// its database path, the settings, the model start, the Output channel and the error text. Core is imported lazily inside
// the functions, so activation loads none of it (NFR-16).
import { existsSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import * as vscode from 'vscode';
import type { ChaError, Config } from '../core/config';
import type { LlmMode } from '../core/llm';
import { answerDue, API_KEY, indexState, plain, repoKey, type Rechecked, type Status } from './state';

let ext: vscode.ExtensionContext | undefined;
let channel: vscode.LogOutputChannel | undefined;

/** Called once by activate(). Registration only: no file, process or database (NFR-16). */
export function initHost(context: vscode.ExtensionContext): void {
  ext = context;
  channel = vscode.window.createOutputChannel('CHA', { log: true });
  context.subscriptions.push(channel);
}

function context(): vscode.ExtensionContext {
  if (!ext) throw new Error('initHost() has not run.');
  return ext;
}

/** 04 section 9: one key=value line per event. Callers pass codes and counts only: never a key, prompt, file content or e-mail. */
export function log(line: string, level: 'info' | 'warn' | 'error' = 'info'): void {
  channel?.[level](line);
}

// ponytail: the folder chosen at Index, in memory only: one repository at a time, chosen again after a reload (04 section 11).
let picked: string | undefined;
/** The folder last picked at Index (several folders only): Index compares it to refresh the views after a new pick. */
export const pickedFolder = (): string | undefined => picked;
// ponytail: each folder's repository root, found once per session, so later commands (a status refresh, a forged webview ref:
// TC-111) start no git process; a folder that becomes part of another repository needs a window reload.
const roots = new Map<string, string>();

/**
 * 04 section 3.13.1: the repository CHA works on and its database path, <globalStorageUri>/<repoKey>.sqlite. One workspace
 * folder is that folder; with several, `pick` (Index) asks, and other commands use the last one picked. Never creates the
 * file: only Index does (A7).
 */
export async function currentRepo(opts: { pick?: boolean } = {}): Promise<{ root: string; dbFile: string }> {
  const { ChaError } = await import('../core/config.js');
  const folders = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  if (folders.length > 1 && opts.pick) {
    const chosen = await vscode.window.showWorkspaceFolderPick({ placeHolder: 'Repository for CHA', ignoreFocusOut: true });
    if (!chosen) throw new ChaError('cancelled', 'cancelled', 'No folder was chosen.');
    picked = chosen.uri.fsPath;
  }
  const folder = folders.length === 1 ? folders[0] : folders.find((f) => f === picked);
  if (!folder) {
    throw new ChaError('invalid', 'bad_repo', folders.length === 0 ? 'Open a folder that holds a git repository first.'
      : 'Several folders are open: choose one with CHA: Index Repository.');
  }
  let root = roots.get(folder);
  if (root === undefined) {
    const { repoRoot } = await import('../core/git.js');
    root = await repoRoot(folder); // bad_repo outside a git work tree; not kept, so a later `git init` is seen
    roots.set(folder, root);
  }
  return { root, dbFile: join(context().globalStorageUri.fsPath, `${repoKey(root)}.sqlite`) };
}

// The FR-49 settings as parseConfig names them (04 section 5.1.3; the manifest's configuration block).
// blockCloudProviders is resource-scoped and read per folder by blockSetting(), so it is not read here without a resource.
const SETTINGS = ['provider', 'gemini.tier', 'generationModel', 'embeddingModel', 'embeddingDimension', 'judgeModel', 'ollama.baseUrl',
  'moduleRoot', 'indexPrefix', 'maxInputTokens', 'vendorPatterns', 'botPatterns'];

/**
 * DD-16: the first level of blockCloudProviders that is not false, so true blocks and any non-boolean fails parseConfig. A
 * folder value exists only in a configuration scoped to that folder, so every workspace folder's own is read: one blocks all.
 */
function blockSetting(c = vscode.workspace.getConfiguration('cha')): unknown {
  const i = c.inspect('blockCloudProviders');
  const folders = (vscode.workspace.workspaceFolders ?? [])
    .map((f) => vscode.workspace.getConfiguration('cha', f.uri).inspect('blockCloudProviders')?.workspaceFolderValue);
  return [i?.globalValue, i?.workspaceValue, ...folders].find((v) => v !== undefined && v !== false) ?? false;
}

/**
 * Raw settings for parseConfig, read at each command (04 section 3.13.7). DD-16: provider and tier from user settings only,
 * so a workspace cannot declare the paid tier; unset falls through to parseConfig's defaults, which equal the manifest's.
 * Checked in a real multi-root window by the `multi` test configuration (CHA-82, 04 section 8.8).
 */
export function readSettings(): Record<string, unknown> {
  const c = vscode.workspace.getConfiguration('cha');
  const raw: Record<string, unknown> = Object.fromEntries(SETTINGS.map((key) => [key, c.get(key)]));
  raw.provider = c.inspect('provider')?.globalValue;
  raw['gemini.tier'] = c.inspect('gemini.tier')?.globalValue;
  raw.blockCloudProviders = blockSetting(c);
  return raw;
}

/** Whether cloud providers are blocked for this workspace; a malformed value counts as blocked (fails closed). */
export const cloudBlocked = (): boolean => blockSetting() !== false;

let running: number | undefined; // this window's index run, its percentage (set by CHA: Index Repository)
let runConfig: Config | undefined; // the configuration that run gave llm.ts (R1)
// The configurations the Asks and Generates in flight gave llm.ts, with their abort signals (R1)
const asks = new Map<Config, AbortSignal | undefined>();
const EMBEDDING = ['embeddingModel', 'embeddingDimension'] as const;
const MODEL = [...EMBEDDING, 'generationModel'] as const;
const differs = (a: Config, b: Config, keys: readonly (keyof Config)[]) => keys.some((k) => a[k] !== b[k]);
/** R1 (startModel): an Ask in flight reads other embedding or generation settings than `config`, so no index may start. */
export const askConflict = (config: Config): boolean => [...asks.keys()].some((a) => differs(a, config, MODEL));
export const ASK_RUNNING = 'An Ask with other model settings is running in this window: index again when it ends.';
/** The percentage of this window's index run, undefined when none runs. While one runs, no view reads the database (T18). */
export const indexingPct = (): number | undefined => running;
export const setIndexing = (pct: number | undefined): void => {
  running = pct;
  if (pct === undefined) runConfig = undefined;
};

// FR-45, FR-47 (CHA-88): this window's newest recheck of a database (CHA: Recheck Citations or the HEAD hook), the HEAD whose
// recheck failed (skipped by the hook until HEAD changes, UC-07 2a), and a count of answers and packs stored after HEAD left
// their snapshot's commit or while a recheck ran (H6: a count, so one stored while a recheck runs is still due after it).
// ponytail: in memory; after a reload the hook's first tick rechecks and sets it again (within about 7 s).
let rechecked: Rechecked | undefined;
let failedAt: string | undefined;
let dues = 0;
let rechecking = 0; // rechecks running in this window (recheck.ts runRecheck)
/** runRecheck around core's recheck: an answer stored meanwhile may be missing from its rows, so it is due after it (H6). */
export const recheckRunning = (on: boolean): void => {
  rechecking += on ? 1 : -1;
};
export const recheckState = (): { last?: Rechecked; failedAt?: string; dues: number } => ({ last: rechecked, failedAt, dues });
/** After a recheck (`failed`: the HEAD it failed at, the last result kept); undefined after Index and Purge clears both. */
export const setRechecked = (r: Rechecked | undefined, failed?: string): void => {
  rechecked = r;
  failedAt = failed;
};
/** H6: an answer or pack on a snapshot whose commit HEAD has left (or stored while a recheck runs), so the next tick labels it too. */
export const recheckDue = (snapshotSha: string): void => {
  if (answerDue(rechecked, rechecking, snapshotSha)) dues++;
};

/**
 * E9 (FR-45): what the status bar and the Ask view show. The raw cha.provider (parseConfig refuses ollama) and the newest
 * snapshot row, not DD-15's pick; so after a change of the embedding settings it can say ready while the tree and Ask refuse
 * reindex_needed (a stated ceiling). Opens an existing database without writing to it (store.open with create false) and
 * closes it; never creates one (NFR-16). A ready row reads `moved` once this window's newest recheck of the file ran at
 * another HEAD (CHA-88).
 */
export async function readStatus(): Promise<Status> {
  const pct = running; // as this read began: a read begun during an index shows it, and the refresh queued after shows the end
  const base = { provider: readSettings().provider, blocked: cloudBlocked(), keySet: !!(await context().secrets.get(API_KEY)) };
  let dbFile: string;
  try {
    ({ dbFile } = await currentRepo());
  } catch (e) {
    return { ...base, index: { kind: 'no_repo', reason: userMessage(e) } };
  }
  if ((pct ?? running) !== undefined || !existsSync(dbFile)) return { ...base, index: indexState(undefined, pct ?? running) };
  try {
    const store = await import('../core/store.js');
    const db = store.open(dbFile, { create: false });
    try {
      const snaps = store.listSnapshots(db);
      return { ...base, index: indexState(snaps[0], undefined, rechecked?.dbFile === dbFile ? rechecked : undefined),
        anyReady: snaps.some((s) => s.status === 'ready') };
    } finally {
      db.close();
    }
  } catch (e) {
    const reason = userMessage(e); // and the Output line
    // SQLITE_BUSY past the busy timeout: another process holds the write lock, an index in another window (R2).
    if (((e as { errcode?: number }).errcode ?? 0) % 256 === 5) return { ...base, index: { kind: 'indexing' } };
    return { ...base, index: { kind: 'failed', error: isChaError(e) ? e.code : 'internal_error', reason } };
  }
}

/**
 * 04 section 3.8.1: the model mode (CHA_LLM_MODE; unset is live) and the cassette folder, checked before any prompt, file or
 * snapshot read. Live and record are gated by the block, the egress notice and the SecretStorage key (CHA-82; E3 ended). The
 * cassette folder is CHA_CASSETTE_DIR, which must be absolute here (the host's working folder is not CHA's), or
 * <globalStorageUri>/cassettes (never a working-folder path).
 * ponytail: record mode (a developer and test mode, env only) writes redacted prompts to the cassette folder, which Purge does
 * not delete (design F2; docs/DEVELOPMENT.md); refusing record outside Development and Test extensionMode is the upgrade path.
 */
export async function modelMode(): Promise<{ mode: LlmMode; dir: string }> {
  const { ChaError, llmModeFromEnv } = await import('../core/config.js');
  const { mode } = llmModeFromEnv(process.env);
  const dir = process.env.CHA_CASSETTE_DIR || join(context().globalStorageUri.fsPath, 'cassettes');
  if (!isAbsolute(dir)) throw new ChaError('invalid', 'bad_setting', 'CHA_CASSETTE_DIR must be an absolute folder for the extension (04 section 3.8.1).');
  return { mode, dir };
}

/**
 * SEC-16c (04 section 3.13.7): the modal before a repository's first cloud call. It names the provider, what is sent and the
 * data terms (the button opens them and asks again). Returns whether calls may go ahead; the caller records an acceptance.
 * Replay sends nothing, so callers do not ask then. Callers read cloudBlocked() again after it (SEC-16a), so a block switched
 * on while it is open refuses; one switched on later aborts the running command (extension.ts stopCloudRuns).
 */
export async function acceptEgress(config: Config, root: string): Promise<boolean> {
  const { egressNotice, GEMINI_TERMS } = await import('../core/redact.js');
  const [send, terms] = ['Send to Gemini', 'Open Data Terms'];
  for (;;) {
    const pick = await vscode.window.showWarningMessage(`CHA: send code from ${plain(basename(root))} to the Gemini API?`, {
      modal: true,
      detail: `${egressNotice(config.geminiTier)}\nData terms: ${GEMINI_TERMS}\nAsked once per repository; purging its index asks again.`,
    }, send, terms);
    if (pick !== terms) {
      log(`event=notice action=${pick === send ? 'accept' : 'decline'}`);
      return pick === send;
    }
    await vscode.env.openExternal(vscode.Uri.parse(GEMINI_TERMS));
  }
}

/**
 * 04 sections 3.8 and 3.13.7: configures llm.ts just before a command's model calls, after all its checks, with the key from
 * SecretStorage only (never GEMINI_API_KEY from this process). llm.ts holds one configuration per process, which a running
 * index reads at every embedding batch and an Ask through its query embedding and generation (R1). So an index configures
 * it only once it holds this window's run (`index`). An Ask is refused (index_running) only when its embedding settings
 * differ from the running index's; an index is refused (ask_running) when its embedding or generation settings differ from
 * those of an Ask in flight (askConflict); an Ask or Generate is refused (model_running) when they differ from another Ask's
 * or Generate's in flight that is not aborted (an aborted one sends nothing more); any other pair runs side by side. Every
 * await comes first: the returned start checks, reserves and configures synchronously, so Index calls it in the same block
 * that publishes its progress, and an Ask or index can start in between neither. start(true) is the index's; start(false,
 * signal) returns an Ask's or Generate's release.
 * ponytail: per-call configuration in llm.ts is the upgrade path, which would let every pair run side by side.
 */
export async function prepareModel(config: Config): Promise<(index?: boolean, signal?: AbortSignal) => () => void> {
  const [{ configure, requireKey }, { ChaError }, { mode, dir }] = await Promise.all([import('../core/llm.js'), import('../core/config.js'), modelMode()]);
  const key = await context().secrets.get(API_KEY);
  // R1: configure() clears llm.ts before its checks, and a running index or Ask reads it; its one refusal possible here (no key
  // in live or record; parseConfig refused ollama) comes first, so a refused start never touches it.
  requireKey(mode, key);
  return (index, signal) => {
    if (index && askConflict(config)) throw new ChaError('conflict', 'ask_running', ASK_RUNNING);
    if (!index && runConfig && differs(runConfig, config, EMBEDDING)) {
      throw new ChaError('conflict', 'index_running', 'An index with other embedding settings is running in this window: ask again when it ends.');
    }
    if (!index && [...asks].some(([a, s]) => !s?.aborted && differs(a, config, MODEL))) {
      throw new ChaError('conflict', 'model_running', 'An Ask or handover pack with other model settings is running in this window: try again when it ends.');
    }
    configure(config, key, mode, dir);
    if (index) { // reserved only once configured: a start that throws leaves no run behind
      runConfig = config;
      return () => undefined;
    }
    asks.set(config, signal);
    return () => asks.delete(config);
  };
}
/** An Ask's or Generate's model start (prepareModel): configures llm.ts and returns the release it calls when it ends. */
export const startModel = async (config: Config, signal?: AbortSignal): Promise<() => void> => (await prepareModel(config))(false, signal);

// By name, not instanceof: the tests load core from out/ next to the bundle's copy.
const isChaError = (e: unknown): e is ChaError => e instanceof Error && e.name === 'ChaError';

/**
 * 04 section 5.4, extension column: the text to show for an error, with CLI command names given as the command titles
 * (E8), and one Output line. Empty for cancelled (nothing beyond the cancelled progress). Anything but a ChaError is
 * "Internal error", with its message in the Output channel only.
 */
export function userMessage(e: unknown): string {
  if (!isChaError(e)) {
    log(`event=error kind=internal message=${JSON.stringify(e instanceof Error ? e.message : String(e))}`, 'error');
    return 'Internal error; see the CHA output channel.';
  }
  log(`event=error kind=${e.kind} code=${e.code}`, e.kind === 'cancelled' ? 'info' : 'warn');
  if (e.kind === 'cancelled') return '';
  // The extension has one database per repository, so the CLI's "into another database file" cannot apply (04 section 5.4).
  const text = e.code === 'module_root_mismatch' ? e.message.replace(/": [^"]*$/, '": set cha.moduleRoot to it again to use this snapshot.')
    : e.message.replace(/\bcha index\b/g, 'CHA: Index Repository').replace(/\bcha purge\b/g, 'CHA: Purge Index');
  return plain(text); // a message can quote a path or a setting (SEC-15)
}

/** Shows userMessage(e) by kind (04 section 5.4): policy and conflict as warnings, cancelled not at all, the rest as errors. */
export function report(e: unknown): void {
  const text = userMessage(e);
  if (!text) return;
  void (isChaError(e) && (e.kind === 'policy' || e.kind === 'conflict')
    ? vscode.window.showWarningMessage(text) : vscode.window.showErrorMessage(text));
}
