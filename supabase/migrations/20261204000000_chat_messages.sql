-- Group-chat messages live in their own table instead of being rewritten into
-- the chat's JSON file. A message is one row, so sending does not touch the
-- rest of the conversation and two people can write at the same time.

create table if not exists public.chat_messages (
  seq             bigint generated always as identity primary key,
  id              text not null unique,
  file_id         text not null references public.files(id) on delete cascade,
  client_id       text,
  author_id       text not null default '',
  author_name     text not null default '',
  author_username text not null default '',
  avatar_color    text,
  avatar_emoji    text,
  kind            text not null default 'text' check (kind in ('text', 'file', 'system', 'ai')),
  text            text not null default '',
  file            jsonb,
  reply_to        text,
  created_at      timestamptz not null default now()
);

create index if not exists chat_messages_file_seq_idx on public.chat_messages(file_id, seq);
create unique index if not exists chat_messages_client_idx
  on public.chat_messages(file_id, client_id) where client_id is not null;

alter table public.chat_messages enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.chat_messages from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.chat_messages to service_role';
  end if;
end $$;

-- Move messages out of existing /data/chats JSON files, then leave a small
-- metadata file behind. The file stays the chat's identity and share target;
-- only the message list moves.
do $$
declare
  chat record;
  parsed jsonb;
  entry jsonb;
  compact text;
begin
  for chat in
    select id, content from public.files
     where app = 'yoph-chats' and content like '%"messages"%'
  loop
    begin
      parsed := chat.content::jsonb;
    exception when others then
      continue;
    end;

    if jsonb_typeof(parsed -> 'messages') = 'array' then
      for entry in select value from jsonb_array_elements(parsed -> 'messages')
      loop
        insert into public.chat_messages
          (id, file_id, author_id, author_name, author_username, avatar_color, avatar_emoji,
           kind, text, file, created_at)
        values (
          coalesce(nullif(entry ->> 'id', ''), 'm_' || substr(md5(random()::text), 1, 12)),
          chat.id,
          coalesce(entry ->> 'authorId', ''),
          coalesce(entry ->> 'authorName', 'Someone'),
          coalesce(entry ->> 'authorUsername', ''),
          entry -> 'avatar' ->> 'color',
          entry -> 'avatar' ->> 'emoji',
          case when entry ->> 'kind' in ('text', 'file', 'system', 'ai')
               then entry ->> 'kind' else 'text' end,
          coalesce(entry ->> 'text', ''),
          case when jsonb_typeof(entry -> 'file') = 'object' then entry -> 'file' else null end,
          to_timestamp(coalesce((entry ->> 'at')::double precision,
                                extract(epoch from now()) * 1000) / 1000)
        )
        on conflict (id) do nothing;
      end loop;

      compact := jsonb_build_object(
        'app', 'yoph-chats',
        'version', 2,
        'id', coalesce(parsed ->> 'id', chat.id),
        'name', coalesce(parsed ->> 'name', 'Group chat'),
        'icon', coalesce(parsed -> 'icon', '{}'::jsonb),
        'adminId', coalesce(parsed ->> 'adminId', ''),
        'adminName', coalesce(parsed ->> 'adminName', ''),
        'createdAt', coalesce((parsed ->> 'createdAt')::bigint, 0),
        'updatedAt', coalesce((parsed ->> 'updatedAt')::bigint, 0),
        'messages', '[]'::jsonb
      )::text;

      update public.files set content = compact, size = octet_length(compact) where id = chat.id;
    end if;
  end loop;
end $$;
