/* Offene und geschlossene Pisten auf Karte, Liste und Karte des Skigebiets: node tests/offen.cjs
   Rechnet mit nachgestellten Meldungen. Ohne Meldung oder mit alter Meldung darf nichts als offen erscheinen. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const Status = require('../status.js');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };

/* Ab wann eine Meldung nicht mehr zählt (Dezember: Alpenzeit = UTC+1) */
const at = (s) => Date.parse(s + '+01:00');
check('Heute früh gilt', Status.current('2026-12-25T08:20:00+01:00', at('2026-12-25T15:00')));
check('Gestern gilt vor 10 Uhr', Status.current('2026-12-24T13:40:00+01:00', at('2026-12-25T09:30')));
check('Gestern gilt ab 10 Uhr nicht mehr', !Status.current('2026-12-24T13:40:00+01:00', at('2026-12-25T10:05')));
check('Ohne Zeit gilt nichts', !Status.current(undefined) && !Status.current(null));
/* Eine Piste aus zwei Nummern, eine davon zu */
const L = { id: 'l', name: 'Testbahn', type: 'gondola', ll: [[10, 47], [10.01, 47]] }, P = (ref) => ({ id: 'p' + ref, ref, name: '', osm: 'easy', ll: [[10, 47], [10.005, 47], [10.01, 47]] });
const m = Status.match([{ lifts: [{ name: 'Testbahn', status: 'open' }], slopes: [{ ref: '1', name: '', difficulty: 'easy', status: 'open' }, { ref: '2', name: '', difficulty: 'easy', status: 'closed' }, { ref: '3', name: '', difficulty: 'easy', status: 'unknown' }] }], [P('1'), P('2'), P('1;2'), P('3'), P('1;3'), P('1;9')], [L]);
check('Offen, geschlossen, teils zu, unbekannt', m.run.get('p1') === 'open' && m.run.get('p2') === 'closed' && !m.run.has('p1;2') && !m.run.has('p3') && !m.run.has('p1;3') && !m.run.has('p1;9'));

/* Schreibweisen aus echten Meldungen: Nummer im Namen, führende Null, Kürzel und Klammern beim Lift */
const Q = (id, ref, name) => ({ id, ref, name, osm: 'easy', ll: [[10, 47], [10.005, 47], [10.01, 47]] });
const w = Status.match([{ lifts: [{ name: 'R • Testbahn', status: 'open' }], slopes: [{ ref: null, name: '50 • Blatten', difficulty: 'easy', status: 'closed' }, { ref: '01', name: '01', difficulty: 'easy', status: 'open' }, { ref: null, name: '18 Zell am Ziller', difficulty: 'easy', status: 'open' }] }], [Q('a', '50', 'Blatten'), Q('b', '1', null), Q('c', null, '18 Sportabfahrt'), Q('d', null, 'Unbenannt')], [L]);
check('Schreibweisen zugeordnet', w.run.get('a') === 'closed' && w.run.get('b') === 'open' && w.run.get('c') === 'open' && !w.run.has('d') && w.lift.get('l') === 'open');

const server = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(), errors = [];
  /* mock: {age: Stunden, detail: einzelne Pisten ja/nein, flip: diese Pistennummer wechselt} oder null = kein Netz */
  async function open(mock, before) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const time = new Date(Date.now() - (mock?.age || 0) * 3600000).toISOString(), head = { 'access-control-allow-origin': '*' };
    if (mock) await ctx.route('https://liftradar.eu/json/**', (r) => r.fulfill({ headers: head, json: r.request().url().endsWith('index.json')
      ? { resorts: [{ id: 'soelden', name: 'Sölden', checked_at: time, location: { lat: 46.95, lon: 10.98 }, snow: { fresh_cm: mock.snow ?? 45 }, lifts: { open: 9, total: 31 }, slopes: { open: 18, total: 58 }, avalanche: { danger_level: 4 }, source_details: { conditions: [{ url: 'https://www.intermaps.com/', attribution_required: true }] }, details: 'json/at/soelden.details.json' }] }
      : { fetched_at: time, updated_at: time, lifts: mock.detail ? mock.lifts : null, slopes: mock.detail ? mock.slopes : null } }));
    await ctx.addInitScript((before) => {
      localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c: [10.985, 46.965], z: 12 }));
      if (before && !localStorage.getItem('sr.open')) localStorage.setItem('sr.open', JSON.stringify(before));
    }, before || null);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => mapReady && PLACES && lastList.length > 0 && openNow && !openBusy, null, { timeout: 60000 }); await page.waitForTimeout(400);
    return { ctx, page };
  }
  const drawn = (page) => page.evaluate(() => { const n = { open: 0, closed: 0, unknown: 0, none: 0 }; for (const r of lastList) n[openSt('run', r.id) || 'none']++; return n; });

  const a = await open(null);
  check('Kein Netz: Hinweis „unbekannt“', (await a.page.textContent('#sheetBody')).includes('ist unbekannt'));
  check('Kein Netz: nichts als offen', (await drawn(a.page)).open === 0 && !(await a.page.textContent('#sheetBody')).includes('als offen gemeldet'));
  const real = await a.page.evaluate(() => ({ lifts: [...LIFTS.values()].filter((l) => l.name && Math.abs(l.ll[0][0] - 10.985) < 0.1 && Math.abs(l.ll[0][1] - 46.95) < 0.1).map((l) => l.name), refs: [...new Set(lastList.map((r) => r.ref).filter((x) => /^\d+$/.test(x || '')))] }));
  await a.ctx.close();
  check('Pisten mit Nummer vorhanden', real.refs.length > 6, real.refs.length);

  const lifts = real.lifts.map((name, i) => ({ id: 'L' + i, ref: null, name, status: 'open' })), shutRefs = real.refs.slice(0, 3);
  const slopes = real.refs.slice(0, -1).map((ref) => ({ id: 'R' + ref, ref, name: 'Piste Nr. ' + ref, difficulty: '', status: shutRefs.includes(ref) ? 'closed' : 'open' }));
  const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10), nowOpen = slopes.find((x) => x.status === 'open');
  const before = { soelden: { now: { day, open: ['R' + shutRefs[0]], shut: [nowOpen.id] }, prev: null } };
  const b = await open({ detail: true, lifts, slopes }, before), n = await drawn(b.page), text = await b.page.textContent('#sheetBody');
  check('Offene und geschlossene Pisten auf der Karte', n.open > 0 && n.closed > 0 && n.unknown > 0 && n.none === 0, JSON.stringify(n));
  check('Pisten gezählt', text.includes(`${slopes.length - 3} von ${slopes.length} Pisten offen`));
  check('Neu geöffnet und neu geschlossen', new RegExp(`Neu geöffnet seit[^:]*: ${nowOpen.name}`).test(text) && new RegExp(`Neu geschlossen seit[^:]*: Piste Nr. ${shutRefs[0]}`).test(text));
  check('Hinweis bei viel Neuschnee', text.includes('45 cm Neuschnee') && text.includes('Lawinenstufe 4') && text.includes('gemeldet wird er nicht'));
  check('Geschlossene Pisten beim Namen', text.includes('Geschlossene Pisten anzeigen (3)') && shutRefs.every((x) => text.includes('Piste Nr. ' + x)));
  check('Quelle genannt', (await b.page.locator('#sheetBody a[href="https://www.intermaps.com/"]').count()) > 0);
  if (process.env.SHOTS) { await b.page.evaluate(() => setSheet(2)); await b.page.waitForTimeout(500); await b.page.screenshot({ path: process.env.SHOTS + '/offen-liste.png' }); await b.page.evaluate(() => setSheet(0)); await b.page.waitForTimeout(500); await b.page.screenshot({ path: process.env.SHOTS + '/offen-karte.png' }); await b.page.evaluate(() => setSheet(1)); }
  const see = (st) => b.page.evaluate((st) => { openRoute(lastList.find((r) => openSt('run', r.id) === st).id); return $('sheetBody').textContent; }, st);
  check('Geschlossene Piste warnt', (await see('closed')).includes('als geschlossen gemeldet'));
  if (process.env.SHOTS) { await b.page.waitForTimeout(1200); await b.page.screenshot({ path: process.env.SHOTS + '/offen-zu.png' }); }
  check('Piste ohne Meldung bleibt unbekannt', (await see('unknown')).includes('ist unbekannt'));
  check('Offene Piste mit Uhrzeit', /als offen gemeldet\.? Stand:/.test(await see('open')));
  await b.ctx.close();

  const c = await open({ detail: false }), tc = await c.page.textContent('#sheetBody');
  check('Nur Summen: keine einzelne Piste als offen', tc.includes('18 von 58 Pisten offen') && tc.includes('Welche Pisten das sind') && (await drawn(c.page)).open === 0);
  await c.ctx.close();
  const d = await open({ detail: true, lifts, slopes, age: 40 }), td = await d.page.textContent('#sheetBody');
  check('Alte Meldung zählt nicht', td.includes('ist unbekannt') && (await drawn(d.page)).open === 0 && !/\d+ von \d+ Pisten/.test(td));
  await d.ctx.close();
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
