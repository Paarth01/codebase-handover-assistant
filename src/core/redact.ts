import { extname } from 'node:path';

export interface SecretHit {
  ruleId: string;
  range: readonly [number, number];
}

/**
 * Runs secretlint's recommended preset over one text (04 section 3.9.2). The engine loads lazily on first
 * use (NFR-16). Callers must never log the matched text, only rule IDs and counts.
 * Since secretlint 14 the preset is built into @secretlint/core (W0 spike 3 finding), so no preset package.
 */
export async function scanSecrets(content: string, filePath: string): Promise<SecretHit[]> {
  const [{ lintSource }, { presetRecommend }] = await Promise.all([
    import('@secretlint/core'),
    import('@secretlint/core/builtin'),
  ]);
  const result = await lintSource({
    // secretlint does not derive `ext` from filePath, and some rules key on it (GCP key files need '.json').
    source: { content, filePath, ext: extname(filePath), contentType: 'text' },
    options: { config: { rules: [{ id: '@secretlint/secretlint-rule-preset-recommend', rule: presetRecommend }] } },
  });
  return result.messages.map((m) => ({ ruleId: m.ruleId, range: m.range }));
}
