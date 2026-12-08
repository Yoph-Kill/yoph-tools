-- Assistant chats live in /chats; group chats live in /data/chats. Older
-- clients tagged every .yophchat file as a group chat, which leaked assistant
-- conversations into the Chats app. Keep the app tag aligned with the path.
update files
   set app = 'yoph-ai'
 where app = 'yoph-chats'
   and path like '/chats/%';
