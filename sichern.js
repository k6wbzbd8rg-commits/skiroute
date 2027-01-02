'use strict';
/* Touren, Profil und Einstellungen als Datei sichern und wieder laden, zum Beispiel beim Umzug auf eine neue Adresse oder ein neues Handy.
   Die Datei bleibt beim Nutzer. Anmeldung, laufende Aufnahme und Live-Standort gehören nicht hinein. */
const BACKUP_SKIP = /^sr\.(session|login|sync|edits|soc|abo|frcodes|live|offline|offlinePart|cleared|view|lastPos)$|\.(rec(Route)?|aboUse)$/;
const BACKUP_MAX = 30e6;

function backupData() {
  const d = {};
  for (const k of Object.keys(localStorage)) if (/^sr\.[\w.]+$/.test(k) && !BACKUP_SKIP.test(k)) { const v = store.get(k, null); if (v !== null) d[k] = v; }
  return { app: 'skiroute', v: 1, at: Date.now(), d };
}
/* .txt statt .json: diese Endung lässt sich auf jedem Handy weitergeben und wieder auswählen */
const backupSave = () => saveFile(new File([JSON.stringify(backupData())], `${APP.name}-${new Date().toISOString().slice(0, 10)}.txt`, { type: 'text/plain' }));

/* Die Datei kann von jedem kommen: Zeichen, aus denen HTML entstehen könnte, werden ersetzt */
const backupClean = (v) => (typeof v === 'string' ? v.replace(/[<>"]/g, (c) => ({ '<': '‹', '>': '›', '"': '”' })[c])
  : Array.isArray(v) ? v.map(backupClean)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [backupClean(k), backupClean(x)])) : v);
const byId = (l) => Array.isArray(l) && l.length > 0 && l.every((x) => x && typeof x === 'object' && x.id !== undefined);

/* Listen (Touren, Freunde …) werden ergänzt, was es schon gibt, bleibt. Alles andere kommt aus der Datei. */
function backupLoad(text) {
  let f; try { f = JSON.parse(text); } catch { return { err: 'bakBad' }; }
  if (f?.app !== 'skiroute' || !f.d || typeof f.d !== 'object') return { err: 'bakBad' };
  const before = readTours().length, old = new Map(), put = (k, v) => { old.set(k, localStorage.getItem(k)); return store.set(k, v); };
  for (const [k, raw] of Object.entries(f.d)) {
    if (!/^sr\.[\w.]+$/.test(k) || BACKUP_SKIP.test(k)) continue;
    let v = backupClean(raw); const have = store.get(k, null);
    if (byId(v) && byId(have)) { const ids = new Set(have.map((x) => String(x.id))); v = [...have, ...v.filter((x) => !ids.has(String(x.id)))]; if (k === 'sr.tours') v.sort((a, b) => (b.date || 0) - (a.date || 0)); }
    if (have !== null && Array.isArray(v) && !v.length) continue;
    if (!put(k, v)) { for (const [o, s] of old) { if (s === null) store.del(o); else try { localStorage.setItem(o, s); } catch {} } return { err: 'storeFull' }; } // Speicher voll: alles zurück
  }
  return { n: readTours().length - before };
}

function backupPick() {
  if (rec) return toast(t('otherBusy'), 6000);
  openDialog(`<h2>${t('bakLoad')}</h2><p>${t('bakLoadText')}</p><p class="warn bad" id="bakErr" role="alert" hidden></p>
    <label class="btn wide filebtn">${t('gpxPick')}<input type="file" id="bakFile"></label><button class="btn alt wide" id="dClose">${t('close')}</button>`);
  $('dClose').onclick = () => { closeDialog(); if (!isOnboarded()) onboarding(0); };
  $('bakFile').onchange = async () => {
    const file = $('bakFile').files[0]; if (!file) return; $('bakFile').value = '';
    const r = file.size > BACKUP_MAX ? { err: 'bakBad' } : backupLoad(await file.text().catch(() => ''));
    if (r.err) { if ($('bakErr')) { $('bakErr').textContent = t(r.err); $('bakErr').hidden = false; } return; }
    openDialog(`<h2>${t('bakDone')}</h2><p>${t('bakDoneText', { n: r.n })}</p><button class="btn wide" id="bakGo">${t('bakGo')}</button>`);
    $('bakGo').onclick = () => { history.replaceState(null, '', location.pathname); location.reload(); };
  };
}
const backupCard = () => `<div class="card stack"><h3>${t('bakTitle')}</h3><p class="hint">${t('bakText')}</p><button class="btn alt" id="bakSave">${t('bakSave')}</button><button class="btn alt" id="bakLoad">${t('bakLoad')}</button></div>`;
function bindBackup() { $('bakSave').onclick = backupSave; $('bakLoad').onclick = backupPick; }

/* Umzug: Wer noch die alte Adresse nutzt, sichert hier seine Daten und lädt sie an der neuen (dort öffnet #laden den Dialog). */
const isOldHome = (host, root) => host.endsWith('.github.io') && new URL(root).hostname !== host;
function movedNotice() {
  openDialog(`<h2>${t('movTitle')}</h2><p>${t('movText')}</p><p class="mut">${esc(new URL(PUBLIC_ROOT).host)}</p>
    <button class="btn wide" id="movSave">1. ${t('bakSave')}</button><a class="btn wide" id="movGo" href="${PUBLIC_ROOT + APP.path}#laden" target="_blank">2. ${t('movGo')}</a><button class="btn alt wide" id="dClose">${t('movLater')}</button>`);
  $('movSave').onclick = backupSave; $('dClose').onclick = closeDialog;
}
/* Beim Start: true, wenn hier schon ein Dialog offen ist */
function backupStart() {
  if (location.hash === '#laden') { backupPick(); return true; }
  if (isOldHome(location.hostname, PUBLIC_ROOT) && isOnboarded() && !location.hash) { movedNotice(); return true; }
  return false;
}
