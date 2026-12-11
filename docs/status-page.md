# The status page

`status.html` is the public answer to "is Yoph up, and what changed lately". It needs no account: it is a static page that asks the service directly from the browser and reads one file, `status.json`, for the history.

https://yoph-kill.github.io/yoph-tools/status.html

## What it shows

- **Service, website and desktop app**, checked when the page opens, when the tab becomes visible, and every minute while it stays open. These checks run in the visitor's browser, so they describe what that person can actually reach. Nothing is cached between visits.
- **Updates**, newest first, in one list: an `App` entry per desktop release (`desktop-v*`), and a `Website` entry per merged pull request. Each links to the release or the pull request, with up to three bullets taken from its body. Filter by App or Website.

If the service is down, the page still loads: it is served by GitHub Pages and never calls the API to render itself.

## How the history gets there

`.github/workflows/status.yml` runs every half hour, on demand, and after every push to `main`. It runs `node tools/status.mjs`, which:

1. reads the releases and the closed pull requests from this repository through the GitHub API (the default `GITHUB_TOKEN` is enough — the app's releases are published here, tagged `desktop-vX.Y.Z`);
2. probes `?action=health` on the Worker and the published site, with an 8-second timeout each;
3. merges the result into `status.json` and writes it **only if the history or the state actually moved**, so a quiet day costs no commits;
4. commits `status.json`, which Pages then serves.

The history is append-only. An entry that disappears from GitHub (a deleted release, an old pull request) stays in the file, because a changelog that forgets is not a changelog. Entries are capped at 80, newest first.

`service.since` only moves when the answer changes, so the file can say how long the service has been in its current state.

## Running it by hand

```
node tools/status.mjs --dry-run   # print what would change, write nothing
node tools/status.mjs             # update status.json in place
node --test tools/status.test.mjs # the merge, the notes and the state rules
```

Point it at something else with `STATUS_REPO`, `STATUS_WORKER` and `STATUS_SITE`. It reads `STATUS_TOKEN` if set, and falls back to `GITHUB_TOKEN`.

Run it twice: the second run prints `status.json is unchanged`. That is the proof it is safe to run on a schedule.

## When a release goes out

Nothing extra to do. Publishing a release tagged `desktop-vX.Y.Z` and merging its pull request is enough; the next run picks both up and the page shows them within half an hour. To have it appear at once, run the **Status** workflow from the Actions tab.

## Notes

- The page is deliberately outside the app shell: no `cloud.js`, no rail, no session. That is what keeps it reachable when the API is not.
- `status.html` carries its own styles, like `offline.html`, so a change here does not need a `site.css` version bump.
- `Status` sits in the rail for signed-in people, on the sign-in page and on the offline page.
