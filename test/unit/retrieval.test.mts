import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { embedChunks, embedLimits, normalize, vectorCeilingWarning } from '../../src/core/embed.js';
import { configure } from '../../src/core/llm.js';
import { fuse, topK } from '../../src/core/retrieval.js';
import {
  Db, insertChunks, insertFiles, listSnapshots, loadVectors, open, pendingChunks, setEmbeddings, setStatus, upsertSnapshot,
} from '../../src/core/store.js';
import { geminiFetch } from '../fake-gemini.js';

const chunk = (id: number, path: string, start_line = 1, end_line = 10, kind: 'symbol' | 'window' = 'symbol') =>
  ({ id, path, start_line, end_line, kind });

describe('fuse: Reciprocal Rank Fusion, k = 60 (TC-28, FR-18)', () => {
  const [A, B, C, D] = [chunk(1, 'a.java'), chunk(2, 'b.java'), chunk(3, 'c.java'), chunk(4, 'd.java')];

  it('orders A, C, B, D for full-text A, B, C and vector C, A, D, with both ranks and the summed scores', () => {
    const out = fuse([A, B, C], [C, A, D]);
    expect(out.map((h) => [h.path, h.ftsRank, h.vecRank])).toEqual([
      ['a.java', 1, 2], ['c.java', 3, 1], ['b.java', 2, null], ['d.java', null, 3],
    ]);
    expect(out.map((h) => h.score)).toEqual([1 / 61 + 1 / 62, 1 / 63 + 1 / 61, 1 / 62, 1 / 63]);
  });

  it('breaks equal scores by path, start line, end line and kind, never by row ID', () => {
    const z = chunk(1, 'z.java');
    const a = chunk(9, 'a.java');
    expect(fuse([z], [a]).map((h) => h.id)).toEqual([9, 1]); // 1/61 each
    const later = chunk(1, 'x.java', 5, 9);
    const earlier = chunk(2, 'x.java', 4, 9);
    const shorter = chunk(3, 'x.java', 4, 8);
    const window = chunk(4, 'x.java', 4, 8, 'window');
    // 1/61 each: earlier start line first; 1/62 each: same lines, so kind decides (symbol before window).
    expect(fuse([later, window], [earlier, shorter]).map((h) => h.id)).toEqual([2, 1, 3, 4]);
    expect(fuse([earlier, shorter], [later, window]).map((h) => h.id)).toEqual([2, 1, 3, 4]);
  });

  it('a chunk in one list only still ranks; empty lists give nothing', () => {
    expect(fuse([], [D]).map((h) => [h.id, h.ftsRank, h.vecRank])).toEqual([[4, null, 1]]);
    expect(fuse([], [])).toEqual([]);
  });
});

/** Seeded generator (mulberry32), so the vectors are the same on every run. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('topK: brute-force cosine over one contiguous Float32Array (TC-130, FR-18)', () => {
  const dim = 768;
  const rows = 1_000;
  const rnd = random(130);
  const matrix = new Float32Array(rows * dim);
  for (let r = 0; r < rows; r++) matrix.set(normalize(Float32Array.from({ length: dim }, () => rnd() - 0.5)), r * dim);
  matrix.copyWithin(500 * dim, 7 * dim, 8 * dim); // row 500 duplicates row 7: a tie
  matrix.copyWithin(900 * dim, 7 * dim, 8 * dim); // and so does row 900

  /** The naive reference: score every row, sort by score, then by row (load order). */
  function reference(q: Float32Array, k: number): number[] {
    const scored = Array.from({ length: rows }, (_, r) => {
      let s = 0;
      for (let j = 0; j < dim; j++) s += matrix[r * dim + j]! * q[j]!;
      return { r, s };
    });
    return scored.sort((a, b) => b.s - a.s || a.r - b.r).slice(0, k).map((x) => x.r);
  }

  it('equals the naive reference for 5 queries, top 20', () => {
    for (let i = 0; i < 5; i++) {
      const q = normalize(Float32Array.from({ length: dim }, () => rnd() - 0.5));
      expect(topK(matrix, dim, q)).toEqual(reference(q, 20));
    }
  });

  it('gives ties to the earlier row', () => {
    const q = matrix.slice(7 * dim, 8 * dim);
    expect(topK(matrix, dim, q, 3)).toEqual([7, 500, 900]);
    expect(topK(matrix, dim, q, 3)).toEqual(reference(q, 3));
  });

  it('returns every row when there are fewer than k, and none for an empty matrix', () => {
    expect(topK(matrix.slice(0, 3 * dim), dim, matrix.slice(0, dim), 20)).toHaveLength(3);
    expect(topK(new Float32Array(0), dim, matrix.slice(0, dim))).toEqual([]);
  });

  it('refuses a query of the wrong dimension before scanning', () => {
    expect(() => topK(matrix, dim, new Float32Array(dim - 1))).toThrow(/767 values, expected 768/);
  });
});

describe('normalize and the vector ceiling (04 sections 3.4.5 and 3.7; TC-134 a)', () => {
  it('scales to unit length and refuses a zero or non-finite vector as a provider fault', () => {
    expect(Array.from(normalize(Float32Array.from([3, 4])))).toEqual([0.6000000238418579, 0.800000011920929]);
    expect(() => normalize(new Float32Array(4))).toThrow(expect.objectContaining({ kind: 'provider', code: 'provider_error' }));
    expect(() => normalize(Float32Array.from([1, Number.NaN]))).toThrow(expect.objectContaining({ code: 'provider_error' }));
  });

  it('warns only above 38,400,000 stored floats: 50,000 chunks at 768 is fine, 50,001 is not; 1,536 dimensions halve it', () => {
    expect(vectorCeilingWarning(50_000, 768)).toBeUndefined();
    expect(vectorCeilingWarning(50_001, 768)).toEqual({ code: 'vector_ceiling', floats: 50_001 * 768, ceiling: 38_400_000 });
    expect(vectorCeilingWarning(25_000, 1_536)).toBeUndefined();
    expect(vectorCeilingWarning(25_001, 1_536)).toMatchObject({ code: 'vector_ceiling' });
  });
});

/** A database file holding one snapshot of `n` pending one-line window chunks at `dim` dimensions, written straight to the store. */
function pendingDb(file: string, n: number, dim: number) {
  const db = open(file, { create: true });
  const snapshot = upsertSnapshot(db, {
    repo_root: dirname(file), sha: 'b'.repeat(40), commit_time_ms: 0, visibility: 'public', embed_model: 'm', embed_dim: dim,
    embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
  });
  const fileId = insertFiles(db, snapshot.id, [{ path: 'A.java', module: '(root)', language: 'java', size_bytes: n, line_count: n, skip_reason: null, in_index_prefix: 1 }]).get('A.java')!;
  insertChunks(db, snapshot.id, Array.from({ length: n }, (_, i) => ({
    file_id: fileId, path: 'A.java', kind: 'window' as const, symbol: null, language: 'java', start_line: i + 1, end_line: i + 1, text: 'x', redactions: 0, tokens: '',
  })));
  return { db, snapshot };
}

describe('TC-134 (a): above the ceiling the embedding stage warns and still completes (NFR-18)', () => {
  it('one 4-dimension chunk against a ceiling lowered to 3 floats: the warning, and the vector is stored', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cha-ceiling-'));
    const { db, snapshot } = pendingDb(join(dir, 'ceiling.sqlite'), 1, 4);
    const saved = embedLimits.ceiling;
    try {
      embedLimits.ceiling = 3;
      vi.stubGlobal('fetch', geminiFetch()); // synthetic vectors, no network
      configure(parseConfig({ generationModel: 'g', embeddingModel: 'm', embeddingDimension: 4 }), 'cha-test-key', 'live', dir);
      const stats: Record<string, unknown> = {};
      const warnings: object[] = [];
      const policy = { provider: 'gemini', tier: 'unpaid', visibility: 'public', cloudBlocked: false, noticeAccepted: true } as const;
      await embedChunks({ db, snapshot, policy, stats, warnings });
      expect(warnings).toEqual([{ code: 'vector_ceiling', floats: 4, ceiling: 3 }]);
      expect(stats).toMatchObject({ embedding_calls: 1, embedded: 1 });
      expect(pendingChunks(db, snapshot.id, 10)).toEqual([]);
    } finally {
      embedLimits.ceiling = saved;
      vi.unstubAllGlobals();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** pendingDb with every chunk given a seeded random unit vector, then marked ready; returns the file. */
function syntheticDb(file: string, n: number, dim: number): string {
  const { db, snapshot } = pendingDb(file, n, dim);
  try {
    const rnd = random(87);
    for (let batch = pendingChunks(db, snapshot.id, 5_000); batch.length > 0; batch = pendingChunks(db, snapshot.id, 5_000)) {
      setEmbeddings(db, snapshot, batch.map((c) => ({ id: c.id, vector: normalize(Float32Array.from({ length: dim }, () => rnd() - 0.5)) })));
    }
    setStatus(db, snapshot.id, 'ready');
  } finally {
    db.close();
  }
  return file;
}

// TC-134 (b), 07 CHA-87 (NFR-18): the brute-force scan at the ceiling, reported and never gated; not run in CI (Week 4 design
// F10). CHA_BENCH=1 runs it on a synthetic 50,000 x 768 database; CHA_BENCH_DB=<file.sqlite> measures that database's newest
// ready snapshot instead (05 metric 17), opened read-only, printing counts and timings only. The table goes to stdout.
// ponytail: runs on the vitest Node, not the extension host's (24.22.3 in VS Code 1.151.1), and times random unit query vectors,
// since the scan's cost does not depend on the query's values; embed the evaluation questions instead if 05 needs exactly those.
describe.skipIf(!process.env.CHA_BENCH)('TC-134 (b): vector ceiling benchmark (NFR-18; reported, not gated)', () => {
  it('loadVectors on every Ask (no vector cache, E6), the memory one load holds, and 100 top-20 scans', { timeout: 600_000 }, async () => {
    const N = 50_000, DIM = 768, QUERIES = 100, LOADS = 5;
    const ms = (x: number) => x.toFixed(1);
    const mib = (b: number) => (b / 2 ** 20).toFixed(1);
    const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1]!; // nearest rank
    setFlagsFromString('--expose-gc'); // a forced GC, so the memory row is one load's and not the garbage of several
    const gc = runInNewContext('gc') as () => void;
    const collect = () => { gc(); gc(); }; // one gc() leaves ArrayBuffers in a concurrent sweep; the second completes it
    const dir = mkdtempSync(join(tmpdir(), 'cha-bench-'));
    try {
      const file = process.env.CHA_BENCH_DB ?? syntheticDb(join(dir, 'bench.sqlite'), N, DIM);
      const db = new Db(file, { readOnly: true }); // never writes the database it measures
      try {
        const s = listSnapshots(db).find((x) => x.status === 'ready'); // newest first
        expect(s, 'a ready snapshot').toBeDefined();
        const key = { model: s!.embed_model, dim: s!.embed_dim, prefixVersion: s!.embed_prefix_version };

        collect();
        const base = process.memoryUsage().arrayBuffers;
        let { matrix } = await loadVectors(db, s!.id, key);
        const allocated = process.memoryUsage().arrayBuffers - base; // the matrix plus page copies not yet collected
        collect();
        const held = process.memoryUsage().arrayBuffers - base; // the matrix (ids and page copies collected)

        const loads: number[] = [];
        const loop = monitorEventLoopDelay({ resolution: 10 });
        loop.enable();
        for (let i = 0; i < LOADS; i++) {
          const t0 = performance.now();
          ({ matrix } = await loadVectors(db, s!.id, key));
          loads.push(performance.now() - t0);
        }
        loop.disable();

        const n = matrix.length / key.dim;
        const rnd = random(134);
        const scans = Array.from({ length: QUERIES }, () => {
          const q = normalize(Float32Array.from({ length: key.dim }, () => rnd() - 0.5));
          const t0 = performance.now();
          const top = topK(matrix, key.dim, q);
          const t = performance.now() - t0;
          expect(top).toHaveLength(Math.min(20, n));
          return t;
        });

        console.log([
          `Vector ceiling benchmark (TC-134 b, NFR-18; Node ${process.version}; reported, not gated)`,
          '| Measure | Value | Target (proposed) |', '|---|---|---|',
          `| ${process.env.CHA_BENCH_DB ? 'Given' : 'Synthetic'} database: ${n} chunks x ${key.dim} (${n * key.dim} floats; ceiling ${embedLimits.ceiling}) | matrix ${mib(matrix.byteLength)} MiB | |`,
          `| Memory one load holds (arrayBuffers after a forced GC) | ${mib(held)} MiB | ≤ 200 MiB (03 NFR-18) |`,
          `| Allocated by one load before GC (transient page copies; not compared) | ${mib(allocated)} MiB | reported |`,
          `| loadVectors median / max (${LOADS} loads) | ${ms(pct(loads, 0.5))} / ${ms(Math.max(...loads))} ms | a vector cache only if the median exceeds 1,000 ms (E6) |`,
          // A sample spans a whole timer tick, so the max overstates the step by less than one tick (10 ms; about 16 ms on Windows).
          `| Longest synchronous step during the loads (event-loop delay max; within one timer tick above the step) | ${ms(loop.max / 1e6)} ms | ≤ 200 ms (03 NFR-17) |`,
          `| Scan p50 / p95 / max (${QUERIES} random top-20 queries) | ${ms(pct(scans, 0.5))} / ${ms(pct(scans, 0.95))} / ${ms(Math.max(...scans))} ms | p95 ≤ 200 ms (03 NFR-18, 06 TC-134) |`,
        ].join('\n'));
      } finally {
        db.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
