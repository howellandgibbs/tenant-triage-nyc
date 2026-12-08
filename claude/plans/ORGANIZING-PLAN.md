# ORGANIZING-PLAN.md

Plan for the tenant organizing resource page and the downloadable organizing flier family on Tenant Triage NYC. Written for execution in VS Code Claude. Copy is drafted in playbook voice for Holly's edit. Rights claims marked VERIFY go to the Met Council hotline call before launch.

## Why this exists

Every scenario on the site is written for one tenant acting alone. A landlord treats one complaint and twelve complaints differently. The organizing page gives a tenant who suspects their neighbors have the same problem a way to find out, and a way to do it quietly. The flier family is the offline layer: paper that works when the tenant doesn't want anything traceable to them online and doesn't want a super to know what's happening.

Constraints: printable, offline, nothing collected by TTNYC, and the subtle pieces must survive on a wall. The site is static; fliers are print-CSS pages or fillable PDFs, generated client-side. No accounts, no uploads, no persistence.

## Information architecture

- Resource page at `/organizing/` titled "Organizing your building" (OPEN: see naming below). It's a resource, not a scenario.
- Scenario entry tile on All Scenarios: "My neighbors have the same problem" → `/organizing/`.
- Contextual links into `/organizing/` from the heat, repairs, harassment, rent increase, and building-sale scenarios, placed at the point where collective action is the honest next step (e.g., after "file a 311 complaint" on heat: "If more than one apartment is cold, a group HP action is stronger than one. Here's how to find out.").
- Downloads listed on the existing Free Fliers page under a new subhead "For organizing your building," and again on `/organizing/` itself.
- Primary nav unchanged.

Naming (OPEN, Holly's call): "Organizing your building" is direct and matches the seasoned-organizer voice. Alternatives: "Working with your neighbors" (softer, matches the subtle fliers), "Building power in your building" (too clever). Recommend the first.

## Page outline: /organizing/

Hero: eyebrow "10-minute read · Organizing your building." Headline draft: "You're probably not the only one." Subhead: "If your landlord isn't fixing things for you, they're probably not fixing them for your neighbors either. Here's how to find each other, meet, and act together — quietly if you need to."

Sticky sidebar sections:

1. Why it works. Three short paragraphs. One complaint is a tenant problem; twelve is a building problem. Group HP actions, group rent-reduction requests, and a tenant association letter get answered faster than individual ones. Landlords and management companies track this. No statistics unless verified.

2. What the law protects. Protect Blue callouts, one per right:
   - You can form or join a tenant association, and your landlord can't stop you or punish you for it. (RPL §230 — VERIFY exact scope: right to organize, right to meet in common areas at reasonable hours, landlord can't interfere.)
   - You can meet in your building's common areas, like the lobby or a hallway, at reasonable times. (RPL §230 — VERIFY.)
   - Your landlord can't retaliate — raise your rent, refuse to renew, start an eviction, or cut services — because you complained, organized, or joined a tenant group. If they do within a year of your complaint, the law presumes it's retaliation. (RPL §223-b — VERIFY the one-year presumption and what actions trigger it.)
   - You can talk to other tenants about your rent, your lease, and your landlord. Nothing in a lease can take that away. (VERIFY: general statement; confirm no lease-clause exception.)

3. How to start, in three moves.
   - Find two neighbors. Not the whole building — two. Use the door slip or the meet-your-neighbors flier. Start with the people you already say hi to.
   - Hold one meeting. Lobby, stoop, laundry room, or someone's apartment. Use the agenda template. Keep it to 45 minutes.
   - Agree on one ask. One thing, in writing, to the landlord, signed by everyone. The letter generators in the scenarios can produce it; add all the signers at the bottom.

4. Keeping it quiet, if you need to. Plain talk about supers, cameras in lobbies, and management that reads fliers. Post the subtle pieces; hand-deliver the overt ones. Don't put apartment numbers on anything on a wall. Use a personal email or a group text, not a building email list the landlord runs. Keep the tally sheet with one person and photograph it as backup. This section does not mention TTNYC's own data practices; the footer data policy covers that.

5. The downloads. One card per piece: what it is, when to use it, where it sits on the subtle-to-overt scale, a one-line "how to fill it in," Download PDF → and (where applicable) "Fill in and print" → to the generator page.

6. When you're ready for more. Explicit handoffs, zero ambiguity: Met Council on Housing hotline (number, hours), borough tenant organizing groups (list to be assembled — VERIFY current orgs: e.g., CASA in the Bronx, Flatbush Tenant Coalition, Cooper Square Committee, Crown Heights Tenant Union, Housing Conservation Coordinators, Community Action for Safe Apartments; Holly to confirm which are active and accepting new buildings), Housing Court Answers, Legal Aid, and the HP action scenario. Warning Amber callout, once: "Don't withhold rent as a group before you've talked to a tenant lawyer or organizer. A rent strike is powerful and legal in some situations, but doing it wrong can get people evicted."

7. Footer: the standard attribution and credit line.

Illustration: one piece at the top of the page, from the Halftone collections. Candidates: a group/gathering piece if one exists, otherwise "Person with coffee." No mascot here; the page is not a gentle-moment page.

## The flier family

Shared visual system across all five: Public Sans, wordmark pill (front or back per piece), hand-drawn corner squiggles, one illustration from the two Halftone collections, QR code to `/organizing/` with a short display URL beneath it, Ink on Paper with Paper Soft ground where there's a panel. No teal on the subtle pieces' faces (teal reads as "website"). Print at US Letter, 0.5in margins, black-and-white safe. Each piece prints from a print-CSS page in the same pattern as flier.html and is also exported once as a static PDF for the Free Fliers page.

The "subtle → overt" position is displayed on the resource page as a small three-step scale under each card, with a one-line explanation, so an organizer picks by how hostile the building is.

### A. Meet-your-neighbors flier — subtle

Purpose: get people to a first gathering without saying why. Lives on a wall.

Format: full page, portrait. Fillable fields: building address or "this building," location, day, time, one line of "bring" text. Fields render in a handwriting-adjacent style? No — keep Public Sans; the squiggles carry the handmade voice. Print-CSS generator page with the fields in-memory; PDF export with blank lines.

Front copy (draft):

> NEIGHBORS OF [address]
> Coffee and hello.
> [Day], [time], in the [lobby / on the stoop / laundry room].
> We've never all been in one place. Let's fix that. Bring a question about the building if you have one.

No rights language on the front. No "tenant." No "organize." No teal.

Back (or bottom strip, optional): wordmark pill, QR, "Free guides for NYC renters — tenanttriage.nyc." OPEN: Holly to decide whether the subtle pieces carry the QR at all on a single-sided print; recommendation is a tear-off strip at the bottom with the QR, so the poster stays benign if the strip is torn off.

Illustration: "Person with coffee." Not the mailbox cat (it's the mascot and ties the flier to the site on sight).

### B. Door slip — subtle

Purpose: reach one neighbor directly, deniably. Goes under a door, not on a wall.

Format: quarter-sheet, four per page, cut lines. Fillable: the organizer's apartment number (optional), the problem in one word (dropdown: heat, repairs, rent, harassment, other), and a way to reply (leave a note / text this number / knock). Print-CSS page generates four identical slips per sheet.

Copy (draft):

> Hi — I live in [apt]. I've been having [heat / repairs / rent] problems and I'm wondering if you have too. Want to compare notes? [Leave a note under my door / text me at ___]. No pressure.

Small squiggle, no illustration (too small), no wordmark on the front. Tiny QR on the back edge, optional. This is the most personal piece; it should read as a handwritten note that happened to be printed.

### C. Building issues tally — neutral

Purpose: one shared log that becomes evidence. Kept by one person.

Format: full page, landscape, table: date · apartment · problem · reported to landlord? (date) · called 311? (SR number) · fixed? (date). Twelve rows per sheet; "page __ of __" footer. Blank PDF only; no generator needed. Wordmark pill and QR in the footer, openly — by the time this is in use, the group exists.

Header copy: "Building issues log — [address]. Keep this with one person. Take a photo of it after each meeting. It's the start of your HP action evidence."

Warning Amber rule, small: "Don't post this. It has apartment numbers on it."

### D. First-meeting agenda — neutral

Purpose: make the first meeting work for people who've never run one.

Format: one page, portrait, text-forward like the Know Your Rights flier. Static PDF plus a print-CSS page. No fields.

Content (draft):

> FIRST MEETING — 45 MINUTES
> 1. Go around: name, apartment, how long you've lived here, one thing that's bugging you. (10 min)
> 2. What's the same? Someone writes down every problem that more than one person has. Use the tally sheet. (10 min)
> 3. What the law says you can do together. [three Protect Blue bullets: tenant association right; retaliation is illegal; group HP action — one sentence each, VERIFY as above] (5 min)
> 4. Pick one ask. The one thing you'll put in writing to the landlord first. Small and specific beats big and vague. (10 min)
> 5. Who does what. One person writes the letter (use the generator at tenanttriage.nyc), one keeps the tally, one keeps the contact list. Set the next meeting date. (10 min)
> Don't decide tonight: rent strikes, lawyers, going to the press. Those are second-meeting decisions, after you've talked to Met Council or an organizer.

Illustration: "Idea octopus" if it fits the tone; otherwise none.

### E. Know Your Rights mini-card — overt

Purpose: hand to hand, wallet-sized, the rights in six lines.

Format: business-card size (3.5 × 2 in), ten per page, cut lines, double-sided. Static PDF only.

Front: wordmark pill; "You can organize. It's the law."; QR.

Back (draft, VERIFY every line):

> Your landlord can't stop you from forming a tenant group. (RPL §230)
> You can meet in the lobby or hallway at reasonable hours. (RPL §230)
> Retaliation for complaining or organizing is illegal. (RPL §223-b)
> You can talk to neighbors about your rent and your lease.
> Met Council hotline: [number]
> tenanttriage.nyc/organizing

Card copy uses citations on-card because it's a leave-behind and the reader may want to quote it; this is the one place in the family where the statute reference is on the face.

## Generator pages

Three of the five need fill-in (A, B, and — optionally — C's header). Build them in the existing letter-generator pattern: fields in-memory, a live print preview, "Print" and "Download PDF" (client-side, via the browser print-to-PDF flow; no server). Blank-field PDFs are also pre-exported for people who'd rather write by hand. All generator pages carry the standard footer data policy line.

## Copy and tone rules specific to this work

- The subtle pieces never use the words tenant, landlord, rights, organize, union, or association on the face.
- The neutral and overt pieces use the seasoned-organizer register: unafraid, respectful, not chirpy.
- No "we're so sorry," no "unfortunately," no "must."
- Every rights claim is one sentence, then "Here's what that means" if a second is needed.
- Nothing in the family asks anyone to give TTNYC anything.

## Accessibility

Fliers are print artifacts, but the generator pages are web pages: keyboard-operable fields, labels, live preview announced on change. PDFs get a tagged structure and document title. Body text on fliers no smaller than 12pt; the mini-card is the exception and should use 8.5pt minimum with tight but readable leading. Reading level: 6th grade for the subtle pieces, 8th for the rest.

## Review path

- Rights language (sections 2 and 6 of the page, agenda item 3, the mini-card back): Met Council hotline.
- Borough organizing group list: Holly verifies each is active before it ships.
- The rent strike warning: run past an organizer, since the phrasing matters.

## Build order

1. `/organizing/` page with sections 1–4 and 6–7, downloads section stubbed.
2. Agenda (D) and mini-card (E) as static PDFs — they're pure content and gate on legal review.
3. Tally (C) static PDF.
4. Meet-your-neighbors (A) generator.
5. Door slip (B) generator.
6. Free Fliers page update; scenario tile; contextual links.

## OPEN items for Holly

- Page name.
- QR placement on the subtle pieces (tear-off strip vs back vs none).
- Illustration picks from the Halftone collections for A, D, and the page hero.
- Whether the door slip offers a phone field at all (safety trade-off: it's the fastest way to connect and the most exposing).
- Whether to add a sixth piece later: a group letter cover sheet with signature lines that attaches to any generated scenario letter.
