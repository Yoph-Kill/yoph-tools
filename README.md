# Yoph Suite

A small set of tools that run entirely in the browser: documents, a planner, a calendar, a timeline, a drawing canvas, a file manager, and an assistant that can read and edit your files.

Live: https://yoph-kill.github.io/yoph-tools/

## What is in here

```
index.html          home: tool grid + recent files
word.html           documents list          word-editor.html   the editor
paint.html          drawings list           paint-canvas.html  the canvas
planner.html        three-column board
calendar.html       month grid
timeline.html       dates on a line
ai.html             chat with the assistant
files.html          file manager
help.html           the manual
STYLE.md            design rules
Profile-Hero.png    source art for the favicon and app icons
favicon.ico         browser tab icon
assets/             site.css, ui.js (shell, theme, settings), vfs.js (file store),
                    ai.js (Gemini + tools + chat store), paint-render.js, app-*.js,
                    icon-*.png, apple-touch-icon.png
tools/build_seed.py rebuilds seed.json from the sample content
```

No build step, no dependencies, no backend.

## The assistant

`assets/ai.js` talks to the Gemini API with function calling. It is given six tools — `list_files`, `read_file`, `write_file`, `create_folder`, `rename_file`, `delete_file` — which run against the same store the UI uses, so anything the model writes shows up in Files immediately.

A key is compiled into `assets/ui.js` as `AI_BUILTIN_KEY`, so the assistant works on first visit with nothing to set up. The trade-off is real: this repository is public, so that key can be read and spent by anyone who opens the page. Keep it limited to the Generative Language API and a budget cap, and rotate it if it gets hammered. Settings takes a key of your own and stores it in `localStorage`; the built-in constant is only used while that is empty.

Model defaults to `gemini-3.5-flash-lite`; Settings → List shows what your key can reach.

## Files and where they go

`assets/vfs.js` keeps a JSON tree in the browser: gzip, base64, split into numbered chunks across cookies (a single cookie caps at ~4 KB, so the tree is sliced at 3.3 KB). Capacity is about 150 KB of text.

`seed.json` holds only sample content — a document, a drawing and the three data files — so the file manager shows things a person made, not the site's own pages and scripts.

- `/documents` — `.yophdoc` (HTML) and `.md`
- `/drawings` — `.yophpaint` (vector strokes, so drawings stay small)
- `/data` — planner, calendar, timeline
- `/chats` — assistant conversations

## Working on it

```bash
python3 -m http.server 8000        # serve the folder
python3 tools/build_seed.py        # after editing any page or asset
```

Then bump `?v=` on the asset links in the HTML so browsers pick up the change.

## Deploy

GitHub Pages serves `main` from the repository root. Push, and it is live in a minute.
