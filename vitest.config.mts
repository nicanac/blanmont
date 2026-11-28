import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  plugins: [
    {
      // Mirrors the Turbopack `text` rule for CHANGELOG.md (next.config.ts) used by
      // app/lib/changelog-source.ts: a Markdown file is its text as the default export.
      name: 'markdown-as-text',
      enforce: 'pre',
      transform(code, id) {
        if (!id.split('?')[0].endsWith('.md')) return null;
        return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
  test: {
    globals: true,
    environment: 'node',
    // 2 workers: parallel agent sessions each run their own suite, so one run must not take the whole machine
    maxWorkers: 2,
    include: ['tests/**/*.test.{ts,tsx}', 'tests/**/*.spec.{ts,tsx}'],
    exclude: ['**/node_modules/**', 'tests/e2e/**', '**/*.e2e.*'],
    setupFiles: ['./tests/setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './'),
    },
  },
});
