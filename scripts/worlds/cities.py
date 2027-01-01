"""Turns open map data (Overture Maps, OpenStreetMap contributors, AWS terrain tiles) into one small file for each city.
usage: python3 cities.py vegas|nyc|sf  (reads MAP_DIR, by default /tmp/map, filled by fetch-map.py; needs numpy, pyarrow, shapely)"""
import sys,math,json,gzip,struct,io,heapq,os,time,urllib.request
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
from shapely.geometry import box as sbox, Polygon, LineString, Point
from shapely.ops import unary_union
CITY=sys.argv[1]; T0=time.time(); D=os.environ.get('MAP_DIR','/tmp/map')+'/'
def log(*a): print(round(time.time()-T0,1),*a,flush=True)
C={
 'vegas':dict(o=(-115.17275,36.11500),b=(-115.2100,36.0725,-115.1250,36.1810),hills=False,
   clear=[(-115.17605,36.09555,95),(-115.16165,36.12085,88),(-115.15560,36.14740,60),(-115.17215,36.11265,42),(-115.16835,36.11755,75)]),
 'nyc':dict(o=(-73.98565,40.75795),b=(-74.0215,40.6985,-73.9420,40.8015),hills=False,clear=[(-73.98566,40.74844,62),(-73.97533,40.75162,40),(-74.01320,40.71300,48)]),
 'sf':dict(o=(-122.41940,37.78500),b=(-122.5150,37.7500,-122.3850,37.8350),hills=True,clear=[(-122.40278,37.79517,34),(-122.40583,37.80239,20)]),
}[CITY]
lo,la=C['o']; KX=111320*math.cos(math.radians(la)); KZ=110950.0
P=lambda g: shapely.transform(g,lambda a:np.column_stack([(a[:,0]-lo)*KX,-(a[:,1]-la)*KZ]))
b=C['b']; X0,X1=(b[0]-lo)*KX,(b[2]-lo)*KX; Z0,Z1=-(b[3]-la)*KZ,-(b[1]-la)*KZ
CELL=25; X0=math.floor(X0/250)*250; Z0=math.floor(Z0/250)*250; X1=math.ceil(X1/250)*250; Z1=math.ceil(Z1/250)*250
BOX=sbox(X0,Z0,X1,Z1); NX=int((X1-X0)/CELL); NZ=int((Z1-Z0)/CELL); log('box',X0,Z0,X1,Z1)
def load(t):
    T=pq.read_table(f'{D}{CITY}-{t}.parquet'); g=P(shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False))); cols={c:T[c].to_pylist() for c in T.column_names if c not in('geometry','bbox')}
    return g,cols
nm=lambda n:(n or {}).get('primary')

# ── water and land ──
gw,cw=load('water'); W=[]
for g,s,c in zip(gw,cw['subtype'],cw['class']):
    if g.geom_type not in('Polygon','MultiPolygon') or s in('human_made','wastewater') or c in('swimming_pool','fountain','wastewater'): continue
    g=shapely.make_valid(g).intersection(BOX)
    if g.area>250: W.append(g)
water=unary_union(W) if W else Polygon()
if CITY=='vegas': water=unary_union([g for g in W if g.area>1500])
water=water.simplify(1.2).buffer(0); log('water',round(water.area/1e6,2),'km2')
mask=np.zeros((NZ,NX),np.uint8); part=[]
if water.area:
    wp=list(water.geoms) if hasattr(water,'geoms') else [water]; cells=[sbox(X0+i*CELL,Z0+j*CELL,X0+(i+1)*CELL,Z0+(j+1)*CELL) for j in range(NZ) for i in range(NX)]; ca=np.array(cells); shapely.prepare(water)
    ins=shapely.contains(water,ca); hit=shapely.intersects(water,ca)
    for k in np.nonzero(hit)[0]:
        j,i=divmod(k,NX)
        if ins[k]: mask[j,i]=1; continue
        l=ca[k].difference(water); ps=[q for q in (l.geoms if hasattr(l,'geoms') else [l]) if q.geom_type=='Polygon' and q.area>1]
        if not ps: mask[j,i]=1; continue
        mask[j,i]=2; part+= [(k,q) for q in ps]
log('cells partial',len(part))

# ── height ──
def dem():
    from PIL import Image
    z=13; n=2**z; cache={}
    def px(lon,lat): return (lon+180)/360*n*256,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n*256
    def tile(x,y):
        if (x,y) not in cache: cache[(x,y)]=np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=30).read())).convert('RGB')).astype(float)
        return cache[(x,y)]
    H=np.zeros((NZ+1,NX+1))
    for j in range(NZ+1):
        lat=la-(Z0+j*CELL)/KZ
        for i in range(NX+1):
            u,v=px(lo+(X0+i*CELL)/KX,lat); u-=.5; v-=.5; a,c=int(u),int(v); f,g=u-a,v-c; s=0
            for dx,dy,w in((0,0,(1-f)*(1-g)),(1,0,f*(1-g)),(0,1,(1-f)*g),(1,1,f*g)):
                t=tile((a+dx)>>8,(c+dy)>>8)[(c+dy)&255,(a+dx)&255]; s+=w*(t[0]*256+t[1]+t[2]/256-32768)
            H[j,i]=s
    for _ in range(3): # smooth: the streets are drawn on this
        Q=np.pad(H,1,mode='edge'); H=(Q[1:-1,1:-1]*4+Q[:-2,1:-1]*2+Q[2:,1:-1]*2+Q[1:-1,:-2]*2+Q[1:-1,2:]*2+Q[:-2,:-2]+Q[:-2,2:]+Q[2:,:-2]+Q[2:,2:])/16
    return np.maximum(H,1.2)-1.2
H=dem() if C['hills'] else None
if H is not None: log('height',H.min(),H.max())
def hat(x,z):
    if H is None: return 0.0
    u=min(max((x-X0)/CELL,0),NX-.001); v=min(max((z-Z0)/CELL,0),NZ-.001); i,j=int(u),int(v); f,g=u-i,v-j
    a,b_,c,d=H[j,i],H[j+1,i],H[j+1,i+1],H[j,i+1]
    return a+(d-a)*f+(b_-a)*g if f+g<=1 else c+(b_-c)*(1-f)+(d-c)*(1-g)

# ── buildings ──
gb,cb=load('building'); clear=[(( x-lo)*KX,-(y-la)*KZ,r) for x,y,r in C['clear']]; B=[]
for g,h,fl,cl,rs in zip(gb,cb['height'],cb['num_floors'],cb['class'],cb['roof_shape']):
    if cl in('carport','roof','shed'): continue
    if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
    if g.geom_type!='Polygon': continue
    c=g.centroid
    if not(X0+5<c.x<X1-5 and Z0+5<c.y<Z1-5) or g.area<32: continue
    if any(math.hypot(c.x-x,c.y-z)<r for x,z,r in clear): continue
    h=h or (fl*3.4 if fl else 5+min(5,g.area/400)); g=Polygon(g.exterior); q=g.simplify(.7 if g.area<900 else 1.1)
    if q.geom_type!='Polygon' or q.area<25 or not q.is_valid: q=g.minimum_rotated_rectangle
    if q.geom_type!='Polygon': continue
    n=len(q.exterior.coords)-1
    while n>60: q=q.simplify(2.5 if n<120 else 5); m=len(q.exterior.coords)-1; n=m if m<n else 0
    if n<3: continue
    k={'house':1,'detached':1,'semidetached_house':1,'residential':2,'apartments':2,'terrace':2,'hotel':3,'industrial':4,'warehouse':4,'garage':4,'garages':4,'parking':5}.get(cl,0)
    if h<2.6: h=2.6
    B.append([shapely.geometry.polygon.orient(q,1),h,k])
log('buildings',len(B))

# ── streets ──
gs,cs=load('segment'); KEEP={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'unclassified':6,'living_street':6,'service':7}
con={}; raw=[]
for i,(g,cl,sub,sc) in enumerate(zip(gs,cs['class'],cs['subtype'],cs['subclass'])):
    if sub!='road' or cl not in KEEP or sc in('parking_aisle','driveway','sidewalk','crosswalk'): continue
    link=sc=='link'; fl=set(v for f in (cs['road_flags'][i] or []) if not f.get('between') or f['between'][1]-f['between'][0]>.5 for v in f['values'])
    if 'is_tunnel' in fl and cl!='service' and CITY!='sf': continue
    if 'is_tunnel' in fl and cl=='service': continue
    ow=0
    for a in cs['access_restrictions'][i] or []:
        w=a.get('when') or {}
        if a['access_type']=='denied' and w.get('heading') in('backward','forward') and not w.get('mode') and not w.get('vehicle') and not w.get('during'): ow=1 if w['heading']=='backward' else -1
    lv=0
    for l in cs['level_rules'][i] or []:
        q=l.get('between') or [0,1]
        if q[1]-q[0]>.5: lv=l['value'] or 0
    raw.append((g,KEEP[cl],link,ow,lv,nm(cs['names'][i]),'is_bridge' in fl,sorted((c['at'],c['connector_id']) for c in cs['connectors'][i] or [])))
log('raw roads',len(raw)); names=[]; ni={}
def name(n):
    n=(n or '').replace('South ','S ').replace('North ','N ').replace('West ','W ').replace('East ','E ')
    if n not in ni: ni[n]=len(names); names.append(n)
    return ni[n]
name(''); E=[]; use={}
for r in raw:
    for a,c in r[7]: use[c]=use.get(c,0)+1
npos={}
for g,cl,link,ow,lv,n,br,cn in raw:
    L=g.length
    if L<2: continue
    cuts=[(a,c) for a,c in cn if use[c]>1 or a in(0,1)]
    if not cuts or cuts[0][0]>1e-6: cuts=[(0,f'x{id(g)}a')]+cuts
    if cuts[-1][0]<1-1e-6: cuts.append((1,f'x{id(g)}b'))
    for (a,ca),(e,ce) in zip(cuts,cuts[1:]):
        if e-a<1e-7: continue
        s=shapely.ops.substring(g,a,e,normalized=True)
        if s.geom_type!='LineString' or s.length<.4: continue
        p=np.array(s.simplify(.35).coords)
        if ow<0: p=p[::-1]; ca,ce=ce,ca
        npos[ca]=tuple(p[0]); npos[ce]=tuple(p[-1]); E.append(dict(a=ca,b=ce,p=p,c=cl,link=link,ow=1 if ow else 0,lv=lv,n=name(n),br=br))
        if ow<0: ca,ce=ce,ca
inb=lambda p:X0<p[0]<X1 and Z0<p[1]<Z1
E=[e for e in E if inb(e['p'][0]) and inb(e['p'][-1])]
# join pieces of one street that nothing else meets
def key(e): return (e['c'],e['link'],e['ow'],e['lv'],e['n'],e['br'])
adj={}
for i,e in enumerate(E): adj.setdefault(e['a'],[]).append(i); adj.setdefault(e['b'],[]).append(i)
dead=set()
for v,l in list(adj.items()):
    if len(l)!=2 or l[0]==l[1]: continue
    i,j=l; e,f=E[i],E[j]
    if key(e)!=key(f) or i in dead or j in dead: continue
    if e['b']!=v and not e['ow']: e['p']=e['p'][::-1]; e['a'],e['b']=e['b'],e['a']
    if f['a']!=v and not f['ow']: f['p']=f['p'][::-1]; f['a'],f['b']=f['b'],f['a']
    if e['ow'] and e['b']!=v: e,f,i,j=f,e,j,i
    if e['b']!=v or f['a']!=v or f['b']==e['a']: continue
    e['p']=np.vstack([e['p'],f['p'][1:]]); e['b']=f['b']; dead.add(j); adj[f['b']]=[i if q==j else q for q in adj[f['b']]]; del adj[v]
E=[e for i,e in enumerate(E) if i not in dead]
# the largest connected set only, so that no car is stuck on an island
par={}
def find(x):
    while par.setdefault(x,x)!=x: par[x]=par[par[x]]; x=par[x]
    return x
for e in E: par[find(e['a'])]=find(e['b'])
cnt={}
for e in E: cnt[find(e['a'])]=cnt.get(find(e['a']),0)+len(e['p'])
big=max(cnt,key=cnt.get); E=[e for e in E if find(e['a'])==big]; log('edges',len(E),'names',len(names))
WID={0:(15,24),1:(13,21),2:(12.5,20),3:(10.5,15.5),4:(9.5,13),5:(8.4,10.4),6:(8,9.6),7:(5,5.6)}
polys=[q[0] for q in B]; tree=STRtree(polys); short=0
for e in E:
    w=6.5 if e['link'] else WID[e['c']][0 if e['ow'] else 1]; ls=LineString(e['p']); e['ls']=ls; near=ls.interpolate(.5,normalized=True)
    mid=shapely.ops.substring(ls,.12,.88,normalized=True)
    if e['lv']==0 and mid.length>0:
        q=tree.query(mid,predicate='dwithin',distance=w/2+1.2)
        if len(q):
            d=shapely.distance(mid,np.array(polys,dtype=object)[q]).min(); nw=max(4.4 if e['c']==7 else 6.4,2*(d-1.2))
            if nw<w: short+=1; w=nw
    e['w']=w
log('narrowed',short)
# nothing stands on a street
kill=set()
for e in E:
    if e['lv']!=0 or e['c']==7: continue
    for q in tree.query(e['ls'].buffer(1.6),predicate='intersects'):
        I=polys[q].intersection(e['ls'])
        if I.length>1.5: kill.add(int(q))
arr=[B[i] for i in kill]; log('on streets',len(kill))
for i in kill: # cut the street out of the building, keep what is left
    cut=polys[i]
    for e in [E[k] for k in STRtree([x['ls'] for x in E]).query(cut,predicate='intersects')] if len(kill)<4000 else []:
        if e['lv']==0 and e['c']!=7: cut=cut.difference(e['ls'].buffer(e['w']/2+1.4,cap_style='flat'))
    ps=[p for p in (cut.geoms if hasattr(cut,'geoms') else [cut]) if p.geom_type=='Polygon' and p.area>60]
    for p in ps:
        p=Polygon(p.exterior).simplify(1)
        if p.geom_type=='Polygon' and p.is_valid and 3<=len(p.exterior.coords)-1<=60: B.append([shapely.geometry.polygon.orient(p,1),B[i][1],B[i][2]])
B=[x for i,x in enumerate(B) if i not in kill]
# how high each point of a street is: flat ground, or over a bridge and its ramps
for e in E: # points close enough together to climb
    if e['lv']>0 or e['br'] or C['hills'] or e['c']<=1: 
        n=max(1,int(e['ls'].length/18)); ds=sorted(set([e['ls'].project(Point(*p)) for p in e['p']])|set(np.linspace(0,e['ls'].length,n+1))); 
        out=[ds[0]]
        for d in ds[1:]:
            if d-out[-1]>.6: out.append(d)
        if e['ls'].length-out[-1]>1e-6: out[-1]=e['ls'].length if len(out)>1 else out[-1]
        if len(out)==1: out.append(e['ls'].length)
        e['p']=np.array([e['ls'].interpolate(d).coords[0] for d in out])
pid={}; pos=[]; G=[]
def pt(k,p):
    if k not in pid: pid[k]=len(pos); pos.append(p); G.append([])
    return pid[k]
for i,e in enumerate(E):
    e['i']=[pt(e['a'] if j==0 else e['b'] if j==len(e['p'])-1 else (i,j),tuple(p)) for j,p in enumerate(e['p'])]
    for u,v in zip(e['i'],e['i'][1:]): d=math.dist(pos[u],pos[v]); G[u].append((v,d)); G[v].append((u,d))
N=len(pos); ground=np.array([hat(*p) for p in pos]); lift=np.zeros(N); pq_=[]
isbr=np.zeros(N,bool)
for e in E:
    if e['lv']>0:
        for j,u in enumerate(e['i']):
            if 0<j<len(e['i'])-1 or len(e['i'])<3: lift[u]=max(lift[u],6.4*min(e['lv'],3))
for u in range(N):
    if lift[u]>0: heapq.heappush(pq_,(-lift[u],u))
while pq_:
    l,u=heapq.heappop(pq_)
    if -l<lift[u]-1e-9: continue
    for v,d in G[u]:
        q=lift[u]-.07*d
        if q>lift[v]+1e-6: lift[v]=q; heapq.heappush(pq_,(-q,v))
Y=ground+lift
# long bridges over water: a curve from shore to shore
shapely.prepare(water); wet=shapely.contains_xy(water,np.array([p[0] for p in pos]),np.array([p[1] for p in pos])) if water.area else np.zeros(N,bool)
wet2=wet.copy()
seen=np.zeros(N,bool); over=0
for s in np.nonzero(wet)[0]:
    if seen[s]: continue
    comp=[];st=[s];seen[s]=True
    while st:
        u=st.pop(); comp.append(u)
        for v,_ in G[u]:
            if wet[v] and not seen[v]: seen[v]=True; st.append(v)
    q=np.array([pos[u] for u in comp]); ext=math.hypot(*(q.max(0)-q.min(0)))
    if ext<40: continue
    # ends reach inland so the climb starts on shore
    cs_=set(comp); fr=[(0,u) for u in comp]; dist={u:0 for u in comp}; heapq.heapify(fr); run=min(420,ext*.35)
    while fr:
        d,u=heapq.heappop(fr)
        if d>dist[u]: continue
        for v,l in G[u]:
            if d+l<run and d+l<dist.get(v,1e9): dist[v]=d+l; heapq.heappush(fr,(d+l,v))
    ids=list(dist); ix={u:i for i,u in enumerate(ids)}; h=np.array([Y[u] for u in ids]); Lt=ext+2*run; c=.115/Lt; over+=1
    fixed=np.array([any(v not in ix for v,_ in G[u]) or len(G[u])<2 for u in ids])
    # only main roads climb; anything else on shore keeps its height
    for _ in range(4000):
        o=h.copy()
        for k,u in enumerate(ids):
            if fixed[k]: continue
            sw=sum(1/max(l,.5) for _,l in G[u]); m=sum(h[ix[v]]/max(l,.5) for v,l in G[u])/sw; h[k]=h[k]+1.6*(m+c*sum(l for _,l in G[u])/2/sw-h[k])
        if np.abs(h-o).max()<2e-3: break
    for k,u in enumerate(ids): Y[u]=max(Y[u],h[k])
log('bridges',over,'top',round(float((Y-ground).max()),1))
raise_=np.clip(Y-ground,0,250)
# ── parks and other ground ──
gl,cl_=load('land_use'); gn,cn=load('land'); AR=[]
def area(g,k,mn):
    g=shapely.make_valid(g).intersection(BOX)
    if g.is_empty or g.area<mn: return
    g=g.simplify(1.2 if g.area<2e4 else 2.5).buffer(0)
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.geom_type=='Polygon' and q.area>=mn and len(q.exterior.coords)<4000: AR.append((k,q))
for g,s,c in zip(gl,cl_['subtype'],cl_['class']):
    if g.geom_type not in('Polygon','MultiPolygon'): continue
    if s in('park','cemetery') or c in('park','golf_course','cemetery','nature_reserve'): area(g,0,400)
    elif c in('grass','garden','village_green','meadow','flowerbed'): area(g,0,260)
    elif c in('pitch','playground'): area(g,1,500)
    elif s=='pedestrian' or c in('pedestrian','plaza'): area(g,2,300)
    elif c in('fairway','green'): area(g,3,200)
    elif c in('runway','taxiway','apron','helipad') : area(g,5,300)
for g,s,c in zip(gn,cn['subtype'],cn['class']):
    if g.geom_type not in('Polygon','MultiPolygon'): continue
    if c in('beach','sand'): area(g,4,250)
    elif s=='forest' or c in('wood','forest','scrub'): area(g,6,400)
log('areas',len(AR))
trees=[(p.x,p.y) for p,c in zip(gn,cn['class']) if c in('tree',) and p.geom_type=='Point' and X0<p.x<X1 and Z0<p.y<Z1]
rs=np.random.default_rng(5); tb=STRtree([x[0] for x in B]); tr=STRtree([e['ls'] for e in E])
for k,q in AR:
    if k in(0,6): # parks have trees even where nobody has mapped them
        m=int(min(900,q.area/(420 if k==0 else 160))); x0,z0,x1,z1=q.bounds; xs=rs.uniform(x0,x1,m*2); zs=rs.uniform(z0,z1,m*2); ok=shapely.contains_xy(q,xs,zs); trees+=[(a,c) for a,c in zip(xs[ok][:m],zs[ok][:m])]
tp=shapely.points(np.array(trees)) if trees else np.array([]); bad=set()
if len(tp):
    a,_=tb.query(tp,predicate='dwithin',distance=1.5); bad|=set(a.tolist()); a,j=tr.query(tp,predicate='dwithin',distance=13)
    for u,v in zip(a,j):
        if tp[u].distance(E[v]['ls'])<E[v]['w']/2+.8: bad.add(int(u))
    if water.area: bad|=set(np.nonzero(shapely.contains(water,tp))[0].tolist())
trees=[t for i,t in enumerate(trees) if i not in bad]; log('trees',len(trees))
# ── write ──
o=io.BytesIO(); head={'city':CITY,'x0':X0,'z0':Z0,'nx':NX,'nz':NZ,'cell':CELL,'names':names,'at':{}}
def put(k,a): a=np.ascontiguousarray(a); pad=(-o.tell())%4; o.write(b'\0'*pad); head['at'][k]=[o.tell(),a.size,a.dtype.str[1:]]; o.write(a.tobytes())
dm=lambda v:np.round(np.asarray(v)*10).astype(np.int32)
B.sort(key=lambda q:(int((q[0].centroid.y-Z0)//250),int((q[0].centroid.x-X0)//250)))
bx=[];bn=[];bh=[];bk=[];bp=[]
for q,h,k in B:
    c=q.centroid; p=dm(np.array(q.exterior.coords)[:-1]); cc=dm([c.x,c.y]); bx.append(cc); bn.append(len(p)); bh.append(min(65535,round(h*10))); bk.append(k); bp.append(np.diff(np.vstack([cc,p]),axis=0))
put('bc',np.array(bx,np.int32)); put('bh',np.array(bh,np.uint16)); put('bp',np.vstack(bp).astype(np.int16)); put('bn',np.array(bn,np.uint8)); put('bk',np.array(bk,np.uint8))
nodes=sorted(set([e['i'][0] for e in E]+[e['i'][-1] for e in E])); nid={u:i for i,u in enumerate(nodes)}
put('no',dm([pos[u] for u in nodes])); put('ea',np.array([[nid[e['i'][0]],nid[e['i'][-1]]] for e in E],np.uint32))
put('en',np.array([len(e['i']) for e in E],np.uint16)); put('ew',np.array([round(e['w']*10) for e in E],np.uint16)); put('el',np.array([e['n'] for e in E],np.uint16))
put('ec',np.array([e['c']|(8 if e['link'] else 0)|(16 if e['ow'] else 0)|(32 if e['lv']>0 else 0) for e in E],np.uint8))
ep=[];ey=[]
for e in E: p=dm([pos[u] for u in e['i']]); ep.append(np.diff(np.vstack([p[:1],p]),axis=0)); ey+=[raise_[u] for u in e['i']]
assert max(np.abs(q).max() for q in ep)<32767; put('ep',np.vstack(ep).astype(np.int16)); put('ey',np.array(np.round(np.array(ey)*100),np.uint16))
def rings(l): 
    n=[];r=[];p=[]
    for q in l:
        R=[q.exterior]+[i for i in q.interiors if Polygon(i).area>30]; n.append(len(R))
        for i in R: c=dm(np.array(i.coords)[:-1]); r.append(len(c)); p.append(c)
    return np.array(n,np.uint16),np.array(r,np.uint16),(np.vstack(p) if p else np.zeros((0,2),np.int32))
n,r,p=rings([q for _,q in AR]); put('ak',np.array([k for k,_ in AR],np.uint8)); put('an',n); put('ar',r); put('ap',p.astype(np.int32))
n,r,p=rings([q for _,q in part]); put('pc',np.array([k for k,_ in part],np.uint32)); put('pn',n); put('pr',r); put('pp',p.astype(np.int32)); put('mask',mask.ravel())
put('tr',dm(trees) if trees else np.zeros((0,2),np.int32))
if H is not None: put('h',np.round(H.ravel()*10).astype(np.int16))
hj=json.dumps(head,separators=(',',':')).encode(); hj+=b' '*((-len(hj))%4); body=struct.pack('<I',len(hj))+hj+b'\0'*0
raw_=body+o.getvalue(); z=gzip.compress(raw_,9); open(f'{D}out/{CITY}.bin','wb').write(z); log('raw',len(raw_),'gz',len(z),'B',len(B),'E',len(E),'nodes',len(nodes))
