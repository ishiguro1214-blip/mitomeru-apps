/* Service Worker for 認める指導・実践アプリセット (100% Offline PWA) */
const CACHE_NAME = 'mitomeru-ipad-pwa-2026.12.10-v17';
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./triangle-school.html",
  "./triangle-nursery.html",
  "./arunai-school.html",
  "./arunai-kids.html",
  "./aruaru-board.html",
  "./guide-triangle-school.html",
  "./guide-triangle-nursery.html",
  "./guide-triangle-theory.html",
  "./guide-arunai-school.html",
  "./guide-arunai-kids.html",
  "./ipad-setup-guide.html",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const isHtml = event.request.mode === 'navigate' || reqUrl.pathname.endsWith('.html') || reqUrl.pathname.endsWith('/');

  if (isHtml) {
    // Network-first with fast 1.8s timeout -> instant offline cache fallback
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const finish = (resp) => {
          if (!settled) {
            settled = true;
            resolve(resp);
          }
        };
        const timer = setTimeout(() => {
          caches.match(event.request, { ignoreSearch: true }).then((cached) => {
            if (cached) finish(cached);
          });
        }, 1800);

        fetch(event.request)
          .then((resp) => {
            clearTimeout(timer);
            if (resp && resp.ok && resp.type === 'basic') {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            finish(resp);
          })
          .catch(() => {
            clearTimeout(timer);
            caches.match(event.request, { ignoreSearch: true }).then((cached) => {
              if (cached) return finish(cached);
              caches.match('./index.html', { ignoreSearch: true }).then((idx) => {
                finish(idx || new Response('オフラインのため読み込めません', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
              });
            });
          });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return resp;
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'GET_CACHE_STATUS') {
    caches.open(CACHE_NAME).then((cache) => cache.keys()).then((keys) => {
      event.ports[0]?.postMessage({
        cacheName: CACHE_NAME,
        cachedCount: keys.length,
        totalCount: PRECACHE_URLS.length,
        ready: keys.length >= PRECACHE_URLS.length
      });
    });
  } else if (event.data.type === 'FORCE_REFRESH') {
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        PRECACHE_URLS.map((u) =>
          fetch(u, { cache: 'reload' }).then((r) => r.ok ? cache.put(u, r) : null).catch(() => null)
        )
      ))
      .then(() => {
        event.ports[0]?.postMessage({ refreshed: true });
      });
  }
});
