// src/extension/protocol.ts (04 section 5.2 as amended by Week 3 E7): the closed webview message schemas (SEC-06, SEC-15),
// the AnswerView mapping (FR-24, FR-25, FR-41), the citation ref lookup and the working-tree path check (FR-42), plus the
// static halves of TC-112, TC-113 and TC-126 over the webview sources and the stylesheet.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AskResult } from '../../src/core/answer.js';
import type { Freshness, StoredFreshness } from '../../src/core/validator.js';
import { citationTarget, freshnessLabel, parseRef, toAnswerView, validate, workingTreePath } from '../../src/extension/protocol.js';

const reason = (m: unknown) => {
  const v = validate(m);
  return v.ok ? 'ok' : v.reason;
};

describe('validate: closed schemas for every webview message (SEC-06, W6, W7)', () => {
  it.each([
    { type: 'ready' },
    { type: 'ask', requestId: 'r1-0', question: 'Where?' },
    { type: 'cancel', requestId: 'r1-0' },
    { type: 'open', ref: 'q1c0k0' },
    { type: 'open', ref: 'q7l4' },
    { type: 'open', ref: 'q123456789c12k2' },
    { type: 'snapshot', text: 'x'.repeat(200_000), tagCounts: { button: 3 }, tabindexes: [0, -1] },
  ])('accepts %j', (m) => {
    expect(validate(m)).toEqual({ ok: true, msg: m });
  });

  it.each([
    [null], ['x'], [[]], [{}], [{ type: 1 }], [{ type: 'openCitation', ref: 'q1c0k0' }], [{ type: 'constructor' }],
    [{ type: '__proto__' }], [{ type: 'hasOwnProperty' }], [{ type: 'requestSnapshot' }], [Object.assign([], { type: 'ready' })],
  ])('refuses %j as unknown_type, logging the type as unknown', (m) => {
    expect(validate(m)).toEqual({ ok: false, type: 'unknown', reason: 'unknown_type' });
  });

  it.each<[unknown, string]>([
    [{ type: 'open', ref: 'q1c0k0', path: 'x' }, 'extra_field'],
    [{ type: 'ready', extra: 1 }, 'extra_field'],
    [{ type: 'open' }, 'missing_field'],
    [{ type: 'ask', requestId: 'r1' }, 'missing_field'],
    ...['../../outside.txt', '/etc/passwd', 'q1c0k0\u0000', 42, 'q1c0k10', 'Q1c0k0', '', 'q1c0k0 ', 'q0123456789l0', 'q1c123k0']
      .map((ref): [unknown, string] => [{ type: 'open', ref }, 'bad_ref']),
    ...['a'.repeat(65), 'a/b', '', 7].map((requestId): [unknown, string] => [{ type: 'cancel', requestId }, 'bad_requestId']),
    ...['', 'a'.repeat(2001), 42].map((question): [unknown, string] => [{ type: 'ask', requestId: 'r1', question }, 'bad_question']),
    [{ type: 'snapshot', text: 'x'.repeat(200_001), tagCounts: {}, tabindexes: [] }, 'bad_text'],
    [{ type: 'snapshot', text: '', tagCounts: { button: -1 }, tabindexes: [] }, 'bad_tagCounts'],
    [{ type: 'snapshot', text: '', tagCounts: { '<b>': 1 }, tabindexes: [] }, 'bad_tagCounts'],
    [{ type: 'snapshot', text: '', tagCounts: {}, tabindexes: [1.5] }, 'bad_tabindexes'],
  ])('refuses %j with %s, naming the allow-listed type', (m, why) => {
    expect(validate(m)).toEqual({ ok: false, type: (m as { type: string }).type, reason: why });
  });

  it('caps the question in code points only: checkQuestion stays the authority (K2)', () => {
    expect(reason({ type: 'ask', requestId: 'r1', question: '\u{1F600}'.repeat(2000) })).toBe('ok'); // 4,000 UTF-16 units
  });
});

const SHA = 'c0f8a085610f53b00d18154e2f88ba2d868a6dc3';
const RECHECKED = 'aa58181bdca53fecef5e2307aa52793e96b981d3';
const OWNER = 'src/main/java/org/fixture/owner/OwnerController.java';
const NOTICE = 'Citations are verified to exist at this commit, not to support the claim.';
const ANSWER: AskResult = {
  qa_id: 7, snapshot: { id: 1, sha: SHA }, refused: false,
  claims: [
    { text: 'First.', citations: [{ path: OWNER, start_line: 4, end_line: 6, verdict: 'ok', excerpt: ['a', 'b', 'c'] }] },
    { text: 'Second.', citations: [{ path: OWNER, start_line: 14, end_line: 14, verdict: 'ok', excerpt: ['d'] },
      { path: 'README.md', start_line: 1, end_line: 2, verdict: 'ok', excerpt: ['e', 'f'] }] },
  ],
  unsupported: [{ text: 'Third.', reasons: ['quote_not_in_span'] }], refusal: null, notice: NOTICE,
};
const REFUSAL: AskResult = {
  qa_id: 8, snapshot: { id: 1, sha: SHA }, refused: true, claims: [], unsupported: [], notice: NOTICE,
  refusal: { reason: 'model_not_found', message: `Not found in the codebase at commit ${SHA}.`, leads: ['README.md', 'a/B.java', 'c', 'd', 'e'] },
};

describe('toAnswerView (FR-24, FR-25, FR-41; D15)', () => {
  it('maps an answer: zero-based refs, path:start-end labels, a verdict in words, no refusal and no unanswered field', () => {
    const v = toAnswerView(ANSWER);
    expect(v).toEqual({
      qaId: 7, sha: SHA, refused: false, notice: NOTICE,
      claims: [
        { text: 'First.', citations: [{ ref: 'q7c0k0', label: `${OWNER}:4-6`, excerpt: ['a', 'b', 'c'], verdict: 'verified at c0f8a08' }] },
        { text: 'Second.', citations: [
          { ref: 'q7c1k0', label: `${OWNER}:14-14`, excerpt: ['d'], verdict: 'verified at c0f8a08' },
          { ref: 'q7c1k1', label: 'README.md:1-2', excerpt: ['e', 'f'], verdict: 'verified at c0f8a08' },
        ] },
      ],
      unsupported: [{ text: 'Third.', reasons: ['quote_not_in_span'] }],
    });
    expect(Object.keys(v)).not.toContain('unanswered');
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
    for (const c of v.claims.flatMap((x) => x.citations)) expect(validate({ type: 'open', ref: c.ref }).ok).toBe(true);
  });

  it('maps a refusal: its sentence and the leads as unverified paths, with no line numbers', () => {
    const v = toAnswerView(REFUSAL);
    expect(v.refusal).toEqual({ message: REFUSAL.refusal!.message, leads: REFUSAL.refusal!.leads.map((label, l) => ({ ref: `q8l${l}`, label })) });
    expect([v.refused, v.claims, v.unsupported]).toEqual([true, [], []]);
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
  });

  // CHA-88 (FR-41, FR-31, NFR-20; H2): the stored freshness of a recheck, in words, on a re-posted answer.
  const fresh: StoredFreshness = { checked_sha: RECHECKED, checked_at: 1, claims: [
    { status: 'moved', citations: [{ path: OWNER, start_line: 4, end_line: 6, status: 'moved', new_start: 9, new_end: 11 }] },
    { status: 'stale', citations: [{ path: OWNER, start_line: 14, end_line: 14, status: 'stale', reason: 'span_changed', occurrences: 2 },
      { path: 'README.md', start_line: 1, end_line: 2, status: 'valid' }] },
  ] };

  it('with a recheck: each citation gains its freshness in words and the view the recheck summary; nothing else changes', () => {
    const v = toAnswerView(ANSWER, fresh);
    expect(v.claims.flatMap((c) => c.citations.map((x) => x.freshness))).toEqual(['moved to 9-11 at aa58181', 'stale: span_changed at aa58181', 'valid at aa58181']);
    expect(v.recheck).toBe('Rechecked at commit aa58181: 1 of 3 citations stale, 1 moved.');
    const plainView = toAnswerView(ANSWER);
    expect({ ...v, recheck: undefined, claims: v.claims.map((c) => ({ ...c, citations: c.citations.map((x) => ({ ...x, freshness: undefined })) })) })
      .toEqual(plainView);
    expect(Object.keys(plainView)).not.toContain('recheck'); // with no recheck the view is exactly as before (H2)
    expect(plainView.claims.flatMap((c) => c.citations.map((x) => Object.keys(x)))).not.toContainEqual(expect.arrayContaining(['freshness']));
  });

  it.each<[Freshness, string]>([
    [{ status: 'valid' }, 'valid at aa58181'],
    [{ status: 'moved', new_start: 45, new_end: 83 }, 'moved to 45-83 at aa58181'],
    [{ status: 'stale', reason: 'span_changed', occurrences: 0 }, 'stale: span_changed at aa58181'],
    [{ status: 'stale', reason: 'file_moved', new_path: 'a/Tabbed.java' }, 'stale: file_moved (now a/Tabbed.java) at aa58181'],
    [{ status: 'stale', reason: 'file_deleted' }, 'stale: file_deleted at aa58181'],
  ])('freshnessLabel(%j) is %j (FR-41: in words, never colour alone)', (f, want) => {
    expect(freshnessLabel(f, 'aa58181')).toBe(want);
  });
});

describe('parseRef and citationTarget (FR-42, 04 section 3.13.4 step 2)', () => {
  it('parses both ref forms', () => {
    expect(parseRef('q12c3k2')).toEqual({ qaId: 12, claim: 3, citation: 2 });
    expect(parseRef('q7l4')).toEqual({ qaId: 7, lead: 4 });
    expect(parseRef('q7x4')).toBeUndefined();
  });

  // The c-th shown claim is the c-th ok validation entry: answer.ts drops the failed claims from the output in order.
  const cit = (path: string, start: number, end: number, quoteNorm: string) => ({ path, start, end, reason: 'ok', quoteNorm });
  const validation = [
    { claim: 0, ok: false, reason: 'schema_invalid', citations: [] },
    { claim: 1, ok: true, citations: [cit('A.java', 1, 2, 'A')] },
    { claim: 2, ok: true, citations: [cit('B.java', 3, 4, 'B'), cit('C.java', 5, 6, 'C')] },
  ];
  const shown = (path: string, start_line: number, end_line: number) => ({ path, start_line, end_line, verdict: 'ok', excerpt: [] });
  const output = { refused: false, claims: [{ text: 'a', citations: [shown('A.java', 1, 2)] },
    { text: 'b', citations: [shown('B.java', 3, 4), shown('C.java', 5, 6)] }], refusal: null };
  const refusal = { refused: true, claims: [], refusal: { leads: ['L0', 'L1', 'L2', 'L3', 'L4'] } };

  it('finds the shown citation with its stored quote, and a lead by its index', () => {
    expect(citationTarget(output, validation, { qaId: 1, claim: 0, citation: 0 })).toEqual({ path: 'A.java', start: 1, end: 2, quoteNorm: 'A' });
    expect(citationTarget(output, validation, { qaId: 1, claim: 1, citation: 1 })).toEqual({ path: 'C.java', start: 5, end: 6, quoteNorm: 'C' });
    expect(citationTarget(refusal, [], { qaId: 1, lead: 4 })).toEqual({ path: 'L4' });
  });

  it.each([
    ['c2k0 on an answer', output, validation, { qaId: 1, claim: 2, citation: 0 }],
    ['c0k5 on an answer', output, validation, { qaId: 1, claim: 0, citation: 5 }],
    ['l0 on an answer', output, validation, { qaId: 1, lead: 0 }],
    ['l5 on a refusal', refusal, [], { qaId: 1, lead: 5 }],
    ['c0k0 on a refusal whose claims were logged (model_not_found)', refusal, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['null output', null, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['claims not an array', { claims: 'x' }, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['a citation with a non-integer line', { claims: [{ citations: [{ path: 'A.java', start_line: '1', end_line: 2 }] }] }, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['a citation with an inverted range', { claims: [{ citations: [shown('A.java', 5, 2)] }] }, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['a citation starting at line 0', { claims: [{ citations: [shown('A.java', 0, 2)] }] }, validation, { qaId: 1, claim: 0, citation: 0 }],
    ['a lead that is not a string', { refusal: { leads: [42] } }, [], { qaId: 1, lead: 0 }],
    ['leads not an array', { refusal: { leads: 'L0' } }, [], { qaId: 1, lead: 0 }],
  ] as const)('is undefined, never a throw, for %s', (_, out, val, r) => {
    expect(citationTarget(out, val, r)).toBeUndefined();
  });

  it('keeps the shown citation without a quote when the validation entry is malformed (no drift check then)', () => {
    expect(citationTarget(output, 'nonsense', { qaId: 1, claim: 0, citation: 0 })).toEqual({ path: 'A.java', start: 1, end: 2 });
  });

  it('a moved citation (FR-42, CHA-88) opens its new range at the recheck commit; every other status keeps the stored range', () => {
    const f: StoredFreshness = { checked_sha: RECHECKED, checked_at: 1, claims: [
      { status: 'moved', citations: [{ path: 'A.java', start_line: 1, end_line: 2, status: 'moved', new_start: 6, new_end: 7 }] },
      { status: 'stale', citations: [{ path: 'B.java', start_line: 3, end_line: 4, status: 'stale', reason: 'file_moved', new_path: 'B2.java' },
        { path: 'C.java', start_line: 5, end_line: 6, status: 'valid' }] },
    ] };
    expect(citationTarget(output, validation, { qaId: 1, claim: 0, citation: 0 }, f)).toEqual({ path: 'A.java', start: 6, end: 7, quoteNorm: 'A', at: RECHECKED });
    expect(citationTarget(output, validation, { qaId: 1, claim: 1, citation: 0 }, f)).toEqual({ path: 'B.java', start: 3, end: 4, quoteNorm: 'B' });
    expect(citationTarget(output, validation, { qaId: 1, claim: 1, citation: 1 }, f)).toEqual({ path: 'C.java', start: 5, end: 6, quoteNorm: 'C' });
    expect(citationTarget(refusal, [], { qaId: 1, lead: 4 }, f)).toEqual({ path: 'L4' });
  });
});

describe('workingTreePath (FR-42 O4, K9: containment with realpath on both sides)', () => {
  let base: string;
  let root: string;
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), 'cha-wtp-'));
    root = join(base, 'repo');
    mkdirSync(join(root, 'a', 'dir'), { recursive: true });
    mkdirSync(join(base, 'outside'));
    writeFileSync(join(root, 'a', 'B.java'), 'class B {}\n');
    writeFileSync(join(base, 'outside', 'secret.txt'), 'outside\n');
    // A tracked folder replaced in the work tree by a link to a folder outside the root (an uncommitted change).
    symlinkSync(join(base, 'outside'), join(root, 'a', 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  });
  afterAll(() => rmSync(base, { recursive: true, force: true }));

  it('gives the absolute path of a regular file inside the root', () => {
    expect(workingTreePath(root, 'a/B.java')).toEqual({ abs: join(root, 'a', 'B.java') });
  });

  it.each(['../x', 'a/../../x', '/etc/passwd', 'C:/x', 'a\\b', 'a\0b', '', './a', 'a//B.java'])('refuses %j as unsafe_path', (p) => {
    expect(workingTreePath(root, p)).toEqual({ reject: 'unsafe_path' });
  });

  it('reports a missing file, a missing folder and a directory as missing', () => {
    for (const p of ['a/Missing.java', 'nope/B.java', 'a/B.java/x', 'a/dir']) expect(workingTreePath(root, p), p).toEqual({ missing: true });
  });

  it('refuses a path that resolves through a link (a junction on Windows) to outside the root', () => {
    expect(workingTreePath(root, 'a/link/secret.txt')).toEqual({ reject: 'outside_root' });
  });

  it('refuses a file symlink that points outside the root', (ctx) => {
    try {
      symlinkSync(join(base, 'outside', 'secret.txt'), join(root, 'a', 'File.java'), 'file');
    } catch {
      ctx.skip(); // Windows without the symlink privilege; the junction case above covers the check
    }
    expect(workingTreePath(root, 'a/File.java')).toEqual({ reject: 'outside_root' });
  });
});

// Static halves of TC-112, TC-113 and TC-126 (inspections, 06 section 3.5): the webview sources, the stylesheet and the
// single place the extension sets webview HTML.
const files = (dir: string, ext: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith(ext)).map((e) => join(e.parentPath, e.name).replaceAll('\\', '/')).sort();
const WEBVIEW = [...files('src/webview', '.ts'), ...files('media', '.css')];
const EXTENSION = files('src/extension', '.ts');
const read = (f: string) => readFileSync(f, 'utf8');

describe('webview inspections (TC-112, TC-113, TC-126 static parts; SEC-15, NFR-20)', () => {
  it('scans the Ask view script and its stylesheet', () => {
    expect(WEBVIEW).toEqual(expect.arrayContaining(['src/webview/ask.ts', 'media/ask.css']));
  });

  const UNSAFE = /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|setAttribute\(\s*['"]on|tabIndex\s*=|['"]tabindex['"]|role=/;
  it.each(WEBVIEW)('%s writes no HTML, evaluates no code, sets no handler attribute, tabindex or role', (f) => {
    expect(read(f)).not.toMatch(UNSAFE);
  });

  it('positive control: the scan flags each form', () => {
    for (const s of ['x.innerHTML = t', 'x.outerHTML', "x.insertAdjacentHTML('beforeend', t)", 'document.write(t)', 'eval(t)',
      "new Function('x')", "x.setAttribute('onclick', t)", 'x.tabIndex = 1', "x.setAttribute('tabindex', '1')", '<p role="x">']) {
      expect(s).toMatch(UNSAFE);
    }
  });

  it('src/extension sets webview HTML in exactly one place, from a CSP that starts with default-src none and allows no inline code', () => {
    const sites = EXTENSION.flatMap((f) => (read(f).match(/\.html\s*=(?!=)/g) ?? []).map(() => f));
    expect(sites).toEqual(['src/extension/askView.ts']);
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(read('src/extension/askView.ts'))?.[1];
    expect(csp).toMatch(/^default-src 'none'; /);
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|img-src|connect-src|font-src|\*/);
  });

  it('media/*.css uses only VS Code theme variables for colours (TC-126: light, dark and high contrast)', () => {
    for (const f of files('media', '.css')) {
      const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|outline:\s*none|outline:\s*0/);
      const values = [...css.matchAll(/(?:^|[;{\s])(color|background|background-color|border-color|outline-color)\s*:\s*([^;}]+)/g)];
      expect(values.length, f).toBeGreaterThan(0);
      for (const [, prop, value] of values) {
        expect(value!.trim(), `${f} ${prop}`).toMatch(/^(var\(--vscode-[\w-]+(, *(var\(--vscode-[\w-]+\)|transparent))?\)|transparent|inherit|none|currentColor)$/);
      }
    }
  });

  // The scan above bans removing the outline; this checks that a visible focus indicator exists (CHA-86).
  it('media/ask.css shows focus: a :focus-visible outline in the theme focus colour (TC-126, NFR-20)', () => {
    expect(read('media/ask.css')).toMatch(/:focus-visible\s*\{[^}]*outline:\s*\d+px solid var\(--vscode-focusBorder\)/);
  });
});
