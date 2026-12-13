/* Yoph Cloud — the browser half of the cloud API.
 *
 * Holds the session token, talks to the Worker in worker/src, and gives VFS an
 * adapter so every existing app keeps its synchronous file API while the data
 * lives in D1.
 */
const Cloud = (() => {
  /* The Worker. One JSON action per POST, a bearer token, the same replies the
     Supabase edge function used to give. Nothing here is Supabase-shaped any
     more, and the cached tree is keyed by this string, so a browser that still
     holds the old one starts from the account rather than painting a stale
     tree it cannot write to. */
  const ENDPOINT = 'https://yoph.yoph-tools.workers.dev/';
  const K_TOKEN = 'yoph.token';
  const K_USER = 'yoph.user';
  const SYSTEM_FOLDERS = ['documents', 'drawings', 'chats'];

  /* Yophuim signs in to the same account. It leaves the session token in a
     cookie on this origin, so the suite opens signed in when the browser did
     the signing. localStorage remains the first choice; the cookie is the
     bridge, and every token the suite stores is mirrored into it. */
  function cookieToken() {
    const hit = document.cookie.split('; ').find(row => row.startsWith(K_TOKEN + '='));
    if (!hit) return '';
    try { return decodeURIComponent(hit.slice(K_TOKEN.length + 1)); } catch (_) { return ''; }
  }
  function setCookieToken(value) {
    if (!value) return clearCookieToken();
    const opts = 'path=/; max-age=31536000; SameSite=Lax';
    try { document.cookie = `${K_TOKEN}=${encodeURIComponent(value)}; ${opts}`; } catch (_) {}
  }
  function clearCookieToken() {
    try {
      document.cookie = `${K_TOKEN}=; Max-Age=0; path=/`;
      document.cookie = `${K_TOKEN}=; Max-Age=0; path=/; domain=.yoph-kill.github.io`;
    } catch (_) {}
  }

  let token = cookieToken() || localStorage.getItem(K_TOKEN) || '';
  let user = null;
  let admin = false;
  const BLANK_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const avatarFiles = new Map();
  const avatarLoading = new Set();
  /* Elements waiting on the same picture. A page that renders an avatar twice
     (a section re-render, or the icon popup repainting as you type) would
     otherwise leave the second one without a src for good. */
  const avatarWaiting = new Map();
  try { user = JSON.parse(localStorage.getItem(K_USER) || 'null'); } catch (_) { user = null; }
  let adapter = null;
  let lastSync = '';
  let pollTimer = 0;
  let syncing = false;
  let synced = false;   // the account has answered at least once this page
  /* An admin can close the doors from the admin page. A closed site shows the
     notice page and nothing else: no tool, no polling, no writes. */
  let outage = null;            // { message, until } while it is closed
  let doorCache = null;         // { at, data } the health answer, shared with boot()
  let unreachable = 0;          // consecutive network failures, for backoff
  const POLL_BASE = 30000;
  const POLL_MAX = 300000;
  /* Long enough for the gate and boot to share one answer, short enough that a
     page never acts on a stale door. */
  const DOOR_CACHE_MS = 5000;

  /* A device that knows it has no connection should not keep asking; one that
     gets it back should ask straight away. */
  window.addEventListener('offline', () => { getAdapter().stopPolling(); });
  window.addEventListener('online', () => { if (!outage) getAdapter().resume(); });

  function CloudError(message, code) {
    const err = new Error(message);
    err.code = code || 0;
    return err;
  }

  /* The account face spins only while this browser is sending something to
     the account. Reads - the poll, the first load, an avatar fetch - never
     touch it, so the ring means "saving", not "busy". */
  const READ_ACTIONS = new Set([
    'auth.session', 'files.list', 'files.get', 'health', 'settings.get', 'status.get',
    'admin.status.get', 'admin.users', 'admin.files', 'admin.file', 'admin.chats',
    'admin.chat', 'admin.admins', 'admin.popup.get', 'popup.current', 'shares.list',
    'shares.peek', 'users.find', 'ai.generate', 'chats.list', 'chats.messages',
    'desktop.list', 'desktop.request', 'forms.get', 'forms.public', 'weather.get',
    'web.read', 'web.search', 'wiki.get',
  ]);
  const isWrite = action => !READ_ACTIONS.has(action);

  async function call(action, body, options) {
    /* The action names the route, so it is applied last: `desktop.request`
       carries a verb of its own in `command`, and an older caller that put it
       in `action` used to replace the route and get "Unknown action: list". */
    const payload = Object.assign({}, body || {}, { action });
    /* The session token travels in a header, not the body: share links carry a
       token of their own and the two must not collide. */
    const headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    if (token && !(options && options.anonymous)) headers.Authorization = 'Bearer ' + token;
    let res;
    const write = isWrite(action);
    /* The account face spins while a write is open and ticks when it lands. */
    if (write) busy(1);
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
        redirect: 'follow',
      });
    } catch (err) {
      throw CloudError('Cannot reach Yoph Cloud. Check your connection.', 0);
    } finally {
      if (write) busy(-1);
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

  function remember(nextToken, nextUser, nextAdmin) {
    token = nextToken;
    user = nextUser;
    admin = Boolean(nextAdmin);
    localStorage.setItem(K_TOKEN, token);
    localStorage.setItem(K_USER, JSON.stringify(user));
    setCookieToken(token);
  }

  function forget() {
    token = '';
    user = null;
    admin = false;
    localStorage.removeItem(K_TOKEN);
    localStorage.removeItem(K_USER);
    clearCookieToken();
  }

  async function restore() {
    if (!token) return null;
    try {
      const data = await call('auth.session');
      remember(token, data.user, data.admin);
      return user;
    } catch (err) {
      if (err.code === 401) { forget(); return null; }
      /* The session check needs the server. While an admin has the site closed,
         or the device has no connection, the person is still signed in here:
         the token and profile are on this device, and the next pull confirms
         them. Without this every page would bounce to sign-in. */
      if ((outage || !err.code) && user) return user;
      return null;
    }
  }

  async function signIn(username, password) {
    const data = await call('auth.login', { username, password, device: deviceName() }, { anonymous: true });
    remember(data.token, data.user, data.admin);
    return user;
  }

  async function signUp(details) {
    const data = await call('auth.register', Object.assign({ device: deviceName() }, details), { anonymous: true });
    remember(data.token, data.user, data.admin);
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

  function avatarFileId(ref) {
    const match = String(ref || '').match(/^file:(f_[a-z0-9]+)$/i);
    return match ? match[1] : '';
  }

  /* The picture is a file in the account, so every page used to fetch it
     again. The copy kept here is keyed by the file id, which changes when the
     person changes their icon, so a stale face cannot outlive its file. */
  const AVATAR_KEY = 'yoph.avatar.';
  const AVATAR_INDEX = 'yoph.avatar.ids';
  const AVATAR_KEEP = 6;

  function avatarCached(id) {
    try { return localStorage.getItem(AVATAR_KEY + id) || ''; } catch (_) { return ''; }
  }

  function avatarRemember(id, data) {
    if (!id || !data) return;
    try {
      const ids = JSON.parse(localStorage.getItem(AVATAR_INDEX) || '[]')
        .filter(item => item !== id && localStorage.getItem(AVATAR_KEY + item));
      ids.push(id);
      while (ids.length > AVATAR_KEEP) localStorage.removeItem(AVATAR_KEY + ids.shift());
      localStorage.setItem(AVATAR_KEY + id, data);
      localStorage.setItem(AVATAR_INDEX, JSON.stringify(ids));
    } catch (_) { /* full or blocked: the fetch still works */ }
  }

  function avatarImage(ref) {
    if (!ref) return '';
    if (/^data:image\//i.test(String(ref))) return String(ref);
    const id = avatarFileId(ref);
    if (!id) return '';
    const kept = avatarFiles.get(id);
    if (kept) return kept;
    const stored = avatarCached(id);
    if (stored) avatarFiles.set(id, stored);
    return stored;
  }

  function avatar(target, size) {
    const person = target || user || { avatar: { color: '#9aa0a6', emoji: '?' }, displayName: '?' };
    const colour = (person.avatar && person.avatar.color) || '#dd7e6b';
    const emoji = (person.avatar && person.avatar.emoji) || '🙂';
    const ref = person.avatar && person.avatar.image;
    const image = avatarImage(ref);
    const fileId = image ? '' : avatarFileId(ref);
    const px = size || 22;
    return '<span class="avatar' + (image || fileId ? ' has-photo' : '') + '" style="--av:' + esc(colour) + ';width:' + px + 'px;height:' + px
      + 'px;font-size:' + Math.round(px * 0.55) + 'px" title="' + esc(person.displayName || person.username || '')
      + '" aria-hidden="true"><span class="avatar-fallback">' + esc(emoji) + '</span>' + (image || fileId
        /* A picture still being fetched gets a blank pixel, not a missing src:
           an img with no src draws the browser's broken-image mark. */
        ? '<img class="avatar-photo"' + (fileId ? ' data-avatar-file="' + esc(fileId) + '" src="' + BLANK_PIXEL + '"' : ' src="' + esc(image) + '"') + ' alt="" onerror="this.parentNode.classList.remove(\'has-photo\');this.remove()">'
        : '') + '</span>';
  }

  async function hydrateAvatar(image) {
    if (!image || !image.dataset || !image.dataset.avatarFile) return;
    const id = image.dataset.avatarFile;
    delete image.dataset.avatarFile;
    if (!id) return;
    const cached = avatarFiles.get(id) || avatarCached(id);
    if (cached) { avatarFiles.set(id, cached); image.src = cached; return; }
    if (avatarLoading.has(id)) {
      if (!avatarWaiting.has(id)) avatarWaiting.set(id, new Set());
      avatarWaiting.get(id).add(image);
      return;
    }
    avatarLoading.add(id);
    let found = '';
    try {
      const data = await call('files.get', { ids: [id] });
      const hit = (data.files || [])[0];
      if (hit && /^data:image\//i.test(String(hit.content || ''))) {
        found = String(hit.content);
        avatarFiles.set(id, found);
        avatarRemember(id, found);
      }
    } catch (_) { /* fall back to the letter or emoji */ }
    finally { avatarLoading.delete(id); }
    const waiting = avatarWaiting.get(id) || new Set();
    avatarWaiting.delete(id);
    for (const picture of [image, ...waiting]) {
      if (!picture.isConnected) continue;
      if (found) picture.src = found;
      else {
        picture.parentNode.classList.remove('has-photo');
        picture.remove();
      }
    }
  }

  function scanAvatars(root) {
    const scope = root && root.querySelectorAll ? root : document;
    if (scope.querySelectorAll) scope.querySelectorAll('img[data-avatar-file]').forEach(hydrateAvatar);
    if (scope.matches && scope.matches('img[data-avatar-file]')) hydrateAvatar(scope);
  }

  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) scanAvatars(node);
      }));
    });
    const start = () => {
      observer.observe(document.body, { childList: true, subtree: true });
      scanAvatars(document);
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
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
  function writeCache(files, stamp) {
    try {
      const mine = files.filter(file => !file.access || file.access === 'owner');
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        at: Date.now(), endpoint: ENDPOINT, user: user && user.id, stamp: stamp || '', files: mine,
      }));
    } catch (_) {}
  }

  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
  }

  /* A deletion is a fact this device knows even after the row is gone. The
     desktop file explorer used to keep a local copy and upload it again, and
     a plain pull had no way to tell that from a new file. The tombstone keeps
     the path and the text that was deleted: a file that comes back with the
     same text is the old one returning, and it is removed again. A file with
     different text is a real change, so it wins and the tombstone goes. */
  const tombKey = () => 'yoph.tombstones.' + ((user && user.id) || 'anon');
  function loadTombstones() {
    try { return JSON.parse(localStorage.getItem(tombKey()) || '{}') || {}; } catch (_) { return {}; }
  }
  function saveTombstones(map) {
    try { localStorage.setItem(tombKey(), JSON.stringify(map)); } catch (_) {}
  }
  function tombstone(path, content, size) {
    const map = loadTombstones();
    map[path] = { at: Date.now(), content: String(content == null ? '' : content), size: Number(size || 0) };
    saveTombstones(map);
  }

  function appFor(path) {
    const ext = path.toLowerCase().split('.').pop();
    return { yophdoc: 'word', md: 'word', yophpaint: 'paint', yophform: 'yoph-form', yophchat: 'yoph-ai', ics: 'calendar', txt: 'text' }[ext] || '';
  }

  const MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
    bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif', ico: 'image/x-icon',
    tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac',
    flac: 'audio/flac', opus: 'audio/opus', txt: 'text/plain', md: 'text/markdown', json: 'application/json',
    csv: 'text/csv', html: 'text/html', htm: 'text/html', yophdoc: 'text/html', yophpaint: 'application/json',
    yophform: 'application/json', yophchat: 'application/json', ics: 'text/calendar', yophcal: 'application/json',
    yophtime: 'application/json',
  };

  function mimeFor(path) {
    return MIME[String(path || '').toLowerCase().split('.').pop()] || '';
  }

  function binaryName(name, mime) {
    return /^image\//i.test(String(mime || '')) || /^audio\//i.test(String(mime || ''))
      || /^(application\/pdf|application\/octet-stream)$/i.test(String(mime || ''))
      || /\.(png|jpe?g|webp|gif|bmp|svg|avif|ico|tiff?|heic|heif|pdf|mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(String(name || ''));
  }

  function makeAdapter() {
    const meta = new Map();      // path -> { id, rev, access, owner, type }
    const snapshot = new Map();  // path -> content at the last successful sync
    const renameHints = new Map(); // local path -> new path, before the next push
    let live = null;             // the VFS state object
    let syncStamp = '';
    let queue = Promise.resolve();
    /* A pull that started before a write landed must not paint the old tree
       over the new one. Every push bumps this, and refreshInto retries. */
    let writeEpoch = 0;

    function applyFiles(state, files, contents) {
      const before = new Map();
      Object.keys(state.files).forEach(path => before.set(path, state.files[path].c));
      const dirsBefore = (state.dirs || []).slice();
      const localFiles = new Set(Object.keys(state.files));
      const localDirs = new Set(state.dirs || []);
      const oldMeta = new Map(meta);
      const oldSnapshot = new Map(snapshot);
      /* Anything written since the last load is still on its way up, so it wins
         over what the server says. Everything else takes the server's word. */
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
        /* A rename or delete made here must survive a pull that started before
           the push landed. Putting the old path back would make the next push
           create a second file instead of moving the first. */
        const locallyGone = oldSnapshot.has(path) && !(file.type === 'folder' ? localDirs.has(path) : localFiles.has(path));
        if (locallyGone) return;
        if (placed.has(path)) path = beside(path, file);
        placed.set(path, file);
        if (file.type === 'folder' && path !== original) aliases.set(original, path);
      });
      Object.keys(state.files).forEach(path => {
        const local = state.files[path];
        const base = snapshot.get(path);
        /* A path with no base is new on this device. It stays pending even when
           the server happens to use the same path, so a local create is not
           dropped just because another device got there first. */
        if (base === undefined || base !== local.c) pending.set(path, local);
      });

      meta.clear();
      snapshot.clear();
      state.files = {};
      state.dirs = (state.dirs || []).filter(path => path === '/');
      placed.forEach((file, path) => {
        meta.set(path, {
          id: file.id, rev: file.rev, access: file.access, owner: file.owner, type: file.type,
          storage: file.storage || 'supabase', remote: file.storage === 'drive',
          mime: file.mime || mimeFor(path), size: Number(file.size || 0),
          at: Date.parse(file.updatedAt) || 0,
        });
        if (file.type === 'folder') {
          if (!state.dirs.includes(path)) state.dirs.push(path);
          snapshot.set(path, '');
          return;
        }
        const prior = before.get(path);
        const priorMeta = oldMeta.get(path);
        /* Content the poll did not need to fetch (its revision did not move)
           stays as it was, instead of being painted empty. */
        const keepFetched = !contents.has(file.id) && prior !== undefined
          && priorMeta && String(priorMeta.id) === String(file.id)
          && String(priorMeta.rev) === String(file.rev);
        const content = contents.has(file.id) ? contents.get(file.id) : (keepFetched ? prior : '');
        state.files[path] = { c: content, t: Date.parse(file.updatedAt) || Date.now() };
        snapshot.set(path, content);
      });
      /* Keep the old base for a path the server did not place. If the path is
         still here, the server deleted it; if it is gone, the person deleted or
         renamed it and the push still has to send that. */
      oldSnapshot.forEach((content, path) => {
        if (placed.has(path)) return;
        const stillHere = localFiles.has(path) || localDirs.has(path);
        if (stillHere) {
          /* The server deleted it, so the local tree follows. The tombstone
             keeps a desktop copy from bringing the same file back on its next
             push, and forgetting the base keeps this pull from looking like a
             local delete. */
          const old = oldMeta.get(path);
          if (old && old.type !== 'folder') tombstone(path, content, old.size);
          snapshot.delete(path);
          meta.delete(path);
          return;
        }
        snapshot.set(path, content);
        if (oldMeta.has(path)) meta.set(path, oldMeta.get(path));
      });
      /* New folders have no server row yet; keep them so their files can go up. */
      localDirs.forEach(path => {
        if (path !== '/' && !state.dirs.includes(path) && !oldSnapshot.has(path)) state.dirs.push(path);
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
      syncStamp = String(cached.stamp || '');
      lastSync = cached.at ? new Date(cached.at).toISOString() : '';
      return state;
    }

    /* Reads never touch the sync dial: the spinner belongs to writes. */
    async function refreshInto(state, attempt = 0) {
      const epoch = writeEpoch;
      try {
        /* A tree this page already holds only needs the metadata: the text of
           a file comes down when its revision changes. That turns a poll from
           the whole account into a few kilobytes. */
        const haveTree = Boolean(syncStamp) && meta.size > 0;
        const known = new Map();
        if (haveTree) meta.forEach(info => known.set(String(info.id), String(info.rev)));
        const changedOnServer = file => !haveTree || known.get(String(file.id)) !== String(file.rev);
        /* One call brings the tree and, on a first load, the small files' text.
           A backend that predates that answers without content, and the rest
           is fetched below. */
        const list = await call('files.list', { content: !haveTree, stamp: syncStamp });
        if (list.noChanges) {
          lastSync = list.serverTime || lastSync;
          synced = true;
          return false;
        }
        let files = list.files || [];
        const contents = new Map();
        files.forEach(file => {
          if (file.type !== 'folder' && typeof file.content === 'string') {
            contents.set(file.id, file.content);
            if (/^data:image\//i.test(file.content)) avatarFiles.set(String(file.id), file.content);
          }
        });
        /* A deleted file that the desktop app uploads again is still deleted.
           Only an exact-text return counts; anything the person edited is a
           newer change and is kept. */
        const tombs = loadTombstones();
        const resurrected = [];
        const kept = files.filter(file => {
          if (file.type === 'folder' || !file.path || !tombs[file.path]) return true;
          const known = contents.has(file.id) ? contents.get(file.id) : (typeof file.content === 'string' ? file.content : null);
          if (known == null) {
            const size = Number(tombs[file.path].size || 0);
            const seenAt = Date.parse(file.updatedAt) || 0;
            if (Number(file.size || 0) === size && seenAt <= Number(tombs[file.path].at || 0)) {
              resurrected.push(file);
              return false;
            }
            delete tombs[file.path];
            saveTombstones(tombs);
            return true;
          }
          /* Exact text means the same file came back, however late the
             other device uploaded it. Only a different body is a new edit. */
          if (String(known) === String(tombs[file.path].content)) {
            resurrected.push(file);
            contents.delete(file.id);
            return false;
          }
          delete tombs[file.path];
          saveTombstones(tombs);
          return true;
        });
        for (const file of resurrected) {
          call('files.delete', { ids: [file.id] }).catch(() => { /* the next pull retries */ });
        }
        files = kept;
        /* Drive-backed pictures, PDFs and audio stay lazy: they can be large,
           and a page only pays for one when it is shown. Remote text is small
           enough to bring in with the rest of the tree. */
        const lazy = file => file.type !== 'folder' && file.storage === 'drive'
          && binaryName(file.name, file.mime);
        const wanted = files.filter(f => f.type !== 'folder' && !contents.has(f.id)
          && !lazy(f) && changedOnServer(f));
        const ids = wanted.map(f => f.id);
        for (let i = 0; i < ids.length; i += 30) {
          const got = await call('files.get', { ids: ids.slice(i, i + 30) });
          (got.files || []).forEach(file => contents.set(file.id, file.content));
        }
        /* A file whose content did not come back — deleted mid-flight, or a
           grant pulled away — must not be painted as empty. An empty calendar
           looks like one someone cleared, and the store saves it back. */
        const missing = wanted.filter(f => !contents.has(f.id)).map(f => f.id);
        if (missing.length) throw new Error('No content came back for ' + missing.length + ' file(s)');
        /* A write landed while this pull was in flight: its answer is newer
           than the one on the way, so read again instead of repainting stale
           text over the edit. */
        if (epoch !== writeEpoch) {
          if (attempt < 2) return refreshInto(state, attempt + 1);
          return false;
        }
        const changed = applyFiles(state, files, contents);
        syncStamp = String(list.stamp || syncStamp || '');
        lastSync = list.serverTime || '';
        synced = true;
        /* The cache keeps the text this page holds, including the files the
           poll did not need to fetch. */
        const textById = new Map();
        meta.forEach((info, path) => {
          const entry = state.files[path];
          textById.set(String(info.id), entry ? entry.c : '');
        });
        writeCache(files.map(file => Object.assign({}, file, {
          content: contents.has(file.id) ? contents.get(file.id) : (textById.get(String(file.id)) || ''),
        })), syncStamp);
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

    function conflictPathFor(path) {
      const at = path.lastIndexOf('/');
      const dir = at > 0 ? path.slice(0, at) : '';
      const name = path.slice(at + 1);
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      const taken = candidate => live && (live.files[candidate] || (live.dirs || []).includes(candidate)) || meta.has(candidate);
      let candidate = `${dir}/${stem} (conflict)${ext}`;
      let n = 2;
      while (taken(candidate)) candidate = `${dir}/${stem} (conflict ${n++})${ext}`;
      return candidate;
    }

    async function push(state) {
      const now = new Map();
      Object.keys(state.files).forEach(path => now.set(path, state.files[path].c));

      /* A rename hint from VFS is stronger than matching old and new text: it
         keeps the same file row even when an autosave changed the body. */
      const hinted = [];
      renameHints.forEach((to, from) => {
        if (snapshot.has(from) && now.has(to) && !now.has(from)) hinted.push({ from, to });
        else renameHints.delete(from);
      });
      const hintedFrom = new Set(hinted.map(move => move.from));
      const hintedTo = new Set(hinted.map(move => move.to));

      const removed = [...snapshot.keys()].filter(path => !now.has(path) && meta.has(path)
        && meta.get(path).type !== 'folder' && !hintedFrom.has(path));
      const added = [...now.keys()].filter(path => !snapshot.has(path) && !hintedTo.has(path));
      const changed = [...now.keys()].filter(path => snapshot.has(path) && snapshot.get(path) !== now.get(path));
      const folders = (state.dirs || []).filter(path => path !== '/' && !meta.has(path));

      /* A removed path whose content reappears elsewhere is also a rename: keeping
         the file id is what lets links and grants survive it. */
      const renames = hinted.slice();
      const taken = new Set(hintedTo);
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
            renameHints.delete(move.from);
            const tombs = loadTombstones();
            if (tombs[move.to]) { delete tombs[move.to]; saveTombstones(tombs); }
            continue;
          } catch (err) { /* fall back to create plus delete */ }
        }
        renameHints.delete(move.from);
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
          mime: mimeFor(path),
          content: now.get(path),
        });
        paths.push(path);
      }

      /* A file this device wrote after a delete is a new fact, even when its
         text matches the deleted copy. Drop the tombstone so a later pull
         does not remove it again. */
      if (paths.length) {
        const tombs = loadTombstones();
        let dirty = false;
        for (const path of paths) if (tombs[path]) { delete tombs[path]; dirty = true; }
        if (dirty) saveTombstones(tombs);
      }

      const applyPutResult = async (result, batchPaths) => {
        /* The server answers in the order it was asked, so index i is batchPaths[i]. */
        for (let i = 0; i < (result.files || []).length; i++) {
          const item = result.files[i];
          const path = batchPaths[i];
          if (!path) continue;
          if (item.conflict) {
            /* Both sides changed. Keep the server's text at the original path
               and put this device's text beside it, instead of silently
               overwriting work that has not been seen here yet. */
            const localText = now.get(path) || '';
            try {
              const got = await call('files.get', { ids: [item.id] });
              const remote = (got.files || []).find(file => String(file.id) === String(item.id));
              const remoteText = remote ? String(remote.content || '') : '';
              if (remoteText === localText) {
                const record = meta.get(path) || { id: item.id, access: 'owner', type: 'file' };
                meta.set(path, Object.assign(record, { id: item.id, rev: item.conflict.rev }));
                snapshot.set(path, localText);
                continue;
              }
              /* Latest change wins. If this device touched the file after the
                 server's copy was written, send it again on top of the current
                 revision instead of parking it beside the file. */
              const localAt = (live && live.files[path] && Number(live.files[path].t)) || 0;
              const remoteAt = Date.parse(remote && remote.updatedAt) || 0;
              if (localAt && remoteAt && localAt > remoteAt) {
                const retry = await call('files.put', { files: [{
                  id: item.id,
                  baseRev: item.conflict.rev,
                  name: path.split('/').pop(),
                  parentId: await folderIdFor(parentPath(path)),
                  app: appFor(path),
                  mime: mimeFor(path),
                  content: localText,
                }] });
                const saved = (retry.files || [])[0];
                if (saved && !saved.error && !saved.conflict) {
                  const record = meta.get(path) || { id: item.id, access: 'owner', type: 'file' };
                  meta.set(path, Object.assign(record, {
                    id: item.id, rev: saved.rev, storage: saved.storage || 'supabase', remote: saved.storage === 'drive',
                  }));
                  snapshot.set(path, localText);
                  if (live && live.files[path]) live.files[path] = { c: localText, t: Date.now() };
                  continue;
                }
              }
              const conflictPath = conflictPathFor(path);
              const made = await call('files.put', { files: [{
                name: conflictPath.split('/').pop(),
                parentId: await folderIdFor(parentPath(conflictPath)),
                app: appFor(conflictPath),
                mime: mimeFor(conflictPath),
                content: localText,
              }] });
              const created = (made.files || [])[0];
              if (live && live.files[path]) live.files[path] = { c: remoteText, t: Date.now() };
              now.set(path, remoteText);
              snapshot.set(path, remoteText);
              const record = meta.get(path) || { id: item.id, access: 'owner', type: 'file' };
              meta.set(path, Object.assign(record, { id: item.id, rev: item.conflict.rev }));
              if (created && !created.error && !created.conflict) {
                meta.set(conflictPath, { id: created.id, rev: created.rev, access: 'owner', owner: user, type: 'file' });
                snapshot.set(conflictPath, localText);
                now.set(conflictPath, localText);
                if (live) live.files[conflictPath] = { c: localText, t: Date.now() };
                document.dispatchEvent(new CustomEvent('cloud-conflict', { detail: { path, conflictPath } }));
                if (typeof UI !== 'undefined' && UI.toast) {
                  UI.toast('Someone else edited that file. Your version is in ' + conflictPath.split('/').pop() + '.');
                }
              }
            } catch (err) { /* the next push retries */ }
            continue;
          }
          if (item.error) {
            /* The row this device knew is gone. A local edit made after that
               delete is the newer fact, so recreate it instead of retrying an
               update against a row that will never come back. */
            if (/gone|not found/i.test(String(item.error))) {
              try {
                const made = await call('files.put', { files: [{
                  name: path.split('/').pop(),
                  parentId: await folderIdFor(parentPath(path)),
                  app: appFor(path),
                  mime: mimeFor(path),
                  content: now.get(path) || '',
                }] });
                const created = (made.files || [])[0];
                if (created && !created.error && !created.conflict) {
                  meta.set(path, {
                    id: created.id, rev: created.rev, access: 'owner', owner: user, type: 'file',
                    storage: created.storage || 'supabase', remote: created.storage === 'drive',
                    mime: mimeFor(path), size: String(now.get(path) || '').length, at: Date.now(),
                  });
                  snapshot.set(path, now.get(path) || '');
                  if (live && live.files[path]) live.files[path] = { c: now.get(path) || '', t: Date.now() };
                }
              } catch (err) { /* the next push retries */ }
            }
            continue;
          }
          const record = meta.get(path) || { id: item.id, access: 'owner', type: 'file' };
          meta.set(path, Object.assign(record, { id: item.id, rev: item.rev, storage: item.storage || 'supabase', remote: item.storage === 'drive', at: Date.now() }));
          snapshot.set(path, now.get(path) || '');
        }
      };

      /* A single request has a body cap. A batch of large pictures would go
         over it, so send small groups and keep each one under the edge limit. */
      let batch = [], batchPaths = [], batchBytes = 0;
      for (let i = 0; i < payload.length; i++) {
        const size = JSON.stringify(payload[i]).length + 64;
        if (batch.length && batchBytes + size > 12 * 1024 * 1024) {
          await applyPutResult(await call('files.put', { files: batch }), batchPaths);
          batch = []; batchPaths = []; batchBytes = 0;
        }
        batch.push(payload[i]);
        batchPaths.push(paths[i]);
        batchBytes += size;
      }
      if (batch.length) await applyPutResult(await call('files.put', { files: batch }), batchPaths);

      const renamedAway = new Set(renames.map(move => move.from));
      for (const path of removed) {
        const record = meta.get(path);
        if (!record) { snapshot.delete(path); continue; }
        try {
          /* Deleting someone else's file from your list means giving up the
             share, not deleting their file. */
          if (record.access === 'owner') {
            /* A delete that is older than the server's own last write loses:
               the other device edited the file after this one removed it. */
            const tomb = loadTombstones()[path];
            if (tomb && Number(record.at || 0) > Number(tomb.at || 0)) {
              const map = loadTombstones();
              delete map[path];
              saveTombstones(map);
              meta.delete(path);
              snapshot.delete(path);
              continue;
            }
            if (!renamedAway.has(path)) tombstone(path, snapshot.get(path) || '', record.size);
            await call('files.delete', { ids: [record.id] });
          } else await call('shares.leave', { fileId: record.id });
          meta.delete(path);
          snapshot.delete(path);
        } catch (err) { /* keep it so the next push retries */ }
      }

      const goneFolders = [...meta.keys()].filter(path => meta.get(path).type === 'folder'
        && path !== '/' && !(state.dirs || []).includes(path)
        && ![...meta.keys()].some(child => child.startsWith(path + '/')));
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
        content: record.remote ? '' : (now.get(path) ?? snapshot.get(path) ?? ''), updatedAt: new Date().toISOString(),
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
      /* While an admin has the site closed nothing goes out: the work is safe
         in the page and in the local cache, and the next resume sends it. */
      if (outage) {
        if (typeof UI !== 'undefined' && UI.dirty && pendingPaths(state, false).length) UI.dirty.mark('cloud');
        return;
      }
      live = state;
      /* A write says which path it touched and whether the page wrote it. A
         flush with no such hint (a poll's catch-up, a retry) leaves the marks
         alone, so a seeded file keeps its quiet status across attempts. */
      if (options && options.path) {
        if (options.quiet) quiet.add(options.path); else quiet.delete(options.path);
      }
      if (options && options.from && options.path && options.from !== options.path) {
        renameHints.set(options.from, options.path);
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
      queue = queue.then(() => { writeEpoch += 1; return push(state); })
        .then(() => {
          writeEpoch += 1; pushFailed = false; unreachable = 0;
          clearTimeout(retryTimer); retryTimer = 0;
        })
        .catch(err => {
          writeEpoch += 1;
          pushFailed = true;
          if (mine && typeof UI !== 'undefined' && UI.toast) UI.toast(err.message || 'Cloud sync failed.');
          /* A failed push would otherwise wait for the next edit, which may be
             never. Try again on its own until it lands — but slowly when there
             is no connection at all, or the retry becomes the outage. */
          if (!err.code) unreachable += 1;
          if (!retryTimer && live && !outage) {
            const wait = !err.code
              ? Math.min(3000 * Math.pow(2, Math.min(unreachable, 4)), 60000)
              : 3000;
            retryTimer = setTimeout(() => { retryTimer = 0; if (live && !outage) flush(live); }, wait);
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
      if (outage || syncing) return;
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
      if (outage || !live || syncing) return;
      syncing = true;
      try {
        const changed = await refreshInto(live);
        unreachable = 0;
        if (changed) document.dispatchEvent(new CustomEvent('cloud-changed'));
      } catch (err) {
        if (err.code === 401) { location.replace('signin.html'); return; }
        /* No answer at all is not the same as a refused one: back off instead
           of asking again on the same beat. */
        if (!err.code) unreachable += 1;
      } finally {
        syncing = false;
        /* Anything held back while the account was silent can go now. */
        if (!outage && synced && live && pendingWork(live)) flush(live);
      }
    }

    function pollDelay() {
      return Math.min(POLL_BASE * Math.pow(2, Math.max(0, unreachable - 1)), POLL_MAX);
    }

    function stopPolling() {
      clearTimeout(pollTimer);
      pollTimer = 0;
    }

    function startPolling() {
      if (pollTimer || outage) return;
      pollTimer = setTimeout(tick, POLL_BASE);
    }

    async function tick() {
      pollTimer = 0;
      if (outage) return;
      await pull();
      if (!pollTimer && !outage) pollTimer = setTimeout(tick, pollDelay());
    }

    /* Back from an outage or a lost connection: ask at once, then settle back
       into the normal beat. */
    function resume() {
      unreachable = 0;
      startPolling();
      if (live && synced && pendingWork(live)) flush(live);
    }

    return {
      load,
    refresh: refreshPublic,
      flush,
      pull,
      sync,
      startPolling,
      stopPolling,
      resume,
      state: () => live,
      get pushFailed() { return pushFailed; },
      meta: path => meta.get(path) || null,
      snapshotOf: path => snapshot.get(path),
      /* Content arrived from the server (a Drive fetch); it is not an edit. */
      inject(path, content) { snapshot.set(path, content); },
    };
  }

  function getAdapter() {
    if (!adapter) adapter = makeAdapter();
    return adapter;
  }

  /* A closed site sends the page to the status page, which shows the reason, and
     clears the cached answer first so a reload cannot bounce straight back here. */
  function goOffline(data) {
    outage = {
      message: String(data && data.message || ''),
      until: String(data && data.until || ''),
    };
    getAdapter().stopPolling();
    try { sessionStorage.removeItem('yoph.status'); } catch (_) { /* storage is optional */ }
    /* The status page draws the reason from here before its first request
       comes back, so the message is never a blank moment. */
    try {
      sessionStorage.setItem('yoph.outage', JSON.stringify({
        message: outage.message, until: outage.until, at: Date.now(),
      }));
    } catch (_) { /* storage is optional */ }
    /* A tool that has already painted must not flash under the notice. */
    if (document.documentElement) document.documentElement.style.visibility = 'hidden';
    location.replace('status.html');
  }

  /* The pages that stay reachable while the doors are closed: the status page
     itself, sign-in, and the admin page that can open them again. */
  function exemptPage() {
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return file === 'status.html' || file === 'admin.html'
      || file === 'signin.html' || file === 'signup.html';
  }

  /* The door answer comes from `health`, which the page calls anyway: it
     starts the sweep and says whether the site is closed. One answer serves the
     gate and boot, so opening a page still costs three calls. */
  async function door() {
    const now = Date.now();
    if (doorCache && now - doorCache.at < DOOR_CACHE_MS) return doorCache.data;
    const data = await call('health', {}, { anonymous: true });
    doorCache = { at: now, data };
    return data;
  }

  /* Runs before a tool boots: a closed site shows the notice instead of the
     tool, and nothing else is drawn. */
  async function checkStatus() {
    if (exemptPage()) return false;
    let data = null;
    try {
      const cached = JSON.parse(sessionStorage.getItem('yoph.status') || 'null');
      if (cached && Date.now() - cached.at < 60000) data = cached.data;
    } catch (_) { /* storage is optional */ }
    if (!data) {
      try { data = await door(); } catch (_) { return false; }
      try { sessionStorage.setItem('yoph.status', JSON.stringify({ at: Date.now(), data })); } catch (_) { /* ignore */ }
    }
    if (data && data.offline) {
      goOffline(data);
      return true;
    }
    return false;
  }

  /* Yophuim writes the account session into this origin when someone signs in
     or out. A page that is already open reloads into the new session; one with
     an unsaved edit waits until the reader is ready. */
  window.addEventListener('yoph:session', event => {
    const next = String(event && event.detail && event.detail.token || '');
    if (next === String(token || '')) return;
    if (typeof UI !== 'undefined' && UI.dirty && UI.dirty.is()) return;
    location.reload();
  });

  return {
    get user() { return user; },
    get signedIn() { return Boolean(token && user); },
    get offline() { return Boolean(outage); },
    get outage() { return outage ? Object.assign({}, outage) : null; },
    get isAdmin() { return Boolean(admin); },
    get hasToken() { return Boolean(token); },
    get pushFailed() { return adapter ? Boolean(adapter.pushFailed) : false; },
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
    avatarImage,
    avatarFileId,
    scanAvatars,
    nameOf,
    call,
    onBusy,
    get busy() { return busyCount; },
    clearCache,
    checkStatus,
    stopPolling() { getAdapter().stopPolling(); },
    resume() { getAdapter().resume(); },
    adapter: getAdapter,
    async boot() {
      try {
        /* One call per page load: it tells the server the site is alive, gives
           it the chance to shelf accounts nobody has opened, and carries the
           outage state. It runs beside the session check rather than in front
           of it, and a closed site turns into the notice before anything is
           painted. */
        const hello = door().catch(() => null);
        const person = await restore();
        const state = await hello;
        if (state && state.offline && !exemptPage()) { goOffline(state); return null; }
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
      remember(token, data.user, admin);
      return data.user;
    },
    async updateCredentials(patch) {
      const data = await call('account.credentials', patch);
      remember(token, data.user, admin);
      return data.user;
    },
    deleteAccount(password) { return call('account.delete', { password }); },
    getSettings() { return call('settings.get'); },
    saveSettings(settings) { return call('settings.set', { settings }); },
    status() { return call('status.get'); },
    adminStatus() { return call('admin.status.get'); },
    saveStatus(offline, message, until) { return call('admin.status.save', { offline, message, until }); },
    adminUsers() { return call('admin.users'); },
    adminDeleteAccount(userId, message) { return call('admin.account.delete', { userId, message }); },
    adminFiles(userId) { return call('admin.files', { userId }); },
    adminFile(fileId) { return call('admin.file', { fileId }); },
    adminChats(userId) { return call('admin.chats', { userId }); },
    adminChat(fileId) { return call('admin.chat', { fileId }); },
    adminAdmins() { return call('admin.admins'); },
    addAdmin(details) { return call('admin.admins.add', details); },
    removeAdmin(userId) { return call('admin.admins.remove', { userId }); },
    adminPopup() { return call('admin.popup.get'); },
    savePopup(popup) { return call('admin.popup.save', popup); },
    deletePopup() { return call('admin.popup.delete'); },
    currentPopup() { return call('popup.current'); },
    dismissPopup(id) { return call('popup.dismiss', { id }); },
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
