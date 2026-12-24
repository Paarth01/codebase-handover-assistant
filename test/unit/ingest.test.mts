import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Language, Parser } from 'web-tree-sitter';
import { parseConfig, wildcardMatch } from '../../src/core/config.js';
import {
  chunkFiles, chunkSpans, decode, ftsQuery, ftsTokens, initParser, inventory, javaSymbols, languageOf, moduleOf, pathSkip,
  splitIdentifiers, splitLines, underPrefix, windows, type Span, type StageContext,
} from '../../src/core/ingest.js';
import { redact } from '../../src/core/redact.js';
import { spikeSecretSamples } from '../../src/core/spikes.js';
import { ftsSearch, getChunks, insertChunks, insertFiles, open, upsertSnapshot, type Database, type RepoRow } from '../../src/core/store.js';
import { HEADS } from '../fixtures/heads.mjs';

const CONTENT = resolve('.fixtures/content');
const P = HEADS.content;
const WASM = { runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'), grammarDir: resolve('grammars') };
const DEFAULTS = parseConfig({ generationModel: 'fixture-gen', embeddingModel: 'fixture-embed' });
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
// The real redact(), wrapped so one test can make it misbehave.
vi.mock('../../src/core/redact.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/redact.js')>();
  return { ...real, redact: vi.fn(real.redact) };
});
const show = (path: string) => execFileSync('git', ['-C', CONTENT, 'show', `${P}:${path}`], { encoding: 'utf8' });
// Runs of 16+ key-like characters (as in redact.test): every random part of a planted value is at least that long, so
// multi-line values are checked too, AWS access key IDs and GCP private_key_id included (SEC-03 rules, D4).
const leakedRuns = (value: string, text: string) => (value.match(/[A-Za-z0-9+/]{16,}/g) ?? []).filter((run) => text.includes(run));

let dir: string;
let db: Database;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cha-ingest-'));
  db = open(join(dir, 'content.sqlite'), { create: true });
});
afterEach(async () => {
  db.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 10 }); // Windows: a git cat-file still exiting holds its folder
});

const all = <T,>(sql: string, ...params: (string | number)[]) => db.prepare(sql).all(...params) as T[];
const span = (kind: Span['kind'], symbol: string | null, start: number, end: number): Span => ({ kind, symbol, start, end });

function snapshot(indexPrefix = '', repo_root = CONTENT, sha = P): RepoRow {
  return upsertSnapshot(db, {
    repo_root, sha, commit_time_ms: Date.UTC(2026, 0, 2, 9), visibility: 'public', embed_model: 'fixture-embed',
    embed_dim: 768, embed_prefix_version: 'none', grammar_versions: '{}', module_root: '', index_prefix: indexPrefix,
  });
}

/** Inventory then chunk stage over the content fixture at P, as `cha index` runs them. */
async function indexContent(config: Partial<StageContext['config']> = {}) {
  const ctx: StageContext = { db, snapshot: snapshot(config.indexPrefix), root: CONTENT, config: { ...DEFAULTS, ...config }, stats: {} };
  const files = await inventory(ctx);
  await chunkFiles(ctx, files, WASM);
  return { ctx, files };
}

describe('wildcardMatch (04 section 3.4.2)', () => {
  it.each([
    ['vendor/*', 'vendor/lib/thirdparty.js', true], ['*/vendor/*', 'a/vendor/b.js', true], ['*/vendor/*', 'vendor/b.js', false],
    ['*.min.js', 'web/app.min.js', true], ['*.min.js', 'web/app.min.jsx', false], ['*[bot]', 'dependabot[bot]', true],
    ['*[bot]', 'dependabotb', false], ['a?c', 'abc', false], ['a?c', 'a?c', true], ['', '', true], ['', 'a', false],
    ['*', '', true], ['**a', 'xa', true], ['a*b*c', 'aXbYc', true], ['a*b*c', 'aXbYcd', false], ['build/*', 'src/build/x', false],
  ])('%s against %s is %s', (pattern, text, expected) => {
    expect(wildcardMatch(pattern, text)).toBe(expected);
  });

  it('returns at once for many wildcards against a long path (no backtracking blow-up)', () => {
    const start = performance.now();
    expect(wildcardMatch(`${'*'.repeat(20)}x`, 'a'.repeat(200))).toBe(false);
    expect(wildcardMatch(`${'a*'.repeat(20)}b`, 'a'.repeat(200))).toBe(false);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('decode and splitLines (04 section 3.4.2)', () => {
  it('decodes UTF-8, drops a leading BOM and falls back to Latin-1', () => {
    expect(decode(Buffer.from([0xef, 0xbb, 0xbf, 0x61, 0xc3, 0xa9]))).toBe('aé');
    expect(decode(Buffer.from([0x63, 0xe9, 0x0a]))).toBe('cé\n'); // 0xe9 alone is not UTF-8
    expect(decode(Buffer.from([0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, 0x61]))).toBe('\ufeffa'); // only one BOM is a marker
  });

  it.each([
    ['a\r\nb\n', ['a', 'b']], ['a\n\n', ['a', '']], ['', []], ['a', ['a']], ['a\r\r\n', ['a\r']], ['a\rb', ['a\rb']],
  ])('splits %j', (text, lines) => {
    expect(splitLines(text)).toEqual(lines);
  });
});

describe('language, module and index prefix (FR-02, DD-12)', () => {
  it.each([
    ['X.java', 'java'], ['a/b.PY', 'python'], ['x.cbl', 'cobol'], ['app.properties', 'properties'], ['Makefile', 'text'], ['.env', 'text'],
  ])('%s is %s', (path, language) => {
    expect(languageOf(path)).toBe(language);
  });

  it.each([
    ['README.md', '', '(root)'], ['src/owner/A.java', '', 'src'], ['src/owner/A.java', 'src', 'owner'], ['src/owner/A.java', 'src/', 'owner'],
    ['vendor/lib/x.js', 'src', 'vendor'], ['src/A.java', 'src', 'src'], ['README.md', 'src', '(root)'],
  ])('module of %s under root %j is %s', (path, root, module) => {
    expect(moduleOf(path, root)).toBe(module);
  });

  it.each([
    ['src/main/x.java', 'src/main', true], ['src/mainframe/x.java', 'src/main', false], ['src/main', 'src/main', true],
    ['src/main/x.java', 'src/main/', true], ['docs/a.md', '', true], ['docs/a.md', 'src', false],
  ])('%s under %j: %s', (path, prefix, inside) => {
    expect(underPrefix(path, prefix)).toBe(inside);
  });
});

describe('path skip rules, in 04 order (FR-02, SEC-03, DD-06)', () => {
  const entry = (path: string, mode = '100644', size: number | null = 10) =>
    ({ mode, type: mode === '160000' ? 'commit' : 'blob', oid: '0'.repeat(40), size, path });
  it.each([
    ['link', '120000', 5, 'not_regular'], ['sub', '160000', null, 'not_regular'], ['run.sh', '100755', 10, null],
    ['a"b.java', '100644', 10, 'unsafe_path'], ['a\nb.java', '100644', 10, 'unsafe_path'], ['a\u0085b', '100644', 10, 'unsafe_path'],
    ['caf\ufffd.java', '100644', 10, 'unsafe_path'], ['.env', '100644', 10, 'secret_path'], ['config/.env.local', '100644', 10, 'secret_path'],
    ['.envrc', '100644', 10, 'secret_path'], ['.env/lib/site.py', '100644', 10, 'secret_path'], ['KEYS/DEV.PEM', '100644', 10, 'secret_path'],
    ['src/environment.ts', '100644', 10, null], ['docs/env.md', '100644', 10, null], ['a.pem.txt', '100644', 10, null], ['x.env', '100644', 10, null],
    ['big.txt', '100644', 1_000_001, 'too_large'], ['edge.txt', '100644', 1_000_000, null], ['vendor/x.js', '100644', 10, 'vendored'],
    ['web/app.min.js', '100644', 10, 'vendored'], ['.env', '120000', 5, 'not_regular'], ['vendor/.env', '100644', 2_000_000, 'secret_path'],
    // Paths the validator and showBlob refuse (safeRelPath) are never indexed, so every sent chunk can be cited (FR-21).
    ['src\\A.java', '100644', 10, 'unsafe_path'], ['C:tmp.py', '100644', 10, 'unsafe_path'], ['src/../A.java', '100644', 10, 'unsafe_path'],
    // SEC-13: the .mailmap holds author names and e-mails; mining still applies it from the SHA (gitmine.ts).
    ['.mailmap', '100644', 10, 'secret_path'], ['docs/.MailMap', '100644', 10, 'secret_path'], ['docs/mailmap.md', '100644', 10, null],
  ])('%j (mode %s, %s bytes) -> %s', (path, mode, size, reason) => {
    expect(pathSkip(entry(path, mode, size), DEFAULTS.vendorPatterns)).toBe(reason);
  });
});

describe('identifier splitting (TC-07, FR-06)', () => {
  it.each([
    ['findOwnerById', 'find owner by id findownerbyid'], ['get_user_name', 'get user name getusername'],
    ['HTTPServerError', 'http server error httpservererror'], ['utf8Decode', 'utf 8 decode utf8decode'],
    ['MAX_RETRY_COUNT', 'max retry count maxretrycount'], ['__init__', ''], ['owner', ''],
  ])('%s -> %j', (identifier, tokens) => {
    expect(splitIdentifiers(identifier)).toBe(tokens);
  });

  it('indexes path, symbol and text sub-tokens plus the path segments', () => {
    expect(ftsTokens('src/owner/OwnerController.java', 'findOwnerById', 'return null;'))
      .toBe('owner controller ownercontroller find owner by id findownerbyid src owner OwnerController.java');
  });
});

describe('FTS5 MATCH builder (04 section 3.4.4)', () => {
  it('quotes sorted, de-duplicated [a-z0-9] tokens joined by OR, without stop words', () => {
    expect(ftsQuery('Where is findOwnerById?')).toBe('"find" OR "findownerbyid" OR "id" OR "owner"');
    expect(ftsQuery('user name')).toBe('"name" OR "user"');
    expect(ftsQuery('Name user NAME')).toBe('"name" OR "user"');
    expect(ftsQuery('where is it?')).toBe('');
  });

  it('lets no FTS5 syntax through, and SQLite accepts every result', () => {
    const snap = snapshot();
    for (const q of ['owner" OR NEAR(x, y) *', "col:owner -- ' ^start {a b}", 'AND OR NOT', 'é ü 中文 owner', '"']) {
      const match = ftsQuery(q);
      expect(match).toMatch(/^("[a-z0-9]+"( OR "[a-z0-9]+")*)?$/);
      if (match) expect(() => ftsSearch(db, snap.id, match)).not.toThrow();
    }
  });
});

describe('Java symbol chunks (R1-R4, R8)', () => {
  let parser: Parser;
  beforeAll(async () => {
    await initParser(WASM.runtimeWasm);
    parser = new Parser();
    parser.setLanguage(await Language.load(join(WASM.grammarDir, 'tree-sitter-java.wasm')));
  });
  const symbolsOf = (source: string) => {
    const tree = parser.parse(source)!;
    try {
      expect(tree.rootNode.hasError).toBe(false);
      return javaSymbols(tree.rootNode);
    } finally {
      tree.delete();
    }
  };

  it('OwnerController.java gives exactly 6 symbol chunks at 1-based lines (TC-04)', () => {
    const text = show(OWNER);
    const spans = chunkSpans(splitLines(text), symbolsOf(text));
    expect(spans.filter((s) => s.kind === 'symbol')).toEqual([
      span('symbol', 'OwnerController', 3, 3), span('symbol', 'findOwnerById', 4, 6), span('symbol', 'countOwners', 8, 10),
      span('symbol', 'Owner', 13, 13), span('symbol', 'id', 14, 16), span('symbol', 'name', 18, 20),
    ]);
    expect(spans.filter((s) => s.kind === 'window')).toEqual([span('window', null, 1, 1), span('window', null, 11, 11), span('window', null, 21, 21)]);
  });

  it('covers every R2 declaration kind, with comments, nesting and fields after methods', () => {
    const source = [
      'package demo;', '', 'import java.util.List;', '', '/** Javadoc of Shop. */', 'public class Shop {', '    private int count;',
      '    // about the constructor', '    Shop() {', '        count = 0;', '    }', '', '    /**', '     * Adds one.', '     */',
      '    @Deprecated', '    public void add() { count++; } // trailing', '    // not attached: a blank line follows', '',
      '    int size() { return count; }', '    Runnable task = new Runnable() { public void run() {} };', '    void local() {',
      '        class Inner { void hidden() {} }', '    }', '    interface Listener {', '        void changed();', '    }',
      '    enum Mode {', '        ON, OFF;', '        boolean on() {', '            return this == ON;', '        }', '    }',
      '    record Point(int x) {', '        Point {', '        }', '    }', '    @interface Tag {', '        int value();', '    }',
      '    static class Empty { }', '}', '',
    ].join('\n');
    const symbols = symbolsOf(source);
    expect(symbols).toEqual([
      span('symbol', 'Shop', 5, 7), span('symbol', 'Shop', 8, 11), span('symbol', 'add', 13, 17), span('symbol', 'size', 20, 20),
      span('symbol', 'local', 22, 24), span('symbol', 'Listener', 25, 25), span('symbol', 'changed', 26, 26),
      span('symbol', 'Mode', 28, 29), span('symbol', 'on', 30, 32), span('symbol', 'Point', 34, 34), span('symbol', 'Point', 35, 36),
      span('symbol', 'Tag', 38, 40), span('symbol', 'Empty', 41, 41),
    ]);
    // R7: imports, the detached comment, the field after methods and closing braces become windows.
    expect(chunkSpans(splitLines(source), symbols).filter((s) => s.kind === 'window').map((s) => [s.start, s.end]))
      .toEqual([[1, 3], [18, 18], [21, 21], [27, 27], [33, 33], [37, 37], [42, 42]]);
  });

  it('ends a type chunk before a nested type, skips trailing comments, and gives a one-line type with members no type chunk', () => {
    const source = 'class Outer {\n    static class Nested {\n        void n() {}\n    }\n    void o() {}\n    int late; // trailing\n'
      + '    void p() {}\n}\nclass One { void f() {} }\n';
    expect(symbolsOf(source)).toEqual([
      span('symbol', 'Outer', 1, 1), span('symbol', 'Nested', 2, 2), span('symbol', 'n', 3, 3), span('symbol', 'o', 5, 5),
      span('symbol', 'p', 7, 7), span('symbol', 'f', 9, 9),
    ]);
  });

  it('flags parse errors, including a missing token (R1: hasError)', () => {
    for (const broken of [show('src/main/java/org/fixture/broken/Broken.java'), 'class C { void f() { int x = 1 } }\n']) {
      const tree = parser.parse(broken)!;
      expect(tree.rootNode.hasError).toBe(true);
      tree.delete();
    }
  });
});

describe('line windows (R5-R7)', () => {
  it.each([
    [1, 130, [[1, 60], [51, 110], [101, 130]]], [1, 60, [[1, 60]]], [1, 61, [[1, 60], [51, 61]]], [5, 5, [[5, 5]]], [4, 303,
      [[4, 63], [54, 113], [104, 163], [154, 213], [204, 263], [254, 303]]],
  ])('windows(%i, %i)', (start, end, expected) => {
    expect(windows(start, end).map((w) => [w.start, w.end])).toEqual(expected);
  });

  it('replaces a symbol over 150 lines with windows, trims blank lines and covers every non-blank line', () => {
    const lines = ['', 'head', '', ...Array.from({ length: 160 }, (_, i) => `body ${i}`), '', '  ', 'tail', '', ''];
    const spans = chunkSpans(lines, [span('symbol', 'big', 4, 163), span('symbol', 'small', 2, 2)]);
    expect(spans).toEqual([
      span('symbol', 'small', 2, 2), span('window', null, 4, 63), span('window', null, 54, 113), span('window', null, 104, 163),
      span('window', null, 166, 166),
    ]);
    expect(chunkSpans(['', '  ', ''], [])).toEqual([]);
  });

  it('keeps one chunk per range', () => {
    expect(chunkSpans(['a() {} b() {}'], [span('symbol', 'a', 1, 1), span('symbol', 'b', 1, 1)])).toEqual([span('symbol', 'a', 1, 1)]);
  });
});

describe('inventory of the content fixture (TC-03, FR-02, SEC-03)', () => {
  it('records every tracked file, with the skip reasons and no chunks for skipped files', async () => {
    const { ctx } = await indexContent();
    const files = all<{ path: string; module: string; language: string; line_count: number | null; skip_reason: string | null }>(
      'SELECT path, module, language, line_count, skip_reason FROM files WHERE repo_id = ? ORDER BY path', ctx.snapshot.id);
    expect(files.map((f) => f.path)).toEqual(execFileSync('git', ['-C', CONTENT, 'ls-tree', '-r', '--name-only', P], { encoding: 'utf8' }).trim().split('\n'));
    expect(Object.fromEntries(files.filter((f) => f.skip_reason).map((f) => [f.path, f.skip_reason]))).toEqual({
      '.env': 'secret_path', 'assets/logo.png': 'binary', 'data/huge.txt': 'too_large', 'keys/dev.pem': 'secret_path',
      link_out: 'not_regular', 'src/main/resources/static/app.bundle.js': 'long_lines', 'vendor/lib/thirdparty.js': 'vendored',
    });
    for (const f of files.filter((r) => !r.skip_reason)) {
      expect(f.language, f.path).toMatch(/^[a-z]+$/);
      expect(f.line_count, f.path).toBe(splitLines(show(f.path)).length);
    }
    expect(files.find((f) => f.path === OWNER)).toMatchObject({ module: 'src', language: 'java', line_count: 21 });
    expect(all('SELECT DISTINCT path FROM chunks WHERE path IN (SELECT path FROM files WHERE skip_reason IS NOT NULL)')).toEqual([]);
    expect(all('SELECT id FROM chunks WHERE text LIKE ?', '%/etc/passwd%')).toEqual([]); // the symlink is never followed (TC-46)
    expect(ctx.stats).toMatchObject({
      files: 23, outside_index_prefix: 0,
      files_skipped: { secret_path: 2, binary: 1, too_large: 1, not_regular: 1, long_lines: 1, vendored: 1 },
    });
  });

  it('takes the module from the module root', async () => {
    const { ctx } = await indexContent({ moduleRoot: 'src/main/java/org/fixture' });
    const modules = all<{ path: string; module: string }>('SELECT path, module FROM files WHERE repo_id = ?', ctx.snapshot.id);
    expect(Object.fromEntries(modules.map((m) => [m.path, m.module]))).toMatchObject({
      [OWNER]: 'owner', 'src/main/java/org/fixture/big/BigMethod.java': 'big', 'src/main/python/fixture/users.py': 'src', '.env': '(root)',
    });
  });

  it('chunks only files under the index prefix, and keeps the other rows (DD-12)', async () => {
    const { ctx } = await indexContent({ indexPrefix: 'src/main/java' });
    expect(all('SELECT DISTINCT path FROM chunks WHERE repo_id = ? AND substr(path, 1, 14) <> ?', ctx.snapshot.id, 'src/main/java/')).toEqual([]);
    expect(all<{ n: number }>('SELECT count(*) AS n FROM chunks WHERE repo_id = ?', ctx.snapshot.id)[0]!.n).toBeGreaterThan(0);
    const outside = all<{ path: string }>('SELECT path FROM files WHERE repo_id = ? AND in_index_prefix = 0 ORDER BY path', ctx.snapshot.id);
    expect(outside).toHaveLength(15); // every file outside src/main/java keeps its row
    // config/ (2), application.properties, inject.properties, users.py, inject_doc.py, README.md, INJECT_NOTES.md;
    // skipped files not counted
    expect(ctx.stats.outside_index_prefix).toBe(8);
  });
});

describe('chunk stage on the content fixture (TC-04, TC-06, FR-03, FR-05)', () => {
  it('writes symbol chunks for Java and windows elsewhere, with text equal to the redacted file lines at P', async () => {
    const { ctx, files } = await indexContent();
    const ids = all<{ id: number }>('SELECT id FROM chunks WHERE repo_id = ?', ctx.snapshot.id).map((r) => r.id);
    const chunks = getChunks(db, ids);
    const of = (path: string) => chunks.filter((c) => c.path === path).map((c) => [c.kind, c.symbol, c.start_line, c.end_line]);

    expect(of(OWNER).filter(([kind]) => kind === 'symbol')).toEqual([
      ['symbol', 'OwnerController', 3, 3], ['symbol', 'findOwnerById', 4, 6], ['symbol', 'countOwners', 8, 10],
      ['symbol', 'Owner', 13, 13], ['symbol', 'id', 14, 16], ['symbol', 'name', 18, 20],
    ]);
    expect(of('src/main/resources/application.properties')).toEqual([['window', null, 1, 60], ['window', null, 51, 110], ['window', null, 101, 130]]);
    expect(of('src/main/java/org/fixture/broken/Broken.java')).toEqual([['window', null, 1, 7]]);
    expect(of('src/main/python/fixture/users.py')).toEqual([['window', null, 1, 13]]); // Python on windows at baseline
    const big = of('src/main/java/org/fixture/big/BigMethod.java');
    expect(big).toContainEqual(['symbol', 'BigMethod', 3, 3]);
    expect(big.filter(([, symbol]) => symbol === 'bigMethod')).toEqual([]); // 300 lines: replaced by windows (R5)
    expect(big.filter(([kind]) => kind === 'window')).toContainEqual(['window', null, 254, 303]);
    expect(Math.max(...chunks.map((c) => c.end_line - c.start_line + 1))).toBeLessThanOrEqual(150);
    expect(ctx.stats).toMatchObject({ files_chunked: files.length, parse_errors: 1 });

    // Exact text and full coverage, checked against git itself (R7, R8; the coverage helper of TC-06).
    for (const f of files) {
      const raw = show(f.path);
      const lines = splitLines(raw);
      const redacted = splitLines((await redact(raw, f.path)).text);
      const mine = chunks.filter((c) => c.path === f.path);
      for (const c of mine) expect(c.text, `${f.path}:${c.start_line}`).toBe(redacted.slice(c.start_line - 1, c.end_line).join('\n'));
      const uncovered = lines.flatMap((l, i) => (l.trim() !== '' && !mine.some((c) => c.start_line <= i + 1 && i + 1 <= c.end_line) ? [i + 1] : []));
      expect(uncovered, f.path).toEqual([]);
    }
  });

  it('is idempotent: a re-run adds no row (FR-08)', async () => {
    const count = () => all<{ chunks: number; fts: number; files: number }>(`SELECT (SELECT count(*) FROM chunks) AS chunks,
      (SELECT count(*) FROM chunks_fts) AS fts, (SELECT count(*) FROM files) AS files`)[0];
    await indexContent();
    const first = count();
    await indexContent();
    expect(count()).toEqual(first);
    expect(first!.chunks).toBe(first!.fts);
  });

  it('stores redacted text with placeholder counts, keeps symbols, and lets no planted secret through (SEC-03, TC-78)', async () => {
    const { ctx } = await indexContent();
    const holder = all<{ symbol: string; start_line: number; end_line: number; text: string; redactions: number }>(
      "SELECT symbol, start_line, end_line, text, redactions FROM chunks WHERE repo_id = ? AND path = ? AND kind = 'symbol' ORDER BY start_line",
      ctx.snapshot.id, 'src/main/java/org/fixture/secrets/SecretsHolder.java');
    expect(holder.map((c) => [c.symbol, c.start_line, c.end_line, c.redactions])).toEqual([['SecretsHolder', 3, 6, 2], ['slackToken', 7, 9, 0]]);
    expect(holder[0]!.text).toMatch(/SLACK_TOKEN = "\[REDACTED:[^\]]+\]";\n.*ONCALL_EMAIL = "\[REDACTED:email\]";/);
    const stored = all<{ text: string }>('SELECT text FROM chunks').map((c) => c.text).join('\n');
    for (const value of [...spikeSecretSamples().map((s) => s.value), 'oncall-team@corp.invalid']) {
      expect(stored).not.toContain(value);
      expect(leakedRuns(value, stored)).toEqual([]);
    }
    // TC-139 on the planted files: every preset family is redacted under its own rule.
    const fileOf: Record<string, string> = { GCP: 'config/service-account.json', Slack: 'src/main/java/org/fixture/secrets/SecretsHolder.java' };
    for (const s of spikeSecretSamples()) {
      const path = fileOf[s.family] ?? 'config/app-secrets.properties';
      const text = all<{ text: string }>('SELECT text FROM chunks WHERE path = ?', path).map((c) => c.text).join('\n');
      expect(text, s.family).toContain(`[REDACTED:${s.rule}]`);
    }
  });

  it('counts only the placeholders redaction adds, not ones already in the source (chunks.redactions)', async () => {
    const repo = join(dir, 'repo');
    mkdirSync(repo);
    const emptyConfig = join(dir, 'gitconfig');
    writeFileSync(emptyConfig, '');
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@t.invalid', ...args],
      { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyConfig } });
    git('init', '-q');
    writeFileSync(join(repo, 'Log.java'), 'class Log {\n  String m = "[REDACTED:email] stays";\n  String to = "ops@corp.invalid";\n}\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'one file');
    const snap = snapshot('', repo, git('rev-parse', 'HEAD').trim()); // a fresh file: one repository per database
    const ctx: StageContext = { db, snapshot: snap, root: repo, config: DEFAULTS, stats: {} };
    await chunkFiles(ctx, await inventory(ctx), WASM);
    expect(all('SELECT start_line, end_line, redactions FROM chunks WHERE repo_id = ?', snap.id)).toEqual([{ start_line: 1, end_line: 4, redactions: 1 }]);
  });

  it('fails when redaction changes the line count', async () => {
    vi.mocked(redact).mockImplementationOnce((text) => Promise.resolve({ text: `\n${text}`, counts: {} }));
    await expect(indexContent()).rejects.toThrow(/line count/);
  });
});

describe('full-text search over chunks_fts (TC-08, FR-06; W1 checks of 04 sections 3.4.4 and 3.7)', () => {
  function twoChunks() {
    const snap = snapshot();
    const ids = insertFiles(db, snap.id, [
      { path: 'X.java', module: '(root)', language: 'java', size_bytes: 1, line_count: 1, skip_reason: null, in_index_prefix: 1 },
      { path: 'Y.java', module: '(root)', language: 'java', size_bytes: 1, line_count: 1, skip_reason: null, in_index_prefix: 1 },
    ]);
    const row = (path: string, text: string, tokens: string) => ({
      file_id: ids.get(path)!, path, kind: 'window' as const, symbol: null, language: 'java', start_line: 1, end_line: 1, text, redactions: 0, tokens,
    });
    insertChunks(db, snap.id, [row('X.java', 'findOwnerById', ftsTokens('X.java', null, 'findOwnerById')),
      row('Y.java', 'get_user_name', ftsTokens('Y.java', null, 'get_user_name'))]);
    const id = (path: string) => all<{ id: number }>('SELECT id FROM chunks WHERE path = ?', path)[0]!.id;
    return { snap, x: id('X.java'), y: id('Y.java') };
  }

  it('finds the camelCase and snake_case chunks by their sub-tokens', () => {
    const { snap, x, y } = twoChunks();
    expect(ftsSearch(db, snap.id, ftsQuery('owner'))).toEqual([x]);
    expect(ftsSearch(db, snap.id, ftsQuery('user name'))).toEqual([y]);
    expect(ftsSearch(db, snap.id, ftsQuery('Who calls findOwnerById?'))).toEqual([x]);
  });

  it('W1: the default tokenizer splits on "_" and folds case, but does not split camelCase', () => {
    const { x, y } = twoChunks();
    const textOnly = (term: string) => all<{ rowid: number }>('SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH ?', `text : ${term}`).map((r) => r.rowid);
    expect(textOnly('"user"')).toEqual([y]);
    expect(textOnly('"FINDOWNERBYID"')).toEqual([x]);
    expect(textOnly('"owner"')).toEqual([]); // hence the tokens column
  });

  it('W1: bm25() is negative and lower ranks better; its statistics span every snapshot in the file', () => {
    const { snap } = twoChunks();
    const scores = () => all<{ path: string; s: number }>(`SELECT c.path, bm25(chunks_fts) AS s FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid
      WHERE chunks_fts MATCH ? AND c.repo_id = ? ORDER BY bm25(chunks_fts)`, '"owner" OR "find" OR "user"', snap.id);
    const before = scores();
    expect(before.map((r) => r.path)).toEqual(['X.java', 'Y.java']); // X matches two terms, Y one
    expect(before.every((r) => r.s < 0)).toBe(true);
    const other = upsertSnapshot(db, { ...snap, embed_dim: 1536 });
    const ids = insertFiles(db, other.id, [{ path: 'Z.java', module: '(root)', language: 'java', size_bytes: 1, line_count: 1, skip_reason: null, in_index_prefix: 1 }]);
    insertChunks(db, other.id, Array.from({ length: 20 }, (_, i) => ({
      file_id: ids.get('Z.java')!, path: 'Z.java', kind: 'window' as const, symbol: null, language: 'java', start_line: i + 1, end_line: i + 1,
      text: `unrelated ${i}`, redactions: 0, tokens: '',
    })));
    expect(scores().map((r) => r.s)).not.toEqual(before.map((r) => r.s)); // same rows, other scores
  });

  it('ranks the fixture chunks that hold the identifier', async () => {
    const { ctx } = await indexContent();
    const top = (q: string) => getChunks(db, ftsSearch(db, ctx.snapshot.id, ftsQuery(q), 3)).map((c) => `${c.path}:${c.symbol ?? c.start_line}`);
    expect(top('find owner by id')).toContain(`${OWNER}:findOwnerById`);
    expect(top('user name')).toContain('src/main/python/fixture/users.py:1');
  });
});
