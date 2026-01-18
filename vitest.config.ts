import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'src/**/*.{test,spec}.{js,ts}'],
    exclude: ['node_modules', 'e2e', 'dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/env.js',
        'src/test/**',
        'node_modules/**',
        '**/*.config.*',
        '**/mockData/**',
        'dist/**',
      ],
    },
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      '~': resolve(__dirname, './src'),
    },
  },
});
