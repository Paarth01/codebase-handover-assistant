// CHA-78, the Open Questions tree (FR-44, FR-29, UC-06; 04 section 3.13.5): core's listQuestions and questionCounts for the
// whole database file (Week 5 G4 P2, G6: no snapshot pick), as `cha pack --questions` prints them (FR-50), and Mark Answered,
// Escalate and Drop through core's setQuestion, which re-checks every transition (UC-06 3c). The manifest offers only the
// transitions core allows (contextValue question.<status>; repo-rules.test.mts ties the menus to TRANSITIONS). It reads the
// database only, and core loads on the first root request (NFR-16).
import { existsSync } from 'node:fs';
import * as vscode from 'vscode';
import type { QuestionView } from '../core/pack';
import { currentRepo, indexingPct, log, report, userMessage } from './host';
import { packCommand } from './packs';
import { plain, questionTree, type QuestionNode } from './state';

/** Test-mode handles (04 section 3.13.1). */
export interface QuestionsViewApi {
  provider: vscode.TreeDataProvider<QuestionNode>;
  view(): vscode.TreeView<QuestionNode> | undefined;
}

const changed = new vscode.EventEmitter<void>();
let view: vscode.TreeView<QuestionNode> | undefined;
// The newest load: the commands act only on its questions, looked up by ID (an element or argument is never trusted).
let shown: { root: string; dbFile: string; byId: Map<number, QuestionNode> } | undefined;

/** Reloads the tree: after Index, Generate, a status change, Purge, and a settings or folder change (04:1175). */
export const refreshQuestions = (): void => changed.fire();

/** The tree and its questions, or a message (an error, or indexing) with no nodes; [] alone shows the welcome content. */
async function read(): Promise<{ nodes: QuestionNode[]; shown?: typeof shown; message?: string }> {
  if (indexingPct() !== undefined) return { nodes: [], message: 'Indexing… the tree refreshes when it finishes.' }; // T18
  try {
    const repo = await currentRepo();
    if (!existsSync(repo.dbFile)) return { nodes: [] }; // not indexed; only Index creates the file (NFR-16)
    const [store, pack] = await Promise.all([import('../core/store.js'), import('../core/pack.js')]);
    const db = store.open(repo.dbFile, { create: false }); // open, read, close (E6)
    try {
      const questions = pack.listQuestions(db);
      const nodes = questionTree(questions, pack.questionCounts(db));
      log(`event=questions modules=${nodes.length} questions=${questions.length}`);
      const byId = new Map(nodes.flatMap((m) => m.children!.flatMap((g) => g.children ?? [])).map((n) => [n.id!, n]));
      return { nodes, shown: { root: repo.root, dbFile: repo.dbFile, byId } };
    } finally {
      db.close();
    }
  } catch (e) {
    return { nodes: [], message: userMessage(e) || undefined }; // 04 section 5.4, in the view
  }
}

let loads = 0;
/**
 * The root nodes; only the newest load sets the shared state (riskView.ts's rule: VS Code asks again while a read is out).
 * ponytail: these lines repeat riskView's load() rather than share it, which would touch the Week 3 tree.
 */
async function load(): Promise<QuestionNode[]> {
  const n = ++loads;
  const r = await read();
  if (n === loads) {
    shown = r.shown;
    if (view) view.message = r.message;
  }
  return r.nodes;
}

const provider: vscode.TreeDataProvider<QuestionNode> = {
  onDidChangeTreeData: changed.event,
  getTreeItem(n) {
    const item = new vscode.TreeItem(n.label, n.children?.length ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None);
    item.description = n.description; // plain strings only (T17): question text and paths come from the repository and the user
    item.tooltip = n.tooltip;
    if (n.kind === 'question') {
      item.contextValue = `question.${n.status}`; // the manifest's menus offer TRANSITIONS[status] only (04:1174)
      if (n.path !== undefined) item.command = { command: 'cha.question.open', title: 'Open File', arguments: [n.id] };
    }
    return item;
  },
  getChildren: (n) => (n ? n.children ?? [] : load()),
};

/**
 * cha.question.open (internal; riskView's cha.openFile rules): an ID of the shown tree, then its first file, checked as a
 * citation's (protocol.workingTreePath). A refusal logs its reason only, never the value. Questions carry no line range, so
 * nothing is selected.
 */
async function openQuestion(id: unknown): Promise<void> {
  const reject = (reason: string) => log(`event=open_reject source=questions reason=${reason}`, 'warn');
  const s = shown;
  const n = typeof id === 'number' ? s?.byId.get(id) : undefined;
  if (!s || !n?.path) return reject('unknown_question');
  try {
    const { workingTreePath } = await import('./protocol.js');
    const w = workingTreePath(s.root, n.path);
    if ('reject' in w) return reject(w.reject);
    if ('missing' in w) { // the SHA of the question's own snapshot: questions are file-wide (G6)
      log('event=open source=questions result=missing');
      const store = await import('../core/store.js');
      const db = store.open(s.dbFile, { create: false });
      let sha: string;
      try {
        const q = store.getQuestion(db, n.id!);
        if (!q) return reject('unknown_question');
        sha = store.getSnapshot(db, q.repo_id).sha;
      } finally {
        db.close();
      }
      void vscode.window.showErrorMessage(`${plain(n.path)} is not in the working tree. The question was raised at commit ${sha}.`); // SEC-15
      return;
    }
    await vscode.window.showTextDocument(vscode.Uri.file(w.abs), { preview: true });
    log('event=open source=questions result=opened');
  } catch (e) {
    report(e);
  }
}

const PROMPTS = {
  answered: ['CHA: Mark Answered', 'Answer, as given by the outgoing team'],
  escalated: ['CHA: Escalate', 'Escalation note: who was asked, what is still unknown'],
  dropped: ['CHA: Drop', 'Reason the question no longer matters'],
} as const;

/**
 * FR-29, FR-44: the text and the answerer's role in two input boxes, then core's setQuestion, the same call as
 * `cha pack --question --set` (FR-50), which refuses a transition outside TRANSITIONS (UC-06 3c). The element is compared by
 * value with the newest load (VS Code reloads the tree itself, so a menu's element may come from an earlier load): a forged
 * one, or one whose question changed since, is refused with a warning before any prompt. Runs inside packCommand, so this
 * window's Purge cannot fall between the prompts and the UPDATE. Returns the changed question (tests).
 */
async function transition(to: keyof typeof PROMPTS, node: unknown): Promise<QuestionView | undefined> {
  return packCommand(async () => {
    const s = shown;
    const n = typeof node === 'object' && node !== null ? node as Partial<QuestionNode> : undefined;
    const cur = typeof n?.id === 'number' ? s?.byId.get(n.id) : undefined;
    if (!s || !cur || cur.status !== n!.status || cur.label !== n!.label) {
      log('event=question_reject reason=unknown_question', 'warn');
      void vscode.window.showWarningMessage('The Open Questions tree changed: try again.');
      refreshQuestions();
      return undefined;
    }
    const [title, prompt] = PROMPTS[to];
    const nonBlank = (v: string) => (v.trim() ? undefined : 'Required.');
    const text = (await vscode.window.showInputBox({ title, prompt, ignoreFocusOut: true, validateInput: nonBlank }))?.trim();
    if (!text) return undefined;
    const role = (await vscode.window.showInputBox({
      title, prompt: "Answerer's role, for example outgoing expert (a role, not a name)", ignoreFocusOut: true, validateInput: nonBlank,
    }))?.trim();
    if (!role) return undefined;
    try {
      const [store, pack] = await Promise.all([import('../core/store.js'), import('../core/pack.js')]);
      const db = store.open(s.dbFile, { create: false });
      try {
        const { question, from } = pack.setQuestion(db, cur.id!, to, text, role);
        log(`event=question id=${question.id} from=${from} to=${to}`);
        return question;
      } finally {
        db.close();
      }
    } catch (e) {
      report(e);
      return undefined;
    } finally {
      refreshQuestions(); // the tree shows the change; no information message
    }
  });
}

/** Registered by activate(): the view, its change event and the four commands. Nothing is read until the view asks (NFR-16). */
export function registerQuestionsView(): vscode.Disposable {
  view = vscode.window.createTreeView('cha.questions', { treeDataProvider: provider });
  return vscode.Disposable.from(view, changed,
    vscode.commands.registerCommand('cha.question.open', openQuestion),
    vscode.commands.registerCommand('cha.question.answer', (n: unknown) => transition('answered', n)),
    vscode.commands.registerCommand('cha.question.escalate', (n: unknown) => transition('escalated', n)),
    vscode.commands.registerCommand('cha.question.drop', (n: unknown) => transition('dropped', n)));
}

export const questionsViewApi: QuestionsViewApi = { provider, view: () => view };
