// CHA-88 (FR-47, the HEAD hook) and CHA-41's command (FR-31, CHA: Recheck Citations) in the `fresh` workspace: a clean copy
// of the content fixture at P with the freshness commits P+1 to P+6 on branch `fresh` (06 section 3.3; built by the recorder).
// The suite moves HEAD with `git reset --hard`, as a user's commit or checkout would, and replays the content cassettes. One
// ordered file: each test builds on the one before (TC-118, TC-116's M4 part, TC-110 (b), TC-124's recheck pair, TC-126).
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import { insertQaLog, type RepoRow } from '../../../src/core/store';
import type { RecheckResult, StoredFreshness } from '../../../src/core/validator';
import { accessible, expected, EXT, fetchAttempts, freshSuite, holdGit, logCount, logged, logText, ROOT, sql, stub, withUi, workspaceDb } from '../helpers';

interface Expected {
  questions: { answer: string; refusal: string; xss: string };
  fresh: { head: string; shas: string[] };
  cli: { content: { ask: Record<'answer' | 'xss', { qa_id: number }>; recheck: RecheckResult } };
}
const J = 'src/main/java/org/fixture';
const OWNER = `${J}/owner/OwnerController.java`;
const USERS = 'src/main/python/fixture/users.py';
const TABS = `${J}/text/Tabs.java`;
const TABBED = `${J}/text/Tabbed.java`;
const BROKEN = `${J}/broken/Broken.java`;
const PLANTED = `${J}/planted/Planted.java`;
const HINT = 'For committed changes, run CHA: Recheck Citations; uncommitted edits are not rechecked.';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const count = (text: string, part: string) => text.split(part).length - 1;
const same = (a: string, b: string) => relative(a, b) === '';
/** validator.norm for this ASCII fixture text: every whitespace run one space, ends trimmed. */
const norm = (lines: string[]) => lines.join(' ').split(/\s+/).filter(Boolean).join(' ');
/** Polls get() every 50 ms until ok, for at most `ms`; returns the last value either way (the caller asserts). */
async function until<T>(get: () => T | Promise<T>, ok: (v: T) => boolean, ms: number): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v) || Date.now() > end) return v;
    await sleep(50);
  }
}

describe('Freshness in the fresh workspace: the HEAD hook and CHA: Recheck Citations (CHA-88, CHA-41; FR-47, FR-31)', () => {
  const api = freshSuite();
  const exp = expected<Expected>();
  const P = exp.fresh.head;
  const P4 = exp.fresh.shas[3]!;
  const [p7, h7] = [P.slice(0, 7), P4.slice(0, 7)];
  let root = '';
  let dbFile = '';
  let a = 0; // the stored answer the Ask view is bound to

  // Test-side git, isolated from the developer's configuration as the fixture builder is, so line endings stay as committed.
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(ROOT, '.fixtures', '.gitconfig-empty') } });
  const stored = (id: number) => sql(dbFile, (db) => db.prepare('SELECT freshness, stale FROM qa_log WHERE id = ?').get(id) as { freshness: string | null; stale: number });
  const qaId = (question: string) => sql(dbFile, (db) => (db.prepare('SELECT max(id) AS id FROM qa_log WHERE question = ?').get(question) as { id: number }).id);
  const chunks = () => sql(dbFile, (db) => (db.prepare('SELECT count(*) AS n FROM chunks').get() as { n: number }).n);
  const closeEditors = () => vscode.commands.executeCommand('workbench.action.closeAllEditors');
  const recheckCmd = () => vscode.commands.executeCommand<RecheckResult | undefined>('cha.recheck');

  /** A stored cha answer as answer.ts writes it, one citation per claim, each span its quote's lines at P (06:304). */
  function insertAnswer(question: string, claims: [text: string, path: string, start: number, end: number][], evalRun: string | null = null): number {
    const snap = sql(dbFile, (db) => db.prepare('SELECT id, sha FROM repos').get() as { id: number; sha: string });
    const cites = claims.map(([text, path, start, end]) => {
      const lines = git('show', `${P}:${path}`).split('\n').slice(start - 1, end);
      return { text, v: { path, start, end, reason: 'ok', quoteNorm: norm(lines), quoteStart: start, quoteEnd: end },
        o: { path, start_line: start, end_line: end, verdict: 'ok', excerpt: lines } };
    });
    return sql(dbFile, (db) => insertQaLog(db, {
      repo_id: snap.id, created_at: Date.now(), mode: 'cha', eval_run: evalRun, repetition: 1, question, retrieved: [], sent_chunk_ids: [],
      dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation: cites.map((c, i) => ({ claim: i, ok: true, citations: [c.v] })),
      output: { snapshot: snap, refused: false, claims: cites.map((c) => ({ text: c.text, citations: [c.o] })), unsupported: [], refusal: null,
        notice: 'Citations are verified to exist at this commit, not to support the claim.' },
      refused: 0, refusal_reason: null, error: null, provider: 'gemini', gen_model: 'fixture', embed_model: 'fixture', tokens_in: null,
      tokens_out: null, latency_ms: {},
    }), true);
  }

  before(async () => {
    ({ root, dbFile } = await workspaceDb(api()));
    git('reset', '-q', '--hard', P); // a run stopped midway may have left HEAD elsewhere
  });
  after(() => git('reset', '-q', '--hard', P));

  it('CHA: Index Repository indexes HEAD, P', async () => {
    const { result, shown } = await withUi('public', () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index'));
    assert.deepEqual([result?.status, result?.sha, shown.warning, shown.error], ['ready', P, [], []]);
    assert.equal(api().status.text, `CHA: ready @${p7} · cloud`);
  });

  it('a stored answer citing five fixture files is bound to the Ask view (cha.answerDb, cha.answerQa, cha.answerAt), then the HEAD hook runs', async () => {
    a = insertAnswer('Where are the owner, user, tab, broken and planted spans?',
      [['Owner lookup.', OWNER, 4, 6], ['User name.', USERS, 12, 13], ['Tabs.', TABS, 4, 5], ['Broken.', BROKEN, 3, 4], ['Planted.', PLANTED, 4, 6]]);
    await api().workspaceState.update('cha.answerDb', dbFile);
    await api().workspaceState.update('cha.answerQa', a);
    await api().workspaceState.update('cha.answerAt', sql(dbFile, (db) => (db.prepare('SELECT created_at AS t FROM repos').get() as { t: number }).t));
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
    api().head.pause(false); // freshSuite paused it; resumed only now, so its first tick sees this answer
  });

  it('the first tick rechecks at HEAD (trigger=start), silently, and shows the bound answer, verified at P with no label', async () => {
    const { result: s, shown } = await withUi(undefined, async () => {
      await until(() => logText(api()), (t) => t.includes('event=recheck trigger=start'), 15_000);
      return until(() => api().askView.snapshot(), (x) => x.text.includes('Owner lookup.'), 5_000);
    });
    await logged(api(), new RegExp(`event=recheck trigger=start head=${p7} answers=1 packs=0 valid=5 moved=0 stale=0 ms=\\d+$`));
    assert.deepEqual([shown.warning, shown.info, shown.error], [[], [], []]);
    assert.equal(count(s.text, `verified at ${p7}`), 5);
    assert.doesNotMatch(s.text, /valid at|moved to|stale:|Rechecked at/);
    assert.equal(api().status.text, `CHA: ready @${p7} · cloud`);
  });

  it('TC-118 (FR-47), TC-116 (M4): HEAD moved to P+4 is rechecked within 10 s: moved, span_changed, file_moved, file_deleted and valid; 3 stale in the status bar; one notification; no re-index', async () => {
    const before = logText(api());
    const n = chunks();
    const { result: elapsed, shown } = await withUi(undefined, async () => {
      const t0 = Date.now();
      git('reset', '-q', '--hard', P4);
      await until(() => api().status.text, (t) => t === 'CHA: HEAD moved: 3 stale · cloud', 15_000);
      const ms = Date.now() - t0;
      await logCount(api(), 'event=recheck trigger=head', before, 1); // the notification is offered before the status refresh
      return ms;
    });
    console.log(`TC-118: HEAD moved to the status bar's HEAD moved: 3 stale in ${elapsed} ms`);
    assert.equal(api().status.text, 'CHA: HEAD moved: 3 stale · cloud');
    assert.ok(elapsed < 10_000, `${elapsed} ms`);
    assert.deepEqual(shown.warning, [`CHA: HEAD moved to ${h7}: 3 stale citations in stored answers and packs.`]);
    const row = stored(a);
    const f = JSON.parse(row.freshness!) as StoredFreshness;
    assert.equal(f.checked_sha, P4);
    assert.deepEqual(f.claims.map((c) => c.status), ['moved', 'stale', 'stale', 'stale', 'valid']);
    assert.deepEqual(f.claims.map((c) => c.citations), [
      [{ path: OWNER, start_line: 4, end_line: 6, status: 'moved', new_start: 9, new_end: 11 }],
      [{ path: USERS, start_line: 12, end_line: 13, status: 'stale', reason: 'span_changed', occurrences: 0 }],
      [{ path: TABS, start_line: 4, end_line: 5, status: 'stale', reason: 'file_moved', new_path: TABBED }],
      [{ path: BROKEN, start_line: 3, end_line: 4, status: 'stale', reason: 'file_deleted' }],
      [{ path: PLANTED, start_line: 4, end_line: 6, status: 'valid' }],
    ]);
    assert.equal(row.stale, 1);
    assert.equal(chunks(), n); // never re-indexed (UC-07)
    assert.equal((api().status.tooltip as string).split('\n')[0],
      `Indexed at commit ${P}. HEAD is now ${h7}: 3 stale citations in stored answers and packs (CHA: Recheck Citations checks again).`);
    await logged(api(), new RegExp(`event=recheck trigger=head head=${h7} answers=1 packs=0 valid=1 moved=1 stale=3 ms=\\d+$`)); // counts only
    assert.deepEqual(fetchAttempts(), []);
  });

  it('FR-41, NFR-20, TC-126: the shown answer is re-posted with each citation\'s freshness in words, the recheck in its status line, and no new control', async () => {
    const want = [`moved to 9-11 at ${h7}`, `stale: span_changed at ${h7}`, `stale: file_moved (now ${TABBED}) at ${h7}`, `stale: file_deleted at ${h7}`,
      `valid at ${h7}`, `Rechecked at commit ${h7}: 3 of 5 citations stale, 1 moved.`];
    const s = await until(() => api().askView.snapshot(), (x) => want.every((w) => x.text.includes(w)), 5_000);
    for (const w of want) assert.ok(s.text.includes(w), w);
    assert.equal(count(s.text, `Rechecked at commit ${h7}`), 2); // the answer's summary, and the status line instead of "Answer ready"
    assert.doesNotMatch(s.text, /Answer ready/);
    assert.ok(s.text.includes(`HEAD is now ${h7}: 3 stale citations`), s.text); // the state line follows the status bar
    accessible(s, 5); // text spans only: the five citation buttons, no other control
  });

  it('TC-110 (b): the moved citation opens its new lines, 9-11, with no drift warning (the work tree is at P+4)', async () => {
    await closeEditors();
    const { result, shown } = await withUi(undefined, () => api().askView.receive({ type: 'open', ref: `q${a}c0k0` }));
    assert.equal(result, undefined);
    const editor = vscode.window.activeTextEditor;
    assert.ok(editor && same(join(root, OWNER), editor.document.uri.fsPath), editor?.document.uri.fsPath);
    assert.ok(editor.selection.isEqual(new vscode.Range(8, 0, 11, 0)), JSON.stringify(editor.selection));
    assert.deepEqual([shown.warning, shown.error], [[], []]);
  });

  it('drift on a moved citation names the recheck\'s commit and the Recheck hint (E7, H7)', async () => {
    await closeEditors();
    const file = join(root, OWNER);
    const before = readFileSync(file);
    const lines = before.toString('utf8').split('\n');
    assert.equal(lines[8], '    public Owner findOwnerById(int id) {');
    lines[8] = '    public Owner findOwnerByName(String name) {';
    writeFileSync(file, lines.join('\n'));
    let shown: Awaited<ReturnType<typeof withUi>>['shown'];
    try {
      ({ shown } = await withUi(undefined, () => api().askView.receive({ type: 'open', ref: `q${a}c0k0` })));
    } finally {
      writeFileSync(file, before);
      await closeEditors();
    }
    assert.deepEqual(shown.warning, [`These lines differ from commit ${h7}, where the citation was rechecked. ${HINT}`]);
  });

  it('CHA: Recheck Citations (FR-31) at HEAD lists the stale claims; picking another answer\'s claim shows that answer (H5)', async () => {
    const b = insertAnswer('Where is a user name looked up?', [['User name lookup B.', USERS, 12, 13]]);
    const kept = stored(a).freshness;
    const warnings: string[] = [];
    let items: (vscode.QuickPickItem & { qaId?: number })[] = [];
    const restore = [
      stub('showWarningMessage', (m: string) => { warnings.push(m); return Promise.resolve('List Stale Claims'); }),
      stub('showQuickPick', ((xs: typeof items) => { items = xs; return Promise.resolve(xs.find((x) => x.detail === 'User name lookup B.')); }) as never),
    ];
    let r: RecheckResult | undefined;
    let text = '';
    try {
      r = await recheckCmd();
      // The list is offered without awaiting it: the command returns first.
      text = (await until(() => api().askView.snapshot(), (s) => s.text.includes('User name lookup B.'), 10_000)).text;
    } finally {
      for (const undo of restore) undo();
    }
    assert.deepEqual(r?.counts, { citations: 6, valid: 1, moved: 1, stale: 4, span_changed: 2, file_moved: 1, file_deleted: 1 });
    assert.deepEqual(warnings, [`CHA: rechecked at ${h7}: 4 stale, 1 moved, 1 valid.`]);
    assert.deepEqual(items.map((i) => [i.label, i.description, i.detail]), [
      ['stale: span_changed', `${USERS}:12-13`, 'User name.'], ['stale: file_moved', `${TABS}:4-5 → ${TABBED}`, 'Tabs.'],
      ['stale: file_deleted', `${BROKEN}:3-4`, 'Broken.'], ['stale: span_changed', `${USERS}:12-13`, 'User name lookup B.'],
    ]);
    assert.ok(text.includes(`stale: span_changed at ${h7}`) && !text.includes('Owner lookup.'), text);
    assert.equal(api().workspaceState.get('cha.answerQa'), b);
    assert.equal(stored(a).freshness, kept); // already checked at P+4: reused, nothing written (checked_at unchanged)
    assert.equal(stored(b).stale, 1);
    assert.equal(api().status.text, 'CHA: HEAD moved: 4 stale · cloud');
  });

  it('the stale list keeps each answer\'s index generation: a pick after the file was indexed again opens nothing; an evaluation answer is listed, not offered (H5)', async () => {
    const e = insertAnswer('Where is a user name looked up in the evaluation?', [['User name lookup E.', USERS, 12, 13]], 'eval-fresh');
    const binding = () => ['cha.answerDb', 'cha.answerQa', 'cha.answerAt'].map((k) => api().workspaceState.get(k));
    const bound = binding(); // answer b, shown by the test before
    const regenerate = (by: number) => sql(dbFile, (db) => db.prepare('UPDATE repos SET created_at = created_at + ?').run(by), true);
    const warnings: string[] = [];
    let items: (vscode.QuickPickItem & { qaId?: number })[] = [];
    const restore = [
      stub('showWarningMessage', (m: string) => { warnings.push(m); return Promise.resolve('List Stale Claims'); }),
      stub('showQuickPick', ((xs: typeof items) => {
        items = xs;
        regenerate(1); // as a purge and a new index from another window while the list was open: the same ids, another snapshot
        return Promise.resolve(xs.find((x) => x.detail === 'Owner lookup.' || x.detail === 'User name.')); // answer a's
      }) as never),
    ];
    try {
      await recheckCmd();
      await until(() => warnings.length, (n) => n >= 2, 10_000);
    } finally {
      for (const undo of restore) undo();
      regenerate(-1);
    }
    assert.equal(warnings[1], 'The index changed since this list was made (purged and indexed again): run CHA: Recheck Citations again.');
    assert.deepEqual(binding(), bound); // answer a was not shown in b's place
    const evals = items.filter((i) => i.detail === 'Evaluation answer: not shown in the Ask view.');
    assert.deepEqual(evals.map((i) => [i.label, i.description, i.qaId]), [['stale: span_changed', `${USERS}:12-13`, undefined]]);
    assert.equal(stored(e).stale, 1); // still rechecked (05 section 4.5 (a))
  });

  it('one recheck at a time in this window: a second CHA: Recheck Citations waits for the first before it reads HEAD or calls core', async () => {
    const before = logText(api());
    let core = 0; // core's commit check of each recheck at P+4
    const gate = holdGit((args) => args.includes(`${P4}^{commit}`) && ++core > 0);
    await withUi(undefined, async () => {
      let first: Thenable<RecheckResult | undefined> | undefined;
      let second: Thenable<RecheckResult | undefined> | undefined;
      try {
        first = recheckCmd();
        await gate.reached();
        second = recheckCmd();
        await until(() => core, (n) => n > 1, 2_000);
        assert.equal(core, 1);
      } finally {
        gate.release();
      }
      assert.deepEqual([(await first)?.checked_sha, (await second)?.checked_sha], [P4, P4]);
    });
    await logCount(api(), 'event=recheck trigger=manual', before, 2);
  });

  it('H6 and TC-124 (FR-50): answers given after HEAD moved are rechecked by the next tick (trigger=due); CHA: Recheck Citations then equals cha recheck', async () => {
    const before = logText(api());
    for (const [i, question] of Object.values(exp.questions).entries()) {
      assert.equal(await api().askView.receive({ type: 'ask', requestId: `rf${i}`, question }), undefined);
    }
    const ids = { answer: qaId(exp.questions.answer), xss: qaId(exp.questions.xss) };
    await until(() => Object.values(ids).every((id) => stored(id).freshness !== null), Boolean, 15_000);
    for (const id of Object.values(ids)) assert.notEqual(stored(id).freshness, null, `qa ${id}`);
    assert.ok(count(logText(api()), 'event=recheck trigger=due') > count(before, 'event=recheck trigger=due'));
    const { result: r } = await withUi(undefined, recheckCmd);
    const cli = exp.cli.content.recheck;
    const cliDb = join(EXT, 'cli-recheck.sqlite');
    const strip = (s: string | null) => ({ ...JSON.parse(s!) as StoredFreshness, checked_at: undefined }); // the only field that may differ
    for (const name of ['answer', 'xss'] as const) {
      const cliId = exp.cli.content.ask[name].qa_id;
      const [ours, theirsResult] = [r?.answers.find((x) => x.qa_id === ids[name]), cli.answers.find((x) => x.qa_id === cliId)];
      assert.ok(ours && theirsResult && ours.claims.length > 0, name); // never a vacuous match
      assert.deepEqual(ours.claims, theirsResult.claims, name);
      const theirs = sql(cliDb, (db) => db.prepare('SELECT freshness, stale FROM qa_log WHERE id = ?').get(cliId) as { freshness: string; stale: number });
      const mine = stored(ids[name]);
      assert.ok(mine.freshness !== null && theirs.freshness !== null, name);
      assert.deepEqual([strip(mine.freshness), mine.stale], [strip(theirs.freshness), theirs.stale], name);
    }
    assert.deepEqual(fetchAttempts(), []);
  });

  it('HEAD back at P: within 10 s every freshness is NULL again and the status bar reads ready @P, with nothing shown', async () => {
    const before = logText(api());
    try {
      const { result: elapsed, shown } = await withUi(undefined, async () => {
        const t0 = Date.now();
        git('reset', '-q', '--hard', P);
        await until(() => api().status.text, (t) => t === `CHA: ready @${p7} · cloud`, 15_000);
        const ms = Date.now() - t0;
        await logCount(api(), 'event=recheck trigger=head', before, 1);
        return ms;
      });
      assert.equal(api().status.text, `CHA: ready @${p7} · cloud`);
      assert.ok(elapsed < 10_000, `${elapsed} ms`);
      assert.deepEqual([shown.warning, shown.info, shown.error], [[], [], []]);
      assert.equal(sql(dbFile, (db) => (db.prepare('SELECT count(*) AS n FROM qa_log WHERE freshness IS NOT NULL OR stale <> 0').get() as { n: number }).n), 0);
      // NFR-20: the shown answer re-posted without labels is not announced as a new answer.
      const s = await until(() => api().askView.snapshot(), (x) => !x.text.includes('Rechecked at'), 5_000);
      assert.ok(s.text.includes(`Citations as verified at commit ${p7}.`), s.text);
      assert.doesNotMatch(s.text, /Answer ready/);
    } finally {
      api().head.pause(true); // here, not in an after hook: freshSuite's after hook deletes the storage first
    }
  });

  it('a recheck never shows another row under the bound qa_id (the file purged and indexed again elsewhere): the purged notice instead', async () => {
    assert.notEqual(api().workspaceState.get('cha.answerQa'), undefined);
    await api().workspaceState.update('cha.answerAt', 1); // the bound answer's snapshot is not this file's
    const { shown } = await withUi(undefined, recheckCmd);
    assert.deepEqual([shown.warning, shown.error], [[], []]);
    const s = await until(() => api().askView.snapshot(), (x) => x.text.includes('was purged'), 5_000);
    assert.ok(s.text.includes('The index this answer came from was purged') && !s.text.includes('Answer at commit'), s.text);
    assert.deepEqual([api().workspaceState.get('cha.answerDb'), api().workspaceState.get('cha.answerQa')], [undefined, undefined]);
  });
});
