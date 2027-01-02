/* Fasst die Teile aus bauen.mjs zusammen, wirft Doppeltes weg und schreibt data/t2_*.json.
   Aufruf: node verpacken.mjs ORDNER */
import fs from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const W = process.argv[2], DATA = join(dirname(fileURLToPath(import.meta.url)), '../../data'), CELL = 0.5, RAD = Math.PI / 180;
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const hav = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * RAD); return Math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 111132); };
const dec = (p) => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; };
const cells = (ll) => { const s = new Set(); for (let i = 1; i < ll.length; i++) { const n = Math.max(1, Math.ceil(hav(ll[i - 1], ll[i]) / 20)); for (let j = 0; j <= n; j++) s.add(Math.round((ll[i - 1][0] + (ll[i][0] - ll[i - 1][0]) * j / n) / 0.0008) * 100003 + Math.round((ll[i - 1][1] + (ll[i][1] - ll[i - 1][1]) * j / n) / 0.00055)); } return s; };
const inside = (a, S) => { let n = 0; for (const c of a) if (S(c)) n++; return n / a.size; };
const around = (S) => (c) => S.has(c) || S.has(c + 1) || S.has(c - 1) || S.has(c + 100003) || S.has(c - 100003);

let T = fs.readdirSync(W).filter((f) => /^teil\d+\.json$/.test(f)).flatMap((f) => json(join(W, f)));
for (const r of T) { r.cs = cells(r.P); r.piste = r.m[0] < r.len / 2; }
const raw = T.length;

/* Vorhandene Skitouren aus OpenStreetMap */
const OSM = [], PL = json(join(DATA, 'places-2.json'));
for (const f of fs.readdirSync(DATA).filter((f) => /^(c_|z1_|long)/.test(f))) for (const r of json(join(DATA, f)).r) if (r.k === 's') { const ll = dec(r.p); OSM.push({ i: r.i, n: r.n, len: r.len, ll, b: r.b, cs: cells(ll), a: r.a.reduce((x, d) => { x.push((x.at(-1) || 0) + d); return x; }, []) }); }
const named = OSM.filter((o) => o.n && o.len > 1500);
T = T.filter((r) => r.piste || !named.some((o) => { // dieselbe Tour gibt es schon mit Namen
  const p = r.P[0]; if (p[0] < o.b[0] - 0.05 || p[0] > o.b[2] + 0.05 || p[1] < o.b[1] - 0.05 || p[1] > o.b[3] + 0.05) return false;
  return o.len > r.len * 0.8 && inside(r.cs, around(o.cs)) > 0.85 && inside(o.cs, around(r.cs)) > 0.6;
}));

/* Gleicher Ort, gleicher Gipfel: die unterschiedlichsten Wege behalten, höchstens 5 */
const G = new Map(), ORD = { kurz: 0, bahn: 1, blau: 2, rot: 3, anders: 4 };
for (const r of T) { const k = [r.f, r.t, r.t ? '' : r.e, Math.round(r.tc[0] * 100), Math.round(r.tc[1] * 100)].join('|'), a = G.get(k); a ? a.push(r) : G.set(k, [r]); }
const out = []; let gi = 0;
for (const g of G.values()) {
  const deep = Math.max(...g.map((r) => r.up)); // vom Talort aus zählt der tiefste Einstieg
  const keep = [];
  for (const r of g.sort((a, b) => (b.up >= deep - 80) - (a.up >= deep - 80) || ORD[a.mode] - ORD[b.mode] || a.len - b.len)) {
    if (keep.length >= 5 || r.up < deep - 350) continue;
    if (keep.some((q) => (r.mode === 'bahn' && q.mode === 'bahn') || (r.mode !== 'bahn' && Math.min(inside(r.cs, around(q.cs)), inside(q.cs, around(r.cs))) > 0.75))) continue;
    keep.push(r);
  }
  gi++; for (const r of keep) out.push({ ...r, g: gi, vn: keep.length });
}

/* Kurze Stücke aus OpenStreetMap, die in einer ganzen Tour stecken: auf der Karte lassen, aus der Liste nehmen */
const cover = new Map(); for (const r of out) for (const c of r.cs) cover.set(c, 1);
const S = around({ has: (c) => cover.has(c) }), hide = [], names = {};
for (const o of OSM) {
  if (o.n && o.i[0] === 'r') continue;
  if ((!o.n && o.len < 900) || (inside(o.cs, S) > 0.9 && o.len < 6000)) { hide.push(o.i); continue; }
  if (!o.n) { const p = o.a[0] > o.a.at(-1) ? o.ll[0] : o.ll.at(-1); const q = PL.peaks.filter((x) => Math.abs(x[1] - p[1]) < 0.005 && hav(x, p) < 450).sort((a, b) => hav(a, p) - hav(b, p))[0] || PL.huts.find((x) => Math.abs(x[1] - p[1]) < 0.003 && hav(x, p) < 250); if (q) names[o.i] = q[2]; }
}

const enc = (P) => { const o = []; let x = 0, y = 0; for (const p of P) { const a = Math.round(p[0] * 1e5), b = Math.round(p[1] * 1e5); o.push(a - x, b - y); x = a; y = b; } return o; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const ALT = new Set(json(join(DATA, 't1_index.json')).r.map((r) => r[0])); // t1 bleibt unverändert, damit geteilte Links gelten; t2 ergänzt nur neue Ziele
const chunks = {}, search = [], ids = new Set(), stat = {};
for (const r of out) {
  const xs = r.P.map((p) => p[0]), ys = r.P.map((p) => p[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  let id = 't' + hash(enc(r.P).join()); if (ids.has(id)) continue; ids.add(id); // Kennung hängt am Verlauf, geteilte Links bleiben gültig
  const key = Math.floor((b[0] + b[2]) / 2 / CELL) + '_' + Math.floor((b[1] + b[3]) / 2 / CELL), a = r.P.map((p) => p[2]);
  const goal = r.t ? (r.ty === 'lift' || r.ty === 'near' ? `${r.t} (${r.e} m)` : r.t) : `${r.e} m`;
  const o = { i: id, k: 's', n: r.f && r.f !== r.t ? `${r.f} – ${goal}` : goal, b, len: r.len, up: r.up, top: Math.max(...a), p: enc(r.P), a: a.map((v, i) => (i ? v - a[i - 1] : v)), g: 100000 + r.g, m: r.m };
  if (ALT.has(o.n)) continue;
  if (r.piste) o.pi = 1; if (r.refs.length) o.rf = r.refs; if (r.cc) o.cc = r.cc; if (r.m[5]) o.h = 1;
  (chunks[key] ||= []).push(o);
  if (!search.some((s) => s[0] === o.n)) search.push([o.n, +((b[0] + b[2]) / 2).toFixed(4), +((b[1] + b[3]) / 2).toFixed(4), id, key]);
  const s = (stat[r.cc] ||= [0, 0]); s[r.piste ? 1 : 0]++;
}
for (const f of fs.readdirSync(DATA)) if (/^t2_/.test(f)) fs.unlinkSync(join(DATA, f));
let size = 0;
for (const [k, r] of Object.entries(chunks)) { const s = JSON.stringify({ r }); size += s.length; fs.writeFileSync(join(DATA, `t2_${k}.json`), s); }
fs.writeFileSync(join(DATA, 't2_index.json'), JSON.stringify({ c: Object.keys(chunks), r: search, hide, names }));
console.log('roh', raw, 'fertig', ids.size, 'Gruppen', gi, 'Kacheln', Object.keys(chunks).length, 'MB', (size / 1e6).toFixed(1), 'ausgeblendet', hide.length, 'von', OSM.length, 'benannt', Object.keys(names).length);
console.log('je Land [Skitour, Piste]', JSON.stringify(stat));
