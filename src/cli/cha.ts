// Headless front end (04 sections 3.14, 5.3 and 5.4; FR-32). Arguments through node:util parseArgs (ADR-021).
import { statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  ChaError, exitCode, isFullSha, llmModeFromEnv, parseConfig, prefixVersion, saltFromEnv, settingsFromEnv, type Config,
} from '../core/config';
import { commitTimeMs, repoRoot, resolveCommit } from '../core/git';
import { mine } from '../core/gitmine';
import { embedChunks } from '../core/embed';
import { chunkFiles, inventory, type IndexedFile, type WasmPaths } from '../core/ingest';
import { configure } from '../core/llm';
import { gate, type Policy } from '../core/redact';
import { search, type Fused } from '../core/retrieval';
import { runSpikes } from '../core/spikes';
import {
  getSnapshot, latestReadySnapshot, listSnapshots, open, setStats, setStatus, upsertSnapshot, type Database, type RepoRow, type StoredChunk,
} from '../core/store';

const PLANNED = ['risk', 'pack', 'recheck', 'eval', 'purge'];
const USAGE = `usage: cha <command> [options]
  cha index --repo <path> --sha <full sha> --visibility public|private --db <file.sqlite>
            [--module-root <dir>] [--index-prefix <dir>] [--mailmap <file>] [--json]
  cha ask "<question>" --retrieve-only --db <file.sqlite> [--snapshot <id>] [--json]
  cha spike
Not built yet: ${PLANNED.join(', ')}, index --mailmap, and ask without --retrieve-only. Configuration comes from CHA_* environment
variables (04 section 5.3); GEMINI_API_KEY holds the key for live and record modes.`;

// dist/cli.js sits next to web-tree-sitter.wasm, one folder below grammars/ (04 R9). Tests pass node_modules paths.
const BUNDLE_WASM: WasmPaths = { runtimeWasm: join(__dirname, 'web-tree-sitter.wasm'), grammarDir: join(__dirname, '..', 'grammars') };

// Vendored grammar versions (grammars/README.md, 04 R9). Moves to ingest.ts with indexSnapshot.
const GRAMMAR_VERSIONS = JSON.stringify({ java: '0.23.5', python: '0.25.0' });
const MAX_USER_FILE = 1_000_000; // SEC-06 size limit for user-supplied files (proposed)
const MAX_QUESTION = 2_000; // qa_log.question CHECK (04 section 4.2)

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
type Stage = (ctx: IndexContext) => Promise<void>;

// 04 section 3.4.1 step 4, in order; analysis (M2, CHA-22/23) goes between mining and embedding.
const STAGES: [name: string, run: Stage][] = [
  ['inventory', async (ctx) => { ctx.files = await inventory(ctx); }],
  ['chunk', (ctx) => chunkFiles(ctx, ctx.files, ctx.wasm)],
  ['mine', mine],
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

async function askCommand(args: string[], env: NodeJS.ProcessEnv): Promise<{ snapshot: RepoRow; hits: Fused<StoredChunk>[] }> {
  const { values: v, positionals } = parseArgs({
    args, strict: true, allowPositionals: true,
    options: { db: { type: 'string' }, 'retrieve-only': { type: 'boolean' }, snapshot: { type: 'string' }, json: { type: 'boolean' } },
  });
  if (positionals.length !== 1) throw badArgument('cha ask takes exactly one question, in quotes.');
  const question = positionals[0]!;
  if (question.trim() === '') throw badArgument('The question is empty.');
  if (question.length > MAX_QUESTION) throw new ChaError('invalid', 'question_too_long', `The question is longer than ${MAX_QUESTION} characters.`);
  if (v.snapshot !== undefined && !/^[1-9]\d{0,8}$/.test(v.snapshot)) throw badArgument('--snapshot must be a snapshot ID (a positive integer).');
  const dbFile = dbPath(v.db);
  if (!v['retrieve-only']) {
    throw new ChaError('invalid', 'not_built', 'cha ask without --retrieve-only (answers, validation and refusal) is not built yet (M2).');
  }
  const config = parseConfig(settingsFromEnv(env));
  llmModeFromEnv(env);

  const db = open(dbFile, { create: false });
  try {
    const snapshot = pickSnapshot(db, config, v.snapshot === undefined ? undefined : Number(v.snapshot));
    const policy = policyFor(config, snapshot.visibility);
    gate(policy);
    startModel(config, env);
    return { snapshot, hits: await search(db, snapshot, question, policy) };
  } finally {
    db.close();
  }
}

// C0 and C1 control characters (other than newline) never reach the terminal (04 section 7, LLM05).
const clean = (s: string) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '');

/** FR-18: ranked chunks as `path:start-end`, with both ranks; --json adds the redacted chunk text. */
function printHits({ snapshot, hits }: { snapshot: RepoRow; hits: Fused<StoredChunk>[] }, json: boolean): void {
  if (json) {
    const results = hits.map((h, i) => ({
      rank: i + 1, path: h.path, start_line: h.start_line, end_line: h.end_line, kind: h.kind, symbol: h.symbol,
      score: h.score, fts_rank: h.ftsRank, vector_rank: h.vecRank, text: h.text,
    }));
    process.stdout.write(`${JSON.stringify({ snapshot: { id: snapshot.id, sha: snapshot.sha }, results })}\n`);
    return;
  }
  const lines = hits.map((h, i) => `${i + 1}. ${h.path}:${h.start_line}-${h.end_line}${h.symbol ? ` ${h.symbol}` : ''}`
    + ` (full-text rank ${h.ftsRank ?? '-'}, vector rank ${h.vecRank ?? '-'})`);
  process.stdout.write(clean(`snapshot ${snapshot.id} at ${snapshot.sha}\n${lines.join('\n') || 'no chunks found'}\n`));
}

function printSnapshot(s: RepoRow, json: boolean): void {
  const view = { id: s.id, sha: s.sha, status: s.status, error: s.error, stats: JSON.parse(s.stats) as unknown, warnings: JSON.parse(s.warnings) as unknown };
  process.stdout.write(json ? `${JSON.stringify({ snapshot: view })}\n`
    : `snapshot ${s.id} ${s.status} at ${s.sha}\nstats: ${s.stats}\nwarnings: ${s.warnings}\n`);
}

/** Errors (04 section 5.4): exit 2 for invalid input and policy, 1 otherwise; with --json also a JSON object on stdout. */
function report(e: unknown, json: boolean): number {
  const isParseError = e instanceof TypeError && String((e as { code?: unknown }).code).startsWith('ERR_PARSE_ARGS');
  const err = isParseError ? badArgument(e.message) : e;
  const body = err instanceof ChaError ? { kind: err.kind, code: err.code, message: err.message }
    : { kind: 'internal', code: 'internal_error', message: err instanceof Error ? err.message : String(err) };
  const message = clean(body.message.replace(/\s*\n\s*/g, ' '));
  if (json) process.stdout.write(`${JSON.stringify({ error: { ...body, message } })}\n`);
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
      printHits(await askCommand(rest, env), json);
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
