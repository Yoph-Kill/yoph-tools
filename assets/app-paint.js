/* Canvas page: draw, save strokes into a file. */
(() => {
  const DIR = '/drawings';
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorInput = document.getElementById('color');
  const sizeInput = document.getElementById('size');
  const swatches = document.getElementById('swatches');
  const nameInput = document.getElementById('name');
  const stateChip = document.getElementById('state');

  const SWATCHES = ['#111827', '#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#ffffff'];
  let tool = 'brush';
  let strokes = [];
  let drawing = null;
  let path = null;
  let dirty = false;

  const uid = () => Math.random().toString(36).slice(2, 8);

  function replay() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    strokes.forEach(s => PaintRender.stroke(ctx, canvas, s, 1));
  }

  function mark() {
    dirty = true;
    stateChip.textContent = 'Unsaved';
    stateChip.classList.add('accent');
  }

  function point(evt) {
    const r = canvas.getBoundingClientRect();
    return [
      (evt.clientX - r.left) * (canvas.width / r.width),
      (evt.clientY - r.top) * (canvas.height / r.height),
    ];
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const p = point(e);
    const color = colorInput.value;
    const size = Number(sizeInput.value);

    if (tool === 'fill') {
      const s = { id: uid(), tool: 'fill', color, x: p[0], y: p[1], size };
      strokes.push(s);
      PaintRender.stroke(ctx, canvas, s, 1);
      mark();
      return;
    }
    if (tool === 'line' || tool === 'circle') {
      drawing = { id: uid(), tool, color, size, a: p, b: p };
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
      PaintRender.stroke(ctx, canvas, { ...drawing, points: [drawing.points[drawing.points.length - 2], p] }, 1);
    } else {
      drawing.b = p;
      replay();
      PaintRender.stroke(ctx, canvas, drawing, 1);
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (!drawing) return;
    if (!drawing.points && drawing.a && drawing.b) {
      if (Math.hypot(drawing.b[0] - drawing.a[0], drawing.b[1] - drawing.a[1]) < 2) {
        drawing.b = [drawing.a[0] + 1, drawing.a[1] + 1];
      }
    }
    strokes.push(drawing);
    drawing = null;
    replay();
    mark();
  });

  document.querySelectorAll('[data-tool]').forEach(btn => {
    btn.onclick = () => {
      tool = btn.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b === btn));
    };
  });

  swatches.innerHTML = SWATCHES.map(c =>
    `<span class="swatch${c === '#111827' ? ' on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('');
  swatches.querySelectorAll('[data-c]').forEach(sw => {
    sw.onclick = () => {
      colorInput.value = sw.dataset.c;
      swatches.querySelectorAll('.swatch').forEach(x => x.classList.toggle('on', x === sw));
    };
  });

  document.getElementById('undo').onclick = () => { strokes.pop(); replay(); mark(); };
  document.getElementById('clear').onclick = async () => {
    const ok = await UI.dialog({
      title: 'Clear the canvas?',
      body: 'Every stroke is discarded. Save first if you want to keep them.',
      confirm: 'Clear',
      danger: true,
    });
    if (!ok) return;
    strokes = [];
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
    document.querySelector('[data-tool="circle"]').innerHTML = UI.icon('circle');
    document.querySelector('[data-tool="fill"]').innerHTML = UI.icon('fill');
    document.getElementById('undo').innerHTML = UI.icon('undo');
    document.getElementById('clear').innerHTML = UI.icon('trash');

    const params = new URLSearchParams(location.search);
    let requested = params.get('doc');
    if (!requested || !VFS.stat(requested)) {
      const base = 'Untitled drawing';
      let name = base;
      let n = 2;
      while (VFS.stat(`${DIR}/${name}.yophpaint`)) name = `${base} ${n++}`;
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
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); strokes.pop(); replay(); mark(); }
    });

    window.addEventListener('beforeunload', e => {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  UI.boot().then(start);
})();
