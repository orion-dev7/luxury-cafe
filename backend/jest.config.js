/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/**/*.test.ts'],
  // Suites share one test database (digital_menu_test) and seed/wipe it
  // themselves. Running in a single process keeps them from dropping each
  // other's data mid-run and keeps the in-memory rate limiter deterministic.
  maxWorkers: 1,
  testTimeout: 30000,
  verbose: true,
  forceExit: true,
  clearMocks: true,
  // `web-push` v4 is ESM-only ("type": "module"), while the backend compiles
  // to CommonJS. Jest's CJS runtime cannot require ESM directly, so transpile
  // web-push's JS files with ts-jest and let Node/Jest require the result.
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      { tsconfig: { module: 'CommonJS', moduleResolution: 'Node' } },
    ],
    '^.+\\.js$': [
      'ts-jest',
      {
        tsconfig: {
          allowJs: true,
          module: 'CommonJS',
          moduleResolution: 'Node',
          target: 'ES2022',
          esModuleInterop: true,
        },
      },
    ],
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(web-push|https-proxy-agent|agent-base|proxy-agent-negotiate)/)',
  ],
};
