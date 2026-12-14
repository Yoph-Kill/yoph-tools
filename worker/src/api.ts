/* The actions the browser calls. The protocol is the one the Google Sheet
 * backend spoke: a JSON body with an `action`, and a token once signed in. */

import type { Db, Env } from './lib.ts';
import {
  ADMIN_USER_ID, AI_MAX_BODY, AI_MODELS, ApiError, LIMITS, USERNAME_RE, byteLength, bytesToBase64,
  contentInfo, dataUrlParts, hashPassword, isBinaryMime, isHiddenPath, joinPath, letterFor, mimeForName,
  newId, normaliseSettings, nowIso, parentPath, pickColor, str, usernameIsReserved, verifyPassword,
} from './lib.ts';
import { fileMeta, makeStore, publicUser, requireWrite, type ChatMessageRow, type UserRow } from './store.ts';
import { archiveDelete, archiveGet, archivePut, archiveReady, type ArchiveBlob } from './archive.ts';
import { blobMode, blobReady, deleteBlob, getBlob, isRemote, putBlob, wireStorage } from './blobs.ts';
import {
  PAGE_TTL_MIN, SEARCH_TTL_MIN, WEATHER_TTL_MIN, WIKI_TTL_MIN,
  assertPublicUrl, readPage, weatherAt, webSearch, wikipedia,
} from './web.ts';

type Ctx = { user: UserRow; session: { session_id: string }; token: string };

const MODES = ['view', 'edit'];
const FORM_APP = 'yoph-form';
const SWEEP_EVERY_MS = 60 * 60 * 1000;      // look for idle accounts hourly
const SWEEP_BATCH = 2;                      // and move at most two per look
const AVATAR_IMAGE_RE = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;
const AVATAR_IMAGE_MAX = 300 * 1024;

/* The vault is opaque to the server. These are the only checks it can make:
   the fields are base64, the origin is a bare http(s) origin, and nothing is
   large enough to be a file. */
const PASSWORD_ORIGIN_MAX = 300;
const PASSWORD_CIPHER_MAX = 16 * 1024;
const PASSWORD_IV_MAX = 64;
const PASSWORD_WRAPPED_MAX = 2048;
const PASSWORD_SALT_MAX = 200;
const PASSWORD_ITER_MIN = 100000;
const PASSWORD_ITER_MAX = 2000000;
const PASSWORD_ENTRY_MAX = 1000;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function passwordOrigin(value: unknown): string {
  const text = String(value || '').trim();
  if (!text || text.length > PASSWORD_ORIGIN_MAX) throw new ApiError(400, 'That website address is not valid.');
  let url: URL;
  try { url = new URL(text); } catch { throw new ApiError(400, 'That website address is not valid.'); }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new ApiError(400, 'Passwords can only be saved on an https website.');
  }
  if (url.username || url.password) throw new ApiError(400, 'That website address is not valid.');
  if ((url.pathname && url.pathname !== '/') || url.search || url.hash) {
    throw new ApiError(400, 'Save the website address without a path.');
  }
  return url.origin;
}

function base64Field(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string' || !value || value.length > max || !BASE64_RE.test(value)) {
    throw new ApiError(400, name + ' is missing or not valid.');
  }
  return value;
}

function iterationCount(value: unknown): number {
  const count = Number(value);
  if (!Number.isInteger(count) || count < PASSWORD_ITER_MIN || count > PASSWORD_ITER_MAX) {
    throw new ApiError(400, 'That unlock setting is not valid.');
  }
  return count;
}

/* A small limiter for the two routes that take a password. It lives in the
   isolate, which is enough to blunt a script guessing passwords. */
const attempts = new Map<string, { count: number; until: number }>();
function limit(key: string, max: number, seconds: number) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.until > now && entry.count >= max) {
    throw new ApiError(429, 'Too many tries. Wait a minute and try again.');
  }
  if (!entry || entry.until <= now) attempts.set(key, { count: 1, until: now + seconds * 1000 });
  else entry.count += 1;
}

function avatarImage(value: unknown, fallback = ''): string {
  if (value === undefined) return fallback;
  if (value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > AVATAR_IMAGE_MAX || !AVATAR_IMAGE_RE.test(value)) {
    throw new ApiError(400, 'That profile image is not valid.');
  }
  return value;
}

const AVATAR_FILE_RE = /^file:(f_[a-z0-9]+)$/i;

async function checkedAvatar(value: unknown, store: ReturnType<typeof makeStore>, userId: string, fallback = ''): Promise<string> {
  if (value === undefined) return fallback;
  if (value === null || value === '') return '';
  if (typeof value === 'string') {
    const match = value.match(AVATAR_FILE_RE);
    if (match) {
      const row = await store.fileFor(userId, match[1]);
      if (!row || row.type === 'folder') throw new ApiError(400, 'That profile image is gone.');
      if (!/^image\//i.test(String(row.mime || mimeForName(String(row.name || ''))))) {
        throw new ApiError(400, 'That file is not an image.');
      }
      requireWrite(row.access);
      return 'file:' + String(row.id);
    }
  }
  return avatarImage(value, fallback);
}

export function createApi(db: Db, env: Env) {
  const store = makeStore(db);
  const started = Date.now();

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();

  /* "What is X?" and "what is x" are the same question, so they share a cache
     row: case, punctuation and spacing are all noise here. */
  const cacheKey = (prefix: string, value: string) =>
    prefix + String(value).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();

  /* Lookups are cheap but not free, so each account gets a daily allowance.
     A cached answer never reaches this: it is checked before the count. */
  async function spendWeb(ctx: Ctx) {
    const day = nowIso().slice(0, 10);
    const used = await store.bumpDaily(`web:${ctx.user.id}:${day}`);
    if (used > env.webDaily) {
      throw new ApiError(429, 'The assistant has looked things up as much as it can today. Try again tomorrow.');
    }
  }

  function mimeOf(row: any): string {
    return String(row.mime || mimeForName(String(row.name || '')) || 'application/octet-stream');
  }

  async function remoteContent(row: any): Promise<string> {
    /* A row that says its body is elsewhere is only readable if there is a
       somewhere. With no bucket the bytes never crossed over, so say that in
       the words the page already understands instead of a 500 about bindings. */
    if (!blobReady(env)) throw new ApiError(404, 'That file is no longer in storage.');
    const got = await getBlob(env, String(row.remote_id || ''));
    const mime = String(got.mime || mimeOf(row));
    if (isBinaryMime(mime)) return 'data:' + mime + ';base64,' + got.base64;
    const bytes = dataUrlParts('data:' + mime + ';base64,' + got.base64);
    return bytes ? new TextDecoder().decode(bytes.bytes) : '';
  }

  /* A row keeps the index; the body is in R2. Anything that needs to read the
     text (a form, a chat's name, an old chat's message list) comes through
     here, so no handler has to know which store it is looking at. */
  async function contentOf(row: any): Promise<string> {
    if (!row) return '';
    if (row.content) return String(row.content);
    if (isRemote(row.storage) && row.remote_id) {
      try { return await remoteContent(row); } catch { return ''; }
    }
    return '';
  }

  function base64Of(content: string): string {
    const parts = dataUrlParts(content);
    return parts ? bytesToBase64(parts.bytes) : bytesToBase64(new TextEncoder().encode(String(content || '')));
  }

  /* Where a body goes: an R2 object when there is a bucket, the row itself when
     there is not. Both are always available, so nothing is ever refused for
     want of a store. */
  function storageMode(): 'r2' | 'row' {
    return blobMode(env);
  }

  /* ------------------------------------------------------------- archiving */

  async function snapshot(user: UserRow): Promise<ArchiveBlob> {
    const files = await store.snapshotFiles(user.id);
    const shares = await store.snapshotShares(user.id);
    const chatMessages = await store.snapshotChatMessages(user.id);
    const passwordVault = await store.snapshotPasswordVault(user.id);
    const passwordEntries = await store.snapshotPasswordEntries(user.id);
    return {
      version: 1,
      archivedAt: nowIso(),
      user: {
        id: user.id, username: user.username, display_name: user.display_name, salt: user.salt,
        hash: user.hash, avatar_color: user.avatar_color, avatar_emoji: user.avatar_emoji,
        avatar_image: user.avatar_image || '', settings: await store.getSettings(user.id),
        created_at: user.created_at, seen_at: user.seen_at,
      },
      files: files.map(row => ({
        id: row.id, parent_id: row.parent_id, name: row.name, path: row.path, type: row.type,
        app: row.app, content: row.content, size: row.size, rev: row.rev,
        storage: row.storage, remote_id: row.remote_id, mime: row.mime,
        created_at: row.created_at, updated_at: row.updated_at,
      })),
      shares: shares.map(row => ({
        id: row.id, file_id: row.file_id, owner_id: row.owner_id, target_user_id: row.target_user_id,
        mode: row.mode, token: row.token, revoked: row.revoked, created_at: row.created_at,
      })),
      chatMessages: chatMessages.map(row => ({
        id: row.id, file_id: row.file_id, client_id: row.client_id,
        author_id: row.author_id, author_name: row.author_name, author_username: row.author_username,
        avatar_color: row.avatar_color, avatar_emoji: row.avatar_emoji,
        avatar_image: row.avatar_image || null, kind: row.kind,
        text: row.text, file: row.file, reply_to: row.reply_to, created_at: row.created_at,
      })),
      passwordVault: passwordVault ? {
        user_id: passwordVault.user_id, salt: passwordVault.salt,
        iterations: passwordVault.iterations, iv: passwordVault.iv,
        wrapped_key: passwordVault.wrapped_key,
        created_at: passwordVault.created_at, updated_at: passwordVault.updated_at,
      } : null,
      passwordEntries: passwordEntries.map(row => ({
        id: row.id, user_id: row.user_id, origin: row.origin, iv: row.iv, cipher: row.cipher,
        created_at: row.created_at, updated_at: row.updated_at,
      })),
    };
  }

  async function archiveAccount(user: UserRow): Promise<void> {
    const blob = await snapshot(user);
    await archivePut(env, store, blob);
    await store.deleteUser(user.id);
  }

  async function restoreAccount(username: string): Promise<UserRow | null> {
    let blob: ArchiveBlob | null = null;
    try { blob = await archiveGet(env, store, username); } catch { return null; }
    if (!blob || !blob.user) return null;
    const person = blob.user as Record<string, any>;
    if (String(person.username) !== username) return null;
    await store.createUser({
      id: String(person.id), username: String(person.username),
      displayName: String(person.display_name || ''), salt: String(person.salt), hash: String(person.hash),
      color: String(person.avatar_color || '#6b8afd'), emoji: String(person.avatar_emoji || '?'),
      image: String(person.avatar_image || ''), createdAt: String(person.created_at || nowIso()),
    });
    await store.updateUser(String(person.id), { settings: normaliseSettings(person.settings) });
    for (const file of blob.files || []) {
      try {
        await store.insertFile({
          id: String(file.id), owner_id: String(person.id),
          parent_id: file.parent_id == null ? null : String(file.parent_id),
          name: String(file.name), path: String(file.path), type: String(file.type || 'file'),
          app: String(file.app || ''), content: String(file.content || ''),
          size: Number(file.size || 0), rev: Number(file.rev || 1),
          storage: String(file.storage || 'supabase'), remote_id: file.remote_id == null ? null : String(file.remote_id),
          mime: String(file.mime || ''),
          created_at: String(file.created_at || nowIso()), updated_at: String(file.updated_at || nowIso()),
        });
      } catch { /* a file that cannot come back is better than a failed restore */ }
    }
    for (const share of blob.shares || []) {
      try {
        await store.insertShareRow(share);
      } catch { /* the file it pointed at may be gone */ }
    }
    for (const message of blob.chatMessages || []) {
      try {
        await store.insertChatMessageRow(message);
      } catch { /* the chat file may be gone */ }
    }
    if (blob.passwordVault) {
      try {
        await store.insertPasswordVaultRow({ ...blob.passwordVault, user_id: String(person.id) });
      } catch { /* a vault that cannot come back must not fail the restore */ }
    }
    for (const entry of blob.passwordEntries || []) {
      try {
        await store.insertPasswordEntryRow({ ...entry, user_id: String(person.id) });
      } catch { /* the vault may be gone */ }
    }
    return await store.userById(String(person.id));
  }

  /* Runs at most hourly, from `health`, which the site calls on every load. */
  async function sweep(): Promise<number> {
    if (!archiveReady(env)) return 0;
    const last = await store.metaGet('archiveSweep');
    const at = last && typeof last === 'object' ? Number((last as any).at || 0) : 0;
    if (Date.now() - at < SWEEP_EVERY_MS) return 0;
    await store.metaSet('archiveSweep', { at: Date.now() });
    const idle = await store.idleUsers(env.archiveAfterDays, SWEEP_BATCH);
    let moved = 0;
    for (const user of idle) {
      try { await archiveAccount(user); moved += 1; } catch { /* the next sweep tries again */ }
    }
    return moved;
  }

  /* ---------------------------------------------------------------- helpers */

  async function ctxFor(token: string): Promise<Ctx> {
    if (!token) throw new ApiError(401, 'Sign in first.');
    const session = await store.sessionUser(token);
    if (!session) throw new ApiError(401, 'Your session has ended. Sign in again.');
    const user = await store.userById(session.user_id);
    if (!user) throw new ApiError(401, 'Your session has ended. Sign in again.');
    await store.touchSession(session.session_id);
    return { user, session, token };
  }

  async function requireAdmin(ctx: Ctx) {
    if (!(await store.isAdmin(ctx.user.id))) throw new ApiError(403, 'Admins only.');
  }

  function popupOut(row: any) {
    return {
      id: String(row.id),
      title: String(row.title || ''),
      body: String(row.body || ''),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : '',
    };
  }

  function adminUserOut(row: any) {
    return {
      user: publicUser({
        id: row.id, username: row.username, display_name: row.display_name,
        avatar_color: row.avatar_color, avatar_emoji: row.avatar_emoji,
        avatar_image: row.avatar_image, created_at: row.created_at,
      }),
      fileCount: Number(row.file_count || 0),
      chatCount: Number(row.chat_count || 0),
      lastSeen: row.last_seen ? new Date(row.last_seen).toISOString() : '',
    };
  }

  function desktopOut(row: any) {
    row = row || {};
    return {
      id: String(row.id || ''),
      name: String(row.name || 'Yoph Desktop'),
      platform: String(row.platform || ''),
      access: String(row.access || 'ask'),
      online: Boolean(row.online),
      lastSeen: row.last_seen ? new Date(row.last_seen).toISOString() : '',
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
    };
  }

  async function aiMessages(row: any): Promise<any[]> {
    let parsed: any = {};
    try { parsed = JSON.parse(await contentOf(row)); } catch { parsed = {}; }
    return Array.isArray(parsed.messages) ? parsed.messages : [];
  }

  function mode(value: unknown): string {
    const text = String(value || 'view');
    return MODES.includes(text) ? text : 'view';
  }

  function cleanName(value: unknown, fallback: string): string {
    const name = String(value || '').trim() || fallback;
    if (/[\\/]/.test(name) || name.startsWith('.') || name.length > 120) {
      throw new ApiError(400, 'That name cannot be used.');
    }
    return name;
  }

  async function ownerForParent(user: UserRow, parentId: string | null) {
    if (!parentId) return { ownerId: user.id, parent: null as any };
    const parent = await store.fileFor(user.id, parentId);
    if (!parent) throw new ApiError(404, 'That folder is gone.');
    if (parent.type !== 'folder') throw new ApiError(400, 'That is not a folder.');
    requireWrite(parent.access);
    return { ownerId: String(parent.owner_id), parent };
  }

  async function saveOne(user: UserRow, item: any) {
    const content = item && item.content == null ? '' : String(item.content);
    const info = contentInfo(content, String((item && item.mime) || ''));
    const size = info.size;
    if (size > LIMITS.fileBytes) return { id: (item && item.id) || null, error: 'That file is over 15 MB.' };

    /* The body goes to R2 first, then the row is updated to point at it. If
       the put fails the row is untouched, so a half-written file cannot exist. */
    async function storeContent(row: any, name: string, rev: number, path: string) {
      const mime = String((item && item.mime) || info.mime || mimeOf({ name }) || 'application/octet-stream');
      const total = await store.totalBytes(String(row.owner_id), String(row.id));
      if (total + size > LIMITS.totalAccountBytes) {
        return { id: row.id, error: 'Your account is full (400 MB). Delete something to make room.' };
      }
      if (storageMode() === 'row') {
        await store.updateFileRow(String(row.id), {
          content, size, rev, storage: 'supabase', remote_id: null, mime,
        });
        return { id: row.id, rev, path, storage: wireStorage('supabase'), updatedAt: nowIso() };
      }
      const put = await putBlob(env, String(row.owner_id), String(row.id), {
        name, mime, base64: base64Of(content),
      });
      if (!put.id) return { id: row.id, error: 'That file could not be stored.' };
      await store.updateFileRow(String(row.id), {
        content: '', size, rev, storage: 'r2', remote_id: put.id, mime,
      });
      return { id: row.id, rev, path, storage: wireStorage('r2'), updatedAt: nowIso() };
    }

    if (item && item.id) {
      const existing = await store.fileFor(user.id, String(item.id));
      if (!existing) return { id: String(item.id), error: 'That file is gone.' };
      requireWrite(existing.access);
      if (item.baseRev != null && Number(item.baseRev) !== Number(existing.rev)) {
        return { id: existing.id, conflict: { rev: Number(existing.rev) } };
      }
      return await storeContent(existing, String(existing.name), Number(existing.rev) + 1, String(existing.path));
    }

    /* A folder can be someone else's while the file you drop in it is yours:
       what you write belongs to you, even inside a folder shared with you.
       That way the folder's owner deleting it cannot take your work, and the
       bytes come out of your own space. */
    const { parent } = await ownerForParent(user, item && item.parentId ? String(item.parentId) : null);
    const ownerId = user.id;
    const name = cleanName(item && item.name, 'Untitled');
    const dir = parent ? String(parent.path) : '/';
    const path = joinPath(dir, name);
    const twin = await store.fileAt(ownerId, ownerId, path);
    if (twin) {
      /* The same path already exists: write into that row instead of failing
         on the unique index, so a client that lost its ids catches up. */
      return await storeContent(twin, String(twin.name || name), Number(twin.rev) + 1, path);
    }
    const id = newId('f');
    const mime = String((item && item.mime) || info.mime || mimeForName(name) || 'application/octet-stream');
    const total = await store.totalBytes(ownerId);
    if (total + size > LIMITS.totalAccountBytes) {
      return { id: null, error: 'Your account is full (400 MB). Delete something to make room.' };
    }
    if (storageMode() === 'row') {
      await store.insertFile({
        id, owner_id: ownerId, parent_id: parent ? String(parent.id) : null, name, path,
        type: 'file', app: String((item && item.app) || ''), content, size, rev: 1,
        storage: 'supabase', remote_id: null, mime,
        created_at: nowIso(), updated_at: nowIso(),
      });
      return { id, rev: 1, path, storage: wireStorage('supabase'), updatedAt: nowIso() };
    }
    const put = await putBlob(env, ownerId, id, { name, mime, base64: base64Of(content) });
    if (!put.id) return { id: null, error: 'That file could not be stored.' };
    await store.insertFile({
      id, owner_id: ownerId, parent_id: parent ? String(parent.id) : null, name, path,
      type: 'file', app: String((item && item.app) || ''), content: '', size, rev: 1,
      storage: 'r2', remote_id: put.id, mime,
      created_at: nowIso(), updated_at: nowIso(),
    });
    return { id, rev: 1, path, storage: wireStorage('r2'), updatedAt: nowIso() };
  }

  /* ------------------------------------------------------------------ forms */
  async function formFromRow(row: any) {
    let raw: any = {};
    try { raw = JSON.parse(await contentOf(row)); } catch { raw = {}; }
    if (!raw || typeof raw !== 'object') raw = {};
    const questions = Array.isArray(raw.questions) ? raw.questions.slice(0, 100).map((item: any, index: number) => {
      const type = item && item.type === 'text' ? 'text' : 'choice';
      const options = type === 'choice' && Array.isArray(item && item.options)
        ? item.options.map((option: unknown) => String(option || '').trim().slice(0, 160)).filter(Boolean).slice(0, 30)
        : [];
      return {
        id: String(item && item.id || 'q' + (index + 1)).slice(0, 40),
        type,
        label: String(item && item.label || 'Question ' + (index + 1)).slice(0, 300),
        required: Boolean(item && item.required),
        multiple: type === 'choice' && Boolean(item && item.multiple),
        options,
        placeholder: String(item && item.placeholder || '').slice(0, 200),
        multiline: Boolean(item && item.multiline),
      };
    }) : [];
    const responses = Array.isArray(raw.responses) ? raw.responses.slice(-5000).map((item: any) => {
      const answers: Record<string, string | string[]> = {};
      const source = item && item.answers && typeof item.answers === 'object' ? item.answers : {};
      for (const [key, value] of Object.entries(source)) {
        if (Array.isArray(value)) answers[String(key)] = value.map(entry => String(entry || '').slice(0, 500)).filter(Boolean).slice(0, 30);
        else answers[String(key)] = String(value == null ? '' : value).slice(0, 5000);
      }
      const person = item && item.user && typeof item.user === 'object' ? item.user : null;
      return {
        id: String(item && item.id || newId('r')).slice(0, 40),
        at: String(item && item.at || nowIso()),
        user: person && person.username ? {
          id: String(person.id || ''), username: String(person.username || '').slice(0, 24),
          displayName: String(person.displayName || person.username || '').slice(0, 40),
          avatar: person.avatar && typeof person.avatar === 'object' ? {
            color: String(person.avatar.color || '#dd7e6b').slice(0, 20),
            emoji: String(person.avatar.emoji || '?').slice(0, 4),
          } : undefined,
        } : null,
        answers,
      };
    }) : [];
    return {
      app: FORM_APP,
      version: 1,
      id: String(raw.id || row.id),
      title: String(raw.title || row.name || 'Untitled form').replace(/\.yophform$/i, '').slice(0, 120),
      description: String(raw.description || '').slice(0, 2000),
      accepting: raw.accepting !== false,
      questions,
      responses,
      createdAt: Number(raw.createdAt) || Date.parse(row.created_at) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.parse(row.updated_at) || Date.now(),
    };
  }

  function publicForm(form: any) {
    return {
      title: form.title,
      description: form.description,
      accepting: form.accepting,
      questions: form.questions,
      updatedAt: form.updatedAt,
    };
  }

  function cleanAnswers(form: any, source: any) {
    if (!form.accepting) throw new ApiError(403, 'This form is no longer accepting responses.');
    const answers: Record<string, string | string[]> = {};
    for (const question of form.questions) {
      const raw = source && typeof source === 'object' ? source[question.id] : undefined;
      if (question.type === 'text') {
        const text = String(raw == null ? '' : raw).trim().slice(0, 5000);
        if (question.required && !text) throw new ApiError(400, 'Please answer “' + question.label + '”.');
        if (text) answers[question.id] = text;
        continue;
      }
      const values = (Array.isArray(raw) ? raw : [raw])
        .map(value => String(value == null ? '' : value).trim())
        .filter(Boolean);
      const unique = [...new Set(values)];
      const chosen = question.multiple ? unique : unique.slice(0, 1);
      if (question.required && !chosen.length) throw new ApiError(400, 'Please answer “' + question.label + '”.');
      if (chosen.some(value => !question.options.includes(value))) {
        throw new ApiError(400, 'One answer to “' + question.label + '” is not an option.');
      }
      if (chosen.length) answers[question.id] = question.multiple ? chosen : chosen[0];
    }
    return answers;
  }

  async function formRowForLink(token: string) {
    const link = await store.formLinkByToken(token);
    if (!link) throw new ApiError(404, 'That form link is no longer active.');
    const row = await store.fileById(String(link.file_id));
    if (!row || String(row.app || '') !== FORM_APP) throw new ApiError(404, 'That form is gone.');
    return { link, row };
  }

  async function formRowForUser(user: UserRow, payload: any) {
    const row = payload.fileId
      ? await store.fileFor(user.id, String(payload.fileId))
      : await store.fileForPath(user.id, String(payload.path || ''));
    if (!row) throw new ApiError(404, 'That form is gone.');
    if (String(row.app || '') !== FORM_APP) throw new ApiError(400, 'That file is not a form.');
    return row;
  }

  /* ------------------------------------------------------------------ chats */

  async function chatMeta(row: any) {
    let parsed: any = {};
    try { parsed = JSON.parse(await contentOf(row)); } catch { parsed = {}; }
    const icon = parsed.icon && typeof parsed.icon === 'object' ? parsed.icon : {};
    return {
      id: String(parsed.id || row.id),
      fileId: String(row.id),
      path: String(row.path || ''),
      name: String(parsed.name || row.name || 'Group chat').slice(0, 80),
      icon: {
        color: /^#[0-9a-f]{6}$/i.test(String(icon.color || '')) ? String(icon.color) : '#dd7e6b',
        emoji: String(icon.emoji || 'G').slice(0, 4),
        image: String(icon.image || ''),
      },
      background: /^#[0-9a-f]{6}$/i.test(String(parsed.background || '')) ? String(parsed.background) : '',
      adminId: String(parsed.adminId || row.owner_id || ''),
      adminName: String(parsed.adminName || row.owner_name || 'Admin').slice(0, 60),
      createdAt: Number(parsed.createdAt) || Date.parse(row.created_at) || Date.now(),
      updatedAt: Number(parsed.updatedAt) || Date.parse(row.updated_at) || Date.now(),
      access: String(row.access || 'owner'),
      owner: row.owner_username === undefined ? undefined : publicUser({
        id: row.owner_id, username: row.owner_username, display_name: row.owner_name,
        avatar_color: row.owner_color, avatar_emoji: row.owner_emoji,
        avatar_image: row.owner_image, created_at: row.owner_created,
      }),
    };
  }

  function jsonField(value: unknown): any {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function chatMessageOut(row: ChatMessageRow) {
    return {
      id: String(row.id),
      clientId: String(row.client_id || ''),
      seq: Number(row.seq),
      at: Date.parse(row.created_at) || Date.now(),
      authorId: String(row.author_id || ''),
      authorName: String(row.author_name || 'Someone'),
      authorUsername: String(row.author_username || ''),
      avatar: row.avatar_color || row.avatar_emoji || row.avatar_image
        ? { color: row.avatar_color || '', emoji: row.avatar_emoji || '', image: row.avatar_image || '' }
        : null,
      kind: row.kind,
      text: String(row.text || ''),
      file: jsonField(row.file),
      replyTo: String(row.reply_to || ''),
    };
  }

  function lastMessageOut(row: any) {
    if (!row.last_id) return null;
    return {
      id: String(row.last_id),
      seq: Number(row.last_seq),
      at: Date.parse(row.last_at) || Date.now(),
      authorId: String(row.last_author_id || ''),
      authorName: String(row.last_author_name || 'Someone'),
      kind: String(row.last_kind || 'text'),
      text: String(row.last_text || ''),
      file: jsonField(row.last_file),
    };
  }

  async function chatFor(userId: string, fileId: unknown) {
    const row = await store.fileFor(userId, String(fileId || ''));
    const path = String(row && row.path || '');
    if (!row || path.startsWith('/chats/') || (row.app !== 'yoph-chats' && !path.startsWith('/data/chats/'))) {
      throw new ApiError(404, 'That chat is no longer here.');
    }
    return row;
  }

  /* Older clients wrote the whole conversation into the chat file. Move that
     list into chat_messages once, then leave only the metadata in the file. */
  async function ensureChatMessages(row: any) {
    if (await store.chatMessageCount(row.id)) return;
    let parsed: any;
    try { parsed = JSON.parse(await contentOf(row)); } catch { return; }
    if (!parsed || !Array.isArray(parsed.messages) || !parsed.messages.length) return;
    for (const item of parsed.messages.slice(-500)) {
      if (!item || typeof item !== 'object') continue;
      const at = Number(item.at);
      await store.insertChatMessage({
        id: String(item.id || newId('m')),
        file_id: String(row.id),
        author_id: String(item.authorId || ''),
        author_name: String(item.authorName || 'Someone').slice(0, 60),
        author_username: String(item.authorUsername || '').slice(0, 24),
        avatar_color: item.avatar && item.avatar.color ? String(item.avatar.color) : null,
        avatar_emoji: item.avatar && item.avatar.emoji ? String(item.avatar.emoji) : null,
        avatar_image: item.avatar && item.avatar.image ? String(item.avatar.image) : null,
        kind: item.kind === 'file' || item.kind === 'image' || item.kind === 'system' || item.kind === 'ai' ? item.kind : 'text',
        text: String(item.text || '').slice(0, 4000),
        file: item.file && typeof item.file === 'object' ? item.file : null,
        created_at: Number.isFinite(at) && at > 0 ? new Date(at).toISOString() : nowIso(),
      });
    }
    const compact = {
      app: 'yoph-chats', version: 2, id: parsed.id || row.id,
      name: parsed.name || row.name || 'Group chat',
      icon: parsed.icon || {}, adminId: parsed.adminId || '',
      adminName: parsed.adminName || '', createdAt: parsed.createdAt || 0,
      updatedAt: parsed.updatedAt || 0, messages: [],
    };
    await store.setFileContent(row.id, JSON.stringify(compact, null, 2));
  }

  async function addChatMessage(row: any, user: UserRow, payload: any, kind: string) {
    const author = kind === 'system'
      ? { id: '', name: 'System', username: '', color: null, emoji: null }
      : kind === 'ai'
        ? { id: 'ai', name: 'Yoph AI', username: 'yophai', color: '#dd7e6b', emoji: '✦' }
        : { id: user.id, name: user.display_name || user.username, username: user.username,
            color: user.avatar_color, emoji: user.avatar_emoji, image: user.avatar_image || null };
    const text = String(payload.text || '').slice(0, 4000);
    const file = payload.file && typeof payload.file === 'object' ? {
      name: String(payload.file.name || 'Shared file').slice(0, 120),
      token: String(payload.file.token || '').slice(0, 200),
      mode: payload.file.mode === 'edit' ? 'edit' : 'view',
      path: String(payload.file.path || '').slice(0, 300),
      fileId: String(payload.file.fileId || '').slice(0, 80),
      mime: String(payload.file.mime || '').slice(0, 120),
      size: Number(payload.file.size || 0),
      image: Boolean(payload.file.image),
    } : null;
    if (!text && !file) throw new ApiError(400, 'A message needs some text or a file.');
    if (kind === 'file' && (!file || !file.token)) throw new ApiError(400, 'That file has no share link. Share it again.');
    if (kind === 'image') {
      if (!file || !file.fileId) throw new ApiError(400, 'That image is still saving. Try again.');
      const image = await store.fileFor(user.id, file.fileId);
      if (!image || !/^image\//i.test(String(image.mime || mimeForName(String(image.name || ''))))) {
        throw new ApiError(400, 'That file is not an image.');
      }
      file.name = String(image.name);
      file.path = String(image.path);
      file.mime = String(image.mime || mimeForName(String(image.name)) || 'image/webp');
      file.size = Number(image.size || 0);
      file.image = true;
    }
    const clientId = String(payload.clientId || '').slice(0, 80) || null;
    const saved = await store.insertChatMessage({
      id: newId('m'), file_id: String(row.id), client_id: clientId,
      author_id: author.id, author_name: author.name, author_username: author.username,
      avatar_color: author.color, avatar_emoji: author.emoji, avatar_image: author.image,
      kind, text, file, reply_to: String(payload.replyTo || '').slice(0, 80) || null,
    });
    await store.touchFile(row.id);
    if (!saved) throw new ApiError(500, 'That message could not be saved.');
    return saved;
  }

  /* ---------------------------------------------------------------- actions */

  const publicRoutes: Record<string, (payload: any, token?: string) => Promise<unknown>> = {
    async health() {
      /* The sweep can move two accounts and takes seconds. A page's first
         request must not wait for it: start it, answer now, and let the
         runtime finish it after the reply. */
      const swept = sweep().catch(() => 0);
      const runtime = (globalThis as any).EdgeRuntime;
      if (runtime && typeof runtime.waitUntil === 'function') runtime.waitUntil(swept);
      /* The outage flag rides along, so a page learns the state from the call
         it already makes instead of asking twice. */
      const status = await store.serviceStatus().catch(() => null);
      const until = status && status.until ? new Date(status.until).toISOString() : '';
      return {
        ok: true, service: 'yoph-cloud', backend: 'cloudflare', time: nowIso(),
        ms: Date.now() - started,
        offline: Boolean(status && status.offline) && (!until || Date.parse(until) > Date.now()),
        message: String(status && status.message || ''),
        until,
        limits: {
          fileBytes: LIMITS.fileBytes, accountBytes: LIMITS.accountBytes,
          totalAccountBytes: LIMITS.totalAccountBytes, driveThreshold: LIMITS.driveThreshold,
          drive: blobReady(env),
        },
      };
    },

    async 'status.get'() {
      const row = await store.serviceStatus();
      const until = row && row.until ? new Date(row.until).toISOString() : '';
      const offline = Boolean(row && row.offline) && (!until || Date.parse(until) > Date.now());
      return {
        offline,
        message: String(row && row.message || ''),
        until,
        serverTime: nowIso(),
      };
    },

    async 'auth.register'(payload) {
      limit('register:' + String(payload.username || ''), 8, 60);
      const username = str(payload.username, 'Username', 24).toLowerCase();
      if (!USERNAME_RE.test(username)) {
        throw new ApiError(400, 'Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores.');
      }
      if (usernameIsReserved(username)) throw new ApiError(409, 'That username is reserved for Yoph AI.');
      const password = typeof payload.password === 'string' ? payload.password : '';
      const deleted = await store.deletedAccount(username);
      if (deleted) {
        throw new ApiError(403, String(deleted.message || 'That account was deleted by an admin.'));
      }
      if (password.length < 8) throw new ApiError(400, 'Passwords need at least 8 characters.');
      if (await store.userByUsername(username)) throw new ApiError(409, 'That username is taken.');
      const displayName = String(payload.displayName || '').trim().slice(0, 40) || username;
      const made = await hashPassword(password);
      const id = newId('u');
      /* The icon is a random colour and the first letter of the name; it can be
         changed later in Settings. */
      await store.createUser({
        id, username, displayName, salt: made.salt, hash: made.hash,
        color: pickColor(), emoji: letterFor(displayName),
      });
      const token = await store.createSession(id, String(payload.device || 'browser'));
      return { token, user: publicUser(await store.userById(id)), admin: await store.isAdmin(id) };
    },

    async 'auth.login'(payload) {
      const username = str(payload.username, 'Username', 24).toLowerCase();
      limit('login:' + username, 10, 60);
      const deleted = await store.deletedAccount(username);
      if (deleted) {
        throw new ApiError(403, String(deleted.message || 'That account was deleted by an admin.'));
      }
      let user = await store.userByUsername(username);
      if (!user) {
        /* Not in the live store: it may be waiting in the archive. */
        user = await restoreAccount(username);
      }
      if (!user) throw new ApiError(401, 'That username and password do not match.');
      const password = typeof payload.password === 'string' ? payload.password : '';
      if (!(await verifyPassword(password, user.salt, user.hash))) {
        throw new ApiError(401, 'That username and password do not match.');
      }
      const token = await store.createSession(user.id, String(payload.device || 'browser'));
      return { token, user: publicUser(user), admin: await store.isAdmin(user.id) };
    },

    async 'shares.peek'(payload) {
      const token = str(payload.token, 'Token', 200);
      const share = await store.shareByToken(token);
      if (!share) throw new ApiError(404, 'That link is no longer active.');
      return {
        file: { name: String(share.file_name), type: String(share.file_type), path: String(share.file_path) },
        mode: String(share.mode),
        owner: publicUser({
          id: share.owner_id, username: share.username, display_name: share.display_name,
          avatar_color: share.avatar_color, avatar_emoji: share.avatar_emoji,
          avatar_image: share.avatar_image, created_at: share.created_at,
        }),
      };
    },

    /* A completion link returns the form, never its responses. */
    async 'forms.public'(payload) {
      const token = str(payload.token, 'Token', 200);
      const { row } = await formRowForLink(token);
      const form = await formFromRow(row);
      const owner = await store.userById(String(row.owner_id));
      return { form: publicForm(form), owner: publicUser(owner) };
    },

    async 'forms.submit'(payload, token) {
      const formToken = str(payload.token, 'Token', 200);
      limit('form:' + formToken, 60, 60);
      const { row } = await formRowForLink(formToken);
      const form = await formFromRow(row);
      const answers = cleanAnswers(form, payload.answers);
      let person = null;
      if (token) {
        try { person = publicUser((await ctxFor(token)).user); } catch { person = null; }
      }
      const response = { id: newId('r'), at: nowIso(), user: person, answers };
      form.responses.push(response);
      form.updatedAt = Date.now();
      const content = JSON.stringify(form);
      const size = byteLength(content);
      if (size > LIMITS.fileBytes) throw new ApiError(413, 'This form is full. Ask the owner to start a new one.');
      const used = await store.accountBytes(String(row.owner_id), String(row.id));
      if (used + size > LIMITS.accountBytes) throw new ApiError(413, 'The owner’s account is full (400 MB), so this response could not be saved.');
      await store.updateContent(String(row.id), content, size, Number(row.rev) + 1);
      return { ok: true, at: response.at };
    },
  };

  const protectedRoutes: Record<string, (payload: any, ctx: Ctx) => Promise<unknown>> = {
    async 'auth.session'(payload, ctx) {
      return { user: publicUser(ctx.user), admin: await store.isAdmin(ctx.user.id), serverTime: nowIso() };
    },

    async 'auth.logout'(payload, ctx) {
      await store.deleteSession(ctx.token);
      return { ok: true };
    },

    async 'account.update'(payload, ctx) {
      const patch: Record<string, unknown> = {};
      if (typeof payload.displayName === 'string') {
        const name = payload.displayName.trim().slice(0, 40);
        if (!name) throw new ApiError(400, 'Your display name cannot be empty.');
        patch.display_name = name;
        if (!ctx.user.avatar_emoji || ctx.user.avatar_emoji === '?') patch.avatar_emoji = letterFor(name);
      }
      if (typeof payload.avatarColor === 'string' && /^#[0-9a-f]{6}$/i.test(payload.avatarColor)) {
        patch.avatar_color = payload.avatarColor.toLowerCase();
      }
      if (typeof payload.avatarEmoji === 'string') {
        patch.avatar_emoji = payload.avatarEmoji.trim().slice(0, 4) || letterFor(ctx.user.display_name);
      }
      if (payload.avatarImage !== undefined) {
        patch.avatar_image = await checkedAvatar(payload.avatarImage, store, ctx.user.id);
      }
      await store.updateUser(ctx.user.id, patch);
      return { user: publicUser(await store.userById(ctx.user.id)) };
    },

    async 'account.credentials'(payload, ctx) {
      limit('credentials:' + ctx.user.id, 10, 60);
      const current = typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
      if (!(await verifyPassword(current, ctx.user.salt, ctx.user.hash))) {
        throw new ApiError(403, 'That password is not right.');
      }
      const patch: Record<string, unknown> = {};
      if (typeof payload.username === 'string' && payload.username.trim().toLowerCase() !== ctx.user.username) {
        const username = payload.username.trim().toLowerCase();
        if (!USERNAME_RE.test(username)) throw new ApiError(400, 'That username cannot be used.');
        if (usernameIsReserved(username)) throw new ApiError(409, 'That username is reserved for Yoph AI.');
        if (await store.userByUsername(username)) throw new ApiError(409, 'That username is taken.');
        patch.username = username;
      }
      if (typeof payload.password === 'string' && payload.password) {
        if (payload.password.length < 8) throw new ApiError(400, 'Passwords need at least 8 characters.');
        const made = await hashPassword(payload.password);
        patch.salt = made.salt;
        patch.hash = made.hash;
      }
      if (!Object.keys(patch).length) throw new ApiError(400, 'Nothing to change.');
      await store.updateUser(ctx.user.id, patch);
      if (patch.hash) await store.deleteOtherSessions(ctx.user.id, ctx.token);
      return { user: publicUser(await store.userById(ctx.user.id)) };
    },

    async 'account.delete'(payload, ctx) {
      const password = typeof payload.password === 'string' ? payload.password : '';
      if (!(await verifyPassword(password, ctx.user.salt, ctx.user.hash))) {
        throw new ApiError(403, 'That password is not right.');
      }
      /* Gone means gone: drop any archived copy as well. */
      try { await archiveDelete(env, store, ctx.user.username); } catch { /* nothing archived */ }
      for (const row of await store.ownedRemoteFiles(ctx.user.id)) {
        await deleteBlob(env, String(row.remote_id || ''));
      }
      await store.deleteUser(ctx.user.id);
      return { ok: true };
    },

    async 'settings.get'(payload, ctx) {
      const settings = await store.getSettings(ctx.user.id);
      /* One read repairs a row that an older build bloated: the reply is
         already clean, and the stored copy follows so the next request does
         not carry the old shape. */
      if (JSON.stringify(settings).length < 4096) {
        const raw = await store.rawSettingsSize(ctx.user.id);
        if (raw > 4096) await store.setSettings(ctx.user.id, settings);
      }
      return { settings };
    },

    async 'settings.set'(payload, ctx) {
      const incoming = payload.settings;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        throw new ApiError(400, 'No settings were sent.');
      }
      const merged = Object.assign({}, await store.getSettings(ctx.user.id), incoming);
      const settings = await store.setSettings(ctx.user.id, merged);
      return { settings };
    },

    /* ------------------------------------------------------------ passwords */
    /* The server never sees a plaintext password. It keeps the salt and the
       wrapped vault key the client needs to unlock, and the encrypted entries
       themselves; every read is scoped to the signed-in account. */
    async 'passwords.get'(payload, ctx) {
      const row = await store.getPasswordVault(ctx.user.id);
      if (!row) return { vault: null };
      return {
        vault: {
          salt: String(row.salt || ''),
          iterations: Number(row.iterations) || 0,
          iv: String(row.iv || ''),
          wrappedKey: String(row.wrapped_key || ''),
          updatedAt: String(row.updated_at || ''),
        },
      };
    },

    async 'passwords.saveVault'(payload, ctx) {
      const existing = await store.getPasswordVault(ctx.user.id);
      if (existing && payload.replace !== true) {
        throw new ApiError(409, 'A password vault already exists for this account.');
      }
      const vault = {
        salt: base64Field(payload.salt, 'Salt', PASSWORD_SALT_MAX),
        iterations: iterationCount(payload.iterations),
        iv: base64Field(payload.iv, 'IV', PASSWORD_IV_MAX),
        wrappedKey: base64Field(payload.wrappedKey, 'Wrapped key', PASSWORD_WRAPPED_MAX),
      };
      await store.savePasswordVault(ctx.user.id, vault);
      return { ok: true };
    },

    async 'passwords.list'(payload, ctx) {
      const rows = await store.listPasswordEntries(ctx.user.id);
      return {
        entries: rows.map(row => ({
          id: String(row.id),
          origin: String(row.origin || ''),
          iv: String(row.iv || ''),
          cipher: String(row.cipher || ''),
          updatedAt: String(row.updated_at || ''),
        })),
      };
    },

    async 'passwords.save'(payload, ctx) {
      if (!(await store.getPasswordVault(ctx.user.id))) {
        throw new ApiError(409, 'Unlock your password vault first.');
      }
      const origin = passwordOrigin(payload.origin);
      if (!(await store.passwordEntryOriginExists(ctx.user.id, origin))
        && (await store.countPasswordEntries(ctx.user.id)) >= PASSWORD_ENTRY_MAX) {
        throw new ApiError(413, 'You have reached the saved-password limit. Remove one first.');
      }
      const iv = base64Field(payload.iv, 'IV', PASSWORD_IV_MAX);
      const cipher = base64Field(payload.cipher, 'Password', PASSWORD_CIPHER_MAX);
      const id = await store.savePasswordEntry(ctx.user.id, { origin, iv, cipher });
      return { entry: { id, origin } };
    },

    async 'passwords.remove'(payload, ctx) {
      const id = str(payload.id, 'Saved password', 80);
      const removed = await store.deletePasswordEntry(ctx.user.id, id);
      if (!removed) throw new ApiError(404, 'That saved password is gone.');
      return { ok: true };
    },

    async 'passwords.reset'(payload, ctx) {
      limit('reset:' + ctx.user.id, 10, 60);
      const current = typeof payload.password === 'string' ? payload.password : '';
      if (!current) throw new ApiError(400, 'Enter your account password to reset the vault.');
      if (!(await verifyPassword(current, ctx.user.salt, ctx.user.hash))) {
        throw new ApiError(403, 'That password is not right.');
      }
      await store.deletePasswordVault(ctx.user.id);
      return { ok: true };
    },

    /* --------------------------------------------------------------- popup */
    async 'popup.current'(payload, ctx) {
      const row = await store.popupForUser(ctx.user.id);
      return { popup: row ? popupOut(row) : null };
    },

    async 'popup.dismiss'(payload, ctx) {
      const id = String(payload.id || '');
      const current = await store.latestPopup();
      if (current && String(current.id) === id) await store.dismissPopup(id, ctx.user.id);
      return { ok: true };
    },

    /* --------------------------------------------------------------- admin */
    async 'admin.users'(payload, ctx) {
      await requireAdmin(ctx);
      const rows = await store.adminUsers();
      return { users: rows.map(adminUserOut) };
    },

    async 'admin.status.get'(payload, ctx) {
      await requireAdmin(ctx);
      const row = await store.serviceStatus();
      return {
        offline: Boolean(row && row.offline),
        message: String(row && row.message || ''),
        until: row && row.until ? new Date(row.until).toISOString() : '',
        updatedAt: row && row.updated_at ? new Date(row.updated_at).toISOString() : '',
        updatedBy: String(row && row.updated_by || ''),
        serverTime: nowIso(),
      };
    },

    async 'admin.status.save'(payload, ctx) {
      await requireAdmin(ctx);
      const offline = payload.offline === true;
      const message = String(payload.message || '').trim().slice(0, 1000);
      let until: string | null = null;
      if (offline) {
        const when = Date.parse(String(payload.until || ''));
        if (!Number.isFinite(when) || when <= Date.now()) {
          throw new ApiError(400, 'Choose an end time in the future.');
        }
        until = new Date(when).toISOString();
        if (!message) throw new ApiError(400, 'Write a message for the outage page.');
      }
      const row = await store.saveServiceStatus(offline, message, until, ctx.user.id);
      return {
        offline: Boolean(row && row.offline),
        message: String(row && row.message || ''),
        until: row && row.until ? new Date(row.until).toISOString() : '',
        updatedAt: row && row.updated_at ? new Date(row.updated_at).toISOString() : '',
        serverTime: nowIso(),
      };
    },

    async 'admin.account.delete'(payload, ctx) {
      await requireAdmin(ctx);
      const target = await store.userById(String(payload.userId || ''));
      if (!target) throw new ApiError(404, 'No such account.');
      if (target.id === ADMIN_USER_ID) throw new ApiError(403, 'The owner account cannot be deleted.');
      if (target.id === ctx.user.id) throw new ApiError(403, 'You cannot delete your own account here.');
      const message = String(payload.message || '').trim();
      if (message.length < 3) throw new ApiError(400, 'Write a message for the account holder.');
      if (message.length > 500) throw new ApiError(400, 'That message is too long.');
      try { await archiveDelete(env, store, target.username); } catch { /* nothing archived */ }
      for (const row of await store.ownedRemoteFiles(target.id)) {
        try { await deleteBlob(env, String(row.remote_id || '')); } catch { /* already gone */ }
      }
      await store.deleteUser(target.id);
      await store.rememberDeletedAccount(target.username, message, ctx.user.id);
      return { ok: true, username: target.username };
    },

    async 'admin.files'(payload, ctx) {
      await requireAdmin(ctx);
      const target = await store.userById(String(payload.userId || ''));
      if (!target) throw new ApiError(404, 'No such account.');
      const rows = await store.adminFiles(target.id);
      return { user: publicUser(target), files: rows.map(fileMeta) };
    },

    async 'admin.file'(payload, ctx) {
      await requireAdmin(ctx);
      const row = await store.adminFile(String(payload.fileId || ''));
      if (!row) throw new ApiError(404, 'That file is gone.');
      const content = isRemote(row.storage)
        ? await remoteContent(row)
        : String(row.content || '');
      return { file: fileMeta(row), content };
    },

    async 'admin.chats'(payload, ctx) {
      await requireAdmin(ctx);
      const target = await store.userById(String(payload.userId || ''));
      if (!target) throw new ApiError(404, 'No such account.');
      const rows = await store.adminChats(target.id);
      const chats = await Promise.all(rows.map(async row => {
        const path = String(row.path || '');
        const ai = row.app === 'yoph-ai' || path.startsWith('/chats/');
        return Object.assign(fileMeta(row), {
          format: ai ? 'ai' : 'group',
          messageCount: ai ? (await aiMessages(row)).length : Number(row.message_count || 0),
        });
      }));
      return { user: publicUser(target), chats };
    },

    async 'admin.chat'(payload, ctx) {
      await requireAdmin(ctx);
      const row = await store.adminFile(String(payload.fileId || ''));
      if (!row) throw new ApiError(404, 'That chat is gone.');
      const path = String(row.path || '');
      if (row.app === 'yoph-ai' || path.startsWith('/chats/')) {
        const messages = (await aiMessages(row)).map((item, index) => ({
          id: String(item.id || 'ai-' + index),
          at: 0,
          authorName: item.role === 'user' ? String(item.sender || row.owner_name || 'Owner') : item.role === 'error' ? 'Error' : 'Yoph AI',
          authorUsername: item.role === 'user' ? String(row.owner_username || '') : 'yophai',
          kind: item.role === 'error' ? 'system' : 'text',
          text: String(item.text || ''),
          role: String(item.role || ''),
        }));
        return { file: fileMeta(row), format: 'ai', messages };
      }
      const rows = await store.adminChatMessages(String(row.id));
      if (rows.length) {
        return { file: fileMeta(row), format: 'group', messages: rows.map(chatMessageOut) };
      }
      let legacy: any[] = [];
      try {
        const parsed = JSON.parse(await contentOf(row));
        if (Array.isArray(parsed.messages)) legacy = parsed.messages;
      } catch { legacy = []; }
      return { file: fileMeta(row), format: 'group', messages: legacy };
    },

    async 'admin.admins'(payload, ctx) {
      await requireAdmin(ctx);
      const permanent = await store.userById(ADMIN_USER_ID);
      const admins = [{
        user: permanent ? publicUser(permanent) : {
          id: ADMIN_USER_ID, username: 'yoph', displayName: 'Yoph', avatar: { color: '#6b8afd', emoji: 'Y' }, createdAt: '',
        },
        permanent: true,
        addedAt: '',
      }];
      const rows = await store.adminList();
      for (const row of rows) {
        if (String(row.user_id) === ADMIN_USER_ID) continue;
        admins.push({
          user: publicUser({
            id: row.user_id, username: row.username, display_name: row.display_name,
            avatar_color: row.avatar_color, avatar_emoji: row.avatar_emoji,
            avatar_image: row.avatar_image, created_at: row.created_at,
          }),
          permanent: false,
          addedAt: row.added_at ? new Date(row.added_at).toISOString() : '',
        });
      }
      return { admins };
    },

    async 'admin.admins.add'(payload, ctx) {
      await requireAdmin(ctx);
      let target: UserRow | null = null;
      if (payload.userId) target = await store.userById(String(payload.userId));
      else {
        const username = str(payload.username, 'Username', 24).toLowerCase();
        target = await store.userByUsername(username);
      }
      if (!target) throw new ApiError(404, 'No such account.');
      if (target.id === ADMIN_USER_ID) return { ok: true, permanent: true };
      await store.addAdmin(target.id, ctx.user.id);
      return { ok: true, user: publicUser(target) };
    },

    async 'admin.admins.remove'(payload, ctx) {
      await requireAdmin(ctx);
      const userId = String(payload.userId || '');
      if (userId === ADMIN_USER_ID) throw new ApiError(403, 'That account is always an admin.');
      await store.removeAdmin(userId);
      return { ok: true };
    },

    async 'admin.popup.get'(payload, ctx) {
      await requireAdmin(ctx);
      const row = await store.latestPopup();
      if (!row) return { popup: null, dismissed: 0 };
      return { popup: popupOut(row), dismissed: await store.popupDismissedCount(row.id) };
    },

    async 'admin.popup.save'(payload, ctx) {
      await requireAdmin(ctx);
      const title = String(payload.title || '').trim().slice(0, 120);
      if (!title) throw new ApiError(400, 'Give the popup a title.');
      const body = String(payload.body || '');
      if (body.length > 6000) throw new ApiError(400, 'The popup is too long.');
      const row = await store.savePopup(title, body, payload.newPopup === true);
      return { popup: popupOut(row) };
    },

    async 'admin.popup.delete'(payload, ctx) {
      await requireAdmin(ctx);
      await store.deletePopups();
      return { ok: true };
    },

    /* --------------------------------------------------------- desktop AI */
    async 'desktop.register'(payload, ctx) {
      const id = String(payload.deviceId || '').trim().slice(0, 80) || newId('d');
      const existing = await store.desktopDevice(ctx.user.id, id);
      const access = ['off', 'ask', 'allow'].includes(String(payload.access || ''))
        ? String(payload.access)
        : (existing && String(existing.access) || 'ask');
      const device = await store.upsertDesktopDevice({
        id,
        userId: ctx.user.id,
        name: String(payload.name || (existing && existing.name) || 'Yoph Desktop').slice(0, 80),
        platform: String(payload.platform || (existing && existing.platform) || '').slice(0, 40),
        access,
      });
      await store.pruneDesktopCommands();
      return { device: desktopOut(device) };
    },

    async 'desktop.list'(payload, ctx) {
      const rows = await store.desktopDevices(ctx.user.id);
      return { devices: rows.map(desktopOut) };
    },

    async 'desktop.access'(payload, ctx) {
      const id = String(payload.deviceId || '').trim();
      if (!id) throw new ApiError(400, 'Missing desktop id.');
      const access = String(payload.access || '');
      if (!['off', 'ask', 'allow'].includes(access)) throw new ApiError(400, 'That access setting is not valid.');
      const device = await store.setDesktopAccess(ctx.user.id, id, access);
      if (!device) throw new ApiError(404, 'That desktop is not connected.');
      return { device: desktopOut(device) };
    },

    async 'desktop.poll'(payload, ctx) {
      const id = String(payload.deviceId || '').trim();
      if (!id) throw new ApiError(400, 'Missing desktop id.');
      const device = await store.desktopDevice(ctx.user.id, id);
      if (!device) throw new ApiError(404, 'That desktop is not connected.');
      await store.touchDesktopDevice(ctx.user.id, id);
      if (String(device.access) === 'off') return { commands: [], access: 'off' };
      const commands = await store.pendingDesktopCommands(id);
      return {
        access: String(device.access),
        commands: commands.map(row => ({
          id: String(row.id),
          action: String(row.action),
          payload: row.payload && typeof row.payload === 'object' ? row.payload : {},
          /* The person allowed this reply on the website, so the computer runs
             it without asking again. */
          approved: Number(row.approved) === 1,
          createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
        })),
      };
    },

    async 'desktop.complete'(payload, ctx) {
      const id = String(payload.deviceId || '').trim();
      const requestId = String(payload.requestId || '').trim();
      if (!id || !requestId) throw new ApiError(400, 'Missing desktop or request id.');
      const command = await store.desktopCommand(requestId, ctx.user.id);
      if (!command || String(command.device_id) !== id) throw new ApiError(404, 'That request is gone.');
      await store.completeDesktopCommand(requestId, id, payload.ok !== false, payload.result, String(payload.error || ''));
      return { ok: true };
    },

    async 'desktop.request'(payload, ctx) {
      const id = String(payload.deviceId || '').trim();
      const device = await store.desktopDevice(ctx.user.id, id);
      if (!device) throw new ApiError(404, 'That desktop is not connected.');
      if (String(device.access) === 'off') throw new ApiError(403, 'Yoph AI is turned off for that desktop.');
      /* `command`, not `action`: `action` names the route, so a verb sent in it
         would replace the route and never reach here. */
      const action = String(payload.command || '').trim();
      const allowed = new Set(['home', 'list', 'read', 'write', 'mkdir', 'move', 'delete', 'stat', 'search']);
      if (!allowed.has(action)) throw new ApiError(400, 'That desktop action is not available.');
      const args = payload.args && typeof payload.args === 'object' ? payload.args : {};
      if (JSON.stringify(args).length > 30000) throw new ApiError(413, 'That desktop request is too large.');
      const requestId = await store.createDesktopCommand(ctx.user.id, id, action, args, payload.approved === true);
      return { requestId, device: desktopOut(device) };
    },

    async 'desktop.result'(payload, ctx) {
      const requestId = String(payload.requestId || '').trim();
      if (!requestId) throw new ApiError(400, 'Missing request id.');
      const command = await store.desktopCommand(requestId, ctx.user.id);
      if (!command) throw new ApiError(404, 'That request is gone.');
      if (String(command.status) === 'pending') return { pending: true, status: 'pending' };
      return {
        pending: false,
        status: String(command.status),
        result: command.result == null ? null : command.result,
        error: String(command.error || ''),
      };
    },

    async 'files.list'(payload, ctx) {
      const stamp = await store.fileStamp(ctx.user.id);
      if (payload.stamp && String(payload.stamp) === stamp) {
        return { noChanges: true, stamp, serverTime: nowIso() };
      }
      const rows = await store.listFiles(ctx.user.id);
      const files = rows.map(fileMeta);
      if (payload.content) {
        /* Bodies are in R2 now, so inlining costs one read per file. The
           budget and the per-file limit are the same as before; a file left
           out is fetched by files.get, which the page already does. */
        const byId = new Map(rows.map(row => [String(row.id), row]));
        const inRows = new Map((await store.listContents(ctx.user.id)).map(row => [String(row.id), String(row.content || '')]));
        let budget = LIMITS.inlineBytes;
        let reads = 0;
        for (const file of files) {
          if (file.type === 'folder') continue;
          const row = byId.get(file.id);
          if (!row) continue;
          if (Number(row.size) > LIMITS.inlineFile || Number(row.size) > budget) continue;
          /* A row loaded before the R2 move still carries its own body; a row
             that points at an object costs a read, and there is a cap on those. */
          let text = '';
          if (file.remote) {
            if (!row.remote_id) continue;
            if (reads >= LIMITS.inlineReads) break;
            try { text = await remoteContent(row); } catch { continue; }
            reads += 1;
          } else {
            text = inRows.get(file.id) || '';
          }
          if (byteLength(text) > LIMITS.inlineFile || byteLength(text) > budget) continue;
          (file as any).content = text;
          budget -= byteLength(text);
        }
      }
      return { files, stamp, serverTime: nowIso() };
    },

    async 'files.get'(payload, ctx) {
      const ids = Array.isArray(payload.ids) ? payload.ids.slice(0, 60).map(String) : [];
      const files: { id: string; content: string; mime: string; storage: string }[] = [];
      for (const id of ids) {
        const row = await store.fileFor(ctx.user.id, id) || await store.chatImageFileFor(ctx.user.id, id);
        if (!row) continue;
        const content = isRemote(row.storage)
          ? await remoteContent(row)
          : String(row.content || '');
        files.push({ id, content, mime: mimeOf(row), storage: wireStorage(row.storage) });
      }
      return { files };
    },

    async 'files.put'(payload, ctx) {
      const items = Array.isArray(payload.files) ? payload.files.slice(0, 50) : [];
      const files = [];
      for (const item of items) {
        try {
          files.push(await saveOne(ctx.user, item));
        } catch (err) {
          files.push({ id: item && item.id ? String(item.id) : null, error: (err as Error).message });
        }
      }
      return { files };
    },

    async 'files.mkdir'(payload, ctx) {
      const { parent } = await ownerForParent(ctx.user, payload.parentId ? String(payload.parentId) : null);
      const ownerId = ctx.user.id;
      const name = cleanName(payload.name, 'Folder');
      const dir = parent ? String(parent.path) : '/';
      const path = joinPath(dir, name);
      const twin = await store.fileAt(ownerId, ownerId, path);
      if (twin) return { file: fileMeta(Object.assign({}, twin, { access: 'owner' })) };
      const id = newId('f');
      await store.insertFile({
        id, owner_id: ownerId, parent_id: parent ? String(parent.id) : null, name, path,
        type: 'folder', app: '', content: '', size: 0, rev: 1,
        created_at: nowIso(), updated_at: nowIso(),
      });
      return { file: fileMeta(await store.fileFor(ctx.user.id, id)) };
    },

    async 'files.rename'(payload, ctx) {
      const row = await store.fileFor(ctx.user.id, String(payload.id || ''));
      if (!row) throw new ApiError(404, 'That file is gone.');
      requireWrite(row.access);
      const name = cleanName(payload.name, row.name);
      const target = joinPath(parentPath(row.path), name);
      if (target !== row.path) {
        const twin = await store.fileAt(String(row.owner_id), String(row.owner_id), target);
        if (twin && twin.id !== row.id) throw new ApiError(409, 'That name is already in use.');
        await store.repath(String(row.owner_id), row.path, target, name);
      }
      return { file: fileMeta(await store.fileFor(ctx.user.id, row.id)) };
    },

    async 'files.move'(payload, ctx) {
      const row = await store.fileFor(ctx.user.id, String(payload.id || ''));
      if (!row) throw new ApiError(404, 'That file is gone.');
      requireWrite(row.access);
      const { ownerId, parent } = await ownerForParent(ctx.user, payload.parentId ? String(payload.parentId) : null);
      if (ownerId !== String(row.owner_id)) throw new ApiError(403, 'You can only move files within one account.');
      const dir = parent ? String(parent.path) : '/';
      if (dir === row.path || dir.startsWith(row.path + '/')) {
        throw new ApiError(400, 'A folder cannot move inside itself.');
      }
      const target = joinPath(dir, row.name);
      if (target === row.path) return { file: fileMeta(row) };
      const twin = await store.fileAt(ownerId, ownerId, target);
      if (twin && twin.id !== row.id) throw new ApiError(409, 'That name is already in use.');
      await store.setParent(row.id, parent ? String(parent.id) : null);
      await store.repath(ownerId, row.path, target);
      return { file: fileMeta(await store.fileFor(ctx.user.id, row.id)) };
    },

    async 'files.delete'(payload, ctx) {
      const ids = Array.isArray(payload.ids) ? payload.ids.map(String) : [];
      let deleted = 0;
      let kept = 0;
      for (const id of ids) {
        const row = await store.fileFor(ctx.user.id, id);
        if (!row) continue;
        if (String(row.owner_id) !== ctx.user.id) {
          /* Deleting someone else's file from your list gives up the share, but
             not the files you put inside it: those move to your own tree. */
          if (row.type === 'folder') kept += await store.rehome(ctx.user.id, [String(row.path)]);
          await store.leaveShare(id, ctx.user.id);
          deleted += 1;
          continue;
        }
        /* Others may have written into this folder. Move their work out first
           so a delete never takes what someone else made. */
        const doomed = await store.doomedPaths(ctx.user.id, [id]);
        for (const ownerId of await store.otherOwnersInside(ctx.user.id, doomed)) {
          kept += await store.rehome(ownerId, doomed);
        }
        const doomedRows = await store.filesUnder(ctx.user.id, [id]);
        await store.deleteFiles(ctx.user.id, [id]);
        await store.deleteChatMessagesForImageFiles(doomedRows.map(row => String(row.id)));
        for (const row of doomedRows) {
          if (isRemote(row.storage)) await deleteBlob(env, String(row.remote_id || ''));
        }
        deleted += 1;
      }
      return { deleted, kept };
    },

    async 'forms.get'(payload, ctx) {
      const row = await formRowForUser(ctx.user, payload);
      return { form: await formFromRow(row), access: String(row.access || 'owner'), file: fileMeta(row) };
    },

    async 'forms.link'(payload, ctx) {
      const row = await formRowForUser(ctx.user, payload);
      if (String(row.owner_id) !== ctx.user.id) throw new ApiError(403, 'Only the owner can make a form link.');
      const link = await store.upsertFormLink(String(row.id), ctx.user.id);
      return { token: String(link.token) };
    },

    async 'forms.unlink'(payload, ctx) {
      const row = await formRowForUser(ctx.user, payload);
      if (String(row.owner_id) !== ctx.user.id) throw new ApiError(403, 'Only the owner can remove a form link.');
      await store.deleteFormLink(String(row.id), ctx.user.id);
      return { ok: true };
    },

    async 'shares.create'(payload, ctx) {
      const fileId = String(payload.fileId || '');
      const row = await store.fileFor(ctx.user.id, fileId);
      if (!row) throw new ApiError(404, 'That file is gone.');
      if (String(row.owner_id) !== ctx.user.id) throw new ApiError(403, 'Only the owner can share this.');
      const shareMode = mode(payload.mode);
      if (payload.targetUserId) {
        const target = await store.userById(String(payload.targetUserId));
        if (!target) throw new ApiError(404, 'No such person.');
        if (target.id === ctx.user.id) throw new ApiError(400, 'That is you.');
        const id = await store.upsertPersonShare(fileId, ctx.user.id, target.id, shareMode);
        return { share: { id, mode: shareMode, user: publicUser(target) } };
      }
      const link = await store.upsertLinkShare(fileId, ctx.user.id, shareMode);
      return { link: { token: link.token, mode: shareMode } };
    },

    async 'shares.list'(payload, ctx) {
      const fileId = String(payload.fileId || '');
      const row = await store.fileFor(ctx.user.id, fileId);
      if (!row) throw new ApiError(404, 'That file is gone.');
      /* Everyone in a chat can see who else is in it: the header counts them
         and the member sheet lists them. The link token stays with the owner,
         because holding it is how someone joins. */
      const owner = String(row.owner_id) === ctx.user.id;
      const shares = await store.sharesFor(fileId);
      const linkRow = owner ? shares.find(share => !share.target_user_id) : null;
      const people = shares.filter(share => share.target_user_id).map(share => ({
        id: share.id,
        mode: share.mode,
        user: publicUser({
          id: share.target_user_id, username: share.username, display_name: share.display_name,
          avatar_color: share.avatar_color, avatar_emoji: share.avatar_emoji,
          avatar_image: share.avatar_image, created_at: share.created_at,
        }),
      }));
      return {
        canManage: owner,
        link: linkRow ? { token: linkRow.token, mode: linkRow.mode } : null,
        people,
      };
    },

    async 'users.find'(payload) {
      const username = str(payload.username, 'Username', 24).toLowerCase();
      const user = await store.userByUsername(username);
      if (!user) throw new ApiError(404, 'Nobody here has that username.');
      return { user: publicUser(user) };
    },

    async 'shares.revoke'(payload, ctx) {
      const share = await store.shareById(String(payload.shareId || ''));
      /* Taking a folder back must not hide what the other person put in it. */
      if (share && String(share.owner_id) === ctx.user.id && share.target_user_id) {
        const row = await store.fileFor(ctx.user.id, String(share.file_id));
        if (row && row.type === 'folder') {
          await store.rehome(String(share.target_user_id), [String(row.path)]);
        }
      }
      await store.revokeShare(String(payload.shareId || ''), ctx.user.id);
      return { ok: true };
    },

    async 'shares.accept'(payload, ctx) {
      const token = str(payload.token, 'Token', 200);
      const share = await store.shareByToken(token);
      if (!share) throw new ApiError(404, 'That link is no longer active.');
      if (String(share.owner_id) === ctx.user.id) {
        return { fileId: String(share.file_id), mode: String(share.mode) };
      }
      await store.upsertPersonShare(String(share.file_id), String(share.owner_id), ctx.user.id, String(share.mode));
      return { fileId: String(share.file_id), mode: String(share.mode) };
    },

    async 'shares.leave'(payload, ctx) {
      const row = await store.fileFor(ctx.user.id, String(payload.fileId || ''));
      if (row && row.type === 'folder') {
        /* Your own files inside go with you, not down with the share. */
        await store.rehome(ctx.user.id, [String(row.path)]);
      }
      await store.leaveShare(String(payload.fileId || ''), ctx.user.id);
      return { ok: true };
    },

    async 'chats.list'(payload, ctx) {
      const rows = await store.chatList(ctx.user.id);
      return {
        chats: await Promise.all(rows.map(async row =>
          Object.assign(await chatMeta(row), { lastMessage: lastMessageOut(row) }))),
      };
    },

    async 'chats.update'(payload, ctx) {
      const row = await chatFor(ctx.user.id, payload.fileId);
      if (String(row.owner_id) !== ctx.user.id) {
        throw new ApiError(403, 'Only the admin can customise this chat.');
      }
      let parsed: any = {};
      try { parsed = JSON.parse(await contentOf(row)); } catch { parsed = {}; }
      const name = payload.name === undefined
        ? String(parsed.name || row.name || 'Group chat').slice(0, 80)
        : String(payload.name || '').trim().slice(0, 80);
      if (!name) throw new ApiError(400, 'Give the chat a name.');
      const currentIcon = parsed.icon && typeof parsed.icon === 'object' ? parsed.icon : {};
      const nextIcon = payload.icon && typeof payload.icon === 'object' ? payload.icon : currentIcon;
      const icon = {
        color: /^#[0-9a-f]{6}$/i.test(String(nextIcon.color || ''))
          ? String(nextIcon.color)
          : (/^#[0-9a-f]{6}$/i.test(String(currentIcon.color || '')) ? String(currentIcon.color) : '#dd7e6b'),
        emoji: String(nextIcon.emoji || currentIcon.emoji || 'G').slice(0, 4),
        image: await checkedAvatar(nextIcon.image, store, ctx.user.id, typeof currentIcon.image === 'string' ? currentIcon.image : ''),
      };
      const background = payload.background === undefined
        ? (/^#[0-9a-f]{6}$/i.test(String(parsed.background || '')) ? String(parsed.background) : '')
        : (/^#[0-9a-f]{6}$/i.test(String(payload.background || '')) ? String(payload.background) : '');
      const next = Object.assign({}, parsed, {
        app: 'yoph-chats', version: 2, id: parsed.id || row.id,
        name, icon, background, updatedAt: Date.now(),
      });
      const content = JSON.stringify(next, null, 2);
      await store.setFileContent(row.id, content);
      return { chat: await chatMeta(Object.assign({}, row, { content })) };
    },

    async 'chats.messages'(payload, ctx) {
      const row = await chatFor(ctx.user.id, payload.fileId);
      await ensureChatMessages(row);
      const after = Math.max(0, Math.floor(Number(payload.after) || 0));
      const limit = Math.min(200, Math.max(1, Math.floor(Number(payload.limit) || 100)));
      const messages = await store.chatMessages(String(row.id), after, limit);
      const known: string[] = Array.isArray(payload.knownIds) ? payload.knownIds.map(String).slice(0, 500) : [];
      let removed: string[] = [];
      if (known.length) {
        const live = await store.chatMessageIds(String(row.id));
        removed = known.filter(id => !live.has(id));
      }
      return {
        chat: await chatMeta(row),
        messages: messages.map(chatMessageOut),
        removed,
        seq: messages.length ? Number(messages[messages.length - 1].seq) : after,
        hasMore: messages.length >= limit,
      };
    },

    async 'chats.send'(payload, ctx) {
      const row = await chatFor(ctx.user.id, payload.fileId);
      requireWrite(row.access);
      const kind = payload.kind === 'image' ? 'image' : payload.file && typeof payload.file === 'object' ? 'file' : 'text';
      return { message: chatMessageOut(await addChatMessage(row, ctx.user, payload, kind)) };
    },

    async 'chats.system'(payload, ctx) {
      const row = await chatFor(ctx.user.id, payload.fileId);
      if (String(row.owner_id) !== ctx.user.id) throw new ApiError(403, 'Only the chat admin can post system messages.');
      return { message: chatMessageOut(await addChatMessage(row, ctx.user, payload, 'system')) };
    },

    async 'chats.ai'(payload, ctx) {
      const row = await chatFor(ctx.user.id, payload.fileId);
      requireWrite(row.access);
      return { message: chatMessageOut(await addChatMessage(row, ctx.user, payload, 'ai')) };
    },

    /* The built-in assistant. The page sends the Gemini body it would have sent
     * to Google itself; the key stays here, so no visitor needs one. */
    async 'ai.generate'(payload, ctx) {
      if (!env.aiKey) throw new ApiError(501, 'The server has no AI key. Pick a provider in Settings.');
      const model = String(payload.model || '');
      if (!AI_MODELS.includes(model)) throw new ApiError(400, 'That model is not available here.');
      const body = payload.body;
      if (!body || typeof body !== 'object') throw new ApiError(400, 'Missing request body.');
      const text = JSON.stringify(body);
      if (text.length > AI_MAX_BODY) throw new ApiError(413, 'That conversation is too long for one turn.');
      const day = nowIso().slice(0, 10);
      const used = await store.bumpDaily(`ai:${ctx.user.id}:${day}`);
      if (used > env.aiDaily) {
        throw new ApiError(429, 'The assistant has done as much as it can today. Try again tomorrow.');
      }
      let res: Response;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.aiKey },
          body: text,
        });
      } catch (_) {
        throw new ApiError(502, 'The assistant could not be reached. Try again.');
      }
      const data = await res.json().catch(() => null);
      if (!data) throw new ApiError(502, 'The assistant did not answer properly.');
      /* Gemini's own error object already has { code, message }, which is the
         shape the page reads, so it can pass through untouched. */
      return data;
    },

    /* -------------------------------------------------------------- the web */
    /* Four reads the assistant can make of the outside world. Each one is
       cached in D1 first, so a repeated question costs nothing; only a cache
       miss spends the day's allowance. */
    async 'web.search'(payload, ctx) {
      const query = str(payload.query, 'A question', 300);
      const key = cacheKey('q:', query);
      const hit = await store.cacheGet(key, minutesAgo(SEARCH_TTL_MIN));
      if (hit) return Object.assign(JSON.parse(hit), { cached: true });
      await spendWeb(ctx);
      const found = await webSearch(env, query);
      const body = { query, answer: found.answer, sources: found.sources, via: found.via };
      await store.cachePut(key, 'search', JSON.stringify(body));
      return body;
    },

    async 'web.read'(payload, ctx) {
      const url = assertPublicUrl(payload.url);
      const key = 'u:' + url.toString();
      const hit = await store.cacheGet(key, minutesAgo(PAGE_TTL_MIN));
      if (hit) return Object.assign(JSON.parse(hit), { cached: true });
      await spendWeb(ctx);
      const page = await readPage(url);
      const body = { url: url.toString(), title: page.title, text: page.text, truncated: page.truncated, via: page.via };
      await store.cachePut(key, 'page', JSON.stringify(body));
      return body;
    },

    async 'wiki.get'(payload, ctx) {
      const query = str(payload.query, 'A subject', 200);
      const key = cacheKey('w:', query);
      const hit = await store.cacheGet(key, minutesAgo(WIKI_TTL_MIN));
      if (hit) return Object.assign(JSON.parse(hit), { cached: true });
      await spendWeb(ctx);
      const page = await wikipedia(query);
      await store.cachePut(key, 'wiki', JSON.stringify(page));
      return page;
    },

    async 'weather.get'(payload, ctx) {
      const place = str(payload.place, 'A place', 120);
      const key = cacheKey('y:', place);
      const hit = await store.cacheGet(key, minutesAgo(WEATHER_TTL_MIN));
      if (hit) return Object.assign(JSON.parse(hit), { cached: true });
      await spendWeb(ctx);
      const out = await weatherAt(place);
      await store.cachePut(key, 'weather', JSON.stringify(out));
      return out;
    },
  };

  async function handle(action: string, payload: any, token: string): Promise<unknown> {
    if (!action) throw new ApiError(400, 'Missing action.');
    const open = publicRoutes[action];
    if (open) return open(payload, token);
    const guarded = protectedRoutes[action];
    if (!guarded) throw new ApiError(404, 'Unknown action: ' + action);
    const ctx = await ctxFor(token);
    return guarded(payload, ctx);
  }

  return { handle, sweep, store };
}
