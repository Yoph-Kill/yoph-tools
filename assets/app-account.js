/* The Account section of Settings: who you are, and the two popups that keep
 * the page itself text only. */
const AccountSection = (() => {
  let nameDirty = false;

  const COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
    '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

  const row = ({ keys, label, desc, control }) => `<div class="set-row" data-search="${keys}">
      <div class="set-text"><div class="set-label">${label}</div>${desc ? `<div class="set-desc">${desc}</div>` : ''}</div>
      <div class="set-control">${control}</div>
    </div>`;

  function popup({ title, body, confirm, danger }) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <h2>${UI.esc(title)}</h2>
      <div class="body">${body}</div>
      <div class="actions">
        <button class="btn ghost" data-close="1">Cancel</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-ok="1">${UI.esc(confirm || 'Save')}</button>
      </div>
    </div>`;
    document.body.appendChild(scrim);
    const close = () => scrim.remove();
    scrim.addEventListener('click', event => {
      if (event.target === scrim || event.target.closest('[data-close]')) close();
    });
    return { root: scrim, body: scrim.querySelector('.body'), ok: scrim.querySelector('[data-ok]'), close };
  }

  function html() {
    const me = Cloud.user || { displayName: '', username: '', avatar: {} };
    return `<section class="card" id="s-account" data-section="account">
      <h2>Account</h2>
      <div class="section-desc">Signed in as <b>${UI.esc(me.displayName || me.username)}</b> (@${UI.esc(me.username || '')}). Files and settings follow this account.</div>
      ${row({
        keys: 'display name nickname account profile',
        label: 'Display name',
        desc: 'How other people see you in shares and chats.',
        control: `<input class="input" id="acc-name" value="${UI.esc(me.displayName || '')}" maxlength="40">`,
      })}
      ${row({
        keys: 'account icon avatar colour color emoji face picture',
        label: 'Account icon',
        desc: 'A colour and character, or a square photo shown next to your name.',
        control: `<span class="acc-icon-preview">${Cloud.avatar(me, 26)}</span><button class="btn outline sm" id="acc-icon" type="button">Change</button>`,
      })}
      ${row({
        keys: 'password username change security delete account',
        label: 'Username, password and deletion',
        desc: 'Both need your current password, so they open in their own window.',
        control: '<button class="btn outline sm" id="acc-security" type="button">Manage</button>',
      })}
      ${row({
        keys: 'sign out log out account device',
        label: 'Sign out',
        desc: 'Ends the session on this device. Your files stay in your account.',
        control: '<button class="btn outline sm" id="acc-signout" type="button">Sign out</button>',
      })}
    </section>`;
  }

  function iconPopup() {
    const me = Cloud.user;
    let picked = (me.avatar && me.avatar.color) || COLORS[0];
    let photo = (me.avatar && me.avatar.image) || '';
    let usePhoto = Boolean(photo);
    const preview = person => `<span class="acc-icon-big">${Cloud.avatar(person, 64)}</span>`;
    const box = popup({
      title: 'Account icon',
      confirm: 'Save icon',
      body: `<div class="acc-icon-pop">
          <div id="icon-preview">${preview(me)}</div>
          <div class="avatar-pick" id="icon-colors">${COLORS.map(c => `<button type="button" data-colour="${c}" class="${c === picked ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
          <label class="hint" for="icon-emoji">Emoji or letter</label>
          <input class="input emoji-pick" id="icon-emoji" maxlength="4" value="${UI.esc((me.avatar && me.avatar.emoji) || '🙂')}">
          <div class="icon-photo">
            <div class="icon-photo-row">
              <span class="set-label">Use a photo</span>
              <button class="switch${usePhoto ? ' on' : ''}" id="icon-photo-toggle" type="button" role="switch" aria-checked="${usePhoto}" aria-label="Use a photo"><span></span></button>
            </div>
            <div class="icon-photo-tools" id="icon-photo-tools"${usePhoto ? '' : ' hidden'}>
              <button class="btn outline sm" id="icon-photo-upload" type="button">Upload image</button>
              <button class="btn ghost sm" id="icon-photo-remove" type="button">Remove</button>
              <div class="hint">Cropped square, converted to WebP and compressed.</div>
            </div>
            <input type="file" id="icon-photo-file" accept="image/*" hidden>
          </div>
        </div>`,
    });
    const emoji = box.body.querySelector('#icon-emoji');
    const toggle = box.body.querySelector('#icon-photo-toggle');
    const tools = box.body.querySelector('#icon-photo-tools');
    const upload = box.body.querySelector('#icon-photo-upload');
    const file = box.body.querySelector('#icon-photo-file');
    const paint = () => {
      const image = usePhoto ? photo : '';
      box.body.querySelector('#icon-preview').innerHTML = preview({
        avatar: { color: picked, emoji: emoji.value || '🙂', image },
      });
    };
    const setPhoto = on => {
      usePhoto = on;
      toggle.classList.toggle('on', usePhoto);
      toggle.setAttribute('aria-checked', String(usePhoto));
      tools.hidden = !usePhoto;
      paint();
    };
    box.body.querySelector('#icon-colors').addEventListener('click', event => {
      const button = event.target.closest('[data-colour]');
      if (!button) return;
      picked = button.dataset.colour;
      box.body.querySelectorAll('#icon-colors button').forEach(b => b.classList.toggle('on', b === button));
      paint();
    });
    emoji.addEventListener('input', paint);
    toggle.addEventListener('click', () => setPhoto(!usePhoto));
    upload.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const pickedFile = file.files && file.files[0];
      if (!pickedFile) return;
      upload.disabled = true;
      upload.textContent = 'Preparing…';
      const done = UI.busy('Uploading image…');
      try {
        const prepared = await ImageTools.profile(pickedFile);
        photo = prepared.content;
        setPhoto(true);
      } catch (err) {
        UI.toast(err.message || 'That image could not be used.');
      } finally {
        done();
        upload.disabled = false;
        upload.textContent = 'Upload image';
        file.value = '';
      }
    });
    box.body.querySelector('#icon-photo-remove').addEventListener('click', () => {
      photo = '';
      setPhoto(false);
    });
    box.ok.addEventListener('click', async () => {
      if (usePhoto && !photo) return UI.toast('Upload a photo first.');
      box.ok.disabled = true;
      const done = usePhoto ? UI.busy('Uploading image…') : null;
      try {
        const avatarImage = usePhoto
          ? (/^data:image\//i.test(photo) ? await ImageTools.storeProfile(photo, 'account-' + (Cloud.user && Cloud.user.username || 'me')) : photo)
          : '';
        await Cloud.updateAccount({
          avatarColor: picked,
          avatarEmoji: emoji.value || '🙂',
          avatarImage,
        });
        if (done) done();
        UI.toast('Icon saved.');
        box.close();
        location.reload();
      } catch (err) {
        if (done) done();
        UI.toast(err.message);
        box.ok.disabled = false;
      }
    });
  }

  function securityPopup() {
    const me = Cloud.user;
    const box = popup({
      title: 'Account security',
      confirm: 'Save changes',
      body: `<div class="field"><label for="sec-username">Username</label>
          <input class="input" id="sec-username" value="${UI.esc(me.username)}" autocapitalize="none" spellcheck="false"></div>
        <div class="field"><label for="sec-new">New password</label>
          <input class="input" id="sec-new" type="password" placeholder="Leave empty to keep it" autocomplete="new-password"></div>
        <div class="field"><label for="sec-current">Current password</label>
          <input class="input" id="sec-current" type="password" autocomplete="current-password"></div>
        <div class="danger-zone">
          <div><b>Delete this account</b><div class="hint">Deletes your files, drawings, chats and shares.</div></div>
          <button class="btn danger-soft sm" id="sec-delete" type="button">Delete…</button>
        </div>`,
    });
    box.ok.addEventListener('click', async () => {
      const currentPassword = box.body.querySelector('#sec-current').value;
      const password = box.body.querySelector('#sec-new').value;
      const username = box.body.querySelector('#sec-username').value.trim();
      if (!currentPassword) return UI.toast('Enter your current password.');
      if (username.toLowerCase() === 'yophai' && username.toLowerCase() !== me.username) {
        return UI.toast('That username is reserved for Yoph AI.');
      }
      box.ok.disabled = true;
      try {
        await Cloud.updateCredentials({ currentPassword, username, password });
        UI.toast('Account updated.');
        box.close();
        location.reload();
      } catch (err) {
        UI.toast(err.message);
        box.ok.disabled = false;
      }
    });
    box.body.querySelector('#sec-delete').addEventListener('click', () => {
      const confirmBox = popup({
        title: 'Delete this account?',
        confirm: 'Delete account',
        danger: true,
        body: `<p>Every file, drawing, chat and share you made will be deleted. This cannot be undone.</p>
          <div class="field"><label for="del-pass">Password</label>
            <input class="input" id="del-pass" type="password" autocomplete="current-password"></div>`,
      });
      confirmBox.ok.addEventListener('click', async () => {
        const password = confirmBox.body.querySelector('#del-pass').value;
        if (!password) return UI.toast('Enter your password.');
        confirmBox.ok.disabled = true;
        try {
          await Cloud.deleteAccount(password);
          Cloud.clearCache();
          localStorage.removeItem('yoph.token');
          localStorage.removeItem('yoph.user');
          location.replace('signup.html');
        } catch (err) {
          UI.toast(err.message);
          confirmBox.ok.disabled = false;
        }
      });
    });
  }

  function wire() {
    const name = document.getElementById('acc-name');
    if (!name) return;
    name.addEventListener('input', () => {
      const next = name.value.trim();
      nameDirty = Boolean(next) && next !== ((Cloud.user && Cloud.user.displayName) || '');
      document.dispatchEvent(new CustomEvent('prefs-change', { detail: { key: 'displayName' } }));
    });
    document.getElementById('acc-icon').addEventListener('click', iconPopup);
    document.getElementById('acc-security').addEventListener('click', securityPopup);
    document.getElementById('acc-signout').addEventListener('click', () => Cloud.signOut());
  }

  /** Called by the one Save button at the bottom of Settings. */
  async function save() {
    const input = document.getElementById('acc-name');
    if (!input) return;
    const name = input.value.trim();
    if (name && name !== (Cloud.user.displayName || '')) {
      await Cloud.updateAccount({ displayName: name });
    }
    nameDirty = false;
    document.dispatchEvent(new CustomEvent('prefs-change', { detail: { key: 'displayName' } }));
  }

  /** Unsaved changes this section is holding. */
  function pending() { return nameDirty ? 1 : 0; }

  return { html, wire, save, pending };
})();
