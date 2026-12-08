// Run: node parser-test.mjs <path-to-worktree>
// Parses real listing links, then asks GeoSearch what building each resolves to.
const root = process.argv[2];
const { parseEntry, preferZip } = await import(root + '/building/report.js');
const { searchAddresses } = await import(root + '/vendor/hpd-lookup-1.1.0.js');

// [link, expected: substring of the top match's label, or 'MESSAGE']
const cases = [
  ['https://www.zillow.com/homedetails/155-14th-St-1-Brooklyn-NY-11215/442158101_zpid', '155 14'],
  ['https://www.zillow.com/homedetails/584-4th-Ave-207-Brooklyn-NY-11215/450294752_zpid', '584 4'],
  ['https://www.zillow.com/homedetails/66-15th-St-Brooklyn-NY-11215/30586123_zpid', '66 15'],
  ['https://www.zillow.com/homedetails/28-4th-Pl-FLOOR-3-Brooklyn-NY-11231/458030372_zpid', '28 4'],
  ['https://www.zillow.com/homedetails/150-4th-Ave-3CO-Brooklyn-NY-11217/456729732_zpid', '150 4'],
  ['https://www.zillow.com/homedetails/33-Park-Pl-1A-Brooklyn-NY-11217/458144933_zpid', '33 PARK'],
  ['https://www.zillow.com/homedetails/18-6th-Ave-3404-Brooklyn-NY-11217/2062154228_zpid', '18 6'],
  ['https://www.zillow.com/homedetails/839-Greene-Ave-1-Brooklyn-NY-11221/2067880829_zpid', '839 GREENE'],
  ['https://www.zillow.com/homedetails/285-Van-Brunt-St-3-Brooklyn-NY-11231/447080985_zpid', '285 VAN BRUNT'],
  ['https://www.zillow.com/homedetails/170-Hawthorne-St-APT-3-Brooklyn-NY-11225/12345_zpid/', '170 HAWTHORNE'],
  ['https://www.zillow.com/homedetails/Bronx-NY-10458/2091744595_zpid/', 'MESSAGE'],
  ['https://streeteasy.com/building/170-hawthorne-street-brooklyn', '170 HAWTHORNE'],
  ['https://streeteasy.com/building/bruckner-house', 'MESSAGE'],
  ['https://streeteasy.com/building/the-eugene/0ph2r', 'MESSAGE'],
  ['https://streeteasy.com/property/9989895-109-bruckner-boulevard-201', '109 BRUCKNER'],
  ['https://streeteasy.com/property/8568137-the-brooklyner-29g', 'MESSAGE'],
  ['https://streeteasy.com/rental/4321987', 'MESSAGE'],
  ['streeteasy.com/building/530-east-169-street-bronx', '530 EAST 169'],
  ['https://www.apartments.com/some-building-brooklyn-ny/abc123/', 'MESSAGE'],
  ['530 E 169 St, Bronx', '530 EAST 169'],
];

let failed = 0;
for (const [link, want] of cases) {
  const parsed = parseEntry(link);
  let got, ok;
  if (parsed.message) { got = 'MESSAGE'; ok = want === 'MESSAGE'; }
  else {
    const hits = preferZip(await searchAddresses(parsed.address, { maxSuggestions: parsed.zip ? 6 : 3 }), parsed.zip).slice(0, 3);
    got = hits.map((h) => h.label).join(' | ') || '(no match)';
    ok = want !== 'MESSAGE' && hits[0] && hits[0].label.toUpperCase().includes(want) && (!parsed.zip || hits[0].postalCode === parsed.zip);
  }
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 62).padEnd(63) + ' -> ' + (parsed.address ? '"' + parsed.address + '" => ' : '') + got);
}
console.log(failed ? failed + ' FAILED' : 'all passed');
