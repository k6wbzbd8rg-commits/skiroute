/* Prüft beide Apps so, wie Cloudflare sie ausliefert (Umleitungen, Dateiliste, Start ohne Netz).
   Vorher in einem zweiten Fenster: npx wrangler dev --port 8799. Dann: node tests/cloudflare.cjs [Adresse] */
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8799/';
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
(async () => {
  const browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  for (const p of ['README.md', 'tools/bauen.mjs', 'tests/apps.cjs', 'wrangler.jsonc', '.gitignore']) check(p + ' ist nicht öffentlich', (await ctx.request.get(BASE + p)).status() === 404);
  check('Handy-Apps dürfen dienste.json lesen', (await ctx.request.get(BASE + 'dienste.json')).headers()['access-control-allow-origin'] === '*');
  await page.goto(BASE); await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); // die App selbst tut das nur mit https
  await page.waitForFunction(async () => (await (await caches.open((await caches.keys()).find((k) => /^sr-v\d+$/.test(k)))).keys()).length > 20, null, { timeout: 60000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  for (const [p, name] of [['', 'SkiRoute'], ['touren/', 'GipfelRoute']]) {
    await page.goto(BASE + p); await page.waitForFunction(() => typeof PLACES !== 'undefined' && PLACES, null, { timeout: 60000 });
    check(name + ' startet mit Tourendaten', (await page.title()).includes(name), await page.title());
  }
  await ctx.setOffline(true);
  for (const p of ['', 'index.html', 'touren/', 'touren/index.html']) {
    const r = await page.goto(BASE + p).catch((e) => e);
    check(`/${p} startet ohne Netz`, !(r instanceof Error) && await page.evaluate(() => typeof APP !== 'undefined' && !!document.querySelector('#tabs button')), r instanceof Error ? r.message.split('\n')[0] : '');
  }
  check('Keine Fehler in den Skripten', !errors.length, errors.join(' | '));
  await browser.close(); process.exit(bad ? 1 : 0);
})();
