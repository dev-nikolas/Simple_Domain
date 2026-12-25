import { defineConfig } from '@playwright/test';

const isLive = process.env.E2E_LIVE === '1';
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const parsedBaseUrl = new URL(baseURL);
const webServerPort = parsedBaseUrl.port || (parsedBaseUrl.protocol === 'https:' ? '443' : '80');

export default defineConfig({
  testDir: './tests_e2e/specs',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'tests_e2e/report' }]]
    : [['list']],
  timeout: isLive ? 60_000 : 30_000,
  expect: {
    timeout: isLive ? 15_000 : 8_000,
  },
  // Por defecto solo se ejecutan specs @mock deterministas; usar E2E_LIVE=1 para incluir @live.
  grepInvert: isLive ? undefined : /@live/,
  webServer: isLive
    ? undefined
    : {
        command: `npx vite preview --host 127.0.0.1 --port ${webServerPort} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    ignoreHTTPSErrors: true,
    actionTimeout: 10_000,
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'desktop-wide',
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile-chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  outputDir: 'tests_e2e/test-results',
});
