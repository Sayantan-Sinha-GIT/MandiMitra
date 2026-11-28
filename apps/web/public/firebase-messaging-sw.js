/* MandiMitra Web Push Service Worker for Firebase Cloud Messaging */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'MandiMitra Update', body: event.data.text() } };
  }
  const title = (payload.notification && payload.notification.title) || 'MandiMitra Exchange';
  const options = {
    body: (payload.notification && payload.notification.body) || 'New market update on MandiMitra.',
    data: payload.data || { linkPath: '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.linkPath) || '/';
  event.waitUntil(clients.openWindow(target));
});
