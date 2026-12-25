// The one recorded copy of the fixture HEAD SHAs (06 section 3.1; Week 2 D2). Every test imports them from here.
// If one changes, the fixture builder changed: update it here deliberately, together with the counts it moves.
export const HEADS = {
  history: 'af0eade17a4cfabd51b19075c25cc8045a2dda68',
  content: 'c0f8a085610f53b00d18154e2f88ba2d868a6dc3', // P
  'repo-config': 'bf4facd17912bdc4eaa0658408ba2464f60e4129',
};

/** The content fixture's commit 1 (OwnerController.java alone). Unchanged when P moves. */
export const CONTENT_COMMIT_1 = 'ecde2e6300c21b50e94d7a102231870ae5c7a1bf';

/** The freshness commits P+1 to P+6 on the content fixture's branch `fresh` (06 section 3.3; FR-31). HEAD stays P. */
export const FRESH = [
  '08c6335fbd1c737c0f3b32c7bdca500b032b2be0', 'cef9064937f6ee648b9945af443db5260e22fc6e', 'd0a4b64c57606d7cc4da88a25b5661e6d0f955a8',
  '633a2f87b8172d4209f1b71d03a46e2a48632e52', '9fe2c810f9ed0fb357b4e94a7b63536ee10cfcbf', 'aa58181bdca53fecef5e2307aa52793e96b981d3',
] as const;
