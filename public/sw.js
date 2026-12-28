// Notifications only. It never stores pages, so the app is always the newest version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* show the fallback */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Dingers Only', { body: m.body || '', tag: m.tag, icon: '/icon-192.png', data: { url: m.url || '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (open) => {
    const c = open[0];
    if (!c) return self.clients.openWindow(url.href);
    await c.focus();
    c.postMessage({ go: url.hash });
  }));
});
