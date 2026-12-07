#!/usr/bin/env python3
"""Build seed.json: the folders a new visitor starts with.

Deliberately empty. The suite should open on a clean workspace, so nothing is
preloaded and nothing sample-shaped can end up in the file manager. Re-run after
changing the folder list.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIRS = ["/data", "/documents", "/drawings", "/Forms"]


def main():
    payload = {"generated": "tools/build_seed.py", "dirs": DIRS, "files": {}}
    out = ROOT / "seed.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"seed.json: {len(DIRS)} folders, no files ({out.stat().st_size:,} bytes on disk)")


if __name__ == "__main__":
    main()
