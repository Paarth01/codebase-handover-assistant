import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.mts'],
    globalSetup: ['test/fixtures/build.mts'],
    setupFiles: ['test/unit/setup.mts'],
    testTimeout: 60_000,
    coverage: { provider: 'v8', include: ['src/core/**'] },
  },
});
