#!/usr/bin/env python3
"""Build seed.json: the sample documents, drawings and app data.

The suite writes this into the browser on first visit. Only user content goes
in here, never the site's own pages or scripts, so the file manager shows what
a person made and nothing else. Re-run after changing the samples.
"""
import json
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

WELCOME = """<h1>Welcome</h1>
<p>This is a document. Type anywhere on the page and it saves when you press <strong>Ctrl S</strong> or the Save button.</p>
<p>The toolbar has the usual things: headings, lists, quotes, links, tables. <em>Italic</em>, <strong>bold</strong>, <u>underline</u>.</p>
<h2>Two ways out</h2>
<p>Download the document as-is, or use the Markdown button to get a <code>.md</code> copy for somewhere else.</p>
<blockquote>Everything here stays in your browser. Download anything you would be sorry to lose.</blockquote>"""

DRAWING = {
    "app": "yoph-paint",
    "version": 1,
    "width": 1200,
    "height": 800,
    "strokes": [
        {"id": "s1", "tool": "brush", "color": "#dd7e6b", "size": 10,
         "points": [[220, 470], [280, 400], [340, 470], [400, 400], [460, 470], [520, 400]]},
        {"id": "s2", "tool": "circle", "color": "#1f1f1f", "size": 6, "a": [700, 400], "b": [790, 490]},
        {"id": "s3", "tool": "line", "color": "#747775", "size": 6, "a": [180, 560], "b": [1000, 560]},
    ],
    "savedAt": "2026-01-01T00:00:00.000Z",
}

TODAY = date.today()
SOON = (TODAY + timedelta(days=3)).isoformat()
LATER = (TODAY + timedelta(days=10)).isoformat()
STARTED = (TODAY - timedelta(days=30)).isoformat()

DATA = {
    "/data/planner.json": json.dumps({
        "tasks": [
            {"id": "seed1", "title": "Read the help page", "status": "today", "priority": "high", "created": 1767225600000},
            {"id": "seed2", "title": "Draft the week", "status": "doing", "priority": "normal", "created": 1767225600000},
            {"id": "seed3", "title": "Open the file manager", "status": "done", "priority": "low", "created": 1767225600000},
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
            {"id": "seed7", "date": TODAY.isoformat(), "title": "Today"},
        ]
    }, indent=2),
}


def collect():
    files = {}
    files["/documents/Welcome.yophdoc"] = WELCOME
    files["/drawings/Starter sketch.yophpaint"] = json.dumps(DRAWING)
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
