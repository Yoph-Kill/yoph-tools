/* Shared shell: navigation, theme, settings, dialogs, toasts. */
const UI = (() => {
  const VERSION = '2.0';
  /* Google's Material Symbols, filled, on their 960 grid. The one glyph the
   * set does not have - the assistant's sparkle - is drawn here on a 24 grid. */
  const SPARKLE = '<path d="M12 2.4l1.95 5.65L19.6 10l-5.65 1.95L12 17.6l-1.95-5.65L4.4 10l5.65-1.95z"/>';

  function icon(name, size) {
    const dim = size ? ` width="${size}" height="${size}"` : '';
    if (name === 'ai' || name === 'sparkle') {
      return `<svg viewBox="0 0 24 24" fill="currentColor"${dim} aria-hidden="true">${SPARKLE}</svg>`;
    }
    const map = typeof MATERIAL_ICONS === 'undefined' ? {} : MATERIAL_ICONS;
    const d = map[name] || map.file;
    return `<svg viewBox="0 -960 960 960" fill="currentColor"${dim} aria-hidden="true"><path d="${d}"/></svg>`;
  }

  /* theme ---------------------------------------------------------------- */
  /* The theme is an account setting (prefs.theme). The copy in localStorage is
     only there for the inline head script, which has to pick a colour before
     this file runs. Signed out, the system decides. */
  const THEME_KEY = 'yoph.theme';
  let prefsReady = false;   // the theme lives in prefs, which is defined below
  const theme = {
    get() {
      if (typeof Cloud !== 'undefined' && !Cloud.signedIn) return 'system';
      if (!prefsReady) return 'system';
      return prefs.get('theme') || 'system';
    },
    apply(mode) {
      const dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, mode === 'dark' || mode === 'light' ? mode : (dark ? 'dark' : 'light')); } catch (_) {}
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = dark ? '#131314' : '#ffffff';
    },
    /* Staged like every other setting: it shows at once and is saved by the
       page's Save changes button. */
    set(mode) {
      if (typeof prefs !== 'undefined' && prefs.stage) prefs.stage('theme', mode);
      else theme.apply(mode);
      document.dispatchEvent(new CustomEvent('theme-change', { detail: mode }));
    },
    remember(mode) {
      try { localStorage.setItem(THEME_KEY, mode); } catch (_) {}
    },
  };
  theme.apply(theme.get());
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (theme.get() === 'system') theme.apply('system');
  });

  /* unsaved changes ------------------------------------------------------- */
  const dirtyReasons = new Set();
  let leaving = false;

  function warnBeforeLeaving(event) {
    if (leaving || !dirtyReasons.size) return;
    event.preventDefault();
    event.returnValue = 'Your last change has not reached your account yet.';
    return event.returnValue;
  }

  const dirty = {
    /** Something is not stored yet; the browser asks before the page goes. */
    mark(reason) {
      if (!dirtyReasons.size) window.addEventListener('beforeunload', warnBeforeLeaving);
      dirtyReasons.add(reason || 'edit');
      emitDirty();
    },
    clear(reason) {
      dirtyReasons.delete(reason || 'edit');
      if (!dirtyReasons.size) window.removeEventListener('beforeunload', warnBeforeLeaving);
      emitDirty();
    },
    is: () => dirtyReasons.size > 0,
    reasons: () => [...dirtyReasons],
    onChange(fn) {
      dirtyListeners.push(fn);
      try { fn({ active: dirtyReasons.size > 0, reasons: [...dirtyReasons] }); } catch (_) {}
      return () => { const i = dirtyListeners.indexOf(fn); if (i >= 0) dirtyListeners.splice(i, 1); };
    },
  };
  const dirtyListeners = [];
  function emitDirty() {
    const state = { active: dirtyReasons.size > 0, reasons: [...dirtyReasons] };
    dirtyListeners.forEach(fn => { try { fn(state); } catch (_) {} });
  }

  /* preferences ---------------------------------------------------------- */
  const PREFS_KEY = 'yoph.prefs';
  const PREFS_DEFAULTS = {
    motion: 'full',          // full | reduced
    text: 'normal',          // normal | large | larger
    density: 'comfortable',  // comfortable | compact
    docFont: 'serif',        // serif | sans
    wordAutosave: 'on',      // on | off
    textAutosave: 'on',      // on | off
    codeHighlight: 'off',    // on | off - colour code in Text
    spellcheck: 'on',        // on | off
    weekStart: 'mon',        // mon | sun
    confirmDelete: 'on',     // on | off
    hideDone: 'off',         // on | off - planner hides completed tasks
    time24: 'off',           // off = 9:05 AM, on = 09:05
    theme: 'system',         // light | dark | system
    aiProvider: 'builtin',   // builtin | openai | ... (see AI_PROVIDERS)
    aiModel: '',
    aiBase: '',
    aiAccess: 'write',       // off | read | write
    aiChatAccess: 'ask',     // never | ask | allow
    railApps: 'word,planner,calendar,chats,paint,ai', // one to six desktop rail apps, in order
    imageWebp: 'on',         // on | off - convert image uploads to WebP
    imageTargetMb: '15',     // target ceiling for a converted image
  };
  let staged = {};

  function prefsSaved() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (_) {}
    const out = Object.assign({}, PREFS_DEFAULTS);
    for (const key of Object.keys(PREFS_DEFAULTS)) {
      if (typeof saved[key] === 'string' && saved[key]) out[key] = saved[key];
    }
    /* The first build had one autosave switch. Carry its value into both
       editors instead of silently turning autosave back on. */
    if (typeof saved.autosave === 'string' && saved.autosave) {
      if (typeof saved.wordAutosave !== 'string') out.wordAutosave = saved.autosave;
      if (typeof saved.textAutosave !== 'string') out.textAutosave = saved.autosave;
    }
    return out;
  }

  function prefsAll() {
    return Object.assign(prefsSaved(), staged);
  }
  /* The attributes are also set by the inline script in each page head, so the
   * layout is right before this file runs. */
  function prefsApply() {
    const root = document.documentElement;
    const p = prefsAll();
    root.dataset.motion = p.motion;
    root.dataset.text = p.text;
    root.dataset.density = p.density;
    root.dataset.docfont = p.docFont;
    theme.apply(p.theme || 'system');
  }
  const prefs = {
    all: prefsAll,
    get: key => prefsAll()[key],
    set(key, value) {
      const next = Object.assign(prefsAll(), { [key]: value });
      staged = {};
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch (_) {}
      prefsApply();
      document.dispatchEvent(new CustomEvent('prefs-change', { detail: { key, value } }));
      return next;
    },
    /** Show the change now, keep it in memory until the page's Save button. */
    stage(key, value) {
      staged[key] = value;
      prefsApply();
      document.dispatchEvent(new CustomEvent('prefs-change', { detail: { key, value } }));
      return prefsAll();
    },
    pending: () => Object.keys(staged).length,
    staged: () => Object.assign({}, staged),
    async commit() {
      const next = Object.assign(prefsSaved(), staged);
      staged = {};
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch (_) {}
      prefsApply();
      theme.remember(next.theme || 'system');
      document.dispatchEvent(new CustomEvent('prefs-change', { detail: {} }));
      if (typeof Cloud !== 'undefined' && Cloud.signedIn) {
        try {
          const remote = await Cloud.getSettings();
          await Cloud.saveSettings(Object.assign({}, remote.settings || {}, { prefs: next }));
        } catch (_) { /* the next save retries */ }
      }
      return next;
    },
    async syncFromCloud() {
      if (typeof Cloud === 'undefined' || !Cloud.signedIn) return;
      try {
        const remote = await Cloud.getSettings();
        const remotePrefs = remote.settings && remote.settings.prefs;
        if (remotePrefs) {
          localStorage.setItem(PREFS_KEY, JSON.stringify(remotePrefs));
          prefsApply();
          document.dispatchEvent(new CustomEvent('prefs-change', { detail: {} }));
        }
      } catch (_) { /* offline: local settings stand */ }
    },
    reset() {
      staged = {};
      try { localStorage.removeItem(PREFS_KEY); } catch (_) {}
      prefsApply();
      document.dispatchEvent(new CustomEvent('prefs-change', { detail: {} }));
    },
    defaults: () => Object.assign({}, PREFS_DEFAULTS),
  };
  prefsReady = true;
  prefsApply();

  /* ai config ------------------------------------------------------------ */
  const AI_KEY = 'yoph.ai.key';      // the key is a secret and stays on this device
  const AI_OLD_KEY = 'yoph.ai';      // the pre-account format, read once to migrate
  /* Optional shipped key, so the assistant works on first visit. Leave it empty
   * for a key in Settings: Google disables any key it finds in a public repo. */
  const AI_BUILTIN_KEY = '';
  /* The built-in assistant asks our own backend (the `ai.generate` action),
   * which holds the Gemini key as a Supabase secret. Visitors need no key, and
   * no key can leak from this public repo. */
  const AI_SERVER = true;
  /* One endpoint shape per provider. Anything OpenAI-compatible shares the
   * 'openai' shape; only Google and Anthropic need their own request body. */
  const AI_PROVIDERS = {
    builtin: { label: 'Yoph AI', model: 'gemini-3.5-flash-lite', shape: 'builtin', needsKey: false },
    google: { label: 'Google', model: 'gemini-3.5-flash-lite', shape: 'google', needsKey: true },
    openai: { label: 'OpenAI', model: 'gpt-4.1-mini', shape: 'openai', base: 'https://api.openai.com/v1', needsKey: true },
    anthropic: { label: 'Anthropic', model: 'claude-sonnet-4-5', shape: 'anthropic', base: 'https://api.anthropic.com/v1', needsKey: true },
    openrouter: { label: 'OpenRouter', model: 'openai/gpt-4.1-mini', shape: 'openai', base: 'https://openrouter.ai/api/v1', needsKey: true },
    groq: { label: 'Groq', model: 'llama-3.3-70b-versatile', shape: 'openai', base: 'https://api.groq.com/openai/v1', needsKey: true },
    mistral: { label: 'Mistral', model: 'mistral-large-latest', shape: 'openai', base: 'https://api.mistral.ai/v1', needsKey: true },
    deepseek: { label: 'DeepSeek', model: 'deepseek-chat', shape: 'openai', base: 'https://api.deepseek.com/v1', needsKey: true },
    xai: { label: 'xAI', model: 'grok-4', shape: 'openai', base: 'https://api.x.ai/v1', needsKey: true },
    together: { label: 'Together', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', shape: 'openai', base: 'https://api.together.xyz/v1', needsKey: true },
    custom: { label: 'Custom endpoint', model: '', shape: 'openai', base: '', needsKey: true },
  };
  /* Provider, model, endpoint and file access are account settings (prefs), so
   * they follow you to every device. The API key is not: it is a secret and it
   * stays in this browser. */
  function aiConfig() {
    const p = prefs.all();
    const cfg = {
      key: '',
      provider: p.aiProvider || 'builtin',
      model: p.aiModel || '',
      base: p.aiBase || '',
      access: ['off', 'read', 'write'].includes(p.aiAccess) ? p.aiAccess : 'write',
      chatAccess: ['never', 'ask', 'allow'].includes(p.aiChatAccess) ? p.aiChatAccess : 'ask',
    };
    try { cfg.key = localStorage.getItem(AI_KEY) || ''; } catch (_) { cfg.key = ''; }
    if (!AI_PROVIDERS[cfg.provider]) cfg.provider = 'builtin';
    if (!cfg.key) cfg.key = AI_BUILTIN_KEY;
    cfg.server = AI_SERVER;
    cfg.proxy = '';
    cfg.providerInfo = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.builtin;
    if (!cfg.model) cfg.model = cfg.providerInfo.model;
    return cfg;
  }

  /* Everything except the key is staged, so the page's Save changes button is
   * what makes an assistant change stick. */
  function saveAIConfig(patch) {
    const next = patch || {};
    if ('key' in next) {
      try { localStorage.setItem(AI_KEY, next.key || ''); } catch (_) {}
    }
    const staged = {
      aiProvider: next.provider, aiModel: next.model, aiBase: next.base,
      aiAccess: next.access, aiChatAccess: next.chatAccess,
    };
    Object.keys(staged).forEach(key => {
      if (staged[key] !== undefined) prefs.stage(key, staged[key]);
    });
    document.dispatchEvent(new CustomEvent('ai-config'));
    return aiConfig();
  }

  /* One-time move of the old device settings into prefs. */
  (function migrateAI() {
    let old;
    try { old = JSON.parse(localStorage.getItem(AI_OLD_KEY) || 'null'); } catch (_) { old = null; }
    if (!old) return;
    try {
      if (old.key) localStorage.setItem(AI_KEY, old.key);
      localStorage.removeItem(AI_OLD_KEY);
    } catch (_) {}
    const move = { provider: 'aiProvider', model: 'aiModel', base: 'aiBase', access: 'aiAccess' };
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
    Object.entries(move).forEach(([from, to]) => {
      if (old[from] && !saved[to]) saved[to] = old[from];
    });
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(saved)); } catch (_) {}
  })();

  /* navigation ----------------------------------------------------------- */
  /* The desktop rail has Home, six chosen apps and the fixed foot. The phone
   * rail keeps the original core tools, whatever the desktop choice is. */
  const NAV = [
    ['index.html', 'Home', 'home', true],
    ['word.html', 'Word', 'word', true],
    ['planner.html', 'Planner', 'planner', true],
    ['calendar.html', 'Calendar', 'calendar', true],
    ['chats.html', 'Chats', 'chat', true],
    ['paint.html', 'Paint', 'paint', false],
    ['ai.html', 'Yoph AI', 'ai', true],
  ];
  const NAV_BOTTOM = [
    ['files.html', 'Files', 'files', false],
    ['help.html', 'Help', 'help', false],
    ['settings.html', 'Settings', 'settings', false],
  ];
  const RAIL_APPS = [
    ['word', 'word.html', 'Word', 'word'],
    ['text', 'text.html', 'Text', 'text'],
    ['planner', 'planner.html', 'Planner', 'planner'],
    ['calendar', 'calendar.html', 'Calendar', 'calendar'],
    ['chats', 'chats.html', 'Chats', 'chat'],
    ['forms', 'forms.html', 'Forms', 'quiz'],
    ['converter', 'converter.html', 'Converter', 'sync'],
    ['translate', 'translate.html', 'Translate', 'translate'],
    ['timeline', 'timeline.html', 'Timeline', 'timeline'],
    ['paint', 'paint.html', 'Paint', 'paint'],
    ['ai', 'ai.html', 'Yoph AI', 'ai'],
    ['admin', 'admin.html', 'Admin', 'shield'],
  ];
  const RAIL_DEFAULT = ['word', 'planner', 'calendar', 'chats', 'paint', 'ai'];
  const RAIL_BY_ID = Object.fromEntries(RAIL_APPS.map(app => [app[0], app]));
  const isAdmin = () => typeof Cloud !== 'undefined' && Cloud.isAdmin;
  const ALIAS = { 'index.html': 'home', 'word-editor.html': 'word', 'paint-canvas.html': 'paint', 'text-editor.html': 'text', 'chats.html': 'chat' };

  function currentFile() {
    const name = location.pathname.split('/').pop();
    return name || 'index.html';
  }
  function activeKey(file) {
    if (ALIAS[file]) return ALIAS[file];
    if (/^help/.test(file)) return 'help';
    return file.replace('.html', '');
  }

  /* A saved choice is trusted only for known ids. An empty or malformed
     preference falls back to the default six; otherwise keep the chosen count. */
  function railApps() {
    const saved = String(prefs.get('railApps') || '').split(',').filter(Boolean);
    const chosen = [];
    for (const id of saved) {
      if (chosen.length >= 6) break;
      if (id === 'admin' && !isAdmin()) continue;
      if (RAIL_BY_ID[id] && !chosen.includes(id)) chosen.push(id);
    }
    if (!chosen.length) {
      for (const id of RAIL_DEFAULT) if (!chosen.includes(id)) chosen.push(id);
    }
    return chosen.slice(0, 6);
  }

  let railHere = '';
  function railHTML(here) {
    const item = ([href, label, ic], extra = '') => {
      const on = activeKey(href) === here ? ' on' : '';
      return `<a class="nav-item${on}${extra ? ' ' + extra : ''}" href="${href}" title="${label}">${icon(ic)}<span>${label}</span></a>`;
    };
    const account = typeof Cloud !== 'undefined' && Cloud.signedIn
      ? `<a class="account-chip" href="settings.html#account" title="Account"><span class="face">${faceParts()}</span><span class="face-name">${esc(Cloud.nameOf(Cloud.user))}</span></a>`
      : '';
    const desktop = item(['index.html', 'Home', 'home'], 'nav-desk')
      + railApps().map(id => {
        const app = RAIL_BY_ID[id];
        return item([app[1], app[2], app[3]], 'nav-desk');
      }).join('');
    const mobile = NAV.filter(app => app[3]).map(app => item(app, 'nav-mob')).join('');
    return `<a class="brand" href="index.html"><img src="Profile-Hero.png" alt="" width="26" height="26"><span class="name">Yoph Suite</span></a>
      ${desktop}
      ${mobile}
      <div class="spacer"></div>
      <div class="sep"></div>
      ${account}
      ${NAV_BOTTOM.map(app => item(app, 'nav-rest')).join('')}`;
  }

  /* Paint a quiet skeleton into the rail on first load so the shell does not
     stand empty while the account and the file store are fetched. boot()
     replaces it with the real navigation. */
  function paintRailSkeleton() {
    const rail = document.querySelector('.rail');
    if (!rail || rail.childElementCount) return;
    const item = (extra = '') => `<div class="nav-item${extra}"><i class="sk" style="width:18px;height:18px;flex:0 0 18px;border-radius:5px"></i><span class="sk sk-line" style="width:58%"></span></div>`;
    rail.setAttribute('aria-busy', 'true');
    rail.innerHTML = `<div class="brand"><i class="sk" style="width:26px;height:26px;flex:0 0 26px;border-radius:8px"></i><span class="sk sk-line" style="width:84px"></span></div>`
      + Array.from({ length: 6 }, () => item()).join('')
      + `<div class="spacer"></div><div class="sep"></div>`
      + `<div class="nav-item"><i class="sk" style="width:26px;height:26px;flex:0 0 26px;border-radius:50%"></i><span class="sk sk-line" style="width:50%"></span></div>`
      + Array.from({ length: 3 }, () => item(' nav-rest')).join('');
  }

  function refreshRail() {
    const rail = document.querySelector('.rail');
    if (rail && railHere) rail.innerHTML = railHTML(railHere);
  }

  /* feedback ------------------------------------------------------------- */
  function toast(message, kind) {
    let host = document.querySelector('.toasts');
    if (!host) {
      host = document.createElement('div');
      host.className = 'toasts';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  let busyCount = 0;
  let busyNode = null;
  function busy(message) {
    if (!busyNode) {
      busyNode = document.createElement('div');
      busyNode.className = 'scrim busy-scrim';
      busyNode.innerHTML = `<div class="busy-pop" role="status" aria-live="polite">
        <span class="busy-spinner" aria-hidden="true"></span>
        <span class="busy-text"></span>
      </div>`;
      document.body.appendChild(busyNode);
    }
    busyNode.querySelector('.busy-text').textContent = message || 'Working…';
    busyCount += 1;
    return () => {
      busyCount = Math.max(0, busyCount - 1);
      if (busyCount) return;
      busyNode.remove();
      busyNode = null;
    };
  }

  function dialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <h2>${title}</h2>
        ${body ? `<div class="body">${body}</div>` : '<div style="height:14px"></div>'}
        <div class="actions">
          <button class="btn ghost" data-answer="0">${cancel}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-answer="1">${confirm}</button>
        </div>
      </div>`;
      const close = value => {
        scrim.remove();
        document.removeEventListener('keydown', onKey);
        dirty.clear('dialog');
        resolve(value);
      };
      const onKey = e => { if (e.key === 'Escape') close(false); };
      scrim.addEventListener('input', () => dirty.mark('dialog'));
      scrim.addEventListener('click', e => {
        if (e.target === scrim) return close(false);
        const btn = e.target.closest('[data-answer]');
        if (btn) close(btn.dataset.answer === '1');
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(scrim);
      scrim.querySelector('[data-answer="1"]').focus();
    });
  }

  function prompt({ title, label, value = '', placeholder = '', confirm = 'Create' }) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <h2>${title}</h2>
        <div class="field" style="margin:14px 0 18px">
          ${label ? `<label>${label}</label>` : ''}
          <input class="input" id="prompt-value" placeholder="${placeholder}">
        </div>
        <div class="actions">
          <button class="btn ghost" data-answer="0">Cancel</button>
          <button class="btn primary" data-answer="1">${confirm}</button>
        </div>
      </div>`;
      const input = scrim.querySelector('#prompt-value');
      input.value = value;
      const close = out => { scrim.remove(); resolve(out); };
      const submit = () => close(input.value.trim() || null);
      scrim.addEventListener('click', e => {
        if (e.target === scrim) return close(null);
        const btn = e.target.closest('[data-answer]');
        if (btn) btn.dataset.answer === '1' ? submit() : close(null);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
        if (e.key === 'Escape') close(null);
      });
      document.body.appendChild(scrim);
      input.focus();
      input.select();
    });
  }

  /* A list of buttons in a sheet. Resolves the chosen option's value, or null. */
  function choose({ title, options, cancel = 'Cancel' }) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <h2>${title}</h2>
        <div class="choose-list">
          ${options.map((o, i) => `<button class="choose-item${o.danger ? ' danger' : ''}" type="button" data-pick="${i}">
            ${o.icon ? icon(o.icon) : ''}<span>${o.label}</span>
          </button>`).join('')}
        </div>
        <div class="actions" style="margin-top:14px">
          <button class="btn ghost" data-answer="0">${cancel}</button>
        </div>
      </div>`;
      const close = value => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(value); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      scrim.addEventListener('click', e => {
        if (e.target === scrim) return close(null);
        if (e.target.closest('[data-answer]')) return close(null);
        const pick = e.target.closest('[data-pick]');
        if (pick) close(options[Number(pick.dataset.pick)].value);
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(scrim);
    });
  }

  /* settings ------------------------------------------------------------- */
  function openSettings() { location.href = 'settings.html'; }

  /* Deletes ask first unless the visitor turned that off in Settings. */
  function confirm(options) {
    if (prefs.get('confirmDelete') === 'off') return Promise.resolve(true);
    return dialog(options);
  }

  /* shortcuts ------------------------------------------------------------ */
  const GO = {
    h: 'index.html', w: 'word.html', t: 'text.html', p: 'planner.html', c: 'calendar.html',
    l: 'timeline.html', d: 'paint.html', m: 'chats.html', a: 'ai.html', f: 'files.html',
    r: 'forms.html', s: 'settings.html', '?': 'help.html#/shortcuts',
  };
  let goArmed = 0;
  function onShortcut(e) {
    const el = document.activeElement;
    const tag = el ? el.tagName : '';
    if (/^(input|textarea|select)$/i.test(tag) || (el && el.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '?') { location.href = 'help.html#/shortcuts'; return; }
    if (goArmed && Date.now() < goArmed) {
      const target = GO[e.key.toLowerCase()];
      goArmed = 0;
      if (target) { e.preventDefault(); location.href = target; }
      return;
    }
    if (e.key.toLowerCase() === 'g') goArmed = Date.now() + 1200;
  }

  /* boot ----------------------------------------------------------------- */
  /* Earlier seeds copied the site's own source into the file store, which
   * then showed up in Files. Drop those copies once for existing visitors. */
  const LEGACY_SEED_DIRS = ['/assets', '/tools', '/debug'];
  const LEGACY_SEED_FILES = [
    '/README.md', '/STYLE.md', '/ai.html', '/calendar.html', '/files.html', '/help.html',
    '/index.html', '/paint-canvas.html', '/paint.html', '/planner.html', '/text.html',
    '/timeline.html', '/word-editor.html', '/word.html',
  ];
  async function dropLegacySeed() {
    const flag = 'yoph.seed.pruned';
    try { if (localStorage.getItem(flag)) return; } catch (_) {}
    for (const dir of LEGACY_SEED_DIRS) if (VFS.stat(dir)) await VFS.remove(dir, { quiet: true });
    for (const path of LEGACY_SEED_FILES) if (VFS.stat(path)) await VFS.remove(path, { quiet: true });
    try { localStorage.setItem(flag, '1'); } catch (_) {}
  }

  /* The sample document, drawing and data files shipped with the first build. They
   * are gone from seed.json now, but a visitor who loaded the site before still has
   * them in their cookies. Remove the ones that were never touched. */
  const SAMPLE_TASK_IDS = /^seed\d+$/;
  function looksLikeSampleDoc(body) {
    return typeof body === 'string' && body.includes('<h1>Welcome</h1>') && body.includes('<h2>Two ways out</h2>');
  }
  function looksLikeSampleDrawing(body) {
    try {
      const doc = JSON.parse(body);
      return doc && doc.app === 'yoph-paint' && doc.savedAt === '2026-01-01T00:00:00.000Z';
    } catch (_) { return false; }
  }
  function stripSampleEntries(path) {
    const body = VFS.read(path);
    if (!body) return false;
    let doc;
    try { doc = JSON.parse(body); } catch (_) { return false; }
    const list = Array.isArray(doc.tasks) ? 'tasks' : Array.isArray(doc.events) ? 'events' : null;
    if (!list) return false;
    const kept = doc[list].filter(item => !SAMPLE_TASK_IDS.test(String(item && item.id)));
    if (kept.length === doc[list].length) return false;
    doc[list] = kept;
    VFS.writeJSON(path, doc, { quiet: true }).catch(() => {});
    return true;
  }
  async function dropSampleContent() {
    const flag = 'yoph.seed.samples';
    try { if (localStorage.getItem(flag)) return; } catch (_) {}
    if (looksLikeSampleDoc(VFS.read('/documents/Welcome.yophdoc'))) await VFS.remove('/documents/Welcome.yophdoc', { quiet: true });
    if (looksLikeSampleDrawing(VFS.read('/drawings/Starter sketch.yophpaint'))) await VFS.remove('/drawings/Starter sketch.yophpaint', { quiet: true });
    for (const path of ['/data/planner.json', '/data/calendar.json', '/data/timeline.json']) stripSampleEntries(path);
    try { localStorage.setItem(flag, '1'); } catch (_) {}
  }

  /* `open` is for the help pages: they read without an account, but the rail
     still shows whose account is signed in when there is one. */
  /* A page that is leaving, or must not paint, settles nothing: callers chain
     `.then(render)` and rendering against a tree that was never loaded throws. */
  function stopped() { return new Promise(() => {}); }

  async function boot({ active, gate, open = false } = {}) {
    const here = active || activeKey(currentFile());
    const rail = document.querySelector('.rail');
    let signedIn = true;
    /* A closed site shows the notice instead of the tool. The check runs before
       anything is drawn, and the answer true means the page is leaving. */
    if (typeof Cloud !== 'undefined' && Cloud.checkStatus && await Cloud.checkStatus()) return stopped();
    if (typeof Cloud !== 'undefined') {
      if (open) {
        if (Cloud.hasToken) Cloud.boot().catch(() => {});
      } else {
        signedIn = await Cloud.boot().catch(() => open);
      }
      /* boot() can find the doors closed even when the check above did not. */
      if (Cloud.offline) return stopped();
    }
    if (rail && !signedIn && !open) {
      /* Every tool needs an account; the sign-in page is the only way in. */
      const next = location.pathname.split('/').pop() + location.search;
      location.replace('signin.html?next=' + encodeURIComponent(next));
      return stopped();
    }
    if (rail) {
      railHere = here;
      rail.removeAttribute('aria-busy');
      rail.innerHTML = railHTML(here);
      document.addEventListener('prefs-change', event => {
        const key = event.detail && event.detail.key;
        if (!key || key === 'railApps') refreshRail();
      });
    }
    document.addEventListener('keydown', onShortcut);
    if (typeof VFS !== 'undefined') {
      await VFS.init('seed.json');
      await dropLegacySeed();
      await dropSampleContent();
    }
    noticeCookies();
    wireSyncDial();
    wireLeaveNotice();
    if (here === 'home') maybePromo();
    prefs.syncFromCloud();
    if (signedIn && typeof ChatNotify !== 'undefined') ChatNotify.start();
    document.dispatchEvent(new CustomEvent('vfs-ready'));
    return typeof VFS !== 'undefined' ? VFS : null;
  }

  /* The account face is also the sync light: a ring while the sheet is being
     read or written, a tick when it lands, then back to the avatar. */
  function faceParts() {
    const av = typeof Cloud !== 'undefined' && Cloud.user ? Cloud.avatar(Cloud.user, 22) : '';
    return `<span class="face-avatar">${av}</span>
      <span class="face-spin" aria-hidden="true"></span>
      <span class="face-tick" aria-hidden="true">${icon('check', 13)}</span>`;
  }

  function wireSyncDial() {
    if (typeof Cloud === 'undefined' || !Cloud.onBusy) return;
    const chip = document.querySelector('.account-chip');
    if (!chip) {
      /* Signed out: no face to borrow, so keep a quiet corner dial. */
      const dial = document.createElement('div');
      dial.className = 'sync-dial';
      dial.setAttribute('role', 'status');
      dial.setAttribute('aria-label', 'Loading from your account');
      dial.innerHTML = '<span class="sync-spin"></span>';
      document.body.appendChild(dial);
      Cloud.onBusy(count => dial.classList.toggle('on', count > 0));
      return;
    }
    const body = document.body;
    let doneTimer = 0;
    let running = false;
    /* The body class outlives the chip: a rail refresh can replace the link
       while a push is still in flight. */
    Cloud.onBusy(count => {
      const face = document.querySelector('.account-chip');
      if (count > 0) {
        running = true;
        clearTimeout(doneTimer);
        body.classList.remove('cloud-done');
        body.classList.add('cloud-syncing');
        if (face) {
          face.classList.remove('is-done');
          face.classList.add('is-syncing');
          face.setAttribute('aria-label', 'Saving to your account');
        }
        return;
      }
      if (!running) return;
      running = false;
      body.classList.remove('cloud-syncing');
      if (face) {
        face.classList.remove('is-syncing');
        face.removeAttribute('aria-label');
      }
      if (Cloud.pushFailed) {
        /* A failed push is not a save. The leave prompt still holds the page;
           the face must not show a tick for it. */
        if (face) face.setAttribute('aria-label', 'Not saved to your account');
        return;
      }
      body.classList.add('cloud-done');
      if (face) {
        face.classList.add('is-done');
        face.setAttribute('aria-label', 'Saved to your account');
      }
      doneTimer = setTimeout(() => {
        body.classList.remove('cloud-done');
        const now = document.querySelector('.account-chip');
        if (now) { now.classList.remove('is-done'); now.removeAttribute('aria-label'); }
      }, 1400);
    });
  }

  /* The browser asks on close or reload through beforeunload. Links and forms
     inside the suite need the same question, because they leave without the
     browser's own prompt. */
  function wireLeaveNotice() {
    const isDirty = () => typeof dirty !== 'undefined' && dirty.is();
    const ask = () => window.confirm('Your latest change is still being saved to your account. Leave this page?');

    document.addEventListener('click', event => {
      if (!isDirty() || leaving) return;
      const link = event.target.closest('a[href]');
      if (!link || link.target === '_blank' || link.hasAttribute('download')
        || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const href = link.getAttribute('href');
      if (!href || href.startsWith('#') || /^(?:mailto|tel|javascript):/i.test(href)) return;
      let url;
      try { url = new URL(link.href, location.href); } catch (_) { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (!ask()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      leaving = true;
      setTimeout(() => { leaving = false; }, 1000);
    }, true);

    document.addEventListener('submit', event => {
      if (!isDirty() || leaving) return;
      const form = event.target;
      const action = form.getAttribute('action');
      if (!action || action.startsWith('#')) return;
      let url;
      try { url = new URL(action, location.href); } catch (_) { return; }
      if (url.origin !== location.origin) return;
      if (!ask()) event.preventDefault();
      else {
        leaving = true;
        setTimeout(() => { leaving = false; }, 1000);
      }
    }, true);
  }

  /* The Yophuim invitation, once a fortnight, on a desktop browser that is
     not already Yophuim. The suite and Yoph Search share one origin, so one
     dismissal covers both. */
  const PROMO_KEY = 'yoph.promo.dismissed';
  function usingYophuim() {
    return /Yophuim\//i.test(navigator.userAgent) || /Electron\//i.test(navigator.userAgent);
  }
  function onDesktop() {
    return !/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      && (matchMedia('(min-width: 1000px)').matches || screen.width >= 1000);
  }
  function promoDismissed() {
    try {
      const at = Number(localStorage.getItem(PROMO_KEY) || 0);
      return at > 0 && Date.now() - at < 14 * 24 * 60 * 60 * 1000;
    } catch (_) { return false; }
  }
  function dismissPromo() {
    try { localStorage.setItem(PROMO_KEY, String(Date.now())); } catch (_) {}
  }
  function maybePromo() {
    if (usingYophuim() || !onDesktop() || promoDismissed()) return;
    setTimeout(() => {
      if (document.querySelector('.promo-scrim')) return;
      const scrim = document.createElement('div');
      scrim.className = 'scrim promo-scrim';
      scrim.innerHTML = `<div class="sheet promo-sheet" role="dialog" aria-modal="true" aria-labelledby="promo-title">
        <button class="popup-close" type="button" aria-label="Close">${icon('close', 18)}</button>
        <div class="promo-mark" aria-hidden="true"><img src="assets/icon-192.png" alt="" width="34" height="34"></div>
        <h2 id="promo-title">The browser built for Yoph</h2>
        <p>Yophuim keeps your bookmarks, history and settings in your account, puts Yoph AI beside the page, and opens in a window made for this suite.</p>
        <div class="actions">
          <a class="btn primary" href="downloads.html#yophuim">Get Yophuim</a>
          <button class="btn ghost promo-later" type="button">Not now</button>
        </div>
      </div>`;
      document.body.appendChild(scrim);
      const close = () => { dismissPromo(); scrim.remove(); };
      scrim.querySelector('.popup-close').addEventListener('click', close);
      scrim.querySelector('.promo-later').addEventListener('click', close);
      scrim.querySelector('.btn.primary').addEventListener('click', close);
      scrim.addEventListener('click', event => { if (event.target === scrim) close(); });
    }, 1400);
  }


  function noticeCookies() {
    if (localStorage.getItem('yoph.notice') === 'ok') return;
    const bar = document.createElement('div');
    bar.className = 'cookie-notice';
    bar.innerHTML = '<span>Yoph Suite keeps your session in this browser and your files in your account, so it stays signed in and in sync. It uses no advertising or tracking cookies.</span>'
      + '<button class="btn sm" type="button">Got it</button>';
    bar.querySelector('button').addEventListener('click', () => {
      localStorage.setItem('yoph.notice', 'ok');
      bar.remove();
    });
    document.body.appendChild(bar);
  }

  function fmtBytes(n) {
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  /* One clock for the whole suite: the Appearance setting decides between
   * 9:05 AM and 09:05, and every time the suite shows goes through here. */
  function fmtTime(ts) {
    const d = ts instanceof Date ? ts : new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const h24 = prefs.get('time24') === 'on';
    return d.toLocaleTimeString(undefined, { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', hour12: !h24 });
  }

  function fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return fmtTime(d);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  paintRailSkeleton();

  return {
    version: VERSION,
    icon, boot, toast, dialog, prompt, choose, confirm, openSettings, prefs, dirty, busy,
    theme, aiConfig, aiBuiltinKey: () => AI_BUILTIN_KEY, saveAIConfig, fmtBytes, fmtDate, fmtTime, esc, currentFile,
    providers: () => AI_PROVIDERS, activeKey,
    railApps, isAdmin,
    railAppChoices: () => RAIL_APPS
      .filter(([id]) => id !== 'admin' || isAdmin())
      .map(([id, href, label, ic]) => ({ id, href, label, ic })),
    nav: () => NAV.concat(NAV_BOTTOM).map(([href, label, ic, core]) => ({ href, label, ic, core })),
  };
})();
