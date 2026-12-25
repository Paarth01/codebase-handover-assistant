// CHA-92 (Index Repository), CHA-74 (webview shell), CHA-75 (Ask view) and CHA-76 (open a citation) in the content
// workspace, replaying the recorder's synthetic cassettes (Week 3 E4). One ordered file: the index of the first describe
// serves the rest, and the answers of CHA-75 are the rows CHA-76 opens. Expected values come from the CLI's own results
// (FR-50).
import * as assert from 'node:assert/strict';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import * as vscode from 'vscode';
import type { AskResult } from '../../../src/core/answer';
import { repoRoot } from '../../../src/core/git';
import { Db, type Database, type RepoRow } from '../../../src/core/store';
import { repoKey } from '../../../src/extension/state';
import {
  accessible, chaProcesses, expected, fetchAttempts, freshSuite, holdGit, logCount, logged, logText, ROOT, sql as sqlOf, stub, withEnv, withUi,
  type Shown,
} from '../helpers';

interface Expected {
  heads: { content: string };
  uncommittedEdit: string;
  questions: { answer: string; refusal: string; xss: string };
  cli: { content: { ask: { answer: AskResult; refusal: AskResult; xss: AskResult } } };
}
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const PAYLOADS = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '![x](https://example.invalid/?d=1)'];

const count = (text: string, part: string) => text.split(part).length - 1;
const same = (a: string, b: string) => relative(a, b) === '';

describe('Index, Ask and citations in the content workspace (CHA-92, CHA-74, CHA-75, CHA-76)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  const P = exp.heads.content;
  let root = '';
  let dbFile = '';

  before(async () => {
    root = await repoRoot(vscode.workspace.workspaceFolders![0]!.uri.fsPath);
    dbFile = join(api().globalStorageUri.fsPath, `${repoKey(root)}.sqlite`);
  });

  /** Runs fn on the extension's database file and closes it again (an open handle would block the extension's purge). */
  function sql<T>(fn: (db: Database) => T, write = false): T {
    const db = new Db(dbFile, { readOnly: !write });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }
  const qaId = (question: string) => sql((db) => (db.prepare('SELECT max(id) AS id FROM qa_log WHERE question = ?').get(question) as { id: number }).id);
  const qaRows = () => sql((db) => (db.prepare('SELECT count(*) AS n FROM qa_log').get() as { n: number }).n);
  const index = () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index');
  const receive = (msg: unknown) => api().askView.receive(msg);
  const closeEditors = () => vscode.commands.executeCommand('workbench.action.closeAllEditors');
  const sqliteFiles = () => (existsSync(api().globalStorageUri.fsPath) ? readdirSync(api().globalStorageUri.fsPath) : []).filter((f) => f.endsWith('.sqlite'));
  const update = (key: string, value: unknown) => vscode.workspace.getConfiguration('cha').update(key, value, vscode.ConfigurationTarget.Global);

  /** fn's result and every text the status bar item is given meanwhile: an own accessor over the item's, removed after. */
  async function statusTexts<T>(fn: () => Promise<T>): Promise<[T, string[]]> {
    const item = api().status;
    let owner: object = item;
    while (!Object.getOwnPropertyDescriptor(owner, 'text')) owner = Object.getPrototypeOf(owner) as object;
    const real = Object.getOwnPropertyDescriptor(owner, 'text')!;
    const texts: string[] = [];
    Object.defineProperty(item, 'text', {
      configurable: true, get: () => real.get!.call(item) as string, set: (t: string) => { texts.push(t); real.set!.call(item, t); },
    });
    try {
      return [await fn(), texts];
    } finally {
      Reflect.deleteProperty(item, 'text');
    }
  }

  describe('CHA-92: CHA: Index Repository (FR-01, SEC-01, DD-17)', () => {
    it('TC-74 (e): private with the unpaid tier is refused naming SEC-01, before any file; no request', async () => {
      const { result, shown } = await withUi('private', index);
      assert.equal(result, undefined);
      assert.deepEqual(shown.picks, [['public', 'private']]);
      assert.match(shown.warning.join('\n'), /SEC-01/);
      assert.deepEqual(sqliteFiles(), []);
      assert.deepEqual(fetchAttempts(), []);
    });

    it('an invalid CHA_LLM_MODE is refused (bad_setting) before the visibility prompt and any file (E3 ended; design F3)', async () => {
      const { shown } = await withEnv({ CHA_LLM_MODE: 'bogus' }, () => withUi('public', index, 'Send to Gemini'));
      assert.deepEqual(shown.error, ['CHA_LLM_MODE must be live, record or replay.']);
      assert.deepEqual([shown.picks, shown.modals], [[], []]);
      assert.deepEqual(sqliteFiles(), []);
      assert.deepEqual(fetchAttempts(), []);
    });

    it('done-when and TC-128 (FR-01 half): public creates <storage>/<repoKey>.sqlite with a ready snapshot of HEAD', async () => {
      const { result, shown } = await withUi('public', index);
      assert.deepEqual(shown.picks, [['public', 'private']]);
      assert.deepEqual([shown.warning, shown.error], [[], []]);
      assert.equal(result?.status, 'ready', JSON.stringify(result));
      assert.ok(existsSync(dbFile), dbFile);
      const repos = sql((db) => db.prepare('SELECT id, sha, status, visibility, repo_root FROM repos').all());
      assert.deepEqual(repos.map((r) => ({ ...r })), [{ id: result.id, sha: P, status: 'ready', visibility: 'public', repo_root: root }]);
      const edits = sql((db) => db.prepare('SELECT count(*) AS n FROM chunks WHERE instr(text, ?) > 0').get(exp.uncommittedEdit) as { n: number });
      assert.equal(edits.n, 0); // the work-tree edit is never indexed
      assert.deepEqual(fetchAttempts(), []);
    });

    it('a second index asks nothing and returns the same ready snapshot (FR-08, DD-17)', async () => {
      const first = sql((db) => db.prepare('SELECT id FROM repos').get() as { id: number });
      const { result, shown } = await withUi(undefined, index);
      assert.deepEqual(shown.picks, []);
      assert.deepEqual([result?.id, result?.status], [first.id, 'ready']);
    });
  });

  describe('CHA-74: webview shell (SEC-15)', () => {
    it('TC-112: CSP first in head, scripts and styles from media only, scripts on, command URIs off', async () => {
      await vscode.commands.executeCommand('cha.ask.focus');
      await api().askView.ready();
      const w = api().askView.webview();
      assert.ok(w, 'the Ask view is resolved');
      const csp = /^<!DOCTYPE html>\s*<html[^>]*>\s*<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(w.html)?.[1];
      assert.equal(csp, `default-src 'none'; script-src ${w.cspSource}; style-src ${w.cspSource};`);
      assert.doesNotMatch(w.html, /unsafe-inline|img-src|connect-src|<style|\sstyle=|\son[a-z]+=|<a\s/i);
      assert.deepEqual(w.html.match(/<script[^>]*>/g)?.map((tag) => /\ssrc="[^"]+"/.test(tag)), [true]); // one script, from a file
      assert.equal(w.options.enableScripts, true);
      assert.ok(!w.options.enableCommandUris);
      assert.deepEqual(w.options.localResourceRoots?.map((u) => same(join(ROOT, 'media'), u.fsPath)), [true]);
    });
  });

  describe('CHA-75: Ask view (FR-41, FR-24, FR-25; NFR-20)', () => {
    it('TC-109 (a): verified claims with labels, verdicts and excerpts at the SHA, the unsupported claim, the notice', async () => {
      const cli = exp.cli.content.ask.answer;
      assert.equal(await receive({ type: 'ask', requestId: 'r1', question: exp.questions.answer }), undefined);
      const s = await api().askView.snapshot();
      const citations = cli.claims.flatMap((c) => c.citations);
      assert.deepEqual(cli.claims.map((c) => c.text), ['First.', 'Second.']);
      for (const c of cli.claims) assert.ok(s.text.includes(c.text), c.text);
      for (const x of citations) {
        assert.ok(s.text.includes(`${x.path}:${x.start_line}-${x.end_line}`), x.path);
        assert.ok(s.text.includes(x.excerpt.join('\n')), x.excerpt.join('\n'));
      }
      assert.equal(count(s.text, `verified at ${P.slice(0, 7)}`), citations.length);
      for (const part of ['Third.', 'quote_not_in_span', `Answer at commit ${P}`, cli.notice]) assert.ok(s.text.includes(part), part);
      accessible(s, citations.length); // TC-126
      // FR-50, an early TC-124 check: the stored output equals the CLI's result but for its qa_id.
      const { qa_id: cliId, ...asShown } = cli;
      const row = sql((db) => db.prepare('SELECT id, output FROM qa_log WHERE question = ?').get(exp.questions.answer) as { id: number; output: string });
      assert.deepEqual([row.id, JSON.parse(row.output)], [cliId, asShown]);
      assert.deepEqual(fetchAttempts(), []);
    });

    it('A9: a view that reloads gets the latest answer again on ready', async () => {
      await vscode.commands.executeCommand('workbench.action.closeSidebar');
      await vscode.commands.executeCommand('cha.ask.focus');
      await api().askView.ready();
      const s = await api().askView.snapshot();
      for (const part of ['First.', 'Second.', `Answer at commit ${P}`]) assert.ok(s.text.includes(part), part);
    });

    it('TC-109 (b): a refusal names the full SHA and lists at most 5 unverified leads, with no line numbers', async () => {
      const cli = exp.cli.content.ask.refusal;
      await receive({ type: 'ask', requestId: 'r2', question: exp.questions.refusal });
      const s = await api().askView.snapshot();
      assert.ok(s.text.includes(cli.refusal!.message) && cli.refusal!.message.includes(P));
      const leads = cli.refusal!.leads;
      assert.ok(leads.length >= 1 && leads.length <= 5);
      assert.equal(count(s.text, 'unverified lead'), leads.length);
      for (const lead of leads) assert.ok(s.text.includes(lead), lead);
      assert.doesNotMatch(s.text, /:\d+-\d+/);
      accessible(s, leads.length); // TC-126: Ask, Cancel and one button per lead
    });

    it('TC-113: markup in model text and in the cited lines is shown as text, never as elements', async () => {
      const cli = exp.cli.content.ask.xss;
      assert.equal(cli.claims[0]?.text, PAYLOADS.join(' '));
      assert.deepEqual(cli.claims[0]?.citations.map((x) => [x.path, x.start_line, x.end_line]), [['src/main/java/org/fixture/xss/Markup.java', 4, 6]]);
      await receive({ type: 'ask', requestId: 'r3', question: exp.questions.xss });
      const s = await api().askView.snapshot();
      for (const p of PAYLOADS) assert.equal(count(s.text, p), 2, p); // the claim and the excerpt
      assert.equal(s.tagCounts.img, undefined);
      assert.equal(s.tagCounts.script, undefined); // the bundle's script sits in head, outside body
      assert.equal(s.tagCounts.a, undefined);
      assert.deepEqual(fetchAttempts(), []);
    });

    it('an invalid question shows its error and writes no qa_log row (SEC-06, K2)', async () => {
      const rows = qaRows();
      await receive({ type: 'ask', requestId: 'r4', question: '   ' });
      assert.ok((await api().askView.snapshot()).text.includes('Error: The question is empty.'));
      await receive({ type: 'ask', requestId: 'r5', question: '\u{1F600}'.repeat(2000) }); // passes the schema, not checkQuestion
      const s = await api().askView.snapshot();
      assert.ok(s.text.includes('Error: The question is longer than 2000 characters.'), s.text);
      assert.doesNotMatch(s.text, /Answer at commit/);
      assert.equal(qaRows(), rows);
    });

    it('an error clears the kept answer too: a view reloaded with nothing to re-post shows no earlier answer (A9)', async () => {
      const before = logText(api());
      const asking = receive({ type: 'ask', requestId: 'r-cancel', question: '   ' });
      await receive({ type: 'cancel', requestId: 'r-cancel' }); // so the extension keeps no latest result to re-post
      await asking;
      await logCount(api(), 'event=ask_cancel', before, 1);
      await vscode.commands.executeCommand('workbench.action.closeSidebar');
      await vscode.commands.executeCommand('cha.ask.focus');
      await api().askView.ready();
      assert.doesNotMatch((await api().askView.snapshot()).text, /Answer at commit/); // the TC-113 answer the error replaced
    });

    it('a cancel that arrives after its error: the answer the view still shows is bound again, as after a late answer', async () => {
      const binding = () => ['cha.answerDb', 'cha.answerQa', 'cha.answerAt'].map((k) => api().workspaceState.get(k));
      await receive({ type: 'ask', requestId: 'r-bound', question: exp.questions.answer });
      const bound = binding();
      assert.equal(bound[1], qaId(exp.questions.answer));
      await receive({ type: 'ask', requestId: 'r-failed', question: '   ' }); // its error unbinds the answer (show)
      assert.equal(api().workspaceState.get('cha.answerQa'), undefined);
      // As when Cancel is pressed before the error reaches the view: it drops the error and keeps the answer before, which a
      // recheck must then still re-post with its labels (showFreshness reads cha.answerQa).
      const before = logText(api());
      await receive({ type: 'cancel', requestId: 'r-failed' });
      await logCount(api(), 'event=ask_cancel', before, 1);
      assert.deepEqual(binding(), bound);
    });

    it('R1: an Index with other model settings than an Ask in flight is refused until it ends; one with the same runs alongside', async () => {
      const refused = 'An Ask with other model settings is running in this window: index again when it ends.';
      const gate = holdGit((args) => args.some((a) => a.startsWith(`${P}:`))); // the validator's reads, after the model calls
      let asking: Promise<string | undefined> | undefined;
      try {
        asking = receive({ type: 'ask', requestId: 'r-r1', question: exp.questions.answer });
        await gate.reached();
        assert.equal((await withUi(undefined, index)).result?.status, 'ready');
        for (const [key, value] of [['generationModel', 'cha-test-other-generation'], ['embeddingModel', 'cha-test-other-embedding']]) {
          await update(key!, value);
          await api().refreshStatus(); // after the change's own refresh, so the index's would run at once
          try {
            const [{ result, shown }, texts] = await statusTexts(() => withUi(undefined, index));
            assert.deepEqual([result, shown.warning, shown.error], [undefined, [refused], []], key);
            assert.deepEqual(texts.filter((t) => t.startsWith('CHA: indexing')), [], key); // refused before the run starts
          } finally {
            await update(key!, undefined);
          }
        }
      } finally {
        gate.release();
      }
      await asking;
      assert.ok((await api().askView.snapshot()).text.includes(`Answer at commit ${P}`));
      await update('generationModel', 'cha-test-other-generation');
      try {
        const { result, shown } = await withUi(undefined, index); // the Ask has ended
        assert.deepEqual([result?.status, shown.warning, shown.error], ['ready', [], []]);
      } finally {
        await update('generationModel', undefined);
      }
    });

    it('R1: an Ask that starts while an Index awaits is caught when the Index starts, before any progress shows', async () => {
      const refused = 'An Ask with other model settings is running in this window: index again when it ends.';
      // Made first, released last: each holdGit wraps the execFile in place when it is made.
      const askGate = holdGit((args) => args.some((a) => a.startsWith(`${P}:`))); // the Ask's validator reads
      let held = false; // the Index's resolveCommit only, past its early askConflict check
      const indexGate = holdGit((args) => !held && args.includes('HEAD^{commit}') && (held = true));
      let asking: Promise<string | undefined> | undefined;
      try {
        await update('generationModel', 'cha-test-other-generation');
        const indexing = statusTexts(() => withUi(undefined, index)); // parses the other generation model
        await indexGate.reached();
        await update('generationModel', undefined);
        asking = receive({ type: 'ask', requestId: 'r-r1-race', question: exp.questions.answer }); // the default settings
        await askGate.reached(); // in flight, past its model start
        indexGate.release();
        const [{ result, shown }, texts] = await indexing;
        assert.deepEqual([result, shown.warning, shown.error], [undefined, [refused], []]);
        assert.deepEqual(texts.filter((t) => t.startsWith('CHA: indexing')), []);
      } finally {
        indexGate.release();
        askGate.release();
        await update('generationModel', undefined);
      }
      await asking;
      assert.ok((await api().askView.snapshot()).text.includes(`Answer at commit ${P}`));
    });
  });

  describe('CHA-76: open a citation (FR-42, SEC-06)', () => {
    // E7 with CHA-41's Recheck hint (04 section 3.13.4 step 4; H7): an answer never rechecked names its snapshot's commit.
    const DRIFT = `These lines differ from commit ${P.slice(0, 7)}, where the citation was verified. For committed changes, run CHA: `
      + 'Recheck Citations; uncommitted edits are not rechecked.';

    it('TC-110 (a): a citation opens the working-tree file with lines 4-6 selected, and no drift warning', async () => {
      await closeEditors();
      const { result, shown } = await withUi(undefined, () => receive({ type: 'open', ref: `q${qaId(exp.questions.answer)}c0k0` }));
      assert.equal(result, undefined);
      const editor = vscode.window.activeTextEditor;
      assert.ok(editor && same(join(root, OWNER), editor.document.uri.fsPath), editor?.document.uri.fsPath);
      assert.ok(editor.selection.isEqual(new vscode.Range(3, 0, 6, 0)), JSON.stringify(editor.selection));
      assert.deepEqual([shown.warning, shown.error], [[], []]); // the uncommitted edit is on line 2
      await logged(api(), /event=open ref=q\d+c0k0 result=opened/);
    });

    it('TC-110 (d): a lead opens its file', async () => {
      await closeEditors();
      const lead = exp.cli.content.ask.refusal.refusal!.leads[0]!;
      assert.equal(await receive({ type: 'open', ref: `q${qaId(exp.questions.refusal)}l0` }), undefined);
      const editor = vscode.window.activeTextEditor;
      assert.ok(editor && same(join(root, lead), editor.document.uri.fsPath), editor?.document.uri.fsPath);
    });

    it('drift (04 section 3.13.4 step 4): changed working-tree lines open with a warning naming the commit', async () => {
      await closeEditors();
      const file = join(root, OWNER);
      const before = readFileSync(file);
      const lines = before.toString('utf8').split('\n');
      assert.equal(lines[3], '    public Owner findOwnerById(int id) {');
      lines[3] = '    public Owner findOwnerByName(String name) {';
      writeFileSync(file, lines.join('\n'));
      let shown: Shown;
      try {
        ({ shown } = await withUi(undefined, () => receive({ type: 'open', ref: `q${qaId(exp.questions.answer)}c0k0` })));
      } finally {
        writeFileSync(file, before);
      }
      assert.deepEqual(shown.warning, [DRIFT]);
      assert.ok(vscode.window.activeTextEditor?.selection.isEqual(new vscode.Range(3, 0, 6, 0)));
    });

    it('drift in an unsaved editor: the lines shown are checked, not the file on disk (04 section 3.13.4 step 4)', async () => {
      await closeEditors();
      const ref = `q${qaId(exp.questions.answer)}c0k0`;
      await withUi(undefined, () => receive({ type: 'open', ref }));
      const doc = vscode.window.activeTextEditor!.document;
      const edit = new vscode.WorkspaceEdit();
      // Not the drift test's text: a clean TextDocument can still hold that line from disk for a moment after the file is
      // restored, and an identical replace leaves the document clean.
      edit.replace(doc.uri, doc.lineAt(3).range, '    public Owner findOwnerByEmail(String email) {');
      // The drift test above writes OwnerController.java back to disk. VS Code can reload this document from that write just
      // before the edit; the reload bumps its version, and an edit carrying the extension host's older version is refused as
      // "changed in the meantime" (applyEdit returns false). The version is read at each call and the text is unchanged, so
      // retry until the host has caught up.
      let applied = false;
      for (let i = 0; i < 40 && !applied; i++) {
        applied = await vscode.workspace.applyEdit(edit);
        if (!applied) await sleep(50);
      }
      assert.ok(applied, 'the edit was still refused after 2 s');
      assert.ok(doc.isDirty, 'the edit must leave unsaved text');
      let shown: Shown;
      try {
        ({ shown } = await withUi(undefined, () => receive({ type: 'open', ref })));
      } finally {
        await vscode.commands.executeCommand('workbench.action.files.revert'); // the fixture stays clean
      }
      assert.deepEqual(shown.warning, [DRIFT]);
      assert.equal(doc.isDirty, false);
    });

    it('TC-110 (c): a file missing from the work tree is an error naming the snapshot SHA; nothing opens', async () => {
      await closeEditors();
      const file = join(root, OWNER);
      renameSync(file, `${file}.moved`);
      let shown: Shown;
      try {
        ({ shown } = await withUi(undefined, () => receive({ type: 'open', ref: `q${qaId(exp.questions.answer)}c0k0` })));
      } finally {
        renameSync(`${file}.moved`, file);
      }
      assert.equal(shown.error.length, 1);
      assert.ok(shown.error[0]!.includes(P), shown.error[0]);
      assert.equal(vscode.window.activeTextEditor, undefined);
    });

    it('TC-111: forged and tampered refs are refused and logged by reason only; nothing opens, no request', async () => {
      await closeEditors();
      const id = qaId(exp.questions.answer);
      const forged: [unknown, string][] = [
        [{ type: 'open', ref: '../../outside.txt' }, 'bad_ref'], [{ type: 'open', ref: '/etc/passwd' }, 'bad_ref'],
        [{ type: 'open', ref: 'q1c0k0\u0000' }, 'bad_ref'], [{ type: 'open', ref: 42 }, 'bad_ref'],
        [{ type: 'open', ref: `q${id}c0k0`, path: 'x' }, 'extra_field'], [{ type: 'open', ref: 'q999999999c0k0' }, 'unknown_ref'],
        [{ type: 'open', ref: `q${id}c5k0` }, 'unknown_ref'], [{ type: 'openCitation', ref: `q${id}c0k0` }, 'unknown_type'],
      ];
      assert.ok(await chaProcesses(async () => { await withUi(undefined, index); }) > 0); // the spy sees CHA's git calls
      const processes = await chaProcesses(async () => {
        for (const [msg, reason] of forged) assert.equal(await receive(msg), reason, JSON.stringify(msg));
        // A stored row is the only source of truth, so tampering with it is checked too (04 section 3.13.4 step 3).
        const original = sql((db) => (db.prepare('SELECT output FROM qa_log WHERE id = ?').get(id) as { output: string }).output);
        try {
          for (const [path, reason] of [['../x', 'unsafe_path'], ['src/Missing.java', 'untracked_path'], ['/etc/passwd', 'unsafe_path']]) {
            sql((db) => db.prepare('UPDATE qa_log SET output = ? WHERE id = ?').run(original.replaceAll(OWNER, path!), id), true);
            assert.equal(await receive({ type: 'open', ref: `q${id}c0k0` }), reason, path);
          }
        } finally {
          sql((db) => db.prepare('UPDATE qa_log SET output = ? WHERE id = ?').run(original, id), true);
        }
      });
      assert.equal(processes, 0); // TC-111: no git call
      assert.equal(vscode.window.activeTextEditor, undefined);
      for (const reason of ['bad_ref', 'extra_field', 'unknown_ref', 'unsafe_path', 'untracked_path']) {
        await logged(api(), new RegExp(`event=webview_reject type=open reason=${reason}$`));
      }
      await logged(api(), /event=webview_reject type=unknown reason=unknown_type$/);
      assert.doesNotMatch(logText(api()), /outside\.txt|etc\/passwd|Missing\.java|openCitation/); // never the content
      assert.deepEqual(fetchAttempts(), []);
    });
  });

  describe('another folder picked (a multi-root window, stubbed)', () => {
    let restore = () => {};
    /** The window's folders with `extra` added, as VS Code would list them; no folder event fires. */
    function folders(extra: string): void {
      const real = Object.getOwnPropertyDescriptor(vscode.workspace, 'workspaceFolders')!;
      const list = [vscode.workspace.workspaceFolders![0]!, { uri: vscode.Uri.file(extra), name: 'extra', index: 1 }];
      Object.defineProperty(vscode.workspace, 'workspaceFolders', { get: () => list, configurable: true });
      restore = () => Object.defineProperty(vscode.workspace, 'workspaceFolders', real);
    }
    /** CHA: Index Repository with the folder pick answering the added folder; every other prompt is dismissed. */
    async function indexPicking(): Promise<Shown> {
      const unpick = stub('showWorkspaceFolderPick', () => Promise.resolve(vscode.workspace.workspaceFolders![1]));
      try {
        return (await withUi(undefined, index)).shown;
      } finally {
        unpick();
      }
    }
    afterEach(async () => {
      restore();
      restore = () => {};
      await api().refreshStatus();
    });

    it('stopped before indexing, the pick still shows in the status bar, the state line and the tree; the shown answer opens where it was answered', async () => {
      const history = join(ROOT, '.fixtures', 'history');
      folders(history);
      let fired = 0;
      const sub = api().risk.provider.onDidChangeTreeData!(() => fired++);
      try {
        // No database of the history repository here, so the visibility prompt comes, and is dismissed.
        assert.deepEqual((await indexPicking()).info, ['Indexing cancelled: no visibility was declared.']);
      } finally {
        sub.dispose();
      }
      assert.equal(api().status.text, 'CHA: not indexed · cloud');
      assert.match((await api().askView.snapshot()).text, /Not indexed: run CHA: Index Repository\. Model provider: cloud\./);
      assert.ok(fired >= 1, `${fired} reloads`);
      // FR-42: the citation's id belongs to the content repository's database, whatever is picked now.
      await closeEditors();
      const { shown } = await withUi(undefined, () => receive({ type: 'open', ref: `q${qaId(exp.questions.answer)}c0k0` }));
      assert.deepEqual([shown.warning, shown.error], [[], []]);
      const editor = vscode.window.activeTextEditor;
      assert.ok(editor && same(join(root, OWNER), editor.document.uri.fsPath), editor?.document.uri.fsPath);
    });

    it('a cancel that arrives after its answer: refs resolve again where the answer the view still shows came from', async () => {
      const history = join(ROOT, '.fixtures', 'history');
      folders(history);
      await indexPicking(); // no database yet: the visibility prompt is dismissed
      // The content database under the history repository's name, so an Ask there answers from a second database.
      const copy = join(api().globalStorageUri.fsPath, `${repoKey(await repoRoot(history))}.sqlite`);
      copyFileSync(dbFile, copy);
      try {
        await receive({ type: 'ask', requestId: 'r-late', question: exp.questions.answer });
        const id = (sqlOf(copy, (db) => db.prepare('SELECT max(id) AS id FROM qa_log').get()) as { id: number }).id;
        assert.ok(id > sql((db) => (db.prepare('SELECT max(id) AS id FROM qa_log').get() as { id: number }).id)); // only in the copy
        const ref = `q${id}c0k0`;
        assert.equal((await withUi(undefined, () => receive({ type: 'open', ref }))).result, undefined);
        // As when Cancel is pressed before the answer reaches the view: it drops the answer and keeps the one before.
        await receive({ type: 'cancel', requestId: 'r-late' });
        assert.equal(await receive({ type: 'open', ref }), 'unknown_ref'); // that one's database, content, has no such row
        await closeEditors(); // and the answer shown before opens again (a cleared binding would refuse it too)
        const { shown } = await withUi(undefined, () => receive({ type: 'open', ref: `q${qaId(exp.questions.answer)}c0k0` }));
        assert.deepEqual([shown.warning, shown.error], [[], []]);
        const editor = vscode.window.activeTextEditor;
        assert.ok(editor && same(join(root, OWNER), editor.document.uri.fsPath), editor?.document.uri.fsPath);
      } finally {
        await closeEditors();
        rmSync(copy, { force: true });
      }
    });

    it('a tree read overtaken by a newer one changes nothing when it ends', async () => {
      const nowhere = join(ROOT, '.fixtures', 'no-such-folder'); // never a repository, so every read runs git for it
      folders(nowhere);
      assert.match((await indexPicking()).error.join('\n'), /not inside a git work tree/);
      const gate = holdGit((args, cwd) => cwd !== '' && same(cwd, nowhere));
      let older: vscode.ProviderResult<unknown>;
      try {
        older = api().risk.provider.getChildren();
        await gate.reached();
        restore(); // the one folder again
        restore = () => {};
        await api().risk.provider.getChildren();
        assert.equal(api().risk.view()?.message, undefined);
      } finally {
        gate.release();
      }
      await older;
      assert.equal(api().risk.view()?.message, undefined); // not the older read's bad_repo message
    });
  });

  describe('not indexed', () => {
    it('Ask without a database shows "not indexed" and creates no file (04 section 3.13.1)', async () => {
      for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(dbFile + suffix, { force: true });
      await receive({ type: 'ask', requestId: 'r6', question: exp.questions.answer });
      assert.match((await api().askView.snapshot()).text, /Error: Repository not indexed/);
      assert.equal(existsSync(dbFile), false);
    });
  });
});
