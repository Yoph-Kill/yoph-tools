/* The Account section of Settings: who you are, how you look, and the exits. */
const AccountSection = (() => {
  const COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
    '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

  const row = ({ keys, label, desc, control, stack }) => `<div class="set-row" data-search="${keys}">
      <div class="set-text"><div class="set-label">${label}</div>${desc ? `<div class="set-desc">${desc}</div>` : ''}</div>
      <div class="set-control${stack ? ' stack' : ''}">${control}</div>
    </div>`;

  function html() {
    const me = Cloud.user || { displayName: '', username: '', avatar: {} };
    const colour = (me.avatar && me.avatar.color) || COLORS[0];
    return `<section class="card" id="s-account" data-section="account">
      <h2>Account</h2>
      <div class="section-desc">Signed in as <b>${UI.esc(me.displayName || me.username)}</b> (@${UI.esc(me.username || '')}). Your files and settings follow this account to every device.</div>
      ${row({
        keys: 'account icon avatar colour color emoji face picture',
        label: 'Account icon',
        desc: 'Shown next to your name everywhere, and on its own where space is tight.',
        stack: true,
        control: `<div style="display:flex;align-items:center;gap:14px">
            <span id="acc-avatar">${Cloud.avatar(me, 40)}</span>
            <div style="display:flex;flex-direction:column;gap:8px">
              <div class="avatar-pick" id="acc-colors">${COLORS.map(c => `<button type="button" data-colour="${c}" class="${c === colour ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
              <input class="input emoji-pick" id="acc-emoji" maxlength="4" value="${UI.esc((me.avatar && me.avatar.emoji) || '🙂')}" aria-label="Emoji">
            </div>
          </div>`,
      })}
      ${row({
        keys: 'display name nickname account profile',
        label: 'Display name',
        desc: 'How other people see you in shares and chats.',
        control: `<input class="input" id="acc-name" value="${UI.esc(me.displayName || '')}" maxlength="40">`,
      })}
      ${row({ keys: 'account avatar display name save', label: 'Save changes', desc: '', control: '<button class="btn primary sm" id="acc-save">Save</button>' })}
      ${row({
        keys: 'username change account login',
        label: 'Username',
        desc: 'Changing it does not affect anything already shared with you.',
        control: `<input class="input" id="acc-username" value="${UI.esc(me.username || '')}" autocapitalize="none" spellcheck="false">`,
      })}
      ${row({
        keys: 'password change account security',
        label: 'Password',
        desc: 'At least 8 characters. Other devices are signed out when it changes.',
        stack: true,
        control: `<div style="display:flex;gap:8px;flex-wrap:wrap">
            <input class="input" id="acc-current" type="password" placeholder="Current password" autocomplete="current-password">
            <input class="input" id="acc-new" type="password" placeholder="New password" autocomplete="new-password">
            <button class="btn sm" id="acc-credentials">Update</button>
          </div>`,
      })}
      ${row({
        keys: 'sign out log out account device',
        label: 'Sign out',
        desc: 'Ends the session on this device. Your files stay in your account.',
        control: '<button class="btn sm" id="acc-signout">Sign out</button>',
      })}
      ${row({
        keys: 'delete account remove close erase',
        label: 'Delete account',
        desc: 'Deletes your account, your files and every share you created. This cannot be undone.',
        stack: true,
        control: `<div style="display:flex;gap:8px;flex-wrap:wrap">
            <input class="input" id="acc-delete-pass" type="password" placeholder="Password to confirm">
            <button class="btn danger-soft sm" id="acc-delete">Delete account</button>
          </div>`,
      })}
    </section>`;
  }

  function wire() {
    if (!document.getElementById('acc-save')) return;
    let picked = (Cloud.user.avatar && Cloud.user.avatar.color) || COLORS[0];

    document.getElementById('acc-colors').addEventListener('click', event => {
      const button = event.target.closest('[data-colour]');
      if (!button) return;
      picked = button.dataset.colour;
      document.querySelectorAll('#acc-colors button').forEach(b => b.classList.toggle('on', b === button));
      document.getElementById('acc-avatar').innerHTML = Cloud.avatar({ avatar: { color: picked, emoji: document.getElementById('acc-emoji').value || '🙂' } }, 40);
    });
    document.getElementById('acc-emoji').addEventListener('input', event => {
      document.getElementById('acc-avatar').innerHTML = Cloud.avatar({ avatar: { color: picked, emoji: event.target.value || '🙂' } }, 40);
    });

    document.getElementById('acc-save').addEventListener('click', async event => {
      event.target.disabled = true;
      try {
        await Cloud.updateAccount({
          displayName: document.getElementById('acc-name').value,
          avatarColor: picked,
          avatarEmoji: document.getElementById('acc-emoji').value || '🙂',
        });
        UI.toast('Account saved.');
        location.reload();
      } catch (err) {
        UI.toast(err.message);
        event.target.disabled = false;
      }
    });

    document.getElementById('acc-credentials').addEventListener('click', async event => {
      const currentPassword = document.getElementById('acc-current').value;
      const password = document.getElementById('acc-new').value;
      const username = document.getElementById('acc-username').value.trim();
      if (!currentPassword) return UI.toast('Enter your current password.');
      event.target.disabled = true;
      try {
        await Cloud.updateCredentials({ currentPassword, username, password });
        UI.toast('Account updated.');
        location.reload();
      } catch (err) {
        UI.toast(err.message);
        event.target.disabled = false;
      }
    });

    document.getElementById('acc-signout').addEventListener('click', () => Cloud.signOut());

    document.getElementById('acc-delete').addEventListener('click', async () => {
      const password = document.getElementById('acc-delete-pass').value;
      if (!password) return UI.toast('Enter your password to delete the account.');
      const ok = await UI.confirm({
        title: 'Delete this account?',
        body: 'Every file, drawing, chat and share you made will be deleted. This cannot be undone.',
        confirm: 'Delete account',
        danger: true,
      });
      if (!ok) return;
      try {
        await Cloud.deleteAccount(password);
        localStorage.removeItem('yoph.token');
        localStorage.removeItem('yoph.user');
        location.replace('signup.html');
      } catch (err) { UI.toast(err.message); }
    });
  }

  return { html, wire };
})();
