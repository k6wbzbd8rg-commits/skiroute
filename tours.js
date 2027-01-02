'use strict';
/* Skitouren vom Tal bis zum Gipfel, auch entlang von Pisten. Zusammengesetzt aus OpenStreetMap mit tools/touren (siehe README dort).
   Mehrere Wege vom selben Ort auf denselben Gipfel gehören zu einer Gruppe (grp) und stehen in der Liste als ein Eintrag. */
const TOUR_HIDE = new Set(), TOUR_NAMES = {}, TOUR_CHUNKS = {};
const TOUR_SETS = ['t1', 't2', 's1']; // t1, t2: aus OpenStreetMap zusammengesetzt (t2: Slowakei, Ungarn und spätere Ergänzungen), s1: Schweiz, amtlich (swisstopo und SAC)
let tourKeys = new Set(), tourIndex = null, tourKind = 'all'; // all | tour | piste
function loadTourIndex() {
  startPlaces();
  return (tourIndex ||= Promise.all([placesReady, ...TOUR_SETS.map((s) => getJSON(`data/${s}_index.json`))]).then(([, ...sets]) => {
    if (sets.some((d) => !d)) { tourIndex = null; MISSING.add('tours'); return; } // ohne Netz: beim nächsten Mal wieder versuchen
    MISSING.delete('tours'); if (!PLACES) tourIndex = null; // Ortsnamen fehlen noch: beim nächsten Mal die Tournamen für die Suche nachtragen
    sets.forEach((d, i) => {
      const s = TOUR_SETS[i] + '_'; d.c.forEach((k) => tourKeys.add(s + k)); d.hide.forEach((id) => TOUR_HIDE.add(id)); Object.assign(TOUR_NAMES, d.names);
      if (PLACES) for (const [n, lon, lat, id, key] of d.r) PLACES.routes.push([n, 's', lon, lat, id, s + key]);
    });
  }));
}
async function loadTours(key) { // Kachel mit den vorhandenen, den zusammengesetzten und den amtlichen Touren
  const k = key.replace(/^[ts]\d_/, ''); await loadTourIndex();
  await Promise.all([k === key ? loadChunk(key) : null, ...TOUR_SETS.map((s) => loadTourChunk(s + '_' + k))]);
}
function loadTourChunk(key) {
  if (!tourKeys.has(key)) return null;
  return (TOUR_CHUNKS[key] ||= getJSON(`data/${key}.json`).then((d) => { if (d) { MISSING.delete(key); decodeChunk(d); } else { delete TOUR_CHUNKS[key]; MISSING.add(key); } }));
}
/* Zusätzliche Angaben aus den Daten an die Route hängen */
function tourExtras(rt, r) {
  if (rt.kind !== 's') return;
  if (!rt.name && TOUR_NAMES[rt.id]) rt.name = TOUR_NAMES[rt.id];
  rt.cc = r.cc || null; if (!r.g) return;
  rt.ch = !!r.ch; rt.ways = r.w || null; rt.sacGrade = r.sd || null; rt.official = r.sg || 0; rt.sacIds = r.u || null;
  rt.grp = r.g; rt.piste = !!r.pi; rt.mix = r.m; rt.refs = r.rf || []; rt.hand = !!r.h;
}
const isBuilt = (r) => !!r?.grp;
/* Was in Liste und Vorschläge gehört. Auf der Karte bleibt alles: Stücke ohne Namen, flache Verbindungen, grob gezeichnete Linien mit unmöglicher Steilheit */
const SNOW_SHUT = new Set(['r19783226', 'r19727788']); // Lötschental: laut Beschreibung gesperrt oder seit dem Bergsturz nicht erreichbar, Stand 26.12.2026
const inList = (r) => !TOUR_HIDE.has(r.id) && !SNOW_SHUT.has(r.id) && !(r.kind === 's' && !isBuilt(r) && r.gain < (r.name || r.ref || (r.from && r.to) ? 100 : 300)) && !(r.kind === 's' && !r.ch && r.steep > 55) && !(r.kind === 'n' && !r.name && r.len < 1000);
/* Aufsteigen auf Pisten ist in Italien verboten, wenn das Skigebiet es nicht ausdrücklich erlaubt: nicht von selbst vorschlagen */
const canSuggest = (r) => inList(r) && !(r.piste && r.cc === 'IT') && !r.hand;
const mainColor = (r) => { const m = r.mix.slice(1, 5), i = m.indexOf(Math.max(...m)); return i + 1; };
/* „Piste, meist blau (40, 43a)“ */
function wayText(r) {
  if (!isBuilt(r)) return '';
  if (r.ch) return (r.ways ? r.ways[{ fr: 1, it: 2, en: 3 }[lang] || (lang === 'de' ? 0 : 3)] || r.ways[0] : t('viaOther')) + (r.sacGrade ? ` · ${r.sacGrade}` : '');
  if (r.hand) return t('viaLift');
  if (!r.piste) return t('viaOpen');
  return t('viaPiste', { c: t('pc' + mainColor(r)) }) + (r.refs.length ? ` (${r.refs.slice(0, 4).join(', ')})` : '');
}
const groupOf = (r) => [...ROUTES.values()].filter((x) => x.grp === r.grp).sort((a, b) => a.hand - b.hand || !a.ways - !b.ways || a.len - b.len);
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
  body.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { tourKind = b.dataset.kind; refreshRoutes(); renderSheet(); }));
}
/* Liste nach Zeit: gesamte Dauer mit Abfahrt oder Rückweg, im eigenen Tempo. Touren ohne Höhenangabe haben keine Zeit und fallen heraus, sobald eine gewählt ist. */
const TIMES = { all: [0, Infinity], t2: [0, 2], t4: [2, 4], t9: [4, Infinity] };
let listTime = 'all';
const timeOk = (r) => { if (area === 'ski' || listTime === 'all') return true; if (r.noAlt) return false; const h = totalH(r), [a, b] = TIMES[listTime]; return h > a && h <= b; };
const timeBar = () => (area === 'ski' ? '' : `<h3>${t('timeAsk')}</h3><div class="seg" role="group" aria-label="${t('timeAsk')}">${Object.keys(TIMES).map((k) => `<button data-time="${k}" aria-pressed="${listTime === k}">${t('time_' + k)}</button>`).join('')}</div>`);
function bindTime(body) { body.querySelectorAll('[data-time]').forEach((b) => (b.onclick = () => { listTime = b.dataset.time; refreshRoutes(); renderSheet(); })); }
/* In der Einzelansicht: andere Wege auf denselben Gipfel und was auf der Piste gilt */
function tourInfo(r) {
  const park = r.kind === 's' && r.cc === 'SK' ? `<div class="law warn"><b>${t('ruleSkHead')}</b><span>${t('rule_SK')}</span></div>` : ''; // auch abseits der Piste
  if (!isBuilt(r)) return park;
  const g = groupOf(r);
  const ways = g.length < 2 ? '' : `<h3>${t('otherWays', { n: g.length })}</h3><div class="list">${g.map((x) => `<button class="ritem" data-way="${x.id}" aria-pressed="${x === r}">${gradeBadge(x)}<span class="txt"><b>${esc(wayText(x))}</b><span class="meta">${fmtDist(x.len)} · ↑ ${fmtN(x.gain)} m · ${fmtDur(totalH(x) * 3600000)}</span></span></button>`).join('')}</div>`;
  const rule = park ? park + (r.piste ? `<p class="hint">${t('ruleAll')}</p>` : '') : r.piste ? `<div class="law ${r.cc === 'IT' ? 'stop' : 'warn'}"><b>${t('ruleHead')}</b><span>${t(['AT', 'DE', 'CH', 'IT', 'FR'].includes(r.cc) ? 'rule_' + r.cc : 'rule_x')}</span><span>${t('ruleAll')}</span></div>` : '';
  const hand = r.hand ? `<div class="law stop"><b>${t('handHead')}</b><span>${t('handText')}</span></div>` : '';
  return `<p class="mut">${esc(wayText(r))}</p>${ways}${hand}${rule}`;
}
function bindTourInfo(body) { body.querySelectorAll('[data-way]').forEach((b) => (b.onclick = () => openRoute(b.dataset.way))); }
/* Teile einer Tour, die nicht an der Hauptlinie hängen: Varianten oder Lücken in den Daten. Länge und Profil gelten ohne sie. */
function extraNote(r) { const m = r.extra.reduce((a, l) => a + cum(l).at(-1), 0); return (r.kind === 's' || r.kind === 'n') && m > 200 ? `<p class="hint">${t('extraNote', { d: fmtDist(m) })}</p>` : ''; }
/* Quelle: swisstopo verlangt die Angabe */
const sourceLink = (r) => (r.ch ? `© swisstopo, SAC${r.sacIds ? ` · <a href="https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/${r.sacIds[0]}/skitouren/${r.sacIds[1]}" target="_blank" rel="noopener">${t('sacPage')}</a>` : ''}` : isBuilt(r) ? t('builtFrom') : `<a href="https://www.openstreetmap.org/${r.id[0] === 'r' ? 'relation' : 'way'}/${r.id.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a>`);
