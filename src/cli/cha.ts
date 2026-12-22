import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSpikes } from '../core/spikes';

const PLANNED = ['index', 'ask', 'risk', 'pack', 'recheck', 'eval', 'purge'];
const USAGE = 'usage: cha <index|ask|risk|pack|recheck|eval|purge|spike> [options]';

// No options exist yet, so no argument parser: node:util parseArgs arrives with the first real option (M1).
async function main([command]: string[]): Promise<number> {
  if (command === 'spike') {
    // W0 spikes from the CLI bundle (CHA-68 to CHA-70): dist/cli.js sits next to web-tree-sitter.wasm.
    const result = await runSpikes({
      runtimeWasm: join(__dirname, 'web-tree-sitter.wasm'),
      grammarDir: join(__dirname, '..', 'grammars'),
      dbFile: join(tmpdir(), `cha-spike-${process.pid}.sqlite`),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.ok ? 0 : 1;
  }
  if (command !== undefined && PLANNED.includes(command)) {
    process.stderr.write(`cha ${command}: not built yet (Week 0 scaffold). See docs/07_Project_Plan_and_Roadmap.md.\n`);
    return 2;
  }
  process.stderr.write(`${USAGE}\n`);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
