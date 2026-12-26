# lädt Wege der Alpen (Overture = OSM), Stück für Stück
import sys,os,pyarrow as pa,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq,time
i=int(sys.argv[1]);t=time.time()
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ['HTTPS_PROXY'])
d=ds.dataset("overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/",filesystem=s,format='parquet')
x0=5+i*3;x1=x0+3
F=(pc.field('bbox','xmin')>=x0)&(pc.field('bbox','xmin')<x1)&(pc.field('bbox','ymin')>=43.5)&(pc.field('bbox','ymin')<48.5)&pc.field('class').isin(['path','footway','track','steps','bridleway'])
cols={'class':pc.field('class'),'sub':pc.field('subclass'),'name':pc.field('names','primary'),'src':pc.field('sources'),'geometry':pc.field('geometry')}
sc=d.scanner(columns=cols,filter=F,batch_size=20000,batch_readahead=2,fragment_readahead=2,use_threads=True)
w=None;n=0
for b in sc.to_batches():
    if not b.num_rows: continue
    ids=pa.array([[int(x['record_id'][1:].split('@')[0]) for x in (r or []) if (x['record_id'] or '').startswith('w')] for r in b.column('src').to_pylist()],pa.list_(pa.int64()))
    q=pa.table({'class':b.column('class'),'sub':b.column('sub'),'name':b.column('name'),'w':ids,'g':b.column('geometry')})
    w=w or pq.ParquetWriter(f'ov{i}.parquet',q.schema);w.write_table(q);n+=q.num_rows
w.close();print(i,n,round(time.time()-t),flush=True)
