import { describe, expect, it } from 'vitest';
import {
  ChaError, checkQuestion, embeddingInput, exitCode, isFullSha, llmModeFromEnv, notOption, parseConfig, prefixVersion, safeRelPath, saltFromEnv,
  settingsFromEnv,
} from '../../src/core/config.js';

const MODELS = { generationModel: 'fixture-gen-model', embeddingModel: 'fixture-embed-model' };
const ENV = { CHA_GENERATION_MODEL: 'fixture-gen-model', CHA_EMBEDDING_MODEL: 'fixture-embed-model' };
const fromEnv = (env: Record<string, string>) => parseConfig(settingsFromEnv({ ...ENV, ...env }));
const settingError = (fn: () => unknown) => {
  try { fn(); } catch (e) { return e; }
  throw new Error('expected a settings error');
};

describe('parseConfig (04 section 3.1, FR-49, NFR-07)', () => {
  it('fills the 5.1.3 defaults except model IDs', () => {
    expect(parseConfig(MODELS)).toEqual({
      provider: 'gemini', geminiTier: 'unpaid', ...MODELS, embeddingDimension: 768, judgeModel: '',
      ollamaBaseUrl: 'http://127.0.0.1:11434', blockCloud: false, moduleRoot: '', indexPrefix: '', maxInputTokens: 12_000,
      vendorPatterns: ['vendor/*', '*/vendor/*', 'third_party/*', 'node_modules/*', '*/generated/*', 'target/*', 'build/*', '*.min.js'],
      botPatterns: ['*[bot]'],
    });
  });

  it('has no default model ID in code: an unset model is a settings error naming the variable (NFR-07)', () => {
    expect(settingError(() => parseConfig({ generationModel: 'g' }))).toMatchObject({ code: 'bad_setting', message: expect.stringContaining('CHA_EMBEDDING_MODEL') as unknown });
    expect(settingError(() => fromEnv({ CHA_GENERATION_MODEL: ' ' }))).toMatchObject({ code: 'bad_setting' });
  });

  it.each([
    ['3072', false], ['1537', false], ['0', false], ['1536', true], ['1', true], ['768.0', false], ['0x300', false], ['1e3', false], ['-1', false],
  ])('TC-10: CHA_EMBEDDING_DIMENSION=%s accepted: %s', (value, ok) => {
    if (ok) expect(fromEnv({ CHA_EMBEDDING_DIMENSION: value }).embeddingDimension).toBe(Number(value));
    else expect(settingError(() => fromEnv({ CHA_EMBEDDING_DIMENSION: value }))).toMatchObject({ kind: 'invalid', code: 'bad_setting' });
  });

  it.each([
    // TC-123: each invalid value is a settings error naming the setting
    ['ollama.baseUrl', 'http://192.0.2.1:11434'], ['ollama.baseUrl', 'https://example.invalid'],
    ['ollama.baseUrl', 'http://127.0.0.1:11434/api'], ['ollama.baseUrl', 'http://user:pw@127.0.0.1:11434'],
    ['ollama.baseUrl', 'http://localhost:11434?x=1'], ['ollama.baseUrl', 'not a url'],
    ['provider', 'openai'], ['gemini.tier', 'free'], ['embeddingDimension', 1537], ['embeddingDimension', '768'],
    ['indexPrefix', '../x'], ['indexPrefix', '/abs'], ['indexPrefix', 'C:/x'], ['indexPrefix', 'a\\b'], ['indexPrefix', 'a\0b'],
    ['moduleRoot', '-c'], ['indexPrefix', '-x'], ['moduleRoot', 'src/../..'], ['indexPrefix', './src'], ['indexPrefix', 'src/.'],
    ['indexPrefix', 'src//main'], ['indexPrefix', '/'], ['moduleRoot', '//'],
    ['maxInputTokens', -1], ['maxInputTokens', 999], ['maxInputTokens', 100_001],
    ['vendorPatterns', Array.from({ length: 51 }, () => '*')], ['botPatterns', ['x'.repeat(201)]], ['botPatterns', [1]],
    ['blockCloudProviders', 'yes'], ['judgeModel', 3],
  ])('rejects %s = %j', (key, value) => {
    const e = settingError(() => parseConfig({ ...MODELS, [key]: value }));
    expect(e).toBeInstanceOf(ChaError);
    expect(e).toMatchObject({ kind: 'invalid', code: 'bad_setting' });
    expect((e as Error).message).toContain(`cha.${key}`);
    if (typeof value === 'string' && value.length > 3) expect((e as Error).message).not.toContain(value); // values are never echoed
  });

  it('accepts the loopback forms and relative prefixes', () => {
    for (const url of ['http://127.0.0.1:11434', 'http://localhost:11434/', 'http://[::1]:11434']) {
      expect(parseConfig({ ...MODELS, 'ollama.baseUrl': url }).ollamaBaseUrl).toBe(url);
    }
    expect(parseConfig({ ...MODELS, indexPrefix: 'src/main/java', moduleRoot: 'src' })).toMatchObject({ indexPrefix: 'src/main/java', moduleRoot: 'src' });
    // A trailing "/" is dropped, so "src/main/" and "src/main" are one snapshot key (repos.index_prefix).
    expect(parseConfig({ ...MODELS, indexPrefix: 'src/main/', moduleRoot: 'src//' })).toMatchObject({ indexPrefix: 'src/main', moduleRoot: 'src' });
  });

  it('stops provider ollama with the "not built" error naming cha.provider (SEC-02 not built, TC-74 c)', () => {
    expect(settingError(() => fromEnv({ CHA_PROVIDER: 'ollama' }))).toMatchObject({
      kind: 'invalid', code: 'provider_not_built', message: expect.stringContaining('cha.provider') as unknown,
    });
  });

  it('reads CHA_BLOCK_CLOUD as 1 or 0 only, and empty variables as unset', () => {
    expect(fromEnv({ CHA_BLOCK_CLOUD: '1' }).blockCloud).toBe(true);
    expect(fromEnv({ CHA_BLOCK_CLOUD: '0' }).blockCloud).toBe(false);
    expect(fromEnv({ CHA_BLOCK_CLOUD: '' }).blockCloud).toBe(false);
    expect(settingError(() => fromEnv({ CHA_BLOCK_CLOUD: 'true' }))).toMatchObject({ code: 'bad_setting' });
    expect(fromEnv({ CHA_GEMINI_TIER: 'paid', CHA_INDEX_PREFIX: 'src', CHA_MAX_INPUT_TOKENS: '20000' }))
      .toMatchObject({ geminiTier: 'paid', indexPrefix: 'src', maxInputTokens: 20_000 });
  });
});

describe('environment-only values', () => {
  it('CHA_SALT is required and non-empty (SEC-13)', () => {
    expect(saltFromEnv({ CHA_SALT: 's' })).toBe('s');
    for (const env of [{}, { CHA_SALT: '' }]) {
      expect(settingError(() => saltFromEnv(env))).toMatchObject({ kind: 'invalid', code: 'bad_setting' });
    }
  });

  it('CHA_LLM_MODE is live, record or replay; cassette folder defaults to eval/cassettes', () => {
    expect(llmModeFromEnv({})).toEqual({ mode: 'live', cassetteDir: 'eval/cassettes' });
    expect(llmModeFromEnv({ CHA_LLM_MODE: 'replay', CHA_CASSETTE_DIR: '/c' })).toEqual({ mode: 'replay', cassetteDir: '/c' });
    expect(settingError(() => llmModeFromEnv({ CHA_LLM_MODE: 'REPLAY' }))).toMatchObject({ code: 'bad_setting' });
  });
});

describe('shared input checks (SEC-06, SEC-07)', () => {
  it.each([
    ['af0eade17a4cfabd51b19075c25cc8045a2dda68', true], ['a'.repeat(64), true],
    ['main', false], ['v1.0', false], ['af0eade', false], ['a'.repeat(39), false], ['a'.repeat(41), false],
    ['g'.repeat(40), false], ['AF0EADE17A4CFABD51B19075C25CC8045A2DDA68', false], ['--output=x', false], [` ${'a'.repeat(40)}`, false],
  ])('isFullSha(%j) is %s (TC-02)', (s, ok) => expect(isFullSha(s)).toBe(ok));

  it.each([
    ['src/main', true], ['a', true], ['.x/y', true], ['', false], ['/etc', false], ['C:/x', false], ['c:x', false],
    ['a\\b', false], ['a\0b', false], ['..', false], ['a/../b', false], ['../x', false], ['a/..', false],
    ['./src', false], ['src/.', false], ['a/./b', false], ['src//main', false], ['src/', false], ['.', false],
  ])('safeRelPath(%j) is %s', (p, ok) => expect(safeRelPath(p)).toBe(ok));

  it('checkQuestion accepts 1 to 2,000 characters as typed and refuses a blank or longer question (SEC-06, TC-70)', () => {
    for (const q of ['Where?', ' x ', 'q'.repeat(2_000)]) expect(() => checkQuestion(q)).not.toThrow();
    expect(settingError(() => checkQuestion(''))).toMatchObject({ kind: 'invalid', code: 'bad_argument' });
    expect(settingError(() => checkQuestion(' \t\n'))).toMatchObject({ kind: 'invalid', code: 'bad_argument' });
    expect(settingError(() => checkQuestion('q'.repeat(2_001)))).toMatchObject({ kind: 'invalid', code: 'question_too_long' });
    expect(settingError(() => checkQuestion(`${'q'.repeat(1_999)}  `))).toMatchObject({ code: 'question_too_long' }); // untrimmed: the CHECK sees it
    // Text SQLite cannot store as typed: length() stops at a NUL, and a lone surrogate reads back as U+FFFD (FR-26 row, eval join).
    for (const q of ['\u0000x', 'a\u0000b', 'a\ud800b', 'a\udc00', '\udc00\ud800']) {
      expect(settingError(() => checkQuestion(q)), JSON.stringify(q)).toMatchObject({ kind: 'invalid', code: 'bad_argument' });
    }
    expect(() => checkQuestion('Where is \ud83d\ude00 used?')).not.toThrow(); // a surrogate pair is one character
  });

  it('notOption rejects a leading dash', () => {
    expect(notOption('-c')).toBe(false);
    expect(notOption('--output=x')).toBe(false);
    expect(notOption('src')).toBe(true);
  });
});

describe('errors and exit codes (04 section 5.4)', () => {
  it.each([
    ['invalid', 2], ['not_found', 2], ['policy', 2], ['conflict', 1], ['provider', 1], ['cancelled', 1],
  ] as const)('%s exits %i', (kind, code) => expect(exitCode(new ChaError(kind, 'x', 'm'))).toBe(code));

  it('anything else is a bug: exit 1', () => {
    expect(exitCode(new Error('boom'))).toBe(1);
    expect(exitCode('boom')).toBe(1);
  });
});

describe('prefixVersion (FR-07)', () => {
  it('is v1 only for the Gemini model whose prefixes TQ-16 fixed', () => {
    expect(prefixVersion('gemini', 'gemini-embedding-2')).toBe('gemini-embedding-2:v1');
    expect(prefixVersion('gemini', 'fixture-embed-model')).toBe('none');
    expect(prefixVersion('ollama', 'gemini-embedding-2')).toBe('none');
  });
});

describe('embeddingInput (04 section 3.4.5, TQ-16, TC-09)', () => {
  it('v1 uses the code-retrieval query prefix and the titled document prefix; none sends the text alone', () => {
    const v1 = prefixVersion('gemini', 'gemini-embedding-2');
    expect(embeddingInput(v1, 'query', 'where is X?')).toBe('task: code retrieval | query: where is X?');
    expect(embeddingInput(v1, 'document', 'int x;', 'a/B.java run')).toBe('title: a/B.java run | text: int x;');
    expect(embeddingInput(v1, 'document', 'int x;')).toBe('title: none | text: int x;');
    expect(embeddingInput('none', 'document', 'int x;', 'a/B.java')).toBe('int x;');
    expect(embeddingInput('none', 'query', 'where is X?')).toBe('where is X?');
  });

  it('refuses a stored prefix version this build does not know, before any model call', () => {
    expect(() => embeddingInput('gemini-embedding-2:v2', 'query', 'q')).toThrow(expect.objectContaining({ kind: 'conflict', code: 'reindex_needed' }));
  });
});
