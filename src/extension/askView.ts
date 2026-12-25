// The Ask view (FR-41, FR-42; 04 sections 3.13.3, 3.13.4 and 5.2; Week 3 E7): the one webview (ADR-013), its message
// handler, the latest result it re-posts on `ready`, opening a citation from a stored answer, and the stored answer re-posted
// with its freshness after a recheck (CHA-88). Every webview message is
// validated against a closed schema before anything happens (SEC-06); every repository or model string goes to the
// webview as data and is rendered as text there (SEC-15). Core and the protocol module load on the first message (NFR-16).
import { readFile } from 'node:fs/promises';
import * as vscode from 'vscode';
import type { AskResult } from '../core/answer';
import type { Database } from '../core/store';
import type { okClaims, storedFreshness, StoredFreshness } from '../core/validator';
import { acceptEgress, cloudBlocked, currentRepo, log, modelMode, readSettings, recheckDue, report, startModel, userMessage } from './host';
import type { ToWebview } from './protocol';
import { indexSentence, plain, type Status } from './state';

/** The webview's reply to `requestSnapshot` (test accessor only, W10). */
export interface ViewSnapshot { text: string; tagCounts: Record<string, number>; tabindexes: number[] }

/** Test-mode handles (04 section 3.13.1; E8). `receive` is the webview's own path, validation included (W9). */
export interface AskViewApi {
  receive(msg: unknown): Promise<string | undefined>;
  ready(): Promise<void>;
  snapshot(): Promise<ViewSnapshot>;
  webview(): { html: string; options: vscode.WebviewOptions; cspSource: string } | undefined;
}

let current: vscode.WebviewView | undefined;
let live = false; // the current view's script has posted `ready` since it last loaded (the accessor's ready())
let latest: ToWebview | undefined; // the newest pending, answer or error, re-posted on `ready` (A9)
// FR-42: refs resolve in the database of the newest answer shown, as a qa_log id is local to one database. Kept in
// workspaceState, so the answer the view restores after a reload (A9) still opens.
const ANSWER_DB = 'cha.answerDb';
// CHA-88 (H2): the shown answer's qa_id, so a recheck re-posts it with its freshness, after a reload too. Cleared with every
// error shown, as the webview clears its saved answer then.
const ANSWER_QA = 'cha.answerQa';
// The shown answer's snapshot created_at, its identity with ANSWER_QA: a purge and re-index from another window or the CLI
// restarts the qa_log ids, so a recheck must not show another question's row under the same id.
const ANSWER_AT = 'cha.answerAt';
const PURGED = 'cha.purgedNotice'; // set while a purge's notice waits for the view's next `ready` (forgetDatabase)
const PURGED_NOTICE: ToWebview = { type: 'error', requestId: 'purged',
  message: 'The index this answer came from was purged, so its citations no longer open. Index the repository again to ask.' };
let memento: vscode.Memento | undefined;
// The newest answer or error and the binding it replaced: a cancel of it that arrives after it (the view then drops it and
// keeps the answer before) puts that binding back.
let answered: { requestId: string; db: string | undefined; qa: number | undefined; at: number | undefined } | undefined;
/** Keeps the binding shown now with request `requestId`'s result, about to replace it (`answered`). */
const keep = (requestId: string): void => {
  answered = { requestId, db: memento?.get<string>(ANSWER_DB), qa: memento?.get<number>(ANSWER_QA), at: memento?.get<number>(ANSWER_AT) };
};
let inflight: { requestId: string; controller: AbortController } | undefined;
let openDbs = 0; // Asks holding their database open, from store.open to their finally (past a result or a cancel)
const readyWaiters: (() => void)[] = [];
let snapshotWaiter: ((s: ViewSnapshot) => void) | undefined;
let refreshStatus = (): Promise<void> => Promise.resolve(); // the status bar's refresh, which posts the state (postStatus)

/** 04 section 3.13.3: built from constants only; the CSP is the first element of head (W1, W4, TC-112). */
function html(w: vscode.Webview, media: vscode.Uri): string {
  const css = w.asWebviewUri(vscode.Uri.joinPath(media, 'ask.css'));
  const js = w.asWebviewUri(vscode.Uri.joinPath(media, 'ask.js'));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${w.cspSource}; style-src ${w.cspSource};">
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${css.toString()}">
<script defer src="${js.toString()}"></script>
<title>CHA Ask</title>
</head>
<body>
<form id="ask-form">
<label for="question">Question about this repository</label>
<input id="question" type="text" maxlength="2000" autocomplete="off" required>
<button type="submit">Ask</button>
<button type="button" id="cancel" disabled>Cancel</button>
</form>
<p id="index-state"></p>
<p id="status" role="status" aria-live="polite"></p>
<p id="error" role="alert"></p>
<section id="result" aria-label="Answer"></section>
</body>
</html>`;
}

/**
 * Registered by activate() with the status bar's refresh; resolving the view sets its options before its HTML (W3) and keeps
 * no context when hidden.
 */
export function registerAskView(context: vscode.ExtensionContext, refresh: () => Promise<void>): vscode.Disposable {
  refreshStatus = refresh;
  memento = context.workspaceState;
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  return vscode.window.registerWebviewViewProvider('cha.ask', {
    resolveWebviewView(view) {
      view.webview.options = { enableScripts: true, enableCommandUris: false, localResourceRoots: [media] };
      view.webview.html = html(view.webview, media);
      view.webview.onDidReceiveMessage((m: unknown) => void handle(m));
      // A hidden webview loses its document and drops posts; it reloads and posts `ready` when shown again.
      view.onDidChangeVisibility(() => { if (!view.visible) live = false; });
      view.onDidDispose(() => {
        if (current !== view) return;
        current = undefined;
        live = false;
      });
      current = view;
      live = false;
    },
  });
}

/** Posts to the resolved view. A hidden webview drops it (index.d.ts: "only delivered if live"); `ready` re-posts (A9). */
async function post(m: ToWebview): Promise<void> {
  if (current) await current.webview.postMessage(m);
}

/** Keeps a pending, answer or error as the latest result, then posts it. An error unbinds the answer a recheck re-posts. */
async function show(m: ToWebview): Promise<void> {
  latest = m;
  if (m.type === 'error') void memento?.update(ANSWER_QA, undefined);
  await post(m);
}

/** An Ask's error. A cancel of it that arrives after it (the view dropped it) binds the answer before again, as for an answer. */
function fail(requestId: string, message: string): Promise<void> {
  keep(requestId);
  return show({ type: 'error', requestId, message });
}

/** Every message, from the webview or the test accessor (W9). Returns the reject reason, if any. */
async function handle(raw: unknown): Promise<string | undefined> {
  const { validate } = await import('./protocol.js');
  const v = validate(raw);
  if (!v.ok) {
    log(`event=webview_reject type=${v.type} reason=${v.reason}`);
    return v.reason;
  }
  const m = v.msg;
  switch (m.type) {
    case 'ready':
      live = true;
      await refreshStatus(); // the state, through the status bar's queue, so the last read wins in both (S13)
      if (memento?.get(PURGED)) { // a purge while the view was not live, maybe before a window reload (forgetDatabase)
        latest ??= PURGED_NOTICE;
        await memento.update(PURGED, undefined);
      }
      if (latest) await post(latest);
      for (const resolve of readyWaiters.splice(0)) resolve();
      return undefined;
    case 'ask':
      await ask(m.requestId, m.question);
      return undefined;
    case 'cancel':
      if (inflight?.requestId === m.requestId) {
        inflight.controller.abort();
        inflight = undefined;
        latest = undefined; // a re-post on ready must not bring the cancelled request back
        log('event=ask_cancel');
      } else if (answered?.requestId === m.requestId) { // already answered: the view drops it, so the binding and latest go too
        void memento?.update(ANSWER_DB, answered.db);
        void memento?.update(ANSWER_QA, answered.qa);
        void memento?.update(ANSWER_AT, answered.at);
        answered = undefined;
        latest = undefined;
        log('event=ask_cancel');
      }
      return undefined;
    case 'open':
      return openRef(m.ref);
    case 'snapshot':
      snapshotWaiter?.({ text: m.text, tagCounts: m.tagCounts, tabindexes: m.tabindexes });
      snapshotWaiter = undefined;
      return undefined;
  }
}

/**
 * FR-45, S13: the state line from the status bar's own read. Every status refresh calls it, in the refresh queue's order, so
 * the view follows the bar through an index (start, each stage, end) and every settings, secret or folder change.
 */
export async function postStatus(s: Status): Promise<void> {
  await post({ type: 'state', index: indexSentence(s.index), provider: s.provider === 'ollama' ? 'local' : 'cloud', cloudBlocked: s.blocked });
}

/** CHA-84: whether an Ask holds its database open (E6), so CHA: Purge Index must wait (design F6, Q9). */
export const askHoldsDb = (): boolean => openDbs > 0;

/**
 * CHA-84 (04 section 3.13.4; the Citations bullet of the Week 3 notes): a purged database's qa_log ids name nothing, and a
 * re-index restarts them, so no ref may resolve there again. Clears cha.answerDb when it names `dbFile`, drops the earlier
 * binding a late cancel would restore when that is `dbFile`, and replaces the shown answer (and the webview's saved copy,
 * which only an `error` clears) with a notice, posted now if the view is live and kept as the latest result, which the next
 * `ready` re-posts, if it is hidden (design F6, Q11). A view that is not live also gets the PURGED marker in workspaceState,
 * so its next `ready` posts the notice after a window reload too (latest is in memory only).
 * ponytail: only this window's binding is cleared; a file deleted outside CHA, or purged from another window, leaves a stale
 * binding until the next answer or recheck (showStored checks cha.answerAt; upgrade path: check it in openRef too).
 */
export async function forgetDatabase(dbFile: string): Promise<void> {
  if (answered?.db === dbFile) answered = { ...answered, db: undefined };
  if (memento?.get<string>(ANSWER_DB) !== dbFile) return;
  await memento.update(ANSWER_DB, undefined);
  answered = undefined;
  if (!live) await memento.update(PURGED, true);
  await show(PURGED_NOTICE);
}

/**
 * deactivate() (04 section 3.13.1, A8) and a block switched on mid-Ask (SEC-16a): a running Ask stops waiting on the model and
 * sends nothing more; its result, if any, is dropped. With a notice, the view shows it as the Ask's error. Returns whether one ran.
 */
export function abortAsk(notice?: string): boolean {
  if (!inflight) return false;
  const { requestId, controller } = inflight;
  controller.abort();
  inflight = undefined;
  if (notice) void fail(requestId, notice);
  return true;
}

/**
 * FR-41 (04 section 3.10.1, A3): the CLI's checks in its order, every one before ask() writes its qa_log row, then ask()
 * itself, the same core call as `cha ask` (FR-50). One request at a time: a new ask aborts the pending one, and a result
 * that is no longer the current request is dropped (A7). A cancelled request shows nothing; any other error shows its
 * message and no answer (A8).
 */
async function ask(requestId: string, question: string): Promise<void> {
  inflight?.controller.abort();
  const controller = new AbortController();
  inflight = { requestId, controller };
  await show({ type: 'pending', requestId });
  let db: Database | undefined;
  let release: (() => void) | undefined;
  try {
    const [config, store, redact, git, answer, { toAnswerView }] = await Promise.all([import('../core/config.js'),
      import('../core/store.js'), import('../core/redact.js'), import('../core/git.js'), import('../core/answer.js'), import('./protocol.js')]);
    config.checkQuestion(question);
    const cfg = config.parseConfig(readSettings()); // a settings error, before any git process (TC-123)
    const repo = await currentRepo();
    const { mode } = await modelMode(); // a bad CHA_LLM_MODE or cassette folder, before any snapshot is read
    db = store.open(repo.dbFile, { create: false });
    openDbs++;
    const snapshot = store.pickSnapshot(db, cfg); // DD-15
    store.requireAnalysed(snapshot);
    // SEC-16a (the block read again after the awaits above) and SEC-01, before the notice
    redact.gate(redact.policyFor({ ...cfg, blockCloud: cloudBlocked() }, snapshot.visibility));
    const notice = mode !== 'replay' && store.noticeAcceptedAt(db) === null; // SEC-16c: replay sends nothing
    if (controller.signal.aborted) return; // a Cancel or a newer Ask meanwhile: no modal (the finally closes the database)
    const accepted = !notice || await acceptEgress(cfg, snapshot.repo_root);
    // SEC-16a: the block read again after the modal, so one switched on while it was open refuses here; one switched on later
    // aborts this Ask through the settings listener (extension.ts, abortAsk).
    const policy = redact.policyFor({ ...cfg, blockCloud: cloudBlocked() }, snapshot.visibility, accepted);
    redact.gate(policy); // before the qa_log row (D17): a declined notice writes none
    if (notice) store.acceptNotice(db); // remembered for this repository's database (SEC-16c)
    await git.resolveCommit(snapshot.repo_root, snapshot.sha); // D18: the validator reads the cited lines at the SHA
    release = await startModel(cfg, controller.signal); // last (A3): a refused Ask never changes llm.ts, which a running index reads (R1)
    const t0 = performance.now();
    const r = await answer.ask(db, snapshot, question, { config: cfg, policy, root: snapshot.repo_root, signal: controller.signal });
    log(`event=ask qa_id=${r.qa_id} refused=${r.refused} total_ms=${Math.round(performance.now() - t0)}`);
    recheckDue(r.snapshot.sha); // H6: HEAD has left the snapshot's commit, so the hook labels this answer too
    if (inflight?.requestId !== requestId) return;
    inflight = undefined;
    keep(requestId);
    void memento?.update(ANSWER_DB, repo.dbFile); // the values are set at once; no await before show() sets latest
    void memento?.update(ANSWER_QA, r.qa_id);
    void memento?.update(ANSWER_AT, snapshot.created_at);
    await show({ type: 'answer', requestId, view: toAnswerView(r) });
  } catch (e) {
    const message = userMessage(e); // logs kind and code; empty for cancelled
    if (!message || inflight?.requestId !== requestId) return;
    inflight = undefined;
    await fail(requestId, message);
  } finally {
    release?.(); // R1: from here on an index may configure llm.ts with other settings
    if (db) {
      db.close();
      openDbs--;
    }
  }
}

const parse = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};

/**
 * FR-31: a row's stored freshness when it is a well-formed recheck of its own claims (validator.storedFreshness, the shape
 * check the recheck itself trusts), else undefined: labels and a moved range come from nothing else.
 */
function rowFreshness(v: { okClaims: typeof okClaims; storedFreshness: typeof storedFreshness },
  row: { validation: string; freshness: string | null }): StoredFreshness | undefined {
  const claims = v.okClaims(parse(row.validation));
  const sha = (parse(row.freshness ?? '') as { checked_sha?: unknown } | undefined)?.checked_sha;
  return claims && typeof sha === 'string' ? v.storedFreshness(row.freshness, sha, claims) : undefined;
}

/**
 * CHA-88 (H2, FR-41): shows a stored answer, with its latest freshness, as the view's answer: an `answer` message, so `latest`
 * and the webview's saved state carry the labels across a hidden view and a reload. Binds it (cha.answerDb, cha.answerQa,
 * cha.answerAt). Nothing while an Ask is in flight, whose result comes next. With `at` (the snapshot created_at the caller
 * saw), a row of another snapshot, or none, means the file was purged and indexed again elsewhere: `gone`, by default
 * forgetDatabase's notice.
 */
export async function showStored(dbFile: string, qaId: number, at?: number, gone = () => forgetDatabase(dbFile)): Promise<void> {
  const [store, validator, { toAnswerView }] = await Promise.all([import('../core/store.js'), import('../core/validator.js'), import('./protocol.js')]);
  if (inflight) return;
  const db = store.open(dbFile, { create: false });
  let row: ReturnType<typeof store.shownAnswer>;
  let created: number | undefined;
  try {
    row = store.shownAnswer(db, qaId);
    created = row && store.getSnapshot(db, row.repo_id).created_at;
  } finally {
    db.close();
  }
  if (at !== undefined && created !== at) return gone();
  const output = row && parse(row.output) as Omit<AskResult, 'qa_id'> | undefined;
  if (!row || !output) return;
  const view = toAnswerView({ ...output, qa_id: qaId }, rowFreshness(validator, row));
  // The same request when it re-posts the answer shown, so a view that dropped that request (a late cancel) drops this too.
  const requestId = latest?.type === 'answer' && latest.view.qaId === qaId ? latest.requestId : `stored-${qaId}`;
  void memento?.update(ANSWER_DB, dbFile); // set at once; no await before show() sets latest
  void memento?.update(ANSWER_QA, qaId);
  void memento?.update(ANSWER_AT, created);
  await show({ type: 'answer', requestId, view });
}

/**
 * After a recheck of `dbFile` (recheck.ts): the answer the view shows, re-posted with its new labels; nothing when the view
 * shows another database's answer, a pending Ask or an error.
 */
export async function showFreshness(dbFile: string): Promise<void> {
  const qa = memento?.get<number>(ANSWER_QA);
  if (memento?.get<string>(ANSWER_DB) !== dbFile || qa === undefined || (latest && latest.type !== 'answer')) return;
  await showStored(dbFile, qa, memento?.get<number>(ANSWER_AT));
}

/**
 * FR-42 (04 section 3.13.4): the ref, then the stored row in the database of the answer shown (never that of a repository
 * picked since, whose ids name other rows), then the path: safe, indexed at the snapshot and inside the work tree through
 * any link (K9). Only then is the working-tree file opened, with the cited lines selected. A failed check opens nothing
 * and logs its reason, never the path. The webview never names a path.
 * Returns the reject reason, if any.
 */
async function openRef(ref: string): Promise<string | undefined> {
  const reject = (reason: string) => {
    log(`event=webview_reject type=open reason=${reason}`);
    return reason;
  };
  let db: Database | undefined;
  try {
    const [{ citationTarget, parseRef, workingTreePath }, store, { safeRelPath }, validator] = await Promise.all([import('./protocol.js'),
      import('../core/store.js'), import('../core/config.js'), import('../core/validator.js')]);
    const r = parseRef(ref);
    const dbFile = memento?.get<string>(ANSWER_DB);
    if (!r || !dbFile) return reject('unknown_ref');
    db = store.open(dbFile, { create: false });
    const row = store.shownAnswer(db, r.qaId);
    const t = row && citationTarget(parse(row.output), parse(row.validation), r, rowFreshness(validator, row)); // moved: the new range
    if (!row || !t) return reject('unknown_ref');
    if (!safeRelPath(t.path)) return reject('unsafe_path');
    const snap = store.getSnapshot(db, row.repo_id);
    if (store.indexedLineCount(db, snap.id, t.path) === undefined) return reject('untracked_path'); // every citation and lead is indexed
    db.close();
    db = undefined;
    const w = workingTreePath(snap.repo_root, t.path);
    if ('reject' in w) return reject(w.reject);
    if ('missing' in w) {
      log('event=open result=missing');
      void vscode.window.showErrorMessage(`${plain(t.path)} is not in the working tree. It was cited at commit ${snap.sha}.`);
      return undefined;
    }
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(w.abs));
    const lines = t.start === undefined || t.end === undefined ? undefined : { start: t.start, end: t.end };
    await vscode.window.showTextDocument(doc, { preview: true, ...(lines && { selection: new vscode.Range(lines.start - 1, 0, lines.end, 0) }) });
    // 04 section 3.13.4 step 4 (K7): the stored quote, looked for in the lines shown, redacted as at indexing: the editor's
    // unsaved text, else the file (a clean TextDocument can be a stale copy of a file changed on disk).
    // ponytail: unsaved text is re-encoded as UTF-8; a file VS Code decodes otherwise than CHA (latin1) may show false drift.
    if (lines && t.quoteNorm !== undefined) {
      const bytes = doc.isDirty ? Buffer.from(doc.getText(), 'utf8') : await readFile(w.abs);
      const now = (await validator.redactedLines(bytes, t.path)).slice(lines.start - 1, lines.end);
      if (validator.findQuote(now, t.quoteNorm).length === 0) {
        log(`event=open ref=${ref} result=drift`);
        // H7: the Recheck hint always (a HEAD read here would cost a git process per open).
        void vscode.window.showWarningMessage(`These lines differ from commit ${(t.at ?? snap.sha).slice(0, 7)}, where the citation was `
          + `${t.at ? 'rechecked' : 'verified'}. For committed changes, run CHA: Recheck Citations; uncommitted edits are not rechecked.`);
        return undefined;
      }
    }
    log(`event=open ref=${ref} result=opened`);
    return undefined;
  } catch (e) {
    report(e);
    return undefined;
  } finally {
    db?.close();
  }
}

/** Rejects after `ms` unless `p` settles first. */
function within<T>(ms: number, what: string, p: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`The Ask view sent no ${what} within ${ms / 1000} s.`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

export const askViewApi: AskViewApi = {
  receive: handle,
  ready: () => (live ? Promise.resolve() : within(10_000, 'ready', new Promise<void>((resolve) => { readyWaiters.push(resolve); }))),
  snapshot: () => within(10_000, 'snapshot', new Promise<ViewSnapshot>((resolve) => {
    snapshotWaiter = resolve;
    void post({ type: 'requestSnapshot' });
  })),
  webview: () => current && { html: current.webview.html, options: current.webview.options, cspSource: current.webview.cspSource },
};
