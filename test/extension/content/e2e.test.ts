// TC-128 (FR-35, FR-01; 07 CHA-86): one replay run through the whole extension path in fresh storage, with no API key and
// the fetch guard as the spy (SEC-18, TC-122's replay half): Index -> Ask -> open a citation -> Knowledge Risk tree -> Purge.
// Also TC-127's extension half (SEC-08: listings of the workspace, CHA's storage folder and the host's temporary folder
// before and after) and TC-126's automated keyboard structure in the answer state (NFR-20, TQ-21; the refusal state is
// index-ask.test.ts's). Replay shows no egress notice (CHA-82 D1), so TC-128's "notice accepted" is amended (design F9).
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import * as vscode from 'vscode';
import type { RiskNode } from '../../../src/core/analysis';
import type { AskResult } from '../../../src/core/answer';
import { PROVIDER_COPIES_NOTICE, type RepoRow } from '../../../src/core/store';
import { API_KEY } from '../../../src/extension/state';
import {
  accessible, expected, fetchAttempts, filesUnder, freshSuite, logCount, logText, setEnv, sql, withUi, workspaceDb, type Shown,
} from '../helpers';

interface Expected {
  heads: { content: string };
  uncommittedEdit: string;
  questions: { answer: string };
  cli: { content: { ask: { answer: AskResult } } };
}
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';

describe('the extension end to end in replay: Index, Ask, open a citation, the risk tree, Purge (CHA-86; TC-128)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  const P = exp.heads.content;
  let root = '';
  let dbFile = '';
  let hostTemp = '';

  before(async () => {
    ({ root, dbFile } = await workspaceDb(api()));
    await api().secrets.delete(API_KEY); // whatever an earlier suite left: this run has no key (E1)
    hostTemp = mkdtempSync(join(tmpdir(), 'cha-e2e-temp-'));
  });
  after(() => rmSync(hostTemp, { recursive: true, force: true }));

  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  const files = (dir: string) => filesUnder(dir).map(([f]) => relative(dir, f)).sort();

  it('TC-128, TC-122 (replay), TC-127 (extension), TC-126 (structure): every step succeeds with no key and no request', async () => {
    const storage = api().globalStorageUri.fsPath;
    assert.match(P, /^[0-9a-f]{40}$/);
    assert.equal(await api().secrets.get(API_KEY), undefined);
    assert.deepEqual([process.env.GEMINI_API_KEY, process.env.CHA_LLM_MODE], [undefined, 'replay']);
    assert.deepEqual(fetchAttempts(), []);
    const workspace = git('status', '--porcelain', '--ignored', '--untracked-files=all');
    assert.match(workspace, new RegExp(`^ M ${OWNER}$`, 'm')); // the uncommitted edit is there
    assert.deepEqual(files(storage), []);
    const log0 = logText(api());
    // TC-127's temporary folder: this host's, where CHA's code (and the git it starts) would write; a private one for the
    // chain, so other processes' temporary files are not counted. ponytail: SQLite on Linux keeps the TMPDIR it read when it
    // loaded, and unlinks its temporary files as it opens them, so they are never listed anywhere.
    const undoEnv = setEnv({ TEMP: hostTemp, TMP: hostTemp, TMPDIR: hostTemp });
    let snapshot: RepoRow | undefined;
    let removed: string[] | undefined;
    let midChain: string[] = [];
    const planted = [dbFile.replace(/\.sqlite$/, '.packs'), `${dbFile}-journal`];
    let shown: Shown;
    try {
      assert.equal(tmpdir(), hostTemp);
      ({ shown } = await withUi('public', async () => {
        // Index (FR-01): HEAD resolved to its full SHA, read from the object store, never the work tree.
        snapshot = await vscode.commands.executeCommand<RepoRow | undefined>('cha.index');
        assert.equal(snapshot?.status, 'ready', JSON.stringify(snapshot));
        assert.deepEqual(sql(dbFile, (db) => db.prepare('SELECT sha FROM repos').all().map((r) => r.sha)), [P]);
        assert.equal(sql(dbFile, (db) => (db.prepare('SELECT count(*) AS n FROM chunks WHERE instr(text, ?) > 0').get(exp.uncommittedEdit) as { n: number }).n), 0);

        // Ask (FR-41), in the view shown and loaded: snapshot() reads the live document.
        await vscode.commands.executeCommand('cha.ask.focus');
        await api().askView.ready();
        assert.equal(await api().askView.receive({ type: 'ask', requestId: 'e2e-answer', question: exp.questions.answer }), undefined);
        const s = await api().askView.snapshot();
        for (const part of [`Answer at commit ${P}`, 'First.', `verified at ${P.slice(0, 7)}`]) assert.ok(s.text.includes(part), part);
        accessible(s, exp.cli.content.ask.answer.claims.flatMap((c) => c.citations).length); // TC-126

        // Open a citation (FR-42): the message a citation button's click, and so Enter on it, posts (ask.ts opener).
        await vscode.commands.executeCommand('workbench.action.closeAllEditors');
        const qaId = sql(dbFile, (db) => (db.prepare('SELECT max(id) AS id FROM qa_log WHERE question = ?').get(exp.questions.answer) as { id: number }).id);
        assert.equal(await api().askView.receive({ type: 'open', ref: `q${qaId}c0k0` }), undefined);
        const editor = vscode.window.activeTextEditor;
        assert.equal(relative(join(root, OWNER), editor?.document.uri.fsPath ?? ''), '', editor?.document.uri.fsPath);
        assert.ok(editor!.selection.isEqual(new vscode.Range(3, 0, 6, 0)), JSON.stringify(editor!.selection));

        // The Knowledge Risk tree (FR-43) of the same snapshot.
        const nodes = (await api().risk.provider.getChildren()) as RiskNode[];
        assert.equal(nodes[0]?.kind, 'repository');
        assert.ok(nodes[0]?.description?.includes(`commit ${P.slice(0, 7)}`), nodes[0]?.description);
        assert.equal(api().risk.view()?.message, undefined);

        // Purge (CHA-84, design F7), with a pack folder and a journal beside the database so "gone" means something.
        midChain = files(storage);
        mkdirSync(planted[0]!);
        writeFileSync(join(planted[0]!, 'owner-v1.md'), '# Owner\n');
        writeFileSync(planted[1]!, '');
        removed = await vscode.commands.executeCommand<string[] | undefined>('cha.purge');
      }, 'Purge'));
    } finally {
      undoEnv();
    }
    assert.deepEqual([...(removed ?? [])].sort(), [...planted, dbFile].sort());
    for (const p of [...planted, dbFile]) assert.equal(existsSync(p), false, p);
    assert.equal(api().status.text, 'CHA: not indexed · cloud'); // refreshed by the command itself (FR-45, UC-10 step 3)
    assert.deepEqual(await api().risk.provider.getChildren(), []); // the tree's welcome content
    assert.match((await api().askView.snapshot()).text, /Not indexed: run CHA: Index Repository\./); // the Ask view's state line

    // What the chain showed: one visibility pick, one modal (Purge's; no egress notice in replay), no warning or error.
    assert.deepEqual(shown.picks, [['public', 'private']]);
    assert.deepEqual(shown.modals.map((m) => m.modal), [true]);
    const [purge] = shown.modals;
    assert.ok(purge!.message.includes(root) && purge!.message.includes(basename(dbFile)), purge!.message);
    for (const p of removed!) assert.ok(purge!.detail?.includes(p), p);
    assert.deepEqual([shown.warning, shown.error], [[], []]);
    assert.deepEqual(shown.info, [`CHA: indexed ${P.slice(0, 7)} (snapshot ${snapshot!.id}).`,
      `CHA: purged the index of ${root}. ${PROVIDER_COPIES_NOTICE}`]);

    // Each step's own log line, and no error (a cassette miss would be event=error kind=provider code=cassette_miss).
    await logCount(api(), 'event=purge removed=3', log0, 1); // written last, so every earlier line is in the file
    const log = logText(api()).slice(log0.length);
    for (const re of [/event=index snapshot=\d+ status=ready/, /event=ask qa_id=\d+ refused=false/, /event=open ref=q\d+c0k0 result=opened/]) {
      assert.match(log, re);
    }
    assert.doesNotMatch(log, /event=error/);

    // TC-127: CHA wrote its database under its storage folder, and nothing outside it; TC-122: no request at all.
    assert.deepEqual(midChain, [basename(dbFile)]);
    assert.deepEqual({
      workspace: git('status', '--porcelain', '--ignored', '--untracked-files=all'), storage: files(storage), temp: readdirSync(hostTemp),
      fetch: fetchAttempts(),
    }, { workspace, storage: [], temp: [], fetch: [] });
  });
});
