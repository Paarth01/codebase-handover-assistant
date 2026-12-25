// Handover packs and open questions (CHA-38, CHA-39, CHA-40; FR-27 to FR-30, SEC-03, SEC-05, SEC-06, SEC-11, SEC-12; Week 5
// design G4/G5). The content and history fixtures are indexed once, in-process through `cha index`, against the harness fetch
// stub (SYNTHETIC vectors, SCRIPTED generations, never real Gemini output) with a fake key; each test works on its own copy of
// the database file. No network, no real key.
import * as cp from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { riskReport, type FileRisk, type RiskReport } from '../../src/core/analysis.js';
import type { AskResult } from '../../src/core/answer.js';
import { parseConfig, settingsFromEnv } from '../../src/core/config.js';
import { configure } from '../../src/core/llm.js';
import {
  approve, DRAFT_BANNER, DRAFT_PREFIX, exportReviewed, generate, listPacks, listQuestions, packFile, packFileName, packsDir,
  questionCounts, renderPack, riskQuestion, setQuestion, showPack, summaryQuestion, TRANSITIONS, type QuestionView,
} from '../../src/core/pack.js';
import { policyFor } from '../../src/core/redact.js';
import { getSnapshot, insertPack, insertQaLog, insertQuestions, open, type Database, type NewQuestion } from '../../src/core/store.js';
import { asCitation, checkCitation, okClaims, snapshotSource } from '../../src/core/validator.js';
import { HEADS } from '../fixtures/heads.mjs';
import { allText, cha, claimOn, CONTENT, fakeKey, leakedRuns, planted, query, quotable, stubGemini, type GeminiCall } from './harness.mjs';

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const gitCalls = () => vi.mocked(cp.execFile).mock.calls.length + vi.mocked(cp.spawn).mock.calls.length;

const P = HEADS.content;
const KEY = fakeKey();
const JAVA = 'src/main/java/org/fixture';
const OWNER = `${JAVA}/owner/OwnerController.java`;
const SECRETS = `${JAVA}/secrets/SecretsHolder.java`;
const HISTORY = resolve('.fixtures/history');
const PACK_FILE = /^[A-Za-z0-9._-]+-v[0-9]+\.md$/; // store.ts purgePaths: Purge refuses a pack folder holding any other name
const DATE = '\\d{4}-\\d{2}-\\d{2}';
const porcelain = () => cp.execFileSync('git', ['--no-optional-locks', '-C', CONTENT, 'status', '--porcelain'], { encoding: 'utf8' });

let dir: string;
let work: string;
const ENV = () => ({
  CHA_SALT: 'pack-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2',
  CHA_EMBEDDING_DIMENSION: '64', CHA_CASSETTE_DIR: join(dir, 'cassettes'),
});
const LIVE = () => ({ ...ENV(), CHA_LLM_MODE: 'live', GEMINI_API_KEY: KEY });

let calls: GeminiCall[] = [];
const generations = () => calls.filter((c) => c.op === 'generate').length;
const answering = (prompt: string): unknown =>
  ({ not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'It serves the module\'s requests.')] });
let script: (prompt: string) => unknown = answering;
const stub = (fail?: (c: GeminiCall) => Response | undefined) =>
  stubGemini({ onCall: (c) => calls.push(c), generate: (p) => JSON.stringify(script(p)), fail });

const base = { content: '', history: '' };
const indexInto = (db: string, repo: string, sha: string, moduleRoot: string, extra: string[] = []) =>
  cha(['index', '--repo', repo, '--sha', sha, '--visibility', 'public', '--db', db, '--module-root', moduleRoot, '--json', ...extra], LIVE());

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cha-pack-'));
  stub();
  base.content = join(dir, 'content.sqlite');
  base.history = join(dir, 'history.sqlite');
  for (const r of [await indexInto(base.content, CONTENT, P, JAVA), await indexInto(base.history, HISTORY, HEADS.history, 'src')]) {
    if (r.code !== 0) throw new Error(`index failed: ${r.err}`);
  }
  vi.unstubAllGlobals();
}, 240_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(() => {
  work = mkdtempSync(join(dir, 'w-'));
  calls = [];
  script = answering;
  stub();
  vi.mocked(cp.execFile).mockClear();
  vi.mocked(cp.spawn).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

/** A copy of an indexed database in this test's own folder. */
const copy = (from: string, to = join(work, 'p.sqlite')) => {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
  return to;
};
const pack = (db: string, args: string[]) => cha(['pack', ...args, '--db', db, '--json'], LIVE());
const withDb = <T,>(db: string, fn: (d: Database) => T): T => {
  const d = open(db, { create: false });
  try { return fn(d); } finally { d.close(); }
};

// TC-58: closed schemas for every `cha pack` JSON output; no completion or sign-off key anywhere (FR-29).
const ID = { type: 'integer', minimum: 1 };
const COUNT = { type: 'integer', minimum: 0 };
const TEXT = { type: 'string', minLength: 1 };
const orNull = (s: object) => ({ anyOf: [{ type: 'null' }, s] });
const closed = (properties: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const STATUSES = ['open', 'answered', 'escalated', 'dropped'] as const;
const PACK_VIEW = closed({
  id: ID, module: TEXT, version: ID, status: { enum: ['draft', 'reviewed', 'superseded'] },
  snapshot: closed({ id: ID, sha: { type: 'string', pattern: '^[0-9a-f]{40}$' } }), qa_id: orNull(ID), created_at: COUNT,
  reviewer_role: orNull(TEXT), reviewed_at: orNull(COUNT),
});
const COUNTS = closed({ module: TEXT, open: COUNT, answered: COUNT, escalated: COUNT, dropped: COUNT });
const QUESTION_VIEW = closed({
  id: ID, module: TEXT, source: { enum: ['refusal', 'risk'] }, risk_kind: orNull({ enum: ['inactive_island', 'no_clear_author', 'island', 'hotspot'] }),
  priority: { type: 'integer', minimum: 1, maximum: 5 }, question: TEXT, files: { type: 'array', items: TEXT }, status: { enum: STATUSES },
  answer_text: orNull(TEXT), answerer_role: orNull(TEXT), status_changed_at: orNull(COUNT), created_at: COUNT,
});
const SCHEMAS = {
  generate: closed({
    pack: PACK_VIEW, file: TEXT, summary: closed({ qa_id: ID, refused: { type: 'boolean' }, refusal_reason: orNull(TEXT), claims: COUNT, unsupported: COUNT }),
    questions: closed({ created: COUNT, counts: COUNTS }),
  }),
  show: closed({ pack: PACK_VIEW, markdown: TEXT, reviewed_markdown: orNull(TEXT) }),
  approve: closed({ pack: PACK_VIEW, superseded: { type: 'array', items: ID } }),
  export: closed({ pack: PACK_VIEW, out: TEXT }),
  questions: closed({ questions: { type: 'array', items: QUESTION_VIEW }, counts: { type: 'array', items: COUNTS } }),
  question: closed({ question: QUESTION_VIEW, counts: COUNTS }),
};
const ajv = new Ajv({ allErrors: true });
const validators = Object.fromEntries(Object.entries(SCHEMAS).map(([k, s]) => [k, ajv.compile(s)]));
const SIGN_OFF = /complet|sign.?off|kt.?done|approved_all/i;
const keys = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(keys)
  : v !== null && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);

interface PackView { id: number; module: string; version: number; status: string; snapshot: { id: number; sha: string }; qa_id: number | null; reviewer_role: string | null; reviewed_at: number | null }
interface Counts { module: string; open: number; answered: number; escalated: number; dropped: number }
interface Out {
  generate: { pack: PackView; file: string; summary: { qa_id: number; refused: boolean; refusal_reason: string | null; claims: number; unsupported: number }; questions: { created: number; counts: Counts } };
  show: { pack: PackView; markdown: string; reviewed_markdown: string | null };
  approve: { pack: PackView; superseded: number[] };
  export: { pack: PackView; out: string };
  questions: { questions: QuestionView[]; counts: Counts[] };
  question: { question: QuestionView; counts: Counts };
}
/** Exit 0 and one JSON line that validates against its closed schema, with no sign-off key (TC-58). */
function ok<K extends keyof Out>(kind: K, r: { code: number; out: string; err: string }): Out[K] {
  expect(r.code, r.err).toBe(0);
  expect(r.out.split('\n')).toEqual([expect.stringMatching(/^\{.*\}$/), '']);
  const value = JSON.parse(r.out) as unknown;
  expect(validators[kind]!(value), ajv.errorsText(validators[kind]!.errors)).toBe(true);
  expect(keys(value).filter((k) => SIGN_OFF.test(k))).toEqual([]);
  return value as Out[K];
}
function fails(r: { code: number; out: string }, code: string, exit: number): string {
  expect(r.code).toBe(exit);
  const { error } = JSON.parse(r.out) as { error: { code: string; message: string } };
  expect(error.code).toBe(code);
  return error.message;
}
const questionsOf = async (db: string, module?: string) => ok('questions', await pack(db, ['--questions', ...(module ? ['--module', module] : [])]));
const packRows = (db: string) => query<{ id: number; repo_id: number; module: string; version: number; status: string; markdown: string; reviewed_markdown: string | null;
  reviewer_role: string | null; reviewed_at: number | null; claims: string; qa_id: number | null }>(db, 'SELECT * FROM packs ORDER BY id');
const qaCount = (db: string) => query<{ n: number }>(db, 'SELECT count(*) AS n FROM qa_log')[0]!.n;

describe('cha pack --module: the handover pack generator (CHA-38; FR-27, SEC-03, SEC-05, SEC-11)', () => {
  it('TC-54: one draft v1 in <db>.packs: DRAFT banner, four sections, claims that pass the validator again, excerpts as the redacted lines at P', async () => {
    const db = copy(base.content);
    const before = porcelain();
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    expect(g).toMatchObject({ pack: { id: 1, module: 'owner', version: 1, status: 'draft', snapshot: { id: 1, sha: P }, reviewer_role: null },
      summary: { refused: false, refusal_reason: null, claims: 1, unsupported: 0 } });
    expect(generations()).toBe(1);
    expect(g.file).toBe(packFile(db, 'owner', 1));
    expect(dirname(g.file)).toBe(db.replace(/\.sqlite$/, '.packs'));
    expect(basename(g.file)).toMatch(PACK_FILE);
    const text = readFileSync(g.file, 'utf8');
    expect(text.split('\n')[0]).toMatch(new RegExp(`^> \\*\\*DRAFT\\. Not reviewed\\. Do not share\\.\\*\\* Generated by CHA at commit \`${P}\` on ${DATE}\\. Pack v1 for module owner\\.$`));
    expect(text.startsWith(DRAFT_BANNER) && DRAFT_BANNER.startsWith(DRAFT_PREFIX)).toBe(true);
    for (const h of ['# Handover pack: owner', '## Summary (verified citations)', '## Dependencies', '## Knowledge risk', '## Open questions for the outgoing team']) {
      expect(text).toContain(`\n${h}\n`);
    }
    expect(text).toContain('Not computed: the import dependency map (FR-09, CHA-36) is not built in this version.');
    expect(text).toContain('### Modules');
    const [row] = packRows(db);
    expect(row).toMatchObject({ status: 'draft', markdown: text, reviewed_markdown: null, qa_id: g.summary.qa_id });
    const [qa] = query<{ mode: string; retrieved: string; output: string; validation: string }>(db, 'SELECT * FROM qa_log WHERE id = ?', g.summary.qa_id);
    expect(qa!.mode).toBe('pack'); // never an Ask-view answer (shownAnswer, study_analysis count mode cha only)
    const retrieved = (JSON.parse(qa!.retrieved) as { path: string }[]).map((r) => r.path);
    expect(retrieved.length).toBeGreaterThan(0);
    expect(new Set(retrieved)).toEqual(new Set([OWNER])); // P5: only module owner's files
    const claims = JSON.parse(row!.claims) as unknown[];
    expect(claims).toEqual((JSON.parse(qa!.validation) as { ok: boolean }[]).filter((c) => c.ok)); // the ok validation entries (G2)
    const d = open(db, { create: false });
    try {
      const src = snapshotSource(d, getSnapshot(d, 1));
      const stored = okClaims(claims)!; // the recheck's reader (G2) accepts packs.claims as stored
      expect(stored).toHaveLength(1);
      for (const x of stored.flat()) expect((await checkCitation(asCitation(x), src, null)).reason).toBe('ok'); // the validator again
      for (const c of (JSON.parse(qa!.output) as AskResult).claims) {
        for (const x of c.citations) {
          expect(x.excerpt).toEqual((await src.lines(x.path)).slice(x.start_line - 1, x.end_line));
          expect(text).toContain(`\n${x.excerpt.join('\n')}\n`);
        }
      }
    } finally {
      d.close();
    }
    expect(porcelain()).toBe(before); // the working tree is never written (SEC-11)
  });

  it('TC-55: no surviving claim gives "No verified summary at commit <P>" and one refusal question; regenerating adds none (P3)', async () => {
    const db = copy(base.content);
    script = (prompt) => ({ not_found: false, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'Invented.', 'a quote that is nowhere in the file')] });
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    expect(g.summary).toMatchObject({ refused: true, refusal_reason: 'no_valid_claims', claims: 0 });
    const text = readFileSync(g.file, 'utf8');
    expect(text).toContain(`No verified summary at commit \`${P}\` (no\\_valid\\_claims). The question is listed under Open questions.`);
    expect(text).not.toContain('Unsupported claims');
    expect(JSON.parse(packRows(db)[0]!.claims)).toEqual([]);
    const refusals = () => questionsOf(db, 'owner').then((q) => q.questions.filter((x) => x.source === 'refusal'));
    expect(await refusals()).toEqual([expect.objectContaining({
      module: 'owner', priority: 3, status: 'open', risk_kind: null,
      question: `CHA could not answer "${summaryQuestion('owner')}" from the code at ${P.slice(0, 7)}. Where is this handled, or does it live outside this repository?`,
    })]);
    const again = ok('generate', await pack(db, ['--module', 'owner']));
    expect(again).toMatchObject({ pack: { id: 2, version: 2 }, questions: { created: 0 } });
    expect(await refusals()).toHaveLength(1);
  });

  it('TC-55 (model_not_found): a refused summary stores no claims, even a valid one, so the recheck lists none for the pack (FR-31)', async () => {
    const db = copy(base.content);
    script = (prompt) => ({ not_found: true, unanswered_aspects: [], claims: [claimOn(quotable(prompt)[0]!, 'It serves the module\'s requests.')] });
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    expect(g.summary).toMatchObject({ refused: true, refusal_reason: 'model_not_found', claims: 0 });
    const [qa] = query<{ validation: string }>(db, 'SELECT validation FROM qa_log WHERE id = ?', g.summary.qa_id);
    expect((JSON.parse(qa!.validation) as { ok: boolean }[]).filter((c) => c.ok)).toHaveLength(1); // a valid claim inside the refusal
    expect(JSON.parse(packRows(db)[0]!.claims)).toEqual([]);
    const r = await cha(['recheck', '--db', db, '--sha', P, '--json'], {});
    expect(r.code, r.err).toBe(0);
    expect((JSON.parse(r.out) as { packs: unknown[] }).packs).toEqual([expect.objectContaining({ pack_id: g.pack.id, claims: [] })]);
  });

  it('a module with no questions gets zero-filled counts; (root) gets a PACK_FILE name', async () => {
    const db = copy(base.content);
    const g = ok('generate', await pack(db, ['--module', '(root)']));
    expect(g.questions).toEqual({ created: 0, counts: { module: '(root)', open: 0, answered: 0, escalated: 0, dropped: 0 } });
    expect(basename(g.file)).toMatch(/^_root_-[0-9a-f]{8}-v1\.md$/);
    const text = readFileSync(g.file, 'utf8');
    expect(text).toContain('# Handover pack: \\(root\\)');
    expect(text).toContain('No open questions for this module.');
    expect(text).toContain('Counts: open 0, answered 0, escalated 0, dropped 0. CHA does not decide whether KT is complete.');
  });

  it('prints the result as text without --json', async () => {
    const db = copy(base.content);
    const r = await cha(['pack', '--module', 'owner', '--db', db], LIVE());
    expect(r.code, r.err).toBe(0);
    expect(r.out).toMatch(new RegExp(`^pack 1 v1 draft for module owner at ${P.slice(0, 7)}\nfile .*-v1\\.md\nsummary: 1 verified claims, 0 unsupported\n`
      + 'open questions in owner: open 1, answered 0, escalated 0, dropped 0 \\(1 new\\)\n$'));
    expect(r.err).toContain('cha: notice:'); // the egress notice before the model call (SEC-16c)
    script = () => ({ not_found: true, claims: [], unanswered_aspects: [] });
    const refused = await cha(['pack', '--module', 'owner', '--db', db], LIVE());
    expect(refused.out).toContain('summary: refused (model_not_found)\n');
  });

  it('TC-77 (pack part): a claim on SecretsHolder.java shows placeholders; no planted value in the pack; a stored refusal\'s typed secret is redacted in its question', async () => {
    const db = copy(base.content);
    const secret = planted().find((v) => !v.includes('\n') && v.length < 200)!;
    withDb(db, (d) => insertQaLog(d, refusalRow(`Where is ${secret} or oncall-team@corp.invalid used?`, [SECRETS])));
    script = () => ({ not_found: false, unanswered_aspects: [], claims: [
      { text: 'It holds the Slack token.', citations: [{ path: SECRETS, start_line: 4, end_line: 5, quote: 'static final String SLACK_TOKEN' }] }] });
    const g = ok('generate', await pack(db, ['--module', 'secrets']));
    expect(g.summary).toMatchObject({ refused: false, claims: 1 });
    const text = readFileSync(g.file, 'utf8');
    expect(text).toContain('[REDACTED:');
    for (const value of planted()) expect(leakedRuns(value, text), value.slice(0, 12)).toEqual([]);
    expect(text).not.toContain('oncall-team@corp.invalid');
    const [q] = (await questionsOf(db, 'secrets')).questions.filter((x) => x.source === 'refusal');
    expect(q!.question).toContain('[REDACTED:');
    expect(leakedRuns(secret, q!.question)).toEqual([]);
    expect(q!.files).toEqual([SECRETS]);
  });

  it('TC-88 / TC-89 (pack part): names appear only in contact contexts; no e-mail in the pack or in --questions --json', async () => {
    const db = copy(base.history);
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    const text = readFileSync(g.file, 'utf8');
    const names = ['Avery Lane', 'A. Lane', 'Blake Moss', 'Casey Hart', 'Asha Rao', 'Asha Rae', 'dependabot', 'Robin Vale'];
    const contact = (line: string) => /^\| src\//.test(line) || /^\| \d+ \|/.test(line) || line.startsWith('Excluded identities (bots):')
      || line.startsWith('- Possible unmerged aliases:') || line.includes('People to consult:');
    const named = text.split('\n').filter((line) => names.some((n) => line.includes(n)));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((line) => !contact(line))).toEqual([]);
    expect(text).not.toMatch(/@fixture\.invalid/);
    const r = await pack(db, ['--questions']);
    expect(r.out).not.toContain('@');
  });

  it('TC-70 (pack fields): an unknown module exits 2 with no qa_log row, no git process and no request', async () => {
    const db = copy(base.content);
    fails(await pack(db, ['--module', 'nope']), 'unknown_module', 2);
    expect([qaCount(db), gitCalls(), calls.length, existsSync(packsDir(db))]).toEqual([0, 0, 0, false]);
  });

  it('P11: a packs folder inside the repository working tree is refused before any git process, request or row', async () => {
    const repo = join(work, 'repo');
    const db = copy(base.content, join(repo, 'inside.sqlite'));
    const d = open(db, { create: false });
    d.prepare('UPDATE repos SET repo_root = ?').run(realpathSync.native(repo));
    d.close();
    expect(fails(await pack(db, ['--module', 'owner']), 'bad_argument', 2)).toContain('working tree');
    expect([qaCount(db), gitCalls(), calls.length, existsSync(packsDir(db))]).toEqual([0, 0, 0, false]);
  });

  it('P13: a stale file holding the new version\'s name is never overwritten: exit 1 pack_file_exists, the draft row stays', async () => {
    const db = copy(base.content);
    mkdirSync(packsDir(db));
    writeFileSync(packFile(db, 'owner', 1), 'stale bytes');
    expect(fails(await pack(db, ['--module', 'owner']), 'pack_file_exists', 1)).toContain('cha pack --show 1');
    expect(readFileSync(packFile(db, 'owner', 1), 'utf8')).toBe('stale bytes');
    expect(packRows(db)).toEqual([expect.objectContaining({ id: 1, version: 1, status: 'draft' })]);
    expect(ok('show', await pack(db, ['--show', '1'])).markdown).toMatch(/^> \*\*DRAFT\./);
  });

  it('P13: any other write failure names the stored pack and cha pack --show', async () => {
    const db = copy(base.content);
    writeFileSync(packsDir(db), 'a file where the folder goes');
    expect(fails(await pack(db, ['--module', 'owner']), 'pack_write_failed', 1)).toContain('cha pack --show 1');
    expect(packRows(db)).toHaveLength(1);
  });

  it('a module with no chunk refuses no_context with no model call, adds its forced question and still writes the pack', async () => {
    const db = join(work, 'prefix.sqlite');
    expect((await indexInto(db, CONTENT, P, JAVA, ['--index-prefix', `${JAVA}/owner`])).code).toBe(0);
    calls = [];
    const g = ok('generate', await pack(db, ['--module', 'secrets']));
    expect(g.summary).toMatchObject({ refused: true, refusal_reason: 'no_context' });
    expect(calls).toEqual([]); // no embedding and no generation call
    const refusal = (await questionsOf(db, 'secrets')).questions.find((q) => q.source === 'refusal');
    expect(refusal).toMatchObject({ files: [], status: 'open' });
    expect(readFileSync(g.file, 'utf8')).toContain('(no\\_context)');
  });

  it('TC-85 (pack part): cha purge --yes removes the packs folder with its generated file', async () => {
    const db = copy(base.content);
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    expect(existsSync(g.file)).toBe(true);
    const r = await cha(['purge', '--db', db, '--yes', '--json'], LIVE());
    expect(r.code, r.err).toBe(0);
    expect((JSON.parse(r.out) as { removed: string[] }).removed).toContain(packsDir(db));
    expect([existsSync(packsDir(db)), existsSync(db)]).toEqual([false, false]);
  });

  it('TC-129 (pack part): in record mode neither the key nor its header name reaches any file under the folder', async () => {
    const folder = mkdtempSync(join(work, 'rec-'));
    const db = copy(base.content, join(folder, 'rec.sqlite'));
    const key = fakeKey();
    const r = await cha(['pack', '--module', 'owner', '--db', db, '--json'],
      { ...ENV(), CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: join(folder, 'cassettes'), GEMINI_API_KEY: key });
    expect(r.code, r.err).toBe(0);
    expect(readdirSync(join(folder, 'cassettes')).length).toBeGreaterThan(0);
    expect(existsSync(packsDir(db))).toBe(true);
    const all = allText(folder);
    expect(all.includes(key)).toBe(false);
    expect(all.toLowerCase().includes('x-goog-api-key')).toBe(false);
  });
});

describe('generate in core: cancel and provider errors write no pack (CHA-38)', () => {
  const run = async (db: string, signal?: AbortSignal) => {
    const config = parseConfig(settingsFromEnv(LIVE()));
    configure(config, KEY, 'live', join(dir, 'cassettes'));
    const d = open(db, { create: false });
    try {
      return await generate(d, getSnapshot(d, 1), 'owner', { dbFile: db, config, policy: policyFor(config, 'public'), signal });
    } finally {
      d.close();
    }
  };
  const lastError = (db: string) => query<{ error: string | null }>(db, 'SELECT error FROM qa_log ORDER BY id DESC LIMIT 1')[0]?.error;

  it('an aborted signal: cancelled, the qa_log row records it, no pack row or file', async () => {
    const db = copy(base.content);
    const ac = new AbortController();
    ac.abort();
    await expect(run(db, ac.signal)).rejects.toMatchObject({ code: 'cancelled' });
    expect([packRows(db).length, lastError(db), existsSync(packsDir(db))]).toEqual([0, 'cancelled', false]);
  });

  it('a Cancel arriving while the model answers: the answer is logged, no pack is written', async () => {
    const db = copy(base.content);
    const ac = new AbortController();
    script = (prompt) => { ac.abort(); return answering(prompt); };
    await expect(run(db, ac.signal)).rejects.toMatchObject({ code: 'cancelled' });
    expect([packRows(db).length, lastError(db), qaCount(db)]).toEqual([0, null, 1]);
  });

  it('a provider error propagates; the qa_log row records it, no pack row', async () => {
    const db = copy(base.content);
    vi.unstubAllGlobals();
    stub((c) => (c.op === 'generate' ? Response.json({ error: { code: 400, message: 'scripted', status: 'INVALID_ARGUMENT' } }, { status: 400 }) : undefined));
    await expect(run(db)).rejects.toMatchObject({ code: 'provider_error' });
    expect([packRows(db).length, lastError(db)]).toEqual([0, 'provider_error']);
  });

  it('returns the stored pack, its file, the summary and the module\'s counts', async () => {
    const db = copy(base.content);
    const g = await run(db);
    expect(g).toMatchObject({ pack: { id: 1, version: 1, status: 'draft', snapshot: { id: 1, sha: P } }, file: packFile(db, 'owner', 1),
      summary: { refused: false }, questionsCreated: 1, counts: { module: 'owner', open: 1 } });
  });
});

/** A refused `cha ask` row as answer.ts logs it, with the given typed question and leads. */
function refusalRow(question: string, leads: string[], extra: Partial<Parameters<typeof insertQaLog>[1]> = {}): Parameters<typeof insertQaLog>[1] {
  return {
    repo_id: 1, created_at: 1, mode: 'cha', eval_run: null, repetition: 1, question, retrieved: [], sent_chunk_ids: [], dropped_chunk_ids: [],
    prompt: null, redactions: {}, raw_responses: [], validation: [], refused: 1, refusal_reason: 'model_not_found', error: null,
    output: { refused: true, claims: [], unsupported: [], refusal: { reason: 'model_not_found', message: 'Not found.', leads }, notice: '' },
    provider: 'gemini', gen_model: 'g', embed_model: 'gemini-embedding-2', tokens_in: null, tokens_out: null, latency_ms: {}, ...extra,
  };
}

describe('open questions (CHA-39; FR-28, FR-29, SEC-12)', () => {
  it('TC-56 (a): 2 refusals, 3 islands and 1 no-clear-author file give 6 questions with 1 model call (the summary); regenerating creates none and resets nothing', async () => {
    const db = copy(base.history);
    withDb(db, (d) => {
      insertQaLog(d, refusalRow('Who validates an owner?', ['src/owner/OwnerService.java']));
      insertQaLog(d, refusalRow('Where are   vet schedules  kept?', ['src/vet/VetSchedule.java', 'src/owner/OwnerMapper.java']));
      insertQaLog(d, refusalRow('WHERE ARE VET SCHEDULES KEPT?', ['src/owner/OwnerMapper.java'])); // the same question re-asked: no second one (P3)
      insertQaLog(d, refusalRow('An evaluation question?', ['src/owner/OwnerService.java'], { eval_run: 'run-1' })); // evaluation rows never count
      insertQaLog(d, refusalRow('An error row?', ['src/owner/OwnerService.java'], { output: null, refused: 0, refusal_reason: null, error: 'provider_error' }));
    });
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    expect(generations()).toBe(1);
    expect(g.questions).toEqual({ created: 6, counts: { module: 'owner', open: 6, answered: 0, escalated: 0, dropped: 0 } });
    const { questions } = await questionsOf(db, 'owner');
    expect(questions.map((q) => [q.priority, q.source, q.risk_kind, q.files])).toEqual([
      [2, 'risk', 'no_clear_author', ['src/owner/OwnerDefaults.java']],
      [3, 'refusal', null, ['src/owner/OwnerService.java']],
      [3, 'refusal', null, ['src/vet/VetSchedule.java', 'src/owner/OwnerMapper.java']],
      [4, 'risk', 'island', ['src/owner/OwnerMapper.java']],
      [4, 'risk', 'island', ['src/owner/OwnerService.java']],
      [4, 'risk', 'island', ['src/owner/OwnerValidator.java']],
    ]); // priority, then path, then creation order
    expect(questions[0]!.question).toBe('No developer has clear authorship of src/owner/OwnerDefaults.java. Who owns it today, and is it still used?');
    expect(questions[3]!.question).toBe('src/owner/OwnerMapper.java is known mainly by Avery Lane. What are its known pitfalls, and who else can review changes?');
    expect(questions[1]!.question).toBe(`CHA could not answer "Who validates an owner?" from the code at ${HEADS.history.slice(0, 7)}. `
      + 'Where is this handled, or does it live outside this repository?');
    expect(questions.some((q) => q.risk_kind === 'hotspot')).toBe(false); // ranked (CHA-37), but no history file has 10 revisions (at most 6)
    // The pack's table: priority first, then hotspot rank within a priority (04 3.12.3): the no-clear-author file (2), the two
    // refusals (3), then the islands (4) as OwnerValidator 1, OwnerService 2, OwnerMapper 3; --questions keeps path order.
    const rows = readFileSync(g.file, 'utf8').split('\n').filter((l) => / \| (risk: [\w\\]+|refusal) \| open \|$/.test(l))
      .map((l) => l.split(' | ').slice(2, 4).join(' ')); // the kind is Markdown-escaped in the table (no\_clear\_author)
    expect(rows).toEqual(['src/owner/OwnerDefaults.java risk: no\\_clear\\_author', 'src/owner/OwnerService.java refusal',
      'src/vet/VetSchedule.java, src/owner/OwnerMapper.java refusal', 'src/owner/OwnerValidator.java risk: island',
      'src/owner/OwnerService.java risk: island', 'src/owner/OwnerMapper.java risk: island']);
    const answered = ok('question', await pack(db, ['--question', String(questions[4]!.id), '--set', 'answered', '--text', 'Ask Blake.', '--role', 'KT lead']));
    const again = ok('generate', await pack(db, ['--module', 'owner']));
    expect(again.questions).toEqual({ created: 0, counts: { module: 'owner', open: 5, answered: 1, escalated: 0, dropped: 0 } });
    expect((await questionsOf(db, 'owner')).questions.find((q) => q.id === questions[4]!.id)).toEqual(answered.question);
    const vet = ok('generate', await pack(db, ['--module', 'vet']));
    expect(vet.questions.created).toBe(2); // the refusal whose lead is in vet, and VetRepository.java's island
    expect((await questionsOf(db, 'vet')).questions.filter((q) => q.source === 'refusal').map((q) => q.question))
      .toEqual([expect.stringContaining('"Where are   vet schedules  kept?"')]);
  });

  it('TC-56 (b): riskQuestion on synthetic rows: a top-5 hotspot needs at least 10 revisions', () => {
    const f = (over: Partial<FileRisk>): FileRisk => ({ path: 'src/a/A.java', module: 'a', in_doa_scope: true, doa_author_count: 2, main_author: { display_name: 'Avery Lane', last_active: '2026-01-30' },
      knowledge_island: false, no_clear_author: false, main_author_inactive: false, hotspot_rank: 6, revisions: 12, ...over });
    expect(riskQuestion(f({ hotspot_rank: 3, revisions: 10 }), 'a')).toEqual({ module: 'a', source: 'risk', source_key: 'src/a/A.java', risk_kind: 'hotspot', priority: 5,
      question: 'src/a/A.java is one of the most-changed files in a (10 revisions). Why does it change so often, and what usually breaks?', file_paths: ['src/a/A.java'] });
    expect(riskQuestion(f({ hotspot_rank: 3, revisions: 9 }), 'a')).toBeUndefined();
    expect(riskQuestion(f({ hotspot_rank: 5, revisions: 10 }), 'a')?.risk_kind).toBe('hotspot');
    expect(riskQuestion(f({}), 'a')).toBeUndefined(); // rank 6
    const notSource = { in_doa_scope: false, doa_author_count: null, main_author: null, main_author_inactive: null };
    expect(riskQuestion(f(notSource), 'a')).toBeUndefined();
    expect(riskQuestion(f({ ...notSource, hotspot_rank: 1 }), 'a')?.risk_kind).toBe('hotspot'); // every kept file is ranked (DL-38)
    expect(riskQuestion(f({ knowledge_island: true, doa_author_count: 1, hotspot_rank: 1 }), 'a')?.risk_kind).toBe('island'); // one question per file, the first kind
  });

  it('TC-56 (b), real-data half: CHA-37\'s ranks on the indexed history fixture give VetSchedule.java (2 DOA authors, rank 1) a hotspot question at 10 revisions, none at 9', async () => {
    const F2 = 'src/vet/VetSchedule.java'; // 6 mined revisions: the stored count is raised, the rank is riskReport's
    for (const revisions of [9, 10]) {
      const db = copy(base.history, join(work, `r${revisions}.sqlite`));
      withDb(db, (d) => d.prepare('UPDATE files SET revisions = ? WHERE path = ?').run(revisions, F2));
      withDb(db, (d) => expect(riskReport(d, getSnapshot(d, 1), 'vet').files.find((x) => x.path === F2)).toMatchObject({ doa_author_count: 2, hotspot_rank: 1, revisions }));
      const g = ok('generate', await pack(db, ['--module', 'vet']));
      const { questions } = await questionsOf(db, 'vet');
      expect(questions.map((q) => [q.priority, q.risk_kind, q.files])).toEqual([[4, 'island', ['src/vet/VetRepository.java']],
        ...(revisions === 10 ? [[5, 'hotspot', [F2]]] : [])]);
      if (revisions === 10) {
        expect(questions[1]!.question).toBe(`${F2} is one of the most-changed files in vet (10 revisions). Why does it change so often, and what usually breaks?`);
        expect(readFileSync(g.file, 'utf8')).toContain(` | ${F2} | risk: hotspot | open |`);
      }
    }
  });

  it('TC-56 (c): 400 days after the last commit every island is an inactive island, priority 1, naming the last-active date', () => {
    const db = copy(base.history);
    withDb(db, (d) => {
      const s = getSnapshot(d, 1);
      const r = riskReport(d, { ...s, commit_time_ms: s.commit_time_ms + 400 * 86_400_000 }, 'owner');
      const qs = r.files.map((f) => riskQuestion(f, 'owner')).filter((q) => q !== undefined);
      expect(qs.map((q) => [q.risk_kind, q.priority])).toEqual([['no_clear_author', 2], ['inactive_island', 1], ['inactive_island', 1], ['inactive_island', 1]]);
      const mapper = r.files.find((f) => f.path === 'src/owner/OwnerMapper.java')!;
      expect(qs[1]!.question).toBe(`src/owner/OwnerMapper.java has one main author (Avery Lane), last active ${mapper.main_author!.last_active}, more than 180 days before `
        + 'this commit. Who can review changes to it now, and what must a new maintainer know first?');
    });
  });

  it('TC-57: every (from, to) pair; allowed ones store text, role and time and move the counts by one; the rest change nothing', async () => {
    const db = copy(base.history);
    const pairs = STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const));
    withDb(db, (d) => insertQuestions(d, pairs.map(([from, to]): NewQuestion => ({ repo_id: 1, module: 'owner', source: 'risk', source_key: `${from}>${to}`,
      risk_kind: 'island', priority: 4, question: `Question ${from} to ${to}`, file_paths: [] })), 1));
    const row = (id: number) => query(db, 'SELECT * FROM open_questions WHERE id = ?', id)[0];
    const allowed = new Set(['open>answered', 'open>escalated', 'open>dropped', 'escalated>answered', 'escalated>dropped']);
    for (const [i, [from, to]] of pairs.entries()) {
      const id = String(i + 1);
      if (from !== 'open') ok('question', await pack(db, ['--question', id, '--set', from, '--text', 'set up', '--role', 'r']));
      const before = row(i + 1);
      const counts = (await questionsOf(db, 'owner')).counts[0]!;
      const r = await pack(db, ['--question', id, '--set', to, '--text', ` to ${to} `, '--role', 'KT lead']);
      if (allowed.has(`${from}>${to}`)) {
        const q = ok('question', r);
        expect(q.question).toMatchObject({ status: to, answer_text: `to ${to}`, answerer_role: 'KT lead', status_changed_at: expect.any(Number) as unknown });
        expect(q.counts).toEqual({ ...counts, [from]: counts[from] - 1, [to]: counts[to] + 1 });
        expect((await questionsOf(db, 'owner')).counts[0]).toEqual(q.counts);
      } else {
        expect(fails(r, 'transition_not_allowed', 2), `${from} -> ${to}`).toContain(`${from} -> ${to} is not allowed`);
        expect(row(i + 1)).toEqual(before);
      }
    }
    fails(await pack(db, ['--question', '999', '--set', 'answered', '--text', 't', '--role', 'r']), 'unknown_question', 2);
    for (const args of [['--set', 'foo', '--text', 't', '--role', 'r'], ['--set', 'answered', '--role', 'r'], ['--set', 'answered', '--text', 't'],
      ['--set', 'answered', '--text', '   ', '--role', 'r'], ['--set', 'answered', '--text', 't', '--role', 'r'.repeat(101)],
      ['--set', 'answered', '--text', 't', '--role', 'two\nlines'], ['--set', 'answered', '--text', 'x'.repeat(2_001), '--role', 'r'], ['--text', 't', '--role', 'r']]) {
      fails(await pack(db, ['--question', '1', ...args]), 'bad_argument', 2);
    }
    expect(row(1)).toMatchObject({ status: 'open', answer_text: null }); // open -> open was refused; the bad arguments changed nothing
  });

  it('TRANSITIONS and setQuestion in core: the same rule both front ends use (FR-50)', () => {
    expect(TRANSITIONS).toEqual({ open: ['answered', 'escalated', 'dropped'], escalated: ['answered', 'dropped'], answered: [], dropped: [] });
    const db = copy(base.history);
    withDb(db, (d) => {
      insertQuestions(d, [{ repo_id: 1, module: 'owner', source: 'risk', source_key: 'k', risk_kind: 'island', priority: 4, question: 'Q', file_paths: ['a'] }], 5);
      const r = setQuestion(d, 1, 'escalated', 'Ask the vendor.', 'Lead', 42);
      expect(r).toEqual({ from: 'open', question: expect.objectContaining({ status: 'escalated', status_changed_at: 42, files: ['a'], created_at: 5 }) as unknown,
        counts: { module: 'owner', open: 0, answered: 0, escalated: 1, dropped: 0 } });
      expect(() => setQuestion(d, 1, 'open', 'back', 'Lead')).toThrow(expect.objectContaining({ code: 'transition_not_allowed' }));
    });
  });

  it('listQuestions orders by module, priority, path, then creation; --questions --module refuses a module the file does not have (SEC-06)', async () => {
    const db = copy(base.history);
    const q = (module: string, priority: number, source: 'risk' | 'refusal', key: string): NewQuestion =>
      ({ repo_id: 1, module, source, source_key: key, risk_kind: source === 'risk' ? 'island' : null, priority, question: key, file_paths: [] });
    withDb(db, (d) => {
      expect(insertQuestions(d, [q('vet', 4, 'risk', 'src/vet/B'), q('owner', 4, 'risk', 'src/owner/Z'), q('owner', 3, 'refusal', 'r2'),
        q('owner', 4, 'risk', 'src/owner/A'), q('owner', 3, 'refusal', 'r1'), q('owner', 4, 'risk', 'src/owner/A')], 1)).toBe(5); // the duplicate is skipped
      expect(listQuestions(d).map((x) => x.question)).toEqual(['r2', 'r1', 'src/owner/A', 'src/owner/Z', 'src/vet/B']);
      expect(questionCounts(d).map((c) => c.module)).toEqual(['owner', 'vet']); // by name, the order the CLI and the tree share
      expect(questionCounts(d, '(root)')).toEqual([{ module: '(root)', open: 0, answered: 0, escalated: 0, dropped: 0 }]);
      expect(() => listQuestions(d, 'nope')).toThrow(expect.objectContaining({ code: 'unknown_module' }));
    });
    const all = await questionsOf(db);
    expect(all.counts).toEqual([{ module: 'owner', open: 4, answered: 0, escalated: 0, dropped: 0 }, { module: 'vet', open: 1, answered: 0, escalated: 0, dropped: 0 }]);
    fails(await pack(db, ['--questions', '--module', 'nope']), 'unknown_module', 2);
    const text = await cha(['pack', '--questions', '--module', 'vet', '--db', db], LIVE());
    expect(text.out).toBe('#1 [open] vet (risk: island) src/vet/B | files: none\ncounts vet: open 1, answered 0, escalated 0, dropped 0\n');
  });
});

describe('pack review, versions and export (CHA-40; FR-30, SEC-06, SEC-11)', () => {
  const role = 'KT lead';
  const frozen = (db: string) => packRows(db).filter((r) => r.status !== 'draft').map((r) => [r.id, r.markdown, r.reviewed_markdown, r.claims]);

  it('TC-59: approve v1, regenerate v2, approve v2: v1 superseded, never overwritten; both show; approving v1 again is pack_not_draft', async () => {
    const db = copy(base.content);
    const v1 = ok('generate', await pack(db, ['--module', 'owner']));
    writeFileSync(v1.file, readFileSync(v1.file, 'utf8').replace('## Dependencies\n', '## Dependencies\n\nReviewed by hand: owner lookups only.\n'));
    const a1 = ok('approve', await pack(db, ['--approve', '1', '--file', v1.file, '--role', role]));
    expect(a1).toMatchObject({ pack: { id: 1, status: 'reviewed', reviewer_role: role, reviewed_at: expect.any(Number) as unknown }, superseded: [] });
    const fileBytes = readFileSync(v1.file); // the CLI writes no file on approve (P6)
    const afterApproval = frozen(db);
    const v2 = ok('generate', await pack(db, ['--module', 'owner']));
    expect(v2.pack).toMatchObject({ id: 2, version: 2, status: 'draft' });
    expect(frozen(db)).toEqual(afterApproval);
    expect(readFileSync(v1.file)).toEqual(fileBytes);
    expect(ok('approve', await pack(db, ['--approve', '2', '--file', v2.file, '--role', role])).superseded).toEqual([1]);
    expect(packRows(db).map((r) => r.status)).toEqual(['superseded', 'reviewed']);
    expect(frozen(db).find((r) => r[0] === 1)).toEqual(afterApproval[0]); // FR-30: markdown, reviewed text and claims unchanged
    const s1 = ok('show', await pack(db, ['--show', '1']));
    expect(s1).toMatchObject({ pack: { status: 'superseded' }, markdown: packRows(db)[0]!.markdown });
    expect(s1.reviewed_markdown).toContain('Reviewed by hand: owner lookups only.');
    expect(ok('show', await pack(db, ['--show', '2'])).reviewed_markdown).toMatch(/^> \*\*Reviewed\*\* by KT lead/);
    const before = frozen(db);
    expect(fails(await pack(db, ['--approve', '1', '--file', v1.file, '--role', role]), 'pack_not_draft', 2)).toContain('superseded');
    expect(frozen(db)).toEqual(before);
    withDb(db, (d) => expect(listPacks(d, 'reviewed').map((p) => p.id)).toEqual([2]));
  });

  it('approving v2 while v3 is a draft supersedes v1 only; v3 stays a draft (04 3.12.4)', async () => {
    const db = copy(base.content);
    const files: string[] = [];
    for (let i = 0; i < 3; i++) files.push(ok('generate', await pack(db, ['--module', 'owner'])).file);
    expect(ok('approve', await pack(db, ['--approve', '2', '--file', files[1]!, '--role', role])).superseded).toEqual([1]);
    expect(packRows(db).map((r) => r.status)).toEqual(['superseded', 'reviewed', 'draft']);
    withDb(db, (d) => expect(listPacks(d).map((p) => [p.id, p.status])).toEqual([[1, 'superseded'], [2, 'reviewed'], [3, 'draft']]));
  });

  it('TC-60: only a reviewed version exports, with the reviewed banner (role, date, P) in place of DRAFT; superseded ones are refused', async () => {
    const db = copy(base.content);
    const v1 = ok('generate', await pack(db, ['--module', 'owner']));
    const out = join(work, 'export.md');
    fails(await pack(db, ['--export', '1', '--out', out]), 'pack_not_reviewed', 2);
    expect(existsSync(out)).toBe(false);
    writeFileSync(v1.file, `${readFileSync(v1.file, 'utf8')}\nHuman note: check the owner cache.\n`);
    ok('approve', await pack(db, ['--approve', '1', '--file', v1.file, '--role', role]));
    expect(ok('export', await pack(db, ['--export', '1', '--out', out]))).toMatchObject({ pack: { id: 1, status: 'reviewed' }, out });
    const text = readFileSync(out, 'utf8');
    expect(text.split('\n')[0]).toMatch(new RegExp(`^> \\*\\*Reviewed\\*\\* by KT lead on ${DATE} at commit \`${P}\`\\. Pack v1 for module owner\\.$`));
    expect(text).toContain('Human note: check the owner cache.');
    expect(text).not.toContain('DRAFT');
    const v2 = ok('generate', await pack(db, ['--module', 'owner']));
    ok('approve', await pack(db, ['--approve', '2', '--file', v2.file, '--role', role]));
    fails(await pack(db, ['--export', '1', '--out', join(work, 'old.md')]), 'pack_not_reviewed', 2);
    expect(existsSync(join(work, 'old.md'))).toBe(false);
    const plain = await cha(['pack', '--export', '2', '--out', join(work, 'v2.md'), '--db', db], LIVE());
    expect(plain.out).toBe(`exported pack 2 v2 to ${join(work, 'v2.md')}\n`);
  });

  it('TC-107 (b), pack part: a bad --file or --out exits 2 with no row change and no file written', async () => {
    const db = copy(base.content);
    const v1 = ok('generate', await pack(db, ['--module', 'owner']));
    const big = join(work, 'big.md');
    writeFileSync(big, 'x'.repeat(1_000_001));
    const latin1 = join(work, 'latin1.md');
    writeFileSync(latin1, Buffer.from([0x3e, 0x20, 0xff, 0xfe, 0x0a]));
    for (const file of [big, work, latin1, join(work, 'missing.md')]) {
      fails(await pack(db, ['--approve', '1', '--file', file, '--role', role]), 'bad_argument', 2);
    }
    ok('approve', await pack(db, ['--approve', '1', '--file', v1.file, '--role', role]));
    const taken = join(work, 'taken.md');
    writeFileSync(taken, 'mine');
    fails(await pack(db, ['--export', '1', '--out', taken]), 'file_exists', 2);
    expect(readFileSync(taken, 'utf8')).toBe('mine');
    fails(await pack(db, ['--export', '1', '--out', join(work, 'out.txt')]), 'bad_argument', 2);
    fails(await pack(db, ['--export', '1', '--out', join(work, 'no-folder', 'x.md')]), 'bad_argument', 2);
    expect(existsSync(join(work, 'out.txt'))).toBe(false);
    expect(packRows(db).map((r) => r.status)).toEqual(['reviewed']);
  });

  it('banner rules: a DRAFT first line is replaced (LF, CRLF, BOM), a missing one prepended; the role is escaped in the banner and stored as typed', () => {
    const db = copy(base.content);
    withDb(db, (d) => {
      let version = 0;
      const draft = () => { version++; return insertPack(d, { repo_id: 1, module: 'owner', version, qa_id: null, markdown: 'draft', claims: [], created_at: 0 }); };
      const line = (v: number) => `${DRAFT_BANNER} Generated by CHA at commit \`${P}\` on 2026-01-01. Pack v${v} for module owner.`;
      const at = Date.UTC(2026, 11, 25, 12);
      const reviewed = (v: number, r = 'Lead') => `> **Reviewed** by ${r} on 2026-12-25 at commit \`${P}\`. Pack v${v} for module owner.`;
      let id = draft();
      expect(approve(d, id, `${line(version)}\nbody\n`, 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\nbody\n`);
      id = draft();
      expect(approve(d, id, `${line(version)}  \r\nbody\r\nmore\r\n`, 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\r\nbody\r\nmore\r\n`);
      id = draft();
      expect(approve(d, id, `\uFEFF${line(version)}\nbody`, 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\nbody`);
      id = draft();
      expect(approve(d, id, 'no banner\r\nat all\r\n', 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\r\n\r\nno banner\r\nat all\r\n`);
      id = draft();
      const r = approve(d, id, 'text', ' K*T [lead] `x` ', at);
      expect(r.reviewedMarkdown.split('\n')[0]).toBe(reviewed(version, 'K\\*T \\[lead\\] \\`x\\`'));
      expect(r.pack).toMatchObject({ status: 'reviewed', reviewer_role: 'K*T [lead] `x`', reviewed_at: at });
      expect(r.superseded).toEqual([version - 1]);
      id = draft();
      const bad = (text: string, who: string) => expect(() => approve(d, id, text, who, at)).toThrow(expect.objectContaining({ code: 'bad_argument' }));
      bad('text', 'two\nlines');
      bad('text', 'r'.repeat(101));
      bad('text', '   ');
      bad(' \n\t', 'Lead');
      bad('a\u0000b', 'Lead');
      bad('x'.repeat(1_000_001), 'Lead');
      bad(`${line(version + 1)}\nbody`, 'Lead'); // the draft of another version
      bad(`${line(version).replace('module owner', 'module vet')}\nbody`, 'Lead'); // of another module
      bad(`\n${line(version + 1)}\nbody`, 'Lead'); // a DRAFT banner below the first line is never kept (or checked) under the reviewed one
      bad(`pack ${id} v${version} draft module owner at ${P.slice(0, 7)}\n${line(version)}\nbody`, 'Lead');
      expect(showPack(d, id)).toMatchObject({ pack: { status: 'draft' }, reviewed_markdown: null });
      expect(() => approve(d, 999, 'text', 'Lead')).toThrow(expect.objectContaining({ code: 'unknown_pack' }));
      expect(() => exportReviewed(d, 999)).toThrow(expect.objectContaining({ code: 'unknown_pack' }));
      expect(exportReviewed(d, id - 1)).toMatchObject({ pack: { id: id - 1 }, markdown: expect.stringContaining('K\\*T') as unknown });

      // Review (PR #92): a DRAFT line below a DRAFT first line (a second draft appended) is refused too, LF or CRLF.
      bad(`${line(version)}\nbody\n${line(version)}\nmore\n`, 'Lead');
      bad(`${line(version)}\r\nbody\r\n${line(version)}\r\n`, 'Lead');
      // A cited excerpt line that starts like a banner sits inside a code fence (fenced() writes lines verbatim): not a banner.
      id = draft();
      const cited = `${line(version)}\n\n\`\`\`md\n${DRAFT_PREFIX} quoted from the repository\n\`\`\`\nafter\n`;
      expect(approve(d, id, cited, 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\n\n\`\`\`md\n${DRAFT_PREFIX} quoted from the repository\n\`\`\`\nafter\n`);
      id = draft();
      bad(`${line(version)}\n\`\`\`\ncode\n\`\`\`\n${line(version)}\n`, 'Lead'); // after the fence closes it counts again
      // Review (PR #92): CommonMark allows up to 3 spaces before a fence and before a blockquote, so both count indented.
      const indented = `${line(version)}\n   \`\`\`md\n${DRAFT_PREFIX} quoted\n \`\`\`\nafter\n`;
      expect(approve(d, id, indented, 'Lead', at).reviewedMarkdown).toBe(`${reviewed(version)}\n   \`\`\`md\n${DRAFT_PREFIX} quoted\n \`\`\`\nafter\n`);
      id = draft();
      bad(`${line(version)}\nbody\n   ${line(version)}\n`, 'Lead'); // an indented banner still renders as one
      // Review (PR #92): 'a b' and 'a  b' fold to one escaped name, so a folded name's banner adds its URI encoding, and the
      // banner's text after the date must be this pack's, not merely end with it.
      const other = (module: string) => insertPack(d, { repo_id: 1, module, version: 1, qa_id: null, markdown: 'draft', claims: [], created_at: 0 });
      const v1 = (names: string) => `${DRAFT_BANNER} Generated by CHA at commit \`${P}\` on 2026-01-01. Pack v1 for module ${names}.\nbody`;
      const [plain, spaced, b] = [other('a b'), other('a  b'), other('b')];
      const refused = (pack: number, text: string) => expect(() => approve(d, pack, text, 'Lead', at)).toThrow(expect.objectContaining({ code: 'bad_argument' }));
      refused(spaced, v1('a b'));
      refused(plain, v1('a b (`a%20%20b`)'));
      refused(b, v1('a. Pack v1 for module b')); // module 'a. Pack v1 for module b'
      expect(approve(d, spaced, v1('a b (`a%20%20b`)'), 'Lead', at).reviewedMarkdown)
        .toBe(`> **Reviewed** by Lead on 2026-12-25 at commit \`${P}\`. Pack v1 for module a b (\`a%20%20b\`).\nbody`);
      expect(approve(d, plain, v1('a b'), 'Lead', at).pack).toMatchObject({ module: 'a b', status: 'reviewed' });
    });
  });

  it('P2: versions and approval span snapshots of one file: a second snapshot\'s pack is v2 and supersedes the first\'s reviewed v1', async () => {
    const db = copy(base.history);
    const v1 = ok('generate', await pack(db, ['--module', 'owner']));
    ok('approve', await pack(db, ['--approve', '1', '--file', v1.file, '--role', role]));
    expect((await indexInto(db, HISTORY, HEADS.history, 'src', ['--index-prefix', 'src/owner'])).code).toBe(0);
    const v2 = ok('generate', await pack(db, ['--module', 'owner']));
    expect(v2.pack).toMatchObject({ version: 2, snapshot: { id: 2 } });
    expect(v2.file).not.toBe(v1.file);
    expect(ok('approve', await pack(db, ['--approve', '2', '--file', v2.file, '--role', role])).superseded).toEqual([1]);
    expect(packRows(db).map((r) => [r.repo_id, r.status])).toEqual([[1, 'superseded'], [2, 'reviewed']]);
  });
});

describe('cha pack arguments (TC-68, TC-70; 04 section 5.4)', () => {
  it('exactly one action, its own flags only, IDs that are positive integers; a junk --db is exit 1', async () => {
    const db = copy(base.content);
    for (const args of [[], ['--approve', '1', '--show', '1'], ['--questions', '--show', '1'], ['--show', '0'], ['--show', 'abc'], ['--module', ''],
      ['--module', 'owner', '--file', 'x.md'], ['--show', '1', '--role', 'r'], ['--questions', '--snapshot', '1'], ['--module', 'owner', '--snapshot', 'x'],
      ['--approve', '1', '--role', 'r'], ['--approve', '1', '--file', 'x.md'], ['--export', '1'], ['--question', '1', '--set', 'answered'], ['--bogus']]) {
      fails(await pack(db, args), 'bad_argument', 2);
    }
    fails(await pack(db, ['--show', '99']), 'unknown_pack', 2);
    expect(fails(await pack(db, ['--module', 'owner', '--repo', join(work, 'missing')]), 'bad_argument', 2)).toContain('--repo');
    expect([gitCalls(), calls.length, qaCount(db)]).toEqual([0, 0, 0]);
    const junk = join(work, 'junk.sqlite');
    writeFileSync(junk, 'not a database '.repeat(50));
    fails(await pack(junk, ['--show', '1']), 'internal_error', 1);
    const help = await cha(['--help'], {});
    expect(help.out).toContain('cha pack --module <name> --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]');
    expect(help.out).toContain('cha pack --question <id> --set open|answered|escalated|dropped --text "<text>" --role "<role>" --db <file.sqlite> [--json]');
  });

  it('--repo names the clone the validator reads; --show prints the header cleaned and the body with its tabs', async () => {
    const db = copy(base.content);
    const g = ok('generate', await cha(['pack', '--module', 'owner', '--db', db, '--repo', CONTENT, '--snapshot', '1', '--json'], LIVE()));
    withDb(db, (d) => d.prepare('UPDATE packs SET markdown = ? WHERE id = 1').run('line\twith tab\u0007 and bell\n'));
    const r = await cha(['pack', '--show', String(g.pack.id), '--db', db], LIVE());
    expect(r.out).toBe('line\twith tab and bell\n'); // stdout is the stored text alone, so `--show > file` round-trips
    expect(r.err).toBe(`cha: pack 1 v1 draft module owner at ${P.slice(0, 7)}\n`);
  });

  it('the recovery path pack_file_exists advertises round-trips: --show > file, --approve --file, --export has no DRAFT line (SEC-11)', async () => {
    const db = copy(base.content);
    const g = ok('generate', await pack(db, ['--module', 'owner']));
    const shown = await cha(['pack', '--show', String(g.pack.id), '--db', db], LIVE());
    expect(shown.out).toBe(readFileSync(g.file, 'utf8'));
    const d = join(work, 'd.md');
    writeFileSync(d, shown.out);
    ok('approve', await pack(db, ['--approve', String(g.pack.id), '--file', d, '--role', 'KT lead']));
    const out = join(work, 'r.md');
    ok('export', await pack(db, ['--export', String(g.pack.id), '--out', out]));
    const text = readFileSync(out, 'utf8');
    expect(text.split('\n')[0]).toMatch(/^> \*\*Reviewed\*\* by KT lead /);
    expect(text).not.toContain(DRAFT_PREFIX);
  });
});

describe('renderPack and file names (SEC-05, SEC-11, PACK_FILE)', () => {
  it('TC-82 (pack part): model text, paths, module and names stay literal, one line per bullet and row; fences outrun backticks; no C0/C1 byte', () => {
    const module = 'mo`d|ule';
    const path = 'src/a`b|c.java';
    const report: RiskReport = {
      snapshot_id: 1, sha: P, module, truck_factor: { value: null, status: 'inconclusive', authors_to_consult: [] },
      warnings: [{ code: 'possible_alias', names: ['Na`me|x', 'Name|y'] }], excluded_identities: ['bot`|'],
      modules: [{ module, files: 1, knowledge_islands: 1, islands_pct: 100, inactive_islands: 0, no_clear_author: 0, no_clear_author_pct: 0,
        truck_factor: { value: null, status: 'inconclusive', authors_to_consult: [] } }],
      files: [{ path, module, in_doa_scope: true, doa_author_count: 1, main_author: { display_name: 'Na`me|\u0007x', last_active: '2026-01-01' },
        knowledge_island: true, no_clear_author: false, main_author_inactive: false, hotspot_rank: 1, revisions: 3 }],
    };
    const evil = '![x](https://example.invalid/?d=1) <script>alert(1)</script>\nsecond | line\u001b[31m';
    const question: QuestionView = { id: 7, module, source: 'risk', risk_kind: 'island', priority: 4, question: `${path} is known mainly by Na\`me|\n x.`,
      files: [path], status: 'open', answer_text: null, answerer_role: null, status_changed_at: null, created_at: 0 };
    const md = renderPack({
      sha: P, at: Date.UTC(2026, 0, 2), version: 3, module, report, questions: [question], counts: { module, open: 1, answered: 0, escalated: 0, dropped: 0 },
      summary: {
        refusal: null,
        claims: [{ text: evil, citations: [{ path, start_line: 1, end_line: 2, verdict: 'ok', excerpt: ['a ``` b', '\tx\u0007 ````'] }] }],
        unsupported: [{ text: `${evil} again`, reasons: ['quote_not_in_span'] }],
      },
    });
    expect(md).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/);
    const lines = md.split('\n');
    expect(lines[0]).toBe(`${DRAFT_BANNER} Generated by CHA at commit \`${P}\` on 2026-01-02. Pack v3 for module mo\\\`d\\|ule.`);
    expect(lines).toContain('# Handover pack: mo\\`d\\|ule');
    // the newline and ESC fold to spaces, so the escape sequence's text stays inert and escaped
    expect(lines).toContain('- \\!\\[x\\]\\(https://example.invalid/?d=1\\) \\<script\\>alert\\(1\\)\\</script\\> second \\| line \\[31m (src/a\\`b\\|c.java:1-2)');
    expect(lines).toContain('- \\!\\[x\\]\\(https://example.invalid/?d=1\\) \\<script\\>alert\\(1\\)\\</script\\> second \\| line \\[31m again (quote\\_not\\_in\\_span)');
    const fence = lines.findIndex((l) => l.startsWith('`````'));
    expect(lines.slice(fence, fence + 4)).toEqual(['`````java', 'a ``` b', '\tx ````', '`````']); // 1 + the longest run, at column 0
    expect(lines).toContain('| 7 | src/a\\`b\\|c.java is known mainly by Na\\`me\\| x. | src/a\\`b\\|c.java | risk: island | open |');
    expect(lines.filter((l) => l.startsWith('|') && !l.endsWith('|'))).toEqual([]); // every table row stays one line
    expect(md).not.toMatch(/(^|[^\\])[<`|]script/);
  });

  it('review (PR #92): controls go before the fence is measured, so a removed one never joins two runs into a closing fence; a folded module name adds its URI encoding', () => {
    const module = 'a  b';
    const report: RiskReport = { snapshot_id: 1, sha: P, module, truck_factor: { value: null, status: 'inconclusive', authors_to_consult: [] },
      warnings: [], excluded_identities: [], modules: [], files: [] };
    const lines = renderPack({
      sha: P, at: Date.UTC(2026, 0, 2), version: 1, module, report, questions: [], counts: { module, open: 0, answered: 0, escalated: 0, dropped: 0 },
      summary: { refusal: null, unsupported: [], claims: [{ text: 'A claim.', citations: [{ path: 'src/a.java', start_line: 1, end_line: 2, verdict: 'ok',
        excerpt: ['``\u0007`', '![x](https://example.invalid/i.png)'] }] }] },
    }).split('\n');
    const fence = lines.findIndex((l) => l.startsWith('````'));
    expect(lines.slice(fence, fence + 4)).toEqual(['````java', '```', '![x](https://example.invalid/i.png)', '````']);
    expect(lines[0]).toBe(`${DRAFT_BANNER} Generated by CHA at commit \`${P}\` on 2026-01-02. Pack v1 for module a b (\`a%20%20b\`).`);
    expect(lines).toContain('# Handover pack: a b');
  });

  it('packFileName: every module, (root) and very long names included, gives a PACK_FILE name; the hash keeps folded names apart', () => {
    const long = 'x'.repeat(300);
    for (const m of ['owner', '(root)', 'a b/c\\d', '..', long, 'ünï`|', '.hidden']) expect(packFileName(m, 3), m).toMatch(PACK_FILE);
    expect(packFileName(long, 12)).toMatch(/^x{64}-[0-9a-f]{8}-v12\.md$/);
    expect(packFileName('a/b', 1)).not.toBe(packFileName('a_b', 1));
    expect(packFile(join('x', 'y.sqlite'), 'owner', 2)).toBe(join('x', 'y.packs', packFileName('owner', 2)));
    expect(summaryQuestion('owner')).toBe("What are the main responsibilities of module 'owner', its key classes or functions, and the data it reads or writes?");
  });
});
