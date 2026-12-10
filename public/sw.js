// Bushido Discipline OS - Service Worker
// Build id token below is stamped by the Vite bushido-sw-build plugin on every deploy.
const SW_VERSION = '__BUSHIDO_BUILD_ID__';
const STATIC_CACHE_NAME = 'bushido-static-' + SW_VERSION;
const RUNTIME_CACHE_NAME = 'bushido-runtime-' + SW_VERSION;

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/boot-shell.css',
  '/boot-shell.js',
  '/favicon.svg',
  '/icon-192.svg',
  '/icon-512.svg',
  '/icon-maskable.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/brand/bushido-mark-white.svg'
];

// Install: Precache App Shell, then skipWaiting so a new deploy can claim
// clients stuck on an older waiting worker / broken update prompt.
// The page still gates location.reload on offline-queue safety (see swUpdateManager).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'no-cache' });
            if (response && response.ok) {
              await cache.put(url, response);
            }
          } catch (err) {
            console.warn('[PWA] Precache item skip:', url, err);
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

// Activate: Clean up old caches from previous builds, then claim clients.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE_NAME && key !== RUNTIME_CACHE_NAME)
          .map((key) => {
            console.log('[PWA] Purging outdated cache:', key);
            return caches.delete(key);
          })
      );
    }).then(() => self.clients.claim())
  );
});

// Listen for messages from the page (SKIP_WAITING, CLEAR_CACHE, CHECK_VERSION)
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data.type === 'CLEAR_CACHE') {
    caches.keys().then((keys) => {
      return Promise.all(keys.map((k) => caches.delete(k)));
    });
  }
  if (event.data.type === 'CHECK_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({
      type: 'SW_VERSION_RESPONSE',
      version: SW_VERSION,
      staticCache: STATIC_CACHE_NAME,
      runtimeCache: RUNTIME_CACHE_NAME
    });
  }
});

// Fetch: Multi-strategy caching dispatch
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Bypass non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Never cache the service worker script itself
  if (url.pathname === '/sw.js') {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Bypass Vite dev server internal assets, dev modules, and HMR requests
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.includes('.vite/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('import') ||
    url.pathname.includes('hot-update')
  ) {
    return;
  }

  // 1. API Requests: Network Only with Graceful Offline JSON Fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            offline: true,
            error: 'اینترنت قطع است. داده‌ها در حافظه محلی دستگاه محفوظ هستند.'
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
          }
        );
      })
    );
    return;
  }

  // 2. Navigation Requests (HTML entry points): Network-First with Cache Fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(STATIC_CACHE_NAME).then((cache) => {
              cache.put(request, copy);
              cache.put('/index.html', copy.clone());
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request, { ignoreSearch: true });
          if (cached) return cached;
          const indexCached = await caches.match('/index.html', { ignoreSearch: true });
          if (indexCached) return indexCached;
          return caches.match('/', { ignoreSearch: true });
        })
    );
    return;
  }

  // 3. Same-Origin Scripts & Styles (Vite hashed bundles): Cache-First for hashed /assets/, Network-First otherwise
  const isHashedAsset =
    url.origin === self.location.origin && url.pathname.startsWith('/assets/');

  const isScriptOrStyle =
    url.origin === self.location.origin && (
      request.destination === 'script' ||
      request.destination === 'style' ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css')
    );

  if (isHashedAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            !networkResponse.headers.get('content-type')?.includes('text/html')
          ) {
            const copy = networkResponse.clone();
            caches.open(RUNTIME_CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        }).catch(() => new Response('Asset offline unavailable', { status: 503 }));
      })
    );
    return;
  }

  if (isScriptOrStyle) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            !networkResponse.headers.get('content-type')?.includes('text/html')
          ) {
            const copy = networkResponse.clone();
            caches.open(RUNTIME_CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response('Asset offline unavailable', { status: 503 });
        })
    );
    return;
  }

  // 4. External Fonts & CDN Styles: Stale-While-Revalidate
  const isExternalFontOrStyle =
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('gstatic.com') ||
    request.destination === 'font';

  if (isExternalFontOrStyle) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
              const copy = networkResponse.clone();
              caches.open(RUNTIME_CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  // 5. Other Static Assets (Images, Icons, Manifest): Stale-While-Revalidate
  // Manifest uses network-first preference via no-cache fetch when uncached.
  const isStaticMedia =
    url.origin === self.location.origin && (
      request.destination === 'image' ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.json') ||
      url.pathname.endsWith('.ico')
    );

  if (isStaticMedia) {
    const isManifest = url.pathname.endsWith('manifest.json');
    if (isManifest) {
      event.respondWith(
        fetch(request, { cache: 'no-cache' })
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const copy = networkResponse.clone();
              caches.open(STATIC_CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return networkResponse;
          })
          .catch(async () => {
            const cached = await caches.match(request);
            return cached || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
          })
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          fetch(request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                caches.open(STATIC_CACHE_NAME).then((cache) => cache.put(request, networkResponse));
              }
            })
            .catch(() => {});
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(STATIC_CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Default: Network fetch
  event.respondWith(fetch(request));
});
