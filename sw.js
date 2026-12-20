const CACHE_PREFIX = 'sayr-optic-';
const CACHE_NAME = 'sayr-optic-v6';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/samples/optic-ref-gliss.wav',
  './assets/samples/optic-ref-microtonal.wav',
  './src/main.js',
  './src/styles.css',
  './src/core/wav-encoder.js',
  './src/dsp/optic-score-model.js',
  './src/dsp/optic-demo-presets.js',
  './src/dsp/sayr-optic-processor.js',
  './src/ui/optic-canvas.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
