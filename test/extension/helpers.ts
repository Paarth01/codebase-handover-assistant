// Shared helpers of the extension tests (Week 3 E4). The tests run inside the extension host and load vscode from the
// same extension folder as dist/extension.js, so they share its API object: a window function replaced here is the one
// CHA calls (TQ-19; checked in content/harness.test.ts).
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { repoRoot } from '../../src/core/git';
import { Db, type Database, type RepoRow } from '../../src/core/store';
import type { TestApi } from '../../src/extension/extension';
import { repoKey } from '../../src/extension/state';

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

/** Every file under a folder whose name passes `keep`, as latin1 text, for leak searches (06 section 3.4). */
export const filesUnder = (dir: string, keep: (name: string) => boolean = () => true): [string, string][] =>
  (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : [])
    .filter((e) => e.isFile() && keep(e.name)).map((e) => join(e.parentPath, e.name)).map((f) => [f, readFileSync(f, 'latin1')]);

/**
 * 06 section 2.2 for the calling describe(): it starts with an empty CHA storage folder and leaves CHA's user settings and
 * storage as it found them. Tests change settings at the Global target only, so nothing is written into a fixture (C21).
 * Returns the accessor, available from the suite's first test on.
 */
export function freshSuite(): () => TestApi {
  let api: TestApi | undefined;
  const saved = new Map<string, unknown>();
  before(async () => {
    api = await activate();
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
