// Reminders in the service worker (workbox-config.js puts this file into sw.js): shows a message sent to this device
// and opens its page on a tap. The message is written by Kompas itself (src/reminders/device.ts).
const HOME = `${self.location.origin}/kompas/`;

self.addEventListener('push', (e) => {
  let n = {};
  try {
    n = e.data.json().notification || {};
  } catch {
    // Shown all the same: iOS ends the subscription of an app that stays silent.
  }
  e.waitUntil(
    self.registration.showNotification(n.title || 'Kompas', {
      body: n.body || '',
      tag: n.tag,
      icon: '/kompas/icon-192.png',
      data: { url: n.navigate },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const asked = e.notification.data && e.notification.data.url;
  const url = typeof asked === 'string' && asked.startsWith(HOME) ? asked : HOME;
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (open) => {
      if (!open.length) return self.clients.openWindow(url);
      // An open Kompas goes there by itself: loading it again could lose what is being written.
      await open[0].focus();
      open[0].postMessage({ kompasOpen: '/' + url.slice(HOME.length) });
    }),
  );
});
