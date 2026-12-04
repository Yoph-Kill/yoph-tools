# Legacy Gemini proxy

This Apps Script web app is no longer used by Yoph Suite. The built-in assistant now goes through `supabase/functions/api` (`ai.generate`), which holds the Gemini key as a server secret. The client has no `AI_PROXY` constant.

Keep the file as a reference for a deployment that has no server of its own. If you revive it:

1. Create an Apps Script project and replace `Code.gs` with `gemini-proxy.gs`.
2. Put your key in `API_KEY` and deploy it as a web app (execute as you, access anyone).
3. Call the `/exec` URL with `{model, body}` as `text/plain`; it forwards to `generateContent`.

It accepts only the models in `ALLOWED`, caps calls with `DAILY_LIMIT`, and refuses bodies over `MAX_BODY`. Apps Script cannot answer a CORS preflight, which is why the request is sent as a simple `text/plain` POST.
