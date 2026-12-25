// Handover packs and open questions (04 section 3.12; FR-27 to FR-30; SEC-03, SEC-05, SEC-06, SEC-11, SEC-12; CHA-38 to CHA-40).
// Core only (FR-50): the CLI and the extension call these functions; SQL stays in store.ts. Packs and questions are scoped per
// database file, not per snapshot (Week 5 design G4 P2), with no schema change (P1).
import { createHash } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { INACTIVE_DAYS, riskMarkdown, riskReport, type FileRisk, type RiskReport } from './analysis';
import { ask, NOTICE, type AskOptions, type AskResult } from './answer';
import { ChaError } from './config';
import { languageOf } from './ingest';
import { escapeMd, redact, type Policy } from './redact';
import {
  chaRefusals, getPack, getQuestion, insertPack, insertQuestions, listPacks as storePacks, listQuestions as storeQuestions, moduleKnown,
  nextPackVersion, packsDir, qaValidation, questionCounts as storeCounts, reviewPack, tx, updateQuestionStatus,
  type Database, type NewQuestion, type PackRow, type PackStatus, type QuestionCounts, type QuestionRow, type QuestionStatus, type RepoRow,
  type RiskKind,
} from './store';

export { packsDir };
export type { PackStatus, QuestionCounts, QuestionStatus, RiskKind };

/** SEC-11: every generated draft's first line starts with DRAFT_PREFIX; DRAFT_BANNER is its fixed opening (04 section 3.12.2). */
export const DRAFT_PREFIX = '> **DRAFT.';
export const DRAFT_BANNER = '> **DRAFT. Not reviewed. Do not share.**';

/** FR-27: the fixed summary question (04 section 3.12.1, proposed wording). The module name is delimited data (SEC-04). */
export const summaryQuestion = (module: string): string =>
  `What are the main responsibilities of module '${module}', its key classes or functions, and the data it reads or writes?`;

/**
 * A pack's file name in packsDir: `<slug>-<hash8>-v<n>.md`. The slug keeps [A-Za-z0-9._-] of the module name (any other code unit
 * becomes `_`) and the SHA-256 prefix keeps folded names apart, so every name matches store.ts's PACK_FILE (Purge accepts the
 * folder) and holds no path separator. Versions are numbered per file (P2), so no snapshot ID is needed.
 * ponytail: the slug is cut to 64 characters (file-name limits are 255); hash8 keeps cut names apart.
 */
export function packFileName(module: string, version: number): string {
  const slug = module.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 64);
  return `${slug}-${createHash('sha256').update(module).digest('hex').slice(0, 8)}-v${version}.md`;
}

/** The absolute pack file of one version: beside the database (the CLI) or in globalStorage (the extension), never the working tree. */
export const packFile = (dbFile: string, module: string, version: number): string => join(packsDir(dbFile), packFileName(module, version));

/** FR-29: the allowed status changes, from -> to. The core refuses every other one, a change back to open included. */
export const TRANSITIONS: Readonly<Record<QuestionStatus, readonly QuestionStatus[]>> = {
  open: ['answered', 'escalated', 'dropped'], escalated: ['answered', 'dropped'], answered: [], dropped: [],
};

/** A pack as both front ends show it (`cha pack ... --json`): no text, no claims. */
export interface PackView {
  id: number; module: string; version: number; status: PackStatus; snapshot: { id: number; sha: string }; qa_id: number | null;
  created_at: number; reviewer_role: string | null; reviewed_at: number | null;
}
const packView = (p: PackRow): PackView => ({
  id: p.id, module: p.module, version: p.version, status: p.status, snapshot: { id: p.repo_id, sha: p.sha }, qa_id: p.qa_id,
  created_at: p.created_at, reviewer_role: p.reviewer_role, reviewed_at: p.reviewed_at,
});

/** An open question as both front ends show it (`cha pack --questions --json`, the Open Questions tree). Plain text. */
export interface QuestionView {
  id: number; module: string; source: 'refusal' | 'risk'; risk_kind: RiskKind | null; priority: number; question: string; files: string[];
  status: QuestionStatus; answer_text: string | null; answerer_role: string | null; status_changed_at: number | null; created_at: number;
}
const questionView = (q: QuestionRow): QuestionView => ({
  id: q.id, module: q.module, source: q.source, risk_kind: q.risk_kind, priority: q.priority, question: q.question,
  files: JSON.parse(q.file_paths) as string[], status: q.status, answer_text: q.answer_text, answerer_role: q.answerer_role,
  status_changed_at: q.status_changed_at, created_at: q.created_at,
});

// SEC-06 input limits (proposed): a role is one banner line; an answer fits a tree tooltip; a reviewed pack matches --file's 1 MB.
const MAX_ROLE = 100;
const MAX_ANSWER = 2_000;
const MAX_REVIEW = 1_000_000;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const bad = (message: string) => new ChaError('invalid', 'bad_argument', message);
/** No NUL and no unpaired surrogate: SQLite would cut the first and store U+FFFD for the second (config.checkQuestion's rule). */
const wellFormed = (s: string) => !s.includes('\0') && Buffer.from(s, 'utf8').toString('utf8') === s;

/** A self-declared role (03 ceiling): one line of 1-100 characters, trimmed. */
function checkRole(role: string): string {
  const r = role.trim();
  if (r === '' || r.length > MAX_ROLE || CONTROL.test(r) || !wellFormed(r)) {
    throw bad(`The role must be one line of 1 to ${MAX_ROLE} characters, with no control characters.`);
  }
  return r;
}

function checkText(text: string, max: number, what: string): string {
  if (text.trim() === '' || text.length > max || !wellFormed(text)) {
    throw bad(`${what} must be non-blank text of at most ${max.toLocaleString('en')} characters, with no NUL character.`);
  }
  return text;
}

/** One inserted value on one line (SEC-05): control characters and whitespace runs fold to one space, then Markdown escaping. */
const inline = (s: string) => escapeMd(s.replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, ' ').trim());
/**
 * A module as a banner names it: `inline`, plus the URI encoding in a code span when `inline` folded something (a whitespace
 * run, a control, an edge space), so two modules such as `a b` and `a  b` never share a banner (approve compares it).
 */
const moduleRef = (m: string) => (inline(m) === escapeMd(m) ? inline(m) : `${inline(m)} (\`${encodeURIComponent(m)}\`)`);
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** C0 and C1 controls except tab and newline (the CLI's cleanText rule). */
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/**
 * An excerpt in its own fence at column 0 (inside a list item every line would need indenting): one backtick longer than the
 * longest run in the excerpt, at least 3, so no excerpt line can close it; the info string only when it is plain [a-z0-9]. The
 * lines lose their controls first, so renderPack's last pass cannot join two runs into a closing fence.
 */
/**
 * The lines of `text` outside fenced code blocks (backtick or tilde fences after at most 3 spaces, closed by a run at least as long),
 * so a cited excerpt line that starts like a banner is never taken for one: it renders as code. An unclosed fence runs to
 * the end, as in CommonMark.
 */
function outsideFences(text: string): string[] {
  const out: string[] = [];
  let fence = '';
  for (const l of text.split(/\r?\n/)) {
    const [, run = '', after = ''] = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(l) ?? []; // up to 3 spaces before a fence (CommonMark)
    if (fence) {
      if (run && run[0] === fence[0] && run.length >= fence.length && after.trim() === '') fence = '';
    } else if (run) {
      fence = run;
    } else {
      out.push(l);
    }
  }
  return out;
}

function fenced(path: string, excerpt: string[]): string[] {
  const lines = excerpt.map((l) => l.replace(CONTROLS, ''));
  const ticks = '`'.repeat(Math.max(3, 1 + Math.max(0, ...(lines.join('\n').match(/`+/g) ?? []).map((run) => run.length))));
  const lang = languageOf(path);
  return [`${ticks}${/^[a-z0-9]+$/.test(lang) ? lang : ''}`, ...lines, ticks];
}

/** What a pack's Markdown is built from. */
export interface PackContent {
  sha: string; at: number; version: number; module: string;
  summary: Pick<AskResult, 'claims' | 'unsupported' | 'refusal'>;
  report: RiskReport; questions: QuestionView[]; counts: QuestionCounts;
}

/**
 * FR-27's four sections under the DRAFT banner (04 section 3.12.2, Week 5 P8): every inserted value through `inline`, paths as
 * escaped text (a code span cannot escape a backtick), excerpts as the redacted lines at the SHA (FR-24), never the model's
 * quote; the risk section is riskMarkdown at depth 2 (its SEC-12 vetting, TC-88). A last pass removes C0 and C1 controls except
 * tab and newline (the CLI's cleanText rule), which also covers names inside riskMarkdown; a name or path never holds a newline
 * (git idents cannot, and inventory skips such paths as unsafe_path), so every table row stays one line.
 */
export function renderPack(p: PackContent): string {
  const m = inline(p.module);
  const { claims, unsupported, refusal } = p.summary;
  const summary = refusal
    ? [`No verified summary at commit \`${p.sha}\` (${inline(refusal.reason)}). The question is listed under Open questions.`, '']
    : [
      ...claims.flatMap((c) => [
        `- ${inline(c.text)} (${c.citations.map((x) => `${inline(x.path)}:${x.start_line}-${x.end_line}`).join('; ')})`, '',
        ...c.citations.flatMap((x) => [...fenced(x.path, x.excerpt), '']),
      ]),
      ...(unsupported.length === 0 ? [] : ['**Unsupported claims (removed):**', '',
        ...unsupported.map((u) => `- ${inline(u.text)} (${u.reasons.map(inline).join(', ')})`), '']),
      `*${NOTICE}*`, '',
    ];
  const questions = p.questions.length === 0 ? ['No open questions for this module.'] : [
    '| # | Question | Files | Source | Status |', '|---|---|---|---|---|',
    ...p.questions.map((q) => `| ${q.id} | ${inline(q.question)} | ${q.files.map(inline).join(', ')} | `
      + `${q.source}${q.risk_kind ? `: ${inline(q.risk_kind)}` : ''} | ${q.status} |`),
  ];
  const c = p.counts;
  return [
    `${DRAFT_BANNER} Generated by CHA at commit \`${p.sha}\` on ${day(p.at)}. Pack v${p.version} for module ${moduleRef(p.module)}.`, '',
    `# Handover pack: ${m}`, '',
    '## Summary (verified citations)', '',
    ...summary,
    '## Dependencies', '',
    'Not computed: the import dependency map (FR-09, CHA-36) is not built in this version.', '',
    riskMarkdown(p.report, 2),
    '## Open questions for the outgoing team', '',
    ...questions, '',
    `Counts: open ${c.open}, answered ${c.answered}, escalated ${c.escalated}, dropped ${c.dropped}. CHA does not decide whether KT is complete.`, '',
  ].join('\n').replace(CONTROLS, '');
}

/**
 * FR-28 (04 section 3.12.3, Week 5 templates): a file's one risk question, the first kind that matches, or none. Plain text (each
 * output escapes it); the name is contact information only (SEC-12) and never reaches a model. Rule 5 (DD-05) reads CHA-37's
 * rank, which every kept file has, source or not (DL-38).
 */
export function riskQuestion(f: FileRisk, module: string): Omit<NewQuestion, 'repo_id'> | undefined {
  const q = (risk_kind: RiskKind, priority: number, question: string) =>
    ({ module, source: 'risk' as const, source_key: f.path, risk_kind, priority, question, file_paths: [f.path] });
  const main = f.main_author;
  if (f.knowledge_island && f.main_author_inactive === true && main) {
    return q('inactive_island', 1, `${f.path} has one main author (${main.display_name}), last active ${main.last_active}, more than ${INACTIVE_DAYS} `
      + 'days before this commit. Who can review changes to it now, and what must a new maintainer know first?');
  }
  if (f.no_clear_author) return q('no_clear_author', 2, `No developer has clear authorship of ${f.path}. Who owns it today, and is it still used?`);
  if (f.knowledge_island && main) {
    return q('island', 4, `${f.path} is known mainly by ${main.display_name}. What are its known pitfalls, and who else can review changes?`);
  }
  if (f.hotspot_rank <= 5 && f.revisions >= 10) {
    return q('hotspot', 5, `${f.path} is one of the most-changed files in ${module} (${f.revisions} revisions). Why does it change so often, and what usually breaks?`);
  }
  return undefined;
}

/**
 * 04 section 3.12.3's order for one module's pack (CHA-37): priority, then a risk question's hotspot rank in that snapshot's report,
 * then store order (path, creation). Refusals and paths the report lacks (an older snapshot's question) come after the ranked ones
 * of their priority. Only a pack has a report: the file-wide lists (`cha pack --questions`, the Open Questions tree) pick no
 * snapshot (G6) and keep store order.
 */
function byHotspot(questions: QuestionView[], report: RiskReport): QuestionView[] {
  const ranks = new Map(report.files.map((f) => [f.path, f.hotspot_rank]));
  const rank = (q: QuestionView) => (q.source === 'risk' ? ranks.get(q.files[0]!) : undefined) ?? Number.MAX_SAFE_INTEGER;
  return questions.sort((a, b) => a.priority - b.priority || rank(a) - rank(b)); // stable, so equal keys keep store order
}

/**
 * FR-28 refusal questions (P3, P4): refused `cha ask` rows outside evaluation runs, from every snapshot, whose leads include a kept
 * file of the module, plus the pack's own summary refusal, always (UC-05 3a). Text and key use the redacted question (SEC-03; a
 * key hashing typed text would confirm a guess for a redacted value, as answer.ts notes); the key folds whitespace and case, so a
 * re-asked question or a refused regeneration adds no second question.
 */
async function refusalQuestions(db: Database, snapshot: RepoRow, module: string, report: RiskReport, summary: AskResult): Promise<NewQuestion[]> {
  const kept = new Set(report.files.map((f) => f.path));
  const sources = chaRefusals(db).flatMap((r) => {
    const leads = (JSON.parse(r.output) as { refusal?: { leads?: string[] } | null }).refusal?.leads ?? [];
    return leads.some((l) => kept.has(l)) ? [{ question: r.question, sha: r.sha, leads }] : [];
  });
  if (summary.refusal) sources.push({ question: summaryQuestion(module), sha: snapshot.sha, leads: summary.refusal.leads });
  const out: NewQuestion[] = [];
  for (const s of sources) {
    const { text } = await redact(s.question, null);
    out.push({
      repo_id: snapshot.id, module, source: 'refusal', risk_kind: null, priority: 3, file_paths: s.leads,
      source_key: createHash('sha256').update(text.replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex'),
      question: `CHA could not answer "${text}" from the code at ${s.sha.slice(0, 7)}. Where is this handled, or does it live outside this repository?`,
    });
  }
  return out;
}

/** The real path of `p`, or of its nearest existing folder joined with the rest (a pack folder not created yet). */
export function realish(p: string): string {
  try {
    return realpathSync.native(p);
  } catch {
    const up = dirname(p);
    return up === p ? p : join(realish(up), basename(p));
  }
}
/** Whether `child` is `parent` or lies below it (both as realish gives them); judge.ts uses it for its outputs too. */
export const inside = (child: string, parent: string) => {
  const r = relative(parent, child);
  return r === '' || (r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r));
};

/**
 * Generate's checks, with no git process and no model call, so a front end runs them before its egress notice: riskReport's
 * not_ready, reindex_needed and unknown_module (SEC-06, TC-70), and P11: the pack folder must not lie inside the repository's
 * working tree (SEC-11, FR-46), the snapshot's or `root`. Returns the module's risk report.
 */
export function checkGenerate(db: Database, snapshot: RepoRow, module: string, opts: { dbFile: string; root?: string }): RiskReport {
  const report = riskReport(db, snapshot, module);
  const packs = packsDir(opts.dbFile);
  for (const tree of new Set([snapshot.repo_root, opts.root ?? snapshot.repo_root])) {
    if (inside(realish(packs), realish(tree))) {
      throw bad(`The pack folder ${packs} would be inside the repository working tree ${tree}, which CHA never writes (SEC-11): `
        + 'keep the database outside the repository.');
    }
  }
  return report;
}

export interface PackOptions {
  dbFile: string; // the database file; the pack folder is beside it (packsDir)
  config: AskOptions['config'];
  policy: Policy;
  root?: string; // git work tree holding the snapshot SHA (cha pack --repo); default snapshot.repo_root
  signal?: AbortSignal;
  now?: number;
}
export interface Generated { pack: PackView; file: string; summary: AskResult; questionsCreated: number; counts: QuestionCounts }

/**
 * FR-27 (04 section 6.4): a new draft version of one module's pack. checkGenerate, then the summary through ask() in mode pack
 * restricted to the module (one qa_log row; a provider error, policy refusal or Cancel propagates and no pack row is written),
 * the open-question candidates (no model call), then one transaction: questions (no reset), the next version, the Markdown and
 * the row, whose claims are the summary's ok validation entries in order (the recheck reads them, G2), none on a refusal. After the commit the file
 * is created with `wx` (P13): the database is the source of truth, so an existing file is pack_file_exists and any other failure
 * pack_write_failed, both naming the stored pack, which `cha pack --show` prints.
 * ponytail: a failed write leaves the draft row without a file (the extension warns and opens nothing); no <db>.lock (P15), so a
 * Purge in another process can race the write, as another window's Ask can (04 section 4.5). Questions are never retired and a
 * risk question keeps its first kind (no reset, FR-28); someone drops them. No yield between riskReport, the redactions and the
 * transaction on the extension host: measure if a large module's pack stalls it.
 */
export async function generate(db: Database, snapshot: RepoRow, module: string, opts: PackOptions): Promise<Generated> {
  const report = checkGenerate(db, snapshot, module, opts);
  const summary = await ask(db, snapshot, summaryQuestion(module),
    { config: opts.config, policy: opts.policy, root: opts.root, signal: opts.signal, mode: 'pack', module });
  const candidates: NewQuestion[] = [
    ...report.files.flatMap((f) => { const q = riskQuestion(f, module); return q ? [{ repo_id: snapshot.id, ...q }] : []; }),
    ...await refusalQuestions(db, snapshot, module, report, summary),
  ];
  if (opts.signal?.aborted) throw new ChaError('cancelled', 'cancelled', 'Pack generation was cancelled; no pack was stored.');
  const now = opts.now ?? Date.now();
  const made = tx(db, () => {
    const created = insertQuestions(db, candidates, now);
    const version = nextPackVersion(db, module);
    const counts = storeCounts(db, module)[0] ?? { module, open: 0, answered: 0, escalated: 0, dropped: 0 };
    const markdown = renderPack({ sha: snapshot.sha, at: now, version, module, summary, report, counts,
      questions: byHotspot(storeQuestions(db, module).map(questionView), report) });
    const id = insertPack(db, { repo_id: snapshot.id, module, version, qa_id: summary.qa_id, markdown, created_at: now,
      claims: summary.refused ? [] : qaValidation(db, summary.qa_id).filter((c) => c.ok === true) }); // a refusal shows no claim (model_not_found logs ok ones)
    return { pack: getPack(db, id), created, counts, markdown };
  });
  const file = packFile(opts.dbFile, module, made.pack.version);
  const stored = `Pack ${made.pack.id} (v${made.pack.version}) is stored`;
  const show = `cha pack --show ${made.pack.id} prints the draft`;
  const failed = (e: unknown) => new ChaError('conflict', 'pack_write_failed',
    `${stored}, but ${file} could not be written (${e instanceof Error ? e.message : String(e)}): ${show}.`);
  try {
    mkdirSync(dirname(file), { recursive: true });
  } catch (e) {
    throw failed(e);
  }
  try {
    writeFileSync(file, made.markdown, { flag: 'wx' }); // never overwrites
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new ChaError('conflict', 'pack_file_exists', `${stored}, but ${file} already exists and is never overwritten: move it away; ${show}.`);
    }
    throw failed(e);
  }
  return { pack: packView(made.pack), file, summary, questionsCreated: made.created, counts: made.counts };
}

/**
 * FR-30 (04 section 3.12.4): stores `text` (the reviewer's edited Markdown) as the draft's reviewed version, its first line
 * replaced by the reviewed banner if it is a DRAFT banner (whose text after the date must be this pack's names, the module as
 * moduleRef gives it: the CLI's counterpart of UC-05 6b), refused if a DRAFT banner sits on any later line (even below a DRAFT
 * first line), else the banner and a blank line prepended; the rest is kept as written, line endings included. One transaction supersedes the
 * module's older versions in every snapshot. Writes no file (P6): the extension writes `reviewedMarkdown` back to the document
 * it approved; the CLI leaves its draft file as it is.
 */
export function approve(db: Database, packId: number, text: string, role: string, now = Date.now()):
    { pack: PackView; superseded: number[]; reviewedMarkdown: string } {
  const who = checkRole(role);
  const body = checkText(text.replace(/^\uFEFF/, ''), MAX_REVIEW, 'The reviewed pack');
  return tx(db, () => {
    const pack = getPack(db, packId);
    if (pack.status !== 'draft') {
      throw new ChaError('invalid', 'pack_not_draft', `Pack ${pack.id} is ${pack.status}: only a draft can be approved, and a reviewed version `
        + 'is never overwritten. Generate a new version with cha pack --module.');
    }
    const [, first = '', eol = '', rest = ''] = /^([^\r\n]*)(\r?\n)?([\s\S]*)$/.exec(body)!;
    const names = `Pack v${pack.version} for module ${moduleRef(pack.module)}.`;
    const banner = `> **Reviewed** by ${inline(who)} on ${day(now)} at commit \`${pack.sha}\`. ${names}`;
    let reviewed: string;
    // Kept below the reviewed banner and never checked; up to 3 spaces before a blockquote still render it (CommonMark).
    if (outsideFences(rest).some((l) => l.replace(/^ {0,3}/, '').startsWith(DRAFT_PREFIX))) {
      throw bad(`Only the first line of the text may be a DRAFT banner: no other line may start "${DRAFT_PREFIX}".`);
    } else if (first.startsWith(DRAFT_PREFIX)) {
      const line = first.trimEnd(); // the banner's text after its date, not merely its end: a module name may hold ". Pack v"
      if (line.slice(line.indexOf('. Pack v') + 2) !== names) {
        throw bad(`The text is the draft of another pack: its first line does not read "${names}" after the date. Approve that pack's ID, or pass this pack's draft.`);
      }
      reviewed = `${banner}${eol}${rest}`;
    } else {
      const nl = body.includes('\r\n') ? '\r\n' : '\n';
      reviewed = `${banner}${nl}${nl}${body}`;
    }
    const superseded = reviewPack(db, pack, reviewed, who, now);
    return { pack: packView(getPack(db, packId)), superseded, reviewedMarkdown: reviewed };
  });
}

/** SEC-11: the reviewed text of a reviewed version (its banner names role, date and SHA); drafts and superseded versions refused (P10). */
export function exportReviewed(db: Database, packId: number): { pack: PackView; markdown: string } {
  const pack = getPack(db, packId);
  if (pack.status !== 'reviewed') {
    throw new ChaError('invalid', 'pack_not_reviewed', `Pack ${pack.id} is ${pack.status}: only a reviewed version can be exported (SEC-11). `
      + "Approve a draft with cha pack --approve, or export the module's reviewed version.");
  }
  return { pack: packView(pack), markdown: pack.reviewed_markdown! };
}

/** FR-30: any version, its generated text and, once approved, its reviewed text. */
export function showPack(db: Database, packId: number): { pack: PackView; markdown: string; reviewed_markdown: string | null } {
  const p = getPack(db, packId);
  return { pack: packView(p), markdown: p.markdown, reviewed_markdown: p.reviewed_markdown };
}

/** Every pack of the file (every snapshot), or those with one status, by ID: Approve maps a file name to its row, Export lists reviewed ones. */
export const listPacks = (db: Database, status?: PackStatus): PackView[] => storePacks(db, status).map(packView);

/** FR-28: the file's questions, or one module's (unknown_module if the file has no such module, SEC-06), in store order. */
export function listQuestions(db: Database, module?: string): QuestionView[] {
  if (module !== undefined && !moduleKnown(db, module)) {
    throw new ChaError('invalid', 'unknown_module', `This database has no module ${JSON.stringify(module)}.`);
  }
  return storeQuestions(db, module).map(questionView);
}

/** FR-29: counts by status per module, by name; with `module`, exactly one entry, zeros included. No completion or sign-off field. */
export function questionCounts(db: Database, module?: string): QuestionCounts[] {
  const counts = storeCounts(db, module);
  return module === undefined || counts.length > 0 ? counts : [{ module, open: 0, answered: 0, escalated: 0, dropped: 0 }];
}

/**
 * FR-29 (04 section 3.12.4): one status change with text, answerer role and time, only along TRANSITIONS (else
 * transition_not_allowed, nothing changed). Only the latest change is kept (P9). ponytail: an escalation note is replaced by the
 * later answer; a status-history table (a schema change) is the upgrade path.
 */
export function setQuestion(db: Database, id: number, to: QuestionStatus, text: string, role: string, now = Date.now()):
    { question: QuestionView; from: QuestionStatus; counts: QuestionCounts } {
  const who = checkRole(role);
  const answer = checkText(text, MAX_ANSWER, 'The text').trim();
  return tx(db, () => {
    const before = getQuestion(db, id);
    if (!before) throw new ChaError('not_found', 'unknown_question', `No open question with ID ${id}.`);
    const refused = () => new ChaError('invalid', 'transition_not_allowed', `Question ${id} is ${before.status}: ${before.status} -> ${to} is not allowed `
      + '(open -> answered, escalated or dropped; escalated -> answered or dropped).');
    if (!TRANSITIONS[before.status].includes(to)) throw refused();
    if (updateQuestionStatus(db, id, before.status, to, answer, who, now) !== 1) throw refused(); // changed since it was read
    const question = questionView(getQuestion(db, id)!);
    return { question, from: before.status, counts: questionCounts(db, question.module)[0]! };
  });
}
