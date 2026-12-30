# Orte der Alpen für die Namen der Startpunkte: orte.json
import os,sys,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,json,shapely,time
t=time.time();s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ['HTTPS_PROXY'])
d=ds.dataset("overturemaps-us-west-2/release/2026-12-16.0/theme=divisions/type=division/",filesystem=s,format='parquet')
F=(pc.field('bbox','xmin')>=4.8)&(pc.field('bbox','xmin')<17.1)&(pc.field('bbox','ymin')>=43.3)&(pc.field('bbox','ymin')<48.6)
tb=d.to_table(columns={'st':pc.field('subtype'),'cl':pc.field('class'),'n':pc.field('names','primary'),'c':pc.field('country'),'pop':pc.field('population'),'g':pc.field('geometry')},filter=F)
o=[]
for r in tb.to_pylist():
    p=shapely.from_wkb(r['g']);o.append([round(p.x,5),round(p.y,5),r['n'],r['st'],r['cl'],r['c'],r['pop']])
json.dump(o,open('orte.json','w'),ensure_ascii=False)
