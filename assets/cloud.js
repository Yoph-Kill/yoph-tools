/* Yoph Cloud — the browser half of server/yoph-cloud.gs.
 *
 * Holds the session token, talks to the Apps Script web app, and gives VFS an
 * adapter so every existing app keeps its synchronous file API while the data
 * lives in the sheet.
 */
const Cloud = (() => {
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbyOEyA7yvSVNI0EkejdQEbt7PZKxI1CQjZp6kw-08bxvhl6X1tkQxlj2BCi6ILY2UP9/exec';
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

  function CloudError(message, code) {
    const err = new Error(message);
    err.code = code || 0;
    return err;
  }

  async function call(action, body, options) {
    const payload = Object.assign({ action }, body || {});
    if (token && !(options && options.anonymous)) payload.token = token;
    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
      });
    } catch (err) {
      throw CloudError('Cannot reach Yoph Cloud. Check your connection.', 0);
    }
    if (!res.ok) throw CloudError('Yoph Cloud answered ' + res.status + '.', res.status);
    let data;
    try { data = await res.json(); } catch (err) { throw CloudError('Yoph Cloud sent something unreadable.', res.status); }
    if (data && data.error) {
      if (data.error.code === 401) forget();
      throw CloudError(data.error.message, data.error.code);
    }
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

  function avatar(target, size) {
    const person = target || user || { avatar: { color: '#9aa0a6', emoji: '?' }, displayName: '?' };
    const colour = (person.avatar && person.avatar.color) || '#dd7e6b';
    const emoji = (person.avatar && person.avatar.emoji) || '🙂';
    const px = size || 22;
    return '<span class="avatar" style="--av:' + UI.esc(colour) + ';width:' + px + 'px;height:' + px
      + 'px;font-size:' + Math.round(px * 0.55) + 'px" title="' + UI.esc(person.displayName || person.username || '')
      + '" aria-hidden="true">' + UI.esc(emoji) + '</span>';
  }

  function nameOf(person) {
    return (person && (person.displayName || person.username)) || 'Someone';
  }

  function parentPath(path) {
    const at = path.lastIndexOf('/');
    return at <= 0 ? '/' : path.slice(0, at);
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

    async function loadAll() {
      const state = { files: {}, dirs: ['/'] };
      const list = await call('files.list');
      const files = list.files || [];
      lastSync = list.serverTime || '';
      const contents = new Map();
      const ids = files.filter(f => f.type !== 'folder').map(f => f.id);
      for (let i = 0; i < ids.length; i += 30) {
        const got = await call('files.get', { ids: ids.slice(i, i + 30) });
        (got.files || []).forEach(file => contents.set(file.id, file));
      }
      /* Build paths from the folder tree rather than trusting the cached path
         column: a rename updates the name first, and the cached path can lag. */
      const byId = new Map(files.map(file => [file.id, file]));
      const pathOf = file => {
        const parts = [];
        let cursor = file;
        let guard = 0;
        while (cursor && guard++ < 40) { parts.unshift(cursor.name); cursor = byId.get(cursor.parentId); }
        return '/' + parts.join('/');
      };
      files.forEach(file => {
        const path = pathOf(file);
        meta.set(path, { id: file.id, rev: file.rev, access: file.access, owner: file.owner, type: file.type });
        if (file.type === 'folder') {
          if (!state.dirs.includes(path)) state.dirs.push(path);
          snapshot.set(path, '');
          return;
        }
        const hit = contents.get(file.id);
        const content = hit ? hit.content : '';
        state.files[path] = { c: content, t: Date.parse(file.updatedAt) || Date.now() };
        snapshot.set(path, content);
      });
      for (const name of SYSTEM_FOLDERS) {
        const path = '/' + name;
        if (meta.has(path)) { if (!state.dirs.includes(path)) state.dirs.push(path); continue; }
        try {
          const made = await call('files.mkdir', { name });
          meta.set(path, { id: made.file.id, rev: 1, access: 'owner', owner: user, type: 'folder' });
          state.dirs.push(path);
          snapshot.set(path, '');
        } catch (err) { /* a folder that cannot be made is not fatal */ }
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

    function pathForId(id) {
      for (const [path, record] of meta.entries()) if (record.id === id) return path;
      return '';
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
      const fresh = added.filter(path => !taken.has(path));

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
            if (window.UI && UI.toast) UI.toast('Someone else edited that file; your version was saved on top.');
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
        if (!record || record.access !== 'owner') { snapshot.delete(path); continue; }
        try {
          await call('files.delete', { ids: [record.id] });
          meta.delete(path);
          snapshot.delete(path);
        } catch (err) { /* keep it so the next push retries */ }
      }

      const goneFolders = [...meta.keys()].filter(path => meta.get(path).type === 'folder'
        && path !== '/' && !(state.dirs || []).includes(path));
      for (const path of goneFolders) {
        const record = meta.get(path);
        if (!record || record.access !== 'owner') continue;
        try { await call('files.delete', { ids: [record.id] }); meta.delete(path); } catch (err) { /* retry later */ }
      }
    }

    async function flush(state) {
      live = state;
      queue = queue.then(() => push(state)).catch(err => {
        if (window.UI && UI.toast) UI.toast(err.message || 'Cloud sync failed.');
      });
      return queue;
    }

    async function pull() {
      if (!live || syncing) return;
      syncing = true;
      try {
        const list = await call('files.list', lastSync ? { since: lastSync } : {});
        lastSync = list.serverTime || lastSync;
        const incoming = (list.files || []).filter(file => file.type !== 'folder');
        if (!incoming.length) return;
        const got = await call('files.get', { ids: incoming.map(file => file.id) });
        let changed = false;
        (got.files || []).forEach(file => {
          const path = pathForId(file.id);
          if (!path) return;
          const record = meta.get(path) || {};
          if (record.rev === file.rev) return;
          meta.set(path, Object.assign(record, { rev: file.rev }));
          if (snapshot.get(path) === file.content) return;
          snapshot.set(path, file.content);
          if (live.files[path]) live.files[path] = { c: file.content, t: Date.now() };
          changed = true;
        });
        if (changed) document.dispatchEvent(new CustomEvent('cloud-changed'));
      } catch (err) {
        if (err.code === 401) location.replace('signin.html');
      } finally {
        syncing = false;
      }
    }

    function startPolling() {
      if (pollTimer) return;
      pollTimer = setInterval(pull, 12000);
    }

    return {
      load: loadAll,
      flush,
      pull,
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
    restore,
    signIn,
    signUp,
    signOut,
    requireAuth,
    nextUrl,
    avatar,
    nameOf,
    call,
    adapter: getAdapter,
    async boot() {
      const person = await restore();
      if (!person) return null;
      VFS.setAdapter(getAdapter());
      getAdapter().startPolling();
      return person;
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
    acceptShare(shareToken) { return call('shares.accept', { token: shareToken }); },
    leaveShare(fileId) { return call('shares.leave', { fileId }); },
    peekShare(shareToken) { return call('shares.peek', { token: shareToken }, { anonymous: true }); },
    aiStart(chatId, prompt, model) { return call('ai.start', { chatId, prompt, model }); },
    aiPoll(runId, cursor) { return call('ai.poll', { runId, cursor }); },
  };
})();
