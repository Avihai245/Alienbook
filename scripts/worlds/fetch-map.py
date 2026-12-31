"""Downloads the open map data (Overture Maps) of the cities in Every World.
usage: python3 fetch-map.py  (writes to MAP_DIR, by default /tmp/map; needs pyarrow)"""
import sys,os,time,json,pickle
D=os.environ.get('MAP_DIR','/tmp/map'); os.makedirs(D,exist_ok=True)
from concurrent.futures import ThreadPoolExecutor
import pyarrow.fs as fs, pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
from urllib.parse import urlparse
px=urlparse(os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or '')
kw={}
if px.hostname: kw['proxy_options']=dict(scheme=px.scheme,host=px.hostname,port=px.port,**({'username':px.username,'password':px.password} if px.username else {}))
ca=os.path.expanduser('~/.ccr/ca-bundle.crt')
if os.path.exists(ca): fs.initialize_s3(fs.S3LogLevel.Fatal) if False else None; kw['tls_ca_file_path']=ca
def S():
    try: return fs.S3FileSystem(anonymous=True,region='us-west-2',**kw)
    except TypeError: k={a:b for a,b in kw.items() if a!='tls_ca_file_path'}; return fs.S3FileSystem(anonymous=True,region='us-west-2',**k)
F=S(); R='overturemaps-us-west-2/release/2026-12-16.0'
AREAS={'vegas':(-115.215,36.070,-115.105,36.190),'nyc':(-74.022,40.698,-73.940,40.802),'la':(-118.375,34.040,-118.220,34.125),'sf':(-122.520,37.755,-122.385,37.835)}
def index(t,ty):
    p=f'{D}/idx-{ty}.pkl'
    if os.path.exists(p): return pickle.load(open(p,'rb'))
    files=[x.path for x in F.get_file_info(fs.FileSelector(f'{R}/theme={t}/type={ty}'))]
    def one(f):
        m=pq.ParquetFile(F.open_input_file(f)).metadata; out=[]
        ci={m.schema.column(i).path:i for i in range(m.num_columns)}
        for g in range(m.num_row_groups):
            rg=m.row_group(g); s=lambda k:rg.column(ci['bbox.'+k]).statistics
            out.append((f,g,s('xmin').min,s('ymin').min,s('xmax').max,s('ymax').max))
        return out
    with ThreadPoolExecutor(24) as ex: r=[y for x in ex.map(one,files) for y in x]
    pickle.dump(r,open(p,'wb')); return r
def get(area,t,ty,cols):
    b=AREAS[area]; hit=[r for r in index(t,ty) if r[2]<=b[2] and r[4]>=b[0] and r[3]<=b[3] and r[5]>=b[1]]
    def rd(r):
        T=pq.ParquetFile(F.open_input_file(r[0]),pre_buffer=True).read_row_group(r[1],columns=cols+['bbox','geometry']); B=T['bbox'].combine_chunks()
        f=lambda k:pc.struct_field(B,k)
        return T.filter(pc.and_(pc.and_(pc.less_equal(f('xmin'),b[2]),pc.greater_equal(f('xmax'),b[0])),pc.and_(pc.less_equal(f('ymin'),b[3]),pc.greater_equal(f('ymax'),b[1]))))
    with ThreadPoolExecutor(8) as ex: P=list(ex.map(rd,hit))
    T=pa.concat_tables(P); pq.write_table(T,f'{D}/{area}-{ty}.parquet'); print(area,ty,len(hit),'groups',T.num_rows,flush=True)
if __name__=='__main__':
    t0=time.time(); ty=sys.argv[1]; th=sys.argv[2]; cols=sys.argv[3].split(',')
    try: index(th,ty); print('index',ty,round(time.time()-t0,1),flush=True)
    except Exception as e: print('ERR',str(e)[:400]); sys.exit(1)
    for a in sys.argv[4:]: get(a,th,ty,cols)
    print(round(time.time()-t0,1))
