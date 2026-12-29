'use strict';

const CACHE_NAME = 'axel-dragpass-shell-v17';
const APP_ROOT = new URL('./', self.location.href).href;
const APP_INDEX = new URL('./index.html', self.location.href).href;
const APP_SHELL = [
  APP_ROOT,
  APP_INDEX,
  new URL('./manifest.webmanifest', self.location.href).href,
  new URL('./icon.svg', self.location.href).href,
  new URL('./icon-192.png', self.location.href).href,
  new URL('./icon-512.png', self.location.href).href,
  new URL('./apple-touch-icon.png', self.location.href).href,
  new URL('./storage-write-queue.js', self.location.href).href,
  new URL('./backup-import-plan.js', self.location.href).href,
  new URL('./session-plan.js', self.location.href).href,
  new URL('./timed-set.js', self.location.href).href,
  new URL('./history-csv.js', self.location.href).href,
  new URL('./analytics.js', self.location.href).href,
  new URL('./charts.js', self.location.href).href,
  new URL('./data-repo.js', self.location.href).href,
  new URL('./styles.css', self.location.href).href,
  new URL('./app.js', self.location.href).href
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('axel-dragpass-shell-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !APP_SHELL.includes(request.url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
              caches.open(CACHE_NAME)
                .then((cache) => cache.put(APP_INDEX, copy))
                .catch((error) => console.error('Could not update the offline app cache.', error));
          }
          return response;
        })
        .catch(() => caches.match(APP_INDEX).then((cached) => cached || caches.match(APP_ROOT)))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ('focus' in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(APP_ROOT);
      })
  );
});
