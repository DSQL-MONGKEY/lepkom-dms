import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  test: {
    environment: 'node',
    // E2E spec dijalankan oleh Playwright (bun run test:e2e), bukan Vitest.
    include: ['src/**/*.test.{ts,tsx}']
  }
});
