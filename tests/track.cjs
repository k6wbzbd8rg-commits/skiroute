/* Pausenerkennung mit nachgestellten Skitagen und wackelndem GPS: node tests/track.cjs */
const Track = require('../track.js');
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
/* Abschnitte: [Sekunden, Meter nach Norden, Höhenmeter, { gap: keine Punkte, noise: Meter }] */
function day(legs, step = 1) {
  const pts = []; let t = 1.7e12, y = 0, a = 1500;
  for (const [sec, m, hm, o = {}] of legs) {
    for (let s = step; s <= sec; s += step) {
      if (o.gap) continue;
      const n = o.noise ?? 8, f = s / sec, dy = rnd() * n, dx = rnd() * n;
      pts.push({ c: [12.3 + dx / 75000, 47.48 + (y + m * f + dy) / 110540], t: t + s * 1000, a: Math.round(a + hm * f + dy * 0.2) });
    }
    t += sec * 1000; y += m; a += hm;
  }
  return pts;
}
const min = (ms) => ms / 60000, near = (a, b, tol) => Math.abs(a - b) <= tol;
const of = (A, k) => A.segs.filter((s) => s.k === k);
const run = (legs, opt, step) => Track.analyse(day(legs, step), opt);
const LIFT = [420, 1500, 500], RUN = [240, 2000, -500];

for (const step of [1, 3, 5]) {
  const A = run([LIFT, [30, 60, 0], RUN, [120, 10, 0], LIFT, [30, 60, 0], RUN], {}, step);
  check(`Ohne Pause (alle ${step} s)`, !of(A, 'pause').length && of(A, 'run').length === 2 && of(A, 'lift').length === 2 && of(A, 'run').every((r) => near(min(r.ms), 4, 0.8)), of(A, 'run').map((r) => min(r.ms).toFixed(1)).join(', '));
}
let A = run([LIFT, [20, 60, 0], [120, 1000, -250], [1200, 5, 0], [120, 1000, -250], [60, 10, 0], LIFT]);
check('20 min stehen mitten in der Abfahrt', of(A, 'run').length === 1 && near(min(A.pauseMs), 20, 1) && near(min(A.runMs), 4, 1), `Pause ${min(A.pauseMs).toFixed(1)}, bergab ${min(A.runMs).toFixed(1)}`);
A = run([LIFT, [20, 60, 0], [120, 1000, -250], [240, 5, 0], [120, 1000, -250]]);
check('4 min stehen ist noch keine Pause', !of(A, 'pause').length);
A = run([LIFT, [20, 60, 0], RUN, [480, 20, 0], LIFT]);
check('8 min Anstehen am Lift', of(A, 'pause').length === 1 && of(A, 'pause')[0].queue && near(min(A.runMs), 4, 0.7) && of(A, 'lift').every((l) => near(min(l.ms), 7, 0.7)), `bergab ${min(A.runMs).toFixed(1)}, Lift ${of(A, 'lift').map((l) => min(l.ms).toFixed(1))}`);
A = run([LIFT, [20, 60, 0], RUN, [60, 60, 18], [480, 5, 0], LIFT]);
check('Pause an höher gelegener Talstation kommt vor dem Lift', of(A, 'pause')[0].queue && A.segs.at(-1).k === 'lift' && A.segs.at(-1).t0 >= of(A, 'pause')[0].t1);
A = run([LIFT, [15, 40, 0], [2700, 5, 0, { gap: true }], [15, 40, 0], RUN]);
check('45 min in der Hütte ohne Empfang', near(min(A.pauseMs), 45, 1.5) && near(min(A.runMs), 4, 0.8), min(A.pauseMs).toFixed(1));
A = run([LIFT, [15, 40, 0], [2700, 5, 0, { noise: 45 }], [15, 40, 0], RUN]);
check('45 min Hütte mit schlechtem GPS', of(A, 'pause').length === 1 && near(min(A.pauseMs), 45, 3), `${of(A, 'pause').length}x, ${min(A.pauseMs).toFixed(1)}`);
A = run([LIFT, [20, 60, 0], RUN, [1200, 3000, 0], LIFT]);
check('Langer flacher Weg zum Lift bleibt eine Liftfahrt', of(A, 'lift').length === 2 && of(A, 'lift').every((l) => min(l.ms) < 8), of(A, 'lift').map((l) => min(l.ms).toFixed(1)).join(', '));
const stuck = [RUN, [30, 10, 0], [210, 750, 250], [600, 0, 0], [210, 750, 250], [20, 60, 0], RUN];
A = run(stuck, { onLift: () => true });
check('Lift bleibt 10 min stehen: Liftzeit, keine Pause', !of(A, 'pause').length && of(A, 'lift').length === 1 && near(min(A.liftMs), 17, 1), min(A.liftMs).toFixed(1));
A = run(stuck, { onLift: () => false });
check('Pause an der Mittelstation', of(A, 'pause').length === 1 && of(A, 'lift').length === 1 && near(min(A.liftMs), 7, 1), min(A.liftMs).toFixed(1));
A = run([LIFT, [20, 60, 0], [60, 500, -120], [900, 800, -200, { gap: true }], [60, 500, -120]]);
check('Handy gesperrt, woanders weiter: Lücke statt Abfahrtszeit', of(A, 'gap').length === 1 && !A.pauseMs && min(A.runMs) < 3, min(A.runMs).toFixed(1));
A = run([[7200, 3000, 500], [900, 5, 0], [3600, 1500, 300]], { slow: true });
check('Skitour: Aufstieg mit 15 min Rast', of(A, 'pause').length === 1 && near(min(A.pauseMs), 15, 2.5) && of(A, 'climb').length === 1, min(A.pauseMs).toFixed(1));
A = run([[3600, 420, 250]], { slow: true });
check('Steiler, langsamer Aufstieg ist keine Pause', !A.pauseMs, min(A.pauseMs).toFixed(1));
A = run([LIFT, [20, 60, 0], RUN, [420, 5, 0]]);
check('Laufende Pause wird gemeldet', A.now && near(min(A.now.ms), 7, 0.7));
A = run([LIFT, [20, 60, 0], RUN, [420, 5, 0], [20, 200, -20]]);
check('Nach dem Losfahren keine laufende Pause mehr', !A.now);
/* Auf welcher Piste: von Nord nach Süd auf A, quer kreuzt C, dann weiter auf B, daneben läuft D */
{
  const at = (x, y) => [12.3 + x / 75230, 47.48 + y / 110540], line = (key, ...q) => { const ll = q.map(([x, y]) => at(x, y)), X = ll.map((c) => c[0]), Y = ll.map((c) => c[1]); return { key, parts: [ll], named: key !== '', b: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }; };
  const L = [line('A', [0, 0], [0, -800]), line('B', [0, -800], [300, -1600]), line('C', [-400, -400], [400, -400]), line('D', [60, 0], [60, -800])];
  const pts = []; for (let m = 0; m <= 1600; m += 15) pts.push({ c: at((m > 800 ? (m - 800) * 0.375 : 0) + rnd() * 30, -m + rnd() * 20), t: m * 100, a: 1000 });
  const keys = (p, l) => Track.onPiste(p, l).map((h) => (h ? h.key : '-')).filter((k, i, a) => k !== a[i - 1]).join('');
  check('Piste je Punkt: Kreuzung und Nachbarpiste stören nicht', keys(pts, L) === 'AB', keys(pts, L));
  check('Piste je Punkt: Wechsel an der richtigen Stelle', Math.abs(Track.onPiste(pts, L).findIndex((h) => h.key === 'B') * 15 - 800) <= 60);
  const gone = pts.map((p, i) => (i > 20 && i < 45 ? { ...p, c: at(-200, -i * 15) } : p)); check('Neben der Piste', keys(gone, L) === 'A-AB', keys(gone, L));
  check('Ohne Pistendaten', keys(pts, []) === '-' && !Track.onPiste([], L).length);
}
/* Tempo */
const kmh = (v) => v * 3.6, smooth = { noise: 3 }, fast = () => day([[60, 600, -120, smooth], [30, 660, -150, smooth], [60, 600, -120, smooth]]);
A = Track.analyse(fast()); check('Höchsttempo 79 km/h', near(kmh(A.vmax), 79, 6), kmh(A.vmax).toFixed(1));
for (const [name, k] of [['ein Ausreißer', 1], ['zwei Ausreißer', 2]]) {
  const p = day([[180, 1800, -400, smooth]]); for (let i = 0; i < k; i++) p[90 + i].c[0] += 0.0006;
  A = Track.analyse(p); check(`36 km/h bleibt 36 km/h, ${name}`, kmh(A.vmax) < 48, kmh(A.vmax).toFixed(1));
}
const off = day([[180, 1800, -400, smooth]]); off.slice(90).forEach((p) => (p.c[0] += 0.0012)); // GPS springt 90 m und bleibt dort
A = Track.analyse(off); check('Versatz ergibt kein falsches Höchsttempo', kmh(A.vmax) < 48, kmh(A.vmax).toFixed(1));
const dop = fast().map((p, i) => ({ ...p, v: i >= 60 && i < 90 ? 22.9 : 10 })); A = Track.analyse(dop);
check('Tempo vom Handy wird übernommen', near(kmh(A.vmax), 82.4, 0.2) && A.peak >= 59 && A.peak < 91, kmh(A.vmax).toFixed(1));
A = run([LIFT, [20, 60, 0], RUN]); const lf = of(A, 'lift')[0]; check('Lift-Tempo', near(kmh(lf.m / lf.ms * 1000), 12.9, 6), kmh(lf.m / lf.ms * 1000).toFixed(1));
const big = day(Array.from({ length: 30 }, () => [LIFT, [30, 60, 0], RUN, [270, 10, 0]]).flat()), t0 = Date.now(); Track.analyse(big);
check('Ganzer Skitag schnell genug', Date.now() - t0 < 400, `${big.length} Punkte, ${Date.now() - t0} ms`);
A = run([[1800, 2000, 650], [30, 10, 0], [120, 1000, -300], [60, 200, 40], [120, 1000, -300]], { slow: true, noLift: true, near: () => [] });
check('Skitour: schneller Aufstieg und Gegenhang sind kein Lift', !of(A, 'lift').length && of(A, 'climb').length >= 1, A.segs.map((s) => s.k).join(', '));
/* Stoppen vergessen: Heimfahrt am Ende */
const T0 = 1.7e12, SKI = [LIFT, [20, 60, 0], RUN, LIFT, [20, 60, 0], RUN], WALK = [600, 300, 5], CAR = [[60, 400, -5], [900, 18000, -150], [120, 5, 0], [600, 9000, -40]];
const cutMin = (legs, slow, step) => { const p = day(legs, step), k = Track.drive(p, slow); return k < 0 ? -1 : (p[k].t - T0) / 60000; };
const end = (legs) => legs.reduce((s, l) => s + l[0], 0) / 60;
for (const step of [1, 5]) { const c = cutMin([...SKI, WALK, ...CAR], false, step); check(`Heimfahrt wird erkannt (alle ${step} s)`, near(c, end([...SKI, WALK]), 2), `${c.toFixed(1)} statt ${end([...SKI, WALK]).toFixed(1)} min`); }
let c = cutMin([...SKI, WALK, [3000, 45000, -200, { gap: true }], [600, 9000, 10]], false); check('Heimfahrt mit gesperrtem Handy', near(c, end([...SKI, WALK]), 2), c.toFixed(1));
c = cutMin([...SKI, WALK, ...CAR, [10800, 5, 0]], false); check('Drei Stunden später daheim gestoppt', near(c, end([...SKI, WALK]), 2), c.toFixed(1));
c = cutMin([[7200, 5000, 600], [5400, 5000, -600], WALK, ...CAR], true); check('Wanderung mit Heimfahrt', near(c, end([[7200], [5400], WALK]), 2), c.toFixed(1));
check('Skitag ohne Fahrt', cutMin(SKI, false) === -1);
check('Schnelle Talabfahrt ist keine Fahrt', cutMin([LIFT, [600, 8400, -620]], false) === -1);
check('Lange flache Gondel ist keine Fahrt', cutMin([...SKI, [900, 6300, 200]], false) === -1);
check('Skibus mittendrin bleibt', cutMin([...SKI, WALK, [600, 9000, 20], WALK, ...SKI], false) === -1);
check('Trailrun bergab ist keine Fahrt', cutMin([[3600, 6000, 700], [2400, 9600, -700]], true) === -1);
check('Leere Aufnahme ohne Fahrt', Track.drive([], false) === -1);
check('Leere Aufnahme', Track.analyse([]).segs.length === 0);
process.exit(bad ? 1 : 0);
