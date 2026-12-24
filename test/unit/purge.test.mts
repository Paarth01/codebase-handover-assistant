// CHA-30 purge (SEC-09, UC-10; 04 section 4.5; 06 TC-85 CLI part). Real files in a temporary folder; one rmSync failure is
// injected through a node:fs spy (TC-85: "failure injected while deleting the pack folder").
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { Db, insertQaLog, open, PROVIDER_COPIES_NOTICE, purge, purgePlan, upsertSnapshot } from '../../src/core/store.js';
import { HEADS } from '../fixtures/heads.mjs';

vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  return { ...real, rmSync: vi.fn(real.rmSync), unlinkSync: vi.fn(real.unlinkSync) };
});

let dir: string;
let db: string;
let packs: string;
const siblings = () => [`${db}-journal`, `${db}-wal`, `${db}-shm`];
const all = () => [packs, join(packs, 'owner-v1.md'), ...siblings(), db];

/** A CHA database with one snapshot and one answer, empty journal files (a non-empty stray journal could be hot) and a pack. */
function chaDatabase(): void {
  const d = open(db, { create: true });
  try {
    const s = upsertSnapshot(d, {
      repo_root: dir, sha: HEADS.content, commit_time_ms: 0, visibility: 'public', embed_model: 'm', embed_dim: 4,
      embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: '',
    });
    insertQaLog(d, {
      repo_id: s.id, created_at: 0, mode: 'cha', eval_run: null, repetition: 1, question: 'Where?', retrieved: [], sent_chunk_ids: [],
      dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation: [], output: {}, refused: 0, refusal_reason: null,
      error: null, provider: 'gemini', gen_model: 'g', embed_model: 'm', tokens_in: null, tokens_out: null, latency_ms: {},
    });
  } finally {
    d.close();
  }
  for (const f of siblings()) writeFileSync(f, '');
  mkdirSync(packs);
  writeFileSync(join(packs, 'owner-v1.md'), '# Owner\n');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-purge-'));
  db = join(dir, 'fx.sqlite');
  packs = join(dir, 'fx.packs');
  vi.mocked(fs.rmSync).mockClear();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('store.purgePlan and store.purge (04 section 4.5)', () => {
  it('lists the pack folder first, the journal files, then the database file last', () => {
    chaDatabase();
    expect(purgePlan(db)).toEqual([packs, ...siblings(), db]);
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(all().filter((p) => existsSync(p))).toEqual([]);
  });

  it('lists only the paths that exist', () => {
    open(db, { create: true }).close();
    expect(purgePlan(db)).toEqual([db]);
  });

  it('SEC-09: a hot journal left by a killed index is rolled back, then the database and its journal are purged', () => {
    open(db, { create: true }).close();
    // A writer killed inside a transaction that spilled its cache leaves a hot journal; a read-only open cannot read past it.
    // Only a file still in rollback-journal mode (indexed before WAL) can have one, so the child switches it back first.
    const child = `const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(${JSON.stringify(db)});
      d.exec('PRAGMA journal_mode = DELETE; PRAGMA cache_size = 5; BEGIN; CREATE TABLE spill (x BLOB)');
      const s = d.prepare('INSERT INTO spill VALUES (randomblob(4096))'); for (let i = 0; i < 500; i++) s.run();
      process.kill(process.pid, 'SIGKILL');`;
    spawnSync(process.execPath, ['-e', child]);
    expect(fs.statSync(`${db}-journal`).size).toBeGreaterThan(0);
    expect(purge(db)).toEqual([db]); // rolling back deletes the journal, as any read-write open does
    expect([existsSync(db), existsSync(`${db}-journal`)]).toEqual([false, false]);
  });

  it('a database another process holds locked is an error, never not_cha_database, and nothing is deleted', () => {
    open(db, { create: true }).close();
    const writer = new Db(db);
    try {
      writer.exec('PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE'); // a rollback-journal file: a WAL writer blocks no reader
      expect(() => purgePlan(db)).toThrow(expect.objectContaining({ errcode: 5 }) as Error); // SQLITE_BUSY after the busy timeout
    } finally {
      writer.close();
    }
    expect(existsSync(db)).toBe(true);
  });

  it('a missing database file is not_indexed (UC-10 1b)', () => {
    expect(() => purgePlan(db)).toThrow(expect.objectContaining({ kind: 'not_found', code: 'not_indexed' }) as Error);
  });

  it.each([
    ['a file that is not SQLite', () => { writeFileSync(db, 'this is not a database '.repeat(50)); }],
    ['SQLite with user_version 0', () => { new Db(db).close(); }],
    ['user_version 1 without a repos table', () => {
      const d = new Db(db);
      d.exec('PRAGMA user_version = 1; CREATE TABLE notes (x TEXT);');
      d.close();
    }],
    ['a pack folder holding notes.txt', () => { chaDatabase(); writeFileSync(join(packs, 'notes.txt'), 'mine'); }],
    ['a pack folder entry that is a folder', () => { chaDatabase(); mkdirSync(join(packs, 'deep-v1.md')); }],
    ['a pack path that is a file', () => { open(db, { create: true }).close(); writeFileSync(packs, 'x'); }],
    ['a pack folder that is a link (a junction on Windows)', () => {
      open(db, { create: true }).close();
      mkdirSync(join(dir, 'elsewhere'));
      symlinkSync(join(dir, 'elsewhere'), packs, process.platform === 'win32' ? 'junction' : 'dir');
    }],
    ['a journal path that is a folder', () => { open(db, { create: true }).close(); mkdirSync(`${db}-wal`); }],
    ['a database path that is a folder', () => { mkdirSync(db); }],
  ])('refuses %s as not_cha_database and deletes nothing', (_, make) => {
    make();
    const before = fs.readdirSync(dir, { recursive: true });
    expect(() => purge(db)).toThrow(expect.objectContaining({ kind: 'invalid', code: 'not_cha_database' }) as Error);
    expect(fs.readdirSync(dir, { recursive: true })).toEqual(before);
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
  });
});

describe('<db>.lock: Index and Purge exclude each other across processes (04 section 4.5)', () => {
  const lock = () => `${db}.lock`;

  it('a lock held by a live process refuses purgePlan and purge (index_running), deleting nothing', () => {
    chaDatabase();
    writeFileSync(lock(), String(process.ppid)); // the parent process: alive, and not this one
    for (const f of [purgePlan, purge]) expect(() => f(db)).toThrow(expect.objectContaining({ kind: 'conflict', code: 'index_running' }) as Error);
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect(fs.readFileSync(lock(), 'utf8')).toBe(String(process.ppid));
  });

  it.each([
    ['a process that has ended', () => String(spawnSync(process.execPath, ['-e', '']).pid)],
    ['no process id', () => ''],
  ])('a lock left by %s is stale: purge clears it, completes and leaves no lock', (_, pid) => {
    chaDatabase();
    writeFileSync(lock(), pid());
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect([...all(), lock()].filter((p) => existsSync(p))).toEqual([]);
  });

  it('two processes taking over one stale lock: the one whose write comes second is index_running, deleting nothing', () => {
    chaDatabase();
    writeFileSync(lock(), String(spawnSync(process.execPath, ['-e', '']).pid));
    // Between this process's removal of the stale lock and its retry, the other process removes it too and writes its own.
    vi.mocked(fs.unlinkSync).mockImplementationOnce((p) => { writeFileSync(p, String(process.ppid)); });
    expect(() => purge(db)).toThrow(expect.objectContaining({
      kind: 'conflict', code: 'index_running', message: `Another CHA process is indexing or purging ${db}: wait for it to end, then try again.`,
    }) as Error);
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect(fs.readFileSync(lock(), 'utf8')).toBe(String(process.ppid)); // the other process's lock stays
  });

  it('purge holds the lock (this process id) through deletion and removes it, also when a delete fails', () => {
    chaDatabase();
    let held: string | undefined;
    vi.mocked(fs.rmSync).mockImplementationOnce(() => {
      held = fs.readFileSync(lock(), 'utf8');
      throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' });
    });
    expect(() => purge(db)).toThrow(expect.objectContaining({ code: 'purge_incomplete' }) as Error);
    expect(held).toBe(String(process.pid));
    expect(existsSync(lock())).toBe(false);
  });
});

describe('cha purge (SEC-09; TC-85 CLI part; UC-10)', () => {
  const run = async (argv: string[]) => {
    let out = '';
    let err = '';
    const o = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
    const e = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
    try {
      return { code: await main(argv, {}), out, err };
    } finally {
      o.mockRestore();
      e.mockRestore();
    }
  };

  it('without --yes: exit 2 confirmation_required naming what would go, and nothing is deleted', async () => {
    chaDatabase();
    const r = await run(['purge', '--db', db, '--json']);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { kind: 'invalid', code: 'confirmation_required', message: expect.stringContaining(packs) as unknown } });
    expect(all().every((p) => existsSync(p))).toBe(true);
  });

  it('with --yes: the database, its journal files and the pack folder are gone; each removal and the provider-copies notice are printed', async () => {
    chaDatabase();
    const r = await run(['purge', '--db', db, '--yes']);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toBe(`${[packs, ...siblings(), db].map((p) => `removed ${p}`).join('\n')}\n${PROVIDER_COPIES_NOTICE}\n`);
    expect(PROVIDER_COPIES_NOTICE).toContain('outside CHA\'s control');
    expect(all().filter((p) => existsSync(p))).toEqual([]);
  });

  it('--json prints the removed paths and the notice', async () => {
    open(db, { create: true }).close();
    const r = await run(['purge', '--db', db, '--yes', '--json']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({ removed: [db], notice: PROVIDER_COPIES_NOTICE });
  });

  it('a failure while deleting the pack folder exits 1 listing what remains; a second purge completes', async () => {
    chaDatabase();
    vi.mocked(fs.rmSync).mockImplementationOnce(() => { throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' }); });
    const failed = await run(['purge', '--db', db, '--yes', '--json']);
    expect(failed.code).toBe(1);
    expect(JSON.parse(failed.out)).toMatchObject({ error: { kind: 'conflict', code: 'purge_incomplete' } });
    for (const p of [packs, ...siblings(), db]) expect(failed.err).toContain(p);
    expect(all().every((p) => existsSync(p))).toBe(true);
    const again = await run(['purge', '--db', db, '--yes']);
    expect(again.code, again.err).toBe(0);
    expect(all().filter((p) => existsSync(p))).toEqual([]);
  });

  it.each([
    ['a missing database file (UC-10 1b)', () => ['--db', join(dir, 'missing.sqlite'), '--yes'], 'not_indexed'],
    ['a --db that is not .sqlite', () => ['--db', join(dir, 'x.txt'), '--yes'], 'bad_argument'],
    ['no --db', () => ['--yes'], 'bad_argument'],
    ['--yes with a value', () => ['--db', db, '--yes=1'], 'bad_argument'],
  ])('%s exits 2', async (_, argv, code) => {
    const r = await run(['purge', ...argv(), '--json']);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code } });
  });

  it('04 section 4.5: --yes on a .sqlite file that is not a CHA database with a sibling .packs folder exits 2 and leaves both', async () => {
    new Db(db).close();
    mkdirSync(packs);
    writeFileSync(join(packs, 'owner-v1.md'), 'x');
    const r = await run(['purge', '--db', db, '--yes', '--json']);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out)).toMatchObject({ error: { code: 'not_cha_database' } });
    expect([existsSync(db), existsSync(join(packs, 'owner-v1.md'))]).toEqual([true, true]);
  });
});
