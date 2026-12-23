// TC-14 (NFR-09): with no network, indexing the content fixture from replay cassettes parses every valid Java file with
// the vendored grammars (grammars/ and web-tree-sitter's own wasm, no download), Broken.java is the one parse error, and
// no request is made. The CI eval job also runs this file inside `unshare --net`, where no network interface exists;
// elsewhere the fetch guard of setup.mts and the counting stub below stand in. The cassettes are recorded first against
// the harness fetch stub (SYNTHETIC vectors) into a temporary folder.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { HEADS } from '../fixtures/heads.mjs';
import { cha, CONTENT, fakeKey, noNetwork, query, stubGemini } from './harness.mjs';

let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'cha-offline-')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const index = (db: string, env: Record<string, string>) => cha(['index', '--repo', CONTENT, '--sha', HEADS.content, '--visibility', 'public', '--db', db, '--json'], {
  CHA_SALT: 'offline-salt', CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'gemini-embedding-2', CHA_EMBEDDING_DIMENSION: '64', CHA_CASSETTE_DIR: join(dir, 'cassettes'), ...env,
});

it('TC-14 (NFR-09): an index in replay with no network parses every valid Java file and makes no request', async () => {
  stubGemini();
  const recorded = await index(join(dir, 'record.sqlite'), { CHA_LLM_MODE: 'record', GEMINI_API_KEY: fakeKey() });
  expect(recorded.code, recorded.err).toBe(0);
  let requests = 0;
  noNetwork(() => { requests++; });
  const db = join(dir, 'replay.sqlite');
  const r = await index(db, { CHA_LLM_MODE: 'replay' });
  vi.unstubAllGlobals();
  expect(r.code, r.err).toBe(0);
  expect(requests).toBe(0);
  expect(JSON.parse(r.out)).toMatchObject({ snapshot: { status: 'ready', stats: { parse_errors: 1 } } });
  const java = query<{ path: string; symbols: number }>(db, `SELECT f.path, count(CASE WHEN c.kind = 'symbol' THEN 1 END) AS symbols
    FROM files f LEFT JOIN chunks c ON c.file_id = f.id WHERE f.language = 'java' GROUP BY f.path ORDER BY f.path`);
  expect(java.length).toBeGreaterThan(5); // positive control: the Java files are there
  expect(java.filter((f) => f.symbols === 0).map((f) => f.path)).toEqual(['src/main/java/org/fixture/broken/Broken.java']);
});
