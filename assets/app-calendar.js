/* Yoph Calendar — month grid, events persisted in the cookie VFS. */
(() => {
  const PATH = '/data/calendar.json';
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = new Date();
  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let state = { events: [] };

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const cal = document.getElementById('cal');
  const label = document.getElementById('month-label');
  const upcoming = document.getElementById('upcoming');
  const count = document.getElementById('ev-count');

  const save = () => VFS.writeJSON(PATH, state).then(() => { UI.renderMeter(); UI.toast('Calendar saved'); }).catch(e => UI.toast(e.message, 'bad'));

  function eventsOn(dateStr) { return state.events.filter(e => e.date === dateStr); }

  function render() {
    label.textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7));           // back to Monday
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = iso(d);
      const other = d.getMonth() !== view.getMonth();
      const isToday = key === iso(today);
      const evs = eventsOn(key);
      cells.push(`<div class="cal-cell${other ? ' dim-day' : ''}${isToday ? ' today' : ''}" data-day="${key}">
        <span class="cal-num">${d.getDate()}</span>
        ${evs.slice(0, 3).map(e => `<span class="ev" data-ev="${e.id}" title="Click to delete">${esc(e.title)}</span>`).join('')}
        ${evs.length > 3 ? `<span class="dim" style="font-size:10px">+${evs.length - 3} more</span>` : ''}
      </div>`);
    }
    cal.innerHTML = DOW.map(d => `<div class="cal-dow">${d}</div>`).join('') + cells.join('');
    count.textContent = state.events.length + (state.events.length === 1 ? ' event' : ' events');

    const next = [...state.events].filter(e => e.date >= iso(today)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
    upcoming.innerHTML = next.length ? next.map(e => `
      <div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)">
        <span class="mono dim" style="width:92px">${e.date}</span>
        <span>${esc(e.title)}</span>
      </div>`).join('') : '<p class="dim" style="font-size:12.5px">Nothing scheduled. Click a day.</p>';

    cal.querySelectorAll('[data-day]').forEach(cell => {
      cell.onclick = e => {
        const chip = e.target.closest('[data-ev]');
        if (chip) {
          const ev = state.events.find(x => x.id === chip.dataset.ev);
          UI.dialog({ title: 'Delete event?', body: esc(ev.title) + ' on ' + ev.date, confirm: 'Delete', danger: true })
            .then(ok => { if (!ok) return; state.events = state.events.filter(x => x.id !== ev.id); render(); save(); });
          return;
        }
        UI.prompt({ title: 'New event', label: 'What is happening on ' + cell.dataset.day + '?', placeholder: 'Dentist, ship it, call mum…', confirm: 'Add' })
          .then(title => {
            if (!title) return;
            state.events.push({ id: uid(), date: cell.dataset.day, title });
            render(); save();
          });
      };
    });
  }

  function shift(months) {
    view = new Date(view.getFullYear(), view.getMonth() + months, 1);
    render();
  }

  UI.boot().then(() => {
    UI.mountTopbar({
      title: 'Calendar',
      sub: 'a month, kept locally',
      actions: `<button class="btn" id="prev">←</button><button class="btn" id="today">Today</button><button class="btn" id="next">→</button>`,
    });
    document.getElementById('prev').onclick = () => shift(-1);
    document.getElementById('next').onclick = () => shift(1);
    document.getElementById('today').onclick = () => { view = new Date(today.getFullYear(), today.getMonth(), 1); render(); };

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
