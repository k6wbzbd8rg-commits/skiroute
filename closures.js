'use strict';
/* Sperren und Schnee für Wandern und Trailrunning: Was ist zur geplanten Zeit zu, und wo geht es stattdessen lang?
   Quellen: geprüfte Klammen (gorges.js), Einträge in OpenStreetMap (data/w1_*), amtliche Sperren der Schweiz (swisstopo/ASTRA), Schneehöhe von Open-Meteo.
   Grundsatz: Ohne Meldung heißt es nie „offen“. */

const isWalk = (a = area) => a === 'wandern' || a === 'trail';
const SAC_NAMES = ['', 'hiking', 'mountain_hiking', 'demanding_mountain_hiking', 'alpine_hiking', 'demanding_alpine_hiking', 'difficult_alpine_hiking', 'via_ferrata'];
const SHUT_NEAR = 22;           // so nah (m) muss ein Wegstück an der Route liegen
const SHUT_BUFFER = 30;         // Minuten vor Schließung ist meist letzter Einlass
const SHUT = new Map(), PATHS = new Map(), WAYS = {}; // Sperren, Wege ohne eigene Route je Kachel, Ladevorgänge

/* ---------- Zusätzliche Wege der Kacheln (tools/wege) ---------- */
const boxOf = (lines) => { let a = 180, b = 90, c = -180, d = -90; for (const l of lines) for (const p of l) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
const boxHit = (a, b, m = 0) => a[2] + m > b[0] && a[0] - m < b[2] && a[3] + m > b[1] && a[1] - m < b[3];
function initShut() { for (const g of GORGES) { const lines = g.p.map(decLine); SHUT.set('g:' + g.id, { ...g, k: 'gorge', lines, b: boxOf(lines) }); } }
function loadWays(key) {
  return (WAYS[key] ||= Promise.all([loadChunk(key), getJSON(`data/w1_${key}.json`)]).then(([ok, d]) => {
    if (!ok || d === undefined) { delete WAYS[key]; MISSING.add(key); return undefined; } // Netzfehler: beim nächsten Mal neu versuchen
    if (!d) return false; // nicht jede Kachel hat zusätzliche Wege
    decodeChunk({ r: d.r });
    for (const [id, s] of Object.entries(d.g || {})) { const r = ROUTES.get(id); if (r && !r.sac) { r.sac = SAC_NAMES[s]; analyse(r); } }
    const net = (l) => l.map(([s, ...p]) => { const ll = decLine(p); return { osm: SAC_NAMES[s] || null, ll, b: boxOf([ll]) }; });
    PATHS.set(key, { lines: net(d.w || []), hard: net(d.s || []) });
    (d.c || []).forEach((c, i) => { const ll = decLine(c.p); SHUT.set(`o:${key}:${i}`, { ...c, p: null, src: 'osm', lines: [ll], b: boxOf([ll]) }); });
    return true;
  }));
}
let waysIndex = null;
function loadWaysIndex() { startPlaces(); // Namen der zusätzlichen Wege für die Suche
  return (waysIndex ||= Promise.all([placesReady, getJSON('data/w1_index.json')]).then(([, d]) => { if (!d || !PLACES) { waysIndex = null; return; } for (const [n, lon, lat, id, key] of d.r) PLACES.routes.push([n, 'w', lon, lat, id, 'w1_' + key]); }));
}

/* ---------- Schweiz: amtliche Sperren, jeden Tag aktualisiert ---------- */
const CH_BOX = [5.9, 45.8, 10.55, 47.85], CH_URL = 'https://api3.geo.admin.ch/rest/services/ech/MapServer/identify', CH_EVERY = 3600000;
const chAsked = new Map(); // Ausschnitt → {at, ok}
const inCH = (b) => boxHit(b, CH_BOX);
async function loadCH(b) {
  if (!inCH(b)) return true;
  const q = [Math.floor(b[0] * 10) / 10, Math.floor(b[1] * 10) / 10, Math.ceil(b[2] * 10) / 10, Math.ceil(b[3] * 10) / 10], key = q.map((v) => v.toFixed(1)).join(','), old = chAsked.get(key);
  if (old && Date.now() - old.at < (old.ok ? CH_EVERY : 60000)) return old.ok;
  const lg = ['de', 'fr', 'it', 'en'].includes(lang) ? lang : 'en', got = []; let ok = false;
  try {
    for (let off = 0; off < 1000; off += 200) {
      const r = await fetch(`${CH_URL}?geometry=${key}&geometryType=esriGeometryEnvelope&layers=all:ch.astra.wanderland-sperrungen_umleitungen&tolerance=0&sr=4326&geometryFormat=geojson&returnGeometry=true&limit=200&offset=${off}&lang=${lg}`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const l = (await r.json()).results; if (!Array.isArray(l)) throw new Error('Format'); got.push(...l); if (l.length < 200) { ok = true; break; }
    }
  } catch (e) { console.warn('Sperren Schweiz', e); }
  if (ok) for (const [k, c] of SHUT) if (k.startsWith('c:') && boxHit(c.b, q)) SHUT.delete(k); // aufgehobene Sperren verschwinden
  for (const f of ok ? got : []) {
    const p = f.properties || {}, g = f.geometry, lines = g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : []; if (!lines.length) continue;
    const say = (k) => p[k + '_' + lg] || p[k + '_de'] || '', d = [...String(p.duration_de || '').matchAll(/(\d{1,2})\.(\d{1,2})\.(\d{4})/g)].map((m) => `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`), till = /^\s*bis\b/i.test(p.duration_de || ''), from = /^\s*(ab|seit|\d)/i.test(p.duration_de || ''), link = [p.url1_link_de, p.file_de].find((u) => /^https:\/\//.test(u || ''));
    SHUT.set('c:' + (f.featureId ?? f.id), { k: 'ch', n: say('title'), x: [say('reason'), say('duration')].filter(Boolean).join(' · '), w: say('abstract'), detour: p.sperrungen_type === 'detour', d: d.length === 2 ? d : d.length !== 1 ? null : till ? ['0000', d[0]] : from ? [d[0], '9999'] : null, src: link || 'https://schweizmobil.ch/' + (lg === 'en' ? 'en/closures-detours' : ''), lines, b: boxOf(lines) });
  }
  chAsked.set(key, { at: Date.now(), ok }); return ok;
}

/* ---------- Geplanter Start ---------- */
let tripAt = null;
function tripStart() { // Vorschlag: heute, ab dem Nachmittag morgen um 8 Uhr
  if (tripAt && tripAt > Date.now() - 30 * 60000) return new Date(tripAt);
  tripAt = null; const d = new Date(); if (d.getHours() >= 15) d.setDate(d.getDate() + 1);
  if (d.getHours() >= 15 || d.getHours() < 8) d.setHours(8, 0, 0, 0); else d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15, 0, 0);
  return d;
}
const localIso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const mdOf = (d) => (d.getMonth() + 1) * 100 + d.getDate(), minOf = (d) => d.getHours() * 60 + d.getMinutes();
const between = (x, a, b) => (a <= b ? x >= a && x <= b : x >= a || x <= b);
const fmtMd = (v) => new Date(2027, Math.floor(v / 100) - 1, v % 100).toLocaleDateString(LOCALES[li()], { day: 'numeric', month: 'long' });
const clockMin = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const fmtIso = (s) => fmtDate(Date.parse(s + 'T12:00:00'));

/* Zustand einer Sperre zu einem Zeitpunkt: null = keine Einschränkung bekannt, sonst {lv: stop|warn, why, open} (open: Minute, ab der es ginge) */
function shutState(c, when) {
  const day = localIso(when).slice(0, 10), md = mdOf(when), m = minOf(when), stop = (why, o) => ({ lv: 'stop', why, ...o }), warn = (why) => ({ lv: 'warn', why });
  const hours = (a, z) => (m < a || m > z - (z - a > 120 ? SHUT_BUFFER : 0) ? stop(t('shutHours', { a: clockMin(a), b: clockMin(z), t: clockMin(m) }) + (m <= z && m > a ? ' ' + t('shutLast', { n: SHUT_BUFFER }) : ''), { open: m < a ? a : null, hours: true }) : null);
  if (c.k === 'ch') return c.d && (day < c.d[0] || day > c.d[1]) ? null : c.detour ? warn(t('shutDetoured')) : stop(t('shutOfficial'));
  if (c.d) { if (day >= c.d[0] && day <= c.d[1]) return stop(t('shutUntil', { d: fmtIso(c.d[1]) })); if (c.k === 'no') return null; }
  if (c.k === 'gorge') {
    if (c.hol?.[md]) return hours(...c.hol[md]);
    const s = (c.s || []).find(([a, z]) => between(md, a, z)); if (s) return stop(t('shutSeason', { a: fmtMd(s[0]), b: fmtMd(s[1]) }));
    if (md === 1224 || md === 1231) return m > 13 * 60 ? stop(t('shutHoliday')) : hours((c.h || []).find(([a, z]) => between(md, a, z))?.[2] ?? 0, 14 * 60);
    const h = (c.h || []).find(([a, z]) => between(md, a, z)); return h ? hours(h[2], h[3]) : null;
  }
  if (c.k === 'no') return stop(c.e && c.e >= day ? t('shutUntil', { d: fmtIso(c.e) }) : t('shutNo'));
  if (c.k === 'priv') return warn(t('shutPriv'));
  if (c.k === 'wet') return { ...warn(t('shutWet')), wet: true };
  const inS = c.s && between(md, ...c.s), closedAt = c.hz && between(m, c.hz[0], c.hz[1] - 1);
  if (c.k === 's') {
    if (inS && (!c.hz || closedAt)) return c.q ? warn(t('shutAdvise', { a: fmtMd(c.s[0]), b: fmtMd(c.s[1]) })) : stop(c.hz ? t('shutHoursOff', { a: clockMin(c.hz[0]), b: clockMin(c.hz[1]) }) : t(c.u ? 'shutWinter' : 'shutSeason', { a: fmtMd(c.s[0]), b: fmtMd(c.s[1]) }), c.hz ? { hours: true, open: c.hz[1] } : {});
    return !inS && c.h ? hours(...c.h) : null;
  }
  if (c.k === 'h') return c.h ? hours(...c.h) : closedAt ? stop(t('shutHoursOff', { a: clockMin(c.hz[0]), b: clockMin(c.hz[1]) }), { hours: true, open: c.hz[1] }) : null;
  return warn(t('shutText', { x: c.x || '' }));
}
/* Irgendwann im Zeitraum zu? Der Planer weiß vorher nicht, wann man dort ist, und meidet den Weg dann ganz. */
function shutWithin(c, start, hours) {
  for (let h = 0; h <= hours + 0.01; h += 0.5) { const s = shutState(c, new Date(+start + h * 3600000)); if (s && (s.lv === 'stop' || c.q || c.k === 'priv' || (s.wet && [10, 11, 0, 1, 2, 3].includes(start.getMonth())))) return true; }
  return false;
}

/* ---------- Welche Sperren liegen an der Route? ---------- */
const kmH = () => (area === 'trail' ? [8, 600, 1200] : [4, 300, 500]);
function timeline(r) { // Stunden vom Start bis zu jedem Punkt, zusammen so lang wie die angezeigte Zeit
  const [vh, vu, vd] = kmH(), out = [0]; for (let i = 1; i < r.ll.length; i++) { const dh = r.alts[i] - r.alts[i - 1]; out.push(out[i - 1] + (r.dist[i] - r.dist[i - 1]) / 1000 / vh + (dh > 0 ? dh / vu : -dh / vd) * 0.6); }
  const T = r.plan === 'match' ? r.fullH : expectedH(r), f = T / (out.at(-1) || 1); return out.map((v) => v * f);
}
const samples = (ll) => { const o = []; for (let i = 0; i < ll.length; i++) { o.push(ll[i]); if (i + 1 < ll.length) { const n = Math.ceil(hav(ll[i], ll[i + 1]) / 40); for (let j = 1; j < n; j++) o.push([ll[i][0] + (ll[i + 1][0] - ll[i][0]) * j / n, ll[i][1] + (ll[i + 1][1] - ll[i][1]) * j / n]); } } return o; };
function touch(c, r, box) { // {d0, d1}: Abschnitt der Route, auf dem die Sperre liegt; Nebenstücke ohne Entfernung
  if (!boxHit(c.b, box, 0.0004)) return null;
  let d0 = Infinity, d1 = -1, along = 0, len = 0, side = 0, all = 0, at = null;
  for (const l of c.lines) {
    let last = null; // [Punkt, Entfernung auf der Route] des vorigen Punkts
    for (const p of samples(l)) {
      all++; const step = last ? hav(last[0], p) : 0; let d = null; len += step;
      if (p[0] >= box[0] - 0.0004 && p[0] <= box[2] + 0.0004 && p[1] >= box[1] - 0.0004 && p[1] <= box[3] + 0.0004) {
        const n = nearestOnLine(p, r.ll);
        if (n.d < SHUT_NEAR) d = r.dist[n.i - 1] + (r.dist[n.i] - r.dist[n.i - 1]) * n.t;
        else if ((r.extra || []).some((x) => x.length > 1 && nearestOnLine(p, x).d < SHUT_NEAR)) { side++; at ||= p; }
      }
      // nur zählen, wo Route und Sperre nebeneinander herlaufen: wer den Weg bloß kreuzt oder am Ende berührt, ist nicht betroffen
      if (d !== null && last && last[1] !== null) { const g = Math.abs(d - last[1]); if (g > step * 0.4 && g < step * 2.5 + 15) { along += step; at = p; d0 = Math.min(d0, d, last[1]); d1 = Math.max(d1, d, last[1]); } }
      last = [p, d];
    }
  }
  if (along > 0 && along >= Math.min(60, len * 0.6)) return { d0, d1, at };
  const need = Math.min(3, Math.ceil(all * 0.7));
  return side >= need ? { d0: null, d1: null, at } : null;
}
function shutOn(r, start = tripStart()) {
  const lines = [r.ll, ...(r.extra || [])], box = boxOf(lines), T = timeline(r), T1 = T.at(-1), out = [];
  const timeAt = (d) => { let i = r.dist.findIndex((v) => v >= d); if (i < 0) i = r.dist.length - 1; return T[i]; };
  for (const [id, c] of SHUT) {
    const x = touch(c, r, box); if (!x) continue;
    const times = x.d0 === null ? [0] : r.loop ? [timeAt(x.d0)] : [timeAt(x.d0), 2 * T1 - timeAt(x.d1)]; // hin und zurück auf demselben Weg
    let st = null, back = false; times.forEach((h, i) => { const s = shutState(c, new Date(+start + h * 3600000)); if (s && (!st || (s.lv === 'stop' && st.lv !== 'stop'))) { st = s; back = i > 0; } });
    if (!st || (x.d0 === null && st.hours)) continue; // Nebenstück: Ankunftszeit unbekannt
    out.push({ id, c, ...st, ...x, back, leave: st.open != null && !back && x.d0 !== null ? new Date(+start + (st.open - minOf(new Date(+start + times[0] * 3600000))) * 60000) : null });
  }
  const seen = new Map(); // viele kurze Stücke desselben Wegs zu einer Meldung zusammenfassen
  for (const s of out.sort((a, b) => (a.lv === 'stop' ? 0 : 1) - (b.lv === 'stop' ? 0 : 1) || (a.d0 ?? 1e9) - (b.d0 ?? 1e9))) {
    const k = [s.c.n || '', s.c.k, s.c.x || '', s.lv].join('|'), o = seen.get(k);
    if (!o) seen.set(k, { ...s, count: 1 }); else { o.count++; if (s.d0 !== null) { o.d0 = Math.min(o.d0 ?? s.d0, s.d0); o.d1 = Math.max(o.d1 ?? s.d1, s.d1); } }
  }
  return [...seen.values()];
}
let tagKey = '', tagMemo = new Map();
function shutTag(r) { // in der Liste nur, was unabhängig von der Uhrzeit zu ist
  if (!isWalk() || r.kind !== 'w') return '';
  const k = SHUT.size + localIso(tripStart()).slice(0, 10); if (k !== tagKey) { tagKey = k; tagMemo = new Map(); }
  if (!tagMemo.has(r.id)) tagMemo.set(r.id, shutOn(r).some((s) => s.lv === 'stop' && !s.hours && s.d0 !== null));
  return tagMemo.get(r.id) ? ` <span class="tag hard">⛔ ${t('shutTag')}</span>` : '';
}

/* ---------- Schnee ---------- */
const snowMemo = new Map();
function highest(r) { let i = 0; r.alts.forEach((a, j) => { if (a > r.alts[i]) i = j; }); return { c: r.ll[i], a: Math.round(r.alts[i]) }; }
async function loadSnow(r) {
  const h = highest(r), key = h.c.map((v) => v.toFixed(2)).join() + ',' + Math.round(h.a / 50), old = snowMemo.get(key);
  if (old && Date.now() - old.at < (old.d ? 3600000 : 60000)) return old;
  let d = null;
  try {
    const x = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${h.c[1].toFixed(2)}&longitude=${h.c[0].toFixed(2)}&elevation=${h.a}&hourly=snow_depth&daily=snowfall_sum&past_days=3&forecast_days=7&timezone=Europe%2FBerlin`, { signal: AbortSignal.timeout(12000) });
    const j = x.ok ? await x.json() : null; if (Array.isArray(j?.hourly?.snow_depth) && Array.isArray(j.hourly.time)) d = { time: j.hourly.time, depth: j.hourly.snow_depth, day: j.daily?.time || [], fall: j.daily?.snowfall_sum || [] };
  } catch (e) { console.warn('Schnee', e); }
  const o = { at: Date.now(), d }; snowMemo.set(key, o); return o;
}
function snowState(r, start = tripStart()) {
  const h = highest(r), key = h.c.map((v) => v.toFixed(2)).join() + ',' + Math.round(h.a / 50), d = snowMemo.get(key)?.d, cold = start.getMonth() < 5 || start.getMonth() > 8 || h.a > 2500;
  if (!snowMemo.has(key)) return { lv: 'load', text: t('snowLoading') };
  const i = d ? d.time.indexOf(localIso(start).slice(0, 13) + ':00') : -1, v = i >= 0 ? d.depth[i] : null;
  if (v === null || !Number.isFinite(v)) return cold ? { lv: 'warn', text: t(d ? 'snowFar' : 'snowNone', { a: fmtN(h.a) }) } : null;
  const cm = Math.round(v * 100), day = localIso(start).slice(0, 10), j = d.day.indexOf(day), fresh = Math.round(d.fall.slice(Math.max(0, j - 3), j + 1).reduce((a, b) => a + (b || 0), 0));
  if (cm < 5 && fresh < 5) return cold ? { lv: 'info', cm, text: t('snowLittle', { a: fmtN(h.a) }) } : null;
  const stop = cm >= 35 || (cm >= 15 && (r.steep >= 25 || r.grade >= 3)), text = cm < 5 ? t('snowNew', { a: fmtN(h.a), n: fresh }) : t('snowDepth', { a: fmtN(h.a), n: cm < 20 ? cm : Math.round(cm / 10) * 10 }) + (fresh >= 5 ? ' ' + t('snowFresh', { n: fresh }) : '');
  return { lv: stop ? 'stop' : 'warn', cm, fresh, text: text + ' ' + t(stop ? 'snowStop' : 'snowWarn') };
}

/* ---------- Anzeige ---------- */
let shutMissing = false, waysMissing = false;
const LIT = [[8, 16], [7, 17], [6, 18], [6, 20], [5, 21], [5, 21], [5, 21], [6, 20], [7, 19], [7, 18], [7, 16], [8, 16]]; // hell von bis je Monat, grob
function inDark(r, start) { const [a, b] = LIT[start.getMonth()], end = new Date(+start + expectedH(r) * (r.loop || r.plan ? 1 : 2) * 3600000); return start.getHours() < a || end.getHours() >= b || end.getDate() !== start.getDate(); }
const shutSrc = (c) => (c.src === 'osm' ? `<span>${t('shutSrcOsm')}</span>` : `<a href="${esc(c.src)}" target="_blank" rel="noopener">${t('shutSrc')}</a>`);
function shutRow(s) {
  const c = s.c, name = c.n || t('shutPart'), where = s.d0 === null ? t('shutSide') : t('shutAt', { d: fmtDist(s.d0) });
  return `<li class="${s.lv}"><b>${s.lv === 'stop' ? '⛔' : '⚠️'} ${esc(name)}</b><span class="small mut"> · ${where}</span><br>${esc(s.why)}${s.back ? ' ' + t('shutBack') : ''}${s.leave ? ` <b>${t('shutLeave', { t: clockTime(+s.leave) })}</b>` : ''}
    ${c.k === 'ch' && c.x ? `<br><span class="small">${esc(c.x)}</span>` : ''}${c.w ? `<br><span class="small">${esc(c.w)}</span>` : ''}<br><span class="small">${shutSrc(c)}</span></li>`;
}
function shutHtml(r) {
  const start = tripStart(), l = shutOn(r, start), snow = snowState(r, start), stops = l.filter((s) => s.lv === 'stop'), bad = stops.length || snow?.lv === 'stop', dark = inDark(r, start);
  const way = stops.some((s) => s.d0 !== null), lv = bad ? 'stop' : l.length || snow?.lv === 'warn' || shutMissing || waysMissing ? 'warn' : 'none';
  return `<div class="law shut ${lv}" role="${bad ? 'alert' : 'note'}"><h3>${t(stops.length ? 'shutTitleStop' : bad ? 'shutTitleSnow' : lv === 'warn' ? 'shutTitleWarn' : 'shutTitleNone')}</h3>
    <label class="f">${t('shutWhen')}<input type="datetime-local" id="shutAt" value="${localIso(start)}"></label>
    ${l.length ? `<ul class="shutl">${l.slice(0, 6).map(shutRow).join('')}</ul>` : ''}${l.length > 6 ? `<p class="small">${t('shutMore', { n: l.length - 6 })}</p>` : ''}
    ${way ? `<button class="btn wide" id="shutWay">↪ ${t('shutWay')}</button>` : ''}
    ${snow ? `<p>❄️ ${esc(snow.text)}${snow.cm !== undefined ? ` <span class="small">(<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>)</span>` : ''}</p>` : ''}
    ${dark ? `<p>🌙 ${t('shutDark')}</p>` : ''}
    ${shutMissing ? `<p><b>${t('shutChFail')}</b></p>` : ''}${waysMissing ? `<p><b>${t('shutWayFail')}</b></p>` : ''}
    <p class="small">${t('shutUnknown')}</p></div>`;
}
function shutBind(r) {
  if ($('shutAt')) $('shutAt').onchange = () => { const v = new Date($('shutAt').value); if (Number.isFinite(+v)) { tripAt = +v; setTimeout(() => shutDraw(r)); drawShut(); } };
  if ($('shutAt')) $('shutAt').onblur = () => setTimeout(() => shutDraw(r)); // solange das Feld aktiv ist, bleibt es stehen (shutDraw), sonst bricht die Eingabe ab
  if ($('shutWay')) $('shutWay').onclick = () => detourGo(r);
}
function shutDraw(r) { const el = $('shutBox'); if (el && selected === r && !(document.activeElement?.id === 'shutAt' && el.contains(document.activeElement))) { el.innerHTML = shutHtml(r); shutBind(r); } }
function shutForRoute(r) { // Platzhalter, füllt sich nach dem Laden selbst
  if (!isWalk() || r.kind !== 'w') return '';
  requestAnimationFrame(() => { shutBind(r); shutLoad(r).then(() => shutDraw(r)); });
  return `<div id="shutBox">${shutHtml(r)}</div>`;
}
async function shutLoad(r) {
  const b = boxOf([r.ll]); await gridReady;
  const [ways, ch] = await Promise.all([Promise.all(keysFor(b[0] - 0.25, b[1] - 0.25, b[2] + 0.25, b[3] + 0.25).map(loadWays)), loadCH(b), loadSnow(r)]);
  shutMissing = !ch; waysMissing = ways.includes(undefined); drawShut(); return ch && !waysMissing;
}
/* Fürs PDF: Zeilen und ob abgeraten wird */
function shutPdf(r) {
  const start = tripStart(), l = shutOn(r, start), s = snowState(r, start);
  return [l.some((x) => x.lv === 'stop') || s?.lv === 'stop', [...(shutMissing ? [t('shutChFail')] : []), ...(waysMissing ? [t('shutWayFail')] : []), `${t('shutWhen')}: ${fmtDate(+start)}, ${clockTime(+start)}`, ...l.slice(0, 5).map((x) => `${x.c.n || t('shutPart')}: ${x.why}`), ...(s ? [s.text] : []), t('shutUnknown')]];
}
/* Vor der Aufnahme noch einmal mit der echten Uhrzeit prüfen */
async function shutGate(r) {
  if (area === 'ski' && r?.kind === 'p' && openSt('run', r.id) === 'closed') return new Promise((done) => { // geschlossene Piste: nachfragen statt losschicken
    openDialog(`<h2>${t('pisteShut')}</h2><div class="law stop"><p>${t('pisteShutText')}</p></div><button class="btn wide" id="shutNo">${t('lawBack')}</button><button class="btn alt wide" id="shutGo">${t('shutGateGo')}</button>`);
    $('shutNo').onclick = () => { closeDialog(); done(false); }; $('shutGo').onclick = () => { closeDialog(); done(true); };
  });
  if (!isWalk() || !r) return true;
  const ch = await Promise.race([shutLoad(r).catch(() => false), new Promise((ok) => setTimeout(() => ok(!inCH(boxOf([r.ll]))), 5000))]); // false: die Schweizer Sperren fehlen
  const now = new Date(), stops = shutOn(r, now).filter((s) => s.lv === 'stop'), snow = snowState(r, now), bad = stops.length || snow?.lv === 'stop'; if (!bad && ch) return true;
  return new Promise((done) => {
    openDialog(`<h2>${t(stops.length ? 'shutTitleStop' : bad ? 'shutTitleSnow' : 'shutGateMiss')}</h2><div class="law shut ${bad ? 'stop' : 'warn'}">${stops.length ? `<ul class="shutl">${stops.slice(0, 5).map(shutRow).join('')}</ul>` : ''}${snow?.lv === 'stop' ? `<p>❄️ ${esc(snow.text)}</p>` : ''}${ch ? '' : `<p>${t(waysMissing ? 'shutWayFail' : 'shutChFail')}</p>`}</div>
      <button class="btn wide" id="shutNo">${t('lawBack')}</button><button class="btn alt wide" id="shutGo">${t(bad ? 'lawGo' : 'shutGateGo')}</button>`);
    $('shutNo').onclick = () => { closeDialog(); done(false); }; $('shutGo').onclick = () => { closeDialog(); done(true); };
  });
}

/* ---------- Karte ---------- */
function drawShut() { // gesperrte Abschnitte rot, übrige Wege fein gestrichelt
  if (!mapReady) return;
  const on = isWalk() && map.getZoom() >= 10.5, z = map.getZoom(), g = map.getBounds(), b = [g.getWest(), g.getSouth(), g.getEast(), g.getNorth()], start = tripStart(), shut = [], paths = [];
  if (on) for (const [id, c] of SHUT) if (boxHit(c.b, b)) { const s = shutState(c, start); if (s && s.lv === 'stop') for (const l of c.lines) shut.push(lineF(l, { id })); }
  if (on && z >= 12) for (const p of PATHS.values()) for (const l of p.lines) if (boxHit(l.b, b)) paths.push(lineF(l.ll));
  map.getSource('shut').setData(fc(shut)); map.getSource('paths').setData(fc(paths));
}
function shutInfo(id) {
  const c = SHUT.get(id), s = c && shutState(c, tripStart()); if (!s) return;
  openDialog(`<h2>⛔ ${esc(c.n || t('shutPart'))}</h2><p>${esc(s.why)}</p>${c.x && c.k === 'ch' ? `<p class="mut">${esc(c.x)}</p>` : ''}${c.w ? `<p>${esc(c.w)}</p>` : ''}<p class="small">${shutSrc(c)}</p><button class="btn wide" id="shutOk">${t('close')}</button>`);
  $('shutOk').onclick = closeDialog;
}

/* ---------- Umweg ---------- */
/* Gesperrte und schwere Abschnitte im Wegenetz des Planers eintragen */
function markNet(G, start, hours) {
  const b = G.box; Planner.unmark(G);
  for (const p of PATHS.values()) for (const l of p.hard) if (boxHit(l.b, b)) Planner.mark(G, [l.ll], (e) => { e.sac = Math.max(e.sac, Planner.SAC[l.osm] || 0); });
  for (const c of SHUT.values()) if (boxHit(c.b, b) && shutWithin(c, start, hours)) Planner.mark(G, c.lines, (e) => { e.shut = true; });
}
async function detourGo(r) {
  const start = tripStart(), l = shutOn(r, start).filter((s) => s.lv === 'stop' && s.d0 !== null); if (!l.length) return;
  openDialog(`<h2>↪ ${t('shutWayBusy')}</h2><div class="bar"><i style="width:60%"></i></div>`); await new Promise((ok) => setTimeout(ok, 40));
  let n = null;
  try {
    const d0 = Math.min(...l.map((s) => s.d0)), d1 = Math.max(...l.map((s) => s.d1)), mid = lineAt(r, (d0 + d1) / 2 - 200, (d0 + d1) / 2 + 200)[0] || r.ll[r.dist.findIndex((d) => d >= (d0 + d1) / 2)], reach = Math.min(14, Math.max(6, (d1 - d0) / 1000 + 4));
    const G = await walkNet(mid.map((v) => +v.toFixed(4)), reach); markNet(G, start, expectedH(r) * (r.loop ? 1 : 2));
    n = Planner.detour(G, r, d0, d1, { area: isWalk() ? area : 'wandern', level: Math.max(levelOf(), Math.min(4, r.grade)) });
  } catch (e) { console.error(e); }
  closeDialog();
  const none = () => { openDialog(`<h2>${t('shutNoWay')}</h2><p>${t('shutNoWayText')}</p><button class="btn wide" id="shutOk">${t('close')}</button>`); $('shutOk').onclick = closeDialog; };
  if (!n) return none();
  const names = [...new Set(l.map((s) => s.c.n).filter(Boolean))].slice(0, 2).join(', '), base = r.orig || r;
  const rt = { id: 'plan', plan: 'walk', kind: 'w', area, name: t('shutWayName', { p: title(base) }), place: r.place || { name: title(base), c: r.ll[0] }, ll: n.ll, alts: n.alts, extra: [], loop: r.loop, osm: null, ask: r.ask || null, via: r.via || '', pois: [], brk: r.brk || false, pause: r.pause || null, startOff: 0, miss: null, around: names || t('shutPart'), more: 0 };
  finishPlan(rt); rt.gain = gainOf(rt.alts); rt.top = Math.max(...rt.alts); analyse(rt); rt.grade = Math.max(rt.grade, Math.min(4, n.sac));
  if (shutOn(rt, start).some((s) => s.lv === 'stop' && l.some((q) => q.id === s.id))) return none(); // führt immer noch durch die Sperre
  const h0 = expectedH(r); rt.planH = expectedH({ ...rt, planH: 0 }) + (rt.brk ? 0.75 : 0); rt.walkH = rt.planH; rt.more = rt.planH - h0; rt.hardWay = rt.more > Math.max(1.5, h0 * 0.5) || rt.grade > Math.max(levelOf(), r.grade) || rt.gain > r.gain + 500; rt.orig = r.orig || (r.plan ? null : { name: r.name, ref: r.ref, from: r.from, to: r.to });
  focus = { name: rt.place.name, c: rt.place.c }; savePlan(rt); showPlan(rt);
}
const detourNote = (r) => (r.around ? `<p class="okbox">↪ ${t('shutWayNote', { p: esc(r.around), m: (r.more < 0 ? '−' : '+') + fmtDur(Math.abs(r.more) * 3600000) })}</p>` : '');
