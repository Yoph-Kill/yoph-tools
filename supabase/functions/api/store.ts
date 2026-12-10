/* Every SQL statement the API runs. Kept in one place so the handlers read as
 * the rules they are, and so the tests can drive the same code. */

import type { Db } from './lib.ts';
import {
  ADMIN_USER_ID, ApiError, baseName, byteLength, canWrite, joinPath, newId, newToken, nowIso,
  normaliseSettings, sha256Hex,
} from './lib.ts';

/* Everything a request needs about the person, and nothing that can grow. */
const USER_COLUMNS =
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
   inside a shared folder. */
const GRANTED = `
  with recursive granted(id, mode) as (
    select s.file_id, s.mode from shares s
      where s.target_user_id = $1 and not s.revoked
    union
    select c.id, g.mode from files c join granted g on c.parent_id = g.id
  )`;

/* A profile image can be a data URL of a few hundred kilobytes, and every
   reply that mentions a person would carry it again: a tree of 120 files used
   to repeat one 30 KB photo 120 times. Only a reference travels - `file:<id>`
   for an uploaded image - and the bytes come down once, as that file. */
export function avatarRef(value: unknown): string {
  const text = String(value || '');
  return text.startsWith('data:') ? '' : text;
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
      image: avatarRef(row.avatar_image),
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
    storage: String(row.storage || 'supabase'),
    mime: String(row.mime || ''),
    remote: String(row.storage || 'supabase') === 'drive',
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
    while (await one('select id from files where owner_id = $1 and path = $2', [ownerId, joinPath('/', candidate)])) {
      candidate = `${stem} (${n++})${tail}`;
    }
    return candidate;
  };

  return {
    /* ---------------------------------------------------------------- users */
    /* `settings` is deliberately left out: it is the one column that can grow
       to megabytes, and every signed-in request reads this row. */
    userByUsername: (username: string) =>
      one<UserRow>(`select ${USER_COLUMNS} from users where username = $1`, [username]),
    userById: (id: string) =>
      one<UserRow>(`select ${USER_COLUMNS} from users where id = $1`, [id]),

    async createUser(row: {
      id: string; username: string; displayName: string; salt: string; hash: string;
      color: string; emoji: string; image?: string; createdAt?: string;
    }) {
      await db.query(
        `insert into users (id, username, display_name, salt, hash, avatar_color, avatar_emoji, avatar_image, created_at, seen_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
         on conflict (id) do nothing`,
        [row.id, row.username, row.displayName, row.salt, row.hash, row.color, row.emoji,
          row.image || '', row.createdAt || nowIso()],
      );
    },

    async updateUser(id: string, patch: Record<string, unknown>) {
      const keys = Object.keys(patch);
      if (!keys.length) return;
      const sets = keys.map((key, i) => `${key} = $${i + 2}`).join(', ');
      /* jsonb is picky about how a value arrives: a string that is already
         JSON would be stored as a JSON string, not as the object inside it. */
      const values = keys.map(key =>
        key === 'settings' ? JSON.stringify(normaliseSettings(patch[key])) : patch[key]);
      await db.query(`update users set ${sets} where id = $1`, [id, ...values]);
    },

    async deleteUser(id: string) {
      await db.query('delete from users where id = $1', [id]);
    },

    async deletedAccount(username: string) {
      return one<{ username: string; message: string; deleted_at: string }>(
        'select username, message, deleted_at from deleted_accounts where username = $1',
        [username],
      );
    },

    async rememberDeletedAccount(username: string, message: string, deletedBy: string) {
      await db.query(
        `insert into deleted_accounts (username, message, deleted_by)
         values ($1, $2, $3)
         on conflict (username) do update
           set message = excluded.message, deleted_by = excluded.deleted_by, deleted_at = now()`,
        [username, message, deletedBy],
      );
    },

    async forgetDeletedAccount(username: string) {
      await db.query('delete from deleted_accounts where username = $1', [username]);
    },

    async ownedDriveFiles(userId: string) {
      return db.query<{ id: string; remote_id: string | null }>(
        `select id, remote_id from files
          where owner_id = $1 and type = 'file' and coalesce(storage, 'supabase') = 'drive'`,
        [userId],
      );
    },

    async touchUser(id: string) {
      await db.query('update users set seen_at = now() where id = $1', [id]);
    },

    async idleUsers(days: number, limit: number) {
      const rows = await db.query<UserRow>(
        `select * from users
          where coalesce((select max(seen_at) from sessions s where s.user_id = users.id), seen_at)
                < now() - ($1 || ' days')::interval
          order by seen_at asc limit $2`,
        [String(days), limit],
      );
      return rows;
    },

    /* ------------------------------------------------------------- sessions */
    async createSession(userId: string, device: string) {
      const token = newToken();
      await db.query(
        'insert into sessions (id, user_id, device) values ($1, $2, $3)',
        [await sha256Hex(token), userId, device],
      );
      await db.query('update users set seen_at = now() where id = $1', [userId]);
      return token;
    },

    async sessionUser(token: string) {
      const id = await sha256Hex(token);
      return one<{ session_id: string; device: string; user_id: string }>(
        'select id as session_id, device, user_id from sessions where id = $1', [id],
      );
    },

    async touchSession(sessionId: string) {
      await db.query(
        `update sessions set seen_at = now()
          where id = $1 and seen_at < now() - interval '5 minutes'`,
        [sessionId],
      );
    },

    async deleteSession(token: string) {
      await db.query('delete from sessions where id = $1', [await sha256Hex(token)]);
    },

    async deleteOtherSessions(userId: string, keepToken: string) {
      await db.query('delete from sessions where user_id = $1 and id <> $2', [userId, await sha256Hex(keepToken)]);
    },

    /* -------------------------------------------------------------- settings */
    async getSettings(userId: string) {
      const row = await one<{ settings: unknown }>('select settings from users where id = $1', [userId]);
      return normaliseSettings(row && row.settings);
    },

    async setSettings(userId: string, settings: Record<string, unknown>) {
      const clean = normaliseSettings(settings);
      await db.query('update users set settings = $2::jsonb where id = $1', [userId, JSON.stringify(clean)]);
      return clean;
    },

    async rawSettingsSize(userId: string) {
      const row = await one<{ n: number }>(
        'select length(settings::text) as n from users where id = $1', [userId],
      );
      return Number(row && row.n) || 0;
    },

    /* ----------------------------------------------------------------- admin */
    async isAdmin(userId: string) {
      if (String(userId) === ADMIN_USER_ID) return true;
      const row = await one<{ user_id: string }>('select user_id from admin_users where user_id = $1', [userId]);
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
        'insert into admin_users (user_id, added_by) values ($1, $2) on conflict (user_id) do nothing',
        [userId, addedBy],
      );
    },

    async removeAdmin(userId: string) {
      await db.query('delete from admin_users where user_id = $1', [userId]);
    },

    async adminUsers() {
      return db.query<any>(
        `select u.id, u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at,
                (select count(*)::int from files f where f.owner_id = u.id and f.type = 'file') as file_count,
                (select count(*)::int from files f where f.owner_id = u.id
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
          where f.owner_id = $1
          order by f.path`,
        [userId],
      );
    },

    async adminFile(fileId: string) {
      return one<any>(
        `select f.*, u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created
           from files f join users u on u.id = f.owner_id
          where f.id = $1`,
        [fileId],
      );
    },

    async adminChats(userId: string) {
      return db.query<any>(
        `select f.*, u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created,
                (select count(*)::int from chat_messages cm where cm.file_id = f.id) as message_count
           from files f join users u on u.id = f.owner_id
          where f.owner_id = $1
            and (f.app in ('yoph-chats', 'yoph-ai')
                 or lower(f.name) like '%.yophchat'
                 or f.path like '/data/chats/%' or f.path like '/chats/%')
          order by f.updated_at desc`,
        [userId],
      );
    },

    async adminChatMessages(fileId: string) {
      return db.query<ChatMessageRow>(
        'select * from chat_messages where file_id = $1 order by seq asc limit 2000',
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
              select 1 from popup_dismissals d where d.popup_id = p.id and d.user_id = $1
            )
          limit 1`,
        [userId],
      );
    },

    async dismissPopup(popupId: string, userId: string) {
      await db.query(
        'insert into popup_dismissals (popup_id, user_id) values ($1, $2) on conflict do nothing',
        [popupId, userId],
      );
    },

    async popupDismissedCount(popupId: string) {
      const row = await one<{ n: number }>(
        'select count(*)::int as n from popup_dismissals where popup_id = $1', [popupId],
      );
      return Number(row ? row.n : 0);
    },

    async savePopup(title: string, body: string, newPopup: boolean) {
      const current = await this.latestPopup();
      if (newPopup) await db.query('delete from popups');
      if (!newPopup && current) {
        await db.query(
          'update popups set title = $2, body = $3, updated_at = now() where id = $1',
          [current.id, title, body],
        );
        return await this.latestPopup();
      }
      const id = newId('p');
      await db.query(
        'insert into popups (id, title, body) values ($1, $2, $3)',
        [id, title, body],
      );
      return await this.latestPopup();
    },

    async deletePopups() {
      await db.query('delete from popups');
    },

    /* ----------------------------------------------------------------- files */
    async listFiles(userId: string) {
      return db.query<any>(
        `${GRANTED}
         select f.id, f.owner_id, f.parent_id, f.name, f.path, f.type, f.app, f.rev, f.size,
                f.storage, f.mime, f.updated_at, f.created_at,
                coalesce(g.mode, case when f.owner_id = $1 then 'owner' end) as access,
                u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image, u.created_at as owner_created
           from files f
           join users u on u.id = f.owner_id
           left join granted g on g.id = f.id
          where f.owner_id = $1 or g.id is not null
          order by f.path`,
        [userId],
      );
    },

    async fileStamp(userId: string) {
      /* Chat files are left out of the timestamp on purpose: every message
         touches one, and a group chat would otherwise make every member pull
         the whole tree. Messages reach their readers through chats.messages. */
      const row = await one<{ n: number; revs: string; latest: string; last_id: string }>(
        `${GRANTED}
         select count(*)::int as n,
                coalesce(sum(f.rev), 0)::bigint as revs,
                coalesce(max(case when f.path like '/data/chats/%' then null else f.updated_at end),
                         'epoch'::timestamptz) as latest,
                coalesce(max(f.id), '') as last_id
           from files f
           left join granted g on g.id = f.id
          where f.owner_id = $1 or g.id is not null`,
        [userId],
      );
      if (!row) return '0:0:0:';
      return [Number(row.n), String(row.revs), Date.parse(String(row.latest)) || 0, String(row.last_id)].join(':');
    },

    /* Only the text that can still fit in the reply is read out of the
       database. Without the size filter and the running total, one cold load
       of a full account dragged every byte out of Postgres and then threw most
       of it away in `files.list`. */
    async listContents(userId: string, maxFile: number, budget: number) {
      return db.query<{ id: string; content: string }>(
        `${GRANTED}
         select t.id, t.content from (
           select f.id, f.content, f.size,
                  sum(f.size) over (order by f.updated_at desc, f.id) as running
             from files f
             left join granted g on g.id = f.id
            where (f.owner_id = $1 or g.id is not null) and f.type <> 'folder'
              and coalesce(f.storage, 'supabase') = 'supabase' and f.size <= $2
              and coalesce(f.mime, '') !~ '^(image/|audio/|application/pdf|application/octet-stream)'
         ) t where t.running <= $3`,
        [userId, maxFile, budget],
      );
    },

    async fileFor(userId: string, id: string) {
      return one<any>(
        `${GRANTED}
         select f.*, coalesce(g.mode, case when f.owner_id = $1 then 'owner' end) as access
           from files f left join granted g on g.id = f.id
          where f.id = $2 and (f.owner_id = $1 or g.id is not null)`,
        [userId, id],
      );
    },

    async fileAt(userId: string, ownerId: string, path: string) {
      return one<FileRow>('select * from files where owner_id = $1 and path = $2', [ownerId, path]);
    },

    async fileById(id: string) {
      return one<FileRow>('select * from files where id = $1', [id]);
    },

    async fileForPath(userId: string, path: string) {
      return one<any>(
        `${GRANTED}
         select f.*, coalesce(g.mode, case when f.owner_id = $1 then 'owner' end) as access
           from files f left join granted g on g.id = f.id
          where f.path = $2 and (f.owner_id = $1 or g.id is not null)`,
        [userId, path],
      );
    },

    async pathOf(parentId: string | null): Promise<string> {
      if (!parentId) return '/';
      const rows = await db.query<{ name: string; depth: number }>(
        `with recursive chain as (
           select id, parent_id, name, 0 as depth from files where id = $1
           union all
           select f.id, f.parent_id, f.name, c.depth + 1 from files f join chain c on f.id = c.parent_id
         )
         select name from chain order by depth desc`,
        [parentId],
      );
      if (!rows.length) return '/';
      return '/' + rows.map(row => row.name).join('/');
    },

    async accountBytes(userId: string, exceptId?: string) {
      const row = await one<{ total: string }>(
        `select coalesce(sum(size), 0) as total from files
          where owner_id = $1 and type = 'file' and coalesce(storage, 'supabase') = 'supabase'
            and ($2 = '' or id <> $2)`,
        [userId, exceptId || ''],
      );
      return Number(row ? row.total : 0);
    },

    async totalBytes(userId: string, exceptId?: string) {
      const row = await one<{ total: string }>(
        `select coalesce(sum(size), 0) as total from files
          where owner_id = $1 and type = 'file' and ($2 = '' or id <> $2)`,
        [userId, exceptId || ''],
      );
      return Number(row ? row.total : 0);
    },

    async insertFile(row: FileRow) {
      await db.query(
        `insert into files (id, owner_id, parent_id, name, path, type, app, content, size, rev, storage, remote_id, mime, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)`,
        [row.id, row.owner_id, row.parent_id, row.name, row.path, row.type, row.app,
          row.content || '', row.size, row.rev, row.storage || 'supabase', row.remote_id || null,
          row.mime || '', row.created_at],
      );
    },

    async updateContent(id: string, content: string, size: number, rev: number) {
      await db.query(
        'update files set content = $2, size = $3, rev = $4, updated_at = now() where id = $1',
        [id, content, size, rev],
      );
    },

    async updateFileRow(id: string, patch: {
      content: string; size: number; rev: number; storage: string; remote_id?: string | null; mime?: string;
    }) {
      await db.query(
        `update files set content = $2, size = $3, rev = $4, storage = $5,
                remote_id = $6, mime = $7, updated_at = now() where id = $1`,
        [id, patch.content, patch.size, patch.rev, patch.storage, patch.remote_id || null, patch.mime || ''],
      );
    },

    async filesUnder(userId: string, ids: string[]) {
      if (!ids.length) return [] as any[];
      const rows = await db.query<any>(
        'select id, path from files where owner_id = $1 and id = any($2::text[])',
        [userId, ids],
      );
      if (!rows.length) return [] as any[];
      const paths = rows.map(row => String(row.path));
      return db.query<any>(
        `select * from files where owner_id = $1
          and (id = any($2::text[])
            or exists (select 1 from unnest($3::text[]) as p where files.path like p || '/%'))`,
        [userId, ids, paths],
      );
    },

    /* Moving a folder moves its whole subtree: one prefix rewrite does it.
       Files other people added inside the folder travel with it, which is why
       the prefix rewrite is not limited to the folder's owner. */
    async repath(ownerId: string, from: string, to: string, name?: string) {
      await db.query(
        `update files
            set path = $2 || substring(path from length($1) + 1),
                updated_at = now()
          where path = $1 or path like $1 || '/%'`,
        [from, to],
      );
      if (name !== undefined) {
        await db.query('update files set name = $3, updated_at = now() where owner_id = $1 and path = $2', [ownerId, to, name]);
      }
    },

    async setParent(id: string, parentId: string | null) {
      await db.query('update files set parent_id = $2, updated_at = now() where id = $1', [id, parentId]);
    },

    async deleteFiles(userId: string, ids: string[]) {
      if (!ids.length) return;
      const rows = await db.query<{ id: string; path: string }>(
        'select id, path from files where owner_id = $1 and id = any($2::text[])', [userId, ids],
      );
      if (!rows.length) return;
      const paths = rows.map(row => row.path);
      await db.query(
        `delete from files where owner_id = $1 and (id = any($2::text[])
           or exists (select 1 from unnest($3::text[]) as p where files.path like p || '/%'))`,
        [userId, ids, paths],
      );
    },

    /* The paths a delete would take: the folders picked, plus everything the
       same owner keeps underneath them. */
    async doomedPaths(userId: string, ids: string[]) {
      if (!ids.length) return [] as string[];
      const rows = await db.query<{ path: string }>(
        'select path from files where owner_id = $1 and id = any($2::text[])', [userId, ids],
      );
      if (!rows.length) return [] as string[];
      const paths = rows.map(row => String(row.path));
      const under = await db.query<{ path: string }>(
        `select path from files where owner_id = $1
           and exists (select 1 from unnest($2::text[]) as p where files.path like p || '/%')`,
        [userId, paths],
      );
      return paths.concat(under.map(row => String(row.path)));
    },

    /* Everyone else who has files inside those paths. Their work is theirs:
       deleting the folder must not take it, so it is moved out first. */
    async otherOwnersInside(userId: string, paths: string[]) {
      if (!paths.length) return [] as string[];
      const rows = await db.query<{ owner_id: string }>(
        `select distinct owner_id from files
          where owner_id <> $1
            and exists (select 1 from unnest($2::text[]) as p where files.path like p || '/%')`,
        [userId, paths],
      );
      return rows.map(row => String(row.owner_id));
    },

    /* Move one person's files out of folders that are about to disappear.
       Only the top-most entries move; their own subfolders come along through
       the prefix rewrite, so a folder they filled keeps its shape. */
    async rehome(userId: string, paths: string[]) {
      if (!paths.length) return 0;
      const rows = await db.query<{ id: string; parent_id: string | null; name: string; path: string }>(
        `select id, parent_id, name, path from files
          where owner_id = $1
            and exists (select 1 from unnest($2::text[]) as p where files.path like p || '/%')`,
        [userId, paths],
      );
      if (!rows.length) return 0;
      const inside = new Set(rows.map(row => String(row.id)));
      const tops = rows.filter(row => !row.parent_id || !inside.has(String(row.parent_id)));
      for (const row of tops) {
        const name = await freeName(userId, String(row.name));
        await db.query('update files set parent_id = null, updated_at = now() where id = $1', [row.id]);
        await this.repath(userId, String(row.path), joinPath('/', name), name);
      }
      return tops.length;
    },

    /* ---------------------------------------------------------------- shares */
    async sharesFor(fileId: string) {
      return db.query<any>(
        `select s.*, u.username, u.display_name, u.avatar_color, u.avatar_emoji, u.avatar_image, u.created_at
           from shares s left join users u on u.id = s.target_user_id
          where s.file_id = $1 and not s.revoked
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
          where s.token = $1 and not s.revoked`,
        [token],
      );
    },

    async shareById(id: string) {
      return one<any>('select * from shares where id = $1', [id]);
    },

    async upsertPersonShare(fileId: string, ownerId: string, targetUserId: string, mode: string) {
      const existing = await one<any>(
        'select * from shares where file_id = $1 and target_user_id = $2', [fileId, targetUserId],
      );
      if (existing) {
        await db.query('update shares set mode = $2, revoked = false where id = $1', [existing.id, mode]);
        return existing.id;
      }
      const id = newId('s');
      await db.query(
        `insert into shares (id, file_id, owner_id, target_user_id, mode) values ($1, $2, $3, $4, $5)`,
        [id, fileId, ownerId, targetUserId, mode],
      );
      return id;
    },

    async upsertLinkShare(fileId: string, ownerId: string, mode: string) {
      const existing = await one<any>(
        'select * from shares where file_id = $1 and target_user_id is null', [fileId],
      );
      if (existing) {
        /* Older rows can have no token. Make one and store it, or the chat
           would show a share card whose link cannot be opened. */
        const token = existing.token || newToken();
        await db.query('update shares set mode = $2, revoked = false, token = $3 where id = $1', [existing.id, mode, token]);
        return { id: existing.id, token };
      }
      const id = newId('s');
      const token = newToken();
      await db.query(
        `insert into shares (id, file_id, owner_id, mode, token) values ($1, $2, $3, $4, $5)`,
        [id, fileId, ownerId, mode, token],
      );
      return { id, token };
    },

    async revokeShare(id: string, ownerId: string) {
      await db.query('update shares set revoked = true where id = $1 and owner_id = $2', [id, ownerId]);
    },

    async leaveShare(fileId: string, userId: string) {
      await db.query('delete from shares where file_id = $1 and target_user_id = $2', [fileId, userId]);
    },

    /* ----------------------------------------------------------- form links */
    async formLinkFor(fileId: string) {
      return one<any>('select * from form_links where file_id = $1', [fileId]);
    },

    async formLinkByToken(token: string) {
      return one<any>('select * from form_links where token = $1', [token]);
    },

    async upsertFormLink(fileId: string, ownerId: string) {
      const existing = await this.formLinkFor(fileId);
      if (existing) return existing;
      const id = newId('fl');
      const token = newToken();
      await db.query(
        'insert into form_links (id, file_id, owner_id, token) values ($1, $2, $3, $4)',
        [id, fileId, ownerId, token],
      );
      return { id, file_id: fileId, owner_id: ownerId, token };
    },

    async deleteFormLink(fileId: string, ownerId: string) {
      await db.query('delete from form_links where file_id = $1 and owner_id = $2', [fileId, ownerId]);
    },

    /* ----------------------------------------------------------- chat messages */
    async chatList(userId: string) {
      return db.query<any>(
        `${GRANTED}
         select f.id, f.owner_id, f.path, f.name, f.content, f.rev, f.size,
                f.created_at, f.updated_at,
                coalesce(g.mode, case when f.owner_id = $1 then 'owner' end) as access,
                u.username as owner_username, u.display_name as owner_name,
                u.avatar_color as owner_color, u.avatar_emoji as owner_emoji, u.avatar_image as owner_image,
                u.created_at as owner_created,
                m.seq as last_seq, m.id as last_id, m.text as last_text,
                m.kind as last_kind, m.author_id as last_author_id,
                m.author_name as last_author_name, m.file as last_file, m.created_at as last_at
           from files f
           join users u on u.id = f.owner_id
           left join granted g on g.id = f.id
           left join lateral (
             select * from chat_messages cm where cm.file_id = f.id
              order by cm.seq desc limit 1
           ) m on true
          where f.type = 'file' and (f.path like '/data/chats/%' or (f.app = 'yoph-chats' and f.path not like '/chats/%'))
            and (f.owner_id = $1 or g.id is not null)
          order by coalesce(m.created_at, f.updated_at) desc`,
        [userId],
      );
    },

    async chatMessageCount(fileId: string) {
      const row = await one<{ n: string }>('select count(*) as n from chat_messages where file_id = $1', [fileId]);
      return Number(row ? row.n : 0);
    },

    /* Only the ids the page says it holds are looked up. Reading every id in
       the chat, on every poll, just to notice that one image went away is a
       cost that grows with the history, not with what the page is missing. */
    async chatMessagesPresent(fileId: string, ids: string[]) {
      if (!ids.length) return new Set<string>();
      const rows = await db.query<{ id: string }>(
        'select id from chat_messages where file_id = $1 and id = any($2)',
        [fileId, ids],
      );
      return new Set(rows.map(row => String(row.id)));
    },

    async deleteChatMessagesForImageFiles(ids: string[]) {
      if (!ids.length) return;
      await db.query(
        `delete from chat_messages where file->>'fileId' = any($1::text[])`,
        [ids],
      );
    },

    /* An image in a group is readable by the group, even though the file
       itself was never shared as a link. */
    async chatImageFileFor(userId: string, id: string) {
      return one<any>(
        `select f.* from files f
          where f.id = $2 and exists (
            select 1 from chat_messages cm join files chat on chat.id = cm.file_id
             where cm.file->>'fileId' = $2
               and (chat.owner_id = $1 or exists (
                 select 1 from shares s where s.file_id = chat.id
                   and s.target_user_id = $1 and not s.revoked
               ))
          )`,
        [userId, id],
      );
    },

    async chatMessages(fileId: string, after: number, limit: number) {
      if (after > 0) {
        return db.query<ChatMessageRow>(
          `select * from chat_messages where file_id = $1 and seq > $2
            order by seq asc limit $3`,
          [fileId, after, limit],
        );
      }
      const rows = await db.query<ChatMessageRow>(
        `select * from (
           select * from chat_messages where file_id = $1 order by seq desc limit $2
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
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::text::jsonb, $13, $14)
         on conflict do nothing`,
        [row.id, row.file_id, row.client_id || null, row.author_id, row.author_name,
          row.author_username, row.avatar_color || null, row.avatar_emoji || null,
          row.avatar_image || null, row.kind, row.text, row.file == null ? null : JSON.stringify(row.file),
          row.reply_to || null, row.created_at || nowIso()],
      );
      const byClient = row.client_id
        ? await one<ChatMessageRow>(
          'select * from chat_messages where file_id = $1 and client_id = $2',
          [row.file_id, row.client_id],
        )
        : null;
      return byClient || await one<ChatMessageRow>('select * from chat_messages where id = $1', [row.id]);
    },

    async touchFile(id: string) {
      await db.query('update files set updated_at = now() where id = $1', [id]);
    },

    async setFileContent(id: string, content: string) {
      await db.query('update files set content = $2, size = $3 where id = $1', [id, content, byteLength(content)]);
    },

    /* ------------------------------------------------------------- desktop AI */
    async desktopDevice(userId: string, id: string) {
      return one<any>(
        'select * from desktop_devices where id = $1 and user_id = $2',
        [id, userId],
      );
    },

    async desktopDevices(userId: string) {
      return db.query<any>(
        `select id, name, platform, access, last_seen, created_at,
                (last_seen > now() - interval '2 minutes') as online
           from desktop_devices where user_id = $1 order by last_seen desc`,
        [userId],
      );
    },

    async upsertDesktopDevice(row: {
      id: string; userId: string; name: string; platform: string; access: string;
    }) {
      await db.query(
        `insert into desktop_devices (id, user_id, name, platform, access, last_seen)
         values ($1, $2, $3, $4, $5, now())
         on conflict (id) do update
           set name = excluded.name, platform = excluded.platform,
               access = excluded.access, last_seen = now()
         where desktop_devices.user_id = excluded.user_id`,
        [row.id, row.userId, row.name, row.platform, row.access],
      );
      return this.desktopDevice(row.userId, row.id);
    },

    async setDesktopAccess(userId: string, id: string, access: string) {
      await db.query(
        `update desktop_devices set access = $3, last_seen = now()
          where id = $1 and user_id = $2`,
        [id, userId, access],
      );
      return this.desktopDevice(userId, id);
    },

    async touchDesktopDevice(userId: string, id: string) {
      await db.query(
        `update desktop_devices set last_seen = now()
          where id = $1 and user_id = $2`,
        [id, userId],
      );
    },

    async createDesktopCommand(userId: string, deviceId: string, action: string, payload: unknown) {
      const id = newId('dc');
      await db.query(
        `insert into desktop_commands (id, user_id, device_id, action, payload)
         values ($1, $2, $3, $4, $5::jsonb)`,
        [id, userId, deviceId, action, JSON.stringify(payload || {})],
      );
      return id;
    },

    async pendingDesktopCommands(deviceId: string, limit = 20) {
      return db.query<any>(
        `select id, action, payload, created_at from desktop_commands
          where device_id = $1 and status = 'pending'
          order by created_at asc limit $2`,
        [deviceId, limit],
      );
    },

    async desktopCommand(id: string, userId: string) {
      return one<any>(
        'select * from desktop_commands where id = $1 and user_id = $2',
        [id, userId],
      );
    },

    async completeDesktopCommand(id: string, deviceId: string, ok: boolean, result: unknown, error: string) {
      await db.query(
        `update desktop_commands
            set status = $3, result = $4::jsonb, error = $5, updated_at = now()
          where id = $1 and device_id = $2 and status = 'pending'`,
        [id, deviceId, ok ? 'done' : 'error', result == null ? null : JSON.stringify(result), String(error || '').slice(0, 1000)],
      );
    },

    async pruneDesktopCommands() {
      await db.query(`delete from desktop_commands where created_at < now() - interval '1 day'`);
    },

    async serviceStatus() {
      return one<any>('select offline, message, until, updated_at, updated_by from service_status where id = $1', ['service']);
    },

    async saveServiceStatus(offline: boolean, message: string, until: string | null, by: string) {
      await db.query(
        `insert into service_status (id, offline, message, until, updated_at, updated_by)
         values ('service', $1, $2, $3::timestamptz, now(), $4)
         on conflict (id) do update
           set offline = excluded.offline, message = excluded.message,
               until = excluded.until, updated_at = now(), updated_by = excluded.updated_by`,
        [offline, message, until, by],
      );
      return this.serviceStatus();
    },

    /* -------------------------------------------------------------- archiving */
    async metaGet(key: string) {
      const row = await one<{ value: unknown }>('select value from meta where key = $1', [key]);
      return row ? row.value : null;
    },

    async metaSet(key: string, value: unknown) {
      await db.query(
        `insert into meta (key, value, at) values ($1, $2::jsonb, now())
         on conflict (key) do update set value = excluded.value, at = now()`,
        [key, JSON.stringify(value)],
      );
    },

    /* -------------------------------------------------------------- counters */
    /* One row per key per day. The increment happens in the update itself, so
       two tabs cannot both spend the last call of the day. */
    async bumpDaily(key: string) {
      const rows = await db.query<{ n: number }>(
        `insert into meta (key, value, at) values ($1, '{"n":1}'::jsonb, now())
         on conflict (key) do update
           set value = jsonb_set(meta.value, '{n}', to_jsonb(coalesce((meta.value->>'n')::int, 0) + 1)),
               at = now()
         returning (value->>'n')::int as n`,
        [key],
      );
      const n = Number(rows[0] ? rows[0].n : 0);
      /* A fresh day is the moment to drop the days nobody needs. */
      if (n === 1) await db.query(`delete from meta where key like 'ai:%' and at < now() - interval '7 days'`);
      return n;
    },
  };
}

export type Store = ReturnType<typeof makeStore>;

export function requireWrite(access: string | undefined) {
  if (!canWrite(access)) throw new ApiError(403, 'This file is read only.');
}

export { baseName, byteLength, joinPath };
