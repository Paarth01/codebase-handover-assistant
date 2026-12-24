// The PetClinic half of TC-27 (NFR-04) and TC-26's PetClinic part, run by the ci.yml eval job after it indexes the pinned
// PetClinic commit into two new files: both have the same chunk and authorship tables (no ids, no embeddings), and the
// risk report validates against its schema. Skipped unless CHA_DIFF_A, CHA_DIFF_B and CHA_RISK_JSON name those files.
// The fixture half is TC-27 in e2e.test.mts.
import { readFileSync } from 'node:fs';
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';
import { RISK_REPORT_SCHEMA } from '../../src/core/analysis.js';
import { determinismTables } from './harness.mjs';

const { CHA_DIFF_A: A = '', CHA_DIFF_B: B = '', CHA_RISK_JSON: RISK = '' } = process.env;

describe.runIf(A !== '' && B !== '' && RISK !== '')('PetClinic indexed twice (NFR-04 TC-27; TC-26)', () => {
  it('both files have the same chunk and authorship tables', () => {
    const a = determinismTables(A);
    expect([a.chunks.length, a.authorship.length]).not.toContain(0); // the diff compares real rows
    expect(determinismTables(B)).toEqual(a);
  });

  it('the risk report validates against its schema', () => {
    const valid = new Ajv().compile(RISK_REPORT_SCHEMA);
    expect(valid(JSON.parse(readFileSync(RISK, 'utf8'))), JSON.stringify(valid.errors)).toBe(true);
  });
});
