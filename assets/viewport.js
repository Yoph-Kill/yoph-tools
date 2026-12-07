/* Phones shrink the visual viewport for the keyboard and sometimes for the
   browser's bottom toolbar, while the layout viewport can stay full height.
   Full-height apps and fixed footers read --app-height and --keyboard-inset so
   composers, save bars and sheets stay above both. Desktop is untouched. */
(() => {
  const PHONE = matchMedia('(max-width: 980px)');
  let frame = 0;

  function sync() {
    const root = document.documentElement;
    if (!PHONE.matches) {
      root.style.removeProperty('--app-height');
      root.style.removeProperty('--keyboard-inset');
      root.classList.remove('keyboard-open');
      return;
    }
    const vv = window.visualViewport;
    const layout = window.innerHeight;
    const zoomed = vv && vv.scale !== 1;
    const height = vv && !zoomed ? vv.height : layout;
    const keyboard = vv && !zoomed ? Math.max(0, layout - vv.height - vv.offsetTop) : 0;
    root.style.setProperty('--app-height', Math.round(height) + 'px');
    root.style.setProperty('--keyboard-inset', Math.round(keyboard) + 'px');
    root.classList.toggle('keyboard-open', keyboard > 80);
  }

  function queue() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  }

  sync();
  window.addEventListener('resize', queue);
  window.addEventListener('orientationchange', () => setTimeout(sync, 80));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', queue);
    window.visualViewport.addEventListener('scroll', queue);
  }
  PHONE.addEventListener('change', sync);
})();
