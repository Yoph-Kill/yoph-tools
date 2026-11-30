/* Settings page: preferences, assistant, storage and backups. */
(() => {
  const body = document.getElementById('settings-body');
  const toc = document.getElementById('settings-toc');
  const searchInput = document.getElementById('settings-search');
  const prefs = UI.prefs;

  const seg = (name, value, options) => `<div class="segmented" data-seg="${name}">${options
    .map(([v, label]) => `<button type="button" data-value="${v}" class="${v === value ? ' on' : ''}">${label}</button>`)
    .join('')}</div>`;

  const sw = (name, label, on) => `<button class="switch${on ? ' on' : ''}" type="button" role="switch"
    aria-checked="${on}" aria-label="${UI.esc(label)}" data-switch="${name}"><span></span></button>`;

  const row = ({ keys, label, desc, control, stack }) => `<div class="set-row" data-search="${keys}">
      <div class="set-text">
        <div class="set-label">${label}</div>
        ${desc ? `<div class="set-desc">${desc}</div>` : ''}
      </div>
      <div class="set-control${stack ? ' stack' : ''}">${control}</div>
    </div>`;

  const section = (id, title, desc, rows) => `<section class="card" id="s-${id}" data-section="${id}">
      <h2>${title}</h2>
      ${desc ? `<div class="section-desc">${desc}</div>` : ''}
      ${rows}
    </section>`;

  const SECTIONS = [
    ['appearance', 'Appearance'],
    ['writing', 'Writing'],
    ['assistant', 'Assistant'],
    ['calendar', 'Calendar'],
    ['data', 'Files and data'],
    ['about', 'About'],
  ];

  function appearanceHTML() {
    const p = prefs.all();
    return section('appearance', 'Appearance', 'How the suite looks on this device.',
      row({
        keys: 'theme light dark system appearance colour color',
        label: 'Theme',
        desc: 'System follows the setting of your phone or computer.',
        control: seg('theme', UI.theme.get(), [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]),
      }) +
      row({
        keys: 'text size larger zoom readability appearance',
        label: 'Text size',
        desc: 'Scales everything, including the rail.',
        control: seg('text', p.text, [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']]),
      }) +
      row({
        keys: 'density compact spacing appearance',
        label: 'Density',
        desc: 'Compact tightens padding so more fits on screen.',
        control: seg('density', p.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']]),
      }) +
      row({
        keys: 'motion animation reduce accessibility appearance',
        label: 'Reduce motion',
        desc: 'Turns off the small transitions and dialog animations.',
        control: sw('motion', 'Reduce motion', p.motion === 'reduced'),
      }));
  }

  function writingHTML() {
    const p = prefs.all();
    return section('writing', 'Writing', 'The document editor.',
      row({
        keys: 'font serif sans document writing',
        label: 'Document font',
        desc: 'Serif reads like paper. Sans matches the rest of the suite.',
        control: seg('docFont', p.docFont, [['serif', 'Serif'], ['sans', 'Sans']]),
      }) +
      row({
        keys: 'autosave save writing',
        label: 'Autosave',
        desc: 'Save a document shortly after you stop typing. Off means Ctrl S or the Save button.',
        control: sw('autosave', 'Autosave', p.autosave === 'on'),
      }) +
      row({
        keys: 'spellcheck spelling writing',
        label: 'Spellcheck',
        desc: 'Let the browser underline words it does not know.',
        control: sw('spellcheck', 'Spellcheck', p.spellcheck === 'on'),
      }) +
      row({
        keys: 'delete confirm warning writing',
        label: 'Ask before deleting',
        desc: 'Confirmations on documents, drawings, tasks, events and chats.',
        control: sw('confirmDelete', 'Ask before deleting', p.confirmDelete === 'on'),
      }));
  }

  function assistantHTML() {
    const cfg = UI.aiConfig();
    const status = !cfg.proxy && !cfg.key ? 'No key yet.'
      : cfg.proxy && !cfg.key ? 'Using the built-in assistant.'
      : UI.aiBuiltinKey() && cfg.key === UI.aiBuiltinKey() ? 'Using the built-in key.' : 'Using your own key.';
    return section('assistant', 'Assistant', 'Yoph AI and what it may do with your files.',
      row({
        keys: 'ai access read write assistant permissions',
        label: 'File access',
        desc: 'Off is chat only. Read can look at your files. Read and write can create, change and delete them.',
        control: seg('access', cfg.access, [['off', 'Off'], ['read', 'Read'], ['write', 'Read and write']]),
      }) +
      row({
        keys: 'ai model assistant gemini',
        label: 'Model',
        desc: 'The Gemini model the assistant asks for.',
        control: `<input class="input" id="ai-model" value="${UI.esc(cfg.model)}" spellcheck="false" style="width:220px">
          <button class="btn outline sm" id="ai-models" type="button">List</button>`,
      }) +
      row({
        keys: 'ai key api assistant',
        label: 'API key',
        desc: cfg.proxy
          ? 'Not needed: the built-in assistant works through a proxy that keeps the key on Google side. Add one only if the built-in stops working.'
          : 'A Google AI Studio key, kept in this browser. Leave empty to use the built-in key.',
        control: `<input class="input" id="ai-key" type="password" autocomplete="off" spellcheck="false"
            placeholder="${cfg.proxy ? 'No key needed' : 'Paste your key'}"
            value="${cfg.key ? '••••••••••••' : ''}" style="width:220px">`,
      }) +
      row({
        keys: 'ai status assistant',
        label: 'Status',
        desc: 'Checked when you add a key.',
        control: `<span class="chip" id="ai-status">${UI.esc(status)}</span>`,
      }));
  }

  function calendarHTML() {
    const p = prefs.all();
    return section('calendar', 'Calendar', 'How dates are laid out.',
      row({
        keys: 'week start monday sunday calendar',
        label: 'Week starts on',
        desc: 'Changes the first column of the month grid.',
        control: seg('weekStart', p.weekStart, [['mon', 'Monday'], ['sun', 'Sunday']]),
      }));
  }

  function dataHTML() {
    return section('data', 'Files and data', 'What is stored, and how to take it with you.',
      row({
        keys: 'storage usage space cookies data',
        label: 'Storage used',
        desc: 'Everything lives in cookies in this browser. About 158 KB is the ceiling.',
        control: `<div style="width:240px">
          <div class="meter"><span id="usage-bar" style="width:0%"></span></div>
          <div class="hint" id="usage-text" style="margin-top:6px">Measuring…</div>
        </div>`,
        stack: true,
      }) +
      row({
        keys: 'backup export download data',
        label: 'Export a backup',
        desc: 'One JSON file with every document, drawing, chat and setting.',
        control: `<button class="btn outline sm" id="export" type="button">${UI.icon('download')}Export</button>`,
      }) +
      row({
        keys: 'restore import backup data',
        label: 'Restore a backup',
        desc: 'Replaces everything here with the contents of a backup file.',
        control: `<button class="btn outline sm" id="import" type="button">${UI.icon('upload')}Restore</button>
          <input type="file" id="import-file" accept="application/json,.json" hidden>`,
      }) +
      row({
        keys: 'reset delete everything data',
        label: 'Delete everything',
        desc: 'Files, chats and settings. You start again with empty folders.',
        control: `<button class="btn outline sm danger" id="reset" type="button">${UI.icon('reset')}Delete everything</button>`,
      }));
  }

  function aboutHTML() {
    return section('about', 'About', '',
      row({
        keys: 'version build about',
        label: 'Yoph Suite',
        desc: 'A static page, no build step, no account.',
        control: `<span class="chip">Version ${UI.version}</span>`,
      }) +
      row({
        keys: 'privacy storage about',
        label: 'Where your work lives',
        desc: 'In this browser, on this device. Nothing is uploaded. Clearing site data deletes it.',
        control: `<a class="btn ghost sm" href="help-privacy.html">Read more</a>`,
      }) +
      row({
        keys: 'help docs about',
        label: 'Help',
        desc: 'Guides for every tool in the suite.',
        control: `<a class="btn ghost sm" href="help.html">Open help</a>`,
      }) +
      row({
        keys: 'reset preferences defaults about',
        label: 'Reset preferences',
        desc: 'Back to the default theme, text size, density and font. Files are untouched.',
        control: `<button class="btn outline sm" id="reset-prefs" type="button">Reset</button>`,
      }));
  }

  function render() {
    body.innerHTML = [appearanceHTML(), writingHTML(), assistantHTML(), calendarHTML(), dataHTML(), aboutHTML()].join('');
    toc.innerHTML = SECTIONS.map(([id, title]) => `<a href="#s-${id}" data-toc="${id}">${title}</a>`).join('');
    renderUsage();
    wireAssistant();
  }

  function renderUsage() {
    const bar = document.getElementById('usage-bar');
    const text = document.getElementById('usage-text');
    if (!bar || typeof VFS === 'undefined') return;
    const u = VFS.usage();
    const pct = Math.max(1, Math.min(100, Math.round((u.bytes / u.limit) * 100)));
    bar.style.width = pct + '%';
    text.textContent = `${UI.fmtBytes(u.bytes)} of ${UI.fmtBytes(u.limit)} used · ${u.files} file${u.files === 1 ? '' : 's'}`;
  }

  function wireAssistant() {
    const keyInput = document.getElementById('ai-key');
    const modelInput = document.getElementById('ai-model');
    const status = document.getElementById('ai-status');
    if (!keyInput) return;

    keyInput.addEventListener('focus', () => { if (keyInput.value.startsWith('••')) keyInput.value = ''; });
    keyInput.addEventListener('change', () => {
      const value = keyInput.value.trim();
      if (!value || value.startsWith('••')) return;
      UI.saveAIConfig({ key: value });
      keyInput.value = '••••••••••••';
      status.textContent = 'Checking the key…';
      fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
        headers: { 'x-goog-api-key': value },
      }).then(r => { status.textContent = r.ok ? 'Key works.' : `Key rejected (${r.status}).`; })
        .catch(() => { status.textContent = 'Could not reach Google.'; });
    });

    modelInput.addEventListener('change', () => {
      const model = modelInput.value.trim() || 'gemini-3.5-flash-lite';
      UI.saveAIConfig({ model });
      modelInput.value = model;
      UI.toast('Model set to ' + model);
    });

    document.getElementById('ai-models').addEventListener('click', async () => {
      const key = UI.aiConfig().key;
      if (!key) { status.textContent = 'Add a key first.'; return; }
      status.textContent = 'Loading models…';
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
        status.textContent = names.length ? names.slice(0, 6).join(', ') : 'No text models found.';
      } catch (err) {
        status.textContent = 'Could not list models (' + err.message + ').';
      }
    });
  }

  body.addEventListener('click', e => {
    const segBtn = e.target.closest('[data-seg] button');
    if (segBtn) {
      const group = segBtn.closest('[data-seg]');
      const name = group.dataset.seg;
      const value = segBtn.dataset.value;
      if (name === 'theme') UI.theme.set(value);
      else if (name === 'access') UI.saveAIConfig({ access: value });
      else prefs.set(name, value);
      group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === segBtn));
      return;
    }

    const toggle = e.target.closest('[data-switch]');
    if (toggle) {
      const name = toggle.dataset.switch;
      const on = !toggle.classList.contains('on');
      if (name === 'motion') prefs.set('motion', on ? 'reduced' : 'full');
      else prefs.set(name, on ? 'on' : 'off');
      toggle.classList.toggle('on', on);
      toggle.setAttribute('aria-checked', String(on));
      return;
    }

    if (e.target.closest('#export')) { exportBackup(); return; }
    if (e.target.closest('#import')) { document.getElementById('import-file').click(); return; }
    if (e.target.closest('#reset')) { resetAll(); return; }
    if (e.target.closest('#reset-prefs')) {
      prefs.reset();
      render();
      UI.toast('Preferences reset');
    }
  });

  body.addEventListener('change', async e => {
    const input = e.target.closest('#import-file');
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    input.value = '';
    await importBackup(file);
  });

  function exportBackup() {
    const files = {};
    for (const path of VFS.files()) files[path] = VFS.read(path);
    const payload = {
      app: 'yoph-suite',
      version: 1,
      exported: new Date().toISOString(),
      dirs: VFS.dirs(),
      prefs: prefs.all(),
      theme: UI.theme.get(),
      files,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'yoph-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    UI.toast('Backup downloaded');
  }

  async function importBackup(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (_) { data = null; }
    if (!data || !data.files || typeof data.files !== 'object') {
      UI.toast('That file is not a Yoph backup.');
      return;
    }
    const count = Object.keys(data.files).length;
    const ok = await UI.dialog({
      title: 'Restore this backup?',
      body: `Everything in this browser is replaced with the ${count} file${count === 1 ? '' : 's'} in the backup. This cannot be undone.`,
      confirm: 'Restore',
      danger: true,
    });
    if (!ok) return;
    await VFS.wipe();
    await VFS.init('seed.json');
    for (const dir of data.dirs || []) await VFS.mkdir(dir);
    for (const [path, content] of Object.entries(data.files)) await VFS.write(path, content);
    if (data.prefs) for (const [key, value] of Object.entries(data.prefs)) prefs.set(key, value);
    if (data.theme) UI.theme.set(data.theme);
    UI.toast('Backup restored');
    setTimeout(() => location.reload(), 700);
  }

  async function resetAll() {
    const ok = await UI.dialog({
      title: 'Delete everything?',
      body: 'Every document, drawing, chat, task and setting in this browser is deleted. You start again with empty folders. This cannot be undone.',
      confirm: 'Delete everything',
      danger: true,
    });
    if (!ok) return;
    await VFS.wipe();
    try { localStorage.clear(); } catch (_) {}
    await VFS.init('seed.json');
    location.reload();
  }

  /* The table of contents follows the section you are reading. */
  function highlightToc() {
    const links = [...toc.querySelectorAll('a')];
    let current = links[0];
    for (const link of links) {
      const el = document.getElementById('s-' + link.dataset.toc);
      if (el && el.getBoundingClientRect().top <= 120) current = link;
    }
    links.forEach(l => l.classList.toggle('on', l === current));
  }

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLowerCase();
    for (const el of body.querySelectorAll('.set-row')) {
      el.hidden = Boolean(query) && !el.dataset.search.includes(query);
    }
    for (const el of body.querySelectorAll('[data-section]')) {
      const rows = [...el.querySelectorAll('.set-row')];
      el.hidden = rows.length > 0 && rows.every(r => r.hidden);
      const link = toc.querySelector(`[data-toc="${el.dataset.section}"]`);
      if (link) link.hidden = el.hidden;
    }
  });

  UI.boot().then(() => {
    render();
    highlightToc();
    window.addEventListener('scroll', highlightToc, { passive: true });
  });
})();
