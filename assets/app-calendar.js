/* Calendar: a month grid, click a day to add, click an event to remove. */
(() => {
  const PATH = '/data/calendar.json';
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = new Date();
  const grid = document.getElementById('grid');
  const monthLabel = document.getElementById('month');
  const upcoming = document.getElementById('upcoming');
  const countChip = document.getElementById('count');

  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let state = { events: [] };

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const save = () => VFS.writeJSON(PATH, state).catch(err => UI.toast(err.message));

  function eventsOn(date) { return state.events.filter(e => e.date === date); }

  function render() {
    monthLabel.textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    countChip.textContent = state.events.length + (state.events.length === 1 ? ' event' : ' events');

    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = iso(d);
      const events = eventsOn(key);
      const classes = ['cal-day'];
      if (d.getMonth() !== view.getMonth()) classes.push('out');
      if (key === iso(today)) classes.push('today');
      cells.push(`<div class="${classes.join(' ')}" data-day="${key}">
        <div class="n">${d.getDate()}</div>
        ${events.slice(0, 2).map(e => `<div class="cal-ev" data-remove="${e.id}">${UI.esc(e.title)}</div>`).join('')}
        ${events.length > 2 ? `<div class="cal-ev">+${events.length - 2} more</div>` : ''}
      </div>`);
    }

    grid.innerHTML = DOW.map(d => `<div class="cal-dow">${d}</div>`).join('') + cells.join('');

    grid.querySelectorAll('.cal-day').forEach(cell => {
      cell.addEventListener('click', async e => {
        const removeId = e.target.dataset.remove;
        if (removeId) {
          state.events = state.events.filter(x => x.id !== removeId);
          render();
          save();
          return;
        }
        const title = await UI.prompt({
          title: 'New event',
          label: 'What is happening on ' + cell.dataset.day + '?',
          placeholder: 'Dentist, ship it, call mum…',
          confirm: 'Add',
        });
        if (!title) return;
        state.events.push({ id: uid(), date: cell.dataset.day, title });
        render();
        save();
      });
    });

    const soon = [...state.events]
      .filter(e => e.date >= iso(today))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    upcoming.innerHTML = soon.length
      ? soon.map(e => `<div class="doc-row">
          <div class="ic">${UI.icon('calendar')}</div>
          <div class="grow"><div class="title">${UI.esc(e.title)}</div>
          <div class="meta">${new Date(e.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div></div>
        </div>`).join('')
      : `<div class="empty">${UI.icon('calendar')}<div>Nothing scheduled. Click a day to add something.</div></div>`;
  }

  UI.boot().then(() => {
    document.getElementById('prev').innerHTML = UI.icon('left');
    document.getElementById('next').innerHTML = UI.icon('right');

    document.getElementById('prev').addEventListener('click', () => {
      view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
      render();
    });
    document.getElementById('next').addEventListener('click', () => {
      view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
      render();
    });
    document.getElementById('today').addEventListener('click', () => {
      view = new Date(today.getFullYear(), today.getMonth(), 1);
      render();
    });

    state = VFS.readJSON(PATH, {
      events: [
        { id: uid(), date: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2)), title: 'Draft the week' },
        { id: uid(), date: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9)), title: 'Review the suite' },
      ],
    });
    if (!Array.isArray(state.events)) state.events = [];
    render();
  });
})();
