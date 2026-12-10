/* A day of writes on the Worker, on two test accounts.
 *
 *   node scripts/soak.mjs --once        # one cycle, for a quick check
 *   node scripts/soak.mjs --hours 24    # the run the runbook asks for
 *
 * Supabase is still the live store, so this writes to the Worker only and
 * checks what comes back. Each cycle does what a person does — save a
 * document, read it, list the tree, send a message, share a link, peek at it,
 * revoke it, edit the planner — and fails loudly if any reply is missing, has
 * the wrong shape, or carries the wrong body.
 *
 * One line of JSON per cycle goes to migration/soak.jsonl so the whole day can
 * be read afterwards. The exit code is non-zero if any cycle failed. */

import { existsSync, appendFileSync, readFileSync } from 'node:fs';

const WORKER_URL = process.env.WORKER_URL || 'https://yoph.yoph-tools.workers.dev/';
const SUPABASE = process.env.SUPABASE_URL || 'https://xatomvnkvcxwqxfxxjrv.supabase.co';
const ENDPOINT = SUPABASE + '/functions/v1/api';
const LOG = new URL('../migration/soak.jsonl', import.meta.url);

const ACCOUNTS = [
  { username: 'shadow.one', password: 'shadow-read-1' },
  { username: 'shadow.two', password: 'shadow-read-2' },
];

const argOf = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? Number(process.argv[at + 1]) : fallback;
};
const HOURS = argOf('--hours', 24);
const INTERVAL_MIN = argOf('--interval', 60);
const ONCE = process.argv.includes('--once');

async function call(url, action, body = {}, token = '') {
  const started = Date.now();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: token ? `Bearer ${token}` : '' },
    body: JSON.stringify({ action, ...body }),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch {
    throw new Error(`${action}: reply was not JSON (${res.status}, ${text.slice(0, 60)})`);
  }
  return { json, ms: Date.now() - started, status: res.status };
}

async function signIn(account) {
  const saved = existsSync(new URL('../migration/shadow-tokens.json', import.meta.url))
    ? JSON.parse(readFileSync(new URL('../migration/shadow-tokens.json', import.meta.url), 'utf8'))
    : {};
  const known = saved[account.username];
  if (known) {
    const { json } = await call(ENDPOINT, 'auth.session', {}, known);
    if (json.user && !json.error) return known;
  }
  const { json } = await call(ENDPOINT, 'auth.login', { username: account.username, password: account.password });
  if (!json.token) throw new Error(`${account.username}: cannot sign in (${JSON.stringify(json).slice(0, 120)})`);
  return json.token;
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

/* One pass over everything a person touches. The cycle number goes into every
   body, so a reply that came from an older write is obvious rather than subtle. */
async function cycle(account, token, n) {
  const marks = [];
  const mark = async (name, fn) => {
    const started = Date.now();
    const value = await fn();
    marks.push({ name, ms: Date.now() - started });
    return value;
  };

  const stamp = `soak ${n} ${new Date().toISOString()}`;

  const put = await mark('files.put', () => call(WORKER_URL, 'files.put', {
    files: [{ name: 'soak.yophdoc', parentId: '', app: 'word', content: `<p>${stamp}</p>` }],
  }, token));
  const doc = put.json.files && put.json.files[0];
  expect(doc && !doc.error, `files.put: ${JSON.stringify(put.json).slice(0, 140)}`);
  expect(typeof doc.rev === 'number', 'files.put: no revision in the reply');

  const got = await mark('files.get', () => call(WORKER_URL, 'files.get', { ids: [doc.id] }, token));
  expect(got.json.files && got.json.files[0], 'files.get: no file in the reply');
  expect(got.json.files[0].content === `<p>${stamp}</p>`, 'files.get: the body is not what was written');

  const list = await mark('files.list', () => call(WORKER_URL, 'files.list', { content: true }, token));
  const seen = (list.json.files || []).find((row) => row.id === doc.id);
  expect(seen, 'files.list: the document is missing from the tree');
  expect(seen.content === `<p>${stamp}</p>`, 'files.list: the body in the tree is stale');

  const chats = await mark('chats.list', () => call(WORKER_URL, 'chats.list', {}, token));
  const chat = (chats.json.chats || [])[0];
  expect(chat, 'chats.list: no chat to write to');
  const sent = await mark('chats.send', () => call(WORKER_URL, 'chats.send', {
    /* The server drops a second message with the same client id — that is the
       point of the id — so each cycle needs its own. */
    fileId: chat.fileId, text: stamp, clientId: `soak-${n}-${Date.now()}`,
  }, token));
  expect(!sent.json.error, `chats.send: ${JSON.stringify(sent.json).slice(0, 140)}`);
  const after = await mark('chats.list again', () => call(WORKER_URL, 'chats.list', {}, token));
  const again = (after.json.chats || []).find((row) => row.fileId === chat.fileId);
  expect(again && again.lastMessage && again.lastMessage.text === stamp, 'chats.list: the message did not arrive');

  const link = await mark('shares.create', () => call(WORKER_URL, 'shares.create', { fileId: doc.id, mode: 'view' }, token));
  expect(link.json.link && link.json.link.token, 'shares.create: no link token');
  const peek = await mark('shares.peek', () => call(WORKER_URL, 'shares.peek', { token: link.json.link.token }, token));
  expect(peek.json.file && peek.json.file.name === 'soak.yophdoc', 'shares.peek: the link does not point at the document');
  await mark('shares.revoke', () => call(WORKER_URL, 'shares.revoke', { fileId: doc.id }, token));

  const planner = JSON.stringify({ version: 1, lists: [{ id: 'l1', name: 'Soak', tasks: [
    { id: 't1', text: stamp, done: false },
  ] }] });
  const plan = await mark('planner write', () => call(WORKER_URL, 'files.put', {
    files: [{ name: 'planner.json', parentId: '', app: 'planner', content: planner }],
  }, token));
  expect(!plan.json.files[0].error, 'planner write: refused');
  const planBack = await mark('planner read', () => call(WORKER_URL, 'files.get', { ids: [plan.json.files[0].id] }, token));
  expect(planBack.json.files[0].content === planner, 'planner read: the body came back changed');

  return { marks, docId: doc.id, rev: doc.rev };
}

const tokens = new Map();
for (const account of ACCOUNTS) tokens.set(account.username, await signIn(account));

const startedAt = Date.now();
const stopAt = startedAt + HOURS * 3600 * 1000;
let cycles = 0;
let failures = 0;

for (;;) {
  const n = cycles + 1;
  const record = { at: new Date().toISOString(), cycle: n, accounts: {}, ok: true };
  for (const account of ACCOUNTS) {
    try {
      const result = await cycle(account, tokens.get(account.username), n);
      const slowest = result.marks.reduce((worst, one) => (one.ms > worst.ms ? one : worst), result.marks[0]);
      record.accounts[account.username] = { ok: true, rev: result.rev, calls: result.marks.length, slowest };
      console.log(`${new Date().toISOString()}  cycle ${n}  ${account.username}  ok  rev ${result.rev}  ${result.marks.length} calls  slowest ${slowest.name} ${slowest.ms}ms`);
    } catch (err) {
      record.ok = false;
      record.accounts[account.username] = { ok: false, error: String(err && err.message || err) };
      console.log(`${new Date().toISOString()}  cycle ${n}  ${account.username}  FAILED  ${err && err.message || err}`);
    }
  }
  if (!record.ok) failures += 1;
  appendFileSync(LOG, JSON.stringify(record) + '\n');
  cycles += 1;

  if (ONCE) break;
  if (Date.now() + INTERVAL_MIN * 60 * 1000 > stopAt) break;
  await new Promise((resolve) => setTimeout(resolve, INTERVAL_MIN * 60 * 1000));
}

console.log(`\n${cycles} cycles, ${failures} with a failure`);
process.exit(failures ? 1 : 0);
