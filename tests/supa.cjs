/* Nachgestelltes Supabase für die Tests mit Konto (konto.cjs, melden.cjs).
   Braucht Playwright mit Chromium und ein laufendes Postgres (Zugang über PGHOST, PGPORT, PGUSER; der Nutzer muss Superuser sein).
   Die Datenbank ist echt: konto/datenbank.sql wird eingespielt und jede Anfrage läuft mit den Rechten des Nutzers.
   Nachgebaut sind nur die Anmeldung und die Web-Schnittstelle von Supabase. */
const http = require('http'), fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), DB = 'skiroute_test_' + process.pid; // eigene Datenbank je Lauf, damit mehrere Tests zugleich laufen können
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const net = { offline: false, refreshes: 0, bad: 0 };
const check = (name, ok, info = '') => { if (!ok) net.bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
const psql = (sql, db = DB) => new Promise((res, rej) => {
  const p = spawn('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', db]); let o = '', e = '';
  p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (e += d));
  p.on('close', (c) => (c ? rej(Object.assign(new Error(e), { code: (/ERROR:\s+(\w{5}):/.exec(e) || [])[1] })) : res(o.trim()))); p.stdin.end(sql);
});
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

/* Nachbau von Supabase */
const codes = new Map(), access = new Map(), refresh = new Map(); let nr = 0;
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
  if (p === '/auth/v1/token') { const x = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); net.refreshes++; return x ? [200, grant(x)] : [400, { error_code: 'refresh_token_not_found' }]; }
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
    if (net.offline) return rq.socket.destroy();
    let b = ''; rq.on('data', (d) => (b += d)).on('end', async () => { const [c, d] = await supa(rq.method, u, rq.headers, b ? JSON.parse(b) : null); s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(d === undefined ? '' : JSON.stringify(d)); });
    return;
  }
  const f = path.join(ROOT, decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
const mk = (id, n = 20, day = 0) => ({ id, area: 'ski', name: 'Tour ' + id, date: 1.76e12 + day * 864e5, dur: 36e5, dist: 9000, up: 10, down: 900, vmax: 12, runs: 3, lifts: 2, pts: Array.from({ length: n }, (_, i) => [10.12345, 46.12345, 1500, 1.7e12 + i]) });
const prof = (name) => ({ name, onboarded: true, area: 'ski', levels: { ski: 3 }, apps: { ski: { on: true }, tour: { on: true } } });

async function start() {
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
  const said = (page, k) => page.waitForFunction((k) => !$('toast').hidden && $('toast').textContent === t(k), k, { timeout: 10000 });
  const end = async () => { check('Keine Fehler in der Seite', !errors.length, errors.join(' | ')); await browser.close(); server.close(); await psql(`drop database ${DB}`, 'postgres'); process.exit(net.bad ? 1 : 0); };
  return { base, on, off, phone, code, login, ids, count, shot, said, end };
}
module.exports = { net, check, psql, q, mk, prof, access, refresh, start };
