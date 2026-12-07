/* Canvas page: layers, tools, resize, save. Strokes are kept as vectors, so a
 * drawing stays editable at any canvas size. */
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
  const layerList = document.getElementById('layers');

  const SWATCHES = ['#111827', '#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#ffffff'];
  const SHORTCUTS = { b: 'brush', e: 'eraser', l: 'line', r: 'rect', o: 'ellipse', f: 'fill', t: 'text', i: 'picker' };
  const SIZES = [[1200, 800], [1600, 1000], [1080, 1080], [800, 600]];

  let doc = { width: 1200, height: 800, layers: [], active: null };
  let tool = 'brush';
  let color = '#111827';
  let shapeFill = false;
  let drawing = null;
  let path = null;
  let dirty = false;
  let readOnly = false;
  let undoStack = [];
  let redoStack = [];
  let cache = { key: '', below: null, above: null };

  const uid = () => Math.random().toString(36).slice(2, 8);
  const activeLayer = () => doc.layers.find(l => l.id === doc.active) || doc.layers[0];
  const newLayer = name => ({ id: uid(), name: name || 'Layer ' + (doc.layers.length + 1), visible: true, strokes: [] });

  /* Compositing the layers above and below the active one once makes dragging
   * cheap: only the active layer is redrawn per pointer move. */
  function layerKey() {
    return doc.layers.map(l => l.id + (l.visible === false ? '0' : '1')).join(',') + '|' + doc.active;
  }

  function flat(list) {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const cx = c.getContext('2d');
    list.forEach(l => { if (l.visible !== false) cx.drawImage(PaintRender.layerCanvas(l, canvas.width, canvas.height), 0, 0); });
    return c;
  }

  function ensureCache() {
    const key = layerKey();
    if (cache.key === key) return;
    const index = doc.layers.findIndex(l => l.id === doc.active);
    cache = {
      key,
      below: flat(doc.layers.slice(0, Math.max(0, index))),
      above: flat(doc.layers.slice(index + 1)),
    };
  }

  function composite(extra) {
    ensureCache();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(cache.below, 0, 0);
    const layer = activeLayer();
    if (layer && layer.visible !== false) {
      const off = document.createElement('canvas');
      off.width = canvas.width;
      off.height = canvas.height;
      const octx = off.getContext('2d', { willReadFrequently: true });
      (layer.strokes || []).forEach(s => PaintRender.stroke(octx, off, s, 1));
      if (extra) PaintRender.stroke(octx, off, extra, 1);
      ctx.drawImage(off, 0, 0);
    }
    ctx.drawImage(cache.above, 0, 0);
  }

  function replay() { cache.key = ''; composite(); }

  function mark() {
    dirty = true;
    stateChip.textContent = 'Unsaved';
    stateChip.classList.add('accent');
  }

  function push(op) {
    undoStack.push(op);
    redoStack = [];
    if (undoStack.length > 60) undoStack.shift();
  }

  function commitStroke(stroke) {
    const layer = activeLayer();
    layer.strokes.push(stroke);
    push({
      undo: () => { layer.strokes = layer.strokes.filter(s => s !== stroke); replay(); mark(); },
      redo: () => { layer.strokes.push(stroke); replay(); mark(); },
    });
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
    canvas.style.cursor = next === 'text' ? 'text' : 'crosshair';
  }

  function fillAt(p) {
    const layer = activeLayer();
    const off = PaintRender.layerCanvas(layer, canvas.width, canvas.height);
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!PaintRender.floodFill(octx, off, p[0], p[1], color)) return;
    const before = layer.strokes.slice();
    const after = [{ tool: 'raster', data: off.toDataURL('image/png') }];
    layer.strokes = after.slice();
    push({
      undo: () => { layer.strokes = before.slice(); replay(); mark(); },
      redo: () => { layer.strokes = after.slice(); replay(); mark(); },
    });
    replay();
    mark();
  }

  /* A ring the size of the brush follows the pointer, so the mark lands where
     the size says it will. The text tool shows a bar the height of a line. */
  const cursorRing = document.createElement('div');
  cursorRing.className = 'brush-ring';
  cursorRing.setAttribute('aria-hidden', 'true');
  canvas.parentElement.appendChild(cursorRing);

  function showRing(e) {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    const scale = r.width / canvas.width;
    const size = Math.max(1, Number(sizeInput.value) || 1) * scale;
    cursorRing.classList.toggle('beam', tool === 'text');
    if (tool === 'text') {
      cursorRing.style.width = '2px';
      cursorRing.style.height = Math.round(size * 1.35) + 'px';
    } else {
      cursorRing.style.width = Math.round(size) + 'px';
      cursorRing.style.height = Math.round(size) + 'px';
    }
    cursorRing.style.left = (e.clientX - r.left + canvas.offsetLeft) + 'px';
    cursorRing.style.top = (e.clientY - r.top + canvas.offsetTop) + 'px';
    cursorRing.classList.add('on');
  }

  canvas.addEventListener('pointermove', showRing);
  canvas.addEventListener('pointerenter', showRing);
  canvas.addEventListener('pointerleave', () => cursorRing.classList.remove('on'));
  canvas.addEventListener('pointerdown', e => cursorRing.classList.add('pressed'));
  window.addEventListener('pointerup', () => cursorRing.classList.remove('pressed'));

  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return;
    if (readOnly) {
      e.preventDefault();
      UI.toast('This drawing is read only. Ask the owner for edit access.');
      return;
    }
    if (e.pointerType !== 'mouse') e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = point(e);
    const size = Number(sizeInput.value);

    if (tool === 'picker') {
      const px = ctx.getImageData(Math.round(p[0]), Math.round(p[1]), 1, 1).data;
      color = '#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      colorInput.value = color;
      markSwatches(color);
      setTool('brush');
      return;
    }

    if (tool === 'fill') { fillAt(p); return; }

    if (tool === 'text') {
      UI.prompt({ title: 'Add text', label: 'Text', placeholder: 'Say something', confirm: 'Add' }).then(text => {
        if (!text) return;
        commitStroke({ id: uid(), tool: 'text', color, size, x: p[0], y: p[1], text });
      });
      return;
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      drawing = { id: uid(), tool, color, size, a: p, b: p, filled: shapeFill };
      return;
    }

    drawing = { id: uid(), tool, color, size, points: [p] };
    composite(drawing);
  });

  canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary || !drawing) return;
    const p = point(e);
    if (drawing.points) drawing.points.push(p);
    else drawing.b = p;
    composite(drawing);
  });

  function finishDrawing(commit) {
    if (!drawing) return;
    const wide = drawing.points
      ? drawing.points.length > 1
      : Math.abs(drawing.b[0] - drawing.a[0]) > 2 || Math.abs(drawing.b[1] - drawing.a[1]) > 2;
    const finished = drawing;
    drawing = null;
    if (commit && wide) commitStroke(finished);
    else replay();
  }

  canvas.addEventListener('pointerup', e => { if (e.isPrimary) finishDrawing(true); });
  canvas.addEventListener('pointercancel', e => { if (e.isPrimary) finishDrawing(false); });
  canvas.addEventListener('lostpointercapture', () => finishDrawing(true));
  window.addEventListener('pointerup', e => { if (e.isPrimary) finishDrawing(true); });

  function markSwatches(value) {
    const hex = String(value).toLowerCase();
    swatches.querySelectorAll('.swatch').forEach(sw => sw.classList.toggle('on', sw.dataset.c === hex));
  }

  document.querySelectorAll('[data-tool]').forEach(btn => { btn.onclick = () => setTool(btn.dataset.tool); });

  swatches.innerHTML = SWATCHES.map(c =>
    `<span class="swatch${c === color ? ' on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('');
  swatches.querySelectorAll('[data-c]').forEach(sw => {
    sw.onclick = () => { color = sw.dataset.c; colorInput.value = color; markSwatches(color); };
  });
  colorInput.addEventListener('input', () => { color = colorInput.value; markSwatches(color); });

  sizeInput.addEventListener('input', () => { sizeValue.textContent = sizeInput.value; });
  sizeValue.textContent = sizeInput.value;

  shapeBtn.onclick = () => {
    shapeFill = !shapeFill;
    shapeBtn.classList.toggle('on', shapeFill);
    shapeBtn.setAttribute('aria-pressed', String(shapeFill));
  };

  /* layers --------------------------------------------------------------- */
  function renderLayers() {
    layerList.innerHTML = doc.layers.slice().reverse().map(layer => `
      <div class="layer${layer.id === doc.active ? ' on' : ''}${layer.visible === false ? ' off' : ''}" data-layer="${layer.id}">
        <button class="eye" data-eye="${layer.id}" title="${layer.visible === false ? 'Show' : 'Hide'}">${UI.icon(layer.visible === false ? 'eyeOff' : 'eye')}</button>
        <span class="nm">${UI.esc(layer.name)}</span>
        ${doc.layers.length > 1 ? `<button class="eye" data-drop="${layer.id}" title="Delete layer">${UI.icon('trash')}</button>` : ''}
      </div>`).join('');

    layerList.querySelectorAll('[data-layer]').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('[data-eye]') || e.target.closest('[data-drop]')) return;
        doc.active = row.dataset.layer;
        renderLayers();
        replay();
      });
      row.addEventListener('dblclick', async () => {
        const layer = doc.layers.find(l => l.id === row.dataset.layer);
        const name = await UI.prompt({ title: 'Rename layer', label: 'Name', value: layer.name, confirm: 'Rename' });
        if (!name) return;
        layer.name = name;
        renderLayers();
        mark();
      });
    });

    layerList.querySelectorAll('[data-eye]').forEach(btn => {
      btn.addEventListener('click', () => {
        const layer = doc.layers.find(l => l.id === btn.dataset.eye);
        layer.visible = layer.visible === false;
        renderLayers();
        replay();
        mark();
      });
    });

    layerList.querySelectorAll('[data-drop]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.drop;
        const layer = doc.layers.find(l => l.id === id);
        const ok = await UI.confirm({ title: 'Delete layer?', body: UI.esc(layer.name) + ' and its strokes will be deleted.', confirm: 'Delete', danger: true });
        if (!ok) return;
        const index = doc.layers.indexOf(layer);
        doc.layers.splice(index, 1);
        if (doc.active === id) doc.active = doc.layers[Math.min(index, doc.layers.length - 1)].id;
        push({
          undo: () => { doc.layers.splice(index, 0, layer); doc.active = id; renderLayers(); replay(); mark(); },
          redo: () => { doc.layers = doc.layers.filter(l => l.id !== id); doc.active = doc.layers[0].id; renderLayers(); replay(); mark(); },
        });
        renderLayers();
        replay();
        mark();
      });
    });
  }

  document.getElementById('add-layer').onclick = () => {
    const layer = newLayer();
    doc.layers.push(layer);
    doc.active = layer.id;
    push({
      undo: () => { doc.layers = doc.layers.filter(l => l !== layer); doc.active = doc.layers[0].id; renderLayers(); replay(); mark(); },
      redo: () => { doc.layers.push(layer); doc.active = layer.id; renderLayers(); replay(); mark(); },
    });
    renderLayers();
    replay();
    mark();
  };

  /* history -------------------------------------------------------------- */
  function undo() {
    const op = undoStack.pop();
    if (!op) return;
    op.undo();
    redoStack.push(op);
  }
  function redoLast() {
    const op = redoStack.pop();
    if (!op) return;
    op.redo();
    undoStack.push(op);
  }

  document.getElementById('undo').onclick = undo;
  document.getElementById('redo').onclick = redoLast;

  document.getElementById('clear').onclick = async () => {
    const layer = activeLayer();
    const ok = await UI.confirm({ title: 'Clear layer?', body: 'Every stroke on ' + layer.name + ' is discarded.', confirm: 'Clear', danger: true });
    if (!ok) return;
    const before = layer.strokes.slice();
    layer.strokes = [];
    push({
      undo: () => { layer.strokes = before.slice(); replay(); mark(); },
      redo: () => { layer.strokes = []; replay(); mark(); },
    });
    replay();
    mark();
  };

  /* resize --------------------------------------------------------------- */
  document.getElementById('resize').onclick = async () => {
    const options = SIZES.map(([w, h]) => ({ label: `${w} × ${h}`, value: `${w}x${h}` }));
    options.push({ label: 'Custom…', value: 'custom' });
    const picked = await UI.choose({ title: 'Canvas size', options });
    if (!picked) return;
    let w;
    let h;
    if (picked === 'custom') {
      const raw = await UI.prompt({
        title: 'Canvas size', label: 'Width × height', confirm: 'Resize',
        value: `${canvas.width}x${canvas.height}`, placeholder: '1600x1000',
      });
      const match = String(raw || '').match(/^(\d{2,4})\s*[x×,\s]\s*(\d{2,4})$/i);
      if (!match) return UI.toast('Use width x height, for example 1600x1000.');
      w = Number(match[1]);
      h = Number(match[2]);
    } else {
      [w, h] = picked.split('x').map(Number);
    }
    if (!w || !h || w < 100 || h < 100 || w > 4000 || h > 4000) return UI.toast('Sizes run from 100 to 4000 pixels.');

    const before = { width: canvas.width, height: canvas.height, layers: doc.layers };
    const sx = w / canvas.width;
    const sy = h / canvas.height;
    doc.layers = doc.layers.map(layer => Object.assign({}, layer, {
      strokes: layer.strokes.map(s => PaintRender.scaleStroke(s, sx, sy)),
    }));
    canvas.width = w;
    canvas.height = h;
    const after = { width: w, height: h, layers: doc.layers };
    push({
      undo: () => { canvas.width = before.width; canvas.height = before.height; doc.layers = before.layers; doc.active = doc.layers[0].id; renderLayers(); replay(); mark(); },
      redo: () => { canvas.width = after.width; canvas.height = after.height; doc.layers = after.layers; doc.active = doc.layers[0].id; renderLayers(); replay(); mark(); },
    });
    replay();
    mark();
  };

  /* save ----------------------------------------------------------------- */
  async function save() {
    if (readOnly) return;
    if (!path && !dirty) return;
    if (!path) {
      let name = nameInput.value.trim() || 'Untitled drawing';
      let n = 2;
      while (VFS.stat(`${DIR}/${name}.yophpaint`)) name = `${nameInput.value.trim() || 'Untitled drawing'} ${n++}`;
      path = `${DIR}/${name}.yophpaint`;
      nameInput.value = name;
      history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
      document.title = name + ' — Yoph Suite';
    }
    await VFS.write(path, JSON.stringify({
      app: 'yoph-paint', version: 2,
      width: canvas.width, height: canvas.height,
      layers: doc.layers, active: doc.active,
      savedAt: new Date().toISOString(),
    }));
    dirty = false;
    stateChip.textContent = 'Saved';
    stateChip.classList.remove('accent');
    UI.toast('Saved');
  }

  async function rename(next) {
    const clean = next.trim();
    if (!clean) return;
    if (!path) {
      nameInput.value = clean;
      document.title = clean + ' — Yoph Suite';
      mark();
      return;
    }
    const target = `${DIR}/${clean}.yophpaint`;
    if (target === path) return;
    if (VFS.stat(target)) {
      UI.toast('Name already in use.');
      nameInput.value = path.split('/').pop().replace(/\.yophpaint$/, '');
      return;
    }
    await VFS.rename(path, target);
    path = target;
    history.replaceState(null, '', '?doc=' + encodeURIComponent(path));
  }

  function load(raw) {
    const data = raw || {};
    canvas.width = data.width || 1200;
    canvas.height = data.height || 800;
    doc.layers = data.layers && data.layers.length
      ? data.layers.map(l => ({ id: l.id || uid(), name: l.name || 'Layer', visible: l.visible !== false, strokes: l.strokes || [] }))
      : [{ id: uid(), name: 'Layer 1', visible: true, strokes: data.strokes || [] }];
    doc.active = doc.layers.some(l => l.id === data.active) ? data.active : doc.layers[0].id;
  }

  async function start() {
    document.getElementById('back').innerHTML = UI.icon('back');
    document.getElementById('save').innerHTML = UI.icon('save') + 'Save';
    document.getElementById('resize').innerHTML = UI.icon('resize');
    document.getElementById('add-layer').innerHTML = UI.icon('plus');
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
    document.getElementById('clear').innerHTML = UI.icon('clear');
    shapeBtn.innerHTML = UI.icon('square');

    const params = new URLSearchParams(location.search);
    let requested = params.get('doc');
    if (requested && !VFS.stat(requested) && Cloud.waitForPath) await Cloud.waitForPath(requested, 20000);
    if (requested && !VFS.stat(requested)) {
      UI.toast('That drawing could not be found. Starting a new one.');
      requested = '';
    }

    path = requested || null;
    if (path) {
      readOnly = !VFS.canWrite(path);
      load(VFS.readJSON(path, null));
      if (readOnly) {
        stateChip.textContent = 'Read only';
        stateChip.classList.add('accent');
        document.body.classList.add('doc-readonly');
        ['#save', '#resize'].forEach(sel => { const el = document.querySelector(sel); if (el) el.disabled = true; });
        nameInput.readOnly = true;
      }
      nameInput.value = path.split('/').pop().replace(/\.yophpaint$/, '');
    } else {
      load({ width: 1200, height: 800, layers: [{ id: uid(), name: 'Layer 1', visible: true, strokes: [] }] });
      nameInput.value = 'Untitled drawing';
      stateChip.textContent = 'Not saved';
      stateChip.classList.remove('accent');
    }
    document.title = nameInput.value + ' — Yoph Suite';
    renderLayers();
    replay();
    dirty = false;

    document.getElementById('save').onclick = save;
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
