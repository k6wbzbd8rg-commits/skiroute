/* Prüft die Luftbilder mit nachgebauten Kacheln: node tests/luft.cjs */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(), errors = [], hosts = new Set(); let answer = 'half';
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block' });
  const draw = await ctx.newPage(), png = (kind) => draw.evaluate((kind) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); if (kind === 'half') { g.fillStyle = '#264'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#fff'; g.fillRect(40, 40, 20, 20); } return c.toDataURL().split(',')[1]; }, kind);
  const tiles = { half: Buffer.from(await png('half'), 'base64'), empty: Buffer.from(await png('empty'), 'base64') };
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => { const h = new URL(r.request().url()).hostname; if (!/wmts\.geo|buergernetz|wien\.gv/.test(h)) return r.abort(); hosts.add(h);
    return answer === 'off' ? r.abort() : answer === '404' ? r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ body: tiles[answer], contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }); });
  await ctx.addInitScript(() => { localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c: [11.0, 46.9], z: 11 })); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady, null, { timeout: 60000 }); await p.waitForTimeout(500);
  check('Ohne Einschalten kein Abruf', !hosts.size);
  const px = await p.evaluate(async () => { const c = await luftTile('at', 12, 2173, 1450), d = c.getContext('2d').getImageData(0, 0, 256, 256).data, a = (x, y) => d[(y * 256 + x) * 4 + 3]; return [a(20, 100), a(200, 100), a(50, 50)]; });
  check('Weißer Rand wird durchsichtig, Schnee im Bild bleibt', px.join() === '255,0,255', px.join());
  await p.click('#bLayers'); await p.click('[data-b="sat"]'); await p.waitForTimeout(1500);
  check('Eingeschaltet: alle drei Dienste, wo sie Bilder haben', hosts.size === 3, [...hosts].join());
  check('Quellen stehen auf der Karte', await p.evaluate(() => ['swisstopo', 'basemap.at', 'Bozen'].every((x) => document.querySelector('.maplibregl-ctrl-attrib').textContent.includes(x))));
  answer = 'empty'; await p.evaluate(() => { hideToast(); luftNo = false; return luftHint(); }); check('Ohne Luftbild: Hinweis', await p.evaluate(() => !$('toast').hidden && $('toast').textContent === t('noSat')));
  answer = '404'; await p.evaluate(() => { hideToast(); luftNo = false; return luftHint(); }); check('Kachel fehlt: auch Hinweis', await p.evaluate(() => !$('toast').hidden));
  answer = 'off'; await p.evaluate(() => { hideToast(); luftNo = false; return luftHint(); }); check('Ohne Netz: kein falscher Hinweis', await p.evaluate(() => $('toast').hidden));
  check('Keine Fehler im Browser', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
