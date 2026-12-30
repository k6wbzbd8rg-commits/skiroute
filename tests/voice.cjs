/* Prüft die Sprachansagen mit einer nachgestellten Stimme: node tests/voice.cjs (Bilder mit SHOTS=ordner)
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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE', permissions: ['geolocation'], geolocation: { longitude: 12.19, latitude: 47.5 } });
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await ctx.addInitScript(() => {
    window.SAID = []; window.VOICES = [{ lang: 'de-DE', localService: true }];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { value: { pending: false, getVoices: () => window.VOICES, speak: (u) => window.SAID.push(u.text), cancel: () => window.SAID.push('#still') } });
    navigator.geolocation.watchPosition = () => 1;
    if (!localStorage.getItem('sr.profile')) localStorage.setItem('sr.profile', JSON.stringify({ onboarded: true, area: 'ski', apps: { ski: { on: true }, tour: { on: true } } }));
  });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  const said = () => page.evaluate(() => window.SAID.splice(0).filter((s) => s !== '#still'));
  await page.goto(base); await page.waitForFunction(() => mapReady && PLACES, null, { timeout: 60000 });

  /* Geplante Skirunde */
  const plan = () => page.evaluate(async () => {
    closeDialog(); area = 'ski'; planQ = { area, place: { name: 'SkiWelt', c: SKI_AREAS.find((a) => a[0] === 'SkiWelt')[1] }, level: 2, hours: 3, prefs: ['explore'], start: null, seed: 1, starts: null };
    selected = null; await runPlan(); startNav(selected); return selected.steps.map((s) => ({ k: s.k, name: s.name }));
  });
  const steps = await plan();
  check('Knopf vor dem Start, anfangs aus', (await page.textContent('[data-voice]')).includes('aus'));
  /* Entlang der Route laufen, ohne auf die Uhr zu warten */
  const walk = () => page.evaluate(async () => {
    const r = rec.route; let t = Date.now();
    for (let i = 0; i < r.ll.length; i++) { t += 4000; rec.kf = null; await onPos({ coords: { longitude: r.ll[i][0], latitude: r.ll[i][1], accuracy: 5 }, timestamp: t }, r.alts?.[i] ?? 1000); }
  });
  const begin = async () => { await page.click('#rStart'); await page.waitForFunction(() => rec || !$('dlg').hidden); while (!(await page.evaluate(() => !!rec))) { if (await page.isVisible('#lawGo')) await page.click('#lawGo'); /* ohne Lagebericht fragt die App nach */ await page.waitForTimeout(200); } };
  const stop = async () => { await page.click('#rStop'); await page.click('#rStop'); await page.waitForSelector('#dOk'); await page.click('#dOk'); };
  await begin(); await walk(); check('Ausgeschaltet bleibt es still', !(await said()).length); await stop();

  await page.evaluate(() => showTab('map')); await plan(); await page.click('[data-voice]');
  check('Einschalten sagt es an', (await said()).join() === 'Sprachansagen sind an'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/ansage-start.png' });
  await begin(); await said(); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/ansage-unterwegs.png' });
  await walk(); let l = await said(); const lifts = steps.filter((s) => s.k === 'lift' && s.name);
  check('Jedes Stück einmal, höchstens', l.length >= steps.length * 0.7 && l.length <= steps.length + 2, `${l.length} Ansagen, ${steps.length} Stücke`);
  check('Lifte werden genannt', lifts.length && lifts.every((s) => l.some((x) => x.includes(s.name))), l[0]);
  check('Nichts Unlesbares', l.every((x) => !/[↑↓→·⚠]|\p{Extended_Pictographic}|undefined/u.test(x)));
  check('Ziel wird angesagt', l.at(-1) === 'Du bist am Ziel.', l.at(-1));
  await page.evaluate(() => alarm('hz', 'Steinschlag voraus')); await page.waitForTimeout(1700); check('Warnung wird gesprochen', (await said()).includes('Steinschlag voraus')); await page.click('#alarmOk');
  await stop();

  /* Fehlt die Stimme, bleibt es aus und die App sagt warum */
  await page.evaluate(() => { showTab('map'); setVoice(false); VOICES = [{ lang: 'en-US' }]; }); await plan(); await said(); await page.click('[data-voice]');
  check('Ohne passende Stimme: Hinweis', !(await page.evaluate(() => voiceOn())) && (await page.textContent('#toast')).includes('keine Stimme') && !(await said()).length);

  /* GipfelRoute: Kilometer */
  await page.evaluate(() => store.set('sr.voice', true)); await page.goto(base + 'touren/'); await page.waitForFunction(() => mapReady && lastList.length > 0, null, { timeout: 60000 });
  const km = await page.evaluate(() => { const r = lastList.filter((x) => x.len > 3000 && x.len < 8000)[0]; if (r) startNav(r); return r && r.len / 1000; });
  await begin(); await said(); await walk(); l = await said();
  check('Skitour: jeder Kilometer und das Ziel', l.length >= Math.floor(km) && l.length <= km + 3 && l.at(-1) === 'Du bist am Ziel.', `${km?.toFixed(1)} km: ${l.join(' | ')}`);
  check('Keine Skriptfehler', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
