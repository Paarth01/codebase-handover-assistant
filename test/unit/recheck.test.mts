// CHA-41 freshness recheck (FR-31, FR-08; 04 section 3.11.4; 06 TC-61 to TC-67, the recheck rows of TC-68 and TC-70): stored
// citations re-checked at the content fixture's freshness commits P+1 to P+6 (branch `fresh`, 06 section 3.3). The snapshot is
// indexed in-process (live mode against the fake Gemini API: SYNTHETIC vectors, a SCRIPTED answer); every stored validation
// entry comes from the real validator at P, so quoteNorm, quoteStart and quoteEnd are real. A recheck calls no model: the CLI
// runs it with no key, no CHA_* setting and no network.
import * as cp from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskResult } from '../../src/core/answer.js';
import type { Change } from '../../src/core/git.js';
import { insertQaLog, open, setFreshness, setStatus, upsertSnapshot, type Database, type QaLogRow, type RepoRow } from '../../src/core/store.js';
import {
  asCitation, checkCitation, checkClaim, norm, okClaims, recheck, recheckCitation, snapshotSource, worst,
  type CitationFreshness, type Freshness, type RecheckResult, type StoredCitation,
} from '../../src/core/validator.js';
import { CONTENT_COMMIT_1, FRESH, HEADS } from '../fixtures/heads.mjs';
import { cha, claimOn, CONTENT, fakeKey, noNetwork, query, quotable, stubGemini } from './harness.mjs';

// Git spy (06 section 2), as in validator.test.mts: the arguments after git.ts's four global options, per process.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const gitCalls = (name: string) => [...vi.mocked(cp.execFile).mock.calls, ...vi.mocked(cp.spawn).mock.calls]
  .map((c) => (c as unknown as [string, string[]])[1].slice(4)).filter((argv) => argv[0] === name);
const clearGit = () => {
  vi.mocked(cp.execFile).mockClear();
  vi.mocked(cp.spawn).mockClear();
};
beforeEach(clearGit);

const P = HEADS.content;
const J = 'src/main/java/org/fixture';
const OWNER = `${J}/owner/OwnerController.java`;
const USERS = 'src/main/python/fixture/users.py';
const TABS = `${J}/text/Tabs.java`;
const BROKEN = `${J}/broken/Broken.java`;
const UNKNOWN = `${'0'.repeat(39)}1`;
const LIVE = {
  CHA_SALT: 'recheck-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
  CHA_EMBEDDING_DIMENSION: '64', CHA_LLM_MODE: 'live', GEMINI_API_KEY: fakeKey(),
};

// 06 section 3.5's rows: each cites one span at P, whose lines are the quote (06:304).
const ROWS = {
  A: [OWNER, 4, 6], E: [OWNER, 3, 3], F: [OWNER, 8, 10], G: [OWNER, 14, 16], B: [USERS, 12, 13], C: [TABS, 4, 5],
  D: [BROKEN, 3, 4], I: ['src/main/resources/application.properties', 50, 50], H: [`${J}/planted/Planted.java`, 4, 6],
} as const;
type Row = keyof typeof ROWS;
const NAMES = Object.keys(ROWS) as Row[];
const VALID = { status: 'valid' } as const;
const moved = (new_start: number, new_end: number): Freshness => ({ status: 'moved', new_start, new_end });
const spanChanged = (occurrences: number): Freshness => ({ status: 'stale', reason: 'span_changed', occurrences });
const FILE_MOVED: Freshness = { status: 'stale', reason: 'file_moved', new_path: `${J}/text/Tabbed.java` };
const FILE_DELETED: Freshness = { status: 'stale', reason: 'file_deleted' };
const at = (row: Row, f: Freshness): CitationFreshness => ({ path: ROWS[row][0], start_line: ROWS[row][1], end_line: ROWS[row][2], ...f });
/** Each row's freshness at P+k (06 section 3.3): TC-61 (A), TC-62 (B), TC-63 (C), TC-64 (D), TC-65 (E at P+5), TC-66 (F, G at P+6). */
const expected = (k: number): Record<Row, Freshness> => ({
  A: moved(9, 11), E: VALID, F: k < 6 ? moved(13, 15) : moved(19, 21), G: k < 6 ? moved(19, 21) : spanChanged(2),
  B: k < 2 ? VALID : spanChanged(0), C: k < 3 ? VALID : FILE_MOVED, D: k < 4 ? VALID : FILE_DELETED, I: VALID, H: VALID,
});

let dir: string;
let base: string; // indexed at P with no answers; each describe works on its own copy
let snap: RepoRow;
let copies = 0;

function withDb<T>(file: string, fn: (db: Database) => T): T {
  const db = open(file, { create: false });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const copy = () => {
  const file = join(dir, `copy${++copies}.sqlite`);
  copyFileSync(base, file);
  return file;
};
const stored = (file: string, id: number) =>
  withDb(file, (db) => db.prepare('SELECT freshness, stale FROM qa_log WHERE id = ?').get(id) as { freshness: string | null; stale: number });
const recheckCli = (file: string, sha: string, extra: string[] = []) => cha(['recheck', '--db', file, '--sha', sha, ...extra], {});

/** A stored cha answer as answer.ts writes it, one claim per group: the real validator's verdicts at P (span = quote lines). */
async function answer(file: string, groups: Row[][], extra: Partial<QaLogRow> = {}): Promise<number> {
  const db = open(file, { create: false });
  try {
    const src = snapshotSource(db, snap);
    const validation: object[] = [];
    for (const [i, group] of groups.entries()) {
      const cites = await Promise.all(group.map(async (r) => {
        const [path, s, e] = ROWS[r];
        return { path, start_line: s, end_line: e, quote: (await src.lines(path)).slice(s - 1, e).join('\n') };
      }));
      const v = await checkClaim(cites, src, null);
      expect(v.ok, group.join()).toBe(true);
      validation.push({ claim: i, ok: true, citations: cites.map((x, k) => ({ path: x.path, start: x.start_line, end: x.end_line, ...v.verdicts[k] })) });
    }
    return insertQaLog(db, {
      repo_id: snap.id, created_at: Date.now(), mode: 'cha', eval_run: null, repetition: 1, question: `About ${groups.flat().join(' ')}?`,
      retrieved: [], sent_chunk_ids: [], dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation,
      output: { claims: groups.map((g) => ({ text: `About ${g.join(' and ')}.` })) }, refused: 0, refusal_reason: null, error: null,
      provider: 'gemini', gen_model: 'fixture-gen-model', embed_model: 'gemini-embedding-2', tokens_in: null, tokens_out: null,
      latency_ms: {}, ...extra,
    });
  } finally {
    db.close();
  }
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cha-recheck-'));
  base = join(dir, 'base.sqlite');
  stubGemini();
  const r = await cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'public', '--db', base, '--json'], LIVE);
  vi.unstubAllGlobals();
  expect(r.code, r.err).toBe(0);
  snap = withDb(base, (db) => db.prepare('SELECT * FROM repos').get() as unknown as RepoRow);
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('cha recheck on the freshness commits (TC-61 to TC-66)', () => {
  let file: string;
  const ids = {} as Record<Row, number>;
  beforeAll(async () => {
    file = copy();
    for (const r of NAMES) ids[r] = await answer(file, [[r]]);
  });

  it('P+1 runs one diff and one show, for the four OwnerController.java citations; none for the other files (ADR-010)', async () => {
    const r = await recheckCli(file, FRESH[0], ['--json']);
    expect(r.code, r.err).toBe(0);
    expect(gitCalls('diff')).toEqual([['diff', '--no-ext-diff', '--no-textconv', '-z', '--name-status', '-M', P, FRESH[0], '--']]);
    expect(gitCalls('show')).toEqual([['show', '--no-ext-diff', '--no-textconv', `${FRESH[0]}:${OWNER}`, '--']]);
  });

  it.each([1, 2, 3, 4, 5, 6])('P+%i: every citation as 06 section 3.3 gives it, in the JSON and in qa_log', async (k) => {
    const r = await recheckCli(file, FRESH[k - 1]!, ['--json']);
    expect(r.code, r.err).toBe(0);
    const out = JSON.parse(r.out) as RecheckResult;
    expect(out).toMatchObject({ checked_sha: FRESH[k - 1], snapshots: [snap.id], packs: [], skipped: 0 });
    const want = expected(k);
    for (const row of NAMES) {
      const claims = [{ status: want[row].status, citations: [at(row, want[row])] }];
      const stale = want[row].status === 'stale';
      expect(out.answers.find((a) => a.qa_id === ids[row]), row).toEqual({ qa_id: ids[row], snapshot: snap.id, stale, claims });
      const s = stored(file, ids[row]);
      expect(JSON.parse(s.freshness!), row).toEqual({ checked_sha: FRESH[k - 1], checked_at: expect.any(Number) as unknown, claims });
      expect(s.stale, row).toBe(stale ? 1 : 0);
    }
  });

  it('P+6: the counts, and a text line for each moved or stale citation, none for valid ones', async () => {
    const json = await recheckCli(file, FRESH[5], ['--json']);
    expect((JSON.parse(json.out) as RecheckResult).counts)
      .toEqual({ citations: 9, valid: 3, moved: 2, stale: 4, span_changed: 2, file_moved: 1, file_deleted: 1 });
    const text = await recheckCli(file, FRESH[5]);
    expect(text.code, text.err).toBe(0);
    expect(text.out).toBe(`${[
      `recheck at ${FRESH[5]}: 9 answers and 0 packs in 1 snapshots`,
      'citations: 3 valid, 2 moved, 4 stale (span_changed 2, file_moved 1, file_deleted 1)',
      `answer ${ids.A}, claim 1: ${OWNER}:4-6 moved to 9-11`,
      `answer ${ids.F}, claim 1: ${OWNER}:8-10 moved to 19-21`,
      `answer ${ids.G}, claim 1: ${OWNER}:14-16 stale (span_changed)`,
      `answer ${ids.B}, claim 1: ${USERS}:12-13 stale (span_changed)`,
      `answer ${ids.C}, claim 1: ${TABS}:4-5 stale (file_moved to ${J}/text/Tabbed.java)`,
      `answer ${ids.D}, claim 1: ${BROKEN}:3-4 stale (file_deleted)`,
    ].join('\n')}\n`);
  });

  it('a second recheck at the same commit reuses every stored result: no diff, no show, nothing written', async () => {
    const before = query(file, 'SELECT id, freshness, stale FROM qa_log ORDER BY id');
    expect((await recheckCli(file, FRESH[5])).code).toBe(0);
    expect([gitCalls('diff'), gitCalls('show')]).toEqual([[], []]);
    expect(query(file, 'SELECT id, freshness, stale FROM qa_log ORDER BY id')).toEqual(before);
  });

  it('a stored result that does not fit its claims is recomputed, never trusted; a stale flag out of step is rewritten', async () => {
    withDb(file, (db) => {
      const set = db.prepare('UPDATE qa_log SET freshness = ? WHERE id = ?');
      set.run(JSON.stringify({ checked_sha: FRESH[5], checked_at: 1, claims: [{ status: 'valid', citations: [at('B', spanChanged(0))] }] }), ids.B);
      set.run('{', ids.D);
      db.prepare('UPDATE qa_log SET stale = 0 WHERE id = ?').run(ids.G);
    });
    const kept = stored(file, ids.G).freshness;
    expect((await recheckCli(file, FRESH[5])).code).toBe(0);
    const b = JSON.parse(stored(file, ids.B).freshness!) as { checked_at: number };
    expect(b).toMatchObject({ claims: [{ status: 'stale', citations: [at('B', spanChanged(0))] }] });
    expect(b.checked_at).toBeGreaterThan(1);
    expect(JSON.parse(stored(file, ids.D).freshness!)).toMatchObject({ claims: [{ status: 'stale', citations: [at('D', FILE_DELETED)] }] });
    expect(stored(file, ids.G)).toEqual({ freshness: kept, stale: 1 });
    expect(gitCalls('show')).toEqual([['show', '--no-ext-diff', '--no-textconv', `${FRESH[5]}:${USERS}`, '--']]); // B only: D needs no read
  });

  it('back at the snapshot commit P: every freshness is NULL and stale 0, with no diff and no show', async () => {
    const r = await recheckCli(file, P, ['--json']);
    expect((JSON.parse(r.out) as RecheckResult).counts).toEqual({ citations: 9, valid: 9, moved: 0, stale: 0, span_changed: 0, file_moved: 0, file_deleted: 0 });
    expect(query(file, 'SELECT DISTINCT freshness, stale FROM qa_log')).toEqual([{ freshness: null, stale: 0 }]);
    expect([gitCalls('diff'), gitCalls('show')]).toEqual([[], []]);
  });
});

describe('roll-up (04 section 3.11.4): each claim takes its worst status, a row with a stale claim is flagged', () => {
  it('claims [A] and [B, I] at P+2 are moved and stale, the answer stale; an answer with only valid or moved claims is not', async () => {
    const file = copy();
    const mixed = await answer(file, [['A'], ['B', 'I']]);
    const fine = await answer(file, [['A'], ['E']]);
    const r = await recheck(file, FRESH[1]);
    expect(r.answers).toEqual([
      { qa_id: mixed, snapshot: snap.id, stale: true, claims: [{ status: 'moved', citations: [at('A', moved(9, 11))] },
        { status: 'stale', citations: [at('B', spanChanged(0)), at('I', VALID)] }] },
      { qa_id: fine, snapshot: snap.id, stale: false, claims: [{ status: 'moved', citations: [at('A', moved(9, 11))] },
        { status: 'valid', citations: [at('E', VALID)] }] },
    ]);
    expect(query(file, 'SELECT id, stale FROM qa_log ORDER BY id')).toEqual([{ id: mixed, stale: 1 }, { id: fine, stale: 0 }]);
    expect([worst([]), worst(['valid', 'moved']), worst(['moved', 'stale', 'valid'])]).toEqual(['valid', 'moved', 'stale']);
  });
});

// TC-68 (recheck row): the --json output, closed.
const LINE = { type: 'integer', minimum: 1 };
const COUNT = { type: 'integer', minimum: 0 };
const STATUS = { enum: ['valid', 'moved', 'stale'] };
const CLAIMS = {
  type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['status', 'citations'], properties: {
      status: STATUS, citations: { type: 'array', minItems: 1, items: {
        type: 'object', additionalProperties: false, required: ['path', 'start_line', 'end_line', 'status'], properties: {
          path: { type: 'string' }, start_line: LINE, end_line: LINE, status: STATUS, new_start: LINE, new_end: LINE,
          reason: { enum: ['span_changed', 'file_moved', 'file_deleted'] }, occurrences: COUNT, new_path: { type: 'string' },
        },
      } },
    },
  },
};
const RECHECK_OUTPUT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['checked_sha', 'snapshots', 'counts', 'answers', 'packs', 'skipped'], properties: {
    checked_sha: { type: 'string', pattern: '^[0-9a-f]{40}$' }, snapshots: { type: 'array', items: COUNT }, skipped: COUNT,
    counts: { type: 'object', additionalProperties: false, required: ['citations', 'valid', 'moved', 'stale', 'span_changed', 'file_moved', 'file_deleted'],
      properties: Object.fromEntries(['citations', 'valid', 'moved', 'stale', 'span_changed', 'file_moved', 'file_deleted'].map((k) => [k, COUNT])) },
    answers: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['qa_id', 'snapshot', 'stale', 'claims'],
      properties: { qa_id: COUNT, snapshot: COUNT, stale: { type: 'boolean' }, claims: CLAIMS } } },
    packs: { type: 'array', items: { type: 'object', additionalProperties: false,
      required: ['pack_id', 'snapshot', 'module', 'version', 'status', 'stale', 'claims'], properties: {
        pack_id: COUNT, snapshot: COUNT, module: { type: 'string' }, version: LINE, status: { enum: ['draft', 'reviewed'] },
        stale: { type: 'boolean' }, claims: CLAIMS } } },
  },
};

describe('TC-67: answers and packs flagged, their texts untouched; an unknown commit changes nothing', () => {
  it('rechecks drafts and reviewed packs, never superseded ones, writing only freshness and stale (FR-30); sha_not_found writes nothing', async () => {
    const file = copy();
    const qa = await answer(file, [['B'], ['H']]);
    const ok = query<{ validation: string }>(file, 'SELECT validation FROM qa_log WHERE id = ?', qa)[0]!.validation;
    // packs.claims holds the ok entries (packs-core); a full validation array, failed entries included, reads the same.
    const full = JSON.stringify([...JSON.parse(ok) as object[], { claim: 2, ok: false, citations: [{ path: '../x', start: 1, end: 1, reason: 'path_not_found' }] }]);
    const pack = (version: number, status: string, claims: string) => withDb(file, (db) => Number(db.prepare(`INSERT INTO packs (repo_id, module,
        version, status, markdown, reviewed_markdown, reviewer_role, reviewed_at, claims, created_at) VALUES (?, 'src', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(snap.id, version, status, `# src v${version}`, status === 'draft' ? null : `# src v${version} (reviewed)`, status === 'draft' ? null : 'KT lead',
        status === 'draft' ? null : 1_767_500_000_000, claims, 1_767_500_000_000 + version).lastInsertRowid));
    const superseded = pack(1, 'superseded', ok);
    const reviewed = pack(2, 'reviewed', ok);
    const draft = pack(3, 'draft', full);
    const texts = () => [query(file, 'SELECT id, output, validation FROM qa_log ORDER BY id'),
      query(file, 'SELECT id, markdown, reviewed_markdown, claims, status FROM packs ORDER BY id')];
    const flags = () => [query(file, 'SELECT id, freshness, stale FROM qa_log ORDER BY id'), query(file, 'SELECT id, freshness, stale FROM packs ORDER BY id')];
    const before = texts();

    const r = await recheckCli(file, FRESH[5], ['--json']);
    expect(r.code, r.err).toBe(0);
    const out = JSON.parse(r.out) as RecheckResult;
    const ajv = new Ajv({ allErrors: true });
    expect(ajv.validate(RECHECK_OUTPUT_SCHEMA, out), JSON.stringify(ajv.errors)).toBe(true);
    const claims = [{ status: 'stale', citations: [at('B', spanChanged(0))] }, { status: 'valid', citations: [at('H', VALID)] }];
    expect(out.answers).toEqual([{ qa_id: qa, snapshot: snap.id, stale: true, claims }]);
    expect(out.packs).toEqual([
      { pack_id: reviewed, snapshot: snap.id, module: 'src', version: 2, status: 'reviewed', stale: true, claims },
      { pack_id: draft, snapshot: snap.id, module: 'src', version: 3, status: 'draft', stale: true, claims },
    ]);
    expect(query(file, 'SELECT id, stale, freshness IS NULL AS unset FROM packs ORDER BY id'))
      .toEqual([{ id: superseded, stale: 0, unset: 1 }, { id: reviewed, stale: 1, unset: 0 }, { id: draft, stale: 1, unset: 0 }]);
    expect(stored(file, qa).stale).toBe(1);
    expect(texts()).toEqual(before); // output, validation, markdown, reviewed_markdown, claims and status byte for byte

    const flagged = flags();
    clearGit();
    const unknown = await recheckCli(file, UNKNOWN, ['--json']);
    expect([unknown.code, (JSON.parse(unknown.out) as { error: { code: string } }).error.code]).toEqual([2, 'sha_not_found']);
    expect(flags()).toEqual(flagged);
    expect(gitCalls('diff')).toEqual([]); // the commit check comes before any diff
  });

  it('rechecks only cha answers of the cha condition, evaluation rows included (05 section 4.5 (a))', async () => {
    const file = copy();
    const shown = await answer(file, [['A']]);
    const evaluated = await answer(file, [['A']], { eval_run: 'fixture_v1.cha.r1.x' });
    await answer(file, [['A']], { mode: 'retrieve_only' });
    const summary = await answer(file, [['A']]);
    const ablation = await answer(file, [['A']]);
    withDb(file, (db) => {
      db.prepare("UPDATE qa_log SET mode = 'pack' WHERE id = ?").run(summary); // a pack's summary row: rechecked through packs.claims
      db.prepare("UPDATE qa_log SET condition = 'validator_off' WHERE id = ?").run(ablation); // an ablation (CHA-65)
    });
    await answer(file, [['A']], { refused: 1, refusal_reason: 'no_valid_claims' }); // a refusal shows no citation
    const r = await recheck(file, FRESH[0]);
    expect(r.answers.map((a) => a.qa_id)).toEqual([shown, evaluated]);
    expect(query(file, 'SELECT id FROM qa_log WHERE freshness IS NOT NULL ORDER BY id')).toEqual([{ id: shown }, { id: evaluated }]);
  });
});

describe('okClaims, the shared citation mapping, and rows a recheck skips', () => {
  it('a real cha ask answer: okClaims gives the shown claims\' citations in order, the failed claim dropped unchecked; rechecked, not skipped', async () => {
    const file = copy();
    stubGemini({
      generate: (prompt) => JSON.stringify({ not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'An answer.'),
        { text: 'A path outside the repository.', citations: [{ path: '../x', start_line: 1, end_line: 1, quote: 'xxxxxxxxxxxxxx' }] }] }),
    });
    const a = await cha(['ask', 'Where is an owner found by id?', '--db', file, '--json'], LIVE);
    vi.unstubAllGlobals();
    expect(a.code, a.err).toBe(0);
    const shown = JSON.parse(a.out) as AskResult;
    expect(shown.unsupported).toEqual([{ text: 'A path outside the repository.', reasons: ['path_not_found'] }]);
    const row = query<{ id: number; validation: string }>(file, "SELECT id, validation FROM qa_log WHERE mode = 'cha'")[0]!;
    const claims = okClaims(JSON.parse(row.validation))!;
    const lines = (c: { path: string; start_line: number; end_line: number }) => ({ path: c.path, start_line: c.start_line, end_line: c.end_line });
    expect(claims.map((cs) => cs.map(asCitation).map(lines))).toEqual(shown.claims.map((c) => c.citations.map(lines)));
    // packs-core's TC-54 re-validation goes through the same mapping: each stored citation passes again with its own verdict.
    await withDb(file, async (db) => {
      for (const c of claims.flat()) {
        expect(await checkCitation(asCitation(c), snapshotSource(db, snap), null))
          .toEqual({ reason: 'ok', quoteNorm: c.quoteNorm, quoteStart: c.quoteStart, quoteEnd: c.quoteEnd });
      }
    });
    const r = await recheck(file, FRESH[5]);
    expect(r.skipped).toBe(0);
    expect(r.answers.map((x) => [x.qa_id, x.claims.map((c) => c.citations.map(lines))])).toEqual([[row.id, shown.claims.map((c) => c.citations.map(lines))]]);
  });

  const GOOD = { path: OWNER, start: 4, end: 6, reason: 'ok', quoteNorm: 'public Owner', quoteStart: 4, quoteEnd: 4 };
  const one = (c: object) => [{ claim: 0, ok: true, citations: [c] }];
  it.each([
    ['not an array', { claims: [] }],
    ['an unsafe path', one({ ...GOOD, path: '../../etc/passwd' })],
    ['an absolute path', one({ ...GOOD, path: '/etc/passwd' })],
    ['line 0', one({ ...GOOD, start: 0 })],
    ['a fractional quote line', one({ ...GOOD, quoteEnd: 4.5 })],
    ['no quoteNorm', one({ ...GOOD, quoteNorm: undefined })],
    ['an empty quoteNorm', one({ ...GOOD, quoteNorm: '' })],
    ['an ok claim without citations', [{ claim: 0, ok: true, citations: [] }]],
    ['citations that are not an array', [{ claim: 0, ok: true, citations: 'x' }]],
    ['a null citation', one(null as unknown as object)],
  ])('okClaims refuses %s', (_, validation) => {
    expect(okClaims(validation)).toBeUndefined();
  });

  it('okClaims keeps only entries with ok === true, in order, with just the stored citation fields', () => {
    const ok2 = { ...GOOD, start: 8, end: 10, quoteNorm: 'countOwners', quoteStart: 8, quoteEnd: 8 };
    const fields = ({ path, start, end, quoteNorm, quoteStart, quoteEnd }: typeof GOOD): StoredCitation => ({ path, start, end, quoteNorm, quoteStart, quoteEnd });
    expect(okClaims([null, 7, { ok: false, citations: [{ path: '../x' }] }, { ok: 'true', citations: 'x' }, ...one(GOOD), { ok: true, citations: [ok2, GOOD] }]))
      .toEqual([[fields(GOOD)], [fields(ok2), fields(GOOD)]]);
    expect(okClaims([])).toEqual([]);
  });

  it('a row whose stored citations are malformed is skipped, counted and left as it was, and never reaches git', async () => {
    const file = copy();
    const good = await answer(file, [['A']]);
    const unsafe = await answer(file, [['B']]);
    const junk = await answer(file, [['C']]);
    withDb(file, (db) => {
      db.prepare('UPDATE qa_log SET validation = ? WHERE id = ?').run(JSON.stringify(one({ ...GOOD, path: '../../etc/passwd' })), unsafe);
      db.prepare("UPDATE qa_log SET validation = 'not json' WHERE id = ?").run(junk);
    });
    clearGit(); // answer() read the cited files at P
    const r = await recheckCli(file, FRESH[5]);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain('\nskipped 2 rows whose stored citations could not be read\n');
    expect(r.out).toContain(`recheck at ${FRESH[5]}: 1 answers and 0 packs in 1 snapshots`);
    expect(gitCalls('show').map((argv) => argv.at(-2))).toEqual([`${FRESH[5]}:${OWNER}`]);
    expect(query(file, 'SELECT id, freshness IS NULL AS unset FROM qa_log ORDER BY id'))
      .toEqual([{ id: good, unset: 0 }, { id: unsafe, unset: 1 }, { id: junk, unset: 1 }]);
  });
});

describe('recheckCitation (04 section 3.11.4, pure): the decision uses the recorded quote lines, not the cited range', () => {
  const FILE = Array.from({ length: 100 }, (_, i) => `    int line${i + 1} = ${i + 1};`);
  const cite = (start: number, end: number, quoteStart: number, quoteEnd: number): StoredCitation =>
    ({ path: 'src/A.java', start, end, quoteNorm: norm(FILE.slice(quoteStart - 1, quoteEnd).join('\n')), quoteStart, quoteEnd });
  const run = async (c: StoredCitation, change: Change | undefined, lines = FILE) => {
    const reads: string[] = [];
    const f = await recheckCitation(c, change, (p) => { reads.push(p); return Promise.resolve(lines); });
    return { f, reads };
  };
  const MODIFIED: Change = { kind: 'modified' };

  it.each([
    ['04\'s example: range 40-78, quote 50-52, 5 lines inserted above', cite(40, 78, 50, 52), [...Array<string>(5).fill('// new'), ...FILE], moved(45, 83)],
    ['the quote still at its recorded lines (d = 0)', cite(40, 78, 50, 52), FILE, VALID],
    ['a shift that would leave the file', cite(1, 10, 8, 8), FILE.slice(5), spanChanged(1)],
    ['the quote gone', cite(40, 78, 50, 52), FILE.filter((_, i) => i !== 50), spanChanged(0)],
    ['the quote twice (conservative)', cite(40, 78, 50, 52), [...FILE, ...FILE.slice(49, 52)], spanChanged(2)],
  ])('%s', async (_, c, lines, want) => {
    expect(await run(c, MODIFIED, lines)).toEqual({ f: want, reads: ['src/A.java'] });
  });

  it('reads nothing for an unchanged, deleted, renamed or retyped file (git T: a symlink or submodule now)', async () => {
    const c = cite(40, 78, 50, 52);
    expect(await run(c, undefined)).toEqual({ f: VALID, reads: [] });
    expect(await run(c, { kind: 'deleted' })).toEqual({ f: FILE_DELETED, reads: [] });
    expect(await run(c, { kind: 'renamed', newPath: 'src/B.java' })).toEqual({ f: { status: 'stale', reason: 'file_moved', new_path: 'src/B.java' }, reads: [] });
    expect(await run(c, { kind: 'type' })).toEqual({ f: spanChanged(0), reads: [] });
  });
});

describe('which snapshots (FR-08), the write guard, and the CLI contract (TC-68, TC-70 recheck rows)', () => {
  it('only ready snapshots are rechecked; a file with none is not_ready (exit 1), a file with no snapshot not_indexed (exit 2)', async () => {
    const file = copy();
    const shown = await answer(file, [['A']]);
    const { repo_root, commit_time_ms, visibility, embed_model, embed_dim, embed_prefix_version, grammar_versions, module_root, index_prefix } = snap;
    const failed = withDb(file, (db) => {
      const s = upsertSnapshot(db, { repo_root, sha: CONTENT_COMMIT_1, commit_time_ms, visibility, embed_model, embed_dim, embed_prefix_version,
        grammar_versions, module_root, index_prefix });
      setStatus(db, s.id, 'failed', 'cancelled');
      return s.id;
    });
    await answer(file, [['A']], { repo_id: failed });
    const r = await recheck(file, FRESH[0]);
    expect([r.snapshots, r.answers.map((a) => a.qa_id)]).toEqual([[snap.id], [shown]]);

    withDb(file, (db) => setStatus(db, snap.id, 'failed', 'cancelled'));
    const none = await recheckCli(file, FRESH[0], ['--json']);
    expect([none.code, JSON.parse(none.out)]).toEqual([1, { error: { kind: 'conflict', code: 'not_ready',
      message: `Snapshot ${failed} is failed (cancelled), not ready: re-run cha index to complete it.` } }]);

    const empty = join(dir, 'empty.sqlite');
    open(empty, { create: true }).close();
    const unindexed = await recheckCli(empty, FRESH[0], ['--json']);
    expect([unindexed.code, JSON.parse(unindexed.out)]).toEqual([2, { error: { kind: 'not_found', code: 'not_indexed',
      message: 'Repository not indexed: run cha index first.' } }]);
  });

  it('setFreshness writes freshness and stale only, and never a row re-created under the same id (created_at guard)', async () => {
    const file = copy();
    const id = await answer(file, [['A']]);
    const created = query<{ created_at: number }>(file, 'SELECT created_at FROM qa_log WHERE id = ?', id)[0]!.created_at;
    withDb(file, (db) => setFreshness(db, [{ kind: 'answer', id, created_at: created + 1, freshness: '{}', stale: 1 }], 0));
    expect(stored(file, id)).toEqual({ freshness: null, stale: 0 });
    withDb(file, (db) => setFreshness(db, [{ kind: 'answer', id, created_at: created, freshness: '{}', stale: 1 }], 0));
    expect(stored(file, id)).toEqual({ freshness: '{}', stale: 1 });
    // Review (PR #92): never over a value whose checked_at is later than this recheck's start; a checked_at that is not an integer
    // or lies in the future is not trusted, so it never holds a write off.
    const write = (freshness: string, started: number) =>
      withDb(file, (db) => setFreshness(db, [{ kind: 'answer', id, created_at: created, freshness, stale: 0 }], started));
    const later = JSON.stringify({ checked_at: 2_000 });
    write(later, 1_999);
    write('{"checked_at":1}', 1_999);
    expect(stored(file, id).freshness).toBe(later);
    for (const kept of ['{"checked_at":"9"}', '{"checked_at":2000.5}', JSON.stringify({ checked_at: Date.now() + 86_400_000 }), '{', '[2000]']) {
      write(kept, 2_000); // not later than 2_000 itself
      write(later, 1_999);
      expect(stored(file, id).freshness, kept).toBe(later);
    }
  });

  it('review (PR #92): an older recheck finishing after a newer one never overwrites it (the guard is in the UPDATE, so any process)', async () => {
    const file = copy();
    const id = await answer(file, [['B']]); // valid at P+1, span_changed at P+6
    const P6 = { checked_sha: FRESH[5], checked_at: 2_000 };
    // Both read their rows before either writes (the read runs before recheck's first await); whichever ends last, P+6 stands.
    await Promise.all([recheck(file, FRESH[0], { now: 1_000 }), recheck(file, FRESH[5], { now: 2_000 })]);
    expect([JSON.parse(stored(file, id).freshness!), stored(file, id).stale]).toEqual([expect.objectContaining(P6), 1]);
    await recheck(file, FRESH[0], { now: 1_500 }); // started before the P+6 recheck (as `now` says), ended after it
    expect([JSON.parse(stored(file, id).freshness!), stored(file, id).stale]).toEqual([expect.objectContaining(P6), 1]);
    await recheck(file, FRESH[0], { now: 3_000 }); // a later one still writes
    expect([JSON.parse(stored(file, id).freshness!), stored(file, id).stale]).toEqual([{ checked_sha: FRESH[0], checked_at: 3_000, claims: [
      { status: 'valid', citations: [at('B', VALID)] }] }, 0]);
  });

  it('refuses bad arguments with the right codes; needs no key, no CHA_* setting and no network', async () => {
    let fetches = 0;
    noNetwork(() => { fetches++; });
    const file = copy();
    const junk = join(dir, 'junk.sqlite');
    writeFileSync(junk, 'this is not a database '.repeat(50));
    const run = async (args: string[]) => {
      const r = await cha(['recheck', ...args, '--json'], {});
      return [r.code, (JSON.parse(r.out || '{}') as { error?: { code: string } }).error?.code];
    };
    expect(await run(['--db', file])).toEqual([2, 'bad_argument']); // --sha is required
    expect(await run(['--db', file, '--sha', P.slice(0, 7)])).toEqual([2, 'bad_sha']);
    expect(await run(['--db', file, '--sha', 'main'])).toEqual([2, 'bad_sha']);
    expect(await run(['--db', file, '--sha', P, '--frobnicate'])).toEqual([2, 'bad_argument']);
    expect(await run(['--db', join(dir, 'x.txt'), '--sha', P])).toEqual([2, 'bad_argument']);
    expect(await run(['--db', file, '--sha', P, '--repo', file])).toEqual([2, 'bad_argument']); // a file, not a folder
    expect(await run(['--db', file, '--sha', P, '--repo', dir])).toEqual([2, 'bad_repo']); // a folder outside any work tree
    expect(await run(['--db', join(dir, 'missing.sqlite'), '--sha', P])).toEqual([2, 'not_indexed']);
    expect(await run(['--db', junk, '--sha', P])).toEqual([1, 'internal_error']);
    expect(await run(['--db', file, '--sha', UNKNOWN])).toEqual([2, 'sha_not_found']);
    expect(await run(['--db', file, '--sha', FRESH[0], '--repo', resolve('.fixtures/history')])).toEqual([2, 'sha_not_found']); // another clone
    expect(await run(['--db', file, '--sha', FRESH[0], '--repo', join(CONTENT, 'src')])).toEqual([0, undefined]); // a folder inside the clone
    expect(fetches).toBe(0);
    vi.unstubAllGlobals();
    // Core's own wording names no CLI flag: the extension shows it too.
    await expect(recheck(file, 'HEAD')).rejects.toMatchObject({ code: 'bad_sha', message: expect.not.stringContaining('--sha') as unknown });
  });
});
