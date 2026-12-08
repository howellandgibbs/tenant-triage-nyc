#!/usr/bin/env python3
"""Build the viewing, move-in and move-out walkthroughs from walkthrough.html.

walkthrough.html (the repairs walkthrough) is the source: it holds the room
checklist, the styles and the script. The other three pages are the same tool
with different words around it and a different letter at the end. This script
copies the source and swaps those words, so the checklist and the code live
in one file.

    python3 scripts/build_walkthroughs.py
    python3 scripts/apply_nav.py          # marks the current page in the menu

Edit the room checklist or the script in walkthrough.html, edit the wording
for the other three pages in VARIANTS below, then rerun both. Never edit the
generated files by hand. Every swap must match the source exactly once, so a
change to walkthrough.html that breaks one stops the build with the reason.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "walkthrough.html"

SRC_TITLE = "Walk through your apartment — Tenant Triage NYC"
SRC_DESC = "Room-by-room NYC apartment inspection tool. Check what's broken and we'll write the letter to your landlord."
SRC_URL = "https://tenanttriagenyc.org/walkthrough"

SIGNATURE = (
    '            <p>Thank you,</p>\n'
    '            <p><input type="text" class="fill" data-field="tenant_name" placeholder="your name" size="22" aria-label="your name"><br>'
    '<input type="text" class="fill" data-field="tenant_phone" placeholder="phone number" size="18" aria-label="phone number"><br>'
    '<input type="text" class="fill" data-field="date" placeholder="today\'s date" size="14" aria-label="today\'s date"></p>\n'
)
ADDRESS = '<input type="text" class="fill" data-field="address" placeholder="street, apt #, borough, ZIP" size="34" aria-label="street, apt #, borough, ZIP">'
ITEMS = (
    '            <div class="letter-items" id="letter-items"></div>\n'
    '            <div class="letter-laws" id="letter-laws"></div>\n'
)


# Sections that Met Council has not reviewed yet carry this label on the page.
# Each page lists its unreviewed sections under "pending_review" in VARIANTS:
# "intro" (the box under the headline), "letter", "next" (what to do next).
# When a section has been reviewed, delete its name from that list and rerun.
REVIEW_FLAG = '<span class="draft-flag">Pending Met Council review</span>'


def versions(current):
    """The line under the standfirst that points to the other three pages."""
    links = [
        ("viewing", "walkthrough-viewing.html", "before you sign a lease"),
        ("move-in", "walkthrough-move-in.html", "when you move in"),
        ("repairs", "walkthrough.html", "when something needs repair"),
        ("move-out", "walkthrough-move-out.html", "when you move out"),
    ]
    names = {"viewing": "viewing", "move-in": "move-in", "move-out": "move-out"}
    rest = [f'<a href="{href}" class="inline-link">{text}</a>' for key, href, text in links if key != current]
    return (
        f'      <p class="walkthrough-versions">This is the {names[current]} walkthrough. '
        f'There are three more: {rest[0]}, {rest[1]}, and {rest[2]}.</p>\n'
    )


VARIANTS = {
    "walkthrough-viewing.html": {
        "key": "viewing",
        "title": "Check an apartment before you sign — Tenant Triage NYC",
        "desc": "Room-by-room checklist for viewing a NYC apartment. Check what's broken and get a note asking the landlord to fix it before you sign.",
        "crumb": "Viewing walkthrough",
        "label": "Viewing walkthrough",
        "h1": "Check the apartment before you sign.",
        "standfirst": "Go room by room during the viewing. Check what's broken. We'll write a note asking the landlord to fix it before you sign the lease.",
        "emergency": False,
        "pending_review": ["intro", "letter", "next"],
        "intro": """      <div class="intro-note">
        <p><strong>Why do this at the viewing?</strong> Before you sign is when a landlord is most willing to agree to repairs. After you sign, the same repairs can take months of follow-up.</p>
        <p><strong>What you'll get:</strong> a short note listing every problem you checked, grouped by room, that asks the landlord or broker to confirm in writing that each one will be fixed before you move in.</p>
        <p><strong>How long this takes:</strong> about 10 minutes. Take a photo of each problem as you go.</p>
        <p><strong>Check the building too.</strong> <a href="building/" class="inline-link">Look up the building</a> to see its open violations, complaints from other tenants, and who owns it.</p>
      </div>
""",
        "steps": [
            "Walk through each room and check off what's wrong.",
            "Add anything we missed using the &ldquo;add your own&rdquo; box in each room.",
            "Copy your note at the bottom and send it to the landlord or broker before you sign.",
        ],
        "letter_h2": "Your note",
        "letter_intro": "This note updates as you check items above. Fill in the address, who you're writing to, and your contact info, then copy and send.",
        "letter_label": "Note to the landlord or broker",
        "letter": (
            f'            <p>Subject: Repairs needed before move-in at {ADDRESS}</p>\n'
            '            <p>Dear <input type="text" class="fill" data-field="landlord" placeholder="landlord, management company, or broker" size="36" aria-label="landlord, management company, or broker">,</p>\n'
            '            <p>I viewed this apartment and I am interested in renting it. During the viewing I noticed the following conditions:</p>\n'
            + ITEMS +
            '            <p>Before I sign a lease, please confirm in writing that these will be repaired before the move-in date. I have photographs of each one.</p>\n'
            + SIGNATURE
        ),
        "copy": "Copy note",
        "show_laws": True,
        "next": """      <section class="whats-next">
        <h2>What to do next</h2>
        <ul>
          <li><strong>Send it before you sign.</strong> Email is best. It gives you a dated record of what you asked for.</li>
          <li><strong>Get the answer in writing.</strong> A reply by email or text counts. A promise made in person is hard to prove later.</li>
          <li><strong>Ask for the repairs to be written into the lease,</strong> or into a signed note attached to it, with a date they will be done by.</li>
          <li><strong>Keep your photos.</strong> If you take the apartment, they show what it looked like before you moved in.</li>
          <li><strong>If the landlord won't commit to repairs in writing,</strong> weigh that before you sign. You can still rent the apartment, and the law still requires the repairs, but you may have to push for them.</li>
          <li><strong>Signed the lease?</strong> Do the <a href="walkthrough-move-in.html" class="inline-link">move-in walkthrough</a> on your first day to record the apartment's condition.</li>
        </ul>
      </section>
""",
    },
    "walkthrough-move-in.html": {
        "key": "move-in",
        "title": "Record your apartment's condition at move-in — Tenant Triage NYC",
        "desc": "Room-by-room move-in checklist for NYC tenants. Record what was already broken or damaged, so it can't be taken out of your security deposit later.",
        "crumb": "Move-in walkthrough",
        "label": "Move-in walkthrough",
        "h1": "Record the apartment's condition when you move in.",
        "standfirst": "Go room by room before you unpack. Check what's already broken or damaged. We'll write a letter that puts it on record with your landlord.",
        "emergency": True,
        "pending_review": ["intro", "letter", "next"],
        "intro": """      <div class="intro-note">
        <p><strong>Why do this on day one?</strong> When you move out, your landlord can only keep deposit money for damage you caused. A dated record of what was already wrong is the best proof that you didn't cause it.</p>
        <p><strong>What you'll get:</strong> a letter listing every condition you checked, grouped by room. It tells your landlord these were present at move-in and asks for them to be repaired.</p>
        <p><strong>You can ask to inspect with your landlord.</strong> After you sign a lease and before you move in, New York law (General Obligations Law &sect;&nbsp;7-108) requires the landlord to offer you an inspection. If you inspect together, you both sign a written list of existing defects, and the landlord can't deduct for anything on that list. If nobody offered, this letter is your own record.</p>
        <p><strong>How long this takes:</strong> about 10&ndash;15 minutes. Photograph every room, including the ones with no problems.</p>
      </div>
""",
        "steps": [
            "Walk through each room and check off what's already broken or damaged.",
            "Add anything we missed using the &ldquo;add your own&rdquo; box in each room.",
            "Copy your letter at the bottom and send it to your landlord in your first week.",
        ],
        "letter_h2": "Your letter",
        "letter_intro": "This letter updates as you check items above. Fill in your address, landlord's name, move-in date, and your contact info, then copy and send.",
        "letter_label": "Move-in condition letter",
        "letter": (
            f'            <p>Subject: Condition of {ADDRESS} at move-in</p>\n'
            '            <p>Dear <input type="text" class="fill" data-field="landlord" placeholder="landlord or management company" size="32" aria-label="landlord or management company">,</p>\n'
            '            <p>I moved into this apartment on <input type="text" class="fill" data-field="move_date" placeholder="move-in date" size="16" aria-label="move-in date">. I walked through every room and found the following conditions, all of which were present when I moved in:</p>\n'
            + ITEMS +
            '            <p>I am sending this so that we both have a record of the apartment&rsquo;s condition at the start of my tenancy. I have dated photographs of each item. Please arrange to repair these conditions, and keep this letter with my file.</p>\n'
            + SIGNATURE
        ),
        "copy": "Copy letter",
        "show_laws": True,
        "next": """      <section class="whats-next">
        <h2>What to do next</h2>
        <ul>
          <li><strong>Send it by email in your first week</strong> and attach your photos. BCC yourself so you have a copy you can prove you sent.</li>
          <li><strong>Or send by USPS Certified Mail, Return Receipt Requested.</strong> About $10 at any post office. It gives you a signed delivery card.</li>
          <li><strong>Keep the letter, the photos, and your lease together.</strong> Same folder, same backup. You'll want them on the day you move out.</li>
          <li><strong>If the repairs don't happen,</strong> use the <a href="walkthrough.html" class="inline-link">repairs walkthrough</a> to write a formal repair request, then file a 311 complaint if you need to.</li>
          <li><strong>When you move out,</strong> do the <a href="walkthrough-move-out.html" class="inline-link">move-out walkthrough</a> and compare the two records.</li>
        </ul>
      </section>
""",
    },
    "walkthrough-move-out.html": {
        "key": "move-out",
        "title": "Record your apartment's condition at move-out — Tenant Triage NYC",
        "desc": "Room-by-room move-out checklist for NYC tenants. Record the apartment's condition on your way out and ask for your security deposit in writing.",
        "crumb": "Move-out walkthrough",
        "label": "Move-out walkthrough",
        "h1": "Record the apartment's condition when you move out.",
        "standfirst": "Go room by room, with your landlord at a move-out inspection or on your own after you've cleaned and packed. Check anything that's broken or worn. We'll write a letter that puts the apartment's condition on record and asks for your deposit.",
        "emergency": False,
        "pending_review": ["intro", "letter", "next"],
        "intro": """      <div class="intro-note">
        <p><strong>You can do this with your landlord.</strong> You have the right to ask for an inspection before you move out. It has to happen between two weeks and one week before your move-out date, with at least 48 hours&rsquo; written notice of the date and time. Afterward, the landlord gives you a written list of the repairs or cleaning they would deduct for, and you get the chance to take care of them before you go. Bring this checklist and go through it together. <a href="scenarios/security-deposit/inspection-letter.html" class="inline-link">Write an inspection request letter</a>, or read <a href="scenarios/security-deposit/#inspection" class="inline-link">how the inspection works</a>.</p>
        <p><strong>Then do it again on your last day.</strong> The inspection shows what your landlord plans to charge for. A second walkthrough after you've cleaned and packed records how you left the apartment.</p>
        <p><strong>Why do this on your way out?</strong> Your landlord can keep deposit money only for unpaid rent and for damage beyond normal wear and tear. A dated record of how you left the apartment is your evidence if they claim more.</p>
        <p><strong>What to check:</strong> anything broken, damaged, or worn, including problems that were there when you moved in and repairs you asked for that never happened. Those are not yours to pay for, and listing them shows you aren't hiding anything.</p>
        <p><strong>What you'll get:</strong> a letter that records the apartment's condition, grouped by room, and asks for your deposit and an itemized statement within 14 days.</p>
        <p><strong>How long this takes:</strong> about 10&ndash;15 minutes. Photograph every room, every appliance, and the inside of the oven and refrigerator.</p>
      </div>
""",
        "steps": [
            "If you can, ask your landlord for a move-out inspection one to two weeks before you leave, and go through this checklist together.",
            "Walk through each room and check off anything broken, damaged, or worn.",
            "Add anything we missed using the &ldquo;add your own&rdquo; box in each room.",
            "Copy your letter at the bottom and send it to your landlord when you return the keys.",
        ],
        "letter_h2": "Your letter",
        "letter_intro": "This letter updates as you check items above. Fill in your address, landlord's name, move-out date, and where to send your deposit, then copy and send.",
        "letter_label": "Move-out condition letter",
        "letter": (
            f'            <p>Subject: Condition of {ADDRESS} at move-out</p>\n'
            '            <p>Dear <input type="text" class="fill" data-field="landlord" placeholder="landlord or management company" size="32" aria-label="landlord or management company">,</p>\n'
            '            <p>I am moving out of this apartment on <input type="text" class="fill" data-field="move_date" placeholder="move-out date" size="16" aria-label="move-out date">. I walked through every room before leaving. The apartment is clean and empty. The following conditions are present. Each one was here before my tenancy began, was reported to you during it, or is normal wear and tear:</p>\n'
            + ITEMS +
            '            <p>I have dated photographs of every room. Please send my security deposit, with an itemized statement of any deductions, within 14 days of my move-out to: <input type="text" class="fill" data-field="forwarding" placeholder="your new mailing address" size="34" aria-label="your new mailing address"></p>\n'
            + SIGNATURE
        ),
        "copy": "Copy letter",
        "show_laws": False,
        "next": """      <section class="whats-next">
        <h2>What to do next</h2>
        <ul>
          <li><strong>Send it by email the day you return the keys</strong> and attach your photos. BCC yourself so you have a copy you can prove you sent.</li>
          <li><strong>Or send by USPS Certified Mail, Return Receipt Requested.</strong> About $10 at any post office. It gives you a signed delivery card.</li>
          <li><strong>Return the keys in a way you can prove.</strong> Hand them over and get a dated receipt, or photograph them with the person you gave them to.</li>
          <li><strong>Had an inspection with your landlord?</strong> Keep their written list with this letter. Anything they didn't list is harder for them to deduct for later.</li>
          <li><strong>Count 14 days from your move-out.</strong> The <a href="scenarios/security-deposit/" class="inline-link">security deposit guide</a> works out your dates and what to do if the deposit doesn't arrive.</li>
          <li><strong>Have your move-in record?</strong> Keep it with this one. If you didn't make one, your photos from today still count.</li>
        </ul>
      </section>
""",
    },
}


def swap(text, old, new, what):
    if text.count(old) != 1:
        sys.exit(f"build_walkthroughs: expected exactly one '{what}' in walkthrough.html, found {text.count(old)}")
    return text.replace(old, new)


def swap_block(text, pattern, new, what):
    found = re.findall(pattern, text, flags=re.S)
    if len(found) != 1:
        sys.exit(f"build_walkthroughs: expected exactly one {what} block in walkthrough.html, found {len(found)}")
    return re.sub(pattern, lambda m: new, text, count=1, flags=re.S)


def build(name, v):
    t = SOURCE.read_text()
    url = "https://tenanttriagenyc.org/" + name[:-5]

    # head
    if SRC_TITLE not in t or SRC_DESC not in t or SRC_URL not in t:
        sys.exit("build_walkthroughs: the title, description or canonical URL in walkthrough.html changed")
    t = t.replace(SRC_TITLE, v["title"]).replace(SRC_DESC, v["desc"]).replace(SRC_URL, url)
    t = swap(t, "<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- Generated from walkthrough.html by scripts/build_walkthroughs.py. Do not edit by hand. -->\n", "doctype")

    # top of the page
    t = swap(t, '<span class="current">Walk-through</span>', f'<span class="current">{v["crumb"]}</span>', "breadcrumb")
    t = swap(t, "        Apartment walkthrough\n", f'        {v["label"]}\n', "reading label")
    t = swap(t, "<h1>Walk through your apartment.</h1>", f'<h1>{v["h1"]}</h1>', "h1")
    t = swap_block(t, r'      <p class="standfirst">.*?</p>\n', f'      <p class="standfirst">{v["standfirst"]}</p>\n', "standfirst")
    t = swap_block(t, r'      <p class="walkthrough-versions">.*?</p>\n', versions(v["key"]), "versions line")
    if not v["emergency"]:
        t = swap_block(t, r'      <div class="emergency-callout" role="alert">.*?\n      </div>\n\n', "", "emergency callout")
    t = swap_block(t, r'      <div class="intro-note">.*?\n      </div>\n', v["intro"], "intro note")
    steps = "".join(f"          <li>{s}</li>\n" for s in v["steps"])
    t = swap_block(t, r'(?<=<h2>How this works</h2>\n)        <ol>.*?</ol>\n', f"        <ol>\n{steps}        </ol>\n", "how-it-works list")

    # the letter
    t = swap(t, "        <h2>Your letter</h2>\n", f'        <h2>{v["letter_h2"]}</h2>\n', "letter heading")
    t = swap(t, '<a href="#your-letter">Your letter</a>', f'<a href="#your-letter">{v["letter_h2"]}</a>', "sidebar letter link")
    t = swap_block(t, r'        <p class="section-intro">This letter updates live.*?</p>\n',
                   f'        <p class="section-intro">{v["letter_intro"]}</p>\n', "letter intro")
    t = swap(t, "              Letter to your landlord\n", f'              {v["letter_label"]}\n', "letter label")
    t = swap_block(t, r'(?<=<div class="template-body" id="letter-body">\n).*?(?=          </div>\n          <div class="template-footer">)',
                   v["letter"], "letter body")
    t = swap(t, '<span class="copy-btn-text">Copy letter</span>', f'<span class="copy-btn-text">{v["copy"]}</span>', "copy button")

    # after the letter
    t = swap_block(t, r'      <section class="whats-next">.*?</section>\n', v["next"], "what's next")

    # review flags
    pending = v.get("pending_review", [])
    if "intro" in pending:
        t = swap(t, '      <div class="intro-note">\n', f'      <div class="intro-note">\n        {REVIEW_FLAG}\n', "intro note opening")
    if "letter" in pending:
        t = swap(t, f'        <h2>{v["letter_h2"]}</h2>\n', f'        <h2>{v["letter_h2"]}</h2>\n        {REVIEW_FLAG}\n', "letter heading")
    if "next" in pending:
        t = swap(t, '        <h2>What to do next</h2>\n', f'        <h2>What to do next</h2>\n        {REVIEW_FLAG}\n', "next heading")

    # script
    t = swap(t, "const SHOW_LAWS = true;", f'const SHOW_LAWS = {"true" if v["show_laws"] else "false"};', "SHOW_LAWS")
    t = swap(t, "'tenantTriage.walkthrough.v1'", f"'tenantTriage.walkthrough.{v['key']}.v1'", "storage key")
    t = swap(t, "'tenantTriage.walkthrough.optin'", f"'tenantTriage.walkthrough.{v['key']}.optin'", "opt-in key")

    (ROOT / name).write_text(t)
    print("wrote", name)


def main():
    for name, v in VARIANTS.items():
        build(name, v)


if __name__ == "__main__":
    main()
