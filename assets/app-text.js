/* Raw text editor: plain text files in the same tree as the rest of the suite. */
(() => {
  const area = document.getElementById('text');
  const highlight = document.getElementById('highlight');
  const editor = document.getElementById('text-editor');
  const titleInput = document.getElementById('title');
  const statLines = document.getElementById('stat-lines');
  const statChars = document.getElementById('stat-chars');
  const statFile = document.getElementById('stat-file');
  const statSaved = document.getElementById('stat-saved');
  const saveBtn = document.getElementById('save');

  const params = new URLSearchParams(location.search);
  let path = null;
  let dirty = false;
  let readOnly = false;
  let saving = false;
  let savedAt = 0;
  let editVersion = 0;
  let saveTimer = 0;
  let highlightFrame = 0;
  let saveChain = Promise.resolve();

  const autosaveOn = () => UI.prefs.get('textAutosave') === 'on';
  const codeOn = () => UI.prefs.get('codeHighlight') === 'on';
  const extOf = value => {
    const name = String(value || '').split('/').pop();
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot).toLowerCase() : '';
  };
  const baseName = () => {
    if (!path) return titleInput.value.trim() || 'Untitled text';
    const name = path.split('/').pop();
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(0, dot) : name;
  };
  const cleanName = value => String(value || '').replace(/[\\/:*?"<>|]/g, '').trim();

  /* code colours --------------------------------------------------------- */
  const KEYWORDS = new Set((
    'const let var function return if else for while class new import from export default ' +
    'async await try catch throw switch case break continue typeof instanceof in of this super ' +
    'true false null undefined None True False def elif lambda pass with as yield global nonlocal ' +
    'and or not is do end then begin select insert update delete where'
  ).split(' '));

  function esc(value) {
    return String(value).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  }

  function colorize(source, file) {
    const ext = extOf(file || titleInput.value);
    const mode = ({
      '.js': 'js', '.json': 'json', '.css': 'css', '.html': 'html', '.htm': 'html',
      '.py': 'py', '.sh': 'sh', '.md': 'md', '.yaml': 'yaml', '.yml': 'yaml',
    })[ext] || 'txt';

    const strings = [
      '"(?:\\\\.|[^"\\\\])*"',
      "'(?:\\\\.|[^'\\\\])*'",
      '`(?:\\\\.|[^`\\\\])*`',
    ].join('|');
    const number = '\\b(?:0x[\\da-fA-F]+|\\d+(?:\\.\\d+)?)\\b';
    const words = [...KEYWORDS].join('|');
    const keyword = '\\b(?:' + words + ')\\b';
    const lineComment = mode === 'py' || mode === 'sh' || mode === 'yaml' ? '#[^\\n]*' : '\\/\\/[^\\n]*';
    const rules = [['str', strings]];
    if (mode === 'html') rules.push(['com', '<!--[\\s\\S]*?-->']);
    rules.push(['com', '\\/\\*[\\s\\S]*?\\*\\/'], ['com', lineComment], ['num', number], ['key', keyword]);
    if (mode === 'html') rules.push(['tag', '<\\/?[A-Za-z][^>]*>']);

    const re = new RegExp(rules.map(rule => '(' + rule[1] + ')').join('|'), 'g');
    let out = '';
    let last = 0;
    let match;
    while ((match = re.exec(source))) {
      out += esc(source.slice(last, match.index));
      const group = match.slice(1).findIndex(Boolean);
      const cls = group >= 0 ? rules[group][0] : 'txt';
      out += `<span class="tok-${cls}">${esc(match[0])}</span>`;
      last = re.lastIndex;
    }
    return out + esc(source.slice(last));
  }

  function syncScroll() {
    if (!highlight || !codeOn()) return;
    highlight.scrollTop = area.scrollTop;
    highlight.scrollLeft = area.scrollLeft;
  }

  function renderHighlight() {
    if (!highlight || !editor) return;
    const on = codeOn();
    editor.classList.toggle('code', on);
    area.classList.toggle('code-on', on);
    area.spellcheck = UI.prefs.get('spellcheck') === 'on' && !on;
    if (!on) {
      highlight.innerHTML = '';
      return;
    }
    highlight.innerHTML = colorize(area.value, path);
    syncScroll();
  }

  function scheduleHighlight() {
    if (!codeOn() || highlightFrame) return;
    highlightFrame = requestAnimationFrame(() => {
      highlightFrame = 0;
      renderHighlight();
    });
  }

  /* state ---------------------------------------------------------------- */
  function refreshStats() {
    const value = area.value;
    const lines = value ? value.split('\n').length : 0;
    statLines.textContent = lines + (lines === 1 ? ' line' : ' lines');
    statChars.textContent = value.length + ' characters';
    statFile.textContent = path || 'New text file';
    if (readOnly) {
      statSaved.textContent = 'Read only';
      statSaved.classList.remove('saving');
      statSaved.classList.add('readonly-chip');
      return;
    }
    statSaved.classList.remove('readonly-chip');
    if (saving) { statSaved.textContent = 'Saving…'; statSaved.classList.add('saving'); }
    else if (dirty) { statSaved.textContent = 'Unsaved changes'; statSaved.classList.add('saving'); }
    else if (savedAt) { statSaved.textContent = 'Saved ' + UI.fmtDate(savedAt); statSaved.classList.remove('saving'); }
    else { statSaved.textContent = 'Not saved yet'; statSaved.classList.remove('saving'); }
  }

  function syncSaveButton() {
    if (!saveBtn) return;
    saveBtn.hidden = autosaveOn();
    saveBtn.disabled = readOnly;
  }

  function makePath() {
    const stem = cleanName(titleInput.value).replace(/\.txt$/i, '') || 'Untitled text';
    let name = stem;
    let n = 2;
    while (VFS.stat(`/documents/${name}.txt`)) name = `${stem} ${n++}`;
    const made = `/documents/${name}.txt`;
    path = made;
    titleInput.value = name;
    document.title = name + ' — Yoph Suite';
    history.replaceState(null, '', '?file=' + encodeURIComponent(made));
    return made;
  }

  function schedule() {
    if (readOnly || !autosaveOn()) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (dirty) queueSave(); }, 900);
  }

  function markDirty() {
    if (readOnly) return;
    dirty = true;
    editVersion += 1;
    refreshStats();
    schedule();
  }

  async function saveNow() {
    if (readOnly) return;
    const body = area.value;
    /* A new file needs a name and something in it. An existing file may be
       cleared on purpose, so only the empty draft is skipped. */
    if (!path && !body.trim()) return;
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
      UI.toast(err.message || 'Could not save this file.');
    } finally {
      saving = false;
      refreshStats();
      if (dirty) schedule();
    }
  }

  function queueSave() {
    saveChain = saveChain.then(saveNow, saveNow);
    return saveChain;
  }

  async function rename(next) {
    if (readOnly) return;
    const clean = cleanName(next);
    if (!clean) { titleInput.value = baseName(); return; }
    if (!path) {
      titleInput.value = clean;
      document.title = clean + ' — Yoph Suite';
      return;
    }
    const dir = path.slice(0, path.lastIndexOf('/')) || '/';
    const target = `${dir}/${clean}${extOf(path)}`;
    if (target === path) return;
    if (VFS.stat(target)) {
      UI.toast('Name already in use.');
      titleInput.value = baseName();
      return;
    }
    clearTimeout(saveTimer);
    await queueSave();
    await VFS.rename(path, target);
    path = target;
    titleInput.value = clean;
    document.title = clean + ' — Yoph Suite';
    history.replaceState(null, '', '?file=' + encodeURIComponent(path));
    refreshStats();
    renderHighlight();
    if (dirty) schedule();
  }

  function showReadOnly(on) {
    area.readOnly = on;
    titleInput.readOnly = on;
    saveBtn.disabled = on;
    document.body.classList.toggle('doc-readonly', on);
    if (on) {
      statSaved.textContent = 'Read only';
      statSaved.classList.remove('saving');
      statSaved.classList.add('readonly-chip');
    }
    syncSaveButton();
  }

  function syncReadOnly() {
    if (!path) return;
    const now = !VFS.canWrite(path);
    if (now === readOnly) return;
    readOnly = now;
    showReadOnly(now);
    refreshStats();
  }

  function wire() {
    saveBtn.innerHTML = UI.icon('save');
    document.querySelector('.page-head a.btn.icon').innerHTML = UI.icon('back');
    syncSaveButton();
    renderHighlight();

    saveBtn.addEventListener('click', () => queueSave());
    area.addEventListener('input', () => {
      markDirty();
      scheduleHighlight();
    });
    area.addEventListener('scroll', syncScroll, { passive: true });
    area.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      area.setRangeText('\t', area.selectionStart, area.selectionEnd, 'end');
      markDirty();
      scheduleHighlight();
    });
    titleInput.addEventListener('change', () => rename(titleInput.value));
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') titleInput.blur(); });

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); queueSave(); }
    });

    document.addEventListener('prefs-change', () => {
      syncSaveButton();
      renderHighlight();
      if (autosaveOn() && dirty) schedule();
    });

    document.addEventListener('cloud-changed', syncReadOnly);
    document.addEventListener('cloud-conflict', e => {
      if (!path || !e.detail || e.detail.path !== path) return;
      path = e.detail.conflictPath;
      titleInput.value = baseName();
      document.title = baseName() + ' — Yoph Suite';
      history.replaceState(null, '', '?file=' + encodeURIComponent(path));
      dirty = false;
      savedAt = Date.now();
      syncReadOnly();
      refreshStats();
      renderHighlight();
    });

    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) Cloud.whenSynced().then(syncReadOnly, () => {});
    window.addEventListener('resize', syncScroll);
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

  async function start() {
    let requested = params.get('file');
    if (requested && /\.yophdoc$/i.test(requested)) {
      location.replace('word-editor.html?doc=' + encodeURIComponent(requested));
      return;
    }
    if (requested && !VFS.stat(requested) && typeof Cloud !== 'undefined' && Cloud.waitForPath) {
      await Cloud.waitForPath(requested, 20000);
    }
    if (requested && !VFS.stat(requested)) {
      UI.toast('File not found. Started a new text file.');
      requested = null;
    }
    path = requested || null;
    if (path) {
      area.value = VFS.read(path) || '';
      titleInput.value = baseName();
      document.title = baseName() + ' — Yoph Suite';
    } else {
      area.value = '';
      titleInput.value = 'Untitled text';
      document.title = 'Text — Yoph Suite';
    }
    readOnly = path ? !VFS.canWrite(path) : false;
    showReadOnly(readOnly);
    wire();
    dirty = false;
    savedAt = path ? Date.now() : 0;
    refreshStats();
    if (!readOnly) area.focus();
  }

  UI.boot().then(start);
})();
