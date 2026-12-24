// The only module that calls a model (04 section 3.8; NFR-06). Model IDs come from Config (NFR-07); the API
// key comes from the caller and never enters a request object, cassette key or cassette file (SEC-17).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { ChaError, type Config } from './config';

export type LlmMode = 'live' | 'record' | 'replay';

export interface Reply {
  raw: string;
  data: unknown; // the parsed JSON, or undefined if `raw` is not JSON (answer.ts retries once, 04 section 3.10.5)
  tokensIn?: number;
  tokensOut?: number;
  attempts: number;
}

/** NFR-11 and 04 section 8.6 (proposed): per-attempt timeout and the waits before retries 1-3. Tests lower them. */
export const limits = { timeoutMs: 60_000, backoffMs: [2_000, 4_000, 8_000] };

// SEC-17: the key goes only to the Gemini API. Set explicitly, because the SDK otherwise lets the
// GOOGLE_GEMINI_BASE_URL and GOOGLE_GENAI_USE_VERTEXAI variables redirect it (index.mjs, W1 inspection).
const GEMINI_API = 'https://generativelanguage.googleapis.com/';

let state: { cfg: Config; key: string | undefined; mode: LlmMode; dir: string } | undefined;

/**
 * Called by the front end at the start of every command with the validated Config, the key (SecretStorage
 * or GEMINI_API_KEY, read by the caller) and the cassette mode and folder (04 sections 3.8 and 3.8.1).
 * Without a key in live or record mode it throws, so the SDK's own environment fallback never runs.
 */
export function configure(cfg: Config, apiKey: string | undefined, mode: LlmMode, cassetteDir: string): void {
  state = undefined;
  if (cfg.provider === 'ollama') {
    // SEC-02 is not built at baseline (07 DL-22); CHA-55 adds the Ollama branch here.
    throw new ChaError('invalid', 'provider_not_built', 'cha.provider: ollama is not built in this version (SEC-02).');
  }
  requireKey(mode, apiKey);
  state = { cfg, key: apiKey, mode, dir: resolve(cassetteDir) };
}

/**
 * SEC-17 (04 section 3.8): live and record need the caller's key, so the SDK's environment fallback never runs. configure()
 * checks it; the extension also checks it before configure(), which clears the configuration a running command reads (R1).
 */
export function requireKey(mode: LlmMode, apiKey: string | undefined): void {
  if (mode !== 'replay' && !apiKey) {
    throw new ChaError('policy', 'no_api_key', 'No Gemini API key: run "CHA: Set Gemini API Key", or set GEMINI_API_KEY for the CLI.');
  }
}

function configured() {
  if (!state) throw new Error('llm.configure() must be called before a model call.');
  return state;
}

/** Generation (FR-20): one prompt string, a JSON schema, temperature 0, no tools (SEC-04). */
export async function generateJson(prompt: string, schema: object, signal?: AbortSignal): Promise<Reply> {
  const { cfg } = configured();
  const req = { op: 'generate', provider: cfg.provider, model: cfg.generationModel, prompt, schema, temperature: 0 };
  return viaCassette(req, async () => {
    const ai = await gemini();
    const r = await withRetries(() => ai.models.generateContent({
      model: cfg.generationModel,
      contents: prompt,
      config: { responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0, abortSignal: signal },
    }), signal);
    const raw = r.value.text ?? '';
    const usage = r.value.usageMetadata;
    let data: unknown;
    try { data = JSON.parse(raw); } catch { data = undefined; }
    return {
      raw, data, attempts: r.attempts,
      tokensIn: usage?.promptTokenCount,
      // Thoughts are generated tokens too (the SDK's totalTokenCount doc sums them separately).
      tokensOut: usage && (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    };
  });
}

/**
 * Embeddings (FR-07): one Content per text, so each text gets its own vector; texts already carry their
 * prefix (04 section 3.4.5). Every vector must have the configured dimension, or the call fails.
 */
export async function embed(texts: string[], signal?: AbortSignal): Promise<Float32Array[]> {
  const { cfg } = configured();
  if (texts.length === 0) return [];
  const req = { op: 'embed', provider: cfg.provider, model: cfg.embeddingModel, dimension: cfg.embeddingDimension, texts };
  const encoded = await viaCassette(req, async () => {
    const ai = await gemini();
    const r = await withRetries(() => ai.models.embedContent({
      model: cfg.embeddingModel,
      contents: texts.map((text) => ({ parts: [{ text }] })),
      config: { outputDimensionality: cfg.embeddingDimension, abortSignal: signal },
    }), signal);
    // Cassettes hold each vector as base64 of its Float32 bytes: exact and compact (04 section 3.8.1).
    return (r.value.embeddings ?? []).map((e) => Buffer.from(Float32Array.from(e.values ?? []).buffer).toString('base64'));
  });
  const vectors = encoded.map((b64) => {
    const bytes = Buffer.from(b64, 'base64');
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  });
  if (vectors.length !== texts.length || vectors.some((v) => v.length !== cfg.embeddingDimension)) {
    throw new ChaError('provider', 'provider_error', `The embedding call returned ${vectors.length} vectors for ${texts.length} texts, `
      + `or a vector without the configured dimension ${cfg.embeddingDimension}.`);
  }
  return vectors;
}

/**
 * A client per model call (no network in the constructor). The SDK is ESM-only, so it loads through import(),
 * which also defers it to the first call. The injected fetch reads the global at call time, so test stubs see
 * every request. It also relabels an error body that claims JSON but does not parse as text: the SDK calls
 * response.json() on it before building ApiError (throwErrorIfNotOK, 3.12.0), and the SyntaxError would hide
 * the HTTP status that retryable() needs.
 */
async function gemini() {
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI({
    apiKey: configured().key,
    vertexai: false,
    httpOptions: {
      baseUrl: GEMINI_API,
      timeout: limits.timeoutMs, // per attempt; the SDK combines it with config.abortSignal
      retryOptions: { attempts: 1 }, // no SDK retries: withRetries owns all of them, 4 attempts in total (NFR-11)
      fetch: async (url, init) => {
        const res = await globalThis.fetch(url, init);
        if (res.ok || !res.headers.get('content-type')?.includes('application/json')) return res;
        const text = await res.text();
        try { JSON.parse(text); return new Response(text, res); } catch { return new Response(text, { status: res.status, statusText: res.statusText }); }
      },
    },
  });
}

const cancelled = () => new ChaError('cancelled', 'cancelled', 'The model call was cancelled.');

// The SDK's ApiError (name 'ApiError', numeric `status`) without importing the class into this CJS module.
function httpStatus(e: unknown): number | undefined {
  const status = (e as { status?: unknown } | null)?.status;
  return e instanceof Error && e.name === 'ApiError' && typeof status === 'number' ? status : undefined;
}
const isTimeout = (e: unknown) => e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError');

/** NFR-11: retries only HTTP 429, 5xx, timeouts and network errors (fetch rejects those with a TypeError). */
function retryable(e: unknown): boolean {
  const status = httpStatus(e);
  return status !== undefined ? status === 429 || status >= 500 : e instanceof TypeError || isTimeout(e);
}

function describe(e: unknown): string {
  if (isTimeout(e)) return `timed out after ${limits.timeoutMs} ms`;
  const status = httpStatus(e);
  const text = status !== undefined ? `HTTP ${status}: ${(e as Error).message}` : e instanceof Error ? e.message : String(e);
  const key = state?.key;
  return (key ? text.replaceAll(key, '[key]') : text).slice(0, 300);
}

async function withRetries<T>(call: () => Promise<T>, signal: AbortSignal | undefined): Promise<{ value: T; attempts: number }> {
  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted) throw cancelled();
    try {
      return { value: await call(), attempts: attempt };
    } catch (e) {
      if (signal?.aborted) throw cancelled();
      const wait = limits.backoffMs[attempt - 1];
      if (wait === undefined || !retryable(e)) {
        throw new ChaError('provider', 'provider_error', `Model call failed after ${attempt} attempt(s): ${describe(e)}`);
      }
      await sleep(wait, undefined, { signal }).catch(() => { throw cancelled(); });
    }
  }
}

// Canonical JSON: object keys sorted at every level, so key order never changes a cassette key.
const canonical = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canonical)
    : v !== null && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]))
      : v;

/** FR-35: SHA-256 of the canonical request (op, provider, model, then prompt, schema and temperature, or texts and dimension). */
export const cassetteKey = (req: object): string => createHash('sha256').update(JSON.stringify(canonical(req))).digest('hex');

/**
 * 04 section 3.8.1. Replay reads `<key>.json` (generation) or `<key>.json.gz` (embeddings) and never calls
 * `live`; a miss names the key. Record writes one file per key holding the request and the response.
 */
async function viaCassette<T>(req: { op: string }, live: () => Promise<T>): Promise<T> {
  const { mode, dir, key: apiKey } = configured();
  const key = cassetteKey(req);
  const file = join(dir, req.op === 'embed' ? `${key}.json.gz` : `${key}.json`);
  if (mode === 'replay') {
    let body: Buffer;
    try {
      body = readFileSync(file);
    } catch {
      throw new ChaError('provider', 'cassette_miss', `CHA_LLM_MODE=replay: no cassette ${key} in ${dir}; no request was made.`);
    }
    const { response } = JSON.parse((file.endsWith('.gz') ? gunzipSync(body) : body).toString('utf8')) as { response?: T };
    if (response === undefined) throw new ChaError('provider', 'cassette_miss', `Cassette ${key} in ${dir} has no response.`);
    return response;
  }
  const value = await live();
  if (mode === 'record') {
    // The request object never holds the key; filtering its value as well covers a key that reached a prompt.
    let json = JSON.stringify({ request: req, response: value }, null, req.op === 'embed' ? undefined : 2);
    if (apiKey) json = json.replaceAll(apiKey, '[REDACTED:api-key]');
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, req.op === 'embed' ? gzipSync(json) : `${json}\n`);
  }
  return value;
}
