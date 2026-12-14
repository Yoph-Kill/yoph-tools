-- The password vault. The device encrypts every secret before it reaches the
-- server: these columns hold a password-wrapped vault key and ciphertext, so a
-- database dump cannot be read without the account password.
create table if not exists password_vaults (
  user_id     text primary key references users(id) on delete cascade,
  salt        text not null,
  iterations  integer not null default 600000,
  iv          text not null,
  wrapped_key text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists password_entries (
  id         text primary key,
  user_id    text not null references users(id) on delete cascade,
  origin     text not null,
  iv         text not null,
  cipher     text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists password_entries_origin_idx on password_entries(user_id, origin);
create index if not exists password_entries_user_idx on password_entries(user_id, updated_at);

alter table password_vaults enable row level security;
alter table password_entries enable row level security;
