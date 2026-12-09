-- Hotfix support: deleted-account notices, desktop AI devices and commands.

create table if not exists public.deleted_accounts (
  username    text primary key,
  message     text not null,
  deleted_by  text not null default '',
  deleted_at  timestamptz not null default now()
);

create table if not exists public.desktop_devices (
  id          text primary key,
  user_id     text not null references public.users(id) on delete cascade,
  name        text not null default 'Yoph Desktop',
  platform    text not null default '',
  access      text not null default 'ask' check (access in ('off', 'ask', 'allow')),
  last_seen   timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists desktop_devices_user_idx on public.desktop_devices(user_id);

create table if not exists public.desktop_commands (
  id          text primary key,
  user_id     text not null references public.users(id) on delete cascade,
  device_id   text not null references public.desktop_devices(id) on delete cascade,
  action      text not null,
  payload     jsonb not null default '{}'::jsonb,
  status      text not null default 'pending' check (status in ('pending', 'done', 'error', 'denied')),
  result      jsonb,
  error       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists desktop_commands_device_idx on public.desktop_commands(device_id, status, created_at);
create index if not exists desktop_commands_user_idx on public.desktop_commands(user_id, created_at);

alter table public.deleted_accounts  enable row level security;
alter table public.desktop_devices   enable row level security;
alter table public.desktop_commands  enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.deleted_accounts, public.desktop_devices, public.desktop_commands from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.deleted_accounts, public.desktop_devices, public.desktop_commands to service_role';
  end if;
end $$;
