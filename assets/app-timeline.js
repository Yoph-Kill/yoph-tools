/* Timeline: the same events as the calendar, on one line, coloured by calendar. */
(() => {
  const track = document.getElementById('track');
  const countChip = document.getElementById('count');
  const legend = document.getElementById('legend');
  const form = document.getElementById('add');
  const dateInput = document.getElementById('date');
  const titleInput = document.getElementById('title');
  const calendarSelect = document.getElementById('calendar');

  const save = () => CAL.save();

  /* The span on screen, so a dragged pin can be turned back into a date. */
  let span = { min: 0, max: 0, width: 0 };
  const drag = { id: '', pin: null, x: 0, from: '', active: false, pointer: 0 };
  let swallowClick = false;

  function dateAt(x) {
    const rect = track.getBoundingClientRect();
    if (!rect.width || !span.width) return '';
    const at = Math.min(Math.max((x - rect.left) / rect.width, 0), 1);
    const time = span.min + at * (span.max - span.min);
    return CAL.day(new Date(time));
  }

  function stopDrag() {
    const wasDrag = drag.active;
    const id = drag.id;
    const from = drag.from;
    const pin = drag.pin;
    drag.id = '';
    drag.pin = null;
    drag.active = false;
    document.body.classList.remove('cal-dragging');
    if (pin) pin.classList.remove('is-dragging');
    return { wasDrag, id, from };
  }

  function clampPins() {
    const width = track.clientWidth;
    track.querySelectorAll('.ev-pin').forEach(pin => {
      const half = pin.offsetWidth / 2;
      const x = (Number(pin.dataset.p) / 100) * width;
      pin.style.left = Math.min(Math.max(x, half + 6), width - half - 6) + 'px';
    });
  }

  function renderLegend() {
    legend.innerHTML = CAL.calendars().map(cal => {
      const on = CAL.isVisible(cal.id, 'timeline');
      return `<button class="cal-chip ${on ? '' : 'off'}" data-toggle="${cal.id}" type="button"
        aria-pressed="${on}" title="${on ? 'Hide' : 'Show'} ${UI.esc(cal.name)}">
        <span class="chip-swatch sm" style="--c:${cal.color}"></span>${UI.esc(cal.name)}
      </button>`;
    }).join('');
  }

  function renderSelect() {
    const current = calendarSelect.value;
    calendarSelect.innerHTML = CAL.calendars()
      .map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`)
      .join('');
    if (current && CAL.calendar(current)) calendarSelect.value = current;
  }

  function render() {
    const events = [...CAL.visibleEvents('timeline')].sort((a, b) => a.date.localeCompare(b.date));
    countChip.textContent = events.length + (events.length === 1 ? ' point' : ' points');
    renderLegend();
    renderSelect();

    if (!events.length) {
      track.innerHTML = '<div class="empty" style="border:0">No events.</div>';
      return;
    }

    const times = events.map(e => new Date(e.date + 'T00:00:00').getTime());
    let min = Math.min(...times), max = Math.max(...times);
    if (min === max) { min -= 86400000 * 30; max += 86400000 * 30; }
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
    const pos = t => ((t - min) / (max - min)) * 100;

    const firstYear = new Date(min).getFullYear();
    const lastYear = new Date(max).getFullYear();
    let ticks = '';
    for (let y = firstYear; y <= lastYear; y++) {
      const p = pos(new Date(y, 0, 1).getTime());
      if (p < 1 || p > 99) continue;
      ticks += `<div class="tick" style="left:${p}%"></div><div class="tick-label" style="left:${p}%">${y}</div>`;
    }

    track.innerHTML = ticks + events.map((e, i) => {
      const p = pos(new Date(e.date + 'T00:00:00').getTime());
      const color = CAL.colorOf(e.calendarId);
      return `<div class="dot" style="left:${p}%;background:${color};box-shadow:0 0 0 4px ${color}22"></div>
        <div class="ev-pin ${i % 2 === 0 ? 'up' : 'down'}" data-id="${e.id}" data-p="${p}" style="--c:${color}">
          <div class="when" style="color:${color}">${e.date}</div>
          <div class="what">${UI.esc(e.title)}</div>
          <div class="cal-of">${UI.esc(CAL.nameOf(e.calendarId))}</div>
        </div>`;
    }).join('');

    span = { min, max, width: track.clientWidth };
    clampPins();
    track.querySelectorAll('[data-id]').forEach(pin => {
      pin.addEventListener('click', async () => {
        if (swallowClick) { swallowClick = false; return; }
        const event = CAL.events().find(x => x.id === pin.dataset.id);
        if (!event) return;
        const ok = await UI.confirm({
          title: 'Delete event?',
          body: UI.esc(event.title) + ' — ' + event.date + ' (' + CAL.nameOf(event.calendarId) + ')',
          confirm: 'Delete',
          danger: true,
        });
        if (!ok) return;
        CAL.removeEvent(event.id);
        render();
      });
    });
  }

  /* Dragging a pin sideways moves its event to another day. */
  track.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swallowClick = false;
    const pin = e.target.closest('.ev-pin[data-id]');
    if (!pin) return;
    const event = CAL.events().find(x => x.id === pin.dataset.id);
    if (!event) return;
    drag.id = event.id;
    drag.pin = pin;
    drag.from = event.date;
    drag.x = e.clientX;
    drag.active = false;
    drag.pointer = e.pointerId;
  });

  document.addEventListener('pointermove', e => {
    if (!drag.id || e.pointerId !== drag.pointer) return;
    if (!drag.active) {
      if (Math.abs(e.clientX - drag.x) < 6) return;
      drag.active = true;
      document.body.classList.add('cal-dragging');
      drag.pin.classList.add('is-dragging');
    }
    e.preventDefault();
    const rect = track.getBoundingClientRect();
    const half = drag.pin.offsetWidth / 2;
    const left = Math.min(Math.max(e.clientX - rect.left, half + 6), rect.width - half - 6);
    drag.pin.style.left = left + 'px';
    const when = drag.pin.querySelector('.when');
    if (when) when.textContent = dateAt(e.clientX) || drag.from;
  }, { passive: false });

  document.addEventListener('pointerup', e => {
    if (!drag.id || e.pointerId !== drag.pointer) return;
    const to = dateAt(e.clientX);
    const { wasDrag, id, from } = stopDrag();
    if (!wasDrag) return;
    swallowClick = true;
    if (!to || to === from) return render();
    const event = CAL.updateEvent(id, { date: to });
    render();
    if (event) UI.toast('Moved “' + event.title + '” to ' + to + '.');
  });

  document.addEventListener('pointercancel', () => { if (drag.id) { stopDrag(); render(); } });

  /* A pull can bring calendar files this page has not seen yet: the store
     reloads first, then says so. */
  document.addEventListener('calendars-changed', () => { if (typeof render === 'function') render(); });
  document.addEventListener('cloud-changed', () => { if (typeof render === 'function') render(); });

  Promise.all([UI.boot(), CAL.ensure()]).then(() => {
    dateInput.value = new Date().toISOString().slice(0, 10);

    form.addEventListener('submit', e => {
      e.preventDefault();
      const date = dateInput.value;
      const title = titleInput.value.trim();
      if (!date || !title) return;
      CAL.addEvent({ calendarId: calendarSelect.value, date, title });
      titleInput.value = '';
      UI.dirty.clear('form');
      render();
      save();
    });

    titleInput.addEventListener('input', () => {
      if (titleInput.value.trim()) UI.dirty.mark('form'); else UI.dirty.clear('form');
    });

    legend.addEventListener('click', e => {
      const btn = e.target.closest('[data-toggle]');
      if (!btn) return;
      CAL.toggleVisible(btn.dataset.toggle, 'timeline');
      render();
    });

    window.addEventListener('resize', clampPins);
    render();
  });
})();
