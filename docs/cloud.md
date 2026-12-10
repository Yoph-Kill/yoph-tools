# Yoph Cloud

`supabase/functions/api` is the backend: accounts, files, sharing, group chats, forms, settings, the assistant and an optional cold archive. The browser holds a session token and a local cache; every call is one JSON action over HTTPS.

The site is static. `assets/cloud.js` has the project URL and calls the function at `/functions/v1/api`. Nothing else on the page talks to the database.

## Deploying it

1. Link the project: `supabase link --project-ref <ref>`.
2. Apply the schema: `supabase db push`. The migrations create `users`, `sessions`, `files`, `shares`, `chat_messages`, `form_links`, `admin_users`, `popups`, `popup_dismissals` and `meta`, with RLS on and no policies for `anon` or `authenticated`.
3. Set the function's secrets:
   - `SUPABASE_DB_URL` — the Postgres connection string.
   - `GEMINI_API_KEY` — the built-in assistant. Without it, `ai.generate` returns 501.
   - Optional: `AI_DAILY_CALLS` (default 300), `DRIVE_URL` and `DRIVE_KEY` for Google Drive storage, and `ARCHIVE_URL`, `ARCHIVE_KEY`, `ARCHIVE_AFTER_DAYS` (default 30).
4. Deploy: `supabase functions deploy api --no-verify-jwt`. The function authenticates every call itself, so it does not need a Supabase JWT; `verify_jwt = false` is already in `supabase/config.toml`.
5. Check it: `POST /functions/v1/api` with `{"action":"health"}` should answer `{"ok":true,"backend":"supabase",...}`.

`assets/cloud.js` keeps the project URL in `SUPABASE_URL`. Changing that one constant points the site at another project.

## How the browser talks to it

The body is JSON and the session token travels in `Authorization: Bearer <token>` (the body field is still read for older clients). Failures look like `{"error":{"code":403,"message":"..."}}` and arrive with the matching HTTP status.

```js
const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8', Authorization: 'Bearer ' + token },
  body: JSON.stringify({ action: 'files.list', content: true }),
});
const data = await res.json();
```

`GET /functions/v1/api?action=health` and `?action=shares.peek&token=...` work without a body.

### Public actions

| action | body | returns |
| --- | --- | --- |
| `health` | – | `{ok, service, backend, time, offline, message, until, limits}` |
| `auth.register` | `username, password, displayName?, device?` | `{token, user, admin}` |
| `auth.login` | `username, password, device?` | `{token, user, admin}` |
| `shares.peek` | `token` (share token) | `{file, mode, owner}` |
| `forms.public` | `token` (fill link) | `{form, owner}` without responses |
| `forms.submit` | `token, answers[]` and optional bearer | `{ok, at}` |

### Signed-in actions

| action | body | returns |
| --- | --- | --- |
| `auth.session` | – | `{user, admin, serverTime}` |
| `auth.logout` | – | `{ok}` |
| `account.update` | `displayName?, avatarColor?, avatarEmoji?, avatarImage?` | `{user}` |
| `account.credentials` | `currentPassword, username?, password?` | `{user}` |
| `account.delete` | `password` | `{ok}` |
| `settings.get` / `settings.set` | `settings?` | `{settings}` / `{settings}` |
| `files.list` | `content?` | `{files[], serverTime}` — `content: true` carries small files inline |
| `files.get` | `ids[]` | `{files[{id, content}]}` |
| `files.put` | `files[{id?, baseRev?, parentId?, name?, app?, content}]` | `{files[{id, rev, path}]}` or per-item `{conflict: {rev}}` / `{error}` |
| `files.mkdir` | `parentId?, name` | `{file}` |
| `files.rename` | `id, name` | `{file}` |
| `files.move` | `id, parentId?` | `{file}` |
| `files.delete` | `ids[]` | `{deleted, kept}` |
| `users.find` | `username` | `{user}` |
| `shares.create` | `fileId, mode ('view'\|'edit'), targetUserId?` | `{share}` for a person, `{link}` for a link |
| `shares.list` | `fileId` | `{canManage, link, people[]}` |
| `shares.revoke` | `shareId` | `{ok}` |
| `shares.accept` | `token` | `{fileId, mode}` |
| `shares.leave` | `fileId` | `{ok}` |
| `forms.get` | `fileId` or `path` | `{form, access, file}` |
| `forms.link` | `fileId` or `path` | `{token}`; owner only |
| `forms.unlink` | `fileId` or `path` | `{ok}`; owner only |
| `chats.list` | – | `{chats[]}` with metadata and `lastMessage` |
| `chats.update` | `fileId, name?, icon?, background?` | `{chat}`; admin only |
| `chats.messages` | `fileId, after?, limit?` | `{chat, messages[], seq, hasMore}` |
| `chats.send` | `fileId, clientId?, text?, file?, replyTo?` | `{message}` |
| `chats.system` | `fileId, text` | `{message}` signed by System |
| `chats.ai` | `fileId, text` | `{message}` signed by Yoph AI |
| `ai.generate` | `model, body` | Gemini's reply body |
| `popup.current` | – | `{popup}` or `{popup: null}` for this account |
| `popup.dismiss` | `id` | `{ok}`; records this account for the live popup |
| `admin.users` | – | `{users[]}` with file, chat and last-seen counts |
| `admin.files` | `userId` | `{user, files[]}`; any account |
| `admin.file` | `fileId` | `{file, content}` |
| `admin.chats` | `userId` | `{user, chats[]}`; group and assistant chats |
| `admin.chat` | `fileId` | `{file, format, messages[]}` |
| `admin.admins` | – | `{admins[]}`; includes the permanent owner |
| `admin.admins.add` | `userId` or `username` | `{ok, user}` |
| `admin.admins.remove` | `userId` | `{ok}`; the permanent owner cannot be removed |
| `admin.popup.get` | – | `{popup, dismissed}` |
| `admin.popup.save` | `title, body, newPopup?` | `{popup}`; edits the live one unless `newPopup` |
| `admin.popup.delete` | – | `{ok}` |

Every `admin.*` action requires an admin and is read only for other accounts. `admin.admins.*` and `admin.popup.*` change only the admin list and the popup.

A `file` object is `{id, name, path, parentId, type, app, rev, size, updatedAt, createdAt, access, owner}`. `size` is the decoded file size, not the length of its data URL. `access` is `owner`, `edit` or `view`. `owner` is `{id, username, displayName, avatar:{color, emoji, image}}`.

## Data model

| Table | One row per | Notes |
| --- | --- | --- |
| `users` | account | `salt` + PBKDF2-SHA256 hash; display name, avatar colour, emoji and image, settings JSON |
| `sessions` | device | `id` is `SHA-256(token)`, so a leaked row cannot be replayed |
| `files` | file or folder | `parent_id` builds the tree, `path` is cached, `rev` counts writes, `owner_id` owns it |
| `shares` | grant | `target_user_id` for a person, `token` for a link, never both |
| `chat_messages` | group-chat message | one row per message, `seq` orders it, `file_id` points at the hidden chat file, `avatar_image` keeps the author photo snapshot |
| `form_links` | form fill link | `file_id` and `owner_id`, with one `token` per form |
| `admin_users` | extra admin | the permanent owner comes from `ADMIN_USER_ID`, not this table |
| `popups` | popup | latest row is the live message; editing keeps its id |
| `popup_dismissals` | dismissal | one row per account and popup |
| `meta` | function note | daily assistant counts, last archive sweep |

Files are stored as text in `content`. The browser asks for `content: true` on `files.list`; a file above 200 KB, or a reply above 600 KB, is fetched later with `files.get`.

## Sharing

- A link share has one `token` per file. `shares.create` reuses it and changes the mode, so a link can move between view and edit.
- `shares.accept` adds a personal grant, so the file appears in the recipient's tree without them owning it.
- Recipients can edit, rename and move with an `edit` grant; those calls require write access. Removing a shared item from their list calls `shares.leave` and leaves the owner's copy.
- A grant on a folder applies to everything below it, because `accessFor()` walks the parent chain. New files inherit access.
- What you create inside someone else's shared folder is still yours. Deleting the folder, leaving a share or revoking one calls `rehome()` first, so other people's files move to their own tree instead of vanishing.
- `shares.list` is the owner's panel: the link and every person with a mode. `shares.revoke` removes either.
- Renaming never changes `fileId`, so links and grants survive a rename.
- On the client, a shared row keeps its owner's path. If it collides with one of your own, yours keeps the plain path and the share is shown beside it as `name (Owner)`.

## Group chats

- A chat's JSON file in `/data/chats` is its identity and share target. It holds the name, icon, admin and no messages. Membership still uses `shares`, so the admin adds people and makes the join link with the normal share calls.
- Messages are rows in `chat_messages`, ordered by `seq`. Sending writes one row and touches the chat file's `updated_at`; it does not rewrite the conversation. Two people can send at the same time without losing either message.
- `chats.messages` with `after` returns only what is newer than the last `seq` the page has. With `after: 0` it returns the latest 100. `limit` is capped at 200.
- `clientId` makes a send idempotent. If the reply is lost and the page retries, the server returns the first row instead of adding a duplicate.
- `replyTo` stores the quoted message's id. `chats.system` and `chats.ai` set the author on the server, so a page cannot pretend an ordinary message came from the assistant.
- An older chat file with a `messages` array is moved into the table the first time it is read, then the file is left with `messages: []`. The migration also does this once for every existing chat.
- Deleting the chat file cascades to its messages. Account archive copies the messages for files the account owns and restores them with the files.

## Admin and popups

- `ADMIN_USER_ID` in `lib.ts` is the permanent admin. `admin_users` adds others; `admin.admins.add` accepts an id or a username, and `admin.admins.remove` cannot remove the permanent owner.
- Admin reads are deliberately separate from sharing: `admin.files`, `admin.file`, `admin.chats` and `admin.chat` check `isAdmin` and never create a grant or a share. No admin route writes another account's files, settings or chats.
- `admin.chats` includes group chats (`yoph-chats`, `/data/chats`) and assistant chats (`yoph-ai`, `/chats`). Group messages come from `chat_messages`; assistant messages are read from the chat file's JSON.
- Only the latest popup is live. `admin.popup.save` edits it in place, so its id stays and existing dismissals still apply; `newPopup: true` deletes the old rows and creates a fresh id. `popup.current` returns the latest popup only if this account has not dismissed it.
- The browser shows the popup once per browser session after sign-in, and only on signed-in app pages. Closing it records a dismissal with `popup.dismiss`.

## Forms

- A form is a `.yophform` file with `app: 'yoph-form'`. Its JSON body holds questions, responses and the `accepting` flag. `forms.get` returns it to the owner or a file share; `forms.public` returns a copy without responses to a fill link.
- `forms.link` upserts one token per form and `forms.unlink` removes it. A fill link is not a share, so it cannot read responses.
- `forms.submit` appends one response and records the signed-in user when a bearer token is present. It refuses a closed form or one that would exceed the 15 MB file or 400 MB account limit.

## Co-editing

- Writes carry `baseRev`. If the server has moved on, the reply is `{conflict: {rev}}`. The client keeps the server's text at the original path and saves its own text beside it as `name (conflict).ext`; an open Word or Text editor switches to that copy. Neither side is overwritten.
- A save replaces the whole file, so a write is atomic per file.
- The browser pulls the tree on a timer (30 s) and after a write; `Cloud.whenSynced()` is how a page waits for the first answer before deciding a shared file is read only.
- A poll asks for the tree only (`files.list` without `content`). The text of a file comes down with `files.get` when its `rev` moved, so a quiet poll costs a few kilobytes instead of the whole account. A first load, or a page with no local copy, still asks for `content: true` in one call.
- A pull that overlaps a write is discarded and retried. Local renames and deletes are carried across a pull, so the old path is not resurrected as a duplicate.

## The assistant, server side

- `ai.generate` forwards `{model, body}` to Gemini with `GEMINI_API_KEY`. Only the models in `AI_MODELS` are accepted, so a signed-in visitor cannot spend the key on something expensive.
- The request body is capped at 200,000 characters. A per-account daily counter lives in `meta` and returns 429 when `AI_DAILY_CALLS` is reached.
- The browser does the tool loop. The server never sees the account's files, and every tool call acts as the signed-in account through the client's VFS and share access.
- The built-in assistant is fixed to a small model chain; a visitor can choose another provider in Settings and use their own key, which stays in the browser.

## Limits worth knowing

- 15 MB per file, 400 MB per account, 24 MB per request body.
- 15 MB per file in the Files uploader (client side). A chat message is capped at 4,000 characters. Images are converted to WebP by default and stored as data URLs. When `DRIVE_URL` and `DRIVE_KEY` are set, a file over 3 MB, or one that would fill the local tier, is stored in Google Drive and indexed in Supabase.
- With Drive configured, Supabase keeps about 10 MB of resident files per account before new files prefer Drive. Without Drive, resident files count toward the same 400 MB total.
- Usernames: 3–24 characters, lowercase letters, numbers, dots, dashes or underscores. Passwords: at least 8 characters.
- Login is limited to 10 tries per username per minute; registration to 8.
- Sessions stay until sign out. Changing the password deletes the account's other sessions.
- Accounts idle longer than `ARCHIVE_AFTER_DAYS` may be moved to the archive when it is configured. Signing in restores one from the archive.
- Google Apps Script runs for at most 6 minutes; the edge function does not have that limit, but the assistant still caps one turn.

## Egress

Every byte that leaves the database costs money and time, so the client is built to ask for as little as it can.

- Replies over 1 KB are gzipped when the client sends `Accept-Encoding: gzip`; JSON of this shape compresses about ten to one.
- A poll sends `files.list` with `stamp` and without `content`. An unchanged account answers `{noChanges: true}` with no rows at all; a changed one answers with metadata, and only files whose `rev` moved are fetched.
- A page paints the tree from `localStorage` first and catches up in the background, so opening a page is one small request rather than the whole account.
- The text carried by `files.list` is chosen in SQL: only files under 200 KB, newest first, and only while the running total is inside the 600 KB budget. A full account used to be read out of Postgres in full and thrown away in the reply. A file the query left out is absent from the reply, never an empty string - the page would save that emptiness over its own copy.
- Opening a page is three calls: `health` (which carries the outage flag and feeds the pre-boot gate), `auth.session`, and one `files.list`. The gate and boot share one `health` answer; `status.get` is only used by `offline.html`.
- `health` starts the archive sweep and answers at once. The sweep is the only call that moves account blobs, and it is throttled to one look an hour and two accounts per look.
- Pictures, PDFs and audio on Drive stay lazy: they are fetched when shown, never with the tree.
- `settings` is stored as one small JSON object. Older builds could leave it double-encoded and very large; `settings.get` and every read path now peel that back and rewrite the row (`normaliseSettings` in `lib.ts`).
- Pictures and sounds are fetched as bytes through a signed link (`files.links` → `files.raw`), not as base64 inside a JSON reply. The link is good for seven days, the browser keeps the bytes for a year (`Cache-Control: private, immutable`), and the tree reply carries only text, so a photo costs one download per change instead of one per page load plus a third for the envelope. A client that gets no link falls back to `files.get`.
- Chat messages poll every 1.5 s while a chat is open, but only while the page is in use: half a minute after the last tap or key the wait grows to 12 s, and it drops back the moment a message arrives, the tab is looked at again, or this person sends one. An idle open chat costs about 110 KB an hour instead of 870 KB. Notification polling is every 10 s, and both stop while the tab is hidden.
- `chats.messages` checks for deleted messages by asking Postgres only about the ids the page holds (`chat_messages_present`), not every id in the chat: a long chat used to have its whole id list read on every poll.
- No reply repeats an image. A profile photo is stored as a file and named by `file:<id>`, so a tree of 120 files carries the reference 120 times and the bytes once - before that rule a 30 KB photo made one tree reply 5 MB. A photo saved the old way as a data URL is moved to a file on its owner's next `auth.session`, and until then it is simply left out of replies rather than repeated. A chat icon becomes a file when it is set; an icon written by an older build may stay inline only while it is under 4 KB.
- The notification worker asks `chats.watch` every 10 s. It answers with the last message of each chat and nothing else - no names, icons or owners - because that worker reads none of them. A backend without that action is detected once and `chats.list` is used instead.
- A failed pull backs off (30 s, 60 s, 2 m, 4 m, 5 m) instead of retrying on the same beat, and a failed push backs off the same way. A device that reports itself offline stops polling until the browser says it is online again.

## Outage mode

An admin can close the site from `admin.html` (`admin.status.save`). `status.get` then answers `{offline: true, message, until}`.

- A closed site shows the notice page and nothing else. `Cloud.checkStatus()` runs before a tool boots, and `offline.html` replaces the page when `status.get` says `offline: true`. The answer is cached in `sessionStorage` for a minute, so moving between pages costs no extra call.
- Sign-in, sign-up, the admin page and the notice itself are exempt, so the person who closed the doors can still open them. Everything else - tools, help pages, share links - shows the notice.
- Nothing is polled or written on a page that is on its way out, and unsent work stays in the page and the local cache. The notice asks `status.get` on load and on "Try again", and returns to `index.html` when the doors open.
- The session check (`auth.session`) trusts the profile on the device when the network fails, so a flaky connection does not bounce a page to sign-in.

## Cold archive

`server/yoph-cloud.gs` is an optional Apps Script web app that stores an account blob in a Google Sheet and large files in Google Drive. The edge function calls it with `ARCHIVE_URL`/`ARCHIVE_KEY` for the cold archive and `DRIVE_URL`/`DRIVE_KEY` for file storage; without them, the archive sweep does nothing and files stay in Supabase. `account.delete` removes the archived copy too.

## Google Drive tier

1. Open `server/yoph-cloud.gs` in a new Apps Script project and run `setup()`. It creates the Archive sheet, a `Yoph Suite Files` Drive folder, and the two keys, then prints them.
2. Deploy → New deployment → Web app. Execute as yourself; access can be anyone with the link, because the shared key is checked in the script.
3. Put the `/exec` URL in Supabase secrets as `DRIVE_URL`, and the printed `driveKey` as `DRIVE_KEY`. The same URL can be `ARCHIVE_URL`, with `ARCHIVE_KEY` as its key.
4. Deploy the function. A file over 3 MB, or a smaller file once the local tier is full, is sent to Apps Script, stored in Drive, and indexed in `files` with `storage = 'drive'` and `remote_id`. `files.get` fetches the bytes back through Apps Script. Deleting the index also trashes the Drive file.

Google Drive gives the account its own storage quota (15 GB on a free Google account). Keep the Apps Script deployment and Supabase secrets private; the browser never sees either key.

## The browser half

| file | what it does |
| --- | --- |
| `assets/cloud.js` | session, transport, account and share calls, VFS adapter, local cache |
| `assets/app-auth.js` | sign-in and create-account forms |
| `assets/share.js` | share sheet for Files, Calendar and Timeline |
| `assets/form-store.js`, `assets/form-share.js` | form model, CSV, fill links and public answers |
| `assets/chat-store.js`, `assets/chat-notify.js`, `notify-sw.js` | group chats and background notifications |
| `assets/app-share-page.js` | landing page for `share.html?t=…` |
| `assets/app-account.js` | Account section of Settings |
| `signin.html`, `signup.html`, `share.html`, `form.html` | public pages outside the signed-in shell |
