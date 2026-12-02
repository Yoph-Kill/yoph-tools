/* Calendars: one file per calendar, shared by the calendar and the timeline.
 *
 * /data/calendars/<id>.json
 *   { id, name, color, events: [{ id, date: 'YYYY-MM-DD', title, notes, uid }] }
 *
 * One file each is what makes sharing calendar-specific: a link to a calendar
 * covers that calendar and nothing else, and two people editing different
 * calendars never write to the same file.
 *
 * Older layouts are folded in on first load, then removed:
 *   /data/calendars.json   { calendars: [...], events: [...] }
 *   /data/calendar.json    { events: [...] }
 *   /data/timeline.json    { events: [...] }
 */
const CAL = (() => {
  const DIR = '/data/calendars';
  const LEGACY = ['/data/calendars.json', '/data/calendar.json', '/data/timeline.json'];
  const HIDDEN_KEY = 'yoph.calendar.hidden';
  const PALETTE = ['#dd7e6b', '#5b8def', '#3f9d7a', '#b07cd6', '#d9a441', '#5aa9c9', '#c2668a', '#7a8699'];

  let state = null;
  let loading = null;
  const written = new Map();   // calendar id -> the JSON last sent to the store
  const known = new Set();     // ids this session has loaded or created

  const uid = () => Math.random().toString(36).slice(2, 9);
  const pathOf = id => DIR + '/' + id + '.json';

  function pack(calendar) {
    const events = state.events
      .filter(event => event.calendarId === calendar.id)
      .map(({ id, date, title, notes, uid: sourceUid }) => ({ id, date, title, notes, uid: sourceUid }));
    return JSON.stringify({ id: calendar.id, name: calendar.name, color: calendar.color, events: events }, null, 2);
  }

  /* An account that has not answered yet may already hold calendars: deleting
     or overwriting what it has is worse than waiting a moment. */
  const accountSilent = () => typeof Cloud !== 'undefined' && Cloud.hasToken && !Cloud.synced;

  /** Only the calendars that actually changed are written. */
  function save(options) {
    if (!state) return Promise.resolve();
    return (async () => {
      await VFS.mkdir(DIR);
      for (const calendar of state.calendars) {
        const text = pack(calendar);
        if (written.get(calendar.id) === text) continue;
        /* One calendar shared with you as view only must not hold up the
           others: skip it and let its own page say why. */
        if (!canEdit(calendar.id)) continue;
        await VFS.write(pathOf(calendar.id), text, options);
        written.set(calendar.id, text);
        known.add(calendar.id);
      }
      /* Only remove a file this session actually knew about: a calendar that
         has not loaded yet must never be deleted by a partial save. */
      for (const id of [...known]) {
        if (state.calendars.some(calendar => calendar.id === id)) continue;
        if (accountSilent()) break;
        if (!canEdit(id)) continue;
        await VFS.remove(pathOf(id), options);
        known.delete(id);
        written.delete(id);
      }
    })().catch(err => UI.toast(err.message));
  }

  async function loadFromFiles() {
    const out = { calendars: [], events: [] };
    for (const entry of VFS.children(DIR)) {
      if (entry.dir || !/\.json$/i.test(entry.name)) continue;
      const raw = VFS.readJSON(entry.path, null);
      if (!raw) continue;
      const id = String(raw.id || entry.name.replace(/\.json$/i, ''));
      out.calendars.push({
        id: id,
        name: String(raw.name || 'Calendar'),
        color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : PALETTE[out.calendars.length % PALETTE.length],
      });
      (raw.events || []).forEach(event => {
        if (!event || !event.date || !event.title) return;
        out.events.push({
          id: event.id || uid(),
          calendarId: id,
          date: String(event.date).slice(0, 10),
          title: String(event.title),
          notes: event.notes ? String(event.notes) : '',
          uid: event.uid ? String(event.uid) : '',
        });
      });
    }
    return out;
  }
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  function blank() {
    return { calendars: [{ id: 'main', name: 'Calendar', color: PALETTE[0] }], events: [] };
  }

  function normalise(raw) {
    const out = blank();
    if (raw && Array.isArray(raw.calendars) && raw.calendars.length) {
      out.calendars = raw.calendars.map((cal, i) => ({
        id: cal.id || uid(),
        name: String(cal.name || 'Calendar'),
        color: /^#[0-9a-f]{6}$/i.test(cal.color || '') ? cal.color : PALETTE[i % PALETTE.length],
      }));
    }
    if (raw && Array.isArray(raw.events)) {
      out.events = raw.events
        .filter(e => e && e.date && e.title)
        .map(e => ({
          id: e.id || uid(),
          calendarId: e.calendarId || out.calendars[0].id,
          date: String(e.date).slice(0, 10),
          title: String(e.title),
          notes: e.notes ? String(e.notes) : '',
          uid: e.uid ? String(e.uid) : '',
        }));
    }
    return out;
  }

  /** Fold the old single-file layouts into the per-calendar shape. */
  async function migrate() {
    const fresh = { calendars: [], events: [] };
    const seen = new Set();
    for (const path of LEGACY) {
      const old = VFS.readJSON(path, null);
      if (!old) continue;
      const calendars = Array.isArray(old.calendars) && old.calendars.length ? old.calendars : [{ id: 'main', name: 'Calendar' }];
      calendars.forEach((raw, index) => {
        if (!fresh.calendars.some(calendar => calendar.id === raw.id)) {
          fresh.calendars.push({
            id: String(raw.id || uid()),
            name: String(raw.name || 'Calendar'),
            color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : PALETTE[index % PALETTE.length],
          });
        }
      });
      (old.events || []).forEach(event => {
        if (!event || !event.date || !event.title) return;
        const id = event.id || uid();
        if (seen.has(id)) return;
        seen.add(id);
        fresh.events.push({
          id: id,
          calendarId: event.calendarId && fresh.calendars.some(c => c.id === event.calendarId) ? event.calendarId : fresh.calendars[0].id,
          date: String(event.date).slice(0, 10),
          title: String(event.title),
          notes: event.notes ? String(event.notes) : '',
          uid: event.uid ? String(event.uid) : '',
        });
      });
      VFS.remove(path, { quiet: true });
    }
    return fresh;
  }

  async function ensure() {
    if (state) return state;
    if (!loading) {
      loading = (async () => {
        await VFS.init('seed.json');
        /* The tree may still be the cached one: wait for the account to answer
           before reading, or the page paints an empty calendar and saves that
           emptiness over the real file. */
        if (typeof Cloud !== 'undefined' && Cloud.ready) {
          try { await Cloud.ready; } catch (_) { /* read what we have */ }
        }
        await VFS.mkdir(DIR);
        let loaded = await loadFromFiles();
        if (!loaded.calendars.length) {
          const legacy = await migrate();
          if (legacy && legacy.events.length) loaded = legacy;
        }
        /* A page can beat the account to the answer, and what it read then was
           the seed tree, not the account's. Waiting for the first sync costs a
           slow start, but reading the seed costs a calendar. */
        if (accountSilent() && Cloud.whenSynced) {
          await Cloud.whenSynced(25000);
          await VFS.mkdir(DIR);
          loaded = await loadFromFiles();
        }
        loaded.calendars.forEach(calendar => known.add(calendar.id));
        state = loaded.calendars.length ? loaded : blank();
        /* Files that came from the store already match it, so the first save
           must not send them back over the wire. */
        state.calendars.forEach(calendar => {
          if (VFS.stat(pathOf(calendar.id))) written.set(calendar.id, pack(calendar));
        });
        if (!accountSilent()) await save({ quiet: true });
        return state;
      })();
    }
    return loading;
  }

  /** Take what the cloud has now, without writing anything back. */
  async function reload() {
    if (!state) return ensure();
    const fresh = await loadFromFiles();
    if (!fresh.calendars.length) return state;
    const signature = data => JSON.stringify([data.calendars, data.events]);
    if (signature(fresh) === signature(state)) return state;
    fresh.calendars.forEach(calendar => known.add(calendar.id));
    state = fresh;
    fresh.calendars.forEach(calendar => written.set(calendar.id, pack(calendar)));
    document.dispatchEvent(new CustomEvent('calendars-changed'));
    return state;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('cloud-changed', () => { reload().catch(() => {}); });
  }

  /* visibility is a view preference, so it lives in localStorage */
  /* Each view keeps its own set of hidden calendars: hiding one on the grid
     should not empty the timeline, and the timeline starts with everything on. */
  const keyFor = scope => HIDDEN_KEY + '.' + (scope || 'calendar');
  function hiddenIds(scope) {
    try {
      const list = JSON.parse(localStorage.getItem(keyFor(scope)) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  }
  function isVisible(id, scope) { return !hiddenIds(scope).includes(id); }
  function toggleVisible(id, scope) {
    const hidden = hiddenIds(scope);
    const next = hidden.includes(id) ? hidden.filter(x => x !== id) : hidden.concat(id);
    try { localStorage.setItem(keyFor(scope), JSON.stringify(next)); } catch (_) {}
    return next;
  }

  const calendars = () => (state ? state.calendars : []);
  const calendar = id => calendars().find(c => c.id === id) || null;
  const colorOf = id => (calendar(id) || {}).color || PALETTE[0];
  const nameOf = id => (calendar(id) || {}).name || 'Calendar';
  const events = () => (state ? state.events : []);

  /* A calendar shared with you as view only is not yours to change: the
     server would refuse the write, so every edit path asks this first. */
  function canEdit(id) {
    return typeof VFS === 'undefined' || !VFS.canWrite || VFS.canWrite(pathOf(id));
  }

  function refuse() {
    if (typeof UI !== 'undefined' && UI.toast) UI.toast('This calendar is read only.');
    return null;
  }

  function visibleEvents(scope) {
    return events().filter(e => isVisible(e.calendarId, scope));
  }

  function onDate(date) {
    return visibleEvents().filter(e => e.date === date).sort((a, b) => a.title.localeCompare(b.title));
  }

  function addCalendar(name, color) {
    const used = state.calendars.length;
    const cal = {
      id: uid(),
      name: String(name || 'Calendar').trim() || 'Calendar',
      color: color || PALETTE[used % PALETTE.length],
    };
    state.calendars.push(cal);
    save();
    return cal;
  }

  function renameCalendar(id, name) {
    const cal = calendar(id);
    if (!cal || !canEdit(id)) return null;
    const next = String(name || '').trim() || cal.name;
    if (next === cal.name) return cal;
    cal.name = next;
    save();
    return cal;
  }

  function setColor(id, color) {
    const cal = calendar(id);
    if (!cal || !canEdit(id) || !/^#[0-9a-f]{6}$/i.test(color)) return null;
    if (color === cal.color) return cal;
    cal.color = color;
    save();
    return cal;
  }

  function removeCalendar(id) {
    if (!canEdit(id) || state.calendars.length < 2) return false;
    state.calendars = state.calendars.filter(c => c.id !== id);
    state.events = state.events.filter(e => e.calendarId !== id);
    save();
    return true;
  }

  function addEvent({ calendarId, date, title, notes, uid: sourceUid }) {
    const target = calendar(calendarId) || calendars()[0];
    if (!target || !canEdit(target.id)) return refuse();
    const event = {
      id: uid(),
      calendarId: target.id,
      date: String(date).slice(0, 10),
      title: String(title || '').trim() || 'Untitled',
      notes: notes ? String(notes) : '',
      uid: sourceUid ? String(sourceUid) : '',
    };
    state.events.push(event);
    save();
    return event;
  }

  /* A patch that matches what the event already says is not an edit, and an
     edit is what triggers a sync. */
  function updateEvent(id, patch) {
    const event = events().find(e => e.id === id);
    if (!event) return null;
    const next = {
      date: patch.date ? String(patch.date).slice(0, 10) : event.date,
      title: patch.title ? String(patch.title) : event.title,
      notes: patch.notes != null ? String(patch.notes) : event.notes,
      calendarId: patch.calendarId && calendar(patch.calendarId) ? patch.calendarId : event.calendarId,
    };
    if (next.date === event.date && next.title === event.title
      && next.notes === event.notes && next.calendarId === event.calendarId) return event;
    /* Moving an event between calendars changes both files. */
    if (!canEdit(event.calendarId) || !canEdit(next.calendarId)) return refuse();
    Object.assign(event, next);
    save();
    return event;
  }

  function removeEvent(id) {
    const event = events().find(e => e.id === id);
    if (!event || !canEdit(event.calendarId)) return false;
    const before = state.events.length;
    state.events = state.events.filter(e => e.id !== id);
    if (state.events.length !== before) save();
    return state.events.length !== before;
  }

  /* iCalendar ------------------------------------------------------------ */
  function unescapeICS(value) {
    return String(value)
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();
  }

  function icsDate(value) {
    const hit = String(value).trim().match(/(\d{4})(\d{2})(\d{2})/);
    return hit ? `${hit[1]}-${hit[2]}-${hit[3]}` : '';
  }

  function parseICS(text) {
    const lines = String(text).replace(/\r\n[ \t]/g, '').replace(/\r/g, '\n').split('\n');
    const found = [];
    let name = '';
    let current = null;
    for (const raw of lines) {
      const line = raw.trim();
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const head = line.slice(0, colon);
      const value = line.slice(colon + 1);
      const key = head.split(';')[0].toUpperCase();

      if (key === 'BEGIN' && /^VEVENT$/i.test(value.trim())) { current = {}; continue; }
      if (key === 'END' && /^VEVENT$/i.test(value.trim())) {
        if (current) found.push(current);
        current = null;
        continue;
      }
      if (!current) {
        if (key === 'X-WR-CALNAME') name = unescapeICS(value);
        continue;
      }
      if (key === 'SUMMARY') current.title = unescapeICS(value);
      else if (key === 'DTSTART') current.date = icsDate(value);
      else if (key === 'DESCRIPTION') current.notes = unescapeICS(value).slice(0, 500);
      else if (key === 'UID') current.uid = value.trim();
      else if (key === 'STATUS' && /CANCELLED/i.test(value)) current.cancelled = true;
    }
    return { name, events: found.filter(e => e.date && e.title && !e.cancelled) };
  }

  function importICS(text, fallbackName) {
    const parsed = parseICS(text);
    const name = parsed.name || fallbackName || 'Imported calendar';
    const known = new Set(state.events.filter(e => e.uid).map(e => e.uid));
    const fresh = parsed.events.filter(e => !(e.uid && known.has(e.uid)));
    const skipped = parsed.events.length - fresh.length;
    if (!fresh.length) return { calendar: null, added: 0, skipped };

    /* Importing the same file twice should top up its calendar, not make another. */
    const cal = state.calendars.find(c => c.name.toLowerCase() === name.toLowerCase() && canEdit(c.id))
      || addCalendar(name);
    if (!cal) return { calendar: null, added: 0, skipped: parsed.events.length };
    let added = 0;
    for (const e of fresh) {
      state.events.push({
        id: uid(),
        calendarId: cal.id,
        date: e.date,
        title: e.title,
        notes: e.notes || '',
        uid: e.uid || '',
      });
      if (e.uid) known.add(e.uid);
      added++;
    }
    save();
    return { calendar: cal, added, skipped };
  }

  return {
    PALETTE,
    get ready() { return Boolean(state); },
    ensure,
    reload,
    save,
    day,
    calendars,
    calendar,
    canEdit,
    colorOf,
    nameOf,
    isVisible,
    toggleVisible,
    events,
    visibleEvents,
    onDate,
    addCalendar,
    renameCalendar,
    setColor,
    removeCalendar,
    addEvent,
    updateEvent,
    removeEvent,
    importICS,
    parseICS,
  };
})();
