// Shared helpers of the in-process CLI tests: the 06 section 3.5 fetch stub for both Gemini endpoints
// (test/fake-gemini.ts: SYNTHETIC vectors and SCRIPTED generations, never real Gemini output), the CLI runner, a read-only
// query and the leak-search helpers. Not a test file (the Vitest include is *.test.mts); vi.mock calls stay in the test
// files, where they are hoisted.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { vi } from 'vitest';
import { main } from '../../src/cli/cha.js';
import { spikeSecretSamples } from '../../src/core/spikes.js';
import { Db } from '../../src/core/store.js';
import { geminiFetch, type FakeGemini } from '../fake-gemini.js';

export { claimOn, quotable, syntheticVector, type GeminiCall, type Shown } from '../fake-gemini.js';

export const CONTENT = resolve('.fixtures/content');
export const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
/** A fake key with a random suffix, so leak searches cannot match anything else (06 section 3.4). */
export const fakeKey = () => `cha-test-key-${randomUUID()}`;

/** The fake Gemini API (test/fake-gemini.ts) as the global fetch, until vi.unstubAllGlobals(). */
export function stubGemini(opts: FakeGemini = {}): void {
  vi.stubGlobal('fetch', geminiFetch(opts));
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
