/* Admin: read-only account browser and the one-off popup editor. */
(() => {
  const state = {
    view: 'accounts',
    users: [],
    admins: [],
    popup: null,
    dismissed: 0,
    selected: '',
    tab: 'files',
    files: [],
    chats: [],
    openChat: null,
    loadingUser: false,
    loaded: false,
    status: null,
  };

  const main = document.getElementById('admin-main');
  const usersHost = document.getElementById('admin-users');
  const sideAccounts = document.getElementById('admin-side-accounts');
  const search = document.getElementById('admin-search');
  const note = document.getElementById('admin-note');
  const nav = document.getElementById('admin-nav');
  let request = 0;

  const esc = value => UI.esc(value == null ? '' : value);
  const adminIds = () => new Set(state.admins.map(item => item.user && item.user.id).filter(Boolean));

  function loading(text) {
    return `<div class="admin-empty">${esc(text || 'Loading…')}</div>`;
  }

  function userEntry(id) {
    return state.users.find(item => item.user && item.user.id === id) || null;
  }

  function renderUserList() {
    if (!usersHost) return;
    const query = search.value.trim().toLowerCase();
    const list = state.users.filter(item => {
      const person = item.user;
      if (!person) return false;
      return !query || [person.id, person.username, person.displayName]
        .some(value => String(value || '').toLowerCase().includes(query));
    });
    if (!list.length) {
      usersHost.innerHTML = loading(query ? 'No matching accounts.' : 'No accounts yet.');
      return;
    }
    const admins = adminIds();
    usersHost.innerHTML = list.map(item => {
      const person = item.user;
      return `<button class="admin-user${state.selected === person.id ? ' on' : ''}" type="button" data-user-id="${esc(person.id)}">
        ${Cloud.avatar(person, 26)}
        <span class="grow">
          <span class="name">${esc(person.displayName || person.username)}</span>
          <span class="meta">@${esc(person.username)} · ${item.fileCount} files · ${item.chatCount} chats</span>
        </span>
        ${admins.has(person.id) ? '<span class="badge">Admin</span>' : ''}
      </button>`;
    }).join('');
  }

  function render() {
    document.querySelectorAll('#admin-nav [data-view]').forEach(button => {
      button.classList.toggle('on', button.dataset.view === state.view);
    });
    if (sideAccounts) sideAccounts.hidden = state.view !== 'accounts';
    note.textContent = state.view === 'accounts'
      ? 'Read-only access to other accounts. This is separate from sharing.'
      : state.view === 'admins'
        ? 'Admins can read every account. They cannot change other people’s files or chats.'
        : state.view === 'service'
          ? 'Take the site offline and write the message everyone sees until the end time.'
          : 'Shown once to signed-in users. Never on form, share or sign-in pages.';

    if (state.view === 'admins') renderAdmins();
    else if (state.view === 'popup') renderPopup();
    else if (state.view === 'service') renderService();
    else renderAccounts();
  }

  function renderAccounts() {
    renderUserList();
    if (!state.loaded) {
      main.innerHTML = loading('Loading accounts…');
      return;
    }
    if (!state.selected) {
      main.innerHTML = `<div class="admin-card">
        <div class="admin-card-head"><h2>Accounts</h2><div class="grow"></div><span class="badge">${state.users.length} total</span></div>
        <div class="admin-card-body">
          <p class="admin-note">Choose an account to read its files and chats. Access is read only, and it does not create a share.</p>
        </div>
      </div>`;
      return;
    }

    const entry = userEntry(state.selected);
    if (!entry) {
      state.selected = '';
      renderAccounts();
      return;
    }
    const person = entry.user;
    main.innerHTML = `<div class="admin-card">
      <div class="admin-card-head">
        ${Cloud.avatar(person, 34)}
        <div class="grow">
          <h2>${esc(person.displayName || person.username)}</h2>
          <div class="admin-note">@${esc(person.username)} · ${esc(person.id)}${entry.lastSeen ? ' · seen ' + esc(UI.fmtDate(entry.lastSeen)) : ''}</div>
        </div>
        <button class="btn ghost sm" type="button" data-refresh-user="${esc(person.id)}">Refresh</button>
        ${person.id !== (Cloud.user && Cloud.user.id) ? `<button class="btn ghost sm danger" type="button" data-delete-account="${esc(person.id)}">Delete account</button>` : ''}
      </div>
      <div class="admin-card-body">
        <div class="admin-tabs">
          <button class="admin-tab${state.tab === 'files' ? ' on' : ''}" type="button" data-account-tab="files">Files ${state.loadingUser ? '' : '(' + state.files.length + ')'}</button>
          <button class="admin-tab${state.tab === 'chats' ? ' on' : ''}" type="button" data-account-tab="chats">Chats ${state.loadingUser ? '' : '(' + state.chats.length + ')'}</button>
        </div>
        <div id="admin-account-body">${state.loadingUser ? loading('Reading this account…') : ''}</div>
      </div>
    </div>`;
    if (!state.loadingUser) renderAccountBody();
  }

  function renderAccountBody() {
    const host = document.getElementById('admin-account-body');
    if (!host) return;
    if (state.openChat) {
      renderChat(host);
      return;
    }
    if (state.tab === 'chats') {
      if (!state.chats.length) {
        host.innerHTML = loading('No chats in this account.');
        return;
      }
      host.innerHTML = `<div class="admin-list">${state.chats.map(chat => `<button class="admin-row" type="button" data-chat-id="${esc(chat.id)}">
        <span class="ic">${UI.icon(chat.format === 'ai' ? 'ai' : 'chat')}</span>
        <span class="grow">
          <span class="title">${esc(chat.name)}</span>
          <span class="meta">${esc(chat.path)} · ${chat.messageCount} message${chat.messageCount === 1 ? '' : 's'}</span>
        </span>
        <span class="chev">${UI.icon('right', 15)}</span>
      </button>`).join('')}</div>`;
      return;
    }
    if (!state.files.length) {
      host.innerHTML = loading('No files in this account.');
      return;
    }
    host.innerHTML = `<div class="admin-list">${state.files.map(file => file.type === 'folder'
      ? `<div class="admin-row">
          <span class="ic">${UI.icon('folder')}</span>
          <span class="grow"><span class="title">${esc(file.name)}</span><span class="meta">${esc(file.path)}</span></span>
        </div>`
      : `<button class="admin-row" type="button" data-file-id="${esc(file.id)}">
          <span class="ic">${UI.icon('file')}</span>
          <span class="grow"><span class="title">${esc(file.name)}</span><span class="meta">${esc(file.path)} · ${UI.fmtBytes(file.size)}</span></span>
          <span class="chev">${UI.icon('right', 15)}</span>
        </button>`).join('')}</div>`;
  }

  function renderChat(host) {
    const chat = state.openChat;
    if (chat.loading) {
      host.innerHTML = loading('Reading chat…');
      return;
    }
    const messages = chat.messages || [];
    host.innerHTML = `<div class="admin-actions" style="margin-bottom:10px">
        <button class="btn ghost sm" type="button" data-back-chat="1">${UI.icon('left', 15)} Back to chats</button>
        <span class="admin-note">${esc(chat.file.name)} · ${esc(chat.file.path)} · ${messages.length} messages</span>
      </div>
      ${messages.length ? `<div class="admin-messages">${messages.map(message => {
        const text = message.text || (message.file && message.file.name ? '[file] ' + message.file.name : '');
        return `<div class="admin-msg">
          <div class="who"><b>${esc(message.authorName || 'Someone')}</b>${message.authorUsername ? '<span>@' + esc(message.authorUsername) + '</span>' : ''}${message.at ? '<span>' + esc(UI.fmtDate(message.at)) + '</span>' : ''}</div>
          <div class="text">${esc(text)}</div>
        </div>`;
      }).join('')}</div>` : loading('No messages in this chat.')}`;
  }

  function renderAdmins() {
    const admins = state.admins;
    main.innerHTML = `<div class="admin-card">
      <div class="admin-card-head"><h2>Admins</h2><div class="grow"></div><span class="badge">${admins.length}</span></div>
      <div class="admin-card-body">
        <div class="admin-admins">${admins.map(item => `<div class="admin-admin">
          ${Cloud.avatar(item.user, 28)}
          <div class="grow">
            <div class="name">${esc(item.user.displayName || item.user.username)}</div>
            <div class="meta">@${esc(item.user.username)}${item.permanent ? ' · always admin' : item.addedAt ? ' · added ' + esc(UI.fmtDate(item.addedAt)) : ''}</div>
          </div>
          ${item.permanent ? '<span class="badge">Owner</span>' : `<button class="btn ghost sm" type="button" data-remove-admin="${esc(item.user.id)}">Remove</button>`}
        </div>`).join('')}</div>
        <div class="admin-actions" style="margin-top:14px">
          <input class="input" id="admin-add-input" placeholder="@username or u_..." autocomplete="off" spellcheck="false">
          <button class="btn primary sm" type="button" id="admin-add">Add admin</button>
        </div>
        <p class="admin-note" style="margin-top:9px">Adding someone gives them this read-only panel. It does not share any files with them.</p>
      </div>
    </div>`;
  }

  function renderPopup() {
    const popup = state.popup;
    main.innerHTML = `<div class="admin-card">
      <div class="admin-card-head"><h2>Popup</h2><div class="grow"></div><span class="admin-popup-status">${popup ? 'Live' : 'Not live'}</span></div>
      <div class="admin-card-body">
        <p class="admin-note">Signed-in users see this once. It does not appear on form filling, share links, sign in or account creation pages.</p>
        <div class="admin-popup-form" style="margin-top:14px">
          <label for="admin-popup-title">Title</label>
          <input class="input" id="admin-popup-title" maxlength="120" value="${esc(popup ? popup.title : '')}">
          <label for="admin-popup-body">Contents</label>
          <textarea id="admin-popup-body" maxlength="6000">${esc(popup ? popup.body : '')}</textarea>
          <div class="admin-actions">
            <button class="btn primary sm" type="button" id="admin-popup-save">${popup ? 'Save changes' : 'Create popup'}</button>
            ${popup ? '<button class="btn outline sm" type="button" id="admin-popup-new">Create new</button><button class="btn ghost sm danger" type="button" id="admin-popup-delete">Delete popup</button>' : ''}
          </div>
          <p class="admin-popup-status">${popup ? `Dismissed by ${state.dismissed} account${state.dismissed === 1 ? '' : 's'}.` : 'No popup is live. Create one to show it on the next signed-in page load.'}</p>
        </div>
      </div>
    </div>`;
  }

  async function loadStatus() {
    state.status = await Cloud.adminStatus();
    render();
  }

  async function saveStatus() {
    const offline = document.getElementById('status-offline').checked;
    const message = document.getElementById('status-message').value.trim();
    const untilInput = document.getElementById('status-until').value;
    if (offline && !untilInput) return UI.toast('Choose an end time for the outage.');
    if (offline && Date.parse(untilInput) <= Date.now()) return UI.toast('Choose an end time in the future.');
    if (offline && !message) return UI.toast('Write a message for the outage page.');
    const button = document.getElementById('status-save');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      state.status = await Cloud.saveStatus(offline, message, untilInput ? new Date(untilInput).toISOString() : '');
      render();
      UI.toast(offline ? 'Outage page is live.' : 'Yoph is back online.');
    } catch (err) {
      button.disabled = false;
      button.textContent = 'Save outage';
      UI.toast(err.message || 'Could not save the outage.');
    }
  }

  async function loadUsers() {
    const data = await Cloud.adminUsers();
    state.users = data.users || [];
    state.loaded = true;
  }

  async function loadAdmins() {
    const data = await Cloud.adminAdmins();
    state.admins = data.admins || [];
  }

  async function loadPopup() {
    const data = await Cloud.adminPopup();
    state.popup = data.popup || null;
    state.dismissed = Number(data.dismissed || 0);
  }

  async function openUser(id) {
    state.selected = id;
    state.openChat = null;
    state.tab = 'files';
    state.files = [];
    state.chats = [];
    state.loadingUser = true;
    render();
    const ticket = ++request;
    try {
      const [files, chats] = await Promise.all([Cloud.adminFiles(id), Cloud.adminChats(id)]);
      if (ticket !== request) return;
      state.files = files.files || [];
      state.chats = chats.chats || [];
    } catch (err) {
      UI.toast(err.message);
    } finally {
      if (ticket === request) {
        state.loadingUser = false;
        render();
      }
    }
  }

  async function openFile(id) {
    try {
      const data = await Cloud.adminFile(id);
      const file = data.file;
      const content = String(data.content || '');
      const image = /^data:image\//i.test(content) && /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.path);
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.innerHTML = `<div class="sheet popup-sheet" role="dialog" aria-modal="true">
        <button class="popup-close" type="button" aria-label="Close">${UI.icon('close', 18)}</button>
        <h2>${esc(file.name)}</h2>
        <p class="admin-note">${esc(file.path)} · ${UI.fmtBytes(file.size)}</p>
        <div class="body" style="margin-top:12px">${image
          ? `<img src="${esc(content)}" alt="" style="max-width:100%;height:auto;display:block;margin:auto">`
          : `<pre class="admin-preview">${esc(content)}</pre>`}</div>
        <div class="actions"><button class="btn ghost" type="button" data-close-preview="1">Close</button></div>
      </div>`;
      document.body.appendChild(scrim);
      const close = () => scrim.remove();
      scrim.querySelector('.popup-close').addEventListener('click', close);
      scrim.querySelector('[data-close-preview]').addEventListener('click', close);
      scrim.addEventListener('click', event => { if (event.target === scrim) close(); });
    } catch (err) {
      UI.toast(err.message);
    }
  }

  async function openChat(id) {
    state.openChat = { loading: true, file: {}, messages: [] };
    render();
    try {
      const data = await Cloud.adminChat(id);
      state.openChat = data;
    } catch (err) {
      state.openChat = null;
      UI.toast(err.message);
    }
    render();
  }

  async function addAdmin() {
    const input = document.getElementById('admin-add-input');
    const value = input ? input.value.trim().replace(/^@/, '') : '';
    if (!value) return;
    try {
      await Cloud.addAdmin(value.startsWith('u_') ? { userId: value } : { username: value });
      if (input) input.value = '';
      await Promise.all([loadAdmins(), loadUsers()]);
      render();
      UI.toast('Admin added');
    } catch (err) {
      UI.toast(err.message);
    }
  }

  async function removeAdmin(id) {
    const ok = await UI.confirm({
      title: 'Remove admin?',
      body: 'They will lose the read-only admin panel. This does not change any files or chats.',
      confirm: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await Cloud.removeAdmin(id);
      await Promise.all([loadAdmins(), loadUsers()]);
      render();
      UI.toast('Admin removed');
    } catch (err) {
      UI.toast(err.message);
    }
  }

  async function savePopup(newPopup) {
    const title = (document.getElementById('admin-popup-title') || {}).value || '';
    const body = (document.getElementById('admin-popup-body') || {}).value || '';
    if (!title.trim()) {
      UI.toast('Give the popup a title.');
      return;
    }
    if (newPopup) {
      const ok = await UI.confirm({
        title: 'Create a new popup?',
        body: 'The current popup will be removed. Everyone will see the new one once.',
        confirm: 'Create new',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await Cloud.savePopup({ title: title.trim(), body, newPopup });
      await loadPopup();
      render();
      UI.toast(newPopup ? 'New popup is live' : 'Popup saved');
    } catch (err) {
      UI.toast(err.message);
    }
  }

  async function deletePopup() {
    const ok = await UI.confirm({
      title: 'Delete popup?',
      body: 'It will stop appearing for everyone.',
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await Cloud.deletePopup();
      await loadPopup();
      render();
      UI.toast('Popup deleted');
    } catch (err) {
      UI.toast(err.message);
    }
  }

  function localInput(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return '';
    const pad = value => String(value).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function renderService() {
    if (!state.status) {
      main.innerHTML = loading('Reading service status…');
      return;
    }
    const status = state.status;
    const until = status.until ? new Date(status.until) : null;
    const expired = status.offline && until && until.getTime() <= Date.now();
    main.innerHTML = `<div class="admin-card">
      <div class="admin-card-head"><h2>Outage page</h2><div class="grow"></div><span class="badge">${status.offline && !expired ? 'Offline' : 'Online'}</span></div>
      <div class="admin-card-body">
        <p class="admin-note">When this is on, every tool page sends people to the outage page. The site comes back by itself at the end time. Admins can still open this page.</p>
        <label class="setting" style="margin-top:12px">
          <span><b>Service is offline</b><small>Show the outage page instead of the tools.</small></span>
          <input class="switch" id="status-offline" type="checkbox"${status.offline ? ' checked' : ''}>
        </label>
        <div class="field">
          <label for="status-message">Message on the outage page</label>
          <textarea class="textarea" id="status-message" rows="4" maxlength="1000" placeholder="Tell people what is happening and when Yoph will be back.">${esc(status.message || '')}</textarea>
        </div>
        <div class="field">
          <label for="status-until">End time</label>
          <input class="input" id="status-until" type="datetime-local" value="${esc(localInput(status.until))}">
        </div>
        ${expired ? '<p class="admin-note">The end time has passed, so the site is back online. Turn the service offline again to set a new end time.</p>' : ''}
        <div class="actions" style="margin-top:14px">
          <button class="btn" id="status-save" type="button">Save outage</button>
        </div>
      </div>
    </div>`;
  }

  function deleteAccount(person) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <h2>Delete @${esc(person.username)}?</h2>
      <p class="admin-note">This removes every file, chat, share and setting for this account. It cannot be undone. Write the message the account holder will see when they try to sign in.</p>
      <div class="field" style="margin-top:14px">
        <label for="admin-delete-message">Message for the account holder</label>
        <textarea id="admin-delete-message" maxlength="500" rows="4" placeholder="Explain why this account was removed."></textarea>
      </div>
      <div class="actions">
        <button class="btn ghost" type="button" data-close="1">Cancel</button>
        <button class="btn danger" type="button" data-confirm="1" disabled>Delete in 3…</button>
      </div>
    </div>`;
    document.body.appendChild(scrim);
    const message = scrim.querySelector('#admin-delete-message');
    const confirm = scrim.querySelector('[data-confirm]');
    let left = 3;
    let ready = false;
    const timer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        ready = true;
        clearInterval(timer);
        confirm.disabled = !message.value.trim();
        confirm.textContent = 'Delete account';
      } else {
        confirm.textContent = 'Delete in ' + left + '…';
      }
    }, 1000);
    const close = () => { clearInterval(timer); scrim.remove(); };
    message.addEventListener('input', () => {
      if (ready) confirm.disabled = !message.value.trim();
    });
    scrim.addEventListener('click', event => {
      if (event.target === scrim || event.target.closest('[data-close]')) close();
    });
    confirm.addEventListener('click', async () => {
      const text = message.value.trim();
      if (!ready || !text) return;
      confirm.disabled = true;
      confirm.textContent = 'Deleting…';
      try {
        await Cloud.adminDeleteAccount(person.id, text);
        close();
        state.selected = '';
        state.openChat = null;
        await loadUsers();
        render();
        UI.toast('Account deleted.');
      } catch (err) {
        confirm.disabled = false;
        confirm.textContent = 'Delete account';
        UI.toast(err.message || 'That account could not be deleted.');
      }
    });
    message.focus();
  }

  function setView(view) {
    state.view = view;
    if (view === 'accounts') {
      render();
    } else if (view === 'admins') {
      render();
    } else {
      render();
    }
  }

  document.querySelectorAll('#admin-nav [data-view]').forEach(button => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  search.addEventListener('input', renderUserList);
  document.addEventListener('change', event => {
    if (event.target.id !== 'status-offline' || !event.target.checked) return;
    const until = document.getElementById('status-until');
    if (until && !until.value) {
      const date = new Date(Date.now() + 60 * 60 * 1000);
      const pad = value => String(value).padStart(2, '0');
      until.value = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
        + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    }
  });

  document.addEventListener('click', event => {
    const user = event.target.closest('[data-user-id]');
    if (user) return openUser(user.dataset.userId);
    const tab = event.target.closest('[data-account-tab]');
    if (tab) {
      state.tab = tab.dataset.accountTab;
      state.openChat = null;
      render();
      return;
    }
    const file = event.target.closest('[data-file-id]');
    if (file) return openFile(file.dataset.fileId);
    const chat = event.target.closest('[data-chat-id]');
    if (chat) return openChat(chat.dataset.chatId);
    if (event.target.closest('[data-back-chat]')) {
      state.openChat = null;
      render();
      return;
    }
    if (event.target.closest('[data-refresh-user]')) {
      return openUser(state.selected);
    }
    const del = event.target.closest('[data-delete-account]');
    if (del) {
      const entry = userEntry(del.dataset.deleteAccount);
      if (entry) deleteAccount(entry.user);
      return;
    }
    const remove = event.target.closest('[data-remove-admin]');
    if (remove) return removeAdmin(remove.dataset.removeAdmin);
    if (event.target.closest('#admin-add')) return addAdmin();
    if (event.target.closest('#admin-popup-save')) return savePopup(false);
    if (event.target.closest('#admin-popup-new')) return savePopup(true);
    if (event.target.closest('#admin-popup-delete')) return deletePopup();
    if (event.target.closest('#status-save')) return saveStatus();
  });

  UI.boot({ active: 'admin' }).then(async booted => {
    if (!booted) return;
    if (!UI.isAdmin()) {
      location.replace('index.html');
      return;
    }
    document.getElementById('admin-user').textContent = '@' + Cloud.user.username;
    try {
      await Promise.all([loadUsers(), loadAdmins(), loadPopup(), loadStatus()]);
    } catch (err) {
      UI.toast(err.message);
    }
    render();
  });
})();
