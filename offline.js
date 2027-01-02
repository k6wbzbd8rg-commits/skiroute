'use strict';
/* Karte ohne Netz: Der Nutzer speichert einen Umkreis, danach kommen Hintergrundkarte, Pisten, Touren und Hangneigung dort vom Handy.
   OpenFreeMap erlaubt das ausdrücklich, höchstens 3000 Kacheln und 50 MB je Download, höchstens 4 Anfragen zugleich, vom Nutzer gestartet
   (openfreemap.org/tos, Stand 1.1.2027). Nicht dabei: Luftbild, Schummerung und alles, was sich täglich ändert (Lawinenlage, Wetter, offene Pisten). */
const OFF_HOST = 'https://tiles.openfreemap.org/', OFF_CACHE = 'sr-karte-1', OFF_DATA = 'sr-v1-data'; // beide Namen stehen auch in sw.js
const OFF_KM = 15, OFF_WIDE = 50, OFF_MAX = 5, OFF_TILES = 3000, OFF_BYTES = 50e6;
const canOffline = 'caches' in window;
const offAreas = () => { const l = store.get('sr.offline', []); return canOffline && Array.isArray(l) ? l.filter((x) => x && Array.isArray(x.c) && x.c.every(Number.isFinite)) : []; };
const offHere = (c) => offAreas().find((x) => c && hav(x.c, c) < 4000);
/* Die Adresse der Kacheln enthält das Datum der Kartendaten. Gespeichert wird ohne, sonst passt nach einer Woche nichts mehr. */
const offKey = (u) => u.replace(/(\/planet\/)[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '$1$2');

/* ---------- Karte liest zuerst das Gespeicherte ---------- */
let offMissed = false, offTimer = null;
const offRequest = (url) => (url.startsWith(OFF_HOST) && offAreas().length ? { url: url.replace('https://', 'karte://') } : undefined); // wer nichts speichert, für den bleibt alles wie vorher
const offSaved = async (url) => (canOffline ? (await caches.open(OFF_CACHE)).match(offKey(url)) : undefined);
maplibregl.addProtocol('karte', async (params, stop) => {
  const url = params.url.replace('karte://', 'https://'), list = /\/planet$/.test(url); // die Beschreibung der Kacheln lieber frisch
  const give = async (r) => ({ data: params.type === 'json' ? await r.json() : await r.arrayBuffer() });
  const saved = await offSaved(url).catch(() => undefined); if (saved && !list) return give(saved);
  try {
    const own = new AbortController(), end = () => own.abort(); stop.signal.addEventListener('abort', end); const tm = saved && setTimeout(end, 3000);
    const r = await fetch(url, { signal: own.signal }); if (!r.ok) throw new Error(`${r.status}: ${url}`);
    const out = await give(r); clearTimeout(tm); if (offMissed) offFresh(); return out;
  } catch (e) { if (saved && !stop.signal.aborted) return give(saved); if (!stop.signal.aborted) offMissed = true; throw e; }
});
/* Wieder Empfang: Kacheln nachholen, die vorher fehlten */
function offFresh() {
  offMissed = false; clearTimeout(offTimer);
  offTimer = setTimeout(() => { const s = mapReady && map.getSource('openmaptiles'); if (s?.url && s.setUrl) s.setUrl(s.url); }, 1500);
}
addEventListener('online', () => { if (offMissed) offFresh(); });
/* Kartenstil ohne Netz */
const offStyle = async () => { try { const r = await offSaved(STYLE_URL); return r ? await r.json() : null; } catch { return null; } };

/* ---------- Was zu einem Umkreis gehört ---------- */
function offBox(c, km) { const y = km / 111.3, x = y / Math.cos(c[1] * rad); return [c[0] - x, c[1] - y, c[0] + x, c[1] + y]; }
function offTiles(b, z) {
  const n = 2 ** z, X = (lon) => Math.floor((lon + 180) / 360 * n), Y = (lat) => Math.floor((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * n), out = [];
  for (let x = X(b[0]); x <= X(b[2]); x++) for (let y = Y(b[3]); y <= Y(b[1]); y++) out.push([z, x, y]);
  return out;
}
const offMapTiles = (c) => [...Array(15).keys()].flatMap((z) => offTiles(offBox(c, z > 10 ? OFF_KM : OFF_WIDE), z)); // weit herausgezoomt etwas mehr Umgebung
const offKeep = (c) => [...offMapTiles(c).map((p) => `${OFF_HOST}planet/${p.join('/')}.pbf`), ...offTiles(offBox(c, OFF_WIDE), 6).concat(...[0, 1, 2, 3, 4, 5].map((z) => offTiles(offBox(c, OFF_WIDE), z))).map((p) => `${OFF_HOST}natural_earth/ne2sr/${p.join('/')}.png`)];
/* Eigene Dateien: Pisten, Touren, Wege, Hangneigung und Höhen */
async function offOwn(c) {
  await gridReady; await loadTourIndex(); const b = offBox(c, OFF_KM), keys = keysFor(...b);
  const sets = ['places-2', 'cells-2', 'gebiete-1', 'orte-1', 'long', ...TOUR_SETS.map((s) => s + '_index'), 'w1_index', 'lawine-regionen-2', ...keys.flatMap((k) => ['c_' + k, 'z1_' + k, 'w1_' + k, ...TOUR_SETS.map((s) => s + '_' + k).filter((x) => tourKeys.has(x))])];
  return [...sets.map((n) => `data/${n}.json`), 'tiles/base.wasm', ...offTiles(b, 8).flatMap(([, x, y]) => [`tiles/${x}_${y}.wasm`, `tiles/dem_${x}_${y}.wasm`])].map((u) => new URL(u, document.baseURI).href);
}

/* ---------- Speichern ---------- */
let offJob = null;
async function offSave(area, step) {
  const job = (offJob = { stop: new AbortController() }), sig = job.stop.signal, old = offHere(area.c), t0 = Date.now(); if (old) area.c = old.c;
  const C = await caches.open(OFF_CACHE), D = await caches.open(OFF_DATA), part = store.get('sr.offlinePart', null), again = part && part.c.join() === area.c.join() && t0 - part.at < 86400000; // abgebrochen: nicht von vorn
  navigator.storage?.persist?.().catch(() => {}); if (!again) store.set('sr.offlinePart', { c: area.c, at: t0 });
  const get = async (u, miss) => { // bis zu drei Versuche, am Lift ist der Empfang wacklig
    for (let i = 0; ; i++) {
      if (sig.aborted) throw new Error('stop');
      try { const r = await fetch(u, { signal: AbortSignal.any ? AbortSignal.any([sig, AbortSignal.timeout(30000)]) : sig }); if (r.ok) return r; if (r.status === 404 && miss) return null; throw new Error(r.status); } catch (e) { if (sig.aborted || i > 1) throw e; await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); }
    }
  };
  let bytes = 0, mapBytes = 0;
  const keep = async (cache, key, r) => { const b = await r.arrayBuffer(); bytes += b.byteLength; if (cache === C && (mapBytes += b.byteLength) > OFF_BYTES) throw new Error('size'); await cache.put(key, new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } })); };
  const size = async (r) => { bytes += (await r.arrayBuffer()).byteLength; };
  /* Stil, Schrift und Zeichen */
  const style = await (await get(STYLE_URL)).json(), list = await (await get(style.sources.openmaptiles.url)).json(), tpl = list.tiles[0];
  const fonts = [...new Set(style.layers.flatMap((l) => (Array.isArray(l.layout?.['text-font']) ? [l.layout['text-font'].join(',')] : [])))];
  const own = await offOwn(area.c), tiles = offKeep(area.c); if (tiles.length > OFF_TILES) throw new Error('size');
  const todo = [
    ...own.map((u) => async () => { const r = await D.match(u); if (r) return size(r); const n = await get(u, true); if (n) await keep(D, u, n); }),
    ...fonts.flatMap((f) => ['0-255', '256-511', '8192-8447'].map((x) => style.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', x))).concat(['', '@2x'].flatMap((x) => [style.sprite + x + '.json', style.sprite + x + '.png'])).map((u) => async () => { const n = await get(u, true); if (n) await keep(C, u, n); }),
    ...tiles.map((u) => async () => {
      if (again) { const r = await C.match(u); if (r) return size(r); }
      const p = u.match(/planet\/(\d+)\/(\d+)\/(\d+)\.pbf$/), n = await get(p ? tpl.replace('{z}', p[1]).replace('{x}', p[2]).replace('{y}', p[3]) : u, true); if (n) await keep(C, u, n);
    }),
  ];
  let i = 0, done = 0;
  const run = async () => { while (i < todo.length) { await todo[i++](); step?.(++done / todo.length); } };
  try { await Promise.all([run(), run(), run(), run()]); } catch (e) { job.stop.abort(); throw e; }
  await C.put(OFF_HOST + 'planet', new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
  await C.put(STYLE_URL, new Response(JSON.stringify(style), { headers: { 'Content-Type': 'application/json' } })); // zuletzt: erst jetzt gilt die Karte als vollständig
  if (sig.aborted) throw new Error('stop');
  if (!store.set('sr.offline', [{ name: area.name, c: area.c, at: Date.now(), mb: Math.max(1, Math.round(bytes / 1e6)) }, ...offAreas().filter((x) => x.c.join() !== area.c.join())])) throw new Error('full');
  store.del('sr.offlinePart');
}
/* Kacheln löschen, die zu keinem gespeicherten Umkreis mehr gehören. Pisten und Touren bleiben, die braucht die App ohnehin. */
async function offSweep() {
  const l = offAreas(); store.del('sr.offlinePart'); if (!l.length) return caches.delete(OFF_CACHE);
  const C = await caches.open(OFF_CACHE), K = new Set(l.flatMap((x) => offKeep(x.c)));
  await Promise.all((await C.keys()).filter((r) => /\/(planet|ne2sr)\/\d/.test(r.url) && !K.has(r.url)).map((r) => C.delete(r)));
}

/* ---------- Anzeige ---------- */
function offSpot() { // gesuchter Ort oder Kartenmitte, mit dem Namen des nächsten Skigebiets
  const z = mapReady ? map.getZoom() : 0; if (!focus && z < 9) return null;
  const c = (focus ? focus.c : map.getCenter().toArray()).map((v) => +v.toFixed(4)); if (!inAlps(c)) return null;
  const near = SKI_AREAS.map((a) => ({ n: a[0], d: hav(c, a[1]) })).sort((a, b) => a.d - b.d)[0];
  return { c, name: focus && focus.name !== t('yourLocation') ? focus.name : near.d < 8000 ? near.n : t('offSection') };
}
const offStart = () => { if (!canOffline) return ''; const s = offSpot(); return `<button class="btn alt wide" id="offOpen">${s && offHere(s.c) ? '✓ ' + t('offIs') : '📥 ' + t('offOpen')}</button>`; };
function bindOffStart() { if ($('offOpen')) $('offOpen').onclick = () => offDialog(); }
function offDialog(err) {
  const l = offAreas(), s = offSpot(), have = s && offHere(s.c), full = s && !have && l.length >= OFF_MAX;
  openDialog(`<h2>${t('offOpen')}</h2>${err ? `<p class="warn bad" role="alert">${t(err)}</p>` : ''}
    ${s ? `<p>${t('offText', { p: esc(have ? have.name : s.name), km: OFF_KM })}</p>` : `<p>${t('offWhere')}</p>`}<p class="warn">${t('offNot')}</p>
    ${full ? `<p>${t('offFull')}</p>` : s ? `<button class="btn wide" id="offGo">${t(have ? 'offAgain' : 'offGo')}</button><p class="hint">${t('offSize')}</p>` : ''}
    ${l.length ? `<h3>${t('offList')}</h3><div class="list">${l.map((x, i) => `<div class="tourrow"><button class="ritem" data-off="${i}"><span class="txt"><b>${esc(x.name)}</b><span class="meta">${fmtDate(x.at)} · ${fmtN(x.mb)} MB</span></span></button><button class="btn alt" data-offdel="${i}">${t('offDel')}</button></div>`).join('')}</div>` : ''}
    <button class="btn alt wide" id="dClose">${t('close')}</button>`);
  $('dClose').onclick = () => { closeDialog(); if (mode === 'map' && !selected) renderSheet(); };
  if ($('offGo')) $('offGo').onclick = () => offRun(have ? { ...have } : s);
  $('dlgBody').querySelectorAll('[data-off]').forEach((b) => (b.onclick = () => { const x = l[+b.dataset.off]; closeDialog(); goTo(x.name, x.c); }));
  $('dlgBody').querySelectorAll('[data-offdel]').forEach((b) => (b.onclick = async () => { const x = l[+b.dataset.offdel]; store.set('sr.offline', offAreas().filter((y) => y.c.join() !== x.c.join())); await offSweep().catch(() => {}); offDialog(); }));
}
async function offRun(s) {
  openDialog(`<h2>${t('offBusy', { p: esc(s.name) })}</h2><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" id="offBar"><i style="width:0"></i></div><p id="offPct">0 %</p><p class="hint">${t('offStay')}</p><button class="btn alt wide" id="dClose">${t('offStop')}</button>`);
  let lock = null, quit = false; $('dClose').onclick = () => { quit = true; offJob?.stop.abort(); };
  try { lock = await navigator.wakeLock?.request('screen'); } catch {} // geht der Bildschirm aus, hält das iPhone den Download an
  const show = (p) => { const n = Math.floor(p * 100); if ($('offPct')) { $('offPct').textContent = n + ' %'; $('offBar').firstElementChild.style.width = n + '%'; $('offBar').setAttribute('aria-valuenow', n); } };
  let err = null; try { if (quit) throw new Error('stop'); await offSave(s, show); } catch (e) { err = quit ? 'stop' : e.name === 'QuotaExceededError' || e.message === 'full' ? 'offNoRoom' : e.message === 'size' ? 'offBig' : 'offFail'; }
  offJob = null; lock?.release().catch(() => {});
  if (err && err !== 'offFail') await offSweep().catch(() => {});
  if (!err) { toast(t('offDone', { p: s.name }), 5000); closeDialog(); if (mode === 'map' && !selected) renderSheet(); } else offDialog(err === 'stop' ? null : err);
}
/* Der Browser hat die Kacheln weggeräumt: dann auch nicht mehr als gespeichert anzeigen */
if (canOffline) setTimeout(async () => { if (offAreas().length && navigator.onLine && !(await offSaved(STYLE_URL).catch(() => true))) { store.del('sr.offline'); if (mode === 'map' && !selected) renderSheet(); } }, 4000);
/* Gebiete, die vor einer Umstellung der Tourendaten gespeichert wurden: fehlende Dateien einmal still nachladen. Bei neuen Dateinamen in offOwn die Nummer erhöhen. */
const OFF_SET = 2;
async function offTopUp() {
  if (!offAreas().length || store.get('sr.offlineSet', 0) === OFF_SET || offJob || !navigator.onLine) return;
  const D = await caches.open(OFF_DATA);
  for (const u of new Set((await Promise.all(offAreas().map((x) => offOwn(x.c)))).flat())) {
    if (await D.match(u)) continue;
    const r = await fetch(u); if (r.status === 404) continue; if (!r.ok) return; // beim nächsten Start noch einmal
    await D.put(u, r);
  }
  store.set('sr.offlineSet', OFF_SET);
}
if (canOffline) setTimeout(() => offTopUp().catch(() => {}), 9000);
