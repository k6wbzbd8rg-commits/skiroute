/* Skitour nach Datum planen: node tests/planung.cjs
   Lawinenbericht und Wettervorhersage sind nachgestellt: im Kaisergebirge schneit es stark, sonst je nach Fall. */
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
const IDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lawine-regionen-2.json'))).regions.map((r) => r.i);
const D = '2026-12-30', N = '2026-12-31', KAISER = [12.32, 47.56], add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const shot = async (page, n) => { if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  /* feed: Tag → Funktion Region → Stufe; snow(lon, lat, Tag) → cm am Tag, null: Vorhersage fällt aus */
  async function open({ feed = {}, snow = () => 0, wx = {}, time = D + 'T10:00:00+01:00', init = {}, c = KAISER, area = 'skitour', trend = null, cut = 99 }) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), asked = [];
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => {
      const u = new URL(r.request().url()), head = { 'access-control-allow-origin': '*' };
      let m = /eaws_bulletins\/([\d-]+)\/\1\.ratings\.json/.exec(u.pathname);
      if (m) { const f = feed[m[1]]; if (!f) return r.fulfill({ status: 404, body: '' }); return r.fulfill({ status: 200, headers: head, contentType: 'application/json', body: JSON.stringify({ maxDangerRatings: Object.fromEntries(IDS.map((i) => [i, f(i)])) }) }); }
      if (trend && /eaws_bulletins\/.*-AT-07\.json/.test(u.pathname)) return r.fulfill({ status: 200, headers: head, contentType: 'application/json', body: JSON.stringify({ bulletins: [{ regions: IDS.filter((i) => i.startsWith('AT-07')).map((i) => ({ regionID: i })), avalancheProblems: [], tendency: [{ tendencyType: trend, validTime: { endTime: N + 'T16:00:00+00:00' } }] }] }) });
      if (u.hostname === 'api.open-meteo.com') {
        const la = u.searchParams.get('latitude').split(',').map(Number), lo = u.searchParams.get('longitude').split(',').map(Number); asked.push(la.length); if (!snow) return r.fulfill({ status: 429, headers: head, body: '{"error":true}' });
        const list = la.map((lat, i) => { const h = { time: [], snowfall: [], precipitation: [], temperature_2m: [], wind_speed_10m: [], wind_gusts_10m: [] };
          for (let d = -3; d < 9; d++) for (let k = 0; k < 24; k++) { const day = add(D, d), on = d < cut; h.time.push(`${day}T${String(k).padStart(2, '0')}:00`); const s = snow(lo[i], lat, day) / 24; h.snowfall.push(on ? s : null); h.precipitation.push(on ? s / 0.7 : null); h.temperature_2m.push(wx.temp ? wx.temp(day) : -5); h.wind_speed_10m.push(wx.wind || 10); h.wind_gusts_10m.push((wx.wind || 10) * 1.4); }
          return { hourly: h }; });
        return r.fulfill({ status: 200, headers: head, contentType: 'application/json', body: JSON.stringify(list.length > 1 ? list : list[0]) });
      }
      return r.abort();
    });
    await ctx.addInitScript(([area, init, c]) => { if (localStorage.getItem('sr.profile')) return;
      localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area, levels: { skitour: 2, schneeschuh: 2 }, apps: { ski: { on: true }, tour: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c, z: 11 }));
      for (const [k, v] of Object.entries(init)) localStorage.setItem(k, JSON.stringify(v)); }, [area, init, c]);
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); await page.clock.install({ time: new Date(time) });
    await page.goto(base + 'touren/'); await page.waitForFunction(() => mapReady && lastList.length > 0 && !lawBusy && lawRegions, null, { timeout: 60000 }); await idle(page);
    return { page, ctx, asked };
  }
  const idle = (page) => page.waitForFunction(() => ![...WX.values()].some((x) => x.busy) && ![...ALTS.values()].some((x) => x.busy) && !document.querySelector('#outBox .alts .mut'), null, { timeout: 60000 });
  const day = async (page, d) => { await page.click(`#outBox [data-day="${d}"]`); await idle(page); };
  const card = (page) => page.evaluate(() => { const e = document.querySelector('#outBox .law'); return e && { cls: e.className, txt: e.innerText }; });
  const alts = (page) => page.evaluate(() => [...document.querySelectorAll('#outBox [data-alt]')].map((b) => { const r = ROUTES.get(b.dataset.alt); return { id: r.id, txt: b.innerText, c: r.ll[0], grade: r.grade, reg: lawAt(r.ll).all, terr: r.terr }; }));
  const two = () => 2, kaiser = (lon, lat) => Math.hypot((lon - 12.32) * 0.68, lat - 47.56) < 0.13, dump = (lon, lat, d) => (kaiser(lon, lat) && d >= N ? 15 : 0);

  const jobs = [];
  jobs.push(async () => { // Jonas’ Beispiel: am Wilden Kaiser schneit es stark, woanders nicht
    const { page, ctx, asked } = await open({ feed: { [D]: two }, snow: dump });
    check('Heute: amtliche Stufe in der Liste', (await card(page)).txt.includes('Stufe 2 von 5') || (await card(page)).txt.includes('2 von 5')); await shot(page, 'heute');
    const D3 = add(D, 3); await day(page, D3); let c = await card(page);
    check('Viel Neuschnee: abraten', c.cls === 'law out stop' && /45 cm/.test(c.txt), c.cls); check('Keine amtliche Stufe für später', c.txt.includes('keine amtliche Warnstufe') && !/Stufe \d von 5: /.test(c.txt));
    check('Kein Farbfeld einer Stufe an späteren Tagen', await page.evaluate(() => [...document.querySelectorAll('.days button')].slice(1).every((b) => !b.querySelector('.lv'))));
    const a = await alts(page); check('Alternativen in anderer Gegend', a.length > 0 && a.every((x) => !kaiser(...x.c) && x.grade <= 2 && !x.reg.includes('AT-07-06')), a.map((x) => x.txt.replace(/\n/g, ' ')).join(' | '));
    check('Alternative: Steilheit bekannt', a.every((x) => x.terr !== undefined || x.txt.includes('Piste')));
    check('Liste: Touren tragen „abgeraten“', await page.evaluate(() => document.querySelector('.ritem .tag.hard')?.textContent === t('outTag')));
    await page.evaluate(() => { setSheet(2); $('outBox').scrollIntoView(); }); await shot(page, 'spaeter');
    const id = a[0].id; await page.click(`[data-alt="${id}"]`); await idle(page); c = await card(page);
    check('Alternative öffnet sich mit demselben Tag', await page.evaluate(([i, d]) => selected.id === i && dayNow() === d, [id, D3]) && c.cls === 'law out calm', c.cls); check('Auch ohne Warnzeichen nie „sicher“', c.txt.includes('nicht, dass es sicher'));
    await page.evaluate(() => { setSheet(2); $('outBox').scrollIntoView(); }); await shot(page, 'alternative');
    check('Wenige Abfragen', asked.length <= 14 && asked.every((n) => n <= 21), asked.join());
    await ctx.close();
  });
  jobs.push(async () => { // Tour in der Einzelansicht, Vormerken, Prüfung beim nächsten Öffnen
    const { page, ctx } = await open({ feed: { [D]: two }, snow: dump }); const D3 = add(D, 3); await day(page, D3);
    const id = await page.evaluate(() => { const r = lastList.find((x) => !x.piste && nearestOnLine([12.32, 47.56], x.ll).d < 6000); openRoute(r.id); return r.id; }); await idle(page);
    check('Einzelne Tour: abraten und Alternativen', (await card(page)).cls === 'law out stop' && (await alts(page)).length > 0); await page.click('#markGo'); check('Tour vorgemerkt', await page.evaluate(() => marks().length === 1 && $('markGo').getAttribute('aria-pressed') === 'true'));
    await page.reload(); await page.waitForFunction(() => mapReady && lastList.length > 0, null, { timeout: 60000 }); await page.clock.runFor(4000);
    check('Beim nächsten Öffnen warnt die App', await page.waitForSelector('#markShow', { timeout: 20000 }).then(() => true, () => false)); await shot(page, 'vorgemerkt');
    await page.click('#markShow'); await page.waitForFunction((i) => selected?.id === i, id); check('Führt zur Tour mit dem Tag', await page.evaluate((d) => dayNow() === d, D3));
    await ctx.close();
  });
  jobs.push(async () => { // Ausfall der Vorhersage
    const { page, ctx } = await open({ feed: { [D]: two }, snow: null }); await day(page, add(D, 2)); const c = await card(page);
    check('Ohne Vorhersage: unbekannt, keine Entwarnung', c.cls === 'law out none' && c.txt.includes('nicht, dass es sicher'), c.cls); check('Ohne Vorhersage: keine Alternative', (await alts(page)).length === 0 && !(await page.$('#altGo')));
    await ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ snow: () => 0 }); await day(page, add(D, 2)); const c = await card(page); check('Ohne amtlichen Bericht nie „keine Warnzeichen“', c.cls === 'law out warn', c.cls); await ctx.close(); });
  jobs.push(async () => { // unvollständige Vorhersage und ferner Tag
    const { page, ctx } = await open({ feed: { [D]: two }, cut: 5 }); await day(page, add(D, 6)); check('Lücke in der Vorhersage: unbekannt', (await card(page)).cls === 'law out none');
    await page.evaluate((d) => setTourDay(d), add(D, 20)); check('Ferner Tag: noch zu weit weg', (await card(page)).txt.includes('zu weit weg')); await ctx.close();
  });
  jobs.push(async () => { // Stufe 3 heute wirkt nach
    const { page, ctx } = await open({ feed: { [D]: (i) => (i === 'AT-07-06' ? 3 : 1) } }); await day(page, add(D, 4)); check('Stufe 3 heute: später mindestens Vorsicht', (await card(page)).cls === 'law out warn');
    await day(page, D); const a = await alts(page); check('Heute Stufe 3: amtlich ruhigere Gegend', a.length > 0 && a.every((x) => /amtlich Stufe [12] von 5/.test(x.txt)), a[0]?.txt.replace(/\n/g, ' ')); await ctx.close();
  });
  jobs.push(async () => { // überall gefährlich
    const { page, ctx } = await open({ feed: { [D]: () => 4 } }); check('Überall Stufe 4: keine Alternative, sondern verschieben', (await alts(page)).length === 0 && await page.evaluate(() => $('outBox').innerText.includes('Verschieb die Tour')));
    await page.evaluate(() => { const r = lastList.find((x) => !x.piste); openRoute(r.id); startNav(r); }); await page.click('#rStart'); await page.waitForSelector('#lawAlt'); check('Start bei Stufe 4: abraten', await page.evaluate(() => !rec && $('dlgBody').innerText.includes(t('lawDont')))); await shot(page, 'start');
    await page.click('#lawAlt'); check('Von der Startwarnung zu den Alternativen', await page.evaluate(() => !rec && $('dlg').hidden && !!$('outBox') && tabNow === 'map')); await ctx.close();
  });
  jobs.push(async () => { // abends gibt es den Bericht für morgen
    const { page, ctx } = await open({ time: D + 'T18:00:00+01:00', feed: { [D]: () => 1, [N]: () => 3 } }); await day(page, N); const c = await card(page); check('Abends: für morgen zählt der amtliche Bericht', c.cls === 'law warn' && c.txt.includes('Morgen') && c.txt.includes('3 von 5'), c.cls); await ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: two }, trend: 'increasing' }); await page.waitForTimeout(500); await day(page, N); check('Steigende Tendenz des Warndienstes zählt', (await card(page)).txt.includes('steigende Lawinengefahr')); await ctx.close(); });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: two }, wx: { wind: 45 }, snow: () => 6 }); await day(page, add(D, 1)); check('Weniger Neuschnee mit Sturm: abraten', (await card(page)).cls === 'law out stop'); await ctx.close(); });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: two }, wx: { temp: (d) => (d === add(D, 2) ? 5 : -6) } }); await day(page, add(D, 2)); check('Starke Erwärmung: Vorsicht', (await card(page)).cls === 'law out warn'); await ctx.close(); });
  jobs.push(async () => { // „Route für mich“ mit Datum, hier schneit es im ganzen Umkreis von 25 km
    const { page, ctx } = await open({ feed: { [D]: two }, snow: (lon, lat, d) => (Math.hypot((lon - 12.32) * 0.68, lat - 47.56) < 0.23 && d >= N ? 15 : 0) }); const go = async (name, c) => { await page.evaluate(([name, c]) => { focus = { name, c }; planQ = null; planDialog(); }, [name, c]); await page.click(`#pDay [data-d="${add(D, 3)}"]`); await page.click('#pGo'); await page.waitForFunction(() => !$('pCancel') && ($('dlg').hidden), null, { timeout: 60000 }); await idle(page); };
    await go('Wilder Kaiser', KAISER); check('Planer: am verschneiten Ort höchstens ein Aufstieg auf der Piste, mit Warnung', await page.evaluate(() => !selected || (onPiste(selected) && routeState(selected).adv === 'warn')), await page.evaluate(() => selected && title(selected)));
    await page.evaluate(() => { for (const r of ROUTES.values()) if (onPiste(r)) r.hand = true; }); await page.evaluate(() => { selected = null; }); await go('Wilder Kaiser', KAISER); check('Planer: ohne Piste keine Tour, dafür Alternativen', await page.evaluate(() => !selected) && await page.evaluate(() => $('outBox').innerText.includes(t('altHead', { d: fmtDay(dayNow()) }))));
    await go('Alpbach', [11.944, 47.399]); check('Planer: ruhige Gegend bekommt eine Tour', await page.evaluate(() => selected?.plan === 'match' && routeState(selected).adv === 'calm'), await page.evaluate(() => selected && title(selected))); await ctx.close();
  });
  jobs.push(async () => { const { page, ctx } = await open({ feed: { [D]: two }, snow: dump, area: 'schneeschuh', c: [12.1, 47.45] }).catch((e) => { check('Schneeschuh lädt', false, e.message); return {}; }); if (!page) return; await day(page, add(D, 3)); check('Schneeschuh: Lage am Wunschtag', /law out/.test((await card(page)).cls)); await ctx.close(); });

  const run = async () => { for (let j; (j = jobs.shift());) await j().catch((e) => check('Ablauf ohne Abbruch', false, e.message.slice(0, 400))); };
  const only = process.argv[2]; if (only) jobs.splice(0, jobs.length, ...only.split(',').map((i) => jobs[+i]));
  await Promise.all([run(), run(), run(), run()]);
  check('Keine Skriptfehler', !errors.length, [...new Set(errors)].join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})();
