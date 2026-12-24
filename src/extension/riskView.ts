// The Knowledge Risk tree (FR-43; 04 section 3.13.5; Week 3 E10) and cha.openFile, which opens a file node. The tree is
// analysis.riskTree() of the report `cha risk` prints, on the same DD-15 snapshot (FR-50). It reads the database only: no
// model, no key, and no git but currentRepo()'s rev-parse (once per session) to find it (T14). Core loads on the first root request (NFR-16).
import { existsSync } from 'node:fs';
import * as vscode from 'vscode';
import type { RiskNode } from '../core/analysis';
import { currentRepo, indexingPct, log, readSettings, report, userMessage } from './host';
import { plain } from './state';

/** Test-mode handles (04 section 3.13.1; E8). */
export interface RiskViewApi {
  provider: vscode.TreeDataProvider<RiskNode>;
  view(): vscode.TreeView<RiskNode> | undefined;
}

const changed = new vscode.EventEmitter<void>();
let view: vscode.TreeView<RiskNode> | undefined;
// The last rendered report: cha.openFile opens only its paths, the kept files rows at its SHA (04 section 3.13.4 step 3).
let shown: { root: string; sha: string; paths: Set<string> } | undefined;

/** Reloads the tree: after an index, a purge or a cha.* settings change (DD-15 depends on the embedding settings). */
export const refreshRisk = (): void => changed.fire();

/** The report's tree and paths, or a message (an error, or indexing) with no nodes; [] alone shows the welcome content. */
async function read(): Promise<{ nodes: RiskNode[]; paths?: typeof shown; message?: string }> {
  if (indexingPct() !== undefined) return { nodes: [], message: 'Indexing… the tree refreshes when it finishes.' }; // T18
  try {
    const repo = await currentRepo();
    if (!existsSync(repo.dbFile)) return { nodes: [] }; // not indexed; only Index creates the file (NFR-16)
    const [{ parseConfig }, store, { riskReport, riskTree }] = await Promise.all([import('../core/config.js'), import('../core/store.js'),
      import('../core/analysis.js')]);
    const config = parseConfig(readSettings());
    const db = store.open(repo.dbFile, { create: false }); // open, read, close: no handle outlives the call (E6)
    try {
      const r = riskReport(db, store.pickSnapshot(db, config));
      log(`event=risk snapshot=${r.snapshot_id} modules=${r.modules.length} files=${r.files.length}`);
      return { nodes: riskTree(r), paths: { root: repo.root, sha: r.sha, paths: new Set(r.files.map((f) => f.path)) } };
    } finally {
      db.close();
    }
  } catch (e) {
    return { nodes: [], message: userMessage(e) || undefined }; // 04 section 5.4, in the view
  }
}

let loads = 0; // load() calls begun
/**
 * The root nodes. The shared state changes only once a read is complete, and only for the newest one: VS Code asks again
 * while a read is still out (a folder pick, an index start; its git call can outlast the next read's) and drops the older
 * nodes, so the older read must not leave its paths or message either.
 * ponytail: riskReport runs synchronously on the host thread. CHA-83's TC-125 times the whole read on the synthetic 5,000-file
 * fixture (50 modules; printed as riskTreeMs, about 0.03-0.12 s on the laptop); OFBiz itself is not read before
 * eval-v1-frozen (05 section 3.7). Page the report or cache it per snapshot if a larger repository stalls the host.
 */
async function load(): Promise<RiskNode[]> {
  const n = ++loads;
  const r = await read();
  if (n === loads) {
    shown = r.paths;
    if (view) view.message = r.message;
  }
  return r.nodes;
}

const provider: vscode.TreeDataProvider<RiskNode> = {
  onDidChangeTreeData: changed.event,
  getTreeItem(n) {
    const item = new vscode.TreeItem(n.label, !n.children?.length ? vscode.TreeItemCollapsibleState.None
      : n.kind === 'warnings' ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
    item.description = n.description; // plain strings only (T17): names and paths come from the repository
    item.tooltip = n.tooltip;
    if (n.path !== undefined) item.command = { command: 'cha.openFile', title: 'Open File', arguments: [n.path] };
    return item;
  },
  getChildren: (n) => (n ? n.children ?? [] : load()),
};

/**
 * cha.openFile (internal, T7, C23): any extension can call it with anything, so every call is checked: a string, a path of
 * the shown report, then safe, inside the root through any link and a regular file (protocol.workingTreePath, as a
 * citation). A refusal logs its reason only, never the value (04 section 9).
 */
async function openFile(p: unknown): Promise<void> {
  const reject = (reason: string) => log(`event=open_reject source=risk reason=${reason}`, 'warn');
  const r = shown;
  if (typeof p !== 'string') return reject('bad_type');
  if (!r?.paths.has(p)) return reject('unknown_path');
  try {
    const { workingTreePath } = await import('./protocol.js');
    const w = workingTreePath(r.root, p);
    if ('reject' in w) return reject(w.reject);
    if ('missing' in w) { // 04 section 3.13.4 step 5
      log('event=open source=risk result=missing');
      void vscode.window.showErrorMessage(`${plain(p)} is not in the working tree. The index is at commit ${r.sha}.`); // SEC-15
      return;
    }
    await vscode.window.showTextDocument(vscode.Uri.file(w.abs), { preview: true });
    log('event=open source=risk result=opened');
  } catch (e) {
    report(e);
  }
}

/** Registered by activate(): the view, its change event and cha.openFile. Nothing is read until the view asks (NFR-16). */
export function registerRiskView(): vscode.Disposable {
  view = vscode.window.createTreeView('cha.risk', { treeDataProvider: provider });
  return vscode.Disposable.from(view, changed, vscode.commands.registerCommand('cha.openFile', openFile));
}

export const riskViewApi: RiskViewApi = { provider, view: () => view };
