#!/usr/bin/env python3
"""Collect the site's own source files into seed.json.

The file manager loads this once, writes it into cookies, and from then on the
whole site lives in the browser. Re-run after editing any page.
"""
import json
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INCLUDE = ["*.html", "assets/*.css", "assets/*.js", "README.md", "tools/*.py"]
SKIP = {"seed.json"}

WELCOME = """{
  "app": "yoph-word",
  "version": 1,
  "title": "Welcome to the cookie",
  "html": "<h1>Welcome to the cookie</h1><p>This document is not in a database. It is inside a cookie, split into chunks, gzipped, and it will disappear when you clear site data.</p><p>Open <b>Files</b> to see the whole tree, or <b>Help</b> to read what that means.</p>",
  "savedAt": "2026-01-01T00:00:00.000Z"
}"""

TODAY = date.today()
SOON = (TODAY + timedelta(days=3)).isoformat()
LATER = (TODAY + timedelta(days=10)).isoformat()
STARTED = (TODAY - timedelta(days=30)).isoformat()

DATA = {
    "/data/planner.json": json.dumps({
        "tasks": [
            {"id": "seed1", "title": "Open the file manager", "status": "done", "priority": "normal", "created": 1767225600000},
            {"id": "seed2", "title": "Write something in Word", "status": "today", "priority": "high", "created": 1767225600000},
            {"id": "seed3", "title": "Draw a line in Paint", "status": "doing", "priority": "low", "created": 1767225600000},
        ]
    }, indent=2),
    "/data/calendar.json": json.dumps({
        "events": [
            {"id": "seed4", "date": SOON, "title": "Read the help page"},
            {"id": "seed5", "date": LATER, "title": "Review the suite"},
        ]
    }, indent=2),
    "/data/timeline.json": json.dumps({
        "events": [
            {"id": "seed6", "date": STARTED, "title": "Suite rebuilt"},
            {"id": "seed7", "date": TODAY.isoformat(), "title": "Files moved into a cookie"},
        ]
    }, indent=2),
}


def collect():
    files = {}
    for pattern in INCLUDE:
        for path in sorted(ROOT.glob(pattern)):
            if not path.is_file() or path.name in SKIP:
                continue
            rel = "/" + path.relative_to(ROOT).as_posix()
            files[rel] = path.read_text(encoding="utf-8")
    files["/documents/welcome.yophdoc"] = WELCOME
    files.update(DATA)
    return files


def main():
    files = collect()
    dirs = sorted({"/" + "/".join(p.strip("/").split("/")[:-1]) for p in files if p.count("/") > 1} - {""})
    payload = {"generated": "tools/build_seed.py", "dirs": dirs, "files": files}
    out = ROOT / "seed.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=0), encoding="utf-8")
    total = sum(len(v) for v in files.values())
    print(f"seed.json: {len(files)} files, {total:,} chars ({out.stat().st_size:,} bytes on disk)")


if __name__ == "__main__":
    main()
