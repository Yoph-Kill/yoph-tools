/* Timeline: dates on one line, dots spaced by time. */
(() => {
  const PATH = '/data/timeline.json';
  const track = document.getElementById('track');
  const countChip = document.getElementById('count');
  const form = document.getElementById('add');
  const dateInput = document.getElementById('date');
  const titleInput = document.getElementById('title');

  let state = { events: [] };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const save = () => VFS.writeJSON(PATH, state).catch(err => UI.toast(err.message));

  function clampPins() {
    const width = track.clientWidth;
    track.querySelectorAll('.ev-pin').forEach(pin => {
      const half = pin.offsetWidth / 2;
      const x = (Number(pin.dataset.p) / 100) * width;
      pin.style.left = Math.min(Math.max(x, half + 6), width - half - 6) + 'px';
    });
  }

  function render() {
    const events = [...state.events].sort((a, b) => a.date.localeCompare(b.date));
    countChip.textContent = events.length + (events.length === 1 ? ' point' : ' points');

    if (!events.length) {
      track.innerHTML = '<div class="empty" style="border:0">Nothing on the line yet.</div>';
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
      return `<div class="dot" style="left:${p}%"></div>
        <div class="ev-pin ${i % 2 === 0 ? 'up' : 'down'}" data-id="${e.id}" data-p="${p}">
          <div class="when">${e.date}</div>
          <div class="what">${UI.esc(e.title)}</div>
        </div>`;
    }).join('');

    clampPins();
    track.querySelectorAll('[data-id]').forEach(pin => {
      pin.addEventListener('click', async () => {
        const event = state.events.find(x => x.id === pin.dataset.id);
        const ok = await UI.dialog({
          title: 'Remove this point?',
          body: UI.esc(event.title) + ' — ' + event.date,
          confirm: 'Remove',
          danger: true,
        });
        if (!ok) return;
        state.events = state.events.filter(x => x.id !== event.id);
        render();
        save();
      });
    });
  }

  UI.boot().then(() => {
    state = VFS.readJSON(PATH, {
      events: [
        { id: uid(), date: new Date(Date.now() - 12096e5).toISOString().slice(0, 10), title: 'Started the suite' },
        { id: uid(), date: new Date().toISOString().slice(0, 10), title: 'Today' },
      ],
    });
    if (!Array.isArray(state.events)) state.events = [];
    dateInput.value = new Date().toISOString().slice(0, 10);

    form.addEventListener('submit', e => {
      e.preventDefault();
      const date = dateInput.value;
      const title = titleInput.value.trim();
      if (!date || !title) return;
      state.events.push({ id: uid(), date, title });
      titleInput.value = '';
      render();
      save();
    });

    window.addEventListener('resize', clampPins);
    render();
  });
})();
