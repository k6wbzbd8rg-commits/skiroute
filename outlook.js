'use strict';
/* Skitour und Schneeschuh nach Datum planen: Lage am Wunschtag, Abraten, Alternativen in anderen Gegenden, vorgemerkte Touren.
   Amtliche Berichte gelten nur bis 17 Uhr des nächsten Tages. Für spätere Tage schätzt die App aus Schnee, Wind und Wärme (Open-Meteo)
   und dem letzten Bericht. Diese Einschätzung zeigt nie eine Stufe von 1 bis 5 und nie Grün, und ohne Daten heißt sie „unbekannt“. */
const OUT_DAYS = 7;                // so viele Tage im Voraus gibt es eine Einschätzung
const OUT_BACK = 3;                // Tage vor dem Wunschtag, deren Neuschnee mitzählt
/* Kritische Neuschneemenge laut SLF-Merkblatt „Achtung Lawinen“: 10–20 cm bei ungünstigen, 20–30 cm bei mittleren Bedingungen, ab dann mindestens Stufe 3 */
const SNOW_SOME = 10, SNOW_BAD = 20, SNOW_MUCH = 30, WIND_BAD = 40, GUST_BAD = 60; // cm und km/h
const ALT_KM = 120;                // Umkreis für Alternativen, Luftlinie
let tourDay = null;                // gewählter Tag „2027-01-02“, null: heute
const dayOn = (a = area) => a === 'skitour' || a === 'schneeschuh';
const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const fmtDay = (day) => { const n = dayDiff(lawClock().today, day); return n === 0 ? t('outToday') : n === 1 ? t('outTomorrow') : new Date(day + 'T12:00:00Z').toLocaleDateString(LOCALES[li()], { weekday: 'short', day: 'numeric', month: 'numeric' }); };
function dayNow() { const d = lawClock().today; if (tourDay && tourDay <= d) tourDay = null; return tourDay || d; } // Vergangenes gilt nicht mehr

/* ---------- Wettervorhersage ---------- */
const WX = new Map();
const wxKey = (p) => p.c.map((v) => v.toFixed(2)).join() + ',' + Math.round(p.a / 100);
const listPoint = (c) => ({ c: c.map((v) => Math.round(v * 10) / 10), a: 2000 }); // gerundet, damit nicht jedes Verschieben neu lädt
const topPoint = (r) => highest(r);
const WX_VARS = ['snowfall', 'precipitation', 'temperature_2m', 'wind_speed_10m', 'wind_gusts_10m'];
async function loadWx(points) { // mehrere Orte in einer Abfrage
  const need = [...new Map(points.map((p) => [wxKey(p), p])).entries()].filter(([k]) => { const o = WX.get(k); return !o || (!o.busy && Date.now() - o.at > (o.d ? 3600000 : 60000)); });
  const wait = points.map((p) => WX.get(wxKey(p))?.busy).filter(Boolean);
  if (need.length) {
    const L = need.map(([, p]) => p), job = (async () => {
      let res = null;
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${L.map((p) => p.c[1].toFixed(2))}&longitude=${L.map((p) => p.c[0].toFixed(2))}&elevation=${L.map((p) => Math.round(p.a))}&hourly=${WX_VARS}&past_days=${OUT_BACK}&forecast_days=${OUT_DAYS + 2}&timezone=Europe%2FVienna`, get = () => fetch(url, { signal: AbortSignal.timeout(15000) });
        const x = await get().catch(() => new Promise((ok) => setTimeout(ok, 800)).then(get)); // kurzer Aussetzer: einmal wiederholen
        const j = x.ok ? await x.json() : null; res = Array.isArray(j) ? j : j ? [j] : null;
      } catch (e) { console.warn('Vorhersage', e); }
      need.forEach(([k], i) => { const h = res?.length === need.length ? res[i]?.hourly : null, ok = Array.isArray(h?.time) && WX_VARS.every((v) => Array.isArray(h[v]) && h[v].length === h.time.length); WX.set(k, { at: Date.now(), d: ok ? h : WX.get(k)?.d || null }); });
    })();
    for (const [k] of need) WX.set(k, { at: Date.now(), d: WX.get(k)?.d || null, busy: job });
    wait.push(job);
  }
  await Promise.all(wait);
}
const wxMemo = new WeakMap();
/* Zusammenfassung bis einschließlich zum Wunschtag. null, sobald eine Stunde fehlt: lieber keine Aussage als eine halbe. */
function wxSum(p, day) {
  const h = WX.get(wxKey(p))?.d; if (!h) return null;
  let m = wxMemo.get(h); if (!m) wxMemo.set(h, (m = new Map())); if (m.has(day)) return m.get(day);
  const a = h.time.indexOf(addDays(day, -OUT_BACK) + 'T00:00'), b = h.time.indexOf(day + 'T23:00'); let o = null;
  if (a >= 0 && b > a && WX_VARS.every((v) => h[v].slice(a, b + 1).every((x) => typeof x === 'number' && Number.isFinite(x)))) {
    o = { snow: 0, wind: 0, gust: 0, cold: false, rain: 0, warm: false }; let before = -99, on = -99, hot = 0; // wärmste Stunde an den zwei Tagen davor und am Tag selbst
    for (let i = a; i <= b; i++) {
      const T = h.temperature_2m[i], s = Math.max(h.snowfall[i], T <= 1 ? h.precipitation[i] * 0.7 : 0), last = h.time[i].slice(0, 10) === day; // in der Höhe fällt Schnee, auch wenn das Modell für die Gitterzelle Regen meldet
      o.snow += s; if (s > 0.2 && T <= -8) o.cold = true;
      o.wind = Math.max(o.wind, h.wind_speed_10m[i]); o.gust = Math.max(o.gust, h.wind_gusts_10m[i]);
      if (T > 1 && i > b - 48) o.rain += h.precipitation[i];
      if (last) { on = Math.max(on, T); if (T > 0) hot++; } else if (i >= b - 71) before = Math.max(before, T);
    }
    o.warm = hot >= 3 && on - before >= 4; o.snow = Math.round(o.snow);
  }
  m.set(day, o); return o;
}

/* ---------- Einschätzung ---------- */
/* Tendenz des Warndienstes für den Tag nach dem Bericht (safety.js liest sie mit den Lawinenproblemen) */
const trendAt = (l, day) => { const x = PROBS[l.day + l.reg?.s]?.trend?.[l.reg?.i]; return x && x.day <= day && dayDiff(x.day, day) <= 2 ? x.k : null; };
/* lv: stop | warn | calm | none | far, why: Begründungen */
function outState(pts, day, r = null, p = null) {
  const c = lawClock(), n = dayDiff(c.today, day), why = [];
  if (n > OUT_DAYS) return { lv: 'far', why };
  p ||= r ? topPoint(r) : listPoint(pts[0]);
  const next = c.evening ? lawAt(pts, c.tomorrow) : null, l = next?.lv ? next : lawAt(pts, c.today), ahead = dayDiff(l.day, day);
  const w = wxSum(p, day); let bad = false, warn = false;
  if (w) {
    const windy = w.wind >= WIND_BAD || w.gust >= GUST_BAD, big = w.snow >= (windy || w.cold ? SNOW_BAD : SNOW_MUCH), A = { n: w.snow, a: fmtN(Math.round(p.a / 50) * 50) };
    if (big) { bad = true; why.push(t('outSnow', A)); } else if (w.snow >= SNOW_SOME) { warn = true; why.push(t('outSome', A)); }
    if (windy) { warn = true; why.push(t('outWind', { n: Math.round(Math.max(w.wind, w.gust) / 5) * 5 })); }
    if (w.warm || w.rain >= 5) { warn = true; why.push(t('outWarm')); }
  }
  if (!l.lv || (l.part && l.lv < LAW_WARN)) { warn = true; why.push(t('outNoLaw')); }
  if (l.lv >= LAW_WARN) { // eine schlechte Schneedecke wird nicht über Nacht gut
    warn = true; why.push(t('outNow', { n: l.lv, d: fmtDay(l.day) }));
    if ((l.lv >= LAW_STOP && ahead <= 3) || (r && lawAdvice(l, r) === 'stop' && ahead <= 2)) bad = true;
  }
  if (trendAt(l, day) === 'increasing') { warn = true; why.push(t('outTrend')); }
  if (bad && r && onPiste(r)) bad = false, warn = true; // wie beim amtlichen Bericht: auf der offenen Piste warnen
  return { lv: bad ? 'stop' : !w ? 'none' : warn ? 'warn' : 'calm', why, w, l, n };
}
/* Lage an einem Tag, amtlich wenn es den Bericht schon gibt. adv wie lawAdvice, dazu „calm“ und „far“ aus der Einschätzung */
function dayState(pts, day, r = null, p = null) {
  const today = lawClock().today, l = day === today ? lawAt(pts) : lawAt(pts, day);
  if (day === today || l.lv) return { off: true, l, adv: lawAdvice(l, r) };
  const o = outState(pts, day, r, p); return { off: false, o, adv: o.lv };
}
/* Für die Liste reicht die Vorhersage der Gegend, in der Einzelansicht zählt die am höchsten Punkt */
function routeState(r, day = dayNow()) { const p = topPoint(r); return dayState(r.ll, day, r, WX.get(wxKey(p))?.d || !outList ? p : listPoint(outList)); }
let outList = null, outNow = null; // Mitte der Liste und was gerade gezeigt wird
async function outLoad(pts, r) {
  await loadLaw(); const l = lawAt(pts); if (l.lv && l.reg?.s) loadProbs(l.day, l.reg.s);
  await loadWx([r ? topPoint(r) : listPoint(pts[0])]);
}

/* ---------- Anzeige ---------- */
function outBlock(pts, r = null) {
  if (!r) outList = pts[0];
  const me = (outNow = { pts, r }); outLoad(pts, r).then(() => { if (outNow === me) drawOut(true); });
  return `<div id="outBox">${(outHtmlOld = outHtml(me))}</div>`;
}
let outHtmlOld = ''; // was zuletzt gezeichnet wurde
function outHtml({ pts, r }) {
  const today = lawClock().today, day = dayNow(), wxp = r ? topPoint(r) : listPoint(pts[0]), busy = !!WX.get(wxKey(wxp))?.busy && !WX.get(wxKey(wxp)).d;
  const chip = (d) => {
    const s = dayState(pts, d, r, wxp), wait = !s.off && s.adv === 'none' && busy, lv = s.off ? (s.adv === 'none' ? 0 : s.l.lv) : null;
    const sign = s.off ? `<i class="lv" style="background:${LAW_COL[lv]};color:${lv === 0 || lv >= 4 ? '#fff' : '#111'}">${lv || '?'}</i>` : `<i class="est">${wait ? '…' : { stop: '⛔', warn: '⚠️', calm: '–', none: '?', far: '?' }[s.adv]}</i>`;
    const say = s.off ? (lv ? t('lawTitle', { n: lv, w: t('lawName' + lv) }) : t('lawNone')) : t('outHead_' + s.adv);
    return `<button data-day="${d}" aria-pressed="${d === day}" aria-label="${esc(fmtDay(d) + ': ' + say)}">${esc(fmtDay(d))}${sign}</button>`;
  };
  const s = dayState(pts, day, r, wxp), far = dayDiff(today, day) > OUT_DAYS;
  const card = s.off ? lawSlot(r ? 'lawRoute' : 'lawList', pts, { route: r || undefined, day: day === today ? undefined : day }) : outCard(s.o, day, busy);
  return `<div class="q"><b>${t('outWhen')}</b><div class="days">${Array.from({ length: OUT_DAYS + 1 }, (_, i) => chip(addDays(today, i))).join('')}
    <label class="${far ? 'on' : ''}">${far ? esc(fmtDay(day)) : t('outOther')}<input type="date" id="outDate" min="${today}" max="${addDays(today, 365)}" value="${day}"></label></div></div>
    ${card}${altHtml(pts, r, day, s)}${r && !r.plan && ROUTES.has(r.id) ? markBtn(r, day) : ''}`;
}
function outCard(o, day, busy) {
  if (o.lv === 'none' && busy) return `<div class="law out"><p>${t('outLoading')}</p></div>`;
  const text = o.lv === 'far' ? t('outFar', { d: fmtDay(addDays(day, -OUT_DAYS)) }) : o.lv === 'calm' ? t('outCalm') : o.lv === 'none' ? t('outNone') : '';
  return `<div class="law out ${o.lv === 'far' ? 'none' : o.lv}" role="${o.lv === 'stop' ? 'alert' : 'note'}"><div class="lawh"><span class="lawn est">${{ stop: '⛔', warn: '⚠️', calm: '–' }[o.lv] || '?'}</span><span><b>${esc(fmtDay(day))}: ${t('outHead_' + o.lv)}</b><span class="small">${t('outKind')}</span></span></div>
    ${o.why.length ? `<ul>${o.why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${text ? `<p>${text}</p>` : ''}
    ${o.n >= 4 && o.lv !== 'none' ? `<p class="small">${t('outUnsure')}</p>` : ''}<p class="small">${t('outNote')}${o.w ? ` · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>` : ''}</p></div>`;
}
function drawOut(tags) {
  const el = $('outBox'); if (!el || !outNow) return;
  if (el.contains(document.activeElement) && document.activeElement.id === 'outDate') return; // Datumswahl nicht unterbrechen
  const h = outHtml(outNow); if (h !== outHtmlOld) {
    const x = el.querySelector('.days')?.scrollLeft || 0, f = document.activeElement?.dataset?.day; el.innerHTML = outHtmlOld = h;
    el.querySelector('.days').scrollLeft = x; if (f) el.querySelector(`[data-day="${f}"]`)?.focus({ preventScroll: true });
  }
  if (tags) redrawTags();
}
function setTourDay(d) {
  const today = lawClock().today; tourDay = d && d > today ? d : null;
  drawOut(true); if (lastList.length && !selected) terrList(lastList.slice(0, 60));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('#outBox [data-day],#outBox [data-alt],#outBox #altGo,#outBox #markGo,[data-mark]'); if (!b) return;
  if (b.dataset.day) return setTourDay(b.dataset.day);
  if (b.dataset.alt) { focus = null; if (ROUTES.has(b.dataset.alt)) openRoute(b.dataset.alt); return; }
  if (b.id === 'altGo') { altFind(outNow.pts, outNow.r, dayNow()); return drawOut(); }
  if (b.id === 'markGo') return toggleMark(outNow.r, dayNow());
  if (b.dataset.mark) openMark(marks().find((m) => m.id === b.dataset.mark));
});
document.addEventListener('change', (e) => { if (e.target.id === 'outDate' && /^\d{4}-\d\d-\d\d$/.test(e.target.value)) { const v = e.target.value; e.target.blur(); setTourDay(v); } });

/* ---------- Alternativen ---------- */
const ALTS = new Map();
/* Mit jedem neuen Lawinenbericht wird neu gesucht */
const altKey = (pts, r, day) => [day, area, levelOf(), r ? r.id : listPoint(pts[0]).c.join(), Object.values(lawDays).map((x) => x.at).join()].join('|');
const altWant = (s) => s.adv === 'stop' || (s.off && s.adv !== 'none' && s.l.lv >= LAW_WARN); // dann von selbst suchen
function altHtml(pts, r, day, s) {
  if (s.adv === 'far' || s.adv === 'info' || s.adv === 'calm' || (s.adv === 'none' && (!s.off || !lawRegions))) return '';
  const k = altKey(pts, r, day), a = ALTS.get(k);
  if (!a && altWant(s)) { altFind(pts, r, day); return altHtml(pts, r, day, s); }
  if (!a) return `<button class="btn alt wide" id="altGo">${t('altGo')}</button>`;
  const head = `<h3>${t('altHead', { d: esc(fmtDay(day)) })}</h3>`;
  if (a.busy) return `<div class="alts">${head}<p class="mut">${t('altBusy')}</p></div>`;
  if (!a.list.length) return `<div class="alts">${head}<p>${t(a.blind ? 'altBlind' : 'altNone', { d: ALT_KM })}</p>${a.blind ? `<button class="btn alt wide" id="altGo">${t('retry')}</button>` : ''}</div>`;
  return `<div class="alts">${head}<div class="list">${a.list.map(({ r: x, reg, d, s: z }) => `<button class="ritem" data-alt="${x.id}">${gradeBadge(x)}<span class="txt"><b>${esc(title(x))}</b><span class="meta">${sizeOf(x)} · ${fmtDur(totalH(x) * 3600000)}</span><span class="meta">${esc(reg)} · ${t('away', { d: fmtDist(d) })}</span><span class="tag">${z.off ? t('altOff', { n: z.l.lv }) : t('altCalm', { n: z.o.w.snow })}</span></span></button>`).join('')}</div><p class="hint">${t('altNote')}</p></div>`;
}
async function altFind(pts, r, day) {
  const k = altKey(pts, r, day), a0 = area, o = { busy: true, list: [] }; ALTS.set(k, o);
  try { Object.assign(o, await altSearch(pts, r, day)); } catch (e) { console.error(e); o.blind = true; }
  o.busy = false; if (area === a0) drawOut();
}
async function altSearch(pts, r, day) {
  const a = area, from = pts[0], today = lawClock().today;
  startPlaces(); if (a === 'skitour') await loadTourIndex(); else await placesReady;
  await loadLaw(); if (!PLACES || !lawRegions) return { list: [], blind: true };
  /* Tourenstarts im Umkreis nach Warnregion sammeln, ohne die eigene Gegend */
  const own = new Set(lawAt(pts).all), R0 = new Map(), cell = new Map();
  for (const row of PLACES.routes) {
    if (!AREAS[a].kinds.includes(row[1])) continue; const c = [row[2], row[3]];
    if (Math.abs(c[1] - from[1]) > 1.2 || Math.abs(c[0] - from[0]) > 1.8) continue; const d = hav(from, c); if (d > ALT_KM * 1000) continue;
    const q = c.map((v) => Math.round(v / 0.03)), key = q.join(); if (!cell.has(key)) { const l = lawRegionsAt(c); cell.set(key, (l.find((x) => x.inside) || l[0])?.r || null); }
    const reg = cell.get(key); if (!reg || own.has(reg.i)) continue;
    const g = R0.get(reg.i) || R0.set(reg.i, { reg, rows: [], d: 1e9 }).get(reg.i); g.rows.push({ id: row[4], key: row[5], c, d }); g.d = Math.min(g.d, d);
  }
  /* Vorauswahl je Region: nur Stufe 1 oder 2, bei späteren Tagen ohne Warnzeichen in der Vorhersage */
  const near = [...R0.values()].sort((x, y) => x.d - y.d), c0 = lawClock(), lastDay = (id) => (c0.evening && lawDays[c0.tomorrow]?.r[id] ? c0.tomorrow : today); let known = 0;
  let good = near.map((g) => {
    g.rows.sort((x, y) => x.d - y.d); g.p = listPoint(g.rows[Math.floor(g.rows.length / 2)].c);
    const now = lawDays[lastDay(g.reg.i)]?.r[g.reg.i]?.[0] || 0, on = day === today ? now && Math.max(now, lawDays[today]?.r[g.reg.i]?.[0] || 0) : lawDays[day]?.r[g.reg.i]?.[0] || 0;
    if (now) known++; g.lv = on || now; g.off = !!on || day === today; return g;
  }).filter((g) => g.lv && g.lv < LAW_WARN).slice(0, 16);
  const guess = good.filter((g) => !g.off);
  if (guess.length) { await loadWx(guess.map((g) => g.p)); good = good.filter((g) => { if (g.off) return true; g.w = wxSum(g.p, day); return g.w && g.w.snow < SNOW_SOME; }); }
  const blind = !known || (guess.length > 0 && guess.every((g) => !g.w));
  good.sort((x, y) => x.lv * 30000 + x.d + (x.w?.snow || 0) * 3000 - y.lv * 30000 - y.d - (y.w?.snow || 0) * 3000);
  const list = [];
  for (const g of good.slice(0, 7)) { if (list.length >= 3 || area !== a) break; const x = await altPick(g, r, day, a); if (x) list.push({ ...x, reg: lang === 'de' ? g.reg.n : g.reg.e || g.reg.n }); }
  return { list, blind: blind && !list.length };
}
async function altPick(g, r, day, a) { // beste Tour einer Region: passend zum Können, ähnlich lang, Lage an der ganzen Strecke geprüft
  const keys = [...new Set(g.rows.map((x) => x.key))].slice(0, 3), ids = new Map(g.rows.map((x) => [x.id, x.d])), L = levelOf(a), h0 = r ? totalH(r, a) : 4;
  await Promise.all(keys.map(loadChunk));
  let l = [...ids].map(([id, d]) => ({ r: ROUTES.get(id), d })).filter((x) => x.r && canSuggest(x.r) && !x.r.noAlt && x.r.grade <= L && x.r.len > 1000 && !hutStart(x.r)).map((x) => ({ ...x, h: totalH(x.r, a) }));
  l = onePerGroup(l.sort((x, y) => Math.abs(x.h - h0) - Math.abs(y.h - h0))).slice(0, 6); if (!l.length) return null;
  await Promise.race([Promise.all(l.map((x) => terrainOf(x.r))), new Promise((ok) => setTimeout(ok, 8000))]);
  l = l.filter((x) => onPiste(x.r) || (x.r.terr !== undefined && (L > 1 || steepOf(x.r) < LAW_STEEP))); // Steilheit muss bekannt sein
  if (!g.off && l.length) { await loadWx(l.map((x) => topPoint(x.r))); const s = lawAt(l[0].r.ll); if (s.reg?.s) { loadProbs(s.day, s.reg.s); await PROBS[s.day + s.reg.s]?.job; } }
  for (const x of l) { const s = dayState(x.r.ll, day, x.r); if (s.adv === 'info' || s.adv === 'calm') return { r: x.r, d: x.d, s }; }
  return null;
}

/* ---------- Vorgemerkte Touren ---------- */
const marks = () => { const l = store.get('sr.marks', []), d = lawClock().today; return Array.isArray(l) ? l.filter((m) => m && m.id && okSpot(m.c) && AREAS[m.a] && /^\d{4}-\d\d-\d\d$/.test(m.day) && m.day >= d).sort((x, y) => (x.day < y.day ? -1 : 1)) : []; };
const isMarked = (r, day) => marks().some((m) => m.id === r.id && m.day === day);
const markBtn = (r, day) => `<button class="btn alt wide" id="markGo" aria-pressed="${isMarked(r, day)}">${isMarked(r, day) ? '✓ ' + t('markOn', { d: esc(fmtDay(day)) }) : '📌 ' + t('markGo', { d: esc(fmtDay(day)) })}</button>`;
function toggleMark(r, day) {
  const l = marks(), on = l.some((m) => m.id === r.id && m.day === day), rest = l.filter((m) => m.id !== r.id);
  const ok = store.set('sr.marks', on ? rest : [...rest, { id: r.id, a: area, c: r.ll[0], n: title(r), day }]); drawOut(); toast(t(!ok ? 'storeFull' : on ? 'markOff' : 'markInfo'), 6000);
}
const marksHtml = () => { const l = marks().filter((m) => m.a === area); return l.length && dayOn() ? `<h3>${t('markHead')}</h3><div class="list">${l.map((m) => `<button class="ritem" data-mark="${esc(m.id)}"><span class="txt"><b>${esc(m.n)}</b><span class="meta">📌 ${esc(fmtDay(m.day))}</span></span></button>`).join('')}</div>` : ''; };
const loadMark = async (m) => { await gridReady; if (area !== m.a) return null; await loadBox(m.c[0] - 0.05, m.c[1] - 0.05, m.c[0] + 0.05, m.c[1] + 0.05); return ROUTES.get(m.id) || null; };
async function openMark(m) {
  if (!m) return; if (area !== m.a) { setArea(m.a); refreshRoutes(); }
  toast(t('shareLoading')); const r = await loadMark(m); hideToast(); if (!r) return toast(t('notLoaded'));
  tourDay = m.day; focus = null; if (tabNow !== 'map') showTab('map'); openRoute(r.id);
}
/* Beim Öffnen der App jede vorgemerkte Tour neu prüfen. Bei geschlossener App bräuchte es dafür einen Server. */
async function checkMarks() {
  const seen = store.get('sr.markSeen', {}) || {}, today = lawClock().today;
  for (const m of marks()) {
    if (!isMine(m.a) || seen[m.id] === today) continue; if (area !== m.a) continue;
    const r = await loadMark(m); if (!r) continue;
    await Promise.all([outLoad(r.ll, r), Promise.race([terrainOf(r), new Promise((ok) => setTimeout(ok, 8000))])]);
    if (rec || !$('dlg').hidden || dayState(r.ll, m.day, r).adv !== 'stop') continue;
    store.set('sr.markSeen', { [m.id]: today, ...Object.fromEntries(Object.entries(seen).filter(([, d]) => d === today)) });
    openDialog(`<h2>⛔ ${t('markStop', { d: esc(fmtDay(m.day)) })}</h2><p><b>${esc(m.n)}</b></p><p>${t('markStopText')}</p><button class="btn wide" id="markShow">${t('markShow')}</button><button class="btn alt wide" id="dCancel">${t('close')}</button>`);
    $('markShow').onclick = () => { closeDialog(); openMark(m); }; $('dCancel').onclick = closeDialog; return;
  }
}
/* Aus der Nachfrage beim Start: zurück zur Karte, wo die Alternativen für heute stehen */
function altFromGate(r) { tourDay = null; showTab('map'); selected = r; setSel(r); setSheet(2); renderDetail(); $('outBox')?.scrollIntoView({ block: 'start' }); }
