"""Rohdaten aus Overture (OpenStreetMap) in den Arbeitsordner laden: ws, air, land, peaks (parquet) und orte.json. Version R vorher aktualisieren."""
import os,json,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq,shapely
R='overturemaps-us-west-2/release/2026-12-16.0'
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'))
f=pc.field;D=lambda th,ty:ds.dataset(f'{R}/theme={th}/type={ty}/',filesystem=s,format='parquet')
box=lambda a,b,c,d:(f('bbox','xmin')>=a)&(f('bbox','xmin')<c)&(f('bbox','ymin')>=b)&(f('bbox','ymin')<d)
ALL=box(4.8,43.3,22.7,49.7);C={'st':f('subtype'),'cl':f('class'),'n':f('names','primary'),'src':f('sources'),'g':f('geometry')}
pq.write_table(D('base','land_use').to_table(columns={**C,'tags':f('source_tags')},filter=ALL&(f('subtype')=='winter_sports')),'ws.parquet')
pq.write_table(D('base','infrastructure').to_table(columns={**C,'tags':f('source_tags')},filter=ALL&(f('subtype')=='aerialway')),'air.parquet')
pq.write_table(D('divisions','division_area').to_table(columns={'c':f('country'),'cl':f('class'),'g':f('geometry')},filter=(f('subtype')=='country')&f('country').isin(['FR','CH','AT','IT','DE','SI','SK','HU','LI','MC'])),'land.parquet')
pq.write_table(D('base','land').to_table(columns={'cl':f('class'),'n':f('names','primary'),'e':f('elevation'),'src':f('sources'),'g':f('geometry')},filter=box(16,45.7,22.7,49.7)&f('class').isin(['peak','volcano'])),'peaks.parquet')
o=[]
for r in D('divisions','division').to_table(columns={'st':f('subtype'),'cl':f('class'),'n':f('names','primary'),'c':f('country'),'pop':f('population'),'g':f('geometry')},filter=ALL).to_pylist():
    p=shapely.from_wkb(r['g']);o.append([round(p.x,5),round(p.y,5),r['n'],r['st'],r['cl'],r['c'],r['pop']])
json.dump(o,open('orte.json','w'),ensure_ascii=False)
