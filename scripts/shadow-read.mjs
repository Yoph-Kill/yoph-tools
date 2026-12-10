/* The shadow read: the same request, sent to both backends, compared.
 *
 *   node scripts/shadow-read.mjs --seed     # write test data on Supabase
 *   node scripts/shadow-read.mjs --sync     # sign in, then copy the tables
 *   node scripts/shadow-read.mjs            # compare the replies, in process
 *   node scripts/shadow-read.mjs --http     # same, against the deployed Worker
 *
 * Supabase answers over HTTPS. The Worker is not deployed yet, so it answers
 * in this process: the same handlers from worker/src/api.ts, run against the
 * real D1 through its REST API. Same code, same data, two stores — which is
 * what the runbook asks for before any switch.
 *
 * The runbook names `planner.get` as one of the three reads. There is no such
 * action in either backend: the planner is /data/planner.json, read through
 * files.get. That file is compared instead. */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createApi } from '../worker/src/api.ts';

const SUPABASE = process.env.SUPABASE_URL || 'https://xatomvnkvcxwqxfxxjrv.supabase.co';
const ENDPOINT = SUPABASE + '/functions/v1/api';
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const D1_ID = process.env.D1_ID || '6ab3f3a6-8829-40fb-ba9f-e6579bbc5014';

const SEED = process.argv.includes('--seed');

const ACCOUNTS = [
  { username: 'shadow.one', password: 'shadow-read-1' },
  { username: 'shadow.two', password: 'shadow-read-2' },
];

async function sb(action, body = {}, token = '') {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: token ? `Bearer ${token}` : '' },
    body: JSON.stringify({ action, ...body }),
  });
  return res.json();
}

function d1Db() {
  return {
    async query(text, params = []) {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/d1/database/${D1_ID}/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: text, params }),
      });
      const answer = await res.json();
      if (!answer.success) throw new Error(JSON.stringify(answer.errors).slice(0, 300));
      return answer.result[0].results || [];
    },
  };
}

const workerApi = () => createApi(d1Db(), { archiveAfterDays: 30, aiKey: '', aiDaily: 300 });

/* Two ways to ask the Worker: in this process, against the real D1 (no deploy
   needed), or over HTTPS at the deployed address (`--http`), which is the only
   way to prove the edge, the bundle and the bindings are right too. */
const WORKER_URL = process.env.WORKER_URL || 'https://yoph.yoph-tools.workers.dev/';
const OVER_HTTP = process.argv.includes('--http');

async function worker(action, body, token) {
  if (OVER_HTTP) {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token ? `Bearer ${token}` : '' },
      body: JSON.stringify({ action, ...body }),
    });
    return res.json();
  }
  try {
    return await workerApi().handle(action, body, token);
  } catch (err) {
    return { error: { code: err.code || 500, message: err.message } };
  }
}

async function signIn(account) {
  const login = await sb('auth.login', { username: account.username, password: account.password });
  if (login.token) return login.token;
  const made = await sb('auth.register', {
    username: account.username,
    password: account.password,
    displayName: account.username,
  });
  if (!made.token) throw new Error('could not make ' + account.username + ': ' + JSON.stringify(made));
  return made.token;
}

/* Two accounts, each with a document, a planner, a calendar, a chat with
   messages and a share — enough that every read in the runbook has something
   in it. Nothing is written twice: the first file at /data/planner.json is the
   marker that this account was already seeded. */
async function seed(token, label) {
  const existing = await sb('files.list', {}, token);
  const planner = existing.files.find((row) => row.path === '/data/planner.json');
  if (planner) return { seeded: false };

  const docs = await sb('files.mkdir', { name: 'documents', parentId: '' }, token);
  await sb('files.mkdir', { name: 'data', parentId: '' }, token);
  const data = (await sb('files.list', {}, token)).files.find((row) => row.path === '/data');
  await sb('files.mkdir', { name: 'chats', parentId: data.id }, token);
  const chats = (await sb('files.list', {}, token)).files.find((row) => row.path === '/data/chats');

  await sb('files.put', {
    files: [{ name: `${label}.yophdoc`, parentId: docs.file.id, app: 'word', content: `<h1>${label}</h1><p>shadow</p>` }],
  }, token);
  await sb('files.put', {
    files: [{
      name: 'planner.json', parentId: data.id, app: 'planner',
      content: JSON.stringify({
        version: 1,
        lists: [{ id: 'l1', name: 'Today', tasks: [{ id: 't1', text: 'Compare replies', done: false }] }],
      }, null, 2),
    }],
  }, token);
  await sb('files.put', {
    files: [{
      name: 'calendars.json', parentId: data.id, app: 'calendar',
      content: JSON.stringify({ calendars: [{ id: 'c1', name: 'Personal', events: [] }] }, null, 2),
    }],
  }, token);
  const chat = await sb('files.put', {
    files: [{
      name: `g_${label}.yophchat`, parentId: chats.id, app: 'yoph-chats',
      content: JSON.stringify({ app: 'yoph-chats', version: 2, name: `${label} chat`, icon: { color: '#7fa99b', emoji: 'G' } }, null, 2),
    }],
  }, token);
  const chatId = chat.files[0].id;
  await sb('chats.send', { fileId: chatId, text: 'first', clientId: 'shadow-1' }, token);
  await sb('chats.send', { fileId: chatId, text: 'second', clientId: 'shadow-2' }, token);

  const doc = (await sb('files.list', {}, token)).files.find((row) => row.name === `${label}.yophdoc`);
  await sb('shares.create', { fileId: doc.id, mode: 'view' }, token);
  return { seeded: true, chatId, docId: doc.id };
}

/* Order is not part of the contract; content is. */
function normalise(value) {
  if (Array.isArray(value)) return value.map(normalise);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (key === 'serverTime') continue;
    out[key] = normalise(value[key]);
  }
  if (Array.isArray(out.files)) out.files.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (Array.isArray(out.chats)) out.chats.sort((a, b) => String(a.fileId).localeCompare(String(b.fileId)));
  if (Array.isArray(out.messages)) out.messages.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return out;
}

/* Supabase hands back Postgres Date objects through String(), so a timestamp
   arrives as "Thu Dec 10 2026 14:54:57 GMT+0000 (…)". The Worker returns
   ISO-8601, which is the form the page writes itself. Both parse to the same
   instant, so a timestamp pair is compared as an instant, not as text. */
function asInstant(value) {
  if (typeof value !== 'string') return null;
  if (!/^[A-Z][a-z]{2} .* GMT|^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : at;
}

/* Supabase renders a Postgres timestamp through String(Date), which throws
   away the milliseconds the column holds. Everything that carries a time is
   therefore compared at second precision: a difference smaller than that is a
   rendering artefact, not a difference in the data. */
function soften(value, key) {
  if (typeof value === 'number' && value > 1e12 && value < 2e12) return Math.floor(value / 1000);
  if (typeof value === 'string' && key === 'stamp') {
    const parts = value.split(':');
    if (parts.length === 4) parts[2] = String(Math.floor(Number(parts[2]) / 1000));
    return parts.join(':');
  }
  if (Array.isArray(value)) return value.map((item) => soften(item, key));
  if (value && typeof value === 'object') {
    const out = {};
    for (const name of Object.keys(value)) out[name] = soften(value[name], name);
    return out;
  }
  return value;
}

function differences(a, b, path = '', found = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return found;
  const left = asInstant(a);
  const right = asInstant(b);
  if (left != null && right != null && Math.floor(left / 1000) === Math.floor(right / 1000)) return found;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) differences(a[key], b[key], path ? `${path}.${key}` : key, found);
    return found;
  }
  found.push({ path, supabase: a, worker: b });
  return found;
}

if (SEED) {
  for (const account of ACCOUNTS) {
    const token = await signIn(account);
    const result = await seed(token, account.username.split('.')[1]);
    console.log(`${account.username}: ${result.seeded ? 'seeded' : 'already there'}`);
  }
  process.exit(0);
}

/* Sign in first, then copy: a login writes a session row, and the Worker can
   only accept a token whose row is in D1. Doing it in this order means the
   tokens used for the comparison exist on both sides. */
const TOKEN_FILE = new URL('../migration/shadow-tokens.json', import.meta.url);
const saved = existsSync(TOKEN_FILE) ? JSON.parse(readFileSync(TOKEN_FILE, 'utf8')) : {};
const tokens = new Map();
let fresh = false;

for (const account of ACCOUNTS) {
  const known = saved[account.username];
  if (known) {
    const check = await sb('auth.session', {}, known);
    if (check.user && !check.error) {
      tokens.set(account.username, known);
      continue;
    }
  }
  tokens.set(account.username, await signIn(account));
  fresh = true;
}
writeFileSync(TOKEN_FILE, JSON.stringify(Object.fromEntries(tokens), null, 1));

/* A brand new session row exists only in Supabase; the Worker needs the copy. */
if (fresh || process.argv.includes('--sync')) {
  const env = { ...process.env };
  execFileSync('node', ['scripts/pull-supabase.mjs'], { stdio: 'inherit', env });
  execFileSync('node', ['scripts/to-d1.mjs'], { stdio: 'inherit', env });
  execFileSync('node', ['scripts/load-d1.mjs'], { stdio: 'inherit', env });
}

const report = [];
let failed = 0;

for (const account of ACCOUNTS) {
  const token = tokens.get(account.username);
  const list = await sb('files.list', {}, token);
  const planner = list.files.find((row) => row.path === '/data/planner.json');

  const cases = [
    ['files.list', { content: true }, 'files'],
    ['chats.list', {}, 'chats'],
    ['files.get (planner)', { ids: planner ? [planner.id] : [] }, 'files'],
  ];

  for (const [name, body, expectKey] of cases) {
    const action = name.startsWith('files.get') ? 'files.get' : name;
    const left = await sb(action, body, token);
    const right = await worker(action, body, token);
    const diffs = differences(soften(normalise(left), ''), soften(normalise(right), ''));
    const ok = diffs.length === 0 && Boolean(left[expectKey] || left.error);
    report.push({ account: account.username, action: name, ok, differences: diffs.slice(0, 5) });
    if (!ok) failed += 1;
    console.log(`${ok ? 'same' : 'DIFFERS'}  ${account.username}  ${name}${ok ? '' : '  ' + diffs.length + ' field(s)'}`);
    for (const diff of diffs.slice(0, 5)) {
      console.log(`   ${diff.path}: supabase=${JSON.stringify(diff.supabase)?.slice(0, 80)} worker=${JSON.stringify(diff.worker)?.slice(0, 80)}`);
    }
  }
}

writeFileSync(new URL('../migration/shadow-read.json', import.meta.url), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} read(s) differ` : '\nevery shadow read matched');
process.exit(failed ? 1 : 0);
