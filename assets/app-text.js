/* Raw text editor: plain text files in the same tree as the rest of the suite. */
(() => {
  const area = document.getElementById('text');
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
  let saveChain = Promise.resolve();

  const extOf = value => {
    const name = value.split('/').pop();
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
    if (readOnly || UI.prefs.get('autosave') !== 'on') return;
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
    if (!path) { titleInput.value = clean; return; }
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
    area.spellcheck = UI.prefs.get('spellcheck') === 'on';

    saveBtn.addEventListener('click', () => queueSave());
    area.addEventListener('input', markDirty);
    area.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      area.setRangeText('\t', area.selectionStart, area.selectionEnd, 'end');
      markDirty();
    });
    titleInput.addEventListener('change', () => rename(titleInput.value));
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') titleInput.blur(); });

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); queueSave(); }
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
    });

    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) Cloud.whenSynced().then(syncReadOnly, () => {});
    window.addEventListener('pagehide', () => { if (dirty) queueSave(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && dirty) queueSave(); });
  }

  async function start() {
    let requested = params.get('file');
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
