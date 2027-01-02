'use strict';
/* Konto: Anmeldung per E-Mail-Code und Sicherung der Touren online (Supabase, Einstellungen in config.js).
   Grundsatz: Das Gerät bleibt führend. Ohne Anmeldung oder ohne Netz läuft alles wie bisher, und vom Gerät
   verschwindet eine Tour erst, wenn sie nachweislich im Konto liegt. */

Object.assign(I18N, {
  acTitle: ['Dein Konto', 'Your account', 'Ton compte', 'Il tuo account', 'Tvoj račun', 'Tu cuenta', 'Je account', 'Twoje konto'],
  acWhy: ['Ohne Anmeldung liegen deine Touren nur auf diesem Handy. Mit Konto sind sie online gesichert und auch auf einem neuen Handy da.', 'Without signing in, your tours are only on this phone. With an account they are backed up online and available on a new phone too.', 'Sans connexion, tes sorties restent uniquement sur ce téléphone. Avec un compte, elles sont sauvegardées en ligne et disponibles sur un nouveau téléphone.', 'Senza accesso le tue uscite sono solo su questo telefono. Con un account sono salvate online e disponibili anche su un nuovo telefono.', 'Brez prijave so tvoje ture samo na tem telefonu. Z računom so shranjene na spletu in na voljo tudi na novem telefonu.', 'Sin iniciar sesión, tus salidas están solo en este móvil. Con una cuenta se guardan en línea y las tienes también en un móvil nuevo.', 'Zonder inloggen staan je tochten alleen op deze telefoon. Met een account zijn ze online opgeslagen en ook op een nieuwe telefoon beschikbaar.', 'Bez logowania trasy są tylko na tym telefonie. Z kontem są zapisane online i dostępne także na nowym telefonie.'],
  acLogin: ['Anmelden oder Konto anlegen', 'Sign in or create account', 'Se connecter ou créer un compte', 'Accedi o crea un account', 'Prijava ali nov račun', 'Iniciar sesión o crear cuenta', 'Inloggen of account maken', 'Zaloguj się lub załóż konto'],
  acHave: ['Ich habe schon ein Konto', 'I already have an account', 'J’ai déjà un compte', 'Ho già un account', 'Že imam račun', 'Ya tengo una cuenta', 'Ik heb al een account', 'Mam już konto'],
  acEmail: ['Deine E-Mail-Adresse', 'Your email address', 'Ton adresse e-mail', 'Il tuo indirizzo e-mail', 'Tvoj e-poštni naslov', 'Tu correo electrónico', 'Je e-mailadres', 'Twój adres e-mail'],
  acEmailHow: ['Wir schicken dir einen Code. Ein Passwort brauchst du nicht.', 'We will send you a code. You do not need a password.', 'Nous t’envoyons un code. Pas besoin de mot de passe.', 'Ti inviamo un codice. Non serve una password.', 'Poslali ti bomo kodo. Gesla ne potrebuješ.', 'Te enviamos un código. No necesitas contraseña.', 'We sturen je een code. Je hebt geen wachtwoord nodig.', 'Wyślemy ci kod. Hasło nie jest potrzebne.'],
  acMoves: ['{n} Touren von diesem Handy kommen mit in dein Konto.', '{n} tours from this phone will be added to your account.', '{n} sorties de ce téléphone seront ajoutées à ton compte.', '{n} uscite di questo telefono passano nel tuo account.', 'Ture s tega telefona, dodane v tvoj račun: {n}.', '{n} salidas de este móvil pasarán a tu cuenta.', '{n} tochten van deze telefoon komen in je account.', 'Trasy z tego telefonu dodane do konta: {n}.'],
  acLegal: ['Impressum und Datenschutz', 'Legal notice and privacy', 'Mentions légales et confidentialité', 'Note legali e privacy', 'Pravno obvestilo in zasebnost', 'Aviso legal y privacidad', 'Colofon en privacy', 'Nota prawna i prywatność'],
  acSend: ['Code schicken', 'Send code', 'Envoyer le code', 'Invia codice', 'Pošlji kodo', 'Enviar código', 'Code sturen', 'Wyślij kod'],
  acCode: ['Code aus der E-Mail', 'Code from the email', 'Code reçu par e-mail', 'Codice ricevuto via e-mail', 'Koda iz e-pošte', 'Código del correo', 'Code uit de e-mail', 'Kod z e-maila'],
  acSent: ['Der Code ist unterwegs an {e}. Schau auch im Spam-Ordner nach.', 'The code is on its way to {e}. Check your spam folder too.', 'Le code est en route vers {e}. Regarde aussi dans les spams.', 'Il codice è in arrivo a {e}. Controlla anche lo spam.', 'Koda je na poti na {e}. Preveri tudi neželeno pošto.', 'El código va en camino a {e}. Mira también en spam.', 'De code is onderweg naar {e}. Kijk ook in je spammap.', 'Kod jest w drodze na {e}. Sprawdź też spam.'],
  acOk: ['Anmelden', 'Sign in', 'Se connecter', 'Accedi', 'Prijava', 'Iniciar sesión', 'Inloggen', 'Zaloguj się'],
  acOther: ['Neuer Code oder andere Adresse', 'New code or other address', 'Nouveau code ou autre adresse', 'Nuovo codice o altro indirizzo', 'Nova koda ali drug naslov', 'Nuevo código u otra dirección', 'Nieuwe code of ander adres', 'Nowy kod lub inny adres'],
  acBadMail: ['Diese E-Mail-Adresse stimmt nicht.', 'This email address is not valid.', 'Cette adresse e-mail n’est pas valide.', 'Questo indirizzo e-mail non è valido.', 'Ta e-poštni naslov ni veljaven.', 'Este correo no es válido.', 'Dit e-mailadres klopt niet.', 'Ten adres e-mail jest nieprawidłowy.'],
  acBadCode: ['Der Code ist falsch oder abgelaufen.', 'The code is wrong or has expired.', 'Le code est faux ou expiré.', 'Il codice è errato o scaduto.', 'Koda je napačna ali potekla.', 'El código es incorrecto o ha caducado.', 'De code is onjuist of verlopen.', 'Kod jest błędny lub wygasł.'],
  acWait: ['Zu viele Versuche. Bitte warte kurz.', 'Too many attempts. Please wait a moment.', 'Trop d’essais. Patiente un peu.', 'Troppi tentativi. Attendi un momento.', 'Preveč poskusov. Počakaj malo.', 'Demasiados intentos. Espera un momento.', 'Te veel pogingen. Wacht even.', 'Zbyt wiele prób. Poczekaj chwilę.'],
  acOffline: ['Das Konto ist gerade nicht erreichbar. Deine Touren bleiben auf dem Handy.', 'The account cannot be reached right now. Your tours stay on the phone.', 'Le compte est injoignable pour le moment. Tes sorties restent sur le téléphone.', 'L’account non è raggiungibile. Le tue uscite restano sul telefono.', 'Račun trenutno ni dosegljiv. Tvoje ture ostanejo na telefonu.', 'No se puede acceder a la cuenta ahora. Tus salidas siguen en el móvil.', 'Het account is nu niet bereikbaar. Je tochten blijven op de telefoon.', 'Konto jest teraz niedostępne. Trasy zostają na telefonie.'],
  acIn: ['Angemeldet als {e}', 'Signed in as {e}', 'Connecté : {e}', 'Accesso come {e}', 'Prijava: {e}', 'Sesión iniciada: {e}', 'Ingelogd als {e}', 'Zalogowano: {e}'],
  acBusy: ['Wird gesichert …', 'Backing up …', 'Sauvegarde en cours…', 'Salvataggio in corso…', 'Shranjevanje …', 'Guardando…', 'Bezig met opslaan…', 'Zapisywanie…'],
  acDone: ['Alles im Konto gesichert ({n} Touren).', 'Everything is backed up ({n} tours).', 'Tout est sauvegardé ({n} sorties).', 'Tutto salvato ({n} uscite).', 'Vse je shranjeno (ture: {n}).', 'Todo guardado ({n} salidas).', 'Alles opgeslagen ({n} tochten).', 'Wszystko zapisane (trasy: {n}).'],
  acPart: ['{n} Touren konnten nicht ins Konto. Sie bleiben auf diesem Handy.', '{n} tours could not be backed up. They stay on this phone.', '{n} sorties n’ont pas pu être sauvegardées. Elles restent sur ce téléphone.', '{n} uscite non salvate nell’account. Restano su questo telefono.', 'Ture, ki jih ni bilo mogoče shraniti v račun: {n}. Ostanejo na tem telefonu.', '{n} salidas no se pudieron guardar en la cuenta. Siguen en este móvil.', '{n} tochten konden niet worden opgeslagen. Ze blijven op deze telefoon.', 'Trasy, których nie zapisano na koncie: {n}. Zostają na tym telefonie.'],
  acAgain: ['Bitte melde dich neu an, damit weiter gesichert wird.', 'Please sign in again to continue backing up.', 'Reconnecte-toi pour continuer la sauvegarde.', 'Accedi di nuovo per continuare il salvataggio.', 'Znova se prijavi, da se shranjevanje nadaljuje.', 'Vuelve a iniciar sesión para seguir guardando.', 'Log opnieuw in om verder op te slaan.', 'Zaloguj się ponownie, aby dalej zapisywać.'],
  acRetry: ['Jetzt sichern', 'Back up now', 'Sauvegarder maintenant', 'Salva ora', 'Shrani zdaj', 'Guardar ahora', 'Nu opslaan', 'Zapisz teraz'],
  acLogout: ['Abmelden', 'Sign out', 'Se déconnecter', 'Esci', 'Odjava', 'Cerrar sesión', 'Uitloggen', 'Wyloguj się'],
  acLogoutText: ['Deine Touren bleiben im Konto und verschwinden von diesem Handy. Nach dem Anmelden sind sie wieder da.', 'Your tours stay in your account and are removed from this phone. They return when you sign in.', 'Tes sorties restent dans ton compte et disparaissent de ce téléphone. Elles reviennent à la connexion.', 'Le uscite restano nell’account e spariscono da questo telefono. Tornano dopo l’accesso.', 'Ture ostanejo v računu in izginejo s tega telefona. Po prijavi se vrnejo.', 'Tus salidas siguen en la cuenta y desaparecen de este móvil. Vuelven al iniciar sesión.', 'Je tochten blijven in je account en verdwijnen van deze telefoon. Na inloggen zijn ze terug.', 'Trasy zostają na koncie i znikają z tego telefonu. Wrócą po zalogowaniu.'],
  acLogoutNo: ['Abmelden geht erst, wenn alles gesichert ist. Prüfe dein Internet und versuche es nochmal.', 'You can sign out once everything is backed up. Check your connection and try again.', 'Déconnexion possible une fois tout sauvegardé. Vérifie ta connexion et réessaie.', 'Puoi uscire solo quando tutto è salvato. Controlla la connessione e riprova.', 'Odjava je mogoča, ko je vse shranjeno. Preveri povezavo in poskusi znova.', 'Podrás cerrar sesión cuando todo esté guardado. Revisa la conexión e inténtalo otra vez.', 'Uitloggen kan pas als alles is opgeslagen. Controleer je internet en probeer het opnieuw.', 'Wylogowanie możliwe, gdy wszystko jest zapisane. Sprawdź internet i spróbuj ponownie.'],
  acRec: ['Beende zuerst die laufende Aufnahme.', 'Finish the current recording first.', 'Termine d’abord l’enregistrement en cours.', 'Termina prima la registrazione in corso.', 'Najprej končaj trenutno snemanje.', 'Termina primero la grabación en curso.', 'Stop eerst de lopende opname.', 'Najpierw zakończ bieżące nagrywanie.'],
  acDelete: ['Konto löschen', 'Delete account', 'Supprimer le compte', 'Elimina account', 'Izbriši račun', 'Eliminar cuenta', 'Account verwijderen', 'Usuń konto'],
  acDeleteText: ['Dein Konto und alles, was online liegt, wird endgültig gelöscht. Die Touren auf diesem Handy bleiben.', 'Your account and everything stored online will be deleted for good. The tours on this phone stay.', 'Ton compte et tout ce qui est en ligne seront supprimés définitivement. Les sorties sur ce téléphone restent.', 'L’account e tutti i dati online saranno eliminati definitivamente. Le uscite su questo telefono restano.', 'Račun in vse na spletu bo dokončno izbrisano. Ture na tem telefonu ostanejo.', 'Tu cuenta y todo lo guardado en línea se eliminará para siempre. Las salidas de este móvil se quedan.', 'Je account en alles online wordt definitief verwijderd. De tochten op deze telefoon blijven.', 'Konto i wszystkie dane online zostaną trwale usunięte. Trasy na tym telefonie zostają.'],
  acDeleted: ['Dein Konto ist gelöscht.', 'Your account has been deleted.', 'Ton compte est supprimé.', 'Account eliminato.', 'Račun je izbrisan.', 'Tu cuenta se ha eliminado.', 'Je account is verwijderd.', 'Konto zostało usunięte.'],
  acOnlyHere: ['Diese Tour liegt nur auf diesem Handy.', 'This tour is only on this phone.', 'Cette sortie est uniquement sur ce téléphone.', 'Questa uscita è solo su questo telefono.', 'Ta tura je samo na tem telefonu.', 'Esta salida está solo en este móvil.', 'Deze tocht staat alleen op deze telefoon.', 'Ta trasa jest tylko na tym telefonie.'],
  acWill: ['Die Tour kommt in dein Konto, sobald du Internet hast.', 'The tour goes to your account as soon as you are online.', 'La sortie ira dans ton compte dès que tu auras internet.', 'L’uscita passa nel tuo account appena sei online.', 'Tura bo v računu, takoj ko boš na spletu.', 'La salida irá a tu cuenta en cuanto tengas internet.', 'De tocht komt in je account zodra je internet hebt.', 'Trasa trafi na konto, gdy tylko będzie internet.'],
  acPrivacy: ['Deine Touren, dein Profil und deine Meldungen liegen auf diesem Gerät und in deinem Konto. Andere sehen nur, was du selbst teilst: Summen für Freunde und in Wettbewerben, denen du beitrittst.', 'Your tours, profile and reports are on this device and in your account. Others only see what you choose to share: totals for friends and in competitions you join.', 'Tes sorties, ton profil et tes signalements sont sur cet appareil et dans ton compte. Les autres ne voient que ce que tu partages : des totaux pour tes amis et dans les compétitions que tu rejoins.', 'Uscite, profilo e segnalazioni sono su questo dispositivo e nel tuo account. Gli altri vedono solo ciò che condividi: i totali per gli amici e nelle gare a cui partecipi.', 'Ture, profil in prijave so na tej napravi in v tvojem računu. Drugi vidijo le, kar deliš: seštevke za prijatelje in v tekmovanjih, ki se jim pridružiš.', 'Tus salidas, perfil y avisos están en este dispositivo y en tu cuenta. Los demás solo ven lo que compartes: totales para amigos y en las competiciones a las que te unes.', 'Je tochten, profiel en meldingen staan op dit toestel en in je account. Anderen zien alleen wat je zelf deelt: totalen voor vrienden en in wedstrijden waaraan je meedoet.', 'Trasy, profil i zgłoszenia są na tym urządzeniu i na koncie. Inni widzą tylko to, co udostępnisz: sumy dla znajomych i w rywalizacjach, do których dołączysz.'],
});

/* ---------- Verbindung ---------- */
const session = () => (CLOUD_ON ? store.get('sr.session', null) : null); // { at, rt, exp, uid, email, dead }
class CloudError extends Error { constructor(status, code) { super(code || 'HTTP ' + status); this.status = status; this.code = code; } }
async function cloud(path, { method = 'GET', body, token, headers = {} } = {}) {
  const r = await fetch(CONFIG.supabaseUrl.replace(/\/+$/, '') + path, {
    method, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(30000),
    headers: { apikey: CONFIG.supabaseKey, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
  });
  const txt = await r.text(); let d = null; try { d = txt ? JSON.parse(txt) : null; } catch {}
  if (!r.ok) throw new CloudError(r.status, d?.error_code || d?.code || '');
  return d;
}
function keepSession(d) {
  if (!d?.access_token || !d.refresh_token || !d.user?.id) throw new CloudError(0, 'no_session');
  const s = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user.id, email: d.user.email };
  if (!store.set('sr.session', s)) throw new CloudError(0, 'storage_full');
  return s;
}
/* Der Schlüssel zum Erneuern gilt nur einmal, deshalb darf immer nur ein Fenster erneuern */
const locked = (fn, name = 'sr-session') => (navigator.locks ? navigator.locks.request(name, fn) : fn());
const freshToken = (old) => locked(async () => {
  const s = session(); if (!s || s.dead) throw new CloudError(401, 'signed_out');
  if (s.at !== old && s.exp - Date.now() > 60000) return s.at;
  try { return keepSession(await cloud('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.rt } })).at; } catch (e) {
    if (e instanceof CloudError && [400, 401, 403].includes(e.status)) store.set('sr.session', { ...s, dead: true }); // abgelaufen: Daten bleiben, neu anmelden
    throw e;
  }
});
async function my(path, opt) { // Anfrage im Namen des angemeldeten Nutzers
  const token = await freshToken();
  try { return await cloud(path, { ...opt, token }); } catch (e) {
    if (e.status !== 401) throw e;
    return cloud(path, { ...opt, token: await freshToken(token) });
  }
}

/* ---------- Abgleich ---------- */
const SHARED = ['sr.hazards', 'sr.friends']; // Listen, die neben dem Profil mit ins Konto gehen
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const snapOf = (d) => JSON.stringify(canon(d));
const DEVICE = ['geo', 'apps', 'splitNew', 'area']; // gilt je Gerät: Standort-Freigabe, eingerichtete Apps und deren Sportart
const deviceOnly = (p) => Object.fromEntries(DEVICE.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]));
function localSettings() {
  const p = store.get('sr.profile', {}); for (const k of DEVICE) delete p[k];
  const d = { profile: p }; for (const k of SHARED) { const l = store.get(k, null); if (l) d[k] = l; }
  return d;
}
function applySettings(d, first) {
  const own = deviceOnly(profile);
  if (first && d.profile.onboarded && !isOnboarded()) own.apps = { ski: { on: true }, tour: { on: true }, ...own.apps, [APP.id]: { ...own.apps?.[APP.id], on: true } }; // im Konto schon eingerichtet
  store.set('sr.profile', { ...d.profile, ...own }); loadProfile();
  for (const k of SHARED) if (d[k]) store.set(k, d[k]);
  renderAvatar(); drawHazards(); if (mapReady) refreshRoutes();
}
function mergeSettings(own, other) { // own gewinnt beim Profil, Listen werden vereinigt
  const d = { ...other, ...own };
  for (const k of SHARED) if (own[k] || other[k]) { const seen = new Map(); for (const x of [...(other[k] || []), ...(own[k] || [])]) if (!(seen.get(x.id || x.at)?.at > x.at)) seen.set(x.id || x.at, x); d[k] = [...seen.values()]; }
  return d;
}
async function syncSettings(S) {
  const [remote] = await my('/rest/v1/settings?select=data,rev');
  if (session()?.uid !== S.uid) return;
  const local = localSettings(), dirty = snapOf(local) !== S.snap, first = !S.rev; let push = null;
  if (!remote) push = local;
  else if (remote.rev === S.rev) push = dirty ? local : null;
  else {
    const next = first ? (remote.data.profile?.onboarded ? mergeSettings(remote.data, local) : mergeSettings(local, remote.data)) : dirty ? mergeSettings(local, remote.data) : remote.data;
    applySettings(next, first); S.rev = remote.rev; S.snap = snapOf(next);
    if (snapOf(next) !== snapOf(remote.data)) push = next;
  }
  if (!push) return;
  const rev = newRev();
  await my('/rest/v1/settings?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: S.uid, data: push, rev, updated_at: new Date().toISOString() } });
  S.rev = rev; S.snap = snapOf(push);
}
async function cloudRows() { // der Server liefert höchstens 1000 Zeilen auf einmal
  const rows = [];
  for (;;) { const page = await my(`/rest/v1/tours?select=id,rev,deleted&order=id&limit=500&offset=${rows.length}`); rows.push(...page); if (page.length < 500) return rows; }
}
const goodId = (id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id);
const goodTour = (x) => x && goodId(x.id) && AREAS[x.area] && Array.isArray(x.pts) && Number.isFinite(x.date);
const newRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/* Geänderte und gelöschte Touren merken, bis das Konto sie bestätigt hat. Nur ausdrücklich Gelöschtes verschwindet online:
   Fehlt eine Tour bloß auf dem Gerät, wird sie wieder heruntergeladen. Nach jedem Kürzen oder Löschen aufrufen. */
const queued = () => store.get('sr.edits', {});
function noteEdit(id, what) { if (!session()) return; store.set('sr.edits', { ...queued(), [id]: { what, at: newRev() } }); syncSoon(500); }
const tourChanged = (id) => noteEdit(id, 'edit'), tourDeleted = (id) => noteEdit(id, 'del');
function editDone(id, e) { const q = queued(); if (q[id]?.at === e.at) { delete q[id]; store.set('sr.edits', q); } } // inzwischen nochmal geändert: bleibt in der Liste
const localTour = (id) => readTours().find((x) => x.id === id);
function dropTours(ids) { const l = readTours(), k = l.filter((x) => !ids.has(x.id)); if (k.length < l.length) store.set('sr.tours', k); }
async function syncTours(S) {
  const same = () => { if (session()?.uid !== S.uid) throw new CloudError(401, 'signed_out'); };
  const remote = new Map((await cloudRows()).map((r) => [r.id, r])); let failed = 0;
  const known = (id, rev, deleted = false) => { remote.set(id, { id, rev, deleted }); if (deleted) delete S.revs[id]; else S.revs[id] = rev; store.set('sr.sync', S); };
  const put = async (id, data, deleted, prefer) => {
    same(); const rev = newRev();
    await my('/rest/v1/tours?on_conflict=user_id,id', { method: 'POST', headers: { Prefer: `resolution=${prefer}-duplicates,return=minimal` }, body: { user_id: S.uid, id, data, rev, deleted } });
    same(); known(id, rev, deleted);
  };
  const attempt = async (fn) => { try { await fn(); return true; } catch (e) { if (![400, 409, 413].includes(e.status)) throw e; failed++; return false; } }; // nur diese eine Tour passt nicht

  for (const [id, e] of Object.entries(queued())) { // eigene Änderungen zuerst
    const x = localTour(id), gone = remote.get(id)?.deleted;
    if (e.what === 'del' ? !gone : x && !gone) { if (!(await attempt(() => put(id, e.what === 'del' ? {} : x, e.what === 'del', 'merge')))) continue; }
    editDone(id, e);
  }
  for (const { id } of readTours()) { // erst hochladen, dann herunterladen: Bei vollem Speicher werden alte Linien gröber
    const x = localTour(id); if (x && !remote.has(id) && !queued()[id]) await attempt(() => put(id, x, false, 'ignore'));
  }
  same(); dropTours(new Set([...remote.values()].filter((r) => r.deleted).map((r) => r.id))); // auf einem anderen Gerät gelöscht
  const here = new Set(readTours().map((x) => x.id));
  const need = [...remote.values()].filter((r) => !r.deleted && goodId(r.id) && (!here.has(r.id) || S.revs[r.id] !== r.rev) && !queued()[r.id]).map((r) => r.id);
  for (let i = 0; i < need.length; i += 10) {
    const rows = await my(`/rest/v1/tours?select=data,rev&deleted=is.false&id=in.(${need.slice(i, i + 10).join(',')})`); same();
    const q = queued(), add = new Map(rows.filter((r) => goodTour(r.data) && !q[r.data.id]).map((r) => [r.data.id, r])); if (!add.size) continue;
    const list = [...readTours().filter((x) => !add.has(x.id)), ...[...add.values()].map((r) => r.data)].sort((a, b) => b.date - a.date);
    if (!saveTours(list)) throw new CloudError(0, 'storage_full');
    for (const [id, r] of add) known(id, r.rev);
  }
  return { n: [...remote.values()].filter((r) => !r.deleted).length, failed };
}
let syncing = null, syncLater = null, sync = { state: '', n: 0, failed: 0 };
function syncNow() { return syncing ||= locked(runSync, 'sr-sync').finally(() => { syncing = null; }); }
async function runSync() {
  const s = session(); if (!s || s.dead) { sync = { state: s ? 'dead' : '' }; drawAccount(); return false; }
  const old = store.get('sr.sync', null), S = old?.uid === s.uid ? old : { uid: s.uid, revs: {} };
  sync = { state: 'busy' }; drawAccount();
  try {
    const r = await syncTours(S); await syncSettings(S);
    if (session()?.uid === S.uid) await syncSocial().catch((e) => { if (e.status === 401) throw e; console.warn('Freunde:', e.message); }); // Freunde dürfen die Sicherung der Touren nie aufhalten
    if (session()?.uid === S.uid) await syncAbo().catch((e) => { if (e.status === 401) throw e; console.warn('Abo:', e.message); });
    if (session()?.uid !== S.uid) return false;
    store.set('sr.sync', S); sync = { state: r.failed ? 'part' : 'ok', n: r.n, failed: r.failed };
  } catch (e) {
    if (!(e instanceof CloudError)) console.warn('Abgleich:', e);
    sync = { state: session()?.dead ? 'dead' : 'err' };
  }
  drawAccount(); if (tabNow === 'log' && $('pLog').contains(document.activeElement) === false) renderLog();
  return sync.state === 'ok';
}
function syncSoon(ms = 3000) { if (!session()) return; clearTimeout(syncLater); syncLater = setTimeout(async () => { if (syncing) await syncing; syncNow(); }, ms); } // ein laufender Abgleich kennt die neue Änderung noch nicht

/* ---------- Anmelden ---------- */
const legalLink = () => `<a href="${NATIVE ? PUBLIC_ROOT : ''}recht.html" target="_blank" rel="noopener">${t('acLegal')}</a>`;
const authText = (e) => t(e.status === 429 ? 'acWait' : e.code === 'validation_failed' || e.code === 'email_address_invalid' ? 'acBadMail' : e.code === 'otp_expired' || e.status === 403 ? 'acBadCode' : 'acOffline');
function loginDialog(done = () => {}) {
  if (rec) return toast(t('acRec'));
  const wait = store.get('sr.login', null); // Handy hat die App beim Wechsel ins Mailprogramm beendet: direkt weiter zum Code
  if (wait && Date.now() - wait.at < 3600000) return codeDialog(wait.email, done);
  const n = readTours().length;
  openDialog(`<h2>${t('acLogin')}</h2><p class="mut">${t('acEmailHow')}</p>
    <label class="f">${t('acEmail')}<input type="text" id="acMail" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" value="${esc(session()?.email || wait?.email || '')}"></label>
    ${n && !session() ? `<p class="small">${t('acMoves', { n })}</p>` : ''}
    <button class="btn wide" id="acSend">${t('acSend')}</button><button class="btn alt wide" id="acX">${t('cancel')}</button><p class="hint">${legalLink()}</p>`);
  $('acX').onclick = () => { closeDialog(); done(false); };
  $('acMail').onkeydown = (e) => { if (e.key === 'Enter') $('acSend').click(); };
  const btn = $('acSend');
  btn.onclick = async () => {
    const email = $('acMail').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast(t('acBadMail'));
    btn.disabled = true;
    try { await cloud('/auth/v1/otp', { method: 'POST', body: { email, create_user: true } }); } catch (e) { btn.disabled = false; return toast(authText(e), 6000); }
    store.set('sr.login', { email, at: Date.now() });
    if (btn.isConnected && !$('dlg').hidden) codeDialog(email, done);
  };
}
function codeDialog(email, done) {
  openDialog(`<h2>${t('acCode')}</h2><p class="mut">${esc(t('acSent', { e: email }))}</p>
    <input type="text" id="acCode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" aria-label="${t('acCode')}" style="font-size:26px;letter-spacing:6px;text-align:center">
    <button class="btn wide" id="acGo">${t('acOk')}</button><button class="btn alt wide" id="acNew">${t('acOther')}</button><button class="btn alt wide" id="acX">${t('cancel')}</button>`);
  $('acX').onclick = () => { closeDialog(); done(false); };
  $('acNew').onclick = () => { store.set('sr.login', { email, at: 0 }); loginDialog(done); };
  $('acCode').onkeydown = (e) => { if (e.key === 'Enter') $('acGo').click(); };
  const btn = $('acGo');
  btn.onclick = async () => {
    const token = $('acCode').value.replace(/\D/g, ''); if (token.length < 6) return toast(t('acBadCode'));
    btn.disabled = true; let s;
    try {
      const d = await cloud('/auth/v1/verify', { method: 'POST', body: { type: 'email', email, token } });
      s = await locked(() => { leaveOther(d?.user?.id); return keepSession(d); });
    } catch (e) { btn.disabled = false; return toast(authText(e), 6000); }
    store.del('sr.login');
    if (btn.isConnected && !$('dlg').hidden) closeDialog();
    toast(t('acIn', { e: s.email })); if (syncing) await syncing;
    await syncNow(); if (tabNow === 'profile') renderProfile();
    done(true);
  };
}
/* Meldet sich auf demselben Handy jemand anderes an, gehören die gesicherten Touren weiter dem alten Konto */
function leaveOther(uid) {
  const S = store.get('sr.sync', null); if (!uid || !S || S.uid === uid) return;
  dropTours(new Set(Object.keys(S.revs)));
  dropSettings(); loadProfile();
}
function dropSettings() { store.set('sr.profile', { onboarded: true, ...deviceOnly(profile) }); for (const k of [...SHARED, 'sr.sync', 'sr.edits', 'sr.soc', 'sr.frcodes', 'sr.live', 'sr.abo']) store.del(k); }

/* ---------- Abmelden und Konto löschen ---------- */
function ask(title, text, ok, red, run) {
  openDialog(`<h2>${title}</h2><p class="mut">${text}</p><button class="btn wide ${red ? 'red' : ''}" id="acYes">${ok}</button><button class="btn alt wide" id="acX">${t('cancel')}</button>`);
  $('acX').onclick = closeDialog; $('acYes').onclick = async () => { $('acYes').disabled = $('acX').disabled = true; try { await run(); } finally { if ($('acYes')) $('acYes').disabled = $('acX').disabled = false; } };
}
async function logout() {
  if (syncing) await syncing;
  const ok = await syncNow(), revs = store.get('sr.sync', null)?.revs || {};
  if (!ok || rec || !readTours().every((x) => revs[x.id]) || Object.keys(queued()).length) return toast(t(rec ? 'acRec' : 'acLogoutNo'), 6000);
  await liveStop(); clearTimeout(syncLater); const at = session()?.at;
  store.del('sr.session'); store.del('sr.tours'); store.del('sr.plan'); store.del('sr.tour.plan'); dropSettings();
  await cloud('/auth/v1/logout?scope=local', { method: 'POST', token: at }).catch(() => {}); // auf dem Handy ist die Anmeldung schon weg
  location.reload();
}
async function deleteAccount() {
  if (syncing) await syncing;
  try { await my('/rest/v1/rpc/delete_account', { method: 'POST', body: {} }); } catch { return toast(t('acOffline'), 6000); }
  clearTimeout(syncLater); store.del('sr.session'); store.del('sr.sync'); store.del('sr.edits'); for (const k of ['sr.soc', 'sr.frcodes', 'sr.live', 'sr.abo']) store.del(k); liveRun(); sync = { state: '' };
  closeDialog(); renderProfile(); toast(t('acDeleted'), 6000);
}

/* ---------- Anzeige ---------- */
const accountCard = () => (CLOUD_ON ? '<div class="card stack" id="acCard"></div>' : '');
function drawAccount() {
  const el = $('acCard'); if (!el) return; const s = session();
  if (!s || s.dead) {
    el.innerHTML = `<h3>☁️ ${t('acTitle')}</h3><p class="mut">${t(s ? 'acAgain' : 'acWhy')}</p><button class="btn wide" id="acIn">${t(s ? 'acOk' : 'acLogin')}</button><p class="hint">${legalLink()}</p>`;
    $('acIn').onclick = () => loginDialog(); return;
  }
  const text = sync.state === 'ok' ? '✓ ' + t('acDone', { n: sync.n }) : sync.state === 'part' ? '⚠ ' + t('acPart', { n: sync.failed }) : sync.state === 'err' ? '⚠ ' + t('acOffline') : t('acBusy');
  el.innerHTML = `<h3>☁️ ${t('acTitle')}</h3><p style="overflow-wrap:anywhere">${esc(t('acIn', { e: s.email }))}</p><p class="mut" id="acState">${text}</p>
    ${['err', 'part'].includes(sync.state) ? `<button class="btn alt wide" id="acTry">${t('acRetry')}</button>` : ''}
    <div class="row"><button class="btn alt" id="acOut" style="flex:1">${t('acLogout')}</button><button class="btn alt" id="acDel" style="flex:1">${t('acDelete')}</button></div><p class="hint">${legalLink()}</p>`;
  if ($('acTry')) $('acTry').onclick = syncNow;
  $('acOut').onclick = () => (rec ? toast(t('acRec')) : ask(t('acLogout'), t('acLogoutText'), t('acLogout'), false, logout));
  $('acDel').onclick = () => ask(t('acDelete'), t('acDeleteText'), t('acDelete'), true, deleteAccount);
}
/* Nach dem Speichern einer Tour ehrlich sagen, wo sie liegt */
const savedHint = () => (!CLOUD_ON ? '' : session() && !session().dead ? `<p class="hint">☁️ ${t('acWill')}</p>` : `<p class="hint">${t('acOnlyHere')}</p><button class="btn alt wide" id="acHint">${t(session() ? 'acOk' : 'acLogin')}</button>`);
const bindSavedHint = () => { if ($('acHint')) $('acHint').onclick = () => { navRoute = null; setSel(null); showTab('log'); loginDialog(); }; };

/* Wird am Ende von app.js aufgerufen */
function startAccount() {
  if (!CLOUD_ON) return;
  syncSoon(1500); startLive(); peekAbo();
  addEventListener('storage', (e) => { // die andere App oder ein zweites Fenster hat sich an- oder abgemeldet; das Profil lädt app.js selbst neu
    if (e.key === 'sr.session' && !rec && JSON.parse(e.oldValue)?.uid !== JSON.parse(e.newValue)?.uid) location.reload();
  });
  addEventListener('online', () => syncSoon(500));
  document.addEventListener('visibilitychange', () => { if (session()) document.hidden ? syncNow() : syncSoon(1000); });
}
