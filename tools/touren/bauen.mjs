/* Baut aus Skitouren-Linien und Pisten ganze Aufstiege: vom Tal bis zum Gipfel, mit mehreren Varianten.
   Aufruf: node bauen.mjs ORDNER TEIL TEILE [lon0,lat0,lon1,lat1]   (siehe README.md) */
import fs from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = process.argv[2], PART = +process.argv[3] || 0, PARTS = +process.argv[4] || 1, BOX = process.argv[5]?.split(',').map(Number);
const APP = join(dirname(fileURLToPath(import.meta.url)), '../..'), DATA = join(APP, 'data');
const RAD = Math.PI / 180, STEP = 20;
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const dec = (p) => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; };
const decA = (a) => { let v = 0; return a.map((d) => (v += d)); };
const hav = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * RAD); return Math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 111132); };

/* ---------- Höhe ---------- */
const DH = json(join(W, 'dem.json')), DB = fs.readFileSync(join(W, 'dem.bin')), DM = new Int16Array(DB.buffer, DB.byteOffset, DB.length / 2);
function elev(lon, lat) {
  const n = 1024 * 256, px = (lon + 180) / 360 * n - DH.x0 * 256 - 0.5, py = (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * n - DH.y0 * 256 - 0.5, i = Math.floor(px), j = Math.floor(py);
  if (i < 0 || j < 0 || i >= DH.w - 1 || j >= DH.h - 1) return 0;
  const fx = px - i, fy = py - j, g = (x, y) => DM[y * DH.w + x];
  return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
}

/* ---------- Linien ---------- */
const GR = { novice: 1, easy: 1, intermediate: 2, advanced: 3, expert: 3, freeride: 4, extreme: 4 };
const inBox = (b) => !BOX || !(b[2] < BOX[0] || b[0] > BOX[2] || b[3] < BOX[1] || b[1] > BOX[3]);
const LINES = [], LIFTS = [], seen = new Set();
const addLine = (src, ll, al, k, g) => { if (ll.length > 1) LINES.push({ src, ll, al: al || ll.map((p) => elev(...p)), k, g }); };
const files = fs.readdirSync(DATA).filter((f) => /^(c_|z1_|long)/.test(f)).map((f) => join(DATA, f));
for (const f of fs.existsSync(join(W, 'extra')) ? fs.readdirSync(join(W, 'extra')) : []) files.push(join(W, 'extra', f));
for (const f of files) {
  const d = json(f);
  for (const r of d.r) {
    if ((r.k !== 's' && r.k !== 'p') || !inBox(r.b) || seen.has(r.i)) continue; seen.add(r.i);
    if (r.k === 'p' && r.i[0] === 'r') continue; // Sammelrouten führen auch über Lifte, ihre Pisten sind einzeln vorhanden
    const ll = dec(r.p), al = decA(r.a);
    const closed = hav(ll[0], ll.at(-1)) < 5;
    if (r.k === 'p' && closed) continue; // Fläche, keine Linie
    const g = r.k === 's' ? 0 : /skiroute|itin[eé]ra/i.test(r.n || '') ? 4 : GR[r.d] || 2;
    addLine(r, ll, al, r.k, g);
    for (const x of r.x || []) addLine(r, dec(x), null, r.k, g);
  }
  for (const l of d.l || []) if (inBox(l.b)) { const [a, b] = dec(l.p); LIFTS.push({ i: l.i, n: l.n, ty: l.ty, a, b, za: l.a[0], zb: l.a[1], len: l.len }); }
}

/* Von Hand ergänzte Stücke (von-hand.json), Stufe 5: nur in einer eigenen Variante „unter der Bahn“ */
for (const h of json(join(dirname(fileURLToPath(import.meta.url)), 'von-hand.json'))) {
  const xs = h.ll.map((p) => p[0]), ys = h.ll.map((p) => p[1]); if (!inBox([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])) continue;
  const ll = [h.ll[0]]; for (let i = 1; i < h.ll.length; i++) { const p = h.ll[i - 1], q = h.ll[i], n = Math.ceil(hav(p, q) / 60); for (let j = 1; j <= n; j++) ll.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]); }
  addLine({ i: h.i, n: h.n }, ll, null, 'h', 5);
}

/* ---------- Netz: Punkte alle 20 m, Verbindungen zwischen Linien, die sich berühren ---------- */
const X = [], Y = [], Z = [], LI = [], out = [];
for (const [li, L] of LINES.entries()) {
  L.a = X.length;
  const push = (p, z) => { X.push(p[0]); Y.push(p[1]); Z.push(z); LI.push(li); out.push([]); };
  push(L.ll[0], L.al[0]);
  for (let i = 1; i < L.ll.length; i++) {
    const p = L.ll[i - 1], q = L.ll[i], n = Math.max(1, Math.ceil(hav(p, q) / STEP));
    for (let j = 1; j <= n; j++) push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n], L.al[i - 1] + (L.al[i] - L.al[i - 1]) * j / n);
  }
  L.b = X.length - 1;
}
const N = X.length, D = (a, b) => hav([X[a], Y[a]], [X[b], Y[b]]);
const GS = 0.0009, grid = new Map(), gk = (x, y) => x * 1000003 + y;
for (let i = 0; i < N; i++) { const k = gk(Math.floor(X[i] / GS), Math.floor(Y[i] / GS)), a = grid.get(k); a ? a.push(i) : grid.set(k, [i]); }
function around(p, r, fn) {
  const dy = r / 111132, dx = dy / Math.cos(p[1] * RAD);
  for (let x = Math.floor((p[0] - dx) / GS); x <= Math.floor((p[0] + dx) / GS); x++) for (let y = Math.floor((p[1] - dy) / GS); y <= Math.floor((p[1] + dy) / GS); y++) for (const j of grid.get(gk(x, y)) || []) { const m = hav(p, [X[j], Y[j]]); if (m <= r) fn(j, m); }
}
for (const [li, L] of LINES.entries()) for (let i = L.a; i <= L.b; i++) {
  if (i < L.b) { const m = D(i, i + 1); out[i].push(i + 1, m); out[i + 1].push(i, m); }
  const end = i === L.a || i === L.b, best = new Map();
  around([X[i], Y[i]], end ? 60 : 22, (j, m) => { if (LI[j] !== li && Math.abs(Z[j] - Z[i]) < 6 + m * 0.35 && !(best.get(LI[j])?.[1] <= m)) best.set(LI[j], [j, m]); });
  for (const [j, m] of best.values()) { out[i].push(j, m + 4); out[j].push(i, m + 4); }
}
/* Vorplätze an Liftstationen: Pisten enden dort oft 50 bis 250 m auseinander, dazwischen ist es flach */
const STN = LIFTS.flatMap((l) => [l.a, l.b]), SG = new Map();
for (const p of STN) { const k = gk(Math.floor(p[0] / 0.004), Math.floor(p[1] / 0.004)), a = SG.get(k); a ? a.push(p) : SG.set(k, [p]); }
const atLift = (p) => { const x = Math.floor(p[0] / 0.004), y = Math.floor(p[1] / 0.004); for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) if ((SG.get(gk(i, j)) || []).some((q) => hav(p, q) < 180)) return true; return false; };
for (const [li, L] of LINES.entries()) for (const i of [L.a, L.b]) {
  if (L.k !== 'p' || !atLift([X[i], Y[i]])) continue;
  const best = new Map(); around([X[i], Y[i]], 250, (j, m) => { if (m > 40 && LI[j] !== li && LINES[LI[j]].k === 'p' && Math.abs(Z[j] - Z[i]) < 4 + m * 0.08 && !(best.get(LI[j])?.[1] <= m)) best.set(LI[j], [j, m]); });
  for (const [j, m] of best.values()) { out[i].push(j, m * 1.3 + 10); out[j].push(i, m * 1.3 + 10); }
}
if (!PART) console.error('Linien', LINES.length, 'Punkte', N);

/* ---------- Ziele: Gipfel und Bergstationen ---------- */
const PL = json(join(DATA, 'places-2.json')), TG = [];
for (const [lon, lat, n, e] of PL.peaks) {
  if (!inBox([lon, lat, lon, lat])) continue;
  let b = -1, bm = 1e9; const ze = e || elev(lon, lat);
  around([lon, lat], 180, (j, m) => { if (Z[j] < ze - 25 - m * 0.45) return; const c = m + Math.max(0, ze - Z[j]) * 2; if (c < bm) { bm = c; b = j; } });
  if (b >= 0) TG.push({ v: b, n, e: ze, c: [lon, lat], ty: 'peak' });
}
const near = (list, p, r) => list.some((t) => Math.abs(t.c[1] - p[1]) < r / 111000 && hav(t.c, p) < r);
const huts = PL.huts;
for (const l of LIFTS) {
  if (l.zb - l.za < 150 || l.len < 500) continue;
  const old = TG.find((t) => Math.abs(t.c[1] - l.b[1]) < 0.005 && hav(t.c, l.b) < 450 && t.e > l.zb - 40); if (old) continue;
  let b = -1, bm = 1e9; around(l.b, 150, (j, m) => { if (Z[j] > l.zb - 40 && m < bm) { bm = m; b = j; } });
  if (b < 0 || !l.n) continue;
  if (LIFTS.some((k) => k !== l && k.zb > l.zb + 15 && hav(k.b, l.b) < 700)) continue; // nur die höchste Bergstation im Umkreis
  TG.push({ v: b, n: l.n, e: l.zb, c: l.b, ty: 'lift' });
}
/* Enden von Skitouren ohne Gipfel: Scharten, Hütten, benannte Ziele */
for (const L of LINES) {
  if (L.k !== 's') continue;
  const v = Z[L.a] > Z[L.b] ? L.a : L.b, p = [X[v], Y[v]];
  let higher = false; around(p, 60, (j) => { if (LI[j] !== LI[v]) { const M = LINES[LI[j]]; if (Math.max(Z[M.a], Z[M.b]) > Z[v] + 15) higher = true; } });
  if (higher || near(TG, p, 300)) continue;
  const h = huts.find((q) => Math.abs(q[1] - p[1]) < 0.003 && hav(q, p) < 250), pk = PL.peaks.filter((q) => Math.abs(q[1] - p[1]) < 0.006 && hav(q, p) < 500).sort((a, b) => hav(a, p) - hav(b, p))[0];
  const own = L.src.n && !/^\d+\w?$/.test(L.src.n) ? L.src.n.split(/ [-–] /).at(-1) : null;
  TG.push({ v, n: h ? h[2] : own || (pk ? pk[2] : null), e: Math.round(Z[v]), c: p, ty: h ? 'hut' : own ? 'own' : pk ? 'near' : 'top' });
}
/* Jedes Ziel ist ein eigener Punkt. Alle Linien, die nah genug herankommen, führen hinauf. */
const HL = LINES.length; LINES.push({ src: { i: 'ziel' }, k: 'z', g: 0 });
const atV = new Map();
TG.forEach((t, i) => {
  const v = X.length, best = new Map(), top = Z[t.v];
  X.push(t.ty === 'peak' ? t.c[0] : X[t.v]); Y.push(t.ty === 'peak' ? t.c[1] : Y[t.v]); Z.push(t.ty === 'peak' ? Math.max(top, t.e) : top); LI.push(HL); out.push([]);
  around([X[v], Y[v]], t.ty === 'peak' ? 200 : 120, (j, m) => { if (Z[j] < top - 25 || Z[v] - Z[j] > 25 + m * 0.45) return; const c = m + Math.abs(Z[v] - Z[j]) * 2; if (!(best.get(LI[j])?.[1] <= c)) best.set(LI[j], [j, c, m]); });
  for (const [j, , m] of best.values()) out[j].push(v, m); // nur hinauf
  atV.set(v, [i]); t.v = v;
});
const NN = X.length;

/* ---------- Startpunkte: tiefste Stellen im Netz ---------- */
const cand = [];
LINES.forEach((L) => { if (L.k === 'z' || L.k === 'h') return; const v = Z[L.a] <= Z[L.b] ? L.a : L.b; cand.push(v); });
function lowest(v) { // kommt man von hier noch deutlich weiter hinunter?
  const q = [[v, Z[v]]], s = new Set([v]);
  while (q.length) { const [u, lo] = q.pop(); if (Z[u] < Z[v] - 45) return false; const o = out[u]; for (let k = 0; k < o.length; k += 2) { const w = o[k]; if (s.has(w) || Z[w] > lo + 10 || s.size > 30000) continue; s.add(w); q.push([w, Math.min(lo, Z[w])]); } }
  return true;
}
let ST = cand.filter(lowest).sort((a, b) => Z[a] - Z[b]);
{ const keep = []; for (const v of ST) if (!keep.some((u) => Math.abs(Y[u] - Y[v]) < 0.003 && D(u, v) < 280 )) keep.push(v); ST = keep; }
const ROAD = new Set(); for (const f of fs.readdirSync(W).filter((f) => /^str\d\.bin$/.test(f))) { const b = fs.readFileSync(join(W, f)); for (const v of new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))) ROAD.add(v); }
const road = (p, r) => { const x = Math.floor(p[0] * 1000), y = Math.floor(p[1] * 1000); for (let i = x - Math.ceil(r * 1.45); i <= x + Math.ceil(r * 1.45); i++) for (let j = y - r; j <= y + r; j++) if (ROAD.has(i * 100000 + j)) return true; return false; };
ST = ST.filter((v) => LINES[LI[v]].k === 's' || road([X[v], Y[v]], 3)); // Pistenaufstiege beginnen dort, wo eine Straße hinführt (etwa 300 m)
if (!PART) console.error('Ziele', TG.length, 'Starts', ST.length);

/* ---------- Ortsnamen für den Start ---------- */
const ORT = json(join(W, 'orte.json')).filter((o) => o[3] === 'locality' && o[2] && o[2].length < 32 && (o[4] !== null)), OG = new Map();
for (const o of ORT) { const k = Math.floor(o[0] / 0.1) + '_' + Math.floor(o[1] / 0.1), a = OG.get(k); a ? a.push(o) : OG.set(k, [o]); }
const OW = { city: 0.35, town: 0.4, village: 0.45, hamlet: 1 };
function place(p) {
  let b = null, bd = 1e9; const z = elev(...p), kx = Math.floor(p[0] / 0.1), ky = Math.floor(p[1] / 0.1);
  for (let x = kx - 1; x <= kx + 1; x++) for (let y = ky - 1; y <= ky + 1; y++) for (const o of OG.get(x + '_' + y) || []) { const d = hav(o, p), w = d * OW[o[4]] + Math.max(0, Math.abs(elev(o[0], o[1]) - z) - 100) * 1.5; if (w < bd && d < 6000) { bd = w; b = o; } }
  const h = huts.filter((q) => Math.abs(q[1] - p[1]) < 0.004 && hav(q, p) < 350).sort((a, c) => hav(a, p) - hav(c, p))[0];
  return h && bd > 400 ? { n: h[2], cc: b?.[5] } : b ? { n: b[2], cc: b[5] } : { n: h?.[2] || null, cc: null };
}

/* ---------- Beste Aufstiege ---------- */
class Heap { constructor() { this.k = []; this.v = []; } get size() { return this.k.length; }
  push(key, val) { const { k, v } = this; let i = k.length; k.push(key); v.push(val); while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const { k, v } = this, top = v[0], key = k.pop(), val = v.pop(), n = k.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; } return top; } }
const cost = new Float64Array(NN), prev = new Int32Array(NN), stamp = new Int32Array(NN), done = new Int32Array(NN); let gen = 0;
const LIM = 40000; // Aufwand in Metern, 1 m Aufstieg zählt wie 9 m in der Ebene
function search(s, mult, used, goal = -1) {
  gen++; const h = new Heap(), touched = []; cost[s] = 0; prev[s] = -1; stamp[s] = gen; h.push(0, s);
  while (h.size) {
    const u = h.pop(); if (done[u] === gen) continue; done[u] = gen; touched.push(u); if (u === goal) break;
    const o = out[u], c = cost[u];
    for (let k = 0; k < o.length; k += 2) {
      const v = o[k], m = o[k + 1], dz = Z[v] - Z[u], same = LI[v] === LI[u];
      let e = m + (dz > 0 ? dz * 9 : -dz * 22); e *= mult[LINES[LI[v]].g]; if (!same) e += 25; if (used && used.has(v)) e *= 2.6;
      const nc = c + e; if (nc > LIM || (stamp[v] === gen && cost[v] <= nc)) continue;
      cost[v] = nc; prev[v] = u; stamp[v] = gen; h.push(nc, v);
    }
  }
  return touched;
}
const trace = (v) => { const p = []; for (let x = v; x >= 0; x = prev[x]) p.push(x); return p.reverse(); };
function stats(p) {
  let len = 0, up = 0, dn = 0, ref = Z[p[0]]; const m = [0, 0, 0, 0, 0, 0], lines = new Map();
  for (let i = 1; i < p.length; i++) { const d = D(p[i - 1], p[i]), z = Z[p[i]], L = LINES[LI[p[i]]]; len += d; m[L.g] += d; lines.set(L, (lines.get(L) || 0) + d); if (z - ref >= 3) { up += z - ref; ref = z; } else if (ref - z >= 3) { dn += ref - z; ref = z; } }
  return { len, up, dn, m, lines };
}
const cells = (p) => { const s = new Set(); for (const v of p) s.add(Math.round(X[v] / 0.0008) * 100003 + Math.round(Y[v] / 0.00055)); return s; };
const share = (a, b) => { let n = 0; for (const c of a) { if (b.has(c)) n++; } return n / a.size; };
//           Tour blau rot schwarz Skiroute
const MODES = [['kurz', [1, 1, 1, 1.4, 1.5, 9]], ['blau', [1, 1, 3, 8, 6, 20]], ['rot', [1, 2.6, 1, 2.2, 4, 20]], ['bahn', [1, 1, 1, 2, 4, 0.3]]];
const okPath = (s) => { const t = s.m[0] > s.len / 2; return s.up >= (t ? 120 : 200) && s.dn <= (t ? Math.max(60, s.up * 0.14) : Math.max(40, s.up * 0.08)) && s.len <= (t ? 20000 : 1500 + s.up * 11); };

const HAND = LINES.some((L) => L.k === 'h'), res = [];
const mine = ST.filter((_, i) => i % PARTS === PART);
for (const s of mine) {
  const hit = [];
  for (const v of search(s, MODES[0][1], null)) for (const i of atV.get(v) || []) hit.push([i, cost[v]]);
  let good = hit.map(([i, c]) => { const p = trace(TG[i].v), a = stats(p); return { i, c, p, a }; }).filter((x) => okPath(x.a));
  // Ziele ordnen: Gipfel vor Bergstation, dann nach Aufwand. Was nur Zwischenziel auf demselben Weg ist, zählt als eigene kürzere Tour erst ab 250 m Unterschied.
  good.sort((x, y) => (TG[x.i].ty === 'lift') - (TG[y.i].ty === 'lift') || x.c - y.c);
  const big = new Set(good.slice().sort((x, y) => TG[y.i].e - TG[x.i].e).slice(0, 3)), sel = [];
  for (const x of good) { if (sel.some((y) => hav(TG[x.i].c, TG[y.i].c) < 350)) continue; if (sel.length < 7 || big.has(x)) sel.push(x); }
  if (!sel.length) continue;
  const f = place([X[s], Y[s]]);
  for (const x of sel) {
    const v = TG[x.i].v, list = [{ mode: 'kurz', p: x.p, a: x.a, cs: cells(x.p) }], used = new Set(x.p);
    const tryAdd = (mode, p) => { if (p[0] !== s || list.length >= 5) return; const a = stats(p); if (mode === 'bahn' && a.m[5] < 1500) return; if (!okPath(a) || a.len > list[0].a.len * 1.9 + 500 || a.up > list[0].a.up + 160) return; const cs = cells(p); if (list.some((q) => Math.min(share(cs, q.cs), share(q.cs, cs)) > 0.72)) return; list.push({ mode, p, a, cs }); for (const u of p) used.add(u); };
    for (const [mode, mult] of HAND ? MODES.slice(1) : MODES.slice(1, 3)) if (x.a.m[0] < x.a.len * 0.95) { search(s, mult, null, v); if (done[v] === gen) tryAdd(mode, trace(v)); }
    for (let k = 0; k < 2; k++) { const n = list.length; search(s, MODES[0][1], used, v); if (done[v] === gen) tryAdd('anders', trace(v)); if (list.length === n) break; }
    for (const q of list) res.push({ s, f, t: x.i, q });
  }
}

/* ---------- Ausgabe ---------- */
function simp(P) { // Douglas-Peucker, 5 m; Höhe bleibt auf 6 m genau
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]], k = Math.cos(P[0][1] * RAD) * 111320;
  while (st.length) { const [a, b] = st.pop(); const A = P[a], B = P[b], dx = (B[0] - A[0]) * k, dy = (B[1] - A[1]) * 111132, l2 = dx * dx + dy * dy; let m = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const px = (P[i][0] - A[0]) * k, py = (P[i][1] - A[1]) * 111132, t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0; const d = Math.max(Math.hypot(px - t * dx, py - t * dy) / 5, Math.abs(P[i][2] - A[2] - (B[2] - A[2]) * (i - a) / (b - a)) / 6); if (d > m) { m = d; mi = i; } }
    if (m > 1) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return P.filter((_, i) => keep[i]);
}
const done2 = res.map(({ s, f, t, q }) => {
  const T = TG[t], P = simp(q.p.map((v) => [X[v], Y[v], Z[v]])), m = q.a.m.map(Math.round);
  const refs = [...q.a.lines].filter(([L, d]) => L.k === 'p' && d > 250 && (L.src.r || L.src.n)).map(([L]) => (L.src.r || L.src.n)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 6);
  return { s, sp: [X[s], Y[s]], f: f.n, cc: f.cc, t: T.n, e: T.e, ty: T.ty, tc: T.c, mode: q.mode, len: Math.round(q.a.len), up: Math.round(q.a.up), dn: Math.round(q.a.dn), m, refs, src: [...q.a.lines].filter(([L, d]) => L.k === 's' && d > 30).map(([L, d]) => [L.src.i, Math.round(d)]), P: P.map((x) => [+x[0].toFixed(5), +x[1].toFixed(5), Math.round(x[2])]) };
});
fs.writeFileSync(join(W, `teil${PART}.json`), JSON.stringify(done2));
if (!PART) console.error('Routen in diesem Teil', done2.length);
