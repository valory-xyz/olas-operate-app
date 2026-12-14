import type { Config } from 'jest';
import nextJest from 'next/jest.js';

/** Electron e2e tests: they need the root tree's Electron, so `yarn test` leaves them out. */
const createJestConfig = nextJest({ dir: './' });

const config: Config = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/electron/e2e'],
  testMatch: ['<rootDir>/tests/electron/e2e/**/*.e2e.test.ts'],
};

export default createJestConfig(config);
