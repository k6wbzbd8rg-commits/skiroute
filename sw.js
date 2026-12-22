/* Offline-Grundgerüst: App-Dateien zwischenspeichern, Daten bei Bedarf */
const V = 'sr-v1';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'i18n.js', 'maplibre-gl.js', 'maplibre-gl.css', 'icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const isData = u.pathname.includes('/data/') || u.pathname.includes('/tiles/');
  if (isData) e.respondWith(caches.open(V + '-data').then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  else e.respondWith(fetch(e.request).then((r) => { const cl = r.clone(); caches.open(V).then((c) => c.put(e.request, cl)); return r; }).catch(() => caches.match(e.request)));
});
