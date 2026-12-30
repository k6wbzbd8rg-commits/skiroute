'use strict';
/* Routenplaner: baut aus Fragebogen-Angaben eine individuelle Route.
   planSki  – Rundtour durchs Skigebiet: Lifte und Pisten werden zu einem Netz verbunden.
   planGroups – zwei Skirunden für unterschiedliches Können mit gemeinsamem Treffpunkt.
   planWalk – Rundweg zu Fuß auf dem Netz der markierten Wege.
   Reine Rechenlogik ohne Oberfläche, damit sie sich einzeln testen lässt. */
const Planner = (() => {
  const RAD = Math.PI / 180;

  /* Warteschlange nach Kosten */
  class Heap {
    constructor() { this.k = []; this.v = []; }
    get size() { return this.k.length; }
    push(key, val) {
      const { k, v } = this; let i = k.length; k.push(key); v.push(val);
      while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
      k[i] = key; v[i] = val;
    }
    pop() {
      const { k, v } = this, top = v[0], key = k.pop(), val = v.pop(), n = k.length;
      if (n) {
        let i = 0;
        for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
        k[i] = key; v[i] = val;
      }
      return top;
    }
  }
  const projector = (c) => { const kx = 111320 * Math.cos(c[1] * RAD), ky = 110540; return (p) => [(p[0] - c[0]) * kx, (p[1] - c[1]) * ky]; };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  function densify(ll, alts, xy, step) {
    const L = [ll[0]], A = [alts[0]], P = [xy(ll[0])];
    for (let i = 1; i < ll.length; i++) {
      const a = P[P.length - 1], b = xy(ll[i]), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      const l0 = ll[i - 1], a0 = alts[i - 1];
      for (let j = 1; j <= n; j++) { const f = j / n; L.push([l0[0] + (ll[i][0] - l0[0]) * f, l0[1] + (ll[i][1] - l0[1]) * f]); A.push(a0 + (alts[i] - a0) * f); P.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    }
    return { L, A, P };
  }
  class Grid {
    constructor(size) { this.s = size; this.m = new Map(); }
    add(p, id) { const k = Math.floor(p[0] / this.s) * 100003 + Math.floor(p[1] / this.s); const a = this.m.get(k); a ? a.push(id) : this.m.set(k, [id]); }
    near(p, r, fn) {
      const s = this.s;
      for (let x = Math.floor((p[0] - r) / s); x <= Math.floor((p[0] + r) / s); x++) for (let y = Math.floor((p[1] - r) / s); y <= Math.floor((p[1] + r) / s); y++) { const a = this.m.get(x * 100003 + y); if (a) for (const id of a) fn(id); }
    }
  }

  /* ---------- Skigebiet ---------- */
  const STEP = 40, SEG = 5; // Punkte alle 40 m, Abschnitte zu 200 m
  const LIFT_MS = { cable_car: 8, gondola: 5.5, mixed_lift: 5, chair_lift: 4.2, magic_carpet: 0.8, rope_tow: 1.5 }; // m/s, Schlepplifte 2,8
  const SKI_MS = [0, 2.5, 4, 5.5, 6.5]; // Durchschnitt mit kurzen Stopps
  const DOWN_OK = new Set(['cable_car', 'gondola']);
  const PREFS = { // Wert je Meter Piste nach Farbe: blau, rot, schwarz, Experten/Freeride
    explore: { w: [0, 1, 1, 0.8, 0.8], cell: 450 }, easy: { w: [0, 1.2, 0.5, 0.1, 0], cell: 200 },
    sport: { w: [0, 0.45, 1.2, 1.7, 1.7], cell: 120 }, freeride: { w: [0, 0.4, 0.9, 1.3, 3.5], cell: 120 },
  };

  /* far: auch weitere Fußwege im Ort und über flache Übergänge, nur als zweiter Versuch (planSki) */
  function buildSki(pistes, lifts, center, far = false) {
    const xy = projector(center), P = [], L = [], A = [], pid = [], pos = [], out = [], runs = [], grid = new Grid(60);
    for (const r of pistes) {
      const a = r.ll[0], b = r.ll[r.ll.length - 1];
      if (r.ll.length < 2 || (r.ll.length > 3 && a[0] === b[0] && a[1] === b[1])) continue; // Flächen sind keine Fahrlinie
      if (r.id[0] === 'r' && r.len > 6000) continue; // Sammelrouten wie die Sellaronda führen auch über Lifte
      const d = densify(r.ll, r.alts, xy, STEP), id = runs.length, base = P.length; let low = Infinity;
      runs.push({ r, base, n: d.P.length });
      const flat = Math.abs(r.alts[0] - r.alts[r.alts.length - 1]) < Math.min(20, r.len * 0.03);
      for (let i = 0; i < d.P.length; i++) {
        P.push(d.P[i]); L.push(d.L[i]); A.push(d.A[i]); pid.push(id); pos.push(i); out.push([]); grid.add(d.P[i], base + i);
        low = Math.min(low, d.A[i]);
        if (d.A[i] - low > 25) continue; // längere Gegensteigung fährt niemand
        if (i) { const m = Math.hypot(d.P[i][0] - d.P[i - 1][0], d.P[i][1] - d.P[i - 1][1]); out[base + i - 1].push([base + i, m, 0]); if (flat) out[base + i].push([base + i - 1, m, 1]); }
      }
    }
    // nächster Punkt je anderer Piste im Umkreis
    const nearest = (p, r, skip, ok) => { const best = new Map(); grid.near(p, r, (j) => { if (pid[j] === skip || !ok(j)) return; const m = Math.hypot(P[j][0] - p[0], P[j][1] - p[1]); if (m <= r && !(best.get(pid[j])?.[1] <= m)) best.set(pid[j], [j, m]); }); return best.values(); };
    for (let i = 0; i < pid.length; i++) {
      const run = runs[pid[i]], end = pos[i] === run.n - 1, start = pos[i] === 0;
      for (const [j, m] of nearest(P[i], end ? 90 : 30, pid[i], (j) => A[j] <= A[i] + 4)) out[i].push([j, m, 2]);
      if (start) for (const [j, m] of nearest(P[i], 70, pid[i], (j) => A[i] <= A[j] + 4)) if (m > 30) out[j].push([i, m, 2]);
    }
    const LF = [];
    for (const l of lifts) {
      if (!l.alts || l.ll.length < 2) continue;
      const a = l.ll[0], b = l.ll[l.ll.length - 1], pa = xy(a), pb = xy(b), len = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      if (len < 120) continue;
      const wait = l.type === 'cable_car' ? 480 : 240, time = len / (LIFT_MS[l.type] || 2.8) + wait;
      const mk = (from, to, pf, pt, af, at, down) => LF.push({ l, down, from, to, pf, pt, af, at, len, time });
      mk(a, b, pa, pb, l.alts[0], l.alts[1], false);
      if (DOWN_OK.has(l.type)) mk(b, a, pb, pa, l.alts[1], l.alts[0], true);
    }
    LF.forEach((f) => { // Übergänge Piste ↔ Lift ↔ Lift
      f.exits = [...nearest(f.pt, 130, -1, (j) => A[j] <= f.at + 12)];
      f.walk = [];
      LF.forEach((g, gi) => { if (g.l === f.l) return; const m = Math.hypot(g.pf[0] - f.pt[0], g.pf[1] - f.pt[1]); if (m <= (far ? 450 : 160) && Math.abs(g.af - f.at) < (far ? 40 : 25)) f.walk.push([gi, m]); });
    });
    const entry = new Map(); // Pistenpunkt → [Lift, Meter]
    LF.forEach((f, fi) => { for (const [j, m] of nearest(f.pf, far ? 450 : 130, -1, (j) => A[j] >= f.af - 12 && (!far || Math.hypot(P[j][0] - f.pf[0], P[j][1] - f.pf[1]) <= 130 || (pos[j] === runs[pid[j]].n - 1 && A[j] - f.af < 40)))) { const e = entry.get(j) || []; e.push([fi, m]); entry.set(j, e); } });
    return { xy, P, L, A, pid, pos, out, runs, LF, entry, src: far ? null : [pistes, lifts, center] };
  }
  /* Mehrere Vorlieben zusammen: je Pistenfarbe zählt der höchste Wert */
  const TIP = 1e9, VIEW = 2e9; // besondere „Zellen“: Tipp am Weg, Aussichtspunkt
  const has = (o, p) => o.prefs.includes(p);
  function mixPrefs(o) {
    const l = o.prefs.filter((p) => PREFS[p]).map((p) => PREFS[p]); if (!l.length) l.push(PREFS.explore);
    return { w: [0, 1, 2, 3, 4].map((g) => Math.max(...l.map((x) => x.w[g]))), cell: Math.max(...l.map((x) => x.cell)), tip: has(o, 'hut') ? 2600 : 900, view: has(o, 'view') ? 1500 : 0 };
  }
  /* o.live: {lift: Map, run: Map} mit 'open' | 'closed', fehlend = unbekannt. Ohne o.live gibt es keine aktuelle Meldung. */
  const liftSt = (o, l) => (o.live ? o.live.lift.get(l.id) || 'unknown' : 'none');
  const runSt = (o, r) => (o.live ? o.live.run.get(r.id) || 'unknown' : 'none');
  const isFree = (r) => r.osm === 'freeride' || /skiroute|itin[eé]ra/i.test(r.name || ''); // Skirouten sind nicht präpariert
  const statusOk = (r, o) => { const s = runSt(o, r); return s !== 'closed' && (s !== 'unknown' || (r.grade < 3 && !isFree(r))); }; // Schwarz und Freeride nur, wenn als offen gemeldet
  const allowed = (r, o) => statusOk(r, o) && (isFree(r) ? has(o, 'freeride') && o.level >= 3 : r.grade <= o.level || (o.relax && r.grade <= o.level + 1));

  /* Beste Abfahrten von einer Bergstation zu allen erreichbaren Talstationen */
  function descend(G, f, o, noise, target) {
    const { out, runs, pid, P } = G, n = pid.length, cost = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), h = new Heap();
    const w = mixPrefs(o).w, mult = runs.map((q, i) => (allowed(q.r, o) ? (1.5 - Math.min(1, w[q.r.grade] || 0.1) * 0.5) * noise[i] * (q.r.grade > o.level ? 5 : 1) * (runSt(o, q.r) === 'unknown' ? 1.4 : 1) : Infinity));
    for (const [j, m] of f.exits) { const c = m * 2; if (mult[pid[j]] < Infinity && c < cost[j]) { cost[j] = c; h.push(c, j); } }
    const hit = new Map(), fin = { c: Infinity, j: -1 };
    while (h.size) {
      const u = h.pop(); if (done[u]) continue; done[u] = 1; const c = cost[u];
      if (c > 25000) break;
      const e = G.entry.get(u); if (e) for (const [li, m] of e) { if (liftSt(o, G.LF[li].l) === 'closed') continue; const cc = c + m * 2; if (!(hit.get(li)?.c <= cc)) hit.set(li, { c: cc, j: u, m }); }
      if (target) { const m = Math.hypot(P[u][0] - target.p[0], P[u][1] - target.p[1]); if (m < target.r && c + m * 2 < fin.c) { fin.c = c + m * 2; fin.j = u; fin.m = m; } }
      for (const [v, m, kind] of out[u]) { const k = mult[pid[v]]; if (k === Infinity) continue; const nc = c + (kind === 0 ? m * k : kind === 1 ? m * k * 3 : m * 2 + 25); if (nc < cost[v]) { cost[v] = nc; prev[v] = u; h.push(nc, v); } }
    }
    const trace = (j, extra) => {
      const nodes = []; for (let x = j; x >= 0; x = prev[x]) nodes.push(x); nodes.reverse();
      const segs = new Map(); let dist = 0, walk = extra;
      for (let i = 1; i < nodes.length; i++) { const a = nodes[i - 1], b = nodes[i], m = Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); if (pid[a] === pid[b]) { dist += m; const s = pid[b] * 4096 + Math.floor(pos(b) / SEG); segs.set(s, (segs.get(s) || 0) + m); } else walk += m; }
      const cells = new Set(nodes.map((x) => Math.floor(P[x][0] / 1000) * 1009 + Math.floor(P[x][1] / 1000)));
      return { nodes, segs: [...segs], cells: [...cells], dist, time: dist / SKI_MS[o.level] + walk / 1.2 };
    };
    const pos = (x) => G.pos[x];
    const res = new Map(); for (const [li, q] of hit) if (G.LF[li].l !== f.l || !G.LF[li].down) res.set(li, trace(q.j, q.m));
    for (const [li, m] of f.walk) if (liftSt(o, G.LF[li].l) !== 'closed') if (!res.has(li) || res.get(li).time > m / 1.2 + 120) if (!res.has(li)) res.set(li, { nodes: [], segs: [], cells: [], dist: 0, time: m / 1.2 });
    return { res, fin: fin.j >= 0 ? trace(fin.j, fin.m) : null };
  }

  /* Einstiege ins Skigebiet: Talstationen, die man nicht erst mit einem tiefer gelegenen Lift erreicht */
  function skiStarts(G, near, o) {
    const p = G.xy(near), LF = G.LF, noise = G.runs.map(() => 1), q0 = { level: 4, prefs: ['freeride'], ...o, relax: true, live: null };
    const next = LF.map((f) => [...descend(G, f, q0, noise).res.keys()]);
    const reach = LF.map((f, i) => { const s = new Set([i]), q = [i]; while (q.length) for (const v of next[q.pop()]) if (!s.has(v)) { s.add(v); q.push(v); } return s.size; });
    const inner = new Set();
    LF.forEach((f, i) => { if (f.down || f.len < 500) return; for (const j of next[i]) { const g = LF[j]; if (!g.down && g.l !== f.l && g.af - f.af > 90 && Math.hypot(g.pf[0] - f.pf[0], g.pf[1] - f.pf[1]) < 7000) inner.add(j); } });
    const main = (t) => t === 'gondola' || t === 'cable_car' || t === 'chair_lift' || t === 'mixed_lift';
    const c = LF.map((f, i) => ({ i, f, d: Math.hypot(f.pf[0] - p[0], f.pf[1] - p[1]), reach: reach[i] })).filter((x) => !x.f.down && !inner.has(x.i) && x.f.len > 350 && x.f.l.type !== 'magic_carpet' && x.f.l.type !== 'rope_tow');
    const local = c.some((x) => x.d < 3500 && x.reach >= 3) ? 3500 : 12000; // erst die Lifte am Ort, sonst das nächste Gebiet
    const big = Math.max(0, ...c.filter((x) => x.d < local).map((x) => x.reach));
    const l = c.filter((x) => x.d < (o.wide || local) && x.reach >= Math.min(big * 0.9, 5) && x.reach >= 2), m = l.filter((x) => main(x.f.l.type) && x.f.len > 700);
    const list = m.length ? m : l, low = Math.min(...list.map((x) => x.f.af)), high = (x) => (x.f.af > low + 500 ? 1 : 0); // mitten am Berg beginnt niemand
    return list.sort((a, b) => high(a) - high(b) || a.d - b.d).slice(0, 14);
  }

  /* o: {level, hours, prefs, breakMin, start (Lift-Id), seed, live, tips: [{c} oder {ref}]}
     Reichen die passenden Pisten nicht für die Zeit, sind kurze Stücke eine Stufe schwerer erlaubt (stat.over). */
  /* Bergstationen, die alles im Umkreis von 3 km überragen: dort ist die Aussicht am weitesten */
  function viewLifts(G) {
    return G.view ||= new Set(G.LF.map((f, i) => i).filter((i) => { const f = G.LF[i]; return !f.down && f.at - f.af > 150 && G.LF.every((g, j) => g.down || g.at < f.at || (g.at === f.at && j >= i) || Math.hypot(g.pt[0] - f.pt[0], g.pt[1] - f.pt[1]) > 3000); }));
  }
  function planSki(G, o) { // o.strict: nichts Schwereres, auch wenn die Runde kurz bleibt
    const T = o.hours * 3600 - (o.breakMin || 0) * 60, full = 0.75 * T, far = () => (G.src ? (G.far ||= buildSki(...G.src, true)) : G);
    let r = planOnce(G, o); const longer = (s) => { if (s && (!r || s.time > r.time * 1.3)) r = s; };
    if (r && r.time > full) return r;
    longer(planOnce(far(), o)); // mit etwas längeren Fußwegen
    if (o.strict || o.level >= 4 || (r && r.time > Math.min(5400, full))) return r; // lieber kürzer als zu schwer
    longer(planOnce(G, { ...o, relax: true })); if (!r || r.time <= full) longer(planOnce(far(), { ...o, relax: true }));
    return r;
  }
  function planOnce(G, o) {
    const { LF } = G, si = LF.findIndex((f) => f.l.id === o.start && !f.down); if (si < 0 || liftSt(o, LF[si].l) === 'closed') return null;
    const T = o.hours * 3600 - (o.breakMin || 0) * 60, S = LF[si], rnd = rng(o.seed || 1), pf = mixPrefs(o);
    const target = { p: S.pf, r: 300 };
    const V = o.seed > 1 ? 3 : 2, hops = LF.map(() => []), finish = LF.map(() => null);
    for (let v = 0; v < V; v++) {
      const noise = G.runs.map(() => (v || o.seed > 1 ? 1 + rnd() * 1.8 : 1));
      LF.forEach((f, i) => {
        const d = descend(G, f, o, noise, target);
        for (const [li, p] of d.res) if (!v || p.nodes.length) hops[i].push([li, p]);
        if (d.fin && (!finish[i] || d.fin.dist > finish[i].dist * 1.05)) finish[i] = d.fin;
        if (!finish[i]) { const m = Math.hypot(f.pt[0] - S.pf[0], f.pt[1] - S.pf[1]); if (m < 300) finish[i] = { nodes: [], segs: [], cells: [], dist: 0, time: m / 1.2 }; }
      });
    }
    // Tipps und Aussichtspunkte an Bergstation und Abfahrt vormerken
    const tipAt = new Map(), top = viewLifts(G);
    const topMarks = LF.map((f, i) => (top.has(i) ? [VIEW + i] : []));
    (o.tips || []).forEach((tp, i) => {
      if (tp.ref) return G.pid.forEach((id, n) => { if (G.runs[id].r.ref === tp.ref && Math.hypot(G.P[n][0] - G.xy(tp.c)[0], G.P[n][1] - G.xy(tp.c)[1]) < 2500) tipAt.set(n, TIP + i); });
      const q = G.xy(tp.c); G.P.forEach((x, n) => { if (Math.hypot(x[0] - q[0], x[1] - q[1]) < 180) tipAt.set(n, TIP + i); });
      LF.forEach((f, n) => { if (Math.hypot(f.pt[0] - q[0], f.pt[1] - q[1]) < 250) topMarks[n].push(TIP + i); });
    });
    const mark = (p, i) => { const e = new Set(topMarks[i]); for (const n of p.nodes) if (tipAt.has(n)) e.add(tipAt.get(n)); if (e.size) p.cells = [...p.cells, ...e]; };
    hops.forEach((h, i) => h.forEach(([, p]) => mark(p, i))); finish.forEach((p, i) => p && mark(p, i));
    // schnellster Rückweg von jeder Bergstation
    const ret = finish.map((q) => (q ? q.time : Infinity));
    for (let k = 0, ch = true; ch && k < 60; k++) { ch = false; for (let i = 0; i < LF.length; i++) for (const [j, p] of hops[i]) { const c = p.time + LF[j].time + ret[j]; if (c < ret[i] - 1) { ret[i] = c; ch = true; } } }
    if (ret[si] === Infinity) return null;
    const jitter = LF.map(() => (o.seed > 1 ? (rnd() - 0.5) * 1600 : 0));
    const gain = (st, p) => { let s = 0; for (const [id, m] of p.segs) { const g = w[Math.floor(id / 4096)]; s += m * g * (st.seen.has(id) ? 0.12 : 1); } for (const c of p.cells) if (!st.cells.has(c)) s += c >= VIEW ? pf.view : c >= TIP ? pf.tip : pf.cell; return s - Math.max(0, p.time - p.dist / SKI_MS[o.level]) * 1.5; };
    const w = G.runs.map((q) => (pf.w[isFree(q.r) ? 4 : q.r.grade] || 0) * (q.r.grade > o.level ? 0.1 : 1)); // Schwereres nur als Verbindung
    const BK = 300, nb = Math.ceil(T * 1.1 / BK) + 1, buckets = Array.from({ length: nb }, () => []), ends = [];
    const first = { li: si, t: S.time, score: 0, used: new Map([[S.l.id, 1]]), seen: new Set(), cells: new Set(), prev: null, path: null };
    buckets[Math.min(nb - 1, Math.floor(first.t / BK))].push(first);
    const real = (st) => { if (st.seen) return st; const a = st.prev; st.used = new Map(a.used); st.used.set(LF[st.li].l.id, (a.used.get(LF[st.li].l.id) || 0) + 1); st.seen = new Set(a.seen); st.cells = new Set(a.cells); for (const [id] of st.path.segs) st.seen.add(id); for (const c of st.path.cells) st.cells.add(c); return st; };
    for (const B of buckets) {
      B.sort((a, b) => b.score - a.score);
      const per = new Map(); let kept = 0;
      for (const st of B) {
        const c = per.get(st.li) || 0; if (c >= 5) continue; per.set(st.li, c + 1); if (++kept > 60) break;
        real(st);
        const fin = finish[st.li];
        if (fin && st.t + fin.time <= T * 1.04) { const t = st.t + fin.time; ends.push({ st, fin, t, score: st.score + gain(st, fin) - Math.max(0, T * 0.93 - t) * 2.5 }); }
        for (const [j, p] of hops[st.li]) {
          const f = LF[j], t = st.t + p.time + f.time; if (t + ret[j] > T * 1.04) continue;
          const u = st.used.get(f.l.id) || 0;
          const pen = u * 900 * (1 + u) + (f.down ? 1500 : 0) + (f.l.type === 'magic_carpet' || f.l.type === 'rope_tow' ? 900 : 0) + (liftSt(o, f.l) === 'unknown' ? 500 : 0);
          buckets[Math.floor(t / BK)].push({ li: j, t, score: st.score + gain(st, p) - pen + (u ? 0 : 150 + jitter[j]), prev: st, path: p });
        }
      }
    }
    if (!ends.length) return null;
    const best = ends.reduce((a, b) => (b.score > a.score ? b : a));
    const chain = []; for (let s = best.st; s; s = s.prev) chain.push(s); chain.reverse();
    return assemble(G, chain, best, o);
  }

  function assemble(G, chain, best, o) {
    const { LF, runs, L, A, pid, P } = G, ll = [], alts = [], steps = []; let d = 0, t = 0, last = null;
    const stat = { lifts: 0, runM: 0, down: 0, up: 0, m: [0, 0, 0, 0, 0], maxGrade: 0, over: 0, unk: 0 };
    const add = (c, a, p) => { if (last) { const m = Math.hypot(p[0] - last[0], p[1] - last[1]); if (m < 0.5) return; d += m; } ll.push(c); alts.push(a); last = p; };
    const part = (r, m) => ({ id: r.id, label: r.ref || r.name || '', name: r.name, grade: r.grade, free: isFree(r), st: runSt(o, r), m });
    const ski = (path) => {
      if (!path) return; const t0 = t, d0 = d; let cur = null; const parts = [];
      path.nodes.forEach((x, i) => {
        const y = path.nodes[i - 1], same = i && pid[x] === pid[y];
        if (same) { const m = Math.hypot(P[x][0] - P[y][0], P[x][1] - P[y][1]); if (!cur || cur.id !== pid[x]) parts.push(cur = { id: pid[x], m: 0 }); cur.m += m; const g = runs[pid[x]].r.grade; stat.m[g] += m; stat.runM += m; if (g > o.level) stat.over += m; if (runSt(o, runs[pid[x]].r) === 'unknown') stat.unk += m; stat.maxGrade = Math.max(stat.maxGrade, g); if (A[y] > A[x]) stat.down += A[y] - A[x]; }
        add(L[x], A[x], P[x]);
      });
      t += path.time;
      const list = []; // kurze Übergänge weglassen, gleiche Pisten zusammenfassen
      for (const q of parts) { const r = runs[q.id].r, label = r.ref || r.name || ''; const p = list[list.length - 1]; if (p && p.label === label && p.grade === r.grade && p.st === runSt(o, r)) p.m += q.m; else if (q.m >= 150) list.push(part(r, q.m)); }
      if (!list.length && parts.length) { const q = parts.reduce((a, b) => (b.m > a.m ? b : a)), r = runs[q.id].r; if (q.m > 60) list.push(part(r, q.m)); }
      if (list.length) steps.push({ k: 'run', parts: list, m: path.dist, d0, t0, t1: t });
    };
    chain.forEach((s) => {
      ski(s.path); const f = LF[s.li], n = Math.max(1, Math.ceil(f.len / 100)), gap = last ? Math.hypot(f.pf[0] - last[0], f.pf[1] - last[1]) : 0;
      if (gap > 160) { // Fußweg zum nächsten Lift als eigener Schritt; die Zeit steckt schon in der Abfahrt davor
        const w = Math.min(gap / 1.2, s.path ? s.path.time : 0), q = steps[steps.length - 1], p0 = d; if (q && q.k === 'run' && q.t1 === t) q.t1 = t - w;
        steps.push({ k: 'walk', m: Math.round(gap), d0: p0, t0: t - w, t1: t });
      }
      const t0 = t; add(f.from, f.af, f.pf); const d1 = d;
      for (let i = 1; i <= n; i++) { const q = i / n; add([f.from[0] + (f.to[0] - f.from[0]) * q, f.from[1] + (f.to[1] - f.from[1]) * q], f.af + (f.at - f.af) * q, [f.pf[0] + (f.pt[0] - f.pf[0]) * q, f.pf[1] + (f.pt[1] - f.pf[1]) * q]); }
      t += f.time; stat.lifts++; if (f.down) stat.down += f.af - f.at; else stat.up += f.at - f.af;
      steps.push({ k: f.down ? 'dl' : 'lift', view: viewLifts(G).has(G.LF.indexOf(f)), id: f.l.id, st: liftSt(o, f.l), name: f.l.name, type: f.l.type, hm: Math.round(Math.abs(f.at - f.af)), d0: d1, t0, t1: t });
    });
    ski(best.fin);
    steps.forEach((s, i) => (s.d1 = i + 1 < steps.length ? steps[i + 1].d0 : d));
    return { ll, alts, steps, stat, len: Math.round(d), time: t, code: encodeSki(G, chain, best.fin), sig: chain.map((s) => LF[s.li].l.id + (LF[s.li].down ? '-' : '')).join() };
  }

  /* ---------- Fertige Runde als Zahlenliste, zum Verschicken im Link ---------- */
  /* Pisten und Lifte stehen mit ihrer OpenStreetMap-Nummer darin. So bleibt die Runde gleich, auch wenn sich dieser Planer ändert. */
  const idNum = (id) => +id.slice(1) * 2 + (id[0] === 'r' ? 1 : 0), numId = (n) => (n % 2 ? 'r' : 'w') + Math.floor(n / 2);
  function encodeSki(G, chain, fin) {
    const ids = new Map(), body = [], ix = (id) => { if (!ids.has(id)) ids.set(id, ids.size); return ids.get(id); };
    const path = (p) => {
      if (!p) return body.push(-1);
      const segs = [];
      for (const x of p.nodes) { const s = segs[segs.length - 1], a = G.pos[x], id = G.pid[x]; if (s && s.id === id && Math.abs(a - s.b) === 1 && (s.a === s.b || Math.sign(a - s.b) === Math.sign(s.b - s.a))) s.b = a; else segs.push({ id, a, b: a }); }
      body.push(Math.round(p.time), segs.length); for (const s of segs) body.push(ix(G.runs[s.id].r.id), s.a, s.b - s.a);
    };
    for (const s of chain) { path(s.path); body.push(ix(G.LF[s.li].l.id) * 2 + (G.LF[s.li].down ? 1 : 0)); }
    path(fin);
    return [ids.size, ...[...ids.keys()].map(idNum), chain.length, ...body];
  }
  /* Gegenstück: null, wenn die Liste kaputt ist oder es eine Piste oder einen Lift nicht mehr gibt */
  function restoreSki(G, code, o) {
    let i = 0; const next = () => { const v = code[i++]; if (!Number.isInteger(v)) throw new Error('code'); return v; };
    try {
      const ids = Array.from({ length: Math.min(500, next()) }, () => numId(next())), runOf = new Map(G.runs.map((q, k) => [q.r.id, k])), n = next(), chain = [];
      const path = () => {
        const time = next(); if (time < 0) return null;
        const nodes = []; let dist = 0;
        for (let k = next(); k > 0; k--) {
          const run = G.runs[runOf.get(ids[next()])], a = next(), d = next(), b = a + d;
          if (!run || a < 0 || b < 0 || a >= run.n || b >= run.n) throw new Error('run');
          for (let p = a, s = Math.sign(d) || 1; ; p += s) { const x = run.base + p; if (p !== a) dist += Math.hypot(G.P[x][0] - G.P[x - s][0], G.P[x][1] - G.P[x - s][1]); nodes.push(x); if (p === b) break; }
        }
        return { nodes, dist, time, segs: [], cells: [] };
      };
      if (n < 1 || n > 200) return null;
      for (let k = 0; k < n; k++) { const p = path(), v = next(), li = G.LF.findIndex((f) => f.l.id === ids[Math.floor(v / 2)] && f.down === (v % 2 === 1)); if (li < 0) return null; chain.push({ li, path: p }); }
      return assemble(G, chain, { fin: path() }, o);
    } catch { return null; }
  }

  /* ---------- Zwei Gruppen mit gemeinsamem Treffpunkt ---------- */
  const MEET_WAIT = 1800; // länger als 30 min soll niemand warten
  /* Stellen, an denen man wirklich steht: Hütten direkt an einer Abfahrt und Bergstationen. Hütten unter einem Lift zählen nicht. */
  function stops(G, r, huts) {
    const P = r.ll.map(G.xy), d = [0], out = []; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    r.steps.forEach((s) => {
      if (s.k === 'walk') return;
      if (s.k !== 'run') { if (s.k === 'lift') out.push({ key: 'l' + s.id, type: 'lift', name: s.name, t: s.t1, i: d.findIndex((x) => x >= s.d1 - 1) }); return; }
      const near = new Map();
      for (let i = 0; i < P.length; i++) { if (d[i] < s.d0 || d[i] > s.d1) continue; for (const h of huts) { const m = Math.hypot(h.p[0] - P[i][0], h.p[1] - P[i][1]); if (m < 120 && !(near.get(h)?.m <= m)) near.set(h, { m, i }); } }
      for (const [h, q] of near) out.push({ key: 'h' + h.c.join(), type: 'hut', name: h.name, c: h.c, i: q.i, t: s.t0 + (s.t1 - s.t0) * (d[q.i] - s.d0) / Math.max(1, s.d1 - s.d0) });
    });
    for (const x of out) { x.d = d[x.i]; x.c = x.c || r.ll[x.i]; }
    return out;
  }
  /* o: wie planSki, dazu level2. huts: [{c, name}]. Liefert {a, b, meet} oder null. */
  function planGroups(G, o, huts) {
    const hs = huts.map((h) => ({ ...h, p: G.xy(h.c) })), T = o.hours * 3600 - (o.breakMin || 0) * 60;
    const calm = (l) => (o.level !== o.level2 && l === Math.min(o.level, o.level2) ? o.prefs.filter((p) => p !== 'freeride' && p !== 'sport') : o.prefs); // die schwächere Gruppe fährt nicht die Vorlieben der stärkeren
    const tries = (level, ks, strict) => ks.map((k) => planSki(G, { ...o, level, strict, prefs: calm(level), seed: (o.seed - 1) * 6 + 1 + k })).filter(Boolean).map((r) => ({ r, s: stops(G, r, hs) }));
    let best = null;
    for (const strict of [true, false]) { // erst ohne zu schwere Pisten
      let A = [], B = [];
      for (const ks of [[0, 1, 2], [3, 4, 5]]) { // erst wenige Runden, nur ohne Treffpunkt weitersuchen
        A = A.concat(tries(o.level, ks, strict)); B = o.level === o.level2 ? A : B.concat(tries(o.level2, ks, strict)); best = meetOf(A, B, T, has(o, 'hut'));
        if (best) return best;
      }
    }
    return best;
  }
  function meetOf(A, B, T, hut) {
    let best = null;
    for (const a of A) for (const b of B) for (const x of a.s) for (const y of b.s) {
      if (x.key !== y.key || a.r.sig === b.r.sig) continue; // zwei Gruppen, zwei Runden
      const wait = Math.abs(x.t - y.t), mid = (x.t + y.t) / 2;
      if (wait > MEET_WAIT || x.t < T * 0.2 || y.t < T * 0.2 || x.t > T * 0.8 || y.t > T * 0.8) continue;
      const cost = wait + Math.abs(mid - T / 2) * 0.35 + (x.type === 'hut' ? 0 : hut ? 2400 : 900) + (x.name ? 0 : 600) + Math.max(0, T * 0.8 - a.r.time) * 0.3 + Math.max(0, T * 0.8 - b.r.time) * 0.3;
      if (!best || cost < best.cost) best = { cost, a: a.r, b: b.r, meet: { type: x.type, name: x.name, c: x.c, a: { d: x.d, t: x.t }, b: { d: y.d, t: y.t } } };
    }
    return best;
  }

  /* ---------- Zu Fuß: Wegenetz ---------- */
  const SAC = { hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3, alpine_hiking: 4, demanding_alpine_hiking: 5, difficult_alpine_hiking: 5, via_ferrata: 9 };
  const WALK = { wandern: [4, 300, 500], trail: [8, 600, 1200] }; // km/h, Höhenmeter/h auf und ab
  const LEN_MAX = [0, 12000, 22000, 45000, 1e9], GAIN_MAX = [0, 550, 1000, 1500, 9999], SLOPE_MAX = [0, 24, 33, 45, 90];
  function buildWalk(lines, center) {
    const xy = projector(center), id = new Map(), P = [], L = [], A = [], out = [];
    const node = (p, a) => { const k = p[0].toFixed(5) + ',' + p[1].toFixed(5); let i = id.get(k); if (i === undefined) { i = P.length; id.set(k, i); P.push(xy(p)); L.push(p); A.push(a); out.push([]); } return i; };
    // lange gerade Stücke unterteilen, damit Gipfel und Hütten am Weg gefunden werden; gleiche Stücke ergeben gleiche Punkte
    const split = (r) => {
      const o = [[r.ll[0], r.alts[0]]];
      for (let i = 1; i < r.ll.length; i++) {
        const p = r.ll[i - 1], q = r.ll[i], a = xy(p), b = xy(q), n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 80), rev = p[0] > q[0] || (p[0] === q[0] && p[1] > q[1]);
        const [s, e] = rev ? [q, p] : [p, q];
        for (let j = 1; j < n; j++) { const f = (rev ? n - j : j) / n; o.push([[+(s[0] + (e[0] - s[0]) * f).toFixed(5), +(s[1] + (e[1] - s[1]) * f).toFixed(5)], r.alts[i - 1] + (r.alts[i] - r.alts[i - 1]) * j / n]); }
        o.push([q, r.alts[i]]);
      }
      return o;
    };
    const seen = new Map(), ends = new Set();
    lines.forEach((r) => {
      let a = -1; const sac = SAC[r.osm] || 0, pts = split(r);
      pts.forEach(([p, alt], i) => {
        const b = node(p, alt);
        if (a >= 0 && a !== b) {
          const k = a < b ? a * 4194304 + b : b * 4194304 + a; let e = seen.get(k);
          if (!e) { e = { a, b, m: Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), sac: 0 }; seen.set(k, e); out[a].push(e); out[b].push(e); }
          e.sac = Math.max(e.sac, sac);
        }
        if (i === 0 || i === pts.length - 1) ends.add(b);
        a = b;
      });
    });
    const grid = new Grid(50); P.forEach((p, i) => grid.add(p, i));
    for (const i of ends) { const nb = new Set(out[i].map((e) => (e.a === i ? e.b : e.a))); let bj = -1, bm = 40; grid.near(P[i], 40, (j) => { if (j === i || nb.has(j)) return; const m = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (m < bm) { bm = m; bj = j; } }); if (bj >= 0) { const e = { a: i, b: bj, m: bm, sac: 0 }; out[i].push(e); out[bj].push(e); } }
    const comp = new Int32Array(P.length).fill(-1), size = [];
    for (let i = 0; i < P.length; i++) if (comp[i] < 0) { const c = size.length, q = [i]; comp[i] = c; let n = 0; while (q.length) { const u = q.pop(); n++; for (const e of out[u]) { const v = e.a === u ? e.b : e.a; if (comp[v] < 0) { comp[v] = c; q.push(v); } } } size.push(n); }
    return { xy, P, L, A, out, comp, size, grid };
  }
  /* o: {area, level, hours, breakMin, prefs: explore|easy|peak|hut (mehrere möglich), seed, pace}; pois: [{c,name,ele,type}] */
  function planWalk(G, near, pois, o) {
    const { P, A, L, out } = G, s0 = G.xy(near), [vh, vu, vd] = WALK[o.area], lvl = o.level, most = LEN_MAX[lvl] / 1000 / vh + GAIN_MAX[lvl] * (1 / vu + 1 / vd) / 2, T = Math.min((o.hours - (o.breakMin || 0) / 60) * (o.pace || 1), most), // länger geht mit diesem Können nicht
       rnd = rng(o.seed || 1);
    const big = Math.max(...G.size), minSize = Math.min(150, big);
    let S = -1, sd = Infinity; P.forEach((p, i) => { const m = Math.hypot(p[0] - s0[0], p[1] - s0[1]); if (m < sd && G.size[G.comp[i]] >= minSize) { sd = m; S = i; } });
    if (S < 0) return [];
    const slopeOk = (e) => !e.shut && e.sac <= lvl && (e.m < 60 || Math.atan2(Math.abs(A[e.a] - A[e.b]), e.m) / RAD <= SLOPE_MAX[lvl]);
    const base = (e, u, v) => { const dh = A[v] - A[u]; return e.m / 1000 / vh + (dh > 0 ? dh / vu : -dh / vd) * 0.6; };
    const dij = (src, pen, lim, stop) => {
      const c = new Map([[src, 0]]), prev = new Map(), done = new Set(), h = new Heap(); h.push(0, src);
      while (h.size) { const u = h.pop(); if (done.has(u)) continue; done.add(u); if (u === stop) break; const cu = c.get(u); if (cu > lim) break;
        for (const e of out[u]) { if (!slopeOk(e)) continue; const v = e.a === u ? e.b : e.a, nc = cu + base(e, u, v) * (pen && pen.has(e) ? 4 : 1); if (nc < (c.get(v) ?? Infinity)) { c.set(v, nc); prev.set(v, e); h.push(nc, v); } } }
      return { c, prev };
    };
    const back = (r, v, src) => { const es = []; while (v !== src) { const e = r.prev.get(v); if (!e) return null; es.push([e, v]); v = e.a === v ? e.b : e.a; } return es.reverse(); };
    const D = dij(S, null, T * 0.62), cand = [];
    for (const p of pois) { // Gipfel und Hütten am Weg
      const q = G.xy(p.c); let bj = -1, bm = 90; G.grid.near(q, 90, (j) => { const m = Math.hypot(P[j][0] - q[0], P[j][1] - q[1]); if (m < bm && D.c.has(j)) { bm = m; bj = j; } });
      if (bj >= 0) { p.node = bj; if (D.c.get(bj) > T * 0.15) cand.push([bj, p]); }
    }
    const sec = new Map(); // übrige Ziele gleichmäßig nach Richtung und Entfernung
    for (const [v, c] of D.c) if (c > T * 0.2 && c < T * 0.58 && out[v].length > 2) { const k = Math.floor((Math.atan2(P[v][1] - P[S][1], P[v][0] - P[S][0]) + Math.PI) * 4) * 10 + Math.floor(c / T * 12), r = rnd(); if (!(sec.get(k)?.[0] > r)) sec.set(k, [r, v]); }
    const byPoi = cand.map((x) => [x, Math.abs(D.c.get(x[0]) - T * 0.42) - (has(o, x[1].type) ? 0.6 * T : 0) + rnd() * 0.15 * T]).sort((a, b) => a[1] - b[1]).slice(0, 45).map((x) => x[0]);
    const targets = [...byPoi, ...[...sec.values()].slice(0, 50).map((x) => [x[1], null])];
    const poiAt = new Map(); for (const p of pois) if (p.node !== undefined) { const a = poiAt.get(p.node) || []; a.push(p); poiAt.set(p.node, a); }
    const res = [];
    for (const [X, via] of targets) {
      const go = back(D, X, S); if (!go || !go.length) continue;
      const used = new Set(go.map((x) => x[0])), B = dij(X, used, T * 3, S), ho = back(B, S, X); if (!ho) continue;
      const es = [...go, ...ho], ll = [L[S]], alts = [A[S]], hit = new Set(); let m = 0, rep = 0, sac = 0, unk = 0;
      const cnt = new Set();
      for (const [e, v] of es) { m += e.m; if (!e.sac) unk += e.m; sac = Math.max(sac, e.sac); if (cnt.has(e)) rep += e.m; cnt.add(e); ll.push(L[v]); alts.push(A[v]); for (const p of poiAt.get(v) || []) hit.add(p); }
      let up = 0, ref = alts[0]; for (const a of alts) { if (a - ref >= 3) { up += a - ref; ref = a; } else if (ref - a >= 3) ref = a; }
      const ver = up / vu + up / vd, hz = m / 1000 / vh, h = Math.max(ver, hz) + Math.min(ver, hz) / 2;
      if (up > GAIN_MAX[lvl] || m > LEN_MAX[lvl] || h > T * 1.2) continue;
      const wish = ['peak', 'hut'].filter((t) => has(o, t)), nice = wish.filter((t) => [...hit].some((p) => p.type === t)).length;
      const score = Math.abs(h - T) / T * 6 + rep / m * 2.2 - Math.min(3, hit.size) * 0.12 - nice * 1.3 + (has(o, 'easy') ? up / Math.max(1, m) * 14 : 0) + (via && wish.includes(via.type) ? -0.2 : 0);
      res.push({ ll, alts, m, sac, up: Math.round(up), h: h / (o.pace || 1), rep: rep / m, unk: unk / m, via: via || [...hit].sort((a, b) => has(o, b.type) - has(o, a.type) || (b.ele || 0) - (a.ele || 0))[0] || null, pois: [...hit], score, set: cnt, startOff: sd });
    }
    res.sort((a, b) => a.score - b.score);
    const pick = []; for (const r of res) { if (pick.length >= 6) break; if (pick.every((q) => { let c = 0, tot = 0; for (const e of r.set) { tot += e.m; if (q.set.has(e)) c += e.m; } return c / tot < 0.6; })) pick.push(r); }
    return pick;
  }
  /* Abschnitte entlang vorgegebener Linien [[lon,lat],…] markieren: gesperrt oder schwer. Kreuzende Wege bleiben frei. */
  function unmark(G) { for (const l of G.out) for (const e of l) { e.s0 ??= e.sac; e.sac = e.s0; e.shut = false; } }
  function mark(G, lines, fn) {
    for (const l of lines) {
      const q = l.map(G.xy), S = [0]; for (let i = 1; i < q.length; i++) S.push(S[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      const foot = (p) => { let b = Infinity, s = 0; for (let i = 1; i < q.length; i++) { const [ax, ay] = q[i - 1], dx = q[i][0] - ax, dy = q[i][1] - ay, n = dx * dx + dy * dy, f = n ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / n)) : 0; const d = Math.hypot(ax + f * dx - p[0], ay + f * dy - p[1]); if (d < b) { b = d; s = S[i - 1] + f * (S[i] - S[i - 1]); } } return [b, s]; };
      const seen = new Set();
      for (let i = 1; i < q.length; i++) {
        const m = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), n = Math.max(1, Math.ceil(m / 40));
        for (let j = 0; j <= n; j++) G.grid.near([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * j / n, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * j / n], 60, (k) => seen.add(k));
      }
      const near = new Map(); for (const k of seen) { const [d, at] = foot(G.P[k]); if (d < 14) near.set(k, at); }
      const done = new Set(), hit = new Set();
      for (const k of near.keys()) for (const e of G.out[k]) {
        if (done.has(e)) continue; done.add(e); const o = e.a === k ? e.b : e.a; if (!near.has(o) || Math.abs(near.get(k) - near.get(o)) < e.m * 0.4) continue; // kreuzt nur, zum Beispiel auf einer Brücke
        if (foot([(G.P[e.a][0] + G.P[e.b][0]) / 2, (G.P[e.a][1] + G.P[e.b][1]) / 2])[0] < 14) hit.add(e);
      }
      // Ein kurzes Stück, an dessen beiden Enden andere Wege weitergehen, ist bei einer langen Sperre eine Kreuzung (Steg über der Klamm).
      const goesOn = (k) => G.out[k].some((e) => !hit.has(e) && !e.shut);
      for (const e of hit) if (!(S[S.length - 1] > 300 && e.m < 25 && goesOn(e.a) && goesOn(e.b))) fn(e);
    }
  }
  /* Umweg um den Abschnitt d0 bis d1 einer Route: verlässt sie davor und kommt danach zurück, möglichst wenig Mehrzeit */
  function detour(G, r, d0, d1, o) {
    const { P, A, L, out } = G, [vh, vu, vd] = WALK[o.area], lvl = o.level;
    const cost = (m, dh) => m / 1000 / vh + (dh > 0 ? dh / vu : -dh / vd) * 0.6, T = [0];
    for (let i = 1; i < r.ll.length; i++) T.push(T[i - 1] + cost(r.dist[i] - r.dist[i - 1], r.alts[i] - r.alts[i - 1]));
    /* Rundweg: Start und Ziel sind derselbe Punkt, sonst wäre „gar nicht losgehen“ der kürzeste Umweg. Dort zählt deshalb jedes ausgelassene Stück der Runde als Kosten. */
    const Ta = T[Math.max(0, r.dist.findLastIndex((d) => d <= d0 + 5))], Tb = T[Math.max(0, r.dist.findIndex((d) => d >= d1 - 5))];
    const src = new Map(), dst = new Map(), end = T[T.length - 1];
    r.ll.forEach((p, i) => {
      const before = r.dist[i] <= d0 + 5, after = r.dist[i] >= d1 - 5; if (!before && !after) return;
      const q = G.xy(p); let b = -1, bm = 45; G.grid.near(q, 45, (j) => { const m = Math.hypot(P[j][0] - q[0], P[j][1] - q[1]); if (m < bm && out[j].some((e) => !e.shut)) { bm = m; b = j; } }); if (b < 0) return;
      if (before) { const c = r.loop ? Ta - T[i] : T[i]; if (!src.has(b) || src.get(b).c > c) src.set(b, { c, i }); } else { const c = r.loop ? T[i] - Tb : end - T[i]; if (!dst.has(b) || dst.get(b).c > c) dst.set(b, { c, i }); }
    });
    if (!src.size || !dst.size) return null;
    const c = new Map(), prev = new Map(), done = new Set(), h = new Heap(); for (const [k, s] of src) { c.set(k, s.c); h.push(s.c, k); }
    let best = Infinity, X = -1;
    while (h.size) {
      const u = h.pop(); if (done.has(u)) continue; done.add(u); const cu = c.get(u); if (cu >= best) break;
      const t = dst.get(u); if (t && cu + t.c < best) { best = cu + t.c; X = u; }
      for (const e of out[u]) { if (e.shut || e.sac > lvl || (e.m >= 60 && Math.atan2(Math.abs(A[e.a] - A[e.b]), e.m) / RAD > SLOPE_MAX[lvl])) continue; const v = e.a === u ? e.b : e.a, n = cu + cost(e.m, A[v] - A[u]); if (n < (c.get(v) ?? Infinity)) { c.set(v, n); prev.set(v, [e, u]); h.push(n, v); } }
    }
    if (X < 0) return null;
    const path = [X]; let sac = 0, u = X; while (prev.has(u)) { const [e, w] = prev.get(u); sac = Math.max(sac, e.sac); u = w; path.push(u); } path.reverse();
    const i0 = src.get(u).i, i1 = dst.get(X).i;
    if (r.loop && (T[i0] + end - T[i1]) < end * 0.3) return null; // von der Runde bliebe kaum etwas übrig
    return { ll: [...r.ll.slice(0, i0 + 1), ...path.map((k) => L[k]), ...r.ll.slice(i1)], alts: [...r.alts.slice(0, i0 + 1), ...path.map((k) => A[k]), ...r.alts.slice(i1)], sac, more: best - end };
  }
  return { buildSki, skiStarts, planSki, planGroups, restoreSki, buildWalk, planWalk, mark, unmark, detour, SAC };
})();
if (typeof module !== 'undefined') module.exports = Planner;
