# yoph-tools memory

- Yoph Suite is a no-build static site: `*.html` + `assets/*.js`, state in cookies via `assets/vfs.js`
  (VFS needs `await VFS.init('seed.json')` before use), `seed.json` built by `tools/build_seed.py`.
  Rebuild seed after editing assets; bump the `?v=NN` cache-bust strings in the HTML.
- Yoph AI: Settings writes localStorage `yoph.ai` (`key`, `model`, `access`). `access` must be
  off|read|write; anything else sends zero tool declarations and the model answers
  MALFORMED_FUNCTION_CALL. `aiConfig()` now normalises it. Details in 2026-11-30.md.
- Model notes (this environment): 3.5-flash-lite and 3.1-flash-lite work; 3.8/3.7-flash 503;
  3.6-flash and gemini-flash-latest hang; gemini-pro-latest 429.
- `git push` from this sandbox returns 403 (GitHub App token lacks contents:write), even though
  `GET /repos/...` reports push:true. Local commits are fine; pushing needs a refreshed credential.
