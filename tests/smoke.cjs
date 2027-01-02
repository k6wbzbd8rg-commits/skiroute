/* Schneller Test der wichtigsten Abläufe in Handygröße: node tests/smoke.cjs
   Braucht Playwright mit Chromium. Fremde Server (Karte, Satellit) werden blockiert. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', acceptDownloads: true, permissions: ['geolocation'], geolocation: { longitude: 10.3, latitude: 46.98, accuracy: 5 } });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await ctx.addInitScript(() => { navigator.geolocation.watchPosition = () => 1; // Positionen kommen nur aus dem Test
    if (!localStorage.getItem('sr.profile')) localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c: [10.3, 46.98], z: 12 })); });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ready = () => page.waitForFunction(() => mapReady && PLACES && lastList.length > 0, null, { timeout: 60000 });
  await page.goto(base); await ready();
  check('Karte zeigt Routen', true, await page.evaluate(() => lastList.length));
  for (const k of ['log', 'rec', 'safe', 'profile', 'map']) await page.click(`#tabs [data-t="${k}"]`);
  check('Kein Text ohne Übersetzung', await page.evaluate(() => Object.values(I18N).every((v) => v.length === LANGS.length && v.every(Boolean))));

  /* Suche: Bindestrich egal, Profil-Knopf bleibt im Bild */
  const hut = await page.evaluate(() => PLACES.huts.map((h) => h[2]).find((n) => /^[A-Z][a-z]+-[A-Z][a-z]+-H/.test(n)));
  await page.fill('#q', hut.replace(/-/g, ' ')); await page.waitForTimeout(500);
  check('Suche ohne Bindestrich', (await page.textContent('#qres')).includes(hut), hut);
  check('Profil-Knopf bleibt im Bild', await page.evaluate(() => $('avatar').getBoundingClientRect().right <= innerWidth));
  await page.click('#qClear');

  /* Skitag: Lift, Abfahrt, Lift, Abfahrt; danach im Tal speichern */
  const drive = (legs) => page.evaluate(async (legs) => {
    let t = rec.testT || Date.now(), lat = rec.testLat || 46.98;
    for (const [from, to, sec] of legs) for (let s = 0; s <= sec; s += 5) {
      t += 5000; lat += 0.0002;
      await onPos({ coords: { longitude: 10.3, latitude: lat, accuracy: 5 }, timestamp: t }, from + (to - from) * s / sec);
    }
    rec.testT = t; rec.testLat = lat;
  }, legs);
  const start = async () => { await page.click('#tabs [data-t="rec"]'); await page.click('#rStart'); await page.waitForFunction(() => rec); };
  await start(); await drive([[1400, 1900, 420], [1900, 1400, 200], [1400, 1900, 420], [1900, 1400, 200]]);
  await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk');
  let tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
  check('Skitag: 2 Abfahrten', tour.runs === 2, tour.runs); check('Skitag: 2 Lifte', tour.lifts === 2, tour.lifts);
  await page.click('#dOk');

  /* Stoppen vergessen: 10 Minuten zu Fuß, dann 15 Minuten mit 72 km/h im Auto */
  await start(); await drive([[1400, 1900, 420], [1900, 1400, 200], [1400, 1402, 100]]);
  await page.evaluate(async () => { let t = rec.testT, lat = rec.testLat; for (let i = 1; i <= 300; i++) { const car = i > 120; t += 5000; lat += car ? 0.0009 : 0.00002; await onPos({ coords: { longitude: 10.3, latitude: lat, accuracy: 5 }, timestamp: t }, 1400); } driveCheck(); });
  check('Hinweis während der Autofahrt', await page.isVisible('#drStop')); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/auto-hinweis.png' });
  await page.click('#drGo'); await page.evaluate(() => driveCheck()); check('„Weiter“ gibt Ruhe', !(await page.isVisible('#drStop')));
  await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dDrive'); check('Meldung beginnt oben', await page.evaluate(() => $('dlgBody').scrollTop === 0 && $('dDrive').getBoundingClientRect().top > 0)); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/auto-ende.png' });
  const whole = await page.evaluate(() => store.get('sr.tours', [])[0]);
  await page.click('#dDrive'); await page.click('#dCancel'); check('Abbrechen behält die Fahrt', await page.isVisible('#dDrive')); await page.click('#dDrive'); await page.click('#dTrim');
  tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
  check('Autofahrt abgeschnitten', whole.dist > 15000 && tour.dist < 6000 && whole.vmax * 3.6 > 60 && tour.vmax * 3.6 < 60 && tour.runs === 1, `${whole.dist} → ${tour.dist} m, ${(tour.vmax * 3.6).toFixed(0)} km/h`);
  await page.evaluate(() => closeDialog());

  /* Pause unten vor dem Lift darf den Lift nicht zum Aufstieg machen */
  await start(); await drive([[1900, 1400, 200], [1400, 1400, 1800], [1400, 1900, 420], [1900, 1400, 200]]); await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk');
  tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
  check('Pause im Tal: 2 Abfahrten, 1 Lift', tour.runs === 2 && tour.lifts === 1, `${tour.runs}/${tour.lifts}`);
  await page.click('#dOk');

  /* Pause mitten in der Abfahrt: wird live gezeigt, zählt nicht zur Abfahrtszeit und steht im Logbuch */
  const stand = (sec) => page.evaluate(async (sec) => { for (let s = 0; s < sec; s += 20) { rec.testT += 20000; await onPos({ coords: { longitude: 10.3, latitude: rec.testLat, accuracy: 5 }, timestamp: rec.testT }, 1650); } live = null; updateRecView(); }, sec);
  await start(); await drive([[1400, 1900, 420], [1900, 1650, 100]]); await stand(1200);
  check('Laufende Pause sichtbar', await page.isVisible('#pauseNow'), await page.textContent('#pauseNow'));
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/pause-live.png' });
  await drive([[1650, 1400, 100]]); await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk');
  tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
  check('Pause erkannt', Math.abs(tour.pauseMs / 60000 - 20) < 1.5 && tour.runs === 1 && tour.runMs < 260000, `Pause ${(tour.pauseMs / 60000).toFixed(1)} min, bergab ${(tour.runMs / 60000).toFixed(1)} min`);
  check('Ablauf nach dem Beenden', (await page.locator('.flow > *').count()) === 3);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/pause-ende.png' });
  await page.click('#dOk'); await page.locator('#pLog [data-t]').first().click();
  check('Tour im Logbuch öffnen', await page.isVisible('.flow .seg-pause')); await page.locator('.flow [data-leg]').last().click();
  /* Rückblick: Tempo an jedem Punkt */
  check('Rückblick zeigt schnellste Stelle', await page.evaluate(() => $('rpV').textContent === fmtN(replay.legs[replay.k].vmax * 3.6, 1)), await page.textContent('#rpV'));
  await page.waitForFunction(() => !map.isMoving()); check('Abfahrt ist im Kartenausschnitt', await page.evaluate(() => { const top = $('sheet').getBoundingClientRect().top; return replay.legs[replay.k].pts.every((p) => { const q = map.project(p.c); return q.x > 0 && q.x < innerWidth && q.y > 0 && q.y < top; }); }));
  const p0 = await page.textContent('#rpAt'); await page.fill('#rpPos', '30'); check('Anderer Punkt, andere Werte', (await page.textContent('#rpAt')) !== p0, await page.textContent('#rpAt'));
  await page.evaluate(() => { const P = replay.legs[replay.k].pts; replay.tap(P.at(-1).c); }); check('Tippen auf die Linie', (await page.textContent('.speedpin')).includes('km/h'));
  await page.click('#rpPrev'); await page.click('#rpClose'); check('Rückblick geschlossen', await page.evaluate(() => !replay && !$('pLog').hidden && map.getLayoutProperty('routes', 'visibility') === 'visible' && !document.querySelector('.speedpin')));
  /* Echte Pisten an der Hohen Salve: Nummer und Tempo dort, wo man tippt */
  await page.evaluate(async () => {
    await Promise.all(keysFor(12.18, 47.46, 12.21, 47.49).map(loadChunk));
    const way = [...ROUTES.get('w28949249').ll.slice(0, 2), ...ROUTES.get('w329582785').ll, ...ROUTES.get('w30066072').ll], d = cum(way), len = d.at(-1), pts = []; let m = 0, n = 0;
    while (m < len) { const i = Math.max(1, d.findIndex((q) => q > m)), f = (m - d[i - 1]) / (d[i] - d[i - 1] || 1), v = m > 300 && m < 600 ? 8 : 15; pts.push([way[i - 1][0] + (way[i][0] - way[i - 1][0]) * f, way[i - 1][1] + (way[i][1] - way[i - 1][1]) * f, Math.round(1811 - 600 * m / len), 1.7e12 + n++ * 1000, v * 3.6]); m += v; }
    openReplay({ id: 'salve', area: 'ski', name: 'x', date: 1.7e12, pts, segs: [{ k: 'run', t0: pts[0][3], t1: pts.at(-1)[3], ms: (n - 1) * 1000, hm: 600, m: Math.round(len), vmax: 15 }] }, pts[0][3]);
  });
  await page.waitForSelector('#rpParts button'); await page.waitForFunction(() => !map.isMoving());
  const spot = await page.evaluate(() => { const l = replay.legs[replay.k], q = l.parts.find((x) => x.ref === '42a'), z = map.project(l.pts[(q.i + q.j) >> 1].c); return [z.x, z.y]; });
  await page.touchscreen.tap(...spot); await page.waitForFunction(() => $('rpV').textContent === '28,8', null, { timeout: 3000 }).catch(() => {});
  check('Antippen zeigt Piste und Tempo', /^42a28,8/.test(await page.textContent('.speedpin')) && (await page.textContent('#rpOn')).includes('Lärchenhang'), await page.textContent('.speedpin'));
  const parts = await page.evaluate(() => replay.legs[replay.k].parts.map((q) => [q.ref, q.ms])); check('Pisten der Abfahrt, Zeiten ergeben zusammen die Abfahrt', parts.map((q) => q[0]).join() === '42,42a,42,43' && parts.reduce((m, q) => m + q[1], 0) === await page.evaluate(() => replay.legs[replay.k].ms), parts.map((q) => q[0]).join(' '));
  check('Kopfzeile mit Höhenmetern und Dauer', /↓ 600 m · \d:\d\d min · Ø/.test(await page.textContent('#rpSub')), await page.textContent('#rpSub'));
  await page.locator('#rpParts button').last().click(); check('Piste in der Liste antippen', (await page.textContent('#rpOn')).includes('Keatabfahrt')); await page.click('#rpClose');
  /* Aufnahme von vor diesem Update */
  await page.evaluate(() => { const l = store.get('sr.tours', []); for (const k of ['segs', 'pauseMs', 'runMs', 'liftMs']) delete l[0][k]; store.set('sr.tours', l); showTab('log'); });
  await page.locator('#pLog [data-t]').first().click(); check('Ältere Aufnahme wird nachgerechnet', await page.isVisible('.flow .seg-pause')); await page.click('#dClose');

  /* Stoppen vergessen: Skitag kürzen, dann löschen */
  await start(); await drive([[1400, 1900, 420], [1900, 1400, 200], [1400, 1900, 420], [1900, 1400, 200]]);
  const tEnd = await page.evaluate(() => rec.testT);
  await page.evaluate(async () => { let t = rec.testT, lat = rec.testLat; for (let s = 0; s < 900; s += 5) { t += 5000; lat += 0.0009; await onPos({ coords: { longitude: 10.3, latitude: lat, accuracy: 5 }, timestamp: t }, 1400 - s / 5); } }); // Heimfahrt mit 72 km/h
  await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dMap');
  const long = await page.evaluate(() => store.get('sr.tours', [])[0]); await page.click('#dMap');
  await page.evaluate((tEnd) => { const P = replay.legs[0].pts; replay.tap(P.findLast((p) => p.t <= tEnd).c); }, tEnd);
  if (process.env.SHOTS) { await page.locator('#rpCutB').scrollIntoViewIfNeeded(); await page.waitForFunction(() => !map.isMoving()); await page.screenshot({ path: process.env.SHOTS + '/trim1.png' }); }
  await page.click('#rpCutB'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/trim2.png' });
  await page.click('#dTrim'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/trim3.png' });
  tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
  check('Kürzen: Skitag bleibt, Heimfahrt weg', tour.id === long.id && tour.runs === 2 && tour.lifts === 2 && Math.abs(tour.up - 1000) < 40 && Math.abs(tour.down - 1000) < 40 && Math.abs(tour.dur - 1255000) < 40000, `${tour.runs}/${tour.lifts}, ↑${tour.up} ↓${tour.down}, ${Math.round(tour.dur / 60000)} min`);
  check('Kürzen: Tempo und Strecke ohne Heimfahrt', long.vmax * 3.6 > 60 && tour.vmax * 3.6 < 30 && tour.dist < 6500, `${(long.vmax * 3.6).toFixed(0)} → ${(tour.vmax * 3.6).toFixed(0)} km/h, ${long.dist} → ${tour.dist} m`);
  check('Kürzen: Anfang weg', await page.evaluate(() => { const x = store.get('sr.tours', [])[0], lift = x.segs.find((s) => s.k === 'run').t1, y = trimTour(x, x.pts.findIndex((p) => p[3] >= lift), x.pts.length - 1); return y.runs === 1 && y.lifts === 1 && y.date === y.pts[0][3] && y.dur < x.dur; }));
  await page.click('#dDel'); check('Löschen fragt nach', await page.evaluate((id) => store.get('sr.tours', []).some((x) => x.id === id), tour.id));
  await page.click('#dDel'); check('Tour gelöscht', await page.evaluate((id) => $('dlg').hidden && !store.get('sr.tours', []).some((x) => x.id === id), tour.id));
  check('Saison ab September', await page.evaluate(() => { const l = store.get('sr.tours', []), d = new Date(), y = d.getFullYear() - (d.getMonth() < 8 ? 1 : 0), txt = () => { renderLog(); return $('pLog').querySelector('.stats').textContent; }, a = txt(); store.set('sr.tours', [...l, { ...l[0], id: 'frueher', date: +new Date(y, 7, 20) }]); const b = txt(); store.set('sr.tours', l); renderLog(); return a === b; }));

  /* Seite bricht mitten in der Aufnahme ab */
  const before = await page.evaluate(() => store.get('sr.tours', []).length);
  await start(); await drive([[1400, 1900, 420], [1900, 1600, 120]]);
  await page.reload(); await ready();
  const resume = await page.waitForSelector('#dResume', { timeout: 3000 }).catch(() => null);
  check('Abgebrochene Aufnahme wird angeboten', !!resume);
  if (resume) {
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/resume.png' });
    await resume.click(); await page.waitForFunction(() => rec);
    await drive([[1600, 1400, 80]]); await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk');
    tour = await page.evaluate(() => store.get('sr.tours', [])[0]);
    check('Fortgesetzt und gespeichert', tour.runs === 1 && tour.lifts === 1 && tour.up > 480 && tour.up < 520, `${tour.runs}/${tour.lifts}, ${tour.up} m`);
    await page.click('#dOk'); await page.reload(); await ready(); await page.waitForTimeout(500);
    check('Nach dem Speichern keine Nachfrage mehr', await page.evaluate((n) => $('dlg').hidden && store.get('sr.tours', []).length === n + 1, before));
  }

  /* Voller Speicher: die neue Tour muss trotzdem ankommen */
  await page.evaluate(() => {
    const mk = (i) => ({ id: 'alt' + i, area: 'ski', name: 'Alt ' + i, date: Date.now() - (i + 1) * 864e5, dur: 36e5, dist: 1, up: 1, down: 1, vmax: 1, runs: 0, lifts: 0, pts: Array.from({ length: 4000 }, (_, k) => [10.12345, 46.12345, 1500, 1.7e12 + k]) });
    const l = store.get('sr.tours', []); for (let i = 0; i < 400; i++) { l.push(mk(i)); try { localStorage.setItem('sr.tours', JSON.stringify(l)); } catch { break; } }
    let n = 2e5; while (n >= 1) { try { localStorage.setItem('voll', (localStorage.getItem('voll') || '') + 'x'.repeat(n)); } catch { n = Math.floor(n / 2); } }
  });
  const top = await page.evaluate(() => store.get('sr.tours', [])[0].id);
  await start(); await drive([[1900, 1400, 200]]); await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk');
  check('Voller Speicher: Tour gesichert', await page.evaluate((id) => store.get('sr.tours', [])[0].down > 400 && store.get('sr.tours', [])[0].id !== id, top));
  await page.click('#dOk');

  /* GPX */
  const gpxOf = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click(sel)]); return { name: d.suggestedFilename(), xml: fs.readFileSync(await d.path(), 'utf8') }; };
  const valid = (xml) => page.evaluate((x) => { const d = new DOMParser().parseFromString(x, 'application/xml'); return d.querySelector('parsererror') ? 0 : d.querySelectorAll('trkpt').length; }, xml);
  if (await page.$('#pLog [data-gpx]')) {
    if (process.env.SHOTS) { await page.locator('#pLog [data-gpx]').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOTS + '/log.png' }); }
    const g = await gpxOf('#pLog [data-gpx]'); check('GPX einer Tour', (await valid(g.xml)) > 5 && g.xml.includes('<time>'), g.name);
    await page.click('#tabs [data-t="map"]');
    const n = await page.evaluate(() => { const r = [...ROUTES.values()].find((x) => x.name); openRoute(r.id); return r.ll.length; });
    await page.waitForTimeout(900); if (process.env.SHOTS) { await page.evaluate(() => setSheet(2)); await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOTS + '/detail.png' }); }
    const g2 = await gpxOf('#dGpx'); check('GPX einer Route', (await valid(g2.xml)) === n && !g2.xml.includes('<time>'), g2.name);
  } else check('GPX vorhanden', false);

  /* Route für mich: Einstieg im Tal, mehrere Vorlieben, nur offene Lifte, PDF */
  const plan = (prefs) => page.evaluate(async (prefs) => {
    closeDialog(); area = 'ski'; planQ = { area, place: { name: 'SkiWelt', c: SKI_AREAS.find((a) => a[0] === 'SkiWelt')[1] }, level: 2, hours: 5, prefs, start: null, seed: 1, starts: null };
    selected = null; await runPlan(); return selected && { towns: planQ.starts.map((s) => s.town), lifts: selected.steps.filter((s) => s.k !== 'run').map((s) => s.name), info: openInfo(selected), tips: selected.tips.length, brk: selected.brk };
  }, prefs);
  const p1 = await plan(['explore', 'sport', 'hut']);
  check('SkiWelt: Einstiege im Tal', ['Söll', 'Scheffau', 'Ellmau', 'Going', 'Brixen', 'Westendorf'].every((x) => p1.towns.includes(x)), p1.towns.join(', '));
  check('Vorlieben kombiniert: Pause und Tipp', p1.brk && p1.tips > 0);
  check('Ohne Meldung: deutlicher Hinweis', p1.info[0] === 'warn' && !(await page.$('.okbox')));
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#pPdf')]), raw = fs.readFileSync(await pdf.path());
  check('PDF der Route', raw.subarray(0, 5).toString() === '%PDF-' && raw.length > 50000 && raw.includes('%%EOF'), pdf.suggestedFilename());
  const shut = p1.lifts[2], json = { headers: { 'access-control-allow-origin': '*' } };
  const names = await page.evaluate(() => planNet.ls.filter((l) => l.name).map((l) => l.name));
  await ctx.route('https://liftradar.eu/json/**', (r) => r.fulfill({ ...json, json: r.request().url().endsWith('index.json')
    ? { resorts: [{ id: 'skiwelt', name: 'SkiWelt', location: { lat: 47.47, lon: 12.22 }, details: 'json/at/skiwelt.details.json' }] }
    : { fetched_at: new Date().toISOString(), lifts: names.map((name) => ({ ref: null, name, status: name === shut ? 'closed' : 'open' })), slopes: [] } }));
  const p2 = await plan(['explore', 'sport', 'hut']);
  check('Geschlossener Lift wird gemieden', !!p2 && !p2.lifts.includes(shut) && !p2.lifts.some((l) => /undefined/.test(l)), shut);
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
