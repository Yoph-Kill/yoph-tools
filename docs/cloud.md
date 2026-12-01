# Yoph Cloud

`server/yoph-cloud.gs` is the whole backend: accounts, storage, sharing and the
assistant, in one Apps Script file backed by one spreadsheet. The browser talks
to it over HTTPS and holds nothing but a session token.

## Deploying it

1. Open the sheet `1e-UFVRygDlybwFyKTpi3SWTqjpoz4gT1-G1zTYLPIAE` → **Extensions →
   Apps Script**.
2. Delete the placeholder `Code.gs` content and paste all of `server/yoph-cloud.gs`.
3. Put your Generative Language key in `GEMINI_KEY` at the top (leave it empty to
   disable the assistant; every other endpoint still works).
4. Run `setup()` once from the editor and accept the permission prompt. It renames
   the three blank starter sheets to `Users`, `Sessions` and `Files`, and creates
   `Chunks`, `Shares`, `Settings`, `Runs` and `Events` with their headers.
5. **Deploy → New deployment → Web app**. Execute as **me**, who has access
   **anyone**. Copy the `/exec` URL.
6. Check it: open the `/exec` URL in a browser. You should get
   `{"ok":true,"service":"yoph-cloud",...}`.

The `/exec` URL goes into `assets/cloud.js` as `ENDPOINT`. Editing that one
constant is the whole wiring: every page loads it before anything else.

Updating the backend later means **Manage deployments → edit the existing
deployment → New version**. `Deploy → New deployment` mints a different `/exec`
URL and leaves the old one serving the old code, so the site keeps talking to
whatever build it already had.

## How the browser talks to it

Every call is a `POST` of one JSON object with an `action` and, for anything
after sign-in, a `token`. The body is sent as `text/plain` so the browser does
not need a CORS preflight. The reply is always JSON; failures look like
`{"error":{"code":403,"message":"..."}}`.

```js
const res = await fetch(CLOUD_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  body: JSON.stringify({ action: 'files.list', token }),
  redirect: 'follow',
});
const data = await res.json();
```

### Public actions

| action | body | returns |
| --- | --- | --- |
| `health` | – | `{ok, service, time}` |
| `auth.register` | `username, password, displayName?, avatarColor?, avatarEmoji?, device?` | `{token, user}` |
| `auth.login` | `username, password, device?` | `{token, user}` |
| `shares.peek` | `token` (the share token) | `{file, mode, owner}` |

### Signed-in actions

| action | body | returns |
| --- | --- | --- |
| `auth.session` | – | `{user, serverTime}` |
| `auth.logout` | – | `{ok}` |
| `account.update` | `displayName?, avatarColor?, avatarEmoji?` | `{user}` |
| `account.credentials` | `currentPassword, username?, password?` | `{user}` |
| `account.delete` | `password` | `{ok}` |
| `settings.get` / `settings.set` | `settings?` | `{settings}` / `{ok}` |
| `files.list` | `since?, content?` | `{files[], serverTime}` — with `content: true` each small file arrives with its text |
| `files.get` | `ids[]` | `{files[{id, rev, content}], denied[]}` |
| `files.put` | `files[{id?, parentId?, name?, app?, baseRev?, content}]` | `{files[{id, rev}` \| `{conflict{rev, content}}` \| `{error}]}` |
| `files.mkdir` | `parentId?, name` | `{file}` |
| `files.rename` | `id, name` | `{file}` |
| `files.move` | `id, parentId?` | `{file}` |
| `files.delete` | `ids[]` | `{removed[]}` |
| `users.find` | `username` | `{user}` |
| `shares.create` | `fileId, mode ('view'\|'edit'), targetUserId?` | `{share}` |
| `shares.list` | `fileId` | `{canManage, link, people[]}` |
| `shares.revoke` | `shareId` | `{ok}` |
| `shares.accept` | `token` | `{fileId, mode}` |
| `shares.leave` | `fileId` | `{ok}` |
| `ai.start` | `chatId, prompt, model?` | `{runId, status, cursor, events[]}` or `{busy: true}` |
| `ai.poll` | `runId, cursor` | `{status, cursor, events[], error}` |

`file` objects are `{id, name, path, parentId, type, app, rev, size, updatedAt,
createdAt, access, owner}`. `access` is `owner`, `edit`, `view` or absent.
`owner` is `{id, username, displayName, avatar:{color, emoji}}` — the avatar is a
circle in `color` with `emoji` in the middle, and every place the UI prints a
username it prints that circle too.

## Data model

| Sheet | One row per | Notes |
| --- | --- | --- |
| `Users` | account | `passHash` is 15,000 SHA-256 rounds over `salt + password`; the salt is 32 random hex characters |
| `Sessions` | device | stores only `SHA-256('session:' + token)`, so a leaked sheet cannot be replayed |
| `Files` | file or folder | `parentId` makes the tree, `path` is a cached display path, `rev` counts writes |
| `Chunks` | 45,000 characters | a file is its chunks joined in `idx` order |
| `Shares` | grant | `targetUserId` for a person, `token` for a link, never both |
| `Settings` | account | one JSON blob per user, mirrored to the client on sign-in |
| `Runs` / `Events` | assistant run / event | lets a run survive a closed tab |

## Sharing

- A link share has one `token` per file; `shares.create` reuses it and just
  changes the mode, so a link can be upgraded from view to edit and back.
- `shares.accept` (what the share page calls after sign-in) adds a personal grant,
  so the file appears in the recipient's Files list without them owning it.
- Recipients cannot rename, move or delete: `files.rename`, `files.move` and
  `files.delete` all check `access === 'owner'`. They can edit when the grant is
  `edit`, and they can drop the file with `shares.leave`.
- A grant on a folder applies to everything below it, because `accessFor()` walks
  the parent chain. Subfolders need no extra rows, and new files inherit access.
- `shares.list` is the owner's panel: the link (with its token) and every person
  with their mode and avatar. `shares.revoke` removes either.
- Renaming never touches `fileId`, so links and grants survive a rename.

## Co-editing

- Writes carry `baseRev`. If the server has moved on, the reply is
  `{conflict: {rev, content}}` and the client merges: for Word it re-applies the
  local text over the new revision, for calendar and timeline it merges by item
  id, and for paint the newer revision wins because drawings are not co-edited.
- All writes take a script lock, so two devices cannot interleave a chunk rewrite.
- Chats allow one answer at a time: `ai.start` returns `{busy: true}` while a run
  is open for that chat, and the second asker's message is queued in the UI rather
  than sent.

## The assistant, server side

- `ai.start` records the run, appends the question to the chat file and runs up to
  six tool rounds (or four minutes). If it runs out, the run stays `working`.
- `ai.poll` returns new events and, when the run has been idle for five seconds,
  pushes it forward. Any signed-in device polling that run keeps it alive, so
  closing the tab does not stop the work.
- Tools act as the account that asked, never as the chat owner: `runTool()` loads
  `run.userId` and every read and write goes through `accessFor()`. A chat shared
  with a collaborator therefore answers with the collaborator's own files.
- The system prompt carries the account's display name and username, the date and
  time, and the rule that `/documents`, `/drawings`, `/chats` and `/data` are off
  limits for deletes and renames.

## Limits worth knowing

- 45,000 characters per cell → files are chunked; `MAX_FILE` is 4 MB.
- Apps Script runs for at most 6 minutes; the assistant stops at 4 and resumes.
- Each request re-reads the sheets it needs. At a few thousand files this is fine;
  past that, add an index sheet mapping `fileId → row`.
- Login is limited to 10 attempts per username per 15 minutes, sign-up to 5 per
  username per hour.
- Google serves the web app over HTTPS only, so credentials never travel in clear
  text, and the sheet never holds a password or a usable session token.

## The browser half

| file | what it does |
| --- | --- |
| `assets/cloud.js` | session, transport, the share and account calls, and the VFS adapter |
| `assets/app-auth.js` | the sign-in and create-account forms |
| `assets/share.js` | the share sheet used by Files, Calendar and Timeline |
| `assets/app-share-page.js` | the landing page for a share link (`share.html?t=…`) |
| `assets/app-account.js` | the Account section of Settings |
| `signin.html`, `signup.html`, `share.html` | the three pages outside the signed-in shell |

`Cloud.boot()` runs inside `UI.boot()`: it restores the session, hands VFS a
cloud adapter and starts the 12-second poll for other people's changes. Without
a session, any page with a rail redirects to `signin.html?next=…`.

The adapter diffs the tree against what it last saw, so every app keeps calling
`VFS.write` / `rename` / `remove` exactly as before:

- new and changed files go up in one `files.put` batch;
- a path that vanishes while its content reappears elsewhere is sent as
  `files.rename` (and `files.move` when the folder changed), so links and grants
  survive;
- folders are made with `files.mkdir`, deletes go through `files.delete`;
- a `conflict` reply is retried on top of the new revision and announced with a
  toast, so a second writer cannot lose text.

Files kept in `/data` (settings, the calendar store) stay hidden in the Files app,
and the assistant's files never appear there either: only real documents,
drawings and chats are listed.

## What a request costs

Apps Script talks to Sheets over the network, so a request's time is the number
of times it touches a sheet, not the size of the tree. The backend keeps one
copy of the workbook, one handle per sheet and one read per table for the whole
execution, and builds id/name indexes from that copy instead of scanning the
sheets per file. Shares are looked up per file id, so a shared tree costs one
read of `Shares` whether it holds three files or three hundred. File text is
written in one range write per file, not one append per 45,000 characters.

The saving is large because the old code re-read the same sheets inside loops.
Listing a two-level tree that is shared with another account went from 52 sheet
reads to 5; a page boot went from two calls (list, then get for every file) to
one, because `files.list` with `content: true` carries the text of files up to
200 KB, within a 1.5 MB budget per reply. Anything over that is fetched with
`files.get` exactly as before, and a backend without the option simply answers
without content, so the browser still works against an older deployment.

## Responsiveness

- The tree is cached in `localStorage` (`yoph.cache`) after every load and every
  push, so a page paints from the last known state immediately and then catches
  up with the sheet in the background. Anything written while the refresh is in
  flight wins over the server copy, so a fast typist is never overwritten.
- `VFS.write` resolves as soon as the tree is updated in memory; the push happens
  behind a queue. While the sheet is being read or written the account icon in
  the rail (`Cloud.onBusy` → `.account-chip.is-syncing`) turns into a spinner;
  when the queue drains it shows a tick for a moment and fades back to the
  avatar. A failed push is retried every few seconds until it lands, so an edit
  is never left waiting for the next one.
- Settings are staged: controls show the change at once, but nothing is stored
  until the Save button at the bottom of Settings, which also writes the whole
  set to `settings.set` so it follows the account.

## Calendars

Each calendar is its own file, `/data/calendars/<id>.json`, holding
`{ id, name, color, events }`. Sharing a calendar shares that one file, and the
Share button on Calendar and Timeline asks which calendar first. The old single
`/data/calendars.json` is folded in on first load and then removed.

## Painting before the account answers

A page must not read the tree before the account has answered. The cached tree
comes back instantly and the real one lands a moment later; a calendar that
read the cached tree first would paint nothing and then save that emptiness
over the real file. So `VFS.init` waits for `Cloud.booted` while a session
token exists, `Cloud.ready` settles when the first pull lands, and the calendar
store waits for it before reading. When a pull does bring new calendar files,
the store reloads and says so on `calendars-changed`.

## One row per path

The sheet can hold two rows for the same path, for example when a browser
without its id map inserted instead of updating. Three rules keep the tree
honest:

- `files.put` without an `id` matches on owner and path, so it updates the
  existing row instead of adding a second one.
- `files.mkdir` holds the script lock across the twin check and the insert, so
  two devices asking for the same folder get one folder.
- `files.list` returns only the newest row per path, so a reader never paints
  stale content next to the content it just saved. The match is on the path,
  not the folder id, because a folder that was created twice gives one path
  two parent ids.
- The browser collapses duplicates the same way when it reads, so an older
  deployment that still returns both rows cannot paint the stale one.

## Nothing is written over a silent account

`Cloud.synced` turns true the first time a page reads the account. Until then
the tree may be a placeholder, so:

- a store does not save a blank state on load, and the calendar does not prune
  calendars it did not see;
- a push sends only paths the page already knows by id, and holds new ones back
  until the account has answered. A slow cold start would otherwise create a
  file that already exists and replace it with nothing.

Held-back writes go out on the next successful poll.

## Unsaved work

`UI.dirty` holds a set of reasons. `Cloud` marks `cloud` while a push is in the
queue and clears it when the queue drains, so the browser asks before a tab
closes with a write still on its way. A failed push leaves `failed` marked until
a later push succeeds. Dialogs mark `dialog` once something is typed into them,
and the timeline's add field marks `form`.

Only work a person did counts. A page fills itself in on the way up — the first
plan, a calendar with no events yet, old sample content being pruned — and those
writes are marked quiet with `VFS.write(path, text, { quiet: true })` (also on
`remove`, `rename` and `writeJSON`). They still go to the sheet, but while the
page is only catching up with itself the browser is never asked whether you mean
to leave. A quiet write that fails retries without a toast. The mark is per path,
so the moment a person edits one of those files it becomes their work and the
prompt comes back. A write held back because the account has not answered yet is
still the person's, and does hold the page. A folder on its own never holds the
page: an empty folder that has not landed loses nothing.
