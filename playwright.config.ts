import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

// The authenticated specs sign a session cookie themselves (tests/e2e/fixtures.ts), so the test
// process and the server it starts must share the signing secret. A throw-away value for a local
// server that has no Firebase behind it; an already exported SESSION_SECRET wins.
process.env.SESSION_SECRET ||= 'e2e-only-session-secret-not-for-any-real-deployment';

/** Specs that run again on a phone and on the night sheet: the layout and the accessibility ones. */
const EVERY_SHEET = /(01-public-navigation|09-accessibility|10-authenticated)\.spec\.ts$/;
/** On a phone, « Le Brevet » leads through other menus: it is ridden there too. */
const PHONE = /(01-public-navigation|09-accessibility|10-authenticated|11-brevet|12-brevet-comite)\.spec\.ts$/;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30 * 1000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 15000,
    navigationTimeout: 30000,
    // Optional: run against a browser already on the machine (a Playwright build that does not match
    // the installed @playwright/test, or a system Chrome) instead of downloading another one.
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // A 375 × 812 phone (touch, mobile user agent): the screen of most members.
      name: 'mobile-375',
      testMatch: PHONE,
      use: { ...devices['Pixel 5'], viewport: { width: 375, height: 812 } },
    },
    {
      // The night sheet: the theme the site stores in localStorage, and the matching colour scheme.
      name: 'dark',
      testMatch: EVERY_SHEET,
      use: {
        ...devices['Desktop Chrome'],
        colorScheme: 'dark',
        storageState: {
          cookies: [],
          origins: [{ origin: new URL(BASE_URL).origin, localStorage: [{ name: 'cc_blanmont_theme', value: 'dark' }] }],
        },
      },
    },
  ],
  webServer: {
    command: 'npm run start',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    env: { ...(process.env as Record<string, string>), SESSION_SECRET: process.env.SESSION_SECRET },
  },
});
