import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: 'cloudflare:workers',
        replacement: path.resolve(__dirname, 'test/mocks/cloudflare-workers.ts'),
      },
      {
        find: /^agents$/,
        replacement: path.resolve(__dirname, 'test/mocks/agents.ts'),
      },
    ],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', 'test/resilience.spec.ts'],
    pool: 'forks',
    poolOptions: {
      forks: {
        isolate: true,
      },
    },
  },
});
