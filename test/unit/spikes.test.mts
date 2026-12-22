import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSpikes } from '../../src/core/spikes.js';

describe('W0 spikes, Node side (TC-137 to TC-139)', () => {
  it('pass in Vitest', async () => {
    const result = await runSpikes({
      runtimeWasm: resolve('node_modules/web-tree-sitter/web-tree-sitter.wasm'),
      grammarDir: resolve('grammars'),
      dbFile: join(tmpdir(), `cha-spike-vitest-${process.pid}.sqlite`),
    });
    expect(result.checks, JSON.stringify(result, null, 2)).toEqual({ sqlite: true, treeSitter: true, secrets: true });
  });
});
