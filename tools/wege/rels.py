# Wander-Relationen (weltweit, nur Schluessel route) aus dem Ende der Planet-Datei
import osmium,pbf,json,sys
from concurrent.futures import ProcessPoolExecutor
H=open('head.bin','rb').read();A=95565782328;STEP=60_000_000
def job(a):
    b=min(a+STEP+40_000_000,pbf.SIZE);d=pbf.rng(a,b);i=pbf.first(d);lim=a+STEP;out=[];start=i
    while i<len(d) and a+i<lim:
        j,n=pbf.blob(d,i);i=j+n
    fp=osmium.FileProcessor(osmium.io.FileBuffer(H+d[start:i],'pbf'),osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(('route','hiking'),('route','foot'),('route','via_ferrata')))
    for o in fp:
        out.append((o.id,dict(o.tags),[m.ref for m in o.members if m.type=='w']))
    return out
if __name__=='__main__':
    n=0
    with ProcessPoolExecutor(3) as ex, open('rels.jsonl','w') as f:
        for r in ex.map(job,range(A,pbf.SIZE,STEP)):
            for x in r:f.write(json.dumps(x,ensure_ascii=False)+'\n');n+=1
    print('relationen',n)
