import json,pyarrow.parquet as pq,shapely,numpy as np,math
N={'hoellental':{36580016,437144064},'hupfleiten':{23939955,1448029532},'partnach':{25783496,437138233,718025478,718025477},'breitach':'Breitachklamm','leutasch':'Klammgeistweg','thun':'Sigmund Thun-Klamm','wolf':'Wolfsklamm','almbach':'Almbachklamm','rosengarten':'Rosengartenschlucht','tiefenbach':'Tiefenbachklammweg','gilfen':'Gilfenklamm','baerenschuetz':'Bärenschützklamm','aare':'Aareschlucht','rosenlaui':'Gletscherschlucht Rosenlaui','grindelwald':'Gletscherschlucht','liechtenstein':{361463872,1177100393,1177100395,1177100396,118135293},'silberkar':{385856420},'vintgar':{58719365}}
C={'breitach':(10.231,47.395),'leutasch':(11.245,47.428),'thun':(12.7375,47.258),'wolf':(11.7056,47.374),'almbach':(13.018,47.672),'rosengarten':(10.73,47.241),'tiefenbach':(11.877,47.492),'gilfen':(11.364,46.877),'baerenschuetz':(15.401,47.344),'aare':(8.2116,46.7177),'rosenlaui':(8.1575,46.677),'grindelwald':(8.0495,46.611)}
O={k:[] for k in N};wall={w:k for k,v in N.items() if isinstance(v,set) for w in v}
for i in range(4):
    for b in pq.ParquetFile(f'ov{i}.parquet').iter_batches(300000):
        nm=b.column('name').to_pylist();ww=b.column('w').to_pylist();g=b.column('g')
        for z,(n,w) in enumerate(zip(nm,ww)):
            k=next((wall[x] for x in w if x in wall),None)
            if not k and n:
                for q,v in N.items():
                    if isinstance(v,str) and v in n:
                        c=shapely.centroid(shapely.from_wkb(g[z].as_py()))
                        if abs(c.x-C[q][0])<.03 and abs(c.y-C[q][1])<.025:k=q
            if k:O[k].append((n,w,shapely.get_coordinates(shapely.from_wkb(g[z].as_py()))))
def enc(p):
    o=[];x=y=0
    for a,b in p:i,j=round(a*1e5),round(b*1e5);o+=[i-x,j-y];x,y=i,j
    return o
R={}
for k,l in O.items():
    R[k]=[]
    for n,w,c in l:
        if k=='hoellental':
            j=np.argmin(np.hypot((c[:,0]-11.0434)*.68,c[:,1]-47.4488));print('Abzweig',j,len(c),c[j]);c=c[j:] if c[0][1]>c[-1][1] else c[:j+1]
        m=math.radians(c[0][1]);kk=np.array([111320*math.cos(m),110540]);q=shapely.get_coordinates(shapely.simplify(shapely.linestrings(c*kk),8))/kk;R[k].append(enc(q))
    print(k,len(l),[round(shapely.length(shapely.linestrings(c))*93000) for _,_,c in l],l[0][2][0],l[-1][2][-1])
json.dump(R,open('klines.json','w'),separators=(',',':'));print(len(open('klines.json').read()))
