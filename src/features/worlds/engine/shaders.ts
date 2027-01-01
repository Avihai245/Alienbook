// The sky, water, planets, the black hole and the way through it. All drawn by the graphics card, no image files.
import * as THREE from "three";
import type { Body, World } from "../data";

const NOISE = /* glsl */`
float hh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.02+vec3(3.1,1.7,9.2); a*=.5; } return s; }`;
const STARS = /* glsl */`
vec3 starfield(vec3 d, vec3 na, vec3 nb, float t){
  vec3 c=vec3(0.);
  for(int i=0;i<3;i++){ float k=70.+float(i)*85.; vec3 q=d*k, id=floor(q), f=fract(q)-.5; float h=hh(id+float(i)*17.);
    if(h>.982){ vec3 o=(vec3(hh(id+1.3),hh(id+4.1),hh(id+7.7))-.5)*.5; float s=length(f-o); float b=(h-.982)/.018;
      vec3 tint=mix(vec3(1.,.82,.66),vec3(.7,.84,1.),hh(id+2.2));
      c+=tint*smoothstep(.17,0.,s)*(.3+b*b*2.2)*(.82+.18*sin(t*(1.+h*3.)+b*40.)); } }
  float band=exp(-pow(dot(d,normalize(vec3(.35,.86,.36)))*3.1,2.));
  float a=fb(d*2.6+4.), e=fb(d*5.3+a*2.2), dk=fb(d*8.+11.);
  c+=na*pow(e,2.4)*(.35+band*1.6)*1.25; c+=nb*pow(a,3.2)*(.25+band*2.)*1.7;
  c+=mix(na,vec3(1.,.9,.8),.45)*band*pow(e,3.)*.6; c*=1.-band*smoothstep(.5,.72,dk)*.62;
  return c; }`;

const col = (c: string) => new THREE.Color(c);

export function makeSky(w: World, sunDir: THREE.Vector3) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uZen: { value: col(w.zenith) }, uHor: { value: col(w.horizon) }, uSun: { value: sunDir }, uSunC: { value: col(w.sun) }, uNa: { value: col(w.nebula[0]) }, uNb: { value: col(w.nebula[1]) }, uStars: { value: w.stars }, uUp: { value: 0 }, uT: { value: 0 }, uAir: { value: w.air ? 1 : 0 }, uAurora: { value: w.key === "veya" ? 1 : 0 }, uGrey: { value: 0 }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uGlow: { value: 0 } },
    vertexShader: "varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 uZen,uHor,uSun,uSunC,uNa,uNb; uniform vec3 uMoon; uniform float uStars,uUp,uT,uAir,uAurora,uGrey,uGlow; ${NOISE}${STARS}
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), up=uUp;
  float s=max(dot(d,uSun),0.);
  vec3 air=mix(uHor,uZen,pow(smoothstep(0.,.62,y),.55));
  air+=uSunC*(pow(s,6.)*.32*(1.-y)+pow(s,48.)*.55)*uAir;
  float haze=exp(-y*14.); air=mix(air,uHor*1.12,haze*.55*uAir);
  if(uGlow>0.) air+=vec3(.5,.28,.2)*uGlow*exp(-y*5.)*.35;
  if(uAir>.5){ // clouds, lit from the side of the sun
    vec2 q=d.xz/(max(d.y,.02)+.16); float cl=smoothstep(.5-uGrey*.42,.86-uGrey*.3,fb(vec3(q*1.35+uT*.006,uT*.01))); cl*=smoothstep(.015,.2,d.y)*(1.-uAurora*.7);
    air=mix(air,mix(uZen*1.5+.02,uHor*1.25+uSunC*pow(s,3.)*.7,.35+.65*smoothstep(.55,.0,y)),cl*(.6+.35*uGrey)); air+=uHor*uGlow*exp(-y*7.); }
  vec3 st=starfield(d,uNa,uNb,uT);
  float night=uStars*smoothstep(.02,.45,y)*(1.-uGrey); night=mix(night,1.,up);
  vec3 c=mix(air,vec3(0.),up)+st*night*mix(1.,.45,uGlow*(1.-up));
  if(uAurora>.5){ float a=0.; vec2 q=d.xz/(d.y+.25); for(int i=0;i<3;i++){ float f=float(i); float l=q.y+.5*sin(q.x*1.7+uT*.12+f*2.1)+.3*fb(vec3(q*2.,uT*.05+f))-f*.9+.7; a+=exp(-l*l*22.)*(.6+.4*sin(q.x*9.+uT)); } c+=mix(vec3(.05,.95,.65),vec3(.65,.2,1.),clamp(y*1.7,0.,1.))*a*.6*smoothstep(.04,.3,d.y)*(1.-up); }
  float disc=smoothstep(.9991,.9995,dot(d,uSun)); c+=uSunC*disc*3.4*(1.-uGrey);
  c+=uSunC*pow(s,420.)*.9*(1.-uGrey);
  if(uMoon.y>-.05){ float md=dot(d,uMoon); float mm=smoothstep(.99955,.99968,md); vec3 mp=(d-uMoon*md)*38.; c=mix(c,vec3(1.05,1.04,.98)*(.62+.5*n3(vec3(mp*2.6)+4.)),mm*(1.-uGrey)); c+=vec3(.35,.42,.6)*pow(max(md,0.),700.)*.5*(1.-uGrey); }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.frustumCulled = false; m.renderOrder = -100; return m;
}

export function makeSpaceSky(na: string, nb: string) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uNa: { value: col(na) }, uNb: { value: col(nb) }, uT: { value: 0 }, uWarp: { value: 0 }, uFwd: { value: new THREE.Vector3(0, 0, 1) } },
    vertexShader: "varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 uNa,uNb,uFwd; uniform float uT,uWarp; ${NOISE}${STARS}
void main(){ vec3 d=normalize(vD); float f=dot(d,uFwd); vec3 c=starfield(normalize(d-uFwd*f*uWarp*.35),uNa,uNb,uT)*(1.+uWarp*1.2);
  c=mix(c,c*mix(vec3(1.,.45,.3),vec3(.5,.75,1.4),f*.5+.5),uWarp*.8);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.frustumCulled = false; m.renderOrder = -100; return m;
}

/** Sea, lava, cloud sea or glowing lake: one moving surface with four characters. */
export type Liquid = "sea" | "lava" | "cloud" | "glow";
export function makeLiquid(kind: Liquid, w: World, sunDir: THREE.Vector3, size: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: kind !== "lava", depthWrite: kind === "lava",
    uniforms: { uT: { value: 0 }, uHor: { value: col(w.horizon) }, uZen: { value: col(w.zenith) }, uSun: { value: sunDir }, uSunC: { value: col(w.sun) }, uFog: { value: w.fog }, uA: { value: 1 }, uFogC: { value: col(w.horizon) } },
    vertexShader: "varying vec3 vP; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }",
    fragmentShader: `varying vec3 vP; uniform float uT,uFog,uA; uniform vec3 uHor,uZen,uSun,uSunC,uFogC; ${NOISE}
void main(){ vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP); vec2 p=vP.xz; vec3 c; float a=uA;
  ${kind === "sea" || kind === "glow" ? `
  float e=.35+dist*.004; vec3 q=vec3(p*.16,uT*.35); float h=fb(q), hx=fb(q+vec3(e*.16,0,0)), hz=fb(q+vec3(0,e*.16,0));
  float amp=1./(1.+dist*.012); vec3 N=normalize(vec3((h-hx)*2.6*amp,1.*e,(h-hz)*2.6*amp)); vec3 R=reflect(-V,N); R.y=abs(R.y);
  float F=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 sky=mix(uHor,uZen,pow(smoothstep(0.,.62,R.y),.55));
  c=mix(${kind === "sea" ? "vec3(.004,.022,.04)" : "vec3(.0,.09,.12)"},sky*.9,F); float sp=max(dot(R,uSun),0.); c+=uSunC*(pow(sp,260.)*7.+pow(sp,24.)*.35);
  ${kind === "glow" ? "c+=vec3(.05,.95,.8)*pow(h,4.)*1.9;" : "c+=vec3(.6,.7,.75)*smoothstep(.72,.86,h)*.12*amp;"} a=.94;` : kind === "lava" ? `
  float n=fb(vec3(p*.045,uT*.05)), k=fb(vec3(p*.16+n*3.,uT*.09)); float hot=smoothstep(.34,.66,k*.6+n*.5);
  c=mix(vec3(.05,.008,.004),vec3(1.4,.2,.02),hot)+vec3(2.6,1.2,.25)*pow(hot,6.); a=1.;` : `
  float n=fb(vec3(p*.006,uT*.02)), k=fb(vec3(p*.02+n*2.,uT*.04)); float d=smoothstep(.28,.7,n*.55+k*.5); vec2 o=normalize(uSun.xz+1e-4)*26.; float lit=n*.55+k*.5-(fb(vec3((p+o)*.006,uT*.02))*.55+fb(vec3((p+o)*.02+n*2.,uT*.04))*.5);
  c=mix(uZen*1.2+uHor*.2,uHor*1.1+uSunC*.22,d)*(1.+clamp(lit*5.,-.45,.5)); a=1.;`}
  float f=max(1.-exp(-pow(dist*uFog,2.)),smoothstep(1400.,5200.,dist)); vec3 fg=uFogC; c=mix(c,fg,f);${kind === "cloud" ? " a*=1.-smoothstep(3200.,7600.,dist);" : ""}
  gl_FragColor=vec4(c,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, mat);
}

/** A world seen from space, with its own sky around it. */
export function makePlanet(b: Body, star: THREE.Vector3) {
  const g = new THREE.Group(), id = { earth: 0, rock: 1, red: 2, gas: 3, ringed: 3, forest: 4, cloud: 5, lava: 6 }[b.look];
  const u = { uA: { value: col(b.colors[0]) }, uB: { value: col(b.colors[1]) }, uC: { value: col(b.colors[2]) }, uL: { value: star.clone().sub(new THREE.Vector3(...b.at)).normalize() }, uT: { value: 0 } };
  const surf = new THREE.Mesh(new THREE.SphereGeometry(b.r, 224, 144), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: "varying vec3 vN,vO,vW; void main(){ vO=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fragmentShader: `varying vec3 vN,vO,vW; uniform vec3 uA,uB,uC,uL; uniform float uT; ${NOISE}
float H(vec3 p){ return ${id === 1 || id === 2 ? "fb(p*3.)*.6+fb(p*9.)*.4" : "fb(p*2.1+fb(p*3.)*.8)"}; }
// The closer you come, the finer the ground: each layer fades in when it is wide enough to see.
float px; float D(vec3 p,float f){ float k=clamp(1.3-px*f*2.,0.,1.); return k>0.?(fb(p*f)-.5)*k:0.; } float fineAt(vec3 p){ return D(p,24.)*.13+D(p,130.)*.06; }
void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW),p=normalize(vO); px=length(fwidth(p)); float l=dot(N,uL); vec3 c,em=vec3(0.); float spec=0.;
  ${id === 3 ? `float y=p.y*7.+fb(p*3.+uT*.004)*1.3; float bnd=sin(y*2.4)*.5+.5, d=fb(vec3(p.xz*4.,p.y*18.))+D(vec3(p.xz*.35,p.y*2.6),34.)*.5; y+=D(p,30.)*.5; bnd=sin(y*2.4)*.5+.5; c=mix(mix(uA,uB,bnd),uC,smoothstep(.45,.75,d)*.6);`
    : id === 5 ? `float k=fb(p*3.+vec3(uT*.01,0,0)+fb(p*5.)*1.2)+D(p,26.)*.3+D(p,120.)*.14; c=mix(uC,mix(uA,uB,smoothstep(.4,.7,k)),smoothstep(.2,.5,k));`
    : `float f0=fineAt(p), h=H(p)+f0, b1=H(p+uL*.012); float bump=clamp((h-f0-b1)*9.+(f0-fineAt(p+uL*.0022))*7.,-.75,.75); l=l+bump*step(-.1,l);
    ${id === 0 ? `float land=smoothstep(.485,.505,h); float ice=smoothstep(.8,.9,abs(p.y)+h*.12); float dry=smoothstep(.5,.66,h+abs(p.y)*-.12+.03), vg=fb(p*13.)+D(p,70.)*.6; vec3 grs=mix(uB*vec3(.2,.3,.22),uB*vec3(.62,.52,.5),smoothstep(.3,.68,vg)), ear=mix(uC*vec3(.52,.42,.32),uC*vec3(.92,.86,.76),smoothstep(.34,.66,vg+f0)); float sho=smoothstep(.44,.5,h); c=mix(uA*mix(.42,.72,h)+vec3(.0,.05,.06)*sho*sho,mix(grs,ear,dry),land); c=mix(c,vec3(.92),ice); spec=(1.-land)*(1.-ice);
      float clf=fb(p*3.6+vec3(uT*.008,0,uT*.004)+fb(p*7.)*.7)+D(p,34.)*.22+D(p,160.)*.1, cl=smoothstep(.5,.74,clf); c*=1.-.35*smoothstep(.44,.6,clf); c=mix(c,vec3(.74,.78,.84)+.26*smoothstep(.52,.8,clf),cl*.94); spec*=1.-cl;
      float pop=smoothstep(.42,.72,n3(p*7.)*.6+n3(p*19.)*.4)*land, ci=pop*(smoothstep(.72,.9,n3(p*210.))*1.5+smoothstep(.78,.92,n3(p*92.))*.9+smoothstep(.5,.8,n3(p*40.))*.07); float ng=clamp(1.4-px*520.,0.,1.); ci=mix(ci,pop*(smoothstep(.62,.86,n3(p*640.))*1.6+smoothstep(.74,.9,n3(p*1500.))*1.2*clamp(1.4-px*1500.,0.,1.))*(.12+smoothstep(.45,.85,n3(p*80.))*1.1+ci*.35),ng); em=vec3(1.,.7,.38)*ci*1.5*(1.-cl*.85);`
    : id === 4 ? `float land=smoothstep(.47,.5,h); c=mix(uA,mix(uB*.45,uC*.6,smoothstep(.5,.7,h)),land); spec=1.-land; em=(uB*1.2*smoothstep(.62,.8,n3(p*16.))+uC*smoothstep(.66,.8,n3(p*11.+5.)))*land*.9;`
    : id === 6 ? `float cr=1.-smoothstep(.0,.05,abs(fb(p*4.+fb(p*6.))-.5)); c=mix(uA,uC,h); em=uB*cr*2.2+vec3(1.,.8,.3)*pow(cr,6.)*1.4;`
    : `float cr=0.; ${id === 1 ? "for(int i=0;i<6;i++){ float k=6.+float(i)*7.+(i>2?float(i-2)*26.:0.), w=clamp(1.6-px*k*3.,0.,1.); if(w<=0.) break; vec3 q=p*k,ip=floor(q); vec3 o=vec3(hh(ip),hh(ip+3.),hh(ip+7.))*.5+.25; float s=length(fract(q)-o); cr+=smoothstep(.2,.27,s)*smoothstep(.36,.28,s)*.28*w-smoothstep(.25,.1,s)*.22*w; }" : ""} c=mix(uC,mix(uA,uB,smoothstep(.4,.65,h)),smoothstep(.25,.45,h))+cr*.5; ${id === 2 ? "c=mix(c,vec3(.95,.9,.86),smoothstep(.9,.95,abs(p.y)+h*.06));" : ""}`}`}
  float day=smoothstep(-.12,.32,l); vec3 o=c*(day*.95+.012)+em*(1.-day*.9);
  vec3 R=reflect(-uL,N); o+=vec3(1.,.95,.85)*(pow(max(dot(R,V),0.),24.)*.16+pow(max(dot(R,V),0.),220.)*.5)*spec*day;
  gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  g.add(surf);
  if (b.look !== "rock") {
    const air = b.look === "earth" ? "#5aa8ff" : b.look === "red" ? "#e08a5a" : b.look === "lava" ? "#ff5a2a" : b.look === "forest" ? "#3af0d0" : b.colors[1];
    g.add(new THREE.Mesh(new THREE.SphereGeometry(b.r * 1.16, 128, 96), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: col(air) }, uL: u.uL, uR: { value: b.r }, uP: { value: new THREE.Vector3(...b.at) } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: `varying vec3 vW; uniform vec3 uC,uL,uP; uniform float uR; void main(){ vec3 d=normalize(vW-cameraPosition), o=cameraPosition-uP; float t=-dot(o,d); vec3 c=o+d*max(t,0.); float h=(length(c)-uR)/(uR*.16); float a=exp(-max(h,0.)*4.6)*step(0.,1.-h); float l=smoothstep(-.35,.6,dot(normalize(c),uL)); gl_FragColor=vec4(uC*a*l*1.35,1.);
      #include <colorspace_fragment>
      }` })));
  }
  if (b.look === "ringed") {
    const rg = new THREE.RingGeometry(b.r * 1.35, b.r * 2.4, 160, 1); rg.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(rg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uR: { value: b.r }, uL: u.uL, uB: { value: col(b.colors[1]) } },
      vertexShader: "varying vec3 vO; void main(){ vO=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec3 vO; uniform float uR; uniform vec3 uB,uL; ${NOISE} void main(){ float r=length(vO)/uR; float a=.35+.65*n3(vec3(r*42.,0.,0.)); a*=smoothstep(1.35,1.42,r)*smoothstep(2.4,2.3,r)*(1.-.92*smoothstep(1.93,1.95,r)*smoothstep(2.03,2.01,r)); vec3 q=vO/uR; float t=dot(q,uL); float sh=length(q-uL*t); float lit=(t<0.&&sh<1.)?.08:1.; gl_FragColor=vec4(uB*(.5+.6*n3(vec3(r*17.,2.,0.)))*lit,a*.85);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
    ring.rotation.set(0.42, 0, 0.2); g.add(ring);
  }
  g.position.set(...b.at);
  return { root: g, tick: (t: number) => { u.uT.value = t; surf.rotation.y = 0; } };
}

/** The black hole: light is bent step by step around it, so the disc behind shows above and below. */
export function makeHole(at: THREE.Vector3, rs: number, na: string, nb: string, steps: number) {
  const R = 22;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, defines: { STEPS: steps },
    uniforms: { uP: { value: at }, uS: { value: rs }, uT: { value: 0 }, uNa: { value: col(na) }, uNb: { value: col(nb) } },
    vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fragmentShader: `varying vec3 vW; uniform vec3 uP,uNa,uNb; uniform float uS,uT; ${NOISE}${STARS}
void main(){ vec3 ro=(cameraPosition-uP)/uS, rd=normalize(vW-cameraPosition); float R=${R.toFixed(1)};
  float b=dot(ro,rd), cc=dot(ro,ro)-R*R, q=b*b-cc; if(q<0.) discard; float t0=max(-b-sqrt(q),0.); vec3 p=ro+rd*t0, v=rd; vec3 hv=cross(p,v); float h2=dot(hv,hv);
  float edge=smoothstep(R,R*.62,sqrt(max(dot(ro,ro)-b*b,0.))); if(dot(ro,ro)<R*R) edge=1.;
  float tilt=.34; vec3 up=normalize(vec3(sin(tilt)*.6,cos(tilt),sin(tilt))); vec3 c=vec3(0.); float tr=1.; bool in_=false;
  for(int i=0;i<STEPS;i++){ float r2=dot(p,p), r=sqrt(r2); if(r<1.){ in_=true; break; } if(r>R*1.02&&dot(p,v)>0.) break;
    float dt=clamp(r*.13,.05,2.2); vec3 a=-1.5*h2*p/(r2*r2*r); vec3 pn=p+v*dt; v+=a*dt;
    float s0=dot(p,up), s1=dot(pn,up);
    if(s0*s1<0.){ vec3 x=mix(p,pn,s0/(s0-s1)); float rr=length(x); if(rr>2.4&&rr<11.5){
      vec3 e1=normalize(cross(up,vec3(0.,0.,1.))), e2=cross(up,e1); float an=atan(dot(x,e2),dot(x,e1)); float sp=uT*2.6/pow(rr,1.5);
      float n=fb(vec3(rr*2.1,cos(an+sp*3.)*2.6,sin(an+sp*3.)*2.6)); float den=smoothstep(2.4,3.3,rr)*smoothstep(11.5,5.5,rr)*(.12+1.5*n*n*1.6);
      vec3 vel=normalize(cross(up,x)); float dop=1.+.62*dot(vel,-normalize(v))/sqrt(max(rr*.36,1.)); dop=pow(max(dop,.12),3.);
      vec3 hot=mix(vec3(1.,.28,.05),vec3(1.,.82,.55),smoothstep(8.5,2.8,rr)); c+=tr*hot*den*dop*.62*pow(3.4/rr,1.1); tr*=1.-clamp(den*.72,0.,.93); } }
    p=pn; }
  if(!in_) c+=tr*starfield(normalize(v),uNa,uNb,uT);
  gl_FragColor=vec4(c,edge);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(rs * R, 48, 32), mat); m.position.copy(at); m.renderOrder = -50; return m;
}

/** Inside: the tunnel between two galaxies, over the whole screen. */
export function makeTunnel() {
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uAs: { value: 1 }, uA: { value: col("#2a5aff") }, uB: { value: col("#ff3ac0") }, uLook: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `varying vec2 vU; uniform float uT,uK,uAs; uniform vec3 uA,uB; uniform vec2 uLook; ${NOISE}
void main(){ vec2 p=vU*vec2(uAs,1.); p-=vec2(sin(uT*.9),cos(uT*.7))*.16+uLook*.3; float r=length(p)+.0001, a=atan(p.y,p.x); float z=.55/r+uT*3.4; float tw=a+z*.16+sin(uT*.4)*.6;
  vec3 q=vec3(cos(tw)*2.2,sin(tw)*2.2,z*.8); float n=fb(q), m=fb(q*2.3+n*2.); vec3 c=mix(uA,uB,smoothstep(.3,.7,n+sin(z*.5)*.15))*pow(m,2.1)*2.1;
  float st=pow(n3(vec3(cos(tw)*26.,sin(tw)*26.,z*.7)),17.)*9.; c+=vec3(.8,.9,1.)*st; float fil=1.-smoothstep(0.,.07,abs(m-.5)); c+=mix(uB,vec3(1.),.4)*fil*.22;
  c*=smoothstep(0.,.5,r)*1.25; c+=vec3(1.,.97,.92)*exp(-r*r*(26.-uK*24.))*(.6+uK*4.);
  c=mix(c,vec3(1.),smoothstep(.9,1.,uK)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; return m;
}
