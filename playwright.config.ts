import { defineConfig, devices } from '@playwright/test';

const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 4173);
const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 4174);

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.pw.ts',
  timeout: 30000,
  expect: { timeout: 10000 },
  workers: 2,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${webPort}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'bun tests/marketplace-server.ts',
      url: `http://127.0.0.1:${apiPort}/health`,
      env: {
        PLAYWRIGHT_WEB_PORT: String(webPort),
        PLAYWRIGHT_API_PORT: String(apiPort),
      },
      reuseExistingServer: false,
      timeout: 90000,
    },
    {
      command: `bun --cwd apps/web run dev --host 127.0.0.1 --port ${webPort} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${webPort}`,
      env: { TECHCONNECT_API_PROXY: `http://127.0.0.1:${apiPort}` },
      reuseExistingServer: false,
      timeout: 90000,
    },
  ],
});
