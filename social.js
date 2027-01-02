'use strict';
/* Freunde mit laufendem Stand und Wettbewerbe je Skigebiet. Braucht ein Konto (account.js, Funktionen in konto/datenbank.sql).
   Ohne Konto bleibt die Rangliste über Links (share.js), und die Höhenmeter je Skigebiet stehen nur auf dem Gerät.
   Hinaus gehen nur Summen: für Freunde die der Saison, für einen Wettbewerb die Höhenmeter je Skitag. Nie Wege, Uhrzeiten oder Tempo. */

Object.assign(I18N, {
  soTitle: ['Deine Skigebiete', 'Your ski resorts', 'Tes domaines skiables', 'I tuoi comprensori', 'Tvoja smučišča', 'Tus estaciones', 'Jouw skigebieden', 'Twoje ośrodki'],
  soWhy: ['Höhenmeter bergab in dieser Saison. Tritt einem Wettbewerb bei und vergleiche dich mit allen, die mitmachen.', 'Vertical metres downhill this season. Join a competition and compare yourself with everyone taking part.', 'Dénivelé descendu cette saison. Rejoins une compétition et compare-toi à tous les participants.', 'Dislivello in discesa di questa stagione. Partecipa a una gara e confrontati con tutti gli iscritti.', 'Višinski metri navzdol v tej sezoni. Pridruži se tekmovanju in se primerjaj z vsemi udeleženci.', 'Desnivel de bajada de esta temporada. Únete a una competición y compárate con todos los participantes.', 'Hoogtemeters omlaag dit seizoen. Doe mee aan een wedstrijd en vergelijk je met alle deelnemers.', 'Metry w dół w tym sezonie. Dołącz do rywalizacji i porównaj się ze wszystkimi uczestnikami.'],
  soLocal: ['Höhenmeter bergab in dieser Saison, nach Skigebiet.', 'Vertical metres downhill this season, by ski resort.', 'Dénivelé descendu cette saison, par domaine.', 'Dislivello in discesa di questa stagione, per comprensorio.', 'Višinski metri navzdol v tej sezoni po smučiščih.', 'Desnivel de bajada de esta temporada, por estación.', 'Hoogtemeters omlaag dit seizoen, per skigebied.', 'Metry w dół w tym sezonie według ośrodków.'],
  soNone: ['Noch keine Abfahrten in dieser Saison.', 'No runs yet this season.', 'Pas encore de descentes cette saison.', 'Ancora nessuna discesa in questa stagione.', 'V tej sezoni še ni spustov.', 'Aún no hay bajadas esta temporada.', 'Nog geen afdalingen dit seizoen.', 'W tym sezonie nie ma jeszcze zjazdów.'],
  soDays: ['Skitage: {n}', 'Ski days: {n}', 'Jours de ski : {n}', 'Giorni di sci: {n}', 'Smučarski dnevi: {n}', 'Días de esquí: {n}', 'Skidagen: {n}', 'Dni na nartach: {n}'],
  soPos: ['Platz {p} von {n}', 'Rank {p} of {n}', 'Place {p} sur {n}', 'Posto {p} di {n}', '{p}. mesto od {n}', 'Puesto {p} de {n}', 'Plaats {p} van {n}', 'Miejsce {p} z {n}'],
  soOpen: ['Wettbewerb ansehen', 'View competition', 'Voir la compétition', 'Vedi la gara', 'Poglej tekmovanje', 'Ver la competición', 'Wedstrijd bekijken', 'Zobacz rywalizację'],
  soFind: ['Anderes Skigebiet suchen', 'Find another ski resort', 'Chercher un autre domaine', 'Cerca un altro comprensorio', 'Poišči drugo smučišče', 'Buscar otra estación', 'Ander skigebied zoeken', 'Szukaj innego ośrodka'],
  soFair: ['Es zählen Höhenmeter bergab aus aufgezeichneten Skitagen, höchstens 15.000 am Tag. Tempo zählt nicht.', 'Vertical metres downhill from recorded ski days count, up to 15,000 a day. Speed does not count.', 'Seul compte le dénivelé descendu des journées enregistrées, 15 000 m par jour au plus. La vitesse ne compte pas.', 'Conta il dislivello in discesa delle giornate registrate, al massimo 15.000 al giorno. La velocità non conta.', 'Štejejo višinski metri navzdol iz posnetih smučarskih dni, največ 15.000 na dan. Hitrost ne šteje.', 'Cuenta el desnivel de bajada de los días grabados, como máximo 15.000 al día. La velocidad no cuenta.', 'Hoogtemeters omlaag van opgenomen skidagen tellen, hooguit 15.000 per dag. Snelheid telt niet.', 'Liczą się metry w dół z nagranych dni, najwyżej 15 000 dziennie. Prędkość się nie liczy.'],
  soJoin: ['Mitmachen', 'Join', 'Participer', 'Partecipa', 'Sodeluj', 'Participar', 'Meedoen', 'Dołącz'],
  soLeave: ['Nicht mehr mitmachen', 'Leave competition', 'Ne plus participer', 'Non partecipare più', 'Ne sodeluj več', 'Dejar de participar', 'Niet meer meedoen', 'Zrezygnuj'],
  soNobody: ['Noch macht niemand mit. Sei die erste Person.', 'Nobody has joined yet. Be the first.', 'Personne ne participe encore. Lance-toi en premier.', 'Non partecipa ancora nessuno. Inizia tu.', 'Nihče še ne sodeluje. Bodi na prvem mestu.', 'Aún no participa nadie. Empieza tú.', 'Nog niemand doet mee. Begin jij?', 'Nikt jeszcze nie dołączył. Zacznij jako pierwsza osoba.'],
  soNick: ['Name in der öffentlichen Liste', 'Name in the public list', 'Nom dans la liste publique', 'Nome nella lista pubblica', 'Ime na javnem seznamu', 'Nombre en la lista pública', 'Naam in de openbare lijst', 'Nazwa na liście publicznej'],
  soNickHow: ['Nimm am besten einen Spitznamen, 2 bis 20 Zeichen. Alle mit einem Konto sehen ihn, dazu deine Höhenmeter und Skitage in diesem Gebiet.', 'Best use a nickname, 2 to 20 characters. Everyone with an account sees it, plus your vertical metres and ski days at this resort.', 'Prends plutôt un pseudo, de 2 à 20 caractères. Toute personne avec un compte le voit, ainsi que ton dénivelé et tes jours de ski dans ce domaine.', 'Meglio un soprannome, da 2 a 20 caratteri. Lo vede chiunque abbia un account, insieme al tuo dislivello e ai giorni di sci in questo comprensorio.', 'Najbolje vzdevek, od 2 do 20 znakov. Vidijo ga vsi z računom, skupaj s tvojimi višinskimi metri in dnevi na tem smučišču.', 'Mejor un apodo, de 2 a 20 caracteres. Lo ve cualquiera con cuenta, junto con tu desnivel y tus días de esquí en esta estación.', 'Neem liefst een bijnaam, 2 tot 20 tekens. Iedereen met een account ziet die, plus je hoogtemeters en skidagen in dit gebied.', 'Najlepiej wpisz pseudonim, od 2 do 20 znaków. Widzi go każdy z kontem, a także twoje metry i dni na nartach w tym ośrodku.'],
  soAge: ['Ich bin mindestens 16 Jahre alt.', 'I am at least 16 years old.', 'J’ai au moins 16 ans.', 'Ho almeno 16 anni.', 'Imam vsaj 16 let.', 'Tengo al menos 16 años.', 'Ik ben minstens 16 jaar.', 'Mam co najmniej 16 lat.'],
  soBadNick: ['Dieser Name geht nicht. Bitte 2 bis 20 Zeichen, ohne Links und E-Mail-Adressen.', 'This name does not work. Please use 2 to 20 characters, no links or email addresses.', 'Ce nom ne convient pas : 2 à 20 caractères, sans lien ni adresse e-mail.', 'Questo nome non va bene: da 2 a 20 caratteri, senza link o indirizzi e-mail.', 'To ime ni mogoče. Uporabi 2 do 20 znakov, brez povezav in e-naslovov.', 'Este nombre no vale: de 2 a 20 caracteres, sin enlaces ni correos.', 'Deze naam kan niet. Gebruik 2 tot 20 tekens, zonder links of e-mailadressen.', 'Ta nazwa nie pasuje. Użyj od 2 do 20 znaków, bez linków i adresów e-mail.'],
  soAsk: ['Freundschaft anfragen', 'Send friend request', 'Demander en ami', 'Chiedi l’amicizia', 'Pošlji prošnjo za prijateljstvo', 'Enviar solicitud de amistad', 'Vriendschapsverzoek sturen', 'Wyślij zaproszenie do znajomych'],
  soAskHow: ['Nehmt ihr beide an, seht ihr gegenseitig eure Namen und Saison-Summen.', 'Once you are both friends, you see each other’s names and season totals.', 'Une fois amis, vous voyez vos noms et vos totaux de la saison.', 'Una volta amici, vedete a vicenda nome e totali della stagione.', 'Ko sta prijatelja, vidita ime in sezonske seštevke drug drugega.', 'Al ser amigos, veis vuestros nombres y los totales de la temporada.', 'Als jullie vrienden zijn, zien jullie elkaars naam en seizoenstotalen.', 'Gdy będziecie znajomymi, zobaczycie nawzajem nazwy i sumy sezonu.'],
  soSent: ['Anfrage geschickt', 'Request sent', 'Demande envoyée', 'Richiesta inviata', 'Prošnja je poslana', 'Solicitud enviada', 'Verzoek verstuurd', 'Zaproszenie wysłane'],
  soWants: ['{n} möchte mit dir befreundet sein', '{n} wants to be friends with you', '{n} veut être ton ami(e)', '{n} chiede la tua amicizia', '{n} želi biti s tabo prijatelj', '{n} quiere ser tu amigo/a', '{n} wil vrienden met je worden', '{n} chce dodać cię do znajomych'],
  soYes: ['Annehmen', 'Accept', 'Accepter', 'Accetta', 'Sprejmi', 'Aceptar', 'Accepteren', 'Akceptuj'],
  soNo: ['Ablehnen', 'Decline', 'Refuser', 'Rifiuta', 'Zavrni', 'Rechazar', 'Weigeren', 'Odrzuć'],
  soFriend: ['Ihr seid befreundet', 'You are friends', 'Vous êtes amis', 'Siete amici', 'Prijatelja sta', 'Sois amigos', 'Jullie zijn vrienden', 'Jesteście znajomymi'],
  soCheer: ['{n} anfeuern', 'Cheer on {n}', 'Encourager {n}', 'Fai il tifo per {n}', 'Spodbudi: {n}', 'Animar a {n}', '{n} aanmoedigen', 'Dopinguj: {n}'],
  soCheer_bravo: ['Stark gefahren!', 'Great skiing!', 'Belle performance !', 'Grande!', 'Odlično!', '¡Qué bien!', 'Goed gedaan!', 'Świetna jazda!'],
  soCheer_race: ['Ich hol dich ein!', 'I’ll catch up with you!', 'Je vais te rattraper !', 'Ti raggiungo!', 'Ujamem te!', '¡Te voy a alcanzar!', 'Ik haal je in!', 'Dogonię cię!'],
  soCheer_ride: ['Fahren wir mal zusammen?', 'Shall we ski together?', 'On skie ensemble ?', 'Sciamo insieme?', 'Greva skupaj smučat?', '¿Esquiamos juntos?', 'Zullen we samen skiën?', 'Pojeździmy razem?'],
  soCheered: ['Gruß an {n} geschickt.', 'Sent to {n}.', 'Envoyé à {n}.', 'Inviato a {n}.', 'Poslano: {n}.', 'Enviado a {n}.', 'Verstuurd naar {n}.', 'Wysłano: {n}.'],
  soCheerMax: ['Heute hast du dieser Person schon einen Gruß geschickt.', 'You have already sent this person a greeting today.', 'Tu as déjà envoyé un message à cette personne aujourd’hui.', 'Oggi hai già mandato un saluto a questa persona.', 'Tej osebi si danes že poslal/a pozdrav.', 'Hoy ya has enviado un saludo a esta persona.', 'Je hebt deze persoon vandaag al een groet gestuurd.', 'Dziś już wysłano pozdrowienie do tej osoby.'],
  soReportName: ['Namen melden', 'Report name', 'Signaler le nom', 'Segnala il nome', 'Prijavi ime', 'Denunciar el nombre', 'Naam melden', 'Zgłoś nazwę'],
  soReportCheat: ['Stand kann nicht stimmen', 'Figures cannot be right', 'Chiffres impossibles', 'Dati impossibili', 'Podatki ne morejo držati', 'Los datos no pueden ser ciertos', 'Stand kan niet kloppen', 'Wynik nie może być prawdziwy'],
  soReported: ['Danke, wir sehen uns das an.', 'Thanks, we will look into it.', 'Merci, nous allons vérifier.', 'Grazie, controlleremo.', 'Hvala, preverili bomo.', 'Gracias, lo revisaremos.', 'Bedankt, we kijken ernaar.', 'Dziękujemy, sprawdzimy to.'],
  soBlock: ['Blockieren', 'Block', 'Bloquer', 'Blocca', 'Blokiraj', 'Bloquear', 'Blokkeren', 'Zablokuj'],
  soBlockAsk: ['Ihr seht euch dann nicht mehr, und Anfragen und Grüße kommen nicht mehr an.', 'You will no longer see each other, and requests and greetings will not arrive.', 'Vous ne vous verrez plus, et ni demandes ni messages n’arriveront.', 'Non vi vedrete più, e richieste e saluti non arriveranno.', 'Ne bosta se več videla, prošnje in pozdravi ne bodo prispeli.', 'Dejaréis de veros y no llegarán solicitudes ni saludos.', 'Jullie zien elkaar niet meer, en verzoeken en groeten komen niet aan.', 'Nie będziecie się widzieć, a zaproszenia i pozdrowienia nie dotrą.'],
  soUnblock: ['Blockierung aufheben: {n}', 'Unblock {n}', 'Débloquer {n}', 'Sblocca {n}', 'Odblokiraj: {n}', 'Desbloquear a {n}', '{n} deblokkeren', 'Odblokuj: {n}'],
  soLive: ['Bei Freunden mit Konto aktualisiert sich der Stand von selbst.', 'For friends with an account, figures update by themselves.', 'Pour les amis avec un compte, les chiffres se mettent à jour tout seuls.', 'Per gli amici con un account i dati si aggiornano da soli.', 'Pri prijateljih z računom se podatki posodabljajo sami.', 'Los datos de amigos con cuenta se actualizan solos.', 'Bij vrienden met een account wordt de stand vanzelf bijgewerkt.', 'Wyniki znajomych z kontem aktualizują się same.'],
  soStart: ['Stand mit Freunden teilen', 'Share figures with friends', 'Partager tes chiffres avec tes amis', 'Condividi i dati con gli amici', 'Deli podatke s prijatelji', 'Compartir datos con amigos', 'Stand delen met vrienden', 'Udostępnij wyniki znajomym'],
  soStartHow: ['Freunde sehen dann deinen Namen, Tage und Höhenmeter der Saison, immer auf dem neuesten Stand. Deine Wege, Uhrzeiten und dein Tempo sehen sie nicht.', 'Friends then see your name, days and vertical metres of the season, always up to date. They do not see your tracks, times or speed.', 'Tes amis voient ton nom, tes jours et ton dénivelé de la saison, toujours à jour. Ils ne voient ni tes tracés, ni tes horaires, ni ta vitesse.', 'Gli amici vedono nome, giorni e dislivello della stagione, sempre aggiornati. Non vedono percorsi, orari o velocità.', 'Prijatelji vidijo tvoje ime, dneve in višinske metre sezone, vedno sveže. Poti, ur in hitrosti ne vidijo.', 'Tus amigos ven tu nombre, días y desnivel de la temporada, siempre al día. No ven tus recorridos, horas ni velocidad.', 'Vrienden zien je naam, dagen en hoogtemeters van het seizoen, altijd actueel. Je routes, tijden en snelheid zien ze niet.', 'Znajomi widzą twoją nazwę, dni i metry sezonu, zawsze aktualne. Nie widzą tras, godzin ani prędkości.'],
  soOn: ['Teilen einschalten', 'Turn on sharing', 'Activer le partage', 'Attiva la condivisione', 'Vklopi deljenje', 'Activar', 'Delen aanzetten', 'Włącz udostępnianie'],
  soOff: ['Teilen beenden', 'Stop sharing', 'Arrêter le partage', 'Interrompi la condivisione', 'Končaj deljenje', 'Dejar de compartir', 'Stoppen met delen', 'Zakończ udostępnianie'],
  soOffHow: ['Du verschwindest aus allen Wettbewerben und aus den Listen deiner Freunde. Deine Touren und dein Konto bleiben.', 'You disappear from all competitions and from your friends’ lists. Your tours and account stay.', 'Tu disparais de toutes les compétitions et des listes de tes amis. Tes sorties et ton compte restent.', 'Sparisci da tutte le gare e dalle liste degli amici. Uscite e account restano.', 'Izgineš iz vseh tekmovanj in s seznamov prijateljev. Ture in račun ostanejo.', 'Desapareces de todas las competiciones y de las listas de tus amigos. Tus salidas y tu cuenta se quedan.', 'Je verdwijnt uit alle wedstrijden en uit de lijsten van je vrienden. Je tochten en account blijven.', 'Znikniesz ze wszystkich rywalizacji i list znajomych. Trasy i konto zostaną.'],
  soLogin: ['Dafür brauchst du ein Konto.', 'You need an account for this.', 'Il te faut un compte.', 'Ti serve un account.', 'Za to potrebuješ račun.', 'Necesitas una cuenta.', 'Hiervoor heb je een account nodig.', 'Do tego potrzebne jest konto.'],
  soFail: ['Das hat gerade nicht geklappt. Versuche es später nochmal.', 'That did not work just now. Please try again later.', 'Ça n’a pas marché. Réessaie plus tard.', 'Non ha funzionato. Riprova più tardi.', 'Trenutno ni uspelo. Poskusi pozneje.', 'No ha funcionado. Inténtalo más tarde.', 'Dat lukte nu niet. Probeer het later opnieuw.', 'Nie udało się. Spróbuj później.'],
});

/* ---------- Welche Abfahrt gehört zu welchem Skigebiet? (data/skigebiete-1.json, gebaut mit tools/gebiete) ---------- */
let RESORTS = null, resortsLoading = null; // {name: Map Id → [Id, Name, Land], at: Map 'x,y' → Id}
function loadResorts() {
  return (resortsLoading ||= getJSON('data/skigebiete-1.json').then((d) => {
    if (!d) { resortsLoading = null; return false; }
    const at = new Map(); for (const [y, r] of Object.entries(d.c)) for (let i = 0; i < r.length; i += 2) at.set(r[i] + ',' + y, d.r[r[i + 1]][0]);
    RESORTS = { name: new Map(d.r.map((r) => [r[0], r])), at }; return true;
  }));
}
function resortAt(p) { // auch neben der Piste: bis zwei Quadrate, also rund 2 km
  const x = Math.floor(p[0] * 100), y = Math.floor(p[1] * 100); let best = null, bd = 9;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const id = RESORTS.at.get(`${x + dx},${y + dy}`), d = dx * dx * 0.5 + dy * dy; if (id && d < bd) { bd = d; best = id; } }
  return best;
}
const resortName = (id) => RESORTS?.name.get(id)?.[1] || id;
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function myResorts(season = seasonOf(Date.now())) { // [{id, down, days: Map Tag → Höhenmeter}], das meiste zuerst
  const out = new Map(); if (!RESORTS) return [];
  const add = (p, hm, day) => { const id = p && hm > 0 ? resortAt(p) : null; if (!id) return; const r = out.get(id) || { id, down: 0, days: new Map() }; r.down += hm; r.days.set(day, (r.days.get(day) || 0) + hm); out.set(id, r); };
  for (const x of readTours()) {
    if (x.sim || x.area !== 'ski' || seasonOf(x.date) !== season || !x.pts?.length) continue;
    const runs = (x.segs || []).filter((s) => s.k === 'run'), day = dayKey(x.date); let i = 0;
    if (!runs.length) add(x.pts[x.pts.length >> 1], x.runVert, day);
    for (const s of runs) { while (i < x.pts.length - 1 && x.pts[i][3] < s.t0) i++; add(x.pts[i], s.hm, day); }
  }
  return [...out.values()].sort((a, b) => b.down - a.down);
}

/* ---------- Verbindung ---------- */
const signedIn = () => !!session() && !session().dead;
const rpc = (name, body = {}) => my('/rest/v1/rpc/' + name, { method: 'POST', body });
const social = () => { const s = store.get('sr.soc', null); return signedIn() && s?.uid === session().uid ? s : null; }; // letzter bekannter Stand, damit die Listen auch ohne Netz da sind
const sharing = () => !!social()?.me;
async function pullSocial() { const uid = session()?.uid, d = await rpc('social_state'); if (session()?.uid !== uid) return null; const s = { ...d, uid, sig: social()?.sig }; store.set('sr.soc', s); if (!d.me) store.del('sr.live'); liveRun(); return s; }
async function putMe() { const s = myStats(); await rpc('social_put', { p_name: profile.name || t('frFriend'), p_fid: myId(), p_season: s.season, p_days: s.days, p_down: Math.round(s.down), p_up: Math.round(s.up) }); }
const compRows = (r) => (r ? [...r.days].map(([d, h]) => ({ d, h: Math.round(h) })) : []);
/* Läuft nach jedem Abgleich der Touren, dann kennt dieses Handy auch die Touren der anderen Geräte */
let socialAt = 0;
async function syncSocial() {
  let S = await pullSocial(); if (!S) return;
  if (S.me) {
    const codes = store.get('sr.frcodes', []); for (const c of codes) await rpc('friend_code', { p_code: c }); if (codes.length) store.del('sr.frcodes');
    const joined = S.comps.map((c) => c.resort).sort(), ready = !joined.length || (await loadResorts()), mine = joined.length && ready ? myResorts() : [];
    const m = myStats(), rows = joined.map((id) => [id, compRows(mine.find((r) => r.id === id))]), sig = JSON.stringify([profile.name, m, rows, S.season]);
    if (S.season === m.season && ready && sig !== S.sig) {
      await putMe(); for (const [id, l] of rows) await rpc('comp_put', { p_resort: id, p_rows: l });
      S = await pullSocial(); if (S) store.set('sr.soc', { ...S, sig });
    } else if (codes.length) await pullSocial();
  }
  socialAt = Date.now();
}
/* Beim Öffnen des Logbuchs nachsehen, was Freunde gemacht haben, höchstens einmal in der Minute */
function peekSocial() { if (!signedIn() || Date.now() - socialAt < 60000) return; socialAt = Date.now(); syncNow(); }
async function attempt(fn) { try { await fn(); return true; } catch (e) { console.warn('Freunde:', e.message); toast(t(e.status === 429 || e.code === 'SR429' ? 'acWait' : e.code === 'SR400' ? 'soBadNick' : 'soFail'), 6000); return false; } }
const redrawLog = () => { if (tabNow === 'log') renderLog(); };

/* ---------- Teilen einschalten und beenden ---------- */
function shareOn(then) { // then: danach weiter, erst wenn zugestimmt ist
  if (sharing()) return then();
  if (!signedIn()) return loginDialog((ok) => { if (ok) shareOn(then); });
  openDialog(`<h2>${t('soStart')}</h2><p class="mut">${t('soStartHow')}</p><label class="f">${t('yourName')}<input type="text" id="soName" maxlength="40" value="${esc(profile.name || '')}"></label>
    <button class="btn wide" id="soYes">${t('soOn')}</button><button class="btn alt wide" id="soX">${t('cancel')}</button>`);
  $('soX').onclick = closeDialog;
  $('soYes').onclick = async () => {
    const n = $('soName').value.trim(); if (!n) { $('soName').focus(); return toast(t('frNeedName')); }
    profile.name = n; saveProfile(); renderAvatar(); $('soYes').disabled = true;
    if (await attempt(async () => { await putMe(); await pullSocial(); })) { closeDialog(); redrawLog(); then(); } else if ($('soYes')) $('soYes').disabled = false;
  };
}
const shareOff = () => ask(t('soOff'), t('soOffHow'), t('soOff'), true, async () => { if (await attempt(async () => { await rpc('social_off'); await pullSocial(); })) { closeDialog(); redrawLog(); } });

/* ---------- Freunde: Teile für die Karte in share.js ---------- */
const liveFriends = () => (social()?.friends || []).map((f) => ({ ...f, id: f.fid || f.pid }));
/* Laufender Stand schlägt den aus einem Link */
function allFriends() { const live = liveFriends(), ids = new Set(live.map((f) => f.id)); return [...live, ...friends().filter((f) => !ids.has(f.id))]; }
function socialTop() {
  const S = social(); if (!S?.me) return '';
  return S.asks.map((p) => `<div class="card stack soask"><b>${esc(t('soWants', { n: p.nick || t('frFriend') }))}</b><div class="row"><button class="btn" data-yes="${p.pid}" style="flex:1">${t('soYes')}</button><button class="btn alt" data-no="${p.pid}" style="flex:1">${t('soNo')}</button></div><button class="btn alt wide" data-bl="${p.pid}" data-n="${esc(p.nick)}">${t('soBlock')}</button></div>`).join('')
    + S.cheers.slice(0, 5).map((c) => `<p class="cheer">${CHEERS[c.kind]} <b>${esc(c.nick || t('frFriend'))}</b>: ${t('soCheer_' + c.kind)} <small class="mut">${fmtDate(Date.parse(c.day + 'T12:00'))}</small></p>`).join('');
}
const socialEnd = () => (!CLOUD_ON ? '' : `<p class="hint">${t('soLive')}</p>${sharing() ? `${social().blocked.map((b) => `<button class="btn alt wide" data-un="${b.pid}">${esc(t('soUnblock', { n: b.nick || t('frFriend') }))}</button>`).join('')}<button class="btn alt wide" id="soOff">${t('soOff')}</button>` : ''}`);
function bindSocial(el) {
  const go = (sel, name) => el.querySelectorAll(sel).forEach((b) => (b.onclick = async () => { b.disabled = true; await attempt(async () => { await rpc(name, { p_pid: b.dataset.yes || b.dataset.no || b.dataset.un }); await pullSocial(); }); renderLog(); }));
  go('[data-yes]', 'friend_yes'); go('[data-no]', 'friend_drop'); go('[data-un]', 'unblock');
  el.querySelectorAll('[data-bl]').forEach((b) => (b.onclick = () => blockDialog(b.dataset.bl)));
  el.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = () => { const f = liveFriends().find((x) => x.pid === b.dataset.pid); if (f) personDialog({ pid: f.pid, nick: f.name, rel: 'yes' }); }));
  if ($('soOff')) $('soOff').onclick = shareOff;
}

/* ---------- Wettbewerbe ---------- */
const CHEERS = { bravo: '👏', race: '😎', ride: '🎿' };
function resortsCard() {
  if (APP.id !== 'ski') return '';
  if (!RESORTS) { loadResorts().then((ok) => ok && redrawLog()); return ''; }
  const mine = myResorts(), comps = new Map((social()?.comps || []).map((c) => [c.resort, c])); if (!mine.length && !CLOUD_ON) return '';
  const list = [...mine, ...[...comps.keys()].filter((id) => !mine.some((r) => r.id === id)).map((id) => ({ id, down: 0, days: new Map() }))];
  const row = (r) => { const c = comps.get(r.id), tag = CLOUD_ON ? 'button' : 'div';
    return `<${tag} class="ritem" ${CLOUD_ON ? `data-comp="${esc(r.id)}"` : ''}><span class="grade" style="background:${AREAS.ski.color}">${c ? '🏆' : '⛷️'}</span><span class="txt"><b>${esc(resortName(r.id))}</b><span class="meta">↓ ${fmtN(r.down)} m · ${t('soDays', { n: r.days.size })}</span>${CLOUD_ON ? `<span class="meta" style="display:block">${c ? `<b class="upc">${t('soPos', { p: c.pos, n: c.n })}</b>` : t('soOpen') + ' ›'}</span>` : ''}</span></${tag}>`; };
  return `<div class="card stack" id="soCard"><h3>🏔️ ${t('soTitle')}</h3><p class="mut">${t(CLOUD_ON ? 'soWhy' : 'soLocal')}</p>
    <div class="list">${list.map(row).join('') || `<p class="empty">${t('soNone')}</p>`}</div>
    ${CLOUD_ON ? `<button class="btn alt wide" id="soFind">${t('soFind')}</button>` : ''}</div>`;
}
function bindResorts() {
  if (!$('soCard')) return;
  $('soCard').querySelectorAll('[data-comp]').forEach((b) => (b.onclick = () => compDialog(b.dataset.comp)));
  if ($('soFind')) $('soFind').onclick = findResort;
}
function findResort() {
  openDialog(`<h2>${t('soFind')}</h2><input type="text" id="soQ" aria-label="${t('soFind')}" autocomplete="off"><div class="list" id="soRes"></div><button class="btn alt wide" id="soX">${t('close')}</button>`);
  $('soX').onclick = closeDialog; $('soQ').focus();
  $('soQ').oninput = () => {
    const q = norm($('soQ').value.trim()), hit = q.length < 2 ? [] : [...RESORTS.name.values()].filter((r) => norm(r[1]).includes(q)).slice(0, 8);
    $('soRes').innerHTML = hit.map((r) => `<button class="ritem" data-comp="${esc(r[0])}"><span class="txt"><b>${esc(r[1])}</b><span class="meta">${esc(r[2])}</span></span></button>`).join('') || (q.length < 2 ? '' : `<p class="empty">${t('noResults')}</p>`);
    $('soRes').querySelectorAll('[data-comp]').forEach((b) => (b.onclick = () => compDialog(b.dataset.comp)));
  };
}
async function compDialog(id) {
  const name = esc(resortName(id));
  if (!signedIn()) {
    openDialog(`<h2>🏆 ${name}</h2><p class="mut">${t('soWhy')} ${t('soLogin')}</p><button class="btn wide" id="soIn">${t('acLogin')}</button><button class="btn alt wide" id="soX">${t('cancel')}</button>`);
    $('soX').onclick = closeDialog; $('soIn').onclick = () => loginDialog((ok) => { if (ok) compDialog(id); }); return;
  }
  openDialog(`<h2>🏆 ${name}</h2><div class="bar" id="soWait"><i style="width:40%"></i></div>`); const wait = $('soWait');
  let d = null; const ok = await attempt(async () => { d = await rpc('comp_list', { p_resort: id }); });
  if (!wait.isConnected || $('dlg').hidden) return; // inzwischen woanders
  if (!ok) return closeDialog();
  const me = d.rows.find((x) => x.me), row = (x, i) => `<li class="${x.me ? 'me' : ''}"><b>${x.pos}</b><span>${esc(x.nick || t('frFriend'))}${x.me ? ` (${t('frYou')})` : x.rel === 'yes' ? ' ★' : ''}<small>${t('soDays', { n: x.days })}</small></span><span class="v">${fmtN(x.down)} m</span>${x.me || !me ? '<span></span>' : `<button class="icon" data-p="${i}" aria-label="${esc(t('soCheer', { n: x.nick || t('frFriend') }))}">👋</button>`}</li>`;
  openDialog(`<h2>🏆 ${name}</h2><p class="mut">${me ? t('soPos', { p: me.pos, n: d.n }) : d.n ? '' : t('soNobody')}</p>
    ${me ? '' : `<button class="btn wide" id="soGo">${t('soJoin')}</button>`}
    ${d.rows.length ? `<ol class="rank">${d.rows.map(row).join('')}</ol>` : ''}<p class="hint">${t('soFair')}</p>
    ${me ? `<button class="btn alt wide" id="soLv">${t('soLeave')}</button>` : ''}<button class="btn alt wide" id="soX">${t('close')}</button>`);
  $('soX').onclick = closeDialog;
  if ($('soGo')) $('soGo').onclick = () => shareOn(() => joinDialog(id));
  if ($('soLv')) $('soLv').onclick = async () => { $('soLv').disabled = true; await attempt(async () => { await rpc('comp_leave', { p_resort: id }); await pullSocial(); }); redrawLog(); compDialog(id); };
  $('dlgBody').querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => personDialog(d.rows[+b.dataset.p], () => compDialog(id))));
}
function joinDialog(id) {
  openDialog(`<h2>${t('soJoin')}: ${esc(resortName(id))}</h2><label class="f">${t('soNick')}<input type="text" id="soNick" maxlength="20" autocomplete="off" value="${esc(social()?.me?.nick || '')}"></label><p class="hint">${t('soNickHow')}</p>
    <label class="row"><input type="checkbox" id="soAge"> ${t('soAge')}</label><button class="btn wide" id="soYes">${t('soJoin')}</button><button class="btn alt wide" id="soX">${t('cancel')}</button><p class="hint">${legalLink()}</p>`);
  $('soX').onclick = closeDialog;
  $('soYes').onclick = async () => {
    const n = $('soNick').value.trim(); if (n.length < 2 || /[@/<>]|www\./.test(n)) { $('soNick').focus(); return toast(t('soBadNick'), 5000); }
    if (!$('soAge').checked) { $('soAge').focus(); return toast(t('soAge')); }
    $('soYes').disabled = true;
    const ok = await attempt(async () => { await loadResorts(); await rpc('comp_join', { p_resort: id, p_nick: n }); await rpc('comp_put', { p_resort: id, p_rows: compRows(myResorts().find((r) => r.id === id)) }); await pullSocial(); });
    if (ok) { redrawLog(); compDialog(id); } else if ($('soYes')) $('soYes').disabled = false;
  };
}
function personDialog(p, back = closeDialog) {
  const n = p.nick || t('frFriend');
  openDialog(`<h2>${esc(n)}</h2>
    ${p.rel === 'yes' ? `<p class="mut">★ ${t('soFriend')}</p>` : p.rel === 'sent' ? `<p class="mut">${t('soSent')}</p>` : `<button class="btn wide" id="soAsk">${t(p.rel === 'ask' ? 'soYes' : 'soAsk')}</button><p class="hint">${t('soAskHow')}</p>`}
    <h3>${esc(t('soCheer', { n }))}</h3>${Object.entries(CHEERS).map(([k, em]) => `<button class="btn alt wide" data-ch="${k}">${em} ${t('soCheer_' + k)}</button>`).join('')}
    <div class="row"><button class="btn alt" id="soRN" style="flex:1">${t('soReportName')}</button><button class="btn alt" id="soRC" style="flex:1">${t('soReportCheat')}</button></div>
    <button class="btn alt wide" id="soBl">${t('soBlock')}</button><button class="btn alt wide" id="soX">${t('close')}</button>`);
  $('soX').onclick = back;
  if ($('soAsk')) $('soAsk').onclick = async () => { $('soAsk').disabled = true; if (await attempt(async () => { await rpc('friend_ask', { p_pid: p.pid }); await pullSocial(); })) { toast(t(p.rel === 'ask' ? 'soFriend' : 'soSent')); redrawLog(); back(); } else if ($('soAsk')) $('soAsk').disabled = false; };
  $('dlgBody').querySelectorAll('[data-ch]').forEach((b) => (b.onclick = () => attempt(async () => { const sent = await rpc('cheer', { p_pid: p.pid, p_kind: b.dataset.ch }); toast(t(sent ? 'soCheered' : 'soCheerMax', { n })); })));
  for (const [k, why] of [['soRN', 'name'], ['soRC', 'cheat']]) $(k).onclick = () => attempt(async () => { await rpc('report', { p_pid: p.pid, p_why: why }); toast(t('soReported')); });
  $('soBl').onclick = () => blockDialog(p.pid, back);
}
const blockDialog = (pid, back = closeDialog) => ask(t('soBlock'), t('soBlockAsk'), t('soBlock'), true, async () => { if (await attempt(async () => { await rpc('block', { p_pid: pid }); await pullSocial(); })) { redrawLog(); back(); } });
