/* Yoph AI — a local, rule-based assistant. No network, no model, no account.
 * It reads the sentence, decides what kind of thing you want, and writes the
 * file itself. Everything it claims to do, it does in the cookie VFS. */
(() => {
  const log = document.getElementById('log');
  const input = document.getElementById('input');
  const suggestions = document.getElementById('suggestions');

  const PLANNER = '/data/planner.json';
  const CALENDAR = '/data/calendar.json';
  const TIMELINE = '/data/timeline.json';

  const uid = () => Math.random().toString(36).slice(2, 9);
  const slug = s => (s || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'untitled';
  const titleCase = s => s.replace(/\b\w/g, c => c.toUpperCase());
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function say(who, text) {
    const el = document.createElement('div');
    el.className = 'msg' + (who === 'me' ? ' me' : '');
    el.innerHTML = `<span class="who">${who === 'me' ? 'You' : 'Yoph AI'}</span><div class="bubble">${text}</div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }

  function parseDate(text) {
    const iso = text.match(/(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const dm = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (dm) {
      const year = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : String(new Date().getFullYear());
      return `${year}-${dm[1].padStart(2, '0')}-${dm[2].padStart(2, '0')}`;
    }
    const rel = text.match(/\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
    if (rel) {
      const d = new Date();
      const word = rel[1].toLowerCase();
      if (word === 'tomorrow') d.setDate(d.getDate() + 1);
      else if (word === 'next week') d.setDate(d.getDate() + 7);
      else {
        const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const idx = days.indexOf(word);
        if (idx > -1) d.setDate(d.getDate() + ((idx - d.getDay() + 7) % 7 || 7));
      }
      return d.toISOString().slice(0, 10);
    }
    return todayISO();
  }

  function draftDoc(topic) {
    const t = titleCase(topic);
    return `<h1>${t}</h1>
<p>This document was started by Yoph AI. It is a skeleton, not a finished piece — the assistant can open the file, but the thinking is still yours.</p>
<h2>What this is about</h2>
<p>${t} in one paragraph. Replace this with the sentence you would say out loud if somebody asked.</p>
<h2>Three points</h2>
<ul><li>The thing that is definitely true.</li><li>The thing that is probably true.</li><li>The thing you are avoiding.</li></ul>
<h2>Next</h2>
<p>Decide what happens next, then put it in the planner.</p>`;
  }

  async function handle(raw) {
    const text = raw.trim();
    const lower = text.toLowerCase();

    if (/^(hi|hey|hello|yo)\b/.test(lower)) {
      return 'Hello. I can draft a document, add a task, put something on the calendar or the timeline, or set up a whole project. Try “create a project called launch week”.';
    }
    if (/\b(help|what can you do|capabilit)/.test(lower)) {
      return 'I write files, not essays. Things that work:<br>• <b>write a document about the pricing page</b><br>• <b>add a task to review the draft</b><br>• <b>add an event on 2026-04-12 called launch</b><br>• <b>put a timeline point today: first draft</b><br>• <b>create a project called spring cleanup</b><br>• <b>what files do I have</b>';
    }
    if (/\b(what files|list files|my files|show files)\b/.test(lower)) {
      const files = VFS.files();
      if (!files.length) return 'The store is empty, which should be impossible — the site seeds itself. Try Files → Reset.';
      return 'You have <b>' + files.length + '</b> files:<br>' + files.slice(0, 12).map(f => '<span class="mono">' + esc(f) + '</span>').join('<br>') +
        (files.length > 12 ? '<br>…and ' + (files.length - 12) + ' more in Files.' : '');
    }
    if (/\b(project)\b/.test(lower)) {
      const name = (text.match(/project (?:called|named)?\s*["“]?([^"”]+?)["”]?$/i) || [])[1] || 'untitled project';
      const dir = '/projects/' + slug(name);
      const readme = `# ${titleCase(name)}\n\nStarted by Yoph AI on ${todayISO()}.\n\n## Why\n\n## What done looks like\n\n## Next action\n`;
      await VFS.mkdir(dir);
      await VFS.write(dir + '/README.md', readme);

      const planner = VFS.readJSON(PLANNER, { tasks: [] });
      planner.tasks = planner.tasks || [];
      planner.tasks.push({ id: uid(), title: 'Plan: ' + name, status: 'today', priority: 'high', created: Date.now() });
      await VFS.writeJSON(PLANNER, planner);

      const calendar = VFS.readJSON(CALENDAR, { events: [] });
      const due = new Date(); due.setDate(due.getDate() + 7);
      calendar.events = calendar.events || [];
      calendar.events.push({ id: uid(), date: due.toISOString().slice(0, 10), title: name + ' — first review' });
      await VFS.writeJSON(CALENDAR, calendar);

      const timeline = VFS.readJSON(TIMELINE, { events: [] });
      timeline.events = timeline.events || [];
      timeline.events.push({ id: uid(), date: todayISO(), title: 'Started: ' + name });
      await VFS.writeJSON(TIMELINE, timeline);

      UI.renderMeter();
      return `Set up <b>${esc(name)}</b>:<br>• <span class="mono">${dir}/README.md</span><br>• a task in the planner<br>• a review on the calendar, one week out<br>• a point on the timeline for today`;
    }
    if (/\b(document|doc|write|draft|essay|page)\b/.test(lower)) {
      const topic = (text.match(/(?:about|on|for)\s+(.+)$/i) || [])[1] || text.replace(/^(write|draft|create|make)\s+(a\s+)?(document|doc|page|essay)\s*/i, '') || 'untitled';
      const clean = topic.replace(/[.?!]+$/, '');
      const path = '/documents/' + slug(clean) + '.yophdoc';
      const payload = { app: 'yoph-word', version: 1, title: titleCase(clean), html: draftDoc(clean), savedAt: new Date().toISOString() };
      await VFS.write(path, JSON.stringify(payload, null, 2));
      UI.renderMeter();
      return `Drafted <b>${esc(titleCase(clean))}</b> and saved it to <span class="mono">${path}</span>. It is a skeleton with a title, an argument and three points — open it in Word and make it true.`;
    }
    if (/\b(task|todo|to-do|remind)\b/.test(lower)) {
      const what = (text.match(/(?:task|todo|to-do)\s*(?:to|:)?\s*(.+)$/i) || [])[1] || text;
      const planner = VFS.readJSON(PLANNER, { tasks: [] });
      planner.tasks = planner.tasks || [];
      planner.tasks.push({ id: uid(), title: what.replace(/^(to|:)\s*/i, ''), status: 'today', priority: 'normal', created: Date.now() });
      await VFS.writeJSON(PLANNER, planner);
      UI.renderMeter();
      return `Added to the planner: <b>${esc(what)}</b>. It is in <i>Today</i> — drag it across when it starts.`;
    }
    if (/\b(event|meeting|schedule|calendar|appointment)\b/.test(lower)) {
      const date = parseDate(lower);
      const title = (text.match(/(?:called|titled|about|for)\s+(.+)$/i) || [])[1] || text;
      const calendar = VFS.readJSON(CALENDAR, { events: [] });
      calendar.events = calendar.events || [];
      calendar.events.push({ id: uid(), date, title: title.replace(/[.?!]+$/, '') });
      await VFS.writeJSON(CALENDAR, calendar);
      UI.renderMeter();
      return `Put <b>${esc(title)}</b> on <span class="mono">${date}</span>. No invite, no notification — it is just on your calendar, which is the point.`;
    }
    if (/\b(timeline|milestone|history)\b/.test(lower)) {
      const date = parseDate(lower);
      const title = (text.match(/:\s*(.+)$/) || text.match(/(?:called|titled)\s+(.+)$/i) || [])[1] || text;
      const timeline = VFS.readJSON(TIMELINE, { events: [] });
      timeline.events = timeline.events || [];
      timeline.events.push({ id: uid(), date, title: title.replace(/[.?!]+$/, '') });
      await VFS.writeJSON(TIMELINE, timeline);
      UI.renderMeter();
      return `Added a timeline point on <span class="mono">${date}</span>: <b>${esc(title)}</b>.`;
    }
    if (/\b(delete|remove|clear|wipe)\b/.test(lower)) {
      return 'I do not delete things — that is a job for the file manager, where you can see exactly what you are removing. Open <a href="files.html" style="color:var(--accent)">Files</a>.';
    }

    return 'I did not recognise that as a request for a file. I am a local script, not a model: I match a few patterns and write the result.<br><br>Try <b>write a document about …</b>, <b>add a task …</b>, <b>add an event on 2026-04-12 …</b>, <b>put a timeline point today: …</b>, or <b>create a project called …</b>.';
  }

  async function send(text) {
    const value = (text || input.value).trim();
    if (!value) return;
    say('me', esc(value));
    input.value = '';
    input.style.height = 'auto';
    const reply = await handle(value);
    setTimeout(() => say('ai', reply), 180);
  }

  document.getElementById('send').onclick = () => send();
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(160, input.scrollHeight) + 'px';
  });

  const SUGGESTIONS = [
    'Write a document about the pricing page',
    'Add a task to review the draft',
    'Create a project called launch week',
    'What files do I have?',
  ];

  UI.boot().then(() => {
    UI.mountTopbar({ title: 'Yoph AI', sub: 'local rules, local files, no network' });
    suggestions.innerHTML = SUGGESTIONS.map(s => `<button class="btn btn-ghost" data-s="${esc(s)}">${esc(s)}</button>`).join('');
    suggestions.querySelectorAll('[data-s]').forEach(b => b.onclick = () => send(b.dataset.s));
    say('ai', 'I am the local version of Yoph AI. I do not call a model — I read your sentence, decide whether it is a document, a task, an event, a timeline point or a project, and write the file myself.<br><br>Everything I make shows up in <a href="files.html" style="color:var(--accent)">Files</a>, because it all lives in the same cookie.');
    input.focus();
  });
})();
