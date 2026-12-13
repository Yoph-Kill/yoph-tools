/* Home: the tool grid and the most recently touched files. */
(() => {
  const TOOLS = [
    ['word.html', 'Word', 'word', 'Documents and Markdown.'],
    ['text.html', 'Text', 'text', 'Plain text, no formatting.'],
    ['planner.html', 'Planner', 'planner', 'Tasks in lists.'],
    ['calendar.html', 'Calendar', 'calendar', 'Events by month.'],
    ['chats.html', 'Chats', 'chat', 'Group messages and shared files.'],
    ['forms.html', 'Forms', 'quiz', 'Ask questions and collect answers.'],
    ['converter.html', 'Converter', 'sync', 'Convert files without uploading them.'],
    ['translate.html', 'Translate', 'translate', 'Translate text between languages.'],
    ['timeline.html', 'Timeline', 'timeline', 'Dates in order.'],
    ['paint.html', 'Paint', 'paint', 'Drawings, exported as PNG.'],
    ['ai.html', 'Yoph AI', 'ai', 'Assistant for your files.'],
    ['https://yoph-kill.github.io/yoph-search/', 'Yoph Search', 'search', 'Search the web in a new tab.'],
  ];

  const ADMIN = ['admin.html', 'Admin', 'shield', 'Accounts, chats and files, read only.'];

  const MORE = [
    ['files.html', 'Files', 'files', 'Every file you own.'],
    ['help.html', 'Help', 'help', 'How the suite works.'],
    ['settings.html', 'Settings', 'settings', 'Appearance, assistant, data.'],
  ];

  const KINDS = {
    '.yophdoc': ['word', 'Document'],
    '.md': ['word', 'Markdown'],
    '.txt': ['text', 'Text'],
    '.yophpaint': ['paint', 'Drawing'],
    '.yophform': ['quiz', 'Form'],
  };

  function kindOf(path) {
    const dot = path.lastIndexOf('.');
    return KINDS[path.slice(dot).toLowerCase()] || null;
  }

  function linkFor(path) {
    const ext = path.slice(path.lastIndexOf('.')).toLowerCase();
    if (ext === '.yophpaint') return 'paint-canvas.html?doc=' + encodeURIComponent(path);
    if (ext === '.yophform') return (VFS.canWrite(path) ? 'form-editor.html?file=' : 'form-responses.html?file=') + encodeURIComponent(path);
    if (ext === '.txt') return 'text-editor.html?file=' + encodeURIComponent(path);
    return 'word-editor.html?doc=' + encodeURIComponent(path);
  }

  function render() {
    const card = ([href, name, ic, desc], extra) => `
      <a class="tool-card${extra ? ' ' + extra : ''}" href="${href}"${/^https?:\/\//.test(href) ? ' target="_blank" rel="noopener"' : ''}>
        <div class="ic">${UI.icon(ic)}</div>
        <div class="name">${name}</div>
        <div class="desc">${desc}</div>
      </a>`;
    const tools = UI.isAdmin() ? TOOLS.concat([ADMIN]) : TOOLS;
    document.getElementById('tools').innerHTML = tools.map(item => card(item)).join('')
      + MORE.map(item => card(item, 'secondary')).join('');

    const items = [];
    for (const dir of ['/documents', '/drawings', '/Forms']) {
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
      host.innerHTML = `<div class="empty">${UI.icon('file')}<div>No files yet.</div></div>`;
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
