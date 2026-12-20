// Installation only: never pre-cache the game, cards, or account traffic.
const scope = new URL(self.registration.scope);
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.mode !== 'navigate' || request.method !== 'GET' ||
      url.origin !== scope.origin || url.search ||
      (url.pathname !== scope.pathname && url.pathname !== scope.pathname + 'index.html')) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arcane TCG</title><body style="background:#0e0a08;color:#fce3ad;font:18px system-ui;padding:2rem"><h1>Arcane TCG</h1><p>เชื่อมต่ออินเทอร์เน็ตเพื่อเปิดเกม</p><p lang="en">Connect to the internet to start the game.</p><a style="color:#fce3ad" href="./">ลองอีกครั้ง / Retry</a></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )));
});
