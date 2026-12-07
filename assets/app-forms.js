/* Forms home: pick a form, try it, share it or read its responses. */
(() => {
  let query = '';

  const base = path => path.split('/').pop();
  const esc = UI.esc;

  function open(path) {
    location.href = (FormStore.canEdit(path) ? 'form-editor.html?file=' : 'form-responses.html?file=') + encodeURIComponent(path);
  }

  function responses(path) {
    location.href = 'form-responses.html?file=' + encodeURIComponent(path);
  }

  async function tryForm(path) {
    const meta = VFS.meta(path);
    if (!meta || !meta.id) return UI.toast('Save the form before trying it.');
    location.href = 'form.html?preview=' + encodeURIComponent(meta.id);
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
      host.innerHTML = `<div class="empty">${UI.icon('forum')}<div>${all.length ? 'No matching forms.' : 'No forms yet. Create one to collect answers.'}</div></div>`;
      return;
    }
    host.innerHTML = list.map(item => {
      const form = item.form;
      const count = form.responses.length;
      const questions = form.questions.length;
      return `<div class="doc-row" data-path="${esc(item.path)}">
        <div class="ic">${UI.icon('forum')}</div>
        <div class="grow" role="button" tabindex="0">
          <div class="title truncate">${esc(form.title)}</div>
          <div class="meta truncate">${questions} ${questions === 1 ? 'question' : 'questions'} · ${count} ${count === 1 ? 'response' : 'responses'}${item.sharedBy ? ' · Shared by ' + esc(item.sharedBy) : ''}${form.accepting ? '' : ' · Closed'}</div>
        </div>
        <div class="meta when" style="white-space:nowrap">${UI.fmtDate(item.mtime)}</div>
        <div class="actions">
          <button class="btn icon sm" data-act="responses" title="Responses">${UI.icon('table')}</button>
          <button class="btn icon sm" data-act="try" title="Try form">${UI.icon('play')}</button>
          <button class="btn icon sm" data-act="share" title="Share">${UI.icon('share')}</button>
          ${item.writable ? `<button class="btn icon sm" data-act="delete" title="Delete">${UI.icon('trash')}</button>` : ''}
        </div>
      </div>`;
    }).join('');

    host.querySelectorAll('.doc-row').forEach(row => {
      const path = row.dataset.path;
      const item = all.find(entry => entry.path === path);
      if (!item) return;
      row.querySelector('.grow').addEventListener('click', () => open(path));
      row.querySelector('.grow').addEventListener('keydown', event => { if (event.key === 'Enter') open(path); });
      row.querySelector('[data-act="responses"]')?.addEventListener('click', event => { event.stopPropagation(); responses(path); });
      row.querySelector('[data-act="try"]')?.addEventListener('click', event => { event.stopPropagation(); tryForm(path); });
      row.querySelector('[data-act="share"]')?.addEventListener('click', event => { event.stopPropagation(); FormShare.open(path, item.form); });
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
