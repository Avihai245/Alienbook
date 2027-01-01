// Soft dark where things meet: under cars, in door frames, at the foot of a wall. It is worked out from the picture's own
// depth, at half size, and laid over the picture before the glow.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const VERT = "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }";
const SEE = `uniform sampler2D tD; uniform mat4 uInv; uniform vec2 uNF; varying vec2 u;
float far(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec3 at(vec2 p){ vec2 S=vec2(textureSize(tD,0)); ivec2 i=clamp(ivec2(p*S),ivec2(0),ivec2(S)-1); p=(vec2(i)+.5)/S; float d=texelFetch(tD,i,0).r; vec4 q=uInv*vec4(p*2.-1.,d*2.-1.,1.); return q.xyz/q.w; }
`;
const N = 11;
export class Occlude extends Pass {
  private half: THREE.WebGLRenderTarget; private look: FullScreenQuad; private lay: FullScreenQuad; private a: THREE.ShaderMaterial; private b: THREE.ShaderMaterial;
  constructor(private cam: THREE.PerspectiveCamera) {
    super(); this.half = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, uInv: { value: cam.projectionMatrixInverse }, uNF: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, vertexShader: VERT, fragmentShader: SEE + `uniform vec2 uPx; uniform float uK;
void main(){ vec2 w=clamp((floor(u/uPx-.01)+.5)*uPx,uPx*2.6,1.-uPx*2.6); float d=texture2D(tD,w).r, z=far(d); if(z>140.){ gl_FragColor=vec4(1.,z,0.,1.); return; } vec3 p=at(w);
 vec2 e=uPx*2.; vec3 l=p-at(w-vec2(e.x,0.)), r=at(w+vec2(e.x,0.))-p, t=at(w+vec2(0.,e.y))-p, b=p-at(w-vec2(0.,e.y)); vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
 vec2 c4=mod(floor(gl_FragCoord.xy),4.); float g=(c4.x+c4.y*4.)*.3927, jr=fract((c4.y+c4.x*4.)*.618034), s=0.;
 for(int i=0;i<${N};i++){ float k=(float(i)+jr)/${N}., a=g+float(i)*2.39996, R=mix(.1,1.7,k*k*.55+k*.45); vec2 o=vec2(cos(a),sin(a))*min(R*uK/z,.22); vec2 to=w+vec2(o.x,o.y*uPx.y/uPx.x); if(to.x<0.||to.y<0.||to.x>1.||to.y>1.) continue; vec3 v=at(to)-p; float q=dot(v,v); s+=max(0.,dot(v,n)-.012-z*.0022)/(q+.02)*sqrt(q)*(1.-smoothstep(R*.7,R*1.5,sqrt(q)))*(1.35-k*.9); }
 gl_FragColor=vec4(mix(clamp(1.-s*(3.4/${N}.),0.,1.),1.,smoothstep(70.,140.,z)),z,0.,1.); }` });
    this.b = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tA: { value: this.half.texture }, tD: { value: null }, uInv: this.a.uniforms.uInv, uNF: this.a.uniforms.uNF, uPx: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: SEE + `uniform sampler2D tC,tA; uniform vec2 uPx;
void main(){ vec4 c=texture2D(tC,u); float z=far(texture2D(tD,u).r), s=0., w=0.; if(z<140.) for(int i=-2;i<2;i++) for(int j=-2;j<2;j++){ vec2 q=texture2D(tA,u+(vec2(i,j)+.5)*uPx).rg; float k=exp(-abs(q.g-z)/(.05+z*.02)); s+=q.r*k; w+=k; }
 float a=w>.001?s/w:1., y=dot(c.rgb,vec3(.3,.59,.11)); a=mix(pow(a,1.7),1.,smoothstep(.9,2.6,y)*.75); gl_FragColor=vec4(c.rgb*mix(vec3(a),vec3(1.),(1.-a)*.16*vec3(1.,.55,.3)),c.a); }` });
    this.look = new FullScreenQuad(this.a); this.lay = new FullScreenQuad(this.b);
  }
  override setSize(w: number, h: number) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.a.uniforms.uPx.value.set(1 / w, 1 / h); this.b.uniforms.uPx.value.set(1 / a, 1 / b); }
  override render(gl: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const c = this.cam; this.a.uniforms.uNF.value.set(c.near, c.far); this.a.uniforms.uK.value = 0.5 / (Math.tan((c.fov * Math.PI) / 360) * c.aspect); this.a.uniforms.tD.value = this.b.uniforms.tD.value = read.depthTexture; this.b.uniforms.tC.value = read.texture;
    gl.setRenderTarget(this.half); this.look.render(gl); gl.setRenderTarget(this.renderToScreen ? null : write); this.lay.render(gl);
  }
  override dispose() { this.half.dispose(); this.a.dispose(); this.b.dispose(); this.look.dispose(); this.lay.dispose(); }
}
