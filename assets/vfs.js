/* Yoph VFS — a virtual file system that lives entirely in cookies.
 *
 * The whole tree is serialised to JSON, gzipped (when the browser supports
 * CompressionStream) and split across numbered cookies, because a single
 * cookie cannot hold more than ~4 KB.
 */
const VFS = (() => {
  const CHUNK = 3300;
  const MAX_CHUNKS = 48;              // ~158 KB of base64 payload
  const OPTS = 'path=/; max-age=31536000; SameSite=Lax';
  const K_COUNT = 'yfsn';
  const K_VER = 'yfsv';
  const K_CHUNK = i => 'yfs' + i;
  const MARK_GZ = 'G';   // single-char prefix: gzip payload
  const MARK_RAW = 'R';  // single-char prefix: plain base64

  let state = null;                   // { files: { path: { c, t } }, dirs: [paths] }
  let listeners = [];
  let available = true;
  let adapter = null;                 // a cloud store, when one is signed in

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function getCookie(name) {
    const hit = document.cookie.split('; ').find(c => c.startsWith(name + '='));
    return hit ? hit.slice(name.length + 1) : null;
  }
  function setCookie(name, value) {
    document.cookie = `${name}=${value}; ${OPTS}`;
    return getCookie(name) === value;
  }
  function delCookie(name) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
  }

  function b64encode(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(out);
  }
  function b64decode(str) {
    const bin = atob(str);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function pack(text) {
    const raw = enc.encode(text);
    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('gzip');
        const stream = new Blob([raw]).stream().pipeThrough(cs);
        const buf = new Uint8Array(await new Response(stream).arrayBuffer());
        if (buf.length < raw.length) return MARK_GZ + b64encode(buf);
      } catch (_) { /* fall through */ }
    }
    return MARK_RAW + b64encode(raw);
  }

  async function unpack(payload) {
    const mark = payload.slice(0, 1);
    const body = b64decode(payload.slice(1));
    if (mark === MARK_GZ && typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([body]).stream().pipeThrough(ds);
      return dec.decode(await new Response(stream).arrayBuffer());
    }
    return dec.decode(body);
  }

  function empty() { return { files: {}, dirs: ['/', '/documents', '/data'] }; }

  function contentBytes(text) {
    const raw = String(text == null ? '' : text);
    const data = raw.match(/^data:[^;,]*;base64,([\s\S]*)$/i);
    if (data) {
      const body = data[1].replace(/\s+/g, '');
      const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
      return Math.max(0, Math.floor(body.length * 3 / 4) - padding);
    }
    return enc.encode(raw).length;
  }

  function sizeAt(path) {
    const record = adapter && adapter.meta ? adapter.meta(path) : null;
    if (record && record.size) return Number(record.size);
    return state.files[path] ? contentBytes(state.files[path].c) : 0;
  }

  function normalise(path) {
    if (!path) return '/';
    let p = path.startsWith('/') ? path : '/' + path;
    p = p.replace(/\/{2,}/g, '/');
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return p;
  }

  /* options.quiet marks a write the page made for itself (a seeded default, a
     cleanup) rather than one a person made. The cloud layer uses it so a page
     that is still filling itself in never asks before it goes. */
  /* A file shared with you as view-only cannot be written, renamed or
     deleted: the server would refuse, so refuse here first and let the page
     say so in its own words. */
  function canWrite(path) {
    if (!adapter || typeof adapter.meta !== 'function') return true;
    const record = adapter.meta(normalise(path));
    return !record || !record.access || record.access === 'owner' || record.access === 'edit';
  }

  function guardWrite(path) {
    if (canWrite(path)) return;
    const err = new Error('This file is read only.');
    err.code = 'readonly';
    throw err;
  }

  async function flush(options) {
    if (adapter) { await adapter.flush(state, options); emit(); return; }
    const payload = await pack(JSON.stringify(state));
    const chunks = [];
    for (let i = 0; i < payload.length; i += CHUNK) chunks.push(payload.slice(i, i + CHUNK));
    if (chunks.length > MAX_CHUNKS) throw new Error('Storage full: the tree needs ' + chunks.length + ' cookies, limit is ' + MAX_CHUNKS);

    const previous = Number(getCookie(K_COUNT) || 0);
    for (let i = 0; i < chunks.length; i++) {
      if (!setCookie(K_CHUNK(i), chunks[i])) { available = false; throw new Error('Cookies are blocked in this browser'); }
    }
    for (let i = chunks.length; i < previous; i++) delCookie(K_CHUNK(i));
    setCookie(K_COUNT, String(chunks.length));
    setCookie(K_VER, '1');
    emit();
  }

  function emit() { listeners.forEach(fn => { try { fn(state); } catch (_) {} }); }

  async function load() {
    const count = Number(getCookie(K_COUNT) || 0);
    if (!count) return false;
    let payload = '';
    for (let i = 0; i < count; i++) {
      const part = getCookie(K_CHUNK(i));
      if (part == null) return false;
      payload += part;
    }
    try {
      state = JSON.parse(await unpack(payload));
      if (!state.files) state.files = {};
      if (!state.dirs) state.dirs = ['/'];
      return true;
    } catch (_) { return false; }
  }

  async function seedFrom(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('seed ' + res.status);
    const seed = await res.json();
    state = empty();
    const now = Date.now();
    for (const [path, content] of Object.entries(seed.files)) {
      state.files[normalise(path)] = { c: content, t: now };
    }
    for (const d of seed.dirs || []) if (!state.dirs.includes(normalise(d))) state.dirs.push(normalise(d));
    await flush({ quiet: true });
    return state;
  }

  /** The flush hint for a write: which path moved, and who moved it. */
  function why(options, path) {
    const hint = { path: path, quiet: Boolean(options && options.quiet) };
    if (options && options.from) hint.from = options.from;
    return hint;
  }

  function parentOf(path) {
    const i = path.lastIndexOf('/');
    return i <= 0 ? '/' : path.slice(0, i);
  }

  function children(dir) {
    const d = normalise(dir);
    const prefix = d === '/' ? '/' : d + '/';
    const out = [];
    const seen = new Set();
    for (const path of Object.keys(state.files)) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length);
      const cut = rest.indexOf('/');
      if (cut === -1) {
        out.push({ name: rest, path, dir: false, size: sizeAt(path), mtime: state.files[path].t });
      } else {
        const name = rest.slice(0, cut);
        if (!seen.has(name)) { seen.add(name); out.push({ name, path: prefix + name, dir: true, size: 0, mtime: 0 }); }
      }
    }
    for (const dirPath of state.dirs) {
      if (dirPath === d) continue;
      if (parentOf(dirPath) !== d) continue;
      const name = dirPath.split('/').pop();
      if (!seen.has(name)) { seen.add(name); out.push({ name, path: dirPath, dir: true, size: 0, mtime: 0 }); }
    }
    return out.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
  }

  function usage() {
    let bytes = 0;
    const count = Number(getCookie(K_COUNT) || 0);
    for (let i = 0; i < count; i++) bytes += (getCookie(K_CHUNK(i)) || '').length;
    return {
      bytes,
      chunks: count,
      limit: MAX_CHUNKS * CHUNK,
      files: state ? Object.keys(state.files).length : 0,
      cookies: document.cookie ? document.cookie.split('; ').filter(c => c.startsWith('yfs')).length : 0,
    };
  }

  return {
    get available() { return available; },
    get ready() { return state !== null; },
    async init(seedUrl) {
      if (state) return state;
      /* An account boot may still be in flight; waiting here is what keeps the
         local copy from becoming the tree for the whole session. */
      if (typeof Cloud !== 'undefined' && Cloud.booted && Cloud.hasToken) {
        try { await Cloud.booted; } catch (_) { /* carry on locally */ }
      }
      if (state) return state;
      if (adapter) { state = await adapter.load(); emit(); return state; }
      if (await load()) return state;
      return seedFrom(seedUrl);
    },
    /** Point the tree at a remote store instead of cookies. */
    setAdapter(next) { adapter = next; },
    get adapter() { return adapter; },
    /** Metadata the cloud keeps for a path: id, rev, access, owner. */
    meta(path) { return adapter && adapter.meta ? adapter.meta(normalise(path)) : null; },
    /** Stored bytes, not the length of the base64 envelope around them. */
    sizeOf(path) {
      const p = normalise(path);
      return state.files[p] ? sizeAt(p) : 0;
    },
    /** Replace content without pushing it back: a change came from elsewhere. */
    inject(path, content) {
      const p = normalise(path);
      if (!state.files[p]) return;
      state.files[p] = { c: String(content), t: Date.now() };
      if (adapter && adapter.inject) adapter.inject(p, String(content));
      emit();
    },
    /** Fetch a Drive-backed file once, then treat it like any other file. */
    async hydrate(path) {
      const p = normalise(path);
      const record = adapter && adapter.meta ? adapter.meta(p) : null;
      const current = state.files[p] ? state.files[p].c : null;
      if (current === null) return null;
      if (!record || !record.remote || current !== '') return current;
      const data = await Cloud.call('files.get', { ids: [record.id] });
      const hit = (data.files || []).find(file => String(file.id) === String(record.id));
      if (!hit || typeof hit.content !== 'string') throw new Error('That file could not be fetched.');
      this.inject(p, hit.content);
      return hit.content;
    },
    /** A URL the browser can keep, for a picture or a sound. */
    async link(path) {
      const p = normalise(path);
      const record = adapter && adapter.meta ? adapter.meta(p) : null;
      if (!record || !record.id) return null;
      return Cloud.link(record.id);
    },
    async restoreSeed(seedUrl) { return seedFrom(seedUrl); },
    normalise,
    children,
    dirs() { return state ? [...state.dirs].sort() : []; },
    files() { return state ? Object.keys(state.files).sort() : []; },
    stat(path) {
      const p = normalise(path);
      if (state.files[p]) {
        return { path: p, dir: false, size: this.sizeOf(p), mtime: state.files[p].t };
      }
      if (state.dirs.includes(p) || children(p).length) return { path: p, dir: true, size: 0, mtime: 0 };
      return null;
    },
    read(path) {
      const hit = state.files[normalise(path)];
      return hit ? hit.c : null;
    },
    /* Writing the same text again is not a change: skipping it keeps the page
       from syncing over a click that moved nothing. */
    async write(path, content, options) {
      const p = normalise(path);
      guardWrite(p);
      const text = String(content);
      const hit = state.files[p];
      if (hit && hit.c === text) return p;
      const parent = parentOf(p);
      if (parent !== '/' && !state.dirs.includes(parent)) {
        const parts = parent.split('/').filter(Boolean);
        let acc = '';
        for (const part of parts) { acc += '/' + part; if (!state.dirs.includes(acc)) state.dirs.push(acc); }
      }
      state.files[p] = { c: text, t: Date.now() };
      await flush(why(options, p));
      return p;
    },
    async mkdir(path) {
      const p = normalise(path);
      let made = false;
      let acc = '';
      for (const part of p.split('/').filter(Boolean)) {
        acc += '/' + part;
        if (!state.dirs.includes(acc)) { state.dirs.push(acc); made = true; }
      }
      if (made) await flush();
    },
    async remove(path, options) {
      const p = normalise(path);
      const nested = Object.keys(state.files).filter(key => key === p || key.startsWith(p + '/'));
      const dir = state.dirs.includes(p);
      if (!nested.length && !dir) return;
      delete state.files[p];
      state.dirs = state.dirs.filter(d => d !== p && !d.startsWith(p + '/'));
      nested.forEach(key => { delete state.files[key]; });
      await flush(why(options, p));
    },
    async rename(from, to, options) {
      const a = normalise(from), b = normalise(to);
      if (a === b) return;
      guardWrite(a);
      const file = state.files[a];
      const dir = state.dirs.includes(a);
      if (!file && !dir) return;
      if (file) { delete state.files[a]; state.files[b] = file; }
      state.dirs = state.dirs.map(d => d === a ? b : (d.startsWith(a + '/') ? b + d.slice(a.length) : d));
      await flush(Object.assign({ from: a }, why(options, b)));
    },
    async writeJSON(path, value, options) { return this.write(path, JSON.stringify(value, null, 2), options); },
    canWrite,
    readJSON(path, fallback) {
      const raw = this.read(path);
      if (!raw) return fallback;
      try { return JSON.parse(raw); } catch (_) { return fallback; }
    },
    usage,
    async wipe() {
      if (adapter) return;
      const count = Number(getCookie(K_COUNT) || 0);
      for (let i = 0; i < count; i++) delCookie(K_CHUNK(i));
      delCookie(K_COUNT); delCookie(K_VER);
      state = null;
      emit();
    },
    onChange(fn) { listeners.push(fn); return () => { listeners = listeners.filter(f => f !== fn); }; },
    cookieDump() {
      return document.cookie.split('; ')
        .filter(c => c.startsWith('yfs'))
        .map(c => {
          const i = c.indexOf('=');
          const name = c.slice(0, i), value = c.slice(i + 1);
          return `${name} = ${value.slice(0, 44)}${value.length > 44 ? '…' : ''}  (${value.length} B)`;
        })
        .join('\n');
    },
  };
})();
