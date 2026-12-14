/* Every SQL statement the API runs, written for D1 (SQLite).
 *
 * This is the same list of methods as supabase/functions/api/store.ts, so the
 * handlers in api.ts did not have to change shape when the database did. The
 * differences are the ones the runbook lists: ISO text timestamps instead of
 * `timestamptz`, `?` instead of `$n`, `json_extract` instead of `->>`,
 * `strftime` instead of `now()` and `interval`, and no `distinct on` or
 * `left join lateral` (SQLite has neither; both became correlated subqueries).
 *
 * Anything that takes a list of ids builds its own placeholders, because D1
 * has no `any($1::text[])` or `unnest()`. */

import type { Db } from './lib.ts';
import {
  ADMIN_USER_ID, ApiError, baseName, byteLength, canWrite, joinPath, newId, newToken, nowIso,
  normaliseSettings, sha256Hex,
} from './lib.ts';
import { isRemote, wireStorage } from './blobs.ts';

/* ISO-8601 UTC with milliseconds, the shape the schema's defaults use. */
const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ','now')`;

/* JSON columns are text in SQLite. Postgres handed back parsed values, so a
   row read straight from D1 has to be parsed or the caller gets a string where
   it expects an object — which is how desktop commands lost their arguments. */
function maybeJson<T = unknown>(value: unknown): T | null {
  if (value == null) return null;
  if (typeof value === 'object') return value as T;
  try { return JSON.parse(String(value)) as T; } catch { return null; }
}

export const USER_COLUMNS =
  'id, username, display_name, salt, hash, avatar_color, avatar_emoji, avatar_image, created_at, seen_at';

export type UserRow = {
  id: string; username: string; display_name: string; salt: string; hash: string;
  avatar_color: string; avatar_emoji: string; avatar_image?: string; settings?: Record<string, unknown>;
  created_at: string; seen_at: string;
};

export type FileRow = {
  id: string; owner_id: string; parent_id: string | null; name: string; path: string;
  type: string; app: string; content?: string; size: number; rev: number;
  storage?: string; remote_id?: string | null; mime?: string;
  created_at: string; updated_at: string;
};

export type Access = { file: FileRow; access: string };

export type ChatMessageRow = {
  seq: number; id: string; file_id: string; client_id: string | null;
  author_id: string; author_name: string; author_username: string;
  avatar_color: string | null; avatar_emoji: string | null; avatar_image: string | null;
  kind: string; text: string; file: unknown; reply_to: string | null; created_at: string;
};

/* One recursive grant table: files shared with the user, plus everything
   inside a shared folder. `revoked` is 0/1 here, so `not s.revoked` still
   reads the way it did. */
const GRANTED = `
  with recursive granted(id, mode) as (
    select s.file_id, s.mode from shares s
      where s.target_user_id = ? and not s.revoked
    union
    select c.id, g.mode from files c join granted g on c.parent_id = g.id
  )`;

const placeholders = (count: number) => new Array(count).fill('?').join(', ');

/* `path like p || '/%'` for every p, without unnest(). */
function underAny(column: string, paths: string[]): { sql: string; params: string[] } {
  const parts = paths.map(() => `${column} like ? || '/%'`);
  return { sql: parts.join(' or '), params: paths };
}

export function publicUser(row: Partial<UserRow> | null | undefined) {
  if (!row) return null;
  return {
    id: String(row.id),
    username: String(row.username || ''),
    displayName: String(row.display_name || row.username || ''),
    avatar: {
      color: String(row.avatar_color || '#6b8afd'),
      emoji: String(row.avatar_emoji || '?'),
      image: String(row.avatar_image || ''),
    },
    createdAt: String(row.created_at || ''),
  };
}

export function fileMeta(row: any) {
  return {
    id: String(row.id),
    name: String(row.name),
    path: String(row.path),
    parentId: String(row.parent_id || ''),
    type: String(row.type),
    app: String(row.app || ''),
    /* 'drive' on the wire means "the body is not in this reply"; the column
       says 'r2'. See blobs.ts. */
    storage: wireStorage(row.storage),
    mime: String(row.mime || ''),
    remote: isRemote(row.storage),
    rev: Number(row.rev),
    size: Number(row.size),
    updatedAt: String(row.updated_at || ''),
    createdAt: String(row.created_at || ''),
    access: String(row.access || 'owner'),
    owner: row.owner_username === undefined ? undefined : publicUser({
      id: row.owner_id, username: row.owner_username, display_name: row.owner_name,
      avatar_color: row.owner_color, avatar_emoji: row.owner_emoji,
      avatar_image: row.owner_image, created_at: row.owner_created,
    }),
  };
}

export function makeStore(db: Db) {
  const one = async <T>(text: string, params?: unknown[]): Promise<T | null> => {
    const rows = await db.query<T>(text, params);
    return rows.length ? rows[0] : null;
  };

  /* A name that is free at the top of someone's tree, so a rescued file never
     lands on one of their own. */
  const freeName = async (ownerId: string, name: string): Promise<string> => {
    const at = name.lastIndexOf('.');
    const stem = at > 0 ? name.slice(0, at) : name;
    const tail = at > 0 ? name.slice(at) : '';
    let candidate = name;
    let n = 2;
    while (await one('select id from files where owner_id = ? and path = ?', [ownerId, joinPath('/', candidate)])) {
      candidate = `${stem} (${n++})${tail}`;
    }
    return candidate;
  };

  const store = {
    /* ---------------------------------------------------------------- users */
    /* `settings` is deliberately left out: it is the one column that can grow
       to megabytes, and every signed-in request reads this row. */
    userByUsername: (username: string) =>
      one<UserRow>(`select ${USER_COLUMNS} from users where username = ?`, [username]),
    userById: (id: string) =>
      one<UserRow>(`select ${USER_COLUMNS} from users where id = ?`, [id]),

    async createUser(row: {
      id: string; username: string; displayName: string; salt: string; hash: string;
      color: string; emoji: string; image?: string; createdAt?: string;
    }) {
      await db.query(
        `insert into users (id, username, display_name, salt, hash, avatar_color, avatar_emoji, avatar_image, created_at, seen_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (id) do nothing`,
        [row.id, row.username, row.displayName, row.salt, row.hash, row.color, row.emoji,
          row.image || '', row.createdAt || nowIso(), row.createdAt || nowIso()],
      );
    },

    async updateUser(id: string, patch: Record<string, unknown>) {
      const keys = Object.keys(patch);
      if (!keys.length) return;
      const sets = keys.map(key => `${key} = ?`).join(', ');
      /* A settings object is stored as JSON text; a value that arrives already
         stringified must not be stored as a JSON string of a string. */
      const values = keys.map(key =>
        key === 'settings' ? JSON.stringify(normaliseSettings(patch[key])) : patch[key]);
      await db.query(`update users set ${sets} where id = ?`, [...values, id]);
    },

    async deleteUser(id: string) {
      await db.query('delete from users where id = ?', [id]);
    },

    async deletedAccount(username: string) {
      return one<{ username: string; message: string; deleted_at: string }>(
        'select username, message, deleted_at from deleted_accounts where username = ?',
        [username],
      );
    },

    async rememberDeletedAccount(username: string, message: string, deletedBy: string) {
      await db.query(
        `insert into deleted_accounts (username, message, deleted_by)
         values (?, ?, ?)
         on conflict (username) do update
           set message = excluded.message, deleted_by = excluded.deleted_by, deleted_at = ${NOW}`,
        [username, message, deletedBy],
      );
    },

    async forgetDeletedAccount(username: string) {
      await db.query('delete from deleted_accounts where username = ?', [username]);
    },

    /* Rows whose bytes are somewhere else. The column says 'r2' now; 'drive'
       is still matched so a half-finished import is cleaned up too. */
    async ownedRemoteFiles(userId: string) {
      return db.query<{ id: string; remote_id: string | null }>(
        `select id, remote_id from files
          where owner_id = ? and type = 'file' and coalesce(storage, '') in ('r2', 'drive')`,
        [userId],
      );
    },

    async touchUser(id: string) {
      await db.query(`update users set seen_at = ${NOW} where id = ?`, [id]);
    },

    async idleUsers(days: number, limit: number) {
      const rows = await db.query<UserRow>(
        `select * from users
          where coalesce((select max(seen_at) from sessions s where s.user_id = users.id), seen_at)
                < strftime('%Y-%m-%dT%H:%M:%fZ','now', ?)
          order by seen_at asc limit ?`,
        [`-${Number(days) || 0} days`, limit],
      );
      return rows;
    },

    /* ------------------------------------------------------------- sessions */
    async createSession(userId: string, device: string) {
      const token = newToken();
      await db.query(
        'insert into sessions (id, user_id, device) values (?, ?, ?)',
        [await sha256Hex(token), userId, device],
      );
      await db.query(`update users set seen_at = ${NOW} where id = ?`, [userId]);
      return token;
    },

    async sessionUser(token: string) {
      const id = await sha256Hex(token);
      return one<{ session_id: string; device: string; user_id: string }>(
        'select id as session_id, device, user_id from sessions where id = ?', [id],
      );
    },

    async touchSession(sessionId: string) {
      await db.query(
        `update sessions set seen_at = ${NOW}
          where id = ? and seen_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-5 minutes')`,
        [sessionId],
      );
    },

    async deleteSession(token: string) {
      await db.query('delete from sessions where id = ?', [await sha256Hex(token)]);
    },

    async deleteOtherSessions(userId: string, keepToken: string) {
      await db.query('delete from sessions where user_id = ? and id <> ?', [userId, await sha256Hex(keepToken)]);
    },

    /* -------------------------------------------------------------- settings */
    async getSettings(userId: string) {
      const row = await one<{ settings: unknown }>('select settings from users where id = ?', [userId]);
      return normaliseSettings(row && row.settings);
    },

    async setSettings(userId: string, settings: Record<string, unknown>) {
      const clean = normaliseSettings(settings);
      await db.query('update users set settings = ? where id = ?', [JSON.stringify(clean), userId]);
      return clean;
    },

    async rawSettingsSize(userId: string) {
      const row = await one<{ n: number }>(
        'select length(settings) as n from users where id = ?', [userId],
      );
      return Number(row && row.n) || 0;
    },

    /* ------------------------------------------------------------ passwords */
    async getPasswordVault(userId: string) {
      const row = await one<any>('select * from password_vaults where user_id = ?', [userId]);
      return row || null;
    },

    async savePasswordVault(
      userId: string,
      vault: { salt: string; iterations: number; iv: string; wrappedKey: string },
    ) {
      await db.query(
        `insert into password_vaults (user_id, salt, iterations, iv, wrapped_key, updated_at)
         values (?, ?, ?, ?, ?, ${NOW})
         on conflict (user_id) do update set
           salt = excluded.salt, iterations = excluded.iterations,
           iv = excluded.iv, wrapped_key = excluded.wrapped_key, updated_at = ${NOW}`,
        [userId, vault.salt, vault.iterations, vault.iv, vault.wrappedKey],
      );
    },

    async deletePasswordVault(userId: string) {
      await db.query('delete from password_entries where user_id = ?', [userId]);
      await db.query('delete from password_vaults where user_id = ?', [userId]);
    },

    async listPasswordEntries(userId: string) {
      return db.query<any>(
        'select id, origin, iv, cipher, created_at, updated_at from password_entries where user_id = ? order by updated_at desc',
        [userId],
      );
    },

    async countPasswordEntries(userId: string) {
      const row = await one<{ count: number }>(
        'select count(*) as count from password_entries where user_id = ?', [userId],
      );
      return Number(row?.count) || 0;
    },

    async passwordEntryOriginExists(userId: string, origin: string) {
      const row = await one<{ id: string }>(
        'select id from password_entries where user_id = ? and origin = ?', [userId, origin],
      );
      return Boolean(row);
    },

    async savePasswordEntry(userId: string, entry: { origin: string; iv: string; cipher: string }) {
      const existing = await one<{ id: string }>(
        'select id from password_entries where user_id = ? and origin = ?', [userId, entry.origin],
      );
      if (existing) {
        await db.query(
          `update password_entries set iv = ?, cipher = ?, updated_at = ${NOW} where id = ?`,
          [entry.iv, entry.cipher, existing.id],
        );
        return String(existing.id);
      }
      const id = newId('pw');
      await db.query(
        `insert into password_entries (id, user_id, origin, iv, cipher) values (?, ?, ?, ?, ?)`,
        [id, userId, entry.origin, entry.iv, entry.cipher],
      );
      return id;
    },

    async deletePasswordEntry(userId: string, id: string) {
      const row = await one<{ id: string }>(
        'select id from password_entries where user_id = ? and id = ?', [userId, id],
      );
      if (!row) return false;
      await db.query('delete from password_entries where id = ?', [id]);
      return true;
    },

    async snapshotPasswordVault(userId: string) {
      const row = await one<any>('select * from password_vaults where user_id = ?', [userId]);
      return row || null;
    },

    async snapshotPasswordEntries(userId: string) {
      return db.query<any>('select * from password_entries where user_id = ? order by created_at', [userId]);
    },

    async insertPasswordVaultRow(row: Record<string, any>) {
      await db.query(
        `insert into password_vaults (user_id, salt, iterations, iv, wrapped_key, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?) on conflict (user_id) do nothing`,
        [row.user_id, row.salt, Number(row.iterations) || 600000, row.iv, row.wrapped_key,
          row.created_at || nowIso(), row.updated_at || nowIso()],
      );
    },

    async insertPasswordEntryRow(row: Record<string, any>) {
      await db.query(
        `insert into password_entries (id, user_id, origin, iv, cipher, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing`,
        [row.id, row.user_id, row.origin, row.iv, row.cipher,
          row.created_at || nowIso(), row.updated_at || nowIso()],
      );
    },

    /* ----------------------------------------------------------------- admin */
    async isAdmin(userId: string) {
      if (String(userId) === ADMIN_USER_ID) return true;
      const row = await one<{ user_id: string }>('select user_id from admin_users where user_id = ?', [userId]);
      return Boolean(row);
    },

    async adminList() {
      return db.query<any>(
        `select au.user_id, au.created_at as added_at,
                u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at
           from admin_users au left join users u on u.id = au.user_id
          order by au.created_at`,
      );
    },

    async addAdmin(userId: string, addedBy: string) {
      await db.query(
        'insert into admin_users (user_id, added_by) values (?, ?) on conflict (user_id) do nothing',
        [userId, addedBy],
      );
    },

    async removeAdmin(userId: string) {
      await db.query('delete from admin_users where user_id = ?', [userId]);
    },

    async adminUsers() {
      return db.query<any>(
        `select u.id, u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at,
                (select count(*) from files f where f.owner_id = u.id and f.type = 'file') as file_count,
                (select count(*) from files f where f.owner_id = u.id
                   and (f.app in ('yoph-chats', 'yoph-ai')
                        or lower(f.name) like '%.yophchat'
                        or f.path like '/data/chats/%' or f.path like '/chats/%')) as chat_count,
                (select max(s.seen_at) from sessions s where s.user_id = u.id) as last_seen
           from users u
          order by u.created_at desc`,
      );
    },

    async adminFiles(userId: string) {
      return db.query<any>(
        `select f.*, u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created
           from files f join users u on u.id = f.owner_id
          where f.owner_id = ?
          order by f.path`,
        [userId],
      );
    },

    async adminFile(fileId: string) {
      return one<any>(
        `select f.*, u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created
           from files f join users u on u.id = f.owner_id
          where f.id = ?`,
        [fileId],
      );
    },

    async adminChats(userId: string) {
      return db.query<any>(
        `select f.*, u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created,
                (select count(*) from chat_messages cm where cm.file_id = f.id) as message_count
           from files f join users u on u.id = f.owner_id
          where f.owner_id = ?
            and (f.app in ('yoph-chats', 'yoph-ai')
                 or lower(f.name) like '%.yophchat'
                 or f.path like '/data/chats/%' or f.path like '/chats/%')
          order by f.updated_at desc`,
        [userId],
      );
    },

    async adminChatMessages(fileId: string) {
      return db.query<ChatMessageRow>(
        'select * from chat_messages where file_id = ? order by seq asc limit 2000',
        [fileId],
      );
    },

    /* ---------------------------------------------------------------- popups */
    async latestPopup() {
      return one<any>('select * from popups order by created_at desc, id desc limit 1');
    },

    async popupForUser(userId: string) {
      return one<any>(
        `select p.* from popups p
          where p.id = (select id from popups order by created_at desc, id desc limit 1)
            and not exists (
              select 1 from popup_dismissals d where d.popup_id = p.id and d.user_id = ?
            )
          limit 1`,
        [userId],
      );
    },

    async dismissPopup(popupId: string, userId: string) {
      await db.query(
        'insert into popup_dismissals (popup_id, user_id) values (?, ?) on conflict do nothing',
        [popupId, userId],
      );
    },

    async popupDismissedCount(popupId: string) {
      const row = await one<{ n: number }>(
        'select count(*) as n from popup_dismissals where popup_id = ?', [popupId],
      );
      return Number(row ? row.n : 0);
    },

    async savePopup(title: string, body: string, newPopup: boolean) {
      const current = await store.latestPopup();
      if (newPopup) await db.query('delete from popups');
      if (!newPopup && current) {
        await db.query(
          `update popups set title = ?, body = ?, updated_at = ${NOW} where id = ?`,
          [title, body, current.id],
        );
        return await store.latestPopup();
      }
      const id = newId('p');
      await db.query(
        'insert into popups (id, title, body) values (?, ?, ?)',
        [id, title, body],
      );
      return await store.latestPopup();
    },

    async deletePopups() {
      await db.query('delete from popups');
    },

    /* ----------------------------------------------------------------- files */
    async listFiles(userId: string) {
      return db.query<any>(
        `${GRANTED}
         select f.id, f.owner_id, f.parent_id, f.name, f.path, f.type, f.app, f.rev, f.size,
                f.storage, f.remote_id, f.mime, f.updated_at, f.created_at,
                coalesce(g.mode, case when f.owner_id = ? then 'owner' end) as access,
                u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created
           from files f
           join users u on u.id = f.owner_id
           left join granted g on g.id = f.id
          where f.owner_id = ? or g.id is not null
          order by f.path`,
        [userId, userId, userId],
      );
    },

    async fileStamp(userId: string) {
      /* Chat files are left out of the timestamp on purpose: every message
         touches one, and a group chat would otherwise make every member pull
         the whole tree. Messages reach their readers through chats.messages. */
      const row = await one<{ n: number; revs: number; latest: string; last_id: string }>(
        `${GRANTED}
         select count(*) as n,
                coalesce(sum(f.rev), 0) as revs,
                coalesce(max(case when f.path like '/data/chats/%' then null else f.updated_at end), '') as latest,
                coalesce(max(f.id), '') as last_id
           from files f
           left join granted g on g.id = f.id
          where f.owner_id = ? or g.id is not null`,
        [userId, userId],
      );
      if (!row) return '0:0:0:';
      return [Number(row.n), String(row.revs), Date.parse(String(row.latest)) || 0, String(row.last_id)].join(':');
    },

    /* Bodies still held in the row, for the reply that carries them. Rows that
       point at an R2 object are left out: their bodies are not here to select. */
    async listContents(userId: string) {
      return db.query<{ id: string; content: string }>(
        `${GRANTED}
         select f.id, f.content from files f
           left join granted g on g.id = f.id
          where (f.owner_id = ? or g.id is not null) and f.type <> 'folder'
            and coalesce(f.storage, 'supabase') <> 'r2'
          order by f.path`,
        [userId, userId],
      );
    },

    async fileFor(userId: string, id: string) {
      return one<any>(
        `${GRANTED}
         select f.*, coalesce(g.mode, case when f.owner_id = ? then 'owner' end) as access
           from files f left join granted g on g.id = f.id
          where f.id = ? and (f.owner_id = ? or g.id is not null)`,
        [userId, userId, id, userId],
      );
    },

    async fileAt(userId: string, ownerId: string, path: string) {
      return one<FileRow>('select * from files where owner_id = ? and path = ?', [ownerId, path]);
    },

    async fileById(id: string) {
      return one<FileRow>('select * from files where id = ?', [id]);
    },

    async fileForPath(userId: string, path: string) {
      return one<any>(
        `${GRANTED}
         select f.*, coalesce(g.mode, case when f.owner_id = ? then 'owner' end) as access
           from files f left join granted g on g.id = f.id
          where f.path = ? and (f.owner_id = ? or g.id is not null)`,
        [userId, userId, path, userId],
      );
    },

    async pathOf(parentId: string | null): Promise<string> {
      if (!parentId) return '/';
      const rows = await db.query<{ name: string; depth: number }>(
        `with recursive chain as (
           select id, parent_id, name, 0 as depth from files where id = ?
           union all
           select f.id, f.parent_id, f.name, c.depth + 1 from files f join chain c on f.id = c.parent_id
         )
         select name from chain order by depth desc`,
        [parentId],
      );
      if (!rows.length) return '/';
      return '/' + rows.map(row => row.name).join('/');
    },

    /* Every file an account owns counts, wherever its bytes live. */
    async accountBytes(userId: string, exceptId?: string) {
      return this.totalBytes(userId, exceptId);
    },

    async totalBytes(userId: string, exceptId?: string) {
      const row = await one<{ total: number }>(
        `select coalesce(sum(size), 0) as total from files
          where owner_id = ? and type = 'file' and (? = '' or id <> ?)`,
        [userId, exceptId || '', exceptId || ''],
      );
      return Number(row ? row.total : 0);
    },

    async insertFile(row: FileRow) {
      await db.query(
        `insert into files (id, owner_id, parent_id, name, path, type, app, content, size, rev, storage, remote_id, mime, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [row.id, row.owner_id, row.parent_id, row.name, row.path, row.type, row.app,
          row.content || '', row.size, row.rev, row.storage || 'r2', row.remote_id || null,
          row.mime || '', row.created_at, row.created_at],
      );
    },

    async updateContent(id: string, content: string, size: number, rev: number) {
      await db.query(
        `update files set content = ?, size = ?, rev = ?, updated_at = ${NOW} where id = ?`,
        [content, size, rev, id],
      );
    },

    async updateFileRow(id: string, patch: {
      content: string; size: number; rev: number; storage: string; remote_id?: string | null; mime?: string;
    }) {
      await db.query(
        `update files set content = ?, size = ?, rev = ?, storage = ?,
                remote_id = ?, mime = ?, updated_at = ${NOW} where id = ?`,
        [patch.content, patch.size, patch.rev, patch.storage, patch.remote_id || null, patch.mime || '', id],
      );
    },

    async filesUnder(userId: string, ids: string[]) {
      if (!ids.length) return [] as any[];
      const rows = await db.query<{ id: string; path: string }>(
        `select id, path from files where owner_id = ? and id in (${placeholders(ids.length)})`,
        [userId, ...ids],
      );
      if (!rows.length) return [] as any[];
      const under = underAny('files.path', rows.map(row => String(row.path)));
      return db.query<any>(
        `select * from files where owner_id = ?
          and (id in (${placeholders(ids.length)}) or ${under.sql})`,
        [userId, ...ids, ...under.params],
      );
    },

    /* Moving a folder moves its whole subtree: one prefix rewrite does it.
       Files other people added inside the folder travel with it, which is why
       the prefix rewrite is not limited to the folder's owner. */
    async repath(ownerId: string, from: string, to: string, name?: string) {
      await db.query(
        `update files
            set path = ? || substr(path, length(?) + 1),
                updated_at = ${NOW}
          where path = ? or path like ? || '/%'`,
        [to, from, from, from],
      );
      if (name !== undefined) {
        await db.query(`update files set name = ?, updated_at = ${NOW} where owner_id = ? and path = ?`, [name, ownerId, to]);
      }
    },

    async setParent(id: string, parentId: string | null) {
      await db.query(`update files set parent_id = ?, updated_at = ${NOW} where id = ?`, [parentId, id]);
    },

    async deleteFiles(userId: string, ids: string[]) {
      if (!ids.length) return;
      const rows = await db.query<{ id: string; path: string }>(
        `select id, path from files where owner_id = ? and id in (${placeholders(ids.length)})`,
        [userId, ...ids],
      );
      if (!rows.length) return;
      const under = underAny('files.path', rows.map(row => String(row.path)));
      await db.query(
        `delete from files where owner_id = ?
          and (id in (${placeholders(ids.length)}) or ${under.sql})`,
        [userId, ...ids, ...under.params],
      );
    },

    /* The paths a delete would take: the folders picked, plus everything the
       same owner keeps underneath them. */
    async doomedPaths(userId: string, ids: string[]) {
      if (!ids.length) return [] as string[];
      const rows = await db.query<{ path: string }>(
        `select path from files where owner_id = ? and id in (${placeholders(ids.length)})`,
        [userId, ...ids],
      );
      if (!rows.length) return [] as string[];
      const paths = rows.map(row => String(row.path));
      const under = underAny('files.path', paths);
      const deeper = await db.query<{ path: string }>(
        `select path from files where owner_id = ? and (${under.sql})`,
        [userId, ...under.params],
      );
      return paths.concat(deeper.map(row => String(row.path)));
    },

    /* Everyone else who has files inside those paths. Their work is theirs:
       deleting the folder must not take it, so it is moved out first. */
    async otherOwnersInside(userId: string, paths: string[]) {
      if (!paths.length) return [] as string[];
      const under = underAny('files.path', paths);
      const rows = await db.query<{ owner_id: string }>(
        `select distinct owner_id from files
          where owner_id <> ? and (${under.sql})`,
        [userId, ...under.params],
      );
      return rows.map(row => String(row.owner_id));
    },

    /* Move one person's files out of folders that are about to disappear.
       Only the top-most entries move; their own subfolders come along through
       the prefix rewrite, so a folder they filled keeps its shape. */
    async rehome(userId: string, paths: string[]) {
      if (!paths.length) return 0;
      const under = underAny('files.path', paths);
      const rows = await db.query<{ id: string; parent_id: string | null; name: string; path: string }>(
        `select id, parent_id, name, path from files
          where owner_id = ? and (${under.sql})`,
        [userId, ...under.params],
      );
      if (!rows.length) return 0;
      const inside = new Set(rows.map(row => String(row.id)));
      const tops = rows.filter(row => !row.parent_id || !inside.has(String(row.parent_id)));
      for (const row of tops) {
        const name = await freeName(userId, String(row.name));
        await db.query(`update files set parent_id = null, updated_at = ${NOW} where id = ?`, [row.id]);
        await store.repath(userId, String(row.path), joinPath('/', name), name);
      }
      return tops.length;
    },

    /* ---------------------------------------------------------------- shares */
    async sharesFor(fileId: string) {
      return db.query<any>(
        `select s.*, u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at
           from shares s left join users u on u.id = s.target_user_id
          where s.file_id = ? and not s.revoked
          order by s.created_at`,
        [fileId],
      );
    },

    async shareByToken(token: string) {
      return one<any>(
        `select s.*, f.name as file_name, f.type as file_type, f.path as file_path,
                u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at
           from shares s
           join files f on f.id = s.file_id
           join users u on u.id = s.owner_id
          where s.token = ? and not s.revoked`,
        [token],
      );
    },

    async shareById(id: string) {
      return one<any>('select * from shares where id = ?', [id]);
    },

    async upsertPersonShare(fileId: string, ownerId: string, targetUserId: string, mode: string) {
      const existing = await one<any>(
        'select * from shares where file_id = ? and target_user_id = ?', [fileId, targetUserId],
      );
      if (existing) {
        await db.query('update shares set mode = ?, revoked = 0 where id = ?', [mode, existing.id]);
        return existing.id;
      }
      const id = newId('s');
      await db.query(
        `insert into shares (id, file_id, owner_id, target_user_id, mode) values (?, ?, ?, ?, ?)`,
        [id, fileId, ownerId, targetUserId, mode],
      );
      return id;
    },

    async upsertLinkShare(fileId: string, ownerId: string, mode: string) {
      const existing = await one<any>(
        'select * from shares where file_id = ? and target_user_id is null', [fileId],
      );
      if (existing) {
        /* Older rows can have no token. Make one and store it, or the chat
           would show a share card whose link cannot be opened. */
        const token = existing.token || newToken();
        await db.query('update shares set mode = ?, revoked = 0, token = ? where id = ?', [mode, token, existing.id]);
        return { id: existing.id, token };
      }
      const id = newId('s');
      const token = newToken();
      await db.query(
        `insert into shares (id, file_id, owner_id, mode, token) values (?, ?, ?, ?, ?)`,
        [id, fileId, ownerId, mode, token],
      );
      return { id, token };
    },

    async revokeShare(id: string, ownerId: string) {
      await db.query('update shares set revoked = 1 where id = ? and owner_id = ?', [id, ownerId]);
    },

    async leaveShare(fileId: string, userId: string) {
      await db.query('delete from shares where file_id = ? and target_user_id = ?', [fileId, userId]);
    },

    /* ----------------------------------------------------------- form links */
    async formLinkFor(fileId: string) {
      return one<any>('select * from form_links where file_id = ?', [fileId]);
    },

    async formLinkByToken(token: string) {
      return one<any>('select * from form_links where token = ?', [token]);
    },

    async upsertFormLink(fileId: string, ownerId: string) {
      const existing = await store.formLinkFor(fileId);
      if (existing) return existing;
      const id = newId('fl');
      const token = newToken();
      await db.query(
        'insert into form_links (id, file_id, owner_id, token) values (?, ?, ?, ?)',
        [id, fileId, ownerId, token],
      );
      return { id, file_id: fileId, owner_id: ownerId, token };
    },

    async deleteFormLink(fileId: string, ownerId: string) {
      await db.query('delete from form_links where file_id = ? and owner_id = ?', [fileId, ownerId]);
    },

    /* ----------------------------------------------------------- chat messages */
    async chatList(userId: string) {
      /* SQLite has no `left join lateral`, so the newest message per chat is
         one correlated subquery per column. */
      const last = (column: string) =>
        `(select ${column} from chat_messages cm where cm.file_id = f.id order by cm.seq desc limit 1)`;
      return db.query<any>(
        `${GRANTED}
         select f.id, f.owner_id, f.path, f.name, f.content, f.rev, f.size,
                f.created_at, f.updated_at,
                coalesce(g.mode, case when f.owner_id = ? then 'owner' end) as access,
                u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image,
                u.created_at as owner_created,
                ${last('seq')} as last_seq, ${last('id')} as last_id, ${last('text')} as last_text,
                ${last('kind')} as last_kind, ${last('author_id')} as last_author_id,
                ${last('author_name')} as last_author_name, ${last('file')} as last_file,
                ${last('created_at')} as last_at
           from files f
           join users u on u.id = f.owner_id
           left join granted g on g.id = f.id
          where f.type = 'file' and (f.path like '/data/chats/%' or (f.app = 'yoph-chats' and f.path not like '/chats/%'))
            and (f.owner_id = ? or g.id is not null)
          order by coalesce(${last('created_at')}, f.updated_at) desc`,
        [userId, userId, userId],
      );
    },

    async chatMessageCount(fileId: string) {
      const row = await one<{ n: number }>('select count(*) as n from chat_messages where file_id = ?', [fileId]);
      return Number(row ? row.n : 0);
    },

    async chatMessageIds(fileId: string) {
      const rows = await db.query<{ id: string }>('select id from chat_messages where file_id = ?', [fileId]);
      return new Set(rows.map(row => String(row.id)));
    },

    async deleteChatMessagesForImageFiles(ids: string[]) {
      if (!ids.length) return;
      await db.query(
        `delete from chat_messages where json_extract(file, '$.fileId') in (${placeholders(ids.length)})`,
        [...ids],
      );
    },

    /* An image in a group is readable by the group, even though the file
       itself was never shared as a link. */
    async chatImageFileFor(userId: string, id: string) {
      return one<any>(
        `select f.* from files f
          where f.id = ? and exists (
            select 1 from chat_messages cm join files chat on chat.id = cm.file_id
             where json_extract(cm.file, '$.fileId') = ?
               and (chat.owner_id = ? or exists (
                 select 1 from shares s where s.file_id = chat.id
                   and s.target_user_id = ? and not s.revoked
               ))
          )`,
        [id, id, userId, userId],
      );
    },

    async chatMessages(fileId: string, after: number, limit: number) {
      if (after > 0) {
        return db.query<ChatMessageRow>(
          `select * from chat_messages where file_id = ? and seq > ?
            order by seq asc limit ?`,
          [fileId, after, limit],
        );
      }
      const rows = await db.query<ChatMessageRow>(
        `select * from (
           select * from chat_messages where file_id = ? order by seq desc limit ?
         ) recent order by seq asc`,
        [fileId, limit],
      );
      return rows;
    },

    async insertChatMessage(row: {
      id: string; file_id: string; client_id?: string | null; author_id: string;
      author_name: string; author_username: string; avatar_color?: string | null;
      avatar_emoji?: string | null; avatar_image?: string | null; kind: string; text: string; file?: unknown;
      reply_to?: string | null; created_at?: string;
    }) {
      await db.query(
        `insert into chat_messages
           (id, file_id, client_id, author_id, author_name, author_username,
            avatar_color, avatar_emoji, avatar_image, kind, text, file, reply_to, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict do nothing`,
        [row.id, row.file_id, row.client_id || null, row.author_id, row.author_name,
          row.author_username, row.avatar_color || null, row.avatar_emoji || null,
          row.avatar_image || null, row.kind, row.text, row.file == null ? null : JSON.stringify(row.file),
          row.reply_to || null, row.created_at || nowIso()],
      );
      const byClient = row.client_id
        ? await one<ChatMessageRow>(
          'select * from chat_messages where file_id = ? and client_id = ?',
          [row.file_id, row.client_id],
        )
        : null;
      return byClient || await one<ChatMessageRow>('select * from chat_messages where id = ?', [row.id]);
    },

    async touchFile(id: string) {
      await db.query(`update files set updated_at = ${NOW} where id = ?`, [id]);
    },

    async setFileContent(id: string, content: string) {
      await db.query('update files set content = ?, size = ? where id = ?', [id, content, byteLength(content)]);
    },

    /* ------------------------------------------------------------- desktop AI */
    async desktopDevice(userId: string, id: string) {
      return one<any>(
        'select * from desktop_devices where id = ? and user_id = ?',
        [id, userId],
      );
    },

    async desktopDevices(userId: string) {
      /* One machine can be registered twice after a re-install changes its
         device id; the newest row per name and platform is the one that speaks.
         SQLite has no `distinct on`, so this is the same rule spelled out. */
      return db.query<any>(
        `select d.id, d.name, d.platform, d.access, d.last_seen, d.created_at,
                (d.last_seen > strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 minutes')) as online
           from desktop_devices d
          where d.user_id = ?
            and d.last_seen = (select max(x.last_seen) from desktop_devices x
                                where x.user_id = d.user_id
                                  and lower(x.name) = lower(d.name) and x.platform = d.platform)
          order by lower(d.name), d.platform`,
        [userId],
      );
    },

    async upsertDesktopDevice(row: {
      id: string; userId: string; name: string; platform: string; access: string;
    }) {
      await db.query(
        `insert into desktop_devices (id, user_id, name, platform, access, last_seen)
         values (?, ?, ?, ?, ?, ${NOW})
         on conflict (id) do update
           set name = excluded.name, platform = excluded.platform,
               access = excluded.access, last_seen = ${NOW}
         where desktop_devices.user_id = excluded.user_id`,
        [row.id, row.userId, row.name, row.platform, row.access],
      );
      const mine = await store.desktopDevice(row.userId, row.id);
      if (mine) return mine;
      /* The id is a name the app chose, and the table's key is global: two
         people whose machines pick the same name would otherwise fight over
         one row, and the second to register got a 500. Give them their own id
         and hand it back, so the app can remember it. */
      const fresh = newId('d');
      await db.query(
        `insert into desktop_devices (id, user_id, name, platform, access, last_seen)
         values (?, ?, ?, ?, ?, ${NOW})`,
        [fresh, row.userId, row.name, row.platform, row.access],
      );
      return store.desktopDevice(row.userId, fresh);
    },

    async setDesktopAccess(userId: string, id: string, access: string) {
      await db.query(
        `update desktop_devices set access = ?, last_seen = ${NOW}
          where id = ? and user_id = ?`,
        [access, id, userId],
      );
      return store.desktopDevice(userId, id);
    },

    async touchDesktopDevice(userId: string, id: string) {
      await db.query(
        `update desktop_devices set last_seen = ${NOW}
          where id = ? and user_id = ?`,
        [id, userId],
      );
    },

    async createDesktopCommand(userId: string, deviceId: string, action: string, payload: unknown, approved = false) {
      const id = newId('dc');
      await db.query(
        `insert into desktop_commands (id, user_id, device_id, action, payload, approved)
         values (?, ?, ?, ?, ?, ?)`,
        [id, userId, deviceId, action, JSON.stringify(payload || {}), approved ? 1 : 0],
      );
      return id;
    },

    async pendingDesktopCommands(deviceId: string, limit = 20) {
      const rows = await db.query<any>(
        `select id, action, payload, approved, created_at from desktop_commands
          where device_id = ? and status = 'pending'
          order by created_at asc limit ?`,
        [deviceId, limit],
      );
      return rows.map(row => Object.assign({}, row, { payload: maybeJson<Record<string, unknown>>(row.payload) || {} }));
    },

    async desktopCommand(id: string, userId: string) {
      const row = await one<any>(
        'select * from desktop_commands where id = ? and user_id = ?',
        [id, userId],
      );
      if (!row) return row;
      return Object.assign({}, row, {
        payload: maybeJson<Record<string, unknown>>(row.payload) || {},
        result: maybeJson(row.result),
      });
    },

    async completeDesktopCommand(id: string, deviceId: string, ok: boolean, result: unknown, error: string) {
      /* The app answers with JSON text and this column holds JSON, so a string
         that parses is stored as the value it describes rather than as a string
         inside a string, which the assistant would then have to unquote. */
      const answer = result == null
        ? null
        : JSON.stringify(typeof result === 'string' ? maybeJson(result) ?? result : result);
      await db.query(
        `update desktop_commands
            set status = ?, result = ?, error = ?, updated_at = ${NOW}
          where id = ? and device_id = ? and status = 'pending'`,
        [ok ? 'done' : 'error', answer, String(error || '').slice(0, 1000), id, deviceId],
      );
    },

    async pruneDesktopCommands() {
      await db.query(`delete from desktop_commands where created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')`);
    },

    async serviceStatus() {
      return one<any>('select offline, message, until, updated_at, updated_by from service_status where id = ?', ['service']);
    },

    async saveServiceStatus(offline: boolean, message: string, until: string | null, by: string) {
      await db.query(
        `insert into service_status (id, offline, message, until, updated_at, updated_by)
         values ('service', ?, ?, ?, ${NOW}, ?)
         on conflict (id) do update
           set offline = excluded.offline, message = excluded.message,
               until = excluded.until, updated_at = ${NOW}, updated_by = excluded.updated_by`,
        [offline ? 1 : 0, message, until, by],
      );
      return store.serviceStatus();
    },

    /* -------------------------------------------------------------- archiving */
    async metaGet(key: string) {
      const row = await one<{ value: string }>('select value from meta where key = ?', [key]);
      if (!row) return null;
      try { return JSON.parse(String(row.value)); } catch { return null; }
    },

    async metaSet(key: string, value: unknown) {
      await db.query(
        `insert into meta (key, value, at) values (?, ?, ${NOW})
         on conflict (key) do update set value = excluded.value, at = ${NOW}`,
        [key, JSON.stringify(value)],
      );
    },

    async metaDelete(key: string) {
      await db.query('delete from meta where key = ?', [key]);
    },

    /* ------------------------------------------------------------- archiving data */
    /* The three lists an archive blob is made of. They live here so the SQL
       stays in one dialect file. */
    async snapshotFiles(userId: string) {
      return db.query<any>('select * from files where owner_id = ? order by path', [userId]);
    },

    async snapshotShares(userId: string) {
      return db.query<any>('select * from shares where owner_id = ? or target_user_id = ?', [userId, userId]);
    },

    async snapshotChatMessages(userId: string) {
      return db.query<any>(
        `select cm.* from chat_messages cm join files f on f.id = cm.file_id
          where f.owner_id = ? order by cm.seq`,
        [userId],
      );
    },

    async insertShareRow(row: Record<string, any>) {
      await db.query(
        `insert into shares (id, file_id, owner_id, target_user_id, mode, token, revoked, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing`,
        [row.id, row.file_id, row.owner_id, row.target_user_id, row.mode,
          row.token, row.revoked ? 1 : 0, row.created_at || nowIso()],
      );
    },

    async insertChatMessageRow(row: Record<string, any>) {
      await db.query(
        `insert into chat_messages
           (id, file_id, client_id, author_id, author_name, author_username,
            avatar_color, avatar_emoji, avatar_image, kind, text, file, reply_to, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (id) do nothing`,
        [row.id, row.file_id, row.client_id || null, row.author_id || '',
          row.author_name || 'Someone', row.author_username || '',
          row.avatar_color || null, row.avatar_emoji || null, row.avatar_image || null,
          row.kind || 'text', row.text || '',
          row.file == null ? null : JSON.stringify(row.file),
          row.reply_to || null, row.created_at || nowIso()],
      );
    },

    /* ------------------------------------------------------------ web cache */
    /* The caller names the freshness it wants, so a search answer and a page
       can have different lifetimes without two tables. */
    async cacheGet(key: string, since: string) {
      const rows = await db.query<{ body: string }>(
        'select body from web_cache where key = ? and at >= ?', [key, since],
      );
      return rows[0] ? String(rows[0].body) : '';
    },

    async cachePut(key: string, kind: string, body: string) {
      await db.query(
        `insert into web_cache (key, kind, body, at) values (?, ?, ?, ${NOW})
         on conflict (key) do update set kind = excluded.kind, body = excluded.body, at = ${NOW}`,
        [key, kind, body],
      );
    },

    async pruneWebCache(days = 8) {
      await db.query(
        `delete from web_cache where at < strftime('%Y-%m-%dT%H:%M:%fZ','now', ?)`,
        ['-' + days + ' days'],
      );
    },

    /* -------------------------------------------------------------- counters */
    /* One row per key per day. The increment happens in the update itself, so
       two tabs cannot both spend the last call of the day. */
    async bumpDaily(key: string) {
      const rows = await db.query<{ n: number }>(
        `insert into meta (key, value, at) values (?, json_object('n', 1), ${NOW})
         on conflict (key) do update
           set value = json_object('n', coalesce(json_extract(meta.value, '$.n'), 0) + 1),
               at = ${NOW}
         returning json_extract(value, '$.n') as n`,
        [key],
      );
      const n = Number(rows[0] ? rows[0].n : 0);
      /* A fresh day is the moment to drop the days nobody needs. */
      if (n === 1) {
        await db.query(`delete from meta
                         where (key like 'ai:%' or key like 'web:%')
                           and at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')`);
      }
      return n;
    },
  };

  return store;
}

export type Store = ReturnType<typeof makeStore>;

export function requireWrite(access: string | undefined) {
  if (!canWrite(access)) throw new ApiError(403, 'This file is read only.');
}

export { baseName, byteLength, joinPath };
