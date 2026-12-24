// The one fake Gemini API of 06 section 3.5, shared by the Vitest harness (harness.mts) and the extension tests' cassette
// recorder (test/extension/record.mts): SYNTHETIC vectors and SCRIPTED generations, never real Gemini output. No Vitest
// import, so plain Node runs it too.
import { createHash } from 'node:crypto';
import { splitIdentifiers } from '../src/core/ingest';

/** SYNTHETIC vectors: words and identifier parts hashed into `dim` buckets, unnormalised, never zero. */
export function syntheticVector(text: string, dim: number): number[] {
  const v: number[] = Array.from({ length: dim }, (_, i) => (i === 0 ? 0.01 : 0));
  for (const w of `${splitIdentifiers(text)} ${text.toLowerCase()}`.split(/[^a-z0-9]+/).filter(Boolean)) {
    const i = createHash('sha256').update(w).digest().readUInt32BE(0) % dim;
    v[i] = v[i]! + 1;
  }
  return v;
}

export interface GeminiCall { url: string; key: string | null; body: string; op: 'embed' | 'generate'; texts: string[]; dims: number[] }
interface GeminiBody {
  contents?: { parts: { text: string }[] }[];
  requests?: { content: { parts: { text: string }[] }; outputDimensionality: number }[];
}
export interface FakeGemini {
  onCall?: (call: GeminiCall) => void;
  generate?: (prompt: string) => string | Response;
  fail?: (call: GeminiCall) => Response | undefined;
}

/**
 * A fetch for both Gemini endpoints. Every request goes to `onCall` first (tests keep their own call lists, which they
 * reset between steps); then `fail(call)` may return a Response to send instead (an HTTP error). Embeddings get synthetic
 * vectors; a generation gets `generate(prompt)` as the model text, or the Response it returns.
 */
export function geminiFetch(opts: FakeGemini = {}): (url: string | URL, init?: RequestInit) => Promise<Response> {
  const { onCall = () => undefined, fail = () => undefined } = opts;
  const generate = opts.generate ?? (() => { throw new Error('unscripted generation request'); });
  return (url, init = {}) => {
    const body = typeof init.body === 'string' ? init.body : '';
    const key = new Headers(init.headers).get('x-goog-api-key');
    const parsed = JSON.parse(body) as GeminiBody;
    if (String(url).includes(':generateContent')) {
      const prompt = parsed.contents![0]!.parts.map((p) => p.text).join('');
      const call: GeminiCall = { url: String(url), key, body, op: 'generate', texts: [prompt], dims: [] };
      onCall(call);
      const failed = fail(call);
      if (failed) return Promise.resolve(failed);
      const out = generate(prompt);
      return Promise.resolve(out instanceof Response ? out : Response.json({
        candidates: [{ content: { role: 'model', parts: [{ text: out }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 5, totalTokenCount: 16 },
      }));
    }
    const requests = parsed.requests!;
    const call: GeminiCall = {
      url: String(url), key, body, op: 'embed',
      texts: requests.map((r) => r.content.parts.map((p) => p.text).join('')), dims: requests.map((r) => r.outputDimensionality),
    };
    onCall(call);
    return Promise.resolve(fail(call)
      ?? Response.json({ embeddings: requests.map((r) => ({ values: syntheticVector(r.content.parts[0]!.text, r.outputDimensionality) })) }));
  };
}

export interface Shown { path: string; n: number; text: string }
/** Per excerpt of a prompt (as the model sees it), its first line with at least 10 non-whitespace characters. */
export function quotable(prompt: string): Shown[] {
  return [...prompt.matchAll(/<<<CHA-[0-9a-f]{16} path="([^"]+)" lines=\d+-\d+>>>\n([\s\S]*?)\n<<<END CHA-[0-9a-f]{16}>>>/g)].flatMap((m) => {
    const line = m[2]!.split('\n').map((l) => ({ path: m[1]!, n: Number(l.slice(0, l.indexOf('| '))), text: l.slice(l.indexOf('| ') + 2) }))
      .find((l) => l.text.replace(/\s/g, '').length >= 10);
    return line ? [line] : [];
  });
}
/** A claim citing one shown line, quoting it (trimmed) unless another quote is given. */
export const claimOn = (l: Shown, text: string, quote = l.text.trim()) =>
  ({ text, citations: [{ path: l.path, start_line: l.n, end_line: l.n, quote }] });
