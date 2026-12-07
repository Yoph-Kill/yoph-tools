#!/usr/bin/env python3
"""Write a redirect page for every help article.

help.html is the help shell: it renders the hub and each article from
assets/help-data.js at #/<slug>. The old help-<slug>.html addresses remain as
small redirects, so existing links and bookmarks keep working. Run this after
adding, renaming or removing an article:

    python3 tools/build_help.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'assets' / 'help-data.js'

STUB = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<title>{title} — Yoph Suite help</title>
<link rel="canonical" href="help.html#/{slug}">
<meta http-equiv="refresh" content="0; url=help.html#/{slug}">
<script>location.replace('help.html#/' + '{slug}');</script>
</head>
<body>
<p>This page is now part of <a href="help.html#/{slug}">Help</a>.</p>
<script src="assets/viewport.js?v=1"></script>
</body>
</html>
"""


def articles(source):
    """Pull slug and title out of help-data.js without running JavaScript."""
    found = []
    for match in re.finditer(r"slug:\s*'([^']+)',\s*\n\s*title:\s*'([^']+)'", source):
        found.append((match.group(1), match.group(2)))
    return found


def main():
    items = articles(DATA.read_text())
    if not items:
        raise SystemExit('No articles found in help-data.js')

    slugs = set()
    for slug, title in items:
        if not re.fullmatch(r'[a-z0-9-]+', slug):
            raise SystemExit(f'Unsafe slug: {slug!r}')
        slugs.add(slug)
        path = ROOT / f'help-{slug}.html'
        path.write_text(STUB.format(title=title, slug=slug))
        print('wrote', path.relative_to(ROOT))

    for path in ROOT.glob('help-*.html'):
        slug = path.stem.removeprefix('help-')
        if slug not in slugs:
            path.unlink()
            print('removed', path.relative_to(ROOT))

    print(f'{len(items)} help redirects')


if __name__ == '__main__':
    main()
