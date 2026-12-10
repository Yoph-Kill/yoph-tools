/* Turn the Postgres dump into SQLite INSERTs.
 *
 *   node scripts/to-d1.mjs            # rows that keep their bodies inline
 *   node scripts/to-d1.mjs --r2       # rows that point at an R2 object instead
 *
 * Only the types change, as the runbook says: timestamps become ISO-8601 text,
 * jsonb becomes JSON text, booleans become 0/1. Every statement is
 * `insert ... on conflict (<pk>) do nothing`, so running the load twice inserts
 * nothing the second time — that is the idempotency check, not a coincidence.
 *
 * `--r2` writes `storage = 'r2'` and `remote_id = u/<owner>/<id>` with an empty
 * `content`, which is the shape after scripts/files-to-r2.mjs has run. Without
 * the flag the bodies stay in the row, which is what the Worker reads when a
 * file has no R2 object. */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const RAW = new URL('../migration/raw/', import.meta.url);
const OUT = new URL('../migration/d1/', import.meta.url);
const R2 = process.argv.includes('--r2');

const TABLES = [
  {
    name: 'users', pk: 'id',
    columns: ['id', 'username', 'display_name', 'salt', 'hash', 'avatar_color', 'avatar_emoji', 'avatar_image', 'settings', 'created_at', 'seen_at'],
    json: ['settings'], time: ['created_at', 'seen_at'],
  },
  {
    name: 'sessions', pk: 'id',
    columns: ['id', 'user_id', 'device', 'created_at', 'seen_at'],
    time: ['created_at', 'seen_at'],
  },
  {
    name: 'files', pk: 'id',
    columns: ['id', 'owner_id', 'parent_id', 'name', 'path', 'type', 'app', 'content', 'size', 'rev', 'storage', 'remote_id', 'mime', 'created_at', 'updated_at'],
    time: ['created_at', 'updated_at'],
  },
  {
    name: 'shares', pk: 'id',
    columns: ['id', 'file_id', 'owner_id', 'target_user_id', 'mode', 'token', 'revoked', 'created_at'],
    bool: ['revoked'], time: ['created_at'],
  },
  {
    name: 'meta', pk: 'key',
    columns: ['key', 'value', 'at'],
    json: ['value'], time: ['at'],
  },
  {
    name: 'chat_messages', pk: 'id',
    columns: ['seq', 'id', 'file_id', 'client_id', 'author_id', 'author_name', 'author_username',
      'avatar_color', 'avatar_emoji', 'avatar_image', 'kind', 'text', 'file', 'reply_to', 'created_at'],
    json: ['file'], time: ['created_at'],
  },
  {
    name: 'form_links', pk: 'id',
    columns: ['id', 'file_id', 'owner_id', 'token', 'created_at'],
    time: ['created_at'],
  },
  {
    name: 'admin_users', pk: 'user_id',
    columns: ['user_id', 'added_by', 'created_at'],
    time: ['created_at'],
  },
  {
    name: 'popups', pk: 'id',
    columns: ['id', 'title', 'body', 'created_at', 'updated_at'],
    time: ['created_at', 'updated_at'],
  },
  {
    name: 'popup_dismissals', pk: 'popup_id, user_id',
    columns: ['popup_id', 'user_id', 'dismissed_at'],
    time: ['dismissed_at'],
  },
  {
    name: 'deleted_accounts', pk: 'username',
    columns: ['username', 'message', 'deleted_by', 'deleted_at'],
    time: ['deleted_at'],
  },
  {
    name: 'desktop_devices', pk: 'id',
    columns: ['id', 'user_id', 'name', 'platform', 'access', 'last_seen', 'created_at'],
    time: ['last_seen', 'created_at'],
  },
  {
    name: 'desktop_commands', pk: 'id',
    columns: ['id', 'user_id', 'device_id', 'action', 'payload', 'status', 'result', 'error', 'created_at', 'updated_at'],
    json: ['payload', 'result'], time: ['created_at', 'updated_at'],
  },
  {
    name: 'service_status', pk: 'id',
    columns: ['id', 'offline', 'message', 'until', 'updated_at', 'updated_by'],
    bool: ['offline'], time: ['until', 'updated_at'],
  },
];

const readJson = (name, fallback) => {
  try { return JSON.parse(readFileSync(new URL(name, RAW), 'utf8')); } catch { return fallback; }
};

const iso = (value) => {
  if (value == null || value === '') return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? String(value) : at.toISOString();
};

function literal(value) {
  if (value == null) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return "'" + String(value).replace(/'/g, "''") + "'";
}

mkdirSync(OUT, { recursive: true });

const bodies = readJson('files-content.json', {});
const pendingBodies = [];
let objects = 0;

for (const table of TABLES) {
  const rows = readJson(`${table.name}.json`, []);
  /* A folder has to exist before anything inside it: files.parent_id is a
     foreign key and D1 checks it per statement. Depth order does that. */
  if (table.name === 'files') {
    rows.sort((a, b) => String(a.path).split('/').length - String(b.path).split('/').length);
  }
  const lines = [];
  for (const row of rows) {
    const values = table.columns.map((column) => {
      let value = row[column];
      if ((table.json || []).includes(column)) {
        value = value == null ? null : typeof value === 'string' ? value : JSON.stringify(value);
      } else if (table.time.includes(column)) {
        value = iso(value);
      } else if (table.bool && table.bool.includes(column)) {
        value = Boolean(value);
      }
      return value;
    });

    if (table.name === 'files') {
      const at = (column) => table.columns.indexOf(column);
      const id = String(row.id);
      const owner = String(row.owner_id);
      /* The body never goes in the INSERT: D1 caps a statement at 100 KB and a
         row at 1 MB, and a calendar or a photo passes both. Bodies are set in a
         second step by scripts/load-d1.mjs, one bound parameter each. */
      values[at('content')] = '';
      if (row.type !== 'file') {
        /* A folder has no body. Saying 'r2' would tell the page its contents
           are elsewhere and make it ask for one. */
        values[at('storage')] = 'supabase';
        values[at('remote_id')] = null;
      } else if (R2) {
        values[at('storage')] = 'r2';
        values[at('remote_id')] = `u/${owner}/${id}`;
        objects += 1;
      } else {
        /* A Drive row has no body here: its bytes are still in Google's folder
           until scripts/files-to-r2.mjs copies them. */
        values[at('storage')] = row.storage === 'drive' ? 'drive' : 'supabase';
        values[at('remote_id')] = row.storage === 'drive' ? row.remote_id : null;
        const body = bodies[id];
        if (typeof body === 'string' && body.length) pendingBodies.push({ id, content: body });
      }
    }

    lines.push(
      `insert into ${table.name} (${table.columns.join(', ')}) values (${values.map(literal).join(', ')})` +
      ` on conflict (${table.pk}) do nothing;`,
    );
  }
  writeFileSync(new URL(`${table.name}.sql`, OUT), lines.join('\n') + (lines.length ? '\n' : ''));
  console.log(`${table.name}: ${rows.length} rows${table.name === 'files' ? ` (${objects} R2 objects)` : ''}`);
}

if (!R2) {
  writeFileSync(new URL('bodies.json', OUT), JSON.stringify(pendingBodies));
  const tooBig = pendingBodies.filter((row) => Buffer.byteLength(row.content) > 1000 * 1000);
  console.log(`bodies: ${pendingBodies.length} to set after the rows`);
  for (const row of tooBig) {
    console.log(`  ${row.id} is ${(Buffer.byteLength(row.content) / 1048576).toFixed(1)} MB — over D1's 1 MB row cap, needs R2`);
  }
}
console.log(R2 ? 'wrote rows that point at R2' : 'wrote rows, bodies to follow');
