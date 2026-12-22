// @vscode/test-cli configuration (04 section 8.1; 06 section 2.2).
import { rmSync } from 'node:fs';
import { defineConfig } from '@vscode/test-cli';

// 06 section 2.2: every run starts with an empty CHA storage folder. test-electron reuses
// .vscode-test/user-data between runs, and --profile-temp does not isolate extension global storage.
rmSync('.vscode-test/user-data/User/globalStorage/cha-local.cha', { recursive: true, force: true });

// W0 check (CHA-72): does an environment variable set in the test runner reach the
// Extension Development Host? The smoke test asserts it from inside the host.
process.env.CHA_LLM_MODE ??= 'replay';

export default defineConfig({
  files: 'out/test/extension/**/*.test.js',
  version: '1.151.1', // pinned, never 'stable' (NFR-05, TC-93)
  workspaceFolder: '.fixtures/history',
  launchArgs: ['--disable-extensions', '--profile-temp', '--disable-workspace-trust'],
  mocha: { ui: 'bdd', timeout: 60_000 },
});
