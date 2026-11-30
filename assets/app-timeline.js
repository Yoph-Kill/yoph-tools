/* Yoph Timeline — dates on a horizontal track, stored in the cookie VFS. */
(() => {
  const PATH = '/data/timeline.json';
  const track = document.getElementById('track');
  const count = document.getElementById('tl-count');
  let state = { events: [] };

  const uid = () => Math.random().toString(36).slice(2, 9);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const save = () => VFS.writeJSON(PATH, state).then(() => { UI.renderMeter(); UI.toast('Timeline saved'); }).catch(e => UI.toast(e.message, 'bad'));

  function render() {
    const events = [...state.events].sort((a, b) => a.date.localeCompare(b.date));
    count.textContent = events.length + (events.length === 1 ? ' point' : ' points');

    if (!events.length) {
      track.innerHTML = '<div class="empty">Nothing on the line yet. Add a date above.</div>';
      return;
    }

    const times = events.map(e => new Date(e.date + 'T00:00:00').getTime());
    let min = Math.min(...times), max = Math.max(...times);
    if (min === max) { min -= 86400000 * 30; max += 86400000 * 30; }
    const pad = (max - min) * 0.10;
    min -= pad; max += pad;
    const pos = t => ((t - min) / (max - min)) * 100;

    const firstYear = new Date(min).getFullYear();
    const lastYear = new Date(max).getFullYear();
    let ticks = '';
    for (let y = firstYear; y <= lastYear; y++) {
      const p = pos(new Date(y, 0, 1).getTime());
      if (p < 1 || p > 99) continue;
      ticks += `<div class="tick" style="left:${p}%"></div><div class="tick-label" style="left:${p}%">${y}</div>`;
    }
    if (lastYear - firstYear < 1) {
      const mid = new Date((min + max) / 2);
      ticks += `<div class="tick-label" style="left:50%">${mid.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</div>`;
    }

    track.innerHTML = ticks + events.map((e, i) => {
      const p = pos(new Date(e.date + 'T00:00:00').getTime());
      const up = i % 2 === 0;
      return `<div class="dot" style="left:${p}%"></div>
        <div class="ev-pin ${up ? 'up' : 'down'}" data-id="${e.id}" data-p="${p}">
          <div class="when">${e.date}</div>
          <div class="what">${esc(e.title)}</div>
        </div>`;
    }).join('');

    clampPins();
    track.querySelectorAll('[data-id]').forEach(pin => {
      pin.onclick = () => {
        const ev = state.events.find(x => x.id === pin.dataset.id);
        UI.dialog({ title: 'Remove this point?', body: esc(ev.title) + ' — ' + ev.date, confirm: 'Remove', danger: true })
          .then(ok => { if (!ok) return; state.events = state.events.filter(x => x.id !== ev.id); render(); save(); });
      };
    });
  }

  // Cards are centred on their date but kept inside the track, so the first and
  // last ones do not get clipped at the edges.
  function clampPins() {
    const width = track.clientWidth;
    track.querySelectorAll('.ev-pin').forEach(pin => {
      const half = pin.offsetWidth / 2;
      const x = (Number(pin.dataset.p) / 100) * width;
      const left = Math.min(Math.max(x, half + 6), width - half - 6);
      pin.style.left = left + 'px';
    });
  }

  window.addEventListener('resize', clampPins);

  document.getElementById('add-form').onsubmit = e => {
    e.preventDefault();
    const date = document.getElementById('tl-date').value;
    const title = document.getElementById('tl-title').value.trim();
    if (!date || !title) return;
    state.events.push({ id: uid(), date, title });
    document.getElementById('tl-title').value = '';
    render(); save();
  };

  UI.boot().then(() => {
    UI.mountTopbar({ title: 'Timeline', sub: 'the year, laid out sideways' });
    state = VFS.readJSON(PATH, {
      events: [
        { id: uid(), date: new Date().toISOString().slice(0, 10), title: 'Rebuilt the suite' },
        { id: uid(), date: new Date(Date.now() + 12096e5).toISOString().slice(0, 10), title: 'Next review' },
      ],
    });
    if (!Array.isArray(state.events)) state.events = [];
    document.getElementById('tl-date').value = new Date().toISOString().slice(0, 10);
    render();
  });
})();
