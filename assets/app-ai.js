/* Yoph AI: chat list, thread, composer, tool activity. */
(() => {
  const thread = document.getElementById('thread');
  const chatsHost = document.getElementById('chats');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('send');
  const listEl = document.getElementById('chat-list');
  const scrim = document.getElementById('chat-scrim');
  const toggleBtn = document.getElementById('chats-toggle');
  const titleEl = document.getElementById('chat-title');
  const wide = matchMedia('(min-width: 981px)');

  let chat = null;
  let busy = false;
  let readOnly = false;
  let sharedBy = null;
  let pendingReveal = null;
  const REVEAL_WORDS = 3;

  /* rendering ------------------------------------------------------------ */
  const reducedMotion = () => document.documentElement.dataset.motion === 'reduced'
    || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* What the assistant is doing, in the words a person would use. The tool
     names themselves are the model's vocabulary, not the reader's. */
  const TOOL_WORDS = {
    list_files: 'Looking through your files',
    read_file: 'Reading',
    write_file: 'Writing',
    create_folder: 'Making a folder',
    rename_file: 'Renaming',
    delete_file: 'Deleting',
    read_help: 'Checking the help',
    list_chats: 'Looking at your chats',
    read_chat: 'Reading a chat',
    web_search: 'Searching the web',
    web_read: 'Reading a page',
    wiki: 'Checking Wikipedia',
    weather: 'Checking the weather',
    list_desktops: 'Looking for your computers',
    desktop_home: 'Finding your folders',
    desktop_list: 'Looking at your folders',
    desktop_read: 'Reading a file on your computer',
    desktop_write: 'Writing a file on your computer',
    desktop_mkdir: 'Making a folder on your computer',
    desktop_move: 'Moving something on your computer',
    desktop_delete: 'Deleting something on your computer',
    desktop_search: 'Searching your computer',
    list_planner: 'Looking at your planner',
    create_list: 'Making a list',
    rename_list: 'Renaming a list',
    delete_list: 'Deleting a list',
    add_task: 'Adding a task',
    update_task: 'Updating a task',
    complete_task: 'Ticking off a task',
    delete_task: 'Deleting a task',
    list_calendars: 'Looking at your calendars',
    create_calendar: 'Making a calendar',
    list_events: 'Looking at your calendar',
    add_event: 'Adding an event',
    update_event: 'Updating an event',
    move_event: 'Moving an event',
    delete_event: 'Deleting an event',
    list_forms: 'Looking at your forms',
    read_form: 'Reading a form',
    form_responses: 'Reading responses',
    edit_form: 'Editing a form',
  };

  function shortPath(value) {
    const parts = String(value || '').split(/[\\/]/).filter(Boolean);
    return parts.length > 1 ? parts.slice(-2).join('/') : (parts[0] || '');
  }

  function toolLabel(step) {
    const args = step.args || {};
    const words = TOOL_WORDS[step.name] || String(step.name || 'Working').replace(/_/g, ' ');
    const raw = args.path || args.new_path || args.query || args.chat || args.title || args.name || args.task || '';
    const target = /[\\/]/.test(String(raw)) ? shortPath(raw) : String(raw || '');
    return target ? words + ' ' + target : words;
  }

  function senderOf(person) {
    if (!person) return null;
    return {
      id: person.id,
      username: person.username,
      displayName: person.displayName,
      avatar: person.avatar,
    };
  }

  function bubbleHTML(message, reveal) {
    if (message.role === 'user') {
      /* The face belongs to the person who wrote this message, not the chat's
         owner. Old messages have no sender, so fall back to the owner in a
         shared chat and to the signed-in person otherwise. */
      const who = message.sender || sharedBy || (typeof Cloud !== 'undefined' ? Cloud.user : null);
      const face = who ? `<span class="bubble-face">${Cloud.avatar(who, 22)}</span>` : '';
      return `<div class="bubble-row user">${face}<div class="bubble user">${UI.esc(message.text)}</div></div>`;
    }
    if (message.role === 'tool') {
      const words = TOOL_WORDS[message.name] || String(message.name || 'Working').replace(/_/g, ' ');
      const target = toolLabel(message).slice(words.length).trim();
      return `<div class="tool-line">${UI.icon('check', 14)}<span>${UI.esc(words)}`
        + (target ? ` <span class="tool-target">${UI.esc(target)}</span>` : '') + '</span></div>';
    }
    if (message.role === 'error') return `<div class="bubble err">${UI.esc(message.text)}</div>`;
    return `<div class="bubble bot${reveal ? ' revealing' : ''}">${Markdown.render(message.text)}</div>`;
  }

  /* A new chat is a new start, so the words change with it. The pick is kept
     per chat, or the line would change on every repaint. */
  const GREETINGS = [
    name => `Let's jump in, ${name}.`,
    name => `Ready when you are, ${name}.`,
    name => `Let's dive in, ${name}.`,
    name => `What shall we make, ${name}?`,
    name => `Where do we start, ${name}?`,
  ];
  let greetingPick = 0;

  function greeting() {
    const person = typeof Cloud !== 'undefined' && Cloud.user ? Cloud.user : null;
    const name = person ? (person.displayName || person.username || '') : '';
    const line = GREETINGS[greetingPick % GREETINGS.length];
    return name ? line(name) : line('friend').replace(/, friend/, '');
  }

  function atBottom() {
    return thread.scrollHeight - thread.scrollTop - thread.clientHeight < 60;
  }

  function applyReveal() {
    const bubble = thread.querySelector('.bubble.bot.revealing');
    pendingReveal = null;
    if (!bubble) return;
    if (reducedMotion()) {
      bubble.classList.remove('revealing');
      return;
    }

    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    let index = 0;
    for (const node of nodes) {
      const fragment = document.createDocumentFragment();
      let group = [];
      let words = 0;
      const flush = () => {
        if (!group.length) return;
        const span = document.createElement('span');
        span.className = 'ai-word';
        span.style.setProperty('--i', String(index));
        span.textContent = group.join('');
        fragment.appendChild(span);
        group = [];
        words = 0;
        index += 1;
      };
      for (const part of node.nodeValue.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          if (words) group.push(part);
          else fragment.appendChild(document.createTextNode(part));
          continue;
        }
        group.push(part);
        words += 1;
        if (words >= REVEAL_WORDS) flush();
      }
      flush();
      node.parentNode.replaceChild(fragment, node);
    }
    bubble.classList.remove('revealing');
  }

  function renderThread() {
    if (!chat) return;
    const stick = atBottom();
    const revealIndex = pendingReveal && pendingReveal.chatId === chat.id
      ? chat.messages.indexOf(pendingReveal.message)
      : -1;
    const parts = [];

    if (AI.needsKey()) {
      parts.push(`<div class="card" style="max-width:520px">
        <h2 style="font-size:15px">Connect Yoph AI</h2>
        <p class="muted small" style="margin:8px 0 14px">Add a provider key in Settings.</p>
        <div class="row" style="gap:8px">
          <input class="input" id="key-inline" type="password" placeholder="Paste your API key" autocomplete="off">
          <button class="btn primary" id="key-save">Connect</button>
        </div>
        <p class="hint" style="margin-top:10px">The key is stored in this browser.</p>
      </div>`);
    }

    if (!chat.messages.length && !AI.needsKey()) {
      parts.push(`<div class="empty greeting">
        <span class="greeting-mark" aria-hidden="true">${UI.icon('sparkle')}</span>
        <div class="greeting-line">${UI.esc(greeting())}</div>
      </div>`);
    }

    parts.push(chat.messages.map((message, index) => bubbleHTML(message, index === revealIndex)).join(''));

    if (busy) {
      parts.push(`<div class="tool-line"><span class="muted">working…</span></div>`);
    }

    thread.innerHTML = parts.join('');
    /* New text arrives while you read: follow it only if you were at the end. */
    if (stick) thread.scrollTop = thread.scrollHeight;
    applyReveal();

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
    const list = AI.list().map(item => {
      const record = item.path ? VFS.meta(item.path) : null;
      const shared = record && record.access && record.access !== 'owner';
      return Object.assign({}, item, {
        sharedBy: shared && record.owner ? (record.owner.displayName || record.owner.username) : '',
      });
    });
    const head = `<button class="chat-item${chat && !list.find(c => c.id === chat.id) ? ' on' : ''}" data-id="__new" style="display:none"></button>`;
    chatsHost.innerHTML = head + (list.length ? list.map(item => `
      <div class="chat-item${chat && item.id === chat.id ? ' on' : ''}" data-id="${item.id}">
        <span class="t">${UI.esc(item.title)}${item.sharedBy ? `<span class="muted small"> · ${UI.esc(item.sharedBy)}</span>` : ''}</span>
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
        const ok = await UI.confirm({ title: 'Delete this chat?', body: 'Files it created are kept.', confirm: 'Delete', danger: true });
        if (!ok) return;
        AI.remove(id);
        if (chat && chat.id === id) {
          const wanted = new URLSearchParams(location.search).get('chat');
          const found = wanted ? AI.load(wanted) : null;
          chat = found || (AI.list()[0] ? AI.load(AI.list()[0].id) : AI.create());
        }
        renderChats();
        renderThread();
      });
    });
  }

  /* On a phone the chat list is a drawer over the thread, not a column. */
  function showList(open) {
    listEl.classList.toggle('open', open);
    scrim.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', String(open));
  }

  function setTitle(text) {
    if (titleEl) titleEl.textContent = text || 'Yoph AI';
  }

  /* chat lifecycle ------------------------------------------------------- */
  function composer() {
    input.readOnly = readOnly;
    input.placeholder = readOnly ? 'Read only' : 'Message Yoph AI';
    sendBtn.disabled = readOnly || busy;
    sendBtn.title = readOnly ? 'Read only' : 'Send';
    sendBtn.classList.toggle('is-readonly', readOnly);
  }

  function open(id) {
    const loaded = AI.load(id);
    if (!loaded) return;
    chat = loaded;
    pendingReveal = null;
    readOnly = Boolean(loaded.path) && !VFS.canWrite(loaded.path);
    sharedBy = null;
    if (loaded.path) {
      const record = VFS.meta(loaded.path);
      if (record && record.access && record.access !== 'owner') sharedBy = record.owner || null;
    }
    if (!chat.contents) chat.contents = rebuildContents(chat);
    history.replaceState(null, '', '?chat=' + encodeURIComponent(chat.id));
    setTitle(chat.title);
    showList(false);
    renderChats();
    renderThread();
    composer();
    if (wide.matches && !readOnly) input.focus();
    /* A shared chat is not in the cache, so the first pull is what says whether
       it can be written. Re-check once the account has answered. */
    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) {
      Cloud.whenSynced().then(() => {
        if (!chat || chat.id !== loaded.id || !chat.path) return;
        const now = !VFS.canWrite(chat.path);
        if (now === readOnly) return;
        readOnly = now;
        const record = VFS.meta(chat.path);
        sharedBy = record && record.access && record.access !== 'owner' ? record.owner || null : null;
        composer();
        renderThread();
      }, () => {});
    }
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
    greetingPick += 1;
    chat = { id: null, title: 'New chat', messages: [], contents: [] };
    pendingReveal = null;
    readOnly = false;
    sharedBy = null;
    composer();
    history.replaceState(null, '', location.pathname);
    setTitle('New chat');
    showList(false);
    renderChats();
    renderThread();
    if (wide.matches) input.focus();
  }

  /* sending -------------------------------------------------------------- */
  async function submit(text) {
    if (busy) return;
    if (readOnly) return UI.toast('This chat is read only.');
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
    const target = chat;
    target.messages.push({ role: 'user', text: message, sender: senderOf(Cloud.user) });
    target.contents.push({ role: 'user', parts: [{ text: message }] });
    busy = true;
    renderThread();
    renderChats();
    sendBtn.disabled = true;
    /* The answer is not written until it is whole, so say the page is holding
       something rather than let a tab close mid-run without a word. */
    if (UI.dirty) UI.dirty.mark('ai');

    let answer = null;
    try {
      const { reply, contents } = await AI.send({
        contents: target.contents,
        onEvent: event => {
          target.messages.push({ role: 'tool', name: event.name, args: event.args, result: event.result });
          if (chat === target) renderThread();
        },
      });
      target.contents = contents;
      answer = { role: 'model', text: reply };
      target.messages.push(answer);
    } catch (err) {
      target.messages.push({ role: 'error', text: err.message });
    } finally {
      busy = false;
      composer();
      if (UI.dirty) UI.dirty.clear('ai');
      try { AI.save(target); } catch (err) { UI.toast(err.message); }
      renderChats();
      if (chat === target) {
        if (answer) pendingReveal = { chatId: target.id, message: answer };
        renderThread();
      }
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
    const firstOrNew = () => {
      const first = AI.list()[0];
      if (first) open(first.id);
      else newChat();
    };
    /* The page opens on a fresh chat; the list is one click away. */
    if (!wanted) newChat();
    else if (AI.load(wanted)) open(wanted);
    else {
      /* A chat someone shared with you is not in the local copy, so the link
         only opens once the account has answered. Without this the page fell
         through to a fresh chat and the link looked broken. */
      const wait = typeof Cloud !== 'undefined' && Cloud.whenSynced
        ? Cloud.whenSynced(6000)
        : Promise.resolve(false);
      wait.then(() => {
        if (AI.load(wanted)) open(wanted);
        else {
          UI.toast('That chat is not in your files.');
          firstOrNew();
        }
      }, firstOrNew);
    }

    document.getElementById('new-chat').addEventListener('click', newChat);
    document.getElementById('new-chat-top').innerHTML = UI.icon('plus');
    document.getElementById('chats-toggle').innerHTML = UI.icon('more');
    document.getElementById('chats-close').innerHTML = UI.icon('close');
    toggleBtn.addEventListener('click', () => showList(!listEl.classList.contains('open')));
    document.getElementById('chats-close').addEventListener('click', () => showList(false));
    document.getElementById('new-chat-top').addEventListener('click', newChat);
    scrim.addEventListener('click', () => showList(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') showList(false); });
    wide.addEventListener('change', () => showList(false));

    sendBtn.addEventListener('click', () => submit());
    input.addEventListener('input', autoGrow);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    });

    document.addEventListener('ai-config', renderThread);
    document.addEventListener('vfs-ready', () => { if (chat) renderThread(); });
    /* A chat shared with you only arrives with the account, so the list is
       painted again once it has answered. */
    document.addEventListener('cloud-changed', () => { renderChats(); if (chat) renderThread(); });

    /* A question can arrive in the address: Yophuim's AI mode opens this page
       with one. It is put in the box straight away, so it is visible even when
       the account cannot answer yet, and sent once the account is known. The
       answer comes from the account, so a signed-out visitor is asked to sign
       in rather than left with a spinner. */
    const asked = (params.get('ask') || '').trim();
    if (asked) {
      input.value = asked;
      autoGrow();
      if (wide.matches) input.focus();
      const ask = () => {
        if (busy || !chat || chat.messages.length) return;
        if (typeof Cloud === 'undefined' || !Cloud.user) {
          UI.toast('Sign in to Yoph to ask this.');
          return;
        }
        input.value = asked;
        submit();
      };
      if (typeof Cloud !== 'undefined' && Cloud.user) ask();
      else if (typeof Cloud !== 'undefined' && Cloud.whenSynced) Cloud.whenSynced(6000).then(ask);
    }
  });
})();
