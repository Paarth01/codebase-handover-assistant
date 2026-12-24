// Settings type and validation, shared input checks and ChaError (04 sections 3.1 and 5.4).
// Both front ends go through parseConfig; it fails closed on any bad value (SEC-06).

export type ErrorKind = 'invalid' | 'not_found' | 'policy' | 'conflict' | 'provider' | 'cancelled';

export class ChaError extends Error {
  constructor(readonly kind: ErrorKind, readonly code: string, message: string) {
    super(message);
    this.name = 'ChaError';
  }
}

/** CLI exit code for an error (04 section 5.4): invalid input and policy refusals 2, everything else 1. */
export function exitCode(e: unknown): 1 | 2 {
  return e instanceof ChaError && (e.kind === 'invalid' || e.kind === 'not_found' || e.kind === 'policy') ? 2 : 1;
}

export interface Config {
  provider: 'gemini' | 'ollama';
  geminiTier: 'unpaid' | 'paid'; // declared, not verifiable (04 section 11)
  generationModel: string;
  embeddingModel: string;
  embeddingDimension: number; // 1..1536 (FR-07)
  judgeModel: string;
  ollamaBaseUrl: string; // loopback http only
  blockCloud: boolean;
  moduleRoot: string;
  indexPrefix: string;
  maxInputTokens: number;
  vendorPatterns: string[];
  botPatterns: string[];
}

export const isFullSha = (s: string): boolean => /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(s);
export const notOption = (s: string): boolean => !s.startsWith('-');

const MAX_QUESTION = 2_000; // qa_log.question CHECK (04 section 4.2)

/**
 * SEC-06: a question is not blank, at most 2,000 characters as typed, and stored as typed, so the qa_log row always fits
 * its CHECK and the eval joins it by text: SQLite's length() stops at a NUL, and a lone surrogate reads back as U+FFFD.
 */
export function checkQuestion(question: string): void {
  if (question.trim() === '') throw new ChaError('invalid', 'bad_argument', 'The question is empty.');
  if (question.length > MAX_QUESTION) throw new ChaError('invalid', 'question_too_long', `The question is longer than ${MAX_QUESTION} characters.`);
  if (question.includes('\0') || Buffer.from(question, 'utf8').toString('utf8') !== question) {
    throw new ChaError('invalid', 'bad_argument', 'The question holds a NUL character or an unpaired surrogate.');
  }
}

/** Relative, with no `.`, `..` or empty segment, so it is the one spelling git uses for the path. */
export function safeRelPath(p: string): boolean {
  return p.length > 0 && !p.startsWith('/') && !/^[A-Za-z]:/.test(p) && !p.includes('\\')
      && !p.includes('\0') && !p.split('/').some((s) => s === '' || s === '.' || s === '..');
}

/**
 * Pattern match for `cha.vendorPatterns` and bot patterns (04 section 3.4.2): only `*` is a wildcard (any characters,
 * `/` included); everything else is literal, so `*[bot]` matches the suffix `[bot]`. Greedy with one backtrack point
 * and no regular expression, so an untrusted pattern costs at most pattern length x text length.
 */
export function wildcardMatch(pattern: string, text: string): boolean {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (pattern[p] === '*') {
      star = p++;
      mark = t;
    } else if (pattern[p] === text[t]) {
      p++;
      t++;
    } else if (star >= 0) {
      p = star + 1;
      t = ++mark;
    } else {
      return false;
    }
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

// Setting name (without "cha.") -> CLI environment variable (04 sections 5.1.3 and 5.3).
// Pattern lists have no variable: the CLI uses their defaults.
const ENV: Record<string, string> = {
  provider: 'CHA_PROVIDER',
  'gemini.tier': 'CHA_GEMINI_TIER',
  generationModel: 'CHA_GENERATION_MODEL',
  embeddingModel: 'CHA_EMBEDDING_MODEL',
  embeddingDimension: 'CHA_EMBEDDING_DIMENSION',
  judgeModel: 'CHA_JUDGE_MODEL',
  'ollama.baseUrl': 'CHA_OLLAMA_BASE_URL',
  blockCloudProviders: 'CHA_BLOCK_CLOUD',
  moduleRoot: 'CHA_MODULE_ROOT',
  indexPrefix: 'CHA_INDEX_PREFIX',
  maxInputTokens: 'CHA_MAX_INPUT_TOKENS',
};

// Defaults of 04 section 5.1.3. The model IDs have none here: NFR-07 allows default model IDs only in the
// manifest's configuration section, so the CLI needs CHA_GENERATION_MODEL and CHA_EMBEDDING_MODEL.
const DEFAULTS: Record<string, unknown> = {
  provider: 'gemini',
  'gemini.tier': 'unpaid',
  embeddingDimension: 768,
  judgeModel: '',
  'ollama.baseUrl': 'http://127.0.0.1:11434',
  blockCloudProviders: false,
  moduleRoot: '',
  indexPrefix: '',
  maxInputTokens: 12_000,
  vendorPatterns: ['vendor/*', '*/vendor/*', 'third_party/*', 'node_modules/*', '*/generated/*', 'target/*', 'build/*', '*.min.js'],
  botPatterns: ['*[bot]'],
};

/** The error names the setting and its variable, never the value (a key pasted into the wrong box stays unprinted). */
function bad(key: string, rule: string): ChaError {
  const env = ENV[key] ? ` (${ENV[key]})` : '';
  return new ChaError('invalid', 'bad_setting', `cha.${key}${env} ${rule}.`);
}

export function parseConfig(raw: Record<string, unknown>): Config {
  const get = (key: string): unknown => raw[key] ?? DEFAULTS[key];
  const oneOf = <T extends string>(key: string, allowed: readonly T[]): T => {
    const v = get(key);
    if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) throw bad(key, `must be one of ${allowed.join(', ')}`);
    return v as T;
  };
  const str = (key: string, nonEmpty: boolean): string => {
    const v = get(key);
    if (typeof v !== 'string' || (nonEmpty && v.trim() === '')) throw bad(key, nonEmpty ? 'must be a non-empty string' : 'must be a string');
    return v;
  };
  const int = (key: string, min: number, max: number): number => {
    const v = get(key);
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw bad(key, `must be an integer from ${min} to ${max}`);
    return v;
  };
  const relPath = (key: string): string => {
    const v = str(key, false).replace(/([^/])\/+$/, '$1'); // "src/main/" is "src/main": one snapshot key (index_prefix)
    if (v !== '' && !(safeRelPath(v) && notOption(v))) {
      throw bad(key, 'must be a relative path with no leading "/" or "-", no ".", ".." or empty segment, backslash or NUL');
    }
    return v;
  };
  const patterns = (key: string): string[] => {
    const v = get(key);
    if (!Array.isArray(v) || v.length > 50 || !v.every((p) => typeof p === 'string' && p.length <= 200)) {
      throw bad(key, 'must be a list of at most 50 patterns of at most 200 characters');
    }
    return v as string[];
  };
  const loopbackUrl = (key: string): string => {
    const v = str(key, true);
    let u: URL;
    try { u = new URL(v); } catch { throw bad(key, 'must be a loopback http URL'); }
    if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)
        || u.username || u.password || u.search || u.hash || u.pathname !== '/') {
      throw bad(key, 'must be an http URL on 127.0.0.1, localhost or [::1] with no path, credentials, query or fragment');
    }
    return v;
  };
  const blockCloud = get('blockCloudProviders');
  if (typeof blockCloud !== 'boolean') throw bad('blockCloudProviders', 'must be true or false (1 or 0)');

  const provider = oneOf('provider', ['gemini', 'ollama'] as const);
  if (provider === 'ollama') {
    throw new ChaError('invalid', 'provider_not_built', 'cha.provider: ollama is not built in this version (SEC-02).');
  }
  return {
    provider,
    geminiTier: oneOf('gemini.tier', ['unpaid', 'paid'] as const),
    generationModel: str('generationModel', true),
    embeddingModel: str('embeddingModel', true),
    embeddingDimension: int('embeddingDimension', 1, 1536),
    judgeModel: str('judgeModel', false),
    ollamaBaseUrl: loopbackUrl('ollama.baseUrl'),
    blockCloud,
    moduleRoot: relPath('moduleRoot'),
    indexPrefix: relPath('indexPrefix'),
    maxInputTokens: int('maxInputTokens', 1_000, 100_000),
    vendorPatterns: patterns('vendorPatterns'),
    botPatterns: patterns('botPatterns'),
  };
}

/**
 * Maps the CLI's environment variables (04 section 5.3) to raw settings for parseConfig. Unset or empty
 * means "use the default". Numbers must be plain digits ("0x300" and "1e3" stay strings, so parseConfig
 * rejects them); CHA_BLOCK_CLOUD must be 1 or 0, anything else is rejected rather than read as false.
 */
export function settingsFromEnv(env: NodeJS.ProcessEnv): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [key, name] of Object.entries(ENV)) {
    const v = env[name];
    if (v === undefined || v === '') continue;
    if (key === 'embeddingDimension' || key === 'maxInputTokens') raw[key] = /^\d{1,9}$/.test(v) ? Number(v) : v;
    else if (key === 'blockCloudProviders') raw[key] = v === '1' ? true : v === '0' ? false : v;
    else raw[key] = v;
  }
  return raw;
}

/** The author-hash salt is never part of Config (04 section 3.1). `cha index` refuses to run without it (SEC-13). */
export function saltFromEnv(env: NodeJS.ProcessEnv): string {
  const salt = env.CHA_SALT;
  if (!salt) throw new ChaError('invalid', 'bad_setting', 'CHA_SALT must be set to a private, non-empty value before indexing (SEC-13).');
  return salt;
}

/** CHA_LLM_MODE and CHA_CASSETTE_DIR (04 section 3.8.1), passed to llm.configure() by the front end. */
export function llmModeFromEnv(env: NodeJS.ProcessEnv): { mode: 'live' | 'record' | 'replay'; cassetteDir: string } {
  const mode = env.CHA_LLM_MODE || 'live';
  if (mode !== 'live' && mode !== 'record' && mode !== 'replay') {
    throw new ChaError('invalid', 'bad_setting', 'CHA_LLM_MODE must be live, record or replay.');
  }
  return { mode, cassetteDir: env.CHA_CASSETTE_DIR || 'eval/cassettes' };
}

// The one model ID in src: 04 section 3.1 keys the prefix version on it. NFR-07 / TC-91 need a recorded exemption.
const GEMINI_V1 = 'gemini-embedding-2:v1';

/** Stored with every vector (FR-07). Its strings are in embeddingInput, so both change together. */
export function prefixVersion(provider: Config['provider'], model: string): string {
  return provider === 'gemini' && model === 'gemini-embedding-2' ? GEMINI_V1 : 'none';
}

/**
 * The text sent to the embedding model for a chunk (`document`, titled `{path} {symbol}`) or a question (`query`) under a
 * stored prefix version (04 section 3.4.5). Version 1 uses the page's code-retrieval query prefix and its document
 * prefix, quoted from the AI Studio embeddings page at W1 (TQ-16). A version this build does not know needs a re-index.
 */
export function embeddingInput(version: string, side: 'document' | 'query', text: string, title = 'none'): string {
  if (version === 'none') return text;
  if (version !== GEMINI_V1) {
    throw new ChaError('conflict', 'reindex_needed', `Unknown embedding prefix version ${version}: re-index this repository.`);
  }
  return side === 'query' ? `task: code retrieval | query: ${text}` : `title: ${title} | text: ${text}`;
}
