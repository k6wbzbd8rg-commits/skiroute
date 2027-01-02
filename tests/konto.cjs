/* Test der Konten: node tests/konto.cjs
   Braucht ein laufendes Postgres, siehe tests/supa.cjs. */
const { net, check, psql, q, mk, prof, access, refresh, start } = require('./supa.cjs');

(async () => {
  const { base, on, off, phone, code, login, ids, count, shot, said, end } = await start();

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
  net.offline = true;
  await b.evaluate((x) => { saveTours([x, ...store.get('sr.tours', [])]); profile.name = 'Neu'; profile.levels.ski = 4; saveProfile(); return syncNow(); }, mk('t3', 20, 2));
  check('Ohne Netz: Tour bleibt auf dem Handy', (await ids(b)) === 't3,t2,t1' && await b.evaluate(() => sync.state === 'err'));
  await b.click('#tabs [data-t="profile"]'); await b.click('#acOut'); await b.click('#acYes'); await b.waitForFunction(() => $('toast').textContent === t('acLogoutNo') && !$('acYes').disabled);
  check('Ohne Netz: Abmelden verweigert, nichts verloren', (await ids(b)) === 't3,t2,t1'); await b.click('#acX');
  net.offline = false; await b.evaluate(() => syncNow());
  await a.evaluate(() => { store.set('sr.hazards', [{ k: 'other', c: [10, 47], at: 5 }]); return syncNow(); });
  check('Beide Handys gleich, beide Änderungen da', (await ids(a)) === 't3,t2,t1' && await a.evaluate(() => profile.name === 'Neu' || profile.levels.ski === 3) && (await count("select count(*) from settings where data ? 'sr.hazards'")) === 1);

  /* Kürzen und Löschen gelten auch im Konto und auf dem anderen Handy */
  await b.evaluate(() => syncNow());
  net.offline = true;
  await b.evaluate(async ([k, d]) => { const l = [d, k, ...store.get('sr.tours', [])]; saveTours(l); await syncNow(); }, [mk('k1', 20, 5), mk('d1', 20, 6)]);
  net.offline = false; await b.evaluate(() => syncNow()); await a.evaluate(() => syncNow());
  check('Beide neuen Touren auf beiden Handys', (await ids(a)).startsWith('d1,k1,'));
  net.offline = true;
  await b.evaluate(async () => { trimDialog(localTour('k1'), 0, 4); $('dTrim').click(); openTour(localTour('d1')); $('dDel').click(); $('dDel').click(); await syncNow(); });
  check('Ohne Netz gemerkt', await b.evaluate(() => Object.keys(queued()).length === 2));
  net.offline = false; await b.evaluate(() => syncNow());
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
  access.clear(); const before = net.refreshes;
  check('Zugang erneuert sich', await a.evaluate(() => Promise.all([my('/rest/v1/settings?select=rev'), my('/rest/v1/tours?select=id')]).then(() => syncNow())) && net.refreshes === before + 1, net.refreshes - before);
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
  const log = (page) => page.evaluate(() => { closeDialog(); showTab('log'); }), again2 = (page) => page.evaluate(() => syncNow());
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
  await psql('drop function public.social_state()'); check('Alte Datenbank ohne Freunde: Sicherung läuft weiter', await ce.evaluate(() => syncNow()));
  const d = await phone(null, on); await d.goto(base + 'recht.html'); check('Impressum gefüllt', (await d.textContent('.adr')).includes('Test Person'));
  await end();
})().catch((e) => { console.error(e); process.exit(1); });
