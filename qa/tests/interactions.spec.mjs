// The things tenants click and type into: pickers, fill-in templates, copy
// buttons and the menu. Tests are generated from what each page contains, so a
// new scenario page is covered as soon as it exists.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { ROOT, visitorPages } from '../lib/site.mjs';
import { watch } from './helpers.mjs';

const pages = visitorPages().map((file) => {
  const html = readFileSync(join(ROOT, file), 'utf8');
  // Text blanks only; radios and checkboxes that share a data-field are a group, not a mirror.
  const fields = [...html.matchAll(/<input\b[^>]*>/g)]
    .filter((m) => !/type="(radio|checkbox)"/.test(m[0]))
    .map((m) => m[0].match(/data-field="([^"]+)"/)?.[1])
    .filter(Boolean);
  return {
    file,
    hasPicker: /role="radio"/.test(html),
    repeatedFields: [...new Set(fields.filter((f, i) => fields.indexOf(f) !== i))],
    hasCopy: /class="copy-btn/.test(html),
    hasNav: /class="nav-toggle"/.test(html),
  };
});

for (const { file, hasPicker, repeatedFields, hasCopy } of pages) {
  test.describe(file, () => {
    test.skip(!hasPicker && !repeatedFields.length && !hasCopy, 'no interactive widgets');

    if (hasPicker) {
      test('picker: choosing an option selects it and only it', async ({ page, baseURL }) => {
        const watcher = await watch(page, baseURL);
        await page.goto(file);
        const groups = page.locator('[role="radiogroup"]');
        expect(await groups.count()).toBeGreaterThan(0);
        for (const group of await groups.all()) {
          const radios = group.locator('[role="radio"]');
          await expect(group.locator('[role="radio"][aria-checked="true"]'), 'one option is selected to begin with').toHaveCount(1);
          for (const radio of await radios.all()) {
            // Click the option's marker, not its centre: one option holds a link.
            await radio.click({ position: { x: 12, y: 12 } });
            await expect(radio).toHaveAttribute('aria-checked', 'true');
            await expect(group.locator('[role="radio"][aria-checked="true"]')).toHaveCount(1);
          }
        }
        watcher.expectClean();
      });
    }

    if (repeatedFields.length) {
      test('templates: typing in one blank fills every matching blank', async ({ page, baseURL }) => {
        const watcher = await watch(page, baseURL);
        await page.goto(file);
        let exercised = 0;
        for (const name of repeatedFields) {
          const inputs = page.locator(`input[data-field="${name}"]:not([type="radio"]):not([type="checkbox"]):visible`);
          if ((await inputs.count()) < 2) continue; // the rest are in a section the picker has hidden
          const value = `QA ${name}`;
          await inputs.first().fill(value);
          for (const input of await inputs.all()) await expect(input, `data-field="${name}"`).toHaveValue(value);
          exercised++;
        }
        expect(exercised, 'at least one repeated blank was visible to test').toBeGreaterThan(0);
        watcher.expectClean();
      });
    }

    if (hasCopy) {
      test('copy buttons put the filled-in text on the clipboard', async ({ page, context, baseURL }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        const watcher = await watch(page, baseURL);
        await page.goto(file);
        const buttons = page.locator('.copy-btn:visible');
        expect(await buttons.count()).toBeGreaterThan(0);
        for (const [i, button] of (await buttons.all()).entries()) {
          const targetId = await button.getAttribute('data-copy-target');
          const blank = targetId ? page.locator(`#${targetId} input.fill:visible`).first() : null;
          const marker = `QA-COPY-${i}`;
          if (blank && (await blank.count())) await blank.fill(marker);
          await page.evaluate(() => navigator.clipboard.writeText(''));
          await button.click();
          await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { message: `copy button ${i + 1} wrote nothing` }).not.toBe('');
          const copied = await page.evaluate(() => navigator.clipboard.readText());
          expect(copied.length, 'copied text is suspiciously short').toBeGreaterThan(40);
          expect(copied, 'copied text still contains HTML').not.toMatch(/<\/?(input|span|p|br)\b/);
          if (blank && (await blank.count())) expect(copied, 'copied text is missing what was typed into the template').toContain(marker);
        }
        watcher.expectClean();
      });
    }
  });
}

// The header is stamped into every page by scripts/apply_nav.py, so two pages
// at different folder depths are enough to cover it.
for (const file of ['index.html', 'scenarios/mold.html', 'scenarios/security-deposit/index.html']) {
  test.describe(`menu on ${file}`, () => {
    test('phone: Menu opens the drawer, Escape closes it', async ({ page, baseURL }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      const watcher = await watch(page, baseURL);
      await page.goto(file);
      const toggle = page.locator('.nav-toggle');
      await expect(toggle).toBeVisible();
      await expect(toggle).toBeInViewport({ ratio: 1 });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const firstLink = page.locator('#site-nav a:visible').first();
      await expect(firstLink).toBeVisible();
      await expect(firstLink, 'drawer opened off-screen').toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      watcher.expectClean();
    });

    test('desktop: every menu link leads to a page that loads', async ({ page, baseURL, request }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await watch(page, baseURL);
      await page.goto(file);
      const group = page.locator('.nav-group-btn').first();
      await group.click();
      await expect(group).toHaveAttribute('aria-expanded', 'true');
      const hrefs = await page.locator('#site-nav a[href]').evaluateAll((as) => [...new Set(as.map((a) => a.href))]);
      expect(hrefs.length).toBeGreaterThan(5);
      for (const href of hrefs.filter((h) => h.startsWith(baseURL))) {
        const res = await request.get(href);
        expect(res.status(), href).toBe(200);
      }
    });
  });
}
