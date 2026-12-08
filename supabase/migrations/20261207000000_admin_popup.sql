-- Admin access and the one-off popup shown after sign-in.
--
-- Admins are separate from shares: admin_users grants read-only access to the
-- accounts listed here. The owner id in lib.ts is always an admin without a
-- row, so this table only needs the extra people an owner adds.

create table if not exists public.admin_users (
  user_id    text primary key references public.users(id) on delete cascade,
  added_by   text references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.popups (
  id         text primary key,
  title      text not null,
  body       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.popup_dismissals (
  popup_id   text not null references public.popups(id) on delete cascade,
  user_id    text not null references public.users(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (popup_id, user_id)
);

create index if not exists popup_dismissals_user_idx on public.popup_dismissals(user_id);

alter table public.admin_users      enable row level security;
alter table public.popups           enable row level security;
alter table public.popup_dismissals enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.admin_users, public.popups, public.popup_dismissals from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.admin_users, public.popups, public.popup_dismissals to service_role';
  end if;
end $$;
