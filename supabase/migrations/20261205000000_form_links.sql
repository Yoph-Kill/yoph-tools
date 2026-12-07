-- A form has one completion link. It is separate from a normal file share:
-- the token opens the form, never the form's response list.

create table if not exists public.form_links (
  id          text primary key,
  file_id     text not null references public.files(id) on delete cascade,
  owner_id    text not null references public.users(id) on delete cascade,
  token       text not null unique,
  created_at  timestamptz not null default now()
);

create unique index if not exists form_links_file_idx on public.form_links(file_id);
create index if not exists form_links_owner_idx on public.form_links(owner_id);

alter table public.form_links enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.form_links from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.form_links to service_role';
  end if;
end $$;
