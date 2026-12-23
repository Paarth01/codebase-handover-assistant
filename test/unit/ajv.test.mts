// D1 (DL-30): the Ajv import form. `import Ajv from 'ajv'` type-checks in the CJS src/ files but not in .mts files
// (TS2351, not constructable), so use the named export everywhere: `import { Ajv } from 'ajv'` (checked at install).
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

describe('Ajv 8 (FR-20 re-validation, 04 section 8.7)', () => {
  it('compiles a schema with the named import and keeps the 8.x defaults answer.ts relies on', () => {
    const ok = new Ajv().compile({ type: 'object', properties: { n: { type: 'integer' } }, required: ['n'], additionalProperties: false });
    expect([{ n: 12 }, { n: -3 }].map((x) => ok(x))).toEqual([true, true]); // no minimum: -3 is bad_range later (D11)
    expect([{ n: '12' }, { n: 4.5 }, {}, { n: 1, x: 1 }].map((x) => ok(x))).toEqual([false, false, false, false]); // no coercion
    expect(() => new Ajv().compile({ type: 'object', minItem: 1 })).toThrow(/unknown keyword/); // strict schema
  });
});
