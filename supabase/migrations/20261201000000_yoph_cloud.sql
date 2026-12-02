-- Yoph Suite: accounts, sessions, files, shares and settings.
--
-- The browser never talks to these tables directly: it calls the `api` edge
-- function, which uses the service role. Row level security is therefore on
-- and no policy is granted to anon/authenticated, so a leaked anon key can
-- read nothing.


create table if not exists public.users (
  id            text primary key,
  username      text not null unique,
  display_name  text not null default '',
  salt          text not null,
  hash          text not null,
  avatar_color  text not null default '#6b8afd',
  avatar_emoji  text not null default '?',
  settings      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  seen_at       timestamptz not null default now()
);

create table if not exists public.sessions (
  id          text primary key,              -- sha256 of the bearer token
  user_id     text not null references public.users(id) on delete cascade,
  device      text not null default '',
  created_at  timestamptz not null default now(),
  seen_at     timestamptz not null default now()
);
create index if not exists sessions_user_idx on public.sessions(user_id);

create table if not exists public.files (
  id          text primary key,
  owner_id    text not null references public.users(id) on delete cascade,
  parent_id   text,
  name        text not null,
  path        text not null,
  type        text not null default 'file' check (type in ('file', 'folder')),
  app         text not null default '',
  content     text not null default '',
  size        integer not null default 0,
  rev         integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists files_owner_idx on public.files(owner_id);
create unique index if not exists files_path_idx on public.files(owner_id, path);
create index if not exists files_parent_idx on public.files(parent_id);

create table if not exists public.shares (
  id              text primary key,
  file_id         text not null references public.files(id) on delete cascade,
  owner_id        text not null references public.users(id) on delete cascade,
  target_user_id  text references public.users(id) on delete cascade,
  mode            text not null default 'view' check (mode in ('view', 'edit')),
  token           text,
  revoked         boolean not null default false,
  created_at      timestamptz not null default now()
);
create unique index if not exists shares_token_idx on public.shares(token) where token is not null;
create unique index if not exists shares_person_idx on public.shares(file_id, target_user_id) where target_user_id is not null;
create index if not exists shares_file_idx on public.shares(file_id);
create index if not exists shares_target_idx on public.shares(target_user_id);

-- Small key/value notes for the function itself (last archive sweep, ...).
create table if not exists public.meta (
  key    text primary key,
  value  jsonb not null default '{}'::jsonb,
  at     timestamptz not null default now()
);

alter table public.users    enable row level security;
alter table public.sessions enable row level security;
alter table public.files    enable row level security;
alter table public.shares   enable row level security;
alter table public.meta     enable row level security;

/* Supabase ships the anon/authenticated/service_role roles; a plain Postgres
   (the tests run on PGlite) does not, so only touch them when they exist. */
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.users, public.sessions, public.files, public.shares, public.meta from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.users, public.sessions, public.files, public.shares, public.meta to service_role';
  end if;
end $$;
