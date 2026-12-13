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
  let failures = [];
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
        health: body || null,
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

  async function checkSearch() {
    const started = Date.now();
    const guard = withTimeout(8000);
    try {
      const res = await fetch('https://yoph-search.yoph-tools.workers.dev/api/health', {
        signal: guard.signal,
        cache: 'no-store',
      });
      const body = await res.json().catch(() => null);
      const ok = res.ok && Boolean(body && body.ok);
      return {
        ok,
        ms: Date.now() - started,
        note: ok ? 'Search API answering' : 'Answered ' + res.status,
      };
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

  /* Yophuim lives in its own repository and publishes its releases there, so
     the browser asks GitHub for the newest tag. The Pages manifest is the
     fallback when the API is rate-limited. */
  async function checkBrowser() {
    const manifest = async () => {
      const res = await fetch('https://yoph-kill.github.io/yophuim/desktop/latest.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('no manifest');
      const body = await res.json();
      return String(body.version || '').trim();
    };
    try {
      const res = await fetch('https://api.github.com/repos/Yoph-Kill/yophuim/releases/latest', {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error('no release');
      const body = await res.json();
      const version = String(body.tag_name || body.name || '').replace(/^v/i, '').trim();
      if (!version) throw new Error('no version');
      return { ok: true, version, note: version };
    } catch {
      try {
        const version = await manifest();
        return version ? { ok: true, version, note: version } : { ok: false, note: 'No release published' };
      } catch {
        return { ok: false, note: 'No release published' };
      }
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

  function paintNow(results, health) {
    const all = results.filter(Boolean);
    const down = all.filter(check => !check.ok).length;
    const state = health && health.offline ? 'down'
      : down === 0 ? 'up' : (down === all.length ? 'down' : 'partial');
    const badge = $('status-now');
    const text = $('status-now-text');
    badge.className = 'status-now ' + state;
    text.textContent = health && health.offline ? 'Offline'
      : state === 'up' ? 'All systems up'
      : state === 'down' ? 'Down' : 'Partly up';
  }

  /* ---------------------------------------------------------------- banner */

  function timeOf(iso) {
    const when = new Date(iso);
    if (isNaN(when)) return '';
    return when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function showBanner(title, text) {
    const box = $('status-banner');
    if (!box) return;
    if (!title) {
      box.hidden = true;
      return;
    }
    $('status-banner-title').textContent = title;
    $('status-banner-text').textContent = text;
    box.hidden = false;
  }

  /* cloud.js leaves the reason here when it sends a closed site to this page,
     so the message is on screen before the first request comes back. */
  function stashedOutage() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('yoph.outage') || 'null');
      if (!saved || Date.now() - Number(saved.at || 0) > 30 * 60 * 1000) return '';
      const until = saved.until ? ' Back by ' + timeOf(saved.until) + '.' : '';
      return String(saved.message || 'The service is taking a short break.') + until;
    } catch {
      return '';
    }
  }

  /* Trouble is three things, in order of how sure we are: the service says it
     is closed, it does not answer this browser, or the checks recorded by the
     half-hourly job show it failing again and again. */
  function paintBanner(api) {
    const health = (api && api.health) || null;
    if (health && health.offline) {
      const until = health.until ? ' Back by ' + timeOf(health.until) + '.' : '';
      showBanner('Yoph is offline', String(health.message || 'The service is taking a short break.') + until);
      return;
    }
    const saved = stashedOutage();
    if (saved) {
      showBanner('Yoph is offline', saved);
      return;
    }
    if (api && !api.ok) {
      showBanner('Experiencing trouble', 'The service is not answering from your browser. Nothing you saved is lost, so try again in a moment.');
      return;
    }
    const hour = failures.filter(failure => Date.now() - Date.parse(failure.at) < 60 * 60 * 1000).length;
    if (hour >= 2) {
      showBanner('Experiencing trouble', 'The service missed ' + hour + ' checks in the last hour.');
      return;
    }
    showBanner('', '');
  }

  async function runChecks() {
    const [api, site, search, app, browser] = await Promise.all([
      checkApi(), checkSite(), checkSearch(), checkApp(), checkBrowser(),
    ]);
    paintRow('row-api', api);
    paintRow('row-site', site);
    paintRow('row-search', search);
    const appRow = $('row-app');
    if (appRow) {
      const cell = appRow.querySelector('[data-state]');
      cell.innerHTML = app.ok
        ? '<b>' + esc(app.version) + '</b><div class="sub">Latest release</div>'
        : '<b>—</b><div class="sub">' + esc(app.note) + '</div>';
    }
    const browserRow = $('row-browser');
    if (browserRow) {
      const cell = browserRow.querySelector('[data-state]');
      cell.innerHTML = browser.ok
        ? '<b>' + esc(browser.version) + '</b><div class="sub">Latest release</div>'
        : '<b>—</b><div class="sub">' + esc(browser.note) + '</div>';
    }
    paintNow([api, site, search], api.health);
    paintBanner(api);
    return { api, site, search, app, browser };
  }

  /* -------------------------------------------------------------- history */

  function itemHTML(entry) {
    const notes = (entry.notes || []).map(note => '<li>' + esc(note) + '</li>').join('');
    const label = entry.area === 'app' ? 'App' : 'Website';
    const version = entry.version ? ' ' + esc(entry.version) : '';
    /* Not "app"/"site": site.css already gives .app a flex shell. */
    return '<li class="status-item">'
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
      failures = (body.service && Array.isArray(body.service.failures)) ? body.service.failures : [];
    } catch {
      entries = [];
    }
    paintHistory();
  }

  /* ----------------------------------------------------------------- boot */

  function boot() {
    const filter = $('status-filter');
    const want = new URLSearchParams(location.search).get('area');
    if (want === 'app' || want === 'site') {
      area = want;
      if (filter) filter.querySelectorAll('button').forEach(button => button.classList.toggle('on', button.dataset.area === area));
    }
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
