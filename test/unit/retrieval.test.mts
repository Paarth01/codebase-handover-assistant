import { describe, expect, it } from 'vitest';
import { normalize, vectorCeilingWarning } from '../../src/core/embed.js';
import { fuse, topK } from '../../src/core/retrieval.js';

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
