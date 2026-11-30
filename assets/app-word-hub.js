/* Word home: pick a document or start a new one. */
(() => {
  const DIR = '/documents';
  let filter = '';

  function plain(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(html || '');
    return (tmp.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function documents() {
    return VFS.children(DIR)
      .filter(e => !e.dir && /\.(yophdoc|md)$/i.test(e.name))
      .map(e => {
        const body = VFS.read(e.path) || '';
        return {
          path: e.path,
          name: e.name.replace(/\.(yophdoc|md)$/i, ''),
          ext: e.name.slice(e.name.lastIndexOf('.')).toLowerCase(),
          mtime: e.mtime,
          size: e.size,
          snippet: plain(body).slice(0, 120),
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
      host.innerHTML = `<div class="empty">${UI.icon('word')}<div>${all.length ? 'No document matches that.' : 'No documents yet.'}</div></div>`;
      return;
    }

    host.innerHTML = list.map(doc => `
      <div class="doc-row" data-path="${UI.esc(doc.path)}">
        <div class="ic">${UI.icon(doc.ext === '.md' ? 'doc' : 'word')}</div>
        <div class="grow" role="button" tabindex="0">
          <div class="title truncate">${UI.esc(doc.name)}</div>
          <div class="meta truncate">${UI.esc(doc.snippet || 'Empty document')}</div>
        </div>
        <div class="meta" style="white-space:nowrap">${UI.fmtDate(doc.mtime)}</div>
        <div class="actions">
          <button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>
          <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
          <button class="btn icon" data-act="delete" title="Delete">${UI.icon('trash')}</button>
        </div>
      </div>`).join('');

    host.querySelectorAll('.doc-row').forEach(row => {
      const path = row.dataset.path;
      row.querySelector('.grow').addEventListener('click', () => open(path));
      row.querySelector('.grow').addEventListener('keydown', e => { if (e.key === 'Enter') open(path); });

      row.querySelector('[data-act="rename"]').addEventListener('click', async () => {
        const current = path.split('/').pop().replace(/\.(yophdoc|md)$/i, '');
        const ext = path.slice(path.lastIndexOf('.'));
        const next = await UI.prompt({ title: 'Rename document', label: 'Title', value: current, confirm: 'Rename' });
        if (!next || next === current) return;
        const target = `${DIR}/${next}${ext}`;
        if (VFS.stat(target)) return UI.toast('A document with that name already exists.');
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

      row.querySelector('[data-act="delete"]').addEventListener('click', async () => {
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
    btn.innerHTML = UI.icon('plus') + 'New document';
    btn.addEventListener('click', newDocument);
    document.getElementById('search').addEventListener('input', e => {
      filter = e.target.value.trim();
      render();
    });
    render();
  });
})();
