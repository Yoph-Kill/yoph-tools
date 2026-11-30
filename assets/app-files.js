/* File manager: browse, preview, create, rename, download, delete. */
(() => {
  const table = document.getElementById('table');
  const crumbs = document.getElementById('crumbs');
  const preview = document.getElementById('preview');
  const filterInput = document.getElementById('filter');

  let dir = '/';
  let selected = null;
  let filter = '';

  const TEXT = /\.(txt|md|json|js|css|html|py|yophdoc|csv|log)$/i;

  function join(dirPath, name) {
    return dirPath === '/' ? '/' + name : dirPath + '/' + name;
  }

  function rows() {
    const entries = VFS.children(dir);
    const filtered = filter
      ? entries.filter(e => e.name.toLowerCase().includes(filter.toLowerCase()))
      : entries;
    return filtered;
  }

  function renderCrumbs() {
    const parts = dir.split('/').filter(Boolean);
    let acc = '';
    const bits = [`<button data-go="/" class="${parts.length ? '' : 'here'}">Files</button>`];
    parts.forEach((part, i) => {
      acc += '/' + part;
      const here = i === parts.length - 1;
      bits.push(`<span>/</span><button data-go="${acc}" class="${here ? 'here' : ''}">${UI.esc(part)}</button>`);
    });
    crumbs.innerHTML = bits.join('');
    crumbs.querySelectorAll('[data-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        dir = btn.dataset.go;
        selected = null;
        render();
      });
    });
  }

  function renderTable() {
    const list = rows();
    if (!list.length) {
      table.innerHTML = `<div class="file-head">Name</div><div class="empty" style="border:0">${filter ? 'Nothing matches that filter.' : 'This folder is empty.'}</div>`;
      return;
    }
    table.innerHTML = `<div class="file-head">Name</div>` + list.map(entry => `
      <div class="file-row${selected === entry.path ? ' on' : ''}" data-path="${UI.esc(entry.path)}" data-dir="${entry.dir ? 1 : 0}">
        <div class="nm">${UI.icon(entry.dir ? 'folder' : iconFor(entry.name))}<span>${UI.esc(entry.name)}</span></div>
        <div class="sz">${entry.dir ? '—' : UI.fmtBytes(entry.size)}</div>
        <div class="dt">${UI.fmtDate(entry.mtime)}</div>
      </div>`).join('');

    table.querySelectorAll('.file-row').forEach(row => {
      row.addEventListener('click', () => {
        const path = row.dataset.path;
        if (row.dataset.dir === '1') {
          dir = path;
          selected = null;
          render();
        } else {
          selected = path;
          renderTable();
          renderPreview();
        }
      });
    });
  }

  function iconFor(name) {
    if (/\.yophpaint$/i.test(name)) return 'paint';
    if (/\.(yophdoc|md)$/i.test(name)) return 'word';
    if (/\.html$/i.test(name)) return 'external';
    return 'file';
  }

  function download(path) {
    const body = VFS.read(path);
    if (body == null) return;
    const blob = new Blob([body], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = path.split('/').pop();
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function openInTool(path) {
    if (/\.yophpaint$/i.test(path)) return void (location.href = 'paint-canvas.html?doc=' + encodeURIComponent(path));
    if (/\.(yophdoc|md)$/i.test(path)) return void (location.href = 'word-editor.html?doc=' + encodeURIComponent(path));
    UI.toast('No editor for this file type.');
  }

  function renderPreview() {
    if (!selected) {
      preview.innerHTML = `<div class="pv-empty">${UI.icon('file', 22)}<div style="margin-top:10px">Select a file to preview it.</div></div>`;
      return;
    }
    const name = selected.split('/').pop();
    const body = VFS.read(selected) || '';
    const actions = `
      <div class="pv-head">
        <span class="grow truncate" style="font-weight:550">${UI.esc(name)}</span>
        <button class="btn icon" data-act="open" title="Open">${UI.icon('open')}</button>
        <button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>
        <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
        <button class="btn icon" data-act="delete" title="Delete">${UI.icon('trash')}</button>
      </div>`;

    let bodyHTML = '';
    if (/\.yophpaint$/i.test(selected)) {
      const doc = VFS.readJSON(selected, null);
      bodyHTML = `<div class="pv-body" style="padding:12px"><canvas id="thumb" width="340" height="230" style="width:100%;border-radius:10px;background:#fff"></canvas></div>`;
      setTimeout(() => {
        const c = document.getElementById('thumb');
        if (c && doc) { try { PaintRender.thumbnail(c, doc, 340, 230); } catch (_) {} }
      }, 0);
    } else if (/\.(html|yophdoc)$/i.test(selected)) {
      bodyHTML = `<div class="pv-body"><iframe id="pv-frame" sandbox="allow-same-origin" title="preview"></iframe></div>`;
      setTimeout(() => {
        const frame = document.getElementById('pv-frame');
        if (frame) frame.srcdoc = body;
      }, 0);
    } else if (TEXT.test(selected)) {
      bodyHTML = `<div class="pv-body"><pre>${UI.esc(body.slice(0, 20000))}</pre></div>`;
    } else {
      bodyHTML = `<div class="pv-empty">No preview for this file.</div>`;
    }

    preview.innerHTML = actions + bodyHTML;
    preview.querySelectorAll('[data-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        if (act === 'open') openInTool(selected);
        if (act === 'download') download(selected);
        if (act === 'rename') {
          const next = await UI.prompt({ title: 'Rename', label: 'New name', value: name, confirm: 'Rename' });
          if (!next || next === name) return;
          const target = join(dir, next);
          if (VFS.stat(target)) return UI.toast('That name is taken.');
          await VFS.rename(selected, target);
          selected = target;
          render();
        }
        if (act === 'delete') {
          const ok = await UI.confirm({ title: 'Delete this file?', body: UI.esc(name) + ' is removed for good.', confirm: 'Delete', danger: true });
          if (!ok) return;
          await VFS.remove(selected);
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
  async function newFile() {
    const name = await UI.prompt({ title: 'New file', label: 'Name', placeholder: 'notes.md', confirm: 'Create' });
    if (!name) return;
    const path = join(dir, name);
    if (VFS.stat(path)) return UI.toast('That name is taken.');
    await VFS.write(path, '');
    selected = path;
    render();
  }

  async function newFolder() {
    const name = await UI.prompt({ title: 'New folder', label: 'Name', placeholder: 'archive', confirm: 'Create' });
    if (!name) return;
    const path = join(dir, name);
    if (VFS.stat(path)) return UI.toast('That name is taken.');
    await VFS.mkdir(path);
    render();
  }

  function upload() {
    const picker = document.getElementById('upload-input');
    picker.value = '';
    picker.onchange = async () => {
      const files = [...picker.files];
      for (const file of files) {
        if (file.size > 200 * 1024) { UI.toast(file.name + ' is too large (200 KB limit).'); continue; }
        const text = await file.text();
        const path = join(dir, file.name);
        if (VFS.stat(path)) {
          const ok = await UI.dialog({ title: 'Replace ' + file.name + '?', body: 'A file with that name is already here.', confirm: 'Replace', danger: true });
          if (!ok) continue;
        }
        await VFS.write(path, text);
      }
      render();
      if (files.length) UI.toast(files.length === 1 ? 'Uploaded' : `Uploaded ${files.length} files`);
    };
    picker.click();
  }

  UI.boot().then(() => {
    document.getElementById('new-file').innerHTML = UI.icon('filePlus');
    document.getElementById('new-folder').innerHTML = UI.icon('folderPlus');
    document.getElementById('upload').innerHTML = UI.icon('upload');
    document.getElementById('new-file').addEventListener('click', newFile);
    document.getElementById('new-folder').addEventListener('click', newFolder);
    document.getElementById('upload').addEventListener('click', upload);
    filterInput.addEventListener('input', e => {
      filter = e.target.value.trim();
      renderTable();
    });
    render();
  });
})();
