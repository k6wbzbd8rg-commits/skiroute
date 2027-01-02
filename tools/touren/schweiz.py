"""Amtliche Schweizer Skitouren (swisstopo und SAC) nach data/s1_*.json.
Vorher hoehe12.py. Aufruf im Arbeitsordner: python3 schweiz.py ski_routes_2056.gpkg   Quelle: https://data.geo.admin.ch/collections/ch.swisstopo-karto.skitouren
Nutzung laut https://www.swisstopo.admin.ch/ogd-conditions auch kommerziell, mit Quellenangabe. Routen aus fremden Quellen (Spalte source) bleiben draußen."""
import collections, glob, json, math, os, sqlite3, sys
import numpy as np, shapely
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data'); CELL = 0.5
def wgs(e, n):  # LV95, Näherung von swisstopo, etwa 1 m genau
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lo = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    la = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x ** 3
    return lo * 100 / 36, la * 100 / 36
M = np.load('hoehe12.npy', mmap_mode='r'); X0, Y0 = json.load(open('hoehe12.json'))
def elev(lo, la):
    n = 4096 * 256; x = (lo + 180) / 360 * n - X0 * 256 - .5; y = (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n - Y0 * 256 - .5; i, j = int(x), int(y); f, g = x - i, y - j
    return float((M[j, i] * (1 - f) + M[j, i + 1] * f) * (1 - g) + (M[j + 1, i] * (1 - f) + M[j + 1, i + 1] * f) * g)
def dense(P):  # alle 25 m ein Punkt mit Höhe aus dem Modell, die Daten selbst enthalten keine
    o = [P[0][:2]]
    for a, b in zip(P, P[1:]):
        n = max(1, math.ceil(math.dist(a[:2], b[:2]) / 25)); o += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
    return [(e, n, elev(*wgs(e, n))) for e, n in o]
def geom(b): return shapely.from_wkb(b[8 + [0, 32, 48, 48, 64][(b[3] >> 1) & 7]:])
def hav(a, b): k = math.cos(math.radians((a[1] + b[1]) / 2)); return math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 111132)
def simp(P):  # LV95 mit Höhe: 5 m in der Lage, 6 m in der Höhe
    keep = {0, len(P) - 1}; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop(); A, B = P[a], P[b]; dx, dy = B[0] - A[0], B[1] - A[1]; l2 = dx * dx + dy * dy; m, mi = 0, -1
        for i in range(a + 1, b):
            px, py = P[i][0] - A[0], P[i][1] - A[1]; t = max(0, min(1, (px * dx + py * dy) / l2)) if l2 else 0
            d = max(math.hypot(px - t * dx, py - t * dy) / 5, abs(P[i][2] - A[2] - (B[2] - A[2]) * t) / 6)
            if d > m: m, mi = d, i
        if m > 1: keep.add(mi); st += [(a, mi), (mi, b)]
    return [P[i] for i in sorted(keep)]
def gain(z):
    up, ref = 0, z[0]
    for v in z:
        if v - ref >= 3: up += v - ref; ref = v
        elif ref - v >= 3: ref = v
    return up
def cells(ll):
    s = set()
    for a, b in zip(ll, ll[1:]):
        n = max(1, math.ceil(hav(a, b) / 20))
        for j in range(n + 1): s.add((round((a[0] + (b[0] - a[0]) * j / n) / 0.0008), round((a[1] + (b[1] - a[1]) * j / n) / 0.00055)))
    return s
def wide(s): return {(x + i, y + j) for x, y in s for i, j in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))}
def dec(p):
    x = y = 0; o = []
    for i in range(0, len(p), 2): x += p[i]; y += p[i + 1]; o.append((x / 1e5, y / 1e5))
    return o
def enc(ll):
    x = y = 0; o = []
    for a, b in ll: p, q = round(a * 1e5), round(b * 1e5); o += [p - x, q - y]; x, y = p, q
    return o

db = sqlite3.connect(sys.argv[1]); db.row_factory = sqlite3.Row
PL = json.load(open(os.path.join(APP, 'places-2.json')))
R = []
for r in db.execute("select * from ski_routes_2056 where source='swisstopo_sac'"):
    g = geom(r['geom']); parts = [list(x.coords) for x in getattr(g, 'geoms', [g])]
    parts.sort(key=len, reverse=True); P = parts.pop(0); used = True
    while used and parts:  # Teilstücke anhängen, die sich berühren
        used = False
        for i, q in enumerate(parts):
            for a, b in ((P, q), (P, q[::-1]), (q, P), (q[::-1], P)):
                if math.dist(a[-1][:2], b[0][:2]) < 30: P = a + b[1:]; parts.pop(i); used = True; break
            if used: break
    P = simp(dense(P)); L = sum(math.dist(a[:2], b[:2]) for a, b in zip(P, P[1:])); z = [p[2] for p in P]
    if L < 900 or min(z) < 150: continue
    up, dn = gain(z), gain(z[::-1])
    flip = abs(dn - r['ascent_altitude']) < abs(up - r['ascent_altitude']) if r['ascent_altitude'] else z[0] > z[-1]
    if flip: P, z, up = P[::-1], z[::-1], dn
    if up < 120: continue
    R.append(dict(r=r, ll=[wgs(*p[:2]) for p in P], z=[round(v) for v in z], x=[[wgs(*p[:2]) for p in simp(dense(q))] for q in parts], L=L, up=up))
info = [r for r in R if r['r']['sacid']]; rest = [r for r in R if not r['r']['sacid']]
top = lambda r: r['ll'][r['z'].index(max(r['z']))]
goals = {}
for r in info: goals.setdefault(r['r']['sactid'], (top(r), r['r']['target_name'], max(r['z'])))
full = set()
for r in info: r['cs'] = cells(r['ll']); full |= r['cs']
full = wide(full); names = 0; keep = []
for r in rest:
    r['cs'] = cells(r['ll'])
    if len(r['cs'] & full) > 0.8 * len(r['cs']): continue  # steckt schon in einer beschriebenen Route
    p = r['ll'][-1]; r['goal'] = min((k for k, g in goals.items() if abs(g[0][1] - p[1]) < .003 and hav(g[0], p) < 200), key=lambda k: hav(goals[k][0], p), default=None)
    if r['goal'] is None:
        pk = [q for q in PL['peaks'] if abs(q[1] - p[1]) < .005 and hav(q, p) < 450]; ht = [q for q in PL['huts'] if abs(q[1] - p[1]) < .003 and hav(q, p) < 250]
        near = min(pk, key=lambda q: hav(q, p), default=None) or (ht[0] if ht else None)
        r['nm'] = near[2] if near else None; r['gk'] = '%s_%.2f_%.2f' % (r['nm'] or r['z'][-1], p[0], p[1]); names += bool(near)
    keep.append(r)
chunks, search, seen = collections.defaultdict(list), [], set()
GR = [0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4]
for r in info + keep:
    q = r['r']; xs, ys = zip(*r['ll']); b = [round(v, 5) for v in (min(xs), min(ys), max(xs), max(ys))]
    k = '%d_%d' % (math.floor((b[0] + b[2]) / 2 / CELL), math.floor((b[1] + b[3]) / 2 / CELL)); z = r['z']; goal = q['sactid'] or r.get('goal')
    n = goals[goal][1] if goal else r['nm'] or '%d m' % z[-1]
    o = dict(i='s' + q['route_uuid'].strip('{}').replace('-', '')[:12], k='s', n=n, b=b, len=round(r['L']), up=q['ascent_altitude'] or round(r['up']), top=max(z), p=enc(r['ll']), a=[v - (z[i - 1] if i else 0) for i, v in enumerate(z)], g='c%s' % goal if goal else 'n' + r['gk'], ch=1)
    if r['x']: o['x'] = [enc(x) for x in r['x']]
    if q['sacid']:
        o['w'] = [q['name_de'] or q['name'], q['name_fr'], q['name_it'], q['name_en']]; o['w'] = [v if v and v != o['w'][0] else (v if i == 0 else 0) for i, v in enumerate(o['w'])]
        o['u'] = [q['sactid'], q['sacid']]
        if q['difficulty']: o['sd'] = q['difficulty_de']; o['sg'] = GR[q['difficulty']]
    assert o['i'] not in seen; seen.add(o['i']); chunks[k].append(o)
    if o['g'] not in {s[5] for s in search[-1:]}: search.append([n, round((b[0] + b[2]) / 2, 4), round((b[1] + b[3]) / 2, 4), o['i'], k, o['g']])
u = {}; [u.setdefault(s[5], s[:5]) for s in search if not s[0].endswith(' m')]
# dieselben Touren aus OpenStreetMap nicht doppelt anbieten
cov = wide(set().union(*(r['cs'] for r in info + keep))); hide = []
for f in glob.glob(APP + '/c_*.json') + glob.glob(APP + '/t1_[0-9]*.json') + [APP + '/long.json']:
    for r in json.load(open(f))['r']:
        if r['k'] == 's' and not r.get('pi') and r['b'][0] < 10.6 and r['b'][2] > 5.8:
            c = cells(dec(r['p']))
            if len(c & cov) > 0.8 * len(c): hide.append(r['i'])
for f in glob.glob(APP + '/s1_*.json'): os.remove(f)
size = 0
for k, v in chunks.items(): s = json.dumps({'r': v}, ensure_ascii=False, separators=(',', ':')); size += len(s); open(f'{APP}/s1_{k}.json', 'w').write(s)
json.dump(dict(c=list(chunks), r=list(u.values()), hide=hide, names={}), open(APP + '/s1_index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('beschrieben', len(info), 'weitere', len(keep), 'davon benannt', names + sum(r['goal'] is not None for r in keep), 'Ziele', len({o['g'] for v in chunks.values() for o in v}), 'Kacheln', len(chunks), 'MB', round(size / 1e6, 1), 'doppelt aus OSM', len(hide))
