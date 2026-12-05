self.addEventListener('push', (event) => {
  const path = event.data?.json()?.path;
  if (!/^\/admin\/tarefas\?aviso=[a-f0-9]{48}$/.test(path)) return;
  event.waitUntil(
    self.registration.showNotification('Atualização na Área do Cliente', {
      body: 'Abra sua conta para consultar a atualização.',
      data: { path },
      tag: path,
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  if (/^\/admin\/tarefas\?aviso=[a-f0-9]{48}$/.test(path))
    event.waitUntil(self.clients.openWindow(path));
});
