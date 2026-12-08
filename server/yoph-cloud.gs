/**
 * Yoph Cloud archive.
 *
 * The live store is Supabase (supabase/functions/api): accounts, sessions,
 * files and shares all live there while an account is in use. This script is
 * the long-term shelf. When nobody has signed in to an account for a while,
 * the edge function sends the whole account here as one JSON blob and deletes
 * it from Postgres, so idle accounts cost Supabase nothing. The first sign-in
 * after that asks for the blob back.
 *
 * Actions (all POST, JSON body, all need the shared key):
 *   archive.put     { key, username, blob }  store or replace an account
 *   archive.get     { key, username }        { blob } or { blob: null }
 *   archive.delete  { key, username }        forget an account for good
 *   health          { key }                  a quick check
 *
 * The same deployment is the Google Drive tier for large files:
 *   drive.put       { key, id?, name, mime, base64 }  create or replace
 *   drive.get       { key, id }                       { file: { base64, ... } }
 *   drive.delete    { key, id }                       move a file to the bin
 *   drive.health    { key }                           folder and quota check
 *
 * The key lives in Script Properties, not in this file, so a copy of the
 * source is not a copy of the key. Run setup() once from the editor: it
 * creates the sheet and prints a fresh key to put in Supabase.
 */

const ARCHIVE_SHEET = 'Archive';
const CHUNK = 45000;          // Google Sheets caps a cell at 50,000 characters
const MAX_BLOB = 6 * 1024 * 1024;
const DRIVE_FOLDER = 'Yoph Suite Files';
const MAX_DRIVE = 24 * 1024 * 1024;
const HEADERS = ['username', 'chunk', 'part', 'bytes', 'updatedAt'];

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function fail(message, code) {
  return json({ error: { code: code || 400, message: message } });
}

function book() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID is not set in Script Properties.');
  return SpreadsheetApp.openById(id);
}

function sheet() {
  const doc = book();
  let sh = doc.getSheetByName(ARCHIVE_SHEET);
  if (!sh) {
    sh = doc.insertSheet(ARCHIVE_SHEET);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function archiveKey() {
  return PropertiesService.getScriptProperties().getProperty('ARCHIVE_KEY') || '';
}

function sameSecret(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function requireKey(payload) {
  if (!archiveKey()) throw new Error('No archive key is set. Run setup() in the editor.');
  if (!sameSecret(payload.key, archiveKey())) {
    const err = new Error('That key is not right.');
    err.http = 403;
    throw err;
  }
}

function driveKey() {
  return PropertiesService.getScriptProperties().getProperty('DRIVE_KEY') || '';
}

function requireDriveKey(payload) {
  if (!driveKey()) throw new Error('No Drive key is set. Run setup() in the editor.');
  if (!sameSecret(payload.key, driveKey())) {
    const err = new Error('That key is not right.');
    err.http = 403;
    throw err;
  }
}

function driveFolder() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('DRIVE_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const found = DriveApp.getFoldersByName(DRIVE_FOLDER);
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder(DRIVE_FOLDER);
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  return folder;
}

/* ---------------------------------------------------------------- actions */

function rowsFor(sh, username) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  const out = [];
  values.forEach((row, i) => {
    if (String(row[0]) === username) out.push({ row: i + 2, part: Number(row[2]) || 0, chunk: String(row[1] || '') });
  });
  return out.sort((a, b) => a.part - b.part);
}

function archivePut(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  if (!username) return fail('A username is required.');
  const blob = payload.blob;
  if (!blob || typeof blob !== 'object') return fail('A blob is required.');
  const text = JSON.stringify(blob);
  if (text.length > MAX_BLOB) return fail('That account is too large for the sheet.', 413);

  const sh = sheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const existing = rowsFor(sh, username);
    /* Newest first, so a half-written replace can never be read as complete. */
    existing.sort((a, b) => b.row - a.row).forEach(entry => sh.deleteRow(entry.row));
    const parts = [];
    for (let i = 0; i < text.length; i += CHUNK) parts.push(text.slice(i, i + CHUNK));
    if (!parts.length) parts.push('');
    const stamp = new Date().toISOString();
    const rows = parts.map((part, i) => [username, part, i, text.length, stamp]);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true, username: username, bytes: text.length, chunks: Math.ceil(text.length / CHUNK) || 1 });
}

function archiveGet(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  if (!username) return fail('A username is required.');
  const sh = sheet();
  const rows = rowsFor(sh, username);
  if (!rows.length) return json({ blob: null });
  const text = rows.map(entry => entry.chunk).join('');
  try {
    return json({ blob: JSON.parse(text) });
  } catch (err) {
    return fail('The stored copy is damaged.', 500);
  }
}

function archiveDelete(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  if (!username) return fail('A username is required.');
  const sh = sheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    rowsFor(sh, username).sort((a, b) => b.row - a.row).forEach(entry => sh.deleteRow(entry.row));
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true, username: username });
}

function archiveStats() {
  const sh = sheet();
  const last = sh.getLastRow();
  const names = new Set();
  let bytes = 0;
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, HEADERS.length).getValues().forEach(row => {
      if (!row[0]) return;
      names.add(String(row[0]));
      bytes += String(row[1] || '').length;
    });
  }
  return json({ ok: true, service: 'yoph-cloud-archive', accounts: names.size, bytes: bytes });
}

/* ------------------------------------------------------------ Drive actions */

function drivePut(payload) {
  const name = String(payload.name || 'Yoph file').slice(0, 120);
  const mime = String(payload.mime || 'application/octet-stream');
  const base64 = String(payload.base64 || '');
  if (!base64) return fail('A file is required.');
  if (base64.length > MAX_DRIVE) return fail('That file is too large for one Drive request.', 413);
  const oldId = String(payload.id || '');
  let bytes;
  try { bytes = Utilities.base64Decode(base64); } catch (err) { return fail('That file is not valid base64.'); }
  const blob = Utilities.newBlob(bytes, mime, name);
  const file = driveFolder().createFile(blob);
  if (oldId) {
    try { DriveApp.getFileById(oldId).setTrashed(true); } catch (err) { /* already gone */ }
  }
  return json({
    ok: true,
    file: { id: file.getId(), name: file.getName(), mime: mime, size: bytes.length },
  });
}

function driveGet(payload) {
  const id = String(payload.id || '');
  if (!id) return fail('A file id is required.');
  let file;
  try { file = DriveApp.getFileById(id); } catch (err) { return fail('That Drive file is gone.', 404); }
  const blob = file.getBlob();
  const bytes = blob.getBytes();
  return json({
    ok: true,
    file: {
      id: file.getId(), name: file.getName(), mime: blob.getContentType() || 'application/octet-stream',
      size: bytes.length, base64: Utilities.base64Encode(bytes),
    },
  });
}

function driveDelete(payload) {
  const id = String(payload.id || '');
  if (!id) return fail('A file id is required.');
  try { DriveApp.getFileById(id).setTrashed(true); } catch (err) { /* already gone */ }
  return json({ ok: true, id: id });
}

function driveStats() {
  const folder = driveFolder();
  const files = folder.getFiles();
  let count = 0;
  let bytes = 0;
  while (files.hasNext()) {
    const file = files.next();
    count += 1;
    bytes += file.getSize();
  }
  return json({ ok: true, service: 'yoph-drive', folder: folder.getName(), files: count, bytes: bytes });
}

/* ------------------------------------------------------------------ entry */

function handle(payload) {
  const action = String((payload && payload.action) || '');
  if (!action) throw Object.assign(new Error('Missing action.'), { http: 400 });
  if (action === 'health') return archiveStats();
  if (action === 'drive.health') { requireDriveKey(payload); return driveStats(); }
  if (action.indexOf('drive.') === 0) {
    requireDriveKey(payload);
    if (action === 'drive.put') return drivePut(payload);
    if (action === 'drive.get') return driveGet(payload);
    if (action === 'drive.delete') return driveDelete(payload);
    throw Object.assign(new Error('Unknown action: ' + action), { http: 404 });
  }
  requireKey(payload);
  if (action === 'archive.put') return archivePut(payload);
  if (action === 'archive.get') return archiveGet(payload);
  if (action === 'archive.delete') return archiveDelete(payload);
  throw Object.assign(new Error('Unknown action: ' + action), { http: 404 });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return fail('Empty request.');
    let payload;
    try { payload = JSON.parse(e.postData.contents); } catch (err) { return fail('Body was not JSON.'); }
    return handle(payload);
  } catch (err) {
    return fail(err && err.message ? err.message : String(err), (err && err.http) || 500);
  }
}

function doGet(e) {
  const action = e && e.parameter ? String(e.parameter.action || '') : '';
  if (action === 'health') return archiveStats();
  return json({ ok: true, service: 'yoph-cloud-archive' });
}

/**
 * Run once from the editor.
 *
 * Creates the Archive sheet, remembers the spreadsheet id, and makes an
 * archive key if there is not one yet. Copy the key it prints into Supabase
 * (Edge Functions → Secrets → ARCHIVE_KEY), and the spreadsheet id into
 * SPREADSHEET_ID if it is not already there.
 */
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SPREADSHEET_ID')) {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    const doc = active || SpreadsheetApp.create('Yoph Cloud Archive');
    props.setProperty('SPREADSHEET_ID', doc.getId());
  }
  let key = props.getProperty('ARCHIVE_KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('ARCHIVE_KEY', key);
  }
  let drive = props.getProperty('DRIVE_KEY');
  if (!drive) {
    drive = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('DRIVE_KEY', drive);
  }
  const folder = driveFolder();
  sheet();
  const message = {
    ok: true,
    sheet: ARCHIVE_SHEET,
    spreadsheetId: props.getProperty('SPREADSHEET_ID'),
    archiveKey: key,
    driveFolder: folder.getName(),
    driveFolderId: folder.getId(),
    driveKey: drive,
    next: 'Deploy this script as a web app, then put its /exec URL and these keys in Supabase secrets as ARCHIVE_URL, ARCHIVE_KEY, DRIVE_URL and DRIVE_KEY.',
  };
  Logger.log(JSON.stringify(message, null, 2));
  return json(message);
}
