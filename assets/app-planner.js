/* Planner: three columns, drag between them, priorities cycle on click. */
(() => {
  const PATH = '/data/planner.json';
  const COLUMNS = [
    { id: 'today', title: 'Today' },
    { id: 'doing', title: 'Doing' },
    { id: 'done', title: 'Done' },
  ];
  const PRIORITIES = ['low', 'normal', 'high'];
  const board = document.getElementById('board');
  const countChip = document.getElementById('count');

  let state = { tasks: [] };
  let dragId = null;

  const uid = () => Math.random().toString(36).slice(2, 9);
  const save = () => VFS.writeJSON(PATH, state).catch(err => UI.toast(err.message));

  function render() {
    board.innerHTML = COLUMNS.map(col => {
      const tasks = state.tasks.filter(t => t.status === col.id);
      return `<section class="column" data-drop="${col.id}">
        <h2>${col.title} <span>${tasks.length}</span></h2>
        <div class="tasks">
          ${tasks.map(t => `<div class="task" draggable="true" data-id="${t.id}">
            <span class="pri ${t.priority}" title="Priority: ${t.priority}"></span>
            <span class="t">${UI.esc(t.title)}</span>
            <button class="x" data-more="${t.id}" title="Move, rename or delete">${UI.icon('more', 14)}</button>
          </div>`).join('')}
        </div>
        <div class="add-task">
          <input class="input" data-add="${col.id}" placeholder="Add a task">
        </div>
      </section>`;
    }).join('');

    countChip.textContent = state.tasks.filter(t => t.status !== 'done').length + ' open';

    board.querySelectorAll('.task').forEach(card => {
      const id = card.dataset.id;
      card.addEventListener('dragstart', () => { dragId = id; card.classList.add('dragging'); });
      card.addEventListener('dragend', () => { dragId = null; card.classList.remove('dragging'); });
      card.querySelector('.pri').addEventListener('click', () => {
        const task = state.tasks.find(t => t.id === id);
        task.priority = PRIORITIES[(PRIORITIES.indexOf(task.priority) + 1) % PRIORITIES.length];
        render();
        save();
      });
      card.querySelector('[data-more]').addEventListener('click', async e => {
        e.stopPropagation();
        const task = state.tasks.find(t => t.id === id);
        if (!task) return;
        const options = COLUMNS.filter(c => c.id !== task.status)
          .map(c => ({ value: 'move:' + c.id, label: 'Move to ' + c.title, icon: 'right' }));
        options.push({ value: 'rename', label: 'Rename', icon: 'edit' });
        options.push({ value: 'delete', label: 'Delete', icon: 'trash', danger: true });
        const pick = await UI.choose({ title: task.title, options });
        if (!pick) return;
        if (pick === 'rename') {
          const next = await UI.prompt({ title: 'Rename task', label: 'Task', value: task.title, confirm: 'Save' });
          if (!next) return;
          task.title = next;
        } else if (pick === 'delete') {
          const ok = await UI.confirm({
            title: 'Delete task?',
            body: '“' + UI.esc(task.title) + '” is removed for good.',
            confirm: 'Delete',
            danger: true,
          });
          if (!ok) return;
          state.tasks = state.tasks.filter(t => t.id !== id);
        } else {
          task.status = pick.slice(5);
        }
        render();
        save();
      });
      card.addEventListener('dblclick', async () => {
        const task = state.tasks.find(t => t.id === id);
        const next = await UI.prompt({ title: 'Rename task', label: 'Task', value: task.title, confirm: 'Save' });
        if (!next) return;
        task.title = next;
        render();
        save();
      });
    });

    board.querySelectorAll('.column').forEach(column => {
      column.addEventListener('dragover', e => { e.preventDefault(); column.classList.add('dropping'); });
      column.addEventListener('dragleave', () => column.classList.remove('dropping'));
      column.addEventListener('drop', e => {
        e.preventDefault();
        column.classList.remove('dropping');
        if (!dragId) return;
        const task = state.tasks.find(t => t.id === dragId);
        if (!task) return;
        task.status = column.dataset.drop;
        render();
        save();
      });
    });

    board.querySelectorAll('[data-add]').forEach(input => {
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        const title = input.value.trim();
        if (!title) return;
        state.tasks.push({ id: uid(), title, status: input.dataset.add, priority: 'normal', created: Date.now() });
        input.value = '';
        render();
        save();
        const again = board.querySelector(`[data-add="${input.dataset.add}"]`);
        if (again) again.focus();
      });
    });
  }

  UI.boot().then(() => {
    state = VFS.readJSON(PATH, { tasks: [] });
    if (!Array.isArray(state.tasks)) state.tasks = [];
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    });
    render();
  });
})();
