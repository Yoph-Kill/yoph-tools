# Moving Yoph Cloud to Cloudflare

The backend is one JSON action over HTTPS: `POST /functions/v1/api` with `{"action":"files.list", …}` and a bearer token. Every step below keeps that contract, so the page changes once — at the end, when the endpoint constant moves. Until then both stacks answer the same requests and you can fall back at any time.

Order matters: data first, then reads, then writes, then the switch.

## 0. What you need

- A Cloudflare account id and an API token with `Workers Scripts:Edit`, `D1:Edit`, `R2:Edit`, `DNS:Edit`, `Account Settings:Read`. No Global API Key.
- `wrangler` 3 (`npm i -g wrangler`), `psql` for the dump, Node 20 for the transform script.
- The Supabase database URL (`SUPABASE_DB_URL` secret in the current project) for the one-off dump.

```sh
export CLOUDFLARE_API_TOKEN=...   # never commit this
export CLOUDFLARE_ACCOUNT_ID=...
wrangler whoami                   # must print the account
```

## 1. Translate the schema (Postgres → D1/SQLite)

D1 is SQLite. The 14 tables port with these changes; nothing else in the schema depends on Postgres-only behaviour.

| Postgres | SQLite/D1 |
| --- | --- |
| `timestamptz` | `text` holding ISO-8601 UTC (`2026-12-10T14:17:00.000Z`) |
| `jsonb` | `text`, still written with `JSON.stringify` |
| `generated always as identity` | `integer primary key` + `autoincrement` |
| `now()` | `strftime('%Y-%m-%dT%H:%M:%fZ','now')` |
| `now() - interval '2 minutes'` | `strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 minutes')` |
| `~` / `!~` | `regexp` (register a JS `regexp()` function in the Worker) |
| `left join lateral` | correlated subquery per row |
| `on conflict … do update` | same syntax, works |
| window functions | same syntax, works |

Keep the same column names and the same "no policies for anon" stance: D1 is reached only from the Worker, which owns the SQL. There is no PostgREST in front of it, so RLS is replaced by never exposing the binding to a browser.

```sh
wrangler d1 create yoph
# put the printed database_id in wrangler.toml, then:
wrangler d1 execute yoph --file=schema.sql --remote
```

## 2. Files move to R2, not into the database

Today a picture is either base64 inside a row, or an Apps Script/Drive overflow. Both become R2 objects:

- Key: `u/<user_id>/<file_id>`. Metadata stays in D1 (`files` row keeps `storage = 'r2'`, size, mime).
- `files.put` streams the bytes to R2 and writes the row; `files.raw` reads the object and sets `Cache-Control: private, max-age=31536000, immutable` plus the ETag — the same contract the signed link already uses.
- Signed links keep working: the Worker signs `files.raw?id=…&exp=…&sig=…` with the same HMAC, so old links stay valid if the key is the same.

```sh
wrangler r2 bucket create yoph-files
```

## 3. The Worker

One Worker, one entry point, the same dispatcher shape as `api.ts` (a map of `action → handler`).

- `Authorization: Bearer <session token>` → look the session up in D1, attach `ctx.user`. Same 401 text, so the client's `forget()` still fires.
- Errors stay `{"error":{"code":404,"message":"…"}}` with the same wording; unknown actions still answer `Unknown action: <name>`, which the assistant now quotes verbatim.
- Secrets via `wrangler secret put`: `SESSION_PEPPER`, `RAW_LINK_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY` (if mail is used), `GOOGLE_*` only while something still calls Google.
- Cron triggers replace the maintenance work: `*/10 * * * *` for `pruneDesktopCommands`, expired sessions, and the cold archive sweep (`[triggers] crons = ["*/10 * * * *"]`).
- Free plan allows 100k requests/day and 10 ms CPU per request. Long jobs (archive, bulk export) belong in a Durable Object or a Queue consumer, not in a request.

## 4. Move the data once

```sh
# 1. dump, one file per table, JSON lines
psql "$SUPABASE_DB_URL" -At -F$'\t' -c "copy (select row_to_json(t) from users t) to stdout" > users.jsonl
# … repeat for the other 13 tables, parents before children

# 2. transform: ISO timestamps, JSON.stringify of jsonb, drop computed columns
node scripts/to-d1.mjs users.jsonl > users.sql

# 3. load
wrangler d1 execute yoph --file=users.sql --remote

# 4. files: walk the rows, fetch bytes, put to R2, mark storage='r2'
node scripts/files-to-r2.mjs
```

Run it twice. The second run must insert zero rows and report zero changed keys — that is the check that the transform is idempotent.

## 5. The Google pieces

Three separate things, and only one is still alive:

1. **`server/yoph-cloud.gs` (live)** — cold archive in a Google Sheet plus >3 MB files in a Drive folder. Retire both:
   - Archive: export the sheet to CSV once, load it into D1 as `archive` rows, then keep cold text in R2 (`archive/<user_id>/<id>.txt`) with a D1 row for the index. Nothing needs Google at run time.
   - Drive overflow: those are the files step 4 already copies into R2. After the copy, `drive_id` columns become `r2_key`.
   - Keep the Apps Script project read-only for a month, then delete it.
2. **`proxy/gemini-proxy.gs` (dead)** — the client never calls it. Delete the file and the Apps Script project; don't port it.
3. **`generativelanguage.googleapis.com`** — still used by `ai.generate`. Port it as a `fetch` inside the Worker with `GEMINI_API_KEY`, keeping the same request shape and the same model list, so the answer text does not change. If you later drop Gemini for Workers AI, that is a separate decision and a separate diff.

## 6. Switch over, and keep a way back

1. Shadow reads: point a local copy of `assets/cloud.js` at the Worker, sign in, and diff `files.list`, `chats.list`, `planner.get` against Supabase. The JSON must match except for timestamps.
2. Writes: run a full day on the Worker with two test accounts (upload, share, form, group chat, desktop command).
3. Switch `assets/cloud.js`'s `ENDPOINT` constant, bump the asset version in every page that loads it, deploy.
4. Keep the Supabase project warm and paid for 30 days. Freezing it immediately is the one change you cannot undo.
5. Watch the two numbers that started this: requests per 5 minutes and bytes egressed. On the Worker both are per-request only, so the old `refreshAll()` polling stops being expensive.

## 7. What this does not fix by itself

The 9 Dec spike was 313 calls in 5 minutes from the client polling `chats.list` with full metadata. Moving hosts makes that cheap, but the polling is still waste. Fix it in the same release: poll `chats.watch` with a stamp, and stop calling `list` while a chat is open.
