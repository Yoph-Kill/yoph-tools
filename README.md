# Yoph downloads, and the old address

Two things live here, both on purpose:

- The installers, as `desktop-vX.Y.Z` releases. The app source is in the private
  `Yoph-Kill/yoph-platform`, and a release asset in a private repository needs a
  login to download, so the binaries are published here instead.
- A GitHub Pages site that answers the old `yoph-kill.github.io/yoph-tools/…`
  addresses with a redirect to `https://yoph-platform.com/`, and serves
  `desktop/latest.json`, which the 1.5.x app polls for updates.

Nothing here is built. `index.html` and `404.html` redirect; `desktop/latest.json`
is a copy of `desktop/latest.json` from the code repository.
