/* The public status page: no account, no Cloud, no rail. It asks the service
 * how it is doing from the browser, reads the latest app version, and draws the
 * history that tools/status.mjs keeps in status.json. */
(function () {
  'use strict';

  const API = 'https://yoph.yoph-tools.workers.dev/';
  const PAGE_SIZE = 15;

  const $ = id => document.getElementById(id);
  const esc = text => String(text == null ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  let entries = [];
  let shown = PAGE_SIZE;
  let area = 'all';

  /* ------------------------------------------------------------- wording */

  function ago(iso) {
    const then = Date.parse(iso);
    if (!then) return '';
    const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
    if (secs < 60) return 'just now';
    const mins = Math.round(secs / 60);
    if (mins < 60) return mins + (mins === 1 ? ' minute ago' : ' minutes ago');
    const hours = Math.round(mins / 60);
    if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
    const days = Math.round(hours / 24);
    if (days < 31) return days + (days === 1 ? ' day ago' : ' days ago');
    return dateOnly(iso);
  }

  function dateOnly(iso) {
    const when = new Date(iso);
    if (isNaN(when)) return '';
    return when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function exact(iso) {
    const when = new Date(iso);
    if (isNaN(when)) return '';
    return when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /* --------------------------------------------------------------- checks */

  function withTimeout(ms) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    return { signal: stop.signal, done: () => clearTimeout(timer) };
  }

  async function checkApi() {
    const started = Date.now();
    const guard = withTimeout(8000);
    try {
      const res = await fetch(API + '?action=health', { signal: guard.signal, cache: 'no-store' });
      const body = await res.json().catch(() => null);
      const ok = res.ok && Boolean(body && body.ok);
      return {
        ok,
        ms: Date.now() - started,
        note: ok ? (body.offline ? 'Running, with a notice up' : 'Answering') : 'Answered ' + res.status,
        when: body && body.time,
      };
    } catch {
      return { ok: false, ms: Date.now() - started, note: 'Could not be reached' };
    } finally {
      guard.done();
    }
  }

  async function checkSite() {
    const started = Date.now();
    const guard = withTimeout(8000);
    try {
      const res = await fetch('index.html?status=' + Date.now(), { method: 'HEAD', signal: guard.signal, cache: 'no-store' });
      return { ok: res.ok, ms: Date.now() - started, note: res.ok ? 'Serving pages' : 'Answered ' + res.status };
    } catch {
      return { ok: false, ms: Date.now() - started, note: 'Could not be reached' };
    } finally {
      guard.done();
    }
  }

  async function checkApp() {
    try {
      const res = await fetch('desktop/latest.json', { cache: 'no-store' });
      if (!res.ok) return { ok: false, note: 'No release published' };
      const body = await res.json();
      const version = String(body.version || '').trim();
      if (!version) return { ok: false, note: 'No release published' };
      return { ok: true, version, note: version };
    } catch {
      return { ok: false, note: 'No release published' };
    }
  }

  function paintRow(id, check) {
    const row = $(id);
    if (!row) return;
    const cell = row.querySelector('[data-state]');
    const head = check.ok ? esc(check.note) : 'Down';
    const sub = check.ok
      ? (check.ms != null ? check.ms + ' ms' : '')
      : (check.note || 'No answer');
    cell.innerHTML = '<b>' + head + '</b>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '');
  }

  function paintNow(results) {
    const all = results.filter(Boolean);
    const down = all.filter(check => !check.ok).length;
    const state = down === 0 ? 'up' : (down === all.length ? 'down' : 'partial');
    const badge = $('status-now');
    const text = $('status-now-text');
    badge.className = 'status-now ' + state;
    text.textContent = state === 'up' ? 'All systems up'
      : state === 'down' ? 'Down' : 'Partly up';
  }

  async function runChecks() {
    const [api, site, app] = await Promise.all([checkApi(), checkSite(), checkApp()]);
    paintRow('row-api', api);
    paintRow('row-site', site);
    const appRow = $('row-app');
    if (appRow) {
      const cell = appRow.querySelector('[data-state]');
      cell.innerHTML = app.ok
        ? '<b>' + esc(app.version) + '</b><div class="sub">Latest release</div>'
        : '<b>—</b><div class="sub">' + esc(app.note) + '</div>';
    }
    paintNow([api, site]);
    return { api, site };
  }

  /* -------------------------------------------------------------- history */

  function itemHTML(entry) {
    const notes = (entry.notes || []).map(note => '<li>' + esc(note) + '</li>').join('');
    const label = entry.area === 'app' ? 'App' : 'Website';
    const version = entry.version ? ' ' + esc(entry.version) : '';
    /* Not "app"/"site": site.css already gives .app a flex shell. */
    return '<li class="status-item ' + (entry.area === 'app' ? 'is-app' : 'is-site') + '">'
      + '<div class="status-meta">'
      + '<span class="chip">' + label + version + '</span>'
      + '<time datetime="' + esc(entry.at) + '" title="' + esc(exact(entry.at)) + '">' + esc(ago(entry.at)) + '</time>'
      + '</div>'
      + '<p class="status-title">'
      + (entry.url ? '<a href="' + esc(entry.url) + '" rel="noopener">' + esc(entry.title) + '</a>' : esc(entry.title))
      + '</p>'
      + (notes ? '<ul class="status-notes">' + notes + '</ul>' : '')
      + '</li>';
  }

  function paintHistory() {
    const host = $('status-history');
    const list = entries.filter(entry => area === 'all' || entry.area === area);
    if (!list.length) {
      host.innerHTML = '<li class="status-empty">Nothing recorded yet.</li>';
    } else {
      host.innerHTML = list.slice(0, shown).map(itemHTML).join('');
    }
    const more = $('status-more');
    if (more) more.hidden = list.length <= shown;
  }

  async function loadHistory() {
    try {
      const res = await fetch('status.json?at=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('no file');
      const body = await res.json();
      entries = Array.isArray(body.history) ? body.history : [];
      const recorded = body.service && body.service.checkedAt;
      const note = $('status-recorded');
      if (note && recorded) {
        note.textContent = 'Last recorded ' + ago(recorded) + '.';
        note.hidden = false;
      }
    } catch {
      entries = [];
    }
    paintHistory();
  }

  /* ----------------------------------------------------------------- boot */

  function boot() {
    const filter = $('status-filter');
    if (filter) {
      filter.addEventListener('click', event => {
        const button = event.target.closest('button[data-area]');
        if (!button) return;
        area = button.dataset.area;
        shown = PAGE_SIZE;
        filter.querySelectorAll('button').forEach(other => other.classList.toggle('on', other === button));
        paintHistory();
      });
    }
    const more = $('status-more');
    if (more) more.addEventListener('click', () => { shown += PAGE_SIZE; paintHistory(); });

    loadHistory();
    runChecks();
    /* Coming back to the tab is the moment a person wants to know. */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') runChecks();
    });
    setInterval(runChecks, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
