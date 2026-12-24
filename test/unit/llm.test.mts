import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseConfig, type Config } from '../../src/core/config.js';
import { cassetteKey, configure, embed, generateJson, limits, requireKey, type LlmMode } from '../../src/core/llm.js';
import { scanSecrets } from '../../src/core/redact.js';
import { fakeKey, fileText } from './harness.mjs';

// Fake model IDs and a fake key with a random suffix, so leak searches cannot match anything else (06 section 3.4).
const KEY = fakeKey();
const CFG = parseConfig({ generationModel: 'gen-model-a', embeddingModel: 'embed-model-a', embeddingDimension: 4 });
const SCHEMA = { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } };

interface Call { url: string; headers: Headers; body: string }
type Answer = Error | 'hang' | ((call: Call) => Response); // a factory: a Response body can be read once
let calls: Call[];

/** The fetch stub of 06 section 3.5: records every request and plays the scripted answers in order (the last one repeats). */
function stubFetch(...answers: Answer[]) {
  vi.stubGlobal('fetch', (url: string | URL, init: RequestInit = {}) => {
    const call = { url: String(url), headers: new Headers(init.headers), body: typeof init.body === 'string' ? init.body : '' };
    calls.push(call);
    const a = answers[Math.min(calls.length, answers.length) - 1]!;
    if (a === 'hang') {
      return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error)));
    }
    if (a instanceof Error) return Promise.reject(a);
    return Promise.resolve(a(call));
  });
}
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const generated = (text: string) => json({
  candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 5, thoughtsTokenCount: 2, totalTokenCount: 18 },
});
const embedded = (call: Call) => json({
  embeddings: (JSON.parse(call.body) as { requests: unknown[] }).requests.map((_, i) => ({ values: [i + 0.1, 0.2, 0.3, 0.4] })),
})();
const tooMany = json({ error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } }, 429);

let dir: string;
const use = (mode: LlmMode, key: string | undefined, cfg: Config = CFG) => configure(cfg, key, mode, dir);
const files = () => (existsSync(dir) ? readdirSync(dir) : []);

beforeEach(() => {
  calls = [];
  dir = mkdtempSync(join(tmpdir(), 'cha-llm-'));
  limits.backoffMs = [0, 0, 0];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  Object.assign(limits, { timeoutMs: 60_000, backoffMs: [2_000, 4_000, 8_000] });
  rmSync(dir, { recursive: true, force: true });
});

describe('configure (NFR-07, SEC-02 not-built error, SEC-17)', () => {
  it('security: TC-74(c) stops provider ollama with the "not built" settings error before any request', async () => {
    stubFetch(generated('{}'));
    use('live', KEY);
    expect(() => use('live', KEY, { ...CFG, provider: 'ollama' })).toThrow(expect.objectContaining({
      kind: 'invalid', code: 'provider_not_built', message: expect.stringContaining('cha.provider') as unknown,
    }));
    // A failed configure leaves no earlier configuration (or key) behind.
    await expect(generateJson('p', SCHEMA)).rejects.toThrow(/configure\(\) must be called/);
    expect(calls).toHaveLength(0);
  });

  it.each(['live', 'record'] as const)('security: %s mode with no key gives no_api_key, ignoring the environment, with 0 requests', (mode) => {
    stubFetch(generated('{}'));
    vi.stubEnv('GEMINI_API_KEY', KEY);
    vi.stubEnv('GOOGLE_API_KEY', KEY);
    for (const key of [undefined, '']) {
      expect(() => use(mode, key)).toThrow(expect.objectContaining({ kind: 'policy', code: 'no_api_key' }));
    }
    expect(calls).toHaveLength(0);
  });

  it('needs no key in replay mode', () => {
    expect(() => use('replay', undefined)).not.toThrow();
  });

  it('requireKey: the check configure makes, on its own, so the extension refuses before configure clears llm.ts (R1, 4.4.6)', async () => {
    use('replay', undefined);
    for (const mode of ['live', 'record'] as const) {
      for (const key of [undefined, '']) expect(() => requireKey(mode, key)).toThrow(expect.objectContaining({ kind: 'policy', code: 'no_api_key' }));
      expect(() => requireKey(mode, KEY)).not.toThrow();
    }
    expect(() => requireKey('replay', undefined)).not.toThrow();
    // A refusal changes nothing: the replay configuration is still there (a cassette miss, not "configure() must be called").
    await expect(generateJson('p', SCHEMA)).rejects.toMatchObject({ code: 'cassette_miss' });
  });
});

describe('Gemini requests through the injected fetch (04 section 3.8, verified at W1)', () => {
  it('security: generateJson sends JSON mode, the schema and temperature 0, no tools, and the key only in x-goog-api-key', async () => {
    stubFetch(generated('{"ok":true}'));
    use('live', KEY);
    const reply = await generateJson('Question with context', SCHEMA);
    expect(reply).toEqual({ raw: '{"ok":true}', data: { ok: true }, tokensIn: 11, tokensOut: 7, attempts: 1 });
    expect(calls).toHaveLength(1);
    const [call] = calls as [Call];
    expect(call.url).toBe('https://generativelanguage.googleapis.com/v1/models/gen-model-a:generateContent');
    const body = JSON.parse(call.body) as Record<string, unknown>;
    expect(body).toEqual({
      contents: [{ role: 'user', parts: [{ text: 'Question with context' }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, temperature: 0 },
    });
    expect(call.body).not.toContain('tools'); // TC-81: the model gets no tools (SEC-04)
    expect(call.headers.get('x-goog-api-key')).toBe(KEY); // TC-129: the key only in this header
    expect(call.url + call.body).not.toContain(KEY);
  });

  it('keeps unparseable model output as raw text with no data, for the caller to retry (04 section 3.10.5)', async () => {
    stubFetch(generated('not json'));
    use('live', KEY);
    expect(await generateJson('p', SCHEMA)).toMatchObject({ raw: 'not json', data: undefined, attempts: 1 });
  });

  it('TC-09(b) embed sends one Content per text with outputDimensionality and returns one vector each', async () => {
    stubFetch(embedded);
    use('live', KEY);
    const vectors = await embed(['title: a | text: x', 'title: b | text: y', 'title: c | text: z']);
    expect(vectors).toEqual([0, 1, 2].map((i) => Float32Array.from([i + 0.1, 0.2, 0.3, 0.4])));
    const [call] = calls as [Call];
    expect(call.url).toBe('https://generativelanguage.googleapis.com/v1/models/embed-model-a:batchEmbedContents');
    expect(JSON.parse(call.body)).toEqual({
      requests: ['a', 'b', 'c'].map((t, i) => ({
        content: { parts: [{ text: `title: ${t} | text: ${'xyz'[i]!}` }] }, model: 'models/embed-model-a', outputDimensionality: 4,
      })),
    });
  });

  it.each([
    ['a vector of the wrong dimension', json({ embeddings: [{ values: [1, 2, 3] }, { values: [1, 2, 3, 4] }] })],
    ['too few vectors', json({ embeddings: [{ values: [1, 2, 3, 4] }] })],
  ])('embed fails on %s', async (_, answer) => {
    stubFetch(answer);
    use('live', KEY);
    await expect(embed(['a', 'b'])).rejects.toMatchObject({ kind: 'provider', code: 'provider_error' });
  });

  it('embed of no texts makes no request', async () => {
    stubFetch(embedded);
    use('live', KEY);
    expect(await embed([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('security: environment variables cannot redirect the key to another host or backend', async () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://attacker.invalid/');
    vi.stubEnv('GOOGLE_GENAI_USE_VERTEXAI', 'true');
    vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'p');
    vi.stubEnv('GOOGLE_CLOUD_LOCATION', 'us-central1');
    stubFetch(generated('{}'));
    use('live', KEY);
    await generateJson('p', SCHEMA);
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1/models/gen-model-a:generateContent');
    expect(calls[0]!.headers.get('x-goog-api-key')).toBe(KEY);
  });
});

describe('timeout and retries (NFR-11)', () => {
  it('TC-52: HTTP 429 four times gives exactly 4 requests in total, then a provider error', async () => {
    stubFetch(tooMany);
    use('live', KEY);
    const err = generateJson('p', SCHEMA);
    await expect(err).rejects.toMatchObject({ kind: 'provider', code: 'provider_error' });
    await expect(err).rejects.toThrow(/after 4 attempt\(s\): HTTP 429/);
    expect(calls).toHaveLength(4);
  });

  it('TC-53: 429, 429, then 200 succeeds on the third attempt', async () => {
    stubFetch(tooMany, tooMany, generated('{"ok":true}'));
    use('live', KEY);
    expect(await generateJson('p', SCHEMA)).toMatchObject({ data: { ok: true }, attempts: 3 });
    expect(calls).toHaveLength(3);
  });

  it('TC-53: a request that never answers ends at the timeout and counts as a failed attempt', async () => {
    limits.timeoutMs = 50;
    stubFetch('hang', generated('{"ok":true}'));
    use('live', KEY);
    expect(await generateJson('p', SCHEMA)).toMatchObject({ attempts: 2 });
    stubFetch('hang');
    calls = [];
    await expect(generateJson('p', SCHEMA)).rejects.toThrow(/after 4 attempt\(s\): timed out after 50 ms/);
    expect(calls).toHaveLength(4);
  });

  it('retries HTTP 5xx and network errors, and never a 4xx other than 429', async () => {
    stubFetch(json({}, 503), new TypeError('fetch failed'), generated('{}'));
    use('live', KEY);
    expect(await generateJson('p', SCHEMA)).toMatchObject({ attempts: 3 });
    stubFetch(json({ error: { code: 400, message: 'bad schema' } }, 400));
    calls = [];
    await expect(generateJson('p', SCHEMA)).rejects.toThrow(/after 1 attempt\(s\): HTTP 400/);
    expect(calls).toHaveLength(1);
  });

  it.each(['', '<html>Service Unavailable</html>'])('keeps the HTTP status of an error whose JSON-typed body does not parse: %j', async (body) => {
    const broken = (status: number) => () => new Response(body, { status, headers: { 'content-type': 'application/json' } });
    use('live', KEY);
    stubFetch(broken(503), generated('{}'));
    expect(await generateJson('p', SCHEMA)).toMatchObject({ attempts: 2 });
    calls = [];
    stubFetch(broken(503), embedded);
    expect(await embed(['a'])).toHaveLength(1);
    expect(calls).toHaveLength(2);
    calls = [];
    stubFetch(broken(400));
    await expect(generateJson('p', SCHEMA)).rejects.toThrow(/after 1 attempt\(s\): HTTP 400/);
  });

  it('cancellation stops at once: no request when already aborted, no retry when aborted in flight', async () => {
    stubFetch('hang');
    use('live', KEY);
    await expect(generateJson('p', SCHEMA, AbortSignal.abort())).rejects.toMatchObject({ kind: 'cancelled' });
    expect(calls).toHaveLength(0);
    const controller = new AbortController();
    const pending = generateJson('p', SCHEMA, controller.signal);
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ kind: 'cancelled', code: 'cancelled' });
    expect(calls).toHaveLength(1);
  });
});

describe('cassettes (FR-35, TC-131, 04 section 3.8.1)', () => {
  const req = { op: 'generate', provider: 'gemini', model: 'gen-model-a', prompt: 'p', schema: SCHEMA, temperature: 0 };

  it('keys on the canonical request: key order is irrelevant, every single field change matters', () => {
    const reordered = { temperature: 0, schema: { properties: { ok: { type: 'boolean' } }, required: ['ok'], type: 'object' }, prompt: 'p', model: 'gen-model-a', provider: 'gemini', op: 'generate' };
    expect(cassetteKey(reordered)).toBe(cassetteKey(req));
    const changes = [{ provider: 'ollama' }, { model: 'gen-model-b' }, { prompt: 'p2' }, { schema: { ...SCHEMA, required: [] } }, { temperature: 1 }, { op: 'embed' }];
    const keys = new Set(changes.map((c) => cassetteKey({ ...req, ...c })));
    expect(keys.size).toBe(changes.length);
    expect(keys.has(cassetteKey(req))).toBe(false);
  });

  it('security: record writes one file per key holding the request without any key; replay returns it with 0 requests', async () => {
    stubFetch(generated('{"ok":true}'));
    use('record', KEY);
    const recorded = await generateJson('p', SCHEMA);
    await generateJson('p', SCHEMA); // same request: same file
    expect(files()).toEqual([`${cassetteKey(req)}.json`]);
    const text = readFileSync(join(dir, files()[0]!), 'utf8');
    expect(JSON.parse(text)).toEqual({ request: req, response: recorded });
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('x-goog-api-key');

    calls = [];
    use('replay', undefined);
    expect(await generateJson('p', SCHEMA)).toEqual(recorded);
    expect(calls).toHaveLength(0);
  });

  it('TC-98: a replay miss names the key and makes no request', async () => {
    stubFetch(generated('{}'));
    use('replay', undefined);
    const key = cassetteKey({ ...req, prompt: 'never recorded' });
    await expect(generateJson('never recorded', SCHEMA)).rejects.toMatchObject({ code: 'cassette_miss', message: expect.stringContaining(key) as unknown });
    expect(calls).toHaveLength(0);
  });

  it('live mode writes no cassette', async () => {
    stubFetch(generated('{}'));
    use('live', KEY);
    await generateJson('p', SCHEMA);
    expect(files()).toEqual([]);
  });

  it('security: a key value that reached a prompt is filtered out of the recording', async () => {
    stubFetch(generated(`{"echo":"${KEY}"}`));
    use('record', KEY);
    await generateJson(`leaked ${KEY} here`, SCHEMA);
    const text = readFileSync(join(dir, files()[0]!), 'utf8');
    expect(text).not.toContain(KEY);
    expect(text).toContain('leaked [REDACTED:api-key] here');
  });

  it('embedding cassettes are gzipped base64 Float32 and replay exactly; the dimension is part of the key', async () => {
    stubFetch(embedded);
    use('record', KEY);
    const texts = ['a', 'b', 'c'];
    const recorded = await embed(texts);
    const name = `${cassetteKey({ op: 'embed', provider: 'gemini', model: 'embed-model-a', dimension: 4, texts })}.json.gz`;
    expect(files()).toEqual([name]);
    const file = JSON.parse(gunzipSync(readFileSync(join(dir, name))).toString('utf8')) as { request: unknown; response: string[] };
    expect(file.request).toEqual({ op: 'embed', provider: 'gemini', model: 'embed-model-a', dimension: 4, texts });
    expect(file.response).toEqual(recorded.map((v) => Buffer.from(v.buffer).toString('base64')));

    calls = [];
    use('replay', undefined);
    expect(await embed(texts)).toEqual(recorded);
    use('replay', undefined, { ...CFG, embeddingDimension: 8 });
    await expect(embed(texts)).rejects.toMatchObject({ code: 'cassette_miss' });
    expect(calls).toHaveLength(0);
  });
});

describe('committed cassettes (TC-87, SEC-10, SEC-17)', () => {
  const committed = ['test/cassettes', 'eval/cassettes'].filter((d) => existsSync(d))
    .flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.json') || f.endsWith('.json.gz')).map((f) => join(d, f)));
  // A Google API key in the format common secret scanners match (D23), but not inside a longer base64 run: embedding
  // cassettes hold megabytes of base64, where the same 39 characters can occur by chance.
  const GOOGLE_KEY = /(?<![\w+/-])AIza[\w-]{35}(?![\w+/-])/;

  it('the Google key pattern finds a key-shaped value but not the same characters inside base64', () => {
    const fake = `AIza${'0'.repeat(35)}`; // built at run time, so no key-shaped literal sits in the source
    expect(`{"key":"${fake}"}`).toMatch(GOOGLE_KEY);
    expect(`"${'Q'.repeat(20)}${fake}${'Q'.repeat(20)}"`).not.toMatch(GOOGLE_KEY);
  });

  it.skipIf(committed.length === 0)('security: hold no API-key header, no test key, no Google key and no secretlint finding', async () => {
    for (const file of committed) {
      const text = fileText(file, 'utf8');
      expect(text, file).not.toMatch(/x-goog-api-key|cha-test-key-/i);
      expect(text, file).not.toMatch(GOOGLE_KEY);
      expect(await scanSecrets(text, file), file).toEqual([]);
    }
  });
});
