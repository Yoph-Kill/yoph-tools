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
tools/build_seed.py rebuilds seed.json (the folders a visitor starts with; no files)
```

No build step, no dependencies, no backend.

## The assistant

`assets/ai.js` talks to the Gemini API with function calling. It is given six tools — `list_files`, `read_file`, `write_file`, `create_folder`, `rename_file`, `delete_file` — which run against the same store the UI uses, so anything the model writes shows up in Files immediately.

The key is entered in Settings and kept in `localStorage`, one per browser. `assets/ui.js` also has `AI_BUILTIN_KEY` for a key compiled into the page, which makes the assistant work on first visit — but it ships empty, because this repository is public. GitHub's push protection refuses to accept a key in a commit, and Google switches off keys it finds in public repositories, so a published key dies within the hour. Keep the constant empty and let people paste their own.

For a copy that asks nobody for a key, use `proxy/gemini-proxy.gs`: a small Apps Script web app that holds the key on Google's side and forwards `{model, body}` to Gemini. Deploy it, put the `/exec` URL in `AI_PROXY` (also in `assets/ui.js`), and the page talks to that instead. See `proxy/README.md`.

Model defaults to `gemini-3.5-flash-lite`; Settings → List shows what your key can reach.

## Files and where they go

`assets/vfs.js` keeps a JSON tree in the browser: gzip, base64, split into numbered chunks across cookies (a single cookie caps at ~4 KB, so the tree is sliced at 3.3 KB). Capacity is about 150 KB of text.

`seed.json` starts a visitor with empty folders and no files. Nothing is preloaded, so the file manager only ever shows things a person made. The app data files (`/data/*.json`) are created the first time something is saved.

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
