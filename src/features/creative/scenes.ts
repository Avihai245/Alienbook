// Living pictures for the sound sessions, drawn by the viewer's own graphics card (one fragment shader each), so they
// never end, never buffer and weigh nothing to load. Everything moves slowly and nothing flashes.
// Uniforms: r = canvas size, t = seconds, l = sound level (0 to 1), b = breath (0 out, 1 in), c = the track's colour.

export type SceneKey = "aurora" | "ocean" | "nebula" | "dawn" | "flame" | "eye" | "lotus";
export const SCENES: { key: SceneKey; label: string }[] = [
  { key: "aurora", label: "Aurora" }, { key: "ocean", label: "Ocean" }, { key: "nebula", label: "Nebula" }, { key: "dawn", label: "Sunrise" },
  { key: "flame", label: "Candle" }, { key: "eye", label: "Third eye" }, { key: "lotus", label: "Lotus" },
];

export const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const HEAD = `precision highp float;uniform vec2 r;uniform float t,l,b;uniform vec3 c;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float st(vec2 p,float d){vec2 i=floor(p),f=fract(p)-.5;float k=h(i);if(k<d)return 0.;vec2 o=vec2(h(i+3.1),h(i+7.7))-.5;float m=length(f-o*.7);return smoothstep(.09,0.,m)*(k-d)/(1.-d)*(.75+.25*sin(t*.6+k*90.));}
float stars(vec2 u){return st(u*22.,.86)+.7*st(u*41.+9.,.88)+.45*st(u*73.+4.,.9);}
vec3 fin(vec3 x,vec2 u){x*=1.-.28*dot(u,u);x=1.-exp(-x*1.35);x+=(h(gl_FragCoord.xy+fract(t))-.5)/200.;return x;}
`;
const body = (s: string) => HEAD + "void main(){vec2 u=(gl_FragCoord.xy-.5*r)/min(r.x,r.y);vec2 q=gl_FragCoord.xy/r;vec3 x=vec3(0.);" + s + "gl_FragColor=vec4(fin(x,u),1.);}";

export const FRAG: Record<SceneKey, string> = {
  // Curtains of light over a mountain lake
  aurora: body(`
    float hz=.3;vec2 v=u;float sky=q.y;bool lake=q.y<hz;if(lake){sky=2.*hz-q.y;v.x+=.012*sin(q.y*190.+t*.9)*(hz-q.y)*6.;}
    x=mix(vec3(.012,.03,.07),vec3(.004,.008,.03),sky);x+=stars(vec2(u.x,sky))*smoothstep(.35,.6,sky)*.9;
    for(int i=0;i<4;i++){float f=float(i);float w=fb(vec2(v.x*1.1+f*3.7+t*.02,t*.035+f))*1.1;float base=.4+f*.075+(w-.5)*.42;float d=sky-base;
      float ray=.55+.45*n(vec2(v.x*22.+w*9.+f*20.,t*.22));float cu=smoothstep(0.,.035,d)*exp(-d*(5.5-f*.6))*ray*(.55+.6*n(vec2(v.x*2.3-t*.05,f*8.)));
      vec3 g=mix(c,vec3(.12,1.,.55),.55);g=mix(g,vec3(.55,.2,.95),smoothstep(.05,.42,d));x+=g*cu*(.62+.35*l+.12*b);}
    float m=.36+.11*fb(vec2(u.x*2.1+3.,1.))+.035*n(vec2(u.x*11.,3.))-.05;x=mix(x,mix(vec3(.006,.012,.022),vec3(.015,.04,.05),smoothstep(m-.1,m,sky)*.5),smoothstep(m+.002,m-.002,sky));
    if(lake)x=x*.55+vec3(.002,.008,.014);`),
  // A moon path on slow water
  ocean: body(`
    float hz=.06;vec2 mo=vec2(0.,.27);vec3 tint=mix(vec3(.25,.45,.85),c,.35);
    if(u.y>hz){x=mix(vec3(.03,.075,.16),vec3(.006,.012,.04),smoothstep(hz,.6,u.y));x+=stars(u+vec2(t*.0012,0.))*.8;
      float d=length(u-mo);x+=vec3(.95,.93,.85)*smoothstep(.082,.078,d)*(.72+.3*fb(u*17.));x+=tint*.055/(d+.06);float cl=smoothstep(.5,.85,fb(vec2(u.x*1.6+t*.012,u.y*5.)));x=mix(x,tint*.14,cl*.5);}
    else{float z=.09/(hz-u.y+.012);z+=.3;vec2 w=vec2(u.x*z*7.,z*6.-u.y*24.);float a=fb(w+vec2(t*.09,t*.32))+.5*fb(w*2.3-vec2(t*.12,-t*.24));
      float k=exp(-pow(u.x/(.05+.42*(hz-u.y)),2.));float gl=smoothstep(.78,1.1,a+k*.25);x=mix(vec3(.022,.06,.13),vec3(.004,.012,.03),smoothstep(0.,.6,hz-u.y));
      x+=tint*.12*smoothstep(.55,1.,a);x+=vec3(.95,.92,.82)*gl*k*(.75+.35*l);x+=tint*.1*exp(-(hz-u.y)*22.);}`),
  // Gas and stars, drifting
  nebula: body(`
    float a=t*.006;vec2 v=mat2(cos(a),-sin(a),sin(a),cos(a))*u*(1.25-.06*b);vec2 s=v*1.7+vec2(t*.011,0.);
    vec2 w=vec2(fb(s+t*.012),fb(s+5.2-t*.01));float f=fb(s+w*2.1);float g=fb(s*1.9-w*1.3+9.);
    x=vec3(.006,.007,.022);x+=mix(vec3(.10,.12,.42),c,.45)*pow(f,2.4)*2.3;x+=vec3(.85,.25,.5)*pow(g,4.2)*2.1*w.x;x+=vec3(.2,.75,.85)*pow(max(0.,f*w.y*1.5),3.4)*1.5;
    x*=.62+.5*smoothstep(.95,.1,length(v))+.22*l;x*=.45+.75*smoothstep(.25,.62,fb(s*2.6+20.));x+=stars(v)*1.15;
    float core=length(v-vec2(.08,.03));x+=mix(vec3(1.,.9,.8),c,.3)*.014/(core*core+.028);`),
  // The sun coming up behind slow cloud
  dawn: body(`
    float rise=-.09+.05*sin(t*.02);vec2 sn=vec2(0.,rise);float d=length(u-sn);
    x=mix(vec3(.98,.46,.2),vec3(.16,.13,.36),smoothstep(-.25,.5,u.y));x=mix(x,vec3(.05,.06,.2),smoothstep(.3,.8,u.y));
    x+=vec3(1.,.72,.36)*.1/(d+.09)*(.85+.25*l+.12*b);x+=vec3(1.,.93,.75)*smoothstep(.125,.118,d)*1.2;
    float an=atan(u.y-sn.y,u.x-sn.x);x+=vec3(1.,.7,.35)*.1*n(vec2(an*7.,t*.05))*smoothstep(.9,.1,d);
    for(int i=0;i<4;i++){float f=float(i);float y=-.03-f*.125;float e=y+.13*(fb(vec2(u.x*(1.5+f*.35)+t*(.013+.007*f)+f*9.,f*3.+t*.012))-.35);float k=smoothstep(e+.02,e-.05,u.y);
      vec3 cl=mix(vec3(.98,.55,.38),vec3(.15,.1,.26),f*.27+.12);cl+=vec3(1.,.6,.3)*.35*smoothstep(.07,0.,abs(u.y-e))*exp(-abs(u.x)*1.6)*(1.-f*.2);x=mix(x,cl,k*.97);}
    x*=.8;`),
  // One candle in the dark, for steady gazing
  flame: body(`
    vec2 v=u-vec2(0.,-.1);float sw=(n(vec2(t*.55,1.))-.5)*.05+(n(vec2(t*1.4,4.))-.5)*.018;v.x-=sw*smoothstep(0.,.34,v.y);
    float hh=.29+.018*n(vec2(t*.9,8.))+.02*l;float y=v.y/hh;float w=.062*sqrt(max(0.,y+.06))*pow(max(0.,1.-y),.72)*1.9;float f=smoothstep(w,w*.35,abs(v.x))*step(-.06,y)*step(y,1.);
    float d=length((u-vec2(0.,.03))*vec2(1.,.8));x=vec3(.012,.006,.008);x+=mix(vec3(1.,.42,.1),c,.25)*(.028/(d*d+.055))*(.8+.12*b);
    x+=vec3(1.,.55,.14)*f*1.5+vec3(1.,.85,.5)*f*smoothstep(.0,.35,y)*smoothstep(1.,.45,y)*1.5;x=mix(x,vec3(.08,.16,.6),f*smoothstep(.17,.0,y)*.75);
    float wk=smoothstep(.0045,.002,abs(u.x))*step(-.122,u.y)*step(u.y,-.068);x=mix(x,vec3(.05,.02,.01),wk);
    if(u.y<-.12){float e=smoothstep(.072,.068,abs(u.x));float sh=.35+.65*sqrt(max(0.,1.-pow(u.x/.074,2.)));vec3 wax=vec3(.95,.72,.48)*sh*(.09+1.25*exp((u.y+.12)*8.5));x=mix(x,wax,e*step(-.62,u.y));}`),
  // An iris that opens with the breath
  eye: body(`
    float d=length(u),a=atan(u.y,u.x);x=vec3(.008,.005,.02)+stars(u*1.1)*.55;float lid=.30+.05*b;float up=lid*(1.-pow(abs(u.x)/.74,2.));float in1=smoothstep(.006,-.012,abs(u.y)-up)*step(abs(u.x),.74);
    float R=.235;float P=.075+.028*b+.018*l;float wob=fb(vec2(a*2.6+sin(a*3.),d*7.-t*.05));float fib=n(vec2(a*38./6.2832*6.2832,d*9.+wob*5.))*.6+n(vec2(a*80.,d*4.))*.4;
    vec3 ir=mix(c*.55+vec3(.02,.0,.08),mix(c,vec3(1.,.82,.4),.55),smoothstep(R,P,d))*(.35+1.25*fib*wob*1.7);ir*=smoothstep(R+.008,R-.025,d);ir+=vec3(1.,.8,.4)*.5*smoothstep(.03,0.,abs(d-P-.012))*(.5+.5*fib);
    vec3 e=mix(vec3(.05,.04,.1)+c*.07,ir,smoothstep(R+.01,R-.004,d));e*=smoothstep(P-.006,P+.012,d);vec2 g=u-vec2(-.06,.085);e+=vec3(.9,.95,1.)*smoothstep(.026,.012,length(g*vec2(1.,1.4)))*.75;
    e*=.4+.6*smoothstep(0.,.13,up-abs(u.y));x=mix(x,e,in1);x+=mix(c,vec3(1.,.85,.5),.45)*.0042/(abs(abs(u.y)-up)+.005)*step(abs(u.x),.74)*(.5+.4*l)*smoothstep(.74,.5,abs(u.x));
    float ray=pow(n(vec2(a*9.,t*.09)),2.);x+=c*ray*.55*(1.-in1)*smoothstep(.25,.45,d)*smoothstep(1.,.4,d)*(.55+.5*b);`),
  // A flower of light that opens on the in-breath
  lotus: body(`
    float d=length(u),a=atan(u.y,u.x);x=vec3(.01,.008,.026)+stars(u*.9)*.4;x+=c*.03/(d*d+.09)*(.7+.6*b);
    for(int i=0;i<5;i++){float f=float(i);float m=6.+2.*f;float ro=t*.018*(mod(f,2.)<.5?1.:-1.)+f*.26;float R=(.13+.088*f)*(.72+.34*b);float s=6.28318/m;float aa=mod(a+ro+s*.5,s)-s*.5;
      vec2 p=vec2(cos(aa),sin(aa))*d;float k=p.x/R;float j=clamp(k,0.,1.);float w=.93*R*tan(s*.5)*j*pow(1.-j*j*j,.75);float e=w-abs(p.y);float on=step(0.,k)*step(k,1.);
      float fill=smoothstep(0.,.03,e)*on;vec3 g=mix(vec3(1.,.86,.66),mix(c,vec3(.45,.25,.95),f*.2),clamp(k*.75+f*.1,0.,1.));x+=g*fill*(.10+.2*k)*(1.-f*.12);x+=g*.0021/(abs(e)+.0045)*on*(.55+.35*l)*(1.-f*.1);}
    x+=vec3(1.,.9,.7)*.0035/(d*d+.0035)*(.7+.4*b);`),
};
