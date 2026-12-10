/* Landing page for a share link: /share.html?t=<token>.
 *
 * Signed in, opening the link adds the file to your account and takes you
 * straight into the app that owns it. Signed out, it offers the sign-in page
 * and comes back here afterwards.
 */
(() => {
  const params = new URLSearchParams(location.search);
  const token = params.get('t') || '';
  const title = document.getElementById('share-title');
  const lead = document.getElementById('share-lead');
  const error = document.getElementById('share-error');
  const go = document.getElementById('share-go');

  const esc = text => String(text == null ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const EXT = {
    yophdoc: 'word-editor.html?doc=',
    md: 'word-editor.html?doc=',
    txt: 'text-editor.html?file=',
    yophpaint: 'paint-canvas.html?doc=',
    yophchat: 'ai.html?chat=',
    yophform: 'form-responses.html?file=',
    ics: 'calendar.html',
    yophcal: 'calendar.html',
    yophtime: 'timeline.html',
  };

  function openUrl(file, mode) {
    const ext = (String(file.name).split('.').pop() || '').toLowerCase();
    if (ext === 'yophform') {
      const base = mode === 'edit' ? 'form-editor.html?file=' : 'form-responses.html?file=';
      return base + encodeURIComponent(file.path);
    }
    const base = EXT[ext];
    if (!base) return 'files.html';
    if (!base.includes('=')) return base;
    return base + encodeURIComponent(file.path);
  }

  function fail(message) {
    error.textContent = message;
    error.classList.add('on');
    title.textContent = 'That link does not work';
    lead.textContent = 'Ask the owner for a new one.';
  }

  function busyButton(text) {
    go.hidden = false;
    go.disabled = true;
    go.textContent = text;
  }

  /* Adding is idempotent on the server, so opening the link twice is safe. */
  async function addAndOpen() {
    busyButton('Adding…');
    const added = await Cloud.acceptShare(token);
    const list = await Cloud.call('files.list');
    const file = (list.files || []).find(entry => entry.id === added.fileId);
    if (!file) throw new Error('The file was added but has not appeared yet. Try again.');
    location.replace(openUrl(file, added.mode));
  }

  (async () => {
    if (await Cloud.checkStatus()) return;
    if (!token) return fail('The link is missing its token.');
    let peek;
    try {
      peek = await Cloud.peekShare(token);
    } catch (err) {
      return fail(err.message);
    }

    title.textContent = peek.file.name;
    /* The owner's display name is theirs to set, so it is text here, never
       markup: a share link is opened by people who trust the page. */
    lead.innerHTML = `${peek.mode === 'edit' ? 'You can edit this' : 'You can read this'} ${peek.file.type === 'folder' ? 'folder' : 'file'}.`
      + ` Shared by ${Cloud.avatar(peek.owner, 20)} ${esc(Cloud.nameOf(peek.owner))}.`;

    if (!Cloud.signedIn) {
      go.textContent = 'Sign in to open it';
      go.hidden = false;
      go.addEventListener('click', () => {
        location.href = 'signin.html?next=' + encodeURIComponent('share.html?t=' + token);
      });
      return;
    }

    go.textContent = 'Add to my files and open';
    go.hidden = false;
    go.addEventListener('click', async () => {
      try { await addAndOpen(); }
      catch (err) {
        go.disabled = false;
        go.textContent = 'Try again';
        error.textContent = err.message;
        error.classList.add('on');
      }
    });

    /* Signed in, the link is enough: no second click to get the file. */
    try { await addAndOpen(); }
    catch (err) {
      go.disabled = false;
      go.textContent = 'Try again';
      error.textContent = err.message;
      error.classList.add('on');
    }
  })();
})();
