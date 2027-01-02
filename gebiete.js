'use strict';
/* Alle Skigebiete und Tourenorte nach Land, für Suche, Vorschläge und Planer. Gebaut mit tools/laender/gebiete.py.
   ski: [Name, lon, lat, Land, Lifte, höchster Punkt, Liftmeter, [[Ort, lon, lat]]]   tour: [Ort, lon, lat, Land, Zahl der Ziele], beide nach Größe sortiert */
const LANDS = ['AT', 'CH', 'FR', 'IT', 'DE', 'SI', 'SK', 'HU', 'LI'];
let GEB = null, gebBusy = null;
const loadGeb = () => (GEB ? Promise.resolve(true) : (gebBusy ||= getJSON('data/gebiete-1.json').then((d) => { gebBusy = null; if (d) GEB = d; return !!d; })));
const gebList = (a = area) => (!GEB ? [] : a === 'ski' ? GEB.ski : a === 'skitour' ? GEB.tour : []); // für Wandern, Trail und Schneeschuh gibt es kein Verzeichnis
const landName = (c) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(c); } catch { return c; } };
const landFlag = (c) => String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0)));
const gebSub = (x) => (Array.isArray(x[7]) ? [t('gebLifts', { n: fmtN(x[4]) }), t('gebTop', { m: fmtN(x[5]) }), x[7].slice(0, 3).map((o) => o[0]).join(', ')] : [t('gebTours', { n: fmtN(x[4]) })]).filter(Boolean).join(' · ');
/* Land, in dem man gerade sucht: selbst gewählt, sonst das des nächsten Gebiets */
let landPick = null;
function landNow(c) {
  const l = gebList(); if (landPick && l.some((x) => x[3] === landPick)) return landPick;
  let b = null, bd = 3e5; if (c) for (const x of l) { const d = hav(c, [x[1], x[2]]); if (d < bd) { bd = d; b = x[3]; } }
  return b || 'AT';
}
const landChips = (c) => `<div class="chips lands">${LANDS.filter((k) => gebList().some((x) => x[3] === k)).map((k) => `<button data-land="${k}" aria-pressed="${k === c}">${landFlag(k)} ${esc(landName(k))}</button>`).join('')}</div>`;
const landBtn = () => (gebList().length ? `<button class="btn alt wide" id="landOpen">${t(area === 'ski' ? 'landSki' : 'landTour')}</button>` : '');
const landSeen = () => $('dlgBody').querySelector('.lands [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); // gewähltes Land in der Reihe zeigen
function bindLandBtn() { if ($('landOpen')) $('landOpen').onclick = () => landDialog(goTo); }
/* Auswahl: Land, dann die Gebiete nach Größe. pick(name, [lon, lat]) */
function landDialog(pick, more = 30) {
  const c = landNow(focus ? focus.c : mapReady ? map.getCenter().toArray() : null), l = gebList().filter((x) => x[3] === c);
  openDialog(`<div class="row between dlghead"><h2>${t(area === 'ski' ? 'landSki' : 'landTour')}</h2><button class="icon" id="lX" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>${landChips(c)}
    <p class="hint">${t(area === 'ski' ? 'landHintSki' : 'landHintTour', { n: fmtN(l.length) })}</p>${area === 'skitour' && (c === 'SK' || c === 'HU') ? `<p class="hint">${t('landFew')}</p>` : ''}
    <div class="list">${l.slice(0, more).map((x, i) => `<button class="ritem" data-g="${i}"><span class="txt"><b>${esc(x[0])}</b><span class="meta">${esc(gebSub(x))}</span></span></button>`).join('')}</div>
    ${l.length > more ? `<button class="btn alt wide" id="lMore">${t('landMore')}</button>` : ''}`);
  landSeen(); $('lX').onclick = closeDialog;
  $('dlgBody').querySelectorAll('[data-land]').forEach((b) => (b.onclick = () => { landPick = b.dataset.land; landDialog(pick); }));
  $('dlgBody').querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { const x = l[+b.dataset.g]; closeDialog(); pick(x[0], [x[1], x[2]]); }));
  if ($('lMore')) $('lMore').onclick = () => { const top = $('dlgBody').scrollTop; landDialog(pick, more + 60); $('dlgBody').scrollTop = top; };
}
/* Suche: Gebiet oder einer seiner Orte, gleich gut zählt das größere */
function gebSearch(n) {
  if (n.length < 2) return [];
  const out = [], rank = (s) => { const k = norm(s), i = k.indexOf(n); return i < 0 ? 9 : k === n ? 0 : i === 0 ? 1 : /[a-z0-9]/.test(k[i - 1]) ? 9 : 2; };
  for (const x of gebList()) {
    let q = rank(x[0]), name = x[0], c = [x[1], x[2]];
    for (const o of Array.isArray(x[7]) ? x[7] : []) { const r = rank(o[0]); if (r < q) { q = r; name = o[0]; c = [o[1], o[2]]; } }
    if (q < 9) out.push([q, { type: 'place', c, name, sub: [name === x[0] ? '' : x[0], landName(x[3]), gebSub(x).split(' · ')[0]].filter(Boolean).join(' · ') }]);
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 4).map((x) => x[1]);
}
/* Die nächsten größeren Gebiete, ganz in der Nähe auch kleine */
const gebNear = (c) => gebList().map((x) => ({ x, d: hav(c, [x[1], x[2]]) })).filter(({ x, d }) => (d < 2.5e5 && (area === 'ski' ? x[6] >= 8000 : x[4] >= 5)) || (d < 6e4 && (area === 'ski' ? x[6] >= 300 : x[4] >= 2))).sort((a, b) => a.d - b.d).slice(0, 6);
