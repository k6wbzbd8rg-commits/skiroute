'use strict';
/* SkiRoute Web-App: Karte, Bereiche, Tourenvorschläge nach Können, Aufnahme mit echtem GPS. */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, // false: Speicher voll
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

/* ---------- Sprache ---------- */
const LANGS = ['de', 'en', 'fr', 'it', 'sl', 'es', 'nl', 'pl'];
const LANG_NAMES = ['Deutsch', 'English', 'Français', 'Italiano', 'Slovenščina', 'Español', 'Nederlands', 'Polski'];
const LOCALES = ['de-DE', 'en-GB', 'fr-FR', 'it-IT', 'sl-SI', 'es-ES', 'nl-NL', 'pl-PL'];
let lang = store.get('sr.lang', null) || (navigator.languages || [navigator.language || 'en']).map((l) => l.slice(0, 2)).find((l) => LANGS.includes(l)) || 'en'; // unbekannte Sprache: Englisch
const li = () => Math.max(0, LANGS.indexOf(lang));
function t(k, v) {
  const e = I18N[k]; let s = e ? (e[li()] || e[0]) : k;
  s = s.split('{app}').join(APP.name).split('{other}').join(OTHER.name);
  if (v) for (const [a, b] of Object.entries(v)) s = s.split('{' + a + '}').join(b);
  return s;
}
const fmtN = (n, d = 0) => Number(n).toLocaleString(LOCALES[li()], { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtDist = (m) => (m >= 1000 ? fmtN(m / 1000, m >= 10000 ? 0 : 1) + ' km' : Math.round(m) + ' m');
const fmtDur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const fmtDate = (ms) => new Date(ms).toLocaleDateString(LOCALES[li()], { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------- Geometrie ---------- */
const R = 6371000, rad = Math.PI / 180;
function hav(a, b) { // a,b = [lon, lat]
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function nearestOnLine(p, line) { // Abstand in m, Index, Weg bis dahin
  const kx = 111320 * Math.cos(p[1] * rad), ky = 110540;
  let best = Infinity, bi = 0, bt = 0;
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - p[0]) * kx, ay = (line[i - 1][1] - p[1]) * ky, bx = (line[i][0] - p[0]) * kx, by = (line[i][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const tt = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const d = Math.hypot(ax + tt * dx, ay + tt * dy);
    if (d < best) { best = d; bi = i; bt = tt; }
  }
  return { d: best, i: bi, t: bt };
}
const cum = (line) => { const d = [0]; for (let i = 1; i < line.length; i++) d.push(d[i - 1] + hav(line[i - 1], line[i])); return d; };

/* ---------- Bereiche ---------- */
const AREAS = { // app: zu welcher App die Sportart gehört (apps.js). Die Reihenfolge hier ist die Reihenfolge in der App.
  ski: { app: 'ski', kinds: ['p'], color: '#2563eb', em: '🎿', lifts: true },
  skitour: { app: 'tour', kinds: ['s'], color: '#7c3aed', em: '⛷️' },
  wandern: { app: 'tour', kinds: ['w'], color: '#dc2626', em: '🥾' },
  trail: { app: 'tour', kinds: ['w'], color: '#c2410c', em: '🏃' },
  schneeschuh: { app: 'tour', kinds: ['n'], color: '#0e7490', em: '❄️' },
  klettern: { app: 'tour', kinds: [], color: '#78716c', em: '🧗', soon: true },
};
const areasOf = (app, all = true) => Object.entries(AREAS).filter(([, a]) => a.app === app.id && (all || !a.soon));
const isMine = (k) => AREAS[k]?.app === APP.id;
const OSM_GRADE = { hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3, alpine_hiking: 3, demanding_alpine_hiking: 4, difficult_alpine_hiking: 4, via_ferrata: 4, novice: 1, easy: 1, beginner: 1, blue: 1, intermediate: 2, advanced: 3, difficult: 3, expert: 4, freeride: 4, extreme: 4 };
const osmGrade = (s) => Math.max(0, ...String(s || '').split(';').map((x) => OSM_GRADE[x.trim()] || 0)); // „easy;intermediate“: das Schwerere zählt
const GRADE_COL = ['', '#16a34a', '#2563eb', '#dc2626', '#111827'];
const PISTE_COL = ['', '#2563eb', '#dc2626', '#111827', '#f59e0b']; // blau, rot, schwarz, Freeride/Experten

/* ---------- Profil, Können und Tempo ---------- */
const DEFAULT_PROFILE = { name: '', area: 'skitour', levels: { skitour: 1, ski: 2, wandern: 2, schneeschuh: 1, trail: 2, klettern: 1 }, pace: {}, progress: {}, onboarded: false };
let profile;
function loadProfile() {
  profile = Object.assign({}, DEFAULT_PROFILE, store.get('sr.profile', {}));
  profile.levels = Object.assign({}, DEFAULT_PROFILE.levels, profile.levels);
  // Wer SkiRoute schon vor der Teilung hatte, muss sich in keiner der beiden Apps neu einrichten. splitNew: noch nicht darüber informiert.
  if (profile.onboarded && !profile.apps) { profile.apps = { ski: { on: true }, tour: { on: true } }; profile.splitNew = true; }
}
loadProfile();
/* Die andere App hat das gemeinsame Profil geändert: neu laden, sonst überschreibt diese hier die Änderung */
addEventListener('storage', (e) => { if (e.key === 'sr.profile' && e.newValue) loadProfile(); else if (e.key === null && !rec) location.reload(); }); // null: alles gelöscht
addEventListener('pageshow', (e) => { if (e.persisted) loadProfile(); });
const saveProfile = () => { store.set('sr.profile', profile); syncSoon(); };
let area = [profile.apps?.[APP.id]?.area, profile.area].find(isMine) || areasOf(APP)[0][0];
function setArea(k) {
  area = k; setApp({ area: k }); renderAreas();
  const other = (r) => r && !AREAS[k].kinds.includes(r.kind); // eine Skitour bleibt eine Skitour: nicht als Trail weiterführen, sonst fehlt die Lawinenprüfung
  if (other(navRoute)) navRoute = null;
  if (other(selected)) { selected = null; setSel(null); }
}
const setApp = (v) => { profile.apps = { ...profile.apps, [APP.id]: { ...profile.apps?.[APP.id], ...v } }; saveProfile(); };
const isOnboarded = () => !!profile.apps?.[APP.id]?.on;
const levelOf = (a = area) => profile.levels[a] || 1;

/* ---------- Daten der Alpen ---------- */
const slow = (ms) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
const getJSON = (u) => fetch(u, slow(60000)).then((r) => (r.ok ? r.json() : r.status === 404 ? null : undefined)).catch(() => undefined); // null: gibt es nicht, undefined: nicht geladen
const decLine = (p) => { const out = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push([x / 1e5, y / 1e5]); } return out; };
const decAlt = (a) => { const out = []; let v = 0; for (const d of a) { v += d; out.push(v); } return out; };
const ROUTES = new Map(), LIFTS = new Map();
let PLACES = null;
initShut();
/* Zuerst nur die kleine Übersicht der Kacheln (cells-2.json, Auszug aus places-2.json), damit Karte und Liste schnell da sind. Orte, Gipfel und Hütten kommen danach. */
let GRID = null, startPlaces;
const getPlaces = () => getJSON('data/places-2.json').then((p) => { PLACES = p || null; if (p) GRID = p; });
let placesReady = new Promise((r) => { startPlaces = r; }).then(getPlaces);
const loadPlaces = () => (placesReady = getPlaces()); // bei schlechtem Netz noch einmal versuchen
const gridReady = getJSON('data/cells-2.json').then((d) => { if (d) { GRID ||= d; return; } startPlaces(); return placesReady; });
setTimeout(() => startPlaces(), 5000);
const CHUNKS = {}, MISSING = new Set(); // MISSING: Kacheln, die wegen schlechtem Netz fehlen
/* Pisten und Lifte, die es laut Namen nicht mehr gibt */
const GONE = /abandon|stillgelegt|ehemalig|dismess|aufgelassen|\((ferm[ée]e?|geschlossen)\)/i;
/* Einzelne unmögliche Höhen (Schluchten, Fehler im Höhenmodell) durch die Umgebung ersetzen */
function cleanAlts(ll, a) {
  if (a.length !== ll.length) return a; const d = cum(ll), o = a.slice();
  for (let i = 1; i < o.length - 1; i++) {
    let j = i; while (j < o.length && Math.abs(o[j] - o[i - 1]) > 80 + 1.2 * (d[j] - d[i - 1])) j++;
    if (j === i || j >= o.length || d[j] - d[i - 1] > 1500) continue;
    for (let k = i; k < j; k++) o[k] = Math.round(o[i - 1] + (o[j] - o[i - 1]) * (d[k] - d[i - 1]) / (d[j] - d[i - 1] || 1));
  }
  return o;
}
function gainOf(a) { let up = 0, ref = a[0]; for (const v of a) { if (v - ref >= 3) { up += v - ref; ref = v; } else if (ref - v >= 3) ref = v; } return Math.round(up); }
function decodeChunk(d) {
  for (const r of d.r || []) {
    if (ROUTES.has(r.i) || (r.k === 'p' && GONE.test(r.n || ''))) continue;
    let ll = decLine(r.p), raw = decAlt(r.a), alts = r.ch ? raw : cleanAlts(ll, raw), from = r.f || null, to = r.t || null;
    const loop = hav(ll[0], ll.at(-1)) < 80;
    // Touren bergauf ausrichten, Pisten bergab. Amtliche Routen (ch) sind schon richtig herum und nennen ihre Höhenmeter selbst.
    if (!loop && !r.ch && alts.length === ll.length && (r.k === 'p' ? alts[0] < alts.at(-1) : alts[0] > alts.at(-1))) { ll = ll.reverse(); alts = alts.reverse(); if (r.k !== 's' && r.k !== 'n') [from, to] = [to, from]; } // Skitour: Start und Ziel gelten bergauf, die Linie liegt in den Daten beliebig herum
    const rt = { id: r.i, kind: r.k, name: r.n || null, ref: r.r || null, osm: r.d || null, from, to, desc: r.ds || null, len: r.len, gain: (!r.ch && gainOf(alts)) || r.up, top: alts.some((v, i) => v !== raw[i]) ? Math.max(...alts) : r.top, ll, alts, extra: (r.x || []).map(decLine), b: r.b, loop };
    if (r.k === 'p') {
      rt.drop = Math.max(...alts) - Math.min(...alts);
      rt.area = ll.length > 3 && ll[0][0] === ll.at(-1)[0] && ll[0][1] === ll.at(-1)[1]; // Umriss einer Pistenfläche, keine Abfahrt
      rt.circuit = r.i[0] === 'r' && r.len > 6000 && rt.gain > 700; // Skirunde über mehrere Lifte
    } else if (alts.every((v) => v === 0)) rt.noAlt = true; // außerhalb des Höhenmodells
    tourExtras(rt, r); // tours.js
    analyse(rt);
    ROUTES.set(r.i, rt);
  }
  for (const l of d.l || []) if (!LIFTS.has(l.i) && !GONE.test(l.n || '')) LIFTS.set(l.i, { id: l.i, name: l.n || null, type: l.ty, ll: decLine(l.p), alts: l.a, b: l.b });
}
function loadChunk(key) {
  if (key.startsWith('w1_')) return loadWays(key.slice(3)); // zusätzlicher Weg aus der Suche
  if (/^[ts]\d_/.test(key)) return loadTours(key);
  if (!CHUNKS[key]) CHUNKS[key] = Promise.all([getJSON(key === 'long' ? 'data/long.json' : `data/c_${key}.json`), GRID?.extra?.includes(key) ? getJSON(`data/z1_${key}.json`) : null]).then(([d, z]) => { // z1: Ergänzungen zum ersten Datenbestand
    if (d === undefined || z === undefined) { delete CHUNKS[key]; MISSING.add(key); return false; } // Netzfehler: beim nächsten Mal neu versuchen
    MISSING.delete(key); if (d) decodeChunk(d); if (z) decodeChunk(z); return true;
  });
  return CHUNKS[key];
}
function keysFor(w, s, e, n) {
  if (!GRID) return [];
  const c = GRID.cell, out = [];
  for (let x = Math.floor(w / c); x <= Math.floor(e / c); x++) for (let y = Math.floor(s / c); y <= Math.floor(n / c); y++) if (GRID.chunks[x + '_' + y]) out.push(x + '_' + y);
  return out;
}
const loadBox = (w, s, e, n) => Promise.all(keysFor(w, s, e, n).map(isWalk() ? loadWays : area === 'skitour' ? loadTours : loadChunk));
const boxMissing = (w, s, e, n) => MISSING.size > 0 && ((area === 'skitour' && MISSING.has('tours')) || keysFor(w, s, e, n).some((k) => MISSING.has(k) || (area === 'skitour' && TOUR_SETS.some((x) => MISSING.has(x + '_' + k)))));

/* Schwierigkeit: eigene Bewertung aus Höhenmetern, Steilheit, Höhe und OSM-Angabe */
function analyse(r) {
  const d = cum(r.ll); r.dist = d;
  let maxDeg = 0, j = 0;
  for (let i = 1; i < r.ll.length; i++) { // steilste Stelle über mindestens 80 m
    while (j < i && d[i] - d[j] > 80) j++;
    const jj = Math.max(0, j - 1), run = d[i] - d[jj];
    if (run >= 60) maxDeg = Math.max(maxDeg, Math.atan2(Math.abs(r.alts[i] - r.alts[jj]), run) / rad);
  }
  r.steep = Math.round(maxDeg);
  const osm = Math.max(osmGrade(r.osm), osmGrade(r.sac)); // sac: schwerster Abschnitt laut OpenStreetMap (closures.js)
  let g;
  if (r.kind === 's' || r.kind === 'n') {
    const gs = r.gain < 700 ? 1 : r.gain < 1100 ? 2 : r.gain < 1500 ? 3 : 4;
    const ss = maxDeg < 25 ? 1 : maxDeg < 30 ? 2 : maxDeg < 35 ? 3 : 4;
    g = r.piste ? Math.round((2 * ss + gs) / 3) : Math.max(ss, Math.min(gs, 3)); // im Gelände zählt das Schwerere: Steilheit gleicht wenig Höhenmeter nicht aus
    g = Math.max(g, gs > 1 ? 2 : 1); // ab 700 Höhenmetern nie „leicht“
    if (!r.piste) g = Math.max(g, r.top > 3600 ? 4 : r.top > 3000 ? 3 : 1); // so hoch meist Gletscher
    if (r.kind === 'n') g = Math.min(g, 3);
  } else if (r.kind === 'w') {
    const gs = r.gain > 1300 || r.len > 22000 ? 3 : r.gain > 650 || r.len > 12000 ? 2 : 1;
    g = Math.max(gs, maxDeg > 32 ? 3 : 1);
  } else { r.noGrade = !osm; g = osm || 3; } // ohne Angabe lieber schwerer einschätzen
  r.grade = r.official || Math.max(1, Math.min(4, Math.max(g, osm))); // official: Angabe des SAC
}

/* Gehzeit nach DAV-Faustregel, angepasst an das eigene Tempo */
function expectedH(r, a = area, personal = true) {
  if (r.planH) return personal || a === 'ski' ? r.planH : r.planH * (profile.pace[a] || 1); // vom Planer berechnet
  const km = r.len / 1000, up = r.gain, down = r.loop ? r.gain : Math.max(0, up * 0.3);
  let h;
  if (a === 'skitour') { const v = up / 400, hz = km / 4.5; h = Math.max(v, hz) + Math.min(v, hz) / 2 + (r.loop ? up / 2500 : 0); }
  else if (a === 'schneeschuh') { const v = up / 330 + (r.loop ? down / 600 : 0), hz = km / 3.5; h = Math.max(v, hz) + Math.min(v, hz) / 2; }
  else if (a === 'trail') { const v = up / 600 + down / 1200, hz = km / 8; h = Math.max(v, hz) + Math.min(v, hz) / 2; }
  else if (a === 'ski') h = km / (personal ? [25, 12, 18, 25, 30][levelOf(a)] || 25 : 25); // Einsteiger fahren langsamer
  else { const v = up / 300 + down / 500, hz = km / 4; h = Math.max(v, hz) + Math.min(v, hz) / 2; }
  const p = personal ? (profile.pace[a] || 1) : 1;
  return h / p;
}
/* Skitour und Schneeschuh samt Abfahrt oder Rückweg. expectedH rechnet bei einfachen Strecken nur den Aufstieg. */
const twoWay = (r, a = area) => !r.loop && (a === 'skitour' || a === 'schneeschuh');
function totalH(r, a = area, personal = true) {
  const h = expectedH(r, a, personal); if (!twoWay(r, a)) return h;
  const km = r.len / 1000;
  if (a === 'skitour') return h + 0.25 + Math.max(r.gain / 1400, km / 12); // Umbau am Gipfel, Abfahrt, flache Stücke hinaus
  const v = r.gain / 600, hz = km / 3.5; return h + (Math.max(v, hz) + Math.min(v, hz) / 2) / (personal ? profile.pace[a] || 1 : 1);
}
function fitOf(r, a = area) { // null: lässt sich nicht einschätzen
  const L = levelOf(a); if (r.noAlt || r.circuit) return null;
  if (r.grade <= L) return 'fit';
  if (r.grade === L + 1) return 'up';
  return 'hard';
}

/* ---------- Karte ---------- */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
let baseTry = 0;
async function fetchStyle() { // Hintergrundkarte, null ohne Netz
  baseTry = Date.now(); const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), offAreas().length ? 3000 : 6000);
  try { const r = await fetch(STYLE_URL, { signal: ctl.signal }); return r.ok ? await r.json() : await offStyle(); } catch { return offStyle(); } finally { clearTimeout(tm); }
}
/* Ohne Netz gestartet: Hintergrundkarte nachholen, sobald wieder Empfang da ist */
async function reviveBase() {
  if (baseOk || !mapReady || replay || Date.now() - baseTry < 20000) return;
  const style = await fetchStyle(); if (!style || baseOk || !mapReady || replay) return;
  baseOk = true; mapReady = false;
  map.once('style.load', () => { addLayers(); mapReady = true; applyLayers(); if (terrainOn) map.setTerrain({ source: 'dem', exaggeration: 1.35 }); setSel(rec ? rec.route : selected); drawTrack(); refreshRoutes(); });
  map.setStyle(style, { diff: false });
}
const FALLBACK_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e9eee6' } }] };
const PACKS = {};
function getPack(name) {
  if (!PACKS[name]) PACKS[name] = fetch('tiles/' + name + '.wasm', slow(60000)).then((r) => { if (!r.ok && r.status !== 404) throw r.status; return r.ok ? r.arrayBuffer() : null; }).then((buf) => {
    if (!buf) return null;
    const u = new Uint8Array(buf); let o = 9; if (u.length < 10) return null;
    const leb = () => { let v = 0, s = 0, b; do { b = u[o++]; v |= (b & 127) << s; s += 7; } while (b & 128); return v; };
    leb(); const nl = leb(); o += nl;
    const n = new DataView(buf).getUint32(o, true);
    return { idx: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 4, n))), buf, base: o + 4 + n };
  }).catch(() => { delete PACKS[name]; return undefined; }); // Netzfehler: nicht merken
  return PACKS[name];
}
maplibregl.addProtocol('pack', async (params) => {
  const [kind, z, x, y] = params.url.replace('pack://', '').split('/').map((v, i) => (i ? Number(v) : v));
  const name = z <= 7 ? 'base' : `${x >> (z - 8)}_${y >> (z - 8)}`;
  const p = await getPack(name), e = p && p.idx[`${kind}/${z}/${x}/${y}`];
  if (kind === 's') { setSlopeBad(p === undefined); if (p === undefined) throw new Error('slope'); } // nie als „nicht steil“ zeigen
  if (!e) { // leere, durchsichtige Kachel
    const c = new OffscreenCanvas(1, 1); c.getContext('2d'); const b = await c.convertToBlob(); return { data: await b.arrayBuffer() };
  }
  return { data: p.buf.slice(p.base + e[0], p.base + e[0] + e[1]) };
});

/* Hangneigung nicht geladen: Eine leere Karte sähe aus wie flaches Gelände. Deshalb Hinweis, Zeichen am Ebenenknopf und neuer Versuch. */
let slopeBad = false, slopeTimer = null;
function setSlopeBad(on) {
  if (!on || !layerState.slope) return;
  clearTimeout(slopeTimer); slopeTimer = setTimeout(reloadSlope, 30000);
  if (slopeBad) return; slopeBad = true; $('bLayers').classList.add('miss'); toast(t('slopeBad'), 8000);
}
function reloadSlope() {
  if (!slopeBad) return; clearTimeout(slopeTimer); slopeBad = false; $('bLayers').classList.remove('miss');
  if (mapReady && layerState.slope) map.getSource('slope').setTiles(['pack://s/{z}/{x}/{y}']);
}

/* Höhe aus dem eigenen Höhenmodell (z10, ca. 100 m) */
const DEMT = {}, DEMV = {}, DEMN = 1024 * 256;
function demTile(x, y) {
  const k = x + '/' + y;
  if (!(k in DEMT)) DEMT[k] = getPack(`dem_${x >> 2}_${y >> 2}`).then(async (p) => {
    if (p === undefined) delete DEMT[k];
    const e = p && p.idx[k]; if (!e) return null;
    const bm = await createImageBitmap(new Blob([new Uint8Array(p.buf, p.base + e[0], e[1])], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bm, 0, 0);
    const d = ctx.getImageData(0, 0, 256, 256).data, out = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) out[i] = d[i * 4] * 256 + d[i * 4 + 1] - 1000;
    return (DEMV[k] = out);
  }).catch(() => null);
  return DEMT[k];
}
async function elevAt(lon, lat) {
  const px = (lon + 180) / 360 * DEMN - 0.5, py = (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * DEMN - 0.5;
  const i = Math.floor(px), j = Math.floor(py);
  await Promise.all([[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map(([X, Y]) => demTile(X >> 8, Y >> 8)));
  const g = (X, Y) => { const tl = DEMV[(X >> 8) + '/' + (Y >> 8)]; return tl ? tl[(Y & 255) * 256 + (X & 255)] : NaN; };
  const fx = px - i, fy = py - j;
  return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
}

let map, mapReady = false, baseOk = true;
const layerState = Object.assign({ base: 'map', slope: false, hill: true }, APP.layers, store.get(appKey('layers'), {}));
let terrainOn = false;

async function initMap() {
  const got = await fetchStyle(), style = got || FALLBACK_STYLE; baseOk = !!got;
  const v = store.get('sr.view', null), start = okSpot(v?.c) && Number.isFinite(v.z) ? v : { c: [11.2, 47.05], z: 9 };
  map = new maplibregl.Map({ container: 'map', style, center: start.c, zoom: start.z, maxPitch: 78, attributionControl: false, transformRequest: offRequest, maxBounds: [[3.5, 42.8], [23.5, 50.2]] });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.once('style.load', () => { // nicht auf alle Kacheln der Hintergrundkarte warten
    addLayers(); mapReady = true; applyLayers(); refreshRoutes(); if (!linkOpened) offerDraft();
    if (rec) { setSel(rec.route); drawTrack(); }
  });
  map.on('dragstart', () => { follow = false; });
  let luftT = null; map.on('moveend', () => { clearTimeout(luftT); luftT = setTimeout(luftHint, 800); });
  map.on('moveend', (e) => { if (focus && e.originalEvent && !rec && !map.getBounds().contains(focus.c)) focus = null; // weggeschoben: die Liste gilt wieder für den Kartenausschnitt
    store.set('sr.view', { c: map.getCenter().toArray(), z: map.getZoom() }); refreshRoutes(); reviveBase(); });
  map.on('click', (e) => { if (replay) replay.tap(e.lngLat.toArray()); });
  map.on('click', 'shut', (e) => { if (mode === 'map' && !replay) { e.preventDefault(); shutInfo(e.features[0].properties.id); } });
  map.on('click', 'hz', (e) => { if (e.defaultPrevented || replay) return; const h = allHazards().find((x) => hzKey(x) === e.features[0].properties.key); if (h) { e.preventDefault(); openHazard(h); } });
  map.on('click', 'routes-hit', (e) => { if (e.defaultPrevented) return; if (mode !== 'map' || !e.features.length) return;
    const p = e.lngLat.toArray(), off = (id) => { const r = ROUTES.get(id); return r ? Math.min(...[r.ll, ...r.extra].filter((l) => l.length > 1).map((l) => nearestOnLine(p, l).d)) : Infinity; };
    openRoute([...new Set(e.features.map((f) => f.properties.id))].map((id) => [off(id), id]).sort((a, b) => a[0] - b[0])[0][1]); }); // mehrere Linien unter dem Finger: die nächste
  map.on('mouseenter', 'routes-hit', () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'routes-hit', () => (map.getCanvas().style.cursor = ''));
}
function firstSymbol() { return map.getStyle().layers.find((l) => l.type === 'symbol')?.id; }
function addLayers() {
  const below = firstSymbol();
  map.addSource('dem', { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Terrain: Mapzen/AWS' });
  map.addSource('dem2', { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Terrain: Mapzen/AWS' });
  map.addSource('slope', { type: 'raster', tiles: ['pack://s/{z}/{x}/{y}'], tileSize: 256, minzoom: 10, maxzoom: 11, bounds: [4.95, 43.45, 22.5, 49.8] });
  addLuft(map, below);
  map.addLayer({ id: 'hill', type: 'hillshade', source: 'dem2', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#3b3b4f', 'hillshade-highlight-color': '#ffffff' } }, below);
  map.addLayer({ id: 'slope', type: 'raster', source: 'slope', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.55 } }, below);
  map.addSource('lifts', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'lifts', type: 'line', source: 'lifts', paint: { 'line-color': '#111', 'line-width': 2, 'line-dasharray': [3, 2], 'line-opacity': ['match', ['get', 'st'], ['closed', 'unknown'], 0.35, 1] } });
  map.addSource('paths', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'paths', type: 'line', source: 'paths', paint: { 'line-color': '#7c4a1e', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
  map.addSource('routes', { type: 'geojson', data: fc([]), attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' });
  map.addLayer({ id: 'routes-case', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3, 14, 7], 'line-opacity': ['case', ['get', 'dim'], 0.35, 0.9] } });
  map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'col'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.6, 14, 4], 'line-opacity': ['case', ['get', 'dim'], 0.35, 1] } });
  map.addLayer({ id: 'routes-shut-bg', type: 'line', source: 'routes', filter: ['==', ['get', 'st'], 'closed'], paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.4, 14, 5.5] } }); // geschlossen: grau gestrichelt statt Pistenfarbe
  map.addLayer({ id: 'routes-shut', type: 'line', source: 'routes', filter: ['==', ['get', 'st'], 'closed'], paint: { 'line-color': '#6b7280', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.4, 14, 3], 'line-dasharray': [1.5, 1.5] } });
  map.addLayer({ id: 'routes-hit', type: 'line', source: 'routes', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 16 } });
  map.addSource('sel', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'sel-case', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
  map.addLayer({ id: 'sel', type: 'line', source: 'sel', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['coalesce', ['get', 'col'], '#ff1fc7'], 'line-width': ['case', ['==', ['get', 'k'], 'lift'], 4, 6] } });
  map.addLayer({ id: 'sel-lift', type: 'line', source: 'sel', filter: ['==', ['get', 'k'], 'lift'], paint: { 'line-color': '#fff', 'line-width': 2, 'line-dasharray': [2, 2] } }); // Liftfahrten gestrichelt
  map.addSource('shut', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'shut-case', type: 'line', source: 'shut', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 8 } });
  map.addLayer({ id: 'shut', type: 'line', source: 'shut', paint: { 'line-color': '#dc2626', 'line-width': 5, 'line-dasharray': [1, 0.7] } });
  map.addImage('arrow', arrowImg(), { pixelRatio: 2 });
  map.addLayer({ id: 'sel-dir', type: 'symbol', source: 'sel', layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'arrow', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
  map.addSource('track', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'track', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2563eb', 'line-width': 4 } });
  map.addSource('speed', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'speed-case', type: 'line', source: 'speed', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
  map.addLayer({ id: 'speed', type: 'line', source: 'speed', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'col'], 'line-width': 5 } });
  map.addSource('hz', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'hz', type: 'circle', source: 'hz', paint: { 'circle-radius': 9, 'circle-color': ['case', ['get', 'old'], '#9ca3af', ['get', 'soft'], '#f59e0b', '#dc2626'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  drawHazards();
}
function arrowImg() { // Pfeil in Fahrtrichtung
  const c = document.createElement('canvas'); c.width = c.height = 36; const x = c.getContext('2d');
  x.beginPath(); x.moveTo(10, 7); x.lineTo(27, 18); x.lineTo(10, 29); x.lineTo(15, 18); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 5; x.strokeStyle = '#8a0068'; x.stroke(); x.fillStyle = '#fff'; x.fill();
  return x.getImageData(0, 0, 36, 36);
}
const fc = (features) => ({ type: 'FeatureCollection', features });
const lineF = (ll, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: ll } });

function applyLayers() {
  if (!mapReady) return;
  const sat = layerState.base === 'sat';
  for (const id of luftLayers) map.setLayoutProperty(id, 'visibility', sat ? 'visible' : 'none');
  luftHint();
  map.setLayoutProperty('slope', 'visibility', layerState.slope ? 'visible' : 'none');
  map.setLayoutProperty('hill', 'visibility', layerState.hill && !sat ? 'visible' : 'none');
  store.set(appKey('layers'), layerState);
}
function setTerrain(on) {
  terrainOn = on; $('b3d').setAttribute('aria-pressed', on);
  if (!mapReady) return;
  if (on) {
    map.setTerrain({ source: 'dem', exaggeration: 1.35 });
    if (map.setSky) map.setSky({ 'sky-color': '#9cc8f0', 'horizon-color': '#e6f0fa', 'fog-color': '#e6f0fa', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.4 });
    map.easeTo({ pitch: 62, duration: 900 });
  } else { map.setTerrain(null); map.easeTo({ pitch: 0, bearing: 0, duration: 700 }); }
}

/* Routen im Kartenausschnitt */
let lastList = [], focus = null; // focus = {name, c:[lon,lat]}
let refreshNo = 0, pending = false; // pending: Touren für den Ausschnitt werden noch geladen
addEventListener('online', async () => { baseTry = 0; reviveBase(); loadLaw(true).then(lawCheck); if (openNow) openNow.at = 0; reloadSlope(); startPlaces(); if (!PLACES) await loadPlaces(); refreshRoutes(); });
async function refreshRoutes() {
  if (!mapReady) return;
  if (!GEB && !gebBusy) loadGeb().then((ok) => { if (ok && mode === 'map' && !selected) renderSheet(); });
  if (!GRID) { await gridReady; if (!GRID) await loadPlaces(); if (!GRID) { if (mode === 'map' && !selected) renderSheet(); return; } }
  const no = ++refreshNo; hazView();
  const z = map.getZoom(), b = map.getBounds();
  const A = AREAS[area];
  if (z < 8 || A.soon) { startPlaces(); pending = false; map.getSource('routes').setData(fc([])); map.getSource('lifts').setData(fc([])); lastList = []; drawShut(); if (mode === 'map' && !selected) renderSheet(); return; }
  const wait = setTimeout(() => { if (no === refreshNo) { pending = true; if (mode === 'map' && !selected) renderSheet(); } }, 500);
  await loadBox(b.getWest() - 0.1, b.getSouth() - 0.1, b.getEast() + 0.1, b.getNorth() + 0.1);
  clearTimeout(wait); startPlaces();
  if (isWalk() && !WAYS.long) loadWays('long').then((ok) => ok !== undefined && refreshRoutes()); // Weitwanderwege
  if (no !== refreshNo) return; pending = false; // die Karte wurde inzwischen bewegt, der neuere Aufruf zählt
  const w = b.getWest(), s = b.getSouth(), e = b.getEast(), n = b.getNorth();
  const feats = [], list = [];
  for (const r of ROUTES.values()) {
    if (!A.kinds.includes(r.kind) || r.b[2] < w || r.b[0] > e || r.b[3] < s || r.b[1] > n) continue;
    if (area === 'skitour' && tourKind !== 'all' && !!r.piste !== (tourKind === 'piste')) continue;
    const fit = fitOf(r) || 'fit';
    const st = area === 'ski' ? openSt('run', r.id) : null; // null: für diese Gegend gibt es keine Meldungen
    const dim = st ? st === 'unknown' : !timeOk(r) || (showAll ? false : fit === 'hard');
    feats.push(lineF(r.ll, { id: r.id, col: area === 'ski' ? PISTE_COL[r.grade] : (fit === 'hard' ? '#6b7280' : GRADE_COL[r.grade]), dim, st }));
    for (const x of r.extra) feats.push(lineF(x, { id: r.id, col: (area === 'ski' ? PISTE_COL : GRADE_COL)[r.grade], dim, st }));
    if (inList(r) && !r.area) list.push(r);
  }
  map.getSource('routes').setData(fc(feats));
  const lifts = [];
  if (A.lifts && z >= 10.5) for (const l of LIFTS.values()) if (!(l.b[2] < w || l.b[0] > e || l.b[3] < s || l.b[1] > n)) lifts.push(lineF(l.ll, { st: openSt('lift', l.id) }));
  map.getSource('lifts').setData(fc(lifts));
  lastList = list; openWatch(); drawShut(); if (isWalk()) loadWaysIndex(); if (area === 'skitour') loadTourIndex();
  if (mode === 'map' && !selected) renderSheet();
}

/* ---------- Oberfläche ---------- */
let mode = 'map', selected = null, showAll = false, follow = true; // follow: Karte läuft bei der Aufnahme mit, bis jemand sie verschiebt
const TABS = [
  ['map', '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>'],
  ['log', '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6"/>'],
  ['rec', '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>'],
  ['safe', '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3zM12 8v5M12 16v.5"/>'],
  ['profile', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'],
];
function renderTabs() {
  const have = $('tabs').children; if (have.length && $('tabs').dataset.l === lang) { for (const b of have) b.setAttribute('aria-selected', b.dataset.t === tabNow); return; } // Fokus der Tastatur bleibt stehen
  $('tabs').dataset.l = lang; $('tabs').innerHTML = TABS.map(([k, ic]) => `<button data-t="${k}" class="${k === 'rec' ? 'rec' : ''}" aria-selected="${k === tabNow}"><svg viewBox="0 0 24 24">${ic}</svg><span>${t('tab_' + k)}</span></button>`).join('');
}
let tabNow = 'map';
function showTab(k) {
  if (replay) endReplay();
  tabNow = k; renderTabs();
  $('pLog').hidden = k !== 'log'; $('pSafe').hidden = k !== 'safe'; $('pProfile').hidden = k !== 'profile';
  const onMap = k === 'map' || k === 'rec';
  $('sheet').hidden = !onMap; $('topbar').hidden = !onMap || k === 'rec'; $('mapctl').hidden = !onMap;
  if (k === 'map') { mode = 'map'; renderSheet(); }
  if (k === 'rec') { mode = 'rec'; follow = true; renderRec(); }
  if (k === 'log') { renderLog(); peekSocial(); }
  if (k === 'safe') renderSafe();
  if (k === 'profile') renderProfile();
}
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.t); });

function renderAreas() {
  $('areas').innerHTML = areasOf(APP).map(([k, a]) => `<button role="tab" data-a="${k}" aria-selected="${k === area}" style="--c:${a.color}"><span class="em">${a.em}</span>${t('area_' + k)}</button>`).join('') + `<button class="other" data-app="${OTHER.id}">${OTHER.em} ${OTHER.name} ↗</button>`;
}
/* In die andere App wechseln, auf Wunsch mit einem geteilten Link. Eine laufende Aufnahme geht vor. */
function goOther(hash = '') { if (rec) return toast(t('otherBusy'), 6000); if (NATIVE) window.open(PUBLIC_ROOT + OTHER.path + hash, '_blank'); else location.href = appUrl(OTHER) + hash; }
$('areas').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.app) return goOther();
  setArea(b.dataset.a); selected = null; setSel(null); closeSearch();
  renderSheet(); refreshRoutes();
});

/* Blatt */
const sheet = $('sheet');
function setSheet(s) { sheet.dataset.s = String(s); }
(() => {
  const g = $('grab'); let y0 = null, moved = false;
  g.addEventListener('pointerdown', (e) => { y0 = e.clientY; moved = false; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointerup', (e) => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; if (Math.abs(d) > 24) { moved = true; setSheet(Math.max(0, Math.min(2, +sheet.dataset.s + (d < 0 ? 1 : -1)))); } });
  g.addEventListener('click', () => { if (moved) { moved = false; return; } setSheet((+sheet.dataset.s + 1) % 3); });
})();
const wideLow = matchMedia('(orientation:landscape) and (max-height:500px)'); // Handy quer: Blatt links statt unten
function sheetPad() { return wideLow.matches ? { top: 60, bottom: 20, left: 420, right: 70 } : innerWidth >= 900 ? { top: 130, bottom: 40, left: 440, right: 70 } : { top: 140, bottom: sheet.getBoundingClientRect().height + 20, left: 30, right: 70 }; }

function gradeBadge(r) { const say = (k) => `role="img" title="${esc(t(k))}" aria-label="${esc(t(k))}"`; if (r.noGrade || r.noAlt) return `<span class="grade gx" ${say('noGrade')}>?</span>`; return `<span class="grade ${r.kind === 'p' ? 'p' : 'g'}${r.grade}" ${say('grade' + r.grade)}>${r.grade}</span>`; }
function fitTag(r) { if (!fitOf(r)) return `<span class="tag">${t(r.circuit ? 'withLifts' : 'noGrade')}</span>`; if (r.noGrade) return `<span class="tag up">${t('noGrade')}</span>`; const f = fitOf(r), no = lawStopped(r), wait = !no && terrOpen(r), est = tourDay && dayOn() && !no && ['warn', 'none', 'far'].includes(routeState(r).adv); return `<span class="tag ${no ? 'hard' : wait || est ? '' : f}"${ROUTES.has(r.id) ? ` data-fit="${r.id}"` : ''}>${t(no ? (tourDay && dayOn() ? 'outTag' : 'lawTag') : wait ? 'terrTag' : 'fit_' + f)}</span>`; } // bei Abraten kein grünes „passt zu dir“
const title = (r) => (r.name || '').replace(/\s*[-–]?\s*fixme/i, '') || r.ref || (r.from && r.to ? `${r.from} – ${r.to}` : t(r.kind === 'p' ? 'unnamedRun' : 'unnamed'));
/* Strecke und Höhenmeter für Liste und Aufnahme: Pisten gehen bergab */
const lenOf = (r) => (r.area && !r.plan ? r.len / 2 : r.len); // Pistenflächen sind umrandet. Bei geplanten Routen steht in area die Sportart.
const sizeOf = (r) => `${fmtDist(lenOf(r))}${r.noAlt || r.circuit ? '' : r.kind === 'p' && !r.plan ? ` · ↓ ${fmtN(r.drop)} m` : ` · ↑ ${fmtN(r.gain)} m`}`;
/* Pisten bestehen oft aus vielen Abschnitten mit gleichem Namen: in der Liste nur der erste, die übrigen gezählt */
function onePerName(list) {
  if (area !== 'ski' && !isWalk()) return list;
  const seen = new Map();
  return list.filter((x) => {
    const r = x.r, k = area === 'ski' ? `${title(r)}|${r.grade}` : r.name || r.ref ? `${title(r)}|${r.grade}|${Math.round(r.len / 500)}` : r.id, y = seen.get(k);
    if (y) { y.same = (y.same || 0) + 1; return false; } seen.set(k, x); return true;
  });
}

function renderSheet() {
  if (mode !== 'map') return;
  if (selected) return renderDetail();
  const A = AREAS[area], body = $('sheetBody');
  if (A.soon) { body.innerHTML = `<div class="stack"><h2>${A.em} ${t('area_' + area)}</h2><p class="mut">${t('climbSoon')}</p></div>`; return; }
  const z = mapReady ? map.getZoom() : 0;
  const b = mapReady && z >= 8 ? map.getBounds() : null, gap = mapReady && !pending && (!GRID || (b && boxMissing(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()))); // nicht alles geladen
  const retry = gap ? `<div class="warn">${t('notLoaded')} <button class="btn alt" id="sRetry">${t('retry')}</button></div>` : pending ? `<p class="mut">${t('loadingArea')}</p>` : '';
  const bindRetry = () => { if ($('sRetry')) $('sRetry').onclick = () => { toast(t('shareLoading')); refreshRoutes().then(hideToast); }; };
  if (z < 8 || !lastList.length) {
    body.innerHTML = `<div class="stack"><h2>${t('whereTo')}</h2>${retry}${z < 8 ? '' : lawForList(focus ? focus.c : map.getCenter().toArray())}${gap || (pending && z >= 8) || (mapReady && !GRID) ? '' : `<p class="mut">${t(z < 8 ? 'whereHint' : 'noRoutesHere')}</p>`}
      <div class="row"><button class="btn" id="sLoc">${t('useLocation')}</button><button class="btn alt" id="sSearch">${t('searchPlace')}</button></div>${z < 8 ? '' : tourKindBar()}${landBtn()}${nearAreas(focus ? focus.c : z >= 8 ? map.getCenter().toArray() : me)}${planTeaser()}</div>`;
    bindAreas(body); bindTeaser(); bindTourKind(body); bindRetry();
    $('sLoc').onclick = () => locate(true); $('sSearch').onclick = () => { $('q').focus(); };
    return;
  }
  const c = focus ? focus.c : map.getCenter().toArray();
  let list = lastList.map((r) => ({ r, d: nearestOnLine(c, r.ll).d, f: fitOf(r) }));
  if (focus) list = list.filter((x) => x.d < 15000);
  const order = { fit: 0, up: 1, hard: 2, null: 3 };
  const shut = (x) => (area === 'ski' && openSt('run', x.r.id) === 'closed' ? 1 : 0);
  const want = focus ? norm(focus.name) : '', named = (x) => (want.length > 3 && norm(title(x.r)).includes(want) ? 0 : 1); // nach der Suche zuerst, was so heißt
  list.sort((a, b) => shut(a) - shut(b) || named(a) - named(b) || order[a.f] - order[b.f] || (b.r.name ? 1 : 0) - (a.r.name ? 1 : 0) || a.d - b.d);
  list = onePerName(onePerGroup(list.filter((x) => timeOk(x.r))));
  const nFit = list.filter((x) => x.f === 'fit').length;
  const shown = (showAll ? list : list.filter((x) => x.f !== 'hard')).slice(0, 80);
  const head = focus ? t(area === 'ski' ? 'runsAround' : 'toursAround', { n: fmtN(list.length), p: esc(focus.name) }) : t(area === 'ski' ? 'runsHere' : 'toursHere', { n: fmtN(list.length) });
  body.innerHTML = `<div class="stack">
    <div class="row between"><h2>${head}</h2></div>${retry}
    ${openForList()}
    ${lawForList(c)}
    ${planTeaser()}${landBtn()}
    <p class="hint">${t(area === 'ski' ? 'forYouSki' : 'forYou', { l: t('level' + levelOf()), n: fmtN(nFit) })}</p>${!nFit && !showAll && shown.length ? `<p class="warn">${t('onlyNext')}</p>` : ''}
    <div class="seg"><button data-all="0" aria-pressed="${!showAll}">${t('onlyFitting')}</button><button data-all="1" aria-pressed="${showAll}">${t('showAll')}</button></div>
    ${timeBar()}
    ${tourKindBar()}
    <div class="list">${shown.map(({ r, d, more, same }) => `<button class="ritem" data-id="${r.id}">${gradeBadge(r)}<span class="txt"><b>${esc(title(r))}</b><span class="meta">${sizeOf(r)}${r.noAlt || r.circuit ? '' : ' · ' + (twoWay(r) ? t('inTotal', { t: fmtDur(totalH(r) * 3600000) }) : fmtDur(expectedH(r) * 3600000))}${focus ? ' · ' + t('away', { d: fmtDist(d) }) : ''}</span><br>${fitTag(r)}${same ? ` <span class="tag">${t('moreParts', { n: same })}</span>` : ''}${tourTag({ r, more })}${shutTag(r)}${openTag(r)}</span></button>`).join('') || `<p class="empty">${t(area !== 'ski' && listTime !== 'all' ? 'timeNone' : 'noneFitting')}</p>`}</div>${list.length ? '' : nearAreas(c)}
    <p class="hint">${t('dataNote')}</p></div>`;
  bindTeaser(); bindTourKind(body); bindTime(body); bindRetry();
  bindAreas(body); body.querySelectorAll('[data-all]').forEach((b) => (b.onclick = () => { showAll = b.dataset.all === '1'; refreshRoutes(); renderSheet(); }));
  body.querySelectorAll('.ritem').forEach((b) => (b.onclick = () => openRoute(b.dataset.id)));
  terrList(shown.map((x) => x.r));
}

/* Kein Skigebiet am Ort, etwa in München: die nächsten Gebiete mit Entfernung (Luftlinie) */
function nearAreas(c) {
  if (!c) return '';
  const l = gebNear(c); if (!l.length) return '';
  return `<h3>${t(area === 'ski' ? 'nearAreas' : 'nearTours')}</h3><div class="list">${l.map(({ x, d }) => `<button class="ritem" data-sa="${gebList().indexOf(x)}"><span class="txt"><b>${esc(x[0])}</b><span class="meta">${landFlag(x[3])} ${t('away', { d: fmtDist(d) })} · ${esc(gebSub(x).split(' · ')[0])}</span></span></button>`).join('')}</div>`;
}
function bindAreas(body) { body.querySelectorAll('[data-sa]').forEach((b) => (b.onclick = () => { const a = gebList()[+b.dataset.sa]; if (a) goTo(a[0], [a[1], a[2]]); })); bindLandBtn(); }

function setSel(r) {
  planMarks(r); if (!mapReady) return;
  for (const [id, on] of [['routes', 1], ['routes-case', 0.9]]) map.setPaintProperty(id, 'line-opacity', r?.plan ? (id === 'routes' ? 0.45 : 0.3) : ['case', ['get', 'dim'], 0.35, on]); // andere Pisten treten zurück
  map.getSource('sel').setData(fc(r ? r.steps ? planLines(r) : [lineF(r.ll), ...r.extra.map((x) => lineF(x))] : []));
}
function fitRoute(r, opts = {}) {
  const b = new maplibregl.LngLatBounds(); [r.ll, ...(r.extra || [])].forEach((l) => l.forEach((p) => b.extend(p)));
  const pad = sheetPad(), keep = map.getPadding(); for (const k in pad) pad[k] = Math.max(0, pad[k] - (keep[k] || 0)); // die Karte rechnet ihren eigenen Rand dazu
  map.fitBounds(b, { padding: pad, maxZoom: 14, duration: 800, ...opts });
}
function openRoute(id) {
  const r = ROUTES.get(id); if (!r) return;
  selected = r; setSel(r); setSheet(1);
  renderDetail(); $('sheetBody').scrollTop = 0; fitRoute(r);
}
/* Navigation starten. Eine laufende Aufnahme bleibt bei ihrer Route. */
function startNav(r) { if (rec) { toast(t('navBusy')); return false; } navRoute = r; showTab('rec'); return true; }
function renderDetail() {
  if (selected.plan) return renderPlan();
  const r = selected, body = $('sheetBody');
  const exp = expectedH(r), base = expectedH(r, area, false);
  body.innerHTML = `<div class="stack">
    <div class="row" style="flex-wrap:nowrap;gap:12px">${gradeBadge(r)}<div style="flex:1;min-width:0"><h2>${esc(title(r))}</h2><div class="row small mut">${t('area_' + area)}${r.noGrade || r.noAlt ? '' : ' · ' + t('grade' + r.grade)} ${fitTag(r)}</div></div><button class="icon" id="dClose" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>
    ${hazForRoute(r)}
    <div class="stats">
      <div class="stat"><b>${fmtDist(lenOf(r))}</b><span>${t('length')}</span></div>
      ${r.noAlt || r.circuit ? '' : r.kind === 'p' ? `<div class="stat"><b class="dnc">↓ ${fmtN(r.drop)} m</b><span>${t('descent')}</span></div>` : `<div class="stat"><b class="upc">↑ ${fmtN(r.gain)} m</b><span>${t('ascent')}</span></div>`}
      ${r.noAlt || r.circuit ? '' : `<div class="stat"><b>${fmtDur(exp * 3600000)}</b><span>${t(twoWay(r) ? 'timeUp' : 'timeForYou')}</span></div>`}
      ${r.noAlt ? '' : `<div class="stat"><b>${fmtN(r.top)} m</b><span>${t('highest')}</span></div>
      <div class="stat"><b id="steepV">${steepText(r)}</b><span>${t('steepest')}</span></div>`}
      ${twoWay(r) ? `<div class="stat"><b>${fmtDur(totalH(r) * 3600000)}</b><span>${t(area === 'skitour' ? 'timeAllSki' : 'timeAllFoot')}</span></div>` : r.kind === 'p' ? '' : `<div class="stat"><b>${r.loop ? t('loop') : t('oneWay')}</b><span>${t('type')}</span></div>`}
    </div>
    ${r.noAlt ? `<p class="warn">${t('noAlt')}</p>` : r.circuit ? `<p class="hint">${t('circuitNote')}</p>` : ''}
    ${r.kind === 's' || r.kind === 'n' ? `<p class="hint">${t('steepNote')}</p>` : ''}
    ${r.file ? gpxNotes(r) : ''}
    ${hutNote(r)}
    ${openForRoute(r)}
    ${lawForRoute(r)}
    ${shutForRoute(r)}
    ${tourInfo(r)}
    ${r.from || r.to ? `<p class="mut">${esc(r.from || '?')} ${r.kind === 's' || r.kind === 'n' ? '–' : '→'} ${esc(r.to || '?')}</p>` : ''}
    ${extraNote(r)}
    <canvas class="prof" id="prof"></canvas><div id="profInfo" class="small mut"></div>
    <div class="row${lawStopped(r) ? '' : ' gobar'}"><button class="btn" id="dNav" style="flex:1">${t('startNav')}</button><button class="btn alt" id="d3d">3D</button></div>
    ${r.file ? '' : shareBtn(r)}
    ${Math.abs(exp - base) > 0.05 ? `<p class="hint">${t('paceNote', { a: fmtDur(base * 3600000), b: fmtDur(exp * 3600000) })}</p>` : ''}
    ${r.desc ? `<p class="small mut">${esc(r.desc)}</p>` : ''}
    ${r.file ? gpxDelBtn() : gpxBtn()}
    <p class="hint">${t('safetyShort')} · ${r.file ? t('gpxFrom') : sourceLink(r)}</p></div>`;
  bindShare(r); bindTourInfo(body);
  $('dClose').onclick = () => { selected = null; setSel(null); renderSheet(); };
  $('dNav').onclick = () => startNav(r);
  $('d3d').onclick = () => { if (!terrainOn) setTerrain(true); fitRoute(r, { pitch: 65, bearing: -20, maxZoom: 13.5, duration: 1600 }); };
  if (r.file) bindGpxFile(r); else bindGpx(r);
  requestAnimationFrame(() => profileChart($('prof'), $('profInfo'), r));
}
const steepCol = (d) => (d < 10 ? '#7fb77e' : d < 20 ? '#e8c547' : d < 30 ? '#f08a24' : '#d7263d');
let profMarker = null;
function profileChart(cv, info, r) {
  if (!cv) return; // inzwischen neu gezeichnet
  const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  const ll = r.ll, alts = r.alts, d = r.dist || cum(ll);
  const dpr = devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const c = cv.getContext('2d'); c.scale(dpr, dpr);
  const tot = d.at(-1) || 1, lo = Math.min(...alts), hi = Math.max(...alts), pad = Math.max(20, (hi - lo) * 0.08);
  const X = (v) => 44 + (w - 52) * v / tot, Y = (a) => h - 18 - (h - 28) * (a - lo + pad) / (hi - lo + 2 * pad);
  const deg = (i) => Math.atan2(Math.abs(alts[i] - alts[i - 1]), Math.max(1, d[i] - d[i - 1])) / rad;
  for (let i = 1; i < ll.length; i++) { c.fillStyle = steepCol(deg(i)); c.beginPath(); c.moveTo(X(d[i - 1]), Y(alts[i - 1])); c.lineTo(X(d[i]), Y(alts[i])); c.lineTo(X(d[i]), h - 18); c.lineTo(X(d[i - 1]), h - 18); c.fill(); }
  const css = getComputedStyle(cv); c.strokeStyle = css.getPropertyValue('--ink'); c.lineWidth = 1.5; c.beginPath(); ll.forEach((_, i) => (i ? c.lineTo(X(d[i]), Y(alts[i])) : c.moveTo(X(d[i]), Y(alts[i])))); c.stroke();
  c.fillStyle = css.getPropertyValue('--mut'); c.font = '11px system-ui';
  c.fillText(fmtN(Math.round(hi)) + ' m', 2, Y(hi) + 4); c.fillText(fmtN(Math.round(lo)) + ' m', 2, Y(lo) + 4);
  c.textAlign = 'right'; c.fillText(fmtDist(tot), w - 4, h - 4);
  const legend = `<span class="leg2"><span><i style="background:#7fb77e"></i>&lt;10°</span><span><i style="background:#e8c547"></i>10–20°</span><span><i style="background:#f08a24"></i>20–30°</span><span><i style="background:#d7263d"></i>&gt;30°</span></span>`;
  info.innerHTML = legend;
  const pick = (e) => {
    const rc = cv.getBoundingClientRect(), v = (e.clientX - rc.left - 44) / (w - 52) * tot; let i = 1; while (i < d.length - 1 && d[i] < v) i++;
    if (!profMarker) { const el = document.createElement('div'); el.className = 'mk-me'; el.style.background = 'var(--acc)'; profMarker = new maplibregl.Marker({ element: el }); }
    profMarker.setLngLat(ll[i]).addTo(map);
    info.textContent = `${fmtDist(d[i])} · ${fmtN(Math.round(alts[i]))} m · ${Math.round(deg(i))}°`;
  };
  cv.onpointermove = pick; cv.onpointerdown = pick;
  cv.onpointerleave = () => { profMarker && profMarker.remove(); info.innerHTML = legend; };
}

addEventListener('themechange', () => { if ($('prof') && selected) profileChart($('prof'), $('profInfo'), selected); });

/* ---------- Suche: Orte, Gipfel, Hütten, Routen ---------- */
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/\b(st\.|sankt|saint|santa?|sveti)(?=[\s-])/g, 'st').replace(/([aou])e/g, '$1').replace(/[-–'’.\s]+/g, ' ').trim(); // „franz senn“ findet „Franz-Senn-Hütte“
/* Städte, Dörfer und Weiler liegen in der App (data/orte-1.json). So kommen Vorschläge beim Tippen ohne fremden Dienst und auch ohne Netz. */
let TOWNS = null, townsLoad = null;
const loadTowns = () => (townsLoad ||= getJSON('data/orte-1.json').then((d) => { if (d) TOWNS = d; else townsLoad = null; }));
let qSeq = 0;
function closeSearch() { qSeq++; lastGeo = []; geoAsked = ''; $('qres').hidden = true; }
$('q').addEventListener('input', () => {
  const q = $('q').value.trim(); $('qClear').hidden = !q;
  closeSearch(); if (norm(q).length < 2) return;
  startPlaces(); if (!PLACES || !TOWNS) Promise.all([placesReady, loadTowns()]).then(() => { if ($('q').value.trim() === q && !$('qres').hidden) showResults(q, false); });
  showResults(q, !PLACES || !TOWNS);
});
$('q').addEventListener('focus', loadTowns);
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('qres').querySelector('button')?.click(); if (e.key === 'Escape') closeSearch(); }); // erster Treffer, ohne Treffer die Suche im Internet
$('qClear').onclick = () => { $('q').value = ''; $('qClear').hidden = true; closeSearch(); pin?.remove(); focus = null; renderSheet(); };
const normRow = new WeakMap(); // Namen nur einmal umrechnen
function localResults(q) {
  const n = norm(q); if (!PLACES || !n) return [];
  const best = (rows, at, max) => {
    const hit = [];
    for (const r of rows) { let s = normRow.get(r); if (s === undefined) normRow.set(r, (s = norm(r[at]))); const i = s.indexOf(n); if (i >= 0) hit.push([s === n ? 0 : i === 0 ? 1 : s[i - 1] === ' ' ? 2 : 3, r]); }
    return hit.sort((a, b) => a[0] - b[0]).slice(0, max).map((x) => x[1]); // sort ist stabil: hohe Gipfel bleiben vorn
  };
  const kinds = AREAS[area].kinds, spot = (type) => ([lon, lat, name, ele]) => ({ type, c: [lon, lat], name, sub: `${t(type)}${ele ? ` · ${fmtN(ele)} m` : ''}` });
  const ski = gebSearch(n);
  return [...ski, ...townResults(n, 5).filter((x) => !ski.some((s) => norm(s.name) === norm(x.name))), ...best(PLACES.huts, 2, 4).map(spot('hut')), ...best(PLACES.peaks, 2, 4).map(spot('peak')),
    ...best(PLACES.routes.filter((r) => kinds.includes(r[1])), 0, 4).map(([name, , lon, lat, id, key]) => ({ type: 'route', c: [lon, lat], name, id, key, sub: t('area_' + area) }))];
}
const townNorm = new WeakMap();
function townResults(n, max) { // Name am Wortanfang, große Orte zuerst (so ist die Datei sortiert)
  const hit = []; if (!TOWNS) return hit;
  for (const r of TOWNS) {
    let l = townNorm.get(r); if (!l) townNorm.set(r, (l = [r[2], ...(r[4] || [])].map(norm)));
    let s = 9; for (const x of l) { const i = x.indexOf(n); if (i < 0) continue; s = Math.min(s, x === n ? 0 : i === 0 ? 1 : x[i - 1] === ' ' ? 2 : 9); }
    if (s < 9) hit.push([s, r]);
  }
  return hit.sort((a, b) => a[0] - b[0]).slice(0, max).map(([, r]) => ({ type: 'place', c: [r[0], r[1]], name: r[2], sub: r[3] }));
}
/* Suche im Internet nur auf ausdrücklichen Wunsch: Nominatim erlaubt keine Vorschläge beim Tippen (operations.osmfoundation.org/policies/nominatim).
   dienste.json schaltet fremde Dienste ab, auch in schon installierten Apps. */
let lastGeo = [], geoBad = false, geoAsked = '', services = null;
const loadServices = () => (services ||= getJSON(PUBLIC_ROOT + 'dienste.json').then((d) => { if (!d) services = null; return d || {}; }));
async function geocode(q) {
  const my = ++qSeq; lastGeo = []; geoBad = false; geoAsked = q;
  try {
    if ((await loadServices()).ortssuche === false) throw 'aus';
    const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=${lang}&viewbox=4.9,49.7,22.7,43.4&bounded=1&q=${encodeURIComponent(q)}`;
    const r = await fetch(u, { headers: { Accept: 'application/json' }, ...slow(9000) });
    if (my !== qSeq) return; if (!r.ok) throw r.status;
    const js = await r.json();
    lastGeo = js.map((p) => ({ type: 'place', c: [Number(p.lon), Number(p.lat)], name: p.name || p.display_name.split(',')[0], sub: p.display_name.split(',').slice(1, 3).join(',').trim() }));
  } catch { lastGeo = []; geoBad = my === qSeq; }
  return my === qSeq;
}
const webBtn = (q) => (geoAsked === q ? '' : `<button data-web="1"><span class="ic">🌐</span><span><b>${t('searchWeb', { q: esc(q) })}</b><small>OpenStreetMap</small></span></button>`);
function showResults(q, pending) {
  const local = localResults(q), all = [...lastGeo.filter((g) => !local.some((l) => norm(l.name) === norm(g.name) && hav(l.c, g.c) < 1500)), ...local];
  const here = me || (mapReady ? map.getCenter().toArray() : null), twin = new Map(); for (const r of all) twin.set(norm(r.name), (twin.get(norm(r.name)) || 0) + 1);
  const far = (r) => (here && twin.get(norm(r.name)) > 1 ? ` · ${t('away', { d: fmtDist(hav(here, r.c)) })}` : ''); // gleiche Namen unterscheiden
  const ic = { place: '📍', hut: '🏠', peak: '⛰️', route: '〰️' };
  $('qres').hidden = false;
  $('qres').innerHTML = all.length ? all.slice(0, 14).map((r, i) => `<button data-i="${i}"><span class="ic">${ic[r.type]}</span><span><b>${esc(r.name)}</b><small>${esc((r.sub || '') + far(r))}</small></span></button>`).join('') + (pending ? '' : webBtn(q)) + (geoBad && !pending ? `<p class="note">${t('searchBad')}</p>` : '') : `<p class="note">${t(pending ? 'searching' : !PLACES ? 'notLoaded' : geoBad ? 'searchBad' : 'noResults')}</p>${pending ? '' : webBtn(q)}`;
  $('qres').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.web) { b.disabled = true; b.querySelector('b').textContent = t('searching'); if (await geocode(q) && $('q').value.trim() === q) showResults(q, false); return; }
    const r = all[Number(b.dataset.i)]; closeSearch(); $('q').value = r.name; $('q').blur();
    if (r.type === 'route') {
      await loadChunk(r.key); if (mode !== 'map') return; // inzwischen woanders
      if (!ROUTES.has(r.id)) return toast(t('notLoaded')); focus = null; openRoute(r.id); return;
    }
    goTo(r.name, r.c);
  };
}
async function goTo(name, c) {
  const at = (focus = { name, c }); selected = null; setSel(null); setSheet(1);
  await loadBox(c[0] - 0.25, c[1] - 0.2, c[0] + 0.25, c[1] + 0.2);
  if (!map || mode !== 'map' || focus !== at) return;
  map.flyTo({ center: c, zoom: 11.3, padding: sheetPad(), duration: 1200 });
  placePin(c);
}
let pin = null;
function placePin(c) { if (!pin) { const el = document.createElement('div'); el.className = 'mk-pin'; el.textContent = '📍'; pin = new maplibregl.Marker({ element: el, anchor: 'bottom' }); } pin.setLngLat(c).addTo(map); }
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#topbar')) closeSearch(); if (!e.target.closest('#layerMenu,#bLayers')) $('layerMenu').hidden = true; });

/* ---------- Standort ---------- */
let me = null, meMarker = null, lastPos = null, lastPosAt = 0;
const inAlps = (c) => c[0] > 3.6 && c[1] > 42.9 && ((c[0] < 18.4 && c[1] < 49.1) || (c[0] > 16 && c[0] < 22.7 && c[1] > 45.7 && c[1] < 49.7)); // Alpen, dazu Slowakei und Ungarn;
function showMe(c, acc) {
  me = c; if (acc <= 100) { lastPos = { c, acc: Math.round(acc), t: Date.now() }; if (Date.now() - lastPosAt > 60000) { lastPosAt = Date.now(); store.set('sr.lastPos', lastPos); } } // für den Notruf, bleibt auf dem Handy
  if (!map) return;
  if (!meMarker) { const el = document.createElement('div'); el.className = 'mk-me'; meMarker = new maplibregl.Marker({ element: el }); }
  meMarker.setLngLat(c).addTo(map);
}
function locate(fly) {
  if (rec) { follow = true; if (mapReady && me) map.easeTo({ center: me, padding: sheetPad(), duration: 500 }); return; } // Aufnahme läuft: nur die Karte wieder mitführen
  if (!('geolocation' in navigator)) return toast(t('noGeo'));
  const was = selected; toast(t('locating'), 16000);
  navigator.geolocation.getCurrentPosition((p) => {
    const c = [p.coords.longitude, p.coords.latitude]; showMe(c, p.coords.accuracy);
    profile.geo = 'granted'; saveProfile(); if (tabNow === 'profile') renderProfile();
    hideToast(); if (!fly || mode !== 'map' || replay || selected !== was) return; // inzwischen etwas anderes geöffnet
    if (!inAlps(c)) return toast(t('geoFar'), 7000);
    focus = { name: t('yourLocation'), c }; selected = null; setSel(null); renderSheet();
    const go = () => map.flyTo({ center: c, zoom: 11.5, bearing: 0, padding: sheetPad() }); if (mapReady) go(); else setTimeout(() => mapReady && go(), 6000);
  }, (err) => { profile.geo = err.code === 1 ? 'denied' : profile.geo; saveProfile(); toast(err.code === 1 ? t('geoDenied') : t('geoFail')); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
$('bLocate').onclick = () => locate(true);
$('b3d').onclick = () => setTerrain(!terrainOn);
$('bLayers').onclick = () => {
  const m = $('layerMenu'); m.hidden = !m.hidden; $('bLayers').setAttribute('aria-expanded', !m.hidden); if (m.hidden) return;
  m.innerHTML = `<button data-b="map" role="menuitemradio" aria-checked="${layerState.base === 'map'}">${t('lMap')}</button>
    <button data-b="sat" role="menuitemradio" aria-checked="${layerState.base === 'sat'}">${t('lSat')}</button><hr>
    <button data-t="slope" role="menuitemcheckbox" aria-checked="${layerState.slope}">${t('lSlope')} <span>${layerState.slope ? '✓' : ''}</span></button>
    ${layerState.slope ? `<div class="leg"><span><i style="background:#f5dc00"></i>30°</span><span><i style="background:#ff8c00"></i>35°</span><span><i style="background:#e61e1e"></i>40°</span><span><i style="background:#9628aa"></i>45°</span>${slopeBad ? `<b class="miss">⚠ ${t('slopeBad')}</b>` : ''}<span>${t('slopeZoom')}</span><span>${t('steepNote')}</span></div>` : ''}
    <button data-t="hill" role="menuitemcheckbox" aria-checked="${layerState.hill}">${t('lHill')} <span>${layerState.hill ? '✓' : ''}</span></button>
    ${baseOk && !offMissed ? '' : `<div class="leg">${t('baseOffline')}</div>`}`;
  m.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.b) layerState.base = b.dataset.b; else layerState[b.dataset.t] = !layerState[b.dataset.t]; applyLayers(); if (b.dataset.t === 'slope') { slopeBad = true; reloadSlope(); } $('bLayers').click(); $('bLayers').click(); };
};

/* ---------- Aufnahme mit echtem GPS (oder Simulation) ---------- */
let navRoute = null, rec = null, watchId = null, wakeLock = null, simTimer = null;
function newRec(simulated) {
  return { area, route: navRoute, sim: simulated, t0: Date.now(), pts: [], dist: 0, up: 0, down: 0, ref: null, lastT: null, kf: null,
    seen: null, offSince: null, got: {}, dropped: 0, lastHz: null, done: false };
}
/* Nur ein Fenster nimmt auf, sonst überschreiben sich die Sicherungen */
let recLock = null;
const lockRec = () => (!navigator.locks ? Promise.resolve(true) : new Promise((ok) => navigator.locks.request(appKey('rec'), { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise((free) => (recLock = free)) : null; }).catch(() => ok(true))));
const freeRec = () => { recLock?.(); recLock = null; };
/* Teil der Route, der wirklich gegangen wurde (0 bis 1), in Stücken von 50 m */
const GOT = 50, doneOf = (r) => Math.min(1, Object.keys(r.got || {}).length / Math.max(1, Math.ceil(r.route.dist.at(-1) / GOT)));
function drawTrack() { if (mapReady && rec) map.getSource('track').setData(fc(rec.pts.length > 1 ? [lineF(rec.pts.map((q) => q.c))] : [])); }
function renderRec() {
  const body = $('sheetBody'); setSheet(1); body.scrollTop = 0;
  const r = navRoute;
  if (!rec) {
    body.innerHTML = `<div class="stack">
      <h2>${t('recTitle')}</h2>
      <div class="seg" id="recArea">${areasOf(APP, false).map(([k, a]) => `<button data-a="${k}" aria-pressed="${k === area}" aria-label="${t('area_' + k)}">${a.em}</button>`).join('')}</div>
      <p class="mut">${t('area_' + area)}${r ? ' · ' + esc(title(r)) : ' · ' + t('freeRec')}</p>
      ${r ? `<div class="row small mut">${gradeBadge(r)} ${r.plan === 'ski' ? fmtDist(r.len) : sizeOf(r)} · ${t('plan')} ${fmtDur(expectedH(r) * 3600000)}</div>` : `<p class="hint">${t('pickRouteHint')}</p>`}
      <button class="btn wide" id="rStart">● ${t('startRec')}</button>
      ${r ? `<button class="btn alt wide" id="rSim">${t('simulate')}</button>` : ''}
      ${r ? `<button class="btn alt wide" id="rNoRoute">${t('withoutRoute')}</button>` : ''}
      ${r ? voiceBtn() : ''}
      <p class="hint">${t(NATIVE ? 'geoBack' : 'screenOn')}</p></div>`;
    $('recArea').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; setArea(b.dataset.a); renderRec(); refreshRoutes(); };
    $('rStart').onclick = () => startRec(false);
    if (r) { $('rSim').onclick = () => startRec(true); $('rNoRoute').onclick = () => { navRoute = null; selected = null; setSel(null); renderRec(); }; setSel(r); fitRoute(r); }
    return;
  }
  setSel(rec.route); drawTrack();
  const ski = rec.area === 'ski', tile = (id, k, c = '') => `<div class="stat"><b id="${id}" class="${c}">–</b><span>${t(k)}</span></div>`;
  body.innerHTML = `<div class="stack">
    <div class="row between"><h3>${t('area_' + rec.area)}${rec.route ? ' · ' + esc(title(rec.route)) : ''}</h3><span class="tag" id="gpsTag">GPS</span></div>
    <div class="card small" id="pauseNow" hidden></div>
    <div class="stats big">${tile('vS', 'speedKmh')}${tile('vT', 'duration')}${tile('vA', 'altitude')}</div>
    <div class="row"><button class="btn red" id="rStop" style="flex:1">■ ${t('stopSave')}</button><button class="btn alt" id="rHz">⚠ ${t('reportHazard')}</button></div>
    ${rec.route ? voiceBtn() : ''}
    <div class="stats">${tile('vMax', 'topSpeed')}${ski ? tile('vRuns', 'runs') : tile('vD', 'distance')}${tile('vPause', 'planPause')}${rec.route ? tile('vRem', 'toGoal') + tile('vEta', 'planVsYou') : ''}</div>
    <details class="more"><summary>${t('allNumbers')}</summary><div class="stats">${ski ? tile('vD', 'distance') : ''}${tile('vU', 'ascent', 'upc')}${tile('vDn', 'descent', 'dnc')}
      ${ski ? tile('vLifts', 'lifts') + tile('vAvg', 'avgRun') + tile('vLiftV', 'avgLift') + tile('vRunT', 'timeRuns') + tile('vLiftT', 'timeLifts') : tile('vAvg', 'avgSpeed')}</div></details>
    <p class="hint">${rec.sim ? t('simRunning') : t(NATIVE ? 'geoBack' : 'screenOn')}</p></div>`;
  $('rStop').onclick = stopAsk; $('rHz').onclick = reportHazard;
  updateRecView();
}
/* Laufende Aufnahme sichern: Handys beenden Seiten im Hintergrund, ohne dass die App es merkt */
let savedAt = 0, draftBad = false;
function saveDraft(force) {
  if (!rec || rec.sim || !rec.pts.length || (!force && Date.now() - savedAt < 15000)) return;
  savedAt = Date.now();
  const last = rec.pts.length - 1, peak = live?.rec === rec ? live.peak : 0;
  const thin = rec.thin || 0; // so viele Punkte kamen schon ausgedünnt aus einer früheren Sicherung
  const pts = rec.pts.filter((p, i) => i < thin || i === 0 || i === last || i % 3 === 0 || Math.abs(i - peak) <= 2); // jeder dritte Punkt reicht zum Wiederherstellen, das Höchsttempo bleibt genau
  const d = { ...rec, route: null, pts }; if (store.set(appKey('rec'), d)) { draftBad = false; return; }
  const T = readTours(); // Speicher voll: Linien alter Touren gröber machen
  while (thinOldest(T, 0)) if (store.set('sr.tours', T) && store.set(appKey('rec'), d)) return;
  if (!draftBad) { draftBad = true; toast(t('draftFull'), 9000); }
}
function clearDraft() { store.del(appKey('rec')); store.del(appKey('recRoute')); }
async function keepAwake() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveDraft(true);
  else if (rec) { keepAwake(); if (!rec.sim && Date.now() - (rec.fixAt || 0) > 10000) startWatch(); } // der Browser gibt die Bildschirmsperre beim Wechseln der App frei, das GPS schläft manchmal ein
});
addEventListener('pagehide', () => saveDraft(true));
async function offerDraft() {
  const d = store.get(appKey('rec'), null); if (!d || rec) return;
  if (!(await lockRec())) return; freeRec(); // die Aufnahme läuft gerade in einem anderen Fenster
  if (!(d.pts?.length > 1)) return clearDraft();
  const stale = Date.now() - d.pts.at(-1).t > 6 * 3600000; // von gestern: das ist eine eigene Tour
  openDialog(`<h2>${t('recBroken')}</h2><p class="mut">${t('recBrokenText', { d: fmtDate(d.t0), k: fmtDist(d.dist), u: fmtN(Math.round(d.up)) })}</p>
    ${stale ? '' : `<button class="btn wide" id="dResume">${t('recResume')}</button>`}<button class="btn ${stale ? '' : 'alt '}wide" id="dKeep">${t('recKeep')}</button><button class="btn alt wide" id="dDrop">${t('recDrop')}</button>`);
  const restore = () => { closeDialog(); d.route = store.get(appKey('recRoute'), null); d.kf = null; d.thin = d.pts.length; return d; };
  if (!stale) $('dResume').onclick = () => { const r = restore(); navRoute = r.route; showTab('rec'); startRec(false, r); };
  $('dKeep').onclick = () => finishRec(restore());
  let armed = false; $('dDrop').onclick = () => { if (armed) { clearDraft(); return closeDialog(); } armed = true; $('dDrop').textContent = t('recDropSure'); };
}
let gating = false;
async function startRec(simulated, resumed) {
  if (!simulated && !('geolocation' in navigator)) return toast(t('noGeo'));
  if (!simulated && !resumed && store.get(appKey('rec'), null)?.pts?.length > 1) return offerDraft(); // erst die alte Aufnahme klären
  if (!simulated && !resumed) { // die Abfragen können bei schlechtem Netz Sekunden dauern: Knopf sperren und sagen, was läuft
    if (gating) return; gating = true; const b = $('rStart'), was = b?.innerHTML; if (b) { b.disabled = true; b.textContent = t('gateCheck'); }
    if (lawKind(area, navRoute)) { loadLaw(); if (navRoute) terrainOf(navRoute).catch(() => {}); }
    let ok = false; try { ok = (await shutGate(navRoute)) && (await lawGate(navRoute)) && (await hazGate(navRoute)); } finally { gating = false; if (b?.isConnected) { b.disabled = false; b.innerHTML = was; } }
    if (!ok || rec) return;
  }
  if (!simulated && !(await lockRec())) return toast(t('recOther'), 7000);
  if (rec) return;
  rec = resumed || newRec(simulated); savedAt = 0; draftBad = false; follow = true; live = null; rec.watchAt = Date.now(); rec.fixAt = rec.okAt = null; rec.denied = false;
  if (!simulated && !resumed) { clearDraft(); if (rec.route) store.set(appKey('recRoute'), rec.route); }
  document.body.classList.add('recording');
  if (tabNow === 'rec') renderRec(); // die Aufnahme läuft auch, wenn die Karte noch lädt
  drawTrack();
  if (simulated) startSim(); else startWatch();
  if (rec.route && !resumed && mapReady) map.flyTo({ center: rec.route.ll[0], zoom: 14.5, pitch: terrainOn ? 55 : 0, padding: sheetPad() });
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {}); // Touren sollen nicht vom Browser aufgeräumt werden
  await keepAwake();
}
function startWatch() {
  if (!rec || rec.sim) return;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  rec.watchAt = Date.now();
  watchId = navigator.geolocation.watchPosition(onPos, (e) => { if (rec) { if (e.code === 1) rec.denied = true; gpsCheck(); } }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
/* Kommt noch GPS an? Sonst steht es groß da, statt dass alte Zahlen stehen bleiben. */
function gpsCheck() {
  if (!rec || rec.sim) return true;
  const now = Date.now(), lost = now - Math.max(rec.fixAt || 0, rec.watchAt) > 25000, rough = !lost && now - Math.max(rec.okAt || 0, rec.watchAt) > 40000;
  const bad = rec.denied ? 'geoDenied' : lost ? 'gpsLost' : rough ? 'gpsRough' : null, tag = $('gpsTag'), ban = $('banner');
  if (bad && tag && !rough) { tag.textContent = t('noGps'); tag.className = 'tag hard'; }
  if (bad === (rec.gpsBad || null)) return !bad;
  rec.gpsBad = bad;
  if (!bad) { ban.hidden = true; return true; }
  ban.hidden = false; ban.className = 'banner bad'; ban.innerHTML = `${esc(t(bad))}${allHazards().length ? ' ' + esc(t('hzOff')) : ''} <button class="btn alt" id="gpsAgain">${t('gpsAgain')}</button>`;
  $('gpsAgain').onclick = () => { rec.denied = false; startWatch(); rec.gpsBad = null; ban.hidden = true; toast(t('locating')); };
  if (bad !== 'gpsRough') alarmBeep(); say(t(bad));
  return false;
}
function startSim() { // simulierte Bewegung entlang der Route, zum Ausprobieren zu Hause
  const r = rec.route, d = r.dist; let s = 0, tSim = 0; const t0 = Date.now();
  const v = () => r.len / Math.max(60, plannedMs(r, rec.area) / 1000); // m/s, im Plantempo
  const fast = r.planH ? 60 : 12; // so viel schneller als in echt
  simTimer = setInterval(() => {
    const step = 2; tSim += step; s += v() * step * (0.85 + Math.random() * 0.3) * fast;
    if (s >= d.at(-1)) { s = d.at(-1); clearInterval(simTimer); simTimer = null; }
    let i = 1; while (i < d.length - 1 && d[i] < s) i++;
    const f = (s - d[i - 1]) / Math.max(1, d[i] - d[i - 1]), a = r.ll[i - 1], b = r.ll[i];
    const lon = a[0] + (b[0] - a[0]) * f + (Math.random() - 0.5) * 8 / 76000, lat = a[1] + (b[1] - a[1]) * f + (Math.random() - 0.5) * 8 / 111000;
    const alt = r.alts[i - 1] + (r.alts[i] - r.alts[i - 1]) * f;
    onPos({ coords: { longitude: lon, latitude: lat, accuracy: 4 + Math.random() * 5, altitude: alt, altitudeAccuracy: 8 }, timestamp: t0 + tSim * fast * 1000 }, alt);
    if (!simTimer) setTimeout(() => toast(t('simDone')), 300);
  }, 120);
}
/* Punkte der Reihe nach verarbeiten: auf die Höhe eines Punkts wird kurz gewartet, der nächste kann schon da sein */
let posQueue = Promise.resolve();
function onPos(p, knownAlt) { return (posQueue = posQueue.then(() => takePos(p, knownAlt)).catch((e) => console.error(e))); }
let demWait = 0; // bis dahin nicht auf das Höhenmodell warten (Netz zu langsam)
async function groundAt(c) {
  let tm; const late = new Promise((ok) => { tm = setTimeout(() => ok(null), Date.now() < demWait ? 20 : 1500); });
  const v = await Promise.race([elevAt(c[0], c[1]).catch(() => NaN), late]); clearTimeout(tm);
  if (v === null) { if (Date.now() >= demWait) demWait = Date.now() + 60000; return null; }
  return Number.isFinite(v) ? v : null;
}
async function takePos(p, knownAlt) {
  if (!rec) return;
  const mine = rec; rec.fixAt = Date.now(); rec.denied = false;
  const c = p.coords, acc = c.accuracy || 50, ts = p.timestamp || Date.now();
  const tag = $('gpsTag'); if (tag) { tag.textContent = `GPS ±${Math.round(acc)} m`; tag.className = 'tag ' + (acc <= 10 ? 'fit' : acc <= 25 ? 'up' : 'hard'); }
  const at = rec.pts.at(-1); // auch ungenaue Messungen zeigen, dass die Person noch am selben Ort ist
  if (at && hav(at.c, [c.longitude, c.latitude]) < Math.max(40, Math.min(acc, 150))) rec.seen = ts;
  if (acc > 35) { if (acc <= HZ_ACC) hazardStep([c.longitude, c.latitude], acc); rec.dropped++; gpsCheck(); return; }
  rec.okAt = Date.now(); gpsCheck();
  // einfacher Kalman-Filter für Position
  const z = [c.longitude, c.latitude];
  if (!rec.kf) rec.kf = { x: z, P: acc * acc, t: ts };
  else {
    const dt = Math.max(0.5, (ts - rec.kf.t) / 1000), q = 3 * dt * 3;
    const P = rec.kf.P + q * q, K = P / (P + acc * acc);
    const jump = hav(rec.kf.x, z) / dt; if (jump > (rec.area === 'ski' || rec.area === 'skitour' ? 45 : 15) && (rec.jumps = (rec.jumps || 0) + 1) < 5) { rec.dropped++; return; } // mehrmals hintereinander: die alte Stelle war falsch
    rec.jumps = 0;
    rec.kf = { x: [rec.kf.x[0] + K * (z[0] - rec.kf.x[0]), rec.kf.x[1] + K * (z[1] - rec.kf.x[1])], P: (1 - K) * P, t: ts };
  }
  hazardStep(z, acc, Number.isFinite(c.speed) && c.speed >= 0 ? c.speed : rec.speed || 0); // der gemessene Ort: der geglättete hinkt nach
  const pos = rec.kf.x;
  let alt = knownAlt, own = false; // own: Höhe vom Handy, wird am Ende möglichst durch das Höhenmodell ersetzt
  if (alt === undefined) { alt = await groundAt(pos); if (alt === null) { own = true; alt = Number.isFinite(c.altitude) ? c.altitude : NaN; } }
  if (rec !== mine) return;
  const prev = rec.pts.at(-1);
  if (prev) {
    const dd = hav(prev.c, pos), dt = (ts - prev.t) / 1000;
    rec.speed = Number.isFinite(c.speed) && c.speed >= 0 ? c.speed : dt > 0 ? dd / dt : 0;
    if (dd < 2 && dt < 20) return;
    if (dt <= 0) return;
    const far = hav(rec.mark || prev.c, pos); if (far >= Math.max(8, Math.min(acc, 20))) { rec.dist += far; rec.mark = pos; } // Wackeln im Stehen ist keine Strecke
  } else rec.mark = pos;
  if (Number.isFinite(alt) && !own) {
    if (rec.ref === null) rec.ref = alt;
    if (alt - rec.ref >= 4) { rec.up += alt - rec.ref; rec.ref = alt; } else if (rec.ref - alt >= 4) { rec.down += rec.ref - alt; rec.ref = alt; }
  }
  rec.pts.push({ c: pos, t: ts, a: Number.isFinite(alt) && !own ? Math.round(alt) : null, ...(own && Number.isFinite(alt) && { g: Math.round(alt) }), ...(Number.isFinite(c.speed) && c.speed >= 0 && { v: +c.speed.toFixed(2) }) }); // v: Tempo, vom Handy gemessen
  rec.alt = alt;
  saveDraft();
  showMe(pos, acc);
  if (rec.route) navStep(pos, acc, ts);
  lawStep(); hazWatch(pos);
  if (mapReady) {
    drawTrack();
    if (follow && mode === 'rec') {
      const vp = map.project(pos), sz = map.getCanvas().getBoundingClientRect(), pad = sheetPad();
      if (vp.x < 40 || vp.x > sz.width - 40 || vp.y < pad.top || vp.y > sz.height - pad.bottom) map.easeTo({ center: pos, padding: pad, duration: 500 });
    }
  }
  updateRecView();
}
/* Fehlende Höhen nachtragen, wenn das Höhenmodell unterwegs nicht geladen war */
async function fillAlts(pts) {
  const miss = pts.filter((p) => p.a === null); if (!miss.length) return;
  let stop = false; const all = (async () => { for (const p of miss) { if (stop) return; const v = await elevAt(p.c[0], p.c[1]).catch(() => NaN); if (Number.isFinite(v)) p.a = Math.round(v); } })();
  await Promise.race([all, new Promise((ok) => setTimeout(ok, 6000))]); stop = true;
  for (const p of pts) { if (p.a === null && p.g !== undefined) p.a = p.g; delete p.g; }
}
/* Abfahrten, Lifte und Pausen aus den Punkten berechnen (track.js) */
const midLift = (c) => { for (const l of LIFTS.values()) { if (c[0] < l.b[0] - 0.001 || c[0] > l.b[2] + 0.001 || c[1] < l.b[1] - 0.001 || c[1] > l.b[3] + 0.001) continue; if (hav(c, l.ll[0]) > 80 && hav(c, l.ll.at(-1)) > 80 && nearestOnLine(c, l.ll).d < 40) return true; } return false; };
let liftGrid = null, liftGridN = -1; // Lifte je 0,01° großem Feld
function liftsNear(c) {
  if (liftGridN !== LIFTS.size) {
    liftGridN = LIFTS.size; liftGrid = new Map();
    for (const l of LIFTS.values()) for (let x = Math.floor((l.b[0] - 6e-4) * 100); x <= Math.floor((l.b[2] + 6e-4) * 100); x++) for (let y = Math.floor((l.b[1] - 4e-4) * 100); y <= Math.floor((l.b[3] + 4e-4) * 100); y++) { const k = x * 1e5 + y; if (liftGrid.has(k)) liftGrid.get(k).push(l); else liftGrid.set(k, [l]); }
  }
  return (liftGrid.get(Math.floor(c[0] * 100) * 1e5 + Math.floor(c[1] * 100)) || []).filter((l) => c[0] >= l.b[0] - 6e-4 && c[0] <= l.b[2] + 6e-4 && c[1] >= l.b[1] - 4e-4 && c[1] <= l.b[3] + 4e-4);
}
const analyseTrack = (pts, a) => Track.analyse(pts, { slow: a !== 'ski', onLift: a === 'ski' ? midLift : null, near: a === 'ski' || a === 'skitour' ? liftsNear : null, noLift: a !== 'ski' }); // außerhalb der Piste zählt nur ein bekannter Lift, sonst hieße ein schneller Aufstieg „Lift“
let live = null; // Zwischenstand der laufenden Aufnahme, höchstens alle 5 Sekunden neu
function liveStats() {
  if (live && live.rec === rec && Date.now() - live.at < 5000) return live;
  const last = rec.pts.at(-1), pts = last && rec.seen > last.t ? [...rec.pts, { ...last, t: rec.seen }] : rec.pts;
  const A = analyseTrack(pts.every((p) => p.a === null) ? pts.map((p) => (p.g === undefined ? p : { ...p, a: p.g })) : pts, rec.area); // ohne Höhenmodell zählt die Höhe vom Handy
  return (live = { rec, at: Date.now(), ...A, runs: A.segs.filter((s) => s.k === 'run' && !s.open).length, lifts: A.segs.filter((s) => s.k === 'lift' && !s.open).length });
}
/* Namen der Pisten oder Lifte, auf denen ein Abschnitt verlief */
function namesFor(pts, lines) {
  const hits = new Map(); let n = 0, last = null;
  for (const p of pts) {
    if (last && hav(last, p.c) < 25) continue;
    last = p.c; n++;
    let best = null, bd = 40;
    for (const l of lines) {
      if (p.c[0] < l.b[0] - 0.0006 || p.c[0] > l.b[2] + 0.0006 || p.c[1] < l.b[1] - 0.0006 || p.c[1] > l.b[3] + 0.0006) continue;
      const d = nearestOnLine(p.c, l.ll).d; if (d < bd) { bd = d; best = l; }
    }
    const nm = best && (best.name || best.ref); if (!nm) continue;
    const h = hits.get(nm) || { n: 0, ref: best.ref, g: best.grade }; h.n++; hits.set(nm, h);
  }
  return [...hits].filter(([, h]) => h.n >= Math.max(2, n * 0.15)).slice(0, 4).map(([nm, h]) => (h.ref && !nm.includes(h.ref) ? h.ref + ' ' : '') + nm);
}
/* Abschnitte zum Speichern: kurz, mit Namen */
function storedSegs(A, pts, a) {
  const pistes = a === 'ski' ? [...ROUTES.values()].filter((r) => r.kind === 'p') : [], lifts = [...LIFTS.values()];
  return A.segs.map(({ i, j, open, vmax, ...s }) => {
    if (vmax) s.vmax = +vmax.toFixed(2);
    const nm = s.k === 'run' ? namesFor(pts.slice(i, j + 1), pistes) : s.k === 'lift' ? namesFor(pts.slice(i, j + 1), lifts) : [];
    if (nm.length) s.n = nm;
    return s;
  });
}
const fmtClock = (ms) => new Date(ms).toLocaleTimeString(LOCALES[li()], { hour: '2-digit', minute: '2-digit' });
const fmtMin = (ms) => (ms < 600000 ? `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')} min` : fmtDur(ms));
const fmtSpeed = (v) => fmtN(v * 3.6, 1) + ' ' + t('speedKmh');
/* Durchschnittstempo aller Abfahrten und aller Lifte, ohne Pausen */
function legSums(segs) {
  const avg = (k) => { let m = 0, ms = 0; for (const s of segs) if (s.k === k) { m += s.m; ms += s.ms; } return ms ? fmtSpeed(m / ms * 1000) : '–'; };
  return { run: avg('run'), lift: avg('lift') };
}
const unit = (s) => String(s).replace(/ (km\/[hu]|km|m|min)$/, ' <small>$1</small>'); // Einheit klein, damit die Zahl auf dem Handy Platz hat
/* Zahlen einer gespeicherten Aufnahme: das Wichtigste zuerst, alles Weitere zum Aufklappen */
function tourStats(x) {
  const ski = x.area === 'ski', st = (b, k, c = '') => `<div class="stat"><b class="${c}">${unit(b)}</b><span>${t(k)}</span></div>`;
  const segs = x.segs || [], runs = segs.filter((s) => s.k === 'run'), S = legSums(segs), alts = x.pts.map((p) => p[2]).filter((a) => a !== null);
  const pause = st(fmtDur(x.pauseMs || 0), 'planPause'), up = st('↑ ' + fmtN(x.up) + ' m', 'ascent', 'upc'), dn = ski && x.runVert ? st('↓ ' + fmtN(x.runVert) + ' m', 'skiDown', 'dnc') : st('↓ ' + fmtN(x.down) + ' m', 'descent', 'dnc'), high = alts.length ? st(fmtN(alts.reduce((a, b) => Math.max(a, b))) + ' m', 'highest') : '';
  const first = ski ? (x.vmax || !x.sim ? st(fmtSpeed(x.vmax), 'topSpeed') : '') + st(x.runs, 'runs') + st(fmtDur(x.dur), 'duration') + st(S.run, 'avgRun') + dn + pause
    : st(fmtDur(x.dur), 'duration') + st(fmtDist(x.dist), 'distance') + up + pause;
  const more = ski ? st(S.lift, 'avgLift') + st(x.lifts, 'lifts') + st(fmtDur(x.liftMs || 0), 'timeLifts') + st(fmtDur(x.runMs || 0), 'timeRuns') + st(fmtDist(runs.reduce((m, s) => m + s.m, 0)), 'runKm') + st(fmtDist(x.dist), 'distance')
      + up + high + (runs.length ? st(fmtDist(runs.reduce((m, s) => Math.max(m, s.m), 0)), 'longestRun') + st(fmtMin(runs.reduce((m, s) => m + s.ms, 0) / runs.length), 'avgRunTime') : '')
    : st(fmtSpeed(x.dist / Math.max(1, x.dur - (x.pauseMs || 0)) * 1000), 'avgSpeed') + st(fmtSpeed(x.vmax), 'topSpeed') + dn + high;
  return `<div class="stats">${first}</div><details class="more"><summary>${t('allNumbers')}</summary><div class="stats">${more}</div></details>`;
}
/* Beim Wandern und Laufen zeigt der Ablauf nur Pausen, dort ist Auf und Ab kein eigener Abschnitt */
const flowSegs = (x) => (x.segs || []).filter((s) => x.area === 'ski' || x.area === 'skitour' || s.k === 'pause');
function tourTimeline(x) {
  const EM = { run: '⛷️', lift: '🚡', climb: '⬆️', pause: '☕', gap: '📵' }, list = flowSegs(x); let n = 0;
  if (!list.length) return '';
  return `<h3>${t('dayFlow')}</h3><div class="flow">${list.map((s) => {
    const ride = s.k !== 'pause' && s.k !== 'gap', tag = ride ? 'button' : 'div';
    const name = s.k === 'run' ? `${t('oneRun')} ${++n}` : s.k === 'pause' ? t(s.queue ? 'pauseLift' : 'planPause') : s.k === 'gap' ? t('noGps') : legName(s);
    const sub = [fmtClock(s.t0), s.k === 'run' ? `↓ ${fmtN(s.hm)} m` : s.hm ? `↑ ${fmtN(s.hm)} m` : ''].filter(Boolean).join(' · ');
    const v = ride && s.ms ? `Ø ${fmtSpeed(s.m / s.ms * 1000)}${s.k === 'run' && s.vmax ? ` · max ${fmtSpeed(s.vmax)}` : ''}` : '';
    return `<${tag} class="seg-${s.k}" ${ride ? `data-leg="${s.t0}"` : ''}><i>${EM[s.k]}</i><span class="txt"><b>${name}</b>${s.n ? `<span>${esc(s.n.join(', '))}</span>` : ''}<span class="mut">${sub}</span>${v ? `<span class="mut">${v}</span>` : ''}</span><b class="ms">${fmtMin(s.ms)}${ride ? ' ›' : ''}</b></${tag}>`;
  }).join('')}</div>`;
}
const bindFlow = (x) => $('dlgBody').querySelectorAll('[data-leg]').forEach((b) => (b.onclick = () => openReplay(x, +b.dataset.leg)));
function navStep(pos, acc, ts) {
  const r = rec.route, d = r.dist;
  // Runden kreuzen sich selbst: zuerst nahe der letzten Stelle suchen, erst dann auf der ganzen Route
  const from = Math.max(0, (rec.along || 0) - 400), to = (rec.along || 0) + 1200;
  let i0 = 0; while (i0 < d.length - 2 && d[i0 + 1] < from) i0++;
  let i1 = i0 + 1; while (i1 < d.length - 1 && d[i1] < to) i1++;
  let n = nearestOnLine(pos, r.ll.slice(i0, i1 + 1)); n.i += i0;
  if (n.d > Math.max(150, acc * 3)) { const g = nearestOnLine(pos, r.ll); if (g.d < n.d * 0.5) n = g; }
  const thr = Math.max(40, acc * 1.5), all = d.at(-1), along = d[n.i - 1] + (d[n.i] - d[n.i - 1]) * n.t, on = n.d <= thr;
  if (on) { // nur wirklich gegangene Stücke zählen, auch in Gegenrichtung oder ab der Mitte
    const k = Math.floor(along / GOT), k0 = rec.onK !== undefined && Math.abs(k - rec.onK) <= 12 ? rec.onK : k; rec.got ||= {};
    for (let q = Math.min(k, k0); q <= Math.max(k, k0); q++) rec.got[q] = 1; rec.onK = k;
    if (rec.turn === undefined) rec.turn = along;
    if (along - rec.turn > (rec.dir === 1 ? 0 : 150)) { rec.dir = 1; rec.turn = along; } else if (rec.turn - along > (rec.dir === -1 ? 0 : 150)) { rec.dir = -1; rec.turn = along; }
    if (!rec.goalT && all - along < 100 && (r.plan === 'ski' ? doneOf(rec) >= 0.3 : doneOf(rec) >= 0.95 && rec.dir !== -1)) rec.goalT = ts; // Skirunde: auch nach einer Abkürzung am Ziel
  } else rec.onK = undefined;
  rec.along = along;
  const back = r.plan !== 'ski' && rec.dir === -1 && !(r.loop && rec.goalT); // zurück zum Start oder die ganze Route andersherum
  rec.remain = rec.goalT && !back ? 0 : Math.max(0, back ? along : all - along);
  const ban = $('banner'), side = on ? 0 : Math.min(Infinity, ...(r.extra || []).filter((x) => x.length > 1).map((x) => nearestOnLine(pos, x).d)); // Nebenstrecken gehören auch zur Route
  if (Math.min(n.d, side) > thr) {
    if (!rec.offSince) rec.offSince = Date.now();
    ban.hidden = false; ban.className = 'banner off'; ban.textContent = t('offRoute', { d: fmtDist(Math.min(n.d, side)) }) + (r.steps && !rec.goalT ? ` · ${t('navResume')}: ${stepText(r, stepAt(r, along))}` : '');
    if (!rec.offWarned && Date.now() - rec.offSince > 8000) { rec.offWarned = true; alarmBeep(); say(ban.textContent); }
  } else {
    if (rec.offWarned) setTimeout(() => say(ban.textContent)); rec.offSince = null; rec.offWarned = false; ban.hidden = false; ban.className = 'banner';
    ban.textContent = r.steps && !rec.goalT ? stepNow(r, along) : rec.goalT && !back ? t('goalReached') : back ? t('wayBack', { d: fmtDist(rec.remain) }) : t('onRoute', { d: fmtDist(rec.remain) });
    if (on) voiceStep(r, along, ban.textContent, back);
  }
}
/* Normalzeit ohne die eingeplante Pause, weil echte Pausen auch nicht mitzählen */
const plannedMs = (r, a) => (r.planH ? (r.planH - (r.brk ? 0.75 : 0)) * (a === 'ski' ? 1 : profile.pace[a] || 1) : expectedH(r, a, false)) * 3600000;
/* Plan und echte Gehzeit bis zum Ziel; der Rückweg zählt nicht. null: nicht vergleichbar */
function paceOf(r, A) {
  if (!r.route || r.dir === -1 && !r.goalT) return null;
  const frac = doneOf(r), end = r.goalT || r.pts.at(-1).t, rest = A.segs.reduce((n, s) => n + (s.k === 'pause' ? Math.max(0, Math.min(end, s.t1) - s.t0) : 0), 0);
  return { frac, ratio: plannedMs(r.route, r.area) * frac / Math.max(1, end - r.pts[0].t - rest) };
}
function updateRecView() {
  if (!rec) return; const gps = gpsCheck();
  if (mode !== 'rec') return;
  const set = (id, v) => { const e = $(id); if (e) e.innerHTML = unit(v); };
  const el = (rec.pts.at(-1)?.t || Date.now()) - rec.t0;
  const L = liveStats(), pn = $('pauseNow');
  set('vT', fmtDur(rec.sim ? el : Date.now() - rec.t0)); set('vD', fmtDist(rec.dist)); set('vA', Number.isFinite(rec.alt) ? fmtN(Math.round(rec.alt)) + ' m' : '–');
  set('vU', fmtN(Math.round(L.up)) + ' m'); set('vDn', fmtN(Math.round(L.down)) + ' m');
  set('vS', gps ? fmtN((rec.speed || 0) * 3.6, 1) : '–');
  set('vRuns', L.runs); set('vLifts', L.lifts); set('vPause', fmtDur(L.pauseMs)); set('vMax', fmtSpeed(L.vmax));
  const S = legSums(L.segs); set('vAvg', rec.area === 'ski' ? S.run : fmtSpeed(rec.dist / Math.max(1, el - L.pauseMs) * 1000)); set('vLiftV', S.lift); set('vRunT', fmtDur(L.runMs)); set('vLiftT', fmtDur(L.liftMs));
  if (pn) { pn.hidden = !L.now; if (L.now) pn.textContent = '☕ ' + t('pauseNow', { t: fmtDur(L.now.ms), c: fmtClock(L.now.t0) }); }
  if (rec.route) {
    set('vRem', rec.remain !== undefined ? fmtDist(rec.remain) : '–');
    const P = rec.pts.length > 1 ? paceOf(rec, L) : null;
    if (P && P.frac > 0.05) { const pct = Math.round((P.ratio - 1) * 100); set('vEta', Math.abs(pct) > 200 ? '–' : (pct >= 0 ? '+' : '') + pct + ' %'); }
  }
}
setInterval(() => rec && !rec.sim && updateRecView(), 1000);
/* Aufnahme läuft im Auto weiter: Hinweis ohne Ton, damit er beim Fahren nicht ablenkt. „Weiter“ gibt eine Stunde Ruhe (Skibus). */
function driveCheck() {
  const ban = $('banner');
  if (!rec || rec.sim || !ban.hidden || Date.now() < (rec.driveQuiet || 0) || Track.drive(rec.pts, rec.area !== 'ski') < 0) return;
  rec.driveQuiet = Date.now() + 3600000;
  ban.hidden = false; ban.className = 'banner off'; ban.innerHTML = `<div>${t('driveNow')}</div><div class="row"><button class="btn" id="drStop">${t('stopSave')}</button><button class="btn alt" id="drGo">${t('driveGo')}</button></div>`;
  $('drStop').onclick = stopRec; $('drGo').onclick = () => { ban.hidden = true; };
}
setInterval(driveCheck, 30000);

/* Zweimal tippen: mit Handschuhen oder in der Tasche ist „Beenden“ schnell getroffen */
function stopAsk() {
  const b = $('rStop'); if (!rec || rec.sim || rec.pts.length < 2 || b.dataset.sure) return stopRec();
  b.dataset.sure = 1; b.textContent = t('stopSure'); setTimeout(() => { if (b.isConnected && rec) { delete b.dataset.sure; b.textContent = '■ ' + t('stopSave'); } }, 4000);
}
async function stopRec() {
  if (!rec) return;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null; freeRec();
  if (simTimer) clearInterval(simTimer); simTimer = null;
  try { wakeLock && wakeLock.release(); } catch {} wakeLock = null;
  document.body.classList.remove('recording'); $('banner').hidden = true;
  if (map) map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); // Rand vom Mitführen der Karte wieder wegnehmen
  const r = rec; rec = null;
  if (r.pts.length < 2) { if (!r.sim) clearDraft(); toast(t('tooShort')); renderRec(); return; }
  if ($('rStop')) { $('rStop').disabled = true; $('rStop').textContent = t('recSaving'); }
  finishRec(r);
}
async function finishRec(r) {
  if (r.area === 'ski' || r.area === 'skitour') { // Pisten und Lifte entlang der Strecke laden, damit die Abfahrten Namen bekommen; ohne Netz nicht warten
    let w = 180, s = 90, e = -180, n = -90; for (const { c } of r.pts) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); }
    await Promise.race([Promise.all(keysFor(w, s, e, n).map(loadChunk)), new Promise((ok) => setTimeout(ok, 3000))]);
  }
  await fillAlts(r.pts);
  const last = r.pts.at(-1); if (r.seen > last.t) r.pts.push({ ...last, t: r.seen }); // bis zum Schluss am selben Ort gestanden
  const A = analyseTrack(r.pts, r.area), segs = storedSegs(A, r.pts, r.area), count = (k) => segs.filter((x) => x.k === k).length;
  const end = r.pts.at(-1).t, dur = end - r.pts[0].t;
  const tour = { id: 't' + Date.now(), area: r.area, name: r.route ? title(r.route) : t('area_' + r.area) + ' ' + fmtDate(r.t0), date: r.t0, dur, moving: dur - A.pauseMs, pauseMs: A.pauseMs, runMs: A.runMs, liftMs: A.liftMs, segs, dist: Math.round(A.dist), up: Math.round(A.up), down: Math.round(A.down), vmax: A.vmax, runs: count('run'), lifts: count('lift'), runVert: segs.reduce((m, x) => m + (x.k === 'run' ? x.hm : 0), 0), sim: r.sim,
    route: r.route ? { id: r.route.id, grade: r.route.grade } : null, pts: decimate(A.pts, A.sp, segs.map((q) => q.tv)) };
  let msg = '';
  if (r.route) {
    const P = paceOf(r, A);
    if (P && P.frac >= 0.8) {
      if (P.ratio > 0.4 && P.ratio < 2) { // alles andere ist ein Messfehler oder ein Umweg
        tour.ratio = P.ratio;
        if (!r.sim) msg = progressLevel(r.area, r.route, P.ratio);
      }
    } else if (!r.sim) msg = t('notCompleted', { p: Math.round(doneOf(r) * 100) });
  }
  const tours = readTours(); tours.unshift(tour);
  const saved = saveTours(tours);
  if (saved && !r.sim) clearDraft();
  if (saved) syncSoon(500);
  const cutAt = r.sim || !saved ? -1 : Track.drive(r.pts, r.area !== 'ski'), cut = cutAt < 0 ? -1 : tour.pts.findLastIndex((p) => p[3] <= r.pts[cutAt].t);
  const done = () => { openDialog(`<h2>${t(saved ? 'tourSaved' : 'storageFull')}</h2>
    ${cut > 0 ? `<div class="card stack"><p>🚗 ${t('driveEnd', { c: fmtClock(tour.pts[cut][3]) })}</p><button class="btn wide" id="dDrive">${t('driveCut')}</button></div>` : ''}
    ${tourStats(tour)}
    ${msg ? `<div class="card">${msg}</div>` : ''}
    <button class="btn alt wide" id="dMap">${t('tourOnMap')}</button>
    ${tourTimeline(tour)}
    ${r.sim ? `<p class="hint">${t('simSavedNote')}</p>` : ''}
    ${saved ? savedHint() : gpxBtn()}
    <button class="btn wide" id="dOk">${t('toLogbook')}</button>`);
  if (!saved) $('dGpx').onclick = () => saveGpx(tour.name, tour.pts); // nicht gespeichert: wenigstens als Datei sichern
  $('dOk').onclick = () => { closeDialog(); navRoute = null; setSel(null); if (mapReady) map.getSource('track').setData(fc([])); showTab('log'); };
  bindSavedHint();
  $('dMap').onclick = () => openReplay(tour); bindFlow(tour);
  if (cut > 0) $('dDrive').onclick = () => { trimDialog(tour, 0, cut); $('dCancel').onclick = done; }; };
  done();
}
/* Speicher voll: Linien der ältesten Touren gröber machen, damit die neue Tour sicher ankommt. Zahlen bleiben gleich. */
function saveTours(tours) { while (!store.set('sr.tours', tours)) if (!thinOldest(tours, 1)) return false; return true; }
/* Eine Tour auf die Hälfte der Punkte kürzen: erst die feinsten, damit nicht immer dieselbe leidet; min: ab welcher Stelle der Liste */
function thinOldest(T, min) {
  let old = null; T.forEach((x, i) => { if (i >= min && x.pts.length > 100 && (!old || x.pts.length >= old.pts.length * 0.8)) old = x; }); if (!old) return false;
  const keep = new Set((old.segs || []).map((q) => q.tv)), n = old.pts.length, half = (k) => old.pts.filter((p, i) => i % 2 === 0 || i === n - 1 || (k && keep.has(p[3]))); // schnellste Stellen behalten
  const a = half(true); old.pts = a.length < n * 0.9 ? a : half(false); return true;
}
/* Gespeicherte Touren, auch wenn einzelne Einträge beschädigt sind */
function readTours() { const l = store.get('sr.tours', []); return Array.isArray(l) ? l.filter((x) => x && x.id && AREAS[x.area]).map((x) => (Array.isArray(x.pts) ? x : { ...x, pts: [] })) : []; }
/* Punkte zum Speichern: [lon, lat, Höhe, Zeit, km/h]. Die schnellste Stelle jedes Abschnitts bleibt immer dabei. */
function decimate(pts, sp, keep) { const out = [], K = new Set(keep); let last = null; pts.forEach((p, i) => { if (!last || K.has(p.t) || hav(last.c, p.c) > 15) { out.push([+p.c[0].toFixed(5), +p.c[1].toFixed(5), p.a, p.t, +(sp[i] * 3.6).toFixed(1)]); last = p; } }); return out; }

/* Automatisch aufstufen: schneller als geplant → schwerere Touren vorschlagen */
function progressLevel(a, route, ratio) {
  const old = profile.pace[a] || 1;
  profile.pace[a] = Math.max(0.6, Math.min(1.8, old * 0.7 + ratio * 0.3));
  const L = levelOf(a); let pr = profile.progress[a] || 0, msg;
  const pct = Math.round((ratio - 1) * 100);
  if (ratio >= 1.15) {
    if (route.grade >= L) pr += route.grade > L ? 2 : 1;
    msg = t('fasterThanPlan', { p: pct });
  } else if (ratio < 0.75) {
    pr -= 1; msg = t('slowerThanPlan', { p: -pct });
  } else msg = t('asPlanned');
  if (pr >= 2 && L < 4 && (a === 'skitour' || a === 'schneeschuh' || a === 'ski')) { pr = 0; msg += ' ' + t('levelAsk', { l: t('level' + (L + 1)) }); } // im Lawinengelände und auf der Piste nie von selbst schwerer: schnell sein heißt nicht, dass man Schwereres sicher fährt oder die Gefahr einschätzen kann
  else if (pr >= 2 && L < 4) { profile.levels[a] = L + 1; pr = 0; msg += ' ' + t('levelUp', { l: t('level' + (L + 1)) }); }
  else if (pr <= -2 && L > 1) { profile.levels[a] = L - 1; pr = 0; msg += ' ' + t('levelDown', { l: t('level' + (L - 1)) }); }
  else if (pr > 0 && L < 4) msg += ' ' + t('levelNear');
  profile.progress[a] = pr; saveProfile();
  return msg;
}

/* GPX: Route oder eigene Tour als Datei, zum Beispiel für die Uhr */
function gpxText(name, pts, note) { // pts: [lon, lat, Höhe, Zeit]
  const x = (v) => esc(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${APP.name}" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${x(name)}</name>${note ? `<desc>${x(note)}</desc>` : ''}</metadata>
<trk><name>${x(name)}</name><trkseg>
${pts.map(([lon, lat, a, ts]) => `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${Number.isFinite(a) ? `<ele>${Math.round(a)}</ele>` : ''}${ts ? `<time>${new Date(ts).toISOString()}</time>` : ''}</trkpt>`).join('\n')}
</trkseg></trk>
</gpx>`;
}
const fileName = (name, ext) => (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || APP.name) + ext;
const saveGpx = (name, pts, note) => saveFile(new File([gpxText(name, pts, note)], fileName(name, '.gpx'), { type: 'application/gpx+xml' }));
async function saveFile(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { // Handy: direkt an eine App weitergeben oder sichern
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const gpxBtn = () => `<button class="btn alt wide" id="dGpx">⌚ ${t('gpxRoute')}</button>`;
const bindGpx = (r) => { $('dGpx').onclick = () => saveGpx(title(r), r.ll.map((p, i) => [p[0], p[1], r.alts[i]]), 'Data © OpenStreetMap contributors, ODbL'); };

/* ---------- Logbuch ---------- */
function renderLog() {
  const all = readTours(), tours = all.filter((x) => isMine(x.area)), away = all.filter((x) => !isMine(x.area));
  const now = seasonOf(Date.now()), season = tours.filter((x) => !x.sim && seasonOf(x.date) >= now); // Saison wie in der Rangliste ab September
  const by = {}; for (const x of season) { const s = by[x.area] ||= { n: 0, up: 0, vert: 0, dist: 0, dur: 0, runs: 0, vmax: 0 }; s.n++; s.up += x.up; s.vert += x.runVert || 0; s.dist += x.dist; s.dur += x.dur; s.runs += x.runs || 0; s.vmax = Math.max(s.vmax, x.vmax || 0); }
  const tot = season.reduce((a, x) => ({ up: a.up + x.up, dist: a.dist + x.dist, dur: a.dur + x.dur, days: a.days.add(new Date(x.date).toDateString()) }), { up: 0, dist: 0, dur: 0, days: new Set() });
  /* Touren der anderen App sind hier auch zu sehen: Auf dem iPhone-Home-Bildschirm hat jede App ihren eigenen Speicher, ältere Wanderungen liegen dann nur in SkiRoute */
  const row = (x) => `<div class="tourrow"><button class="ritem" data-t="${x.id}"><span class="grade" style="background:${AREAS[x.area].color}">${AREAS[x.area].em}</span><span class="txt"><b>${esc(x.name)}</b><span class="meta">${fmtDate(x.date)} · ${fmtDur(x.dur)} · ${fmtDist(x.dist)} · ${x.area === 'ski' && x.runVert ? '↓ ' + fmtN(x.runVert) : '↑ ' + fmtN(x.up)} m${x.area === 'ski' ? ' · ' + x.runs + ' ' + t('runs') : ''}${x.pauseMs ? ' · ' + t('planPause') + ' ' + fmtDur(x.pauseMs) : ''}${x.ratio ? ' · ' + (x.ratio >= 1 ? '+' : '') + Math.round((x.ratio - 1) * 100) + ' %' : ''}${x.sim ? ' · ' + t('simShort') : ''}</span></span></button>${x.sim ? '' : `<button class="btn alt" data-gpx="${x.id}" aria-label="${t('gpxTour')}">GPX</button>`}</div>`;
  $('pLog').innerHTML = `<div class="inner">
    <h1>${t('tab_log')}</h1>
    <div class="card stack"><h3>${t('season')}</h3>
      <div class="stats"><div class="stat"><b>${tot.days.size}</b><span>${t('daysOut')}</span></div>${by.ski?.vert ? `<div class="stat"><b class="dnc">${fmtN(by.ski.vert)} m</b><span>${t('skiDown')}</span></div>` : `<div class="stat"><b class="upc">${fmtN(tot.up)} m</b><span>${t('ascent')}</span></div>`}<div class="stat"><b>${fmtDist(tot.dist)}</b><span>${t('distance')}</span></div></div>
      ${Object.entries(by).map(([a, s]) => `<div class="row between small"><span>${AREAS[a].em} ${t('area_' + a)} · ${s.n}×</span><span class="mut">${a === 'ski' ? '↓ ' + fmtN(s.vert) : '↑ ' + fmtN(s.up)} m · ${fmtDur(s.dur)}${a === 'ski' ? ' · ' + s.runs + ' ' + t('runs') + ' · ' + fmtN(s.vmax * 3.6) + ' ' + t('speedKmh') : ''}</span></div>`).join('') || `<p class="mut">${t('noToursYet')}</p>`}
    </div>
    ${resortsCard()}
    ${friendsCard()}
    <div class="card stack"><h3>${t('yourLevel')}</h3>${levelCards()}</div>
    <h3>${t('tours')}</h3>
    <div class="list">${tours.map(row).join('') || `<p class="empty">${t('noToursYet')}</p>`}</div>
    ${away.length ? `<details class="card more"><summary>${OTHER.em} ${t('toursOther', { n: away.length })}</summary><div class="stack" style="margin-top:10px"><div class="list">${away.map(row).join('')}</div><button class="btn alt wide" id="lOther">${t('openOther')} ↗</button></div></details>` : ''}</div>`;
  if ($('lOther')) $('lOther').onclick = () => goOther();
  $('pLog').querySelectorAll('[data-gpx]').forEach((b) => (b.onclick = () => { const x = all.find((y) => y.id === b.dataset.gpx); saveGpx(x.name, x.pts); }));
  bindFriends(); bindResorts();
  $('pLog').querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => openTour(all.find((y) => y.id === b.dataset.t))));
}
function openTour(tour) {
  const { x } = tourData(tour);
  openDialog(`<h2>${esc(x.name)}</h2>${tourStats(x)}
    ${x.pts.length > 1 ? `<button class="btn wide" id="dMap">${t('tourOnMap')}</button>` : ''}${tourTimeline(x)}
    ${x.pts.length > 1 ? `<p class="hint">✂ ${t('trimWhere')}</p>` : ''}<button class="btn alt wide" id="dClose">${t('close')}</button><button class="btn alt wide" id="dDel">${t('tourDelete')}</button>`);
  $('dClose').onclick = closeDialog; bindFlow(tour); bindDelete($('dDel'), tour.id);
  if ($('dMap')) $('dMap').onclick = () => openReplay(tour);
}
function levelCards() {
  return areasOf(APP, false).map(([a, A]) => {
    const L = levelOf(a), pr = Math.max(0, profile.progress[a] || 0), pace = profile.pace[a];
    return `<div class="stack" style="gap:4px"><div class="row between"><b>${A.em} ${t('area_' + a)}</b><span>${t('level' + L)}</span></div><div class="bar"><i style="width:${L === 4 ? 100 : ((L - 1) / 3 + pr / 6) * 100}%"></i></div>${pace ? `<span class="small mut">${t('paceIs', { p: Math.round(pace * 100) })}</span>` : ''}</div>`;
  }).join('');
}

/* ---------- Profil ---------- */
function renderProfile() {
  $('pProfile').innerHTML = `<div class="inner">
    <h1>${t('tab_profile')}</h1>
    ${accountCard()}
    <label class="f">${t('yourName')}<input type="text" id="pName" maxlength="40" value="${esc(profile.name)}"></label>
    <div class="card stack"><h3 id="thT">${t('theme')}</h3><div class="seg" id="pTheme" role="group" aria-labelledby="thT">${THEMES.map((k) => `<button data-v="${k}" aria-pressed="${themePick === k}">${t('theme_' + k)}</button>`).join('')}</div><p class="hint">${t('themeHint')}</p></div>
    <div class="card stack"><h3>${t('levelsTitle')}</h3><p class="hint">${t('levelsHint')}</p>
      ${areasOf(APP, false).map(([a, A]) => `<div class="stack" style="gap:6px"><b>${A.em} ${t('area_' + a)}</b><div class="lvl" data-a="${a}">${[1, 2, 3, 4].map((l) => `<button data-l="${l}" aria-pressed="${levelOf(a) === l}">${t('level' + l)}</button>`).join('')}</div></div>`).join('')}
    </div>
    <label class="f">${t('language')}<select id="pLang">${LANGS.map((l, i) => `<option value="${l}" ${l === lang ? 'selected' : ''}>${LANG_NAMES[i]}</option>`).join('')}</select></label>
    <div class="card stack"><h3>${t('locationTitle')}</h3><p class="mut">${t(profile.geo === 'granted' ? 'geoOn' : profile.geo === 'denied' ? 'geoOffHelp' : 'geoAsk')}</p><button class="btn alt" id="pGeo">${t('useLocation')}</button></div>
    ${backupCard()}
    ${otherCard()}
    <p class="hint">${t(session() ? 'acPrivacy' : 'privacy')}</p>
    <a class="btn alt" href="${NATIVE ? PUBLIC_ROOT : ''}recht.html" target="_blank" rel="noopener">${t('legal')}</a>
    <button class="btn alt" id="pReset">${t('resetData')}</button><p class="hint">${t('resetBoth')}</p></div>`;
  $('oGo').onclick = () => goOther(); bindBackup();
  drawAccount();
  $('pName').oninput = (e) => { profile.name = e.target.value.trim(); saveProfile(); renderAvatar(); };
  $('pProfile').querySelectorAll('.lvl').forEach((g) => (g.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; profile.levels[g.dataset.a] = +b.dataset.l; profile.progress[g.dataset.a] = 0; saveProfile(); renderProfile(); refreshRoutes(); }));
  $('pTheme').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; setTheme(b.dataset.v); $('pTheme').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); };
  $('pLang').onchange = (e) => setLang(e.target.value);
  $('pGeo').onclick = () => locate(false);
  $('pReset').onclick = () => { if (!confirmReset()) return; if (watchId !== null) navigator.geolocation.clearWatch(watchId); rec = null; try { localStorage.clear(); } catch {} (canOffline ? caches.delete(OFF_CACHE) : Promise.resolve()).catch(() => {}).finally(() => location.reload()); }; // gespeicherte Karten gehören auch dazu
}
/* Hinweis auf die andere App: Name und ihre Sportarten */
const otherSports = () => areasOf(OTHER).map(([k, a]) => `${a.em} ${t('area_' + k)}`).join(' · ');
const otherCard = () => `<div class="card stack"><h3>${OTHER.em} ${OTHER.name}</h3><p>${t('other_' + OTHER.id)}</p><p class="small mut">${otherSports()}</p><button class="btn alt" id="oGo">${t('openOther')} ↗</button></div>`;
/* Einmalig für alle, die SkiRoute vor der Teilung kannten */
function splitNotice() {
  const moved = AREAS[profile.area] && !isMine(profile.area);
  openDialog(`<h2>${t('splitTitle')}</h2><p class="mut">${t('splitText')}</p>
    <div class="card stack" style="gap:2px"><b>${APPS.ski.em} ${APPS.ski.name}</b><span class="small mut">${areasOf(APPS.ski).map(([k]) => t('area_' + k)).join(' · ')}</span></div>
    <div class="card stack" style="gap:2px"><b>${APPS.tour.em} ${APPS.tour.name}</b><span class="small mut">${areasOf(APPS.tour).map(([k]) => t('area_' + k)).join(' · ')}</span></div>
    <button class="btn ${moved ? '' : 'alt '}wide" id="sGo">${t('openOther')} ↗</button><button class="btn ${moved ? 'alt ' : ''}wide" id="sStay">${t('stayHere')}</button>`);
  const seen = () => { delete profile.splitNew; profile.walkSeen = true; saveProfile(); closeDialog(); };
  $('sGo').onclick = () => { seen(); goOther(); }; $('sStay').onclick = seen;
}
/* Wandern gehörte bis Dezember 2026 zu SkiRoute: einmal Bescheid sagen, wer es dort benutzt hat */
const walkMoved = () => APP === APPS.ski && !profile.walkSeen && (profile.apps?.ski?.area === 'wandern' || readTours().some((x) => x.area === 'wandern'));
function walkNotice() {
  openDialog(`<h2>${AREAS.wandern.em} ${t('walkTitle')}</h2><p class="mut">${t('walkText')}</p>
    <button class="btn wide" id="sGo">${t('openOther')} ↗</button><button class="btn alt wide" id="sStay">${t('stayHere')}</button>`);
  const seen = () => { profile.walkSeen = true; if (profile.apps.ski.area === 'wandern') profile.apps.ski.area = 'ski'; saveProfile(); closeDialog(); };
  $('sGo').onclick = () => { profile.apps.tour = { ...profile.apps.tour, on: true, area: 'wandern' }; seen(); goOther(); }; $('sStay').onclick = seen;
}
let resetArm = 0;
function confirmReset() { if (Date.now() - resetArm < 4000) return true; resetArm = Date.now(); toast(t('resetConfirm')); return false; }
function renderAvatar() { $('avatar').textContent = ([...(profile.name || '?')][0]).toUpperCase(); $('avatar').setAttribute('aria-label', t('tab_profile')); }
$('avatar').onclick = () => showTab('profile');

/* ---------- Erster Start ---------- */
function onboarding(step = 0) {
  if (step === 0) {
    openDialog(`<h2>${t('welcome')}</h2><p class="mut">${t('welcome_' + APP.id)}</p>
      <div class="stack">${areasOf(APP).length === 1 ? `<button class="btn wide" data-a="${areasOf(APP)[0][0]}">${t('letsGo')}</button>` : areasOf(APP, false).map(([k, a]) => `<button class="btn alt wide" data-a="${k}" style="justify-content:flex-start">${a.em} ${t('area_' + k)}${a.soon ? ' · ' + t('soon') : ''}</button>`).join('')}</div>
      <button class="btn alt wide" id="oOther" style="flex-direction:column;gap:2px"><span>${OTHER.em} ${t('openOther')} ↗</span><span class="small mut" style="font-weight:400">${otherSports()}</span></button>
      <select id="oLang" aria-label="${t('language')}">${LANGS.map((l, i) => `<option value="${l}" ${l === lang ? 'selected' : ''}>${LANG_NAMES[i]}</option>`).join('')}</select>${CLOUD_ON ? `<button class="btn alt wide" id="oAcc">${t('acHave')}</button>` : ''}`);
    $('oOther').onclick = () => goOther();
    if ($('oAcc')) $('oAcc').onclick = () => loginDialog(() => { if (!isOnboarded()) onboarding(0); });
    $('oLang').onchange = (e) => { setLang(e.target.value); onboarding(0); };
    $('dlgBody').querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { setArea(b.dataset.a); onboarding(AREAS[area].soon ? 2 : 1); }));
  } else if (step === 1) {
    openDialog(`<div class="row" style="flex-wrap:nowrap"><button class="icon" id="oBack" aria-label="${t('backStep')}" style="color:var(--mut)">←</button><h2>${t('howGood', { a: t('area_' + area) })}</h2></div><p class="mut">${t('howGoodText')}</p>
      <div class="stack">${[1, 2, 3, 4].map((l) => `<button class="btn alt wide" data-l="${l}" style="flex-direction:column;align-items:flex-start;gap:2px"><b>${t('level' + l)}</b><span class="small mut" style="font-weight:400;text-align:left">${t((area === 'trail' ? 'levelDescT' : area === 'ski' ? 'levelSki' : 'levelDesc') + l)}</span></button>`).join('')}</div>`);
    $('oBack').onclick = () => onboarding(0);
    $('dlgBody').querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => { profile.levels[area] = +b.dataset.l; saveProfile(); onboarding(2); }));
  } else {
    openDialog(`<div class="row" style="flex-wrap:nowrap"><button class="icon" id="oBack" aria-label="${t('backStep')}" style="color:var(--mut)">←</button><h2>${t('locationTitle')}</h2></div><p class="mut">${t('geoWhy')}</p>
      <button class="btn wide" id="oGeo">${t('allowLocation')}</button><button class="btn alt wide" id="oLater">${t('later')}</button>`);
    const done = () => { profile.onboarded = true; setApp({ on: true }); closeDialog(); refreshRoutes(); renderSheet(); };
    $('oBack').onclick = () => onboarding(AREAS[area].soon ? 0 : 1);
    $('oGeo').onclick = () => { done(); locate(true); };
    $('oLater').onclick = done;
  }
}

/* ---------- Hilfen ---------- */
/* Solange ein Dialog offen ist, ist alles dahinter für Tastatur und Vorleser gesperrt. Danach geht es dort weiter, wo man war. */
let dlgFrom = null;
const behind = () => [...document.body.children].filter((e) => !['dlg', 'toast', 'live'].includes(e.id) && !e.classList.contains('alarm') && e.tagName !== 'SCRIPT');
const FOCUSABLE = 'button,input,select,textarea,a[href]';
function openDialog(html) {
  const b = $('dlgBody'), was = $('dlg').hidden ? null : [...b.querySelectorAll(FOCUSABLE)].indexOf(document.activeElement), old = b.querySelector('h2')?.textContent;
  if ($('dlg').hidden) dlgFrom = document.activeElement;
  b.innerHTML = html; $('dlg').hidden = false; b.scrollTop = 0; /* erst sichtbar, dann nach oben: verborgen merkt sich der Browser die alte Stelle */ behind().forEach((e) => (e.inert = true));
  const h = b.querySelector('h2'); if (h) { h.id = 'dlgH'; b.setAttribute('aria-labelledby', 'dlgH'); } else b.removeAttribute('aria-labelledby');
  const same = was !== null && was >= 0 && old === h?.textContent ? b.querySelectorAll(FOCUSABLE)[was] : null; // neu gezeichnet, zum Beispiel nach einem Tipp im Planer
  b.tabIndex = -1; (same || b).focus({ preventScroll: true });
}
function closeDialog() { $('dlg').hidden = true; behind().forEach((e) => (e.inert = false)); if (dlgFrom?.isConnected && dlgFrom !== document.body) dlgFrom.focus({ preventScroll: true }); dlgFrom = null; }
/* Zurück-Taste am Handy: schließt erst, was offen ist, statt die App samt Aufnahme zu beenden */
let backArmed = false;
function armBack() { if (backArmed || !matchMedia('(pointer: coarse)').matches) return; history.pushState({ sr: 1 }, ''); backArmed = true; }
function closeTop() { // true: etwas wurde geschlossen
  if (!$('dlg').hidden) { $('dlgBody').querySelector(DLG_NO + ',#oBack,#dOk')?.click(); return true; }
  if (!$('layerMenu').hidden) { $('bLayers').click(); return true; }
  if (!$('qres').hidden) { closeSearch(); return true; }
  if (replay) { $('rpClose').click(); return true; }
  if (tabNow !== 'map') { showTab('map'); return true; }
  if (selected && !rec) { selected = null; setSel(null); renderSheet(); return true; }
  return false;
}
addEventListener('click', armBack, true);
addEventListener('popstate', (e) => {
  if (e.state?.sr) { backArmed = true; return; } if (!backArmed || location.hash) return; // ein Link in der Adresse ist kein Zurück
  backArmed = false; if (closeTop()) return armBack();
  if (rec) { armBack(); return toast(t('backRec'), 6000); }
  toast(t('backAgain'));
});
const DLG_NO = '#pX,#dClose,#dCancel,#lawBack,#shutNo,#shutOk,#lnkOk,#frNo,#frNameX,#acX';
addEventListener('keydown', (e) => { // Escape tippt auf „Abbrechen“, damit wartende Fragen eine Antwort bekommen
  if (e.key !== 'Escape') return; if (!$('layerMenu').hidden) return $('bLayers').click();
  if (!$('dlg').hidden) $('dlgBody').querySelector(DLG_NO)?.click();
});
/* Für Vorleseprogramme: nur wenn sich etwas Wichtiges ändert */
function say(msg) { speak(msg); $('live').textContent = ''; setTimeout(() => ($('live').textContent = msg), 50); }
let toastT = null;
function toast(msg, ms = 3500) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(hideToast, ms); }
function hideToast() { $('toast').hidden = true; }
function setLang(l) {
  lang = l; store.set('sr.lang', l); document.documentElement.lang = l;
  document.title = APP.name + ': ' + areasOf(APP, false).map(([k]) => t('area_' + k)).join(', ');
  $('q').placeholder = t('searchPh'); $('q').setAttribute('aria-label', t('searchLong')); $('qClear').setAttribute('aria-label', t('close')); $('grab').setAttribute('aria-label', t('sheetSize'));
  $('bLayers').setAttribute('aria-label', t('layers')); $('bLocate').setAttribute('aria-label', t('myLocation')); $('b3d').setAttribute('aria-label', t('view3d'));
  renderTabs(); renderAreas(); renderAvatar(); showTab(tabNow);
}

/* ---------- Start ---------- */
setLang(lang);
initMap();
initSafety();
initOpen();
gridReady.then(() => refreshRoutes());
if (dayOn() && marks().length) setTimeout(() => checkMarks().catch(console.error), 3000);

if (!backupStart() && !openLink(location.href)) { if (!isOnboarded()) onboarding(0); else if (profile.splitNew && APP === APPS.ski && !location.hash) splitNotice(); else if (walkMoved()) walkNotice(); }
addEventListener('hashchange', () => openLink(location.href));
startAccount(); startMelden();
if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') {
  const first = !navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {});
  if (first) navigator.serviceWorker.addEventListener('controllerchange', () => placesReady.then(() => { // beim ersten Besuch kamen die Daten vor dem Speicher: noch einmal holen, damit es auch ohne Netz geht
    for (const x of performance.getEntriesByType('resource')) if (x.name.startsWith(location.origin) && /\/(data|tiles)\//.test(x.name)) fetch(x.name).catch(() => {});
  }), { once: true });
}
