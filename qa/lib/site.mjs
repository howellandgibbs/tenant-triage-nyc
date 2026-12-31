// Shared view of the site for the QA checks: which files exist, and which of
// them GitHub Pages actually publishes (everything not listed under `exclude:`
// in _config.yml). No dependencies.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGIN = 'https://tenanttriagenyc.org';

const SKIP_DIRS = new Set(['node_modules', 'test-results', 'playwright-report']);

/** Paths listed under `exclude:` in _config.yml, e.g. ['lookup-test.html', 'claude/']. */
export function readExcludes() {
  const lines = readFileSync(join(ROOT, '_config.yml'), 'utf8').split('\n');
  const out = [];
  let inExclude = false;
  for (const line of lines) {
    if (/^exclude:\s*$/.test(line)) { inExclude = true; continue; }
    if (inExclude && /^\S/.test(line)) inExclude = false;
    const m = inExclude && line.match(/^\s+-\s+(\S+)/);
    if (m) out.push(m[1]);
  }
  return out;
}

export function isExcluded(path, excludes = readExcludes()) {
  return excludes.some((e) => (e.endsWith('/') ? path.startsWith(e) : path === e));
}

/** Every file in the repo (posix-style relative paths), skipping dot-dirs and installs. */
export function allFiles(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) allFiles(full, out);
    else out.push(relative(ROOT, full).split(sep).join('/'));
  }
  return out;
}

/** HTML pages that ship to tenanttriagenyc.org. */
export function publishedPages() {
  const excludes = readExcludes();
  return allFiles().filter((f) => f.endsWith('.html') && !isExcluded(f, excludes)).sort();
}

/** Published pages a visitor is meant to land on (not the 404 or redirect stubs). */
export function visitorPages() {
  return publishedPages().filter((f) => {
    if (f === '404.html') return false;
    const html = readFileSync(join(ROOT, f), 'utf8');
    return !/http-equiv=["']refresh["']|location\.replace\(/i.test(html.slice(0, html.indexOf('</head>')));
  });
}

/** The public URL path a file is served at: about.html -> /about, building/index.html -> /building/. */
export function publicPath(file) {
  if (file === 'index.html') return '/';
  if (file.endsWith('/index.html')) return '/' + file.slice(0, -'index.html'.length);
  return '/' + file.replace(/\.html$/, '');
}
