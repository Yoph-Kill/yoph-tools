/* Walk the admin actions with a throwaway account that has been made an admin.
 *
 *   node scripts/smoke-admin.mjs --username <name> --password <pw>
 *
 * The account has to be promoted first, because only the owner is an admin by
 * default:
 *
 *   npx wrangler d1 execute yoph --remote \
 *     --command "insert into admin_users (user_id) select id from users where username = '<name>'"
 *
 * It ends by deleting the account, which takes its admin row with it. */

const arg = (name, fallback) => {
  const at = process.argv.indexOf('--' + name);
  return at > -1 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};

const BASE = arg('base', process.env.API || 'https://yoph.yoph-tools.workers.dev/');
const username = arg('username', '');
const password = arg('password', '');
if (!username || !password) {
  console.log('usage: node scripts/smoke-admin.mjs --username <name> --password <pw>');
  process.exit(2);
}

const results = [];
const say = (line) => console.log(line);

async function call(token, action, payload = {}) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
  return { status: res.status, body };
}

async function step(action, token, payload, want, options = {}) {
  const got = await call(token, action, payload);
  const err = got.body && got.body.error;
  let ok = true;
  let detail = '';
  if (options.expect) {
    ok = Boolean(err) && Number(err.code) === Number(options.expect);
    detail = ok ? `as expected: ${options.expect} ${err.message}` : `wanted ${options.expect}, got ${JSON.stringify(got.body).slice(0, 120)}`;
  } else if (err) {
    ok = false;
    detail = `${err.code} ${err.message}`;
  } else {
    for (const key of want || []) {
      if (!(key in got.body)) { ok = false; detail = `reply has no ${key}: ${JSON.stringify(got.body).slice(0, 120)}`; break; }
    }
    if (ok && options.check) {
      const why = options.check(got.body);
      ok = !why;
      detail = why || Object.keys(got.body).join(',');
    } else if (ok) detail = options.note || Object.keys(got.body).join(',');
  }
  results.push({ action, ok, detail });
  say(`${ok ? '  ok  ' : '  FAIL'} ${action.padEnd(20)} ${detail}`);
  return got.body;
}

const login = await call('', 'auth.login', { username, password, device: 'smoke' });
if (!login.body.token) {
  console.log('could not sign in:', JSON.stringify(login.body).slice(0, 200));
  process.exit(1);
}
const token = login.body.token;
const me = login.body.user;
say(`admin sweep against ${BASE} as ${username} (${me.id})`);
say('');

/* A plain account to look at, and to add and remove as an admin. */
const stamp = Date.now().toString(36).slice(-6);
const other = { username: 'smoke.plain.' + stamp, password: 'a plain password 1234', device: 'smoke' };
const plain = await call('', 'auth.register', { ...other, displayName: 'Plain Person' });
const plainId = plain.body.user && plain.body.user.id;
const plainToken = plain.body.token || '';
await call(plainToken, 'files.put', { files: [{ name: 'plain-note.txt', mime: 'text/plain', content: 'a note' }] });

await step('admin.users', token, {}, ['users'],
  { check: (b) => b.users.some(u => u.user && u.user.id === plainId) ? '' : 'the new account is not in the list' });
await step('admin.files', token, { userId: plainId }, ['files'],
  { check: (b) => b.files.length > 0 ? '' : 'the account has no files' });
const firstFile = (await call(token, 'admin.files', { userId: plainId })).body.files[0];
await step('admin.file', token, { fileId: firstFile.id }, ['file'],
  { check: (b) => 'content' in b ? '' : 'the body was not included' });
await step('admin.chats', token, { userId: plainId }, ['chats']);
await step('admin.chat', token, { fileId: firstFile.id }, ['file'],
  { check: (b) => Array.isArray(b.messages) ? '' : 'no messages list' });

/* A notice, then an outage page, both of which a visitor can see. */
await step('admin.popup.get', token, {}, ['popup']);
await step('admin.popup.save', token, { title: 'Smoke notice', body: 'Testing the notice.', newPopup: true }, ['popup'],
  { check: (b) => b.popup && b.popup.title === 'Smoke notice' ? '' : 'the notice did not take' });
await step('popup.current', plainToken, {}, ['popup'],
  { check: (b) => b.popup && b.popup.title === 'Smoke notice' ? '' : 'the notice is not showing for a user' });
await step('admin.popup.delete', token, {}, ['ok']);
await step('popup.current', plainToken, {}, ['popup'],
  { check: (b) => !b.popup ? '' : 'the notice is still showing' });

await step('admin.status.get', token, {}, ['offline', 'message', 'serverTime']);
await step('admin.status.save', token, { message: 'Back soon', offline: true, until: new Date(Date.now() + 3600000).toISOString() }, ['offline', 'message'],
  { check: (b) => b.offline === true ? '' : 'the status did not take' });
await step('status.get', '', {}, ['offline', 'message'],
  { check: (b) => b.offline === true ? '' : 'a visitor does not see the outage' });
await step('admin.status.save', token, { message: '', offline: false }, ['offline'],
  { check: (b) => b.offline === false ? '' : 'the outage did not clear' });
await step('status.get', '', {}, ['offline'], { check: (b) => b.offline === false ? '' : 'the outage is still showing' });
await step('admin.status.save', token, { offline: true, message: 'no end time' }, null, { expect: 400 });

await step('admin.admins', token, {}, ['admins'],
  { check: (b) => b.admins.some(a => a.user && a.user.id === me.id) ? '' : 'I am not in the admin list' });
await step('admin.admins.add', token, { userId: plainId }, ['ok', 'user'],
  { check: (b) => b.user && b.user.id === plainId ? '' : 'the new admin was not added' });
await step('admin.admins', token, {}, ['admins'],
  { check: (b) => b.admins.some(a => a.user && a.user.id === plainId) ? '' : 'the new admin is not listed' });
await step('admin.admins.remove', token, { userId: plainId }, ['ok']);
await step('admin.admins', token, {}, ['admins'],
  { check: (b) => b.admins.some(a => a.user && a.user.id === plainId) ? 'still an admin' : '' });

/* The owner keeps the keys whatever happens. */
const permanent = (await call(token, 'admin.admins')).body.admins.find(a => a.permanent);
await step('admin.admins.remove', token, { userId: permanent.user.id }, null, { expect: 403 });

/* Nothing but an admin gets in. */
await step('admin.users', plainToken, {}, null, { expect: 403 });
await step('admin.admins', '', null, null, { expect: 401 });

await step('admin.account.delete', token, { userId: me.id, message: 'trying to delete myself' }, null, { expect: 403 });
await step('admin.account.delete', token, { userId: plainId, message: 'Removed by the smoke test.' }, ['ok', 'username']);
/* A removed account is told why, so signing in again says the admin's words
   rather than "wrong password". */
await step('auth.login', '', { username: other.username, password: other.password }, null,
  { expect: 403, check: (b) => (b.error && /Removed by the smoke test/.test(b.error.message)) ? '' : 'the message was not passed on' });

/* Deleting the admin itself takes its admin row with it. */
await step('account.delete', token, { password }, ['ok']);

const failed = results.filter(r => !r.ok).length;
say('');
say(`${results.length - failed} passed, ${failed} failed`);
if (failed) process.exit(1);
