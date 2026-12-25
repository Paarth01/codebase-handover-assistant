import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/core/config.js';
import { TRANSITIONS } from '../../src/core/pack.js';
import { STATUSES } from '../../src/extension/state.js';

interface Manifest {
  activationEvents?: string[];
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  contributes?: Record<string, unknown>;
  capabilities?: { untrustedWorkspaces?: unknown };
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Manifest;
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

describe('repository rules (TC-92 for NFR-08; static parts of TC-93 and TC-108)', () => {
  // The committed lockfile itself is enforced by `npm ci`, which refuses to run without one.
  it('pins every dependency exactly and holds TypeScript on 6.0.x', () => {
    expect(Object.entries(deps).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v))).toEqual([]);
    expect(deps.typescript).toMatch(/^6\.0\./);
  });

  it('TC-93 (NFR-05): the VS Code test version is the release 06 names, never stable, held once, and every CI cache key follows it', () => {
    const config = readFileSync('.vscode-test.mjs', 'utf8');
    const pin = /^const VSCODE = '(\d+\.\d+\.\d+)';/m.exec(config)?.[1];
    expect(pin).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readFileSync('docs/06_Test_Plan.md', 'utf8')).toContain(`VS Code version pinned in \`.vscode-test.mjs\`: ${pin} `);
    // Every configuration takes the constant and every cache key the pin, so a bump cannot leave one behind (design F8).
    expect(new Set([...config.matchAll(/^\s*version:\s*([^,\s}]+)/gm)].map((m) => m[1]))).toEqual(new Set(['VSCODE']));
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    expect(new Set([...ci.matchAll(/key: vscode-(.+?)-\$\{\{/g)].map((m) => m[1]))).toEqual(new Set([pin]));
  });

  it('TC-135, TC-136 (NFR-15, NFR-19): the VSIX listing CI diffs against holds the runtime files only, in LC_ALL=C sort order', () => {
    const files = readFileSync('test/vsix-files.txt', 'utf8').split('\n').filter(Boolean);
    expect(files).toEqual([...files].sort()); // ASCII names: JavaScript's sort is byte order, as LC_ALL=C sort
    expect(files).toEqual(expect.arrayContaining(['extension.vsixmanifest', 'extension/package.json', 'extension/readme.md',
      'extension/LICENSE.txt', 'extension/media/icon.png', 'extension/dist/extension.js', 'extension/dist/web-tree-sitter.wasm',
      'extension/media/ask.js', 'extension/media/ask.css', 'extension/grammars/tree-sitter-java.wasm',
      'extension/grammars/tree-sitter-python.wasm']));
    // No source, tests, evaluation tools (dist/study_*.js), CLI bundle, cassettes, dependencies, native or platform-named file.
    expect(files.filter((f) => /^extension\/(src|test|eval|node_modules)\/|cli\.js$|study_|cassette|\.node$|\.map$|win32|linux|darwin|alpine/i
      .test(f))).toEqual([]);
  });

  it('has no "*" activation event and no telemetry package (NFR-16, SEC-18)', () => {
    expect(pkg.activationEvents ?? []).not.toContain('*');
    expect(Object.keys(deps).filter((name) => /telemetry/i.test(name))).toEqual([]);
  });

  it('G4 (FR-49, FR-50): the manifest contributes the 13 settings, with defaults equal to config.ts', () => {
    // The CLI uses config.ts's defaults and the extension the manifest's; a drift changes chunks and prompts, so the two
    // front ends would index differently and miss each other's cassettes.
    const props = (pkg.contributes?.configuration as { properties: Record<string, { default: unknown }> }).properties;
    const raw = Object.fromEntries(Object.entries(props).map(([key, p]) => [key.replace(/^cha\./, ''), p.default]));
    expect(Object.keys(raw)).toEqual(['provider', 'gemini.tier', 'generationModel', 'embeddingModel', 'embeddingDimension', 'judgeModel',
      'ollama.baseUrl', 'blockCloudProviders', 'moduleRoot', 'indexPrefix', 'maxInputTokens', 'vendorPatterns', 'botPatterns']);
    expect(parseConfig(raw)).toEqual(parseConfig({ generationModel: raw.generationModel, embeddingModel: raw.embeddingModel }));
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

describe('extension inspections (SEC-05, SEC-13, SEC-14, SEC-17, SEC-18; TC-123; Week 3 E11)', () => {
  const EXTENSION = SOURCES.filter((f) => f.startsWith('src/extension/'));
  /** The lines of a file that are not comments. */
  const code = (file: string) => text(file).split(/\r?\n/).filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');
  const SECRET_SETTING = /key|secret|salt|token|password|credential/i;

  it('SEC-14 (TC-120 inspection part): untrustedWorkspaces is { supported: false } with a description, so Restricted Mode disables CHA', () => {
    expect(pkg.capabilities?.untrustedWorkspaces).toEqual({ supported: false, description: expect.stringMatching(/\S/) as unknown });
  });

  it('SEC-18: no telemetry logger and no telemetry API anywhere in src/', () => {
    expect(SOURCES.filter((f) => /telemetry/i.test(text(f)))).toEqual([]);
  });

  it('SEC-16b (TC-121 inspection, TC-123): every setting has a type; exactly the Gemini settings carry usesOnlineServices', () => {
    const props = (pkg.contributes?.configuration as { properties: Record<string, { type?: string; tags?: string[] }> }).properties;
    expect(Object.entries(props).filter(([, p]) => !p.type).map(([n]) => n)).toEqual([]);
    expect(Object.entries(props).filter(([, p]) => p.tags?.includes('usesOnlineServices')).map(([n]) => n)).toEqual([
      'cha.provider', 'cha.gemini.tier', 'cha.generationModel', 'cha.embeddingModel', 'cha.embeddingDimension', 'cha.judgeModel']);
  });

  it('E11 (SEC-13, SEC-17): src/extension never reads the CLI key or salt variables; process.env only for CHA_LLM_MODE and the cassette folder', () => {
    expect(EXTENSION).toEqual(expect.arrayContaining(['src/extension/extension.ts', 'src/extension/host.ts', 'src/extension/state.ts']));
    expect(EXTENSION.filter((f) => /GEMINI_API_KEY|CHA_SALT|saltFromEnv|settingsFromEnv/.test(code(f)))).toEqual([]);
    expect(EXTENSION.flatMap((f) => linesMatching(f, /process\.env/).map((l) => `${f}: ${l}`))).toEqual([
      'src/extension/host.ts: const { mode } = llmModeFromEnv(process.env);', // reads CHA_LLM_MODE only (config.ts)
      "src/extension/host.ts: const dir = process.env.CHA_CASSETTE_DIR || join(context().globalStorageUri.fsPath, 'cassettes');",
    ]);
    expect(code(LLM)).not.toMatch(/process\.env/); // the key comes from the caller (04 section 3.8)
    expect(code('src/extension/host.ts')).toMatch(/process\.env/); // positive control
  });

  it('T17 (SEC-05): the native views get plain strings, never a MarkdownString', () => {
    expect(EXTENSION.filter((f) => /MarkdownString/.test(code(f)))).toEqual([]);
  });

  it('TC-123 (FR-49, SEC-17): no setting is meant to hold a secret; cha.maxInputTokens is a prompt size, the one exemption', () => {
    const names = Object.keys((pkg.contributes?.configuration as { properties: Record<string, unknown> }).properties);
    expect(names.filter((n) => SECRET_SETTING.test(n) && n !== 'cha.maxInputTokens')).toEqual([]);
    expect(names).toContain('cha.maxInputTokens');
    expect(['cha.apiKey', 'cha.geminiApiKey', 'cha.authorSalt', 'cha.token', 'cha.gemini.password'].filter((n) => SECRET_SETTING.test(n))).toHaveLength(5);
  });
});

// CHA-78, CHA-89 (UC-06 3c, FR-29, FR-46; 04 sections 3.13.5 and 5.1.2): the manifest's menus against core's TRANSITIONS.
describe('pack and question menus (CHA-78, CHA-89)', () => {
  const menus = pkg.contributes?.menus as Record<string, { command: string; when: string }[]>;
  /** The regex a when-clause tests `key` against (no `/` inside: the when-clause lexer would end it there). */
  const whenRegex = (when: string, key: string) => new RegExp(new RegExp(`${key} =~ /([^/]*)/`).exec(when)![1]!);
  const TO: Record<string, string> = { 'cha.question.answer': 'answered', 'cha.question.escalate': 'escalated', 'cha.question.drop': 'dropped' };

  it.each(STATUSES)('a %s question offers exactly the transitions core allows from it', (s) => {
    const offered = menus['view/item/context']!.filter((m) => m.when.includes('view == cha.questions') && whenRegex(m.when, 'viewItem').test(`question.${s}`));
    expect(offered.map((m) => TO[m.command]).sort()).toEqual([...TRANSITIONS[s]].sort());
  });

  it('the question commands are hidden from the Command Palette (they need a tree element)', () => {
    expect(menus.commandPalette!.filter((m) => m.when === 'false').map((m) => m.command).sort()).toEqual(Object.keys(TO).sort());
  });

  it('Approve shows in the title of a Markdown file in a <repoKey>.packs folder only', () => {
    const [approve] = menus['editor/title']!.filter((m) => m.command === 'cha.pack.approve');
    expect(approve!.when).toContain('resourceExtname == .md');
    const re = whenRegex(approve!.when, 'resourceDirname');
    expect(re.test('C:\\Users\\u\\AppData\\Roaming\\Code\\User\\globalStorage\\cha-local.cha\\0123456789abcdef.packs')).toBe(true);
    expect(re.test('/home/u/.config/Code/User/globalStorage/cha-local.cha/0123456789abcdef.packs')).toBe(true);
    expect(re.test('C:\\repo\\docs')).toBe(false);
    expect(re.test('/home/u/0123456789abcdef.packs/sub')).toBe(false);
  });
});
