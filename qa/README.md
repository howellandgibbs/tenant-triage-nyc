# Automated QA

Checks that run on every pull request and every Monday, so a broken link, a
dead copy button or a change on the city's side is caught before a tenant
finds it. Everything here is tooling: `qa/` is excluded in `_config.yml` and
is not part of the published site.

## What runs

| Check | Command | What it catches |
|---|---|---|
| Static | `node qa/static.mjs` | Links and `#anchors` that go nowhere, links into unpublished pages, pages missing from `sitemap.xml`, wrong or missing title, description and canonical, tooling that would be published by accident, a vendored-bundle bump that missed an import, a phone number whose text and `tel:` link disagree, JavaScript that does not parse. No dependencies, no network, about a second. |
| Browser | `npm run browser` | Every published page loads with no script errors, no missing files and no requests to a host that is not on the allowlist; nothing scrolls sideways at 375px; pickers, fill-in templates, copy buttons and the menu work. Third-party requests are stubbed, so this does not depend on anyone else being up. |
| Accessibility | (part of Browser) | axe-core against WCAG 2.1 A and AA on every page. |
| Live lookup | `npm run live` | The address lookup and the building report, end to end against the real GeoSearch and NYC Open Data APIs. On Mondays it also confirms that development files are not reachable on the live site. |

The weekly watcher in `tenant-triage-watch` is separate and covers a
different question: whether the *content* (phone numbers, laws, programs) has
gone stale. Nothing here checks external links or facts.

## Running it

```bash
node qa/static.mjs            # no install needed

cd qa
npm install
npx playwright install chromium
npm test                      # static + browser + accessibility
npm run live                  # real NYC APIs
```

The browser tests start their own local server. To aim them at a deployed
site instead:

```bash
BASE_URL=https://tenanttriagenyc.org npx playwright test
```

## When a check fails

- **Static** prints the file, the line and what is wrong.
- **Browser, accessibility, live:** on GitHub, open the failed run and
  download the report artifact; it has a screenshot and a step-by-step trace
  for each failure. Locally, the failure output names the trace file.
- **Live lookup** talks to services this project does not run. NYC Open Data
  has bad mornings. The tests retry twice; if a pull request fails only here
  and the change did not touch the lookup, re-run the job before digging.

## When you add or change things

- **A new page** is picked up automatically by every check. It needs a title,
  a description, a canonical URL and a `sitemap.xml` entry, or Static fails.
- **A page that should not ship yet** goes under `exclude:` in `_config.yml`.
  Static then fails if a published page links to it.
- **A new third-party host** (a font, a script, an API) fails the browser
  tests until it is added to `ALLOWED_HOSTS` in `tests/helpers.mjs`. That is
  on purpose: the site tells tenants nothing is sent anywhere.
- **A known accessibility issue waiting on a decision** goes in `KNOWN` in
  `tests/a11y.spec.mjs` with a reason. The test fails once the issue is gone,
  as a reminder to delete the entry.
- **A page laid out as a print sheet** goes in `PRINT_SHEETS` in
  `tests/pages.spec.mjs` to skip the phone-width check.
