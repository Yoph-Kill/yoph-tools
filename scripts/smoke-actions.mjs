/* Drive every action on the live Worker with throwaway accounts.
 *
 *   node scripts/smoke-actions.mjs                 # against the Worker
 *   node scripts/smoke-actions.mjs --base <url>    # against anything else
 *
 * Two accounts are registered, one shares with the other, and every action is
 * called once with a payload it should accept. Admin actions are called as a
 * non-admin, where the expected answer is 403 rather than a reply. ai.generate
 * is called only to see whether a key is bound.
 *
 * Each line says what came back. A run with no FAIL line is a pass. */

const arg = (name, fallback) => {
  const at = process.argv.indexOf('--' + name);
  return at > -1 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')
    ? process.argv[at + 1] : fallback;
};

const BASE = arg('base', process.env.API || 'https://yoph.yoph-tools.workers.dev/');
const stamp = Date.now().toString(36).slice(-6);
const A = { username: `smoke.a.${stamp}`, password: 'correct horse battery staple 1', device: 'smoke' };
const B = { username: `smoke.b.${stamp}`, password: 'correct horse battery staple 2', device: 'smoke' };

const results = [];
const say = (line) => console.log(line);

async function call(token, action, payload = {}) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
  return { status: res.status, body };
}

function check(action, got, want = {}, options = {}) {
  const err = got.body && got.body.error;
  if (options.expect) {
    const ok = Boolean(err) && Number(err.code) === Number(options.expect);
    results.push({ action, ok, detail: ok ? `as expected: ${options.expect} ${err.message}` : `wanted ${options.expect}, got ${JSON.stringify(got.body).slice(0, 120)}` });
    return;
  }
  if (err) {
    results.push({ action, ok: false, detail: `${err.code} ${err.message}` });
    return;
  }
  for (const key of want) {
    if (!(key in got.body)) {
      results.push({ action, ok: false, detail: `reply has no ${key}: ${JSON.stringify(got.body).slice(0, 120)}` });
      return;
    }
  }
  if (options.check) {
    const why = options.check(got.body);
    results.push({ action, ok: !why, detail: why || options.note || Object.keys(got.body).join(',') });
    return;
  }
  results.push({ action, ok: true, detail: options.note || Object.keys(got.body).join(',') });
}

async function step(action, token, payload, want, options) {
  const got = await call(token, action, payload);
  check(action, got, want || [], options || {});
  const last = results[results.length - 1];
  say(`${last.ok ? '  ok  ' : '  FAIL'} ${action.padEnd(20)} ${last.detail}`);
  return got.body;
}

/* ------------------------------------------------------------------ public */

say(`smoke against ${BASE}`);
say(`accounts ${A.username} and ${B.username}`);
say('');

await step('status.get', '', {}, ['message', 'offline'], { note: 'public status' });
await step('auth.session', '', {}, null, { expect: 401 });
await step('nope.nothing', '', {}, null, { expect: 404 });

/* ------------------------------------------------------------------ signup */

const regA = await step('auth.register', '', { ...A, displayName: 'Smoke A' }, ['token', 'user']);
const regB = await step('auth.register', '', { ...B, displayName: 'Smoke B' }, ['token', 'user']);
const tokenA = regA.token || '';
const tokenB = regB.token || '';
if (!tokenA || !tokenB) {
  say('\ncannot continue without two sessions.');
  process.exit(1);
}
await step('auth.login', '', { ...A }, ['token', 'user']);
await step('auth.login', '', { username: A.username, password: 'wrong password here', device: 'smoke' }, null, { expect: 401 });
await step('auth.session', tokenA, {}, ['user']);

/* ---------------------------------------------------------------- accounts */

await step('settings.get', tokenA, {}, ['settings']);
await step('settings.set', tokenA, { settings: { theme: 'dark' } }, ['settings']);
await step('account.update', tokenA, { displayName: 'Smoke A', avatarColor: '#123456', avatarEmoji: 'A' }, ['user']);
await step('account.update', tokenA, { avatarImage: 'javascript:alert(1)' }, null, { expect: 400 });
await step('popup.current', tokenA, {}, []);
await step('popup.dismiss', tokenA, { id: 'nope' }, []);
const foundB = await step('users.find', tokenA, { username: B.username }, ['user']);
const idB = (foundB.user && foundB.user.id) || '';

/* An icon can be a picture. Small ones travel inline as a data URL; larger
   ones are stored as a file and referenced as `file:<id>`. Both must come back
   the same way they went in, or the header falls back to the emoji. */
const inlineAvatar = 'data:image/webp;base64,' + 'A'.repeat(26000);
await step('account.update', tokenA, { avatarImage: inlineAvatar }, ['user'],
  { check: (b) => b.user.avatar.image === inlineAvatar ? '' : `inline picture came back as ${String(b.user.avatar.image).slice(0, 40)}` });
const storedAvatar = await step('files.put', tokenA, {
  files: [{ name: 'avatar-smoke.webp', mime: 'image/webp', content: inlineAvatar }],
}, ['files']);
const avatarId = storedAvatar.files && storedAvatar.files[0] && storedAvatar.files[0].id;
await step('account.update', tokenA, { avatarImage: 'file:' + avatarId }, ['user'],
  { check: (b) => b.user.avatar.image === 'file:' + avatarId ? '' : `stored picture came back as ${String(b.user.avatar.image).slice(0, 40)}` });
await step('auth.session', tokenA, {}, ['user'],
  { check: (b) => b.user.avatar.image === 'file:' + avatarId ? '' : 'the session forgot the picture' });
await step('files.get', tokenA, { ids: [avatarId] }, ['files'],
  { check: (b) => b.files[0] && b.files[0].content === inlineAvatar ? '' : 'the picture did not come back whole' });
await step('account.update', tokenA, { avatarImage: '' }, ['user'],
  { check: (b) => b.user.avatar.image === '' ? '' : 'the picture could not be cleared' });

/* ------------------------------------------------------------------- files */

const folder = await step('files.mkdir', tokenA, { name: 'smoke-folder' }, ['file']);
const folderId = folder.file && folder.file.id;
const put = await step('files.put', tokenA, {
  files: [
    { name: 'note.txt', parentId: folderId, mime: 'text/plain', content: 'hello from the smoke test' },
    { name: 'picture.webp', parentId: folderId, mime: 'image/webp', content: 'data:image/webp;base64,UklGRgAAAABXRUJQVlA4TAAAAA==' },
  ],
}, ['files']);
const noteId = (put.files && put.files[0] && put.files[0].id) || '';
const pictureId = (put.files && put.files[1] && put.files[1].id) || '';
await step('files.list', tokenA, { content: false }, ['files']);
await step('files.list', tokenA, { content: true }, ['files']);
await step('files.get', tokenA, { ids: [noteId] }, ['files']);
await step('files.rename', tokenA, { id: noteId, name: 'note-renamed.txt' }, ['file']);
await step('files.move', tokenA, { id: noteId, parentId: null }, ['file']);

/* ------------------------------------------------------------------ shares */

const share = await step('shares.create', tokenA, { fileId: pictureId, targetUserId: idB, mode: 'view' }, ['share']);
const shareId = share.share && share.share.id;
await step('shares.list', tokenA, { fileId: pictureId }, ['people']);
await step('shares.list', tokenB, { fileId: pictureId }, ['people']);
await step('shares.peek', '', { token: 'not-a-real-token' }, null, { expect: 404 });

/* ------------------------------------------------------------------- chats */

/* A chat is a JSON file under /data/chats with app 'yoph-chats'. */
const dataFolder = await step('files.mkdir', tokenA, { name: 'data' }, ['file']);
const chatsFolder = await step('files.mkdir', tokenA, { name: 'chats', parentId: dataFolder.file.id }, ['file']);
const chatJson = {
  app: 'yoph-chats', version: 2, id: 'g_smoke', name: 'Smoke group',
  icon: { color: '#112233', emoji: 'S' }, background: '',
  adminId: regA.user.id, adminName: 'Smoke A',
  createdAt: Date.now(), updatedAt: Date.now(), messages: [],
};
const chatPut = await step('files.put', tokenA, {
  files: [{ name: 'g_smoke.json', parentId: chatsFolder.file.id, app: 'yoph-chats', mime: 'application/json', content: JSON.stringify(chatJson) }],
}, ['files']);
const chatId = chatPut.files && chatPut.files[0] && chatPut.files[0].id;
await step('chats.list', tokenA, {}, ['chats']);
await step('chats.messages', tokenA, { fileId: chatId }, ['messages']);
await step('chats.send', tokenA, { fileId: chatId, kind: 'text', text: 'hello there' }, ['message']);
await step('chats.update', tokenA, { fileId: chatId, name: 'smoke chat renamed', icon: { color: '#112233', emoji: 'S' } }, ['chat']);
await step('chats.system', tokenA, { fileId: chatId, text: 'system note' }, ['message']);
await step('chats.ai', tokenA, { fileId: chatId, text: 'ai note' }, ['message']);

/* ------------------------------------------------------------------- forms */

await step('forms.get', tokenA, { fileId: chatId }, null, { expect: 400 });
await step('forms.link', tokenA, { fileId: chatId }, null, { expect: 400 });

/* ---------------------------------------------------------------- forms */

/* A form is a JSON file with app 'yoph-form'. */
const formJson = {
  questions: [
    { id: 'q1', type: 'choice', label: 'Pick one', options: ['alpha', 'beta'] },
    { id: 'q2', type: 'text', label: 'Say something' },
  ],
  responses: [],
};
const formPut = await step('files.put', tokenA, {
  files: [{ name: 'smoke-form.json', mime: 'application/json', app: 'yoph-form', content: JSON.stringify(formJson) }],
}, ['files']);
const formId = (formPut.files && formPut.files[0] && formPut.files[0].id) || '';
await step('forms.get', tokenA, { fileId: formId }, ['form', 'access']);
const formLink = await step('forms.link', tokenA, { fileId: formId }, ['token']);
await step('forms.public', '', { token: formLink.token }, ['form', 'owner']);
await step('forms.submit', '', { token: formLink.token, answers: { q1: 'alpha', q2: 'hello' } }, ['ok']);
await step('forms.get', tokenA, { fileId: formId }, ['form'],
  { check: (b) => (b.form.responses || []).length === 1 ? '' : 'the answer was not kept' });
await step('forms.submit', '', { token: formLink.token, answers: { q1: 'not an option', q2: '' } }, null, { expect: 400 });
await step('forms.unlink', tokenA, { fileId: formId }, ['ok']);
await step('forms.public', '', { token: formLink.token }, null, { expect: 404 });

/* --------------------------------------------------------------- desktop */

const registered = await step('desktop.register', tokenA, { deviceId: 'smoke-device', name: 'Smoke PC', platform: 'linux', access: 'ask' }, ['device']);
/* The server hands back the id it settled on: the name asked for may already
   belong to someone else, in which case it mints one. */
const deviceId = registered.device.id;
if (deviceId !== 'smoke-device') say(`  note  desktop.register   id was taken, given ${deviceId}`);
await step('desktop.list', tokenA, {}, ['devices']);
await step('desktop.access', tokenA, { deviceId, access: 'allow' }, ['device']);
await step('desktop.poll', tokenA, { deviceId }, []);
const request = await step('desktop.request', tokenA, { deviceId, command: 'list', args: { path: '/' } }, ['requestId']);
const requestId = request.requestId;
await step('desktop.result', tokenA, { requestId }, []);
await step('desktop.complete', tokenA, { deviceId, requestId, ok: true, result: { entries: [] } }, []);

/* -------------------------------------------------------------- sharing */

/* A link invite, accepted by the other person, then given up again. */
const invite = await step('shares.create', tokenA, { fileId: pictureId }, ['link']);
await step('shares.accept', tokenB, { token: invite.link.token }, ['fileId', 'mode']);
await step('shares.leave', tokenB, { fileId: pictureId }, ['ok']);
await step('shares.accept', '', { token: 'not-a-real-token' }, null, { expect: 401 });

/* -------------------------------------------------------------------- ai */

const ai = await call(tokenA, 'ai.generate', {
  model: 'gemini-3.5-flash-lite',
  body: { contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: working' }] }] },
});
if (ai.body && ai.body.error && Number(ai.body.error.code) === 501) {
  say('  note  ai.generate        501, no key bound on this Worker');
} else if (ai.body && ai.body.candidates) {
  say('  ok    ai.generate        answered');
} else {
  results.push({ action: 'ai.generate', ok: false, detail: JSON.stringify(ai.body).slice(0, 160) });
  say(`  FAIL  ai.generate        ${JSON.stringify(ai.body).slice(0, 160)}`);
}

/* ------------------------------------------------------------------ admin */

for (const [action, payload] of [
  ['admin.users', {}], ['admin.status.get', {}], ['admin.admins', {}],
  ['admin.files', { userId: idB }], ['admin.file', { fileId: noteId }],
  ['admin.chats', { userId: idB }], ['admin.chat', { fileId: chatId }],
  ['admin.popup.get', {}],
]) {
  await step(action, tokenA, payload, null, { expect: 403 });
}

/* -------------------------------------------------------------- tidy up */

await step('shares.revoke', tokenA, { shareId }, []);
await step('files.delete', tokenA, { ids: [noteId, pictureId] }, []);
await step('auth.logout', tokenA, {}, []);

const failed = results.filter((r) => !r.ok);
say('');
say(`${results.length - failed.length} passed, ${failed.length} failed`);
for (const f of failed) say(`  FAIL ${f.action}: ${f.detail}`);
say('');
/* --------------------------------------------------------------- cleanup */

/* A password change, then the account is deleted the way the app deletes it,
   so a run leaves nothing behind. */
A.password2 = 'a longer replacement password 2';
/* auth.logout ran earlier, so sign in again before changing the password. */
const signedIn = await step('auth.login', '', { username: A.username, password: A.password, device: 'smoke' }, ['token']);
await step('account.credentials', signedIn.token, { currentPassword: A.password, password: A.password2 }, ['user']);
await step('auth.login', '', { username: A.username, password: A.password }, null, { expect: 401 });
const again = await step('auth.login', '', { username: A.username, password: A.password2, device: 'smoke' }, ['token']);
await step('account.delete', again.token, { password: A.password2 }, ['ok']);
await step('auth.login', '', { username: A.username, password: A.password2 }, null, { expect: 401 });
await step('account.delete', tokenB, { password: B.password }, ['ok']);

say(`accounts deleted: ${A.username}, ${B.username}`);
process.exitCode = failed.length ? 1 : 0;
