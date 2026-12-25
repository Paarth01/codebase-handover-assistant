// CHA-25 citation validator (04 section 3.11; FR-21, FR-22, FR-23, SEC-06; 06 TC-35 to TC-46, TC-79 unit part).
// Hand-written tables, one row per failure reason plus the check-order rows: each row fails if its check is deleted.
import * as cp from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { chunkFiles, inventory, type StageContext } from '../../src/core/ingest.js';
import { spikeSecretSamples } from '../../src/core/spikes.js';
import { open, upsertSnapshot, type Database, type RepoRow } from '../../src/core/store.js';
import {
  checkCitation, checkClaim, covered, findQuote, MAX_QUOTE, norm, snapshotSource, type Context, type Source, type Verdict,
} from '../../src/core/validator.js';
import { HEADS } from '../fixtures/heads.mjs';

// Git spy (06 section 2), as in git.test.mts: every process git.ts or the blob reader starts is recorded.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFile: vi.fn(real.execFile), spawn: vi.fn(real.spawn) };
});
const spawned = () => [...vi.mocked(cp.execFile).mock.calls, ...vi.mocked(cp.spawn).mock.calls] as unknown as [string, string[]][];
const shows = () => spawned().map(([, argv]) => argv).filter((argv) => argv.includes('show'));
beforeEach(() => {
  vi.mocked(cp.execFile).mockClear();
  vi.mocked(cp.spawn).mockClear();
});

const r = (reason: Verdict['reason']): Verdict => ({ reason });
const ok = (quoteNorm: string, quoteStart: number, quoteEnd = quoteStart): Verdict => ({ reason: 'ok', quoteNorm, quoteStart, quoteEnd });
const SPAN_TOO_LONG: Verdict = { reason: 'bad_range', detail: 'span_too_long' };
const at = (path: string, start_line: number, end_line: number, quote: string) => ({ path, start_line, end_line, quote });
const sent = (...ranges: [path: string, start_line: number, end_line: number][]): Context =>
  ranges.map(([path, start_line, end_line]) => ({ path, start_line, end_line }));

describe('norm (04 section 3.11.1)', () => {
  it('collapses every whitespace run to one space, trims, deletes U+FEFF, composes to NFC and keeps case', () => {
    expect(norm('  a\t\tb \r\n c  ')).toBe('a b c');
    expect(norm('\uFEFFclass A')).toBe('class A');
    expect(norm('a\uFEFFb')).toBe('ab'); // deleted, not turned into a space (JS \s includes U+FEFF)
    expect(norm('e\u0301')).toBe(norm('\u00e9'));
    expect(norm('Return')).not.toBe(norm('return'));
    expect(norm('a\u00a0\u2028\f\vb')).toBe('a b');
    expect(norm(' \n\t ')).toBe('');
  });
});

describe('findQuote (04 section 3.11.2)', () => {
  const lines = ['  int a = 1;', '', '\tint b = 2;'];
  it.each([
    ['across a blank line', 'int a = 1; int b = 2;', [[0, 2]]],
    ['inside one line', 'b = 2;', [[2, 2]]],
    ['starting and ending mid-token', 't a = 1; in', [[0, 2]]],
    ['absent', 'int c = 3;', []],
  ])('%s', (_, q, hits) => {
    expect(findQuote(lines, q)).toEqual(hits);
  });

  it('returns every occurrence, overlapping ones included', () => {
    expect(findQuote(['x = 1;', 'y', 'x = 1;'], 'x = 1;')).toEqual([[0, 0], [2, 2]]);
    expect(findQuote(['aaaa'], 'aaa')).toEqual([[0, 0], [0, 0]]);
    expect(findQuote(['', ' '], 'a')).toEqual([]);
  });
});

describe('covered (FR-23; 04 section 3.11.2)', () => {
  const rows: [ranges: [number, number][], s: number, e: number, want: boolean][] = [
    [[[1, 60], [51, 110]], 58, 63, true],
    [[[1, 60]], 58, 63, false],
    [[[61, 70], [1, 60]], 58, 63, true], // unsorted; touching ranges merge
    [[[1, 60], [62, 70]], 58, 63, false], // gap at line 61
    [[], 1, 1, false],
    [[[10, 20], [30, 40]], 30, 30, true], // a range before the span is passed over
    [[[1, 5]], 5, 5, true],
    [[[1, 5]], 5, 6, false],
  ];
  it.each(rows)('%j covers %i-%i: %s', (ranges, s, e, want) => {
    expect(covered(ranges, s, e)).toBe(want);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// checkCitation on an in-memory Source: no git, and a count of every content read.

const MEM = 'src/A.java';
const MEM_LINES = Array.from({ length: 70 }, (_, i) => `    int value${i + 1} = ${i + 1};`);
MEM_LINES[69] = '\u{1F600}'.repeat(9); // line 70: 9 code points in 18 UTF-16 units
const line = (i: number) => MEM_LINES[i - 1]!;
const MEM_SENT = sent([MEM, 1, 60]);

function memSource(files = new Map([[MEM, MEM_LINES]])) {
  const reads: string[] = [];
  const src: Source = {
    lineCount: (p) => files.get(p)?.length,
    lines: (p) => {
      reads.push(p);
      return Promise.resolve(files.get(p) ?? []);
    },
  };
  return { src, reads };
}

const cite = (s: number, e: number, quote: string, path = MEM) => at(path, s, e, quote);
const OK = cite(2, 2, line(2));

describe('checkCitation: one row per reason, in the fixed check order (04 section 3.11.2)', () => {
  const rows: [label: string, citation: unknown, want: Verdict][] = [
    // 1. schema_invalid (FR-20; D12: the 400-character quote cap)
    ['not an object', `${MEM}:2`, r('schema_invalid')],
    ['null', null, r('schema_invalid')],
    ['an array', [MEM, 2, 2, line(2)], r('schema_invalid')],
    ['missing quote', { path: MEM, start_line: 2, end_line: 2 }, r('schema_invalid')],
    ['path not a string', { ...OK, path: 7 }, r('schema_invalid')],
    ['start_line "2"', { ...OK, start_line: '2' }, r('schema_invalid')],
    ['end_line 2.5', { ...OK, end_line: 2.5 }, r('schema_invalid')],
    ['start_line NaN', { ...OK, start_line: NaN }, r('schema_invalid')],
    [`quote of ${MAX_QUOTE + 1} characters`, cite(2, 2, line(2).padEnd(MAX_QUOTE + 1)), r('schema_invalid')],
    [`quote of exactly ${MAX_QUOTE} characters`, cite(2, 2, line(2).padEnd(MAX_QUOTE)), ok('int value2 = 2;', 2)],
    // 2. path_not_found (FR-21, SEC-06, D9)
    ['path not indexed', cite(2, 2, line(2), 'src/Missing.java'), r('path_not_found')],
    ['case variant of an indexed path', cite(2, 2, line(2), 'src/a.java'), r('path_not_found')],
    // 3. bad_range (FR-21; D11: -3 is a bad range, the schema has no minimum)
    ['start line 0', cite(0, 3, line(2)), r('bad_range')],
    ['start after end', cite(9, 5, line(5)), r('bad_range')],
    ['past the end of the file', cite(70, 71, line(70)), r('bad_range')],
    ['negative start line', cite(-3, 2, line(2)), r('bad_range')],
    // 3b. span over 60 lines (DD-07)
    ['61-line span', cite(1, 61, line(2)), SPAN_TOO_LONG],
    // 4. quote_too_short (FR-22): each quote is present in its span, so only the length check rejects it
    ['9 non-whitespace characters', cite(2, 2, 'nt value2 ='), r('quote_too_short')],
    ['10 non-whitespace characters', cite(2, 2, 'int value2 ='), ok('int value2 =', 2)],
    ['9 code points in 18 UTF-16 units', cite(70, 70, line(70)), r('quote_too_short')],
    // 5. quote_not_in_span (FR-22)
    ['quote of line 12 cited as 20-22', cite(20, 22, line(12)), r('quote_not_in_span')],
    ['quote running past the span', cite(2, 2, `${line(2)}\n${line(3)}`), r('quote_not_in_span')],
    // 6. outside_context (FR-23)
    ['correct quote outside the sent lines', cite(61, 62, line(61)), r('outside_context')],
    // ok: quoteNorm, and the 1-based lines of the first occurrence (FR-31 recheck)
    ['one line', OK, ok('int value2 = 2;', 2)],
    ['quote inside a wider range', cite(1, 10, `${line(4)}\n${line(5)}`), ok('int value4 = 4; int value5 = 5;', 4, 5)],
    ['copied "n| " prefixes stripped', cite(3, 4, `3| ${line(3)}\n4| ${line(4)}`), ok('int value3 = 3; int value4 = 4;', 3, 4)],
    ['copied prefix without its space', cite(2, 2, `  2|${line(2)}`), ok('int value2 = 2;', 2)],
    // Order: two faults at once; the earlier check names the reason
    ['order: bad shape + bad path', { ...cite(0, 3, 'x', '../x'), end_line: '3' }, r('schema_invalid')],
    ['order: bad path + bad range', cite(9, 5, 'x', 'src/Missing.java'), r('path_not_found')],
    ['order: bad range + short quote', cite(9, 5, 'x'), r('bad_range')],
    ['order: span too long + short quote', cite(1, 61, 'x'), SPAN_TOO_LONG],
    ['order: short quote + absent quote', cite(2, 2, 'zzz'), r('quote_too_short')],
    ['order: only a prefix and a short quote', cite(12, 12, '12| x'), r('quote_too_short')],
    ['order: wrong quote + outside context', cite(65, 66, 'int value99 = 99;'), r('quote_not_in_span')],
  ];

  it.each(rows)('%s', async (_, c, want) => {
    const { src, reads } = memSource();
    expect(await checkCitation(c, src, MEM_SENT)).toEqual(want);
    // Checks 1-4 need no file content: only the quote-in-span check and later ones read the file, once.
    expect(reads).toEqual(['quote_not_in_span', 'outside_context', 'ok'].includes(want.reason) ? [MEM] : []);
  });

  it('rejects an unsafe path even if the source lists it, without reading content (SEC-06)', async () => {
    for (const path of ['../A.java', 'src\\A.java', '/A.java', 'C:/A.java', 'src/./A.java', 'src//A.java', 'a\0b']) {
      const { src, reads } = memSource(new Map([[path, MEM_LINES]]));
      expect(await checkCitation(cite(2, 2, line(2), path), src, null), path).toEqual(r('path_not_found'));
      expect(reads).toEqual([]);
    }
  });

  it('skips the context check when no context was sent (no_retrieval, FR-36) and needs the cited file\'s own ranges', async () => {
    const { src } = memSource();
    expect(await checkCitation(cite(61, 62, line(61)), src, null)).toEqual(ok('int value61 = 61;', 61));
    expect(await checkCitation(OK, src, sent(['src/B.java', 1, 70]))).toEqual(r('outside_context'));
    expect(await checkCitation(OK, src, [])).toEqual(r('outside_context'));
  });
});

describe('checkClaim (DD-01: exact duplicates collapsed, then 1-3 citations, every one ok)', () => {
  const [a, b, c, d] = [OK, cite(3, 3, line(3)), cite(4, 4, line(4)), cite(5, 5, line(5))];

  it('collapses exact duplicates before counting', async () => {
    const { src } = memSource();
    expect(await checkClaim([a, { ...a }, b, a], src, MEM_SENT))
      .toEqual({ ok: true, citations: [a, b], verdicts: [ok('int value2 = 2;', 2), ok('int value3 = 3;', 3)] });
    expect((await checkClaim([a, b, c, a], src, MEM_SENT)).ok).toBe(true); // 3 after removing the duplicate
    expect((await checkClaim([a, b, c, d], src, MEM_SENT))).toMatchObject({ ok: false, verdicts: [{ reason: 'ok' }, {}, {}, { reason: 'ok' }] });
    expect(await checkClaim([], src, MEM_SENT)).toEqual({ ok: false, citations: [], verdicts: [] });
  });

  it('fails the claim when any one citation fails', async () => {
    const { src } = memSource();
    expect((await checkClaim([a, cite(20, 22, line(12))], src, MEM_SENT)).verdicts.map((v) => v.reason)).toEqual(['ok', 'quote_not_in_span']);
    expect((await checkClaim([a, cite(20, 22, line(12))], src, MEM_SENT)).ok).toBe(false);
    expect(await checkClaim([a, null], src, MEM_SENT)).toMatchObject({ ok: false, verdicts: [{ reason: 'ok' }, { reason: 'schema_invalid' }] });
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The content fixture at P, real git through git.ts, indexed as `cha index` does (inventory, then chunks).

const CONTENT = resolve('.fixtures/content');
const RC = resolve('.fixtures/repo-config');
const P = HEADS.content;
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const CONFIG = parseConfig({ generationModel: 'fixture-gen', embeddingModel: 'fixture-embed' });
const JAVA = 'src/main/java/org/fixture';
const PROPS = 'src/main/resources/application.properties'; // 130 lines, line i is fixture.setting.i=value-i
const OWNER = `${JAVA}/owner/OwnerController.java`;
const BROKEN = `${JAVA}/broken/Broken.java`;
const SECRETS = `${JAVA}/secrets/SecretsHolder.java`;
const CRLF = `${JAVA}/text/Crlf.java`;
const TABS = `${JAVA}/text/Tabs.java`;
const FIND_OWNER = 'public Owner findOwnerById(int id) {'; // OwnerController.java line 4
const props = (s: number, e = s) => Array.from({ length: e - s + 1 }, (_, k) => `fixture.setting.${s + k}=value-${s + k}`).join('\n');
const SLACK_RULE = spikeSecretSamples().find((x) => x.family === 'Slack')!.rule;

let dir: string;
let db: Database;
let snap: RepoRow; // index prefix '' (every kept file indexed)
let javaSnap: RepoRow; // index prefix src/main/java, inventory only

function snapshot(on: Database, indexPrefix: string, repo_root = CONTENT, sha = P): RepoRow {
  return upsertSnapshot(on, {
    repo_root, sha, commit_time_ms: Date.UTC(2026, 0, 2, 9), visibility: 'public', embed_model: 'fixture-embed',
    embed_dim: 768, embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: indexPrefix,
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cha-validator-'));
  db = open(join(dir, 'content.sqlite'), { create: true });
  snap = snapshot(db, '');
  const ctx: StageContext = { db, snapshot: snap, root: CONTENT, config: CONFIG, stats: {} };
  await chunkFiles(ctx, await inventory(ctx), WASM);
  javaSnap = snapshot(db, 'src/main/java');
  await inventory({ ...ctx, snapshot: javaSnap, config: { ...CONFIG, indexPrefix: 'src/main/java' } });
});
afterAll(async () => {
  db.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 }); // Windows: a git cat-file still exiting holds its folder
});

describe('checkCitation on the content fixture at P (06 TC-35 to TC-44, TC-79)', () => {
  const rows: [tc: string, citation: unknown, context: Context, want: Verdict][] = [
    ['TC-35 src/Missing.java', at('src/Missing.java', 1, 3, props(1)), null, r('path_not_found')],
    ['TC-36 lines 0-3', at(PROPS, 0, 3, props(1)), null, r('bad_range')],
    ['TC-36 lines 9-5', at(PROPS, 9, 5, props(5)), null, r('bad_range')],
    ['TC-36 lines n-(n+1)', at(PROPS, 130, 131, props(130)), null, r('bad_range')],
    ['TC-36 lines 1-1', at(PROPS, 1, 1, props(1)), null, ok(props(1), 1)],
    ['TC-36 lines n-n', at(PROPS, 130, 130, props(130)), null, ok(props(130), 130)],
    ['TC-36 lines 1-60', at(PROPS, 1, 60, props(30)), null, ok(props(30), 30)],
    ['TC-36 lines 1-61', at(PROPS, 1, 61, props(30)), null, SPAN_TOO_LONG],
    ['TC-37 quote of 12-14 cited as 20-22', at(PROPS, 20, 22, props(12, 14)), sent([PROPS, 1, 60]), r('quote_not_in_span')],
    ['TC-38 one identifier changed', at(OWNER, 4, 4, FIND_OWNER.replace('ById', 'ByName')), sent([OWNER, 4, 6]), r('quote_not_in_span')],
    ['TC-38 letter case changed', at(OWNER, 4, 4, FIND_OWNER.replace('Owner ', 'owner ')), sent([OWNER, 4, 6]), r('quote_not_in_span')],
    ['TC-38 control: the exact line', at(OWNER, 4, 4, FIND_OWNER), sent([OWNER, 4, 6]), ok(FIND_OWNER, 4)],
    ['TC-39 return; (7 characters)', at(BROKEN, 5, 5, 'return;'), sent([BROKEN, 1, 7]), r('quote_too_short')],
    ['TC-39 9 characters', at(OWNER, 8, 8, 'countOwne'), sent([OWNER, 8, 10]), r('quote_too_short')],
    ['TC-39 10 characters', at(OWNER, 8, 8, 'countOwner'), sent([OWNER, 8, 10]), ok('countOwner', 8)],
    ['TC-40 CRLF lines 3-4 quoted with LF', at(CRLF, 3, 4, 'public class Crlf {\n    public String lineEndings() {'), sent([CRLF, 1, 10]),
      ok('public class Crlf { public String lineEndings() {', 3, 4)],
    ['TC-40 CRLF lines 10-11', at(CRLF, 10, 11, 'public int count() { return 10; }'), sent([CRLF, 1, 10]), r('bad_range')],
    ['TC-41 tabs quoted with spaces, doubled spaces and edge newlines', at(TABS, 4, 5, '\n\npublic  int tabbed() {\n    return  42;\n\n'),
      sent([TABS, 1, 7]), ok('public int tabbed() { return 42;', 4, 5)],
    ['TC-42 quote of 12-14 cited 12-14', at(PROPS, 12, 14, props(12, 14)), sent([PROPS, 1, 60]), ok(norm(props(12, 14)), 12, 14)],
    ['TC-42 quote of 12-14 cited 12-13', at(PROPS, 12, 13, props(12, 14)), sent([PROPS, 1, 60]), r('quote_not_in_span')],
    ['TC-43 correct quote from a file not sent', at(OWNER, 4, 4, FIND_OWNER), sent([PROPS, 1, 60]), r('outside_context')],
    ['TC-43 sent file, outside its sent chunks', at(PROPS, 120, 122, props(120, 122)), sent([PROPS, 1, 60]), r('outside_context')],
    ['TC-44 58-63 with 1-60 and 51-110 sent', at(PROPS, 58, 63, props(58, 63)), sent([PROPS, 1, 60], [PROPS, 51, 110]), ok(norm(props(58, 63)), 58, 63)],
    ['TC-44 58-63 with only 1-60 sent', at(PROPS, 58, 63, props(58, 63)), sent([PROPS, 1, 60]), r('outside_context')],
    ['TC-79 quote with the e-mail placeholder', at(SECRETS, 5, 5, 'static final String ONCALL_EMAIL = "[REDACTED:email]";'),
      sent([SECRETS, 3, 6]), ok('static final String ONCALL_EMAIL = "[REDACTED:email]";', 5)],
    ['TC-79 the raw e-mail address', at(SECRETS, 5, 5, 'static final String ONCALL_EMAIL = "oncall-team@corp.invalid";'),
      sent([SECRETS, 3, 6]), r('quote_not_in_span')],
    ['TC-79 the Slack line with its placeholder', at(SECRETS, 4, 4, `SLACK_TOKEN = "[REDACTED:${SLACK_RULE}]";`),
      sent([SECRETS, 3, 6]), ok(`SLACK_TOKEN = "[REDACTED:${SLACK_RULE}]";`, 4)],
  ];

  it.each(rows)('%s', async (_, c, context, want) => {
    expect(await checkCitation(c, snapshotSource(db, snap), context)).toEqual(want);
  });

  it('TC-37: the cited text is re-read with git show <P>:<path>, once per file for one answer (git spy)', async () => {
    const src = snapshotSource(db, snap);
    expect(await checkCitation(at(PROPS, 20, 22, props(12, 14)), src, sent([PROPS, 1, 60]))).toEqual(r('quote_not_in_span'));
    expect(await checkCitation(at(PROPS, 12, 14, props(12, 14)), src, sent([PROPS, 1, 60]))).toMatchObject({ reason: 'ok' });
    expect(shows().map((argv) => argv.slice(-5))).toEqual([['show', '--no-ext-diff', '--no-textconv', `${P}:${PROPS}`, '--']]);
    expect(spawned()).toHaveLength(1); // the path and range checks used the files table, not git
  });

  it('TC-40: a CRLF file has 10 lines, none ending in \\r', async () => {
    const src = snapshotSource(db, snap);
    expect(src.lineCount(CRLF)).toBe(10);
    const lines = await src.lines(CRLF);
    expect(lines).toHaveLength(10);
    expect(lines.filter((l) => l.includes('\r'))).toEqual([]);
  });
});

describe('cited paths (TC-45, TC-46; SEC-06, D9): only indexed files, decided before any git call', () => {
  it.each(['../../etc/passwd', '/etc/passwd', 'C:\\Windows\\win.ini', 'src/../../x', 'src\\Owner.java', 'src/main\0/x', ''])(
    'TC-45 %j is path_not_found, with no git process', async (path) => {
      expect(await checkCitation(at(path, 1, 1, 'package org.fixture.owner;'), snapshotSource(db, snap), null)).toEqual(r('path_not_found'));
      expect(spawned()).toEqual([]);
    });

  it.each([
    ['.env', 'secret_path'], ['keys/dev.pem', 'secret_path'], ['vendor/lib/thirdparty.js', 'vendored'], ['link_out', 'not_regular'],
    ['data/huge.txt', 'too_large'], ['assets/logo.png', 'binary'], ['src/main/resources/static/app.bundle.js', 'long_lines'],
  ])('the tracked but skipped file %s (%s) is path_not_found, with no git process (TC-46 for link_out)', async (path, reason) => {
    expect(db.prepare('SELECT skip_reason FROM files WHERE repo_id = ? AND path = ?').get(snap.id, path)).toEqual({ skip_reason: reason });
    expect(await checkCitation(at(path, 1, 1, 'xxxxxxxxxxxx'), snapshotSource(db, snap), null)).toEqual(r('path_not_found'));
    expect(spawned()).toEqual([]);
  });

  it('the case variant of an indexed path and a file outside the index prefix are path_not_found, with no git process', async () => {
    const lower = 'src/main/java/org/fixture/owner/ownercontroller.java';
    expect(await checkCitation(at(lower, 4, 4, FIND_OWNER), snapshotSource(db, snap), null)).toEqual(r('path_not_found'));
    const outside = at('config/app-secrets.properties', 1, 1, '# Fixture settings with planted fake secrets');
    expect(snapshotSource(db, snap).lineCount(outside.path)).toEqual(expect.any(Number)); // indexed when the prefix is ''
    expect(await checkCitation(outside, snapshotSource(db, javaSnap), null)).toEqual(r('path_not_found'));
    expect(spawned()).toEqual([]);
    expect(await checkCitation(at(OWNER, 4, 4, FIND_OWNER), snapshotSource(db, javaSnap), null)).toEqual(ok(FIND_OWNER, 4)); // control
  });

  it('lines() refuses a path that is not an indexed file before starting git', async () => {
    await expect(snapshotSource(db, snap).lines('.env')).rejects.toThrow(/not an indexed file/);
    expect(spawned()).toEqual([]);
  });
});

describe('snapshotSource: the index-time text at the snapshot SHA (FR-22, SEC-03, FR-01)', () => {
  it('re-reads exactly what was indexed: every chunk equals its lines from the source, one git show per file (TC-47 core)', async () => {
    const chunks = db.prepare('SELECT path, start_line, end_line, text FROM chunks WHERE repo_id = ? ORDER BY path, start_line')
      .all(snap.id) as { path: string; start_line: number; end_line: number; text: string }[];
    const src = snapshotSource(db, snap);
    for (const c of chunks) {
      expect((await src.lines(c.path)).slice(c.start_line - 1, c.end_line).join('\n'), `${c.path}:${c.start_line}`).toBe(c.text);
    }
    expect(chunks.filter((c) => c.text.includes('[REDACTED:')).length).toBeGreaterThan(1); // redacted files are among them
    expect(shows()).toHaveLength(new Set(chunks.map((c) => c.path)).size);
  });

  it('reads the committed blob even where refs/replace swaps it (repo-config fixture)', async () => {
    const rcDb = open(join(dir, 'repo-config.sqlite'), { create: true }); // one repository per database file
    try {
      const rcSnap = snapshot(rcDb, '', RC, HEADS['repo-config']);
      await inventory({ db: rcDb, snapshot: rcSnap, root: RC, config: CONFIG, stats: {} });
      expect(await snapshotSource(rcDb, rcSnap).lines('a.txt')).toEqual(['one', '// change 3']);
    } finally {
      rcDb.close();
    }
  });

  it('raises, never returns a verdict, when the clone lacks the snapshot commit (sha_not_found)', async () => {
    const src = snapshotSource(db, snap, resolve('.fixtures/history'));
    await expect(checkCitation(at(OWNER, 4, 4, FIND_OWNER), src, null)).rejects.toMatchObject({ kind: 'invalid', code: 'sha_not_found' });
  });

  it('treats a blob whose line count differs from the files table as a bug', async () => {
    const set = db.prepare('UPDATE files SET line_count = ? WHERE repo_id = ? AND path = ?');
    set.run(22, javaSnap.id, OWNER);
    try {
      await expect(snapshotSource(db, javaSnap).lines(OWNER)).rejects.toThrow(/differs from the index/);
    } finally {
      set.run(21, javaSnap.id, OWNER);
    }
  });
});
