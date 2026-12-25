// TC-125 (NFR-17; UC-01 steps 8 and 8a; the FR-08 extension half; 06 section 2.3 "Cancel long work"; CHA-83): CHA: Index
// Repository on the generated 5,000-file `large` fixture (06 section 3.1, built by the recorder), reached through a stubbed
// second workspace folder in the content configuration. window.withProgress is replaced so the test holds the Cancel token
// (TQ-19). A 10 ms interval timer runs only while each Index command runs and records its largest gap per progress stage;
// the gate covers the indexing stages only (design F6), and every number is printed, pass or fail.
import * as assert from 'node:assert/strict';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { repoRoot } from '../../../src/core/git';
import type { RepoRow } from '../../../src/core/store';
import { repoKey, STAGE_LABELS } from '../../../src/extension/state';
import { EXT, expected, fetchAttempts, freshSuite, sql, stub, withUi, type Shown } from '../helpers';

interface Expected { cli: { large: { root: string; head: string; dimension: number } } }
type Report = { message?: string; increment?: number };

const BOUND_MS = 200; // NFR-17 (proposed): no synchronous step longer
const CANCEL_MS = 2_000; // NFR-17 (proposed): Cancel ends the task within

/**
 * 06 section 2.3 "Cancel long work": window.withProgress replaced, so the test holds each run's options, reports and token.
 * `onReport` sees each report synchronously, from inside core's batch boundary, with that run's cancel.
 */
function holdProgress(onReport: (r: Report, cancel: () => void) => void) {
  const reports: Report[] = [];
  const options: vscode.ProgressOptions[] = [];
  const restore = stub('withProgress', ((o: vscode.ProgressOptions,
    task: (p: vscode.Progress<Report>, t: vscode.CancellationToken) => Thenable<unknown>) => {
    options.push(o);
    const source = new vscode.CancellationTokenSource();
    return task({ report: (r) => { reports.push(r); onReport(r, () => source.cancel()); } }, source.token);
  }) as never);
  return { reports, options, restore };
}

/**
 * NFR-17 (TC-125): the largest gap between ticks of a 10 ms interval timer in this extension host, which runs the bundled
 * extension on the same event loop, keyed by the label at the gap's start and end (`a→b` when the stage changed inside it).
 * A gap includes the tick interval (up to about 16 ms on Windows' timer granularity).
 * ponytail: the timer also counts GC pauses, disk flushes and a loaded machine. The gate (gated below) only reports, in CI too
 * (07 DL-40: the shared runner failed it on unchanged code), because SQLite's WAL checkpoints still flush on this thread (about
 * 2 runs in 7 over 200 ms on the Windows laptop); CHA_STALL_GATE=gate gates it for the student's idle-laptop run at the M3
 * gate. The ADR-022 worker is the upgrade path if that run still fails.
 */
function stallMonitor(label: () => string): () => Record<string, number> {
  const worst: Record<string, number> = {};
  let last = performance.now();
  let was = label();
  const sample = () => {
    const now = performance.now();
    const is = label();
    const key = was === is ? is : `${was}→${is}`;
    worst[key] = Math.max(worst[key] ?? 0, Math.round(now - last));
    [last, was] = [now, is];
  };
  const timer = setInterval(sample, 10);
  return () => {
    sample(); // the gap since the last tick, so a synchronous step just before the command settled is measured too
    clearInterval(timer);
    return worst;
  };
}

const percent = (r: Report) => Number(/\((\d+)%\)$/.exec(r.message ?? '')?.[1]);
const stageOf = (r: Report) => (r.message ?? '').replace(/ \(\d+%\)$/, '');

describe('TC-125: Index progress, Cancel and responsiveness on the 5,000-file fixture (CHA-83; NFR-17, FR-08)', function () {
  this.timeout(600_000);
  const api = freshSuite();
  const { large } = expected<Expected>().cli;
  const numbers: Record<string, unknown> = {};
  let dbFile = '';
  let stage = 'before';
  let cancelAt: number | undefined; // performance.now() of run 1's Cancel
  const undo: (() => void)[] = [];
  let holder: ReturnType<typeof holdProgress>;

  /**
   * CHA: Index Repository with the large folder picked and `public` declared, under a stall monitor started before the
   * command and stopped when it settles (design F6), so the test's own checks are never measured.
   */
  async function index(): Promise<{ result: RepoRow | undefined; shown: Shown; worst: Record<string, number> }> {
    stage = 'before';
    const stop = stallMonitor(() => stage);
    const worst: Record<string, number> = {};
    try {
      return { ...(await withUi('public', () => vscode.commands.executeCommand<RepoRow | undefined>('cha.index'))), worst };
    } finally {
      Object.assign(worst, stop());
    }
  }
  const counts = (file: string) => sql(file, (db) => ({ ...(db.prepare(`SELECT count(*) AS chunks, count(embedding) AS embedded,
    count(DISTINCT path || ':' || start_line || ':' || end_line || ':' || kind) AS spans FROM chunks`).get() as object) }));
  const row = () => sql(dbFile, (db) => ({ ...(db.prepare('SELECT id, status, error FROM repos').get() as object) }));
  /**
   * The stall gate: every gap that touches an indexing stage, at most BOUND_MS (design F6). Report-only everywhere, CI included
   * (07 DL-40: the shared runner failed it on unchanged code); CHA_STALL_GATE=gate gates it, as for the M3 laptop run.
   */
  const gated = process.env.CHA_STALL_GATE === 'gate';
  function gate(worst: Record<string, number>, run: string): void {
    const indexing = new Set(Object.values(STAGE_LABELS));
    const over = Object.entries(worst).filter(([k, ms]) => k.split('→').some((s) => indexing.has(s)) && ms > BOUND_MS);
    Object.assign(numbers, { gated, [`${run} over ${BOUND_MS} ms`]: over }); // printed with the other numbers, gated or not
    if (gated) assert.deepEqual(over, [], `${run}: a synchronous step over ${BOUND_MS} ms`);
  }

  before(async () => {
    holder = holdProgress((r, cancel) => {
      stage = stageOf(r);
      // Deterministic (design F6): the first embed report at 90% or more, after batch 50 of 100, so half the chunks are embedded.
      if (cancelAt === undefined && stage === STAGE_LABELS.embed && percent(r) >= 90) {
        cancelAt = performance.now();
        cancel();
      }
    });
    undo.push(holder.restore);
    await vscode.workspace.getConfiguration('cha').update('embeddingDimension', large.dimension, vscode.ConfigurationTarget.Global);
    const real = Object.getOwnPropertyDescriptor(vscode.workspace, 'workspaceFolders')!;
    const list = [vscode.workspace.workspaceFolders![0]!, { uri: vscode.Uri.file(large.root), name: 'large', index: 1 }];
    Object.defineProperty(vscode.workspace, 'workspaceFolders', { get: () => list, configurable: true });
    undo.push(() => Object.defineProperty(vscode.workspace, 'workspaceFolders', real));
    undo.push(stub('showWorkspaceFolderPick', () => Promise.resolve(list[1])));
    dbFile = join(api().globalStorageUri.fsPath, `${repoKey(await repoRoot(large.root))}.sqlite`);
    await vscode.commands.executeCommand('cha.ask.focus');
    await api().askView.ready();
  });

  after(async () => {
    for (const u of undo.reverse()) u();
    console.log(`TC-125 ${JSON.stringify(numbers)}`); // the smoke test's console.log reaches the runner output
    await api().refreshStatus();
  });

  it('run 1: the notification shows stage and percentage; Cancel mid-embed stops within 2 s: failed (cancelled), nothing shown; an Ask is not ready', async () => {
    const { result, shown, worst } = await index();
    const cancelMs = Math.round(performance.now() - cancelAt!);
    Object.assign(numbers, { run1: worst, cancelMs, afterCancel: counts(dbFile) });
    assert.ok(cancelAt !== undefined, 'no embed report reached 90%');
    assert.equal(result, undefined);
    assert.deepEqual([shown.picks, shown.info, shown.warning, shown.error, shown.modals], [[['public', 'private']], [], [], [], []]); // P9
    assert.ok(cancelMs <= CANCEL_MS, `Cancel took ${cancelMs} ms`);
    // UC-01 step 8: one notification, cancellable, titled with the short SHA only.
    assert.equal(holder.options.length, 1);
    const [o] = holder.options;
    assert.deepEqual([o!.location, o!.cancellable], [vscode.ProgressLocation.Notification, true]);
    assert.equal(o!.title, `CHA: Indexing ${large.head.slice(0, 7)}`);
    const r = holder.reports;
    assert.deepEqual([...new Set(r.map(stageOf))], Object.values(STAGE_LABELS)); // every stage, in order
    assert.ok(r.every((x, i) => i === 0 || percent(x) >= percent(r[i - 1]!)), 'percentages never decrease');
    assert.ok(r.every((x, i) => i === 0 || x.message !== r[i - 1]!.message), 'no report repeats the one before');
    assert.equal(r.reduce((n, x) => n + (x.increment ?? 0), 0), percent(r.at(-1)!)); // the bar's increments add up
    // P3, FR-08: stopped at the next batch boundary after batch 50 of 100.
    assert.deepEqual(row(), { id: 1, status: 'failed', error: 'cancelled' });
    const c = counts(dbFile) as { chunks: number; embedded: number };
    assert.ok(c.embedded > 0 && c.embedded < c.chunks, JSON.stringify(c));
    assert.equal(c.embedded, c.chunks / 2);
    assert.equal(api().status.text, 'CHA: failed · cloud');
    assert.ok((api().status.tooltip as string).startsWith('Indexing failed (cancelled). Run CHA: Index Repository to resume'));
    // FR-08 (03:601): an Ask reports that the snapshot is not ready, and writes no qa_log row.
    await api().askView.receive({ type: 'ask', requestId: 'r-large', question: 'Where is C0001 defined?' });
    assert.ok((await api().askView.snapshot()).text.includes(
      'Snapshot 1 is failed (cancelled), not ready: re-run CHA: Index Repository to complete it.'));
    assert.equal(sql(dbFile, (db) => (db.prepare('SELECT count(*) AS n FROM qa_log').get() as { n: number }).n), 0);
    assert.deepEqual(fetchAttempts(), []);
    gate(worst, 'run 1');
  });

  it('run 2: a re-run resumes to ready with the chunk counts of the CLI\'s uninterrupted run (FR-08, NFR-17)', async () => {
    const { result, shown, worst } = await index();
    Object.assign(numbers, { run2: worst, counts: counts(dbFile), cli: counts(join(EXT, 'cli-large.sqlite')) });
    assert.equal(result?.status, 'ready', JSON.stringify({ result, shown }));
    assert.deepEqual([shown.picks, shown.warning, shown.error], [[], [], []]); // DD-17: no visibility prompt again
    assert.equal(holder.reports.at(-1)?.message, `${STAGE_LABELS.embed} (100%)`);
    assert.equal(api().status.text, `CHA: ready @${large.head.slice(0, 7)} · cloud`);
    const ext = counts(dbFile) as { chunks: number; embedded: number; spans: number };
    assert.deepEqual(ext, counts(join(EXT, 'cli-large.sqlite'))); // as many chunks as an uninterrupted run (03:601, 06 TC-125)
    assert.deepEqual([ext.embedded, ext.spans], [ext.chunks, ext.chunks]); // all embedded, no chunk twice
    assert.deepEqual(fetchAttempts(), []);
    gate(worst, 'run 2');
  });

  it('the Knowledge Risk tree of the 5,000 files: 50 modules (timed for riskView\'s ponytail, reported, not gated)', async () => {
    const t0 = performance.now();
    const nodes = (await api().risk.provider.getChildren()) ?? []; // riskReport is one synchronous step: the read's time bounds it
    numbers.riskTreeMs = Math.round(performance.now() - t0);
    assert.equal(nodes.filter((n) => n.kind === 'module').length, 50);
  });
});
