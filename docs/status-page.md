# The status page

`status.html` is the public answer to "is Yoph up, and what changed lately". It needs no account: it is a static page that asks the service directly from the browser and reads one file, `status.json`, for the history.

https://yoph-kill.github.io/yoph-tools/status.html

## What it shows

- **Service, website, Yoph Search and desktop app**, checked when the page opens, when the tab becomes visible, and every minute while it stays open. These checks run in the visitor's browser, so they describe what that person can actually reach. Nothing is cached between visits.
- **Updates**, newest first, in one list: an `App` entry per desktop release (`desktop-v*`) and per Yophuim release (`v*` in `Yoph-Kill/yophuim`), and a `Website` entry per merged pull request. Each links to the release or the pull request, with up to three bullets taken from its body. Filter by App or Website.
- **Trouble**, when there is any: one banner at the top, described below.

If the service is down, the page still loads: it is served by GitHub Pages and never calls the API to render itself.

## When something is wrong

One banner, raised by the first of these that applies:

1. **Yoph is offline** — `health` says `offline: true`. The banner carries the admin's message and the `until` time. This is the old outage page: `cloud.js` now sends a closed site here and leaves the reason in `sessionStorage['yoph.outage']`, so the message is on screen before the first request returns.
2. **Yoph is offline** (stashed) — the reason from that redirect, shown for up to 30 minutes if the API cannot be reached to confirm it.
3. **Experiencing trouble** — the service did not answer this browser just now.
4. **Experiencing trouble** — the recorded checks show two or more failures in the last hour, which is what "the backend is throwing errors" looks like from outside at half-hour resolution.

The banner is the only place the page uses the accent, and only while something is wrong.

## How the history gets there

`.github/workflows/status.yml` runs every half hour, on demand, and after every push to `main`. It runs `node tools/status.mjs`, which:

1. reads the releases and the closed pull requests from this repository through the GitHub API (the default `GITHUB_TOKEN` is enough — the app's releases are published here, tagged `desktop-vX.Y.Z`), and the public Yophuim releases from `Yoph-Kill/yophuim`;
2. probes `?action=health` on the Worker, the published site, and the Yoph Search Worker, with an 8-second timeout each;
3. merges the result into `status.json` and writes it **only if the history or the state actually moved**, so a quiet day costs no commits;
4. commits `status.json`, which Pages then serves.

The history is append-only. An entry that disappears from GitHub (a deleted release, an old pull request) stays in the file, because a changelog that forgets is not a changelog. Entries are capped at 80, newest first.

`service.since` only moves when the answer changes, so the file can say how long the service has been in its current state. `service.failures` keeps the failed checks for a week (capped at 50) and is the input to the trouble banner; a run that answers well adds nothing to it.

## Running it by hand

```
node tools/status.mjs --dry-run   # print what would change, write nothing
node tools/status.mjs             # update status.json in place
node --test tools/status.test.mjs # the merge, the notes and the state rules
```

Point it at something else with `STATUS_REPO`, `STATUS_WORKER`, `STATUS_SITE` and `STATUS_SEARCH_WORKER`. It reads `STATUS_TOKEN` if set, and falls back to `GITHUB_TOKEN`.

Run it twice: the second run prints `status.json is unchanged`. That is the proof it is safe to run on a schedule.

## When a release goes out

Nothing extra to do. Publishing a release tagged `desktop-vX.Y.Z` and merging its pull request is enough; the next run picks both up and the page shows them within half an hour. To have it appear at once, run the **Status** workflow from the Actions tab.

## Notes

- The page is deliberately outside the app shell: no `cloud.js`, no rail, no session. That is what keeps it reachable when the API is not — and why it is the page a closed site lands on.
- `status.html` carries its own styles, so a change here does not need a `site.css` version bump.
- `Status` is reachable from Settings, under About, and from a closed site, which lands here.
