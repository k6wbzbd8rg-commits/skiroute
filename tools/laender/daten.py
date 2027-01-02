"""Lifte, Pisten und Skitouren außerhalb des ersten Datenbestands: Slowakei, Ungarn und die Lücken in FR, CH, SI, AT, DE, LI, IT.
Im Arbeitsordner starten: python3 daten.py APP   (vorher holen.py)
Schreibt data/c_*.json für neue Kacheln, data/z1_*.json für Ergänzungen in vorhandenen, places-2.json, cells-2.json und fehlende Höhen- und Hangkacheln."""
import sys,os,json,math,glob,collections,re,io
import pyarrow.parquet as pq,shapely,numpy as np
from concurrent.futures import ThreadPoolExecutor
from shapely.strtree import STRtree
import kacheln as K
APP=sys.argv[1];OUT=APP+'/data/';TIL=APP+'/tiles/';CELL=.5;F=.69
LAND=['SK','HU','FR','CH','SI','AT','DE','LI','IT'];NEU=('SK','HU') # dort alles, sonst nur Gebirge im Kartenausschnitt
SUED=dict(FR=(4.9,43.4,7.8,48.25),DE=(7.4,47.2,17,48.25),IT=(6.5,43.4,14,47.2)) # Vogesen, Schwarzwald und Jura noch, Pyrenäen, Harz und Apennin nicht
g=collections.defaultdict(list)
for r in pq.read_table('land.parquet').to_pylist():
    if r['cl']=='land':g[r['c']].append(shapely.from_wkb(r['g']))
POL={c:shapely.union_all(v) for c,v in g.items()};[shapely.prepare(p) for p in POL.values()]
def cc(x,y):
    p=shapely.Point(x,y)
    for c in LAND:
        if c in POL and POL[c].contains(p):
            b=SUED.get(c)
            if c=='IT' and y<45 and x>8.4:return None # Apennin
            return c if not b or (b[0]<=x<=b[2] and b[1]<=y<=b[3]) else None
def enc(p,q=1e5):
    o=[];x=y=0
    for a,b in p:i,j=round(a*q),round(b*q);o+=[i-x,j-y];x,y=i,j
    return o
def dec(p):
    o=[];x=y=0
    for i in range(0,len(p),2):x+=p[i];y+=p[i+1];o.append((x/1e5,y/1e5))
    return o
def hav(a,b):k=math.cos(math.radians((a[1]+b[1])/2));return math.hypot((a[0]-b[0])*111320*k,(a[1]-b[1])*111132)
llen=lambda p:sum(hav(p[i-1],p[i]) for i in range(1,len(p)))
def simp(c):
    k=np.array([111320*math.cos(math.radians(c[0][1])),111132]);q=shapely.simplify(shapely.linestrings(np.asarray(c)[:,:2]*k),6,preserve_topology=False);return [(round(x,5),round(y,5)) for x,y in shapely.get_coordinates(q)/k]
# Höhe z10 = Mittel aus z11, wie im Bestand
DT={};NP=1024*256
def tile(x,y):
    if (x,y) not in DT:
        B=np.block([[K.terr(11,2*x+i,2*y+j) for i in(0,1)] for j in(0,1)]);DT[x,y]=np.round(B.reshape(256,2,256,2).mean((1,3))).clip(-500,8000)
    return DT[x,y]
def px(lon,lat):return (lon+180)/360*NP-.5,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*NP-.5
def elev(lon,lat):
    a,b=px(lon,lat);i,j=int(a),int(b);fx,fy=a-i,b-j;G=lambda X,Y:float(tile(X>>8,Y>>8)[Y&255,X&255])
    return (G(i,j)*(1-fx)+G(i+1,j)*fx)*(1-fy)+(G(i,j+1)*(1-fx)+G(i+1,j+1)*fx)*fy
# ---- Bestand ----
places=json.load(open(OUT+'places.json'));OLD=set(places['chunks']);app=set();L=[];LP=[]
for f in glob.glob(OUT+'c_*.json')+[OUT+'long.json']:
    if f.endswith('long.json') or os.path.basename(f)[2:-5] in OLD:
        d=json.load(open(f))
        for r in d['r']:
            app.add(r['i'])
            if r['k'] in 'ps':
                for q in [r['p']]+r.get('x',[]):
                    if len(q)>3:L.append(shapely.LineString([(x*F,y) for x,y in dec(q)]))
        for l in d.get('l',[]):
            app.add(l['i']);q=dec(l['p']);LP.append((q[0],q[-1]))
T=STRtree(L)
key=lambda b:'%d_%d'%(math.floor((b[0]+b[2])/2/CELL),math.floor((b[1]+b[3])/2/CELL))
R=[];LI=[];st=collections.Counter();poly=[];lines=[]
def rid(r):return next((s['record_id'].split('@')[0] for s in r['src'] if s['dataset']=='OpenStreetMap'),None)
for r in pq.read_table('ws.parquet').to_pylist():
    if r['cl'] not in('downhill','skitour'):continue
    i=rid(r)
    if not i or i in app:continue
    G=shapely.from_wkb(r['g']);c=G.representative_point() if 'Poly' in G.geom_type else G.interpolate(.5,normalized=True) if G.geom_type=='LineString' else G.centroid
    C=cc(c.x,c.y)
    if not C:continue
    t=dict(r['tags'] or [])
    if any(t.get(k) in('yes','private') for k in('abandoned','disused')) or t.get('piste:abandoned')=='yes' or t.get('piste:status') in('abandoned','closed'):continue
    p=[q[:2] for q in G.coords] if G.geom_type=='LineString' else [q[:2] for q in G.exterior.coords] if G.geom_type=='Polygon' else None
    if not p:continue
    if G.geom_type=='LineString':
        h=shapely.LineString([(x*F,y) for x,y in p]);pts=shapely.line_interpolate_point(h,np.linspace(0,1,8),normalized=True)
        if sum(len(T.query(q,predicate='dwithin',distance=40/111000))>0 for q in pts)>=4:continue # liegt schon in der App
        lines.append(h)
    (R if G.geom_type=='LineString' else poly).append((i,r['cl'],r['n'],t,C,p))
TL=STRtree(lines)
for q in poly: # Pistenflächen nur, wo keine Linie gezeichnet ist
    A=shapely.Polygon([(x*F,y) for x,y in q[5]]).buffer(0)
    if len(T.query(A,predicate='intersects')) or len(TL.query(A,predicate='intersects')):continue
    R.append(q)
TY={'chair_lift','gondola','cable_car','platter','t-bar','drag_lift','mixed_lift','j-bar','rope_tow','magic_carpet'}
AL=pq.read_table('air.parquet').to_pylist()
for r in AL:
    if r['cl'] not in TY:continue
    i=rid(r);G=shapely.from_wkb(r['g'])
    if not i or i in app or G.geom_type!='LineString':continue
    a,b=G.coords[0][:2],G.coords[-1][:2];C=cc(*a) or cc(*b);t=dict(r['tags'] or [])
    if not C or hav(a,b)<60 or t.get('access') in('private','no') or t.get('abandoned')=='yes' or t.get('disused')=='yes' or 'usage' in t and t['usage']=='freight':continue
    if any(abs(a[1]-p[1])<.01 and min(max(hav(a,p),hav(b,q)),max(hav(a,q),hav(b,p)))<80 for p,q in LP):continue
    LI.append((i,r['cl'],r['n'],C,a,b))
pts=[(x,y) for r in R for x,y in r[5]]+[p for l in LI for p in l[4:6]]
need={(int(px(x,y)[0])+a>>8,int(px(x,y)[1])+b>>8) for x,y in pts for a in(0,1) for b in(0,1)}
with ThreadPoolExecutor(24) as ex:list(ex.map(lambda q:K.terr(*q),{(11,2*x+i,2*y+j) for x,y in need for i in(0,1) for j in(0,1)}))
ch=collections.defaultdict(lambda:{'r':[],'g':[],'l':[]})
for i,cl,n,t,C,c in R:
    ring=c[0]==c[-1]
    p=simp(c)
    if len(p)<2 or (llen(p)<60):continue
    b=[min(x for x,_ in p),min(y for _,y in p),max(x for x,_ in p),max(y for _,y in p)];a=[round(elev(*q)) for q in p];up=0;ref=a[0]
    for v in a:
        if v-ref>=3:up+=v-ref;ref=v
        elif ref-v>=3:ref=v
    r={'i':i,'k':'s' if cl=='skitour' else 'p','b':b,'len':round(llen(p)),'up':round(up),'top':max(a),'p':enc(p),'a':[a[0]]+[a[j]-a[j-1] for j in range(1,len(a))]}
    n=n or t.get('piste:name') or t.get('name')
    if n:r['n']=n[:120]
    ref=t.get('piste:ref') or (t.get('ref') if 'highway' not in t else None)
    if ref:r['r']=ref[:30]
    if t.get('piste:difficulty'):r['d']=t['piste:difficulty'].split(';')[0]
    if cl=='skitour':r['cc']=C
    ch[key(b)]['r'].append(r);st[C,r['k']]+=1
for i,ty,n,C,a,b in LI:
    za,zb=round(elev(*a)),round(elev(*b))
    if za>zb:a,b,za,zb=b,a,zb,za
    bb=[round(v,5) for v in(min(a[0],b[0]),min(a[1],b[1]),max(a[0],b[0]),max(a[1],b[1]))];l={'i':i,'ty':ty,'p':enc([a,b]),'a':[za,zb],'b':bb,'len':round(hav(a,b))}
    if n:l['n']=n[:120]
    ch[key(bb)]['l'].append(l);st[C,'l']+=1
print(sorted(st.items()))
# ---- Gipfel und Hütten in neuen Kacheln ----
NEUK={k for k in ch if k not in OLD};peaks=places['peaks'][:];huts=places['huts'][:]
for r in pq.read_table('peaks.parquet').to_pylist():
    q=shapely.from_wkb(r['g']).representative_point();k='%d_%d'%(math.floor(q.x/CELL),math.floor(q.y/CELL))
    if r['cl'] in('peak','volcano') and r['n'] and (k in NEUK or (q.x>19 and q.y>48.9)) and k not in OLD and cc(q.x,q.y):
        peaks.append([round(q.x,5),round(q.y,5),r['n'],r['e'] or round(elev(q.x,q.y))])
peaks.sort(key=lambda p:-(p[3] or 0))
HU=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'huetten.json')));huts+=HU
rts=places['routes'][:]
for k,d in ch.items():
    seen=set()
    for r in d['r']:
        if r.get('n') and (r['k'],r['n']) not in seen:seen.add((r['k'],r['n']));b=r['b'];rts.append([r['n'],r['k'],round((b[0]+b[2])/2,4),round((b[1]+b[3])/2,4),r['i'],k])
CH=dict(places['chunks']);Z=[]
for f in glob.glob(OUT+'z1_*.json'):os.remove(f)
for f in glob.glob(OUT+'c_*.json'):
    if os.path.basename(f)[2:-5] not in OLD:os.remove(f)
sz=0
for k,d in ch.items():
    s=json.dumps(d,ensure_ascii=False,separators=(',',':'));sz+=len(s)
    if k in OLD:Z.append(k);open(OUT+f'z1_{k}.json','w').write(s)
    else:CH[k]=[len(d['r']),len(d['g']),len(d['l'])];open(OUT+f'c_{k}.json','w').write(s)
J=lambda o,f:open(OUT+f,'w').write(json.dumps(o,ensure_ascii=False,separators=(',',':')))
J({**places,'peaks':peaks,'huts':huts,'routes':rts,'chunks':CH,'extra':sorted(Z)},'places-2.json');J({'cell':CELL,'chunks':CH,'extra':sorted(Z)},'cells-2.json')
print('neue Kacheln',len(NEUK),'ergänzt',len(Z),'MB',round(sz/1e6,1),'Gipfel +',len(peaks)-len(places['peaks']))
# ---- Höhe und Hangneigung für die neuen Kacheln ----
have={os.path.basename(f)[:-5] for f in glob.glob(TIL+'*.wasm')};want=collections.defaultdict(set)
for k in NEUK:
    x,y=map(int,k.split('_'));x0,y1=px(x*CELL,y*CELL);x1,y0=px((x+1)*CELL,(y+1)*CELL)
    for X in range(int(x0)>>8,(int(x1)>>8)+1):
        for Y in range(int(y0)>>8,(int(y1)>>8)+1):want[X>>2,Y>>2].add((X,Y))
LL=lambda a:'dem_%d_%d'%a
todo={a:{(a[0]*4+i,a[1]*4+j) for i in range(4) for j in range(4)} for a in want if LL(a) not in have} # ganze Pakete: fehlende Kacheln sähen aus wie flaches Gelände
with ThreadPoolExecutor(24) as ex:list(ex.map(lambda q:K.terr(*q),{(11,2*X+i,2*Y+j) for s in todo.values() for X,Y in s for i in range(-1,3) for j in range(-1,3)}))
PAL=[(0,0,0),(245,220,0),(255,140,0),(230,30,30),(150,40,170)];from PIL import Image
def png(c):
    im=Image.fromarray(c.astype(np.uint8),'P');im.putpalette([v for q in PAL for v in q]);o=io.BytesIO();im.save(o,'PNG',transparency=0,optimize=True,bits=4);return o.getvalue()
n=0
for a,s in todo.items():
    dem={};sl={}
    for X,Y in sorted(s):
        h=tile(X,Y).astype(int)+1000;rgb=np.zeros((256,256,3),np.uint8);rgb[...,0]=h>>8;rgb[...,1]=h&255;o=io.BytesIO();Image.fromarray(rgb).save(o,'WEBP',lossless=True,method=6);dem[f'{X}/{Y}']=o.getvalue()
        big=np.block([[K.slope(11,2*X+i,2*Y+j) for i in(0,1)] for j in(0,1)])
        cls=lambda v:np.digitize(v,[30,35,40,45])
        if (big>=30).any():
            sl[f's/10/{X}/{Y}']=png(cls(big.reshape(256,2,256,2).max((1,3))))
            for i in(0,1):
                for j in(0,1):
                    q=cls(big[j*256:j*256+256,i*256:i*256+256])
                    if q.any():sl[f's/11/{2*X+i}/{2*Y+j}']=png(q)
    K.writepack(TIL+LL(a)+'.wasm',dem);n+=os.path.getsize(TIL+LL(a)+'.wasm')
    if sl and '%d_%d'%a not in have:K.writepack(TIL+'%d_%d.wasm'%a,sl);n+=os.path.getsize(TIL+'%d_%d.wasm'%a)
print('Kachelpakete',sorted(todo),round(n/1e6,1),'MB')
