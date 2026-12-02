/* Yoph Cloud — the browser half of server/yoph-cloud.gs.
 *
 * Holds the session token, talks to the Apps Script web app, and gives VFS an
 * adapter so every existing app keeps its synchronous file API while the data
 * lives in the sheet.
 */
const Cloud = (() => {
  /* Supabase project + the `api` edge function in supabase/functions/api.
     The Google Sheet is no longer the live store: it keeps archived accounts
     (server/yoph-cloud.gs), and the edge function moves them there. */
  const SUPABASE_URL = 'https://xatomvnkvcxwqxfxxjrv.supabase.co';
  const ENDPOINT = SUPABASE_URL + '/functions/v1/api';
  const K_TOKEN = 'yoph.token';
  const K_USER = 'yoph.user';
  const SYSTEM_FOLDERS = ['documents', 'drawings', 'chats'];

  let token = localStorage.getItem(K_TOKEN) || '';
  let user = null;
  try { user = JSON.parse(localStorage.getItem(K_USER) || 'null'); } catch (_) { user = null; }
  let adapter = null;
  let lastSync = '';
  let pollTimer = 0;
  let syncing = false;
  let synced = false;   // the account has answered at least once this page

  function CloudError(message, code) {
    const err = new Error(message);
    err.code = code || 0;
    return err;
  }

  async function call(action, body, options) {
    const payload = Object.assign({ action }, body || {});
    /* The session token travels in a header, not the body: share links carry a
       token of their own and the two must not collide. */
    const headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    if (token && !(options && options.anonymous)) headers.Authorization = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
        redirect: 'follow',
      });
    } catch (err) {
      throw CloudError('Cannot reach Yoph Cloud. Check your connection.', 0);
    }
    /* The server sends its own words with a real status code, so read the body
       first: "Your account is full" is more use than "answered 413". */
    let data = null;
    try { data = await res.json(); } catch (err) { data = null; }
    if (data && data.error) {
      if (data.error.code === 401) forget();
      throw CloudError(data.error.message, data.error.code);
    }
    if (!res.ok) throw CloudError('Yoph Cloud answered ' + res.status + '.', res.status);
    if (!data) throw CloudError('Yoph Cloud sent something unreadable.', res.status);
    return data;
  }

  function remember(nextToken, nextUser) {
    token = nextToken;
    user = nextUser;
    localStorage.setItem(K_TOKEN, token);
    localStorage.setItem(K_USER, JSON.stringify(user));
  }

  function forget() {
    token = '';
    user = null;
    localStorage.removeItem(K_TOKEN);
    localStorage.removeItem(K_USER);
  }

  async function restore() {
    if (!token) return null;
    try {
      const data = await call('auth.session');
      remember(token, data.user);
      return user;
    } catch (err) {
      if (err.code === 401) forget();
      return null;
    }
  }

  async function signIn(username, password) {
    const data = await call('auth.login', { username, password, device: deviceName() }, { anonymous: true });
    remember(data.token, data.user);
    return user;
  }

  async function signUp(details) {
    const data = await call('auth.register', Object.assign({ device: deviceName() }, details), { anonymous: true });
    remember(data.token, data.user);
    return user;
  }

  async function signOut() {
    try { await call('auth.logout'); } catch (_) { /* the session may already be gone */ }
    forget();
    location.replace('signin.html');
  }

  function deviceName() {
    const ua = navigator.userAgent;
    const platform = /iPhone|iPad|Android/i.test(ua) ? 'phone' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows' : 'browser';
    const name = /Chrome/.test(ua) ? 'Chrome' : /Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Browser';
    return name + ' on ' + platform;
  }

  function nextUrl() {
    const params = new URLSearchParams(location.search);
    const next = params.get('next');
    if (next && /^[\w.-]+\.html(\?|$)/.test(next)) return next;
    return 'index.html';
  }

  function requireAuth() {
    if (user && token) return true;
    const here = location.pathname.split('/').pop() + location.search;
    location.replace('signin.html?next=' + encodeURIComponent(here));
    return false;
  }

  /* cloud.js is loaded on its own by the share and sign-in pages, so it cannot
     borrow UI.esc: escaping is local. */
  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function avatar(target, size) {
    const person = target || user || { avatar: { color: '#9aa0a6', emoji: '?' }, displayName: '?' };
    const colour = (person.avatar && person.avatar.color) || '#dd7e6b';
    const emoji = (person.avatar && person.avatar.emoji) || '🙂';
    const px = size || 22;
    return '<span class="avatar" style="--av:' + esc(colour) + ';width:' + px + 'px;height:' + px
      + 'px;font-size:' + Math.round(px * 0.55) + 'px" title="' + esc(person.displayName || person.username || '')
      + '" aria-hidden="true">' + esc(emoji) + '</span>';
  }

  function nameOf(person) {
    return (person && (person.displayName || person.username)) || 'Someone';
  }

  function parentPath(path) {
    const at = path.lastIndexOf('/');
    return at <= 0 ? '/' : path.slice(0, at);
  }

  /* A tiny dial in the corner shows when the sheet is being talked to. */
  let busyCount = 0;
  const busyListeners = [];

  function busy(delta) {
    busyCount = Math.max(0, busyCount + delta);
    busyListeners.forEach(fn => { try { fn(busyCount); } catch (_) {} });
  }

  function onBusy(fn) {
    busyListeners.push(fn);
    fn(busyCount);
  }

  const CACHE_KEY = 'yoph.cache';

  /* Pages that read data (calendars, planner) must wait for the first pull,
     or they read the cached tree and paint a stale picture. */
  /* The tree must not be built before the account has answered: otherwise
     VFS seeds itself from the local copy and never adopts the cloud tree. */
  let bootDone = false;
  let bootResolve = null;
  const booted = new Promise(resolve => { bootResolve = resolve; });
  function markBooted() {
    if (bootDone) return;
    bootDone = true;
    if (bootResolve) bootResolve();
  }
  setTimeout(markBooted, 8000);

  let readyDone = false;
  let readyResolve = null;
  const ready = new Promise(resolve => { readyResolve = resolve; });
  function markReady() {
    if (readyDone) return;
    readyDone = true;
    if (readyResolve) readyResolve();
  }

  /* The boot caps above are short so a page is never held hostage. A caller
     that must not act on an unanswered account waits for this instead. */
  function whenSynced(ms) {
    if (synced) return Promise.resolve(true);
    const until = Date.now() + (ms || 25000);
    return new Promise(resolve => {
      const tick = () => {
        if (synced) return resolve(true);
        if (Date.now() >= until) return resolve(false);
        setTimeout(tick, 250);
      };
      tick();
    });
  }
  setTimeout(markReady, 8000);

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.files)) return null;
      /* Ids from another deployment mean nothing here: start clean rather than
         paint a tree whose writes cannot land. */
      if (parsed.endpoint !== ENDPOINT) return null;
      /* A cache belongs to the account that wrote it: another person signing in
         on this browser must not be shown the previous tree. */
      if (!user || parsed.user !== user.id) return null;
      return parsed;
    } catch (_) { return null; }
  }

  /* Only the files this account owns go in the cache. A file shared with you
     is read from the account every time, so you always get the owner's latest
     version instead of a copy that may have moved on. */
  function writeCache(files) {
    try {
      const mine = files.filter(file => !file.access || file.access === 'owner');
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        at: Date.now(), endpoint: ENDPOINT, user: user && user.id, files: mine,
      }));
    } catch (_) {}
  }

  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
  }

  function appFor(path) {
    const ext = path.toLowerCase().split('.').pop();
    return { yophdoc: 'word', yophpaint: 'paint', yophchat: 'ai', ics: 'calendar' }[ext] || 'md';
  }

  function makeAdapter() {
    const meta = new Map();      // path -> { id, rev, access, owner, type }
    const snapshot = new Map();  // path -> content at the last successful sync
    let live = null;             // the VFS state object
    let queue = Promise.resolve();

    function applyFiles(state, files, contents) {
      const before = new Map();
      Object.keys(state.files).forEach(path => before.set(path, state.files[path].c));
      const dirsBefore = (state.dirs || []).slice();
      /* Anything written since the last load is still on its way up, so it wins
         over what the server says. Everything else takes the server's word. */
      const serverPaths = new Set();
      const pending = new Map();
      const byId = new Map(files.map(file => [file.id, file]));
      /* The sheet's path is the authority. Walking parentId here can land
         somewhere else when a row still points at a folder that was removed,
         and a calendar read at the wrong path looks like no calendar at all. */
      const pathOf = file => {
        if (file.path) return String(file.path);
        const parts = [];
        let cursor = file;
        let guard = 0;
        while (cursor && guard++ < 40) { parts.unshift(cursor.name); cursor = byId.get(cursor.parentId); }
        return '/' + parts.join('/');
      };
      /* Two rows can want the same path: the same file twice, or your own file
         and one shared with you. Yours keeps the plain path; anything else
         moves beside it with the owner's name, so a share never hides a file
         you already had and neither copy is dropped. */
      const mine = (file) => !file.access || file.access === 'owner';
      const fresher = (a, b) => String(a.updatedAt) > String(b.updatedAt)
        || (String(a.updatedAt) === String(b.updatedAt) && Number(a.rev || 0) > Number(b.rev || 0));
      const ordered = files.slice().sort((a, b) => {
        if ((a.type === 'folder') !== (b.type === 'folder')) return a.type === 'folder' ? -1 : 1;
        if (a.type === 'folder') {
          const depth = pathOf(a).split('/').length - pathOf(b).split('/').length;
          if (depth) return depth;
        }
        if (mine(a) !== mine(b)) return mine(a) ? -1 : 1;
        return fresher(a, b) ? -1 : 1;
      });

      const aliases = new Map();   // original folder path -> where it shows
      const placed = new Map();       // shown path -> file
      const throughAliases = (path) => {
        let out = path;
        for (const [from, to] of aliases) {
          if (out === from || out.startsWith(from + '/')) { out = to + out.slice(from.length); break; }
        }
        return out;
      };
      const beside = (path, file) => {
        const at = path.lastIndexOf('/');
        const dir = at > 0 ? path.slice(0, at) : '';
        const name = path.slice(at + 1);
        const dot = name.lastIndexOf('.');
        const stem = dot > 0 ? name.slice(0, dot) : name;
        const tail = dot > 0 ? name.slice(dot) : '';
        const who = (file.owner && (file.owner.displayName || file.owner.username)) || 'shared';
        let candidate = `${dir}/${stem} (${who})${tail}`;
        let n = 2;
        while (placed.has(candidate)) candidate = `${dir}/${stem} (${who} ${n++})${tail}`;
        return candidate;
      };

      ordered.forEach(file => {
        const original = pathOf(file);
        let path = throughAliases(original);
        if (placed.has(path)) path = beside(path, file);
        placed.set(path, file);
        if (file.type === 'folder' && path !== original) aliases.set(original, path);
      });
      placed.forEach((file, path) => serverPaths.add(path));
      Object.keys(state.files).forEach(path => {
        const local = state.files[path];
        const base = snapshot.get(path);
        if (base === undefined ? !serverPaths.has(path) : base !== local.c) pending.set(path, local);
      });

      meta.clear();
      snapshot.clear();
      state.files = {};
      state.dirs = (state.dirs || []).filter(path => path === '/');
      placed.forEach((file, path) => {
        meta.set(path, { id: file.id, rev: file.rev, access: file.access, owner: file.owner, type: file.type });
        if (file.type === 'folder') {
          if (!state.dirs.includes(path)) state.dirs.push(path);
          snapshot.set(path, '');
          return;
        }
        const content = contents.has(file.id) ? contents.get(file.id) : '';
        state.files[path] = { c: content, t: Date.parse(file.updatedAt) || Date.now() };
        snapshot.set(path, content);
      });
      pending.forEach((value, path) => { state.files[path] = value; });
      /* A pull only repaints when the picture actually moved, so an idle poll
         costs nothing on screen. */
      let changed = before.size !== Object.keys(state.files).length
        || dirsBefore.length !== state.dirs.length;
      if (!changed) {
        for (const [path, text] of before) {
          if (!state.files[path] || state.files[path].c !== text) { changed = true; break; }
        }
      }
      if (!changed) changed = dirsBefore.some(path => !state.dirs.includes(path));
      return changed;
    }

    function stateFromCache(cached) {
      const state = { files: {}, dirs: ['/'] };
      const contents = new Map();
      cached.files.forEach(file => { if (file.type !== 'folder') contents.set(file.id, file.content || ''); });
      applyFiles(state, cached.files, contents);
      lastSync = cached.at ? new Date(cached.at).toISOString() : '';
      return state;
    }

    /* Reads never touch the sync dial: the spinner belongs to writes. */
    async function refreshInto(state) {
      try {
        /* One call brings the tree and the small files' text. A backend that
           predates that answers without content, and the rest is fetched. */
        const list = await call('files.list', { content: true });
        const files = list.files || [];
        const contents = new Map();
        files.forEach(file => {
          if (file.type !== 'folder' && typeof file.content === 'string') contents.set(file.id, file.content);
        });
        const ids = files.filter(f => f.type !== 'folder' && !contents.has(f.id)).map(f => f.id);
        for (let i = 0; i < ids.length; i += 30) {
          const got = await call('files.get', { ids: ids.slice(i, i + 30) });
          (got.files || []).forEach(file => contents.set(file.id, file.content));
        }
        /* A file whose content did not come back — deleted mid-flight, or a
           grant pulled away — must not be painted as empty. An empty calendar
           looks like one someone cleared, and the store saves it back. */
        const missing = files.filter(f => f.type !== 'folder' && !contents.has(f.id)).map(f => f.id);
        if (missing.length) throw new Error('No content came back for ' + missing.length + ' file(s)');
        const changed = applyFiles(state, files, contents);
        lastSync = list.serverTime || '';
        synced = true;
        writeCache(files.map(file => Object.assign({}, file, { content: contents.get(file.id) || '' })));
        return changed;
      } catch (err) {
        throw err;
      }
    }

    async function refreshPublic(state) {
      await refreshInto(state || live);
      document.dispatchEvent(new CustomEvent('cloud-changed'));
    }

    /* One tree per page. Boot, VFS.init and the first poll all ask for it, and
       a second pull that resolved first used to leave VFS holding an empty
       object while the data went into another one. */
    let loading = null;
    function load() {
      if (!loading) {
        loading = loadAll().catch(err => { loading = null; throw err; });
      }
      return loading;
    }

    async function loadAll() {
      const cached = readCache();
      if (cached) {
        /* Paint the tree from last time straight away, then catch up. */
        const state = stateFromCache(cached);
        /* Polling needs the tree this page is holding, and a page that never
           writes never calls flush: without this, a share made elsewhere only
           arrived on the next reload. */
        live = state;
        refreshInto(state)
          .then(() => document.dispatchEvent(new CustomEvent('cloud-changed')))
          .catch(() => {})
          .finally(markReady);
        return state;
      }
      const state = { files: {}, dirs: ['/'] };
      live = state;
      try {
        await refreshInto(state);
      } finally {
        markReady();
      }
      return state;
    }

    async function folderIdFor(path) {
      if (!path || path === '/') return '';
      if (meta.has(path) && meta.get(path).type === 'folder') return meta.get(path).id;
      const made = await call('files.mkdir', { name: path.split('/').pop(), parentId: await folderIdFor(parentPath(path)) });
      meta.set(path, { id: made.file.id, rev: 1, access: 'owner', owner: user, type: 'folder' });
      return made.file.id;
    }

    async function push(state) {
      const now = new Map();
      Object.keys(state.files).forEach(path => now.set(path, state.files[path].c));

      const removed = [...snapshot.keys()].filter(path => !now.has(path) && meta.has(path) && meta.get(path).type !== 'folder');
      const added = [...now.keys()].filter(path => !snapshot.has(path));
      const changed = [...now.keys()].filter(path => snapshot.has(path) && snapshot.get(path) !== now.get(path));
      const folders = (state.dirs || []).filter(path => path !== '/' && !meta.has(path));

      /* A removed path whose content reappears elsewhere is a rename: keeping the
         file id is what lets links and grants survive it. */
      const renames = [];
      const taken = new Set();
      removed.forEach(from => {
        const content = snapshot.get(from);
        const to = added.find(path => !taken.has(path) && now.get(path) === content);
        if (!to) return;
        taken.add(to);
        renames.push({ from, to });
      });
      const fresh = added.filter(path => !taken.has(path) && (synced || meta.has(path)));

      for (const path of folders.sort((a, b) => a.split('/').length - b.split('/').length)) {
        try {
          const made = await call('files.mkdir', { name: path.split('/').pop(), parentId: await folderIdFor(parentPath(path)) });
          meta.set(path, { id: made.file.id, rev: 1, access: 'owner', owner: user, type: 'folder' });
        } catch (err) { /* the next push retries */ }
      }

      for (const move of renames) {
        const record = meta.get(move.from);
        if (record && record.access === 'owner') {
          try {
            /* Renaming and moving are different calls on the server: the name
               lives on the file, the folder on its parent link. */
            let rev = record.rev;
            if (move.from.split('/').pop() !== move.to.split('/').pop()) {
              const renamed = await call('files.rename', { id: record.id, name: move.to.split('/').pop() });
              rev = renamed.file.rev;
            }
            if (parentPath(move.from) !== parentPath(move.to)) {
              const placed = await call('files.move', { id: record.id, parentId: await folderIdFor(parentPath(move.to)) });
              rev = placed.file.rev;
            }
            meta.delete(move.from);
            meta.set(move.to, Object.assign({}, record, { rev: rev }));
            snapshot.delete(move.from);
            snapshot.set(move.to, now.get(move.to));
            continue;
          } catch (err) { /* fall back to create plus delete */ }
        }
        fresh.push(move.to);
      }

      const payload = [];
      const paths = [];
      for (const path of fresh.concat(changed)) {
        const record = meta.get(path);
        payload.push({
          id: record ? record.id : undefined,
          baseRev: record ? record.rev : undefined,
          name: path.split('/').pop(),
          parentId: await folderIdFor(parentPath(path)),
          app: appFor(path),
          content: now.get(path),
        });
        paths.push(path);
      }

      if (payload.length) {
        const result = await call('files.put', { files: payload });
        /* The server answers in the order it was asked, so index i is paths[i]. */
        (result.files || []).forEach((item, i) => {
          const path = paths[i];
          if (!path) return;
          if (item.conflict) {
            /* Someone else wrote first: keep this device's text on top. */
            call('files.put', { files: [{ id: item.id, baseRev: item.conflict.rev, content: now.get(path) }] })
              .then(() => snapshot.set(path, now.get(path) || ''))
              .catch(() => {});
            if (typeof UI !== 'undefined' && UI.toast) UI.toast('Someone else edited that file; your version was saved on top.');
            return;
          }
          if (item.error) return;
          const record = meta.get(path) || { id: item.id, access: 'owner', type: 'file' };
          meta.set(path, Object.assign(record, { id: item.id, rev: item.rev }));
          snapshot.set(path, now.get(path) || '');
        });
      }

      for (const path of removed) {
        const record = meta.get(path);
        if (!record) { snapshot.delete(path); continue; }
        try {
          /* Deleting someone else's file from your list means giving up the
             share, not deleting their file. */
          if (record.access === 'owner') await call('files.delete', { ids: [record.id] });
          else await call('shares.leave', { fileId: record.id });
          meta.delete(path);
          snapshot.delete(path);
        } catch (err) { /* keep it so the next push retries */ }
      }

      const goneFolders = [...meta.keys()].filter(path => meta.get(path).type === 'folder'
        && path !== '/' && !(state.dirs || []).includes(path));
      for (const path of goneFolders) {
        const record = meta.get(path);
        if (!record) continue;
        try {
          if (record.access === 'owner') await call('files.delete', { ids: [record.id] });
          else await call('shares.leave', { fileId: record.id });
          meta.delete(path);
        } catch (err) { /* retry later */ }
      }

      writeCache([...meta.entries()].map(([path, record]) => ({
        id: record.id, name: path.split('/').pop(), path: path, parentId: '',
        type: record.type, rev: record.rev, access: record.access, owner: record.owner,
        content: now.get(path) || '', updatedAt: new Date().toISOString(),
      })));
    }

    let pendingPushes = 0;
    let pushFailed = false;
    let retryTimer = 0;
    /* Paths whose unsent text the page wrote for itself — a seeded default, a
       cleanup of old sample content. They still go to the sheet, but they are
       not the person's work, so they never hold the page back. */
    const quiet = new Set();

    function pendingPaths(state, onlyKnown) {
      const now = new Set(Object.keys(state.files));
      const out = [];
      for (const path of now) {
        if (!snapshot.has(path)) {
          if (!onlyKnown || meta.has(path)) out.push(path);
          continue;
        }
        if (snapshot.get(path) !== state.files[path].c) out.push(path);
      }
      for (const path of snapshot.keys()) {
        if (now.has(path)) continue;
        const record = meta.get(path);
        if (record && record.type !== 'folder' && record.access === 'owner') out.push(path);
      }
      return out;
    }

    function dirWork(state) {
      return (state.dirs || []).some(path => path !== '/' && !meta.has(path));
    }

    /* Nothing to send means nothing to sync: no request, no spinner, no
       "saving" flag. A click that changed no file costs nothing. */
    function pendingWork(state, onlyKnown) {
      return pendingPaths(state, onlyKnown).length > 0 || dirWork(state);
    }

    async function flush(state, options) {
      live = state;
      /* A write says which path it touched and whether the page wrote it. A
         flush with no such hint (a poll's catch-up, a retry) leaves the marks
         alone, so a seeded file keeps its quiet status across attempts. */
      if (options && options.path) {
        if (options.quiet) quiet.add(options.path); else quiet.delete(options.path);
      }
      /* Before the account has answered, a path this page has never seen may
         already hold something on the server: creating it would overwrite
         that. Send only files the page already knows, and let the rest wait. */
      const paths = pendingPaths(state, !synced);
      const dirs = dirWork(state);
      if (!paths.length && !dirs) {
        /* Nothing can go out yet (the account has not answered), but work a
           person did is still unsent: say so, or it leaves silently. */
        const held = pendingPaths(state, false).some(path => !quiet.has(path));
        if (held && typeof UI !== 'undefined' && UI.dirty) UI.dirty.mark('cloud');
        return;
      }
      /* Only work a person did earns the "not saved yet" prompt. A page that
         is still filling itself in must let the reader move on. A folder on its
         own carries nothing, so losing one loses nothing to warn about. */
      const mine = paths.some(path => !quiet.has(path));
      pendingPushes += 1;
      if (mine && typeof UI !== 'undefined' && UI.dirty) UI.dirty.mark('cloud');
      busy(1);
      queue = queue.then(() => push(state))
        .then(() => { pushFailed = false; clearTimeout(retryTimer); retryTimer = 0; })
        .catch(err => {
          pushFailed = true;
          if (mine && typeof UI !== 'undefined' && UI.toast) UI.toast(err.message || 'Cloud sync failed.');
          /* A failed push would otherwise wait for the next edit, which may be
             never. Try again on its own until it lands. */
          if (!retryTimer && live) {
            retryTimer = setTimeout(() => { retryTimer = 0; if (live) flush(live); }, 3000);
          }
        })
        .then(() => {
          pendingPushes -= 1;
          busy(-1);
          if (pendingPushes > 0 || typeof UI === 'undefined' || !UI.dirty) return;
          if (pushFailed) { if (mine) UI.dirty.mark('failed'); } else UI.dirty.clear('failed');
          UI.dirty.clear('cloud');
        });
      /* Deliberately not awaited: the tree is already updated in memory, so the
         page moves on and the sheet catches up. */
    }

    /* Every poll reads the whole tree. `files.list` answers with the text of
       small files in the same call, so this is one request, and a file deleted
       on another device leaves this one too — a since-cursor can never tell
       you that something is gone. */
    /* Fills the tree metadata and the cache even before VFS has taken the
       adapter, which is what the share page needs. */
    async function sync() {
      if (syncing) return;
      syncing = true;
      try {
        const state = live || { files: {}, dirs: ['/'] };
        const changed = await refreshInto(state);
        if (live && changed) document.dispatchEvent(new CustomEvent('cloud-changed'));
      } finally {
        syncing = false;
      }
    }

    async function pull() {
      if (!live || syncing) return;
      syncing = true;
      try {
        const changed = await refreshInto(live);
        if (changed) document.dispatchEvent(new CustomEvent('cloud-changed'));
      } catch (err) {
        if (err.code === 401) location.replace('signin.html');
      } finally {
        syncing = false;
        /* Anything held back while the account was silent can go now. */
        if (synced && live && pendingWork(live)) flush(live);
      }
    }

    function startPolling() {
      if (pollTimer) return;
      pollTimer = setInterval(pull, 12000);
    }

    return {
      load,
    refresh: refreshPublic,
      flush,
      pull,
      sync,
      startPolling,
      meta: path => meta.get(path) || null,
      snapshotOf: path => snapshot.get(path),
    };
  }

  function getAdapter() {
    if (!adapter) adapter = makeAdapter();
    return adapter;
  }

  return {
    get user() { return user; },
    get signedIn() { return Boolean(token && user); },
    get hasToken() { return Boolean(token); },
    /* True once this page has read the account, so stores know the tree is
       the account's and not an empty placeholder. */
    get synced() { return synced; },
    ready,
    booted,
    whenSynced,
    restore,
    signIn,
    signUp,
    signOut,
    requireAuth,
    nextUrl,
    avatar,
    nameOf,
    call,
    onBusy,
    get busy() { return busyCount; },
    clearCache,
    adapter: getAdapter,
    async boot() {
      try {
        /* One cheap call per page load: it tells the server the site is alive
           and gives it the chance to shelf accounts nobody has opened. */
        call('health', {}, { anonymous: true }).catch(() => {});
        const person = await restore();
        if (!person) { markReady(); return null; }
        VFS.setAdapter(getAdapter());
        getAdapter().startPolling();
        return person;
      } finally {
        markBooted();
      }
    },
    async updateAccount(patch) {
      const data = await call('account.update', patch);
      remember(token, data.user);
      return data.user;
    },
    async updateCredentials(patch) {
      const data = await call('account.credentials', patch);
      remember(token, data.user);
      return data.user;
    },
    deleteAccount(password) { return call('account.delete', { password }); },
    getSettings() { return call('settings.get'); },
    saveSettings(settings) { return call('settings.set', { settings }); },
    createShare(fileId, mode, targetUserId) { return call('shares.create', { fileId, mode, targetUserId }); },
    async addByUsername(fileId, username, mode) {
      const found = await call('users.find', { username });
      return call('shares.create', { fileId, mode: mode || 'view', targetUserId: found.user.id });
    },
    listShares(fileId) { return call('shares.list', { fileId }); },
    revokeShare(shareId) { return call('shares.revoke', { shareId }); },
    async acceptShare(shareToken) {
      const added = await call('shares.accept', { token: shareToken });
      /* Pull before the next page opens, so the file and its access are in the
         tree already instead of arriving after an empty cache is painted. */
      try { await getAdapter().sync(); } catch (_) { /* the page retries */ }
      return added;
    },
    leaveShare(fileId) { return call('shares.leave', { fileId }); },
    peekShare(shareToken) { return call('shares.peek', { token: shareToken }, { anonymous: true }); },
    /* A link can open a file this page has never seen: give the first pull a
       chance to land instead of declaring the file missing. */
    waitForPath(path, ms) {
      const until = Date.now() + (ms || 15000);
      const seen = () => Boolean(getAdapter().meta(path));
      if (seen()) return Promise.resolve(true);
      return new Promise(resolve => {
        const tick = () => {
          if (seen()) return resolve(true);
          if (Date.now() >= until) return resolve(false);
          setTimeout(tick, 250);
        };
        tick();
      });
    },
  };
})();
