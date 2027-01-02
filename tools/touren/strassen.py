import os,sys,json,time,numpy as np,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,shapely
# Rasterzellen (0,001°), in denen eine befahrbare Straße liegt
i=int(sys.argv[1]);t=time.time();s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ['HTTPS_PROXY'])
d=ds.dataset("overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/",filesystem=s,format='parquet');x0=5+i*3;y0,y1=(43.5,48.3) if i<4 else (45.7,49.7)
F=(pc.field('bbox','xmin')>=x0)&(pc.field('bbox','xmin')<x0+3)&(pc.field('bbox','ymin')>=y0)&(pc.field('bbox','ymin')<y1)&pc.field('class').isin(['primary','secondary','tertiary','residential','unclassified','trunk','living_street'])
S=set()
for b in d.scanner(columns=['geometry'],filter=F,batch_size=20000,batch_readahead=2,fragment_readahead=3).to_batches():
    if b.num_rows:
        g=shapely.segmentize(shapely.from_wkb(b.column(0).to_numpy(zero_copy_only=False)),0.0008);c=shapely.get_coordinates(g)
        S.update(np.unique(np.floor(c[:,0]*1000).astype(np.int64)*100000+np.floor(c[:,1]*1000).astype(np.int64)).tolist())
np.array(sorted(S),np.float64).tofile(f'str{i}.bin');print(i,len(S),round(time.time()-t))
