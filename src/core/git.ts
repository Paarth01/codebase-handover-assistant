// The only process spawner (04 section 3.3, SEC-07): git by absolute path, argument arrays, never a shell.
import { execFile, spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join, relative, resolve } from 'node:path';
import { ChaError, isFullSha, safeRelPath } from './config';

export class GitError extends Error {
  constructor(message: string, readonly exitCode: number | null) {
    super(message);
    this.name = 'GitError';
  }
}

/*
 * Hardening against repository-local configuration (TQ-14, CHA-73). Found with the repo-config fixture
 * (test/unit/git.test.mts), where plain git ran a repository-named program for these CHA commands:
 *   log.showSignature=true runs gpg.program on a signed commit for `show` and `log`  -> -c log.showSignature=false
 *   diff.<driver>.textconv / .command, diff.external, and the filter they trigger,
 *     for patch output of `log`, `show` and `diff`                                  -> --no-textconv --no-ext-diff
 *   a promisor remote (partial clone) makes `cat-file -e` / `rev-parse --verify` of a missing object run a
 *     lazy fetch, which runs remote.<name>.uploadpack (or ssh, or ext::)            -> GIT_ALLOW_PROTOCOL='' blocks
 *     every transport over any protocol.*.allow config; GIT_NO_LAZY_FETCH=1 stops the fetch itself (git 2.44+)
 *   core.fsmonitor runs a hook for commands that refresh the index; none of CHA's do, kept as a guard
 *                                                                                    -> -c core.fsmonitor=false
 * Not reachable from these read-only commands (the fixture sets them and the test shows they never run):
 * hooks (core.hooksPath), core.pager (stdout is a pipe), clean/smudge filters on blob reads, core.sshCommand,
 * core.askPass, credential.helper, core.editor. GIT_NO_REPLACE_OBJECTS=1 makes refs/replace/* unable to swap
 * the content read at the pinned SHA (FR-01). Inherited GIT_* variables (GIT_DIR, GIT_EXTERNAL_DIFF,
 * GIT_CONFIG_PARAMETERS, ...) are dropped so every call sees only this repository and these settings. CHA's own
 * secrets (CHA_SALT, GEMINI_API_KEY, GOOGLE_*) are dropped too: git and anything it starts never see them (SEC-13, SEC-17).
 * Never compare with the working tree (ADR-009): a worktree diff runs clean filters, which no option disables.
 * The only per-call `-c` keys a caller may add are mailmap.blob and mailmap.file (mining pins the .mailmap, 04 section 3.5);
 * such a call also gets --work-tree=. (the folder it runs in: mining's git directory), so core.worktree cannot add the work tree's .mailmap.
 */
const NO_DIFF_PROGRAMS = ['--no-ext-diff', '--no-textconv'];
const READ_ONLY = new Map<string, string[]>([
  ['rev-parse', []], ['ls-tree', []], ['cat-file', []],
  ['show', NO_DIFF_PROGRAMS], ['log', NO_DIFF_PROGRAMS], ['diff', NO_DIFF_PROGRAMS],
]);
const GLOBAL_OPTIONS = ['-c', 'core.fsmonitor=false', '-c', 'log.showSignature=false'];
const HARDENED_ENV = { GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
// ponytail: a deny-list of git's and CHA's own variables; switch to an allow-list if other secrets reach the environment.
const DROPPED_ENV = /^(GIT_|CHA_|GEMINI_|GOOGLE_)/i;
const CALLER_CONFIG = /^mailmap\.(blob|file)=/;
// ponytail: whole outputs held in memory up to 64 MiB (ls-tree of about 500,000 files); stream if that is hit.
const MAX_BUFFER = 64 * 1024 * 1024;

/**
 * The git binary: the first absolute PATH entry holding git (git.exe on Windows). Relative and empty entries
 * are skipped, so a git program inside a repository is never picked up through PATH (04 section 3.3).
 */
export function findGit(pathEnv = process.env.PATH ?? ''): string {
  const name = process.platform === 'win32' ? 'git.exe' : 'git';
  for (const dir of pathEnv.split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const file = join(dir, name);
    try {
      if (statSync(file).isFile()) {
        accessSync(file, constants.X_OK);
        return file;
      }
    } catch {
      // not here; try the next entry
    }
  }
  throw new Error('git was not found on PATH. Install git and try again.');
}

let gitPath: string | undefined;

function command(cwd: string, args: string[], config: string[] = []): { file: string; argv: string[]; env: NodeJS.ProcessEnv } {
  const [sub, ...rest] = args;
  const flags = sub === undefined ? undefined : READ_ONLY.get(sub);
  if (!flags) throw new Error(`git ${sub ?? ''} is not one of CHA's read-only git commands`);
  if (!config.every((c) => CALLER_CONFIG.test(c))) throw new Error('Only mailmap.blob and mailmap.file may be set per call');
  gitPath ??= findGit();
  const rel = relative(resolve(cwd), gitPath);
  if (!isAbsolute(rel) && rel.split(/[\\/]/)[0] !== '..') {
    throw new Error(`Refusing to run ${gitPath}: it lies inside the repository folder ${cwd}`);
  }
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!DROPPED_ENV.test(k)) env[k] = v;
  // git reads `<work tree>/.mailmap` before mailmap.blob, and core.worktree brings a work tree back even inside the
  // git directory, so a call that pins the mailmap makes its own folder the work tree.
  const pin = config.length > 0 ? ['--work-tree=.'] : [];
  const argv = [...GLOBAL_OPTIONS, ...pin, ...config.flatMap((c) => ['-c', c]), sub!, ...flags, ...rest];
  return { file: gitPath, argv, env: { ...env, ...HARDENED_ENV } };
}

const firstLine = (s: string) => s.trim().split('\n')[0]?.slice(0, 300) ?? '';

/** Buffered call for small outputs: rev-parse, ls-tree, show, diff. */
export function git(cwd: string, args: string[], timeoutMs = 120_000): Promise<Buffer> {
  return new Promise((resolvePromise, reject) => {
    const { file, argv, env } = command(cwd, args);
    execFile(file, argv, { cwd, env, encoding: 'buffer', maxBuffer: MAX_BUFFER, timeout: timeoutMs, windowsHide: true },
      (error, stdout, stderr) => {
        if (!error) return resolvePromise(stdout);
        const code = typeof error.code === 'number' ? error.code : null;
        const why = error.killed ? `timed out after ${timeoutMs} ms` : code === null ? String(error.code ?? error.message) : `exit ${code}`;
        reject(new GitError(`git ${args[0]} failed (${why}): ${firstLine(stderr.toString('utf8'))}`, code));
      });
  });
}

/** Streamed call for large outputs (log), with optional mailmap `-c` settings. Stopping the iteration early kills the process. */
export async function* gitStream(cwd: string, args: string[], config: string[] = []): AsyncGenerator<Buffer> {
  const { file, argv, env } = command(cwd, args, config);
  const child = spawn(file, argv, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (s: string) => { if (stderr.length < 4_096) stderr += s; });
  const exit = new Promise<number | null>((done, fail) => { child.once('error', fail); child.once('close', done); });
  void exit.catch(() => undefined); // awaited below; this only stops an unhandled rejection when the caller stops early
  try {
    for await (const chunk of child.stdout) yield chunk as Buffer;
    const code = await exit;
    if (code !== 0) throw new GitError(`git ${args[0]} failed (exit ${code}): ${firstLine(stderr)}`, code);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

/**
 * One long-running `git cat-file --batch` for indexing (ADR-009). Requests are answered in order; each reply
 * is `<oid> <type> <size>\n<size bytes>\n`, or `<name> missing\n` (format checked on the fixture in W1).
 */
export function blobReader(cwd: string): { read(sha: string, path: string): Promise<Buffer>; close(): void } {
  const { file, argv, env } = command(cwd, ['cat-file', '--batch']);
  const child = spawn(file, argv, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const waiting: { name: string; resolve: (b: Buffer) => void; reject: (e: Error) => void }[] = [];
  let pending = Buffer.alloc(0);
  let failure: Error | undefined; // once git has failed or stopped, every later read rejects with the first cause
  const failAll = (e: Error) => {
    failure ??= e;
    for (const w of waiting.splice(0)) w.reject(failure);
  };
  child.on('error', failAll);
  child.stdin.on('error', failAll);
  child.on('close', (code) => failAll(new GitError('git cat-file --batch stopped', code)));
  child.stdout.on('data', (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    for (let w = waiting[0]; w; w = waiting[0]) {
      const nl = pending.indexOf(10);
      if (nl < 0) return;
      const header = /^[0-9a-f]+ (\S+) (\d+)$/.exec(pending.subarray(0, nl).toString('utf8'));
      if (!header) { // "<name> missing" or "<name> ambiguous": one line, no body
        pending = pending.subarray(nl + 1);
        waiting.shift();
        w.reject(new GitError(`${w.name} is not readable at this commit`, null));
        continue;
      }
      const size = Number(header[2]);
      if (pending.length < nl + 1 + size + 1) return;
      const body = Buffer.from(pending.subarray(nl + 1, nl + 1 + size)); // copy, so the batch buffer can be freed
      pending = pending.subarray(nl + 2 + size);
      waiting.shift();
      if (header[1] === 'blob') w.resolve(body);
      else w.reject(new GitError(`${w.name} is a ${header[1]}, not a file`, null));
    }
  });
  return {
    read(sha, path) {
      // The request line is "<sha>:<path>\n": a newline or NUL in the path would split or end it.
      if (!isFullSha(sha) || path === '' || /[\n\r\0]/.test(path)) return Promise.reject(new Error(`Unreadable object name for ${JSON.stringify(path)}`));
      if (failure) return Promise.reject(failure); // a write to the closed pipe would never be answered
      const name = `${sha}:${path}`;
      return new Promise((res, rej) => {
        waiting.push({ name, resolve: res, reject: rej });
        child.stdin.write(`${name}\n`);
      });
    },
    close() { child.stdin.end(); },
  };
}

/** The work tree's top folder for a directory inside it (SEC-06: an existing directory inside a git work tree). */
export async function repoRoot(dir: string): Promise<string> {
  try {
    // Only git's newline goes: a folder name may end in whitespace.
    return resolve((await git(dir, ['rev-parse', '--show-toplevel'])).toString('utf8').replace(/\n$/, ''));
  } catch (e) {
    if (e instanceof GitError) throw new ChaError('invalid', 'bad_repo', `${dir} is not inside a git work tree (${e.message}).`);
    throw e;
  }
}

/** Full SHA of the commit `rev` names (HEAD, or a full SHA to verify). Never fetches: an unknown commit is sha_not_found. */
export async function resolveCommit(root: string, rev: string): Promise<string> {
  try {
    return (await git(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${rev}^{commit}`])).toString('utf8').trim();
  } catch (e) {
    if (e instanceof GitError) throw new ChaError('invalid', 'sha_not_found', `No commit ${rev} in this repository.`);
    throw e;
  }
}

function requireSha(sha: string): void {
  if (!isFullSha(sha)) throw new ChaError('invalid', 'bad_sha', 'Expected a full hexadecimal commit SHA.');
}

/**
 * One file's bytes at a commit, `git show <sha>:<path> --` (ADR-009): the validator's re-read (FR-22), later the
 * open-citation check (FR-42) and recheck (FR-31). The object name starts with the validated hex SHA, so it is never an
 * option; the trailing `--` stops git's ambiguity check from stat-ing it as a file, which dies past Windows MAX_PATH.
 * The path must be a safe relative repository path (callers check it first; this guard keeps `../` and `:./` forms out).
 */
export async function showBlob(root: string, sha: string, path: string): Promise<Buffer> {
  requireSha(sha);
  if (!safeRelPath(path)) throw new Error(`Unreadable object name for ${JSON.stringify(path)}`);
  return await git(root, ['show', `${sha}:${path}`, '--']);
}

/** Committer time of the commit, in milliseconds (repos.commit_time_ms). */
export async function commitTimeMs(root: string, sha: string): Promise<number> {
  requireSha(sha);
  return 1000 * Number((await git(root, ['show', '-s', '--format=%ct', sha])).toString('utf8').trim());
}

export interface TreeEntry { mode: string; type: string; oid: string; size: number | null; path: string }

/**
 * Every entry tracked at the SHA, in git's order: `ls-tree -r -l -z --full-tree`. Records are
 * "<mode> <type> <oid> <padded size>\t<path>\0"; size is null for a submodule (commit) entry.
 * ponytail: paths are decoded as UTF-8, so a non-UTF-8 file name becomes U+FFFD and cannot be read back;
 * carry raw bytes if such repositories matter.
 */
export async function lsTree(root: string, sha: string): Promise<TreeEntry[]> {
  requireSha(sha);
  const out = (await git(root, ['ls-tree', '-r', '-l', '-z', '--full-tree', sha])).toString('utf8');
  return out.split('\0').filter((r) => r !== '').map((rec) => {
    const tab = rec.indexOf('\t');
    const [mode, type, oid, size] = rec.slice(0, tab).split(/ +/);
    if (tab < 0 || !mode || !type || !oid || !size) throw new Error(`Unexpected ls-tree record: ${JSON.stringify(rec.slice(0, 200))}`);
    return { mode, type, oid, size: size === '-' ? null : Number(size), path: rec.slice(tab + 1) };
  });
}

/** How a path changed between two commits (FR-31). `type`: git's T, a file that became a symlink or a submodule. */
export type Change = { kind: 'modified' } | { kind: 'type' } | { kind: 'deleted' } | { kind: 'renamed'; newPath: string };

/**
 * ADR-010 (04 section 3.11.4 step 2): each path that differs between two commits, keyed by its path at `from`:
 * `git diff -z --name-status -M <from> <to> --`. Records are "<status>\0<path>\0", and for R<score> "<old>\0<new>\0"
 * (checked on the content fixture, Week 5). Added paths are skipped: nothing at `from` cited them. A tree diff between
 * commits never touches the work tree (ADR-009). Paths are decoded as UTF-8 (lsTree's ceiling).
 * ponytail: git's rename limit (diff.renameLimit) can report a large rename as D + A, giving file_deleted instead of
 * file_moved (still stale); raise the limit with a per-call -c if that shows up.
 */
export async function changedFiles(root: string, from: string, to: string): Promise<Map<string, Change>> {
  requireSha(from);
  requireSha(to);
  let out: string;
  try {
    out = (await git(root, ['diff', '-z', '--name-status', '-M', from, to, '--'])).toString('utf8');
  } catch (e) {
    // git exits 128 for an object it cannot find: the clone lacks one of the commits (04 section 5.4).
    if (e instanceof GitError && e.exitCode === 128) {
      throw new ChaError('invalid', 'sha_not_found', `Commit ${from} or ${to} is not readable in ${root}: pass --repo with a clone that has both.`);
    }
    throw e;
  }
  const changes = new Map<string, Change>();
  const fields = out.split('\0');
  for (let i = 0; i + 1 < fields.length;) {
    const status = fields[i++]!;
    const path = fields[i++]!;
    if (status === 'M') changes.set(path, { kind: 'modified' });
    else if (status === 'T') changes.set(path, { kind: 'type' });
    else if (status === 'D') changes.set(path, { kind: 'deleted' });
    else if (/^R\d*$/.test(status)) changes.set(path, { kind: 'renamed', newPath: fields[i++]! });
    else if (status !== 'A') throw new Error(`Unexpected git diff record: ${JSON.stringify(status.slice(0, 20))}`);
  }
  return changes;
}
