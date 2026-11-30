/* Stroke renderer shared by the canvas and the drawing thumbnails. */
const PaintRender = (() => {
  function hexToRgb(hex) {
    const v = String(hex || '#000').replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }

  function floodFill(ctx, canvas, x, y, hex) {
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

  function stroke(ctx, canvas, s, scale) {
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
    } else if (s.tool === 'circle') {
      const r = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) * k;
      ctx.beginPath();
      ctx.arc(s.a[0] * k, s.a[1] * k, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'fill' && !scale) {
      floodFill(ctx, canvas, s.x, s.y, s.color);
    }
    ctx.restore();
  }

  function draw(canvas, strokes, scale) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    (strokes || []).forEach(s => stroke(ctx, canvas, s, scale));
    return canvas;
  }

  function thumbnail(canvas, doc, maxW, maxH) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const w = doc.width || 1200;
    const h = doc.height || 800;
    const k = Math.min(maxW / w, maxH / h);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    (doc.strokes || []).forEach(s => stroke(ctx, canvas, s, 1));
    return canvas;
  }

  return { draw, thumbnail, stroke };
})();
