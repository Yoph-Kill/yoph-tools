/* Forms home: open, rename, download or delete a form. */
(() => {
  let query = '';

  const base = path => path.split('/').pop();
  const esc = UI.esc;

  function open(path) {
    location.href = (FormStore.canEdit(path) ? 'form-editor.html?file=' : 'form-responses.html?file=') + encodeURIComponent(path);
  }

  function download(path, item) {
    const body = VFS.read(path) || JSON.stringify(item.form, null, 2);
    const blob = new Blob([body], { type: 'application/json' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = base(path);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function rename(path, item) {
    const current = item.name;
    const next = await UI.prompt({ title: 'Rename', label: 'Name', value: current, confirm: 'Rename' });
    if (!next) return;
    const clean = String(next).replace(/[\\/:*?"<>|]/g, '').trim();
    if (!clean || clean === current) return;
    const target = FormStore.DIR + '/' + clean + '.yophform';
    if (VFS.stat(target)) return UI.toast('Name already in use.');
    await VFS.rename(path, target);
    await FormStore.save(target, Object.assign({}, item.form, { title: clean }));
    render();
  }

  async function remove(path, form) {
    const ok = await UI.confirm({
      title: 'Delete this form?',
      body: esc(form.title) + ' and every response will be deleted. This cannot be undone.',
      confirm: 'Delete form',
      danger: true,
    });
    if (!ok) return;
    await VFS.remove(path);
    render();
  }

  function render() {
    const all = FormStore.list();
    const needle = query.toLowerCase();
    const list = needle
      ? all.filter(item => (item.form.title + ' ' + item.form.description).toLowerCase().includes(needle))
      : all;
    const host = document.getElementById('forms');
    if (!list.length) {
      host.innerHTML = `<div class="empty">${UI.icon('quiz')}<div>${all.length ? 'No matching forms.' : 'No forms yet. Create one to collect answers.'}</div></div>`;
      return;
    }
    host.innerHTML = list.map(item => {
      const form = item.form;
      const count = form.responses.length;
      const questions = form.questions.length;
      return `<div class="doc-row" data-path="${esc(item.path)}">
        <div class="ic">${UI.icon('quiz')}</div>
        <div class="grow" role="button" tabindex="0">
          <div class="title truncate">${esc(form.title)}</div>
          <div class="meta truncate">${questions} ${questions === 1 ? 'question' : 'questions'} · ${count} ${count === 1 ? 'response' : 'responses'}${item.sharedBy ? ' · Shared by ' + esc(item.sharedBy) : ''}${form.accepting ? '' : ' · Closed'}</div>
        </div>
        <div class="meta when" style="white-space:nowrap">${UI.fmtDate(item.mtime)}</div>
        <div class="actions">
          ${item.writable ? `<button class="btn icon" data-act="rename" title="Rename">${UI.icon('edit')}</button>` : ''}
          <button class="btn icon" data-act="download" title="Download">${UI.icon('download')}</button>
          ${item.writable ? `<button class="btn icon" data-act="delete" title="Delete">${UI.icon('trash')}</button>` : ''}
        </div>
      </div>`;
    }).join('');

    host.querySelectorAll('.doc-row').forEach(row => {
      const path = row.dataset.path;
      const item = all.find(entry => entry.path === path);
      if (!item) return;
      row.querySelector('.grow').addEventListener('click', () => open(path));
      row.querySelector('.grow').addEventListener('keydown', event => { if (event.key === 'Enter') open(path); });
      row.querySelector('[data-act="rename"]')?.addEventListener('click', event => { event.stopPropagation(); rename(path, item); });
      row.querySelector('[data-act="download"]')?.addEventListener('click', event => { event.stopPropagation(); download(path, item); });
      row.querySelector('[data-act="delete"]')?.addEventListener('click', event => { event.stopPropagation(); remove(path, item.form); });
    });
  }

  UI.boot({ active: 'forms' }).then(async () => {
    if (!VFS.stat(FormStore.DIR)) await VFS.mkdir(FormStore.DIR);
    document.getElementById('new-form').innerHTML = UI.icon('plus') + 'New form';
    document.getElementById('new-form').addEventListener('click', () => { location.href = 'form-editor.html'; });
    document.getElementById('search').addEventListener('input', event => { query = event.target.value.trim(); render(); });
    document.addEventListener('cloud-changed', render);
    render();
  });
})();
