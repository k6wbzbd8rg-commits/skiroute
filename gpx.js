'use strict';
/* Eigene Routen aus einer GPX-Datei: ansehen, prüfen lassen und danach gehen.
   Die Datei bleibt auf dem Handy. Lawinenlage, Hangneigung und Wegsperren prüft die App wie bei jeder anderen Tour. */
const GPX_KEEP = 10, GPX_MAX = 30e6, GPX_GAP = 500; // gespeicherte Routen, Byte je Datei, Meter ohne Punkt
const gpxList = () => { const l = store.get(appKey('gpx'), []); return Array.isArray(l) ? l.filter((x) => x && x.id && Array.isArray(x.ll) && x.ll.length > 1 && Array.isArray(x.alts) && x.alts.length === x.ll.length) : []; };

/* Text der Datei → { name, ll, alts, noAlt, gap, more } oder { err } mit dem Schlüssel des Hinweises */
function readGpx(text, file = '') {
  const doc = new DOMParser().parseFromString(text, 'text/xml'), all = (n, k) => [...n.getElementsByTagNameNS('*', k)];
  if (all(doc, 'parsererror').length) return { err: 'gpxBad' };
  const nameOf = (n) => [...n.children].find((c) => c.localName === 'name')?.textContent.trim() || '';
  const read = (n, k) => all(n, k).map((p) => {
    const e = [...p.children].find((c) => c.localName === 'ele')?.textContent.trim(), at = (a) => (p.getAttribute(a)?.trim() ? Number(p.getAttribute(a)) : NaN), v = e ? Number(e) : NaN;
    return [at('lon'), at('lat'), v > -500 && v < 9000 ? v : null];
  }).filter((p) => Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90);
  let lines = all(doc, 'trk').map((n) => ({ n, p: read(n, 'trkpt') })).filter((x) => x.p.length > 1);
  if (!lines.length) lines = all(doc, 'rte').map((n) => ({ n, p: read(n, 'rtept') })).filter((x) => x.p.length > 1);
  if (!lines.length) return { err: 'gpxBad' };
  for (const x of lines) x.len = cum(x.p).at(-1);
  const best = lines.reduce((a, b) => (b.len > a.len ? b : a)); if (best.len < 50) return { err: 'gpxBad' };
  if (!best.p.every((p) => inAlps(p))) return { err: 'gpxFar' };
  const d = cum(best.p), gap = d.some((v, i) => i && v - d[i - 1] > GPX_GAP);
  let pts = best.p; // fehlende Höhen zwischen zwei bekannten ergänzen; fehlen viele, zählt keine
  const has = pts.filter((p) => p[2] !== null).length, noAlt = has < pts.length * 0.8 || pts.every((p) => !p[2]);
  if (!noAlt && has < pts.length) pts = pts.map((p, i) => {
    if (p[2] !== null) return p; let a = i, b = i; while (a >= 0 && pts[a][2] === null) a--; while (b < pts.length && pts[b][2] === null) b++;
    const v = a < 0 ? pts[b][2] : b >= pts.length ? pts[a][2] : pts[a][2] + (pts[b][2] - pts[a][2]) * (d[i] - d[a]) / (d[b] - d[a] || 1); return [p[0], p[1], v];
  });
  const step = Math.max(10, best.len / 1500), keep = []; let at = -1e9; // Aufzeichnungen haben oft jede Sekunde einen Punkt
  pts.forEach((p, i) => { if (d[i] - at >= step || i === pts.length - 1) { keep.push(p); at = d[i]; } });
  const meta = [...doc.documentElement.children].find((c) => c.localName === 'metadata'), name = nameOf(best.n) || (meta && nameOf(meta)) || file.replace(/\.[^.]*$/, '').replace(/_/g, ' ').trim();
  return { name: name.slice(0, 80), ll: keep.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]), alts: keep.map((p) => (noAlt ? 0 : Math.round(p[2]))), noAlt, gap, more: lines.length - 1 };
}
/* Gespeicherte Datei → Route im gewählten Bereich */
function gpxRoute(x) {
  const kind = AREAS[area].kinds[0] || 'w'; let ll = x.ll, alts = x.noAlt ? x.alts : cleanAlts(x.ll, x.alts); const loop = hav(ll[0], ll.at(-1)) < 80;
  if ((kind === 's' || kind === 'n') && !loop && !x.noAlt && gainOf(alts) < 0.2 * (alts[0] - alts.at(-1))) { ll = [...ll].reverse(); alts = [...alts].reverse(); } // nur die Abfahrt aufgezeichnet: Touren zeigt die App bergauf
  const len = Math.round(cum(ll).at(-1)), gain = x.noAlt ? 0 : gainOf(alts);
  const r = { id: x.id, file: x, kind, name: x.name || t('gpxName'), ref: null, osm: null, from: null, to: null, desc: null, len, gain, top: Math.max(...alts), ll, alts, extra: [], b: boxOf([ll]), loop };
  if (x.noAlt) r.noAlt = true;
  if (kind === 'p') { r.drop = Math.max(...alts) - Math.min(...alts); r.circuit = gain > 100; } // mit Liftfahrten: keine Zeit und keine Farbe nennen
  analyse(r); if (x.gap) r.noGrade = true; // zu wenige Punkte für eine Einschätzung
  return r;
}
function openGpx(id) {
  const x = gpxList().find((y) => y.id === id); if (!x) return;
  closeDialog(); if (mode !== 'map') showTab('map');
  selected = gpxRoute(x); focus = null; setSel(selected); setSheet(1); renderDetail(); $('sheetBody').scrollTop = 0; if (mapReady) fitRoute(selected);
}
async function loadGpx(file) {
  if (!file) return; const err = (k) => { $('gpxErr').textContent = t(k); $('gpxErr').hidden = false; };
  if (file.size > GPX_MAX) return err('gpxBad');
  let g; try { g = readGpx(await file.text(), file.name); } catch { g = { err: 'gpxBad' }; }
  if (!$('gpxErr')) return; // inzwischen geschlossen
  if (g.err) return err(g.err);
  const x = { id: 'gpx' + Date.now(), at: Date.now(), ...g }, same = (y) => y.name === x.name && JSON.stringify(y.ll) === JSON.stringify(x.ll); // dieselbe Datei noch einmal: ersetzen
  const rest = gpxList().filter((y) => !same(y)); if (rest.length >= GPX_KEEP) return err('gpxFull');
  if (!store.set(appKey('gpx'), [x, ...rest])) return err('gpxFull');
  openGpx(x.id);
}
function gpxDialog() {
  const l = gpxList();
  openDialog(`<h2>${t('gpxOpen')}</h2><p>${t('gpxText')}</p><p class="warn bad" id="gpxErr" role="alert" hidden></p>
    <label class="btn wide filebtn">${t('gpxPick')}<input type="file" id="gpxFile"></label>
    ${l.length ? `<h3>${t('gpxSaved')}</h3><div class="list">${l.map((x) => `<button class="ritem" data-gx="${esc(x.id)}"><span class="txt"><b>${esc(x.name || t('gpxName'))}</b><span class="meta">${fmtDist(cum(x.ll).at(-1))} · ${fmtDate(x.at)}</span></span></button>`).join('')}</div>` : ''}
    <button class="btn alt wide" id="dClose">${t('close')}</button>`);
  $('gpxFile').onchange = () => { const f = $('gpxFile').files[0]; $('gpxFile').value = ''; loadGpx(f); };
  $('dlgBody').querySelectorAll('[data-gx]').forEach((b) => (b.onclick = () => openGpx(b.dataset.gx)));
  $('dClose').onclick = closeDialog;
}
const gpxStart = () => `<button class="btn alt wide" id="gpxOpen">📂 ${t('gpxOpen')}</button>`;
function bindGpxStart() { if ($('gpxOpen')) $('gpxOpen').onclick = gpxDialog; }
/* In der Einzelansicht statt Teilen und Speichern */
const gpxNotes = (r) => `<p class="warn">${t('gpxCheck')}${r.file.gap ? ' ' + t('gpxGap') : ''}${r.file.more ? ' ' + t('gpxMore', { n: r.file.more + 1 }) : ''}</p>`;
const gpxDelBtn = () => `<button class="btn alt wide" id="gpxDel">${t('gpxDel')}</button>`;
function bindGpxFile(r) {
  let sure = false;
  $('gpxDel').onclick = () => {
    if (!sure) { sure = true; $('gpxDel').textContent = t('tourDeleteSure'); return; }
    store.set(appKey('gpx'), gpxList().filter((x) => x.id !== r.id)); if (navRoute === r && !rec) navRoute = null;
    selected = null; setSel(null); renderSheet(); toast(t('gpxGone'));
  };
}
