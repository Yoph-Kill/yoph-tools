/* Calendar: a month of events from any number of calendars, plus tasks due. */
(() => {
  const DOW_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekStart = () => (UI.prefs.get('weekStart') === 'sun' ? 0 : 1);
  const dowLabels = () => Array.from({ length: 7 }, (_, i) => DOW_NAMES[(weekStart() + i) % 7]);
  const today = new Date();

  const grid = document.getElementById('grid');
  const monthLabel = document.getElementById('month');
  const dayPanel = document.getElementById('day-panel');
  const countChip = document.getElementById('count');
  const calList = document.getElementById('cal-list');
  const importInput = document.getElementById('import-file');
  const narrow = matchMedia('(max-width: 640px)');

  let view = new Date(today.getFullYear(), today.getMonth(), 1);

  const iso = CAL.day;
  let selected = iso(today);
  const longDate = key => new Date(key + 'T00:00:00')
    .toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  function sheet(html) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    scrim.addEventListener('click', e => {
      if (e.target === scrim || e.target.closest('[data-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(scrim);
    return { scrim, close };
  }

  function pickColor(cal) {
    return new Promise(resolve => {
      const { scrim, close } = sheet(`
        <h2>Colour for ${UI.esc(cal.name)}</h2>
        <p class="meta" style="margin:2px 0 14px">Used in the calendar and the timeline.</p>
        <div class="swatch-grid">
          ${CAL.PALETTE.map(c => `<button class="chip-swatch ${c === cal.color ? 'on' : ''}" data-pick="${c}"
            style="--c:${c}" title="${c}" aria-label="Use ${c}"></button>`).join('')}
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:16px">
          <button class="btn ghost" data-close type="button">Cancel</button>
        </div>`);
      scrim.addEventListener('click', e => {
        const pick = e.target.closest('[data-pick]');
        if (!pick) return;
        close();
        resolve(pick.dataset.pick);
      });
      scrim.addEventListener('click', e => { if (e.target === scrim) resolve(null); }, { once: true });
    });
  }

  async function renameCalendar(cal) {
    const name = await UI.prompt({ title: 'Rename', label: 'Name', value: cal.name, confirm: 'Save' });
    if (name == null) return;
    CAL.renameCalendar(cal.id, name);
    render();
  }

  async function deleteCalendar(cal) {
    const count = CAL.events().filter(e => e.calendarId === cal.id).length;
    const ok = await UI.confirm({
      title: 'Delete “' + UI.esc(cal.name) + '”?',
      body: count ? count + ' events are deleted with it.' : 'The calendar has no events.',
      confirm: 'Delete calendar',
      danger: true,
    });
    if (!ok) return;
    if (!CAL.removeCalendar(cal.id)) UI.toast('Keep at least one calendar.');
    render();
  }

  async function newCalendar() {
    const name = await UI.prompt({
      title: 'New calendar',
      label: 'Name',
      placeholder: 'Work, Family, Birthdays…',
      confirm: 'Create',
    });
    if (name == null) return;
    CAL.addCalendar(name);
    render();
  }

  async function calendarMenu(cal) {
    const pick = await UI.choose({
      title: cal.name,
      options: [
        { value: 'rename', label: 'Rename', icon: 'edit' },
        { value: 'color', label: 'Change colour', icon: 'paint' },
        { value: 'delete', label: 'Delete calendar', icon: 'trash', danger: true },
      ],
    });
    if (!pick) return;
    if (pick === 'rename') return renameCalendar(cal);
    if (pick === 'delete') return deleteCalendar(cal);
    if (pick === 'color') {
      const color = await pickColor(cal);
      if (!color) return;
      CAL.setColor(cal.id, color);
      render();
    }
  }

  async function importFile(file) {
    if (!file) return;
    const text = await file.text();
    const result = CAL.importICS(text, file.name.replace(/\.ics$/i, ''));
    if (!result.added) {
      UI.toast(result.skipped ? 'No new events in that file.' : 'No events in that file.');
      return;
    }
    render();
    UI.toast('Added ' + result.added + ' events to ' + result.calendar.name + '.');
  }

  function renderCalendars() {
    calList.innerHTML = CAL.calendars().map(cal => {
      const count = CAL.events().filter(e => e.calendarId === cal.id).length;
      const on = CAL.isVisible(cal.id);
      return `<div class="cal-item ${on ? '' : 'off'}" data-cal="${cal.id}">
        <button class="chip-swatch sm" data-color="${cal.id}" style="--c:${cal.color}" title="Colour"></button>
        <span class="cal-name grow" data-rename="${cal.id}" title="Rename">${UI.esc(cal.name)}</span>
        <span class="cal-n">${count}</span>
        <button class="btn icon sm" data-eye="${cal.id}" title="${on ? 'Hide' : 'Show'}"
          aria-pressed="${on}">${UI.icon(on ? 'eye' : 'eyeOff', 15)}</button>
        <button class="btn icon sm" data-cal-menu="${cal.id}" title="Options">${UI.icon('more', 15)}</button>
      </div>`;
    }).join('');

    calList.querySelectorAll('[data-color]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cal = CAL.calendar(btn.dataset.color);
        if (!cal) return;
        const color = await pickColor(cal);
        if (!color) return;
        CAL.setColor(cal.id, color);
        render();
      });
    });
    calList.querySelectorAll('[data-rename]').forEach(el => {
      el.addEventListener('click', () => {
        const cal = CAL.calendar(el.dataset.rename);
        if (cal) renameCalendar(cal);
      });
    });
    calList.querySelectorAll('[data-eye]').forEach(btn => {
      btn.addEventListener('click', () => { CAL.toggleVisible(btn.dataset.eye); render(); });
    });
    calList.querySelectorAll('[data-cal-menu]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cal = CAL.calendar(btn.dataset.calMenu);
        if (cal) calendarMenu(cal);
      });
    });
  }

  function eventChip(event) {
    const color = CAL.colorOf(event.calendarId);
    return `<div class="cal-ev" data-ev="${event.id}" style="--c:${color}"
      title="${UI.esc(event.title)} · ${UI.esc(CAL.nameOf(event.calendarId))}">${UI.esc(event.title)}</div>`;
  }

  function taskChip(task) {
    return `<div class="cal-ev cal-task" data-task="${task.id}" title="${UI.esc(task.title)} · Planner">${UI.esc(task.title)}</div>`;
  }

  function renderGrid() {
    monthLabel.textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() - weekStart() + 7) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = iso(d);
      const events = CAL.onDate(key);
      const tasks = PLAN.dueOn(key);
      const classes = ['cal-day'];
      if (d.getMonth() !== view.getMonth()) classes.push('out');
      if (key === iso(today)) classes.push('today');
      if (key === selected) classes.push('sel');

      let body;
      if (narrow.matches) {
        const dots = events.map(e => `<i class="cal-dot" style="background:${CAL.colorOf(e.calendarId)}"></i>`)
          .concat(tasks.map(() => '<i class="cal-dot is-task"></i>'));
        body = `<div class="cal-dots">${dots.slice(0, 6).join('')}</div>`;
      } else {
        const room = Math.max(0, 2 - Math.min(events.length, 2));
        const shown = events.slice(0, 2).map(eventChip).join('');
        const more = events.length > 2 ? `<div class="cal-more">+${events.length - 2} more</div>` : '';
        const taskShown = tasks.length
          ? tasks.slice(0, Math.max(1, room)).map(taskChip).join('') +
            (tasks.length > Math.max(1, room) ? `<div class="cal-tasks">+${tasks.length - Math.max(1, room)} more tasks</div>` : '')
          : '';
        body = shown + more + taskShown;
      }

      cells.push(`<div class="${classes.join(' ')}" data-day="${key}">
        <div class="n">${d.getDate()}</div>${body}
      </div>`);
    }

    grid.innerHTML = dowLabels().map(d => `<div class="cal-dow">${d}</div>`).join('') + cells.join('');

    grid.querySelectorAll('.cal-day').forEach(cell => {
      cell.addEventListener('click', () => select(cell.dataset.day));
    });
  }

  function openDay(day) {
    const { scrim, close } = sheet('');

    const paint = () => {
      const events = CAL.onDate(day);
      const tasks = PLAN.dueOn(day);
      const options = CAL.calendars()
        .map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`)
        .join('');
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <div class="row" style="justify-content:space-between">
          <h2>${longDate(day)}</h2>
          <button class="btn icon" data-close type="button">${UI.icon('close')}</button>
        </div>
        <div class="day-list">
          ${events.map(e => `<div class="doc-row">
            <span class="chip-swatch sm" style="--c:${CAL.colorOf(e.calendarId)}"></span>
            <div class="grow">
              <div class="title">${UI.esc(e.title)}</div>
              <div class="meta">${UI.esc(CAL.nameOf(e.calendarId))}${e.notes ? ' · ' + UI.esc(e.notes) : ''}</div>
            </div>
            <button class="btn icon danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash')}</button>
          </div>`).join('')}
          ${tasks.map(t => `<div class="doc-row">
            <button class="check" data-check="${t.id}" role="checkbox" aria-checked="false"
              title="Mark as done">${UI.icon('check', 13)}</button>
            <div class="grow">
              <div class="title">${UI.esc(t.title)}</div>
              <div class="meta">Planner · ${UI.esc(PLAN.list(t.listId) ? PLAN.list(t.listId).name : '')}</div>
            </div>
            <a class="btn icon" href="planner.html" title="Open the planner">${UI.icon('right')}</a>
          </div>`).join('')}
          ${!events.length && !tasks.length
            ? `<div class="empty">${UI.icon('calendar')}<div>No events.</div></div>` : ''}
        </div>
        <form class="row wrap" data-add style="margin-top:14px;gap:8px">
          <input class="input" name="title" placeholder="Add something…" autocomplete="off" style="flex:1;min-width:180px">
          <select class="input" name="calendar" style="width:auto">${options}</select>
          <button class="btn primary" type="submit">Add</button>
        </form>
      </div>`;
    };

    paint();
    scrim.addEventListener('click', async e => {
      if (e.target === scrim || e.target.closest('[data-close]')) return close();
      const del = e.target.closest('[data-del]');
      if (del) {
        const event = CAL.events().find(x => x.id === del.dataset.del);
        if (!event) return;
        const ok = await UI.confirm({
          title: 'Delete event?',
          body: '“' + UI.esc(event.title) + '” on ' + longDate(event.date) + ' will be deleted.',
          confirm: 'Delete',
          danger: true,
        });
        if (!ok) return;
        CAL.removeEvent(event.id);
        render();
        paint();
        return;
      }
      const check = e.target.closest('[data-check]');
      if (check) {
        PLAN.toggleTask(check.dataset.check);
        render();
        paint();
      }
    });
    scrim.addEventListener('submit', e => {
      e.preventDefault();
      const form = e.target;
      const input = form.querySelector('input[name="title"]');
      const title = input.value.trim();
      if (!title) return;
      CAL.addEvent({ calendarId: form.querySelector('select[name="calendar"]').value, date: day, title });
      render();
      paint();
      scrim.querySelector('input[name="title"]').focus();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    scrim.querySelector('input[name="title"]').focus();
  }

  function select(day) {
    selected = day;
    const inView = day.slice(0, 7) === iso(view).slice(0, 7);
    if (!inView) {
      const d = new Date(day + 'T00:00:00');
      view = new Date(d.getFullYear(), d.getMonth(), 1);
    }
    renderGrid();
    renderDayPanel();
    if (narrow.matches) openDay(day);
  }

  function renderDayPanel() {
    const events = CAL.onDate(selected);
    const tasks = PLAN.dueOn(selected);
    const options = CAL.calendars()
      .map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`)
      .join('');
    const bits = [];
    if (events.length) bits.push(events.length + (events.length === 1 ? ' event' : ' events'));
    if (tasks.length) bits.push(tasks.length + (tasks.length === 1 ? ' task' : ' tasks'));

    dayPanel.innerHTML = `
      <div>
        <div class="dp-date">${longDate(selected)}</div>
        <div class="dp-sub">${bits.length ? bits.join(' · ') : 'Nothing planned'}</div>
      </div>
      <div class="dp-list">
        ${events.map(e => `<div class="dp-item">
          <span class="chip-swatch sm" style="--c:${CAL.colorOf(e.calendarId)}"></span>
          <div class="grow">
            <div class="t">${UI.esc(e.title)}</div>
            <div class="m">${UI.esc(CAL.nameOf(e.calendarId))}</div>
          </div>
          <button class="btn icon sm danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash', 15)}</button>
        </div>`).join('')}
        ${tasks.map(t => `<div class="dp-item">
          <button class="check" data-check="${t.id}" role="checkbox" aria-checked="false"
            title="Mark as done">${UI.icon('check', 13)}</button>
          <div class="grow">
            <div class="t">${UI.esc(t.title)}</div>
            <div class="m">Planner</div>
          </div>
        </div>`).join('')}
        ${!events.length && !tasks.length
          ? `<div class="empty" style="border:0;padding:18px 0">${UI.icon('calendar')}<div>Free day.</div></div>`
          : ''}
      </div>
      <form class="dp-add" data-add>
        <input class="input" name="title" placeholder="Add an event…" autocomplete="off">
        <div class="row" style="gap:6px">
          <select class="input" name="calendar" style="flex:1">${options}</select>
          <button class="btn primary sm" type="submit">Add</button>
        </div>
      </form>`;
  }

  function render() {
    const shown = CAL.visibleEvents().length;
    countChip.textContent = shown + (shown === 1 ? ' event' : ' events');
    renderCalendars();
    renderGrid();
    renderDayPanel();
  }

  /* A pull can bring calendar files this page has not seen yet: the store
     reloads first, then says so. */
  document.addEventListener('calendars-changed', () => { if (typeof render === 'function') render(); });
  document.addEventListener('cloud-changed', () => { if (typeof render === 'function') render(); });

  Promise.all([UI.boot(), CAL.ensure(), PLAN.ensure()]).then(() => {
    document.getElementById('prev').innerHTML = UI.icon('left');
    document.getElementById('next').innerHTML = UI.icon('right');

    document.getElementById('prev').addEventListener('click', () => {
      view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
      renderGrid();
    });
    document.getElementById('next').addEventListener('click', () => {
      view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
      renderGrid();
    });
    document.getElementById('today').addEventListener('click', () => {
      view = new Date(today.getFullYear(), today.getMonth(), 1);
      renderGrid();
    });

    document.getElementById('new-cal').addEventListener('click', newCalendar);
    document.getElementById('import').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files && importInput.files[0];
      importInput.value = '';
      importFile(file);
    });

    dayPanel.addEventListener('click', async e => {
      const del = e.target.closest('[data-del]');
      if (del) {
        const event = CAL.events().find(x => x.id === del.dataset.del);
        if (!event) return;
        const ok = await UI.confirm({
          title: 'Delete event?',
          body: '“' + UI.esc(event.title) + '” on ' + longDate(event.date) + ' will be deleted.',
          confirm: 'Delete',
          danger: true,
        });
        if (!ok) return;
        CAL.removeEvent(event.id);
        render();
        return;
      }
      const check = e.target.closest('[data-check]');
      if (check) { PLAN.toggleTask(check.dataset.check); render(); }
    });

    dayPanel.addEventListener('submit', e => {
      e.preventDefault();
      const input = dayPanel.querySelector('input[name="title"]');
      const title = input.value.trim();
      if (!title) return;
      CAL.addEvent({ calendarId: dayPanel.querySelector('select[name="calendar"]').value, date: selected, title });
      input.value = '';
      render();
      dayPanel.querySelector('input[name="title"]').focus();
    });

    narrow.addEventListener('change', () => { renderGrid(); renderDayPanel(); });
    render();
  });
})();
