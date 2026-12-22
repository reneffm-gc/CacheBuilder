const SHELL_CACHE = 'cb-shell-v1';
const MEDIA_CACHE = 'cb-game-media-v1';
const TILE_CACHE = 'cb-map-tiles-v1';
const SPA_SHELL_KEY = '/__cb_spa_shell__';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith('cb-shell-') &&
                key !== SHELL_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // API-Aufrufe nicht durch den Service Worker cachen (App + Outbox regeln das)
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return;
  }

  // OpenStreetMap-, OpenTopoMap- und Satelliten-Kartenkacheln (Cache-first)
  if (
    url.hostname === 'tile.openstreetmap.org' ||
    url.hostname.endsWith('.tile.openstreetmap.org') ||
    url.hostname.endsWith('.tile.opentopomap.org') ||
    url.hostname === 'server.arcgisonline.com'
  ) {
    const isOsm =
      url.hostname === 'tile.openstreetmap.org' ||
      url.hostname.endsWith('.tile.openstreetmap.org');
    const canonicalKey = isOsm ? `https://tile.openstreetmap.org${url.pathname}` : req.url;
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(canonicalKey);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === 'opaque') {
            await cache.put(canonicalKey, res.clone());
          }
          return res;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Spiel-Medien (Bilder & Audio unter /storage/)
  if (url.origin === self.location.origin && url.pathname.startsWith('/storage/')) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(req, res.clone());
          }
          return res;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // App-Assets (Cache-first)
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname === '/favicon.svg' ||
      url.pathname === '/manifest.webmanifest')
  ) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(req, res.clone());
          }
          return res;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // HTML-Navigation (Network-first mit SPA-Shell-Fallback für Offline-Start)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(req, res.clone());
            await cache.put(SPA_SHELL_KEY, res.clone());
          }
          return res;
        } catch {
          return (
            (await cache.match(req)) ||
            (await cache.match(SPA_SHELL_KEY)) ||
            (await cache.match('/')) ||
            Response.error()
          );
        }
      })
    );
  }
});
