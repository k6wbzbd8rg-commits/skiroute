/* Prüft Skigebiete und Touren aller Länder: Daten, Suche, Auswahl nach Land und Planer. node tests/laender.cjs   Braucht Playwright mit Chromium. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'data');
let bad = 0; const check = (n, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${info !== '' ? ' (' + info + ')' : ''}`); };
const json = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const cells = json('cells-2.json'), old = json('cells.json'), geb = json('gebiete-1.json');
check('Alle alten Kacheln sind noch da', Object.keys(old.chunks).every((k) => cells.chunks[k]));
check('Jede Kachel hat ihre Datei', Object.keys(cells.chunks).every((k) => fs.existsSync(path.join(D, `c_${k}.json`))) && cells.extra.every((k) => fs.existsSync(path.join(D, `z1_${k}.json`))));
const ids = new Set(); let twice = 0, weird = 0;
for (const f of [...Object.keys(cells.chunks).map((k) => `c_${k}.json`), ...cells.extra.map((k) => `z1_${k}.json`)]) {
  const d = json(f), fresh = f[0] === 'z' || !old.chunks[f.slice(2, -5)];
  for (const r of [...d.r, ...d.l]) { if (fresh && ids.has(r.i)) twice++; ids.add(r.i); }
  if (fresh) for (const r of d.r) if (r.top > 4810 || r.top < 60 || r.up > 3000) weird++;
}
check('Keine neue Kennung doppelt, Höhen plausibel', !twice && !weird, `${twice}, ${weird}`);
const n = (l, c) => l.filter((x) => x[3] === c).length;
for (const [c, s, tr] of [['FR', 100, 100], ['CH', 200, 200], ['AT', 200, 200], ['IT', 100, 100], ['SI', 15, 8], ['SK', 60, 20], ['HU', 8, 2]]) check(`${c}: Skigebiete und Tourenorte`, n(geb.ski, c) >= s && n(geb.tour, c) >= tr, `${n(geb.ski, c)}, ${n(geb.tour, c)}`);
const law = new Set(json('lawine-regionen-2.json').regions.map((r) => r.i)); check('Lawinenregionen der Slowakei', [1, 2, 3, 4, 5, 6, 7, 8].every((i) => law.has('SK-0' + i)));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, p.replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const open = async (url, area, view) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block' }); await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.addInitScript(([a, v]) => { if (localStorage.length) return; localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: a, levels: { ski: 3, skitour: 4 }, apps: { ski: { on: true }, tour: { on: true, area: a } } })); localStorage.setItem('sr.view', JSON.stringify(v)); }, [area, view]);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); await page.goto(url); await page.waitForFunction(() => mapReady && PLACES && GEB, null, { timeout: 60000 }); return { page, ctx };
  };
  const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  const pickLand = async (page, c) => { await page.evaluate(() => document.getElementById('landOpen').click()); await page.click(`#dlgBody [data-land="${c}"]`); };
  const arrive = (page) => page.waitForFunction(() => focus && !map.isMoving() && !pending && hav(map.getCenter().toArray(), focus.c) < 20000 && lastList.length > 0, null, { timeout: 30000 }).then(() => true, () => false);
  const names = (page) => page.$$eval('[data-sa] b', (l) => l.map((x) => x.textContent));
  { // SkiRoute
    const { page, ctx } = await open(base, 'ski', { c: [11.2, 47.05], z: 6.5 });
    for (const [q, c] of [['Courchevel', [6.63, 45.42]], ['Avoriaz', [6.77, 46.19]], ['Chamonix', [6.87, 45.92]], ['Laax', [9.23, 46.85]], ['Jasná', [19.58, 48.97]], ['Jasna', [19.58, 48.97]], ['Eplény', [17.92, 47.21]], ['Kranjska Gora', [13.78, 46.48]], ['Les Rousses', [6.06, 46.48]]]) {
      const r = await page.evaluate((x) => localResults(x)[0], q); check('Suche findet ' + q, r && r.type === 'place' && Math.hypot(r.c[0] - c[0], r.c[1] - c[1]) < 0.2, r ? `${r.name} · ${r.sub}` : 'nichts');
    }
    await shot(page, 'ski-start');
    for (const c of ['FR', 'CH', 'SK', 'HU', 'SI']) {
      await pickLand(page, c); if (c === 'FR' || c === 'SK') await shot(page, 'ski-' + c);
      const name = await page.$eval('#dlgBody [data-g="0"] b', (e) => e.textContent); await page.click('#dlgBody [data-g="0"]');
      check(`${c}: größtes Gebiet öffnen zeigt Pisten`, await arrive(page), `${name}, ${await page.evaluate(() => lastList.length)}`); if (c === 'SK') await shot(page, 'ski-jasna');
    }
    await page.evaluate(() => { focus = { name: 'Budapest', c: [19.04, 47.5] }; map.jumpTo({ center: [19.04, 47.2], zoom: 11 }); });
    await page.waitForFunction(() => document.querySelectorAll('[data-sa]').length > 2, null, { timeout: 15000 }).catch(() => {});
    check('Budapest: nächste Skigebiete', (await names(page)).length > 2, (await names(page)).join(', '));
    await page.evaluate(() => { planQ = null; focus = null; planDialog(); }); await page.click('#dlgBody [data-land="FR"]');
    const chips = await page.$$eval('#pAreas [data-i]', (l) => l.map((x) => x.textContent)); check('Planer: Skigebiete in Frankreich', chips.length === 10, chips.join(', ')); await shot(page, 'planer-FR');
    await page.click('#pAreas [data-i="0"]'); await page.waitForFunction(() => planQ.starts, null, { timeout: 60000 }); check('… Einstiege werden geladen', await page.evaluate(() => planQ.starts.length > 0));
    for (const q of ['Courchevel Village', 'Laax-Flims-Falera', 'Jasná (Chopok)', 'Kranjska Gora', 'Serre Chevalier', 'Eplény (Síaréna)']) {
      const r = await page.evaluate(async (x) => { const p = localResults(x)[0]; planQ = { area: 'ski', place: { name: p.name, c: p.c }, level: 3, hours: 3, prefs: ['explore'], start: null, seed: 1, starts: null }; await findStarts(); const rt = await makeSki(planQ); return rt && !rt.none ? { len: rt.len, steps: rt.steps.length } : { none: rt?.none || 'nichts' }; }, q);
      check('Planer rechnet eine Runde: ' + q, r.len > 1500, JSON.stringify(r));
    }
    await ctx.close();
  }
  { // GipfelRoute
    const { page, ctx } = await open(base + 'touren/', 'skitour', { c: [6.87, 45.92], z: 9 });
    for (const c of ['FR', 'CH', 'SI', 'SK', 'HU']) {
      await pickLand(page, c); if (c === 'FR') await shot(page, 'tour-FR');
      const name = await page.$eval('#dlgBody [data-g="0"] b', (e) => e.textContent); await page.click('#dlgBody [data-g="0"]');
      check(`${c}: Tourenort öffnen zeigt Touren`, await arrive(page), `${name}, ${await page.evaluate(() => lastList.length)}`);
    }
    await page.evaluate(() => { showAll = true; goTo('Jasná', [19.583, 48.9719]); }); await arrive(page); await page.waitForTimeout(300);
    const tour = await page.evaluate(() => { const r = lastList.find((x) => x.cc === 'SK' && x.grp); openRoute(r.id); return { n: title(r), txt: document.getElementById('sheetBody').textContent }; });
    check('Slowakei: Regel der Nationalparks steht bei der Tour', /Nationalpark/.test(tour.txt), tour.n); await shot(page, 'tour-SK');
    const reg = await page.evaluate(async () => { await loadLawRegions(); return lawRegionsAt([19.59, 48.945]).map((x) => x.r.i).join(); }); check('Slowakei: Lawinenregion gefunden', /SK-0/.test(reg), reg);
    const s = await page.evaluate(async () => { const k = 2 ** 11, x = Math.floor((20.13 + 180) / 360 * k), y = Math.floor((1 - Math.asinh(Math.tan(49.18 * Math.PI / 180)) / Math.PI) / 2 * k), p = await getPack(`${x >> 3}_${y >> 3}`); return { steep: !!p?.idx[`s/11/${x}/${y}`], h: Math.round(await elevAt(20.1342, 49.1642)) }; });
    check('Hohe Tatra: Hangneigung und Höhe', s.steep && s.h > 2300 && s.h < 2700, JSON.stringify(s));
    await page.evaluate(() => { closeDialog(); selected = null; planQ = null; focus = null; planDialog(); }); await page.click('#dlgBody [data-land="FR"]'); check('Planer: Tourenorte in Frankreich', (await page.$$('#pAreas [data-i]')).length === 10);
    await ctx.close();
  }
  check('Keine Fehler auf der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} FEHLER` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})();
