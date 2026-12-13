// The production build fills in the release fingerprint and asset list.
const prefix = 'system-reawaken:' + self.registration.scope + ':';
const cacheName = prefix + '__BUILD_ID__';
const assets = /* BUILD_ASSETS */ ['./index.html', './manifest.json'];
const urls = new Set(assets.map(asset => new URL(asset, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    assets.map(asset => new Request(new URL(asset, self.registration.scope), { cache: 'reload' }))
  )));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const nav = req.mode === 'navigate' && req.url.startsWith(self.registration.scope);
  if (!nav && !urls.has(req.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(nav ? new URL('index.html', self.registration.scope).href : req) || fetch(req);
  })());
});
