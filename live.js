'use strict';
/* Freunde live auf der Karte (Funktionen live_* in konto/datenbank.sql, braucht social.js).
   Anfangs aus. Man wählt Freunde und Dauer selbst, danach endet es von allein. Zwei Leute sehen sich nur, wenn beide einander
   ausgewählt haben, beide gerade teilen und höchstens 15 km auseinander sind. Online liegt immer nur der letzte Punkt, kein Weg.
   Gesendet wird nur, solange die App offen ist, und immer der echte Standort, nie der einer simulierten Aufnahme. */

Object.assign(I18N, {
  liTitle: ['Live-Standort', 'Live location', 'Position en direct', 'Posizione in diretta', 'Lokacija v živo', 'Ubicación en directo', 'Live locatie', 'Lokalizacja na żywo'],
  liHow: ['Du und die Freunde, die du hier auswählst, seht euch auf der Karte. Das klappt nur, wenn ihr beide teilt, die App bei beiden offen ist und ihr höchstens 15 km auseinander seid.', 'You and the friends you choose here see each other on the map. This only works if you both share, both have the app open and are no more than 15 km apart.', 'Toi et les amis choisis ici, vous vous voyez sur la carte. Il faut que vous partagiez tous les deux, avec l’app ouverte, à 15 km l’un de l’autre au maximum.', 'Tu e gli amici che scegli qui vi vedete sulla mappa. Funziona solo se condividete entrambi, con l’app aperta, a non più di 15 km di distanza.', 'Ti in prijatelji, ki jih tu izbereš, se vidite na zemljevidu. Deluje le, če oba delita lokacijo, imata odprto aplikacijo in sta največ 15 km narazen.', 'Tú y los amigos que elijas aquí os veis en el mapa. Solo funciona si ambos compartís, tenéis la app abierta y estáis a 15 km como máximo.', 'Jij en de vrienden die je hier kiest, zien elkaar op de kaart. Dat werkt alleen als jullie allebei delen, de app open hebben en hooguit 15 km uit elkaar zijn.', 'Ty i wybrani tu znajomi widzicie się na mapie. Działa to tylko, gdy oboje udostępniacie, macie otwartą aplikację i dzieli was najwyżej 15 km.'],
  liSos: ['Verlass dich im Notfall nicht darauf. Der Standort kann ungenau oder ein paar Minuten alt sein.', 'Do not rely on this in an emergency. The location can be inaccurate or a few minutes old.', 'Ne t’y fie pas en cas d’urgence. La position peut être imprécise ou dater de quelques minutes.', 'Non farci affidamento in caso di emergenza. La posizione può essere imprecisa o vecchia di qualche minuto.', 'V sili se na to ne zanašaj. Lokacija je lahko netočna ali stara nekaj minut.', 'No te fíes de esto en una emergencia. La ubicación puede ser imprecisa o tener unos minutos.', 'Vertrouw hier in nood niet op. De locatie kan onnauwkeurig of een paar minuten oud zijn.', 'Nie polegaj na tym w nagłym wypadku. Lokalizacja może być niedokładna lub sprzed kilku minut.'],
  liWho: ['Wer darf dich sehen?', 'Who may see you?', 'Qui peut te voir ?', 'Chi può vederti?', 'Kdo te lahko vidi?', '¿Quién puede verte?', 'Wie mag jou zien?', 'Kto może cię widzieć?'],
  liLong: ['Wie lange?', 'For how long?', 'Combien de temps ?', 'Per quanto tempo?', 'Kako dolgo?', '¿Durante cuánto tiempo?', 'Hoe lang?', 'Jak długo?'],
  liStart: ['Standort teilen', 'Share location', 'Partager ma position', 'Condividi posizione', 'Deli lokacijo', 'Compartir ubicación', 'Locatie delen', 'Udostępnij lokalizację'],
  liStop: ['Standort nicht mehr teilen', 'Stop sharing location', 'Ne plus partager ma position', 'Non condividere più la posizione', 'Ne deli več lokacije', 'Dejar de compartir ubicación', 'Locatie niet meer delen', 'Przestań udostępniać lokalizację'],
  liOn: ['Du teilst deinen Standort bis {t} mit: {n}', 'You are sharing your location until {t} with: {n}', 'Tu partages ta position jusqu’à {t} avec : {n}', 'Condividi la posizione fino alle {t} con: {n}', 'Lokacijo deliš do {t} z: {n}', 'Compartes tu ubicación hasta las {t} con: {n}', 'Je deelt je locatie tot {t} met: {n}', 'Udostępniasz lokalizację do {t}: {n}'],
  liNobody: ['Wähle mindestens eine Person aus.', 'Choose at least one person.', 'Choisis au moins une personne.', 'Scegli almeno una persona.', 'Izberi vsaj eno osebo.', 'Elige al menos a una persona.', 'Kies minstens één persoon.', 'Wybierz co najmniej jedną osobę.'],
  liNone: ['Verbinde dich zuerst mit Freunden, die ein Konto haben.', 'First connect with friends who have an account.', 'Connecte-toi d’abord avec des amis qui ont un compte.', 'Prima collegati con amici che hanno un account.', 'Najprej se poveži s prijatelji, ki imajo račun.', 'Conéctate primero con amigos que tengan cuenta.', 'Maak eerst contact met vrienden die een account hebben.', 'Najpierw połącz się ze znajomymi, którzy mają konto.'],
  liNear: ['Gerade in der Nähe', 'Nearby right now', 'À proximité en ce moment', 'Qui vicino adesso', 'Trenutno v bližini', 'Cerca ahora mismo', 'Nu in de buurt', 'Teraz w pobliżu'],
  liAlone: ['Gerade ist niemand davon in der Nähe online.', 'None of them is online nearby right now.', 'Personne n’est en ligne à proximité pour le moment.', 'Al momento nessuno di loro è online qui vicino.', 'Trenutno nihče od njih ni na spletu v bližini.', 'Ahora mismo no hay nadie conectado cerca.', 'Niemand van hen is nu online in de buurt.', 'Nikt z nich nie jest teraz online w pobliżu.'],
  liAgo: ['vor {n} min', '{n} min ago', 'il y a {n} min', '{n} min fa', 'pred {n} min', 'hace {n} min', '{n} min geleden', '{n} min temu'],
  liShares: ['teilt den Live-Standort mit dir', 'is sharing live location with you', 'partage sa position avec toi', 'condivide la posizione con te', 'deli lokacijo s tabo', 'comparte su ubicación contigo', 'deelt de live locatie met jou', 'udostępnia ci lokalizację'],
  liEnded: ['Dein Standort wird nicht mehr geteilt.', 'Your location is no longer shared.', 'Ta position n’est plus partagée.', 'La tua posizione non è più condivisa.', 'Tvoja lokacija se ne deli več.', 'Tu ubicación ya no se comparte.', 'Je locatie wordt niet meer gedeeld.', 'Twoja lokalizacja nie jest już udostępniana.'],
});

const LIVE_EVERY = 15000, LIVE_OLD = 5 * 60000; // so oft senden (ms); ältere Punkte zeigen weder Server noch Karte
let liveWatch = null, liveTimer = null, liveFix = null, liveBusy = false, liveSeen = []; const liveMk = new Map();
const liveOn = () => { const l = store.get('sr.live', null); return l && sharing() && l.uid === session().uid && l.until > Date.now() ? l : null; }; // gilt für beide Apps auf diesem Gerät
const metres = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : fmtDist(m));

async function liveStart(pids, hours) {
  const uid = session().uid, until = await rpc('live_start', { p_pids: pids, p_hours: hours });
  if (session()?.uid !== uid) return;
  store.set('sr.live', { uid, until, pids, age: true }); liveRun();
}
/* Erst auf dem Gerät aus, dann online: So wird auch ohne Netz nichts mehr gesendet, und der letzte Punkt verfällt nach 5 Minuten */
async function liveStop() {
  const l = store.get('sr.live', null); if (l) store.set('sr.live', { ...l, until: 0 }); liveRun();
  if (l && signedIn()) await rpc('live_stop').catch((e) => console.warn('Live:', e.message));
}
function liveRun() { // schaltet Ortung und Senden passend zum Zustand ein oder aus
  const on = !!liveOn() && !document.hidden;
  if (on && liveWatch === null && 'geolocation' in navigator) {
    liveWatch = navigator.geolocation.watchPosition(liveHeard, (e) => { if (e.code === 1) { liveStop(); toast(t('geoDenied'), 7000); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    liveTimer = setInterval(liveTick, LIVE_EVERY);
  } else if (!on && liveWatch !== null) { navigator.geolocation.clearWatch(liveWatch); clearInterval(liveTimer); liveWatch = liveTimer = null; liveFix = null; }
  if (!liveOn()) liveSeen = [];
  liveDraw();
}
function liveHeard(p) {
  if (p.coords.accuracy > 500) return; // nur Funkzelle: würde in die Irre führen
  const first = !liveFix; liveFix = { c: [p.coords.longitude, p.coords.latitude], at: Date.now() }; if (first) liveTick();
}
async function liveTick() {
  if (!liveOn()) { if (liveWatch !== null) { liveRun(); toast(t('liEnded'), 5000); } return; } // Zeit um oder im anderen Fenster beendet
  if (!liveFix || liveBusy) return liveDraw();
  if (Date.now() - liveFix.at > 60000) navigator.geolocation.getCurrentPosition(liveHeard, () => {}, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }); // wer steht, bekommt nicht immer neue Punkte
  if (Date.now() - liveFix.at > 120000) return liveDraw();
  liveBusy = true;
  try {
    const d = await rpc('live_put', { p_lon: +liveFix.c[0].toFixed(5), p_lat: +liveFix.c[1].toFixed(5) });
    if (!liveOn()) return; // währenddessen beendet
    if (!d) { await liveStop(); return toast(t('liEnded'), 5000); }
    const now = Date.now(); liveSeen = d.map((f) => ({ ...f, at: now - f.age * 1000 })); // Alter vom Server: Die Uhr am Handy kann falsch gehen
  } catch (e) { if (!(e instanceof CloudError)) console.warn('Live:', e.message); } finally { liveBusy = false; }
  liveDraw();
}
const liveNow = () => liveSeen.filter((f) => Date.now() - f.at < LIVE_OLD);
const liveAge = (f) => { const m = Math.floor((Date.now() - f.at) / 60000); return m ? t('liAgo', { n: m }) : ''; };
function liveDraw() {
  const seen = liveOn() ? liveNow() : [], ids = new Set(seen.map((f) => f.pid));
  for (const [id, m] of liveMk) if (!ids.has(id)) { m.remove(); liveMk.delete(id); }
  if (mapReady) for (const f of seen) {
    let m = liveMk.get(f.pid);
    if (!m) { const el = document.createElement('button'); el.className = 'mk-friend'; el.onclick = (e) => { e.stopPropagation(); liveDialog(); }; m = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([f.lon, f.lat]).addTo(map); liveMk.set(f.pid, m); }
    const age = liveAge(f); m.setLngLat([f.lon, f.lat]); m.getElement().textContent = f.name + (age ? ` · ${age}` : ''); m.getElement().classList.toggle('old', !!age);
  }
  let b = $('bLive'); const want = !!liveOn() || (sharing() && social().friends.length > 0);
  if (want && !b) { b = document.createElement('button'); b.id = 'bLive'; b.className = 'fab txt'; b.textContent = '👥'; b.onclick = liveDialog; $('mapctl').append(b); }
  if (b) { b.hidden = !want; b.classList.toggle('on', !!liveOn()); b.setAttribute('aria-label', t('liTitle')); b.setAttribute('aria-pressed', !!liveOn()); }
}
function liveDialog() {
  const L = liveOn(), fr = social()?.friends || [], old = store.get('sr.live', null);
  if (L) {
    const near = liveNow();
    openDialog(`<h2>👥 ${t('liTitle')}</h2><p><b>${esc(t('liOn', { t: fmtClock(L.until), n: fr.filter((f) => L.pids.includes(f.pid)).map((f) => f.name).join(', ') || '–' }))}</b></p>
      <button class="btn red wide" id="liOff">${t('liStop')}</button>
      ${near.length ? `<h3>${t('liNear')}</h3><div class="list">${near.map((f, i) => `<button class="ritem" data-go="${i}"><span class="txt"><b>${esc(f.name)}</b><span class="meta">${[metres(f.m), liveAge(f)].filter(Boolean).join(' · ')}</span></span></button>`).join('')}</div>` : `<p class="mut">${t('liAlone')}</p>`}
      <p class="hint">${t('liHow')} ${t('liSos')}</p><button class="btn alt wide" id="liX">${t('close')}</button>`);
    $('liOff').onclick = () => { closeDialog(); liveStop(); toast(t('liEnded')); redrawLog(); };
    $('dlgBody').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { const f = near[+b.dataset.go]; closeDialog(); if (!rec) showTab('map'); follow = false; if (mapReady) map.flyTo({ center: [f.lon, f.lat], zoom: 14, padding: sheetPad() }); }));
  } else {
    openDialog(`<h2>👥 ${t('liTitle')}</h2><p class="mut">${t(fr.length ? 'liHow' : 'liNone')}</p>
      ${fr.length ? `<h3>${t('liWho')}</h3>${fr.map((f) => `<label class="row"><input type="checkbox" data-w="${f.pid}"> ${esc(f.name)}${f.live ? `<small class="mut">📍 ${t('liShares')}</small>` : ''}</label>`).join('')}
      <label class="f">${t('liLong')}<select id="liH">${[1, 2, 4, 8].map((h) => `<option value="${h}" ${h === 4 ? 'selected' : ''}>${h} h</option>`).join('')}</select></label>
      ${old?.age ? '' : `<label class="row"><input type="checkbox" id="liAge"> ${t('soAge')}</label>`}
      <button class="btn wide" id="liGo">${t('liStart')}</button><p class="hint">${t('liSos')}</p>` : ''}<button class="btn alt wide" id="liX">${t('cancel')}</button>`);
    if ($('liGo')) $('liGo').onclick = async () => {
      const pids = [...$('dlgBody').querySelectorAll('[data-w]:checked')].map((x) => x.dataset.w); if (!pids.length) return toast(t('liNobody'));
      if ($('liAge') && !$('liAge').checked) { $('liAge').focus(); return toast(t('soAge')); }
      if (!('geolocation' in navigator)) return toast(t('noGeo'));
      $('liGo').disabled = true;
      if (await attempt(() => liveStart(pids, +$('liH').value))) { closeDialog(); redrawLog(); toast(t('liOn', { t: fmtClock(liveOn().until), n: fr.filter((f) => pids.includes(f.pid)).map((f) => f.name).join(', ') }), 6000); } else if ($('liGo')) $('liGo').disabled = false;
    };
  }
  $('liX').onclick = closeDialog;
}
const liveBtn = () => (sharing() && (liveOn() || social().friends.length) ? `<button class="btn alt wide" id="frLive">👥 ${t('liTitle')}${liveOn() ? ` · ${fmtClock(liveOn().until)}` : ''}</button>` : '');
function startLive() {
  if (!CLOUD_ON) return;
  document.addEventListener('visibilitychange', liveRun); addEventListener('storage', (e) => { if (e.key === 'sr.live') liveRun(); });
  liveRun();
}
