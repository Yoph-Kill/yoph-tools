/* Group chats: the chat file in /data/chats is the identity and the share
 * target; messages live in their own server table so a send is one small row,
 * not a rewrite of the whole conversation. */
const Chats = (() => {
  const DIR = '/data/chats';
  const APP = 'yoph-chats';
  const MIN_MEMBERS = 2;
  const MAX_MESSAGES = 500;
  const MAX_TEXT = 4000;
  const MUTE_KEY = 'yoph.chats.muted';
  const AI_COLOR = '#dd7e6b';
  const ICON_IMAGE = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;

  const COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
    '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];
  const BG_LABELS = ['Clay', 'Sand', 'Sage', 'Blue', 'Lilac', 'Rose', 'Teal', 'Amber', 'Purple', 'Cyan', 'Green', 'Pink'];
  const BACKGROUNDS = [{ color: '', label: 'Default' }].concat(
    COLORS.map((color, index) => ({ color, label: BG_LABELS[index] || 'Colour' }))
  );

  const cache = new Map();
  const byPath = new Map();
  const outbox = [];
  let listCache = [];
  let pumping = false;
  let legacy = false;

  const uid = prefix => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const now = () => Date.now();
  const letterFor = text => {
    const found = String(text || '').match(/[\p{L}\p{N}]/u);
    return found ? found[0].toUpperCase() : 'G';
  };
  const iconImage = value => ICON_IMAGE.test(String(value || '')) ? String(value) : '';

  function relativeLuminance(hex) {
    const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map(value => value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function inkFor(hex) {
    const luminance = relativeLuminance(hex);
    const darkContrast = (luminance + 0.05) / (0.014 + 0.05);
    const lightContrast = 1.05 / (luminance + 0.05);
    return darkContrast >= lightContrast ? '#151515' : '#ffffff';
  }

  function backgroundVars(color) {
    if (!/^#[0-9a-f]{6}$/i.test(String(color || ''))) return {};
    const ink = inkFor(color);
    const dark = ink === '#151515';
    return {
      '--chat-bg': color,
      '--chat-ink': ink,
      '--chat-name': ink,
      '--chat-muted': dark ? 'rgba(21, 21, 21, .94)' : 'rgba(255, 255, 255, .74)',
      '--chat-other-bg': dark ? 'rgba(255, 255, 255, .78)' : 'rgba(255, 255, 255, .14)',
      '--chat-other-border': dark ? 'rgba(31, 31, 31, .10)' : 'rgba(255, 255, 255, .18)',
      '--chat-other-text': ink,
      '--chat-quote-bg': dark ? 'rgba(31, 31, 31, .07)' : 'rgba(0, 0, 0, .18)',
      '--chat-system-bg': dark ? 'rgba(255, 255, 255, .62)' : 'rgba(255, 255, 255, .12)',
      '--chat-system-text': dark ? 'rgba(21, 21, 21, .94)' : 'rgba(255, 255, 255, .74)',
      '--chat-file-bg': dark ? 'rgba(255, 255, 255, .82)' : 'rgba(255, 255, 255, .14)',
      '--chat-file-border': dark ? 'rgba(31, 31, 31, .10)' : 'rgba(255, 255, 255, .18)',
      '--chat-file-text': ink,
      '--chat-file-muted': dark ? 'rgba(21, 21, 21, .94)' : 'rgba(255, 255, 255, .74)',
      '--chat-file-icon': dark ? 'rgba(31, 31, 31, .07)' : 'rgba(255, 255, 255, .12)',
      '--chat-file-icon-ink': ink,
      '--chat-empty': dark ? 'rgba(21, 21, 21, .94)' : 'rgba(255, 255, 255, .74)',
      '--chat-typing': dark ? 'rgba(31, 31, 31, .55)' : 'rgba(255, 255, 255, .60)',
      '--chat-mine-bg': dark ? '#151515' : '#f4f4f4',
      '--chat-mine-text': dark ? '#ffffff' : '#1f1f1f',
      '--chat-mine-quote-bg': dark ? 'rgba(255, 255, 255, .16)' : 'rgba(0, 0, 0, .06)',
      '--chat-danger': dark ? '#3d0000' : '#ff9d9d',
    };
  }

  const pathOf = id => DIR + '/' + id + '.json';
  const siteBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const fileUrl = token => siteBase() + 'share.html?t=' + encodeURIComponent(token);
  const joinUrl = token => siteBase() + 'chats.html?join=' + encodeURIComponent(token);
  const me = () => Cloud.user || { id: '', username: '', displayName: 'Someone', avatar: {} };
  const isUnknownAction = err => /unknown action/i.test((err && err.message) || '');

  function emit(chat) {
    try {
      document.dispatchEvent(new CustomEvent('chats-changed', { detail: { chatId: chat && chat.id } }));
    } catch (_) { /* no document in tests */ }
  }

  function remember(chat) {
    if (!chat || !chat.id) return chat;
    cache.set(chat.id, chat);
    if (chat.path) byPath.set(chat.path, chat);
    return chat;
  }

  function normaliseFile(file) {
    if (typeof file === 'string') {
      try { file = JSON.parse(file); } catch { return null; }
    }
    if (!file || typeof file !== 'object') return null;
    return {
      name: String(file.name || 'Shared file').slice(0, 120),
      token: String(file.token || '').slice(0, 200),
      mode: file.mode === 'edit' ? 'edit' : 'view',
      path: String(file.path || '').slice(0, 300),
      fileId: String(file.fileId || '').slice(0, 80),
      mime: String(file.mime || '').slice(0, 120),
      size: Number(file.size || 0),
      image: Boolean(file.image),
    };
  }

  function normaliseMessage(raw) {
    const at = Number(raw && (raw.at || raw.createdAt));
    return {
      id: String((raw && raw.id) || uid('m')),
      clientId: String((raw && raw.clientId) || ''),
      seq: Number(raw && raw.seq) || 0,
      at: Number.isFinite(at) && at > 0 ? at : now(),
      authorId: String((raw && raw.authorId) || ''),
      authorName: String((raw && raw.authorName) || 'Someone').slice(0, 60),
      authorUsername: String((raw && raw.authorUsername) || '').slice(0, 24),
      avatar: raw && raw.avatar ? raw.avatar : null,
      kind: raw && (raw.kind === 'file' || raw.kind === 'image' || raw.kind === 'system' || raw.kind === 'ai') ? raw.kind : 'text',
      text: String((raw && raw.text) || '').slice(0, MAX_TEXT),
      file: normaliseFile(raw && raw.file),
      replyTo: String((raw && raw.replyTo) || ''),
      pending: Boolean(raw && raw.pending),
      failed: Boolean(raw && raw.failed),
      error: String((raw && raw.error) || ''),
    };
  }

  function sortMessages(messages) {
    const confirmed = messages.filter(message => !message.pending && !message.failed)
      .sort((a, b) => (a.seq || 0) - (b.seq || 0) || a.at - b.at);
    const waiting = messages.filter(message => message.pending || message.failed)
      .sort((a, b) => a.at - b.at);
    return confirmed.concat(waiting);
  }

  function normaliseChat(raw, path) {
    if (!raw || !raw.id) return null;
    const messages = Array.isArray(raw.messages) ? raw.messages.map(normaliseMessage) : [];
    const chat = {
      app: APP,
      version: 2,
      id: String(raw.id),
      fileId: String(raw.fileId || ''),
      path: path || raw.path || pathOf(raw.id),
      name: String(raw.name || 'Group chat').slice(0, 80),
      icon: {
        color: /^#[0-9a-f]{6}$/i.test((raw.icon && raw.icon.color) || '') ? raw.icon.color : COLORS[0],
        emoji: String((raw.icon && raw.icon.emoji) || letterFor(raw.name)).slice(0, 4),
        image: iconImage(raw.icon && raw.icon.image),
      },
      background: /^#[0-9a-f]{6}$/i.test(String(raw.background || '')) ? String(raw.background) : '',
      adminId: String(raw.adminId || ''),
      adminName: String(raw.adminName || 'Admin').slice(0, 60),
      createdAt: Number(raw.createdAt) || now(),
      updatedAt: Number(raw.updatedAt) || now(),
      access: String(raw.access || 'owner'),
      owner: raw.owner || null,
      messages: sortMessages(messages).slice(-MAX_MESSAGES),
      seq: Number(raw.seq) || 0,
      hasMore: Boolean(raw.hasMore),
      lastMessage: raw.lastMessage ? normaliseMessage(raw.lastMessage) : null,
    };
    for (const message of chat.messages) chat.seq = Math.max(chat.seq, Number(message.seq) || 0);
    return chat;
  }

  function mergeMeta(chat, raw) {
    if (!chat || !raw) return chat;
    chat.id = String(raw.id || chat.id);
    chat.fileId = String(raw.fileId || chat.fileId || '');
    chat.path = String(raw.path || chat.path || pathOf(chat.id));
    chat.name = String(raw.name || chat.name || 'Group chat').slice(0, 80);
    if (raw.icon) {
      chat.icon = {
        color: /^#[0-9a-f]{6}$/i.test(raw.icon.color || '') ? raw.icon.color : chat.icon.color,
        emoji: String(raw.icon.emoji || chat.icon.emoji).slice(0, 4),
        image: raw.icon.image !== undefined ? iconImage(raw.icon.image) : (chat.icon.image || ''),
      };
    }
    if (raw.background !== undefined) {
      chat.background = /^#[0-9a-f]{6}$/i.test(String(raw.background || '')) ? String(raw.background) : '';
    }
    chat.adminId = String(raw.adminId || chat.adminId || '');
    chat.adminName = String(raw.adminName || chat.adminName || 'Admin').slice(0, 60);
    chat.createdAt = Number(raw.createdAt) || chat.createdAt;
    chat.updatedAt = Number(raw.updatedAt) || chat.updatedAt;
    chat.access = String(raw.access || chat.access || 'owner');
    if (raw.owner) chat.owner = raw.owner;
    if (raw.lastMessage) chat.lastMessage = normaliseMessage(raw.lastMessage);
    return remember(chat);
  }

  function mergeIncoming(chat, incoming) {
    if (!chat || !incoming || !incoming.length) return chat;
    const waiting = chat.messages.filter(message => message.pending || message.failed);
    const seen = new Set();
    const merged = [];
    for (const message of chat.messages) {
      if (message.pending || message.failed) continue;
      if (seen.has(message.id)) continue;
      seen.add(message.id);
      merged.push(message);
    }
    for (const message of incoming) {
      if (seen.has(message.id)) continue;
      seen.add(message.id);
      merged.push(message);
    }
    const settled = new Set(incoming.map(message => message.clientId).filter(Boolean));
    chat.messages = sortMessages(merged.concat(waiting.filter(message => !settled.has(message.clientId))))
      .slice(-MAX_MESSAGES);
    for (const message of chat.messages) chat.seq = Math.max(chat.seq, Number(message.seq) || 0);
    const last = chat.messages.filter(message => !message.pending && !message.failed).pop();
    if (last) {
      chat.updatedAt = Math.max(chat.updatedAt, last.at);
      chat.lastMessage = last;
    }
    remember(chat);
    emit(chat);
    return chat;
  }

  function read(pathOrId) {
    const key = String(pathOrId || '');
    if (!key) return null;
    const hit = cache.get(key) || byPath.get(key);
    if (hit) return hit;
    if (key.startsWith('/')) {
      if (key.startsWith('/chats/')) return null;
      const raw = VFS.readJSON(key, null);
      if (raw) {
        const chat = normaliseChat(raw, key);
        if (chat) {
          const meta = VFS.meta(key);
          if (meta && meta.id) chat.fileId = meta.id;
          return remember(chat);
        }
      }
    }
    return null;
  }

  function localList() {
    if (!VFS.ready) return [];
    return VFS.children(DIR)
      .filter(entry => !entry.dir && /\.json$/i.test(entry.name))
      .map(entry => read(entry.path))
      .filter(Boolean)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async function list() {
    if (typeof Cloud === 'undefined' || !Cloud.user || legacy) {
      listCache = localList();
      return listCache;
    }
    try {
      const data = await Cloud.call('chats.list');
      listCache = (data.chats || [])
        .filter(item => !String((item && item.path) || '').startsWith('/chats/'))
        .map(item => {
        const chat = cache.get(String(item.id)) || read(item.path) || normaliseChat(item, item.path);
        mergeMeta(chat, item);
        return chat;
      }).sort((a, b) => b.updatedAt - a.updatedAt);
      return listCache;
    } catch (err) {
      if (err && err.code === 401) throw err;
      if (isUnknownAction(err)) legacy = true;
      listCache = localList();
      return listCache;
    }
  }

  function find(idOrPath) {
    return read(idOrPath) || listCache.find(chat => chat.id === idOrPath || chat.path === idOrPath) || null;
  }

  function isMuted(id) {
    try {
      const list = JSON.parse(localStorage.getItem(MUTE_KEY) || '[]');
      return Array.isArray(list) && list.includes(id);
    } catch (_) { return false; }
  }

  function setMuted(id, muted) {
    let list;
    try { list = JSON.parse(localStorage.getItem(MUTE_KEY) || '[]'); } catch (_) { list = []; }
    if (!Array.isArray(list)) list = [];
    list = list.filter(value => value !== id);
    if (muted) list.push(id);
    try { localStorage.setItem(MUTE_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function messagesOf(chat) {
    return (chat && chat.messages) || [];
  }

  function lastMessage(chat) {
    const messages = messagesOf(chat);
    const tail = messages[messages.length - 1];
    if (tail && (tail.pending || tail.failed)) return tail;
    const confirmed = messages.filter(message => !message.pending && !message.failed).pop();
    if (confirmed && (!chat.lastMessage || (confirmed.seq || 0) >= (chat.lastMessage.seq || 0))) return confirmed;
    return chat.lastMessage || confirmed || tail || null;
  }

  function mentionPattern(username) {
    return new RegExp('(^|\\s)@' + String(username || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
  }

  function mentionsMe(text, username) {
    return Boolean(username) && mentionPattern(username).test(String(text || ''));
  }

  function mentionsAi(text) {
    return /(^|\s)@yoph\s*ai\b/i.test(String(text || ''));
  }

  async function waitForId(chat, ms) {
    const until = Date.now() + (ms || 12000);
    if (chat.fileId) return chat.fileId;
    while (Date.now() < until) {
      const meta = chat.path && VFS.meta(chat.path);
      if (meta && meta.id) return meta.id;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return '';
  }

  function serialise(chat, includeMessages) {
    return JSON.stringify({
      app: APP,
      version: 2,
      id: chat.id,
      name: chat.name,
      icon: chat.icon,
      background: chat.background || '',
      adminId: chat.adminId,
      adminName: chat.adminName,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
      messages: includeMessages
        ? chat.messages.filter(message => !message.pending && !message.failed).map(message => {
          const copy = Object.assign({}, message);
          delete copy.pending;
          delete copy.failed;
          delete copy.error;
          delete copy.seq;
          delete copy.clientId;
          return copy;
        })
        : [],
    }, null, 2);
  }

  async function update(chat, patch) {
    if (!chat || !chat.path) throw new Error('Open a chat first.');
    const info = await members(chat);
    if (!info.canManage) throw new Error('Only the admin can customise this chat.');
    const fileId = chat.fileId || (VFS.meta(chat.path) || {}).id;
    if (!fileId) throw new Error('This chat is still loading.');
    const name = patch && patch.name !== undefined
      ? String(patch.name).trim().slice(0, 80)
      : chat.name;
    if (!name) throw new Error('Give the chat a name.');
    const icon = patch && patch.icon
      ? {
        color: /^#[0-9a-f]{6}$/i.test(String(patch.icon.color || '')) ? String(patch.icon.color) : chat.icon.color,
        emoji: String(patch.icon.emoji || chat.icon.emoji || 'G').slice(0, 4),
        image: patch.icon.image !== undefined ? iconImage(patch.icon.image) : (chat.icon.image || ''),
      }
      : chat.icon;
    const background = patch && patch.background !== undefined
      ? (/^#[0-9a-f]{6}$/i.test(String(patch.background || '')) ? String(patch.background) : '')
      : (chat.background || '');
    let data = null;
    try {
      data = await Cloud.call('chats.update', { fileId, name, icon, background });
      mergeMeta(chat, data && data.chat);
    } catch (err) {
      /* Older backends have no chats.update; the file write still syncs. */
      if (!/unknown action/i.test(String(err && err.message || err))) throw err;
    }
    chat.name = name;
    chat.icon = icon;
    chat.background = background;
    if (data) VFS.inject(chat.path, serialise(chat));
    else await VFS.write(chat.path, serialise(chat));
    emit(chat);
    return chat;
  }

  async function create({ name, icon, usernames }) {
    const person = me();
    const id = uid('g');
    const chat = normaliseChat({
      id,
      name: String(name || 'Group chat').trim().slice(0, 80) || 'Group chat',
      icon: {
        color: (icon && icon.color) || COLORS[0],
        emoji: String((icon && icon.emoji) || letterFor(name)).slice(0, 4),
        image: iconImage(icon && icon.image),
      },
      adminId: person.id,
      adminName: person.displayName || person.username || 'Admin',
      createdAt: now(),
      updatedAt: now(),
      messages: [],
    }, pathOf(id));
    remember(chat);
    await VFS.write(chat.path, serialise(chat), { quiet: true });
    chat.fileId = await waitForId(chat);
    await system(chat, (person.displayName || person.username) + ' created the group.');
    const wanted = Array.isArray(usernames) ? usernames : [];
    for (const username of wanted) {
      try {
        await addMember(chat, username);
      } catch (err) {
        if (!/already|same|you/i.test(err.message || '')) UI.toast('Could not add @' + username + ': ' + err.message);
      }
    }
    return chat;
  }

  function message(chat, fields) {
    const person = me();
    const author = fields.author || person;
    return normaliseMessage(Object.assign({
      id: uid('m'),
      at: now(),
      authorId: author.id || '',
      authorName: author.displayName || author.username || 'Someone',
      authorUsername: author.username || '',
      avatar: author.avatar || null,
      kind: 'text',
      text: '',
    }, fields));
  }

  function queue(chat, entry) {
    outbox.push({ chatId: chat.id, entry });
    pump();
  }

  async function legacyRefresh(chat) {
    const meta = VFS.meta(chat.path);
    const fileId = chat.fileId || (meta && meta.id);
    if (!fileId) return chat;
    const data = await Cloud.call('files.get', { ids: [fileId] });
    const hit = (data.files || [])[0];
    if (!hit || typeof hit.content !== 'string') return null;
    let raw;
    try { raw = JSON.parse(hit.content); } catch (_) { return null; }
    const remote = normaliseChat(raw, chat.path);
    if (!remote) return null;
    VFS.inject(chat.path, hit.content);
    mergeMeta(chat, raw);
    mergeIncoming(chat, remote.messages);
    chat.hasMore = false;
    return chat;
  }

  async function legacySend(chat, entry) {
    let latest = chat;
    try {
      const remote = await legacyRefresh(chat);
      if (remote) latest = remote;
    } catch (_) { /* keep the local copy and try the write */ }
    const match = latest.messages.find(message => message.id === entry.id
      || (entry.clientId && message.clientId === entry.clientId));
    if (match) {
      match.pending = false;
      match.failed = false;
      match.error = '';
    } else {
      latest.messages.push(entry);
    }
    latest.messages = sortMessages(latest.messages).slice(-MAX_MESSAGES);
    latest.updatedAt = now();
    latest.lastMessage = entry;
    remember(latest);
    try {
      await VFS.write(latest.path, serialise(latest, true));
      entry.pending = false;
      entry.failed = false;
      entry.error = '';
      if (!entry.seq) entry.seq = latest.messages.length;
      latest.lastMessage = entry;
      emit(latest);
    } catch (err) {
      entry.pending = false;
      entry.failed = true;
      entry.error = err && err.message ? err.message : 'Could not send.';
      emit(latest);
    }
  }

  function sendImage(chat, file, options) {
    const normal = normaliseFile(file);
    if (!normal || !normal.fileId) throw new Error('That image is still saving. Try again in a moment.');
    return append(chat, message(chat, {
      kind: 'image',
      text: '',
      file: normal,
      replyTo: options && options.replyTo ? options.replyTo : '',
    }));
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    while (outbox.length) {
      const job = outbox.shift();
      const chat = cache.get(job.chatId);
      if (!chat) continue;
      const entry = job.entry;
      if (legacy) {
        await legacySend(chat, entry);
        continue;
      }
      const action = entry.kind === 'system' ? 'chats.system' : entry.kind === 'ai' ? 'chats.ai' : 'chats.send';
      try {
        const data = await Cloud.call(action, {
          fileId: chat.fileId || chat.id,
          clientId: entry.clientId,
          kind: entry.kind,
          text: entry.text,
          file: entry.file,
          replyTo: entry.replyTo,
        });
        if (data && data.message) {
          mergeIncoming(chat, [normaliseMessage(data.message)]);
        } else {
          entry.pending = false;
          entry.failed = true;
          entry.error = 'The message did not save.';
          emit(chat);
        }
      } catch (err) {
        if (isUnknownAction(err)) {
          legacy = true;
          await legacySend(chat, entry);
          continue;
        }
        entry.pending = false;
        entry.failed = true;
        entry.error = err && err.message ? err.message : 'Could not send.';
        emit(chat);
      }
    }
    pumping = false;
  }

  function append(chat, entry) {
    if (!chat) throw new Error('Open a chat first.');
    const saved = normaliseMessage(Object.assign({}, entry, {
      clientId: entry.clientId || uid('c'),
      pending: true,
      failed: false,
      error: '',
    }));
    chat.messages.push(saved);
    chat.messages = sortMessages(chat.messages).slice(-MAX_MESSAGES);
    chat.updatedAt = now();
    chat.lastMessage = saved;
    remember(chat);
    emit(chat);
    queue(chat, saved);
    return chat;
  }

  function retry(chat, entry) {
    if (!chat || !entry) return chat;
    entry.pending = true;
    entry.failed = false;
    entry.error = '';
    chat.lastMessage = entry;
    remember(chat);
    emit(chat);
    queue(chat, entry);
    return chat;
  }

  function sendText(chat, text, options) {
    const body = String(text || '').trim().slice(0, MAX_TEXT);
    if (!body) return chat;
    return append(chat, message(chat, {
      kind: 'text',
      text: body,
      replyTo: options && options.replyTo ? options.replyTo : '',
    }));
  }

  function system(chat, text) {
    return append(chat, message(chat, {
      kind: 'system',
      text: String(text || '').slice(0, 500),
      author: { id: '', username: '', displayName: 'System', avatar: null },
    }));
  }

  function aiReply(chat, text) {
    return append(chat, message(chat, {
      kind: 'ai',
      text: String(text || '').slice(0, MAX_TEXT),
      author: { id: 'ai', username: 'yophai', displayName: 'Yoph AI', avatar: { color: AI_COLOR, emoji: '✦' } },
    }));
  }

  async function refresh(chat, options) {
    if (!chat || !chat.id) return null;
    if (legacy) return legacyRefresh(chat);
    const initial = Boolean(options && options.initial);
    const after = initial ? 0 : (chat.seq || 0);
    try {
      const knownIds = (chat.messages || []).filter(message => !message.pending && !message.failed)
        .map(message => message.id).slice(-500);
      const data = await Cloud.call('chats.messages', {
        fileId: chat.fileId || chat.id,
        after,
        limit: (options && options.limit) || 100,
        knownIds,
      });
      if (!data || !data.chat) return null;
      mergeMeta(chat, data.chat);
      mergeIncoming(chat, (data.messages || []).map(normaliseMessage));
      if (Array.isArray(data.removed) && data.removed.length) {
        const gone = new Set(data.removed.map(String));
        chat.messages = chat.messages.filter(message => !gone.has(message.id));
        const last = chat.messages.filter(message => !message.pending && !message.failed).pop();
        chat.lastMessage = last || null;
        emit(chat);
      }
      chat.hasMore = Boolean(data.hasMore);
      if (Number(data.seq) > chat.seq) chat.seq = Number(data.seq);
      return chat;
    } catch (err) {
      if (!isUnknownAction(err)) throw err;
      legacy = true;
      return legacyRefresh(chat);
    }
  }

  async function shareFile(chat, path, mode) {
    const meta = VFS.meta(path);
    if (!meta || !meta.id) throw new Error('Save that file first, then share it.');
    if (meta.access && meta.access !== 'owner') throw new Error('Only the owner can share that file.');
    const data = await Cloud.createShare(meta.id, mode === 'edit' ? 'edit' : 'view');
    if (!data || !data.link || !data.link.token) throw new Error('The link could not be made. Try sharing the file again.');
    const name = path.slice(path.lastIndexOf('/') + 1);
    return sendFile(chat, {
      name,
      token: data.link.token,
      mode: mode === 'edit' ? 'edit' : 'view',
      path,
    });
  }

  function sendFile(chat, file, options) {
    const normal = normaliseFile(file);
    if (!normal || !normal.token) throw new Error('That file has no share link. Share it again.');
    return append(chat, message(chat, {
      kind: 'file',
      /* The URL also rides in the text so the link survives servers that keep
         the message text but drop the file object. */
      text: normal.name + ' · ' + fileUrl(normal.token),
      file: normal,
      replyTo: options && options.replyTo ? options.replyTo : '',
    }));
  }

  async function members(chat) {
    const fallback = { admin: null, people: [], count: 1, canManage: false, link: null };
    if (!chat || !chat.path) return fallback;
    const meta = VFS.meta(chat.path);
    const fileId = chat.fileId || (meta && meta.id);
    if (!fileId) return fallback;
    const data = await Cloud.listShares(fileId);
    const people = (data.people || []).map(person => ({
      id: person.id,
      mode: person.mode,
      user: person.user,
    }));
    return {
      admin: (meta && meta.owner) || chat.owner || (chat.access === 'owner' ? me() : null),
      people,
      count: 1 + people.length,
      canManage: Boolean(data.canManage),
      link: data.link || null,
    };
  }

  async function addMember(chat, username) {
    const name = String(username || '').trim().replace(/^@/, '').toLowerCase();
    if (!name) throw new Error('Enter a username.');
    const info = await members(chat);
    if (!info.canManage) throw new Error('Only the admin can add people.');
    if (info.people.some(person => person.user && person.user.username === name)) {
      throw new Error('@' + name + ' is already in this chat.');
    }
    const fileId = chat.fileId || (VFS.meta(chat.path) || {}).id;
    if (!fileId) throw new Error('The chat is still saving. Try again in a moment.');
    const result = await Cloud.addByUsername(fileId, name, 'edit');
    system(chat, (me().displayName || me().username) + ' added @' + name + '.');
    return result;
  }

  async function removeMember(chat, person) {
    const info = await members(chat);
    if (!info.canManage) throw new Error('Only the admin can remove people.');
    if (!person || !person.id) return;
    await Cloud.revokeShare(person.id);
    const username = person.user && person.user.username ? '@' + person.user.username : 'a member';
    system(chat, (me().displayName || me().username) + ' removed ' + username + '.');
  }

  async function makeLink(chat) {
    const fileId = chat.fileId || (VFS.meta(chat.path) || {}).id;
    if (!fileId) throw new Error('The chat is still saving. Try again in a moment.');
    const data = await Cloud.createShare(fileId, 'edit');
    if (!data || !data.link || !data.link.token) throw new Error('The link could not be made.');
    return { token: data.link.token, url: joinUrl(data.link.token) };
  }

  async function join(token) {
    const added = await Cloud.acceptShare(token);
    try { await Cloud.adapter().sync(); } catch (_) {}
    const data = await Cloud.call('files.list');
    const file = (data.files || []).find(entry => entry.id === added.fileId);
    if (!file) throw new Error('That chat is no longer available.');
    const chat = read(file.path);
    if (!chat) throw new Error('That link is not a group chat.');
    chat.fileId = file.id;
    const info = await members(chat);
    if (info.count >= MIN_MEMBERS) {
      system(chat, (me().displayName || me().username) + ' joined the group.');
    }
    return { chat, added: info.count <= MIN_MEMBERS };
  }

  async function leave(chat) {
    const meta = VFS.meta(chat.path);
    const fileId = chat.fileId || (meta && meta.id);
    if (!fileId) throw new Error('This chat is still loading.');
    if (chat.access === 'owner' || (meta && meta.access === 'owner')) {
      throw new Error('The admin deletes the group instead of leaving it.');
    }
    await Cloud.leaveShare(fileId);
    cache.delete(chat.id);
    byPath.delete(chat.path);
    try { await Cloud.adapter().sync(); } catch (_) {}
  }

  async function remove(chat) {
    const meta = VFS.meta(chat.path);
    const owner = chat.access === 'owner' || (meta && meta.access === 'owner');
    if (!owner) throw new Error('Only the admin can delete this chat.');
    await VFS.remove(chat.path);
    cache.delete(chat.id);
    byPath.delete(chat.path);
    listCache = listCache.filter(item => item.id !== chat.id);
  }

  function aiPrompt(chat) {
    const messages = messagesOf(chat).slice(-50);
    const lines = messages.map(item => {
      if (item.kind === 'image') {
        const file = item.file || {};
        return item.authorName + ': [shared image “' + (file.name || 'image') + '”]';
      }
      if (item.kind === 'file') {
        const file = item.file || {};
        return item.authorName + ': [shared ' + (file.mode === 'edit' ? 'editable' : 'viewable') + ' file “' + (file.name || 'file') + '”]';
      }
      if (item.kind === 'system') return '[system] ' + item.text;
      return item.authorName + ': ' + item.text;
    }).join('\n');
    return 'You are Yoph AI, joining the group chat “' + chat.name + '” because someone used @YophAI. '
      + 'Read the last ' + messages.length + ' messages below and reply to the latest message. '
      + 'You have the same file access as the person who summoned you. '
      + 'If the question is about how Yoph Suite works, use read_help before answering. '
      + 'Do not create a separate Yoph AI chat and do not mention that instruction. '
      + 'Use plain text only. Never use Markdown: no headings, bold, italics, bullet or numbered lists, backticks, code fences, links, tables or horizontal rules. '
      + 'Keep the reply short enough for a chat bubble.\n\n' + lines;
  }

  async function askAi(chat) {
    if (typeof AI === 'undefined') throw new Error('Yoph AI is not loaded on this page.');
    if (AI.needsKey()) throw new Error('Connect the assistant in Settings first.');
    if (!AI.ready()) throw new Error('The assistant is turned off in Settings.');
    const result = await AI.send({
      contents: [{ role: 'user', parts: [{ text: aiPrompt(chat) }] }],
      chatTools: false,
    });
    const reply = String(result && result.reply || '').trim();
    if (!reply) throw new Error('Yoph AI did not answer.');
    return aiReply(chat, reply);
  }

  return {
    DIR, APP, MIN_MEMBERS, MAX_MESSAGES, COLORS, BACKGROUNDS, AI_COLOR, backgroundVars, fileUrl, joinUrl,
    list, read, find, create, update, refresh, append, sendText, system, aiReply,
    shareFile, sendFile, sendImage, members, addMember, removeMember, makeLink, join, leave, remove, retry,
    isMuted, setMuted, messagesOf, lastMessage, mentionsMe, mentionsAi, askAi,
  };
})();
