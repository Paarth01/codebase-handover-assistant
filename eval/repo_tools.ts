// CHA-34 (05 section 2.2, E14): a throwaway helper for choosing the evaluation module. Mode `select` prints, for candidate
// directories of one clone at a pinned SHA, 05 section 2.2's measurable criteria: counts, shares, dates and directory
// names only, never an author name, a per-author figure, DOA, islands or truck factor (05 section 3.7 rule 3; SEC-12).
// It reuses CHA's inventory path rules and history mining. Not bundled into dist/; run it from a one-off bundle:
//   npx esbuild eval/repo_tools.ts --bundle --platform=node --format=cjs --outfile=<tmp>/repo_tools.js
//   node <tmp>/repo_tools.js select --repo <clone> --sha <full sha> [--dir <path>]...
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { ChaError, exitCode, isFullSha, parseConfig, safeRelPath } from '../src/core/config';
import { commitTimeMs, git, gitStream, lsTree, repoRoot, resolveCommit } from '../src/core/git';
import { mineHistory } from '../src/core/gitmine';
import { languageOf, pathSkip } from '../src/core/ingest';

// ponytail: a copy of gitmine.ts's private LOG and mine()'s mailmap pinning, so the history is mined exactly as cha index
// mines it; export a historyAt(root, sha, ...) from gitmine.ts instead if this helper outlives CHA-34.
const LOG = ['log', '--use-mailmap', '--diff-merges=first-parent', '--find-renames', '--raw', '--no-abbrev', '--numstat', '-z',
  '--reverse', '--date-order', '--root', '--encoding=UTF-8', '--format=%x1e%H%x00%P%x00%at%x00%aN%x00%aE'];
// 05 section 2.2 (all proposed there): 50-300 Java files, >= 200 commits and >= 5 non-bot authors, no imported history
// (one commit starting more than half the files, FR-16), a commit in the 6 months (183 days) before the pinned SHA.
const JAVA = { min: 50, max: 300 };
const MIN_COMMITS = 200;
const MIN_AUTHORS = 5;
const RECENT_MS = 183 * 86_400_000;
const BY_HAND = ['three sub-areas of broadly similar size', 'domain logic mostly Java', 'readable without running'];

export interface Candidate {
  dir: string; java_files: number; kept_files: number; java_share: number; commits: number; last_commit: string | null;
  non_bot_authors: number; largest_birth_share: number; imported: boolean; margin: number; recent: boolean;
  subareas: { dir: string; java_files: number }[]; passes: { bounded: boolean; depth: boolean; native: boolean; recent: boolean };
  check_by_hand: string[];
}

const under = (path: string, dir: string) => path.startsWith(`${dir}/`);
const round3 = (x: number) => Math.round(x * 1000) / 1000;
/** FR-16's imported-history test (analysis.ts confidenceWarnings) on exact counts: one commit started more than half the files. */
export const importedBy = (top: number, files: number) => top * 2 > files;

/**
 * 05 section 2.2 for each `dirs` entry (or, with none, every directory with 50-300 Java files below it), from the tree and
 * history at `sha`: CHA's path rules (content rules such as binary or long lines are not applied, so counts are close, not
 * exact) and its mining (the SHA's .mailmap, default bot patterns, a random salt per run). Sorted: all four criteria met
 * first, then the widest imported-history margin, then the smaller module.
 */
export async function select(repo: string, sha: string, dirs: string[] = []): Promise<Candidate[]> {
  if (!isFullSha(sha)) throw new ChaError('invalid', 'bad_sha', '--sha must be a full lowercase hexadecimal commit SHA.');
  const root = await repoRoot(repo);
  await resolveCommit(root, sha);
  const { botPatterns, vendorPatterns } = parseConfig({ generationModel: 'unused', embeddingModel: 'unused' });
  const kept = (await lsTree(root, sha)).filter((e) => pathSkip(e, vendorPatterns) === null).map((e) => e.path);
  const java = kept.filter((p) => languageOf(p) === 'java');
  for (const d of dirs) {
    if (!safeRelPath(d) || !kept.some((p) => under(p, d))) throw new ChaError('invalid', 'bad_argument', `--dir ${JSON.stringify(d)} is no directory of kept files at ${sha}.`);
  }
  const javaBelow = new Map<string, number>();
  for (const p of java) for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) javaBelow.set(p.slice(0, i), (javaBelow.get(p.slice(0, i)) ?? 0) + 1);
  const chosen = dirs.length > 0 ? dirs : [...javaBelow].filter(([, n]) => n >= JAVA.min && n <= JAVA.max).map(([d]) => d).sort();

  const gitDir = (await git(root, ['rev-parse', '--absolute-git-dir'])).toString('utf8').replace(/\n$/, '');
  const log = gitStream(gitDir, [...LOG, sha, '--'], [`mailmap.blob=${sha}:.mailmap`, 'mailmap.file=']);
  const history = await mineHistory(log, randomBytes(32).toString('hex'), botPatterns);
  const bots = new Set(history.authors.filter((a) => a.is_bot).map((a) => a.email_hash));
  const shaTime = await commitTimeMs(root, sha);

  const out: Candidate[] = [];
  for (const dir of chosen) {
    const files = new Set(kept.filter((p) => under(p, dir)));
    const javaFiles = java.filter((p) => under(p, dir));
    // Commits touching the directory, bot commits included as FR-16 counts them; merges are no one's change.
    const times = (await git(root, ['log', '--no-merges', '--format=%at', sha, '--', dir])).toString('utf8').split('\n').filter(Boolean).map(Number);
    const last = times.length > 0 ? Math.max(...times) * 1000 : null;
    const born = new Map<string, number>();
    for (const p of files) {
      const commit = history.born.get(p);
      if (commit) born.set(commit, (born.get(commit) ?? 0) + 1);
    }
    const top = Math.max(0, ...born.values());
    const share = round3(top / files.size); // reported only: rounding 501/1001 to 0.5 must not decide `imported`
    const imported = importedBy(top, files.size);
    const sub = new Map<string, number>();
    for (const p of javaFiles) {
      const rest = p.slice(dir.length + 1);
      if (rest.includes('/')) sub.set(rest.slice(0, rest.indexOf('/')), (sub.get(rest.slice(0, rest.indexOf('/'))) ?? 0) + 1);
    }
    const authors = new Set(history.rows.filter((r) => files.has(r.path) && !bots.has(r.email_hash)).map((r) => r.email_hash)).size;
    const recent = last !== null && shaTime - last <= RECENT_MS;
    const passes = {
      bounded: javaFiles.length >= JAVA.min && javaFiles.length <= JAVA.max, depth: times.length >= MIN_COMMITS && authors >= MIN_AUTHORS,
      native: !imported, recent,
    };
    out.push({
      dir, java_files: javaFiles.length, kept_files: files.size, java_share: round3(javaFiles.length / files.size), commits: times.length,
      last_commit: last === null ? null : new Date(last).toISOString().slice(0, 10), non_bot_authors: authors, largest_birth_share: share,
      imported, margin: round3(0.5 - share), recent,
      subareas: [...sub].map(([d, n]) => ({ dir: d, java_files: n })).sort((a, b) => b.java_files - a.java_files || (a.dir < b.dir ? -1 : 1)).slice(0, 5),
      passes, check_by_hand: BY_HAND,
    });
  }
  const all = (c: Candidate) => (Object.values(c.passes).every(Boolean) ? 0 : 1);
  return out.sort((a, b) => all(a) - all(b) || b.margin - a.margin || a.java_files - b.java_files);
}

/** `select --repo <clone> --sha <full sha> [--dir <path>]...`: the candidates as JSON on stdout; errors on stderr, exit 2 or 1. */
export async function main(argv: string[]): Promise<number> {
  try {
    const { values: v, positionals } = parseArgs({
      args: argv, strict: true, allowPositionals: true,
      options: { repo: { type: 'string' }, sha: { type: 'string' }, dir: { type: 'string', multiple: true } },
    });
    if (positionals.join(' ') !== 'select' || v.repo === undefined || v.sha === undefined) {
      throw new ChaError('invalid', 'bad_argument', 'usage: repo_tools select --repo <clone> --sha <full sha> [--dir <path>]...');
    }
    process.stdout.write(`${JSON.stringify({ sha: v.sha, candidates: await select(v.repo, v.sha, v.dir) }, null, 2)}\n`);
    return 0;
  } catch (e) {
    process.stderr.write(`repo_tools: ${e instanceof Error ? e.message : String(e)}\n`);
    return e instanceof ChaError ? exitCode(e) : 1;
  }
}

if (require.main === module) {
  void main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
