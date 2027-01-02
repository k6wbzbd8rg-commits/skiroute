'use strict';
/* Feld auf dem Startbildschirm (Widget), nur in der installierten Handy-App. Im Browser gibt es so etwas nicht, dann passiert hier nichts.
   Die App legt einen kleinen Stand ab (feldStand). Gezeichnet wird er vom Handy: handy/android (FeldWidget.java) und handy/ios/App/Feld.
   Offene Pisten und Lawinenstufe holt das Feld auch selbst nach, wenn die App zu ist. Ob eine Meldung noch gilt, prüft es wie status.js und safety.js. */
const FELD = NATIVE ? window.Capacitor.registerPlugin('Feld') : null, FELD_MODES = ['auto', 'area', 'rec'];
const feldIos = NATIVE && window.Capacitor.getPlatform?.() === 'ios';
const feldSet = () => { const s = store.get('sr.feld', null); return { on: s?.on === true, mode: FELD_MODES.includes(s?.mode) ? s.mode : 'auto' }; };
let feldReady = false, feldArea = null, feldLaw = null, feldSent = '', feldRecAt = 0, feldStep = '', feldBusy = Promise.resolve();

/* Skigebiet in der Nähe, wie in openCard gezählt */
function feldAreaOf(A) {
  const r = A?.r; if (!r || (!A.ok && !A.d)) return null;
  const count = (l, s) => (l?.some((x) => x.status !== 'unknown') ? [l.filter((x) => x.status === 'open').length, l.filter((x) => x.status !== 'unknown').length] : A.ok && s?.total > 0 && Number.isFinite(s.open) ? [s.open, s.total] : null);
  const chk = Date.parse(A.d ? A.d.fetched_at : r.checked_at); if (!Number.isFinite(chk)) return null;
  return { id: r.id, name: String(r.aliases?.[0] || r.name), runs: count(A.d?.slopes, r.slopes), lifts: count(A.d?.lifts, r.lifts), snow: A.ok && r.snow?.fresh_cm > 0 ? Math.round(r.snow.fresh_cm) : null,
    at: (A.d && Date.parse(A.d.updated_at)) || chk, chk };
}
/* Lawinenstufe an einem Ort. ids: alle Regionen, die dort zählen, home: die Region, in der er liegt */
function feldLawOf(c) {
  const l = lawAt([c]), home = lawRegionsAt(c).find((x) => x.inside)?.r; if (!home) return null;
  const k = lawClock(), day = k.evening ? k.tomorrow : k.today, lv = lawDays[day]?.r?.[home.i] ? l.lv : 0; // abends zählt nur, was schon den neuen Bericht hat
  return { home: home.i, ids: l.all, name: lang === 'de' ? home.n : home.e || home.n, lv, day };
}
/* Nächster Abschnitt der geplanten Runde, sonst die Route oder „ohne Route“ */
function feldNext() {
  const r = rec.route; if (!r) return { name: t('freeRec') };
  if (rec.goalT) return { name: t('goalReached') };
  if (!r.steps) return { name: title(r) };
  const s = r.steps[stepAt(r, rec.along || 0) + 1]; if (!s) return { name: t('planBackStart') };
  if (s.k === 'walk') return { name: walkText(s) };
  if (s.k !== 'run') return { ref: s.k === 'dl' ? '↓' : '↑', col: '#475569', name: liftName(s) };
  const p = s.parts[0], m = /^(\d{1,3}[a-z]?)(?:\s+(.+))?$/i.exec(p.label || ''), col = PISTE_COL[p.grade] || PISTE_COL[1];
  return { ref: m ? m[1] : '', col, name: m ? m[2] || t('planPiste' + p.grade) : p.label || t('planPiste' + p.grade) };
}
/* Kleine Karte: Linien in 0..1000, Norden oben. c: Farbe, leer = schon gefahren oder Lift */
function feldMap() {
  const r = rec.route, all = r ? r.ll : rec.pts.map((p) => p.c); if (all.length < 2) return null;
  let w = 180, e = -180, s = 90, n = -90; for (const c of all) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); }
  const kx = Math.cos((s + n) / 2 * Math.PI / 180), size = Math.max((e - w) * kx, n - s, 1e-5), ox = (size - (e - w) * kx) / 2, oy = (size - (n - s)) / 2;
  const xy = (c) => [Math.round(((c[0] - w) * kx + ox) / size * 1000), Math.round((n - c[1] + oy) / size * 1000)], clip = (v) => Math.max(0, Math.min(1000, v));
  const step = Math.max(1, Math.ceil(all.length / 90)), lines = [];
  const colAt = (i) => { if (!r) return '#3b74f0'; const d = r.dist[i]; if (d < (rec.along || 0)) return ''; const q = r.steps?.[stepAt(r, d)]; if (!q) return '#3b74f0'; if (q.k !== 'run') return ''; const g = q.parts[0].grade; return g === 3 ? '#8b95a5' : g === 1 ? '#3b74f0' : PISTE_COL[g] || '#3b74f0'; }; // Schwarz wäre nachts unsichtbar
  for (let i = 0; i < all.length; i = i === all.length - 1 ? all.length : Math.min(i + step, all.length - 1)) {
    const p = xy(all[i]), c = colAt(i), q = lines.at(-1);
    if (q && q.c === c) q.p.push(...p); else { if (q) q.p.push(...p); lines.push({ c, p: [...p] }); }
  }
  const me = rec.pts.at(-1)?.c; return { lines: lines.filter((l) => l.p.length > 3), pos: me ? xy(me).map(clip) : null };
}
function feldRec() {
  if (!rec || rec.sim || !rec.pts.length) return null;
  const L = liveStats(), up = rec.area !== 'ski', walked = fmtDist(rec.dist);
  return { at: rec.pts.at(-1).t, ...feldNext(), dist: walked, hm: fmtN(Math.round(up ? L.up : L.down)) + ' m', hmL: t(up ? 'feldUp' : 'feldDown'), map: feldMap() };
}
const feldText = () => ({ open: t('feldOpen'), lifts: t('lifts'), snow: t('feldSnow'), plan: t('feldPlan'), rec: t('feldRec'), next: t('feldNext'), dist: t('distance'), at: t('feldAt'), none: t('feldNone'), pick: t('feldPick'), off: t('feldOff'), cm: 'cm',
  law: t('feldLaw'), lawNone: t('feldLawNone'), unknown: t('feldUnknown'), today: t('feldToday'), tomorrow: t('feldTomorrow'), lv: [1, 2, 3, 4, 5].map((n) => t('lawName' + n).replace(/^./, (x) => x.toUpperCase())) });
function feldStand() {
  const s = feldSet(); if (!s.on) return { v: 1, app: APP.id, on: false, theme: themePick, tx: feldText() };
  if (openNow?.area) { const a = feldAreaOf(openNow.area); if (a) feldArea = a; }
  if (APP === APPS.tour && lawRegions) { const c = focus?.c || rec?.pts.at(-1)?.c || (mapReady && map.getZoom() >= 9 ? map.getCenter().toArray() : null), l = c && feldLawOf(c); if (l) feldLaw = l; }
  return { v: 1, app: APP.id, on: true, mode: s.mode, theme: themePick, loc: LOCALES[li()], tx: feldText(), area: feldArea, law: feldLaw, rec: feldRec() };
}
/* Stand ans Handy geben, nur wenn sich etwas geändert hat. Unterwegs jede Minute, auf dem iPhone alle fünf: Apple begrenzt, wie oft ein Feld neu gezeichnet wird. Der nächste Abschnitt kommt sofort. */
function feldTick(force) {
  if (!feldReady || !(feldSet().on || feldSent || force)) return;
  if (rec && !rec.sim && !force) { const k = rec.route?.steps ? stepAt(rec.route, rec.along || 0) + (rec.goalT ? 'z' : '') : ''; if (k === feldStep && Date.now() - feldRecAt < (feldIos ? 5 : 1) * 60000) return; feldStep = k; }
  let j; try { j = JSON.stringify(feldStand()); } catch (e) { return console.error(e); }
  if (j === feldSent && !force) return; feldSent = j; feldRecAt = Date.now();
  feldBusy = feldBusy.then(() => FELD.update({ json: j })).catch((e) => { feldSent = '-'; console.warn('Feld', e?.message); });
}

/* ---------- Einstellung im Profil ---------- */
function feldCard() {
  if (!FELD) return '';
  const s = feldSet(), modes = APP === APPS.ski ? FELD_MODES : ['auto', 'rec'], name = (m) => t(m === 'auto' ? 'feldAuto' + (APP === APPS.ski ? '' : 'T') : m === 'area' ? 'feldArea' : 'feldOnlyRec');
  return `<div class="card stack" id="feldCard"><div class="row between" style="flex-wrap:nowrap"><div><h3 id="feldT">${t('feldTitle')}</h3><p class="hint">${t('feldHint')}</p></div><button class="schalter" id="feldOn" role="switch" aria-checked="${s.on}" aria-labelledby="feldT"></button></div>
    ${s.on ? `<label class="f">${t('feldWhat')}<select id="feldMode">${modes.map((m) => `<option value="${m}" ${m === s.mode ? 'selected' : ''}>${name(m)}</option>`).join('')}</select></label>
    ${feldIos ? `<p>${t('feldIos')}</p>` : `<button class="btn" id="feldAdd">${t('feldAdd')}</button>`}` : ''}</div>`;
}
function bindFeld() {
  if (!$('feldCard')) return;
  const put = (v) => { store.set('sr.feld', { ...feldSet(), ...v }); feldTick(true); };
  $('feldOn').onclick = () => { put({ on: !feldSet().on }); $('feldCard').outerHTML = feldCard(); bindFeld(); $('feldOn').focus({ preventScroll: true }); if (feldSet().on) feldFill(); };
  if ($('feldMode')) $('feldMode').onchange = (e) => put({ mode: e.target.value });
  if ($('feldAdd')) $('feldAdd').onclick = async () => { const r = await feldBusy.then(() => FELD.add()).catch(() => null); if (!r?.ok) toast(t('feldHand'), 9000); };
}
/* Beim Einschalten und Öffnen: Lawinenlage laden, damit gleich etwas drinsteht */
function feldFill() { if (APP === APPS.tour) loadLaw().then(() => feldTick()); else openWatch().then(() => feldTick()); }
function startFeld() {
  if (!FELD) return;
  const last = store.get('sr.feldLast', null); feldArea = last?.area || null; feldLaw = last?.law || null; // nach dem Start weiter zeigen, was zuletzt galt
  const go = (r) => { if (r?.open !== 'plan' || rec) return; if (!isOnboarded()) return; closeDialog(); showTab('map'); if (area !== 'ski') setArea('ski'); renderSheet(); planDialog(); };
  FELD.addListener?.('open', go); FELD.opened?.().then(go).catch(() => {});
  feldReady = true; feldTick(true); // auch ausgeschaltet einmal melden, zum Beispiel nach „Alles löschen“
  setInterval(feldTick, 20000); addEventListener('themechange', () => feldTick());
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.set('sr.feldLast', { area: feldArea, law: feldLaw }); feldTick(!!rec); });
  if (feldSet().on) { feldFill(); setTimeout(feldTick, 4000); }
}
