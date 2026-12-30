/* Funde aus dem Vergleichstest mit 50 Testern: node tests/vergleich.cjs
   Höhenmeter, Kürzen, Beenden, Notruf-Position, Gefahrenwarnung, Steilheit nicht geladen, Karte und Touren nach einem Funkloch. */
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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  let style = false, tiles = true, tours = true;
  const open = async (app, area, at) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { longitude: at[0], latitude: at[1], accuracy: 1500 } });
    await ctx.addInitScript(({ area, at }) => { navigator.geolocation.watchPosition = () => 1; if (!localStorage.getItem('sr.profile')) { localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area, apps: { ski: { on: true }, tour: { on: true } } })); localStorage.setItem('sr.view', JSON.stringify({ c: at, z: 12 })); } }, { area, at });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => (style && r.request().url().includes('openfreemap') ? r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'echt', type: 'background', paint: { 'background-color': '#abc' } }] } }) : r.abort()));
    await ctx.route('**/tiles/*.wasm', (r) => (tiles ? r.continue() : r.abort())); await ctx.route(/data\/[ts]1_\d+_\d+\.json/, (r) => (tours ? r.continue() : r.abort()));
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); await page.goto(base + (app === 'tour' ? 'touren/' : '')); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 }); return page;
  };

  /* ---------- Aufnahme ---------- */
  let p = await open('ski', 'ski', [12.19, 47.5]);
  const T = await p.evaluate(() => {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2, pts = []; let t = Date.now() - 8 * 3600000, lat = 47.4;
    for (let i = 0; i < 720; i++) { t += 5000; lat += 0.00003; pts.push({ c: [12.1, lat], t, a: Math.round(1000 + i + rnd() * 5), v: 0.7 }); } // 1 h, 720 m hinauf
    const c = lat; for (let i = 0; i < 1800; i++) { t += 5000; pts.push({ c: [12.1 + rnd() * 0.00008, c + rnd() * 0.00005], t, a: Math.round(1720 + rnd() * 6), v: 0 }); } // 2,5 h Hütte
    const A = analyseTrack(pts, 'skitour'), x = { id: 'a', area: 'skitour', date: pts[0].t, dur: 1, dist: Math.round(A.dist), up: Math.round(A.up), down: Math.round(A.down), vmax: A.vmax, segs: [], pts: decimate(A.pts, A.sp, []) };
    const j = x.pts.findLastIndex((q) => q[3] <= pts[719].t + 60000), y = trimTour(x, 0, j); return { up: A.up, dist: x.dist, cut: y.dist };
  });
  check('Höhenmeter wachsen nicht durch GPS-Wackeln und Pausen', Math.abs(T.up - 720) < 60, Math.round(T.up) + ' statt 720');
  check('Pause wegschneiden kürzt die Strecke nicht', T.cut > T.dist * 0.93, `${T.dist} → ${T.cut}`);
  const go = (page) => page.evaluate(async () => { clearDraft(); rec = null; await startRec(false); if ($('lawGo')) $('lawGo').click(); }).catch(() => {});
  await p.click('#tabs [data-t="rec"]'); await go(p); await p.waitForFunction(() => rec);
  const feed = (page, list) => page.evaluate(async (list) => { let t = rec.pts.at(-1)?.t || Date.now() - 600000; for (const [lon, lat, acc, sec, v, a] of list) { t += sec * 1000; await onPos({ coords: { longitude: lon, latitude: lat, accuracy: acc, speed: v }, timestamp: t }, a); } }, list);
  await feed(p, Array.from({ length: 10 }, (_, i) => [12.1, 47.5 + i * 0.0004, 5, 5, 9, 1500]));
  await p.click('#rStop'); check('„Beenden“ fragt nach', await p.evaluate(() => !!rec && $('rStop').textContent.includes('Noch einmal')));

  /* ---------- Notruf-Position ---------- */
  await p.click('#tabs [data-t="safe"]'); await p.click('#sPos'); await p.waitForFunction(() => $('posOut').textContent.includes('1.500'));
  const pos = await p.textContent('#posOut'); check('Letzter genauer Punkt bleibt trotz grober Ortung stehen', pos.includes('Letzte bekannte Position') && pos.indexOf('47.503') < pos.indexOf('47.50000'), pos.slice(0, 80));

  /* ---------- Gefahrenwarnung ---------- */
  const hz = async (acc, v, step, side) => { await p.evaluate(({ side }) => { alarms.clear(); $('alarm')?.remove(); const c = [12.1 + side / 75000, 47.55]; store.set('sr.hazards', [{ k: 'crevasse', c, at: Date.now() - 1000 }]); rec.hzOn = {}; rec.hzTr = []; rec.hzHit = {}; rec.kf = null; rec.pts = []; window.hzD = null; const old = alarm; if (!window.hzOrg) { window.hzOrg = old; alarm = (k, s) => { if (k === 'hz') window.hzD ??= hav(window.hzAt, hazards()[0].c); }; } }, { side });
    return p.evaluate(async ({ acc, v, step }) => { let t = Date.now() - 900000; for (let y = 47.545; y < 47.555; y += step / 111320) { t += step / v * 1000; window.hzAt = [12.1, y]; await onPos({ coords: { longitude: 12.1, latitude: y, accuracy: acc, speed: v }, timestamp: t }, 1500); } return window.hzD; }, { acc, v, step }); };
  const rough = await hz(45, 2, 10, 0), fast = await hz(5, 15, 15, 0), slow = await hz(5, 2, 10, 0), side = await hz(5, 15, 15, 160);
  check('Warnung auch bei ungenauem GPS', rough !== null, Math.round(rough) + ' m'); check('Schnelle Abfahrt: früher gewarnt', fast > 180, Math.round(fast) + ' m');
  check('Zu Fuß wie bisher ab 120 m', slow > 90 && slow < 121, Math.round(slow) + ' m'); check('Keine Warnung 160 m seitlich', side === null);

  /* ---------- Karte nach einem Funkloch ---------- */
  check('Ohne Netz gestartet: Notkarte', await p.evaluate(() => !baseOk && !!map.getLayer('bg')));
  style = true; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForFunction(() => baseOk && mapReady && map.getLayer('echt') && map.getLayer('routes'), null, { timeout: 15000 }).catch(() => {});
  check('Hintergrundkarte kommt mit dem Netz zurück, Touren und Spur bleiben', await p.evaluate(() => !!map.getLayer('echt') && !!map.getLayer('routes') && !!map.getLayer('track') && mapReady)); style = false;
  await p.context().close();

  /* ---------- Lawinen: Steilheit nicht geladen ---------- */
  tiles = false; p = await open('tour', 'skitour', [11.1, 47.2]);
  const law3 = (page) => page.evaluate(async () => { await loadLaw(); await loadLawRegions(); const c = lawClock(), r = Object.fromEntries(lawRegions.list.map((x) => [x.i, [3, 3, 3, 3, 3]])); lawDays = { [c.today]: { at: Date.now(), r }, [c.tomorrow]: { at: Date.now(), r } }; loadLaw = async () => {}; renderSheet(); });
  await p.waitForFunction(() => lastList.length > 3, null, { timeout: 30000 }); await law3(p); await p.waitForTimeout(500);
  const tags = () => p.evaluate(() => [...document.querySelectorAll('[data-fit]')].filter((e) => e.classList.contains('fit') && !onPiste(ROUTES.get(e.dataset.fit)) && ROUTES.get(e.dataset.fit).terr === undefined).length);
  check('Ohne Steilheitskarte kein grünes „passt zu dir“ bei Stufe 3', (await tags()) === 0 && await p.evaluate(() => $('sheetBody').textContent.includes('Steilheit noch nicht geprüft')));
  const none = await p.evaluate(async () => { const q = { area: 'skitour', place: { name: 'x', c: [11.1, 47.2] }, level: 2, hours: 4, seed: 1 }; const r = await makeMatch(q); return r && (r.none || (onPiste(r) ? 'piste' : 'tour')); });
  check('Planer schlägt dann keine freie Tour vor', none !== 'tour', none);
  tiles = true; await p.evaluate(() => renderSheet()); await p.waitForFunction(() => ![...document.querySelectorAll('[data-fit]')].some((e) => e.textContent.includes('noch nicht geprüft')), null, { timeout: 20000 }).catch(() => {});
  check('Mit Karte wird geprüft und die Liste angepasst', await p.evaluate(() => [...document.querySelectorAll('[data-fit]')].every((e) => !e.textContent.includes('noch nicht geprüft') && !(e.classList.contains('fit') && lawStopped(ROUTES.get(e.dataset.fit))))));
  const easy = await p.evaluate(async () => { const out = []; for (let seed = 1; seed < 9; seed++) { const r = await makeMatch({ area: 'skitour', place: { name: 'x', c: [11.1, 47.2] }, level: 1, hours: 3, seed }); if (r && !r.none && !onPiste(r)) out.push(steepOf(r)); } return out; });
  check('Einsteiger bekommen keine Tour unter steilen Hängen', easy.every((s) => s < 30), easy.join()); await p.context().close();

  /* ---------- Abstimmung der Tester: Ski-Navigation, Uhrzeit, Notruf, Lawinenprobleme ---------- */
  p = await open('ski', 'ski', [12.19, 47.5]);
  const nav = await p.evaluate(() => {
    const at = (a) => [12.2 + 0.013 * Math.sin(a), 47.4 + 0.009 * (1 - Math.cos(a))], ll = Array.from({ length: 201 }, (_, i) => at(i / 200 * 2 * Math.PI)), dist = cum(ll), D = dist.at(-1);
    const part = (label, m) => ({ label, m, grade: 2 }), r = { id: 'plan', plan: 'ski', kind: 'p', area: 'ski', name: 'x', loop: true, ll, dist, len: D, extra: [], steps: [{ k: 'lift', name: 'A', d0: 0, d1: D * 0.4 }, { k: 'run', d0: D * 0.4, d1: D, m: D * 0.6, parts: [part('30', D * 0.2), part('30, 31', D * 0.2), part('22', D * 0.2)] }] };
    const go = (list) => { rec = newRec(true); rec.route = r; rec.area = 'ski'; let ts = Date.now(); for (const i of list) navStep(ll[i], 5, (ts += 5000)); const o = { goal: !!rec.goalT, km: rec.remain / D, text: $('banner').textContent }; rec = null; return o; }, seq = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + Math.sign(b - a) * i);
    return { full: go(seq(0, 200)), half: go(seq(0, 100)), cut: go([...seq(0, 70), ...seq(140, 200)]), back: go([...seq(0, 120), ...seq(110, 85)]), start: go([0, 1, 200]), names: runNames(r.steps[1], D * 0.4), size: sizeOf({ ...r, noAlt: true }) === fmtDist(D) };
  });
  check('Ziel nach der ganzen Runde', nav.full.goal && !nav.half.goal && !nav.start.goal); check('Ziel auch nach einer Abkürzung', nav.cut.goal, nav.cut.text);
  check('Rest zählt auf einer Skirunde nie zum Start zurück', Math.abs(nav.back.km - 0.575) < 0.03, nav.back.km.toFixed(2)); check('Gleiche Pistennummer nur einmal, mit Entfernung', /^30 \(.+\) → 22$/.test(nav.names), nav.names); check('Geplante Länge nicht halbiert', nav.size);
  const when = await p.evaluate(() => { tripAt = null; const a = skiStart(), h = new Date().getHours(); tripAt = +new Date(Date.now() + 864e5).setHours(9, 0, 0, 0); const r = { at: +skiStart(), meetH: 2.21, other: { meetH: 2.3 } }; const o = { ok: a >= Date.now() - 1000 && (h >= 8 && h < 15 ? a.getHours() === h : a.getHours() === 9), meet: atH(r, meetAtH(r)), ask: readAsk({ ...askOf({ level: 2, hours: 4, prefs: [], at: r.at, area: 'ski' }) }, 'ski', 'x', [12, 47]).at === r.at }; tripAt = null; return o; });
  check('Startzeit sinnvoll vorbelegt', when.ok); check('Treffpunkt mit Uhrzeit, auch im geteilten Link', when.meet === '11:20' && when.ask, when.meet);
  await p.evaluate(() => { store.set('sr.lastPos', { c: [12.1, 47.2], acc: 9, t: Date.now() - 240000 }); lastPos = null; }); await p.click('#tabs [data-t="safe"]'); await p.click('#sPos'); await p.waitForFunction(() => $('posOut').textContent.includes('1.500'));
  check('Letzte Position auch ohne Aufnahme, mit Knopf zum Senden', (await p.textContent('#posOut')).includes('47.20000') && await p.isVisible('#sSend'));
  const prob = await p.evaluate(async () => { await loadLawRegions(); const reg = lawRegions.list.find((x) => x.s === 'AT-07'); PROBS['2030-01-01AT-07'] = { at: Date.now(), m: { [reg.i]: [{ k: 'wind_slab', a: ['N', 'E'], lo: 2400, hi: null }] } }; return [probHtml({ lv: 2, day: '2030-01-01', reg }), probHtml({ lv: 0, day: '2030-01-01', reg })]; });
  check('Lawinenproblem mit Höhe und Richtung, ohne Bericht nichts', prob[0].includes('Triebschnee: über 2.400 m, Hänge nach N, O') && prob[1] === '', prob[0].slice(0, 160)); await p.context().close();

  /* ---------- Touren-Dateien fehlen ---------- */
  tours = false; p = await open('tour', 'skitour', [11.1, 47.2]); await p.waitForTimeout(1500);
  check('Fehlende Tourdateien: Hinweis und „Nochmal“', await p.isVisible('#sRetry')); tours = true; await p.click('#sRetry'); await p.waitForFunction(() => !$('sRetry') && lastList.length > 0, null, { timeout: 20000 }).catch(() => {});
  check('Danach ist alles da', !(await p.$('#sRetry'))); await p.context().close();

  check('Keine Fehler im Browser', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
