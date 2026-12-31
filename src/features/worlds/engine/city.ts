// What makes the city look built: walls with depth, rooms behind the windows, worn ground, and palms with real leaves.
import * as THREE from "three";
import { Shape } from "./util";

export const HASH = /* glsl */`
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fn(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*8.7+1.)*.08; }`;

/** One material for every building. `uv` is metres along the wall and up from the street, `aB` is kind, seed, tint and the width of the wall. */
export function facades(signs: THREE.Texture, night: { value: number }, packed = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, envMapIntensity: 1.1 }); m.customProgramCacheKey = () => `facades${packed}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uSigns = { value: signs }; s.uniforms.uNight = night;
    s.vertexShader = "attribute vec4 aB; varying vec4 vB; varying vec2 vM; varying vec3 vWN,vWP;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n vB=aB${packed ? "*vec4(1.,.001,.001,.015625)" : ""}; vM=uv${packed ? "*.015625" : ""}; vWN=normalize(mat3(modelMatrix)*normal); vWP=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = `varying vec4 vB; varying vec2 vM; varying vec3 vWN,vWP; uniform sampler2D uSigns; uniform float uNight; ${HASH}
float bx(vec2 p, vec2 lo, vec2 hi, vec2 w){ vec2 a=smoothstep(lo-w,lo+w,p)*(1.-smoothstep(hi-w,hi+w,p)); return a.x*a.y; }
vec3 wallC,glow; float wRough,wMetal,wTilt;
/** A room: the ray goes on behind the glass until it meets a wall, the floor or the ceiling. */
vec3 room(vec2 p, vec2 cell, vec3 v, float deep, vec2 id, float shop, out float lit){
  float a=h1(id+vB.y*7.), b=h1(id*1.7+3.+vB.y), k=h1(id*2.3+9.+vB.y);
  vec3 t=vec3(((v.x>0.?1.:0.)-p.x)*cell.x/(abs(v.x)<1e-4?1e-4:v.x), ((v.y>0.?1.:0.)-p.y)*cell.y/(abs(v.y)<1e-4?1e-4:v.y), deep/max(v.z,.02));
  float d=min(t.x,min(t.y,t.z)); vec3 q=vec3(p*cell,0.)+v*d; vec3 paint=mix(mix(vec3(.62,.56,.48),vec3(.42,.5,.58),b),vec3(.7,.45,.36),step(.8,k)); vec3 c;
  if(d==t.y) c=v.y>0.?vec3(.82):mix(vec3(.3,.2,.13),vec3(.34,.35,.38),step(.5,k)); else c=paint*(d==t.x?.72:1.);
  if(d==t.z){ vec2 w=q.xy/cell; if(shop>.5){ vec2 g=vec2(q.x*3.,q.y*2.4), gi=floor(g), gf=fract(g); vec3 it=.35+.6*vec3(h1(gi+a),h1(gi+3.1),h1(gi+7.7)); c=mix(c*.5,it,step(.1,gf.y)*step(gf.x,.78)*step(.18,w.y)*step(w.y,.66)); }
    else { float pic=step(abs(w.x-.3-b*.4),.13)*step(abs(w.y-.58),.12); c=mix(c,vec3(b,k,a)*.7,pic); float sofa=step(abs(w.x-.5),.24+.1*b)*step(w.y,.27); c=mix(c,vec3(.16,.14,.16)+.2*vec3(k,b,a),sofa); } }
  lit=shop>.5?step(.12,a):step(a,mix(.2,.5,uNight)); float lamp=.5+.5*smoothstep(deep,0.,q.z); vec3 warm=mix(vec3(1.,.72,.42),vec3(.86,.93,1.),step(.62,b));
  return c*mix(vec3(.05,.06,.075)*lamp,warm*(.5+.5*q.y/cell.y)*(shop>.5?1.05:.95),lit); }
void facade(){
  vec3 N=vWN; float kind=vB.x, seed=vB.y; vec2 m=vM; wallC=vec3(.4); glow=vec3(0.); wRough=.85; wMetal=0.; wTilt=0.;
  if(kind>8.5){ float g=fn(m*2.); wallC=vec3(.5,.51,.52)*(.7+.4*g)*vB.z*(1.-.35*step(.5,fract(m.y*5.))*step(abs(N.y),.5)); wRough=.5; wMetal=.4; return; }
  if(kind>7.5){ float r=fract(m.y*3.2), c=fract(m.x*4.4); float fade=1.-smoothstep(.15,.6,fwidth(m.y*3.2)); vec3 t=mix(mix(vec3(.5,.25,.15),vec3(.42,.3,.22),step(.4,seed)),vec3(.34,.31,.29),step(.72,seed)); wallC=t*(.75+.5*fn(vWP.xz*1.7))*mix(.9,(.62+.5*r)*(.75+.35*sin(c*3.14)),fade); wRough=.85; return; }
  if(abs(N.y)>.5){ float g=fn(vWP.xz*1.3), w=step(.45,fract(seed*7.3)); vec2 s=abs(fract(vWP.xz/9.+seed)-.5); wallC=mix(mix(vec3(.23),vec3(.36,.35,.33),g),mix(vec3(.5,.49,.47),vec3(.62,.61,.58),g),w)*(.75+.5*fn(vWP.xz*.17))*(1.-.25*smoothstep(.492,.498,max(s.x,s.y))); return; }
  vec3 T=vec3(N.z,0.,-N.x), V=normalize(vWP-cameraPosition); vec3 v=vec3(dot(V,T),V.y,max(.03,-dot(V,N)));
  float shop=step(3.5,kind)*step(kind,4.5), stucco=step(4.5,kind)*step(kind,5.5), blank=step(5.5,kind)*step(kind,6.5), wood=step(6.5,kind); float cw=shop>.5?4.6:stucco>.5?3.6:blank>.5?6.:wood>.5?2.3:kind<.5?2.5:kind<1.5?1.65:kind<2.5?3.2:2.2, fh=blank>.5?5.:stucco>.5?3.05:wood>.5?3.5:shop>.5?4.2:kind>.5&&kind<1.5?3.9:3.45; vec2 cell=vec2(vB.w/max(1.,floor(vB.w/cw+.5)),fh);
  vec2 g=m/cell, id=floor(g), f=fract(g), px=clamp(fwidth(m)/cell,0.,.5)*.7; id.x+=dot(N.xz,vec2(31.,67.));
  vec2 lo,hi; float deep; vec3 base; float grain=fn(m*vec2(1.1,.5)+seed*9.), fine=vn(m*21.+seed);
  if(shop>.5){ lo=vec2(.035,.11); hi=vec2(.965,.735); deep=.22; base=mix(vec3(.16,.17,.19),mix(vec3(.3,.16,.12),vec3(.12,.24,.22),h1(id)),.6); }
  else if(stucco>.5){ float on=step(.38,h1(id+seed*3.)); lo=vec2(.27,.33); hi=on>.5?vec2(.27+.2+.25*h1(id+7.),.76):lo; deep=.12; base=mix(mix(vec3(.66,.55,.42),vec3(.6,.47,.37),h1(vec2(seed,5.))),vec3(.68,.64,.57),step(.6,h1(vec2(seed,6.)))); }
  else if(blank>.5){ lo=vec2(.12,.62); hi=mix(lo,vec2(.88,.8),step(.62,h1(vec2(id.x,seed)))*step(.5,id.y)); deep=.12; float hq=h1(vec2(seed,1.)); base=hq<.22?vec3(.66,.57,.45):hq<.4?vec3(.6,.42,.31):hq<.56?vec3(.68,.65,.59):hq<.7?vec3(.42,.47,.5):hq<.82?vec3(.5,.35,.27):hq<.92?vec3(.36,.43,.42):vec3(.58,.5,.52); base*=1.+.12*step(.5,fract(m.y/fh*.5+.25))*step(.5,h1(vec2(seed,6.))); base*=1.-.12*step(.94,fract(m.x*.333))-.35*smoothstep(1.,.9,m.y/1.2); }
  else if(wood>.5){ lo=vec2(.26,.24); hi=vec2(.74,.86); deep=.12; vec3 a=.5+.5*cos(6.283*(vec3(0.,.33,.67)+h1(vec2(seed,4.)))); base=mix(vec3(.7,.68,.63),a*.35+.42,.2+.5*h1(vec2(seed,9.))); float b=fract(m.y*5.); base*=1.-.18*smoothstep(.82,1.,b)*(1.-smoothstep(.2,.7,fwidth(m.y*5.))); }
  else if(kind<.5){ lo=vec2(.24,.27); hi=vec2(.76,.82); deep=.28; base=mix(vec3(.56,.52,.46),vec3(.5,.5,.5),h1(vec2(seed,2.))); }
  else if(kind<1.5){ lo=vec2(.035,.16); hi=vec2(.965,.985); deep=.07; float hb=h1(vec2(seed,3.)); base=hb<.3?vec3(.13,.145,.16):hb<.5?vec3(.62,.61,.58):hb<.68?vec3(.4,.33,.22):hb<.84?vec3(.36,.24,.17):vec3(.7,.68,.63); if(hb>.3) lo.y=.3; }
  else if(kind<2.5){ lo=vec2(.12,.1); hi=vec2(.88,.8); deep=.9; base=mix(vec3(.72,.62,.5),vec3(.66,.44,.34),h1(vec2(seed,5.))); }
  else { lo=vec2(.2,.2); hi=vec2(.8,.84); deep=.3; base=mix(vec3(.36,.17,.12),vec3(.42,.25,.17),h1(vec2(seed,8.)));
    vec2 br=vec2(m.x/.42,m.y/.13); br.x+=.5*mod(floor(br.y),2.); vec2 bf=fract(br); float fade=1.-smoothstep(.12,.5,fwidth(br.y)); float mortar=1.-bx(bf,vec2(.03,.08),vec2(.97,.92),fwidth(br)*.5); base=mix(base*(.8+.4*h1(floor(br))),vec3(.42,.38,.34),mortar*.75*fade+(1.-fade)*.12); }
  base*=vB.z*(.72+.5*grain)*(.95+.1*fine); base*=1.-.2*smoothstep(.5,.85,vn(vec2(m.x*2.3,m.y*.16)+seed)); // rain marks
  float open=bx(f,lo,hi,px); vec2 q=f+deep*v.xy/v.z/cell; float pane=open*bx(q,lo,hi,px); if(hi.x<=lo.x+.001){ open=0.; pane=0.; }   // the hole in the wall, and the glass at the back of it
  float ledge=smoothstep(lo.y-.05,lo.y-.045,f.y)*step(f.y,lo.y)*step(lo.x-.03,f.x)*step(f.x,hi.x+.03); vec3 wall=base*(1.+ledge*.35*(1.-shop)); wall*=1.-.38*bx(f,vec2(lo.x,lo.y-.2),vec2(hi.x,lo.y-.05),px+.03)*step(shop,.5)*step(kind,.5);
  float floorLine=1.-smoothstep(0.,.02+px.y,abs(f.y-.985)); wall*=1.-.4*floorLine; vec3 reveal=base*(q.y>hi.y?.24:q.y<lo.y?.85:.5);
  vec2 w=(q-lo)/max(hi-lo,vec2(.01)); float bars; if(shop>.5) bars=max(bx(w,vec2(.7,-1.),vec2(.716,2.),px*1.4),max(bx(w,vec2(-1.,.79),vec2(2.,.806),px*1.4),step(w.x,.012)+step(.988,w.x)+step(w.y,.02))); else if(kind>.5&&kind<1.5) bars=0.; else bars=max(bx(w,vec2(.485,-1.),vec2(.515,2.),px*1.3),max(step(w.x,.04)+step(.96,w.x)+step(w.y,.035)+step(.965,w.y),kind>2.5&&kind<3.5||wood>.5?bx(w,vec2(-1.,.47),vec2(2.,.51),px*1.3):0.)); bars=clamp(bars,0.,1.);
  float lit; float far=smoothstep(.16,.45,max(px.x,px.y)); vec3 in_=room(clamp(q,0.,1.),cell,v,shop>.5?6.:4.2,id,shop,lit);
  float cur=h1(id*3.1+seed); if(shop<.5&&cur>.45){ float side=smoothstep(.0,.02,abs(w.x-.5)-(.5-(cur-.45)*.8)); float bl=cur>.85?step(1.-(cur-.85)*5.,w.y):side; vec3 cloth=mix(vec3(.72,.68,.6),vec3(.5,.42,.4),h1(id+4.))*(.75+.25*sin(w.x*70.)); in_=mix(in_,cloth*(lit>.5?vec3(.75,.55,.36):vec3(.16,.17,.19)),bl*.92); }
  float hu=h1(vec2(seed,3.)); vec3 tint=kind>.5&&kind<1.5?(hu<.3?vec3(.1,.2,.25):hu<.5?vec3(.15,.17,.23):hu<.68?vec3(.3,.23,.13):hu<.84?vec3(.27,.15,.09):vec3(.2,.27,.28)):vec3(.03,.036,.042); float mir=kind>.5&&kind<1.5?.8:.32;
  in_=mix(in_,vec3(.045)+vec3(.8,.55,.3)*lit*.5,far); float glass=pane*(1.-bars);
  wallC=mix(wall,reveal,open*(1.-pane)); wallC=mix(wallC,shop>.5?vec3(.05):kind>2.5&&kind<3.5?vec3(.09,.1,.1):vec3(.62,.61,.58)*vB.z,pane*bars); wallC=mix(wallC,tint,glass);
  glow=in_*glass*(kind>.5&&kind<1.5?.42:.8)*mix(shop>.5?.5:.22,1.15,uNight); wRough=mix(.86,kind>.5&&kind<1.5?.045:.07,glass); wMetal=mix(0.,mir,glass); wTilt=glass*(1.-far)*(h1(id+seed)-.5);
  if(kind>.5&&kind<1.5){ wMetal=mix(.55,mir,glass); wRough=mix(.38,wRough,glass); }
  if(kind>1.5&&kind<2.5){ float rail=step(f.y,.36)*step(.06,f.x)*step(f.x,.94)*(1.-far); float bar=max(step(.335,f.y),step(.62,fract(f.x*26.))); vec3 r=vec3(.07); float a=rail*bar*step(.03,f.y); wallC=mix(wallC,r,a); glow*=1.-a; wRough=mix(wRough,.5,a); wMetal*=1.-a; }
  { vec2 sz=max(hi-lo,vec2(0.)); float cv=sz.x*sz.y*(1.-shop), aw=smoothstep(.13,.4,max(px.x,px.y))*(1.-shop); wallC=mix(wallC,mix(base,tint,cv),aw*.8); wMetal=mix(wMetal,cv*mir,aw*.7); wRough=mix(wRough,mix(.8,.22,cv),aw*.7); }
  if(shop>.5){ float band=step(3.18,m.y); vec2 su=vec2(vB.w>0.?(m.x+seed*40.)/40.:0.,clamp((m.y-3.14)/1.06*.26+.74,0.,1.)); vec3 sg=texture2D(uSigns,su).rgb; wallC=mix(wallC,mix(vec3(.05),vec3(.16,.14,.13),h1(floor(vec2(m.x/5.,seed*50.)))),band); glow=mix(glow,sg*mix(.7,1.5,uNight),band); wRough=mix(wRough,.5,band); }
  wallC*=mix(.55,1.,smoothstep(0.,2.4,m.y)); }
` + s.fragmentShader.replace("#include <map_fragment>", "facade(); diffuseColor.rgb=wallC;").replace("#include <roughnessmap_fragment>", "float roughnessFactor=wRough;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=wMetal;")
      .replace("#include <normal_fragment_maps>", "normal=normalize(normal+(viewMatrix*vec4(vWN.z*wTilt*.03,wTilt*.02+.0,-vWN.x*wTilt*.03,0.)).xyz);").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=glow;");
  };
  return m;
}
/** Puts what the walls need on a box: metres across and up on every side. */
export function wallBox(w: number, h: number, d: number, kind: number, seed: number, tint: number, y0: number) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position, b = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const nx = n.getX(i), nz = n.getZ(i), W = Math.abs(nx) > 0.5 ? d : w, u = p.getX(i) * nz - p.getZ(i) * nx; uv.setXY(i, u + W / 2, p.getY(i) + h / 2 + (kind > 3.5 ? 0 : y0)); b.set([kind, seed, tint, W], i * 4); }
  g.setAttribute("aB", new THREE.BufferAttribute(b, 4)); return g;
}

/** Fine wear for the ground: grit, patches and small bumps that a picture this large could never hold. `kind` 0 street, 1 earth and rock. */
export function worn(m: THREE.MeshStandardMaterial, /** 0: streets, 1: ground, 2: walls and carved stone. */ kind: 0 | 1 | 2, wet = 0, vein?: THREE.ColorRepresentation) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = { value: wet }; s.uniforms.uVein = { value: new THREE.Color(vein ?? "#000") }; s.vertexShader = "varying vec3 vWP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWP=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = `varying vec3 vWP; uniform float uWet; uniform vec3 uVein; float grit,pool,hgt; ${HASH}
void wear(){ vec2 p=vWP.xz; float d=length(cameraPosition-vWP), near=exp(-d*.035), mid=exp(-d*.008); float a=vn(p*9.), b=vn(p*31.), c=fn(p*.55), e=fn(p*.09+5.); pool=0.;
  ${kind ? (kind === 2 ? "vec3 fn3=abs(normalize(cross(dFdx(vWP),dFdy(vWP)))); vec2 q=mix(vec2(p.x+p.y,vWP.y),p,smoothstep(.45,.75,fn3.y));" : "vec2 q=p+vWP.y*vec2(.7,.4);") + " float s1=fn(q*1.6), s2=vn(q*13.), s3=vn(q*47.)*.6+vn(q*113.)*.4, close=exp(-d*.12); hgt=(s1*.16+s2*.03*near+s3*.009*close)*mid; grit=1.+(s1-.45)*.55*mid+(s2-.5)*.4*near+(s3-.5)*.6*close+(e-.45)*.4;" : "hgt=(a*.004+b*.006)*near; grit=1.+(b-.5)*.42*near+(a-.5)*.2*mid+(c-.45)*.34+(e-.45)*.34; pool=uWet*smoothstep(.56,.68,c*.6+e*.5);"} }
` + s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n wear(); diffuseColor.rgb*=grit*(1.-pool*.45);").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor=mix(clamp(roughnessFactor*(1.12-grit*.12),0.,1.),.06,pool);")
      .replace("#include <normal_fragment_maps>", "{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(hgt)*r1+dFdy(hgt)*r2)*(1.-pool)); }")
      .replace("#include <emissivemap_fragment>", vein ? "#include <emissivemap_fragment>\n { vec2 v=vWP.xz*.075; v+=vec2(fn(v*1.7),fn(v*1.7+9.))*1.6; float ln=abs(fn(v)-.47), dd=length(cameraPosition-vWP), k=smoothstep(.03,.0,ln)*smoothstep(.42,.62,fn(vWP.xz*.018+3.))*exp(-dd*.0035); totalEmissiveRadiance+=uVein*(k*k*2.2+k*.12); }" : "#include <emissivemap_fragment>"); };
  return m;
}
/** Shade where walls meet the ground. */
export function footShade(list: { x: number; z: number; hx: number; hz: number }[], reach = 3.2) {
  const p: number[] = [], c: number[] = [], ix: number[] = []; for (const b of list) { const o = p.length / 3, R = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [a, d] of R) { p.push(b.x + a * b.hx, 0.035, b.z + d * b.hz); c.push(0, 0, 0, 0.62); } for (const [a, d] of R) { p.push(b.x + a * (b.hx + reach), 0.035, b.z + d * (b.hz + reach)); c.push(0, 0, 0, 0); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(o + i, o + j, o + 4 + i, o + j, o + 4 + j, o + 4 + i); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.renderOrder = 1; return m;
}
/** A tuft of grass: one triangle a blade, lit like the ground it stands on. */
export function blades(n: number, h: number, colors: string[], spread = 0.05) {
  const p: number[] = [], nn: number[] = [], c: number[] = [], C = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = i * 2.4, x = Math.sin(a) * spread * i, z = Math.cos(a) * spread * i, t = h * (0.75 + (i % 4) * 0.2), b = a * 1.7, w = 0.035 + h * 0.02, l = 0.18 * h * i ** 0.5;
    p.push(x - Math.cos(b) * w, 0, z - Math.sin(b) * w, x + Math.cos(b) * w, 0, z + Math.sin(b) * w, x + Math.sin(a) * l, t, z + Math.cos(a) * l); C.set(colors[i % colors.length]); for (const q of [0.95, 0.95, 1.6]) { nn.push(0, 1, 0); c.push(C.r * q, C.g * q, C.b * q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g;
}
const PUFFS = [[0, 5.7, 0, 2], [1.7, 4.9, 0.6, 1.35], [-1.6, 5.1, -0.5, 1.45], [0.3, 4.9, -1.8, 1.3], [-0.4, 4.7, 1.7, 1.25]];
/** A blossom tree: a trunk that forks towards every cloud of petals. */
export function blossomTrunk() {
  const g = new Shape(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); g.add(new THREE.CylinderGeometry(0.17, 0.36, 2.6, 9, 4), "#5a4048", [0, 1.2, 0]);
  for (const [x, y, z, q] of PUFFS) g.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 2.2, 0), v(x * 0.35, 3.3, z * 0.3), v(x * 0.9, y + q * 0.2, z * 0.9)]), 4, 0.1, 5), "#5a4048"); return g.geometry();
}
/** Its petals: many small leaves that all take the light of the cloud they belong to. */
export function blossomLeaves(n: number, from = "#e88ab0", to = "#ffe0ea", size = 1) {
  const p: number[] = [], nn: number[] = [], c: number[] = [], C = new THREE.Color(), d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), tot = PUFFS.reduce((t, x) => t + x[3] ** 2, 0); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, k = Math.sqrt(900 / n) * 0.2 * size;
  for (const [x, y, z, q] of PUFFS) for (let i = 0; i < (n * q * q) / tot; i++) {
    d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const o = q * (0.72 + r() * 0.36), e = [x + d.x * o, y + d.y * o * 0.8, z + d.z * o]; a.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).cross(d).normalize().multiplyScalar(k * (0.7 + r() * 0.7)); b.crossVectors(d, a).addScaledVector(d, (r() - 0.5) * k);
    C.set(from).lerp(new THREE.Color(to), r() * 0.9).multiplyScalar(0.62 + 0.38 * Math.max(0, d.y * 0.6 + 0.4));
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(e[0] + a.x * u + b.x * w, e[1] + a.y * u + b.y * w, e[2] + a.z * u + b.z * w); nn.push(d.x, d.y, d.z); c.push(C.r, C.g, C.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g;
}
/** A palm: a ringed trunk that leans, and fronds with a row of narrow leaves on each side. */
export function palmGeometry(rich: boolean) {
  const g = new Shape(), bend = (y: number) => Math.sin((y / 8) * 1.2) * 0.9, trunk = new THREE.CylinderGeometry(0.13, 0.21, 7.6, 10, 26); trunk.translate(0, 3.8, 0);
  { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + (Math.round(y / 0.292) % 2 ? 0.09 : 0); p.setXYZ(i, p.getX(i) * k + bend(y), y, p.getZ(i) * k); } trunk.computeVertexNormals(); } g.add(trunk, "#6b5a49");
  const N = rich ? 22 : 14, L = rich ? 20 : 11, gr = ["#456b34", "#557a38", "#3a5d30", "#6a7f3c"];
  for (let i = 0; i < N; i++) { const a = i * 2.39996, up = 1.05 - (i / N) * 1.45, len = 2.9 + ((i * 7) % 5) * 0.16, p: number[] = [], at = (v: number) => { const o = v * len; return [o * (1 - v * 0.22), up * o * (1 - v * 0.35) - v * v * 1.7]; };
    for (let k = 0; k < 6; k++) { const [r0, y0] = at(k / 6), [r1, y1] = at((k + 1) / 6), w = 0.035 * (1 - k / 7); p.push(-w, y0, r0, w, y0, r0, 0, y1 + 0.01, r1); }
    for (let k = 1; k <= L; k++) { const v = 0.1 + (k / L) * 0.9, [r, y] = at(v), s = Math.sin(Math.min(1, v * 0.85 + 0.12) * Math.PI) * 0.78 + 0.12, w = rich ? 0.05 : 0.085; for (const x of [-1, 1]) p.push(0, y, r - w, 0, y, r + w, x * s * 0.82, y - s * (0.3 + v * 0.35), r + s * 0.55); }
    const f = new THREE.BufferGeometry(); f.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); f.computeVertexNormals(); const n = f.attributes.normal; for (let q = 0; q < n.count; q++) if (n.getY(q) < 0) n.setXYZ(q, -n.getX(q), -n.getY(q), -n.getZ(q)); g.add(f, gr[i % 4], [bend(7.6), 7.55, 0], 1, [0, a, 0]); }
  return g.geometry();
}
