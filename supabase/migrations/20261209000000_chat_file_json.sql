/* Older chat messages stored file metadata as a JSON string. Store it as an
   object so queries such as file->>'fileId' can find image attachments. */
update chat_messages
set file = (file #>> '{}')::jsonb
where file is not null
  and jsonb_typeof(file) = 'string'
  and left(file #>> '{}', 1) = '{';
