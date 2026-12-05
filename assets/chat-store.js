/* Group chats: hidden files in /data/chats, owned by the admin and shared
 * through the same share system as every other file. Membership is therefore
 * a file share; a join link is the file's share link. */
const Chats = (() => {
  const DIR = '/data/chats';
  const APP = 'yoph-chats';
  const MAX_MEMBERS = 20;
  const MIN_MEMBERS = 2;
  const MAX_MESSAGES = 500;
  const MAX_TEXT = 4000;
  const MUTE_KEY = 'yoph.chats.muted';

  const COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
    '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

  const uid = prefix => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const now = () => Date.now();
  const letterFor = text => {
    const found = String(text || '').match(/[\p{L}\p{N}]/u);
    return found ? found[0].toUpperCase() : 'G';
  };
  const pathOf = id => DIR + '/' + id + '.json';
  const siteBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const fileUrl = token => siteBase() + 'share.html?t=' + encodeURIComponent(token);
  const joinUrl = token => siteBase() + 'chats.html?join=' + encodeURIComponent(token);
  const me = () => Cloud.user || { id: '', username: '', displayName: 'Someone', avatar: {} };

  function serialise(chat) {
    const out = Object.assign({}, chat);
    delete out.path;
    return JSON.stringify(out, null, 2);
  }

  function normalise(raw, path) {
    if (!raw || raw.app !== APP || !raw.id || !Array.isArray(raw.messages)) return null;
    raw.path = path || raw.path;
    raw.name = String(raw.name || 'Group chat').slice(0, 80);
    raw.icon = {
      color: /^#[0-9a-f]{6}$/i.test((raw.icon && raw.icon.color) || '') ? raw.icon.color : COLORS[0],
      emoji: String((raw.icon && raw.icon.emoji) || letterFor(raw.name)).slice(0, 4),
    };
    raw.messages = raw.messages.filter(message => message && message.id && message.at).map(message => ({
      id: String(message.id),
      at: Number(message.at) || now(),
      authorId: String(message.authorId || ''),
      authorName: String(message.authorName || 'Someone').slice(0, 60),
      authorUsername: String(message.authorUsername || '').slice(0, 24),
      avatar: message.avatar || null,
      kind: message.kind === 'file' || message.kind === 'system' || message.kind === 'ai' ? message.kind : 'text',
      text: String(message.text || '').slice(0, MAX_TEXT),
      file: message.file || null,
    }));
    raw.updatedAt = Number(raw.updatedAt) || (raw.messages.length ? raw.messages[raw.messages.length - 1].at : now());
    return raw;
  }

  function read(path) {
    return normalise(VFS.readJSON(path, null), path);
  }

  function paths() {
    return VFS.children(DIR)
      .filter(entry => !entry.dir && /\.json$/i.test(entry.name))
      .map(entry => entry.path);
  }

  function list() {
    if (!VFS.ready) return [];
    return paths().map(read).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  function find(idOrPath) {
    if (!idOrPath) return null;
    const direct = String(idOrPath);
    if (direct.startsWith('/')) {
      const hit = read(direct);
      if (hit) return hit;
    }
    return list().find(chat => chat.id === direct) || null;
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
    return messages.length ? messages[messages.length - 1] : null;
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
    if (chat.path && VFS.meta(chat.path) && VFS.meta(chat.path).id) return VFS.meta(chat.path).id;
    while (Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 250));
      const meta = chat.path && VFS.meta(chat.path);
      if (meta && meta.id) return meta.id;
    }
    return '';
  }

  async function create({ name, icon, usernames }) {
    const person = me();
    const id = uid('g');
    const chat = {
      app: APP,
      version: 1,
      id,
      name: String(name || 'Group chat').trim().slice(0, 80) || 'Group chat',
      icon: {
        color: (icon && icon.color) || COLORS[0],
        emoji: String((icon && icon.emoji) || letterFor(name)).slice(0, 4),
      },
      adminId: person.id,
      adminName: person.displayName || person.username || 'Admin',
      createdAt: now(),
      updatedAt: now(),
      messages: [],
    };
    chat.path = pathOf(id);
    await VFS.write(chat.path, serialise(chat), { quiet: true });
    await waitForId(chat);
    const fresh = read(chat.path) || chat;
    await system(fresh, (person.displayName || person.username) + ' created the group.');
    const wanted = Array.isArray(usernames) ? usernames : [];
    for (const username of wanted.slice(0, MAX_MEMBERS - 1)) {
      try {
        await addMember(chat, username);
      } catch (err) {
        if (!/already|same|you/i.test(err.message || '')) UI.toast('Could not add @' + username + ': ' + err.message);
      }
    }
    return read(chat.path) || fresh;
  }

  async function save(chat, options) {
    if (!chat || !chat.path) return chat;
    chat.updatedAt = now();
    chat.messages = messagesOf(chat).slice(-MAX_MESSAGES);
    await VFS.write(chat.path, serialise(chat), options);
    return chat;
  }

  /** Read the latest file from the server and merge it into the local tree. */
  async function refresh(chat) {
    if (!chat || !chat.path) return null;
    const meta = VFS.meta(chat.path);
    if (!meta || !meta.id) return read(chat.path);
    try {
      const data = await Cloud.call('files.get', { ids: [meta.id] });
      const hit = (data.files || [])[0];
      if (!hit || typeof hit.content !== 'string') return null;
      if (VFS.read(chat.path) !== hit.content) VFS.inject(chat.path, hit.content);
      return read(chat.path);
    } catch (err) {
      if (err.code === 403 || err.code === 404) return null;
      throw err;
    }
  }

  function message(chat, fields) {
    const person = me();
    const author = fields.author || person;
    return Object.assign({
      id: uid('m'),
      at: now(),
      authorId: author.id || '',
      authorName: author.displayName || author.username || 'Someone',
      authorUsername: author.username || '',
      avatar: author.avatar || null,
      kind: 'text',
      text: '',
    }, fields);
  }

  async function append(chat, entry) {
    if (!chat || !chat.path) throw new Error('Open a chat first.');
    /* Fetch before writing so a message that arrived while this page was quiet
       is not replaced by an older copy. */
    let latest = chat;
    try {
      const remote = await refresh(chat);
      if (remote) latest = remote;
    } catch (_) { /* offline: keep the local copy */ }
    if (!latest.messages.some(item => item.id === entry.id)) latest.messages.push(entry);
    latest.updatedAt = now();
    latest.messages = latest.messages.slice(-MAX_MESSAGES);
    await VFS.write(latest.path, serialise(latest));
    return read(latest.path) || latest;
  }

  async function sendText(chat, text) {
    const body = String(text || '').trim().slice(0, MAX_TEXT);
    if (!body) return chat;
    return append(chat, message(chat, { kind: 'text', text: body }));
  }

  async function system(chat, text) {
    return append(chat, message(chat, {
      kind: 'system',
      text: String(text || '').slice(0, 500),
      author: { id: '', username: '', displayName: 'System', avatar: null },
    }));
  }

  async function aiReply(chat, text) {
    return append(chat, message(chat, {
      kind: 'ai',
      text: String(text || '').slice(0, MAX_TEXT),
      author: { id: 'ai', username: 'yophai', displayName: 'Yoph AI', avatar: { color: '#6b8afd', emoji: '✦' } },
    }));
  }

  async function shareFile(chat, path, mode) {
    const meta = VFS.meta(path);
    if (!meta || !meta.id) throw new Error('Save that file first, then share it.');
    if (meta.access && meta.access !== 'owner') throw new Error('Only the owner can share that file.');
    const data = await Cloud.createShare(meta.id, mode === 'edit' ? 'edit' : 'view');
    if (!data || !data.link || !data.link.token) throw new Error('The link could not be made.');
    const name = path.slice(path.lastIndexOf('/') + 1);
    return append(chat, message(chat, {
      kind: 'file',
      text: '',
      file: {
        name,
        token: data.link.token,
        mode: mode === 'edit' ? 'edit' : 'view',
        path,
      },
    }));
  }

  async function members(chat) {
    const fallback = {
      admin: null,
      people: [],
      count: 1,
      canManage: false,
      link: null,
    };
    if (!chat || !chat.path) return fallback;
    const meta = VFS.meta(chat.path);
    if (!meta || !meta.id) return fallback;
    const data = await Cloud.listShares(meta.id);
    const people = (data.people || []).map(person => ({
      id: person.id,
      mode: person.mode,
      user: person.user,
    }));
    return {
      admin: meta.owner || (meta.access === 'owner' ? me() : null),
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
    if (info.count >= MAX_MEMBERS) throw new Error('This chat already has ' + MAX_MEMBERS + ' people.');
    if (info.people.some(person => person.user && person.user.username === name)) {
      throw new Error('@' + name + ' is already in this chat.');
    }
    const meta = VFS.meta(chat.path);
    if (!meta || !meta.id) throw new Error('The chat is still saving. Try again in a moment.');
    const result = await Cloud.addByUsername(meta.id, name, 'edit');
    await system(chat, (me().displayName || me().username) + ' added @' + name + '.');
    return result;
  }

  async function removeMember(chat, person) {
    const info = await members(chat);
    if (!info.canManage) throw new Error('Only the admin can remove people.');
    if (!person || !person.id) return;
    await Cloud.revokeShare(person.id);
    const username = person.user && person.user.username ? '@' + person.user.username : 'a member';
    await system(chat, (me().displayName || me().username) + ' removed ' + username + '.');
  }

  async function makeLink(chat) {
    const meta = VFS.meta(chat.path);
    if (!meta || !meta.id) throw new Error('The chat is still saving. Try again in a moment.');
    const data = await Cloud.createShare(meta.id, 'edit');
    if (!data || !data.link || !data.link.token) throw new Error('The link could not be made.');
    return {
      token: data.link.token,
      url: joinUrl(data.link.token),
    };
  }

  async function join(token) {
    const added = await Cloud.acceptShare(token);
    try { await Cloud.adapter().sync(); } catch (_) {}
    const data = await Cloud.call('files.list');
    const file = (data.files || []).find(entry => entry.id === added.fileId);
    if (!file) throw new Error('That chat is no longer available.');
    const chat = read(file.path);
    if (!chat) throw new Error('That link is not a group chat.');
    const info = await members(chat);
    if (info.count > MAX_MEMBERS) {
      try { await Cloud.leaveShare(added.fileId); await Cloud.adapter().sync(); } catch (_) {}
      throw new Error('This chat is full (' + MAX_MEMBERS + ' people).');
    }
    if (info.count >= MIN_MEMBERS) {
      await system(chat, (me().displayName || me().username) + ' joined the group.');
    }
    return { chat: read(chat.path) || chat, added: info.count <= MIN_MEMBERS };
  }

  async function leave(chat) {
    const meta = VFS.meta(chat.path);
    if (!meta || !meta.id) throw new Error('This chat is still loading.');
    if (meta.access === 'owner') throw new Error('The admin deletes the group instead of leaving it.');
    await Cloud.leaveShare(meta.id);
    try { await Cloud.adapter().sync(); } catch (_) {}
  }

  async function remove(chat) {
    const meta = VFS.meta(chat.path);
    if (!meta || meta.access !== 'owner') throw new Error('Only the admin can delete this chat.');
    await VFS.remove(chat.path);
  }

  function aiPrompt(chat) {
    const messages = messagesOf(chat).slice(-50);
    const lines = messages.map(item => {
      if (item.kind === 'file') {
        const file = item.file || {};
        return item.authorName + ': [shared ' + (file.mode === 'edit' ? 'editable' : 'viewable') + ' file “' + (file.name || 'file') + '”]';
      }
      if (item.kind === 'system') return '[system] ' + item.text;
      return item.authorName + ': ' + item.text;
    }).join('\n');
    return 'You are Yoph AI, joining the group chat “' + chat.name + '” because someone used @YophAI. '
      + 'Read the last ' + messages.length + ' messages below and reply to the latest message. '
      + 'You can read and change the same files as the person who summoned you. '
      + 'Do not create a separate Yoph AI chat and do not mention that instruction. '
      + 'Keep the reply short enough for a chat bubble.\n\n' + lines;
  }

  async function askAi(chat) {
    if (typeof AI === 'undefined') throw new Error('Yoph AI is not loaded on this page.');
    if (AI.needsKey()) throw new Error('Connect the assistant in Settings first.');
    if (!AI.ready()) throw new Error('The assistant is turned off in Settings.');
    const result = await AI.send({
      contents: [{ role: 'user', parts: [{ text: aiPrompt(chat) }] }],
    });
    const reply = String(result && result.reply || '').trim();
    if (!reply) throw new Error('Yoph AI did not answer.');
    return aiReply(chat, reply);
  }

  return {
    DIR, APP, MAX_MEMBERS, MIN_MEMBERS, MAX_MESSAGES, COLORS, fileUrl, joinUrl,
    list, read, find, create, save, refresh, append, sendText, system, aiReply,
    shareFile, members, addMember, removeMember, makeLink, join, leave, remove,
    isMuted, setMuted, messagesOf, lastMessage, mentionsMe, mentionsAi, askAi,
  };
})();
