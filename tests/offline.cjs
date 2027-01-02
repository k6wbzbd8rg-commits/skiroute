/* Prüft „Karte ohne Netz speichern“ mit nachgestelltem Kartendienst: node tests/offline.cjs
   Braucht Playwright mit Chromium. Fremde Server werden nicht angefragt. */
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
const OFM = 'https://tiles.openfreemap.org/', PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const STYLE = { version: 8, name: 'Test', sprite: OFM + 'sprites/x/ofm', glyphs: OFM + 'fonts/{fontstack}/{range}.pbf', sources: { openmaptiles: { type: 'vector', url: OFM + 'planet' }, ne2_shaded: { type: 'raster', tileSize: 256, maxzoom: 6, tiles: [OFM + 'natural_earth/ne2sr/{z}/{x}/{y}.png'] } },
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef' } }, { id: 'ne', type: 'raster', source: 'ne2_shaded' }, { id: 'w', type: 'line', source: 'openmaptiles', 'source-layer': 'water' }, { id: 's', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: { 'text-field': 'x', 'text-font': ['Noto Sans Regular'] } }] };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
  let n = 0, cur = 0, max = 0, week = '20270101', mode = 'ok', tiles = 0;
  await ctx.route((u) => u.hostname !== '127.0.0.1', async (r) => {
    const u = r.request().url(); if (!u.startsWith(OFM) || mode === 'off') return r.abort();
    n++; cur++; max = Math.max(max, cur); await new Promise((ok) => setTimeout(ok, 2)); cur--;
    const give = (contentType, body) => r.fulfill({ contentType, body, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
    if (/styles/.test(u)) return give('application/json', JSON.stringify(STYLE));
    if (/\/planet$/.test(u)) return give('application/json', JSON.stringify({ tilejson: '3.0.0', maxzoom: 14, tiles: [`${OFM}planet/${week}/{z}/{x}/{y}.pbf`] }));
    if (/\/planet\/\d/.test(u) && ++tiles > 150 && mode === 'break') return r.abort();
    return /\.json$/.test(u) ? give('application/json', '{}') : /\.png$/.test(u) ? give('image/png', PNG) : give('application/x-protobuf', Buffer.alloc(0));
  });
  await ctx.addInitScript(() => { if (!localStorage.getItem('sr.profile')) localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } })); });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  const ready = () => page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 }), go = (name) => page.evaluate((x) => { closeDialog(); const a = SKI_AREAS.find((y) => y[0] === x); return goTo(a[0], a[1]); }, name).then(() => page.waitForTimeout(1500));
  const count = () => page.evaluate(async () => (await caches.has('sr-karte-1')) ? (await (await caches.open('sr-karte-1')).keys()).filter((r) => /planet\/\d/.test(r.url)).length : 0);
  const save = async () => { await page.click('#offOpen'); await page.click('#offGo'); await page.waitForFunction(() => $('dlg').hidden || $('offGo'), null, { timeout: 60000 }); };
  await page.goto(base); await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await ready(); await page.waitForFunction(() => navigator.serviceWorker.controller);
  check('Ohne gespeichertes Gebiet bleibt die Karte wie vorher', await page.evaluate(() => offRequest('https://tiles.openfreemap.org/planet') === undefined));
  check('Höchstens 3000 Kacheln je Gebiet', await page.evaluate(() => Math.max(...SKI_AREAS.map((a) => offKeep(a[1]).length))) < 3000, await page.evaluate(() => Math.max(...SKI_AREAS.map((a) => offKeep(a[1]).length))));

  /* Empfang bricht ab, danach geht es dort weiter */
  await go('SkiWelt'); mode = 'break'; tiles = 0; await save(); const half = await count();
  check('Abbruch: Hinweis statt „gespeichert“', /Empfang ist abgebrochen/.test(await page.textContent('#dlgBody')) && !(await page.evaluate(() => offAreas().length)), half + ' Kacheln');
  mode = 'ok'; tiles = 0; max = 0; await page.click('#offGo'); await page.waitForFunction(() => $('dlg').hidden, null, { timeout: 60000 }); const all = await count();
  check('Zweiter Versuch lädt nur den Rest', half > 100 && tiles <= all - half + 5, `${tiles} von ${all}`);
  check('Höchstens 4 Anfragen zugleich', max <= 4, max);
  check('Knopf zeigt „gespeichert“', /Hier ohne Netz gespeichert/.test(await page.textContent('#offOpen')));

  /* Ohne Netz neu starten, auch in der anderen App und nach neuen Kartendaten */
  await page.reload(); await ready(); mode = 'off'; await ctx.setOffline(true);
  for (const p of ['', 'touren/']) {
    await page.goto(base + p); await ready(); await page.evaluate(() => map.jumpTo({ center: [12.24, 47.46], zoom: 13.2 })); await page.waitForTimeout(1500);
    const s = await page.evaluate(() => [baseOk, offMissed, !!map.getSource('openmaptiles'), lastList.length]); check(`/${p} ohne Netz: Karte und Strecken da`, s[0] && !s[1] && s[2] && (p || s[3] > 5), String(s));
  }
  check('Hangneigung und Höhen ohne Netz', await page.evaluate(async () => !!(await slopeTile(1093, 715)) && (await elevAt(12.24, 47.46)) > 500));
  await page.evaluate(() => map.jumpTo({ center: [7.7, 46], zoom: 13 })); await page.waitForTimeout(1200); check('Außerhalb fehlt die Karte, die App merkt es', await page.evaluate(() => offMissed));
  await ctx.setOffline(false); mode = 'ok'; week = '20270108'; n = 0; await page.waitForFunction(() => !offMissed, null, { timeout: 10000 }); await page.waitForTimeout(2500); check('Wieder Empfang: Kacheln werden nachgeholt', n > 0, n);

  /* Alles, was die Apps beim Start und im Gebiet lesen, muss im Gespeicherten sein, auch wenn es vorher nie geladen war */
  const need = new Set(), seen = (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/data/')) need.add(u.pathname); };
  await page.goto(base); await ready(); await page.evaluate(async () => { await caches.delete('sr-v1-data'); store.del('sr.offlineSet'); await offTopUp(); });
  const c2 = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block' }); await c2.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await c2.addInitScript(() => localStorage.setItem('sr.view', JSON.stringify({ c: [12.24, 47.46], z: 13 })));
  for (const p of ['', 'touren/']) { const q = await c2.newPage(); q.on('response', (r) => r.ok() && seen(r)); await q.goto(base + p); await q.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 }); await q.evaluate(async () => { const b = offBox([12.24, 47.46], 10); for (const [k] of areasOf(APP)) { area = k; await loadBox(...b); } }); await q.waitForTimeout(1500); }
  await c2.close();
  const miss = await page.evaluate(async (l) => { const D = await caches.open('sr-v1-data'), o = []; for (const u of l) if (!(await D.match(new URL(u, location.origin).href))) o.push(u); return o; }, [...need]);
  check('Alle gelesenen Tourendaten sind gespeichert', need.size > 8 && !miss.length, miss.length ? miss.join(', ') : need.size + ' Dateien');

  /* Zweites Gebiet, abbrechen, löschen */
  await page.goto(base); await ready(); await go('Ischgl'); await page.click('#offOpen'); await page.click('#offGo'); await page.waitForTimeout(300); await page.click('#dClose'); await page.waitForSelector('#offGo');
  check('Abbrechen räumt auf, das erste Gebiet bleibt', (await count()) === all && (await page.evaluate(() => offAreas().length)) === 1, await count());
  await page.click('#dClose'); await save(); const two = await count(); check('Zweites Gebiet gespeichert', two > all && (await page.evaluate(() => offAreas().length)) === 2);
  await page.click('#offOpen'); await page.click('[data-offdel="0"]'); await page.waitForFunction(() => document.querySelectorAll('[data-offdel]').length === 1); check('Löschen lässt das andere Gebiet ganz', (await count()) === all, await count());
  await page.click('[data-offdel="0"]'); await page.waitForFunction(() => !document.querySelector('[data-offdel]')); check('Alles gelöscht', !(await page.evaluate(() => caches.has('sr-karte-1'))));
  check('Nicht in der Datensicherung', await page.evaluate(() => { store.set('sr.offline', [{ name: 'x', c: [12, 47], at: 1, mb: 1 }]); const d = backupData().d; store.del('sr.offline'); return !('sr.offline' in d); }));
  check('Keine Fehler auf der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
