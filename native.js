'use strict';
/* Nur in der installierten Handy-App (Ordner handy/, Capacitor) aktiv, im Browser passiert hier nichts.
   Die App benutzt überall die Schnittstellen des Browsers. Was dem eingebauten Browser im Handy fehlt, wird hier durch die Funktionen des Handys ersetzt:
   Aufnahme bei gesperrtem Bildschirm, Standort, Teilen, Dateien, Sprachansagen, Benachrichtigungen und eine Sicherung der Touren. */
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
let nativeNote = null; // (Titel, Text): Benachrichtigung des Handys
if (NATIVE) (() => {
  const plug = (n) => window.Capacitor.registerPlugin(n);
  const Back = plug('BackgroundGeolocation'), Geo = plug('Geolocation'), Share = plug('Share'), Files = plug('Filesystem'), Notes = plug('LocalNotifications'), Tts = plug('TextToSpeech');
  const put = (o, k, value) => { try { Object.defineProperty(o, k, { value, configurable: true, writable: true }); } catch (e) { console.error(k, e); } };

  /* Dateien, die es in der App nicht gibt, melden manche Handys als Netzfehler statt als „fehlt“ (404) */
  const have = new Set(window.NATIVE_FILES || []), webFetch = window.fetch.bind(window), root = new URL('./', document.baseURI).href;
  put(window, 'fetch', (u, o) => {
    const url = new URL(u instanceof Request ? u.url : u, document.baseURI).href.split(/[?#]/)[0], f = url.startsWith(root) ? decodeURIComponent(url.slice(root.length)) : '';
    return /^(data|tiles)\//.test(f) && have.size && !have.has(f) ? Promise.resolve(new Response('', { status: 404 })) : webFetch(u, o);
  });

  /* Standort. watchPosition benutzt nur die Aufnahme: Sie läuft über einen Dienst, der bei gesperrtem Bildschirm weiterarbeitet. */
  const pos = (l) => ({ coords: { longitude: l.longitude, latitude: l.latitude, accuracy: l.accuracy, altitude: l.altitude, altitudeAccuracy: l.altitudeAccuracy, heading: l.bearing, speed: l.speed }, timestamp: l.time || Date.now() });
  const fail = (e) => ({ code: /NOT_AUTHORIZED|denied|permission|OS-PLUG-GLOC-0003/i.test(`${e?.code} ${e?.message}`) ? 1 : 2, message: String(e?.message || e) });
  let watch = 0, queue = Promise.resolve();
  const stop = () => (queue = queue.then(() => Back.stop()).catch(() => {}));
  put(navigator, 'geolocation', {
    getCurrentPosition(ok, bad, o = {}) { Geo.getCurrentPosition({ enableHighAccuracy: !!o.enableHighAccuracy, timeout: o.timeout || 15000, maximumAge: o.maximumAge || 0 }).then(ok, (e) => bad?.(fail(e))); },
    watchPosition(ok, bad) {
      const my = ++watch; stop();
      queue = queue.then(() => (my === watch ? Back.start({ backgroundTitle: APP.name, backgroundMessage: t('recRuns'), requestPermissions: true, stale: false, distanceFilter: 0 },
        (l, e) => { if (my !== watch) return; if (e) bad?.(fail(e)); else if (l) ok(pos(l)); }) : null)).catch((e) => { if (my === watch) bad?.(fail(e)); });
      return my;
    },
    clearWatch(id) { if (id === watch) { watch++; stop(); } },
  });

  /* Teilen. Dateien (GPX, PDF) liegen dafür kurz im Zwischenspeicher. */
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  put(navigator, 'canShare', () => true);
  put(navigator, 'share', async ({ title, text, url, files }) => {
    const list = []; for (const f of files || []) list.push((await Files.writeFile({ path: f.name, data: await b64(f), directory: 'CACHE' })).uri);
    try { await Share.share({ title, text, url, ...(list.length ? { files: list } : {}) }); } catch (e) { throw /cancel/i.test(e?.message) ? new DOMException('', 'AbortError') : e; }
  });

  /* Sprachansagen, auch bei gesperrtem Bildschirm */
  let voices = []; Tts.getSupportedVoices().then((r) => { voices = r.voices || []; }).catch(() => {});
  put(window, 'SpeechSynthesisUtterance', function (text) { this.text = text; });
  put(window, 'speechSynthesis', { pending: false, getVoices: () => voices, cancel: () => { Tts.stop().catch(() => {}); }, speak: (u) => { Tts.speak({ text: u.text, lang: u.lang, category: 'playback' }).catch(() => {}); } });

  /* Benachrichtigungen */
  const N = { permission: 'default', requestPermission: async () => (N.permission = (await Notes.requestPermissions()).display === 'granted' ? 'granted' : 'denied') };
  put(window, 'Notification', N); Notes.checkPermissions().then((p) => { if (p.display === 'granted') N.permission = 'granted'; }).catch(() => {});
  nativeNote = (title, body) => Notes.schedule({ notifications: [{ id: 1, title, body }] }).catch(() => {});

  /* Sicherung: Handys dürfen den Speicher des eingebauten Browsers aufräumen. Touren und Profil liegen deshalb zusätzlich als Dateien in der App. */
  const DIR = 'sicherung', at = (k) => ({ path: `${DIR}/${encodeURIComponent(k)}.txt`, directory: 'DATA' }), due = new Map(), raw = Storage.prototype, set = raw.setItem, del = raw.removeItem, clear = raw.clear;
  let line = Promise.resolve(); const run = (f) => (line = line.then(f).catch((e) => console.warn('Sicherung', e?.message)));
  const put1 = (k) => { clearTimeout(due.get(k)); due.delete(k); const v = localStorage.getItem(k); run(() => (v === null ? Files.deleteFile(at(k)) : Files.writeFile({ ...at(k), data: v, encoding: 'utf8', recursive: true }))); };
  const save = (k) => { clearTimeout(due.get(k)); due.set(k, setTimeout(put1, 1000, k)); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) [...due.keys()].forEach(put1); }); // danach kann das Handy die App jederzeit beenden
  const fresh = !localStorage.getItem('sr.profile') && !localStorage.getItem('sr.cleared'); // leer, aber nicht absichtlich gelöscht
  raw.setItem = function (k, v) { set.call(this, k, v); if (this === localStorage) save(k); };
  raw.removeItem = function (k) { del.call(this, k); if (this === localStorage) save(k); };
  raw.clear = function () { clear.call(this); if (this === localStorage) { due.forEach(clearTimeout); due.clear(); set.call(localStorage, 'sr.cleared', '1'); run(() => Files.rmdir({ path: DIR, directory: 'DATA', recursive: true })); } }; // absichtlich gelöscht: nicht wiederherstellen
  if (fresh) (async () => {
    const l = (await Files.readdir({ path: DIR, directory: 'DATA' }).catch(() => ({ files: [] }))).files.map((f) => f.name || f).filter((n) => n.endsWith('.txt')); if (!l.includes('sr.profile.txt')) return;
    const all = []; for (const n of l) all.push([decodeURIComponent(n.slice(0, -4)), (await Files.readFile({ path: `${DIR}/${n}`, directory: 'DATA', encoding: 'utf8' })).data]);
    let busy = false; try { busy = !!rec; } catch {} // app.js ist hier manchmal noch nicht geladen
    if (busy) return; due.forEach(clearTimeout); due.clear(); for (const [k, v] of all) set.call(localStorage, k, v); location.reload();
  })().catch((e) => console.warn('Sicherung', e?.message));
  else Object.keys(localStorage).forEach(save); // falls beim letzten Mal etwas nicht mehr gesichert wurde
})();
