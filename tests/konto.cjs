/* Test der Konten: node tests/konto.cjs
   Braucht Playwright mit Chromium und ein laufendes Postgres (Zugang über PGHOST, PGPORT, PGUSER; der Nutzer muss Superuser sein).
   Die Datenbank ist echt: konto/datenbank.sql wird eingespielt und jede Anfrage läuft mit den Rechten des Nutzers.
   Nachgebaut sind nur die Anmeldung und die Web-Schnittstelle von Supabase. */
const http = require('http'), fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), DB = 'skiroute_konto_test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
const psql = (sql, db = DB) => new Promise((res, rej) => {
  const p = spawn('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', db]); let o = '', e = '';
  p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (e += d));
  p.on('close', (c) => (c ? rej(Object.assign(new Error(e), { code: (/ERROR:\s+(\w{5}):/.exec(e) || [])[1] })) : res(o.trim()))); p.stdin.end(sql);
});
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

/* Nachbau von Supabase */
let offline = false, refreshes = 0; const codes = new Map(), access = new Map(), refresh = new Map(); let nr = 0;
const grant = (u) => { const a = 'a' + ++nr, r = 'r' + nr; access.set(a, u); refresh.set(r, u); return { access_token: a, refresh_token: r, expires_in: 3600, user: u }; };
async function supa(m, u, h, body) {
  const p = u.pathname;
  if (h.apikey !== 'sb_publishable_test') return [401, { message: 'No API key' }];
  if (p === '/auth/v1/otp') { codes.set(body.email, '123456'); return [200, {}]; }
  if (p === '/auth/v1/verify') {
    if (codes.get(body.email) !== body.token || body.type !== 'email') return [403, { error_code: 'otp_expired' }];
    codes.delete(body.email);
    const id = await psql(`insert into auth.users(email) values (${q(body.email)}) on conflict (email) do update set email = excluded.email returning id`);
    return [200, grant({ id, email: body.email })];
  }
  if (p === '/auth/v1/token') { const x = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); refreshes++; return x ? [200, grant(x)] : [400, { error_code: 'refresh_token_not_found' }]; }
  const token = (h.authorization || '').slice(7), user = access.get(token);
  if (token && !user) return [401, { code: 'PGRST301' }];
  if (p === '/auth/v1/logout') { access.delete(token); return [204]; }
  const role = user ? `set local role authenticated; set local request.jwt.claim.sub = ${q(user.id)};` : 'set local role anon;';
  const g = u.searchParams; let sql;
  const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(p)?.[1];
  if (fn) sql = `select to_json(public.${fn}(${Object.entries(body).map(([k, v]) => `${k} => ${typeof v === 'number' ? v : q(typeof v === 'string' ? v : JSON.stringify(v))}`)}));`;
  else {
    const tab = p.split('/').pop();
    if (m === 'GET') {
      const ids = /^in\.\((.*)\)$/.exec(g.get('id') || '');
      sql = `select coalesce(json_agg(x), '[]') from (select ${g.get('select')} from public.${tab} ${ids ? `where id in (${ids[1].split(',').map(q)}) ${g.get('deleted') === 'is.false' ? 'and deleted is false' : ''}` : ''} ${g.get('order') ? 'order by ' + g.get('order') : ''} ${g.get('limit') ? `limit ${+g.get('limit')} offset ${+g.get('offset')}` : 'limit 1000'}) x;`;
    } else {
      const cols = Object.keys(body), keys = g.get('on_conflict');
      sql = `insert into public.${tab}(${cols}) select ${cols} from json_populate_record(null::public.${tab}, ${q(JSON.stringify(body))}) on conflict (${keys}) do ${/merge/.test(h.prefer) ? 'update set ' + cols.map((c) => `${c} = excluded.${c}`) : 'nothing'};`;
    }
  }
  try { const o = await psql(`begin; ${role} ${sql} commit;`); return m === 'GET' || (fn && o) ? [200, JSON.parse(o)] : [201]; } catch (e) { return [e.code === '42501' ? (user ? 403 : 401) : 400, { code: e.code, message: e.message }]; }
}
const server = http.createServer((rq, s) => {
  const u = new URL(rq.url, 'http://x');
  if (/^\/(auth|rest)\//.test(u.pathname)) {
    if (offline) return rq.socket.destroy();
    let b = ''; rq.on('data', (d) => (b += d)).on('end', async () => { const [c, d] = await supa(rq.method, u, rq.headers, b ? JSON.parse(b) : null); s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(d === undefined ? '' : JSON.stringify(d)); });
    return;
  }
  const f = path.join(ROOT, decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
const mk = (id, n = 20, day = 0) => ({ id, area: 'ski', name: 'Tour ' + id, date: 1.76e12 + day * 864e5, dur: 36e5, dist: 9000, up: 10, down: 900, vmax: 12, runs: 3, lifts: 2, pts: Array.from({ length: n }, (_, i) => [10.12345, 46.12345, 1500, 1.7e12 + i]) });

(async () => {
  execFileSync('psql', ['-X', '-q', '-d', 'postgres', '-c', `drop database if exists ${DB}`, '-c', `create database ${DB}`], { stdio: ['ignore', 'ignore', 'inherit'] });
  await psql(`do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
    create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text unique);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;`);
  const setup = fs.readFileSync(path.join(ROOT, 'konto/datenbank.sql'), 'utf8');
  await psql(setup); await psql(setup); check('Datenbank lässt sich zweimal einrichten', true);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const on = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').replace(/supabaseUrl: '[^']*'/, `supabaseUrl: '${base}'`).replace(/supabaseKey: '[^']*'/, "supabaseKey: 'sb_publishable_test'").replace(/betreiber: \{.*\}/, "betreiber: { name: 'Test Person', anschrift: 'Weg 1', email: 'a@b.de' }");
  const off = on.replace('sb_publishable_test', '');
  const browser = await chromium.launch(), errors = [];
  const phone = async (tours, config = on, profile = { onboarded: true, area: 'ski', levels: { ski: 3 }, apps: { ski: { on: true }, tour: { on: true } } }) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'de-DE' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: config }));
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + 'recht.html');
    await page.evaluate(([tr, p]) => { if (tr) localStorage.setItem('sr.tours', JSON.stringify(tr)); if (p) localStorage.setItem('sr.profile', JSON.stringify(p)); }, [tours, profile]);
    await page.goto(base); await page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady, null, { timeout: 60000 }); return page;
  };
  const code = async (page, email) => {
    await page.fill('#acMail', email); await page.click('#acSend'); await page.waitForSelector('#acCode');
    await page.fill('#acCode', '999999'); await page.click('#acGo'); await page.waitForFunction(() => !$('toast').hidden && $('toast').textContent === t('acBadCode'));
    await page.fill('#acCode', '123456'); await page.click('#acGo'); await page.waitForFunction(() => session() && !session().dead && sync.state && sync.state !== 'busy' && !syncing, null, { timeout: 20000 });
  };
  const login = async (page, email) => { await page.click('#tabs [data-t="profile"]'); await page.click('#acIn'); await code(page, email); };
  const ids = (page) => page.evaluate(() => store.get('sr.tours', []).map((x) => x.id).join());
  const count = (sql) => psql(sql).then(Number);
  const shot = async (page, n) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };

  const p0 = await phone([mk('t1')], off); await p0.click('#tabs [data-t="profile"]');
  check('Nicht eingerichtet: keine Anmeldung zu sehen', !(await p0.$('#acCard')) && (await ids(p0)) === 't1'); await p0.context().close();

  /* Erste Anmeldung: vorhandene Touren wandern mit */
  const a = await phone([mk('t2', 20, 1), mk('t1')]);
  check('Texte in allen Sprachen', await a.evaluate(() => Object.values(I18N).every((v) => v.length === LANGS.length && v.every(Boolean))));
  await a.click('#tabs [data-t="profile"]'); await shot(a, 'abgemeldet'); await a.click('#acIn'); await shot(a, 'email'); await a.click('#acX');
  await login(a, 'a@test.de'); await a.waitForTimeout(300); await shot(a, 'angemeldet');
  check('Alte Touren im Konto und weiter auf dem Handy', (await count('select count(*) from tours')) === 2 && (await ids(a)) === 't2,t1', await a.textContent('#acState'));
  check('Inhalt unverändert', JSON.stringify(JSON.parse(await psql("select data from tours where id='t1'")).pts) === JSON.stringify(mk('t1').pts));

  /* Zweites Handy, über „Ich habe schon ein Konto“ beim ersten Start */
  const b = await phone(null, on, null); await b.click('#oAcc'); await code(b, 'a@test.de');
  await b.waitForFunction(() => $('dlg').hidden, null, { timeout: 5000 }).catch(() => {});
  check('Zweites Handy bekommt Touren und Können', (await ids(b)) === 't2,t1' && await b.evaluate(() => levelOf('ski') === 3 && area === 'ski' && isOnboarded() && $('dlg').hidden));

  /* Neue Tour ohne Netz, später gesichert */
  offline = true;
  await b.evaluate((x) => { saveTours([x, ...store.get('sr.tours', [])]); profile.name = 'Neu'; profile.levels.ski = 4; saveProfile(); return syncNow(); }, mk('t3', 20, 2));
  check('Ohne Netz: Tour bleibt auf dem Handy', (await ids(b)) === 't3,t2,t1' && await b.evaluate(() => sync.state === 'err'));
  await b.click('#tabs [data-t="profile"]'); await b.click('#acOut'); await b.click('#acYes'); await b.waitForFunction(() => $('toast').textContent === t('acLogoutNo') && !$('acYes').disabled);
  check('Ohne Netz: Abmelden verweigert, nichts verloren', (await ids(b)) === 't3,t2,t1'); await b.click('#acX');
  offline = false; await b.evaluate(() => syncNow());
  await a.evaluate(() => { store.set('sr.hazards', [{ k: 'other', c: [10, 47], at: 5 }]); return syncNow(); });
  check('Beide Handys gleich, beide Änderungen da', (await ids(a)) === 't3,t2,t1' && await a.evaluate(() => profile.name === 'Neu' || profile.levels.ski === 3) && (await count("select count(*) from settings where data ? 'sr.hazards'")) === 1);

  /* Kürzen und Löschen gelten auch im Konto und auf dem anderen Handy */
  await b.evaluate(() => syncNow());
  offline = true;
  await b.evaluate(async ([k, d]) => { const l = [d, k, ...store.get('sr.tours', [])]; saveTours(l); await syncNow(); }, [mk('k1', 20, 5), mk('d1', 20, 6)]);
  offline = false; await b.evaluate(() => syncNow()); await a.evaluate(() => syncNow());
  check('Beide neuen Touren auf beiden Handys', (await ids(a)).startsWith('d1,k1,'));
  offline = true;
  await b.evaluate(async () => { trimDialog(localTour('k1'), 0, 4); $('dTrim').click(); openTour(localTour('d1')); $('dDel').click(); $('dDel').click(); await syncNow(); });
  check('Ohne Netz gemerkt', await b.evaluate(() => Object.keys(queued()).length === 2));
  offline = false; await b.evaluate(() => syncNow());
  const k1 = (page) => page.evaluate(() => store.get('sr.tours', []).find((x) => x.id === 'k1').pts.length);
  check('Gelöschte Tour kommt nicht zurück, Inhalt online weg', !(await ids(b)).includes('d1') && (await psql("select data::text || deleted from tours where id='d1'")) === '{}true');
  check('Gekürzte Tour online gekürzt', (await count("select jsonb_array_length(data->'pts') from tours where id='k1'")) === 5 && (await k1(b)) === 5 && await b.evaluate(() => !Object.keys(queued()).length));
  await a.evaluate(() => syncNow());
  check('Anderes Handy übernimmt beides', !(await ids(a)).includes('d1') && (await k1(a)) === 5);
  await a.evaluate(() => { store.set('sr.tours', store.get('sr.tours', []).filter((x) => x.id !== 'k1')); return syncNow(); });
  check('Nur auf dem Gerät verlorene Tour kommt zurück', (await ids(a)).startsWith('k1,') && (await count("select count(*) from tours where id='k1' and not deleted")) === 1);
  await a.evaluate(() => { dropTours(new Set(['k1'])); tourDeleted('k1'); return syncNow(); }); await psql("delete from tours where id in ('k1','d1')"); // aufräumen für die nächsten Prüfungen
  await a.evaluate(() => syncNow()); await b.evaluate(() => { dropTours(new Set(['k1'])); return syncNow(); });

  /* Zwei Fenster auf demselben Handy, eins davon GipfelRoute, gleichen gleichzeitig ab */
  const b2 = await b.context().newPage(); b2.on('pageerror', (e) => errors.push(e.message)); await b2.goto(base + 'touren/'); await b2.waitForFunction(() => mapReady, null, { timeout: 60000 });
  check('Zweite App: schon angemeldet und eingerichtet', await b2.evaluate(() => APP.id === 'tour' && !!session() && isOnboarded() && $('dlg').hidden));
  await b2.click('#tabs [data-t="profile"]'); check('Zweite App: Konto und Impressum erreichbar', !!(await b2.$('#acOut')) && (await b2.$eval('#acCard a', (x) => x.href)) === base + 'recht.html');
  await b.evaluate((x) => saveTours([x, ...store.get('sr.tours', [])]), mk('w1', 20, 7));
  await b2.evaluate(() => { profile.name = 'Fenster 2'; saveProfile(); });
  const both = await Promise.all([b, b2].map((p) => p.evaluate(() => syncNow())));
  await b.evaluate(() => { profile.levels.wandern = 4; saveProfile(); return syncNow(); });
  check('Zwei Fenster: beide abgeglichen, keine Änderung verloren', both.every(Boolean) && (await count("select count(*) from tours where id='w1'")) === 1 && (await b2.evaluate(() => { const p = store.get('sr.profile', {}); return p.name === 'Fenster 2' && p.levels.wandern === 4 && profile.levels.wandern === 4; })));
  await b2.evaluate(() => { dropTours(new Set(['w1'])); tourDeleted('w1'); return syncNow(); }); check('Löschen im zweiten Fenster gilt', !(await ids(b)).includes('w1'));
  check('Geräte-Angaben bleiben auf dem Gerät', (await count("select count(*) from settings where data->'profile' ?| array['apps','geo','area','splitNew']")) === 0);
  await b2.close(); await psql("delete from tours where id='w1'"); await a.evaluate(() => syncNow());

  /* Abgelaufener Zugang wird erneuert, auch bei zwei Anfragen gleichzeitig nur einmal */
  access.clear(); const before = refreshes;
  check('Zugang erneuert sich', await a.evaluate(() => Promise.all([my('/rest/v1/settings?select=rev'), my('/rest/v1/tours?select=id')]).then(() => syncNow())) && refreshes === before + 1, refreshes - before);
  access.clear(); refresh.clear(); await a.evaluate(() => syncNow()); await a.click('#tabs [data-t="profile"]');
  check('Zugang ungültig: Touren bleiben, Hinweis zum Anmelden', (await ids(a)) === 't3,t2,t1' && !!(await a.$('#acIn')));

  /* Anderer Mensch am selben Handy */
  await a.evaluate((x) => saveTours([x, ...store.get('sr.tours', [])]), mk('t9', 20, 9));
  await login(a, 'b@test.de');
  check('Anderes Konto sieht nur eigene Touren', (await ids(a)) === 't9' && (await count("select count(*) from tours t join auth.users u on u.id=t.user_id where u.email='b@test.de'")) === 1, await ids(a));
  const uidA = await psql("select id from auth.users where email='a@test.de'");
  const foreign = await a.evaluate(async (uid) => { const r = []; for (const f of [() => my('/rest/v1/tours?on_conflict=user_id,id', { method: 'POST', body: { user_id: uid, id: 'x1', data: {} } }), () => cloud('/rest/v1/tours?select=id'), () => cloud('/rest/v1/rpc/delete_account', { method: 'POST', body: {} })]) r.push(await f().then(() => 'offen', () => 'gesperrt')); r.push((await my('/rest/v1/tours?select=id')).length); return r.join(); }, uidA);
  check('Fremde Daten gesperrt', foreign === 'gesperrt,gesperrt,gesperrt,1', foreign);

  /* Abmelden */
  await a.click('#acOut'); await Promise.all([a.waitForEvent('load'), a.click('#acYes')]); await a.waitForFunction(() => typeof store !== 'undefined' && !store.get('sr.session', null) && mapReady, null, { timeout: 60000 });
  check('Abmelden räumt das Handy auf, Konto behält alles', (await ids(a)) === '' && (await count('select count(*) from tours')) === 4);
  const a2 = await a.context().newPage(); await a2.goto(base + 'touren/'); await a2.waitForFunction(() => mapReady, null, { timeout: 60000 });
  const again = a2.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
  await login(a, 'a@test.de'); check('Anmelden lädt die andere App neu', await again); await a2.close(); check('Wieder anmelden bringt alles zurück', (await ids(a)) === 't3,t2,t1');

  /* Konto löschen */
  await a.click('#acDel'); await a.click('#acYes'); await a.waitForFunction(() => $('toast').textContent === t('acDeleted'));
  check('Konto gelöscht, Touren noch auf dem Handy, andere Konten unberührt', (await count('select count(*) from tours')) === 1 && (await count('select count(*) from settings')) === 1 && (await ids(a)) === 't3,t2,t1');

  /* Viele große Touren auf ein neues Handy */
  const uidB = await psql("select id from auth.users where email='b@test.de'");
  await psql(`insert into tours(user_id,id,data) select ${q(uidB)}, 'g'||n, jsonb_set(jsonb_set(${q(JSON.stringify(mk('g', 3000)))}::jsonb,'{id}',to_jsonb('g'||n)),'{date}',to_jsonb(1700000000000+n*86400000::bigint)) from generate_series(1,120) n`);
  const c = await phone(null, on); await login(c, 'b@test.de');
  check('121 große Touren passen aufs Handy', await c.evaluate(() => sync.state === 'ok' && store.get('sr.tours', []).length === 121 && store.get('sr.tours', []).every((x) => x.id === 't9' || x.pts.length > 40)), await c.evaluate(() => sync.state + ' ' + store.get('sr.tours', []).length));
  check('Volle Auflösung bleibt im Konto', (await count("select min(jsonb_array_length(data->'pts')) from tours where id like 'g%'")) === 3000);
  await c.goto(base + 'recht.html'); await c.context().close();

  /* Freunde und Wettbewerbe: Anna, Ben und Cem mit Skitagen in Ischgl (10.30, 46.98), Ben auch in der SkiWelt */
  const now = Date.now(), run = (id, day, lon, lat, hm, sim) => { const t = now - day * 864e5; return { ...mk(id), date: t, sim, runVert: hm, segs: [{ k: 'lift', t0: t, t1: t + 5e5, hm }, { k: 'run', t0: t + 6e5, t1: t + 9e5, hm }], pts: Array.from({ length: 10 }, (_, i) => [lon, lat, 2000, t + i * 1e5]) }; };
  const prof = (name) => ({ name, onboarded: true, area: 'ski', levels: { ski: 3 }, apps: { ski: { on: true }, tour: { on: true } } });
  const log = (page) => page.evaluate(() => { closeDialog(); showTab('log'); }), again2 = (page) => page.evaluate(() => syncNow());
  const said = (page, k) => page.waitForFunction((k) => !$('toast').hidden && $('toast').textContent === t(k), k, { timeout: 10000 });
  const off0 = await phone([run('x1', 0, 10.3, 46.98, 900)], off, prof('Ohne')); await log(off0); await off0.waitForSelector('#soCard');
  check('Ohne Konten: eigene Höhenmeter je Skigebiet, kein Wettbewerb', /Ischgl/.test(await off0.textContent('#soCard')) && /900/.test(await off0.textContent('#soCard')) && !(await off0.$('#soCard button')) && !(await off0.$('#soOff'))); await shot(off0, 'gebiete-ohne-konto'); await off0.context().close();
  const an = await phone([run('a1', 0, 10.3, 46.98, 3000), run('a2', 0, 10.3, 46.98, 1500), run('a3', 0, 10.3, 46.98, 9999, true)], on, prof('Anna Echt')); await login(an, 'anna@test.de');
  const be = await phone([run('b1', 0, 10.3, 46.98, 5000), run('b2', 0, 12.24, 47.47, 800)], on, prof('Ben Echt')); await login(be, 'ben@test.de');
  const ce = await phone([run('c1', 0, 10.3, 46.98, 90000)], on, prof('Cem Echt')); await login(ce, 'cem@test.de');
  check('Nur angemeldet: nichts geteilt', (await count('select count(*) from people')) === 0);
  const join = async (page, nick) => {
    await log(page); await page.click('#soCard [data-comp="ischgl-silvretta-arena"]'); await page.waitForSelector('#soGo'); await page.click('#soGo'); await page.click('#soYes'); await page.waitForSelector('#soNick');
    await page.fill('#soNick', 'x@y.de'); await page.click('#soYes'); await said(page, 'soBadNick'); await page.fill('#soNick', nick); await page.click('#soYes'); await said(page, 'soAge');
    await page.check('#soAge'); await page.waitForTimeout(100); await shot(page, 'beitreten'); await page.click('#soYes'); await page.waitForSelector('#soLv');
  };
  await join(an, 'Pistenanna'); await join(be, 'Benni'); await join(ce, 'Turbo');
  const sum = (mail) => count(`select coalesce(sum(s.down),0) from scores s join auth.users u on u.id=s.user_id where u.email='${mail}'`);
  check('Stand stimmt, simulierte Tour zählt nicht', (await sum('anna@test.de')) === 4500 && (await sum('ben@test.de')) === 5000);
  check('Höchstens 15.000 am Tag', (await sum('cem@test.de')) === 15000);
  await an.click('#soX'); await again2(an); await an.click('#soCard [data-comp="ischgl-silvretta-arena"]'); await an.waitForSelector('#soLv');
  const names = await an.$$eval('#dlgBody .rank li', (l) => l.map((x) => x.querySelector('b').textContent + x.querySelector('span').firstChild.textContent)); check('Rangliste mit Spitznamen', names.join() === '1Turbo,2Benni,3Pistenanna (Du)', names.join()); await shot(an, 'wettbewerb');
  const raw = await an.evaluate(() => rpc('comp_list', { p_resort: 'ischgl-silvretta-arena' })); check('Liste verrät weder echte Namen noch Tage', !/Echt|@|20\d\d-/.test(JSON.stringify(raw)));

  /* Anfrage aus der Liste, Annehmen, Anfeuern */
  await an.click('#dlgBody .rank li:nth-child(2) [data-p]'); await shot(an, 'person'); await an.click('#soAsk'); await said(an, 'soSent');
  await again2(be); await log(be); check('Anfrage zeigt nur den Spitznamen', /Pistenanna/.test(await be.textContent('.soask')) && !(await be.textContent('#frCard')).includes('Anna Echt'));
  await be.waitForTimeout(200); await shot(be, 'anfrage'); await be.click('[data-yes]'); await be.waitForFunction(() => liveFriends().length === 1);
  await again2(an); await an.evaluate(() => closeDialog()); await log(an);
  const fr = async (page) => page.$$eval('#frCard .rank li', (l) => l.map((x) => x.querySelector('span').firstChild.textContent + ' ' + x.querySelector('.v').textContent)); await an.click('[data-by="down"]');
  check('Freunde: Platz 1 und 2 mit echtem Namen', (await fr(an)).join() === 'Ben Echt 5.800 m,Anna Echt (Du) 4.500 m', (await fr(an)).join());
  await be.evaluate((x) => { saveTours([x, ...readTours()]); return syncNow(); }, run('b3', 0, 10.3, 46.98, 700)); await again2(an); check('Stand der Freunde aktualisiert sich von selbst', (await fr(an))[0] === 'Ben Echt 6.500 m');
  await be.evaluate(() => { dropTours(new Set(['b3'])); tourDeleted('b3'); return syncNow(); }); check('Gelöschte Tour zählt nicht mehr', (await sum('ben@test.de')) === 5000);
  await an.click('#frCard [data-pid]'); await an.click('[data-ch="race"]'); await an.waitForFunction(() => $('toast').textContent === t('soCheered', { n: 'Ben Echt' })); await an.click('[data-ch="bravo"]'); await said(an, 'soCheerMax'); await an.click('#soX');
  await again2(be); check('Gruß kommt an', /Anna Echt.*Ich hol dich ein/.test(await be.textContent('.cheer'))); await be.waitForTimeout(200); await shot(be, 'freunde');

  /* Einladungslink verbindet sofort */
  const link = await an.evaluate(async () => { let u; navigator.share = async (d) => { u = d.url; }; await invite(); return u; });
  await ce.evaluate(() => closeDialog()); await ce.evaluate((h) => openLink(h), link); await ce.click('#frYes'); await ce.waitForFunction(() => liveFriends().length === 1, null, { timeout: 15000 });
  check('Einladungslink: beide befreundet', (await ce.evaluate(() => liveFriends()[0].name)) === 'Anna Echt' && (await count("select count(*) from friends where state='yes'")) === 2 && (await ce.evaluate(() => allFriends().length)) === 1);

  /* Live-Standort: Anna mit Ben und Cem befreundet */
  const at = (page, lon, lat) => page.context().setGeolocation({ longitude: lon, latitude: lat, accuracy: 8 }); // Ben steht 1,1 km nördlich von Anna
  for (const [p, lat] of [[an, 46.98], [be, 46.99], [ce, 46.98]]) { await p.context().grantPermissions(['geolocation']); await at(p, 10.3, lat); await p.evaluate(() => closeDialog()); await again2(p); }
  const tick = (page) => page.evaluate(async () => { for (let i = 0; i < 40 && (!liveFix || liveBusy); i++) await new Promise((r) => setTimeout(r, 100)); await liveTick(); return liveNow().map((f) => f.name + ' ' + metres(f.m)).join(); });
  const moved = async (page, lat) => { await at(page, 10.3, lat); await page.waitForFunction((lat) => liveFix && Math.abs(liveFix.c[1] - lat) < 1e-6, lat, { timeout: 10000 }); }; // die laufende Ortung meldet den neuen Punkt von selbst
  const shareLive = async (page, who) => { await log(page); await page.click('#frLive'); await page.click('#liGo'); await said(page, 'liNobody'); await page.locator('label.row', { hasText: who }).locator('input').check(); await page.click('#liGo'); await said(page, 'soAge'); await page.check('#liAge'); await page.waitForTimeout(100); await shot(page, 'live-start'); await page.click('#liGo'); await page.waitForFunction(() => liveOn() && $('dlg').hidden); };
  check('Live: anfangs aus, keine Ortung', (await count('select count(*) from live')) === 0 && await an.evaluate(() => !liveOn() && liveWatch === null));
  await shareLive(an, 'Ben Echt'); check('Live einseitig: niemand sieht etwas', (await tick(an)) === '' && (await be.evaluate(() => rpc('live_put', { p_lon: 10.3, p_lat: 46.98 }))) === null);
  await again2(be); await log(be); check('Ben erfährt, dass Anna mit ihm teilt', /teilt den Live-Standort mit dir/.test(await be.textContent('#frCard')));
  await shareLive(be, 'Anna Echt'); check('Live gegenseitig: Ben sieht Anna', (await tick(be)) === 'Anna Echt 1,1 km', await tick(be)); check('Anna sieht Ben', (await tick(an)) === 'Ben Echt 1,1 km');
  await an.evaluate(() => { showTab('map'); map.jumpTo({ center: [10.3, 46.985], zoom: 12.5 }); }); await an.waitForTimeout(800); await shot(an, 'live-karte');
  check('Freund als Markierung auf der Karte', (await an.textContent('.mk-friend')) === 'Ben Echt' && await an.isVisible('#bLive.on')); await an.click('#bLive'); await shot(an, 'live-liste'); await an.evaluate(() => closeDialog());
  await ce.evaluate(async (p) => { await rpc('live_start', { p_pids: [p], p_hours: 99 }); }, await psql("select pid from people p join auth.users u on u.id=p.user_id where email='anna@test.de'"));
  check('Nicht ausgewählt: Cem sieht Anna nicht, höchstens 8 Stunden', (await ce.evaluate(() => rpc('live_put', { p_lon: 10.3, p_lat: 46.98 }))).length === 0 && (await count("select count(*) from live where until > now() + interval '8 hours'")) === 0);
  check('Einzelheiten nur für die Beteiligten gesperrt', (await an.evaluate(() => my('/rest/v1/live?select=*').then(() => 'offen', (e) => e.status))) === 403);
  await moved(be, 47.2); await tick(be); check('Zu weit weg: nicht zu sehen', (await tick(an)) === '');
  await moved(be, 46.99); await tick(be);
  await psql("update live set at = now() - interval '6 minutes' where lat between 46.985 and 46.995"); check('Alter Punkt: nicht mehr zu sehen', (await tick(an)) === '');
  await tick(be); check('Wieder online: wieder zu sehen', (await tick(an)) === 'Ben Echt 1,1 km');
  await be.click('#frLive'); await be.click('#liOff'); await be.waitForFunction(() => liveWatch === null); await be.waitForTimeout(500);
  check('Beenden löscht den Punkt sofort', (await count("select count(*) from live l join auth.users u on u.id=l.user_id where email='ben@test.de'")) === 0 && (await tick(an)) === '' && !(await an.$('.mk-friend')));
  await psql("update live set until = now() - interval '1 second'"); await an.evaluate(() => liveTick()); check('Zeit abgelaufen: Ortung aus', await an.evaluate(() => !liveOn() && liveWatch === null));
  await ce.evaluate(() => rpc('live_stop'));

  /* Ablehnen, Melden, Blockieren, fremder Zugriff */
  const pid = (m) => psql(`select pid from people p join auth.users u on u.id=p.user_id where email='${m}@test.de'`), P = { an: await pid('anna'), be: await pid('ben'), ce: await pid('cem') };
  const R = (page, f, b) => page.evaluate(([f, b]) => rpc(f, b).then((x) => x ?? 'ok', (e) => 'Fehler ' + e.status), [f, b]);
  await R(ce, 'friend_ask', { p_pid: P.be }); await R(be, 'friend_drop', { p_pid: P.ce }); await R(ce, 'friend_ask', { p_pid: P.be });
  check('Abgelehnt bleibt abgelehnt', (await R(be, 'social_state', {})).asks.length === 0);
  await R(be, 'report', { p_pid: P.ce, p_why: 'cheat' }); await R(be, 'block', { p_pid: P.ce });
  check('Blockiert: gegenseitig unsichtbar, kein Gruß', !(await R(ce, 'comp_list', { p_resort: 'ischgl-silvretta-arena' })).rows.some((x) => x.nick === 'Benni') && !(await R(be, 'comp_list', { p_resort: 'ischgl-silvretta-arena' })).rows.some((x) => x.nick === 'Turbo') && (await R(ce, 'cheer', { p_pid: P.be, p_kind: 'bravo' })) === false && (await count("select count(*) from reports where nick='Turbo'")) === 1);
  await R(ce, 'social_off', {}); await R(ce, 'social_put', { p_name: 'Cem', p_fid: 'abcdefgh1', p_season: raw && (await R(be, 'social_state', {})).season, p_days: 1, p_down: 1, p_up: 1 });
  check('Aus- und Einschalten umgeht keine Blockierung', (await R(ce, 'friend_code', { p_code: (await R(be, 'social_state', {})).me.code })) === false && (await R(be, 'social_state', {})).blocked.length === 1);
  await R(be, 'unblock', { p_pid: P.ce }); check('Blockierung aufheben', (await R(be, 'social_state', {})).blocked.length === 0);
  await psql(`insert into reports(who,whom,why) select u.id, (select user_id from people where pid='${P.be}'), 'name' from auth.users u where email in ('anna@test.de','cem@test.de','b@test.de')`);
  check('Drei Meldungen verbergen den Namen', (await R(an, 'comp_list', { p_resort: 'ischgl-silvretta-arena' })).rows[0].nick === '');
  const direct = await an.evaluate(async () => { const r = []; for (const x of ['people', 'friends', 'members', 'scores', 'reports', 'blocks', 'cheers']) r.push(await my(`/rest/v1/${x}?select=*`).then(() => 'offen', (e) => e.status)); r.push(await cloud('/rest/v1/rpc/comp_list', { method: 'POST', body: { p_resort: 'x' } }).then(() => 'offen', (e) => e.status)); r.push(await rpc('sr_nick', { u: session().uid }).then(() => 'offen', (e) => e.status)); return r.join(); });
  check('Kein direkter Zugriff auf Tabellen und Helfer', direct === '403,403,403,403,403,403,403,401,403', direct);

  /* Teilen beenden, Konto löschen */
  await log(an); await an.click('#soOff'); await an.click('#acYes'); await an.waitForFunction(() => !sharing());
  check('Teilen beenden löscht alles Geteilte, Touren bleiben', (await count(`select count(*) from people where pid='${P.an}'`)) === 0 && (await sum('anna@test.de')) === 0 && (await count("select count(*) from tours t join auth.users u on u.id=t.user_id where u.email='anna@test.de'")) === 3);
  await be.click('#tabs [data-t="profile"]'); await be.click('#acDel'); await be.click('#acYes'); await said(be, 'acDeleted'); check('Konto löschen entfernt auch Wettbewerbe', (await count('select count(*) from scores')) === 0);

  /* Gratis-Plätze und Abo. Bis hier lief alles ohne abo.sql, das darf die Sicherung nicht stören. */
  const aboSql = fs.readFileSync(path.join(ROOT, 'konto/abo.sql'), 'utf8'), had = await count("select count(distinct user_id) from tours where not deleted and coalesce(data->>'sim','') <> 'true'");
  await psql(aboSql); await psql(aboSql);
  check('Gratis-Plätze: frühere Nutzer sind zuerst dabei', had > 0 && (await count('select count(*) from founders')) === had && (await psql('select count(*) = max(no) from founders')) === 't', had);
  const sale = on.replace('verkauf: false', 'verkauf: true') + "\nwindow.aboBuy = (app) => { window.bought = app; };", tab = async (p) => { await p.click('#tabs [data-t="profile"]'); };
  const g = await phone([{ ...mk('sim1'), sim: true }], sale); await tab(g); await g.waitForFunction(() => !$('abCard').hidden);
  check('Ohne Anmeldung: freie Plätze sichtbar', (await g.textContent('#abCard')).includes(`Noch ${1000 - had} von 1.000`), await g.textContent('#abCard')); await shot(g, 'abo-plaetze');
  await login(g, 'gratis@test.de'); await g.waitForFunction(() => aboInfo());
  check('Nur Probefahrt: noch kein Platz, alles offen', await g.evaluate(() => !aboInfo().no && aboFree() && $('abCard').textContent.includes(t('abTour'))));
  await g.evaluate((x) => { saveTours([x, ...readTours()]); return syncNow(); }, mk('echt1', 20, 9));
  check('Erste echte Tour sichert den Platz', (await g.evaluate(() => aboInfo().no)) === had + 1 && (await g.textContent('#abCard')).includes(`Nr. ${had + 1}`)); await shot(g, 'abo-mitglied');
  await g.evaluate(() => { dropTours(new Set(['echt1'])); tourDeleted('echt1'); return syncNow(); }); await g.evaluate(() => syncNow());
  check('Platz bleibt auch ohne Tour', (await g.evaluate(() => aboInfo().no)) === had + 1);
  const abuse = await g.evaluate(async () => { const r = []; for (const [x, key, row] of [['founders', 'no', { no: 999 }], ['subs', 'user_id,app', { app: 'both', until: '2099-01-01' }]]) { r.push(await my(`/rest/v1/${x}?select=*`).then(() => 'offen', (e) => e.status)); r.push(await my(`/rest/v1/${x}?on_conflict=${key}`, { method: 'POST', body: { user_id: session().uid, ...row } }).then(() => 'offen', (e) => e.status)); } r.push(await cloud('/rest/v1/rpc/abo_state', { method: 'POST', body: {} }).then(() => 'offen', (e) => e.status)); return r.join(); });
  check('Niemand trägt sich selbst ein', abuse === '403,403,403,403,401', abuse);

  /* Letzter Platz: 12 gleichzeitig, nur einer bekommt ihn */
  await psql(`insert into founders(no) select generate_series(${had + 2}, 999); insert into auth.users(email) select 'r' || i || '@test.de' from generate_series(1, 12) i; insert into tours(user_id, id, data) select id, 'x', '{"pts": []}' from auth.users where email like 'r%@test.de'`);
  const race = (await psql("select id from auth.users where email like 'r%@test.de'")).split('\n');
  await Promise.all(race.map((id) => psql(`begin; set local role authenticated; set local request.jwt.claim.sub = '${id}'; select public.abo_state(); commit;`)));
  check('Genau 1.000 Plätze, auch bei gleichzeitigen Anfragen', (await count('select count(*) from founders')) === 1000 && (await count(`select count(*) from founders where user_id in (${race.map(q)})`)) === 1);

  /* Alle Plätze weg: neue Nutzer bekommen zwei Routen im Monat */
  const n = await phone([mk('n1')], sale), plan = async (two) => { await n.evaluate((two) => { planQ = null; showTab('map'); planDialog(); planQ.two = two; planQ.place = { name: SKI_AREAS[0][0], c: SKI_AREAS[0][1] }; drawPlanDialog(); $('pGo').click(); }, two); await n.waitForFunction(() => $('dlg').hidden || $('abX'), null, { timeout: 60000 }); return n.evaluate(() => (!$('dlg').hidden && $('abX') ? 'abo' : selected?.plan || $('pPdf') ? 'route' : '?')); };
  await login(n, 'neu@test.de'); await n.waitForFunction(() => aboInfo());
  check('Neuer Nutzer ohne Platz', await n.evaluate(() => !aboInfo().no && !aboInfo().left && !aboFree())); await shot(n, 'abo-voll');
  const two = await plan(true); await n.click('#abX'); const r3 = [await plan(false), await plan(false), await plan(false)];
  check('Zwei Gruppen nur mit Abo, dritte Route im Monat nur mit Abo', two === 'abo' && r3.join() === 'route,route,abo', [two, ...r3].join()); await shot(n, 'abo-auswahl');
  await n.click('[data-abo="both"]'); check('Kaufen wird mit dem gewählten Abo gestartet', (await n.evaluate(() => window.bought)) === 'both');
  const pay = (app, d) => psql(`insert into subs select id, '${app}', now() + interval '${d} days' from auth.users where email='neu@test.de' on conflict (user_id, app) do update set until = excluded.until`);
  await pay('tour', 30); await n.evaluate(() => syncNow()); check('Abo der anderen App gilt hier nicht', !(await n.evaluate(() => aboFree())));
  await pay('both', 30); await n.evaluate(() => syncNow()); check('Abo für beide Apps schaltet frei', (await n.evaluate(() => aboFree())) && (await plan(true)) === 'route');
  await pay('both', -8); await n.evaluate(() => syncNow()); check('Abgelaufenes Abo sperrt wieder', !(await n.evaluate(() => aboFree())));
  await g.evaluate(() => syncNow()); check('Gratis-Mitglied bleibt frei', await g.evaluate(() => aboFree()));
  const nk = await phone([mk('k9')], on); await nk.waitForFunction(() => aboInfo()); check('Verkauf aus: nichts gesperrt', await nk.evaluate(() => aboInfo().left === 0 && aboFree()));
  await g.click('#tabs [data-t="profile"]'); await g.click('#acDel'); await g.click('#acYes'); await said(g, 'acDeleted');
  check('Konto gelöscht: Platz wird nicht neu vergeben', (await psql(`select count(*) || ',' || count(*) filter (where no = ${had + 1} and user_id is null) from founders`)) === '1000,1');

  /* Familienabo: Käufer und 4 weitere Personen */
  {
  await psql(`insert into subs select id, 'family', now() + interval '300 days' from auth.users where email = 'neu@test.de'`); await n.evaluate(() => syncNow());
  await n.click('#tabs [data-t="profile"]'); check('Familienabo schaltet beim Käufer frei', (await n.evaluate(() => aboFree())) && (await n.textContent('#abCard')).includes('1 von 5'), await n.textContent('#abCard'));
  const fam = () => n.evaluate(() => aboInfo().family.code), famLink = (c) => '#s=' + Buffer.from(JSON.stringify(['a', c])).toString('base64url'), c1 = await fam();
  const as = (email, sql) => psql(`begin; set local role authenticated; set local request.jwt.claim.sub = '${ids2.get(email)}'; ${sql}; commit;`);
  const ids2 = new Map((await psql(`select email || ' ' || id from auth.users`)).split('\n').map((x) => x.split(' ')));
  check('Eigene und falsche Einladung', (await as('neu@test.de', `select public.abo_join('${c1}', 'x')`)) === 'own' && (await as('r1@test.de', `select public.abo_join('${'0'.repeat(32)}', 'x')`)) === 'bad');
  const m = await phone([mk('m1')], sale); await m.evaluate((h) => { location.hash = h; }, famLink(c1)); await m.waitForSelector('#abYes'); await shot(m, 'abo-einladung');
  await m.fill('#abMy', 'Mia'); await m.click('#abYes'); await code(m, 'mia@test.de'); await said(m, 'abJoined');
  check('Familie: mit Einladung und neuem Konto dabei', await m.evaluate(() => aboFree() && aboInfo().in && !!$('abOut')));
  const jn = await Promise.all([2, 3, 4, 5, 6].map((i) => as(`r${i}@test.de`, `select public.abo_join('${c1}', 'R${i}')`)));
  check('Familie: nie mehr als 5 Personen, auch gleichzeitig', jn.filter((x) => x === 'ok').length === 3 && jn.filter((x) => x === 'full').length === 2, jn.join());
  await n.evaluate(() => syncNow()); const ft = await n.textContent('#abCard'); check('Käufer sieht die Namen', ft.includes('5 von 5') && ft.includes('Mia') && !(await n.$('#abInv')), ft); await shot(n, 'abo-familie');
  await n.click('[data-fam]'); await n.click('[data-fam]'); await n.waitForFunction(() => aboInfo().family.people.length === 3);
  await m.evaluate(() => syncNow()); check('Entfernt: kein Abo mehr, alter Link ungültig', !(await m.evaluate(() => aboFree())) && (await as('r1@test.de', `select public.abo_join('${c1}', 'x')`)) === 'bad' && (await fam()) !== c1);
  await as('r1@test.de', `select public.abo_join('${await fam()}', 'x')`); const r1 = () => as('r1@test.de', `select public.abo_state() ->> 'subs'`), before = await r1();
  await as('r1@test.de', 'select public.abo_leave()'); check('Familie verlassen', before.includes('family') && (await r1()) === '[]', before);
  const other = (await psql(`select id from family limit 1`)); await as('r1@test.de', `select public.abo_leave('${other}')`); check('Nur der Käufer kann entfernen', (await psql(`select count(*) from family where id = '${other}'`)) === '1');
  check('Familie: Tabellen sind von außen zu', (await n.evaluate(async () => { const r = []; for (const x of ['families', 'family']) r.push(await my(`/rest/v1/${x}?select=*`).then(() => 'offen', (e) => e.status)); return r.join(); })) === '403,403');
  await psql(`update subs set until = now() - interval '8 days' where app = 'family'`); await n.evaluate(() => syncNow()); check('Familienabo abgelaufen: für alle zu Ende', !(await n.evaluate(() => aboFree())) && (await as('r1@test.de', `select public.abo_join('${await fam()}', 'x')`)) === 'bad');
  }

  await psql('drop function public.social_state()'); check('Alte Datenbank ohne Freunde: Sicherung läuft weiter', await ce.evaluate(() => syncNow()));
  const d = await phone(null, on); await d.goto(base + 'recht.html'); check('Impressum gefüllt', (await d.textContent('.adr')).includes('Test Person'));
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); await psql(`drop database ${DB}`, 'postgres'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
