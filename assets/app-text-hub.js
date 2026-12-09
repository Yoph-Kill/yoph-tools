/* Text home: pick a text file or start a new one. */
(() => {
  const DIR = '/documents';
  const TEXT = /\.txt$/i;
  const HIDDEN = ['/data'];
  let filter = '';

  const hidden = path => HIDDEN.some(h => path === h || path.startsWith(h + '/'))
    || path.split('/').some(part => part.startsWith('.'));

  function sharedRecord(path) {
    const record = VFS.meta(path);
    return record && record.access && record.access !== 'owner' ? record : null;
  }

  /* Quick open is for plain text files only. Chat data lives under /data and
     must never appear here, even when the chat is shared with this account. */
  function texts() {
    const own = VFS.children(DIR).filter(e => !e.dir).map(e => e.path);
    const shared = VFS.files().filter(path => sharedRecord(path));
    return [...new Set(own.concat(shared))]
      .filter(path => !hidden(path) && TEXT.test(path))
      .map(path => {
        const stat = VFS.stat(path) || { size: 0, mtime: 0 };
        const name = path.split('/').pop();
        const record = sharedRecord(path);
        return {
          path,
          name,
          stem: name.replace(/\.[^.]+$/, ''),
          ext: name.slice(name.lastIndexOf('.')).toLowerCase(),
          mtime: stat.mtime,
          size: stat.size,
          snippet: String(VFS.read(path) || '').replace(/\s+/g, ' ').trim().slice(0, 120),
          sharedBy: record && record.owner ? (record.owner.displayName || record.owner.username) : '',
          writable: VFS.canWrite(path),
        };
      })
      .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  }

  function open(path) {
    location.href = 'text-editor.html?file=' + encodeURIComponent(path);
  }

  function render() {
    const all = texts();
    const list = filter
      ? all.filter(item => (item.name + ' ' + item.snippet).toLowerCase().includes(filter.toLowerCase()))
      : all;

    const host = document.getElementById('texts');
    if (!list.length) {
      host.innerHTML = `<div class="empty">${UI.icon('text')}<div>${all.length ? 'No results.' : 'No text files yet.'}</div></div>`;
      return;
    }

    host.innerHTML = list.map(item => `
      <div class="doc-row" data-path="${UI.esc(item.path)}">
        <div class="ic">${UI.icon(item.ext === '.txt' ? 'text' : item.ext === '.md' ? 'doc' : 'file')}</div>
        <div class="grow" role="button" tabindex="0">
          <div class="title truncate">${UI.esc(item.stem)}</div>
          <div class="meta truncate">${item.sharedBy ? UI.esc('Shared by ' + item.sharedBy + ' · ') : ''}${UI.esc(item.snippet || 'Empty file')}</div>
        </div>
        <div class="meta when" style="white-space:nowrap">${UI.fmtDate(item.mtime)}</div>
        <div class="actions">
          ${item.writable ? `<button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>` : ''}
          <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
          ${item.writable ? `<button class="btn icon" data-act="delete" title="Delete">${UI.icon('trash')}</button>` : ''}
        </div>
      </div>`).join('');

    host.querySelectorAll('.doc-row').forEach(row => {
      const path = row.dataset.path;
      row.querySelector('.grow').addEventListener('click', () => open(path));
      row.querySelector('.grow').addEventListener('keydown', e => { if (e.key === 'Enter') open(path); });

      row.querySelector('[data-act="rename"]')?.addEventListener('click', async () => {
        const current = path.split('/').pop().replace(/\.[^.]+$/, '');
        const ext = path.slice(path.lastIndexOf('.'));
        const dir = path.slice(0, path.lastIndexOf('/')) || '/';
        const next = await UI.prompt({ title: 'Rename', label: 'Name', value: current, confirm: 'Rename' });
        if (!next || next === current) return;
        const target = `${dir}/${next}${ext}`;
        if (VFS.stat(target)) return UI.toast('Name already in use.');
        await VFS.rename(path, target);
        render();
      });

      row.querySelector('[data-act="download"]').addEventListener('click', () => {
        const body = VFS.read(path) || '';
        const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        const url = URL.createObjectURL(blob);
        a.href = url;
        a.download = path.split('/').pop();
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      });

      row.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        const ok = await UI.confirm({
          title: 'Delete this file?',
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
    const btn = document.getElementById('new-text');
    btn.innerHTML = UI.icon('plus') + 'New';
    btn.addEventListener('click', () => { location.href = 'text-editor.html'; });
    document.getElementById('search').addEventListener('input', e => {
      filter = e.target.value.trim();
      render();
    });
    document.addEventListener('cloud-changed', render);
    render();
  });
})();
