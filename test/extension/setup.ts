// The fetch guard inside the extension host (06 section 3.5; TC-98, TC-122, TC-128). The Mocha runner loads this file
// before any test file (.vscode-test.mjs, mocha.require) and awaits these hooks around the run. The tests and the bundled
// extension share the host's global realm, and llm.ts reads globalThis.fetch at each call, so every request CHA makes is
// recorded here and refused. Tests read the list through globalThis, never this module: on Windows the runner loads it
// with a lower-case drive letter, so an import from a test could load a second copy.
// ponytail: fetch only; the sandboxed webview and sockets opened without fetch are outside it (CSP string checks, 06 3.5).
const attempts: string[] = [];

export function mochaGlobalSetup(): void {
  (globalThis as { chaFetchAttempts?: string[] }).chaFetchAttempts = attempts;
  globalThis.fetch = (input: string | URL | Request) => {
    attempts.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    return Promise.reject(new Error('Network access is disabled in extension tests (fetch guard).'));
  };
}

export function mochaGlobalTeardown(): void {
  if (attempts.length > 0) throw new Error(`fetch was called in the extension host: ${attempts.join(', ')}`);
}
