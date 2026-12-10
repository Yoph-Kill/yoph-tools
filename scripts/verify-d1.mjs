/* Compare what D1 holds with what Postgres held, value by value.
 *
 *   node scripts/verify-d1.mjs
 *
 * Row counts alone would hide a shifted column or a lost body, so every field
 * of every row is compared after the same transform scripts/to-d1.mjs applied.
 * This is also the first half of the shadow read: if the tables agree, the
 * handler's reply can only differ by its own logic, not by its data. */

import { readFileSync } from 'node:fs';

const RAW = new URL('../migration/raw/', import.meta.url);
const D1 = new URL('../migration/d1/', import.meta.url);

const TABLES = [
  { name: 'users', pk: 'id', columns: ['id', 'username', 'display_name', 'salt', 'hash', 'avatar_color', 'avatar_emoji', 'avatar_image', 'settings', 'created_at', 'seen_at'], json: ['settings'], time: ['created_at', 'seen_at'] },
  { name: 'sessions', pk: 'id', columns: ['id', 'user_id', 'device', 'created_at', 'seen_at'], time: ['created_at', 'seen_at'] },
  { name: 'files', pk: 'id', columns: ['id', 'owner_id', 'parent_id', 'name', 'path', 'type', 'app', 'content', 'size', 'rev', 'storage', 'remote_id', 'mime', 'created_at', 'updated_at'], time: ['created_at', 'updated_at'] },
  { name: 'shares', pk: 'id', columns: ['id', 'file_id', 'owner_id', 'target_user_id', 'mode', 'token', 'revoked', 'created_at'], bool: ['revoked'], time: ['created_at'] },
  { name: 'meta', pk: 'key', columns: ['key', 'value', 'at'], json: ['value'], time: ['at'] },
  { name: 'chat_messages', pk: 'id', columns: ['seq', 'id', 'file_id', 'client_id', 'author_id', 'author_name', 'author_username', 'avatar_color', 'avatar_emoji', 'avatar_image', 'kind', 'text', 'file', 'reply_to', 'created_at'], json: ['file'], time: ['created_at'] },
  { name: 'form_links', pk: 'id', columns: ['id', 'file_id', 'owner_id', 'token', 'created_at'], time: ['created_at'] },
  { name: 'admin_users', pk: 'user_id', columns: ['user_id', 'added_by', 'created_at'], time: ['created_at'] },
  { name: 'popups', pk: 'id', columns: ['id', 'title', 'body', 'created_at', 'updated_at'], time: ['created_at', 'updated_at'] },
  { name: 'popup_dismissals', pk: 'popup_id, user_id', columns: ['popup_id', 'user_id', 'dismissed_at'], time: ['dismissed_at'] },
  { name: 'deleted_accounts', pk: 'username', columns: ['username', 'message', 'deleted_by', 'deleted_at'], time: ['deleted_at'] },
  { name: 'desktop_devices', pk: 'id', columns: ['id', 'user_id', 'name', 'platform', 'access', 'last_seen', 'created_at'], time: ['last_seen', 'created_at'] },
  { name: 'desktop_commands', pk: 'id', columns: ['id', 'user_id', 'device_id', 'action', 'payload', 'status', 'result', 'error', 'created_at', 'updated_at'], json: ['payload', 'result'], time: ['created_at', 'updated_at'] },
  { name: 'service_status', pk: 'id', columns: ['id', 'offline', 'message', 'until', 'updated_at', 'updated_by'], bool: ['offline'], time: ['until', 'updated_at'] },
];

const readJson = (name, fallback) => {
  try { return JSON.parse(readFileSync(new URL(name, RAW), 'utf8')); } catch { return fallback; }
};

const iso = (value) => {
  if (value == null || value === '') return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? String(value) : at.toISOString();
};

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const database = process.env.D1_ID || '6ab3f3a6-8829-40fb-ba9f-e6579bbc5014';

async function d1(sql) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  const answer = await res.json();
  if (!answer.success) throw new Error(JSON.stringify(answer.errors).slice(0, 300));
  return answer.result[0].results;
}

const bodies = new Map();
for (const row of readFileSync(new URL('bodies.json', D1), 'utf8') ? JSON.parse(readFileSync(new URL('bodies.json', D1), 'utf8')) : []) {
  bodies.set(row.id, row.content);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let problems = 0;

for (const table of TABLES) {
  const rows = readJson(`${table.name}.json`, []);
  const live = await d1(`select ${table.columns.join(', ')} from ${table.name}`);
  const byPk = new Map(live.map((row) => [table.pk.split(',').map((c) => String(row[c.trim()])).join('|'), row]));
  let checked = 0;

  for (const row of rows) {
    const key = table.pk.split(',').map((c) => String(row[c.trim()])).join('|');
    const got = byPk.get(key);
    if (!got) { console.log(`${table.name}: missing ${key}`); problems += 1; continue; }
    byPk.delete(key);
    for (const column of table.columns) {
      let want = row[column];
      if ((table.json || []).includes(column)) want = want == null ? null : typeof want === 'string' ? want : JSON.stringify(want);
      else if (table.time.includes(column)) want = iso(want);
      else if ((table.bool || []).includes(column)) want = want == null ? null : Number(Boolean(want));
      if (table.name === 'files' && column === 'content') want = bodies.get(row.id) ?? '';
      if (!same(want, got[column] === undefined ? null : got[column])) {
        if (problems < 25) {
          console.log(`${table.name}.${column} ${key}: want ${JSON.stringify(want)?.slice(0, 90)} got ${JSON.stringify(got[column])?.slice(0, 90)}`);
        }
        problems += 1;
      }
    }
    checked += 1;
  }
  for (const key of byPk.keys()) { console.log(`${table.name}: extra in D1 ${key}`); problems += 1; }
  console.log(`${table.name}: ${checked}/${rows.length} rows compared`);
}

console.log(problems ? `\n${problems} differences` : '\nD1 matches Postgres, field for field');
process.exit(problems ? 1 : 0);
