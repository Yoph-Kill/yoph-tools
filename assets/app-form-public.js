/* Public form page: a fill link or an owner's test preview. It never asks for
 * the response list, and a preview response is not saved. */
(() => {
  const params = new URLSearchParams(location.search);
  const token = params.get('t') || '';
  const preview = params.get('preview') || '';
  const title = document.getElementById('form-title');
  const description = document.getElementById('form-description');
  const owner = document.getElementById('form-owner');
  const identity = document.getElementById('form-identity');
  const error = document.getElementById('form-error');
  const answersHost = document.getElementById('form-answers');
  const actions = document.getElementById('form-actions');
  const submit = document.getElementById('form-submit');
  const success = document.getElementById('form-success');
  const successText = document.getElementById('form-success-text');

  let form = null;

  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function fail(message) {
    error.textContent = message;
    error.classList.add('on');
  }

  function showSuccess(message) {
    answersHost.hidden = true;
    actions.hidden = true;
    identity.hidden = true;
    success.hidden = false;
    successText.textContent = message;
  }

  function identityLine() {
    if (preview) {
      identity.innerHTML = '<span class="badge">Test preview</span> Responses here are not saved.';
      return;
    }
    if (Cloud.signedIn && Cloud.user) {
      identity.innerHTML = Cloud.avatar(Cloud.user, 22) + '<span>Responding as <b>' + esc(Cloud.nameOf(Cloud.user))
        + '</b> <small>@' + esc(Cloud.user.username) + '</small></span>';
      return;
    }
    identity.innerHTML = 'You are not signed in. Your response will be recorded as <b>No login</b>.';
  }

  function render() {
    document.title = (form.title || 'Form') + ' — Yoph Suite';
    title.textContent = form.title || 'Form';
    description.textContent = form.description || '';
    description.hidden = !form.description;
    if (form.owner) {
      owner.innerHTML = 'Shared by ' + Cloud.avatar(form.owner, 20) + ' ' + esc(Cloud.nameOf(form.owner));
      owner.hidden = false;
    }
    identityLine();

    if (!form.accepting && !preview) {
      answersHost.innerHTML = '<div class="form-public-closed">This form is no longer accepting responses.</div>';
      actions.hidden = true;
      return;
    }
    if (!form.questions.length) {
      answersHost.innerHTML = '<div class="form-public-closed">This form has no questions yet.</div>';
      actions.hidden = true;
      return;
    }

    answersHost.innerHTML = form.questions.map((question, index) => {
      const required = question.required ? '<span class="form-required">Required</span>' : '<span class="form-optional">Optional</span>';
      const label = `<div class="form-public-label"><span>${esc(question.label)}</span>${required}</div>`;
      if (question.type === 'text') {
        const field = question.multiline
          ? `<textarea class="textarea" name="q_${esc(question.id)}" rows="4" placeholder="${esc(question.placeholder)}"></textarea>`
          : `<input class="input" name="q_${esc(question.id)}" placeholder="${esc(question.placeholder)}">`;
        return `<div class="form-public-q" data-qid="${esc(question.id)}" data-type="text">${label}${field}</div>`;
      }
      const type = question.multiple ? 'checkbox' : 'radio';
      return `<div class="form-public-q" data-qid="${esc(question.id)}" data-type="choice" data-multiple="${question.multiple ? 1 : 0}">
        ${label}
        <div class="form-public-choices">${question.options.map((option, optionIndex) => `
          <label class="form-public-choice"><input type="${type}" name="q_${esc(question.id)}" value="${esc(option)}"> <span>${esc(option)}</span></label>`).join('')}
        </div>
        ${question.multiple ? '<div class="hint">Choose as many as you need.</div>' : ''}
      </div>`;
    }).join('');

    actions.hidden = false;
    submit.textContent = preview ? 'Test submit' : 'Submit response';
  }

  function collect() {
    const out = {};
    for (const question of form.questions) {
      if (question.type === 'text') {
        const field = answersHost.querySelector(`[name="q_${CSS.escape(question.id)}"]`);
        const value = field ? String(field.value || '').trim() : '';
        if (question.required && !value) throw new Error('Please answer “' + question.label + '”.');
        if (value) out[question.id] = value;
        continue;
      }
      const fields = [...answersHost.querySelectorAll(`[name="q_${CSS.escape(question.id)}"]:checked`)];
      const values = fields.map(field => field.value);
      if (question.required && !values.length) throw new Error('Please answer “' + question.label + '”.');
      if (values.length) out[question.id] = question.multiple ? values : values[0];
    }
    return out;
  }

  async function send() {
    error.classList.remove('on');
    let values;
    try { values = collect(); }
    catch (err) { fail(err.message); return; }
    submit.disabled = true;
    submit.textContent = 'Sending…';
    if (preview) {
      showSuccess('Test complete. This response was not saved.');
      return;
    }
    try {
      await Cloud.call('forms.submit', { token, answers: values }, { anonymous: !Cloud.signedIn });
      showSuccess(Cloud.signedIn ? 'Thank you. The owner can see your answer.' : 'Thank you. Your response was saved as No login.');
    } catch (err) {
      submit.disabled = false;
      submit.textContent = 'Submit response';
      fail(err.message || 'The response could not be sent.');
    }
  }

  async function start() {
    if (!token && !preview) return fail('This form link is missing its token.');
    if (Cloud.hasToken) {
      try { await Cloud.restore(); } catch (_) { /* the public form still works */ }
    }
    if (preview && !Cloud.signedIn) {
      location.replace('signin.html?next=' + encodeURIComponent('form.html?preview=' + preview));
      return;
    }
    try {
      const data = preview
        ? await Cloud.call('forms.get', { fileId: preview })
        : await Cloud.call('forms.public', { token }, { anonymous: !Cloud.signedIn });
      form = data.form;
      form.owner = data.owner || null;
      if (!form) throw new Error('That form could not be read.');
      render();
    } catch (err) {
      if (err && err.code === 401 && preview) {
        location.replace('signin.html?next=' + encodeURIComponent('form.html?preview=' + preview));
        return;
      }
      fail(err.message || 'That form could not be opened.');
    }
  }

  submit.addEventListener('click', send);
  start();
})();
