/* Offline-Grundgerüst: App-Dateien zwischenspeichern, Daten bei Bedarf */
const V = 'sr-v12';
const DATA = 'sr-v1-data'; // Tourendaten bleiben bei App-Updates gespeichert
const CORE = ['./', 'index.html', 'touren/', 'touren/index.html', 'touren/icon.svg', 'style.css', 'apps.js', 'app.js', 'planner.js', 'status.js', 'plan-ui.js', 'plan-pdf.js', 'share.js', 'safety.js', 'gorges.js', 'closures.js', 'track.js', 'replay.js', 'i18n.js', 'maplibre-gl.js', 'maplibre-gl.css', 'icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== DATA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const isData = u.pathname.includes('/data/') || u.pathname.includes('/tiles/');
  if (isData) e.respondWith(caches.open(DATA).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  else e.respondWith(fetch(e.request).then((r) => { const cl = r.clone(); caches.open(V).then((c) => c.put(e.request, cl)); return r; }).catch(() => caches.match(e.request)));
});
/* Lawinenwarnung angetippt: App nach vorn holen */
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = e.notification.data || './'; e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => { const c = l.find((x) => x.url.replace(/(index\.html)?([?#].*)?$/, '') === url); return c ? c.focus() : self.clients.openWindow(url); })); });
