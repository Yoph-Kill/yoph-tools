/* Stroke renderer shared by the canvas, the thumbnails and the file preview. */
const PaintRender = (() => {
  const images = new Map();

  function hexToRgb(hex) {
    let v = String(hex || '#000').replace('#', '');
    if (v.length === 3) v = v.split('').map(c => c + c).join('');
    if (v.length !== 6) v = '000000';
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }

  /* A filled layer is stored as one raster stroke; keep the bitmap around so a
   * replay does not wait for a decode on every frame. */
  function image(url, done) {
    let hit = images.get(url);
    if (hit) { if (hit.complete && done) done(hit); return hit; }
    hit = new Image();
    hit.onload = () => { if (done) done(hit); };
    hit.src = url;
    images.set(url, hit);
    return hit;
  }

  /* Scanline flood fill: a stack of row spans instead of every pixel. */
  function floodFill(ctx, canvas, x, y, hex) {
    const w = canvas.width, h = canvas.height;
    const sx = Math.round(x), sy = Math.round(y);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const start = (sy * w + sx) * 4;
    const t = [d[start], d[start + 1], d[start + 2], d[start + 3]];
    const [r, g, b] = hexToRgb(hex);
    if (t[0] === r && t[1] === g && t[2] === b && t[3] === 255) return false;

    const tol = 24;
    const match = i => Math.abs(d[i] - t[0]) <= tol && Math.abs(d[i + 1] - t[1]) <= tol
      && Math.abs(d[i + 2] - t[2]) <= tol && Math.abs(d[i + 3] - t[3]) <= tol;

    const stack = [sx, sy];
    while (stack.length) {
      const py = stack.pop();
      const px = stack.pop();
      if (!match((py * w + px) * 4)) continue;

      let left = px;
      let right = px;
      while (left > 0 && match((py * w + left - 1) * 4)) left--;
      while (right < w - 1 && match((py * w + right + 1) * 4)) right++;

      for (let cx = left; cx <= right; cx++) {
        const i = (py * w + cx) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      }

      for (const ny of [py - 1, py + 1]) {
        if (ny < 0 || ny >= h) continue;
        let cx = left;
        while (cx <= right) {
          while (cx <= right && !match((ny * w + cx) * 4)) cx++;
          if (cx > right) break;
          stack.push(cx, ny);
          while (cx <= right && match((ny * w + cx) * 4)) cx++;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  function bounds(s, k) {
    const ax = s.a[0] * k, ay = s.a[1] * k, bx = s.b[0] * k, by = s.b[1] * k;
    return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), ax, ay, bx, by };
  }

  function stroke(ctx, canvas, s, scale, onRaster) {
    const k = scale || 1;
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = Math.max(0.4, s.size * k);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (s.tool === 'brush' || s.tool === 'eraser') {
      ctx.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
      const pts = s.points || [];
      if (!pts.length) { ctx.restore(); return; }
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0][0] * k, pts[0][1] * k, Math.max(0.4, (s.size * k) / 2), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] * k, pts[0][1] * k);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * k, pts[i][1] * k);
        ctx.stroke();
      }
    } else if (s.tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(s.a[0] * k, s.a[1] * k);
      ctx.lineTo(s.b[0] * k, s.b[1] * k);
      ctx.stroke();
    } else if (s.tool === 'rect') {
      const b = bounds(s, k);
      if (s.filled) ctx.fillRect(b.x, b.y, b.w, b.h);
      else ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (s.tool === 'ellipse') {
      const b = bounds(s, k);
      ctx.beginPath();
      ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, Math.max(0.4, b.w / 2), Math.max(0.4, b.h / 2), 0, 0, Math.PI * 2);
      if (s.filled) ctx.fill();
      else ctx.stroke();
    } else if (s.tool === 'circle') {
      const r = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) * k;
      ctx.beginPath();
      ctx.arc(s.a[0] * k, s.a[1] * k, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'text') {
      const size = Math.max(12, (s.size || 6) * 4) * k;
      ctx.font = '600 ' + size + 'px Inter, Roboto, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.text || '', s.x * k, s.y * k);
    } else if (s.tool === 'raster' && s.data) {
      const img = image(s.data, onRaster);
      if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      else if (onRaster) onRaster();
    }
    ctx.restore();
  }

  /* One layer on its own transparent canvas, so an eraser only clears the
   * layer it belongs to. */
  function layerCanvas(layer, width, height) {
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d', { willReadFrequently: true });
    (layer.strokes || []).forEach(s => stroke(octx, off, s, 1));
    return off;
  }

  function draw(canvas, strokes, scale) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    (strokes || []).forEach(s => stroke(ctx, canvas, s, scale || 1));
    return canvas;
  }

  /* Draws a whole document: every visible layer, bottom first. */
  function drawDoc(canvas, doc, onRaster) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const layers = doc.layers && doc.layers.length
      ? doc.layers
      : [{ id: 'base', visible: true, strokes: doc.strokes || [] }];
    for (const layer of layers) {
      if (layer.visible === false) continue;
      const off = layerCanvas(layer, canvas.width, canvas.height);
      if (onRaster) (layer.strokes || []).forEach(s => { if (s.tool === 'raster') image(s.data, onRaster); });
      ctx.drawImage(off, 0, 0);
    }
    return canvas;
  }

  function thumbnail(canvas, doc, maxW, maxH) {
    const ctx = canvas.getContext('2d');
    const w = doc.width || 1200;
    const h = doc.height || 800;
    const k = Math.min(maxW / w, maxH / h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    drawDoc(off, doc);
    ctx.drawImage(off, 0, 0, Math.round(w * k), Math.round(h * k));
    return canvas;
  }

  /* Resizing a drawing scales every point so nothing is lost off the edge. */
  function scaleStroke(s, sx, sy) {
    const out = Object.assign({}, s);
    if (s.points) out.points = s.points.map(([x, y]) => [x * sx, y * sy]);
    if (s.a) out.a = [s.a[0] * sx, s.a[1] * sy];
    if (s.b) out.b = [s.b[0] * sx, s.b[1] * sy];
    if (typeof s.x === 'number') out.x = s.x * sx;
    if (typeof s.y === 'number') out.y = s.y * sy;
    if (s.size) out.size = s.size * ((sx + sy) / 2);
    return out;
  }

  return { draw, drawDoc, layerCanvas, thumbnail, stroke, floodFill, hexToRgb, scaleStroke, image };
})();
