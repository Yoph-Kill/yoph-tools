/* Yoph Files — the file manager for the cookie VFS. */
(() => {
  let dir = '/';
  let selected = null;
  let filter = '';

  const tree = document.getElementById('tree');
  const rows = document.getElementById('rows');
  const crumbs = document.getElementById('crumbs');
  const phead = document.getElementById('phead');
  const pbody = document.getElementById('pbody');
  const cookieView = document.getElementById('cookies');
  const filterInput = document.getElementById('filter');

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDate = t => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const ext = p => (p.split('.').pop() || '').toLowerCase();

  function renderTree() {
    const dirs = ['/'].concat(VFS.dirs().filter(d => d !== '/'));
    tree.innerHTML = '<div class="nav-label" style="padding:4px 8px 8px">Folders</div>' + dirs.map(d => {
      const name = d === '/' ? 'Root' : d.split('/').pop();
      const count = VFS.children(d).length;
      return `<div class="tree-item ${d === dir ? 'on' : ''}" data-dir="${d}">
        ${UI.icon('folder')}<span>${esc(name)}</span><span class="sz">${count}</span></div>`;
    }).join('');
    tree.querySelectorAll('[data-dir]').forEach(el => el.onclick = () => { dir = el.dataset.dir; selected = null; render(); });
  }

  function renderCrumbs() {
    const parts = dir.split('/').filter(Boolean);
    let acc = '';
    const trail = ['<span data-crumb="/">root</span>'].concat(parts.map(p => {
      acc += '/' + p;
      return `<span>/</span><b data-crumb="${acc}">${esc(p)}</b>`;
    }));
    crumbs.innerHTML = trail.join('');
    crumbs.querySelectorAll('[data-crumb]').forEach(el => el.onclick = () => { dir = el.dataset.crumb; selected = null; render(); });
  }

  function renderRows() {
    const entries = VFS.children(dir).filter(e => !filter || e.name.toLowerCase().includes(filter));
    if (!entries.length) {
      rows.innerHTML = `<tr><td colspan="3"><div class="empty">${UI.icon('folder')}<div>Nothing here${filter ? ' matches that filter' : ''}.</div></div></td></tr>`;
      return;
    }
    rows.innerHTML = entries.map(e => `
      <tr data-path="${e.path}" data-dir="${e.dir}" class="${selected === e.path ? 'on' : ''}">
        <td><span class="name">${UI.icon(e.dir ? 'folder' : 'file')}${esc(e.name)}</span></td>
        <td>${e.dir ? '—' : UI.fmtBytes(e.size)}</td>
        <td>${fmtDate(e.mtime)}</td>
      </tr>`).join('');
    rows.querySelectorAll('tr[data-path]').forEach(tr => {
      tr.onclick = () => {
        if (tr.dataset.dir === 'true') { dir = tr.dataset.path; selected = null; render(); return; }
        selected = tr.dataset.path;
        renderRows();
        preview(selected);
      };
    });
  }

  function preview(path) {
    const content = VFS.read(path);
    const name = path.split('/').pop();
    const kind = ext(path);
    phead.innerHTML = `<span class="eyebrow">${esc(kind || 'file')}</span>
      <div style="font-weight:600;font-size:13.5px">${esc(name)}</div>
      <div class="dim mono" style="font-size:10.5px">${esc(path)} · ${UI.fmtBytes(content.length)}</div>`;

    const actions = `<div class="row" style="gap:6px;margin-bottom:10px;flex-wrap:wrap">
      <button class="btn" data-act="download">${UI.icon('download')} Download</button>
      <button class="btn" data-act="open">${UI.icon('open')} Open</button>
      ${kind === 'yophdoc' ? `<button class="btn" data-act="word">Edit in Word</button>` : ''}
      ${kind === 'yophpaint' ? `<button class="btn" data-act="paint">Edit in Paint</button>` : ''}
    </div>`;

    if (kind === 'html') {
      pbody.innerHTML = actions + `<iframe sandbox="allow-scripts" id="html-prev"></iframe>`;
      const frame = pbody.querySelector('#html-prev');
      frame.srcdoc = content;
    } else if (kind === 'yophdoc') {
      const doc = VFS.readJSON(path, {});
      pbody.innerHTML = actions + `<div class="dim" style="font-size:11.5px;margin-bottom:6px">${esc(doc.title || name)}</div>
        <div style="background:#fff;color:#1b2028;border-radius:8px;padding:14px;font-family:Georgia,serif;font-size:13px;line-height:1.6">${doc.html || ''}</div>`;
    } else if (kind === 'md') {
      pbody.innerHTML = actions + `<pre>${esc(content.slice(0, 6000))}</pre>`;
    } else {
      pbody.innerHTML = actions + `<pre>${esc(content.slice(0, 6000))}${content.length > 6000 ? '\n… truncated' : ''}</pre>`;
    }

    pbody.querySelectorAll('[data-act]').forEach(btn => btn.onclick = () => act(btn.dataset.act, path, content));
  }

  function act(kind, path, content) {
    if (kind === 'download') {
      const blob = new Blob([content], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = path.split('/').pop();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    if (kind === 'open') {
      const blob = new Blob([content], { type: path.endsWith('.html') ? 'text/html' : 'text/plain' });
      window.open(URL.createObjectURL(blob), '_blank');
    }
    if (kind === 'word') location.href = 'word.html';
    if (kind === 'paint') location.href = 'paint.html';
  }

  async function newFile() {
    const name = await UI.prompt({ title: 'New file', label: 'File name (with extension)', value: 'notes.md', confirm: 'Create' });
    if (!name) return;
    const path = (dir === '/' ? '' : dir) + '/' + name;
    await VFS.write(path, '');
    selected = path;
    render();
    preview(path);
  }

  async function newFolder() {
    const name = await UI.prompt({ title: 'New folder', label: 'Folder name', value: 'untitled', confirm: 'Create' });
    if (!name) return;
    await VFS.mkdir((dir === '/' ? '' : dir) + '/' + name);
    render();
  }

  function upload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = async () => {
      for (const file of input.files) {
        const text = await file.text();
        await VFS.write((dir === '/' ? '' : dir) + '/' + file.name, text);
      }
      UI.toast('Uploaded ' + input.files.length + ' file(s)');
      render();
    };
    input.click();
  }

  async function rename() {
    if (!selected) return UI.toast('Select a file first', 'bad');
    const current = selected.split('/').pop();
    const name = await UI.prompt({ title: 'Rename', label: 'New name', value: current, confirm: 'Rename' });
    if (!name) return;
    const target = (dir === '/' ? '' : dir) + '/' + name;
    await VFS.rename(selected, target);
    selected = target;
    render();
  }

  async function remove() {
    if (!selected) return UI.toast('Select a file first', 'bad');
    const ok = await UI.dialog({ title: 'Delete this?', body: esc(selected), confirm: 'Delete', danger: true });
    if (!ok) return;
    await VFS.remove(selected);
    selected = null;
    phead.innerHTML = '<span class="eyebrow">Preview</span><div class="dim" style="font-size:12px">Select a file</div>';
    pbody.innerHTML = '<p class="dim" style="font-size:12.5px">Deleted. The tree was re-packed into cookies.</p>';
    render();
  }

  async function reset() {
    const ok = await UI.dialog({
      title: 'Reset the file system?',
      body: 'Restores the original seed — this site\'s own source files — and discards anything you added.',
      confirm: 'Reset', danger: true,
    });
    if (!ok) return;
    await VFS.restoreSeed('seed.json');
    selected = null;
    dir = '/';
    render();
    UI.toast('File system reset to seed');
  }

  function showCookies() {
    cookieView.hidden = !cookieView.hidden;
    if (!cookieView.hidden) {
      const u = VFS.usage();
      cookieView.textContent = `# ${u.chunks} cookies · ${UI.fmtBytes(u.bytes)} of ${UI.fmtBytes(u.limit)} · ${u.files} files\n` + VFS.cookieDump();
    }
  }

  function render() {
    renderTree();
    renderCrumbs();
    renderRows();
    UI.renderMeter();
  }

  filterInput.addEventListener('input', () => { filter = filterInput.value.toLowerCase(); renderRows(); });

  UI.boot().then(() => {
    UI.mountTopbar({
      title: 'Files',
      sub: 'a file system made of cookies',
      actions: `<button class="btn" id="f-cookies">Cookies</button>
                <button class="btn" id="f-reset">Reset</button>
                <button class="btn" id="f-upload">${UI.icon('upload')} Upload</button>
                <button class="btn" id="f-folder">${UI.icon('plus')} Folder</button>
                <button class="btn btn-primary" id="f-new">${UI.icon('plus')} New file</button>`,
    });
    document.getElementById('f-new').onclick = newFile;
    document.getElementById('f-folder').onclick = newFolder;
    document.getElementById('f-upload').onclick = upload;
    document.getElementById('f-reset').onclick = reset;
    document.getElementById('f-cookies').onclick = showCookies;

    document.addEventListener('keydown', e => {
      if (e.key === 'Delete' && selected && !e.target.matches('input, textarea')) remove();
      if (e.key === 'F2' && selected) { e.preventDefault(); rename(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); UI.toast('Everything is saved the moment you change it'); }
    });

    render();
  });
})();
