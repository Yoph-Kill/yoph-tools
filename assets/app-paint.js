/* Canvas page: draw, save strokes into a file. */
(() => {
  const DIR = '/drawings';
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorInput = document.getElementById('color');
  const sizeInput = document.getElementById('size');
  const sizeValue = document.getElementById('size-val');
  const swatches = document.getElementById('swatches');
  const nameInput = document.getElementById('name');
  const stateChip = document.getElementById('state');
  const shapeBtn = document.getElementById('shape-fill');

  const SWATCHES = ['#111827', '#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#ffffff'];
  const SHORTCUTS = { b: 'brush', e: 'eraser', l: 'line', r: 'rect', o: 'ellipse', f: 'fill', t: 'text', i: 'picker' };

  let tool = 'brush';
  let strokes = [];
  let redo = [];
  let drawing = null;
  let base = null;
  let shapeFill = false;
  let path = null;
  let dirty = false;

  const uid = () => Math.random().toString(36).slice(2, 8);

  /* The committed picture is cached, so dragging a shape only repaints it and
   * the preview, not every flood fill again. */
  function replay() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    strokes.forEach(s => PaintRender.stroke(ctx, canvas, s, 1));
    base = ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function preview(s) {
    if (base) ctx.putImageData(base, 0, 0);
    PaintRender.stroke(ctx, canvas, s, 1);
  }

  function mark() {
    dirty = true;
    stateChip.textContent = 'Unsaved';
    stateChip.classList.add('accent');
  }

  function commit(s) {
    strokes.push(s);
    redo = [];
    replay();
    mark();
  }

  function point(evt) {
    const r = canvas.getBoundingClientRect();
    return [
      (evt.clientX - r.left) * (canvas.width / r.width),
      (evt.clientY - r.top) * (canvas.height / r.height),
    ];
  }

  function setTool(next) {
    tool = next;
    document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === next));
    canvas.style.cursor = next === 'picker' ? 'crosshair' : next === 'text' ? 'text' : 'crosshair';
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const p = point(e);
    const color = colorInput.value;
    const size = Number(sizeInput.value);

    if (tool === 'picker') {
      const px = ctx.getImageData(Math.round(p[0]), Math.round(p[1]), 1, 1).data;
      const hex = '#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      colorInput.value = hex;
      markSwatches(hex);
      setTool('brush');
      return;
    }

    if (tool === 'fill') {
      commit({ id: uid(), tool: 'fill', color, x: p[0], y: p[1], size });
      return;
    }

    if (tool === 'text') {
      UI.prompt({ title: 'Add text', label: 'Text', placeholder: 'Say something', confirm: 'Add' }).then(text => {
        if (!text) return;
        commit({ id: uid(), tool: 'text', color, size, x: p[0], y: p[1], text });
      });
      return;
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      drawing = { id: uid(), tool, color, size, a: p, b: p, filled: shapeFill };
      return;
    }

    drawing = { id: uid(), tool, color, size, points: [p] };
    PaintRender.stroke(ctx, canvas, drawing, 1);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = point(e);
    if (drawing.points) {
      drawing.points.push(p);
      const tail = drawing.points.slice(-2);
      PaintRender.stroke(ctx, canvas, { ...drawing, points: tail }, 1);
    } else {
      drawing.b = p;
      preview(drawing);
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (!drawing) return;
    if (drawing.points) {
      commit(drawing);
    } else {
      const wide = Math.abs(drawing.b[0] - drawing.a[0]) > 2 || Math.abs(drawing.b[1] - drawing.a[1]) > 2;
      if (wide) commit(drawing);
      else replay();
    }
    drawing = null;
  });

  function markSwatches(color) {
    const hex = String(color).toLowerCase();
    swatches.querySelectorAll('.swatch').forEach(sw => sw.classList.toggle('on', sw.dataset.c === hex));
  }

  document.querySelectorAll('[data-tool]').forEach(btn => {
    btn.onclick = () => setTool(btn.dataset.tool);
  });

  swatches.innerHTML = SWATCHES.map(c =>
    `<span class="swatch${c === '#111827' ? ' on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('');
  swatches.querySelectorAll('[data-c]').forEach(sw => {
    sw.onclick = () => {
      colorInput.value = sw.dataset.c;
      markSwatches(sw.dataset.c);
    };
  });
  colorInput.addEventListener('input', () => markSwatches(colorInput.value));

  sizeInput.addEventListener('input', () => { sizeValue.textContent = sizeInput.value; });
  sizeValue.textContent = sizeInput.value;

  shapeBtn.onclick = () => {
    shapeFill = !shapeFill;
    shapeBtn.classList.toggle('on', shapeFill);
    shapeBtn.setAttribute('aria-pressed', String(shapeFill));
  };

  function undo() {
    if (!strokes.length) return;
    redo.push(strokes.pop());
    replay();
    mark();
  }

  function redoLast() {
    if (!redo.length) return;
    strokes.push(redo.pop());
    replay();
    mark();
  }

  document.getElementById('undo').onclick = undo;
  document.getElementById('redo').onclick = redoLast;
  document.getElementById('clear').onclick = async () => {
    const ok = await UI.confirm({
      title: 'Clear the canvas?',
      body: 'Every stroke is discarded. Save first if you want to keep them.',
      confirm: 'Clear',
      danger: true,
    });
    if (!ok) return;
    strokes = [];
    redo = [];
    replay();
    mark();
  };

  async function save(silent) {
    if (!path) return;
    const payload = {
      app: 'yoph-paint', version: 1,
      width: canvas.width, height: canvas.height,
      strokes, savedAt: new Date().toISOString(),
    };
    await VFS.write(path, JSON.stringify(payload));
    dirty = false;
    stateChip.textContent = 'Saved';
    stateChip.classList.remove('accent');
    if (!silent) UI.toast('Saved');
  }

  async function rename(next) {
    const clean = next.trim();
    if (!clean || !path) return;
    const target = `${DIR}/${clean}.yophpaint`;
    if (target === path) return;
    if (VFS.stat(target)) {
      UI.toast('That name is taken.');
      nameInput.value = path.split('/').pop().replace(/\.yophpaint$/, '');
      return;
    }
    await VFS.rename(path, target);
    path = target;
    history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
  }

  async function start() {
    document.getElementById('back').innerHTML = UI.icon('back');
    document.getElementById('save').innerHTML = UI.icon('save') + 'Save';
    document.getElementById('png').innerHTML = UI.icon('image');
    document.querySelector('[data-tool="brush"]').innerHTML = UI.icon('brush');
    document.querySelector('[data-tool="eraser"]').innerHTML = UI.icon('eraser');
    document.querySelector('[data-tool="line"]').innerHTML = UI.icon('line');
    document.querySelector('[data-tool="rect"]').innerHTML = UI.icon('square');
    document.querySelector('[data-tool="ellipse"]').innerHTML = UI.icon('circle');
    document.querySelector('[data-tool="fill"]').innerHTML = UI.icon('fill');
    document.querySelector('[data-tool="text"]').innerHTML = UI.icon('text');
    document.querySelector('[data-tool="picker"]').innerHTML = UI.icon('picker');
    document.getElementById('undo').innerHTML = UI.icon('undo');
    document.getElementById('redo').innerHTML = UI.icon('redo');
    document.getElementById('clear').innerHTML = UI.icon('trash');
    shapeBtn.innerHTML = UI.icon('square');

    const params = new URLSearchParams(location.search);
    let requested = params.get('doc');
    if (!requested || !VFS.stat(requested)) {
      const baseName = 'Untitled drawing';
      let name = baseName;
      let n = 2;
      while (VFS.stat(`${DIR}/${name}.yophpaint`)) name = `${baseName} ${n++}`;
      requested = `${DIR}/${name}.yophpaint`;
      await VFS.write(requested, JSON.stringify({
        app: 'yoph-paint', version: 1, width: 1200, height: 800, strokes: [], savedAt: new Date().toISOString(),
      }));
      history.replaceState(null, '', '?doc=' + encodeURIComponent(requested));
    }

    path = requested;
    const doc = VFS.readJSON(path, null) || {};
    strokes = doc.strokes || [];
    if (doc.width && doc.height && (doc.width !== canvas.width || doc.height !== canvas.height)) {
      canvas.width = doc.width;
      canvas.height = doc.height;
    }
    nameInput.value = path.split('/').pop().replace(/\.yophpaint$/, '');
    document.title = nameInput.value + ' — Yoph Suite';
    replay();
    dirty = false;

    document.getElementById('save').onclick = () => save();
    document.getElementById('png').onclick = () => {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = nameInput.value + '.png';
      a.click();
    };
    nameInput.addEventListener('change', () => rename(nameInput.value));

    document.addEventListener('keydown', e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoLast(); else undo();
        return;
      }
      if (mod || typing) return;
      const next = SHORTCUTS[e.key.toLowerCase()];
      if (next) setTool(next);
    });

    window.addEventListener('beforeunload', e => {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  UI.boot().then(start);
})();
