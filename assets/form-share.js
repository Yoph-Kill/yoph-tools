/* The two links a form has: one to fill it, one to share the file itself. */
const FormShare = (() => {
  const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  function fillUrl(token) {
    return base() + 'form.html?t=' + encodeURIComponent(token);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (_) {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      try { document.execCommand('copy'); } catch (_) {}
      input.remove();
      return false;
    }
  }

  function sheet(html) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(scrim);
    const close = () => scrim.remove();
    scrim.addEventListener('click', event => {
      if (event.target === scrim || event.target.closest('[data-close]')) close();
    });
    return { root: scrim, close };
  }

  async function open(path, form) {
    const meta = VFS.meta(path);
    if (!meta || !meta.id) return UI.toast('Save the form before sharing it.');
    const owner = !meta.access || meta.access === 'owner';
    let link = '';
    if (owner) {
      try {
        const data = await Cloud.call('forms.link', { fileId: meta.id });
        link = fillUrl(data.token);
      } catch (err) { UI.toast(err.message); }
    }
    const box = sheet(`<h2>Share “${UI.esc(form.title)}”</h2>
      <p class="section-desc">A fill link lets anyone complete this form. It never shows the responses.</p>
      ${link
        ? `<div class="share-link"><input class="input" readonly value="${UI.esc(link)}" aria-label="Form fill link"><button class="btn sm" data-copy="1" type="button">Copy</button></div>`
        : `<p class="section-desc">${owner ? 'A fill link could not be made.' : 'Only the owner can make a fill link.'}</p>`}
      <h3 class="form-share-head">File sharing</h3>
      <p class="section-desc">A normal file share lets the recipient view the form and its responses, or edit the form.</p>
      <div class="actions"><button class="btn outline" data-file="1" type="button">File sharing</button><button class="btn ghost" data-close="1" type="button">Done</button></div>`);
    box.root.querySelector('[data-copy]')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      const ok = await copy(link);
      button.textContent = ok ? 'Copied' : 'Select and copy';
      if (!ok) box.root.querySelector('input')?.select();
    });
    box.root.querySelector('[data-file]')?.addEventListener('click', () => {
      box.close();
      if (typeof Share !== 'undefined') Share.open(path);
      else UI.toast('File sharing is not available on this page.');
    });
  }

  return { open, fillUrl };
})();
