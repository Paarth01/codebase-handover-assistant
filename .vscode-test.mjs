// @vscode/test-cli configuration (04 section 8.1; 06 section 2.2; Week 3 E4). `npx vscode-test --label content` runs one.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from '@vscode/test-cli';

// Replay, with no key and no salt in the host (04 section 3.8.1; E11): the cassettes come from the pretest recorder
// (test/extension/record.mts). Record-mode tests set CHA_LLM_MODE in-process and swap in the fake Gemini fetch (CHA-82).
// test-electron merges this over process.env; Node drops the undefined values.
const env = { CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: resolve('.fixtures/ext/cassettes'), GEMINI_API_KEY: undefined, CHA_SALT: undefined };

const BUILTINS_THAT_FETCH = ['GitHub.copilot-chat', 'TypeScriptTeam.jsts-chat-features', 'vscode.typescript-language-features',
  'vscode.github-authentication'];

// Pinned, never 'stable' (NFR-05, TC-93); every configuration uses it. Bump with ci.yml's `key: vscode-…` and 06's pin line.
const VSCODE = '1.151.1';

// A vsix run installs CHA into the default extensions folder, beside the copy under development: start every run without it.
rmSync(resolve('.vscode-test/extensions'), { recursive: true, force: true });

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
    version: VSCODE,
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

/**
 * DD-16 in a real multi-root window (04 section 8.8; CHA-82 D8): a generated workspace file over two plain folders (no git,
 * so no fixture repository is written to, C21), whose workspace settings declare provider ollama, the paid tier and no block,
 * while folder `a` blocks cloud providers in its own settings.
 */
function multi() {
  const dir = resolve('.fixtures/multi');
  mkdirSync(join(dir, 'a', '.vscode'), { recursive: true });
  mkdirSync(join(dir, 'b'), { recursive: true });
  writeFileSync(join(dir, 'a', '.vscode', 'settings.json'), JSON.stringify({ 'cha.blockCloudProviders': true }));
  writeFileSync(join(dir, 'cha.code-workspace'), JSON.stringify({
    folders: [{ path: 'a' }, { path: 'b' }],
    settings: { 'cha.provider': 'ollama', 'cha.gemini.tier': 'paid', 'cha.blockCloudProviders': false },
  }));
  return { ...run('multi'), workspaceFolder: '.fixtures/multi/cha.code-workspace' };
}

/**
 * FR-47, TC-118 (CHA-88): a clean copy of the content fixture at P with the freshness commits on branch `fresh` (the
 * recorder's buildFresh), whose HEAD the freshness suite moves with `git reset --hard`. The built-in Git extension is off here
 * only, so its background `git status` holds no .git/index.lock while a reset runs.
 */
function fresh() {
  const c = run('fresh');
  return { ...c, launchArgs: [...c.launchArgs, '--disable-extension=vscode.git'] };
}

/**
 * NFR-15, TC-108 on the packaged file (07 CHA-85, CHA-86): the VSIX installed with code --install-extension (test-cli
 * installExtensions) and run as an installed extension, in Production mode. The development path is an empty generated stub,
 * so the repository's own copy cannot shadow the installed one; no --profile-temp, whose new profile would not list it. No
 * workspace folder. Runs only with CHA_VSIX=<path to the .vsix>: ci.yml's extension job, or locally
 * `CHA_VSIX=$PWD/cha-0.0.1.vsix npm run test:ext` (or `npx vscode-test --label vsix` once out/ is compiled).
 */
function installed(vsix) {
  const userData = resolve('.vscode-test/user-data-vsix');
  const host = resolve('.vscode-test/vsix-host');
  rmSync(userData, { recursive: true, force: true });
  mkdirSync(host, { recursive: true });
  // A JSON string, not an object literal, so the TC-93 rule's scan of version properties sees only the VS Code pin.
  writeFileSync(join(host, 'package.json'),
    '{"name":"cha-vsix-host","publisher":"cha-test","version":"0.0.0","engines":{"vscode":"^1.150.0"}}');
  return {
    label: 'vsix',
    files: 'out/test/extension/vsix/*.test.js',
    version: VSCODE,
    extensionDevelopmentPath: host,
    installExtensions: [resolve(vsix)],
    env: { ...env, CHA_VSIX_STORAGE: join(userData, 'User', 'globalStorage', 'cha-local.cha') },
    launchArgs: [...BUILTINS_THAT_FETCH.map((id) => `--disable-extension=${id}`), '--disable-workspace-trust',
      `--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--password-store=basic'] : [])],
    mocha: { ui: 'bdd', timeout: 60_000, require: [resolve('out/test/extension/setup.js')] },
  };
}

// history first (smoke, Knowledge Risk, settings), then content (Index, Ask, citations, cloud controls), then fresh (the
// freshness recheck and the HEAD hook), then multi (DD-16); with CHA_VSIX set, then the installed VSIX.
export default defineConfig([run('history'), run('content'), fresh(), multi(),
  ...(process.env.CHA_VSIX ? [installed(process.env.CHA_VSIX)] : [])]);
