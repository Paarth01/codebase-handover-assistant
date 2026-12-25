// Gate, secret redaction and untrusted-content wrapping (04 section 3.9; SEC-01, SEC-03, SEC-04, SEC-16).
// Every text bound for a model passes outbound() first: it is the single choke point.
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { ChaError, type Config } from './config';

export interface SecretHit {
  ruleId: string;
  range: readonly [number, number];
}

/**
 * Runs secretlint's recommended preset over one text (04 section 3.9.2). The engine loads lazily on first
 * use (NFR-16). Callers must never log the matched text, only rule IDs and counts; `maskSecrets` keeps
 * secretlint's own messages free of it as well.
 * Since secretlint 14 the preset is built into @secretlint/core (W0 spike 3 finding), so no preset package.
 * The preset's filter-comments rule is disabled: with it, a `secretlint-disable` comment written by a
 * repository author would switch redaction off for that text (W1 local check).
 */
export async function scanSecrets(content: string, filePath: string): Promise<SecretHit[]> {
  const [{ lintSource }, { presetRecommend }] = await Promise.all([
    import('@secretlint/core'),
    import('@secretlint/core/builtin'),
  ]);
  const result = await lintSource({
    // secretlint does not derive `ext` from filePath, and some rules key on it (GCP key files need '.json').
    source: { content, filePath, ext: extname(filePath), contentType: 'text' },
    options: {
      maskSecrets: true,
      config: {
        rules: [{
          id: '@secretlint/secretlint-rule-preset-recommend',
          rule: presetRecommend,
          rules: [{ id: '@secretlint/secretlint-rule-filter-comments', disabled: true }],
        }],
      },
    },
  });
  return result.messages.map((m) => ({ ruleId: m.ruleId, range: m.range }));
}

// 03 SEC-03's e-mail pattern, `[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`, anchored at the '@' with the
// local part read by a lookbehind. Written plainly it restarts at every character of a long run without an
// '@' and is quadratic (local check: 42 s on a 200,000-character line); this form is linear and finds the
// same addresses, sometimes with a wider range that the merge below absorbs.
const EMAIL = /(?=@)(?<=([A-Za-z0-9._%+-]+))@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/*
 * SEC-03 option (a) (Week 2 D4): two identifiers the preset keeps, matched on every path. An AWS access key ID is
 * AKIA (access key) or ASIA (temporary STS key) and 16 more upper-case letters or digits, 20 characters in all
 * (AWS IAM User Guide: "Understanding unique ID prefixes"; "Manage access keys", example AKIAIOSFODNN7EXAMPLE).
 * A GCP service-account `private_key_id` is redacted only as the value of that JSON key, so commit SHAs and other
 * hex runs stay. In a .json file the preset's GCP rule already covers the whole key file; this catches the same JSON
 * pasted into any other file or prompt.
 * ponytail: the IAM API allows key IDs of 16-128 word characters; only the documented 20-character form is matched.
 * ponytail: only the JSON spelling `"private_key_id": "..."`; add YAML, Python or escaped forms if a repository needs them.
 */
const RULES: [ruleId: string, pattern: RegExp][] = [
  ['aws-access-key-id', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['gcp-private-key-id', /(?<="private_key_id"\s*:\s*")(?!\[REDACTED:)[^"\\\r\n]+(?=")/g], // not its own placeholder: idempotent
];

/** 04 section 3.10.7 (SEC-05, D3): backslash-escapes \ ` * _ [ ] ( ) ! # | < > so links, images and HTML stay literal text. */
export function escapeMd(s: string): string {
  return s.replace(/[\\`*_[\]()!#|<>]/g, '\\$&');
}

/**
 * 04 section 3.9.2. Replaces every secretlint finding, e-mail address and CHA rule match with `[REDACTED:<ruleId>]`
 * plus the newlines the range held, so line numbers never shift. Overlapping ranges merge into one placeholder named
 * after the range that starts first. `path` is the repository path (it selects path-specific rules) or null
 * for prompts. Counts are per placeholder and rule; the matched text is never returned or logged.
 */
export async function redact(text: string, path: string | null): Promise<{ text: string; counts: Record<string, number> }> {
  const own: SecretHit[] = [
    ...[...text.matchAll(EMAIL)].map((m) => ({ ruleId: 'email', range: [m.index - m[1]!.length, m.index + m[0].length] as const })),
    ...RULES.flatMap(([ruleId, re]) => [...text.matchAll(re)].map((m) => ({ ruleId, range: [m.index, m.index + m[0].length] as const }))),
  ];
  const hits = [...await scanSecrets(text, path ?? 'prompt.txt'), ...own]
    .filter((h) => h.range[1] > h.range[0])
    .sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1]);
  const counts: Record<string, number> = {};
  let out = '';
  let pos = 0;
  for (let i = 0; i < hits.length;) {
    const { ruleId, range: [start] } = hits[i]!;
    let end = hits[i]!.range[1];
    while (++i < hits.length && hits[i]!.range[0] < end) end = Math.max(end, hits[i]!.range[1]);
    out += `${text.slice(pos, start)}[REDACTED:${ruleId}]${'\n'.repeat(text.slice(start, end).split('\n').length - 1)}`;
    pos = end;
    counts[ruleId] = (counts[ruleId] ?? 0) + 1;
  }
  return { text: out + text.slice(pos), counts };
}

export interface Policy {
  provider: 'gemini' | 'ollama';
  tier: 'unpaid' | 'paid';
  visibility: 'public' | 'private';
  cloudBlocked: boolean;
  noticeAccepted: boolean;
}

/** The gate's inputs for one command. The CLI passes noticeAccepted true: it prints the egress notice instead (SEC-16c). */
export const policyFor = (c: Pick<Config, 'provider' | 'geminiTier' | 'blockCloud'>, visibility: Policy['visibility'], noticeAccepted = true): Policy =>
  ({ provider: c.provider, tier: c.geminiTier, visibility, cloudBlocked: c.blockCloud, noticeAccepted });

/** SEC-16c: the data terms the egress notice links (06 section 8.2 step 4 checks the page by hand). */
export const GEMINI_TERMS = 'https://aistudio.google.com/docs/terms';
/**
 * SEC-16c (03 SEC-16): the one egress notice, the extension's modal and the CLI's standard error (the same words). The tier
 * sentences restate 04 section 3.9.1 and 07 R-12; the student re-checks them against the live Gemini pages before M3.
 */
export const egressNotice = (tier: Config['geminiTier']): string =>
  `Redacted chunk text and questions are sent to the Gemini API (declared tier ${tier}). ${tier === 'paid'
    ? 'The paid tier keeps prompts for 55 days for abuse monitoring.'
    : 'The unpaid tier may use inputs to improve Google products, and people may review them.'}`;

/** 04 section 3.9.1: runs before any snapshot row exists and again before every model call. */
export function gate(p: Policy): void {
  if (p.provider !== 'gemini') return; // Ollama: loopback enforced in config.ts
  // Ends "Use Ollama." instead only once CHA-55 is built.
  if (p.cloudBlocked) throw new ChaError('policy', 'cloud_blocked', 'Cloud providers are blocked for this workspace. No local provider is available in this build (SEC-02 not built).');
  if (!p.noticeAccepted) throw new ChaError('policy', 'notice_not_accepted', 'Data-egress notice not accepted.');
  if (p.visibility === 'private' && p.tier === 'unpaid') {
    throw new ChaError('policy', 'private_unpaid', 'Private repository: the unpaid Gemini tier is not allowed (SEC-01).');
  }
}

/** The choke point (04 section 3.9.1): the gate, then a second redaction pass with no path over each text. */
export async function outbound(texts: string[], p: Policy): Promise<{ texts: string[]; counts: Record<string, number> }> {
  gate(p);
  const counts: Record<string, number> = {};
  const out: string[] = [];
  for (const t of texts) {
    const r = await redact(t, null);
    out.push(r.text);
    for (const [rule, n] of Object.entries(r.counts)) counts[rule] = (counts[rule] ?? 0) + n;
  }
  return { texts: out, counts };
}

/** One retrieved excerpt: the chunk's path, 1-based inclusive lines and redacted text. No database ID (SEC-04). */
export interface Excerpt {
  path: string;
  start_line: number;
  end_line: number;
  text: string;
}

/** DD-14: the first 16 hex digits of SHA-256 over the SHA, the question and the sorted `path:start-end` list. */
export function promptNonce(sha: string, question: string, excerpts: Excerpt[]): string {
  const ranges = excerpts.map((e) => `${e.path}:${e.start_line}-${e.end_line}`).sort();
  return createHash('sha256').update(`${sha}\n${question}\n${ranges.join(',')}`).digest('hex').slice(0, 16);
}

// 04 section 3.9.3 scrub. Every delimiter contains the nonce, so removing the nonce itself neutralises any
// forged delimiter; general characters such as Java's `>>>` stay intact, so verbatim quotes still match.
export const scrub = (s: string, nonce: string) => s.replaceAll(nonce, '[nonce removed]');

/** 04 sections 3.9.3 and 3.10.3: each excerpt between nonce-bearing delimiters, every line prefixed `n| `. */
export function wrap(excerpts: Excerpt[], nonce: string): string {
  return excerpts.map((e) => {
    const lines = scrub(e.text, nonce).split('\n').map((line, i) => `${e.start_line + i}| ${line}`);
    return `<<<CHA-${nonce} path="${scrub(e.path, nonce)}" lines=${e.start_line}-${e.end_line}>>>\n${lines.join('\n')}\n<<<END CHA-${nonce}>>>`;
  }).join('\n\n');
}

/** The question gets its own delimiters (04 section 3.9.3). */
export function wrapQuestion(question: string, nonce: string): string {
  return `<<<QUESTION-${nonce}>>>\n${scrub(question, nonce)}\n<<<END QUESTION-${nonce}>>>`;
}
