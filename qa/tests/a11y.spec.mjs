// axe-core scan of every published page against WCAG 2.1 A and AA.
// Automated scans catch contrast, missing labels, bad ARIA and landmark
// problems. They do not replace a keyboard and screen-reader pass.

import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { visitorPages } from '../lib/site.mjs';
import { watch } from './helpers.mjs';

// Violations that are known and waiting on a decision, so they do not block
// unrelated pull requests. Each entry is a debt: fix the page, then delete the
// line. The test fails if an entry here no longer reproduces.
const KNOWN = {
  // The "Non-renewal of my lease" picker option is a <button role="radio"> with
  // a link to the non-renewal guide inside it. A link cannot live inside a
  // button; fixing it means rewording that option, which is a copy decision.
  'scenarios/retaliation.html': ['nested-interactive'],
};

for (const file of [...visitorPages(), '404.html']) {
  test(`${file} has no WCAG 2.1 AA violations`, async ({ page, baseURL }) => {
    await watch(page, baseURL);
    await page.goto(file, { waitUntil: 'load' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const known = KNOWN[file] ?? [];
    const found = violations.map((v) => v.id);
    expect(known.filter((id) => !found.includes(id)), 'listed in KNOWN but no longer reproduces; delete the entry').toEqual([]);
    const summary = violations.filter((v) => !known.includes(v.id)).map((v) =>
      `${v.id} (${v.impact}): ${v.help}\n` +
      v.nodes.slice(0, 5).map((n) => `    ${n.target.join(' ')}${n.failureSummary ? '  — ' + n.failureSummary.split('\n')[1]?.trim() : ''}`).join('\n') +
      (v.nodes.length > 5 ? `\n    …and ${v.nodes.length - 5} more` : ''));
    expect(summary, summary.join('\n')).toEqual([]);
  });
}
