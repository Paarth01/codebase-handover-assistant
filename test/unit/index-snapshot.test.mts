// ingest.indexSnapshot (04 section 3.4.1; FR-50): the one index run both front ends call. Inputs and the gate come before
// any git call, file or row; progress at stage starts and batch boundaries (CHA-83); one run per database file in this
// process; cancel at batch boundaries and between stages, and resume (FR-08). The fake Gemini API in live mode with a fake key: SYNTHETIC vectors, nothing recorded.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { embedLimits } from '../../src/core/embed.js';
import { indexSnapshot, type IndexRequest } from '../../src/core/ingest.js';
import { configure } from '../../src/core/llm.js';
import { policyFor } from '../../src/core/redact.js';
import { chunkCounts, Db, pickSnapshot, purge, purgePlan } from '../../src/core/store.js';
import { geminiFetch } from '../fake-gemini.js';
import { HEADS } from '../fixtures/heads.mjs';
import { CONTENT, determinismTables, fakeKey, stubGemini, WASM } from './harness.mjs';

const config = parseConfig({ generationModel: 'fixture-gen', embeddingModel: 'fixture-embed', embeddingDimension: 64 });
const STAGE_NAMES = ['inventory', 'chunk', 'mine', 'analysis', 'embed'];
const BATCH = embedLimits.batch;
const counts = (file: string) => {
  const d = new Db(file, { readOnly: true });
  try { return chunkCounts(d, 1); } finally { d.close(); }
};
const NOWHERE = join(tmpdir(), 'cha-no-such-repository'); // a git call here would fail with bad_repo
let dir: string;
const req = (over: Partial<IndexRequest> = {}): IndexRequest =>
  ({ repo: CONTENT, sha: HEADS.content, visibility: 'public', dbFile: join(dir, 'c.sqlite'), config, salt: 'unit-salt', wasm: WASM, ...over });
const repos = () => {
  const d = new Db(join(dir, 'c.sqlite'), { readOnly: true });
  try { return d.prepare('SELECT id, status, error, stats FROM repos').all() as { id: number; status: string; error: string | null; stats: string }[]; }
  finally { d.close(); }
};

beforeAll(() => configure(config, fakeKey(), 'live', tmpdir()));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-index-'));
  stubGemini();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('indexSnapshot (04 section 3.4.1; FR-50)', () => {
  it('checks the SHA, the visibility and the gate before any git call or file (SEC-06, SEC-01)', async () => {
    const policy = policyFor(config, 'public');
    await expect(indexSnapshot(req({ repo: NOWHERE, sha: 'main' }), policy)).rejects.toMatchObject({ code: 'bad_sha' });
    await expect(indexSnapshot(req({ repo: NOWHERE, visibility: 'internal' as 'public' }), policy)).rejects.toMatchObject({ code: 'bad_argument' });
    await expect(indexSnapshot(req({ repo: NOWHERE, visibility: 'private' }), policyFor(config, 'private'))) // unpaid tier
      .rejects.toMatchObject({ kind: 'policy', code: 'private_unpaid' });
    await expect(indexSnapshot(req({ repo: NOWHERE }), policy)).rejects.toMatchObject({ code: 'bad_repo' }); // control: git runs next
    expect(existsSync(join(dir, 'c.sqlite'))).toBe(false);
  });

  it('reports each stage at its start and at batch boundaries, never backwards, ending (embed, 100); a ready snapshot reports nothing (CHA-83, FR-08)', async () => {
    embedLimits.batch = 2; // several embedding batches on the small fixture
    try {
      const seen: [string, number][] = [];
      const s = await indexSnapshot(req(), policyFor(config, 'public'), (stage, pct) => seen.push([stage, pct]));
      expect(STAGE_NAMES.map((name) => seen.find(([stage]) => stage === name))).toEqual(STAGE_NAMES.map((name, i) => [name, 20 * i]));
      expect(seen[0]).toEqual(['inventory', 0]);
      expect(seen.at(-1)).toEqual(['embed', 100]);
      expect(seen.every(([, pct], i) => i === 0 || pct >= seen[i - 1]![1])).toBe(true);
      expect(seen.filter(([stage, pct], i) => i > 0 && stage === seen[i - 1]![0] && pct === seen[i - 1]![1])).toEqual([]);
      for (const [stage, start] of [['inventory', 0], ['chunk', 20], ['embed', 80]] as const) {
        expect(seen.some(([st, pct]) => st === stage && pct > start), stage).toBe(true); // in-stage reports
      }
      expect(s).toMatchObject({ id: 1, sha: HEADS.content, status: 'ready', error: null });
      seen.length = 0;
      expect(await indexSnapshot(req(), policyFor(config, 'public'), (stage, pct) => seen.push([stage, pct]))).toEqual(s);
      expect(seen).toEqual([]);
    } finally {
      embedLimits.batch = BATCH;
    }
  });

  it.each([['inventory', 0], ['chunk', 20], ['embed', 80]] as const)(
    'Cancel inside %s stops at the next batch boundary: failed (cancelled), and a re-run equals an uninterrupted run (FR-08, CHA-83)',
    async (stage, start) => {
      embedLimits.batch = 2;
      try {
        const policy = policyFor(config, 'public');
        const abort = new AbortController();
        const seen: [string, number][] = [];
        await expect(indexSnapshot(req(), policy, (st, pct) => {
          seen.push([st, pct]);
          if (st === stage && pct > start) abort.abort(); // the first report from inside the stage
        }, abort.signal)).rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
        expect(seen.at(-1)?.[0]).toBe(stage); // stopped inside the stage: no later report
        const [row] = repos();
        expect(row).toMatchObject({ id: 1, status: 'failed', error: 'cancelled' });
        const stageMs = (JSON.parse(row!.stats) as { stage_ms?: object }).stage_ms ?? {};
        expect(Object.keys(stageMs)).toEqual(STAGE_NAMES.slice(0, STAGE_NAMES.indexOf(stage)));
        const part = counts(join(dir, 'c.sqlite'));
        if (stage === 'embed') {
          expect(part.embedded).toBeGreaterThan(0);
          expect(part.embedded).toBeLessThan(part.chunks);
          const d = new Db(join(dir, 'c.sqlite'), { readOnly: true });
          try { expect(() => pickSnapshot(d, config)).toThrow(expect.objectContaining({ code: 'not_ready' })); } finally { d.close(); }
        }
        expect(await indexSnapshot(req(), policy)).toMatchObject({ id: 1, status: 'ready', error: null });
        const whole = join(dir, 'whole.sqlite');
        await indexSnapshot(req({ dbFile: whole }), policy);
        expect(determinismTables(join(dir, 'c.sqlite'))).toEqual(determinismTables(whole));
        expect(counts(join(dir, 'c.sqlite'))).toEqual(counts(whole));
        expect(counts(whole).embedded).toBe(counts(whole).chunks);
      } finally {
        embedLimits.batch = BATCH;
      }
    });

  it('an already-aborted signal is refused as cancelled before the database file exists (CHA-83)', async () => {
    const abort = new AbortController();
    abort.abort();
    await expect(indexSnapshot(req(), policyFor(config, 'public'), undefined, abort.signal)).rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
    expect(existsSync(join(dir, 'c.sqlite'))).toBe(false);
  });

  it('refuses a second run on the same file while the first runs (index_running), then indexes again', async () => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const fake = geminiFetch();
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => { await held; return fake(url, init); }); // embed waits
    let analysed = () => {};
    const atEmbed = new Promise<void>((r) => { analysed = r; });
    const first = indexSnapshot(req(), policyFor(config, 'public'), (stage) => { if (stage === 'analysis') analysed(); });
    await atEmbed;
    await expect(indexSnapshot(req(), policyFor(config, 'public'))).rejects.toMatchObject({ kind: 'conflict', code: 'index_running' });
    release();
    const done = await first;
    expect(done.status).toBe('ready');
    expect(await indexSnapshot(req(), policyFor(config, 'public'))).toEqual(done);
  });

  it('noticeAt is on the snapshot row before the first model call; without it the row stays NULL (CHA-82 D2-A, SEC-16c)', async () => {
    const noticeOn = (file: string) => {
      const d = new Db(file, { readOnly: true });
      try { return (d.prepare('SELECT cloud_notice_at AS t FROM repos').get() as { t: number | null }).t; } finally { d.close(); }
    };
    for (const [file, noticeAt] of [[join(dir, 'c.sqlite'), 1_234], [join(dir, 'd.sqlite'), undefined]] as const) {
      const seen: (number | null)[] = [];
      const fake = geminiFetch();
      vi.stubGlobal('fetch', (url: string, init: RequestInit) => { seen.push(noticeOn(file)); return fake(url, init); });
      expect(await indexSnapshot(req({ dbFile: file, ...(noticeAt !== undefined && { noticeAt }) }), policyFor(config, 'public')))
        .toMatchObject({ status: 'ready', cloud_notice_at: noticeAt ?? null });
      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set([noticeAt ?? null])); // from the first embedding call on
    }
  });

  it('a Cancel at the last (embed, 100) report leaves the row failed (cancelled), not ready, with every vector kept; a re-run is ready', async () => {
    const abort = new AbortController();
    await expect(indexSnapshot(req(), policyFor(config, 'public'), (_, pct) => { if (pct === 100) abort.abort(); }, abort.signal))
      .rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
    expect(repos()[0]).toMatchObject({ status: 'failed', error: 'cancelled' });
    const c = counts(join(dir, 'c.sqlite'));
    expect(c.embedded).toBe(c.chunks);
    expect(await indexSnapshot(req(), policyFor(config, 'public'))).toMatchObject({ status: 'ready' });
  });

  it('holds <db>.lock (this process id) for the whole run and removes it after, also after a failure; a live lock refuses before the file', async () => {
    const lockOf = (name: string) => join(dir, `${name}.sqlite.lock`);
    const held: string[] = [];
    await indexSnapshot(req(), policyFor(config, 'public'), () => held.push(readFileSync(lockOf('c'), 'utf8')));
    expect(held.length).toBeGreaterThan(0);
    expect(new Set(held).size).toBe(1); // one claim: this process id and its creation time
    expect(held[0]).toMatch(new RegExp(`^${process.pid} \\d+$`));
    expect(existsSync(lockOf('c'))).toBe(false);
    const abort = new AbortController();
    await expect(indexSnapshot(req({ dbFile: join(dir, 'd.sqlite') }), policyFor(config, 'public'), () => abort.abort(), abort.signal))
      .rejects.toMatchObject({ code: 'cancelled' });
    expect(existsSync(lockOf('d'))).toBe(false);
    writeFileSync(lockOf('e'), String(process.ppid)); // another live process holds it (a CLI, another window, a purge)
    await expect(indexSnapshot(req({ dbFile: join(dir, 'e.sqlite') }), policyFor(config, 'public')))
      .rejects.toMatchObject({ kind: 'conflict', code: 'index_running' });
    expect(existsSync(join(dir, 'e.sqlite'))).toBe(false);
  });

  it('a purge while the run holds the lock is refused (index_running) and deletes nothing; after the run it succeeds', async () => {
    const file = join(dir, 'c.sqlite');
    const refused: unknown[] = [];
    await indexSnapshot(req(), policyFor(config, 'public'), (stage) => {
      if (stage !== 'analysis' || refused.length > 0) return;
      for (const f of [purgePlan, purge]) {
        try { f(file); } catch (e) { refused.push((e as { code?: string }).code); }
      }
    });
    expect(refused).toEqual(['index_running', 'index_running']);
    expect(purge(file).at(-1)).toBe(file);
  });

  it('expectDb: a file purged or created after the caller read it (the extension\'s visibility, notice) is index_changed under the lock', async () => {
    const file = join(dir, 'c.sqlite');
    const changed = { kind: 'conflict', code: 'index_changed', message: 'The index was purged or created while Index started: run Index again.' };
    const policy = policyFor(config, 'public');
    await expect(indexSnapshot(req({ expectDb: true }), policy)).rejects.toMatchObject(changed); // purged meanwhile
    expect([existsSync(file), existsSync(`${file}.lock`)]).toEqual([false, false]);
    expect(await indexSnapshot(req({ expectDb: false }), policy)).toMatchObject({ status: 'ready' }); // control: as read
    const before = repos();
    await expect(indexSnapshot(req({ expectDb: false }), policy)).rejects.toMatchObject(changed); // created meanwhile
    expect(existsSync(`${file}.lock`)).toBe(false);
    expect(repos()).toEqual(before);
  });

  it('stops between stages when the signal aborts: failed with cancelled, and a re-run resumes to ready (FR-08)', async () => {
    const abort = new AbortController();
    await expect(indexSnapshot(req(), policyFor(config, 'public'), (stage) => { if (stage === 'analysis') abort.abort(); }, abort.signal))
      .rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
    const [row] = repos();
    expect(row).toMatchObject({ id: 1, status: 'failed', error: 'cancelled' });
    expect(Object.keys((JSON.parse(row!.stats) as { stage_ms: object }).stage_ms)).toEqual(['inventory', 'chunk', 'mine', 'analysis']);
    expect(await indexSnapshot(req(), policyFor(config, 'public'))).toMatchObject({ id: 1, status: 'ready', error: null });
  });
});
