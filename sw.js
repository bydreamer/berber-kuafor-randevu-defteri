/* Offline shell: precache the app files, serve only from the cache (no network calls). A miss is an error, because every file is precached. Bump VERSION when any file changes (tests/static.test.js enforces it with a content hash). */
var VERSION = 'rd-v6';
var FILES = [
  './', 'index.html', 'app.js', 'manifest.webmanifest', 'css/app.css',
  'core/id.js', 'core/money.js', 'core/dates.js', 'core/text.js', 'core/services.js', 'core/book.js', 'core/customers.js', 'core/nudge.js', 'core/backup.js', 'core/repo.js',
  'data/memory-store.js', 'data/idb-store.js',
  'ui/dom.js', 'ui/services.js', 'ui/backup.js', 'ui/appointment.js', 'ui/customers.js', 'ui/day.js', 'ui/week.js', 'ui/screens.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return Promise.all(FILES.map(function (f) { return c.add(new Request(f, { cache: 'reload' })); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); }));
});
