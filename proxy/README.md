# A proxy for Yoph AI

`gemini-proxy.gs` is a Google Apps Script web app that holds the API key on Google's side. The page posts `{model, body}` to it, the script forwards that to `generateContent`, and the visitor needs no key at all. Nothing secret goes into this repository.

## Deploy it

1. Open <https://script.google.com> and create a new project.
2. Replace the contents of `Code.gs` with `gemini-proxy.gs` and put your key in `API_KEY`.
3. **Deploy → New deployment → Web app.**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
4. Copy the `/exec` URL and check it: opening it in a browser should return `{"ok":true,...}`.
5. Paste that URL into `AI_PROXY` in `assets/ui.js`.

Until `AI_PROXY` is set, the page keeps asking for a key in Settings, so this is safe to ship empty.

## What it will and will not do

- Only the models in `ALLOWED` are accepted, so a stray caller cannot spend the key on something expensive.
- `DAILY_LIMIT` caps `generateContent` calls per day across all visitors. It is a blunt guard — Apps Script cannot see client addresses, so there is no per-visitor limit.
- Request bodies over `MAX_BODY` characters are refused.
- Errors come back as `{error: {code, message}}` with HTTP 200, because Apps Script cannot set a status code. `assets/ai.js` reads `error.code` and falls back to the next model the same way it does for Google's own errors.

## Why a plain POST

Apps Script cannot answer a CORS preflight, so the page sends `Content-Type: text/plain;charset=utf-8`. That is a "simple request": the browser skips the preflight, and the script's response carries `Access-Control-Allow-Origin: *`, which the browser accepts.

## Costs

The key is yours, so the quota is yours. Set a budget alert on the Google Cloud project that owns the key, and lower `DAILY_LIMIT` if that worries you.
