// Pretest step of the extension tests (Week 3 E4; 06 sections 2.3 and 3.4). Records SYNTHETIC cassettes (test/fake-gemini.ts:
// hashed vectors and scripted answers, never real Gemini output) through the CLI's main() in record mode, for the content,
// history and large fixtures, into .fixtures/ext/cassettes, which the extension host then replays with no key. The settings
// are the manifest defaults, which the extension uses, so the cassette keys match (large: dimension 8). .fixtures/ext/
// expected.json hands the extension tests (CommonJS, which cannot import the .mts fixture modules) the HEADs, the questions
// and the CLI's own results for the FR-50 comparisons (TC-124); cli-*.sqlite are the CLI's databases.
// Runs from the tsc output after the fixtures are built: node out/test/extension/record.mjs (npm run pretest:ext).
// ponytail: no self-replay here; a request the extension makes differently fails its test with cassette_miss.
import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { main } from '../../src/cli/cha.js';
import { claimOn, geminiFetch, quotable } from '../fake-gemini.js';
import { buildLarge, UNCOMMITTED_EDIT } from '../fixtures/build.mjs';
import { HEADS } from '../fixtures/heads.mjs';

const OUT = resolve('.fixtures/ext');
const CASSETTES = join(OUT, 'cassettes');
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const props = (JSON.parse(readFileSync('package.json', 'utf8')) as {
  contributes: { configuration: { properties: Record<string, { default: unknown }> } };
}).contributes.configuration.properties;
const setting = (key: string) => String(props[`cha.${key}`]!.default);
const RECORD = {
  CHA_SALT: 'ext-recorder-salt', CHA_GENERATION_MODEL: setting('generationModel'), CHA_EMBEDDING_MODEL: setting('embeddingModel'),
  CHA_EMBEDDING_DIMENSION: setting('embeddingDimension'), CHA_LLM_MODE: 'record', CHA_CASSETTE_DIR: CASSETTES,
  GEMINI_API_KEY: `cha-test-key-${randomUUID()}`,
};

// The scripted replies, one per question (06 TC-109, TC-113; fx-01 and fx-10 of eval/questions/fixture_v1.jsonl).
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const MARKUP = 'src/main/java/org/fixture/xss/Markup.java';
const PAYLOADS = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '![x](https://example.invalid/?d=1)'];
const QUESTIONS = { answer: 'Where is an owner found by id?', refusal: 'Which payment gateway handles card refunds?', xss: 'Where is the markup banner?' };
const answer = (claims: object[]) => JSON.stringify({ not_found: false, unanswered_aspects: [], claims });
const cite = (path: string, start: number, end: number, quote: string) => ({ path, start_line: start, end_line: end, quote });
function generate(prompt: string): string {
  if (prompt.includes(QUESTIONS.refusal)) return JSON.stringify({ not_found: true, claims: [], unanswered_aspects: ['all of it'] });
  if (prompt.includes(QUESTIONS.xss)) return answer([{ text: PAYLOADS.join(' '), citations: [cite(MARKUP, 4, 6, PAYLOADS[0]!)] }]);
  if (prompt.includes(QUESTIONS.answer)) { // two verified claims and one unsupported, as TC-47
    const [a, b] = quotable(prompt);
    return answer([{ text: 'First.', citations: [cite(OWNER, 4, 6, 'public Owner findOwnerById(int id) {')] },
      claimOn(b!, 'Second.'), claimOn(a!, 'Third.', 'a quote that is not in the file')]);
  }
  throw new Error('unscripted generation request');
}

/** The CLI in-process with stdout and stderr captured, with `extra` over RECORD; returns its --json output, or throws with its stderr. */
async function chaWith(extra: Record<string, string>, ...argv: string[]): Promise<unknown> {
  let out = '';
  let err = '';
  const { stdout, stderr } = process;
  const [write, writeErr] = [stdout.write.bind(stdout), stderr.write.bind(stderr)];
  stdout.write = (s: string) => { out += s; return true; };
  stderr.write = (s: string) => { err += s; return true; };
  let code: number;
  try {
    code = await main([...argv, '--json'], { ...RECORD, ...extra }, WASM);
  } finally {
    stdout.write = write;
    stderr.write = writeErr;
  }
  if (code !== 0) throw new Error(`cha ${argv[0]!} exited ${code}: ${err}`);
  return JSON.parse(out);
}
const cha = (...argv: string[]) => chaWith({}, ...argv);

/**
 * TC-85 / TC-124's Purge pair: the siblings CHA: Purge Index's test plants beside a database (empty journals, as
 * purge.test.mts, and one pack file). ponytail: duplicated in content/parity.test.ts (this ESM recorder cannot import the
 * CommonJS helpers, which load vscode); a shared vscode-free test module if a third user appears.
 */
function plantPurgeSiblings(db: string): void {
  for (const suffix of ['-journal', '-wal', '-shm']) writeFileSync(db + suffix, '');
  mkdirSync(db.replace(/\.sqlite$/, '.packs'));
  writeFileSync(join(db.replace(/\.sqlite$/, '.packs'), 'owner-v1.md'), '# Owner\n');
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
globalThis.fetch = geminiFetch({ generate }) as typeof fetch;
const index = (fixture: 'content' | 'history', ...extra: string[]) => cha('index', '--repo', resolve('.fixtures', fixture),
  '--sha', HEADS[fixture], '--visibility', 'public', '--db', join(OUT, `cli-${fixture}.sqlite`), ...extra);
const content = { index: await index('content'), ask: {} as Record<string, unknown> };
for (const [name, q] of Object.entries(QUESTIONS)) content.ask[name] = await cha('ask', q, '--db', join(OUT, 'cli-content.sqlite'));
const history = {
  moduleRoot: 'src', index: await index('history', '--module-root', 'src'),
  risk: { owner: await cha('risk', '--db', join(OUT, 'cli-history.sqlite'), '--module', 'owner'),
    all: await cha('risk', '--db', join(OUT, 'cli-history.sqlite')) }, // TC-124's Knowledge Risk pair
};
// TC-124's Purge pair: the CLI's purge of a copy of its content database, with the siblings CHA: Purge Index's test plants.
const purgeDb = join(OUT, 'cli-purge.sqlite');
copyFileSync(join(OUT, 'cli-content.sqlite'), purgeDb);
plantPurgeSiblings(purgeDb);
const purged = { db: purgeDb, ...(await cha('purge', '--db', purgeDb, '--yes') as { removed: string[]; notice: string }) };
// TC-125 (CHA-83): the generated 5,000-file fixture, built here only (extension job, 06 section 3.1), and the CLI's
// uninterrupted index of it, whose chunk counts the extension's cancelled-then-resumed run must reach. Dimension 8: 100
// embedding cassettes of tiny synthetic vectors, keyed apart from the 768-dimension ones.
const LARGE_DIMENSION = 8;
const large = { root: resolve('.fixtures', 'large'), head: buildLarge(), dimension: LARGE_DIMENSION };
const t0 = performance.now();
await chaWith({ CHA_EMBEDDING_DIMENSION: String(LARGE_DIMENSION) }, 'index', '--repo', large.root, '--sha', large.head,
  '--visibility', 'public', '--db', join(OUT, 'cli-large.sqlite'));
process.stdout.write(`recorded the large fixture's cassettes in ${Math.round((performance.now() - t0) / 1000)} s\n`);
writeFileSync(join(OUT, 'expected.json'), `${JSON.stringify({
  settings: { generationModel: RECORD.CHA_GENERATION_MODEL, embeddingModel: RECORD.CHA_EMBEDDING_MODEL, embeddingDimension: Number(RECORD.CHA_EMBEDDING_DIMENSION) },
  heads: HEADS, uncommittedEdit: UNCOMMITTED_EDIT, questions: QUESTIONS,
  cli: { content: { ...content, purge: purged }, history, large },
}, null, 2)}\n`);
process.stdout.write(`recorded the extension-test cassettes into ${CASSETTES}\n`);
