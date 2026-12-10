import { defineConfig } from '@playwright/test';

import { configureTestEnvironment, testEnvironment } from './scripts/local-db-config';

configureTestEnvironment();

const testURL = new URL(testEnvironment.BETTER_AUTH_URL);

const baseURL = testURL.origin;

export default defineConfig({
  testDir: './tests/e2e',
  // The suites mutate the same isolated database; serialize fixture changes.
  workers: 1,
  use: {
    baseURL,
    browserName: 'chromium',
    screenshot: 'off',
    trace: 'off',
  },
  webServer: {
    command: 'node scripts/start.mjs',
    env: { PORT: testURL.port || '80' },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
  },
});
