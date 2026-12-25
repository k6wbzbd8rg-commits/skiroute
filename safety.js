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
const loadLawRegions = () => (lawRegions ? Promise.resolve() : getJSON('data/lawine-regionen-1.json').then((d) => {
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
/* Höchste Stufe entlang der Punkte. lv 0 heißt: kein aktueller Bericht. */
function lawAt(pts) {
  const c = lawClock(), found = new Map(); let hole = !lawRegions;
  const step = Math.max(1, Math.floor(pts.length / 60));
  pts.forEach((p, i) => {
    if (i % step && i !== pts.length - 1) return;
    const l = lawRegionsAt(p); if (!l.length) hole = true;
    for (const x of l) found.set(x.r.i, { r: x.r, inside: x.inside || found.get(x.r.i)?.inside });
  });
  const day = (d) => {
    const D = lawDays[d], o = { lv: 0, at: D?.at || 0, part: hole, ids: [] }; let top = null;
    for (const { r, inside } of found.values()) {
      const v = D?.r[r.i]; if (!v) { if (inside) o.part = true; continue; }
      if (!top || v[0] > top[0]) { top = v; o.reg = r; }
    }
    if (top) { o.lv = top[0]; o.high = top[1]; o.low = top[2]; o.am = top[3]; o.pm = top[4]; }
    return o;
  };
  const today = day(c.today), next = c.evening ? day(c.tomorrow) : null, main = next && next.lv > today.lv ? next : today;
  const home = [...found.values()].find((x) => x.inside)?.r || [...found.values()][0]?.r || null;
  return { ...main, today: today.lv, next: next ? next.lv : null, part: main.part || !!(next && next.part), reg: main.reg || home, regions: found.size };
}
const lawKind = (a = area, r = null) => (a === 'skitour' || a === 'schneeschuh' || (a === 'ski' && r?.kind === 'p' && r.grade === 4) ? 'full' : a === 'wandern' || a === 'trail' ? 'high' : null);
function lawAdvice(l, r) { return !l.lv ? 'none' : l.lv >= LAW_STOP || (l.lv >= LAW_WARN && r?.steep >= LAW_STEEP) ? 'stop' : l.lv >= LAW_WARN ? 'warn' : 'info'; }
function lawText(l, r) {
  const adv = lawAdvice(l, r);
  if (adv === 'none') return t('lawNoneText');
  if (l.lv >= LAW_STOP) return t('lawStop');
  if (adv === 'stop') return t('law3') + ' ' + t('lawSteep', { s: r.steep });
  return t('law' + l.lv);
}
const lawLink = (reg) => { const u = lawRegions?.services[reg?.s]?.u || {}; return u[lang] || (lang === 'de' ? u.de : u.en) || u.en || Object.values(u)[0] || 'https://www.avalanches.org'; };
const clockTime = (ms) => new Date(ms).toLocaleTimeString(LOCALES[li()], { hour: '2-digit', minute: '2-digit' });

function lawCard(pts, o = {}) {
  if (lawBusy && !Object.keys(lawDays).length) return `<div class="law"><p>${t('lawLoading')}</p></div>`;
  const l = lawAt(pts), adv = lawAdvice(l, o.route);
  if (o.onlyHigh && l.lv < LAW_WARN) return '';
  const reg = l.reg, name = reg ? (lang === 'de' ? reg.n : reg.e || reg.n) : '', svc = lawRegions?.services[reg?.s]?.n;
  const lines = [];
  if (l.lv) {
    if (l.high && l.low && l.high !== l.low) lines.push(t('lawAlt', { a: l.high, b: l.low }));
    if (l.am && l.pm && l.pm > l.am) lines.push(t('lawPm', { a: l.am, b: l.pm }));
    if (l.next !== null) lines.push(l.next ? t('lawNext', { a: l.today || '–', b: l.next }) : t('lawNextMissing'));
    if (l.part) lines.push(t('lawPart'));
  }
  const old = l.at && Date.now() - l.at > 3 * 3600000;
  return `<div class="law ${adv}" role="${adv === 'stop' ? 'alert' : 'note'}">
    <div class="lawh"><span class="lawn" style="background:${LAW_COL[l.lv]};color:${l.lv === 0 || l.lv >= 4 ? '#fff' : '#111'}">${l.lv || '?'}</span><span><b>${l.lv ? t('lawTitle', { n: l.lv, w: t('lawName' + l.lv) }) : t('lawNone')}</b>${name ? `<span class="small">${esc(name)}</span>` : ''}</span></div>
    ${adv === 'stop' ? `<p><b>${t('lawDont')}</b></p>` : ''}<p>${lawText(l, o.route)}</p>
    ${lines.length ? `<p class="small">${lines.map(esc).join('<br>')}</p>` : ''}
    <p class="small"><a href="${esc(lawLink(reg))}" target="_blank" rel="noopener">${t('lawRead')}</a>${l.lv ? ` · ${t('lawSource', { s: esc(svc || 'EAWS'), t: clockTime(l.at) })}` : ''}${l.lv && (old || lawFailed) ? `<br><b>${t('lawOld')}</b>` : ''}</p></div>`;
}
/* Platzhalter, der sich nach dem Laden selbst füllt */
function lawSlot(id, pts, o = {}) {
  lawSlots[id] = { pts, o }; loadLaw();
  return `<div id="${id}" class="lawslot">${lawCard(pts, o)}</div>`;
}
function drawLawSlots() { for (const [id, s] of Object.entries(lawSlots)) { const el = $(id); if (el) el.innerHTML = lawCard(s.pts, s.o); else delete lawSlots[id]; } }
function lawForRoute(r) { const k = lawKind(area, r); return k ? lawSlot('lawRoute', r.ll, { route: r, onlyHigh: k === 'high' }) : ''; }
function lawForList(c) { const k = lawKind(); return k ? lawSlot('lawList', [c], { onlyHigh: k === 'high' }) : ''; }

/* Lawinenlage fürs PDF: mit Datum, weil das Blatt länger lebt als der Bericht */
function lawPdf(r) {
  const l = lawAt(r.ll), adv = lawAdvice(l, r), day = `${fmtDate(Date.now())}, ${clockTime(Date.now())}`;
  return [adv, [`${day}: ${l.lv ? t('lawTitle', { n: l.lv, w: t('lawName' + l.lv) }) : t('lawNone')}`, (adv === 'stop' ? t('lawDont') + ' ' : '') + lawText(l, r), t('planAval')]];
}

/* Vor dem Start einer Aufnahme: true, wenn es losgehen darf */
async function lawGate(r) {
  const k = lawKind(area, r), pts = r ? r.ll : me ? [me] : null;
  if (!k || !pts) return true; // ohne Ort prüft lawStep beim ersten GPS-Punkt
  await Promise.race([loadLaw(), new Promise((ok) => setTimeout(ok, 4000))]);
  const l = lawAt(pts), adv = lawAdvice(l, r);
  if (adv === 'info' || (k === 'high' && l.lv < LAW_WARN)) return true;
  return new Promise((done) => {
    openDialog(`<h2>${t(adv === 'stop' ? 'lawGateStop' : adv === 'warn' ? 'lawGateWarn' : 'lawGateNone')}</h2>${lawCard(pts, { route: r })}
      <button class="btn wide" id="lawBack">${t('lawBack')}</button><button class="btn alt wide" id="lawGo">${t('lawGo')}</button>`);
    $('lawBack').onclick = () => { closeDialog(); done(false); };
    $('lawGo').onclick = () => { lawNote(l.lv, false); closeDialog(); done(true); };
  });
}

/* Warnen, sobald die Stufe am eigenen Ort steigt. Geht nur, solange die App läuft: bei geschlossener App bräuchte es einen Server. */
function lawNote(lv, tell, l) {
  const day = lawClock().today, seen = store.get('sr.lawSeen', null), before = seen?.day === day ? seen.lv : 0;
  if (lv > before) store.set('sr.lawSeen', { day, lv });
  if (!tell || lv < LAW_WARN || lv <= before) return;
  const msg = t('lawTitle', { n: lv, w: t('lawName' + lv) }) + (l?.reg ? ' · ' + (lang === 'de' ? l.reg.n : l.reg.e || l.reg.n) : ''), text = t(lv >= LAW_STOP ? 'lawStop' : 'law3');
  navigator.vibrate && navigator.vibrate([500, 200, 500, 200, 500]);
  toast('⚠ ' + msg + '. ' + text, 15000);
  if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then((g) => g?.showNotification(msg, { body: text, icon: 'icon-192.png', tag: 'lawine' })).catch(() => {});
}
const lawPlace = () => rec?.pts.at(-1)?.c || store.get('sr.lawWatch', null)?.c || null;
async function lawCheck() {
  const c = lawPlace(); if (!c || (rec && (rec.sim || !lawKind(rec.area, rec.route)))) return;
  await loadLaw(); const l = lawAt([c]); if (l.lv) lawNote(l.lv, true, l);
}
let lawStepAt = 0;
function lawStep() { if (rec && !rec.sim && Date.now() - lawStepAt > 5 * 60000) { lawStepAt = Date.now(); lawCheck(); } }
async function lawWatch(place) {
  store.set('sr.lawWatch', place);
  let p = 'none'; if ('Notification' in window) { try { p = await Notification.requestPermission(); } catch {} }
  toast(t(p === 'granted' ? 'lawWatchOn' : 'lawWatchApp'), 6000); renderSafe(); lawCheck();
}

/* ---------- Meldungen von unterwegs ---------- */
const HZ_SNOW = ['whumpf', 'freshav', 'cracks', 'drift'], HZ_PLACE = ['crevasse', 'avalanche', 'fall', 'rockfall', 'cornice', 'other'];
const hazards = () => store.get('sr.hazards', []);
const saveHazards = (h) => { store.set('sr.hazards', h); drawHazards(); };
const hzAge = (at) => `${fmtDate(at)}, ${clockTime(at)}`;
const hzOld = (h) => HZ_SNOW.includes(h.k) && Date.now() - h.at > 2 * 864e5; // Schnee ändert sich schnell
function drawHazards() { const s = map?.getSource('hz'); s && s.setData(fc(hazards().map((h) => ({ type: 'Feature', properties: { at: h.at, old: hzOld(h) }, geometry: { type: 'Point', coordinates: h.c } })))); }
function hzPosition() { // aktuelle Position, notfalls frisch abgefragt
  const c = rec?.pts.at(-1)?.c; if (c) return Promise.resolve(c);
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  toast(t('locating'), 15000);
  return new Promise((ok) => navigator.geolocation.getCurrentPosition((p) => { hideToast(); const q = [p.coords.longitude, p.coords.latitude]; if (mapReady) showMe(q); ok(q); }, () => { hideToast(); ok(null); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }));
}
async function reportHazard() {
  const c = await hzPosition(); if (!c) return toast(t('needPosition'));
  let k = null;
  const group = (h, list) => `<b>${t(h)}</b><div class="chips">${list.map((x) => `<button data-k="${x}" aria-pressed="false">${t('hz_' + x)}</button>`).join('')}</div>`;
  openDialog(`<h2>${t('reportHazard')}</h2><p class="hint">${t('hzHow')}</p><div class="stack">${group('hzSnow', HZ_SNOW)}${group('hzSpot', HZ_PLACE)}
    <label class="f">${t('hzNote')}<input type="text" id="hzText" maxlength="140"></label></div>
    <button class="btn wide" id="hzSave" disabled>${t('hzSave')}</button><button class="btn alt wide" id="dCancel">${t('cancel')}</button>`);
  $('dlgBody').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { k = b.dataset.k; $('dlgBody').querySelectorAll('[data-k]').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('hzSave').disabled = false; }));
  $('hzSave').onclick = () => {
    const h = { k, c: c.map((v) => +v.toFixed(5)), at: Date.now(), n: $('hzText').value.trim() || undefined }; saveHazards([...hazards(), h]); lawRefreshSafe();
    openHazard(h, t('hazardSaved'));
  };
  $('dCancel').onclick = closeDialog;
}
const lawRefreshSafe = () => { if (tabNow === 'safe') renderSafe(); };
function openHazard(h, lead) {
  openDialog(`<h2>⚠ ${t('hz_' + h.k)}</h2>${lead ? `<p>${lead}</p>` : ''}<p class="mut">${hzAge(h.at)}${h.from ? ' · ' + t('hzFrom') : ''}</p>${h.n ? `<p>${esc(h.n)}</p>` : ''}
    ${HZ_SNOW.includes(h.k) ? `<p class="hint">${t('hzSnowHint')}</p>` : ''}${lead ? `<p class="hint">${t('hzShareHint')}</p>` : ''}
    <button class="btn wide" id="hzShare">${t('hzShare')}</button><button class="btn alt wide" id="hzDel">${t('delete')}</button><button class="btn alt wide" id="hzOk">${t('close')}</button>`);
  $('hzShare').onclick = () => shareHazard(h); $('hzOk').onclick = closeDialog;
  $('hzDel').onclick = () => { saveHazards(hazards().filter((x) => x.at !== h.at)); closeDialog(); lawRefreshSafe(); };
}
async function shareHazard(h) { // die ganze Meldung steckt im Link, ein Server ist nicht nötig
  const base = location.protocol === 'https:' ? location.origin + location.pathname : 'https://k6wbzbd8rg-commits.github.io/skiroute/';
  const url = `${base}#m=${h.k},${h.c[0]},${h.c[1]},${h.at}${h.n ? ',' + encodeURIComponent(h.n) : ''}`;
  const text = `⚠ ${t('hz_' + h.k)} · ${hzAge(h.at)}${h.n ? ' · ' + h.n : ''}\n${h.c[1].toFixed(5)}, ${h.c[0].toFixed(5)}`;
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + '\n' + url); toast(t('hzCopied')); } catch { openDialog(`<h2>${t('hzShare')}</h2><textarea rows="5" readonly>${esc(text + '\n' + url)}</textarea><button class="btn wide" id="hzOk">${t('close')}</button>`); $('hzOk').onclick = closeDialog; }
}
function parseHazard(hash) {
  const m = /^#m=(\w+),(-?[\d.]+),(-?[\d.]+),(\d{12,13})(?:,(.*))?$/.exec(hash); if (!m) return null;
  const c = [+m[2], +m[3]], at = +m[4]; let n; try { n = m[5] ? decodeURIComponent(m[5]).slice(0, 140) : undefined; } catch {}
  if (![...HZ_SNOW, ...HZ_PLACE].includes(m[1]) || !(c[0] > 3.5 && c[0] < 18.5 && c[1] > 42.8 && c[1] < 49.2) || at > Date.now() + 36e5) return null;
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
function hazardStep(pos) {
  for (const h of hazards()) {
    const d = hav(pos, h.c), key = h.at;
    if (d < 120 && rec.lastHz !== key) { rec.lastHz = key; navigator.vibrate && navigator.vibrate([400, 150, 400]); toast(`${t('hazardNear', { k: t('hz_' + h.k), d: fmtDist(d) })} (${fmtDate(h.at)})`, 6000); }
  }
}

/* ---------- Seite Sicherheit ---------- */
function renderSafe() {
  const w = store.get('sr.lawWatch', null), here = me ? { name: t('yourLocation'), c: me } : focus || { name: t('lawMapCenter'), c: map ? map.getCenter().toArray() : store.get('sr.view', { c: [11.2, 47.05] }).c };
  const same = w && hav(w.c, here.c) < 1000, hz = hazards();
  $('pSafe').innerHTML = `<div class="inner">
    <h1>${t('tab_safe')}</h1>
    <div class="card stack"><h3>${t('emergency')}</h3><p>${t('emergencyText')}</p><a class="btn red" href="tel:112">112</a>
      <div class="row"><a class="btn alt" style="flex:1" href="tel:140">🇦🇹 140</a><a class="btn alt" style="flex:1" href="tel:1414">🇨🇭 1414</a></div></div>
    <h2>${t('avalancheReport')}</h2>
    ${w ? `<b>${t('lawWatched')}: ${esc(w.name)}</b>${lawSlot('lawWatched', [w.c])}` : ''}
    ${same ? '' : `<b>${esc(here.name)}</b>${lawSlot('lawHere', [here.c])}<button class="btn" id="lawWatch">${t('lawWatch')}</button>`}
    ${w ? `<button class="btn alt" id="lawUnwatch">${t('lawUnwatch')}</button>` : ''}
    <p class="hint">${t('lawWatchHint')}</p>
    <div class="card stack"><h3>${t('hazardsTitle')}</h3><p class="mut">${t('hazardsText')}</p><button class="btn" id="sHz">⚠ ${t('reportHazard')}</button>
      ${hz.map((h, i) => `<div class="row between" style="flex-wrap:nowrap"><button class="ritem" data-hz="${i}"><span class="txt"><b>⚠ ${t('hz_' + h.k)}</b><span class="meta">${hzAge(h.at)}${h.from ? ' · ' + t('hzFrom') : ''}${hzOld(h) ? ' · ' + t('hzStale') : ''}</span></span></button></div>`).reverse().join('') || `<p class="small mut">${t('noHazards')}</p>`}</div>
    <div class="card stack"><h3>${t('gearTitle')}</h3><p class="mut">${t('gearText')}</p></div></div>`;
  $('pSafe').querySelectorAll('[data-hz]').forEach((b) => (b.onclick = () => openHazard(hz[+b.dataset.hz])));
  $('sHz').onclick = reportHazard;
  if ($('lawWatch')) $('lawWatch').onclick = () => lawWatch(here);
  if ($('lawUnwatch')) $('lawUnwatch').onclick = () => { store.del('sr.lawWatch'); renderSafe(); };
}

function initSafety() {
  lawDays = store.get('sr.law', {});
  loadLaw().then(lawCheck); openHazardLink();
  addEventListener('hashchange', openHazardLink);
  setInterval(() => { if (!document.hidden || rec) loadLaw().then(lawCheck); }, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadLaw().then(lawCheck); });
}
