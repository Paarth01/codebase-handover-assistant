import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEADS } from '../fixtures/heads.mjs';

// The recorded HEADs (test/fixtures/heads.mts): a direct run must plant byte-identical secrets.
// docs/DEVELOPMENT.md "Developing" runs the builder with plain node (type stripping) on a fresh checkout, where out/ does not
// exist. A scratch cwd has no out/ either, and keeps the build away from the shared .fixtures/.
describe('fixture builder runs directly (docs/DEVELOPMENT.md Developing)', () => {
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
