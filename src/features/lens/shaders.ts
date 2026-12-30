// WebGL2 shaders of the lens camera. Screen coordinates `s` run 0–1 with y down; face coordinates are centimetres on the
// canonical head (x right, y up, the eyes at y ≈ 2.6), so a pattern stays glued to the face as it moves.

export const QUAD_VS = `#version 300 es
in vec2 p; out vec2 s;
void main(){ s=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;

/** Baked once: cells for the scales (r height, g distance to the edge, b a random value per cell) and soft noise (a). */
export const BAKE_FS = `#version 300 es
precision highp float; in vec2 s; out vec4 o;
const float N=16.;
vec2 h2(vec2 p){ p=mod(p,N); p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
float h1(vec2 p,float n){ p=mod(p,n); return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
float vn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i,n),h1(i+vec2(1,0),n),f.x),mix(h1(i+vec2(0,1),n),h1(i+vec2(1,1),n),f.x),f.y); }
void main(){
  vec2 u=s*N,i=floor(u),f=fract(u); float a=9.,b=9.; vec2 id=vec2(0),ra=vec2(0);
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 g=vec2(x,y),r=g+.18+.64*h2(i+g)-f; r.x+=.5*mod(i.y+g.y,2.)-.25; float d=dot(r,r); if(d<a){b=a;a=d;id=i+g;ra=r;}else if(d<b)b=d; }
  a=sqrt(a);b=sqrt(b); float e=clamp((b-a)*1.4,0.,1.);
  float hgt=smoothstep(0.,.32,e)*(1.-.45*a*a)+.12*ra.y;
  float n=0.,am=.5,fr=4.; for(int k=0;k<5;k++){ n+=am*vn(s*fr,fr); fr*=2.; am*=.5; }
  o=vec4(clamp(hgt,0.,1.),e,h2(id+3.).x,n);
}`;

const COMMON = `
uniform sampler2D uCam,uMask,uTex; uniform vec2 uRes,uCover; uniform float uMirror,uT,uLod,uFace,uWipe;
uniform vec2 uO,uEx,uEy;            // face basis in pixels: origin (between the eyes) and one centimetre along x and y
uniform vec2 uCheekL,uCheekR;       // camera coordinates of both cheeks: this person's own skin colour, in this light
vec2 cuv(vec2 s){ vec2 u=(s-.5)*uCover+.5; if(uMirror>.5)u.x=1.-u.x; return u; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec2 toFace(vec2 px){ vec2 d=px-uO; return vec2(dot(d,uEx)/dot(uEx,uEx),dot(d,uEy)/dot(uEy,uEy)+2.66); }
vec3 skinRef(){ return .5*(textureLod(uCam,uCheekL,uLod+1.).rgb+textureLod(uCam,uCheekR,uLod+1.).rgb)+.02; }
`;

const PAINT = `
uniform vec3 uDark,uMid,uLight,uGlow,uIrisC; uniform float uScales,uGloss,uDetail,uMarks,uCoverA,uEyes,uThird; uniform vec2 uOpenEye; uniform float uFlare,uShut;
float wiped(float y){ return smoothstep(uWipe-.5,uWipe+.5,y); }   // the change runs down the face
float almond(vec2 c,float open,out vec2 q){ float sd=c.x<0.?-1.:1.; q=vec2(abs(c.x)-3.55,c.y-2.5); float a=.3; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; float w=2.75,k=q.x/w; float hh=1.75*max(open,.03)*(1.-k*k)*(1.+.25*k); q.x*=sd; return abs(k)<1.?1.-abs(q.y)/max(hh,.001):-1.; }
vec4 paint(vec3 c,vec3 N,vec2 s,float body){
  vec2 uv=cuv(s); vec3 cam=texture(uCam,uv).rgb,low=textureLod(uCam,uv,uLod).rgb,ref=skinRef(); float rl=lum(ref);
  vec2 q=body>.5?c.xy:vec2(atan(c.x,c.z+2.5)*9.6,c.y); float ax=abs(c.x);
  float nz=texture(uTex,q*.035).a, nz2=texture(uTex,q*.11).a;
  // scales: large on forehead, cheeks and neck, small around the eyes and the mouth
  float fine=max(smoothstep(4.6,2.2,length(vec2(ax-3.2,c.y-2.6))),smoothstep(4.2,2.,length(vec2(c.x*.8,c.y+4.2))));
  fine=body>.5?(c.y<-4.?.55:0.):fine;
  vec2 qa=q*.155,qb=q*.25; vec4 ta=texture(uTex,qa),tb=texture(uTex,qb),t=mix(ta,tb,fine);
  float ee=1./256.; vec2 g=mix(vec2(texture(uTex,qa+vec2(ee,0)).r-ta.r,texture(uTex,qa+vec2(0,ee)).r-ta.r),vec2(texture(uTex,qb+vec2(ee,0)).r-tb.r,texture(uTex,qb+vec2(0,ee)).r-tb.r),fine);
  vec3 n=normalize(N+vec3(-g*uScales*1.9,0.)+vec3((nz2-.5)*.25*(1.-uScales)));
  vec3 L=normalize(vec3(-.45,.55,.75)); float df=max(dot(n,L),0.),sp=pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),mix(14.,46.,uGloss))*uGloss;
  // colour: dark on the crown and the sides, light on the middle of the face
  float m=clamp(.5+(nz-.45)*mix(.55,1.5,uScales)+(t.b-.5)*.42*uScales+.16*smoothstep(5.,0.,ax)*smoothstep(6.,-6.,c.y)-.03*(ax-4.),0.,1.);
  vec3 al=m<.5?mix(uDark,uMid,m*2.):mix(uMid,uLight,m*2.-1.);
  float st=smoothstep(.35,.95,sin(ax*1.35-c.y*1.1+nz*5.))*smoothstep(3.4,6.5,c.y+ax*.25); al=mix(al,uDark*1.6,st*.65*max(uScales,.25));
  al*=mix(1.,mix(.5,1.,smoothstep(0.,.26,t.g)),uScales); al*=mix(1.,.72+.5*t.r,uScales*.7);
  if(uScales>.5){ float w=texture(uTex,q*.022+.37).a; al=mix(al,vec3(lum(al))*vec3(1.05,.95,.72),.42); al=mix(al,vec3(.50,.36,.17)*(.5+lum(al)*1.4),smoothstep(.42,.62,w)*.55); }
  float shade=pow(clamp(lum(low)/rl,.16,1.7),.85), det=(lum(cam)-lum(low))/rl;
  vec3 col=al*shade*(.62+.62*df)*(1.+det*1.7*uDetail)+sp*shade*mix(vec3(1),uLight+.3,.5)*.42;
  col+=uGlow*.05*pow(1.-clamp(n.z,0.,1.),2.)*uScales;
  // people keep a little of their own colour, so it reads as them
  col=mix(col,cam*(.35+al*1.5),.18*uDetail*step(.01,uCoverA));
  float a=uCoverA*wiped(c.y); vec3 outc=mix(cam,col,a);
  // glowing markings
  if(uMarks>.5&&uMarks<1.5&&body<.5){
    float k=0.; float u=(ax-1.9)/.72,i=clamp(floor(u+.5),0.,6.); vec2 ce=vec2(1.9+i*.72,.15+.055*(i-1.)*(i-1.)); k+=smoothstep(.2-.014*i,.08,length(vec2(ax,c.y)-ce)); k+=.35*smoothstep(.6,.0,length(vec2(ax,c.y)-ce));
    float j=clamp(floor((c.y-4.4)/.62+.5),0.,5.); vec2 cf=vec2(0.,4.4+j*.62); k+=smoothstep(.22-.02*j,.09,length(vec2(ax,c.y)-cf))+.3*smoothstep(.6,.0,length(vec2(ax,c.y)-cf));
    float w=clamp(floor((ax-1.1)/.7+.5),0.,6.); vec2 cb=vec2(1.1+w*.7,5.1+.36*w-.028*w*w*w*.6); k+=smoothstep(.15,.05,length(vec2(ax,c.y)-cb))+.25*smoothstep(.5,.0,length(vec2(ax,c.y)-cb));
    outc+=uGlow*k*(.62+.18*sin(uT*2.2-ax)+.9*uFlare)*wiped(c.y);
  } else if(uMarks>1.5&&body<.5){                       // star freckles
    vec2 gq=vec2(c.x*1.15,c.y*1.15),gi=floor(gq),gf=fract(gq); float r=fract(sin(dot(gi,vec2(12.9,78.2)))*43758.5); vec2 pt=.5+.32*vec2(sin(r*40.),cos(r*61.));
    float band=smoothstep(3.6,1.2,abs(c.y-.2+.04*ax*ax))*smoothstep(7.,4.5,ax); float d=length(gf-pt),tw=.55+.45*sin(uT*(1.5+r*3.)+r*30.); vec2 cr=abs(gf-pt);
    float star=smoothstep(.12,.02,d)+.55*smoothstep(.34,.0,d)*.5+.8*smoothstep(.022,.0,min(cr.x,cr.y))*smoothstep(.3,.0,d);
    outc+=mix(uGlow,vec3(1.,.75,.95),r)*star*band*tw*step(.42,r)*(1.+uFlare)*wiped(c.y);
  }
  if(uEyes>1.5&&uEyes<2.5&&body<.5){                    // large black almonds
    vec2 e; float op=c.x<0.?uOpenEye.x:uOpenEye.y,d=almond(c.xy,op,e); float in_=smoothstep(0.,.07,d)*wiped(c.y);
    outc*=1.-.45*smoothstep(-.6,.0,d)*wiped(c.y)*(1.-in_);
    vec3 blk=uIrisC*(.5+.9*smoothstep(1.,-1.2,e.y)); blk+=vec3(.85,.92,1.)*smoothstep(.42,.16,length((e-vec2(-.7,.62*op))*vec2(1.,1.25)))*.95; blk+=uGlow*.16*smoothstep(-.1,-1.1,e.y)*smoothstep(2.4,.3,abs(e.x)); blk+=.08*smoothstep(.0,1.,textureLod(uCam,vec2(1.-uv.x,uv.y),5.).rgb);
    outc=mix(outc,blk,in_);
  }
  if(uThird>.5&&body<.5){                               // the third eye, on the forehead
    vec2 e=vec2(c.x,c.y-6.); float k=e.x/1.75,hh=1.02*max(uShut,.02)*(1.-k*k); float d=abs(k)<1.?1.-abs(e.y)/max(hh,.001):-1.; float in_=smoothstep(0.,.12,d)*smoothstep(.05,.2,uShut);
    outc*=1.-.5*smoothstep(-1.2,0.,d)*(1.-in_)*uShut; float r=length(e-vec2(.12*sin(uT*1.3),0.))/.86; float an=atan(e.y,e.x);
    vec3 ey=vec3(.95,.92,1.)*(.75+.25*d); vec3 ir=mix(uIrisC*1.3,uIrisC*.3,smoothstep(.45,1.,r))*(.75+.35*sin(an*22.)*sin(an*9.+2.)); ey=mix(ir,ey,smoothstep(.96,1.04,r)); ey*=smoothstep(.34,.42,r); ey+=smoothstep(.2,.08,length(e-vec2(-.24,.26)));
    outc=mix(outc,ey,in_); outc+=uGlow*.5*uShut*smoothstep(2.6,.6,length(e*vec2(.7,1.)))*(1.-in_);
  }
  return vec4(outc,1.);
}`;

/** The whole frame: the camera, with the neck, ears and hands repainted where they have the colour of this person's face. */
export const BODY_FS = `#version 300 es
precision highp float; in vec2 s; out vec4 o; ${COMMON}${PAINT}
void main(){
  vec2 uv=cuv(s); vec3 cam=texture(uCam,uv).rgb; float person=texture(uMask,uv).r; o=vec4(cam,person);
  if(uFace<.5||uCoverA<.01)return;
  vec3 ref=skinRef(),sm=textureLod(uCam,uv,max(uLod-2.,0.)).rgb; float l=lum(sm)+.02,rl=lum(ref);
  vec2 c=toFace(s*uRes); float ax=abs(c.x);
  // The neck is under the chin, often in shadow: there almost any skin tone counts. Next to the face only the ears do, never the hair.
  float neck=smoothstep(-5.,-8.,c.y)*smoothstep(8.5,6.,ax+max(0.,c.y+9.)*.4)*smoothstep(-24.,-17.,c.y), low_=smoothstep(-12.,-16.,c.y), ear=smoothstep(4.2,2.5,c.y)*smoothstep(-4.5,-2.5,c.y)*smoothstep(10.5,9.,ax);
  float brow=smoothstep(4.,6.,c.y)*smoothstep(13.,10.5,c.y)*smoothstep(9.,7.5,ax)*smoothstep(mix(.10,.45,smoothstep(7.,11.,c.y)),mix(.26,.72,smoothstep(7.,11.,c.y)),l/rl);
  float d=length(sm.rb/l-ref.rb/rl),warm=((sm.r-sm.b)/l)/max((ref.r-ref.b)/rl,.08); float m=smoothstep(.3,.62,warm)*smoothstep(mix(.40,.95,max(neck,low_*.45)),mix(.16,.5,max(neck,low_*.45)),d)*smoothstep(mix(.2,.05,neck),mix(.42,.14,neck),l/rl)*smoothstep(.4,.75,person)*max(max(neck,brow),max(low_,ear));
  if(m<.01)return; vec3 N=normalize(vec3(clamp(c.x/12.,-.7,.7),.15,1.)); o.rgb=mix(cam,paint(vec3(c,0.),N,s,1.).rgb,m);
}`;

export const MESH_VS = `#version 300 es
in vec3 p; in vec3 n; in vec3 c; in float a; out vec2 s; out vec3 vn,vc; out float va; uniform vec2 uRes;
void main(){ s=p.xy/uRes; vn=n; vc=c; va=a; gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,clamp(p.z/uRes.x,-.9,.9),1.); }`;
export const MESH_FS = `#version 300 es
precision highp float; in vec2 s; in vec3 vn,vc; in float va; out vec4 o; ${COMMON}${PAINT}
void main(){ o=paint(vc,normalize(vn),s,0.); o.a=smoothstep(0.,.75,va); }`;

/** Inside the eyelids: slit pupils or a lit iris, with the person's own reflections kept. */
export const EYE_FS = `#version 300 es
precision highp float; in vec2 s; in vec3 vn,vc; in float va; out vec4 o; ${COMMON}${PAINT}
uniform vec3 uIrisL,uIrisR;
void main(){
  if(uEyes>1.5&&uEyes<2.5){ o=paint(vc,normalize(vn),s,0.); return; }
  vec3 cam=texture(uCam,cuv(s)).rgb; o=vec4(cam,1.); if(uEyes<.5)return;
  vec3 I=vc.x<0.?uIrisL:uIrisR; vec2 d=s*uRes-I.xy; vec2 e=vec2(dot(d,normalize(uEx)),dot(d,normalize(uEy)))/I.z; float r=length(e),an=atan(e.y,e.x);
  vec2 le=vec2(abs(vc.x)-3.17,vc.y-2.62)/vec2(1.36,.40); float ed=length(le);   // 1 at the eyelids
  float hi=smoothstep(.75,.97,lum(cam)); vec3 k; float lid=mix(.42,1.,smoothstep(1.05,.45,ed))*mix(.62,1.,smoothstep(1.1,-.1,e.y)); float a;
  if(uEyes<1.5){ float R=r/1.18; float fib=texture(uTex,vec2(an*.32,R*.22)).a; vec3 ir=mix(uIrisC*1.35,uIrisC*vec3(.75,.38,.2),smoothstep(.25,1.,R))*(.35+1.05*fib)*.82;
    float slit=smoothstep(.0,.1,abs(e.x)-.2*sqrt(max(0.,1.-e.y*e.y/1.35))); k=ir*slit; k*=1.-.85*smoothstep(.82,1.,R); vec3 sc=mix(uMid,uIrisC,.4)*.32; k=mix(k,sc,smoothstep(.97,1.06,R)); k*=lid; k+=.7*smoothstep(.2,.1,length(e-vec2(-.35,.42))); a=1.; }
  else { float fib=texture(uTex,vec2(an*.32,r*.2)).a; k=uIrisC*(1.05-.5*r)*(.4+1.05*fib); k*=smoothstep(.24,.36,r); k*=1.-.6*smoothstep(.8,1.02,r); k+=uGlow*(.18+.5*uFlare)*smoothstep(1.,.3,r); k*=lid; k=mix(k,mix(cam,uGlow*.8+.1,.10),smoothstep(.94,1.08,r)); k+=.8*smoothstep(.18,.08,length(e-vec2(-.33,.4))); a=1.; }
  o.rgb=mix(cam,max(k,hi*.8),a*wiped(vc.y));
}`;

/** Last pass: bends the bone structure, sets the scene, adds light and the drawn layer. */
export const FINAL_FS = `#version 300 es
precision highp float; in vec2 s; out vec4 o; ${COMMON}
uniform sampler2D uA,uSky,uInk; uniform float uScene,uCrown,uJaw,uEyeSize,uOpen,uTongue,uThird,uShut,uTint,uFlash,uFlare,uSkyR; uniform vec3 uGlow;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec4 A(vec2 p,float l){ return textureLod(uA,vec2(p.x,1.-p.y),l); }
vec2 px(vec2 c){ return uO+uEx*c.x+uEy*(c.y-2.66); }
vec2 bend(vec2 p){
  if(uFace<.5)return p; vec2 c=toFace(p*uRes); float d;
  if(uCrown>0.){ vec2 v=(c-vec2(0.,8.5))/vec2(15.,13.); d=dot(v,v); if(d<1.){ float k=(1.-d)*(1.-d); c.x*=1.-.62*uCrown*k; c.y=2.+(c.y-2.)*(1.-.5*uCrown*k*step(2.,c.y)); } }
  if(uJaw!=0.){ vec2 v=(c-vec2(0.,-6.5))/vec2(11.,7.5); d=dot(v,v); if(d<1.){ float k=(1.-d)*(1.-d); c.x*=1.+1.05*uJaw*k; } }
  if(uEyeSize>0.){ vec2 e=vec2(c.x<0.?-3.2:3.2,2.6),v=(c-e)/3.1; d=dot(v,v); if(d<1.){ float k=(1.-d)*(1.-d); c=e+(c-e)*(1.-1.35*uEyeSize*k); } }
  return px(c)/uRes;
}
float stars(vec2 p,float n){ vec2 g=p*n,i=floor(g),f=fract(g)-.5; float r=h(i); vec2 o2=.6*(vec2(h(i+3.1),h(i+7.7))-.5); float d=length(f-o2); return step(.86,r)*smoothstep(.16*r,.0,d)*(.5+.5*sin(uT*(1.+4.*h(i+1.7))+r*50.)); }
vec3 sky(vec2 p,float z){ vec2 q=(p-.5)*z+.5; q.x=(q.x-.5)*(uRes.x/uRes.y)*uSkyR+.5+.05*sin(uT*.05); q.y+=.012*sin(uT*.07); return texture(uSky,q).rgb; }
void main(){
  vec2 p=bend(s); vec4 a=A(p,0.); vec3 c=a.rgb; float m=a.a; vec2 f=toFace(s*uRes),ar=vec2(uRes.x/uRes.y,1.);
  // forked tongue
  if(uTongue>.5&&uFace>.5&&uOpen>.06){
    vec2 q=toFace(p*uRes)-vec2(0.,-4.3); float flick=.82+.18*sin(uT*17.),len=uOpen*8.5*flick,y=-q.y/max(len,.01); float bendx=.45*sin(uT*7.+q.y*1.1)*y;
    if(y>0.&&y<1.){ float x=q.x-bendx,fork=smoothstep(.62,1.,y),off=fork*.85; float w=mix(.62,.12,y*y); float d=abs(abs(x)-off*step(.001,fork))-mix(w,.13,fork); if(fork<=0.)d=abs(x)-w; float k=smoothstep(.07,-.03,d);
      vec3 t=mix(vec3(.5,.03,.08),vec3(.85,.16,.2),smoothstep(.5,-.1,abs(x)))*(.7+.4*(1.-y)); t+=.35*smoothstep(.12,.0,abs(x+.16))*(1.-fork); c=mix(c,t,k); m=max(m,k); } }
  float rim=clamp(textureLod(uA,vec2(p.x,1.-p.y),5.).a-m,0.,1.), edge=clamp(m-A(p,5.).a,0.,1.);
  if(uScene>.5&&uScene<1.5){                                   // Universe
    float k=smoothstep(.35,.8,m); vec3 b=sky(s,.92)*1.12; b+=stars((s+vec2(uT*.004,0.))*ar,26.)*vec3(.9,.95,1.)+stars((s+vec2(uT*.009,.3))*ar,13.)*vec3(1.,.85,.8);
    float sh=mod(uT,5.)/1.1; if(sh<1.){ vec2 v=normalize(vec2(-.8,.5)),h0=vec2(.95,.08)+v*sh*.9; vec2 d2=(s-h0)*ar; float al=dot(d2,-v),pe=abs(dot(d2,vec2(v.y,-v.x))); b+=vec3(.9,.95,1.)*step(0.,al)*smoothstep(.22,0.,al)*smoothstep(.004,0.,pe)*(1.-sh); }
    c*=mix(vec3(1.),vec3(.86,.93,1.12),.7); c+=vec3(.55,.7,1.)*edge*.9; c=mix(b+vec3(.35,.5,1.)*rim*.6,c,k);
    if(uOpen>.08&&uFace>.5){ vec2 q=f-vec2(0.,-4.3); float r=length(q),an=atan(q.y,q.x); for(int i=0;i<3;i++){ float n=24.+float(i)*9.,ai=floor(an/6.2832*n),ph=h(vec2(ai,float(i))); float rr=fract(uT*(.35+.3*ph)+ph)*17.; vec2 pt=rr*vec2(cos((ai+.5)/n*6.2832),sin((ai+.5)/n*6.2832)); float d=length(q-pt); c+=mix(vec3(1.,.8,.5),vec3(.6,.8,1.),ph)*smoothstep(.34,0.,d)*uOpen*2.2*smoothstep(17.,9.,rr)*smoothstep(1.2,3.,rr); } }
  } else if(uScene>1.5&&uScene<2.5){                           // Made of stars
    float l=lum(A(p,0.).rgb),lb=lum(A(p,3.).rgb); float k=smoothstep(.35,.75,m); vec3 b=c*.28*vec3(.7,.8,1.15); b+=vec3(.45,.4,1.)*rim*1.1;
    vec2 q=s+(l-lb)*.16+vec2(uT*.006,0.); vec3 n=sky(q,.8); vec3 body=n*(.22+1.75*smoothstep(.04,.8,l))+vec3(.1,.04,.22); body+=(l-lb)*1.5*vec3(1.,.9,1.1); body+=stars(q*ar,30.)*1.3+stars(q*ar+.4,15.); body+=vec3(.75,.7,1.)*edge*2.4;
    c=mix(b,max(body,0.),k);
  } else if(uScene>2.5&&uScene<3.5){                           // Abduction
    vec2 q=(s-vec2(.5+.03*sin(uT*.8),.115+.008*sin(uT*1.7)))*ar; float l=lum(c); c=mix(vec3(l),c,.35)*vec3(.34,.46,.72)*.72;
    float w=.075+q.y*.30,beam=step(0.,q.y)*smoothstep(w,w*.55,abs(q.x)); float ray=.75+.25*sin(q.x/w*9.+uT*3.); vec3 bl=vec3(.62,.86,1.);
    c+=bl*beam*(.16+l*.95)*ray*smoothstep(1.1,.0,q.y*.8); c+=bl*beam*edge*1.3;
    for(int i=0;i<2;i++){ vec2 g=vec2(q.x/w*5.,(q.y+uT*(.10+.05*float(i)))*(14.+6.*float(i))); vec2 id=floor(g); float r=h(id+float(i)*9.); c+=bl*beam*step(.72,r)*smoothstep(.22,.0,length(fract(g)-.5-.25*vec2(sin(r*30.),cos(r*50.)))); }
    vec2 u=q/vec2(.21,.040); float hull=dot(u,u); vec2 v=(q+vec2(0.,.026))/vec2(.085,.052); float dome=dot(v,v); 
    if(dome<1.&&q.y<0.0)c=mix(vec3(.08,.12,.2),vec3(.75,.95,1.),pow(1.-dome,.5)*.55+.35*smoothstep(.02,.0,length(q-vec2(-.03,-.05))));
    if(hull<1.){ float z=sqrt(1.-hull); vec3 me=mix(vec3(.05,.06,.09),vec3(.62,.68,.78),smoothstep(.5,-.9,u.y)*z+.12*z); me+=.4*pow(z,8.)*step(u.y,0.); float li=fract(u.x*4.5+uT*.9); me+=vec3(.75,1.,.4)*smoothstep(.3,.0,abs(li-.5))*smoothstep(.22,.0,abs(u.y-.38+.25*u.x*u.x))*1.8; c=me; }
    c+=bl*.30*exp(-dot(q*vec2(1.,2.2),q*vec2(1.,2.2))*26.)*(.85+.15*sin(uT*11.)); c+=bl*.9*smoothstep(.075,.0,length((q-vec2(0.,.038))*vec2(.8,3.2)));
  } else if(uScene>3.5){                                       // Evidence
    float j=step(.985,h(vec2(floor(uT*9.),floor(s.y*38.))))*.03*(h(vec2(uT,s.y))-.5); vec2 q=p+vec2(j+.0012*sin(s.y*900.+uT*40.),0.); float l=lum(A(q,.7).rgb)*1.35+.35*max(lum(A(q,4.).rgb)-.45,0.); l=pow(l,.85);
    l+=(h(s*uRes+fract(uT)*97.)-.5)*.2; l*=.86+.14*sin(s.y*uRes.y*1.6); l+=.07*smoothstep(.06,.0,abs(fract(s.y-uT*.11)-.5)); c=vec3(.16,1.,.40)*l+vec3(.75,.55,.7)*pow(max(l-.55,0.),1.4); vec2 v=(s-.5)*vec2(1.15,1.); c*=smoothstep(.72,.28,length(v)); 
  } else if(uTint>0.){                                         // a being: their light falls on the room
    vec3 b=c*mix(vec3(1.),vec3(.52)+uGlow*.38,.8*uTint); c=mix(b,c,smoothstep(.3,.8,m)); c+=uGlow*(edge*.42+rim*.16)*uTint;
  }
  if(uThird>.5&&uFace>.5){ vec2 q=f-vec2(0.,6.); float an=atan(q.y,q.x),r=length(q); float ray=pow(.5+.5*sin(an*9.+uT*.7),3.)*.6+pow(.5+.5*sin(an*14.-uT*1.1),4.)*.5; c*=1.-.35*uShut; c+=uGlow*uShut*ray*smoothstep(26.,1.5,r)*smoothstep(1.2,2.6,r)*.75+uGlow*uShut*.35*smoothstep(8.,0.,r); }
  if(uFace>.5&&uWipe>-13.&&uWipe<12.){ float d=abs(f.y-uWipe); c+=(uGlow*.8+.2)*(smoothstep(.22,.0,d)*1.1+smoothstep(2.4,.0,d)*.22)*smoothstep(.2,.6,max(m,.35))*smoothstep(13.,7.,abs(f.x)); }
  vec3 bl=max(A(p,4.).rgb-.62,0.)+max(A(p,5.5).rgb-.55,0.); if(uTint>0.)c+=bl*.35;
  c+=uFlash*vec3(.85,.95,1.);
  c+=(h(s*uRes+uT)-.5)*.012; vec4 k=texture(uInk,s); c=c*(1.-k.a)+k.rgb; o=vec4(clamp(c,0.,1.),1.);
}`;
