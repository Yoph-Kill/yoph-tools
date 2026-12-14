-- Yoph Cloud on D1 (SQLite). The Postgres source is supabase/migrations/*.sql.
-- Differences are only in types: timestamptz -> ISO-8601 text, jsonb -> text,
-- boolean -> 0/1, identity -> autoincrement. Names and constraints are unchanged.

create table if not exists users (
  id            text primary key,
  username      text not null unique,
  display_name  text not null default '',
  salt          text not null,
  hash          text not null,
  avatar_color  text not null default '#6b8afd',
  avatar_emoji  text not null default '?',
  avatar_image  text not null default '',
  settings      text not null default '{}',
  created_at    text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  seen_at       text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists sessions (
  id          text primary key,
  user_id     text not null references users(id) on delete cascade,
  device      text not null default '',
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  seen_at     text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists files (
  id          text primary key,
  owner_id    text not null references users(id) on delete cascade,
  parent_id   text,
  name        text not null,
  path        text not null,
  type        text not null default 'file' check (type in ('file', 'folder')),
  app         text not null default '',
  content     text not null default '',
  size        integer not null default 0,
  rev         integer not null default 1,
  storage     text not null default 'r2',
  remote_id   text,
  mime        text not null default '',
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists files_owner_idx on files(owner_id);
create unique index if not exists files_path_idx on files(owner_id, path);
create index if not exists files_parent_idx on files(parent_id);

create table if not exists shares (
  id              text primary key,
  file_id         text not null references files(id) on delete cascade,
  owner_id        text not null references users(id) on delete cascade,
  target_user_id  text references users(id) on delete cascade,
  mode            text not null default 'view' check (mode in ('view', 'edit')),
  token           text,
  revoked         integer not null default 0,
  created_at      text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create unique index if not exists shares_token_idx on shares(token) where token is not null;
create unique index if not exists shares_person_idx on shares(file_id, target_user_id) where target_user_id is not null;
create index if not exists shares_file_idx on shares(file_id);
create index if not exists shares_target_idx on shares(target_user_id);

create table if not exists meta (
  key    text primary key,
  value  text not null default '{}',
  at     text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists chat_messages (
  seq             integer primary key autoincrement,
  id              text not null unique,
  file_id         text not null references files(id) on delete cascade,
  client_id       text,
  author_id       text not null default '',
  author_name     text not null default '',
  author_username text not null default '',
  avatar_color    text,
  avatar_emoji    text,
  avatar_image    text,
  kind            text not null default 'text' check (kind in ('text', 'file', 'image', 'system', 'ai')),
  text            text not null default '',
  file            text,
  reply_to        text,
  created_at      text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists chat_messages_file_seq_idx on chat_messages(file_id, seq);
create unique index if not exists chat_messages_client_idx
  on chat_messages(file_id, client_id) where client_id is not null;

create table if not exists form_links (
  id          text primary key,
  file_id     text not null references files(id) on delete cascade,
  owner_id    text not null references users(id) on delete cascade,
  token       text not null unique,
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create unique index if not exists form_links_file_idx on form_links(file_id);
create index if not exists form_links_owner_idx on form_links(owner_id);

create table if not exists admin_users (
  user_id    text primary key references users(id) on delete cascade,
  added_by   text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists popups (
  id         text primary key,
  title      text not null,
  body       text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists popup_dismissals (
  popup_id     text not null references popups(id) on delete cascade,
  user_id      text not null references users(id) on delete cascade,
  dismissed_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  primary key (popup_id, user_id)
);
create index if not exists popup_dismissals_user_idx on popup_dismissals(user_id);

create table if not exists deleted_accounts (
  username   text primary key,
  message    text not null,
  deleted_by text not null default '',
  deleted_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists desktop_devices (
  id         text primary key,
  user_id    text not null references users(id) on delete cascade,
  name       text not null default 'Yoph Desktop',
  platform   text not null default '',
  access     text not null default 'ask' check (access in ('off', 'ask', 'allow')),
  last_seen  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists desktop_devices_user_idx on desktop_devices(user_id);

create table if not exists desktop_commands (
  id         text primary key,
  user_id    text not null references users(id) on delete cascade,
  device_id  text not null references desktop_devices(id) on delete cascade,
  action     text not null,
  payload    text not null default '{}',
  approved   integer not null default 0,
  status     text not null default 'pending' check (status in ('pending', 'done', 'error', 'denied')),
  result     text,
  error      text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists desktop_commands_device_idx on desktop_commands(device_id, status, created_at);
create index if not exists desktop_commands_user_idx on desktop_commands(user_id, created_at);

create table if not exists service_status (
  id         text primary key,
  offline    integer not null default 0,
  message    text not null default '',
  until      text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by text not null default ''
);

/* The password vault. Every secret is encrypted on the device before it gets
   here: `salt`, `iv` and `wrapped_key` are what a Yoph account password needs
   to unwrap the vault key, and `cipher` is the entry itself. The server can
   store these rows but cannot read them. */
create table if not exists password_vaults (
  user_id     text primary key references users(id) on delete cascade,
  salt        text not null,
  iterations  integer not null default 600000,
  iv          text not null,
  wrapped_key text not null,
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table if not exists password_entries (
  id         text primary key,
  user_id    text not null references users(id) on delete cascade,
  origin     text not null,
  iv         text not null,
  cipher     text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create unique index if not exists password_entries_origin_idx on password_entries(user_id, origin);
create index if not exists password_entries_user_idx on password_entries(user_id, updated_at);

/* What the assistant found on the web. A repeated question costs nothing and a
   provider's rate limit is not spent twice on the same page. The `at` column
   decides freshness: the reader picks the time to live, not the writer. */
create table if not exists web_cache (
  key        text primary key,
  kind       text not null check (kind in ('search', 'page', 'wiki', 'weather')),
  body       text not null,
  at         text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists web_cache_at_idx on web_cache(at);
