// service-worker.js — Enables offline-first behavior (the PWA equivalent of
// URLCache in the native spec). Caches the app shell; runtime data caching is
// handled separately in IndexedDB (db.js) per the free-plan request discipline.

const CACHE_NAME = 'tacticoach-free-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './db.js',
  './api-client.js',
  './coach-assistant.js',
  './tactical-board.js',
  './mock-data.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Cache-first for the app shell; network requests to a backend proxy (if configured)
// are NOT intercepted here — they go straight through, so 429/limit responses from
// your own backend are seen and handled by api-client.js as intended.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.includes('/api/')) {
    return; // let backend proxy calls pass through untouched
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match('./index.html')))
  );
});
