# Städte, Dörfer und Weiler der Alpen für die Ortssuche: python3 bauen.py APP → data/orte-1.json
# Quelle: Overture Maps, Thema divisions (aus OpenStreetMap, ODbL). Braucht pyarrow und shapely.
# Weiler nur bis 4 km um einen Lift, sonst wird die Datei zu groß.
# Zeile: [lon, lat, Name, Gemeinde oder Kreis, weitere Namen]; wichtige Orte zuerst.
import os,sys,json,glob,shapely,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc
app=sys.argv[1];REL=sys.argv[2] if len(sys.argv)>2 else '2026-12-16.0'
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'))
d=ds.dataset(f"overturemaps-us-west-2/release/{REL}/theme=divisions/type=division/",filesystem=s,format='parquet')
F=(pc.field('bbox','xmin')>=4.9)&(pc.field('bbox','xmin')<22.7)&(pc.field('bbox','ymin')>=43.3)&(pc.field('bbox','ymin')<49.7)&pc.field('subtype').isin(['locality','county','region'])
tb=d.to_table(columns={'id':pc.field('id'),'st':pc.field('subtype'),'cl':pc.field('class'),'n':pc.field('names','primary'),'cm':pc.field('names','common'),'par':pc.field('parent_division_id'),'c':pc.field('country'),'pop':pc.field('population'),'g':pc.field('geometry')},filter=F).to_pylist()
G=json.load(open(app+'/data/cells-2.json'));cell=G['cell'];ok=G['chunks'];byid={r['id']:r for r in tb}
RANK={'city':0,'town':1,'village':2,None:3,'hamlet':4};LG=('de','it','fr','en','sl','sk','hu','rm','lld','fur')
lifts=set()
for f in glob.glob(app+'/data/c_*.json'):
    for l in json.load(open(f)).get('l') or []:
        x,y=l['p'][0]/1e5,l['p'][1]/1e5
        lifts|={(int(x/.05)+i,int(y/.036)+j) for i in (-1,0,1) for j in (-1,0,1)}
out=[];seen=set()
for r in tb:
    if r['st']!='locality' or not r['n'] or r['cl'] not in RANK: continue
    p=shapely.from_wkb(r['g']);k=f"{int(p.x//cell)}_{int(p.y//cell)}"
    if k not in ok: continue
    if r['cl'] in (None,'hamlet') and (int(p.x/.05),int(p.y/.036)) not in lifts: continue
    key=(r['n'],round(p.x,2),round(p.y,2))
    if key in seen: continue
    seen.add(key)
    alt=sorted({v for l,v in (r['cm'] or []) if l in LG and v and v!=r['n']})
    par=byid.get(r['par']);up=par['n'] if par and par['n']!=r['n'] else ''
    out.append((RANK[r['cl']],-(r['pop'] or 0),[round(p.x,4),round(p.y,4),r['n'],', '.join(x for x in (up,r['c']) if x)]+([alt] if alt else [])))
out.sort(key=lambda x:(x[0],x[1],x[2][2]))
json.dump([x[2] for x in out],open(app+'/data/orte-1.json','w'),ensure_ascii=False,separators=(',',':'))
from collections import Counter
print(len(out),Counter(x[0] for x in out))
