'use strict';
/* Teilen, Freunde und Rangliste ohne Server: Alles Nötige steckt im Link hinter dem #.
   Dieser Teil der Adresse wird nicht an den Webserver übertragen. */

const LINK_BASE = 'https://k6wbzbd8rg-commits.github.io/skiroute/';
const linkUrl = (data) => (location.protocol === 'https:' ? location.origin + location.pathname : LINK_BASE) + '#s=' + packLink(data);
function packLink(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackLink(s) {
  try { const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return Array.isArray(d) ? d : null; } catch { return null; }
}

/* Links kommen von außen: nur gültige Werte annehmen */
const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const spot = (lon, lat) => (num(lon, 3.5, 18.5) && num(lat, 42.8, 49.2) ? [lon, lat] : null);
const lvl = (v) => (Number.isInteger(v) ? num(v, 1, 4) : null);

/* ---------- Route teilen ---------- */
/* Geplante Route: ['p', Bereich, Ort, lon, lat, Können, Stunden, Vorliebe, Pause, Startlift, Durchgang, Können 2, Gruppe, Variante, Länge]
   Vorhandene Tour: ['t', Bereich, Id, lon, lat] */
function routeLink(r) {
  if (r.plan === 'ski' || r.plan === 'walk') { const a = r.ask; return linkUrl(['p', r.area, r.place.name, ...r.place.c, a.level, a.hours, a.pref, a.brk ? 1 : 0, a.start, a.seed, a.level2, r.group || 0, a.at || 0, r.len]); }
  return linkUrl(['t', r.plan ? r.area : area, r.id, +r.ll[0][0].toFixed(4), +r.ll[0][1].toFixed(4)]);
}
const canShare = (r) => (r.plan === 'ski' || r.plan === 'walk' ? !!r.ask : true); // vor diesem Update gespeicherte Routen haben noch keine Angaben
const shareBtn = (r) => (canShare(r) ? `<button class="btn alt wide" id="dShare">🔗 ${t('shareRoute')}</button>` : '');
function bindShare(r) {
  if (!$('dShare')) return;
  $('dShare').onclick = () => {
    const h = fmtDur((r.plan === 'match' ? r.fullH : expectedH(r)) * 3600000);
    let text = r.plan === 'ski' ? t('shareSki', { p: r.place.name, t: h, d: fmtDist(r.stat.runM), l: r.stat.lifts }) : t('shareTour', { p: title(r), d: fmtDist(r.len), u: fmtN(r.gain), t: h });
    if (r.other) text += ` ${t('famMeet')}: ${r.pause.name}.`;
    sendLink(title(r), text, routeLink(r));
  };
}
async function sendLink(name, text, url) {
  if (navigator.share) { try { await navigator.share({ title: name, text, url }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(t('shareCopied')); return true; } catch {}
  openDialog(`<h2>${t('shareManual')}</h2><textarea id="lnk" rows="5" readonly>${esc(text + '\n' + url)}</textarea><button class="btn wide" id="lnkOk">${t('close')}</button>`);
  $('lnk').onclick = () => $('lnk').select(); $('lnkOk').onclick = closeDialog;
  return true;
}

/* Link öffnen. Liefert true, wenn einer da war. */
let linkOpened = false; // dann fragt die App erst später nach einer abgebrochenen Aufnahme, gesichert bleibt sie
function openLink(href) {
  const m = /#s=([\w-]+)/.exec(href); if (!m) return false;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const d = unpackLink(m[1]);
  if (rec) { toast(t('recNote')); return true; } // laufende Aufnahme nicht stören
  const ok = d && ({ p: openPlanLink, t: openTourLink, f: openFriendLink })[d[0]]?.(d);
  if (ok) linkOpened = true; else toast(t('shareBad'), 6000);
  return !!ok;
}
async function mapLoaded() { for (let i = 0; i < 150 && !mapReady; i++) await new Promise((r) => setTimeout(r, 100)); await placesReady; return mapReady && !!PLACES; }
function useArea(a) { selected = null; setSel(null); area = a; profile.area = a; saveProfile(); renderAreas(); showTab('map'); }
const loadingDialog = () => openDialog(`<h2>${t('shareLoading')}</h2><div class="bar"><i style="width:40%"></i></div>`);
function linkFailed() { closeDialog(); toast(t('shareGone'), 7000); if (!profile.onboarded) onboarding(0); }

function openPlanLink([, a, place, lon, lat, level, hours, pref, brk, start, seed, level2, group, at, len]) {
  const c = spot(lon, lat), ski = a === 'ski', prefs = PLAN_PREFS[ski ? 'ski' : 'walk'], v = Array.isArray(at) ? at : null;
  if (!['ski', 'wandern', 'trail'].includes(a) || !c || !lvl(level) || !num(hours, 1, 8) || !prefs.includes(pref) || !Number.isInteger(num(seed, 1, 999))) return false;
  if (ski ? !str(start, 40) : !v || !Number.isInteger(num(v[0], 1, 99)) || !Number.isInteger(num(v[1], 0, 9)) || !num(v[2], 0.5, 2)) return false;
  (async () => {
    loadingDialog(); useArea(a); if (!(await mapLoaded())) return linkFailed();
    planQ = { area: a, place: { name: str(place, 60) || '?', c }, level, hours, pref, brk: brk === 1, start: ski ? str(start, 40) : null, starts: null, seed, two: ski && !!lvl(level2), level2: lvl(level2) || 1, at: v };
    await runPlan();
    if (!selected?.plan) return;
    if (group === 1 && selected.other) { const n = swapGroup(selected); savePlan(n); showPlan(n); }
    if (!(Math.abs(selected.len - len) <= len * 0.02)) toast(t('shareDiffers'), 7000);
  })();
  return true;
}
function openTourLink([, a, id, lon, lat]) {
  const c = spot(lon, lat); if (!AREAS[a]?.kinds.length || !/^[a-z]\w{1,20}$/.test(id) || !c) return false;
  (async () => {
    loadingDialog(); useArea(a); if (!(await mapLoaded())) return linkFailed();
    await Promise.all([loadBox(c[0] - 0.3, c[1] - 0.3, c[0] + 0.3, c[1] + 0.3), loadChunk('long')]);
    if (!ROUTES.has(id)) return linkFailed();
    closeDialog(); openRoute(id);
  })();
  return true;
}

/* ---------- Freunde und Rangliste ---------- */
/* Einladung: ['f', Id, Name, Saison, Tage, Abfahrt, Aufstieg, Zeitpunkt] */
const RANKS = ['days', 'down', 'up']; // bewusst kein Tempo: Das würde zum Rasen verleiten
const seasonOf = (ms) => { const d = new Date(ms); return d.getFullYear() - (d.getMonth() < 8 ? 1 : 0); }; // Saison ab September
let rankBy = 'days';
function myId() { if (!profile.fid) { profile.fid = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(36).padStart(2, '0')).join(''); saveProfile(); } return profile.fid; }
function myStats(now = Date.now()) {
  const s = { season: seasonOf(now), down: 0, up: 0 }, days = new Set();
  for (const x of store.get('sr.tours', [])) {
    if (x.sim || seasonOf(x.date) !== s.season) continue;
    days.add(new Date(x.date).toDateString()); if (x.area === 'ski') s.down += x.runVert || 0; else s.up += x.up || 0;
  }
  return { ...s, days: days.size };
}
const friends = () => store.get('sr.friends', []);
const rankVal = (s, k = rankBy) => (k === 'days' ? fmtN(s.days) : fmtN(s[k]) + ' m');
function friendsCard() {
  const now = seasonOf(Date.now()), all = [{ ...myStats(), me: true, name: profile.name || t('frYou') }, ...friends()];
  const cur = all.filter((x) => x.season === now).sort((a, b) => b[rankBy] - a[rankBy]), old = all.filter((x) => x.season !== now);
  const pos = (x) => 1 + cur.filter((y) => y[rankBy] > x[rankBy]).length; // gleiche Werte, gleicher Platz
  const row = (x, p) => `<li class="${x.me ? 'me' : ''}"><b>${p}</b><span>${esc(x.name || t('frFriend'))}${x.me && profile.name ? ` (${t('frYou')})` : ''}${x.me ? '' : `<small>${p === '–' ? t('frOld') : t('frAsOf', { d: fmtDate(x.at) })}</small>`}</span><span class="v">${p === '–' ? '' : rankVal(x)}</span>${x.me ? '<span></span>' : `<button class="icon" data-rm="${esc(x.id)}" aria-label="${esc(t('frRemove', { n: x.name || t('frFriend') }))}">✕</button>`}</li>`;
  return `<div class="card stack" id="frCard"><h3>🏆 ${t('frTitle')}</h3>
    ${all.length > 1 ? `<div class="seg">${RANKS.map((k) => `<button data-by="${k}" aria-pressed="${k === rankBy}">${t('frBy_' + k)}</button>`).join('')}</div><p class="hint">${t('frNote_' + rankBy)}</p>
    <ol class="rank">${cur.map((x) => row(x, pos(x))).join('')}${old.map((x) => row(x, '–')).join('')}</ol>` : `<p class="mut">${t('frEmpty')}</p>`}
    <button class="btn wide" id="frInvite">${t('frInvite')}</button>
    <div class="row" style="flex-wrap:nowrap"><input type="text" id="frLink" placeholder="${t('frPaste')}" aria-label="${t('frPaste')}" autocomplete="off"><button class="btn alt" id="frOpen">${t('frOpen')}</button></div>
    <p class="hint">${t('frHow')}</p></div>`;
}
let rmArm = null;
function bindFriends() {
  $('frCard').querySelectorAll('[data-by]').forEach((b) => (b.onclick = () => { rankBy = b.dataset.by; renderLog(); }));
  $('frCard').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => {
    if (rmArm !== b.dataset.rm) { rmArm = b.dataset.rm; return toast(t('resetConfirm')); }
    rmArm = null; store.set('sr.friends', friends().filter((f) => f.id !== b.dataset.rm)); renderLog();
  }));
  $('frInvite').onclick = () => (profile.name ? invite() : askName(invite));
  $('frOpen').onclick = () => { if (!openLink($('frLink').value)) toast(t('shareBad')); };
}
function invite() { const s = myStats(); return sendLink('SkiRoute', t('frText'), linkUrl(['f', myId(), profile.name, s.season, s.days, s.down, s.up, Date.now()])); }
function askName(then) {
  openDialog(`<h2>${t('yourName')}</h2><p class="mut">${t('frNeedName')}</p><input type="text" id="frName" maxlength="40" aria-label="${t('yourName')}"><button class="btn wide" id="frNameOk">${t('frInvite')}</button><button class="btn alt wide" id="frNameX">${t('cancel')}</button>`);
  $('frNameX').onclick = closeDialog;
  $('frNameOk').onclick = () => { const n = $('frName').value.trim(); if (!n) return $('frName').focus(); profile.name = n; saveProfile(); renderAvatar(); closeDialog(); if (tabNow === 'log') renderLog(); then(); };
}
function openFriendLink([, id, name, season, days, down, up, at]) {
  const f = { id: str(id, 24), name: str(name, 40), season: num(season, 2020, 2100), days: num(days, 0, 366), down: num(down, 0, 1e7), up: num(up, 0, 1e7), at: num(at, 1.6e12, Date.now() + 864e5) };
  if (!/^\w{8,24}$/.test(f.id) || [f.season, f.days, f.down, f.up, f.at].some((v) => v === null)) return false;
  if (f.id === profile.fid) { toast(t('frOwn'), 6000); if (!profile.onboarded) onboarding(0); return true; }
  const n = f.name || t('frFriend');
  const add = () => {
    const list = friends(), i = list.findIndex((x) => x.id === f.id);
    if (i < 0) list.push(f); else if (list[i].at < f.at) list[i] = f; // ältere Links überschreiben keinen neueren Stand
    store.set('sr.friends', list); showTab('log'); toast(t('frAdded', { n }));
  };
  openDialog(`<h2>${esc(t('frInvites', { n }))}</h2>
    <div class="stats">${RANKS.map((k) => `<div class="stat"><b>${rankVal(f, k)}</b><span>${t('frBy_' + k)}</span></div>`).join('')}</div>
    ${profile.name ? '' : `<label class="f">${t('yourName')}<input type="text" id="frName" maxlength="40"></label>`}
    <button class="btn wide" id="frYes">${t('frAccept')}</button><button class="btn alt wide" id="frAdd">${t('frOnly')}</button><button class="btn alt wide" id="frNo">${t('cancel')}</button><p class="hint">${t('frHow')}</p>`);
  const done = () => { closeDialog(); if (!profile.onboarded) onboarding(0); };
  $('frYes').onclick = async () => {
    if (!profile.name) { const v = $('frName').value.trim(); if (!v) { $('frName').focus(); return toast(t('frNeedName')); } profile.name = v; saveProfile(); renderAvatar(); }
    closeDialog(); add(); await invite(); if (!profile.onboarded && $('dlg').hidden) onboarding(0);
  };
  $('frAdd').onclick = () => { add(); done(); };
  $('frNo').onclick = done;
  return true;
}
