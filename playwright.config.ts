import { defineConfig, devices } from '@playwright/test';

// Ports of their own: a fresh origin with no keys or chats, and clear of the
// dev servers (3000s) and the hand-run mock (3999). Another checkout's run on
// the same machine takes others (E2E_APP_PORT, E2E_MOCK_PORT), or it would be
// served the build already listening there.
const APP_PORT = Number(process.env.E2E_APP_PORT || 4318);
const MOCK_PORT = Number(process.env.E2E_MOCK_PORT || 4399);

const PHONE = '**/*.phone.spec.ts';
const A11Y = '**/a11y.*';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Half the cores is Playwright's own choice. Three quarters was fastest here (8 cores); all of
  // them was slower again.
  workers: process.env.CI ? undefined : '75%',
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    // The production build registers a service worker, which would serve a
    // stale build to the next run.
    serviceWorkers: 'block',
    // Recording every test costs a quarter of the run. On a machine at hand, run the one that
    // failed again with `--trace=on`.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  // Every journey in Chrome's engine and in Safari's, where an iPhone's own browser is. The
  // accessibility scans read the page, not the browser, so they run once.
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'], testIgnore: PHONE },
    { name: 'phone', use: devices['Pixel 7'], testMatch: PHONE },
    { name: 'safari', use: devices['Desktop Safari'], testIgnore: [PHONE, A11Y] },
    { name: 'iphone', use: devices['iPhone 15'], testMatch: PHONE, testIgnore: A11Y },
  ],
  webServer: [
    {
      command: `bunx tsx e2e/mock/server.ts`,
      env: { PORT: String(MOCK_PORT) },
      url: `http://localhost:${MOCK_PORT}/v1/models`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `bun run build && bunx vite preview --port ${APP_PORT} --strictPort`,
      url: `http://localhost:${APP_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});

export const MOCK_URL = `http://localhost:${MOCK_PORT}/v1`;
