// Analysis track (CHA-22, CHA-23, CHA-24): degree of authorship, knowledge islands, confidence warnings and the risk
// report, on the history and content fixtures (06 section 3.2). The hand-computed DOA table was written before the code.
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  analyse, confidenceWarnings, doa, fileAuthors, hotspotRanks, isDoaAuthor, moduleOrder, RISK_REPORT_SCHEMA, riskMarkdown, riskReport, riskTree,
  truckFactor, withinOneEdit, type ModuleRisk, type RiskNode, type RiskReport, type RiskWarning,
} from '../../src/core/analysis.js';
import { parseConfig } from '../../src/core/config.js';
import { mine } from '../../src/core/gitmine.js';
import { inventory } from '../../src/core/ingest.js';
import { getSnapshot, open, setStats, setStatus, upsertSnapshot, type Database, type RepoRow } from '../../src/core/store.js';
import { HEADS } from '../fixtures/heads.mjs';
import { cha } from './harness.mjs';

const HISTORY = resolve('.fixtures/history');
const CONTENT = resolve('.fixtures/content');
const SALT = 'unit-test-salt';
const DAY = 86_400_000;
const day = (n: number) => Date.UTC(2026, 0, n, 9); // history commit n (06 section 3.1)

// 06 section 3.2, by hand: DOA = 3.293 + 1.098 FA + 0.164 DL - 0.321 ln(1 + AC), to 4 places. For example F1 Avery:
// 3.293 + 1.098 + 0.164 x 4 - 0.321 x ln 2 = 5.047 - 0.2225 = 4.8245. Norm = DOA / the file's top DOA. An author has
// norm > 0.75 and DOA >= 3.293 (FR-12). TC-19 compares within 0.0005, so the values match to 3 decimal places.
// [path, developer, FA, DL, AC, DOA, norm, author]
const TABLE: [string, string, 0 | 1, number, number, number, number, boolean][] = [
  ['src/owner/OwnerService.java', 'Avery Lane', 1, 4, 1, 4.8245, 1, true], // F1: rename followed (else 4.4965)
  ['src/owner/OwnerService.java', 'Blake Moss', 0, 1, 4, 2.9404, 0.6095, false],
  ['src/vet/VetSchedule.java', 'Avery Lane', 1, 1, 5, 3.9798, 1, true], // F2: two authors
  ['src/vet/VetSchedule.java', 'Blake Moss', 0, 5, 1, 3.8905, 0.9776, true],
  ['src/owner/OwnerValidator.java', 'Casey Hart', 1, 2, 4, 4.2024, 1, true], // F3
  ['src/owner/OwnerValidator.java', 'Avery Lane', 0, 2, 4, 3.1044, 0.7387, false],
  ['src/owner/OwnerValidator.java', 'Blake Moss', 0, 2, 4, 3.1044, 0.7387, false],
  ['src/owner/OwnerMapper.java', 'Avery Lane', 1, 3, 1, 4.6605, 1, true], // F4: A. Lane merged into Avery
  ['src/owner/OwnerMapper.java', 'Casey Hart', 0, 1, 3, 3.0120, 0.6463, false],
  ['src/owner/OwnerDefaults.java', 'Avery Lane', 0, 1, 1, 3.2345, 1, false], // F5: bot creator; DOA < 3.293
  ['src/owner/OwnerDefaults.java', 'Blake Moss', 0, 1, 1, 3.2345, 1, false],
  ['src/vet/VetRepository.java', 'Asha Rao', 1, 1, 1, 4.3325, 1, true], // F6
  ['src/vet/VetRepository.java', 'Asha Rae', 0, 1, 1, 3.2345, 0.7466, false],
];

let dir: string;
let db: Database;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-analysis-'));
  db = open(join(dir, 'history.sqlite'), { create: true });
});
afterEach(async () => {
  if (db.isOpen) db.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

/** Runs inventory, mine and analysis as `cha index` does (no chunks or vectors: the report reads neither), then marks it ready. */
async function indexed(root = HISTORY, sha = HEADS.history, { moduleRoot = 'src', indexPrefix = '', time = day(30), into = db } = {}) {
  const snapshot = upsertSnapshot(into, {
    repo_root: root, sha, commit_time_ms: time, visibility: 'public', embed_model: 'm', embed_dim: 4, embed_prefix_version: 'none',
    grammar_versions: '{}', module_root: moduleRoot, index_prefix: indexPrefix,
  });
  const ctx = {
    db: into, snapshot, root, salt: SALT, config: parseConfig({ generationModel: 'g', embeddingModel: 'm', moduleRoot, indexPrefix }),
    stats: {} as Record<string, unknown>, warnings: [] as object[],
  };
  await inventory(ctx);
  await mine(ctx);
  analyse(ctx);
  setStats(into, snapshot.id, ctx.stats, ctx.warnings);
  setStatus(into, snapshot.id, 'ready');
  return { ctx, snapshot: getSnapshot(into, snapshot.id) };
}

/** The snapshot with thin_history dropped from its warnings: 06 TC-22's "thin-history check bypassed" (the fixture has 30 commits). */
const thick = (s: RepoRow): RepoRow =>
  ({ ...s, warnings: JSON.stringify((JSON.parse(s.warnings) as RiskWarning[]).filter((w) => w.code !== 'thin_history')) });

type Stored = { path: string; name: string; is_bot: number; doa: number | null; norm: number | null; author: number };
const stored = (id: number) => db.prepare(`SELECT f.path, a.display_name AS name, a.is_bot, fa.doa, fa.doa_norm AS norm,
    fa.is_doa_author AS author FROM file_authorship fa JOIN files f ON f.id = fa.file_id JOIN authors a ON a.id = fa.author_id
  WHERE fa.repo_id = ? ORDER BY f.path, a.id`).all(id) as Stored[];

describe('degree of authorship (CHA-22, FR-12)', () => {
  it('TC-20: an author needs norm > 0.75 and DOA >= 3.293', () => {
    expect([[0.75, 4.0], [0.7501, 4.0], [1.0, 3.293], [1.0, 3.2929]].map(([norm, abs]) => isDoaAuthor(norm!, abs!)))
      .toEqual([false, true, true, false]);
  });

  it('TC-19: the formula and per-file normalisation give the hand-computed table to 3 decimals and its author sets', () => {
    for (const [, , fa, dl, ac, value] of TABLE) expect(Math.abs(doa(fa, dl, ac) - value)).toBeLessThan(0.0005);
    const files = [...new Set(TABLE.map((r) => r[0]))];
    expect(files).toHaveLength(6);
    for (const file of files) {
      const rows = TABLE.filter((r) => r[0] === file);
      const got = fileAuthors(rows.map(([, , fa, dl, ac], i) => ({ author_id: i + 1, fa, dl, ac })));
      got.forEach((g, i) => {
        expect(Math.abs(g.doa - rows[i]![5])).toBeLessThan(0.0005);
        expect(Math.abs(g.norm - rows[i]![6])).toBeLessThan(0.0005);
      });
      expect(got.filter((g) => g.author).map((g) => g.author_id)).toEqual(rows.flatMap((r, i) => (r[7] ? [i + 1] : [])));
    }
  });

  it('nobody qualifies when the top DOA is not positive (04 section 3.6.1)', () => {
    expect(fileAuthors([{ author_id: 1, fa: 0, dl: 1, ac: 100_000 }])).toEqual([{ author_id: 1, doa: expect.any(Number) as unknown, norm: 0, author: false }]);
    expect(fileAuthors([])).toEqual([]);
  });

  it('the analysis stage stores the table for F1-F6; bots and files outside DOA scope stay NULL; a re-run is identical (NFR-04)', async () => {
    const { snapshot } = await indexed();
    const rows = stored(snapshot.id);
    for (const [path, name, , , , value, norm, author] of TABLE) {
      const row = rows.find((r) => r.path === path && r.name === name)!;
      expect(Math.abs(row.doa! - value), `${path} ${name}`).toBeLessThan(0.0005);
      expect(Math.abs(row.norm! - norm)).toBeLessThan(0.0005);
      expect(row.author).toBe(author ? 1 : 0);
    }
    // The bot created F5 (FA 1, DL 1, AC 2 would be 4.2023, the sole author) but has no DOA; README is not source, and
    // .mailmap is skipped (SEC-13), so it has no rows.
    expect(rows.filter((r) => r.doa === null).map((r) => [r.path, r.name])).toEqual([
      ['README.md', 'Avery Lane'], ['README.md', 'Casey Hart'], ['src/owner/OwnerDefaults.java', 'dependabot[bot]'],
    ]);
    expect(rows.filter((r) => r.doa === null).every((r) => r.norm === null && r.author === 0)).toBe(true);
    expect(rows).toHaveLength(TABLE.length + 3);
    analyse({ db, snapshot, stats: JSON.parse(snapshot.stats) as Record<string, unknown>, warnings: [] });
    expect(stored(snapshot.id)).toEqual(rows);
  });
});

describe('confidence warnings (CHA-23, FR-16)', () => {
  const humans = (...names: string[]) => names.map((display_name, i) => ({ id: i + 1, display_name }));
  const five = humans('Ann', 'Bob', 'Cy', 'Di', 'Ed');

  it('thin history below 100 commits or 5 non-bot authors; imported history above half the files', () => {
    expect(confidenceWarnings(100, five, undefined)).toEqual([]);
    expect(confidenceWarnings(99, five, undefined)).toEqual([{ code: 'thin_history', commits: 99, authors: 5 }]);
    expect(confidenceWarnings(100, five.slice(0, 4), undefined)).toEqual([{ code: 'thin_history', commits: 100, authors: 4 }]);
    const sha = 'a'.repeat(40);
    expect(confidenceWarnings(100, five, { sha, added: 4, files: 8 })).toEqual([]);
    expect(confidenceWarnings(100, five, { sha, added: 5, files: 8 })).toEqual([{ code: 'imported_history', sha, added: 5, files: 8 }]);
  });

  it('possible aliases: names within one edit, case and outer spaces ignored, generated names skipped, pairs in ID order', () => {
    expect(confidenceWarnings(100, humans('Ann', 'Bob', 'Cy', 'Di', 'Ed', 'Asha Rao', 'Asha Rae', ' asha rao', 'author-1a2b3c4d', 'author-1a2b3c4e'), undefined))
      .toEqual([
        { code: 'possible_alias', names: ['Asha Rao', 'Asha Rae'] },
        { code: 'possible_alias', names: ['Asha Rao', ' asha rao'] }, // distance 0: one name, two e-mails
        { code: 'possible_alias', names: ['Asha Rae', ' asha rao'] },
      ]);
  });

  it.each([
    ['Asha Rao', 'Asha Rae', true], ['same', 'same', true], ['Ann', 'ANN', true], ['ab', 'abc', true], ['abc', 'ab', true],
    ['ac', 'abc', true], ['abc', 'xbc', true], ['', 'a', true], ['ab', 'abcd', false], ['abc', 'xyz', false], ['abcd', 'abdc', false],
  ])('withinOneEdit(%j, %j) is %s', (a, b, expected) => expect(withinOneEdit(a, b)).toBe(expected));

  it('TC-25: history warns thin history (30 commits) and names the Asha Rao / Asha Rae pair; content P warns imported history', async () => {
    const { snapshot } = await indexed();
    expect(JSON.parse(snapshot.warnings)).toEqual([
      { code: 'thin_history', commits: 30, authors: 5 },
      { code: 'possible_alias', names: ['Asha Rao', 'Asha Rae'] },
    ]);
    const content = open(join(dir, 'content.sqlite'), { create: true });
    try {
      const p = await indexed(CONTENT, HEADS.content, { moduleRoot: '', into: content });
      // P adds 16 of the 17 non-skipped files at the SHA (OwnerController.java came in commit 1).
      expect(JSON.parse(p.snapshot.warnings)).toEqual([
        { code: 'thin_history', commits: 2, authors: 1 },
        { code: 'imported_history', sha: HEADS.content, added: 16, files: 17 },
      ]);
    } finally {
      content.close();
    }
  });
});

describe('truck factor (CHA-35, FR-14, E12; TC-22)', () => {
  const sets = (o: Record<number, number[]>) => new Map(Object.entries(o).map(([a, fs]) => [Number(a), new Set(fs)]));

  it("TC-22: the greedy algorithm on 06 section 3.2's DOA authors gives repository 2, owner 1, vet 3", () => {
    // Author IDs in history order: Avery Lane 1, Casey Hart 2, dependabot 3, Blake Moss 4, Asha Rao 5; files F1-F6 as 1-6.
    expect(truckFactor(sets({ 1: [1, 2, 4], 2: [3], 4: [2], 5: [6] }), 6)).toEqual({ tf: 2, removed: [1, 2] }); // 5 >= 3, 3 >= 3, 2 < 3
    expect(truckFactor(sets({ 1: [1, 4], 2: [3] }), 4)).toEqual({ tf: 1, removed: [1] }); // owner: F1, F3, F4, F5
    expect(truckFactor(sets({ 1: [2], 4: [2], 5: [6] }), 2)).toEqual({ tf: 3, removed: [1, 4, 5] }); // vet: F2, F6
  });

  it('TC-22: no DOA author is 0; a tie in authored files removes the lower ID first; exactly half covered removes one more', () => {
    expect(truckFactor(new Map(), 3)).toEqual({ tf: 0, removed: [] });
    expect(truckFactor(sets({ 7: [1], 3: [2] }), 4)).toEqual({ tf: 1, removed: [3] });
    const half = sets({ 1: [1, 2, 3], 2: [4, 5] });
    expect(truckFactor(half, 10)).toEqual({ tf: 1, removed: [1] }); // 5 of 10 is not fewer than 50%
    expect(truckFactor(half, 11)).toEqual({ tf: 0, removed: [] }); // 5 of 11 is
  });

  it('modules: islands share first, then a computed truck factor ascending, then the rest, then name (FR-43)', () => {
    const m = (module: string, islands: number | null, value: number | null): ModuleRisk => ({
      module, files: 1, knowledge_islands: 0, islands_pct: islands, inactive_islands: 0, no_clear_author: 0, no_clear_author_pct: 0,
      truck_factor: value === null ? { value, status: 'inconclusive', authors_to_consult: [] } : { value, status: 'computed', authors_to_consult: [] },
    });
    const list = [m('a', 50, null), m('f', 50, 3), m('c', 50, 1), m('d', 80, 9), m('e', null, null), m('b', 50, 3)];
    expect(list.sort(moduleOrder).map((x) => x.module)).toEqual(['d', 'c', 'b', 'f', 'a', 'e']);
  });
});

describe('churn hotspots (CHA-37, FR-15, 04 section 3.6.4; TC-24)', () => {
  it('TC-24 (a): per module, revisions descending; a revision tie goes to the larger file (proposed), an equal size to the path', () => {
    const f = (path: string, module: string, revisions: number, line_count: number) => ({ path, module, revisions, line_count });
    const list = [
      f('a/Aaa.java', 'a', 7, 10), f('b/One.java', 'b', 1, 5), f('a/Bbb.java', 'a', 7, 300), // the tie: Bbb is larger, so it ranks first
      f('a/Top.java', 'a', 9, 1), f('a/Ddd.java', 'a', 2, 50), f('a/Ccc.java', 'a', 2, 50), f('b/Two.java', 'b', 0, 900),
    ];
    const ranks = { 'a/Top.java': 1, 'a/Bbb.java': 2, 'a/Aaa.java': 3, 'a/Ccc.java': 4, 'a/Ddd.java': 5, 'b/One.java': 1, 'b/Two.java': 2 };
    expect(Object.fromEntries(hotspotRanks(list))).toEqual(ranks);
    expect(Object.fromEntries(hotspotRanks([...list].reverse()))).toEqual(ranks); // the input order changes nothing
    expect(hotspotRanks([])).toEqual(new Map());
  });

  it('TC-24 (b): the history fixture in 06 section 3.2\'s order (owner F3, F1, F4, F5; vet F2, F6), every kept file ranked in its module', async () => {
    const { snapshot } = await indexed();
    const order = (module: string) => riskReport(db, snapshot).files.filter((f) => f.module === module)
      .sort((a, b) => Number(a.hotspot_rank) - Number(b.hotspot_rank)).map((f) => [f.path, f.revisions, f.hotspot_rank]);
    expect(order('owner')).toEqual([['src/owner/OwnerValidator.java', 6, 1], ['src/owner/OwnerService.java', 5, 2],
      ['src/owner/OwnerMapper.java', 4, 3], ['src/owner/OwnerDefaults.java', 2, 4]]);
    expect(order('vet')).toEqual([['src/vet/VetSchedule.java', 6, 1], ['src/vet/VetRepository.java', 2, 2]]);
    expect(order('(root)')).toEqual([['README.md', 2, 1]]); // not source, still ranked (DL-38); .mailmap and vendor/ are skipped
    expect(riskReport(db, snapshot, 'vet').files.map((f) => [f.path, f.hotspot_rank])) // per module, so --module changes no rank
      .toEqual([['src/vet/VetRepository.java', 2], ['src/vet/VetSchedule.java', 1]]);
    // A revision tie read from the database: the larger file (files.line_count) first, an equal size by path.
    const set = (path: string, revisions: number, lines: number) =>
      db.prepare('UPDATE files SET revisions = ?, line_count = ? WHERE repo_id = ? AND path = ?').run(revisions, lines, snapshot.id, path);
    set('src/owner/OwnerMapper.java', 5, 10);
    set('src/owner/OwnerService.java', 5, 900);
    expect(order('owner').map((r) => r[0])).toEqual(['src/owner/OwnerValidator.java', 'src/owner/OwnerService.java', 'src/owner/OwnerMapper.java',
      'src/owner/OwnerDefaults.java']);
    set('src/owner/OwnerService.java', 5, 10);
    expect(order('owner').map((r) => r[0])).toEqual(['src/owner/OwnerValidator.java', 'src/owner/OwnerMapper.java', 'src/owner/OwnerService.java',
      'src/owner/OwnerDefaults.java']);
  });
});

describe('risk report (CHA-24, FR-13, FR-17)', () => {
  const tfThin = { value: null, status: 'inconclusive', authors_to_consult: [] };
  const outside = { in_doa_scope: false, doa_author_count: null, main_author: null, knowledge_island: false, no_clear_author: false,
    main_author_inactive: null };
  const owned = (n: number, name: string, lastActive: string) => ({ in_doa_scope: true, doa_author_count: n,
    main_author: { display_name: name, last_active: lastActive }, knowledge_island: n === 1, no_clear_author: false,
    main_author_inactive: false });
  const ajv = new Ajv();
  const valid = ajv.compile(RISK_REPORT_SCHEMA);

  it('lists every module and non-skipped file once, with islands, main authors and the M2 truck-factor status (TC-21, TC-26, TC-18)', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, snapshot);
    expect(r).toEqual({
      snapshot_id: snapshot.id, sha: HEADS.history, module: null, truck_factor: tfThin,
      warnings: [{ code: 'thin_history', commits: 30, authors: 5 }, { code: 'possible_alias', names: ['Asha Rao', 'Asha Rae'] }],
      excluded_identities: ['dependabot[bot]'],
      modules: [ // islands share, highest first; a module with no source file last
        { module: 'owner', files: 4, knowledge_islands: 3, islands_pct: 75, inactive_islands: 0, no_clear_author: 1, no_clear_author_pct: 25, truck_factor: tfThin },
        { module: 'vet', files: 2, knowledge_islands: 1, islands_pct: 50, inactive_islands: 0, no_clear_author: 0, no_clear_author_pct: 0, truck_factor: tfThin },
        { module: '(root)', files: 0, knowledge_islands: 0, islands_pct: null, inactive_islands: 0, no_clear_author: 0, no_clear_author_pct: null, truck_factor: tfThin },
      ],
      files: [ // hotspot_rank: TC-24 (b), 06 section 3.2
        { path: 'README.md', module: '(root)', ...outside, hotspot_rank: 1, revisions: 2 }, // .mailmap is skipped (SEC-13)
        { path: 'src/owner/OwnerDefaults.java', module: 'owner', ...outside, in_doa_scope: true, doa_author_count: 0, no_clear_author: true, hotspot_rank: 4, revisions: 2 },
        { path: 'src/owner/OwnerMapper.java', module: 'owner', ...owned(1, 'Avery Lane', '2026-01-26'), hotspot_rank: 3, revisions: 4 },
        { path: 'src/owner/OwnerService.java', module: 'owner', ...owned(1, 'Avery Lane', '2026-01-26'), hotspot_rank: 2, revisions: 5 },
        { path: 'src/owner/OwnerValidator.java', module: 'owner', ...owned(1, 'Casey Hart', '2026-01-30'), hotspot_rank: 1, revisions: 6 },
        { path: 'src/vet/VetRepository.java', module: 'vet', ...owned(1, 'Asha Rao', '2026-01-11'), hotspot_rank: 2, revisions: 2 },
        { path: 'src/vet/VetSchedule.java', module: 'vet', ...owned(2, 'Avery Lane', '2026-01-26'), hotspot_rank: 1, revisions: 6 }, // 3.9798 > 3.8905
      ],
    });
    expect(valid(r), JSON.stringify(valid.errors)).toBe(true);
  });

  it('--module narrows modules and files and keeps the repository fields (FR-13: 3 islands, 75%; 1 no clear author, 25%)', async () => {
    const { snapshot } = await indexed();
    const all = riskReport(db, snapshot);
    const owner = riskReport(db, snapshot, 'owner');
    expect(owner).toEqual({ ...all, module: 'owner', modules: [all.modules[0]], files: all.files.filter((f) => f.module === 'owner') });
    expect(owner.modules[0]).toMatchObject({ knowledge_islands: 3, islands_pct: 75, no_clear_author: 1, no_clear_author_pct: 25 });
    expect(valid(owner)).toBe(true);
    expect(() => riskReport(db, snapshot, 'nope')).toThrow(expect.objectContaining({ kind: 'invalid', code: 'unknown_module' }));
    expect(() => riskReport(db, snapshot, 'Owner')).toThrow(expect.objectContaining({ code: 'unknown_module' })); // exact name
  });

  it('TC-22: with the thin-history check bypassed: repository 2, owner 1, vet 3, people by name; (root) not computed', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, thick(snapshot));
    expect(r.truck_factor).toEqual({ value: 2, status: 'computed', authors_to_consult: ['Avery Lane', 'Casey Hart'] });
    expect(r.modules.map((m) => [m.module, m.truck_factor])).toEqual([
      ['owner', { value: 1, status: 'computed', authors_to_consult: ['Avery Lane'] }],
      // Removed in the order Avery Lane, Blake Moss, Asha Rao; shown by name, so the list ranks nobody (SEC-12).
      ['vet', { value: 3, status: 'computed', authors_to_consult: ['Asha Rao', 'Avery Lane', 'Blake Moss'] }],
      ['(root)', { value: null, status: 'not computed', authors_to_consult: [] }],
    ]);
    expect(valid(r), JSON.stringify(valid.errors)).toBe(true);
    expect(riskReport(db, thick(snapshot), 'vet').truck_factor).toEqual(r.truck_factor); // the top level stays repository-level
    const md = riskMarkdown(r);
    expect(md).toContain('Truck factor (repository): 2. People to consult: Avery Lane, Casey Hart.');
    expect(md).toContain('| vet | 2 | 1 (50%) | 0 | 0 (0%) | 3 |');
    expect(md).toContain('| \\(root\\) | 0 | 0 (n/a) | 0 | 0 (n/a) | not computed |');
    expect(riskMarkdown({ ...r, truck_factor: { value: 0, status: 'computed', authors_to_consult: [] } }))
      .toContain('Truck factor (repository): 0. People to consult: none.');
  });

  it('TC-26: the schema takes a computed truck factor only with an integer value, any other only with null and no people', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, thick(snapshot));
    const withTf = (truck_factor: unknown) => ({ ...r, truck_factor });
    expect([
      { value: 0, status: 'computed', authors_to_consult: [] }, { value: null, status: 'not computed', authors_to_consult: [] },
    ].map((t) => valid(withTf(t)))).toEqual([true, true]);
    expect([
      { value: null, status: 'computed', authors_to_consult: [] }, { value: 1.5, status: 'computed', authors_to_consult: [] },
      { value: 2, status: 'inconclusive', authors_to_consult: [] }, { value: null, status: 'not computed', authors_to_consult: ['Avery Lane'] },
      { value: 1, status: 'computed', authors_to_consult: ['a@b.invalid'] },
    ].map((t) => valid(withTf(t)))).toEqual([false, false, false, false, false]);
  });

  it('refuses a snapshot that is not ready (FR-08)', async () => {
    const { snapshot } = await indexed();
    for (const status of ['indexing', 'failed'] as const) {
      expect(() => riskReport(db, { ...snapshot, status })).toThrow(expect.objectContaining({ kind: 'conflict', code: 'not_ready' }));
    }
  });

  it('refuses a ready snapshot indexed before the analysis stage existed (Week 1): reindex_needed, never a wrong report', async () => {
    const { snapshot } = await indexed();
    const stats = JSON.parse(snapshot.stats) as Record<string, unknown>;
    delete stats.doa_files; // Week 1's stages wrote no analysis stats, no DOA columns and no confidence warnings
    expect(() => riskReport(db, { ...snapshot, stats: JSON.stringify(stats), warnings: '[]' }))
      .toThrow(expect.objectContaining({ kind: 'conflict', code: 'reindex_needed', message: expect.stringContaining('cha purge') as unknown }));
  });

  it('main author inactive: more than 180 days before the snapshot commit, strictly (04 section 3.6.3)', async () => {
    const { snapshot } = await indexed();
    const at = (ms: number) => riskReport(db, { ...snapshot, commit_time_ms: ms });
    const exactly = at(day(11) + 180 * DAY); // Asha Rao's last commit was day 11
    expect(exactly.files.find((f) => f.path === 'src/vet/VetRepository.java')!.main_author_inactive).toBe(false);
    const later = at(day(11) + 180 * DAY + 1);
    expect(later.files.filter((f) => f.main_author_inactive).map((f) => f.path)).toEqual(['src/vet/VetRepository.java']);
    expect(later.modules.map((m) => [m.module, m.inactive_islands])).toEqual([['owner', 0], ['vet', 1], ['(root)', 0]]);
  });

  it('main author: the highest DOA; on a tie the lower author ID, first seen in history (04 section 3.6.3)', async () => {
    const { snapshot } = await indexed();
    const F2 = 'src/vet/VetSchedule.java'; // DOA authors Avery Lane (ID 1) and Blake Moss (ID 4)
    const setDoa = (value: number, who = '%') => db.prepare(`UPDATE file_authorship SET doa = ? WHERE repo_id = ?
        AND file_id = (SELECT id FROM files WHERE repo_id = ? AND path = ?)
        AND author_id IN (SELECT id FROM authors WHERE repo_id = ? AND display_name LIKE ?)`).run(value, snapshot.id, snapshot.id, F2, snapshot.id, who);
    const main = () => riskReport(db, snapshot).files.find((f) => f.path === F2)!.main_author!.display_name;
    setDoa(9);
    expect(main()).toBe('Avery Lane');
    setDoa(9.5, 'Blake Moss');
    expect(main()).toBe('Blake Moss');
  });

  it('TC-106: indexing with an index prefix gives the same report (DD-12)', async () => {
    const { snapshot } = await indexed();
    const prefixed = await indexed(HISTORY, HEADS.history, { indexPrefix: 'src/owner' });
    expect(prefixed.snapshot.id).not.toBe(snapshot.id);
    expect({ ...riskReport(db, prefixed.snapshot), snapshot_id: snapshot.id }).toEqual(riskReport(db, snapshot));
    // The computed truck factor too (FR-14 over every kept source file, inside the prefix or not).
    expect({ ...riskReport(db, thick(prefixed.snapshot)), snapshot_id: snapshot.id }).toEqual(riskReport(db, thick(snapshot)));
  });

  it('TC-88 (SEC-12): names appear only in contact fields, in the JSON and the Markdown, also with a computed truck factor; no object takes extra fields', async () => {
    const { snapshot } = await indexed();
    const names = (db.prepare('SELECT display_name FROM authors').all() as { display_name: string }[]).map((r) => r.display_name);
    expect(names).toHaveLength(6);
    const contact = [/^files\.\d+\.main_author\.display_name$/, /^(modules\.\d+\.)?truck_factor\.authors_to_consult\.\d+$/,
      /^excluded_identities\.\d+$/, /^warnings\.\d+\.names\.\d+$/];
    for (const r of [riskReport(db, snapshot), riskReport(db, thick(snapshot))]) { // M2's thin report and CHA-35's computed one
      const strings: [string, string][] = [];
      const walk = (v: unknown, path: string): void => {
        if (typeof v === 'string') strings.push([path, v]);
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
      };
      walk(JSON.parse(JSON.stringify(r)), '');
      const named = strings.filter(([, s]) => names.some((n) => s.includes(n)));
      expect(named.length).toBeGreaterThan(0);
      expect(named.filter(([p]) => !contact.some((c) => c.test(p)))).toEqual([]);
      // Markdown: a name only in the alias warning, the excluded-identities line, after "People to consult:" or in the
      // Files table's contact column.
      const md = riskMarkdown(r);
      for (const line of md.split('\n').filter((l) => names.some((n) => l.includes(n.replace(/[[\]]/g, '\\$&'))))) {
        if (/^- Possible unmerged aliases: |^Excluded identities \(bots\): /.test(line)) continue;
        if (line.startsWith('Truck factor (repository): ')) {
          expect(line).toMatch(/^Truck factor \(repository\): \d+\. People to consult: [^.]+\.$/);
          continue;
        }
        const cells = line.split(/(?<!\\)\|/).map((c) => c.trim());
        expect(cells.filter((c, i) => i !== 4 && names.some((n) => c.includes(n))), line).toEqual([]);
        expect(names).toContain(cells[4]);
      }
    }
    // Every object in the schema is closed, so no per-person score, rank, count or DOA can be added to an output.
    const open: string[] = [];
    const check = (s: unknown, path: string): void => {
      if (!s || typeof s !== 'object') return;
      const o = s as Record<string, unknown>;
      if ((o.type === 'object' || 'properties' in o) && o.additionalProperties !== false) open.push(path);
      for (const [k, x] of Object.entries(o)) check(x, `${path}/${k}`);
    };
    check(RISK_REPORT_SCHEMA, '#');
    expect(open).toEqual([]);
    expect(JSON.stringify(RISK_REPORT_SCHEMA)).not.toMatch(/doa"|score|complete|sign_?off|commits_by/i);
  });

  it('the schema rejects a per-person field, a wrong type and an e-mail-like name (TC-26, SEC-13)', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, snapshot);
    const copy = () => JSON.parse(JSON.stringify(r)) as RiskReport & Record<string, unknown>;
    const withDoa = copy();
    (withDoa.files[3]!.main_author as unknown as Record<string, unknown>).doa = 4.66;
    const badPct = copy();
    (badPct.modules[0] as unknown as Record<string, unknown>).islands_pct = '75';
    const email = copy();
    email.excluded_identities = ['bot@example.invalid'];
    const extraWarning = copy();
    (extraWarning.warnings[0] as unknown as Record<string, unknown>).names = ['Avery Lane', 'Casey Hart'];
    expect([withDoa, badPct, email, extraWarning, { ...copy(), complete: true }].map((x) => valid(x))).toEqual([false, false, false, false, false]);
    const rank = (hotspot_rank: unknown) => { const c = copy(); (c.files[0] as unknown as Record<string, unknown>).hotspot_rank = hotspot_rank; return valid(c); };
    expect(['not computed', 0, 1.5, '1', null].map(rank)).toEqual([false, false, false, false, false]); // CHA-37: always a rank from 1
    expect(rank(7)).toBe(true);
  });

  it('Markdown: the M2 report as text, every name and path escaped (SEC-05, 04 section 3.10.7)', async () => {
    const { snapshot } = await indexed();
    const md = riskMarkdown(riskReport(db, snapshot, 'owner'));
    expect(md).toContain(`# Knowledge risk\n\nSnapshot ${snapshot.id} at ${HEADS.history}. Module: owner.\n`);
    expect(md).toContain('Truck factor (repository): inconclusive (thin history). People to consult: not computed.');
    expect(md).toContain('- Thin history: 30 commits, 5 non-bot authors (below 100 or 5): truck factor is inconclusive.');
    expect(md).toContain("- Possible unmerged aliases: Asha Rao / Asha Rae. Map them in the repository's .mailmap.");
    expect(md).toContain('Excluded identities (bots): dependabot\\[bot\\]');
    expect(md).toContain('| owner | 4 | 3 (75%) | 0 | 1 (25%) | inconclusive |');
    expect(md).toContain('| src/owner/OwnerService.java | owner | 1 | Avery Lane | 2026-01-26 | yes | no | 2 |');
    expect(md).toContain('| src/owner/OwnerDefaults.java | owner | 0 | none | | no | | 4 |');
    expect(md).toContain('Limits: git-only ownership');
    const full = riskMarkdown(riskReport(db, snapshot));
    expect(full).toContain('| \\(root\\) | 0 | 0 (n/a) | 0 | 0 (n/a) | inconclusive |');
    expect(full).toContain('| README.md | \\(root\\) | n/a (not source) | | | | | 1 |');
    const other = riskMarkdown({ ...riskReport(db, snapshot), truck_factor: { value: null, status: 'not computed', authors_to_consult: [] },
      excluded_identities: [], warnings: [{ code: 'imported_history', sha: 'b'.repeat(40), added: 15, files: 16 }, { code: 'vector_ceiling', floats: 9, ceiling: 8 }] });
    expect(other).toContain('Truck factor (repository): not computed. People to consult: not computed.');
    expect(other).toContain(`- Possible imported history: commit ${'b'.repeat(40)} added 15 of the 16 files at this snapshot.`);
    expect(other).toContain('- Vector ceiling: 9 stored floats exceed 8; vector search may be slow.');
    expect(other).toContain('Excluded identities (bots): none');

    // A hostile name and path render as literal text: no link, image, HTML or extra table cell.
    const hostile = 'x | [y](https://example.invalid) <script>';
    const base = riskReport(db, snapshot, 'vet');
    const evil: RiskReport = {
      ...base, warnings: [{ code: 'possible_alias', names: [hostile, '![i](https://example.invalid/i.png)'] }], excluded_identities: [hostile],
      files: [{ ...base.files[0]!, path: 'src/vet/a|b_*c*.java', main_author: { display_name: hostile, last_active: '2026-01-11' } }],
    };
    const text = riskMarkdown(evil);
    expect(text).toContain('x \\| \\[y\\]\\(https://example.invalid\\) \\<script\\>');
    expect(text).toContain('\\!\\[i\\]\\(https://example.invalid/i.png\\)');
    expect(text).not.toMatch(/(?<!\\)[[<!]|(?<!\\)\]\(/);
    const row = text.split('\n').find((l) => l.startsWith('| src/vet/'))!;
    expect(row.split(/(?<!\\)\|/)).toHaveLength(10); // 8 cells between 9 bars
    expect(row).toContain('src/vet/a\\|b\\_\\*c\\*.java');
  });
});

describe('Knowledge Risk tree (CHA-77; FR-43, SEC-12; TC-114, TC-88 and TC-58 tree parts)', () => {
  // cha risk --json on the indexed() snapshot: the embedding key it was stored with selects it (DD-15).
  const CLI = { CHA_GENERATION_MODEL: 'g', CHA_EMBEDDING_MODEL: 'm', CHA_EMBEDDING_DIMENSION: '4' };
  const cliRisk = async () => {
    const run = await cha(['risk', '--db', join(dir, 'history.sqlite'), '--json'], CLI);
    expect([run.code, run.err]).toEqual([0, '']);
    return JSON.parse(run.out) as RiskReport;
  };
  const walk = (nodes: RiskNode[]): RiskNode[] => nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);
  const texts = (n: RiskNode) => [n.label, n.description, n.tooltip].filter((s): s is string => s !== undefined);

  it('TC-114 (unit part): renders cha risk --json for history; owner at 75% with 3 island and 1 no-clear-author file nodes', async () => {
    await indexed();
    const r = await cliRisk();
    const tree = riskTree(r);
    expect(tree.map((n) => [n.kind, n.label])).toEqual([['repository', 'Repository'], ['warnings', 'Warnings'], ['module', 'owner'],
      ['module', 'vet'], ['module', '(root)'], ['excluded', 'Excluded identities (bots)']]);
    expect(tree[0]!.description).toBe(`truck factor inconclusive · commit ${HEADS.history.slice(0, 7)}`);
    expect(tree[0]!.tooltip).toContain('Truck factor: inconclusive (thin history)');
    expect(tree[0]!.tooltip).not.toContain('People to consult'); // only for a computed truck factor
    const [owner, vet, root] = tree.slice(2, 5) as [RiskNode, RiskNode, RiskNode];
    expect([owner.description, vet.description, root.description]).toEqual(['75% islands (3 of 4) · truck factor inconclusive',
      '50% islands (1 of 2) · truck factor inconclusive', 'no source files · truck factor inconclusive']);
    expect([owner.data, vet.data, root.data]).toEqual(r.modules); // the report's own objects, in its order
    expect(owner.children!.map((f) => f.data)).toEqual(r.files.filter((f) => f.module === 'owner'));
    expect(owner.children!.map((f) => [f.label, f.path, f.description])).toEqual([
      ['OwnerDefaults.java', 'src/owner/OwnerDefaults.java', 'no clear author · 0 DOA authors · hotspot 4'],
      ['OwnerMapper.java', 'src/owner/OwnerMapper.java', 'island · 1 DOA author · main Avery Lane, last active 2026-01-26, active · hotspot 3'],
      ['OwnerService.java', 'src/owner/OwnerService.java', 'island · 1 DOA author · main Avery Lane, last active 2026-01-26, active · hotspot 2'],
      ['OwnerValidator.java', 'src/owner/OwnerValidator.java', 'island · 1 DOA author · main Casey Hart, last active 2026-01-30, active · hotspot 1'],
    ]);
    expect(vet.children!.map((f) => f.description)).toEqual(['island · 1 DOA author · main Asha Rao, last active 2026-01-11, active · hotspot 2',
      '2 DOA authors · main Avery Lane, last active 2026-01-26, active · hotspot 1']);
    expect(root.children!.map((f) => [f.label, f.description])).toEqual([['README.md', 'not source (no DOA) · hotspot 1']]);
    expect(owner.children![2]!.tooltip!.split('\n')).toEqual(['src/owner/OwnerService.java', 'Module: owner', 'DOA authors: 1', 'Knowledge island: yes',
      'Main author (contact): Avery Lane, last active 2026-01-26',
      'Main author inactive (last commit more than 180 days before the snapshot commit): no', 'Hotspot rank: 2']);
    expect(tree[1]!.description).toBe('2');
    expect(tree[1]!.children!.map((w) => w.label)).toEqual([ // plain text: no Markdown backslashes
      'Thin history: 30 commits, 5 non-bot authors (below 100 or 5): truck factor is inconclusive.',
      "Possible unmerged aliases: Asha Rao / Asha Rae. Map them in the repository's .mailmap.",
    ]);
    expect(tree[5]!.description).toBe('dependabot[bot]');
    expect(walk(tree).flatMap((n) => n.path ?? [])).toEqual(['src/owner/OwnerDefaults.java', 'src/owner/OwnerMapper.java', 'src/owner/OwnerService.java',
      'src/owner/OwnerValidator.java', 'src/vet/VetRepository.java', 'src/vet/VetSchedule.java', 'README.md']); // every file once
  });

  it('TC-88 and TC-89 (tree part): names only in contact positions, no person node, no "@"; TC-58: no completion or sign-off', async () => {
    const { snapshot } = await indexed();
    const names = (db.prepare('SELECT display_name FROM authors').all() as { display_name: string }[]).map((r) => r.display_name);
    for (const r of [await cliRisk(), riskReport(db, thick(snapshot))]) { // M2's thin report and CHA-35's computed one
      const nodes = walk(riskTree(r));
      expect(new Set(nodes.map((n) => n.kind))).toEqual(new Set(['repository', 'warnings', 'warning', 'module', 'file', 'excluded']));
      expect(nodes.filter((n) => names.includes(n.label))).toEqual([]); // no node is a person
      for (const n of nodes) {
        const named = (s: string) => names.some((name) => s.includes(name));
        expect(texts(n).filter((s) => s.includes('@'))).toEqual([]);
        expect(texts(n).filter((s) => /complete|sign.?off/i.test(s))).toEqual([]);
        expect(Object.keys(n).filter((k) => /complete|sign.?off|score|rank|commits/i.test(k))).toEqual([]);
        if (n.kind === 'file' || n.kind === 'excluded') continue; // main author (contact) and the bot identities
        if (n.kind === 'warning') {
          expect(!named(n.label) || n.label.startsWith('Possible unmerged aliases: '), n.label).toBe(true);
          continue;
        }
        expect(named(n.label) || named(n.description ?? ''), `${n.kind} ${n.label}`).toBe(false);
        expect((n.tooltip ?? '').split('\n').filter((l) => named(l) && !l.startsWith('People to consult: ')), n.label).toEqual([]);
      }
    }
  });

  it('a computed truck factor shows its value, with the people to consult in the tooltip only; the tree never re-sorts modules', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, thick(snapshot)); // repository 2 (Avery Lane, Casey Hart), owner 1, vet 3
    const tree = riskTree(r);
    expect(tree[0]!.description).toBe(`truck factor 2 · commit ${HEADS.history.slice(0, 7)}`);
    expect(tree[0]!.tooltip!.split('\n').slice(1, 3)).toEqual(['Truck factor: 2', 'People to consult: Avery Lane, Casey Hart']);
    expect(tree.slice(2, 5).map((m) => m.description)).toEqual(['75% islands (3 of 4) · truck factor 1', '50% islands (1 of 2) · truck factor 3',
      'no source files · truck factor not computed']);
    expect(tree[4]!.tooltip).not.toContain('People to consult');
    expect(riskTree({ ...r, truck_factor: { value: 0, status: 'computed', authors_to_consult: [] } })[0]!.tooltip).toContain('People to consult: none');
    const reversed = riskTree({ ...r, modules: [...r.modules].reverse() });
    expect(reversed.slice(2, 5).map((m) => m.label)).toEqual(['(root)', 'vet', 'owner']);
    const quiet = riskTree({ ...r, warnings: [], excluded_identities: [] });
    expect([quiet[1]!.description, quiet[1]!.children, quiet[5]!.description]).toEqual(['none', [], 'none']);
  });

  it('inactive main authors and names with Markdown characters are shown as plain text', async () => {
    const { snapshot } = await indexed();
    const r = riskReport(db, { ...snapshot, commit_time_ms: day(11) + 181 * DAY }); // Asha Rao inactive (04 section 3.6.3)
    const vet = riskTree(r).find((n) => n.label === 'vet')!;
    expect(vet.children![0]!.description).toBe('island · 1 DOA author · main Asha Rao, last active 2026-01-11, inactive · hotspot 2');
    expect(vet.tooltip).toContain('Inactive knowledge islands: 1');
    const odd = riskTree({ ...r, warnings: [{ code: 'possible_alias', names: ['a_b*', '[c]'] }], excluded_identities: ['x[bot]', 'y[bot]'] });
    expect(odd[1]!.children![0]!.label).toBe("Possible unmerged aliases: a_b* / [c]. Map them in the repository's .mailmap.");
    expect(odd.at(-1)!.description).toBe('x[bot], y[bot]');
  });
});
