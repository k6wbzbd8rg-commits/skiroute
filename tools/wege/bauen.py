import json,math,re,sys,os,glob,collections,struct,io
import pyarrow.parquet as pq,shapely,numpy as np
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
from PIL import Image
WORK,APP=sys.argv[1],sys.argv[2];OUT=APP+'/data';CELL=.5;STAND='2026-12-24'
SAC=['','hiking','mountain_hiking','demanding_mountain_hiking','alpine_hiking','demanding_alpine_hiking','difficult_alpine_hiking','via_ferrata']
FREE={'yes','designated','permissive','official','destination','customers','permit'}
places=json.load(open(OUT+'/places.json'));CH=set(places['chunks'])
# Maske: Alpen nach den Lawinenregionen, etwas erweitert
reg=json.load(open(OUT+'/lawine-regionen-1.json'));P=[]
for r in reg['regions']:
    for poly in r['p']:
        R=[]
        for a in poly:
            x=y=0;o=[]
            for i in range(0,len(a),2):x+=a[i];y+=a[i+1];o.append((x/1e4,y/1e4))
            if len(o)>3:R.append(o)
        if R:P.append(Polygon(R[0]).buffer(0))
U=unary_union(P).intersection(box(4.5,43,17.5,49));M=U.buffer(.12).simplify(.01);shapely.prepare(M);print('Maske',M.bounds,flush=True)
mem=set(json.load(open(WORK+'/mem.json')));T={}
# markierte Wege, die in der ersten Ausgabe fehlen (Relationen am Alpenrand, route=foot, Klettersteige)
NEU=set(json.load(open(WORK+'/newrel.json')));REL={}
for l in open(WORK+'/rels.jsonl'):
    if int(l[1:l.index(',')]) in NEU:i,t,m=json.loads(l);REL[i]=(t,m)
VON=collections.defaultdict(list)
for i,(t,m) in REL.items():
    for w in m:VON[w].append(i)
for i in range(4):T.update({int(k):v for k,v in json.load(open(f'{WORK}/tags{i}.json')).items()})
def sacof(t):
    s=t.get('sac_scale','').split(';')[-1];n=SAC.index(s) if s in SAC and s else 0
    if t.get('h')=='via_ferrata' or t.get('via_ferrata_scale','0') not in('0',''):n=7
    if t.get('trail_visibility') in('bad','horrible','no'):n=max(n,3)
    return n
# ---- Sperren lesen ----
MO={m:i+1 for i,m in enumerate('jan feb mar apr may jun jul aug sep oct nov dec'.split())};ML=[0,31,29,31,30,31,30,31,31,30,31,30,31]
def season(s):
    m=re.search(r'\b([a-z]{3})[a-z]*\.?\s*(\d{1,2})?\s*[-–]\s*(?:mid\s+)?([a-z]{3})[a-z]*\.?\s*(\d{1,2})?\b(?!:)',s)
    if m and m[1] in MO and m[3] in MO:return [MO[m[1]]*100+int(m[2] or 1),MO[m[3]]*100+int(m[4] or ML[MO[m[3]]])]
def hours(s):
    m=re.search(r'(\d{1,2}):(\d\d)\s*[-–]\s*(\d{1,2}):(\d\d)',s)
    if m and s.count(':')==2+(1 if re.search(r'[a-z]:',s) else 0):
        a,b=int(m[1])*60+int(m[2]),int(m[3])*60+int(m[4])
        if not(a==0 and b>=1439):return [a,b]
def dates(s):
    m=re.search(r'(20\d\d)-(\d\d)-(\d\d)\s*[-–]\s*(20\d\d)-(\d\d)-(\d\d)',s)
    if m:return ['-'.join(m.group(1,2,3)),'-'.join(m.group(4,5,6))]
    m=re.search(r'(20\d\d)\s+([a-z]{3})\s+(\d+)\s*[-–]\s*(20\d\d)\s+([a-z]{3})\s+(\d+)',s)
    if m and m[2] in MO and m[5] in MO:return [f'{m[1]}-{MO[m[2]]:02d}-{int(m[3]):02d}',f'{m[4]}-{MO[m[5]]:02d}-{int(m[6]):02d}']
inv=lambda s:[nxt(s[1]),prv(s[0])]
def nxt(d):
    m,x=divmod(d,100);return d+1 if x<ML[m] else (m%12+1)*100+1
def prv(d):
    m,x=divmod(d,100);return d-1 if x>1 else ((m-2)%12+1)*100+ML[(m-2)%12+1]
def restr(t):
    """k: no gesperrt | s Jahreszeit | h Uhrzeit | wet nicht bei Schnee/Eis/Starkregen | t Text. s: gesperrt von-bis (MMTT), h: offen von-bis (Minuten), hz: gesperrt von-bis, d: gesperrt von-bis (Datum)"""
    foot,acc=t.get('foot'),t.get('access');o=[]
    raws=[t[k] for k in('foot:conditional','access:conditional') if k in t]
    if 'foot:conditional' in t or foot not in FREE or 'discouraged' in t.get('access:conditional',''):
      for raw in raws[:1] if 'foot:conditional' in t else raws:
        for part in re.split(r';\s*(?=\w+\s*@)',raw):
            m=re.match(r'\s*(\w+)\s*@\s*(.*)',part)
            if not m:continue
            v,c=m[1].lower(),m[2].strip('() ').lower();r={'x':part.strip()[:120]}
            if v in('destination','agricultural','forestry','delivery','permit'):continue
            if v=='discouraged':r['q']=1
            pos=v in FREE;d,s,h=dates(c),season(c),hours(c)
            if d:
                if pos:continue
                r|={'k':'no','d':d}
            elif re.search('rain|snow|ice|flood|wet',c):r|={'k':'wet'}
            elif c.startswith('winter'):
                if pos:continue
                r|={'k':'s','s':[1201,430],'u':1}
            elif c.startswith('summer'):continue
            elif s and h and not pos:r|={'k':'s','s':s,'hz':h}
            elif s:r|={'k':'s','s':inv(s) if pos else s}
            elif h:r|={'k':'h',('h' if pos else 'hz'):h}
            else:r|={'k':'t'}
            o.append(r)
    oh=t.get('opening_hours','')
    if oh and oh not in('24/7','Jan-Dec'):
        l=oh.lower();s,h=season(l),hours(l);r={'x':oh[:120]}
        if ';' in l or l.count(',')>1:r|={'k':'t'}
        elif 'off' in l or 'closed' in l:r|={'k':'s','s':s} if s and not h else {'k':'t'}
        elif s:
            r|={'k':'s','s':inv(s)}
            if h:r['h']=h
        elif h:r|={'k':'h','h':h}
        else:r|={'k':'t'}
        o.append(r)
    se=t.get('seasonal','')
    if se=='no_snow':o.append({'k':'wet','x':'seasonal=no_snow'})
    elif se.startswith('summer'):o.append({'k':'s','s':[1101,430],'u':1,'x':'seasonal='+se})
    shut=foot=='no' or t.get('h')=='construction' or t.get('operational_status')=='closed' or (acc=='no' and foot not in FREE)
    if shut:
        e=next((r for r in o if r.get('d')),None)
        if any(r['k'] in('s','h') and 'q' not in r for r in o):pass # Grundregel „nein“ mit Öffnungszeit: die Zeit zählt
        else:
            o=[{'k':'no','x':e['x'] if e else ('foot=no' if foot=='no' else 'highway=construction' if t.get('h')=='construction' else 'access=no')}]
            if e:o[0]['e']=e['d'][1] # Ende laut Eintrag
    elif foot=='private' or (acc=='private' and foot not in FREE and t.get('h') in('path','footway','steps')):o.append({'k':'priv','x':'private'})
    if o:
        for r in o:
            n=t.get('name');note=t.get('note') or t.get('description')
            if n:r['n']=n[:80]
            if note and r['k'] in('no','wet') and len(note)<400 and re.search('sperr|clos|ferm|chius|rutsch|slide|frana|begeh|zaprt|danger|gefahr',note,re.I):r['w']=note[:220]
    return o
# ---- Geometrie ----
def simp(g):return shapely.simplify(g,7e-5,preserve_topology=False)
def simplify(c):
    lat=math.radians(c[0][1]);k=np.array([111320*math.cos(lat),110540]);q=shapely.simplify(shapely.linestrings(np.asarray(c)*k),8,preserve_topology=False);return [(round(x,5),round(y,5)) for x,y in shapely.get_coordinates(q)/k]
def enc(p):
    o=[];x=y=0
    for a,b in p:
        i,j=round(a*1e5),round(b*1e5);o+=[i-x,j-y];x,y=i,j
    return o
def hav(a,b):
    d1,d2=math.radians(b[1]-a[1]),math.radians(b[0]-a[0]);h=math.sin(d1/2)**2+math.cos(math.radians(a[1]))*math.cos(math.radians(b[1]))*math.sin(d2/2)**2;return 12742000*math.asin(math.sqrt(h))
llen=lambda p:sum(hav(p[i-1],p[i]) for i in range(1,len(p)))
key=lambda p:'%d_%d'%(math.floor((min(a for a,_ in p)+max(a for a,_ in p))/2/CELL),math.floor((min(b for _,b in p)+max(b for _,b in p))/2/CELL))
# Höhen aus den Kachelpaketen der App (z10)
DT={}
def tile(x,y):
    if (x,y) in DT:return DT[x,y]
    n=f'{APP}/tiles/dem_{x>>2}_{y>>2}.wasm'
    if not os.path.exists(n):DT[x,y]=None;return None
    b=open(n,'rb').read();o=9
    def leb():
        nonlocal o
        v=s=0
        while 1:
            c=b[o];o+=1;v|=(c&127)<<s;s+=7
            if c<128:return v
    leb();n=leb();o+=n;m=struct.unpack('<I',b[o:o+4])[0];idx=json.loads(b[o+4:o+4+m]);base=o+4+m
    for i in range(4):
        for j in range(4):
            X,Y=(x>>2)*4+i,(y>>2)*4+j;e=idx.get(f'{X}/{Y}')
            if e:
                a=np.asarray(Image.open(io.BytesIO(b[base+e[0]:base+e[0]+e[1]])).convert('RGB')).astype(np.float32);DT[X,Y]=a[...,0]*256+a[...,1]-1000
            else:DT[X,Y]=None
    return DT[x,y]
NP=1024*256
def elev(lon,lat):
    px=(lon+180)/360*NP-.5;py=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*NP-.5;i,j=int(px),int(py);fx,fy=px-i,py-j
    def g(X,Y):
        t=tile(X>>8,Y>>8);return float(t[Y&255,X&255]) if t is not None else float('nan')
    return (g(i,j)*(1-fx)+g(i+1,j)*fx)*(1-fy)+(g(i,j+1)*(1-fx)+g(i+1,j+1)*fx)*fy
# ---- Lesen: vier Streifen nebeneinander ----
E=lambda p:(round(p[0],6),round(p[1],6))
def lesen(i):
    hard=[];rel=[];keep,cand,clo=[],[],[];nodes=set();old=0
    for b in pq.ParquetFile(f'{WORK}/ov{i}.parquet').iter_batches(200000):
        G=shapely.from_wkb(b.column('g').to_numpy(zero_copy_only=False));mid=shapely.line_interpolate_point(G,.5,normalized=True);ins=shapely.contains(M,mid)
        cl,nm,ww=b.column('class').to_pylist(),b.column('name').to_pylist(),b.column('w').to_pylist()
        for z in np.nonzero(ins)[0]:
            c=[(x,y) for x,y in shapely.get_coordinates(G[z]).tolist()];ts=[T[w] for w in ww[z] if w in T];cov=bool(ww[z]) and all(w in mem for w in ww[z]);rs={r for w in ww[z] for r in VON.get(w,())}
            for r in rs:rel.append((r,c))
            s=max([sacof(t) for t in ts],default=0);hik=any(k in t for t in ts for k in('sac_scale','trail_visibility','osmc:symbol','via_ferrata_scale')) or any(t.get('hiking') in('yes','designated') for t in ts)
            named=bool(nm[z]) and cl[z]=='path'
            if hik or named or cov or rs:
                for t in ts:
                    for r in restr(t):clo.append((r,c))
            if cov or rs:
                old+=cov;nodes.update(map(E,c))
                if s>=3:hard.append((s,c))
            elif (hik or named) and any(r['k'] in('no','priv') and not r.get('d') for t in ts for r in restr(t)):pass # reine Radstrecken, Privatwege, gesperrte Wege
            elif hik or named:keep.append((s,nm[z],c,ww[z],cl[z]));nodes.update(map(E,c))
            elif cl[z] in('path','track','steps','footway') and E(c[0])!=E(c[-1]) and not any(t.get('access') in('no','private') or t.get('foot') in('no','private') for t in ts):cand.append(c)
    con=[c for c in cand if E(c[0]) in nodes and E(c[-1]) in nodes and llen(c)<=1500] # kurze Verbindungen zwischen bekannten Wegen
    return keep,con,clo,hard,old,rel
from concurrent.futures import ProcessPoolExecutor
keep,con,clo,hard,old,rel=[],[],[],[],0,[]
with ProcessPoolExecutor(4) as ex:
    for a,b,c,d,e,f in ex.map(lesen,range(4)):keep+=a;con+=b;clo+=c;hard+=d;old+=e;rel+=f
print('schon in der App',old,'neu',len(keep),round(sum(llen(k[2]) for k in keep)/1000),'km, Verbindungen',len(con),round(sum(map(llen,con))/1000),'km',flush=True)
# ---- benannte Wege verketten ----
def chain(segs,gap=60):
    segs=sorted((list(s) for s in segs),key=lambda s:-len(s));grid=collections.defaultdict(set);C=lambda p:(int(p[0]//.001),int(p[1]//.001))
    for i,s in enumerate(segs[1:],1):grid[C(s[0])].add(i);grid[C(s[-1])].add(i)
    used={0};path=segs[0]
    for end in(1,0):
        while 1:
            pt=path[-1] if end else path[0];cx,cy=C(pt);best=None
            for dx in(-1,0,1):
                for dy in(-1,0,1):
                    for i in grid.get((cx+dx,cy+dy),()):
                        if i in used:continue
                        for rev in(0,1):
                            d=hav(pt,segs[i][-1] if rev else segs[i][0])
                            if d<=gap and(best is None or d<best[0]):best=(d,i,rev)
            if not best:break
            _,i,rev=best;used.add(i);s=segs[i][::-1] if rev else segs[i]
            path=path+s[1:] if end else s[::-1][:-1]+path
    return path,[s for i,s in enumerate(segs) if i not in used],used
chunks=collections.defaultdict(lambda:{'r':[],'w':[],'g':{},'c':[],'s':[]});grp=collections.defaultdict(list)
nkm=0
def net(s,c):
    global nkm
    p=simplify(c);k=key(p)
    if k in CH and len(p)>1:chunks[k]['w'].append([s]+enc(p));nkm+=llen(p)/1000
for s,n,c,w,cls in keep:
    k=key(c)
    if n and len(n)>2 and k in CH:grp[k,n].append((s,c,w))
    else:net(s,c)
for c in con:net(0,c)
nr=0;rkm=0;names=[]
for (k,n),l in grp.items():
    todo=[c for _,c,_ in l];S={c[0]+c[-1]:(s,w) for s,c,w in l}
    while todo:
        path,rest,_=chain(todo);p=simplify(path);L=llen(p);ids=set(map(id,rest));
        rs={r[0]+r[-1] for r in rest};us=[S[c[0]+c[-1]] for c in todo if c[0]+c[-1] not in rs];sm=max([u[0] for u in us],default=0)
        wid=min((x for u in us for x in u[1]),default=0)
        alts=[elev(*q) for q in p] if L>=800 and wid else [math.nan]
        if not any(map(math.isnan,alts)):
            up=0;ref=alts[0]
            for a in alts:
                if a-ref>=3:up+=a-ref;ref=a
                elif ref-a>=3:ref=a
            a=[round(v) for v in alts];r={'i':'w%d'%wid,'k':'w','n':n[:120],'b':[min(x for x,_ in p),min(y for _,y in p),max(x for x,_ in p),max(y for _,y in p)],'len':round(L),'up':round(up),'top':max(a),'p':enc(p),'a':[a[0]]+[a[i]-a[i-1] for i in range(1,len(a))]}
            if sm:r['d']=SAC[sm]
            chunks[k]['r'].append(r);nr+=1;rkm+=L/1000;b=r['b'];names.append([n[:120],round((b[0]+b[2])/2,4),round((b[1]+b[3])/2,4),r['i'],k])
        else:
            for c in todo:
                if c[0]+c[-1] not in rs:net(S[c[0]+c[-1]][0],c)
        if len(rest)>=len(todo):break
        todo=rest
# ---- fehlende markierte Wege als Routen ----
WS={}
for l in open(WORK+'/ways.jsonl'):
    w=int(l[1:l.index(',')])
    if w in VON and('sac_scale' in l or 'via_ferrata' in l or 'trail_visibility' in l):WS[w]=sacof(json.loads(l)[1])
by=collections.defaultdict(dict)
for i,c in rel:by[i][c[0],c[-1],len(c)]=c
mr=0;mkm=0;raus=collections.Counter()
for i,d in by.items():
    t,m=REL[i];path,rest,_=chain(list(d.values()));p=simplify(path);L=llen(p);k=key(p)
    if max(max(a for a,_ in p)-min(a for a,_ in p),max(b for _,b in p)-min(b for _,b in p))>CELL and k in CH:k='long'
    if L<200 or(k!='long' and k not in CH):
        raus['kurz' if L<200 else 'Kachel']+=1
        for c in d.values():net(0,c)
        continue
    alts=[elev(*q) for q in p]
    if any(map(math.isnan,alts)):
        raus['Höhe']+=1
        for c in d.values():net(0,c)
        continue
    up=0;ref=alts[0]
    for a in alts:
        if a-ref>=3:up+=a-ref;ref=a
        elif ref-a>=3:ref=a
    a=[round(v) for v in alts];x=[simplify(c) for c in rest];Q=p+[q for c in x for q in c]
    r={'i':'r%d'%i,'k':'w','b':[min(x for x,_ in Q),min(y for _,y in Q),max(x for x,_ in Q),max(y for _,y in Q)],'len':round(L),'up':round(up),'top':max(a),'p':enc(p),'a':[a[0]]+[a[j]-a[j-1] for j in range(1,len(a))]}
    for f,g in(('n','name'),('r','ref'),('f','from'),('t','to'),('net','network'),('ds','description')):
        if t.get(g):r[f]=t[g][:300 if f=='ds' else 120]
    if x:r['x']=[enc(c) for c in x]
    sm=max((WS.get(w,0) for w in m),default=0)
    if t.get('route')=='via_ferrata':sm=7
    if sm:r['d']=SAC[sm]
    chunks[k]['r'].append(r);mr+=1;mkm+=L/1000;b=r['b']
    if r.get('n'):names.append([r['n'],round((b[0]+b[2])/2,4),round((b[1]+b[3])/2,4),r['i'],k])
print('markierte Wege ergänzt',mr,round(mkm),'km, nicht als Route',dict(raus),flush=True)
# ---- Schwierigkeit der vorhandenen Routen ----
MT={}
for l in open(WORK+'/ways.jsonl'):
    w=int(l[1:l.index(',')])
    if w in mem and('sac_scale' in l or 'via_ferrata' in l or 'trail_visibility' in l):MT[w]=sacof(json.loads(l)[1])
where={}
for f in glob.glob(OUT+'/c_*.json')+[OUT+'/long.json']:
    k=os.path.basename(f)[:-5].replace('c_','')
    for r in json.load(open(f))['r']:
        if r['k']=='w':where[r['i']]=k
ng=0
for l in open(WORK+'/rels.jsonl'):
    i,t,m=json.loads(l);i='r%d'%i
    if i in where:
        s=max((MT.get(w,0) for w in m),default=0)
        if s:chunks[where[i]]['g'][i]=s;ng+=1
# ---- Sperren zusammenfassen ----
seen=set();nc=collections.Counter()
for r,c in clo:
    if r.get('d') and r['d'][1]<STAND:continue
    p=simplify(c);k=key(p);h=json.dumps([r,p[0],p[-1]])
    if k not in CH or h in seen:continue
    seen.add(h);chunks[k]['c'].append({**r,'p':enc(p)});nc[r['k']]+=1
for s,c in hard:
    p=simplify(c);k=key(p)
    if k in CH:chunks[k]['s'].append([s]+enc(p))
print('schwere Abschnitte',len(hard))
tot=0
for f in glob.glob(OUT+'/w1_*.json'):os.remove(f)
for k,c in chunks.items():
    s=json.dumps(c,ensure_ascii=False,separators=(',',':')).encode();tot+=len(s);open(f'{OUT}/w1_{k}.json','wb').write(s)
json.dump({'stand':STAND,'r':names,'k':sorted(chunks)},open(OUT+'/w1_index.json','w'),ensure_ascii=False,separators=(',',':'))
print('Netz',round(nkm),'km; benannte Routen',nr,round(rkm),'km; Schwierigkeit für',ng,'Routen; Sperren',nc,'; Kacheln',len(chunks),round(tot/1e6,1),'MB; größte',max((os.path.getsize(f),f) for f in glob.glob(OUT+'/w1_*.json')))
