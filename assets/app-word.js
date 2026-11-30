/* Yoph Word — contenteditable document that saves into the cookie VFS. */
(() => {
  const paper = document.getElementById('paper');
  const title = document.getElementById('doc-title');
  const status = {
    pages: document.getElementById('stat-pages'),
    words: document.getElementById('stat-words'),
    chars: document.getElementById('stat-chars'),
    file: document.getElementById('stat-file'),
    cookie: document.getElementById('stat-cookie'),
  };
  let currentPath = null;
  let dirty = false;

  const slug = s => (s || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'document';

  function count() {
    const text = paper.innerText || '';
    const words = (text.trim().match(/\S+/g) || []).length;
    const chars = text.length;
    const pages = Math.max(1, Math.ceil(paper.scrollHeight / 1050));
    status.words.textContent = words + (words === 1 ? ' word' : ' words');
    status.chars.textContent = chars + (chars === 1 ? ' character' : ' characters');
    status.pages.textContent = 'Page 1 of ' + pages;
  }

  function markDirty() {
    dirty = true;
    status.file.textContent = (currentPath ? currentPath : 'unsaved') + ' •';
    status.cookie.textContent = UI.fmtBytes(VFS.usage().bytes) + ' in cookies';
  }

  function exec(cmd, arg) {
    document.execCommand(cmd, false, arg);
    paper.focus();
    markDirty();
  }

  function toMarkdown(html) {
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    const walk = node => {
      let out = '';
      node.childNodes.forEach(child => {
        if (child.nodeType === 3) { out += child.textContent; return; }
        const tag = child.tagName.toLowerCase();
        const inner = walk(child);
        if (tag === 'h1') out += '\n# ' + inner.trim() + '\n\n';
        else if (tag === 'h2') out += '\n## ' + inner.trim() + '\n\n';
        else if (tag === 'h3') out += '\n### ' + inner.trim() + '\n\n';
        else if (tag === 'p' || tag === 'div') out += inner.trim() + '\n\n';
        else if (tag === 'br') out += '\n';
        else if (tag === 'strong' || tag === 'b') out += '**' + inner + '**';
        else if (tag === 'em' || tag === 'i') out += '_' + inner + '_';
        else if (tag === 's' || tag === 'strike') out += '~~' + inner + '~~';
        else if (tag === 'a') out += '[' + inner + '](' + (child.getAttribute('href') || '') + ')';
        else if (tag === 'blockquote') out += inner.trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
        else if (tag === 'ul' || tag === 'ol') {
          child.querySelectorAll('li').forEach((li, i) => {
            out += (tag === 'ol' ? (i + 1) + '. ' : '- ') + li.textContent.trim() + '\n';
          });
          out += '\n';
        } else if (tag === 'hr') out += '\n---\n\n';
        else if (tag === 'table') {
          const rows = [...child.querySelectorAll('tr')].map(tr => [...tr.children].map(td => td.textContent.trim()));
          if (rows.length) {
            out += '| ' + rows[0].join(' | ') + ' |\n| ' + rows[0].map(() => '---').join(' | ') + ' |\n';
            rows.slice(1).forEach(r => { out += '| ' + r.join(' | ') + ' |\n'; });
            out += '\n';
          }
        } else out += inner;
      });
      return out;
    };
    return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function save() {
    const name = title.value.trim() || 'Untitled Document';
    const path = currentPath || '/documents/' + slug(name) + '.yophdoc';
    const payload = { app: 'yoph-word', version: 1, title: name, html: paper.innerHTML, savedAt: new Date().toISOString() };
    try {
      await VFS.write(path, JSON.stringify(payload, null, 2));
      currentPath = path;
      dirty = false;
      status.file.textContent = path;
      status.cookie.textContent = UI.fmtBytes(VFS.usage().bytes) + ' in cookies';
      UI.toast('Saved to ' + path);
    } catch (err) {
      UI.toast(err.message, 'bad');
    }
  }

  function loadDoc(doc, path) {
    title.value = doc.title || 'Untitled Document';
    paper.innerHTML = doc.html || '<p></p>';
    currentPath = path || null;
    dirty = false;
    status.file.textContent = path || 'not saved yet';
    count();
  }

  async function openPicker() {
    const docs = VFS.files().filter(p => p.startsWith('/documents/'));
    const list = docs.map(p => {
      const doc = VFS.readJSON(p, {});
      return `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">
        <div><b>${(doc.title || p.split('/').pop()).replace(/[<>&]/g, '')}</b><div class="dim mono">${p}</div></div>
        <span class="spacer"></span><button class="btn" data-open="${p}">Open</button>
      </div>`;
    }).join('') || '<p class="dim">No documents yet. Save one and it will appear here.</p>';

    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML = `<div class="modal card card-pad" style="width:min(560px,100%)">
      <h3>Open a document</h3>
      <p class="dim" style="font-size:12px;margin-bottom:10px">From the cookie file system</p>
      <div style="max-height:300px;overflow:auto">${list}</div>
      <div class="actions"><button class="btn" data-up>Upload .yophdoc / .md</button><button class="btn btn-ghost" data-x>Close</button></div>
    </div>`;
    back.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => {
      const path = btn.dataset.open;
      loadDoc(VFS.readJSON(path, {}), path);
      back.remove();
      UI.toast('Opened ' + path);
    });
    back.querySelector('[data-x]').onclick = () => back.remove();
    back.querySelector('[data-up]').onclick = () => { back.remove(); upload(); };
    back.onclick = e => { if (e.target === back) back.remove(); };
    document.body.appendChild(back);
  }

  function upload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.yophdoc,.md,.txt,.html';
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result);
        if (file.name.endsWith('.yophdoc')) {
          try { loadDoc(JSON.parse(text), null); title.value = JSON.parse(text).title || file.name; }
          catch (_) { UI.toast('That file is not a .yophdoc', 'bad'); }
        } else {
          const safe = text.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
          paper.innerHTML = safe.split(/\n{2,}/).map(p => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('');
          title.value = file.name.replace(/\.[^.]+$/, '');
          currentPath = null;
          count();
          markDirty();
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  document.getElementById('toolbar').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.cmd) exec(btn.dataset.cmd, btn.dataset.arg);
    if (btn.dataset.block) exec('formatBlock', '<' + btn.dataset.block + '>');
    if (btn.dataset.action === 'hr') exec('insertHorizontalRule');
    if (btn.dataset.action === 'print') window.print();
    if (btn.dataset.action === 'link') {
      UI.prompt({ title: 'Insert link', label: 'URL', value: 'https://', placeholder: 'https://example.com', confirm: 'Insert' })
        .then(url => { if (url) exec('createLink', url); });
    }
    if (btn.dataset.action === 'table') {
      UI.prompt({ title: 'Insert table', label: 'Columns x rows', value: '3x3', confirm: 'Insert' }).then(size => {
        if (!size) return;
        const [c, r] = size.toLowerCase().split('x').map(n => Math.max(1, Math.min(12, parseInt(n, 10) || 0)));
        let html = '<table><tbody>';
        for (let i = 0; i < r; i++) {
          html += '<tr>' + Array.from({ length: c }, () => i === 0 ? '<th>Header</th>' : '<td>&nbsp;</td>').join('') + '</tr>';
        }
        html += '</tbody></table><p><br></p>';
        exec('insertHTML', html);
      });
    }
  });

  document.getElementById('btn-save').onclick = save;
  document.getElementById('btn-open').onclick = openPicker;

  paper.addEventListener('input', () => { count(); markDirty(); });
  title.addEventListener('input', markDirty);
  document.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); exec('bold'); }
    if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); exec('italic'); }
    if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); window.print(); }
  });
  window.addEventListener('beforeunload', e => {
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  UI.boot().then(() => {
    UI.mountTopbar({
      title: 'Word',
      sub: 'a page that stays in your browser',
      actions: `<button class="btn" id="tb-md">Markdown</button><button class="btn" id="tb-dl">Download</button>`,
    });
    document.getElementById('tb-md').onclick = () => download(slug(title.value) + '.md', toMarkdown(paper.innerHTML), 'text/markdown');
    document.getElementById('tb-dl').onclick = () => download(slug(title.value) + '.yophdoc',
      JSON.stringify({ app: 'yoph-word', version: 1, title: title.value, html: paper.innerHTML, savedAt: new Date().toISOString() }, null, 2),
      'application/json');
    count();
    status.cookie.textContent = UI.fmtBytes(VFS.usage().bytes) + ' in cookies';
    UI.renderMeter();
  });
})();
