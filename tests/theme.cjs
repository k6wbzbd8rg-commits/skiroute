/* Prüft Tag- und Nachtmodus in beiden Apps: node tests/theme.cjs (Bilder mit SHOTS=ordner)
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

/* Sichtbare Texte mit zu wenig Kontrast (unter 4,5, große unter 3). Weiß auf Knopf- und Pistenfarben ist in beiden Modi gleich und zählt nicht. */
const lowContrast = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d', { willReadFrequently: true });
  const lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const px = () => [...x.getImageData(0, 0, 1, 1).data].slice(0, 3), out = new Set();
  for (const root of ['sheetBody', 'pLog', 'pSafe', 'pProfile', 'tabs', 'dlgBody']) for (const el of $(root).querySelectorAll('*')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && /\p{L}|\d/u.test(n.data)) || !el.checkVisibility()) continue;
    const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(getComputedStyle(e));
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1); let grad = false;
    for (const s of chain) { grad ||= s.backgroundImage !== 'none'; x.fillStyle = s.backgroundColor; x.fillRect(0, 0, 1, 1); }
    const s = getComputedStyle(el), bg = px(); if (grad || s.color === 'rgb(255, 255, 255)') { if (!grad && lum(bg) > 0.6) out.add('weiß auf hell: ' + el.textContent.trim().slice(0, 30)); continue; }
    x.fillStyle = s.color; x.fillRect(0, 0, 1, 1);
    const [a, b] = [lum(px()), lum(bg)].sort((p, q) => q - p), k = (a + 0.05) / (b + 0.05);
    if (k < (parseFloat(s.fontSize) >= 18.6 && s.fontWeight >= 700 ? 3 : 4.5)) out.add(`${k.toFixed(1)} ${el.tagName}.${el.className}: ${el.textContent.trim().slice(0, 30)}`);
  }
  return [...out];
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const pts = Array.from({ length: 40 }, (_, i) => [10.3, 46.98 + i * 0.001, 1900 - i * 12, Date.now() - 864e5 + i * 1e4]);
  const seed = { 'sr.profile': { name: 'Test', onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } }, 'sr.view': { c: [10.3, 46.98], z: 11 },
    'sr.tours': ['ski', 'skitour'].map((area) => ({ id: area, area, name: 'Testtour', date: pts[0][3], dur: 4e5, dist: 4300, up: 0, down: 468, vmax: 12, runs: 1, lifts: 0, pts })) };
  await Promise.all(['', 'touren/'].map(async (app) => {
    const n = app ? 'GipfelRoute' : 'SkiRoute';
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', colorScheme: 'light', reducedMotion: 'reduce' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.addInitScript((d) => { if (localStorage.length) return; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, seed);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    const ready = () => page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady && PLACES && lastList.length > 0, null, { timeout: 60000 });
    const now = () => page.evaluate(() => document.documentElement.dataset.theme);
    await page.goto(base + app); await ready();
    check(`${n}: folgt dem Handy, hell`, (await now()) === 'light');
    await page.emulateMedia({ colorScheme: 'dark' }); check(`${n}: folgt dem Handy, dunkel`, await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 }).then(() => true, () => false));
    await page.click('#tabs [data-t="profile"]');
    await page.click('#pTheme [data-v="light"]'); check(`${n}: Tag von Hand`, (await now()) === 'light' && (await page.getAttribute('meta[name=theme-color]', 'content')) === '#ffffff');
    await page.reload(); check(`${n}: Auswahl bleibt nach Neustart`, (await now()) === 'light'); await ready();
    const p2 = await ctx.newPage(); await p2.goto(base + (app ? '' : 'touren/')); check(`${n}: gilt auch in der anderen App`, (await p2.evaluate(() => document.documentElement.dataset.theme)) === 'light');
    await p2.evaluate(() => setTheme('dark')); check(`${n}: offene App schaltet mit um`, await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 }).then(() => true, () => false)); await p2.close();
    for (const mode of ['light', 'dark']) {
      await page.evaluate((m) => setTheme(m), mode); const low = new Set();
      const look = async (name) => { for (const l of await page.evaluate(lowContrast)) low.add(name + ': ' + l); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${app ? 'tour' : 'ski'}-${mode}-${name}.png` }); };
      for (const k of ['map', 'log', 'rec', 'safe', 'profile']) { await page.click(`#tabs [data-t="${k}"]`); await look(k); }
      await page.locator('#pTheme').scrollIntoViewIfNeeded(); await look('schalter');
      await page.click('#tabs [data-t="log"]'); await page.locator('#pLog [data-t]').first().click(); await look('tour');
      await page.click('#dMap'); await page.waitForSelector('#rpChart svg'); await look('rueckblick'); await page.click('#rpClose');
      await page.evaluate(() => { showTab('map'); showAll = true; openRoute(lastList.find((r) => (r.drop || r.gain) > 100).id); setSheet(2); }); await page.waitForTimeout(300); await look('detail');
      await page.evaluate(() => { selected = null; setSel(null); setSheet(1); renderSheet(); $('dlg').hidden || closeDialog(); }); await page.locator('.planbtn').click(); await look('planer'); await page.evaluate(() => closeDialog());
      const foot = app ? 'trail' : 'wandern', old = await page.evaluate(() => area); // Weg mit Zeitangabe und Sperren
      await page.evaluate(async (k) => { setArea(k); await refreshRoutes(); openRoute([...ROUTES.values()].find((r) => r.kind === 'w' && r.gain > 100).id); setSheet(2); }, foot);
      await page.waitForSelector('.shut'); await page.waitForTimeout(1200); await page.evaluate(() => document.querySelector('.shut').scrollIntoView()); // wird nach dem Laden neu gezeichnet
      await look('weg');
      await page.evaluate(() => { selected = null; setSel(null); setSheet(1); renderSheet(); }); await page.locator('.planbtn').click(); await look('planer-weg');
      await page.evaluate((k) => { closeDialog(); setArea(k); }, old);
      check(`${n}: ${mode === 'light' ? 'Tag' : 'Nacht'}, alles gut lesbar`, !low.size, [...low].join(' | '));
    }
    await ctx.close();
  }));
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
