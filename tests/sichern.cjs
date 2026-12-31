/* Prüft Sichern und Laden der Daten und den Umzugshinweis: node tests/sichern.cjs (Bilder mit SHOTS=ordner) */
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
const tour = (id, name, area = 'ski') => ({ id, name, area, date: 1766000000000 + id.length, dur: 3600000, dist: 9000, up: 100, runVert: 900, runs: 3, vmax: 12, pts: [[12.1, 47.1, 1000, 1], [12.11, 47.11, 1100, 2]] });

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const phone = async () => { const c = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' }); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  const put = (p, o) => p.evaluate((x) => { for (const [k, v] of Object.entries(x)) localStorage.setItem(k, JSON.stringify(v)); }, o);
  const prof = { onboarded: true, area: 'ski', name: 'Test', apps: { ski: { on: true }, tour: { on: true } } };

  const a = await phone(); await a.goto(base);
  await put(a, { 'sr.profile': prof, 'sr.tours': [tour('eins', 'Alt "1"'), tour('drei3', 'Tour <img src=x onerror=boom()>', 'skitour')], 'sr.friends': [{ id: 'f1', n: 'Mia' }], 'sr.session': { rt: 'geheim' }, 'sr.rec': { a: 1 }, 'sr.theme': 'dark' });
  const text = await a.evaluate(() => JSON.stringify(backupData()));
  check('Datei enthält Touren beider Apps, Profil und Freunde', ['eins', 'drei3', 'Mia', 'Test'].every((x) => text.includes(x)));
  check('Anmeldung und laufende Aufnahme bleiben draußen', !text.includes('geheim') && !text.includes('sr.rec'));
  await put(a, { 'sr.rec': null }); await a.reload(); await a.evaluate(() => { closeDialog(); showTab('profile'); });
  await a.evaluate(() => { navigator.canShare = undefined; }); const [dl] = await Promise.all([a.waitForEvent('download'), a.click('#bakSave')]);
  check('Sichern im Profil gibt eine Datei', /^SkiRoute-\d{4}-\d\d-\d\d\.txt$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await a.locator('#bakSave').scrollIntoViewIfNeeded(); await shot(a, 'profil');

  const b = await phone(); await b.goto(base + 'touren/#laden'); await b.waitForSelector('#bakFile', { state: 'attached' }); await shot(b, 'laden');
  const file = (t) => ({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from(t) });
  await b.setInputFiles('#bakFile', file('kaputt')); await b.waitForSelector('#bakErr:not([hidden])'); check('Falsche Datei wird abgelehnt', true);
  await put(b, { 'sr.tours': [tour('eins', 'Neuer Name'), tour('zwei', 'Neu')] });
  await b.setInputFiles('#bakFile', file(text)); await b.waitForSelector('#bakGo'); await shot(b, 'geladen');
  check('Meldet die Zahl der neuen Touren', /: 1$/.test(await b.textContent('#dlgBody p')), await b.textContent('#dlgBody p'));
  await b.click('#bakGo'); await b.waitForLoadState('load'); await b.waitForFunction(() => typeof readTours === 'function' && location.hash === '');
  const r = await b.evaluate(() => ({ t: readTours().map((x) => x.id + ':' + x.name), n: profile.name, f: friends().length, th: document.documentElement.dataset.theme, open: !$('dlg').hidden }));
  check('Touren ergänzt, vorhandene unverändert', r.t.length === 3 && r.t.includes('eins:Neuer Name') && r.t.some((x) => x.startsWith('zwei')), r.t.join(', '));
  check('Kein HTML aus der Datei', !r.t.join().includes('<'));
  check('Profil, Freunde und Tag/Nacht übernommen', r.n === 'Test' && r.f === 1 && r.th === 'dark' && !r.open, JSON.stringify([r.n, r.f, r.th, r.open]));

  const h = await b.evaluate(() => [isOldHome('a.github.io', 'https://a.github.io/x/'), isOldHome('a.github.io', 'https://x.workers.dev/'), isOldHome('x.workers.dev', 'https://x.workers.dev/'), isOldHome('127.0.0.1', 'https://x.workers.dev/')]);
  check('Umzugshinweis nur an der alten Adresse', JSON.stringify(h) === '[false,true,false,false]', String(h));
  await b.evaluate(() => movedNotice()); check('Umzugshinweis führt zum Laden', (await b.getAttribute('#movGo', 'href')).endsWith('/touren/#laden')); await shot(b, 'umzug');
  const old = 'https://k6wbzbd8rg-commits.github.io/skiroute/', o = await phone(); // alte Adresse nachgestellt
  await o.context().route(old + '**', (r) => { const f = path.join(ROOT, new URL(r.request().url()).pathname.replace('/skiroute/', '/').replace(/\/$/, '/index.html')); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404 }); });
  await o.goto(old); await put(o, { 'sr.profile': prof }); await o.reload(); await o.waitForSelector('#movGo'); await shot(o, 'alte-adresse');
  check('Alte Adresse zeigt beim Start den Umzugshinweis', !(await o.getAttribute('#movGo', 'href')).includes('github.io'), await o.getAttribute('#movGo', 'href'));
  check('Links von der alten Adresse zeigen auf die neue', await o.evaluate(() => shareBase() === PUBLIC_ROOT));
  check('Alle Texte in acht Sprachen', await b.evaluate(() => Object.entries(I18N).filter(([k]) => /^(bak|mov)/.test(k)).every(([, v]) => v.length === 8 && v.every(Boolean))));
  check('Keine Fehler in den Skripten', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
