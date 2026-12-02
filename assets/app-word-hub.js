/* Word home: pick a document or start a new one. */
(() => {
  const DIR = '/documents';
  let filter = '';

  function plain(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(html || '');
    return (tmp.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function sharedRecord(path) {
    const record = VFS.meta(path);
    return record && record.access && record.access !== 'owner' ? record : null;
  }

  /* Documents shared with you keep the path they have in the other person's
     tree, which is often not /documents. List by path so a share shows up
     wherever it lives. */
  function documents() {
    const own = VFS.children(DIR).filter(e => !e.dir).map(e => e.path);
    const shared = VFS.files().filter(path => sharedRecord(path));
    const paths = [...new Set(own.concat(shared))].filter(path => /\.(yophdoc|md)$/i.test(path));
    return paths
      .map(path => {
        const stat = VFS.stat(path) || { size: 0, mtime: 0 };
        const name = path.split('/').pop();
        const record = sharedRecord(path);
        return {
          path,
          name: name.replace(/\.(yophdoc|md)$/i, ''),
          ext: name.slice(name.lastIndexOf('.')).toLowerCase(),
          mtime: stat.mtime,
          size: stat.size,
          snippet: plain(VFS.read(path) || '').slice(0, 120),
          sharedBy: record && record.owner ? (record.owner.displayName || record.owner.username) : '',
          /* A share with view only rights cannot be renamed or deleted, so the
             row offers neither. */
          writable: VFS.canWrite(path),
        };
      })
      .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  }

  function open(path) {
    location.href = 'word-editor.html?doc=' + encodeURIComponent(path);
  }

  async function newDocument() {
    const base = 'Untitled document';
    let name = base;
    let n = 2;
    while (VFS.stat(`${DIR}/${name}.yophdoc`)) name = `${base} ${n++}`;
    const path = `${DIR}/${name}.yophdoc`;
    await VFS.write(path, '<h1>' + name + '</h1><p></p>');
    open(path);
  }

  function render() {
    const all = documents();
    const list = filter
      ? all.filter(d => (d.name + ' ' + d.snippet).toLowerCase().includes(filter.toLowerCase()))
      : all;

    const host = document.getElementById('docs');
    if (!list.length) {
      host.innerHTML = `<div class="empty">${UI.icon('word')}<div>${all.length ? 'No results.' : 'No documents yet.'}</div></div>`;
      return;
    }

    host.innerHTML = list.map(doc => `
      <div class="doc-row" data-path="${UI.esc(doc.path)}">
        <div class="ic">${UI.icon(doc.ext === '.md' ? 'doc' : 'word')}</div>
        <div class="grow" role="button" tabindex="0">
          <div class="title truncate">${UI.esc(doc.name)}</div>
          <div class="meta truncate">${doc.sharedBy ? UI.esc('Shared by ' + doc.sharedBy + ' · ') : ''}${UI.esc(doc.snippet || 'Empty document')}</div>
        </div>
        <div class="meta" style="white-space:nowrap">${UI.fmtDate(doc.mtime)}</div>
        <div class="actions">
          ${doc.writable ? `<button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>` : ''}
          <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
          ${doc.writable ? `<button class="btn icon" data-act="delete" title="Delete">${UI.icon('trash')}</button>` : ''}
        </div>
      </div>`).join('');

    host.querySelectorAll('.doc-row').forEach(row => {
      const path = row.dataset.path;
      row.querySelector('.grow').addEventListener('click', () => open(path));
      row.querySelector('.grow').addEventListener('keydown', e => { if (e.key === 'Enter') open(path); });

      row.querySelector('[data-act="rename"]')?.addEventListener('click', async () => {
        const current = path.split('/').pop().replace(/\.(yophdoc|md)$/i, '');
        const ext = path.slice(path.lastIndexOf('.'));
        const next = await UI.prompt({ title: 'Rename', label: 'Name', value: current, confirm: 'Rename' });
        if (!next || next === current) return;
        const target = `${DIR}/${next}${ext}`;
        if (VFS.stat(target)) return UI.toast('Name already in use.');
        await VFS.rename(path, target);
        render();
      });

      row.querySelector('[data-act="download"]').addEventListener('click', () => {
        const body = VFS.read(path) || '';
        const blob = new Blob([body], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = path.split('/').pop();
        a.click();
        URL.revokeObjectURL(a.href);
      });

      row.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        const ok = await UI.confirm({
          title: 'Delete this document?',
          body: UI.esc(path.split('/').pop()) + ' is removed for good.',
          confirm: 'Delete',
          danger: true,
        });
        if (!ok) return;
        await VFS.remove(path);
        render();
      });
    });
  }

  UI.boot().then(() => {
    const btn = document.getElementById('new-doc');
    btn.innerHTML = UI.icon('plus') + 'New';
    btn.addEventListener('click', newDocument);
    document.getElementById('search').addEventListener('input', e => {
      filter = e.target.value.trim();
      render();
    });
    /* Documents shared with you arrive with the account, after the first
       paint: draw the list again when it has answered. */
    document.addEventListener('cloud-changed', render);
    render();
  });
})();
