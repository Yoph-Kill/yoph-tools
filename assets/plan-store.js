/* Planner: named lists of tasks, with due dates the calendar reads.
 *
 * /data/planner.json
 *   lists: [{ id, name }]
 *   tasks: [{ id, listId, title, done, due: 'YYYY-MM-DD'|'', priority, created }]
 *
 * The old three fixed columns (today / doing / done) become the three lists a
 * new planner starts with; done becomes a flag on the task.
 */
const PLAN = (() => {
  const PATH = '/data/planner.json';
  const START_LISTS = [
    { id: 'tasks', name: 'Tasks' },
  ];
  const PRIORITIES = ['low', 'normal', 'high'];

  let state = null;
  let loading = null;

  const uid = () => Math.random().toString(36).slice(2, 9);
  const save = () => VFS.writeJSON(PATH, state).catch(err => UI.toast(err.message));
  const today = () => CAL.day(new Date());

  function blank() {
    return {
      lists: START_LISTS.map(l => ({ ...l })),
      tasks: [],
    };
  }

  function normalise(raw) {
    const out = blank();
    if (raw && Array.isArray(raw.lists) && raw.lists.length) {
      out.lists = raw.lists.map(l => ({ id: l.id || uid(), name: String(l.name || 'List') }));
    }
    if (raw && Array.isArray(raw.tasks)) {
      out.tasks = raw.tasks
        .filter(t => t && t.title)
        .map(t => {
          const legacy = typeof t.status === 'string';
          const listId = t.listId || (legacy ? t.status : '') || out.lists[0].id;
          return {
            id: t.id || uid(),
            listId: out.lists.some(l => l.id === listId) ? listId : out.lists[0].id,
            title: String(t.title),
            done: typeof t.done === 'boolean' ? t.done : legacy ? t.status === 'done' : false,
            due: t.due ? String(t.due).slice(0, 10) : '',
            priority: PRIORITIES.includes(t.priority) ? t.priority : 'normal',
            created: Number(t.created) || Date.now(),
          };
        });
    }
    return out;
  }

  async function ensure() {
    if (state) return state;
    if (!loading) {
      loading = (async () => {
        await VFS.init('seed.json');
        if (typeof Cloud !== 'undefined' && Cloud.ready) {
          try { await Cloud.ready; } catch (_) { /* read what we have */ }
        }
        if (typeof Cloud !== 'undefined' && Cloud.hasToken && !Cloud.synced && Cloud.whenSynced) {
          await Cloud.whenSynced(25000);
        }
        state = normalise(VFS.readJSON(PATH, null));
        /* A silent account is not an empty plan, and neither is one whose file
           has not arrived yet: writing the default over the real file loses it.
           Only write when this page has read the plan, or the account has none. */
        const readIt = Boolean(VFS.stat(PATH));
        const onAccount = typeof Cloud !== 'undefined' && Cloud.adapter && Cloud.adapter().meta(PATH);
        const unknown = typeof Cloud !== 'undefined' && Cloud.hasToken && !Cloud.synced;
        if (!unknown && (readIt || !onAccount)) await VFS.writeJSON(PATH, state, { quiet: true });
        return state;
      })();
    }
    return loading;
  }

  const lists = () => state.lists;
  const list = id => state.lists.find(l => l.id === id) || null;
  const tasks = listId => state.tasks.filter(t => t.listId === listId);
  const allTasks = () => state.tasks;
  const openTasks = () => state.tasks.filter(t => !t.done);
  const openCount = () => state.tasks.filter(t => !t.done).length;

  function dueOn(date) {
    return state.tasks
      .filter(t => t.due === date && !t.done)
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  function overdue() {
    const now = today();
    return state.tasks
      .filter(t => t.due && t.due < now && !t.done)
      .sort((a, b) => a.due.localeCompare(b.due));
  }

  function addList(name) {
    const entry = { id: uid(), name: String(name || 'List').trim() || 'List' };
    state.lists.push(entry);
    save();
    return entry;
  }

  function renameList(id, name) {
    const entry = list(id);
    if (!entry) return null;
    entry.name = String(name || '').trim() || entry.name;
    save();
    return entry;
  }

  function removeList(id) {
    if (state.lists.length < 2) return false;
    state.lists = state.lists.filter(l => l.id !== id);
    state.tasks = state.tasks.filter(t => t.listId !== id);
    save();
    return true;
  }

  function addTask({ listId, title, due, priority }) {
    const entry = {
      id: uid(),
      listId: list(listId) ? listId : state.lists[0].id,
      title: String(title || '').trim() || 'Untitled task',
      done: false,
      due: due ? String(due).slice(0, 10) : '',
      priority: PRIORITIES.includes(priority) ? priority : 'normal',
      created: Date.now(),
    };
    state.tasks.push(entry);
    save();
    return entry;
  }

  function updateTask(id, patch) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return null;
    if (patch.title != null) task.title = String(patch.title).trim() || task.title;
    if (patch.due !== undefined) task.due = patch.due ? String(patch.due).slice(0, 10) : '';
    if (patch.listId && list(patch.listId)) task.listId = patch.listId;
    if (patch.priority && PRIORITIES.includes(patch.priority)) task.priority = patch.priority;
    if (typeof patch.done === 'boolean') task.done = patch.done;
    save();
    return task;
  }

  function toggleTask(id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return null;
    task.done = !task.done;
    save();
    return task;
  }

  function removeTask(id) {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter(t => t.id !== id);
    if (state.tasks.length !== before) save();
    return state.tasks.length !== before;
  }

  /* The assistant points at things by name, so accept an id or a title. */
  function findTask(ref) {
    const text = String(ref || '').trim().toLowerCase();
    if (!text) return null;
    const byId = state.tasks.find(t => t.id === text);
    if (byId) return byId;
    const exact = state.tasks.filter(t => t.title.toLowerCase() === text);
    if (exact.length === 1) return exact[0];
    const loose = state.tasks.filter(t => t.title.toLowerCase().includes(text));
    return loose.length === 1 ? loose[0] : null;
  }

  function findList(ref) {
    const text = String(ref || '').trim().toLowerCase();
    if (!text) return null;
    const byId = state.lists.find(l => l.id === text);
    if (byId) return byId;
    const exact = state.lists.filter(l => l.name.toLowerCase() === text);
    if (exact.length === 1) return exact[0];
    const loose = state.lists.filter(l => l.name.toLowerCase().includes(text));
    return loose.length === 1 ? loose[0] : null;
  }

  return {
    PRIORITIES,
    ensure,
    save,
    today,
    lists,
    list,
    tasks,
    allTasks,
    openTasks,
    openCount,
    dueOn,
    overdue,
    addList,
    renameList,
    removeList,
    addTask,
    updateTask,
    toggleTask,
    removeTask,
    findTask,
    findList,
  };
})();
