"""Baut data/skigebiete-1.json: welches Skigebiet gehört zu welchem Kartenquadrat (0,01°)?
Aufruf im Hauptordner: python3 tools/gebiete/bauen.py index.json   (index.json von https://liftradar.eu/json/index.json, CC BY 4.0)
Pisten und Lifte aus data/c_*.json, die sich berühren, bilden ein Netz. Jeder Teil davon gehört zum nächsten
Skigebiet, dessen Punkt an diesem Netz liegt. Netze ohne eigenen Punkt gehen an das Gebiet direkt daneben."""
import json, sys, glob, math
from collections import defaultdict, Counter
STEP = 100  # Quadrate je Grad
idx = [r for r in json.load(open(sys.argv[1]))['resorts'] if r.get('location') and r['location'].get('lat')]
HAND = {'ski-arlberg': (10.18, 47.26), 'ski-juwel': (12.09, 47.45)}  # Teile, deren Punkt zu weit weg liegt: Lech, Wildschönau
def km(a, b): return math.hypot((a[0]-b[0])*111.3*math.cos(math.radians(a[1])), (a[1]-b[1])*111.3)
def line(p):
    out = []; x = y = 0
    for i in range(0, len(p)-1, 2):
        x += p[i]; y += p[i+1]; out.append((x/1e5, y/1e5))
    return out
def dense(l):
    out = l[:1]
    for a, b in zip(l, l[1:]):
        n = max(1, math.ceil(km(a, b)/.2)); out += [(a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n) for k in range(1, n+1)]
    return out
ways = {}
for f in sorted(glob.glob('data/c_*.json')):
    d = json.load(open(f))
    for w in d['l']: ways[w['i']] = (1, dense(line(w['p'])))
    for w in d['g']: ways[w['i']] = (0, [q for g in w['g'] for q in dense(line(g))])
par = {k: k for k in ways}
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
grid = {}
for k, (_, l) in ways.items():
    for x, y in l:
        c = (int(x*300), int(y*450))  # Kacheln von rund 250 m
        for dx in (0, 1, -1):
            for dy in (0, 1, -1):
                o = grid.get((c[0]+dx, c[1]+dy))
                if o: par[find(k)] = find(o)
        grid[c] = k
nets = defaultdict(list)
for k in ways: nets[find(k)].append(k)
near = defaultdict(dict)   # Netz -> {Gebiet: Abstand}
for n, ks in nets.items():
    pts = [q for k in ks for q in ways[k][1][::3]]
    w, e, s, o = min(p[0] for p in pts), max(p[0] for p in pts), min(p[1] for p in pts), max(p[1] for p in pts)
    for i, r in enumerate(idx):
        c = (r['location']['lon'], r['location']['lat'])
        if not (w-.09 < c[0] < e+.09 and s-.06 < c[1] < o+.06): continue
        d = min(km(c, p) for p in pts)
        if d < 5: near[n][i] = d
cells = defaultdict(Counter)
for n, ks in nets.items():
    if not near[n]: continue
    best = min(near[n].values()); cand = [i for i, d in near[n].items() if d < max(1.5, best+.01)]
    for k in ks:
        for p in ways[k][1]:
            i = min(cand, key=lambda i: km(p, (idx[i]['location']['lon'], idx[i]['location']['lat'])))
            cells[(int(p[0]*STEP), int(p[1]*STEP))][i] += 1
# Netze ohne eigenen Punkt: zum Gebiet direkt daneben, sonst zum nächsten Punkt bis 8 km
have = [((x+.5)/STEP, (y+.5)/STEP, c.most_common(1)[0][0]) for (x, y), c in cells.items()]
box = defaultdict(list)
for x, y, i in have: box[(int(x*10), int(y*10))].append((x, y, i))
lost = 0; left = []
for n, ks in nets.items():
    if near[n]: continue
    pts = [q for k in ks for q in ways[k][1]]; lifts = sum(ways[k][0] for k in ks); hit = None
    for p in pts[::3]:
        for dx in (0, 1, -1):
            for dy in (0, 1, -1):
                for x, y, i in box.get((int(p[0]*10)+dx, int(p[1]*10)+dy), []):
                    d = km(p, (x, y))
                    if d < 2.5 and (not hit or d < hit[0]): hit = (d, i)
    for h, c in HAND.items():
        if not hit and lifts >= 8 and min(km(p, c) for p in pts) < 1: hit = (0, next(i for i, r in enumerate(idx) if r['id'].startswith(h)))
    if not hit and lifts >= 3:
        d, i = min((min(km(p, (r['location']['lon'], r['location']['lat'])) for p in pts[::15]), i) for i, r in enumerate(idx))
        if d < 8: hit = (d, i)
    if not hit: lost += lifts; left.append((lifts, [round(v, 2) for v in pts[0]])); continue
    for p in pts: cells[(int(p[0]*STEP), int(p[1]*STEP))][hit[1]] += 1
used = sorted({c.most_common(1)[0][0] for c in cells.values()}, key=lambda i: idx[i]['id']); pos = {i: n for n, i in enumerate(used)}
rows = defaultdict(list)
for (x, y), c in sorted(cells.items(), key=lambda t: (t[0][1], t[0][0])): rows[y] += [x, pos[c.most_common(1)[0][0]]]
out = {'q': 'LiftRadar (liftradar.eu), CC BY 4.0; OpenStreetMap, ODbL', 'r': [[idx[i]['id'], idx[i]['name'], idx[i]['country'].upper()] for i in used], 'c': rows}
json.dump(out, open('data/skigebiete-1.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(used), 'Gebiete,', len(cells), 'Quadrate, Lifte ohne Gebiet:', lost, 'von', sum(w[0] for w in ways.values()))
print('Größte ohne Gebiet:', sorted(left, reverse=True)[:25])
