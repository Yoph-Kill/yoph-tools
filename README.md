# Yoph Suite

A local-first rebuild of the [original Google Sites version](https://sites.google.com/view/yoph-suite/home): same tools, same privacy position, a better surface — plus a file manager, and a file system that lives in cookies.

No build step, no dependencies, no backend. Open `index.html` (or the GitHub Pages URL) and everything runs in the tab.

**Live:** https://yoph-kill.github.io/yoph-tools/

## The tools

| Page | What it does | Writes to |
|---|---|---|
| `word.html` | Rich text document page: headings, lists, quotes, links, tables, live word count. Saves `.yophdoc` or exports Markdown. | `/documents/*.yophdoc` |
| `planner.html` | Three columns (Today / Doing / Done), drag and drop, click a card to cycle priority, double-click to rename. | `/data/planner.json` |
| `calendar.html` | Month grid; click a day to add an event, click an event to remove it. | `/data/calendar.json` |
| `timeline.html` | Dates on a horizontal track with year ticks, alternating cards. | `/data/timeline.json` |
| `paint.html` | Canvas with brush, eraser, line, circle and flood fill, plus undo and PNG export. | `/drawings/*.yophpaint` |
| `ai.html` | A local assistant: it parses the sentence and writes the file (document, task, event, timeline point, or a whole project). No network call, no model. | whatever you ask for |
| `files.html` | The file manager: tree, list, preview, new file/folder, upload, download, rename, delete, reset, and a raw cookie inspector. | the whole tree |
| `help.html` | The manual. | — |

## How a file system fits in a cookie

A cookie is limited to about 4 KB, so the suite does not use one cookie — it uses a numbered set:

1. The tree is `{ "/path": { "c": contents, "t": mtime } }` plus a list of folders.
2. It is serialised to JSON and gzipped with `CompressionStream` (falls back to raw base64 where unavailable).
3. The payload is base64-encoded and sliced into 3.3 KB chunks: `yfs0`, `yfs1`, `yfs2`…
4. `yfsn` holds the chunk count; `yfsv` holds the format version.
5. On load the chunks are joined, decoded, decompressed and parsed — no server involved at any point.

`assets/vfs.js` is the whole implementation (`read`, `write`, `mkdir`, `remove`, `rename`, `usage`, `cookieDump`). The cap is 48 chunks (~158 KB of base64), which is roughly 150 KB of gzipped text — thousands of notes, or a few hundred documents.

**Consequences, stated plainly:**

- Clearing site data deletes everything. There is no backup.
- Bitmaps do not belong in there, which is why Paint stores strokes and exports PNGs.
- `file://` origins cannot set cookies in most browsers. Serve the folder over HTTP (`python3 -m http.server`) or use the Pages URL.

## The seed

`seed.json` is generated from the site's own source files by `tools/build_seed.py`. On first load the file manager writes it into cookies, so after one visit the site really is stored in the browser — including the pages you are reading. Editing any page means re-running:

```bash
python3 tools/build_seed.py   # rewrites seed.json (24 files, ~120 KB of text)
```

## Structure

```
index.html  word.html  planner.html  calendar.html  timeline.html
paint.html  ai.html    files.html    help.html
assets/
  site.css        design system (tokens, shell, per-app layout, responsive)
  vfs.js          cookie-backed virtual file system
  ui.js           navigation, toasts, dialogs, storage meter, boot
  app-*.js        one script per tool
tools/build_seed.py   generates seed.json from the sources
seed.json             the initial file tree
```

Every page shares the same shell: a sticky rail, a sticky top bar, and a storage meter that reads live cookie usage.

## Deploying

Static hosting only. Push to `main`; GitHub Pages serves the repository root (`.nojekyll` is present so nothing is filtered).

```bash
git push origin main
```

## Notes

- Dark UI, emerald accent, one serif paper surface for Word — the document should look like paper, not like the app.
- No analytics, no fonts from a CDN, no third-party scripts. The only requests are the page itself plus its local assets and `seed.json`.
- Rebuilt from the Google Sites original, which used embedded HTML apps inside a Sites page; this version drops the wrapper and the ~1.5 MB of Sites scaffolding.
