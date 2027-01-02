const CACHE = 'sleight-school-v9';
const ASSETS = [
  './skills.js', './spectator.js', './coach.js', './profile.js', './effects.js',
  './skills.css', './spectator.css', './coach.css', './profile.css', './effects.css',
  './assets/deal.wav', './assets/reveal.wav', './assets/shuffle.wav',
  './progress.js', './key-card.js', './drills.js', './recall.js', './rehearsal.js', './hands.js', './narration.js', './school.js',
  './school.css', './key-card.css', './drills.css', './recall.css', './hands.css', './rehearsal.css',
  './assets/voice/t1.mp3', './assets/voice/t206.mp3', './assets/voice/t65.mp3', './assets/voice/t4.mp3', './assets/voice/t10.mp3',
  './', './index.html', './styles.css', './lessons.css', './anims.js',
  './checks.js', './syllabus.js', './app.js', './board-guides.js', './lessons.js', './manifest.json',
  './assets/dealing-grip.svg', './assets/dealing-thumb.svg', './assets/back.svg', './assets/grain.svg', './assets/hand.svg', './assets/icon.svg',
  './assets/Inter.woff2', './assets/Fraunces.woff2', './assets/Caveat.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => /^sleight-school-v\d+$/.test(name) && name !== CACHE);
    await Promise.all(old.map(name => caches.delete(name)));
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
