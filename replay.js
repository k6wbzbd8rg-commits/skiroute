'use strict';
/* Rückblick: Tempo an jedem Punkt einer gespeicherten Aufnahme, auf der Karte und als Kurve zum Darüberziehen. */
const SPEED_COL = ['#b983fb', '#9d5cf0', '#8136d9', '#5c1ba8', '#380a70']; // langsam bis schnell
const SPEED_STEPS = { ski: [20, 40, 60, 80], skitour: [5, 20, 40, 60], trail: [5, 8, 11, 15] }, WALK_STEPS = [2, 3, 4, 6]; // km/h
let replay = null;

/* Gespeicherte Tour mit Tempo an jedem Punkt; ältere Aufnahmen werden aus der Linie nachgerechnet */
function tourData(x) {
  const pts = x.pts.map((p) => ({ c: [p[0], p[1]], a: p[2], t: p[3] })), known = x.pts.every((p) => p[4] !== undefined);
  const sp = known ? x.pts.map((p) => p[4] / 3.6) : Track.speeds(pts);
  if (!x.segs && pts.length > 1) { const A = analyseTrack(pts, x.area); x = { ...x, pauseMs: A.pauseMs, runMs: A.runMs, liftMs: A.liftMs, vmax: A.vmax, segs: storedSegs(A, pts, x.area) }; }
  return { x, pts: pts.map((p, i) => ({ ...p, v: sp[i] })) };
}
/* legT0: Beginn des Abschnitts, der zuerst gezeigt wird; ohne Angabe die ganze Aufnahme */
function openReplay(tour, legT0) {
  const { x, pts } = tourData(tour), legs = [{ k: 'all', t0: -Infinity, t1: Infinity }, ...flowSegs(x).filter((s) => s.k !== 'pause' && s.k !== 'gap')];
  let n = 0; for (const l of legs) if (l.k === 'run') l.no = ++n;
  for (const l of legs) l.pts = pts.filter((p) => p.t >= l.t0 && p.t <= l.t1);
  closeDialog(); showTab('map');
  mode = 'replay'; selected = null; setSel(null); $('topbar').hidden = true; setSheet(1);
  map.getSource('track').setData(fc([]));
  for (const l of ['routes', 'routes-case']) map.setLayoutProperty(l, 'visibility', 'none');
  const el = document.createElement('div'); el.className = 'speedpin';
  replay = { x, legs: legs.filter((l) => l.pts.length > 1), steps: SPEED_STEPS[x.area] || WALK_STEPS, pin: new maplibregl.Marker({ element: el, anchor: 'bottom' }) };
  if (!replay.legs.length) { endReplay(); showTab('log'); return; }
  showLeg(Math.max(0, replay.legs.findIndex((l) => l.t0 === legT0)));
  if (x.area === 'ski') loadPistes(replay);
}
/* Pistennamen nachladen: das Tempo steht sofort da, die Namen kommen dazu, sobald die Kartendaten der Gegend geladen sind */
async function loadPistes(R) {
  const B = R.legs[0].pts.reduce((b, { c }) => [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])], [180, 90, -180, -90]);
  await gridReady; const keys = keysFor(...B); if (!(await Promise.all(keys.map(loadChunk))).some(Boolean) || replay !== R) return;
  const hit = (b, q) => b[0] < q[2] + 0.002 && b[2] > q[0] - 0.002 && b[1] < q[3] + 0.002 && b[3] > q[1] - 0.002;
  const near = [...ROUTES.values()].filter((r) => r.kind === 'p' && !r.circuit && hit(r.b, B)), refs = new Map();
  for (const r of near) if (r.ref && r.name) refs.set(`${r.name}|${r.grade}`, r.ref); // manche Stücke einer Piste haben nur den Namen, nicht die Nummer
  const lines = near.map((r) => { const ref = r.ref || refs.get(`${r.name}|${r.grade}`) || null; return { ref, key: `${ref || r.name || ''}|${r.grade}`, parts: [r.ll, ...r.extra].filter((l) => l.length > 1), area: r.area, named: !!(r.ref || r.name), b: r.b, r }; });
  for (const l of R.legs) if (l.k === 'run') l.parts = pisteParts(l, Track.onPiste(l.pts, lines), R.x);
  R.redraw();
}
/* Eine Abfahrt nach Pisten geteilt: Länge, Fahrzeit ohne Pausen und Tempo je Piste */
function pisteParts(l, on, x) {
  const P = l.pts, rest = (x.segs || []).filter((s) => s.k === 'pause' || s.k === 'gap'), out = [];
  on.forEach((h, i) => { const key = h ? h.key : ''; if (!out.length || out.at(-1).key !== key) out.push({ key, i, rs: [] }); if (h) out.at(-1).rs.push(h.r); });
  const way = (i, j) => { let m = 0; for (let q = i + 1; q <= j; q++) m += hav(P[q - 1].c, P[q].c); return m; };
  for (let n = out.length - 1; n > 0; n--) if (way(out[n].i, n < out.length - 1 ? out[n + 1].i : P.length - 1) < 40) out.splice(n, 1); // letzte Meter zum Lift: kein eigenes Stück
  out.forEach((q, n) => {
    q.j = n < out.length - 1 ? out[n + 1].i : P.length - 1; // bis zum ersten Punkt der nächsten Piste, damit nichts verloren geht
    const a = P[q.i], b = P[q.j], most = (f) => { const m = new Map(); for (const r of q.rs) if (f(r)) m.set(f(r), (m.get(f(r)) || 0) + 1); return [...m].sort((c, d) => d[1] - c[1])[0]?.[0] || null; };
    q.ref = on[q.i]?.ref || null; q.name = most((r) => (r.name ? title(r) : null)); q.grade = q.rs[0]?.grade || 0;
    q.ms = Math.max(0, b.t - a.t - rest.reduce((m, s) => m + Math.max(0, Math.min(b.t, s.t1) - Math.max(a.t, s.t0)), 0));
    q.m = way(q.i, q.j);
    q.peak = q.i; for (let i = q.i; i < (n < out.length - 1 ? q.j : q.j + 1); i++) if (P[i].v > P[q.peak].v) q.peak = i;
  });
  return out;
}
const pisteName = (q) => (q.key === '' ? t('offPiste') : q.name && q.name !== q.ref ? q.name : q.ref ? `${t('onePiste')} ${q.ref}` : t('unnamedRun'));
const pisteSign = (q) => (q.grade ? `<span class="grade sign p${q.grade}" role="img" aria-label="${esc([q.ref, t('grade' + q.grade)].filter(Boolean).join(', '))}">${esc(q.ref && q.ref.length < 6 ? q.ref : '')}</span>` : '<span class="grade sign gx" aria-hidden="true"></span>');
function endReplay() {
  replay.pin.remove(); replay = null;
  map.getSource('speed').setData(fc([]));
  for (const l of ['routes', 'routes-case']) map.setLayoutProperty(l, 'visibility', 'visible');
}
const replayPad = () => ({ ...sheetPad(), top: 70 }); // die Suchleiste ist im Rückblick ausgeblendet, oben bleibt Platz für das Tempo-Schild
const legName = (l) => (l.k === 'all' ? t('wholeTour') : l.k === 'run' ? `${t('oneRun')} ${l.no}` : l.k === 'lift' ? t('oneLift') : t('ascent'));
function showLeg(k) {
  const R = replay, l = R.legs[k], P = l.pts, d = [0]; R.k = k;
  for (let i = 1; i < P.length; i++) d.push(d[i - 1] + hav(P[i - 1].c, P[i].c));
  const kmh = P.map((p) => p.v * 3.6), cls = kmh.map((v) => R.steps.filter((s) => v >= s).length);
  // Lift zählt nicht zum Höchsttempo des Tages
  const lifts = R.legs.filter((q) => q.k === 'lift'), free = (p) => l.k !== 'all' || !lifts.some((q) => p.t >= q.t0 && p.t <= q.t1);
  let peak = 0; P.forEach((p, i) => { if (free(p) && (!free(P[peak]) || kmh[i] > kmh[peak])) peak = i; });
  const lines = []; let cur = null;
  for (let i = 1; i < P.length; i++) {
    if (P[i].t - P[i - 1].t >= Track.PAUSE && hav(P[i].c, P[i - 1].c) > 100) { cur = null; continue; } // Lücke ohne GPS
    if (!cur || cur.properties.i !== cls[i]) lines.push((cur = lineF([P[i - 1].c], { i: cls[i], col: SPEED_COL[cls[i]] })));
    cur.geometry.coordinates.push(P[i].c);
  }
  map.getSource('speed').setData(fc(lines));
  const st = R.steps, subText = () => l.k === 'all' ? fmtDate(R.x.date) : [!l.parts && l.n && l.n.join(', '), l.hm ? `${l.k === 'run' ? '↓' : '↑'} ${fmtN(l.hm)} m` : '', fmtMin(l.ms), `Ø ${fmtN(l.m / Math.max(1, l.ms) * 3600, 1)} ${t('speedKmh')}`].filter(Boolean).join(' · ');
  $('sheetBody').innerHTML = `<div class="stack replay">
    <div class="row between"><button class="btn alt" id="rpPrev" aria-label="${t('prevPart')}" ${k ? '' : 'disabled'}>‹</button>
      <div class="rphead"><b>${legName(l)}</b><span class="small mut" id="rpSub">${esc(subText())}</span></div>
      <button class="btn alt" id="rpNext" aria-label="${t('nextPart')}" ${k < R.legs.length - 1 ? '' : 'disabled'}>›</button></div>
    <div class="row between"><div class="rpnow"><b id="rpV"></b> ${t('speedKmh')}</div><span class="small mut" id="rpAt"></span></div>
    <div class="rpon" id="rpOn" hidden></div>
    <div id="rpChart"></div>
    <input type="range" id="rpPos" min="0" max="${Math.max(1, Math.round(d.at(-1)))}" step="1" aria-label="${t('speedAt')}">
    <div class="leg2">${SPEED_COL.map((c, i) => `<span><i style="background:${c}"></i>${i === 0 ? '< ' + st[0] : i === st.length ? '≥ ' + st.at(-1) : st[i - 1] + '–' + st[i]}</span>`).join('')}<span>${t('speedKmh')}</span></div>
    <button class="btn alt wide" id="rpPeak">${t('fastestPoint')} · ${fmtN(kmh[peak], 1)} ${t('speedKmh')}</button>
    <p class="hint">${t('replayHint')}</p>
    <div id="rpParts"></div>
    ${k ? '' : `<div class="stack trim"><b>✂ ${t('trimTitle')}</b><p class="hint">${t('trimHint')}</p>
      <div class="row"><button class="btn alt" id="rpCutA" style="flex:1">${t('trimBefore')}</button><button class="btn alt" id="rpCutB" style="flex:1">${t('trimAfter')}</button></div></div>`}
    <button class="btn alt wide" id="rpClose">${t('close')}</button></div>`;
  $('sheetBody').scrollTop = 0;
  /* Tempokurve über die Strecke; pro Bildspalte zählt der höchste Wert */
  const W = Math.max(260, $('rpChart').clientWidth), H = 96, L = 30, T = 8, B = 16, len = Math.max(1, d.at(-1));
  const top = Math.max(st[0], ...kmh), step = [1, 2, 5, 10, 20, 25, 50].find((s) => top / s <= 4) || 50, max = Math.ceil(top / step) * step;
  const X = (m) => L + m / len * (W - L - 6), Y = (v) => T + (1 - v / max) * (H - T - B), col = new Map();
  kmh.forEach((v, i) => { const c = Math.round(X(d[i])); col.set(c, Math.max(col.get(c) || 0, v)); });
  const path = [...col].map(([c, v]) => `${c} ${Y(v).toFixed(1)}`).join('L'), ticks = []; for (let v = 0; v <= max; v += step) ticks.push(v);
  $('rpChart').innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${t('speedAt')}">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - 6}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <text x="${L}" y="${H - 2}">0</text><text x="${W - 6}" y="${H - 2}" text-anchor="end">${fmtDist(len)}</text>
    <path d="M${path}" class="v"/><line id="rpX" y1="${T}" y2="${H - B}" class="x"/><circle id="rpDot" r="5"/></svg>`;
  let now = 0;
  const runs = R.legs.filter((q) => q.k === 'run'); // in der ganzen Aufnahme gehört jeder Punkt zu höchstens einer Abfahrt
  const partAt = (p) => { const r = l.k === 'all' ? runs.find((q) => p.t >= q.t0 && p.t <= q.t1) : l; return r?.parts?.findLast((q) => r.pts[q.i].t <= p.t); };
  const at = (i) => {
    const p = P[i]; now = i; if (!k) { $('rpCutA').disabled = i < 1 || i > P.length - 2; $('rpCutB').disabled = i < 1 || i > P.length - 2; }
    $('rpV').textContent = fmtN(kmh[i], 1); $('rpPos').value = Math.round(d[i]);
    $('rpAt').textContent = [fmtClock(p.t), p.a !== null ? fmtN(p.a) + ' m' : '', fmtDist(d[i])].filter(Boolean).join(' · ');
    $('rpX').setAttribute('x1', X(d[i])); $('rpX').setAttribute('x2', X(d[i])); $('rpDot').setAttribute('cx', X(d[i])); $('rpDot').setAttribute('cy', Y(kmh[i]));
    const q = partAt(p), lift = !q && l.k === 'all' && lifts.find((s) => p.t >= s.t0 && p.t <= s.t1), on = $('rpOn');
    on.hidden = !q && !lift; on.innerHTML = q ? `${pisteSign(q)}<b>${esc(pisteName(q))}</b>` : lift ? `🚡 <b>${esc(lift.n ? lift.n[0] : t('oneLift'))}</b>` : '';
    $('rpParts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', l.parts[+b.dataset.part] === q));
    const el = R.pin.getElement(), small = q && q.key ? q.ref || q.name : ''; el.textContent = fmtN(kmh[i], 1) + ' ' + t('speedKmh');
    if (small) { const s = document.createElement('small'); s.textContent = small; el.prepend(s); }
    R.pin.setLngLat(p.c).addTo(map);
  };
  const near = (m) => { let a = 0, b = d.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (d[c] <= m) a = c; else b = c; } return m - d[a] < d[b] - m ? a : b; };
  R.tap = (c) => { let best = 0, bd = Infinity; P.forEach((p, i) => { const q = hav(p.c, c); if (q < bd) { bd = q; best = i; } }); at(best); };
  $('rpPos').oninput = (e) => at(near(+e.target.value));
  const svg = $('rpChart').firstElementChild, drag = (e) => { if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons) return; at(near((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - 6) * len)); };
  svg.addEventListener('pointerdown', drag); svg.addEventListener('pointermove', drag);
  $('rpPeak').onclick = () => { at(peak); map.easeTo({ center: P[peak].c, zoom: Math.max(map.getZoom(), 15), padding: replayPad(), duration: 600 }); };
  $('rpPrev').onclick = () => showLeg(k - 1); $('rpNext').onclick = () => showLeg(k + 1);
  $('rpClose').onclick = () => showTab('log');
  if (!k) { $('rpCutA').onclick = () => trimDialog(R.x, now, P.length - 1); $('rpCutB').onclick = () => trimDialog(R.x, 0, now); }
  const drawParts = () => {
    const box = $('rpParts'); if (!l.parts) return;
    box.innerHTML = `<h3>${t('runPistes')}</h3><div class="flow">${l.parts.map((q, n) => `<button data-part="${n}"><i>${pisteSign(q)}</i><span class="txt"><b>${esc(pisteName(q))}</b><span class="mut">${fmtDist(q.m)} · ${fmtMin(q.ms)}</span></span><span class="ms"><b>Ø ${fmtSpeed(Math.min(q.m / Math.max(1, q.ms) * 1000, P[q.peak].v))}</b><span class="mut">max ${fmtSpeed(P[q.peak].v)}</span></span></button>`).join('')}</div>`;
    box.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const q = l.parts[+b.dataset.part], bb = new maplibregl.LngLatBounds(); for (let i = q.i; i <= q.j; i++) bb.extend(P[i].c);
      at(q.peak); $('sheetBody').scrollTop = 0; map.fitBounds(bb, { padding: replayPad(), maxZoom: 16, duration: 600 });
    }));
  };
  drawParts(); R.redraw = () => { const k2 = now; $('rpSub').textContent = subText(); drawParts(); at(k2); };
  at(peak);
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); // bleibt sonst von der letzten Kartenbewegung stehen, dann passt nichts mehr ins Bild
  const bb = new maplibregl.LngLatBounds(); P.forEach((p) => bb.extend(p.c)); map.fitBounds(bb, { padding: replayPad(), maxZoom: 15.5, duration: 600 });
}

/* Aufnahme kürzen, zum Beispiel wenn das Stoppen vergessen wurde: nur die Punkte i bis j bleiben.
   Unberührte Abschnitte bleiben, wie sie sind; ein angeschnittener wird neu gerechnet. */
function trimTour(x, i, j) {
  const all = x.pts.map((p) => ({ c: [p[0], p[1]], a: p[2], t: p[3], ...(p[4] !== undefined && { v: p[4] / 3.6 }) })), pts = all.slice(i, j + 1);
  const t0 = pts[0].t, t1 = pts.at(-1).t, A = analyseTrack(pts, x.area), segs = [];
  for (const s of x.segs || []) {
    if (s.t1 <= t0 || s.t0 >= t1) continue;
    if (s.t0 >= t0 && s.t1 <= t1) { segs.push(s); continue; }
    const a = Math.max(s.t0, t0), b = Math.min(s.t1, t1);
    if (s.k === 'pause' || s.k === 'gap') { if (b - a >= Track.PAUSE) segs.push({ ...s, t0: a, t1: b, ms: b - a }); continue; }
    const shared = (q) => Math.min(q.t1, b) - Math.max(q.t0, a);
    const part = A.segs.filter((q) => q.k === s.k && shared(q) > 0).sort((p, q) => shared(q) - shared(p))[0]; if (!part) continue;
    const { i: _i, j: _j, open, ...rest } = part; segs.push({ ...rest, vmax: +rest.vmax.toFixed(2), ...(s.n && { n: s.n }) });
  }
  const sum = (k, f) => segs.reduce((m, s) => m + (s.k === k ? s[f] : 0), 0), count = (k) => segs.filter((s) => s.k === k).length;
  /* Anteil an der ganzen Aufnahme, mit derselben Rechnung wie beim Speichern: Wackeln in Pausen zählt nicht */
  const W = analyseTrack(all, x.area), part = {}; for (const k of ['dist', 'up', 'down']) part[k] = W[k] ? Math.min(1, A[k] / W[k]) : 0;
  const quiet = segs.filter((s) => s.k === 'lift' || s.k === 'pause');
  const edge = (p) => (i > 0 && p.t - t0 < 6000) || (j < x.pts.length - 1 && t1 - p.t < 6000); // am Schnitt zählt das Tempo schon das Abgeschnittene mit
  const vmax = pts.reduce((m, p) => (edge(p) || quiet.some((s) => p.t >= s.t0 && p.t <= s.t1) ? m : Math.max(m, p.v ?? 0)), 0) || A.vmax;
  const { ratio, ...keep } = x; // der Vergleich mit dem Plan galt für die ganze Aufnahme
  return { ...keep, date: i ? t0 : x.date, dur: t1 - t0, moving: t1 - t0 - sum('pause', 'ms'), pauseMs: sum('pause', 'ms'), runMs: sum('run', 'ms'), liftMs: sum('lift', 'ms'), segs,
    dist: Math.round(x.dist * part.dist), up: Math.round(x.up * part.up), down: Math.round(x.down * part.down), vmax: Math.min(x.vmax, vmax),
    runs: count('run'), lifts: count('lift'), runVert: sum('run', 'hm'), pts: x.pts.slice(i, j + 1) };
}
function trimDialog(x, i, j) {
  const y = trimTour(x, i, j), row = (k, a, b) => `<div class="row between"><span>${t(k)}</span><span><span class="mut">${a} →</span> <b>${b}</b></span></div>`;
  openDialog(`<h2>${t('trimTitle')}</h2><p class="mut">${t('trimKeep', { a: fmtClock(y.pts[0][3]), b: fmtClock(y.pts.at(-1)[3]) })}</p>
    <div class="card stack">${row('duration', fmtDur(x.dur), fmtDur(y.dur))}${row('distance', fmtDist(x.dist), fmtDist(y.dist))}${row('topSpeed', fmtSpeed(x.vmax), fmtSpeed(y.vmax))}${x.area === 'ski' ? row('runs', x.runs, y.runs) : ''}</div>
    <p class="hint">${t('trimFinal')}</p>
    <button class="btn wide" id="dTrim">${t('trimDo')}</button><button class="btn alt wide" id="dCancel">${t('cancel')}</button>`);
  $('dCancel').onclick = closeDialog;
  $('dTrim').onclick = () => {
    const tours = readTours(), k = tours.findIndex((q) => q.id === x.id); if (k < 0) return closeDialog();
    tours[k] = y; if (!store.set('sr.tours', tours)) return toast(t('storageFull'));
    tourChanged(x.id); closeDialog(); showTab('log'); openTour(y); toast(t('trimDone'));
  };
}
/* Zweimal tippen, damit keine Tour aus Versehen verschwindet */
function bindDelete(b, id) {
  let armed = false;
  b.onclick = () => {
    if (!armed) { armed = true; b.textContent = t('tourDeleteSure'); b.classList.replace('alt', 'red'); return; }
    if (!store.set('sr.tours', readTours().filter((x) => x.id !== id))) return;
    tourDeleted(id); closeDialog(); renderLog(); toast(t('tourDeleted'));
  };
}
