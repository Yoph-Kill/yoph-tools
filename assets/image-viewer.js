/* Full-screen picture viewer. The close button is the only control: wheel
 * or trackpad scroll zooms around the pointer, one finger or the mouse drags,
 * and two fingers pinch on a phone. */
const ImageViewer = (() => {
  let viewer = null;
  let image = null;
  let scale = 1;
  let x = 0;
  let y = 0;
  let drag = null;
  let pinch = null;
  const pointers = new Map();

  function paint() {
    if (image) image.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')';
  }

  function close() {
    if (!viewer) return;
    viewer.remove();
    viewer = null;
    image = null;
    pointers.clear();
    drag = null;
    pinch = null;
    document.removeEventListener('keydown', onKey);
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  function zoomAt(next, clientX, clientY) {
    if (!viewer || !image) return;
    const rect = viewer.getBoundingClientRect();
    const px = clientX - rect.left - rect.width / 2;
    const py = clientY - rect.top - rect.height / 2;
    const target = Math.max(0.25, Math.min(8, next));
    const ratio = target / scale;
    x = px - (px - x) * ratio;
    y = py - (py - y) * ratio;
    scale = target;
    paint();
  }

  function open(src, name) {
    if (!src) return;
    close();
    viewer = document.createElement('div');
    viewer.className = 'image-viewer';
    viewer.innerHTML = '<div class="image-viewer-stage"><img alt="' + UI.esc(name || 'Image') + '" src="' + UI.esc(src) + '"></div>'
      + '<button class="image-viewer-close" type="button" aria-label="Close image">' + UI.icon('close', 22) + '</button>';
    document.body.appendChild(viewer);
    image = viewer.querySelector('img');
    scale = 1;
    x = 0;
    y = 0;
    paint();

    viewer.addEventListener('click', event => {
      if (event.target === viewer || event.target.closest('.image-viewer-close')) close();
    });
    viewer.addEventListener('wheel', event => {
      event.preventDefault();
      zoomAt(scale * (event.deltaY < 0 ? 1.12 : 0.89), event.clientX, event.clientY);
    }, { passive: false });
    viewer.addEventListener('dblclick', event => {
      if (event.target.closest('.image-viewer-close')) return;
      scale = 1; x = 0; y = 0; paint();
    });

    image.addEventListener('pointerdown', event => {
      image.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale };
        drag = null;
      } else if (pointers.size === 1) {
        drag = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
      }
    });
    image.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch.distance > 0) zoomAt(pinch.scale * (distance / pinch.distance), (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (!drag || drag.id !== event.pointerId) return;
      x = event.clientX - drag.x;
      y = event.clientY - drag.y;
      paint();
    });
    const lift = event => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      if (drag && drag.id === event.pointerId) drag = null;
    };
    image.addEventListener('pointerup', lift);
    image.addEventListener('pointercancel', lift);
    image.addEventListener('lostpointercapture', lift);
    document.addEventListener('keydown', onKey);
  }

  return { open, close };
})();
