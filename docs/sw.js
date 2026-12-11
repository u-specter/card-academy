/* Карточная академия — service worker: офлайн-режим */
const CACHE = 'card-academy-v16';
const ASSETS = [
  './src/config.js',
  './src/net.js',
  './src/cloud.js',
  './src/ai.js',
  './src/billing.js',
  './src/entitlement.js',
  './src/confetti.js',
  './src/engines/durak-online.js',
  './',
  './index.html',
  './manifest.webmanifest',
  './src/styles.css',
  './src/main.js',
  './src/app.js',
  './src/cards.js',
  './src/curriculum.js',
  './src/ui.js',
  './src/screens.js',
  './src/render.js',
  './src/engines/durak.js',
  './src/engines/bura.js',
  './src/engines/kozel.js',
  './src/engines/tysiacha.js',
  './assets/game-durak.jpg',
  './assets/game-kozel.jpg',
  './assets/game-tysiacha.jpg',
  './assets/game-bura.jpg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* сеть в приоритете (чтобы обновления доезжали), кэш — как офлайн-запас */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((hit) => hit || caches.match('./index.html')))
  );
});
