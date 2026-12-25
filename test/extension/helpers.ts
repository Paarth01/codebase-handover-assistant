// Shared helpers of the extension tests (Week 3 E4). The tests run inside the extension host and load vscode from the
// same extension folder as dist/extension.js, so they share its API object: a window function replaced here is the one
// CHA calls (TQ-19; checked in content/harness.test.ts).
import * as assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { repoRoot } from '../../src/core/git';
import { Db, type Database, type RepoRow } from '../../src/core/store';
import type { ViewSnapshot } from '../../src/extension/askView';
import type { TestApi } from '../../src/extension/extension';
import { repoKey } from '../../src/extension/state';
import { geminiFetch, type FakeGemini } from '../fake-gemini';

export const ROOT = join(__dirname, '..', '..', '..'); // out/test/extension -> repository root
/** The pretest recorder's output (test/extension/record.mts): cassettes, the CLI's databases and expected.json. */
export const EXT = join(ROOT, '.fixtures', 'ext');

interface Manifest { contributes: { configuration: { properties: Record<string, unknown> } } }
const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Manifest;

/** Activates CHA and returns its Test-mode accessor. */
export async function activate(): Promise<TestApi> {
  const extension = vscode.extensions.getExtension<TestApi | undefined>('cha-local.cha');
  if (!extension) throw new Error('extension cha-local.cha is not installed in the test host');
  const api = await extension.activate();
  if (!api) throw new Error('activate() returned no test accessor: not in Test mode?');
  return api;
}

/** URLs the fetch guard (setup.ts) refused since the run started or the list was last cleared (`length = 0`). */
export const fetchAttempts = (): string[] => (globalThis as { chaFetchAttempts?: string[] }).chaFetchAttempts ?? [];

/** The recorder's hand-off: settings, HEADs, the uncommitted edit, questions and the CLI's own results. */
export const expected = <T = Record<string, unknown>>(): T => JSON.parse(readFileSync(join(EXT, 'expected.json'), 'utf8')) as T;

/** The CHA Output channel as written so far: VS Code keeps a log channel in <logUri>/<name>.log. */
export const logText = (api: TestApi): string => {
  const file = join(api.logUri.fsPath, 'CHA.log');
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

/** Waits up to 5 s (the channel writes its file with a delay) for a CHA log line that matches. */
export async function logged(api: TestApi, re: RegExp): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const line = logText(api).split(/\r?\n/).find((l) => re.test(l));
    if (line) return line;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No CHA log line matches ${String(re)}.`);
}

const occurrences = (text: string, part: string) => text.split(part).length - 1;

/**
 * Waits up to 5 s for the channel to hold exactly n more lines containing `part` than `before` (a logText() taken
 * earlier) held. Earlier suites write the same lines into the shared log, so a plain logged() match proves nothing new.
 */
export async function logCount(api: TestApi, part: string, before: string, n: number): Promise<void> {
  const added = () => occurrences(logText(api), part) - occurrences(before, part);
  for (let i = 0; i < 50 && added() < n; i++) await new Promise((r) => setTimeout(r, 100));
  if (added() !== n) throw new Error(`${added()} new CHA log lines contain ${part}, not ${n}.`);
}

/** Replaces one vscode.window function (a prompt or a message) until the returned function restores it. */
export function stub<K extends keyof typeof vscode.window>(name: K, fn: (typeof vscode.window)[K]): () => void {
  const win = vscode.window as Record<K, (typeof vscode.window)[K]>;
  const real = win[name];
  win[name] = fn;
  return () => { win[name] = real; };
}

/** What withUi saw. `modals` holds the modal warnings (the egress notice, a Purge confirmation), never `warning`. */
export interface Shown {
  warning: string[]; error: string[]; info: string[]; picks: string[][];
  modals: { message: string; detail: string | undefined; modal: boolean | undefined }[];
}

/**
 * Runs fn with the messages and the quick pick replaced (TQ-19); the pick answers the item labelled `pick`, a modal warning
 * answers its item titled `modal` (a string item or a MessageItem); undefined dismisses either (design F5: every call shape).
 */
export async function withUi<T>(pick: string | undefined, fn: () => Thenable<T>, modal?: string): Promise<{ result: T; shown: Shown }> {
  const shown: Shown = { warning: [], error: [], info: [], picks: [], modals: [] };
  const say = (into: string[]) => ((m: string) => { into.push(m); return Promise.resolve(undefined); }) as never;
  const warn = (message: string, ...rest: unknown[]) => {
    const [options, ...items] = rest;
    if (typeof options !== 'object' || options === null || !('modal' in options)) {
      shown.warning.push(message);
      return Promise.resolve(undefined);
    }
    const { detail, modal: isModal } = options as vscode.MessageOptions;
    shown.modals.push({ message, detail, modal: isModal });
    return Promise.resolve(items.find((i) => (typeof i === 'string' ? i : (i as vscode.MessageItem).title) === modal));
  };
  const restore = [
    stub('showWarningMessage', warn as never), stub('showErrorMessage', say(shown.error)), stub('showInformationMessage', say(shown.info)),
    stub('showQuickPick', ((items: vscode.QuickPickItem[]) => {
      shown.picks.push(items.map((i) => i.label));
      return Promise.resolve(items.find((i) => i.label === pick));
    }) as never),
  ];
  try {
    return { result: await fn(), shown };
  } finally {
    for (const r of restore) r();
  }
}

/** Sets (or, for undefined, deletes) variables of this process, as the extension reads them at each command; returns the undo. */
export function setEnv(vars: Record<string, string | undefined>): () => void {
  const old = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const set = (v: Record<string, string | undefined>) => {
    for (const [k, x] of Object.entries(v)) if (x === undefined) delete process.env[k]; else process.env[k] = x;
  };
  set(vars);
  return () => set(old);
}

/** Runs fn with variables of this process changed, then puts them back. */
export async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const undo = setEnv(vars);
  try {
    return await fn();
  } finally {
    undo();
  }
}

/**
 * Holds the git calls (execFile: rev-parse, show) that `match` until release(), so a test acts while a command waits
 * there. Every extension shares the module, as in chaProcesses.
 */
export function holdGit(match: (args: string[], cwd: string) => boolean): { reached(): Promise<void>; release(): void } {
  const real = childProcess.execFile as (...a: unknown[]) => unknown;
  const held: (() => void)[] = [];
  Object.assign(childProcess, {
    execFile(this: unknown, ...a: unknown[]) {
      const [, args, opts] = a as [string, unknown, { cwd?: string } | undefined];
      if (!Array.isArray(args) || !match(args as string[], String(opts?.cwd ?? ''))) return real.apply(this, a);
      held.push(() => void real.apply(this, a));
      return undefined;
    },
  });
  return {
    async reached() {
      for (let i = 0; i < 200 && held.length === 0; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(held.length > 0, 'no git call was held');
    },
    release() {
      Object.assign(childProcess, { execFile: real });
      for (const call of held.splice(0)) call();
    },
  };
}

/**
 * The processes CHA itself starts while fn runs: child_process calls from its bundle (or its git.ts, if the host maps stack
 * traces). Every extension shares the module, so the built-in git extension's calls are told apart by their stack.
 */
export async function chaProcesses(fn: () => Promise<void>): Promise<number> {
  const real = { execFile: childProcess.execFile, spawn: childProcess.spawn };
  const ours = [join(ROOT, 'dist', 'extension.js'), join(ROOT, 'src', 'core', 'git.ts')].map((p) => p.toLowerCase());
  let n = 0;
  const counted = (f: (...a: unknown[]) => unknown) => function (this: unknown, ...a: unknown[]) {
    const stack = (new Error().stack ?? '').toLowerCase();
    if (ours.some((p) => stack.includes(p))) n++;
    return f.apply(this, a);
  };
  Object.assign(childProcess, { execFile: counted(real.execFile as never), spawn: counted(real.spawn as never) });
  try {
    await fn();
  } finally {
    Object.assign(childProcess, real);
  }
  return n;
}

export const GEMINI_HOST = 'https://generativelanguage.googleapis.com/';
export interface FakeGeminiHandle {
  calls: { url: string; key: string | null; body: string }[]; // every fetch while installed, to any host (design F3)
  reached(): Promise<void>; // a held request has arrived
  release(): void; // answers the held requests and holds no more
  restore(): void; // puts back the fetch found at install (the guard, or an outer fake)
}

/**
 * Record mode's network (06 section 3.5; design F3, F5): replaces globalThis.fetch, which llm.ts reads at each call. Every
 * request is recorded; a Gemini request is answered by test/fake-gemini.ts (synthetic vectors, `generate`, `fail`), or held
 * while `hold(url)` until release(), rejecting with the signal's reason if aborted first. Any other URL goes to the fetch
 * found at install, so the guard (setup.ts) still records and refuses it. Installs nest: restore() in reverse order.
 */
export function fakeGemini(opts: Pick<FakeGemini, 'generate' | 'fail'> & { hold?: (url: string) => boolean } = {}): FakeGeminiHandle {
  const saved = globalThis.fetch;
  const answer = geminiFetch({ generate: opts.generate, fail: opts.fail });
  const calls: FakeGeminiHandle['calls'] = [];
  const held: (() => void)[] = [];
  let holding = true;
  globalThis.fetch = (input: string | URL | Request, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, key: new Headers(init.headers).get('x-goog-api-key'), body: typeof init.body === 'string' ? init.body : '' });
    if (!url.startsWith(GEMINI_HOST)) return saved(input, init);
    if (!holding || !opts.hold?.(url)) return answer(url, init);
    return new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error), { once: true });
      held.push(() => resolve(answer(url, init)));
    });
  };
  return {
    calls,
    async reached() {
      for (let i = 0; i < 200 && held.length === 0; i++) await new Promise((r) => setTimeout(r, 50));
      if (held.length === 0) throw new Error('no Gemini request was held');
    },
    release() {
      holding = false;
      for (const go of held.splice(0)) go();
    },
    restore() {
      globalThis.fetch = saved;
    },
  };
}

/** The information, warning and error messages shown while fn runs, none of them displayed. */
export async function messages<T>(fn: () => Thenable<T>): Promise<{ result: T; info: string[]; warning: string[]; error: string[] }> {
  const shown = { info: [] as string[], warning: [] as string[], error: [] as string[] };
  const say = (into: string[]) => ((m: string) => { into.push(m); return Promise.resolve(undefined); }) as never;
  const restore = [stub('showInformationMessage', say(shown.info)), stub('showWarningMessage', say(shown.warning)), stub('showErrorMessage', say(shown.error))];
  try {
    return { result: await fn(), ...shown };
  } finally {
    for (const r of restore) r();
  }
}

/**
 * The history workspace indexed by CHA: Index Repository as the recorder indexed it (module root src, visibility public),
 * replaying its cassettes. Returns the snapshot row; fails on any warning or error.
 */
export async function indexHistory(): Promise<RepoRow> {
  const { cli } = expected<{ cli: { history: { moduleRoot: string } } }>();
  await vscode.workspace.getConfiguration('cha').update('moduleRoot', cli.history.moduleRoot, vscode.ConfigurationTarget.Global);
  const restore = stub('showQuickPick', ((items: vscode.QuickPickItem[]) => Promise.resolve(items.find((i) => i.label === 'public'))) as never);
  try {
    const { result, warning, error } = await messages(() => vscode.commands.executeCommand<RepoRow | undefined>('cha.index'));
    if (result?.status !== 'ready' || warning.length + error.length > 0) throw new Error(`index failed: ${JSON.stringify({ result, warning, error })}`);
    return result;
  } finally {
    restore();
  }
}

/** Answers the next input boxes in order (undefined dismisses one), recording each box's title, until restore(). */
export function inputs(...answers: (string | undefined)[]): { titles: string[]; restore(): void } {
  const titles: string[] = [];
  const restore = stub('showInputBox', (o?: vscode.InputBoxOptions) => {
    titles.push(o?.title ?? '');
    return Promise.resolve(answers.shift());
  });
  return { titles, restore };
}

/**
 * CHA-89, CHA-78: the recorder's pack chain up to Generate, through the extension: the history workspace indexed, the refusal
 * question asked in the Ask view (its leads raise one open question in owner), then CHA: Generate Handover Pack for owner.
 * Returns Generate's result; fails on any message but the draft's information.
 */
export async function packHistory(api: TestApi): Promise<{ id: number; version: number; file: string }> {
  await indexHistory();
  await vscode.commands.executeCommand('cha.ask.focus');
  await api.askView.ready();
  const question = expected<{ questions: { refusal: string } }>().questions.refusal;
  await withUi(undefined, () => api.askView.receive({ type: 'ask', requestId: 'r-pack-refusal', question }));
  const { result, shown } = await withUi('owner', () =>
    vscode.commands.executeCommand<{ id: number; version: number; file: string } | undefined>('cha.pack.generate'));
  if (!result || shown.warning.length + shown.error.length > 0) throw new Error(`Generate failed: ${JSON.stringify({ result, shown })}`);
  return result;
}

/** The CHA database of the workspace's repository: <globalStorageUri>/<repoKey(repoRoot)>.sqlite (04 section 3.13.1). */
export async function workspaceDb(api: TestApi): Promise<{ root: string; dbFile: string }> {
  const root = await repoRoot(vscode.workspace.workspaceFolders![0]!.uri.fsPath);
  return { root, dbFile: join(api.globalStorageUri.fsPath, `${repoKey(root)}.sqlite`) };
}

/** Runs fn on a database file and closes it again (an open handle would block the extension's purge on Windows). */
export function sql<T>(dbFile: string, fn: (db: Database) => T, write = false): T {
  const db = new Db(dbFile, { readOnly: !write });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

// FR-50 (TC-124): the tables of 04 section 4.2 and the fields that may differ between the two front ends: timestamps and
// durations, and the author hashes (the salt is SecretStorage's in the extension, CHA_SALT in the CLI).
const TABLES = ['repos', 'files', 'chunks', 'authors', 'file_authorship', 'deps', 'qa_log', 'packs', 'open_questions'];
const VARY: Record<string, string[]> = {
  repos: ['created_at', 'updated_at', 'cloud_notice_at'], chunks: ['embedded_at'], authors: ['email_hash'], qa_log: ['created_at', 'latency_ms'],
  packs: ['created_at', 'reviewed_at'], open_questions: ['created_at', 'status_changed_at'],
};
/** A pack banner's date (the first line's ` on YYYY-MM-DD`), which differs when a test runs on another day than the recorder. */
export const packDate = (s: string): string => s.replace(/^([^\n]*?) on \d{4}-\d{2}-\d{2}/, '$1 on <date>');
/**
 * Every CHA table's rows in insertion order without VARY's fields (BLOBs as hex, repos.stats without stage_ms), and the
 * chunks_fts count. Row counts are the array lengths, so one deepEqual compares the JSON results and the row counts.
 */
export function parityRows(dbFile: string): Record<string, unknown[]> {
  return sql(dbFile, (db) => {
    const out: Record<string, unknown[]> = {};
    for (const t of TABLES) {
      out[t] = (db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all() as Record<string, unknown>[]).map((r) => {
        for (const k of VARY[t] ?? []) delete r[k];
        for (const [k, v] of Object.entries(r)) if (v instanceof Uint8Array) r[k] = Buffer.from(v).toString('hex');
        if (t === 'repos') {
          const stats = JSON.parse(r.stats as string) as Record<string, unknown>;
          delete stats.stage_ms;
          r.stats = stats;
        }
        if (t === 'packs') for (const k of ['markdown', 'reviewed_markdown']) if (typeof r[k] === 'string') r[k] = packDate(r[k]);
        return r;
      });
    }
    out.chunks_fts = [(db.prepare('SELECT count(*) AS n FROM chunks_fts').get() as { n: number }).n];
    return out;
  });
}

/**
 * TC-126's automated part (NFR-20 by structure; TQ-21: keys cannot be sent into a webview), on an Ask view snapshot: no
 * element leaves or reorders the Tab sequence, one form whose one question box submits on Enter natively, and exactly the
 * Ask and Cancel buttons plus one native button per citation or lead (`openers`; O10), so Tab reaches every control in DOM
 * order and Enter or Space acts; no link, which would need an href to take focus.
 */
export function accessible(s: ViewSnapshot, openers: number): void {
  assert.deepEqual(s.tabindexes, []);
  assert.equal(s.tagCounts.form, 1);
  assert.equal(s.tagCounts.input, 1);
  assert.equal(s.tagCounts.button, 2 + openers);
  assert.equal(s.tagCounts.a, undefined);
}

/** Every file under a folder whose name passes `keep`, as latin1 text, for leak searches (06 section 3.4). */
export const filesUnder = (dir: string, keep: (name: string) => boolean = () => true): [string, string][] =>
  (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : [])
    .filter((e) => e.isFile() && keep(e.name)).map((e) => join(e.parentPath, e.name)).map((f) => [f, readFileSync(f, 'latin1')]);

/**
 * 06 section 2.2 for the calling describe(): it starts with an empty CHA storage folder and leaves CHA's user settings and
 * storage as it found them. Tests change settings at the Global target only, so nothing is written into a fixture (C21).
 * The HEAD hook (CHA-88) is paused, so no background `git rev-parse` races a suite's process counts, held git calls or
 * Purge; only the freshness suite (fresh/) runs it. Returns the accessor, available from the suite's first test on.
 */
export function freshSuite(): () => TestApi {
  let api: TestApi | undefined;
  const saved = new Map<string, unknown>();
  before(async () => {
    api = await activate();
    api.head.pause(true);
    rmSync(api.globalStorageUri.fsPath, { recursive: true, force: true });
    const cha = vscode.workspace.getConfiguration('cha');
    for (const key of Object.keys(manifest.contributes.configuration.properties)) {
      const name = key.replace(/^cha\./, '');
      saved.set(name, cha.inspect(name)?.globalValue);
    }
  });
  after(async () => {
    const cha = vscode.workspace.getConfiguration('cha');
    for (const [name, value] of saved) await cha.update(name, value, vscode.ConfigurationTarget.Global);
    if (api) rmSync(api.globalStorageUri.fsPath, { recursive: true, force: true });
  });
  return () => {
    if (!api) throw new Error('freshSuite(): the suite has not started');
    return api;
  };
}
