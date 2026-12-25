// CHA-78, the Open Questions tree (FR-44, FR-29, UC-06; TC-115, TC-124's question pair, TC-58's tree part) in the history
// workspace: the open questions of the owner pack (1 refusal, 1 no-clear-author, 3 island; design D1), changed through the
// tree's commands as the recorder changed them through `cha pack --question` (test/extension/record.mts), and compared with
// the CLI's `--questions --json` after each step (FR-50).
import * as assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import type { QuestionCounts, QuestionView } from '../../../src/core/pack';
import type { QuestionNode } from '../../../src/extension/state';
import { expected, freshSuite, inputs, logCount, logText, packHistory, parityRows, sql, stub, withUi, workspaceDb } from '../helpers';

type Listed = { questions: QuestionView[]; counts: QuestionCounts[] };
interface Expected {
  packs: {
    module: string; transitions: { index: number; set: 'answered' | 'escalated' | 'dropped'; text: string; role: string }[];
    cli: { questionsDb: string; questions: { before: Listed; after: Listed[] } };
  };
}
const COMMAND = { answered: 'cha.question.answer', escalated: 'cha.question.escalate', dropped: 'cha.question.drop' } as const;
const CHANGED = 'The Open Questions tree changed: try again.';

describe('Open Questions tree in the history workspace (CHA-78; FR-44, FR-29, TC-115)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  const cli = exp.packs.cli.questions;
  const owner = cli.before.questions.filter((q) => q.module === exp.packs.module);
  let root = '';
  let dbFile = '';
  let stale: QuestionNode | undefined;

  before(async () => ({ root, dbFile } = await workspaceDb(api())));

  const roots = async () => (await api().questions.provider.getChildren()) ?? [];
  const item = (n: QuestionNode) => api().questions.provider.getTreeItem(n) as vscode.TreeItem;
  const message = () => api().questions.view()?.message;
  const walk = (nodes: QuestionNode[]): QuestionNode[] => nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);
  const node = async (id: number) => walk(await roots()).find((n) => n.kind === 'question' && n.id === id)!;
  /** Per module, the counts as the CLI prints them and the question ids of each status group, read from the tree. */
  const shape = (nodes: QuestionNode[]) => nodes.map((m) => ({
    module: m.label, counts: Object.fromEntries(m.children!.map((g) => [g.label, Number(g.description)])),
    ids: Object.fromEntries(m.children!.map((g) => [g.label, (g.children ?? []).map((q) => q.id)])),
  }));
  const cliShape = (l: Listed) => l.counts.map((c) => ({
    module: c.module, counts: { open: c.open, escalated: c.escalated, answered: c.answered, dropped: c.dropped },
    ids: Object.fromEntries((['open', 'escalated', 'answered', 'dropped'] as const)
      .map((s) => [s, l.questions.filter((q) => q.module === c.module && q.status === s).map((q) => q.id)])),
  }));
  const row = (id: number) => sql(dbFile, (db) => ({ ...db.prepare('SELECT status, answer_text, answerer_role, status_changed_at FROM open_questions WHERE id = ?').get(id) }));
  /** Runs a transition command on `target` with the two input boxes answered in order. */
  async function change(to: keyof typeof COMMAND, target: unknown, ...answers: (string | undefined)[]) {
    const box = inputs(...answers);
    try {
      const { result, shown } = await withUi(undefined, () => vscode.commands.executeCommand<QuestionView | undefined>(COMMAND[to], target));
      return { result, shown, titles: box.titles };
    } finally {
      box.restore();
    }
  }

  it('Q1: not indexed, no nodes and no message (the welcome shows); no database file (NFR-16)', async () => {
    assert.deepEqual(await roots(), []);
    assert.equal(message(), undefined);
    assert.equal(existsSync(dbFile), false);
  });

  it('Q2 FR-44, FR-28: after Generate, owner with its four status groups and the CLI\'s counts and questions in its order', async () => {
    let fired = 0;
    const sub = api().questions.provider.onDidChangeTreeData!(() => fired++);
    try {
      await packHistory(api());
    } finally {
      sub.dispose();
    }
    assert.ok(fired >= 1, `${fired} reloads`); // the tree reloaded by itself after Generate (04:1175)
    // D1: five questions, 1 refusal, 1 no-clear-author, 3 island (TC-115's fixture), as the CLI printed them
    assert.deepEqual(owner.map((q) => q.risk_kind ?? q.source).sort(), ['island', 'island', 'island', 'no_clear_author', 'refusal']);
    const tree = await roots();
    assert.equal(message(), undefined);
    assert.deepEqual(tree.map((m) => [m.label, m.description]), [['owner', '5 open · 0 escalated · 0 answered · 0 dropped']]);
    assert.deepEqual(shape(tree), cliShape(cli.before));
    const questions = walk(tree).filter((n) => n.kind === 'question');
    assert.deepEqual(questions.map((n) => n.label), owner.map((q) => q.question));
    assert.deepEqual(questions.map((n) => item(n).contextValue), Array<string>(5).fill('question.open'));
    const { None, Collapsed } = vscode.TreeItemCollapsibleState;
    assert.deepEqual([tree[0]!, ...tree[0]!.children!].map((n) => item(n).collapsibleState), [Collapsed, Collapsed, None, None, None]);
  });

  it('Q3 FR-44, FR-42 rules: selecting a question opens its first file; a forged or unknown id opens nothing and logs no path', async () => {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    const first = await node(owner.find((q) => q.files.length > 0)!.id);
    const cmd = item(first).command!;
    assert.equal(cmd.command, 'cha.question.open');
    const before = logText(api());
    await vscode.commands.executeCommand(cmd.command, ...(cmd.arguments as unknown[]));
    assert.equal(relative(vscode.window.activeTextEditor!.document.uri.fsPath, join(root, first.path!)), '');
    await logCount(api(), 'event=open source=questions result=opened', before, 1);
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    const forged = logText(api());
    for (const x of [99, '1', undefined, { id: first.id }]) await vscode.commands.executeCommand('cha.question.open', x);
    assert.equal(vscode.window.activeTextEditor, undefined);
    await logCount(api(), 'event=open_reject source=questions reason=unknown_question', forged, 4);
    assert.ok(!logText(api()).slice(forged.length).includes(first.path!));
  });

  it('Q4 TC-115: Mark Answered asks the answer and the role; 4 open and 1 answered, as `cha pack --question` left them', async () => {
    const t = exp.packs.transitions[0]!;
    stale = await node(owner[t.index]!.id);
    const before = logText(api());
    const { result, shown, titles } = await change(t.set, stale, t.text, t.role);
    assert.deepEqual([result?.id, result?.status, shown.error, shown.warning], [stale.id, 'answered', [], []]);
    assert.deepEqual(titles, ['CHA: Mark Answered', 'CHA: Mark Answered']);
    const tree = await roots();
    assert.equal(tree[0]!.description, '4 open · 0 escalated · 1 answered · 0 dropped');
    assert.deepEqual(shape(tree), cliShape(cli.after[0]!));
    assert.equal(item(await node(stale.id!)).contextValue, 'question.answered');
    assert.deepEqual(row(stale.id!).answer_text, t.text);
    await logCount(api(), `event=question id=${stale.id} from=open to=answered`, before, 1);
  });

  it('Q5 UC-06 3c: an answered question offers no transition, and core refuses one requested anyway; the row is unchanged', async () => {
    const answered = await node(stale!.id!);
    const was = row(answered.id!);
    const { result, shown } = await change('escalated', answered, 'More to say.', 'KT lead');
    assert.equal(result, undefined);
    assert.deepEqual(shown.error, [`Question ${answered.id} is answered: answered -> escalated is not allowed (open -> answered, escalated or dropped; `
      + 'escalated -> answered or dropped).']);
    assert.deepEqual(row(answered.id!), was);
  });

  it('Q6 FR-29, TC-124 question pair: Escalate then Drop; the counts and every table equal the CLI\'s (FR-50)', async () => {
    for (const t of exp.packs.transitions.slice(1)) {
      const { result, shown } = await change(t.set, await node(owner[t.index]!.id), t.text, t.role);
      assert.deepEqual([result?.status, shown.error, shown.warning], [t.set, [], []]);
    }
    const tree = await roots();
    assert.equal(tree[0]!.description, '2 open · 1 escalated · 1 answered · 1 dropped');
    assert.deepEqual(shape(tree), cliShape(cli.after[2]!));
    assert.equal(item(await node(owner[1]!.id)).contextValue, 'question.escalated');
    assert.deepEqual(parityRows(dbFile), parityRows(exp.packs.cli.questionsDb)); // timestamps and author hashes excluded
  });

  it('Q7 FR-44: a dismissed input box (the text, then the role) changes nothing and logs no change', async () => {
    const open = (await roots())[0]!.children![0]!.children![0]!;
    const was = row(open.id!);
    const before = logText(api());
    for (const answers of [[undefined], ['An answer.', undefined]]) {
      const { result, shown } = await change('answered', await node(open.id!), ...answers);
      assert.deepEqual([result, shown.error, shown.warning], [undefined, [], []]);
    }
    assert.deepEqual(row(open.id!), was);
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(!logText(api()).slice(before.length).includes('event=question '));
  });

  it('Q8: an element of an earlier load whose question changed since, or a forged one, is refused before any prompt', async () => {
    const before = logText(api());
    const was = row(stale!.id!);
    for (const target of [stale, { ...stale, label: 'x' }, { id: stale!.id }, 7, undefined]) {
      const { result, shown, titles } = await change('dropped', target, 'Gone.', 'KT lead');
      assert.deepEqual([result, shown.warning, titles], [undefined, [CHANGED], []]);
    }
    assert.deepEqual(row(stale!.id!), was);
    await logCount(api(), 'event=question_reject reason=unknown_question', before, 5);
  });

  it('Q9 TC-58 (tree part): no label, description or tooltip names completion or a sign-off; plain strings only', async () => {
    const items = walk(await roots()).map(item);
    assert.ok(items.length > 5);
    for (const i of items) {
      for (const s of [i.label, i.description, i.tooltip]) {
        if (s === undefined) continue;
        assert.equal(typeof s, 'string'); // never a MarkdownString (T17)
        assert.doesNotMatch(s as string, /sign.?off|complete/i);
      }
    }
  });

  it('Q10 T18: while this window indexes, the tree shows the indexing message and no node; it fills again after', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let reached = false;
    const restore = stub('withProgress', ((_o: unknown, task: (p: unknown, t: vscode.CancellationToken) => Thenable<unknown>) => {
      reached = true;
      return gate.then(() => task({ report: () => undefined }, new vscode.CancellationTokenSource().token));
    }) as never);
    let indexing: Thenable<unknown> | undefined;
    try {
      indexing = vscode.commands.executeCommand('cha.index');
      for (let i = 0; i < 200 && !reached; i++) await new Promise((r) => setTimeout(r, 50));
      assert.ok(reached, 'the index never reached its progress notification');
      assert.deepEqual(await roots(), []);
      assert.equal(message(), 'Indexing… the tree refreshes when it finishes.');
    } finally {
      release();
      restore();
    }
    await indexing;
    assert.deepEqual(shape(await roots()), cliShape(cli.after[2]!));
    assert.equal(message(), undefined);
    await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors'); // the last test: no pack tab open (critique)
  });
});
