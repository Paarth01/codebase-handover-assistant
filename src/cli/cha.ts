// Headless front end (04 sections 3.14, 5.3 and 5.4; FR-32). Arguments through node:util parseArgs (ADR-021).
import { randomUUID } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  baselineMismatch, BUILT_CONDITIONS, checkSha, checkSpans, computeResults, exportSheet, importGrades, loadQuestions, metricsSha256,
  runQuestions, type Condition, type Grades, type QuestionSet, type Results,
} from '../../eval/run_eval';
import {
  agreement, CONSTANTS, faithfulness, incompleteAdvice, judgeAll, labelSummary, loadJudgeInput, type JudgeOptions, type JudgeResults,
} from '../../eval/judge';
import {
  ChaError, checkQuestion, exitCode, isFullSha, llmModeFromEnv, parseConfig, saltFromEnv, settingsFromEnv, type Config,
} from '../core/config';
import { riskMarkdown, riskReport, type RiskReport } from '../core/analysis';
import { ask, retrieveOnly, type AskResult } from '../core/answer';
import { repoRoot, resolveCommit } from '../core/git';
import { indexSnapshot, type WasmPaths } from '../core/ingest';
import { configure } from '../core/llm';
import {
  approve, checkGenerate, exportReviewed, generate, inside, listQuestions, questionCounts, realish, setQuestion, showPack, TRANSITIONS,
  type Generated, type PackView, type QuestionCounts, type QuestionStatus, type QuestionView,
} from '../core/pack';
import { egressNotice, escapeMd, gate, GEMINI_TERMS, policyFor } from '../core/redact';
import type { Fused } from '../core/retrieval';
import { runSpikes } from '../core/spikes';
import {
  open, pickSnapshot, PROVIDER_COPIES_NOTICE, purge, purgePlan, requireAnalysed, type RepoRow, type StoredChunk,
} from '../core/store';
import { recheck, type RecheckResult } from '../core/validator';

const USAGE = `usage: cha <command> [options]
  cha index --repo <path> --sha <full sha> --visibility public|private --db <file.sqlite>
            [--module-root <dir>] [--index-prefix <dir>] [--mailmap <file>] [--json]
  cha ask "<question>" [--retrieve-only] --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]
  cha risk --db <file.sqlite> [--module <name>] [--snapshot <id>] [--json]
  cha pack --module <name> --db <file.sqlite> [--snapshot <id>] [--repo <path>] [--json]
  cha pack --approve <pack_id> --file <draft.md> --role "<role>" --db <file.sqlite> [--json]
  cha pack --export <pack_id> --out <file.md> --db <file.sqlite> [--json]
  cha pack --show <pack_id> --db <file.sqlite> [--json]
  cha pack --questions [--module <name>] --db <file.sqlite> [--json]
  cha pack --question <id> --set open|answered|escalated|dropped --text "<text>" --role "<role>" --db <file.sqlite> [--json]
  cha recheck --db <file.sqlite> --sha <full sha> [--repo <path>] [--json]
  cha eval --db <file.sqlite> --questions <file.jsonl> [--run <n>] [--from-log <eval_run>] [--condition cha|no_retrieval]
           [--snapshot <id>] [--out <file.json>] [--baseline <file.json>] [--json]
  cha eval --db <file.sqlite> --questions <file.jsonl> --export-sheet <sheet.csv> --key <key.csv>
           --from-log <eval_run> [--from-log <eval_run>]... [--json]
  cha eval --questions <file.jsonl> --import-grades <sheet.csv> --key <key.csv> [--out <file.json>] [--json]
  cha eval --judge --db <file.sqlite> --questions <file.jsonl> --key <key.csv> --labels <labels.csv> [--out <file.json>] [--json]
  cha eval --db <file.sqlite> --questions <file.jsonl> --key <key.csv> --labels <labels.csv> [--labels <second.csv>] [--json]
  cha purge --db <file.sqlite> --yes [--json]
  cha spike
Not built yet: index --mailmap. Configuration comes from CHA_* environment
variables (04 section 5.3); GEMINI_API_KEY holds the key for live and record modes.`;

// dist/cli.js sits next to web-tree-sitter.wasm, one folder below grammars/ (04 R9). Tests pass node_modules paths.
const BUNDLE_WASM: WasmPaths = { runtimeWasm: join(__dirname, 'web-tree-sitter.wasm'), grammarDir: join(__dirname, '..', 'grammars') };

const MAX_USER_FILE = 1_000_000; // SEC-06 size limit for user-supplied files (proposed)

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

/** SEC-06: a user-supplied .csv input of at most 1 MB (the FR-37 graded sheet and its key). */
function csvInput(value: string, flag: string): string {
  const file = userFile(value, flag);
  if (!file.endsWith('.csv')) throw badArgument(`${flag} must name a .csv file.`);
  return file;
}

/** An output file with extension `ext` in an existing folder, or `fallback` (created as needed); never overwritten. */
function newFile(value: string | undefined, flag: string, ext: string, fallback = ''): string {
  const file = resolve(value ?? fallback);
  if (value !== undefined && (!file.endsWith(ext) || !isDirectory(dirname(file)))) throw badArgument(`${flag} must name a ${ext} file in an existing folder.`);
  if (lstatSync(file, { throwIfNoEntry: false })) throw new ChaError('invalid', 'file_exists', `${file} exists: it is never overwritten.`);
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
  if (mode !== 'replay') process.stderr.write(`cha: notice: ${egressNotice(config.geminiTier)} Data terms: ${GEMINI_TERMS}\n`);
}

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

  // 3-4. The commit check (CHA never fetches, FR-01), the snapshot row (FR-08, DD-17) and the stages, in core (FR-50).
  return indexSnapshot({ repo: repoDir, sha, visibility, dbFile, config, salt, wasm }, policy);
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

/**
 * FR-31, R5: every ready snapshot's stored answers and packs rechecked at a newer commit, in core (FR-50). No model is called,
 * so there is no model configuration, gate, notice or key; --repo names a clone holding both commits.
 */
async function recheckCommand(args: string[]): Promise<RecheckResult> {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: { db: { type: 'string' }, sha: { type: 'string' }, repo: { type: 'string' }, json: { type: 'boolean' } },
  });
  const sha = required(v.sha, '--sha');
  if (!isFullSha(sha)) {
    throw new ChaError('invalid', 'bad_sha', '--sha must be a full lowercase hexadecimal commit SHA (40 or 64 digits); '
      + 'branch names, tags and short SHAs are refused (FR-01).');
  }
  const dbFile = dbPath(v.db);
  const repoDir = v.repo === undefined ? undefined : resolve(v.repo);
  if (repoDir !== undefined && !isDirectory(repoDir)) throw badArgument('--repo must be an existing directory: a clone holding both commits.');
  return recheck(dbFile, sha, { root: repoDir === undefined ? undefined : await repoRoot(repoDir) });
}

const ID = /^[1-9]\d{0,8}$/;

/** Runs fn on the database file, closed afterwards (read paths: the file must exist, 04 section 4.5). */
function inDb<T>(dbFile: string, fn: (db: ReturnType<typeof open>) => T): T {
  const db = open(dbFile, { create: false });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

type PackOutput =
  | { action: 'generate'; r: Generated }
  | { action: 'approve'; r: ReturnType<typeof approve> }
  | { action: 'export'; r: ReturnType<typeof exportReviewed>; out: string }
  | { action: 'show'; r: ReturnType<typeof showPack> }
  | { action: 'questions'; questions: QuestionView[]; counts: QuestionCounts[] }
  | { action: 'question'; r: ReturnType<typeof setQuestion> };

/**
 * FR-27 to FR-30 (04 section 5.3): exactly one action per call, each taking only its own flags (SEC-06), all in core (FR-50).
 * Generate checks the module and the pack folder (no git, no model) before the gate, the commit check and the egress notice,
 * like cha ask; the other actions read and write the database only, with no model settings, gate, git or key.
 */
async function packCommand(args: string[], env: NodeJS.ProcessEnv): Promise<PackOutput> {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: {
      db: { type: 'string' }, json: { type: 'boolean' }, module: { type: 'string' }, snapshot: { type: 'string' }, repo: { type: 'string' },
      approve: { type: 'string' }, file: { type: 'string' }, role: { type: 'string' }, export: { type: 'string' }, out: { type: 'string' },
      show: { type: 'string' }, questions: { type: 'boolean' }, question: { type: 'string' }, set: { type: 'string' }, text: { type: 'string' },
    },
  });
  const own: Record<PackOutput['action'], (keyof typeof v)[]> = {
    generate: ['module', 'snapshot', 'repo'], approve: ['approve', 'file', 'role'], export: ['export', 'out'], show: ['show'],
    questions: ['questions', 'module'], question: ['question', 'set', 'text', 'role'],
  };
  const named = (['approve', 'export', 'show', 'questions', 'question'] as const).filter((a) => v[a] !== undefined);
  const action = named.length === 0 && v.module !== undefined ? 'generate' : named.length === 1 ? named[0]! : undefined;
  if (action === undefined) throw badArgument('cha pack takes exactly one action: --module, --approve, --export, --show, --questions or --question.');
  const extra = (Object.keys(v) as (keyof typeof v)[]).find((f) => v[f] !== undefined && f !== 'db' && f !== 'json' && !own[action].includes(f));
  if (extra !== undefined) throw badArgument(`cha pack --${action === 'generate' ? 'module' : action} does not take --${extra}.`);
  const id = (flag: 'approve' | 'export' | 'show' | 'question') => {
    if (!ID.test(v[flag]!)) throw badArgument(`--${flag} must be an ID (a positive integer).`);
    return Number(v[flag]);
  };

  if (action === 'generate') {
    const module = required(v.module, '--module');
    if (v.snapshot !== undefined && !ID.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
    const dbFile = dbPath(v.db);
    const config = parseConfig(settingsFromEnv(env));
    llmModeFromEnv(env);
    const repoDir = v.repo === undefined ? undefined : resolve(v.repo);
    if (repoDir !== undefined && !isDirectory(repoDir)) throw badArgument('--repo must be an existing directory: a clone holding the snapshot commit.');
    const db = open(dbFile, { create: false });
    try {
      const snapshot = pickSnapshot(db, config, v.snapshot === undefined ? undefined : Number(v.snapshot));
      checkGenerate(db, snapshot, module, { dbFile }); // unknown_module and P11 before any git process or model call (TC-70)
      const policy = policyFor(config, snapshot.visibility);
      gate(policy);
      const root = repoDir === undefined ? snapshot.repo_root : await repoRoot(repoDir);
      await resolveCommit(root, snapshot.sha); // the validator reads the cited lines there (D18)
      startModel(config, env);
      return { action, r: await generate(db, snapshot, module, { dbFile, config, policy, root }) };
    } finally {
      db.close();
    }
  }
  if (action === 'approve') {
    const packId = id('approve');
    const file = userFile(required(v.file, '--file'), '--file');
    const role = required(v.role, '--role');
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
    } catch {
      throw badArgument('--file must be UTF-8 text.');
    }
    return { action, r: inDb(dbPath(v.db), (db) => approve(db, packId, text, role)) }; // writes no file (P6)
  }
  if (action === 'export') {
    const packId = id('export');
    const out = newFile(required(v.out, '--out'), '--out', '.md');
    const r = inDb(dbPath(v.db), (db) => exportReviewed(db, packId));
    writeFileSync(out, r.markdown, { flag: 'wx' }); // never overwrites
    return { action, r, out };
  }
  if (action === 'show') {
    const packId = id('show');
    return { action, r: inDb(dbPath(v.db), (db) => showPack(db, packId)) };
  }
  if (action === 'questions') {
    if (v.module === '') throw badArgument('--module must name a module.');
    return inDb(dbPath(v.db), (db) => ({ action, questions: listQuestions(db, v.module), counts: questionCounts(db, v.module) }));
  }
  const questionId = id('question');
  const to = required(v.set, '--set');
  if (!Object.hasOwn(TRANSITIONS, to)) throw badArgument('--set must be open, answered, escalated or dropped.');
  const text = required(v.text, '--text');
  const role = required(v.role, '--role');
  return { action, r: inDb(dbPath(v.db), (db) => setQuestion(db, questionId, to as QuestionStatus, text, role)) };
}

// DD-13's conditions (the qa_log CHECK). BUILT_CONDITIONS run; the ablations are not built (CHA-65).
const CONDITIONS = ['cha', 'no_retrieval', 'fts_only', 'vector_only', 'validator_off', 'refusal_off', 'expansion', 'cha_local'];
const RUN_NAME = /^[A-Za-z0-9._-]{1,128}$/;

// Paths relative to the working folder: a committed results file names no home folder.
const shown = (p: string) => relative(process.cwd(), p).replaceAll('\\', '/');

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
 * after the results file is written. --export-sheet and --import-grades are FR-37's two other modes (one per call);
 * --judge is FR-38's (CHA-63), and --labels alone summarises CHA-49's claim-level labels.
 */
async function evalCommand(args: string[], env: NodeJS.ProcessEnv): Promise<{ results: Results; file: string } | { sheet: string; key: string; rows: number }
    | { grades: Grades; file: string } | { judged: JudgeResults; file: string } | ReturnType<typeof labelsCommand>> {
  const { values: v } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: {
      db: { type: 'string' }, questions: { type: 'string' }, run: { type: 'string' }, 'from-log': { type: 'string', multiple: true },
      condition: { type: 'string' }, snapshot: { type: 'string' }, out: { type: 'string' }, baseline: { type: 'string' }, json: { type: 'boolean' },
      'export-sheet': { type: 'string' }, 'import-grades': { type: 'string' }, key: { type: 'string' },
      judge: { type: 'boolean' }, labels: { type: 'string', multiple: true },
    },
  });
  const questionsFile = userFile(required(v.questions, '--questions'), '--questions');
  const set = loadQuestions(questionsFile);
  const unused = (mode: string, flags: (keyof typeof v)[]) => {
    const extra = flags.find((f) => v[f] !== undefined);
    if (extra !== undefined) throw badArgument(`${mode} does not take --${extra}.`);
  };
  if (v['import-grades'] !== undefined) {
    unused('--import-grades', ['db', 'run', 'from-log', 'condition', 'snapshot', 'baseline', 'export-sheet', 'judge', 'labels']);
    return importCommand(set, v['import-grades'], v.key, v.out);
  }
  const dbFile = dbPath(v.db);
  const runs = v['from-log'] ?? [];
  if (!runs.every((r) => RUN_NAME.test(r))) throw badArgument('--from-log must name an eval run: at most 128 letters, digits, ".", "_" or "-".');
  if (v['export-sheet'] !== undefined) {
    unused('--export-sheet', ['run', 'condition', 'snapshot', 'out', 'baseline', 'judge', 'labels']);
    return exportCommand(set, dbFile, runs, v['export-sheet'], v.key);
  }
  if (v.judge) {
    unused('--judge', ['run', 'from-log', 'condition', 'snapshot', 'baseline']);
    return judgeCommand(set, questionsFile, dbFile, v, env);
  }
  if (v.labels !== undefined) {
    unused('--labels', ['run', 'from-log', 'condition', 'snapshot', 'baseline', 'out']);
    return labelsCommand(set, dbFile, v.key, v.labels);
  }
  if (v.key !== undefined) throw badArgument('--key goes with --export-sheet, --import-grades, --judge or --labels.');
  if (runs.length > 1) throw badArgument('--from-log names one run, except with --export-sheet.');
  const fromLog = runs[0];
  // The rebuild takes its snapshot, repetition and condition from the run's own rows (3.4's Rebuild mode takes none of them).
  if (fromLog !== undefined) unused('--from-log', ['run', 'snapshot', 'condition']);
  if (v.run !== undefined && !/^[1-9]\d{0,3}$/.test(v.run)) throw badArgument('--run must be a repetition number from 1 to 9999.');
  if (v.snapshot !== undefined && !/^[1-9]\d{0,8}$/.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
  const condition = v.condition ?? 'cha';
  if (!CONDITIONS.includes(condition)) throw badArgument(`--condition must be one of ${CONDITIONS.join(', ')}.`);
  if (!(BUILT_CONDITIONS as readonly string[]).includes(condition)) {
    throw new ChaError('invalid', 'not_built', `--condition ${condition} is not built yet (FR-36: ${BUILT_CONDITIONS.join(' and ')} are).`);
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
  const file = newFile(v.out, '--out', '.json', join('eval', 'results', `${evalRun}.json`));
  const live =fromLog === undefined ? { config: parseConfig(settingsFromEnv(env)), ...llmModeFromEnv(env) } : undefined;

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
        config: live.config, policy, evalRun, repetition, condition: condition as Condition, repoUrl: set.repoUrl,
        log: (line) => process.stderr.write(`cha: ${clean(line.replace(/\s*\n\s*/g, ' '))}\n`),
      });
    }
    const computed = computeResults(db, evalRun, set);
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

/**
 * FR-37 export: the blind sheet and its key from complete runs' qa_log rows, with no configuration, gate or model call.
 * Both files are new; the key stays away from graders until grading and the agreement check are done (05 section 5.10).
 */
function exportCommand(set: QuestionSet, dbFile: string, runs: string[], sheetValue: string, keyValue: string | undefined) {
  if (runs.length === 0) throw badArgument('--export-sheet needs --from-log <eval_run>, once per run.');
  if (new Set(runs).size !== runs.length) throw badArgument('--from-log names a run twice.');
  const sheet = newFile(sheetValue, '--export-sheet', '.csv');
  const key = newFile(required(keyValue, '--key'), '--key', '.csv');
  if (sheet === key) throw badArgument('--export-sheet and --key must name two files.');
  const db = open(dbFile, { create: false });
  let out: ReturnType<typeof exportSheet>;
  try {
    out = exportSheet(db, set, runs);
  } finally {
    db.close();
  }
  // SEC-06: --import-grades and --key read at most MAX_USER_FILE bytes, so neither file is written when one is larger, the
  // sheet counted with 8 bytes a row for its grades (accuracy, support, facts_present); notes are the grader's to fit.
  if (Buffer.byteLength(out.sheet) + 8 * out.rows > MAX_USER_FILE || Buffer.byteLength(out.key) > MAX_USER_FILE) {
    const fix = runs.length > 1 ? 'export fewer runs (fewer --from-log)' : 'export against a question file with fewer questions, and import with that same file';
    throw badArgument(`The graded sheet or the key would be over 1 MB, which --import-grades cannot read back: ${fix}.`);
  }
  writeFileSync(sheet, out.sheet, { flag: 'wx' });
  writeFileSync(key, out.key, { flag: 'wx' });
  return { sheet, key, rows: out.rows };
}

/** FR-37 import: a graded sheet and its key (no database) into a grades results file, never overwritten. */
function importCommand(set: QuestionSet, sheetValue: string, keyValue: string | undefined, out: string | undefined) {
  const sheet = csvInput(sheetValue, '--import-grades');
  const key = csvInput(required(keyValue, '--key'), '--key');
  const file = newFile(out, '--out', '.json', join('eval', 'results', `${basename(sheet, '.csv')}.grades.json`));
  const grades = importGrades(set, sheet, key);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(grades, null, 2)}\n`, { flag: 'wx' });
  return { grades, file };
}

/**
 * FR-38 (05 section 4.3; CHA-63): the judge on the `cha` answers an FR-37 key names, against claim-level labels. Every check
 * comes before the egress notice and any model call (04 section 5.4). Record or replay only: every prompt sent is then in a
 * cassette (SEC-10), and replay regenerates the results with no key (05:453). The results file is new (wx), also when the
 * run is incomplete; an --out made during the run fails file_exists, its results kept as <stem>.<run id>.json. In record,
 * each prompt is also appended, before its call, to a sent log beside the results file (new, wx), with the run id and the
 * answer, so a failed cassette write or an interrupted run still leaves it attributable.
 */
async function judgeCommand(set: QuestionSet, questionsFile: string, dbFile: string, v: { key?: string; labels?: string[]; out?: string },
    env: NodeJS.ProcessEnv): Promise<{ judged: JudgeResults; file: string }> {
  const keyFile = csvInput(required(v.key, '--key'), '--key');
  if ((v.labels?.length ?? 0) > 1) throw badArgument('--judge takes one --labels file.');
  const labelsFile = csvInput(required(v.labels?.[0], '--labels'), '--labels');
  const file = newFile(v.out, '--out', '.json', join('eval', 'results', `${basename(labelsFile, '.csv')}.judge.json`));
  const config = parseConfig(settingsFromEnv(env));
  if (config.judgeModel.trim() === '') throw new ChaError('invalid', 'bad_setting', 'cha.judgeModel (CHA_JUDGE_MODEL) must name the judge model.');
  const { mode, cassetteDir } = llmModeFromEnv(env);
  if (mode === 'live') {
    throw new ChaError('invalid', 'bad_setting', 'CHA_LLM_MODE must be record or replay for --judge, so every prompt it sends is a cassette (05 section 4.3).');
  }
  const sentLog = mode === 'record' ? newFile(undefined, '--out', '.jsonl', file.replace(/\.json$/, '.sent.jsonl')) : null;
  const startedAt = Date.now();
  const db = open(dbFile, { create: false });
  let input: ReturnType<typeof loadJudgeInput>;
  try {
    input = loadJudgeInput(db, set, keyFile, labelsFile);
  } finally {
    db.close();
  }
  const generation = [...new Set(input.items.flatMap((i) => (i.gen_model ? [i.gen_model] : [])))].sort();
  if (generation.includes(config.judgeModel)) {
    throw new ChaError('invalid', 'bad_setting', 'cha.judgeModel (CHA_JUDGE_MODEL) must differ from the generation model of the judged answers (05 section 4.3).');
  }
  // One check per database file in practice: its first snapshot binds every later one's visibility (DD-17).
  if (input.snapshots.some((s) => s.visibility !== 'public')) {
    throw new ChaError('policy', 'private_code', 'These answers are from a private snapshot: the judge never sends non-public code to a cloud provider (05 section 4.3).');
  }
  const cassettes = resolve(cassetteDir);
  for (const s of input.snapshots) {
    for (const [what, p] of [['--out', file], ['CHA_CASSETTE_DIR', cassettes]] as const) {
      if (inside(realish(p), realish(s.repo_root))) throw badArgument(`${what} ${p} is inside the evaluation repository ${s.repo_root}: keep outputs outside it (05 section 3.7).`);
    }
  }
  const policy = policyFor(config, 'public');
  gate(policy);
  // The judge model takes the generation model's place for this command, so it is the model called and the one in each
  // cassette key, with no change to llm.ts (Q10; a CLI process runs one command).
  startModel({ ...config, generationModel: config.judgeModel }, env);
  const runId = randomUUID();
  mkdirSync(dirname(file), { recursive: true });
  let sent: JudgeOptions['sent'];
  if (sentLog !== null) {
    const key = env.GEMINI_API_KEY!; // record: llm.configure refused a missing key
    const line = (o: object) => `${JSON.stringify(o).replaceAll(key, '[REDACTED:api-key]')}\n`; // as llm.ts filters a cassette
    writeFileSync(sentLog, line({ run_id: runId, started_at: startedAt, results: shown(file), mode, provider: config.provider, judge_model: config.judgeModel,
      questions_sha256: set.sha256, key_sha256: input.key_sha256, labels_sha256: input.labels_sha256, max_input_tokens: config.maxInputTokens }), { flag: 'wx' });
    // ponytail: appendFileSync survives an interrupted process, not a power cut (no fsync, as cassettes).
    sent = (item, prompt) => appendFileSync(sentLog, line({ run_id: runId, at: Date.now(), row: item.row, eval_run: item.eval_run, qa_id: item.qa_id,
      question_id: item.question_id, prompt }));
  }
  const answers = await judgeAll(input.items, policy, { maxInputTokens: config.maxInputTokens, log: (line) => process.stderr.write(`cha: ${clean(line)}\n`), sent });
  const agreed = agreement(answers);
  const judged: JudgeResults = {
    run: {
      mode, provider: config.provider, judge_model: config.judgeModel, generation_models: generation, temperature: 0, questions_file: shown(questionsFile),
      questions_sha256: set.sha256, key_sha256: input.key_sha256, labels_sha256: input.labels_sha256, cassette_dir: shown(cassettes),
      cha_commit: await chaCommit(env), node: process.version, started_at: startedAt, finished_at: Date.now(), run_id: runId,
      sent_log: sentLog && shown(sentLog), max_input_tokens: config.maxInputTokens,
    },
    constants: CONSTANTS, answers, not_judged: input.not_judged, ignored_label_rows: input.ignored_label_rows, agreement: agreed,
    faithfulness: faithfulness(answers, agreed), complete: agreed.errors === 0,
  };
  const body = `${JSON.stringify(judged, null, 2)}\n`;
  try {
    writeFileSync(file, body, { flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    // --out appeared during the run: keep the verdict beside it, never over it (PR #94 review).
    const kept = file.replace(/\.json$/, `.${runId}.json`);
    writeFileSync(kept, body, { flag: 'wx' });
    throw new ChaError('conflict', 'file_exists', `${file} appeared during the run and is never overwritten: its results are kept in ${kept}.`);
  }
  return { judged, file };
}

/** CHA-49 and NFR-14 (05 metric 3): the claim-level labels alone, or against a second grader's, with no configuration or model call. */
function labelsCommand(set: QuestionSet, dbFile: string, keyValue: string | undefined, labels: string[]) {
  if (labels.length > 2) throw badArgument('--labels names one file, or two to compare a second grader\'s labels with the first.');
  const keyFile = csvInput(required(keyValue, '--key'), '--key');
  const [first, second] = labels.map((l) => csvInput(l, '--labels')) as [string, string?];
  const db = open(dbFile, { create: false });
  try {
    const read = (f: string) => loadJudgeInput(db, set, keyFile, f);
    return { labelled: labelSummary(read(first), first, second === undefined ? undefined : read(second), second), first, second: second ?? null };
  } finally {
    db.close();
  }
}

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
const pct = (x: { rate: number | null }) => (x.rate === null ? 'n/a' : `${(x.rate * 100).toFixed(1)}%`);
const f3 = (x: number | null) => (x === null ? 'undefined' : x.toFixed(3)); // kappa and its parts

function printEval(r: Results, file: string, json: boolean): void {
  const a = r.metrics.aggregates;
  if (json) {
    process.stdout.write(jsonLine({ eval_run: r.run.eval_run, results: file, complete: r.complete, metrics_sha256: r.run.metrics_sha256, aggregates: a }));
  } else {
    const num = (x: number | null) => (x === null ? '-' : String(Math.round(x)));
    const { citation_micro: cv, claim_micro: claims } = a.citation_validity;
    const { correct_refusal: crr, false_refusal: frr, tokens: t } = a;
    const { p50, p95 } = r.timing.aggregates.total;
    const validatorOnly = r.metrics.config.condition === 'no_retrieval' ? `, validator-only refusals ${a.validator_only_refusals}` : '';
    process.stdout.write(clean(`${[
      `eval run ${r.run.eval_run}: ${a.n} questions, ${a.scored} scored, ${a.errors} errors, ${a.missing} missing, ${a.not_scored} not scored`,
      `citation validity ${cv.valid}/${cv.total} = ${pct(cv)} (claims ${claims.valid}/${claims.total}, invalid outputs ${a.citation_validity.invalid_outputs})`,
      `correct refusal ${crr.refused}/${crr.of} = ${pct(crr)}, false refusal ${frr.refused}/${frr.of} = ${pct(frr)}${validatorOnly}`,
      `tokens in ${t.in_total} (mean ${num(t.in_mean)}), out ${t.out_total} (mean ${num(t.out_mean)}) over ${t.calls} calls`,
      `latency total p50 ${num(p50)} ms, p95 ${num(p95)} ms`,
      `results ${file}`,
    ].join('\n')}\n`));
  }
  if (!r.complete) {
    process.stderr.write(`cha: the run is incomplete (${a.errors} errors, ${a.missing} missing): rerun it; an incomplete run is not reported (05 section 6.6).\n`);
  }
}

/** FR-37: the grading sheet's files, or the grades per condition (counts next to rates, 05 section 3.8). */
function printGrading(r: { sheet: string; key: string; rows: number } | { grades: Grades; file: string }, json: boolean): void {
  if ('sheet' in r) {
    process.stdout.write(json ? jsonLine(r) : clean(`sheet ${r.sheet} (${r.rows} rows)\nkey ${r.key}: keep it from the graders until `
      + 'grading and the agreement check are done (05 section 5.10).\n'));
    return;
  }
  if (json) {
    process.stdout.write(jsonLine({ results: r.file, conditions: r.grades.conditions }));
    return;
  }
  const lines = Object.entries(r.grades.conditions).map(([c, g]) => `${c}: ${g.rows} rows, accuracy ${g.accuracy.points}/${g.accuracy.max} = `
    + `${pct(g.accuracy)}, support ${g.support.yes}/${g.support.yes + g.support.no} = ${pct(g.support)}, fact recall ${pct(g.fact_recall)}`);
  process.stdout.write(clean(`${[...lines, `results ${r.file}`].join('\n')}\n`));
}

/**
 * FR-38 (TC-102): counts, then kappa before any judge score, then the verdict; metric 8 only when usable. Ids, counts and
 * statistics only: no question, claim, code or model reason (SEC-05).
 */
function printJudge(r: JudgeResults, file: string, json: boolean): void {
  const a = r.agreement;
  const count = (s: string) => r.answers.filter((x) => x.status === s).length;
  // The total, not a count sent: an errored answer may still have been sent (a failed cassette write; PR #94 review).
  const answers = { total: r.answers.length, judged: count('judged'), failures: count('failure'), errors: a.errors };
  if (json) {
    const kappa = Object.fromEntries(a.thresholds.map((t) => [String(t.t), t.kappa]));
    process.stdout.write(jsonLine({ results: file, complete: r.complete, verdict: a.verdict, reasons: a.reasons, answers, kappa, faithfulness: r.faithfulness }));
  } else {
    const [t5, t7] = [a.thresholds[0]!, a.thresholds[1]!];
    const nj = r.not_judged;
    process.stdout.write(clean(`${[
      `judge ${r.run.judge_model}: ${answers.total} answers: ${answers.judged} judged, ${answers.failures} failures, ${answers.errors} errors; `
        + `not judged: ${nj.no_retrieval} no_retrieval, ${nj.refused} refused, ${nj.duplicates} duplicates`,
      `agreement on ${a.answers} labelled answers: kappa ${f3(t5.kappa)} at t=0.5 (p_o ${f3(t5.p_o)}, p_e ${f3(t5.p_e)}), ${f3(t7.kappa)} at t=0.7`,
      a.verdict === 'usable' ? 'judge usable' : `judge unusable: ${a.reasons.join(', ')}`,
      ...(r.faithfulness ? [`faithfulness (metric 8): mean ${r.faithfulness.mean.toFixed(3)} over ${r.faithfulness.answers} answers`] : []),
      `results ${file}`,
    ].join('\n')}\n`));
  }
  if (!r.complete) process.stderr.write(`cha: the judge run is incomplete (${a.errors} errors): ${incompleteAdvice(r)}; its verdict is unusable.\n`);
}

/** CHA-49: metric 3's counts next to its rate (05 section 3.8), and the second grader's kappa. */
function printLabels(r: ReturnType<typeof labelsCommand>, json: boolean): void {
  const s = r.labelled;
  if (json) {
    process.stdout.write(jsonLine(s));
    return;
  }
  const lines = [`labels ${r.first}: ${s.answers} answers, ${s.labelled} claims: supports ${s.claims.supports}, partial ${s.claims.partial}, `
    + `no ${s.claims.no}; citation support (metric 3) ${s.claims.supports}/${s.labelled} = ${pct({ rate: s.cs })}`];
  if (s.second) {
    lines.push(`second grader ${r.second}: ${s.second.kappa.n} claims on ${s.second.answers} answers: kappa ${f3(s.second.kappa.kappa)} (supports, partial, no), `
      + `${f3(s.second.kappa_supports.kappa)} (supports or not)`);
  }
  process.stdout.write(clean(`${lines.join('\n')}\n`));
}

/** FR-31: the counts, then one line per moved or stale citation (paths and lines only: no model text). */
function printRecheck(r: RecheckResult, json: boolean): void {
  if (json) {
    process.stdout.write(jsonLine(r));
    return;
  }
  const c = r.counts;
  const out = [`recheck at ${r.checked_sha}: ${r.answers.length} answers and ${r.packs.length} packs in ${r.snapshots.length} snapshots`,
    `citations: ${c.valid} valid, ${c.moved} moved, ${c.stale} stale (span_changed ${c.span_changed}, file_moved ${c.file_moved}, file_deleted ${c.file_deleted})`];
  const rows = [...r.answers.map((a) => ({ name: `answer ${a.qa_id}`, claims: a.claims })),
    ...r.packs.map((p) => ({ name: `pack ${p.pack_id} (${p.module} v${p.version})`, claims: p.claims }))];
  for (const { name, claims } of rows) {
    claims.forEach((claim, j) => {
      for (const x of claim.citations) {
        const what = x.status === 'moved' ? `moved to ${x.new_start}-${x.new_end}`
          : x.status === 'stale' ? `stale (${x.reason}${x.reason === 'file_moved' ? ` to ${x.new_path}` : ''})` : undefined;
        if (what) out.push(`${name}, claim ${j + 1}: ${x.path}:${x.start_line}-${x.end_line} ${what}`);
      }
    });
  }
  if (r.skipped > 0) out.push(`skipped ${r.skipped} rows whose stored citations could not be read`);
  process.stdout.write(clean(`${out.join('\n')}\n`));
}

/**
 * `cha pack` output (04 section 5.3): one JSON line per action, or text through clean; a pack's Markdown body through cleanText,
 * which keeps the excerpts' tabs (D3). Question text is folded to one line. No completion or sign-off field (FR-29, TC-58).
 */
function printPack(o: PackOutput, json: boolean): void {
  const tally = (c: QuestionCounts) => `open ${c.open}, answered ${c.answered}, escalated ${c.escalated}, dropped ${c.dropped}`;
  const counts = (c: QuestionCounts) => `counts ${c.module}: ${tally(c)}`;
  const head = (p: PackView) => `pack ${p.id} v${p.version}`;
  const write = (value: unknown, lines: string[]) => process.stdout.write(json ? jsonLine(value) : clean(`${lines.join('\n')}\n`));
  if (o.action === 'generate') {
    const { pack, file, summary: s, questionsCreated, counts: c } = o.r;
    write({ pack, file, questions: { created: questionsCreated, counts: c }, summary: {
      qa_id: s.qa_id, refused: s.refused, refusal_reason: s.refusal?.reason ?? null, claims: s.claims.length, unsupported: s.unsupported.length } }, [
      `${head(pack)} draft for module ${pack.module} at ${pack.snapshot.sha.slice(0, 7)}`, `file ${file}`,
      s.refusal ? `summary: refused (${s.refusal.reason})` : `summary: ${s.claims.length} verified claims, ${s.unsupported.length} unsupported`,
      `open questions in ${pack.module}: ${tally(c)} (${questionsCreated} new)`]);
  } else if (o.action === 'show') {
    const { pack: p, markdown, reviewed_markdown: reviewed } = o.r;
    const body = cleanText(reviewed ?? markdown);
    if (!json) process.stderr.write(`cha: ${clean(`${head(p)} ${p.status} module ${p.module} at ${p.snapshot.sha.slice(0, 7)}`)}\n`); // stdout: the text alone
    process.stdout.write(json ? jsonLine(o.r) : `${body}${body.endsWith('\n') ? '' : '\n'}`);
  } else if (o.action === 'approve') {
    const { pack, superseded } = o.r;
    write({ pack, superseded }, [`${head(pack)} reviewed by ${pack.reviewer_role}; superseded: ${superseded.join(', ') || 'none'}`]);
  } else if (o.action === 'export') {
    write({ pack: o.r.pack, out: o.out }, [`exported ${head(o.r.pack)} to ${o.out}`]);
  } else if (o.action === 'questions') {
    write({ questions: o.questions, counts: o.counts }, [
      ...o.questions.map((q) => `#${q.id} [${q.status}] ${q.module} (${q.source}${q.risk_kind ? `: ${q.risk_kind}` : ''}) `
        + `${q.question.replace(/\s*\n\s*/g, ' ')} | files: ${q.files.join(', ') || 'none'}`),
      ...(o.questions.length === 0 ? ['no open questions'] : []), ...o.counts.map(counts)]);
  } else {
    const { question: q, from, counts: c } = o.r;
    write({ question: q, counts: c }, [`question ${q.id} ${from} -> ${q.status}`, counts(c)]);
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
    if (command === 'pack') {
      printPack(await packCommand(rest, env), json); // a refused summary is success too (exit 0), as cha ask
      return 0;
    }
    if (command === 'recheck') {
      printRecheck(await recheckCommand(rest), json); // exit 0 with stale citations too (04 section 5.4)
      return 0;
    }
    if (command === 'eval') {
      const r = await evalCommand(rest, env);
      if ('judged' in r) {
        printJudge(r.judged, r.file, json);
        return r.judged.complete ? 0 : 1; // an incomplete judge run is never usable (05 Table 9); a replay miss fails it
      }
      if ('labelled' in r) {
        printLabels(r, json);
        return 0;
      }
      if (!('results' in r)) {
        printGrading(r, json);
        return 0;
      }
      printEval(r.results, r.file, json);
      return r.results.complete ? 0 : 1; // an error or missing row fails the run, so a replay cassette miss fails CI (FR-35)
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
    process.stderr.write(`${USAGE}\n`);
    return 2;
  } catch (e) {
    return report(e, json);
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
