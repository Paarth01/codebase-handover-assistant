import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.mts'],
    globalSetup: ['test/fixtures/build.mts'],
    setupFiles: ['test/unit/setup.mts'],
    testTimeout: 60_000,
    // Hooks build snapshots with real git too; under the full suite's parallel load they outran vitest's 10 s default.
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'eval/**/*.ts'],
      // 06 section 6, gate enforced from M2: line coverage, checked by `npm run test:unit` (vitest run --coverage). A glob
      // naming one file is a per-file threshold; 'src/core/**' is the aggregate over src/core, at M3's goal (80%). ingest.ts
      // and gitmine.ts (06's M1 goal 80%) already meet 95%, so they hold it too.
      thresholds: {
        'src/core/**': { lines: 80 },
        'src/core/validator.ts': { lines: 95 },
        'src/core/answer.ts': { lines: 95 },
        'src/core/redact.ts': { lines: 95 },
        'src/core/analysis.ts': { lines: 95 },
        'src/core/ingest.ts': { lines: 95 },
        'src/core/gitmine.ts': { lines: 95 },
        'src/core/pack.ts': { lines: 80 }, // 06 M4 exit gate
      },
    },
  },
});
