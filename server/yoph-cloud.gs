/**
 * Yoph Cloud — accounts, storage, sharing and the assistant, for Yoph Suite.
 *
 * One Apps Script file, one spreadsheet. Deploy as a web app (Execute as: me,
 * Who has access: anyone) and paste the /exec URL into assets/cloud.js.
 *
 * Everything the browser says is a JSON body posted as text/plain, so no
 * preflight is needed. Every reply is JSON. Passwords are salted and stretched
 * with SHA-256; only the hash of a session token is stored.
 *
 * Sheets are created by setup() on first run:
 *   Users     userId username usernameLower displayName passHash salt iterations
 *             avatarColor avatarEmoji createdAt updatedAt
 *   Sessions  tokenHash userId device createdAt lastSeen expiresAt revoked
 *   Files     fileId ownerId name path type app rev updatedAt size chunks
 *             deleted createdAt parentId
 *   Chunks    fileId idx data          (45k characters per row, see CELL_MAX)
 *   Shares    shareId fileId ownerId mode token targetUserId createdAt revoked
 *   Settings  userId json updatedAt
 *   Runs      runId userId chatId status model cursor createdAt updatedAt error
 *   Events    runId idx data
 */

const SPREADSHEET_ID = '1e-UFVRygDlybwFyKTpi3SWTqjpoz4gT1-G1zTYLPIAE';

/* Put the Generative Language key here for the built-in assistant. */
const GEMINI_KEY = '';

/* Models the built-in assistant may use. */
const ALLOWED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
];

const CELL_MAX = 45000;        // Google Sheets caps a cell at 50,000 characters
const SESSION_DAYS = 90;       // how long a device stays signed in
const HASH_ROUNDS = 15000;     // SHA-256 rounds over salt + password
const MAX_BODY = 8 * 1024 * 1024;
const MAX_FILE = 4 * 1024 * 1024;
const AI_STEPS = 6;            // tool rounds per invocation (the client resumes)
const AI_DEADLINE = 240000;    // stop a run before the 6 minute execution cap

const HEADERS = {
  Users: ['userId', 'username', 'usernameLower', 'displayName', 'passHash', 'salt', 'iterations',
    'avatarColor', 'avatarEmoji', 'createdAt', 'updatedAt'],
  Sessions: ['tokenHash', 'userId', 'device', 'createdAt', 'lastSeen', 'expiresAt', 'revoked'],
  Files: ['fileId', 'ownerId', 'name', 'path', 'type', 'app', 'rev', 'updatedAt', 'size', 'chunks',
    'deleted', 'createdAt', 'parentId'],
  Chunks: ['fileId', 'idx', 'data'],
  Shares: ['shareId', 'fileId', 'ownerId', 'mode', 'token', 'targetUserId', 'createdAt', 'revoked'],
  Settings: ['userId', 'json', 'updatedAt'],
  Runs: ['runId', 'userId', 'chatId', 'status', 'model', 'cursor', 'createdAt', 'updatedAt', 'error'],
  Events: ['runId', 'idx', 'data'],
};

/* ---------------------------------------------------------------- plumbing */

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function fail(message, code) {
  return json({ error: { code: code || 400, message: String(message) } });
}

/* One workbook, one handle per sheet, one read per table — for the whole
   execution. Every getValues() is a round trip, and a request that reads the
   same sheet once per file spends almost all of its time waiting. */
const RUN = { book: null, sheets: {}, tables: {}, index: {} };

function ss() {
  if (!RUN.book) RUN.book = SpreadsheetApp.openById(SPREADSHEET_ID);
  return RUN.book;
}

function sheet(name) {
  if (RUN.sheets[name]) return RUN.sheets[name];
  const book = ss();
  let sh = book.getSheetByName(name);
  if (!sh) {
    sh = book.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
  }
  RUN.sheets[name] = sh;
  return sh;
}

/** Forget a table this execution has read: call it after deleting rows. */
function forget(name) {
  delete RUN.tables[name];
  dropIndexes(name);
}

function asRow(name, values, at) {
  const out = { _row: at };
  HEADERS[name].forEach((key, c) => { out[key] = values[c]; });
  return out;
}

/** All rows of a sheet as objects, skipping the header. Read once per run. */
function readAll(name) {
  if (RUN.tables[name]) return RUN.tables[name];
  const sh = sheet(name);
  const last = sh.getLastRow();
  const width = HEADERS[name].length;
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, width).getValues()
    .map((row, i) => asRow(name, row, i + 2));
  RUN.tables[name] = rows;
  return rows;
}

function append(name, record) {
  const sh = sheet(name);
  const values = HEADERS[name].map(key => (record[key] === undefined ? '' : record[key]));
  const at = sh.getLastRow() + 1;
  sh.getRange(at, 1, 1, values.length).setValues([values]);
  const rows = RUN.tables[name];
  if (rows) rows.push(asRow(name, values, at));
  dropIndexes(name);
  return at;
}

function writeRow(name, row, record) {
  const sh = sheet(name);
  sh.getRange(row, 1, 1, HEADERS[name].length)
    .setValues([HEADERS[name].map(key => (record[key] === undefined ? '' : record[key]))]);
}

/** A lookup table built once per run from a sheet this run already read. */
function indexOf(table, key, build) {
  const name = table + '.' + key;
  if (!RUN.index[name]) RUN.index[name] = build(readAll(table));
  return RUN.index[name];
}

/** Indexes are built from a table's rows, so a new row invalidates them. */
function dropIndexes(table) {
  const prefix = table + '.';
  Object.keys(RUN.index).forEach(name => { if (name.slice(0, prefix.length) === prefix) delete RUN.index[name]; });
}

function cellText(value) {
  return value === null || value === undefined ? '' : String(value);
}

/* ------------------------------------------------------------------ crypto */

function bytesToHex(bytes) {
  return bytes.map(b => ((b < 0 ? b + 256 : b).toString(16)).padStart(2, '0')).join('');
}

function sha256(text) {
  return bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

function randomToken(bytes) {
  let raw = '';
  while (raw.length < bytes * 2) raw += Utilities.getUuid().replace(/-/g, '');
  return raw.slice(0, bytes * 2);
}

function stretch(salt, password) {
  let value = salt + password;
  for (let i = 0; i < HASH_ROUNDS; i++) value = sha256(value + ':' + i);
  return value;
}

function sameSecret(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function tokenHash(token) {
  return sha256('session:' + token);
}

/* -------------------------------------------------------------- rate limit */

function rateLimit(key, limit, seconds) {
  const cache = CacheService.getScriptCache();
  const name = 'rl:' + key;
  const used = Number(cache.get(name) || 0);
  if (used >= limit) return false;
  cache.put(name, String(used + 1), seconds);
  return true;
}

/* ------------------------------------------------------------------ errors */

function httpError(code, message) {
  const err = new Error(message);
  err.http = code;
  return err;
}

function requireString(value, name, max) {
  const text = cellText(value).trim();
  if (!text) throw httpError(400, name + ' is required.');
  if (text.length > (max || 200)) throw httpError(400, name + ' is too long.');
  return text;
}

/* ------------------------------------------------------------------- users */

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,23}$/;
const AVATAR_COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373', '#4db6ac',
  '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

function userRows() {
  return readAll('Users');
}

function usersById() {
  return indexOf('Users', 'byId', rows => {
    const map = new Map();
    rows.forEach(row => map.set(String(row.userId), row));
    return map;
  });
}

function usersByUsername() {
  return indexOf('Users', 'byUsername', rows => {
    const map = new Map();
    rows.forEach(row => map.set(String(row.usernameLower), row));
    return map;
  });
}

function userByUsername(username) {
  const lower = String(username || '').trim().toLowerCase();
  if (!lower) return null;
  return usersByUsername().get(lower) || null;
}

function userById(id) {
  if (!id) return null;
  return usersById().get(String(id)) || null;
}

/** What another account is allowed to see about a user. */
function publicUser(user) {
  if (!user) return { id: '', username: 'deleted', displayName: 'Deleted account', avatar: { color: '#9aa0a6', emoji: '?' } };
  return {
    id: String(user.userId),
    username: String(user.username),
    displayName: String(user.displayName || user.username),
    avatar: { color: String(user.avatarColor || AVATAR_COLORS[0]), emoji: String(user.avatarEmoji || '🙂') },
  };
}

function ownUser(user) {
  return Object.assign(publicUser(user), { createdAt: String(user.createdAt || '') });
}

function now() {
  return new Date().toISOString();
}

/* When this execution's script was loaded. health reports the time spent since
   then, which is the part you can change: cold start plus the request itself. */
const BOOTED_AT = Date.now();

/* ---------------------------------------------------------------- sessions */

function createSession(userId, device) {
  const token = randomToken(32);
  const created = new Date();
  const expires = new Date(created.getTime() + SESSION_DAYS * 86400000);
  append('Sessions', {
    tokenHash: tokenHash(token),
    userId: userId,
    device: cellText(device).slice(0, 120) || 'browser',
    createdAt: created.toISOString(),
    lastSeen: created.toISOString(),
    expiresAt: expires.toISOString(),
    revoked: false,
  });
  return token;
}

function sessionsByHash() {
  return indexOf('Sessions', 'byHash', rows => {
    const map = new Map();
    rows.forEach(row => { if (!row.revoked) map.set(String(row.tokenHash), row); });
    return map;
  });
}

function sessionUser(token) {
  const hash = tokenHash(cellText(token));
  if (!hash || cellText(token).length < 20) throw httpError(401, 'Sign in first.');
  const row = sessionsByHash().get(hash);
  if (!row) throw httpError(401, 'That session has ended. Sign in again.');
  if (new Date(row.expiresAt).getTime() < Date.now()) throw httpError(401, 'That session expired.');
  const user = userById(row.userId);
  if (!user) throw httpError(401, 'That account is gone.');
  return { user, session: row };
}

function touchSession(session) {
  if (Date.now() - new Date(session.lastSeen).getTime() < 3600000) return;
  session.lastSeen = now();
  writeRow('Sessions', session._row, session);
}

/* ---------------------------------------------------------------- register */

function register(payload) {
  const username = cellText(payload.username).trim();
  if (!USERNAME_RE.test(username.toLowerCase())) {
    throw httpError(400, 'Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores.');
  }
  const password = cellText(payload.password);
  if (password.length < 8) throw httpError(400, 'Passwords need at least 8 characters.');
  if (password.length > 200) throw httpError(400, 'That password is too long.');
  if (!rateLimit('register:' + username.toLowerCase(), 5, 3600)) {
    throw httpError(429, 'Too many sign-ups from here. Try again later.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (userByUsername(username)) throw httpError(409, 'That username is taken.');
    const salt = randomToken(16);
    const id = 'u_' + randomToken(8);
    const stamp = now();
    append('Users', {
      userId: id,
      username: username,
      usernameLower: username.toLowerCase(),
      displayName: cellText(payload.displayName).trim().slice(0, 40) || username,
      passHash: stretch(salt, password),
      salt: salt,
      iterations: HASH_ROUNDS,
      avatarColor: AVATAR_COLORS.includes(payload.avatarColor) ? payload.avatarColor : AVATAR_COLORS[0],
      avatarEmoji: cellText(payload.avatarEmoji).slice(0, 4) || '🙂',
      createdAt: stamp,
      updatedAt: stamp,
    });
    const user = userByUsername(username);
    return { token: createSession(id, payload.device), user: ownUser(user) };
  } finally {
    lock.releaseLock();
  }
}

function login(payload) {
  const username = cellText(payload.username).trim().toLowerCase();
  const password = cellText(payload.password);
  if (!username || !password) throw httpError(400, 'Enter a username and a password.');
  if (!rateLimit('login:' + username, 10, 900)) throw httpError(429, 'Too many attempts. Wait 15 minutes.');

  const user = userByUsername(username);
  if (!user) throw httpError(401, 'That username and password do not match.');
  const hash = stretch(String(user.salt), password);
  if (!sameSecret(hash, String(user.passHash))) throw httpError(401, 'That username and password do not match.');
  if (user.deletedAt) throw httpError(401, 'That account was deleted.');
  return { token: createSession(user.userId, payload.device), user: ownUser(user) };
}

function logout(payload, user, session) {
  session.revoked = true;
  writeRow('Sessions', session._row, session);
  return { ok: true };
}

function updateAccount(payload, user) {
  const next = Object.assign({}, user);
  if (payload.displayName !== undefined) {
    next.displayName = cellText(payload.displayName).trim().slice(0, 40) || user.username;
  }
  if (payload.avatarColor !== undefined) {
    if (!AVATAR_COLORS.includes(payload.avatarColor)) throw httpError(400, 'Pick one of the offered colours.');
    next.avatarColor = payload.avatarColor;
  }
  if (payload.avatarEmoji !== undefined) {
    const emoji = cellText(payload.avatarEmoji).trim().slice(0, 4);
    if (!emoji) throw httpError(400, 'Pick an emoji or a character for your icon.');
    next.avatarEmoji = emoji;
  }
  next.updatedAt = now();
  writeRow('Users', user._row, next);
  return { user: ownUser(next) };
}

function updateCredentials(payload, user) {
  const current = cellText(payload.currentPassword);
  if (!sameSecret(stretch(String(user.salt), current), String(user.passHash))) {
    throw httpError(403, 'That is not your current password.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const next = Object.assign({}, user);
    if (payload.username !== undefined) {
      const username = cellText(payload.username).trim();
      if (!USERNAME_RE.test(username.toLowerCase())) throw httpError(400, 'That username is not allowed.');
      const taken = userByUsername(username);
      if (taken && String(taken.userId) !== String(user.userId)) throw httpError(409, 'That username is taken.');
      next.username = username;
      next.usernameLower = username.toLowerCase();
    }
    if (payload.password !== undefined && cellText(payload.password) !== '') {
      const password = cellText(payload.password);
      if (password.length < 8) throw httpError(400, 'Passwords need at least 8 characters.');
      const salt = randomToken(16);
      next.salt = salt;
      next.passHash = stretch(salt, password);
      next.iterations = HASH_ROUNDS;
    }
    next.updatedAt = now();
    writeRow('Users', user._row, next);
    if (next.passHash !== user.passHash) revokeOtherSessions(user.userId, payload.token);
    return { user: ownUser(next) };
  } finally {
    lock.releaseLock();
  }
}

function revokeOtherSessions(userId, keepToken) {
  const keep = tokenHash(cellText(keepToken));
  readAll('Sessions').forEach(s => {
    if (String(s.userId) !== String(userId) || s.revoked) return;
    if (String(s.tokenHash) === keep) return;
    s.revoked = true;
    writeRow('Sessions', s._row, s);
  });
}

function deleteAccount(payload, user) {
  const password = cellText(payload.password);
  if (!sameSecret(stretch(String(user.salt), password), String(user.passHash))) {
    throw httpError(403, 'That is not your password.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const files = readAll('Files').filter(f => String(f.ownerId) === String(user.userId));
    files.forEach(f => purgeFile(f.fileId));
    readAll('Shares').forEach(s => {
      if (String(s.ownerId) === String(user.userId)) { s.revoked = true; writeRow('Shares', s._row, s); }
    });
    dropIndexes('Shares');
    readAll('Sessions').forEach(s => {
      if (String(s.userId) === String(user.userId)) { s.revoked = true; writeRow('Sessions', s._row, s); }
    });
    dropIndexes('Sessions');
    readAll('Settings').forEach(s => {
      if (String(s.userId) === String(user.userId)) { s.json = ''; writeRow('Settings', s._row, s); }
    });
    sheet('Users').deleteRow(user._row);
    forget('Users');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------------------------------------- settings */

function getSettings(user) {
  const row = readAll('Settings').find(s => String(s.userId) === String(user.userId));
  let data = {};
  if (row && row.json) {
    try { data = JSON.parse(String(row.json)); } catch (err) { data = {}; }
  }
  return { settings: data, updatedAt: row ? String(row.updatedAt) : '' };
}

function setSettings(payload, user) {
  const data = payload.settings;
  if (!data || typeof data !== 'object') throw httpError(400, 'settings must be an object.');
  const text = JSON.stringify(data);
  if (text.length > CELL_MAX) throw httpError(413, 'Those settings are too large.');
  const rows = readAll('Settings');
  const row = rows.find(s => String(s.userId) === String(user.userId));
  if (row) {
    row.json = text;
    row.updatedAt = now();
    writeRow('Settings', row._row, row);
  } else {
    append('Settings', { userId: user.userId, json: text, updatedAt: now() });
  }
  return { ok: true };
}

/* ------------------------------------------------------------------- files */

function fileRows() {
  return readAll('Files').filter(f => !f.deleted);
}

function filesById() {
  return indexOf('Files', 'byId', rows => {
    const map = new Map();
    rows.forEach(row => { if (!row.deleted) map.set(String(row.fileId), row); });
    return map;
  });
}

function fileById(id) {
  if (!id) return null;
  return filesById().get(String(id)) || null;
}

function children(parentId) {
  return fileRows().filter(f => String(f.parentId || '') === String(parentId || ''));
}

function ancestors(file) {
  const out = [];
  let cursor = file;
  let guard = 0;
  while (cursor && cursor.parentId && guard++ < 40) {
    const parent = fileById(cursor.parentId);
    if (!parent) break;
    out.push(parent);
    cursor = parent;
  }
  return out;
}

function pathOf(file) {
  if (!file) return '/';
  const parts = ancestors(file).reverse().map(f => String(f.name)).concat([String(file.name)]);
  return '/' + parts.join('/');
}

/** owner | edit | view | null for this user on this file. */
function sharesByFile() {
  return indexOf('Shares', 'byFile', rows => {
    const map = new Map();
    rows.forEach(row => {
      const key = String(row.fileId);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    });
    return map;
  });
}

function accessFor(user, file) {
  if (!file || !user) return null;
  const uid = String(user.userId);
  if (String(file.ownerId) === uid) return 'owner';
  const onFile = (sharesByFile().get(String(file.fileId)) || []).filter(s => !s.revoked);
  const direct = onFile.filter(s => String(s.targetUserId) === uid);
  if (direct.some(s => s.mode === 'edit')) return 'edit';
  if (direct.length) return 'view';
  for (const parent of ancestors(file)) {
    const viaFolder = (sharesByFile().get(String(parent.fileId)) || [])
      .filter(s => !s.revoked && String(s.targetUserId) === uid);
    if (viaFolder.some(s => s.mode === 'edit')) return 'edit';
    if (viaFolder.length) return 'view';
  }
  return null;
}

function canWrite(access) {
  return access === 'owner' || access === 'edit';
}

function chunksByFile() {
  return indexOf('Chunks', 'byFile', rows => {
    const map = new Map();
    rows.forEach(row => {
      const key = String(row.fileId);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    });
    map.forEach(list => list.sort((a, b) => Number(a.idx) - Number(b.idx)));
    return map;
  });
}

function chunkRows(fileId) {
  return chunksByFile().get(String(fileId)) || [];
}

function readContent(fileId) {
  return chunkRows(fileId).map(c => String(c.data)).join('');
}

/* One write for the whole file, not one per chunk. A 4 MB drawing is ninety
   cells, and ninety appendRow calls is most of a second on its own. */
function writeContent(fileId, text) {
  const existing = chunkRows(fileId);
  const sheetChunks = sheet('Chunks');
  existing.slice().reverse().forEach(row => sheetChunks.deleteRow(row._row));
  if (existing.length) forget('Chunks');
  const value = String(text == null ? '' : text);
  if (!value) return 0;
  const parts = [];
  for (let at = 0; at < value.length; at += CELL_MAX) parts.push(value.slice(at, at + CELL_MAX));
  const start = Math.max(sheetChunks.getLastRow() + 1, 2);
  sheetChunks.getRange(start, 1, parts.length, 3)
    .setValues(parts.map((data, i) => [fileId, i, data]));
  forget('Chunks');
  return parts.length;
}

function purgeFile(fileId) {
  const sheetChunks = sheet('Chunks');
  const chunks = chunkRows(fileId);
  chunks.slice().reverse().forEach(row => sheetChunks.deleteRow(row._row));
  if (chunks.length) forget('Chunks');
  let revoked = false;
  readAll('Shares').forEach(s => {
    if (String(s.fileId) === String(fileId) && !s.revoked) {
      s.revoked = true;
      writeRow('Shares', s._row, s);
      revoked = true;
    }
  });
  if (revoked) dropIndexes('Shares');
  const sheetFiles = sheet('Files');
  const rows = readAll('Files').filter(f => String(f.fileId) === String(fileId));
  rows.slice().reverse().forEach(row => sheetFiles.deleteRow(row._row));
  if (rows.length) forget('Files');
}

function fileMeta(file, user) {
  const access = accessFor(user, file);
  const owner = userById(file.ownerId);
  return {
    id: String(file.fileId),
    name: String(file.name),
    path: String(file.path || pathOf(file)),
    parentId: String(file.parentId || ''),
    type: String(file.type || 'file'),
    app: String(file.app || ''),
    rev: Number(file.rev || 0),
    size: Number(file.size || 0),
    updatedAt: String(file.updatedAt || ''),
    createdAt: String(file.createdAt || ''),
    access: access,
    owner: publicUser(owner),
  };
}

/* A row whose folder was deleted is gone, even if its own row survived. */
function liveFiles() {
  const rows = fileRows();
  const byId = new Map(rows.map(row => [String(row.fileId), row]));
  const alive = file => {
    let cursor = file;
    let guard = 0;
    while (cursor && guard++ < 40) {
      if (cursor.deleted) return false;
      if (!cursor.parentId) return true;
      cursor = byId.get(String(cursor.parentId));
    }
    return false;
  };
  return rows.filter(alive);
}

/* Two rows can share a path when an older client inserted instead of updating.
   The reader must see one of them, or it paints stale content next to the new
   content and the newest write looks lost. */
function newestPerPath(files) {
  const best = new Map();
  files.forEach(file => {
    /* Key on the path itself, not on the folder id: a folder that was created
       twice gives the same path two parent ids, and keying on the parent would
       hand the reader both copies. */
    const key = [String(file.ownerId || ''), String(file.path || pathOf(file)).toLowerCase(), file.type].join('\u0000');
    const held = best.get(key);
    if (!held || String(file.updatedAt) > String(held.updatedAt)
      || (String(file.updatedAt) === String(held.updatedAt) && Number(file.rev || 0) > Number(held.rev || 0))) {
      best.set(key, file);
    }
  });
  return [...best.values()];
}

/* A page that asks for content gets it here, in the one call it already makes.
   Small files only, and a cap on the whole reply, so a big drawing never drags
   the list down; the client fetches whatever comes back without content. */
const INLINE_MAX = 200000;
const INLINE_BUDGET = 1500000;

function listFiles(user, payload) {
  const since = cellText(payload.since);
  const wantContent = payload.content === true || payload.content === 'true';
  let files = newestPerPath(liveFiles().filter(f => accessFor(user, f)));
  if (since) files = files.filter(f => String(f.updatedAt) > since);
  files.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  let budget = INLINE_BUDGET;
  const out = files.map(file => {
    const meta = fileMeta(file, user);
    if (!wantContent || meta.type === 'folder') return meta;
    if (meta.size > INLINE_MAX || meta.size > budget) return meta;
    budget -= meta.size;
    meta.content = readContent(meta.id);
    return meta;
  });
  return { files: out, serverTime: now() };
}

function getFiles(user, payload) {
  const ids = Array.isArray(payload.ids) ? payload.ids : [];
  const out = [];
  const denied = [];
  ids.forEach(id => {
    const file = fileById(id);
    if (!file || !accessFor(user, file)) { denied.push(String(id)); return; }
    out.push({ id: String(file.fileId), rev: Number(file.rev || 0), content: readContent(file.fileId) });
  });
  return { files: out, denied: denied };
}

function resolveParent(user, parentId) {
  if (!parentId || parentId === 'root') return null;
  const parent = fileById(parentId);
  if (!parent || parent.deleted) throw httpError(404, 'That folder is gone.');
  const access = accessFor(user, parent);
  if (!canWrite(access)) throw httpError(403, 'You cannot add files there.');
  return parent;
}

function putFiles(payload, user) {
  const incoming = Array.isArray(payload.files) ? payload.files : [];
  if (!incoming.length) return { files: [] };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const results = incoming.map(item => {
      const content = String(item.content == null ? '' : item.content);
      if (content.length > MAX_FILE) throw httpError(413, 'That file is larger than 4 MB.');
      const parent = resolveParent(user, item.parentId);
      const stamp = now();
      let file = item.id ? fileById(item.id) : null;

      /* A device that lost its id map (new browser, cleared cache) must not
         leave a second row for a path that already exists: match on the name
         inside the parent instead. */
      if (!file) {
        const name = cellText(item.name || '').toLowerCase();
        if (name) {
          /* Match on the path rather than the folder id: a duplicated folder
             would otherwise let the same path be inserted twice. */
          const parentPath = parent ? String(parent.path || pathOf(parent)) : '';
          const wanted = (parentPath + '/' + name).toLowerCase();
          /* The newest row for the path, not the first one found: writing a
             stale copy would promote an old row past the current content. */
          const samePath = liveFiles().filter(row => !row.deleted
            && row.type !== 'folder'
            && String(row.ownerId) === String(user.userId)
            && String(row.path || pathOf(row)).toLowerCase() === wanted);
          file = newestPerPath(samePath)[0] || null;
        }
      }

      if (file) {
        const access = accessFor(user, file);
        if (!canWrite(access)) return { id: String(file.fileId), error: 'read-only' };
        const base = Number(item.baseRev || 0);
        if (base && Number(file.rev || 0) !== base) {
          return { id: String(file.fileId), conflict: { rev: Number(file.rev || 0), content: readContent(file.fileId) } };
        }
        file.rev = Number(file.rev || 0) + 1;
        file.size = content.length;
        file.updatedAt = stamp;
        file.chunks = writeContent(file.fileId, content);
        if (item.name) file.name = cellText(item.name).slice(0, 120);
        if (item.app) file.app = cellText(item.app).slice(0, 20);
        file.path = pathOf(file);
        writeRow('Files', file._row, file);
        return { id: String(file.fileId), rev: file.rev, updatedAt: stamp };
      }

      const id = 'f_' + randomToken(8);
      const record = {
        fileId: id,
        ownerId: user.userId,
        name: cellText(item.name || 'Untitled').slice(0, 120),
        path: '',
        type: item.type === 'folder' ? 'folder' : 'file',
        app: cellText(item.app || '').slice(0, 20),
        rev: 1,
        updatedAt: stamp,
        size: content.length,
        chunks: 0,
        deleted: false,
        createdAt: stamp,
        parentId: parent ? parent.fileId : '',
      };
      const row = append('Files', record);
      record._row = row;
      record.chunks = writeContent(id, content);
      record.path = pathOf(record);
      writeRow('Files', row, record);
      return { id: id, rev: 1, updatedAt: stamp };
    });
    return { files: results, serverTime: now() };
  } finally {
    lock.releaseLock();
  }
}

function makeFolder(payload, user) {
  const parent = resolveParent(user, payload.parentId);
  const name = requireString(payload.name, 'Folder name', 120);
  /* Two devices asking for the same folder at once must not leave two of them:
     the name is unique inside a parent, so an existing one is returned. The
     lock is what makes the check and the insert one step. */
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
  const twin = liveFiles().find(file => !file.deleted
    && file.type === 'folder'
    && String(file.ownerId) === String(user.userId)
    && String(file.parentId || '') === String(parent ? parent.fileId : '')
    && String(file.name).toLowerCase() === name.toLowerCase());
  if (twin) return { file: fileMeta(twin, user) };
  const stamp = now();
  const record = {
    fileId: 'f_' + randomToken(8),
    ownerId: user.userId,
    name: name,
    path: '',
    type: 'folder',
    app: '',
    rev: 1,
    updatedAt: stamp,
    size: 0,
    chunks: 0,
    deleted: false,
    createdAt: stamp,
    parentId: parent ? parent.fileId : '',
  };
  const row = append('Files', record);
  record._row = row;
  record.path = pathOf(record);
  writeRow('Files', row, record);
  return { file: fileMeta(record, user) };
  } finally {
    lock.releaseLock();
  }
}

function renameFile(payload, user) {
  const file = fileById(payload.id);
  if (!file) throw httpError(404, 'That file is gone.');
  if (accessFor(user, file) !== 'owner') throw httpError(403, 'Only the owner can rename this.');
  const name = requireString(payload.name, 'Name', 120);
  if (/[\\/]/.test(name)) throw httpError(400, 'Names cannot contain slashes.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    file.name = name;
    file.updatedAt = now();
    file.rev = Number(file.rev || 0) + 1;
    /* The cached path has to follow the name, or every list keeps the old one. */
    file.path = pathOf(file);
    writeRow('Files', file._row, file);
    /* Descendants carry a cached path; refresh them so search stays honest. */
    fileRows().forEach(other => {
      if (ancestors(other).some(a => String(a.fileId) === String(file.fileId))) {
        other.path = pathOf(other);
        writeRow('Files', other._row, other);
      }
    });
    return { file: fileMeta(file, user) };
  } finally {
    lock.releaseLock();
  }
}

function moveFile(payload, user) {
  const file = fileById(payload.id);
  if (!file) throw httpError(404, 'That file is gone.');
  if (accessFor(user, file) !== 'owner') throw httpError(403, 'Only the owner can move this.');
  const parent = resolveParent(user, payload.parentId);
  if (parent && (String(parent.fileId) === String(file.fileId)
    || ancestors(parent).some(a => String(a.fileId) === String(file.fileId)))) {
    throw httpError(400, 'A folder cannot move inside itself.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    file.parentId = parent ? parent.fileId : '';
    file.path = pathOf(file);
    file.updatedAt = now();
    file.rev = Number(file.rev || 0) + 1;
    writeRow('Files', file._row, file);
    fileRows().forEach(other => {
      if (ancestors(other).some(a => String(a.fileId) === String(file.fileId))) {
        other.path = pathOf(other);
        writeRow('Files', other._row, other);
      }
    });
    return { file: fileMeta(file, user) };
  } finally {
    lock.releaseLock();
  }
}

function deleteFiles(payload, user) {
  const ids = Array.isArray(payload.ids) ? payload.ids : [];
  const removed = [];
  ids.forEach(id => {
    const file = fileById(id);
    if (!file) return;
    if (accessFor(user, file) !== 'owner') return;
    const targets = [file].concat(fileRows().filter(f => ancestors(f).some(a => String(a.fileId) === String(file.fileId))));
    targets.forEach(target => { purgeFile(target.fileId); removed.push(String(target.fileId)); });
  });
  return { removed: removed };
}

/* ------------------------------------------------------------------ shares */

function shareRows() {
  return readAll('Shares').filter(s => !s.revoked);
}

function createShare(payload, user) {
  const file = fileById(payload.fileId);
  if (!file) throw httpError(404, 'That file is gone.');
  if (accessFor(user, file) !== 'owner') throw httpError(403, 'Only the owner can share this.');
  const mode = payload.mode === 'edit' ? 'edit' : 'view';

  if (payload.targetUserId) {
    const target = userById(payload.targetUserId);
    if (!target) throw httpError(404, 'No such account.');
    if (String(target.userId) === String(user.userId)) throw httpError(400, 'That is you.');
    const existing = shareRows().find(s => String(s.fileId) === String(file.fileId)
      && String(s.targetUserId) === String(target.userId));
    if (existing) {
      existing.mode = mode;
      writeRow('Shares', existing._row, existing);
      return { share: shareView(existing) };
    }
    const record = {
      shareId: 's_' + randomToken(8),
      fileId: file.fileId,
      ownerId: user.userId,
      mode: mode,
      token: '',
      targetUserId: target.userId,
      createdAt: now(),
      revoked: false,
    };
    append('Shares', record);
    return { share: shareView(record) };
  }

  const existingLink = shareRows().find(s => String(s.fileId) === String(file.fileId) && s.token);
  if (existingLink) {
    existingLink.mode = mode;
    writeRow('Shares', existingLink._row, existingLink);
    return { share: shareView(existingLink) };
  }
  const record = {
    shareId: 's_' + randomToken(8),
    fileId: file.fileId,
    ownerId: user.userId,
    mode: mode,
    token: randomToken(18),
    targetUserId: '',
    createdAt: now(),
    revoked: false,
  };
  append('Shares', record);
  return { share: shareView(record) };
}

/** Look a person up by username so the owner can add them by name. */
function findUser(payload) {
  const name = cellText(payload.username).trim().toLowerCase();
  if (!name) throw httpError(400, 'Type a username.');
  const found = userRows().find(u => String(u.usernameLower) === name);
  if (!found) throw httpError(404, 'No account with that username.');
  return { user: publicUser(found) };
}

function shareView(share) {
  const target = share.targetUserId ? userById(share.targetUserId) : null;
  return {
    id: String(share.shareId),
    mode: String(share.mode || 'view'),
    token: String(share.token || ''),
    user: target ? publicUser(target) : null,
    createdAt: String(share.createdAt || ''),
  };
}

function listShares(payload, user) {
  const file = fileById(payload.fileId);
  if (!file) throw httpError(404, 'That file is gone.');
  const access = accessFor(user, file);
  if (!access) throw httpError(403, 'No access to that file.');
  const rows = shareRows().filter(s => String(s.fileId) === String(file.fileId));
  return {
    canManage: access === 'owner',
    link: (rows.find(s => s.token) ? shareView(rows.find(s => s.token)) : null),
    people: rows.filter(s => s.targetUserId).map(shareView),
  };
}

function revokeShare(payload, user) {
  const share = shareRows().find(s => String(s.shareId) === String(payload.shareId));
  if (!share) return { ok: true };
  const file = fileById(share.fileId);
  if (!file || accessFor(user, file) !== 'owner') throw httpError(403, 'Only the owner can do that.');
  share.revoked = true;
  writeRow('Shares', share._row, share);
  return { ok: true };
}

/** What a share link shows before anyone signs in. */
function peekShare(payload) {
  const token = cellText(payload.token);
  const share = shareRows().find(s => String(s.token) === token && token);
  if (!share) throw httpError(404, 'That link is no longer active.');
  const file = fileById(share.fileId);
  if (!file) throw httpError(404, 'The shared file was deleted.');
  return {
    file: { id: String(file.fileId), name: String(file.name), type: String(file.type), app: String(file.app) },
    mode: String(share.mode || 'view'),
    owner: publicUser(userById(file.ownerId)),
  };
}

/** Signing in with a share link adds it to your workspace as a borrowed file. */
function acceptShare(payload, user) {
  const token = cellText(payload.token);
  const share = shareRows().find(s => String(s.token) === token && token);
  if (!share) throw httpError(404, 'That link is no longer active.');
  if (String(share.ownerId) === String(user.userId)) return { fileId: share.fileId, mode: share.mode };
  const existing = shareRows().find(s => String(s.fileId) === String(share.fileId)
    && String(s.targetUserId) === String(user.userId));
  if (existing) {
    if (existing.mode !== share.mode) { existing.mode = share.mode; writeRow('Shares', existing._row, existing); }
    return { fileId: share.fileId, mode: share.mode };
  }
  append('Shares', {
    shareId: 's_' + randomToken(8),
    fileId: share.fileId,
    ownerId: share.ownerId,
    mode: share.mode,
    token: '',
    targetUserId: user.userId,
    createdAt: now(),
    revoked: false,
  });
  return { fileId: share.fileId, mode: share.mode };
}

/** A recipient can drop a shared file from their own list. */
function leaveShare(payload, user) {
  const file = fileById(payload.fileId);
  if (!file) return { ok: true };
  if (String(file.ownerId) === String(user.userId)) throw httpError(400, 'You own this file.');
  shareRows()
    .filter(s => String(s.fileId) === String(file.fileId) && String(s.targetUserId) === String(user.userId))
    .forEach(s => { s.revoked = true; writeRow('Shares', s._row, s); });
  return { ok: true };
}

/* ------------------------------------------------------------------ router */

function publicRoutes() {
  return {
    health: () => ({ ok: true, service: 'yoph-cloud', time: now(), ms: Date.now() - BOOTED_AT }),
    'auth.register': payload => register(payload),
    'auth.login': payload => login(payload),
    'shares.peek': payload => peekShare(payload),
  };
}

function protectedRoutes() {
  return {
    'auth.session': (payload, ctx) => ({ user: ownUser(ctx.user), serverTime: now() }),
    'auth.logout': (payload, ctx) => logout(payload, ctx.user, ctx.session),
    'account.update': (payload, ctx) => updateAccount(payload, ctx.user),
    'account.credentials': (payload, ctx) => updateCredentials(payload, ctx.user),
    'account.delete': (payload, ctx) => deleteAccount(payload, ctx.user),
    'settings.get': (payload, ctx) => getSettings(ctx.user),
    'settings.set': (payload, ctx) => setSettings(payload, ctx.user),
    'files.list': (payload, ctx) => listFiles(ctx.user, payload),
    'files.get': (payload, ctx) => getFiles(ctx.user, payload),
    'files.put': (payload, ctx) => putFiles(payload, ctx.user),
    'files.mkdir': (payload, ctx) => makeFolder(payload, ctx.user),
    'files.rename': (payload, ctx) => renameFile(payload, ctx.user),
    'files.move': (payload, ctx) => moveFile(payload, ctx.user),
    'files.delete': (payload, ctx) => deleteFiles(payload, ctx.user),
    'shares.create': (payload, ctx) => createShare(payload, ctx.user),
    'users.find': payload => findUser(payload),
    'shares.list': (payload, ctx) => listShares(payload, ctx.user),
    'shares.revoke': (payload, ctx) => revokeShare(payload, ctx.user),
    'shares.accept': (payload, ctx) => acceptShare(payload, ctx.user),
    'shares.leave': (payload, ctx) => leaveShare(payload, ctx.user),
    'ai.start': (payload, ctx) => aiStart(payload, ctx.user),
    'ai.poll': (payload, ctx) => aiPoll(payload, ctx.user),
  };
}

function handle(action, payload) {
  const publicTable = publicRoutes();
  if (publicTable[action]) return publicTable[action](payload);
  const table = protectedRoutes();
  if (!table[action]) throw httpError(404, 'Unknown action: ' + action);
  const ctx = sessionUser(payload.token);
  touchSession(ctx.session);
  return table[action](payload, ctx);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) throw httpError(400, 'Empty request.');
    if (e.postData.contents.length > MAX_BODY) throw httpError(413, 'That request is too large.');
    let payload;
    try { payload = JSON.parse(e.postData.contents); } catch (err) { throw httpError(400, 'Body was not JSON.'); }
    const action = cellText(payload.action);
    if (!action) throw httpError(400, 'Missing action.');
    return json(handle(action, payload));
  } catch (err) {
    if (err && err.http) return json({ error: { code: err.http, message: err.message } });
    return json({ error: { code: 500, message: 'Server error: ' + (err && err.message ? err.message : err) } });
  }
}

function doGet(e) {
  const action = e && e.parameter ? cellText(e.parameter.action) : '';
  if (action === 'shares.peek') {
    try { return json(peekShare({ token: cellText(e.parameter.token) })); }
    catch (err) { return json({ error: { code: err.http || 500, message: err.message } }); }
  }
  return json({ ok: true, service: 'yoph-cloud', time: now(), ms: Date.now() - BOOTED_AT });
}

/* ------------------------------------------------------------------- setup */

/**
 * Run once from the editor: creates the sheets and their headers, and renames
 * the three blank starter sheets instead of leaving them lying around.
 */
function setup() {
  const book = ss();
  const renames = { 'Sheet 1': 'Users', 'Sheet 2': 'Sessions', 'Sheet 3': 'Files' };
  Object.keys(renames).forEach(from => {
    const sh = book.getSheetByName(from);
    if (!sh) return;
    if (sh.getLastRow() > 0) return;
    if (book.getSheetByName(renames[from])) { book.deleteSheet(sh); return; }
    sh.setName(renames[from]);
  });
  Object.keys(HEADERS).forEach(name => sheet(name));
  return json({ ok: true, sheets: Object.keys(HEADERS) });
}

/* -------------------------------------------------------------- assistant */

const AI_TOOLS = [{
  functionDeclarations: [
    { name: 'list_files', description: 'List the files and folders the signed-in user can see, with their paths.',
      parameters: { type: 'OBJECT', properties: {} } },
    { name: 'read_file', description: 'Read one file by its path.',
      parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' } }, required: ['path'] } },
    { name: 'write_file', description: 'Create or replace a text file at a path. Folders must exist.',
      parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['path', 'content'] } },
    { name: 'create_folder', description: 'Create a folder at a path.',
      parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' } }, required: ['path'] } },
    { name: 'rename_file', description: 'Rename or move a file to a new path.',
      parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, new_path: { type: 'STRING' } }, required: ['path', 'new_path'] } },
    { name: 'delete_file', description: 'Delete a file by its path.',
      parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' } }, required: ['path'] } },
  ],
}];

function findByPath(user, path) {
  const clean = String(path || '').replace(/\/+/g, '/');
  return fileRows().find(f => String(f.path || pathOf(f)) === clean && accessFor(user, f)) || null;
}

function folderByPath(user, path) {
  const clean = String(path || '').replace(/\/+/g, '/').replace(/\/$/, '');
  if (!clean) return null;
  return fileRows().find(f => f.type === 'folder' && String(f.path || pathOf(f)) === clean && accessFor(user, f)) || null;
}

function splitPath(path) {
  const clean = String(path || '').replace(/\/+/g, '/').replace(/^\//, '');
  const at = clean.lastIndexOf('/');
  return at === -1 ? { dir: '', name: clean } : { dir: clean.slice(0, at), name: clean.slice(at + 1) };
}

function toolListFiles(user) {
  const files = fileRows().filter(f => accessFor(user, f));
  if (!files.length) return 'No files yet.';
  return files.map(f => (f.type === 'folder' ? 'folder ' : 'file   ') + (f.path || pathOf(f))
    + (f.type === 'folder' ? '' : '  (' + Number(f.size || 0) + ' chars)')).join('\n');
}

function toolReadFile(user, path) {
  const file = findByPath(user, path);
  if (!file) return 'No such file: ' + path;
  if (file.type === 'folder') return 'That is a folder.';
  const text = readContent(file.fileId);
  return text.length > 60000 ? text.slice(0, 60000) + '\n[truncated]' : text;
}

function toolWriteFile(user, path, content) {
  const parts = splitPath(path);
  const parent = parts.dir ? folderByPath(user, '/' + parts.dir) : null;
  if (parts.dir && !parent) return 'No such folder: /' + parts.dir;
  const existing = findByPath(user, path);
  const stamp = now();
  if (existing) {
    if (!canWrite(accessFor(user, existing))) return 'That file is read-only for you.';
    existing.rev = Number(existing.rev || 0) + 1;
    existing.size = String(content || '').length;
    existing.updatedAt = stamp;
    existing.chunks = writeContent(existing.fileId, content);
    writeRow('Files', existing._row, existing);
    return 'Updated ' + path + ' (' + String(content || '').length + ' characters).';
  }
  const record = {
    fileId: 'f_' + randomToken(8), ownerId: user.userId, name: parts.name, path: '', type: 'file',
    app: appForName(parts.name), rev: 1, updatedAt: stamp, size: String(content || '').length,
    chunks: 0, deleted: false, createdAt: stamp, parentId: parent ? parent.fileId : '',
  };
  const row = append('Files', record);
  record._row = row;
  record.chunks = writeContent(record.fileId, content);
  record.path = pathOf(record);
  writeRow('Files', row, record);
  return 'Created ' + (record.path || path);
}

function appForName(name) {
  const ext = String(name).toLowerCase().split('.').pop();
  return { yophdoc: 'word', yophpaint: 'paint', yophchat: 'ai', ics: 'calendar' }[ext] || 'md';
}

function toolCreateFolder(user, path) {
  const parts = splitPath(path);
  if (!parts.name) return 'Name a folder.';
  if (findByPath(user, path)) return 'That path already exists.';
  const parent = parts.dir ? folderByPath(user, '/' + parts.dir) : null;
  if (parts.dir && !parent) return 'No such folder: /' + parts.dir;
  const stamp = now();
  const record = {
    fileId: 'f_' + randomToken(8), ownerId: user.userId, name: parts.name, path: '', type: 'folder',
    app: '', rev: 1, updatedAt: stamp, size: 0, chunks: 0, deleted: false, createdAt: stamp,
    parentId: parent ? parent.fileId : '',
  };
  const row = append('Files', record);
  record._row = row;
  record.path = pathOf(record);
  writeRow('Files', row, record);
  return 'Created folder ' + record.path + '.';
}

function toolRename(user, path, next) {
  const file = findByPath(user, path);
  if (!file) return 'No such file: ' + path;
  if (accessFor(user, file) !== 'owner') return 'Only the owner can rename that.';
  const parts = splitPath(next);
  const parent = parts.dir ? folderByPath(user, '/' + parts.dir) : null;
  if (parts.dir && !parent) return 'No such folder: /' + parts.dir;
  file.name = parts.name;
  file.parentId = parent ? parent.fileId : '';
  file.updatedAt = now();
  file.rev = Number(file.rev || 0) + 1;
  writeRow('Files', file._row, file);
  file.path = pathOf(file);
  writeRow('Files', file._row, file);
  return 'Moved to ' + file.path + '.';
}

function toolDelete(user, path) {
  const file = findByPath(user, path);
  if (!file) return 'No such file: ' + path;
  if (accessFor(user, file) !== 'owner') return 'Only the owner can delete that.';
  purgeFile(file.fileId);
  return 'Deleted ' + path + '.';
}

function runTool(run, name, args) {
  const user = userById(run.userId);
  if (!user) return 'The account that asked is gone.';
  switch (name) {
    case 'list_files': return toolListFiles(user);
    case 'read_file': return toolReadFile(user, args.path);
    case 'write_file': return toolWriteFile(user, args.path, args.content == null ? '' : String(args.content));
    case 'create_folder': return toolCreateFolder(user, args.path);
    case 'rename_file': return toolRename(user, args.path, args.new_path);
    case 'delete_file': return toolDelete(user, args.path);
    default: return 'Unknown tool: ' + name;
  }
}

/* ------------------------------------------------------------------ ai run */

function runRows() {
  return readAll('Runs');
}

function runById(id) {
  return runRows().find(r => String(r.runId) === String(id)) || null;
}

function appendEvent(run, event) {
  const idx = Number(run.cursor || 0) + 1;
  run.cursor = idx;
  run.updatedAt = now();
  append('Events', { runId: run.runId, idx: idx, data: JSON.stringify(event).slice(0, CELL_MAX) });
  writeRow('Runs', run._row, run);
  return idx;
}

function eventsAfter(runId, after) {
  return readAll('Events')
    .filter(e => String(e.runId) === String(runId) && Number(e.idx) > Number(after || 0))
    .sort((a, b) => Number(a.idx) - Number(b.idx))
    .map(e => { try { return JSON.parse(String(e.data)); } catch (err) { return { type: 'text', text: '' }; } });
}

function chatLoad(file) {
  try {
    const data = JSON.parse(readContent(file.fileId));
    if (data && Array.isArray(data.messages)) return data;
  } catch (err) { /* fall through to a fresh chat */ }
  return { app: 'yoph-chat', version: 1, title: file.name, messages: [] };
}

function chatSave(file, doc) {
  file.rev = Number(file.rev || 0) + 1;
  file.size = JSON.stringify(doc).length;
  file.updatedAt = now();
  file.chunks = writeContent(file.fileId, JSON.stringify(doc));
  writeRow('Files', file._row, file);
}

function assistantPrompt(user, chatFile) {
  const stamp = Utilities.formatDate(new Date(), 'UTC', 'EEEE d MMMM yyyy, HH:mm');
  return [
    'You are Yoph AI, the assistant inside Yoph Suite: a workspace of Word documents, Paint drawings, calendars, timelines and plans.',
    'You are talking to ' + (user.displayName || user.username) + ' (username ' + user.username + ').',
    'The current date and time is ' + stamp + ' UTC. Use it for anything about today, this week or deadlines.',
    'You can list, read, create, rename and delete the files of the person asking the question. You cannot touch files that belong to other people unless they shared them with this account.',
    'Never delete or rename anything inside /documents, /drawings, /chats or /data: those folders belong to the workspace.',
    'This conversation is stored as ' + (chatFile.path || chatFile.name) + '. Keep answers short and concrete, and prefer editing an existing file over creating a near-duplicate.',
    'If a request is ambiguous, ask one short question rather than guessing.',
  ].join('\n');
}

function geminiCall(model, contents, tools) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + GEMINI_KEY;
  const body = { contents: contents, generationConfig: { temperature: 0.6, maxOutputTokens: 2048 } };
  if (tools) body.tools = tools;
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const code = response.getResponseCode();
  const text = response.getContentText();
  if (code !== 200) {
    let message = 'The assistant is unavailable (' + code + ').';
    try {
      const parsed = JSON.parse(text);
      if (parsed.error && parsed.error.message) message = parsed.error.message;
    } catch (err) { /* keep the generic message */ }
    throw new Error(message);
  }
  return JSON.parse(text);
}

function partsOf(reply) {
  const candidate = (reply.candidates || [])[0] || {};
  return ((candidate.content || {}).parts || []);
}

/**
 * One bounded slice of the agent loop. The browser can close and the run
 * carries on: any device polling this run pushes it forward.
 */
function advance(run) {
  const user = userById(run.userId);
  if (!user) { run.status = 'error'; run.error = 'account gone'; writeRow('Runs', run._row, run); return; }
  const chatFile = fileById(run.chatId);
  if (!chatFile) { run.status = 'error'; run.error = 'chat deleted'; writeRow('Runs', run._row, run); return; }

  const started = Date.now();
  const doc = chatLoad(chatFile);
  const contents = [{ role: 'user', parts: [{ text: assistantPrompt(user, chatFile) }] },
    { role: 'model', parts: [{ text: 'Understood.' }] }];
  doc.messages.slice(-24).forEach(message => {
    const role = message.role === 'assistant' ? 'model' : 'user';
    if (message.text) contents.push({ role: role, parts: [{ text: String(message.text).slice(0, 12000) }] });
  });

  try {
    for (let step = 0; step < AI_STEPS; step++) {
      if (Date.now() - started > AI_DEADLINE) break;
      const reply = geminiCall(run.model, contents, AI_TOOLS);
      const parts = partsOf(reply);
      const calls = parts.filter(part => part.functionCall);
      const text = parts.filter(part => part.text).map(part => part.text).join('').trim();

      if (calls.length) {
        contents.push({ role: 'model', parts: parts });
        calls.forEach(call => {
          const args = call.functionCall.args || {};
          appendEvent(run, { type: 'tool', name: call.functionCall.name, args: args });
          let result;
          try { result = runTool(run, call.functionCall.name, args); }
          catch (err) { result = 'Tool failed: ' + err.message; }
          appendEvent(run, { type: 'toolResult', name: call.functionCall.name, result: String(result).slice(0, 4000) });
          contents.push({ role: 'user', parts: [{ functionResponse: { name: call.functionCall.name, response: { result: String(result).slice(0, 8000) } } }] });
        });
        continue;
      }

      if (text) {
        appendEvent(run, { type: 'text', text: text });
        const fresh = chatLoad(chatFile);
        fresh.messages.push({ role: 'assistant', text: text, at: now(), by: publicUser(user) });
        chatSave(chatFile, fresh);
        run.status = 'done';
        writeRow('Runs', run._row, run);
        appendEvent(run, { type: 'done' });
        return;
      }
      break;
    }
    /* Out of steps or time: leave the run open so the next poll continues it. */
    run.updatedAt = now();
    writeRow('Runs', run._row, run);
  } catch (err) {
    appendEvent(run, { type: 'error', message: err.message });
    run.status = 'error';
    run.error = err.message;
    writeRow('Runs', run._row, run);
  }
}

function aiStart(payload, user) {
  if (!GEMINI_KEY) throw httpError(503, 'The assistant has no key set on the server.');
  const chatFile = fileById(payload.chatId);
  if (!chatFile) throw httpError(404, 'That chat is gone.');
  if (!accessFor(user, chatFile)) throw httpError(403, 'No access to that chat.');
  const prompt = requireString(payload.prompt, 'Message', 8000);
  const model = ALLOWED_MODELS.includes(payload.model) ? payload.model : ALLOWED_MODELS[0];

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let run;
  try {
    /* One answer at a time per chat, whoever asks: two writers would garble it. */
    const busy = runRows().find(r => String(r.chatId) === String(chatFile.fileId) && r.status === 'working');
    if (busy) return { busy: true, runId: String(busy.runId), cursor: Number(busy.cursor || 0) };

    const record = {
      runId: 'r_' + randomToken(8),
      userId: user.userId,
      chatId: chatFile.fileId,
      status: 'working',
      model: model,
      cursor: 0,
      createdAt: now(),
      updatedAt: now(),
      error: '',
    };
    record._row = append('Runs', record);
    run = record;

    const doc = chatLoad(chatFile);
    doc.messages.push({ role: 'user', text: prompt, at: now(), by: publicUser(user) });
    chatSave(chatFile, doc);
    appendEvent(run, { type: 'user', text: prompt, by: publicUser(user) });
  } finally {
    lock.releaseLock();
  }

  advance(run);
  return { runId: run.runId, status: run.status, cursor: Number(run.cursor || 0), events: eventsAfter(run.runId, 0) };
}

function aiPoll(payload, user) {
  const run = runById(payload.runId);
  if (!run) throw httpError(404, 'That run is gone.');
  if (String(run.userId) !== String(user.userId)) throw httpError(403, 'That run is not yours.');

  const after = Number(payload.cursor || 0);
  let status = run.status;

  /* Nothing else is holding the lock and the run is idle: push it along. */
  if (status === 'working' && Date.now() - new Date(run.updatedAt).getTime() > 5000) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(2000)) {
      try {
        const fresh = runById(run.runId);
        if (fresh && fresh.status === 'working') { advance(fresh); status = fresh.status; }
      } finally {
        lock.releaseLock();
      }
    }
  }

  return {
    status: status,
    cursor: Number((runById(run.runId) || run).cursor || 0),
    events: eventsAfter(run.runId, after),
    error: String((runById(run.runId) || run).error || ''),
  };
}
