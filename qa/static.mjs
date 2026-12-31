#!/usr/bin/env node
// Static checks for the site. No browser, no dependencies, no network.
//
//   node qa/static.mjs
//
// Exits 1 if anything fails. Each check below names the mistake it exists to
// catch; all of them are things that have gone wrong on this site or would
// ship silently because there is no build step.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import {
  ORIGIN, ROOT, allFiles, isExcluded, publicPath, publishedPages, readExcludes, visitorPages,
} from './lib/site.mjs';

const failures = [];
const fail = (check, where, msg) => failures.push({ check, where, msg });

const excludes = readExcludes();
const files = allFiles();
const fileSet = new Set(files);
const pages = publishedPages();
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

// Markup with comments, scripts and styles blanked out, so a link inside a JS
// string or a commented-out block is not mistaken for a real one. Line breaks
// are kept so reported line numbers stay right.
const blank = (s) => s.replace(/[^\n]/g, ' ');
function markupOnly(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.replace(/>([\s\S]*)<\/script>/i, (_, body) => '>' + blank(body) + '</script>'))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blank);
}
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

const markup = new Map(pages.map((p) => [p, markupOnly(read(p))]));
const idsOf = new Map();
function ids(file) {
  if (!idsOf.has(file)) {
    const text = markup.get(file) ?? markupOnly(read(file));
    idsOf.set(file, new Set([...text.matchAll(/\s(?:id|name)=["']([^"']+)["']/g)].map((m) => m[1])));
  }
  return idsOf.get(file);
}

/** Resolve a site-internal URL to the repo file it would be served from, or null. */
function resolveInternal(fromFile, url) {
  let path = url.split('#')[0].split('?')[0];
  if (path === '') return fromFile;
  path = path.startsWith('/') ? posix.normalize(path).slice(1) : posix.normalize(posix.join(posix.dirname(fromFile), path));
  if (path === '' || path === '.') path = 'index.html';
  if (path.startsWith('..')) return null;
  const candidates = path.endsWith('/')
    ? [path + 'index.html']
    : [path, path + '.html', path + '/index.html']; // GitHub Pages serves /about for about.html
  return candidates.find((c) => fileSet.has(c)) ?? null;
}

// ── 1. Internal links, assets and anchors ────────────────────────────────────
// Catches: a renamed or deleted page, a typo'd href, a #anchor whose heading
// was reworded, a link from the public site into a page that is not published.
for (const page of pages) {
  const text = markup.get(page);
  for (const m of text.matchAll(/\s(href|src|action|poster)=["']([^"']*)["']/g)) {
    const url = decode(m[2].trim());
    const where = `${page}:${lineOf(text, m.index)}`;
    if (url === '' || /^(https?:|mailto:|tel:|sms:|data:|javascript:|blob:)/i.test(url) || url.startsWith('//')) continue;
    const target = resolveInternal(page, url);
    if (!target) { fail('links', where, `${m[1]}="${url}" points at a file that does not exist`); continue; }
    if (isExcluded(target, excludes)) { fail('links', where, `${m[1]}="${url}" points at ${target}, which _config.yml keeps off the published site`); continue; }
    const hash = url.includes('#') ? decodeURIComponent(url.split('#')[1]) : '';
    if (hash && target.endsWith('.html') && !ids(target).has(hash)) {
      fail('links', where, `${m[1]}="${url}": no element with id="${hash}" in ${target}`);
    }
  }
  // Absolute links back to our own domain should resolve too.
  for (const m of text.matchAll(/\shref=["']https?:\/\/(?:www\.)?tenanttriagenyc\.org([^"'#?]*)[^"']*["']/g)) {
    if (/<link[^>]*$/.test(text.slice(0, m.index).split('\n').pop())) continue; // canonical, checked below
    if (!resolveInternal('index.html', m[1] || '/')) {
      fail('links', `${page}:${lineOf(text, m.index)}`, `links to ${ORIGIN}${m[1]}, which is not a page on the site`);
    }
  }
}

// ── 2. Page metadata ─────────────────────────────────────────────────────────
// Catches: a new page copied from an old one with the old title, description
// or canonical URL still on it; a page shipped with no <h1> or two of them.
const titles = new Map();
for (const page of visitorPages()) {
  const html = read(page);
  const text = markup.get(page);
  const head = html.slice(0, html.indexOf('</head>'));
  const title = head.match(/<title>([^<]*)<\/title>/i)?.[1].trim();
  const desc = head.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)?.[1].trim();
  const canonical = head.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']/i)?.[1];
  const noindex = /<meta\s+name=["']robots["'][^>]*noindex/i.test(head);
  if (!/<html[^>]*\slang=/i.test(html)) fail('metadata', page, 'missing <html lang>');
  if (!/<meta\s+name=["']viewport["']/i.test(head)) fail('metadata', page, 'missing viewport meta tag');
  if (!title) fail('metadata', page, 'missing <title>');
  else {
    if (titles.has(title)) fail('metadata', page, `same <title> as ${titles.get(title)}: "${title}"`);
    titles.set(title, page);
  }
  if (!desc) fail('metadata', page, 'missing meta description');
  if (!noindex) {
    const want = ORIGIN + publicPath(page);
    if (!canonical) fail('metadata', page, `missing canonical link (expected ${want})`);
    else if (canonical !== want) fail('metadata', page, `canonical is ${canonical}, expected ${want}`);
  }
  const h1s = [...text.matchAll(/<h1[\s>]/gi)].length;
  // The building report swaps between a search view and a report view, one h1 each.
  if (h1s === 0) fail('metadata', page, 'no <h1>');
  const ogImage = head.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']*)["']/i)?.[1];
  if (ogImage && ogImage.startsWith(ORIGIN) && !resolveInternal('index.html', ogImage.slice(ORIGIN.length))) {
    fail('metadata', page, `og:image ${ogImage} does not exist in the repo`);
  }
}

// ── 3. Sitemap ───────────────────────────────────────────────────────────────
// Catches: a page shipped without being added to sitemap.xml, and a sitemap
// entry left behind after a page is removed or pulled back out of publication.
{
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const listed = new Set();
  for (const loc of locs) {
    if (!loc.startsWith(ORIGIN)) { fail('sitemap', 'sitemap.xml', `${loc} is not on ${ORIGIN}`); continue; }
    const target = resolveInternal('index.html', loc.slice(ORIGIN.length) || '/');
    if (!target) fail('sitemap', 'sitemap.xml', `${loc} does not match any page in the repo`);
    else if (isExcluded(target, excludes)) fail('sitemap', 'sitemap.xml', `${loc} is listed but ${target} is excluded in _config.yml`);
    else {
      if (loc !== ORIGIN + publicPath(target)) fail('sitemap', 'sitemap.xml', `${loc} should be written ${ORIGIN + publicPath(target)}`);
      listed.add(target);
    }
  }
  for (const page of visitorPages()) {
    const noindex = /<meta\s+name=["']robots["'][^>]*noindex/i.test(read(page));
    if (!noindex && !listed.has(page)) fail('sitemap', page, 'published and indexable, but not in sitemap.xml');
    if (noindex && listed.has(page)) fail('sitemap', page, 'marked noindex but listed in sitemap.xml');
  }
}

// ── 4. What gets published ───────────────────────────────────────────────────
// Catches: tooling that would ship as public URLs because committing a file
// here publishes it, and an exclude entry that no longer matches anything.
{
  for (const mustExclude of ['qa/', 'claude/', 'node_modules/', 'lookup-test.html', 'og-image-template.html']) {
    if (!excludes.includes(mustExclude)) fail('publishing', '_config.yml', `"${mustExclude}" must be listed under exclude:`);
  }
  if (excludes.some((e) => e === 'vendor/' || e === 'vendor')) fail('publishing', '_config.yml', 'vendor/ must not be excluded; the lookup loads it at runtime');
  for (const f of files) {
    if (/(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|.*\.spec\.[cm]?js|.*\.test\.[cm]?js)$/.test(f) && !isExcluded(f, excludes)) {
      fail('publishing', f, 'looks like tooling but is not excluded in _config.yml, so it would be published');
    }
  }
}

// ── 5. Vendored hpd-lookup bundle ────────────────────────────────────────────
// Catches: a version bump that updated one import and missed another, or left
// the old bundle (or no bundle) behind.
{
  const bundles = files.filter((f) => /^vendor\/hpd-lookup-[\d.]+\.js$/.test(f));
  if (bundles.length !== 1) fail('vendor', 'vendor/', `expected exactly one hpd-lookup bundle, found ${bundles.length}: ${bundles.join(', ') || 'none'}`);
  for (const f of files.filter((x) => /\.(js|mjs|html)$/.test(x) && !x.startsWith('vendor/') && !x.startsWith('qa/'))) {
    const src = read(f);
    for (const m of src.matchAll(/vendor\/(hpd-lookup-[\d.]+\.js)/g)) {
      if (!bundles.includes('vendor/' + m[1])) fail('vendor', `${f}:${lineOf(src, m.index)}`, `imports vendor/${m[1]}, which is not the checked-in bundle (${bundles.join(', ')})`);
    }
  }
}

// ── 6. Phone links ───────────────────────────────────────────────────────────
// Catches: a number corrected in the visible text but not in the tel: link
// (or the reverse), so tapping it dials somewhere other than what is shown.
{
  const keypad = (s) => s.toUpperCase().replace(/[A-Z]/g, (c) => '22233344455566677778889999'[c.charCodeAt(0) - 65]);
  const strip1 = (d) => (d.length === 11 && d.startsWith('1') ? d.slice(1) : d);
  for (const page of pages) {
    const text = markup.get(page);
    for (const m of text.matchAll(/<a\b[^>]*\shref=["']tel:([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const where = `${page}:${lineOf(text, m.index)}`;
      const href = m[1];
      const digits = href.replace(/^\+/, '');
      if (!/^\+?\d+$/.test(href)) { fail('phones', where, `tel:${href} should be digits only`); continue; }
      if (!(digits.length === 3 || digits.length === 10 || (digits.length === 11 && digits.startsWith('1')))) {
        fail('phones', where, `tel:${href} is not a 3-, 10- or 11-digit number`);
        continue;
      }
      const label = m[2].replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
      // Numbers as written for people: 212-555-0100, (212) 555-0100, 1-800-75-CONED.
      const shown = [...label.matchAll(/(?:1[-.\s])?\(?\d{3}\)?[-.\s]\w{2,4}[-.\s]\w{3,5}\b/g)]
        .map((x) => strip1(keypad(x[0]).replace(/\D/g, '')))
        .filter((d) => d.length === 10);
      if (shown.length && !shown.includes(strip1(digits))) {
        fail('phones', where, `link text shows ${label.trim().replace(/\s+/g, ' ')} but dials tel:${href}`);
      }
    }
  }
}

// ── 7. Scripts parse ─────────────────────────────────────────────────────────
// Catches: a syntax error in a .js file or an inline <script>, which on a page
// with no build step would otherwise only show up as a dead page in production.
{
  const tmp = mkdtempSync(join(tmpdir(), 'ttnyc-qa-'));
  let n = 0;
  const check = (source, isModule, where) => {
    const file = join(tmp, `s${n++}.${isModule ? 'mjs' : 'cjs'}`);
    writeFileSync(file, source);
    try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); }
    catch (e) {
      const detail = String(e.stderr).split('\n').find((l) => /Error/.test(l)) ?? 'syntax error';
      fail('scripts', where, detail.trim());
    }
  };
  try {
    for (const f of files.filter((x) => x.endsWith('.js') && !x.startsWith('qa/') && !isExcluded(x, excludes))) {
      const src = read(f);
      check(src, /^\s*(import|export)\s/m.test(src), f);
    }
    for (const page of pages) {
      const html = read(page).replace(/<!--[\s\S]*?-->/g, blank);
      for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        const [, attrs, body] = m;
        if (!body.trim() || /\ssrc=/.test(attrs)) continue;
        const where = `${page}:${lineOf(html, m.index)}`;
        const type = attrs.match(/\stype=["']([^"']+)["']/)?.[1] ?? 'text/javascript';
        if (/json/.test(type)) {
          try { JSON.parse(body); } catch (e) { fail('scripts', where, `invalid JSON in <script type="${type}">: ${e.message}`); }
        } else if (type === 'module' || /javascript/.test(type)) {
          check(body, type === 'module', where);
        }
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ── 8. Every scenario page wires up the lookup it shows ──────────────────────
// Catches: a page that has the lookup markup but never loads lookup.js or
// calls initLookup(), which renders an address box that does nothing.
for (const page of pages) {
  const html = read(page);
  const hasBox = /id=["']lookup-input["']/.test(markupOnly(html));
  const loads = /<script[^>]*type=["']module["'][^>]*src=["'][^"']*lookup\.js["']/.test(html);
  const calls = /initLookup\s*\(/.test(html);
  if (hasBox && !(loads && calls)) fail('lookup', page, 'has the address lookup box but does not load lookup.js and call initLookup()');
  if (!hasBox && calls) fail('lookup', page, 'calls initLookup() but has no #lookup-input');
}

// ── Report ───────────────────────────────────────────────────────────────────
const checks = ['links', 'metadata', 'sitemap', 'publishing', 'vendor', 'phones', 'scripts', 'lookup'];
console.log(`Static checks over ${pages.length} published pages\n`);
for (const c of checks) {
  const these = failures.filter((f) => f.check === c);
  console.log(`${these.length ? '✗' : '✓'} ${c}${these.length ? ` (${these.length})` : ''}`);
  for (const f of these) console.log(`    ${f.where}  ${f.msg}`);
}
if (failures.length) {
  console.log(`\n${failures.length} problem${failures.length === 1 ? '' : 's'} found.`);
  process.exit(1);
}
console.log('\nAll static checks passed.');
