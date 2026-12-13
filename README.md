# Yoph Suite

A workspace in the browser: documents, plain text, a planner, a calendar, group chats, forms, a timeline, a drawing board, a converter, translation, a file manager and an assistant that can read and edit your work.

Live: https://yoph-kill.github.io/yoph-tools/

The front end is static and has no build step. Accounts, files and sharing live in Supabase, and the browser talks only to one edge function.

## What is in here

```
index.html          home: tools and recent files
word.html           document list          word-editor.html   the editor
text.html           text file list         text-editor.html   the text editor
paint.html          drawing list           paint-canvas.html  the canvas
planner.html        board of lists
calendar.html       month grid
chats.html          group chats
forms.html          form list              form-editor.html   the builder
form.html           public form            form-responses.html responses
converter.html      file converter
translate.html      translate text with a free open API
timeline.html       dated events on one line
ai.html             chat with the assistant
admin.html          admin panel, shown only to admins
files.html          file manager
settings.html       every preference in one page
history.html        pages you visited in Yophuim
help.html           help library            help-*.html        redirects to #/slug
signin.html         sign in                 signup.html        create an account
share.html          landing page for a share link
downloads.html      public desktop app downloads
status.html         public status page: is it up, and what changed
desktop/            latest.json, the desktop update manifest
assets/             site.css, ui.js (shell, theme, preferences), viewport.js
                    (phone keyboard and safe-area sizing), vfs.js (tree),
                    cloud.js (session, transport, VFS adapter, shares),
                    ai.js (assistant loop, tools, assistant chat store),
                    chat-store.js and chat-notify.js (group chats and notifications),
                    form-store.js and form-share.js (forms and fill links),
                    paint-render.js, plan-store.js, cal-store.js,
                    app-*.js (one per page), popup.js (one-off message),
                    help-data.js, help.js, icons.js
supabase/           the `api` edge function, tests and migrations
server/             optional Apps Script archive endpoint
proxy/              legacy Gemini proxy, unused by the current client
tools/              build_help.py, build_seed.py, build_icons.py, status.mjs
seed.json           folders a new account starts with
status.json         the update history the status page reads (written by
                    .github/workflows/status.yml, do not edit by hand)
```

## Accounts, sync and sharing

Every app requires an account; Help, downloads, shared links and form fill links open without one. `assets/cloud.js` signs in, stores the session token in `localStorage`, and swaps the VFS cookie store for the cloud adapter. Files and preferences then follow the account to every device; `yoph.cache` keeps a local copy so pages paint before the network answers.

Sharing is per file. A link has a mode (`view` or `edit`), and people can be added by username. A grant on a folder covers everything inside it. Recipients can edit, rename and move with `edit`; removing an item from their list leaves the owner's copy. `assets/share.js` is the sheet used by Files, Calendar and Timeline; `share.html` is the link landing page.

Chats reuses this system for membership. A group is a small JSON file in `/data/chats`, owned by its admin and shared with members. Adding someone creates an `edit` share; a join link is the file's share link wrapped in `chats.html?join=`. Because `/data` is hidden in Files, group chats do not appear there. The admin can add or remove people and delete the group; members can leave. Groups need at least two people and have no member limit.

Messages are not kept in that file. Each one is a row in `chat_messages`, so a send writes one small row instead of rewriting the whole conversation. The page pulls messages after the last `seq` it has, sends optimistically, retries with a `clientId` so a lost reply does not duplicate, and keeps sending in order while Yoph AI is answering. Click a message to reply to it.

The backend is `supabase/functions/api`. It speaks one JSON action per request, hashes passwords with PBKDF2-SHA256, and enforces a 15 MB file limit and a 400 MB account limit. When Google Drive is configured, files over 3 MB, or files that would push resident database files past about 10 MB, go to Drive and are indexed in Supabase; the browser fetches them through the API. See [docs/cloud.md](docs/cloud.md) for the actions, tables and deploy steps.

## History

`history.html` is the account's Yophuim history. Yophuim keeps its browsing
history in `/data/yophuim/history.json` in the same account the suite uses, so
the page reads and edits that document through the normal file tree. Settings
links to it from its **History** section. The page groups pages by day, searches
by title or address, opens a row in a new tab, and deletes one row or the whole
list after asking. Yophuim also keeps a local copy on each device, so a deleted
page can return with the next sync if another device still has it.

## Status page

`status.html` is public and needs no account. It asks the service how it is from the browser, and lists every desktop release, every Yophuim release and every merged pull request as one history, newest first. `.github/workflows/status.yml` keeps that history current by running `tools/status.mjs` every half hour; see [docs/status-page.md](docs/status-page.md).

## Admin panel

`admin.html` is a normal app page with a separate access type, not a share. `ADMIN_USER_ID` in `supabase/functions/api/lib.ts` is always an admin; that account can grant the same read-only access to others by username or id. Admins can list every account and read its files, group chats and assistant chats. The admin routes never write to another account's files, settings or chats.

The panel only appears for admins: the home tile, rail picker and rail links are filtered client-side, and every admin action checks the account again on the server. Non-admins who open `admin.html` are sent back to the home page.

Admins also publish the one-off popup. `assets/popup.js` asks `popup.current` after sign-in and shows the latest message once per browser session; closing it records a dismissal for that account. Editing that popup keeps its id, so people who dismissed it do not see it again; **Create new** makes a fresh id. The popup is deliberately left off form fill, share, sign-in and sign-up pages, and it never blocks the page.

## The assistant

`assets/ai.js` runs one loop over three provider shapes: Gemini (the built-in and Google), OpenAI-compatible, and Anthropic. The built-in provider calls `ai.generate` on the edge function, which holds `GEMINI_API_KEY`, so visitors need no key.

The tools cover files, planner, calendar, forms, help and read-only group chats. File access is a preference: `off`, `read` or `write`. Off turns the assistant off; read allows listing and reading; write also allows changes. Chat access is separate: `never`, `ask` or `allow`; `@yophai` inside a group always sees that group.

A visitor's own key is stored in `localStorage` under `yoph.ai.key` and never leaves the browser except to that provider. Provider, model, endpoint, file access and chat access are account preferences, so they sync.

## Preferences

`settings.html` is a page, not a dialog. Preferences live in `localStorage` under `yoph.prefs` and are mirrored to the account's settings when you press **Save changes**. `UI.prefs` in `assets/ui.js` applies them.

| Key | Values | Effect |
|---|---|---|
| `theme` | `light` \| `dark` \| `system` | Colour scheme |
| `time24` | `off` \| `on` | 12-hour or 24-hour times |
| `text` | `normal` \| `large` \| `larger` | `zoom` on `<body>` |
| `density` | `comfortable` \| `compact` | Tighter spacing (`data-density`) |
| `motion` | `full` \| `reduced` | Turns transitions off (`data-motion`) |
| `docFont` | `serif` \| `sans` | Document editor face (`data-docfont`) |
| `wordAutosave` | `on` \| `off` | Word saves shortly after you stop typing; off adds a Save button |
| `textAutosave` | `on` \| `off` | Text saves shortly after you stop typing; off adds a Save button |
| `codeHighlight` | `on` \| `off` | Code colours in the Text editor |
| `spellcheck` | `on` \| `off` | `spellcheck` on the editable paper |
| `confirmDelete` | `on` \| `off` | Deletes ask first |
| `hideDone` | `on` \| `off` | Planner hides completed tasks |
| `weekStart` | `mon` \| `sun` | First column of the calendar |
| `railApps` | comma-separated app ids | One to six pinned apps in the desktop rail, in drag order |
| `aiProvider` | provider id | `builtin`, `google`, `openai`, … |
| `aiModel`, `aiBase` | text | Model and endpoint for your own provider |
| `aiAccess` | `off` \| `read` \| `write` | What the assistant may do with files and records |
| `aiChatAccess` | `never` \| `ask` \| `allow` | Whether the assistant may read group chats outside Chats |

Each page sets the four `data-*` attributes in an inline script in `<head>`, before the stylesheet, so the first paint is already right. Settings also owns export, restore and the account section.

## Files and storage

`assets/vfs.js` keeps the tree in memory and hands writes to `Cloud.adapter()` when signed in. Signed out it falls back to the cookie store, which is only used for the seed. `seed.json` starts a new account with empty `/documents`, `/drawings`, `/Forms` and `/data` folders and no files.

- `/documents` — `.yophdoc` (HTML), `.md` and `.txt`
- `/drawings` — `.yophpaint` (vector strokes and layers)
- `/Forms` — `.yophform` (questions and responses)
- `/Images` — pictures sent in group chats
- `/chats` — assistant conversations
- `/Converted` — Converter output
- `/data` — planner, calendar and group-chat data, hidden in Files
- `/data/chats` — group chat files, hidden in Files

Files has one default app per file type, plus an **Open with** sheet that lists every app that can read it. Plain text opens in Text; formatted documents open in Word. A drawing exports as PNG from Files. Text is stored as text; binary files are stored as data URLs. Images become WebP by default, and an upload is refused above 15 MB. When Google Drive is configured, files over 3 MB live in Drive and are fetched through Yoph. Account and group-chat photos are stored with those records, not under `/Images`, so deleting an image file cannot remove an icon that is in use.

Chats is the exception to the file-app rule: a group chat is a hidden `/data/chats` file, so it has no Files row and no Open with entry. The Chats page reads it directly.

## Help

`assets/help-data.js` holds the library as sections of articles. Each article has a slug, title, summary and HTML body. `assets/help.js` renders the hub and each article from the address bar (`help.html#/slug`).

`tools/build_help.py` writes one small redirect page per article (`help-<slug>.html`) so old links keep working. Add or rename an article in `help-data.js`, then run the tool.

## Working on it

```bash
python3 -m http.server 8000        # serve the folder
python3 tools/build_help.py        # after editing assets/help-data.js
python3 tools/build_seed.py        # after changing the folders a new account starts with
python3 tools/build_icons.py       # after changing the icon set
```

Bump the `?v=` on asset links in the HTML after changing an asset, so browsers pick it up.

## Deploy

GitHub Pages serves `main` from the repository root. Push, and it is live in a minute.

The edge function is deployed separately:

```bash
supabase db push
supabase functions deploy api --no-verify-jwt
```

It needs `SUPABASE_DB_URL` and `GEMINI_API_KEY`. Optional: `AI_DAILY_CALLS` (default 300), `DRIVE_URL` and `DRIVE_KEY` for Google Drive storage, and `ARCHIVE_URL`, `ARCHIVE_KEY`, `ARCHIVE_AFTER_DAYS` for the cold archive.
