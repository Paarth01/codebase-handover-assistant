// The Ask view protocol (04 section 5.2 as amended by Week 3 E7): the closed schema of every webview message (SEC-06,
// SEC-15), the AnswerView the webview renders (FR-24, FR-25, FR-41) and the checks between a citation ref and the file it
// opens (FR-42). No vscode import, so Vitest tests it (test/unit/protocol.test.mts); askView.ts imports it lazily (NFR-16).
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { Ajv, type ValidateFunction } from 'ajv';
import type { AskResult } from '../core/answer';
import { safeRelPath } from '../core/config';

/** Webview to extension. `snapshot` answers the extension's `requestSnapshot` and is handed to the test accessor only (W10). */
export type ToExtension =
  | { type: 'ready' }
  | { type: 'ask'; requestId: string; question: string }
  | { type: 'cancel'; requestId: string }
  | { type: 'open'; ref: string }
  | { type: 'snapshot'; text: string; tagCounts: Record<string, number>; tabindexes: number[] };

/** Extension to webview. The extension makes every label; the webview renders each string as text (A11). */
export type ToWebview =
  | { type: 'requestSnapshot' }
  | { type: 'state'; index: string; provider: 'cloud' | 'local'; cloudBlocked: boolean }
  | { type: 'pending'; requestId: string }
  | { type: 'answer'; requestId: string; view: AnswerView }
  | { type: 'error'; requestId: string; message: string };

/** What the Ask view shows of one answer. No `unanswered` field: unanswered aspects are logged, never shown (D15, K1). */
export interface AnswerView {
  qaId: number;
  sha: string;
  refused: boolean;
  notice: string;
  claims: { text: string; citations: { ref: string; label: string; excerpt: string[]; verdict: string }[] }[];
  unsupported: { text: string; reasons: string[] }[];
  refusal?: { message: string; leads: { ref: string; label: string }[] };
}

const id = { type: 'string', pattern: '^[A-Za-z0-9-]{1,64}$' };
const closed = (properties: object, required: string[] = []) =>
  ({ type: 'object', additionalProperties: false, required: ['type', ...required], properties: { type: { type: 'string' }, ...properties } });
// The ref pattern is 04 section 5.2's; whether the ref exists is a lookup (openRef). The question cap is cheap and counts
// code points; checkQuestion decides (as typed, UTF-16 units), as in the CLI (K2).
const SCHEMAS = {
  ready: closed({}),
  ask: closed({ requestId: id, question: { type: 'string', minLength: 1, maxLength: 2000 } }, ['requestId', 'question']),
  cancel: closed({ requestId: id }, ['requestId']),
  open: closed({ ref: { type: 'string', pattern: '^q[0-9]{1,9}(c[0-9]{1,2}k[0-9]|l[0-9])$' } }, ['ref']),
  snapshot: closed({
    text: { type: 'string', maxLength: 200_000 },
    tagCounts: { type: 'object', propertyNames: { type: 'string', pattern: '^[a-z][a-z0-9-]{0,31}$' }, additionalProperties: { type: 'integer', minimum: 0 } },
    tabindexes: { type: 'array', maxItems: 10_000, items: { type: 'integer' } },
  }, ['text', 'tagCounts', 'tabindexes']),
};
const ajv = new Ajv();
const CHECKS: Record<string, ValidateFunction> = Object.fromEntries(Object.entries(SCHEMAS).map(([k, s]) => [k, ajv.compile(s)]));

/**
 * The allow-list (W6): a message whose type is not an own key of the schemas is `unknown_type` and its type is reported as
 * `unknown`, so the log never holds webview-chosen text (W7). Otherwise the first schema error names the reason.
 */
export function validate(m: unknown): { ok: true; msg: ToExtension } | { ok: false; type: string; reason: string } {
  const type = typeof m === 'object' && m !== null && !Array.isArray(m) ? (m as { type?: unknown }).type : undefined;
  if (typeof type !== 'string' || !Object.hasOwn(CHECKS, type)) return { ok: false, type: 'unknown', reason: 'unknown_type' };
  const check = CHECKS[type]!;
  if (check(m)) return { ok: true, msg: m as ToExtension };
  const e = check.errors?.[0];
  const reason = e?.keyword === 'additionalProperties' ? 'extra_field' : e?.keyword === 'required' ? 'missing_field'
    : `bad_${e?.instancePath.split('/')[1] || 'message'}`;
  return { ok: false, type, reason };
}

/** FR-24/FR-25 as the view shows them: zero-based refs (`q<qaId>c<claim>k<citation>`, `q<qaId>l<lead>`) and every label. */
export function toAnswerView(r: AskResult): AnswerView {
  const short = r.snapshot.sha.slice(0, 7);
  return {
    qaId: r.qa_id, sha: r.snapshot.sha, refused: r.refused, notice: r.notice,
    claims: r.claims.map((c, i) => ({
      text: c.text,
      citations: c.citations.map((x, k) => ({
        ref: `q${r.qa_id}c${i}k${k}`, label: `${x.path}:${x.start_line}-${x.end_line}`, excerpt: x.excerpt, verdict: `verified at ${short}`,
      })),
    })),
    unsupported: r.unsupported,
    ...(r.refusal && { refusal: { message: r.refusal.message, leads: r.refusal.leads.map((p, l) => ({ ref: `q${r.qa_id}l${l}`, label: p })) } }),
  };
}

export type Ref = { qaId: number; claim: number; citation: number } | { qaId: number; lead: number };

/** The parts of a ref that passed the schema; undefined for anything else. */
export function parseRef(ref: string): Ref | undefined {
  const m = /^q(\d{1,9})(?:c(\d{1,2})k(\d)|l(\d))$/.exec(ref);
  if (!m) return undefined;
  return m[4] === undefined ? { qaId: Number(m[1]), claim: Number(m[2]), citation: Number(m[3]) } : { qaId: Number(m[1]), lead: Number(m[4]) };
}

/** A citation: its path, lines and the quote verified at the SHA; a lead: its path only. */
export interface Target { path: string; start?: number; end?: number; quoteNorm?: string }

const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const fields = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null ? x as Record<string, unknown> : {});

/**
 * FR-42 (04 section 3.13.4 step 2): what a ref points at in one stored qa_log row, the only source of truth. The path and
 * lines are the shown output's; the quote is the c-th ok validation entry's (answer.ts drops failed claims from the
 * output in order and keeps each claim's deduplicated citations on both sides). Undefined, never a throw, for a ref the
 * row does not hold or a malformed row.
 */
export function citationTarget(output: unknown, validation: unknown, r: Ref): Target | undefined {
  if ('lead' in r) {
    const path = list(fields(fields(output).refusal).leads)[r.lead];
    return typeof path === 'string' ? { path } : undefined;
  }
  const { path, start_line: start, end_line: end } = fields(list(fields(list(fields(output).claims)[r.claim]).citations)[r.citation]);
  if (typeof path !== 'string' || !Number.isInteger(start) || !Number.isInteger(end) || (start as number) < 1 || (end as number) < (start as number)) {
    return undefined;
  }
  const { quoteNorm } = fields(list(fields(list(validation).filter((v) => fields(v).ok === true)[r.claim]).citations)[r.citation]);
  return { path, start: start as number, end: end as number, ...(typeof quoteNorm === 'string' && { quoteNorm }) };
}

/** b is strictly inside a (not a itself). */
function inside(a: string, b: string): boolean {
  const rel = relative(a, b);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * FR-42 O4 plus K9: a repository path made into a working-tree file. Refused if it is not a safe relative path, or if it
 * resolves, through any link, to outside the root (a tracked path replaced by a link is an uncommitted change). A path
 * that does not exist, or is not a regular file, is `missing` (UC-11 4a). Realpath runs on both sides, so 8.3 names,
 * drive-letter case and a root reached through a link compare equal.
 */
export function workingTreePath(root: string, p: string): { abs: string } | { reject: 'unsafe_path' | 'outside_root' } | { missing: true } {
  if (!safeRelPath(p)) return { reject: 'unsafe_path' };
  const abs = resolve(root, p);
  if (!inside(root, abs)) return { reject: 'unsafe_path' };
  let real: string;
  try {
    real = realpathSync.native(abs);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return { missing: true };
    throw e;
  }
  if (!inside(realpathSync.native(root), real)) return { reject: 'outside_root' };
  return statSync(real).isFile() ? { abs } : { missing: true };
}
