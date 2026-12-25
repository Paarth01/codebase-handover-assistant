// CHA-77, the Knowledge Risk tree (FR-43, SEC-12; TC-114 and the tree parts of TC-88 and TC-89) in the history workspace,
// on a snapshot the extension indexes itself from the recorder's synthetic cassettes (Week 3 E4). The expected values are
// the CLI's own `cha risk --module owner --json` (FR-50).
import * as assert from 'node:assert/strict';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import { riskTree, type RiskNode, type RiskReport } from '../../../src/core/analysis';
import { EXT, expected, freshSuite, indexHistory, logCount as logCountOf, logged, logText, messages, parityRows, sql, workspaceDb } from '../helpers';

interface Expected { heads: { history: string }; cli: { history: { risk: { owner: RiskReport; all: RiskReport } } } }

const OWNER_SERVICE = 'src/owner/OwnerService.java';
const walk = (nodes: RiskNode[]): RiskNode[] => nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);

describe('Knowledge Risk tree in the history workspace (CHA-77; FR-43, SEC-12)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  let root = '';
  let dbFile = '';

  before(async () => ({ root, dbFile } = await workspaceDb(api())));

  const roots = async () => (await api().risk.provider.getChildren()) ?? [];
  const item = (n: RiskNode) => api().risk.provider.getTreeItem(n) as vscode.TreeItem;
  const message = () => api().risk.view()?.message;
  const open = (arg: unknown) => messages(() => vscode.commands.executeCommand('cha.openFile', arg));
  const active = () => vscode.window.activeTextEditor?.document.uri.fsPath;
  const closeEditors = () => vscode.commands.executeCommand('workbench.action.closeAllEditors');
  const logCount = (part: string, before: string, n: number) => logCountOf(api(), part, before, n);
  const update = (key: string, value: unknown) => vscode.workspace.getConfiguration('cha').update(key, value, vscode.ConfigurationTarget.Global);

  it('not indexed: no nodes and no message, so the welcome content shows; no database file is created (NFR-16, T15)', async () => {
    assert.deepEqual(await roots(), []);
    assert.equal(message(), undefined);
    assert.equal(existsSync(dbFile), false);
  });

  it('TC-114: owner at 75% with 3 island and 1 no-clear-author file nodes, equal to cha risk --module owner --json', async () => {
    await indexHistory();
    const tree = await roots();
    const cli = exp.cli.history.risk.owner;
    assert.equal(message(), undefined);
    assert.deepEqual(tree.map((n) => [n.kind, n.label]), [['repository', 'Repository'], ['warnings', 'Warnings'], ['module', 'owner'],
      ['module', 'vet'], ['module', '(root)'], ['excluded', 'Excluded identities (bots)']]);
    const owner = tree[2]!;
    assert.deepEqual(owner.data, cli.modules[0]); // FR-50: the same core result as the CLI
    assert.deepEqual(owner.children!.map((f) => f.data), cli.files);
    assert.equal(owner.description, '75% islands (3 of 4) · truck factor inconclusive');
    assert.deepEqual(owner.children!.map((f) => f.description!.split(' · ')[0]), ['no clear author', 'island', 'island', 'island']);
    // CHA-37 (TC-24 b, 06 3.2): OwnerDefaults, OwnerMapper, OwnerService, OwnerValidator by path rank 4, 3, 2, 1.
    assert.deepEqual(owner.children!.map((f) => f.description!.split(' · ').at(-1)), ['hotspot 4', 'hotspot 3', 'hotspot 2', 'hotspot 1']);
    assert.equal(tree[0]!.description, `truck factor inconclusive · commit ${exp.heads.history.slice(0, 7)}`);
    const warnings = tree[1]!.children!.map((w) => w.label);
    assert.equal(warnings.length, 2);
    assert.match(warnings[0]!, /^Thin history: 30 commits, 5 non-bot authors/);
    assert.equal(warnings[1], "Possible unmerged aliases: Asha Rao / Asha Rae. Map them in the repository's .mailmap.");
    assert.equal(tree[5]!.description, 'dependabot[bot]');
    // Tree items: plain strings, modules collapsed, warnings expanded, a file opens through cha.openFile only.
    const states = tree.map((n) => item(n).collapsibleState);
    const { None, Collapsed, Expanded } = vscode.TreeItemCollapsibleState;
    assert.deepEqual(states, [None, Expanded, Collapsed, Collapsed, Collapsed, None]);
    const file = owner.children![2]!;
    assert.deepEqual(item(file).command, { command: 'cha.openFile', title: 'Open File', arguments: [OWNER_SERVICE] });
    assert.deepEqual(walk(tree).filter((n) => item(n).command !== undefined).map((n) => n.kind), Array<string>(7).fill('file'));
  });

  it('TC-124: Index ↔ cha index on authorship data (every table), and the whole tree is the CLI\'s cha risk --json report\'s (FR-50)', async () => {
    assert.deepEqual(parityRows(dbFile), parityRows(join(EXT, 'cli-history.sqlite'))); // timestamps and author hashes excluded
    const plain = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown; // the report as JSON, as the CLI printed it
    assert.deepEqual(plain(await roots()), plain(riskTree(exp.cli.history.risk.all)));
  });

  it('TC-114, TC-88, TC-89 (tree): no person node, no per-person figure, no "@" or fixture e-mail in any label, description or tooltip', async () => {
    const nodes = walk(await roots());
    const authors = sql(dbFile, (db) => db.prepare('SELECT display_name FROM authors').all() as { display_name: string }[]);
    const names = authors.map((a) => a.display_name);
    assert.equal(names.length, 6);
    assert.deepEqual(nodes.filter((n) => names.includes(n.label)), []);
    for (const i of nodes.map(item)) {
      for (const s of [i.label, i.description, i.tooltip]) {
        if (s === undefined) continue;
        assert.equal(typeof s, 'string'); // never a MarkdownString (T17)
        assert.ok(!(s as string).includes('@'), s as string);
      }
    }
    assert.deepEqual(nodes.flatMap((n) => [n.description ?? '', n.tooltip ?? '']).filter((s) => /\b(revisions|score|rank \d|commits by)\b/i.test(s)), []);
  });

  it('selecting a file node opens the working-tree file (FR-43, T7)', async () => {
    await closeEditors();
    const file = walk(await roots()).find((n) => n.path === OWNER_SERVICE)!;
    const before = logText(api());
    const cmd = item(file).command!;
    await vscode.commands.executeCommand(cmd.command, ...(cmd.arguments as unknown[]));
    assert.equal(relative(active()!, join(root, OWNER_SERVICE)), '');
    await logCount('event=open source=risk result=opened', before, 1);
  });

  it('T12: the tree reloads by itself at the start and the end of an index and on a cha.* settings change', async () => {
    let fired = 0;
    const sub = api().risk.provider.onDidChangeTreeData!(() => fired++);
    try {
      // The snapshot is ready, so the command returns at once; it still reloads the tree as it starts and as it ends.
      const { result } = await messages(() => vscode.commands.executeCommand<{ status: string } | undefined>('cha.index'));
      assert.equal(result?.status, 'ready');
      assert.ok(fired >= 2, `${fired} reloads`);
      fired = 0;
      await update('judgeModel', 'cha-test-judge');
      await update('judgeModel', undefined);
      for (let i = 0; i < 50 && fired < 1; i++) await new Promise((r) => setTimeout(r, 100));
      assert.ok(fired >= 1, `${fired} reloads`);
    } finally {
      sub.dispose();
    }
  });

  it('C23: cha.openFile refuses anything but a path of the shown report, opens nothing and logs only the reason', async () => {
    await roots();
    await closeEditors();
    const before = logText(api());
    const forged = ['../../outside.txt', join(root, OWNER_SERVICE), 'src/owner/Nope.java', 'src/owner/Owner\0Service.java', 'SRC/owner/OwnerService.java',
      42, undefined, [OWNER_SERVICE], { path: OWNER_SERVICE }];
    for (const x of forged) assert.deepEqual(await open(x), { result: undefined, info: [], warning: [], error: [] });
    assert.equal(vscode.window.activeTextEditor, undefined);
    await logCount('event=open_reject source=risk reason=unknown_path', before, 5);
    await logCount('event=open_reject source=risk reason=bad_type', before, 4);
    const added = logText(api()).slice(before.length);
    for (const part of ['outside', 'Nope', 'OwnerService', root]) assert.ok(!added.includes(part), part);
  });

  it('a file missing from the working tree: an error naming the snapshot SHA, nothing opens (04 section 3.13.4 step 5)', async () => {
    await roots();
    await closeEditors();
    const file = join(root, OWNER_SERVICE);
    renameSync(file, `${file}.moved`);
    try {
      const shown = await open(OWNER_SERVICE);
      assert.deepEqual(shown.error, [`${OWNER_SERVICE} is not in the working tree. The index is at commit ${exp.heads.history}.`]);
      assert.equal(vscode.window.activeTextEditor, undefined);
    } finally {
      renameSync(`${file}.moved`, file);
    }
    await logged(api(), /event=open source=risk result=missing/);
  });

  it('a tampered files row reaches cha.openFile as a report path, and the path check still refuses it (T7, F4)', async () => {
    const outside = '../outside.txt';
    sql(dbFile, (db) => db.prepare('UPDATE files SET path = ? WHERE path = ?').run(outside, OWNER_SERVICE), true);
    try {
      assert.ok(walk(await roots()).some((n) => n.path === outside)); // now a path of the shown report
      await closeEditors();
      const before = logText(api());
      assert.deepEqual(await open(outside), { result: undefined, info: [], warning: [], error: [] });
      assert.equal(vscode.window.activeTextEditor, undefined);
      await logCount('event=open_reject source=risk reason=unsafe_path', before, 1);
    } finally {
      sql(dbFile, (db) => db.prepare('UPDATE files SET path = ? WHERE path = ?').run(OWNER_SERVICE, outside), true);
    }
  });

  it('C10: a snapshot from before the analysis stage shows a message with the command titles, and no node', async () => {
    sql(dbFile, (db) => db.prepare("UPDATE repos SET stats = json_remove(stats, '$.doa_files')").run(), true);
    assert.deepEqual(await roots(), []);
    assert.match(message() ?? '', /remove it with CHA: Purge Index and index again with CHA: Index Repository\.$/);
    assert.deepEqual((await open(OWNER_SERVICE)).error, []); // no report shown, so no path is known
    assert.equal(vscode.window.activeTextEditor, undefined);
  });

  it('the database deleted: no nodes and no message again', async () => {
    rmSync(dbFile);
    assert.deepEqual(await roots(), []);
    assert.equal(message(), undefined);
  });
});
