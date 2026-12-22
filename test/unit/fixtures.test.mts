import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Recorded HEAD SHAs (06 section 3.1). If one changes, the fixture builder changed: update it deliberately.
const HEADS = {
  history: 'af0eade17a4cfabd51b19075c25cc8045a2dda68',
  content: 'd2fface777a18aa4776d41fb090d10659db9b269', // P; commit 1 (ecde2e6300c21b50e94d7a102231870ae5c7a1bf) is unchanged
  'repo-config': 'bf4facd17912bdc4eaa0658408ba2464f60e4129',
};

describe('fixture repositories are deterministic (07 CHA-08)', () => {
  it.each(Object.entries(HEADS))('%s HEAD equals the recorded SHA', (name, sha) => {
    const head = execFileSync('git', ['-C', join('.fixtures', name), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    expect(head).toBe(sha);
  });
});
