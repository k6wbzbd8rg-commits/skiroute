'use strict';
/* Teilen, Freunde und Rangliste ohne Server: Alles Nötige steckt im Link hinter dem #.
   Dieser Teil der Adresse wird nicht an den Webserver übertragen. */

const linkUrl = (data, nums) => shareBase() + '#s=' + packLink(data) + (nums ? '.' + packNums(nums) : '');
function packLink(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackLink(s) {
  try { const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return Array.isArray(d) ? d : null; } catch { return null; }
}
/* Ganze Zahlen platzsparend: je Zeichen 5 Bit, kleine Zahlen brauchen nur ein Zeichen */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function packNums(a) {
  let s = ''; for (let v of a) { v = v < 0 ? -v * 2 - 1 : v * 2; for (;;) { const r = v % 32; v = Math.floor(v / 32); s += ABC[r + (v ? 32 : 0)]; if (!v) break; } }
  return s;
}
function unpackNums(s) {
  const out = []; let v = 0, m = 1;
  for (const c of s) { const x = ABC.indexOf(c); v += (x % 32) * m; if (x >= 32) m *= 32; else { out.push(v % 2 ? -(v + 1) / 2 : v / 2); v = 0; m = 1; } }
  return out;
}
/* Linie mit Höhen als Abstände von Punkt zu Punkt */
function packLine(ll, alts) { const out = []; let x = 0, y = 0, z = 0; ll.forEach((p, i) => { const a = Math.round(p[0] * 1e5), b = Math.round(p[1] * 1e5), c = Math.round(alts[i]); out.push(a - x, b - y, c - z); x = a; y = b; z = c; }); return out; }
function unpackLine(n) {
  const ll = [], alts = []; let x = 0, y = 0, z = 0; if (n.length < 6 || n.length % 3) return null;
  for (let i = 0; i < n.length; i += 3) { x += n[i]; y += n[i + 1]; z += n[i + 2]; if (!spot(x / 1e5, y / 1e5) || num(z, -100, 5000) === null) return null; ll.push([x / 1e5, y / 1e5]); alts.push(z); }
  return { ll, alts };
}

/* Links kommen von außen: nur gültige Werte annehmen */
const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const spot = (lon, lat) => (num(lon, 3.5, 18.5) && num(lat, 42.8, 49.2) ? [lon, lat] : null);
const lvl = (v) => (Number.isInteger(v) ? num(v, 1, 4) : null);

/* ---------- Route teilen ---------- */
/* Der Link enthält die fertige Route, damit sie nach Updates der App und bei anderen gesperrten Liften dieselbe bleibt.
   Skirunde: ['s', Ort, lon, lat, Angaben, Gruppe, Treffpunkt] und je Gruppe die Zahlenliste aus planner.js
   Fußweg:   ['w', Bereich, Ort, lon, lat, Angaben, über, Höhenmeter, Stunden, fehlendes Ziel] und die Linie
   Vorhandene Tour: ['t', Bereich, Id, lon, lat] */
function routeLink(r) {
  if (r.plan === 'ski') {
    const [a, b] = r.group ? [r.other, r] : [r, r.other], m = r.meet, n = Math.round;
    return linkUrl(['s', noPlace(r) ? '' : r.place.name, ...(noPlace(r) ? r.place.c.map((v) => +v.toFixed(2)) : r.place.c), r.ask, /* eigener Standort: nur ungefähr */ r.group || 0, b ? [m.type, m.name || '', ...m.c, n(m.a.d), n(m.a.t), n(m.b.d), n(m.b.t)] : 0], [a.code.length, ...a.code, ...(b ? b.code : [])]);
  }
  if (r.plan === 'walk') return linkUrl(['w', r.area, noPlace(r) ? '' : r.place.name, ...(noPlace(r) ? r.ll[0] : r.place.c), r.ask, r.via, r.gain, +r.walkH.toFixed(3), r.miss || 0, r.maxSac || 0, r.ll.length], packLine(r.ll, r.alts)); // Punktzahl: erkennt abgeschnittene Links
  return linkUrl(['t', r.plan ? r.area : area, r.id, +r.ll[0][0].toFixed(4), +r.ll[0][1].toFixed(4)]);
}
const noPlace = (r) => !r.place?.name || r.place.name === t('yourLocation') || r.place.name === t('sharedRoute'); // der eigene Standort bleibt privat
const canShare = (r) => (r.plan === 'ski' || r.plan === 'walk' ? !!r.ask && (r.plan === 'walk' ? !!r.walkH : !!r.code) : true); // vor diesem Update gespeicherte Routen haben noch keine Angaben
const shareBtn = (r) => (canShare(r) ? `<button class="btn alt wide" id="dShare">🔗 ${t('shareRoute')}</button>` : '');
function bindShare(r) {
  if (!$('dShare')) return;
  $('dShare').onclick = () => {
    const h = fmtDur((r.plan === 'match' ? r.fullH : totalH(r)) * 3600000);
    let text = r.plan === 'ski' ? t('shareSki', { p: noPlace(r) ? r.steps.find((x) => x.name)?.name || APP.name : r.place.name, t: h, d: fmtDist(r.stat.runM), l: r.stat.lifts }) : t('shareTour', { p: title(r), d: fmtDist(r.len), u: fmtN(r.gain), t: h });
    if (r.other) text += ` ${t('famMeet')}: ${r.pause.name}${r.at ? `, ${t('about', { t: `${fmtDate(r.at)} ${atH(r, meetAtH(r))}` })}` : ''}.`;
    if (r.kind === 's' || r.kind === 'n') text += ` ${t('shareLaw')}`;
    sendLink(title(r), text, routeLink(r));
  };
}
async function sendLink(name, text, url) {
  if (navigator.share) { try { await navigator.share({ title: name, text, url }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  text = text.replace(/\s{2,}/g, ' '); try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(t('shareCopied')); return true; } catch {}
  openDialog(`<h2>${t('shareManual')}</h2><textarea id="lnk" rows="5" readonly>${esc(text + '\n' + url)}</textarea><button class="btn wide" id="lnkOk">${t('close')}</button>`);
  $('lnk').onclick = () => $('lnk').select(); $('lnkOk').onclick = () => { closeDialog(); if (!isOnboarded()) onboarding(0); };
  return true;
}

/* Link öffnen. Liefert true, wenn einer da war. */
let linkOpened = false; // dann fragt die App erst später nach einer abgebrochenen Aufnahme, gesichert bleibt sie
function openLink(href) {
  const m = /#s=([\w-]+)(?:\.([\w-]+))?/.exec(href);
  if (!m) { if (!/#s=/.test(href)) return false; if (location.hash) history.replaceState(null, '', location.pathname + location.search); toast(t('shareBad'), 6000); return false; }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const d = unpackLink(m[1]);
  if (rec) { toast(t('linkBusy'), 7000); return true; } // laufende Aufnahme nicht stören
  const sport = d && (d[0] === 's' ? 'ski' : 'wt'.includes(d[0]) ? d[1] : null); // Sportart der anderen App: Link dort öffnen, auch alte Links von vor der Teilung
  if (sport && Object.hasOwn(AREAS, sport) && !isMine(sport)) { location.replace(appUrl(OTHER) + m[0]); return true; }
  const by = new Map([['s', openSkiLink], ['w', openWalkLink], ['t', openTourLink], ['f', openFriendLink], ['a', openFamilyLink]]), ok = d && by.get(d[0])?.(d, unpackNums(m[2] || ''));
  if (ok) linkOpened = true; else toast(t('shareBad'), 6000);
  return !!ok;
}
async function mapLoaded() { for (let i = 0; i < 150 && !mapReady; i++) await new Promise((r) => setTimeout(r, 100)); startPlaces(); await placesReady; return mapReady && !!PLACES; }
function useArea(a) { selected = null; setSel(null); setArea(a); showTab('map'); }
const loadingDialog = () => openDialog(`<h2>${t('shareLoading')}</h2><div class="bar"><i style="width:40%"></i></div>`);
function linkFailed() { closeDialog(); toast(t('shareGone'), 7000); if (!isOnboarded()) onboarding(0); }

/* Angaben prüfen; was fehlt oder unbekannt ist, bekommt einen üblichen Wert */
function readAsk(a, area, place, c) {
  a = a && typeof a === 'object' ? a : {}; const known = PLAN_PREFS[area === 'ski' ? 'ski' : 'walk'], prefs = Array.isArray(a.prefs) ? known.filter((p) => a.prefs.includes(p)) : [], level = lvl(a.level) || 2, level2 = lvl(a.level2);
  return { area, place: { name: str(place, 60) || t('sharedRoute'), c }, level, hours: num(a.hours, 1, 8) || 4, prefs, brk: !!a.brk, start: str(a.start, 40) || null, at: num(a.at, 1.7e12, 4e12), starts: null, seed: Number.isInteger(num(a.seed, 1, 999)) ? a.seed : 1, two: !!level2, level2: level2 || Math.max(1, level - 1) };
}
async function openShared(area, make) {
  loadingDialog(); useArea(area); if (!(await mapLoaded())) return linkFailed();
  let r = null; try { r = await make(); } catch (e) { console.error(e); }
  if (!r) return linkFailed();
  for (const x of [r, r.other]) if (x) { x.shared = true; if (x.place.name === t('sharedRoute')) x.name = t('sharedRoute'); } // ohne Ortsnamen: neutraler Titel
  closeDialog(); focus = { name: r.place.name, c: r.place.c }; savePlan(r); showPlan(r); recheck(r);
}
function openSkiLink([, place, lon, lat, ask, group, meet], nums) {
  const c = spot(lon, lat), cut = 1 + nums[0]; if (!c || !(cut > 1 && cut <= nums.length)) return false;
  const q = readAsk(ask, 'ski', place, c); let m = null;
  if (meet) {
    if (!Array.isArray(meet) || !spot(meet[2], meet[3]) || meet.slice(4, 8).some((v) => num(v, 0, 3e5) === null) || meet.length !== 8) return false;
    m = { type: meet[0] === 'hut' ? 'hut' : 'lift', name: str(meet[1], 80), c: spot(meet[2], meet[3]), a: { d: meet[4], t: meet[5] }, b: { d: meet[6], t: meet[7] } };
  }
  openShared('ski', async () => {
    const G = await skiNet(c), a = Planner.restoreSki(G, nums.slice(1, cut), { level: q.level }); if (!a) return null;
    q.starts = curatedStarts(G, q.place);
    if (!m) return skiRoute({ ...q, two: false }, a);
    const b = Planner.restoreSki(G, nums.slice(cut), { level: q.level2 }); if (!b) return null;
    const r = groupRoutes({ ...q, two: true }, { a, b, meet: m }); return group === 1 ? swapGroup(r) : r;
  });
  return true;
}
function openWalkLink([, a, place, lon, lat, ask, via, up, h, miss, sac, n], nums) {
  const c = spot(lon, lat), line = unpackLine(nums);
  if (n !== undefined && line?.ll.length !== n) return false; // abgeschnitten; ältere Links nennen keine Punktzahl
  if (!['wandern', 'trail'].includes(a) || !c || !line || num(up, 0, 1e4) === null || !num(h, 0.05, 48)) return false;
  openShared(a, async () => {
    const near = (p) => Math.abs(p[1] - c[1]) < 0.25 && Math.abs(p[0] - c[0]) < 0.35 && nearestOnLine([p[0], p[1]], line.ll).d < 90;
    const pois = ['peak', 'hut'].flatMap((type) => PLACES[type + 's'].filter(near).map((p) => ({ name: p[2], ele: p[3], type })));
    return walkRoute(readAsk(ask, a, place, c), { ...line, via: str(via, 80), up, h, startOff: hav(c, line.ll[0]), miss: miss === 'peak' || miss === 'hut' ? miss : null, pois, sac: num(sac, 0, 9) || 0 });
  });
  return true;
}
function openTourLink([, a, id, lon, lat]) {
  const c = spot(lon, lat); if (typeof a !== 'string' || !Object.hasOwn(AREAS, a) || !AREAS[a].kinds.length || !/^[a-z]\w{1,20}$/.test(id) || !c) return false;
  (async () => {
    loadingDialog(); useArea(a); if (!(await mapLoaded())) return linkFailed();
    await Promise.all([loadBox(c[0] - 0.3, c[1] - 0.3, c[0] + 0.3, c[1] + 0.3), isWalk() ? loadWays('long') : loadChunk('long')]);
    if (!ROUTES.has(id)) return linkFailed();
    closeDialog(); openRoute(id);
  })();
  return true;
}

/* ---------- Freunde und Rangliste ---------- */
/* Einladung: ['f', Id, Name, Saison, Tage, Abfahrt, Aufstieg, Zeitpunkt] */
const RANKS = APP.ranks; // bewusst kein Tempo: Das würde zum Rasen verleiten
const seasonOf = (ms) => { const d = new Date(ms); return d.getFullYear() - (d.getMonth() < 8 ? 1 : 0); }; // Saison ab September
let rankBy = RANKS[0];
function myId() { if (!profile.fid) { profile.fid = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(36).padStart(2, '0')).join(''); saveProfile(); } return profile.fid; }
function myStats(now = Date.now()) {
  const s = { season: seasonOf(now), down: 0, up: 0 }, days = new Set();
  for (const x of readTours()) {
    if (x.sim || seasonOf(x.date) !== s.season) continue;
    days.add(new Date(x.date).toDateString()); if (x.area === 'ski') s.down += x.runVert || 0; else s.up += x.up || 0;
  }
  return { ...s, days: days.size };
}
const friends = () => { const l = store.get('sr.friends', []); return Array.isArray(l) ? l.filter((f) => f && typeof f === 'object' && f.id) : []; };
const rankVal = (s, k = rankBy) => (k === 'days' ? fmtN(s.days) : fmtN(s[k]) + ' m');
function friendsCard() {
  const now = seasonOf(Date.now()), all = [{ ...myStats(), me: true, name: profile.name || t('frYou') }, ...allFriends()];
  const cur = all.filter((x) => x.season === now).sort((a, b) => b[rankBy] - a[rankBy]), old = all.filter((x) => x.season !== now);
  const pos = (x) => 1 + cur.filter((y) => y[rankBy] > x[rankBy]).length; // gleiche Werte, gleicher Platz
  const row = (x, p) => `<li class="${x.me ? 'me' : ''}"><b>${p}</b><span>${esc(x.name || t('frFriend'))}${x.me && profile.name ? ` (${t('frYou')})` : ''}${x.me ? '' : `<small>${p === '–' ? t('frOld') : x.live ? `📍 ${t('liShares')}` : t('frAsOf', { d: fmtDate(x.at) })}</small>`}</span><span class="v">${p === '–' ? '' : rankVal(x)}</span>${x.me ? '<span></span>' : `<span>${x.pid ? `<button class="icon" data-pid="${x.pid}" aria-label="${esc(t('soCheer', { n: x.name || t('frFriend') }))}">👋</button>` : ''}<button class="icon" data-rm="${esc(x.id)}" aria-label="${esc(t('frRemove', { n: x.name || t('frFriend') }))}">✕</button></span>`}</li>`;
  return `<div class="card stack" id="frCard"><h3>🏆 ${t('frTitle')}</h3>${socialTop()}
    ${all.length > 1 ? `<div class="seg">${RANKS.map((k) => `<button data-by="${k}" aria-pressed="${k === rankBy}">${t('frBy_' + k)}</button>`).join('')}</div><p class="hint">${t('frNote_' + rankBy)}</p>
    <ol class="rank">${cur.map((x) => row(x, pos(x))).join('')}${old.map((x) => row(x, '–')).join('')}</ol>` : `<p class="mut">${t('frEmpty')}</p>`}
    ${liveBtn()}<button class="btn wide" id="frInvite">${t('frInvite')}</button>
    <div class="row" style="flex-wrap:nowrap"><input type="text" id="frLink" placeholder="${t('frPaste')}" aria-label="${t('frPaste')}" autocomplete="off"><button class="btn alt" id="frOpen">${t('frOpen')}</button></div>
    ${sharing() ? '' : `<p class="hint">${t('frHow')}</p>`}${socialEnd()}</div>`;
}
let rmArm = null;
function bindFriends() {
  $('frCard').querySelectorAll('[data-by]').forEach((b) => (b.onclick = () => { rankBy = b.dataset.by; renderLog(); }));
  $('frCard').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => {
    if (rmArm !== b.dataset.rm) { rmArm = b.dataset.rm; return toast(t('resetConfirm')); }
    rmArm = null; const live = liveFriends().find((f) => f.id === b.dataset.rm), rest = () => { store.set('sr.friends', friends().filter((f) => f.id !== b.dataset.rm)); renderLog(); };
    if (live) attempt(async () => { await rpc('friend_drop', { p_pid: live.pid }); await pullSocial(); }).then((ok) => ok && rest()); else rest();
  }));
  bindSocial($('frCard')); if ($('frLive')) $('frLive').onclick = liveDialog;
  $('frInvite').onclick = () => (signedIn() && !sharing() ? shareOn(inviteReady) : profile.name ? invite() : askName(invite));
  $('frOpen').onclick = () => {
    const v = $('frLink').value.trim(), hz = /#m=\S+/.exec(v); if (!v) return $('frLink').focus();
    if (hz) { location.hash = hz[0]; $('frLink').value = ''; return openHazardLink(); }
    if (!openLink(v)) toast(t('shareBad'), 6000);
  };
}
/* Nach dem Einschalten noch einmal tippen lassen: Handys öffnen das Teilen-Menü nur direkt nach einem Tipp */
function inviteReady() { openDialog(`<h2>${t('frInvite')}</h2><button class="btn wide" id="frGo">${t('frInvite')}</button><button class="btn alt wide" id="frX">${t('close')}</button>`); $('frX').onclick = closeDialog; $('frGo').onclick = () => { closeDialog(); invite(); }; }
function invite() { const s = myStats(), code = social()?.me?.code; return sendLink(APP.name, t('frText_' + APP.id), linkUrl(['f', myId(), profile.name, s.season, s.days, s.down, s.up, Date.now(), ...(code ? [code] : [])])); }
function askName(then) {
  openDialog(`<h2>${t('yourName')}</h2><p class="mut">${t('frNeedName')}</p><input type="text" id="frName" maxlength="40" aria-label="${t('yourName')}"><button class="btn wide" id="frNameOk">${t('frInvite')}</button><button class="btn alt wide" id="frNameX">${t('cancel')}</button>`);
  $('frNameX').onclick = closeDialog;
  $('frNameOk').onclick = () => { const n = $('frName').value.trim(); if (!n) return $('frName').focus(); profile.name = n; saveProfile(); renderAvatar(); closeDialog(); if (tabNow === 'log') renderLog(); then(); };
}
function openFriendLink([, id, name, season, days, down, up, at, code]) {
  code = CLOUD_ON && /^[0-9a-f]{32}$/.test(code) ? code : null; // Einladung aus einem Konto: danach aktualisiert sich der Stand von selbst
  const f = { id: str(id, 24), name: str(name, 40), season: num(season, 2020, 2100), days: num(days, 0, 366), down: num(down, 0, 1e7), up: num(up, 0, 1e7), at: num(at, 1.6e12, Date.now() + 864e5) };
  if (!/^\w{8,24}$/.test(f.id) || [f.season, f.days, f.down, f.up, f.at].some((v) => v === null)) return false;
  if (f.id === profile.fid) { toast(t('frOwn'), 6000); if (!isOnboarded()) onboarding(0); return true; }
  const n = f.name || t('frFriend');
  const twin = friends().find((x) => x.id !== f.id && x.name && x.name.toLowerCase() === f.name.toLowerCase()); // gleicher Name, andere Kennung: oft dieselbe Person mit neuem Handy oder Browser
  const known = friends().find((x) => x.id === f.id), add = () => {
    const swap = twin && $('frSwap')?.checked, list = friends().filter((x) => !swap || x.id !== twin.id), i = list.findIndex((x) => x.id === f.id);
    if (i < 0) list.push(f); else if (list[i].at < f.at) list[i] = f; // ältere Links überschreiben keinen neueren Stand
    const ok = store.set('sr.friends', list); showTab('log'); toast(ok ? t('frAdded', { n }) : t('storeFull'), ok ? 3500 : 7000);
  };
  if (known && isOnboarded() && (!code || !signedIn() || liveFriends().some((x) => x.id === f.id))) { add(); return true; } // schon in der Rangliste: nur den Stand erneuern, ohne neue Einladung hin und her
  openDialog(`<h2>${esc(t('frInvites', { n }))}</h2>
    <div class="stats">${RANKS.map((k) => `<div class="stat"><b>${rankVal(f, k)}</b><span>${t('frBy_' + k)}</span></div>`).join('')}</div>
    ${profile.name ? '' : `<label class="f">${t('yourName')}<input type="text" id="frName" maxlength="40"></label>`}
    ${twin ? `<div class="q"><b>${esc(t('frSame', { n: twin.name }))}</b><label class="row"><input type="radio" name="frTwin" id="frSwap" checked> ${t('frReplace')}</label><label class="row"><input type="radio" name="frTwin"> ${t('frBoth')}</label></div>` : ''}
    <button class="btn wide" id="frYes">${t('frAccept')}</button><button class="btn alt wide" id="frAdd">${t('frOnly')}</button><button class="btn alt wide" id="frNo">${t('cancel')}</button><p class="hint">${t('frHow')}</p>`);
  const done = () => { closeDialog(); if (!isOnboarded()) onboarding(0); };
  $('frYes').onclick = async () => {
    if (!profile.name) { const v = $('frName').value.trim(); if (!v) { $('frName').focus(); return toast(t('frNeedName')); } profile.name = v; saveProfile(); renderAvatar(); }
    if (code) { // mit Konto verbinden; ohne Anmeldung merken, bis es eins gibt
      const l = store.get('sr.frcodes', []); if (!l.includes(code)) store.set('sr.frcodes', [...l, code].slice(-20));
      if (signedIn()) { add(); closeDialog(); return shareOn(async () => { if (syncing) await syncing; await syncNow(); redrawLog(); if (liveFriends().some((x) => x.id === f.id)) toast(t('frAdded', { n })); }); }
    }
    add(); closeDialog(); await invite(); if (!isOnboarded() && $('dlg').hidden) onboarding(0);
  };
  $('frAdd').onclick = () => { add(); done(); };
  $('frNo').onclick = done;
  return true;
}
