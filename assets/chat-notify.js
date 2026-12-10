/* Site-wide desktop notifications for group chats. */
const ChatNotify = (() => {
  const SEEN_KEY = 'yoph.chats.seen';
  const MUTE_KEY = 'yoph.chats.muted';
  const NOTIFY_KEY = 'yoph.chats.notify';
  const PROMPT_KEY = 'yoph.chats.notifyPrompt';
  const POLL_MS = 10000;

  let timer = 0;
  let polling = false;
  let starting = false;
  let checking = false;
  let registration = null;
  let workerTried = false;

  const supported = () => typeof Notification !== 'undefined';
  const permission = () => supported() ? Notification.permission : 'unsupported';

  function enabled() {
    if (!supported()) return false;
    try { return localStorage.getItem(NOTIFY_KEY) !== 'off'; } catch (_) { return true; }
  }

  function setEnabled(on) {
    try { localStorage.setItem(NOTIFY_KEY, on ? 'on' : 'off'); } catch (_) {}
    if (on) start(); else stop();
    document.dispatchEvent(new CustomEvent('chat-notify-change'));
  }

  function readSeen() {
    try {
      const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
      if (!raw || typeof raw !== 'object') return {};
      const out = {};
      for (const [id, value] of Object.entries(raw)) {
        if (typeof value === 'string') out[id] = { id: value, seq: 0 };
        else if (typeof value === 'number') out[id] = { id: '', seq: value };
        else if (value && typeof value === 'object') {
          out[id] = { id: String(value.id || ''), seq: Number(value.seq) || 0 };
        }
      }
      return out;
    } catch (_) { return {}; }
  }

  function saveSeen(seen) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (_) {}
  }

  function muted(id) {
    try {
      const list = JSON.parse(localStorage.getItem(MUTE_KEY) || '[]');
      return Array.isArray(list) && list.includes(id);
    } catch (_) { return false; }
  }

  async function ensureWorker() {
    if (workerTried || !('serviceWorker' in navigator)) return;
    workerTried = true;
    try {
      registration = await navigator.serviceWorker.register('notify-sw.js');
    } catch (_) {
      registration = null;
    }
  }

  async function notify(chat, message, count) {
    if (!enabled() || permission() !== 'granted') return;
    const text = message.kind === 'file' ? 'Shared a file' : String(message.text || '').slice(0, 180);
    const body = (count > 1 ? count + ' new messages · ' : '')
      + (message.authorName || 'Someone') + ': ' + text;
    const url = new URL('chats.html?group=' + encodeURIComponent(chat.path || ''), location.href).href;
    const icon = new URL('assets/icon-192.png', location.href).href;
    if (registration) {
      try {
        await registration.showNotification(chat.name || 'Chats', {
          body,
          tag: 'yoph-chat-' + chat.id,
          icon,
          data: { url },
        });
        return;
      } catch (_) { /* fall back to the page constructor */ }
    }
    try {
      const note = new Notification(chat.name || 'Chats', {
        body,
        tag: 'yoph-chat-' + chat.id,
        icon,
      });
      note.onclick = () => {
        const win = window.open(url, '_blank');
        if (win) win.opener = null;
        else location.href = url;
        note.close();
      };
    } catch (_) { /* the browser may refuse without a user gesture */ }
  }

  async function check(chats) {
    if (checking || !Array.isArray(chats) || typeof Cloud === 'undefined' || !Cloud.signedIn) return;
    checking = true;
    try {
    const me = Cloud.user || {};
    const seen = readSeen();
    const background = document.hidden || !document.hasFocus();
    let changed = false;

    for (const chat of chats) {
      const last = chat.lastMessage;
      if (!last || !last.id) continue;
      const previous = seen[chat.id];
      if (!previous) {
        seen[chat.id] = { id: last.id, seq: Number(last.seq) || 0 };
        changed = true;
        continue;
      }
      if (previous.id === last.id) continue;
      if (previous.seq && last.seq && Number(last.seq) <= Number(previous.seq)) continue;

      let fresh = [last];
      if (previous.seq) {
        try {
          const data = await Cloud.call('chats.messages', {
            fileId: chat.fileId || chat.id,
            after: previous.seq,
            limit: 50,
          });
          fresh = data.messages || [];
        } catch (_) { fresh = [last]; }
      }

      const incoming = fresh.filter(message => message
        && message.authorId !== me.id
        && message.kind !== 'system'
        && message.kind !== 'typing');
      seen[chat.id] = { id: last.id, seq: Number(last.seq) || Number(previous.seq) || 0 };
      changed = true;

      if (background && incoming.length && !muted(chat.id)) {
        notify(chat, incoming[incoming.length - 1], incoming.length);
      }
    }

    if (changed) saveSeen(seen);
    } finally {
      checking = false;
    }
  }

  /* `chats.watch` answers with the last message and nothing else, which is all
     a notification needs; `chats.list` carries names, icons and owners too and
     this asks every ten seconds. A backend that predates the smaller call says
     so, and the bigger one is used from then on. */
  let watchUnsupported = false;

  async function watch() {
    if (watchUnsupported) return Cloud.call('chats.list');
    try {
      return await Cloud.call('chats.watch');
    } catch (err) {
      if (!/unknown action/i.test((err && err.message) || '')) throw err;
      watchUnsupported = true;
      return Cloud.call('chats.list');
    }
  }

  async function poll() {
    if (polling || !enabled() || permission() !== 'granted') return;
    if (typeof Cloud === 'undefined' || !Cloud.signedIn) return;
    /* Nothing to notify about while an admin has the site closed, and asking
       would only add a failed request to every tick. */
    if (Cloud.offline) return;
    polling = true;
    try {
      const data = await watch();
      await check(data.chats || []);
    } catch (_) {
      /* A failed poll is retried on the next tick. */
    } finally {
      polling = false;
    }
  }

  async function start() {
    if (timer || starting || !enabled() || permission() !== 'granted') return;
    if (typeof Cloud === 'undefined') return;
    starting = true;
    try {
      await Cloud.booted;
      await ensureWorker();
      if (!Cloud.signedIn || timer) return;
      poll();
      timer = setInterval(poll, POLL_MS);
    } finally {
      starting = false;
    }
  }

  function nudge() {
    if (!enabled() || permission() !== 'granted') return;
    poll();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) nudge();
  });
  window.addEventListener('focus', nudge);
  window.addEventListener('online', nudge);
  window.addEventListener('pageshow', nudge);

  function stop() {
    clearInterval(timer);
    timer = 0;
  }

  async function request() {
    if (!supported()) return 'unsupported';
    let result = Notification.permission;
    if (result === 'default') {
      try { result = await Notification.requestPermission(); } catch (_) { return 'error'; }
    }
    if (result === 'granted') setEnabled(true);
    return result;
  }

  function maybePrompt() {
    if (!supported() || permission() !== 'default' || !enabled()) return;
    try {
      if (localStorage.getItem(PROMPT_KEY)) return;
      localStorage.setItem(PROMPT_KEY, '1');
    } catch (_) {}
    if (typeof UI === 'undefined' || !UI.dialog) return;
    UI.dialog({
      title: 'Desktop notifications',
      body: 'Get a notification when a chat message arrives while Yoph Suite is in the background. You can change this in Settings.',
      confirm: 'Enable',
      cancel: 'Not now',
    }).then(ok => {
      if (!ok) return;
      request().then(result => {
        if (result === 'granted' && UI.toast) UI.toast('Desktop notifications are on.');
        else if (result === 'denied' && UI.toast) UI.toast('Notifications are blocked in the browser.');
      });
    });
  }

  function markSeen(chat) {
    if (!chat || !chat.id) return;
    const messages = chat.messages || [];
    const last = chat.lastMessage || messages.filter(message => !message.pending && !message.failed).pop();
    if (!last || !last.id) return;
    const seen = readSeen();
    seen[chat.id] = { id: last.id, seq: Number(last.seq) || 0 };
    saveSeen(seen);
  }

  document.addEventListener('cloud-changed', () => { if (!timer) start(); });

  return { supported, permission, enabled, setEnabled, request, maybePrompt, start, stop, check, markSeen };
})();
