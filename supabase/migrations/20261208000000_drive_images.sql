-- Files can live in Supabase or in the Google Drive tier. The row stays the
-- index in both cases; content is empty for a Drive-backed file.

alter table public.files add column if not exists storage text not null default 'supabase';
alter table public.files add column if not exists remote_id text;
alter table public.files add column if not exists mime text not null default '';

alter table public.files drop constraint if exists files_storage_check;
alter table public.files add constraint files_storage_check
  check (storage in ('supabase', 'drive'));

create index if not exists files_storage_idx on public.files(storage) where storage = 'drive';

-- Group chats can carry an image message. The image itself is an ordinary
-- file in the sender's /Images folder, not a share link.
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check
  check (kind in ('text', 'file', 'image', 'system', 'ai'));
