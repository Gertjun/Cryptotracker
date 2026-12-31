// Service worker: app werkt offline; koersen en GitHub-sync gaan altijd via het netwerk.
const CACHE = 'crypto-portfolio-5.8.1-core1.6.1';
const PRECACHE = [
  "index.html",
  "app.js",
  "js/financial-fifo.js",
  "js/financial-cash.js",
  "js/financial-valuation.js",
  "js/financial-validation.js",
  "js/financial-performance.js",
  "js/financial-risk.js",
  "js/financial-reporting.js",
  "js/financial-alerts.js",
  "manifest.json",
  "icon.svg",
  "icon-180.png",
  "icon-192.png",
  "icons/icon-192.png",
  "icon-512.png",
  "js/bootstrap.js",
  "js/core/legacy-adapter.js",
  "js/core/runtime.js",
  "js/config.js",
  "js/payload-validation.js",
  "js/legacy-archive.js",
  "core-manifest.json",
  "pwa-core.lock.json",
  "css/base.css",
  "css/design-tokens.css",
  "css/content-layout.css",
  "js/core/biometric-factory.js",
  "js/core/biometric.js",
  "js/core/crypto.js",
  "js/core/deletions.js",
  "js/core/device-pairing.js",
  "js/core/dom.js",
  "js/core/github.js",
  "js/core/nav.js",
  "js/core/pair.js",
  "js/core/pairing-ui.js",
  "js/core/qrcode.js",
  "js/core/records.js",
  "js/core/session-lock-factory.js",
  "js/core/session-lock.js",
  "js/core/shell.js",
  "js/core/sync-factory.js",
  "js/core/sync.js",
  "js/core/ui.js",
  "js/core/vault-factory.js",
  "js/core/vault.js"
];
const SHELL = PRECACHE;
const CACHE_PREFIX = 'crypto-portfolio-';
const scopedURL = path => new URL(path, self.registration.scope).href;
const shellURLs = new Set(SHELL.map(scopedURL));

self.addEventListener('install', e => {
  // cache: 'reload' = altijd vers van de server, niet uit de browsercache (GitHub Pages laat bestanden 10 minuten bewaren)
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), navigation = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Alleen de eigen app-shell en navigatie binnen de eigen scope behandelen.
  if (!url.href.startsWith(self.registration.scope)) return;
  if (!navigation && !shellURLs.has(url.href)) return;
  const req = navigation
    ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(e.request, { cache: 'no-cache' });
  const fallback = async () => {
    try {
      const c = await caches.open(CACHE);
      const cached = await c.match(e.request);
      if (cached) return cached;
      if (navigation) return await c.match(scopedURL('index.html')) || Response.error();
    } catch {}
    return Response.error();
  };
  // Foutieve netwerkresponses mogen een bruikbare cache niet overschrijven.
  e.respondWith((async () => {
    let res;
    try { res = await fetch(req); } catch { return fallback(); }
    const html = (res.headers.get('content-type') || '').toLowerCase().includes('text/html');
    if (!res.ok || (navigation ? !html : html && url.pathname.endsWith('.js'))) {
      const cached = await fallback();
      return cached.type !== 'error' ? cached : res;
    }
    if (res.status === 200 && !res.redirected && (navigation || shellURLs.has(url.href))) {
      // Wacht op cache-opslag; een opslagfout mag de netwerkresponse niet blokkeren.
      try { const c = await caches.open(CACHE); await c.put(e.request, res.clone()); } catch {}
    }
    return res;
  })());
});
// App-specific window check for legacy archive operations.
self.addEventListener('message', e => {
  if (e.data?.type !== 'CPT_ARCHIVE_CHECK_WINDOWS') return;

  const port = e.ports?.[0];
  if (!port) return;

  e.waitUntil((async () => {
    try {
      const source = e.source;
      const scope = self.registration.scope;

      if (
        !source?.id ||
        !source.url?.startsWith(scope)
      ) {
        throw new Error('Invalid requesting client');
      }

      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const ownWindows = windows.filter(
        client => client.url.startsWith(scope)
      );

      const requesterPresent = ownWindows.some(
        client => client.id === source.id
      );

      port.postMessage({
        type: 'CPT_ARCHIVE_WINDOWS_RESULT',
        ok: requesterPresent,
        otherWindows: ownWindows.filter(
          client => client.id !== source.id
        ).length,
      });
    } catch {
      port.postMessage({
        type: 'CPT_ARCHIVE_WINDOWS_RESULT',
        ok: false,
      });
    }
  })());
});