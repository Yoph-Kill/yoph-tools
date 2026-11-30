/* Yoph AI: chat list, thread, composer, tool activity. */
(() => {
  const thread = document.getElementById('thread');
  const chatsHost = document.getElementById('chats');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('send');
  const suggestions = document.getElementById('suggestions');

  const SUGGESTIONS = [
    'Write a one-page project brief for a redesign',
    'Add three tasks to the planner',
    'Summarise my documents into a single page',
    'What files do I have?',
  ];

  let chat = null;
  let busy = false;

  /* rendering ------------------------------------------------------------ */
  function inline(text) {
    return UI.esc(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  }

  function toolLabel(step) {
    const names = {
      list_files: 'looked at', read_file: 'read', write_file: 'wrote',
      create_folder: 'created', rename_file: 'moved', delete_file: 'deleted',
    };
    const target = step.args.path || step.args.new_path || '';
    return (names[step.name] || step.name) + ' ' + target;
  }

  function bubbleHTML(message) {
    if (message.role === 'user') return `<div class="bubble user">${UI.esc(message.text)}</div>`;
    if (message.role === 'tool') {
      return `<div class="tool-line">${UI.icon('check', 14)}<span>${UI.esc(toolLabel(message))}</span></div>`;
    }
    if (message.role === 'error') return `<div class="bubble err">${UI.esc(message.text)}</div>`;
    return `<div class="bubble bot">${inline(message.text)}</div>`;
  }

  function renderThread() {
    if (!chat) return;
    const parts = [];

    if (AI.needsKey()) {
      parts.push(`<div class="card" style="max-width:520px">
        <h2 style="font-size:15px">Connect Yoph AI</h2>
        <p class="muted small" style="margin:8px 0 14px">The assistant runs on Gemini. Add a Google AI Studio key once and it stays in this browser.</p>
        <div class="row" style="gap:8px">
          <input class="input" id="key-inline" type="password" placeholder="Paste your API key" autocomplete="off">
          <button class="btn primary" id="key-save">Connect</button>
        </div>
        <p class="hint" style="margin-top:10px">You can change the key, model and file access later in Settings.</p>
      </div>`);
    }

    if (!chat.messages.length && !AI.needsKey()) {
      parts.push(`<div class="empty" style="border:0;padding:36px 10px">
        ${UI.icon('sparkle')}
        <div>Ask for something. I can read your files, write new ones, and change what is already there.</div>
      </div>`);
    }

    parts.push(chat.messages.map(bubbleHTML).join(''));

    if (busy) {
      parts.push(`<div class="tool-line"><span class="muted">working…</span></div>`);
    }

    thread.innerHTML = parts.join('');
    suggestions.hidden = chat.messages.length > 0;

    const keySave = document.getElementById('key-save');
    if (keySave) {
      const keyInput = document.getElementById('key-inline');
      const connect = () => {
        const value = keyInput.value.trim();
        if (!value) return UI.toast('Paste a key first.');
        UI.saveAIConfig({ key: value });
        UI.toast('Key saved');
        renderThread();
        renderChats();
      };
      keySave.addEventListener('click', connect);
      keyInput.addEventListener('keydown', e => { if (e.key === 'Enter') connect(); });
    }
  }

  function renderChats() {
    const list = AI.list();
    const head = `<button class="chat-item${chat && !list.find(c => c.id === chat.id) ? ' on' : ''}" data-id="__new" style="display:none"></button>`;
    chatsHost.innerHTML = head + (list.length ? list.map(item => `
      <div class="chat-item${chat && item.id === chat.id ? ' on' : ''}" data-id="${item.id}">
        <span class="t">${UI.esc(item.title)}</span>
        <button class="x" data-del="${item.id}" title="Delete chat">${UI.icon('close', 14)}</button>
      </div>`).join('') : `<div class="muted small" style="padding:8px 10px">No chats yet.</div>`);

    chatsHost.querySelectorAll('[data-id]').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('[data-del]')) return;
        open(el.dataset.id);
      });
    });

    chatsHost.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const id = btn.dataset.del;
        const ok = await UI.confirm({ title: 'Delete this chat?', body: 'The conversation is removed. Files it made stay.', confirm: 'Delete', danger: true });
        if (!ok) return;
        AI.remove(id);
        if (chat && chat.id === id) {
          chat = AI.list()[0] ? AI.load(AI.list()[0].id) : AI.create();
        }
        renderChats();
        renderThread();
      });
    });
  }

  /* chat lifecycle ------------------------------------------------------- */
  function open(id) {
    const loaded = AI.load(id);
    if (!loaded) return;
    chat = loaded;
    if (!chat.contents) chat.contents = rebuildContents(chat);
    history.replaceState(null, '', '?chat=' + encodeURIComponent(chat.id));
    renderChats();
    renderThread();
    input.focus();
  }

  function rebuildContents(target) {
    const contents = [];
    for (const m of target.messages || []) {
      if (m.role === 'user') contents.push({ role: 'user', parts: [{ text: m.text }] });
      if (m.role === 'model') contents.push({ role: 'model', parts: [{ text: m.text }] });
    }
    return contents;
  }

  function newChat() {
    chat = { id: null, title: 'New chat', messages: [], contents: [] };
    history.replaceState(null, '', location.pathname);
    renderChats();
    renderThread();
    input.focus();
  }

  /* sending -------------------------------------------------------------- */
  async function submit(text) {
    if (busy) return;
    const message = (text || input.value).trim();
    if (!message) return;
    if (AI.needsKey()) return UI.toast('Add a key first.');

    input.value = '';
    autoGrow();
    if (!chat.id) {
      const created = AI.create();
      chat.id = created.id;
      history.replaceState(null, '', '?chat=' + encodeURIComponent(chat.id));
    }
    chat.messages.push({ role: 'user', text: message });
    chat.contents.push({ role: 'user', parts: [{ text: message }] });
    busy = true;
    renderThread();
    renderChats();
    sendBtn.disabled = true;

    try {
      const { reply, contents } = await AI.send({
        contents: chat.contents,
        onEvent: event => {
          chat.messages.push({ role: 'tool', name: event.name, args: event.args, result: event.result });
          renderThread();
        },
      });
      chat.contents = contents;
      chat.messages.push({ role: 'model', text: reply });
    } catch (err) {
      chat.messages.push({ role: 'error', text: err.message });
    } finally {
      busy = false;
      sendBtn.disabled = false;
      AI.save(chat);
      renderThread();
      renderChats();
    }
  }

  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
  }

  /* start ---------------------------------------------------------------- */
  UI.boot().then(() => {
    sendBtn.innerHTML = UI.icon('send');
    document.getElementById('new-chat').innerHTML = UI.icon('plus');

    const params = new URLSearchParams(location.search);
    const wanted = params.get('chat');
    if (wanted && AI.load(wanted)) open(wanted);
    else {
      const first = AI.list()[0];
      if (first) open(first.id);
      else newChat();
    }

    document.getElementById('new-chat').addEventListener('click', newChat);

    suggestions.innerHTML = SUGGESTIONS.map(s => `<button class="suggestion">${UI.esc(s)}</button>`).join('');
    suggestions.querySelectorAll('.suggestion').forEach(btn => {
      btn.addEventListener('click', () => submit(btn.textContent));
    });

    sendBtn.addEventListener('click', () => submit());
    input.addEventListener('input', autoGrow);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    });

    document.addEventListener('ai-config', renderThread);
    document.addEventListener('vfs-ready', () => { if (chat) renderThread(); });
  });
})();
