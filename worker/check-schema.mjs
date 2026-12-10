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
