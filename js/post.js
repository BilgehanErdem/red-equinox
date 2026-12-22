import * as THREE from 'three';
import { NOISE, V } from './util.js';

const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

// HDR chain: scene > atmosphere (fog, ground mist) > bloom + sun shafts > grade.
export class Post {
  constructor(r) {
    this.r = r; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.main = rt({ depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.hdr = rt(); this.b = [0, 1, 2, 3, 4, 5].map(() => rt()); this.rays = rt(); this.rays2 = rt();
    const mk = (u, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, depthTest: false, depthWrite: false, ...o });
    this.mAtm = mk({ t: null, d: null, inv: new THREE.Matrix4(), cam: V(), sun: V(), sunC: new THREE.Color(), fog: new THREE.Color(), dens: 0.01, mist: 0.5, time: 0, ink: 0, inkC: new THREE.Color('#d8140c'), inkF: new THREE.Color(0.004, 0.004, 0.004), inkL: new THREE.Color(1.3, 0.95, 0.8) }, NOISE + `
      uniform sampler2D t,d;uniform mat4 inv;uniform vec3 cam,sun,sunC,fog,inkC,inkF,inkL;uniform float dens,mist,time,ink;
      void main(){vec3 c=min(texture2D(t,u).rgb,vec3(40.));float z=texture2D(d,u).r;vec4 w=inv*vec4(u*2.-1.,z*2.-1.,1.);vec3 p=w.xyz/w.w;vec3 v=p-cam;float l=length(v);vec3 rd=v/l;
        float sd=max(dot(rd,sun),0.);
        if(z<.99999){
          float f=1.-exp(-pow(l*dens,1.35));
          float n=.55+.9*vn(p.xz*.11+vec2(time*.16,time*.3))*vn(p.xz*.37-time*.2+p.y);
          float m=exp(-max(p.y,0.)*.75)*smoothstep(7.,34.,l)*mist*n;
          vec3 fc=fog*.85+sunC*(pow(sd,5.)*.55+pow(sd,24.)*.6);
          c=mix(c,fc,clamp(max(f,m),0.,.96));
        }
        if(ink>0.){float near=z<.99999?smoothstep(26.,15.,l):0.;float lum=dot(c,vec3(.3,.5,.2));
          float g=vn(gl_FragCoord.xy*vec2(.012,.09))*.35;vec3 bg=inkC*(1.05-g)+smoothstep(2.6,5.,lum)*inkL*.9;
          vec3 fgc=inkF+smoothstep(1.4,4.,lum)*inkL;c=mix(c,mix(bg,fgc,near),ink);}
        gl_FragColor=vec4(c==c?c:vec3(0.),1.);}`);
    this.mDown = mk({ t: null, px: new THREE.Vector2(), th: 0 }, `uniform sampler2D t;uniform vec2 px;uniform float th;
      void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(t,u+o*px).rgb*.1875;}
       if(th>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-th,0.)/max(l,1e-4);c=min(c,vec3(9.));}gl_FragColor=vec4(c,1.);}`);
    this.mUp = mk({ t: null, px: new THREE.Vector2(), k: 1 }, `uniform sampler2D t;uniform vec2 px;uniform float k;
      void main(){vec3 c=texture2D(t,u).rgb*4.;c+=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*2.;
       c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+px*vec2(1.,-1.)).rgb+texture2D(t,u+px*vec2(-1.,1.)).rgb;gl_FragColor=vec4(c/16.*k,1.);}`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mRay = mk({ t: null, d: null, s: new THREE.Vector2(), k: 0, first: 1, len: 0.5 }, `uniform sampler2D t,d;uniform vec2 s;uniform float k,first,len;
      float h(vec2 p){return fract(52.9829*fract(dot(p,vec2(.06711,.005837))));}
      void main(){vec2 st=(s-u)*len/14.;vec2 p=u;vec3 a=vec3(0.);float w=1.;
       for(int i=0;i<14;i++){vec3 c=first>.5?texture2D(t,p).rgb*step(.99999,texture2D(d,p).r):texture2D(t,p).rgb;if(first>.5)c=min(max(c-.45,0.),vec3(2.2));a+=c*w;w*=.94;p+=st;}
       gl_FragColor=vec4(a/14.*(first>.5?k:1.),1.);}`);
    this.mOut = mk({ t: null, b: null, ry: null, expo: 1, ca: 0, blur: 0, desat: 0, hurt: 0, flash: 0, time: 0, grade: V(1, 1, 1), asp: 1 }, `uniform sampler2D t,b,ry;uniform float expo,ca,blur,desat,hurt,flash,time,asp;uniform vec3 grade;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){vec2 q=u-.5;float r2=dot(q*vec2(asp,1.),q*vec2(asp,1.))/(asp*asp*.25+.25);vec2 o=q*(ca*.02+.0012*r2);vec3 c;
       c=vec3(texture2D(t,u-o).r,texture2D(t,u).g,texture2D(t,u+o).b);
       if(blur>.001){float j=h(gl_FragCoord.xy+time);for(int i=1;i<9;i++)c+=texture2D(t,u-q*blur*(float(i)+j)*.022*smoothstep(0.,.4,r2)).rgb;c/=9.;}
       c+=texture2D(b,u).rgb*.085+texture2D(ry,u).rgb*.26;
       c*=expo*grade;c=aces(c);
       float l=dot(c,vec3(.25,.6,.15));c=mix(c,vec3(l),desat);c=mix(vec3(l),c,1.08);
       c=mix(c,c*c*(3.-2.*c),.32);
       c*=1.-.5*smoothstep(.25,1.05,r2);c=mix(c,vec3(.5,.01,.0)*(.25+l),hurt*smoothstep(.12,.85,r2));c+=flash;
       c=pow(max(c,0.),vec3(1./2.2));c+=(h(gl_FragCoord.xy+fract(time)*97.)-.5)*.032;gl_FragColor=vec4(c,1.);}`);
    this.ink = 0; this.ca = 0; this.blur = 0; this.desat = 0; this.hurt = 0; this.flash = 0; this.sunV = V(); this.shafts = true;
  }
  setInk(bg = '#d8140c', fg = '#010101', hi = null) { const A = this.mAtm.uniforms; A.inkC.value.set(bg); A.inkF.value.set(fg); if (hi) A.inkL.value.set(hi); else A.inkL.value.setRGB(1.3, 0.95, 0.8); }
  resize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h); this.hdr.setSize(w, h); let x = w, y = h; for (const b of this.b) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); b.setSize(x, y); }
    this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); this.rays2.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  pass(m, out, clear = true) { this.quad.material = m; const r = this.r; r.setRenderTarget(out); r.autoClear = clear; r.render(this.scene, this.cam); r.autoClear = true; }
  render(scene, camera, world, time) {
    const r = this.r, t = world.theme, A = this.mAtm.uniforms;
    r.setRenderTarget(this.main); r.render(scene, camera);
    A.t.value = this.main.texture; A.d.value = this.main.depthTexture; A.inv.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(); A.cam.value.setFromMatrixPosition(camera.matrixWorld);
    A.sun.value.copy(world.sky.u.uSunDir.value); A.sunC.value.copy(t.sunCol); A.fog.value.copy(world.fogC || t.fog); A.dens.value = t.fogD * (1 + (world.fogK || 0) * 2.5); A.sunC.value.multiplyScalar(1 - (world.fogK || 0)); A.mist.value = t.mist; A.time.value = time; A.ink.value = this.ink;
    this.pass(this.mAtm, this.hdr);
    let src = this.hdr; const D = this.mDown.uniforms, Up = this.mUp.uniforms;
    this.b.forEach((b, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.th.value = i ? 0 : 0.95; this.pass(this.mDown, b); src = b; });
    for (let i = this.b.length - 1; i > 0; i--) { Up.t.value = this.b[i].texture; Up.px.value.set(1 / this.b[i].width, 1 / this.b[i].height); Up.k.value = 0.9; this.pass(this.mUp, this.b[i - 1], false); }
    // sun shafts
    const s = this.sunV.copy(A.sun.value).multiplyScalar(500).add(A.cam.value).project(camera), fwd = camera.getWorldDirection(V()).dot(A.sun.value), k = this.shafts ? Math.max(0, Math.min(1, fwd * 2.2 - 0.5)) * (1 - this.ink) * (1 - (world.fogK || 0)) * (world.index === 1 ? 0.6 : 1) : 0;
    const R = this.mRay.uniforms; R.k.value = k; R.s.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); R.first.value = 1; R.len.value = 0.85; R.t.value = this.hdr.texture; R.d.value = this.main.depthTexture; this.pass(this.mRay, this.rays);
    R.first.value = 0; R.len.value = 0.061; R.t.value = this.rays.texture; this.pass(this.mRay, this.rays2);
    const O = this.mOut.uniforms; O.t.value = this.hdr.texture; O.b.value = this.b[0].texture; O.ry.value = this.rays2.texture; O.expo.value = t.expo; O.ca.value = this.ca; O.blur.value = this.blur; O.desat.value = this.desat; O.hurt.value = this.hurt; O.flash.value = this.flash; O.time.value = time % 10; O.grade.value.set(...t.grade); O.asp.value = this.w / this.h;
    this.pass(this.mOut, null);
  }
}
