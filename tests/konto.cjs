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
  if (p === '/rest/v1/rpc/delete_account') sql = 'select public.delete_account();';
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
  try { const o = await psql(`begin; ${role} ${sql} commit;`); return m === 'GET' ? [200, JSON.parse(o)] : [201]; } catch (e) { return [e.code === '42501' ? (user ? 403 : 401) : 400, { code: e.code, message: e.message }]; }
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
    await page.goto(base + 'rechtliches.html');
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
  await b.evaluate(async () => { const l = store.get('sr.tours', []).filter((x) => x.id !== 'd1'), k = l.find((x) => x.id === 'k1'); k.pts = k.pts.slice(0, 5); saveTours(l); tourChanged('k1'); tourDeleted('d1'); await syncNow(); });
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
  await b2.click('#tabs [data-t="profile"]'); check('Zweite App: Konto und Impressum erreichbar', !!(await b2.$('#acOut')) && (await b2.$eval('#acCard a', (x) => x.href)) === base + 'rechtliches.html');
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
  await c.goto(base + 'rechtliches.html'); check('Impressum gefüllt', (await c.textContent('.adr')).includes('Test Person'));
  check('Keine Fehler in der Seite', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); await psql(`drop database ${DB}`, 'postgres'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
