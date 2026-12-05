/* Document editor: .yophdoc (HTML) and .md (Markdown) in one page. */
(() => {
  const DIR = '/documents';
  const paper = document.getElementById('paper');
  const titleInput = document.getElementById('title');
  const statWords = document.getElementById('stat-words');
  const statChars = document.getElementById('stat-chars');
  const statFile = document.getElementById('stat-file');
  const statSaved = document.getElementById('stat-saved');
  const saveBtn = document.getElementById('save');

  let path = null;
  let dirty = false;
  let readOnly = false;

  const ext = () => (path ? path.slice(path.lastIndexOf('.')).toLowerCase() : '.yophdoc');
  const baseName = () => (path
    ? path.split('/').pop().replace(/\.(yophdoc|md)$/i, '')
    : titleInput.value.trim() || 'Untitled document');
  const cleanName = value => String(value || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const autosaveOn = () => UI.prefs.get('wordAutosave') === 'on';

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
  let savedAt = 0;

  function refreshStats() {
    const text = (paper.textContent || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    statWords.textContent = words + (words === 1 ? ' word' : ' words');
    statChars.textContent = text.length + ' characters';
    statFile.textContent = path || 'New document';
    if (readOnly) {
      statSaved.textContent = 'Read only';
      statSaved.classList.remove('saving');
      statSaved.classList.add('readonly-chip');
      return;
    }
    statSaved.classList.remove('readonly-chip');
    if (saving) { statSaved.textContent = 'Saving…'; statSaved.classList.add('saving'); }
    else if (dirty) { statSaved.textContent = 'Unsaved changes'; statSaved.classList.add('saving'); }
    else { statSaved.textContent = savedAt ? 'Saved ' + UI.fmtDate(savedAt) : 'Not saved yet'; statSaved.classList.remove('saving'); }
  }

  function syncSaveButton() {
    if (!saveBtn) return;
    saveBtn.hidden = autosaveOn();
    saveBtn.disabled = readOnly;
  }

  function markDirty() {
    dirty = true;
    editVersion += 1;
    refreshStats();
    scheduleAutosave();
  }

  let saving = false;
  let editVersion = 0;
  let autosaveTimer = 0;
  let saveChain = Promise.resolve();

  function scheduleAutosave() {
    if (readOnly || !autosaveOn()) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => { if (dirty) queueSave(); }, 900);
  }

  function makePath() {
    const stem = cleanName(titleInput.value).replace(/\.(yophdoc|md)$/i, '') || 'Untitled document';
    let name = stem;
    let n = 2;
    while (VFS.stat(`${DIR}/${name}.yophdoc`)) name = `${stem} ${n++}`;
    path = `${DIR}/${name}.yophdoc`;
    titleInput.value = name;
    document.title = name + ' — Yoph Suite';
    history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
    return path;
  }

  async function save() {
    if (readOnly) return;
    const body = ext() === '.md' ? htmlToMd(paper) : paper.innerHTML;
    const text = (paper.textContent || '').trim();
    /* A blank new document is not worth a file. Existing documents still save
       an intentional clear. */
    if (!path && !text) return;
    if (!path) makePath();
    const version = editVersion;
    saving = true;
    refreshStats();
    try {
      await VFS.write(path, body);
      if (version === editVersion) {
        dirty = false;
        savedAt = Date.now();
      }
    } catch (err) {
      UI.toast(err.message || 'Could not save this document.');
    } finally {
      saving = false;
      refreshStats();
      if (dirty) scheduleAutosave();
    }
  }

  function queueSave() {
    saveChain = saveChain.then(save, save);
    return saveChain;
  }

  async function rename(nextTitle) {
    const clean = cleanName(nextTitle);
    if (!clean) { titleInput.value = baseName(); return; }
    if (!path) {
      titleInput.value = clean;
      document.title = clean + ' — Yoph Suite';
      return;
    }
    const target = `${DIR}/${clean}${ext()}`;
    if (target === path) return;
    if (VFS.stat(target)) { UI.toast('Name already in use.'); titleInput.value = baseName(); return; }
    clearTimeout(autosaveTimer);
    await queueSave();
    await VFS.rename(path, target);
    path = target;
    document.title = baseName() + ' — Yoph Suite';
    history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
    refreshStats();
    if (dirty) scheduleAutosave();
  }

  /* commands ------------------------------------------------------------- */
  function wire() {
    document.getElementById('print').innerHTML = UI.icon('print');
    document.querySelector('.page-head a.btn.icon').innerHTML = UI.icon('back');
    document.getElementById('print').addEventListener('click', () => window.print());
    if (saveBtn) {
      saveBtn.innerHTML = UI.icon('save');
      saveBtn.addEventListener('click', () => queueSave());
    }
    syncSaveButton();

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
      const url = await UI.prompt({ title: 'Add link', label: 'Address', placeholder: 'https://', confirm: 'Add' });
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

    paper.spellcheck = UI.prefs.get('spellcheck') === 'on' && !readOnly;

    /* A view-only share: the page says so and refuses to pretend otherwise. */
    let told = 0;
    const refuse = e => {
      e.preventDefault();
      if (Date.now() - told < 1500) return;
      told = Date.now();
      UI.toast('This file is read only. Ask the owner for edit access.');
    };
    const refused = e => { if (readOnly) refuse(e); };
    ['keydown', 'paste', 'cut', 'drop', 'beforeinput'].forEach(type => paper.addEventListener(type, refused));
    titleInput.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== 'Tab') refused(e); });

    /* The tree can arrive after the page opened: a shared file is not in the
       cache, so the first pull is what says whether this sheet is read only. */
    const syncReadOnly = () => {
      if (!path) return;
      const nowReadOnly = !VFS.canWrite(path);
      if (nowReadOnly === readOnly) return;
      readOnly = nowReadOnly;
      showReadOnly(readOnly);
      paper.spellcheck = UI.prefs.get('spellcheck') === 'on' && !readOnly;
    };
    document.addEventListener('cloud-changed', syncReadOnly);
    document.addEventListener('cloud-conflict', e => {
      if (!path || !e.detail || e.detail.path !== path) return;
      path = e.detail.conflictPath;
      document.title = baseName() + ' — Yoph Suite';
      history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
      titleInput.value = baseName();
      dirty = false;
      savedAt = Date.now();
      refreshStats();
    });
    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) Cloud.whenSynced().then(syncReadOnly, () => {});
    document.addEventListener('prefs-change', () => {
      paper.spellcheck = UI.prefs.get('spellcheck') === 'on' && !readOnly;
      syncSaveButton();
      if (autosaveOn() && dirty) scheduleAutosave();
    });

    paper.addEventListener('input', () => {
      if (readOnly) return;
      markDirty();
    });
    titleInput.addEventListener('change', () => rename(titleInput.value));
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') titleInput.blur(); });

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); queueSave(); }
      if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); window.print(); }
    });

    /* Autosave is the default, so leaving the page writes first. With it off,
       the Save button is the promise: keep the work and warn before losing it. */
    window.addEventListener('pagehide', () => { if (dirty && autosaveOn()) queueSave(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && dirty && autosaveOn()) queueSave();
    });
    window.addEventListener('beforeunload', e => {
      if (!dirty || autosaveOn()) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  /* start ---------------------------------------------------------------- */
  function showReadOnly(on) {
    paper.contentEditable = on ? 'false' : 'true';
    titleInput.readOnly = on;
    document.body.classList.toggle('doc-readonly', on);
    document.querySelectorAll('[data-cmd], [data-block], #link, #table').forEach(btn => {
      btn.disabled = on;
      btn.setAttribute('aria-disabled', on ? 'true' : 'false');
    });
    if (on) {
      statSaved.textContent = 'Read only';
      statSaved.classList.remove('saving');
      statSaved.classList.add('readonly-chip');
    } else {
      statSaved.classList.remove('readonly-chip');
    }
    syncSaveButton();
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    let requested = params.get('doc');
    /* A shared or new-to-this-browser file arrives with the first pull. */
    if (requested && !VFS.stat(requested) && Cloud.waitForPath) await Cloud.waitForPath(requested, 20000);
    if (requested && !VFS.stat(requested)) {
      UI.toast('Document not found. Started a new one.');
      requested = null;
    }
    path = requested || null;
    readOnly = path ? !VFS.canWrite(path) : false;
    if (path) {
      const raw = VFS.read(path) || '';
      paper.innerHTML = ext() === '.md' ? mdToHtml(raw) : raw;
      titleInput.value = baseName();
      document.title = baseName() + ' — Yoph Suite';
    } else {
      paper.innerHTML = '';
      titleInput.value = 'Untitled document';
      document.title = 'Document — Yoph Suite';
    }
    showReadOnly(readOnly);
    wire();
    dirty = false;
    savedAt = path ? Date.now() : 0;
    refreshStats();
    if (!readOnly) paper.focus();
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
