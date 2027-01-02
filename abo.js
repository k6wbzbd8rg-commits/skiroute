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
  abMonth: ['{p} im Monat', '{p} per month', '{p} par mois', '{p} al mese', '{p} na mesec', '{p} al mes', '{p} per maand', '{p} miesięcznie'],
  abSee: ['Abos ansehen', 'See subscriptions', 'Voir les abonnements', 'Vedi gli abbonamenti', 'Oglej si naročnine', 'Ver suscripciones', 'Abonnementen bekijken', 'Zobacz subskrypcje'],
});

const ABO_GRACE = 7 * 864e5; // verlängert sich das Abo unterwegs ohne Netz, bleibt es so lange offen
/* Verkauft wird erst, wenn der Schalter an ist UND es das Kaufen gibt: aboBuy(app, 'jahr' oder 'monat') kommt mit der App-Store-Fassung */
const aboSale = () => CLOUD_ON && !!CONFIG.abo?.verkauf && typeof window.aboBuy === 'function';
const aboInfo = () => { const s = CLOUD_ON ? store.get('sr.abo', null) : null; return s && (s.uid || null) === (session()?.uid || null) ? s : null; };
const aboSub = (s) => s?.subs?.find((x) => [APP.id, 'both'].includes(x.app) && x.until + ABO_GRACE > Date.now());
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

const aboPrice = (app, per) => { const p = CONFIG.abo.preise[per][app]; try { return new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(p); } catch { return p + ' €'; } };
function aboDialog(why = '') {
  const row = (app, per, main) => `<button class="btn ${main ? '' : 'alt'} wide" data-abo="${app}" data-per="${per}">${app === 'both' ? t('abBoth') : APP.name} · ${t(per === 'jahr' ? 'abYear' : 'abMonth', { p: aboPrice(app, per) })}</button>`;
  openDialog(`<h2>${t('abName')}</h2>${why ? `<p><b>${why}</b></p>` : ''}<p>${t('abGet')}</p><p class="mut">${t('abAlways')}</p>
    ${row(APP.id, 'jahr', true)}${row('both', 'jahr')}${row(APP.id, 'monat')}<button class="btn alt wide" id="abX">${t('close')}</button>`);
  $('abX').onclick = closeDialog;
  $('dlgBody').querySelectorAll('[data-abo]').forEach((b) => (b.onclick = () => { const buy = () => window.aboBuy(b.dataset.abo, b.dataset.per); closeDialog(); if (session() && !session().dead) buy(); else loginDialog((ok) => { if (ok && !aboFree()) buy(); }); })); // gekauft wird immer auf ein Konto, sonst gilt es nicht auf dem nächsten Handy
}

const aboCard = () => (CLOUD_ON ? '<div class="card stack" id="abCard" hidden></div>' : '');
function drawAbo() {
  const el = $('abCard'); if (!el) return; const s = aboInfo(), sub = aboSub(s), v = s && { m: fmtN(s.max), n: fmtN(s.left) };
  el.hidden = !s || (!s.no && !sub && !s.left && !aboSale()); if (el.hidden) return;
  el.innerHTML = s.no ? `<h3>🎁 ${t('abTitle', v)}</h3><p>${t('abYou', { n: fmtN(s.no) })}</p>`
    : sub ? `<h3>${t('abName')}</h3><p>${t('abOn', { d: fmtDate(sub.until) })}</p>`
    : s.left ? `<h3>🎁 ${t('abTitle', v)}</h3><p>${t(session() ? 'abTour' : 'abHow', v)}</p><p class="mut"><b>${t('abLeft', v)}</b></p>`
    : `<h3>${t('abName')}</h3><p>${t('abFull', v)}</p><button class="btn wide" id="abSee">${t('abSee')}</button>`;
  if ($('abSee')) $('abSee').onclick = () => aboDialog();
}
