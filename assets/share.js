/* The share sheet, used by Files and by the calendar and timeline apps.
 *
 * It works on a path in the VFS tree; the cloud holds the grants.
 */
const Share = (() => {
  const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  function linkFor(token) {
    return base() + 'share.html?t=' + token;
  }

  /* One sheet at a time: opening Share again while it is open returns the
     sheet that is already there instead of stacking another. */
  let openSheet = null;

  function sheet(html) {
    if (openSheet) openSheet.close();
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><h2>Share</h2><div class="body">' + html + '</div>'
      + '<div class="actions"><button class="btn ghost" data-close="1">Done</button></div></div>';
    document.body.appendChild(scrim);
    const close = () => {
      if (openSheet && openSheet.root === scrim) openSheet = null;
      scrim.remove();
    };
    scrim.addEventListener('click', e => { if (e.target === scrim || e.target.closest('[data-close]')) close(); });
    const holder = { root: scrim, close };
    openSheet = holder;
    return holder;
  }

  async function open(path) {
    const meta = VFS.meta(path);
    if (!meta) return UI.toast('Save this first, then share it.');
    let data;
    try { data = await Cloud.listShares(meta.id); }
    catch (err) { return UI.toast(err.message); }
    if (!data.canManage) return sharedWithMe(path, meta, data);
    return manage(path, meta, data);
  }

  function sharedWithMe(path, meta, data) {
    const holder = sheet('<p class="section-desc">' + Cloud.avatar(meta.owner, 24) + ' '
      + UI.esc(Cloud.nameOf(meta.owner)) + ' shared this with you. You can '
      + (meta.access === 'edit' ? 'edit it' : 'read it') + '.</p>');
    const row = document.createElement('div');
    row.className = 'share-row';
    row.innerHTML = '<button class="btn danger-soft sm">Remove from my files</button>';
    row.querySelector('button').addEventListener('click', async () => {
      try { await Cloud.leaveShare(meta.id); UI.toast('Removed.'); holder.close(); location.replace('files.html'); }
      catch (err) { UI.toast(err.message); }
    });
    holder.root.querySelector('.body').appendChild(row);
  }

  async function manage(path, meta, data) {
    const holder = sheet('<p class="section-desc">Making a link…</p>');
    const body = holder.root.querySelector('.body');

    /* The link is the reason the sheet was opened, so it exists before the
       first paint. A mode click then only changes what the link allows. */
    if (!data.link) {
      try { data = { ...data, link: (await Cloud.createShare(meta.id, 'view')).link }; }
      catch (err) { UI.toast(err.message); }
    }

    function render(info) {
      const mode = info.link ? info.link.mode : 'view';
      body.innerHTML =
        '<div class="share-mode">'
        + '<button class="btn sm ' + (mode === 'view' ? 'primary' : 'ghost') + '" data-mode="view">Can view</button>'
        + '<button class="btn sm ' + (mode === 'edit' ? 'primary' : 'ghost') + '" data-mode="edit">Can edit</button>'
        + '</div>'
        + (info.link
          ? '<div class="share-link"><input class="input" readonly value="' + UI.esc(linkFor(info.link.token)) + '"><button class="btn sm" data-copy="1">Copy</button></div>'
          : '<p class="section-desc">No link yet.</p>')
        + '<h3 style="margin:14px 0 4px;font-size:13px">People</h3>'
        + (info.people.length
          ? info.people.map(person => '<div class="share-row"><span class="who">' + Cloud.avatar(person.user, 24)
            + '<span><b>' + UI.esc(Cloud.nameOf(person.user)) + '</b><small>@' + UI.esc(person.user.username) + ' · can ' + person.mode + '</small></span></span>'
            + '<button class="btn sm ghost" data-drop="' + person.id + '">Remove</button></div>').join('')
          : '<p class="section-desc">Only you.</p>')
        + '<div class="share-link"><input class="input" data-user placeholder="Username"><select class="input" data-add-mode style="max-width:110px"><option value="view">Can view</option><option value="edit">Can edit</option></select><button class="btn sm" data-add="1">Add</button></div>';

      body.querySelectorAll('[data-mode]').forEach(btn => {
        btn.addEventListener('click', async () => {
          try { await Cloud.createShare(meta.id, btn.dataset.mode); refresh(); }
          catch (err) { UI.toast(err.message); }
        });
      });
      const copy = body.querySelector('[data-copy]');
      if (copy) copy.addEventListener('click', async () => {
        const input = body.querySelector('.share-link input');
        try { await navigator.clipboard.writeText(input.value); copy.textContent = 'Copied'; }
        catch (err) { input.select(); }
      });
      body.querySelectorAll('[data-drop]').forEach(btn => {
        btn.addEventListener('click', async () => {
          try { await Cloud.revokeShare(btn.dataset.drop); refresh(); }
          catch (err) { UI.toast(err.message); }
        });
      });
      body.querySelector('[data-add]').addEventListener('click', async () => {
        const name = body.querySelector('[data-user]').value.trim();
        if (!name) return;
        try {
          /* the server takes ids, so look the person up through a share attempt */
          const mode = body.querySelector('[data-add-mode]').value;
          await Cloud.addByUsername(meta.id, name, mode);
          body.querySelector('[data-user]').value = '';
          refresh();
        } catch (err) { UI.toast(err.message); }
      });
    }

    async function refresh() {
      try { render(await Cloud.listShares(meta.id)); }
      catch (err) { UI.toast(err.message); }
    }
    refresh();
  }

  /** Calendars are one file each, so ask which one before showing the sheet. */
  function calendar() {
    if (typeof CAL === 'undefined') return UI.toast('The calendar is still loading.');
    /* Only your own calendars can be shared: a calendar someone shared with
       you is theirs to hand out. */
    const list = CAL.calendars().filter(cal => CAL.canEdit(cal.id));
    if (!list.length) return UI.toast('You have no calendar of your own to share.');
    if (list.length === 1) return open('/data/calendars/' + list[0].id + '.json');

    const holder = sheet('<p class="section-desc">Which calendar do you want to share?</p>'
      + '<div class="cal-pick">' + list.map((cal, i) => `<label class="cal-pick-row">
          <input type="radio" name="cal" value="${UI.esc(cal.id)}" ${i === 0 ? 'checked' : ''}>
          <span class="cal-dot" style="background:${UI.esc(cal.color)}"></span>
          <span>${UI.esc(cal.name)}</span>
        </label>`).join('') + '</div>'
      + '<div class="actions" style="justify-content:flex-end"><button class="btn primary sm" data-pick="1">Share this calendar</button></div>');
    holder.root.querySelector('[data-pick]').addEventListener('click', () => {
      const chosen = holder.root.querySelector('input[name="cal"]:checked');
      if (!chosen) return;
      holder.close();
      open('/data/calendars/' + chosen.value + '.json');
    });
  }

  return { open, calendar, linkFor };
})();
