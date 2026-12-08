// ============================================
// BUILDING REPORT — "Before you sign"
//
// Browser-only: address or listing URL -> NYC GeoSearch -> BBL/BIN ->
// parallel NYC Open Data (SODA) queries -> plain-language sections.
//
// Privacy: the only thing that goes in the URL is ?bbl= (and ?bin=).
// Pasted listing URLs are parsed here and never stored or sent anywhere
// except as a plain address to GeoSearch. Nothing is saved.
//
// The fetch layer (soda/fetchSection) is kept separate from rendering so it
// can be swapped for prebuilt per-BBL JSON later without touching the UI.
//
// Dataset quirks (checked live Oct 7, 2026):
//   - Always quote BBL/BIN literals; some datasets store them as text.
//   - DOB datasets: query by BIN. DOB complaint dates are MM/DD/YYYY text,
//     so they're sorted client-side.
//   - kj4p-ruqc has no bbl field; we use PLUTO for units and year built.
//   - Response times vary from 0.2s to 15s, so each section loads and
//     fails on its own.
// ============================================

import { searchAddresses, cleanDescription } from '../vendor/hpd-lookup-1.1.0.js';

const SODA = 'https://data.cityofnewyork.us/resource/';
// NYC Open Data app token. Not a secret: it identifies the site so requests
// aren't throttled with anonymous traffic. Same token as lookup.js.
const APP_TOKEN = 'qKIo8H5aS4uEv6qezAvg48xKb';
const TIMEOUT_MS = 25000;
const DEBOUNCE_MS = 250;
const RETRIES = 3;
const RETRY_WAIT_MS = 800;

// ---------- small helpers ----------
function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
  }
  (children || []).forEach(function (c) {
    if (c == null) return;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return node;
}
function p(text, cls) { return el('p', { class: cls || '', text: text }); }
function n(x) { const v = Number(x); return isNaN(v) ? 0 : v; }
function plural(count, one, many) { return Number(count).toLocaleString('en-US') + ' ' + (count === 1 ? one : (many || one + 's')); }
function fmtDate(value) {
  if (!value) return null;
  let d;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);       // MM/DD/YYYY
  const ymd = /^(\d{4})(\d{2})(\d{2})$/.exec(value);              // YYYYMMDD
  if (us) d = new Date(+us[3], +us[1] - 1, +us[2]);
  else if (ymd) d = new Date(+ymd[1], +ymd[2] - 1, +ymd[3]);
  else d = new Date(String(value).slice(0, 10) + 'T00:00:00');
  return isNaN(d) ? null : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
function isoDaysAgo(days) {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10) + 'T00:00:00';
}
function titleCase(s) {
  return String(s || '').toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); });
}
function sentence(s, max) {
  let t = String(s || '').trim().toLowerCase().replace(/''/g, '"'); // HPD writes stairwell ''a''
  const limit = max || 160;
  if (t.length > limit) t = t.slice(0, t.lastIndexOf(' ', limit)).replace(/[,;:]$/, '') + '\u2026';
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

// ---------- fetch layer ----------
const cache = new Map();
function soda(dataset, params) {
  const qs = Object.keys(params).map(function (k) {
    return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
  }).join('&');
  const url = SODA + dataset + '.json?' + qs + (APP_TOKEN ? '&$$app_token=' + APP_TOKEN : '');
  if (cache.has(url)) return cache.get(url);
  // NYC Open Data has bad stretches where any query can come back 503 or 429
  // within a second. Those are worth retrying quietly before the section
  // shows its "couldn't reach" state. Timeouts are not retried.
  function attempt(triesLeft, wait) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    return fetch(url, { signal: controller.signal })
      .finally(function () { clearTimeout(timer); })
      .then(function (r) {
        if ((r.status === 429 || r.status >= 500) && triesLeft > 0) {
          return new Promise(function (resolve) { setTimeout(resolve, wait); })
            .then(function () { return attempt(triesLeft - 1, wait * 2.5); });
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
  }
  const promise = attempt(RETRIES, RETRY_WAIT_MS);
  promise.catch(function () { cache.delete(url); });
  cache.set(url, promise);
  return promise;
}

// ---------- listing URL parsing ----------
// Link shapes checked against real listings, Dec 2026:
//   Zillow      /homedetails/155-14th-St-1-Brooklyn-NY-11215/442158101_zpid
//               (unit is a bare token: "1", "3CO", "FLOOR-3"; sometimes
//               "APT-3"; some slugs are just "Bronx-NY-10458", no address)
//   StreetEasy  /building/170-hawthorne-street-brooklyn
//               /building/bruckner-house            (named, no address)
//               /property/9989895-109-bruckner-boulevard-201
//               /rental/1234567                     (id only, no address)
const STREET_TYPES = /^(st|street|ave|avenue|av|rd|road|pl|place|blvd|boulevard|dr|drive|ct|court|ln|lane|ter|terrace|pkwy|parkway|hwy|highway|expy|expressway|tpke|turnpike|sq|square|plz|plaza|way|walk|row|loop|cres|crescent|cir|circle|aly|alley|slip|concourse|broadway|bowery|oval|mews|esplanade|promenade|path|close|heights|hts|park|bridge)$/i;
const DIRECTIONS = /^(n|s|e|w|north|south|east|west)$/i;

// Keep the house number and street, drop whatever follows (unit, city).
// Returns null when the tokens don't look like a street address.
function streetOnly(tokens) {
  if (!tokens.length || !/^\d/.test(tokens[0])) return null;
  let end = -1;
  for (let i = 1; i < tokens.length; i++) {
    // "Avenue J", "Ave X": the letter is the street name, not a unit
    if (/^(ave|avenue)$/i.test(tokens[i]) && /^[a-z]$/i.test(tokens[i + 1] || '') && !/^\d/.test(tokens[i - 1]) ) { end = i + 1; continue; }
    if (STREET_TYPES.test(tokens[i])) end = i;
  }
  if (end < 0) return null;
  // "Central Park W", "Prospect Park SW"
  if (DIRECTIONS.test(tokens[end + 1] || '') || /^(sw|se|nw|ne)$/i.test(tokens[end + 1] || '')) end += 1;
  return tokens.slice(0, end + 1).join(' ');
}

const SE_NAMED = 'That StreetEasy page goes by the building’s name, not its address. Type the street address instead (it’s listed under the building name).';
const SE_NO_ADDRESS = 'That StreetEasy link doesn’t include the address. Type the address shown under the listing title.';
const Z_NO_ADDRESS = 'That Zillow link doesn’t include a street address. Type the address instead, if the listing shows one.';

// GeoSearch ranks "150 4th Ave 11217" with Manhattan's 150 4th Ave first.
// When the link gave us a zip code, put the buildings in that zip on top.
export function preferZip(buildings, zip) {
  if (!zip) return buildings;
  return buildings.filter(function (b) { return b.postalCode === zip; })
    .concat(buildings.filter(function (b) { return b.postalCode !== zip; }));
}

// Returns { address, zip? } or { message } (for links we can't read an address from).
export function parseEntry(input) {
  const raw = (input || '').trim();
  if (!/^(https?:\/\/|www\.|[a-z0-9-]+\.com\/)/i.test(raw)) return { address: raw };
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { return { address: raw }; }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean).map(function (part) {
    try { return decodeURIComponent(part); } catch (e) { return part; } // "%234F" -> "#4F"
  });
  function tokens(slug) { return slug.split(/[-_\s]+/).filter(Boolean); }

  if (host === 'streeteasy.com' || host.endsWith('.streeteasy.com')) {
    if (parts[0] === 'building' && parts[1]) {
      // Slug ends in the borough or neighborhood, which helps the match: keep all of it.
      if (!/^\d/.test(parts[1])) return { message: SE_NAMED };
      return { address: tokens(parts[1]).join(' ') };
    }
    if (parts[0] === 'property' && parts[1]) {
      const street = streetOnly(tokens(parts[1].replace(/^\d+-/, '')));
      return street ? { address: street } : { message: SE_NAMED };
    }
    return { message: SE_NO_ADDRESS };
  }
  if (host === 'zillow.com' || host.endsWith('.zillow.com')) {
    const i = parts.indexOf('homedetails');
    if (i >= 0 && parts[i + 1]) {
      const zip = (/-NY-(\d{5})$/i.exec(parts[i + 1]) || [])[1];
      const t = tokens(parts[i + 1].replace(/-NY-\d{5}$/i, '')).filter(function (x) { return x.charAt(0) !== '#'; });
      const street = streetOnly(t);
      if (street) return { address: street + (zip ? ' ' + zip : ''), zip: zip || null };
      // No street type we recognize: drop labelled units and hope the city helps.
      if (/^\d/.test(t[0] || '')) return { address: t.join(' ').replace(/\b(APT|UNIT|STE|FL|FLOOR|PH)\s+[A-Z0-9]+/gi, '').replace(/\s+/g, ' ').trim() };
    }
    return { message: Z_NO_ADDRESS };
  }
  return { message: 'We can read StreetEasy and Zillow links. For anything else, type the building’s address.' };
}

// ---------- lookup panel (combobox) ----------
export function initSearch() {
  const form = document.getElementById('report-search');
  const input = document.getElementById('report-input');
  const list = document.getElementById('report-suggestions');
  const status = document.getElementById('report-status');
  let items = [];
  let highlighted = -1;
  let timer = null;

  function close() {
    list.innerHTML = '';
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    highlighted = -1;
  }
  function choose(i) {
    const b = items[i];
    if (!b) return;
    const others = items.filter(function (x, j) { return j !== i; });
    close();
    status.textContent = '';
    input.blur();
    showBuilding(b, { searched: b.displayLabel, alternatives: others });
  }
  function highlight(i) {
    highlighted = i;
    Array.from(list.children).forEach(function (li, j) {
      li.setAttribute('aria-selected', j === i ? 'true' : 'false');
    });
    if (i >= 0) input.setAttribute('aria-activedescendant', 'report-opt-' + i);
  }
  function show(buildings, note) {
    items = buildings;
    list.innerHTML = '';
    if (!buildings.length) {
      close();
      status.textContent = note || 'No NYC building matched that. Check the spelling, or add the borough.';
      return;
    }
    buildings.forEach(function (b, i) {
      const li = el('li', { id: 'report-opt-' + i, role: 'option', 'aria-selected': 'false', class: 'report-option' }, [
        el('span', { class: 'report-option-label', text: b.displayLabel.replace(/, NY, USA$/, '') }),
        el('span', { class: 'report-option-sub', text: [b.borough, b.postalCode].filter(Boolean).join(' · ') })
      ]);
      li.addEventListener('mousedown', function (e) { e.preventDefault(); choose(i); });
      list.appendChild(li);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    status.textContent = note || plural(buildings.length, 'match', 'matches') + '. Use the arrow keys to choose.';
  }
  function search(text, size, note, zip) {
    return searchAddresses(text, { maxSuggestions: zip ? size * 2 : size })
      .then(function (b) { b = preferZip(b, zip).slice(0, size); show(b, b.length ? note : null); })
      .catch(function () {
        close();
        status.textContent = 'The NYC address service isn’t responding right now. Try again in a minute.';
      });
  }

  input.addEventListener('input', function () {
    clearTimeout(timer);
    const value = input.value.trim();
    status.textContent = '';
    if (/^(https?:\/\/|www\.|[a-z0-9-]+\.com\/)/i.test(value)) { close(); return; } // links resolve on submit
    if (value.length < 3) { close(); return; }
    timer = setTimeout(function () { search(value, 5); }, DEBOUNCE_MS);
  });
  input.addEventListener('keydown', function (e) {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(highlighted + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(highlighted - 1, 0)); }
    else if (e.key === 'Enter' && highlighted >= 0) { e.preventDefault(); choose(highlighted); }
    else if (e.key === 'Escape') { close(); }
  });
  input.addEventListener('blur', function () { setTimeout(close, 150); });
  // Reports open without a page load, so Back and Forward need one.
  window.addEventListener('popstate', function () { location.reload(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const parsed = parseEntry(input.value);
    if (parsed.message) { close(); status.textContent = parsed.message; return; }
    if (!parsed.address) return;
    search(parsed.address, 3, 'Is it one of these? Pick the building.', parsed.zip);
  });
}

// ---------- report ----------
const NO_DATA = function (what) {
  return 'No ' + what + ' on record. That can mean the building is well kept, or that tenants haven’t reported problems.';
};

function section(id) {
  const root = document.getElementById(id);
  const body = root.querySelector('.section-body');
  return {
    loading: function () {
      body.innerHTML = '';
      body.appendChild(el('p', { class: 'section-loading' }, [spinner(), 'Checking city records…']));
      root.setAttribute('aria-busy', 'true');
    },
    fail: function (sourceName, retry) {
      body.innerHTML = '';
      const btn = el('button', { type: 'button', class: 'retry-btn', text: 'Try again' });
      btn.addEventListener('click', retry);
      body.appendChild(el('div', { class: 'section-error' }, [
        p('We couldn’t reach ' + sourceName + ' right now. This doesn’t mean there’s nothing on record.'),
        btn
      ]));
      root.setAttribute('aria-busy', 'false');
    },
    done: function (nodes) {
      body.innerHTML = '';
      nodes.forEach(function (x) { if (x) body.appendChild(x); });
      root.setAttribute('aria-busy', 'false');
    }
  };
}
// Bumped each time a report starts, so a slow answer for the previous
// building can't land in the new one.
let generation = 0;
function run(id, sourceName, loader) {
  const s = section(id);
  const gen = generation;
  function go() {
    s.loading();
    loader().then(function (nodes) { if (gen === generation) s.done(nodes); })
      .catch(function () { if (gen === generation) s.fail(sourceName, go); });
  }
  go();
}
function spinner() { return el('span', { class: 'spinner', 'aria-hidden': 'true' }); }

// Open a report without reloading the page. The address the reader searched
// for stays in memory only (never in the URL), so the header can name the
// building the way they did.
export function showBuilding(b, context) {
  const params = new URLSearchParams({ bbl: b.bbl });
  if (b.bin) params.set('bin', b.bin);
  const url = '?' + params.toString();
  if (context && context.replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  initReport(b.bbl, b.bin || null, context);
  window.scrollTo(0, 0);
}
function stat(value, label) {
  return el('div', { class: 'stat' }, [
    el('span', { class: 'stat-value', text: Number(value).toLocaleString('en-US') }),
    el('span', { class: 'stat-label', text: label })
  ]);
}
function stats(list) { return el('div', { class: 'stat-row' }, list); }
function callout(kind, label, heading, text) {
  return el('aside', { class: 'callout callout-' + kind }, [
    el('span', { class: 'callout-label', text: label }),
    el('h3', { text: heading }),
    p(text)
  ]);
}
function ul(lines) { return el('ul', { class: 'report-list' }, lines.map(function (t) { return el('li', { text: t }); })); }

// Every open violation, newest first, built only when the reader opens it
// (a large building can have more than a thousand).
function allViolations(rows) {
  const details = el('details', { class: 'all-violations' }, [
    el('summary', { text: 'See all ' + plural(rows.length, 'open violation') })
  ]);
  details.addEventListener('toggle', function () {
    if (!details.open || details.querySelector('ul')) return;
    details.appendChild(el('ul', { class: 'report-list' }, rows.map(function (v) {
      const where = v.apartment ? 'Apt ' + v.apartment : (v.story ? 'Floor ' + v.story : 'Building-wide');
      return el('li', {}, [
        el('span', { class: 'v-class', text: 'Class ' + v['class'] }),
        ', ' + fmtDate(v.inspectiondate) + ', ' + where + ': ' + sentence(cleanDescription(v.novdescription).main, 240)
      ]);
    })));
  });
  return details;
}

// Old Building lookup links carried the address as ?q=. Find the building
// and swap the URL for its ?bbl= form; if nothing matches cleanly, leave the
// address in the box for the reader to finish.
export function restoreSharedAddress(q) {
  const query = (q || '').trim();
  if (query.length < 3) return;
  const input = document.getElementById('report-input');
  const status = document.getElementById('report-status');
  input.value = query;
  status.innerHTML = '';
  status.appendChild(spinner());
  status.appendChild(document.createTextNode('Looking up ' + query + '…'));
  searchAddresses(query, { maxSuggestions: 5 }).then(function (b) {
    if (!b.length) { status.textContent = 'We couldn’t find that address. Try searching for it again.'; return; }
    status.textContent = '';
    // The closest match opens; the rest are offered under "Not the building you meant?"
    showBuilding(b[0], { searched: query, matched: b[0].displayLabel, alternatives: b.slice(1), replace: true });
  }).catch(function () {
    status.textContent = 'The NYC address service isn’t responding right now. Try again in a minute.';
  });
}

export function initReport(bbl, bin, context) {
  const ctx = context || {};
  generation += 1;
  const gen = generation;
  const where = "bbl='" + bbl + "'";
  const binWhere = bin ? "bin='" + bin + "'" : null;
  const boro = bbl.charAt(0);
  const BOROS = { '1': 'MANHATTAN', '2': 'BRONX', '3': 'BROOKLYN', '4': 'QUEENS', '5': 'STATEN ISLAND' };
  const boroName = titleCase(BOROS[boro]);
  const block = String(Number(bbl.slice(1, 6)));
  const lotNum = String(Number(bbl.slice(6)));

  document.getElementById('report').hidden = false;
  document.getElementById('empty-state').hidden = true;
  document.getElementById('report-bbl').textContent = bbl;
  document.getElementById('report-checked').textContent = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const wowLink = 'https://whoownswhat.justfix.org/en/bbl/' + bbl;
  document.querySelectorAll('[data-wow]').forEach(function (a) { a.href = wowLink; });

  // PLUTO: the tax lot's address, units and year built (used by several sections)
  // A function, not a stored promise: a failed fetch leaves the cache, so a
  // section's "Try again" asks again instead of replaying the failure.
  function pluto() {
    return soda('64uk-42ks', { $select: 'address,zipcode,unitsres,yearbuilt,numfloors,numbldgs', $where: where, $limit: 1 })
      .then(function (rows) { return rows[0] || {}; });
  }
  // Every HPD-registered building on the block: the ones on this lot give the
  // address HPD uses, the rest are offered as "did you mean" choices.
  function hpdBlock() {
    return soda('kj4p-ruqc', { $select: 'housenumber,streetname,lot,bin,legalclassa,recordstatus', $where: "boroid='" + boro + "' AND block='" + block + "'", $limit: 500 })
      .then(function (rows) {
        return rows.filter(function (r) { return r.housenumber && r.streetname && (!r.recordstatus || r.recordstatus === 'Active'); });
      });
  }

  // ----- header: what to call this building -----
  // The city keeps records by tax lot, and its name for a lot is often not
  // the address on the door (a corner building, a second entrance, a lot
  // with a range of house numbers). So: lead with the address the reader
  // searched, then HPD's address, and only then the tax lot's.
  const headerEl = document.getElementById('report-header');
  const addressEl = document.getElementById('report-address');
  const placeEl = document.getElementById('report-place');
  const akaEl = document.getElementById('report-aka');
  const fixEl = document.getElementById('fix-building');
  const fixBody = document.getElementById('fix-body');
  function streetLine(label) { return titleCase(String(label || '').split(',')[0].trim()); }
  function hpdAddress(r) { return titleCase(r.housenumber + ' ' + r.streetname); }
  function key(name) {
    return name.toUpperCase().replace(/\bAVENUE\b/g, 'AVE').replace(/\bSTREET\b/g, 'ST').replace(/\bPLACE\b/g, 'PL')
      .replace(/\bROAD\b/g, 'RD').replace(/\bBOULEVARD\b/g, 'BLVD').replace(/[^A-Z0-9]/g, '');
  }
  function unique(names) {
    const seen = {};
    return names.filter(function (x) { if (!x || seen[key(x)]) return false; seen[key(x)] = true; return true; });
  }
  function listed(names) {
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  }
  const searched = streetLine(ctx.matched || ctx.searched);

  headerEl.setAttribute('aria-busy', 'true');
  addressEl.innerHTML = '';
  if (searched) addressEl.textContent = searched;
  else { addressEl.appendChild(spinner()); addressEl.appendChild(document.createTextNode('Finding this building…')); }
  placeEl.textContent = boroName;
  akaEl.hidden = false;
  akaEl.innerHTML = '';
  akaEl.appendChild(spinner());
  akaEl.appendChild(document.createTextNode('Checking how the city lists this building…'));
  document.title = (searched ? searched + ' — ' : '') + 'Building report — Tenant Triage NYC';

  // ----- "Not the building you meant?" -----
  function choice(label, sub, onClick) {
    const btn = el('button', { type: 'button', class: 'fix-choice' }, [
      el('span', { class: 'fix-choice-label', text: label }),
      sub ? el('span', { class: 'fix-choice-sub', text: sub }) : null
    ]);
    btn.addEventListener('click', function () { btn.disabled = true; onClick(); });
    return el('li', {}, [btn]);
  }
  const nearbyEl = el('div', { class: 'fix-nearby' }, [el('p', { class: 'section-loading' }, [spinner(), 'Finding the other buildings on this block…'])]);
  fixEl.open = false;
  fixBody.innerHTML = '';
  if (ctx.matched && ctx.searched) {
    fixBody.appendChild(p('You followed a link for “' + ctx.searched + '”. The closest match in city records is ' + streetLine(ctx.matched) + '.'));
  }
  fixBody.appendChild(p('The city keeps records by tax lot, not by front door. One lot can have several addresses or entrances, and the city’s name for it can be different from the address on the lease.'));
  if (ctx.alternatives && ctx.alternatives.length) {
    fixBody.appendChild(el('h2', { class: 'fix-heading', text: 'Other matches for your search' }));
    fixBody.appendChild(el('ul', { class: 'fix-list' }, ctx.alternatives.map(function (b) {
      const label = b.displayLabel.replace(/, NY, USA$/, '');
      return choice(label, [b.borough, b.postalCode].filter(Boolean).join(' · '), function () { showBuilding(b, { searched: b.displayLabel }); });
    })));
  }
  fixBody.appendChild(nearbyEl);
  const again = el('button', { type: 'button', class: 'fix-search', text: 'Search for a different address' });
  again.addEventListener('click', function () {
    const input = document.getElementById('report-input');
    input.value = '';
    input.focus();
  });
  fixBody.appendChild(again);

  Promise.all([pluto().catch(function () { return {}; }), hpdBlock().catch(function () { return null; })]).then(function (r) {
    if (gen !== generation) return;
    const lot = r[0];
    const rows = r[1] || [];
    const mine = rows.filter(function (x) { return String(Number(x.lot)) === lotNum; });
    const names = unique([searched].concat(mine.map(hpdAddress), [lot.address ? titleCase(lot.address) : '']));
    const primary = names[0] || 'This building';
    const others = names.slice(1);
    const buildings = Math.max(n(lot.numbldgs), mine.length);

    addressEl.textContent = primary;
    placeEl.textContent = [boroName, lot.zipcode].filter(Boolean).join(' · ');
    document.title = (names[0] ? names[0] + ' — ' : '') + 'Building report — Tenant Triage NYC';
    const notes = [];
    if (others.length) notes.push('City records also list this building as ' + listed(others) + '.');
    if (buildings > 1) notes.push('This tax lot has ' + buildings + ' buildings. Most of the records below cover all of them together.');
    akaEl.textContent = notes.join(' ');
    akaEl.hidden = !notes.length;
    headerEl.setAttribute('aria-busy', 'false');

    // Neighbors on the block, nearest house numbers on the same streets first.
    const neighbors = rows.filter(function (x) { return String(Number(x.lot)) !== lotNum; })
      .sort(function (a, b) { return a.streetname.localeCompare(b.streetname) || parseInt(a.housenumber, 10) - parseInt(b.housenumber, 10); })
      .slice(0, 60);
    nearbyEl.innerHTML = '';
    if (r[1] === null) {
      nearbyEl.appendChild(p('We couldn’t load the other buildings on this block right now. You can still search for a different address.', 'report-note'));
    } else if (neighbors.length) {
      nearbyEl.appendChild(el('h2', { class: 'fix-heading', text: 'Other buildings on this block' }));
      nearbyEl.appendChild(el('ul', { class: 'fix-list fix-list-scroll' }, neighbors.map(function (x) {
        const label = hpdAddress(x);
        const nbbl = boro + ('00000' + block).slice(-5) + ('0000' + Number(x.lot)).slice(-4);
        const units = n(x.legalclassa);
        return choice(label, units ? plural(units, 'apartment') : '', function () {
          // HPD's building number can lag the city's current one: ask GeoSearch first.
          searchAddresses(label + ', ' + boroName, { maxSuggestions: 5 })
            .then(function (list) { return list.filter(function (b) { return b.bbl === nbbl; })[0]; })
            .catch(function () { return null; })
            .then(function (hit) { showBuilding({ bbl: nbbl, bin: (hit && hit.bin) || x.bin || null }, { searched: label }); });
        });
      })));
    }
  });

  // 1. Repairs and conditions (HPD violations)
  run('repairs', 'HPD violation records', function () {
    // One unsorted query for every open violation, sorted here: server-side
    // $order on a large building took 20s+ in testing, this takes ~0.5s.
    return Promise.all([
      soda('wvxf-dwi5', { $select: 'class,inspectiondate,novdescription,apartment,story', $where: where + " AND violationstatus='Open'", $limit: 10000 }),
      soda('wvxf-dwi5', { $select: 'count(*) as n,max(inspectiondate) as last', $where: where })
    ]).then(function (q) {
      const openRows = q[0].slice().sort(function (a, b) { return String(b.inspectiondate).localeCompare(String(a.inspectiondate)); });
      const byClass = {};
      openRows.forEach(function (row) { byClass[row['class']] = (byClass[row['class']] || 0) + 1; });
      const oldestC = openRows.filter(function (row) { return row['class'] === 'C'; }).pop();
      const r = [null, openRows.slice(0, 5), oldestC ? [oldestC] : [], q[1]];
      const open = (byClass.A || 0) + (byClass.B || 0) + (byClass.C || 0);
      const total = n(r[3][0] && r[3][0].n);
      const out = [];
      if (!total) return [p(NO_DATA('HPD violations'))];
      out.push(stats([stat(byClass.C || 0, 'open Class C (immediately hazardous)'), stat(byClass.B || 0, 'open Class B (hazardous)'), stat(byClass.A || 0, 'open Class A (non-hazardous)')]));
      out.push(p(plural(total, 'violation') + ' on record in total. Most recent inspection: ' + (fmtDate(r[3][0].last) || 'unknown') + '.'));
      if (!open) out.push(p('No open violations right now. ' + NO_DATA('open violations').replace('No open violations on record. ', '')));
      if (byClass.C) {
        out.push(callout('protect', 'Ask about this before you sign',
          'This building has ' + plural(byClass.C, 'open Class C violation') + '.',
          'Class C violations are the serious ones, like no heat, mice, or lead paint. The landlord is supposed to fix most of them within 24 hours, and lead paint and window guards within 21 days. If they’re still open, ask why.'));
        if (r[2][0]) out.push(p('The oldest open Class C violation dates from ' + fmtDate(r[2][0].inspectiondate) + ': ' + sentence(cleanDescription(r[2][0].novdescription).main) + '.'));
      }
      if (r[1].length) {
        out.push(el('h3', { class: 'report-sub', text: 'Most recent open violations' }));
        out.push(ul(r[1].map(function (v) {
          return 'Class ' + v['class'] + ', ' + fmtDate(v.inspectiondate) + ': ' + sentence(cleanDescription(v.novdescription).main);
        })));
      }
      if (openRows.length > r[1].length) out.push(allViolations(openRows));
      out.push(el('p', { class: 'report-note' }, ['Closed and older violations are on the city’s own site: ', el('a', { href: 'https://hpdonline.nyc.gov/hpdonline/', class: 'inline-link', target: '_blank', rel: 'noopener', text: 'HPDOnline' }), '.']));
      return out;
    });
  });

  // 2. What other tenants have reported (HPD complaints; one row per problem)
  run('complaints', 'HPD complaint records', function () {
    const since12 = isoDaysAgo(365);
    const since36 = isoDaysAgo(365 * 3);
    return Promise.all([
      soda('ygpa-z7cr', { $select: 'count(distinct complaint_id) as n', $where: where + " AND received_date >= '" + since12 + "'" }),
      soda('ygpa-z7cr', { $select: 'count(distinct complaint_id) as n', $where: where + " AND received_date >= '" + since36 + "'" }),
      soda('ygpa-z7cr', { $select: 'major_category,count(*) as n', $where: where + " AND received_date >= '" + since36 + "'", $group: 'major_category', $order: 'n DESC', $limit: 3 }),
      soda('ygpa-z7cr', { $select: 'complaint_anonymous_flag,count(distinct complaint_id) as n', $where: where + " AND received_date >= '" + since36 + "'", $group: 'complaint_anonymous_flag' })
    ]).then(function (r) {
      const c12 = n(r[0][0] && r[0][0].n);
      const c36 = n(r[1][0] && r[1][0].n);
      if (!c36) return [p(NO_DATA('complaints to HPD in the last three years'))];
      const out = [stats([stat(c12, 'complaints in the last 12 months'), stat(c36, 'complaints in the last 3 years')])];
      if (r[2].length) {
        out.push(p('Most common problems reported in the last three years: ' + r[2].map(function (x) { return sentence(x.major_category) + ' (' + n(x.n) + ')'; }).join(', ') + '.'));
      }
      let anon = 0, all = 0;
      r[3].forEach(function (x) { all += n(x.n); if (x.complaint_anonymous_flag === 'Y') anon += n(x.n); });
      if (all && anon / all >= 0.5) {
        out.push(p('More than half of these complaints were filed anonymously. That can mean tenants here don’t feel safe putting their names on a complaint.'));
      }
      return out;
    });
  });

  // 3. The landlord in court (HPD litigation)
  run('court', 'HPD litigation records', function () {
    return soda('59kj-x8nc', { $select: 'casetype,caseopendate,casestatus,findingofharassment,findingdate', $where: where, $order: 'caseopendate DESC', $limit: 500 })
      .then(function (rows) {
        if (!rows.length) return [p('No HPD cases against this building’s landlord on record. HPD cases are one kind of court case; tenants’ own cases in Housing Court aren’t included here.')];
        const open = rows.filter(function (r) { return /PENDING/i.test(r.casestatus || ''); });
        const types = {};
        rows.forEach(function (r) { const t = (r.casetype || 'Other').replace('Harrassment', 'Harassment'); types[t] = (types[t] || 0) + 1; });
        const out = [stats([stat(rows.length, 'HPD court cases on record'), stat(open.length, 'still open')])];
        out.push(p('Case types: ' + Object.keys(types).map(function (t) { return t + ' (' + types[t] + ')'; }).join(', ') + '.'));
        const found = rows.filter(function (r) { return /After (Inquest|Trial)/i.test(r.findingofharassment || ''); });
        if (found.length) {
          out.push(callout('protect', 'A judge found harassment',
            'A court found this landlord harassed tenants' + (found[0].findingdate ? ' on ' + fmtDate(found[0].findingdate) : '') + '.',
            'That’s rare and worth knowing. Ask current tenants about their experience if you can.'));
        }
        out.push(p('“Tenant Action” cases are HP actions, where tenants asked a judge to order repairs.', 'report-note'));
        return out;
      });
  });

  // 4. Evictions (DOI marshal-executed, residential, since 2017) — counts only, never apartments
  run('evictions', 'eviction records', function () {
    return Promise.all([
      soda('6z8x-wfk4', { $select: 'date_extract_y(executed_date) as yr,count(*) as n', $where: where + " AND residential_commercial_ind='Residential'", $group: 'yr', $order: 'yr' }),
      pluto().catch(function () { return {}; })
    ]).then(function (r) {
      const rows = r[0];
      const units = n(r[1].unitsres);
      const total = rows.reduce(function (s, x) { return s + n(x.n); }, 0);
      if (!total) return [p('No residential evictions carried out by a city marshal here since 2017. Most evictions start in Housing Court and many end before a marshal is involved, so this doesn’t show every tenant who was pushed out.')];
      const out = [p('Residential evictions carried out here since 2017: ' + total + (units ? ', in a building with ' + plural(units, 'apartment') : '') + '.')];
      out.push(el('ol', { class: 'year-list', 'aria-label': 'Evictions by year' }, rows.map(function (x) {
        return el('li', {}, [el('span', { class: 'yr', text: String(x.yr) }), el('span', { text: plural(n(x.n), 'eviction') })]);
      })));
      out.push(p('Every eviction has a story we can’t see in the data.', 'report-note'));
      return out;
    });
  });

  // 5. Building and safety (HPD vacate orders, DOB, ECB)
  run('safety', 'Department of Buildings records', function () {
    const jobs = [soda('tb8q-a3ar', { $select: 'vacate_type,primary_vacate_reason,vacate_effective_date,actual_rescind_date,number_of_vacated_units', $where: where, $order: 'vacate_effective_date DESC', $limit: 20 })];
    if (binWhere) {
      jobs.push(soda('3h2n-5cm9', { $select: 'count(*) as n', $where: binWhere + " AND (violation_category like 'V-%' OR violation_category like '%ACTIVE%')" }));
      jobs.push(soda('6bgk-3dad', { $select: 'count(*) as n,sum(balance_due) as bal', $where: binWhere + " AND ecb_violation_status='ACTIVE'" }));
      jobs.push(soda('6bgk-3dad', { $select: 'issue_date,section_law_description1,violation_description', $where: binWhere + " AND ecb_violation_status='ACTIVE' AND (upper(section_law_description1) like '%WITHOUT A PERMIT%' OR upper(section_law_description1) like '%CERTIFICATE OF OCCUPANCY%' OR upper(section_law_description1) like '%C OF O%' OR upper(violation_description) like '%ILLEGAL CONVERSION%' OR upper(violation_description) like '%OCCUPANCY CONTRARY%')", $order: 'issue_date DESC', $limit: 3 }));
    }
    return Promise.all(jobs).then(function (r) {
      const out = [];
      const activeVacates = r[0].filter(function (v) { return !v.actual_rescind_date; });
      if (activeVacates.length) {
        const v = activeVacates[0];
        out.push(callout('warning', 'Active vacate order',
          'Part or all of this building is under an HPD vacate order.',
          (v.vacate_type ? v.vacate_type + ' vacate' : 'Vacate') + (v.primary_vacate_reason ? ' for ' + v.primary_vacate_reason.toLowerCase() : '') + ', in effect since ' + fmtDate(v.vacate_effective_date) + '. This could mean some apartments aren’t legal to live in. Ask the landlord about it directly.'));
      }
      if (!binWhere) {
        out.push(p('We couldn’t match this address to a single building ID, so Department of Buildings records aren’t shown.'));
        return out.length ? out : [p('No active HPD vacate orders on record.')];
      }
      const dob = n(r[1][0] && r[1][0].n);
      const ecb = n(r[2][0] && r[2][0].n);
      const bal = n(r[2][0] && r[2][0].bal);
      out.push(stats([stat(dob, 'active DOB violations'), stat(ecb, 'active ECB violations')]));
      if (bal > 0) out.push(p('Unpaid ECB penalties on active violations: $' + Math.round(bal).toLocaleString('en-US') + '.'));
      if (dob || ecb) out.push(p('Here’s what that means: DOB violations are problems the Department of Buildings found with construction or safety. ECB violations are the fines that come with them.', 'report-note'));
      if (r[3].length) {
        out.push(callout('warning', 'Check the paperwork',
          'Some active violations involve permits or the certificate of occupancy.',
          'This could mean the apartment isn’t legal to rent as it is. Ask the landlord for the Certificate of Occupancy.'));
        out.push(ul(r[3].map(function (x) { return fmtDate(x.issue_date) + ': ' + sentence(x.section_law_description1 || x.violation_description); })));
      }
      if (!dob && !ecb && !activeVacates.length) out.push(p(NO_DATA('active Department of Buildings violations')));
      return out;
    });
  });

  // 6. Who owns it (HPD registration)
  run('owner', 'HPD registration records', function () {
    return soda('tesw-yqqr', { $select: 'registrationid,lastregistrationdate,registrationenddate', $where: "boroid='" + boro + "' AND block='" + block + "' AND lot='" + lotNum + "'", $order: 'lastregistrationdate DESC', $limit: 1 })
      .then(function (regs) {
        const link = el('p', {}, [el('a', { href: wowLink, class: 'inline-link', target: '_blank', rel: 'noopener', text: 'See everything this landlord owns on Who Owns What' }), ' (this will take you to JustFix’s Who Owns What).']);
        if (!regs.length) return [p('No HPD registration found. Buildings with three or more apartments are supposed to register with HPD every year.'), link];
        return soda('feu5-w2e2', { $select: 'type,corporationname,firstname,lastname', $where: "registrationid='" + regs[0].registrationid + "'", $limit: 50 })
          .then(function (contacts) {
            function name(c) { return c.corporationname ? titleCase(c.corporationname) : [c.firstname, c.lastname].filter(Boolean).map(titleCase).join(' '); }
            const owners = contacts.filter(function (c) { return /Owner/.test(c.type || ''); }).map(name).filter(Boolean);
            const agents = contacts.filter(function (c) { return c.type === 'Agent'; }).map(name).filter(Boolean);
            const out = [];
            out.push(el('dl', { class: 'owner-list' }, [
              el('dt', { text: 'Owner of record' }), el('dd', { text: owners.length ? Array.from(new Set(owners)).join(', ') : 'Not listed' }),
              el('dt', { text: 'Managing agent' }), el('dd', { text: agents.length ? Array.from(new Set(agents)).join(', ') : 'Not listed' })
            ]));
            out.push(p('From the building’s HPD registration, last filed ' + (fmtDate(regs[0].lastregistrationdate) || 'on an unknown date') + '. The managing agent is usually who you’d call about repairs.', 'report-note'));
            out.push(link);
            return out;
          });
      });
  });

  // 7. Is it rent-stabilized?
  run('stabilized', 'building records', function () {
    return pluto().then(function (lot) {
      const units = n(lot.unitsres);
      const year = n(lot.yearbuilt);
      const facts = [];
      if (units) facts.push(plural(units, 'apartment'));
      if (year) facts.push('built in ' + year);
      const out = [];
      if (facts.length) out.push(p('City records list this building as having ' + facts.join(', ') + '.'));
      if (units >= 6 && year && year < 1974) {
        out.push(p('Buildings with six or more apartments built before 1974 often have rent-stabilized apartments. There’s a good chance some units here are stabilized. Ask.'));
      } else {
        out.push(p('If the building has six or more apartments and was built before 1974, there’s a good chance some apartments are stabilized. Newer buildings can be stabilized too, often through tax programs.'));
      }
      out.push(el('p', {}, ['Once you have an apartment number, you can ask the state for its registered rent history for free, online or by calling 833-499-0343: ', el('a', { href: 'https://hcr.ny.gov/records-access', class: 'inline-link', target: '_blank', rel: 'noopener', text: 'NYS HCR Records Access' }), '. ', el('a', { href: wowLink, class: 'inline-link', target: '_blank', rel: 'noopener', text: 'Who Owns What' }), ' also shows estimated stabilized-unit counts.']));
      return out;
    });
  });
}
