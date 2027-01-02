'use strict';
/* Sicherheit: Lawinenlage der amtlichen Warndienste, Warnungen und Meldungen von unterwegs.
   Grundsatz: Fehlt der Bericht oder ist er alt, sagt die App das deutlich. Sie zeigt nie an, dass es sicher ist. */

/* ---------- Lawinenlage ---------- */
const LAW_WARN = 3, LAW_STOP = 4; // ab hier deutlich warnen, ab hier immer abraten
const LAW_STEEP = 30;             // bei Stufe 3 abraten, wenn die Tour so steile Stellen hat (Grad)
const LAW_URL = 'https://static.avalanche.report/eaws_bulletins/{d}/{d}.ratings.json'; // Stufen aller europäischen Warndienste
const LAW_COL = ['#64748b', '#ccff66', '#ffff00', '#ff9900', '#ff0000', '#7f1d1d'];    // amtliche Farben, 5 ist dort rot-schwarz
const LAW_EVERY = 30 * 60000;
let lawRegions = null, lawDays = {}, lawBusy = null, lawTried = 0, lawFailed = false;
const lawSlots = {};

/* Berichte gelten von 17 Uhr bis 17 Uhr und heißen nach dem Tag, an dem sie enden. */
function lawClock(now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`;
  return { today, tomorrow: new Date(Date.parse(today + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10), evening: +p.hour >= 17 };
}
const loadLawRegions = () => (lawRegions ? Promise.resolve() : getJSON('data/lawine-regionen-2.json').then((d) => {
  if (d) lawRegions = { services: d.services, list: d.regions.map((r) => ({ ...r, p: r.p.map((poly) => poly.map((a) => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / 1e4, y / 1e4]); } return o; })) })) };
}));
async function fetchLawDay(day) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(LAW_URL.split('{d}').join(day), { signal: ctl.signal, cache: 'no-cache' });
    if (!r.ok) return false;
    const m = (await r.json()).maxDangerRatings, out = {};
    for (const [k, v] of Object.entries(m)) {
      const [id, ...sfx] = k.split(':'); if (!(v >= 1 && v <= 5)) continue; // 0 heißt: keine Angabe
      const o = out[id] ||= [0, 0, 0, 0, 0]; // höchste, oben, unten, vormittags, nachmittags
      o[0] = Math.max(o[0], v);
      if (sfx.length === 1) { const i = { high: 1, low: 2, am: 3, pm: 4 }[sfx[0]]; if (i) o[i] = v; }
    }
    if (!Object.keys(out).length) return false;
    lawDays[day] = { r: out, at: Date.now() }; return true;
  } catch { return false; } finally { clearTimeout(tm); }
}
function loadLaw(force) {
  const c = lawClock();
  for (const d of Object.keys(lawDays)) if (d < c.today) delete lawDays[d];
  const fresh = (d) => lawDays[d] && Date.now() - lawDays[d].at < LAW_EVERY;
  if (lawBusy) return lawBusy;
  if (!force && (Date.now() - lawTried < 60000 || (lawRegions && fresh(c.today) && (!c.evening || fresh(c.tomorrow))))) return Promise.resolve();
  lawTried = Date.now();
  return (lawBusy = Promise.all([loadLawRegions(), fetchLawDay(c.today), c.evening ? fetchLawDay(c.tomorrow) : null]).then(([, ok]) => {
    lawFailed = !ok; store.set('sr.law', lawDays);
  }).finally(() => { lawBusy = null; drawLawSlots(); }));
}

/* Regionen an einem Punkt. An Grenzen zählen auch Nachbarn bis 300 m, die Umrisse sind vereinfacht. */
function lawRegionsAt(p) {
  const out = [];
  for (const r of lawRegions?.list || []) {
    if (p[0] < r.b[0] - 0.005 || p[0] > r.b[2] + 0.005 || p[1] < r.b[1] - 0.004 || p[1] > r.b[3] + 0.004) continue;
    let inside = false, near = false;
    for (const poly of r.p) {
      let hit = false;
      for (const ring of poly) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[i], b = ring[j];
          if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
        }
        if (!near && nearestOnLine(p, ring).d < 300) near = true;
      }
      if (hit) inside = true;
    }
    if (inside || near) out.push({ r, inside });
  }
  return out;
}
const lawMemo = new WeakMap(); // Regionen einer Strecke ändern sich nicht
function lawFound(pts) {
  const m = lawRegions && lawMemo.get(pts); if (m) return m;
  const found = new Map(); let hole = !lawRegions;
  const step = Math.max(1, Math.floor(pts.length / 60));
  pts.forEach((p, i) => {
    if (i % step && i !== pts.length - 1) return;
    const l = lawRegionsAt(p); if (!l.length) hole = true;
    for (const x of l) found.set(x.r.i, { r: x.r, inside: x.inside || found.get(x.r.i)?.inside });
  });
  const out = { found, hole }; if (lawRegions) lawMemo.set(pts, out); return out;
}
/* Höchste Stufe entlang der Punkte. lv 0 heißt: kein aktueller Bericht. part: für ein Stück der Strecke fehlt die Angabe. */
function lawAt(pts, only) { // only: nur dieser Tag, sonst heute und ab 17 Uhr auch morgen
  const c = lawClock(), { found, hole } = lawFound(pts);
  const day = (d) => {
    const D = lawDays[d], o = { day: d, lv: 0, at: D?.at || 0, part: hole, ids: [] }; let top = null;
    for (const { r, inside } of found.values()) {
      const v = D?.r?.[r.i]; if (!v) { if (inside) o.part = true; continue; }
      if (!top || v[0] > top[0]) { top = v; o.reg = r; }
    }
    if (top) { o.lv = top[0]; o.high = top[1]; o.low = top[2]; o.am = top[3]; o.pm = top[4]; }
    return o;
  };
  if (only) { const o = day(only); return { ...o, today: o.lv, next: null, reg: o.reg || [...found.values()].find((x) => x.inside)?.r || null, regions: found.size, all: [...found.keys()], old: !!o.lv && Date.now() - o.at > 3 * 3600000 }; }
  const today = day(c.today), next = c.evening ? day(c.tomorrow) : null, main = next && next.lv > today.lv ? next : today;
  const home = [...found.values()].find((x) => x.inside)?.r || [...found.values()][0]?.r || null;
  return { ...main, today: today.lv, next: next ? next.lv : null, part: main.part || !!(next?.lv && next.part), reg: main.reg || home, regions: found.size, all: [...found.keys()], old: !!main.lv && Date.now() - main.at > 3 * 3600000 };
}
/* Ungesicherte Abfahrten im Skigebiet: Skirouten und Freeride, egal wie schwer. Sehr schwere Pisten (Grad 4) nur, wenn sie nicht als offen gemeldet sind. */
const offPiste = (r) => r?.kind === 'p' && (!!r.free || r.osm === 'freeride' || r.osm === 'extreme' || /skiroute|itin[eé]ra/i.test(r.name || '') || (r.grade === 4 && openSt('run', r.id) !== 'open'));
const lawKind = (a = area, r = null) => (r?.kind === 's' || r?.kind === 'n' || a === 'skitour' || a === 'schneeschuh' || (a === 'ski' && offPiste(r)) ? 'full' : a === 'wandern' || a === 'trail' ? 'high' : null);
/* mix: Meter Gelände, blau, rot, schwarz, Skiroute oder Freeride (nicht gesichert), von Hand ergänzt. */
/* Aufstieg praktisch ganz auf der Piste: gesicherter Bereich, solange sie geöffnet ist. Bei Stufe 5 gilt das nicht mehr. */
const onPiste = (r) => !!(r?.piste && !r.hand && r.mix && r.mix[0] + r.mix[4] + (r.mix[5] || 0) <= 0.05 * r.mix.reduce((a, b) => a + b, 0));
const steepOf = (r) => Math.max(r?.steep || 0, r?.terr || 0); // Spur und Gelände ringsum
function lawAdvice(l, r) {
  if (!l.lv || (l.part && l.lv < LAW_WARN)) return 'none'; // teils unbekannt ist nicht „gering“
  if (onPiste(r)) return l.lv >= 5 ? 'stop' : l.lv >= LAW_WARN ? 'warn' : 'info';
  return l.lv >= LAW_STOP || (l.lv >= LAW_WARN && steepOf(r) >= LAW_STEEP) ? 'stop' : l.lv >= LAW_WARN ? 'warn' : 'info';
}
const onFoot = (a = area) => a === 'trail' || a === 'wandern' || a === 'schneeschuh'; // andere Ausweichziele als Pisten
function lawText(l, r) {
  const adv = lawAdvice(l, r), s = lawBase(l, r); if (!r || adv === 'none' || adv === 'stop' || onPiste(r) || (r.kind !== 's' && r.kind !== 'n')) return s;
  if (r.terr === undefined) return l.lv >= LAW_WARN ? s + ' ' + t('terrUnk') : s;
  return r.terr >= LAW_STEEP && r.terr > r.steep ? s + ' ' + t('lawTerr', { s: r.terr }) : s;
}
function lawBase(l, r) {
  const adv = lawAdvice(l, r), foot = onFoot() ? 'Foot' : '';
  if (adv === 'none') return t('lawNoneText');
  if (onPiste(r) && adv === 'warn') return t('lawPiste');
  if (l.lv >= LAW_STOP) return t('lawStop' + foot);
  if (adv === 'stop') return t('law3' + foot) + ' ' + (r.terr > r.steep ? t('lawTerr', { s: r.terr }) : t('lawSteep', { s: r.steep }));
  return t(l.lv === 3 ? 'law3' + foot : 'law' + l.lv);
}
/* Zu Fuß auf Wegen („high“) erst ab Stufe 3 zeigen. Fehlt der Bericht im Winter, wird das gesagt; ganz unten im Tal nicht. */
function lawQuiet(l, r) {
  if (l.lv >= LAW_WARN) return false;
  if (l.lv && !l.part) return true;
  const m = new Date().getMonth(), cold = m < 5 || m > 9;
  return !cold || !(l.regions || r?.top >= 1000);
}

/* ---------- Steilheit des Geländes ---------- */
/* Die Spur einer Tour ist flacher als der Hang, den sie quert. Deshalb zählt auch die Hangneigungskarte (z11, etwa 50 m) entlang der Strecke. */
const SLOPE_CLS = [[245, 220, 0, 30], [255, 140, 0, 35], [230, 30, 30, 40], [150, 40, 170, 45]], SLOPE_T = {};
function slopeTile(x, y) {
  return (SLOPE_T[x + '/' + y] ||= getPack(`${x >> 3}_${y >> 3}`).then(async (p) => {
    if (!p) throw new Error('slope'); const e = p.idx[`s/11/${x}/${y}`], out = new Uint8Array(65536); if (!e) return out; // Kachel ohne steile Stellen
    const bm = await createImageBitmap(new Blob([new Uint8Array(p.buf, p.base + e[0], e[1])])), cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); const d = g.getImageData(0, 0, 256, 256).data;
    for (let i = 0; i < 65536; i++) { if (d[i * 4 + 3] < 60) continue; let b = 1e9; for (const [r, gr, bl, s] of SLOPE_CLS) { const q = (d[i * 4] - r) ** 2 + (d[i * 4 + 1] - gr) ** 2 + (d[i * 4 + 2] - bl) ** 2; if (q < b) { b = q; out[i] = s; } } }
    return out;
  }).catch(() => { delete SLOPE_T[x + '/' + y]; return null; }));
}
async function terrainOf(r) { // höchste Klasse, die auf mindestens 100 m der Strecke vorkommt; undefined: Karte nicht geladen
  if (r.terr !== undefined || (r.kind !== 's' && r.kind !== 'n') || onPiste(r)) return r.terr;
  const N = 2048 * 256, n = { 30: 0, 35: 0, 40: 0, 45: 0 }, P = [];
  for (let i = 1; i < r.ll.length; i++) { const a = r.ll[i - 1], b = r.ll[i], k = Math.max(1, Math.ceil(hav(a, b) / 50)); for (let j = 0; j < k; j++) P.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); }
  const px = P.map(([lon, lat]) => [Math.floor((lon + 180) / 360 * N), Math.floor((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * N)]);
  const T = new Map(); await Promise.all([...new Set(px.map(([x, y]) => (x >> 8) + '/' + (y >> 8)))].map(async (k) => T.set(k, await slopeTile(...k.split('/').map(Number)))));
  if ([...T.values()].some((v) => !v)) return undefined;
  for (const [x, y] of px) { const s = T.get((x >> 8) + '/' + (y >> 8))[(y & 255) * 256 + (x & 255)]; for (const k of [30, 35, 40, 45]) if (s >= k) n[k]++; }
  return (r.terr = [45, 40, 35, 30].find((k) => n[k] >= 2) || 0);
}
/* Ab Stufe 3 entscheidet das Gelände ringsum, ob abgeraten wird. Solange die Karte dafür fehlt, sagt die App das und zeigt kein Grün. */
const terrOpen = (r) => (r?.kind === 's' || r?.kind === 'n') && r.terr === undefined && !onPiste(r) && !!lawRegions && lawAt(r.ll).lv >= LAW_WARN; // auch für spätere Tage zählt der letzte Bericht
async function terrList(list) {
  if (lawKind() !== 'full') return; await loadLaw();
  const L = list.filter(terrOpen); if (!L.length) return;
  await Promise.all(L.map(terrainOf)); drawLawSlots();
}
/* Bei Stufe 3 oder höher steht an der Tour selbst, dass abgeraten wird */
const lawStopped = (r) => lawKind(area, r) === 'full' && !!lawRegions && (dayOn() ? routeState(r).adv : lawAdvice(lawAt(r.ll), r)) === 'stop'; // Skitour: am gewählten Tag (outlook.js)
const lawLink = (reg) => { const u = lawRegions?.services[reg?.s]?.u || {}; return u[lang] || (lang === 'de' ? u.de : u.en) || u.en || Object.values(u)[0] || 'https://www.avalanches.org'; };
const clockTime = (ms) => new Date(ms).toLocaleTimeString(LOCALES[li()], { hour: '2-digit', minute: '2-digit' });

const lawHead = (l, adv) => (!l.lv ? t('lawNone') : adv === 'none' ? t('lawAtLeast', { n: l.lv }) : t('lawTitle', { n: l.lv, w: t('lawName' + l.lv) }));
const lawWhen = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? clockTime(ms) : hzAge(ms)); // Abruf von gestern mit Datum
function lawCard(pts, o = {}) {
  if (lawBusy && !Object.keys(lawDays).length) return `<div class="law"><p>${t('lawLoading')}</p></div>`;
  const l = lawAt(pts, o.day), adv = lawAdvice(l, o.route);
  if (o.onlyHigh && lawQuiet(l, o.route)) return '';
  const reg = l.reg, name = reg ? (lang === 'de' ? reg.n : reg.e || reg.n) : '', svc = lawRegions?.services[reg?.s]?.n;
  const lines = [];
  if (l.lv) {
    if (l.high && l.low && l.high !== l.low) lines.push(t('lawAlt', { a: l.high, b: l.low }));
    if (l.am && l.pm && l.pm > l.am) lines.push(t('lawPm', { a: l.am, b: l.pm }));
    if (l.next !== null) lines.push(l.next ? t('lawNext', { a: l.today || '–', b: l.next }) : t('lawNextMissing'));
    if (l.part) lines.push(t('lawPart'));
  }
  const col = adv === 'none' ? 0 : l.lv;
  return `<div class="law ${adv}" role="${adv === 'stop' ? 'alert' : 'note'}">
    <div class="lawh"><span class="lawn" style="background:${LAW_COL[col]};color:${col === 0 || col >= 4 ? '#fff' : '#111'}">${col || '?'}</span><span><b>${o.day ? esc(fmtDay(o.day)) + ': ' : ''}${lawHead(l, adv)}</b>${name ? `<span class="small">${esc(name)}</span>` : ''}</span></div>
    ${adv === 'stop' ? `<p><b>${t('lawDont')}</b></p>` : ''}<p>${lawText(l, o.route)}</p>
    ${probHtml(l)}
    ${lines.length ? `<p class="small">${lines.map(esc).join('<br>')}</p>` : ''}
    <p class="small"><a href="${esc(lawLink(reg))}" target="_blank" rel="noopener">${t('lawRead')}</a>${l.lv ? ` · ${t('lawSource', { s: esc(svc || 'EAWS'), t: lawWhen(l.at) })}` : ''}${l.lv && (l.old || lawFailed) ? `<br><b>${t('lawOld')}</b>` : ''}</p></div>`;
}
/* Platzhalter, der sich nach dem Laden selbst füllt */
function lawSlot(id, pts, o = {}) {
  lawSlots[id] = { pts, o }; loadLaw();
  return `<div id="${id}" class="lawslot">${lawCard(pts, o)}</div>`;
}
/* Lawinenprobleme mit Höhe und Hangrichtung aus dem ausführlichen Bericht. Nur zur Erklärung: sie ändern keine Warnung und keine Farbe. */
const PROB_URL = 'https://static.avalanche.report/eaws_bulletins/{d}/{d}-{s}.json', PROBS = {}, PROB_ASP = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const PROB_KIND = ['new_snow', 'wind_slab', 'persistent_weak_layers', 'wet_snow', 'gliding_snow'];
function loadProbs(day, svc) {
  const k = day + svc, o = PROBS[k]; if (o && (o.busy || o.m || Date.now() - o.at < 5 * 60000) && !(o.m && Date.now() - o.at > 3 * 3600000)) return;
  const n = (PROBS[k] = { at: Date.now(), busy: true, m: o?.m || null, trend: o?.trend || {} }), ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
  n.job = fetch(PROB_URL.split('{d}').join(day).replace('{s}', svc), { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!Array.isArray(d?.bulletins)) return; const m = {}, trend = {}, lim = (v) => (v === 'treeline' ? v : +v > 0 && +v < 5000 ? +v : null);
    for (const b of d.bulletins) {
      const list = (b.avalancheProblems || []).filter((p) => PROB_KIND.includes(p.problemType)).slice(0, 5).map((p) => ({ k: p.problemType, a: PROB_ASP.filter((x) => p.aspects?.includes(x)), lo: lim(p.elevation?.lowerBound), hi: lim(p.elevation?.upperBound) }));
      const T = [b.tendency].flat().find((x) => x?.tendencyType && x.validTime?.endTime), end = T ? Date.parse(T.validTime.endTime) - 1000 : NaN;
      for (const g of b.regions || []) { m[g.regionID] = list; if (Number.isFinite(end)) trend[g.regionID] = { k: T.tendencyType, day: lawClock(end).today }; }
    }
    n.m = m; n.trend = trend;
  }).catch(() => {}).finally(() => { clearTimeout(tm); n.busy = false; drawLawSlots(); });
}
function probHtml(l) {
  if (!l.lv || !l.reg?.s || !l.day) return ''; loadProbs(l.day, l.reg.s);
  const list = PROBS[l.day + l.reg.s]?.m?.[l.reg.i]; if (!list?.length) return '';
  const names = t('aspects').split(' '), alt = (v, k) => (v === 'treeline' ? t(k + 'Tree') : v ? t(k, { e: fmtN(v) }) : '');
  return `<div class="small"><b>${t('probTitle')}</b>${list.map((p) => `<br>${t('prob_' + p.k)}: ${[alt(p.lo, 'probLo'), alt(p.hi, 'probHi'), p.a.length === 8 ? t('probAll') : p.a.length ? t('probAsp', { a: p.a.map((x) => names[PROB_ASP.indexOf(x)]).join(', ') }) : ''].filter(Boolean).join(', ') || t('probOpen')}`).join('')}</div>`;
}
function drawLawSlots() { for (const [id, s] of Object.entries(lawSlots)) { const el = $(id); if (el) el.innerHTML = lawCard(s.pts, s.o); else delete lawSlots[id]; }
  drawOut(); redrawTags(); }
function redrawTags() { document.querySelectorAll('[data-fit]').forEach((el) => { const r = ROUTES.get(el.dataset.fit); if (r) el.outerHTML = fitTag(r); }); }
function lawForRoute(r) {
  const k = lawKind(area, r); if (k === 'full' && r.terr === undefined) terrainOf(r).then((s) => { if (s === undefined) return; const el = $('steepV'); if (el && selected && selected.id === r.id) { selected.terr = s; el.textContent = steepText(selected); } drawLawSlots(); });
  return k && dayOn() ? outBlock(r.ll, r) : k ? lawSlot('lawRoute', r.ll, { route: r, onlyHigh: k === 'high' }) : ''; }
/* „24°“ für die Spur, „ab 35°“ wenn das Gelände steiler ist */
const steepText = (r) => (r.steep > 50 ? '> 50°' : r.terr > r.steep ? t('steepFrom', { s: r.terr }) : r.steep + '°'); // über 50° ist das Geländemodell zu grob für eine genaue Zahl
function lawForList(c) { const k = lawKind(); return k && dayOn() ? outBlock([c]) : k ? lawSlot('lawList', [c], { onlyHigh: k === 'high' }) : ''; }

/* Lawinenlage fürs PDF: mit Datum, weil das Blatt länger lebt als der Bericht */
function lawPdf(r) {
  const l = lawAt(r.ll), adv = lawAdvice(l, r), day = `${fmtDate(Date.now())}, ${clockTime(Date.now())}`;
  return [adv, [`${day}: ${lawHead(l, adv)}`, (adv === 'stop' ? t('lawDont') + ' ' : '') + lawText(l, r), ...(l.lv ? [t('lawFetched', { t: hzAge(l.at) }) + (l.old || lawFailed ? ' ' + t('lawOld') : '')] : []), ...(l.lv && l.part ? [t('lawPart')] : []), ...(tourDay && dayOn() && !routeState(r).off ? [`${fmtDay(dayNow())}: ${t('outHead_' + routeState(r).adv)}. ${t('outNote')}`] : []), t('planAval')]];
}

/* Vor dem Start einer Aufnahme: true, wenn es losgehen darf */
async function lawGate(r) {
  const k = lawKind(area, r); if (!k) return true;
  let pts = r?.ll; if (!pts) { const c = (await hzPosition()) || me; pts = c ? [c] : []; } // freie Aufnahme: erst den Ort holen. Ohne Ort ist die Lage unbekannt.
  await Promise.race([loadLaw(), new Promise((ok) => setTimeout(ok, 4000))]);
  if (r) await Promise.race([terrainOf(r), new Promise((ok) => setTimeout(ok, 3000))]);
  const l = lawAt(pts), adv = lawAdvice(l, r), old = l.lv && l.old;
  if ((adv === 'info' && !old) || (k === 'high' && (!pts.length || lawQuiet(l, r)))) return true;
  return new Promise((done) => {
    openDialog(`<h2>${t(adv === 'stop' ? 'lawGateStop' : adv === 'warn' ? (l.lv >= LAW_STOP ? 'lawGateHigh' : 'lawGateWarn') : adv === 'info' ? 'lawGateOld' : 'lawGateNone')}</h2>${lawCard(pts, { route: r })}
      <button class="btn wide" id="lawBack">${t('lawBack')}</button>${adv === 'stop' && r && dayOn() ? `<button class="btn alt wide" id="lawAlt">${t('altGo')}</button>` : ''}<button class="btn alt wide" id="lawGo">${t(l.lv && !l.part && !old ? 'lawGo' : 'lawGoNone')}</button>`);
    $('lawBack').onclick = () => { closeDialog(); done(false); };
    if ($('lawAlt')) $('lawAlt').onclick = () => { closeDialog(); done(false); altFromGate(r); };
    $('lawGo').onclick = () => { lawNote(l.lv, false, l); closeDialog(); done(true); };
  });
}

/* Warnen, sobald die Stufe am eigenen Ort steigt. Geht nur, solange die App läuft: bei geschlossener App bräuchte es einen Server. */
function lawNote(lv, tell, l) {
  const day = lawClock().today, s = store.get('sr.lawSeen', null), seen = s?.day === day && s.r && typeof s.r === 'object' ? s.r : {}; // je Region, damit eine andere Gegend neu warnt
  const at = l?.reg?.i || '-', before = seen[at] || 0;
  for (const i of [at, ...(tell ? [] : l?.all || [])]) seen[i] = Math.max(seen[i] || 0, lv);
  store.set('sr.lawSeen', { day, r: seen });
  if (!tell || lv < LAW_WARN || lv <= before) return;
  const msg = t('lawTitle', { n: lv, w: t('lawName' + lv) }) + (l?.reg ? ' · ' + (lang === 'de' ? l.reg.n : l.reg.e || l.reg.n) : ''), text = t((lv >= LAW_STOP ? 'lawStop' : 'law3') + (onFoot(rec?.area) ? 'Foot' : ''));
  const later = l?.next && l.next > l.today && l.next === lv ? t('lawNext', { a: l.today || '–', b: l.next }) + '. ' : ''; // abends kann der Bericht für morgen gemeint sein
  alarm('law', `${msg}. ${later}${text}`);
  if ('Notification' in window && Notification.permission === 'granted') nativeNote ? nativeNote(msg, text) : navigator.serviceWorker?.getRegistration().then((g) => g?.showNotification(msg, { body: text, icon: APP.icon, tag: 'lawine-' + APP.id, data: appUrl(APP) })).catch(() => {});
}
const okSpot = (c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]);
const watched = () => { const w = store.get('sr.lawWatch', null); return okSpot(w?.c) ? w : null; };
const regionName = (c) => { const l = lawRegionsAt(c), r = (l.find((x) => x.inside) || l[0])?.r; return r ? (lang === 'de' ? r.n : r.e || r.n) : null; };
const lawTouring = () => !!rec && !rec.sim && !!lawKind(rec.area, rec.route); // beim Pistenfahren zählt nur das beobachtete Gebiet
const lawPlace = () => (lawTouring() && rec.pts.at(-1)?.c) || watched()?.c || null;
async function lawCheck() {
  const c = lawPlace(), tour = lawTouring() && !!rec.pts.length; if (!c || rec?.sim) return;
  await loadLaw(); const l = lawAt([c]);
  if (l.lv) lawNote(l.lv, true, l);
  else if (tour && rec && !rec.lawBlind && !(lawKind(rec.area, rec.route) === 'high' && lawQuiet(l, rec.route))) { rec.lawBlind = true; alarm('law', `${t('lawNone')}. ${t('lawNoneText')}`); } // einmal je Aufnahme
}
function lawStep() { if (rec && !rec.sim && Date.now() - (rec.lawAt || 0) > 5 * 60000) { rec.lawAt = Date.now(); lawCheck(); } }
/* ---------- Alarm: bleibt stehen, bis er bestätigt ist ---------- */
/* iPhones vibrieren aus dem Browser nicht, deshalb zusätzlich ein Ton. Den erlaubt der Browser erst nach einem Tippen. */
let alarmCtx = null; const alarms = new Map();
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('#rStart,#dResume,#lawGo,#hzGo')) return;
  try { alarmCtx ||= new (window.AudioContext || window.webkitAudioContext)(); alarmCtx.resume().catch(() => {}); } catch {}
}, true);
function alarmBeep() {
  navigator.vibrate && navigator.vibrate([500, 200, 500, 200, 500]);
  if (alarmCtx?.state !== 'running') return;
  for (let i = 0; i < 3; i++) { const o = alarmCtx.createOscillator(), g = alarmCtx.createGain(), s = alarmCtx.currentTime + i * 0.45; o.frequency.value = 880; g.gain.setValueAtTime(0.5, s); g.gain.setValueAtTime(0, s + 0.28); o.connect(g).connect(alarmCtx.destination); o.start(s); o.stop(s + 0.3); }
}
function alarm(key, text) { // gleiche Art ersetzt sich selbst, verschiedene stehen untereinander
  alarms.delete(key); alarms.set(key, text); alarmBeep(); setTimeout(() => speak(text, true), 1500); // erst der Ton, dann die Stimme
 
  let el = $('alarm'); if (!el) { el = document.createElement('div'); el.id = 'alarm'; el.className = 'alarm'; el.setAttribute('role', 'alert'); document.body.append(el); }
  el.innerHTML = [...alarms.values()].reverse().map((s) => `<p>⚠ ${esc(s)}</p>`).join('') + `<button class="btn wide" id="alarmOk">${t('alarmOk')}</button>`;
  $('alarmOk').onclick = () => { alarms.clear(); el.remove(); };
}
async function lawWatch(place) {
  place = { ...place, name: regionName(place.c) || place.name };
  store.set('sr.lawWatch', place);
  let p = 'none'; if ('Notification' in window) { try { p = await Notification.requestPermission(); } catch {} }
  toast(t(p === 'granted' ? 'lawWatchOn' : 'lawWatchApp'), 6000); renderSafe(); lawCheck();
}

/* ---------- Meldungen von unterwegs ---------- */
const HZ_ACUTE = ['whumpf', 'freshav', 'cracks']; // Alarmzeichen für Lawinen
const HZ_SNOW = ['whumpf', 'freshav', 'cracks', 'drift'], HZ_PLACE = ['crevasse', 'avalanche', 'fall', 'rockfall', 'cornice', 'other'];
const HZ_WAY = ['closed', 'block', 'ice', 'bare', 'lift']; // auf Piste oder Weg
const HZ_SOFT = ['ice', 'bare', 'lift'];                  // alltäglich: kurzer Hinweis statt Alarm
const hzKeep = (k) => (HZ_SNOW.includes(k) ? 2 : k === 'lift' ? 0.25 : HZ_WAY.includes(k) ? 1 : 180) * 864e5; // so lange gilt eine Meldung, gleich in konto/datenbank.sql (sr_hz_keep)
const hazards = () => { const h = store.get('sr.hazards', []); return Array.isArray(h) ? h.filter((x) => x && okSpot(x.c) && x.at) : []; };
const saveHazards = (h) => { store.set('sr.hazards', h); drawHazards(); };
const hzAge = (at) => `${fmtDate(at)}, ${clockTime(at)}`;
const hzOld = (h) => Date.now() - (h.last || h.at) > hzKeep(h.k); // Schnee ändert sich schnell, Spalten und Steinschlag über die Saison
function drawHazards() { const s = map?.getSource('hz'); s && s.setData(fc(allHazards().map((h) => ({ type: 'Feature', properties: { key: hzKey(h), old: hzOld(h), soft: HZ_SOFT.includes(h.k) }, geometry: { type: 'Point', coordinates: h.c } })))); }
let hzAcc = 0; // Genauigkeit der letzten Abfrage in m
function hzPosition() { // aktuelle Position, notfalls frisch abgefragt
  const p = rec && !rec.sim ? rec.pts.at(-1) : null; if (p && Date.now() - p.t < 60000) { hzAcc = 0; return Promise.resolve(p.c); } // nur, wenn der Punkt frisch und echt ist
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  toast(t('locating'), 15000);
  return new Promise((ok) => navigator.geolocation.getCurrentPosition((p) => { hideToast(); hzAcc = p.coords.accuracy || 0; const q = [p.coords.longitude, p.coords.latitude]; if (mapReady) showMe(q); ok(q); }, () => { hideToast(); ok(null); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }));
}
async function reportHazard() {
  const c = await hzPosition(); if (!c) return toast(t('needPosition'));
  if (hzAcc > 200) return toast(t('hzVague', { d: fmtDist(hzAcc) }), 7000); // eine Meldung am falschen Hang schadet mehr, als sie nützt
  let k = null;
  const group = (h, list) => `<b>${t(h)}</b><div class="chips">${list.map((x) => `<button data-k="${x}" aria-pressed="false">${t('hz_' + x)}</button>`).join('')}</div>`;
  openDialog(`<h2>${t('reportHazard')}</h2><p class="hint">${t('hzHow')}</p>${hzAcc > 50 ? `<p class="warn">${t('hzRough', { d: fmtDist(hzAcc) })}</p>` : ''}<div class="stack">${(area === 'ski' ? [['hzWay', HZ_WAY], ['hzSnow', HZ_SNOW], ['hzSpot', HZ_PLACE]] : [['hzSnow', HZ_SNOW], ['hzSpot', HZ_PLACE], ['hzWay', HZ_WAY.filter((x) => x !== 'lift')]]).map((g) => group(...g)).join('')}
    <label class="f">${t('hzNote')}<input type="text" id="hzText" maxlength="140"></label></div>
    ${CLOUD_ON ? `<button class="btn wide" id="hzPub" disabled>${t('gmAll')}</button><p class="hint" id="hzPubHow">${t('gmAllHow')}</p><button class="btn alt wide" id="hzSave" disabled>${t('gmMine')}</button>` : `<button class="btn wide" id="hzSave" disabled>${t('hzSave')}</button>`}<button class="btn alt wide" id="dCancel">${t('cancel')}</button>`);
  $('dlgBody').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { k = b.dataset.k; $('dlgBody').querySelectorAll('[data-k]').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('hzSave').disabled = false; if ($('hzPub')) { const no = !pubKind(k) || acc > HZ_PUB_ACC; $('hzPub').disabled = no; $('hzPubHow').textContent = t(no ? 'gmAllNot' : 'gmAllHow'); } }));
  const acc = hzAcc, keep = (pub) => {
    const h = { k, c: c.map((v) => +v.toFixed(5)), at: Date.now(), n: $('hzText').value.trim() || undefined, ...(pub && { pub: 1 }) }; saveHazards([...hazards(), h]); if (rec) (rec.hzOn ||= {})[h.at] = 1; lawRefreshSafe(); return h; // vor der eigenen Meldung nicht sofort warnen
  };
  $('hzSave').onclick = () => openHazard(keep(false), t('hazardSaved'));
  if ($('hzPub')) $('hzPub').onclick = () => hzPublish(keep(true));
  $('dCancel').onclick = closeDialog;
}
const lawRefreshSafe = () => { if (tabNow === 'safe') renderSafe(); };
function openHazard(h, lead) { // eigene Meldung vom Gerät oder eine aus dem Netz (h.id)
  const net = h.id ? h : netOf(h), mine = !h.id || h.me === 'own';
  openDialog(`<h2>⚠ ${t('hz_' + h.k)}</h2>${lead ? `<p>${lead}</p>` : ''}${HZ_ACUTE.includes(h.k) && !hzOld(h) ? `<div class="law stop" role="alert"><b>${t('hzAcute')}</b></div>` : ''}<p class="mut">${hzAge(h.at)}${h.from ? ' · ' + t('hzFrom') : ''}${hzOld(h) ? ' · <b>' + t('hzStale') + '</b>' : ''}<br>${h.c[1].toFixed(5)}, ${h.c[0].toFixed(5)}</p>${h.n && !h.id ? `<p>${esc(h.n)}</p>` : ''}
    ${net ? hzNetInfo(net) : h.pub && !lead ? `<p class="warn">${t(signedIn() ? 'gmWait' : 'gmLogin')}</p>` : ''}${net && !mine ? hzVoteHtml(net) : ''}
    ${HZ_SNOW.includes(h.k) ? `<p class="hint">${t('hzSnowHint')}</p>` : ''}${lead && !h.pub && !h.sid ? `<p class="hint">${t('hzShareHint')}</p>` : ''}
    <button class="btn ${net && !mine ? 'alt ' : ''}wide" id="hzShare">${t('hzShare')}</button>${rec ? '' : `<button class="btn alt wide" id="hzMap">${t('hzMap')}</button>`}${mine ? `<button class="btn alt wide" id="hzDel">${t(net || h.sid ? 'gmDrop' : 'delete')}</button>` : ''}<button class="btn alt wide" id="hzOk">${t('close')}</button>`);
  $('hzShare').onclick = () => shareHazard(h); $('hzOk').onclick = closeDialog; if (net && !mine) hzVoteBind(net);
  if ($('hzMap')) $('hzMap').onclick = () => { closeDialog(); selected = null; setSel(null); showTab('map'); setSheet(0); map.flyTo({ center: h.c, zoom: 14 }); };
  let sure = false; if (mine) $('hzDel').onclick = () => { if (!sure) { sure = true; $('hzDel').textContent = t('hzDelSure'); return; } if (net || h.sid || h.pub) hzWithdraw(h); saveHazards(hazards().filter((x) => x.at !== h.at)); closeDialog(); lawRefreshSafe(); };
}
async function shareHazard(h) { // die ganze Meldung steckt im Link, ein Server ist nicht nötig
  const base = shareBase();
  const url = `${base}#m=${h.k},${h.c[0]},${h.c[1]},${h.at}${h.n && !h.id ? ',' + encodeURIComponent(h.n) : ''}`;
  const text = `⚠ ${t('hz_' + h.k)} · ${hzAge(h.at)}${h.n && !h.id ? ' · ' + h.n : ''}\n${h.c[1].toFixed(5)}, ${h.c[0].toFixed(5)}`;
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + '\n' + url); toast(t('hzCopied')); } catch { openDialog(`<h2>${t('hzShare')}</h2><textarea rows="5" readonly>${esc(text + '\n' + url)}</textarea><button class="btn wide" id="hzOk">${t('close')}</button>`); $('hzOk').onclick = closeDialog; }
}
function parseHazard(hash) {
  const m = /^#m=(\w+),(-?[\d.]+),(-?[\d.]+),(\d{13})(?:,(.*))?$/.exec(hash); if (!m) return null;
  const c = [+m[2], +m[3]], at = +m[4]; let n; try { n = m[5] ? decodeURIComponent(m[5]).slice(0, 140) : undefined; } catch {}
  if (![...HZ_SNOW, ...HZ_PLACE, ...HZ_WAY].includes(m[1]) || !(c[0] > 3.5 && c[0] < 18.5 && c[1] > 42.8 && c[1] < 49.2) || at > Date.now() + 36e5) return null;
  return { k: m[1], c, at, n, from: 1 };
}
async function openHazardLink() {
  if (!location.hash.startsWith('#m=')) return;
  const h = parseHazard(location.hash); history.replaceState(null, '', location.pathname + location.search);
  if (!h) return toast(t('hzBad'), 6000);
  if (!hazards().some((x) => x.at === h.at && x.k === h.k)) saveHazards([...hazards(), h]);
  for (let i = 0; i < 150 && !mapReady; i++) await new Promise((r) => setTimeout(r, 100));
  if (mapReady && !rec) { showTab('map'); map.jumpTo({ center: h.c, zoom: 13 }); drawHazards(); }
  for (let i = 0; i < 1200 && !$('dlg').hidden; i++) await new Promise((r) => setTimeout(r, 500)); // erst die Begrüßung zu Ende
  openHazard(h);
}
const HZ_ACC = 60; // ungenauer sagt eine Messung nichts mehr über 120 m Abstand
function hazardStep(pos, acc = 0, v = 0) { // pos: gemessener Ort, v: m/s
  const on = (rec.hzOn ||= {}), near = [], rough = acc > 35, before = rec.hzHit || {}; let fresh = false; rec.hzHit = {}; // je Meldung einmal, wieder scharf ab 250 m Abstand (Rückweg)
  rec.hzTr = rough ? [] : [...(rec.hzTr || []), pos].slice(-6); const from = rec.hzTr.length === 6 && v > 8 ? rec.hzTr[0] : null; // Richtung über die letzten 5 Messungen
  for (const h of allHazards()) {
    const key = hzKey(h), d = hav(pos, h.c); if (d > 250 + (rough ? acc : 0)) delete on[key];
    let lim = 120; // auf schneller Abfahrt 15 Sekunden vorher warnen, wenn der Kurs auf unter 50 m heranführt
    if (from) { const a = hav(from, h.c), b = hav(from, pos), al = b ? (a * a + b * b - d * d) / (2 * b) : 0; if (al > b && a * a - al * al < 2500) lim = Math.max(120, Math.min(220, v * 15)); }
    if (d >= lim || hzOld(h)) continue;
    if (rough) { rec.hzHit[key] = 1; if (!before[key]) continue; } // ungenau: erst beim zweiten Mal hintereinander
    near.push([d, h]); if (!on[key]) { on[key] = 1; fresh = true; }
  }
  if (!fresh) return;
  const text = near.sort((a, b) => a[0] - b[0]).map(([d, h]) => `${t('hazardNear', { k: t('hz_' + h.k), d: fmtDist(d) })} (${fmtDate(h.last || h.at)})`).join(' · ');
  if (near.every(([, h]) => HZ_SOFT.includes(h.k))) { toast('⚠ ' + text, 8000); speak(text, true); } else hzAlarm('hz', text);
}

/* ---------- Seite Sicherheit ---------- */
function renderSafe() {
  const w = watched(), here = focus ? { ...focus, name: focus.name === t('yourLocation') ? t('myPlace') : focus.name } : me ? { name: t('myPlace'), c: me } : { name: t('lawMapCenter'), c: map ? map.getCenter().toArray() : store.get('sr.view', { c: [11.2, 47.05] }).c };
  const same = w && hav(w.c, here.c) < 1000, hz = hazards();
  $('pSafe').innerHTML = `<div class="inner">
    <h1>${t('tab_safe')}</h1>
    <div class="card stack"><h3>${t('emergency')}</h3><p>${t('emergencyText')}</p><a class="btn red" href="tel:112">112</a>
      <div class="row"><a class="btn alt" style="flex:1" href="tel:140">🇦🇹 140</a><a class="btn alt" style="flex:1" href="tel:1414">🇨🇭 1414</a><a class="btn alt" style="flex:1;text-align:center;padding-inline:6px" href="tel:144">${t('wallis')} 144</a></div>
      <button class="btn alt wide" id="sPos">📍 ${t('posShow')}</button><p id="posOut" class="posout" hidden></p><button class="btn alt wide" id="sSend" hidden>${t('posSend')}</button><p class="hint">${t('posNote')}</p></div>
    <h2>${t('avalancheReport')}</h2>
    ${w ? `<b>${t('lawWatched')}: ${esc(w.name)}</b>${lawSlot('lawWatched', [w.c])}` : ''}
    ${same ? '' : `<b>${esc(here.name)}</b>${lawSlot('lawHere', [here.c])}<button class="btn" id="lawWatch">${t('lawWatch')}</button>`}
    ${w ? `<button class="btn alt" id="lawUnwatch">${t('lawUnwatch')}</button>` : ''}
    <p class="hint">${t('lawWatchHint')}</p>
    <div class="card stack"><h3>${t('hazardsTitle')}</h3><p class="mut">${t('hazardsText')}</p><button class="btn" id="sHz">⚠ ${t('reportHazard')}</button>
      ${hz.map((h, i) => `<div class="row between" style="flex-wrap:nowrap"><button class="ritem" data-hz="${i}"><span class="txt"><b>⚠ ${t('hz_' + h.k)}</b><span class="meta">${hzAge(h.at)}${h.from ? ' · ' + t('hzFrom') : ''}${hzOld(h) ? ' · ' + t('hzStale') : ''}</span></span></button></div>`).reverse().join('') || `<p class="small mut">${t('noHazards')}</p>`}</div>
    ${hzAround(here)}
    <div class="card stack"><h3>${t('gearTitle')}</h3><p class="mut">${t('gearText')}</p></div></div>`;
  $('pSafe').querySelectorAll('[data-hz]').forEach((b) => (b.onclick = () => openHazard(hz[+b.dataset.hz])));
  $('sHz').onclick = reportHazard; hzAroundBind(here);
  $('sPos').onclick = () => {
    const old = lastPos || store.get('sr.lastPos', null), keep = old?.c?.length === 2 && old.c.every(Number.isFinite) && Date.now() - old.t < 12 * 3600000 ? old : null; // höchstens 12 Stunden alt
    const q = (rec && !rec.sim ? rec.pts.at(-1) : null) || keep, out = (s, c, ms) => { const el = $('posOut'), b = $('sSend'); if (!el) return; el.hidden = false; el.innerHTML = s; b.hidden = false; b.onclick = () => sendLink(t('posTitle'), `${t('posTitle')}: ${c[1].toFixed(5)}, ${c[0].toFixed(5)} (${fmtDate(ms)}, ${clockTime(ms)})`, `https://www.openstreetmap.org/?mlat=${c[1].toFixed(5)}&mlon=${c[0].toFixed(5)}#map=16/${c[1].toFixed(5)}/${c[0].toFixed(5)}`); };
    const last = q ? `<b>${q.c[1].toFixed(5)}, ${q.c[0].toFixed(5)}</b><br>${t('posLast', { t: clockTime(q.t), m: fmtN(Math.max(0, Math.round((Date.now() - q.t) / 60000))) })}` : ''; if (q) out(last, q.c, q.t); // sofort da, auch wenn gleich kein GPS mehr kommt
    if (!('geolocation' in navigator)) return toast(t('noGeo'));
    toast(t('locating'), 15000);
    navigator.geolocation.getCurrentPosition(async (p) => {
      hideToast(); const c = [p.coords.longitude, p.coords.latitude], a = await Promise.race([elevAt(...c), new Promise((ok) => setTimeout(ok, 1500))]), h = Number.isFinite(a) ? a : p.coords.altitude; if (!$('posOut')) return;
      const now = `<b>${c[1].toFixed(5)}, ${c[0].toFixed(5)}</b><br>± ${fmtN(p.coords.accuracy)} m${Number.isFinite(h) ? ` · ${fmtN(h)} m` : ''} · ${clockTime(p.timestamp)}`; const good = !q || p.coords.accuracy <= 100; if (p.coords.accuracy <= 100) showMe(c, p.coords.accuracy); out(good ? now : last + '<br><br>' + now, good ? c : q.c, good ? p.timestamp : q.t); // eine grobe Ortung ersetzt den genauen Punkt nicht
    }, (e) => toast(t(e.code === 1 ? 'geoDenied' : 'geoFail')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  };
  if ($('lawWatch')) $('lawWatch').onclick = () => lawWatch(here);
  if ($('lawUnwatch')) $('lawUnwatch').onclick = () => { store.del('sr.lawWatch'); renderSafe(); };
}

function initSafety() {
  const d = store.get('sr.law', {}); lawDays = d && typeof d === 'object' && !Array.isArray(d) ? Object.fromEntries(Object.entries(d).filter(([, v]) => v?.r && v.at)) : {};
  loadLaw().then(lawCheck); openHazardLink();
  addEventListener('hashchange', openHazardLink);
  setInterval(() => { if (!document.hidden || rec) loadLaw().then(lawCheck); }, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadLaw().then(lawCheck); });
}
