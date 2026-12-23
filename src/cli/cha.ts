// Headless front end (04 sections 3.14, 5.3 and 5.4; FR-32). Arguments through node:util parseArgs (ADR-021).
import { lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  baselineMismatch, checkSha, checkSpans, computeResults, loadQuestions, metricsSha256, runQuestions, type Results,
} from '../../eval/run_eval';
import {
  ChaError, checkQuestion, exitCode, isFullSha, llmModeFromEnv, parseConfig, prefixVersion, saltFromEnv, settingsFromEnv, type Config,
} from '../core/config';
import { analyse, riskMarkdown, riskReport, type RiskReport } from '../core/analysis';
import { ask, retrieveOnly, type AskResult } from '../core/answer';
import { commitTimeMs, repoRoot, resolveCommit } from '../core/git';
import { mine } from '../core/gitmine';
import { embedChunks } from '../core/embed';
import { chunkFiles, inventory, type IndexedFile, type WasmPaths } from '../core/ingest';
import { configure } from '../core/llm';
import { escapeMd, gate, type Policy } from '../core/redact';
import type { Fused } from '../core/retrieval';
import { runSpikes } from '../core/spikes';
import {
  getSnapshot, latestReadySnapshot, listSnapshots, open, purge, purgePlan, setStats, setStatus, upsertSnapshot, type Database, type RepoRow,
  type StoredChunk,
} from '../core/store';

const PLANNED = ['pack', 'recheck'];
const USAGE = `usage: cha <command> [options]
  cha index --repo <path> --sha <full sha> --visibility public|private --db <file.sqlite>
            [--module-root <dir>] [--index-prefix <dir>] [--mailmap <file>] [--json]
  cha ask "<question>" [--retrieve-only] --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]
  cha risk --db <file.sqlite> [--module <name>] [--snapshot <id>] [--json]
  cha eval --db <file.sqlite> --questions <file.jsonl> [--run <n>] [--from-log <eval_run>] [--condition cha]
           [--snapshot <id>] [--out <file.json>] [--baseline <file.json>] [--json]
  cha purge --db <file.sqlite> --yes [--json]
  cha spike
Not built yet: ${PLANNED.join(', ')} and index --mailmap. Configuration comes from CHA_* environment
variables (04 section 5.3); GEMINI_API_KEY holds the key for live and record modes.`;

// dist/cli.js sits next to web-tree-sitter.wasm, one folder below grammars/ (04 R9). Tests pass node_modules paths.
const BUNDLE_WASM: WasmPaths = { runtimeWasm: join(__dirname, 'web-tree-sitter.wasm'), grammarDir: join(__dirname, '..', 'grammars') };

// The parser runtime and vendored grammar versions (package.json, grammars/README.md; 04 R9 and 4.2). Moves to ingest.ts
// with indexSnapshot.
const GRAMMAR_VERSIONS = JSON.stringify({ 'web-tree-sitter': '0.27.3', java: '0.23.5', python: '0.25.0' });
const MAX_USER_FILE = 1_000_000; // SEC-06 size limit for user-supplied files (proposed)

export interface IndexContext {
  db: Database;
  snapshot: RepoRow;
  root: string;
  config: Config;
  salt: string; // CHA_SALT, for the author e-mail HMAC (SEC-13)
  policy: Policy; // SEC-01 and SEC-16 inputs; the gate runs before the row and again before every model call
  wasm: WasmPaths;
  files: IndexedFile[]; // set by the inventory stage, read by the chunk stage
  stats: Record<string, unknown>; // stages add counts; durations go to stats.stage_ms
  warnings: object[]; // confidence warnings (04 section 3.6.5)
}
type Stage = (ctx: IndexContext) => void | Promise<void>;

// 04 section 3.4.1 step 4, in order.
const STAGES: [name: string, run: Stage][] = [
  ['inventory', async (ctx) => { ctx.files = await inventory(ctx); }],
  ['chunk', (ctx) => chunkFiles(ctx, ctx.files, ctx.wasm)],
  ['mine', mine],
  ['analysis', analyse], // CHA-22/23: DOA columns and confidence warnings, from the mined rows
  ['embed', embedChunks],
];

/**
 * Runs the stages of one index (04 section 3.4.1 steps 3-4) on a snapshot row that is not ready.
 * ponytail: lives in the CLI until ingest.ts hosts it as indexSnapshot, which the extension also calls (FR-50).
 */
export async function runStages(ctx: IndexContext): Promise<void> {
  const stageMs: Record<string, number> = {};
  ctx.stats.stage_ms = stageMs;
  try {
    for (const [name, run] of STAGES) {
      const start = performance.now();
      await run(ctx);
      stageMs[name] = Math.round(performance.now() - start);
      setStats(ctx.db, ctx.snapshot.id, ctx.stats, ctx.warnings);
    }
    setStatus(ctx.db, ctx.snapshot.id, 'ready');
  } catch (e) {
    setStatus(ctx.db, ctx.snapshot.id, 'failed', e instanceof ChaError ? e.code : 'internal_error');
    throw e;
  }
}

const badArgument = (message: string) => new ChaError('invalid', 'bad_argument', message);

function required(value: string | undefined, flag: string): string {
  if (value === undefined || value === '') throw badArgument(`${flag} is required.`);
  return value;
}

const isDirectory = (p: string) => statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** SEC-06: a user-supplied input file is an existing regular file of at most 1 MB. */
function userFile(value: string, flag: string): string {
  const file = resolve(value);
  const st = statSync(file, { throwIfNoEntry: false });
  if (!st?.isFile() || st.size > MAX_USER_FILE) throw badArgument(`${flag} must name an existing regular file of at most 1 MB.`);
  return file;
}

/** SEC-06: a --db value names a .sqlite file in an existing folder (3.14). */
function dbPath(value: string | undefined): string {
  const file = resolve(required(value, '--db'));
  if (!file.endsWith('.sqlite') || !isDirectory(dirname(file))) throw badArgument('--db must name a .sqlite file in an existing folder.');
  return file;
}

/**
 * Hands the key and cassette mode to llm.ts (04 section 3.8), and prints the resolved cassette folder and, before
 * a cloud call can happen, the egress notice on stderr (SEC-16c; the CLI keeps no memory of acceptance).
 */
function startModel(config: Config, env: NodeJS.ProcessEnv): void {
  const { mode, cassetteDir } = llmModeFromEnv(env);
  configure(config, env.GEMINI_API_KEY, mode, cassetteDir);
  if (mode !== 'live') process.stderr.write(`cha: CHA_LLM_MODE=${mode}, cassettes in ${resolve(cassetteDir)}\n`);
  if (mode !== 'replay') {
    process.stderr.write(`cha: notice: redacted chunk text and questions are sent to the Gemini API (declared tier ${config.geminiTier}). `
      + 'Data terms: https://aistudio.google.com/docs/terms\n');
  }
}

const policyFor = (config: Config, visibility: RepoRow['visibility']): Policy =>
  ({ provider: config.provider, tier: config.geminiTier, visibility, cloudBlocked: config.blockCloud, noticeAccepted: true });

async function indexCommand(args: string[], env: NodeJS.ProcessEnv, wasm: WasmPaths): Promise<RepoRow> {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: {
      repo: { type: 'string' }, sha: { type: 'string' }, visibility: { type: 'string' }, db: { type: 'string' },
      'module-root': { type: 'string' }, 'index-prefix': { type: 'string' }, mailmap: { type: 'string' }, json: { type: 'boolean' },
    },
  });
  // 1. Every input is validated before any git call, file or row (04 section 3.4.1 step 1; SEC-06, SEC-07).
  const repo = required(v.repo, '--repo');
  const sha = required(v.sha, '--sha');
  const visibility = required(v.visibility, '--visibility (public or private, SEC-01)');
  if (!isFullSha(sha)) {
    throw new ChaError('invalid', 'bad_sha', '--sha must be a full lowercase hexadecimal commit SHA (40 or 64 digits); '
      + 'branch names, tags and short SHAs are refused (FR-01).');
  }
  if (visibility !== 'public' && visibility !== 'private') throw badArgument('--visibility must be public or private (SEC-01).');
  const config = parseConfig({
    ...settingsFromEnv(env),
    ...(v['module-root'] !== undefined && { moduleRoot: v['module-root'] }),
    ...(v['index-prefix'] !== undefined && { indexPrefix: v['index-prefix'] }),
  });
  const salt = saltFromEnv(env);
  llmModeFromEnv(env); // a bad CHA_LLM_MODE is a settings error before anything else happens
  if (v.mailmap !== undefined) {
    userFile(v.mailmap, '--mailmap'); // TC-107(b): a folder or a missing file is bad_argument
    throw new ChaError('invalid', 'not_built', '--mailmap is not built yet; aliases are merged by the .mailmap committed at the SHA.');
  }
  const repoDir = resolve(repo);
  if (!isDirectory(repoDir)) throw badArgument('--repo must be an existing directory: clone the repository first (CHA never clones).');
  const dbFile = dbPath(v.db);

  // 2. Gate (SEC-01, SEC-16) before any row exists, since indexing ends with the embedding stage, a cloud call;
  // then the key, which live and record modes need (no_api_key).
  const policy = policyFor(config, visibility);
  gate(policy);
  startModel(config, env);

  // 3. The commit must exist in the user's clone; CHA never fetches (FR-01).
  const root = await repoRoot(repoDir);
  if ((await resolveCommit(root, sha)) !== sha) throw new ChaError('invalid', 'sha_not_found', `${sha} is not a commit in ${root}.`);
  const commitTime = await commitTimeMs(root, sha);

  // 4. Create or reuse the snapshot row (FR-08, DD-17), then run the stages.
  const db = open(dbFile, { create: true });
  try {
    const snapshot = upsertSnapshot(db, {
      repo_root: root, sha, commit_time_ms: commitTime, visibility,
      embed_model: config.embeddingModel, embed_dim: config.embeddingDimension,
      embed_prefix_version: prefixVersion(config.provider, config.embeddingModel),
      grammar_versions: GRAMMAR_VERSIONS, module_root: config.moduleRoot, index_prefix: config.indexPrefix,
    });
    if (snapshot.status !== 'ready') {
      await runStages({ db, snapshot, root, config, salt, policy, wasm, files: [], stats: {}, warnings: [] });
    }
    return getSnapshot(db, snapshot.id);
  } finally {
    db.close();
  }
}

/**
 * DD-15: the newest `ready` snapshot whose embedding model, dimension and prefix version match the configuration, or
 * the one --snapshot names. Every refusal comes before any model call (FR-07, FR-08).
 */
function pickSnapshot(db: Database, config: Config, id: number | undefined): RepoRow {
  const key = { model: config.embeddingModel, dim: config.embeddingDimension, prefixVersion: prefixVersion(config.provider, config.embeddingModel) };
  const matches = (s: RepoRow) => s.embed_model === key.model && s.embed_dim === key.dim && s.embed_prefix_version === key.prefixVersion;
  const reindex = (s: RepoRow) => new ChaError('conflict', 'reindex_needed', `Snapshot ${s.id} was embedded with another embedding model, `
    + 'dimension or prefix version than the configuration: re-index the repository with cha index.');
  const notReady = (s: RepoRow) => new ChaError('conflict', 'not_ready', `Snapshot ${s.id} is ${s.status}${s.error ? ` (${s.error})` : ''}, `
    + 'not ready: re-run cha index to complete it.');
  if (id !== undefined) {
    const s = getSnapshot(db, id);
    if (s.status !== 'ready') throw notReady(s);
    if (!matches(s)) throw reindex(s);
    return s;
  }
  const found = latestReadySnapshot(db, key);
  if (found) return found;
  const all = listSnapshots(db);
  const ready = all.find((s) => s.status === 'ready');
  if (ready) throw reindex(ready);
  if (all[0]) throw notReady(all[0]);
  throw new ChaError('not_found', 'not_indexed', 'Repository not indexed: run cha index first.');
}

/**
 * A ready snapshot without stats.doa_files was indexed by Week 1 code, which kept .mailmap chunks (author names), so no
 * answer is generated from it; refused as riskReport refuses it, before any model call. Retrieval alone may still read it.
 */
function requireAnalysed(s: RepoRow): void {
  if ((JSON.parse(s.stats) as { doa_files?: number }).doa_files === undefined) {
    throw new ChaError('conflict', 'reindex_needed', `Snapshot ${s.id} was indexed by an earlier CHA version: `
      + 'remove it with cha purge and index again with cha index.');
  }
}

/**
 * FR-24, FR-25, FR-32: a verified answer or a refusal, or with --retrieve-only the ranked chunks (FR-18). Every input
 * check, the snapshot choice, the gate and the commit check (D18) come before any model call; each ask then writes one
 * qa_log row (FR-26, D16).
 */
async function askCommand(args: string[], env: NodeJS.ProcessEnv): Promise<{ snapshot: RepoRow; hits: Fused<StoredChunk>[] } | AskResult> {
  const { values: v, positionals } = parseArgs({
    args, strict: true, allowPositionals: true,
    options: {
      db: { type: 'string' }, 'retrieve-only': { type: 'boolean' }, snapshot: { type: 'string' }, repo: { type: 'string' }, json: { type: 'boolean' },
    },
  });
  if (positionals.length !== 1) throw badArgument('cha ask takes exactly one question, in quotes.');
  const question = positionals[0]!;
  checkQuestion(question);
  if (v.snapshot !== undefined && !/^[1-9]\d{0,8}$/.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
  const dbFile = dbPath(v.db);
  const config = parseConfig(settingsFromEnv(env));
  llmModeFromEnv(env);
  const repoDir = v.repo === undefined ? undefined : resolve(v.repo);
  if (repoDir !== undefined && !isDirectory(repoDir)) throw badArgument('--repo must be an existing directory: a clone holding the snapshot commit.');

  const db = open(dbFile, { create: false });
  try {
    const snapshot = pickSnapshot(db, config, v.snapshot === undefined ? undefined : Number(v.snapshot));
    const policy = policyFor(config, snapshot.visibility);
    gate(policy);
    if (v['retrieve-only']) {
      startModel(config, env);
      return { snapshot, hits: await retrieveOnly(db, snapshot, question, { config, policy }) };
    }
    requireAnalysed(snapshot);
    // D18: the validator reads the cited lines with git show at the snapshot SHA, so the clone must hold it (04 section 3.14).
    const root = repoDir === undefined ? snapshot.repo_root : await repoRoot(repoDir);
    await resolveCommit(root, snapshot.sha);
    startModel(config, env);
    return await ask(db, snapshot, question, { config, policy, root });
  } finally {
    db.close();
  }
}

/**
 * FR-17, R8-R11: the knowledge-risk report of the DD-15 snapshot or --snapshot, read from the database alone, with no
 * git process, model call or egress notice. DD-15 matches the embedding settings, so the model variables are required.
 */
function riskCommand(args: string[], env: NodeJS.ProcessEnv): RiskReport {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: { db: { type: 'string' }, module: { type: 'string' }, snapshot: { type: 'string' }, json: { type: 'boolean' } },
  });
  if (v.snapshot !== undefined && !/^[1-9]\d{0,8}$/.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
  if (v.module === '') throw badArgument('--module must name a module.');
  const dbFile = dbPath(v.db);
  const config = parseConfig(settingsFromEnv(env));
  const db = open(dbFile, { create: false });
  try {
    return riskReport(db, pickSnapshot(db, config, v.snapshot === undefined ? undefined : Number(v.snapshot)), v.module);
  } finally {
    db.close();
  }
}

// DD-13's conditions (the qa_log CHECK). Only `cha` is built; the others come with FR-36 (CHA-43, M3).
const CONDITIONS = ['cha', 'no_retrieval', 'fts_only', 'vector_only', 'validator_off', 'refusal_off', 'expansion', 'cha_local'];

/** The CHA checkout this CLI runs from (05 section 3.6): GITHUB_SHA in CI, else its git HEAD, else unknown. */
async function chaCommit(env: NodeJS.ProcessEnv): Promise<string> {
  if (env.GITHUB_SHA) return env.GITHUB_SHA;
  try {
    return await resolveCommit(await repoRoot(__dirname), 'HEAD');
  } catch {
    return 'unknown';
  }
}

/**
 * FR-34, NFR-05, NFR-10 (04 section 3.15; D20): asks each `ask`-path question of one set once, then writes the results file
 * built from qa_log alone; --from-log rebuilds it from an earlier run's rows with no snapshot pick, gate, model
 * configuration or call. Every input is checked before the database opens, and the snapshot (analysed, at the file's sha),
 * gold spans, gate, commit and a new eval_run before any model call. A baseline that differs is baseline_mismatch (exit 1)
 * after the results file is written.
 */
async function evalCommand(args: string[], env: NodeJS.ProcessEnv): Promise<{ results: Results; file: string }> {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: {
      db: { type: 'string' }, questions: { type: 'string' }, run: { type: 'string' }, 'from-log': { type: 'string' }, condition: { type: 'string' },
      snapshot: { type: 'string' }, out: { type: 'string' }, baseline: { type: 'string' }, json: { type: 'boolean' },
    },
  });
  const dbFile = dbPath(v.db);
  const questionsFile = userFile(required(v.questions, '--questions'), '--questions');
  const set = loadQuestions(questionsFile);
  const fromLog = v['from-log'];
  if (v.run !== undefined && !/^[1-9]\d{0,3}$/.test(v.run)) throw badArgument('--run must be a repetition number from 1 to 9999.');
  if (v.snapshot !== undefined && !/^[1-9]\d{0,8}$/.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
  const condition = v.condition ?? 'cha';
  if (!CONDITIONS.includes(condition)) throw badArgument(`--condition must be one of ${CONDITIONS.join(', ')}.`);
  if (condition !== 'cha') throw new ChaError('invalid', 'not_built', `--condition ${condition} is not built yet (FR-36, CHA-43).`);
  if (fromLog !== undefined && !/^[A-Za-z0-9._-]{1,128}$/.test(fromLog)) {
    throw badArgument('--from-log must name an eval run: at most 128 letters, digits, ".", "_" or "-".');
  }
  if (fromLog !== undefined && (v.run !== undefined || v.snapshot !== undefined)) {
    throw badArgument("--from-log reads the run's own snapshot and repetition: drop --run and --snapshot.");
  }
  let baseline: object | undefined;
  if (v.baseline !== undefined) {
    const text = readFileSync(userFile(v.baseline, '--baseline'), 'utf8');
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { parsed = undefined; }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw badArgument('--baseline must hold one JSON metrics object.');
    baseline = parsed;
  }
  const repetition = Number(v.run ?? '1');
  // A random suffix keeps two runs started in the same second apart (runQuestions refuses an id that has rows); at most
  // 80 + 14 + 6 + 17 + 7 = 124 characters (stem, the longest DD-13 condition, run, time, suffix), within --from-log's 128.
  const evalRun = fromLog
    ?? `${set.stem}.${condition}.r${repetition}.${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}.${crypto.randomUUID().slice(0, 6)}`;
  const file = resolve(v.out ?? join('eval', 'results', `${evalRun}.json`));
  if (v.out !== undefined && (!file.endsWith('.json') || !isDirectory(dirname(file)))) throw badArgument('--out must name a .json file in an existing folder.');
  if (lstatSync(file, { throwIfNoEntry: false })) throw new ChaError('invalid', 'file_exists', `${file} exists: a results file is never overwritten.`);
  const live = fromLog === undefined ? { config: parseConfig(settingsFromEnv(env)), ...llmModeFromEnv(env) } : undefined;

  const startedAt = Date.now();
  const db = open(dbFile, { create: false });
  try {
    if (live) {
      const snapshot = pickSnapshot(db, live.config, v.snapshot === undefined ? undefined : Number(v.snapshot));
      requireAnalysed(snapshot);
      checkSha(set, snapshot);
      checkSpans(db, snapshot.id, set.questions);
      const policy = policyFor(live.config, snapshot.visibility);
      gate(policy); // once, before the first question (04 section 5.4)
      await resolveCommit(snapshot.repo_root, snapshot.sha); // the validator reads cited lines there (D18)
      startModel(live.config, env);
      await runQuestions(db, snapshot, set.questions, {
        config: live.config, policy, evalRun, repetition, log: (line) => process.stderr.write(`cha: ${clean(line.replace(/\s*\n\s*/g, ' '))}\n`),
      });
    }
    const computed = computeResults(db, evalRun, set);
    // Paths relative to the working folder: a committed results file names no home folder.
    const shown = (p: string) => relative(process.cwd(), p).replaceAll('\\', '/');
    const results: Results = {
      run: {
        eval_run: evalRun, from_log: !live, mode: live?.mode ?? null, questions_file: shown(questionsFile),
        cassette_dir: live ? shown(resolve(live.cassetteDir)) : null, cha_commit: await chaCommit(env), node: process.version,
        started_at: startedAt, finished_at: Date.now(), metrics_sha256: metricsSha256(computed.metrics),
      },
      ...computed,
    };
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`, { flag: 'wx' }); // never overwrites
    const mismatch = baseline && baselineMismatch(computed.metrics, baseline);
    if (mismatch) throw new ChaError('conflict', 'baseline_mismatch', `${mismatch} Results written to ${file}.`);
    return { results, file };
  } finally {
    db.close();
  }
}

/** SEC-09: printed after every purge (03 UC-10). */
export const PROVIDER_COPIES_NOTICE = 'Copies of redacted code excerpts and questions already sent to the Gemini API are outside '
  + "CHA's control and were not deleted. Provider data terms: https://aistudio.google.com/docs/terms";

/**
 * SEC-09, UC-10: the file is checked first, so a wrong file is reported as such also without --yes; nothing is deleted
 * without --yes (confirmation_required). The CLI holds no open connection here; the extension also closes its own (CHA-84).
 */
function purgeCommand(args: string[]): { removed: string[]; notice: string } {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false, options: { db: { type: 'string' }, yes: { type: 'boolean' }, json: { type: 'boolean' } },
  });
  const dbFile = dbPath(v.db);
  const plan = purgePlan(dbFile);
  if (!v.yes) throw new ChaError('invalid', 'confirmation_required', `Would delete ${plan.join(', ')}. Re-run with --yes.`);
  return { removed: purge(dbFile), notice: PROVIDER_COPIES_NOTICE };
}

// C0 and C1 control characters (other than newline) never reach the terminal (04 section 7, LLM05).
const clean = (s: string) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '');
// D3: the same, but keeping tab, for repository lines (a tab is no escape sequence; excerpts keep their indentation).
const cleanText = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');

/** D3: one line of JSON for stdout. JSON.stringify escapes only C0, so DEL and C1 (U+007F-U+009F) are escaped here too. */
const jsonLine = (value: unknown) =>
  `${JSON.stringify(value).replace(/[\u007f-\u009f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`;

/** FR-18: ranked chunks as `path:start-end`, with both ranks; --json adds the redacted chunk text. */
function printHits({ snapshot, hits }: { snapshot: RepoRow; hits: Fused<StoredChunk>[] }, json: boolean): void {
  if (json) {
    const results = hits.map((h, i) => ({
      rank: i + 1, path: h.path, start_line: h.start_line, end_line: h.end_line, kind: h.kind, symbol: h.symbol,
      score: h.score, fts_rank: h.ftsRank, vector_rank: h.vecRank, text: h.text,
    }));
    process.stdout.write(jsonLine({ snapshot: { id: snapshot.id, sha: snapshot.sha }, results }));
    return;
  }
  const lines = hits.map((h, i) => `${i + 1}. ${h.path}:${h.start_line}-${h.end_line}${h.symbol ? ` ${h.symbol}` : ''}`
    + ` (full-text rank ${h.ftsRank ?? '-'}, vector rank ${h.vecRank ?? '-'})`);
  process.stdout.write(clean(`snapshot ${snapshot.id} at ${snapshot.sha}\n${lines.join('\n') || 'no chunks found'}\n`));
}

/**
 * 04 section 3.10.7 and SEC-05 (D3): model text on one line, control characters removed and Markdown escaped, so it can
 * neither render as a link, image or HTML nor forge a citation line; repository lines keep their text and tabs and are
 * indented 8 spaces (an inert code block in Markdown). A refusal names the SHA and shows only unverified file leads.
 */
function printAnswer(r: AskResult, json: boolean): void {
  if (json) {
    process.stdout.write(jsonLine(r));
    return;
  }
  if (r.refusal) {
    const leads = r.refusal.leads.map((p) => `- ${cleanText(p)}`).join('\n');
    process.stdout.write(`${cleanText(r.refusal.message)}\n${leads && `\nunverified leads (retrieved files, not checked):\n${leads}\n`}`);
    return;
  }
  const said = (s: string) => escapeMd(cleanText(s).replace(/\s*\n\s*/g, ' '));
  const out = [`answer at commit ${r.snapshot.sha} (snapshot ${r.snapshot.id})`, ''];
  r.claims.forEach((c, i) => {
    out.push(`claim ${i + 1}: ${said(c.text)}`);
    for (const x of c.citations) {
      out.push(`  ${cleanText(x.path)}:${x.start_line}-${x.end_line} verified at ${r.snapshot.sha.slice(0, 7)}`, '',
        ...x.excerpt.map((line, k) => `        ${x.start_line + k}| ${cleanText(line)}`), '');
    }
  });
  for (const u of r.unsupported) out.push(`unsupported: ${said(u.text)} (${u.reasons.join(', ')})`, '');
  out.push(r.notice);
  process.stdout.write(`${out.join('\n')}\n`);
}

/**
 * FR-34 and 05 section 3.8 (counts next to rates): the run, validity, refusal rates, tokens and latency, then the results
 * file; --json gives the run, the file, completeness, the metrics hash and the aggregates. An incomplete run says so on stderr.
 */
function printEval(r: Results, file: string, json: boolean): void {
  const a = r.metrics.aggregates;
  if (json) {
    process.stdout.write(jsonLine({ eval_run: r.run.eval_run, results: file, complete: r.complete, metrics_sha256: r.run.metrics_sha256, aggregates: a }));
  } else {
    const pct = (x: { rate: number | null }) => (x.rate === null ? 'n/a' : `${(x.rate * 100).toFixed(1)}%`);
    const num = (x: number | null) => (x === null ? '-' : String(Math.round(x)));
    const { citation_micro: cv, claim_micro: claims } = a.citation_validity;
    const { correct_refusal: crr, false_refusal: frr, tokens: t } = a;
    const { p50, p95 } = r.timing.aggregates.total;
    process.stdout.write(clean(`${[
      `eval run ${r.run.eval_run}: ${a.n} questions, ${a.scored} scored, ${a.errors} errors, ${a.missing} missing, ${a.not_scored} not scored`,
      `citation validity ${cv.valid}/${cv.total} = ${pct(cv)} (claims ${claims.valid}/${claims.total}, invalid outputs ${a.citation_validity.invalid_outputs})`,
      `correct refusal ${crr.refused}/${crr.of} = ${pct(crr)}, false refusal ${frr.refused}/${frr.of} = ${pct(frr)}`,
      `tokens in ${t.in_total} (mean ${num(t.in_mean)}), out ${t.out_total} (mean ${num(t.out_mean)}) over ${t.calls} calls`,
      `latency total p50 ${num(p50)} ms, p95 ${num(p95)} ms`,
      `results ${file}`,
    ].join('\n')}\n`));
  }
  if (!r.complete) {
    process.stderr.write(`cha: the run is incomplete (${a.errors} errors, ${a.missing} missing): rerun it; an incomplete run is not reported (05 section 6.6).\n`);
  }
}

function printSnapshot(s: RepoRow, json: boolean): void {
  const view = { id: s.id, sha: s.sha, status: s.status, error: s.error, stats: JSON.parse(s.stats) as unknown, warnings: JSON.parse(s.warnings) as unknown };
  // Warnings can hold author names (possible_alias), so the text form is cleaned too.
  process.stdout.write(json ? jsonLine({ snapshot: view }) : clean(`snapshot ${s.id} ${s.status} at ${s.sha}\nstats: ${s.stats}\nwarnings: ${s.warnings}\n`));
}

/** Errors (04 section 5.4): exit 2 for invalid input and policy, 1 otherwise; with --json also a JSON object on stdout. */
function report(e: unknown, json: boolean): number {
  const isParseError = e instanceof TypeError && String((e as { code?: unknown }).code).startsWith('ERR_PARSE_ARGS');
  const err = isParseError ? badArgument(e.message) : e;
  const body = err instanceof ChaError ? { kind: err.kind, code: err.code, message: err.message }
    : { kind: 'internal', code: 'internal_error', message: err instanceof Error ? err.message : String(err) };
  const message = clean(body.message.replace(/\s*\n\s*/g, ' '));
  if (json) process.stdout.write(jsonLine({ error: { ...body, message } }));
  process.stderr.write(`cha: ${message}\n`);
  return exitCode(err);
}

/**
 * --json as parseArgs reads it (after `--` it is a positional), so errors from a strict parse can still be JSON.
 * Strict parsing never takes `--json` as another option's value, so on success this equals values.json.
 */
const wantsJson = (args: string[]) => parseArgs({ args, strict: false, allowPositionals: true, tokens: true })
  .tokens.some((t) => t.kind === 'option' && t.name === 'json');

/** The CLI in-process (06 level C): returns the exit code instead of exiting. */
export async function main(argv: string[], env: NodeJS.ProcessEnv = process.env, wasm = BUNDLE_WASM): Promise<number> {
  const [command, ...rest] = argv;
  const json = wantsJson(rest);
  try {
    if (command === 'index') {
      printSnapshot(await indexCommand(rest, env, wasm), json);
      return 0;
    }
    if (command === 'ask') {
      const r = await askCommand(rest, env);
      if ('hits' in r) printHits(r, json);
      else printAnswer(r, json); // a refusal is success too (exit 0)
      return 0;
    }
    if (command === 'risk') {
      const r = riskCommand(rest, env);
      process.stdout.write(json ? jsonLine(r) : clean(riskMarkdown(r)));
      return 0;
    }
    if (command === 'eval') {
      const { results, file } = await evalCommand(rest, env);
      printEval(results, file, json);
      return results.complete ? 0 : 1; // an error or missing row fails the run, so a replay cassette miss fails CI (FR-35)
    }
    if (command === 'purge') {
      const r = purgeCommand(rest);
      process.stdout.write(json ? jsonLine(r) : clean(`${r.removed.map((p) => `removed ${p}`).join('\n')}\n${r.notice}\n`));
      return 0;
    }
    if (command === 'spike') {
      // W0 spikes from the CLI bundle (CHA-68 to CHA-70).
      const result = await runSpikes({ ...wasm, dbFile: join(tmpdir(), `cha-spike-${process.pid}.sqlite`) });
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      return result.ok ? 0 : 1;
    }
    if (command === '--help' || command === 'help') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    if (command !== undefined && PLANNED.includes(command)) {
      throw new ChaError('invalid', 'not_built', `The ${command} command is not built yet. See docs/07_Project_Plan_and_Roadmap.md.`);
    }
    process.stderr.write(`${USAGE}\n`);
    return 2;
  } catch (e) {
    return report(e, json);
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
