/* History: the pages visited in Yophuim, read from the copy in the account. */
(() => {
  const PATH = '/data/yophuim/history.json';
  const list = document.getElementById('list');
  const count = document.getElementById('count');
  const search = document.getElementById('search');
  const refresh = document.getElementById('refresh');

  let rows = [];
  let ready = false;
  let limit = 300;

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ''));
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch (_) {
      return '';
    }
  }

  function hostOf(value) {
    try { return new URL(value).host.replace(/^www\./i, ''); } catch (_) { return String(value || ''); }
  }

  function rowsFrom(raw) {
    if (!raw) return [];
    let doc;
    try { doc = JSON.parse(raw); } catch (_) { return []; }
    if (typeof doc === 'string') {
      try { doc = JSON.parse(doc); } catch (_) { return []; }
    }
    const data = Array.isArray(doc) ? doc : doc && Array.isArray(doc.data) ? doc.data : [];
    return data
      .filter(row => row && typeof row.url === 'string' && row.url)
      .slice(0, 5000)
      .map(row => ({
        url: row.url,
        title: String(row.title || row.url),
        at: row.at || '',
        visits: Math.max(1, Number(row.visits) || 1),
      }))
      .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }

  function dayKey(at) {
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return '';
    return date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();
  }

  function dayLabel(at) {
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return 'Earlier';
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const same = (a, b) => a.getFullYear() === b.getFullYear()
      && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (same(date, today)) return 'Today';
    if (same(date, yesterday)) return 'Yesterday';
    return date.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
    });
  }

  function rowHTML(row) {
    const url = safeUrl(row.url);
    const when = Number.isNaN(Date.parse(row.at)) ? '' : UI.fmtTime(row.at);
    const meta = [hostOf(row.url), when, row.visits + (row.visits === 1 ? ' visit' : ' visits')]
      .filter(Boolean).join(' · ');
    const body = `<div class="ic">${UI.icon('clock')}</div>
      <div class="grow">
        <div class="title truncate">${UI.esc(row.title)}</div>
        <div class="meta truncate">${UI.esc(meta)}</div>
      </div>`;
    if (!url) return `<div class="doc-row">${body}</div>`;
    return `<a class="doc-row" href="${UI.esc(url)}" target="_blank" rel="noopener noreferrer">${body}${UI.icon('right', 16)}</a>`;
  }

  function paint() {
    const needle = search.value.trim().toLowerCase();
    const shown = needle
      ? rows.filter(row => row.title.toLowerCase().includes(needle) || row.url.toLowerCase().includes(needle))
      : rows;
    count.textContent = !ready ? 'Reading…'
      : needle ? `${shown.length} of ${rows.length}`
        : `${rows.length} page${rows.length === 1 ? '' : 's'}`;
    if (!shown.length) {
      const message = rows.length ? 'No pages match that search.'
        : ready ? 'No history yet.' : 'Reading your history…';
      const hint = !rows.length && ready
        ? '<div class="hint">Pages you visit in Yophuim appear here after it syncs with this account. <a href="downloads.html">Get Yophuim</a>.</div>'
        : '';
      list.innerHTML = `<div class="empty">${UI.icon('clock')}<div>${message}</div>${hint}</div>`;
      return;
    }
    const groups = [];
    let group = null;
    for (const row of shown.slice(0, limit)) {
      const key = dayKey(row.at);
      if (!group || group.key !== key) {
        group = { key, label: dayLabel(row.at), rows: [] };
        groups.push(group);
      }
      group.rows.push(row);
    }
    const more = shown.length > limit ? `<div class="row" style="justify-content:center;margin-top:12px">
        <span class="hint">Showing ${limit} of ${shown.length}</span>
        <button class="btn ghost sm" type="button" data-more="1">Show more</button>
      </div>` : '';
    list.innerHTML = groups.map(item => `<section class="history-group">
        <div class="section-title">${UI.esc(item.label)}<span class="grow"></span>
          <span class="hint">${item.rows.length} page${item.rows.length === 1 ? '' : 's'}</span></div>
        <div class="doc-list">${item.rows.map(rowHTML).join('')}</div>
      </section>`).join('') + more;
  }

  async function load() {
    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) {
      try { await Cloud.whenSynced(); } catch (_) { /* paint the local copy */ }
    }
    let raw = VFS.read(PATH);
    if (raw === '') {
      try { raw = await VFS.hydrate(PATH); } catch (_) { /* keep the empty copy */ }
    }
    rows = rowsFrom(raw);
    ready = true;
    paint();
  }

  search.addEventListener('input', () => { limit = 300; paint(); });
  document.addEventListener('prefs-change', event => {
    if (!event.detail || !event.detail.key || event.detail.key === 'time24') paint();
  });
  document.addEventListener('cloud-changed', () => { load().catch(() => {}); });
  list.addEventListener('click', event => {
    if (!event.target.closest('[data-more]')) return;
    limit += 300;
    paint();
  });

  refresh.addEventListener('click', async () => {
    refresh.disabled = true;
    try {
      if (typeof Cloud !== 'undefined' && Cloud.adapter) await Cloud.adapter().sync();
      await load();
      UI.toast('History refreshed.');
    } catch (err) {
      UI.toast(err.message || 'Could not refresh history.');
    } finally {
      refresh.disabled = false;
    }
  });

  UI.boot({ active: 'settings' }).then(booted => {
    if (!booted) return;
    paint();
    load().catch(() => { ready = true; paint(); });
  });
})();
