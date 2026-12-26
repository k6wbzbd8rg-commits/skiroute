/* Zurück-Taste, fehlende Hangneigung, beschädigte Daten, Fragebogen: node tests/zurueck.cjs */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(), base = `http://127.0.0.1:${server.address().port}/touren/`, errors = [];
  const open = async (data) => {
    const ctx = await browser.newContext({ ...devices['Pixel 5'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { longitude: 11.2, latitude: 47.05, accuracy: 5 } });
    await ctx.addInitScript((d) => { if (location.protocol === 'about:' || localStorage.length) return; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, { 'sr.view': { c: [11.2, 47.05], z: 11 }, 'sr.profile': { name: '😀 Test', onboarded: true, area: 'skitour', apps: { tour: { on: true, area: 'skitour' } } }, ...data });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); return { ctx, page };
  };
  const ready = (p) => p.waitForFunction(() => mapReady && PLACES && lastList.length, null, { timeout: 90000 });
  const back = async (p) => { await p.evaluate(() => setTimeout(() => history.back(), 50)); await p.waitForTimeout(500); };

  let { ctx, page } = await open({ 'sr.view': { c: 'x' }, 'sr.friends': { a: 1 } });
  await page.goto('about:blank'); await page.goto(base); await page.waitForFunction(() => mapReady, null, { timeout: 90000 });
  check('Beschädigte Kartenansicht: Karte startet trotzdem', true);
  await page.evaluate(() => map.jumpTo({ center: [11.2, 47.05], zoom: 11 })); await ready(page);
  check('Emoji im Namen: ganzes Zeichen im Kreis', await page.textContent('#avatar') === '😀');
  await page.tap('#tabs [data-t=log]');
  check('Beschädigte Freundesliste: Logbuch geht auf', await page.isVisible('#frCard'));
  await back(page); check('Zurück führt vom Logbuch zur Karte', await page.evaluate(() => tabNow === 'map'));
  await page.evaluate(() => openRoute(lastList[0].id)); await back(page);
  check('Zurück schließt die Tour', await page.waitForFunction(() => !selected && location.pathname.endsWith('/touren/'), null, { timeout: 5000 }).then(() => true, () => false), await page.evaluate(() => `${tabNow}, ${backArmed}, ${history.state?.sr}`));
  await page.evaluate(() => planDialog()); await page.tap('#pLvl [data-l="3"]'); await back(page);
  check('Zurück schließt den Fragebogen', await page.isHidden('#dlg'));

  await page.evaluate(() => { planQ.place = { name: 'Alt', c: [10, 47] }; focus = { name: 'Neu', c: [11.2, 47.05] }; planDialog(); });
  check('Fragebogen: neuer Ort wird übernommen', await page.evaluate(() => planQ.place.name === 'Neu'));
  await page.evaluate(() => { closeDialog(); planQ.hours = 6; planDialog(); });
  check('Fragebogen: gleicher Ort behält die Angaben', await page.evaluate(() => planQ.hours === 6));
  await page.evaluate(() => { closeDialog(); profile.levels.skitour = 3; planDialog(); });
  check('Fragebogen: neues Können wird übernommen', await page.evaluate(() => planQ.level === 3));
  await page.evaluate(() => { closeDialog(); navRoute = null; showTab('rec'); startRec(false, newRec(false)); }); await page.waitForFunction(() => rec && rec.pts.length);
  await page.tap('#sheetBody h3'); await back(page); await back(page); await back(page);
  check('Zurück beendet keine laufende Aufnahme', await page.evaluate(() => !!rec && tabNow === 'map') && await page.evaluate(() => $('toast').textContent === t('backRec')));
  await page.evaluate(() => { rec = null; clearDraft(); }); await back(page);
  check('Ohne Aufnahme: erst Hinweis', await page.evaluate(() => $('toast').textContent === t('backAgain')));
  await back(page); check('Danach verlässt Zurück die App', !page.url().includes('/touren/'), page.url());
  await ctx.close();

  ({ ctx, page } = await open({}));
  let cut = true; await page.route('**/tiles/*.wasm', (r) => (cut ? r.abort() : r.continue()));
  await page.goto(base); await ready(page);
    await page.waitForFunction(() => slopeBad, null, { timeout: 20000 });
  check('Hangneigung fehlt: Zeichen am Ebenenknopf und Hinweis', await page.evaluate(() => $('bLayers').classList.contains('miss') && $('toast').textContent === t('slopeBad')));
  await page.tap('#bLayers'); check('Ebenenmenü sagt, dass sie fehlt', await page.isVisible('#layerMenu .miss'));
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); }
  await page.tap('#layerMenu [data-t=slope]'); check('Ausgeschaltet: kein Zeichen', await page.evaluate(() => !$('bLayers').classList.contains('miss')));
  await page.tap('#layerMenu [data-t=slope]'); await page.waitForFunction(() => slopeBad, null, { timeout: 20000 });
  cut = false; await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.waitForFunction(() => !slopeBad && map.isSourceLoaded('slope'), null, { timeout: 20000 }); await page.waitForTimeout(500);
  check('Netz wieder da: Hangneigung lädt von selbst', await page.evaluate(() => !slopeBad && !$('bLayers').classList.contains('miss')));
  check('Keine Fehler', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
