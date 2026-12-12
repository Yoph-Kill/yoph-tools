/* Settings page: preferences, assistant, storage and backups. */
(() => {
  const body = document.getElementById('settings-body');
  const toc = document.getElementById('settings-toc');
  const searchInput = document.getElementById('settings-search');
  const prefs = UI.prefs;
  const ACCOUNT_LIMIT = 400 * 1024 * 1024;
  let savingSettings = false;
  let leaveWarned = false;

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
    ['account', 'Account'],
    ['appearance', 'Appearance'],
    ['writing', 'Writing'],
    ['images', 'Images'],
    ['chats', 'Chats'],
    ['assistant', 'Assistant'],
    ['planner', 'Planner'],
    ['calendar', 'Calendar'],
    ['history', 'History'],
    ['data', 'Files and data'],
    ['about', 'About'],
  ];

  function appearanceHTML() {
    const p = prefs.all();
    return section('appearance', 'Appearance', '',
      row({
        keys: 'theme light dark system appearance colour color',
        label: 'Theme',
        desc: '',
        control: seg('theme', UI.theme.get(), [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]),
      }) +
      row({
        keys: 'sidebar rail apps order choose customise customize navigation menu appearance',
        label: 'Sidebar apps',
        desc: 'Pick up to six apps.',
        control: `<button class="btn outline sm" id="rail-apps" type="button">Change</button>`,
      }) +
      row({
        keys: 'time clock 24 hour am pm appearance',
        label: 'Clock',
        desc: 'Time format across the suite.',
        control: seg('time24', p.time24, [['off', '9:05 AM'], ['on', '09:05']]),
      }) +
      row({
        keys: 'text size larger zoom readability appearance',
        label: 'Text size',
        desc: 'Scale the interface.',
        control: seg('text', p.text, [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']]),
      }) +
      row({
        keys: 'density compact spacing appearance',
        label: 'Density',
        desc: 'Tighter spacing.',
        control: seg('density', p.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']]),
      }) +
      row({
        keys: 'motion animation reduce accessibility appearance',
        label: 'Reduce motion',
        desc: 'Disables transitions.',
        control: sw('motion', 'Reduce motion', p.motion === 'reduced'),
      }));
  }

  function writingHTML() {
    const p = prefs.all();
    return section('writing', 'Writing', '',
      row({
        keys: 'font serif sans document writing',
        label: 'Document font',
        desc: '',
        control: seg('docFont', p.docFont, [['serif', 'Serif'], ['sans', 'Sans']]),
      }) +
      row({
        keys: 'autosave word documents writing',
        label: 'Word autosave',
        desc: 'Saves shortly after you stop typing. Off adds Save.',
        control: sw('wordAutosave', 'Word autosave', p.wordAutosave === 'on'),
      }) +
      row({
        keys: 'autosave text code writing',
        label: 'Text autosave',
        desc: 'Saves shortly after you stop typing. Off adds Save.',
        control: sw('textAutosave', 'Text autosave', p.textAutosave === 'on'),
      }) +
      row({
        keys: 'code colour color syntax highlight text writing',
        label: 'Code colours',
        desc: 'Colours code in Text.',
        control: sw('codeHighlight', 'Code colours', p.codeHighlight === 'on'),
      }) +
      row({
        keys: 'spellcheck spelling writing',
        label: 'Spellcheck',
        desc: 'Underlines unknown words.',
        control: sw('spellcheck', 'Spellcheck', p.spellcheck === 'on'),
      }) +
      row({
        keys: 'delete confirm warning writing',
        label: 'Ask before deleting',
        desc: 'Asks before deleting files.',
        control: sw('confirmDelete', 'Ask before deleting', p.confirmDelete === 'on'),
      }));
  }

  function imagesHTML() {
    const p = prefs.all();
    return section('images', 'Images', '',
      row({
        keys: 'image webp convert conversion upload files',
        label: 'Convert images to WebP',
        desc: 'On by default. Turns PNG, JPEG and other image uploads into WebP before saving.',
        control: sw('imageWebp', 'Convert images to WebP', p.imageWebp !== 'off'),
      }) +
      row({
        keys: 'image compression size target quality upload files',
        label: 'Compression target',
        desc: 'Converted images are reduced until they fit this size.',
        control: seg('imageTargetMb', p.imageTargetMb, [['5', '5 MB'], ['10', '10 MB'], ['15', '15 MB']]),
      }));
  }

  function chatsHTML() {
    const supported = typeof ChatNotify !== 'undefined' && ChatNotify.supported();
    const permission = supported ? ChatNotify.permission() : 'unsupported';
    const enabled = supported && ChatNotify.enabled();
    const status = !supported ? 'Not supported'
      : permission === 'denied' ? 'Blocked'
        : permission === 'granted' ? (enabled ? 'On' : 'Off') : 'Not enabled';
    const action = !supported || permission === 'denied' ? 'Unavailable'
      : permission === 'granted' ? (enabled ? 'Turn off' : 'Turn on') : 'Enable';
    const disabled = !supported || permission === 'denied';
    return section('chats', 'Chats', '',
      row({
        keys: 'notifications desktop alerts chat messages',
        label: 'Desktop notifications',
        desc: 'New messages while the suite is in the background.',
        control: `<span class="chip" id="chat-notify-state">${status}</span>
          <button class="btn outline sm" id="chat-notify" type="button" ${disabled ? 'disabled' : ''}>${action}</button>`,
      }));
  }

  function assistantHTML() {
    const cfg = UI.aiConfig();
    const providers = UI.providers();
    const own = cfg.provider !== 'builtin';
    const status = !own ? 'Built-in assistant' : (cfg.key ? 'Your key' : 'No key yet');
    const options = Object.entries(providers)
      .map(([id, info]) => `<option value="${id}"${id === cfg.provider ? ' selected' : ''}>${UI.esc(info.label)}</option>`)
      .join('');
    return section('assistant', 'Assistant', '',
      row({
        keys: 'ai access read write assistant permissions',
        label: 'File access',
        desc: 'What Yoph AI may read or change.',
        control: seg('access', cfg.access, [['off', 'Off'], ['read', 'Read'], ['write', 'Read and write']]),
      }) +
      row({
        keys: 'ai chat access group chats assistant permissions',
        label: 'Chat access',
        desc: 'Lets Yoph AI read group chats outside Chats.',
        control: seg('chatAccess', cfg.chatAccess, [['never', 'Never'], ['ask', 'Ask'], ['allow', 'Allow']]),
      }) +
      row({
        keys: 'ai provider service assistant',
        label: 'Provider',
        desc: 'Service that answers.',
        control: `<select class="select" id="ai-provider" style="width:220px">${options}</select>`,
      }) +
      row({
        keys: 'ai key api assistant',
        label: 'API key',
        desc: own ? 'Your provider key.' : 'Not needed for Yoph AI.',
        control: `<input class="input" id="ai-key" type="password" autocomplete="off" spellcheck="false"
            placeholder="${own ? 'Paste your key' : 'No key needed'}" ${own ? '' : 'disabled'}
            value="${cfg.key && own ? '••••••••••••' : ''}" style="width:220px">`,
      }) +
      row({
        keys: 'ai endpoint base url custom assistant',
        label: 'Endpoint',
        desc: cfg.provider === 'custom' ? 'Base URL of your own provider' : '',
        control: `<input class="input" id="ai-base" spellcheck="false" style="width:220px"
            placeholder="https://" value="${UI.esc(cfg.base || (cfg.providerInfo && cfg.providerInfo.base) || '')}"
            ${cfg.provider === 'custom' ? '' : 'disabled'}>`,
      }) +
      row({
        keys: 'ai model assistant',
        label: 'Model',
        desc: own ? 'Model to use.' : 'Fixed for Yoph AI.',
        control: `<input class="input" id="ai-model" value="${UI.esc(cfg.model)}" spellcheck="false"
            style="width:220px" ${own ? '' : 'disabled'}>`,
      }) +
      row({
        keys: 'ai status assistant',
        label: 'Status',
        desc: '',
        control: `<span class="chip" id="ai-status">${UI.esc(status)}</span>`,
      }));
  }

  function plannerHTML() {
    const p = prefs.all();
    return section('planner', 'Planner', '',
      row({
        keys: 'planner done completed hide tasks',
        label: 'Hide completed tasks',
        desc: 'Hide tasks from your planner once complete.',
        control: sw('hideDone', 'Hide completed tasks', p.hideDone === 'on'),
      }));
  }

  function calendarHTML() {
    const p = prefs.all();
    return section('calendar', 'Calendar', '',
      row({
        keys: 'week start monday sunday calendar',
        label: 'Week starts on',
        desc: 'The first day in the calendar.',
        control: seg('weekStart', p.weekStart, [['mon', 'Monday'], ['sun', 'Sunday']]),
      }));
  }

  function historyHTML() {
    return section('history', 'History', '',
      row({
        keys: 'history yophuim browser browsing visited pages',
        label: 'Browsing history',
        desc: 'Pages you visited in Yophuim, kept in your account.',
        control: `<a class="btn ghost sm" href="history.html">Open history</a>`,
      }));
  }

  function dataHTML() {
    return section('data', 'Files and data', '',
      row({
        keys: 'storage usage space data account',
        label: 'Storage used',
        desc: 'Space used by your files, including Google Drive.',
        control: `<div class="hint" id="usage-text">Measuring…</div>`,
      }) +
      row({
        keys: 'backup export download data',
        label: 'Export a backup',
        desc: 'Files and preferences as JSON.',
        control: `<button class="btn outline sm" id="export" type="button">${UI.icon('download')}Export</button>`,
      }) +
      row({
        keys: 'restore import backup data',
        label: 'Restore a backup',
        desc: 'Replaces matching paths.',
        control: `<button class="btn outline sm" id="import" type="button">${UI.icon('upload')}Restore</button>
          <input type="file" id="import-file" accept="application/json,.json" hidden>`,
      }) +
      row({
        keys: 'reset delete everything data',
        label: 'Delete all data',
        desc: 'Signs out and clears this browser.',
        control: `<button class="btn outline sm danger" id="reset" type="button">${UI.icon('reset')}Delete</button>`,
      }));
  }

  function aboutHTML() {
    return section('about', 'About', '',
      row({
        keys: 'version build about',
        label: 'Yoph Suite',
        desc: '',
        control: `<span class="chip">Version ${UI.version}</span>`,
      }) +
      row({
        keys: 'privacy storage about',
        label: 'Storage',
        desc: 'Where your work lives.',
        control: `<a class="btn ghost sm" href="help.html#/privacy">Read more</a>`,
      }) +
      row({
        keys: 'status uptime outage trouble about',
        label: 'Status',
        desc: 'Is Yoph up, and what changed lately.',
        control: `<a class="btn ghost sm" href="status.html">Open status</a>`,
      }) +
      row({
        keys: 'download desktop app windows mac installer about',
        label: 'Desktop app',
        desc: 'Windows and macOS installers.',
        control: `<a class="btn ghost sm" href="downloads.html">Downloads</a>`,
      }) +
      row({
        keys: 'help docs about',
        label: 'Help',
        desc: '',
        control: `<a class="btn ghost sm" href="help.html">Open help</a>`,
      }) +
      row({
        keys: 'reset preferences defaults about',
        label: 'Reset preferences',
        desc: 'Resets most preferences.',
        control: `<button class="btn outline sm" id="reset-prefs" type="button">Reset</button>`,
      }));
  }

  function render() {
    body.innerHTML = [(typeof AccountSection !== 'undefined' ? AccountSection.html() : ''),
      appearanceHTML(), writingHTML(), imagesHTML(), chatsHTML(), assistantHTML(), plannerHTML(), calendarHTML(), historyHTML(), dataHTML(), aboutHTML(),
      `<div class="settings-save"><span class="hint" id="save-hint">Changes are kept until you save.</span>
        <button class="btn primary" id="save-settings" type="button">Save changes</button></div>`].join('');
    toc.innerHTML = SECTIONS.map(([id, title]) => `<a href="#s-${id}" data-toc="${id}">${title}</a>`).join('');
    renderUsage();
    wireAssistant();
    if (typeof AccountSection !== 'undefined') AccountSection.wire();
    wireSaveBar();
  }

  async function renderUsage() {
    const text = document.getElementById('usage-text');
    if (!text) return;
    if (typeof Cloud === 'undefined' || !Cloud.signedIn) {
      text.textContent = 'Sign in to see it.';
      return;
    }
    try {
      const list = await Cloud.call('files.list');
      const files = (list.files || []).filter(file => file.type !== 'folder');
      const bytes = files.reduce((total, file) => total + Number(file.size || 0), 0);
      const limit = UI.fmtBytes(ACCOUNT_LIMIT).replace('.0 MB', ' MB');
      text.textContent = `${UI.fmtBytes(bytes)} out of ${limit} in ${files.length} file${files.length === 1 ? '' : 's'}`;
    } catch (err) {
      text.textContent = 'Could not measure it just now.';
    }
  }

  function wireSaveBar() {
    const button = document.getElementById('save-settings');
    const hint = document.getElementById('save-hint');
    if (!button) return;
    const pending = () => prefs.pending()
      + (typeof AccountSection !== 'undefined' && AccountSection.pending ? AccountSection.pending() : 0);
    const paint = () => {
      const count = pending();
      hint.textContent = count ? `${count} change${count === 1 ? '' : 's'} not saved yet.` : 'Everything is saved.';
      button.disabled = count === 0 || savingSettings;
    };
    paint();
    document.addEventListener('prefs-change', paint);
    if (!leaveWarned) {
      leaveWarned = true;
      window.addEventListener('beforeunload', event => {
        if (!savingSettings && !pending()) return;
        event.preventDefault();
        event.returnValue = savingSettings ? 'Settings are still saving.' : 'You have unsaved settings.';
        return event.returnValue;
      });
    }
    button.addEventListener('click', async () => {
      savingSettings = true;
      button.disabled = true;
      button.textContent = 'Saving…';
      try {
        if (typeof AccountSection !== 'undefined' && AccountSection.save) await AccountSection.save();
        await prefs.commit();
        UI.toast('Settings saved.');
        hint.textContent = 'Everything is saved.';
      } catch (err) {
        UI.toast(err.message);
      } finally {
        savingSettings = false;
        button.textContent = 'Save changes';
        paint();
      }
    });
  }

  function wireAssistant() {
    const keyInput = document.getElementById('ai-key');
    const modelInput = document.getElementById('ai-model');
    const providerSelect = document.getElementById('ai-provider');
    const baseInput = document.getElementById('ai-base');
    const status = document.getElementById('ai-status');
    if (!keyInput || !providerSelect) return;

    const refresh = () => {
      const cfg = UI.aiConfig();
      const own = cfg.provider !== 'builtin';
      keyInput.disabled = !own;
      modelInput.disabled = !own;
      baseInput.disabled = cfg.provider !== 'custom';
      keyInput.placeholder = own ? 'Paste your key' : 'No key needed';
      baseInput.value = cfg.provider === 'custom' ? cfg.base : (cfg.providerInfo.base || '');
      modelInput.value = own ? cfg.model : 'Built-in model';
      status.textContent = !own ? 'Built-in assistant' : (cfg.key ? 'Your key' : 'No key yet');
    };

    providerSelect.addEventListener('change', () => {
      const provider = providerSelect.value;
      const info = UI.providers()[provider] || {};
      UI.saveAIConfig({ provider, model: info.model || '', base: info.base || '', key: provider === 'builtin' ? '' : UI.aiConfig().key });
      refresh();
    });

    keyInput.addEventListener('focus', () => { if (keyInput.value.startsWith('••')) keyInput.value = ''; });
    keyInput.addEventListener('change', () => {
      const value = keyInput.value.trim();
      if (!value || value.startsWith('••')) return;
      UI.saveAIConfig({ key: value });
      keyInput.value = '••••••••••••';
      status.textContent = 'Key saved';
      UI.toast('Key saved');
    });

    baseInput.addEventListener('change', () => {
      UI.saveAIConfig({ base: baseInput.value.trim() });
      UI.toast('Endpoint saved');
    });

    modelInput.addEventListener('change', () => {
      const model = modelInput.value.trim();
      if (!model) return;
      UI.saveAIConfig({ model });
      UI.toast('Model set to ' + model);
    });
  }

  function railAppsPopup() {
    const apps = UI.railAppChoices();
    const byId = Object.fromEntries(apps.map(app => [app.id, app]));
    let chosen = UI.railApps();
    let dragState = null;
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <h2>Sidebar apps</h2>
      <div class="body">
        <p class="hint" style="margin-bottom:12px">Pick one to six apps and drag to reorder. Files, Settings and Help stay fixed. This changes the desktop rail only.</p>
        <div class="rail-pick-head"><span>In the rail</span><span id="rail-pick-count"></span></div>
        <div class="rail-pick-list" id="rail-pick-selected"></div>
        <div class="rail-pick-head"><span>Other apps</span><span id="rail-pick-available-count"></span></div>
        <div class="rail-pick-list" id="rail-pick-available"></div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-close="1">Cancel</button>
        <button class="btn primary" data-ok="1">Save apps</button>
      </div>
    </div>`;
    document.body.appendChild(scrim);
    const close = () => scrim.remove();
    scrim.addEventListener('click', event => {
      if (event.target === scrim || event.target.closest('[data-close]')) close();
    });

    const selectedHost = scrim.querySelector('#rail-pick-selected');
    const availableHost = scrim.querySelector('#rail-pick-available');
    const count = scrim.querySelector('#rail-pick-count');
    const availableCount = scrim.querySelector('#rail-pick-available-count');
    const ok = scrim.querySelector('[data-ok]');

    const paint = () => {
      selectedHost.innerHTML = chosen.map((id, index) => {
        const app = byId[id];
        return `<div class="rail-pick-item" data-app="${id}">
          <span class="rail-pick-num">${index + 1}</span>
          <button class="rail-pick-btn handle" type="button" data-drag="${id}"
            title="Drag to reorder" aria-label="Drag ${UI.esc(app.label)} to reorder. Press Up or Down to move it.">${UI.icon('drag', 16)}</button>
          <span class="rail-pick-ic">${UI.icon(app.ic)}</span>
          <span class="rail-pick-name">${UI.esc(app.label)}</span>
          <span class="rail-pick-actions">
            <button class="rail-pick-btn" type="button" data-remove="${id}"
              title="Remove" aria-label="Remove ${UI.esc(app.label)}"${chosen.length === 1 ? ' disabled' : ''}>${UI.icon('close', 14)}</button>
          </span>
        </div>`;
      }).join('');
      const rest = apps.filter(app => !chosen.includes(app.id));
      availableHost.innerHTML = rest.length
        ? rest.map(app => `<div class="rail-pick-item is-available">
            <span class="rail-pick-ic">${UI.icon(app.ic)}</span>
            <span class="rail-pick-name">${UI.esc(app.label)}</span>
            <button class="rail-pick-btn add" type="button" data-add="${app.id}"
              title="Pin" aria-label="Pin ${UI.esc(app.label)}">${UI.icon('plus', 16)}</button>
          </div>`).join('')
        : '<div class="hint">Every app is in the rail.</div>';
      count.textContent = chosen.length + ' of 6';
      availableCount.textContent = rest.length + ' left';
      ok.disabled = chosen.length < 1;
    };

    const numberItems = () => {
      selectedHost.querySelectorAll('.rail-pick-item').forEach((item, index) => {
        const number = item.querySelector('.rail-pick-num');
        if (number) number.textContent = index + 1;
      });
    };

    function startDrag(event, handle) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const item = handle.closest('.rail-pick-item');
      if (!item) return;
      event.preventDefault();
      dragState = { item, handle, pointerId: event.pointerId, order: chosen.slice() };
      try { handle.setPointerCapture(event.pointerId); } catch (_) {}
      item.classList.add('is-dragging');
      document.body.classList.add('rail-dragging');
      document.addEventListener('pointermove', onDragMove, { passive: false });
      document.addEventListener('pointerup', onDragEnd);
      document.addEventListener('pointercancel', onDragCancel);
    }

    function onDragMove(event) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      event.preventDefault();
      const items = [...selectedHost.querySelectorAll('.rail-pick-item')].filter(item => item !== dragState.item);
      const before = items.find(item => {
        const box = item.getBoundingClientRect();
        return event.clientY < box.top + box.height / 2;
      });
      if (before) {
        if (dragState.item.nextElementSibling !== before) selectedHost.insertBefore(dragState.item, before);
      } else if (selectedHost.lastElementChild !== dragState.item) {
        selectedHost.appendChild(dragState.item);
      }
      numberItems();
    }

    function stopDrag() {
      if (!dragState) return;
      dragState.item.classList.remove('is-dragging');
      document.body.classList.remove('rail-dragging');
      document.removeEventListener('pointermove', onDragMove);
      document.removeEventListener('pointerup', onDragEnd);
      document.removeEventListener('pointercancel', onDragCancel);
      try { dragState.handle.releasePointerCapture(dragState.pointerId); } catch (_) {}
      dragState = null;
    }

    function onDragEnd(event) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const order = dragState.order;
      stopDrag();
      const next = [...selectedHost.querySelectorAll('.rail-pick-item')].map(item => item.dataset.app);
      const changed = next.some((id, index) => id !== order[index]);
      chosen = next;
      if (changed) paint();
      else numberItems();
    }

    function onDragCancel(event) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      stopDrag();
      paint();
    }

    selectedHost.addEventListener('pointerdown', event => {
      const handle = event.target.closest('[data-drag]');
      if (handle) startDrag(event, handle);
    });

    selectedHost.addEventListener('keydown', event => {
      const handle = event.target.closest('[data-drag]');
      if (!handle || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
      event.preventDefault();
      const id = handle.dataset.drag;
      const index = chosen.indexOf(id);
      const next = index + (event.key === 'ArrowUp' ? -1 : 1);
      if (index === -1 || next < 0 || next >= chosen.length) return;
      [chosen[index], chosen[next]] = [chosen[next], chosen[index]];
      paint();
      selectedHost.querySelector(`[data-drag="${id}"]`)?.focus();
    });

    scrim.querySelector('.body').addEventListener('click', event => {
      const remove = event.target.closest('[data-remove]');
      if (remove) {
        if (chosen.length <= 1) return UI.toast('Keep at least one app in the rail.');
        chosen = chosen.filter(id => id !== remove.dataset.remove);
        paint();
        return;
      }
      const add = event.target.closest('[data-add]');
      if (add && chosen.length < 6) {
        chosen.push(add.dataset.add);
        paint();
      }
    });

    ok.addEventListener('click', () => {
      if (chosen.length < 1) return;
      prefs.stage('railApps', chosen.join(','));
      close();
      UI.toast('Sidebar apps updated. Save changes to keep them.');
    });

    paint();
  }

  async function toggleChatNotify() {
    if (typeof ChatNotify === 'undefined') return;
    const permission = ChatNotify.permission();
    if (permission === 'unsupported') return UI.toast('This browser does not support notifications.');
    if (permission === 'denied') return UI.toast('Allow notifications for this site in your browser settings.');
    if (permission === 'default') {
      const result = await ChatNotify.request();
      if (result === 'granted') {
        render();
        UI.toast('Desktop notifications are on.');
      } else if (result === 'denied') {
        render();
        UI.toast('Notifications are blocked in the browser.');
      } else {
        UI.toast('Notifications were not enabled.');
      }
      return;
    }
    ChatNotify.setEnabled(!ChatNotify.enabled());
    render();
    UI.toast(ChatNotify.enabled() ? 'Desktop notifications are on.' : 'Desktop notifications are off.');
  }

  body.addEventListener('click', e => {
    const segBtn = e.target.closest('[data-seg] button');
    if (segBtn) {
      const group = segBtn.closest('[data-seg]');
      const name = group.dataset.seg;
      const value = segBtn.dataset.value;
      if (name === 'theme') UI.theme.set(value);
      else if (name === 'access') UI.saveAIConfig({ access: value });
      else if (name === 'chatAccess') UI.saveAIConfig({ chatAccess: value });
      else prefs.stage(name, value);
      group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === segBtn));
      return;
    }

    const toggle = e.target.closest('[data-switch]');
    if (toggle) {
      const name = toggle.dataset.switch;
      const on = !toggle.classList.contains('on');
      if (name === 'motion') prefs.stage('motion', on ? 'reduced' : 'full');
      else prefs.stage(name, on ? 'on' : 'off');
      toggle.classList.toggle('on', on);
      toggle.setAttribute('aria-checked', String(on));
      return;
    }

    if (e.target.closest('#rail-apps')) { railAppsPopup(); return; }
    if (e.target.closest('#chat-notify')) { toggleChatNotify(); return; }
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
      body: `The backup's ${count} file${count === 1 ? '' : 's'} are written back. A matching path is replaced; files not in the backup stay.`,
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
      body: "Signs this browser out and clears its local copy and preferences. Files in your account stay.",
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

  /* The title bar sticks, so the section list has to start below it. */
  function measureHead() {
    const head = document.querySelector('.page-head.sticky-head');
    if (head) document.documentElement.style.setProperty('--head-h', head.offsetHeight + 'px');
  }

  UI.boot().then(() => {
    render();
    measureHead();
    highlightToc();
    const jump = () => {
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ block: 'start' });
    };
    if (location.hash) requestAnimationFrame(jump);
    window.addEventListener('hashchange', jump);
    window.addEventListener('resize', measureHead);
    window.addEventListener('scroll', highlightToc, { passive: true });
  });
})();
