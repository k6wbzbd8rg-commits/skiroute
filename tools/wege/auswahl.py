# Aus den Rohdaten: welche Wege schon zu Routen der App gehören (mem.json), welche Relationen fehlen (newrel.json), Angaben je Wegstück (tags0..3.json)
import json,glob,sys,pyarrow.parquet as pq
APP=sys.argv[1];have=set()
for f in glob.glob(APP+'/data/c_*.json')+[APP+'/data/long.json']:
    for r in json.load(open(f))['r']:
        if r['k']=='w' and r['i'][0]=='r':have.add(int(r['i'][1:]))
need=[]
for i in range(4):
    s=set()
    for b in pq.ParquetFile(f'ov{i}.parquet').iter_batches(200000,columns=['w']):s.update(b.column('w').flatten().to_pylist())
    need.append(s)
mem=set();new=[]
for l in open('rels.jsonl'):
    i,t,m=json.loads(l)
    if i in have:mem.update(m)
    elif any(w in s for w in m for s in need):new.append(i)
json.dump(sorted(mem),open('mem.json','w'));json.dump(new,open('newrel.json','w'))
T=[{} for _ in need]
for l in open('ways.jsonl'):
    if len(l)<5:continue
    k=int(l[1:l.index(',')]);hit=[i for i,s in enumerate(need) if k in s]
    if hit:
        t=json.loads(l)[1]
        for i in hit:T[i][str(k)]=t
for i,t in enumerate(T):json.dump(t,open(f'tags{i}.json','w'))
print('Wege in App-Routen',len(mem),'fehlende Relationen',len(new),'Angaben',sum(map(len,T)))
