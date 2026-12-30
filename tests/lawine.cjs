/* Lawinenlage, Warnungen und Meldungen in Handygröße: node tests/lawine.cjs
   Der amtliche Bericht wird hier nachgestellt, damit jede Stufe und jeder Ausfall geprüft werden kann. */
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
const IDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lawine-regionen-1.json'))).regions.map((r) => r.i);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const shot = async (page, n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  /* feed: Tag → Stufe (Zahl), 0 = Region ohne Angabe, null = Bericht fehlt */
  async function open({ feed = {}, time = '2026-12-23T09:00:00+01:00', area = 'skitour', hash = '', init = {} }) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', permissions: ['geolocation'], geolocation: { longitude: 10.3, latitude: 46.98, accuracy: 5 } });
    const state = { feed, asked: [] };
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => {
      const m = /eaws_bulletins\/([\d-]+)\/\1\.ratings\.json/.exec(r.request().url()); if (!m) return r.abort();
      state.asked.push(m[1]); const v = state.feed[m[1]]; if (v == null) return r.fulfill({ status: 404, body: '' });
      const o = {}; for (const i of IDS) { o[i] = v; o[i + ':high'] = v; o[i + ':low'] = Math.max(0, v - 1); o[i + ':am'] = v; o[i + ':pm'] = v; }
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ maxDangerRatings: o }) });
    });
    await ctx.addInitScript(([area, init]) => { navigator.geolocation.watchPosition = () => 1; if (localStorage.getItem('sr.profile')) return;
      localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area, apps: { ski: { on: true }, tour: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c: [10.3, 46.98], z: 11 }));
      for (const [k, v] of Object.entries(init)) localStorage.setItem(k, JSON.stringify(v)); }, [area, init]);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(time) });
    await page.goto(base + (['ski', 'wandern'].includes(area) ? '' : 'touren/') + hash);
    await page.waitForFunction((link) => mapReady && PLACES && (link || lastList.length > 0), !!hash, { timeout: 60000 }); // ein Link springt an seine Stelle, dort muss keine Tour liegen
    await page.waitForFunction(() => !lawBusy && lawRegions);
    return { page, state, ctx };
  }
  const D = '2026-12-23', N = '2026-12-24';
  const card = (page, sel = '#sheetBody .law') => page.evaluate((s) => { const e = document.querySelector(s); return e ? { cls: e.className, txt: e.innerText } : null; }, sel);
  const openTour = (page, steep) => page.evaluate((s) => { const r = [...ROUTES.values()].filter((x) => x.kind === 's' && lastList.includes(x)).find((x) => x.steep < 30); if (!r) return null; if (s) r.steep = 33; openRoute(r.id); return r.steep; }, steep);

  const jobs = []; // laufen zu dritt nebeneinander
  for (const [lv, cls] of [[1, 'info'], [2, 'info'], [3, 'warn'], [4, 'stop'], [5, 'stop']]) jobs.push(async () => {
    const { page, ctx } = await open({ feed: { [D]: lv } });
    const c = await card(page); check(`Stufe ${lv}: Karte in der Liste`, c?.cls === 'law ' + cls && c.txt.includes(`${lv} von 5`), c?.cls);
    check(`Stufe ${lv}: nie als sicher bezeichnet`, !/ungefährlich|unbedenklich/i.test(c.txt));
    if (lv === 3) {
      const a = await openTour(page, false), flat = await card(page); check('Stufe 3, flache Tour: warnen', a !== null && flat.cls === 'law warn', a + '°');
      const b = await openTour(page, true), st = await card(page); check('Stufe 3, steile Tour: abraten', b !== null && st.cls === 'law stop', b + '°');
      await page.evaluate(() => setSheet(2)); await page.clock.runFor(1000); await shot(page, 'stufe3');
    }
    if (lv === 4) {
      await openTour(page, false); await page.evaluate(() => setSheet(2)); await page.clock.runFor(1000); await shot(page, 'stufe4');
      const pdf = await page.evaluate(async () => { const seen = [], f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { seen.push(s); return f.call(this, s, ...a); }; const old = window.saveFile; window.saveFile = async () => {}; try { await planPdf(selected); } finally { CanvasRenderingContext2D.prototype.fillText = f; window.saveFile = old; } return seen.join(' '); });
      check('PDF einer Skitour nennt Stufe und Abraten', pdf.includes('4 von 5') && pdf.includes('rät von einer Tour ab'));
      await page.click('#dNav'); await page.click('#rStart'); await page.waitForSelector('#lawBack'); await shot(page, 'start4');
      check('Stufe 4: Start fragt nach', await page.evaluate(() => !rec)); await page.click('#lawBack'); check('Nicht starten hält an', await page.evaluate(() => !rec && $('dlg').hidden));
      await page.click('#rStart'); await page.click('#lawGo'); check('Bewusst trotzdem starten geht', await page.waitForFunction(() => rec).then(() => true));
    }
    if (lv === 2) { await openTour(page, false); await page.click('#dNav'); await page.click('#rStart'); await page.waitForFunction(() => rec); check('Stufe 2: Start ohne Nachfrage', true); }
    await ctx.close();
  });
  jobs.push(async () => { // Kein Bericht
    const { page, ctx } = await open({}); const c = await card(page);
    check('Ohne Bericht: Warnung statt Entwarnung', c?.cls === 'law none' && c.txt.includes('nicht, dass es sicher'), c?.cls);
    await openTour(page, false); await page.click('#dNav'); await page.click('#rStart'); check('Ohne Bericht: Start fragt nach', !!(await page.waitForSelector('#lawGo', { timeout: 8000 }).catch(() => null))); await shot(page, 'ohne');
    await ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: 0 } }); check('Region ohne Angabe gilt als unbekannt', (await card(page))?.cls === 'law none'); await ctx.close(); });
  jobs.push(async () => { // Bericht von gestern darf nicht mehr zählen
    const { page, ctx } = await open({ init: { 'sr.law': { '2026-12-22': { at: Date.parse('2026-12-22T10:00:00Z'), r: Object.fromEntries(IDS.map((i) => [i, [1, 1, 1, 1, 1]])) } } } });
    check('Bericht von gestern zählt nicht', (await card(page))?.cls === 'law none'); await ctx.close();
  });
  jobs.push(async () => { // Bericht von heute früh, jetzt kein Netz
    const { page, ctx } = await open({ time: D + 'T15:00:00+01:00', init: { 'sr.law': { [D]: { at: Date.parse(D + 'T06:00:00Z'), r: Object.fromEntries(IDS.map((i) => [i, [2, 2, 2, 2, 2]])) } } } });
    check('Alter Abruf wird genannt', (await card(page)).txt.includes('nicht aktualisiert')); await ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ time: D + 'T18:00:00+01:00', feed: { [D]: 2, [N]: 4 } }); const c = await card(page); check('Abends zählt auch morgen', c.cls === 'law stop' && c.txt.includes('morgen Stufe 4'), c.cls); await ctx.close(); });
  jobs.push(async () => { const { page, ctx } = await open({ time: D + 'T18:00:00+01:00', feed: { [D]: 2 } }); check('Abends ohne Bericht für morgen', (await card(page)).txt.includes('morgen fehlt')); await ctx.close(); });
  for (const [area, lv, want] of [['wandern', 2, null], ['wandern', 3, 'law warn'], ['ski', 4, null]]) jobs.push(async () => { const { page, ctx } = await open({ area, feed: { [D]: lv } }); check(`${area} bei Stufe ${lv}`, ((await card(page))?.cls || null) === want); await ctx.close(); });

  jobs.push(async () => { // Stufe steigt, während die App läuft
    const { page, state, ctx } = await open({ feed: { [D]: 2 }, init: { 'sr.lawWatch': { name: 'Ischgl', c: [10.3, 46.98] } } });
    check('Stufe 2: keine Warnmeldung', await page.evaluate(() => !$('alarm'))); state.feed[D] = 4;
    await page.clock.runFor(36 * 60000); await page.waitForFunction(() => /4 von 5/.test($('alarm')?.textContent), null, { timeout: 10000 }).then(() => check('Anstieg auf 4 wird gemeldet', true), () => check('Anstieg auf 4 wird gemeldet', false));
    check('Warnung bleibt stehen, bis sie bestätigt ist', await page.evaluate(() => !!$('alarm'))); await page.click('#alarmOk'); check('Bestätigen schließt sie', await page.evaluate(() => !$('alarm')));
    await page.click('#tabs [data-t="safe"]'); await page.clock.runFor(16000); await shot(page, 'sicherheit');
    await ctx.close();
  });
  jobs.push(async () => { // Meldung machen, teilen, beim Empfänger ankommen
    const { page, ctx } = await open({ feed: { [D]: 2 } });
    await page.click('#tabs [data-t="safe"]'); await page.click('#sHz'); await page.waitForSelector('#hzText'); await shot(page, 'melden');
    await page.click('[data-k="whumpf"]'); await page.fill('#hzText', 'Nordhang <b>100 %</b>, viele'); 
    await page.click('#hzSave'); check('Meldung gespeichert', await page.evaluate(() => hazards().length === 1 && hazards()[0].k === 'whumpf'));
    await shot(page, 'gemeldet');
    const url = await page.evaluate(async () => { let u; navigator.share = async (d) => { u = d.url; }; await shareHazard(hazards()[0]); return u; });
    await ctx.close();
    const b = await open({ feed: { [D]: 2 }, hash: url.slice(url.indexOf('#')) }); await b.page.waitForSelector('#hzShare');
    const txt = await b.page.evaluate(() => $('dlgBody').innerText); check('Geteilte Meldung kommt an', txt.includes('Wumm') && txt.includes('<b>100 %</b>') && await b.page.evaluate(() => hazards()[0].from === 1));
    check('Kaputter Link wird abgelehnt', await b.page.evaluate(() => [parseHazard('#m=boese,10,47,1766480000000'), parseHazard('#m=whumpf,99,47,1766480000000')].every((x) => x === null)));
    await b.ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: 2 } }); // Zuordnung Ort → Region
    const got = await page.evaluate(() => Object.fromEntries([['Ischgl', 10.29, 47.01], ['Davos', 9.84, 46.8], ['Garmisch', 11.1, 47.44], ['Chamonix', 6.87, 45.92], ['Kranjska Gora', 13.78, 46.45], ['Malbun', 9.61, 47.1], ['Hohe Salve', 12.2, 47.47], ['Sellajoch', 11.76, 46.51]].map(([n, x, y]) => [n, lawRegionsAt([x, y]).filter((r) => r.inside).map((r) => r.r.i).join('+')])));
    check('Orte liegen in der richtigen Region', /^AT-07/.test(got.Ischgl) && /^CH/.test(got.Davos) && /^DE-BY/.test(got.Garmisch) && /^FR/.test(got.Chamonix) && /^SI/.test(got['Kranjska Gora']) && /^AT-07/.test(got['Hohe Salve']) && /^IT-/.test(got.Sellajoch), JSON.stringify(got));
    await ctx.close(); });
  /* Funde der 20 Tester vom 26.12.2026 */
  jobs.push(async () => { // Trail ohne Bericht: nicht schweigen; andere Sportart darf die Skitour nicht mitnehmen
    const { page, ctx } = await open({ area: 'trail' });
    const id = await page.evaluate(() => { const r = lastList.find((x) => x.top > 1500); openRoute(r.id); return r.id; }); check('Trail ohne Bericht: Lage unbekannt', (await card(page, '#lawRoute .law'))?.cls === 'law none', id);
    check('Trail ohne Bericht: Start fragt nach', await page.evaluate(async () => { const p = lawGate(selected); for (let i = 0; i < 50 && $('dlg').hidden; i++) await new Promise((r) => setTimeout(r, 20)); const ok = !!$('lawGo'); $('lawBack')?.click(); return ok && !(await p); }).catch((e) => e.message) === true);
    await ctx.close();
  });
  jobs.push(async () => {
    const { page, ctx } = await open({ feed: { [D]: 3 } });
    const r = await page.evaluate(() => { const x = lastList.find((y) => y.kind === 's'); navRoute = selected = x; setArea('trail'); return [navRoute, selected, lawKind('trail', x)]; });
    check('Wechsel der Sportart nimmt die Skitour nicht mit', r[0] === null && r[1] === null && r[2] === 'full');
    const a = await page.evaluate(() => { const x = [...ROUTES.values()].find((y) => y.kind === 's' && y.steep < 30 && !y.piste), l = { lv: 3 }; const o = [lawAdvice(l, { ...x, terr: 0 }), lawAdvice(l, { ...x, terr: 35 })]; const p = { kind: 's', steep: 32, piste: true, mix: [0, 900, 100, 0, 0, 0] }; return [...o, lawAdvice({ lv: 4 }, p), lawAdvice({ lv: 5 }, p), lawAdvice({ lv: 4 }, { ...p, mix: [300, 700, 0, 0, 0, 0] }), lawAdvice({ lv: 1, part: true }, x)].join(); });
    check('Rat nach Gelände, Piste und Lücken', a === 'warn,stop,warn,stop,stop,none', a);
    const w = await page.evaluate(() => { store.del('sr.lawSeen'); lawNote(4, false, { reg: { i: 'A' }, all: ['A'] }); const x = !$('alarm'); lawNote(4, true, { reg: { i: 'A', n: 'A' } }); const y = !$('alarm'); lawNote(3, true, { reg: { i: 'B', n: 'B' } }); return [x, y, !!$('alarm')].join(); });
    check('Andere Region warnt trotz früherer Warnung', w === 'true,true,true', w);
    const h = await page.evaluate(() => { $('alarmOk').click(); const now = Date.now(); store.set('sr.hazards', [{ k: 'crevasse', c: [10.3, 46.98], at: now }, { k: 'cornice', c: [10.3003, 46.98], at: now + 1 }, { k: 'drift', c: [10.3, 46.9801], at: now - 5 * 864e5 }]);
      rec = { hzOn: {} }; let n = 0; const f = alarm; const go = (c) => { hazardStep(c); if ($('alarm')) { n++; go.t = $('alarm').innerText; $('alarmOk').click(); } }; for (let i = 0; i < 10; i++) go([10.3001 + i * 1e-5, 46.98]); const once = n; go([10.31, 46.98]); go([10.3, 46.98]); rec = null; return [once, n, /spalte/i.test(go.t) && /wechte/i.test(go.t), /triebschnee/i.test(go.t)].join(); });
    check('Meldungen: beide genannt, einmal je Annäherung, alte still', h === '1,2,true,false', h);
    await ctx.close();
  });
  jobs.push(async () => { // Funde aus dem SkiRoute-Test
    const { page, ctx } = await open({ area: 'ski', time: D + 'T18:00:00+01:00', feed: { [D]: 2, [N]: 4 }, init: { 'sr.lawWatch': { name: 'Ischgl', c: [10.3, 46.98] } } });
    const k = await page.evaluate(() => { const p = (o) => lawKind('ski', { kind: 'p', id: 'x', grade: 2, ...o }) || '-'; return [p({}), p({ name: 'Skiroute 56' }), p({ osm: 'freeride' }), p({ free: true }), p({ grade: 4, osm: 'expert' })].join(); });
    check('Skirouten zählen als Gelände, Pisten nicht', k === '-,full,full,full,full', k);
    check('Offen gemeldete schwere Piste ist kein Gelände', await page.evaluate(() => { const o = openNow; openNow = { at: Date.now(), live: { run: new Map([['x', 'open']]), lift: new Map() } }; const v = lawKind('ski', { kind: 'p', id: 'x', grade: 4, osm: 'expert' }); openNow = o; return v === null; }));
    const a = await page.evaluate(async () => { $('alarmOk')?.click(); store.del('sr.lawSeen'); rec = { area: 'ski', route: null, pts: [{ c: [12.2, 47.47], t: Date.now() }] }; await lawCheck(); rec = null; return $('alarm')?.innerText || ''; });
    check('Skitag: beobachtetes Gebiet warnt, abends mit „morgen“', a.includes('4 von 5') && a.includes('morgen Stufe 4'), a.slice(0, 90));
    const h = await page.evaluate(async () => { $('alarmOk')?.click(); const go = async (acc) => { closeDialog(); navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { longitude: 10.3, latitude: 46.98, accuracy: acc } }); await reportHazard(); return $('dlg').hidden ? 'nein' : $('dlgBody').querySelector('.warn') ? 'hinweis' : 'ja'; }; return [await go(8), await go(90), await go(2500)].join(); });
    check('Meldung nur mit genauem Standort', h === 'ja,hinweis,nein', h);
    check('Sicherheit zeigt den gesuchten Ort', await page.evaluate(() => { closeDialog(); me = [10.3, 46.98]; focus = { name: 'Söll', c: [12.19, 47.5] }; showTab('safe'); return $('pSafe').innerText.includes('Söll'); }));
    await ctx.close();
  });
  jobs.push(async () => { // Route für mich schlägt nichts vor, wovon die App abrät
    const { page, ctx } = await open({ feed: { [D]: 4 } });
    const r = await page.evaluate(async () => { const o = []; for (const level of [2, 3, 4]) for (const hours of [3, 5]) { const x = await makeMatch({ area: 'skitour', place: { name: 'x', c: [10.3, 46.98] }, level, hours, seed: 1 }); o.push(!x || x.none || lawAdvice(lawAt(x.ll), x)); } return o; });
    check('Stufe 4: kein Vorschlag, von dem abgeraten wird', !r.includes('stop'), r.join()); await ctx.close();
  });
  await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) await j().catch((e) => check('Ablauf', false, e.message.split('\n')[0])); }));
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
