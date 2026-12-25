// Extension state that needs no vscode and no core module (core types only), so Vitest tests it (test/unit/extension-state.test.mts)
// and activation stays light (NFR-16): storage keys, the salt, the status bar's text (FR-45, FR-48; E9, E11) and the HEAD hook's
// decisions (FR-47, CHA-88).
import { createHash, randomBytes } from 'node:crypto';
import type { QuestionCounts, QuestionStatus, QuestionView } from '../core/pack';
import type { ClaimFreshness, RecheckResult } from '../core/validator';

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
  | { kind: 'moved'; sha: string; head: string; stale: number } // FR-45: a recheck ran at a HEAD other than the snapshot's commit
  | { kind: 'failed'; error: string | null; reason?: string }; // reason: the database could not be read (no snapshot row)

/**
 * E9: this window's running index wins; otherwise the newest snapshot row (not DD-15's pick, which parseConfig gates). A ready
 * row is `moved` while this window's newest recheck of the database (`rechecked`) ran at another commit (CHA-88).
 */
export function indexState(newest: { status: string; sha: string; error: string | null } | undefined, running?: number,
  rechecked?: { head: string; stale: number }): IndexState {
  if (running !== undefined) return { kind: 'indexing', pct: running };
  if (!newest) return { kind: 'none' };
  if (newest.status === 'ready' && rechecked && rechecked.head !== newest.sha) return { kind: 'moved', sha: newest.sha, head: rechecked.head, stale: rechecked.stale };
  if (newest.status === 'ready') return { kind: 'ready', sha: newest.sha };
  if (newest.status === 'failed') return { kind: 'failed', error: newest.error };
  return { kind: 'indexing' };
}

/**
 * keySet is a boolean, so no key can reach the text or the tooltip (FR-45, SEC-17). provider is the raw cha.provider. anyReady:
 * the file holds a ready snapshot, the newest or an older one (CHA-88: the HEAD hook rechecks those, whatever `index` shows).
 */
export interface Status { index: IndexState; provider: unknown; blocked: boolean; keySet: boolean; anyReady?: boolean }

/** FR-45: `CHA: <index state> · cloud|local[ · cloud blocked]`; `local` from cha.provider, so it shows while SEC-02 is not built. */
export function statusText(s: Status): string {
  const i = s.index;
  const state = i.kind === 'no_repo' ? 'no repository' : i.kind === 'none' ? 'not indexed' : i.kind === 'ready' ? `ready @${i.sha.slice(0, 7)}`
    : i.kind === 'moved' ? `HEAD moved: ${i.stale} stale`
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
    case 'moved':
      return `Indexed at commit ${i.sha}. HEAD is now ${i.head.slice(0, 7)}: ${i.stale} stale ${i.stale === 1 ? 'citation' : 'citations'} in stored `
        + 'answers and packs (CHA: Recheck Citations checks again).';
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

/** FR-45's quick pick, with the command titles, in 04 section 3.13.6's order. */
export const STATUS_MENU = [
  { label: 'Index Repository', command: 'cha.index' },
  { label: 'Recheck Citations', command: 'cha.recheck' },
  { label: 'Switch Provider', command: 'cha.provider.switch' },
  { label: 'Set Gemini API Key', command: 'cha.apiKey.set' },
  { label: 'Clear Gemini API Key', command: 'cha.apiKey.clear' },
] as const;

/** This window's newest recheck of a database (host.ts): the HEAD it ran at, its stale citations and the due count it saw. */
export interface Rechecked { dbFile: string; head: string; stale: number; dues: number }

/**
 * FR-47 (04 section 3.13.8): whether the HEAD hook rechecks `dbFile` at `head`, and why. `start`: no recheck of it in this
 * window yet (activation, after Index or Purge), silent; `head`: HEAD moved since, the only trigger that notifies (H5); `due`:
 * an answer came after HEAD left its snapshot's commit (H6). An unreadable HEAD, or the one whose recheck failed, waits for the
 * next change (UC-07 2a).
 */
export function headTrigger(s: { last?: Rechecked; failedAt?: string; dues: number }, dbFile: string, head: string | undefined)
  : 'start' | 'head' | 'due' | undefined {
  if (!head || head === s.failedAt) return undefined;
  if (s.last?.dbFile !== dbFile) return 'start';
  if (s.last.head !== head) return 'head';
  return s.dues > s.last.dues ? 'due' : undefined;
}

/**
 * H6: whether an answer or pack just stored on a snapshot at `snapshotSha` makes the hook's next tick recheck: HEAD has left
 * that commit, or a recheck runs (`running`), whose rows may have been read before this one existed.
 */
export const answerDue = (last: Rechecked | undefined, running: number, snapshotSha: string): boolean =>
  running > 0 || (last !== undefined && last.head !== snapshotSha);

/** Model or repository text in a quick pick: no C0/C1 controls, no `$(` to render a codicon, at most 200 characters. */
export const pickText = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replaceAll('$(', '$ (').slice(0, 200);

export interface StaleItem { label: string; description: string; detail?: string; qaId?: number }

/**
 * H5 (FR-47): one quick-pick item per stale claim of a recheck, labelled with the reason of its first stale citation. An
 * answer's item holds its place, the claim text (`text`, from the stored output) and its qa_id; one the Ask view cannot show
 * (`shown` false: an evaluation answer) says so and has no qa_id. A pack's names its module and version, with the place as detail.
 */
export function staleItems(r: RecheckResult, text: (qaId: number, claim: number) => string | undefined,
  shown: (qaId: number) => boolean = () => true): StaleItem[] {
  const first = (c: ClaimFreshness) => c.citations.find((x): x is StaleCitation => x.status === 'stale')!;
  const place = (x: StaleCitation) => pickText(`${x.path}:${x.start_line}-${x.end_line}${x.reason === 'file_moved' ? ` → ${x.new_path}` : ''}`);
  return [
    ...r.answers.flatMap((a) => a.claims.flatMap((c, j): StaleItem[] => {
      if (c.status !== 'stale') return [];
      if (!shown(a.qa_id)) return [{ label: `stale: ${first(c).reason}`, description: place(first(c)), detail: 'Evaluation answer: not shown in the Ask view.' }];
      const t = text(a.qa_id, j);
      return [{ label: `stale: ${first(c).reason}`, description: place(first(c)), ...(t !== undefined && { detail: pickText(t) }), qaId: a.qa_id }];
    })),
    ...r.packs.flatMap((p) => p.claims.filter((c) => c.status === 'stale')
      .map((c) => ({ label: `stale: ${first(c).reason}`, description: pickText(`pack ${p.module} v${p.version}`), detail: place(first(c)) }))),
  ];
}
type StaleCitation = Extract<ClaimFreshness['citations'][number], { status: 'stale' }>;

/** FR-44's status groups, in this order under every module (D10: always all four, zeros included). */
export const STATUSES = ['open', 'escalated', 'answered', 'dropped'] as const satisfies readonly QuestionStatus[];
/** A node of the Open Questions tree: plain strings only (T17). `id`, `status` and `path` are a question's. */
export interface QuestionNode {
  kind: 'module' | 'status' | 'question'; label: string; description?: string; tooltip?: string;
  status?: QuestionStatus; id?: number; path?: string; children?: QuestionNode[];
}
const NOTE: Record<QuestionStatus, string> = { open: '', answered: 'Answer', escalated: 'Note', dropped: 'Reason' };

/**
 * FR-44 (CHA-78): modules in core's order (by name, as `cha pack --questions`), the four status groups with core's counts
 * (FR-50: the CLI's numbers, never recounted here), the questions in core's risk order. No completion or sign-off (TC-58).
 */
export function questionTree(questions: QuestionView[], counts: QuestionCounts[]): QuestionNode[] {
  const node = (q: QuestionView): QuestionNode => ({
    kind: 'question', id: q.id, status: q.status, label: q.question, ...(q.files[0] !== undefined && { path: q.files[0] }),
    description: [(q.risk_kind ?? q.source).replaceAll('_', ' '), q.files[0]].filter(Boolean).join(' · '),
    tooltip: [q.question, `Files: ${q.files.join(', ') || 'none'}`, `Status: ${q.status}`, ...(q.status === 'open' || q.answer_text === null ? []
      : [`${NOTE[q.status]}: ${q.answer_text} (${q.answerer_role ?? 'no role'}, ${new Date(q.status_changed_at ?? 0).toISOString().slice(0, 10)})`])].join('\n'),
  });
  return counts.map((c) => ({
    kind: 'module', label: c.module, description: STATUSES.map((s) => `${c[s]} ${s}`).join(' · '),
    children: STATUSES.map((s) => {
      const children = questions.filter((q) => q.module === c.module && q.status === s).map(node);
      return { kind: 'status', label: s, status: s, description: String(c[s]), ...(children.length > 0 && { children }) };
    }),
  }));
}
