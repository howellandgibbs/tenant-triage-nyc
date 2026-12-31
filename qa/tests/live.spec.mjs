// End-to-end check of the address lookup and the building report against the
// real NYC services: Planning Labs GeoSearch and NYC Open Data. Nothing is
// stubbed. This is the test that notices when the city changes an API, a CORS
// policy or a dataset out from under the site.
//
// A failure here on a pull request does not always mean the pull request is
// wrong; NYC Open Data has outages. The project retries twice before failing.

import { test, expect } from '@playwright/test';
import { allFiles } from '../lib/site.mjs';
import { watch } from './helpers.mjs';

// A large Brooklyn building with a long, stable HPD history.
const ADDRESS = '170 Hawthorne St';
const BOROUGH = /Brooklyn/i;

test('scenario page lookup: address search returns a building and its violations', async ({ page, baseURL }) => {
  const watcher = await watch(page, baseURL, { stub: false });
  await page.goto('scenarios/mold.html');

  await page.locator('#lookup-input').pressSequentially(ADDRESS, { delay: 30 });
  const suggestion = page.locator('.lookup-suggestion').filter({ hasText: BOROUGH }).first();
  await expect(suggestion, 'GeoSearch returned no Brooklyn suggestion').toBeVisible({ timeout: 20_000 });
  await suggestion.click();

  await expect(page.locator('#lookup-results'), 'violations never rendered').toHaveClass(/visible/, { timeout: 45_000 });
  await expect(page.locator('#lookup-status')).not.toHaveClass(/error/);
  await expect(page.locator('#lookup-summary')).toContainText(/violation/i);

  // The mold page filters to mold-related violations; widen to the full history.
  const showAll = page.locator('.lookup-filter-btn');
  if (await showAll.filter({ hasText: /Show all/ }).count()) await showAll.click();
  const violations = page.locator('.lookup-violation');
  await expect(violations.first()).toBeVisible();

  // Each row should be the translated, readable form, not HPD's raw record.
  const first = violations.first();
  await expect(first.locator('.lookup-state-pill')).toHaveText(/\S/);
  await expect(first.locator('.lookup-violation-desc')).toHaveText(/[a-z]{3}/);
  await expect(first.locator('.id-value')).toHaveText(/^\d+$/);

  // Pinning a violation puts it in "Your case".
  await first.locator('.lookup-pin-btn').click();
  await expect(page.locator('.saved-violations-panel').first()).toContainText(/1 violation pinned/);

  watcher.expectClean();
});

test('building report: every section loads from city records', async ({ page, baseURL }) => {
  const watcher = await watch(page, baseURL, { stub: false });
  await page.goto('building/');

  await page.locator('#report-input').pressSequentially(ADDRESS, { delay: 30 });
  const suggestion = page.locator('#report-suggestions [role="option"], #report-suggestions li').filter({ hasText: BOROUGH }).first();
  await expect(suggestion, 'GeoSearch returned no Brooklyn suggestion').toBeVisible({ timeout: 20_000 });
  await suggestion.click();

  await expect(page.locator('#report')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#report-address')).toContainText(/Hawthorne/i);
  await expect(page.locator('#report-bbl')).toHaveText(/^\d{10}$/);
  expect(new URL(page.url()).searchParams.get('bbl'), 'report URL should carry the building id so it can be shared').toMatch(/^\d{10}$/);

  for (const id of ['repairs', 'complaints', 'court', 'evictions', 'safety', 'owner', 'stabilized']) {
    const body = page.locator(`#${id} .section-body`);
    await expect(body.locator('.section-loading'), `"${id}" never finished loading`).toHaveCount(0, { timeout: 60_000 });
    await expect(body.locator('.section-error'), `"${id}" could not reach its data source`).toHaveCount(0);
    await expect(body, `"${id}" is empty`).toHaveText(/\S/);
  }

  // Only failures of our own files and uncaught errors count here; a 4xx from a
  // city API is already reported above as a section that could not load.
  expect(watcher.problems.filter((p) => !/^console error: Failed to load resource/.test(p))).toEqual([]);
});

test('old shared link: hpd-lookup.html?q= opens the report for that address', async ({ page, baseURL }) => {
  await watch(page, baseURL, { stub: false });
  await page.goto('hpd-lookup.html?q=' + encodeURIComponent(ADDRESS + ', Brooklyn'));
  await page.waitForURL(/\/building\//);
  await expect(page.locator('#report'), 'the report never opened for the shared address').toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#report-address')).toContainText(/Hawthorne/i);
  // The address form of the link is swapped for the building-id form.
  await expect.poll(() => new URL(page.url()).searchParams.get('bbl')).toMatch(/^\d{10}$/);
});

// Only meaningful against the deployed site: a local server serves every file
// in the repo, GitHub Pages serves everything _config.yml does not exclude.
test('production: development files are not published', async ({ request, baseURL }) => {
  test.skip(!process.env.BASE_URL, 'needs BASE_URL pointing at a deployed site');
  for (const path of ['lookup-test.html', 'og-image-template.html', 'organizing/', 'claude/plans/BUILDING-REPORT-PLAN.md', 'qa/package.json', 'qa/static.mjs']) {
    const res = await request.get(new URL(path, baseURL).href);
    expect(res.status(), `${path} is reachable on the live site; check exclude: in _config.yml`).toBe(404);
  }
  // And the one thing that must not be excluded.
  const bundlePath = allFiles().find((f) => /^vendor\/hpd-lookup-[\d.]+\.js$/.test(f));
  const bundle = await request.get(new URL(bundlePath, baseURL).href);
  expect(bundle.status(), 'the vendored lookup bundle is missing from the live site').toBe(200);
});
