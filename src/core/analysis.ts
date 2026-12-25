// Knowledge-risk analysis (04 sections 3.6.1-3.6.7; FR-12 to FR-17, SEC-12): degree of authorship (DOA), knowledge islands,
// truck factor, churn hotspots, confidence warnings and the risk report. Reads and writes only the database: no git, no model.
import { ChaError } from './config';
import { escapeMd } from './redact';
import { keptFiles, listAuthors, setDoa, shares, type Database, type KeptFile, type RepoRow, type Share } from './store';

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
/** A main author is inactive when their last commit is more than this many days before the snapshot commit (strict). */
export const INACTIVE_DAYS = 180;
const INACTIVE_MS = INACTIVE_DAYS * 86_400_000;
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

/** What the analysis stage needs; ingest.ts's IndexContext fits as it is. */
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

/**
 * FR-14 (04 section 3.6.2): Avelino et al.'s greedy truck factor. `authored`: author ID -> the files they are a DOA author
 * of (non-empty sets); `nFiles`: every DOA-scope file of the scope, those with no clear author included. Authors are ranked
 * once by authored files, a tie to the lower ID (first seen in history), and removed until the rest cover fewer than half
 * the files. The caller never passes nFiles 0, which would remove everyone.
 * ponytail: O(TF x authored pairs) per scope; fine for thousands of files.
 */
export function truckFactor(authored: Map<number, Set<number>>, nFiles: number): { tf: number; removed: number[] } {
  const remaining = [...authored.keys()].sort((a, b) => authored.get(b)!.size - authored.get(a)!.size || a - b);
  const removed: number[] = [];
  while (remaining.length > 0) {
    const covered = new Set<number>();
    for (const a of remaining) for (const f of authored.get(a)!) covered.add(f);
    if (covered.size < 0.5 * nFiles) break; // "fewer than 50%": exactly half removes one more author
    removed.push(remaining.shift()!);
  }
  return { tf: removed.length, removed };
}

/**
 * CHA-35 (E12): 'computed' with the greedy value and its people by name; 'inconclusive' under thin history (FR-16); 'not
 * computed' for a scope with no DOA-scope file. Only 'computed' has a value or people.
 */
export interface TruckFactorResult {
  value: number | null;
  status: 'computed' | 'inconclusive' | 'not computed';
  authors_to_consult: string[]; // display names in code-unit order, never removal order, which ranks people (SEC-12)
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
  hotspot_rank: number; // FR-15 (CHA-37): 1 = most revisions in the module (hotspotRanks)
  revisions: number; // non-bot commits
}
export interface RiskReport {
  snapshot_id: number; sha: string; module: string | null;
  truck_factor: TruckFactorResult; warnings: RiskWarning[];
  excluded_identities: string[]; // bot display names
  modules: ModuleRisk[]; // in moduleOrder
  files: FileRisk[]; // every non-skipped file, by path
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0); // code-unit order, independent of the locale

/** FR-43 (R14, E12): islands share, highest first (no source file last), then a computed truck factor ascending, then the rest, then name. */
export function moduleOrder(a: ModuleRisk, b: ModuleRisk): number {
  const [ta, tb] = [a.truck_factor.value ?? Infinity, b.truck_factor.value ?? Infinity]; // compared, never subtracted (Infinity - Infinity)
  return (b.islands_pct ?? -1) - (a.islands_pct ?? -1) || (ta < tb ? -1 : ta > tb ? 1 : 0) || byText(a.module, b.module);
}

/**
 * FR-15 (04 section 3.6.4; CHA-37, DL-38): each file's churn-hotspot rank within its module, 1 first: revisions (non-bot commits)
 * descending, then line count descending (proposed), then path in code-unit order, so every rank is distinct. The caller passes
 * every kept file, so source and non-source files rank together and skipped ones (binary, vendored, ...) never do.
 */
export function hotspotRanks(files: { path: string; module: string; revisions: number; line_count: number }[]): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const list of group(files, (f) => f.module).values()) { // group's lists are new arrays: the input is never re-sorted
    list.sort((a, b) => b.revisions - a.revisions || b.line_count - a.line_count || byText(a.path, b.path)).forEach((f, i) => ranks.set(f.path, i + 1));
  }
  return ranks;
}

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
  /** FR-14 for one scope: its DOA-scope file IDs, each file's DOA authors restricted to them (E12). */
  const tfOf = (fileIds: number[]): TruckFactorResult => {
    if (thin || fileIds.length === 0) return { value: null, status: thin ? 'inconclusive' : 'not computed', authors_to_consult: [] };
    const authored = new Map<number, Set<number>>();
    for (const id of fileIds) for (const s of owners.get(id) ?? []) authored.set(s.author_id, (authored.get(s.author_id) ?? new Set()).add(id));
    const { tf, removed } = truckFactor(authored, fileIds.length);
    return { value: tf, status: 'computed', authors_to_consult: removed.map((id) => authors.get(id)!.display_name).sort(byText) };
  };
  const scopeIds = (list: KeptFile[]) => list.filter((f) => SOURCE_LANGUAGES.has(f.language ?? '')).map((f) => f.id);
  const ranks = hotspotRanks(kept); // per module, so --module changes no rank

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
      hotspot_rank: ranks.get(f.path)!, revisions: f.revisions,
    };
  });

  const keptBy = group(kept, (f) => f.module);
  const modules = [...group(files, (f) => f.module)].map(([name, list]): ModuleRisk => {
    const scoped = list.filter((f) => f.in_doa_scope);
    const islands = scoped.filter((f) => f.knowledge_island);
    const none = scoped.filter((f) => f.no_clear_author).length;
    const pct = (n: number) => (scoped.length === 0 ? null : Math.round((1000 * n) / scoped.length) / 10);
    return {
      module: name, files: scoped.length, knowledge_islands: islands.length, islands_pct: pct(islands.length),
      inactive_islands: islands.filter((f) => f.main_author_inactive).length, no_clear_author: none, no_clear_author_pct: pct(none),
      truck_factor: tfOf(scopeIds(keptBy.get(name)!)),
    };
  }).sort(moduleOrder);

  const excluded = [...authors.values()].filter((a) => a.is_bot).sort((a, b) => byText(a.display_name, b.display_name) || a.id - b.id);
  return { // the top-level truck factor covers the whole snapshot, also with --module
    snapshot_id: snapshot.id, sha: snapshot.sha, module: module ?? null, truck_factor: tfOf(scopeIds(kept)), warnings,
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
  description: "FR-14: 'computed' with the greedy value and the people to consult by name; 'inconclusive' under thin history "
    + "(FR-16) or 'not computed' for a scope with no source file, with value null and no people.",
  oneOf: [
    closed({ value: COUNT, status: { const: 'computed' }, authors_to_consult: { type: 'array', items: NAME } }),
    closed({ value: { type: 'null' }, status: { enum: ['inconclusive', 'not computed'] }, authors_to_consult: { type: 'array', maxItems: 0 } }),
  ],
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
      hotspot_rank: { description: 'FR-15: rank within the module by revisions, then line count, then path; 1 first.', type: 'integer', minimum: 1 },
      revisions: COUNT,
    }) },
  }),
};

const LIMITS = 'Limits: git-only ownership misses review, meeting and social knowledge; accuracy falls at higher truck factors.';
const tfText = (t: TruckFactorResult) => (t.status === 'computed' ? String(t.value) : t.status);
const share = (n: number, pct: number | null) => `${n} (${pct === null ? 'n/a' : `${pct}%`})`;
const yesNo = (b: boolean | null) => (b === null ? '' : b ? 'yes' : 'no');
const row = (cells: (string | number)[]) => `|${cells.map((c) => (c === '' ? ' ' : ` ${c} `)).join('|')}|`;

/** A warning's sentence. `esc` makes a name safe for the output: Markdown escaping by default, none for the plain-text tree. */
function warningText(w: RiskWarning, esc: (s: string) => string = escapeMd): string {
  switch (w.code) {
    case 'thin_history':
      return `Thin history: ${w.commits} commits, ${w.authors} non-bot authors (below ${MIN_COMMITS} or ${MIN_AUTHORS}): truck factor is inconclusive.`;
    case 'imported_history':
      return `Possible imported history: commit ${w.sha} added ${w.added} of the ${w.files} files at this snapshot.`;
    case 'possible_alias': // .mailmap at the SHA is the remedy; cha index --mailmap is not built (D8)
      return `Possible unmerged aliases: ${esc(w.names[0])} / ${esc(w.names[1])}. Map them in the repository's .mailmap.`;
    case 'vector_ceiling':
      return `Vector ceiling: ${w.floats} stored floats exceed ${w.ceiling}; vector search may be slow.`;
  }
}

/**
 * The report as Markdown, for `cha risk` and packs (04 section 3.12.2), its title at heading level `depth` (a pack's section is
 * 2) and the tables one below. Every name, path and module through escapeMd (SEC-05).
 */
export function riskMarkdown(r: RiskReport, depth = 1): string {
  const tf = r.truck_factor;
  const people = tf.status === 'computed' ? tf.authors_to_consult.map(escapeMd).join(', ') || 'none' : 'not computed';
  const h = '#'.repeat(depth);
  return [
    `${h} Knowledge risk`, '',
    `Snapshot ${r.snapshot_id} at ${r.sha}.${r.module === null ? '' : ` Module: ${escapeMd(r.module)}.`}`, '',
    `Truck factor (repository): ${tfText(tf)}${tf.status === 'inconclusive' ? ' (thin history)' : ''}. People to consult: ${people}.`, '',
    ...(r.warnings.length > 0 ? ['Warnings:', '', ...r.warnings.map((w) => `- ${warningText(w)}`), ''] : []),
    `Excluded identities (bots): ${r.excluded_identities.map(escapeMd).join(', ') || 'none'}`, '',
    `${h}# Modules`, '',
    row(['Module', 'Files', 'Knowledge islands', 'Inactive islands', 'No clear author', 'Truck factor']),
    row(Array<string>(6).fill('---')),
    ...r.modules.map((m) => row([escapeMd(m.module), m.files, share(m.knowledge_islands, m.islands_pct), m.inactive_islands,
      share(m.no_clear_author, m.no_clear_author_pct), tfText(m.truck_factor)])),
    '', `${h}# Files`, '',
    row(['File', 'Module', 'DOA authors', 'Main author (contact)', 'Last active', 'Island', 'Main author inactive', 'Hotspot rank']),
    row(Array<string>(8).fill('---')),
    ...r.files.map((f) => row([escapeMd(f.path), escapeMd(f.module), f.doa_author_count ?? 'n/a (not source)',
      f.main_author ? escapeMd(f.main_author.display_name) : f.in_doa_scope ? 'none' : '', f.main_author?.last_active ?? '',
      f.in_doa_scope ? yesNo(f.knowledge_island) : '', yesNo(f.main_author_inactive), f.hotspot_rank])),
    '', LIMITS, '',
  ].join('\n');
}

/**
 * A node of the Knowledge Risk tree (FR-43; 04 section 3.13.5; E10). There is no person kind (SEC-12), and every string is
 * plain text: the extension shows it as given, never as Markdown (SEC-05).
 */
export interface RiskNode {
  kind: 'repository' | 'warnings' | 'warning' | 'module' | 'file' | 'excluded';
  label: string;
  description?: string;
  tooltip?: string;
  children?: RiskNode[];
  path?: string; // file nodes: the repository path that cha.openFile receives
  data?: ModuleRisk | FileRisk; // module and file nodes: the report's object, as cha risk --json prints it
}

const tfLine = (t: TruckFactorResult) => `Truck factor: ${tfText(t)}${t.status === 'inconclusive' ? ' (thin history)' : ''}`;
/** A name in a contact position only (SEC-12): the people to consult, and only for a computed truck factor. */
const consult = (t: TruckFactorResult) => (t.status === 'computed' ? [`People to consult: ${t.authors_to_consult.join(', ') || 'none'}`] : []);

function fileNode(f: FileRisk): RiskNode {
  const m = f.main_author;
  const hotspot = `hotspot ${f.hotspot_rank}`;
  const n = f.doa_author_count ?? 0;
  const description = !f.in_doa_scope ? `not source (no DOA) · ${hotspot}`
    : !m ? `no clear author · 0 DOA authors · ${hotspot}`
    : `${f.knowledge_island ? 'island · ' : ''}${n} DOA author${n === 1 ? '' : 's'} · main ${m.display_name}, last active ${m.last_active}, `
      + `${f.main_author_inactive ? 'inactive' : 'active'} · ${hotspot}`;
  // revisions is left out: a file figure, but next to a name it would read as a per-person count (SEC-12).
  const tooltip = [f.path, `Module: ${f.module}`, ...(!f.in_doa_scope ? ['Not a source file: no degree of authorship'] : [
    `DOA authors: ${n}`, `Knowledge island: ${yesNo(f.knowledge_island)}`,
    ...(m ? [`Main author (contact): ${m.display_name}, last active ${m.last_active}`,
      `Main author inactive (last commit more than 180 days before the snapshot commit): ${yesNo(f.main_author_inactive)}`] : ['No clear author']),
  ]), `Hotspot rank: ${f.hotspot_rank}`].join('\n');
  return { kind: 'file', label: f.path.slice(f.path.lastIndexOf('/') + 1), description, tooltip, path: f.path, data: f };
}

/**
 * The Knowledge Risk tree (FR-43) from the report as built, so it shows what `cha risk` prints (FR-50): Repository, Warnings,
 * the modules in the report's order with their files, then the excluded bot identities as one node (E10). Never re-sorts.
 */
export function riskTree(r: RiskReport): RiskNode[] {
  const tf = r.truck_factor;
  return [
    {
      kind: 'repository', label: 'Repository', description: `truck factor ${tfText(tf)} · commit ${r.sha.slice(0, 7)}`,
      tooltip: [`Snapshot ${r.snapshot_id} at commit ${r.sha}`, tfLine(tf), ...consult(tf), LIMITS].join('\n'),
    },
    {
      kind: 'warnings', label: 'Warnings', description: r.warnings.length > 0 ? String(r.warnings.length) : 'none',
      children: r.warnings.map((w): RiskNode => {
        const text = warningText(w, (s) => s);
        return { kind: 'warning', label: text, tooltip: text };
      }),
    },
    ...r.modules.map((m): RiskNode => ({
      kind: 'module', label: m.module, data: m,
      description: `${m.islands_pct === null ? 'no source files' : `${m.islands_pct}% islands (${m.knowledge_islands} of ${m.files})`} · truck factor ${tfText(m.truck_factor)}`,
      tooltip: [`Module ${m.module}`, `Source files: ${m.files}`, `Knowledge islands: ${share(m.knowledge_islands, m.islands_pct)}`,
        `Inactive knowledge islands: ${m.inactive_islands}`, `No clear author: ${share(m.no_clear_author, m.no_clear_author_pct)}`,
        tfLine(m.truck_factor), ...consult(m.truck_factor)].join('\n'),
      children: r.files.filter((f) => f.module === m.module).map(fileNode),
    })),
    { kind: 'excluded', label: 'Excluded identities (bots)', description: r.excluded_identities.join(', ') || 'none' },
  ];
}
