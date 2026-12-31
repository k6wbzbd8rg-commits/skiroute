/* Prüft das Laden eigener Routen aus GPX-Dateien: node tests/gpx.cjs (Bilder mit SHOTS=ordner)
   Braucht Playwright mit Chromium. Fremde Server werden blockiert. */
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
const pt = (tag, [lon, lat, e]) => `<${tag} lat="${lat}" lon="${lon}">${e === undefined ? '' : `<ele>${e}</ele>`}</${tag}>`;
const gpx = (body) => `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;
const trk = (name, pts) => `<trk>${name ? `<name>${name}</name>` : ''}<trkseg>${pts.map((p) => pt('trkpt', p)).join('')}</trkseg></trk>`;
const up = Array.from({ length: 400 }, (_, i) => [12.1 + i * 0.0001, 47.1 + i * 0.00002, 1500 + i * 2]); // rund 3 km, 800 Höhenmeter
const buf = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await ctx.addInitScript(() => { if (!localStorage.getItem('sr.profile')) localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } })); });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  const shot = (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  await page.goto(base + 'touren/'); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 });
  await page.evaluate(() => { closeDialog(); selected = null; renderSheet(); });
  const load = async (name, text) => { await page.evaluate(() => gpxDialog()); await page.setInputFiles('#gpxFile', buf(name, text)); await page.waitForFunction(() => $('dlg').hidden || !$('gpxErr').hidden); return page.evaluate(() => ($('dlg').hidden ? { name: selected.name, kind: selected.kind, gain: selected.gain, len: selected.len, noAlt: !!selected.noAlt, noGrade: !!selected.noGrade, first: selected.alts[0], n: selected.ll.length, text: $('sheetBody').textContent } : { err: $('gpxErr').textContent })); };

  await page.click('#gpxOpen'); await shot('gpx-dialog'); await page.click('#dClose');
  let r = await load('tour.gpx', gpx(trk('Meine <![CDATA[<b>Tour</b>]]>', up)));
  check('Track geladen, Name nur als Text', r.name === 'Meine <b>Tour</b>' && !(await page.$('#sheetBody h2 b')), r.name);
  check('Skitour mit Länge und Höhenmetern', r.kind === 's' && Math.abs(r.gain - 798) < 10 && r.len > 2900 && r.len < 3300, `${r.gain} m, ${r.len} m`);
  check('Lawinenlage wird geprüft', !!(await page.$('#lawRoute, #outBox')));
  check('Kein Teilen-Link und keine OpenStreetMap-Angabe', !(await page.$('#dShare')) && !/OpenStreetMap/.test(r.text)); await shot('gpx-tour');
  const safe = await page.evaluate(() => { const l = lawAt; lawAt = () => ({ lv: 3, regions: 1 }); selected.terr = 35; const s = [lawAdvice(lawAt(), selected), terrOpen({ ...selected, terr: undefined })]; lawAt = l; return s; }).catch((e) => e.message);
  check('Bei Stufe 3 und steilem Gelände wird abgeraten', safe[0] === 'stop', String(safe));

  r = await load('abfahrt.gpx', gpx(trk('Abfahrt', [...up].reverse()))); check('Nur Abfahrt aufgezeichnet: bergauf gezeigt', r.first === 1500 && r.gain > 700);
  r = await load('Tal_zu_Tal.gpx', gpx(trk('', [...up, ...[...up].reverse().map(([a, b, c]) => [a + 0.04, b + 0.01, c - 100])]))); check('Überschreitung bleibt in ihrer Richtung, Name aus der Datei', r.first === 1500 && r.name === 'Tal zu Tal', r.name);
  r = await load('wenig.gpx', gpx(`<rte><name>Grob</name>${[up[0], [12.13, 47.12, 2300], [12.15, 47.13, 2600]].map((p) => pt('rtept', p)).join('')}</rte>`)); check('Route mit großen Lücken: Hinweis, keine Einschätzung', r.noGrade && /über 500 m/.test(r.text)); await shot('gpx-luecken');
  r = await load('ohne.gpx', gpx(trk('Ohne Höhe', up.map((p) => p.slice(0, 2))))); check('Ohne Höhen: sagt es', r.noAlt && !/NaN|Infinity/.test(r.text));
  r = await load('zwei.gpx', gpx(trk('Kurz', up.slice(0, 50)) + trk('Lang', up))); check('Mehrere Strecken: die längste, mit Hinweis', r.name === 'Lang' && /2 Strecken/.test(r.text));
  r = await load('bild.jpg', 'kein xml'); check('Falsche Datei: verständlicher Hinweis', /keine Strecke/.test(r.err || '')); await shot('gpx-fehler');
  r = await load('fern.gpx', gpx(trk('Fern', [[-120, 40, 5], [-120.1, 40, 5]]))); check('Außerhalb der Alpen: abgelehnt', /Alpen/.test(r.err || ''));
  r = await load('leer.gpx', gpx('<trk><trkseg><trkpt><ele>1</ele></trkpt><trkpt/></trkseg></trk>')); check('Punkte ohne Koordinaten: abgelehnt', !!r.err);

  await page.reload(); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 }); await page.evaluate(() => closeDialog());
  await page.click('#gpxOpen'); check('Nach dem Neustart noch da', (await page.$$('[data-gx]')).length === 6, (await page.$$('[data-gx]')).length); await shot('gpx-liste');
  await page.click('[data-gx] >> nth=-1'); await page.waitForSelector('#gpxDel');
  await page.click('#dNav'); check('Als Route zum Aufnehmen übernommen', await page.evaluate(() => navRoute?.file && /Tour/.test($('sheetBody').textContent)));
  await page.evaluate(() => showTab('map')); await page.evaluate(() => openGpx(gpxList()[0].id)); await page.click('#gpxDel'); check('Löschen fragt nach', (await page.evaluate(() => gpxList().length)) === 6); await page.click('#gpxDel');
  check('Gelöscht', (await page.evaluate(() => gpxList().length)) === 5 && !(await page.$('#gpxDel')));

  /* Fußwege und Pisten in der anderen App */
  await page.goto(base); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 }); await page.evaluate(() => { closeDialog(); renderSheet(); });
  r = await load('piste.gpx', gpx(trk('Skitag', [...up, ...[...up].reverse()]))); check('Skitag: keine Farbe, Hinweis auf Lifte', r.kind === 'p' && /Liftfahrten/.test(r.text) && (await page.evaluate(() => fitOf(selected) === null)));
  check('Keine Fehler auf der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
