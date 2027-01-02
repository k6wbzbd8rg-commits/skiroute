/* Offline-Grundgerüst: App-Dateien zwischenspeichern, Daten bei Bedarf */
const V = 'sr-v48'; // bei jeder Änderung an den App-Dateien erhöhen, sonst bleibt die gespeicherte Fassung alt
const DATA = 'sr-v1-data'; // Tourendaten bleiben bei App-Updates gespeichert
const KARTE = 'sr-karte-1'; // vom Nutzer gespeicherte Hintergrundkarte (offline.js)
const CORE = ['./', 'index.html', 'touren/', 'touren/index.html', 'touren/icon.svg', 'recht.html', 'style.css', 'theme.js', 'apps.js', 'native.js', 'luft.js', 'app.js', 'planner.js', 'status.js', 'open.js', 'plan-ui.js', 'plan-pdf.js', 'share.js', 'safety.js', 'outlook.js', 'gorges.js', 'closures.js', 'gpx.js', 'offline.js', 'sichern.js', 'track.js', 'voice.js', 'replay.js', 'tours.js', 'gebiete.js', 'config.js', 'account.js', 'social.js', 'live.js', 'melden.js', 'i18n.js', 'maplibre-gl.js', 'maplibre-gl.css', 'icon.svg'];
const CORE_URLS = new Set(CORE.map((u) => new URL(u, self.registration.scope).href));
const WAIT = 3000;             // so lange darf das Netz brauchen, danach startet die gespeicherte Fassung
const fromCache = new Set();   // Seiten, die gespeichert gestartet sind: alle ihre Dateien kommen aus derselben Fassung
/* Cloudflare leitet index.html auf den Ordner um. Eine umgeleitete Antwort darf der Browser nicht als Seite zeigen, deshalb neu verpacken. */
async function keepCore(c, u) {
  const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok) throw new Error(`${u}: ${r.status}`);
  return c.put(u, r.redirected ? new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }) : r);
}
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(CORE.map((u) => keepCore(c, u)))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== DATA && k !== KARTE && k !== 'sr-status').map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const isData = u.pathname.includes('/data/') || u.pathname.includes('/tiles/');
  if (isData) e.respondWith(caches.open(DATA).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  else e.respondWith(appFile(e, u));
});
/* App-Datei: zuerst das Netz, bei schwachem Empfang, Ausfall oder Serverfehler die gespeicherte Fassung */
async function appFile(e, u) {
  const url = u.origin + u.pathname, core = CORE_URLS.has(url), page = e.request.mode === 'navigate';
  const c = await caches.open(V), saved = await c.match(url);
  if (saved && !page && fromCache.has(e.clientId)) return saved;
  const stop = new AbortController(); // hängende Anfragen beenden, sonst blockieren sie die nächsten
  const net = fetch(e.request, { signal: stop.signal }).then(async (r) => {
    if (!r.ok || r.redirected) return r; if (!core) { c.put(url, r.clone()); return r; }
    return new Response(await r.arrayBuffer(), { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }); // ganz laden, sonst bleibt eine Datei mittendrin hängen
  });
  if (!saved) return net;
  const tm = setTimeout(() => stop.abort(), WAIT);
  const r = await net.catch(() => null); clearTimeout(tm);
  if (r && (r.ok || r.type === 'opaqueredirect')) return r; // auch bei 404 lieber die gespeicherte Fassung
  if (page && e.resultingClientId) fromCache.add(e.resultingClientId);
  return saved;
}
/* Lawinenwarnung angetippt: App nach vorn holen */
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = e.notification.data || './'; e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => { const c = l.find((x) => x.url.replace(/(index\.html)?([?#].*)?$/, '') === url); return c ? c.focus() : self.clients.openWindow(url); })); });
