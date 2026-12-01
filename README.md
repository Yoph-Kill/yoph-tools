# Yoph Suite

A small set of tools that run entirely in the browser: documents, a planner, a calendar, a timeline, a drawing canvas, a file manager, and an assistant that can read and edit your files.

Live: https://yoph-kill.github.io/yoph-tools/

Accounts, storage, sharing and the server-side assistant live in
`server/yoph-cloud.gs`, documented in [docs/cloud.md](docs/cloud.md).

## What is in here

```
index.html          home: tool grid + recent files
word.html           documents list          word-editor.html   the editor
paint.html          drawings list           paint-canvas.html  the canvas
planner.html        board of lists
calendar.html       month grid
timeline.html       dates on a line
ai.html             chat with the assistant
files.html          file manager
settings.html       every preference in one page
help.html           help hub                  help-*.html        one page per topic
STYLE.md            design rules
Profile-Hero.png    source art for the favicon and app icons
favicon.ico         browser tab icon
assets/             site.css, ui.js (shell, theme, preferences), vfs.js (file store),
                    ai.js (assistant + tools + chat store), paint-render.js (strokes and
                    flood fill), plan-store.js and cal-store.js (planner and calendar
                    data, shared by the board, the calendar and the timeline),
                    app-*.js (one per page), help-data.js (help text), help.js
                    (help renderer), icon-*.png, apple-touch-icon.png
tools/build_seed.py rebuilds seed.json (the folders a visitor starts with; no files)
tools/build_help.py writes help.html and every help-*.html from assets/help-data.js
```

No build step, no dependencies, no backend.

## The assistant

`assets/ai.js` talks to the selected provider with function calling. It is given six tools — `list_files`, `read_file`, `write_file`, `create_folder`, `rename_file`, `delete_file` — which run against the same store the UI uses, so anything the model writes shows up in Files immediately.

The key is entered in Settings and kept in `localStorage`, one per browser. `assets/ui.js` also has `AI_BUILTIN_KEY` for a key compiled into the page, which makes the assistant work on first visit — but it ships empty, because this repository is public. GitHub's push protection refuses to accept a key in a commit, and Google switches off keys it finds in public repositories, so a published key dies within the hour. Keep the constant empty and let people paste their own.

For a copy that asks nobody for a key, use `proxy/gemini-proxy.gs`: a small Apps Script web app that holds the key on its side and forwards `{model, body}` to Gemini. Deploy it, put the `/exec` URL in `AI_PROXY` (also in `assets/ui.js`), and the page talks to that instead. See `proxy/README.md`.

The built-in assistant pins its own model. Choose another provider in Settings to enter a key, an endpoint and a model of your own.

## Preferences

`settings.html` is a page, not a dialog. Everything on it is stored in `localStorage` under `yoph.prefs` as one JSON object, and applied by `UI.prefs` in `assets/ui.js`:

| Key | Values | Effect |
|---|---|---|
| `motion` | `full` \| `reduced` | Turns transitions off (`data-motion` on `<html>`) |
| `text` | `normal` \| `large` \| `larger` | `zoom` on `<body>`, so px sizes scale too |
| `density` | `comfortable` \| `compact` | Tighter padding (`data-density`) |
| `docFont` | `serif` \| `sans` | Document editor face (`data-docfont`) |
| `autosave` | `on` \| `off` | Editor saves 1.2s after you stop typing |
| `spellcheck` | `on` \| `off` | `spellcheck` on the editable paper |
| `weekStart` | `mon` \| `sun` | First column of the calendar grid |
| `confirmDelete` | `on` \| `off` | `UI.confirm()` skips the dialog when off |

Each page also sets the four `data-*` attributes in an inline script in `<head>`, before the stylesheet, so the first paint is already right. Theme stays in its own key (`yoph.theme`) and the assistant config in `yoph.ai`.

Settings also owns export and restore: one JSON file with every path and its contents, the folder list, the preferences and the theme.

## Help

`assets/help-data.js` holds the library as sections of articles; each article has a slug, a title, a summary and an HTML body. `assets/help.js` renders either the hub (`help.html`, no `data-help`) or one article (`<body data-help="calendar">`). `tools/build_help.py` writes the shells, taking the slug list from `help-data.js` and the asset version from `index.html` — so edit the data, run the tool, and the pages, titles and `?v=` stay in step.

## Files and where they go

`assets/vfs.js` keeps a JSON tree in the browser: gzip, base64, split into numbered chunks across cookies (a single cookie caps at ~4 KB, so the tree is sliced at 3.3 KB). Capacity is about 150 KB of text.

`seed.json` starts a visitor with empty folders and no files. Nothing is preloaded, so the file manager only ever shows things a person made. The app data files (`/data/*.json`) are created the first time something is saved.

- `/documents` — `.yophdoc` (HTML) and `.md`
- `/drawings` — `.yophpaint` (vector strokes, so drawings stay small)
- `/data` — `planner.json` (lists and tasks), `calendars.json` (calendars and
events, read by both the calendar and the timeline)
- `/chats` — assistant conversations

## Working on it

```bash
python3 -m http.server 8000        # serve the folder
python3 tools/build_help.py        # after editing assets/help-data.js
python3 tools/build_seed.py        # after changing the folders a visitor starts with
```

Then bump `?v=` on the asset links in the HTML so browsers pick up the change.

## Deploy

GitHub Pages serves `main` from the repository root. Push, and it is live in a minute.
