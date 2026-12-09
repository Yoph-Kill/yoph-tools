alter table users
  add column if not exists avatar_image text not null default '';

alter table chat_messages
  add column if not exists avatar_image text;
