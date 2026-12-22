import { crc32 } from 'node:zlib';
import { scanSecrets } from './redact';
import { SCHEMA_VERSION, sqliteProbe } from './store';
import { treeSitterProbe } from './ingest';

export interface SpikePaths {
  runtimeWasm: string; // web-tree-sitter.wasm
  grammarDir: string; // folder holding the vendored grammar .wasm files
  dbFile: string; // throwaway SQLite file; deleted after the probe
}

const TABLES = ['authors', 'chunks', 'deps', 'file_authorship', 'files', 'open_questions', 'packs', 'qa_log', 'repos'];

/** Deterministic PRNG so the fake secrets are reproducible without committing secret-shaped literals (06 section 3.1). */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The 9 preset-family values of 06 section 3.3, generated from a fixed seed. All are fake, but each follows
 * its rule's documented shape (W0 spike 3 finding): private keys start with the ASN.1 magic "MI", classic
 * GitHub tokens end in a valid CRC32 checksum, and GCP keys are only checked in .json files.
 * `rule` is the secretlint rule that must fire for the sample to count as detected.
 */
export function spikeSecretSamples(seed = 0xc4a) {
  const rnd = mulberry32(seed);
  const pick = (alphabet: string, n: number) =>
    Array.from({ length: n }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('');
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const DIGITS = '0123456789';
  const ALNUM = AZ + AZ.toLowerCase() + DIGITS;
  const BASE62 = DIGITS + AZ + AZ.toLowerCase();
  const B64 = ALNUM + '+/';
  const base62 = (n: number, width: number) =>
    Array.from({ length: width }, (_, i) => BASE62[Math.floor(n / 62 ** (width - 1 - i)) % 62]).join('');
  const keyBlock = (label: string) =>
    `-----BEGIN ${label}-----\nMII${pick(B64, 61)}\n${pick(B64, 64)}\n${pick(B64, 24)}==\n-----END ${label}-----`;
  const githubEntropy = pick(ALNUM, 30);
  const rule = (id: string) => `@secretlint/secretlint-rule-${id}`;
  return [
    { family: 'private key', rule: rule('privatekey'), file: 'id_rsa.txt', value: keyBlock('RSA PRIVATE KEY') },
    { family: 'basic auth', rule: rule('basicauth'), file: 'build.txt', value: `https://admin:${pick(ALNUM, 16)}@intranet.corp.invalid/build` },
    { family: 'database connection string', rule: rule('database-connection-string'), file: 'app.txt', value: `mongodb://admin:${pick(ALNUM, 16)}@db.corp.invalid:27017/app` },
    { family: 'AWS', rule: rule('aws'), file: 'credentials.txt', value: `aws_access_key_id = AKIA${pick(AZ + '234567', 16)}\naws_secret_access_key = ${pick(B64, 40)}` },
    {
      family: 'GCP',
      rule: rule('gcp'),
      file: 'service-account.json',
      value: JSON.stringify({
        type: 'service_account',
        project_id: 'fixture-project',
        private_key_id: pick('0123456789abcdef', 40),
        private_key: keyBlock('PRIVATE KEY') + '\n',
        client_email: 'fixture@fixture-project.iam.gserviceaccount.com',
      }, null, 2),
    },
    { family: 'GitHub', rule: rule('github'), file: 'token.txt', value: `ghp_${githubEntropy}${base62(crc32(githubEntropy), 6)}` },
    { family: 'Slack', rule: rule('slack'), file: 'slack.txt', value: `xoxb-${pick(DIGITS, 12)}-${pick(DIGITS, 13)}-${pick(ALNUM, 24)}` },
    { family: 'Stripe', rule: rule('stripe'), file: 'stripe.txt', value: `sk_live_${pick(ALNUM, 24)}` },
    { family: 'OpenAI', rule: rule('openai'), file: 'openai.txt', value: `sk-${pick(ALNUM, 20)}T3BlbkFJ${pick(ALNUM, 20)}` },
  ];
}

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
