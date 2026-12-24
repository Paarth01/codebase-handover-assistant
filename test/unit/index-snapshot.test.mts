// ingest.indexSnapshot (04 section 3.4.1; FR-50): the one index run both front ends call. Inputs and the gate come before
// any git call, file or row; stage progress in order; one run per database file in this process; cancel between stages
// and resume (FR-08). The fake Gemini API in live mode with a fake key: SYNTHETIC vectors, nothing recorded.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { indexSnapshot, type IndexRequest } from '../../src/core/ingest.js';
import { configure } from '../../src/core/llm.js';
import { policyFor } from '../../src/core/redact.js';
import { Db } from '../../src/core/store.js';
import { geminiFetch } from '../fake-gemini.js';
import { HEADS } from '../fixtures/heads.mjs';
import { CONTENT, fakeKey, stubGemini, WASM } from './harness.mjs';

const config = parseConfig({ generationModel: 'fixture-gen', embeddingModel: 'fixture-embed', embeddingDimension: 64 });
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

  it('reports each stage in order, ends ready, and returns a ready snapshot unchanged with no stage run (FR-08)', async () => {
    const seen: [string, number][] = [];
    const s = await indexSnapshot(req(), policyFor(config, 'public'), (stage, pct) => seen.push([stage, pct]));
    expect(seen).toEqual([['inventory', 20], ['chunk', 40], ['mine', 60], ['analysis', 80], ['embed', 100]]);
    expect(s).toMatchObject({ id: 1, sha: HEADS.content, status: 'ready', error: null });
    seen.length = 0;
    expect(await indexSnapshot(req(), policyFor(config, 'public'), (stage, pct) => seen.push([stage, pct]))).toEqual(s);
    expect(seen).toEqual([]);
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
