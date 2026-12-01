import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // The suites mutate the same isolated database; serialize fixture changes.
  workers: 1,
  use: {
    baseURL: 'http://localhost:3210',
    browserName: 'chromium',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    screenshot: 'off',
    trace: 'off',
  },
  webServer: {
    command: 'PORT=3210 node scripts/start.mjs',
    env: { BETTER_AUTH_URL: 'http://localhost:3210', BETTER_AUTH_SECRET: 'isolated-e2e-secret-at-least-32-characters', AUTH_GOOGLE_ID: 'isolated-e2e-client', AUTH_GOOGLE_SECRET: 'isolated-e2e-google-secret', PGDATABASE: 'event_cms_test', COVER_UPLOAD_DIR: resolve('.local-media/e2e-covers'), EVENT_PHOTO_UPLOAD_DIR: '.local-media/e2e-event-photos' },
    port: 3210,
    reuseExistingServer: false,
    timeout: 30000,
  },
});
