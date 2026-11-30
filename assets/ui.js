/* Shared shell: navigation, toasts, dialogs, storage meter, boot. */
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
    folder: '<path d="M3 7h6l2 2h10v11H3z"/>',
    file: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
    download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4"/><path d="M5 19h14"/>',
    upload: '<path d="M12 20V9m0 0 4 4m-4-4-4 4"/><path d="M5 5h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3"/><path d="M8 14h8v7H8z"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>',
    open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v6H4V6h6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="M13.5 5.5 18.5 10.5"/>',
    undo: '<path d="M9 7H5V3"/><path d="M5 7a8 8 0 1 1-1 8"/>',
    brush: '<path d="M4 20s3-1 5-3 3-6 3-6l4 4s-4 1-6 3-3 5-3 5z"/><path d="M14 8l6-4-4 6"/>',
    eraser: '<path d="M7 20h13"/><path d="M9 17 4 12l8-8 6 6-9 7z"/>',
    line: '<path d="M4 20 20 4"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    fill: '<path d="M5 12 12 5l7 7-7 7z"/><path d="M9 20h11"/>',
  };

  function icon(name, size) {
    const body = ICONS[name] || ICONS.file;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${size ? ` width="${size}" height="${size}"` : ''} aria-hidden="true">${body}</svg>`;
  }

  // Relative links: the site is served from a subpath on GitHub Pages.
  const NAV = [
    ['index.html', 'Home', 'home'],
    ['word.html', 'Word', 'word'],
    ['planner.html', 'Planner', 'planner'],
    ['calendar.html', 'Calendar', 'calendar'],
    ['timeline.html', 'Timeline', 'timeline'],
    ['paint.html', 'Paint', 'paint'],
    ['ai.html', 'Yoph AI', 'ai'],
  ];
  const NAV_2 = [
    ['files.html', 'Files', 'files'],
    ['help.html', 'Help', 'help'],
  ];

  function currentFile() {
    const file = location.pathname.split('/').pop() || 'index.html';
    return file === '' ? 'index.html' : file;
  }

  function railHTML() {
    const here = currentFile();
    const link = ([href, label, ic]) => {
      const file = href;
      const on = file === here ? ' aria-current="page"' : '';
      return `<a href="${href}"${on} title="${label}">${icon(ic)}<span>${label}</span></a>`;
    };
    return `
      <div class="brand">
        <div class="brand-mark">Y</div>
        <div>
          <div class="brand-name">Yoph Suite</div>
          <div class="brand-sub">local only</div>
        </div>
      </div>
      <nav class="nav">${NAV.map(link).join('')}</nav>
      <nav class="nav"><div class="nav-label">Storage</div>${NAV_2.map(link).join('')}</nav>
      <div class="rail-foot">
        <div class="storage" id="storage-meter">
          <div class="storage-row"><span>Cookies</span><span data-bytes>—</span></div>
          <div class="storage-bar"><div class="storage-fill" data-fill></div></div>
          <div class="storage-row" style="margin:7px 0 0"><span data-chunks>—</span><span data-files>—</span></div>
        </div>
      </div>`;
  }

  function toast(message, kind) {
    let host = document.querySelector('.toast-host');
    if (!host) {
      host = document.createElement('div');
      host.className = 'toast-host';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'bad' ? ' bad' : '');
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; }, 2400);
    setTimeout(() => el.remove(), 2800);
  }

  function dialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
    return new Promise(resolve => {
      const back = document.createElement('div');
      back.className = 'modal-backdrop';
      back.innerHTML = `
        <div class="modal card card-pad" role="dialog" aria-modal="true">
          <h3>${title}</h3>
          <div class="muted" style="font-size:13px;margin-top:4px">${body || ''}</div>
          <div class="actions">
            <button class="btn btn-ghost" data-x>${cancel}</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${confirm}</button>
          </div>
        </div>`;
      const close = value => { back.remove(); document.removeEventListener('keydown', key); resolve(value); };
      const key = e => { if (e.key === 'Escape') close(null); if (e.key === 'Enter') close(true); };
      back.querySelector('[data-x]').onclick = () => close(null);
      back.querySelector('[data-ok]').onclick = () => close(true);
      back.onclick = e => { if (e.target === back) close(null); };
      document.addEventListener('keydown', key);
      document.body.appendChild(back);
      setTimeout(() => back.querySelector('[data-ok]').focus(), 30);
    });
  }

  function prompt({ title, label, value = '', placeholder = '', confirm = 'Create' }) {
    return new Promise(resolve => {
      const back = document.createElement('div');
      back.className = 'modal-backdrop';
      back.innerHTML = `
        <div class="modal card card-pad" role="dialog" aria-modal="true">
          <h3>${title}</h3>
          <label class="eyebrow" style="display:block;margin:12px 0 6px">${label}</label>
          <input class="field" data-in value="${value.replace(/"/g, '&quot;')}" placeholder="${placeholder}">
          <div class="actions">
            <button class="btn btn-ghost" data-x>Cancel</button>
            <button class="btn btn-primary" data-ok>${confirm}</button>
          </div>
        </div>`;
      const input = back.querySelector('[data-in]');
      const close = v => { back.remove(); resolve(v); };
      back.querySelector('[data-x]').onclick = () => close(null);
      back.querySelector('[data-ok]').onclick = () => close(input.value.trim() || null);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') close(input.value.trim() || null); if (e.key === 'Escape') close(null); });
      back.onclick = e => { if (e.target === back) close(null); };
      document.body.appendChild(back);
      setTimeout(() => { input.focus(); input.select(); }, 30);
    });
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function renderMeter() {
    const meter = document.getElementById('storage-meter');
    if (!meter || !VFS.ready) return;
    const u = VFS.usage();
    meter.querySelector('[data-bytes]').textContent = fmtBytes(u.bytes);
    meter.querySelector('[data-fill]').style.width = Math.min(100, (u.bytes / u.limit) * 100).toFixed(1) + '%';
    meter.querySelector('[data-chunks]').textContent = u.chunks + ' cookies';
    meter.querySelector('[data-files]').textContent = u.files + ' files';
  }

  async function boot(options = {}) {
    const rail = document.querySelector('.rail');
    if (rail) rail.innerHTML = railHTML();
    try {
      await VFS.init(options.seed || 'seed.json');
    } catch (err) {
      toast('Could not load the cookie store: ' + err.message, 'bad');
    }
    renderMeter();
    VFS.onChange(renderMeter);
    setInterval(renderMeter, 1500);
    document.dispatchEvent(new CustomEvent('vfs-ready'));
    return VFS;
  }

  function mountTopbar({ title, sub, actions }) {
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    bar.innerHTML = `<div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
      <div class="topbar-actions">${actions || ''}</div>`;
  }

  return { icon, boot, toast, dialog, prompt, fmtBytes, renderMeter, mountTopbar, currentFile };
})();
