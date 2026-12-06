/* Paint home: thumbnails of saved drawings, plus a new canvas. */
(() => {
  const DIR = '/drawings';

  function sharedRecord(path) {
    const record = VFS.meta(path);
    return record && record.access && record.access !== 'owner' ? record : null;
  }

  /* A drawing shared with you keeps the path it has in the other person's
     tree, so list by path instead of only looking in /drawings. */
  function drawings() {
    const own = VFS.children(DIR).filter(e => !e.dir && e.name.endsWith('.yophpaint')).map(e => e.path);
    const shared = VFS.files().filter(path => path.endsWith('.yophpaint') && sharedRecord(path));
    return [...new Set(own.concat(shared))]
      .map(path => {
        const doc = VFS.readJSON(path, null);
        if (!doc) return null;
        const stat = VFS.stat(path) || {};
        const record = sharedRecord(path);
        return {
          path,
          name: path.split('/').pop().replace(/\.yophpaint$/, ''),
          mtime: stat.mtime || 0,
          doc,
          sharedBy: record && record.owner ? (record.owner.displayName || record.owner.username) : '',
        };
      })
      .filter(Boolean)
      .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  }

  async function create() {
    const base = 'Untitled drawing';
    let name = base;
    let n = 2;
    while (VFS.stat(`${DIR}/${name}.yophpaint`)) name = `${base} ${n++}`;
    const path = `${DIR}/${name}.yophpaint`;
    await VFS.write(path, JSON.stringify({
      app: 'yoph-paint', version: 1, width: 1200, height: 800, strokes: [], savedAt: new Date().toISOString(),
    }), { quiet: true });
    location.href = 'paint-canvas.html?doc=' + encodeURIComponent(path);
  }

  function render() {
    const list = drawings();
    const host = document.getElementById('drawings');
    if (!list.length) {
      host.innerHTML = `<div class="empty" style="grid-column:1/-1">${UI.icon('paint')}<div>No drawings yet.</div></div>`;
      return;
    }

    host.innerHTML = '';
    list.forEach(item => {
      const card = document.createElement('a');
      card.className = 'tool-card';
      card.href = 'paint-canvas.html?doc=' + encodeURIComponent(item.path);
      card.style.padding = '10px';

      const thumb = document.createElement('canvas');
      thumb.width = 320;
      thumb.height = 210;
      thumb.style.width = '100%';
      thumb.style.height = 'auto';
      thumb.style.borderRadius = '12px';
      thumb.style.background = '#fff';
      thumb.style.display = 'block';
      try { PaintRender.thumbnail(thumb, item.doc, 320, 210); } catch (_) {}

      const meta = document.createElement('div');
      meta.style.padding = '8px 6px 2px';
      meta.innerHTML = `<div class="name truncate">${UI.esc(item.name)}</div>
        <div class="desc">${item.sharedBy ? UI.esc('Shared by ' + item.sharedBy + ' · ') : ''}${UI.fmtDate(item.mtime)}</div>`;

      card.appendChild(thumb);
      card.appendChild(meta);
      host.appendChild(card);
    });
  }

  UI.boot().then(() => {
    const btn = document.getElementById('new-drawing');
    btn.innerHTML = UI.icon('plus') + 'New';
    btn.addEventListener('click', create);
    document.addEventListener('cloud-changed', render);
    render();
  });
})();
