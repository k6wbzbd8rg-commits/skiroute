/* Prüft native.js mit nachgebauten Handy-Funktionen: node tests/handy.cjs
   Aufnahme über den Hintergrunddienst, Teilen, Ansagen, Sicherung und Wiederherstellung, Ortssuche. Der Rest braucht ein echtes Handy, siehe handy/README.md. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(process.env.WWW || path.join(__dirname, '..')), // WWW=handy/www prüft die gebaute App
  TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (f.endsWith('capacitor.js')) return s.end(); // hier nachgebaut
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

/* Läuft in der Seite vor allen Skripten. Dateien überleben wie auf dem Handy, wenn der Speicher des Browsers geleert wird (window.name bleibt über Neuladen). */
function fake() {
  const disk = JSON.parse(window.name || '{}'), keep = () => { window.name = JSON.stringify(disk); }, N = (window.phone = { calls: [], shared: [], said: [], notes: [], disk, geo: null });
  const plugins = {
    BackgroundGeolocation: { start: async (o, cb) => { N.calls.push('start'); N.opts = o; N.geo = cb; }, stop: async () => { N.calls.push('stop'); N.geo = null; } },
    Geolocation: { getCurrentPosition: async () => ({ coords: { longitude: 12.19, latitude: 47.5, accuracy: 5 }, timestamp: Date.now() }) },
    Share: { share: async (o) => { N.shared.push(o); if (N.cancel) throw new Error('Share canceled'); } },
    Filesystem: {
      writeFile: async (o) => { disk[o.directory + '/' + o.path] = o.data; keep(); return { uri: 'file:///' + o.path }; }, readFile: async (o) => ({ data: disk[o.directory + '/' + o.path] }),
      deleteFile: async (o) => { delete disk[o.directory + '/' + o.path]; keep(); }, rmdir: async (o) => { for (const k in disk) if (k.startsWith(o.directory + '/' + o.path + '/')) delete disk[k]; keep(); },
      readdir: async (o) => { const p = o.directory + '/' + o.path + '/', l = Object.keys(disk).filter((k) => k.startsWith(p)); if (!l.length) throw new Error('fehlt'); return { files: l.map((k) => ({ name: k.slice(p.length) })) }; },
    },
    LocalNotifications: { checkPermissions: async () => ({ display: 'prompt' }), requestPermissions: async () => ({ display: 'granted' }), schedule: async (o) => { N.notes.push(...o.notifications); } },
    Feld: { update: async (o) => { N.feld = JSON.parse(o.json); N.feldN = (N.feldN || 0) + 1; }, add: async () => ({ ok: !N.noPin }), opened: async () => ({}), addListener: (n, f) => { N.feldOpen = f; } },
    TextToSpeech: { getSupportedVoices: async () => ({ voices: [{ lang: 'de-DE', localService: true, name: 'x' }] }), speak: async (o) => { N.said.push(o); }, stop: async () => {} },
  };
  window.Capacitor = { isNativePlatform: () => true, registerPlugin: (n) => plugins[n] };
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [], asked = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => { const u = r.request().url(); asked.push(u); return u.endsWith('dienste.json') ? r.fulfill({ json: { ortssuche: ortssuche } }) : u.includes('nominatim') ? r.fulfill({ json: [{ display_name: 'Testhütte, Tirol', lat: '47.1', lon: '11.2', name: 'Testhütte' }] }) : r.abort(); });
  let ortssuche = true;
  await ctx.addInitScript(fake);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  const ready = () => p.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady && PLACES, null, { timeout: 60000 });
  await p.goto(base); await p.evaluate(() => localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', name: 'Test', apps: { ski: { on: true } } }))); await p.reload(); await ready();
  check('Kein Service Worker in der Handy-App', await p.evaluate(async () => !(await navigator.serviceWorker?.getRegistrations())?.length));

  /* Ortssuche */
  await p.fill('#q', 'Innsbr'); await p.waitForFunction(() => $('qres').textContent.includes('Innsbruck'), null, { timeout: 15000 }).catch(() => {});
  check('Orte kommen aus der App', (await p.textContent('#qres')).includes('Innsbruck') && !asked.some((u) => u.includes('nominatim')));
  await p.fill('#q', 'Testhütte'); await p.click('[data-web]'); await p.waitForFunction(() => $('qres').textContent.includes('Testhütte')); await p.waitForTimeout(300);
  check('Internetsuche erst nach dem Antippen', asked.filter((u) => u.includes('nominatim')).length === 1);

  /* Aufnahme */
  await p.fill('#q', ''); await p.click('#tabs [data-t="rec"]'); await p.waitForSelector('#rStart');
  check('Hinweis: Bildschirm darf ausgehen', (await p.textContent('#sheetBody')).includes(await p.evaluate(() => t('geoBack'))));
  await p.evaluate(async () => { const s = startRec(false); if ($('lawGo')) $('lawGo').click(); await s; }); await p.waitForFunction(() => phone.geo);
  const track = await p.evaluate(async () => {
    let t0 = Date.now() - 300000; for (let i = 0; i < 30; i++) { phone.geo({ longitude: 12.19, latitude: 47.5 + i * 0.0003, accuracy: 5, altitude: 1500 - i * 5, speed: 7, bearing: 0, time: (t0 += 5000) }); await new Promise((r) => setTimeout(r, 5)); }
    return { n: rec.pts.length, dist: rec.dist, msg: phone.opts.backgroundMessage, live: phone.opts.stale === false };
  });
  check('Aufnahme läuft über den Hintergrunddienst', track.n > 10 && track.dist > 700 && track.live && !!track.msg, `${track.n} Punkte, ${Math.round(track.dist)} m`);
  await p.evaluate(() => startWatch()); await p.waitForFunction(() => phone.calls.filter((c) => c === 'start').length === 2);
  check('Neustart der Ortung: erst Stopp, dann Start', await p.evaluate(() => phone.calls.slice(-2).join() === 'stop,start' && !!phone.geo));
  await p.evaluate(() => phone.geo(null, { code: 'NOT_AUTHORIZED', message: 'x' }));
  check('Fehlende Erlaubnis wird gemeldet', await p.evaluate(() => rec.denied && !$('banner').hidden));
  await p.evaluate(() => { rec.denied = false; return stopRec(); }); await p.waitForFunction(() => !rec); await p.waitForFunction(() => !phone.geo);
  check('Beenden schaltet den Dienst aus', await p.evaluate(() => phone.calls.at(-1) === 'stop' && readTours().length === 1));

  /* Feld auf dem Startbildschirm */
  check('Feld ist aus, bis man es erlaubt', await p.evaluate(() => phone.feld?.on === false && !phone.feld.area && !phone.feld.rec));
  await p.click('#dOk').catch(() => {}); await p.evaluate(() => showTab('profile')); await p.click('#feldOn'); await p.waitForFunction(() => phone.feld?.on === true);
  check('Schalter im Profil', await p.evaluate(() => $('feldOn').getAttribute('aria-checked') === 'true' && !!$('feldAdd') && store.get('sr.feld').on));
  await p.evaluate(() => { phone.noPin = true; }); await p.click('#feldAdd'); await p.waitForFunction(() => !$('toast').hidden && $('toast').textContent === t('feldHand')); check('Handy ohne direktes Hinzufügen: Anleitung', true);
  const F = await p.evaluate(async () => {
    const now = new Date().toISOString(), old = new Date(Date.now() - 50 * 3600000).toISOString(), r = { id: 'x', name: 'Testberg Lang', aliases: ['Testberg'], checked_at: now, slopes: { open: 5, total: 9 }, lifts: { open: 2, total: 3 }, snow: { fresh_cm: 12 } };
    const sum = feldAreaOf({ r, d: null, ok: true }), one = feldAreaOf({ r, d: { fetched_at: now, slopes: [{ status: 'open' }, { status: 'closed' }, { status: 'unknown' }], lifts: [] }, ok: true }), none = feldAreaOf({ r: { ...r, checked_at: old }, d: null, ok: false });
    openNow = { c: [12.19, 47.5], at: Date.now(), live: null, law: 0, area: { r, d: null, ok: true } };
    const ll = Array.from({ length: 300 }, (_, i) => [12.19 + i * 1e-4, 47.5 + Math.sin(i / 40) * 0.01]), dist = cum(ll), all = dist.at(-1);
    const steps = [{ k: 'lift', name: 'Testbahn', d0: 0, d1: all / 2 }, { k: 'run', d0: all / 2, d1: all, parts: [{ label: '42a', grade: 2, m: 100 }] }];
    rec = { ...newRec(false), area: 'ski', route: { name: 'Runde', ll, dist, steps, plan: 'ski' }, along: 10, dist: 18000, pts: [0, 1, 2].map((i) => ({ c: ll[i], t: Date.now() - 9000 + i * 3000, a: 2000 - i * 20 })) };
    feldTick(true); await feldBusy; const go = phone.feld, n = phone.feldN;
    feldTick(); await feldBusy; const quiet = phone.feldN === n; rec.along = all * 0.6; feldTick(); await feldBusy; const step = phone.feldN === n + 1, end = phone.feld.rec.name; rec = null; feldTick(true); await feldBusy;
    return { sum, one, none, go, quiet, step, end, back: t('planBackStart'), after: phone.feld };
  });
  check('Gebiet: Summen, Einzelmeldungen, Veraltetes', F.sum.runs.join() === '5,9' && F.sum.name === 'Testberg' && F.sum.snow === 12 && F.one.runs.join() === '1,2' && F.none === null);
  check('Unterwegs: nächste Piste, Strecke, kleine Karte', F.go.rec.ref === '42a' && F.go.rec.col === '#dc2626' && F.go.rec.dist === '18 km' && F.go.rec.map.lines.some((l) => l.c === '#dc2626') && F.go.rec.map.lines.every((l) => l.p.every((v) => v >= 0 && v <= 1000)) && F.go.rec.map.pos.length === 2);
  check('Gezeichnet wird sparsam, ein neuer Abschnitt sofort', F.quiet && F.step && F.end === F.back);
  check('Nach der Aufnahme wieder das Skigebiet', F.after.rec === null && F.after.area.name === 'Testberg');
  await p.evaluate(() => phone.feldOpen({ open: 'plan' })); check('„Route für heute planen“ öffnet den Planer', await p.evaluate(() => !$('dlg').hidden && tabNow === 'map')); await p.evaluate(() => { closeDialog(); openNow = null; });

  /* Teilen, Ansagen, Benachrichtigung */
  const s = await p.evaluate(async () => {
    const x = readTours()[0]; await saveGpx('Meine Tour', x.pts); phone.cancel = true; let e = ''; try { await navigator.share({ text: 'a' }); } catch (x) { e = x.name; } phone.cancel = false;
    await Notification.requestPermission(); await nativeNote('Titel', 'Text'); speechSynthesis.speak(new SpeechSynthesisUtterance('Hallo'));
    return { f: phone.shared[0].files, gpx: atob(phone.disk['CACHE/Meine-Tour.gpx'] || '').includes('<trkpt'), e, note: phone.notes.length, perm: Notification.permission, said: phone.said.at(-1)?.text };
  });
  check('GPX geht an das Teilen-Menü', s.f?.length === 1 && s.gpx); check('Abbrechen beim Teilen ist kein Fehler', s.e === 'AbortError');
  check('Benachrichtigung und Ansage', s.note === 1 && s.perm === 'granted' && s.said === 'Hallo');

  /* Sicherung */
  await p.waitForFunction(() => Object.keys(phone.disk).some((k) => k.includes('sr.tours') || k.includes('tours')), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(1300);
  await p.evaluate(() => Storage.prototype.clear.call(sessionStorage)); const cdp = await ctx.newCDPSession(p);
  await cdp.send('Storage.clearDataForOrigin', { origin: base.slice(0, -1), storageTypes: 'local_storage' });
  await p.reload().catch(() => {}); // die App lädt nach dem Zurückspielen selbst neu
  await p.waitForFunction(() => typeof readTours === 'function' && readTours().length === 1, null, { timeout: 20000 }).catch(() => {}); await ready();
  check('Vom Handy geleerter Speicher wird wiederhergestellt', await p.evaluate(() => readTours().length === 1 && profile.name === 'Test'));
  await p.evaluate(() => localStorage.clear()); await p.waitForTimeout(500); await p.reload(); await ready(); await p.waitForTimeout(500);
  check('Absichtlich gelöschte Daten bleiben gelöscht', await p.evaluate(() => readTours().length === 0 && !Object.keys(phone.disk).some((k) => k.includes('tours'))));

  /* Fernschalter der Internetsuche */
  ortssuche = false; const before = asked.filter((u) => u.includes('nominatim')).length;
  await p.evaluate(() => { localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true } } })); }); await p.reload(); await ready();
  await p.fill('#q', 'Testhütte'); await p.click('[data-web]'); await p.waitForTimeout(600);
  check('Internetsuche lässt sich ohne Update abschalten', asked.filter((u) => u.includes('nominatim')).length === before);
  check('Keine Fehler im Browser', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
