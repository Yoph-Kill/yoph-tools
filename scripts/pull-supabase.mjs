/* Pull every table out of the live Supabase project, one JSON file per table.
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=xatomvnkvcxwqxfxxjrv \
 *     node scripts/pull-supabase.mjs
 *
 * This uses the Management API's `database/query` endpoint rather than psql,
 * because the sandbox has no Postgres client and the project password is not
 * handed out. `files.content` is fetched separately and in small pages: one
 * reply carrying every body is over the API's response limit. */

import { mkdirSync, writeFileSync } from 'node:fs';

const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || '';
const REF = process.env.SUPABASE_PROJECT_REF || 'xatomvnkvcxwqxfxxjrv';
const OUT = new URL('../migration/raw/', import.meta.url);

if (!TOKEN) {
  console.error('SUPABASE_ACCESS_TOKEN is not set.');
  process.exit(1);
}

const TABLES = [
  ['users', 'id'],
  ['sessions', 'id'],
  ['files', 'id'],
  ['shares', 'id'],
  ['meta', 'key'],
  ['chat_messages', 'seq'],
  ['form_links', 'id'],
  ['admin_users', 'user_id'],
  ['popups', 'id'],
  ['popup_dismissals', 'popup_id'],
  ['deleted_accounts', 'username'],
  ['desktop_devices', 'id'],
  ['desktop_commands', 'id'],
  ['service_status', 'id'],
];

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`query failed (${res.status}): ${text.slice(0, 400)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('query answered something that is not JSON: ' + text.slice(0, 400));
  }
}

mkdirSync(OUT, { recursive: true });

for (const [table, key] of TABLES) {
  const rows = [];
  const PAGE = 200;
  for (let offset = 0; ; offset += PAGE) {
    /* Bodies are left out here; they are large and are pulled below. */
    const columns = table === 'files' ? 'id, owner_id, parent_id, name, path, type, app, size, rev, storage, remote_id, mime, created_at, updated_at' : '*';
    const page = await query(
      `select ${columns} from ${table} order by ${key} limit ${PAGE} offset ${offset}`,
    );
    if (!Array.isArray(page)) throw new Error(`${table}: unexpected reply ${JSON.stringify(page).slice(0, 200)}`);
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  writeFileSync(new URL(`${table}.json`, OUT), JSON.stringify(rows, null, 1));
  console.log(`${table}: ${rows.length} rows`);
}

/* The bodies, ten at a time so one reply stays small. */
if (TABLES.some(([table]) => table === 'files')) {
  const ids = (await query("select id from files where content <> '' order by id")).map((row) => row.id);
  const contents = {};
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const list = chunk.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(', ');
    const page = await query(`select id, content from files where id in (${list})`);
    for (const row of page) contents[row.id] = row.content;
  }
  writeFileSync(new URL('files-content.json', OUT), JSON.stringify(contents));
  console.log(`files-content: ${Object.keys(contents).length} bodies`);
}
