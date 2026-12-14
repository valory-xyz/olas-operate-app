import type { Config } from 'jest';
import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

const config: Config = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/electron/e2e'],
  testMatch: ['<rootDir>/tests/electron/e2e/**/*.e2e.test.ts'],
};

export default createJestConfig(config);
