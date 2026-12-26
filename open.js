'use strict';
/* Was ist heute offen? Zeigt die Meldungen aus status.js auf der Karte, in der Liste und bei jeder Piste.
   Geprüft wird beim Öffnen und stündlich. Ohne aktuelle Meldung heißt es immer „unbekannt“, nie „offen“. */
const OPEN_EVERY = 3600000, OPEN_RETRY = 5 * 60000, OPEN_SNOW = 20; // ab 20 cm Neuschnee oder Lawinenstufe 4 der Hinweis auf Sperrungen
let openNow = null, openBusy = false; // {c, at, live, area, law}

const openValid = () => openNow && Date.now() - openNow.at < (openNow.live || openNow.area?.ok ? OPEN_EVERY : OPEN_RETRY);
/* 'open' | 'closed' | 'unknown', null wenn es für die Gegend keine einzelnen Meldungen gibt */
function openSt(kind, id) { return openNow?.live && Date.now() - openNow.at < 2 * OPEN_EVERY ? openNow.live[kind].get(id) || 'unknown' : null; }

/* Nach jedem Zeichnen der Karte: passt der geladene Stand noch zu Ort und Uhrzeit? */
async function openWatch() {
  if (area !== 'ski' || openBusy || !mapReady || map.getZoom() < 10.5 || !lastList.length) return;
  const c = focus && map.getBounds().contains(focus.c) ? focus.c : map.getCenter().toArray();
  if (openValid() && hav(openNow.c, c) < 5000) return;
  openBusy = true; if (openNow && hav(openNow.c, c) >= 5000) openNow = null;
  let next = { c, live: null, area: null, law: 0 };
  try {
    const box = [c[0] - 0.2, c[1] - 0.15, c[0] + 0.2, c[1] + 0.15], hit = (b) => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3];
    const ps = [...ROUTES.values()].filter((r) => r.kind === 'p' && hit(r.b)), ls = [...LIFTS.values()].filter((l) => hit(l.b));
    const [live, near] = await Promise.all([Status.load(c, ps, ls).then(async (l) => [l, await Status.area(c, l?.main)]), loadLaw()]).then(([l]) => l); // main: das Gebiet, aus dem die Einzelmeldungen stammen
    next = { c, live, area: near, law: near ? lawAt([[near.r.location.lon, near.r.location.lat]]).lv : 0 };
    if (near?.d) openRemember(near.r.id, near.d);
  } catch (e) { console.error(e); }
  openNow = { ...next, at: Date.now() }; openBusy = false;
  refreshRoutes(); if (mode === 'map' && selected && !selected.plan) renderDetail();
}

/* ---------- Was hat sich geändert? ----------
   Verglichen wird mit dem letzten Tag, an dem dieses Handy das Gebiet geladen hat. */
const openItems = (d) => [...(d.slopes || []), ...(d.lifts || [])].filter((x) => x.id && (x.status === 'open' || x.status === 'closed' || x.status === 'preparation'));
function openRemember(id, d) {
  const all = store.get('sr.open', {}), old = all[id], day = Status.wall(Date.parse(d.fetched_at)).day, items = openItems(d);
  const now = { day, open: items.filter((x) => x.status === 'open').map((x) => x.id), shut: items.filter((x) => x.status !== 'open').map((x) => x.id) };
  all[id] = { now, prev: !old ? null : old.now.day === day ? old.prev : old.now };
  const keep = Object.entries(all).sort((a, b) => (a[1].now.day < b[1].now.day ? 1 : -1)).slice(0, 12); // nur die zuletzt besuchten Gebiete
  store.set('sr.open', Object.fromEntries(keep));
}
function openChanges(id, d) {
  const prev = store.get('sr.open', {})[id]?.prev; if (!prev) return null;
  const was = { open: new Set(prev.open), shut: new Set(prev.shut) }, items = openItems(d);
  return { day: prev.day, open: items.filter((x) => x.status === 'open' && was.shut.has(x.id)), shut: items.filter((x) => x.status !== 'open' && was.open.has(x.id)) };
}
const openName = (x) => { const ref = String(x.ref || '').trim(), n = String(x.name || '').trim(); return !ref || ref === '0' || ref.length > 5 || n.split(/\s+/).includes(ref) ? n : `${ref} ${n}`.trim(); };
const openNames = (l) => esc(l.slice(0, 8).map(openName).join(', ')) + (l.length > 8 ? ' ' + t('openMore', { n: l.length - 8 }) : '');

/* ---------- Anzeige ---------- */
function openSources(r) { // Quellen, die genannt werden wollen
  const l = (r?.source_details?.conditions || []).filter((x) => x.attribution_required !== false && /^https:\/\//.test(x.url || ''));
  return `<p class="hint">${t('planSrc')} <a href="https://liftradar.eu/" target="_blank" rel="noopener">LiftRadar</a> (CC BY 4.0)${l.map((x) => ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(new URL(x.url).hostname.replace(/^www\./, ''))}</a>`).join('')}</p>`;
}
function openCard() {
  if (!openNow) return openBusy ? `<div class="card"><p class="mut">${t('openLoading')}</p></div>` : '';
  const { area: A, live } = openNow, r = A?.r;
  if (r && !A.ok && !A.d) return `<p class="warn"><b>${esc(r.name)}:</b> ${t('openNone')}</p>${live ? `<p class="hint">${t('openLegend')}</p>` : ''}`; // nur die Nachbargebiete haben gemeldet
  if (!r) return live ? `<div class="card stack"><p>${t('openAsOf', { t: stamp(live.at) })}</p><p class="hint">${t('openLegend')}</p>${openSources(r)}</div>` : `<p class="warn">${t('openNone')}</p>`;
  const count = (list, sum) => (list?.some((x) => x.status !== 'unknown') ? { a: list.filter((x) => x.status === 'open').length, b: list.filter((x) => x.status !== 'unknown').length } : A.ok && sum?.total > 0 && Number.isFinite(sum.open) ? { a: sum.open, b: sum.total } : null);
  const runs = count(A.d?.slopes, r.slopes), lifts = count(A.d?.lifts, r.lifts), shut = runs ? runs.b - runs.a : 0, ch = A.d && openChanges(r.id, A.d);
  const at = Date.parse(A.d ? A.d.updated_at || A.d.fetched_at : r.checked_at), old = Status.wall(at).day < Status.wall(Date.now()).day; // Meldung von gestern
  const fresh = A.ok ? Math.max(0, +r.snow?.fresh_cm || 0) : 0, lv = openNow.law || (A.ok ? r.avalanche?.danger_level || 0 : 0), risky = shut > 0 && (fresh >= OPEN_SNOW || lv >= 4);
  const gone = (A.d?.slopes || []).filter((x) => x.status === 'closed' || x.status === 'preparation'); // auch die, die auf der Karte keine Nummer haben
  const cond = [fresh ? t('openFresh', { n: fmtN(fresh) }) : '', risky && lv ? t('openAval', { n: lv }) : ''].filter(Boolean).join(' · ');
  return `<div class="card stack">
    <div><b>${t(old ? 'openTitleOld' : 'openTitle', { n: esc(r.name) })}</b><br>${[runs && t('openRuns', runs), lifts && t('openLifts', lifts)].filter(Boolean).join(' · ') || t('planUnk')}<br><span class="small mut">${t('openAsOf', { t: stamp(at) })}</span></div>
    ${old ? `<p class="warn">${t('openOld')}</p>` : ''}
    ${ch?.open.length ? `<p>🟢 <b>${t('openNew', { d: fmtDate(Date.parse(ch.day)) })}:</b> ${openNames(ch.open)}</p>` : ''}
    ${ch?.shut.length ? `<p>⛔ <b>${t('openGone', { d: fmtDate(Date.parse(ch.day)) })}:</b> ${openNames(ch.shut)}</p>` : ''}
    ${risky ? `<p class="warn">❄️ <b>${cond}.</b> ${t('openWhy', { n: shut })}</p>` : cond ? `<p>❄️ ${cond}</p>` : ''}
    ${gone.length ? `<details><summary>${t('openShutList', { n: gone.length })}</summary><p class="small">${esc(gone.map(openName).join(', '))}</p></details>` : ''}
    <p class="hint">${t(live ? 'openLegend' : 'openSumOnly')}</p>${openSources(r)}</div>`;
}
const openForList = () => (area === 'ski' ? openCard() : '');
function openTag(r) { // in der Liste
  const s = area === 'ski' && r.kind === 'p' ? openSt('run', r.id) : null;
  return s ? ` <span class="tag ${s === 'open' ? 'fit' : s === 'closed' ? 'hard' : ''}">${t(s === 'open' ? 'openIs' : s === 'closed' ? 'planShut' : 'planUnk')}</span>` : '';
}
function openForRoute(r) { // bei einer einzelnen Piste
  if (area !== 'ski' || r.kind !== 'p') return '';
  const s = openSt('run', r.id), at = openNow?.live ? ' ' + t('openAsOf', { t: stamp(openNow.live.at) }) : '';
  return (s === 'open' ? `<p class="okbox">✓ ${t('openIs')}.${at}</p>` : s === 'closed' ? `<p class="warn bad">${t('openRunShut')}${at}</p>` : `<p class="warn">${t('openRunUnk')}</p>`) + (s ? openSources(openNow.area?.r) : '');
}

/* Solange die App offen ist: stündlich nachsehen, auch für die Runde, die gerade gefahren wird */
let openRound = Date.now();
function openTick() {
  if (document.hidden && !rec) return;
  openWatch();
  const r = navRoute?.plan === 'ski' ? navRoute : selected?.plan === 'ski' ? selected : null;
  if (r && Date.now() - openRound > OPEN_EVERY) { openRound = Date.now(); recheck(r); }
}
function initOpen() { setInterval(openTick, 5 * 60000); document.addEventListener('visibilitychange', openTick); }
