import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The recorded HEADs of fixtures.test.mts: a direct run must plant byte-identical secrets.
const HEADS = {
  history: 'af0eade17a4cfabd51b19075c25cc8045a2dda68',
  content: 'd2fface777a18aa4776d41fb090d10659db9b269',
  'repo-config': 'bf4facd17912bdc4eaa0658408ba2464f60e4129',
};

// README "Developing" runs the builder with plain node (type stripping) on a fresh checkout, where out/ does not
// exist. A scratch cwd has no out/ either, and keeps the build away from the shared .fixtures/.
describe('fixture builder runs directly (README Developing)', () => {
  it('builds with plain node and no out/, giving the recorded HEADs', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'cha-build-'));
    try {
      const stdout = execFileSync(process.execPath, [resolve('test/fixtures/build.mts')], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      expect(JSON.parse(stdout)).toEqual(HEADS);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
