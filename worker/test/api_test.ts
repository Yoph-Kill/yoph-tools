/* End-to-end tests for the Worker, run against a real SQLite (the engine D1
 * uses) and an in-memory stand-in for R2.
 *
 *   deno test --allow-net --allow-env --allow-read
 *
 * The handlers are the same ones the Supabase suite drives; what changes is the
 * dialect underneath. Anything that only worked because Postgres is Postgres
 * fails here. */

import { DatabaseSync } from 'node:sqlite';
import { createApi } from '../src/api.ts';
import { ADMIN_USER_ID, ApiError, type Db, type Env } from '../src/lib.ts';
import type { Bucket } from '../src/blobs.ts';
import { resetProviders } from '../src/web.ts';

const SCHEMA = await Deno.readTextFile(new URL('../schema.sql', import.meta.url));

class FakeBucket implements Bucket {
  store = new Map<string, { bytes: Uint8Array; type: string }>();
  puts = 0;
  deletes = 0;

  async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }) {
    const bytes = typeof value === 'string'
      ? new TextEncoder().encode(value)
      : value instanceof Uint8Array ? value : new Uint8Array(value);
    this.store.set(key, { bytes, type: String(options?.httpMetadata?.contentType || '') });
    this.puts += 1;
    return { key };
  }

  async get(key: string) {
    const hit = this.store.get(key);
    if (!hit) return null;
    return {
      arrayBuffer: async () => hit.bytes.slice().buffer,
      httpMetadata: { contentType: hit.type },
    };
  }

  async delete(key: string | string[]) {
    for (const one of Array.isArray(key) ? key : [key]) {
      if (this.store.delete(one)) this.deletes += 1;
    }
  }
}

type Caller = { call: (action: string, body?: Record<string, unknown>) => Promise<any> };

async function makeWorld(env: Partial<Env> = {}) {
  /* The provider pauses are per isolate, so a fresh world gets a fresh start. */
  resetProviders();
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(SCHEMA);
  const db: Db = {
    async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
      const statement = sqlite.prepare(text);
      const bound = params as never[];
      /* node:sqlite has separate entry points for statements that return rows
         and statements that do not. */
      if (/^\s*(select|with|pragma|insert|update|delete)/i.test(text) && /returning/i.test(text)) {
        return statement.all(...bound) as T[];
      }
      if (/^\s*(select|with|pragma)/i.test(text)) return statement.all(...bound) as T[];
      statement.run(...bound);
      return [] as T[];
    },
  };
  const bucket = new FakeBucket();
  const settings: Env = {
    archiveAfterDays: 30,
    aiKey: '',
    aiDaily: 300,
    webDaily: 60,
    FILES: bucket,
    ...env,
  };
  const api = createApi(db, settings);
  const caller = (token = ''): Caller => ({
    call: async (action, body = {}) => {
      try {
        return await api.handle(action, body, token);
      } catch (err) {
        if (err instanceof ApiError) return { error: { code: err.code, message: err.message } };
        throw err;
      }
    },
  });
  return { sqlite, db, api, settings, bucket, caller };
}

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error('Assertion failed: ' + message);
}

function equal<T>(actual: T, expected: T, message: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${message}\n  got:      ${a}\n  expected: ${b}`);
}

async function newUser(world: Awaited<ReturnType<typeof makeWorld>>, username: string) {
  const out = await world.caller().call('auth.register', {
    username,
    password: 'testing1234',
    displayName: username[0].toUpperCase() + username.slice(1),
  });
  assert(!out.error, 'register ' + username + ': ' + JSON.stringify(out));
  return { token: out.token as string, user: out.user, call: world.caller(out.token).call };
}

/* ------------------------------------------------------------------ account */

Deno.test('worker: an account gets an icon from its name, not a picker', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'ada');
  equal(person.user.avatar.emoji, 'A', 'the icon letter is the first letter of the name');
  assert(/^#[0-9a-f]{6}$/.test(person.user.avatar.color), 'the icon has a colour');
  equal(person.user.displayName, 'Ada', 'display name is kept');
});

Deno.test('worker: sign up, sign in, session and duplicate names', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'grace');

  const again = await world.caller().call('auth.register', { username: 'grace', password: 'testing1234' });
  equal(again.error.code, 409, 'a taken username is refused');
  const wrong = await world.caller().call('auth.login', { username: 'grace', password: 'nope-nope' });
  equal(wrong.error.code, 401, 'a wrong password is refused');

  const login = await world.caller().call('auth.login', { username: 'grace', password: 'testing1234' });
  assert(login.token, 'login returns a token');
  const session = await world.caller(login.token).call('auth.session');
  equal(session.user.username, 'grace', 'the session knows the user');
  assert(session.user.hash === undefined, 'the hash never leaves the server');

  const anonymous = await world.caller().call('files.list');
  equal(anonymous.error.code, 401, 'a call without a token is refused');
  equal(anonymous.error.message, 'Sign in first.', 'the 401 keeps its words');
  assert(person.token, 'the first token exists');
});

Deno.test('worker: a profile photo is kept and shown', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'joan');
  const photo = 'data:image/webp;base64,' + btoa('RIFFxxxxWEBP');
  const out = await person.call('account.update', { avatarImage: photo });
  equal(out.user.avatar.image, photo, 'the photo comes back on the account');
  const bad = await person.call('account.update', { avatarImage: 'data:image/png;base64,AAAA' });
  equal(bad.error.code, 400, 'only a webp is accepted');
});

/* -------------------------------------------------------------------- files */

Deno.test('worker: files: create, read, conflict and quota', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'linus');

  const docs = await person.call('files.mkdir', { name: 'documents', parentId: '' });
  equal(docs.file.path, '/documents', 'the folder path is built from its parent');

  const made = await person.call('files.put', {
    files: [{ name: 'note.yophdoc', parentId: docs.file.id, app: 'word', content: '<h1>One</h1>' }],
  });
  const file = made.files[0];
  assert(!file.error, 'the file was written: ' + JSON.stringify(file));
  equal(file.path, '/documents/note.yophdoc', 'the file path is built from its parent');
  equal(file.storage, 'drive', 'the page still hears "the body is not in this reply"');
  equal(world.bucket.store.has(`u/${person.user.id}/${file.id}`), true, 'the bytes are in the bucket');

  const listed = await person.call('files.list', { content: true });
  equal(listed.files.length, 2, 'folder and file are listed');
  const found = listed.files.find((row: any) => row.id === file.id);
  equal(found.content, '<h1>One</h1>', 'the text comes back with the list');
  equal(found.remote, true, 'the row says its body lives elsewhere');
  equal(found.access, 'owner', 'the owner owns it');

  const stale = await person.call('files.put', { files: [{ id: file.id, baseRev: 99, content: 'stale' }] });
  equal(stale.files[0].conflict.rev, 1, 'a stale write is reported as a conflict');

  const fresh = await person.call('files.put', { files: [{ id: file.id, baseRev: 1, content: '<h1>Two</h1>' }] });
  equal(fresh.files[0].rev, 2, 'a current write bumps the revision');

  const body = await person.call('files.get', { ids: [file.id] });
  equal(body.files[0].content, '<h1>Two</h1>', 'the body is read back out of the bucket');
  equal(body.files[0].storage, 'drive', 'the reply keeps the storage word the page knows');

  await world.db.query(
    `insert into files (id, owner_id, parent_id, name, path, type, app, content, size, rev, storage, mime, created_at, updated_at)
     values (?, ?, null, ?, ?, 'file', '', '', ?, 1, 'r2', 'text/plain', ?, ?)`,
    ['f_full', person.user.id, 'full.txt', '/full.txt', 400 * 1024 * 1024,
      new Date().toISOString(), new Date().toISOString()],
  );
  const second = await person.call('files.put', { files: [{ name: 'small.txt', parentId: '', content: 'one more byte' }] });
  assert(second.files[0].error, 'the account is full');
  assert(/400 MB/.test(second.files[0].error), 'the quota message is the same');
});

Deno.test('worker: an image is stored as bytes and read back as a data URL', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'ansel');
  const png = 'data:image/png;base64,' + btoa('\x89PNG\r\n\x1a\n' + 'x'.repeat(32));
  const made = await person.call('files.put', { files: [{ name: 'shot.png', parentId: '', content: png }] });
  const file = made.files[0];
  assert(!file.error, 'the image was written: ' + JSON.stringify(file));

  const got = await person.call('files.get', { ids: [file.id] });
  equal(got.files[0].content, png, 'the image comes back unchanged');
  equal(got.files[0].mime, 'image/png', 'the mime is kept');
});

Deno.test('worker: rename, move and delete take the whole subtree', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'edsger');
  const folder = await person.call('files.mkdir', { name: 'work', parentId: '' });
  const inner = await person.call('files.mkdir', { name: 'drafts', parentId: folder.file.id });
  await person.call('files.put', { files: [{ name: 'a.txt', parentId: inner.file.id, content: 'one' }] });

  const moved = await person.call('files.move', { id: inner.file.id, parentId: '' });
  equal(moved.file.path, '/drafts', 'the folder moved to the root');
  const listed = await person.call('files.list', {});
  equal(
    listed.files.find((row: any) => row.name === 'a.txt').path,
    '/drafts/a.txt',
    'the file inside moved with it',
  );

  const renamed = await person.call('files.rename', { id: moved.file.id, name: 'drafts-old' });
  equal(renamed.file.path, '/drafts-old', 'a rename rewrites the prefix');

  const gone = await person.call('files.delete', { ids: [renamed.file.id] });
  equal(gone.deleted, 1, 'one entry was deleted');
  const after = await person.call('files.list', {});
  equal(after.files.length, 1, 'the folder and its file are gone');
});

/* ------------------------------------------------------------------- shares */

Deno.test('worker: sharing with a person and with a link', async () => {
  const world = await makeWorld();
  const owner = await newUser(world, 'owner');
  const guest = await newUser(world, 'guest');

  const made = await owner.call('files.put', { files: [{ name: 'shared.txt', parentId: '', content: 'hello' }] });
  const fileId = made.files[0].id;

  const person = await owner.call('shares.create', { fileId, targetUserId: guest.user.id, mode: 'view' });
  assert(person.share, 'a person share was made');
  equal(person.share.mode, 'view', 'the mode is kept');

  const guestList = await guest.call('files.list', { content: true });
  const seen = guestList.files.find((row: any) => row.id === fileId);
  assert(seen, 'the guest sees the shared file');
  equal(seen.access, 'view', 'and knows it is read only');
  equal(seen.content, 'hello', 'and can read it');

  const write = await guest.call('files.put', { files: [{ id: fileId, content: 'changed' }] });
  equal(write.files[0].error, 'This file is read only.', 'a view share cannot write');

  const link = await owner.call('shares.create', { fileId, mode: 'edit' });
  assert(link.link.token, 'a link token was made');
  const peek = await world.caller().call('shares.peek', { token: link.link.token });
  equal(peek.file.name, 'shared.txt', 'a stranger can see what the link points at');
  equal(peek.mode, 'edit', 'and the mode');

  const joined = await guest.call('shares.accept', { token: link.link.token });
  equal(joined.fileId, fileId, 'accepting returns the file');

  const details = await owner.call('shares.list', { fileId });
  equal(details.canManage, true, 'the owner can manage');
  equal(details.people.length, 1, 'the guest is listed once');
  assert(details.link && details.link.token, 'the link is listed');

  /* A member needs the roster to render a group header, but must not be handed
     the token that lets anyone else in. */
  const seenByGuest = await guest.call('shares.list', { fileId });
  equal(seenByGuest.canManage, false, 'a member cannot manage');
  equal(seenByGuest.people.length, 1, 'a member sees who else is in it');
  equal(seenByGuest.link, null, 'a member never sees the invite link');

  await owner.call('shares.revoke', { shareId: details.people[0].id });
  const after = await guest.call('files.list', {});
  equal(after.files.length, 0, 'revoking takes it back');
});

Deno.test('worker: what you put in a shared folder stays yours', async () => {
  const world = await makeWorld();
  const owner = await newUser(world, 'host');
  const guest = await newUser(world, 'visitor');
  const folder = await owner.call('files.mkdir', { name: 'inbox', parentId: '' });
  await owner.call('shares.create', { fileId: folder.file.id, targetUserId: guest.user.id, mode: 'edit' });

  const mine = await guest.call('files.put', { files: [{ name: 'mine.txt', parentId: folder.file.id, content: 'gift' }] });
  assert(!mine.files[0].error, 'the guest can write into the folder');
  equal(mine.files[0].path, '/inbox/mine.txt', 'it lands inside');

  const deleted = await owner.call('files.delete', { ids: [folder.file.id] });
  equal(deleted.kept, 1, 'the owner is told one entry was kept');

  const guestFiles = await guest.call('files.list', { content: true });
  equal(guestFiles.files.length, 1, 'the guest still has the file');
  equal(guestFiles.files[0].path, '/mine.txt', 'moved out to the top of their tree');
  equal(guestFiles.files[0].content, 'gift', 'with its body');
});

/* -------------------------------------------------------------------- chats */

Deno.test('worker: chat messages append, list and reply', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'ada2');
  /* Chats live under /data/chats in the real tree; the path is what marks a
     file as a chat and what keeps a message out of the tree stamp. */
  const data = await person.call('files.mkdir', { name: 'data', parentId: '' });
  const chats = await person.call('files.mkdir', { name: 'chats', parentId: data.file.id });
  const chat = await person.call('files.put', {
    files: [{ name: 'g_test.yophchat', parentId: chats.file.id, app: 'yoph-chats', content: JSON.stringify({ app: 'yoph-chats', version: 2, name: 'Test' }) }],
  });
  const chatId = chat.files[0].id;

  const sent = await person.call('chats.send', { fileId: chatId, text: 'hello', clientId: 'c1' });
  assert(sent.message.id, 'the message was saved: ' + JSON.stringify(sent));
  equal(sent.message.text, 'hello', 'the text is kept');

  const twice = await person.call('chats.send', { fileId: chatId, text: 'hello', clientId: 'c1' });
  equal(twice.message.id, sent.message.id, 'the same client id does not double-post');

  const system = await person.call('chats.system', { fileId: chatId, text: 'Ada joined' });
  equal(system.message.kind, 'system', 'a system message is its own kind');

  const messages = await person.call('chats.messages', { fileId: chatId });
  equal(messages.messages.length, 2, 'both messages are listed');
  equal(messages.chat.name, 'Test', 'the chat metadata comes back');

  const listed = await person.call('chats.list', {});
  equal(listed.chats.length, 1, 'the chat is in the list');
  equal(listed.chats[0].lastMessage.text, 'Ada joined', 'with its newest message');
});

Deno.test('worker: a chat image is readable by the group', async () => {
  const world = await makeWorld();
  const owner = await newUser(world, 'sender');
  const guest = await newUser(world, 'reader');
  const data = await owner.call('files.mkdir', { name: 'data', parentId: '' });
  const chats = await owner.call('files.mkdir', { name: 'chats', parentId: data.file.id });
  const chat = await owner.call('files.put', {
    files: [{ name: 'g_img.yophchat', parentId: chats.file.id, app: 'yoph-chats', content: JSON.stringify({ app: 'yoph-chats', version: 2 }) }],
  });
  const chatId = chat.files[0].id;
  await owner.call('shares.create', { fileId: chatId, targetUserId: guest.user.id, mode: 'edit' });

  const png = 'data:image/png;base64,' + btoa('\x89PNG\r\n\x1a\n' + 'y'.repeat(24));
  const image = await owner.call('files.put', { files: [{ name: 'pic.png', parentId: '', content: png }] });
  await owner.call('chats.send', {
    fileId: chatId, kind: 'image', text: '',
    file: { fileId: image.files[0].id, name: 'pic.png', mime: 'image/png', size: 30, image: true },
  });

  const got = await guest.call('files.get', { ids: [image.files[0].id] });
  equal(got.files[0].content, png, 'a member can read the image without a share');
});

/* -------------------------------------------------------------------- forms */

Deno.test('worker: a fill link accepts answers without exposing the responses', async () => {
  const world = await makeWorld();
  const owner = await newUser(world, 'maker');
  const form = {
    app: 'yoph-form', version: 1, title: 'Survey', description: '', accepting: true,
    questions: [
      { id: 'q1', type: 'text', label: 'Your name', required: true, options: [] },
      { id: 'q2', type: 'choice', label: 'Pick', required: false, options: ['a', 'b'], multiple: false },
    ],
    responses: [],
  };
  const made = await owner.call('files.put', {
    files: [{ name: 'survey.yophform', parentId: '', app: 'yoph-form', content: JSON.stringify(form) }],
  });
  const fileId = made.files[0].id;
  const link = await owner.call('forms.link', { fileId });
  assert(link.token, 'a link token was made');

  const publicForm = await world.caller().call('forms.public', { token: link.token });
  equal(publicForm.form.title, 'Survey', 'a stranger sees the form');
  assert(publicForm.form.responses === undefined, 'but never the responses');

  const missing = await world.caller().call('forms.submit', { token: link.token, answers: {} });
  equal(missing.error.code, 400, 'a required answer is enforced');

  const sent = await world.caller().call('forms.submit', { token: link.token, answers: { q1: 'Ada', q2: 'a' } });
  assert(sent.ok, 'the answer was taken');

  const mine = await owner.call('forms.get', { fileId });
  equal(mine.form.responses.length, 1, 'the owner sees one response');
  equal(mine.form.responses[0].answers.q1, 'Ada', 'with the answer in it');
});

/* --------------------------------------------------------- planner/calendar */

Deno.test('worker: planner and calendar files round-trip as text', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'planner');
  const plan = JSON.stringify({ tasks: [{ id: 't1', text: 'ship it', done: false }] });
  const cal = JSON.stringify({ calendars: [{ id: 'c1', events: [] }] });

  await person.call('files.mkdir', { name: 'data', parentId: '' });
  const data = (await person.call('files.list', {})).files.find((row: any) => row.name === 'data');
  await person.call('files.put', { files: [{ name: 'planner.json', parentId: data.id, app: 'planner', content: plan }] });
  await person.call('files.put', { files: [{ name: 'calendars.json', parentId: data.id, app: 'calendar', content: cal }] });

  const listed = await person.call('files.list', { content: true });
  const planner = listed.files.find((row: any) => row.name === 'planner.json');
  equal(planner.content, plan, 'the planner text is unchanged');
  equal(planner.path, '/data/planner.json', 'and keeps its path');
  equal(listed.files.find((row: any) => row.name === 'calendars.json').content, cal, 'the calendar text is unchanged');
});

Deno.test('worker: a chat message does not make the file tree look changed', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'stamp');
  const data = await person.call('files.mkdir', { name: 'data', parentId: '' });
  const chats = await person.call('files.mkdir', { name: 'chats', parentId: data.file.id });
  const chat = await person.call('files.put', {
    files: [{ name: 'g_stamp.yophchat', parentId: chats.file.id, app: 'yoph-chats', content: JSON.stringify({ app: 'yoph-chats', version: 2 }) }],
  });
  const first = await person.call('files.list', {});
  const stamp = first.stamp;
  await person.call('chats.send', { fileId: chat.files[0].id, text: 'ping' });
  const again = await person.call('files.list', { stamp });
  equal(again.noChanges, true, 'the poll still says nothing changed');
});

/* -------------------------------------------------------------------- admin */

Deno.test('worker: an admin can close the site until an end time', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'boss');
  await world.db.query('insert into admin_users (user_id, added_by) values (?, null)', [person.user.id]);

  const saved = await person.call('admin.status.save', {
    offline: true, message: 'Back soon', until: new Date(Date.now() + 3600_000).toISOString(),
  });
  equal(saved.offline, true, 'the site is closed');
  const health = await world.caller().call('health');
  equal(health.offline, true, 'health says so, so pages need no second call');
  equal(health.backend, 'cloudflare', 'and says who is answering');

  const past = await person.call('admin.status.save', { offline: true, message: 'x', until: new Date(Date.now() - 1000).toISOString() });
  equal(past.error.code, 400, 'an end time in the past is refused');

  const stranger = await newUser(world, 'notboss');
  const refused = await stranger.call('admin.status.save', { offline: false });
  equal(refused.error.code, 403, 'admins only');
});

Deno.test('worker: admin sees accounts and can remove one', async () => {
  const world = await makeWorld();
  const admin = await newUser(world, 'chief');
  await world.db.query('insert into admin_users (user_id, added_by) values (?, null)', [admin.user.id]);
  const other = await newUser(world, 'gone');
  await other.call('files.put', { files: [{ name: 'a.txt', parentId: '', content: 'x' }] });

  const users = await admin.call('admin.users', {});
  assert(users.users.some((row: any) => row.user.username === 'gone'), 'the account is listed');
  const one = users.users.find((row: any) => row.user.username === 'gone');
  equal(one.fileCount, 1, 'with its file count');

  const removed = await admin.call('admin.account.delete', { userId: other.user.id, message: 'Asked us to leave' });
  assert(removed.ok, 'the account was removed');
  const again = await world.caller().call('auth.register', { username: 'gone', password: 'testing1234' });
  equal(again.error.code, 403, 'and cannot sign up again');
});

Deno.test('worker: a popup is shown once and stops after dismissal', async () => {
  const world = await makeWorld();
  const admin = await newUser(world, 'announcer');
  await world.db.query('insert into admin_users (user_id, added_by) values (?, null)', [admin.user.id]);
  const person = await newUser(world, 'reader2');

  const saved = await admin.call('admin.popup.save', { title: 'Hello', body: 'News' });
  assert(saved.popup.id, 'the popup was saved');
  const seen = await person.call('popup.current', {});
  equal(seen.popup.title, 'Hello', 'a signed-in person sees it');
  await person.call('popup.dismiss', { id: seen.popup.id });
  const after = await person.call('popup.current', {});
  equal(after.popup, null, 'and not again');
});

/* ------------------------------------------------------------------ desktop */

Deno.test('worker: a re-installed computer is listed once, and it is the live one', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'desk');
  await person.call('desktop.register', { deviceId: 'd_old', name: 'Adams-Laptop', platform: 'win32' });
  await world.db.query(
    `update desktop_devices set last_seen = ? where id = ?`,
    [new Date(Date.now() - 60_000).toISOString(), 'd_old'],
  );
  await person.call('desktop.register', { deviceId: 'd_new', name: 'Adams-Laptop', platform: 'win32' });

  const listed = await person.call('desktop.list', {});
  equal(listed.devices.length, 1, 'one row per machine');
  equal(listed.devices[0].id, 'd_new', 'the newest registration wins');
});

Deno.test('worker: a desktop request is queued, polled and answered', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'remote');
  await person.call('desktop.register', { deviceId: 'd1', name: 'Box', platform: 'linux', access: 'allow' });

  const asked = await person.call('desktop.request', { deviceId: 'd1', command: 'list', args: { path: '/' } });
  assert(asked.requestId, 'the request was queued');

  const polled = await person.call('desktop.poll', { deviceId: 'd1' });
  equal(polled.commands.length, 1, 'the machine is handed the command');
  equal(polled.commands[0].action, 'list', 'with its action');

  const pending = await person.call('desktop.result', { requestId: asked.requestId });
  equal(pending.pending, true, 'the answer is not there yet');

  await person.call('desktop.complete', { deviceId: 'd1', requestId: asked.requestId, ok: true, result: { entries: ['a'] } });
  const done = await person.call('desktop.result', { requestId: asked.requestId });
  equal(done.pending, false, 'the answer arrived');
  equal(done.status, 'done', 'and is marked done');

  const askedAgain = await person.call('desktop.request', { deviceId: 'd1', command: 'list', args: { path: '/' } });
  await person.call('desktop.complete', {
    deviceId: 'd1', requestId: askedAgain.requestId, ok: true,
    result: '{"path":"/","folders":[{"name":"Users"}],"files":[],"skipped":1}',
  });
  const parsed = await person.call('desktop.result', { requestId: askedAgain.requestId });
  equal(typeof parsed.result, 'object', 'JSON text from the app is stored as JSON, not as a string');
  equal(parsed.result.folders[0].name, 'Users', 'and keeps what it said');

  const refused = await person.call('desktop.request', { deviceId: 'd1', command: 'format-disk' });
  equal(refused.error.code, 400, 'an action outside the list is refused');

  /* The verb travels in `command` because `action` names the route: sending it
     in `action` replaces the route and the call never arrives. */
  const noVerb = await person.call('desktop.request', { deviceId: 'd1' });
  equal(noVerb.error.code, 400, 'a request with no verb is refused');
});

Deno.test('worker: an approval given on the website travels with the command', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'approver');
  await person.call('desktop.register', { deviceId: 'd1', name: 'Box', platform: 'linux', access: 'ask' });

  const asked = await person.call('desktop.request', { deviceId: 'd1', command: 'search', args: { query: 'tax' }, approved: true });
  const polled = await person.call('desktop.poll', { deviceId: 'd1' });
  equal(polled.commands[0].approved, true, 'the machine is told the person already allowed it');

  /* The next reply starts unapproved: an old yes does not cover new work. */
  await person.call('desktop.request', { deviceId: 'd1', command: 'list', args: { path: '/' } });
  const next = await person.call('desktop.poll', { deviceId: 'd1' });
  const first = String(polled.commands[0].id);
  const second = next.commands.find((c: { id: string }) => String(c.id) !== first);
  equal(second.approved, false, 'a fresh request is not approved on its own');

  const unapproved = await person.call('desktop.request', { deviceId: 'd1', command: 'read', args: { path: '/a' } });
  equal(unapproved.error, undefined, 'a request without the flag is still queued');
});

Deno.test('worker: the arguments a desktop request carries reach the machine', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'args');
  await person.call('desktop.register', { deviceId: 'd1', name: 'Box', platform: 'linux', access: 'allow' });

  /* Postgres handed jsonb back parsed; D1 keeps text, so a payload read
     without parsing arrives as {} and every path the assistant sends is lost. */
  const asked = await person.call('desktop.request', {
    deviceId: 'd1', command: 'list', args: { path: '/Documents/Taxes 2025' },
  });
  const polled = await person.call('desktop.poll', { deviceId: 'd1' });
  equal(polled.commands[0].payload.path, '/Documents/Taxes 2025', 'the path survives the queue');
  equal(polled.commands[0].action, 'list', 'and so does the verb');

  await person.call('desktop.complete', {
    deviceId: 'd1', requestId: asked.requestId, ok: true,
    result: { path: '/Documents', folders: [{ name: 'Taxes 2025', path: '/Documents/Taxes 2025' }] },
  });
  const done = await person.call('desktop.result', { requestId: asked.requestId });
  equal(typeof done.result, 'object', 'the answer comes back as an object, not a string');
  equal(done.result.folders[0].path, '/Documents/Taxes 2025', 'with its paths intact');
});

Deno.test('worker: two people can name their desktop the same thing', async () => {
  const world = await makeWorld();
  const first = await newUser(world, 'first');
  const second = await newUser(world, 'second');

  const one = await first.call('desktop.register', { deviceId: 'my-pc', name: 'PC', access: 'ask' });
  assert(one.device && one.device.id, 'the first machine registers under its own name');

  /* The device id is a name the app picked, not a key the server gave out. */
  const two = await second.call('desktop.register', { deviceId: 'my-pc', name: 'PC', access: 'ask' });
  assert(two.device && two.device.id, 'the second machine registers too');
  assert(two.device.id !== one.device.id, 'and gets an id of its own');

  const theirs = await second.call('desktop.list', {});
  equal(theirs.devices.length, 1, 'the second sees only their machine');
  const ours = await first.call('desktop.list', {});
  equal(ours.devices.length, 1, 'and the first keeps theirs');
  equal(ours.devices[0].id, one.device.id, 'unchanged');
});

/* ----------------------------------------------------------------------- ai */

Deno.test('worker: the assistant says so when the server has no key', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'noai');
  const out = await person.call('ai.generate', { model: 'gemini-3.5-flash-lite', body: { contents: [] } });
  equal(out.error.code, 501, 'no key means 501');
  equal(out.error.message, 'The server has no AI key. Pick a provider in Settings.', 'with the same words');
});

Deno.test('worker: the assistant forwards the same body and keeps the daily cap', async () => {
  const world = await makeWorld({ aiKey: 'test-key', aiDaily: 2 });
  const person = await newUser(world, 'withai');
  const seen: any[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    seen.push({ url: String(input), headers: init?.headers, body: init?.body });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  try {
    const body = { contents: [{ role: 'user', parts: [{ text: 'hello' }] }] };
    const out = await person.call('ai.generate', { model: 'gemini-3.5-flash-lite', body });
    equal(out.candidates[0].content.parts[0].text, 'hi', 'the answer passes through untouched');
    equal(seen[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', 'same endpoint');
    equal(seen[0].body, JSON.stringify(body), 'same request body');
    equal(seen[0].headers['x-goog-api-key'], 'test-key', 'the key stays on the server');

    const refused = await person.call('ai.generate', { model: 'gpt-5', body });
    equal(refused.error.code, 400, 'a model outside the list is refused');

    await person.call('ai.generate', { model: 'gemini-3.5-flash-lite', body });
    const capped = await person.call('ai.generate', { model: 'gemini-3.5-flash-lite', body });
    equal(capped.error.code, 429, 'the daily cap holds');
  } finally {
    globalThis.fetch = realFetch;
  }
});

/* ------------------------------------------------------------------ archive */

Deno.test('worker: an idle account is archived to R2 and comes back on sign in', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'sleepy');
  await person.call('files.put', { files: [{ name: 'note.txt', parentId: '', content: 'cold' }] });
  await world.db.query('update users set seen_at = ? where id = ?', ['2020-01-01T00:00:00.000Z', person.user.id]);
  await world.db.query('delete from sessions where user_id = ?', [person.user.id]);

  const moved = await world.api.sweep();
  equal(moved, 1, 'the sweep moved one account');
  const left = await world.db.query('select id from users where id = ?', [person.user.id]);
  equal(left.length, 0, 'the live rows are gone');
  assert([...world.bucket.store.keys()].some(key => key.startsWith('archive/')), 'the blob is in the bucket');

  const login = await world.caller().call('auth.login', { username: 'sleepy', password: 'testing1234' });
  assert(login.token, 'the account can sign in again');
  const restored = await world.caller(login.token).call('files.list', { content: true });
  equal(restored.files.length, 1, 'its file came back');
  equal(restored.files[0].content, 'cold', 'with its body');
});

/* R2 needs a payment method on the account; D1 does not. So the Worker has to
   work with no bucket at all, keeping the body in the row the way the old
   Supabase store did. Nothing the page sees may change. */
Deno.test('worker: with no bucket, a file keeps its body in the row', async () => {
  const world = await makeWorld({ FILES: undefined });
  const person = await newUser(world, 'nobucket');

  const docs = await person.call('files.mkdir', { name: 'documents', parentId: '' });
  const made = await person.call('files.put', {
    files: [{ name: 'note.yophdoc', parentId: docs.file.id, app: 'word', content: '<h1>One</h1>' }],
  });
  const file = made.files[0];
  assert(!file.error, 'the file was written: ' + JSON.stringify(file));
  equal(file.storage, 'supabase', 'the page is told the body travels with the row');

  const row = (await world.db.query(
    'select content, storage, remote_id from files where id = ?', [file.id],
  ))[0] as any;
  equal(row.content, '<h1>One</h1>', 'the body is in the row');
  equal(row.storage, 'supabase', 'the column says where it is');
  equal(row.remote_id, null, 'nothing points outside the database');

  const listed = await person.call('files.list', { content: true });
  const found = listed.files.find((one: any) => one.id === file.id);
  equal(found.content, '<h1>One</h1>', 'the list still carries the body');
  equal(found.remote, false, 'and says it is not elsewhere');

  const got = await person.call('files.get', { ids: [file.id] });
  equal(got.files[0].content, '<h1>One</h1>', 'files.get reads it back');

  const png = 'data:image/png;base64,' + btoa('\x89PNG\r\n\x1a\n' + 'y'.repeat(24));
  const shot = await person.call('files.put', { files: [{ name: 'shot.png', parentId: '', content: png }] });
  const image = await person.call('files.get', { ids: [shot.files[0].id] });
  equal(image.files[0].content, png, 'an image survives the round trip too');
  equal(image.files[0].mime, 'image/png', 'with its type');

  const fresh = await person.call('files.put', { files: [{ id: file.id, baseRev: 1, content: '<h1>Two</h1>' }] });
  equal(fresh.files[0].rev, 2, 'a second write bumps the revision');
  const after = await person.call('files.get', { ids: [file.id] });
  equal(after.files[0].content, '<h1>Two</h1>', 'and replaces the body in place');
});

Deno.test('worker: with no bucket, the archive lives in a meta row', async () => {
  const world = await makeWorld({ FILES: undefined });
  const person = await newUser(world, 'nobucketnap');
  await person.call('files.put', { files: [{ name: 'note.txt', parentId: '', content: 'cold' }] });
  await world.db.query('update users set seen_at = ? where id = ?', ['2020-01-01T00:00:00.000Z', person.user.id]);
  await world.db.query('delete from sessions where user_id = ?', [person.user.id]);

  const moved = await world.api.sweep();
  equal(moved, 1, 'the sweep moved one account');
  const left = await world.db.query('select id from users where id = ?', [person.user.id]);
  equal(left.length, 0, 'the live rows are gone');
  const index = (await world.db.query("select value from meta where key = 'archive:nobucketnap'"))[0] as any;
  assert(index && /cold/.test(String(index.value)), 'the blob sits in the meta row');

  const login = await world.caller().call('auth.login', { username: 'nobucketnap', password: 'testing1234' });
  const restored = await world.caller(login.token).call('files.list', { content: true });
  equal(restored.files.length, 1, 'its file came back');
  equal(restored.files[0].content, 'cold', 'with its body');
});

Deno.test('worker: with no bucket, a body that lives elsewhere says so plainly', async () => {
  const world = await makeWorld({ FILES: undefined });
  const person = await newUser(world, 'stranded');
  const now = new Date().toISOString();
  await world.db.query(
    `insert into files (id, owner_id, parent_id, name, path, type, app, content, size, rev, storage, remote_id, mime, created_at, updated_at)
     values (?, ?, null, ?, ?, 'file', '', '', ?, 1, 'drive', ?, 'image/webp', ?, ?)`,
    ['f_stranded', person.user.id, 'stranded.webp', '/stranded.webp', 4514578, 'drive-id-1', now, now],
  );
  const got = await person.call('files.get', { ids: ['f_stranded'] });
  equal(got.error.code, 404, 'it is a not-found, not a server error');
  equal(got.error.message, 'That file is no longer in storage.', 'and it uses the wording the page knows');
});

/* ------------------------------------------------------- the wire contract */

Deno.test('worker: the contract the page relies on is unchanged', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'contract');
  const unknown = await person.call('does.not.exist', {});
  equal(unknown.error.code, 404, 'an unknown action is a 404');
  equal(unknown.error.message, 'Unknown action: does.not.exist', 'and echoes the name');
  const missing = await world.caller().call('');
  equal(missing.error.code, 400, 'a missing action is a 400');
  equal(missing.error.message, 'Missing action.', 'with the old words');
});

/* ---------------------------------------------------------------------- web */

/* Every outside call in these tests is answered here, so nothing leaves the
   machine and the request that was sent can be inspected. */
function stubFetch(stub: (url: string, init: any) => Response | Promise<Response>) {
  const real = globalThis.fetch;
  const seen: { url: string; body: string }[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    seen.push({ url, body: String(init?.body || '') });
    return stub(url, init);
  }) as typeof fetch;
  return { seen, restore: () => { globalThis.fetch = real; } };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

Deno.test('worker: a search is answered by grounded 2.5 Flash, then kept', async () => {
  const world = await makeWorld({ aiKey: 'test-key' });
  const person = await newUser(world, 'seeker');
  const stub = stubFetch(url => {
    if (url.includes('generativelanguage')) {
      return json({
        candidates: [{
          content: { parts: [{ text: 'The bridge opened in 1981.' }] },
          groundingMetadata: {
            groundingChunks: [{ web: { uri: 'https://example.org/bridge', title: 'The bridge' } }],
          },
        }],
      });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const first = await person.call('web.search', { query: 'When did the bridge open?' });
    equal(first.answer, 'The bridge opened in 1981.', 'the answer comes back');
    equal(first.sources, [{ title: 'The bridge', url: 'https://example.org/bridge' }], 'with the page it came from');
    equal(first.via, 'google', 'the grounded model answered');
    assert(stub.seen[0].url.includes('/models/gemini-2.5-flash:'), 'grounding is asked of 2.5 Flash');
    equal(JSON.parse(stub.seen[0].body).tools, [{ google_search: {} }], 'with the search tool turned on');

    const again = await person.call('web.search', { query: 'when did  the bridge open?' });
    equal(again.answer, first.answer, 'the same question answers the same way');
    equal(again.cached, true, 'from the cache');
    equal(stub.seen.length, 1, 'and the search is not paid for twice');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: a spent search pool falls back to Wikipedia', async () => {
  const world = await makeWorld({ aiKey: 'test-key' });
  const person = await newUser(world, 'fallback');
  const stub = stubFetch(url => {
    if (url.includes('generativelanguage')) return json({ error: { code: 429 } }, 429);
    if (url.includes('en.wikipedia.org/w/api.php')) {
      return json({ query: { search: [{ title: 'Clifton Suspension Bridge' }] } });
    }
    if (url.includes('/page/summary/')) {
      return json({
        title: 'Clifton Suspension Bridge',
        extract: 'A bridge over the Avon Gorge.',
        content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Clifton_Suspension_Bridge' } },
      });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.search', { query: 'clifton bridge' });
    equal(out.via, 'wikipedia', 'the answer comes from Wikipedia');
    equal(out.answer, 'A bridge over the Avon Gorge.', 'with the article text');
    equal(out.sources[0].url, 'https://en.wikipedia.org/wiki/Clifton_Suspension_Bridge', 'and a link');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: a search key is used first when the server has one', async () => {
  const world = await makeWorld({ aiKey: 'test-key', tavilyKey: 'tvly-test' });
  const person = await newUser(world, 'keyed');
  const stub = stubFetch(url => {
    if (url.includes('api.tavily.com')) {
      return json({
        answer: 'It opened in 1981.',
        results: [{ title: 'The bridge', url: 'https://example.org/bridge', content: 'The bridge opened in 1981.' }],
      });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.search', { query: 'when did the bridge open' });
    equal(out.via, 'tavily', 'the keyed search answers');
    equal(out.answer, 'It opened in 1981.', 'with its own summary');
    equal(out.sources, [{ title: 'The bridge', url: 'https://example.org/bridge' }], 'and its pages');
    const sent = JSON.parse(stub.seen[0].body);
    equal(sent.api_key, 'tvly-test', 'the key travels in the body');
    equal(sent.query, 'when did the bridge open', 'and the question as asked');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: an article that shares no word with the question is not the answer', async () => {
  const world = await makeWorld({ aiKey: 'test-key' });
  const person = await newUser(world, 'offtopic');
  const stub = stubFetch(url => {
    if (url.includes('generativelanguage')) return json({ error: { code: 404 } }, 404);
    if (url.includes('html.duckduckgo.com')) return json({ error: 'blocked' }, 503);
    if (url.includes('en.wikipedia.org/w/api.php')) {
      return json({ query: { search: [{ title: 'Wind turbine' }] } });
    }
    if (url.includes('/page/summary/Wind_turbine')) {
      return json({ title: 'Wind turbine', extract: 'A machine that turns wind into electricity.' });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.search', { query: 'london tube strike' });
    equal(out.error.code, 404, 'an unrelated article is refused');
    equal(out.error.message, 'Nothing on Wikipedia for that.', 'plainly, rather than as an answer');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: a page is read through Jina and falls back to the page itself', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'reader');
  const stub = stubFetch(url => {
    if (url.startsWith('https://r.jina.ai/')) {
      return new Response('Title: Example page\nURL Source: https://example.com/a\n\nMarkdown Content:\nHello from the reader.', {
        headers: { 'Content-Type': 'text/plain' },
      });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.read', { url: 'https://example.com/a' });
    equal(out.via, 'jina', 'Jina Reader read it');
    equal(out.title, 'Example page', 'with its title');
    assert(out.text.includes('Hello from the reader.'), 'and its text');
    equal(out.truncated, false, 'nothing was cut');

    const again = await person.call('web.read', { url: 'https://example.com/a' });
    equal(again.cached, true, 'the second read is free');
    equal(stub.seen.length, 1, 'and does not call out again');
  } finally {
    stub.restore();
  }

  const direct = stubFetch(url => {
    if (url.startsWith('https://r.jina.ai/')) return new Response('busy', { status: 503 });
    if (url.startsWith('https://example.com/b')) {
      return new Response('<html><head><title>Plain</title><style>p{}</style></head><body><h1>One</h1><p>Two &amp; three</p><script>bad()</script></body></html>', {
        headers: { 'Content-Type': 'text/html' },
      });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.read', { url: 'https://example.com/b' });
    equal(out.via, 'direct', 'a busy reader is not a dead end');
    equal(out.title, 'Plain', 'the title is read from the page');
    assert(out.text.includes('Two & three'), 'entities are decoded');
    assert(!out.text.includes('bad()'), 'and scripts are dropped');
  } finally {
    direct.restore();
  }
});

Deno.test('worker: a Wikipedia link is read as its article, not its menus', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'wikiread');
  const stub = stubFetch(url => {
    if (url.includes('en.wikipedia.org/w/api.php')) {
      return json({ query: { pages: { '1234': { title: 'Canberra', extract: 'Canberra is the capital of Australia.' } } } });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('web.read', { url: 'https://en.wikipedia.org/wiki/Canberra' });
    equal(out.via, 'wikipedia', 'the article comes from the API');
    equal(out.title, 'Canberra', 'with its title');
    equal(out.text, 'Canberra is the capital of Australia.', 'and no navigation');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: the reader will not be pointed inside the network', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'guarded');
  const stub = stubFetch(url => { throw new Error('nothing should be fetched: ' + url); });
  try {
    const refused = [
      'http://localhost:8080/x', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://192.168.1.1/',
      'http://172.20.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/',
      'file:///etc/passwd', 'http://user:pass@example.com/', 'http://printer.local/',
    ];
    for (const url of refused) {
      const out = await person.call('web.read', { url });
      equal(out.error.code, 400, url + ' is refused');
    }
    equal(stub.seen.length, 0, 'and nothing was fetched');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: weather and Wikipedia answer in their own shape', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'forecast');
  const stub = stubFetch(url => {
    if (url.includes('geocoding-api.open-meteo.com')) {
      return json({ results: [{ name: 'Bristol', admin1: 'England', country: 'United Kingdom', latitude: 51.45, longitude: -2.59, timezone: 'Europe/London' }] });
    }
    if (url.includes('api.open-meteo.com/v1/forecast')) {
      return json({
        timezone: 'Europe/London',
        current: { temperature_2m: 7.4, apparent_temperature: 5.1, precipitation: 0, weather_code: 61, wind_speed_10m: 14.2 },
        daily: {
          time: ['2026-12-10', '2026-12-11'],
          weather_code: [61, 0],
          temperature_2m_max: [9.2, 6.8],
          temperature_2m_min: [4.1, 2.0],
          precipitation_probability_max: [80, 5],
        },
      });
    }
    if (url.includes('en.wikipedia.org/w/api.php')) {
      return json({ query: { search: [{ title: 'Bristol' }] } });
    }
    if (url.includes('/page/summary/Bristol')) {
      return json({ title: 'Bristol', extract: 'Bristol is a city in England.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Bristol' } } });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    const out = await person.call('weather.get', { place: 'Bristol' });
    equal(out.place, 'Bristol, England, United Kingdom', 'the place is named in full');
    equal(out.current.condition, 'Light rain', 'the code is put into words');
    equal(out.current.tempC, 7.4, 'with the temperature');
    equal(out.days[0].rainChance, 80, 'and the chance of rain');
    equal(out.days[1].condition, 'Clear sky', 'day by day');

    const page = await person.call('wiki.get', { query: 'Bristol' });
    equal(page.title, 'Bristol', 'the article title comes back');
    equal(page.extract, 'Bristol is a city in England.', 'with the opening');
  } finally {
    stub.restore();
  }
});

Deno.test('worker: lookups stop at the daily allowance, and a cache hit does not spend it', async () => {
  const world = await makeWorld({ aiKey: 'test-key', webDaily: 1 });
  const person = await newUser(world, 'budget');
  const stub = stubFetch(url => {
    if (url.includes('generativelanguage')) {
      return json({ candidates: [{ content: { parts: [{ text: 'one' }] } }] });
    }
    throw new Error('unexpected call to ' + url);
  });
  try {
    await person.call('web.search', { query: 'first' });
    const cached = await person.call('web.search', { query: 'first' });
    equal(cached.cached, true, 'the cached answer still comes back');
    const second = await person.call('web.search', { query: 'second' });
    equal(second.error.code, 429, 'a new question is refused once the day is spent');
    equal(second.error.message, 'The assistant has looked things up as much as it can today. Try again tomorrow.',
      'with words a person can act on');
    equal(stub.seen.length, 1, 'only one lookup left the server');
  } finally {
    stub.restore();
  }
});

/* -------------------------------------------------------------- passwords */
Deno.test('worker: a password vault stores only what the device encrypted', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'vault');

  const before = await person.call('passwords.get');
  equal(before.vault, null, 'a new account has no vault yet');

  const made = await person.call('passwords.saveVault', {
    salt: 'c2FsdA==', iterations: 600000, iv: 'aXY=', wrappedKey: 'd3JhcHBlZA==',
  });
  assert(!made.error, 'the vault was created: ' + JSON.stringify(made));

  const got = await person.call('passwords.get');
  equal(got.vault.salt, 'c2FsdA==', 'the salt comes back');
  equal(got.vault.iterations, 600000, 'with its work factor');
  equal(got.vault.wrappedKey, 'd3JhcHBlZA==', 'and the wrapped key');

  const saved = await person.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  assert(!saved.error, 'the entry was saved: ' + JSON.stringify(saved));
  equal(saved.entry.origin, 'https://example.com', 'the origin is kept');

  const listed = await person.call('passwords.list');
  equal(listed.entries.length, 1, 'one entry is listed');
  equal(listed.entries[0].cipher, 'Y2lwaGVy', 'the server returns ciphertext, never a password');

  const again = await person.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'bmV3',
  });
  equal(again.entry.id, saved.entry.id, 'a second save for the same origin updates the row');
  const after = await person.call('passwords.list');
  equal(after.entries.length, 1, 'and does not grow the list');
  equal(after.entries[0].cipher, 'bmV3', 'the new ciphertext is in place');

  const removed = await person.call('passwords.remove', { id: saved.entry.id });
  assert(!removed.error, 'the entry was removed: ' + JSON.stringify(removed));
  equal((await person.call('passwords.list')).entries.length, 0, 'the list is empty again');

  const wrong = await person.call('passwords.reset', { password: 'not-the-password' });
  equal(wrong.error.code, 403, 'a reset needs the account password');
  assert((await person.call('passwords.get')).vault, 'a wrong password leaves the vault alone');

  const reset = await person.call('passwords.reset', { password: 'testing1234' });
  assert(!reset.error, 'the vault was reset');
  equal((await person.call('passwords.get')).vault, null, 'the vault is gone');
});

Deno.test('worker: password rows are validated and scoped to their owner', async () => {
  const world = await makeWorld();
  const owner = await newUser(world, 'ownerpw');
  const other = await newUser(world, 'otherpw');

  const noVault = await owner.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  equal(noVault.error.code, 409, 'an entry needs a vault first');

  await owner.call('passwords.saveVault', {
    salt: 'c2FsdA==', iterations: 600000, iv: 'aXY=', wrappedKey: 'd3JhcHBlZA==',
  });
  const overwrite = await owner.call('passwords.saveVault', {
    salt: 'c2FsdA==', iterations: 600000, iv: 'aXY=', wrappedKey: 'd3JhcHBlZA==',
  });
  equal(overwrite.error.code, 409, 'a second create cannot quietly replace the key');
  const replace = await owner.call('passwords.saveVault', {
    salt: 'c2FsdA==', iterations: 600000, iv: 'aXY=', wrappedKey: 'd3JhcHBlZA==', replace: true,
  });
  assert(!replace.error, 'a deliberate replace is allowed');

  const file = await owner.call('passwords.save', {
    origin: 'file:///etc/passwd', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  equal(file.error.code, 400, 'a non-web origin is refused');
  const path = await owner.call('passwords.save', {
    origin: 'https://example.com/deep/path', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  equal(path.error.code, 400, 'a path is refused rather than silently dropped');
  const plain = await owner.call('passwords.save', {
    origin: 'http://example.com', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  equal(plain.error.code, 400, 'a plain HTTP login is refused');
  const base64 = await owner.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'not base64!',
  });
  equal(base64.error.code, 400, 'ciphertext has to be base64');
  const huge = await owner.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'A'.repeat(17000),
  });
  equal(huge.error.code, 400, 'an oversized entry is refused');

  const mine = await owner.call('passwords.save', {
    origin: 'https://example.com', iv: 'aXY=', cipher: 'Y2lwaGVy',
  });
  assert(!mine.error, 'the owner can save');

  equal((await other.call('passwords.list')).entries.length, 0, 'another account sees nothing');
  equal((await other.call('passwords.get')).vault, null, 'and has no vault');
  const steal = await other.call('passwords.remove', { id: mine.entry.id });
  equal(steal.error.code, 404, 'another account cannot remove the entry');
  equal((await owner.call('passwords.list')).entries.length, 1, 'the owner still has it');
});

Deno.test('worker: saved passwords come back with an archived account', async () => {
  const world = await makeWorld();
  const person = await newUser(world, 'pwcold');
  await person.call('passwords.saveVault', {
    salt: 'c2FsdA==', iterations: 600000, iv: 'aXY=', wrappedKey: 'd3JhcHBlZA==',
  });
  await person.call('passwords.save', { origin: 'https://example.com', iv: 'aXY=', cipher: 'Y2lwaGVy' });
  await world.db.query('update users set seen_at = ? where id = ?', ['2020-01-01T00:00:00.000Z', person.user.id]);
  await world.db.query('delete from sessions where user_id = ?', [person.user.id]);

  equal(await world.api.sweep(), 1, 'the idle account was archived');
  const login = await world.caller().call('auth.login', { username: 'pwcold', password: 'testing1234' });
  assert(login.token, 'the account can sign in again');

  const vault = await world.caller(login.token).call('passwords.get');
  equal(vault.vault.salt, 'c2FsdA==', 'the vault came back with the account');
  const listed = await world.caller(login.token).call('passwords.list');
  equal(listed.entries.length, 1, 'the entry came back too');
  equal(listed.entries[0].cipher, 'Y2lwaGVy', 'still encrypted');
});
