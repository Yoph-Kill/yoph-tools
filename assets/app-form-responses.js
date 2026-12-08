/* Response viewer: the form's file share decides who can read this page. */
(() => {
  const params = new URLSearchParams(location.search);
  const path = params.get('file') || '';
  const title = document.getElementById('title');
  const count = document.getElementById('count');
  const host = document.getElementById('responses');
  let form = null;

  const esc = UI.esc;

  function anonymousAvatar() {
    return '<span class="avatar form-anon-avatar" style="--av:#9aa0a6;width:28px;height:28px;font-size:15px" aria-hidden="true">?</span>';
  }

  function whenText(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return UI.fmtTime(d);
    return UI.fmtDate(d) + ' at ' + UI.fmtTime(d);
  }

  function answerHtml(question, response) {
    const value = response.answers ? response.answers[question.id] : undefined;
    if (Array.isArray(value)) {
      if (!value.length) return '<span class="muted">No answer</span>';
      return '<div class="form-answer-chips">' + value.map(item => '<span class="chip">' + esc(item) + '</span>').join('') + '</div>';
    }
    if (value == null || value === '') return '<span class="muted">No answer</span>';
    return '<div class="form-answer-text">' + esc(value).replace(/\n/g, '<br>') + '</div>';
  }

  function render() {
    if (!form) return;
    title.textContent = form.title;
    document.title = form.title + ' — Responses — Yoph Suite';
    const total = form.responses.length;
    count.textContent = total + (total === 1 ? ' response' : ' responses');
    count.classList.toggle('accent', total > 0);
    const canEdit = FormStore.canEdit(path);
    document.getElementById('edit').hidden = !canEdit;
    document.getElementById('export').disabled = !total;
    if (!total) {
      host.innerHTML = `<div class="empty">${UI.icon('monitoring')}<div>No responses yet. Share the fill link to start collecting answers.</div></div>`;
      return;
    }
    const questions = form.questions;
    const responses = form.responses.slice().reverse();
    host.innerHTML = responses.map((response, index) => {
      const who = response.user;
      const name = who ? (who.displayName || who.username) : 'No login';
      const username = who ? '@' + who.username : 'Not signed in';
      return `<article class="form-response">
        <header class="form-response-head">
          ${who ? Cloud.avatar(who, 28) : anonymousAvatar()}
          <div class="grow">
            <div class="form-response-name">${esc(name)}</div>
            <div class="form-response-meta">${esc(username)} · ${whenText(response.at)}</div>
          </div>
          <span class="form-response-number">#${responses.length - index}</span>
          ${canEdit ? `<button class="btn icon form-response-delete" type="button" data-delete-response="${esc(response.id)}" title="Delete response" aria-label="Delete response">${UI.icon('trash', 18)}</button>` : ''}
        </header>
        <div class="form-response-answers">
          ${questions.map(question => `<div class="form-response-answer">
            <div class="form-response-q">${esc(question.label)}</div>
            ${answerHtml(question, response)}
          </div>`).join('')}
        </div>
      </article>`;
    }).join('');
  }

  async function deleteResponse(response) {
    if (!form || !FormStore.canEdit(path)) return;
    const who = response.user ? (response.user.displayName || response.user.username) : 'No login';
    const ok = await UI.confirm({
      title: 'Delete this response?',
      body: 'The response from ' + esc(who) + ' will be deleted. This cannot be undone.',
      confirm: 'Delete response',
      danger: true,
    });
    if (!ok) return;
    const previous = form.responses;
    form.responses = previous.filter(item => item.id !== response.id);
    try {
      await FormStore.save(path, form);
      render();
      UI.toast('Response deleted.');
    } catch (err) {
      form.responses = previous;
      UI.toast(err.message || 'The response could not be deleted.');
    }
  }

  async function load() {
    if (!path) {
      host.innerHTML = `<div class="empty">${UI.icon('monitoring')}<div>No form selected.</div></div>`;
      return;
    }
    if (!VFS.stat(path) && typeof Cloud !== 'undefined' && Cloud.waitForPath) await Cloud.waitForPath(path, 20000);
    try {
      const found = await FormStore.load(path);
      if (!found) throw new Error('That form could not be opened.');
      form = found;
      render();
    } catch (err) {
      host.innerHTML = `<div class="empty">${UI.icon('warning')}<div>${esc(err.message)}</div></div>`;
    }
  }

  async function idFor(target) {
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      const meta = VFS.meta(target);
      if (meta && meta.id) return meta.id;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return '';
  }

  function exportCsv() {
    if (!form) return;
    const blob = new Blob([FormStore.csv(form)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = form.title.replace(/[\\/:*?"<>|]/g, '') + ' responses.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  UI.boot({ active: 'forms' }).then(async () => {
    document.getElementById('back').innerHTML = UI.icon('back');
    document.getElementById('edit').innerHTML = UI.icon('edit');
    document.getElementById('try').innerHTML = UI.icon('play');
    document.getElementById('share').innerHTML = UI.icon('share');
    document.getElementById('export').innerHTML = UI.icon('download');

    document.getElementById('edit').addEventListener('click', () => {
      location.href = 'form-editor.html?file=' + encodeURIComponent(path);
    });
    document.getElementById('try').addEventListener('click', async () => {
      const id = await idFor(path);
      if (!id) return UI.toast('The form is still saving. Try again in a moment.');
      location.href = 'form.html?preview=' + encodeURIComponent(id);
    });
    document.getElementById('share').addEventListener('click', () => {
      if (form) FormShare.open(path, form);
    });
    document.getElementById('export').addEventListener('click', exportCsv);
    host.addEventListener('click', event => {
      const button = event.target.closest('[data-delete-response]');
      if (!button || !form) return;
      const response = form.responses.find(item => item.id === button.dataset.deleteResponse);
      if (response) deleteResponse(response);
    });
    document.addEventListener('cloud-changed', () => { load(); });
    await load();
  });
})();
