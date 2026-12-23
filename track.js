'use strict';
/* Auswertung einer Aufnahme: Abfahrten, Lifte, Aufstiege und Pausen. Ohne Oberfläche, auch in Node ladbar.
   Punkte: { c: [lon, lat], t: ms, a: Höhe in m oder null }, zeitlich sortiert. */
const Track = (() => {
  const PAUSE = 5 * 60000; // so lange stehen gilt als Pause
  const STAND = 45000;     // kürzeres Stehen beendet nur Abfahrt oder Lift (Anstehen, Warten auf andere)
  const RADIUS = 50, MERGE_M = 100, MERGE_MS = 120000; // GPS wackelt, kurze Ausreißer trennen eine Pause nicht
  const PHASE = 30;        // Höhenunterschied, ab dem ein Richtungswechsel zählt
  const EDGE = 8;          // so nah am höchsten oder tiefsten Punkt gilt Stehen als davor oder danach
  const LIFT_RATE = 1000;  // Höhenmeter pro Stunde, darüber ist es ein Lift

  const dist = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 110540);

  /* Stellen, an denen jemand geblieben ist. Fehlen Punkte (Handy gesperrt, kein Empfang in der Hütte),
     zählt es auch, wenn es am selben Ort weitergeht. */
  function stays(pts, dAlt) {
    const same = (p, q, r) => dist(p.c, q.c) <= r && (p.a === null || q.a === null || Math.abs(p.a - q.a) <= dAlt);
    const out = [];
    for (let i = 0; i < pts.length - 1;) {
      let j = i; while (j + 1 < pts.length && same(pts[i], pts[j + 1], RADIUS)) j++;
      if (pts[j].t - pts[i].t < STAND) { i++; continue; }
      const last = out.at(-1);
      if (last && pts[i].t - pts[last.j].t <= MERGE_MS && same(pts[last.i], pts[i], MERGE_M)) last.j = j;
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

  /* opt.slow: langsame Sportart, dort trennt die Höhe Pause und steilen Aufstieg
     opt.onLift(c): liegt der Ort mitten auf einer Liftstrecke? */
  function analyse(pts, opt = {}) {
    const st = stays(pts, opt.slow ? 15 : 30), long = st.filter((s) => s.t1 - s.t0 >= PAUSE);
    const ph = phases(pts);
    for (const s of long) { // Lift steht: gehört zur Liftfahrt
      const up = ph.find((p) => p.dir > 0 && s.i > p.i && s.j < p.j), a = pts[s.i].a;
      s.halt = !!(up && a !== null && a > pts[up.i].a + 20 && a < pts[up.j].a - 20 && opt.onLift && opt.onLift(pts[s.i].c));
    }
    const pauses = long.filter((s) => !s.halt), gaps = [];
    for (let i = 1; i < pts.length; i++) if (pts[i].t - pts[i - 1].t >= PAUSE && !long.some((s) => i > s.i && i <= s.j)) gaps.push({ i: i - 1, j: i, t0: pts[i - 1].t, t1: pts[i].t });
    const within = (list, t0, t1) => list.reduce((n, s) => n + Math.max(0, Math.min(t1, s.t1) - Math.max(t0, s.t0)), 0);

    const legs = [];
    for (const p of ph) {
      const A = pts[p.i], B = pts[p.j]; let i0 = p.i, i1 = p.j;
      for (let i = p.i; i <= p.j; i++) if (pts[i].a !== null && Math.abs(pts[i].a - A.a) <= EDGE) i0 = i;
      for (let i = p.j; i >= p.i; i--) if (pts[i].a !== null && Math.abs(pts[i].a - B.a) <= EDGE) i1 = i;
      // Stehen am Anfang und Ende gehört nicht zur Fahrt
      const pre = st.filter((s) => !s.halt && s.i <= i0 && s.j > p.i && s.j < i1).at(-1), post = st.find((s) => !s.halt && s.j >= i1 && s.i < p.j && s.i > i0);
      const hm = Math.round(Math.abs(B.a - A.a)), halts = long.filter((s) => s.halt);
      const net = (t0, t1) => t1 - t0 - within(pauses, t0, t1) - within(halts, t0, t1);
      const lift = p.dir > 0 && hm / Math.max(1, net(pts[i0].t, pts[i1].t)) * 3600000 > LIFT_RATE;
      // beim Lift zählt auch flaches Hinfahren zur Talstation nicht mit
      const i = lift ? i0 : pre ? pre.j : p.i, j = lift ? i1 : post ? post.i : p.j, t0 = pts[i].t, t1 = pts[j].t;
      const stop = within(pauses, t0, t1), gap = within(gaps, t0, t1), k = p.dir < 0 ? 'run' : lift ? 'lift' : 'climb';
      const ms = Math.max(0, t1 - t0 - stop - (k === 'run' ? gap : 0));
      let m = 0, vmax = 0;
      for (let q = i + 1; q <= j; q++) {
        if (pauses.some((s) => q > s.i && q <= s.j)) continue;
        const d = dist(pts[q - 1].c, pts[q].c), v = d / Math.max(0.001, (pts[q].t - pts[q - 1].t) / 1000);
        m += d; if (v < 40) vmax = Math.max(vmax, v);
      }
      legs.push({ k, t0, t1, ms, hm, m: Math.round(m), vmax, i, j, ...(p.open && { open: true }) });
    }
    const rest = pauses.map((s) => {
      const next = legs.find((l) => l.k === 'lift' && l.t0 >= s.t1 - 1000 && l.t0 - s.t1 < 90000);
      return { k: 'pause', t0: s.t0, t1: s.t1, ms: s.t1 - s.t0, i: s.i, j: s.j, ...(next && s.t1 - s.t0 <= 20 * 60000 && { queue: true }) };
    });
    let still = 0; // Strecke, die nur durch wackelndes GPS im Stehen entstanden ist
    for (const s of pauses) for (let q = s.i + 1; q <= s.j; q++) still += dist(pts[q - 1].c, pts[q].c);
    const segs = [...legs, ...rest, ...gaps.map((g) => ({ k: 'gap', ...g, ms: g.t1 - g.t0 }))].sort((a, b) => a.t0 - b.t0);
    const sum = (k) => segs.reduce((n, s) => n + (s.k === k ? s.ms : 0), 0);
    const tail = rest.at(-1);
    return { segs, still, pauseMs: sum('pause'), runMs: sum('run'), liftMs: sum('lift'), now: tail && tail.j === pts.length - 1 ? tail : null };
  }
  return { analyse, PAUSE };
})();
if (typeof module !== 'undefined') module.exports = Track;
