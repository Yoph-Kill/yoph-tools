/* Yoph Paint — vector strokes on a canvas, saved into the cookie VFS. */
(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorInput = document.getElementById('color');
  const sizeInput = document.getElementById('size');
  const swatches = document.getElementById('swatches');

  const SWATCHES = ['#111827', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#ffffff'];
  let tool = 'brush';
  let strokes = [];
  let drawing = null;
  let currentPath = null;

  const uid = () => Math.random().toString(36).slice(2, 8);

  function clearCanvas() {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function paintStroke(s) {
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'brush' || s.tool === 'eraser') {
      ctx.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
      const pts = s.points;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0][0], pts[0][1], s.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    } else if (s.tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(s.a[0], s.a[1]);
      ctx.lineTo(s.b[0], s.b[1]);
      ctx.stroke();
    } else if (s.tool === 'circle') {
      const r = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      ctx.beginPath();
      ctx.arc(s.a[0], s.a[1], r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'fill') {
      floodFill(s.x, s.y, s.color);
    }
    ctx.restore();
  }

  function replay() {
    clearCanvas();
    strokes.forEach(paintStroke);
  }

  function floodFill(x, y, hex) {
    const w = canvas.width, h = canvas.height;
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const idx = (y * w + x) * 4;
    const target = [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
    const rgb = hexToRgb(hex);
    if (target[0] === rgb[0] && target[1] === rgb[1] && target[2] === rgb[2] && target[3] === 255) return;
    const stack = [[x, y]];
    const seen = new Uint8Array(w * h);
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const p = cy * w + cx;
      if (seen[p]) continue;
      seen[p] = 1;
      const i = p * 4;
      if (Math.abs(data[i] - target[0]) > 24 || Math.abs(data[i + 1] - target[1]) > 24 ||
          Math.abs(data[i + 2] - target[2]) > 24 || Math.abs(data[i + 3] - target[3]) > 24) continue;
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    ctx.putImageData(img, 0, 0);
  }

  function hexToRgb(hex) {
    const v = hex.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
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
      paintStroke(s);
      return;
    }
    if (tool === 'line' || tool === 'circle') {
      drawing = { id: uid(), tool, color, size, a: p, b: p };
      return;
    }
    drawing = { id: uid(), tool, color, size, points: [p] };
    paintStroke(drawing);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = point(e);
    if (drawing.points) {
      drawing.points.push(p);
      paintStroke({ ...drawing, points: [drawing.points[drawing.points.length - 2], p] });
    } else {
      drawing.b = p;
      replay();
      paintStroke(drawing);
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (!drawing) return;
    if (!drawing.points && drawing.a && drawing.b) {
      if (Math.hypot(drawing.b[0] - drawing.a[0], drawing.b[1] - drawing.a[1]) < 2) drawing.b = [drawing.a[0] + 1, drawing.a[1] + 1];
    }
    strokes.push(drawing);
    drawing = null;
    replay();
    markDirty();
  });

  function markDirty() { document.getElementById('paint-status') && (document.getElementById('paint-status').textContent = 'unsaved •'); }

  document.querySelectorAll('[data-tool]').forEach(btn => {
    btn.onclick = () => {
      tool = btn.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b === btn));
    };
  });

  swatches.innerHTML = SWATCHES.map(c => `<span class="sw" data-c="${c}" style="background:${c}"></span>`).join('');
  swatches.querySelectorAll('[data-c]').forEach(sw => {
    sw.onclick = () => {
      colorInput.value = sw.dataset.c;
      swatches.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === sw));
    };
  });
  swatches.querySelector('.sw').classList.add('on');

  document.getElementById('undo').onclick = () => { strokes.pop(); replay(); };
  document.getElementById('clear').onclick = async () => {
    if (!(await UI.dialog({ title: 'Clear the canvas?', body: 'The strokes are discarded. Save first if you want them.', confirm: 'Clear', danger: true }))) return;
    strokes = [];
    replay();
  };

  async function save() {
    const name = await UI.prompt({ title: 'Save drawing', label: 'File name', value: 'drawing-' + new Date().toISOString().slice(0, 10), confirm: 'Save' });
    if (!name) return;
    const path = '/drawings/' + name.toLowerCase().replace(/[^a-z0-9-]+/g, '-') + '.yophpaint';
    const payload = { app: 'yoph-paint', version: 1, width: canvas.width, height: canvas.height, strokes, savedAt: new Date().toISOString() };
    try {
      await VFS.write(path, JSON.stringify(payload));
      currentPath = path;
      UI.toast('Saved to ' + path);
      UI.renderMeter();
    } catch (err) { UI.toast(err.message, 'bad'); }
  }

  async function open() {
    const files = VFS.files().filter(f => f.endsWith('.yophpaint'));
    const list = files.map(f => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">
      <span class="mono">${f}</span><span class="spacer"></span><button class="btn" data-open="${f}">Open</button></div>`).join('')
      || '<p class="dim">No drawings saved yet.</p>';
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML = `<div class="modal card card-pad" style="width:min(520px,100%)">
      <h3>Open a drawing</h3><div style="max-height:280px;overflow:auto;margin-top:10px">${list}</div>
      <div class="actions"><button class="btn btn-ghost" data-x>Close</button></div></div>`;
    back.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
      const doc = VFS.readJSON(b.dataset.open, null);
      if (doc) { strokes = doc.strokes || []; replay(); currentPath = b.dataset.open; UI.toast('Opened ' + b.dataset.open); }
      back.remove();
    });
    back.querySelector('[data-x]').onclick = () => back.remove();
    back.onclick = e => { if (e.target === back) back.remove(); };
    document.body.appendChild(back);
  }

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); strokes.pop(); replay(); }
  });

  UI.boot().then(() => {
    UI.mountTopbar({
      title: 'Paint',
      sub: 'strokes, not pixels',
      actions: `<button class="btn" id="p-open">Open</button><button class="btn" id="p-png">PNG</button><button class="btn btn-primary" id="p-save">Save</button>`,
    });
    document.getElementById('p-save').onclick = save;
    document.getElementById('p-open').onclick = open;
    document.getElementById('p-png').onclick = () => {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'yoph-paint.png';
      a.click();
    };
    replay();
  });
})();
