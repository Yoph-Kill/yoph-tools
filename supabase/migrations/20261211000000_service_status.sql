-- A single row holds the public outage page: whether the service is offline,
-- the message people see, and the time it should come back by itself.
create table if not exists public.service_status (
  id          text primary key,
  offline     boolean not null default false,
  message     text not null default '',
  until       timestamptz,
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

alter table public.service_status enable row level security;
