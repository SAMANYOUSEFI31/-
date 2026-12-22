// Bushido Discipline OS - Service Worker
// Build id token below is stamped by the Vite bushido-sw-build plugin on every deploy.
const SW_VERSION = '__BUSHIDO_BUILD_ID__';
const STATIC_CACHE_NAME = 'bushido-static-' + SW_VERSION;
const RUNTIME_CACHE_NAME = 'bushido-runtime-' + SW_VERSION;

// Every script and style of this build, stamped by the same plugin. With all of them saved at
// install, a page of this build keeps opening every section after a later deploy removed its
// files from the server, and offline too (ADR-045).
const BUILD_ASSETS = ['__BUSHIDO_BUILD_ASSETS__'];
/** A navigation that gets no answer for this long opens the saved shell instead. */
const NAVIGATION_TIMEOUT_MS = 5000;

const PRECACHE_ASSETS = [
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

// Install: precache the app shell, then WAIT. The page decides when this
// worker takes over (swUpdateManager, ADR-028): immediately when the page
// already runs this build, otherwise at a safe moment while the app is hidden.
// A first install (no previous worker) activates on its own.
//
// The shell and its files are one set: if any of them cannot be saved, the
// install fails, the previous worker stays, and the browser tries again later.
async function precacheBuild(cache) {
  const shell = await fetch('/index.html', { cache: 'no-cache' });
  if (!shell.ok) throw new Error('[PWA] shell unavailable: ' + shell.status);
  const html = await shell.clone().text();
  if (!html.includes('data-bushido-build="' + SW_VERSION + '"')) {
    throw new Error('[PWA] shell belongs to another build');
  }
  await Promise.all(
    BUILD_ASSETS.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('[PWA] build file unavailable: ' + url);
      }
      await cache.put(url, response);
    })
  );
  await cache.put('/index.html', shell);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then(async (cache) => {
      try {
        await precacheBuild(cache);
      } catch (err) {
        await caches.delete(STATIC_CACHE_NAME);
        throw err;
      }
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
    })
  );
});

// Network first; the saved shell when the network fails, errors or does not answer in time.
// The shell is only ever the one saved at install, so it always matches the saved files.
async function openShell(request) {
  const network = fetch(request, { cache: 'no-store' });
  const cache = await caches.open(STATIC_CACHE_NAME);
  const saved = await cache.match('/index.html');
  if (!saved) return network;
  const answered = network.then(
    (response) => (response.status >= 500 ? saved : response),
    () => saved
  );
  const timedOut = new Promise((resolve) => setTimeout(() => resolve(saved), NAVIGATION_TIMEOUT_MS));
  return Promise.race([answered, timedOut]);
}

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

// Listen for messages from the page (SKIP_WAITING, CHECK_VERSION)
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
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
    event.respondWith(openShell(request));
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
      caches.match(request, { ignoreVary: true }).then((cached) => {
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

  // 4. Other Static Assets (Images, Icons, Manifest): Stale-While-Revalidate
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
