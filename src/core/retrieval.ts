// Hybrid retrieval (04 section 3.7; FR-18, NFR-18): an FTS5 bm25 list and a brute-force cosine list over one contiguous
// Float32Array, fused by Reciprocal Rank Fusion. Ordering never depends on row IDs (NFR-04).
import { embeddingInput } from './config';
import { normalize } from './embed';
import { ftsQuery } from './ingest';
import { embed } from './llm';
import { outbound, type Policy } from './redact';
import { ftsSearch, getChunks, loadVectors, moduleChunkIds, type Database, type RepoRow, type StoredChunk } from './store';

// 04 section 3.7 (all proposed).
const LIST_SIZE = 20;
const RRF_K = 60;
const TOP = 8;

/**
 * Rows of the `dim`-wide row-major matrix with the k highest dot products with `q`, best first. Stored vectors and the
 * query are normalised, so this is cosine similarity. Strict `>` keeps the earlier row on a tie, and rows are loaded in
 * path, start line, end line, kind order, so ties are deterministic.
 */
export function topK(matrix: Float32Array, dim: number, q: Float32Array, k = LIST_SIZE): number[] {
  if (q.length !== dim) throw new Error(`Query vector has ${q.length} values, expected ${dim}`);
  const best: { row: number; score: number }[] = []; // kept sorted, at most k entries
  for (let row = 0, off = 0; off < matrix.length; row++, off += dim) {
    let s = 0;
    for (let j = 0; j < dim; j++) s += matrix[off + j]! * q[j]!;
    if (best.length < k || s > best[best.length - 1]!.score) {
      const at = best.findIndex((b) => s > b.score);
      best.splice(at === -1 ? best.length : at, 0, { row, score: s });
      if (best.length > k) best.pop();
    }
  }
  return best.map((b) => b.row);
}

type ChunkKey = Pick<StoredChunk, 'id' | 'path' | 'start_line' | 'end_line' | 'kind'>;
export type Fused<T extends ChunkKey> = T & { score: number; ftsRank: number | null; vecRank: number | null };

const byKey = (a: ChunkKey, b: ChunkKey) =>
  (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) || a.start_line - b.start_line || a.end_line - b.end_line
  || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);

/**
 * Reciprocal Rank Fusion with k = 60: each chunk scores 1/(60 + rank) per list it is in (ranks are 1-based list
 * positions). Sorted by score, then by the chunk's unique key (path, start line, end line, kind), never by row ID.
 */
export function fuse<T extends ChunkKey>(fts: T[], vec: T[]): Fused<T>[] {
  const out = new Map<number, Fused<T>>();
  const add = (list: T[], field: 'ftsRank' | 'vecRank') => list.forEach((c, i) => {
    const hit = out.get(c.id) ?? { ...c, score: 0, ftsRank: null, vecRank: null };
    hit[field] = i + 1;
    hit.score += 1 / (RRF_K + i + 1);
    out.set(c.id, hit);
  });
  add(fts, 'ftsRank');
  add(vec, 'vecRank');
  return [...out.values()].sort((a, b) => b.score - a.score || byKey(a, b));
}

/**
 * The top 8 chunks of a `ready` snapshot for a question (FR-18). The caller has checked that the snapshot's embedding
 * settings match the configuration that llm.configure() received (FR-07); loadVectors re-checks the stored vectors before
 * any model call. The question is embedded with the query prefix through redact.outbound, so the gate (SEC-01, SEC-16)
 * runs before the only model call. A question with no FTS token uses the vector list alone. The query's redaction counts
 * come back too, for qa_log.redactions (SEC-10, Week 2 D19); `onRedactions` gets them before the embedding call, so a
 * caller still has them when that call fails. `ranked` is the whole fused list (both top-20 lists, with each chunk's
 * ranks), from which qa_log keeps what per-list hit@8 needs (CHA-43); `hits` is its top 8.
 * ponytail: vectors load from the database on every call, in the extension too (no vector cache: Week 3 E6, Week 4 F10).
 * Caching one snapshot's matrix, dropped on re-index, purge or deactivate (04 section 3.7), is the upgrade path if CHA-87's
 * loadVectors median exceeds 1 s.
 * `module` (a pack summary, Week 5 P5) keeps both lists to that files.module; undefined leaves the search as it was.
 * ponytail: loads every vector, then copies the module's rows; filter in loadVectors' SQL if a module pack on a large index is slow.
 */
export async function search(db: Database, snapshot: RepoRow, question: string, policy: Policy, signal?: AbortSignal,
    onRedactions?: (counts: Record<string, number>) => void, module?: string):
    Promise<{ hits: Fused<StoredChunk>[]; ranked: Fused<StoredChunk>[]; redactions: Record<string, number> }> {
  const dim = snapshot.embed_dim;
  let { ids, matrix } = await loadVectors(db, snapshot.id, { model: snapshot.embed_model, dim, prefixVersion: snapshot.embed_prefix_version });
  if (module !== undefined) {
    const keep = moduleChunkIds(db, snapshot.id, module);
    const rows = [...ids.keys()].filter((r) => keep.has(ids[r]!));
    const kept = new Float32Array(rows.length * dim);
    rows.forEach((r, k) => kept.set(matrix.subarray(r * dim, (r + 1) * dim), k * dim));
    [ids, matrix] = [Int32Array.from(rows, (r) => ids[r]!), kept];
  }
  const match = ftsQuery(question);
  const ftsIds = match === '' ? [] : ftsSearch(db, snapshot.id, match, LIST_SIZE, module);
  let vecIds: number[] = [];
  let redactions: Record<string, number> = {};
  if (ids.length > 0) {
    const { texts, counts } = await outbound([embeddingInput(snapshot.embed_prefix_version, 'query', question)], policy);
    redactions = counts;
    onRedactions?.(counts);
    const [q] = await embed(texts, signal);
    vecIds = topK(matrix, dim, normalize(q!)).map((row) => ids[row]!);
  }
  const chunks = new Map(getChunks(db, [...new Set([...ftsIds, ...vecIds])]).map((c) => [c.id, c]));
  const ranked = fuse(ftsIds.map((id) => chunks.get(id)!), vecIds.map((id) => chunks.get(id)!));
  return { hits: ranked.slice(0, TOP), ranked, redactions };
}
