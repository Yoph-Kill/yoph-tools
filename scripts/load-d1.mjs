/* Load the transformed dump into D1, and say exactly how many rows landed.
 *
 *   node scripts/load-d1.mjs          # pass one
 *   node scripts/load-d1.mjs          # pass two: must write zero rows
 *
 * Every statement is `insert ... on conflict (<pk>) do nothing`, so a second
 * run has nothing left to do. That is the whole idempotency proof: the same
 * command, the same data, no writes the second time. */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const DIR = new URL('../migration/d1/', import.meta.url);
const WRANGLER = process.env.WRANGLER || 'wrangler';
const DATABASE = process.env.D1_NAME || 'yoph';

const ORDER = [
  'users', 'sessions', 'files', 'shares', 'meta', 'chat_messages', 'form_links',
  'admin_users', 'popups', 'popup_dismissals', 'deleted_accounts',
  'desktop_devices', 'desktop_commands', 'service_status',
];

/* wrangler prints a small banner before the JSON; the array starts at a line
   that is exactly "[". */
function rowsWritten(output) {
  const lines = output.split('\n');
  const start = lines.findIndex((line) => line.trim() === '[');
  if (start < 0) throw new Error('wrangler printed no JSON:\n' + output.slice(0, 800));
  const parsed = JSON.parse(lines.slice(start).join('\n'));
  const meta = parsed[0] && parsed[0].meta ? parsed[0].meta : {};
  return Number(meta.rows_written || 0);
}

let total = 0;
const perTable = {};

for (const table of ORDER) {
  const file = new URL(`${table}.sql`, DIR);
  if (!existsSync(file)) {
    perTable[table] = 'no file';
    continue;
  }
  const output = execFileSync(
    WRANGLER,
    ['d1', 'execute', DATABASE, '--remote', '--file=' + file.pathname, '--json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: process.env },
  );
  const written = rowsWritten(output);
  perTable[table] = written;
  total += written;
  console.log(`${table}: ${written} rows written`);
}

/* Bodies come second, one bound parameter each: a statement that carried a
   300 KB calendar would be refused as too long. The `content <> ?` guard is
   what makes this pass write nothing the second time. */
const bodiesFile = new URL('bodies.json', DIR);
let bodyWrites = 0;
let bodyLeft = 0;
if (existsSync(bodiesFile)) {
  const bodies = JSON.parse(readFileSync(bodiesFile, 'utf8'));
  const id = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const database = process.env.D1_ID || '6ab3f3a6-8829-40fb-ba9f-e6579bbc5014';
  if (!id || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are needed for the bodies');
  for (const row of bodies) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/d1/database/${database}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sql: 'update files set content = ? where id = ? and content <> ?',
        params: [row.content, row.id, row.content],
      }),
    });
    const answer = await res.json();
    if (!answer.success) {
      const message = JSON.stringify(answer.errors || answer).slice(0, 200);
      if (/too (long|large)|TOOBIG|1 MB|maximum/i.test(message)) {
        bodyLeft += 1;
        console.log(`  ${row.id}: left for R2 (${message})`);
        continue;
      }
      throw new Error(`${row.id}: ${message}`);
    }
    bodyWrites += Number((answer.result[0].meta || {}).rows_written || 0);
  }
}
total += bodyWrites;

console.log('\nrows written this pass:', total);
if (total === 0) console.log('nothing to do — the load is idempotent');
else console.log('first pass, or new rows arrived since the dump');

const summary = Object.entries(perTable).map(([table, n]) => `${table}=${n}`).join(' ');
console.log('per table:', summary);
console.log('bodies written:', bodyWrites, bodyLeft ? `(${bodyLeft} left for R2)` : '');
