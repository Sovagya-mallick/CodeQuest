// CodeQuest service worker (LLD section 13.6). Hand-written instead of Serwist:
// the app only needs an offline page and a cache for hashed static assets.
//
// - API calls (another origin) and analytics go straight to the network.
// - /_next/static/* (content-hashed, never changes): cache first.
// - Page navigations: network only; offline → the cached /offline page.
// Bump VERSION when this file changes so old caches are dropped.
const VERSION = 'v1';
const STATIC_CACHE = `codequest-static-${VERSION}`;
const SHELL_CACHE = `codequest-shell-${VERSION}`;
const SHELL = ['/offline', '/icons/icon-192.png', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('codequest-') && key !== STATIC_CACHE && key !== SHELL_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API, analytics, error reporting

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match('/offline')) ?? Response.error()),
    );
  }
});
