import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.js', 'test/dom/**/*.test.js', 'test/build/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js', 'scripts/lib/**/*.js'],
      // Entry points only wire real browser globals into tested modules; the
      // end-to-end suite exercises them inside a real browser.
      exclude: ['src/popup/popup.js', 'src/options/options.js'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100,
      },
    },
  },
});
