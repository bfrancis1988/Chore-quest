import { defineConfig } from 'vitest/config';

// Unit tests: pure logic, no emulator needed.
export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.ts'],
  },
});
