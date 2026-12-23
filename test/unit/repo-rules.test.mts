import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

interface Manifest {
  activationEvents?: string[];
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  contributes?: Record<string, unknown>;
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Manifest;
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

describe('repository rules (TC-92 for NFR-08; static parts of TC-93 and TC-108)', () => {
  // The committed lockfile itself is enforced by `npm ci`, which refuses to run without one.
  it('pins every dependency exactly and holds TypeScript on 6.0.x', () => {
    expect(Object.entries(deps).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v))).toEqual([]);
    expect(deps.typescript).toMatch(/^6\.0\./);
  });

  it('TC-93 (NFR-05): the VS Code test version is the release 06 names, never stable, and the CI cache key follows it', () => {
    const pin = /^\s*version:\s*'(\d+\.\d+\.\d+)',/m.exec(readFileSync('.vscode-test.mjs', 'utf8'))?.[1];
    expect(pin).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readFileSync('docs/06_Test_Plan.md', 'utf8')).toContain(`VS Code version pinned in \`.vscode-test.mjs\`: ${pin} `);
    expect(readFileSync('.github/workflows/ci.yml', 'utf8')).toContain(`key: vscode-${pin}-`);
  });

  it('has no "*" activation event and no telemetry package (NFR-16, SEC-18)', () => {
    expect(pkg.activationEvents ?? []).not.toContain('*');
    expect(Object.keys(deps).filter((name) => /telemetry/i.test(name))).toEqual([]);
  });

  it.each([
    ['src/core/store.ts', "import * as vscode from 'vscode';\nexport const v = vscode;", 'no-restricted-imports'],
    ['src/core/store.ts', "import { GoogleGenAI } from '@google/genai';\nexport const g = GoogleGenAI;", 'no-restricted-imports'],
    ['src/core/store.ts', "export const load = () => import('vscode');", 'no-restricted-syntax'],
    ['src/core/ingest.ts', "export const load = () => import('node:sqlite');", 'no-restricted-syntax'],
  ])('lint rejects a forbidden import in %s: %s', async (filePath, code, rule) => {
    const [result] = await new ESLint().lintText(`${code}\n`, { filePath });
    expect(result?.messages.map((m) => m.ruleId)).toContain(rule);
  });
});

// Source scans (Week 2 D23): the .ts files under src/ and eval/ only. JSON, JSONL and cassettes legitimately hold model
// IDs and request text. Bundles are not scanned: dist/cli.js bundles ws (listen, net, http) through @google/genai.
const SOURCES = ['src', 'eval'].filter((d) => existsSync(d))
  .flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => join(e.parentPath, e.name).replaceAll('\\', '/')))
  .sort();
const text = (file: string) => readFileSync(file, 'utf8');
const LLM = 'src/core/llm.ts';
const CONFIG = 'src/core/config.ts';
/** The trimmed lines of a file that match a pattern. */
const linesMatching = (file: string, re: RegExp) => text(file).split(/\r?\n/).filter((l) => re.test(l)).map((l) => l.trim());

/**
 * TC-72 (SEC-07): the forbidden process and code-evaluation forms found in a source text. RegExp.prototype.exec and
 * db.exec stay allowed. child_process may only be bound by a one-line named import of execFile and spawn, so no
 * namespace, default, aliased, destructured or require binding can reach exec (lint confines the import to git.ts).
 */
const SEC07 = new RegExp([
  String.raw`\bshell\b\s*(?:[,}]|:(?!\s*false\s*[,}]))`, // a shell option with any value but false, shorthand included
  String.raw`\bexecSync\b`,
  String.raw`(?<![.\w])exec\s*\(`,
  String.raw`(?<![.\w])eval\s*\(`,
  String.raw`\bnew Function\b`,
  String.raw`^(?!\s*(?:\/\/|\/?\*)|import \{ (?:execFile|spawn)(?:, (?:execFile|spawn))? \} from 'node:child_process';$).*child_process.*`,
].join('|'), 'gm');
const sec07 = (source: string) => [...source.matchAll(SEC07)].map((m) => m[0]);

describe('source scans over src/ and eval/ (TC-72, TC-90, TC-91, TC-127; D23)', () => {
  it('read the model module, the CLI and the evaluation runner', () => {
    expect(SOURCES).toEqual(expect.arrayContaining([LLM, CONFIG, 'src/cli/cha.ts', 'eval/run_eval.ts']));
  });

  it.each(SOURCES)('TC-72 (SEC-07): %s has no shell, no exec or execSync, no eval or new Function, literal imports only', (file) => {
    expect(sec07(text(file))).toEqual([]);
    expect(text(file)).not.toMatch(/\b(import|require)\(\s*[^'"\s)]/); // only literal module names
  });

  it.each([
    "execFile(git, args, { shell: '/bin/sh' });",
    'spawn(git, args, { shell });',
    'spawn(git, argv, { cwd, shell, env });',
    'spawn(git, argv, { shell: process.env.ComSpec });',
    "spawn(gitPath, argv, { shell: process.platform === 'win32' });",
    'spawn(git, argv, { shell: true });',
    "import * as cp from 'node:child_process';\ncp.exec(cmd);",
    "import { exec as run } from 'node:child_process';\nrun(cmd);",
    "import cp from 'node:child_process';",
    "const { exec } = require('node:child_process');",
    "require('node:child_process').exec(cmd);",
    'exec(cmd);',
    'execSync(cmd);',
    'eval(code);',
    "new Function('return 1');",
  ])('TC-72 positive control: the scan flags %s', (sample) => {
    expect(sec07(sample)).not.toEqual([]);
  });

  it.each([
    "import { execFile, spawn } from 'node:child_process';",
    'spawn(file, argv, { cwd, env, shell: false, windowsHide: true });',
    '// The only process spawner: git by absolute path, argument arrays, never a shell.',
    'const m = /^(\\d+)$/.exec(line);',
    "db.exec('PRAGMA foreign_keys = ON');",
  ])('TC-72 negative control: the scan allows %s', (sample) => {
    expect(sec07(sample)).toEqual([]);
  });

  it.each(SOURCES)('TC-127 (SEC-08): %s opens no listening port and imports no server module', (file) => {
    expect(text(file)).not.toMatch(/\blisten\s*\(|\bcreateServer\b/);
    expect(text(file)).not.toMatch(/(from\s+|require\(\s*|import\(\s*)['"](node:)?(net|http|https|http2|dgram)['"]/);
  });

  it('TC-90 (NFR-06): no fetch( call and no Ollama port outside llm.ts, but the one recorded default URL in config.ts', () => {
    const outside = SOURCES.filter((f) => f !== LLM && /\bfetch\s*\(|11434/.test(text(f)));
    expect(outside).toEqual([CONFIG]);
    expect(linesMatching(CONFIG, /\bfetch\s*\(|11434/)).toEqual(["'ollama.baseUrl': 'http://127.0.0.1:11434',"]); // 04 3.1 keeps defaults there
    expect(text(LLM)).toMatch(/\bfetch\s*\(/); // positive control: the model module's own call is found
  });

  it('TC-91 (NFR-07): no model ID outside the manifest configuration, but the two recorded literals in config.ts', () => {
    const MODEL_ID = /gemini-|embedding-|qwen|nomic-|embeddinggemma/; // 06 TC-91's list, case as written
    expect(SOURCES.filter((f) => MODEL_ID.test(text(f)))).toEqual([CONFIG]);
    expect(linesMatching(CONFIG, MODEL_ID)).toEqual([ // the TQ-16 prefix-version map (04 Week 1 notes)
      "const GEMINI_V1 = 'gemini-embedding-2:v1';",
      "return provider === 'gemini' && model === 'gemini-embedding-2' ? GEMINI_V1 : 'none';",
    ]);
    const contributes = Object.entries(pkg.contributes ?? {}).filter(([key]) => key !== 'configuration');
    expect(JSON.stringify({ ...pkg, contributes })).not.toMatch(MODEL_ID);
  });
});
