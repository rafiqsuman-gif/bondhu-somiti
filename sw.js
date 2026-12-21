const CACHE_NAME = 'bondhu-sanchoy-v45';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './kalpurush.ttf',
  './logo.png',
  './signature.png',
  './savings-icon-64.png',
  './savings-icon.png',
  './favicon-64.png',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Google লগইন ও Drive API কখনো ক্যাশ করা যাবে না (পুরোনো backup ফেরত আসতে পারে)
const NO_CACHE_HOSTS = ['www.googleapis.com', 'accounts.google.com', 'oauth2.googleapis.com'];

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || NO_CACHE_HOSTS.includes(url.hostname)) {
    return; // সরাসরি নেটওয়ার্কে যাবে
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        const copy = response.clone();
        if (event.request.method === 'GET' && response.status === 200) {
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
