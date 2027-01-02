/* Baut data/lawine-regionen-2.json aus den offiziellen Regionen der europäischen Lawinenwarndienste (CC0).
   git clone --depth 1 https://gitlab.com/eaws/eaws-regions.git && node tools/lawine-regionen.mjs eaws-regions
   Bei neuen Daten die Nummer im Dateinamen erhöhen (auch in safety.js), weil die App data/ dauerhaft speichert. */
import fs from 'node:fs';
import path from 'node:path';

const src = path.join(process.argv[2], 'public'), OUT = new URL('../data/lawine-regionen-2.json', import.meta.url);
const SERVICES = ['AT-02', 'AT-03', 'AT-04', 'AT-05', 'AT-06', 'AT-07', 'AT-08', 'CH', 'DE-BY', 'FR', 'IT-21', 'IT-23', 'IT-25', 'IT-25-SO-LI', 'IT-32-BZ', 'IT-32-TN', 'IT-34', 'IT-36', 'SI', 'SK'];
const ALPS = [4.9, 43.4, 22.7, 49.7], TOL = 0.0008; // etwa 80 m; die App sucht mit 300 m Zugabe
const read = (f) => JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
const today = new Date().toISOString().slice(0, 10);

function simplify(pts) { // Douglas-Peucker auf einem Ring
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  let far = 0, fd = -1; pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > fd) { fd = d; far = i; } });
  keep[far] = 1;
  const stack = [[0, far], [far, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, l2 = dx * dx + dy * dy;
    let best = -1, bi = 0;
    for (let i = a + 1; i < b; i++) {
      const u = l2 ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2)) : 0;
      const d = Math.hypot(pts[i][0] - ax - u * dx, pts[i][1] - ay - u * dy); if (d > best) { best = d; bi = i; }
    }
    if (best > TOL) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const enc = (ring) => { const o = []; let x = 0, y = 0; for (const p of ring) { const X = Math.round(p[0] * 1e4), Y = Math.round(p[1] * 1e4); o.push(X - x, Y - y); x = X; y = Y; } return o; };

const de = read('micro-regions_names/de.json'), en = read('micro-regions_names/en.json');
const outline = read('outline_properties/index.json'), regions = [], services = {};
for (const s of SERVICES) {
  const a = outline.find((o) => o.id === s)?.aws?.[0], u = a?.url || {};
  if (a) services[s] = { n: a.name, u: Object.fromEntries(Object.entries(u).filter(([k, v]) => /^[a-z]{2}$/.test(k) && /^https?:/.test(v))) };
  for (const f of read(`micro-regions/${s}_micro-regions.geojson.json`).features) {
    const { id, start_date: from, end_date: to } = f.properties;
    if ((from && from > today) || (to && to <= today)) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of polys) for (const [x, y] of p[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    if (b[0] > ALPS[2] || b[2] < ALPS[0] || b[1] > ALPS[3] || b[3] < ALPS[1]) continue;
    regions.push({ i: id, s, n: de[id] || en[id] || '', e: en[id] && en[id] !== de[id] ? en[id] : undefined, b: b.map((v) => +v.toFixed(4)), p: polys.map((p) => p.map((r) => enc(simplify(r))).filter((r) => r.length >= 8)).filter((p) => p.length) });
  }
}
fs.writeFileSync(OUT, JSON.stringify({ services, regions }));
console.log(regions.length, 'Regionen', Math.round(fs.statSync(OUT).size / 1024), 'KB', regions.filter((r) => !r.n).map((r) => r.i).join(' ') || 'alle mit Namen');
console.log(JSON.stringify(services));
