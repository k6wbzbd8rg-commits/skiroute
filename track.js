'use strict';
/* Auswertung einer Aufnahme: Abfahrten, Lifte, Aufstiege und Pausen. Ohne Oberfläche, auch in Node ladbar.
   Punkte: { c: [lon, lat], t: ms, a: Höhe in m oder null }, zeitlich sortiert. */
const Track = (() => {
  const PAUSE = 5 * 60000; // so lange stehen gilt als Pause
  const STAND = 45000;     // kürzeres Stehen beendet nur Abfahrt oder Lift (Anstehen, Warten auf andere)
  const NEAR = 50, NEAR_SLOW = 25, MERGE_M = 100, MERGE_MS = 120000; // GPS wackelt, kurze Ausreißer trennen eine Pause nicht. Zu Fuß enger, sonst gelten steile Kehren als Pause
  const PHASE = 30;        // Höhenunterschied, ab dem ein Richtungswechsel zählt
  const EDGE = 8;          // so nah am höchsten oder tiefsten Punkt gilt Stehen als davor oder danach
  const VMAX = 45;         // m/s, mehr ist auf der Piste ein Messfehler
  const LIFT_RATE = 1000;  // Höhenmeter pro Stunde, darüber ist es ein Lift

  const dist = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 110540);

  /* Tempo in m/s an jedem Punkt. Das Handy misst es oft selbst (p.v), sonst aus den Abständen über mindestens 5 Sekunden, weil GPS wackelt.
     Einzelne GPS-Sprünge fallen heraus: Median über ein paar Sekunden, und nie viel schneller als die Strecke davor bis danach. */
  function speeds(pts) {
    const n = pts.length, step = pts.map((p, i) => (i ? dist(p.c, pts[i - 1].c) / Math.max(0.5, (p.t - pts[i - 1].t) / 1000) : 0));
    const jump = step.map((v, i) => { const w = step.slice(Math.max(1, i - 4), i + 5).sort((x, y) => x - y); return i > 0 && v > 5 + 2.5 * w[w.length >> 1]; }); // Versatz durch GPS, keine echte Bewegung
    const raw = pts.map((p, i) => {
      if (Number.isFinite(p.v) && p.v >= 0) return p.v;
      let a = i, b = i;
      while (pts[b].t - pts[a].t < 5000) { // abwechselnd nach hinten und vorn, nicht über Lücken
        const l = a > 0 && pts[a].t - pts[a - 1].t <= 6000, r = b < n - 1 && pts[b + 1].t - pts[b].t <= 6000;
        if (!l && !r) break;
        if (r && (!l || pts[b].t - p.t <= p.t - pts[a].t)) b++; else a--;
      }
      if (a !== b) {
        let x = 0, y = 0, s = 0; for (let q = a + 1; q <= b; q++) if (!jump[q]) { x += pts[q].c[0] - pts[q - 1].c[0]; y += pts[q].c[1] - pts[q - 1].c[1]; s += (pts[q].t - pts[q - 1].t) / 1000; }
        return s ? dist([p.c[0] + x, p.c[1] + y], [p.c[0], p.c[1]]) / Math.max(0.5, s) : 0;
      }
      const q = pts[i - 1] || pts[1]; return q ? dist(p.c, q.c) / Math.max(0.5, Math.abs(p.t - q.t) / 1000) : 0;
    });
    return raw.map((v, i) => {
      let a = i, b = i;
      while (a > 0 && i - a < 2 && pts[i].t - pts[a - 1].t <= (i - a ? 6000 : 15000)) a--;
      while (b < n - 1 && b - i < 2 && pts[b + 1].t - pts[i].t <= (b - i ? 6000 : 15000)) b++;
      if (a === b) return Number.isFinite(pts[i].v) ? v : 0; // allein zwischen zwei Lücken: ohne eigene Messung unbekannt
      const w = raw.slice(a, b + 1).sort((x, y) => x - y), med = w[(w.length - 1) >> 1];
      return Math.min(med, dist(pts[a].c, pts[b].c) / ((pts[b].t - pts[a].t) / 1000) * 1.3 + 2, VMAX);
    });
  }

  /* Stellen, an denen jemand geblieben ist. Fehlen Punkte (Handy gesperrt, kein Empfang in der Hütte),
     zählt es auch, wenn es am selben Ort weitergeht. */
  function stays(pts, dAlt, slow) {
    const flat = (p, q, h) => p.a === null || q.a === null || Math.abs(p.a - q.a) <= h;
    const same = (p, q, r) => dist(p.c, q.c) <= r && flat(p, q, dAlt);
    const here = (p, q) => same(p, q, slow ? NEAR_SLOW : NEAR) || (slow && same(p, q, NEAR) && flat(p, q, 6)); // in der Hütte springt das GPS, die Höhe bleibt
    const out = [];
    for (let i = 0; i < pts.length - 1;) {
      let j = i; while (j + 1 < pts.length && here(pts[i], pts[j + 1])) j++;
      if (pts[j].t - pts[i].t < STAND) { i++; continue; }
      const last = out.at(-1);
      if (last && pts[i].t - pts[last.j].t <= MERGE_MS && same(pts[last.i], pts[slow ? j : i], MERGE_M)) last.j = j;
      else out.push({ i, j });
      i = j + 1;
    }
    const mid = (s, k) => pts.slice(s.i, s.j + 1).map((p) => p.c[k]).sort((a, b) => a - b)[(s.j - s.i) >> 1];
    return out.map((s) => { // langsames Ankommen und Weggehen abschneiden, aber nie über eine Lücke ohne Punkte hinweg
      const m = [mid(s, 0), mid(s, 1)]; let { i, j } = s;
      while (i < j && dist(pts[i].c, m) > 25 && pts[i + 1].t - pts[i].t < 60000) i++;
      while (j > i && dist(pts[j].c, m) > 25 && pts[j].t - pts[j - 1].t < 60000) j--;
      return { i, j, t0: pts[i].t, t1: pts[j].t };
    });
  }

  /* Bergauf- und Bergab-Abschnitte zwischen den höchsten und tiefsten Punkten */
  function phases(pts) {
    const out = []; let dir = 0, lo = -1, hi = -1, start = -1, ext = -1;
    pts.forEach((p, i) => {
      if (p.a === null) return;
      if (!dir) { // Anfang: vom tiefsten oder höchsten Punkt aus, je nachdem wohin es zuerst geht
        if (lo < 0 || p.a < pts[lo].a) lo = i;
        if (hi < 0 || p.a > pts[hi].a) hi = i;
        if (p.a - pts[lo].a >= PHASE) { dir = 1; start = lo; ext = i; } else if (pts[hi].a - p.a >= PHASE) { dir = -1; start = hi; ext = i; }
      } else if ((p.a - pts[ext].a) * dir > 0) ext = i;
      else if ((pts[ext].a - p.a) * dir >= PHASE) { out.push({ dir, i: start, j: ext }); start = ext; ext = i; dir = -dir; }
    });
    if (dir) out.push({ dir, i: start, j: ext, open: true });
    return out;
  }

  /* Liftfahrten an bekannten Liften. Die Höhe kommt vom Boden unter der Gondel: über einem Tal entstünden sonst erfundene Abfahrten,
     und Übungslifte wären zu klein zum Mitzählen. lifts: {ll, len, type}; near(c): Lifte in der Nähe eines Punkts.
     Liefert {pts: Punkte mit gleichmäßiger Höhe zwischen den Stationen, rides: [{i, j, dir}]} */
  const CABIN = /gondola|cable_car|mixed|funicular|chair/, FAR = 30, STOP = 80;
  function rides(pts, near, slow) {
    const open = new Map(), found = [];
    const along = (c, ll) => { // Abstand zur Linie und Weg ab der Talstation
      const kx = 111320 * Math.cos(c[1] * Math.PI / 180), ky = 110540; let d = Infinity, s = 0, at = 0;
      for (let i = 1; i < ll.length; i++) {
        const ax = (ll[i - 1][0] - c[0]) * kx, ay = (ll[i - 1][1] - c[1]) * ky, dx = (ll[i][0] - ll[i - 1][0]) * kx, dy = (ll[i][1] - ll[i - 1][1]) * ky, l = Math.hypot(dx, dy);
        const f = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (l * l))) : 0, q = Math.hypot(ax + f * dx, ay + f * dy); if (q < d) { d = q; at = s + f * l; } s += l;
      }
      return { d, s: at, len: s };
    };
    const close = (l, r) => {
      open.delete(l); if (r.length < 6) return;
      const dir = r[r.length - 1].s > r[0].s ? 1 : -1, len = r[0].len, x = (e) => (dir > 0 ? e.s : len - e.s), edge = Math.min(STOP, len / 4);
      let a = 0, b = r.length - 1; for (let i = 1; i < r.length; i++) if (x(r[i]) <= 30) a = i; for (let i = r.length - 1; i > a; i--) if (len - x(r[i]) <= 30) b = i;
      if (b - a < 5 || x(r[a]) > edge || len - x(r[b]) > edge) return; // nicht von Station zu Station
      for (let i = a + 10; i <= b; i++) if (x(r[i]) < x(r[i - 10]) - 25) return; // zwischendurch zurück: kein Lift
      const sec = (pts[r[b].i].t - pts[r[a].i].t) / 1000, v = len / Math.max(1, sec);
      if (v < (slow ? 1.6 : /carpet/.test(l.type || '') ? 0.3 : 0.8) || v > 14) return; // zu Fuß daneben
      if (dir < 0) { // Pisten verlaufen oft unter dem Lift: talwärts nur ruhige Fahrt in einer Kabine oder im Sessel
        if (!CABIN.test(l.type || '') || len < 300 || v > 10) return;
        const q = []; for (let i = a + 5; i <= b; i += 5) q.push((x(r[i]) - x(r[i - 5])) / Math.max(1, (pts[r[i].i].t - pts[r[i - 5].i].t) / 1000));
        const m = q.reduce((n, w) => n + w, 0) / q.length, sd = Math.sqrt(q.reduce((n, w) => n + (w - m) ** 2, 0) / q.length); if (sd > m * 0.3 || r.slice(a, b).reduce((n, e) => n + e.d, 0) / (b - a) > 12) return;
      }
      found.push({ i: r[a].i, j: r[b].i, dir, off: r.slice(a, b + 1).reduce((n, e) => n + e.d, 0) / (b - a + 1), x: r.slice(a, b + 1).map((e) => [e.i, x(e)]) });
    };
    pts.forEach((p, i) => {
      const now = new Set();
      for (const l of near(p.c)) { const n = along(p.c, l.ll); if (n.d >= FAR) continue; now.add(l); const r = open.get(l); if (r) r.push({ i, ...n }); else open.set(l, [{ i, ...n }]); }
      for (const [l, r] of open) if (!now.has(l)) close(l, r);
    });
    for (const [l, r] of [...open]) close(l, r);
    const list = []; for (const f of found.sort((a, b) => a.off - b.off)) if (!list.some((g) => f.i < g.j && f.j > g.i)) list.push(f); // Lifte nebeneinander: der nähere zählt
    if (!list.length) return { pts, rides: [] };
    const out = pts.slice();
    for (const f of list) {
      const A = pts[f.i].a, B = pts[f.j].a; if (A === null || B === null) continue;
      const x0 = f.x[0][1], x1 = f.x[f.x.length - 1][1];
      for (const [i, x] of f.x) out[i] = { ...pts[i], a: Math.round(A + (B - A) * (x - x0) / Math.max(1, x1 - x0)) };
    }
    return { pts: out, rides: list.map(({ i, j, dir }) => ({ i, j, dir })).sort((a, b) => a.i - b.i) };
  }
  /* Auf und Ab getrennt nach Fahrten: Liftfahrten stehen fest, dazwischen wird nach höchsten und tiefsten Punkten gesucht */
  function parts(pts, ride) {
    if (!ride.length) return phases(pts);
    const out = []; let from = 0;
    const between = (to, open) => {
      const l = pts.slice(from, to + 1), ph = phases(l).map((p) => ({ ...p, i: p.i + from, j: p.j + from, open: p.open && open }));
      if (!ph.length) { // kleiner Übungshang
        let hi = -1, lo = -1; l.forEach((p, i) => { if (p.a === null) return; if (hi < 0 || p.a > l[hi].a) { hi = i; lo = i; } else if (p.a < l[lo].a) lo = i; });
        if (hi >= 0 && l[hi].a - l[lo].a >= 6 && dist(l[hi].c, l[lo].c) > 40) ph.push({ dir: -1, i: hi + from, j: lo + from, open });
      }
      out.push(...ph);
    };
    for (const r of ride) { if (r.i > from) between(r.i, false); out.push({ dir: r.dir, i: r.i, j: r.j, ride: true }); from = r.j; }
    if (from < pts.length - 1) between(pts.length - 1, true);
    const near = (a, b) => pts[b].t - pts[a].t < 60000, small = (p) => !p.ride && p.dir > 0 && pts[p.j].a - pts[p.i].a < 60 && dist(pts[p.i].c, pts[p.j].c) < 200;
    return out.filter((p, k) => { // letztes Stück bis zur Station, wenn die Linie auf der Karte kürzer ist: gehört zur Liftfahrt
      if (!small(p)) return true; const a = out[k - 1], b = out[k + 1];
      if (a?.ride && a.dir > 0 && near(a.j, p.i)) { a.j = p.j; return false; }
      if (b?.ride && b.dir > 0 && near(p.j, b.i)) { b.i = p.i; return false; }
      return true;
    });
  }
  /* Strecke ohne Wackeln: ein Punkt zählt erst, wenn er min Meter weiter liegt. Pausen zählen nicht. */
  function length(pts, pauses, min) {
    let m = 0, at = null, k = 0; const P = [...pauses].sort((a, b) => a.i - b.i);
    pts.forEach((p, i) => { while (k < P.length && i > P[k].j) k++; if (k < P.length && i > P[k].i) { at = p; return; } if (!at) { at = p; return; } const d = dist(at.c, p.c); if (d >= min || i === pts.length - 1) { m += d; at = p; } });
    return m;
  }
  function climb(pts, pauses = [], w = 15000) { // Höhenmeter auf und ab, ab 4 m, Höhe über ±w gemittelt, ohne Pausen
    const P = pts.filter((p, i) => p.a !== null && !pauses.some((s) => i > s.i && i <= s.j));
    let up = 0, down = 0, ref = null, i = 0, j = 0, sum = 0;
    for (const p of P) {
      while (j < P.length && P[j].t <= p.t + w) sum += P[j++].a;
      while (P[i].t < p.t - w) sum -= P[i++].a;
      const a = sum / (j - i); if (ref === null) ref = a;
      if (a - ref >= 4) { up += a - ref; ref = a; } else if (ref - a >= 4) { down += ref - a; ref = a; }
    }
    return { up, down };
  }

  /* opt.slow: langsame Sportart, dort trennt die Höhe Pause und steilen Aufstieg
     opt.onLift(c): liegt der Ort mitten auf einer Liftstrecke? */
  function analyse(pts, opt = {}) {
    const R = opt.near ? rides(pts, opt.near, opt.slow) : { pts, rides: [] }; pts = R.pts; // opt.near: bekannte Lifte
    const st = stays(pts, opt.slow ? 15 : 30, opt.slow), long = st.filter((s) => s.t1 - s.t0 >= PAUSE);
    const ph = parts(pts, R.rides), sp = speeds(pts);
    for (const s of long) { // Lift steht: gehört zur Liftfahrt
      const up = ph.find((p) => (p.dir > 0 || p.ride) && s.i > p.i && s.j < p.j), a = pts[s.i].a;
      s.halt = !!(up?.ride) || !!(up && a !== null && a > pts[up.i].a + 20 && a < pts[up.j].a - 20 && opt.onLift && opt.onLift(pts[s.i].c));
    }
    const pauses = long.filter((s) => !s.halt), gaps = [];
    for (let i = 1; i < pts.length; i++) if (pts[i].t - pts[i - 1].t >= PAUSE && !long.some((s) => i > s.i && i <= s.j)) gaps.push({ i: i - 1, j: i, t0: pts[i - 1].t, t1: pts[i].t });
    const within = (list, t0, t1) => list.reduce((n, s) => n + Math.max(0, Math.min(t1, s.t1) - Math.max(t0, s.t0)), 0);

    const legs = [];
    for (const p of ph) {
      const A = pts[p.i], B = pts[p.j]; let i0 = p.i, i1 = p.j;
      const edge = p.ride ? 0 : Math.min(EDGE, Math.abs(B.a - A.a) / 4); // kleiner Hang: feiner messen
      if (!p.ride) for (let i = p.i; i <= p.j; i++) if (pts[i].a !== null && Math.abs(pts[i].a - A.a) <= edge) i0 = i;
      if (!p.ride) for (let i = p.j; i >= p.i; i--) if (pts[i].a !== null && Math.abs(pts[i].a - B.a) <= edge) i1 = i;
      // Talstation liegt oft etwas höher als das Pistenende: eine Pause dort kommt vor dem Lift
      if (p.dir > 0) for (const s of pauses) if (s.i > i0 && s.j < i1 && pts[s.i].a !== null && pts[s.i].a - A.a < PHASE) i0 = s.j;
      // Stehen am Anfang und Ende gehört nicht zur Fahrt
      const pre = st.filter((s) => !s.halt && s.i <= i0 && s.j > p.i && s.j < i1).at(-1), post = st.find((s) => !s.halt && s.j >= i1 && s.i < p.j && s.i > i0);
      const hm = Math.round(Math.abs(B.a - A.a)), halts = long.filter((s) => s.halt);
      const net = (t0, t1) => t1 - t0 - within(pauses, t0, t1) - within(halts, t0, t1);
      const lift = p.ride || p.dir > 0 && !opt.noLift && hm / Math.max(1, net(pts[i0].t, pts[i1].t)) * 3600000 > LIFT_RATE;
      // beim Lift zählt auch flaches Hinfahren zur Talstation nicht mit
      const i = lift ? i0 : pre ? pre.j : p.i, j = lift ? i1 : post ? post.i : p.j, t0 = pts[i].t, t1 = pts[j].t;
      const stop = within(pauses, t0, t1), gap = within(gaps, t0, t1), k = lift ? 'lift' : p.dir < 0 ? 'run' : 'climb';
      const ms = Math.max(0, t1 - t0 - stop - (k === 'run' ? gap : 0));
      let m = 0, vmax = 0, tv = t0;
      for (let q = i + 1; q <= j; q++) {
        if (pauses.some((s) => q > s.i && q <= s.j)) continue;
        m += dist(pts[q - 1].c, pts[q].c); if (sp[q] > vmax) { vmax = sp[q]; tv = pts[q].t; }
      }
      legs.push({ k, t0, t1, ms, hm, m: Math.round(m), vmax, tv, i, j, ...(p.open && { open: true }) });
    }
    const rest = pauses.map((s) => {
      const next = legs.find((l) => l.k === 'lift' && l.t0 >= s.t1 - 1000 && l.t0 - s.t1 < 90000);
      return { k: 'pause', t0: s.t0, t1: s.t1, ms: s.t1 - s.t0, i: s.i, j: s.j, ...(next && s.t1 - s.t0 <= 20 * 60000 && { queue: true }) };
    });
    let still = 0; // Strecke, die nur durch wackelndes GPS im Stehen entstanden ist
    for (const s of pauses) for (let q = s.i + 1; q <= s.j; q++) still += dist(pts[q - 1].c, pts[q].c);
    let vmax = 0, peak = 0; // Höchsttempo der ganzen Aufnahme, ohne Lift und Pausen
    sp.forEach((v, i) => { if (v > vmax && !pauses.some((s) => i >= s.i && i <= s.j) && !legs.some((l) => l.k === 'lift' && i >= l.i && i <= l.j)) { vmax = v; peak = i; } });
    const segs = [...legs, ...rest, ...gaps.map((g) => ({ k: 'gap', ...g, ms: g.t1 - g.t0 }))].sort((a, b) => a.t0 - b.t0);
    const sum = (k) => segs.reduce((n, s) => n + (s.k === k ? s.ms : 0), 0);
    const tail = rest.at(-1);
    return { pts, dist: length(pts, pauses, opt.slow ? 10 : 6), ...climb(pts, pauses, opt.slow ? 15000 : 5000), segs, sp, vmax, peak, still, pauseMs: sum('pause'), runMs: sum('run'), liftMs: sum('lift'), now: tail && tail.j === pts.length - 1 ? tail : null };
  }
  /* Auf welcher Piste war jeder Punkt? lines: {key, parts: [Linien], area: Umriss einer Pistenfläche, named, b}. Liefert je Punkt die Linie oder null.
     Gesucht wird die beste Zuordnung für die ganze Abfahrt: Ein Wechsel kostet etwas, sonst springt der Name an Kreuzungen und bei wackelndem GPS hin und her. */
  const WIDE = 80, OFF = 40, SWITCH = 60; // m: so weit gesucht, ab hier eher neben der Piste, Aufschlag je Wechsel
  function onPiste(pts, lines) {
    const inside = (c, r) => { let q = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > c[1]) !== (r[j][1] > c[1]) && c[0] < (r[j][0] - r[i][0]) * (c[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) q = !q; return q; };
    const off = (c, l) => {
      if (l.area && inside(c, l.parts[0])) return 12; // in der Fläche: eine Linie direkt daneben zählt mehr
      const kx = 111320 * Math.cos(c[1] * Math.PI / 180), ky = 110540; let d = Infinity;
      for (const ll of l.parts) for (let i = 1; i < ll.length; i++) {
        const ax = (ll[i - 1][0] - c[0]) * kx, ay = (ll[i - 1][1] - c[1]) * ky, dx = (ll[i][0] - ll[i - 1][0]) * kx, dy = (ll[i][1] - ll[i - 1][1]) * ky, l2 = dx * dx + dy * dy;
        const f = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0; d = Math.min(d, Math.hypot(ax + f * dx, ay + f * dy));
      }
      return d;
    };
    const rows = []; let prev = null;
    pts.forEach((p, i) => {
      const now = new Map([['', { d: OFF, l: null }]]), mx = WIDE / (111320 * Math.cos(p.c[1] * Math.PI / 180)), my = WIDE / 110540;
      for (const l of lines) {
        if (p.c[0] < l.b[0] - mx || p.c[0] > l.b[2] + mx || p.c[1] < l.b[1] - my || p.c[1] > l.b[3] + my) continue;
        const d = off(p.c, l); if (d > WIDE) continue;
        const e = now.get(l.key), v = d + (l.named ? 0 : 15); if (!e || v < e.d) now.set(l.key, { d: v, l });
      }
      const w = i ? Math.min(3, Math.max(0.2, dist(p.c, pts[i - 1].c) / 20)) : 1; // dicht liegende Punkte zählen weniger
      let bk = null, bs = Infinity; if (prev) for (const [k, e] of prev) if (e.s < bs) { bs = e.s; bk = k; }
      for (const [k, e] of now) { const same = prev?.get(k); if (!prev) { e.s = e.d * w; e.from = null; } else if (same && same.s <= bs + SWITCH) { e.s = same.s + e.d * w; e.from = k; } else { e.s = bs + SWITCH + e.d * w; e.from = bk; } }
      rows.push(now); prev = now;
    });
    const out = new Array(pts.length).fill(null); if (!prev) return out;
    let k = [...prev].reduce((a, b) => (b[1].s < a[1].s ? b : a))[0];
    for (let i = pts.length - 1; i >= 0; i--) { const e = rows[i].get(k); out[i] = e.l; k = e.from; }
    return out;
  }
  /* Vergessen zu stoppen: Endet die Aufnahme mit einer Fahrt in Auto, Bus oder Zug?
     Fahrt heißt: 3 Minuten lang schnell und dabei fast eben, das schafft keine Abfahrt und keine Gondel. Kommt danach noch Auf oder Ab, war es nur der Skibus.
     Liefert die Stelle, an der die Fahrt beginnt, sonst -1. */
  const WIN = 180000, FLAT = 0.04, AFTER = 100;
  function drive(pts, slow) {
    const alt = (p) => p.a ?? p.g ?? null, back = (i, ms) => { let a = 0, b = i, r = -1; const T = pts[i].t - ms; while (a <= b) { const m = (a + b) >> 1; if (pts[m].t <= T) { r = m; a = m + 1; } else b = m - 1; } return r; };
    const net = (p, q) => dist(p.c, q.c) / Math.max(1, (q.t - p.t) / 1000);
    const riding = (i) => {
      const k = back(i, WIN); if (k < 0) return false;
      const p = pts[k], q = pts[i], v = net(p, q); if (v < (slow ? 8 : 11)) return false;
      return alt(p) === null || alt(q) === null ? v > 25 : Math.abs(alt(p) - alt(q)) < dist(p.c, q.c) * FLAT;
    };
    let s = pts.length - 1, lo = Infinity, hi = -Infinity;
    for (; s >= 0; s--) { const a = alt(pts[s]); if (a !== null) { lo = Math.min(lo, a); hi = Math.max(hi, a); } if (hi - lo > AFTER) return -1; if (riding(s)) break; }
    if (s < 0) return -1;
    for (let i = s; i >= 0 && pts[s].t - pts[i].t <= 600000; i--) if (riding(i)) s = i; // Ortschaften und Ampeln gehören dazu
    let w = back(s, WIN);
    if (pts[w + 1].t - pts[w].t < 120000) { // Anfahrt bis zum letzten Halt davor, aber nicht über eine Lücke ohne Punkte hinweg
      const from = pts[w]; let m = w; while (m < s && dist(from.c, pts[m + 1].c) < 60) m++; w = m; // stand erst noch am Parkplatz
      if (net(pts[Math.max(0, back(w, 60000))], pts[w]) > 3) for (let i = w; i > 0 && pts[i].t - pts[i - 1].t < 120000; i--) { const k = back(i, 60000); if (k < 0 || net(pts[k], pts[i]) <= 3) break; w = k; }
    }
    return w > 0 && pts[w].t - pts[0].t >= 60000 ? w : -1; // die ganze Aufnahme war eine Fahrt: nichts abzuschneiden
  }
  return { analyse, speeds, climb, drive, onPiste, PAUSE };
})();
if (typeof module !== 'undefined') module.exports = Track;
