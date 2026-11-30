/* Home: the tool grid and the most recently touched files. */
(() => {
  const TOOLS = [
    ['word.html', 'Word', 'word', 'Write a document with real formatting, then export it as Markdown.'],
    ['planner.html', 'Planner', 'planner', 'Three columns: today, doing, done. Drag on a desktop, tap the dots on a phone.'],
    ['calendar.html', 'Calendar', 'calendar', 'A month at a time, with events you click into.'],
    ['timeline.html', 'Timeline', 'timeline', 'Your dates on one line, in order.'],
    ['paint.html', 'Paint', 'paint', 'Brush, eraser, line, circle, fill. Saves strokes, exports PNG.'],
    ['ai.html', 'Yoph AI', 'ai', 'Ask for a document, a plan, or a change to something you already wrote.'],
  ];

  const KINDS = {
    '.yophdoc': ['word', 'Document'],
    '.md': ['word', 'Markdown'],
    '.yophpaint': ['paint', 'Drawing'],
  };

  function kindOf(path) {
    const dot = path.lastIndexOf('.');
    return KINDS[path.slice(dot)] || null;
  }

  function linkFor(path) {
    const ext = path.slice(path.lastIndexOf('.'));
    if (ext === '.yophpaint') return 'paint-canvas.html?doc=' + encodeURIComponent(path);
    return 'word-editor.html?doc=' + encodeURIComponent(path);
  }

  function render() {
    document.getElementById('tools').innerHTML = TOOLS.map(([href, name, ic, desc]) => `
      <a class="tool-card" href="${href}">
        <div class="ic">${UI.icon(ic)}</div>
        <div class="name">${name}</div>
        <div class="desc">${desc}</div>
      </a>`).join('');

    const items = [];
    for (const dir of ['/documents', '/drawings']) {
      for (const entry of VFS.children(dir)) {
        if (entry.dir) continue;
        const kind = kindOf(entry.path);
        if (!kind) continue;
        items.push({ path: entry.path, name: entry.name, mtime: entry.mtime, ic: kind[0], kind: kind[1] });
      }
    }
    if (typeof AI !== 'undefined') {
      for (const chat of AI.list().slice(0, 3)) {
        items.push({ path: 'ai.html?chat=' + encodeURIComponent(chat.id), name: chat.title, mtime: chat.updated, ic: 'chat', kind: 'Chat' });
      }
    }
    items.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));

    const host = document.getElementById('recent');
    if (!items.length) {
      host.innerHTML = `<div class="empty">${UI.icon('file')}<div>Nothing yet. Open Word and write something.</div></div>`;
      return;
    }
    host.innerHTML = items.slice(0, 6).map(item => `
      <a class="doc-row" href="${item.path.startsWith('/') ? linkFor(item.path) : item.path}">
        <div class="ic">${UI.icon(item.ic)}</div>
        <div class="grow">
          <div class="title truncate">${UI.esc(item.name)}</div>
          <div class="meta">${item.kind} · ${UI.fmtDate(item.mtime)}</div>
        </div>
        ${UI.icon('right', 16)}
      </a>`).join('');
  }

  UI.boot().then(render);
})();
