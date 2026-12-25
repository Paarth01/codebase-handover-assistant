import * as sqlite from 'node:sqlite';
import { existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync, type Stats } from 'node:fs';
import { dirname } from 'node:path';
import { setImmediate as yieldToLoop } from 'node:timers/promises';
import { ChaError, prefixVersion, type Config } from './config';

// Node 26 renamed DatabaseSync to Database (DEP0210); Node 22-24 export only DatabaseSync (04 section 4.5).
export const Db = (sqlite as { Database?: typeof sqlite.DatabaseSync }).Database ?? sqlite.DatabaseSync;
export type Database = InstanceType<typeof Db>;

export const SCHEMA_VERSION = 1;

// 04 section 4.2, verbatim. open() reads PRAGMA user_version first: 0 = new file, 1 = this schema.
export const SCHEMA = `
PRAGMA user_version = ${SCHEMA_VERSION};

CREATE TABLE IF NOT EXISTS repos (
    id                   INTEGER PRIMARY KEY,
    repo_root            TEXT    NOT NULL,
    sha                  TEXT    NOT NULL CHECK (length(sha) IN (40, 64)),
    commit_time_ms       INTEGER NOT NULL,
    visibility           TEXT    NOT NULL CHECK (visibility IN ('public', 'private')),
    cloud_notice_at      INTEGER,
    embed_model          TEXT    NOT NULL,
    embed_dim            INTEGER NOT NULL CHECK (embed_dim BETWEEN 1 AND 1536),
    embed_prefix_version TEXT    NOT NULL,
    grammar_versions     TEXT    NOT NULL,
    module_root          TEXT    NOT NULL DEFAULT '',
    index_prefix         TEXT    NOT NULL DEFAULT '',
    status               TEXT    NOT NULL DEFAULT 'indexing' CHECK (status IN ('indexing', 'ready', 'failed')),
    error                TEXT,
    stats                TEXT    NOT NULL DEFAULT '{}',
    warnings             TEXT    NOT NULL DEFAULT '[]',
    created_at           INTEGER NOT NULL,
    updated_at           INTEGER NOT NULL,
    CHECK (status <> 'failed' OR error IS NOT NULL),
    UNIQUE (sha, embed_model, embed_dim, embed_prefix_version, index_prefix)
);

CREATE TABLE IF NOT EXISTS files (
    id              INTEGER PRIMARY KEY,
    repo_id         INTEGER NOT NULL REFERENCES repos(id),
    path            TEXT    NOT NULL,
    module          TEXT    NOT NULL,
    language        TEXT,
    size_bytes      INTEGER NOT NULL CHECK (size_bytes >= 0),
    line_count      INTEGER CHECK (line_count >= 0),
    skip_reason     TEXT    CHECK (skip_reason IN ('binary', 'too_large', 'vendored', 'not_regular',
                                                   'unsafe_path', 'long_lines', 'secret_path')),
    in_index_prefix INTEGER NOT NULL DEFAULT 1 CHECK (in_index_prefix IN (0, 1)),
    revisions       INTEGER NOT NULL DEFAULT 0 CHECK (revisions >= 0),
    CHECK ((skip_reason IS NULL) = (line_count IS NOT NULL)),
    UNIQUE (repo_id, path)
);

CREATE TABLE IF NOT EXISTS chunks (
    id                   INTEGER PRIMARY KEY,
    repo_id              INTEGER NOT NULL REFERENCES repos(id),
    file_id              INTEGER NOT NULL REFERENCES files(id),
    path                 TEXT    NOT NULL,
    kind                 TEXT    NOT NULL CHECK (kind IN ('symbol', 'window')),
    symbol               TEXT,
    language             TEXT,
    start_line           INTEGER NOT NULL CHECK (start_line >= 1),
    end_line             INTEGER NOT NULL,
    text                 TEXT    NOT NULL,
    redactions           INTEGER NOT NULL DEFAULT 0,
    embedding            BLOB,
    embed_model          TEXT,
    embed_dim            INTEGER,
    embed_prefix_version TEXT,
    embedded_at          INTEGER,
    CHECK (end_line >= start_line),
    CHECK ((embedding IS NULL) = (embedded_at IS NULL)),
    CHECK ((embedding IS NULL) = (embed_model IS NULL)),
    CHECK ((embedding IS NULL) = (embed_dim IS NULL)),
    CHECK ((embedding IS NULL) = (embed_prefix_version IS NULL)),
    CHECK (embedding IS NULL OR length(embedding) = 4 * embed_dim),
    UNIQUE (repo_id, path, kind, start_line, end_line)
);
CREATE INDEX IF NOT EXISTS chunks_order   ON chunks (repo_id, path, start_line, end_line, kind);
CREATE INDEX IF NOT EXISTS chunks_pending ON chunks (repo_id) WHERE embedding IS NULL;

CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(text, tokens);

CREATE TABLE IF NOT EXISTS authors (
    id              INTEGER PRIMARY KEY,
    repo_id         INTEGER NOT NULL REFERENCES repos(id),
    display_name    TEXT    NOT NULL CHECK (instr(display_name, '@') = 0),
    email_hash      TEXT    NOT NULL CHECK (length(email_hash) = 64),
    is_bot          INTEGER NOT NULL DEFAULT 0 CHECK (is_bot IN (0, 1)),
    first_commit_at INTEGER NOT NULL,
    last_commit_at  INTEGER NOT NULL,
    UNIQUE (repo_id, email_hash)
);

CREATE TABLE IF NOT EXISTS file_authorship (
    repo_id        INTEGER NOT NULL REFERENCES repos(id),
    file_id        INTEGER NOT NULL REFERENCES files(id),
    author_id      INTEGER NOT NULL REFERENCES authors(id),
    created_file   INTEGER NOT NULL CHECK (created_file IN (0, 1)),
    changes        INTEGER NOT NULL CHECK (changes >= 1),
    others_changes INTEGER NOT NULL CHECK (others_changes >= 0),
    lines_added    INTEGER NOT NULL DEFAULT 0,
    lines_deleted  INTEGER NOT NULL DEFAULT 0,
    last_change_at INTEGER NOT NULL,
    doa            REAL,
    doa_norm       REAL,
    is_doa_author  INTEGER NOT NULL DEFAULT 0 CHECK (is_doa_author IN (0, 1)),
    PRIMARY KEY (file_id, author_id)
);
CREATE INDEX IF NOT EXISTS file_authorship_repo ON file_authorship (repo_id);

CREATE TABLE IF NOT EXISTS deps (
    id          INTEGER PRIMARY KEY,
    repo_id     INTEGER NOT NULL REFERENCES repos(id),
    src_file_id INTEGER NOT NULL REFERENCES files(id),
    dst_file_id INTEGER REFERENCES files(id),
    target      TEXT    NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS deps_unique ON deps (repo_id, src_file_id, target, coalesce(dst_file_id, 0));

CREATE TABLE IF NOT EXISTS qa_log (
    id                INTEGER PRIMARY KEY,
    repo_id           INTEGER NOT NULL REFERENCES repos(id),
    created_at        INTEGER NOT NULL,
    mode              TEXT    NOT NULL CHECK (mode IN ('cha', 'retrieve_only', 'no_retrieval', 'pack')),
    eval_run          TEXT,
    condition         TEXT    NOT NULL DEFAULT 'cha' CHECK (condition IN ('cha', 'no_retrieval', 'fts_only',
                          'vector_only', 'validator_off', 'refusal_off', 'expansion', 'cha_local')),
    repetition        INTEGER NOT NULL DEFAULT 1 CHECK (repetition >= 1),
    question          TEXT    NOT NULL CHECK (length(question) BETWEEN 1 AND 2000),
    retrieved         TEXT    NOT NULL DEFAULT '[]',
    sent_chunk_ids    TEXT    NOT NULL DEFAULT '[]',
    dropped_chunk_ids TEXT    NOT NULL DEFAULT '[]',
    prompt            TEXT,
    redactions        TEXT    NOT NULL DEFAULT '{}',
    raw_responses     TEXT    NOT NULL DEFAULT '[]',
    validation        TEXT    NOT NULL DEFAULT '[]',
    output            TEXT,
    refused           INTEGER NOT NULL DEFAULT 0 CHECK (refused IN (0, 1)),
    refusal_reason    TEXT    CHECK (refusal_reason IN ('no_context', 'model_output_invalid',
                                                        'model_not_found', 'no_valid_claims')),
    error             TEXT,
    provider          TEXT,
    gen_model         TEXT,
    embed_model       TEXT,
    tokens_in         INTEGER,
    tokens_out        INTEGER,
    latency_ms        TEXT    NOT NULL DEFAULT '{}',
    freshness         TEXT,
    stale             INTEGER NOT NULL DEFAULT 0 CHECK (stale IN (0, 1)),
    CHECK (refused = (refusal_reason IS NOT NULL)),
    CHECK (error IS NULL OR output IS NULL)
);
CREATE INDEX IF NOT EXISTS qa_log_repo ON qa_log (repo_id, created_at);
CREATE INDEX IF NOT EXISTS qa_log_eval ON qa_log (eval_run, condition, repetition) WHERE eval_run IS NOT NULL;

CREATE TABLE IF NOT EXISTS packs (
    id                INTEGER PRIMARY KEY,
    repo_id           INTEGER NOT NULL REFERENCES repos(id),
    module            TEXT    NOT NULL,
    version           INTEGER NOT NULL CHECK (version >= 1),
    status            TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'superseded')),
    qa_id             INTEGER REFERENCES qa_log(id),
    markdown          TEXT    NOT NULL,
    reviewed_markdown TEXT,
    reviewer_role     TEXT,
    reviewed_at       INTEGER,
    claims            TEXT    NOT NULL DEFAULT '[]',
    freshness         TEXT,
    stale             INTEGER NOT NULL DEFAULT 0 CHECK (stale IN (0, 1)),
    created_at        INTEGER NOT NULL,
    UNIQUE (repo_id, module, version),
    CHECK (status <> 'reviewed'
           OR (reviewed_markdown IS NOT NULL AND reviewer_role IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS packs_one_reviewed ON packs (repo_id, module) WHERE status = 'reviewed';

CREATE TABLE IF NOT EXISTS open_questions (
    id                INTEGER PRIMARY KEY,
    repo_id           INTEGER NOT NULL REFERENCES repos(id),
    module            TEXT    NOT NULL,
    source            TEXT    NOT NULL CHECK (source IN ('refusal', 'risk')),
    source_key        TEXT    NOT NULL,
    risk_kind         TEXT    CHECK (risk_kind IN ('inactive_island', 'no_clear_author', 'island', 'hotspot')),
    priority          INTEGER NOT NULL,
    question          TEXT    NOT NULL,
    file_paths        TEXT    NOT NULL DEFAULT '[]',
    status            TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'escalated', 'dropped')),
    answer_text       TEXT,
    answerer_role     TEXT,
    status_changed_at INTEGER,
    created_at        INTEGER NOT NULL,
    UNIQUE (repo_id, module, source, source_key),
    CHECK ((source = 'risk') = (risk_kind IS NOT NULL)),
    CHECK (status = 'open' OR (answer_text IS NOT NULL AND status_changed_at IS NOT NULL))
);
`;

/** Runs at every open(): fails fast if this SQLite build lacks FTS5 (04 section 4.5). */
export function probeFts5(db: Database): void {
  db.exec('CREATE VIRTUAL TABLE temp.cha_probe USING fts5(x); DROP TABLE temp.cha_probe;');
}

/**
 * Opens one database file (04 section 4.5). Only indexing passes `create: true`; every other path refuses a
 * missing file. A file this code cannot use is closed again before the error leaves, so no handle leaks. `readOnly`
 * (never with create) is for a tool that must leave the file and its WAL byte-identical: a read-write close checkpoints
 * the WAL into the file (PR #94 review). foreign_keys and probeFts5's temp table work on a read-only connection.
 */
export function open(file: string, { create, readOnly = false }: { create: true; readOnly?: false } | { create: false; readOnly?: boolean }): Database {
  if (!create && !existsSync(file)) throw new ChaError('not_found', 'not_indexed', 'Repository not indexed');
  const db = new Db(file, { readOnly, timeout: 5_000 }); // busy timeout (proposed); allowExtension stays false
  try {
    db.exec('PRAGMA foreign_keys = ON');
    probeFts5(db);
    const { user_version: v } = db.prepare('PRAGMA user_version').get() as { user_version: number };
    // purgePlan refuses this file too (SEC-09: only user_version 1 is CHA's), so the advice is to delete it by hand.
    // ponytail: until a schema 2 exists, any other version is a file CHA cannot tell from a foreign one; migrate then.
    if (v !== 0 && v !== SCHEMA_VERSION) {
      throw new ChaError('conflict', 'schema_mismatch', `Database ${file} has schema version ${v}, not ${SCHEMA_VERSION}: another CHA version `
        + 'wrote it, and purge refuses it. Delete the file by hand, then index again.');
    }
    // Only indexing may write the schema: a read path never adds CHA's tables to some other SQLite file.
    if (v === 0 && !create) throw new ChaError('not_found', 'not_indexed', 'Repository not indexed');
    // NFR-17 (TC-125, Week 4 gate B): with the default rollback journal and synchronous FULL, every COMMIT waited for disk
    // flushes on the extension host's thread (up to about 350 ms on the Windows laptop). WAL with synchronous NORMAL flushes
    // only at checkpoints: a power loss can drop the last commits (FR-08's re-run redoes them), never corrupt the file. WAL
    // is a property of the file, so only indexing sets it; a read path writes one qa_log row, or a recheck's one transaction
    // of freshness updates (setFreshness), and keeps FULL.
    // SCHEMA is idempotent; a read path (v = 1 here, tables unchanged since W0) writes nothing, so no write lock.
    if (create) db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; ${SCHEMA}`);
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

/** Runs fn inside one transaction. fn must be synchronous: never await inside. Nested calls join the outer one. */
export function tx<T>(db: Database, fn: () => T): T {
  if (db.isTransaction) return fn();
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}

// Row shapes mirror the DDL (snake_case), so values bind and read without a mapping layer.

export type Visibility = 'public' | 'private';
export type SnapshotStatus = 'indexing' | 'ready' | 'failed';
export type SkipReason = 'binary' | 'too_large' | 'vendored' | 'not_regular' | 'unsafe_path' | 'long_lines' | 'secret_path';
export interface EmbeddingKey { model: string; dim: number; prefixVersion: string }

export interface RepoRow {
  id: number; repo_root: string; sha: string; commit_time_ms: number; visibility: Visibility;
  cloud_notice_at: number | null; embed_model: string; embed_dim: number; embed_prefix_version: string;
  grammar_versions: string; module_root: string; index_prefix: string; status: SnapshotStatus;
  error: string | null; stats: string; warnings: string; created_at: number; updated_at: number;
}
export type NewSnapshot = Pick<RepoRow, 'repo_root' | 'sha' | 'commit_time_ms' | 'visibility' | 'embed_model' | 'embed_dim'
  | 'embed_prefix_version' | 'grammar_versions' | 'module_root' | 'index_prefix'>;

export function getSnapshot(db: Database, id: number): RepoRow {
  const row = db.prepare('SELECT * FROM repos WHERE id = ?').get(id) as RepoRow | undefined;
  if (!row) throw new ChaError('not_found', 'unknown_snapshot', `No snapshot with ID ${id}.`);
  return row;
}

/**
 * Creates or reuses the snapshot row on its unique key (04 section 3.4.1 step 3, FR-08). A `ready` row is
 * returned unchanged; any other row goes back to `indexing` with its error cleared, so a re-run resumes.
 * The first snapshot binds the file to its repository (one file per repository, 04 section 4; repo_root is what
 * 3.13.1's repoKey hashes) and its visibility binds every later one (DD-17). module_root is not in the key, but
 * files.module was derived from it, so a re-run with another module root is refused rather than silently ignored.
 */
export function upsertSnapshot(db: Database, s: NewSnapshot, now = Date.now()): RepoRow {
  return tx(db, () => {
    const first = db.prepare('SELECT repo_root, visibility FROM repos ORDER BY id LIMIT 1').get() as
      Pick<RepoRow, 'repo_root' | 'visibility'> | undefined;
    if (first && first.repo_root !== s.repo_root) {
      throw new ChaError('invalid', 'repo_mismatch',
        `This database file belongs to the repository at ${first.repo_root}: index ${s.repo_root} into another --db file.`);
    }
    if (first && first.visibility !== s.visibility) {
      throw new ChaError('invalid', 'visibility_mismatch',
        `This repository was first indexed as ${first.visibility}; purge it to change the visibility (DD-17).`);
    }
    db.prepare(`INSERT INTO repos (repo_root, sha, commit_time_ms, visibility, embed_model, embed_dim, embed_prefix_version,
                                   grammar_versions, module_root, index_prefix, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (sha, embed_model, embed_dim, embed_prefix_version, index_prefix) DO NOTHING`)
      .run(s.repo_root, s.sha, s.commit_time_ms, s.visibility, s.embed_model, s.embed_dim, s.embed_prefix_version,
        s.grammar_versions, s.module_root, s.index_prefix, now, now);
    const row = db.prepare(`SELECT * FROM repos WHERE sha = ? AND embed_model = ? AND embed_dim = ?
                            AND embed_prefix_version = ? AND index_prefix = ?`)
      .get(s.sha, s.embed_model, s.embed_dim, s.embed_prefix_version, s.index_prefix) as unknown as RepoRow;
    if (row.module_root !== s.module_root) {
      throw new ChaError('conflict', 'module_root_mismatch', `Snapshot ${row.id} was indexed with module root "${row.module_root}": `
        + 'index again with that module root, or into another database file.');
    }
    if (row.status === 'ready') return row;
    db.prepare("UPDATE repos SET status = 'indexing', error = NULL, commit_time_ms = ?, grammar_versions = ?, updated_at = ? WHERE id = ?")
      .run(s.commit_time_ms, s.grammar_versions, now, row.id);
    return getSnapshot(db, row.id);
  });
}

/** Status transition; `failed` needs an error code such as `cancelled` (a CHECK enforces it). */
export function setStatus(db: Database, id: number, status: SnapshotStatus, error: string | null = null, now = Date.now()): void {
  db.prepare('UPDATE repos SET status = ?, error = ?, updated_at = ? WHERE id = ?').run(status, error, now, id);
}

/** Per-stage durations and counts (04 section 3.4.1 step 4) and confidence warnings, stored as JSON. */
export function setStats(db: Database, id: number, stats: object, warnings: object[], now = Date.now()): void {
  db.prepare('UPDATE repos SET stats = ?, warnings = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(stats), JSON.stringify(warnings), now, id);
}

/** Every snapshot in the file, newest first. */
export function listSnapshots(db: Database): RepoRow[] {
  return db.prepare('SELECT * FROM repos ORDER BY id DESC').all() as unknown as RepoRow[];
}

/** DD-15: the newest `ready` snapshot whose embedding settings match the configuration. */
export function latestReadySnapshot(db: Database, e: EmbeddingKey): RepoRow | undefined {
  return db.prepare(`SELECT * FROM repos WHERE status = 'ready' AND embed_model = ? AND embed_dim = ? AND embed_prefix_version = ?
                     ORDER BY id DESC LIMIT 1`).get(e.model, e.dim, e.prefixVersion) as RepoRow | undefined;
}

/**
 * DD-15: the newest `ready` snapshot whose embedding model, dimension and prefix version match the configuration, or
 * the one `id` names. Every refusal comes before any model call (FR-07, FR-08). Both front ends call it (FR-50); the
 * extension shows `cha index` and `cha purge` as its command titles.
 */
export function pickSnapshot(db: Database, config: Pick<Config, 'provider' | 'embeddingModel' | 'embeddingDimension'>, id?: number): RepoRow {
  const key = { model: config.embeddingModel, dim: config.embeddingDimension, prefixVersion: prefixVersion(config.provider, config.embeddingModel) };
  const matches = (s: RepoRow) => s.embed_model === key.model && s.embed_dim === key.dim && s.embed_prefix_version === key.prefixVersion;
  const reindex = (s: RepoRow) => new ChaError('conflict', 'reindex_needed', `Snapshot ${s.id} was embedded with another embedding model, `
    + 'dimension or prefix version than the configuration: re-index the repository with cha index.');
  const notReady = (s: RepoRow) => new ChaError('conflict', 'not_ready', `Snapshot ${s.id} is ${s.status}${s.error ? ` (${s.error})` : ''}, `
    + 'not ready: re-run cha index to complete it.');
  if (id !== undefined) {
    const s = getSnapshot(db, id);
    if (s.status !== 'ready') throw notReady(s);
    if (!matches(s)) throw reindex(s);
    return s;
  }
  const found = latestReadySnapshot(db, key);
  if (found) return found;
  const all = listSnapshots(db);
  const ready = all.find((s) => s.status === 'ready');
  if (ready) throw reindex(ready);
  if (all[0]) throw notReady(all[0]);
  throw new ChaError('not_found', 'not_indexed', 'Repository not indexed: run cha index first.');
}

/**
 * A ready snapshot without stats.doa_files was indexed by Week 1 code, which kept .mailmap chunks (author names), so no
 * answer is generated from it; refused as riskReport refuses it, before any model call. Retrieval alone may still read it.
 */
export function requireAnalysed(s: RepoRow): void {
  if ((JSON.parse(s.stats) as { doa_files?: number }).doa_files === undefined) {
    throw new ChaError('conflict', 'reindex_needed', `Snapshot ${s.id} was indexed by an earlier CHA version: `
      + 'remove it with cha purge and index again with cha index.');
  }
}

export interface FileRow {
  path: string; module: string; language: string | null; size_bytes: number; line_count: number | null;
  skip_reason: SkipReason | null; in_index_prefix: 0 | 1;
}

/**
 * Inserts the snapshot's files, idempotently on (repo_id, path), in one transaction; returns path -> file ID
 * for the given rows. Callers batch at most 500 rows per call (04 section 3.4.7).
 * `ON CONFLICT ... DO NOTHING` rather than 04's `INSERT OR IGNORE`: OR IGNORE also skips rows that break a
 * CHECK, silently losing them (local test); this form ignores only the duplicate.
 */
export function insertFiles(db: Database, snapshotId: number, rows: FileRow[]): Map<string, number> {
  const insert = db.prepare(`INSERT INTO files (repo_id, path, module, language, size_bytes, line_count, skip_reason, in_index_prefix)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (repo_id, path) DO NOTHING`);
  const select = db.prepare('SELECT id FROM files WHERE repo_id = ? AND path = ?');
  return tx(db, () => new Map(rows.map((r) => {
    insert.run(snapshotId, r.path, r.module, r.language, r.size_bytes, r.line_count, r.skip_reason, r.in_index_prefix);
    return [r.path, (select.get(snapshotId, r.path) as { id: number }).id];
  })));
}

export interface KeptFile { id: number; path: string; module: string; language: string | null; revisions: number; line_count: number }
/**
 * The snapshot's files without a skip reason, by path (NFR-04): the files git mining covers (FR-02) and the risk report
 * lists (FR-17), inside the index prefix or not.
 */
export function keptFiles(db: Database, snapshotId: number): KeptFile[] {
  return db.prepare('SELECT id, path, module, language, revisions, line_count FROM files WHERE repo_id = ? AND skip_reason IS NULL ORDER BY path')
    .all(snapshotId) as unknown as KeptFile[];
}

/**
 * Line count of one indexed file (non-skipped, inside the index prefix: 04 section 3.11.2), by exact, case-sensitive
 * path; undefined for any other path. The validator's path and range checks, with no git call (FR-21, TC-45).
 */
export function indexedLineCount(db: Database, snapshotId: number, path: string): number | undefined {
  return (db.prepare('SELECT line_count FROM files WHERE repo_id = ? AND path = ? AND skip_reason IS NULL AND in_index_prefix = 1')
    .get(snapshotId, path) as { line_count: number } | undefined)?.line_count;
}

/**
 * One qa_log row (04 section 4.2; FR-26). JSON columns are values here and JSON text in the table. `condition` defaults
 * to cha (FR-36: only cha eval writes another); `freshness` and `stale` keep their DDL defaults here: only setFreshness (FR-31) writes them.
 * `question` is stored as typed (local data, SEC-08, D5); every outbound copy of it is redacted.
 */
export interface QaLogRow {
  repo_id: number; created_at: number; mode: 'cha' | 'retrieve_only' | 'no_retrieval' | 'pack'; condition?: 'cha' | 'no_retrieval';
  eval_run: string | null; repetition: number;
  question: string; retrieved: object[]; sent_chunk_ids: number[]; dropped_chunk_ids: number[]; prompt: string | null;
  redactions: Record<string, number>; raw_responses: object[]; validation: object[]; output: object | null;
  refused: 0 | 1; refusal_reason: string | null; error: string | null; provider: string; gen_model: string | null;
  embed_model: string; tokens_in: number | null; tokens_out: number | null; latency_ms: Record<string, number>;
}

/** FR-26: inserts one row and returns its ID (the qa_id). The table's CHECKs reject an inconsistent row. */
export function insertQaLog(db: Database, r: QaLogRow): number {
  const { lastInsertRowid } = db.prepare(`INSERT INTO qa_log (repo_id, created_at, mode, condition, eval_run, repetition, question,
      retrieved, sent_chunk_ids, dropped_chunk_ids, prompt, redactions, raw_responses, validation, output, refused, refusal_reason,
      error, provider, gen_model, embed_model, tokens_in, tokens_out, latency_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(r.repo_id, r.created_at, r.mode, r.condition ?? 'cha', r.eval_run, r.repetition, r.question, JSON.stringify(r.retrieved),
      JSON.stringify(r.sent_chunk_ids), JSON.stringify(r.dropped_chunk_ids), r.prompt, JSON.stringify(r.redactions),
      JSON.stringify(r.raw_responses), JSON.stringify(r.validation), r.output === null ? null : JSON.stringify(r.output),
      r.refused, r.refusal_reason, r.error, r.provider, r.gen_model, r.embed_model, r.tokens_in, r.tokens_out,
      JSON.stringify(r.latency_ms));
  return Number(lastInsertRowid);
}

/**
 * FR-42 (04 section 3.13.4 step 2): the stored answer an Ask view ref points at, the only source of truth for what a
 * citation opens. Only an answer the view can have shown: mode cha, no evaluation run (05 section 3.7), with an output (an
 * error row has none). JSON columns stay text.
 */
export function shownAnswer(db: Database, id: number): { repo_id: number; output: string; validation: string; freshness: string | null } | undefined {
  return db.prepare(`SELECT repo_id, output, validation, freshness FROM qa_log
                     WHERE id = ? AND mode = 'cha' AND eval_run IS NULL AND output IS NOT NULL`).get(id) as
    { repo_id: number; output: string; validation: string; freshness: string | null } | undefined;
}

/**
 * One qa_log row of an evaluation run as the runner reads it (CHA-28); JSON columns stay text. `output` and
 * `raw_responses` feed only the FR-37 grading sheet, never the metrics.
 */
export interface EvalRow {
  id: number; repo_id: number; question: string; refused: 0 | 1; refusal_reason: string | null; error: string | null;
  validation: string; retrieved: string; tokens_in: number | null; tokens_out: number | null; latency_ms: string;
  provider: string | null; gen_model: string | null; embed_model: string | null; condition: string; repetition: number;
  output: string | null; raw_responses: string;
}

/** NFR-10: every row of one eval run, oldest first. The runner computes every metric from these alone. */
export function evalRunRows(db: Database, evalRun: string): EvalRow[] {
  return db.prepare(`SELECT id, repo_id, question, refused, refusal_reason, error, validation, retrieved, tokens_in, tokens_out,
                            latency_ms, provider, gen_model, embed_model, condition, repetition, output, raw_responses
                     FROM qa_log WHERE eval_run = ? ORDER BY id`).all(evalRun) as unknown as EvalRow[];
}

const PACK_FILE = /^[A-Za-z0-9._-]+-v[0-9]+\.md$/;

/**
 * SEC-09 (04 section 4.5): the existing paths a purge deletes, in deletion order: the pack folder first and the database
 * file last, so a failure part-way leaves the file and a second purge can check it again and finish (TC-85). Sibling
 * paths come from the database path, never from input. Refuses not_cha_database, deleting nothing, unless the file is a
 * regular file that opens read-only with user_version 1 and a repos table, the pack folder (if any) is a real folder (not
 * a link) holding only regular files named <name>-v<n>.md, and each journal path is a regular file. A hot journal is
 * rolled back first; any other SQLite error (a writer holding the file past the busy timeout) is rethrown as it is.
 * The check holds <db>.lock (lockDatabase), so a running index in any process is index_running before anything is read; a WAL
 * file's writer never blocks a reader, so the lock is what holds an index off.
 * ponytail: another process's open read (an Ask) takes no lock; on Windows the delete then fails with purge_incomplete.
 */
export function purgePlan(dbFile: string): string[] {
  return locked(dbFile, () => purgePaths(dbFile));
}

/**
 * A lock that holds no process id, or a reclaim guard, younger than this may belong to a claim still being made; an older one
 * was most likely left by an interrupted process. Neither is ever removed automatically: an older one's refusal names it.
 */
const LOCK_GRACE_MS = 10_000;

/**
 * <db>.lock (04 section 4.5): indexSnapshot and purge hold it for their whole run, so neither starts while the other runs in
 * any process (a CLI, another window, this one). It holds the holder's process id and the claim's creation time, published
 * whole (publish), so it never exists empty while a claim is made. Only a lock whose process has ended is stale, and it is
 * reclaimed only under <db>.lock.reclaim, held for the reclaim alone: the lock is read again under it and removed only if
 * still stale, so two processes that saw one stale lock never both go ahead. A lock found gone, before the guard or under it,
 * is never removed: this claim is published once more, since any process may publish one there without the guard. A live
 * holder, a lock without an id, a guard there (or one gone since, which may be a fresh one by now), a claim published first, or
 * a name still delete pending (EPERM, see publish) is conflict/index_running. A lock without an id and a guard are never
 * removed automatically, whatever their age (two processes judging one abandoned could both remove it and go ahead): once
 * older than LOCK_GRACE_MS, the refusal names the file for the user to delete. Returns the release, which removes the lock
 * only while it holds this claim.
 * ponytail: a process id the OS has reused keeps a stale lock live, and a process stopped mid-reclaim leaves a guard (or, without
 * hard links, mid-claim an empty lock) that refuses until the user deletes it; an OS file lock is the upgrade path. Liveness
 * is process.kill(pid, 0), so every process using one database must share a host and a pid namespace and name it by one path
 * (SQLite's WAL needs the same host for its -shm anyway).
 */
export function lockDatabase(dbFile: string): () => void {
  const lock = `${dbFile}.lock`;
  const claim = `${process.pid} ${Date.now()}`;
  const busy = (holder?: number | null | 'gone' | 'left', file = lock) => new ChaError('conflict', 'index_running',
    holder === 'left'
      ? `A lock left by an interrupted CHA process blocks ${dbFile}: if no CHA process is running, delete ${file} and try again.`
      : typeof holder === 'number'
        ? `CHA process ${holder} is indexing or purging ${dbFile}: wait for it to end, then try again.`
        : `Another CHA process is indexing or purging ${dbFile}: wait for it to end, then try again.`);
  const release = () => removeIfHeld(lock, claim);
  if (publish(lock, claim)) return release;
  const seen = lockHolder(lock);
  if (seen === 'gone' && publish(lock, claim)) return release; // released meanwhile
  if (seen !== undefined) throw busy(seen);
  const guard = `${lock}.reclaim`;
  if (!publish(guard, claim)) {
    let held: Stats | undefined;
    try {
      held = statSync(guard, { throwIfNoEntry: false });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EPERM') throw e; // EPERM: delete pending (publish), so held
    }
    // Never removed, even when old: an old one was most likely left by a process stopped mid-reclaim, so it is named.
    throw busy(held && Date.now() - held.mtimeMs >= LOCK_GRACE_MS ? 'left' : undefined, guard);
  }
  try {
    // Read again under the guard: another reclaim may have replaced it with a live claim, or reclaimed and released it.
    const now = lockHolder(lock);
    if (now !== undefined && now !== 'gone') throw busy(now);
    if (now === undefined) {
      try {
        unlinkSync(lock); // still stale: only a guard holder removes a stale lock, and nothing can publish over one
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; // any other failure is reported, never taken as gone
      }
    }
    // Gone, never unlinked: a claim published there meanwhile without the guard stays, and this publish fails.
    if (!publish(lock, claim)) throw busy();
    return release;
  } finally {
    removeIfHeld(guard, claim);
  }
}

/**
 * Creates `file` holding `content` unless a file is there (false). The content goes to a temporary file first, which is
 * hard-linked into place, so `file` never exists without it.
 * ponytail: where the file system has no hard links, `file` is created (wx) and then written, so a reader in between sees
 * it empty (held), and a writer stopped in between leaves it empty until the user deletes it (lockDatabase); without POSIX
 * delete (FAT, many SMB servers) a just-released file another process still has open is delete pending, so creating or reading
 * it fails with EPERM, taken as held (false here), which also refuses a file another user's permissions keep from this one.
 */
function publish(file: string, content: string): boolean {
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    writeFileSync(tmp, content);
  } catch (e) {
    try {
      unlinkSync(tmp); // a partial file a failed write (ENOSPC) left; the write's own error is the one reported
    } catch {
      // never created
    }
    throw e;
  }
  try {
    linkSync(tmp, file);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? '';
    if (code === 'EEXIST') return false;
    // EISDIR: libuv's code for Windows' ERROR_INVALID_FUNCTION, which a file system without hard links (FAT) can return
    if (!['EPERM', 'ENOTSUP', 'EXDEV', 'ENOSYS', 'EISDIR'].includes(code)) throw e;
  } finally {
    try {
      unlinkSync(tmp);
    } catch {
      // left behind: never read
    }
  }
  try {
    writeFileSync(file, content, { flag: 'wx' });
    return true;
  } catch (e) {
    if (['EEXIST', 'EPERM'].includes((e as NodeJS.ErrnoException).code ?? '')) return false; // EPERM: delete pending
    throw e;
  }
}

/** Removes `file` if it still holds `claim`, so a release never deletes another process's claim. */
function removeIfHeld(file: string, claim: string): void {
  try {
    if (readFileSync(file, 'utf8') === claim) unlinkSync(file);
  } catch {
    // gone already; a lock left behind goes stale when this process ends, a guard refuses until the user deletes it
  }
}

/**
 * Who holds `lock`: a live process id; null for a lock without an id younger than LOCK_GRACE_MS (a claim being written in
 * place) or one still delete pending (EPERM, see publish); 'left' for an older one without an id (never stale: lockDatabase);
 * 'gone' when there is none; undefined when it is stale (its process has ended).
 */
function lockHolder(lock: string): number | null | undefined | 'gone' | 'left' {
  let text: string;
  let age: number;
  try {
    text = readFileSync(lock, 'utf8');
    age = Date.now() - statSync(lock).mtimeMs;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return 'gone'; // released meanwhile
    if (code === 'EPERM') return null;
    throw e;
  }
  // Only `<pid> <time>` is a claim: the id is written first, so a space after it marks it complete; a bare id may be part of
  // one (the wx fallback writes after it creates), so it is never judged dead.
  const pid = Number(/^(\d+) \d+$/.exec(text)?.[1]);
  if (!Number.isInteger(pid) || pid <= 0) return age < LOCK_GRACE_MS ? null : 'left';
  try {
    process.kill(pid, 0); // signal 0 sends nothing: it only checks that the process exists
    return pid;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM' ? pid : undefined; // EPERM: alive, but another user's
  }
}

/** Runs fn holding <db>.lock. A missing folder holds no database (purgePaths is not_indexed), so there is nothing to lock. */
function locked<T>(dbFile: string, fn: () => T): T {
  if (!existsSync(dirname(dbFile))) return fn();
  const release = lockDatabase(dbFile);
  try {
    return fn();
  } finally {
    release();
  }
}

function purgePaths(dbFile: string): string[] {
  const stat = (p: string) => lstatSync(p, { throwIfNoEntry: false });
  const refuse = (why: string) => new ChaError('invalid', 'not_cha_database', `${dbFile}: ${why}; nothing was deleted.`);
  const st = stat(dbFile);
  if (!st) throw new ChaError('not_found', 'not_indexed', `No database file ${dbFile}; nothing was deleted.`);
  if (!st.isFile()) throw refuse('not a regular file');
  // Checked before SQLite opens the file: a journal path that is not a regular file makes the open itself fail, with
  // a platform-dependent code (SQLITE_CANTOPEN on Linux, a rollback error on Windows).
  const journals = ['-journal', '-wal', '-shm'].map((suffix) => dbFile + suffix);
  for (const p of journals) {
    const js = stat(p);
    if (js && !js.isFile()) throw refuse(`${p} is not a regular file`);
  }
  const walBefore = stat(`${dbFile}-wal`) !== undefined;
  const isCha = (readOnly: boolean) => {
    const db = new Db(dbFile, { readOnly, timeout: 5_000 });
    try {
      return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version === SCHEMA_VERSION
        && db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'repos'").get() !== undefined;
    } finally {
      db.close();
    }
  };
  let cha: boolean;
  try {
    cha = isCha(true);
  } catch (e) {
    const code = (e as { errcode?: number }).errcode;
    if (code === 26) { // SQLITE_NOTADB: not an SQLite file
      cha = false;
    } else if (code === 776) {
      // SQLITE_READONLY_ROLLBACK: a hot journal, left by a killed index, that a read-only reader cannot roll back. A
      // read-write open rolls it back, as every other cha command does; no committed data is lost.
      cha = isCha(false);
    } else {
      throw e; // busy past the timeout, unreadable: no verdict on the file, so nothing is deleted
    }
  }
  if (!cha) throw refuse('not a CHA database (SQLite with user_version 1 and a repos table)');
  // A read-only connection to a WAL file creates its -wal and -shm and, closing last, leaves them (SQLite). The file is CHA's
  // now, so a read-write open, as every cha command makes, removes them again unless another connection holds the file.
  if (!walBefore && stat(`${dbFile}-wal`)) isCha(false);
  const plan: string[] = [];
  const packs = packsDir(dbFile);
  const ps = stat(packs);
  if (ps) {
    if (!ps.isDirectory()) throw refuse(`${packs} is not a folder`);
    const odd = readdirSync(packs, { withFileTypes: true }).find((e) => !e.isFile() || !PACK_FILE.test(e.name));
    if (odd) throw refuse(`${packs} holds ${odd.name}, which is not a CHA pack file`);
    plan.push(packs);
  }
  for (const p of journals) if (stat(p)) plan.push(p); // regular files, checked above; a rolled-back journal is gone
  return [...plan, dbFile];
}

/** SEC-09: shown after every purge (03 UC-10), by both front ends. */
export const PROVIDER_COPIES_NOTICE = 'Copies of redacted code excerpts and questions already sent to the Gemini API are outside '
  + "CHA's control and were not deleted. Provider data terms: https://aistudio.google.com/docs/terms";

/**
 * Deletes purgePlan(dbFile) in its order and returns it, holding <db>.lock from the check to the last delete, so no index
 * starts in between. A failed delete is purge_incomplete, listing what remains.
 */
export function purge(dbFile: string): string[] {
  return locked(dbFile, () => {
    const paths = purgePaths(dbFile);
    for (const [i, p] of paths.entries()) {
      try {
        // P12: Node retries a transient Windows handle (EBUSY, EPERM, ENOTEMPTY) for recursive deletes only, here the pack folder
        // (a just-closed pack tab, a watcher). ponytail: a persistent handle blocks this synchronous call up to 0.75 s (50 ms linear
        // backoff, 5 retries) before purge_incomplete; the async fs.rm if that stalls the extension host.
        rmSync(p, p.endsWith('.packs') ? { recursive: true, force: true, maxRetries: 5, retryDelay: 50 } : { force: true });
      } catch (e) {
        throw new ChaError('conflict', 'purge_incomplete', `Could not delete ${p} (${e instanceof Error ? e.message : String(e)}). `
          + `Still present: ${paths.slice(i).join(', ')}. Run cha purge again.`);
      }
    }
    return paths;
  });
}

/** `tokens` is the identifier sub-token column of chunks_fts (04 section 3.4.4); it is not stored in `chunks`. */
export interface ChunkRow {
  file_id: number; path: string; kind: 'symbol' | 'window'; symbol: string | null; language: string | null;
  start_line: number; end_line: number; text: string; redactions: number; tokens: string;
}

/**
 * 04 section 4.3: in one transaction, insert each chunk idempotently on its natural key and write its FTS
 * row only when the insert changed a row, with rowid = chunks.id. Returns the number of new chunks.
 */
export function insertChunks(db: Database, snapshotId: number, rows: ChunkRow[]): number {
  const insert = db.prepare(`INSERT INTO chunks (repo_id, file_id, path, kind, symbol, language, start_line, end_line, text, redactions)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                             ON CONFLICT (repo_id, path, kind, start_line, end_line) DO NOTHING`);
  const fts = db.prepare('INSERT INTO chunks_fts (rowid, text, tokens) VALUES (?, ?, ?)');
  return tx(db, () => {
    let inserted = 0;
    for (const r of rows) {
      const { changes, lastInsertRowid } = insert.run(snapshotId, r.file_id, r.path, r.kind, r.symbol, r.language,
        r.start_line, r.end_line, r.text, r.redactions);
      if (Number(changes) === 1) {
        fts.run(lastInsertRowid, r.text, r.tokens);
        inserted++;
      }
    }
    return inserted;
  });
}

/** 04 section 4.3 rule 4: run at the end of the chunk stage; a mismatch fails the index run. */
export function assertFtsInSync(db: Database, snapshotId: number): void {
  const { chunks, fts } = db.prepare(`SELECT (SELECT count(*) FROM chunks WHERE repo_id = ?) AS chunks,
      (SELECT count(*) FROM chunks_fts f JOIN chunks c ON c.id = f.rowid WHERE c.repo_id = ?) AS fts`)
    .get(snapshotId, snapshotId) as { chunks: number; fts: number };
  if (chunks !== fts) throw new Error(`chunks_fts out of sync for snapshot ${snapshotId}: ${chunks} chunks, ${fts} FTS rows`);
}

/**
 * 04 section 3.7 step 1. `match` must already be the sanitised OR query of 3.4.4 (only quoted [a-z0-9] tokens);
 * it is bound as a parameter. `module` restricts to the chunks of one files.module (a pack's summary, Week 5 P5; a module is
 * moduleOf's name, never a path prefix). The files join is 1:1, so without a module the rows and their order are unchanged.
 * Lower bm25 is better.
 */
export function ftsSearch(db: Database, snapshotId: number, match: string, limit = 20, module?: string): number[] {
  return (db.prepare(`SELECT c.id FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid JOIN files f ON f.id = c.file_id
                      WHERE chunks_fts MATCH ? AND c.repo_id = ? AND (? IS NULL OR f.module = ?)
                      ORDER BY bm25(chunks_fts), c.path, c.start_line LIMIT ?`)
    .all(match, snapshotId, module ?? null, module ?? null, limit) as { id: number }[]).map((r) => r.id);
}

/** The IDs of one module's chunks in a snapshot (search's vector list for a pack summary, Week 5 P5). */
export function moduleChunkIds(db: Database, snapshotId: number, module: string): Set<number> {
  return new Set((db.prepare('SELECT c.id FROM chunks c JOIN files f ON f.id = c.file_id WHERE c.repo_id = ? AND f.module = ?')
    .all(snapshotId, module) as { id: number }[]).map((r) => r.id));
}

export interface StoredChunk {
  id: number; file_id: number; path: string; kind: 'symbol' | 'window'; symbol: string | null; language: string | null;
  start_line: number; end_line: number; text: string; redactions: number;
}

/** Chunks by ID, ordered by their natural key (never by row ID, NFR-04). */
export function getChunks(db: Database, ids: number[]): StoredChunk[] {
  return db.prepare(`SELECT id, file_id, path, kind, symbol, language, start_line, end_line, text, redactions FROM chunks
                     WHERE id IN (SELECT value FROM json_each(?)) ORDER BY path, start_line, end_line, kind`)
    .all(JSON.stringify(ids)) as unknown as StoredChunk[];
}

/** The next chunks still lacking a vector, in a fixed order, for one embedding batch (04 section 3.4.5). */
export function pendingChunks(db: Database, snapshotId: number, limit: number): Pick<StoredChunk, 'id' | 'path' | 'symbol' | 'text'>[] {
  return db.prepare(`SELECT id, path, symbol, text FROM chunks WHERE repo_id = ? AND embedding IS NULL
                     ORDER BY path, start_line, end_line, kind LIMIT ?`)
    .all(snapshotId, limit) as unknown as Pick<StoredChunk, 'id' | 'path' | 'symbol' | 'text'>[];
}

/**
 * 04 section 4.4: stores one batch of (already L2-normalised) vectors as Float32 BLOBs in one transaction,
 * with the snapshot's own model, dimension and prefix version, so a vector can never carry other metadata.
 */
export function setEmbeddings(db: Database, snapshot: RepoRow, rows: { id: number; vector: Float32Array }[], now = Date.now()): void {
  const update = db.prepare(`UPDATE chunks SET embedding = ?, embed_model = ?, embed_dim = ?, embed_prefix_version = ?, embedded_at = ?
                             WHERE id = ? AND repo_id = ? AND embedding IS NULL`);
  tx(db, () => {
    for (const { id, vector } of rows) {
      if (vector.length !== snapshot.embed_dim) throw new Error(`Vector for chunk ${id} has ${vector.length} values, expected ${snapshot.embed_dim}`);
      const { changes } = update.run(vector, snapshot.embed_model, snapshot.embed_dim, snapshot.embed_prefix_version, now, id, snapshot.id);
      if (Number(changes) !== 1) throw new Error(`Chunk ${id} is not a pending chunk of snapshot ${snapshot.id}`);
    }
  });
}

/** The snapshot's chunks and how many hold a vector (NFR-10 counts, NFR-18 ceiling, the embed stage's progress). */
export function chunkCounts(db: Database, snapshotId: number): { chunks: number; embedded: number } {
  return db.prepare('SELECT count(*) AS chunks, count(embedding) AS embedded FROM chunks WHERE repo_id = ?').get(snapshotId) as
    { chunks: number; embedded: number };
}

/**
 * 04 sections 3.7 and 4.4: the snapshot's vectors as one contiguous row-major matrix plus chunk IDs, in the
 * fixed order path, start_line, end_line, kind. Reads pages of 5,000 rows and yields between them (NFR-17); each page seeks
 * past the last row's key (unique per snapshot) in chunks_order, so the read is O(n), where OFFSET re-walked every row before
 * it (CHA-87: 345-696 ms steps at 50,000 vectors). Fails with reindex_needed if any embedded chunk of the snapshot has other
 * embedding settings (FR-07).
 */
export async function loadVectors(db: Database, snapshotId: number, e: EmbeddingKey): Promise<{ ids: Int32Array; matrix: Float32Array }> {
  const { embedded, matching } = db.prepare(`SELECT count(embedding) AS embedded,
      count(CASE WHEN embed_model = ? AND embed_dim = ? AND embed_prefix_version = ? THEN 1 END) AS matching
      FROM chunks WHERE repo_id = ?`).get(e.model, e.dim, e.prefixVersion, snapshotId) as { embedded: number; matching: number };
  if (embedded !== matching) {
    throw new ChaError('conflict', 'reindex_needed', 'The embedding model, dimension or prefix version changed: re-index this repository.');
  }
  const page = db.prepare(`SELECT id, embedding, path, start_line, end_line, kind FROM chunks
                           WHERE repo_id = ? AND embed_model = ? AND embed_dim = ? AND embed_prefix_version = ?
                             AND (path, start_line, end_line, kind) > (?, ?, ?, ?)
                           ORDER BY path, start_line, end_line, kind LIMIT ?`);
  const ids = new Int32Array(matching);
  const matrix = new Float32Array(matching * e.dim);
  const PAGE = 5_000;
  let after: (string | number)[] = ['', 0, 0, '']; // below every row's key: start_line >= 1
  for (let offset = 0; offset < matching;) {
    const rows = page.all(snapshotId, e.model, e.dim, e.prefixVersion, ...after, Math.min(PAGE, matching - offset)) as
      { id: number; embedding: Uint8Array; path: string; start_line: number; end_line: number; kind: string }[];
    if (rows.length === 0) break; // the rows changed since the count: what was read stays, as with any concurrent write
    rows.forEach((r, i) => {
      ids[offset + i] = r.id;
      matrix.set(new Float32Array(r.embedding.slice().buffer), (offset + i) * e.dim); // copy: no alignment assumption
    });
    const last = rows.at(-1)!;
    after = [last.path, last.start_line, last.end_line, last.kind];
    offset += rows.length;
    await yieldToLoop();
  }
  return { ids, matrix };
}

export interface AuthorRow { display_name: string; email_hash: string; is_bot: 0 | 1; first_commit_at: number; last_commit_at: number }
/** One author's history on one file at the SHA, keyed by path and e-mail hash (FR-10). */
export interface AuthorshipRow {
  path: string; email_hash: string; created_file: 0 | 1; changes: number; others_changes: number;
  lines_added: number; lines_deleted: number; last_change_at: number;
}

/**
 * Git mining output is derived data, unused until the snapshot is ready: deleted and rewritten for the snapshot (04
 * section 3.4.6), the authorship rows in transactions of 500 with a yield between them (NFR-17, R-26 ladder: one
 * transaction of 5,000 rows held the extension host for about 0.2 s in TC-125, CHA-83). A failure part-way fails the
 * snapshot, and the re-run deletes and rewrites again (FR-08). Pass authors in history order, oldest first, so lower author
 * IDs mean "first seen" (3.6.2). Each authorship row must name a `files` path and an author in `authors`. `files.revisions`
 * becomes the file's non-bot commits: each commit has one author, so that is the sum of non-bot authors' changes.
 * Cancel (`signal`) is checked after each yield, before the next transaction (CHA-83).
 */
export async function replaceAuthorship(db: Database, snapshotId: number, authors: AuthorRow[], rows: AuthorshipRow[],
  signal?: AbortSignal): Promise<void> {
  tx(db, () => {
    db.prepare('DELETE FROM file_authorship WHERE repo_id = ?').run(snapshotId);
    db.prepare('DELETE FROM authors WHERE repo_id = ?').run(snapshotId);
    const author = db.prepare(`INSERT INTO authors (repo_id, display_name, email_hash, is_bot, first_commit_at, last_commit_at)
                               VALUES (?, ?, ?, ?, ?, ?)`);
    for (const a of authors) author.run(snapshotId, a.display_name, a.email_hash, a.is_bot, a.first_commit_at, a.last_commit_at);
  });
  const share = db.prepare(`INSERT INTO file_authorship (repo_id, file_id, author_id, created_file, changes, others_changes,
                                                         lines_added, lines_deleted, last_change_at)
                            SELECT f.repo_id, f.id, a.id, ?, ?, ?, ?, ?, ? FROM files f JOIN authors a ON a.repo_id = f.repo_id
                            WHERE f.repo_id = ? AND f.path = ? AND a.email_hash = ?`);
  for (let i = 0; i < rows.length; i += 500) {
    await yieldToLoop();
    if (signal?.aborted) throw new ChaError('cancelled', 'cancelled', 'Indexing was cancelled; a re-run resumes.');
    tx(db, () => {
      for (const r of rows.slice(i, i + 500)) {
        const { changes } = share.run(r.created_file, r.changes, r.others_changes, r.lines_added, r.lines_deleted, r.last_change_at,
          snapshotId, r.path, r.email_hash);
        if (Number(changes) !== 1) throw new Error(`Authorship row for ${r.path} names an unknown file or author`);
      }
    });
  }
  db.prepare(`UPDATE files SET revisions = (SELECT coalesce(sum(fa.changes), 0) FROM file_authorship fa
                JOIN authors a ON a.id = fa.author_id WHERE fa.file_id = files.id AND a.is_bot = 0)
              WHERE repo_id = ?`).run(snapshotId);
}

/** One author's authorship inputs and DOA results on one file (04 section 4.2). */
export interface Share {
  file_id: number; author_id: number; is_bot: 0 | 1; created_file: 0 | 1; changes: number; others_changes: number;
  doa: number | null; is_doa_author: 0 | 1;
}
/** The snapshot's file_authorship rows with each author's bot flag, by file path, then author ID (first seen). */
export function shares(db: Database, snapshotId: number): Share[] {
  return db.prepare(`SELECT fa.file_id, fa.author_id, a.is_bot, fa.created_file, fa.changes, fa.others_changes, fa.doa, fa.is_doa_author
                     FROM file_authorship fa JOIN authors a ON a.id = fa.author_id JOIN files f ON f.id = fa.file_id
                     WHERE fa.repo_id = ? ORDER BY f.path, fa.author_id`).all(snapshotId) as unknown as Share[];
}

/**
 * Analysis output is derived data (04 section 3.4.6): in one transaction, clears the snapshot's DOA columns, then sets
 * the given rows. Rows not given (bots, files outside DOA scope) keep doa NULL, doa_norm NULL and is_doa_author 0.
 * ponytail: one transaction for every row (about 60 ms in TC-125's 5,000-file analysis stage, CHA-83); batch by 500 with a
 * yield, as replaceAuthorship does, if NFR-17's stall test flags the analysis stage on a larger repository.
 */
export function setDoa(db: Database, snapshotId: number,
  rows: { file_id: number; author_id: number; doa: number; doa_norm: number; is_doa_author: 0 | 1 }[]): void {
  tx(db, () => {
    db.prepare('UPDATE file_authorship SET doa = NULL, doa_norm = NULL, is_doa_author = 0 WHERE repo_id = ?').run(snapshotId);
    const update = db.prepare('UPDATE file_authorship SET doa = ?, doa_norm = ?, is_doa_author = ? WHERE repo_id = ? AND file_id = ? AND author_id = ?');
    for (const r of rows) {
      const { changes } = update.run(r.doa, r.doa_norm, r.is_doa_author, snapshotId, r.file_id, r.author_id);
      if (Number(changes) !== 1) throw new Error(`No authorship row for file ${r.file_id} and author ${r.author_id}`);
    }
  });
}

export interface AuthorInfo { id: number; display_name: string; is_bot: 0 | 1; last_commit_at: number }
/** The snapshot's authors in ID order (first seen in history). No e-mail hash: nothing downstream needs it (SEC-13). */
export function listAuthors(db: Database, snapshotId: number): AuthorInfo[] {
  return db.prepare('SELECT id, display_name, is_bot, last_commit_at FROM authors WHERE repo_id = ? ORDER BY id')
    .all(snapshotId) as unknown as AuthorInfo[];
}

/**
 * W0 spike 1 (TQ-11, TC-137): node:sqlite with FTS5 and bm25, plus the full 04 schema on a real file.
 * Kept as a permanent smoke test. The file is deleted afterwards.
 */
export function sqliteProbe(file: string) {
  mkdirSync(dirname(file), { recursive: true });
  rmSync(file, { force: true });
  const db = new Db(file, { timeout: 5_000 });
  try {
    db.exec('PRAGMA foreign_keys = ON');
    probeFts5(db);
    db.exec(SCHEMA);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[])
      .map((r) => r.name);
    const { user_version: userVersion } = db.prepare('PRAGMA user_version').get() as { user_version: number };
    db.exec('CREATE VIRTUAL TABLE temp.p USING fts5(x)');
    db.exec("INSERT INTO temp.p(x) VALUES ('find owner by id'), ('get user name'), ('owner owner owner')");
    const ranked = (db.prepare('SELECT x FROM temp.p WHERE p MATCH ? ORDER BY bm25(p)').all('"owner"') as { x: string }[])
      .map((r) => r.x);
    const { v: sqliteVersion } = db.prepare('SELECT sqlite_version() AS v').get() as { v: string };
    return { sqliteVersion, userVersion, tables, ranked };
  } finally {
    db.close();
    rmSync(file, { force: true });
  }
}

/**
 * SEC-16c (04 section 3.13.7): when the egress notice was accepted for this database file's repository, or null. Read as the
 * max over every row, so snapshots created after the acceptance are covered; Purge deletes the file and so asks again.
 */
export function noticeAcceptedAt(db: Database): number | null {
  return (db.prepare('SELECT max(cloud_notice_at) AS t FROM repos').get() as { t: number | null }).t;
}

/** Records an acceptance on every snapshot without one (the extension's notice; the CLI keeps no memory, SEC-16c). */
export function acceptNotice(db: Database, at = Date.now()): void {
  db.prepare('UPDATE repos SET cloud_notice_at = ? WHERE cloud_notice_at IS NULL').run(at);
}

// ---------------------------------------------------------------------------------------------------------------
// Handover packs and open questions (CHA-38 to CHA-40; 04 section 3.12). Week 5 design G4: no DDL change (the W0 tables), and
// both are scoped per database file, not per snapshot (P2): one file holds one repository (upsertSnapshot), so versions are
// numbered, one version is reviewed and questions are de-duplicated per module across every snapshot, enforced here in code. A
// row's repo_id names the snapshot that generated it (a pack) or first raised it (a question). Pack writes take no <db>.lock (P15).

/** The pack folder beside a database file (04 section 3.13.2): `<name>.packs`, the folder purgePlan lists. */
export function packsDir(dbFile: string): string {
  return dbFile.replace(/\.sqlite$/, '.packs');
}

export type PackStatus = 'draft' | 'reviewed' | 'superseded';
/** A packs row with its snapshot's SHA. */
export interface PackRow {
  id: number; repo_id: number; module: string; version: number; status: PackStatus; qa_id: number | null; markdown: string;
  reviewed_markdown: string | null; reviewer_role: string | null; reviewed_at: number | null; claims: string; freshness: string | null;
  stale: 0 | 1; created_at: number; sha: string;
}
const PACK_SELECT = 'SELECT p.*, r.sha FROM packs p JOIN repos r ON r.id = p.repo_id';

export function getPack(db: Database, id: number): PackRow {
  const row = db.prepare(`${PACK_SELECT} WHERE p.id = ?`).get(id) as PackRow | undefined;
  if (!row) throw new ChaError('not_found', 'unknown_pack', `No handover pack with ID ${id}.`);
  return row;
}

/** Every pack of the file (every snapshot), or those with one status, by ID. */
export function listPacks(db: Database, status?: PackStatus): PackRow[] {
  return db.prepare(`${PACK_SELECT} WHERE (? IS NULL OR p.status = ?) ORDER BY p.id`).all(status ?? null, status ?? null) as unknown as PackRow[];
}

/** P2: the module's next version over the whole file, so pack file names never collide across snapshots. */
export function nextPackVersion(db: Database, module: string): number {
  return (db.prepare('SELECT coalesce(max(version), 0) + 1 AS v FROM packs WHERE module = ?').get(module) as { v: number }).v;
}

/** One new draft (FR-27); `claims` is stored as JSON. Returns its ID. */
export function insertPack(db: Database, p: { repo_id: number; module: string; version: number; qa_id: number | null; markdown: string;
  claims: object[]; created_at: number }): number {
  return Number(db.prepare('INSERT INTO packs (repo_id, module, version, qa_id, markdown, claims, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(p.repo_id, p.module, p.version, p.qa_id, p.markdown, JSON.stringify(p.claims), p.created_at).lastInsertRowid);
}

/**
 * FR-30, in one transaction: every older draft or reviewed version of the pack's module, in any snapshot, becomes superseded
 * (first, so the per-snapshot index never sees two reviewed rows; newer drafts stay drafts), then the pack becomes reviewed. The
 * caller has checked, in its transaction, that the pack is a draft. Returns the superseded IDs in order.
 */
export function reviewPack(db: Database, p: Pick<PackRow, 'id' | 'module' | 'version'>, reviewed: string, role: string, at: number): number[] {
  return tx(db, () => {
    const superseded = (db.prepare(`UPDATE packs SET status = 'superseded' WHERE module = ? AND version < ? AND status IN ('draft', 'reviewed')
                                    RETURNING id`).all(p.module, p.version) as { id: number }[]).map((r) => r.id).sort((a, b) => a - b);
    db.prepare("UPDATE packs SET status = 'reviewed', reviewed_markdown = ?, reviewer_role = ?, reviewed_at = ? WHERE id = ?").run(reviewed, role, at, p.id);
    return superseded;
  });
}

export type QuestionStatus = 'open' | 'answered' | 'escalated' | 'dropped';
export type RiskKind = 'inactive_island' | 'no_clear_author' | 'island' | 'hotspot';
export interface NewQuestion {
  repo_id: number; module: string; source: 'refusal' | 'risk'; source_key: string; risk_kind: RiskKind | null; priority: number;
  question: string; file_paths: string[];
}
/** An open_questions row; file_paths stays JSON text. */
export interface QuestionRow extends Omit<NewQuestion, 'file_paths'> {
  id: number; file_paths: string; status: QuestionStatus; answer_text: string | null; answerer_role: string | null;
  status_changed_at: number | null; created_at: number;
}

/**
 * FR-28: inserts each question whose module has none with that source and key yet (P2, P3), never touching an existing row's
 * status, answer, role or time (no reset). Returns how many were created.
 * ponytail: the (module, source, source_key) lookup has no index of its own (the unique index leads with repo_id): a scan over a
 * few hundred rows; add an index (a schema change) if a store holds thousands.
 */
export function insertQuestions(db: Database, rows: NewQuestion[], now: number): number {
  const insert = db.prepare(`INSERT INTO open_questions (repo_id, module, source, source_key, risk_kind, priority, question, file_paths, created_at)
                             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
                             WHERE NOT EXISTS (SELECT 1 FROM open_questions WHERE module = ? AND source = ? AND source_key = ?)`);
  return tx(db, () => rows.reduce((n, q) => n + Number(insert.run(q.repo_id, q.module, q.source, q.source_key, q.risk_kind, q.priority,
    q.question, JSON.stringify(q.file_paths), now, q.module, q.source, q.source_key).changes), 0));
}

/**
 * The file's questions, or one module's: by module name, priority, then path for risk questions, then creation order (04 section
 * 3.12.3). The hotspot rank is per snapshot and not stored, so only the pack's table adds it (pack.ts byHotspot, CHA-37); file-wide lists keep this order.
 */
export function listQuestions(db: Database, module?: string): QuestionRow[] {
  return db.prepare(`SELECT * FROM open_questions WHERE (? IS NULL OR module = ?)
                     ORDER BY module, priority, CASE WHEN source = 'risk' THEN source_key END, id`)
    .all(module ?? null, module ?? null) as unknown as QuestionRow[];
}

export interface QuestionCounts { module: string; open: number; answered: number; escalated: number; dropped: number }
/** FR-29: counts by status per module that has questions, by module name. No completion or sign-off figure (TC-58). */
export function questionCounts(db: Database, module?: string): QuestionCounts[] {
  return db.prepare(`SELECT module, count(CASE WHEN status = 'open' THEN 1 END) AS open, count(CASE WHEN status = 'answered' THEN 1 END) AS answered,
                            count(CASE WHEN status = 'escalated' THEN 1 END) AS escalated, count(CASE WHEN status = 'dropped' THEN 1 END) AS dropped
                     FROM open_questions WHERE (? IS NULL OR module = ?) GROUP BY module ORDER BY module`)
    .all(module ?? null, module ?? null) as unknown as QuestionCounts[];
}

export function getQuestion(db: Database, id: number): QuestionRow | undefined {
  return db.prepare('SELECT * FROM open_questions WHERE id = ?').get(id) as QuestionRow | undefined;
}

/** FR-29: one guarded update (04 section 3.12.4); its change count, 0 when the row is no longer in status `from`. */
export function updateQuestionStatus(db: Database, id: number, from: QuestionStatus, to: QuestionStatus, text: string, role: string, at: number): number {
  return Number(db.prepare('UPDATE open_questions SET status = ?, answer_text = ?, answerer_role = ?, status_changed_at = ? WHERE id = ? AND status = ?')
    .run(to, text, role, at, id, from).changes);
}

/** SEC-06: a module name the file knows: a kept file of any snapshot is in it, or a question is. */
export function moduleKnown(db: Database, module: string): boolean {
  return db.prepare('SELECT 1 FROM files WHERE module = ? AND skip_reason IS NULL UNION ALL SELECT 1 FROM open_questions WHERE module = ? LIMIT 1')
    .get(module, module) !== undefined;
}

/** P4: refused cha answers outside evaluation runs, in every snapshot, oldest first, with their snapshot's SHA (JSON stays text). */
export function chaRefusals(db: Database): { id: number; sha: string; question: string; output: string }[] {
  return db.prepare(`SELECT q.id, r.sha, q.question, q.output FROM qa_log q JOIN repos r ON r.id = q.repo_id
                     WHERE q.mode = 'cha' AND q.eval_run IS NULL AND q.refused = 1 AND q.output IS NOT NULL ORDER BY q.id`)
    .all() as { id: number; sha: string; question: string; output: string }[];
}

/** One qa_log row's validation entries (answer.ts: `{claim, ok, citations}` each). */
export function qaValidation(db: Database, id: number): { ok?: unknown }[] {
  return JSON.parse((db.prepare('SELECT validation FROM qa_log WHERE id = ?').get(id) as { validation: string }).validation) as { ok?: unknown }[];
}

// ---------------------------------------------------------------------------------------------------------------
// FR-31 freshness recheck (CHA-41; 04 section 3.11.4): the rows validator.recheck reads and the two columns it writes.

/** What a recheck reads per snapshot. `claims` is qa_log.validation or packs.claims, as JSON text; module/version/status are a pack's. */
export interface FreshnessRow {
  kind: 'answer' | 'pack'; id: number; created_at: number; claims: string; freshness: string | null; stale: 0 | 1;
  module: string | null; version: number | null; status: string | null;
}

/**
 * The snapshot's answered cha rows (refused = 0, output not NULL: refusals cite nothing, error rows store no output) and its
 * packs that are not superseded, each by id. mode and condition cha only: a pack's summary row (mode pack) is rechecked through
 * packs.claims, never twice, and an ablation's output need not match its validation. Evaluation rows of the cha run are
 * included (05 section 4.5 (a)).
 */
export function freshnessRows(db: Database, snapshotId: number): FreshnessRow[] {
  return [
    ...db.prepare(`SELECT 'answer' AS kind, id, created_at, validation AS claims, freshness, stale, NULL AS module, NULL AS version,
                          NULL AS status FROM qa_log
                   WHERE repo_id = ? AND mode = 'cha' AND condition = 'cha' AND refused = 0 AND output IS NOT NULL ORDER BY id`).all(snapshotId),
    ...db.prepare(`SELECT 'pack' AS kind, id, created_at, claims, freshness, stale, module, version, status FROM packs
                   WHERE repo_id = ? AND status <> 'superseded' ORDER BY id`).all(snapshotId),
  ] as unknown as FreshnessRow[];
}

/**
 * One transaction: freshness (JSON, or NULL for "as verified at the snapshot SHA") and stale per row. Only these two columns
 * change (FR-30: a reviewed pack keeps its text). Guarded by created_at, so a row purged and re-created under the same id while
 * the recheck ran git is never written, and by the stored checked_at (review, PR #92): a row checked later than `started`, this
 * recheck's start, was written by a recheck that started after it and is kept. The check is in the UPDATE, so it holds across
 * processes; a checked_at that is not an integer in valid JSON, or is later than now, is not trusted and holds nothing off.
 * ponytail: one transaction for all of a recheck's rows on a read-path connection (synchronous FULL; NFR-17's 200 ms is not
 * gated for rechecks); batches of 500 with a yield, as replaceAuthorship does, if a large store stalls the extension host.
 */
export function setFreshness(db: Database, rows: { kind: 'answer' | 'pack'; id: number; created_at: number; freshness: string | null; stale: 0 | 1 }[],
  started: number): void {
  // Nested CASEs: json_type throws on malformed JSON, and only CASE is sure to skip it.
  const at = "CASE WHEN json_valid(freshness) THEN CASE WHEN json_type(freshness, '$.checked_at') = 'integer' THEN json_extract(freshness, '$.checked_at') END END";
  const guard = `id = ? AND created_at = ? AND coalesce((${at}) NOT BETWEEN ? AND ?, 1)`;
  const update = {
    answer: db.prepare(`UPDATE qa_log SET freshness = ?, stale = ? WHERE ${guard}`),
    pack: db.prepare(`UPDATE packs SET freshness = ?, stale = ? WHERE ${guard}`),
  };
  const now = Date.now();
  tx(db, () => { for (const r of rows) update[r.kind].run(r.freshness, r.stale, r.id, r.created_at, started + 1, now); });
}
