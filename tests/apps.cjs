/* Prüft die Aufteilung in SkiRoute (/) und GipfelRoute (/touren/): node tests/apps.cjs
   Braucht Playwright mit Chromium. Fremde Server (Karte, Satellit) werden blockiert. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const missing = [];
const server = http.createServer((q, s) => { // unter /skiroute/ wie auf GitHub Pages
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, p.replace(/^\/skiroute\//, '/').replace(/\/$/, '/index.html'));
  if (!p.startsWith('/skiroute/') || !f.startsWith(ROOT) || !fs.existsSync(f)) { missing.push(p); s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

(async () => {
  const body = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').split('</head>')[1];
  check('Beide index.html haben denselben Inhalt', body('index.html') === body('touren/index.html'));
  const core = eval(/const CORE = (\[.*?\]);/s.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'))[1]);
  check('Offline-Dateien gibt es alle', core.every((f) => fs.existsSync(path.join(ROOT, f))));
  const scripts = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  check('Alle Skripte sind offline verfügbar', scripts.every((f) => core.includes(f)), scripts.filter((f) => !core.includes(f)).join());

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/skiroute/`, tour = base + 'touren/';
  const browser = await chromium.launch(), errors = [];
  const open = async (url, data = {}) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.addInitScript((d) => { if (localStorage.length) return; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, { 'sr.view': { c: [10.3, 46.98], z: 11 }, ...data });
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url); return { page, ctx };
  };
  const ready = (page) => page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady && PLACES && lastList.length > 0, null, { timeout: 60000 });
  const chips = (page) => page.$$eval('#areas [data-a]', (l) => l.map((b) => b.dataset.a).join());
  const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  const done = { onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } };

  { // Neue Nutzer
    const { page, ctx } = await open(base);
    check('SkiRoute: nur Ski und Snowboard', (await chips(page)) === 'ski', await chips(page));
    check('SkiRoute: Begrüßung', (await page.textContent('#dlgBody h2')).includes('SkiRoute')); await shot(page, 'start-ski');
    await page.click('#dlgBody [data-a="ski"]'); await page.click('#dlgBody [data-l="2"]'); await page.click('#oLater'); await ready(page);
    await Promise.all([page.waitForURL(tour), page.click('#areas [data-app]')]);
    check('GipfelRoute: Skitour, Wandern, Trail, Schneeschuh, Klettern', (await chips(page)) === 'skitour,wandern,trail,schneeschuh,klettern', await chips(page));
    check('GipfelRoute: eigene Begrüßung, fragt nach eigenem Können', (await page.textContent('#dlgBody h2')).includes('GipfelRoute') && await page.title().then((x) => x.startsWith('GipfelRoute'))); await shot(page, 'start-tour');
    await page.click('#dlgBody [data-a="skitour"]'); await page.click('#dlgBody [data-l="3"]'); await page.click('#oLater'); await ready(page);
    check('Skitouren auf der Karte, Hangneigung an', await page.evaluate(() => lastList.every((r) => r.kind === 's') && map.getLayoutProperty('slope', 'visibility') === 'visible'));
    await page.goto(base); await ready(page);
    check('Jede App merkt sich ihre Sportart, Können bleibt', await page.evaluate(() => area === 'ski' && profile.levels.skitour === 3 && profile.levels.ski === 2 && $('dlg').hidden && !layerState.slope));
    await ctx.close();
  }
  const mk = (id, area) => ({ id, area, name: 'Test ' + area, date: Date.now() - 864e5, dur: 36e5, dist: 5000, up: 600, down: 600, vmax: 5, runs: 1, lifts: 1, runVert: 500, segs: [], pauseMs: 0, pts: [[10.3, 46.98, 1500, 1], [10.31, 46.99, 1600, 2]] });
  { // Wer die App schon hatte, mit Profil von vor der Teilung
    const { page, ctx } = await open(base, { 'sr.profile': { name: 'Alt', onboarded: true, area: 'skitour', levels: { skitour: 3 } }, 'sr.tours': [mk('t1', 'skitour'), mk('t2', 'ski'), mk('t3', 'trail')] });
    await ready(page); check('Bisherige Nutzer: Hinweis auf zwei Apps', await page.isVisible('#sGo')); await shot(page, 'hinweis');
    await Promise.all([page.waitForURL(tour), page.click('#sGo')]); await ready(page);
    check('Kein zweites Einrichten, Sportart und Können übernommen', await page.evaluate(() => $('dlg').hidden && area === 'skitour' && levelOf() === 3 && profile.name === 'Alt')); await shot(page, 'karte-tour');
    await page.click('#tabs [data-t="log"]');
    check('Logbuch: eigene Touren und Verweis auf die anderen', (await page.locator('#pLog .list').first().locator('[data-t]').count()) === 2 && (await page.textContent('#pLog details summary')).includes('SkiRoute: 1')); await shot(page, 'logbuch-tour');
    await Promise.all([page.waitForURL(base), page.click('#pLog details summary').then(() => page.click('#lOther'))]); await ready(page);
    check('Hinweis kommt nur einmal', await page.evaluate(() => $('dlg').hidden)); await shot(page, 'karte-ski');
    await page.click('#tabs [data-t="log"]'); check('Skitag steht in SkiRoute', (await page.locator('#pLog .list').first().locator('[data-t]').count()) === 1 && await page.evaluate(() => store.get('sr.tours', []).length === 3));
    await page.click('#tabs [data-t="profile"]'); check('Profil: nur eigene Sportarten, Karte der anderen App', (await page.locator('#pProfile .lvl').count()) === 1 && (await page.textContent('#pProfile')).includes('GipfelRoute')); await page.locator('#oGo').scrollIntoViewIfNeeded(); await shot(page, 'profil-ski');
    // beide Apps gleichzeitig offen
    const p2 = await ctx.newPage(); await p2.goto(tour); await ready(p2);
    await p2.evaluate(() => { profile.levels.trail = 4; saveProfile(); }); await page.waitForFunction(() => profile.levels.trail === 4, null, { timeout: 5000 });
    await page.evaluate(() => { profile.name = 'Neu'; saveProfile(); });
    check('Gleichzeitig offen: keine App überschreibt die andere', await p2.waitForFunction(() => { const p = store.get('sr.profile'); return p.levels.trail === 4 && p.name === 'Neu' && profile.name === 'Neu'; }, null, { timeout: 5000 }).then(() => true, () => false));
    await ctx.close();
  }
  { // Wandern gehörte bis Dezember 2026 zu SkiRoute
    const { page, ctx } = await open(base, { 'sr.profile': { onboarded: true, area: 'wandern', levels: { wandern: 3 }, apps: { ski: { on: true, area: 'wandern' } } }, 'sr.tours': [mk('w1', 'wandern')] });
    await ready(page); check('Wanderer: Hinweis auf den Umzug', (await page.textContent('#dlgBody')).includes('GipfelRoute') && await page.evaluate(() => area === 'ski')); await shot(page, 'umzug'); await page.click('#sStay');
    await page.reload(); await ready(page); check('Umzugshinweis kommt nur einmal', await page.evaluate(() => $('dlg').hidden));
    await page.click('#tabs [data-t="log"]'); await page.click('#pLog details summary'); await shot(page, 'logbuch-ski'); await page.click('#pLog details [data-t]'); check('Alte Wanderung lässt sich in SkiRoute weiter öffnen', (await page.textContent('#dlgBody')).includes('Test wandern')); await page.click('#dClose');
    await page.evaluate(() => { profile.walkSeen = false; saveProfile(); }); await page.reload(); await Promise.all([page.waitForURL(tour), page.click('#sGo')]); await ready(page);
    check('In GipfelRoute gleich beim Wandern, Können bleibt', await page.evaluate(() => $('dlg').hidden && area === 'wandern' && levelOf() === 3 && lastList.every((r) => r.kind === 'w')));
    await page.click('#tabs [data-t="log"]'); check('Wanderung steht dort im Logbuch', (await page.locator('#pLog .list').first().locator('[data-t]').count()) === 1); await ctx.close();
  }
  { // Abgebrochene Aufnahmen kommen sich nicht in die Quere
    const pts = [[10.3, 46.98], [10.31, 46.99]].map((c, i) => ({ c, t: Date.now() - 6e4 + i * 3e4, a: 1500 }));
    const draft = { area: 'ski', t0: pts[0].t, pts, dist: 900, up: 0, down: 0 };
    const { page, ctx } = await open(tour, { 'sr.profile': done, 'sr.rec': draft }); await ready(page); await page.waitForTimeout(300);
    check('Aufnahme aus SkiRoute bleibt in SkiRoute', await page.evaluate(() => $('dlg').hidden && !!store.get('sr.rec')));
    await page.evaluate(() => { profile.name = 'x'; clearDraft(); }); await page.goto(base); check('und wird dort angeboten', !!(await page.waitForSelector('#dResume', { timeout: 60000 })));
    await ctx.close();
  }
  { // Links: alte Links zeigen alle auf /skiroute/
    const { page, ctx } = await open(base, { 'sr.profile': done }); await ready(page);
    const id = await page.evaluate(async () => { const r = [...ROUTES.values()].find((x) => x.kind === 's' && x.name); return { hash: '#s=' + packLink(['t', 'skitour', r.id, r.ll[0][0], r.ll[0][1]]), id: r.id }; });
    const p2 = await ctx.newPage(); await p2.goto(base + id.hash); await p2.waitForURL(tour); await p2.waitForFunction((x) => typeof selected !== 'undefined' && selected?.id === x, id.id, { timeout: 60000 });
    check('Alter Skitour-Link öffnet dieselbe Tour in GipfelRoute', true);
    check('Neue Links zeigen auf die richtige App', await p2.evaluate(() => routeLink(selected).startsWith('https://k6wbzbd8rg-commits.github.io/skiroute/touren/#s=')) && await page.evaluate(() => linkUrl(['x']).startsWith('https://k6wbzbd8rg-commits.github.io/skiroute/#s=')));
    const p3 = await ctx.newPage(); await p3.goto(base); await ready(p3);
    const walk = await p3.evaluate(() => { const r = [...ROUTES.values()].find((x) => x.kind === 'w' && x.ll.length > 20); const pack = (a) => '#s=' + packLink(['w', a, 'Test', ...r.ll[0], {}, '', 500, 2, 0]) + '.' + packNums(packLine(r.ll, r.alts)); return { trail: pack('trail'), wandern: pack('wandern') }; }).catch(() => null);
    if (walk) for (const [a, url] of [['trail', tour], ['wandern', tour]]) {
      const p = await ctx.newPage(); await p.goto(base + walk[a]); await p.waitForURL(url); await p.waitForFunction((x) => typeof selected !== 'undefined' && selected?.plan === 'walk' && area === x, a, { timeout: 60000 }); check(`Runde (${a}) landet in der richtigen App`, true); await p.close();
    } else check('Wanderung zum Testen gefunden', false);
    const p4 = await ctx.newPage(); await p4.goto(tour + walk.trail.replace('#s=', '#s=kaputt')); await p4.waitForSelector('#toast:not([hidden])'); check('Kaputter Link: Meldung statt Schleife', p4.url() === tour);
    await ctx.close();
  }
  check('Alle Dateien gefunden', !missing.filter((p) => !p.endsWith('favicon.ico')).length, missing.join(' '));
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
