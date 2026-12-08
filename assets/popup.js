/* The one-off message an admin can publish after a user signs in. */
(() => {
  if (window.__yophPopup) return;
  window.__yophPopup = true;
  let showing = false;

  function show(popup) {
    if (showing || !popup || !popup.title) return;
    showing = true;
    try { sessionStorage.setItem('yoph.popup.seen', popup.id); } catch (_) { /* private mode */ }
    const scrim = document.createElement('div');
    scrim.className = 'scrim popup-scrim';
    scrim.innerHTML = `<div class="sheet popup-sheet" role="dialog" aria-modal="true" aria-labelledby="popup-title">
      <button class="popup-close" type="button" aria-label="Close">${UI.icon('close', 18)}</button>
      <h2 id="popup-title"></h2>
      <div class="popup-body"></div>
      <div class="actions"><button class="btn primary popup-ok" type="button">Close</button></div>
    </div>`;
    scrim.querySelector('#popup-title').textContent = popup.title;
    scrim.querySelector('.popup-body').textContent = popup.body || '';
    document.body.appendChild(scrim);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      scrim.remove();
      document.removeEventListener('keydown', onKey);
      if (typeof Cloud !== 'undefined' && Cloud.dismissPopup) {
        Cloud.dismissPopup(popup.id).catch(() => {});
      }
    };
    const onKey = event => { if (event.key === 'Escape') close(); };
    scrim.querySelector('.popup-close').addEventListener('click', close);
    scrim.querySelector('.popup-ok').addEventListener('click', close);
    scrim.addEventListener('click', event => { if (event.target === scrim) close(); });
    document.addEventListener('keydown', onKey);
    setTimeout(() => scrim.querySelector('.popup-close').focus(), 30);
  }

  async function check() {
    if (typeof Cloud === 'undefined' || typeof UI === 'undefined') return;
    try {
      if (Cloud.booted) await Cloud.booted;
      if (!Cloud.signedIn) return;
      const data = await Cloud.currentPopup();
      if (!data || !data.popup) return;
      let seen = '';
      try { seen = sessionStorage.getItem('yoph.popup.seen') || ''; } catch (_) { /* private mode */ }
      if (seen !== String(data.popup.id)) show(data.popup);
    } catch (_) { /* a popup must never stop the page from working */ }
  }

  setTimeout(check, 500);
})();
