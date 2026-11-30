/* Yoph Planner — three columns, drag and drop, persisted in the cookie VFS. */
(() => {
  const PATH = '/data/planner.json';
  const COLUMNS = [
    { id: 'today', title: 'Today' },
    { id: 'doing', title: 'Doing' },
    { id: 'done', title: 'Done' },
  ];
  const PRIORITIES = ['low', 'normal', 'high'];
  let state = { tasks: [] };
  let dragId = null;

  const uid = () => Math.random().toString(36).slice(2, 9);
  const board = document.getElementById('board');

  function save() {
    return VFS.writeJSON(PATH, state).then(() => {
      UI.renderMeter();
      UI.toast('Planner saved');
    }).catch(err => UI.toast(err.message, 'bad'));
  }

  function render() {
    board.innerHTML = COLUMNS.map(col => {
      const tasks = state.tasks.filter(t => t.status === col.id);
      const cards = tasks.map(t => `
        <div class="task ${col.id === 'done' ? 'done' : ''}" draggable="true" data-id="${t.id}">
          <div class="title">${escapeHtml(t.title)}</div>
          <div class="meta">
            <span class="dot" style="background:${t.priority === 'high' ? 'var(--danger)' : t.priority === 'low' ? 'var(--dim)' : 'var(--accent)'}"></span>
            <span>${t.priority}</span>
            <span class="spacer"></span>
            <button class="tb" data-del="${t.id}" title="Delete" style="height:22px;min-width:22px">✕</button>
          </div>
        </div>`).join('');
      return `
        <section class="column" data-col="${col.id}">
          <div class="column-head"><span>${col.title}</span><span class="count">${tasks.length}</span></div>
          <div class="drop" data-drop="${col.id}">${cards || '<p class="dim" style="font-size:12px;padding:6px 4px">Nothing here.</p>'}</div>
          <form class="add-task" data-add="${col.id}">
            <input class="field" placeholder="Add a task…" aria-label="New task in ${col.title}">
            <button class="btn" type="submit">Add</button>
          </form>
        </section>`;
    }).join('');
    document.getElementById('plan-count').textContent = state.tasks.length + (state.tasks.length === 1 ? ' task' : ' tasks');
    wire();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function wire() {
    board.querySelectorAll('[data-add]').forEach(form => {
      form.onsubmit = e => {
        e.preventDefault();
        const input = form.querySelector('input');
        const title = input.value.trim();
        if (!title) return;
        state.tasks.push({ id: uid(), title, status: form.dataset.add, priority: 'normal', created: Date.now() });
        input.value = '';
        render(); save();
      };
    });
    board.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        state.tasks = state.tasks.filter(t => t.id !== btn.dataset.del);
        render(); save();
      };
    });
    board.querySelectorAll('.task').forEach(card => {
      card.ondragstart = () => { dragId = card.dataset.id; card.classList.add('dragging'); };
      card.ondragend = () => { dragId = null; card.classList.remove('dragging'); };
      card.onclick = () => {
        const task = state.tasks.find(t => t.id === card.dataset.id);
        if (!task) return;
        task.priority = PRIORITIES[(PRIORITIES.indexOf(task.priority) + 1) % PRIORITIES.length];
        render(); save();
      };
      card.ondblclick = () => {
        const task = state.tasks.find(t => t.id === card.dataset.id);
        if (!task) return;
        UI.prompt({ title: 'Rename task', label: 'Title', value: task.title, confirm: 'Rename' }).then(name => {
          if (!name) return;
          task.title = name;
          render(); save();
        });
      };
    });
    board.querySelectorAll('[data-drop]').forEach(zone => {
      zone.ondragover = e => { e.preventDefault(); zone.closest('.column').classList.add('over'); };
      zone.ondragleave = () => zone.closest('.column').classList.remove('over');
      zone.ondrop = e => {
        e.preventDefault();
        zone.closest('.column').classList.remove('over');
        const task = state.tasks.find(t => t.id === dragId);
        if (!task) return;
        task.status = zone.dataset.drop;
        render(); save();
      };
    });
  }

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  });

  UI.boot().then(() => {
    UI.mountTopbar({ title: 'Planner', sub: 'three columns, one honest list' });
    state = VFS.readJSON(PATH, {
      tasks: [
        { id: uid(), title: 'Read the help page', status: 'today', priority: 'low', created: Date.now() },
        { id: uid(), title: 'Draft the week', status: 'doing', priority: 'high', created: Date.now() },
        { id: uid(), title: 'Open the file manager', status: 'done', priority: 'normal', created: Date.now() },
      ],
    });
    if (!Array.isArray(state.tasks)) state.tasks = [];
    render();
  });
})();
