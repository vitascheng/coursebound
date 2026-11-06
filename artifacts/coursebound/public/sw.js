const CACHE = 'coursebound-textbook-v2';
const SHELL = new URL('./', self.registration.scope).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('coursebound-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()),
));

self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'PRECACHE') return;
  const urls = e.data.urls || [];
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      let ok = 0;
      for (const u of urls) {
        try {
          const r = await fetch(u, { cache: 'reload' });
          if (r.ok) { await c.put(u === SHELL ? SHELL : u, r); ok++; }
        } catch (_) { /* skip */ }
      }
      if (e.source) e.source.postMessage({ type: 'PRECACHE_DONE', ok, total: urls.length });
    }),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(SHELL, cp)); return r; })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }
  e.respondWith(
    fetch(req)
      .then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: false }).then((m) => m || caches.match(req, { ignoreSearch: true }))),
  );
});
