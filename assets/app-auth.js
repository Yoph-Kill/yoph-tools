/* Sign in and create account. One file for both pages, chosen by body[data-auth]. */
(() => {
  const mode = document.body.dataset.auth;
  const form = document.getElementById('auth-form');
  const error = document.getElementById('auth-error');
  const submit = document.getElementById('submit');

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

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) return fail('Fill in your username and password.');
    if (password.length < 8) return fail('Passwords need at least 8 characters.');
    if (mode === 'signup' && username.toLowerCase() === 'yophai') return fail('That username is reserved for Yoph AI.');

    busy(mode === 'signup' ? 'Creating…' : 'Signing in…');
    try {
      if (mode === 'signup') {
        const confirm = document.getElementById('confirm').value;
        if (password !== confirm) return fail('Those passwords do not match.');
        const displayName = document.getElementById('displayName').value.trim();
        /* The server picks the colour and the initial. */
        await Cloud.signUp({ username, password, displayName });
      } else {
        await Cloud.signIn(username, password);
      }
      location.replace(Cloud.nextUrl());
    } catch (err) {
      fail(err.message || 'That did not work. Try again.');
    }
  });
})();
