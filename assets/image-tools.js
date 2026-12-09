/* Shared image preparation for Files and Chats.
 *
 * The browser's own decoders and canvas encoder are the same ones the
 * Converter uses. An image becomes WebP unless the person turns that off in
 * Settings, and the encoder lowers quality (then dimensions) until the result
 * fits the target size. */
const ImageTools = (() => {
  const IMAGE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|ico|tiff?|heic|heif)$/i;
  const MIME = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.gif': 'image/gif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.avif': 'image/avif',
    '.ico': 'image/x-icon', '.tif': 'image/tiff', '.tiff': 'image/tiff',
    '.heic': 'image/heic', '.heif': 'image/heif',
  };

  const extOf = name => {
    const at = String(name || '').lastIndexOf('.');
    return at > 0 ? String(name).slice(at).toLowerCase() : '';
  };
  const stemOf = name => String(name || 'image').replace(/\.[^.]+$/, '') || 'image';

  function isImage(name, mime) {
    return IMAGE.test(String(name || '')) || /^image\//i.test(String(mime || ''));
  }

  function mimeForName(name) {
    return MIME[extOf(name)] || '';
  }

  function dataUrl(bytes, mime) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return 'data:' + (mime || 'application/octet-stream') + ';base64,' + btoa(binary);
  }

  function dataUrlParts(value) {
    const match = String(value || '').match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/i);
    if (!match) return null;
    const mime = match[1] || 'application/octet-stream';
    if (!match[2]) return { mime, bytes: new TextEncoder().encode(decodeURIComponent(match[3])) };
    const binary = atob(match[3].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mime, bytes };
  }

  function blobFromContent(content, mime) {
    const parts = dataUrlParts(content);
    if (parts) return new Blob([parts.bytes], { type: parts.mime || mime || 'application/octet-stream' });
    return new Blob([String(content == null ? '' : content)], { type: mime || 'text/plain;charset=utf-8' });
  }

  function targetBytes() {
    const raw = typeof UI !== 'undefined' && UI.prefs ? Number(UI.prefs.get('imageTargetMb')) : 15;
    const mb = Number.isFinite(raw) && raw > 0 ? raw : 15;
    return Math.max(1, Math.min(100, mb)) * 1024 * 1024;
  }

  function autoWebp() {
    return typeof UI === 'undefined' || !UI.prefs || UI.prefs.get('imageWebp') !== 'off';
  }

  async function toCanvas(bytes, mime) {
    const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    let source;
    try {
      source = await createImageBitmap(blob);
    } catch (_) {
      try {
        source = await new Promise((resolve, reject) => {
          const url = URL.createObjectURL(blob);
          const image = new Image();
          image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
          image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The browser cannot read this image.')); };
          image.src = url;
        });
      } catch (first) {
        try {
          const png = await magickToPng(bytes);
          return toCanvas(png, 'image/png');
        } catch (_) {
          throw first;
        }
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = source.width || source.naturalWidth || 1200;
    canvas.height = source.height || source.naturalHeight || 800;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0);
    if (source.close) source.close();
    return canvas;
  }

  function canvasBytes(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error('The browser could not encode that image.'));
        blob.arrayBuffer().then(buffer => resolve(new Uint8Array(buffer)), reject);
      }, mime, quality);
    });
  }

  function scaled(canvas, factor) {
    const next = document.createElement('canvas');
    next.width = Math.max(1, Math.round(canvas.width * factor));
    next.height = Math.max(1, Math.round(canvas.height * factor));
    next.getContext('2d').drawImage(canvas, 0, 0, next.width, next.height);
    return next;
  }

  async function webpBytes(bytes, mime, limit) {
    let canvas = await toCanvas(bytes, mime);
    let output = null;
    for (const quality of [0.92, 0.86, 0.8, 0.72, 0.64, 0.56, 0.5]) {
      output = await canvasBytes(canvas, 'image/webp', quality);
      if (output.length <= limit) return output;
    }
    for (let factor = 0.9; factor >= 0.3; factor -= 0.1) {
      canvas = scaled(canvas, factor);
      output = await canvasBytes(canvas, 'image/webp', 0.62);
      if (output.length <= limit) return output;
    }
    return output;
  }

  /* A File becomes the exact string Files stores: a data URL of the bytes.
     The arrayBuffer path avoids decoding a binary file as text. */
  async function prepare(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = file.type || mimeForName(file.name) || 'application/octet-stream';
    if (!isImage(file.name, mime) || !autoWebp()) {
      return { content: dataUrl(bytes, mime), name: file.name, mime, size: bytes.length, converted: false };
    }
    try {
      const webp = await webpBytes(bytes, mime, targetBytes());
      return {
        content: dataUrl(webp, 'image/webp'),
        name: stemOf(file.name) + '.webp',
        mime: 'image/webp',
        size: webp.length,
        converted: true,
      };
    } catch (_) {
      return { content: dataUrl(bytes, mime), name: file.name, mime, size: bytes.length, converted: false, warning: true };
    }
  }

  /* Profile pictures are square, small and always WebP. The centre of the
     source is cropped, so a wide or tall photo keeps its subject. */
  async function profile(file, size = 256, limit = 128 * 1024) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = file.type || mimeForName(file.name) || 'application/octet-stream';
    if (!isImage(file.name, mime)) throw new Error('Pick an image file.');
    let canvas = await toCanvas(bytes, mime);
    const side = Math.min(canvas.width, canvas.height);
    if (!side) throw new Error('That image has no size.');
    const outputSize = Math.min(size, side);
    const square = document.createElement('canvas');
    square.width = outputSize;
    square.height = outputSize;
    const ctx = square.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2,
      side, side, 0, 0, outputSize, outputSize);
    canvas = square;
    let output = null;
    for (const quality of [0.9, 0.82, 0.72, 0.62, 0.52]) {
      output = await canvasBytes(canvas, 'image/webp', quality);
      if (output.length <= limit) break;
    }
    for (let factor = 0.8; factor >= 0.4 && output.length > limit; factor -= 0.1) {
      canvas = scaled(canvas, factor);
      output = await canvasBytes(canvas, 'image/webp', 0.62);
    }
    if (output.length > limit) throw new Error('That image is too large. Try a smaller one.');
    return { content: dataUrl(output, 'image/webp'), mime: 'image/webp', size: output.length };
  }

  /* Profile pictures live as ordinary compressed files in /Images. The record
     keeps a file:<id> reference, so the picture follows the account without
     putting a data URL in every user and chat row. */
  async function storeProfile(content, prefix) {
    if (typeof VFS === 'undefined') throw new Error('Files are not ready yet.');
    await VFS.mkdir('/Images');
    const stem = String(prefix || 'avatar').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 30) || 'avatar';
    let path = '/Images/' + stem + '-' + Date.now() + '.webp';
    let n = 2;
    while (VFS.stat(path)) path = '/Images/' + stem + '-' + Date.now() + '-' + (n++) + '.webp';
    await VFS.write(path, content);
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      const meta = VFS.meta(path);
      if (meta && meta.id) return 'file:' + meta.id;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error('That image is still saving. Try again in a moment.');
  }

  /* ImageMagick is loaded only when the browser cannot decode an input. It is
     the same WASM build the Converter uses. */
  let magickPromise = null;
  function loadMagick() {
    if (!magickPromise) {
      magickPromise = (async () => {
        const mod = await import('https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.45/dist/index.js');
        const wasm = await fetch('https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.45/dist/x64/magick.wasm')
          .then(response => response.arrayBuffer());
        await mod.initializeImageMagick(new Uint8Array(wasm));
        return mod;
      })();
      magickPromise.catch(() => { magickPromise = null; });
    }
    return magickPromise;
  }

  async function magickToPng(bytes) {
    const mod = await loadMagick();
    return new Promise((resolve, reject) => {
      try {
        mod.MagickImageCollection.use(collection => {
          collection.read(bytes);
          collection.write(mod.MagickFormat.Png, data => resolve(new Uint8Array(data)));
        });
      } catch (err) { reject(err); }
    });
  }

  return { isImage, mimeForName, dataUrl, dataUrlParts, blobFromContent, prepare, profile, storeProfile, targetBytes, autoWebp };
})();
