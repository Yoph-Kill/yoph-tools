/* Document editor: .yophdoc (HTML) and .md (Markdown) in one page. */
(() => {
  const DIR = '/documents';
  const paper = document.getElementById('paper');
  const titleInput = document.getElementById('title');
  const statWords = document.getElementById('stat-words');
  const statChars = document.getElementById('stat-chars');
  const statFile = document.getElementById('stat-file');
  const statSaved = document.getElementById('stat-saved');

  let path = null;
  let dirty = false;

  const ext = () => (path ? path.slice(path.lastIndexOf('.')).toLowerCase() : '.yophdoc');
  const baseName = () => (path ? path.split('/').pop().replace(/\.(yophdoc|md)$/i, '') : 'Untitled document');

  /* markdown <-> html ---------------------------------------------------- */
  function inline(text) {
    return UI.esc(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  }

  function mdToHtml(md) {
    const lines = String(md).replace(/\r/g, '').split('\n');
    const out = [];
    let list = null;
    const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
    for (const raw of lines) {
      const line = raw.trimEnd();
      if (!line.trim()) { closeList(); continue; }
      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        closeList();
        const n = heading[1].length;
        out.push(`<h${n}>${inline(heading[2])}</h${n}>`);
        continue;
      }
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) {
        if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
        out.push('<li>' + inline(bullet[1]) + '</li>');
        continue;
      }
      const ordered = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ordered) {
        if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; }
        out.push('<li>' + inline(ordered[1]) + '</li>');
        continue;
      }
      if (line.startsWith('>')) {
        closeList();
        out.push('<blockquote>' + inline(line.replace(/^>\s?/, '')) + '</blockquote>');
        continue;
      }
      closeList();
      out.push('<p>' + inline(line) + '</p>');
    }
    closeList();
    return out.join('');
  }

  function htmlToMd(root) {
    const blocks = [];
    const walk = node => {
      let text = '';
      node.childNodes.forEach(child => {
        if (child.nodeType === 3) { text += child.textContent; return; }
        const tag = child.tagName;
        if (!tag) { text += child.textContent; return; }
        if (tag === 'BR') { text += '\n'; return; }
        const inner = walk(child);
        if (tag === 'STRONG' || tag === 'B') text += '**' + inner + '**';
        else if (tag === 'EM' || tag === 'I') text += '*' + inner + '*';
        else if (tag === 'CODE') text += '`' + inner + '`';
        else if (tag === 'A') text += '[' + inner + '](' + (child.getAttribute('href') || '') + ')';
        else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') text += '~~' + inner + '~~';
        else text += inner;
      });
      return text;
    };

    root.childNodes.forEach(node => {
      if (node.nodeType === 3) {
        const text = node.textContent.trim();
        if (text) blocks.push(text);
        return;
      }
      const tag = node.tagName;
      if (!tag) return;
      if (/^H[1-6]$/.test(tag)) {
        blocks.push('#'.repeat(Number(tag[1])) + ' ' + walk(node).trim());
      } else if (tag === 'UL' || tag === 'OL') {
        blocks.push([...node.children]
          .map((li, i) => (tag === 'OL' ? (i + 1) + '. ' : '- ') + walk(li).trim())
          .join('\n'));
      } else if (tag === 'BLOCKQUOTE') {
        blocks.push('> ' + walk(node).trim());
      } else if (tag === 'TABLE') {
        const rows = [...node.querySelectorAll('tr')].map(tr =>
          '| ' + [...tr.children].map(td => walk(td).trim()).join(' | ') + ' |');
        const head = node.querySelector('tr');
        if (rows.length && head) rows.splice(1, 0, '| ' + Array(head.children.length).fill('---').join(' | ') + ' |');
        blocks.push(rows.join('\n'));
      } else if (tag === 'HR') {
        blocks.push('---');
      } else {
        const text = walk(node).trim();
        if (text) blocks.push(text);
      }
    });
    return blocks.join('\n\n') + '\n';
  }

  /* state ---------------------------------------------------------------- */
  function refreshStats() {
    const text = (paper.textContent || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    statWords.textContent = words + (words === 1 ? ' word' : ' words');
    statChars.textContent = text.length + ' characters';
    statFile.textContent = path || '';
    statSaved.textContent = dirty ? 'Unsaved changes' : 'Saved';
  }

  function markDirty() { dirty = true; refreshStats(); }

  async function save(silent) {
    if (!path) return;
    const body = ext() === '.md' ? htmlToMd(paper) : paper.innerHTML;
    await VFS.write(path, body);
    dirty = false;
    refreshStats();
    if (!silent) UI.toast('Saved');
  }

  async function rename(nextTitle) {
    const clean = nextTitle.trim();
    if (!clean || !path) return;
    const target = `${DIR}/${clean}${ext()}`;
    if (target === path) return;
    if (VFS.stat(target)) { UI.toast('That name is taken.'); titleInput.value = baseName(); return; }
    await VFS.rename(path, target);
    path = target;
    document.title = baseName() + ' — Yoph Suite';
    history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
    refreshStats();
  }

  function openPicker() {
    const docs = VFS.children(DIR).filter(e => !e.dir && /\.(yophdoc|md)$/i.test(e.name));
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" style="width:min(520px,100%)">
      <div class="row" style="justify-content:space-between">
        <h2>Open document</h2>
        <button class="btn icon" data-close>${UI.icon('close')}</button>
      </div>
      <div class="doc-list" style="margin-top:14px">
        ${docs.length ? docs.map(d => `<button class="doc-row" data-path="${UI.esc(d.path)}" style="width:100%;text-align:left;cursor:pointer">
          <div class="ic">${UI.icon('word')}</div>
          <div class="grow"><div class="title truncate">${UI.esc(d.name.replace(/\.(yophdoc|md)$/i, ''))}</div>
          <div class="meta">${UI.fmtDate(d.mtime)}</div></div>
        </button>`).join('') : '<div class="empty">No documents yet.</div>'}
      </div>
    </div>`;
    scrim.addEventListener('click', e => {
      if (e.target === scrim || e.target.closest('[data-close]')) scrim.remove();
      const row = e.target.closest('[data-path]');
      if (row) {
        scrim.remove();
        location.href = 'word-editor.html?doc=' + encodeURIComponent(row.dataset.path);
      }
    });
    document.body.appendChild(scrim);
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* commands ------------------------------------------------------------- */
  function wire() {
    document.getElementById('save').innerHTML = UI.icon('save') + 'Save';
    document.getElementById('open').innerHTML = UI.icon('folder');
    document.getElementById('download').innerHTML = UI.icon('download');
    document.getElementById('markdown').innerHTML = UI.icon('doc');
    document.getElementById('print').innerHTML = UI.icon('external');
    document.querySelector('.page-head a.btn.icon').innerHTML = UI.icon('back');

    document.getElementById('save').addEventListener('click', () => save());
    document.getElementById('open').addEventListener('click', openPicker);
    document.getElementById('print').addEventListener('click', () => window.print());
    document.getElementById('download').addEventListener('click', () =>
      download(path.split('/').pop(), ext() === '.md' ? htmlToMd(paper) : paper.innerHTML));
    document.getElementById('markdown').addEventListener('click', () =>
      download(baseName() + '.md', htmlToMd(paper), 'text/markdown'));

    document.querySelectorAll('[data-cmd]').forEach(btn => {
      btn.addEventListener('mousedown', e => e.preventDefault());
      btn.addEventListener('click', () => {
        document.execCommand(btn.dataset.cmd, false, null);
        paper.focus();
        markDirty();
      });
    });

    document.querySelectorAll('[data-block]').forEach(btn => {
      btn.addEventListener('mousedown', e => e.preventDefault());
      btn.addEventListener('click', () => {
        document.execCommand('formatBlock', false, btn.dataset.block);
        paper.focus();
        markDirty();
      });
    });

    document.getElementById('link').addEventListener('mousedown', e => e.preventDefault());
    document.getElementById('link').addEventListener('click', async () => {
      const url = await UI.prompt({ title: 'Add a link', label: 'Address', placeholder: 'https://', confirm: 'Add' });
      if (!url) return;
      document.execCommand('createLink', false, url);
      paper.focus();
      markDirty();
    });

    document.getElementById('table').addEventListener('mousedown', e => e.preventDefault());
    document.getElementById('table').addEventListener('click', () => {
      const rows = Array.from({ length: 3 }, () =>
        '<tr>' + Array.from({ length: 3 }, () => '<td><br></td>').join('') + '</tr>').join('');
      document.execCommand('insertHTML', false, '<table><tbody>' + rows + '</tbody></table><p><br></p>');
      paper.focus();
      markDirty();
    });

    paper.spellcheck = UI.prefs.get('spellcheck') === 'on';

    let autosave = 0;
    paper.addEventListener('input', () => {
      markDirty();
      if (UI.prefs.get('autosave') !== 'on') return;
      clearTimeout(autosave);
      autosave = setTimeout(() => { if (dirty) save(true); }, 1200);
    });
    titleInput.addEventListener('change', () => rename(titleInput.value));
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') titleInput.blur(); });

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); window.print(); }
    });

    window.addEventListener('beforeunload', e => {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  /* start ---------------------------------------------------------------- */
  async function start() {
    const params = new URLSearchParams(location.search);
    let requested = params.get('doc');
    if (requested && !VFS.stat(requested)) {
      UI.toast('That document is gone. Starting a new one.');
      requested = null;
    }
    if (!requested) {
      const base = 'Untitled document';
      let name = base;
      let n = 2;
      while (VFS.stat(`${DIR}/${name}.yophdoc`)) name = `${base} ${n++}`;
      requested = `${DIR}/${name}.yophdoc`;
      await VFS.write(requested, '<h1>' + name + '</h1><p></p>');
      history.replaceState(null, '', '?doc=' + encodeURIComponent(requested));
    }
    path = requested;
    const raw = VFS.read(path) || '';
    paper.innerHTML = ext() === '.md' ? mdToHtml(raw) : raw;
    titleInput.value = baseName();
    document.title = baseName() + ' — Yoph Suite';
    wire();
    dirty = false;
    refreshStats();
    paper.focus();
  }

  UI.boot().then(() => {
    start();
    /* The bar sticks to the top; the shadow says it is covering text. */
    const top = document.getElementById('editor-top');
    if (top) {
      const shade = () => top.classList.toggle('stuck', window.scrollY > 6);
      window.addEventListener('scroll', shade, { passive: true });
      shade();
    }
  });
})();
