'use strict';
/* Abo und die 1.000 Gratis-Plätze (Datenbank: konto/abo.sql, Preise und Schalter: config.js).
   Regel: Bis alle Plätze vergeben sind, ist für alle alles frei. Danach brauchen neue Nutzer für die Extras ein Abo, Gratis-Mitglieder nie.
   Im Zweifel bleibt alles offen: ohne Netz, ohne Konten, bei unbekanntem Stand und solange man noch nicht kaufen kann.
   Karte, Aufnahme, Teilen, Lawinenlage, Warnungen, Karte ohne Netz und Notruf werden nie gesperrt. */
Object.assign(I18N, {
  abTitle: ['Kostenlos für die ersten {m}', 'Free for the first {m}', 'Gratuit pour les {m} premiers', 'Gratis per i primi {m}', 'Brezplačno za prvih {m}', 'Gratis para los primeros {m}', 'Gratis voor de eerste {m}', 'Za darmo dla pierwszych {m}'],
  abHow: ['Die ersten {m} Nutzer bekommen SkiRoute und GipfelRoute dauerhaft kostenlos. Melde dich an und nimm eine Tour auf, dann gehört dir ein Platz.', 'The first {m} users get SkiRoute and GipfelRoute free for good. Sign in and record a tour, and a spot is yours.', 'Les {m} premiers utilisateurs ont SkiRoute et GipfelRoute gratuitement et pour toujours. Connecte-toi et enregistre une sortie pour obtenir ta place.', 'I primi {m} utenti hanno SkiRoute e GipfelRoute gratis per sempre. Accedi e registra un’uscita per ottenere il tuo posto.', 'Prvih {m} uporabnikov ima SkiRoute in GipfelRoute trajno brezplačno. Prijavi se in posnemi turo, pa je mesto tvoje.', 'Los primeros {m} usuarios tienen SkiRoute y GipfelRoute gratis para siempre. Inicia sesión y graba una salida para conseguir tu plaza.', 'De eerste {m} gebruikers krijgen SkiRoute en GipfelRoute voorgoed gratis. Log in en neem een tocht op, dan is een plek van jou.', 'Pierwszych {m} użytkowników ma SkiRoute i GipfelRoute na stałe za darmo. Zaloguj się i nagraj turę, a miejsce będzie twoje.'],
  abTour: ['Dir fehlt nur noch eine aufgenommene Tour, dann gehört dir ein Platz.', 'You only need one recorded tour, then a spot is yours.', 'Il te manque seulement une sortie enregistrée pour obtenir ta place.', 'Ti manca solo un’uscita registrata per ottenere il posto.', 'Manjka ti le še ena posneta tura, pa je mesto tvoje.', 'Solo te falta una salida grabada para conseguir tu plaza.', 'Je hebt alleen nog één opgenomen tocht nodig voor je plek.', 'Brakuje ci tylko jednej nagranej tury, by zdobyć miejsce.'],
  abLeft: ['Noch {n} von {m} Plätzen frei', '{n} of {m} spots left', 'Encore {n} places sur {m}', 'Ancora {n} posti su {m}', 'Prostih mest: {n} od {m}', 'Quedan {n} de {m} plazas', 'Nog {n} van {m} plekken vrij', 'Wolne miejsca: {n} z {m}'],
  abYou: ['Du bist Gratis-Mitglied Nr. {n}. Beide Apps bleiben für dich dauerhaft kostenlos.', 'You are free member no. {n}. Both apps stay free for you for good.', 'Tu es membre gratuit n° {n}. Les deux applis restent gratuites pour toi, pour toujours.', 'Sei il membro gratuito n. {n}. Entrambe le app restano gratis per te, per sempre.', 'Si brezplačni član št. {n}. Obe aplikaciji ostaneta zate trajno brezplačni.', 'Eres el miembro gratuito n.º {n}. Las dos apps serán siempre gratis para ti.', 'Je bent gratis lid nr. {n}. Beide apps blijven voor jou voorgoed gratis.', 'Jesteś darmowym członkiem nr {n}. Obie aplikacje pozostaną dla ciebie na stałe darmowe.'],
  abName: ['Abo', 'Subscription', 'Abonnement', 'Abbonamento', 'Naročnina', 'Suscripción', 'Abonnement', 'Subskrypcja'],
  abOn: ['Dein Abo läuft bis {d}.', 'Your subscription runs until {d}.', 'Ton abonnement court jusqu’au {d}.', 'Il tuo abbonamento è valido fino al {d}.', 'Tvoja naročnina velja do {d}.', 'Tu suscripción es válida hasta el {d}.', 'Je abonnement loopt tot {d}.', 'Twoja subskrypcja jest ważna do {d}.'],
  abFull: ['Alle {m} Gratis-Plätze sind vergeben.', 'All {m} free spots are taken.', 'Les {m} places gratuites sont toutes prises.', 'Tutti i {m} posti gratuiti sono assegnati.', 'Vseh {m} brezplačnih mest je oddanih.', 'Las {m} plazas gratuitas ya están ocupadas.', 'Alle {m} gratis plekken zijn vergeven.', 'Wszystkie {m} darmowych miejsc jest zajętych.'],
  abUsed: ['Deine {n} kostenlosen Routen für diesen Monat sind verbraucht.', 'You have used your {n} free routes for this month.', 'Tu as utilisé tes {n} itinéraires gratuits de ce mois.', 'Hai usato i tuoi {n} percorsi gratuiti di questo mese.', 'Brezplačne poti za ta mesec ({n}) so porabljene.', 'Has usado tus {n} rutas gratuitas de este mes.', 'Je {n} gratis routes voor deze maand zijn op.', 'Wykorzystano darmowe trasy na ten miesiąc ({n}).'],
  abNeed: ['Dafür brauchst du ein Abo.', 'You need a subscription for this.', 'Il te faut un abonnement pour cela.', 'Per questo serve un abbonamento.', 'Za to potrebuješ naročnino.', 'Para esto necesitas una suscripción.', 'Hiervoor heb je een abonnement nodig.', 'Do tego potrzebna jest subskrypcja.'],
  abGet: ['Mit Abo: persönliche Routen ohne Begrenzung, Runden für zwei Gruppen und Routen als PDF.', 'With a subscription: unlimited personal routes, routes for two groups and routes as PDF.', 'Avec l’abonnement : itinéraires personnels illimités, parcours pour deux groupes et itinéraires en PDF.', 'Con l’abbonamento: percorsi personali illimitati, giri per due gruppi e percorsi in PDF.', 'Z naročnino: neomejene osebne poti, krogi za dve skupini in poti v PDF.', 'Con suscripción: rutas personales ilimitadas, rutas para dos grupos y rutas en PDF.', 'Met abonnement: onbeperkt persoonlijke routes, rondes voor twee groepen en routes als pdf.', 'Z subskrypcją: osobiste trasy bez limitu, trasy dla dwóch grup i trasy w PDF.'],
  abAlways: ['Immer kostenlos: Karte, auch ohne Netz, Aufnahme, Teilen, Lawinenlage, Warnungen und Notruf.', 'Always free: map, also offline, recording, sharing, avalanche danger, warnings and emergency help.', 'Toujours gratuit : carte, même hors ligne, enregistrement, partage, risque d’avalanche, alertes et secours.', 'Sempre gratis: mappa, anche offline, registrazione, condivisione, pericolo valanghe, avvisi ed emergenza.', 'Vedno brezplačno: zemljevid, tudi brez povezave, snemanje, deljenje, plazovna nevarnost, opozorila in klic v sili.', 'Siempre gratis: mapa, también sin conexión, grabación, compartir, peligro de aludes, avisos y emergencias.', 'Altijd gratis: kaart, ook offline, opname, delen, lawinegevaar, waarschuwingen en noodhulp.', 'Zawsze za darmo: mapa, także offline, nagrywanie, udostępnianie, zagrożenie lawinowe, ostrzeżenia i pomoc w nagłych wypadkach.'],
  abBoth: ['Beide Apps', 'Both apps', 'Les deux applis', 'Entrambe le app', 'Obe aplikaciji', 'Las dos apps', 'Beide apps', 'Obie aplikacje'],
  abYear: ['{p} im Jahr', '{p} per year', '{p} par an', '{p} all’anno', '{p} na leto', '{p} al año', '{p} per jaar', '{p} rocznie'],
  abFam: ['Familie, 5 Personen', 'Family, 5 people', 'Famille, 5 personnes', 'Famiglia, 5 persone', 'Družina, 5 oseb', 'Familia, 5 personas', 'Gezin, 5 personen', 'Rodzina, 5 osób'],
  abFamHow: ['Das Familienabo gilt für beide Apps. Jeder nutzt sein eigenes Konto.', 'The family plan covers both apps. Everyone uses their own account.', 'L’abonnement famille vaut pour les deux applis. Chacun utilise son propre compte.', 'L’abbonamento famiglia vale per entrambe le app. Ognuno usa il proprio account.', 'Družinska naročnina velja za obe aplikaciji. Vsak uporablja svoj račun.', 'La suscripción familiar vale para las dos apps. Cada persona usa su propia cuenta.', 'Het gezinsabonnement geldt voor beide apps. Iedereen gebruikt een eigen account.', 'Subskrypcja rodzinna obejmuje obie aplikacje. Każdy korzysta z własnego konta.'],
  abFamName: ['Familienabo', 'Family plan', 'Abonnement famille', 'Abbonamento famiglia', 'Družinska naročnina', 'Suscripción familiar', 'Gezinsabonnement', 'Subskrypcja rodzinna'],
  abFamN: ['{n} von 5 Personen dabei', '{n} of 5 people joined', '{n} personnes sur 5', '{n} persone su 5', 'Pridruženih oseb: {n} od 5', '{n} de 5 personas', '{n} van 5 personen doen mee', 'Osoby: {n} z 5'],
  abYouToo: ['Du', 'You', 'Toi', 'Tu', 'Ti', 'Tú', 'Jij', 'Ty'],
  abNoName: ['Ohne Namen', 'No name', 'Sans nom', 'Senza nome', 'Brez imena', 'Sin nombre', 'Zonder naam', 'Bez imienia'],
  abInvite: ['Familie einladen', 'Invite family', 'Inviter la famille', 'Invita la famiglia', 'Povabi družino', 'Invitar a la familia', 'Gezin uitnodigen', 'Zaproś rodzinę'],
  abInvText: ['Komm in mein Familienabo für SkiRoute und GipfelRoute:', 'Join my family plan for SkiRoute and GipfelRoute:', 'Rejoins mon abonnement famille pour SkiRoute et GipfelRoute :', 'Entra nel mio abbonamento famiglia per SkiRoute e GipfelRoute:', 'Pridruži se moji družinski naročnini za SkiRoute in GipfelRoute:', 'Únete a mi suscripción familiar de SkiRoute y GipfelRoute:', 'Doe mee met mijn gezinsabonnement voor SkiRoute en GipfelRoute:', 'Dołącz do mojej subskrypcji rodzinnej SkiRoute i GipfelRoute:'],
  abJoin: ['Beitreten', 'Join', 'Rejoindre', 'Entra', 'Pridruži se', 'Unirme', 'Meedoen', 'Dołącz'],
  abJoinHow: ['Du wurdest in ein Familienabo eingeladen. Es ist für dich kostenlos und gilt für beide Apps. Wer bezahlt, sieht deinen Namen, aber nicht deine Touren.', 'You have been invited to a family plan. It is free for you and covers both apps. The person paying sees your name, but not your tours.', 'Tu es invité dans un abonnement famille. Il est gratuit pour toi et vaut pour les deux applis. La personne qui paie voit ton nom, mais pas tes sorties.', 'Hai ricevuto un invito a un abbonamento famiglia. Per te è gratis e vale per entrambe le app. Chi paga vede il tuo nome, ma non le tue uscite.', 'Prejel si povabilo v družinsko naročnino. Zate je brezplačna in velja za obe aplikaciji. Plačnik vidi tvoje ime, ne pa tvojih tur.', 'Tienes una invitación a una suscripción familiar. Para ti es gratis y vale para las dos apps. Quien paga ve tu nombre, pero no tus salidas.', 'Je bent uitgenodigd voor een gezinsabonnement. Het is gratis voor jou en geldt voor beide apps. Wie betaalt ziet je naam, maar niet je tochten.', 'Masz zaproszenie do subskrypcji rodzinnej. Dla ciebie jest darmowa i obejmuje obie aplikacje. Osoba płacąca widzi twoje imię, ale nie twoje tury.'],
  abJoined: ['Du bist jetzt im Familienabo.', 'You are now on the family plan.', 'Tu fais maintenant partie de l’abonnement famille.', 'Ora fai parte dell’abbonamento famiglia.', 'Zdaj si v družinski naročnini.', 'Ya estás en la suscripción familiar.', 'Je zit nu in het gezinsabonnement.', 'Jesteś teraz w subskrypcji rodzinnej.'],
  abJoin_full: ['Dieses Familienabo hat schon 5 Personen.', 'This family plan already has 5 people.', 'Cet abonnement famille compte déjà 5 personnes.', 'Questo abbonamento famiglia ha già 5 persone.', 'Ta družinska naročnina ima že 5 oseb.', 'Esta suscripción familiar ya tiene 5 personas.', 'Dit gezinsabonnement heeft al 5 personen.', 'Ta subskrypcja rodzinna ma już 5 osób.'],
  abJoin_bad: ['Diese Einladung gilt nicht mehr. Lass dir eine neue schicken.', 'This invitation is no longer valid. Ask for a new one.', 'Cette invitation n’est plus valable. Demandes-en une nouvelle.', 'Questo invito non è più valido. Chiedine uno nuovo.', 'To povabilo ne velja več. Prosi za novo.', 'Esta invitación ya no es válida. Pide una nueva.', 'Deze uitnodiging is niet meer geldig. Vraag een nieuwe.', 'To zaproszenie już nie działa. Poproś o nowe.'],
  abJoin_own: ['Das ist deine eigene Einladung. Schick sie an deine Familie.', 'This is your own invitation. Send it to your family.', 'C’est ta propre invitation. Envoie-la à ta famille.', 'Questo è il tuo invito. Mandalo alla tua famiglia.', 'To je tvoje povabilo. Pošlji ga družini.', 'Esta es tu propia invitación. Envíala a tu familia.', 'Dit is je eigen uitnodiging. Stuur hem naar je gezin.', 'To twoje własne zaproszenie. Wyślij je rodzinie.'],
  abLeave: ['Familienabo verlassen', 'Leave family plan', 'Quitter l’abonnement famille', 'Lascia l’abbonamento famiglia', 'Zapusti družinsko naročnino', 'Salir de la suscripción familiar', 'Gezinsabonnement verlaten', 'Opuść subskrypcję rodzinną'],
  abErr: ['Das hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal.', 'That did not work. Check your connection and try again.', 'Cela n’a pas marché. Vérifie ta connexion et réessaie.', 'Non ha funzionato. Controlla la connessione e riprova.', 'Ni uspelo. Preveri povezavo in poskusi znova.', 'No ha funcionado. Comprueba la conexión e inténtalo de nuevo.', 'Dat is niet gelukt. Controleer je verbinding en probeer het opnieuw.', 'Nie udało się. Sprawdź połączenie i spróbuj ponownie.'],
  abSee: ['Abos ansehen', 'See subscriptions', 'Voir les abonnements', 'Vedi gli abbonamenti', 'Oglej si naročnine', 'Ver suscripciones', 'Abonnementen bekijken', 'Zobacz subskrypcje'],
});

const ABO_GRACE = 7 * 864e5; // verlängert sich das Abo unterwegs ohne Netz, bleibt es so lange offen
/* Verkauft wird erst, wenn der Schalter an ist UND es das Kaufen gibt: aboBuy(app) kommt mit der App-Store-Fassung */
const aboSale = () => CLOUD_ON && !!CONFIG.abo?.verkauf && typeof window.aboBuy === 'function';
const aboInfo = () => { const s = CLOUD_ON ? store.get('sr.abo', null) : null; return s && (s.uid || null) === (session()?.uid || null) ? s : null; };
const aboSub = (s) => s?.subs?.find((x) => [APP.id, 'both', 'family'].includes(x.app) && x.until + ABO_GRACE > Date.now());
const aboFree = () => { const s = aboInfo(); return !aboSale() || !s || s.left > 0 || !!s.no || !!aboSub(s); };

async function syncAbo() {
  const uid = session()?.uid || null, d = uid ? await my('/rest/v1/rpc/abo_state', { method: 'POST', body: {} }) : await cloud('/rest/v1/rpc/abo_left', { method: 'POST', body: {} });
  if ((session()?.uid || null) !== uid || !Number.isFinite(d?.left)) return;
  store.set('sr.abo', { ...d, uid, at: Date.now() }); drawAbo();
}
/* Ohne Anmeldung gibt es keinen Abgleich, deshalb hier höchstens einmal in der Stunde nachfragen */
function peekAbo() { if (CLOUD_ON && !session() && !(Date.now() - aboInfo()?.at < 36e5)) syncAbo().catch((e) => console.warn('Abo:', e.message)); }

/* Kostenlose Routen je Kalendermonat und App. Nur gelungene zählen, „Andere Route“ zählt nicht. */
const aboMonth = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1); };
const aboUsed = () => { const u = store.get(appKey('aboUse'), null); return u?.m === aboMonth() ? u.n : 0; };
const aboCount = () => { if (!aboFree()) store.set(appKey('aboUse'), { m: aboMonth(), n: aboUsed() + 1 }); };
const aboRoute = () => aboFree() || aboUsed() < CONFIG.abo.frei || (aboDialog(t('abUsed', { n: CONFIG.abo.frei })), false);
const aboExtra = () => aboFree() || (aboDialog(t('abNeed')), false);

const aboPrice = (app) => { const p = CONFIG.abo.preise[app]; try { return new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(p); } catch { return p + ' €'; } };
function aboDialog(why = '') {
  const row = (app) => `<button class="btn ${app === APP.id ? '' : 'alt'} wide" data-abo="${app}">${app === 'both' ? t('abBoth') : app === 'family' ? t('abFam') : APP.name} · ${t('abYear', { p: aboPrice(app) })}</button>`;
  openDialog(`<h2>${t('abName')}</h2>${why ? `<p><b>${why}</b></p>` : ''}<p>${t('abGet')}</p><p class="mut">${t('abAlways')}</p>
    ${row(APP.id)}${row('both')}${row('family')}<p class="hint">${t('abFamHow')}</p><button class="btn alt wide" id="abX">${t('close')}</button>`);
  $('abX').onclick = closeDialog;
  $('dlgBody').querySelectorAll('[data-abo]').forEach((b) => (b.onclick = () => { const buy = () => window.aboBuy(b.dataset.abo); closeDialog(); if (session() && !session().dead) buy(); else loginDialog((ok) => { if (ok && !aboFree()) buy(); }); })); // gekauft wird immer auf ein Konto, sonst gilt es nicht auf dem nächsten Handy
}

const aboCard = () => (CLOUD_ON ? '<div class="card stack" id="abCard" hidden></div>' : '');
function drawAbo() {
  const el = $('abCard'); if (!el) return; const s = aboInfo(), sub = aboSub(s), v = s && { m: fmtN(s.max), n: fmtN(s.left) };
  el.hidden = !s || (!s.no && !sub && !s.in && !s.left && !aboSale()); if (el.hidden) return;
  el.innerHTML = s.no ? `<h3>🎁 ${t('abTitle', v)}</h3><p>${t('abYou', { n: fmtN(s.no) })}</p>`
    : sub ? `<h3>${t(sub.app === 'family' ? 'abFamName' : 'abName')}</h3><p>${t('abOn', { d: fmtDate(sub.until) })}</p>`
    : s.left ? `<h3>🎁 ${t('abTitle', v)}</h3><p>${t(session() ? 'abTour' : 'abHow', v)}</p><p class="mut"><b>${t('abLeft', v)}</b></p>`
    : `<h3>${t('abName')}</h3><p>${t('abFull', v)}</p><button class="btn wide" id="abSee">${t('abSee')}</button>`;
  if (s.in || famOwn(s)) el.insertAdjacentHTML('beforeend', famPart(s));
  if ($('abSee')) $('abSee').onclick = () => aboDialog();
  bindFam(s);
}

/* ---------- Familienabo ---------- */
/* Der Käufer lädt per Link ['a', Code] ein, jeder tritt mit seinem eigenen Konto bei. Wie viele es sind, prüft nur die Datenbank. */
const FAM_MAX = 5;
const famOwn = (s) => !!s.family && s.subs.some((x) => x.app === 'family' && x.until > Date.now()) && !s.in;
const famCall = (name, body) => my('/rest/v1/rpc/' + name, { method: 'POST', body });
function famPart(s) {
  if (s.in) return `<button class="btn alt wide" id="abOut">${t('abLeave')}</button>`;
  const p = s.family.people;
  return `<p><b>${t('abFamN', { n: p.length + 1 })}</b></p><ul class="abFam"><li>${t('abYouToo')}</li>${p.map((x) => `<li>${esc(x.name || t('abNoName'))} <button class="btn alt" data-fam="${esc(x.id)}" aria-label="${esc(t('delete') + ': ' + (x.name || t('abNoName')))}">✕</button></li>`).join('')}</ul>
    ${p.length + 1 < FAM_MAX ? `<button class="btn wide" id="abInv">${t('abInvite')}</button>` : ''}`;
}
let famArm = null;
function bindFam(s) {
  const out = (id) => async () => {
    if (famArm !== (id || 'me')) { famArm = id || 'me'; return toast(t('resetConfirm')); } // zweimal tippen
    famArm = null; try { await famCall('abo_leave', id ? { p_id: id } : {}); await syncAbo(); } catch (e) { console.warn('Abo:', e.message); toast(t('abErr'), 6000); }
  };
  if ($('abOut')) $('abOut').onclick = out();
  $('abCard').querySelectorAll('[data-fam]').forEach((b) => (b.onclick = out(b.dataset.fam)));
  if ($('abInv')) $('abInv').onclick = () => sendLink(APP.name, t('abInvText'), linkUrl(['a', s.family.code]));
}
function openFamilyLink([, code]) {
  if (!CLOUD_ON || !/^[0-9a-f]{32}$/.test(code)) return false;
  const done = () => { closeDialog(); if (!isOnboarded()) onboarding(0); };
  const join = async (name) => {
    try {
      await syncAbo(); if (aboInfo()?.no) { toast(t('abYou', { n: fmtN(aboInfo().no) }), 7000); return done(); } // Gratis-Mitglieder brauchen keinen Platz in der Familie
      const r = await famCall('abo_join', { p_code: code, p_name: name }); await syncAbo().catch(() => {});
      done(); toast(t(r === 'ok' ? 'abJoined' : 'abJoin_' + r), 7000); if (r === 'ok' && isOnboarded()) showTab('profile');
    } catch (e) { console.warn('Abo:', e.message); toast(t('abErr'), 6000); }
  };
  openDialog(`<h2>${t('abFamName')}</h2><p>${t('abJoinHow')}</p>
    ${profile.name ? '' : `<label class="f">${t('yourName')}<input type="text" id="abMy" maxlength="40"></label>`}
    <button class="btn wide" id="abYes">${t('abJoin')}</button><button class="btn alt wide" id="abNo">${t('cancel')}</button>`);
  $('abNo').onclick = done;
  $('abYes').onclick = () => {
    if (!profile.name) { const v = $('abMy').value.trim(); if (!v) { $('abMy').focus(); return toast(t('frNeedName')); } profile.name = v; saveProfile(); renderAvatar(); }
    const name = profile.name; if (session() && !session().dead) { $('abYes').disabled = true; join(name).finally(() => { if ($('abYes')) $('abYes').disabled = false; }); } else loginDialog((ok) => (ok ? join(name) : done()));
  };
  return true;
}
