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
      const editable = CAL.canEdit(cal.id);
      const title = editable ? 'Colour' : 'Shared with you as view only';
      return `<div class="cal-item ${on ? '' : 'off'}" data-cal="${cal.id}">
        <button class="chip-swatch sm" ${editable ? `data-color="${cal.id}"` : 'disabled'} style="--c:${cal.color}" title="${title}"></button>
        <span class="cal-name grow" ${editable ? `data-rename="${cal.id}" title="Rename"` : 'title="Shared with you as view only"'}>${UI.esc(cal.name)}</span>
        ${editable ? '' : '<span class="readonly-chip" style="font-size:11px">Read only</span>'}
        <span class="cal-n">${count}</span>
        <button class="btn icon sm" data-eye="${cal.id}" title="${on ? 'Hide' : 'Show'}"
          aria-pressed="${on}">${UI.icon(on ? 'eye' : 'eyeOff', 15)}</button>
        ${editable ? `<button class="btn icon sm" data-cal-menu="${cal.id}" title="Options">${UI.icon('more', 15)}</button>` : ''}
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
    const hint = CAL.canEdit(event.calendarId) ? 'drag to move' : 'read only';
    return `<div class="cal-ev" data-ev="${event.id}" draggable="false" style="--c:${color}"
      title="${UI.esc(event.title)} · ${UI.esc(CAL.nameOf(event.calendarId))} · ${hint}">${UI.esc(event.title)}</div>`;
  }

  function taskChip(task) {
    return `<div class="cal-ev cal-task" data-task="${task.id}" title="${UI.esc(task.title)} · Planner">${UI.esc(task.title)}</div>`;
  }

  /* One event: rename it, move it to another date or calendar, add notes.
     A calendar shared with you as view only opens the same sheet to read. */
  function openEvent(event) {
    const editable = CAL.canEdit(event.calendarId);
    const options = CAL.calendars()
      .map(c => {
        /* The event's own calendar stays listed even when it is read only, or
           the closed select shows nothing. */
        const locked = !CAL.canEdit(c.id) && c.id !== event.calendarId;
        return `<option value="${c.id}"${c.id === event.calendarId ? ' selected' : ''}${locked ? ' disabled' : ''}>${UI.esc(c.name)}${locked ? ' (read only)' : ''}</option>`;
      })
      .join('');
    const { scrim, close } = sheet(`
      <h2>${UI.esc(event.title)}</h2>
      <p class="meta" style="margin:2px 0 16px">${UI.esc(CAL.nameOf(event.calendarId))} · ${longDate(event.date)}</p>
      ${editable ? '' : '<p class="meta" style="margin:0 0 14px">Shared with you as view only.</p>'}
      <form data-event style="display:grid;gap:12px">
        <div class="field"><label for="ev-title">Title</label>
          <input class="input" id="ev-title" name="title" value="${UI.esc(event.title)}" autocomplete="off"${editable ? '' : ' disabled'}></div>
        <div class="row" style="gap:10px">
          <div class="field grow"><label for="ev-date">Date</label>
            <input class="input" id="ev-date" name="date" type="date" value="${event.date}"${editable ? '' : ' disabled'}></div>
          <div class="field grow"><label for="ev-cal">Calendar</label>
            <select class="input" id="ev-cal" name="calendar"${editable ? '' : ' disabled'}>${options}</select></div>
        </div>
        <div class="field"><label for="ev-notes">Notes</label>
          <textarea class="input" id="ev-notes" name="notes" rows="3"${editable ? '' : ' disabled'}>${UI.esc(event.notes || '')}</textarea></div>
        <div class="row" style="justify-content:space-between;gap:8px;margin-top:4px">
          ${editable ? `<button class="btn danger" type="button" data-del>${UI.icon('trash', 15)} Delete</button>` : '<span></span>'}
          <div class="row" style="gap:8px">
            <button class="btn ghost" type="button" data-close>${editable ? 'Cancel' : 'Close'}</button>
            ${editable ? '<button class="btn primary" type="submit">Save</button>' : ''}
          </div>
        </div>
      </form>`);

    const del = scrim.querySelector('[data-del]');
    if (del) del.addEventListener('click', async () => {
      const ok = await UI.confirm({
        title: 'Delete event?',
        body: '“' + UI.esc(event.title) + '” on ' + longDate(event.date) + ' will be deleted.',
        confirm: 'Delete',
        danger: true,
      });
      if (!ok) return;
      CAL.removeEvent(event.id);
      close();
      render();
    });

    scrim.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      if (!editable) return;
      const form = e.target;
      const patch = {
        title: form.querySelector('[name="title"]').value.trim() || event.title,
        date: form.querySelector('[name="date"]').value || event.date,
        calendarId: form.querySelector('[name="calendar"]').value,
        notes: form.querySelector('[name="notes"]').value,
      };
      const changed = patch.title !== event.title || patch.date !== event.date
        || patch.calendarId !== event.calendarId || patch.notes !== (event.notes || '');
      close();
      if (!changed) return;
      CAL.updateEvent(event.id, patch);
      selected = patch.date;
      render();
      UI.toast('Saved.');
    });
  }

  function openEventById(id) {
    const event = CAL.events().find(x => x.id === id);
    if (event) openEvent(event);
  }

  /* Dragging an event to another day -------------------------------------
     A press that travels a few pixels becomes a drag; a press that stays put
     is a click. Letting go on another day writes the new date, letting go
     anywhere else writes nothing. */
  const drag = { id: '', from: '', chip: null, x: 0, y: 0, active: false, pointer: 0 };
  let swallowClick = false;

  function cellAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    return hit ? hit.closest('.cal-day') : null;
  }

  function endDrag(commit, x, y) {
    const wasDrag = drag.active;
    const id = drag.id;
    const from = drag.from;
    const to = commit ? (cellAt(x, y) || {}).dataset : null;
    grid.querySelectorAll('.cal-day.drop').forEach(el => el.classList.remove('drop'));
    document.body.classList.remove('cal-dragging');
    if (drag.chip) drag.chip.classList.remove('is-dragging');
    drag.id = '';
    drag.chip = null;
    drag.active = false;
    if (!wasDrag) return false;
    const day = to ? to.day : '';
    if (day && day !== from) {
      const event = CAL.updateEvent(id, { date: day });
      if (event) {
        selected = day;
        render();
        UI.toast('Moved “' + event.title + '” to ' + longDate(day) + '.');
      }
    }
    return true;
  }

  grid.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    /* A drag swallows the click the browser sends after it. A press that is
       not that click starts afresh, so a stale flag cannot eat it. */
    swallowClick = false;
    const chip = e.target.closest('.cal-ev[data-ev]');
    if (!chip) return;
    const event = CAL.events().find(x => x.id === chip.dataset.ev);
    if (!event || !CAL.canEdit(event.calendarId)) return;
    drag.id = chip.dataset.ev;
    drag.chip = chip;
    drag.from = chip.closest('.cal-day').dataset.day;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.active = false;
    drag.pointer = e.pointerId;
  });

  document.addEventListener('pointermove', e => {
    if (!drag.id || e.pointerId !== drag.pointer) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.active = true;
      document.body.classList.add('cal-dragging');
      if (drag.chip) drag.chip.classList.add('is-dragging');
    }
    e.preventDefault();
    const cell = cellAt(e.clientX, e.clientY);
    grid.querySelectorAll('.cal-day.drop').forEach(el => { if (el !== cell) el.classList.remove('drop'); });
    if (cell) cell.classList.add('drop');
  }, { passive: false });

  document.addEventListener('pointerup', e => {
    if (!drag.id || e.pointerId !== drag.pointer) return;
    if (endDrag(true, e.clientX, e.clientY)) swallowClick = true;
  });

  document.addEventListener('pointercancel', () => {
    if (drag.id) endDrag(false);
  });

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
      cell.addEventListener('click', () => {
        if (swallowClick) { swallowClick = false; return; }
        select(cell.dataset.day);
      });
    });
    grid.querySelectorAll('.cal-ev[data-ev]').forEach(chip => {
      chip.addEventListener('click', e => {
        e.stopPropagation();
        if (swallowClick) { swallowClick = false; return; }
        openEventById(chip.dataset.ev);
      });
    });
  }

  function calendarOptions(selected) {
    return CAL.calendars()
      .map(c => {
        const locked = !CAL.canEdit(c.id);
        return `<option value="${c.id}"${c.id === selected ? ' selected' : ''}${locked ? ' disabled' : ''}>${UI.esc(c.name)}${locked ? ' (read only)' : ''}</option>`;
      })
      .join('');
  }

  const anyEditable = () => CAL.calendars().some(c => CAL.canEdit(c.id));

  function openDay(day) {
    const { scrim, close } = sheet('');

    const paint = () => {
      const events = CAL.onDate(day);
      const tasks = PLAN.dueOn(day);
      const options = calendarOptions();
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
        <div class="row" style="justify-content:space-between">
          <h2>${longDate(day)}</h2>
          <button class="btn icon" data-close type="button">${UI.icon('close')}</button>
        </div>
        <div class="day-list">
          ${events.map(e => `<div class="doc-row">
            <span class="chip-swatch sm" style="--c:${CAL.colorOf(e.calendarId)}"></span>
            <button class="grow plain" data-open="${e.id}" type="button">
              <div class="title">${UI.esc(e.title)}</div>
              <div class="meta">${UI.esc(CAL.nameOf(e.calendarId))}${e.notes ? ' · ' + UI.esc(e.notes) : ''}</div>
            </button>
            <button class="btn icon" data-open="${e.id}" type="button" title="${CAL.canEdit(e.calendarId) ? 'Edit or move' : 'Read only'}">${UI.icon(CAL.canEdit(e.calendarId) ? 'edit' : 'eye')}</button>
            ${CAL.canEdit(e.calendarId) ? `<button class="btn icon danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash')}</button>` : ''}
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
        ${anyEditable() ? `<form class="row wrap" data-add style="margin-top:14px;gap:8px">
          <input class="input" name="title" placeholder="Add something…" autocomplete="off" style="flex:1;min-width:180px">
          <select class="input" name="calendar" style="width:auto">${options}</select>
          <button class="btn primary" type="submit">Add</button>
        </form>` : '<p class="meta" style="margin-top:14px">This calendar is shared with you as view only.</p>'}
      </div>`;
    };

    paint();
    scrim.addEventListener('click', async e => {
      if (e.target === scrim || e.target.closest('[data-close]')) return close();
      const openBtn = e.target.closest('[data-open]');
      if (openBtn) {
        const event = CAL.events().find(x => x.id === openBtn.dataset.open);
        if (event) openEvent(event);
        return;
      }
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
      const calendarId = form.querySelector('select[name="calendar"]').value;
      if (!CAL.canEdit(calendarId)) {
        UI.toast('This calendar is read only.');
        return;
      }
      CAL.addEvent({ calendarId, date: day, title });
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
    const options = calendarOptions();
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
          <button class="grow plain" data-open="${e.id}" type="button">
            <div class="t">${UI.esc(e.title)}</div>
            <div class="m">${UI.esc(CAL.nameOf(e.calendarId))}</div>
          </button>
          ${CAL.canEdit(e.calendarId) ? `<button class="btn icon sm danger" data-del="${e.id}" type="button" title="Delete">${UI.icon('trash', 15)}</button>` : ''}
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
      ${anyEditable() ? `<form class="dp-add" data-add>
        <input class="input" name="title" placeholder="Add an event…" autocomplete="off">
        <div class="row" style="gap:6px">
          <select class="input" name="calendar" style="flex:1">${options}</select>
          <button class="btn primary sm" type="submit">Add</button>
        </div>
      </form>` : '<p class="meta">This calendar is shared with you as view only.</p>'}`;
  }

  function render() {
    if (!CAL.ready) return;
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
      const openBtn = e.target.closest('[data-open]');
      if (openBtn) return openEventById(openBtn.dataset.open);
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
      const calendarId = dayPanel.querySelector('select[name="calendar"]').value;
      if (!CAL.canEdit(calendarId)) {
        UI.toast('This calendar is read only.');
        return;
      }
      CAL.addEvent({ calendarId, date: selected, title });
      input.value = '';
      render();
      dayPanel.querySelector('input[name="title"]').focus();
    });

    narrow.addEventListener('change', () => { renderGrid(); renderDayPanel(); });
    render();
  });
})();
