/* Chats: group conversation list and the open thread. */
(() => {
  let blankHome = '';
  const state = {
    chats: [],
    painted: false,   // the list has replaced its skeleton at least once
    current: null,
    info: null,
    query: '',
    aiBusy: false,
    aiChat: '',
    stick: true,
    timer: 0,
    mention: null,
    replyTo: null,
    infoLoading: false,
    loading: false,
    opening: false,
    polling: false,
    refreshing: false,
    openToken: 0,
  };
  const INFO_TTL = 60 * 1000;
  const infoCache = new Map();
  const infoRequests = new Map();
  const imageCache = new Map();

  const el = id => document.getElementById(id);
  const me = () => Cloud.user || { id: '', username: '', displayName: 'You', avatar: {} };
  const esc = text => UI.esc(text);
  /* A phone or tablet, where a camera is worth offering and a row of four
     buttons does not fit. A laptop with a mouse says no even if it has a
     touch screen, because the person is using a keyboard. */
  const touchOnly = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  let bgKeys = [];

  function applyChatBackground(background) {
    const main = el('chats-main');
    if (!main) return;
    for (const key of bgKeys) main.style.removeProperty(key);
    bgKeys = [];
    const vars = Chats.backgroundVars(background);
    for (const [key, value] of Object.entries(vars)) main.style.setProperty(key, value);
    bgKeys = Object.keys(vars);
  }

  function groupAvatar(icon, size, label) {
    const px = size || 38;
    const ref = icon && icon.image;
    const image = Cloud.avatarImage(ref);
    const fileId = image ? '' : Cloud.avatarFileId(ref);
    const emoji = (icon && icon.emoji) || '💬';
    return `<span class="avatar chats-avatar${image || fileId ? ' has-photo' : ''}" style="--av:${esc(icon && icon.color || Chats.COLORS[0])};width:${px}px;height:${px}px;font-size:${Math.round(px * 0.5)}px" title="${esc(label || '')}" aria-hidden="true"><span class="avatar-fallback">${esc(emoji)}</span>${image || fileId
      ? `<img class="avatar-photo"${fileId ? ` data-avatar-file="${esc(fileId)}"` : ` src="${esc(image)}"`} alt="" onerror="this.parentNode.classList.remove('has-photo');this.remove()">`
      : ''}</span>`;
  }

  function iconPhotoMarkup(prefix, usePhoto) {
    return `<div class="icon-photo">
        <div class="icon-photo-row">
          <span class="set-label">Use a photo</span>
          <button class="switch${usePhoto ? ' on' : ''}" id="${prefix}-photo-toggle" type="button" role="switch" aria-checked="${usePhoto}" aria-label="Use a photo"><span></span></button>
        </div>
        <div class="icon-photo-tools" id="${prefix}-photo-tools"${usePhoto ? '' : ' hidden'}>
          <button class="btn outline sm" id="${prefix}-photo-upload" type="button">Upload image</button>
          ${touchOnly() ? `<button class="btn outline sm" id="${prefix}-photo-camera" type="button">Take photo</button>` : ''}
          <button class="btn ghost sm" id="${prefix}-photo-remove" type="button">Remove</button>
          <div class="hint">Cropped square, converted to WebP and compressed.</div>
        </div>
        <input type="file" id="${prefix}-photo-file" accept="image/*" hidden>
        ${touchOnly() ? `<input type="file" id="${prefix}-photo-camera-file" accept="image/*" capture="environment" hidden>` : ''}
      </div>`;
  }

  function wireIconPhoto(box, prefix, state, paint) {
    const toggle = box.root.querySelector('#' + prefix + '-photo-toggle');
    const tools = box.root.querySelector('#' + prefix + '-photo-tools');
    const upload = box.root.querySelector('#' + prefix + '-photo-upload');
    const camera = box.root.querySelector('#' + prefix + '-photo-camera');
    const file = box.root.querySelector('#' + prefix + '-photo-file');
    const cameraFile = box.root.querySelector('#' + prefix + '-photo-camera-file');
    const setPhoto = on => {
      state.usePhoto = on;
      toggle.classList.toggle('on', state.usePhoto);
      toggle.setAttribute('aria-checked', String(state.usePhoto));
      tools.hidden = !state.usePhoto;
      paint();
    };
    const useFile = async (picked, button) => {
      if (!picked) return;
      button.disabled = true;
      const label = button.textContent;
      button.textContent = 'Preparing…';
      const done = UI.busy('Uploading image…');
      try {
        const prepared = await ImageTools.profile(picked);
        state.photo = prepared.content;
        setPhoto(true);
      } catch (err) {
        UI.toast(err.message || 'That image could not be used.');
      } finally {
        done();
        button.disabled = false;
        button.textContent = label;
      }
    };
    const fromInput = source => {
      const picked = source.files && source.files[0];
      source.value = '';
      if (picked) useFile(picked, camera && source === cameraFile ? camera : upload);
    };
    toggle.addEventListener('click', () => setPhoto(!state.usePhoto));
    upload.addEventListener('click', () => file.click());
    file.addEventListener('change', () => fromInput(file));
    if (camera) {
      camera.addEventListener('click', async () => {
        if (typeof CameraCapture === 'undefined') return cameraFile.click();
        camera.disabled = true;
        camera.textContent = 'Opening…';
        try {
          const shot = await CameraCapture.take();
          if (shot) await useFile(shot, camera);
        } catch (_) {
          cameraFile.click();
        } finally {
          if (camera.isConnected) {
            camera.disabled = false;
            camera.textContent = 'Take photo';
          }
        }
      });
      cameraFile.addEventListener('change', () => fromInput(cameraFile));
    }
    box.root.querySelector('#' + prefix + '-photo-remove').addEventListener('click', () => {
      state.photo = '';
      setPhoto(false);
    });
  }

  function personAvatar(message, size) {
    if (message.kind === 'ai' || message.authorId === 'ai') {
      const px = size || 26;
      return `<span class="avatar chats-ai-face" style="--av:${Chats.AI_COLOR};width:${px}px;height:${px}px;font-size:${Math.round(px * 0.5)}px" aria-hidden="true">✦</span>`;
    }
    const fallback = message.authorId === me().id ? me().avatar : { color: '#9aa0a6', emoji: '?' };
    return Cloud.avatar({
      displayName: message.authorName,
      username: message.authorUsername,
      avatar: message.avatar || fallback,
    }, size || 26);
  }

  function when(stamp) {
    const date = new Date(Number(stamp) || Date.now());
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return UI.fmtTime(date);
    return UI.fmtDate(date);
  }

  function base(path) {
    return path.slice(path.lastIndexOf('/') + 1);
  }

  function iconFor(path) {
    if (/\.(yophdoc|md)$/i.test(path)) return 'word';
    if (/\.yophpaint$/i.test(path)) return 'paint';
    if (/\.txt$/i.test(path)) return 'text';
    return 'file';
  }

  function openSheet(html, cls) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet ${cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(scrim);
    const close = () => {
      scrim.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    scrim.addEventListener('click', event => {
      if (event.target === scrim || event.target.closest('[data-close]')) close();
    });
    return { root: scrim, body: scrim.querySelector('.body'), close };
  }

  function handleError(err) {
    UI.toast(err && err.message ? err.message : 'Something went wrong.');
  }

  function cachedInfo(chat) {
    const hit = chat && infoCache.get(chat.id);
    if (!hit) return null;
    if (Date.now() - hit.at > INFO_TTL) {
      infoCache.delete(chat.id);
      return null;
    }
    return hit.info;
  }

  function rememberInfo(chat, info) {
    if (chat && info) infoCache.set(chat.id, { info, at: Date.now() });
  }

  function loadInfo(chat) {
    if (infoRequests.has(chat.id)) return infoRequests.get(chat.id);
    const request = Chats.members(chat)
      .then(info => {
        rememberInfo(chat, info);
        return info;
      })
      .finally(() => infoRequests.delete(chat.id));
    infoRequests.set(chat.id, request);
    return request;
  }

  function listSignature(chats) {
    return (chats || []).map(chat => [
      chat.id, chat.name, chat.icon && chat.icon.color, chat.icon && chat.icon.emoji,
      chat.background, chat.updatedAt, chat.seq, chat.lastMessage && chat.lastMessage.id,
    ].join(':')).join('|');
  }

  function chatSignature(chat) {
    if (!chat) return '';
    return [
      chat.id, chat.name, chat.icon && chat.icon.color, chat.icon && chat.icon.emoji,
      chat.background, chat.updatedAt, chat.seq, (chat.messages || []).length,
      chat.lastMessage && chat.lastMessage.id,
    ].join(':');
  }

  function markActive() {
    const path = state.current && state.current.path;
    document.querySelectorAll('#chats-list .chats-row').forEach(row => {
      row.classList.toggle('on', Boolean(path) && row.dataset.path === path);
    });
  }

  /* list ---------------------------------------------------------------- */
  function renderList() {
    const needle = state.query.trim().toLowerCase();
    const rows = state.chats.filter(chat => {
      if (!needle) return true;
      const last = Chats.lastMessage(chat);
      return chat.name.toLowerCase().includes(needle)
        || (last && String(last.text || '').toLowerCase().includes(needle));
    });

    const list = el('chats-list');
    if (!rows.length) {
      list.innerHTML = `<div class="chats-list-empty">${UI.icon('chat', 24)}<div>${state.chats.length ? 'No chats match.' : 'No group chats yet.'}</div></div>`;
    } else {
      const myId = me().id;
      list.innerHTML = rows.map(chat => {
        const last = Chats.lastMessage(chat);
        let preview = 'No messages yet';
        if (last) {
          if (last.kind === 'image') preview = 'Shared an image';
          else if (last.kind === 'file') preview = 'Shared “' + ((last.file && last.file.name) || 'a file') + '”';
          else if (last.kind === 'system') preview = last.text;
          else preview = (last.authorId === myId ? 'You: ' : '') + (last.text || '');
        }
        const muted = Chats.isMuted(chat.id);
        return `<button class="chats-row${state.current && state.current.id === chat.id ? ' on' : ''}" type="button" data-path="${esc(chat.path)}">
          ${groupAvatar(chat.icon, 38, chat.name)}
          <span class="chats-row-text">
            <span class="chats-row-top"><b>${esc(chat.name)}</b><small>${last ? when(last.at) : ''}</small></span>
            <span class="chats-row-preview">${muted ? UI.icon('notificationsOff', 12) : ''}<span>${esc(preview)}</span></span>
          </span>
        </button>`;
      }).join('');
      list.querySelectorAll('[data-path]').forEach(button => {
        button.addEventListener('click', () => openChat(button.dataset.path));
      });
    }

    const count = el('chats-count');
    if (count) count.textContent = state.chats.length === 1 ? '1 group' : state.chats.length + ' groups';
  }

  /* open thread --------------------------------------------------------- */
  async function openChat(path, options) {
    const chat = Chats.read(path) || Chats.find(path);
    if (!chat) {
      UI.toast('That chat is no longer here.');
      return;
    }
    const token = ++state.openToken;
    const info = cachedInfo(chat);
    state.current = chat;
    if (typeof ChatNotify !== 'undefined') ChatNotify.markSeen(chat);
    state.info = info;
    state.infoLoading = !info;
    state.loading = !(chat.messages && chat.messages.length);
    state.opening = true;
    state.stick = true;
    state.replyTo = null;
    closeMentions();
    document.getElementById('chats-shell').classList.add('thread-open');
    if (!(options && options.keepUrl)) {
      const current = new URLSearchParams(location.search).get('group');
      if (current !== chat.path) {
        try { history.pushState({ chatsGroup: chat.path }, '', 'chats.html?group=' + encodeURIComponent(chat.path)); } catch (_) {}
      }
    }
    renderMain();
    markActive();

    const infoPromise = loadInfo(chat).catch(err => {
      if (!err || err.code !== 401) handleError(err);
      return null;
    });
    const refreshPromise = Chats.refresh(chat, { initial: !(chat.messages && chat.messages.length) })
      .catch(err => {
        if (!err || err.code !== 401) handleError(err);
        return null;
      });

    try {
      const [freshInfo, fresh] = await Promise.all([infoPromise, refreshPromise]);
      if (token !== state.openToken || !state.current || state.current.id !== chat.id) return;
      if (freshInfo) state.info = freshInfo;
      if (fresh) {
        state.current = fresh;
        if (typeof ChatNotify !== 'undefined') ChatNotify.markSeen(fresh);
      }
      state.infoLoading = false;
      state.loading = false;
      state.stick = true;
      renderMain();
      markActive();
    } finally {
      if (token === state.openToken) state.opening = false;
    }
  }

  function closeChat(options) {
    state.openToken += 1;
    state.opening = false;
    state.current = null;
    state.info = null;
    state.infoLoading = false;
    state.loading = false;
    state.replyTo = null;
    closeMentions();
    document.getElementById('chats-shell').classList.remove('thread-open');
    if (blankHome) el('chats-blank').innerHTML = blankHome;
    if (!(options && options.keepUrl)) {
      if (history.state && history.state.chatsGroup) history.back();
      else try { history.replaceState(null, '', 'chats.html'); } catch (_) {}
    }
    renderMain();
    renderList();
  }

  function renderMain() {
    const blank = el('chats-blank');
    const thread = el('chats-thread');
    if (!state.current) {
      applyChatBackground('');
      blank.hidden = false;
      thread.hidden = true;
      return;
    }
    applyChatBackground(state.current.background);
    blank.hidden = true;
    thread.hidden = false;
    renderHead();
    renderReply();
    renderMessages();
  }

  function renderHead() {
    const chat = state.current;
    if (!chat) return;
    const info = state.info;
    const infoPending = !info && state.infoLoading;
    const infoMissing = !info && !state.infoLoading;
    el('chats-avatar').innerHTML = groupAvatar(chat.icon, 42, chat.name);
    el('chats-name').textContent = chat.name;
    if (infoPending) {
      el('chats-meta').textContent = 'Loading group…';
    } else if (infoMissing) {
      el('chats-meta').textContent = 'Group details unavailable';
    } else {
      const admin = info.admin ? Cloud.nameOf(info.admin) : (chat.adminName || 'Admin');
      const count = info.count;
      el('chats-meta').textContent = count + (count === 1 ? ' person' : ' people') + ' · Admin ' + admin
        + (count < Chats.MIN_MEMBERS ? ' · add someone to start' : '');
    }

    const muted = Chats.isMuted(chat.id);
    const mute = el('chats-mute');
    mute.innerHTML = UI.icon(muted ? 'notificationsOff' : 'notifications');
    mute.title = muted ? 'Unmute notifications' : 'Mute notifications';
    mute.setAttribute('aria-label', mute.title);

    const canTalk = Boolean(info) && info.count >= Chats.MIN_MEMBERS;
    const input = el('chats-input');
    input.disabled = !canTalk;
    input.placeholder = infoPending
      ? 'Loading group…'
      : infoMissing
        ? 'Group details unavailable'
        : info.count < Chats.MIN_MEMBERS
          ? 'Add someone to start chatting.'
          : 'Message the group…';
    el('chats-send').disabled = !canTalk;
    el('chats-file').disabled = !canTalk;
    if (el('chats-image')) el('chats-image').disabled = !canTalk;
  }

  function renderReply() {
    const bar = el('chats-reply');
    if (!bar) return;
    const message = state.replyTo;
    if (!message || !state.current) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    const text = message.kind === 'image'
      ? 'Shared an image'
      : message.kind === 'file'
        ? 'Shared “' + ((message.file && message.file.name) || 'a file') + '”'
        : String(message.text || '').slice(0, 140);
    bar.innerHTML = `<div class="chats-reply-line"><b>${esc(message.authorId === me().id ? 'You' : message.authorName)}</b><span>${esc(text)}</span></div>
      <button class="btn icon sm" type="button" data-reply-cancel title="Cancel reply" aria-label="Cancel reply">${UI.icon('close')}</button>`;
    bar.hidden = false;
  }

  function scrollBottom() {
    const box = el('chats-messages');
    box.scrollTop = box.scrollHeight;
  }

  function formatText(text) {
    return linkedText(text);
  }

  function mentionHtml(text) {
    return text.replace(/(^|\s)(@[a-z0-9][a-z0-9._-]{2,23})/gi, (all, before, mention) => before + '<span class="mention">' + mention + '</span>');
  }

  function trimLink(url) {
    let out = url.replace(/[.,!?;:]+$/, '');
    while (/\)$/.test(out) && (out.match(/\(/g) || []).length < (out.match(/\)/g) || []).length) out = out.slice(0, -1);
    return out;
  }

  function linkHtml(url) {
    const href = /^www\./i.test(url) ? 'https://' + url : url;
    let external = true;
    try { external = new URL(href, location.href).origin !== location.origin; } catch (_) { return esc(url); }
    return `<a href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(url)}</a>`;
  }

  function linkedText(text) {
    const raw = String(text || '');
    let out = '';
    let last = 0;
    const pattern = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
    let match;
    while ((match = pattern.exec(raw))) {
      const url = trimLink(match[0]);
      if (!url) continue;
      out += mentionHtml(esc(raw.slice(last, match.index))) + linkHtml(url);
      last = match.index + url.length;
      pattern.lastIndex = last;
    }
    return out + mentionHtml(esc(raw.slice(last)));
  }

  function sameChain(previous, message) {
    if (!previous || !message) return false;
    if (previous.kind === 'system' || message.kind === 'system') return false;
    if (previous.authorId !== message.authorId) return false;
    if ((previous.kind === 'ai') !== (message.kind === 'ai')) return false;
    return Math.abs(Number(message.at) - Number(previous.at)) <= 5 * 60 * 1000;
  }

  function mentionCandidates() {
    const seen = new Set();
    const out = [];
    const add = (user, ai) => {
      const username = String(user && user.username || '').toLowerCase();
      if (!username || seen.has(username)) return;
      seen.add(username);
      out.push({
        username,
        name: ai ? 'Yoph AI' : Cloud.nameOf(user),
        ai: Boolean(ai),
        user,
      });
    };
    if (state.info) {
      add(state.info.admin, false);
      state.info.people.forEach(person => add(person.user, false));
    }
    add({ username: 'yophai', displayName: 'Yoph AI', avatar: { color: Chats.AI_COLOR, emoji: '✦' } }, true);
    return out;
  }

  function mentionContext() {
    const input = el('chats-input');
    const caret = input.selectionStart;
    if (caret == null) return null;
    const before = input.value.slice(0, caret);
    const match = before.match(/(^|[\s([{])@([a-z0-9._-]*)$/i);
    if (!match) return null;
    return {
      start: caret - match[2].length - 1,
      end: caret,
      query: match[2].toLowerCase(),
    };
  }

  function closeMentions() {
    state.mention = null;
    const box = el('chats-mentions');
    if (box) {
      box.hidden = true;
      box.innerHTML = '';
    }
    el('chats-input').setAttribute('aria-expanded', 'false');
  }

  function renderMentions() {
    const box = el('chats-mentions');
    const mention = state.mention;
    if (!mention || !mention.items.length) return closeMentions();
    box.innerHTML = mention.items.map((item, index) => `<button class="chats-mention${index === mention.index ? ' on' : ''}" type="button" role="option" aria-selected="${index === mention.index}" data-mention="${esc(item.username)}">
      ${item.ai
        ? `<span class="avatar chats-ai-face chats-mention-face" style="--av:${Chats.AI_COLOR}" aria-hidden="true">✦</span>`
        : Cloud.avatar(item.user, 26)}
      <span class="grow"><b>${esc(item.name)}</b><small>@${esc(item.username)}</small></span>
      ${item.ai ? '<span class="badge">AI</span>' : ''}
    </button>`).join('');
    box.hidden = false;
    el('chats-input').setAttribute('aria-expanded', 'true');
  }

  function updateMentions() {
    const context = mentionContext();
    if (!context) return closeMentions();
    const items = mentionCandidates()
      .filter(item => item.username.startsWith(context.query) || item.name.toLowerCase().includes(context.query))
      .slice(0, 7);
    if (!items.length) return closeMentions();
    const previous = state.mention;
    const index = previous && previous.query === context.query ? Math.min(previous.index, items.length - 1) : 0;
    state.mention = { context, items, index, query: context.query };
    renderMentions();
  }

  function chooseMention(index) {
    const mention = state.mention;
    if (!mention) return;
    const item = mention.items[index];
    if (!item) return;
    const input = el('chats-input');
    const after = input.value.slice(mention.context.end);
    const spacer = /^\s/.test(after) ? '' : ' ';
    const inserted = '@' + item.username + spacer;
    input.value = input.value.slice(0, mention.context.start) + inserted + after;
    const caret = mention.context.start + inserted.length;
    input.setSelectionRange(caret, caret);
    closeMentions();
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
    input.focus();
  }

  function findMessage(id) {
    return state.current ? (state.current.messages || []).find(message => message.id === id) : null;
  }

  function quoteFor(message) {
    if (!message.replyTo) return '';
    const target = findMessage(message.replyTo);
    const name = target ? (target.authorId === me().id ? 'You' : target.authorName) : 'a message';
    const text = target
      ? (target.kind === 'file' ? 'Shared a file' : String(target.text || '').slice(0, 120))
      : 'Replying to a message';
    return `<div class="chats-quote"><b>${esc(name)}</b><span>${esc(text)}</span></div>`;
  }

  function messageBody(message) {
    const quote = quoteFor(message);
    if (message.kind === 'image') {
      const file = message.file || {};
      return `${quote}<button class="chats-image" type="button" data-chat-image="${esc(file.fileId || '')}" data-image-name="${esc(file.name || 'image')}" title="Open image" aria-label="Open ${esc(file.name || 'image')}">
        <img alt="${esc(file.name || 'Shared image')}" loading="lazy">
        <span class="chats-image-loading sk" aria-hidden="true"></span>
      </button>`;
    }
    if (message.kind === 'file') {
      const file = message.file || {};
      const mode = file.mode === 'edit' ? 'Can edit' : 'Can view';
      const rawText = String(message.text || '');
      const match = /share\.html\?t=([^\s&]+)/.exec(rawText);
      const token = file.token || (match ? decodeURIComponent(match[1]) : '');
      const cut = match ? rawText.lastIndexOf(' · ', match.index) : -1;
      const label = file.name || (cut > 0 ? rawText.slice(0, cut).trim() : '');
      return `${quote}<div class="chats-file-card">
        <span class="ic">${UI.icon(iconFor(label || ''))}</span>
        <span class="grow"><b>${esc(label || 'Shared file')}</b><small>${mode} · ${token ? 'Share link' : 'No link'}</small></span>
        ${token ? `<a class="btn sm outline" href="${esc(Chats.fileUrl(token))}" target="_blank" rel="noopener">Open</a><button class="btn sm ghost" data-copy-file="${esc(token)}" type="button">Copy link</button>` : '<span class="badge">No link</span>'}
      </div>`;
    }
    return `<div class="chats-bubble">${quote}${formatText(message.text)}</div>`;
  }

  function renderMessages() {
    const box = el('chats-messages');
    if (!state.current) {
      box.innerHTML = '';
      return;
    }
    const chat = state.current;
    const messages = (chat.messages || []).filter(message => message.kind !== 'typing');
    const typing = state.aiBusy && state.aiChat === chat.id;
    if (!messages.length && !typing) {
      box.innerHTML = state.loading
        ? `<div class="chats-messages-empty">${UI.icon('chat', 22)}<div>Loading messages…</div></div>`
        : `<div class="chats-messages-empty">${UI.icon('chat', 22)}<div>No messages yet. Say hello or use <b>@YophAI</b>.</div></div>`;
      return;
    }
    const previousTop = box.scrollTop;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    let html = messages.map((message, index) => {
      if (message.kind === 'system') {
        return `<div class="chats-system">${esc(message.text)}</div>`;
      }
      const mine = message.authorId === me().id;
      const ai = message.kind === 'ai' || message.authorId === 'ai';
      const chained = sameChain(messages[index - 1], message);
      const stateLine = message.failed
        ? `<div class="chats-state err">Not sent · ${esc(message.error || 'try again')}</div>`
        : message.pending
          ? '<div class="chats-state">Sending…</div>'
          : '';
      return `<div class="chats-msg${mine ? ' mine' : ''}${ai ? ' ai' : ''}${chained ? ' chain' : ''}${message.pending ? ' pending' : ''}${message.failed ? ' failed' : ''}" data-message="${esc(message.id)}" title="${message.failed ? 'Click to retry' : 'Click to reply'}">
        ${chained ? '' : personAvatar(message, 28)}
        <div class="chats-msg-main">
          ${chained ? '' : `<div class="chats-who"><b>${esc(mine ? 'You' : message.authorName)}</b>${ai ? '<span class="badge">AI</span>' : ''}<small>${when(message.at)}</small></div>`}
          ${messageBody(message)}
          ${stateLine}
        </div>
      </div>`;
    }).join('');
    if (typing) {
      html += `<div class="chats-msg ai typing" data-typing="1">
        ${personAvatar({ kind: 'ai', authorId: 'ai' }, 28)}
        <div class="chats-msg-main">
          <div class="chats-who"><b>Yoph AI</b><span class="badge">AI</span></div>
          <div class="chats-bubble chats-typing"><span></span><span></span><span></span></div>
        </div>
      </div>`;
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-chat-image]').forEach(button => loadChatImage(button));
    if (state.stick || atBottom) scrollBottom();
    else box.scrollTop = previousTop;
  }

  /* images -------------------------------------------------------------- */
  async function loadChatImage(button) {
    const id = button.dataset.chatImage;
    const image = button.querySelector('img');
    if (!id || !image) return;
    const cached = imageCache.get(id);
    if (cached) {
      image.src = cached;
      button.classList.add('is-ready');
      return;
    }
    try {
      const data = await Cloud.call('files.get', { ids: [id] });
      const hit = (data.files || [])[0];
      if (!hit || !/^data:image\//i.test(hit.content || '')) throw new Error('That image is gone.');
      imageCache.set(id, hit.content);
      if (!button.isConnected) return;
      image.src = hit.content;
      button.classList.add('is-ready');
    } catch (err) {
      if (!button.isConnected) return;
      button.classList.add('is-missing');
      const ph = button.querySelector('.chats-image-loading');
      if (ph) { ph.classList.remove('sk'); ph.textContent = 'Image unavailable'; }
    }
  }

  function openImageViewer(src, name) {
    if (typeof ImageViewer !== 'undefined') ImageViewer.open(src, name);
  }

  async function sendImageFile(file) {
    if (file.size > 15 * 1024 * 1024) throw new Error(file.name + ' is over 15 MB.');
    const prepared = await ImageTools.prepare(file);
    if (prepared.size > 15 * 1024 * 1024) throw new Error(file.name + ' is over 15 MB.');
    await VFS.mkdir('/Images');
    let path = '/Images/' + prepared.name;
    let n = 2;
    while (VFS.stat(path)) {
      const dot = prepared.name.lastIndexOf('.');
      path = '/Images/' + prepared.name.slice(0, dot) + ' ' + n++ + prepared.name.slice(dot);
    }
    await VFS.write(path, prepared.content);
    const meta = await waitForImageMeta(path);
    if (!meta || !meta.id) throw new Error('That image is still saving. Try again in a moment.');
    return { name: path.split('/').pop(), fileId: meta.id, path, mime: prepared.mime, size: prepared.size, image: true };
  }

  async function waitForImageMeta(path) {
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      const meta = VFS.meta(path);
      if (meta && meta.id) return meta;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return null;
  }

  function sendImagePrompt() {
    if (!state.current || !state.info || state.info.count < Chats.MIN_MEMBERS) return;
    const images = VFS.files().filter(path => !path.startsWith('/data/') && ImageTools.isImage(path))
      .sort((a, b) => base(a).localeCompare(base(b)));
    /* A computer has no camera worth pointing at a chat and no room problem
       with three buttons, so the photo button belongs to phones and tablets. */
    const photo = touchOnly();
    const box = openSheet(`<h2>Send an image</h2>
      <p class="section-desc">Pick an image from Files, or upload a new one. New images go to your Images folder and are sent as a picture, not a share link.</p>
      <div class="chats-share-form">
        <div class="field">
          <label for="chats-image-pick">Image from Files</label>
          <select class="input" id="chats-image-pick"${images.length ? '' : ' disabled'}>
            ${images.length ? images.map(path => `<option value="${esc(path)}">${esc(base(path))}</option>`).join('') : '<option>No images yet</option>'}
          </select>
        </div>
      </div>
      <input type="file" id="chats-image-file" accept="image/*" hidden>
      ${photo ? '<input type="file" id="chats-image-camera" accept="image/*" capture="environment" hidden>' : ''}
      <div class="actions">
        <button class="btn ghost" data-close="1" type="button">Cancel</button>
        ${photo ? '<button class="btn outline" id="chats-image-camera-btn" type="button">Take photo</button>' : ''}
        <button class="btn outline" id="chats-image-upload" type="button">${UI.icon('upload')}Upload</button>
        <button class="btn primary" id="chats-image-send" type="button"${images.length ? '' : ' disabled'}>Send</button>
      </div>`);
    const upload = box.root.querySelector('#chats-image-upload');
    const input = box.root.querySelector('#chats-image-file');
    const camera = box.root.querySelector('#chats-image-camera-btn');
    const cameraInput = box.root.querySelector('#chats-image-camera');
    const send = box.root.querySelector('#chats-image-send');
    const pick = box.root.querySelector('#chats-image-pick');
    const finish = file => {
      state.current = Chats.sendImage(state.current, file, { replyTo: state.replyTo ? state.replyTo.id : '' });
      state.replyTo = null;
      renderReply();
      state.stick = true;
      renderMessages();
      renderList();
      box.close();
      el('chats-input').focus();
    };
    const useFile = async (picked, button) => {
      if (!picked) return;
      const label = button.innerHTML;
      upload.disabled = true;
      if (camera) camera.disabled = true;
      send.disabled = true;
      button.textContent = 'Preparing…';
      const done = UI.busy('Uploading image…');
      try { finish(await sendImageFile(picked)); }
      catch (err) {
        upload.disabled = false;
        if (camera) camera.disabled = false;
        send.disabled = false;
        button.innerHTML = label;
        handleError(err);
      } finally {
        done();
      }
    };
    const fromInput = (source, button) => {
      const picked = source.files && source.files[0];
      source.value = '';
      if (picked) useFile(picked, button);
    };
    upload.addEventListener('click', () => input.click());
    input.addEventListener('change', () => fromInput(input, upload));
    if (camera) {
      /* The camera opens inside the page. Handing the phone to the camera app
         reloads the page on some phones, and the photo is lost with it. */
      camera.addEventListener('click', async () => {
        if (typeof CameraCapture === 'undefined') return cameraInput.click();
        const label = camera.innerHTML;
        camera.disabled = true;
        camera.textContent = 'Opening…';
        try {
          const shot = await CameraCapture.take();
          if (shot) await useFile(shot, camera);
        } catch (_) {
          cameraInput.click();
        } finally {
          if (camera.isConnected) {
            camera.disabled = false;
            camera.innerHTML = label;
          }
        }
      });
      cameraInput.addEventListener('change', () => fromInput(cameraInput, camera));
    }
    send.addEventListener('click', async () => {
      if (!pick || !pick.value) return;
      const meta = VFS.meta(pick.value);
      if (!meta || !meta.id) return handleError(new Error('That image is still saving. Try again in a moment.'));
      finish({ name: base(pick.value), fileId: meta.id, path: pick.value, mime: meta.mime || ImageTools.mimeForName(pick.value), size: meta.size, image: true });
    });
  }

  /* actions ------------------------------------------------------------- */
  function shareTokenFrom(text) {
    const value = String(text || '').trim();
    if (!value || /\s/.test(value)) return '';
    try {
      const url = new URL(value, location.href);
      if (url.origin !== location.origin) return '';
      if (!/\/share\.html$/.test(url.pathname)) return '';
      return url.searchParams.get('t') || '';
    } catch (_) { return ''; }
  }

  async function send() {
    if (!state.current || !state.info || state.info.count < Chats.MIN_MEMBERS) return;
    const input = el('chats-input');
    const text = input.value.trim();
    if (!text) return;
    const replyMessage = state.replyTo;
    const replyTo = replyMessage ? replyMessage.id : '';
    const shareToken = shareTokenFrom(text);
    if (shareToken) {
      try {
        const peek = await Cloud.peekShare(shareToken);
        closeMentions();
        state.replyTo = null;
        input.value = '';
        input.style.height = '';
        state.stick = true;
        state.current = Chats.sendFile(state.current, {
          name: peek.file.name,
          token: shareToken,
          mode: peek.mode,
          path: peek.file.path,
        }, { replyTo });
        renderMain();
        renderList();
        input.focus();
      } catch (err) {
        UI.toast(err.message || 'That share link is not active.');
      }
      return;
    }
    closeMentions();
    state.replyTo = null;
    input.value = '';
    input.style.height = '';
    state.stick = true;
    const replyToAi = Boolean(replyMessage && (replyMessage.kind === 'ai' || replyMessage.authorId === 'ai'));
    const summon = Chats.mentionsAi(text) || replyToAi;
    state.current = Chats.sendText(state.current, text, { replyTo });
    renderMain();
    renderList();
    input.focus();
    if (summon) summonAi(state.current);
  }

  async function summonAi(chat) {
    if (state.aiBusy) {
      UI.toast('Yoph AI is already answering.');
      return;
    }
    state.aiBusy = true;
    state.aiChat = chat.id;
    renderMain();
    try {
      state.current = await Chats.askAi(chat);
      state.stick = true;
      renderMessages();
      renderList();
    } catch (err) {
      handleError(err);
    } finally {
      state.aiBusy = false;
      state.aiChat = '';
      renderMain();
    }
  }

  async function shareFile() {
    if (!state.current || !state.info || state.info.count < Chats.MIN_MEMBERS) return;
    const files = VFS.files().filter(path => {
      if (path.startsWith('/data/')) return false;
      const meta = VFS.meta(path);
      return !meta || !meta.access || meta.access === 'owner';
    }).sort((a, b) => base(a).localeCompare(base(b)));
    if (!files.length) {
      UI.toast('No files to share yet. Make one in Word, Text or Paint.');
      return;
    }
    const box = openSheet(`<h2>Share a file</h2>
      <p class="section-desc">Pick a file and a permission.</p>
      <div class="chats-share-form">
        <div class="field">
          <label for="chats-file-pick">File</label>
          <select class="input" id="chats-file-pick">
            ${files.map(path => `<option value="${esc(path)}">${esc(base(path))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Permission</label>
          <div class="segmented" id="chats-file-mode">
            <button type="button" data-mode="view" class="on">Can view</button>
            <button type="button" data-mode="edit">Can edit</button>
          </div>
        </div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-close="1" type="button">Cancel</button>
        <button class="btn primary" id="chats-file-post" type="button">Post link</button>
      </div>`);
    const modes = box.root.querySelector('#chats-file-mode');
    modes.addEventListener('click', event => {
      const button = event.target.closest('[data-mode]');
      if (!button) return;
      modes.querySelectorAll('[data-mode]').forEach(item => item.classList.toggle('on', item === button));
    });
    const post = box.root.querySelector('#chats-file-post');
    post.addEventListener('click', async () => {
      const picked = box.root.querySelector('#chats-file-pick');
      if (!picked) return;
      post.disabled = true;
      try {
        const mode = modes.querySelector('[data-mode].on');
        state.current = await Chats.shareFile(state.current, picked.value, mode ? mode.dataset.mode : 'view');
        const shared = state.current.messages[state.current.messages.length - 1];
        const link = shared && shared.file && shared.file.token ? Chats.fileUrl(shared.file.token) : '';
        box.close();
        state.stick = true;
        renderMessages();
        renderList();
        if (link && navigator.clipboard) {
          navigator.clipboard.writeText(link)
            .then(() => UI.toast('File shared. Link copied.'), () => UI.toast('File shared. Copy the link from the card.'));
        } else {
          UI.toast(link ? 'File shared. Copy the link from the card.' : 'File shared.');
        }
      } catch (err) {
        post.disabled = false;
        handleError(err);
      }
    });
  }

  async function openPeople() {
    if (!state.current) return;
    const box = openSheet('<h2>People</h2><div class="body"><p class="section-desc">Loading people…</p></div>');
    try { await paintPeople(box); } catch (err) { box.close(); handleError(err); }
  }

  async function paintPeople(box) {
    const chat = state.current;
    if (!chat) return box.close();
    const info = await Chats.members(chat);
    rememberInfo(chat, info);
    state.info = info;
    state.infoLoading = false;
    renderHead();
    const adminName = info.admin ? Cloud.nameOf(info.admin) : (chat.adminName || 'Admin');
    const adminUser = info.admin && info.admin.username ? '@' + info.admin.username : '';
    box.body.innerHTML = `
      <p class="section-desc">${info.count} ${info.count === 1 ? 'person' : 'people'}. A group needs at least ${Chats.MIN_MEMBERS}; only the admin can change members.</p>
      <div class="chats-people">
        <div class="chats-person">
          ${info.admin ? Cloud.avatar(info.admin, 30) : ''}
          <span class="grow"><b>${esc(adminName)}</b><small>${esc(adminUser)}</small></span>
          <span class="badge">Admin</span>
        </div>
        ${info.people.map(person => `<div class="chats-person">
          ${Cloud.avatar(person.user, 30)}
          <span class="grow"><b>${esc(Cloud.nameOf(person.user))}</b><small>@${esc(person.user.username)} · can ${esc(person.mode)}</small></span>
          ${info.canManage ? `<button class="btn sm ghost" data-remove="${esc(person.id)}" type="button">Remove</button>` : ''}
        </div>`).join('')}
      </div>
      ${info.canManage ? `
        <div class="chats-invite">
          <h3>Add by username</h3>
          <div class="share-link">
            <input class="input" id="chats-add-user" placeholder="Username" autocapitalize="none" spellcheck="false">
            <button class="btn sm" id="chats-add" type="button">Add</button>
          </div>
          <h3>Join link</h3>
          ${info.link
            ? `<div class="share-link"><input class="input" id="chats-link" readonly value="${esc(Chats.joinUrl(info.link.token))}"><button class="btn sm" id="chats-copy" type="button">Copy</button></div>`
            : `<p class="section-desc">Anyone with this link can join.</p><button class="btn sm outline" id="chats-make-link" type="button">Create join link</button>`}
        </div>` : ''}
      <div class="actions"><button class="btn ghost" data-close="1" type="button">Done</button></div>`;

    box.root.querySelectorAll('[data-remove]').forEach(button => {
      button.addEventListener('click', async () => {
        const person = info.people.find(item => item.id === button.dataset.remove);
        if (!person) return;
        const ok = await UI.confirm({
          title: 'Remove ' + Cloud.nameOf(person.user) + '?',
          body: 'They will lose access to this group and its messages.',
          confirm: 'Remove',
          danger: true,
        });
        if (!ok) return;
        button.disabled = true;
        try {
          await Chats.removeMember(chat, person);
          state.current = Chats.read(chat.path) || chat;
          await paintPeople(box);
          renderList();
        } catch (err) {
          button.disabled = false;
          handleError(err);
        }
      });
    });

    const add = box.root.querySelector('#chats-add');
    if (add) add.addEventListener('click', async () => {
      const input = box.root.querySelector('#chats-add-user');
      const name = input.value.trim();
      if (!name) return;
      add.disabled = true;
      try {
        await Chats.addMember(chat, name);
        state.current = Chats.read(chat.path) || chat;
        await paintPeople(box);
        renderList();
      } catch (err) {
        add.disabled = false;
        handleError(err);
      }
    });

    const make = box.root.querySelector('#chats-make-link');
    if (make) make.addEventListener('click', async () => {
      make.disabled = true;
      try {
        await Chats.makeLink(chat);
        await paintPeople(box);
      } catch (err) {
        make.disabled = false;
        handleError(err);
      }
    });

    const copy = box.root.querySelector('#chats-copy');
    if (copy) copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(box.root.querySelector('#chats-link').value);
        copy.textContent = 'Copied';
      } catch (_) {
        box.root.querySelector('#chats-link').select();
      }
    });
  }

  async function more() {
    if (!state.current) return;
    const chat = state.current;
    const muted = Chats.isMuted(chat.id);
    const canManage = state.info && state.info.canManage;
    const pick = await UI.choose({
      title: esc(chat.name),
      options: [
        { value: 'people', label: 'People and invite', icon: 'group' },
        ...(canManage ? [{ value: 'customise', label: 'Customise chat', icon: 'settings' }] : []),
        { value: 'mute', label: muted ? 'Unmute notifications' : 'Mute notifications', icon: muted ? 'notifications' : 'notificationsOff' },
        canManage
          ? { value: 'delete', label: 'Delete chat', icon: 'trash', danger: true }
          : { value: 'leave', label: 'Leave chat', icon: 'logout' },
      ],
    });
    if (pick === 'people') return openPeople();
    if (pick === 'customise') return customise();
    if (pick === 'mute') {
      Chats.setMuted(chat.id, !muted);
      renderHead();
      renderList();
      UI.toast(muted ? 'Notifications unmuted.' : 'Chat muted.');
      return;
    }
    if (pick === 'delete') {
      const ok = await UI.confirm({
        title: 'Delete “' + esc(chat.name) + '”?',
        body: 'Every message and the join link are removed. Members lose access. This cannot be undone.',
        confirm: 'Delete chat',
        danger: true,
      });
      if (!ok) return;
      try {
        await Chats.remove(chat);
        closeChat();
        await refreshAll();
        UI.toast('Chat deleted.');
      } catch (err) { handleError(err); }
      return;
    }
    if (pick === 'leave') {
      const ok = await UI.confirm({
        title: 'Leave “' + esc(chat.name) + '”?',
        body: 'You will stop seeing this chat. The admin keeps it for everyone else.',
        confirm: 'Leave',
        danger: true,
      });
      if (!ok) return;
      try {
        await Chats.leave(chat);
        closeChat();
        await refreshAll();
        UI.toast('You left the chat.');
      } catch (err) { handleError(err); }
    }
  }

  /* customise ------------------------------------------------------------ */
  async function customise() {
    if (!state.current) return;
    const chat = state.current;
    if (!state.info || !state.info.canManage) return UI.toast('Only the admin can customise this chat.');
    let icon = {
      color: (chat.icon && chat.icon.color) || Chats.COLORS[0],
      emoji: (chat.icon && chat.icon.emoji) || 'G',
    };
    const photo = {
      photo: (chat.icon && chat.icon.image) || '',
      usePhoto: Boolean(chat.icon && chat.icon.image),
    };
    let background = chat.background || '';
    const box = openSheet(`<h2>Customise chat</h2>
      <div class="acc-icon-pop">
        <div id="chat-preview">${groupAvatar({ ...icon, image: photo.usePhoto ? photo.photo : '' }, 64, chat.name)}</div>
        <div class="avatar-pick" id="chat-colors">${Chats.COLORS.map(color => `<button type="button" data-colour="${color}" class="${color === icon.color ? 'on' : ''}" style="background:${color}" aria-label="${color}"></button>`).join('')}</div>
        <input class="input emoji-pick" id="chat-emoji" maxlength="4" value="${esc(icon.emoji)}" aria-label="Chat icon emoji">
        ${iconPhotoMarkup('chat', photo.usePhoto)}
      </div>
      <div class="field" style="margin-top:14px">
        <label for="chat-name">Chat name</label>
        <input class="input" id="chat-name" maxlength="80" value="${esc(chat.name)}" autofocus>
      </div>
      <div class="field">
        <label class="chat-bg-title">Background colour</label>
        <div class="chat-bg-pick" id="chat-bg-pick">
          ${Chats.BACKGROUNDS.map(item => `<button type="button" class="chat-bg-swatch${item.color ? '' : ' is-default'}${item.color === background ? ' on' : ''}" data-bg="${item.color}"${item.color ? ` style="--swatch:${item.color}"` : ''} aria-label="${esc(item.label)}" aria-pressed="${item.color === background}" title="${esc(item.label)}">${item.color ? '' : 'Default'}</button>`).join('')}
        </div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-close="1" type="button">Cancel</button>
        <button class="btn primary" id="chat-customise-save" type="button">Save changes</button>
      </div>`);

    const name = box.root.querySelector('#chat-name');
    const emoji = box.root.querySelector('#chat-emoji');
    const letterFor = text => {
      const found = String(text || '').match(/[\p{L}\p{N}]/u);
      return found ? found[0].toUpperCase() : 'G';
    };
    const preview = () => {
      icon.emoji = emoji.value || letterFor(name.value);
      box.root.querySelector('#chat-preview').innerHTML = groupAvatar({
        ...icon,
        image: photo.usePhoto ? photo.photo : '',
      }, 64, name.value || chat.name);
    };
    box.root.querySelector('#chat-colors').addEventListener('click', event => {
      const button = event.target.closest('[data-colour]');
      if (!button) return;
      icon.color = button.dataset.colour;
      box.root.querySelectorAll('#chat-colors button').forEach(item => item.classList.toggle('on', item === button));
      preview();
    });
    emoji.addEventListener('input', preview);
    name.addEventListener('input', preview);
    wireIconPhoto(box, 'chat', photo, preview);
    box.root.querySelector('#chat-bg-pick').addEventListener('click', event => {
      const button = event.target.closest('[data-bg]');
      if (!button) return;
      background = button.dataset.bg || '';
      box.root.querySelectorAll('#chat-bg-pick button').forEach(item => {
        item.classList.toggle('on', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
    });

    const save = box.root.querySelector('#chat-customise-save');
    save.addEventListener('click', async () => {
      const nextName = name.value.trim();
      if (!nextName) {
        name.focus();
        return UI.toast('Give the chat a name.');
      }
      save.disabled = true;
      save.textContent = 'Saving…';
      const done = photo.usePhoto ? UI.busy('Uploading image…') : null;
      try {
        const iconImage = photo.usePhoto
          ? (/^data:image\//i.test(photo.photo) ? await ImageTools.storeProfile(photo.photo, 'chat-' + chat.id) : photo.photo)
          : '';
        state.current = await Chats.update(chat, {
          name: nextName,
          icon: { ...icon, image: iconImage },
          background,
        });
        if (done) done();
        box.close();
        renderMain();
        renderList();
        UI.toast('Chat customised.');
      } catch (err) {
        if (done) done();
        save.disabled = false;
        save.textContent = 'Save changes';
        handleError(err);
      }
    });
    name.focus();
  }

  /* new group ----------------------------------------------------------- */
  function newGroup() {
    let icon = { color: Chats.COLORS[0], emoji: 'G' };
    const photo = { photo: '', usePhoto: false };
    let iconTouched = false;
    const box = openSheet(`<h2>New group chat</h2>
      <div class="acc-icon-pop">
        <div id="group-preview">${groupAvatar(icon, 64, 'New group')}</div>
        <div class="avatar-pick" id="group-colors">${Chats.COLORS.map(color => `<button type="button" data-colour="${color}" class="${color === icon.color ? 'on' : ''}" style="background:${color}" aria-label="${color}"></button>`).join('')}</div>
        <input class="input emoji-pick" id="group-emoji" maxlength="4" value="${esc(icon.emoji)}" aria-label="Group icon emoji">
        ${iconPhotoMarkup('group', photo.usePhoto)}
      </div>
      <div class="field" style="margin-top:14px">
        <label for="group-name">Group name</label>
        <input class="input" id="group-name" maxlength="80" placeholder="Weekend plans, Project room…" autofocus>
      </div>
      <div class="field">
        <label for="group-people">People by username</label>
        <input class="input" id="group-people" placeholder="@alex, @sam (optional)" autocapitalize="none" spellcheck="false">
        <div class="hint">Add people now, or share a join link later.</div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-close="1" type="button">Cancel</button>
        <button class="btn primary" id="group-create" type="button">Create group</button>
      </div>`);

    const name = box.root.querySelector('#group-name');
    const emoji = box.root.querySelector('#group-emoji');
    const letterFor = text => {
      const found = String(text || '').match(/[\p{L}\p{N}]/u);
      return found ? found[0].toUpperCase() : 'G';
    };
    const preview = () => {
      icon.emoji = emoji.value || letterFor(name.value);
      box.root.querySelector('#group-preview').innerHTML = groupAvatar({
        ...icon,
        image: photo.usePhoto ? photo.photo : '',
      }, 64, name.value || 'New group');
    };
    box.root.querySelector('#group-colors').addEventListener('click', event => {
      const button = event.target.closest('[data-colour]');
      if (!button) return;
      icon.color = button.dataset.colour;
      box.root.querySelectorAll('#group-colors button').forEach(item => item.classList.toggle('on', item === button));
      preview();
    });
    emoji.addEventListener('input', () => { iconTouched = true; preview(); });
    wireIconPhoto(box, 'group', photo, preview);
    name.addEventListener('input', () => {
      if (!iconTouched) emoji.value = letterFor(name.value);
      preview();
    });
    const create = box.root.querySelector('#group-create');
    create.addEventListener('click', async () => {
      const groupName = name.value.trim();
      if (!groupName) {
        name.focus();
        return UI.toast('Give the group a name.');
      }
      const usernames = box.root.querySelector('#group-people').value
        .split(/[,\s]+/).map(value => value.replace(/^@/, '').trim()).filter(Boolean);
      create.disabled = true;
      create.textContent = 'Creating…';
      const done = photo.usePhoto ? UI.busy('Uploading image…') : null;
      try {
        const iconImage = photo.usePhoto
          ? (/^data:image\//i.test(photo.photo) ? await ImageTools.storeProfile(photo.photo, 'chat-new') : photo.photo)
          : '';
        const chat = await Chats.create({
          name: groupName,
          icon: { color: icon.color, emoji: icon.emoji, image: iconImage },
          usernames,
        });
        if (done) done();
        box.close();
        await refreshAll();
        await openChat(chat.path);
        if (usernames.length < 1) UI.toast('Group created. Add someone or copy a join link to start.');
      } catch (err) {
        if (done) done();
        create.disabled = false;
        create.textContent = 'Create group';
        handleError(err);
      }
    });
    name.focus();
  }

  /* refresh ------------------------------------------------------------- */
  async function refreshAll() {
    if (state.refreshing || state.opening || Cloud.offline) return;
    state.refreshing = true;
    try {
      const beforeId = state.current && state.current.id;
      const beforeList = listSignature(state.chats);
      const beforeCurrent = chatSignature(state.current);
      state.chats = await Chats.list();
      let currentChanged = false;
      if (beforeId && state.current && state.current.id === beforeId) {
        const fresh = state.chats.find(chat => chat.id === beforeId);
        if (!fresh) {
          state.current = null;
          state.info = null;
          state.infoLoading = false;
          state.loading = false;
          state.replyTo = null;
          document.getElementById('chats-shell').classList.remove('thread-open');
          try { history.replaceState(null, '', 'chats.html'); } catch (_) {}
          currentChanged = true;
        } else {
          state.current = fresh;
          currentChanged = chatSignature(fresh) !== beforeCurrent;
          if (!state.info && !state.infoLoading) {
            state.infoLoading = true;
            renderHead();
            loadInfo(fresh).then(info => {
              if (state.current && state.current.id === fresh.id) {
                state.info = info;
                state.infoLoading = false;
                renderHead();
              }
            }).catch(() => {
              if (state.current && state.current.id === fresh.id) {
                state.infoLoading = false;
                renderHead();
              }
            });
          }
        }
      }
      if (typeof ChatNotify !== 'undefined') ChatNotify.check(state.chats);
      /* The static page starts with skeleton rows, and an account with no
         group chats keeps the same empty list, so the signature never changes
         and the first paint would be missed. */
      if (!state.painted || beforeList !== listSignature(state.chats)) {
        state.painted = true;
        renderList();
      }
      if (currentChanged) {
        renderMain();
        markActive();
      }
    } finally {
      state.refreshing = false;
    }
  }

  async function pollCurrent() {
    if (!state.current || state.polling || state.opening) return;
    if (Cloud.offline) return;
    state.polling = true;
    try {
      const chat = state.current;
      const before = chatSignature(chat) + ':' + chat.messages.filter(message => message.pending || message.failed).length;
      const fresh = await Chats.refresh(chat);
      if (!fresh) {
        UI.toast('This chat was removed, or you no longer have access.');
        closeChat();
        await refreshAll();
        return;
      }
      if (!state.current || state.current.id !== chat.id) return;
      const after = chatSignature(fresh) + ':' + fresh.messages.filter(message => message.pending || message.failed).length;
      if (before !== after) {
        state.current = fresh;
        renderMessages();
        renderList();
      }
      if (!state.info && !state.infoLoading) {
        state.infoLoading = true;
        renderHead();
        loadInfo(fresh).then(info => {
          if (state.current && state.current.id === fresh.id) {
            state.info = info;
            state.infoLoading = false;
            renderHead();
          }
        }).catch(() => {
          if (state.current && state.current.id === fresh.id) {
            state.infoLoading = false;
            renderHead();
          }
        });
      }
    } catch (err) {
      if (err && err.code === 401) return;
    } finally {
      state.polling = false;
    }
  }

  async function handleJoin(token) {
    const blank = el('chats-blank');
    blank.innerHTML = `<div class="chats-blank-icon">${UI.icon('chat', 36)}</div><h2>Joining the group…</h2><p class="section-desc">Checking your invite.</p>`;
    try {
      const result = await Chats.join(token);
      await refreshAll();
      await openChat(result.chat.path, { keepUrl: true });
      try { history.replaceState(null, '', 'chats.html?group=' + encodeURIComponent(result.chat.path)); } catch (_) {}
      UI.toast('Joined ' + result.chat.name + '.');
    } catch (err) {
      blank.innerHTML = `<div class="chats-blank-icon">${UI.icon('warning', 36)}</div><h2>That invite did not work</h2><p class="section-desc">${esc(err.message)}</p><button class="btn primary" id="new-chat-empty">Back to chats</button>`;
      el('new-chat-empty').addEventListener('click', () => location.replace('chats.html'));
    }
  }

  /* wiring -------------------------------------------------------------- */
  function wire() {
    el('new-chat').innerHTML = UI.icon('plus');
    el('new-chat-empty').innerHTML = 'New group chat';
    el('chats-blank-icon').innerHTML = UI.icon('chat', 36);
    blankHome = el('chats-blank').innerHTML;
    el('chats-back').innerHTML = UI.icon('back');
    el('chats-info').innerHTML = UI.icon('group');
    el('chats-more').innerHTML = UI.icon('moreVert');
    el('chats-file').innerHTML = UI.icon('attachFile');
    if (el('chats-image')) el('chats-image').innerHTML = UI.icon('image');
    el('chats-send').innerHTML = UI.icon('send');
    el('chats-mute').innerHTML = UI.icon('notifications');

    el('new-chat').addEventListener('click', newGroup);
    el('chats-blank').addEventListener('click', event => {
      if (event.target.closest('#new-chat-empty')) newGroup();
    });
    el('chats-search').addEventListener('input', event => {
      state.query = event.target.value;
      renderList();
    });
    el('chats-back').addEventListener('click', closeChat);
    el('chats-info').addEventListener('click', openPeople);
    el('chats-more').addEventListener('click', more);
    el('chats-mute').addEventListener('click', () => {
      if (!state.current) return;
      const muted = Chats.isMuted(state.current.id);
      Chats.setMuted(state.current.id, !muted);
      renderMain();
      renderList();
      UI.toast(muted ? 'Notifications unmuted.' : 'Chat muted.');
    });
    el('chats-file').addEventListener('click', shareFile);
    if (el('chats-image')) el('chats-image').addEventListener('click', sendImagePrompt);
    el('chats-send').addEventListener('click', send);
    el('chats-mentions').addEventListener('mousedown', event => {
      if (event.target.closest('[data-mention]')) event.preventDefault();
    });
    el('chats-mentions').addEventListener('click', event => {
      const button = event.target.closest('[data-mention]');
      if (!button || !state.mention) return;
      const index = state.mention.items.findIndex(item => item.username === button.dataset.mention);
      if (index >= 0) chooseMention(index);
    });
    el('chats-input').addEventListener('keydown', event => {
      if (state.mention) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const step = event.key === 'ArrowDown' ? 1 : -1;
          const total = state.mention.items.length;
          state.mention.index = (state.mention.index + step + total) % total;
          renderMentions();
          return;
        }
        if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
          event.preventDefault();
          chooseMention(state.mention.index);
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          closeMentions();
          return;
        }
      }
      if (event.key === 'Escape' && state.replyTo) {
        event.preventDefault();
        state.replyTo = null;
        renderReply();
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        send();
      }
    });
    el('chats-input').addEventListener('input', event => {
      event.target.style.height = 'auto';
      event.target.style.height = Math.min(event.target.scrollHeight, 160) + 'px';
      updateMentions();
    });
    el('chats-input').addEventListener('click', updateMentions);
    el('chats-input').addEventListener('blur', () => {
      setTimeout(() => {
        if (!document.activeElement || !document.activeElement.closest('#chats-mentions')) closeMentions();
      }, 120);
    });
    el('chats-messages').addEventListener('scroll', () => {
      const box = el('chats-messages');
      state.stick = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    });
    el('chats-messages').addEventListener('click', event => {
      const picture = event.target.closest('[data-chat-image]');
      if (picture) {
        const src = picture.querySelector('img') && picture.querySelector('img').src;
        if (src) openImageViewer(src, picture.dataset.imageName || 'Image');
        return;
      }
      const copy = event.target.closest('[data-copy-file]');
      if (copy) {
        event.preventDefault();
        const url = Chats.fileUrl(copy.dataset.copyFile);
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => UI.toast('Share link copied.'), () => UI.toast('Could not copy the link.'));
        else UI.toast('Copy is not available in this browser.');
        return;
      }
      if (event.target.closest('a, button, .chats-file-card')) return;
      const selection = window.getSelection && String(window.getSelection()).trim();
      if (selection) return;
      const node = event.target.closest('.chats-msg[data-message]');
      if (!node || !state.current) return;
      const message = state.current.messages.find(item => item.id === node.dataset.message);
      if (!message || message.kind === 'system') return;
      if (message.failed) {
        state.current = Chats.retry(state.current, message);
        renderMessages();
        renderList();
        return;
      }
      state.replyTo = message;
      renderReply();
      el('chats-input').focus();
    });
    el('chats-reply').addEventListener('click', event => {
      if (!event.target.closest('[data-reply-cancel]')) return;
      state.replyTo = null;
      renderReply();
      el('chats-input').focus();
    });
    document.addEventListener('chats-changed', event => {
      if (!state.current || !event.detail || event.detail.chatId !== state.current.id) return;
      state.current = Chats.read(state.current.path) || state.current;
      renderReply();
      renderMessages();
      renderList();
    });
    document.addEventListener('cloud-changed', () => { refreshAll().catch(() => {}); });
    window.addEventListener('popstate', () => {
      const group = new URLSearchParams(location.search).get('group');
      if (group) openChat(group, { keepUrl: true });
      else closeChat({ keepUrl: true });
    });
  }

  async function boot() {
    await UI.boot({ active: 'chat' });
    if (typeof Cloud !== 'undefined' && Cloud.whenSynced) await Cloud.whenSynced(20000);
    wire();
    await refreshAll();
    if (typeof ChatNotify !== 'undefined') ChatNotify.maybePrompt();
    const params = new URLSearchParams(location.search);
    const join = params.get('join');
    const group = params.get('group');
    if (join) {
      await handleJoin(join);
    } else if (group) {
      await openChat(group, { keepUrl: true });
    }
    let tick = 0;
    state.timer = setInterval(() => {
      /* A tab in the background has nobody reading it: its polls can wait
         until it is looked at again. */
      if (document.hidden) return;
      tick += 1;
      pollCurrent().catch(() => {});
      if (tick % 3 === 0) refreshAll().catch(() => {});
    }, 1500);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      pollCurrent().catch(() => {});
    });
  }

  boot().catch(err => {
    console.error(err);
    UI.toast(err && err.message ? err.message : 'Chats could not load.');
  });
})();
