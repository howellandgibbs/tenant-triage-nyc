#!/usr/bin/env python3
"""Write the shared site header into every page.

The site is static HTML with no build step, so the header is repeated in each
file. This script is the one place the menu is defined: edit NAV below, run

    python3 scripts/apply_nav.py

from the repo root, and every page's <header class="site-header"> block is
rewritten with the right relative paths and the current page marked. It also
makes sure each page loads nav.css and nav.js, and strips the old per-page
header CSS that nav.css replaced. Safe to run repeatedly.

Pass --check to exit non-zero if any page is out of date (nothing is written).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (label, [(link text, path from the site root), ...]) for a group,
# or (label, path) for a plain link.
NAV = [
    ("Before you rent", [
        ("Look up a building", "building/"),
        ("Room-by-room walkthrough", "walkthrough.html"),
    ]),
    ("During your tenancy", [
        ("All scenarios", "index.html"),
        ("Free help", "free-help.html"),
    ]),
    ("When your lease ends", [
        ("Lease non-renewal", "scenarios/lease-non-renewal.html"),
        ("Security deposit", "scenarios/security-deposit/"),
    ]),
    ("About", "about.html"),
]
CTA = ("Free fliers", "fliers.html")

# Pages that deliberately have no site header.
SKIP = {"flier.html", "lookup-test.html", "og-image-template.html"}
SKIP_DIRS = {"vendor", "node_modules", "claude", ".git", ".claude", "images", "scripts"}

HEADER_RE = re.compile(r'[ \t]*<header class="site-header">.*?</header>\n', re.S)
# The header rules each page used to carry inline (and scenarios.css carried
# for the scenario pages), from ".site-header {" through the 600px nav block.
OLD_CSS_RE = re.compile(
    r'[ \t]*\.site-header \{.*?@media \(max-width: 600px\) \{\s*\.site-nav \{[^}]*\}\s*'
    r'\.site-nav a\.nav-cta \{[^}]*\}\s*\}\n',
    re.S,
)


def pages():
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if set(rel.parts[:-1]) & SKIP_DIRS or rel.as_posix() in SKIP:
            continue
        yield path, rel.as_posix()


def is_current(page, target):
    """A directory link ("building/") is current for that directory's index."""
    if target.endswith("/"):
        return page == target + "index.html"
    return page == target


def render(page):
    # 404.html is served at any path, so its links must be root-absolute.
    prefix = "/" if page == "404.html" else "../" * page.count("/")

    def href(target):
        if page == "404.html" and target == "index.html":
            return "/"
        return prefix + target

    def link(text, target, cls, indent):
        current = ' aria-current="page"' if is_current(page, target) else ""
        return f'{indent}<li><a href="{href(target)}"{cls}{current}>{text}</a></li>'

    out = [
        '  <header class="site-header">',
        '    <div class="site-header-inner">',
        f'      <a href="{href("index.html")}" class="wordmark">',
        '        <span class="wordmark-main">Tenant Triage</span>',
        '        <span class="wordmark-accent">NYC</span>',
        '      </a>',
        '      <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-nav" hidden>'
        '<span class="nav-toggle-icon" aria-hidden="true"></span>Menu</button>',
        '      <nav class="site-nav" id="site-nav" aria-label="Main">',
        '        <button type="button" class="nav-close">Close</button>',
        '        <ul class="nav-list">',
    ]
    for n, (label, item) in enumerate(NAV, 1):
        if isinstance(item, str):
            current = ' aria-current="page"' if is_current(page, item) else ""
            out.append(f'          <li><a href="{href(item)}" class="nav-link"{current}>{label}</a></li>')
            continue
        has_current = any(is_current(page, target) for _, target in item)
        cls = "nav-group has-current" if has_current else "nav-group"
        out += [
            f'          <li class="{cls}">',
            f'            <button type="button" class="nav-group-btn" aria-expanded="false" aria-controls="nav-sub-{n}">{label}</button>',
            f'            <ul class="nav-sub" id="nav-sub-{n}">',
        ]
        out += [link(text, target, "", "              ") for text, target in item]
        out += ['            </ul>', '          </li>']
    current = ' aria-current="page"' if is_current(page, CTA[1]) else ""
    out += [
        f'          <li class="nav-cta-item"><a href="{href(CTA[1])}" class="nav-cta"{current}>{CTA[0]}</a></li>',
        '        </ul>',
        '      </nav>',
        '    </div>',
        '  </header>',
    ]
    return "\n".join(out) + "\n", prefix


def apply(text, page):
    header, prefix = render(page)
    if not HEADER_RE.search(text):
        return None
    text = HEADER_RE.sub(lambda m: header, text, count=1)
    text = OLD_CSS_RE.sub("", text, count=1)
    css = f'<link rel="stylesheet" href="{prefix}nav.css">'
    if css not in text:
        text = text.replace("</head>", f"  {css}\n</head>", 1)
    js = f'<script src="{prefix}nav.js"></script>'
    if js not in text:
        text = text.replace("</body>", f"  {js}\n</body>", 1)
    return text


def main():
    check = "--check" in sys.argv
    stale = []
    for path, page in pages():
        old = path.read_text()
        new = apply(old, page)
        if new is None:
            print(f"no site header, skipped: {page}")
            continue
        if new != old:
            stale.append(page)
            if not check:
                path.write_text(new)
    # scenarios.css carried the same header rules for the scenario pages
    css_path = ROOT / "scenarios.css"
    css_old = css_path.read_text()
    css_new = OLD_CSS_RE.sub("", css_old, count=1)
    if css_new != css_old:
        stale.append("scenarios.css")
        if not check:
            css_path.write_text(css_new)
    verb = "out of date" if check else "updated"
    print(f"{len(stale)} file(s) {verb}" + (": " + ", ".join(stale) if stale else ""))
    return 1 if (check and stale) else 0


if __name__ == "__main__":
    sys.exit(main())
