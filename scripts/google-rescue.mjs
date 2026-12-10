/* Bring everything still living in Google into D1, and say what moved.
 *
 *   node scripts/google-rescue.mjs --dry-run   # only say what would move
 *   node scripts/google-rescue.mjs             # copy it
 *
 * Two things are still outside Cloudflare after the data load:
 *
 *   1. File bodies above 3 MB, which the edge function sent to a Drive folder
 *      (`server/yoph-cloud.gs`, action `drive.get`). Their rows say
 *      storage='drive' and carry a Drive id in remote_id.
 *   2. The cold archive of deleted accounts, which is rows in a Google Sheet
 *      (action `archive.get`).
 *
 * Both are copied into the same places the Worker already reads: a body in
 * files.content with storage='supabase', an archive in a `meta` row named
 * archive:<username>. Nothing here deletes anything in Google; when the counts
 * match, the Sheet and the Drive folder can be thrown away by hand.
 *
 * Running it twice copies nothing the second time: a row stops being
 * storage='drive' once it has its body, and an archive row is not written
 * twice. Needs DRIVE_URL, DRIVE_KEY, ARCHIVE_URL, ARCHIVE_KEY in the
 * environment, and CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID to reach D1. */

import { createHash } from 'node:crypto';

const DB_ID = process.env.D1_ID || '6ab3f3a6-8829-40fb-ba9f-e6579bbc5014';
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const DRY = process.argv.includes('--dry-run');

function arg(name, fallback) {
  const at = process.argv.indexOf('--' + name);
  return at > -1 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
}

const DRIVE_URL = arg('drive-url', process.env.DRIVE_URL || '');
const DRIVE_KEY = arg('drive-key', process.env.DRIVE_KEY || '');
const ARCHIVE_URL = arg('archive-url', process.env.ARCHIVE_URL || '');
const ARCHIVE_KEY = arg('archive-key', process.env.ARCHIVE_KEY || '');

const isBinaryMime = (mime) =>
  /^image\//i.test(mime) || /^audio\//i.test(mime) || /^(application\/pdf|application\/octet-stream)$/i.test(mime);

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function d1(sql, params = []) {
  if (!ACCOUNT || !TOKEN) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are needed to reach D1.');
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/d1/database/${DB_ID}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const json = await res.json();
  if (!json.success) throw new Error('D1: ' + JSON.stringify(json.errors));
  return json.result[0].results || [];
}

async function script(url, key, payload, what) {
  if (!url) throw new Error(`${what} has no url.`);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, key }),
    signal: AbortSignal.timeout(120000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* reported below */ }
  if (!json || json.ok === false || json.error) {
    throw new Error(`${what} answered ${res.status}: ${(json && (json.error || json.message)) || text.slice(0, 120)}`);
  }
  return json;
}

/* --------------------------------------------------------------- file bodies */

async function rescueFiles() {
  const rows = await d1("select id, owner_id, name, mime, remote_id from files where storage = 'drive'");
  if (!rows.length) return { moved: 0, bytes: 0, failed: [] };
  console.log(`${rows.length} file(s) still point at Drive.`);

  let moved = 0;
  let bytes = 0;
  const failed = [];

  for (const row of rows) {
    const id = String(row.remote_id || '');
    if (!id) {
      failed.push(`${row.id}: no Drive id on the row`);
      continue;
    }
    let got;
    try {
      got = (await script(DRIVE_URL, DRIVE_KEY, { action: 'drive.get', id }, 'Drive')).file;
    } catch (err) {
      failed.push(`${row.id}: ${err.message}`);
      continue;
    }
    if (!got || !got.base64) {
      failed.push(`${row.id}: Drive returned nothing for ${id}`);
      continue;
    }
    const buffer = Buffer.from(String(got.base64), 'base64');
    if (got.size && buffer.length !== Number(got.size)) {
      failed.push(`${row.id}: Drive said ${got.size} bytes, sent ${buffer.length}`);
      continue;
    }
    const mime = String(got.mime || row.mime || 'application/octet-stream');
    const content = isBinaryMime(mime)
      ? `data:${mime};base64,${String(got.base64)}`
      : buffer.toString('utf8');

    if (DRY) {
      console.log(`  would take ${row.name} (${buffer.length} bytes, ${mime}) out of Drive`);
      moved += 1;
      bytes += buffer.length;
      continue;
    }

    await d1(
      "update files set content = ?, size = ?, storage = 'supabase', remote_id = null, mime = ? where id = ?",
      [content, buffer.length, mime, String(row.id)],
    );

    /* Read it back the way the Worker will, so a body that arrived damaged is
       caught here and not by the person opening the file. */
    const [check] = await d1('select content, size from files where id = ?', [String(row.id)]);
    const stored = String((check && check.content) || '');
    const payload = stored.startsWith('data:') ? stored.slice(stored.indexOf(',') + 1) : null;
    const back = payload != null ? Buffer.from(payload, 'base64') : Buffer.from(stored, 'utf8');
    if (sha(back) !== sha(buffer)) {
      failed.push(`${row.id}: copied bytes do not match Drive`);
      continue;
    }
    console.log(`  ${row.name}: ${buffer.length} bytes into D1, sha ${sha(back).slice(0, 12)} matches Drive`);
    moved += 1;
    bytes += buffer.length;
  }
  return { moved, bytes, failed };
}

/* ------------------------------------------------------------------- archive */

async function rescueArchive() {
  const names = await d1('select username from deleted_accounts order by deleted_at');
  if (!names.length) return { moved: 0, missing: 0, failed: [] };

  const have = new Set(
    (await d1("select key from meta where key like 'archive:%'")).map((row) => String(row.key)),
  );

  let moved = 0;
  let missing = 0;
  const failed = [];

  for (const { username } of names) {
    const name = String(username || '').toLowerCase();
    if (!name) continue;
    if (have.has(`archive:${name}`)) continue;
    let got;
    try {
      got = await script(ARCHIVE_URL, ARCHIVE_KEY, { action: 'archive.get', username: name }, 'Sheet');
    } catch (err) {
      failed.push(`${name}: ${err.message}`);
      continue;
    }
    const blob = got && got.blob;
    if (!blob) {
      missing += 1;
      continue;
    }
    const userId = String((blob.user && blob.user.id) || '');
    if (!userId) {
      failed.push(`${name}: the archive blob has no account in it`);
      continue;
    }
    const at = String(blob.archivedAt || new Date().toISOString());
    if (DRY) {
      console.log(`  would keep the archive of ${name} (${(blob.files || []).length} files, ${(blob.shares || []).length} shares)`);
      moved += 1;
      continue;
    }
    await d1(
      `insert into meta (key, value, at) values (?, ?, ?)
       on conflict (key) do update set value = excluded.value, at = excluded.at`,
      [`archive:${name}`, JSON.stringify({ userId, username: name, at, blob }), new Date().toISOString()],
    );
    const [check] = await d1('select value from meta where key = ?', [`archive:${name}`]);
    const kept = JSON.parse(String((check && check.value) || '{}'));
    if (!kept.blob || !kept.blob.user) {
      failed.push(`${name}: the archive row did not read back`);
      continue;
    }
    console.log(`  ${name}: archive in D1, ${(kept.blob.files || []).length} files, ${(kept.blob.shares || []).length} shares`);
    moved += 1;
  }
  return { moved, missing, failed };
}

/* ---------------------------------------------------------------------- main */

const files = await rescueFiles();
const archive = await rescueArchive();

const verb = DRY ? 'would move' : 'moved';
console.log('');
console.log(`${verb} ${files.moved} file body(ies), ${files.bytes} bytes`);
console.log(`${verb} ${archive.moved} account archive(s)`);
if (archive.missing) console.log(`${archive.missing} deleted account(s) have nothing in the Sheet, which is fine`);
for (const line of [...files.failed, ...archive.failed]) console.log('  ! ' + line);

const failed = files.failed.length + archive.failed.length;
if (failed) process.exitCode = 1;
if (!DRY && !failed && files.moved === 0 && archive.moved === 0) {
  console.log('nothing left in Google to copy.');
}
