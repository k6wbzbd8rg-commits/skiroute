/* Sperren, Schnee und Umwege beim Wandern: node tests/sperren.cjs
   Schweizer Sperren und Schneehöhe werden nachgestellt, die übrigen Daten sind die echten. */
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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const shot = async (page, n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  /* snow: Schneehöhe in m oder null (Dienst nicht erreichbar), ch: Meldungen oder null */
  async function open({ time, c, snow = 0, ch = [], tour = false }) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => {
      const u = new URL(r.request().url()), json = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
      if (u.hostname === 'api3.geo.admin.ch' && ch) return json({ results: ch });
      if (u.hostname === 'api.open-meteo.com' && snow !== null) {
        const t0 = Date.parse(time.slice(0, 10) + 'T00:00:00Z') - 3 * 864e5, time_ = [], depth = [], day = [], fall = [];
        for (let h = 0; h < 240; h++) { time_.push(new Date(t0 + h * 36e5).toISOString().slice(0, 16)); depth.push(snow); if (h % 24 === 0) { day.push(time_[h].slice(0, 10)); fall.push(snow ? 5 : 0); } }
        return json({ hourly: { time: time_, snow_depth: depth }, daily: { time: day, snowfall_sum: fall } });
      }
      return r.abort();
    });
    await ctx.addInitScript(([c, a]) => { if (localStorage.getItem('sr.profile')) return; localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: a, levels: { wandern: 3, trail: 3 }, apps: { ski: { on: true }, tour: { on: true, area: a } } })); localStorage.setItem('sr.view', JSON.stringify({ c, z: 12.5 })); }, [c, tour ? 'trail' : 'wandern']);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(time) }); await page.goto(base + (tour ? 'touren/' : ''));
    await page.waitForFunction(() => mapReady && PLACES && lastList.length > 0, null, { timeout: 60000 });
    return { page, ctx };
  }
  const tour = async (page, id) => { await page.evaluate(async (id) => { await loadChunk('long'); openRoute(id); await shutLoad(ROUTES.get(id)); shutDraw(ROUTES.get(id)); }, id); return page.evaluate(() => ({ cls: document.querySelector('#shutBox .law').className, txt: $('shutBox').innerText })); };
  /* Weg aus der Linie einer Klamm, damit die Prüfung nicht von einer bestimmten Route abhängt */
  const along = (page, id, lead) => page.evaluate(([id, lead]) => {
    const g = SHUT.get('g:' + id), ll = g.lines.slice().sort((a, b) => b.length - a.length)[0].slice(), a = ll[0];
    if (lead) ll.unshift([a[0], a[1] + lead / 110540]);
    const r = { id: 'test', kind: 'w', name: 'Test', ll, alts: ll.map(() => 900), extra: [], loop: false, osm: null, gain: 0, len: 0, top: 900, b: boxOf([ll]) }; analyse(r); r.len = r.dist.at(-1); ROUTES.set('test', r); return true;
  }, [id, lead]);
  const HOELL = [11.041, 47.445], PART = [11.12, 47.466];

  const jobs = [
    async () => { // Höllentalklamm im Winter, Umweg über den Stangensteig
      const { page, ctx } = await open({ time: '2026-12-26T09:00:00+01:00', c: HOELL, snow: 0.9 });
      await along(page, 'hoellental', 0); let x = await tour(page, 'test');
      check('Höllentalklamm im Dezember: gesperrt mit Datum', x.cls.includes('stop') && x.txt.includes('17. Mai 2027'), x.txt.slice(0, 80)); check('Viel Schnee: abraten', x.txt.includes('90 cm') && x.txt.includes('raten wir davon ab'));
      check('Nie als offen bezeichnet', x.txt.includes('heißt nicht, dass alles offen ist'));
      await page.evaluate(() => setSheet(2)); await page.clock.runFor(1000); await shot(page, 'klamm-winter');
      const id = await page.evaluate(() => [...ROUTES.values()].filter((r) => r.kind === 'w' && r.id !== 'test' && !/Klammweg/.test(r.name || '') && shutOn(r).some((s) => s.id === 'g:hoellental' && s.d0 > 300 && s.d1 < r.dist.at(-1) - 300)).sort((a, b) => a.len - b.len)[0]?.id);
      check('Echte Route durch die Klamm wird erkannt', !!id, id);
      if (id) {
        x = await tour(page, id); await page.click('#shutWay'); await page.waitForFunction(() => selected?.around || $('dlg').innerText.includes('Kein Umweg'), null, { timeout: 60000 });
        const d = await page.evaluate(() => selected.around && { more: selected.more, hit: shutOn(selected).filter((s) => s.id === 'g:hoellental').length, name: selected.name, stang: selected.ll.some((p) => hav(p, [11.0414, 47.4508]) < 60), len: selected.len });
        check('Umweg gefunden, führt nicht durch die Klamm', d && d.hit === 0 && d.len > 500, JSON.stringify(d)); check('Umweg nutzt den Stangensteig', d?.stang); await page.evaluate(() => setSheet(1)); await page.clock.runFor(1000); await shot(page, 'umweg');
      }
      await ctx.close();
    },
    async () => { // Uhrzeit: Partnachklamm um 5 Uhr
      const { page, ctx } = await open({ time: '2027-07-10T04:30:00+02:00', c: PART }); await along(page, 'partnach', 0);
      const at = async (iso) => { await page.evaluate((v) => { tripAt = +new Date(v); }, iso); return tour(page, 'test'); };
      let x = await at('2027-07-10T05:00'); check('Partnachklamm um 5 Uhr: zu, mit Öffnungszeit und passendem Start', x.cls.includes('stop') && x.txt.includes('8:00 bis 20:00') && x.txt.includes('Mit Start ab 08:00'), x.txt.slice(0, 260)); check('Um 5 Uhr kein Schneehinweis im Juli', !x.txt.includes('❄️')); await page.evaluate(() => setSheet(2)); await page.clock.runFor(1000); await shot(page, 'klamm-5uhr');
      x = await at('2027-07-10T10:00'); check('Partnachklamm um 10 Uhr: keine Sperre, aber nicht „offen“', x.cls.includes('none') && x.txt.includes('heißt nicht'), x.cls); x = await at('2027-07-10T19:45'); check('Kurz vor Schließung: kein Einlass mehr', x.cls.includes('stop')); await ctx.close();
    },
    async () => { // Schneedienst fällt aus
      const { page, ctx } = await open({ time: '2027-02-10T09:00:00+01:00', c: PART, snow: null }); await along(page, 'partnach', 0); const x = await tour(page, 'test');
      check('Ohne Schneedaten im Winter: Warnung statt Entwarnung', x.cls.includes('warn') && x.txt.includes('ließ sich nicht laden'), x.cls); await ctx.close();
    },
    async () => { // Schweiz: amtliche Sperre, dann Ausfall
      const C = [8.2, 46.72], line = await (async () => { const { page, ctx } = await open({ time: '2027-07-10T09:00:00+02:00', c: C }); const l = await page.evaluate(() => { const r = lastList.filter((x) => x.kind === 'w' && x.len > 4000 && !shutOn(x).length)[0], i = r.dist.findIndex((d) => d > 1000), j = r.dist.findIndex((d) => d > 1400); return { id: r.id, ll: r.ll.slice(i, j + 1) }; }); await ctx.close(); return l; })();
      const f = (dur, type) => [{ featureId: 1, geometry: { type: 'LineString', coordinates: line.ll }, properties: { sperrungen_type: type, title_de: 'Testweg', reason_de: 'Steinschlag', duration_de: dur, abstract_de: 'Hinweis <b>x</b>' } }];
      for (const [name, ch, want, text] of [['gesperrt', f('01.07.2027 – 31.08.2027', 'closed_way'), 'stop', 'Amtlich gesperrt'], ['bis auf Weiteres', f('bis auf Weiteres', 'closed_way'), 'stop', 'Steinschlag'], ['Umleitung', f('bis auf Weiteres', 'detour'), 'warn', 'Umleitung'], ['abgelaufen', f('01.06.2027 – 30.06.2027', 'closed_way'), 'none', 'Wege und Sperren'], ['Ausfall', null, 'warn', 'ließen sich gerade nicht laden']]) {
        const { page, ctx } = await open({ time: '2027-07-10T09:00:00+02:00', c: C, ch }); const x = await tour(page, line.id); check('Schweiz ' + name, x.cls.includes(want) && x.txt.includes(text) && !(await page.$('#shutBox li b b')), x.cls); await ctx.close();
      }
    },
    async () => { // Planer meidet Sperren, zusätzliche Wege sind dabei
      const { page, ctx } = await open({ time: '2027-07-10T05:00:00+02:00', c: PART });
      const r = await page.evaluate(async () => { tripAt = +new Date('2027-07-10T05:00'); planQ = null; focus = { name: 'Klamm', c: [11.118, 47.47] }; planDialog(); planQ.hours = 3; const out = []; const t0 = performance.now(); for (let i = 0; i < 4; i++) { const x = await makeWalk(planQ); if (x) out.push({ hit: shutOn(x).filter((s) => s.id === 'g:partnach' && s.lv === 'stop').length, len: x.len }); } return { out, paths: PATHS.size, ms: Math.round(performance.now() - t0) }; });
      check('Planer meidet die Partnachklamm um 5 Uhr', r.out.length > 0 && r.out.every((x) => !x.hit), JSON.stringify(r)); await page.evaluate(() => drawPlanDialog()); await shot(page, 'planer');
      const pdf = await page.evaluate(async () => { await along2(); async function along2() { selected = await makeWalk(planQ) || selected; } const seen = [], f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { seen.push(s); return f.call(this, s, ...a); }; window.saveFile = async () => {}; try { await planPdf(selected); } finally { CanvasRenderingContext2D.prototype.fillText = f; } return seen.join(' '); });
      check('PDF nennt Startzeit und Vorbehalt', pdf.includes('Wann gehst du los') && pdf.includes('nicht, dass alles offen ist')); await ctx.close();
    },
    async () => { // Start der Aufnahme
      const { page, ctx } = await open({ time: '2026-12-26T09:00:00+01:00', c: HOELL }); await along(page, 'hoellental', 0); await tour(page, 'test'); await page.click('#dNav'); await page.click('#rStart'); await page.waitForSelector('#shutNo', { timeout: 15000 });
      check('Start fragt bei Sperre nach', await page.evaluate(() => !rec)); await page.click('#shutNo'); check('Nicht starten hält an', await page.evaluate(() => !rec)); await ctx.close();
    },
    async () => { // GipfelRoute und Suche
      const { page, ctx } = await open({ time: '2027-07-10T09:00:00+02:00', c: HOELL, tour: true }); await along(page, 'hoellental', 0); const x = await tour(page, 'test'); check('GipfelRoute (Trailrunning) zeigt dieselbe Karte', x.txt.includes('Wege und Sperren'), x.cls);
      const s = await page.evaluate(async () => { await loadWaysIndex(); const w = PLACES.routes.find((x) => String(x[5]).startsWith('w1_')); await loadChunk(w[5]); return ROUTES.has(w[4]) && localResults(w[0]).length > 0; }); check('Zusätzliche Wege sind auffindbar', s); await page.evaluate(() => { selected = null; mode = 'map'; map.jumpTo({ center: [11.03, 47.44], zoom: 13 }); }); await page.clock.runFor(1500); await shot(page, 'karte'); await ctx.close();
    },
  ];
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()().catch((e) => { bad++; console.log('FAIL', e.message.slice(0, 400)); }); }));
  check('Keine Fehler auf der Seite', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
