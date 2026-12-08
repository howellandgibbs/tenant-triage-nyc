# BUILDING-REPORT-PLAN.md

Plan for the "before you sign" building report on Tenant Triage NYC: paste a StreetEasy or Zillow listing URL, or type an address, and get a plain-language report on the building. Written for execution in VS Code Claude. v1 queries public APIs from the browser; keep the fetch layer separate from the UI so it can be swapped later without touching the report.

## Why this exists

The site serves current renters. The report is the first "before" tool: it gives a prospective tenant the same information a landlord already has about them, in reverse. Everything in v1 is public record about the building and its owner, not about any tenant.

## What it is not

Not a review site. Not a score. Not a "should you rent here" verdict. The report shows facts with plain-language context and lets the reader decide. Anything that reads as a rating is out of scope.

## Entry

- Extend the existing lookup panel on the homepage: placeholder becomes "123 Main Street, Brooklyn — or paste a StreetEasy or Zillow link." Same autocomplete, same combobox ARIA pattern already audited.
- New page `/building/` that hosts the report; lookup panel submits there with `?bbl=` (and `?bin=`) in the query string so reports are linkable and shareable without any persistence.
- Scenario tile: "I'm about to sign a lease" → `/building/` with the panel focused and a short "what to check before signing" checklist below the fold.

## URL parsing

Client-side only. Patterns to support (VERIFY each against live examples; these formats change):

- StreetEasy building: `streeteasy.com/building/{slug}` — slug is usually `{housenumber}-{street}-{borough-or-neighborhood}` (e.g., `170-hawthorne-street-brooklyn`). Rental listing: `streeteasy.com/rental/{id}` — id only, no address; show "Paste the building link instead — it's the address under the listing title." Do not fetch StreetEasy (CORS will block it and scraping is against their terms).
- Zillow: `zillow.com/homedetails/{address-slug}/{zpid}_zpid/` — slug like `170-Hawthorne-St-APT-3-Brooklyn-NY-11225`. Strip apartment tokens (APT, UNIT, #, FL) before geocoding.
- Plain address: pass through.

Parser output: a candidate address string → GeoSearch → the top result's `addendum.pad.bbl` and `.bin`, plus borough and zip. If GeoSearch confidence is low or returns multiple plausible matches, show the top three and let the user pick (reuses the existing suggestions listbox).

Never store the pasted URL. Never send it anywhere but the parser.

## Data sources, v1

All fetched in parallel from the browser with per-source timeouts (6s) and per-source failure states.

1. HPD violations (wvxf-dwi5) by Block + Lot: counts by class (A/B/C), open vs closed, oldest open C, most recent inspection. Show the five most recent open violations with NOV description in plain language (map common codes to short phrases: "no heat," "mice," "peeling paint," "broken lock" — reuse any mapping already in the lookup panel).
2. HPD complaints (ygpa-z7cr) by Block + Lot: complaints in the last 12 and 36 months, top three categories, share marked anonymous (context: "many tenants here complain anonymously" is itself information).
3. HPD Housing Litigations (59kj-x8nc) by BBL: open cases, case types, any finding of harassment with date, penalties.
4. DOI Evictions (6z8x-wfk4) by BBL: executed residential evictions by year since 2017. Show counts per year, not addresses or apartment numbers, even though the dataset has them. (Apartment-level eviction history identifies people; the report is about the building.)
5. DOB complaints (eabe-havv) and DOB/ECB violations (3h2n-5cm9, 6bgk-3dad) by BIN: open counts, anything with "illegal conversion," "work without permit," "no certificate of occupancy," or "vacate order" in category or description gets its own line because those affect habitability and legality of the unit.
6. Ownership and portfolio: deep-link to JustFix Who Owns What for the BBL (existing WOW deep-link integration). Show owner-of-record name and registration contact from HPD Registration if the lookup panel already has it; otherwise link only.
7. Rent stabilization: v1 links to the DHCR "is my apartment rent stabilized" flow and Who Owns What's stabilized-unit count.

Deferred past v1: zip-level Housing Court filing rates (OCA public extract), derived trends, ACRIS ownership history.

## Report structure

Page `/building/?bbl=…`, sticky sidebar, print-tested to two pages.

Header: address, borough, zip, "Building ID" (BBL) small, "Checked [today's date] · Live data from NYC Open Data" eyebrow. A "Wrong building?" link back to the lookup.

Sections, in this order (the order is a decision: lead with what affects daily life, end with who to contact):

1. Repairs and conditions. HPD violations summary. Protect Blue callout if there are open C-class violations: "Class C violations are the serious ones — heat, hot water, mice, lead paint. The landlord is supposed to fix these within 24 hours to 21 days. If they're still open, ask why before you sign."
2. What other tenants have reported. HPD complaints summary. Neutral tone. If anonymous share is high, one sentence of context.
3. The landlord in court. HPD litigation + harassment findings. If a harassment finding exists: Protect Blue, "A judge found this landlord harassed tenants on [date]. That's rare and worth knowing."
4. Evictions. DOI counts by year. Neutral: "Evictions here since 2017: [n]. That's [above/near/below] what's typical for a building this size — but every eviction has a story we can't see in the data." Size normalization needs unit counts (HPD Registration has it; PLUTO has it; VERIFY which is already available in the lookup). If no unit count, drop the comparison and show the raw count.
5. Building and safety. DOB items. Warning Amber callout only for vacate orders or "no C of O" flags: "This could mean the apartment isn't legal to rent. Ask the landlord for the Certificate of Occupancy."
6. Who owns it. Owner-of-record + WOW link, labeled: "This will take you to JustFix's Who Owns What."
7. Is it rent-stabilized? Links to DHCR and the stabilization scenario. One sentence: "If the building has six or more units and was built before 1974, there's a good chance some apartments are stabilized. Ask."
8. Before you sign. Eight-item checklist, printable: ask for the C of O; ask if the unit is stabilized and for the last registered rent; ask who to call for repairs; walk every room with the walkthrough tool; check the lease for illegal clauses (link to the lease scenario if/when it exists); confirm the deposit is one month max; confirm broker fee rules (VERIFY: FARE Act status and effective date — as of mid-2025 the landlord's broker can't charge the tenant; confirm current); get everything in writing.
9. Footer: sources with per-source "last updated" from the API metadata, the standard attribution, and the data policy line.

Each section has a failure state: "We couldn't reach [source] right now. [Try again]." The report still renders with whatever came back. Never show a blank section as if it meant "no problems."

## "No data" vs "no problems"

The most important copy decision in the report. Zero violations can mean a well-run building or a building where nobody calls 311. Every section with a zero shows one line: "No [violations] on record. That can mean the building's well kept, or that tenants haven't reported problems." Never render a checkmark, a green anything, or the word "clean."

## Voice

Seasoned organizer, not consumer-review site. No scores, no stars, no emojis in the report body. Second person. Exact numbers and dates. "Here's what that means" after any term a first-time renter won't know (Class C, HP action, C of O, holdover).

## Visual

Report is text-forward with the lookup panel's Accent Soft treatment carried into the header. One illustration in the empty state of `/building/` (before a lookup): candidate from the Halftone set, ideally a keys/doorway/moving piece; Holly to pick. No illustration inside the report.

## Privacy

Query string carries only BBL/BIN. No pasted URLs are logged (the site has aggregate analytics only; confirm the page-view beacon doesn't include the query string, or strip it). No localStorage for this feature in v1. OPEN: whether to let users pin a building to "Your case" (which uses localStorage) — recommend yes in v2, framed as "Save this building," since that's a tenant choosing to remember their own lookup.

## Accessibility

Reuses the audited combobox pattern. Report sections are landmarks with headings; counts are announced in text, not only in visual chips. Callouts use the existing Protect/Warning components (4px left rule, label, fill). Print: two pages max, sources footer on the last page. Reading level 8th grade.

## Rate limits and tokens

Register a Socrata app token for the two NYC Open Data hosts and send it as `$$app_token`. Tokens aren't secret (they identify, not authenticate) and are safe in client code, but treat them as rotatable. Cache per-BBL results in memory for the session so re-renders don't refetch.

## Build order

1. URL parser + GeoSearch resolution, with tests against ten real StreetEasy and Zillow URLs Holly supplies.
2. `/building/` page shell with header, empty state, per-section failure states.
3. Sections 1–3 (HPD), reusing lookup-panel code.
4. Sections 4–5 (DOI, DOB).
5. Sections 6–8 (links + checklist).
6. Print CSS and accessibility pass.

## OPEN items for Holly

- Whether "Evictions" shows per-year counts or just a total (per-year is more honest, and more alarming).
- Illustration for the empty state.
- Whether v1 ships without unit-count normalization or waits for it.
- Confirm the FARE Act line before it goes in the checklist.
- Whether the scenario tile says "I'm about to sign a lease" or "Checking out a building."

## VERIFY list

- StreetEasy and Zillow URL formats (live examples).
- HPD violation correction windows by class (24 hours for C hazardous? 21 days? confirm current HPD rule) before the Protect Blue copy ships.
- FARE Act status.
- Which dataset the lookup panel already uses for unit counts, if any.
