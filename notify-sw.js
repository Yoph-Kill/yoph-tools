/* Shows chat notifications where the page can hand them to a worker. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || new URL('chats.html', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find(client => client.url === target);
    if (open) return open.focus();
    if (clients.openWindow) await clients.openWindow(target);
  })());
});
