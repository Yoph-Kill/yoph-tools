/* Calendar: a month grid. Click a day to add, click an event to delete. */
(() => {
  const PATH = '/data/calendar.json';
  const DOW_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekStart = () => (UI.prefs.get('weekStart') === 'sun' ? 0 : 1);
  const dowLabels = () => Array.from({ length: 7 }, (_, i) => DOW_NAMES[(weekStart() + i) % 7]);
  const today = new Date();
  const grid = document.getElementById('grid');
  const monthLabel = document.getElementById('month');
  const upcoming = document.getElementById('upcoming');
  const countChip = document.getElementById('count');
  /* Under this width a cell is too small for a title, so it shows dots and a tap
   * opens the day in a sheet instead. */
  const narrow = matchMedia('(max-width: 640px)');

  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let state = { events: [] };

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const save = () => VFS.writeJSON(PATH, state).catch(err => UI.toast(err.message));
  const longDate = key => new Date(key + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  function eventsOn(date) { return state.events.filter(e => e.date === date); }

  async function removeEvent(id) {
    const event = state.events.find(x => x.id === id);
    if (!event) return false;
    const ok = await UI.confirm({
      title: 'Delete event?',
      body: '“' + UI.esc(event.title) + '” on ' + longDate(event.date) + ' is removed for good.',
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return false;
    state.events = state.events.filter(x => x.id !== id);
    render();
    save();
    return true;
  }

  async function addEvent(day) {
    const title = await UI.prompt({
      title: 'New event',
      label: 'What is happening on ' + longDate(day) + '?',
      placeholder: 'Dentist, ship it, call mum…',
      confirm: 'Add',
    });
    if (!title) return false;
    state.events.push({ id: uid(), date: day, title });
    render();
    save();
    return true;
  }

  function openDay(day) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    const paint = () => {
      const list = eventsOn(day);
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <div class="row" style="justify-content:space-between">
          <h2>${longDate(day)}</h2>
          <button class="btn icon" data-close type="button">${UI.icon('close')}</button>
        </div>
        <div class="day-list">
          ${list.length ? list.map(e => `<div class="doc-row">
            <div class="ic">${UI.icon('calendar')}</div>
            <div class="grow"><div class="title">${UI.esc(e.title)}</div></div>
            <button class="btn icon danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash')}</button>
          </div>`).join('')
          : `<div class="empty">${UI.icon('calendar')}<div>Nothing on this day.</div></div>`}
        </div>
        <form class="row" data-add style="margin-top:14px">
          <input class="input" name="title" placeholder="Add something…" autocomplete="off">
          <button class="btn primary" type="submit">Add</button>
        </form>
      </div>`;
    };
    const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };

    paint();
    scrim.addEventListener('click', async e => {
      if (e.target === scrim || e.target.closest('[data-close]')) return close();
      const del = e.target.closest('[data-del]');
      if (del && await removeEvent(del.dataset.del)) paint();
    });
    scrim.addEventListener('submit', e => {
      e.preventDefault();
      const input = scrim.querySelector('input[name="title"]');
      const title = input.value.trim();
      if (!title) return;
      state.events.push({ id: uid(), date: day, title });
      render();
      save();
      paint();
      scrim.querySelector('input[name="title"]').focus();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(scrim);
    scrim.querySelector('input[name="title"]').focus();
  }

  function render() {
    monthLabel.textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    countChip.textContent = state.events.length + (state.events.length === 1 ? ' event' : ' events');

    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() - weekStart() + 7) % 7;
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
      const body = narrow.matches
        ? `<div class="cal-dots">${events.slice(0, 4).map(() => '<i class="cal-dot"></i>').join('')}</div>`
        : `${events.slice(0, 2).map(e => `<div class="cal-ev" data-remove="${e.id}">${UI.esc(e.title)}</div>`).join('')}
           ${events.length > 2 ? `<div class="cal-ev">+${events.length - 2} more</div>` : ''}`;
      cells.push(`<div class="${classes.join(' ')}" data-day="${key}">
        <div class="n">${d.getDate()}</div>
        ${body}
      </div>`);
    }

    grid.innerHTML = dowLabels().map(d => `<div class="cal-dow">${d}</div>`).join('') + cells.join('');

    grid.querySelectorAll('.cal-day').forEach(cell => {
      cell.addEventListener('click', e => {
        const removeId = e.target.dataset.remove;
        if (removeId) return removeEvent(removeId);
        if (narrow.matches) return openDay(cell.dataset.day);
        addEvent(cell.dataset.day);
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
          <div class="meta">${longDate(e.date)}</div></div>
          <button class="btn icon danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash')}</button>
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

    upcoming.addEventListener('click', e => {
      const del = e.target.closest('[data-del]');
      if (del) removeEvent(del.dataset.del);
    });
    narrow.addEventListener('change', render);

    state = VFS.readJSON(PATH, { events: [] });
    if (!Array.isArray(state.events)) state.events = [];
    render();
  });
})();
