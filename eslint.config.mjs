// ESLint flat config (04 sections 2.3 and 8.3, ADR-017).
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// Import boundaries of 04 section 2.3. `dynamic` is a regex for import() calls, which no-restricted-imports
// does not check but which the project uses for lazy loading (NFR-16).
const BANS = {
  vscode: { message: 'Only src/extension/ may import vscode (C-19).', paths: ['vscode'], dynamic: '^vscode$' },
  genai: { message: 'Only src/core/llm.ts may import @google/genai (NFR-06).', patterns: ['@google/genai', '@google/genai/*'], dynamic: '^@google.genai' },
  childProcess: { message: 'Only src/core/git.ts may spawn processes (SEC-07).', paths: ['node:child_process', 'child_process'], dynamic: '^(node:)?child_process$' },
  sqlite: { message: 'Only src/core/store.ts may import node:sqlite (C-17).', paths: ['node:sqlite'], dynamic: '^node:sqlite$' },
  secretlint: { message: 'Only src/core/redact.ts may import secretlint (SEC-03).', patterns: ['@secretlint/*', 'secretlint'], dynamic: '^(@secretlint.|secretlint$)' },
};
// ESLint replaces a rule's options per matching block instead of merging them, so each exempt file
// gets the full list minus its own allowance.
function ban(...allowed) {
  const kept = Object.entries(BANS).filter(([key]) => !allowed.includes(key)).map(([, b]) => b);
  return {
    'no-restricted-imports': ['error', {
      paths: kept.flatMap((b) => (b.paths ?? []).map((name) => ({ name, message: b.message }))),
      patterns: kept.filter((b) => b.patterns).map((b) => ({ group: b.patterns, message: b.message })),
    }],
    'no-restricted-syntax': ['error', ...kept.map((b) => ({ selector: `ImportExpression[source.value=/${b.dynamic}/]`, message: b.message }))],
  };
}

export default defineConfig(
  { ignores: ['dist/', 'out/', 'coverage/', 'media/ask.js', '.fixtures/', '.vscode-test/'] },
  tseslint.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
  {
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  { files: ['src/**/*.ts', 'eval/**/*.ts'], rules: ban() },
  { files: ['src/extension/**/*.ts'], rules: ban('vscode') },
  { files: ['src/core/llm.ts'], rules: ban('genai') },
  { files: ['src/core/git.ts'], rules: ban('childProcess') },
  { files: ['src/core/store.ts'], rules: ban('sqlite') },
  { files: ['src/core/redact.ts'], rules: ban('secretlint') },
  { files: ['**/*.mjs', 'vitest.config.mts'], extends: [tseslint.configs.disableTypeChecked] },
);
