# yoph-tools memory

- Yoph Suite is a no-build static site: `*.html` + `assets/*.js`, state in cookies via `assets/vfs.js`
  (VFS needs `await VFS.init('seed.json')` before use), `seed.json` built by `tools/build_seed.py`.
  Bump the `?v=NN` cache-bust strings in the HTML when assets change (now `v=58`).
- `seed.json` is now folders only (`/data`, `/documents`, `/drawings`), no files: the suite starts
  empty. `ui.js` `dropSampleContent()` removes the old sample doc/drawing/`seed\d+` data entries once
  per browser (localStorage `yoph.seed.samples`), matching them by content, not by name.
  `dropLegacySeed()` deletes the site's own pages/scripts that once showed up in the Files UI.
- Rail entries are all `<a>` now that Settings is a page (`settings.html`); `.nav-item` still resets
  `border`/`background` so a stray `<button>` there would not wear the UA frame.
- Settings is a full page, not a dialog: `settings.html` + `assets/app-settings.js`, sections
  Appearance / Writing / Assistant / Calendar / Files and data / About, with a sticky section list
  and a live filter over `data-search` keywords. `openSettings()` in `ui.js` just navigates there.
- Preferences live in localStorage `yoph.prefs` as one JSON object and are applied by `UI.prefs`
  (motion, text, density, docFont, autosave, spellcheck, weekStart, confirmDelete). Four of them
  are `data-*` attributes on `<html>`, set by the inline script in every page head *before* the
  stylesheet so there is no flash; text size uses `zoom` on `<body>` because most sizes are px.
  `UI.confirm()` replaces `UI.dialog()` for deletes and returns true at once when the setting is off.
- Help is a library: `assets/help-data.js` (sections -> articles -> HTML body), `assets/help.js`
  renders the hub or one article from `<body data-help="slug">`. `tools/build_help.py` writes
  `help.html` + `help-<slug>.html` (slugs and the asset version are read from the data file and
  `index.html`). Never hand-edit the generated shells; edit the data and re-run the tool.
- Author `display: block` (e.g. `.help-card`) beats the UA `[hidden]` rule, so filtering silently
  fails. `site.css` now carries `[hidden] { display: none !important; }` near the reset.
- Mobile rail (<=980px) gives every item `flex: 1 1 0` with icons only, so all ten tools fit on a
  360px screen; the old fixed padding pushed Settings off the end.
- Mobile (<=760px): sheets dock to the bottom, `.paint-tools` wraps, calendar cells show dots and a
  day opens a sheet, planner cards carry a `⋯` menu (`UI.choose`) because drag does not work on
  touch, inputs are 16px to stop iOS zooming.
- Yoph AI has an optional shipped key, `AI_BUILTIN_KEY` in `assets/ui.js` (used by `aiConfig()` when
  the stored key is empty), and it is committed **empty on purpose**. Tried it with a real key:
  GitHub push protection blocked the commit until the owner allowed it, and once public Google
  disabled the key (401 `ACCESS_TOKEN_TYPE_UNSUPPORTED`). A key cannot live in this public repo.
  Settings writes localStorage `yoph.ai` (`key`, `model`, `access`). `access` must be
  off|read|write; anything else sends zero tool declarations and the model answers
  MALFORMED_FUNCTION_CALL. `aiConfig()` now normalises it. Details in 2026-11-30.md.
- Chat photos: `assets/camera-capture.js` (camera in a page layer, returns a `File`, no
  navigation) + `touchOnly()` in `app-chats.js`; never use `capture=` on a file input — it
  reloads the page and the pending message dies. `site.css` v99, `app-chats.js` v30.
- Desktop folder sync had **no watcher**: `~/Yoph` changes waited 20 min. Now `fs.watch`
  (2s debounce) + tray "Sync now"; `desktop-files.js` compares real paths (symlink guard).
- **Desktop file scope (1.4.6):** `desktop-files.js` works on **real paths only** — `BASE =
  path.parse(os.homedir()).root`, so "/" is `C:\` and `C:\Users\ada` resolves as-is. There is no
  root argument and no folder confinement; 1.4.5's `computerAccess` toggle was removed because
  *Yoph AI access* (ask/allow/off) is the only gate. Yoph documents are **not** read from disk: the
  prompt sends the model to `list_files`/`read_file` (the folder is already synced). Kept guards:
  `refuseRoot()` (a drive root can't be deleted or a move destination), hidden-file filter,
  `SEARCH_DIRS = 2000`. Website side is `assets/ai.js?v=87`.
- **Never put a literal user name in the assistant prompt.** `C:\\Users\\ada` as an example got
  copied verbatim into tool calls, and the model then reworded "There is no folder at X" into
  "Windows would not open X". The app has a `home` action (1.4.8) that returns the real home path,
  user name and existing folders; the prompt tells the model to call `desktop_home` first.
- **`desktop_list` of a drive root fails on Windows unless locked entries are skipped.** `C:\`
  holds `DumpStack.log.tmp` (EPERM even for its owner), so one failed `stat` used to sink the whole
  folder. `entryOf()` returns null for EPERM/EACCES/EBUSY/ENOENT/ELOOP and `listFolder` counts them
  in `skipped`. Diagnose desktop failures by querying D1 directly:
  `select action, status, error from desktop_commands order by created_at desc` via the Cloudflare
  API (`/accounts/<id>/d1/database/<db>/query`) — that is how the real cause was found.
- **git push works, but only with the right username.** The runtime helper
  (`~/.openhands/git-credential-helper`, wired in `~/.gitconfig` as
  `credential.https://github.com.username = x-access-token`) hands out an installation
  token that is read-only for yoph-tools/Website. Fix per repo:
  `git config --unset-all credential.helper; git config --add credential.helper ""` (resets
  the inherited list), then `--add credential.helper '!f() { echo username=Yoph-Kill; echo
  password=$Github_Access_Token; }; f'`, plus `credential.https://github.com.username
  Yoph-Kill`; and drop any token embedded in `remote.origin.url`. `x-access-token` as the
  username gets 403 even with a writable token. No secret is written to disk by this.
- `$GITHUB_TOKEN` cannot see the private repos at all (404); `$Github_Access_Token` can.
  The `create_pr` tool uses `GITHUB_TOKEN`, so it fails here — use the API or `git push`.
- Deno is not preinstalled: `sudo apt-get install -y unzip` first, then the install script.
- Zero-setup AI needs a proxy, not a key: `proxy/gemini-proxy.gs` (Apps Script web app) forwards
  `{model, body}`; the page posts it as `text/plain` to dodge the CORS preflight Apps Script cannot
  answer, and `AI_PROXY` in `assets/ui.js` switches the client over. Apps Script returns HTTP 200
  even for errors, so the client reads `error.code`.
- Model notes (this environment): 3.5-flash-lite and 3.1-flash-lite work; 3.8/3.7-flash 503;
  3.6-flash and gemini-flash-latest hang; gemini-pro-latest 429.
- `git push` with the ambient credential returns 403: `$GITHUB_TOKEN` is a GitHub App installation
  token with metadata only (`POST /git/refs` -> "Resource not accessible by integration"), and
  `$OH_GIT_CREDENTIAL_ACCESS_TOKEN_GITHUB` is dead (401). Needs the owner's classic PAT, used inline
  (`git push https://<pat>@github.com/Yoph-Kill/yoph-tools.git <branch>`) so the remote URL stays
  clean. Never commit or echo the token; scrub `~/.bash_history` after use.
- GitHub Pages serves `main`, so work is only live after a merge there (build takes ~30s; check
  `GET /repos/{o}/{r}/pages/builds/latest` then curl the live `?v=`). Merge with
  `PUT /pulls/N/merge-async` (`merge_method=squash`) and poll `/merge-async/<uuid>`.
- Outage page `offline.html` (reached from `checkStatus()` in cloud.js, which caches `status.get` in
  sessionStorage for 60 s): no timers - one check on load, then Try again, which must also drop
  `yoph.status` or index bounces straight back. `Intl` rejects `timeZoneName` alongside
  `dateStyle`/`timeStyle`; keep the try/catch around the network call, not the render.
- Data lives in two stores shared across pages: `plan-store.js` (`/data/planner.json`, lists of
  tasks) and `cal-store.js` (`/data/calendars.json`, calendars + events; the timeline is a view of
  it). Paint strokes and flood fill are in `paint-render.js`.
- Class names collide easily in this sheet: `.task` is the planner card, `.check` is the checkbox,
  `.chip-swatch` is a colour dot. Qualify new ones (`.cal-dot.is-task`) instead of reusing a bare
  name, or the other component's padding/border comes with it.
- Dev backend: Supabase edge function at `http://localhost:12001/` (`supabase/functions/api/api.ts`),
  static site at `http://localhost:12000/` served from a copy in `/tmp/site2` whose `cloud.js`
  `ENDPOINT` is rewritten to the local API. `files.put` takes `{files:[{name,parentId,app,content}]}`
  and `files.delete` takes `{ids}`, not `id`/`path`.
- Sharing: `writeCache` stores only files you own, so a shared file's `access` is known only after
  the first live pull — any page that decides read-only must re-check on `cloud-changed` **and**
  `Cloud.whenSynced()`. The cache is per account (`user` field, checked in `readCache`); without that
  the next person to sign in in the same browser inherits the previous tree.
- Local preview server must bind the container IP (`10.8.22.212:12001`). `0.0.0.0` gives
  EADDRINUSE (runtime proxy owns it) and `127.0.0.1` is a 502 from the public host. Serve with
  `Cache-Control: no-store` while iterating, or old `?v=` assets keep masking fixes.

## UI shell
- Icons: Material Symbols via `tools/build_icons.py` -> `assets/icons.js`, loaded before ui.js on
  every page (help template included in `tools/build_help.py`).
- Sticky: never `height: 100%` on body; phone rail height is CSS `--rail-h: 57px`, never measured
  in JS. Text size scales with `--zoom` on body; `.rail` divides 100dvh by it.
- AI chat is one fixed-height frame; composer is static at the foot, thread scrolls inside. Under
  980px it is a drawer: `.chat-top` + `.chat-scrim`, `body.chat-body` stops the page scroll.
- Paint docs are v2 with `layers`; fill stores a raster stroke on the active layer only.
- Providers: `AI_PROVIDERS` in ui.js, shapes builtin/google/openai/anthropic; `callModel` returns a
  Gemini-shaped reply for all of them.
- Cloud boot order matters: `VFS.init` awaits `Cloud.booted` while a token exists, `CAL.ensure`
  awaits `Cloud.ready`, and a pull with new calendar files calls `CAL.reload()`. Without this the
  tree is built from the local copy before the account answers and the calendar paints nothing.
  Cloud cold start can exceed the 8 s boot caps, so guard every store against saving a blank state
  before `Cloud.synced`.

## Backend deployment (2026-12-01)
- Live client endpoint: `AKfycbz4-GlluxUbfuiVnppIp7VyzAx4XLn-ONdEIj-GbGlzHr3MEsaXIj8wiwfsxwZij-dy`
  in `assets/cloud.js` (`ENDPOINT`); asset version now `?v=61`.
- That deployment serves path-keyed dedupe (one row per path) and id-less upsert. It does NOT yet
  include the newest-row fix committed in `server/yoph-cloud.gs` — deploying it means pasting the
  file into the script editor and deploying **New version** of the existing deployment.
- Sheets backend is slow: ~11–13 s per call when cold, so a page boot takes 20–60 s. Always wait a
  minute before judging a UI state; a 0-event calendar right after load is usually not loaded yet.
- `auth.login` rate-limits: too many logins returns 429 "Wait 15 minutes". Reuse a minted session
  token instead of logging in for every probe.
- Files rows can keep a `parentId` pointing at a deleted folder. The browser must trust the row's
  `path` column; walking parentId lands on a different path and the store then invents a blank file.

## Backend cost model (2026-12-01)
- A request's time in Apps Script is the number of sheet touches. `SpreadsheetApp.openById` plus
  `getRange().getValues()` each cost a round trip; a per-file loop over `fileById`/`accessFor`
  re-read `Files`/`Shares` dozens of times (343 reads for a 30-file shared tree).
- Fixed in `040683c`: `RUN` keeps the workbook, sheet handles, table reads and Map indexes for one
  execution (`indexOf(table, key, build)` + `dropIndexes(table)`); `writeContent` is one range write.
- Rule when editing the backend: after `deleteRow`, call `forget(table)`; after `append`, indexes are
  dropped automatically; mutate a cached row in place and `writeRow` keeps the cache honest.
- `files.list` accepts `content: true` (files ≤200 KB, 1.5 MB per reply). The client asks for it and
  falls back to `files.get` when the answer has no content, so old deployments still work.
- Verify backend logic without deploying: /tmp/bench/harness.js runs the real .gs in a vm context
  with a fake SpreadsheetApp (fresh context per call = fresh execution), counting sheet ops.

## Leave prompt: only the person's unsent work (2026-12-01)
- `UI.dirty` arms the browser's `beforeunload` prompt. `Cloud` marks `cloud` while a push is in the
  queue; a page that boots writes its own defaults (first plan, blank calendar, sample pruning) and
  those pushes used to arm it, so changing pages mid-load asked "leave?".
- Rule now: `VFS.write/remove/rename/writeJSON(path, value, { quiet: true })` marks the page's own
  writes. The adapter keeps a `quiet` Set of paths; `flush()` arms the prompt only when a pending
  path is not quiet. A person's write on the same path clears its mark.
- Folders alone never arm the prompt (an unsent empty folder loses nothing); quiet pushes that fail
  retry without a toast. Held-back writes (account not answered yet) still arm it — they are the user's.
- Verify guard behaviour in a real browser without JS eval: append a `setInterval` to a copy of
  `assets/ui.js` that records `UI.dirty.reasons()` + `Cloud.busy` + `Cloud.synced` into
  `sessionStorage`, serve the copy with `python3 -m http.server`, and read it with the browser tool.

## Current build notes (2026-12-04)
- Help is 22 articles in `assets/help-data.js`; `help.html` renders the hub and `#/<slug>`, and
  `tools/build_help.py` regenerates the `help-*.html` redirects. Cache-bust `help-data.js` on
  `help.html`, `ai.html` and `chats.html` after edits (currently `?v=121`).
- Supabase is the live backend: `supabase/functions/api` with migrations through `form_links`.
  Limits are 15 MB per file, 400 MB per account, 16 MB per request body.
- Forms have a public fill link (`forms.public` / `forms.submit`) separate from a file share.
- Chat notifications use `notify-sw.js` with a page fallback; poll is 10 s and only notifies while
  the page is hidden or unfocused. Tests used the group at `/data/chats/g_mxecukovkdw0.json`.
- Verify help with: serve the repo, open `help.html`, iterate every `HELP` slug, and check
  `help-*.html` exists and points at the right hash.

## Egress and outage (2026-12-10)
- A poll is metadata only (`files.list {content:false, stamp}`), then `files.get` for changed `rev`s;
  never reintroduce `content:true` on the poll path. Replies over 1 KB are gzipped.
- `health` must not await `sweep()`: it starts it and answers, and its reply carries
  `offline`/`message`/`until` so pages need no separate `status.get`.
- Outage mode redirects every page to `offline.html` except `signin`/`signup`/`admin`/`offline`;
  never a banner over a working tool (owner rejected that once).
  `Cloud.checkStatus()` must keep returning false or `UI.boot` stops booting the tool.
- `settings` rows can be double-encoded by older builds; `normaliseSettings()` peels them on read.
- Deploy: `GH_PAT` (git + API) and `SUPA_PAT` (`SUPABASE_ACCESS_TOKEN`) are in the sandbox env;
  `GITHUB_TOKEN` and `OH_GIT_CREDENTIAL_ACCESS_TOKEN_GITHUB` are 401.

## Desktop app (2026-12-10)
- Source: private repo `Yoph-Kill/yoph-desktop` (Electron). Sync lives in `sync.js`; it must ask
  `files.list {content:false}` and let `contentFor()` fetch changed bodies by `id:rev`.
- Installers build from `.github/workflows/build.yml` (dispatch or `v*` tag), but **releases are
  published in `yoph-tools`** as `desktop-vX.Y.Z` with `Yoph-Setup-X.Y.Z.exe` / `Yoph-X.Y.Z.dmg` /
  `Yoph-X.Y.Z-arm64.dmg`; then bump `desktop/latest.json` and `downloads.html`.
- The app's update check reads `https://yoph-kill.github.io/yoph-tools/desktop/latest.json`.
- **A tool error the model reports may be invented.** "Unknown action: list" from Yoph AI was
  not real: the only producer of that text is `api.ts`'s dispatcher 404, and `desktop_commands`
  had zero rows, so `desktop.request` never ran. The real fault was the system prompt in
  `assets/ai.js`: "Your tools are named exactly: …" listed only the file/planner/calendar/form
  tools, omitting every `desktop_*` and `list_chats`, while telling the model to use those names
  verbatim. It invented `list`, the page answered `Unknown tool: list`, and the reply restated it
  as an unknown *action*. Fixed: desktop+chat names in the prompt, unknown names now answer with
  the valid list, `findDesktop` prefers an online match, `store.desktopDevices` uses
  `distinct on (lower(name), platform) … last_seen desc` so a re-install is listed once.
  **Debug rule:** when a reported error string exists in only one place, check the DB for the
  side effect (here: no command row) before believing the model.

## Cloudflare migration (branch `cloudflare-worker`, PR #29)
- Backend contract is one JSON action per POST with a bearer session token; the Worker
  (`worker/src/`) is a port of `supabase/functions/api/api.ts`, not a rewrite. Route table,
  error wording and `Unknown action: <name>` are unchanged so `assets/cloud.js` needs no edit.
- D1 database `yoph` = `6ab3f3a6-8829-40fb-ba9f-e6579bbc5014`; schema `worker/schema.sql`;
  test `node worker/check-schema.mjs` (12 checks, includes a Postgres-column diff against
  `worker/pg-columns.json`). Recreate the DB rather than `ALTER TABLE` it: patched tables
  differ in column order from a fresh apply, which makes `sqlite_master` diffs noisy.
- **R2 cannot be created from here.** `wrangler r2 bucket create` → `10042 Please enable R2
  through the Cloudflare Dashboard`; enabling by API → `10015 No route matches this url`.
  It is a dashboard switch on the account. File bodies therefore still sit in `files.content`.
- `files.storage` in D1 is `r2`/`supabase`; the wire still says `drive` for "body is not in
  this reply" (`wireStorage` in `worker/src/blobs.ts`) because `cloud.js` tests
  `file.storage === 'drive'`. Folders stay `supabase` with `remote_id = null` — the loader
  always did that, but `store.insertFile` fell back to the column default `'r2'` until PR #56,
  so every folder created after the cutover (3 live rows: `/Images`, `/Test Folder`,
  `/data/yophuim`) claimed a body it does not have and `files.get` answered 404. Now a folder
  is forced to `supabase` in code and the schema default is `supabase`; the live table keeps
  the old default because changing one needs a table rebuild the code no longer needs.
- Data move: `scripts/pull-supabase.mjs` (Management API, no psql) → `to-d1.mjs` →
  `load-d1.mjs` → `verify-d1.mjs` → `shadow-read.mjs`. `migration/` holds real accounts and
  is gitignored.
- D1 refuses a statement over 100 KB (`SQLITE_TOOBIG`); bodies go in as bound parameters
  afterwards (`update files set content = ? where id = ? and content <> ?`, which is also
  what makes the second pass write zero rows). A 7.4 MB bound parameter was accepted, so the
  documented 1 MB row cap did not bite.
- Supabase's JSON stringifies Postgres `Date` objects, so timestamps lose milliseconds and
  arrive as "Thu Dec 10 2026 14:54:57 GMT+0000 (…)". D1 returns ISO with ms. Compare to the
  second when diffing the two backends.
- `$GITHUB_TOKEN` is read-only here, but `$Github_Access_Token` has contents:write — push with
  it inline (`git push https://x-access-token:$Github_Access_Token@github.com/... <branch>`)
  and open PRs with the REST API. Never echo either.
- **The Worker is deployed** at `https://yoph.yoph-tools.workers.dev/` (script name `yoph`,
  workers.dev subdomain `yoph-tools`, registered via `PUT /accounts/{id}/workers/subdomain`
  because the account had none; the API answers `10007` until it propagates, ~20 s).
  **Deploy is one command now:** `./node_modules/.bin/wrangler deploy -c worker/wrangler.toml`
  (the `-c` is required — from the repo root wrangler finds no config and answers "Missing
  entry-point"). It uploads the script, keeps the D1 binding and the cron, and prints a
  Version ID; it does **not** wipe secrets (verified 2026-12-12 with GEMINI_API_KEY still bound).
  The old hand-rolled multipart upload (`PUT /accounts/{id}/workers/scripts/yoph`) is no longer
  needed; it was only ever a workaround for the missing-subdomain refusal.
- **Never hand-compress a Worker reply.** `CompressionStream('gzip')` + `Content-Encoding: gzip`
  produced a gzipped body whose header did not survive the hop, so `files.list` came back as
  839 bytes of binary. The edge compresses JSON itself. Only an HTTP test sees this; in-process
  tests never serialise the Response.
- Free tiers carry the whole thing: D1 (5 GB, 5M rows read/day, 100k written/day) and Workers
  (100k requests/day). R2 is the only piece that wants a payment method, so `blobMode()` keeps
  bodies in `files.content` and the cold archive in a `meta` row when the binding is absent.
- `scripts/soak.mjs` drives two accounts through 11 calls per cycle and checks every reply;
  `scripts/shadow-read.mjs --http` diffs against Supabase through the deployed Worker.

## Where the migration stands (2026-12-10, end of day)
- Merged on `main`: #29 Worker+D1, #30 the "body lives elsewhere" 404, #31 Desktop 1.4.2,
  #32 `scripts/google-rescue.mjs`. Deployed Worker = the code of #30 + #29 (redeploy after
  any further change; a script upload replaces the binding list, so re-put secrets after it).
- **Desktop 1.4.2 is live and is the cutover lever.** It reads `api` from `desktop/latest.json`
  and falls back to the address baked into the build, so it behaves exactly like 1.4.1 until
  the manifest gains `"api": "https://yoph.yoph-tools.workers.dev/"`. Moving the app therefore
  needs no new release — only that line. Users still on 1.4.1 keep working against Supabase.
- **Secrets are fixed at session start.** A key registered mid-session is absent from `env`
  entirely (not even an empty name). Three session-start secrets are 44/53/40 chars. Check
  `${#NAME}` first; if a newly added key is missing, the answer is a new session, not a retry.
- `create_pr` uses the read-only `$GITHUB_TOKEN` → 403. Use `POST /repos/{o}/{r}/pulls` with
  `$Github_Access_Token`. That token also has admin on the private `yoph-desktop` repo, which
  `$GITHUB_TOKEN` cannot even see (404).
- **Yoph AI runs on the Worker**: `GEMINI_API_KEY` is bound as a Worker secret and
  `ai.generate` answers live (`scripts/smoke-actions.mjs` prints "ai.generate answered").
  Without the binding the action degrades to `501 The server has no AI key. Pick a provider
  in Settings.` — the same wording as the edge function.
- One row still says `storage='drive'`: `f_49b2c6107e6d`, 4.5 MB webp, owner `yoph2`. `node
  scripts/google-rescue.mjs --dry-run` then without the flag fixes it once `DRIVE_URL`/
  `DRIVE_KEY` reach the shell; the archive half (`ARCHIVE_URL`/`ARCHIVE_KEY`) is optional and
  only covers accounts already deleted.
- Cutover, when the soak is green: add `api` to `desktop/latest.json`, move `ENDPOINT` in
  `assets/cloud.js`, bump `?v=` on the pages that load it, deploy. Supabase stays paid 30 days.

## Pushing and PRs (yoph-tools)
- `$GITHUB_TOKEN` is read-only for git: `git push` → 403 "denied to Yoph-Kill",
  and `create_pr` → 403. `$Github_Access_Token` works for both.
- Push with the admin token without putting it on the command line:
  `printf '#!/bin/sh\ncase "$1" in *sername*) echo x-access-token ;; *) echo "$Github_Access_Token" ;; esac\n' > /tmp/askpass2.sh`,
  then `GIT_ASKPASS=/tmp/askpass2.sh GIT_TERMINAL_PROMPT=0 git -c credential.helper= push …`.
- PRs are squash-merged, so a branch built on the pre-squash commits conflicts
  (`mergeable_state: dirty`). `git rebase --onto origin/main <old-tip> <branch>`,
  then `push --force` (not `--force-with-lease`: the local remote ref is stale).
- Merging: `PUT /pulls/{n}/merge-async` with `{merge_method:"squash", sha}`, then
  poll `GET /pulls/{n}/merge-async/{uuid}` until `status` is `merged`.

## Testing the live Worker
- `node scripts/smoke-actions.mjs` — 74 checks over two throwaway accounts, all
  deleted at the end. `node scripts/smoke-admin.mjs --username … --password …` —
  28 admin checks; promote first, because only `ADMIN_USER_ID` is an admin
  (`admin_users` is normally empty).
- `files.get` returns the whole body (a `file:` avatar's data URL round-trips),
  so a blank avatar is a client bug, not the API.
- To see a page against the live API with local code: `python3 -m http.server 12000`
  in the repo, then the `work-1-…` URL; the Worker sends `Access-Control-Allow-Origin: *`.

## Yoph AI on a computer (desktop bridge)
- Command arguments travel as JSON *text* in D1; every read must `maybeJson()`
  it. Forgetting that made every desktop call arrive as `{}` (the "can't find
  folders" bug).
- Approval is asked once per *reply* on the website (`askDesktopAccess` in
  assets/ai.js, one Map per `send`), then travels as `approved: true` on
  `desktop.request` and skips the native dialog in the app.
- Tool wording drives behaviour: say "on my computer" or the model uses the
  cloud file tools; refusal text must be scoped to the reply or the model
  refuses for the rest of the chat.
- Stand-in desktop for tests: `tools/standin-desktop.mjs` in yoph-desktop
  (kept out of `test/`, which `node --test` runs as tests).
- 1.4.2 apps ignore `approved`, double-prompt and answer `desktop_search` with
  "That desktop action is not available." Bump `desktop/latest.json` only after
  the 1.4.3 installers are published from the "Build installers" workflow.

## The assistant's web tools (merged as 955147e, PR #48)
- Four Worker actions, all free: `web.search`, `web.read`, `wiki.get`,
  `weather.get`. Code in `worker/src/web.ts`; routes and the daily allowance in
  `worker/src/api.ts` (`spendWeb`); answers cached in `web_cache` (15th table).
  Client tools `web_search`/`web_read`/`wiki`/`weather` in `assets/ai.js` (v88),
  words in `assets/app-ai.js` (v80).
- **Free search is mostly gone.** Google grounding is free only on 2.5 Flash and
  the project's key gets `404 "no longer available to new users"` for it; the
  3.x models the app uses have no free grounding. DuckDuckGo (anomaly page) and
  Mojeek (403) both refuse Cloudflare's egress. Jina Reader (`r.jina.ai`) is
  throttled from the same addresses, so `web.read` normally uses the direct
  reader. Wikipedia is the only reliable free source.
- A free Tavily key (`wrangler secret put TAVILY_API_KEY`, 1,000/month, no card)
  is tried first and needs no code change. Order: tavily → grounding → ddg →
  mojeek → wikipedia, each with a stand-down timestamp (403/404 = 1 h, blocked =
  15 min) held in the isolate; `resetProviders()` clears them between tests.
- Wikipedia articles must share a word with the question (`sharesWord`), or the
  search returns 404 — "london tube strike" once answered with wind turbines.
- Wikipedia links are read through `action=query&prop=extracts&explaintext`, not
  by stripping HTML: the menus outweigh the article.
- Injection fence: web results are wrapped in `<untrusted-web-content>`, and a
  write/delete/move/edit that follows a web read in the same turn goes through
  `UI.dialog` (`confirmAfterWeb`). Do not weaken this — the desktop tools can
  delete real files.
- Tests: 71 in `worker/test/api_test.ts` (stub `globalThis.fetch`, one helper
  `stubFetch`), plus `node scripts/smoke-web.mjs` live (13 checks, throwaway
  account). `web_cache` has two checks in `worker/check-schema.mjs`.

## Status page (merged as 606b729)
- `status.html` + `assets/app-status.js` (v1) is public: no `cloud.js`, no rail, own
  `<style>` like `offline.html`. It probes `?action=health` and `index.html` from the
  visitor's browser (on open, on tab focus, every 60 s) and reads `status.json`.
- `tools/status.mjs` builds `status.json`: releases tagged `desktop-v*` (area `app`)
  plus merged PRs in yoph-tools (area `site`), merged by id, newest first, cap 80,
  append-only. Notes are bullets from the release/PR body, with code fences, tables
  and JSON skipped. `--dry-run` prints, writes nothing.
- `.github/workflows/status.yml`: cron `*/30`, `workflow_dispatch`, push to main.
  It writes only when the history or the state moved, so a quiet day makes no
  commits. The default `GITHUB_TOKEN` is enough — the desktop releases are published
  in yoph-tools, so no PAT and no access to the private yoph-desktop repo is needed.
- Tests: `node --test tools/status.test.mjs` (9 cases). Runs in the workflow before
  the generator, so a broken merge rule fails the job, not the page.
- Gotchas that each cost a bug: `site.css` owns `.app { display: flex }` (so no
  bare `app` modifier) and `.dot { position: absolute; top: 50% }` (the timeline's
  dot). Any new dot-like element needs its own name — the badge uses `.status-dot`.
- `Status` is reachable from Settings → About (`app-settings.js`) and from a closed
  site. It is deliberately not in the rail, not on the sign-in page, not on the
  home page (`ui.js` now `v=91`).
- The page carries no lede and no timeline dots: the rows and the list say it.
- A banner carries trouble, first match wins: `health.offline` (message + `until`),
  the reason stashed by `cloud.js`, the live probe failing, or 2+ entries in
  `service.failures` within the hour. `tools/status.mjs` records failures (a week,
  cap 50) and still writes only when history, state or failures moved.
- `offline.html` is gone. `cloud.js` `goOffline()` sends a closed site to
  `status.html` (exempt in `exemptPage()`) and leaves `{message, until, at}` in
  `sessionStorage['yoph.outage']` so the reason paints before the first request.
- Style: the badge dot is neutral when up and takes the accent only when something
  is not — STYLE.md allows no success/danger hue.

## Downloads page (2026-12-11)
- `downloads.html` carries two products: Yoph (the desktop app, assets from `desktop-v*`
  releases in this repo) and Yophuim (the browser, `Yoph-Kill/yophuim`, tag `v0.1.0`:
  `Yophuim-Setup-0.1.0.exe` 161 MB, `Yophuim-0.1.0-arm64.dmg` 94 MB, `Yophuim-0.1.0-x64.dmg`
  98 MB). Both cards show sizes and install steps, because neither app is code-signed.
  The owner wants every download button in the accent colour — do not demote one to outline.
- `.download-meta` is card-footer styling (`margin-top: auto !important`); a links line
  outside a card needs its own `.downloads-links`, or it pins itself to the last bullet.
- One accent fill per group: Windows `primary`, macOS `outline`, Intel `ghost`. Platform
  names inside a section are `h3` under its `h2`.
