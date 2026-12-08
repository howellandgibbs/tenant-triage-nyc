# SECURITY-DEPOSIT-PLAN.md

Plan for the security deposit suite on Tenant Triage NYC. Written for execution in VS Code Claude. Design decisions here are settled unless marked OPEN. Legal facts marked VERIFY are for Holly's review pass and the Met Council hotline call; they are not launch gates.

## Why this exists

Getting a deposit back is the single most common "after" question NYC renters ask, and the law (GOB §7-108, amended by HSTPA 2019) is unusually favorable to tenants and unusually little known. The suite turns the statute into a timeline, a set of letters, and a fallback path to small claims. It fits the current architecture: static, no uploads, in-memory form fills, print CSS.

## Scope

Five pieces, shipped together as one scenario flow with sub-pages:

1. Deposit timeline calculator
2. Move-out inspection request letter
3. Deposit demand letter (14-day deadline passed or deductions disputed)
4. Photo-log reminder set (no upload; reminders only, per locked decision)
5. Small claims walkthrough

Plus a "what the landlord can and can't deduct" explainer that all five link to.

Not in scope: rent-controlled units (statute excludes them; show a short note and route to the Met Council hotline), commercial leases, roommate-to-roommate deposits, deposits held by a co-op board.

## Entry points

- New scenario tile on All Scenarios: "I want my security deposit back" — sits in the "after" group once that grouping exists; until then, alongside existing scenarios.
- Cross-links from: lease-end rights page (when built), move-out checklist (when built), the walkthrough tool's final screen ("Moving out? Start your deposit timeline.").
- Homepage lookup panel does not change.

## Page structure

Route: `/scenarios/security-deposit/` with sub-pages:

- `index.html` — overview + timeline calculator + "what they can deduct" explainer
- `inspection-letter.html` — inspection request generator
- `demand-letter.html` — demand letter generator
- `small-claims.html` — walkthrough
- Photo reminders live inline on index and on the inspection page, not a separate page.

Use the existing scenario page template with the sticky sidebar nav. Reading label on hero: "8-minute read · Getting your deposit back" (adjust after copy is final).

## 1. Timeline calculator

Inputs (in-memory only, no persistence):

- Move-out date (date input; default empty)
- Did you give notice? If yes, notice date (date input). Used only to explain whether the landlord owed you an inspection offer.
- Did the landlord tell you in writing you could request an inspection? (yes / no / not sure)
- Has the landlord returned any of the deposit or sent an itemized statement? (yes / no / not yet)

Outputs, rendered as a vertical timeline with the current date marked:

- Inspection window: 14 days before move-out through 7 days before move-out. Statute: inspection "no earlier than two weeks and no later than one week before the end of the tenancy," landlord must give 48 hours written notice of the inspection date/time.
- Move-out date.
- Deadline for return + itemized statement: move-out date + 14 days. Show the exact date.
- If today is past that date and no statement received: Protect Blue callout — "The landlord missed the deadline. Under the law they lose the right to keep any of your deposit. Here's the letter to send." → demand-letter.html
- If today is before that date: "You have until [date]. Nothing to do yet except keep your records. Set a reminder." (Offer a downloadable .ics calendar event for the deadline; generate client-side.)

Copy rules: second person, exact dates not "soon," one idea per sentence. No red anywhere; overdue state uses Protect Blue because it hands the tenant leverage.

Edge cases:
- Move-out date in the future beyond 60 days: still compute, but lead with the inspection window.
- Tenant gave less than two weeks' notice: statute relieves the landlord of the inspection-offer duty in that case ("unless the tenant terminates the tenancy with less than two weeks' notice"). Show a neutral note; the 14-day return deadline still applies.
- Rent-controlled unit: gate question at the top of the page — "Is your apartment rent-controlled? (Not rent-stabilized — rent-controlled is rare and usually means you or a family member have lived there since 1971.)" If yes, show a note that this section of the law doesn't cover them and link to the Met Council hotline. VERIFY: confirm no 2025–2026 amendment changed the exclusion list; a 2026 secondary source implied a change affecting regulated units.

## 2. Inspection request letter

Generator in the existing letter-generator pattern (fields in-memory, print/copy/download as .txt, no persistence).

Fields: tenant name, apartment address + unit, landlord/management name and address, move-out date, preferred inspection dates (two options, both inside the 14-to-7-day window — validate and show the window), tenant phone or email for scheduling.

Body (draft, playbook voice, for Holly's edit):

> I'm moving out of [unit] at [address] on [move-out date]. Under New York General Obligations Law §7-108, I'm requesting an inspection of the apartment before I leave, and I'd like to be present. The law says this inspection should happen between [window start] and [window end], with at least 48 hours' written notice of the date and time. I'm available on [date 1] or [date 2]. After the inspection, please send me an itemized statement of any repairs or cleaning you plan to deduct from my deposit so I have a chance to fix them before I move out.

Sign-off: name, date, contact. Footer note in Accent Deep eyebrow style: "Send this by email and keep a copy. If you mail it, use certified mail and keep the receipt."

Photo reminder (inline, Accent Soft panel, not a callout): "Before the inspection, take photos of every room, every wall, the inside of the fridge and oven, and every fixture. Get the date in the frame if your phone doesn't stamp it. Keep them somewhere you won't lose them." No upload UI.

## 3. Demand letter

Two variants selected by a radio at the top:

A. "It's been more than 14 days and I've heard nothing."
B. "They sent deductions I don't agree with."

Shared fields: tenant name, old address + unit, forwarding address, landlord/management name + address, move-out date, deposit amount, date deposit was paid (optional), method of original payment (optional).

Variant A body (draft):

> I moved out of [unit] at [address] on [move-out date] and returned the keys. My security deposit was [$amount]. Under New York General Obligations Law §7-108(1-a)(e), you had 14 days from my move-out — until [deadline date] — to return my deposit with an itemized statement of any deductions. I haven't received either. Because the deadline has passed, the law says you've forfeited the right to keep any part of the deposit. Please send the full [$amount] to [forwarding address] within 10 days of this letter. If I don't receive it, I'll file in Small Claims Court, where the law also allows up to twice the deposit in damages for a willful violation.

Variant B fields add: list of disputed deductions (repeatable rows: item, amount claimed, why you dispute it — with a helper dropdown: "normal wear and tear," "was already like this when I moved in," "not documented in the itemized statement," "was fixed before I left," "caused by a prior tenant").

Variant B body (draft):

> I received your itemized statement dated [date] deducting [$total] from my [$amount] security deposit. I dispute the following: [list]. Under GOB §7-108, a landlord may keep deposit money only for unpaid rent, damage beyond normal wear and tear, unpaid utilities owed directly to you under the lease, or moving and storage of my belongings — not ordinary wear and tear and not damage caused by a prior tenant. Please return [$disputed amount] to [forwarding address] within 10 days. If we can't resolve this, I'll file in Small Claims Court.

Both variants: "Attach copies of your move-in agreement or photos if you have them. Don't send originals."

Tone check: steady, direct, next action visible. No "unfortunately," no "please note."

## 4. Photo-log reminders

Not a feature, a pattern. Three placements:

- On index: "If you haven't moved yet" panel — take photos now, before packing, of the empty-ish state; take them again after the last box is out.
- On inspection-letter: pre-inspection photo list.
- On small-claims: "What to bring" list includes the photos, printed, with dates.

Consistent with the walkthrough tool's photo prompts (reminders only).

## 5. Small claims walkthrough

Static page, sticky sidebar, print-tested to one page for the checklist section.

Sections:

- Is this the right court? Money only, up to $10,000, Civil Court in the borough where you or the landlord lives or does business. If the deposit plus double damages is more than $10,000, note that and route to legal help. VERIFY: confirm the $10,000 NYC limit is current.
- What you're asking for: the deposit, plus up to 2× the deposit for a willful violation, plus court costs. Explain "willful" in one sentence and set expectations: judges don't always award it.
- Before you file: send the demand letter first (link back), give it 10 days, keep proof of sending.
- Filing: where (list the five Civil Court addresses with a "This will take you to the NY Courts website" labeled link), fee, what to bring, that the clerk serves notice by mail. VERIFY: filing fee and whether appearances are still remote/hybrid; the Legal Aid page noted remote appearances "as of last update."
- Your evidence, in the order a judge will want it: lease, proof of deposit paid, move-in inspection agreement if any, move-out photos with dates, inspection request and any reply, itemized statement or proof none came, demand letter and proof of sending, forwarding address proof.
- The hearing: what happens, how long, what to say in two minutes. Housing Court Answers and the Small Claims Court Action Center (800-566-5020) as the human handoff, explicit and unambiguous.
- If you win: how collection works, in plain terms, and that a judgment isn't the same as a check.

Warning Amber callout, once: "Don't skip the demand letter to save time. Judges expect to see that you asked first."

## Explainer: what they can and can't deduct

Short table, Ink on Paper, no color: allowed (unpaid rent; damage beyond normal wear and tear; utilities owed directly to the landlord under the lease; moving/storage of your stuff) versus not allowed (normal wear and tear; anything noted in your move-in agreement; damage from a prior tenant; cleaning that's really just wear; anything not on an itemized statement sent within 14 days). One paragraph on the one-month cap and on the interest rule for buildings with six or more units (landlord must hold the deposit in a NY bank account and pay interest minus a 1% admin fee). VERIFY: interest rule details under GOB §7-103.

## Legal citations

Add to the lawText lookup object:

- `gob-7-108-1a-a` one-month cap
- `gob-7-108-1a-b` allowed deductions
- `gob-7-108-1a-c` move-in inspection
- `gob-7-108-1a-d` move-out inspection window and 48-hour notice
- `gob-7-108-1a-e` 14-day return + itemized statement + forfeiture
- `gob-7-108-1a-g` willful violation, up to 2× deposit (VERIFY subsection letter)
- `gob-7-103` deposit held in trust, interest for 6+ unit buildings (VERIFY)

Every citation displays as "Here's what that means" plain-language first, statute reference second, per the guide.

## Storage and privacy

All form fields in-memory only; die on refresh (matches scenario template fill-ins). No localStorage for this suite. The .ics download is generated client-side with no network call. No analytics beyond existing aggregate page views.

## Accessibility

Date inputs must be keyboard-operable and announce computed deadlines via the existing live-region pattern. Timeline renders as an ordered list under the hood; visual timeline is CSS. Print: the timeline and the deduction table must each print to one page. Reading level check with Hemingway on all copy; target 8th grade.

## Illustration

One piece on index only, from the Halftone collections: "Person with coffee" (transition/breather) or a moving-box piece if one exists in the set (Holly to pick). None on the letter pages (text-forward, like Know Your Rights).

## OPEN items for Holly

- Scenario tile wording: "I want my security deposit back" vs "Getting my deposit back."
- Whether to offer the .ics reminder or keep it simpler.
- Whether the demand letter should mention double damages in variant B as well as A (it's leverage, but it may read as a threat too early).
- Illustration choice.

## Handoff to review

Send Met Council (hotline) the three letter bodies and the deduction table. Those are the claims that matter; the rest is procedure.

## Sources used for this plan

- GOB §7-108: https://www.nysenate.gov/legislation/laws/GOB/7-108
- Legal Aid NYC on small claims: https://legalaidnyc.org/get-help/consumer-debt-taxes/what-you-need-to-know-about-small-claims-court/
- NY AG rent security guide: https://ag.ny.gov/sites/default/files/rent_security.pdf
