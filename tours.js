'use strict';
/* Skitouren vom Tal bis zum Gipfel, auch entlang von Pisten. Zusammengesetzt aus OpenStreetMap mit tools/touren (siehe README dort).
   Mehrere Wege vom selben Ort auf denselben Gipfel gehören zu einer Gruppe (grp) und stehen in der Liste als ein Eintrag. */
const TOUR_HIDE = new Set(), TOUR_NAMES = {}, TOUR_CHUNKS = {};
let tourKeys = new Set(), tourIndex = null, tourKind = store.get(appKey('tourKind'), 'all'); // all | tour | piste
function loadTourIndex() {
  return (tourIndex ||= Promise.all([placesReady, getJSON('data/t1_index.json')]).then(([, d]) => {
    if (!d) { tourIndex = null; return; } // ohne Netz: beim nächsten Mal wieder versuchen
    tourKeys = new Set(d.c); d.hide.forEach((i) => TOUR_HIDE.add(i)); Object.assign(TOUR_NAMES, d.names);
    if (PLACES) for (const [n, lon, lat, id, key] of d.r) PLACES.routes.push([n, 's', lon, lat, id, 't1_' + key]);
  }));
}
async function loadTours(key) { // Kachel mit den vorhandenen und den zusammengesetzten Touren
  await loadTourIndex();
  await Promise.all([key.startsWith('t1_') ? null : loadChunk(key), loadTourChunk(key.replace('t1_', ''))]);
}
function loadTourChunk(key) {
  if (!tourKeys.has(key)) return null;
  return (TOUR_CHUNKS[key] ||= getJSON(`data/t1_${key}.json`).then((d) => { if (d) decodeChunk(d); else delete TOUR_CHUNKS[key]; }));
}
/* Zusätzliche Angaben aus den Daten an die Route hängen */
function tourExtras(rt, r) {
  if (rt.kind !== 's') return;
  if (!rt.name && TOUR_NAMES[rt.id]) rt.name = TOUR_NAMES[rt.id];
  if (!r.g) return;
  rt.grp = r.g; rt.piste = !!r.pi; rt.mix = r.m; rt.refs = r.rf || []; rt.cc = r.cc || null; rt.hand = !!r.h;
}
const isBuilt = (r) => !!r?.grp;
const inTourKind = (r) => area !== 'skitour' || (!TOUR_HIDE.has(r.id) && (tourKind === 'all' || (tourKind === 'piste') === !!r.piste));
/* Aufsteigen auf Pisten ist in Italien verboten, wenn das Skigebiet es nicht ausdrücklich erlaubt: nicht von selbst vorschlagen */
const canSuggest = (r) => !TOUR_HIDE.has(r.id) && !(r.piste && r.cc === 'IT') && !r.hand;
const mainColor = (r) => { const m = r.mix.slice(1, 5), i = m.indexOf(Math.max(...m)); return i + 1; };
/* „Piste, meist blau (40, 43a)“ */
function wayText(r) {
  if (!isBuilt(r)) return '';
  if (r.hand) return t('viaLift');
  if (!r.piste) return t('viaOpen');
  return t('viaPiste', { c: t('pc' + mainColor(r)) }) + (r.refs.length ? ` (${r.refs.slice(0, 4).join(', ')})` : '');
}
const groupOf = (r) => [...ROUTES.values()].filter((x) => x.grp === r.grp).sort((a, b) => a.hand - b.hand || a.len - b.len);
/* Liste: je Gruppe nur der passendste Weg */
function onePerGroup(list) {
  const seen = new Map(), out = [];
  for (const x of list) { if (!isBuilt(x.r)) { out.push(x); continue; } const y = seen.get(x.r.grp); if (y) y.more++; else { x.more = 0; seen.set(x.r.grp, x); out.push(x); } }
  return out;
}
function tourTag(x) {
  if (!isBuilt(x.r)) return '';
  return ` <span class="tag">${esc(x.r.piste || x.r.hand ? t('tagPiste') : t('tagOpen'))}</span>${x.more ? ` <span class="tag">${t('moreWays', { n: x.more + 1 })}</span>` : ''}${x.r.piste && x.r.cc === 'IT' ? ` <span class="tag hard">${t('tagBan')}</span>` : ''}`;
}
function tourKindBar() {
  return area !== 'skitour' ? '' : `<div class="seg">${['all', 'tour', 'piste'].map((k) => `<button data-kind="${k}" aria-pressed="${tourKind === k}">${t('kind_' + k)}</button>`).join('')}</div>`;
}
function bindTourKind(body) {
  body.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { tourKind = b.dataset.kind; store.set(appKey('tourKind'), tourKind); refreshRoutes(); renderSheet(); }));
}
/* In der Einzelansicht: andere Wege auf denselben Gipfel und was auf der Piste gilt */
function tourInfo(r) {
  if (!isBuilt(r)) return '';
  const g = groupOf(r);
  const ways = g.length < 2 ? '' : `<h3>${t('otherWays', { n: g.length })}</h3><div class="list">${g.map((x) => `<button class="ritem" data-way="${x.id}" aria-pressed="${x === r}">${gradeBadge(x)}<span class="txt"><b>${esc(wayText(x))}</b><span class="meta">${fmtDist(x.len)} · ↑ ${fmtN(x.gain)} m · ${fmtDur(expectedH(x) * 3600000)}</span></span></button>`).join('')}</div>`;
  const rule = r.piste ? `<div class="law ${r.cc === 'IT' ? 'stop' : 'warn'}"><b>${t('ruleHead')}</b><span>${t(['AT', 'DE', 'CH', 'IT', 'FR'].includes(r.cc) ? 'rule_' + r.cc : 'rule_x')}</span><span>${t('ruleAll')}</span></div>` : '';
  const hand = r.hand ? `<div class="law stop"><b>${t('handHead')}</b><span>${t('handText')}</span></div>` : '';
  return `<p class="mut">${esc(wayText(r))}</p>${ways}${hand}${rule}`;
}
function bindTourInfo(body) { body.querySelectorAll('[data-way]').forEach((b) => (b.onclick = () => openRoute(b.dataset.way))); }
const sourceLink = (r) => (isBuilt(r) ? t('builtFrom') : `<a href="https://www.openstreetmap.org/${r.id[0] === 'r' ? 'relation' : 'way'}/${r.id.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a>`);
