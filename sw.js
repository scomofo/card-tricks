const CACHE_PREFIX = 'sleight-school-';
const CACHE = CACHE_PREFIX + 'v5';
const ASSETS = [
  './', './index.html', './styles.css', './lessons.css', './anims.js',
  './checks.js', './app.js', './board-guides.js', './lessons.js', './manifest.json',
  './assets/back.svg', './assets/grain.svg', './assets/hand.svg', './assets/icon.svg',
  './assets/Inter.woff2', './assets/Fraunces.woff2', './assets/Caveat.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const oldCaches = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE);
    await Promise.all(oldCaches.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Only the small application shell belongs in Cache Storage. Photo boards use
// ordinary HTTP caching and have their own missing-image treatment in the reader.
self.addEventListener('fetch', e => {
  const request = e.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (!ASSETS.some(path => new URL(path, self.location.href).href === url.href)) return;

  const response = fetch(request);
  e.waitUntil(response.then(async result => {
    if (result.status === 200) {
      const copy = result.clone();
      const cache = await caches.open(CACHE);
      await cache.put(url.href, copy);
    }
  }).catch(() => {}));
  e.respondWith(response.catch(() => caches.match(url.href, {cacheName: CACHE})));
});
