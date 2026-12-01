/* Sign in and create account. One file for both pages, chosen by body[data-auth]. */
(() => {
  const mode = document.body.dataset.auth;
  const form = document.getElementById('auth-form');
  const error = document.getElementById('auth-error');
  const submit = document.getElementById('submit');
  const COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
    '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

  let picked = COLORS[0];

  function fail(message) {
    error.textContent = message;
    error.classList.add('on');
    submit.disabled = false;
    submit.textContent = mode === 'signup' ? 'Create account' : 'Sign in';
  }

  function busy(label) {
    error.classList.remove('on');
    submit.disabled = true;
    submit.textContent = label;
  }

  if (mode === 'signup') {
    const host = document.getElementById('avatar-colors');
    host.innerHTML = COLORS.map((colour, i) =>
      `<button type="button" data-colour="${colour}" class="${i === 0 ? 'on' : ''}" style="background:${colour}" aria-label="${colour}"></button>`).join('');
    host.addEventListener('click', event => {
      const button = event.target.closest('[data-colour]');
      if (!button) return;
      picked = button.dataset.colour;
      host.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === button));
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) return fail('Fill in your username and password.');
    if (password.length < 8) return fail('Passwords need at least 8 characters.');

    busy(mode === 'signup' ? 'Creating…' : 'Signing in…');
    try {
      if (mode === 'signup') {
        const confirm = document.getElementById('confirm').value;
        if (password !== confirm) return fail('Those passwords do not match.');
        const displayName = document.getElementById('displayName').value.trim();
        const avatarEmoji = document.getElementById('avatarEmoji').value.trim() || '🙂';
        await Cloud.signUp({ username, password, displayName, avatarColor: picked, avatarEmoji });
      } else {
        await Cloud.signIn(username, password);
      }
      location.replace(Cloud.nextUrl());
    } catch (err) {
      fail(err.message || 'That did not work. Try again.');
    }
  });
})();
