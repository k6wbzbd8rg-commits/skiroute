# Höhenmodell der App (z10) als eine Int16-Datei: dem.bin, Kopf in dem.json
import glob,io,json,os,struct,numpy as np
APP=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
T={}
def leb(b,o):
    v=s=0
    while 1:
        c=b[o];o+=1;v|=(c&127)<<s;s+=7
        if c<128:return v,o
def rd(f):
    b=open(f,'rb').read();o=9;_,o=leb(b,o);nl,o=leb(b,o);o+=nl;n=struct.unpack_from('<I',b,o)[0];idx=json.loads(b[o+4:o+4+n]);base=o+4+n;r={}
    for k,(a,l) in idx.items():
        im=np.asarray(Image.open(io.BytesIO(b[base+a:base+a+l])).convert('RGB')).astype(np.int32)
        r[tuple(map(int,k.split('/')))]=(im[...,0]*256+im[...,1]-1000).astype(np.int16)
    return r
for r in ThreadPoolExecutor(4).map(rd,glob.glob(APP+'/tiles/dem_*.wasm')):T.update(r)
xs=[k[0] for k in T];ys=[k[1] for k in T];x0,y0=min(xs),min(ys);w,h=max(xs)-x0+1,max(ys)-y0+1
M=np.zeros((h*256,w*256),np.int16)
for (x,y),a in T.items():M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a
M.tofile('dem.bin');json.dump(dict(x0=x0,y0=y0,w=w*256,h=h*256),open('dem.json','w'));print(M.shape,M.max(),len(T))
