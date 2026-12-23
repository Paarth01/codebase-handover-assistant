// Knowledge-risk analysis (04 sections 3.6.1-3.6.7; FR-12, FR-13, FR-16, FR-17, SEC-12): degree of authorship (DOA),
// knowledge islands, confidence warnings and the risk report. Reads and writes only the database: no git, no model.
import { ChaError } from './config';
import { escapeMd } from './redact';
import { keptFiles, listAuthors, setDoa, shares, type Database, type RepoRow, type Share } from './store';

// Avelino et al.'s DOA (03 FR-12; 04 section 3.6.1). Code constants, never settings, so results stay comparable with the
// reference tool (04 section 8.6).
const W = { base: 3.293, fa: 1.098, dl: 0.164, ac: 0.321 } as const;
const NORM_MIN = 0.75; // strictly greater
const ABS_MIN = 3.293; // greater or equal
/** DOA covers source files only (04 section 3.6.1, 06 section 3.2); README and COBOL get none. */
export const SOURCE_LANGUAGES: ReadonlySet<string> = new Set(['java', 'python']);
// Confidence thresholds (FR-16, FR-17; proposed, 04 section 8.6).
const MIN_COMMITS = 100;
const MIN_AUTHORS = 5;
const INACTIVE_MS = 180 * 86_400_000; // main author's last commit more than 180 days before the snapshot commit (strict)
const GENERATED_NAME = /^author-[0-9a-f]{8}$/; // gitmine.ts's stand-in for an empty name or one holding an e-mail
const MAX_DAY = Date.UTC(9999, 11, 31); // later commit dates show as 9999-12-31, so last_active stays YYYY-MM-DD

/** DOA = 3.293 + 1.098 FA + 0.164 DL - 0.321 ln(1 + AC), natural log (FR-12). */
export function doa(fa: 0 | 1, dl: number, ac: number): number {
  return W.base + W.fa * fa + W.dl * dl - W.ac * Math.log(1 + ac);
}

/** FR-12 (TC-20): normalised DOA above 0.75 and absolute DOA at least 3.293. */
export function isDoaAuthor(norm: number, abs: number): boolean {
  return norm > NORM_MIN && abs >= ABS_MIN;
}

/**
 * One file's non-bot rows (the caller drops bots; AC is the stored others_changes, which already leaves bots out): each
 * row's DOA, DOA over the file's top DOA, and whether it makes an author. A top DOA <= 0 makes nobody an author.
 */
export function fileAuthors(rows: { author_id: number; fa: 0 | 1; dl: number; ac: number }[])
  : { author_id: number; doa: number; norm: number; author: boolean }[] {
  const scored = rows.map((r) => ({ author_id: r.author_id, doa: doa(r.fa, r.dl, r.ac) }));
  const top = Math.max(...scored.map((s) => s.doa));
  return scored.map((s) => {
    const norm = top > 0 ? s.doa / top : 0;
    return { ...s, norm, author: isDoaAuthor(norm, s.doa) };
  });
}

/** Confidence warnings (04 section 3.6.5), structured; renderers write the sentence. vector_ceiling comes from embed.ts. */
export type RiskWarning =
  | { code: 'thin_history'; commits: number; authors: number }
  | { code: 'imported_history'; sha: string; added: number; files: number }
  | { code: 'possible_alias'; names: [string, string] }
  | { code: 'vector_ceiling'; floats: number; ceiling: number };

/** Levenshtein distance <= 1 (0 included) on trimmed, lower-cased names (Avelino et al.'s alias rule). O(length). */
export function withinOneEdit(a: string, b: string): boolean {
  let [s, t] = [a.trim().toLowerCase(), b.trim().toLowerCase()];
  if (s.length > t.length) [s, t] = [t, s];
  if (t.length - s.length > 1) return false;
  let i = 0;
  while (i < s.length && s[i] === t[i]) i++;
  return s.slice(s.length === t.length ? i + 1 : i) === t.slice(i + 1); // one substitution, or one insertion into s
}

/**
 * FR-16. `humans`: non-bot authors in ID order; `largestAdd`: the commit that started the most kept files (gitmine.ts).
 * Thin history: fewer than 100 commits or 5 non-bot authors. Imported history: one commit added more than half the files.
 * Possible alias: two names within one edit, warned about and never merged (DD-08); generated names are skipped.
 * ponytail: all pairs, O(n^2) in authors; group names by length first past a few thousand authors.
 */
export function confidenceWarnings(commits: number, humans: { id: number; display_name: string }[],
  largestAdd: { sha: string; added: number; files: number } | undefined): RiskWarning[] {
  const out: RiskWarning[] = [];
  if (commits < MIN_COMMITS || humans.length < MIN_AUTHORS) out.push({ code: 'thin_history', commits, authors: humans.length });
  if (largestAdd && largestAdd.added * 2 > largestAdd.files) {
    out.push({ code: 'imported_history', sha: largestAdd.sha, added: largestAdd.added, files: largestAdd.files });
  }
  const named = humans.filter((h) => !GENERATED_NAME.test(h.display_name));
  named.forEach((a, i) => {
    for (const b of named.slice(i + 1)) {
      if (withinOneEdit(a.display_name, b.display_name)) out.push({ code: 'possible_alias', names: [a.display_name, b.display_name] });
    }
  });
  return out;
}

/** Items by key, in first-seen order (Map.groupBy is ES2024; the project's lib is ES2022). */
function group<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const list = groups.get(key(item));
    if (list) list.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** What the analysis stage needs; the CLI's IndexContext fits as it is. */
export interface AnalysisContext { db: Database; snapshot: RepoRow; stats: Record<string, unknown>; warnings: object[] }

/**
 * Index stage `analysis` (04 section 3.4.1 step 4), after mining: DOA for every non-bot row of every kept source file
 * (bots and other files keep NULL), then the confidence warnings. Rewrites the snapshot's DOA columns on every run.
 */
export function analyse(ctx: AnalysisContext): void {
  const { db, snapshot } = ctx;
  const inScope = new Set(keptFiles(db, snapshot.id).filter((f) => SOURCE_LANGUAGES.has(f.language ?? '')).map((f) => f.id));
  const byFile = group(shares(db, snapshot.id).filter((s) => !s.is_bot && inScope.has(s.file_id)), (s) => s.file_id);
  setDoa(db, snapshot.id, [...byFile].flatMap(([fileId, rows]) =>
    fileAuthors(rows.map((r) => ({ author_id: r.author_id, fa: r.created_file, dl: r.changes, ac: r.others_changes })))
      .map((a) => ({ file_id: fileId, author_id: a.author_id, doa: a.doa, doa_norm: a.norm, is_doa_author: a.author ? 1 as const : 0 as const }))));
  const humans = listAuthors(db, snapshot.id).filter((a) => !a.is_bot);
  const largestAdd = ctx.stats.largest_add as { sha: string; added: number; files: number } | undefined; // gitmine.ts
  ctx.warnings.push(...confidenceWarnings(Number(ctx.stats.commits), humans, largestAdd));
  ctx.stats.doa_files = byFile.size; // also marks that this stage ran: riskReport refuses a snapshot without it
}

// ---------------------------------------------------------------------------------------------------------------
// Risk report (FR-17): `cha risk` prints it as JSON or Markdown; the Knowledge Risk tree (M3) and packs (M4) reuse it.

export interface TruckFactorResult {
  value: number | null;
  status: 'computed' | 'inconclusive' | 'not computed'; // D7: at M2 'inconclusive' under thin history, else 'not computed'
  authors_to_consult: string[];
}
export interface ModuleRisk {
  module: string; files: number; // files: DOA-scope (source) files in the module
  knowledge_islands: number; islands_pct: number | null; // percentages to 0.1, null when the module has no source file
  inactive_islands: number;
  no_clear_author: number; no_clear_author_pct: number | null;
  truck_factor: TruckFactorResult;
}
export interface FileRisk {
  path: string; module: string; in_doa_scope: boolean;
  doa_author_count: number | null; // null outside DOA scope
  main_author: { display_name: string; last_active: string } | null; // last_active: UTC date of the author's last commit
  knowledge_island: boolean; no_clear_author: boolean;
  main_author_inactive: boolean | null; // null without a main author
  hotspot_rank: number | 'not computed'; // CHA-37 (M4)
  revisions: number; // non-bot commits
}
export interface RiskReport {
  snapshot_id: number; sha: string; module: string | null;
  truck_factor: TruckFactorResult; warnings: RiskWarning[];
  excluded_identities: string[]; // bot display names
  modules: ModuleRisk[]; // islands share, highest first (no source file last), then name
  files: FileRisk[]; // every non-skipped file, by path
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0); // code-unit order, independent of the locale

/**
 * FR-17 (R1-R11): one result per module and per non-skipped file, from the database alone. Names appear only in
 * contact fields (main_author, authors_to_consult, excluded_identities, warnings[].names) and never next to a figure
 * about that person (SEC-12). Throws not_ready for a snapshot that is not ready, reindex_needed for one indexed before
 * the analysis stage existed, and unknown_module (SEC-06).
 */
export function riskReport(db: Database, snapshot: RepoRow, module?: string): RiskReport {
  if (snapshot.status !== 'ready') {
    throw new ChaError('conflict', 'not_ready', `Snapshot ${snapshot.id} is ${snapshot.status}, not ready: re-run cha index to complete it.`);
  }
  // A ready snapshot from Week 1 code has no DOA and no warnings, and re-indexing returns it unchanged (no migrations, 04).
  if ((JSON.parse(snapshot.stats) as { doa_files?: number }).doa_files === undefined) {
    throw new ChaError('conflict', 'reindex_needed', `Snapshot ${snapshot.id} was indexed before knowledge-risk analysis existed: `
      + 'remove it with cha purge and index again with cha index.');
  }
  const kept = keptFiles(db, snapshot.id);
  if (module !== undefined && !kept.some((f) => f.module === module)) {
    throw new ChaError('invalid', 'unknown_module', `Snapshot ${snapshot.id} has no module ${JSON.stringify(module)}.`);
  }
  const authors = new Map(listAuthors(db, snapshot.id).map((a) => [a.id, a]));
  const owners = group(shares(db, snapshot.id).filter((s) => s.is_doa_author), (s) => s.file_id); // in author ID order
  const warnings = JSON.parse(snapshot.warnings) as RiskWarning[];
  const thin = warnings.some((w) => w.code === 'thin_history');
  // D7: the truck factor is a status at M2 (FR-16, FR-17); its value and people come with CHA-35 (M3).
  const truckFactor = (): TruckFactorResult => ({ value: null, status: thin ? 'inconclusive' : 'not computed', authors_to_consult: [] });

  const files = kept.filter((f) => module === undefined || f.module === module).map((f): FileRisk => {
    const scope = SOURCE_LANGUAGES.has(f.language ?? '');
    const doaAuthors = owners.get(f.id) ?? [];
    // Main author: the highest DOA; on a tie the lower author ID, first seen in history (04 section 3.6.3).
    const top = doaAuthors.reduce<Share | undefined>((m, s) => (m && m.doa! >= s.doa! ? m : s), undefined);
    const main = top && authors.get(top.author_id);
    return {
      path: f.path, module: f.module, in_doa_scope: scope, doa_author_count: scope ? doaAuthors.length : null,
      main_author: main ? { display_name: main.display_name, last_active: new Date(Math.min(main.last_commit_at, MAX_DAY)).toISOString().slice(0, 10) } : null,
      knowledge_island: scope && doaAuthors.length === 1, no_clear_author: scope && doaAuthors.length === 0,
      main_author_inactive: main ? snapshot.commit_time_ms - main.last_commit_at > INACTIVE_MS : null,
      hotspot_rank: 'not computed', revisions: f.revisions,
    };
  });

  const modules = [...group(files, (f) => f.module)].map(([name, list]): ModuleRisk => {
    const scoped = list.filter((f) => f.in_doa_scope);
    const islands = scoped.filter((f) => f.knowledge_island);
    const none = scoped.filter((f) => f.no_clear_author).length;
    const pct = (n: number) => (scoped.length === 0 ? null : Math.round((1000 * n) / scoped.length) / 10);
    return {
      module: name, files: scoped.length, knowledge_islands: islands.length, islands_pct: pct(islands.length),
      inactive_islands: islands.filter((f) => f.main_author_inactive).length, no_clear_author: none, no_clear_author_pct: pct(none),
      truck_factor: truckFactor(),
    };
  }).sort((a, b) => (b.islands_pct ?? -1) - (a.islands_pct ?? -1) || byText(a.module, b.module)); // R14; TF ascending joins at M3

  const excluded = [...authors.values()].filter((a) => a.is_bot).sort((a, b) => byText(a.display_name, b.display_name) || a.id - b.id);
  return {
    snapshot_id: snapshot.id, sha: snapshot.sha, module: module ?? null, truck_factor: truckFactor(), warnings,
    excluded_identities: excluded.map((a) => a.display_name), modules, files,
  };
}

// The documented JSON Schema (draft-07) of RiskReport, the output of `cha risk --json` (FR-17; 04 section 3.6.7).
// Every object is closed and every field required, so no per-person score, count or DOA value can be added (SEC-12,
// TC-88), and no completion or sign-off field exists (TC-58). Names refuse "@" (SEC-13). Validated with Ajv in tests.
const COUNT = { type: 'integer', minimum: 0 };
const SHA = { type: 'string', pattern: '^([0-9a-f]{40}|[0-9a-f]{64})$' };
const NAME = { type: 'string', minLength: 1, pattern: '^[^@]*$' };
const TEXT = { type: 'string', minLength: 1 };
const PCT = { anyOf: [{ type: 'null' }, { type: 'number', minimum: 0, maximum: 100 }] };
const closed = (properties: Record<string, object>) =>
  ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const warning = (code: RiskWarning['code'], fields: Record<string, object>) => closed({ code: { const: code }, ...fields });
const TRUCK_FACTOR = {
  description: "M2: value null and status 'inconclusive' under thin history, else 'not computed' (value with CHA-35, M3).",
  ...closed({ value: { anyOf: [{ type: 'null' }, COUNT] }, status: { enum: ['computed', 'inconclusive', 'not computed'] },
    authors_to_consult: { type: 'array', items: NAME } }),
};
export const RISK_REPORT_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'CHA knowledge-risk report (cha risk --json)',
  ...closed({
    snapshot_id: { type: 'integer', minimum: 1 },
    sha: SHA,
    module: { description: 'The --module filter, or null for the whole repository.', anyOf: [{ type: 'null' }, TEXT] },
    truck_factor: TRUCK_FACTOR,
    warnings: { type: 'array', items: { oneOf: [
      warning('thin_history', { commits: COUNT, authors: COUNT }),
      warning('imported_history', { sha: SHA, added: COUNT, files: COUNT }),
      warning('possible_alias', { names: { type: 'array', minItems: 2, maxItems: 2, items: NAME } }),
      warning('vector_ceiling', { floats: COUNT, ceiling: COUNT }),
    ] } },
    excluded_identities: { description: 'Bot identities, left out of authorship (FR-11).', type: 'array', items: NAME },
    modules: { type: 'array', items: closed({
      module: TEXT, files: COUNT, knowledge_islands: COUNT, islands_pct: PCT, inactive_islands: COUNT, no_clear_author: COUNT,
      no_clear_author_pct: PCT, truck_factor: TRUCK_FACTOR,
    }) },
    files: { type: 'array', items: closed({
      path: TEXT, module: TEXT, in_doa_scope: { type: 'boolean' }, doa_author_count: { anyOf: [{ type: 'null' }, COUNT] },
      main_author: { anyOf: [{ type: 'null' }, closed({ display_name: NAME, last_active: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } })] },
      knowledge_island: { type: 'boolean' }, no_clear_author: { type: 'boolean' },
      main_author_inactive: { anyOf: [{ type: 'null' }, { type: 'boolean' }] },
      hotspot_rank: { anyOf: [{ type: 'integer', minimum: 1 }, { const: 'not computed' }] }, revisions: COUNT,
    }) },
  }),
};

const LIMITS = 'Limits: git-only ownership misses review, meeting and social knowledge; accuracy falls at higher truck factors.';
const tfText = (t: TruckFactorResult) => (t.status === 'computed' ? String(t.value) : t.status);
const share = (n: number, pct: number | null) => `${n} (${pct === null ? 'n/a' : `${pct}%`})`;
const yesNo = (b: boolean | null) => (b === null ? '' : b ? 'yes' : 'no');
const row = (cells: (string | number)[]) => `|${cells.map((c) => (c === '' ? ' ' : ` ${c} `)).join('|')}|`;

function warningText(w: RiskWarning): string {
  switch (w.code) {
    case 'thin_history':
      return `Thin history: ${w.commits} commits, ${w.authors} non-bot authors (below ${MIN_COMMITS} or ${MIN_AUTHORS}): truck factor is inconclusive.`;
    case 'imported_history':
      return `Possible imported history: commit ${w.sha} added ${w.added} of the ${w.files} files at this snapshot.`;
    case 'possible_alias': // .mailmap at the SHA is the remedy; cha index --mailmap is not built (D8)
      return `Possible unmerged aliases: ${escapeMd(w.names[0])} / ${escapeMd(w.names[1])}. Map them in the repository's .mailmap.`;
    case 'vector_ceiling':
      return `Vector ceiling: ${w.floats} stored floats exceed ${w.ceiling}; vector search may be slow.`;
  }
}

/** The report as Markdown, for `cha risk` and later packs (04 section 3.12.2). Every name, path and module through escapeMd (SEC-05). */
export function riskMarkdown(r: RiskReport): string {
  const tf = r.truck_factor;
  const people = tf.authors_to_consult.length > 0 ? tf.authors_to_consult.map(escapeMd).join(', ') : 'not computed';
  return [
    '# Knowledge risk', '',
    `Snapshot ${r.snapshot_id} at ${r.sha}.${r.module === null ? '' : ` Module: ${escapeMd(r.module)}.`}`, '',
    `Truck factor (repository): ${tfText(tf)}${tf.status === 'inconclusive' ? ' (thin history)' : ''}. People to consult: ${people}.`, '',
    ...(r.warnings.length > 0 ? ['Warnings:', '', ...r.warnings.map((w) => `- ${warningText(w)}`), ''] : []),
    `Excluded identities (bots): ${r.excluded_identities.map(escapeMd).join(', ') || 'none'}`, '',
    '## Modules', '',
    row(['Module', 'Files', 'Knowledge islands', 'Inactive islands', 'No clear author', 'Truck factor']),
    row(Array<string>(6).fill('---')),
    ...r.modules.map((m) => row([escapeMd(m.module), m.files, share(m.knowledge_islands, m.islands_pct), m.inactive_islands,
      share(m.no_clear_author, m.no_clear_author_pct), tfText(m.truck_factor)])),
    '', '## Files', '',
    row(['File', 'Module', 'DOA authors', 'Main author (contact)', 'Last active', 'Island', 'Main author inactive', 'Hotspot rank']),
    row(Array<string>(8).fill('---')),
    ...r.files.map((f) => row([escapeMd(f.path), escapeMd(f.module), f.doa_author_count ?? 'n/a (not source)',
      f.main_author ? escapeMd(f.main_author.display_name) : f.in_doa_scope ? 'none' : '', f.main_author?.last_active ?? '',
      f.in_doa_scope ? yesNo(f.knowledge_island) : '', yesNo(f.main_author_inactive), f.hotspot_rank])),
    '', LIMITS, '',
  ].join('\n');
}
