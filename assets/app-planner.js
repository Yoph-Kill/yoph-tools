/* Planner: named lists, tasks you tick off, and due dates the calendar shows. */
(() => {
  const board = document.getElementById('board');
  const countChip = document.getElementById('count');
  const newListBtn = document.getElementById('new-list');

  let dragId = null;

  const shortDate = key => new Date(key + 'T00:00:00')
    .toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  function dueLabel(key) {
    if (!key) return '';
    const now = new Date();
    const today = CAL.day(now);
    const tomorrow = CAL.day(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    if (key === today) return 'Today';
    if (key === tomorrow) return 'Tomorrow';
    const date = new Date(key + 'T00:00:00');
    return date.getFullYear() === now.getFullYear()
      ? shortDate(key)
      : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* A date needs a date field, which UI.prompt does not have. */
  function pickDate(current) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <h2>Due date</h2>
        <p class="meta" style="margin:2px 0 14px">Shown in the calendar on this date.</p>
        <input class="input" type="date" id="due-input" value="${current || ''}">
        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px">
          <button class="btn ghost" data-cancel type="button">Cancel</button>
          <button class="btn outline" data-clear type="button">No date</button>
          <button class="btn primary" data-ok type="button">Save</button>
        </div>
      </div>`;
      const close = value => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(value); };
      const onKey = e => { if (e.key === 'Escape') close(null); };
      scrim.addEventListener('click', e => {
        if (e.target === scrim || e.target.closest('[data-cancel]')) return close(null);
        if (e.target.closest('[data-clear]')) return close('');
        if (e.target.closest('[data-ok]')) return close(scrim.querySelector('#due-input').value);
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(scrim);
      const input = scrim.querySelector('#due-input');
      input.focus();
      input.addEventListener('keydown', e => { if (e.key === 'Enter') close(input.value); });
    });
  }

  function taskRow(task) {
    const late = task.due && !task.done && task.due < CAL.day(new Date());
    return `<div class="task ${task.done ? 'is-done' : ''}" draggable="true" data-id="${task.id}">
      <button class="check ${task.done ? 'on' : ''}" data-check="${task.id}" role="checkbox"
        aria-checked="${task.done}" title="${task.done ? 'Mark as not done' : 'Mark as done'}">${UI.icon('check', 13)}</button>
      <div class="grow">
        <div class="t">${UI.esc(task.title)}</div>
        ${task.due ? `<button class="due ${late ? 'late' : ''}" data-due="${task.id}" title="Due ${task.due}">
          ${UI.icon('calendar', 12)}<span>${dueLabel(task.due)}</span></button>` : ''}
      </div>
      <span class="pri ${task.priority}" data-pri="${task.id}" title="Priority: ${task.priority}"></span>
      <button class="x" data-more="${task.id}" title="More">${UI.icon('more', 14)}</button>
    </div>`;
  }

  function column(list) {
    const hideDone = UI.prefs.get('hideDone') === 'on';
    const tasks = PLAN.tasks(list.id).filter(t => !hideDone || !t.done)
      .slice()
      .sort((a, b) => Number(a.done) - Number(b.done) || a.created - b.created);
    const open = tasks.filter(t => !t.done).length;
    return `<section class="column" data-list="${list.id}">
      <div class="col-head">
        <h2 data-rename-list="${list.id}" title="Rename this list">${UI.esc(list.name)}</h2>
        <span class="col-count">${open}</span>
        <div class="grow"></div>
        <button class="btn icon sm" data-list-menu="${list.id}" title="List options">${UI.icon('more', 15)}</button>
      </div>
      <div class="tasks">${tasks.map(taskRow).join('')}</div>
      <div class="add-task">
        <input class="input" data-add="${list.id}" placeholder="Add a task" autocomplete="off">
      </div>
    </section>`;
  }

  function render() {
    board.innerHTML = PLAN.lists().map(column).join('');

    const open = PLAN.openCount();
    const late = PLAN.overdue().length;
    countChip.textContent = open + ' open' + (late ? ' · ' + late + ' late' : '');
    countChip.classList.toggle('accent', late > 0);
    wire();
  }

  async function renameTask(task) {
    const next = await UI.prompt({ title: 'Rename', label: 'Task', value: task.title, confirm: 'Save' });
    if (next == null) return;
    PLAN.updateTask(task.id, { title: next });
    render();
  }

  async function deleteTask(task) {
    const ok = await UI.confirm({
      title: 'Delete task?',
      body: '“' + UI.esc(task.title) + '” will be deleted.',
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return;
    PLAN.removeTask(task.id);
    render();
  }

  async function taskMenu(task) {
    const options = [
      { value: 'rename', label: 'Rename', icon: 'edit' },
      { value: 'due', label: task.due ? 'Due ' + dueLabel(task.due) : 'Set a due date', icon: 'calendar' },
      { value: 'toggle', label: task.done ? 'Mark as not done' : 'Mark as done', icon: 'check' },
    ];
    for (const list of PLAN.lists()) {
      if (list.id !== task.listId) options.push({ value: 'move:' + list.id, label: 'Move to ' + list.name, icon: 'right' });
    }
    options.push({ value: 'delete', label: 'Delete', icon: 'trash', danger: true });

    const pick = await UI.choose({ title: task.title, options });
    if (!pick) return;
    if (pick === 'rename') return renameTask(task);
    if (pick === 'delete') return deleteTask(task);
    if (pick === 'toggle') { PLAN.toggleTask(task.id); return render(); }
    if (pick === 'due') {
      const due = await pickDate(task.due);
      if (due === null) return;
      PLAN.updateTask(task.id, { due });
      return render();
    }
    if (pick.startsWith('move:')) {
      PLAN.updateTask(task.id, { listId: pick.slice(5) });
      render();
    }
  }

  async function renameList(list) {
    const next = await UI.prompt({ title: 'Rename list', label: 'List name', value: list.name, confirm: 'Save' });
    if (next == null) return;
    PLAN.renameList(list.id, next);
    render();
  }

  async function listMenu(list) {
    const done = PLAN.tasks(list.id).filter(t => t.done).length;
    const options = [
      { value: 'rename', label: 'Rename list', icon: 'edit' },
      { value: 'add', label: 'Add a task', icon: 'plus' },
    ];
    if (done) options.push({ value: 'clear', label: 'Clear ' + done + ' done', icon: 'check' });
    options.push({ value: 'delete', label: 'Delete list', icon: 'trash', danger: true });

    const pick = await UI.choose({ title: list.name, options });
    if (!pick) return;
    if (pick === 'rename') return renameList(list);
    if (pick === 'add') {
      const input = board.querySelector(`[data-add="${list.id}"]`);
      if (input) input.focus();
      return;
    }
    if (pick === 'clear') {
      PLAN.tasks(list.id).filter(t => t.done).forEach(t => PLAN.removeTask(t.id));
      return render();
    }
    if (pick === 'delete') {
      const count = PLAN.tasks(list.id).length;
      const ok = await UI.confirm({
        title: 'Delete “' + UI.esc(list.name) + '”?',
        body: count ? count + ' tasks are deleted with it.' : 'The list is empty.',
        confirm: 'Delete list',
        danger: true,
      });
      if (!ok) return;
      if (!PLAN.removeList(list.id)) UI.toast('Keep at least one list.');
      render();
    }
  }

  async function newList() {
    const name = await UI.prompt({
      title: 'New list',
      label: 'List name',
      placeholder: 'Work, Home, Someday…',
      confirm: 'Create',
    });
    if (name == null) return;
    const list = PLAN.addList(name);
    render();
    const input = board.querySelector(`[data-add="${list.id}"]`);
    if (input) input.focus();
  }

  function wire() {
    board.querySelectorAll('[data-check]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        PLAN.toggleTask(btn.dataset.check);
        render();
      });
    });

    board.querySelectorAll('[data-pri]').forEach(dot => {
      dot.addEventListener('click', () => {
        const task = PLAN.allTasks().find(t => t.id === dot.dataset.pri);
        if (!task) return;
        const next = PLAN.PRIORITIES[(PLAN.PRIORITIES.indexOf(task.priority) + 1) % PLAN.PRIORITIES.length];
        PLAN.updateTask(task.id, { priority: next });
        render();
      });
    });

    board.querySelectorAll('[data-due]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const task = PLAN.allTasks().find(t => t.id === btn.dataset.due);
        if (!task) return;
        const due = await pickDate(task.due);
        if (due === null) return;
        PLAN.updateTask(task.id, { due });
        render();
      });
    });

    board.querySelectorAll('[data-more]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const task = PLAN.allTasks().find(t => t.id === btn.dataset.more);
        if (task) taskMenu(task);
      });
    });

    board.querySelectorAll('[data-list-menu]').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = PLAN.list(btn.dataset.listMenu);
        if (list) listMenu(list);
      });
    });

    board.querySelectorAll('[data-rename-list]').forEach(head => {
      head.addEventListener('click', () => {
        const list = PLAN.list(head.dataset.renameList);
        if (list) renameList(list);
      });
    });

    board.querySelectorAll('.task').forEach(card => {
      const id = card.dataset.id;
      card.addEventListener('dragstart', () => { dragId = id; card.classList.add('dragging'); });
      card.addEventListener('dragend', () => { dragId = null; card.classList.remove('dragging'); });
      card.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        const task = PLAN.allTasks().find(t => t.id === id);
        if (task) renameTask(task);
      });
    });

    board.querySelectorAll('.column[data-list]').forEach(col => {
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('dropping'); });
      col.addEventListener('dragleave', () => col.classList.remove('dropping'));
      col.addEventListener('drop', e => {
        e.preventDefault();
        col.classList.remove('dropping');
        if (!dragId) return;
        PLAN.updateTask(dragId, { listId: col.dataset.list });
        render();
      });
    });

    board.querySelectorAll('[data-add]').forEach(input => {
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        const title = input.value.trim();
        if (!title) return;
        PLAN.addTask({ listId: input.dataset.add, title });
        input.value = '';
        render();
        const again = board.querySelector(`[data-add="${input.dataset.add}"]`);
        if (again) again.focus();
      });
    });

  }

  Promise.all([UI.boot(), CAL.ensure(), PLAN.ensure()]).then(() => {
    newListBtn.addEventListener('click', newList);
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); PLAN.save(); }
    });
    render();
  });
})();
