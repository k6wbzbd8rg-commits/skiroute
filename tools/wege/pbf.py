import struct,zlib,urllib.request,time
U='https://osm-pds.s3.amazonaws.com/planet-latest.osm.pbf';SIZE=96568245666;ET='"85ae38b363b91ee47134a4ac31a93e94-5756"'
def rng(a,b,tries=6):
    for k in range(tries):
        try:
            r=urllib.request.Request(U,headers={'Range':f'bytes={a}-{b-1}','If-Match':ET})
            d=urllib.request.urlopen(r,timeout=120).read()
            if len(d)==min(b,SIZE)-a:return d
        except Exception as e: err=e
        time.sleep(1+k*2)
    raise RuntimeError(f'range {a} {err}')
SIG=b'\x0a\x07OSMData'
def first(buf,base=0):
    i=buf.find(SIG)
    while i>=0:
        if i>=4:
            n=struct.unpack('>I',buf[i-4:i])[0]
            if 11<=n<64:return i-4
        i=buf.find(SIG,i+1)
    return -1
def vint(b,i):
    v=s=0
    while 1:
        c=b[i];i+=1;v|=(c&127)<<s;s+=7
        if c<128:return v,i
def fields(b):
    i=0
    while i<len(b):
        k,i=vint(b,i);w=k&7
        if w==0:v,i=vint(b,i)
        elif w==2:n,i=vint(b,i);v=b[i:i+n];i+=n
        elif w==1:v=b[i:i+8];i+=8
        else:v=b[i:i+4];i+=4
        yield k>>3,v
def blob(buf,i):
    n=struct.unpack('>I',buf[i:i+4])[0];h=dict(fields(buf[i+4:i+4+n]));return i+4+n,h[3]
def typ(raw):
    for k,v in fields(raw):
        if k==2:
            for f,_ in fields(v):
                return {1:'n',2:'n',3:'w',4:'r'}[f]
def at(off):
    d=rng(off,off+1<<0 if 0 else off+40_000_000 if off+40_000_000<SIZE else SIZE)
    i=first(d);j,n=blob(d,i);f=dict(fields(d[j:j+n]));return off+i,typ(zlib.decompress(f[3]) if 3 in f else f[1])
if __name__=='__main__':
    d=rng(0,100000);n=struct.unpack('>I',d[:4])[0];h=dict(fields(d[4:4+n]));open('head.bin','wb').write(d[:4+n+h[3]]);print('head',h)
    f=dict(fields(d[4+n:4+n+h[3]]));print(f.keys())
    for want,name in (('w','ways'),('r','rels')):
        lo,hi=0,SIZE-60_000_000;o='nwr'
        while hi-lo>150_000_000:
            m=(lo+hi)//2;p,t=at(m)
            if o.index(t)>=o.index(want):hi=m
            else:lo=m
        print(name,lo,hi,flush=True)
