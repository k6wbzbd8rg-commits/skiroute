'use strict';
/* Route für mich: Fragebogen, Berechnung und Ergebnis. Rechnet mit planner.js, zeichnet mit den Helfern aus app.js. */

const SKI_AREAS = [ // Name, Mitte des Kartenausschnitts, Einstiege im Tal als [Ort, Lift-Id]; der Liftname steht nur dabei, wenn ein Ort mehrere hat
  ['Ischgl', [10.291, 47.0105], [['Ischgl', 'w22995030'], ['Ischgl', 'w1547810647'], ['Ischgl', 'w142587945']]],
  ['SkiWelt', [12.24, 47.46], [['Söll', 'w19049362'], ['Scheffau', 'w23443723'], ['Ellmau', 'w385579386'], ['Going', 'w23443730'], ['Brixen', 'w29902634'], ['Brixen', 'w23249316'], ['Westendorf', 'w4421733'], ['Hopfgarten', 'w222877978'], ['Itter', 'w842240900']]],
  ['KitzSki', [12.36, 47.41], [['Kitzbühel', 'w156335495'], ['Kirchberg', 'w30854288'], ['Kirchberg', 'w149949035'], ['Aschau', 'w30853760'], ['Jochberg', 'w30854793']]],
  ['Mayrhofen', [11.8606, 47.1634], [['Mayrhofen', 'w30978865'], ['Schwendau', 'w156215470'], ['Finkenberg', 'w29160845']]],
  ['Zillertal Arena', [11.97, 47.237], [['Zell', 'w29149541'], ['Zell', 'w1495249505'], ['Gerlos', 'w26948249'], ['Gerlos', 'w1495266790'], ['Königsleiten', 'w1495273384']]],
  ['Saalbach', [12.64, 47.4], [['Saalbach', 'w29877382'], ['Saalbach', 'w91739594'], ['Saalbach', 'w989835855'], ['Hinterglemm', 'w30042764'], ['Hinterglemm', 'w30042270'], ['Vorderglemm', 'w26561944'], ['Leogang', 'w463335913'], ['Fieberbrunn', 'w31990050']]],
  ['Sölden', [11.0087, 46.9725], [['Sölden', 'w29330800'], ['Sölden', 'w30816314']]],
  ['St. Anton', [10.21, 47.16], [['St. Anton', 'w29710303'], ['St. Anton', 'w30765708'], ['St. Anton', 'w29709804'], ['St. Anton', 'w29713679'], ['Stuben', 'w23102910'], ['Zürs', 'w458106193'], ['Lech', 'w105896648'], ['Lech', 'w29494022']]],
  ['Serfaus-Fiss-Ladis', [10.62, 47.05], [['Serfaus', 'w895701675'], ['Serfaus', 'w24403282'], ['Fiss', 'w23264143'], ['Fiss', 'w23264141'], ['Ladis', 'w22367445']]],
  ['Schladming', [13.6932, 47.3929], [['Schladming', 'w32679060'], ['Schladming', 'w32679097'], ['Haus', 'w32654778'], ['Haus', 'w41773492'], ['Pichl', 'w37600517']]],
  ['Gröden', [11.7617, 46.5533], [['Wolkenstein', 'w41990867'], ['Wolkenstein', 'w428982792'], ['St. Christina', 'w29980415'], ['St. Christina', 'w42303632'], ['St. Ulrich', 'w26480774']]],
  ['Zermatt', [7.7495, 46.0195], [['Zermatt', 'w903540909'], ['Zermatt', 'w22338264']]],
  ['Obertauern', [13.558, 47.252], [['Obertauern', 'w23040142'], ['Obertauern', 'w23040323'], ['Obertauern', 'w30797683'], ['Obertauern', 'w23112689']]],
  ['Pitztal', [10.885, 46.945], [['Mandarfen', 'w29006418'], ['Pitztaler Gletscher', 'w23511345'], ['Pitztaler Gletscher', 'w23510277']]],
  ['Davos', [9.83, 46.81], [['Davos Platz', 'w29262311'], ['Klosters', 'w20011871'], ['Pischa', 'w32208734'], ['Rinerhorn', 'w37088200']]],
  ['St. Moritz', [9.838, 46.49], [['St. Moritz Bad', 'w30050051'], ['St. Moritz', 'w461614958'], ['Celerina', 'w26291610'], ['Surlej', 'w118282687']]],
  ['Verbier', [7.25, 46.092], [['Verbier', 'w25790122'], ['Verbier', 'w23154704'], ['Le Châble', 'w23154712']]],
  ['Val Thorens', [6.58, 45.295], [['Val Thorens', 'w673676786'], ['Val Thorens', 'w22461970'], ['Val Thorens', 'w24281318'], ['Val Thorens', 'w22462907']]],
  ['Les Deux Alpes', [6.14, 45.005], [['Les Deux Alpes', 'w1229057878'], ['Les Deux Alpes', 'w30483362'], ['Les Deux Alpes', 'w1163032786'], ['Venosc', 'w30483470']]],
];
/* Geprüfte Tipps für Einkehr und Aussicht (Stand Dezember 2026, Quellen im README). c: Bergstation des Lifts daneben, ref: liegt an dieser Piste. from/to: gemeldete Wintersaison */
const TIPS = [
  { id: 'gipfelalm', name: 'Gipfelalm Hohe Salve', c: [12.2041, 47.46533], from: '2026-12-05', to: '2027-03-29' },
  { id: 'kummeralm', name: 'Kummereralm', c: [12.25375, 47.48138], ref: '69' },
  { id: 'iceq', name: 'ice Q', c: [10.96719, 46.94247], from: '2026-11-12', to: '2027-04-11' },
  { id: 'pardorama', name: 'Pardorama', c: [10.32412, 46.99155], from: '2026-11-26', to: '2027-05-02' },
  { id: 'hochkitz', name: 'Hochkitzbühel', c: [12.37252, 47.42681] },
  { id: 'schneekar', name: 'Schneekarhütte', c: [11.79224, 47.1912] },
  { id: 'comici', name: 'Rifugio Emilio Comici', c: [11.74807, 46.52868] },
];
const ROUTE_COL = '#ff1fc7'; // Pink: so ist keine Piste eingezeichnet
const PLAN_PREFS = { ski: ['explore', 'easy', 'sport', 'freeride', 'view', 'hut'], walk: ['explore', 'easy', 'peak', 'hut'] };
const PREF_EM = { explore: '🧭', easy: '😌', sport: '💪', freeride: '❄️', peak: '⛰️', hut: '🏠', view: '🌄' };
const planMode = () => (area === 'ski' ? 'ski' : area === 'wandern' || area === 'trail' ? 'walk' : 'match');
const lastPlan = () => store.get(appKey('plan'), null) || store.get('sr.plan', null); // vor der Teilung gab es nur einen Speicherplatz
let planQ = null, planNet = null, planMk = [];

function planTeaser() {
  if (AREAS[area].soon) return '';
  const last = lastPlan();
  return `<button class="planbtn" id="planOpen"><span class="em">✨</span><span><b>${t('planBtn')}</b><span>${t(area === 'ski' ? 'planBtnSki' : 'planBtnWalk')}</span></span></button>
    ${last && last.area === area ? `<button class="btn alt wide" id="planLast">${t('planLast')}: ${esc(last.name)}</button>` : ''}${offStart()}${gpxStart()}${marksHtml()}`;
}
function bindTeaser() {
  bindGpxStart(); bindOffStart();
  if ($('planOpen')) $('planOpen').onclick = () => planDialog();
  if ($('planLast')) $('planLast').onclick = () => { const r = revivePlan(lastPlan()); showPlan(r); recheck(r); };
}

/* ---------- Fragebogen ---------- */
function planDialog() {
  // anderer Ort oder anderes Können seit dem letzten Mal: neu anfangen
  if (!planQ || planQ.area !== area || (focus && planQ.place?.name !== focus.name) || (planQ.lvl0 || levelOf()) !== levelOf()) {
    planQ = { lvl0: levelOf(), area, place: focus ? { name: focus.name, c: focus.c } : null, level: levelOf(), hours: area === 'trail' ? 2 : 4, prefs: area === 'ski' ? ['explore', 'hut'] : ['explore'], brk: false, two: false, level2: Math.max(1, levelOf() - 1), start: null, seed: 1, starts: null };
    if (area === 'ski' && planQ.place) loadStarts();
  }
  drawPlanDialog();
}
/* Startzeit einer Skirunde: gewählt, sonst jetzt; vor 8 und ab 15 Uhr der nächste Morgen um 9 */
function skiStart() {
  if (tripAt && tripAt > Date.now() - 30 * 60000) return new Date(tripAt);
  tripAt = null; const d = new Date(), h = d.getHours(); if (h >= 8 && h < 15) return d;
  if (h >= 15) d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d;
}
/* Uhrzeit nach h Stunden, an anderen Tagen mit Datum */
const atH = (r, h) => clockTime(r.at + Math.round(h * 12) * 300000); // auf 5 Minuten gerundet
const startText = (r) => (new Date(r.at).toDateString() === new Date().toDateString() ? '' : fmtDate(r.at) + ', ') + clockTime(r.at);
const meetAtH = (r) => Math.max(r.meetH, r.other?.meetH || 0); // wer zuerst da ist, wartet
function drawPlanDialog() {
  const q = planQ, m = planMode(), ski = m === 'ski', chip = (k, v, on, label) => `<button data-${k}="${esc(v)}" aria-pressed="${on}">${label}</button>`;
  const far = ski && q.starts?.length ? q.starts.find((s) => s.id === q.start)?.d || 0 : 0; // nächstes Gebiet liegt woanders
  const land = landNow(q.place?.c || (mapReady ? map.getCenter().toArray() : null)), all = gebList().filter((x) => x[3] === land), pick = gebList().length ? all.slice(0, 10).map((x) => [x[0], [x[1], x[2]]]) : ski ? SKI_AREAS : []; // ohne Verzeichnis: die kurze Liste
  const custom = q.place && !pick.some((a) => a[0] === q.place.name);
  openDialog(`<div class="row between dlghead"><h2>✨ ${t('planBtn')}</h2><button class="icon" id="pX" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>
    <div class="q"><b>${t(ski ? 'planWhereSki' : 'planWhere')}</b>
      ${gebList().length ? landChips(land) : ''}<div class="chips" id="pAreas">${custom ? `<button aria-pressed="true">📍 ${esc(q.place.name === t('yourLocation') ? t('myPlace') : q.place.name)}</button>` : ''}${pick.map((a, i) => chip('i', i, q.place?.name === a[0], esc(a[0]))).join('')}${all.length > 10 ? `<button id="pAll">${t('landAll', { n: fmtN(all.length) })}</button>` : ''}<button id="pHere">◎ ${t('useLocation')}</button></div>
      <input type="text" id="pPlace" placeholder="${t('planPh')}" aria-label="${t('planPh')}" autocomplete="off"><div id="pSug"></div>
      ${ski && q.starts?.length ? `<b>${t('planStartWhere')}</b><div class="chips" id="pStart">${q.starts.map((s) => `<button data-st="${esc(s.id)}" aria-pressed="${s.id === q.start}" ${s.shut ? 'disabled' : ''}>${esc(s.town || s.name)}${s.town && s.sub ? ` <span class="small mut">${esc(s.name)}</span>` : ''}${s.d > 3500 && custom ? ` <span class="small mut">${fmtDist(s.d)}</span>` : ''}${s.shut ? ` <span class="small">· ${t('planShut')}</span>` : ''}</button>`).join('')}</div>${far > 3500 && custom ? `<p class="hint">${t('planFar', { d: fmtDist(far) })}</p>` : ''}` : ''}</div>
    <div class="q"><b>${t('planLevel')}</b><div class="chips" id="pLvl">${[1, 2, 3, 4].map((l) => chip('l', l, q.level === l, t('level' + l))).join('')}</div>${!ski ? '' : `${q.two ? '' : `<span class="hint">${t('planLevelHint')}</span>`}<div class="chips"><button id="pTwo" aria-pressed="${q.two}">👨‍👩‍👧 ${t('famBtn')}</button></div>`}</div>
    ${ski && q.two ? `<div class="q"><b>${t('famLevel2')}</b><div class="chips" id="pLvl2">${[1, 2, 3, 4].map((l) => chip('l', l, q.level2 === l, t('level' + l))).join('')}</div><span class="hint">${t('famHint')}</span></div>` : ''}
    <div class="q"><b>${t('planHours')}</b><div class="stepper"><button id="pLess" aria-label="${t('planLess')}">−</button><output id="pH" aria-live="polite">${fmtDur(q.hours * 3600000)}</output><button id="pMore" aria-label="${t('planMore')}">+</button></div></div>
    ${m === 'match' ? `<div class="q"><b>${t('outWhen')}</b><div class="chips" id="pDay">${Array.from({ length: OUT_DAYS + 1 }, (_, i) => addDays(lawClock().today, i)).map((d) => chip('d', d, dayNow() === d, esc(fmtDay(d)))).join('')}</div></div>` : `<div class="q"><b>${t('shutWhen')}</b><input type="datetime-local" id="pAt" value="${localIso(ski ? skiStart() : tripStart())}" aria-label="${t('shutWhen')}"><span class="hint">${t(ski ? 'startHint' : 'shutWhenHint')}</span></div>`}
    ${m === 'match' ? '' : `<div class="q"><b>${t('planPref')}</b><span class="hint">${t('planMulti')}</span><div class="chips" id="pPref">${PLAN_PREFS[m].map((p) => chip('p', p, q.prefs.includes(p), PREF_EM[p] + ' ' + t((ski ? 'prefSki_' : 'pref_') + p))).join('')}${ski ? '' : `<button id="pBrk" aria-pressed="${q.brk}">☕ ${t('planBreak')}</button>`}</div></div>`}
    <button class="btn wide" id="pGo">${t('planGo')}</button>`);
  const press = (box, attr, set) => { if ($(box)) $(box).onclick = (e) => { const b = e.target.closest('button[data-' + attr + ']'); if (!b) return; set(b.dataset[attr]); $(box).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); }; };
  landSeen(); $('pX').onclick = closeDialog;
  press('pLvl', 'l', (v) => (q.level = +v)); press('pLvl2', 'l', (v) => (q.level2 = +v)); press('pStart', 'st', (v) => (q.start = v)); press('pDay', 'd', (v) => { tourDay = v > lawClock().today ? v : null; });
  if ($('pTwo')) $('pTwo').onclick = () => { q.two = !q.two; const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; };
  if ($('pPref')) $('pPref').onclick = (e) => { const b = e.target.closest('button[data-p]'); if (!b) return; const v = b.dataset.p, on = !q.prefs.includes(v); q.prefs = on ? [...q.prefs, v] : q.prefs.filter((x) => x !== v); b.setAttribute('aria-pressed', on); };
  const setPlace = (name, c) => { q.place = { name, c }; q.start = null; q.starts = null; const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; if (ski) loadStarts(); };
  $('pAreas').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (b) setPlace(...pick[+b.dataset.i].slice(0, 2)); };
  $('dlgBody').querySelectorAll('[data-land]').forEach((b) => (b.onclick = () => { landPick = b.dataset.land; const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; }));
  if ($('pAll')) $('pAll').onclick = () => landDialog((n, c) => { drawPlanDialog(); setPlace(n, c); });
  $('pHere').onclick = () => {
    if (!('geolocation' in navigator)) return toast(t('noGeo'));
    toast(t('locating'));
    navigator.geolocation.getCurrentPosition((p) => { const c = [p.coords.longitude, p.coords.latitude]; hideToast(); showMe(c, p.coords.accuracy); if (!inAlps(c)) return toast(t('geoFar'), 7000); if (planQ === q && !$('dlg').hidden) setPlace(t('yourLocation'), c); }, (err) => toast(t(err.code === 1 ? 'geoDenied' : 'geoFail')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  };
  const hrs = (d) => { q.hours = Math.max(1, Math.min(8, q.hours + d)); $('pH').textContent = fmtDur(q.hours * 3600000); };
  $('pLess').onclick = () => hrs(-0.5); $('pMore').onclick = () => hrs(0.5);
  if ($('pAt')) $('pAt').onchange = () => { const v = +new Date($('pAt').value); if (Number.isFinite(v)) tripAt = v; };
  if ($('pBrk')) $('pBrk').onclick = () => { q.brk = !q.brk; $('pBrk').setAttribute('aria-pressed', q.brk); };
  let sug = [];
  const ask = () => $('pPlace').value.trim();
  const drawSug = (v, done) => { if ($('pSug')) $('pSug').innerHTML = sug.map((s, i) => `<button data-s="${i}"><b>${esc(s.name)}</b> <span class="small mut">${esc(s.sub || '')}</span></button>`).join('') + (done && !sug.length ? `<p class="hint">${t(geoBad ? 'searchBad' : 'noResults')}</p>` : '') + (v && geoAsked !== v ? `<button data-web="1">🌐 ${t('searchWeb', { q: esc(v) })}</button>` : ''); };
  const own = (v) => localResults(v).filter((x) => x.type !== 'route').slice(0, 7);
  $('pPlace').onfocus = loadTowns;
  $('pPlace').oninput = () => {
    const v = ask(); if (v.length < 2) { sug = []; return drawSug(''); }
    startPlaces(); if (!PLACES || !TOWNS) Promise.all([placesReady, loadTowns()]).then(() => { if ($('pPlace') && ask() === v) { sug = own(v); drawSug(v, true); } });
    sug = own(v); drawSug(v, !!PLACES && !!TOWNS);
  };
  $('pSug').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (!b.dataset.web) { const s = sug[+b.dataset.s]; return setPlace(s.name, s.c); }
    const v = ask(); b.disabled = true; b.textContent = t('searching'); if (!(await geocode(v)) || !$('pPlace') || ask() !== v) return;
    const l = own(v); sug = [...lastGeo.filter((g) => !l.some((x) => norm(x.name) === norm(g.name) && hav(x.c, g.c) < 6000)).slice(0, 5), ...l]; drawSug(v, true);
  };
  $('pGo').onclick = () => { if (!q.place) return toast(t('planNeedPlace')); if ((q.two && m === 'ski' && !aboExtra()) || !aboRoute()) return; q.seed = 1; runPlan(); };
}

/* ---------- Daten für die Rechnung ---------- */
async function skiNet(c) {
  const key = c.join(); if (planNet?.key === key && planNet.ls?.length) return planNet.G;
  const box = [c[0] - 0.17, c[1] - 0.12, c[0] + 0.17, c[1] + 0.12], hit = (b) => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3];
  startPlaces(); if (!PLACES) await placesReady; if (!PLACES) await loadPlaces();
  const all = [box[0] - 0.1, box[1] - 0.1, box[2] + 0.1, box[3] + 0.1]; await Promise.all(keysFor(...all).map(loadChunk)); if (!PLACES || boxMissing(...all)) throw new Error('netz');
  const ps = [...ROUTES.values()].filter((r) => r.kind === 'p' && hit(r.b)), ls = [...LIFTS.values()].filter((l) => hit(l.b));
  const G = Planner.buildSki(ps, ls, c);
  planNet = { key, G, ps, ls }; return G;
}
/* Aktuelle Meldungen zu Liften und Pisten rund um c, null wenn es keine gibt */
async function skiLive(c) { await skiNet(c); const { ps, ls } = planNet; return Status.load(c, ps, ls).catch(() => null); }
function curatedStarts(G, place) {
  const at = new Map(G.LF.filter((f) => !f.down).map((f) => [f.l.id, f]));
  const own = SKI_AREAS.find((a) => a[0] === place.name), near = (a) => Math.min(Infinity, ...a[2].map(([, id]) => (at.has(id) ? hav(place.c, at.get(id).l.ll[0]) : Infinity)));
  const A = own || SKI_AREAS.map((a) => ({ a, d: near(a) })).filter((x) => x.d < 4000).sort((x, y) => x.d - y.d)[0]?.a;
  if (!A) return null;
  const l = A[2].filter(([, id]) => at.has(id)).map(([town, id]) => ({ id, town, name: at.get(id).l.name || '', d: hav(place.c, at.get(id).l.ll[0]), sub: A[2].filter((x) => x[0] === town).length > 1 }));
  return own ? l : l.sort((x, y) => x.d - y.d);
}
async function loadStarts() { try { await findStarts(); } catch (e) { if (e.message !== 'netz') console.error(e); toast(t('planNoNet'), 6000); } }
async function findStarts() {
  const q = planQ, place = q.place, G = await skiNet(place.c);
  if (q.place !== place) return;
  q.starts = curatedStarts(G, place); if (!q.starts?.length) q.starts = Planner.skiStarts(G, place.c, {}).map(({ f, d }) => ({ id: f.l.id, d, name: f.l.name || t('planLiftUp') }));
  q.start ||= q.starts[0]?.id || null;
  const redraw = () => { if (planQ === q && !$('dlg').hidden && $('pAreas') && !$('pPlace').value) { const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; } };
  redraw();
  const live = await skiLive(place.c); if (q.place !== place || !live || live.off) return;
  for (const s of q.starts) s.shut = live.lift.get(s.id) === 'closed';
  if (q.starts.find((s) => s.id === q.start)?.shut) q.start = q.starts.find((s) => !s.shut)?.id || q.start;
  if (q.starts.some((s) => s.shut)) redraw();
}
async function walkNet(c, reach) {
  const key = c.join() + reach; if (planNet?.key === key) return planNet.G;
  const dy = reach / 110.5, dx = reach / (111.3 * Math.cos(c[1] * rad)), box = [c[0] - dx, c[1] - dy, c[0] + dx, c[1] + dy];
  startPlaces(); if (!PLACES) await placesReady; if (!PLACES) await loadPlaces();
  const all = [box[0] - 0.25, box[1] - 0.25, box[2] + 0.25, box[3] + 0.25]; await Promise.all([...keysFor(...all).map(loadWays), loadWays('long')]); if (!PLACES || boxMissing(...all)) throw new Error('netz');
  const lines = [], inn = (p) => p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3];
  const cut = (r, ll, alts) => { let a = []; const flush = (i) => { if (a.length > 1) lines.push({ name: r.name, osm: r.osm, ll: a, alts: alts && alts.slice(i - a.length, i) }); a = []; }; ll.forEach((p, i) => (inn(p) ? a.push(p) : flush(i))); flush(ll.length); };
  for (const r of [...ROUTES.values()]) if (r.kind === 'w' && r.b[2] > box[0] && r.b[0] < box[2] && r.b[3] > box[1] && r.b[1] < box[3]) { cut(r, r.ll, r.alts); for (const x of r.extra) cut(r, x, null); }
  for (const p of PATHS.values()) for (const l of p.lines) if (boxHit(l.b, box)) cut(l, l.ll, null); // Wege, die zu keiner markierten Route gehören
  // Nebenstücke haben keine gespeicherte Höhe: aus dem Höhenmodell ergänzen
  const known = new Map(), k = (p) => p.join(); for (const l of lines) if (l.alts) l.ll.forEach((p, i) => known.set(k(p), l.alts[i]));
  const miss = new Map(); for (const l of lines) if (!l.alts) for (const p of l.ll) if (!known.has(k(p))) miss.set(k(p), p);
  await Promise.all([...miss].map(async ([id, p]) => { const a = await elevAt(p[0], p[1]); if (Number.isFinite(a)) known.set(id, Math.round(a)); }));
  const G = Planner.buildWalk(lines.filter((l) => l.alts || l.ll.every((p) => known.has(k(p)))).map((l) => (l.alts ? l : { ...l, alts: l.ll.map((p) => known.get(k(p))) })), c);
  G.box = box; planNet = { key, G }; return G;
}

/* ---------- Berechnen ---------- */
let planNo = 0; // Abbrechen: ein späteres Ergebnis zählt nicht mehr
const planSig = (r) => (r?.steps ? r.steps.filter((s) => s.k !== 'run' && s.k !== 'walk').map((s) => s.id).join() : r ? r.len + ':' + r.ll?.length : '');
async function runPlan(old = null) { // old: bisherige Route, wenn eine andere gewünscht ist
  const q = planQ, no = ++planNo; openDialog(`<h2>✨ ${t('planBusy')}</h2><div class="bar"><i style="width:60%"></i></div><button class="btn alt wide" id="dCancel">${t('cancel')}</button>`);
  $('dCancel').onclick = () => { planNo++; if (old) closeDialog(); else drawPlanDialog(); };
  await new Promise((r) => setTimeout(r, 40)); // erst anzeigen, dann rechnen
  let rt = null, msg = 'planNone', same = false, first = q.start;
  try {
    const m = planMode();
    if (m === 'ski') {
      if (!q.starts?.length) await findStarts(); first = q.start;
      if (!q.start) msg = 'planNoSki';
      else for (let k = 0; k < 4; k++) { rt = await makeSki(q); same = !!old && !!rt && !rt.none && planSig(rt) === planSig(old); if (!same || k === 3 || no !== planNo) break; q.seed++; }
    } else if (m === 'walk') { rt = await makeWalk(q); same = !!old && !!rt && !rt.none && planSig(rt) === planSig(old); }
    else rt = await makeMatch(q);
  } catch (e) { if (e.message === 'netz') msg = 'planNoNet'; else console.error(e); }
  if (no !== planNo) return;
  if (rt?.none) { msg = rt.none; rt = null; }
  if (msg === 'planLawNone' && !rt) { closeDialog(); goTo(q.place.name, q.place.c); renderSheet(); return toast(t(tourDay ? 'planOutNone' : msg), 7000); } // dort stehen die Alternativen
  if (!rt) { drawPlanDialog(); return toast(t(msg), 7000); }
  if (same) setTimeout(() => toast(t('planOnlyOne'), 6000), 100);
  else if (q.start !== first && q.area === 'ski') { const nm = (id) => { const s = q.starts.find((x) => x.id === id); return s?.sub || !s?.town ? s?.name || '' : s.town; }; setTimeout(() => toast(t('planOtherStart', { a: nm(first), b: nm(q.start) }), 8000), 100); }
  closeDialog(); if (!old) aboCount();
  focus = { name: q.place.name, c: q.place.c };
  savePlan(rt);
  showPlan(rt);
}
/* Angaben aus dem Fragebogen, damit man sie bei einer geteilten Route ändern kann */
const askOf = (q) => ({ level: q.level, hours: q.hours, prefs: q.prefs, brk: !!q.brk, start: q.start || null, at: q.at || null, seed: q.seed, level2: q.area === 'ski' && q.two ? q.level2 : 0 });
const cutSteps = (steps, f) => steps.map((s) => ({ ...s, d0: s.d0 * f, d1: s.d1 * f }));
const spotOn = (c, r) => { const n = nearestOnLine(c, r.ll); return { off: n.d, d: r.dist[n.i - 1] + (r.dist[n.i] - r.dist[n.i - 1]) * n.t }; };
function tipsNow() { // nur Tipps, deren gemeldete Saison läuft
  const day = new Date().toLocaleDateString('sv');
  return TIPS.filter((x) => (!x.from || (day >= x.from && day <= x.to)));
}
function tipsOn(r) { // Tipps, an denen die Runde vorbeikommt
  const out = [];
  for (const x of tipsNow()) {
    if (Math.abs(x.c[1] - r.ll[0][1]) > 0.25 || Math.abs(x.c[0] - r.ll[0][0]) > 0.35) continue;
    if (x.ref) { const s = r.steps.find((y) => y.k === 'run' && y.parts.some((p) => p.label === x.ref) && hav(lineAt(r, y.d0, y.d1)[0] || r.ll[0], x.c) < 3000); if (s) out.push({ id: x.id, name: x.name, d: (s.d0 + s.d1) / 2 }); continue; }
    const n = spotOn(x.c, r); if (n.off < 250) out.push({ id: x.id, name: x.name, d: n.d });
  }
  return out.map((x) => ({ ...x, c: r.ll[Math.max(0, r.dist.findIndex((d) => d >= x.d))] })).sort((a, b) => a.d - b.d);
}
function pauseSpot(r) { // geprüfter Tipp oder Hütte nahe der Mitte der Route
  let best = null; const D = r.dist.at(-1), tip = (r.tips || []).filter((x) => x.d > D * 0.15 && x.d < D * 0.88).sort((a, b) => Math.abs(a.d / D - 0.5) - Math.abs(b.d / D - 0.5))[0];
  if (tip) return { ...tip, tip: tip.id };
  for (const [lon, lat, name] of PLACES?.huts || []) {
    const c = [lon, lat]; if (Math.abs(lat - r.ll[0][1]) > 0.25 || Math.abs(lon - r.ll[0][0]) > 0.35) continue;
    const n = nearestOnLine(c, r.ll); if (n.d > 250) continue;
    const d = r.dist[n.i - 1] + (r.dist[n.i] - r.dist[n.i - 1]) * n.t, off = Math.abs(d / D - 0.5);
    if (off < 0.25 && (!best || off < best.off)) best = { name, c, d, off };
  }
  return best;
}
const hutTime = (q) => q.prefs.includes('hut') && q.hours >= 2; // unter 2 h bleibt neben der Hütte keine Zeit zum Fahren
async function makeSki(q) {
  q.at = Math.round(+skiStart() / 300000) * 300000;
  const G = await skiNet(q.place.c), live = await skiLive(q.place.c);
  const o = { level: q.level, hours: q.hours, prefs: q.prefs, breakMin: hutTime(q) ? 45 : 0, start: q.start, seed: q.seed, live: live && !live.off ? live : null, tips: tipsNow() };
  if (!q.two) {
    for (const start of [q.start, ...(q.starts || []).filter((s) => s.id !== q.start && !s.shut).slice(0, 4).map((s) => s.id)]) { // geht am gewählten Start nichts, die übrigen im selben Gebiet versuchen
      const r = Planner.planSki(G, { ...o, start }); if (r) { q.start = start; return skiRoute(q, r, live); }
    }
    return { none: o.live ? 'planNoneLive' : 'planNone' };
  }
  const huts = PLACES.huts.filter((h) => Math.abs(h[1] - q.place.c[1]) < 0.2 && Math.abs(h[0] - q.place.c[0]) < 0.3).map((h) => ({ c: [h[0], h[1]], name: h[2] }));
  /* erst der gewählte Start, dann höchstens zwei weitere im selben Gebiet: ein Fehlversuch kostet auf dem Handy mehrere Sekunden */
  const more = (q.starts || []).filter((s) => s.id !== q.start && !s.shut).slice(0, 2).map((s) => [s.id, 0]); let g = null;
  for (const [start, k] of [[q.start, 0], [q.start, 1], ...more]) { g = Planner.planGroups(G, { ...o, start, seed: q.seed + k, level2: q.level2 }, huts); if (g) { q.start = start; break; } await new Promise((ok) => setTimeout(ok, 10)); }
  return g ? groupRoutes(q, g, live) : { none: 'famNone' };
}
function groupRoutes(q, g, live) {
  const name = g.meet.type === 'hut' ? g.meet.name : t('famTop', { p: g.meet.name || t('planLiftUp') }), mk = (r, m, m2, lv) => {
    const rt = skiRoute(q, r, live), wait = Math.max(0, m2.t - m.t); rt.pause = { name, c: g.meet.c, d: m.d * rt.dist.at(-1) / Math.max(1, r.len) };
    rt.meetH = m.t / 3600; rt.waitH = wait / 3600; rt.planH += rt.waitH; rt.lv = lv; return rt;
  };
  const a = mk(g.a, g.meet.a, g.meet.b, q.level), b = mk(g.b, g.meet.b, g.meet.a, q.level2);
  a.group = 0; b.group = 1; a.other = b; a.meet = b.meet = g.meet; return a;
}
/* Zwei Gruppen: die Runde der anderen Gruppe anzeigen */
function swapGroup(r) { const { other, ...rest } = r; return { ...other, dist: cum(other.ll), other: rest }; }
/* live: Meldungen, mit denen r gerechnet wurde; bei geteilten Runden holt recheck sie nach */
function skiRoute(q, r, live) {
  const brk = hutTime(q), town = q.starts?.find((s) => s.id === q.start)?.town;
  const rt = { id: 'plan', plan: 'ski', kind: 'p', area: 'ski', name: q.place.name === t('yourLocation') ? t('roundNear') : town && town !== q.place.name ? t('planRoundFrom', { p: q.place.name, s: town }) : t('planRound', { p: q.place.name }), place: q.place, ll: r.ll, alts: r.alts, extra: [], loop: true, gain: Math.round(r.stat.up), top: Math.round(Math.max(...r.alts)), ask: askOf(q), code: r.code, stat: r.stat, grade: Math.max(1, r.stat.maxGrade), at: q.at || null };
  finishPlan(rt); rt.steps = cutSteps(r.steps, rt.dist.at(-1) / Math.max(1, r.len));
  rt.live = live && { at: live.at, sites: live.sites, off: live.off }; rt.tips = tipsOn(rt);
  rt.planH = r.time / 3600 + (brk ? 0.75 : 0); rt.brk = brk; rt.pause = brk ? pauseSpot(rt) : null;
  rt.free = r.steps.some((s) => s.k === 'run' && s.parts.some((p) => p.free)); rt.short = rt.planH < q.hours * 0.75;
  return rt;
}
let walkAlt = null;
async function makeWalk(q) {
  const v = q.area === 'trail' ? 8 : 4, reach = Math.min(16, Math.max(4, q.hours * v * 0.45)), G = await walkNet(q.place.c, reach), start = tripStart(), pause = q.brk && q.hours >= 2 ? 45 : 0; if (!G.P.length) return { none: 'planNoWays' };
  await loadCH(G.box); markNet(G, start, q.hours); // Gesperrtes meiden
  const key = JSON.stringify([q.area, q.place.c, q.level, q.hours, q.prefs, q.brk, +start, SHUT.size]);
  if (walkAlt?.key !== key || walkAlt.i + 1 >= walkAlt.list.length) {
    const seed = walkAlt?.key === key ? walkAlt.seed + 1 : 1, near = (p) => Math.abs(p[1] - q.place.c[1]) < 0.15 && Math.abs(p[0] - q.place.c[0]) < 0.22;
    const pois = [...PLACES.peaks.filter(near).map((p) => ({ c: [p[0], p[1]], name: p[2], ele: p[3], type: 'peak' })), ...PLACES.huts.filter(near).map((p) => ({ c: [p[0], p[1]], name: p[2], ele: p[3], type: 'hut' }))];
    walkAlt = { key, seed, i: -1, list: Planner.planWalk(G, q.place.c, pois, { area: q.area, level: q.level, hours: q.hours, breakMin: pause, prefs: q.prefs, seed, pace: profile.pace[q.area] || 1 }) };
  }
  const r = walkAlt.list[++walkAlt.i]; if (!r) return null; if (r.startOff > 6000) return { none: 'planNoWays' };
  const miss = ['peak', 'hut'].find((w) => q.prefs.includes(w) && !r.pois.some((p) => p.type === w)) || null;
  return walkRoute(q, { ...r, via: r.via?.name, miss });
}
function repOf(ll) { // Anteil, der auf demselben Weg zurückführt
  const n = new Map(), k = (p) => p[0].toFixed(5) + ',' + p[1].toFixed(5); let m = 0, rep = 0;
  for (let i = 1; i < ll.length; i++) { const a = k(ll[i - 1]), b = k(ll[i]), e = a < b ? a + b : b + a, d = hav(ll[i - 1], ll[i]); m += d; if (n.has(e)) rep += d * 2; else n.set(e, 1); }
  return m ? Math.min(1, rep / m) : 0;
}
const thereBack = (r) => r.plan === 'walk' && r.rep >= 0.75;
function walkRoute(q, r) {
  const brk = q.brk && q.hours >= 2, rep = repOf(r.ll);
  const rt = { id: 'plan', plan: 'walk', kind: 'w', area: q.area, name: !r.via && q.place.name === t('yourLocation') ? t('roundNear') : r.via ? t(rep >= 0.75 ? 'planTo' : 'planVia', { p: r.via }) : t(rep >= 0.75 ? 'planOutBack' : 'planLoop', { p: q.place.name }), place: q.place, ll: r.ll, alts: r.alts, extra: [], loop: true, gain: r.up, top: Math.round(Math.max(...r.alts)), osm: null, ask: askOf(q), via: r.via || '', walkH: r.h };
  finishPlan(rt); analyse(rt); rt.planH = r.h + (brk ? 0.75 : 0); rt.brk = brk; rt.pause = brk ? pauseSpot(rt) : null; rt.startOff = r.startOff; rt.rep = rep; rt.unk = r.unk || 0;
  rt.miss = r.miss; rt.maxSac = r.sac || 0; rt.grade = Math.max(rt.grade, Math.min(4, rt.maxSac)); // schwerste Stelle laut OpenStreetMap
  rt.short = r.h < (q.hours - (brk ? 0.75 : 0)) * 0.75;
  rt.pois = r.pois.map((p) => ({ name: p.name, ele: p.ele, type: p.type }));
  return rt;
}
/* Beginnt die Tour an einer Hütte? Dann fehlt der Weg dorthin in Zeit und Höhenmetern. */
const hutMemo = new WeakMap();
function hutStart(r) {
  if (!r || r.plan === 'walk' || r.plan === 'ski' || (r.kind !== 's' && r.kind !== 'n') || !PLACES?.huts) return null;
  if (!hutMemo.has(r)) { const c = r.ll[0]; hutMemo.set(r, PLACES.huts.find((h) => Math.abs(h[1] - c[1]) < 0.002 && Math.abs(h[0] - c[0]) < 0.003 && hav(c, [h[0], h[1]]) < 150)?.[2] || null); }
  return hutMemo.get(r);
}
const hutNote = (r) => (hutStart(r) ? `<p class="warn">${t('hutStart', { p: esc(hutStart(r)) })}</p>` : '');
/* Skitour und Schneeschuh: nur vorhandene Touren vorschlagen. Eigene Kombinationen im freien Gelände wären wegen Lawinen zu riskant. */
async function makeMatch(q) {
  const c = q.place.c; await placesReady; await loadBox(c[0] - 0.3, c[1] - 0.2, c[0] + 0.3, c[1] + 0.2);
  let list = [...ROUTES.values()].filter((r) => AREAS[q.area].kinds.includes(r.kind) && canSuggest(r) && r.grade <= q.level && r.len > 1000).map((r) => ({ r, d: hav(c, r.ll[0]), h: totalH(r, q.area) })).filter((x) => x.d < 20000);
  if (!list.length) return { none: 'planNoTours' };
  list = list.filter((x) => x.h <= q.hours + Math.max(0.25, q.hours * 0.1) && x.h > q.hours * 0.6); // höchstens etwas länger als gewünscht
  if (!list.length) return null;
  list.sort((a, b) => Math.abs(a.h - q.hours) * 2 + a.d / 6000 - (a.r.name ? 0.5 : 0) + (hutStart(a.r) ? 1.5 : 0) - Math.abs(b.h - q.hours) * 2 - b.d / 6000 + (b.r.name ? 0.5 : 0) - (hutStart(b.r) ? 1.5 : 0)); // lieber ab dem Tal als ab einer Hütte
  list = onePerGroup(list);
  /* Lawinenlage: Touren, von denen die App abrät, schlägt sie nicht vor. Weniger Gefahr zuerst. */
  await Promise.race([loadLaw(), new Promise((ok) => setTimeout(ok, 4000))]);
  list = list.slice(0, 60); await Promise.race([Promise.all(list.map((x) => terrainOf(x.r))), new Promise((ok) => setTimeout(ok, 6000))]);
  const day = dayNow(); if (day !== lawClock().today) { outList = c; await loadWx([listPoint(c), ...list.slice(0, 20).map((x) => topPoint(x.r))]); }
  const rank = { info: 0, calm: 0, warn: 1, none: 2, far: 2 }; for (const x of list) x.adv = routeState(x.r, day).adv;
  const open = list.filter((x) => terrOpen(x.r) || (q.level === 1 && !onPiste(x.r) && x.r.terr === undefined)); // Steilheit nicht geladen
  list = list.filter((x) => !open.includes(x)); if (!list.length) return { none: 'planTerrNone' };
  if (q.level === 1) { list = list.filter((x) => onPiste(x.r) || steepOf(x.r) < LAW_STEEP); if (!list.length) return { none: 'planSteepNone' }; } // Einsteiger nicht unter steile Hänge schicken
  list = list.filter((x) => x.adv !== 'stop').sort((a, b) => rank[a.adv] - rank[b.adv]);
  if (!list.length) return { none: 'planLawNone' };
  const n = Math.min(8, list.length), x = list[(q.seed - 1) % n];
  if (q.seed > 1 && (q.seed - 1) % n === 0) setTimeout(() => toast(t('planAgainAll'), 5000), 100); // alle Vorschläge gezeigt
  return { ...x.r, plan: 'match', area: q.area, place: q.place, fullH: x.h, off: x.d };
}
function finishPlan(rt) { rt.ll = rt.ll.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]); rt.alts = rt.alts.map(Math.round); rt.dist = cum(rt.ll); rt.len = Math.round(rt.dist.at(-1)); }
function savePlan(rt) { if (rt.shared) { const l = lastPlan(); if (l && !l.shared) return; } // eine geteilte Route ersetzt nicht die eigene letzte
  const { dist, ...rest } = rt; if (rest.other) { const { dist: d2, ...o } = rest.other; rest.other = o; } store.set(appKey('plan'), rest); }
function revivePlan(p) { return p && { ...p, dist: cum(p.ll) }; }

/* ---------- Anzeige ---------- */
const lineAt = (r, d0, d1) => { const out = []; for (let i = 0; i < r.ll.length; i++) if (r.dist[i] >= d0 - 1 && r.dist[i] <= d1 + 1) out.push(r.ll[i]); return out; };
function planLines(r) {
  const f = [];
  for (const s of r.steps) {
    const ll = lineAt(r, s.d0, s.d1); if (ll.length < 2) continue;
    f.push(lineF(ll, { k: s.k === 'run' || s.k === 'walk' ? 'run' : 'lift' }));
  }
  return f;
}
function planMarks(r) { // Nummern an den Liften, passend zur Liste
  planMk.forEach((m) => m.remove()); planMk = [];
  if (!r?.steps || !map) return;
  let n = 0;
  if (r.other) { const el = document.createElement('div'); el.className = 'mk-meet'; el.textContent = '🤝'; el.title = `${t('famMeet')}: ${r.pause.name}`; planMk.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(r.pause.c).addTo(map)); }
  for (const s of r.steps) if (s.k !== 'run' && s.k !== 'walk') { const el = document.createElement('div'); el.className = 'mk-num'; el.textContent = ++n; planMk.push(new maplibregl.Marker({ element: el }).setLngLat(lineAt(r, s.d0, s.d1)[0]).addTo(map)); }
  for (const x of r.tips || []) { const el = document.createElement('div'); el.className = 'mk-tip'; el.textContent = r.pause?.tip === x.id ? '☕' : '🌄'; planMk.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(x.c).addTo(map)); }
}
const pisteTag = (p) => `<span class="pp p${p.grade}">${esc(p.label || t('planPiste' + p.grade))}${p.st === 'unknown' ? ' ?' : p.st === 'closed' ? ' ✕' : ''}</span>`;
const stNote = (s) => (s === 'unknown' ? ` · ${t('planUnk')}` : s === 'closed' ? ` · <b class="shut">${t('planShut')}</b>` : '');
const stamp = (ms) => new Date(ms).toLocaleString(LOCALES[li()], { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const liftName = (s) => s.name || t('planLiftUp');
function stepAt(r, along) { let i = 0; while (i < r.steps.length - 1 && r.steps[i].d1 <= along) i++; return i; }
/* Pistennamen einer Abfahrt ab der Stelle along. Gleiche Nummern hintereinander stehen nur einmal da: „30“, „30, 31“ ist die 30. */
function runNames(s, along) {
  const all = s.parts.reduce((n, p) => n + p.m, 0) || 1, f = (s.d1 - s.d0) / all, out = []; let d = s.d0;
  for (const p of s.parts) {
    const l = p.label || t('planPiste' + p.grade), q = out.at(-1); d += p.m * f; const end = p === s.parts.at(-1) ? s.d1 : d;
    const both = q && l.split(/, */).filter((x) => q.l.split(/, */).includes(x)); if (both?.length) { q.l = both.join(', '); q.d1 = end; } else out.push({ l, d1: end });
  }
  const left = out.filter((x, i) => i === out.length - 1 || along === undefined || x.d1 > along);
  return left.slice(0, 3).map((x, i) => x.l + (i === 0 && along !== undefined && left.length > 1 && x.d1 - along > 50 ? ` (${fmtDist(Math.round((x.d1 - along) / 50) * 50)})` : '')).join(' → ');
}
const stepText = (r, i, along) => { const s = r.steps[i]; return !s ? t('planBackStart') : s.k === 'walk' ? walkText(s) : s.k === 'run' ? `${t('planRunLbl')} ${runNames(s, along)}` : `${s.k === 'dl' ? '↓' : '↑'} ${liftName(s)}`; };
function stepNow(r, along) {
  const i = stepAt(r, along);
  const p = (r.other || r.brk) && r.pause?.name ? r.pause : null, stop = p && p.d > along - 50 && p.d <= r.steps[i].d1 + 250; // Treffpunkt oder Pause auf diesem Stück
  return `${stepText(r, i, along)} · ${t('planThen')} ${stop ? (r.other ? `🤝 ${t('famMeet')}: ` : `☕ ${t('planPause')}: `) + p.name : stepText(r, i + 1)}`;
}
const walkText = (s) => t('planWalk', { d: fmtDist(Math.round(s.m / 10) * 10) });
function showPlan(rt) {
  if (!rt) return;
  showTab('map'); selected = rt; setSel(rt); setSheet(1); renderDetail(); $('sheetBody').scrollTop = 0; fitRoute(rt, { maxZoom: 13.5 });
}
function planStepsHtml(r) {
  let n = 0, paused = false; const total = [];
  const pause = () => (r.other ? `<li class="tip"><span class="no run">🤝</span><span><b>${t('famMeet')}: ${esc(r.pause.name)}${r.at ? `, ${t('about', { t: atH(r, meetAtH(r)) })}` : ''}</b>${r.waitH > 1 / 60 ? `<br><span class="small mut">${t('famWait', { t: fmtDur(r.waitH * 3600000) })}</span>` : ''}</span><span class="t">${r.brk ? '45 min' : ''}</span></li>` : `<li class="tip"><span class="no run">☕</span><span><b>${t('planPause')}${r.pause ? ': ' + esc(r.pause.name) : ''}</b>${r.pause?.tip ? `<br><span class="small">${t('tip_' + r.pause.tip)}</span>` : ''}</span><span class="t">45 min</span></li>`);
  const tips = (r.tips || []).filter((x) => x.id !== r.pause?.tip);
  const mid = r.pause ? r.pause.d : r.dist.at(-1) / 2;
  r.steps.forEach((s) => {
    const min = fmtDur((s.t1 - s.t0) * 1000);
    if (s.k === 'walk') total.push(`<li><span class="no run">🚶</span><span><b>${walkText(s)}</b></span><span class="t">${min}</span></li>`);
    else if (s.k === 'run') total.push(`<li><span class="no run">⛷</span><span>${s.parts.map(pisteTag).join('')}<br><span class="small mut">${t('planRunLbl')} · ${fmtDist(s.m)}${stNote(s.parts.some((p) => p.st === 'closed') ? 'closed' : s.parts.some((p) => p.st === 'unknown') ? 'unknown' : '')}</span></span><span class="t">${min}</span></li>`);
    else total.push(`<li><span class="no">${++n}</span><span><b>${esc(liftName(s))}</b><br><span class="small mut">${s.k === 'dl' ? '↓ ' + fmtN(s.hm) + ' m · ' + t('planLiftDown') : '↑ ' + fmtN(s.hm) + ' m'}${stNote(s.st)}${s.view ? ' · 🌄 ' + t('planHigh') : ''}</span></span><span class="t">${min}</span></li>`);
    if ((r.brk || r.other) && !paused && s.d1 >= mid - 1) { paused = true; total.push(pause()); }
    while (tips.length && tips[0].d <= s.d1 + (s.k === 'run' ? 1 : 250)) { const x = tips.shift(); total.push(`<li class="tip"><span class="no run">🌄</span><span><b>${t('planTip')}: ${esc(x.name)}</b><br><span class="small">${t('tip_' + x.id)}</span></span><span></span></li>`); }
  });
  return `<h3>${t('planSteps')}</h3><ol class="steps">${total.join('')}</ol>`;
}
function famCard(r) { // beide Gruppen, Treffpunkt und Zeiten
  const g = r.group ? [r.other, r] : [r, r.other];
  return `<div class="card stack"><div class="seg">${g.map((x, i) => `<button data-g="${i}" aria-pressed="${i === r.group}">${t('famGroup', { n: i + 1 })} · ${t('level' + x.lv)}</button>`).join('')}</div>
    ${g.map((x, i) => (x.stat.over > 100 ? `<p class="warn">${t('famGroup', { n: i + 1 })}: ${t('planOver', { d: fmtDist(x.stat.over) })}</p>` : '')).join('')}
    <p>🤝 <b>${t('famMeet')}: ${esc(r.pause.name)}${r.at ? `, ${t('about', { t: atH(r, meetAtH(r)) })}` : ''}</b><br><span class="small mut">${g.map((x, i) => t('famAt', { n: i + 1, t: fmtDur(x.meetH * 3600000) })).join(' · ')}</span></p><p class="hint">${t('famNote')}</p></div>`;
}
/* Was ist offen? Ohne Meldung wird nichts als offen dargestellt. */
function stCount(r) { const n = { closed: 0, unknown: 0 }, no = []; for (const s of r.steps || []) for (const x of s.k === 'walk' ? [] : s.k === 'run' ? s.parts : [s]) if (x.st in n) { n[x.st]++; if (x.st === 'closed') no.push(x.label || x.name || (s.k === 'run' ? `${t('planRunLbl')} (${t('planPiste' + x.grade)})` : t('planLiftUp'))); } return { ...n, names: [...new Set(no)] }; }
function openInfo(r) { // [Art, Text]
  if (!r.live) return ['warn', t('planOpen')];
  if (r.live.off) return ['warn', t('planOffSeason', { t: stamp(r.live.at) })];
  const n = stCount(r);
  if (n.closed) return ['warn bad', t('planNowShut', { l: n.names.join(', '), t: stamp(r.live.at) })];
  return n.unknown ? ['warn', t('planPartOpen', { n: n.unknown, t: stamp(r.live.at) })] : ['okbox', t('planAllOpen', { t: stamp(r.live.at) })];
}
function openHtml(r) {
  const [c, text] = openInfo(r);
  return `<p class="${c}">${esc(text)}</p>${r.live ? `<p class="hint">${t('planSrc')} <a href="https://liftradar.eu/" target="_blank" rel="noopener">LiftRadar</a> (CC BY 4.0)${r.live.sites.map((s) => (s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : ` · ${esc(s.name)}`)).join('')}</p>` : ''}`;
}
/* Gespeicherte Runde vor dem Losfahren noch einmal mit den neuesten Meldungen abgleichen */
async function recheck(r) {
  if (r?.plan !== 'ski' || !r.steps) return;
  const live = await skiLive(r.place.c), use = live && !live.off ? live : null, st = (m, id) => (use ? use[m].get(id) || 'unknown' : 'none');
  if (r.other && selected?.steps === r.other.steps) r = selected; // inzwischen auf die andere Gruppe umgeschaltet
  for (const x of r.other ? [r, r.other] : [r]) {
    for (const s of x.steps) if (s.k === 'walk') continue; else if (s.k === 'run') s.parts.forEach((p) => (p.st = st('run', p.id))); else s.st = st('lift', s.id);
    x.live = live && { at: live.at, sites: live.sites, off: live.off };
  }
  savePlan(r);
  if (mode === 'map' && selected === r) { const top = $('sheetBody').scrollTop; renderDetail(); $('sheetBody').scrollTop = top; }
  const [c, text] = openInfo(r); if (c === 'warn bad') toast(text, 9000);
}
function renderPlan() {
  const r = selected, ski = r.plan === 'ski', match = r.plan === 'match', body = $('sheetBody'), S = r.stat, stat = (v, k, c = '') => `<div class="stat"><b class="${c}">${v}</b><span>${t(k)}</span></div>`;
  const mix = ski ? S.m.map((m, g) => (m > 50 ? { g, m } : null)).filter(Boolean) : [], warn = [], month = tripStart().getMonth(), first = [];
  if (ski) { if (S.over > 100 && !r.other) first.push(t('planOver', { d: fmtDist(S.over) })); if (r.ask?.prefs?.includes('hut') && !r.brk) warn.push(t('planHutShort')); if (r.short) warn.push(t('planShort')); if (r.free) warn.push(t('planFree'));
    if (r.ll.some(([x, y]) => x > 7.58 && x < 7.77 && y > 45.8 && y < (x < 7.7 ? 45.942 : 45.93))) first.push(t('planItaly')); // Zermatt: über die Grenze nach Cervinia
    const go = new Date(r.at > Date.now() - 30 * 60000 ? r.at : Date.now()), end = new Date(+go + r.planH * 3600000); if (go.getHours() >= 8 && (end.getHours() >= 16 || end.getDate() !== go.getDate()) && (r.at || go.getHours() < 16)) first.push(t('planLate', { s: clockTime(+go), t: clockTime(+end) })); }
  else if (match) warn.push(t('planAval'));
  else { if (r.startOff > 300) first.push(t('planStartOff', { d: fmtDist(r.startOff) })); if (r.rep >= 0.3 && !thereBack(r)) warn.push(t('planRep', { p: Math.round(r.rep * 100) })); if (r.unk > 0.5 && (r.ask?.level || 1) < 3) warn.push(t('planUnkWay', { p: Math.round(r.unk * 100) })); if (r.short) warn.push(t('planShortWalk')); if (r.miss) warn.push(t('planMiss_' + r.miss)); if (month < 4 || month > 9) warn.push(t('planWinter')); warn.push(t('planTrail')); }
  body.innerHTML = `<div class="stack">
    <div class="row" style="flex-wrap:nowrap;gap:12px">${gradeBadge(r)}<div style="flex:1;min-width:0"><h2>${esc(title(r))}</h2><span class="small mut">✨ ${t('planMade')}</span></div><button class="icon" id="dClose" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>
    ${ski && r.at ? `<p class="small">🕘 ${t('planFromTo', { s: startText(r), t: atH(r, r.planH) })}</p>` : ''}
    ${r.other ? famCard(r) : ''}
    <div class="stats">${ski ? stat(fmtDur(r.planH * 3600000), 'duration') + stat(fmtDist(S.runM), 'planPistes') + stat(S.lifts, 'lifts') + stat(fmtN(Math.round(S.down)) + ' m', 'planDown', 'dnc') + stat(fmtN(r.top) + ' m', 'highest')
    : stat(fmtDur((match ? r.fullH : r.planH) * 3600000), match && !r.loop ? (r.area === 'skitour' ? 'timeAllSki' : 'timeAllFoot') : 'timeForYou') + stat(fmtDist(r.len), 'length') + stat(fmtN(r.gain) + ' m', 'ascent', 'upc') + stat(fmtN(r.top) + ' m', 'highest') + `<div class="stat"><b id="steepV">${steepText(r)}</b><span>${t('steepest')}</span></div>` + stat(t(thereBack(r) ? 'timeAllFoot' : r.loop ? 'loop' : 'oneWay'), 'type')}</div>
    ${mix.length ? `<div><div class="mix">${mix.map((x) => `<i style="flex:${x.m};background:${PISTE_COL[x.g]}"></i>`).join('')}</div><p class="hint">${mix.map((x) => `${t('planPiste' + x.g)} ${fmtDist(x.m)}`).join(' · ')}</p></div>` : ''}
    ${first.map((w) => `<p class="warn">${w}</p>`).join('')}
    ${hutNote(r)}${detourNote(r)}${r.hardWay ? `<p class="warn bad">${t('detourHard')}</p>` : ''}
    ${shutForRoute(r)}
    ${ski && !offPiste(r) ? '' : lawForRoute(r)}
    ${ski ? openHtml(r) : ''}
    <div class="row${!ski && lawStopped(r) ? '' : ' gobar'}"><button class="btn" id="dNav" style="flex:1">${t('startNav')}</button><button class="btn alt" id="d3d">3D</button></div>
    ${shareBtn(r)}
    <div class="row"><button class="btn alt" id="pAgain" style="flex:1">↻ ${t('planOther')}</button><button class="btn alt" id="pEdit" style="flex:1">${t('planEdit')}</button></div>
    <button class="btn alt wide" id="pPdf">📄 ${t('planPdf')}</button>
    ${gpxBtn()}
    ${match ? `<p class="mut small">${t('planTour', { t: fmtDur(r.fullH * 3600000), d: fmtDist(r.off), p: esc(r.place.name) })}</p>` : ''}
    ${warn.map((w) => `<p class="warn">${w}</p>`).join('')}
    ${ski ? planStepsHtml(r) : ''}
    ${r.brk && !ski ? `<p>☕ ${t('planPause')}${r.pause ? ': ' + esc(r.pause.name) : ''} · 45 min</p>` : ''}
    ${r.pois?.length ? `<div><h3>${t('planOnWay')}</h3><p class="mut">${r.pois.slice(0, 8).map((p) => `${p.type === 'hut' ? '🏠' : '⛰️'} ${esc(p.name)}${p.ele ? ' (' + fmtN(p.ele) + ' m)' : ''}`).join('<br>')}</p></div>` : ''}
    <canvas class="prof" id="prof"></canvas><div id="profInfo" class="small mut"></div>
    <p class="hint">${t('dataNote')}</p></div>`;
  bindShare(r);
  body.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { if (+b.dataset.g === r.group) return; const n = swapGroup(r); savePlan(n); showPlan(n); }));
  $('dClose').onclick = () => { selected = null; setSel(null); renderSheet(); };
  $('dNav').onclick = () => { if (startNav(r)) recheck(r); };
  $('d3d').onclick = () => { if (!terrainOn) setTerrain(true); fitRoute(r, { pitch: 65, bearing: -20, maxZoom: 13.5, duration: 1600 }); };
  bindGpx(r);
  $('pPdf').onclick = () => aboExtra() && planPdf(r).catch((e) => { console.error(e); toast(t('planPdfErr')); });
  $('pEdit').onclick = () => { ensureQ(r); planDialog(); };
  $('pAgain').onclick = () => { ensureQ(r); planQ.seed++; runPlan(r); };
  requestAnimationFrame(() => profileChart($('prof'), $('profInfo'), r));
}
function ensureQ(r) { // nach einem Neuladen gibt es den Fragebogen noch nicht
  if (r.at > Date.now() && !tripAt) tripAt = r.at;
  if (planQ && planQ.area === r.area && (!r.ask || (planQ.seed === r.ask.seed && planQ.place.name === r.place.name))) return;
  if (r.ask) { planQ = { ...r.ask, two: !!r.ask.level2, level2: r.ask.level2 || Math.max(1, r.ask.level - 1), area: r.area, place: r.place, starts: null }; if (r.area === 'ski') loadStarts(); return; }
  planQ = { area: r.area, place: r.place, level: levelOf(r.area), hours: Math.max(1, Math.round((r.planH || r.fullH) * 2) / 2), prefs: r.area === 'ski' && r.brk ? ['explore', 'hut'] : ['explore'], brk: !!r.brk, start: null, seed: 1, starts: null };
  if (r.area === 'ski') loadStarts();
}
