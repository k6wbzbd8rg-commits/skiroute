/* Test der geteilten Gefahrenmeldungen: node tests/melden.cjs
   Braucht ein laufendes Postgres, siehe tests/supa.cjs. */
const { net, check, psql, prof, start } = require('./supa.cjs');

(async () => {
  const { on, phone, login, count, shot, said, end } = await start();

  /* Gefahrenmeldungen für alle (melden.js): Ben meldet, Anna, Cem und jemand ohne Konto werden gewarnt */
  const [an, be, ce, nobody] = await Promise.all(['Anna', 'Ben', 'Cem', 'Gast'].map((n) => phone(null, on, prof(n))));
  for (const p of [an, be, ce]) await p.context().grantPermissions(['geolocation']);
  await Promise.all([login(an, 'anna@test.de'), login(be, 'ben@test.de'), login(ce, 'cem@test.de')]); await psql("insert into auth.users(email) values ('b@test.de')");
  const at = (page, lon, lat) => page.context().setGeolocation({ longitude: lon, latitude: lat, accuracy: 8 });
  for (const p of [an, be, ce, nobody]) await p.evaluate(() => { closeDialog(); showTab('map'); map.jumpTo({ center: [10.3, 46.98], zoom: 12.5 }); });
  await an.waitForFunction(() => [...ROUTES.values()].some((r) => r.kind === 'p' && r.len > 1500), null, { timeout: 30000 });
  const RT = await an.evaluate(() => { const r = [...ROUTES.values()].filter((r) => r.kind === 'p' && r.len > 1500 && hav(r.ll[0], [10.3, 46.98]) < 6000).sort((a, b) => b.len - a.len)[0], i = r.ll.length >> 1; return { id: r.id, c: r.ll[i], d: r.dist[i] }; });
  const tell = async (page, k, c, btn = '#hzPub') => { await page.context().setGeolocation({ longitude: c[0], latitude: c[1], accuracy: 8 }); await page.evaluate(() => { closeDialog(); navigator.geolocation.getCurrentPosition(() => {}, () => {}, { maximumAge: 0 }); }); await page.waitForTimeout(300); await page.evaluate(() => { reportHazard(); }); await page.waitForSelector('#hzSave'); await page.click(`#dlgBody [data-k="${k}"]`); await page.waitForTimeout(100); await shot(page, 'melden-' + k); await page.click(btn); };
  const load = (page, c = RT.c) => page.evaluate((c) => hzLoad([...c, ...c], true), c), seen = (page, k) => page.evaluate((k) => allHazards().filter((h) => h.id && h.k === k).map((h) => h.n).join(), k);
  await at(be, ...RT.c); await be.evaluate(() => { reportHazard(); }); await be.waitForSelector('#hzPub'); await be.click('[data-k="other"]'); check('„Sonstiges“ nur für einen selbst', await be.evaluate(() => $('hzPub').disabled && !$('hzSave').disabled));
  await tell(be, 'crevasse', RT.c); await be.waitForFunction(() => $('dlgBody').textContent.includes(t('gmSent')), null, { timeout: 10000 }); await shot(be, 'gemeldet');
  check('Meldung online, ohne Notiz und Namen', (await count('select count(*) from hazards')) === 1 && await be.evaluate(() => hazards()[0].sid && !hazards()[0].pub));
  await nobody.evaluate((c) => hzLoad([...c, ...c], true), RT.c); check('Ohne Konto sichtbar', (await seen(nobody, 'crevasse')) === '1');
  const anon = await nobody.evaluate(() => cloud('/rest/v1/rpc/hazards_near', { method: 'POST', body: { p_w: 10, p_s: 46.5, p_e: 10.5, p_n: 47 } })); check('Öffentlich nur Art, Ort und Zeit', Object.keys(anon[0]).join() === 'id,k,c,t,l,n,g,me' && anon[0].me === null, JSON.stringify(anon[0]));
  check('Ohne Konto nicht melden, Tabellen zu, Ausschnitt begrenzt', (await nobody.evaluate(async () => { const r = []; for (const [p, b] of [['rpc/hazard_put', { p_kind: 'ice', p_lon: 10, p_lat: 47, p_at: 1 }], ['rpc/hazards_near', { p_w: 5, p_s: 44, p_e: 15, p_n: 48 }], ['rpc/sr_hz_live', { p_w: 10, p_s: 46, p_e: 11, p_n: 47 }]]) r.push(await cloud('/rest/v1/' + p, { method: 'POST', body: b }).then(() => 'offen', (e) => e.status)); for (const x of ['hazards', 'hazard_votes']) r.push(await cloud(`/rest/v1/${x}?select=*`).then(() => 'offen', (e) => e.status)); return r.join(); })) === '401,400,401,401,401');
  await load(an); await an.evaluate((id) => openRoute(id), RT.id); await an.waitForSelector('#hazBox .hzrow'); check('Warnung an der Route mit Entfernung', /Gletscherspalte/.test(await an.textContent('#hazBox')) && await an.evaluate((d) => Math.abs(hazardsOn(selected)[0].d - d) < 30, RT.d)); await an.waitForTimeout(300); await shot(an, 'route');
  const gate = an.evaluate(() => hazGate(selected)); await an.waitForSelector('#hzNo'); await shot(an, 'vor-dem-start'); await an.click('#hzNo'); check('Vor dem Start gewarnt, zurück bricht ab', (await gate) === false);
  await an.click('#hazBox .hzrow'); await an.waitForSelector('[data-vote="there"]'); check('Spalte lässt sich nicht wegmelden', !(await an.$('[data-vote="gone"]'))); await at(an, 10.9, 46.9); await an.evaluate(() => navigator.geolocation.getCurrentPosition(() => {}, () => {}, { maximumAge: 0 })); await an.waitForTimeout(300); await shot(an, 'bestaetigen');
  await an.click('[data-vote="there"]'); await said(an, 'gmFar'); await at(an, ...RT.c); await an.waitForTimeout(300); await an.evaluate(() => { const g = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation); navigator.geolocation.getCurrentPosition = (a, b, c) => g(a, b, { ...c, maximumAge: 0 }); });
  await an.click('[data-vote="there"]'); await said(an, 'gmThanks'); await load(ce); check('Bestätigung zählt, aus der Ferne nicht', (await seen(ce, 'crevasse')) === '2');
  await nobody.evaluate(() => openHazard(allHazards()[0])); await nobody.click('[data-vote="there"]'); await said(nobody, 'gmNeed'); await nobody.evaluate(() => closeDialog());

  /* Unterwegs: neue Meldung auf der Route, Nähe, Eis nur als Hinweis */
  await an.evaluate((id) => { closeDialog(); rec = { ...newRec(true), route: ROUTES.get(id), pts: [{ c: ROUTES.get(id).ll[0], t: Date.now() }] }; alarms.clear(); hazWatch(rec.route.ll[0]); }, RT.id); await an.waitForTimeout(800);
  check('Was beim Start bekannt war, alarmiert nicht', await an.evaluate(() => !alarms.has('hzNew')));
  const spot = await an.evaluate((id) => { const r = ROUTES.get(id); return r.ll[r.dist.findIndex((d) => d >= r.dist.at(-1) * 0.8)]; }, RT.id);
  await tell(ce, 'block', spot); await ce.waitForFunction(() => $('dlgBody').textContent.includes(t('gmSent')), null, { timeout: 10000 });
  await an.evaluate(() => { rec.hzAt = 0; for (const c of hzCache().values()) c.at -= 6e5; hzTried.clear(); hazWatch(rec.pts[0].c); }); await an.waitForFunction(() => alarms.has('hzNew'), null, { timeout: 10000 }); const said1 = await an.evaluate(() => alarms.get('hzNew'));
  check('Neue Gefahr auf der Route wird unterwegs gemeldet', /^Neue Meldung auf deiner Route: Hindernis, [\d.,]+ k?m von dir$/.test(said1), said1); await an.waitForTimeout(200); await shot(an, 'unterwegs');
  await an.evaluate((c) => { $('alarmOk').click(); hazardStep(c, 5, 3); }, RT.c); check('Alarm in der Nähe auch bei fremder Meldung', await an.evaluate(() => /Gletscherspalte in \d+ m/.test(alarms.get('hz') || ''))); await an.evaluate(() => { $('alarmOk').click(); rec = null; });

  /* Eis: Hinweis statt Alarm, zwei Leute sagen „nicht mehr da“ */
  const ice = [RT.c[0] + 0.02, RT.c[1]]; await tell(be, 'ice', ice); await be.waitForFunction(() => $('dlgBody').textContent.includes(t('gmSent')), null, { timeout: 10000 }); await load(an, ice);
  check('Eis nur als kurzer Hinweis', await an.evaluate((c) => { rec = newRec(true); hazardStep(c, 5, 3); const ok = !alarms.has('hz') && $('toast').textContent.includes('Vereiste Stelle'); rec = null; return ok; }, ice));
  const gone = (page) => page.evaluate(() => rpc('hazard_vote', { p_id: allHazards().find((h) => h.k === 'ice').id, p_vote: 'gone' })); await load(ce, ice); await gone(an); await load(ce, ice); check('Einmal „nicht mehr da“: bleibt mit Hinweis', await ce.evaluate(() => allHazards().find((h) => h.k === 'ice').gone === 1)); await ce.evaluate(() => openHazard(allHazards().find((h) => h.k === 'ice'))); await shot(ce, 'vielleicht-weg'); await gone(ce); await load(ce, ice); check('Zweimal „nicht mehr da“: verschwindet', (await seen(ce, 'ice')) === '');

  /* Ohne Netz: merken, genau einmal schicken, gespeicherte Meldungen warnen weiter */
  net.offline = true; const far = [RT.c[0] - 0.02, RT.c[1]]; await tell(ce, 'rockfall', far); await ce.waitForFunction(() => $('dlgBody').textContent.includes(t('gmWait')), null, { timeout: 15000 }); await nobody.reload(); await nobody.waitForFunction(() => mapReady, null, { timeout: 60000 });
  check('Ohne Netz nach Neustart noch gewarnt', (await seen(nobody, 'crevasse')) !== ''); net.offline = false;
  await ce.evaluate(() => Promise.all([hzSend(), hzSend()])); await ce.evaluate(async () => { const h = hazards().find((x) => x.k === 'rockfall'); await rpc('hazard_put', { p_kind: h.k, p_lon: h.c[0], p_lat: h.c[1], p_at: h.at }); });
  check('Später genau einmal verschickt', (await count("select count(*) from hazards where kind = 'rockfall'")) === 1);
  await be.evaluate((c) => rpc('hazard_put', { p_kind: 'rockfall', p_lon: c[0], p_lat: c[1] + 0.0003, p_at: Date.now() }), far); await load(an, far); check('Dieselbe Gefahr daneben: bestätigt statt doppelt', (await seen(an, 'rockfall')) === '2');

  /* Zurückziehen, Falschmeldung, Ablauf */
  await ce.evaluate(() => { openHazard(hazards().find((x) => x.k === 'rockfall')); $('hzDel').click(); $('hzDel').click(); }); await ce.waitForFunction(() => !store.get('sr.hzDrop', []).length, null, { timeout: 10000 });
  check('Zurückgezogen, aber von Ben bestätigt: bleibt', (await psql("select u.email from hazards h join auth.users u on u.id = h.user_id where kind = 'rockfall'")) === 'ben@test.de' && !(await ce.evaluate(() => hazards().some((x) => x.k === 'rockfall'))));
  await ce.evaluate(() => { openHazard(hazards().find((x) => x.k === 'block')); $('hzDel').click(); $('hzDel').click(); }); await ce.waitForFunction(() => !store.get('sr.hzDrop', []).length, null, { timeout: 10000 }); check('Unbestätigt zurückgezogen: weg', (await count("select count(*) from hazards where kind = 'block'")) === 0);
  await psql(`insert into hazard_votes(hazard,who,vote) select h.id, u.id, 'false' from hazards h, auth.users u where h.kind = 'rockfall' and u.email in ('anna@test.de','cem@test.de','b@test.de') on conflict (hazard,who) do update set vote = 'false'`); await load(an, far); check('Drei sagen falsch: verborgen', (await seen(an, 'rockfall')) === '');
  await psql("update hazard_votes set at = now() - interval '181 days'; update hazards set seen = now() - interval '181 days' where kind = 'crevasse'"); await load(an); check('Nach 180 Tagen ohne Bestätigung abgelaufen', (await seen(an, 'crevasse')) === '');
  await an.evaluate((c) => rpc('hazard_put', { p_kind: 'closed', p_lon: c[0], p_lat: c[1], p_at: 1 }), RT.c); check('Abgelaufenes gelöscht, Uhrzeit begrenzt', (await count("select count(*) from hazards where kind = 'crevasse'")) === 0 && (await count("select count(*) from hazards where kind = 'closed' and at > now() - interval '25 hours'")) === 1);
  await be.evaluate(() => { closeDialog(); showTab('safe'); }); await be.waitForFunction(() => /Stand der Meldungen/.test($('hzNear')?.textContent || '')); await be.waitForTimeout(200); await shot(be, 'sicherheit'); await be.evaluate(() => $('hzNear').scrollIntoView({ block: 'end' })); await be.waitForTimeout(200); await shot(be, 'sicherheit-umkreis'); check('Ohne Meldung kein „sicher“', await an.evaluate((id) => { const was = hzCells; for (const c of hzCells.values()) c.l = []; const s = hazHtml(ROUTES.get(id), true); hzCells = was; return s.includes('heißt nicht, dass sie sicher ist'); }, RT.id)); await nobody.context().close();
  await be.evaluate(() => { closeDialog(); showTab('profile'); }); await be.click('#acDel'); await be.click('#acYes'); await said(be, 'acDeleted'); check('Konto löschen entfernt auch Meldungen', (await count("select count(*) from hazards h where h.kind = 'rockfall'")) === 0);
  check('Texte in allen Sprachen', await an.evaluate(() => Object.values(I18N).every((v) => v.length === LANGS.length && v.every(Boolean))));
  await end();
})().catch((e) => { console.error(e); process.exit(1); });
