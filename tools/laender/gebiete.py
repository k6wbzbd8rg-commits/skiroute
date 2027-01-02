"""Verzeichnis der Skigebiete und Tourenorte nach Land: data/gebiete-1.json
Im Arbeitsordner starten (ws.parquet, land.parquet, orte.json aus holen.py): python3 gebiete.py APP
ski: [Name, lon, lat, Land, Lifte, höchster Punkt, Liftmeter, [weitere Orte]]   tour: [Ort, lon, lat, Land, Zahl der Ziele]"""
import sys,os,json,math,glob,collections,unicodedata,re
import pyarrow.parquet as pq,shapely,numpy as np
APP=sys.argv[1];D=APP+'/data/'
NAMEN=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'namen.json')))
def dec(p):
    o=[];x=y=0
    for i in range(0,len(p),2):x+=p[i];y+=p[i+1];o.append((x/1e5,y/1e5))
    return o
def hav(a,b):k=math.cos(math.radians((a[1]+b[1])/2));return math.hypot((a[0]-b[0])*111320*k,(a[1]-b[1])*111132)
g=collections.defaultdict(list)
for r in pq.read_table('land.parquet').to_pylist():
    if r['cl']=='land':g[r['c']].append(shapely.from_wkb(r['g']))
POL={c:shapely.union_all(v) for c,v in g.items()};[shapely.prepare(p) for p in POL.values()]
def cc(x,y):return next((c for c,p in POL.items() if p.contains(shapely.Point(x,y))),None)
L=[];P=[];seen=set()
for f in sorted(glob.glob(D+'c_*.json')+glob.glob(D+'z1_*.json')):
    d=json.load(open(f))
    for l in d['l']:
        if l['i'] in seen or re.search(r'abandon|stillgelegt|ehemalig|dismess|aufgelassen|\((ferm[ée]e?|geschlossen)\)',l.get('n') or '',re.I):continue
        seen.add(l['i']);q=dec(l['p']);L.append(dict(a=q[0],b=q[-1],z=l['a'],len=l['len'],ty=l['ty'],n=l.get('n')))
    for r in d['r']:
        if r['k']=='p' and r['i'][0]=='w' and r['i'] not in seen:seen.add(r['i']);P.append(dec(r['p']))
# Zusammenhängende Lifte und Pisten: Endpunkte und Pistenpunkte näher als 120 m
par=list(range(len(L)+len(P)))
def fd(i):
    while par[i]!=i:par[i]=par[par[i]];i=par[i]
    return i
grid={};C=lambda p:(int(p[0]//.0016),int(p[1]//.0011))
def dens(ll,s=80):
    o=[ll[0]]
    for a,b in zip(ll,ll[1:]):
        n=max(1,int(hav(a,b)/s));o+=[(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n) for j in range(1,n+1)]
    return o
for i,pts in enumerate([[l['a'],l['b']] for l in L]+[dens(p) for p in P]):
    for p in pts:
        x,y=C(p)
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                for j,q in grid.get((x+dx,y+dy),()):
                    if hav(p,q)<120:
                        a,b=fd(i),fd(j)
                        if a!=b:par[a]=b
    for p in pts:grid.setdefault(C(p),[]).append((i,p))
cl=collections.defaultdict(list)
for i,l in enumerate(L):cl[fd(i)].append(l)
pist={fd(len(L)+i) for i in range(len(P))}
ORT=[o for o in json.load(open('orte.json')) if o[3]=='locality' and o[2] and len(o[2])<32 and o[4]];OG=collections.defaultdict(list)
for o in ORT:OG[int(o[0]/.05),int(o[1]/.05)].append(o)
W={'city':.35,'town':.4,'village':.5,'hamlet':1.1}
def towns(p,r=3500):
    x,y=int(p[0]/.05),int(p[1]/.05);o=[]
    for i in(-1,0,1):
        for j in(-1,0,1):
            for t in OG.get((x+i,y+j),()):
                d=hav(t,p)
                if d<r:o.append((d*W.get(t[4],1),t))
    return sorted(o,key=lambda q:q[0])
WS=[]
for r in pq.read_table('ws.parquet').to_pylist():
    if r['cl']=='winter_sports' and r['n']:WS.append((shapely.from_wkb(r['g']),r['n']))
T=shapely.STRtree([w[0] for w in WS]);out=[];ALT=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'kuratiert.json')))
for k,ls in cl.items():
    lm=sum(l['len'] for l in ls)
    if (k not in pist and lm<1500) or lm<350:continue
    low=sorted(ls,key=lambda l:l['z'][0]-l['len']/12);score=collections.Counter();pos={}
    for l in ls:
        for w,t in towns(l['a'])[:1]:score[t[2]]+=l['len']/(1+w/1500);pos[t[2]]=t
    nm=collections.Counter()
    for l in ls:
        for i in T.query(shapely.Point(l['a']),predicate='dwithin',distance=.004):nm[WS[i][1]]+=l['len']
    top=max(l['z'][1] for l in ls);main=score.most_common(1)[0][0] if score else None
    w=[(l['len'],l['a']) for l in ls];c=(sum(a*p[0] for a,p in w)/lm,sum(a*p[1] for a,p in w)/lm)
    name=None
    if nm and nm.most_common(1)[0][1]>lm*.45:name=nm.most_common(1)[0][0]
    kur=[a for a in ALT if any(hav(l['a'],s)<60 or hav(l['b'],s)<60 for l in ls for s in a[1])]
    ort=[n for n,_ in score.most_common(9)]
    for a in kur:ort=[x for x in a[2] if x not in ort]+ort
    C0=cc(*c) or cc(*low[0]['a'])
    if not C0 or C0=='MC':continue
    for al in NAMEN:
        if hav(al[1:3],c)<al[3] and lm>al[4]:name=al[0]
    if not name:name=main or next((l['n'] for l in low if l['n']),None)
    if not name:continue
    nc=min((l['a'] for l in ls),key=lambda p:hav(p,c)) # Liftstation nahe der Mitte
    if main and hav(pos[main],c)<9000 and lm<25000:nc=tuple(pos[main][:2])
    if kur and kur[0][0]!='Val Thorens':name=kur[0][0];nc=kur[0][3]
    if lm>=3000: # Dörfer und Städte in der Nähe, nur für die Suche
        for l in ls:
            for _,t in towns(l['a'],4000):
                if t[4] in('village','town','city') and t[2] not in pos:pos[t[2]]=t;ort.append(t[2])
    lage={n:[n,round(pos[n][0],4),round(pos[n][1],4)] for n in pos}
    out.append([name,round(nc[0],4),round(nc[1],4),C0,len(ls),top,lm,[lage[x] for x in ort if x in lage and x!=name][:20]])
# Andere Seite der Grenze: dasselbe Gebiet auch im zweiten Land nennen
for n,x,y,c in(('Montgenèvre',6.7235,44.9313,'FR'),('Champéry – Les Crosets (Portes du Soleil)',6.8336,46.1846,'CH'),('Breuil-Cervinia',7.631,45.9365,'IT'),('Samnaun',10.3608,46.9436,'CH'),('La Thuile',6.9503,45.7151,'IT')):
    e=min(out,key=lambda a:min([hav((x,y),t[1:]) for t in a[7]]+[1e9]) if a[3]!=c and a[6]>3e4 else 1e9);print(n,'←',e[0]);out.append([n,x,y,c,*e[4:7],[]])
out.sort(key=lambda a:-a[6])
keep=[]
for a in out: # gleicher Name in der Nähe: ein Eintrag
    k=next((k for k in keep if k[0]==a[0] and k[3]==a[3] and hav(k[1:3],a[1:3])<20000),None)
    if k:k[4]+=a[4];k[5]=max(k[5],a[5]);k[6]+=a[6];k[7]+=[t for t in a[7] if t[0] not in [q[0] for q in k[7]]]
    else:keep.append(a)
out=keep
json.dump(out,open('gebiete-roh.json','w'),ensure_ascii=False)
print(len(out),collections.Counter(a[3] for a in out))
# Gleichnamiger Weiler in einem anderen Gebiet: für die Suche zählt das Dorf
art={(o[2],round(o[0],4),round(o[1],4)):o[4] for o in ORT};dorf={t[0] for a in out for t in a[7] if art.get(tuple(t))!='hamlet'}
for a in out:a[7]=[t for t in a[7] if art.get(tuple(t))!='hamlet' or t[0] not in dorf]
# ---- Tourenorte ----
G={}
for pre in('t1','t2'):
    for f in glob.glob(D+pre+'_[0-9]*.json'):
        for r in json.load(open(f))['r']:
            if ' – ' in r['n']:o=r['n'].split(' – ')[0];p=dec(r['p'])[0];G.setdefault((o,round(p[0]*6),round(p[1]*6)),{'p':[],'z':set(),'cc':collections.Counter(),'pi':0})
            else:continue
            e=G[o,round(p[0]*6),round(p[1]*6)];e['p'].append(p);e['z'].add(r['g']);e['cc'][r.get('cc')]+=1
LOC=collections.defaultdict(lambda:{'p':None,'z':set()})
def add(p,gid): # amtliche und einzelne Touren dem nächsten Ort zurechnen
    t=towns(p,7000)
    if t:k=t[0][1];e=LOC[k[2],k[0],k[1],k[5]];e['z'].add(gid)
for (n,_,_),e in G.items():
    p=(sum(q[0] for q in e['p'])/len(e['p']),sum(q[1] for q in e['p'])/len(e['p']))
    for z in e['z']:add(p,z)
for f in glob.glob(D+'s1_[0-9]*.json'):
    for r in json.load(open(f))['r']:add(dec(r['p'])[0],'s%s'%r['g'])
for f in glob.glob(D+'c_*.json')+glob.glob(D+'z1_*.json'):
    for r in json.load(open(f))['r']:
        if r['k']=='s' and r['up']>=300:
            q=dec(r['p']);a=0;z=[a:=a+d for d in r['a']];add(q[0] if z[0]<=z[-1] else q[-1],r['i'])
tour=sorted(([n,round(x,4),round(y,4),c,len(e['z'])] for (n,x,y,c),e in LOC.items() if len(e['z'])>0 and c in POL),key=lambda a:-a[4])
# Orte, die dicht beieinander liegen, zum größeren zählen
keep=[]
for t in tour:
    if any(k[3]==t[3] and hav(k[1:3],t[1:3])<5000 for k in keep):continue
    keep.append(t)
print(len(tour),len(keep),collections.Counter(a[3] for a in keep))
json.dump({'ski':[a[:8] for a in out],'tour':keep},open(D+'gebiete-1.json','w'),ensure_ascii=False,separators=(',',':'));print(os.path.getsize(D+'gebiete-1.json'))
