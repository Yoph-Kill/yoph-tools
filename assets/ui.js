/* Shared shell: navigation, theme, settings, dialogs, toasts. */
const UI = (() => {
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/>',
    word: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/>',
    planner: '<path d="M4 5h16v16H4z"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="M9 14h2M13 14h2M9 17h2"/>',
    calendar: '<path d="M4 6h16v15H4z"/><path d="M8 3v5M16 3v5M4 11h16"/><circle cx="9" cy="15" r="1"/>',
    timeline: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>',
    paint: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.8-2 0-1.6-1.3-2-1.3-3.2 0-.9.8-1.6 1.9-1.6H17a4 4 0 0 0 4-4c0-4-4-7.2-9-7.2z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10" r="1"/>',
    ai: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><rect x="6" y="6" width="12" height="12" rx="4"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="11" r="1"/>',
    files: '<path d="M3 7h6l2 2h10v11H3z"/><path d="M3 7V4h6l2 3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1 1-1.1 1.9"/><circle cx="12" cy="17" r=".6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H10a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V10a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    folder: '<path d="M3 7h6l2 2h10v11H3z"/>',
    folderPlus: '<path d="M3 7h6l2 2h10v11H3z"/><path d="M12 12v5M9.5 14.5h5"/>',
    file: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
    filePlus: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M12 11v6M9 14h6"/>',
    download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4"/><path d="M5 19h14"/>',
    upload: '<path d="M12 20V9m0 0 4 4m-4-4-4 4"/><path d="M5 5h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3"/><path d="M8 14h8v7H8z"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>',
    open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v6H4V6h6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    left: '<path d="M14 6l-6 6 6 6"/>',
    right: '<path d="M10 6l6 6-6 6"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="M13.5 5.5 18.5 10.5"/>',
    undo: '<path d="M9 7H5V3"/><path d="M5 7a8 8 0 1 1-1 8"/>',
    brush: '<path d="M4 20s3-1 5-3 3-6 3-6l4 4s-4 1-6 3-3 5-3 5z"/><path d="M14 8l6-4-4 6"/>',
    eraser: '<path d="M8 20h12"/><path d="M15.5 4.5l4 4a1.6 1.6 0 0 1 0 2.3L12 18.3H7.5l-3.2-3.2a1.6 1.6 0 0 1 0-2.3l9-8.3a1.6 1.6 0 0 1 2.2 0z"/><path d="M8.5 10.5 15 17"/>',
    line: '<path d="M4 20 20 4"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    fill: '<path d="M11 3.5 4.8 9.7a1.7 1.7 0 0 0 0 2.4l4.4 4.4a1.7 1.7 0 0 0 2.4 0l6.2-6.2z"/><path d="M4 13.5h15"/><path d="M20.5 16.5c0 1-.7 1.7-1.7 1.7s-1.7-.8-1.7-1.7 1.7-2.8 1.7-2.8 1.7 1.9 1.7 2.8z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 3-3 5 5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/>',
    send: '<path d="M4 12l16-7-7 16-2.5-6.5z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v3M20 12v2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
    check: '<path d="M5 12.5 10 17.5 19 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v6H4V6h6"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
  };

  function icon(name, size) {
    const body = ICONS[name] || ICONS.file;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${size ? ` width="${size}" height="${size}"` : ''} aria-hidden="true">${body}</svg>`;
  }

  /* theme ---------------------------------------------------------------- */
  const THEME_KEY = 'yoph.theme';
  const theme = {
    get() { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (_) { return 'system'; } },
    apply(mode) {
      const dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = dark ? '#131314' : '#ffffff';
    },
    set(mode) {
      try { localStorage.setItem(THEME_KEY, mode); } catch (_) {}
      theme.apply(mode);
      document.dispatchEvent(new CustomEvent('theme-change', { detail: mode }));
    },
  };
  theme.apply(theme.get());
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (theme.get() === 'system') theme.apply('system');
  });

  /* ai config ------------------------------------------------------------ */
  const AI_KEY = 'yoph.ai';
  /* Optional shipped key, so the assistant works on first visit. Leave it empty
   * for a key in Settings: Google disables any key it finds in a public repo. */
  const AI_BUILTIN_KEY = '';
  /* Web app URL from proxy/gemini-proxy.gs. When set, the assistant talks to it
   * instead of Google and visitors need no key at all. */
  const AI_PROXY = 'https://script.google.com/macros/s/AKfycby20OlnKhkATpsnsPZu-p_74VtbquZUrG1f0Z8RtaizA0_-hwBCD-clMkbXuxC3OG5BTA/exec';
  const AI_DEFAULTS = { key: '', model: 'gemini-3.5-flash-lite', access: 'write' };
  function aiConfig() {
    let cfg;
    try { cfg = Object.assign({}, AI_DEFAULTS, JSON.parse(localStorage.getItem(AI_KEY) || '{}')); }
    catch (_) { cfg = Object.assign({}, AI_DEFAULTS); }
    if (!['off', 'read', 'write'].includes(cfg.access)) cfg.access = AI_DEFAULTS.access;
    if (!cfg.key) cfg.key = AI_BUILTIN_KEY;
    if (!cfg.model) cfg.model = AI_DEFAULTS.model;
    cfg.proxy = AI_PROXY;
    return cfg;
  }
  function saveAIConfig(patch) {
    const next = Object.assign(aiConfig(), patch || {});
    try { localStorage.setItem(AI_KEY, JSON.stringify(next)); } catch (_) {}
    document.dispatchEvent(new CustomEvent('ai-config'));
    return next;
  }

  /* navigation ----------------------------------------------------------- */
  const NAV = [
    ['index.html', 'Home', 'home'],
    ['word.html', 'Word', 'word'],
    ['planner.html', 'Planner', 'planner'],
    ['calendar.html', 'Calendar', 'calendar'],
    ['timeline.html', 'Timeline', 'timeline'],
    ['paint.html', 'Paint', 'paint'],
    ['ai.html', 'Yoph AI', 'ai'],
  ];
  const NAV_BOTTOM = [
    ['files.html', 'Files', 'files'],
    ['help.html', 'Help', 'help'],
  ];
  const ALIAS = { 'word-editor.html': 'word', 'paint-canvas.html': 'paint' };

  function currentFile() {
    const name = location.pathname.split('/').pop();
    return name || 'index.html';
  }

  function railHTML(active) {
    const item = ([href, label, ic]) => {
      const on = ic === active ? ' on' : '';
      return `<a class="nav-item${on}" href="${href}">${icon(ic)}<span>${label}</span></a>`;
    };
    return `<div class="brand"><div class="name">Yoph Suite</div></div>
      ${NAV.map(item).join('')}
      <div class="spacer"></div>
      <div class="sep"></div>
      ${NAV_BOTTOM.map(item).join('')}
      <button class="nav-item" id="open-settings" type="button">${icon('settings')}<span>Settings</span></button>`;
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
      const close = value => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(value); };
      const onKey = e => { if (e.key === 'Escape') close(false); };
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
  function segmented(name, options, current) {
    return `<div class="segmented" data-seg="${name}">${options.map(([value, label, ic]) =>
      `<button type="button" data-value="${value}" class="${value === current ? 'on' : ''}">${ic ? icon(ic) : ''}${label}</button>`
    ).join('')}</div>`;
  }

  function openSettings() {
    const cfg = aiConfig();
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" style="width:min(520px,100%)" role="dialog" aria-modal="true">
      <div class="row" style="justify-content:space-between">
        <h2>Settings</h2>
        <button class="btn icon" data-close>${icon('close')}</button>
      </div>

      <div class="setting">
        <div class="label">Appearance</div>
        <div class="desc">Light, dark, or whatever your system is set to.</div>
        <div class="control" data-theme-seg>${segmented('theme', [
          ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System', 'monitor'],
        ], theme.get())}</div>
      </div>

      <div class="setting">
        <div class="label">AI file access</div>
        <div class="desc">What the assistant may do with your files when you ask it to.</div>
        <div class="control" data-access-seg>${segmented('access', [
          ['off', 'Off'], ['read', 'Read'], ['write', 'Read and write'],
        ], cfg.access)}</div>
      </div>

      <div class="setting">
        <div class="label">AI key</div>
        <div class="desc">${AI_PROXY
          ? 'The built-in assistant is on, so no key is needed. A key here is only used if the built-in one stops working.'
          : 'A Google AI Studio key, kept in this browser. A key compiled into the page is used while this is empty.'}</div>
        <div class="control stack" style="gap:8px">
          <input class="input" id="ai-key" type="password" autocomplete="off" spellcheck="false"
                 placeholder="${AI_PROXY ? 'No key needed' : AI_BUILTIN_KEY ? 'Built-in key in use' : 'Paste your API key'}" value="${cfg.key ? '••••••••••••' : ''}">
          <div class="row">
            <input class="input" id="ai-model" value="${cfg.model}" spellcheck="false" placeholder="gemini-3.5-flash-lite">
            <button class="btn outline sm" id="ai-models" type="button">List</button>
          </div>
          <div class="hint" id="ai-status"></div>
        </div>
      </div>

      <div class="setting">
        <div class="label">Files</div>
        <div class="desc">Start over with the sample documents. Everything you made is removed.</div>
        <div class="control"><button class="btn outline sm danger" id="reset-files" type="button">${icon('reset')}Reset files</button></div>
      </div>

      <div class="actions" style="margin-top:8px">
        <button class="btn primary" data-close>Done</button>
      </div>
    </div>`;

    const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    scrim.addEventListener('click', e => {
      if (e.target === scrim || e.target.closest('[data-close]')) close();
    });

    scrim.querySelector('[data-theme-seg]').addEventListener('click', e => {
      const btn = e.target.closest('button[data-value]');
      if (!btn) return;
      theme.set(btn.dataset.value);
      scrim.querySelectorAll('[data-theme-seg] button').forEach(b => b.classList.toggle('on', b === btn));
    });

    scrim.querySelector('[data-access-seg]').addEventListener('click', e => {
      const btn = e.target.closest('button[data-value]');
      if (!btn) return;
      saveAIConfig({ access: btn.dataset.value });
      btn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
    });

    const keyInput = scrim.querySelector('#ai-key');
    const modelInput = scrim.querySelector('#ai-model');
    const status = scrim.querySelector('#ai-status');
    const say = text => { status.textContent = text; };
    say(AI_PROXY && !cfg.key ? 'No key needed: using the built-in assistant.'
      : !cfg.key ? 'No key yet.'
      : (AI_BUILTIN_KEY && cfg.key === AI_BUILTIN_KEY) ? 'Using the built-in key.' : 'Using your own key.');

    keyInput.addEventListener('focus', () => { if (keyInput.value.startsWith('••')) keyInput.value = ''; });
    keyInput.addEventListener('change', () => {
      const value = keyInput.value.trim();
      if (!value || value.startsWith('••')) return;
      saveAIConfig({ key: value });
      keyInput.value = '••••••••••••';
      say('Saved. Checking the key…');
      fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1`, {
        headers: { 'x-goog-api-key': value },
      }).then(r => say(r.ok ? 'Key works.' : `Key rejected (${r.status}).`))
        .catch(() => say('Could not reach Google. Check your connection.'));
    });
    modelInput.addEventListener('change', () => {
      saveAIConfig({ model: modelInput.value.trim() || AI_DEFAULTS.model });
      say('Model set to ' + (modelInput.value.trim() || AI_DEFAULTS.model) + '.');
    });

    scrim.querySelector('#ai-models').addEventListener('click', async () => {
      const key = aiConfig().key;
      if (!key) return say('Add a key first.');
      say('Loading models…');
      try {
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
          headers: { 'x-goog-api-key': key },
        });
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        const names = (data.models || [])
          .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
          .map(m => m.name.split('/').pop())
          .filter(n => n.startsWith('gemini'));
        say(names.length ? 'Available: ' + names.slice(0, 8).join(', ') + (names.length > 8 ? '…' : '') : 'No text models found.');
      } catch (err) {
        say('Could not list models (' + err.message + ').');
      }
    });

    scrim.querySelector('#reset-files').addEventListener('click', async () => {
      const ok = await dialog({
        title: 'Reset all files?',
        body: 'Every document, drawing, chat and planner entry in this browser is deleted. You start again with empty folders. This cannot be undone.',
        confirm: 'Reset everything',
        danger: true,
      });
      if (!ok) return;
      await VFS.wipe();
      await VFS.init('seed.json');
      close();
      location.reload();
    });

    document.body.appendChild(scrim);
  }

  /* boot ----------------------------------------------------------------- */
  /* Earlier seeds copied the site's own source into the file store, which
   * then showed up in Files. Drop those copies once for existing visitors. */
  const LEGACY_SEED_DIRS = ['/assets', '/tools', '/debug'];
  const LEGACY_SEED_FILES = [
    '/README.md', '/STYLE.md', '/ai.html', '/calendar.html', '/files.html', '/help.html',
    '/index.html', '/paint-canvas.html', '/paint.html', '/planner.html', '/timeline.html',
    '/word-editor.html', '/word.html',
  ];
  async function dropLegacySeed() {
    const flag = 'yoph.seed.pruned';
    try { if (localStorage.getItem(flag)) return; } catch (_) {}
    for (const dir of LEGACY_SEED_DIRS) if (VFS.stat(dir)) await VFS.remove(dir);
    for (const path of LEGACY_SEED_FILES) if (VFS.stat(path)) await VFS.remove(path);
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
    VFS.writeJSON(path, doc).catch(() => {});
    return true;
  }
  async function dropSampleContent() {
    const flag = 'yoph.seed.samples';
    try { if (localStorage.getItem(flag)) return; } catch (_) {}
    if (looksLikeSampleDoc(VFS.read('/documents/Welcome.yophdoc'))) await VFS.remove('/documents/Welcome.yophdoc');
    if (looksLikeSampleDrawing(VFS.read('/drawings/Starter sketch.yophpaint'))) await VFS.remove('/drawings/Starter sketch.yophpaint');
    for (const path of ['/data/planner.json', '/data/calendar.json', '/data/timeline.json']) stripSampleEntries(path);
    try { localStorage.setItem(flag, '1'); } catch (_) {}
  }

  async function boot({ active } = {}) {
    const here = active || ALIAS[currentFile()] || currentFile().replace('.html', '');
    const rail = document.querySelector('.rail');
    if (rail) rail.innerHTML = railHTML(here);
    const settingsBtn = document.getElementById('open-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
    document.addEventListener('keydown', e => {
      if (e.key === '?' && !/input|textarea/i.test(document.activeElement.tagName)) openSettings();
    });
    if (typeof VFS !== 'undefined') {
      await VFS.init('seed.json');
      await dropLegacySeed();
      await dropSampleContent();
    }
    document.dispatchEvent(new CustomEvent('vfs-ready'));
    return typeof VFS !== 'undefined' ? VFS : null;
  }

  function fmtBytes(n) {
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  return {
    icon, boot, toast, dialog, prompt, choose, openSettings,
    theme, aiConfig, aiBuiltinKey: () => AI_BUILTIN_KEY, saveAIConfig, fmtBytes, fmtDate, esc, currentFile,
  };
})();
