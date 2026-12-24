import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFtsInSync, Db, ftsSearch, getChunks, getSnapshot, indexedLineCount, insertChunks, insertFiles, insertQaLog, latestReadySnapshot,
  loadVectors, open, pendingChunks, replaceAuthorship, setEmbeddings, setStats, setStatus, shownAnswer, tx, upsertSnapshot,
  type AuthorshipRow, type ChunkRow, type Database, type FileRow, type NewSnapshot, type QaLogRow, type RepoRow,
} from '../../src/core/store.js';

const SHA = 'af0eade17a4cfabd51b19075c25cc8045a2dda68';
const SNAP: NewSnapshot = {
  repo_root: '/repo', sha: SHA, commit_time_ms: Date.UTC(2026, 0, 30, 9), visibility: 'public', embed_model: 'm1', embed_dim: 4,
  embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
};
const KEY = { model: 'm1', dim: 4, prefixVersion: 'none' };
const TABLES = ['authors', 'chunks', 'chunks_fts', 'deps', 'file_authorship', 'files', 'open_questions', 'packs', 'qa_log', 'repos'];

let dir: string;
let db: Database;
const count = (sql: string, ...p: (string | number)[]) => (db.prepare(sql).get(...p) as { n: number }).n;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-store-'));
  db = open(join(dir, 'repo.sqlite'), { create: true });
});
afterEach(() => {
  if (db.isOpen) db.close();
  rmSync(dir, { recursive: true, force: true });
});

function chunk(fileId: number, path: string, start: number, end: number, text: string, tokens = ''): ChunkRow {
  return { file_id: fileId, path, kind: 'window', symbol: null, language: 'java', start_line: start, end_line: end, text, redactions: 0, tokens };
}

function snapshotWithChunks(): { snap: RepoRow; ids: number[] } {
  const snap = upsertSnapshot(db, SNAP);
  const files = insertFiles(db, snap.id, [
    { path: 'src/owner/Owner.java', module: 'owner', language: 'java', size_bytes: 10, line_count: 20, skip_reason: null, in_index_prefix: 1 },
    { path: 'src/vet/Vet.java', module: 'vet', language: 'java', size_bytes: 10, line_count: 20, skip_reason: null, in_index_prefix: 1 },
  ]);
  insertChunks(db, snap.id, [
    chunk(files.get('src/vet/Vet.java')!, 'src/vet/Vet.java', 1, 9, 'class Vet { String get_user_name() }', 'get user name getusername'),
    chunk(files.get('src/owner/Owner.java')!, 'src/owner/Owner.java', 1, 9, 'class Owner { Owner findOwnerById() }', 'find owner by id findownerbyid'),
    chunk(files.get('src/owner/Owner.java')!, 'src/owner/Owner.java', 10, 20, 'owner owner owner', ''),
  ]);
  const ids = (db.prepare('SELECT id FROM chunks ORDER BY path, start_line').all() as { id: number }[]).map((r) => r.id);
  return { snap, ids };
}

describe('open (04 section 4.5, CHA-11)', () => {
  it('creates the nine tables plus chunks_fts at schema version 1, with foreign keys on', () => {
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'chunks_fts_%' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    expect(tables).toEqual(TABLES);
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 });
    expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
    db.close();
    db = open(join(dir, 'repo.sqlite'), { create: false }); // re-open is idempotent
    expect(count('SELECT count(*) AS n FROM repos')).toBe(0);
  });

  it('refuses a missing file unless creating, and a file with another schema version', () => {
    expect(() => open(join(dir, 'missing.sqlite'), { create: false })).toThrow(expect.objectContaining({ kind: 'not_found', code: 'not_indexed' }));
    db.exec('PRAGMA user_version = 2');
    db.close();
    expect(() => open(join(dir, 'repo.sqlite'), { create: false })).toThrow(expect.objectContaining({ kind: 'conflict', code: 'schema_mismatch' }));
    rmSync(join(dir, 'repo.sqlite')); // the failed open closed its handle, so the file can be deleted (Windows)
  });

  it('a read path refuses a SQLite file without the CHA schema and writes nothing to it', () => {
    const foreign = new Db(join(dir, 'other.sqlite'));
    foreign.exec('CREATE TABLE notes (x)');
    foreign.close();
    expect(() => open(join(dir, 'other.sqlite'), { create: false })).toThrow(expect.objectContaining({ kind: 'not_found', code: 'not_indexed' }));
    const after = new Db(join(dir, 'other.sqlite'), { readOnly: true });
    expect(after.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).toEqual([{ name: 'notes' }]);
    after.close();
  });

  it('a read path writes nothing, so another connection\'s write transaction does not block it (R2: status bar, tree)', () => {
    db.close();
    const writer = new Db(join(dir, 'repo.sqlite'));
    writer.exec('BEGIN IMMEDIATE'); // a write lock, as an index in another window holds one
    try {
      db = open(join(dir, 'repo.sqlite'), { create: false });
      expect(count('SELECT count(*) AS n FROM repos')).toBe(0);
    } finally {
      writer.exec('ROLLBACK');
      writer.close();
    }
  });

  it('fails on a file that is not SQLite, and releases it', () => {
    writeFileSync(join(dir, 'junk.sqlite'), 'not a database, just text '.repeat(40));
    expect(() => open(join(dir, 'junk.sqlite'), { create: true })).toThrow();
    rmSync(join(dir, 'junk.sqlite'));
  });
});

describe('tx', () => {
  it('commits, rolls back on a throw, and joins an outer transaction', () => {
    tx(db, () => setStats(db, upsertSnapshot(db, SNAP).id, { a: 1 }, []));
    expect(() => tx(db, () => { upsertSnapshot(db, { ...SNAP, embed_dim: 8 }); throw new Error('stop'); })).toThrow('stop');
    expect(count('SELECT count(*) AS n FROM repos')).toBe(1);
    expect(db.isTransaction).toBe(false);
  });
});

describe('snapshot rows (FR-08, DD-15, DD-17)', () => {
  it('creates once and reuses the row on the same key; a different embedding key is a new snapshot', () => {
    const a = upsertSnapshot(db, SNAP, 1);
    expect(a).toMatchObject({ ...SNAP, status: 'indexing', error: null, stats: '{}', warnings: '[]', created_at: 1 });
    expect(upsertSnapshot(db, SNAP, 2).id).toBe(a.id);
    expect(upsertSnapshot(db, { ...SNAP, embed_dim: 8 }).id).not.toBe(a.id);
    expect(upsertSnapshot(db, { ...SNAP, index_prefix: 'src' }).id).not.toBe(a.id);
    expect(count('SELECT count(*) AS n FROM repos')).toBe(3);
  });

  it('returns a ready row unchanged and resets a failed one to indexing', () => {
    const a = upsertSnapshot(db, SNAP);
    expect(() => setStatus(db, a.id, 'failed')).toThrow(/CHECK/); // failed needs a reason
    setStatus(db, a.id, 'failed', 'cancelled');
    expect(getSnapshot(db, a.id)).toMatchObject({ status: 'failed', error: 'cancelled' });
    expect(upsertSnapshot(db, SNAP)).toMatchObject({ id: a.id, status: 'indexing', error: null });
    setStats(db, a.id, { stage_ms: { inventory: 3 } }, [{ code: 'thin_history' }]);
    setStatus(db, a.id, 'ready');
    const ready = getSnapshot(db, a.id);
    expect(upsertSnapshot(db, { ...SNAP, commit_time_ms: 5 }, 99)).toEqual(ready);
    expect(JSON.parse(ready.stats)).toEqual({ stage_ms: { inventory: 3 } });
    expect(() => getSnapshot(db, 999)).toThrow(expect.objectContaining({ code: 'unknown_snapshot' }));
  });

  it('refuses a visibility that differs from the first declaration (DD-17)', () => {
    upsertSnapshot(db, SNAP);
    expect(() => upsertSnapshot(db, { ...SNAP, sha: 'b'.repeat(40), visibility: 'private' }))
      .toThrow(expect.objectContaining({ kind: 'invalid', code: 'visibility_mismatch' }));
    expect(count('SELECT count(*) AS n FROM repos')).toBe(1);
  });

  it('refuses a snapshot of another repository, even at the same SHA (one file per repository, 04 section 4)', () => {
    const a = upsertSnapshot(db, SNAP);
    for (const s of [{ ...SNAP, repo_root: '/fork' }, { ...SNAP, repo_root: '/other', sha: 'b'.repeat(40) }]) {
      expect(() => upsertSnapshot(db, s)).toThrow(expect.objectContaining({ kind: 'invalid', code: 'repo_mismatch' }));
    }
    expect(upsertSnapshot(db, { ...SNAP, sha: 'c'.repeat(40) }).id).not.toBe(a.id); // same repository, another SHA
    expect(count('SELECT count(*) AS n FROM repos')).toBe(2);
  });

  it('picks the newest ready snapshot matching the embedding settings (DD-15)', () => {
    const a = upsertSnapshot(db, SNAP);
    const b = upsertSnapshot(db, { ...SNAP, sha: 'b'.repeat(40) });
    const other = upsertSnapshot(db, { ...SNAP, embed_dim: 8 });
    for (const s of [a, other]) setStatus(db, s.id, 'ready');
    expect(latestReadySnapshot(db, KEY)?.id).toBe(a.id);
    setStatus(db, b.id, 'ready');
    expect(latestReadySnapshot(db, KEY)?.id).toBe(b.id);
    expect(latestReadySnapshot(db, { ...KEY, prefixVersion: 'v2' })).toBeUndefined();
  });
});

describe('files and chunks (FR-02, FR-06, 04 section 4.3)', () => {
  it('inserts files idempotently and returns their IDs', () => {
    const snap = upsertSnapshot(db, SNAP);
    const row = { path: 'a.png', module: '(root)', language: null, size_bytes: 9, line_count: null, skip_reason: 'binary', in_index_prefix: 1 } as const;
    const first = insertFiles(db, snap.id, [row]);
    expect(insertFiles(db, snap.id, [row])).toEqual(first);
    expect(count('SELECT count(*) AS n FROM files')).toBe(1);
    expect(() => insertFiles(db, snap.id, [{ ...row, path: 'b.png', line_count: 3 }])).toThrow(/CHECK/); // skip XOR line count
  });

  it('writes an FTS row only for new chunks, with rowid = chunks.id, and re-runs add nothing', () => {
    const { snap, ids } = snapshotWithChunks();
    expect(count('SELECT count(*) AS n FROM chunks_fts')).toBe(3);
    expect(db.prepare('SELECT rowid AS id, text FROM chunks_fts ORDER BY rowid').all())
      .toEqual(getChunks(db, ids).map((c) => ({ id: c.id, text: c.text })).sort((x, y) => x.id - y.id));
    const fileId = getChunks(db, ids)[0]!.file_id;
    expect(insertChunks(db, snap.id, [chunk(fileId, 'src/owner/Owner.java', 1, 9, 'class Owner { Owner findOwnerById() }')])).toBe(0);
    expect(count('SELECT count(*) AS n FROM chunks_fts')).toBe(3);
    expect(() => assertFtsInSync(db, snap.id)).not.toThrow();
  });

  it('raises a CHECK violation instead of silently dropping the chunk, and rolls back the batch', () => {
    const { snap, ids } = snapshotWithChunks();
    const fileId = getChunks(db, ids)[0]!.file_id;
    expect(() => insertChunks(db, snap.id, [
      chunk(fileId, 'src/owner/Owner.java', 30, 40, 'fine'),
      chunk(fileId, 'src/owner/Owner.java', 50, 49, 'end before start'),
    ])).toThrow(/CHECK/);
    expect(count('SELECT count(*) AS n FROM chunks')).toBe(3);
  });

  it('assertFtsInSync detects a chunk without its FTS row', () => {
    const { snap, ids } = snapshotWithChunks();
    db.prepare('DELETE FROM chunks_fts WHERE rowid = ?').run(ids[0]!);
    expect(() => assertFtsInSync(db, snap.id)).toThrow(/out of sync/);
  });

  it('ranks with bm25 (lower is better) within one snapshot and an optional path prefix', () => {
    const { snap, ids } = snapshotWithChunks();
    const [ownerHead, ownerTail, vet] = ids as [number, number, number];
    expect(ftsSearch(db, snap.id, '"owner"')).toEqual([ownerTail, ownerHead]);
    expect(ftsSearch(db, snap.id, '"user" OR "name"')).toEqual([vet]);
    expect(ftsSearch(db, snap.id, '"owner" OR "user"', 20, 'src/vet/')).toEqual([vet]);
    expect(ftsSearch(db, snap.id, '"owner"', 1)).toEqual([ownerTail]);
    expect(ftsSearch(db, snap.id + 1, '"owner"')).toEqual([]);
  });

  it('indexedLineCount finds only non-skipped files inside the index prefix, by exact path (04 section 3.11.2)', () => {
    const snap = upsertSnapshot(db, SNAP);
    const file = (path: string, extra: Partial<FileRow> = {}): FileRow =>
      ({ path, module: '(root)', language: 'java', size_bytes: 1, line_count: 12, skip_reason: null, in_index_prefix: 1, ...extra });
    insertFiles(db, snap.id, [file('src/A.java'), file('a.png', { line_count: null, skip_reason: 'binary' }), file('docs/B.md', { in_index_prefix: 0 })]);
    expect(indexedLineCount(db, snap.id, 'src/A.java')).toBe(12);
    for (const path of ['a.png', 'docs/B.md', 'src/a.java', 'src/Missing.java', '../src/A.java']) expect(indexedLineCount(db, snap.id, path), path).toBeUndefined();
    expect(indexedLineCount(db, snap.id + 1, 'src/A.java')).toBeUndefined();
  });
});

describe('qa_log (FR-26, 04 section 4.2)', () => {
  const ROW: Omit<QaLogRow, 'repo_id'> = {
    created_at: 1_700_000_000_000, mode: 'cha', eval_run: null, repetition: 1, question: 'Where is an owner found?',
    retrieved: [{ chunkId: 3, path: 'src/A.java', start: 1, end: 9, ftsRank: 1, vecRank: null, score: 0.5 }], sent_chunk_ids: [3],
    dropped_chunk_ids: [], prompt: 'prompt text', redactions: { email: 1 }, raw_responses: [{ raw: '{}', attempts: 1 }],
    validation: [{ claim: 0, ok: true, citations: [] }], output: { refused: false, claims: [] }, refused: 0, refusal_reason: null,
    error: null, provider: 'gemini', gen_model: 'g', embed_model: 'm1', tokens_in: 10, tokens_out: 2, latency_ms: { total: 5 },
  };
  const JSON_COLUMNS = ['retrieved', 'sent_chunk_ids', 'dropped_chunk_ids', 'redactions', 'raw_responses', 'validation', 'output', 'latency_ms'] as const;

  it('insertQaLog writes one row with JSON columns and DDL defaults, and returns its ID', () => {
    const snap = upsertSnapshot(db, SNAP);
    const id = insertQaLog(db, { ...ROW, repo_id: snap.id });
    const stored = db.prepare('SELECT * FROM qa_log WHERE id = ?').get(id) as Record<string, unknown>;
    for (const k of JSON_COLUMNS) stored[k] = JSON.parse(stored[k] as string);
    expect(stored).toEqual({ ...ROW, id, repo_id: snap.id, condition: 'cha', freshness: null, stale: 0 });
    const retrieveOnly = insertQaLog(db, { ...ROW, repo_id: snap.id, mode: 'retrieve_only', output: null, prompt: null, gen_model: null });
    expect(retrieveOnly).toBe(id + 1);
    expect(db.prepare('SELECT output, prompt FROM qa_log WHERE id = ?').get(retrieveOnly)).toEqual({ output: null, prompt: null });
  });

  it('raises a CHECK violation for an inconsistent row instead of storing it', () => {
    const snap = upsertSnapshot(db, SNAP);
    expect(() => insertQaLog(db, { ...ROW, repo_id: snap.id, error: 'provider_error' })).toThrow(/CHECK/); // error with output
    expect(() => insertQaLog(db, { ...ROW, repo_id: snap.id, refused: 1 })).toThrow(/CHECK/); // refused with no reason
    expect(count('SELECT count(*) AS n FROM qa_log')).toBe(0);
  });

  it('shownAnswer reads only an answer the Ask view can show: mode cha, no eval run, with output (FR-42, 05 section 3.7)', () => {
    const snap = upsertSnapshot(db, SNAP);
    const shown = insertQaLog(db, { ...ROW, repo_id: snap.id });
    const hidden = [
      insertQaLog(db, { ...ROW, repo_id: snap.id, mode: 'retrieve_only', output: null, prompt: null, gen_model: null }),
      insertQaLog(db, { ...ROW, repo_id: snap.id, eval_run: 'run-1' }),
      insertQaLog(db, { ...ROW, repo_id: snap.id, output: null, error: 'cancelled' }),
    ];
    expect(shownAnswer(db, shown)).toEqual({
      repo_id: snap.id, output: JSON.stringify(ROW.output), validation: JSON.stringify(ROW.validation), freshness: null,
    });
    for (const id of [...hidden, shown + 100]) expect(shownAnswer(db, id), String(id)).toBeUndefined();
  });
});

describe('embeddings (FR-07, 04 section 4.4)', () => {
  it('stores Float32 BLOBs with the snapshot metadata and loads them back in a fixed order', async () => {
    const { snap, ids } = snapshotWithChunks();
    expect(pendingChunks(db, snap.id, 2).map((c) => c.id)).toEqual(ids.slice(0, 2));
    const vectors = ids.map((id, i) => ({ id, vector: new Float32Array([i, 0.5, -1, 1 / 3]) }));
    setEmbeddings(db, snap, vectors.slice(0, 2));
    setEmbeddings(db, snap, vectors.slice(2));
    expect(pendingChunks(db, snap.id, 10)).toEqual([]);
    expect(db.prepare('SELECT DISTINCT length(embedding) AS bytes, embed_model, embed_dim, embed_prefix_version FROM chunks').all())
      .toEqual([{ bytes: 16, embed_model: 'm1', embed_dim: 4, embed_prefix_version: 'none' }]);
    const { ids: loaded, matrix } = await loadVectors(db, snap.id, KEY);
    expect([...loaded]).toEqual(ids);
    expect([...matrix]).toEqual(vectors.flatMap((v) => [...v.vector]));
  });

  it('a 768-dimension vector is a 3,072-byte BLOB that reads back exactly (TC-09 a)', async () => {
    const snap = upsertSnapshot(db, { ...SNAP, embed_dim: 768 });
    const [fileId] = insertFiles(db, snap.id, [{ path: 'A.java', module: '(root)', language: 'java', size_bytes: 1, line_count: 1, skip_reason: null, in_index_prefix: 1 }]).values();
    insertChunks(db, snap.id, [chunk(fileId!, 'A.java', 1, 1, 'x')]);
    const big = new Float32Array(800).map((_, i) => Math.sin(i));
    const vector = big.subarray(16, 784); // a view: only its own 768 floats may be stored
    setEmbeddings(db, snap, [{ id: pendingChunks(db, snap.id, 1)[0]!.id, vector }]);
    expect(count('SELECT length(embedding) AS n FROM chunks')).toBe(3072);
    expect((await loadVectors(db, snap.id, { ...KEY, dim: 768 })).matrix).toEqual(vector);
  });

  it('refuses wrong lengths and already-embedded chunks', () => {
    const { snap, ids } = snapshotWithChunks();
    expect(() => setEmbeddings(db, snap, [{ id: ids[0]!, vector: new Float32Array(3) }])).toThrow(/expected 4/);
    setEmbeddings(db, snap, [{ id: ids[0]!, vector: new Float32Array(4) }]);
    expect(() => setEmbeddings(db, snap, [{ id: ids[0]!, vector: new Float32Array(4) }])).toThrow(/not a pending chunk/);
  });

  it('fails with reindex_needed when the embedding settings do not match (FR-07, TC-11)', async () => {
    const { snap, ids } = snapshotWithChunks();
    setEmbeddings(db, snap, ids.map((id) => ({ id, vector: new Float32Array(4) })));
    await expect(loadVectors(db, snap.id, { ...KEY, model: 'm2' })).rejects.toMatchObject({ kind: 'conflict', code: 'reindex_needed' });
    await expect(loadVectors(db, snap.id, { ...KEY, prefixVersion: 'v2' })).rejects.toMatchObject({ code: 'reindex_needed' });
  });
});

describe('authors and file authorship (FR-10, SEC-13)', () => {
  it('replaces the snapshot rows in one transaction and derives revisions from non-bot changes', () => {
    const { snap } = snapshotWithChunks();
    const h = (c: string) => c.repeat(64);
    const authors = [
      { display_name: 'Avery Lane', email_hash: h('a'), is_bot: 0, first_commit_at: 1, last_commit_at: 5 },
      { display_name: 'dependabot[bot]', email_hash: h('b'), is_bot: 1, first_commit_at: 2, last_commit_at: 2 },
    ] as const;
    const share = { created_file: 0, others_changes: 0, lines_added: 1, lines_deleted: 0, last_change_at: 5 } as const;
    const rows: AuthorshipRow[] = [
      { ...share, path: 'src/owner/Owner.java', email_hash: h('a'), created_file: 1, changes: 3 },
      { ...share, path: 'src/owner/Owner.java', email_hash: h('b'), changes: 2 },
    ];
    replaceAuthorship(db, snap.id, [...authors], rows);
    replaceAuthorship(db, snap.id, [...authors], rows); // a re-run rewrites, never duplicates
    expect(db.prepare('SELECT id, display_name FROM authors ORDER BY id').all().map((r) => r.display_name)).toEqual(['Avery Lane', 'dependabot[bot]']);
    expect(count('SELECT count(*) AS n FROM file_authorship')).toBe(2);
    expect(db.prepare('SELECT path, revisions FROM files ORDER BY path').all())
      .toEqual([{ path: 'src/owner/Owner.java', revisions: 3 }, { path: 'src/vet/Vet.java', revisions: 0 }]);
  });

  it('rejects an e-mail-like display name, and an unknown path without keeping partial rows', () => {
    const { snap } = snapshotWithChunks();
    const author = { display_name: 'x', email_hash: 'c'.repeat(64), is_bot: 0, first_commit_at: 1, last_commit_at: 1 } as const;
    expect(() => replaceAuthorship(db, snap.id, [{ ...author, display_name: 'someone@fixture.invalid' }], [])).toThrow(/CHECK/);
    expect(() => replaceAuthorship(db, snap.id, [author], [{
      path: 'gone.java', email_hash: 'c'.repeat(64), created_file: 1, changes: 1, others_changes: 0, lines_added: 0, lines_deleted: 0, last_change_at: 1,
    }])).toThrow(/unknown file or author/);
    expect(count('SELECT count(*) AS n FROM authors')).toBe(0);
  });
});

describe('W0 shim', () => {
  it('Db is the node:sqlite class that open() uses', () => {
    expect(db).toBeInstanceOf(Db);
  });
});
