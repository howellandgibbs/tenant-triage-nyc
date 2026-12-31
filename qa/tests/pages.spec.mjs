// Every published page loads without errors and fits a phone screen.

import { test, expect } from '@playwright/test';
import { publishedPages, visitorPages } from '../lib/site.mjs';
import { watch } from './helpers.mjs';

const visitor = new Set(visitorPages());
// Pages laid out as a fixed letter-size sheet for printing. They are meant to
// be wider than a phone, so the 375px check does not apply to them.
const PRINT_SHEETS = new Set(['flier.html']);

const stubs = publishedPages().filter((p) => !visitor.has(p) && p !== '404.html');

for (const file of [...visitor, '404.html']) {
  test.describe(file, () => {
    test('loads with no errors', async ({ page, baseURL }) => {
      const watcher = await watch(page, baseURL);
      const res = await page.goto(file, { waitUntil: 'load' });
      expect(res.status()).toBe(200);
      await expect(page).toHaveTitle(/\S/);
      await expect(page.locator('h1:visible').first()).toBeVisible();
      // Give deferred scripts (sidebar scroll-spy, lookup init) a beat to throw.
      await page.waitForTimeout(250);
      watcher.expectClean();
    });

    test('fits a 375px screen without sideways scrolling', async ({ page, baseURL }) => {
      test.skip(PRINT_SHEETS.has(file), 'fixed letter-size print sheet');
      await page.setViewportSize({ width: 375, height: 812 });
      await watch(page, baseURL);
      await page.goto(file, { waitUntil: 'load' });
      const overflow = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const wide = [...document.querySelectorAll('body *')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (!(r.width > 0 && r.right > width + 1)) return false;
            // Name the innermost culprit, and ignore the off-screen menu drawer.
            for (let a = el; a; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return false;
            return ![...el.children].some((c) => c.getBoundingClientRect().right > width + 1);
          })
          .map((el) => Object.assign(el, { qaText: el.textContent.trim().slice(0, 40) }))
          .slice(0, 5)
          .map((el) => `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}> "${el.qaText}"`);
        return { scrollWidth: document.documentElement.scrollWidth, width, wide };
      });
      expect(overflow.scrollWidth, `page is wider than the screen; overflowing: ${overflow.wide.join(', ')}`).toBeLessThanOrEqual(overflow.width + 1);
    });
  });
}

for (const file of stubs) {
  test(`${file} redirects and keeps the query string`, async ({ page, baseURL }) => {
    await watch(page, baseURL);
    await page.goto(`${file}?q=170+Hawthorne+St`, { waitUntil: 'load' });
    await page.waitForURL((url) => !url.pathname.endsWith(file));
    expect(new URL(page.url()).search).toContain('q=170');
    await expect(page.locator('h1:visible').first()).toBeVisible();
  });
}
