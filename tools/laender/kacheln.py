# Höhenkacheln (AWS Terrain Tiles) lesen, Hangneigung rechnen, Kachelpakete der App lesen und schreiben
import os,io,urllib.request,numpy as np,math,json,struct
from PIL import Image
C=os.path.join(os.getcwd(),'terr') # Zwischenspeicher im Arbeitsordner;os.makedirs(C,exist_ok=True)
def terr(z,x,y):
    f=f'{C}/{z}_{x}_{y}.png'
    if not os.path.exists(f):
        for k in range(5):
            try:
                b=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=40).read();break
            except Exception as e:
                if k==4:raise
        open(f,'wb').write(b)
    a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def pad(z,x,y):
    M=np.block([[terr(z,x+i,y+j) for i in(-1,0,1)] for j in(-1,0,1)]);return M[254:514,254:514]
def slope(z,x,y):
    M=pad(z,x,y);lat=math.atan(math.sinh(math.pi*(1-2*(y+.5)/2**z)));r=40075016.7*math.cos(lat)/2**z/256
    gy,gx=np.gradient(M,r);return np.degrees(np.arctan(np.hypot(gx,gy)))[2:258,2:258]
def readpack(f):
    b=open(f,'rb').read();o=9
    def leb(o):
        v=s=0
        while 1:
            c=b[o];o+=1;v|=(c&127)<<s;s+=7
            if c<128:return v,o
    _,o=leb(o);n,o=leb(o);nm=b[o:o+n];o+=n;n=struct.unpack_from('<I',b,o)[0];idx=json.loads(b[o+4:o+4+n]);base=o+4+n
    return nm,{k:b[base+a:base+a+l] for k,(a,l) in idx.items()}
def leb(v):
    o=b''
    while 1:
        c=v&127;v>>=7
        if v:o+=bytes([c|128])
        else:return o+bytes([c])
def writepack(f,d):
    idx={};data=b''
    for k,v in d.items():idx[k]=[len(data),len(v)];data+=v
    j=json.dumps(idx,separators=(',',':')).encode();body=leb(1)+b'p'+struct.pack('<I',len(j))+j+data
    open(f,'wb').write(b'\0asm\1\0\0\0\0'+leb(len(body))+body)
