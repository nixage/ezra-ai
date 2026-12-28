import { cpus } from 'node:os';

process.env['TZ'] ??= 'Europe/Kiev';
process.env['FORCE_COLOR'] ??= 'true';
process.env['TS_JEST_DISABLE_VER_CHECKER'] ??= 'true';

const maxParallel = cpus().length / 2;

/** @type {import('jest').Config} */
const config = {
  rootDir: import.meta.dirname,
  moduleNameMapper: { tslib: 'tslib/tslib.es6.js' },
  extensionsToTreatAsEsm: ['.ts'],
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'html', 'js', 'json', 'mjs'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json', useESM: true }],
  },
  transformIgnorePatterns: ['node_modules/(?!(lodash-es|dayjs|tslib|flat|mime/lite|mime|.*.(mjs)$))'],
  testMatch: ['<rootDir>/packages/**/*.spec.ts'],
  testPathIgnorePatterns: ['/*demo/', '/*e2e/', '/node_modules', '/__test__/'],
  coverageDirectory: '<rootDir>/test-artifacts',
  collectCoverage: process.env['CI'] === 'true',
  collectCoverageFrom: [
    '<rootDir>/packages/**/*.ts',
    '<rootDir>/packages/**/*.mjs',
    '!<rootDir>/packages/**/*.spec.ts',
    '!<rootDir>/packages/**/*.spec.mjs',
  ],
  modulePathIgnorePatterns: ['<rootDir>/dist/', '<rootDir>/scripts/', '<rootDir>/\\.cache/'],
  coverageReporters: process.env['CI']
    ? [['cobertura', { file: 'jest/cobertura-coverage.xml' }], 'text-summary']
    : ['text', 'text-summary'],
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
  maxConcurrency: maxParallel,
  maxWorkers: maxParallel,
  verbose: true,
  bail: 1,
  reporters: process.env['CI']
    ? [
        'default',
        [
          'jest-junit',
          {
            outputDirectory: '<rootDir>/test-artifacts/jest',
            outputName: 'jest-junit.xml',
            addFileAttribute: 'true',
            reportTestSuiteErrors: 'true',
          },
        ],
      ]
    : ['default'],
  passWithNoTests: true,
};

export default config;
