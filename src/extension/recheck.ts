// CHA-41's command and CHA-88's HEAD hook (FR-31, FR-45, FR-47; 04 sections 3.11.4 and 3.13.8): CHA: Recheck Citations, and a
// poller that runs the same core recheck when HEAD moves (FR-50). Registration starts no process and opens no database
// (NFR-16): core loads with import() inside the command and the ticks.
import * as vscode from 'vscode';
import type { RecheckResult } from '../core/validator';
import { showFreshness, showStored } from './askView';
import { currentRepo, indexingPct, log, recheckRunning, recheckState, report, setRechecked, userMessage } from './host';
import { headTrigger, plain, staleItems } from './state';

const POLL_MS = 5_000; // 04 section 3.13.8 (proposed)
const DEBOUNCE_MS = 2_000; // FR-47 (proposed)
let armed = false; // a ready snapshot exists and none is indexing: set by every status refresh (extension.ts)
let paused = false; // TestApi only (H3)
let ticking = false;
let refresh = (): Promise<void> => Promise.resolve(); // the status bar's refresh, which posts the Ask view's state line too
let queue: Promise<unknown> = Promise.resolve(); // this window's one recheck gate (serial)

/**
 * Runs fn after every recheck queued before it in this window, the command's and the hook's alike, so two never overlap and
 * the later one, which reads HEAD inside fn, leaves the newer HEAD's state and labels.
 * ponytail: per window; another window or `cha recheck` is not serialised with it (a lock around core's recheck is the upgrade).
 */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Registered by activate(): the command and the poll's interval, nothing else.
 * ponytail: polls one git command every 5 s (04 section 3.13.8); the built-in Git extension's repository events are the upgrade.
 * The hook runs only once CHA has activated (no `*` activation, NFR-16): a commit made before that is rechecked by the first tick.
 */
export function registerRecheck(refreshStatus: () => Promise<void>): vscode.Disposable {
  refresh = refreshStatus;
  const timer = setInterval(() => void tick(), POLL_MS);
  return vscode.Disposable.from({ dispose: () => clearInterval(timer) }, vscode.commands.registerCommand('cha.recheck', recheckCitations));
}

/**
 * Armed by every status refresh while the file holds a ready snapshot, an older one under a newer failed index too: no poll
 * unindexed, with no ready snapshot, while the newest row is indexing, outside git or after Purge.
 */
export const armHead = (on: boolean): void => {
  armed = on;
};
/** TestApi only (H3): freshSuite() pauses the HEAD hook, so no background git call races a suite; the freshness suite runs it. */
export const headApi = { pause(on: boolean): void { paused = on; }, armed: (): boolean => armed };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** HEAD's commit; undefined while it cannot be read (unborn, mid-operation), so the next tick tries again (UC-07 2a). */
async function readHead(root: string): Promise<string | undefined> {
  const { resolveCommit } = await import('../core/git.js');
  return resolveCommit(root, 'HEAD').catch(() => undefined);
}

/**
 * FR-47: a HEAD change (or a due answer, H6) is rechecked once HEAD has held still for 2 s; never while this window indexes
 * (T18), checked again after the wait. ponytail: no rebase detection; a recheck at an intermediate commit is redone at the
 * final one.
 */
async function tick(): Promise<void> {
  if (!armed || paused || ticking || indexingPct() !== undefined) return;
  ticking = true;
  try {
    const repo = await currentRepo(); // the cached root: no git process
    const head = await readHead(repo.root);
    if (!head || !headTrigger(recheckState(), repo.dbFile, head)) return;
    await sleep(DEBOUNCE_MS);
    await serial(async () => { // after a manual recheck queued first, so HEAD and the trigger are read once it has run
      if ((await readHead(repo.root)) !== head || paused || !armed || indexingPct() !== undefined) return; // still moving: next tick
      const trigger = headTrigger(recheckState(), repo.dbFile, head); // again: a manual recheck may have run meanwhile
      if (trigger) await runRecheck(repo, head, trigger);
    });
  } catch (e) {
    userMessage(e); // one Output line (event=error), never a pop-up
  } finally {
    ticking = false;
  }
}

/**
 * FR-31 at `head` through core's one recheck (FR-50), then the state, the notification for a HEAD change seen in this window
 * with stale citations (H5; offered first, so it never trails the status bar), the status bar and the shown answer's labels.
 * A failure marks `head`, so the hook does not retry it every 5 s. Both callers run it inside serial().
 */
async function runRecheck(repo: { root: string; dbFile: string }, head: string, trigger: 'start' | 'head' | 'due' | 'manual'): Promise<RecheckResult> {
  const [{ ChaError }, { recheck }] = await Promise.all([import('../core/config.js'), import('../core/validator.js')]);
  if (indexingPct() !== undefined) throw new ChaError('conflict', 'index_running', 'An index is running in this window: recheck when it ends.');
  const { dues } = recheckState(); // an answer given from here on may not be among this recheck's rows: still due after it (H6)
  const t0 = performance.now();
  let r: RecheckResult;
  recheckRunning(true);
  try {
    r = await recheck(repo.dbFile, head, { root: repo.root });
  } catch (e) {
    setRechecked(recheckState().last, head);
    throw e;
  } finally {
    recheckRunning(false);
  }
  setRechecked({ dbFile: repo.dbFile, head, stale: r.counts.stale, dues });
  const { valid, moved, stale } = r.counts;
  log(`event=recheck trigger=${trigger} head=${head.slice(0, 7)} answers=${r.answers.length} packs=${r.packs.length} valid=${valid} `
    + `moved=${moved} stale=${stale} ms=${Math.round(performance.now() - t0)}`);
  if (trigger === 'head' && stale > 0) {
    void offerStaleList(repo.dbFile, r, `CHA: HEAD moved to ${head.slice(0, 7)}: ${stale} stale ${stale === 1 ? 'citation' : 'citations'} in stored answers and packs.`);
  }
  await refresh();
  await showFreshness(repo.dbFile);
  return r;
}

/** CHA-41, CHA: Recheck Citations (FR-31): the stored citations at HEAD now, whatever the hook did. Returns the result (tests). */
async function recheckCitations(): Promise<RecheckResult | undefined> {
  try {
    const repo = await currentRepo({ pick: true }); // several folders: which repository (as Index and Purge)
    const { resolveCommit } = await import('../core/git.js');
    // NFR-17: progress in the status bar. ponytail: no Cancel (one diff and a few blob reads); pass an AbortSignal into recheck
    // when one measurably exceeds 2 s. HEAD is read inside the gate, once a recheck queued before this one has ended.
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'CHA: Rechecking citations' },
      () => serial(async () => runRecheck(repo, await resolveCommit(repo.root, 'HEAD'), 'manual')));
    const { valid, moved, stale } = r.counts;
    const at = r.checked_sha.slice(0, 7);
    if (r.answers.length + r.packs.length === 0) void vscode.window.showInformationMessage('CHA: nothing to recheck: no stored answers or packs.');
    else if (stale > 0) void offerStaleList(repo.dbFile, r, `CHA: rechecked at ${at}: ${stale} stale, ${moved} moved, ${valid} valid.`);
    else void vscode.window.showInformationMessage(`CHA: rechecked at ${at}: none stale (${moved} moved, ${valid} valid).`);
    return r;
  } catch (e) {
    report(e);
    return undefined;
  }
}

/** The claim text of a stored output (model text, sanitised by staleItems); undefined for a malformed row. */
function claimText(output: string | undefined, claim: number): string | undefined {
  try {
    const t = (JSON.parse(output ?? 'null') as { claims?: { text?: unknown }[] } | null)?.claims?.[claim]?.text;
    return typeof t === 'string' ? t : undefined;
  } catch {
    return undefined;
  }
}

/**
 * H5 (FR-47): the notification (counts and a short SHA only), whose button lists the stale claims; picking an answer's claim
 * shows that answer in the Ask view. The answers and each snapshot's created_at (its generation) are read before the
 * notification waits, and showStored checks the generation again: a purge and a new index meanwhile restart the qa_log ids.
 * An evaluation answer, which the Ask view never shows (shownAnswer), is listed but opens nothing.
 * ponytail: a pack's item opens nothing (CHA-89 owns the pack UI); the generation is read just after core's recheck, not inside
 * it (a created_at per snapshot in RecheckResult is the upgrade).
 */
async function offerStaleList(dbFile: string, r: RecheckResult, message: string): Promise<void> {
  try {
    const [store, { ChaError }] = await Promise.all([import('../core/store.js'), import('../core/config.js')]);
    const outputs = new Map<number, string>();
    const at = new Map<number, number>();
    const db = store.open(dbFile, { create: false });
    try {
      for (const id of r.snapshots) at.set(id, store.getSnapshot(db, id).created_at);
      for (const a of r.answers) {
        const output = a.stale ? store.shownAnswer(db, a.qa_id)?.output : undefined;
        if (output !== undefined) outputs.set(a.qa_id, output);
      }
    } finally {
      db.close();
    }
    const list = 'List Stale Claims';
    if ((await vscode.window.showWarningMessage(plain(message), list)) !== list) return;
    const pick = await vscode.window.showQuickPick(staleItems(r, (qa, j) => claimText(outputs.get(qa), j), (qa) => outputs.has(qa)),
      { title: `CHA: stale claims at ${r.checked_sha.slice(0, 7)}`, matchOnDescription: true });
    if (pick?.qaId === undefined) return;
    const snapshot = r.answers.find((a) => a.qa_id === pick.qaId)!.snapshot;
    await showStored(dbFile, pick.qaId, at.get(snapshot), () => {
      throw new ChaError('conflict', 'index_changed', 'The index changed since this list was made (purged and indexed again): run CHA: Recheck Citations again.');
    });
    await vscode.commands.executeCommand('cha.ask.focus');
  } catch (e) {
    report(e);
  }
}
