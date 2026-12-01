/* Landing page for a share link: /share.html?t=<token>. */
(() => {
  const params = new URLSearchParams(location.search);
  const token = params.get('t') || '';
  const title = document.getElementById('share-title');
  const lead = document.getElementById('share-lead');
  const error = document.getElementById('share-error');
  const go = document.getElementById('share-go');

  const EXT = { yophdoc: 'word-editor.html?doc=', yophpaint: 'paint-canvas.html?doc=',
    yophchat: 'ai.html?chat=', ics: 'calendar.html', yophcal: 'calendar.html', yophtime: 'timeline.html' };

  function openUrl(file, path) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const base = EXT[ext];
    if (!base) return 'files.html';
    if (!base.includes('=')) return base;
    return base + encodeURIComponent(path);
  }

  function fail(message) {
    error.textContent = message;
    error.classList.add('on');
    title.textContent = 'That link does not work';
    lead.textContent = 'Ask the owner for a new one.';
  }

  (async () => {
    if (!token) return fail('The link is missing its token.');
    let peek;
    try {
      peek = await Cloud.peekShare(token);
    } catch (err) {
      return fail(err.message);
    }

    title.textContent = peek.file.name;
    lead.innerHTML = `${peek.mode === 'edit' ? 'You can edit this' : 'You can read this'} ${peek.file.type === 'folder' ? 'folder' : 'file'}.`
      + ` Shared by ${Cloud.avatar(peek.owner, 20)} ${Cloud.nameOf(peek.owner)}.`;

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
      go.disabled = true;
      go.textContent = 'Adding…';
      try {
        const added = await Cloud.acceptShare(token);
        const list = await Cloud.call('files.list');
        const file = (list.files || []).find(entry => entry.id === added.fileId);
        location.replace(file ? openUrl(file, file.path) : 'files.html');
      } catch (err) {
        go.disabled = false;
        go.textContent = 'Try again';
        error.textContent = err.message;
        error.classList.add('on');
      }
    });
  })();
})();
