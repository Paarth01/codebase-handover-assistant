import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTENT_COMMIT_1, HEADS } from '../fixtures/heads.mjs';

// Recorded HEAD SHAs (06 section 3.1), kept in test/fixtures/heads.mts. If one changes, the fixture builder changed.
describe('fixture repositories are deterministic (07 CHA-08)', () => {
  it.each(Object.entries(HEADS))('%s HEAD equals the recorded SHA', (name, sha) => {
    const head = execFileSync('git', ['-C', join('.fixtures', name), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    expect(head).toBe(sha);
  });

  it('content commit 1 is unchanged (tests that pin it rely on that)', () => {
    expect(execFileSync('git', ['-C', join('.fixtures', 'content'), 'rev-parse', 'HEAD~1'], { encoding: 'utf8' }).trim()).toBe(CONTENT_COMMIT_1);
  });
});
