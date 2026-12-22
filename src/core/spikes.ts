import { scanSecrets } from './redact';
import { spikeSecretSamples } from './secret-samples';
import { SCHEMA_VERSION, sqliteProbe } from './store';
import { treeSitterProbe } from './ingest';

export { spikeSecretSamples }; // its own module so the fixture builder can load it under plain node

export interface SpikePaths {
  runtimeWasm: string; // web-tree-sitter.wasm
  grammarDir: string; // folder holding the vendored grammar .wasm files
  dbFile: string; // throwaway SQLite file; deleted after the probe
}

const TABLES = ['authors', 'chunks', 'deps', 'file_authorship', 'files', 'open_questions', 'packs', 'qa_log', 'repos'];

/**
 * Runs the three W0 spikes (TC-137, TC-138, TC-139) in whichever runtime calls it: Vitest, the CLI bundle
 * or the extension host. `ok` is the single pass/fail definition shared by all three.
 */
export async function runSpikes(paths: SpikePaths) {
  const sqlite = sqliteProbe(paths.dbFile);
  const treeSitter = await treeSitterProbe(paths.runtimeWasm, paths.grammarDir);
  const secrets = [];
  for (const s of spikeSecretSamples()) {
    const hits = await scanSecrets(s.value, s.file);
    secrets.push({ family: s.family, rule: s.rule, ruleIds: [...new Set(hits.map((h) => h.ruleId))] });
  }
  const java = treeSitter.find((t) => t.lang === 'java')?.names;
  const python = treeSitter.find((t) => t.lang === 'python')?.names;
  const checks = {
    sqlite: sqlite.ranked[0] === 'owner owner owner' && sqlite.userVersion === SCHEMA_VERSION && TABLES.every((t) => sqlite.tables.includes(t)),
    treeSitter:
      JSON.stringify(java) === JSON.stringify([{ name: 'findOwnerById', row: 1 }, { name: 'count', row: 2 }]) &&
      JSON.stringify(python) === JSON.stringify([{ name: 'get_user_name', row: 0 }, { name: 'save', row: 4 }]),
    secrets: secrets.every((s) => s.ruleIds.includes(s.rule)),
  };
  return { ok: checks.sqlite && checks.treeSitter && checks.secrets, checks, sqlite, treeSitter, secrets };
}
