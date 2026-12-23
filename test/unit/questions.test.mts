// CHA-32 question-set schema test (05 section 3.5; Week 2 D22). Every committed eval/questions/*.jsonl passes the JSON
// Schema in eval/questions/question.schema.json (Ajv) plus the rules a schema cannot state. The inline samples below make
// every rule fail once, so the test is not vacuous while only the fixture set exists. Gold spans against the code are
// checked by `cha eval` itself before any model call (checkSpans), on an index of the set's repository at its SHA.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';
import { HEADS } from '../fixtures/heads.mjs';

const DIR = 'eval/questions';
const validate = new Ajv({ allErrors: true }).compile(JSON.parse(readFileSync(join(DIR, 'question.schema.json'), 'utf8')) as object);
const FILE_NAME = /^(fixture|dev|eval|peer_a|peer_b|peer_c|control|sweqa|dcb|carddemo)_v[1-9]\d*\.jsonl$/;
const MAX_SPAN = 40; // 05 section 3.3 (proposed; D22): gold spans are tighter than the validator's 60
const DEV_MIX = { locate: 8, trace: 6, explain: 7, impact: 4, ownership: 0, unanswerable: 5 }; // 05 section 3.8

interface Span { path: string; start_line: number; end_line: number }
interface Row {
  id: string; set: string; repo_url: string; sha: string; type: keyof typeof DEV_MIX; question: string; answer_path: string;
  gold_facts?: string[]; key_facts?: number[]; evidence?: Span[]; alt_evidence?: Span[];
}

/** Every rule of 05 section 3.5 (and D22) that one question file breaks: the schema per line, then the cross-line rules. */
function problems(name: string, rows: unknown[]): string[] {
  const out: string[] = [];
  const prefix = FILE_NAME.exec(name)?.[1];
  if (prefix === undefined) out.push(`${name}: the file name must be <set>_v<N>.jsonl`);
  const valid: Row[] = [];
  rows.forEach((raw, i) => {
    const at = `${name}:${i + 1}`;
    if (!validate(raw)) {
      out.push(...validate.errors!.map((e) => `${at}: ${e.instancePath || '/'} ${e.message ?? ''}`));
      return;
    }
    const r = raw as Row;
    valid.push(r);
    if (prefix !== undefined && r.set !== prefix) out.push(`${at}: set ${r.set} differs from the file name`);
    for (const k of r.key_facts ?? []) if (k >= (r.gold_facts?.length ?? 0)) out.push(`${at}: key_facts index ${k} has no gold fact`);
    for (const s of [...(r.evidence ?? []), ...(r.alt_evidence ?? [])]) {
      if (s.end_line < s.start_line) out.push(`${at}: span ${s.path}:${s.start_line}-${s.end_line} ends before it starts`);
      else if (s.end_line - s.start_line + 1 > MAX_SPAN) out.push(`${at}: span ${s.path}:${s.start_line}-${s.end_line} is over ${MAX_SPAN} lines`);
    }
  });
  const twice = (key: 'id' | 'question') => valid.map((r) => r[key]).filter((v, i, all) => all.indexOf(v) !== i);
  for (const id of twice('id')) out.push(`${name}: duplicate id ${id}`);
  for (const q of twice('question')) out.push(`${name}: duplicate question text ${JSON.stringify(q)} (qa_log rows join on it, D20)`);
  if (prefix !== 'sweqa' && prefix !== 'dcb' && new Set(valid.map((r) => `${r.repo_url} ${r.sha}`)).size > 1) {
    out.push(`${name}: every line needs the same repo_url and sha`);
  }
  if (prefix === 'fixture') {
    for (const r of valid) if (r.sha !== HEADS.content) out.push(`${name}: ${r.id}: sha must be the content fixture HEAD ${HEADS.content}`);
  }
  if (name === 'dev_v1.jsonl') {
    // 05 section 3.8: 30 rows, all through cha ask; CHA-09's draft of 15 already holds at least 3 unanswerable.
    const count = (t: string) => valid.filter((r) => r.type === t).length;
    if (rows.length > 30) out.push(`${name}: ${rows.length} rows, at most 30`);
    if (valid.some((r) => r.answer_path !== 'ask')) out.push(`${name}: every dev question goes through cha ask (answer_path ask)`);
    if (rows.length === 30) {
      const mix = Object.fromEntries(Object.keys(DEV_MIX).map((t) => [t, count(t)]));
      if (JSON.stringify(mix) !== JSON.stringify(DEV_MIX)) out.push(`${name}: type mix ${JSON.stringify(mix)}, expected ${JSON.stringify(DEV_MIX)}`);
    } else if (count('unanswerable') < 3) {
      out.push(`${name}: a draft needs at least 3 unanswerable questions`);
    }
  }
  return out;
}

const committed = readdirSync(DIR).filter((f) => f.endsWith('.jsonl')).sort();
const rowsOf = (file: string) => readFileSync(join(DIR, file), 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as unknown);

describe('committed question sets (05 section 3.5)', () => {
  it('include the fixture set', () => {
    expect(committed).toContain('fixture_v1.jsonl');
  });

  it.each(committed)('%s passes the schema and the cross-line rules', (file) => {
    expect(problems(file, rowsOf(file))).toEqual([]);
  });

  it('use every id once across all files', () => {
    const ids = committed.flatMap((f) => rowsOf(f).map((r) => (r as Row).id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

describe('every rule fails on an inline sample', () => {
  const SHA = 'a'.repeat(40);
  // Placeholder text in the shape of 05's example line: not a real question about any repository.
  const FX = {
    schema_version: 1, id: 'fx-90', set: 'fixture', repo_url: 'fixture:content', sha: HEADS.content, type: 'locate',
    question: 'Where is <entity> validated?', answerable: true, answer_path: 'ask', gold_answer: '<1-4 sentences>',
    gold_facts: ['<fact 1>', '<fact 2>'], key_facts: [0], evidence: [{ path: 'src/A.java', start_line: 3, end_line: 42 }], alt_evidence: [],
    source: 'hand', from_commit: null, author: 'Q1', verified_by: 'Q1', verification: 'self_checked',
  };
  const without = (o: object, ...keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  const DEV = { ...FX, id: 'dev-90', set: 'dev', repo_url: 'https://example.invalid/owner/repo', sha: SHA };
  const UNANSWERABLE = {
    ...without(DEV, 'gold_facts', 'key_facts'), id: 'dev-91', type: 'unanswerable', question: 'Where is <missing feature> configured?',
    answerable: false, gold_answer: `Not in the code at ${SHA}.`, evidence: [], search_terms: ['a', 'b', 'c', 'd', 'e'],
  };
  const EVAL = { ...DEV, id: 'eval-90', set: 'eval', module: 'src/module', difficulty: 2, verified_by: 'V1', verification: 'agreed' };
  /** Sets of n distinct dev rows with the given type counts. */
  const devRows = (mix: Partial<Record<keyof typeof DEV_MIX, number>>) => Object.entries(mix).flatMap(([type, n]) =>
    Array.from({ length: n }, () => (type === 'unanswerable' ? { ...UNANSWERABLE } : { ...DEV, type }))).map((r, i) => ({ ...r, id: `dev-${i}`, question: `Question ${i}?` }));

  it('the valid samples pass, and so do a full dev set with the 05 section 3.8 mix and a draft of 15', () => {
    expect(problems('fixture_v1.jsonl', [FX])).toEqual([]);
    expect(problems('dev_v1.jsonl', [DEV, UNANSWERABLE, { ...UNANSWERABLE, id: 'dev-92', question: 'Q2?' }, { ...UNANSWERABLE, id: 'dev-93', question: 'Q3?' }])).toEqual([]);
    expect(problems('eval_v1.jsonl', [EVAL])).toEqual([]);
    expect(problems('dev_v1.jsonl', devRows(DEV_MIX))).toEqual([]);
    expect(problems('dev_v1.jsonl', devRows({ locate: 12, unanswerable: 3 }))).toEqual([]);
  });

  it.each([
    ['a missing required field', 'fixture_v1.jsonl', [without(FX, 'gold_answer')], "must have required property 'gold_answer'"],
    ['schema_version 2', 'fixture_v1.jsonl', [{ ...FX, schema_version: 2 }], '/schema_version must be equal to constant'],
    ['a field outside the schema', 'fixture_v1.jsonl', [{ ...FX, owner: 'x' }], 'must NOT have additional properties'],
    ['a short sha', 'fixture_v1.jsonl', [{ ...FX, sha: 'abc' }], '/sha must match pattern'],
    ['a type outside the enum', 'fixture_v1.jsonl', [{ ...FX, type: 'guess' }], '/type must be equal to one of the allowed values'],
    ['a 2,001-character question', 'fixture_v1.jsonl', [{ ...FX, question: 'q'.repeat(2_001) }], '/question must NOT have more than 2000 characters'],
    ['a blank question', 'fixture_v1.jsonl', [{ ...FX, question: '   ' }], '/question must match pattern'],
    ['answerable true for type unanswerable', 'dev_v1.jsonl', [{ ...UNANSWERABLE, answerable: true }], '/answerable must be equal to constant'],
    ['answerable false for type locate', 'fixture_v1.jsonl', [{ ...FX, answerable: false }], '/answerable must be equal to constant'],
    ['an answerable ask question with no evidence', 'fixture_v1.jsonl', [without(FX, 'evidence')], "must have required property 'evidence'"],
    ['an answerable ask question with empty evidence', 'fixture_v1.jsonl', [{ ...FX, evidence: [] }], '/evidence must NOT have fewer than 1 items'],
    ['an answerable ask question with no key_facts', 'fixture_v1.jsonl', [without(FX, 'key_facts')], "must have required property 'key_facts'"],
    ['six gold facts', 'fixture_v1.jsonl', [{ ...FX, gold_facts: ['a', 'b', 'c', 'd', 'e', 'f'] }], '/gold_facts must NOT have more than 5 items'],
    ['empty key_facts', 'fixture_v1.jsonl', [{ ...FX, key_facts: [] }], '/key_facts must NOT have fewer than 1 items'],
    ['a key_facts index with no fact', 'fixture_v1.jsonl', [{ ...FX, key_facts: [2] }], 'key_facts index 2 has no gold fact'],
    ['an unanswerable question with 4 search terms', 'dev_v1.jsonl', [{ ...UNANSWERABLE, search_terms: ['a', 'b', 'c', 'd'] }], '/search_terms must NOT have fewer than 5 items'],
    ['an unanswerable question with no search terms', 'dev_v1.jsonl', [without(UNANSWERABLE, 'search_terms')], "must have required property 'search_terms'"],
    ['an unanswerable question with evidence', 'dev_v1.jsonl', [{ ...UNANSWERABLE, evidence: FX.evidence }], '/evidence must NOT have more than 0 items'],
    ['a span starting at line 0', 'fixture_v1.jsonl', [{ ...FX, evidence: [{ path: 'A.java', start_line: 0, end_line: 2 }] }], '/evidence/0/start_line must be >= 1'],
    ['a span ending before it starts', 'fixture_v1.jsonl', [{ ...FX, alt_evidence: [{ path: 'A.java', start_line: 5, end_line: 4 }] }], 'ends before it starts'],
    ['a 41-line gold span (D22)', 'fixture_v1.jsonl', [{ ...FX, evidence: [{ path: 'A.java', start_line: 3, end_line: 43 }] }], 'is over 40 lines'],
    ['a name for a role code', 'fixture_v1.jsonl', [{ ...FX, author: 'Alice' }], '/author must match pattern'],
    ['verification outside the enum', 'fixture_v1.jsonl', [{ ...FX, verification: 'done' }], '/verification must be equal to one of the allowed values'],
    ['self_checked on the evaluation set (D22)', 'eval_v1.jsonl', [{ ...EVAL, verification: 'self_checked' }], '/set must be equal to one of the allowed values'],
    ['an evaluation question with no module', 'eval_v1.jsonl', [without(EVAL, 'module')], "must have required property 'module'"],
    ['an evaluation question with no difficulty', 'eval_v1.jsonl', [without(EVAL, 'difficulty')], "must have required property 'difficulty'"],
    ['difficulty 4', 'eval_v1.jsonl', [{ ...EVAL, difficulty: 4 }], '/difficulty must be <= 3'],
    ['a recent_commit source with no commit', 'dev_v1.jsonl', [{ ...DEV, source: 'recent_commit' }], '/from_commit must be string'],
    ['fixture:content outside the fixture set', 'dev_v1.jsonl', [{ ...DEV, repo_url: 'fixture:content' }], '/repo_url must match pattern'],
    ['an http:// repository', 'dev_v1.jsonl', [{ ...DEV, repo_url: 'http://example.invalid/r' }], '/repo_url must match pattern'],
    ['a fixture question on another repository', 'fixture_v1.jsonl', [{ ...FX, repo_url: 'https://example.invalid/r' }], '/repo_url must be equal to constant'],
    ['a fixture question at another SHA', 'fixture_v1.jsonl', [{ ...FX, sha: SHA }], 'must be the content fixture HEAD'],
    ['a set that differs from the file name', 'eval_v1.jsonl', [DEV], 'set dev differs from the file name'],
    ['a file name outside <set>_v<N>.jsonl', 'dev.jsonl', [DEV], 'the file name must be'],
    ['a duplicate id', 'dev_v1.jsonl', [DEV, { ...DEV, question: 'Other?' }], 'duplicate id dev-90'],
    ['a duplicate question text', 'dev_v1.jsonl', [DEV, { ...DEV, id: 'dev-92' }], 'duplicate question text'],
    ['two SHAs in one file', 'dev_v1.jsonl', [DEV, { ...DEV, id: 'dev-92', question: 'Other?', sha: 'b'.repeat(40) }], 'the same repo_url and sha'],
    ['a dev question on the risk path', 'dev_v1.jsonl', [{ ...DEV, answer_path: 'risk' }], 'goes through cha ask'],
    ['a dev draft with 2 unanswerable questions', 'dev_v1.jsonl', devRows({ locate: 13, unanswerable: 2 }), 'at least 3 unanswerable'],
    ['30 dev questions off the 05 section 3.8 mix', 'dev_v1.jsonl', devRows({ ...DEV_MIX, impact: 5, unanswerable: 4 }), 'type mix'],
    ['31 dev questions', 'dev_v1.jsonl', devRows({ ...DEV_MIX, locate: 9 }), '31 rows, at most 30'],
  ])('refuses %s', (_, name, rows, rule) => {
    expect(problems(name, rows)).toEqual(expect.arrayContaining([expect.stringContaining(rule)]));
  });
});

describe('eval-live.yml runs only the sets 06 section 5.2 allows on a hosted runner', () => {
  const WORKFLOW = readFileSync('.github/workflows/eval-live.yml', 'utf8');
  const CHECK = /node -e '([^']*)' "\$Q"/.exec(WORKFLOW)?.[1] ?? '';
  const PETCLINIC = 'https://github.com/spring-projects/spring-petclinic';
  /** Runs the workflow's own check on eval/questions/<name> in a temporary folder: its GITHUB_OUTPUT on success, else undefined. */
  function check(name: string, rows: object[]): string | undefined {
    const root = mkdtempSync(join(tmpdir(), 'cha-live-'));
    try {
      mkdirSync(join(root, 'eval', 'questions'), { recursive: true });
      writeFileSync(join(root, 'eval', 'questions', name), rows.map((r) => JSON.stringify(r)).join('\n'));
      const output = join(root, 'output.txt');
      writeFileSync(output, '');
      const r = spawnSync(process.execPath, ['-e', CHECK, `eval/questions/${name}`], { cwd: root, env: { ...process.env, GITHUB_OUTPUT: output } });
      return r.status === 0 ? readFileSync(output, 'utf8') : undefined;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const row = (o: object = {}) => ({ id: 'dev-1', set: 'dev', repo_url: PETCLINIC, sha: 'a'.repeat(40), ...o });

  it('passes the development set on PetClinic and the evaluation set on a 05 section 2.1 repository, giving the URL and SHA', () => {
    expect(check('dev_v1.jsonl', [row(), row({ id: 'dev-2' })])).toBe(`url=${PETCLINIC}\nsha=${'a'.repeat(40)}\n`);
    expect(check('eval_v1.jsonl', [row({ set: 'eval', repo_url: 'https://github.com/openmrs/openmrs-core' })])).toContain('url=https://github.com/openmrs/openmrs-core');
  });

  it.each([
    ['the control set (CHA-44 runs locally only)', 'control_v1.jsonl', [row({ set: 'control' })]],
    ['control questions in a dev file', 'dev_v1.jsonl', [row({ set: 'control' })]],
    ['a peer set', 'peer_a_v1.jsonl', [row({ set: 'peer_a' })]],
    ['a dev set on another public repository', 'dev_v1.jsonl', [row({ repo_url: 'https://github.com/someone/other' })]],
    ['a later line on another repository', 'dev_v1.jsonl', [row(), row({ id: 'dev-2', repo_url: 'https://github.com/someone/other' })]],
    ['a later line at another commit', 'dev_v1.jsonl', [row(), row({ id: 'dev-2', sha: 'b'.repeat(40) })]],
    ['a short SHA', 'dev_v1.jsonl', [row({ sha: 'abc1234' })]],
    ['an empty file', 'dev_v1.jsonl', []],
  ])('refuses %s', (_, name, rows) => {
    expect(check(name, rows)).toBeUndefined();
  });

  it('checks before the key and the clone, and uploads the results file only, never the database', () => {
    const at = (s: string) => WORKFLOW.indexOf(s);
    expect(CHECK).not.toBe('');
    expect(at("node -e '")).toBeLessThan(at('secrets.GEMINI_API_KEY'));
    expect(at("node -e '")).toBeLessThan(at('git clone'));
    const upload = WORKFLOW.slice(at('actions/upload-artifact'));
    expect(upload).toContain('live.json');
    expect(upload).not.toContain('sqlite');
  });
});
