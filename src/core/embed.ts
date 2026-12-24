// Embedding stage of 04 section 3.4.5 (FR-07, FR-08, SEC-01, SEC-03; 4.4). 04 places it in ingest.ts; it is a module of
// its own so that ingest.ts, which the extension's W0 spike command loads, does not pull the model SDK into the
// extension bundle before M3 needs it. It is the only index stage that sends anything off the machine.
import { setImmediate as yieldToLoop } from 'node:timers/promises';
import { ChaError, embeddingInput } from './config';
import { embed } from './llm';
import { outbound, type Policy } from './redact';
import { embeddedCount, pendingChunks, setEmbeddings, type Database, type RepoRow } from './store';

// Code constants (04 sections 3.4.5 and 8.6; all proposed).
const MAX_EMBED_CHARS = 24_000;
const VECTOR_CEILING = 38_400_000; // stored floats: 50,000 chunks x 768 dimensions (NFR-18)
/** Chunks per embedding call. Tests lower it to reach several batches on a small fixture. */
export const embedLimits = { batch: 50 };

/** L2 normalisation, so cosine similarity is a dot product (04 section 3.7). A zero or non-finite vector is a provider fault. */
export function normalize(v: Float32Array): Float32Array {
  let sum = 0;
  for (const x of v) sum += x * x;
  const norm = Math.sqrt(sum);
  if (!(norm > 0 && Number.isFinite(norm))) throw new ChaError('provider', 'provider_error', 'The embedding model returned a zero or invalid vector.');
  return v.map((x) => x / norm);
}

/** NFR-18: the warning added when a snapshot stores more floats than the brute-force ceiling; indexing still completes. */
export function vectorCeilingWarning(chunks: number, dim: number): { code: 'vector_ceiling'; floats: number; ceiling: number } | undefined {
  const floats = chunks * dim;
  return floats > VECTOR_CEILING ? { code: 'vector_ceiling', floats, ceiling: VECTOR_CEILING } : undefined;
}

/** What the embedding stage needs; ingest.ts's IndexContext is a superset. */
export interface EmbedContext {
  db: Database;
  snapshot: RepoRow;
  policy: Policy; // the gate runs again before every batch (04 section 3.9.1)
  stats: Record<string, unknown>;
  warnings: object[];
  signal?: AbortSignal;
}

/**
 * Embed stage: the snapshot's chunks without a vector, in batches of 50 in a fixed order (store.pendingChunks). Each batch
 * gets the document prefix of the snapshot's prefix version, passes redact.outbound (gate plus a second redaction pass),
 * is capped at 24,000 characters per input, goes to llm.embed as one input per chunk, is L2-normalised and stored in one
 * transaction. A failure or cancellation loses at most the current batch; a re-run embeds only what is still missing.
 */
export async function embedChunks(ctx: EmbedContext): Promise<void> {
  const { db, snapshot, stats } = ctx;
  const redactions: Record<string, number> = {};
  let calls = 0;
  for (let batch = pendingChunks(db, snapshot.id, embedLimits.batch); batch.length > 0; batch = pendingChunks(db, snapshot.id, embedLimits.batch)) {
    if (ctx.signal?.aborted) throw new ChaError('cancelled', 'cancelled', 'Indexing was cancelled; a re-run resumes.');
    const inputs = batch.map((c) => embeddingInput(snapshot.embed_prefix_version, 'document', c.text, c.symbol ? `${c.path} ${c.symbol}` : c.path));
    const { texts, counts } = await outbound(inputs, ctx.policy);
    const vectors = await embed(texts.map((t) => t.slice(0, MAX_EMBED_CHARS)), ctx.signal);
    calls++;
    setEmbeddings(db, snapshot, batch.map((c, i) => ({ id: c.id, vector: normalize(vectors[i]!) })));
    for (const [rule, n] of Object.entries(counts)) redactions[rule] = (redactions[rule] ?? 0) + n;
    await yieldToLoop();
  }
  const embedded = embeddedCount(db, snapshot.id);
  const warning = vectorCeilingWarning(embedded, snapshot.embed_dim);
  if (warning) ctx.warnings.push(warning);
  Object.assign(stats, { embedding_calls: calls, embedded, embed_redactions: redactions });
}
