// Keep this generation in sync with the offline-ready key in app-state.tsx.
const CACHE = 'coursebound-textbook-v3';
const SHELL = new URL('./', self.registration.scope).href;
const isMediaPath = (pathname) => /\.(mp4|webm|mov|m4v|mp3|m4a|ogg|wav)$/i.test(pathname);

function unavailable() {
  return new Response('This version is not available offline. Reconnect and prepare offline again.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('coursebound-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()),
));

self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'PRECACHE') return;
  const urls = (e.data.urls || []).filter((value) => {
    try { return typeof value === 'string' && !isMediaPath(new URL(value, self.location.origin).pathname); }
    catch (_) { return false; }
  });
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
  // Large recordings are streamed by the browser, never cached as HTML or
  // downloaded in full by offline preparation.
  if (isMediaPath(url.pathname) || req.destination === 'video' || req.destination === 'audio') return;
  // An embedded/opened PDF is also a navigation. It must never replace the
  // application's HTML shell or receive that shell as its offline fallback.
  if (req.mode === 'navigate' && !url.pathname.toLowerCase().endsWith('.pdf')) {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) { const cp = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(SHELL, cp))); }
          return r;
        })
        .catch(async () => (await (await caches.open(CACHE)).match(SHELL)) || unavailable()),
    );
    return;
  }
  e.respondWith(
    fetch(req)
      .then((r) => { if (r.status === 200) { const cp = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(req, cp))); } return r; })
      // Vite's ?v= and ?t= identify different module instances. Ignoring them can
      // load two React runtimes in one page and make hooks fail with a null dispatcher.
      .catch(async () => (await (await caches.open(CACHE)).match(req)) || unavailable()),
  );
});
