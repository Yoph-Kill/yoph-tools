/* Browser-only converter for Yoph files and common formats. The engines are
 * the browser's own decoders, the same ImageMagick WASM build used by
 * Convert to it, and PDF.js when a PDF is opened. */
(() => {
  const LIMIT = 1024 * 1024;
  const $ = id => document.getElementById(id);
  const drop = $('drop');
  const fileInput = $('file');
  const format = $('format');
  const convertButton = $('convert');
  const status = $('status');
  const result = $('result');
  const preview = $('preview');
  const resultMeta = $('result-meta');
  const saveButton = $('save');
  const downloadButton = $('download');

  let input = null;
  let output = null;
  let outputUrl = '';

  const IMAGE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|ico|tiff?|heic|heif)$/i;
  const AUDIO = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)$/i;
  const TEXT = /\.(txt|md|html?|css|js|json|csv|log|py|ics|yophdoc|yophpaint|yophform|yophchat|yophcal|yophtime)$/i;

  const FORMATS = {
    png: { ext: 'png', label: 'PNG image', mime: 'image/png', binary: true },
    jpg: { ext: 'jpg', label: 'JPEG image', mime: 'image/jpeg', binary: true },
    webp: { ext: 'webp', label: 'WebP image', mime: 'image/webp', binary: true },
    pdf: { ext: 'pdf', label: 'PDF document', mime: 'application/pdf', binary: true },
    html: { ext: 'html', label: 'HTML page', mime: 'text/html' },
    txt: { ext: 'txt', label: 'Plain text', mime: 'text/plain' },
    md: { ext: 'md', label: 'Markdown', mime: 'text/markdown' },
    csv: { ext: 'csv', label: 'CSV table', mime: 'text/csv' },
    json: { ext: 'json', label: 'JSON data', mime: 'application/json' },
    wav: { ext: 'wav', label: 'WAV audio', mime: 'audio/wav', binary: true },
  };

  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const bytesOf = value => new Blob([value]).size;

  function extOf(name) {
    const match = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return match ? match[1] : '';
  }

  function stemOf(name) {
    return String(name || 'converted').replace(/\.[^.]+$/, '') || 'converted';
  }

  function typeOf(ext, mime) {
    if (ext === 'yophpaint') return 'paint';
    if (ext === 'yophdoc') return 'doc';
    if (ext === 'yophform') return 'form';
    if (ext === 'yophchat') return 'chat';
    if (ext === 'yophcal' || ext === 'yophtime' || ext === 'ics') return 'calendar';
    if (ext === 'md') return 'md';
    if (ext === 'html' || ext === 'htm') return 'html';
    if (ext === 'csv') return 'csv';
    if (ext === 'json') return 'json';
    if (IMAGE.test('.' + ext) || /^image\//.test(mime || '')) return 'image';
    if (AUDIO.test('.' + ext) || /^audio\//.test(mime || '')) return 'audio';
    if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
    if (TEXT.test('.' + ext) || /^text\//.test(mime || '')) return 'text';
    return 'unknown';
  }

  function formatsFor(kind) {
    const keys = {
      paint: ['png', 'jpg', 'webp', 'pdf'],
      image: ['png', 'jpg', 'webp', 'pdf'],
      doc: ['html', 'txt', 'md'],
      md: ['html', 'txt', 'md'],
      html: ['html', 'txt', 'md'],
      text: ['txt', 'html', 'md'],
      form: ['csv', 'json', 'html'],
      chat: ['html', 'txt', 'md', 'json'],
      calendar: ['csv', 'json'],
      json: ['json', 'txt'],
      csv: ['csv', 'json', 'txt'],
      audio: ['wav'],
      pdf: ['png', 'jpg', 'webp'],
      unknown: ['txt'],
    }[kind] || ['txt'];
    return keys.map(key => Object.assign({ key }, FORMATS[key]));
  }

  function formatBytes(n) {
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function setStatus(message, kind) {
    status.textContent = message || '';
    status.className = 'converter-status' + (kind ? ' ' + kind : '');
  }

  function usedBytes() {
    return VFS.files().reduce((total, path) => total + bytesOf(VFS.read(path) || ''), 0);
  }

  function updateUsage() {
    const used = usedBytes();
    $('usage').textContent = formatBytes(used) + ' of 1 MB';
    $('usage').classList.toggle('accent', used > LIMIT * 0.9);
  }

  function textOf(item) {
    if (item.text != null) return item.text;
    item.text = new TextDecoder().decode(item.bytes || new Uint8Array());
    return item.text;
  }

  function dataUrlParts(value) {
    const match = String(value).match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/i);
    if (!match) return null;
    const mime = match[1] || 'application/octet-stream';
    if (!match[2]) return { mime, bytes: new TextEncoder().encode(decodeURIComponent(match[3])) };
    const binary = atob(match[3].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mime, bytes };
  }

  async function readPath(path) {
    const raw = VFS.read(path);
    if (raw != null && raw !== '') return raw;
    const meta = VFS.meta(path);
    if (!meta || !meta.id) return raw || '';
    const data = await Cloud.call('files.get', { ids: [meta.id] });
    const hit = (data.files || [])[0];
    return hit && typeof hit.content === 'string' ? hit.content : (raw || '');
  }

  function makeInput(name, bytes, mime) {
    const ext = extOf(name);
    return {
      name,
      ext,
      mime: mime || '',
      bytes,
      text: null,
      kind: typeOf(ext, mime),
      size: bytes ? bytes.length : 0,
    };
  }

  async function fromFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return makeInput(file.name, bytes, file.type);
  }

  async function fromYoph(path) {
    const content = await readPath(path);
    const name = path.split('/').pop();
    const data = dataUrlParts(content);
    if (data) return makeInput(name, data.bytes, data.mime);
    return makeInput(name, new TextEncoder().encode(content), '');
  }

  function clearInput() {
    input = null;
    output = null;
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = '';
    $('input-file').hidden = true;
    result.hidden = true;
    format.disabled = true;
    format.innerHTML = '';
    convertButton.disabled = true;
    setStatus('');
    drop.hidden = false;
  }

  function acceptInput(next) {
    input = next;
    output = null;
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = '';
    result.hidden = true;
    drop.hidden = true;
    $('input-file').hidden = false;
    $('input-name').textContent = next.name;
    $('input-icon').innerHTML = UI.icon(iconFor(next));
    const formats = formatsFor(next.kind);
    $('input-meta').textContent = (next.ext || 'file').toUpperCase() + ' · ' + formatBytes(next.size);
    format.innerHTML = formats.map(item => `<option value="${item.key}">${item.label} (.${item.ext})</option>`).join('');
    format.disabled = false;
    convertButton.disabled = false;
    convertButton.innerHTML = UI.icon('sync') + 'Convert';
    setStatus('Ready to convert.');
  }

  function iconFor(item) {
    if (item.kind === 'paint') return 'paint';
    if (item.kind === 'image') return 'image';
    if (item.kind === 'audio') return 'volumeOff';
    if (item.kind === 'form') return 'forum';
    if (item.kind === 'chat') return 'ai';
    if (item.kind === 'doc' || item.kind === 'md' || item.kind === 'html') return 'word';
    if (item.kind === 'text' || item.kind === 'json' || item.kind === 'csv') return 'text';
    return 'file';
  }

  /* images ---------------------------------------------------------------- */
  function canvasToBytes(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error('The browser could not encode that image.'));
        blob.arrayBuffer().then(buffer => resolve(new Uint8Array(buffer)), reject);
      }, mime, quality);
    });
  }

  async function imageToCanvas(item) {
    const blob = new Blob([item.bytes], { type: item.mime || 'application/octet-stream' });
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch (_) {
      try {
        bitmap = await new Promise((resolve, reject) => {
          const url = URL.createObjectURL(blob);
          const image = new Image();
          image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
          image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The browser cannot read this image.')); };
          image.src = url;
        });
      } catch (first) {
        try {
          const png = await magickToPng(item.bytes);
          return imageToCanvas(makeInput(item.name, png, 'image/png'));
        } catch (_) {
          throw first;
        }
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width || bitmap.naturalWidth || 1200;
    canvas.height = bitmap.height || bitmap.naturalHeight || 800;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    if (bitmap.close) bitmap.close();
    return canvas;
  }

  async function paintToCanvas(item) {
    let doc;
    try { doc = JSON.parse(textOf(item)); } catch (_) { throw new Error('This Paint file is not readable.'); }
    const canvas = document.createElement('canvas');
    canvas.width = Number(doc.width) || 1200;
    canvas.height = Number(doc.height) || 800;
    PaintRender.drawDoc(canvas, doc);
    await new Promise(resolve => setTimeout(resolve, 60));
    return canvas;
  }

  async function imageOutput(canvas, key, stem) {
    if (key === 'pdf') {
      const jpeg = await canvasToBytes(canvas, 'image/jpeg', 0.92);
      return { bytes: buildPdf(jpeg, canvas.width, canvas.height), mime: 'application/pdf', ext: 'pdf', name: stem + '.pdf', kind: 'pdf' };
    }
    const mime = key === 'jpg' ? 'image/jpeg' : key === 'webp' ? 'image/webp' : 'image/png';
    const bytes = await canvasToBytes(canvas, mime, key === 'png' ? undefined : 0.92);
    return { bytes, mime, ext: key, name: stem + '.' + key, kind: 'image' };
  }

  function buildPdf(jpeg, width, height) {
    const chunks = [];
    let length = 0;
    const add = value => {
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
      chunks.push(bytes);
      length += bytes.length;
    };
    const offsets = [0];
    const object = (number, body) => {
      offsets[number] = length;
      add(number + ' 0 obj\n' + body + '\nendobj\n');
    };
    add('%PDF-1.4\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    offsets[4] = length;
    add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    add(jpeg);
    add('\nendstream\nendobj\n');
    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ`;
    object(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const xref = length;
    add('xref\n0 6\n0000000000 65535 f \n');
    for (let i = 1; i <= 5; i++) add(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const out = new Uint8Array(length);
    let at = 0;
    chunks.forEach(chunk => { out.set(chunk, at); at += chunk.length; });
    return out;
  }

  /* ImageMagick is loaded only when the browser cannot decode an input. It is
   * the same WASM build the Convert to it project uses. */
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

  /* text ------------------------------------------------------------------ */
  function htmlToText(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.body.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
    doc.body.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, blockquote, tr').forEach(node => node.append('\n'));
    return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }

  function htmlToMarkdown(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const walk = node => {
      let text = '';
      node.childNodes.forEach(child => {
        if (child.nodeType === 3) { text += child.textContent; return; }
        const tag = child.tagName;
        if (!tag) { text += child.textContent; return; }
        if (tag === 'BR') { text += '\n'; return; }
        const inner = walk(child);
        if (tag === 'STRONG' || tag === 'B') text += '**' + inner + '**';
        else if (tag === 'EM' || tag === 'I') text += '*' + inner + '*';
        else if (tag === 'CODE') text += '`' + inner + '`';
        else if (tag === 'A') text += '[' + inner + '](' + (child.getAttribute('href') || '') + ')';
        else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') text += '~~' + inner + '~~';
        else text += inner;
      });
      return text;
    };
    const blocks = [];
    doc.body.childNodes.forEach(node => {
      if (node.nodeType === 3) { const text = node.textContent.trim(); if (text) blocks.push(text); return; }
      const tag = node.tagName;
      if (!tag) return;
      if (/^H[1-6]$/.test(tag)) blocks.push('#'.repeat(Number(tag[1])) + ' ' + walk(node).trim());
      else if (tag === 'UL' || tag === 'OL') blocks.push([...node.children].map((li, index) => (tag === 'OL' ? (index + 1) + '. ' : '- ') + walk(li).trim()).join('\n'));
      else if (tag === 'BLOCKQUOTE') blocks.push('> ' + walk(node).trim());
      else if (tag === 'TABLE') blocks.push([...node.querySelectorAll('tr')].map(row => '| ' + [...row.children].map(cell => walk(cell).trim()).join(' | ') + ' |').join('\n'));
      else if (tag === 'HR') blocks.push('---');
      else { const text = walk(node).trim(); if (text) blocks.push(text); }
    });
    return blocks.join('\n\n') + '\n';
  }

  function textToHtml(text, title) {
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title></head><body>'
      + String(text || '').split(/\n{2,}/).map(block => '<p>' + esc(block).replace(/\n/g, '<br>') + '</p>').join('')
      + '</body></html>';
  }

  function markdownToHtml(text, title) {
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title></head><body>'
      + Markdown.render(text) + '</body></html>';
  }

  function formToHtml(form) {
    const rows = (form.responses || []).map(response => {
      const name = response.user ? (response.user.displayName || response.user.username) : 'No login';
      const username = response.user ? '@' + response.user.username : 'No login';
      return '<tr><td>' + esc(name) + '<br><small>' + esc(username) + '</small></td><td>' + esc(response.at) + '</td>'
        + form.questions.map(question => '<td>' + esc(FormStore.answerText(response.answers && response.answers[question.id])) + '</td>').join('') + '</tr>';
    }).join('');
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(form.title) + '</title></head><body>'
      + '<h1>' + esc(form.title) + '</h1><p>' + esc(form.description) + '</p><table border="1" cellpadding="6"><thead><tr><th>Person</th><th>Submitted</th>'
      + form.questions.map(question => '<th>' + esc(question.label) + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></body></html>';
  }

  function chatToHtml(doc) {
    const messages = Array.isArray(doc.messages) ? doc.messages : [];
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(doc.title || 'Chat') + '</title></head><body><h1>' + esc(doc.title || 'Chat') + '</h1>'
      + messages.map(message => '<div style="margin:12px 0"><b>' + esc(message.role === 'user' ? 'You' : message.role === 'ai' ? 'Yoph AI' : 'System') + '</b><pre style="white-space:pre-wrap">' + esc(message.text || '') + '</pre></div>').join('')
      + '</body></html>';
  }

  function chatToText(doc) {
    const messages = Array.isArray(doc.messages) ? doc.messages : [];
    return messages.map(message => (message.role === 'user' ? 'You' : message.role === 'ai' ? 'Yoph AI' : 'System') + ':\n' + (message.text || '')).join('\n\n');
  }

  function chatToMarkdown(doc) {
    const messages = Array.isArray(doc.messages) ? doc.messages : [];
    return '# ' + (doc.title || 'Chat') + '\n\n' + messages.map(message => '**' + (message.role === 'user' ? 'You' : message.role === 'ai' ? 'Yoph AI' : 'System') + '**\n\n' + (message.text || '')).join('\n\n');
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === ',') { row.push(cell); cell = ''; }
      else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (char !== '\r') cell += char;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter(row => row.some(value => value !== '')).map(row => {
      const item = {};
      head.forEach((key, index) => { item[key || 'column ' + (index + 1)] = row[index] || ''; });
      return item;
    });
  }

  function calendarRows(doc) {
    const events = [];
    const walk = value => {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value.events)) value.events.forEach(event => events.push(Object.assign({ calendar: value.name || '' }, event)));
      if (Array.isArray(value.calendars)) value.calendars.forEach(walk);
    };
    walk(doc);
    return events;
  }

  function calendarCsv(doc) {
    const rows = calendarRows(doc);
    const quote = value => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    return ['"Date","Title","Notes","Calendar"', ...rows.map(event => [event.date, event.title, event.notes, event.calendar].map(quote).join(','))].join('\r\n') + '\r\n';
  }

  /* audio ----------------------------------------------------------------- */
  async function audioToWav(item) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('This browser has no audio decoder.');
    const context = new AudioCtx();
    let buffer;
    try {
      const copy = item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength);
      buffer = await context.decodeAudioData(copy);
    } finally {
      if (context.close) context.close();
    }
    const channels = Math.min(2, buffer.numberOfChannels);
    const frames = buffer.length;
    const out = new Uint8Array(44 + frames * channels * 2);
    const view = new DataView(out.buffer);
    const write = (offset, text) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
    write(0, 'RIFF');
    view.setUint32(4, 36 + frames * channels * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, buffer.sampleRate, true);
    view.setUint32(28, buffer.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, frames * channels * 2, true);
    const data = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
    let at = 44;
    for (let frame = 0; frame < frames; frame++) {
      for (let channel = 0; channel < channels; channel++) {
        const sample = Math.max(-1, Math.min(1, data[channel][frame] || 0));
        view.setInt16(at, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        at += 2;
      }
    }
    return { bytes: out, mime: 'audio/wav', ext: 'wav', name: stemOf(item.name) + '.wav', kind: 'audio' };
  }

  /* pdf ------------------------------------------------------------------- */
  async function pdfToCanvas(item) {
    const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.296/build/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.296/build/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: item.bytes }).promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas;
  }

  /* conversion ------------------------------------------------------------ */
  async function convertTo(item, key) {
    const stem = stemOf(item.name);
    if (item.kind === 'paint') {
      const canvas = await paintToCanvas(item);
      return imageOutput(canvas, key, stem);
    }
    if (item.kind === 'image') {
      const canvas = await imageToCanvas(item);
      return imageOutput(canvas, key, stem);
    }
    if (item.kind === 'pdf') {
      const canvas = await pdfToCanvas(item);
      return imageOutput(canvas, key, stem);
    }
    if (item.kind === 'audio') {
      if (key !== 'wav') throw new Error('Audio converts to WAV here.');
      return audioToWav(item);
    }

    const text = textOf(item);
    if (item.kind === 'form') {
      let raw;
      try { raw = JSON.parse(text); } catch (_) { throw new Error('This form file is not readable.'); }
      const form = FormStore.normalise(raw, item.name);
      if (key === 'csv') return { text: FormStore.csv(form), mime: 'text/csv', ext: 'csv', name: stem + '.csv', kind: 'text' };
      if (key === 'json') return { text: JSON.stringify(form, null, 2), mime: 'application/json', ext: 'json', name: stem + '.json', kind: 'text' };
      return { text: formToHtml(form), mime: 'text/html', ext: 'html', name: stem + '.html', kind: 'text' };
    }
    if (item.kind === 'chat') {
      let doc;
      try { doc = JSON.parse(text); } catch (_) { throw new Error('This chat file is not readable.'); }
      if (key === 'json') return { text: JSON.stringify(doc, null, 2), mime: 'application/json', ext: 'json', name: stem + '.json', kind: 'text' };
      if (key === 'txt') return { text: chatToText(doc), mime: 'text/plain', ext: 'txt', name: stem + '.txt', kind: 'text' };
      if (key === 'md') return { text: chatToMarkdown(doc), mime: 'text/markdown', ext: 'md', name: stem + '.md', kind: 'text' };
      return { text: chatToHtml(doc), mime: 'text/html', ext: 'html', name: stem + '.html', kind: 'text' };
    }
    if (item.kind === 'calendar') {
      let doc;
      try { doc = JSON.parse(text); } catch (_) { throw new Error('This calendar file is not readable.'); }
      if (key === 'csv') return { text: calendarCsv(doc), mime: 'text/csv', ext: 'csv', name: stem + '.csv', kind: 'text' };
      return { text: JSON.stringify(doc, null, 2), mime: 'application/json', ext: 'json', name: stem + '.json', kind: 'text' };
    }
    if (item.kind === 'csv') {
      if (key === 'json') return { text: JSON.stringify(parseCsv(text), null, 2), mime: 'application/json', ext: 'json', name: stem + '.json', kind: 'text' };
      if (key === 'csv') return { text, mime: 'text/csv', ext: 'csv', name: stem + '.csv', kind: 'text' };
      return { text, mime: 'text/plain', ext: 'txt', name: stem + '.txt', kind: 'text' };
    }
    if (item.kind === 'json') {
      let value;
      try { value = JSON.parse(text); } catch (_) { value = text; }
      const formatted = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
      return { text: formatted, mime: key === 'json' ? 'application/json' : 'text/plain', ext: key, name: stem + '.' + key, kind: 'text' };
    }
    if (item.kind === 'doc' || item.kind === 'html' || item.kind === 'md' || item.kind === 'text') {
      if (key === 'html') {
        if (item.kind === 'md') return { text: markdownToHtml(text, stem), mime: 'text/html', ext: 'html', name: stem + '.html', kind: 'text' };
        if (item.kind === 'doc' || item.kind === 'html') return { text, mime: 'text/html', ext: 'html', name: stem + '.html', kind: 'text' };
        return { text: textToHtml(text, stem), mime: 'text/html', ext: 'html', name: stem + '.html', kind: 'text' };
      }
      if (key === 'md') {
        if (item.kind === 'md') return { text, mime: 'text/markdown', ext: 'md', name: stem + '.md', kind: 'text' };
        if (item.kind === 'doc' || item.kind === 'html') return { text: htmlToMarkdown(text), mime: 'text/markdown', ext: 'md', name: stem + '.md', kind: 'text' };
        return { text, mime: 'text/markdown', ext: 'md', name: stem + '.md', kind: 'text' };
      }
      if (key === 'txt') {
        if (item.kind === 'doc' || item.kind === 'html') return { text: htmlToText(text), mime: 'text/plain', ext: 'txt', name: stem + '.txt', kind: 'text' };
        return { text, mime: 'text/plain', ext: 'txt', name: stem + '.txt', kind: 'text' };
      }
    }
    return { text, mime: 'text/plain', ext: 'txt', name: stem + '.txt', kind: 'text' };
  }

  async function convert() {
    if (!input) return;
    const key = format.value;
    convertButton.disabled = true;
    setStatus('Converting…');
    try {
      output = await convertTo(input, key);
      renderOutput();
      setStatus('Converted in this browser.', 'ok');
    } catch (err) {
      output = null;
      result.hidden = true;
      setStatus(err.message || 'The conversion failed.', 'error');
    } finally {
      convertButton.disabled = false;
    }
  }

  function outputBlob() {
    return output.bytes
      ? new Blob([output.bytes], { type: output.mime })
      : new Blob([output.text], { type: output.mime || 'text/plain;charset=utf-8' });
  }

  function renderOutput() {
    if (!output) return;
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = URL.createObjectURL(outputBlob());
    result.hidden = false;
    const size = output.bytes ? output.bytes.length : bytesOf(output.text);
    resultMeta.textContent = output.name + ' · ' + formatBytes(size);
    if (output.kind === 'image') {
      preview.innerHTML = `<img src="${outputUrl}" alt="Converted image">`;
    } else if (output.kind === 'audio') {
      preview.innerHTML = `<audio controls src="${outputUrl}"></audio>`;
    } else if (output.kind === 'pdf') {
      preview.innerHTML = `<iframe src="${outputUrl}" title="PDF preview"></iframe>`;
    } else if (output.ext === 'html') {
      preview.innerHTML = `<iframe sandbox="" title="HTML preview" srcdoc="${esc(output.text)}"></iframe>`;
    } else if (output.ext === 'md') {
      preview.innerHTML = `<div class="converter-markdown">${Markdown.render(output.text)}</div>`;
    } else {
      preview.innerHTML = `<pre>${esc(String(output.text || '').slice(0, 30000))}</pre>`;
    }
    saveButton.innerHTML = UI.icon('save') + 'Save to Yoph Suite';
    downloadButton.innerHTML = UI.icon('download') + 'Download';
    saveButton.disabled = false;
    downloadButton.disabled = false;
  }

  async function saveOutput() {
    if (!output) return;
    const stored = output.bytes ? dataUrlFor(output.bytes, output.mime) : output.text;
    const size = bytesOf(stored);
    if (size > LIMIT) return UI.toast('That result is over the 1 MB account limit.');
    const target = '/Converted/' + output.name.replace(/[\\/:*?"<>|]/g, '');
    const existing = VFS.stat(target) ? bytesOf(VFS.read(target) || '') : 0;
    if (usedBytes() - existing + size > LIMIT) return UI.toast('Saving it would take the account over 1 MB. Delete a file first.');
    if (!VFS.stat('/Converted')) await VFS.mkdir('/Converted');
    if (VFS.stat(target)) {
      const ok = await UI.confirm({
        title: 'Replace this file?',
        body: UI.esc(target) + ' already exists.',
        confirm: 'Replace',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await VFS.write(target, stored);
      updateUsage();
      UI.toast('Saved to ' + target);
    } catch (err) {
      UI.toast(err.message || 'Could not save the result.');
    }
  }

  function dataUrlFor(bytes, mime) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return 'data:' + (mime || 'application/octet-stream') + ';base64,' + btoa(binary);
  }

  function downloadOutput() {
    if (!output) return;
    const a = document.createElement('a');
    a.href = outputUrl;
    a.download = output.name;
    a.click();
  }

  /* Yoph picker ----------------------------------------------------------- */
  function picker() {
    const files = VFS.files().filter(path => !path.startsWith('/data/')).sort((a, b) => a.localeCompare(b));
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet converter-picker" role="dialog" aria-modal="true">
      <h2>Open from Yoph Suite</h2>
      <input class="input" id="converter-search" placeholder="Search files" style="margin:12px 0">
      <div class="converter-picker-list" id="converter-list"></div>
      <div class="actions"><button class="btn ghost" data-close="1" type="button">Cancel</button></div>
    </div>`;
    document.body.appendChild(scrim);
    const list = scrim.querySelector('#converter-list');
    const search = scrim.querySelector('#converter-search');
    const close = () => scrim.remove();
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const shown = files.filter(path => path.toLowerCase().includes(query));
      list.innerHTML = shown.length
        ? shown.map(path => `<button class="converter-pick" type="button" data-path="${esc(path)}">
            <span class="ic">${UI.icon(iconFor({ kind: typeOf(extOf(path), '') }))}</span>
            <span class="grow"><b>${esc(path.split('/').pop())}</b><small>${esc(path)}</small></span>
          </button>`).join('')
        : '<div class="empty">No matching files.</div>';
    };
    scrim.addEventListener('click', async event => {
      if (event.target === scrim || event.target.closest('[data-close]')) return close();
      const pick = event.target.closest('[data-path]');
      if (!pick) return;
      close();
      try { acceptInput(await fromYoph(pick.dataset.path)); }
      catch (err) { setStatus(err.message || 'That file could not be opened.', 'error'); }
    });
    search.addEventListener('input', draw);
    draw();
    search.focus();
  }

  /* wiring ---------------------------------------------------------------- */
  function wire() {
    document.getElementById('back').innerHTML = UI.icon('back');
    $('pick-file').innerHTML = UI.icon('upload') + 'Choose file';
    $('pick-yoph').innerHTML = UI.icon('files') + 'From Yoph Suite';
    $('drop-icon').innerHTML = UI.icon('sync', 28);
    $('clear-input').innerHTML = UI.icon('close');
    convertButton.innerHTML = UI.icon('sync') + 'Convert';

    $('pick-file').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
    $('pick-yoph').addEventListener('click', picker);
    $('clear-input').addEventListener('click', clearInput);
    convertButton.addEventListener('click', convert);
    saveButton.addEventListener('click', saveOutput);
    downloadButton.addEventListener('click', downloadOutput);
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      try { acceptInput(await fromFile(file)); }
      catch (err) { setStatus(err.message || 'That file could not be read.', 'error'); }
    });
    drop.addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
    drop.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); drop.click(); } });
    ['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, event => {
      event.preventDefault();
      drop.classList.add('over');
    }));
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async event => {
      event.preventDefault();
      drop.classList.remove('over');
      const file = event.dataTransfer.files && event.dataTransfer.files[0];
      if (!file) return;
      try { acceptInput(await fromFile(file)); }
      catch (err) { setStatus(err.message || 'That file could not be read.', 'error'); }
    });
    updateUsage();
  }

  UI.boot({ active: 'converter' }).then(wire);
})();
