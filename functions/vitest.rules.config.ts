import { defineConfig } from 'vitest/config';

// Security rules tests: run inside `firebase emulators:exec --only firestore` (see `npm run test:rules`).
export default defineConfig({
  test: {
    include: ['test/rules/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
