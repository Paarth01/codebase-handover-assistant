import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

interface Manifest {
  activationEvents?: string[];
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Manifest;
const deps = { ...pkg.dependencies, ...pkg.devDependencies };

describe('repository rules (TC-92 for NFR-08; static part of TC-108)', () => {
  // The committed lockfile itself is enforced by `npm ci`, which refuses to run without one.
  it('pins every dependency exactly and holds TypeScript on 6.0.x', () => {
    expect(Object.entries(deps).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v))).toEqual([]);
    expect(deps.typescript).toMatch(/^6\.0\./);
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
