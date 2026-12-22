import * as sqlite from 'node:sqlite';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

// Node 26 renamed DatabaseSync to Database (DEP0210); Node 22-24 export only DatabaseSync (04 section 4.5).
export const Db = (sqlite as { Database?: typeof sqlite.DatabaseSync }).Database ?? sqlite.DatabaseSync;
export type Database = InstanceType<typeof Db>;

export const SCHEMA_VERSION = 1;

// 04 section 4.2, verbatim. store.open() (W1) reads PRAGMA user_version first: 0 = new file, 1 = this schema.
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

/** Runs at every store.open() from W1: fails fast if this SQLite build lacks FTS5 (04 section 4.5). */
export function probeFts5(db: Database): void {
  db.exec('CREATE VIRTUAL TABLE temp.cha_probe USING fts5(x); DROP TABLE temp.cha_probe;');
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
