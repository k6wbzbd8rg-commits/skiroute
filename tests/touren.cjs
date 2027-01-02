/* Prüft die Skitouren-Aufstiege: Daten und Oberfläche. node tests/touren.cjs   Braucht Playwright mit Chromium. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'data');
let bad = 0; const check = (n, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${info !== '' ? ' (' + info + ')' : ''}`); };
const json = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const dec = (p) => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; };
const hav = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 111132);

/* ---------- Daten ---------- */
const ix = json('t1_index.json'), all = ix.c.flatMap((k) => json(`t1_${k}.json`).r);
check('Kacheln passen zum Verzeichnis', fs.readdirSync(D).filter((f) => /^t1_\d/.test(f)).length === ix.c.length);
check('Kennungen sind eindeutig', new Set(all.map((r) => r.i)).size === all.length, all.length + ' Aufstiege');
const wrong = { hinab: 0, sprung: 0, laenge: 0, wenig: 0, hoehe: 0 };
for (const r of all) {
  const ll = dec(r.p); let v = 0; const a = r.a.map((d) => (v += d)); let len = 0, jump = 0;
  for (let i = 1; i < ll.length; i++) { const d = hav(ll[i - 1], ll[i]); len += d; const g = Math.abs(a[i] - a[i - 1]) / Math.max(d, 15); if (g > 1.6 && Math.abs(a[i] - a[i - 1]) > 40) jump = 1; }
  if (a.at(-1) <= a[0]) wrong.hinab++; if (jump) wrong.sprung++; if (Math.abs(len - r.len) > r.len * 0.05 + 30) wrong.laenge++; if (r.up < 120) wrong.wenig++; if (Math.max(...a) > 4810 || Math.min(...a) < 0 || a.length !== ll.length) wrong.hoehe++;
}
check('Alle Aufstiege führen bergauf', !wrong.hinab, wrong.hinab); check('Länge stimmt mit dem Verlauf überein', !wrong.laenge, wrong.laenge);
check('Kaum Höhensprünge', wrong.sprung < all.length * 0.005, wrong.sprung); check('Mindestens 120 Höhenmeter', !wrong.wenig, wrong.wenig); check('Höhen sind plausibel', !wrong.hoehe, wrong.hoehe);
const sx = json('s1_index.json'), ch = sx.c.flatMap((k) => json(`s1_${k}.json`).r), chBad = [];
for (const r of ch) { const ll = dec(r.p); let v = 0; const a = r.a.map((d) => (v += d)); let j = 0; for (let i = 1; i < ll.length; i++) { const d = hav(ll[i - 1], ll[i]); if (Math.abs(a[i] - a[i - 1]) > 60 && Math.abs(a[i] - a[i - 1]) / Math.max(d, 15) > 2) j = 1; } if (j || a.length !== ll.length || Math.max(...a) > 4640) chBad.push(r.n); }
check('Schweiz: amtliche Routen, eindeutig, mit SAC-Schwierigkeit', new Set(ch.map((r) => r.i)).size === ch.length && ch.filter((r) => r.sd).length > 2500, ch.length); check('Schweiz: Höhen sind plausibel', chBad.length < ch.length * 0.005, chBad.length + ' ' + chBad.slice(0, 5).join());
const salve = all.filter((r) => r.n === 'Söll – Hohe Salve');
const mainCol = (r) => { const m = r.m.slice(1, 5); return m.indexOf(Math.max(...m)) + 1; };
check('Söll – Hohe Salve: mehrere Wege', salve.length >= 4, salve.length);
check('… einer meist blau, einer meist rot, einer unter der Bahn', salve.some((r) => mainCol(r) === 1) && salve.some((r) => mainCol(r) === 2 && !r.h) && salve.some((r) => r.h));
check('… alle enden am Gipfel', salve.every((r) => hav(dec(r.p).at(-1), [12.20417, 47.46502]) < 60));

/* ---------- Oberfläche ---------- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/touren/`, b = await chromium.launch(), errors = [];
  const open = async (view, lang = 'de-DE') => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: lang, serviceWorkers: 'block' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.addInitScript((v) => { localStorage.setItem('sr.view', JSON.stringify(v)); localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'skitour', levels: { skitour: 2 }, apps: { ski: { on: true }, tour: { on: true, area: 'skitour' } } })); }, view);
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base);
    await p.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady && lastList.length > 0, null, { timeout: 60000 }); return p;
  };
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const p = await open({ c: [12.2, 47.475], z: 12.5 }); await p.evaluate(() => setSheet(2));
  const rows = () => p.$$eval('#sheetBody .ritem b', (l) => l.map((x) => x.textContent));
  let r = await rows(); check('Liste zeigt Söll – Hohe Salve einmal', r.filter((x) => x === 'Söll – Hohe Salve').length === 1, r.length + ' Einträge'); await shot(p, 'liste');
  await p.click('.ritem:has-text("Söll – Hohe Salve")'); await p.waitForSelector('[data-way]'); await p.waitForTimeout(900);
  const ways = await p.$$eval('[data-way] b', (l) => l.map((x) => x.textContent)); check('Einzelansicht nennt alle Wege', ways.length === salve.length, ways.join(' | '));
  check('Pistenregel für Österreich steht dabei', (await p.textContent('#sheetBody')).includes('Österreich')); await shot(p, 'weg');
  await p.click('[data-way]:has-text("blau")'); await p.waitForTimeout(300);
  check('Wechsel auf den blauen Weg', await p.evaluate(() => mainColor(selected) === 1 && !!selected.piste));
  const id = await p.evaluate(() => selected.id); await p.click('#dClose');
  await p.click('[data-kind="tour"]'); await p.waitForTimeout(700); check('Filter „Gelände“ blendet Pisten aus', await p.evaluate(() => lastList.every((x) => !x.piste)));
  await p.click('[data-kind="piste"]'); await p.waitForTimeout(700); check('Filter „An der Piste“', await p.evaluate(() => lastList.length > 0 && lastList.every((x) => x.piste)));
  await p.fill('#q', 'Hohe Salve'); await p.waitForTimeout(700); check('Suche findet die Tour', (await p.textContent('#qres')).includes('Söll – Hohe Salve'));
  check('Unter der Bahn gilt nicht als gesicherte Piste, Skirouten auch nicht', await p.evaluate(() => { const l = [...ROUTES.values()].filter((x) => x.mix); return l.filter((x) => x.hand || x.mix[4] > 0.06 * x.len).every((x) => !onPiste(x)) && l.some(onPiste); }));
  check('Liste ohne flache Stücke und unmögliche Steilheit', await p.evaluate(() => lastList.every((x) => x.gain >= 100 && x.steep <= 55)));
  check('Start und Ziel stimmen bergauf', await p.evaluate(async () => { await loadBox(12.1, 47.25, 12.25, 47.4); const x = ROUTES.get('r20086746'); return x.from === 'Gasthof Wegscheid' && x.alts[0] < x.alts.at(-1); }));
  await p.context().close();
  const q = await open({ c: [12.2, 47.475], z: 12.5 }); await q.evaluate((i) => openTourLink(['t', 'skitour', i, 12.197, 47.496]), id); await q.waitForFunction((i) => selected?.id === i, id, { timeout: 30000 }).then(() => check('Geteilter Link öffnet den Weg', true), () => check('Geteilter Link öffnet den Weg', false));
  await q.context().close();
  const it = await open({ c: [11.77, 46.55], z: 12.3 }, 'it-IT'); await it.evaluate(() => { showAll = true; tourKind = 'piste'; return refreshRoutes(); }); await it.evaluate(() => { const x = lastList.find((y) => y.cc === 'IT'); openRoute(x.id); });
  const tx = await it.textContent('#sheetBody'); check('Italien: Verbot steht dabei', tx.includes('vietato')); check('Italien: nicht von selbst vorgeschlagen', await it.evaluate(() => !canSuggest(selected)));
  await shot(it, 'italien');
  await it.context().close();
  const cp = await open({ c: [8.4, 46.62], z: 11 }); await cp.evaluate(() => { setSheet(2); openRoute(lastList.find((x) => x.sacGrade && groupOf(x).length > 1 && x.official >= 2).id); }); await cp.waitForTimeout(900); const ct = await cp.textContent('#sheetBody');
  check('Schweiz: Quelle und SAC-Seite stehen dabei', ct.includes('© swisstopo') && ct.includes('Beschreibung beim SAC'), await cp.evaluate(() => `${selected.name}, ${wayText(selected)}`)); await shot(cp, 'schweiz');
  check('Schweiz: Schwierigkeit kommt vom SAC', await cp.evaluate(() => lastList.filter((x) => x.official).every((x) => x.grade === x.official)));
  /* Liste nach Zeit */
  const z = await open({ c: [11.03, 47.21], z: 11.5 }); await z.evaluate(() => { showAll = true; setSheet(2); return refreshRoutes(); });
  const ids = () => z.evaluate(() => [...document.querySelectorAll('#sheetBody .ritem[data-id]')].map((e) => { const r = ROUTES.get(e.dataset.id); return r.noAlt ? null : totalH(r); }));
  const n0 = (await ids()).length, part = {};
  for (const k of ['t2', 't4', 't9']) { await z.click(`[data-time="${k}"]`); await z.waitForTimeout(300); part[k] = await ids(); if (k === 't2') { await z.evaluate(() => document.querySelector('[data-time]').closest('.seg').previousElementSibling.scrollIntoView()); await shot(z, 'zeit'); } }
  check('Zeit wählen: bis 2, 2 bis 4 und über 4 Stunden', part.t2.length && part.t4.length && part.t9.length && part.t2.every((h) => h <= 2) && part.t4.every((h) => h > 2 && h <= 4) && part.t9.every((h) => h > 4), `${n0} Touren, davon ${Object.values(part).map((l) => l.length)}`);
  await z.evaluate(() => { profile.pace.skitour = 0.1; listTime = 't2'; return refreshRoutes(); }); await z.waitForTimeout(300); check('Nichts in dieser Zeit: Hinweis', (await z.textContent('#sheetBody')).includes('In dieser Zeit ist hier nichts')); await shot(z, 'zeit-leer');
  await z.evaluate(() => { profile.pace = {}; listTime = 't4'; setArea('wandern' in AREAS && isMine('wandern') ? 'wandern' : 'trail'); return refreshRoutes(); }); check('Auch für Wege zu Fuß', await z.evaluate(() => !!document.querySelector('[data-time]')));
  check('Kurze Stücke ohne Namen stehen nicht in der Liste', await z.evaluate(() => ![...ROUTES.values()].some((r) => r.kind === 's' && !isBuilt(r) && !r.name && !r.ref && !(r.from && r.to) && r.gain < 300 && inList(r))));
  await z.context().close();
  check('Keine Fehler im Browser', !errors.length, errors.join(' | '));
  await b.close(); server.close(); console.log(bad ? bad + ' Fehler' : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
})();
