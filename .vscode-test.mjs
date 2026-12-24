// @vscode/test-cli configuration (04 section 8.1; 06 section 2.2; Week 3 E4). `npx vscode-test --label content` runs one.
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from '@vscode/test-cli';

// Replay only, with no key and no salt in the host (04 section 3.8.1; E3, E11): the cassettes come from the pretest
// recorder (test/extension/record.mts). test-electron merges this over process.env; Node drops the undefined values.
const env = { CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: resolve('.fixtures/ext/cassettes'), GEMINI_API_KEY: undefined, CHA_SALT: undefined };

const BUILTINS_THAT_FETCH = ['GitHub.copilot-chat', 'TypeScriptTeam.jsts-chat-features', 'vscode.typescript-language-features',
  'vscode.github-authentication'];

/**
 * One configuration per fixture workspace, with its own user data, so its CHA storage starts empty (06 section 2.2;
 * --profile-temp does not isolate extension global storage). The smoke test runs first in each (TC-108).
 */
function run(label) {
  const userData = resolve(`.vscode-test/user-data-${label}`);
  rmSync(join(userData, 'User/globalStorage/cha-local.cha'), { recursive: true, force: true });
  return {
    label,
    files: ['out/test/extension/smoke.test.js', `out/test/extension/${label}/**/*.test.js`],
    version: '1.151.1', // pinned, never 'stable' (NFR-05, TC-93)
    workspaceFolder: `.fixtures/${label}`,
    env,
    // The built-in extensions with an experiment client call fetch from the shared extension host, which the fetch guard
    // would count (seen on 1.151.1). --disable-extensions would not stop them (built-ins stay on) and makes VS Code ignore
    // --disable-extension; the test profile has no installed extension. ponytail: a VS Code bump that adds another one
    // fails the run with its URL; disable it here. --password-store=basic: SecretStorage on a Linux runner with no keyring
    // (fake keys only; E11).
    launchArgs: [...BUILTINS_THAT_FETCH.map((id) => `--disable-extension=${id}`), '--profile-temp', '--disable-workspace-trust',
      `--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--password-store=basic'] : [])],
    // The runner require()s these as given, so the path is absolute; setup.js holds the fetch guard.
    mocha: { ui: 'bdd', timeout: 60_000, require: [resolve('out/test/extension/setup.js')] },
  };
}

// history first (smoke, Knowledge Risk), then content (Index, Ask, citations).
export default defineConfig([run('history'), run('content')]);
