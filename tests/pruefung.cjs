/* Fälle aus der großen Prüfrunde: node tests/pruefung.cjs
   Alle Skigebiete für jedes Können, geteilte Links (auch abgeschnitten), eigener Standort bleibt privat, Aufnahme ohne GPS. */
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
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { longitude: 12.19, latitude: 47.5, accuracy: 5 } });
  await ctx.addInitScript(() => localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true } } })));
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 });
  const cells = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/cells-2.json'))), places = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/places-2.json')));
  check('cells-2.json passt zu places-2.json', cells.cell === places.cell && JSON.stringify(cells.chunks) === JSON.stringify(places.chunks));

  const none = await page.evaluate(async () => {
    const out = [];
    for (const A of SKI_AREAS) for (const [level, hours] of [[1, 4], [2, 1], [2, 5], [3, 6]]) {
      const q = planQ = { area: 'ski', place: { name: A[0], c: A[1] }, level, hours, prefs: ['explore', 'hut'], start: null, starts: null, seed: 1, two: false };
      await findStarts(); const r = await makeSki(q); if (!r || r.none) out.push(`${A[0]} ${level}/${hours}h`);
    }
    return out;
  });
  check('Jedes Skigebiet hat für jedes Können eine Runde', !none.length, none.join(', '));

  const own = [12.191512345, 47.509612345];
  const link = await page.evaluate(async (c) => {
    setArea('wandern'); planQ = { area: 'wandern', place: { name: t('yourLocation'), c }, level: 2, hours: 3, prefs: ['explore'], brk: false, start: null, starts: null, seed: 1, two: false }; await runPlan();
    return { url: routeLink(selected), len: selected.len };
  }, own);
  const text = Buffer.from(link.url.split('#s=')[1].split('.')[0], 'base64url').toString();
  check('Geteilter Weg verrät den Standort nicht', !text.includes('12.1915') && !text.includes('Standort'));
  const open = async (u) => { await page.evaluate((x) => { selected = null; hideToast(); openLink(x); }, u); await page.waitForFunction(() => { try { return selected || !$('toast').hidden; } catch { return false; } }, null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300); return page.evaluate(() => ({ len: selected?.len, toast: $('toast').hidden ? '' : $('toast').textContent })); };
  const full = await open(link.url); check('Geteilter Weg kommt vollständig an', Math.abs(full.len - link.len) < 20, `${link.len} → ${full.len} m`);
  let cut = 0; for (const p of [0.5, 0.6, 0.7, 0.8, 0.9, 0.97]) { const r = await open(link.url.slice(0, Math.round(link.url.length * p))); if (r.len || !r.toast) cut++; }
  check('Abgeschnittene Links werden erkannt', cut === 0, cut || '');
  for (const s of ['["__proto__"]', '["constructor"]', '["t","constructor","r123",12,47]']) await open('#s=' + Buffer.from(s).toString('base64url'));

  await page.evaluate(async () => { selected = null; setArea('ski'); showTab('rec'); await startRec(false); }); await page.waitForFunction(() => rec?.pts.length);
  await page.evaluate(() => { rec.fixAt = rec.okAt = rec.watchAt = Date.now() - 60000; gpsCheck(); });
  check('Ausgefallenes GPS wird groß gemeldet', await page.isVisible('#banner.bad #gpsAgain'));
  check('Keine Fehler auf der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
