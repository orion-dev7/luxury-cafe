/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/**/*.test.ts'],
  // Suites share one test database (digital_menu_test) and seed/wipe it
  // themselves. Running in a single process keeps them from dropping each
  // other's data mid-run and keeps the in-memory rate limiter deterministic.
  runInBand: true,
  testTimeout: 30000,
  verbose: true,
  forceExit: true,
  clearMocks: true,
};
