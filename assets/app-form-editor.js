/* Form builder: one question card at a time, saved as a .yophform file. */
(() => {
  const params = new URLSearchParams(location.search);
  const titleInput = document.getElementById('title');
  const descriptionInput = document.getElementById('description');
  const acceptingInput = document.getElementById('accepting');
  const questionsHost = document.getElementById('questions');
  const stateChip = document.getElementById('state');
  const saveBtn = document.getElementById('save');

  let path = params.get('file') || '';
  let form = FormStore.blank();
  let dirty = false;
  let saving = false;
  let readOnly = false;
  let saveTimer = 0;
  let saveChain = Promise.resolve();

  const esc = UI.esc;
  const state = text => {
    stateChip.textContent = text;
    stateChip.classList.toggle('accent', text !== 'Saved');
  };

  function stats() {
    const count = form.questions.length;
    document.getElementById('stat-questions').textContent = count + (count === 1 ? ' question' : ' questions');
    document.getElementById('stat-responses').textContent = form.responses.length + (form.responses.length === 1 ? ' response' : ' responses');
    document.getElementById('stat-file').textContent = path || 'New form';
    if (readOnly) {
      document.getElementById('stat-saved').textContent = 'Read only';
      return;
    }
    document.getElementById('stat-saved').textContent = saving ? 'Saving…' : dirty ? 'Unsaved changes' : path ? 'Saved' : 'Not saved';
  }

  function markDirty() {
    if (readOnly) return;
    dirty = true;
    state('Unsaved');
    stats();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (dirty) queueSave(); }, 900);
  }

  function renderQuestions() {
    if (!form.questions.length) {
      questionsHost.innerHTML = `<div class="empty form-empty">${UI.icon('forum')}<div>Add a multiple-choice or text question.</div></div>`;
      stats();
      return;
    }
    questionsHost.innerHTML = form.questions.map((question, index) => `
      <div class="form-q" data-qid="${esc(question.id)}">
        <div class="form-q-head">
          <span class="form-q-num">${index + 1}</span>
          <input class="input" data-field="label" value="${esc(question.label)}" aria-label="Question ${index + 1}">
          <select class="select" data-field="type" aria-label="Answer type">
            <option value="choice"${question.type === 'choice' ? ' selected' : ''}>Multiple choice</option>
            <option value="text"${question.type === 'text' ? ' selected' : ''}>Text answer</option>
          </select>
          <div class="form-q-tools">
            <button class="btn icon sm" data-act="up" title="Move up" ${index === 0 ? 'disabled' : ''}>${UI.icon('left', 15)}</button>
            <button class="btn icon sm" data-act="down" title="Move down" ${index === form.questions.length - 1 ? 'disabled' : ''}>${UI.icon('right', 15)}</button>
            <button class="btn icon sm" data-act="remove" title="Delete question">${UI.icon('trash', 15)}</button>
          </div>
        </div>
        <div class="form-q-body">
          <label class="form-check"><input type="checkbox" data-field="required"${question.required ? ' checked' : ''}> <span>Required</span></label>
          ${question.type === 'choice' ? `
            <label class="form-check"><input type="checkbox" data-field="multiple"${question.multiple ? ' checked' : ''}> <span>Allow more than one answer</span></label>
            <div class="form-options">
              ${question.options.map((option, optionIndex) => `<div class="form-option">
                <span class="form-option-dot" aria-hidden="true"></span>
                <input class="input" data-field="option" data-index="${optionIndex}" value="${esc(option)}" aria-label="Option ${optionIndex + 1}">
                <button class="btn icon sm" data-act="remove-option" data-index="${optionIndex}" title="Remove option">${UI.icon('close', 14)}</button>
              </div>`).join('')}
            </div>
            <button class="btn sm ghost" data-act="add-option" type="button">${UI.icon('plus', 14)} Add option</button>
          ` : `
            <div class="field"><label>Placeholder</label><input class="input" data-field="placeholder" value="${esc(question.placeholder)}" placeholder="Optional hint"></div>
            <label class="form-check"><input type="checkbox" data-field="multiline"${question.multiline ? ' checked' : ''}> <span>Use a larger answer box</span></label>
          `}
        </div>
      </div>`).join('');
    stats();
  }

  function questionFor(node) {
    const card = node.closest('.form-q');
    if (!card) return null;
    return form.questions.find(item => item.id === card.dataset.qid) || null;
  }

  function updateFromField(event) {
    const target = event.target;
    const question = questionFor(target);
    if (!question) return;
    const field = target.dataset.field;
    if (!field) return;
    if (field === 'option') {
      question.options[Number(target.dataset.index)] = target.value;
    } else if (field === 'required' || field === 'multiple' || field === 'multiline') {
      question[field] = target.checked;
    } else if (field === 'type') {
      question.type = target.value === 'text' ? 'text' : 'choice';
      if (question.type === 'text') question.options = [];
      else if (!question.options.length) question.options = ['Option 1', 'Option 2'];
      renderQuestions();
    } else {
      question[field] = target.value;
    }
    markDirty();
  }

  function wireQuestions() {
    questionsHost.addEventListener('input', event => {
      if (event.target.matches('input, textarea')) updateFromField(event);
    });
    questionsHost.addEventListener('change', event => {
      if (event.target.matches('input, select')) updateFromField(event);
    });
    questionsHost.addEventListener('click', event => {
      const button = event.target.closest('[data-act]');
      if (!button) return;
      const question = questionFor(button);
      if (!question) return;
      const index = form.questions.indexOf(question);
      const act = button.dataset.act;
      if (act === 'remove') {
        form.questions.splice(index, 1);
        renderQuestions();
        markDirty();
      } else if (act === 'up' && index > 0) {
        [form.questions[index - 1], form.questions[index]] = [form.questions[index], form.questions[index - 1]];
        renderQuestions();
        markDirty();
      } else if (act === 'down' && index < form.questions.length - 1) {
        [form.questions[index + 1], form.questions[index]] = [form.questions[index], form.questions[index + 1]];
        renderQuestions();
        markDirty();
      } else if (act === 'add-option') {
        question.options.push('Option ' + (question.options.length + 1));
        renderQuestions();
        markDirty();
      } else if (act === 'remove-option') {
        if (question.options.length <= 1) return UI.toast('A choice needs at least one option.');
        question.options.splice(Number(button.dataset.index), 1);
        renderQuestions();
        markDirty();
      }
    });
  }

  function addQuestion(type) {
    form.questions.push(FormStore.question(null, type));
    renderQuestions();
    markDirty();
  }

  async function idFor(path) {
    const until = Date.now() + 15000;
    while (Date.now() < until) {
      const meta = VFS.meta(path);
      if (meta && meta.id) return meta.id;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return '';
  }

  async function save() {
    if (readOnly || saving) return path;
    if (!path && !form.title.trim() && !form.description.trim() && !form.questions.length) return path;
    if (!form.title.trim()) {
      form.title = 'Untitled form';
      titleInput.value = form.title;
    }
    if (!path) {
      if (!VFS.stat(FormStore.DIR)) await VFS.mkdir(FormStore.DIR);
      path = FormStore.uniquePath(form.title);
    }
    saving = true;
    stats();
    try {
      await FormStore.save(path, form);
      form.updatedAt = Date.now();
      dirty = false;
      history.replaceState(null, '', '?file=' + encodeURIComponent(path));
      document.title = form.title + ' — Yoph Suite';
      state('Saved');
      stats();
    } catch (err) {
      state('Not saved');
      UI.toast(err.message || 'Could not save this form.');
    } finally {
      saving = false;
      stats();
    }
    return path;
  }

  function queueSave() {
    saveChain = saveChain.then(save, save);
    return saveChain;
  }

  async function flush() {
    clearTimeout(saveTimer);
    if (dirty) await queueSave();
    else await saveChain;
    return path;
  }

  async function tryForm() {
    const target = await flush();
    if (!target) return UI.toast('Add a title or a question first.');
    const id = await idFor(target);
    if (!id) return UI.toast('The form is still saving. Try again in a moment.');
    location.href = 'form.html?preview=' + encodeURIComponent(id);
  }

  async function viewResponses() {
    const target = await flush();
    if (!target) return UI.toast('Save the form first.');
    location.href = 'form-responses.html?file=' + encodeURIComponent(target);
  }

  async function shareForm() {
    const target = await flush();
    if (!target) return UI.toast('Save the form first.');
    FormShare.open(target, form);
  }

  function renderAll() {
    titleInput.value = form.title === 'Untitled form' ? '' : form.title;
    descriptionInput.value = form.description;
    acceptingInput.checked = form.accepting;
    document.title = (form.title || 'Untitled form') + ' — Yoph Suite';
    renderQuestions();
    stats();
  }

  async function load() {
    if (!path) {
      form = FormStore.blank();
      state('New');
      renderAll();
      return;
    }
    if (!VFS.stat(path) && typeof Cloud !== 'undefined' && Cloud.waitForPath) await Cloud.waitForPath(path, 20000);
    const meta = VFS.meta(path);
    if (meta && meta.access && meta.access !== 'owner' && meta.access !== 'edit') {
      location.replace('form-responses.html?file=' + encodeURIComponent(path));
      return;
    }
    const found = await FormStore.load(path);
    if (!found) {
      UI.toast('That form could not be opened.');
      location.replace('forms.html');
      return;
    }
    form = found;
    readOnly = !VFS.canWrite(path);
    if (readOnly) {
      titleInput.readOnly = true;
      descriptionInput.readOnly = true;
      acceptingInput.disabled = true;
      saveBtn.disabled = true;
      state('Read only');
    }
    renderAll();
  }

  function wire() {
    document.getElementById('back').innerHTML = UI.icon('back');
    document.getElementById('try').innerHTML = UI.icon('play');
    document.getElementById('responses').innerHTML = UI.icon('table');
    document.getElementById('share').innerHTML = UI.icon('share');
    saveBtn.innerHTML = UI.icon('save') + 'Save';
    document.getElementById('add-choice').innerHTML = UI.icon('plus') + 'Multiple choice';
    document.getElementById('add-text').innerHTML = UI.icon('plus') + 'Text answer';

    titleInput.addEventListener('input', () => {
      form.title = titleInput.value;
      document.title = (form.title || 'Untitled form') + ' — Yoph Suite';
      markDirty();
    });
    descriptionInput.addEventListener('input', () => { form.description = descriptionInput.value; markDirty(); });
    acceptingInput.addEventListener('change', () => { form.accepting = acceptingInput.checked; markDirty(); });
    document.getElementById('add-choice').addEventListener('click', () => addQuestion('choice'));
    document.getElementById('add-text').addEventListener('click', () => addQuestion('text'));
    saveBtn.addEventListener('click', () => queueSave());
    document.getElementById('try').addEventListener('click', tryForm);
    document.getElementById('responses').addEventListener('click', viewResponses);
    document.getElementById('share').addEventListener('click', shareForm);
    document.getElementById('back').addEventListener('click', async event => {
      if (dirty) { event.preventDefault(); await flush(); location.href = 'forms.html'; }
    });
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        queueSave();
      }
    });
    window.addEventListener('beforeunload', event => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = 'This form has not been saved yet.';
    });
    wireQuestions();
  }

  UI.boot({ active: 'forms' }).then(async () => {
    wire();
    await load();
  });
})();
