// The arrival scene: geometry shared by the WebGL shader and the DOM layer (orbiting faces, HUD), plus the shader.
// All lengths are CSS pixels, y grows downward. t is seconds since the scene started.

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

export type ArrivalFrame = {
  cx: number; cy: number; r: number;      // the planet
  rx: number; ry: number; tilt: number;   // the orbit ring (ellipse, rotated by tilt radians)
  speed: number;                          // hyperspace speed, 1 → 0
  approach: number;                       // 0 far away → 1 in orbit
  dawn: number;                           // sunrise over the limb, 0 → 1
  reveal: number;                         // ring and beings fade in
};

export function arrivalFrame(w: number, h: number, t: number): ArrivalFrame {
  const approach = easeOut((t - 0.8) / 2.7);
  const phone = w < 500;
  const rFinal = Math.max(60, phone ? Math.min(w * 0.25, h * 0.19) : Math.min(w * 0.27, h * 0.22));
  const r = rFinal * (0.05 + 0.95 * approach);
  return {
    cx: w / 2,
    cy: h * (phone ? 0.29 : 0.31) + (1 - approach) * h * 0.05,
    r,
    rx: r * 1.62, ry: r * 0.34, tilt: -0.2,
    speed: 1 - smooth(0.3, 2.9, t),
    approach,
    dawn: smooth(1.6, 4.3, t),
    reveal: smooth(2.8, 4.0, t),
  };
}

/** Where a being on the ring sits at angle th: screen point, whether it is in front of the planet, and its depth 0..1. */
export function onRing(f: ArrivalFrame, th: number) {
  const ex = f.rx * Math.cos(th), ey = f.ry * Math.sin(th);
  const c = Math.cos(f.tilt), s = Math.sin(f.tilt);
  const x = f.cx + c * ex - s * ey, y = f.cy + s * ex + c * ey;
  const depth = (Math.sin(th) + 1) / 2;
  return { x, y, front: Math.sin(th) > 0, depth };
}

export const VERT = `#version 300 es
in vec2 a;
void main(){ gl_Position = vec4(a, 0., 1.); }`;

export const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform float uT, uDpr, uSpeed, uTravel, uDawn, uReveal;
uniform vec2 uMouse; uniform vec3 uP; uniform vec3 uRing;

float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.03+vec3(1.7,9.2,3.1); a *= .5; } return s; }
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c*v.x-s*v.y, s*v.x+c*v.y); }

vec3 gridStars(vec2 sp){
  vec3 col = vec3(0.);
  for(int L=0; L<3; L++){
    float fl = float(L);
    float cell = (64.-fl*16.)*uDpr;
    vec2 p = (sp + uMouse*(5.+fl*9.)*uDpr + vec2(uT*(1.+fl)*1.2*uDpr, 0.))/cell;
    vec2 i = floor(p), f = fract(p);
    float h = h21(i+fl*17.3);
    if(h > .84){
      vec2 off = vec2(h21(i+3.1+fl), h21(i+8.7-fl))*.8+.1;
      float d = length((f-off)*cell);
      float s = (.45+(h-.84)*7.)*uDpr*(.75+fl*.2);
      float tw = .6+.4*sin(uT*(1.3+h*3.)+h*40.);
      vec3 tint = mix(vec3(.68,.8,1.), vec3(1.,.9,.78), h21(i+1.7));
      col += tint*exp(-d*d/(s*s))*tw*(.55+fl*.25);
    }
  }
  return col;
}

vec3 warp(vec2 sp, vec2 c){
  vec2 d = sp-c; float r = length(d)/uRes.y; float a = atan(d.y, d.x);
  vec3 col = vec3(0.);
  for(int L=0; L<2; L++){
    float fl = float(L);
    float n = 240.+fl*150.;
    float ac = (a/6.2831853+.5)*n; float ai = floor(ac); float af = fract(ac)-.5;
    float lr = log(r+.02)*5.-uTravel*(1.+fl*.6);
    float li = floor(lr); float lf = fract(lr);
    float h = h21(vec2(ai, li)+fl*31.);
    if(h > .78){
      float len = .02+uSpeed*.85;
      float pos = h21(vec2(li, ai)+5.)*.6+.2;
      float along = smoothstep(len, 0., abs(lf-pos));
      float cellpx = r*uRes.y*6.2831853/n;
      float across = smoothstep(1.5*uDpr, 0., abs(af)*cellpx);
      col += mix(vec3(.6,.78,1.), vec3(.86,1.,.55), h)*along*across*(.5+uSpeed*1.2);
    }
  }
  return col*smoothstep(.02, .18, r);
}

vec3 ring(vec2 sp, vec2 c, float front, float rxm, float rym, float tilt, float dashes, float alpha){
  vec2 l = rot(sp-c, -tilt);
  vec2 e2 = l/vec2(rxm, rym); float e = length(e2);
  float isFront = step(0., l.y);
  if(abs(isFront-front) > .5) return vec3(0.);
  float w = fwidth(e);
  float line = smoothstep(1.4*w, 0., abs(e-1.));
  float glow = exp(-abs(e-1.)/(w*7.))*.3;
  float th = atan(e2.y, e2.x);
  float dash = dashes > 0. ? smoothstep(.3, .5, fract(th*dashes/6.2831853-uT*.12))*.85+.15 : 1.;
  float pulse = pow(max(0., cos(th-uT*.55)), 60.)*4.;
  float depth = front > .5 ? 1. : .35;
  return vec3(.83,.97,.17)*(line*dash+glow+pulse*(line+glow))*alpha*depth;
}

void main(){
  vec2 sp = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  vec2 uv = sp/uRes;
  vec2 c = uP.xy+uMouse*7.*uDpr; float R = uP.z;
  vec3 col = vec3(.003,.005,.014);

  // faint nebula
  float neb = fbm(vec3(uv*vec2(2.2,1.6)+uMouse*.02, uT*.02));
  col += vec3(.2,.07,.38)*pow(neb, 3.2)*1.1 + vec3(0.,.16,.2)*pow(fbm(vec3(uv*3.+7., uT*.015)), 4.)*1.2;
  col += mix(gridStars(sp), warp(sp, c), smoothstep(.04, .35, uSpeed));

  vec3 Ld = normalize(vec3(.78, .42, mix(-.8, .2, uDawn)));
  vec2 sunDir = normalize(vec2(Ld.x, -Ld.y));
  vec2 q = (sp-c)/R; float rr = dot(q,q); float r = sqrt(rr);

  // atmosphere halo
  float side = clamp(dot(normalize(q+1e-5), sunDir)*.5+.5, 0., 1.);
  float lit = mix(.12, 1., pow(side, 2.2))*(.2+.8*uDawn);
  if(r > 1.){
    float hh = exp(-(r-1.)*22.)*.95+exp(-(r-1.)*5.)*.22;
    col += mix(vec3(.25,.55,1.), vec3(.55,.85,1.), side)*hh*lit;
  }

  // ring behind the planet
  col += ring(sp, c, 0., uRing.x, uRing.y, uRing.z, 46., uReveal);
  col += ring(sp, c, 0., uRing.x*1.28, uRing.y*1.5, uRing.z+.32, 0., uReveal*.45);

  if(r < 1.){
    float z = sqrt(max(0., 1.-rr));
    vec3 n = vec3(q.x, -q.y, z);
    vec3 p = n; p.yz = rot(p.yz, .41); p.xz = rot(p.xz, uT*.03+1.9);
    float e = (fbm(p*1.8)+.35*fbm(p*5.1+3.))/1.35;
    float lat = p.y;
    float ice = smoothstep(.8, .9, abs(lat)+(fbm(p*8.)-.5)*.18);
    float land = smoothstep(.488, .5, e);
    float coast = smoothstep(.41, .488, e);
    vec3 ocean = mix(vec3(.004,.025,.09), vec3(.02,.12,.28), coast);
    float dry = smoothstep(.42, .62, fbm(p*3.1+11.))*(1.-smoothstep(.25, .6, abs(lat)));
    vec3 green = mix(vec3(.04,.13,.05), vec3(.12,.21,.07), fbm(p*9.));
    vec3 ground = mix(green, vec3(.52,.4,.23), dry);
    ground = mix(ground, vec3(.3,.27,.24), smoothstep(.6, .7, e));
    vec3 surf = mix(mix(ocean, ground, land), vec3(.92,.95,1.), ice);
    vec3 pc = p; pc.xz = rot(pc.xz, uT*.012);
    float cl = smoothstep(.5, .74, fbm(pc*3.3+vec3(0., 0., uT*.01)))*.92;
    float ndl = dot(n, Ld);
    float day = smoothstep(-.1, .28, ndl);
    float diff = max(ndl, 0.);
    vec3 Hh = normalize(Ld+vec3(0., 0., 1.));
    float spec = pow(max(dot(n, Hh), 0.), 70.)*(1.-land)*(1.-ice)*(1.-cl);
    vec3 dayc = surf*(.06+1.3*diff)+vec3(1.,.95,.85)*spec*1.3;
    dayc = mix(dayc, vec3(1.)*(.08+1.12*diff), cl);
    float city = smoothstep(.62, .9, vn(p*190.)*vn(p*41.+4.)*2.6)*smoothstep(.5,.56,e)*(1.-ice);
    vec3 nightc = surf*.012+vec3(1.,.7,.35)*city*.9*(1.-cl*.85);
    vec3 pcol = mix(nightc, dayc, day);
    pcol += vec3(1.,.45,.2)*exp(-pow(ndl*14., 2.))*.1*day*(1.-cl*.5);
    float fres = pow(1.-z, 2.4);
    pcol += vec3(.25,.55,1.)*fres*(.1+1.4*smoothstep(-.3, .5, ndl));
    col = mix(col, pcol, smoothstep(1., 1.-1.5/R, r));
  }

  // ring in front of the planet
  col += ring(sp, c, 1., uRing.x, uRing.y, uRing.z, 46., uReveal);
  col += ring(sp, c, 1., uRing.x*1.28, uRing.y*1.5, uRing.z+.32, 0., uReveal*.45);

  // the sun breaking over the limb
  vec2 sun = c+sunDir*R*1.01;
  vec2 ds = sp-sun; float dl = length(ds)/R;
  float flare = uDawn*(1.-.4*smoothstep(.75, 1., uDawn));
  col += vec3(1.,.97,.86)*exp(-dl*10.)*1.5*flare;
  col += vec3(.83,.97,.17)*exp(-dl*2.4)*.16*flare;
  col += vec3(.75,.95,1.)*exp(-abs(ds.y)/(2.2*uDpr))*exp(-abs(ds.x)/(uRes.x*.3))*.8*flare;
  vec2 axis = c-sun;
  for(int i=1; i<4; i++){
    vec2 gp = sun+axis*(.7+float(i)*.5);
    float gd = length(sp-gp)/R;
    col += vec3(.55,.95,.35)*exp(-pow((gd-.06*float(i))*35., 2.))*.07*flare;
  }

  col = 1.-exp(-col*1.15);
  col *= smoothstep(0., .7, uT);
  col += (h21(sp+fract(uT)*100.)-.5)*.012;
  o = vec4(col, 1.);
}`;
