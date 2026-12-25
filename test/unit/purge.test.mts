// CHA-30 purge (SEC-09, UC-10; 04 section 4.5; 06 TC-85 CLI part). Real files in a temporary folder; one rmSync failure is
// injected through a node:fs spy (TC-85: "failure injected while deleting the pack folder"), and <db>.lock races, a file
// system without hard links and one without POSIX delete through the other node:fs spies.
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
  return {
    ...real, linkSync: vi.fn(real.linkSync), readFileSync: vi.fn(real.readFileSync), rmSync: vi.fn(real.rmSync), statSync: vi.fn(real.statSync),
    unlinkSync: vi.fn(real.unlinkSync), writeFileSync: vi.fn(real.writeFileSync),
  };
});
const realFs = await vi.importActual<typeof import('node:fs')>('node:fs');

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
  // back to the real functions, dropping any queued implementation
  for (const f of [fs.linkSync, fs.readFileSync, fs.statSync, fs.unlinkSync, fs.writeFileSync]) vi.mocked(f).mockReset();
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
  const guard = () => `${db}.lock.reclaim`;
  const mine = new RegExp(`^${process.pid} \\d+$`); // this process's claim: its id and the claim's creation time
  const other = `${process.ppid} 1`; // a claim of the parent process: alive, and not this one
  const endedPid = () => String(spawnSync(process.execPath, ['-e', '']).pid);
  const ended = () => `${endedPid()} 1`; // a complete claim of a process that has ended
  const age = (p: string) => { const t = (Date.now() - 11_000) / 1_000; fs.utimesSync(p, t, t); }; // past the 10 s grace period
  const running = (holder?: number) => expect.objectContaining({
    kind: 'conflict', code: 'index_running', message: holder === undefined
      ? `Another CHA process is indexing or purging ${db}: wait for it to end, then try again.`
      : `CHA process ${holder} is indexing or purging ${db}: wait for it to end, then try again.`,
  }) as Error;
  const left = (file: string) => expect.objectContaining({ // a file never removed automatically: the user deletes it
    kind: 'conflict', code: 'index_running',
    message: `A lock left by an interrupted CHA process blocks ${db}: if no CHA process is running, delete ${file} and try again.`,
  }) as Error;
  const unlinked = () => vi.mocked(fs.unlinkSync).mock.calls.map(([p]) => p).filter((p) => p === lock() || p === guard());

  it.each([
    ['a live process', `${process.ppid} 1`, process.ppid],
    ['no process id yet (a claim being written, under 10 s old)', '', undefined],
    ['part of a process id (a fallback write stopped mid-claim, under 10 s old)', '12', undefined],
  ])('a lock held by %s refuses purgePlan and purge (index_running), deleting nothing', (_, text, holder) => {
    chaDatabase();
    writeFileSync(lock(), text);
    for (const f of [purgePlan, purge]) expect(() => f(db)).toThrow(running(holder));
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect(fs.readFileSync(lock(), 'utf8')).toBe(text);
  });

  it('a lock left by a process that has ended is stale: purge reclaims it, completes and leaves no lock, guard or temporary file', () => {
    chaDatabase();
    writeFileSync(lock(), ended());
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it.each([
    ['empty (a claim stopped between create and write, without hard links)', ''],
    ['unparsable (a file made by hand)', 'not a claim'],
    ['a bare process id of an ended process (a fallback write stopped before the creation time: maybe only part of the id)', '<ended>'],
  ])('a lock %s and older than 10 s is never removed: purgePlan and purge refuse, naming it to delete by hand', (_, given) => {
    chaDatabase();
    const text = given === '<ended>' ? endedPid() : given;
    writeFileSync(lock(), text);
    age(lock());
    for (const f of [purgePlan, purge]) expect(() => f(db)).toThrow(left(lock()));
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(unlinked()).toEqual([]);
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect([fs.readFileSync(lock(), 'utf8'), existsSync(guard())]).toEqual([text, false]);
  });

  it('two processes reclaiming one stale lock: the second re-reads it under the guard, finds the first one\'s claim and refuses; that claim stays', () => {
    chaDatabase();
    writeFileSync(lock(), ended());
    // After this process saw the stale lock, and before it takes the reclaim guard, the other process (holding the guard
    // first) replaced the stale lock with its own claim. An unlink by path from the stale reading would delete that claim.
    vi.mocked(fs.linkSync)
      .mockImplementationOnce(realFs.linkSync) // this process's claim: EEXIST
      .mockImplementationOnce((tmp, to) => { writeFileSync(lock(), other); realFs.linkSync(tmp, to); }); // the guard
    expect(() => purge(db)).toThrow(running(process.ppid));
    expect(vi.mocked(fs.linkSync).mock.calls.map(([, to]) => to)).toEqual([lock(), guard()]);
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect(fs.readFileSync(lock(), 'utf8')).toBe(other);
    expect(existsSync(guard())).toBe(false); // released
  });

  it('a reclaim guard another process holds refuses at once (index_running); one older than 10 s is never removed: refused, naming it to delete by hand', () => {
    chaDatabase();
    const stale = ended();
    writeFileSync(lock(), stale);
    writeFileSync(guard(), other);
    expect(() => purge(db)).toThrow(running());
    age(guard());
    expect(() => purge(db)).toThrow(left(guard()));
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(unlinked()).toEqual([]);
    expect([fs.readFileSync(lock(), 'utf8'), fs.readFileSync(guard(), 'utf8'), all().every((p) => existsSync(p))])
      .toEqual([stale, other, true]);
  });

  it('two processes both seeing one old reclaim guard: neither removes it, both refuse naming it', () => {
    chaDatabase();
    const stale = ended();
    writeFileSync(lock(), stale);
    writeFileSync(guard(), other);
    age(guard());
    // The other process runs whole between this process's reading of the guard's age and its decision. Had either removed
    // the guard it judged abandoned, it would have published its own, and the other would then have removed that one.
    let second: unknown;
    vi.mocked(fs.statSync).mockImplementation(((p: string, o: never) => {
      const s = realFs.statSync(p, o);
      if (p === guard() && second === undefined) {
        second = null;
        try {
          purgePlan(db);
        } catch (e) {
          second = e;
        }
      }
      return s;
    }) as typeof fs.statSync);
    expect(() => purge(db)).toThrow(left(guard()));
    expect(second).toEqual(left(guard()));
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(unlinked()).toEqual([]);
    expect([realFs.readFileSync(lock(), 'utf8'), realFs.readFileSync(guard(), 'utf8'), all().every((p) => existsSync(p))])
      .toEqual([stale, other, true]);
  });

  const onRead = (path: () => string, n: number, fn: (read: () => unknown) => unknown) => {
    let reads = 0;
    vi.mocked(fs.readFileSync).mockImplementation(((p: string, o: never) =>
      (p === path() && ++reads === n ? fn(() => realFs.readFileSync(p, o)) : realFs.readFileSync(p, o))) as typeof fs.readFileSync);
  };

  it('a lock released between the failed publish and its reading is taken by one more publish, without the guard', () => {
    chaDatabase();
    writeFileSync(lock(), other);
    onRead(lock, 1, (read) => { realFs.unlinkSync(lock()); return read(); }); // the holder releases it: ENOENT
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(vi.mocked(fs.linkSync).mock.calls.map(([, to]) => to)).toEqual([lock(), lock()]);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('a stale lock found gone under the guard is never unlinked: a claim published meanwhile stays (index_running)', () => {
    chaDatabase();
    writeFileSync(lock(), ended());
    // Read again under the guard, the lock is gone (another process reclaimed it, ran and released it), and a third process
    // then publishes its claim through the fast path, which takes no guard: an unlink by path would delete that claim.
    onRead(lock, 2, (read) => {
      realFs.unlinkSync(lock());
      try {
        return read();
      } finally {
        writeFileSync(lock(), other);
      }
    });
    expect(() => purge(db)).toThrow(running());
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect([realFs.readFileSync(lock(), 'utf8'), existsSync(guard())]).toEqual([other, false]);
  });

  it('a reclaim guard gone between the failed publish and its age check is never unlinked: one published meanwhile stays (index_running)', () => {
    chaDatabase();
    const stale = ended();
    writeFileSync(lock(), stale);
    // The guard was held when this process tried to publish its own, and released before the age check; a third process
    // then publishes a fresh one. Removing "an abandoned guard" by path would delete it.
    vi.mocked(fs.linkSync)
      .mockImplementationOnce(realFs.linkSync) // this process's claim: EEXIST
      .mockImplementationOnce(() => { throw Object.assign(new Error('EEXIST: file already exists, link'), { code: 'EEXIST' }); }); // the guard
    vi.mocked(fs.statSync).mockImplementation(((p: string, o: never) => {
      const s = realFs.statSync(p, o);
      if (p === guard()) writeFileSync(guard(), other);
      return s;
    }) as typeof fs.statSync);
    expect(() => purge(db)).toThrow(running());
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
    expect([realFs.readFileSync(lock(), 'utf8'), realFs.readFileSync(guard(), 'utf8')]).toEqual([stale, other]);
  });

  it('a stale lock that cannot be removed under the guard (EBUSY) is reported, not taken as released; the guard is released', () => {
    chaDatabase();
    const stale = ended();
    writeFileSync(lock(), stale);
    vi.mocked(fs.unlinkSync).mockImplementation((p) => {
      if (p === lock()) throw Object.assign(new Error('EBUSY: resource busy or locked, unlink'), { code: 'EBUSY' });
      realFs.unlinkSync(p);
    });
    expect(() => purge(db)).toThrow(expect.objectContaining({ code: 'EBUSY' }) as Error);
    expect([realFs.readFileSync(lock(), 'utf8'), existsSync(guard())]).toEqual([stale, false]);
  });

  const eperm = () => { throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' }); };
  it.each([
    ['created (no hard links, so wx)', () => {
      vi.mocked(fs.linkSync).mockImplementation(eperm);
      vi.mocked(fs.writeFileSync).mockImplementation(((p: string, d: string, o: never) =>
        (p === lock() ? eperm() : realFs.writeFileSync(p, d, o))) as typeof fs.writeFileSync);
    }],
    ['read', () => {
      writeFileSync(lock(), other);
      onRead(lock, 1, eperm);
    }],
    ['a reclaim guard whose age is read', () => {
      writeFileSync(lock(), ended());
      writeFileSync(guard(), other);
      vi.mocked(fs.statSync).mockImplementation(((p: string, o: never) => (p === guard() ? eperm() : realFs.statSync(p, o))) as typeof fs.statSync);
    }],
  ])('a name still delete pending after a release (EPERM, no POSIX delete) when %s is index_running, never a raw error', (_, make) => {
    chaDatabase();
    make();
    expect(() => purge(db)).toThrow(running());
    expect(vi.mocked(fs.rmSync)).not.toHaveBeenCalled();
    expect(all().every((p) => existsSync(p))).toBe(true);
  });

  it('P12: a transient handle on the pack folder (a just-closed pack tab, a watcher) is retried by Node; a persistent one stays purge_incomplete (below)', () => {
    chaDatabase();
    // Node retries EBUSY, EPERM and ENOTEMPTY inside rmSync only for a recursive delete with maxRetries; this handle is gone by the first retry.
    vi.mocked(fs.rmSync).mockImplementationOnce((p, o) => {
      if (!o?.recursive || !o.maxRetries) throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' });
      realFs.rmSync(p, o);
    });
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(all().filter((p) => existsSync(p))).toEqual([]);
    expect(vi.mocked(fs.rmSync).mock.calls[0]).toEqual([packs, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }]);
  });

  it('purge holds the lock (this process id) through deletion and removes it, also when a delete fails', () => {
    chaDatabase();
    let held: string | undefined;
    vi.mocked(fs.rmSync).mockImplementationOnce(() => {
      held = fs.readFileSync(lock(), 'utf8');
      throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' });
    });
    expect(() => purge(db)).toThrow(expect.objectContaining({ code: 'purge_incomplete' }) as Error);
    expect(held).toMatch(mine);
    expect(existsSync(lock())).toBe(false);
  });

  it('the release removes only its own claim: a lock that another claim replaced meanwhile stays', () => {
    chaDatabase();
    vi.mocked(fs.rmSync).mockImplementationOnce(() => { writeFileSync(lock(), other); }); // at the first delete
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(fs.readFileSync(lock(), 'utf8')).toBe(other);
  });

  it('without hard links, a claim paused part-way (only a process id that has ended visible): a purge meanwhile refuses and deletes nothing; resumed, the first purge completes', () => {
    chaDatabase();
    vi.mocked(fs.linkSync).mockImplementation(() => { throw Object.assign(new Error('EPERM: operation not permitted, link'), { code: 'EPERM' }); });
    const partial = endedPid(); // what another process reads mid-write: digits that name an ended process, no creation time yet
    let paused = false;
    let meanwhile: unknown = 'no error';
    vi.mocked(fs.writeFileSync).mockImplementation((p, d, o) => {
      if (paused || p !== lock() || (o as { flag?: string } | undefined)?.flag !== 'wx') return realFs.writeFileSync(p, d, o);
      paused = true;
      realFs.writeFileSync(p, partial, o); // the wx create, with the claim only part-written
      try {
        purgePlan(db); // another process's purge while this writer is paused
      } catch (e) {
        meanwhile = e;
      }
      expect(fs.readFileSync(lock(), 'utf8')).toBe(partial); // it removed nothing
      realFs.writeFileSync(p, d); // the writer resumes and finishes its claim
    });
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(meanwhile).toEqual(running());
    expect(vi.mocked(fs.rmSync).mock.calls.length).toBeGreaterThan(0);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('without hard links (link fails with EPERM) the lock is written in place, holds this process id and is removed; a live lock still refuses', () => {
    chaDatabase();
    vi.mocked(fs.linkSync).mockImplementation(() => { throw Object.assign(new Error('EPERM: operation not permitted, link'), { code: 'EPERM' }); });
    let held: string | undefined;
    vi.mocked(fs.rmSync).mockImplementationOnce((p, o) => { held = fs.readFileSync(lock(), 'utf8'); realFs.rmSync(p, o); });
    expect(purge(db)).toEqual([packs, ...siblings(), db]);
    expect(vi.mocked(fs.linkSync)).toHaveBeenCalledTimes(1);
    expect(held).toMatch(mine);
    expect(fs.readdirSync(dir)).toEqual([]); // no lock and no temporary file
    writeFileSync(lock(), other);
    expect(() => purgePlan(db)).toThrow(running(process.ppid));
    expect(fs.readFileSync(lock(), 'utf8')).toBe(other);
  });

  it('a claim whose temporary file cannot be written (ENOSPC) fails with that error and leaves no temporary file', () => {
    chaDatabase();
    vi.mocked(fs.writeFileSync).mockImplementationOnce((p) => {
      realFs.writeFileSync(p, '12'); // a partial claim, as a full disk leaves it
      throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    });
    expect(() => purge(db)).toThrow(/ENOSPC/);
    expect(vi.mocked(fs.linkSync)).not.toHaveBeenCalled();
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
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
