// Two projects:
//   pages  Hermetic. Loads every published page from a local server with all
//          third-party requests stubbed. Runs on every pull request.
//   live   Talks to the real GeoSearch and NYC Open Data APIs. Runs on pull
//          requests against the branch, and weekly against tenanttriagenyc.org.
//
// BASE_URL points the tests at a deployed site instead of a local server:
//   BASE_URL=https://tenanttriagenyc.org npx playwright test

import { defineConfig } from '@playwright/test';

const PORT = 4179;
const baseURL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '') + '/';
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: CI,
  reporter: CI ? [['github'], ['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]] : [['list']],
  use: {
    baseURL,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'pages', testMatch: /(pages|interactions|a11y)\.spec\.mjs$/, retries: CI ? 1 : 0 },
    // NYC Open Data has bad mornings (503s on trivial queries). Retry before calling it broken.
    { name: 'live', testMatch: /live\.spec\.mjs$/, retries: 2, timeout: 90_000, fullyParallel: false },
  ],
  webServer: process.env.BASE_URL ? undefined : {
    // The same server the README tells people to use.
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory ..`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !CI,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
