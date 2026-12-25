// CHA-62 (T12; 05 section 4.5 (a); proposed TC-141): eval/freshness.ts, the synthetic-edit harness for the FR-31 recheck. The gold
// comes from construction, so the pure parts are tested on synthetic files (no git), and the whole pipeline (plan, the student's
// fast-import step, score) on copies of the content fixture: an index made in-process at P (live mode against the fake Gemini API,
// as recheck.test.mts), stored claims from the real validator, a scratch copy of the fixture repository per test. No evaluation
// repository, no key, no network: a recheck calls no model.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { applyEdit, EDIT_TYPES, eligible, main, score, type EditType } from '../../eval/freshness.js';
import { ROOT, sha256 } from '../../eval/study_protocol.js';
import { decode, splitLines } from '../../src/core/ingest.js';
import { mulberry32 } from '../../src/core/secret-samples.js';
import { insertQaLog, open, type Database, type RepoRow } from '../../src/core/store.js';
import { checkClaim, findQuote, norm, recheckCitation, snapshotSource, type Freshness, type StoredCitation } from '../../src/core/validator.js';
import { CONTENT_COMMIT_1, HEADS } from '../fixtures/heads.mjs';
import { cha, CONTENT, fakeKey, noNetwork, query, stubGemini } from './harness.mjs';

const P = HEADS.content;
const J = 'src/main/java/org/fixture';
const OWNER = `${J}/owner/OwnerController.java`;
const USERS = 'src/main/python/fixture/users.py';
const PROPS = 'src/main/resources/application.properties';
const LIVE = {
  CHA_SALT: 'freshness-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
  CHA_EMBEDDING_DIMENSION: '64', CHA_LLM_MODE: 'live', GEMINI_API_KEY: fakeKey(),
};
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: resolve('.fixtures/.gitconfig-empty') };
const gitIn = (repo: string, args: string[], input?: Buffer) => execFileSync('git', ['-C', repo, ...args], { env: GIT_ENV, input, encoding: 'utf8' });
const importEdits = (repo: string, out: string) => gitIn(repo, ['fast-import', '--quiet', '--date-format=raw'], readFileSync(join(out, 'edits.fi')));

type Cite = readonly [path: string, start: number, end: number, quote?: string];
// 06 section 3.5's rows A, E, F, G, B, C, D, I, H: each cites one span at P whose lines are the quote.
const [A, E, F, G, B, C, D, I, H] = [[OWNER, 4, 6], [OWNER, 3, 3], [OWNER, 8, 10], [OWNER, 14, 16], [USERS, 12, 13],
  [`${J}/text/Tabs.java`, 4, 5], [`${J}/broken/Broken.java`, 3, 4], [PROPS, 50, 50], [`${J}/planted/Planted.java`, 4, 6]] as const satisfies readonly Cite[];
const W1: Cite = [OWNER, 4, 6, 'return null;']; // quote line 5 inside span 4-6: the pack's claim
const W2: Cite = [USERS, 8, 13, 'def get_user_name(store, uid):\n    return store.names.get(uid, "unknown")']; // quote 12-13 in span 8-13
const X: Cite = [PROPS, 10, 10, '0=value-10']; // also inside line 100 ("100=value-100"): not unique at P

let dir: string;
let base: string; // indexed at P with no answers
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
const scratch = (name: string) => {
  const d = join(dir, name);
  cpSync(CONTENT, d, { recursive: true });
  return d;
};

/** qa_log.validation as answer.ts writes it, one claim per group: the real validator's verdicts at P. */
async function validation(file: string, groups: Cite[][]): Promise<object[]> {
  const db = open(file, { create: false });
  try {
    const src = snapshotSource(db, snap);
    const out: object[] = [];
    for (const [i, group] of groups.entries()) {
      const cites = [];
      for (const [path, start_line, end_line, quote] of group) {
        cites.push({ path, start_line, end_line, quote: quote ?? (await src.lines(path)).slice(start_line - 1, end_line).join('\n') });
      }
      const v = await checkClaim(cites, src, null);
      expect(v.ok, JSON.stringify(group)).toBe(true);
      out.push({ claim: i, ok: true, citations: cites.map((x, k) => ({ path: x.path, start: x.start_line, end: x.end_line, ...v.verdicts[k] })) });
    }
    return out;
  } finally {
    db.close();
  }
}
async function answer(file: string, groups: Cite[][], evalRun: string | null = 'fixture_v1.cha.r1.q01'): Promise<number> {
  const v = await validation(file, groups);
  return withDb(file, (db) => insertQaLog(db, {
    repo_id: snap.id, created_at: Date.now(), mode: 'cha', eval_run: evalRun, repetition: 1, question: 'About the fixture?', retrieved: [],
    sent_chunk_ids: [], dropped_chunk_ids: [], prompt: null, redactions: {}, raw_responses: [], validation: v,
    output: { claims: groups.map(() => ({ text: 'About the fixture.' })) }, refused: 0, refusal_reason: null, error: null, provider: 'gemini',
    gen_model: 'fixture-gen-model', embed_model: 'gemini-embedding-2', tokens_in: null, tokens_out: null, latency_ms: {},
  }));
}
/** A draft pack (TC-67's INSERT): packs.claims holds the ok validation entries. */
async function pack(file: string, groups: Cite[][]): Promise<number> {
  const claims = JSON.stringify(await validation(file, groups));
  return withDb(file, (db) => Number(db.prepare(`INSERT INTO packs (repo_id, module, version, status, markdown, claims, created_at)
    VALUES (?, 'src', 1, 'draft', '# src v1', ?, ?)`).run(snap.id, claims, 1_767_500_000_000).lastInsertRowid));
}
/**
 * The pool of the end-to-end tests: A to I; A again and the claim [B, I] (repeats); W2; X (not unique); an ad-hoc answer outside
 * any evaluation run (left out of the pool, 05:518); a draft pack citing W1.
 */
async function fill(file: string): Promise<{ pack: number }> {
  for (const r of [A, E, F, G, B, C, D, I, H]) await answer(file, [[r]]);
  await answer(file, [[A]]);
  await answer(file, [[B, I]]);
  await answer(file, [[W2]]);
  await answer(file, [[X]]);
  await answer(file, [[E]], null);
  return { pack: await pack(file, [[W1]]) };
}

interface Run { code: number; out: string; err: string }
async function run(...argv: string[]): Promise<Run> {
  let out = '';
  let err = '';
  const o = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
  const e = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
  try {
    return { code: await main(argv), out, err };
  } finally {
    o.mockRestore();
    e.mockRestore();
  }
}
const codeOf = (r: Run) => [r.code, /^freshness: (\w+):/.exec(r.err)?.[1]];
const json = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

interface PlanEdit {
  k: number; branch: string; type: EditType; target: { kind: string; id: number; claim: number; citation: number };
  citation: { path: string; start: number; end: number }; params: Record<string, unknown>; expected: Freshness; precondition: boolean;
}
interface PlanFile {
  s0: string; seed: number; per_type: number; warnings: string[]; sampled_claims: number; edits: PlanEdit[];
  pool: Record<string, number> & { excluded: Record<string, number>; eligible_by_type: Record<EditType, number> };
}
interface ResultsFile {
  complete: boolean; t12: string; bugs: number[]; precondition_failed: number[];
  edits: (PlanEdit & { got: Freshness; exact: boolean; claim_status: string; edit_sha: string; same_path_siblings: number })[];
  metrics: Record<string, unknown> & { distinct_claims: number; claim_level: Record<string, unknown> };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cha-freshness-test-'));
  base = join(dir, 'base.sqlite');
  stubGemini();
  const r = await cha(['index', '--repo', CONTENT, '--sha', P, '--visibility', 'public', '--db', base, '--json'], LIVE);
  vi.unstubAllGlobals();
  expect(r.code, r.err).toBe(0);
  snap = withDb(base, (db) => db.prepare('SELECT * FROM repos').get() as unknown as RepoRow);
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

describe('score(): 05:535\'s metrics on hand-computed rows (05 section 4.7)', () => {
  const VALID: Freshness = { status: 'valid' };
  const moved = (new_start: number, new_end: number): Freshness => ({ status: 'moved', new_start, new_end });
  const span = (occurrences: number): Freshness => ({ status: 'stale', reason: 'span_changed', occurrences });
  const DELETED: Freshness = { status: 'stale', reason: 'file_deleted' };
  const row = (k: number, type: EditType, expected: Freshness, got: Freshness) => ({ k, type, expected, got });

  it('5 expected stale: TP 4 (one wrong reason, one wrong count), FN 1; FP 1; TN 5 (one wrong range, one valid read as moved)', () => {
    const rows = [
      row(1, 'delete', DELETED, DELETED), // TP
      row(2, 'rename', { status: 'stale', reason: 'file_moved', new_path: 'b.java' }, DELETED), // TP, wrong reason
      row(3, 'edit_inside_quote', span(0), span(0)), // TP
      row(4, 'edit_inside_quote', span(0), VALID), // FN
      row(5, 'edit_elsewhere', VALID, span(1)), // FP
      row(6, 'insert_above', moved(5, 7), moved(5, 7)), // TN
      row(7, 'move_block', moved(20, 22), moved(19, 21)), // TN, wrong range
      row(8, 'edit_cited_outside_quote', VALID, moved(3, 4)), // TN, valid read as moved
      row(9, 'edit_elsewhere', VALID, VALID), // TN
      row(10, 'edit_cited_outside_quote', VALID, VALID), // TN
      row(11, 'edit_inside_quote', span(0), span(2)), // TP, right reason, wrong count: counts for reason accuracy, not exact
    ];
    const m = score(rows);
    expect(m).toMatchObject({ n: 11, tp: 4, fp: 1, fn: 1, tn: 5, precision: 0.8, recall: 0.8, reason_accuracy: 0.75, reason_correct: 3,
      moved_range: { n: 2, correct: 1 }, exact: { n: 11, correct: 5 }, t12: 'missed', bugs: [2, 4, 5, 7, 8, 11] });
    expect(m.by_type).toMatchObject({ edit_inside_quote: { n: 3, exact: 1 }, delete: { n: 1, exact: 1 }, rename: { n: 1, exact: 0 } });
  });

  it('all exact gives 1, 1, 1 and met; no expected positive gives nulls and missed', () => {
    expect(score([row(1, 'delete', DELETED, DELETED), row(2, 'insert_above', moved(2, 3), moved(2, 3))]))
      .toMatchObject({ precision: 1, recall: 1, reason_accuracy: 1, t12: 'met', bugs: [] });
    expect(score([row(1, 'edit_elsewhere', VALID, VALID)])).toMatchObject({ precision: null, recall: null, reason_accuracy: null, t12: 'missed' });
  });
});

// Synthetic files: no git, no secrets, so the redacted lines are the decoded lines.
const BODY = ['package x;', '', 'class A {', '    int a = 1;', '    int b = 2;', '    int c = 3;', '', '    int d = 4;', '    int e = 5;', '}',
  '// tail', 'int last = 9;'];
const cite = (start: number, end: number, quoteStart: number, quoteEnd: number): StoredCitation =>
  ({ path: 'src/A.java', start, end, quoteNorm: norm(BODY.slice(quoteStart - 1, quoteEnd).join('\n')), quoteStart, quoteEnd });
const lf = (lines: string[]) => Buffer.from(`${lines.join('\n')}\n`);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

describe('applyEdit: each content edit gives its expected recheck result by construction (05 4.5 (a) table; no git)', () => {
  const SHAPES = { lf: lf(BODY), crlf: Buffer.from(`${BODY.join('\r\n')}\r\n`), 'bom, no final newline': Buffer.from(`\uFEFF${BODY.join('\n')}`) };
  const CITES = { 'span 4-9, quote 5-6': cite(4, 9, 5, 6), 'the last line': cite(12, 12, 12, 12) };
  const CONTENT_TYPES: readonly EditType[] = EDIT_TYPES.filter((t) => t !== 'rename' && t !== 'delete');
  const cases = Object.entries(SHAPES).flatMap(([shape, bytes]) => Object.entries(CITES).flatMap(([name, c]) =>
    (eligible(c, bytes, BODY, new Set()) as EditType[]).filter((t) => CONTENT_TYPES.includes(t)).map((t) => [shape, name, t, bytes, c] as const)));

  it('the cases cover every content edit type in every shape', () => {
    expect(cases.length).toBe(3 * (5 + 4)); // the last line has no cited line outside its quote
  });

  it.each(cases)('%s, %s: %s', async (shape, _name, type, bytes, c) => {
    const e = applyEdit(bytes, c, BODY, type, 7, 0, mulberry32(3));
    if (e.op.kind !== 'modify') throw new Error(`${type} is not a modify`);
    const edited = e.op.bytes;
    const lines = splitLines(decode(edited));
    expect(await recheckCitation(c, { kind: 'modified' }, () => Promise.resolve(lines))).toEqual(e.expected);
    expect(findQuote(lines, c.quoteNorm).map(([a, b]) => [a + 1, b + 1])).toEqual(e.quoteAt ? [e.quoteAt] : []); // the precondition
    expect(edited.subarray(0, 3).equals(BOM)).toBe(shape.startsWith('bom'));
    expect(new Set(edited.toString('utf8').match(/\r?\n/g))).toEqual(new Set([shape === 'crlf' ? '\r\n' : '\n'])); // no mixed endings
    const mark = (l: string) => l.startsWith('CHA-SYNTHETIC-EDIT 7');
    if (type === 'insert_above') {
      const n = e.params.lines as number;
      expect(lines.filter((l) => !mark(l))).toEqual(BODY);
      expect(lines.slice(c.start - 1, c.start - 1 + n).every(mark)).toBe(true);
    } else if (type === 'move_block') {
      const block = BODY.slice(c.start - 1, c.end);
      const rest = [...BODY.slice(0, c.start - 1), ...BODY.slice(c.end)];
      expect(lines).toEqual(e.params.to === 'end' ? [...rest, ...block] : [...block, ...rest]);
    } else {
      const i = (e.params.line as number) - 1;
      expect(mark(lines[i]!)).toBe(true);
      expect(lines.filter((_, j) => j !== i)).toEqual(BODY.filter((_, j) => j !== i));
    }
  });

  it('a rename alternates a sibling name and a cha_moved/ folder; a delete removes the file', () => {
    const c = cite(4, 9, 5, 6);
    expect([0, 1].map((j) => applyEdit(lf(BODY), c, BODY, 'rename', 1, j, mulberry32(1)))).toEqual([
      { op: { kind: 'rename', newPath: 'src/A_cha_renamed.java' }, params: { new_path: 'src/A_cha_renamed.java' },
        expected: { status: 'stale', reason: 'file_moved', new_path: 'src/A_cha_renamed.java' } },
      { op: { kind: 'rename', newPath: 'cha_moved/src/A.java' }, params: { new_path: 'cha_moved/src/A.java' },
        expected: { status: 'stale', reason: 'file_moved', new_path: 'cha_moved/src/A.java' } },
    ]);
    expect(applyEdit(lf(BODY), c, BODY, 'delete', 1, 0, mulberry32(1)))
      .toEqual({ op: { kind: 'delete' }, params: {}, expected: { status: 'stale', reason: 'file_deleted' } });
  });
});

describe('eligible: only quotes found exactly once at s0, at their recorded lines (05:519); each type\'s own condition', () => {
  const ALL = [...EDIT_TYPES];
  it.each([
    ['a quote found twice', cite(4, 9, 5, 6), [...BODY, '    int b = 2;', '    int c = 3;'], 'not_unique'],
    ['a quote at other lines than recorded', { ...cite(4, 9, 5, 6), quoteStart: 6, quoteEnd: 7 }, BODY, 'inconsistent'],
    ['a span past the end of the file', { ...cite(4, 9, 5, 6), end: 13 }, BODY, 'inconsistent'],
    ['span 4-9, quote 5-6', cite(4, 9, 5, 6), BODY, ALL],
    ['span = quote lines: no cited line outside the quote', cite(5, 6, 5, 6), BODY, ALL.filter((t) => t !== 'edit_cited_outside_quote')],
    ['span = the whole file: nothing to move it past, no line elsewhere', cite(1, 12, 5, 6), BODY, ALL.filter((t) => t !== 'move_block' && t !== 'edit_elsewhere')],
  ] as const)('%s', (_, c, lines, want) => {
    expect(eligible(c, lf([...lines]), [...lines], new Set())).toEqual(want);
  });

  it('a file that is not UTF-8 is left out (a Latin-1 decode could flip with an edit); a taken rename target leaves out rename', () => {
    expect(eligible(cite(4, 9, 5, 6), Buffer.concat([lf(BODY), Buffer.from([0xff, 0x0a])]), [...BODY, '\u00ff'], new Set())).toBe('not_utf8');
    expect(eligible(cite(4, 9, 5, 6), lf(BODY), BODY, new Set(['src/A_cha_renamed.java']))).not.toContain('rename');
  });
});

describe('T12 end to end on a copy of the content fixture (TC-141 (a); 05 4.5 (a))', () => {
  let db: string;
  let packId: number;
  beforeAll(async () => {
    db = copy();
    ({ pack: packId } = await fill(db));
  });

  it('plan samples seeded edits, the student imports them, score rechecks each one: all exact, T12 met; nothing else changes', async () => {
    let fetches = 0;
    noNetwork(() => { fetches++; });
    const clone = scratch('e2e');
    const out = join(dir, 'e2e-out');
    const planned = await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--seed', '7', '--per-type', '2');
    expect(planned.code, planned.err).toBe(0);
    const plan = json<PlanFile>(join(out, 'plan.json'));
    expect(plan.pool).toEqual({ rows: 14, ad_hoc_rows: 1, skipped_rows: 0, claims: 14, citations: 15, unique: 12, eligible: 11, eligible_claims: 11,
      excluded: { not_regular: 0, not_utf8: 0, not_unique: 1, inconsistent: 0 },
      eligible_by_type: { insert_above: 11, move_block: 11, edit_inside_quote: 11, edit_cited_outside_quote: 2, edit_elsewhere: 11, rename: 11, delete: 11 } });
    expect(plan.edits.map((e) => [e.k, e.branch, e.type])).toEqual(EDIT_TYPES.flatMap((t, i) => [2 * i + 1, 2 * i + 2].map((k) =>
      [k, `cha-edit/${String(k).padStart(2, '0')}`, t])));
    expect(plan.edits.some((e) => e.target.kind === 'pack' && e.target.id === packId)).toBe(true); // W1 is one of the two outside-quote cases
    expect(plan.edits.every((e) => e.precondition)).toBe(true);
    expect(plan.warnings).toEqual([expect.stringContaining('11 eligible claims'), expect.stringContaining(`${plan.sampled_claims} distinct claims`)]);
    expect(planned.out).toContain(`git -C "${realpathSync.native(clone)}" fast-import --quiet --date-format=raw < "${join(out, 'edits.fi')}"`);

    importEdits(clone, out);
    const state = () => [gitIn(clone, ['for-each-ref', '--format=%(refname) %(objectname)']), readFileSync(join(clone, '.git', 'config'), 'utf8')];
    const before = state();
    expect(codeOf(await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', join(dir, 'e2e-again')))).toEqual([2, 'edit_branches_exist']);

    const scored = await run('score', '--db', db, '--clone', clone, '--out', out);
    expect(scored.code, scored.err).toBe(0);
    const results = json<ResultsFile>(join(out, 'results.json'));
    expect(results).toMatchObject({ complete: true, t12: 'met', bugs: [], precondition_failed: [] });
    expect(results.metrics).toMatchObject({ n: 14, tp: 6, fp: 0, fn: 0, tn: 8, precision: 1, recall: 1, reason_accuracy: 1,
      moved_range: { n: 4, correct: 4 }, exact: { n: 14, correct: 14 }, distinct_claims: plan.sampled_claims,
      claim_level: { tp: 6, fp: 0, fn: 0, tn: 8, precision: 1, recall: 1, excluded_same_path: 0 } });
    const shape = (f: Freshness) => (f.status === 'stale' ? `stale ${f.reason}` : f.status);
    expect(results.edits.map((e) => [e.type, shape(e.got), e.exact])).toEqual(EDIT_TYPES.flatMap((t) => {
      const want = { insert_above: 'moved', move_block: 'moved', edit_inside_quote: 'stale span_changed', edit_cited_outside_quote: 'valid',
        edit_elsewhere: 'valid', rename: 'stale file_moved', delete: 'stale file_deleted' }[t];
      return [[t, want, true], [t, want, true]];
    }));
    expect(results.edits.filter((e) => e.type === 'insert_above').map((e) => e.got))
      .toEqual(plan.edits.filter((e) => e.type === 'insert_above').map((e) => ({ status: 'moved', new_start: e.citation.start + (e.params.lines as number),
        new_end: e.citation.end + (e.params.lines as number) })));
    expect(scored.out).toContain('T12 (05 4.5 a): precision 1.000 (6/6), recall 1.000 (6/6), reason accuracy 1.000 (6/6): met\n');

    expect(state()).toEqual(before); // score wrote no ref and no config in the scratch clone
    expect(gitIn(CONTENT, ['for-each-ref', 'refs/heads/cha-edit'])).toBe('');
    expect(readdirSync(out).sort()).toEqual(['edits.fi', 'plan.json', 'results.json']);
    expect(query(db, 'SELECT DISTINCT freshness, stale FROM qa_log')).toEqual([{ freshness: null, stale: 0 }]); // the index is never rechecked
    expect(query(db, 'SELECT DISTINCT freshness, stale FROM packs')).toEqual([{ freshness: null, stale: 0 }]);
    expect(fetches).toBe(0);
    vi.unstubAllGlobals();

    // A miss is reported through the same pipeline: one expected value changed in a copy of the plan.
    const wrong = join(dir, 'e2e-wrong');
    mkdirSync(wrong);
    const k = plan.edits.find((e) => e.type === 'delete')!.k;
    writeFileSync(join(wrong, 'plan.json'), JSON.stringify({ ...plan, edits: plan.edits.map((e) => (e.k === k
      ? { ...e, expected: { status: 'stale', reason: 'span_changed', occurrences: 0 } } : e)) }));
    const missed = await run('score', '--db', db, '--clone', clone, '--out', wrong);
    expect(missed.code, missed.err).toBe(0);
    expect(json<ResultsFile>(join(wrong, 'results.json'))).toMatchObject({ t12: 'missed', bugs: [k], metrics: { reason_accuracy: 5 / 6 } });
    expect(missed.out).toContain(`: missed\n`);
  }, 120_000);

  it('the same index, s0, seed and per-type give byte-identical files; another seed samples differently', async () => {
    const clone = scratch('determinism');
    const outs = ['7a', '7b', '8'].map((s) => join(dir, `seed-${s}`));
    for (const [i, out] of outs.entries()) {
      const r = await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--seed', i < 2 ? '7' : '8', '--per-type', '2');
      expect(r.code, r.err).toBe(0);
    }
    const bytes = (out: string) => ['plan.json', 'edits.fi'].map((f) => readFileSync(join(out, f)).toString('base64'));
    expect(bytes(outs[1]!)).toEqual(bytes(outs[0]!));
    const picks = (out: string) => json<PlanFile>(join(out, 'plan.json')).edits.map((e) => [e.target, e.params]);
    expect(picks(outs[2]!)).not.toEqual(picks(outs[0]!));
  });
});

describe('sampling: one citation at a time, a claim with the fewest edits first (05 4.5 (a); 07 CHA-62)', () => {
  it('a claim\'s two citations ranked before another claim\'s: every type takes both claims, never the first one twice', async () => {
    const db = copy();
    const ab = await answer(db, [[A, B]]);
    const c = await answer(db, [[C]]);
    // Seed 5's first three draws, insert_above's sort keys in the candidates' path order (A, C, B), rank A and B before C.
    const r = mulberry32(5);
    const [ra, rc, rb] = [r(), r(), r()];
    expect(rc).toBeGreaterThan(Math.max(ra, rb));
    const out = join(dir, 'sample-out');
    const planned = await run('plan', '--db', db, '--sha', P, '--clone', scratch('sample-clone'), '--out', out, '--seed', '5', '--per-type', '2');
    expect(planned.code, planned.err).toBe(0);
    const plan = json<PlanFile>(join(out, 'plan.json'));
    expect(plan.pool).toMatchObject({ eligible: 3, eligible_claims: 2 });
    expect(plan.sampled_claims).toBe(2);
    for (const t of EDIT_TYPES.filter((x) => x !== 'edit_cited_outside_quote')) { // A, B and C have no cited line outside the quote
      expect(plan.edits.filter((e) => e.type === t).map((e) => e.target.id).sort((x, y) => x - y), t).toEqual([ab, c]);
    }
  });
});

describe('what plan and score never write: the index, and a results.partial.json that is not an earlier one', () => {
  it('the index is opened read only: an answer still in its WAL is read, and the file and its WAL stay byte-identical', async () => {
    const src = copy();
    await answer(src, [[A]]);
    const idx = join(dir, 'wal-left.sqlite');
    const hold = open(src, { create: false }); // while it is open, another connection's close does not checkpoint
    try {
      await answer(src, [[C]]);
      copyFileSync(src, idx);
      copyFileSync(`${src}-wal`, `${idx}-wal`); // as a crash leaves it, or the extension holding the index open
    } finally {
      hold.close();
    }
    const bytes = () => [idx, `${idx}-wal`].map((f) => sha256(readFileSync(f)));
    const before = bytes();
    const clone = scratch('wal-clone');
    const out = join(dir, 'wal-out');
    const planned = await run('plan', '--db', idx, '--sha', P, '--clone', clone, '--out', out, '--per-type', '1');
    expect(planned.code, planned.err).toBe(0);
    expect(json<PlanFile>(join(out, 'plan.json')).pool.rows).toBe(2); // the answer only in the WAL is in the pool
    importEdits(clone, out);
    const scored = await run('score', '--db', idx, '--clone', clone, '--out', out);
    expect(scored.code, scored.err).toBe(0);
    expect(bytes()).toEqual(before); // a read-write close would have checkpointed the WAL into the file and deleted it
  }, 120_000);

  it('a link to the index (hard or symbolic), or --db naming results.partial.json, is refused before scoring; an earlier one is replaced; a failed write keeps the scoring error', async () => {
    const db = copy();
    await fill(db);
    const clone = scratch('partial-clone');
    const out = join(dir, 'partial-out');
    expect((await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--per-type', '1')).code).toBe(0);
    importEdits(clone, out);
    const { kind, id } = json<PlanFile>(join(out, 'plan.json')).edits[0]!.target;
    withDb(db, (d) => d.prepare(`DELETE FROM ${kind === 'pack' ? 'packs' : 'qa_log'} WHERE id = ?`).run(id)); // the recheck stage fails
    const partial = join(out, 'results.partial.json');
    const scoreWith = (file: string) => run('score', '--db', file, '--clone', clone, '--out', out);
    const before = sha256(readFileSync(db));
    linkSync(db, partial);
    expect(codeOf(await scoreWith(db)), 'hard link').toEqual([2, 'file_exists']);
    rmSync(partial);
    let symlinked = true;
    try {
      symlinkSync(db, partial, 'file');
    } catch {
      symlinked = false; // Windows without the symlink privilege: the hard link covers the check
    }
    if (symlinked) {
      expect(codeOf(await scoreWith(db)), 'symlink').toEqual([2, 'file_exists']);
      rmSync(partial);
    }
    copyFileSync(db, partial);
    expect(codeOf(await scoreWith(partial)), '--db naming it').toEqual([2, 'file_exists']);
    expect(sha256(readFileSync(partial))).toBe(before);
    rmSync(partial);
    expect(sha256(readFileSync(db))).toBe(before);
    expect(query(db, 'SELECT count(*) AS n FROM repos')).toEqual([{ n: 1 }]); // still a database
    for (let i = 0; i < 2; i++) expect(codeOf(await scoreWith(db))).toEqual([2, 'plan_mismatch']); // the second replaces the first's file
    expect(json<{ tool: string; complete: boolean }>(partial)).toMatchObject({ tool: 'freshness', complete: false });
    if (process.platform !== 'win32' && process.getuid?.() !== 0) { // a folder it cannot write (POSIX, not root): a warning, the error kept
      const earlier = sha256(readFileSync(partial));
      chmodSync(out, 0o555);
      try {
        const r = await scoreWith(db);
        expect(codeOf(r), r.err).toEqual([2, 'plan_mismatch']);
        expect(r.out).toContain('warning: partial result not written: ');
      } finally {
        chmodSync(out, 0o755);
      }
      expect(sha256(readFileSync(partial))).toBe(earlier);
    }
  }, 120_000);

  it('a ready snapshot at another commit, absent from the scratch clone, stays out of the copy\'s recheck; the index keeps it ready', async () => {
    const db = copy();
    await answer(db, [[A]]);
    const elsewhere = await answer(db, [[C]]);
    withDb(db, (d) => { // PR #94 review: its diff to an edit commit would fail
      const id = d.prepare(`INSERT INTO repos (repo_root, sha, commit_time_ms, visibility, embed_model, embed_dim, embed_prefix_version,
        grammar_versions, status, created_at, updated_at) SELECT repo_root, ?, commit_time_ms, visibility, embed_model, embed_dim,
        embed_prefix_version, grammar_versions, 'ready', created_at, updated_at FROM repos`).run('e'.repeat(40)).lastInsertRowid;
      d.prepare('UPDATE qa_log SET repo_id = ? WHERE id = ?').run(id, elsewhere);
    });
    const clone = scratch('elsewhere-clone');
    const out = join(dir, 'elsewhere-out');
    const planned = await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--per-type', '1');
    expect(planned.code, planned.err).toBe(0);
    importEdits(clone, out);
    const scored = await run('score', '--db', db, '--clone', clone, '--out', out);
    expect(scored.code, scored.err).toBe(0);
    expect(json<ResultsFile>(join(out, 'results.json'))).toMatchObject({ t12: 'met', bugs: [] });
    expect(query(db, 'SELECT status FROM repos ORDER BY id')).toEqual([{ status: 'ready' }, { status: 'ready' }]);
  }, 120_000);
});

describe('the scratch-clone guard and argument checks (TC-141 (b)): exit 2, nothing written', () => {
  let db: string;
  beforeAll(async () => {
    db = copy();
    await fill(db);
  });
  const plan = (clone: string, out: string, file = db, ...extra: string[]) =>
    run('plan', '--db', file, '--sha', P, '--clone', clone, '--out', out, ...extra);
  let outs = 0;
  const freshOut = () => join(dir, `guard-out-${++outs}`);

  it('refuses the indexed working tree itself, and a worktree that shares its refs', async () => {
    let out = freshOut();
    expect(codeOf(await plan(CONTENT, out))).toEqual([2, 'original_tree']);
    expect(existsSync(out)).toBe(false);
    const original = scratch('guard-original');
    const moved = copy();
    withDb(moved, (d) => d.prepare('UPDATE repos SET repo_root = ?').run(original));
    const worktree = join(dir, 'guard-worktree');
    gitIn(original, ['worktree', 'add', '--quiet', '--detach', worktree, P]);
    out = freshOut();
    expect(codeOf(await plan(worktree, out, moved))).toEqual([2, 'shared_git_dir']);
    expect(existsSync(out)).toBe(false);
  });

  it.each([
    ['a remote', '[remote "origin"]\n\turl = https://example.invalid/x.git\n'],
    ['a branch push remote', '[branch "main"]\n\tpushRemote = elsewhere\n'],
    ['an included file', '[include]\n\tpath = more.config\n'],
  ])('refuses a clone whose config has %s', async (_, extra) => {
    const clone = scratch(`guard-config-${++outs}`);
    writeFileSync(join(clone, '.git', 'config'), `${readFileSync(join(clone, '.git', 'config'), 'utf8')}${extra}`);
    const out = freshOut();
    expect(codeOf(await plan(clone, out))).toEqual([2, 'remote_configured']);
    expect(existsSync(out)).toBe(false);
  });

  it('refuses --out inside the scratch clone, the indexed repository or the CHA checkout (edits.fi holds the repository\'s code)', async () => {
    const clone = scratch('guard-out');
    // CONTENT lies inside the CHA checkout too: the message shows which guard fired.
    for (const [out, where] of [[join(clone, 'out'), 'the scratch clone'], [join(CONTENT, 'out'), 'the indexed repository'],
      [join(ROOT, 'eval', 'freshness-test-out'), 'the CHA checkout']] as const) {
      const r = await plan(clone, out);
      expect(codeOf(r), out).toEqual([2, 'bad_argument']);
      expect(r.err, out).toContain(`is inside ${where}:`);
      expect(existsSync(out), out).toBe(false);
    }
  });

  it('refuses a shell whose GIT_DIR, GIT_COMMON_DIR or GIT_OBJECT_DIRECTORY the fast-import step would follow (PR #94 review)', async () => {
    const out = freshOut();
    const e = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const argv = ['plan', '--db', db, '--sha', P, '--clone', scratch('guard-env'), '--out', out];
      expect(await main(argv, process.stdout, { GIT_DIR: CONTENT, GIT_OBJECT_DIRECTORY: '' })).toBe(2);
      expect(String(e.mock.calls[0]?.[0])).toMatch(/^freshness: git_env: Unset GIT_DIR, GIT_OBJECT_DIRECTORY in this shell first/);
    } finally {
      e.mockRestore();
    }
    expect(existsSync(out)).toBe(false);
  });

  it.each([
    ['an unknown subcommand', ['frobnicate'], 'bad_argument'],
    ['plan without --clone', ['plan', '--db', 'x.sqlite', '--sha', P, '--out', 'o'], 'bad_argument'],
    ['an unknown option', ['score', '--db', 'x.sqlite', '--clone', '.', '--out', 'o', '--seed', '1'], 'bad_argument'],
    ['a short sha', ['plan', '--db', 'x.sqlite', '--sha', P.slice(0, 7), '--clone', '.', '--out', 'o'], 'bad_sha'],
    ['a seed that is not an integer', ['plan', '--db', 'x.sqlite', '--sha', P, '--clone', '.', '--out', 'o', '--seed', '1.5'], 'bad_argument'],
    ['a per-type of 0', ['plan', '--db', 'x.sqlite', '--sha', P, '--clone', '.', '--out', 'o', '--per-type', '0'], 'bad_argument'],
  ])('refuses %s', async (_, argv, code) => {
    expect(codeOf(await run(...argv))).toEqual([2, code]);
  });

  it('refuses a missing index, a commit with no ready snapshot, and score without a plan', async () => {
    const clone = scratch('guard-misc');
    expect(codeOf(await plan(clone, freshOut(), join(dir, 'missing.sqlite')))).toEqual([2, 'not_indexed']);
    expect(codeOf(await run('plan', '--db', db, '--sha', CONTENT_COMMIT_1, '--clone', clone, '--out', freshOut()))).toEqual([2, 'no_snapshot']);
    const empty = freshOut();
    mkdirSync(empty);
    expect(codeOf(await run('score', '--db', db, '--clone', clone, '--out', empty))).toEqual([2, 'bad_plan']);
    expect(readdirSync(empty)).toEqual([]);
  });
});

describe('score refuses edits it cannot trust (TC-141 (c)): no recheck, no results.json', () => {
  it('branches imported into the indexed repository, a missing branch, a branch holding other bytes', async () => {
    const db = copy();
    await fill(db);
    // The stream imported into the indexed repository (here a scratch copy standing in for it) instead of the scratch clone.
    const original = scratch('refuse-original');
    const moved = copy();
    await fill(moved);
    withDb(moved, (d) => d.prepare('UPDATE repos SET repo_root = ?').run(original));
    const clone = scratch('refuse-clone');
    const out1 = join(dir, 'refuse-1');
    expect((await run('plan', '--db', moved, '--sha', P, '--clone', clone, '--out', out1, '--per-type', '1')).code).toBe(0);
    importEdits(original, out1);
    expect(codeOf(await run('score', '--db', moved, '--clone', clone, '--out', out1))).toEqual([2, 'edits_in_original']);

    const clone2 = scratch('refuse-clone-2');
    const out2 = join(dir, 'refuse-2');
    expect((await run('plan', '--db', db, '--sha', P, '--clone', clone2, '--out', out2, '--per-type', '1')).code).toBe(0);
    expect(codeOf(await run('score', '--db', db, '--clone', clone2, '--out', out2))).toEqual([2, 'edit_missing']);
    importEdits(clone2, out2);
    const first = json<PlanFile>(join(out2, 'plan.json')).edits[0]!; // insert_above: a modify
    const text = 'tampered\n';
    const when = '1767430800 +0000';
    gitIn(clone2, ['fast-import', '--quiet', '--force', '--date-format=raw'], Buffer.from([`commit refs/heads/${first.branch}`,
      `author T <t@t.invalid> ${when}`, `committer T <t@t.invalid> ${when}`, 'data 2', 'x', `from ${P}`,
      `M 100644 inline ${first.citation.path}`, `data ${text.length}`, text].join('\n')));
    expect(codeOf(await run('score', '--db', db, '--clone', clone2, '--out', out2))).toEqual([2, 'edit_mismatch']);
    expect([existsSync(join(out1, 'results.json')), existsSync(join(out2, 'results.json'))]).toEqual([false, false]);
  }, 120_000);

  it('a malformed row is counted and skipped; a type short of --per-type warns; files are never overwritten; an index changed after plan stops score', async () => {
    const db = copy();
    await fill(db);
    const junk = await answer(db, [[A]]);
    withDb(db, (d) => d.prepare("UPDATE qa_log SET validation = 'not json' WHERE id = ?").run(junk));
    const clone = scratch('refuse-changed');
    const out = join(dir, 'refuse-changed-out');
    const planned = await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--per-type', '3');
    expect(planned.code, planned.err).toBe(0);
    const plan = json<PlanFile>(join(out, 'plan.json'));
    expect(plan.pool).toMatchObject({ rows: 15, skipped_rows: 1, unique: 12 });
    expect(plan.warnings).toContain('edit_cited_outside_quote: 2 eligible citations, fewer than --per-type 3');
    expect(codeOf(await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out))).toEqual([2, 'file_exists']);
    importEdits(clone, out);
    const { kind, id } = plan.edits[0]!.target;
    withDb(db, (d) => d.prepare(`DELETE FROM ${kind === 'pack' ? 'packs' : 'qa_log'} WHERE id = ?`).run(id));
    expect(codeOf(await run('score', '--db', db, '--clone', clone, '--out', out))).toEqual([2, 'plan_mismatch']);
    expect(existsSync(join(out, 'results.json'))).toBe(false);
    expect(json<{ complete: boolean; edits: unknown[] }>(join(out, 'results.partial.json'))).toMatchObject({ complete: false, edits: [] });
  }, 120_000);
});

describe('an indexed folder that is gone, and a claim with another citation in the target\'s file', () => {
  it('plan and score say only the path check applies (spec 3.4); same-file siblings stay out of the claim-level matrix (05:521)', async () => {
    const db = copy();
    await answer(db, [[I, X]]); // X's quote is also inside line 100: any content edit of the file makes X stale, so the claim
    const gone = join(dir, 'gone-original');
    withDb(db, (d) => d.prepare('UPDATE repos SET repo_root = ?').run(gone));
    const clone = scratch('gone-clone');
    const out = join(dir, 'gone-out');
    const warning = `warning: the indexed repository ${gone} is not a git work tree here: only the path check guards it`;
    const planned = await run('plan', '--db', db, '--sha', P, '--clone', clone, '--out', out, '--per-type', '1');
    expect(planned.code, planned.err).toBe(0);
    expect(planned.out).toContain(warning);
    importEdits(clone, out);
    const scored = await run('score', '--db', db, '--clone', clone, '--out', out);
    expect(scored.code, scored.err).toBe(0);
    expect(scored.out).toContain(warning);
    const results = json<ResultsFile>(join(out, 'results.json'));
    expect(results).toMatchObject({ t12: 'met', bugs: [] }); // every target citation exact
    const n = results.edits.length;
    expect(results.metrics.claim_level).toEqual({ tp: 0, fp: 0, fn: 0, tn: 0, precision: null, recall: null, excluded_same_path: n });
    expect(results.edits.map((e) => e.same_path_siblings)).toEqual(Array(n).fill(1));
  }, 120_000);
});
