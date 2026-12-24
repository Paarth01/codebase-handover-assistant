// Extension state that needs no vscode and no core module, so Vitest tests it (test/unit/extension-state.test.mts) and
// activation stays light (NFR-16): storage keys, the salt, and the status bar's text (FR-45, FR-48; E9, E11).
import { createHash, randomBytes } from 'node:crypto';

// SecretStorage keys (04 section 3.13.7; E11). Neither value ever reaches settings, the database or a log.
export const API_KEY = 'cha.geminiApiKey';
export const SALT_KEY = 'cha.authorSalt';

/**
 * 04 section 3.13.1: the database file name of a repository. `root` is repoRoot()'s result, the exact string repos.repo_root
 * stores (not the folder's fsPath, whose drive letter VS Code lower-cases), so upsertSnapshot's repo_mismatch check holds.
 */
export const repoKey = (root: string): string => createHash('sha256').update(root).digest('hex').slice(0, 16);

/**
 * SEC-13: the per-installation author-hash salt, 32 random bytes as hex, created on first use (the first index) and then kept,
 * also by Clear Key and Purge. The extension never reads CHA_SALT.
 * ponytail: two windows indexing for the first time at once may each store a salt and the last wins; each snapshot stays
 * self-consistent, only author identity across snapshots differs. A lock is the upgrade path.
 */
export async function getOrCreateSalt(secrets: {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
}): Promise<string> {
  const old = await secrets.get(SALT_KEY);
  if (old) return old;
  const salt = randomBytes(32).toString('hex');
  await secrets.store(SALT_KEY, salt);
  return salt;
}

/**
 * SEC-15: notification text is rendered with `[label](command:…)` links that run on a click (the workbench's linked-text
 * parser), so repository paths and error messages go through this first: no `](` is left to form one.
 */
export const plain = (s: string): string => s.replaceAll('](', '] (');

/** FR-48: the key as entered, trimmed; empty input stores nothing. */
export const keyFromInput = (v: string | undefined): string | undefined => v?.trim() || undefined;

/** What the status bar and the Ask view show of the index (FR-45; E9). */
export type IndexState =
  | { kind: 'no_repo'; reason: string }
  | { kind: 'none' }
  | { kind: 'indexing'; pct?: number } // pct: this window's run; none: a row left indexing (interrupted, or another window)
  | { kind: 'ready'; sha: string }
  | { kind: 'failed'; error: string | null; reason?: string }; // reason: the database could not be read (no snapshot row)

/** E9: this window's running index wins; otherwise the newest snapshot row (not DD-15's pick, which parseConfig gates). */
export function indexState(newest: { status: string; sha: string; error: string | null } | undefined, running?: number): IndexState {
  if (running !== undefined) return { kind: 'indexing', pct: running };
  if (!newest) return { kind: 'none' };
  if (newest.status === 'ready') return { kind: 'ready', sha: newest.sha };
  if (newest.status === 'failed') return { kind: 'failed', error: newest.error };
  return { kind: 'indexing' };
}

/** keySet is a boolean, so no key can reach the text or the tooltip (FR-45, SEC-17). provider is the raw cha.provider. */
export interface Status { index: IndexState; provider: unknown; blocked: boolean; keySet: boolean }

/** FR-45: `CHA: <index state> · cloud|local[ · cloud blocked]`; `local` from cha.provider, so it shows while SEC-02 is not built. */
export function statusText(s: Status): string {
  const i = s.index;
  const state = i.kind === 'no_repo' ? 'no repository' : i.kind === 'none' ? 'not indexed' : i.kind === 'ready' ? `ready @${i.sha.slice(0, 7)}`
    : i.kind === 'failed' ? 'failed' : i.pct === undefined ? 'indexing' : `indexing ${Math.floor(i.pct)}%`;
  return `CHA: ${state} · ${s.provider === 'ollama' ? 'local' : 'cloud'}${s.blocked ? ' · cloud blocked' : ''}`;
}

/** The index state as one sentence: the tooltip's first line and the Ask view's state line. */
export function indexSentence(i: IndexState): string {
  switch (i.kind) {
    case 'no_repo':
      return i.reason;
    case 'none':
      return 'Not indexed: run CHA: Index Repository.';
    case 'indexing':
      return i.pct === undefined ? 'Indexing incomplete: interrupted, or running in another window. Run CHA: Index Repository to resume.'
        : `Indexing: ${Math.floor(i.pct)}%.`;
    case 'ready':
      return `Indexed at commit ${i.sha}.`;
    case 'failed': // a re-index cannot help a database CHA cannot read (another schema, a foreign or broken file)
      return i.reason !== undefined ? `The index database could not be read (${i.error}): ${i.reason}`
        : `Indexing failed (${i.error ?? 'no reason recorded'}). Run CHA: Index Repository to resume; details are in the CHA output channel.`;
  }
}

/** UC-01 step 8: the progress notification's stage names (core's STAGES, ingest.ts, in order). */
export const STAGE_LABELS: Record<string, string> = {
  inventory: 'Listing files', chunk: 'Chunking', mine: 'Mining git history', analysis: 'Analysing authorship', embed: 'Embedding chunks',
};
/** UC-01 step 8 / NFR-17: stage and percentage, e.g. "Embedding chunks (93%)". */
export const progressMessage = (stage: string, pct: number): string => `${STAGE_LABELS[stage] ?? stage} (${pct}%)`;

/** FR-45: says whether a key is set, never the key. */
export function statusTooltip(s: Status): string {
  return [
    indexSentence(s.index),
    s.provider === 'ollama' ? 'Provider: Ollama (local; not built in this version).' : 'Provider: Gemini (cloud).',
    `Cloud providers: ${s.blocked ? 'blocked for this workspace' : 'allowed'}.`,
    `Gemini API key: ${s.keySet ? 'set' : 'not set'}.`,
    'Click for CHA actions.',
  ].join('\n');
}

/** FR-45's quick pick, with the command titles. Recheck joins with FR-31 (CHA-41, M4). */
export const STATUS_MENU = [
  { label: 'Index Repository', command: 'cha.index' },
  { label: 'Switch Provider', command: 'cha.provider.switch' },
  { label: 'Set Gemini API Key', command: 'cha.apiKey.set' },
  { label: 'Clear Gemini API Key', command: 'cha.apiKey.clear' },
] as const;
