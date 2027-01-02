'use strict';
/* Gefahrenmeldungen für alle: Wer etwas sieht, meldet es, und alle anderen sehen es auf der Karte, an ihrer Route, vor dem Start und unterwegs.
   Lesen geht ohne Konto, melden und bestätigen nur mit (Funktionen hazard* in konto/datenbank.sql). Ohne Angaben in config.js bleibt
   alles wie bisher: Meldungen liegen auf dem Gerät und gehen nur als Link weiter.
   Grundsatz: Keine Meldung heißt nie „sicher“, und die App sagt, von wann der Stand ist. Öffentlich sind nur Art, Ort und Uhrzeit, keine Namen, kein freier Text. */

Object.assign(I18N, {
  hzWay: ['Auf Piste oder Weg', 'On the piste or path', 'Sur la piste ou le chemin', 'Sulla pista o sul sentiero', 'Na progi ali poti', 'En la pista o el camino', 'Op de piste of het pad', 'Na trasie lub szlaku'],
  hz_closed: ['Gesperrt', 'Closed', 'Fermé', 'Chiuso', 'Zaprto', 'Cerrado', 'Afgesloten', 'Zamknięte'],
  hz_block: ['Hindernis', 'Obstacle', 'Obstacle', 'Ostacolo', 'Ovira', 'Obstáculo', 'Obstakel', 'Przeszkoda'],
  hz_ice: ['Vereiste Stelle', 'Icy patch', 'Plaque de glace', 'Tratto ghiacciato', 'Poledenelo mesto', 'Placa de hielo', 'IJzige plek', 'Oblodzone miejsce'],
  hz_bare: ['Steine oder kein Schnee', 'Rocks or no snow', 'Cailloux ou pas de neige', 'Sassi o niente neve', 'Kamenje ali brez snega', 'Piedras o sin nieve', 'Stenen of geen sneeuw', 'Kamienie lub brak śniegu'],
  hz_lift: ['Lift steht', 'Lift stopped', 'Remontée à l’arrêt', 'Impianto fermo', 'Žičnica stoji', 'Remonte parado', 'Lift staat stil', 'Wyciąg stoi'],
  gmAll: ['Alle warnen', 'Warn everyone', 'Avertir tout le monde', 'Avvisa tutti', 'Opozori vse', 'Avisar a todos', 'Iedereen waarschuwen', 'Ostrzeż wszystkich'],
  gmAllHow: ['Alle sehen Art, Ort und Uhrzeit. Dein Name und deine Notiz bleiben bei dir.', 'Everyone sees the type, place and time. Your name and note stay with you.', 'Tout le monde voit le type, le lieu et l’heure. Ton nom et ta note restent chez toi.', 'Tutti vedono tipo, luogo e ora. Il tuo nome e la nota restano a te.', 'Vsi vidijo vrsto, kraj in uro. Tvoje ime in opomba ostaneta pri tebi.', 'Todos ven el tipo, el lugar y la hora. Tu nombre y tu nota se quedan contigo.', 'Iedereen ziet soort, plaats en tijd. Je naam en notitie blijven bij jou.', 'Wszyscy widzą rodzaj, miejsce i godzinę. Twoje imię i notatka zostają u ciebie.'],
  gmAllNot: ['Alle warnen geht nur mit genauem Standort und nicht bei „Sonstiges“. Für dich speichern kannst du es trotzdem.', 'You can only warn everyone with a precise location, and not for “Other”. You can still save it for yourself.', 'Avertir tout le monde demande une position précise et ne marche pas pour « Autre ». Tu peux quand même l’enregistrer pour toi.', 'Puoi avvisare tutti solo con una posizione precisa e non per «Altro». Puoi comunque salvarla per te.', 'Vse lahko opozoriš le z natančno lokacijo in ne pri »Drugo«. Zase jo lahko vseeno shraniš.', 'Solo puedes avisar a todos con una ubicación precisa y no con «Otro». Aun así puedes guardarlo para ti.', 'Iedereen waarschuwen kan alleen met een precieze locatie en niet bij “Overig”. Voor jezelf opslaan kan wel.', 'Ostrzec wszystkich można tylko przy dokładnej lokalizacji i nie przy „Inne”. Możesz zapisać to dla siebie.'],
  gmMine: ['Nur für mich speichern', 'Save only for me', 'Enregistrer pour moi seulement', 'Salva solo per me', 'Shrani samo zame', 'Guardar solo para mí', 'Alleen voor mij opslaan', 'Zapisz tylko dla mnie'],
  gmSent: ['Danke! Alle, die hier unterwegs sind, sehen deine Meldung jetzt.', 'Thank you! Everyone out here can now see your report.', 'Merci ! Tous ceux qui passent ici voient maintenant ton signalement.', 'Grazie! Ora chi passa di qui vede la tua segnalazione.', 'Hvala! Vsi tukaj zdaj vidijo tvojo prijavo.', '¡Gracias! Quienes pasen por aquí ya ven tu aviso.', 'Dank je! Iedereen die hier onderweg is, ziet je melding nu.', 'Dziękujemy! Wszyscy w okolicy widzą teraz twoje zgłoszenie.'],
  gmWait: ['Noch nicht verschickt. Die App schickt die Meldung, sobald du Netz hast, höchstens 24 Stunden lang.', 'Not sent yet. The app sends the report as soon as you are online, for up to 24 hours.', 'Pas encore envoyé. L’app l’envoie dès que tu as du réseau, pendant 24 heures au plus.', 'Non ancora inviata. L’app la invia appena c’è rete, per 24 ore al massimo.', 'Še ni poslano. Aplikacija jo pošlje, ko bo omrežje, največ 24 ur.', 'Aún no enviado. La app lo envía en cuanto haya red, durante 24 horas como máximo.', 'Nog niet verstuurd. De app stuurt de melding zodra je bereik hebt, tot 24 uur lang.', 'Jeszcze nie wysłano. Aplikacja wyśle zgłoszenie, gdy będzie sieć, przez najwyżej 24 godziny.'],
  gmLogin: ['Auf deinem Handy gespeichert. Andere sehen die Meldung erst, wenn du dich im Profil anmeldest, höchstens 24 Stunden lang.', 'Saved on your phone. Others only see the report once you sign in under Profile, within 24 hours.', 'Enregistré sur ton téléphone. Les autres ne le voient que si tu te connectes dans le profil sous 24 heures.', 'Salvata sul telefono. Gli altri la vedono solo se accedi nel profilo entro 24 ore.', 'Shranjeno na telefonu. Drugi jo vidijo šele, ko se v 24 urah prijaviš v profilu.', 'Guardado en tu móvil. Los demás solo lo ven si inicias sesión en el perfil en 24 horas.', 'Opgeslagen op je telefoon. Anderen zien de melding pas als je binnen 24 uur inlogt bij Profiel.', 'Zapisano w telefonie. Inni zobaczą zgłoszenie dopiero, gdy w ciągu 24 godzin zalogujesz się w profilu.'],
  gmRefused: ['Diese Meldung konnte nicht für alle freigegeben werden. Auf deinem Handy bleibt sie.', 'This report could not be shared with everyone. It stays on your phone.', 'Ce signalement n’a pas pu être partagé avec tous. Il reste sur ton téléphone.', 'Questa segnalazione non può essere condivisa con tutti. Resta sul tuo telefono.', 'Te prijave ni bilo mogoče deliti z vsemi. Ostane na tvojem telefonu.', 'Este aviso no se pudo compartir con todos. Sigue en tu móvil.', 'Deze melding kon niet met iedereen worden gedeeld. Hij blijft op je telefoon.', 'Tego zgłoszenia nie udało się udostępnić wszystkim. Zostaje w telefonie.'],
  gmOne: ['Bisher von einer Person gemeldet, nicht geprüft.', 'Reported by one person so far, not verified.', 'Signalé par une seule personne pour l’instant, non vérifié.', 'Segnalata finora da una persona, non verificata.', 'Doslej prijavila ena oseba, ni preverjeno.', 'Avisado por una persona hasta ahora, sin verificar.', 'Tot nu toe door één persoon gemeld, niet gecontroleerd.', 'Zgłoszone dotąd przez jedną osobę, niesprawdzone.'],
  gmMany: ['Von {n} Personen gemeldet, zuletzt {d}.', 'Reported by {n} people, last on {d}.', 'Signalé par {n} personnes, la dernière fois le {d}.', 'Segnalata da {n} persone, l’ultima volta il {d}.', 'Število prijav: {n}, zadnja {d}.', 'Avisado por {n} personas, la última vez el {d}.', 'Door {n} personen gemeld, laatst op {d}.', 'Liczba zgłoszeń: {n}, ostatnie {d}.'],
  gmMaybe: ['Jemand sagt, die Gefahr ist nicht mehr da. Sei trotzdem vorsichtig.', 'Someone says the hazard is gone. Be careful anyway.', 'Quelqu’un dit que le danger a disparu. Reste prudent quand même.', 'Qualcuno dice che il pericolo non c’è più. Fai comunque attenzione.', 'Nekdo pravi, da nevarnosti ni več. Vseeno bodi previden.', 'Alguien dice que el peligro ya no está. Ten cuidado de todos modos.', 'Iemand zegt dat het gevaar weg is. Blijf toch voorzichtig.', 'Ktoś twierdzi, że zagrożenia już nie ma. Mimo to uważaj.'],
  gmThere: ['Noch da', 'Still there', 'Toujours là', 'C’è ancora', 'Še vedno tam', 'Sigue ahí', 'Nog steeds daar', 'Nadal jest'],
  gmGone: ['Nicht mehr da', 'No longer there', 'Plus là', 'Non c’è più', 'Ni več tam', 'Ya no está', 'Niet meer daar', 'Już nie ma'],
  gmFalse: ['Falsche Meldung', 'False report', 'Faux signalement', 'Segnalazione falsa', 'Lažna prijava', 'Aviso falso', 'Onjuiste melding', 'Fałszywe zgłoszenie'],
  gmFar: ['Das geht nur, wenn du höchstens 500 m von der Stelle entfernt bist.', 'This only works within 500 m of the spot.', 'Possible seulement à moins de 500 m de l’endroit.', 'Possibile solo entro 500 m dal punto.', 'To gre le do 500 m od mesta.', 'Solo es posible a menos de 500 m del lugar.', 'Dit kan alleen binnen 500 m van de plek.', 'Możliwe tylko do 500 m od miejsca.'],
  gmThanks: ['Danke, das hilft allen.', 'Thanks, that helps everyone.', 'Merci, cela aide tout le monde.', 'Grazie, aiuta tutti.', 'Hvala, to pomaga vsem.', 'Gracias, eso ayuda a todos.', 'Bedankt, dat helpt iedereen.', 'Dzięki, to pomaga wszystkim.'],
  gmNeed: ['Dafür brauchst du ein Konto. Du findest es im Profil.', 'You need an account for this. You find it under Profile.', 'Il te faut un compte. Tu le trouves dans le profil.', 'Ti serve un account. Lo trovi nel profilo.', 'Za to potrebuješ račun. Najdeš ga v profilu.', 'Necesitas una cuenta. La encuentras en el perfil.', 'Hiervoor heb je een account nodig. Je vindt het bij Profiel.', 'Potrzebujesz do tego konta. Znajdziesz je w profilu.'],
  gmDrop: ['Meldung zurückziehen', 'Withdraw report', 'Retirer le signalement', 'Ritira segnalazione', 'Umakni prijavo', 'Retirar aviso', 'Melding intrekken', 'Wycofaj zgłoszenie'],
  gmOn: ['Gefahr auf dieser Route gemeldet', 'Hazard reported on this route', 'Danger signalé sur cet itinéraire', 'Pericolo segnalato su questo percorso', 'Na tej poti je prijavljena nevarnost', 'Peligro avisado en esta ruta', 'Gevaar gemeld op deze route', 'Zgłoszono zagrożenie na tej trasie'],
  gmKm: ['bei {d}', 'at {d}', 'à {d}', 'a {d}', 'pri {d}', 'a {d}', 'bij {d}', 'po {d}'],
  gmNone: ['Keine Gefahr auf dieser Route gemeldet (Stand {t}). Das heißt nicht, dass sie sicher ist.', 'No hazard reported on this route (as of {t}). That does not mean it is safe.', 'Aucun danger signalé sur cet itinéraire (état : {t}). Cela ne veut pas dire qu’il est sûr.', 'Nessun pericolo segnalato su questo percorso (stato: {t}). Non significa che sia sicuro.', 'Na tej poti ni prijavljenih nevarnosti (stanje {t}). To ne pomeni, da je varna.', 'Ningún peligro avisado en esta ruta (estado: {t}). Eso no significa que sea segura.', 'Geen gevaar gemeld op deze route (stand {t}). Dat betekent niet dat hij veilig is.', 'Brak zgłoszonych zagrożeń na tej trasie (stan: {t}). To nie znaczy, że jest bezpieczna.'],
  gmStand: ['Stand der Meldungen: {t}', 'Reports as of {t}', 'État des signalements : {t}', 'Segnalazioni aggiornate: {t}', 'Stanje prijav: {t}', 'Avisos actualizados: {t}', 'Stand van de meldingen: {t}', 'Stan zgłoszeń: {t}'],
  gmFail: ['Meldungen von anderen konnten nicht geladen werden.', 'Reports from others could not be loaded.', 'Les signalements des autres n’ont pas pu être chargés.', 'Impossibile caricare le segnalazioni degli altri.', 'Prijav drugih ni bilo mogoče naložiti.', 'No se pudieron cargar los avisos de otros.', 'Meldingen van anderen konden niet worden geladen.', 'Nie udało się wczytać zgłoszeń innych osób.'],
  gmNew: ['Neue Meldung auf deiner Route: {k}, {d} von dir', 'New report on your route: {k}, {d} from you', 'Nouveau signalement sur ton itinéraire : {k}, à {d} de toi', 'Nuova segnalazione sul tuo percorso: {k}, a {d} da te', 'Nova prijava na tvoji poti: {k}, {d} od tebe', 'Nuevo aviso en tu ruta: {k}, a {d} de ti', 'Nieuwe melding op je route: {k}, {d} van je vandaan', 'Nowe zgłoszenie na twojej trasie: {k}, {d} od ciebie'],
  gmAround: ['Von anderen im Umkreis von 20 km gemeldet', 'Reported by others within 20 km', 'Signalés par d’autres à moins de 20 km', 'Segnalati da altri entro 20 km', 'Drugi prijavili v krogu 20 km', 'Avisados por otros en 20 km a la redonda', 'Door anderen gemeld binnen 20 km', 'Zgłoszone przez innych w promieniu 20 km'],
});

const HZ_CELL = 0.5, HZ_EVERY = 3 * 60000, HZ_CACHE = 14 * 864e5; // geladen wird in Feldern von 0,5 Grad: So erfährt der Server nur die grobe Gegend
const HZ_PUB_ACC = 100, HZ_ROUTE = 80, HZ_ROUTE_SNOW = 300;     // m: so genau muss der Standort sein; so nah an der Route zählt eine Meldung, Lawinenzeichen gelten für den ganzen Hang
const pubKind = (k) => k !== 'other';
const hzKey = (h) => String(h.id || h.at);

/* ---------- Laden ---------- */
let hzCells = null, hzBusy = new Map(), hzTried = new Map(); // Feld → {at, l: Meldungen}; bleibt auf dem Gerät, damit auch ohne Netz gewarnt wird
function hzCache() {
  if (!hzCells) { const d = CLOUD_ON ? store.get('sr.hzNet', {}) : {}; hzCells = new Map(Object.entries(d && typeof d === 'object' ? d : {}).filter(([, v]) => v?.at > Date.now() - HZ_CACHE && Array.isArray(v.l))); }
  return hzCells;
}
const hzCellsOf = (b) => { const o = []; for (let x = Math.floor(b[0] / HZ_CELL); x <= Math.floor(b[2] / HZ_CELL); x++) for (let y = Math.floor(b[1] / HZ_CELL); y <= Math.floor(b[3] / HZ_CELL); y++) o.push(x + '_' + y); return o; };
const hzWiden = (b, m) => { const y = m / 110540, x = y / Math.cos((b[1] + b[3]) / 2 * rad); return [b[0] - x, b[1] - y, b[2] + x, b[3] + y]; };
/* Stand für einen Ausschnitt: das älteste Feld zählt. null: mindestens eines fehlt */
function hzStand(b) { let at = Infinity; for (const k of hzCellsOf(b)) at = Math.min(at, hzCache().get(k)?.at ?? -1); return at > 0 && at < Infinity ? at : null; }
async function hzLoad(b, force) { // true: alles da und frisch
  if (!CLOUD_ON) return false;
  const now = Date.now(), keys = hzCellsOf(b); if (keys.length > 64) return false;
  const old = keys.filter((k) => force || !(now - hzCache().get(k)?.at < HZ_EVERY)), wait = old.map((k) => hzBusy.get(k)).filter(Boolean);
  const need = old.filter((k) => !hzBusy.has(k) && (force || !(now - hzTried.get(k) < 20000)));
  if (need.length) {
    const xs = need.map((k) => +k.split('_')[0]), ys = need.map((k) => +k.split('_')[1]), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1;
    const job = (async () => {
      const body = { p_w: x0 * HZ_CELL, p_s: y0 * HZ_CELL, p_e: x1 * HZ_CELL, p_n: y1 * HZ_CELL }, path = '/rest/v1/rpc/hazards_near';
      const l = await (signedIn() ? rpc('hazards_near', body).catch(() => cloud(path, { method: 'POST', body })) : cloud(path, { method: 'POST', body })); if (!Array.isArray(l)) throw new Error('Format');
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) hzCache().set(x + '_' + y, { at: Date.now(), l: [] });
      for (const h of l) if (okSpot(h?.c) && Number.isFinite(h.t) && [...HZ_SNOW, ...HZ_PLACE, ...HZ_WAY].includes(h.k)) hzCache().get(hzCellsOf([...h.c, ...h.c])[0])?.l.push({ id: String(h.id), k: h.k, c: h.c, at: h.t, last: h.l, n: h.n, gone: h.g, me: h.me });
      if (!store.set('sr.hzNet', Object.fromEntries(hzCache()))) console.warn('Meldungen: Speicher voll');
      return true;
    })().catch((e) => { console.warn('Meldungen:', e.message); return false; }).finally(() => { for (const k of need) { hzBusy.delete(k); hzTried.set(k, Date.now()); } drawHazards(); });
    for (const k of need) hzBusy.set(k, job); wait.push(job);
  }
  await Promise.all(wait);
  return keys.every((k) => Date.now() - hzCache().get(k)?.at < HZ_EVERY * 2);
}
/* Alles, wovor gewarnt wird: eigene Meldungen vom Gerät und die der anderen, ohne Doppelte */
function allHazards() {
  const own = hazards(); if (!CLOUD_ON) return own;
  const sid = new Set([...own.map((h) => h.sid), ...store.get('sr.hzDrop', [])].filter(Boolean)), same = new Set(own.map((h) => h.k + h.at));
  return [...own.map((h) => { const n = netOf(h); return n ? { ...h, last: n.last } : h; }), ...[...hzCache().values()].flatMap((c) => c.l).filter((h) => !sid.has(h.id) && !same.has(h.k + h.at))]; // eine bestätigte eigene gilt länger
}
const netOf = (h) => { if (!h.sid) return null; for (const c of hzCache().values()) { const n = c.l.find((x) => x.id === h.sid); if (n) return n; } return null; };
let hzViewT = null;
function hazView() { // Kartenausschnitt, erst wenn die Karte steht
  if (!CLOUD_ON || !mapReady || map.getZoom() < 9) return;
  clearTimeout(hzViewT); hzViewT = setTimeout(() => { const b = map.getBounds(); hzLoad([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]); }, 400);
}

/* ---------- Verschicken ---------- */
let hzSending = null;
const hzSend = () => (hzSending ||= hzSendNow().catch((e) => { if (!(e instanceof CloudError)) console.warn('Meldung:', e.message); }).finally(() => { hzSending = null; }));
const hzEdit = (at, fn) => saveHazards(hazards().map((h) => (h.at === at ? fn({ ...h }) : h)));
async function hzSendNow() { // ohne Netz bleibt alles liegen und geht beim nächsten Mal hinaus
  if (!CLOUD_ON) return;
  for (const h of hazards().filter((x) => x.pub)) {
    const stop = () => hzEdit(h.at, (x) => { delete x.pub; return x; });
    if (Date.now() - h.at > 864e5) { stop(); continue; }
    if (!signedIn()) return;
    let id; try { id = await rpc('hazard_put', { p_kind: h.k, p_lon: h.c[0], p_lat: h.c[1], p_at: h.at }); } catch (e) { if (e.status !== 400) throw e; stop(); toast(t(e.code === 'SR429' ? 'acWait' : 'gmRefused'), 6000); continue; }
    if (hazards().some((x) => x.at === h.at)) hzEdit(h.at, (x) => { delete x.pub; x.sid = id; return x; }); else store.set('sr.hzDrop', [...store.get('sr.hzDrop', []), id]); // inzwischen gelöscht: wieder zurückziehen
    hzLoad([...h.c, ...h.c], true);
  }
  for (const id of store.get('sr.hzDrop', [])) {
    if (!signedIn()) return;
    try { await rpc('hazard_drop', { p_id: id }); } catch (e) { if (e.status !== 400) throw e; }
    for (const c of hzCache().values()) c.l = c.l.filter((x) => x.id !== id || x.n > 1); store.set('sr.hzNet', Object.fromEntries(hzCache()));
    store.set('sr.hzDrop', store.get('sr.hzDrop', []).filter((x) => x !== id));
  }
  drawHazards();
}
async function hzPublish(h) { // gespeichert ist die Meldung schon, hier geht es nur noch ums Verschicken
  const show = () => { const now = hazards().find((x) => x.at === h.at) || h; openHazard(now, t(now.sid ? 'gmSent' : !now.pub ? 'gmRefused' : signedIn() ? 'gmWait' : 'gmLogin')); };
  const go = async () => { openDialog(`<h2>⚠ ${t('hz_' + h.k)}</h2><p>${t('acBusy')}</p>`); await Promise.race([hzSend(), new Promise((ok) => setTimeout(ok, 6000))]); show(); };
  if (signedIn()) return go();
  if (rec) return show(); // unterwegs nicht mit der Anmeldung aufhalten
  loginDialog((ok) => (ok ? go() : show()));
}
function hzWithdraw(h) { const id = h.id || h.sid; if (!id) return; store.set('sr.hzDrop', [...new Set([...store.get('sr.hzDrop', []), id])]); hzSend(); }

/* ---------- Bestätigen ---------- */
const hzNetInfo = (n) => `<p>${n.n > 1 ? t('gmMany', { n: n.n, d: hzAge(n.last) }) : t('gmOne')}${n.gone ? `<br>${t('gmMaybe')}` : ''}</p>`;
const hzVoteHtml = (n) => `<div class="row">${[['there', 'gmThere'], ...(n.k === 'crevasse' ? [] : [['gone', 'gmGone']])].map(([v, x]) => `<button class="btn" style="flex:1" data-vote="${v}" aria-pressed="${n.me === v}">${n.me === v ? '✓ ' : ''}${t(x)}</button>`).join('')}</div><button class="btn alt wide" data-vote="false" aria-pressed="${n.me === 'false'}">${n.me === 'false' ? '✓ ' : ''}${t('gmFalse')}</button>`;
function hzVoteBind(n) { $('dlgBody').querySelectorAll('[data-vote]').forEach((b) => (b.onclick = () => hzVote(n, b.dataset.vote))); }
async function hzVote(n, v) {
  if (!signedIn()) return toast(t('gmNeed'), 6000);
  if (v !== 'false') { const c = await hzPosition(); if (!c) return toast(t('needPosition')); if (hav(c, n.c) > 500 + Math.min(hzAcc, 200)) return toast(t('gmFar'), 6000); } // vom Sofa aus lässt sich das nicht beurteilen
  const all = $('dlgBody').querySelectorAll('[data-vote]'); all.forEach((b) => (b.disabled = true));
  try { await rpc('hazard_vote', { p_id: n.id, p_vote: v }); } catch (e) { all.forEach((b) => (b.disabled = false)); return toast(t(e.code === 'SR429' ? 'acWait' : 'acOffline'), 6000); }
  closeDialog(); toast(t('gmThanks')); await hzLoad([...n.c, ...n.c], true); lawRefreshSafe(); hazRedraw();
}

/* ---------- Auf der eigenen Route ---------- */
const hzLines = (r) => [r.ll, ...(r.extra || [])].filter((l) => l?.length > 1);
const hzBoxOf = (r) => hzWiden(boxOf(hzLines(r)), HZ_ROUTE_SNOW);
function hazardsOn(r) { // [{h, d: Meter vom Start}], der Reihe nach; d ist null auf Nebenstücken
  const box = hzBoxOf(r), lines = hzLines(r), D = r.dist || cum(r.ll), out = [];
  for (const h of allHazards()) {
    if (hzOld(h) || !boxHit([...h.c, ...h.c], box)) continue;
    const lim = HZ_SNOW.includes(h.k) ? HZ_ROUTE_SNOW : HZ_ROUTE, n = nearestOnLine(h.c, r.ll);
    if (n.d <= lim) out.push({ h, d: D[n.i - 1] + (D[n.i] - D[n.i - 1]) * n.t }); else if (lines.slice(1).some((l) => nearestOnLine(h.c, l).d <= lim)) out.push({ h, d: null });
  }
  return out.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
}
const hazRows = (l) => `<ul class="shutl">${l.map(({ h, d }) => `<li class="${HZ_SOFT.includes(h.k) ? '' : 'stop'}"><button class="hzrow" data-key="${esc(hzKey(h))}"><b>⚠ ${t('hz_' + h.k)}</b><span class="small"> ${d === null ? '' : t('gmKm', { d: fmtDist(d) }) + ' · '}${hzAge(h.last || h.at)}${h.n > 1 && h.id ? ' · ' + h.n + ' 👥' : ''}</span></button></li>`).join('')}</ul>`;
const hazBind = (el) => el?.querySelectorAll('[data-key]').forEach((b) => (b.onclick = () => { const h = allHazards().find((x) => hzKey(x) === b.dataset.key); if (h) openHazard(h); }));
const hzWhen = (at) => (at ? lawWhen(at) : '–');
function hazHtml(r, done) {
  const l = hazardsOn(r), at = CLOUD_ON ? hzStand(hzBoxOf(r)) : null, miss = CLOUD_ON && !at && done;
  if (!l.length) return !CLOUD_ON ? '' : at ? `<p class="small mut">${t('gmNone', { t: hzWhen(at) })}</p>` : miss ? `<p class="small mut">${t('gmFail')}</p>` : '';
  return `<div class="law warn" role="note"><h3>${t('gmOn')}</h3>${hazRows(l)}${at ? `<p class="small">${t('gmStand', { t: hzWhen(at) })}</p>` : miss ? `<p class="small"><b>${t('gmFail')}</b></p>` : ''}</div>`;
}
let hazShown = null; // {r, done}: Route, deren Kasten gerade zu sehen ist
function hazRedraw() { const el = $('hazBox'); if (el && hazShown) { el.innerHTML = hazHtml(hazShown.r, hazShown.done); hazBind(el); el.hidden = !el.innerHTML; } }
function hazForRoute(r) { // Platzhalter, füllt sich nach dem Laden selbst
  const mine = (hazShown = { r, done: !CLOUD_ON });
  requestAnimationFrame(() => { hazRedraw(); if (CLOUD_ON) hzLoad(hzBoxOf(r)).then(() => { mine.done = true; if (hazShown === mine) hazRedraw(); }); });
  return '<div id="hazBox" hidden></div>';
}
/* Vor dem Start: true, wenn es losgehen darf */
async function hazGate(r) {
  if (!r) return true;
  await Promise.race([hzLoad(hzBoxOf(r)), new Promise((ok) => setTimeout(ok, 3000))]);
  const l = hazardsOn(r); if (!l.some(({ h }) => !HZ_SOFT.includes(h.k))) return true;
  return new Promise((done) => {
    openDialog(`<h2>${t('gmOn')}</h2><div class="law warn">${hazRows(l)}</div><button class="btn wide" id="hzNo">${t('lawBack')}</button><button class="btn alt wide" id="hzGo">${t('shutGateGo')}</button>`);
    $('dlgBody').querySelectorAll('.hzrow').forEach((b) => (b.disabled = true)); // ein zweites Fenster würde diese Frage schließen
    $('hzNo').onclick = () => { closeDialog(); done(false); }; $('hzGo').onclick = () => { closeDialog(); done(true); };
  });
}
function hzAlarm(key, text) { alarm(key, text); if (document.hidden && nativeNote) nativeNote('⚠ ' + t('hazardsTitle'), text); } // Handy-App: auch bei gesperrtem Bildschirm
/* Unterwegs alle 3 Minuten nachsehen. Was seit dem Start auf der Route dazugekommen ist, wird sofort gemeldet, auch wenn es noch weit weg ist. */
function hazWatch(pos) {
  if (!rec || !CLOUD_ON) return;
  const mine = rec, r = rec.route, fresh = () => {
    if (rec !== mine || !r) return;
    const l = hazardsOn(r).filter(({ h }) => !rec.hzSeen[hzKey(h)]); for (const { h } of l) rec.hzSeen[hzKey(h)] = 1;
    const own = new Set(hazards().map(hzKey)), say = l.filter(({ h }) => !HZ_SOFT.includes(h.k) && !own.has(hzKey(h)));
    if (say.length) hzAlarm('hzNew', say.slice(0, 3).map(({ h }) => t('gmNew', { k: t('hz_' + h.k), d: fmtDist(hav(rec.pts.at(-1)?.c || pos, h.c)) })).join(' · '));
  };
  if (!rec.hzSeen) { rec.hzSeen = {}; if (r) for (const { h } of hazardsOn(r)) rec.hzSeen[hzKey(h)] = 1; } // das stand schon vor dem Start da
  if (Date.now() - (rec.hzAt || 0) < HZ_EVERY) return;
  rec.hzAt = Date.now(); hzSend(); const here = hzWiden([...pos, ...pos], 3000);
  Promise.all([hzLoad(here), r && hzLoad(hzBoxOf(r))]).then(fresh);
}

/* ---------- Seite Sicherheit ---------- */
const hzAround = () => (CLOUD_ON ? `<div class="card stack" id="hzNear"></div>` : '');
function hzAroundBind(here) {
  if (!CLOUD_ON) return; const box = hzWiden([...here.c, ...here.c], 20000);
  const draw = (done) => {
    const el = $('hzNear'); if (!el) return;
    const l = allHazards().filter((h) => h.id && !hzOld(h)).map((h) => ({ h, m: hav(here.c, h.c) })).filter((x) => x.m < 20000).sort((a, b) => a.m - b.m), at = hzStand(box);
    el.innerHTML = `<h3>${t('gmAround')}</h3><p class="small mut">${esc(here.name)}</p>${l.slice(0, 20).map(({ h, m }) => `<button class="ritem" data-key="${esc(h.id)}"><span class="txt"><b>⚠ ${t('hz_' + h.k)}</b><span class="meta">${fmtDist(m)} · ${hzAge(h.last || h.at)}${h.n > 1 ? ' · ' + h.n + ' 👥' : ''}</span></span></button>`).join('') || (at ? `<p class="small mut">${t('noHazards')}</p>` : '')}
      ${at ? `<p class="small mut">${t('gmStand', { t: hzWhen(at) })}</p>` : done ? `<p class="small mut">${t('gmFail')}</p>` : ''}`; hazBind(el);
  };
  draw(false); hzLoad(box).then(() => draw(true));
}

/* Wird am Ende von app.js aufgerufen */
function startMelden() {
  if (!CLOUD_ON) return;
  hzSend(); hazView();
  addEventListener('online', () => { hzTried.clear(); hzSend(); hazView(); });
  addEventListener('storage', (e) => { if (e.key === 'sr.hzNet') { hzCells = null; drawHazards(); } }); // die andere App hat neuere geladen
  setInterval(() => { if (!document.hidden || rec) { hzSend(); hazView(); } }, HZ_EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { hzSend(); hazView(); } });
}
