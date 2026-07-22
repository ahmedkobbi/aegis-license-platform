import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    // @noble/* v2 packages use exports-field conditions that vitest's default
    // resolution doesn't pick up. Add 'types' and 'import' explicitly.
    conditions: ['node', 'import', 'types', 'default'],
  },
});
