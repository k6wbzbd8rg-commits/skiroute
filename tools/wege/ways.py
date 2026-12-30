# Wege-Abschnitt der Planet-Datei: nur Wander- und Sperr-Angaben
import osmium,pbf,json,time,sys
from concurrent.futures import ProcessPoolExecutor
H=open('head.bin','rb').read();A,B=64652984888,95660028662;STEP=64_000_000
K=['sac_scale','trail_visibility','via_ferrata_scale','assisted_trail','seasonal','opening_hours','foot:conditional','access:conditional','winter_service','hiking','osmc:symbol','operational_status']
HW=[('highway','via_ferrata'),('disused:highway','path'),('abandoned:highway','path'),('highway','construction')]
def job(a):
    b=min(a+STEP+34_000_000,pbf.SIZE);d=pbf.rng(a,b);i=start=pbf.first(d);lim=a+STEP
    while i<len(d) and a+i<lim:
        j,n=pbf.blob(d,i);i=j+n
    out=[]
    fp=osmium.FileProcessor(osmium.io.FileBuffer(H+d[start:i],'pbf'),osmium.osm.WAY).with_filter(osmium.filter.KeyFilter('highway')).with_filter(osmium.filter.KeyFilter(*K,'access','foot','via_ferrata_scale'))
    for o in fp:
        t=o.tags;h=t.get('highway')
        if h in('path','footway','track','steps','via_ferrata','bridleway','construction','service','unclassified','pedestrian'):
            q={k:t[k] for k in ('access','foot',*K,'name','ref','tunnel','informal','description','note') if k in t}
            if any(k in q for k in K) or q.get('access') in('no','private') or q.get('foot') in('no','private','discouraged'):
                q['h']=h;out.append(json.dumps((o.id,q),ensure_ascii=False))
    return out
if __name__=='__main__':
    t=time.time();n=0
    with ProcessPoolExecutor(4) as ex,open('ways.jsonl','w') as f:
        for k,r in enumerate(ex.map(job,range(A,B,STEP))):
            f.write('\n'.join(r)+('\n' if r else ''));n+=len(r)
            if k%20==0:print(k,n,round(time.time()-t),flush=True)
    print('FERTIG',n,round(time.time()-t),flush=True)
