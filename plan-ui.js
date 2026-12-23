'use strict';
/* Route für mich: Fragebogen, Berechnung und Ergebnis. Rechnet mit planner.js, zeichnet mit den Helfern aus app.js. */

const SKI_AREAS = [ // Talstation, von der die Runde startet; weitere Starts stehen im Fragebogen zur Wahl
  ['Ischgl', [10.291, 47.0105]], ['SkiWelt · Ellmau', [12.2931, 47.5078]], ['SkiWelt · Brixen', [12.2433, 47.4495]], ['KitzSki', [12.3894, 47.4432]],
  ['Mayrhofen', [11.8606, 47.1634]], ['Zillertal Arena', [11.8994, 47.2372]], ['Saalbach', [12.6365, 47.3915]], ['Sölden', [11.0087, 46.9725]],
  ['St. Anton', [10.263, 47.1281]], ['Serfaus-Fiss-Ladis', [10.5962, 47.041]], ['Schladming', [13.6932, 47.3929]], ['Gröden', [11.7617, 46.5533]], ['Zermatt', [7.7495, 46.0195]],
];
const PLAN_PREFS = { ski: ['explore', 'easy', 'sport', 'freeride'], walk: ['explore', 'easy', 'peak', 'hut'] };
const PREF_EM = { explore: '🧭', easy: '😌', sport: '💪', freeride: '❄️', peak: '⛰️', hut: '🏠' };
const planMode = () => (area === 'ski' ? 'ski' : area === 'wandern' || area === 'trail' ? 'walk' : 'match');
let planQ = null, planNet = null, planMk = [];

function planTeaser() {
  if (AREAS[area].soon) return '';
  const last = store.get('sr.plan', null);
  return `<button class="planbtn" id="planOpen"><span class="em">✨</span><span><b>${t('planBtn')}</b><span>${t(area === 'ski' ? 'planBtnSki' : 'planBtnWalk')}</span></span></button>
    ${last && last.area === area ? `<button class="btn alt wide" id="planLast">${t('planLast')}: ${esc(last.name)}</button>` : ''}`;
}
function bindTeaser() {
  if ($('planOpen')) $('planOpen').onclick = () => planDialog();
  if ($('planLast')) $('planLast').onclick = () => showPlan(revivePlan(store.get('sr.plan', null)));
}

/* ---------- Fragebogen ---------- */
function planDialog() {
  if (!planQ || planQ.area !== area) {
    planQ = { area, place: focus ? { name: focus.name, c: focus.c } : null, level: levelOf(), hours: area === 'trail' ? 2 : 4, pref: 'explore', brk: area === 'ski', two: false, level2: Math.max(1, levelOf() - 1), start: null, seed: 1, starts: null };
    if (area === 'ski' && planQ.place) loadStarts();
  }
  drawPlanDialog();
}
function drawPlanDialog() {
  const q = planQ, m = planMode(), ski = m === 'ski', chip = (k, v, on, label) => `<button data-${k}="${esc(v)}" aria-pressed="${on}">${label}</button>`;
  const custom = q.place && !(ski && SKI_AREAS.some((a) => a[0] === q.place.name));
  openDialog(`<div class="row between" style="flex-wrap:nowrap"><h2>✨ ${t('planBtn')}</h2><button class="icon" id="pX" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>
    <div class="q"><b>${t(ski ? 'planWhereSki' : 'planWhere')}</b>
      <div class="chips" id="pAreas">${custom ? `<button aria-pressed="true">📍 ${esc(q.place.name)}</button>` : ''}${ski ? SKI_AREAS.map((a, i) => chip('i', i, q.place?.name === a[0], a[0])).join('') : ''}<button id="pHere">◎ ${t('useLocation')}</button></div>
      <input type="text" id="pPlace" placeholder="${t('planPh')}" aria-label="${t('planPh')}" autocomplete="off"><div id="pSug"></div>
      ${ski && q.starts?.length ? `<label class="f">${t('planStart')}<select id="pStart">${q.starts.map((s) => `<option value="${esc(s.id)}" ${s.id === q.start ? 'selected' : ''}>${esc(s.name)} (${fmtN(s.alt)} m)</option>`).join('')}</select></label>` : ''}</div>
    <div class="q"><b>${t('planLevel')}</b><div class="chips" id="pLvl">${[1, 2, 3, 4].map((l) => chip('l', l, q.level === l, t('level' + l))).join('')}</div>${!ski ? '' : `${q.two ? '' : `<span class="hint">${t('planLevelHint')}</span>`}<div class="chips"><button id="pTwo" aria-pressed="${q.two}">👨‍👩‍👧 ${t('famBtn')}</button></div>`}</div>
    ${ski && q.two ? `<div class="q"><b>${t('famLevel2')}</b><div class="chips" id="pLvl2">${[1, 2, 3, 4].map((l) => chip('l', l, q.level2 === l, t('level' + l))).join('')}</div><span class="hint">${t('famHint')}</span></div>` : ''}
    <div class="q"><b>${t('planHours')}</b><div class="stepper"><button id="pLess" aria-label="−">−</button><output id="pH">${fmtDur(q.hours * 3600000)}</output><button id="pMore" aria-label="+">+</button></div></div>
    ${m === 'match' ? '' : `<div class="q"><b>${t('planPref')}</b><div class="chips" id="pPref">${PLAN_PREFS[m].map((p) => chip('p', p, q.pref === p, PREF_EM[p] + ' ' + t((ski ? 'prefSki_' : 'pref_') + p))).join('')}</div></div>
    <div class="chips"><button id="pBrk" aria-pressed="${q.brk}">☕ ${t('planBreak')}</button></div>`}
    <button class="btn wide" id="pGo">${t('planGo')}</button>`);
  const press = (box, attr, set) => { if ($(box)) $(box).onclick = (e) => { const b = e.target.closest('button[data-' + attr + ']'); if (!b) return; set(b.dataset[attr]); $(box).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); }; };
  $('pX').onclick = closeDialog;
  press('pLvl', 'l', (v) => (q.level = +v)); press('pLvl2', 'l', (v) => (q.level2 = +v));
  if ($('pTwo')) $('pTwo').onclick = () => { q.two = !q.two; const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; };
  press('pPref', 'p', (v) => (q.pref = v));
  const setPlace = (name, c) => { q.place = { name, c }; q.start = null; q.starts = null; const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; if (ski) loadStarts(); };
  $('pAreas').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (b) setPlace(...SKI_AREAS[+b.dataset.i]); };
  $('pHere').onclick = () => {
    if (!('geolocation' in navigator)) return toast(t('noGeo'));
    toast(t('locating'));
    navigator.geolocation.getCurrentPosition((p) => { const c = [p.coords.longitude, p.coords.latitude]; hideToast(); showMe(c); if (planQ === q && !$('dlg').hidden) setPlace(t('yourLocation'), c); }, (err) => toast(t(err.code === 1 ? 'geoDenied' : 'geoFail')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  };
  const hrs = (d) => { q.hours = Math.max(1, Math.min(8, q.hours + d)); $('pH').textContent = fmtDur(q.hours * 3600000); };
  $('pLess').onclick = () => hrs(-0.5); $('pMore').onclick = () => hrs(0.5);
  if ($('pBrk')) $('pBrk').onclick = () => { q.brk = !q.brk; $('pBrk').setAttribute('aria-pressed', q.brk); };
  if ($('pStart')) $('pStart').onchange = (e) => (q.start = e.target.value);
  let tm = null, sug = [];
  const drawSug = () => { if ($('pSug')) $('pSug').innerHTML = sug.map((s, i) => `<button data-s="${i}"><b>${esc(s.name)}</b> <span class="small mut">${esc(s.sub || '')}</span></button>`).join(''); };
  $('pPlace').oninput = () => {
    const v = $('pPlace').value.trim(); clearTimeout(tm); if (v.length < 2) { sug = []; return drawSug(); }
    const own = [...(ski ? SKI_AREAS.filter((a) => norm(a[0]).includes(norm(v))).map(([name, c]) => ({ name, c })) : []), ...localResults(v).filter((x) => x.type !== 'route').slice(0, 3)];
    sug = own; drawSug();
    tm = setTimeout(async () => { await geocode(v, true); if ($('pPlace')?.value.trim() === v) { sug = [...lastGeo.slice(0, 5), ...own]; drawSug(); } }, 350);
  };
  $('pSug').onclick = (e) => { const b = e.target.closest('button'); if (b) { const s = sug[+b.dataset.s]; setPlace(s.name, s.c); } };
  $('pGo').onclick = () => { if (!q.place) return toast(t('planNeedPlace')); q.seed = 1; runPlan(); };
}

/* ---------- Daten für die Rechnung ---------- */
const byId = (a, b) => (a.id < b.id ? -1 : 1); // feste Reihenfolge, damit ein geteilter Link überall dieselbe Route ergibt
async function skiNet(c) {
  const key = c.join(); if (planNet?.key === key) return planNet.G;
  const box = [c[0] - 0.17, c[1] - 0.12, c[0] + 0.17, c[1] + 0.12], hit = (b) => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3];
  await placesReady; await loadBox(box[0] - 0.1, box[1] - 0.1, box[2] + 0.1, box[3] + 0.1);
  const G = Planner.buildSki([...ROUTES.values()].filter((r) => r.kind === 'p' && hit(r.b)).sort(byId), [...LIFTS.values()].filter((l) => hit(l.b)).sort(byId), c);
  planNet = { key, G }; return G;
}
async function loadStarts() {
  const q = planQ, place = q.place, G = await skiNet(place.c);
  if (q.place !== place) return;
  q.starts = Planner.skiStarts(G, place.c, { level: 4, pref: 'explore' }).map(({ f }) => ({ id: f.l.id, name: f.l.name || t('planLiftUp'), alt: Math.round(f.af) }));
  q.start ||= q.starts[0]?.id || null;
  if (planQ === q && !$('dlg').hidden && $('pAreas') && !$('pPlace').value) { const top = $('dlgBody').scrollTop; drawPlanDialog(); $('dlgBody').scrollTop = top; }
}
async function walkNet(c, reach) {
  const key = c.join() + reach; if (planNet?.key === key) return planNet.G;
  const dy = reach / 110.5, dx = reach / (111.3 * Math.cos(c[1] * rad)), box = [c[0] - dx, c[1] - dy, c[0] + dx, c[1] + dy];
  await placesReady; await Promise.all([loadBox(box[0] - 0.25, box[1] - 0.25, box[2] + 0.25, box[3] + 0.25), loadChunk('long')]);
  const lines = [], inn = (p) => p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3];
  const cut = (r, ll, alts) => { let a = []; const flush = (i) => { if (a.length > 1) lines.push({ name: r.name, osm: r.osm, ll: a, alts: alts && alts.slice(i - a.length, i) }); a = []; }; ll.forEach((p, i) => (inn(p) ? a.push(p) : flush(i))); flush(ll.length); };
  for (const r of [...ROUTES.values()].sort(byId)) if (r.kind === 'w' && r.b[2] > box[0] && r.b[0] < box[2] && r.b[3] > box[1] && r.b[1] < box[3]) { cut(r, r.ll, r.alts); for (const x of r.extra) cut(r, x, null); }
  // Nebenstücke haben keine gespeicherte Höhe: aus dem Höhenmodell ergänzen
  const known = new Map(), k = (p) => p.join(); for (const l of lines) if (l.alts) l.ll.forEach((p, i) => known.set(k(p), l.alts[i]));
  const miss = new Map(); for (const l of lines) if (!l.alts) for (const p of l.ll) if (!known.has(k(p))) miss.set(k(p), p);
  await Promise.all([...miss].map(async ([id, p]) => { const a = await elevAt(p[0], p[1]); if (Number.isFinite(a)) known.set(id, Math.round(a)); }));
  const G = Planner.buildWalk(lines.filter((l) => l.alts || l.ll.every((p) => known.has(k(p)))).map((l) => (l.alts ? l : { ...l, alts: l.ll.map((p) => known.get(k(p))) })), c);
  planNet = { key, G }; return G;
}

/* ---------- Berechnen ---------- */
async function runPlan() {
  const q = planQ; openDialog(`<h2>✨ ${t('planBusy')}</h2><div class="bar"><i style="width:60%"></i></div>`);
  await new Promise((r) => setTimeout(r, 40)); // erst anzeigen, dann rechnen
  let rt = null, msg = 'planNone';
  try {
    const m = planMode();
    if (m === 'ski') { if (!q.starts) await loadStarts(); if (!q.start) msg = 'planNoSki'; else { if (q.two) msg = 'famNone'; rt = await makeSki(q); } }
    else if (m === 'walk') rt = await makeWalk(q);
    else rt = await makeMatch(q);
  } catch (e) { console.error(e); }
  if (!rt) { drawPlanDialog(); return toast(t(msg), 6000); }
  closeDialog();
  focus = { name: q.place.name, c: q.place.c };
  if (rt.plan !== 'match') savePlan(rt);
  showPlan(rt);
}
/* Angaben, mit denen sich dieselbe Route auf einem anderen Handy wieder berechnen lässt */
const askOf = (q) => ({ level: q.level, hours: q.hours, pref: q.pref, brk: !!q.brk, start: q.start || null, seed: q.seed, level2: q.area === 'ski' && q.two ? q.level2 : 0 });
const cutSteps = (steps, f) => steps.map((s) => ({ ...s, d0: s.d0 * f, d1: s.d1 * f }));
function pauseSpot(r) { // Hütte nahe der Mitte der Route
  let best = null; const D = r.dist.at(-1);
  for (const [lon, lat, name] of PLACES?.huts || []) {
    const c = [lon, lat]; if (Math.abs(lat - r.ll[0][1]) > 0.25 || Math.abs(lon - r.ll[0][0]) > 0.35) continue;
    const n = nearestOnLine(c, r.ll); if (n.d > 250) continue;
    const d = r.dist[n.i - 1] + (r.dist[n.i] - r.dist[n.i - 1]) * n.t, off = Math.abs(d / D - 0.5);
    if (off < 0.25 && (!best || off < best.off)) best = { name, c, d, off };
  }
  return best;
}
async function makeSki(q) {
  const G = await skiNet(q.place.c), o = { level: q.level, hours: q.hours, pref: q.pref, breakMin: q.brk ? 45 : 0, start: q.start, seed: q.seed };
  if (!q.two) { const r = Planner.planSki(G, o); return r && skiRoute(q, r); }
  const huts = PLACES.huts.filter((h) => Math.abs(h[1] - q.place.c[1]) < 0.2 && Math.abs(h[0] - q.place.c[0]) < 0.3).map((h) => ({ c: [h[0], h[1]], name: h[2] }));
  const g = Planner.planGroups(G, { ...o, level2: q.level2 }, huts); if (!g) return null;
  const name = g.meet.type === 'hut' ? g.meet.name : t('famTop', { p: g.meet.name || t('planLiftUp') }), mk = (r, m, m2, lv) => {
    const rt = skiRoute(q, r), wait = Math.max(0, m2.t - m.t); rt.pause = { name, c: g.meet.c, d: m.d * rt.dist.at(-1) / Math.max(1, r.len) };
    rt.meetH = m.t / 3600; rt.waitH = wait / 3600; rt.planH += rt.waitH; rt.lv = lv; return rt;
  };
  const a = mk(g.a, g.meet.a, g.meet.b, q.level), b = mk(g.b, g.meet.b, g.meet.a, q.level2);
  a.group = 0; b.group = 1; a.other = b; return a;
}
/* Zwei Gruppen: die Runde der anderen Gruppe anzeigen */
function swapGroup(r) { const { other, ...rest } = r; return { ...other, dist: cum(other.ll), other: rest }; }
function skiRoute(q, r) {
  const rt = { id: 'plan', plan: 'ski', kind: 'p', area: 'ski', name: t('planRound', { p: q.place.name }), place: q.place, ll: r.ll, alts: r.alts, extra: [], loop: true, gain: Math.round(r.stat.up), top: Math.round(Math.max(...r.alts)), ask: askOf(q), stat: r.stat, grade: Math.max(1, r.stat.maxGrade) };
  finishPlan(rt); rt.steps = cutSteps(r.steps, rt.dist.at(-1) / Math.max(1, r.len));
  rt.planH = r.time / 3600 + (q.brk ? 0.75 : 0); rt.brk = q.brk; rt.pause = q.brk ? pauseSpot(rt) : null;
  rt.free = r.steps.some((s) => s.k === 'run' && s.parts.some((p) => p.free)); rt.short = rt.planH < q.hours * 0.75;
  return rt;
}
let walkAlt = null;
async function makeWalk(q) {
  const v = q.area === 'trail' ? 8 : 4, reach = Math.min(16, Math.max(4, q.hours * v * 0.45)), G = await walkNet(q.place.c, reach);
  const key = JSON.stringify([q.area, q.place.c, q.level, q.hours, q.pref, q.brk]);
  const at = q.at; q.at = null; // geteilte Route: genau diese Variante [Durchgang, Nummer, Tempo]
  if (at || walkAlt?.key !== key || walkAlt.i + 1 >= walkAlt.list.length) {
    const seed = at ? at[0] : walkAlt?.key === key ? walkAlt.seed + 1 : 1, pace = at ? at[2] : profile.pace[q.area] || 1, near = (p) => Math.abs(p[1] - q.place.c[1]) < 0.15 && Math.abs(p[0] - q.place.c[0]) < 0.22;
    const pois = [...PLACES.peaks.filter(near).map((p) => ({ c: [p[0], p[1]], name: p[2], ele: p[3], type: 'peak' })), ...PLACES.huts.filter(near).map((p) => ({ c: [p[0], p[1]], name: p[2], ele: p[3], type: 'hut' }))];
    walkAlt = { key, seed, pace, i: at ? at[1] - 1 : -1, list: Planner.planWalk(G, q.place.c, pois, { area: q.area, level: q.level, hours: q.hours, breakMin: q.brk ? 45 : 0, pref: q.pref, seed, pace }) };
  }
  const r = walkAlt.list[++walkAlt.i]; if (!r) return null;
  const rt = { id: 'plan', plan: 'walk', kind: 'w', area: q.area, name: r.via ? t('planVia', { p: r.via.name }) : t('planLoop', { p: q.place.name }), place: q.place, ll: r.ll, alts: r.alts, extra: [], loop: true, gain: r.up, top: Math.round(Math.max(...r.alts)), osm: null, ask: { ...askOf(q), at: [walkAlt.seed, walkAlt.i, walkAlt.pace] } };
  finishPlan(rt); analyse(rt); rt.planH = r.h + (q.brk ? 0.75 : 0); rt.brk = q.brk; rt.pause = q.brk ? pauseSpot(rt) : null; rt.startOff = r.startOff;
  rt.miss = (q.pref === 'peak' || q.pref === 'hut') && !r.pois.some((p) => p.type === q.pref) ? q.pref : null;
  rt.pois = r.pois.map((p) => ({ name: p.name, ele: p.ele, type: p.type }));
  return rt;
}
/* Skitour und Schneeschuh: nur vorhandene Touren vorschlagen. Eigene Kombinationen im freien Gelände wären wegen Lawinen zu riskant. */
const fullH = (r, a) => expectedH(r, a) + (r.loop ? 0 : a === 'skitour' ? 0.25 + r.gain / 1400 : r.gain / 600);
async function makeMatch(q) {
  const c = q.place.c; await placesReady; await loadBox(c[0] - 0.3, c[1] - 0.2, c[0] + 0.3, c[1] + 0.2);
  const list = [...ROUTES.values()].filter((r) => AREAS[q.area].kinds.includes(r.kind) && r.grade <= q.level && r.len > 1000).map((r) => ({ r, d: hav(c, r.ll[0]), h: fullH(r, q.area) })).filter((x) => x.d < 20000 && Math.abs(x.h - q.hours) < Math.max(0.75, q.hours * 0.3));
  list.sort((a, b) => Math.abs(a.h - q.hours) * 2 + a.d / 6000 - (a.r.name ? 0.5 : 0) - Math.abs(b.h - q.hours) * 2 - b.d / 6000 + (b.r.name ? 0.5 : 0));
  if (!list.length) return null;
  const x = list[(q.seed - 1) % Math.min(8, list.length)];
  return { ...x.r, plan: 'match', area: q.area, place: q.place, fullH: x.h, off: x.d };
}
function finishPlan(rt) { rt.ll = rt.ll.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]); rt.alts = rt.alts.map(Math.round); rt.dist = cum(rt.ll); rt.len = Math.round(rt.dist.at(-1)); }
function savePlan(rt) { const { dist, ...rest } = rt; if (rest.other) { const { dist: d2, ...o } = rest.other; rest.other = o; } store.set('sr.plan', rest); }
function revivePlan(p) { return p && { ...p, dist: cum(p.ll) }; }

/* ---------- Anzeige ---------- */
const lineAt = (r, d0, d1) => { const out = []; for (let i = 0; i < r.ll.length; i++) if (r.dist[i] >= d0 - 1 && r.dist[i] <= d1 + 1) out.push(r.ll[i]); return out; };
function planLines(r) {
  const f = [];
  for (const s of r.steps) {
    const ll = lineAt(r, s.d0, s.d1); if (ll.length < 2) continue;
    f.push(s.k === 'run' ? lineF(ll, { k: 'run', col: PISTE_COL[s.parts.reduce((a, b) => (b.m > a.m ? b : a)).grade] }) : lineF(ll, { k: 'lift', col: '#475569' }));
  }
  return f;
}
function planMarks(r) { // Nummern an den Liften, passend zur Liste
  planMk.forEach((m) => m.remove()); planMk = [];
  if (!r?.steps || !map) return;
  let n = 0;
  if (r.other) { const el = document.createElement('div'); el.className = 'mk-meet'; el.textContent = '🤝'; el.title = `${t('famMeet')}: ${r.pause.name}`; planMk.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(r.pause.c).addTo(map)); }
  for (const s of r.steps) if (s.k !== 'run') { const el = document.createElement('div'); el.className = 'mk-num'; el.textContent = ++n; planMk.push(new maplibregl.Marker({ element: el }).setLngLat(lineAt(r, s.d0, s.d1)[0]).addTo(map)); }
}
const pisteTag = (p) => `<span class="pp p${p.grade}">${esc(p.label || t('planPiste' + p.grade))}</span>`;
const liftName = (s) => s.name || t('planLiftUp');
function stepNow(r, along) {
  let i = 0; while (i < r.steps.length - 1 && r.steps[i].d1 <= along) i++;
  const one = (s) => (!s ? t('planBackStart') : s.k === 'run' ? `${t('planRunLbl')} ${s.parts.slice(0, 3).map((p) => p.label || t('planPiste' + p.grade)).join(' → ')}` : `${s.k === 'dl' ? '↓' : '↑'} ${liftName(s)}`);
  return `${one(r.steps[i])} · ${t('planThen')} ${one(r.steps[i + 1])}`;
}
function showPlan(rt) {
  if (!rt) return;
  showTab('map'); selected = rt; setSel(rt); setSheet(1); renderDetail(); $('sheetBody').scrollTop = 0; fitRoute(rt, { maxZoom: 13.5 });
}
function planStepsHtml(r) {
  let n = 0, paused = false; const total = [];
  const pause = () => (r.other ? `<li><span class="no run">🤝</span><span><b>${t('famMeet')}: ${esc(r.pause.name)}</b>${r.waitH > 1 / 60 ? `<br><span class="small mut">${t('famWait', { t: fmtDur(r.waitH * 3600000) })}</span>` : ''}</span><span class="t">${r.brk ? '45 min' : ''}</span></li>` : `<li><span class="no run">☕</span><span><b>${t('planPause')}${r.pause ? ': ' + esc(r.pause.name) : ''}</b></span><span class="t">45 min</span></li>`);
  const mid = r.pause ? r.pause.d : r.dist.at(-1) / 2;
  r.steps.forEach((s) => {
    const min = fmtDur((s.t1 - s.t0) * 1000);
    if (s.k === 'run') total.push(`<li><span class="no run">⛷</span><span>${s.parts.map(pisteTag).join('')}<br><span class="small mut">${t('planRunLbl')} · ${fmtDist(s.m)}</span></span><span class="t">${min}</span></li>`);
    else total.push(`<li><span class="no">${++n}</span><span><b>${esc(liftName(s))}</b><br><span class="small mut">${s.k === 'dl' ? '↓ ' + fmtN(s.hm) + ' m · ' + t('planLiftDown') : '↑ ' + fmtN(s.hm) + ' m'}</span></span><span class="t">${min}</span></li>`);
    if ((r.brk || r.other) && !paused && s.d1 >= mid - 1) { paused = true; total.push(pause()); }
  });
  return `<h3>${t('planSteps')}</h3><ol class="steps">${total.join('')}</ol>`;
}
function famCard(r) { // beide Gruppen, Treffpunkt und Zeiten
  const g = r.group ? [r.other, r] : [r, r.other];
  return `<div class="card stack"><div class="seg">${g.map((x, i) => `<button data-g="${i}" aria-pressed="${i === r.group}">${t('famGroup', { n: i + 1 })} · ${t('level' + x.lv)}</button>`).join('')}</div>
    <p>🤝 <b>${t('famMeet')}: ${esc(r.pause.name)}</b><br><span class="small mut">${g.map((x, i) => t('famAt', { n: i + 1, t: fmtDur(x.meetH * 3600000) })).join(' · ')}</span></p><p class="hint">${t('famNote')}</p></div>`;
}
function renderPlan() {
  const r = selected, ski = r.plan === 'ski', match = r.plan === 'match', body = $('sheetBody'), S = r.stat, stat = (v, k, c = '') => `<div class="stat"><b class="${c}">${v}</b><span>${t(k)}</span></div>`;
  const mix = ski ? S.m.map((m, g) => (m > 50 ? { g, m } : null)).filter(Boolean) : [], warn = [], month = new Date().getMonth();
  if (ski) { if (S.over > 100) warn.push(t('planOver', { d: fmtDist(S.over) })); if (r.short) warn.push(t('planShort')); if (r.free) warn.push(t('planFree')); warn.push(t('planOpen')); }
  else if (match) warn.push(t('planAval'));
  else { if (r.miss) warn.push(t('planMiss_' + r.miss)); if (month < 4 || month > 9) warn.push(t('planWinter')); warn.push(t('planTrail')); }
  body.innerHTML = `<div class="stack">
    <div class="row" style="flex-wrap:nowrap;gap:12px">${gradeBadge(r)}<div style="flex:1;min-width:0"><h2>${esc(title(r))}</h2><span class="small mut">✨ ${t('planMade')}</span></div><button class="icon" id="dClose" aria-label="${t('close')}" style="color:var(--mut)">✕</button></div>
    ${r.other ? famCard(r) : ''}
    <div class="stats">${ski ? stat(fmtDur(r.planH * 3600000), 'duration') + stat(fmtDist(S.runM), 'planPistes') + stat(S.lifts, 'lifts') + stat(fmtN(Math.round(S.down)) + ' m', 'planDown', 'dnc') + stat(fmtN(r.top) + ' m', 'highest')
    : stat(fmtDur((match ? r.fullH : r.planH) * 3600000), 'timeForYou') + stat(fmtDist(r.len), 'length') + stat(fmtN(r.gain) + ' m', 'ascent', 'upc') + stat(fmtN(r.top) + ' m', 'highest') + stat(r.steep + '°', 'steepest') + stat(t(r.loop ? 'loop' : 'oneWay'), 'type')}</div>
    ${mix.length ? `<div><div class="mix">${mix.map((x) => `<i style="flex:${x.m};background:${PISTE_COL[x.g]}"></i>`).join('')}</div><p class="hint">${mix.map((x) => `${t('planPiste' + x.g)} ${fmtDist(x.m)}`).join(' · ')}</p></div>` : ''}
    <div class="row"><button class="btn" id="dNav" style="flex:1">${t('startNav')}</button><button class="btn alt" id="d3d">3D</button></div>
    ${shareBtn(r)}
    <div class="row"><button class="btn alt" id="pAgain" style="flex:1">↻ ${t('planOther')}</button><button class="btn alt" id="pEdit" style="flex:1">${t('planEdit')}</button></div>
    ${match ? `<p class="mut small">${t('planTour', { t: fmtDur(r.fullH * 3600000), d: fmtDist(r.off), p: esc(r.place.name) })}</p>` : ''}
    ${warn.map((w) => `<p class="warn">${w}</p>`).join('')}
    ${ski ? planStepsHtml(r) : ''}
    ${r.brk && !ski ? `<p>☕ ${t('planPause')}${r.pause ? ': ' + esc(r.pause.name) : ''} · 45 min</p>` : ''}
    ${r.pois?.length ? `<div><h3>${t('planOnWay')}</h3><p class="mut">${r.pois.slice(0, 8).map((p) => `${p.type === 'hut' ? '🏠' : '⛰️'} ${esc(p.name)}${p.ele ? ' (' + fmtN(p.ele) + ' m)' : ''}`).join('<br>')}</p></div>` : ''}
    <canvas class="prof" id="prof"></canvas><div id="profInfo" class="small mut"></div>
    ${gpxBtn()}
    <p class="hint">${t('dataNote')}</p></div>`;
  bindShare(r);
  body.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { if (+b.dataset.g === r.group) return; const n = swapGroup(r); savePlan(n); showPlan(n); }));
  $('dClose').onclick = () => { selected = null; setSel(null); renderSheet(); };
  $('dNav').onclick = () => { navRoute = r; showTab('rec'); };
  $('d3d').onclick = () => { if (!terrainOn) setTerrain(true); fitRoute(r, { pitch: 65, bearing: -20, maxZoom: 13.5, duration: 1600 }); };
  bindGpx(r);
  $('pEdit').onclick = () => { ensureQ(r); planDialog(); };
  $('pAgain').onclick = () => { ensureQ(r); planQ.seed++; runPlan(); };
  requestAnimationFrame(() => profileChart($('prof'), $('profInfo'), r));
}
function ensureQ(r) { // nach einem Neuladen gibt es den Fragebogen noch nicht
  if (planQ && planQ.area === r.area && (!r.ask || (planQ.seed === r.ask.seed && planQ.place.name === r.place.name))) return;
  if (r.ask) { planQ = { ...r.ask, at: null, two: !!r.ask.level2, level2: r.ask.level2 || Math.max(1, r.ask.level - 1), area: r.area, place: r.place, starts: null }; if (r.area === 'ski') loadStarts(); return; }
  planQ = { area: r.area, place: r.place, level: levelOf(r.area), hours: Math.max(1, Math.round((r.planH || r.fullH) * 2) / 2), pref: 'explore', brk: !!r.brk, start: null, seed: 1, starts: null };
  if (r.area === 'ski') loadStarts();
}
