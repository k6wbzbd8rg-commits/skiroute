'use strict';
/* Luftbilder: amtliche Dienste, die auch in einer veröffentlichten App erlaubt sind. Die Reihenfolge ist die auf der Karte, das letzte liegt oben.
   Schweiz (swisstopo, freie Nutzung mit Quellenangabe): im Land 10 cm, rundherum gröber, etwa vom Genfer See bis 11,6° Ost.
   Südtirol (CC BY 4.0) und Österreich (basemap.at, CC BY 4.0). Sonst gibt es keine Bilder, dort bleibt die Karte sichtbar. */
const LUFT = {
  ch: { url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg', max: 19, bounds: [4.9, 45.2, 11.7, 48.6], by: '© <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>' },
  st: { url: 'https://geoservices.buergernetz.bz.it/mapproxy/service?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=p_bz-Orthoimagery:Aerial-2023-RGB&STYLE=default&TILEMATRIXSET=EPSG_3857&FORMAT=image/png&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}', max: 18, bounds: [10.35, 46.17, 12.53, 47.15], by: '© <a href="https://geoportal.buergernetz.bz.it/" target="_blank" rel="noopener">Provinz Bozen</a>' },
  at: { url: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', max: 19, bounds: [9.5, 46.35, 17.2, 49.05], by: 'Datenquelle: <a href="https://basemap.at/" target="_blank" rel="noopener">basemap.at</a>' },
};
/* Außerhalb ihres Gebiets liefern die Dienste Weiß. Weiß, das am Rand der Kachel beginnt, wird durchsichtig; Schnee mitten im Bild bleibt. Liefert, wie viele Bildpunkte frei wurden. */
function clearWhite(d, w, h) {
  const white = (i, min) => d[i * 4 + 3] && d[i * 4] > min && d[i * 4 + 1] > min && d[i * 4 + 2] > min, todo = []; let n = 0;
  const cut = (i) => { d[i * 4 + 3] = 0; n++; }, add = (i, min = 205) => { if (white(i, min)) { cut(i); todo.push(i); } }; // zur Grenze hin ist das Weiß im JPEG etwas grauer
  for (let x = 0; x < w; x++) { add(x, 249); add((h - 1) * w + x, 249); } for (let y = 0; y < h; y++) { add(y * w, 249); add(y * w + w - 1, 249); }
  while (todo.length) { const i = todo.pop(), x = i % w; if (x) add(i - 1); if (x < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
  if (!n || n === w * h) return n;
  const edge = []; for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] && ((i % w && !d[i * 4 - 1]) || (i % w < w - 1 && !d[i * 4 + 7]) || (i >= w && !d[(i - w) * 4 + 3]) || (i < w * (h - 1) && !d[(i + w) * 4 + 3]))) edge.push(i);
  edge.forEach(cut); // heller Saum
  return n;
}
async function luftTile(k, z, x, y, signal) { // leer: null
  const r = await fetch(LUFT[k].url.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal });
  if (r.status === 400 || r.status === 404) return null; if (!r.ok) throw new Error('Luftbild ' + r.status);
  const img = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); img.close();
  const D = g.getImageData(0, 0, c.width, c.height), n = clearWhite(D.data, c.width, c.height); if (n === c.width * c.height) return null;
  if (n) g.putImageData(D, 0, 0); return c;
}
let noLuft = null;
maplibregl.addProtocol('luft', async ({ url }, abort) => {
  const [, k, z, x, y] = /luft:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/.exec(url), c = await luftTile(k, z, x, y, abort.signal);
  if (!c) { noLuft ||= new ImageData(1, 1); return { data: await createImageBitmap(noLuft) }; }
  return { data: await createImageBitmap(c) };
});
const luftLayers = Object.keys(LUFT).map((k) => 'luft-' + k);
function addLuft(map, below) {
  for (const [k, l] of Object.entries(LUFT)) {
    map.addSource('luft-' + k, { type: 'raster', tiles: [`luft://${k}/{z}/{x}/{y}`], tileSize: 256, maxzoom: l.max, bounds: l.bounds, attribution: l.by });
    map.addLayer({ id: 'luft-' + k, type: 'raster', source: 'luft-' + k, layout: { visibility: 'none' } }, below);
  }
}
/* Gibt es in der Kartenmitte ein Luftbild? Ohne Netz: null */
async function hasLuft([lon, lat]) {
  const z = 12, n = 2 ** z, fx = (lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n, x = Math.floor(fx), y = Math.floor(fy);
  for (const [k, l] of Object.entries(LUFT)) {
    if (lon < l.bounds[0] || lon > l.bounds[2] || lat < l.bounds[1] || lat > l.bounds[3]) continue;
    try { const c = await luftTile(k, z, x, y); if (c && c.getContext('2d').getImageData(Math.floor((fx - x) * c.width), Math.floor((fy - y) * c.height), 1, 1).data[3]) return true; } catch { return null; }
  }
  return false;
}
let luftNo = false;
async function luftHint() { // einmal sagen, wenn man ein Gebiet ohne Bilder ansieht
  if (layerState.base !== 'sat') { luftNo = false; return; }
  const c = map.getCenter().toArray(), ok = await hasLuft(c); if (ok === null || layerState.base !== 'sat') return;
  if (!ok && !luftNo && mode === 'map') toast(t('noSat'), 6000); luftNo = !ok;
}
