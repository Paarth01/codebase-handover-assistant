// Shared helpers of the in-process CLI tests (spec-security 4.2): the 06 section 3.5 fetch stub for both Gemini endpoints
// with SYNTHETIC vectors and SCRIPTED generations (never real Gemini output), the CLI runner, a read-only query and the
// leak-search helpers. Not a test file (the Vitest include is *.test.mts); vi.mock calls stay in the test files, where
// they are hoisted.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { splitIdentifiers } from '../../src/core/ingest.js';
import { spikeSecretSamples } from '../../src/core/spikes.js';
import { Db } from '../../src/core/store.js';

export const CONTENT = resolve('.fixtures/content');
export const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
/** A fake key with a random suffix, so leak searches cannot match anything else (06 section 3.4). */
export const fakeKey = () => `cha-test-key-${randomUUID()}`;

/** SYNTHETIC vectors: words and identifier parts hashed into `dim` buckets, unnormalised, never zero. */
export function syntheticVector(text: string, dim: number): number[] {
  const v: number[] = Array.from({ length: dim }, (_, i) => (i === 0 ? 0.01 : 0));
  for (const w of `${splitIdentifiers(text)} ${text.toLowerCase()}`.split(/[^a-z0-9]+/).filter(Boolean)) {
    const i = createHash('sha256').update(w).digest().readUInt32BE(0) % dim;
    v[i] = v[i]! + 1;
  }
  return v;
}

export interface GeminiCall { url: string; key: string | null; body: string; op: 'embed' | 'generate'; texts: string[]; dims: number[] }
interface GeminiBody {
  contents?: { parts: { text: string }[] }[];
  requests?: { content: { parts: { text: string }[] }; outputDimensionality: number }[];
}

/**
 * The fetch stub of 06 section 3.5 for both Gemini endpoints. Every request goes to `onCall` first (tests keep their own
 * call lists, which they reset between steps); then `fail(call)` may return a Response to send instead (an HTTP error).
 * Embeddings get synthetic vectors; a generation gets `generate(prompt)` as the model text, or the Response it returns.
 */
export function stubGemini(opts: {
  onCall?: (call: GeminiCall) => void;
  generate?: (prompt: string) => string | Response;
  fail?: (call: GeminiCall) => Response | undefined;
} = {}): void {
  const { onCall = () => undefined, fail = () => undefined } = opts;
  const generate = opts.generate ?? (() => { throw new Error('unscripted generation request'); });
  vi.stubGlobal('fetch', (url: string | URL, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? init.body : '';
    const key = new Headers(init.headers).get('x-goog-api-key');
    const parsed = JSON.parse(body) as GeminiBody;
    if (String(url).includes(':generateContent')) {
      const prompt = parsed.contents![0]!.parts.map((p) => p.text).join('');
      const call: GeminiCall = { url: String(url), key, body, op: 'generate', texts: [prompt], dims: [] };
      onCall(call);
      const failed = fail(call);
      if (failed) return Promise.resolve(failed);
      const out = generate(prompt);
      return Promise.resolve(out instanceof Response ? out : Response.json({
        candidates: [{ content: { role: 'model', parts: [{ text: out }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 5, totalTokenCount: 16 },
      }));
    }
    const requests = parsed.requests!;
    const call: GeminiCall = {
      url: String(url), key, body, op: 'embed',
      texts: requests.map((r) => r.content.parts.map((p) => p.text).join('')), dims: requests.map((r) => r.outputDimensionality),
    };
    onCall(call);
    return Promise.resolve(fail(call)
      ?? Response.json({ embeddings: requests.map((r) => ({ values: syntheticVector(r.content.parts[0]!.text, r.outputDimensionality) })) }));
  });
}

/** No network: every fetch is counted, then fails. */
export const noNetwork = (count: () => void) => vi.stubGlobal('fetch', () => { count(); return Promise.reject(new Error('network')); });

export interface Run { code: number; out: string; err: string }
/** Runs the CLI in-process with stdout and stderr captured. */
export async function cha(argv: string[], env: Record<string, string>): Promise<Run> {
  let out = '';
  let err = '';
  const o = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { out += String(s); return true; });
  const e = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { err += String(s); return true; });
  try {
    return { code: await main(argv, env, WASM), out, err };
  } finally {
    o.mockRestore();
    e.mockRestore();
  }
}

/** The rows of a query on a database file opened read-only. */
export function query<T>(db: string, sql: string, ...params: (string | number)[]): T[] {
  const d = new Db(db, { readOnly: true });
  try { return d.prepare(sql).all(...params) as T[]; } finally { d.close(); }
}

/** NFR-04 (TC-27): a database's chunk and authorship tables without ids or embeddings, in a stable order, to diff two indexes. */
export const determinismTables = (db: string) => ({
  chunks: query(db, 'SELECT path, kind, symbol, start_line, end_line, text, redactions FROM chunks ORDER BY path, start_line, end_line, kind'),
  authorship: query(db, `SELECT f.path, a.display_name, fa.created_file, fa.changes, fa.others_changes, fa.doa, fa.doa_norm, fa.is_doa_author
    FROM file_authorship fa JOIN files f ON f.id = fa.file_id JOIN authors a ON a.id = fa.author_id ORDER BY f.path, a.id`),
});

/** The 10 values planted in the content fixture (06 section 3.3; TC-77): the 9 preset secrets and one e-mail address. */
export const planted = () => [...spikeSecretSamples().map((s) => s.value), 'oncall-team@corp.invalid'];

/**
 * Runs of 16+ key-like characters of a value found in a text (as redact.test), so multi-line and partly redacted values
 * are caught too, AWS access key IDs and GCP private_key_id included (SEC-03 rules of redact.ts, D4).
 */
export const leakedRuns = (value: string, text: string) => (value.match(/[A-Za-z0-9+/]{16,}/g) ?? []).filter((run) => text.includes(run));

/** A file as text, gzip unpacked; latin1 (the default) keeps every byte of a database file searchable. */
export function fileText(file: string, encoding: BufferEncoding = 'latin1'): string {
  const bytes = readFileSync(file);
  return (file.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString(encoding);
}
/** Every file under `dir` as text, for leak searches: databases, journals and cassettes. */
export const allText = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
  .map((d) => fileText(join(d.parentPath, d.name))).join('\n');

export interface Shown { path: string; n: number; text: string }
/** Per excerpt of a prompt (as the model sees it), its first line with at least 10 non-whitespace characters. */
export function quotable(prompt: string): Shown[] {
  return [...prompt.matchAll(/<<<CHA-[0-9a-f]{16} path="([^"]+)" lines=\d+-\d+>>>\n([\s\S]*?)\n<<<END CHA-[0-9a-f]{16}>>>/g)].flatMap((m) => {
    const line = m[2]!.split('\n').map((l) => ({ path: m[1]!, n: Number(l.slice(0, l.indexOf('| '))), text: l.slice(l.indexOf('| ') + 2) }))
      .find((l) => l.text.replace(/\s/g, '').length >= 10);
    return line ? [line] : [];
  });
}
/** A claim citing one shown line, quoting it (trimmed) unless another quote is given. */
export const claimOn = (l: Shown, text: string, quote = l.text.trim()) =>
  ({ text, citations: [{ path: l.path, start_line: l.n, end_line: l.n, quote }] });
