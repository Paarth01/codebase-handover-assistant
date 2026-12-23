// Analysis track (CHA-22, CHA-23, CHA-24): degree of authorship, knowledge islands, confidence warnings and the risk
// report, on the history and content fixtures (06 section 3.2). The hand-computed DOA table was written before the code.
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Ajv } from 'ajv';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  analyse, confidenceWarnings, doa, fileAuthors, isDoaAuthor, RISK_REPORT_SCHEMA, riskMarkdown, riskReport, withinOneEdit, type RiskReport,
} from '../../src/core/analysis.js';
import { parseConfig } from '../../src/core/config.js';
import { mine } from '../../src/core/gitmine.js';
import { inventory } from '../../src/core/ingest.js';
import { getSnapshot, open, setStats, setStatus, upsertSnapshot, type Database } from '../../src/core/store.js';
import { HEADS } from '../fixtures/heads.mjs';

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
      // P adds 15 of the 16 non-skipped files at the SHA (OwnerController.java came in commit 1).
      expect(JSON.parse(p.snapshot.warnings)).toEqual([
        { code: 'thin_history', commits: 2, authors: 1 },
        { code: 'imported_history', sha: HEADS.content, added: 15, files: 16 },
      ]);
    } finally {
      content.close();
    }
  });
});

describe('risk report (CHA-24, FR-13, FR-17)', () => {
  const tfThin = { value: null, status: 'inconclusive', authors_to_consult: [] };
  const outside = { in_doa_scope: false, doa_author_count: null, main_author: null, knowledge_island: false, no_clear_author: false,
    main_author_inactive: null, hotspot_rank: 'not computed' };
  const owned = (n: number, name: string, lastActive: string) => ({ in_doa_scope: true, doa_author_count: n,
    main_author: { display_name: name, last_active: lastActive }, knowledge_island: n === 1, no_clear_author: false,
    main_author_inactive: false, hotspot_rank: 'not computed' });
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
      files: [
        { path: 'README.md', module: '(root)', ...outside, revisions: 2 }, // .mailmap is skipped (SEC-13)
        { path: 'src/owner/OwnerDefaults.java', module: 'owner', ...outside, in_doa_scope: true, doa_author_count: 0, no_clear_author: true, revisions: 2 },
        { path: 'src/owner/OwnerMapper.java', module: 'owner', ...owned(1, 'Avery Lane', '2026-01-26'), revisions: 4 },
        { path: 'src/owner/OwnerService.java', module: 'owner', ...owned(1, 'Avery Lane', '2026-01-26'), revisions: 5 },
        { path: 'src/owner/OwnerValidator.java', module: 'owner', ...owned(1, 'Casey Hart', '2026-01-30'), revisions: 6 },
        { path: 'src/vet/VetRepository.java', module: 'vet', ...owned(1, 'Asha Rao', '2026-01-11'), revisions: 2 },
        { path: 'src/vet/VetSchedule.java', module: 'vet', ...owned(2, 'Avery Lane', '2026-01-26'), revisions: 6 }, // 3.9798 > 3.8905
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
  });

  it('TC-88 (SEC-12): names appear only in contact fields, in the JSON and the Markdown; no object takes extra fields', async () => {
    const { snapshot } = await indexed();
    const names = (db.prepare('SELECT display_name FROM authors').all() as { display_name: string }[]).map((r) => r.display_name);
    expect(names).toHaveLength(6);
    const r = riskReport(db, snapshot);
    const contact = [/^files\.\d+\.main_author\.display_name$/, /^(modules\.\d+\.)?truck_factor\.authors_to_consult\.\d+$/,
      /^excluded_identities\.\d+$/, /^warnings\.\d+\.names\.\d+$/];
    const strings: [string, string][] = [];
    const walk = (v: unknown, path: string): void => {
      if (typeof v === 'string') strings.push([path, v]);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
    };
    walk(JSON.parse(JSON.stringify(r)), '');
    const named = strings.filter(([, s]) => names.some((n) => s.includes(n)));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter(([p]) => !contact.some((c) => c.test(p)))).toEqual([]);
    // Markdown: a name only in the alias warning, the excluded-identities line or the Files table's contact column.
    const md = riskMarkdown(r);
    for (const line of md.split('\n').filter((l) => names.some((n) => l.includes(n.replace(/[[\]]/g, '\\$&'))))) {
      if (/^- Possible unmerged aliases: |^Excluded identities \(bots\): /.test(line)) continue;
      const cells = line.split(/(?<!\\)\|/).map((c) => c.trim());
      expect(cells.filter((c, i) => i !== 4 && names.some((n) => c.includes(n))), line).toEqual([]);
      expect(names).toContain(cells[4]);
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
    expect(md).toContain('| src/owner/OwnerService.java | owner | 1 | Avery Lane | 2026-01-26 | yes | no | not computed |');
    expect(md).toContain('| src/owner/OwnerDefaults.java | owner | 0 | none | | no | | not computed |');
    expect(md).toContain('Limits: git-only ownership');
    const full = riskMarkdown(riskReport(db, snapshot));
    expect(full).toContain('| \\(root\\) | 0 | 0 (n/a) | 0 | 0 (n/a) | inconclusive |');
    expect(full).toContain('| README.md | \\(root\\) | n/a (not source) | | | | | not computed |');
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
