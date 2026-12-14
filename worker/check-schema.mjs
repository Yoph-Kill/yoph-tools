// Checks worker/schema.sql against an in-memory SQLite and the behaviour the
// Postgres schema relies on: ISO text timestamps, json defaults, upserts,
// cascade deletes and check constraints. Run: node worker/check-schema.mjs
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const check = (ok, label) => {
  if (!ok) throw new Error('failed: ' + label);
  console.log('ok  ' + label);
};

run("insert into users (id, username, salt, hash) values ('u1','ada','s','h')");
run("insert into users (id, username, salt, hash) values ('u2','bob','s','h')");
const user = all("select created_at, settings from users where id='u1'")[0];
check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(user.created_at), 'timestamps default to ISO text');
check(user.settings === '{}', 'json columns default to {}');

run("insert into service_status (id, offline) values ('service', 0)");
run("insert into service_status (id, offline) values ('service', 1) on conflict (id) do update set offline = excluded.offline");
check(all("select offline from service_status where id='service'")[0].offline === 1, 'on conflict update works');

run("insert into desktop_devices (id,user_id,name,platform,access,last_seen) values ('d_old','u1','Adams-Laptop','win32','ask','2026-12-10T01:39:00.000Z')");
run("insert into desktop_devices (id,user_id,name,platform,access,last_seen) values ('d_new','u1','Adams-Laptop','win32','allow','2026-12-10T14:17:00.000Z')");
const devices = all(`
  select d.id, d.access from desktop_devices d
   where d.user_id = 'u1'
     and d.last_seen = (select max(x.last_seen) from desktop_devices x
                         where x.user_id = d.user_id
                           and lower(x.name) = lower(d.name) and x.platform = d.platform)`);
check(devices.length === 1 && devices[0].id === 'd_new', 'a machine registered twice lists once, newest wins');

run("insert into desktop_commands (id,user_id,device_id,action) values ('c1','u1','d_new','list')");
run("delete from desktop_devices where id='d_new'");
check(all('select count(*) as n from desktop_commands')[0].n === 0, 'commands die with their device');

let refused = false;
try {
  run("insert into files (id,owner_id,name,path,type) values ('f1','u1','a','/a','banana')");
} catch {
  refused = true;
}
check(refused, 'check constraints still bite');

run("insert into files (id,owner_id,name,path) values ('f1','u1','a','/a')");
check(all("select storage from files where id='f1'")[0].storage === 'r2', 'new files are marked as R2 objects');

/* A port that loses a column is silent until a query names it. Compare against
   the columns the live Postgres schema had (worker/pg-columns.json). */
const pgColumns = JSON.parse(readFileSync(new URL('./pg-columns.json', import.meta.url), 'utf8'));
let drift = 0;
for (const [table, columns] of Object.entries(pgColumns)) {
  const have = new Set(all(`pragma table_info(${table})`).map(row => row.name));
  const missing = columns.filter(column => !have.has(column));
  if (missing.length) {
    drift += 1;
    console.log('drift  ' + table + ' is missing ' + missing.join(', '));
  }
}
check(drift === 0, 'every column the Postgres schema had is in the D1 schema');

/* The web cache is written on every lookup, so its shape is worth checking
   here rather than finding out from a 500 in the middle of a chat. */
run("insert into web_cache (key, kind, body, at) values ('q:one','search','{\"answer\":\"a\"}','2026-12-10T10:00:00.000Z')");
run("insert into web_cache (key, kind, body, at) values ('q:one','search','{\"answer\":\"b\"}','2026-12-10T11:00:00.000Z') on conflict (key) do update set body = excluded.body, at = excluded.at");
const cached = all("select body, at from web_cache where key='q:one'")[0];
check(cached.body === '{"answer":"b"}' && cached.at === '2026-12-10T11:00:00.000Z', 'a cached answer is replaced, not duplicated');
let kindBad = false;
try {
  run("insert into web_cache (key, kind, body) values ('q:bad','banana','{}')");
} catch {
  kindBad = true;
}
check(kindBad, 'an unknown cache kind is refused');

run("insert into users (id, username, salt, hash, avatar_image) values ('u3','cy','s','h','data:image/webp;base64,AAAA')");
check(all("select avatar_image from users where id='u3'")[0].avatar_image.startsWith('data:image/webp'), 'a profile photo is kept');
run(`insert into chat_messages (id,file_id,avatar_image) values ('m1','f1','data:image/webp;base64,AAAA')`);
check(all("select avatar_image from chat_messages where id='m1'")[0].avatar_image.startsWith('data:image/webp'), 'a chat photo is kept');

/* Postgres allowed five kinds; a port that forgets 'image' refuses every
   picture sent to a group. */
const KINDS = ['text', 'file', 'image', 'system', 'ai'];
for (const kind of KINDS) {
  run(`insert into chat_messages (id,file_id,kind) values ('k_${kind}','f1','${kind}')`);
}
check(all("select count(*) as n from chat_messages where id like 'k_%'")[0].n === KINDS.length,
  'every chat kind Postgres allowed is accepted, image included');
let kindRefused = false;
try {
  run("insert into chat_messages (id,file_id,kind) values ('k_bad','f1','banana')");
} catch {
  kindRefused = true;
}
check(kindRefused, 'an unknown chat kind is still refused');

/* The vault is the one table whose rows are unreadable to the server, so its
   links and uniqueness matter more than most: a second entry for the same
   origin would make one of the two unreachable, and a vault must die with its
   account. */
run("insert into password_vaults (user_id, salt, iterations, iv, wrapped_key) values ('u1','c2FsdA==',600000,'aXY=','d3JhcHBlZA==')");
run("insert into password_entries (id,user_id,origin,iv,cipher) values ('pw_1','u1','https://example.com','aXY=','Y2lwaGVy')");
let originTwin = false;
try {
  run("insert into password_entries (id,user_id,origin,iv,cipher) values ('pw_2','u1','https://example.com','aXY=','Y2lwaGVy')");
} catch {
  originTwin = true;
}
check(originTwin, 'one saved password per origin');
run("delete from users where id='u1'");
check(all("select count(*) as n from password_entries where user_id='u1'")[0].n === 0, 'saved passwords die with their account');
check(all("select count(*) as n from password_vaults where user_id='u1'")[0].n === 0, 'the vault dies with its account');
