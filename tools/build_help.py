#!/usr/bin/env python3
"""Write the help pages from assets/help-data.js.

Each article in HELP becomes help-<slug>.html, and help.html is the hub. Run this
after editing help-data.js so the pages, their titles and the asset versions
stay in step:

    python3 tools/build_help.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'assets' / 'help-data.js'

HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<title>{title}</title>
<script>try{{var t=localStorage.getItem('yoph.theme');var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';var p=JSON.parse(localStorage.getItem('yoph.prefs')||'{{}}')||{{}};r.dataset.motion=p.motion||'full';r.dataset.text=p.text||'normal';r.dataset.density=p.density||'comfortable';r.dataset.docfont=p.docFont||'serif'}}catch(e){{}}</script>
<link rel="icon" href="assets/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="assets/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="stylesheet" href="assets/site.css?v={version}">
</head>
<body{body_attr}>
<div class="app">
  <nav class="rail"></nav>
  <main class="main">
    <div id="help"></div>
  </main>
</div>

<script src="assets/vfs.js?v={version}"></script>
<script src="assets/icons.js?v={version}"></script>
<script src="assets/ui.js?v={version}"></script>
<script src="assets/help-data.js?v={version}"></script>
<script src="assets/help.js?v={version}"></script>
<script>UI.boot({{ active: 'help' }}).then(() => HELPUI.render());</script>
</body>
</html>
"""


def asset_version():
    match = re.search(r'site\.css\?v=(\d+)', (ROOT / 'index.html').read_text())
    if not match:
        raise SystemExit('Could not find the asset version in index.html')
    return match.group(1)


def articles(source):
    """Pull slug and title out of help-data.js without running JavaScript."""
    found = []
    for match in re.finditer(r"slug:\s*'([^']+)',\s*\n\s*title:\s*'([^']+)'", source):
        found.append((match.group(1), match.group(2)))
    return found


def write(path, text):
    path.write_text(text)
    print('wrote', path.relative_to(ROOT))


def main():
    version = asset_version()
    source = DATA.read_text()
    items = articles(source)
    if not items:
        raise SystemExit('No articles found in help-data.js')

    write(ROOT / 'help.html', HEAD.format(
        title='Help — Yoph Suite',
        version=version,
        body_attr='',
    ))

    for slug, title in items:
        write(ROOT / f'help-{slug}.html', HEAD.format(
            title=f'{title} — Yoph Suite help',
            version=version,
            body_attr=f' data-help="{slug}"',
        ))

    print(f'{len(items)} help pages at v{version}')


if __name__ == '__main__':
    main()
