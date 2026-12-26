/* Start bei schwachem Empfang: node tests/start.cjs
   Der Server antwortet normal, gar nicht oder mit Fehlern; geprüft wird, was der Service Worker daraus macht. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
let net = 'gut', stamp = '';
const server = http.createServer((q, s) => {
  if (net === 'haengt') return; // Verbindung steht, es kommt aber nichts
  if (net === 'fehler') { s.writeHead(503, { 'Content-Type': 'text/html' }); return s.end('Wartung'); }
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (f.endsWith('apps.js')) return s.end(fs.readFileSync(f, 'utf8') + `\nwindow.STAMP = '${stamp}';`);
  fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
  await ctx.addInitScript(() => localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } })));
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const open = async (u) => {
    const t0 = Date.now();
    try { await page.goto(base + u, { waitUntil: 'domcontentloaded', timeout: 9000 }); } catch { return { ok: false, ms: Date.now() - t0 }; }
    return { ok: await page.evaluate(() => typeof APP === 'object' && !!document.querySelector('#tabs [data-t="log"]')), ms: Date.now() - t0, id: await page.evaluate(() => (typeof APP === 'object' ? APP.id : '')), stamp: await page.evaluate(() => window.STAMP) };
  };
  stamp = 'alt'; await open('');
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  stamp = 'neu'; let r = await open('');
  check('Guter Empfang: neue Fassung', r.ok && r.stamp === 'neu', `${r.ms} ms`);

  net = 'haengt'; r = await open('');
  check('Schwacher Empfang: startet nach etwa 3 s', r.ok && r.ms < 5000, `${r.ms} ms`);
  check('Schwacher Empfang: alles aus einer Fassung', r.stamp === 'alt', r.stamp);
  r = await open('touren/'); check('GipfelRoute startet auch', r.ok && r.id === 'tour' && r.ms < 5000, `${r.ms} ms`);
  r = await open('?von=freund'); check('Link mit Zusatz startet auch', r.ok && r.ms < 5000, `${r.ms} ms`);

  net = 'fehler'; server.closeAllConnections(); r = await open(''); // hängende Verbindungen reißen ab
  check('Serverfehler: gespeicherte Fassung', r.ok, `${r.ms} ms`);
  net = 'gut'; r = await open('');
  check('Danach wieder neue Fassung', r.ok && r.stamp === 'neu', r.stamp);
  check('Keine Skriptfehler', !errors.length, errors.join(' | '));
  await browser.close(); server.closeAllConnections(); server.close();
  console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
