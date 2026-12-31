import { expect } from '@playwright/test';

// Every host a page on this site is allowed to contact. Anything else is a
// third party that was not there before, on a site that tells tenants nothing
// is sent anywhere. Adding a host here should be a deliberate decision.
export const ALLOWED_HOSTS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'static.cloudflareinsights.com',   // Cloudflare Web Analytics (cookieless)
  'cloudflareinsights.com',
  'geosearch.planninglabs.nyc',      // address autocomplete
  'data.cityofnewyork.us',           // NYC Open Data
];

/**
 * Watch a page for anything going wrong while it loads and runs.
 * With `stub: true`, third-party requests never leave the machine: they get an
 * empty 200, so the run does not depend on Google Fonts or Cloudflare being up.
 * That includes the web font, so pages are laid out in whatever fallback font
 * the machine has (wider on Linux than macOS). A layout that only fits in
 * Public Sans fails here, which is what a tenant sees when the font is slow.
 */
export async function watch(page, baseURL, { stub = true } = {}) {
  const origin = new URL(baseURL).origin;
  const problems = [];
  const strangers = new Set();

  page.on('pageerror', (err) => problems.push(`uncaught error: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(origin) && res.status() >= 400) problems.push(`${res.status()} for ${url.slice(origin.length)}`);
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(origin)) problems.push(`failed to load ${url.slice(origin.length)}`);
  });

  await page.route((url) => url.origin !== origin && /^https?:$/.test(url.protocol), async (route) => {
    const url = new URL(route.request().url());
    if (!ALLOWED_HOSTS.includes(url.hostname)) strangers.add(url.hostname);
    if (!stub) return route.continue();
    const type = route.request().resourceType();
    const contentType = type === 'stylesheet' ? 'text/css' : type === 'script' ? 'text/javascript' : 'application/json';
    return route.fulfill({ status: 200, contentType, body: contentType === 'application/json' ? '[]' : '' });
  });

  return {
    problems,
    expectClean() {
      expect([...strangers], 'contacted a host that is not on the allowlist in qa/tests/helpers.mjs').toEqual([]);
      expect(problems, 'errors while the page loaded and ran').toEqual([]);
    },
  };
}
