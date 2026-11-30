# yoph-tools memory

- Yoph Suite is a no-build static site: `*.html` + `assets/*.js`, state in cookies via `assets/vfs.js`
  (VFS needs `await VFS.init('seed.json')` before use), `seed.json` built by `tools/build_seed.py`.
  Bump the `?v=NN` cache-bust strings in the HTML when assets change (now `v=40`).
- `seed.json` is now folders only (`/data`, `/documents`, `/drawings`), no files: the suite starts
  empty. `ui.js` `dropSampleContent()` removes the old sample doc/drawing/`seed\d+` data entries once
  per browser (localStorage `yoph.seed.samples`), matching them by content, not by name.
  `dropLegacySeed()` deletes the site's own pages/scripts that once showed up in the Files UI.
- Rail entries are `<a>`, except Settings which is a `<button>`; `.nav-item` must reset `border` and
  `background` or that one item wears the UA button frame (this was the "highlight" around Settings).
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
- Zero-setup AI needs a proxy, not a key: `proxy/gemini-proxy.gs` (Apps Script web app) forwards
  `{model, body}`; the page posts it as `text/plain` to dodge the CORS preflight Apps Script cannot
  answer, and `AI_PROXY` in `assets/ui.js` switches the client over. Apps Script returns HTTP 200
  even for errors, so the client reads `error.code`.
- Model notes (this environment): 3.5-flash-lite and 3.1-flash-lite work; 3.8/3.7-flash 503;
  3.6-flash and gemini-flash-latest hang; gemini-pro-latest 429.
- `git push` from this sandbox returns 403 (GitHub App token lacks contents:write), even though
  `GET /repos/...` reports push:true. Local commits are fine; pushing needs a refreshed credential.
