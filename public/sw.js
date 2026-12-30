// Immutable hash-only asset cache: NEVER cache index.html, API, WebSocket, or account traffic.
const CACHE_NAME = 'arcane-immutable-v1';
const MAX_IMMUTABLE_ENTRIES = 120;
const scope = new URL(self.registration.scope);
const ASSETS_PREFIX = scope.pathname + 'assets/';
const CATALOG_PATH = scope.pathname + 'data/card-catalog.json';

function isImmutableAssetRequest(request, url) {
  if (request.method !== 'GET' || request.mode === 'navigate') return false;
  if (url.origin !== scope.origin) return false;
  if (url.pathname.startsWith(ASSETS_PREFIX)) return true;
  if (url.pathname === CATALOG_PATH && url.searchParams.has('v')) return true;
  return false;
}

async function pruneOldCatalogAndOverflow(cache, currentUrl) {
  const keys = await cache.keys();
  // Remove superseded card-catalog.json?v=<old> entries immediately
  if (currentUrl.pathname === CATALOG_PATH) {
    for (const req of keys) {
      const u = new URL(req.url);
      if (u.pathname === CATALOG_PATH && u.search !== currentUrl.search) {
        await cache.delete(req);
      }
    }
  }
  const remaining = await cache.keys();
  if (remaining.length > MAX_IMMUTABLE_ENTRIES) {
    const excess = remaining.length - MAX_IMMUTABLE_ENTRIES;
    for (let i = 0; i < excess; i += 1) {
      await cache.delete(remaining[i]);
    }
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Offline fallback for top-level navigation (never cache HTML)
  if (
    request.mode === 'navigate' &&
    request.method === 'GET' &&
    url.origin === scope.origin &&
    !url.search &&
    (url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html')
  ) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            '<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arcane TCG</title><body style="background:#0e0a08;color:#fce3ad;font:18px system-ui;padding:2rem"><h1>Arcane TCG</h1><p>เชื่อมต่ออินเทอร์เน็ตเพื่อเปิดเกม</p><p lang="en">Connect to the internet to start the game.</p><a style="color:#fce3ad" href="./">ลองอีกครั้ง / Retry</a></body></html>',
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
            },
          ),
      ),
    );
    return;
  }

  // Cache-first strictly for content-hashed /assets/* and versioned /data/card-catalog.json?v=*
  if (!isImmutableAssetRequest(request, url)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        void cache
          .put(request, response.clone())
          .then(() => pruneOldCatalogAndOverflow(cache, url))
          .catch(() => undefined);
      }
      return response;
    }),
  );
});
