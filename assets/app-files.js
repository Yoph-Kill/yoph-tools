/* File manager: one search over the whole library, drag to move, drag in to
 * import. Files are opened in the tool that owns them; /data stays private. */
(() => {
  const table = document.getElementById('table');
  const crumbs = document.getElementById('crumbs');
  const preview = document.getElementById('preview');
  const searchInput = document.getElementById('search');

  const HIDDEN = ['/data'];
  const TEXT = /\.(txt|md|json|js|css|html|py|csv|log|yophchat|ics|yophcal|yophtime)$/i;
  const TEXT_UPLOAD = /\.(txt|md|json|js|css|html|py|csv|log|yophdoc|yophpaint|yophform|yophchat|ics|yophcal|yophtime)$/i;
  const IMAGE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
  const SYSTEM_DIRS = ['/', '/documents', '/drawings', '/Images', '/chats', '/Forms'];
  const MAX_UPLOAD = 15 * 1024 * 1024;
  const MIME = {
    '.txt': 'text/plain', '.md': 'text/markdown', '.json': 'application/json',
    '.csv': 'text/csv', '.log': 'text/plain', '.yophdoc': 'text/html',
    '.yophpaint': 'application/json', '.yophform': 'application/json', '.yophchat': 'application/json',
    '.ics': 'text/calendar', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  };

  const OPENERS = [
    {
      id: 'word', label: 'Word', icon: 'word', test: /\.(yophdoc|md)$/i,
      url: path => 'word-editor.html?doc=' + encodeURIComponent(path),
    },
    {
      id: 'forms', label: 'Forms', icon: 'quiz', test: /\.yophform$/i,
      url: path => 'form-editor.html?file=' + encodeURIComponent(path),
    },
    {
      id: 'paint', label: 'Paint', icon: 'paint', test: /\.yophpaint$/i,
      url: path => 'paint-canvas.html?doc=' + encodeURIComponent(path),
    },
    {
      id: 'ai', label: 'Yoph AI', icon: 'ai', test: /\.yophchat$/i,
      url: path => {
        const chat = VFS.readJSON(path, null);
        return 'ai.html' + (chat && chat.id ? '?chat=' + encodeURIComponent(chat.id) : '');
      },
    },
    {
      id: 'calendar', label: 'Calendar', icon: 'calendar', test: /\.(ics|yophcal|yophtime)$/i,
      url: () => 'calendar.html',
    },
    {
      id: 'text', label: 'Text', icon: 'text', test: TEXT,
      url: path => 'text-editor.html?file=' + encodeURIComponent(path),
    },
  ];

  let dir = '/';
  let selected = null;
  let query = '';

  const join = (dirPath, name) => (dirPath === '/' ? '/' + name : dirPath + '/' + name);
  const base = path => path.slice(path.lastIndexOf('/') + 1);
  const extOf = name => { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i).toLowerCase() : ''; };
  const hidden = path => HIDDEN.some(h => path === h || path.startsWith(h + '/'));

  function isTextUpload(file) {
    return TEXT_UPLOAD.test(file.name) || /^text\//i.test(file.type)
      || /^(application\/(json|xml|javascript|x-yaml|yaml))$/i.test(file.type);
  }

  function entries(path) {
    return VFS.children(path).filter(e => !hidden(e.path));
  }

  function allFiles() {
    return VFS.files().filter(p => !hidden(p)).map(p => {
      const stat = VFS.stat(p);
      return { path: p, name: base(p), dir: false, size: stat ? stat.size : 0, mtime: stat ? stat.mtime : 0 };
    });
  }

  function rows() {
    if (query) {
      const needle = query.toLowerCase();
      return allFiles().filter(f => f.name.toLowerCase().includes(needle) || f.path.toLowerCase().includes(needle));
    }
    return entries(dir);
  }

  function renderCrumbs() {
    const parts = dir.split('/').filter(Boolean);
    let acc = '';
    const bits = [`<button data-go="/" class="${parts.length ? '' : 'here'}">Files</button>`];
    parts.forEach((part, i) => {
      acc += '/' + part;
      bits.push(`<span>/</span><button data-go="${acc}" class="${i === parts.length - 1 ? 'here' : ''}">${UI.esc(part)}</button>`);
    });
    crumbs.innerHTML = bits.join('');
    crumbs.querySelectorAll('[data-go]').forEach(btn => {
      btn.addEventListener('click', () => { dir = btn.dataset.go; selected = null; query = ''; searchInput.value = ''; render(); });
      btn.addEventListener('dragover', e => { e.preventDefault(); crumbs.classList.add('dropping'); });
      btn.addEventListener('dragleave', () => crumbs.classList.remove('dropping'));
      btn.addEventListener('drop', e => {
        e.preventDefault();
        crumbs.classList.remove('dropping');
        const from = e.dataTransfer.getData('text/yoph-path');
        if (from) move(from, btn.dataset.go);
      });
    });
  }

  const lockedOf = entry => entry.dir && SYSTEM_DIRS.includes(entry.path);

  function renderTable() {
    const list = rows();
    if (!list.length) {
      table.innerHTML = `<div class="file-head"><span>Name</span><span class="sz">Size</span><span class="dt">Modified</span></div>`
        + `<div class="empty" style="border:0">${query ? 'No matches.' : 'Nothing here. Drop a file to add one.'}</div>`;
      return;
    }
    table.innerHTML = `<div class="file-head"><span>Name</span><span class="sz">Size</span><span class="dt">Modified</span></div>` + list.map(entry => `
      <div class="file-row${selected === entry.path ? ' on' : ''}${lockedOf(entry) ? ' locked' : ''}" data-path="${UI.esc(entry.path)}" data-dir="${entry.dir ? 1 : 0}" draggable="${lockedOf(entry) ? 'false' : 'true'}">
        <div class="nm">${UI.icon(entry.dir ? 'folder' : iconFor(entry.name))}<span>${UI.esc(entry.name)}</span>
          ${query && !entry.dir ? `<span class="badge">${UI.esc(entry.path.slice(0, entry.path.lastIndexOf('/')) || '/')}</span>` : ''}</div>
        <div class="sz">${entry.dir ? '—' : UI.fmtBytes(entry.size)}</div>
        <div class="dt">${entry.dir && !SYSTEM_DIRS.includes(entry.path)
          ? `<button class="btn sm danger-soft folder-del" data-drop-dir="${UI.esc(entry.path)}" title="Delete this folder">${UI.icon('trash', 15)}<span>Delete</span></button>`
          : UI.fmtDate(entry.mtime)}</div>
      </div>`).join('');

    table.querySelectorAll('.file-row').forEach(row => {
      const path = row.dataset.path;
      row.addEventListener('click', () => {
        if (row.dataset.dir === '1') { dir = path; selected = null; query = ''; searchInput.value = ''; render(); return; }
        if (selected === path) return;
        selected = path;
        renderTable();
        renderPreview();
      });
      row.addEventListener('dblclick', () => {
        if (row.dataset.dir === '1') return;
        if (IMAGE.test(path)) openImage(path);
        else openInTool(path);
      });
      const drop = row.querySelector('[data-drop-dir]');
      if (drop) {
        drop.addEventListener('click', async e => {
          e.stopPropagation();
          const ok = await UI.confirm({
            title: 'Delete folder?',
            body: UI.esc(path) + ' and everything inside it will be deleted. This cannot be undone.',
            confirm: 'Delete folder',
            danger: true,
          });
          if (!ok) return;
          await VFS.remove(path);
          if (dir === path) dir = '/';
          selected = null;
          render();
        });
      }
      row.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/yoph-path', path);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      if (row.dataset.dir === '1') {
        row.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
        row.addEventListener('drop', e => {
          e.preventDefault();
          const from = e.dataTransfer.getData('text/yoph-path');
          if (from) move(from, path);
        });
      }
    });
  }

  function iconFor(name) {
    if (/\.yophpaint$/i.test(name)) return 'paint';
    if (/\.yophform$/i.test(name)) return 'quiz';
    if (/\.(yophdoc|md)$/i.test(name)) return 'word';
    if (/\.yophchat$/i.test(name)) return 'ai';
    if (/\.txt$/i.test(name)) return 'text';
    return 'file';
  }

  function appsFor(path) {
    return OPENERS.filter(app => app.test.test(path));
  }

  async function chooseApp(path) {
    const apps = appsFor(path);
    if (!apps.length) return UI.toast('No app opens this file.');
    const pick = await UI.choose({
      title: 'Open ' + UI.esc(base(path)) + ' in…',
      options: apps.map(app => ({ label: app.label, icon: app.icon, value: app.id })),
    });
    if (!pick) return;
    const app = apps.find(item => item.id === pick);
    if (app) location.href = app.url(path);
  }

  async function download(path) {
    const meta = VFS.meta(path);
    const mime = MIME[extOf(path)] || (meta && meta.mime) || '';
    const binary = /^(image|audio)\//i.test(mime) || /^application\/pdf$/i.test(mime);
    /* A picture or a sound comes down as its own bytes, not as base64. */
    if (meta && meta.id && binary) {
      const url = await VFS.link(path).catch(() => null);
      if (url) {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error('Could not fetch that file.');
          saveBlob(await res.blob(), base(path));
          return;
        } catch (err) { UI.toast(err.message || 'Could not fetch that file.'); return; }
      }
    }
    let body = VFS.read(path);
    if (body == null || (body === '' && meta && meta.remote)) {
      try { body = await VFS.hydrate(path); }
      catch (err) { UI.toast(err.message || 'Could not fetch that file.'); return; }
    }
    if (body == null) return;
    const blob = ImageTools.blobFromContent(body, mime);
    saveBlob(blob, base(path));
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* A drawing exports as a PNG from here, which is the only place the suite
   * lets a file leave the browser. */
  function exportPng(path) {
    const doc = VFS.readJSON(path, null);
    if (!doc) return;
    const off = document.createElement('canvas');
    off.width = doc.width || 1200;
    off.height = doc.height || 800;
    PaintRender.drawDoc(off, doc);
    const a = document.createElement('a');
    a.href = off.toDataURL('image/png');
    a.download = base(path).replace(/\.yophpaint$/i, '') + '.png';
    a.click();
  }

  async function openImage(path) {
    /* A link shows the picture straight from the browser's cache. The data
       URL path stays for a backend that has no links yet. */
    let src = VFS.read(path);
    if (!src || !/^data:image\//i.test(src)) {
      src = await VFS.link(path).catch(() => null);
    }
    if (!src) {
      try { src = await VFS.hydrate(path); } catch (_) { src = VFS.read(path); }
    }
    if (!src || !/^(data:image\/|https?:)/i.test(src)) return UI.toast('That image is not ready yet.');
    if (typeof ImageViewer !== 'undefined') ImageViewer.open(src, base(path));
  }

  async function openInTool(path) {
    if (VFS.meta(path) && VFS.meta(path).remote && VFS.read(path) === '') {
      try { await VFS.hydrate(path); }
      catch (err) { return UI.toast(err.message || 'Could not fetch that file.'); }
    }
    if (/\.yophform$/i.test(path)) {
      const target = VFS.canWrite(path) ? 'form-editor.html?file=' : 'form-responses.html?file=';
      return void (location.href = target + encodeURIComponent(path));
    }
    if (/\.yophpaint$/i.test(path)) return void (location.href = 'paint-canvas.html?doc=' + encodeURIComponent(path));
    if (/\.(yophdoc|md)$/i.test(path)) return void (location.href = 'word-editor.html?doc=' + encodeURIComponent(path));
    if (/\.txt$/i.test(path)) return void (location.href = 'text-editor.html?file=' + encodeURIComponent(path));
    if (/\.yophchat$/i.test(path)) {
      const chat = VFS.readJSON(path, null);
      return void (location.href = 'ai.html' + (chat && chat.id ? '?chat=' + encodeURIComponent(chat.id) : ''));
    }
    if (/\.(html|json|csv|log|js|css|py)$/i.test(path)) {
      selected = path;
      renderTable();
      renderPreview();
      return UI.toast('Previewing ' + base(path) + '.');
    }
    UI.toast('No app opens this file.');
  }

  /* The actions appear the moment a row is picked; the picture is built after
     a beat, so clicking through a list does not draw a preview per click. */
  let previewToken = 0;

  function chatPreview(body) {
    let doc;
    try { doc = JSON.parse(body); } catch (_) { return ''; }
    const messages = Array.isArray(doc.messages) ? doc.messages : [];
    if (!messages.length) return `<div class="pv-empty">This chat is empty.</div>`;
    return '<div class="pv-chat">' + messages.map(message => {
      if (message.role === 'tool') {
        return `<div class="pv-chat-tool">${UI.icon('check', 12)}<span>${UI.esc(message.name || 'tool')}</span></div>`;
      }
      const who = message.role === 'user' ? 'you' : message.role === 'error' ? 'error' : 'ai';
      return `<div class="pv-chat-row ${who}"><div class="pv-chat-bubble">${UI.esc(String(message.text || ''))}</div></div>`;
    }).join('') + '</div>';
  }

  function previewBody(path) {
    const body = VFS.read(path) || '';
    if (/\.yophform$/i.test(path)) {
      const form = VFS.readJSON(path, null);
      if (!form) return '<div class="pv-empty">No preview for this form.</div>';
      return `<div class="pv-body form-preview"><div class="form-preview-title">${UI.esc(form.title || 'Untitled form')}</div>
        <div class="form-preview-meta">${(form.questions || []).length} questions · ${(form.responses || []).length} responses${form.accepting === false ? ' · Closed' : ''}</div>
        ${(form.questions || []).map((question, index) => `<div class="form-preview-q"><b>${index + 1}.</b> ${UI.esc(question.label || 'Question')} <small>${UI.esc(question.type === 'text' ? 'Text' : (question.multiple ? 'Multiple choice' : 'Choice'))}</small></div>`).join('') || '<div class="muted">No questions yet.</div>'}</div>`;
    }
    if (IMAGE.test(path) && /^data:image\//i.test(body)) return `<div class="pv-body" style="padding:12px"><img src="${UI.esc(body)}" alt="${UI.esc(base(path))}" style="max-width:100%;height:auto;display:block;margin:auto"></div>`;
    if (/\.yophpaint$/i.test(path)) {
      const doc = VFS.readJSON(path, null);
      setTimeout(() => {
        const c = document.getElementById('thumb');
        if (c && doc) { try { PaintRender.thumbnail(c, doc, 340, 230); } catch (_) {} }
      }, 0);
      return '<div class="pv-body" style="padding:12px"><canvas id="thumb" width="340" height="230" style="width:100%;background:#fff"></canvas></div>';
    }
    if (/\.yophchat$/i.test(path)) return '<div class="pv-body">' + chatPreview(body) + '</div>';
    if (/\.(html|yophdoc)$/i.test(path)) {
      setTimeout(() => { const frame = document.getElementById('pv-frame'); if (frame) frame.srcdoc = body; }, 0);
      return '<div class="pv-body"><iframe id="pv-frame" sandbox="allow-same-origin" title="preview"></iframe></div>';
    }
    if (TEXT.test(path)) return `<div class="pv-body"><pre>${UI.esc(body.slice(0, 20000))}</pre></div>`;
    return '<div class="pv-empty">No preview for this file.</div>';
  }

  async function renderPreview() {
    const token = ++previewToken;
    if (!selected) {
      preview.innerHTML = `<div class="pv-empty">${UI.icon('file', 22)}<div style="margin-top:10px">Select a file.</div></div>`;
      return;
    }
    const path = selected;
    const record = VFS.meta(path);
    const owned = !record || record.access === 'owner';
    const paint = /\.yophpaint$/i.test(path);
    const actions = `
      <div class="pv-head">
        ${record && record.owner && record.access !== 'owner'
          ? `<span class="pv-owner">${Cloud.avatar(record.owner, 20)}<span>${UI.esc(Cloud.nameOf(record.owner))}</span></span>` : ''}
        <span class="grow"></span>
        <button class="btn icon" data-act="open" title="Open with…">${UI.icon('open')}</button>
        <button class="btn icon" data-act="share" title="Share">${UI.icon('share')}</button>
        ${owned ? `<button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>` : ''}
        ${paint ? `<button class="btn icon" data-act="png" title="Export PNG">${UI.icon('image')}</button>` : ''}
        <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
        <button class="btn icon" data-act="delete" title="${owned ? 'Delete' : 'Remove from my files'}">${UI.icon('trash')}</button>
      </div>`;

    preview.innerHTML = actions + '<div class="pv-body"><div class="pv-loading">Loading preview…</div></div>';
    if (record && record.remote && VFS.read(path) === '') {
      try { await VFS.hydrate(path); }
      catch (err) {
        if (token !== previewToken || selected !== path) return;
        preview.innerHTML = actions + `<div class="pv-empty">${UI.icon('warning', 22)}<div style="margin-top:10px">${UI.esc(err.message || 'Could not fetch that file.')}</div></div>`;
        return;
      }
    }
    setTimeout(() => {
      if (token !== previewToken || selected !== path) return;
      const holder = preview.querySelector('.pv-body');
      if (!holder) return;
      holder.outerHTML = previewBody(path);
      const picture = preview.querySelector('.pv-body img');
      if (picture && IMAGE.test(path)) picture.addEventListener('click', () => openImage(path));
    }, 90);

    preview.querySelectorAll('[data-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        if (act === 'open') chooseApp(path);
        if (act === 'download') download(path);
        if (act === 'png') exportPng(path);
        if (act === 'rename') rename(path);
        if (act === 'share') { Share.open(path); return; }
        if (act === 'delete') {
          const ok = await UI.confirm({
            title: owned ? 'Delete file?' : 'Remove from my files?',
            body: owned ? UI.esc(base(path)) + ' will be deleted. This cannot be undone.'
              : UI.esc(base(path)) + ' will be removed from your list. The owner keeps their copy.',
            confirm: owned ? 'Delete' : 'Remove',
            danger: true,
          });
          if (!ok) return;
          await VFS.remove(path);
          selected = null;
          render();
        }
      });
    });
  }

  function render() {
    renderCrumbs();
    renderTable();
    renderPreview();
  }

  /* actions -------------------------------------------------------------- */
  async function rename(path) {
    if (SYSTEM_DIRS.includes(path)) return UI.toast('System folders keep their names.');
    const name = base(path);
    const next = await UI.prompt({ title: 'Rename', label: 'Name', value: name, confirm: 'Rename' });
    if (!next || next === name) return;
    const problem = checkName(next, path);
    if (problem) return UI.toast(problem);
    const target = join(path.slice(0, path.lastIndexOf('/')) || '/', next);
    if (VFS.stat(target)) return UI.toast('Name already in use.');
    await VFS.rename(path, target);
    if (selected === path) selected = target;
    render();
  }

  /* The extension decides which app opens a file, so a rename may change the
   * name but never the type, and never smuggle a path separator in. */
  function checkName(next, path) {
    if (/[\\/]/.test(next)) return 'Names cannot contain slashes.';
    if (next.startsWith('.')) return 'Names cannot start with a dot.';
    if (extOf(next) !== extOf(base(path))) return 'Keep the ' + (extOf(base(path)) || 'current') + ' extension.';
    if (extOf(next) === '.yophdoc' && /\.(md|txt|html)\./i.test(next)) return 'That name hides a second extension.';
    return '';
  }

  async function move(from, toDir) {
    if (from === toDir) return;
    if (SYSTEM_DIRS.includes(from)) return UI.toast('System folders stay where they are.');
    if (toDir === from || toDir.startsWith(from + '/')) return UI.toast('A folder cannot move inside itself.');
    const target = join(toDir, base(from));
    if (target === from) return;
    if (VFS.stat(target)) return UI.toast('Name already in use there.');
    await VFS.rename(from, target);
    if (selected === from) selected = target;
    render();
    UI.toast('Moved to ' + (toDir === '/' ? 'Files' : toDir));
  }

  async function newFolder() {
    const name = await UI.prompt({ title: 'New folder', label: 'Name', placeholder: 'Folder name', confirm: 'Create' });
    if (!name) return;
    if (/[\\/]/.test(name)) return UI.toast('Names cannot contain slashes.');
    const path = join(dir, name);
    if (VFS.stat(path)) return UI.toast('Name already in use.');
    await VFS.mkdir(path);
    render();
  }

  function importFiles(files, targetDir) {
    const list = [...files];
    if (!list.length) return;
    let done = 0;
    const next = async () => {
      for (const file of list) {
        if (file.size > MAX_UPLOAD) { UI.toast(file.name + ' is over 15 MB.'); continue; }
        const path = join(targetDir, file.name);
        if (VFS.stat(path)) {
          const ok = await UI.confirm({ title: 'Replace ' + file.name + '?', body: 'That name is already here.', confirm: 'Replace', danger: true });
          if (!ok) continue;
        }
        const imageUpload = ImageTools.isImage(file.name, file.type);
        const busyDone = imageUpload ? UI.busy('Uploading image…') : null;
        try {
          const prepared = isTextUpload(file)
            ? { content: await file.text(), name: file.name, size: file.size, converted: false }
            : await ImageTools.prepare(file);
          if (prepared.size > MAX_UPLOAD) { UI.toast(file.name + ' is over 15 MB.'); continue; }
          const target = join(targetDir, prepared.name);
          if (target !== path && VFS.stat(target)) {
            const replace = await UI.confirm({ title: 'Replace ' + prepared.name + '?', body: 'That name is already here.', confirm: 'Replace', danger: true });
            if (!replace) continue;
          }
          await VFS.write(target, prepared.content);
          done++;
          if (prepared.converted) UI.toast(prepared.name + ' converted to WebP.');
          if (prepared.warning) UI.toast('Could not convert ' + file.name + '; the original was kept.');
        } catch (err) {
          UI.toast(err.message || 'Could not import ' + file.name + '.');
        } finally {
          if (busyDone) busyDone();
        }
      }
      render();
      if (done) UI.toast(done === 1 ? 'Imported 1 file' : `Imported ${done} files`);
    };
    next();
  }

  function upload() {
    const picker = document.getElementById('upload-input');
    picker.value = '';
    picker.onchange = () => importFiles(picker.files, dir);
    picker.click();
  }

  /* Drag a file in from the desktop and it lands in the folder on screen. */
  function wireDropZone() {
    ['dragover', 'dragenter'].forEach(type => table.addEventListener(type, e => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      table.classList.add('dropping');
    }));
    table.addEventListener('dragleave', e => { if (!table.contains(e.relatedTarget)) table.classList.remove('dropping'); });
    table.addEventListener('drop', e => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      table.classList.remove('dropping');
      importFiles(e.dataTransfer.files, dir);
    });
  }

  UI.boot().then(() => {
    /* Another device (or the background refresh) changed the tree. */
    document.addEventListener('cloud-changed', () => {
      if (document.body.classList.contains('dragging')) return;
      render();
    });
    document.getElementById('new-folder').innerHTML = UI.icon('folderPlus');
    document.getElementById('upload').innerHTML = UI.icon('upload');
    document.getElementById('new-folder').addEventListener('click', newFolder);
    document.getElementById('upload').addEventListener('click', upload);
    document.getElementById('new-file')?.remove();
    searchInput.addEventListener('input', e => { query = e.target.value.trim(); renderTable(); });
    wireDropZone();
    render();
  });
})();
