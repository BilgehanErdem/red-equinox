import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, NOISE, V, M, seeded, noise2, smooth, lerp, clamp, rnd } from './util.js';

export const ARENA = 16;

const C = (h) => new THREE.Color(h);
export const THEMES = [
  { // Dusk
    sun: [0.02, 0.1, 1], light: [0.35, 0.5, 1], sunCol: C('#ff9a55'), sunI: 4.2, disc: 0.105, eclipse: 0,
    top: C('#27204f'), mid: C('#a83a52'), hor: C('#ff9e5e'), fog: C('#a8485c'), fogD: 0.011, hemi: [C('#8f7fd6'), C('#4a2c2c'), 1.05],
    cloud: 0.55, stars: 0.25, snow: 0, wet: 0, tint: C('#a08a3c'), leaf: C('#ff4a26'), weather: 0, wind: 1, expo: 0.92, mist: 0.55, grade: [1.05, 0.98, 0.94], lamp: 6,
  },
  { // Storm night
    sun: [-0.35, 0.36, 1], light: [-0.5, 0.8, 0.9], sunCol: C('#8fb8e6'), sunI: 2.3, disc: 0.06, eclipse: 0,
    top: C('#050b18'), mid: C('#10283b'), hor: C('#2f5a68'), fog: C('#1d3d4a'), fogD: 0.017, hemi: [C('#54809c'), C('#142026'), 0.95],
    cloud: 1.0, stars: 0, snow: 0, wet: 1, tint: C('#4a7a62'), leaf: C('#a02a30'), weather: 1, wind: 2.3, expo: 1.12, mist: 0.7, grade: [0.93, 1.0, 1.08], lamp: 14,
  },
  { // Eclipse snow
    sun: [0.0, 0.3, 1], light: [0.3, 0.75, 1], sunCol: C('#ffd9cf'), sunI: 2.5, disc: 0.12, eclipse: 1,
    top: C('#3a3547'), mid: C('#a58f9a'), hor: C('#e6cfca'), fog: C('#a8929e'), fogD: 0.0105, hemi: [C('#b9b6dc'), C('#7d6f7c'), 0.85],
    cloud: 0.6, stars: 0.15, snow: 1, wet: 0.2, tint: C('#9a948a'), leaf: C('#c8202c'), weather: 2, wind: 0.8, expo: 0.76, mist: 0.38, grade: [1.03, 0.98, 1.0], lamp: 6,
  },
];

export const heightAt = (x, z) => {
  const r = Math.hypot(x, z);
  return smooth(20, 85, r) * (noise2(x * 0.045 + 9, z * 0.045) * 13 - 3.5) + smooth(17, 24, r) * (noise2(x * 0.2, z * 0.2) - 0.5) * 0.7;
};

/* ---------- sky ---------- */
function makeSky() {
  const u = {
    uTime: U.uTime, uSunDir: { value: V(0, 0.2, 1) }, uSunCol: { value: C('#fff') }, uTop: { value: C('#fff') }, uMid: { value: C('#fff') }, uHor: { value: C('#fff') },
    uDisc: { value: 0.1 }, uEcl: { value: 0 }, uCloud: { value: 0.5 }, uStars: { value: 0 }, uEnv: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 }, uVoid: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: NOISE + `varying vec3 vD;uniform float uTime,uDisc,uEcl,uCloud,uStars,uEnv,uFlash,uRage;uniform vec4 uVoid;uniform vec3 uSunDir,uSunCol,uTop,uMid,uHor;
    float ridge(vec2 c,float f){float n=vn(c*f)*.6+vn(c*f*2.7+7.)*.28+vn(c*f*7.+3.)*.12;return n;}
    void main(){
      vec3 d=normalize(vD);float h=d.y;
      vec3 c=mix(uHor,uMid,smoothstep(-.02,.3,h));c=mix(c,uTop,smoothstep(.18,.85,h));
      float ang=acos(clamp(dot(d,uSunDir),-1.,1.));
      float glow=exp(-ang*4.2)*.85+exp(-ang*11.)*1.3;
      c+=uSunCol*glow*(1.-uEcl*.35);
      if(uStars>0.&&h>0.){vec2 sp=d.xz/(h+.4)*90.;float s=step(.985,hash(floor(sp)))*smoothstep(.16,.02,length(fract(sp)-.5))*hash(floor(sp)+9.);c+=s*uStars*smoothstep(.1,.6,h)*vec3(1.6);}
      // sun, or a black sun with a corona
      float disc=smoothstep(uDisc,uDisc-.004,ang);
      vec3 sunc=uSunCol*mix(9.,2.2,uEnv)*(1.-.25*smoothstep(-.1,.1,d.y-uSunDir.y));
      if(uEcl>.5){
        vec3 rt=normalize(cross(vec3(0,1,0),uSunDir)),up=cross(uSunDir,rt);float a=atan(dot(d,up),dot(d,rt));
        float ray=.55+.45*vn(vec2(a*7.+uTime*.05,uTime*.12))*vn(vec2(a*17.,3.));
        float cor=exp(-max(ang-uDisc,0.)*mix(26.,13.,ray))*step(uDisc-.003,ang);
        c+=mix(vec3(1.5,.75,.62),vec3(3.4,.35,.18),uRage)*cor*2.4*ray;
        c=mix(c,vec3(.012,.008,.014),disc);
        c+=vec3(5.,2.2,1.5)*smoothstep(.006,0.,abs(ang-uDisc))*(1.-uEnv);
      } else c=mix(c,sunc,disc);
      // clouds
      if(h>.01){vec2 p=d.xz/(h+.22);float t=uTime*.012;
        float n=fbm(p*1.5+vec2(t,t*.4)+fbm(p*2.+t)*.9);
        float dens=smoothstep(.62-uCloud*.32,.98-uCloud*.3,n)*smoothstep(.01,.16,h);
        vec3 lit=mix(uMid*.55+uTop*.35,uHor*1.15+uSunCol*exp(-ang*2.6)*1.5,smoothstep(.35,.95,1.-n+exp(-ang*3.)*.7));
        c=mix(c,lit,dens*.82*(1.-disc*.75));
        c+=uFlash*dens*vec3(1.8,2.3,3.2)*(.4+vn(p*3.));}
      c+=uFlash*vec3(.25,.35,.5);
      // four mountain ranges fading into haze
      vec2 ci=normalize(d.xz+1e-5);float val=mix(.3,1.,smoothstep(.06,.62,acos(clamp(dot(ci,normalize(uSunDir.xz)),-1.,1.))));
      for(int i=0;i<4;i++){float f=float(i);
        float hh=.165-f*.036+ridge(ci+f*13.7,2.6+f*1.4)*(.13-f*.022)-.05;hh*=val;
        float mm=smoothstep(0.,.0022+.001*f,hh-h);
        vec3 far=mix(uHor,uMid,.45);vec3 dk=mix(uTop*.55,uMid*.2,.35);
        vec3 mc=mix(far,dk,.22+f*.23);mc=mix(mc,uHor+uSunCol*exp(-ang*3.)*.35,smoothstep(.1,-.02,h-.01*f)*.75);
        c=mix(c,mc,mm);}
      c=mix(c,uVoid.rgb*(.55+.45*smoothstep(-.1,.6,h)),uVoid.a);
      gl_FragColor=vec4(c,1.);
    }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10;
  return { mesh: s, u };
}

/* ---------- swaying foliage material ---------- */
function foliage(o) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: !!o.vc, side: THREE.DoubleSide });
  const f = (n) => n.toFixed(3);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); const tint = o.leaf ? U.uLeaf : U.uTint; s.uniforms.uTintX = tint;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aH;varying float vH;uniform float uTime,uWind;uniform vec3 uP0,uP1;uniform vec4 uWave;` + NOISE)
      .replace('#include <project_vertex>', `
      vH=aH;vec4 wpos=modelMatrix*instanceMatrix*vec4(transformed,1.);vec3 ro=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      float gust=vn(ro.xz*.09-vec2(.5,.9)*uTime*(.5+uWind*.35));float fl=sin(uTime*(2.2+uWind)+ro.x*1.7+ro.z*2.3+${o.leaf ? 'ro.y*3.' : '0.'});
      float k=aH*aH*${f(o.bend)};
      wpos.xz+=vec2(.45,.8)*k*uWind*(gust*1.1+fl*.13);wpos.y-=k*uWind*gust*.35;
      ${o.leaf ? '' : `for(int i=0;i<2;i++){vec3 P=i==0?uP0:uP1;vec2 q=ro.xz-P.xz;float l=length(q);float pu=smoothstep(.95,.1,l)*(1.-smoothstep(.3,1.2,P.y));wpos.xz+=normalize(q+1e-4)*pu*aH*.42;wpos.y-=pu*aH*aH*.3;}
      vec2 wq=ro.xz-uWave.xy;float wl=length(wq);float wv=exp(-pow((wl-uWave.z)*.9,2.))*uWave.w;wpos.xz+=normalize(wq+1e-4)*wv*aH*.8;wpos.y-=wv*aH*.25;`}
      vec4 mvPosition=viewMatrix*wpos;gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;uniform vec3 uTintX,uSunCol,uSunDir;uniform float uSnow,uWet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.leaf || !o.vc ? 'diffuseColor.rgb*=uTintX;' : ''}
        diffuseColor.rgb*=mix(${f(o.dark)},1.15,smoothstep(0.,.8,vH));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.82,.9),uSnow*${f(o.snow)}*smoothstep(.1,.75,vH));`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>', `
        vec3 vdir=normalize(-vViewPosition);vec3 sd=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);
        float tr=pow(saturate(dot(vdir,sd)),3.);
        outgoingLight+=diffuseColor.rgb*uSunCol*tr*vH*${f(o.trans)};
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fol' + JSON.stringify(o);
  return m;
}
const setH = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = fn(p.getX(i), p.getY(i), p.getZ(i)); g.setAttribute('aH', new THREE.BufferAttribute(a, 1)); return g; };

function stripGeo(pts, widths, color) { // flat ribbon through pts, facing sideways
  const pos = [], col = [], idx = [], nor = [], c = new THREE.Color(color), up = V(0, 1, 0), s = V();
  pts.forEach((p, i) => {
    const d = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(); s.crossVectors(d, Math.abs(d.y) > 0.9 ? V(0, 0, 1) : up).normalize().multiplyScalar(widths[i]);
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z); nor.push(0, 1, 0, 0, 1, 0); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
function lilyGeo() { // red spider lily: bare stem, recurved petals, long upswept stamens
  const parts = [stripGeo([V(0, 0, 0), V(0.01, 0.35, 0), V(0, 0.7, 0)], [0.012, 0.01, 0.009], '#2f4a1e'), stripGeo([V(0, 0, 0), V(0, 0.35, 0.01), V(0, 0.7, 0)], [0.012, 0.01, 0.009], '#2f4a1e').rotateY(1.57)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283, c = Math.cos(a), s = Math.sin(a), w = 0.9 + 0.2 * Math.sin(i * 5);
    const q = (r, y) => V(c * r * w, 0.7 + y, s * r * w);
    parts.push(stripGeo([q(0, 0), q(0.07, 0.075), q(0.145, 0.06), q(0.165, -0.015)], [0.007, 0.018, 0.015, 0.003], i % 2 ? '#a80812' : '#d81420'));
    if (i % 3 !== 2) { const a2 = a + 0.35, k = (r, y) => V(Math.cos(a2) * r, 0.7 + y, Math.sin(a2) * r); parts.push(stripGeo([k(0, 0), k(0.13, 0.03), k(0.2, 0.14)], [0.0035, 0.003, 0.004], '#e8412c')); }
  }
  return setH(mergeGeometries(parts), (x, y) => clamp(y / 0.75, 0, 1));
}

/* ---------- props ---------- */
const col = (g, h) => { const c = C(h), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const cyl = (r0, r1, h, x = 0, y = 0, z = 0, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s).translate(x, y, z);
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function toriiGeo() {
  const beam = (w, h, d, y, lift) => { const g = new THREE.BoxGeometry(w, h, d, 24, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2); p.setY(i, p.getY(i) + Math.pow(Math.abs(x), 3) * lift); } g.translate(0, y, 0); g.computeVertexNormals(); return g; };
  const leg = (s) => [new THREE.CylinderGeometry(0.42, 0.52, 9, 18).rotateZ(s * 0.035).translate(s * 3.7, 4.4, 0), new THREE.CylinderGeometry(0.68, 0.74, 0.9, 18).translate(s * 3.85, 0.35, 0)];
  return { red: mergeGeometries([...leg(1), ...leg(-1), beam(9.4, 0.5, 0.42, 7.1, 0), beam(11.2, 0.55, 0.7, 8.9, 0.42), box(0.6, 1.3, 0.3, 0, 8, 0)]), black: mergeGeometries([beam(12, 0.38, 1.05, 9.36, 0.55), new THREE.CylinderGeometry(0.7, 0.76, 0.5, 18).translate(3.86, 0.3, 0), new THREE.CylinderGeometry(0.7, 0.76, 0.5, 18).translate(-3.86, 0.3, 0)]) };
}
function treeGeo(R, size) {
  const parts = [], leaves = [];
  const grow = (p, d, len, r, depth) => {
    let q = p.clone(), dir = d.clone();
    const seg = depth > 3 ? 4 : 3;
    for (let i = 0; i < seg; i++) {
      dir.add(V(R() - 0.5, (R() - 0.35) * 0.5, R() - 0.5).multiplyScalar(0.55)).normalize();
      const n = q.clone().addScaledVector(dir, len / seg), r0 = lerp(r, r * 0.68, i / seg), r1 = lerp(r, r * 0.68, (i + 1) / seg);
      const g = new THREE.CylinderGeometry(r1, r0, len / seg * 1.08, depth > 2 ? 9 : 5, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)); g.translate((q.x + n.x) / 2, (q.y + n.y) / 2, (q.z + n.z) / 2); parts.push(g); q = n;
      if (depth <= 2) for (let k = 0; k < 9; k++) leaves.push(q.clone().add(V(R() - 0.5, (R() - 0.5) * 0.55, R() - 0.5).multiplyScalar(size * 0.36)));
    }
    if (!depth) return;
    const n = depth > 3 ? 4 : 3;
    for (let i = 0; i < n; i++) { const a = R() * 6.28 + (i * 6.28) / n; grow(q, dir.clone().multiplyScalar(0.55).add(V(Math.cos(a), 0.25 + R() * 0.45, Math.sin(a)).multiplyScalar(0.85)).normalize(), len * (0.62 + R() * 0.16), r * 0.6, depth - 1); }
  };
  grow(V(0, -0.3, 0), V(0.25, 1, 0.1).normalize(), size * 0.42, size * 0.055, 4);
  return { wood: mergeGeometries(parts), leaves };
}

/* ---------- weather ---------- */
function makeWeather(n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const u = { uTime: U.uTime, uType: { value: 0 }, uWind: U.uWind, uCol: { value: C('#ff3a26') }, uSunCol: U.uSunCol, uRage: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aR;uniform float uTime,uType,uWind,uRage;varying vec2 vU;varying float vA;varying float vE;
    void main(){vU=position.xy;float ty=uType;vec3 box=vec3(36.,16.,36.);
      vec3 vel=ty<.5?vec3(.9,-.75,1.7)*(.6+aR.w)*uWind:ty<1.5?vec3(2.6,-21.,4.)*(.85+aR.w*.3):vec3(.7,-1.15,1.1)*(.5+aR.w);
      vE=uRage*step(.62,aR.w);if(vE>0.)vel=vec3(.6,1.7,1.)*(.5+aR.x);
      vec3 p=aR.xyz*box+vel*uTime;
      if(ty<.5||ty>1.5)p.xz+=vec2(sin(uTime*1.3+aR.w*40.),cos(uTime*1.1+aR.x*40.))*.6;
      p=mod(p-cameraPosition+box*.5,box)-box*.5+cameraPosition;
      vec4 mv=viewMatrix*vec4(p,1.);float d=-mv.z;vA=smoothstep(.5,2.5,d)*smoothstep(18.,12.,d)*smoothstep(-.1,.3,p.y);
      vec2 q=position.xy;
      if(ty>.5&&ty<1.5&&vE<.5){vec3 dv=normalize((viewMatrix*vec4(vel,0.)).xyz);vec2 s=normalize(vec2(-dv.y,dv.x)+1e-5);mv.xyz+=dv*q.y*.42;mv.xy+=s*q.x*.0065;vA*=.34;}
      else if(ty<.5&&vE<.5){float t=uTime*(1.5+aR.x*3.)+aR.y*50.;vec3 a=vec3(cos(t),sin(t)*.6,sin(t)*.8),b=normalize(cross(a,vec3(aR.x-.5,1.,aR.z-.5)));mv.xyz+=(a*q.x*.028+b*q.y*.05);}
      else mv.xy+=q*(vE>.5?.018:.014+aR.w*.022);
      gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 vU;varying float vA,vE;uniform float uType;uniform vec3 uCol,uSunCol;
    void main(){float a=vA;vec3 c;float r=length(vU);
      if(vE>.5){a*=smoothstep(1.,.2,r);c=vec3(7.,1.6,.4);}
      else if(uType<.5){if(abs(vU.x)>sqrt(max(0.,1.-vU.y*vU.y))*(1.-.35*vU.y))discard;c=uCol*(.55+uSunCol*.9);}
      else if(uType<1.5){a*=1.-vU.y*vU.y;c=vec3(.6,.78,.95)*.9;}
      else{a*=smoothstep(1.,.25,r)*.85;c=vec3(.95,.93,1.);}
      gl_FragColor=vec4(c,a);}`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; return { mesh, u, n };
}

/* ---------- world ---------- */
export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.flash = 0; this.nextBolt = 5; this.rage = 0; this.rageT = 0;
    const R = seeded(77);
    this.sky = makeSky(); scene.add(this.sky.mesh);
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(this.sky.mesh.geometry, this.sky.mesh.material); this.envSky.frustumCulled = false; this.envSky.scale.setScalar(10); this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -27; sc.right = sc.top = 27; sc.near = 1; sc.far = 130;
    this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2.5; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(); scene.add(this.hemi);

    this.ground(scene); this.plants(scene, R); this.props(scene, R);
    this.weather = makeWeather(3200); scene.add(this.weather.mesh);
  }
  ground(scene) {
    const g = new THREE.PlaneGeometry(240, 240, 160, 160).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i))); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uSnow,uWet,uTime;uniform vec3 uTint;float gRough;' + NOISE)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float n=fbm(vW.xz*.55),n2=fbm(vW.xz*3.1);float r=length(vW.xz);
          vec3 dirt=mix(vec3(.055,.036,.026),vec3(.14,.095,.062),n2);
          vec3 turf=uTint*mix(.1,.24,n2);
          float wear=smoothstep(.62,.38,n+smoothstep(4.,15.,r)*.35);
          vec3 c=mix(turf,dirt,wear);
          float leaf=step(.78,vn(vW.xz*9.))*step(.6,vn(vW.xz*31.));c=mix(c,vec3(.3,.03,.02),leaf*.75);
          float sn=uSnow*smoothstep(.3,.55,n+n2*.35);c=mix(c,vec3(.7,.72,.8)*(.85+.2*n2),sn);
          float pud=uWet*(1.-uSnow)*smoothstep(.5,.4,n);c*=mix(1.,.45,uWet);
          gRough=mix(mix(.95,.55,uWet*.8),.06,pud*step(.5,uWet));
          diffuseColor.rgb=c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
        .replace('#include <normal_fragment_maps>', `
          {vec2 e=vec2(.04,0.);float b=fbm(vW.xz*3.1);vec3 bn=vec3(fbm((vW.xz+e.xy)*3.1)-b,0.,fbm((vW.xz+e.yx)*3.1)-b);
          float amt=smoothstep(.05,.5,gRough);normal=normalize(normal-(viewMatrix*vec4(bn*5.*amt,0.)).xyz);
          if(uWet>.5&&gRough<.4){vec2 c=floor(vW.xz*2.5);vec2 f=fract(vW.xz*2.5)-.5;float h=hash(c);float t=fract(uTime*1.6+h);float l=length(f+vec2(hash(c+3.),hash(c+7.))*.4-.2);
           float rp=sin((l-t*.5)*60.)*exp(-pow((l-t*.5)*16.,2.))*(1.-t);normal=normalize(normal+(viewMatrix*vec4(f.x,0.,f.y,0.)).xyz*rp*1.3);}}`);
    };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh);
  }
  plants(scene, R) {
    const o = new THREE.Object3D(), c = new THREE.Color();
    // grass
    const blade = stripGeo([V(0, 0, 0), V(0, 0.33, 0.02), V(0, 0.68, 0.08), V(0, 1, 0.2)], [0.018, 0.016, 0.011, 0.001], '#fff'); blade.deleteAttribute('color');
    setH(blade, (x, y) => y);
    const N = 85000, gm = foliage({ bend: 0.42, dark: 0.16, trans: 1.7, snow: 0.8 }), gr = this.grass = new THREE.InstancedMesh(blade, gm, N); gr.userData.n = N;
    for (let i = 0; i < N; i++) {
      const a = R() * 6.283, r = 62 * Math.pow(R(), 0.62), x = Math.cos(a) * r, z = Math.sin(a) * r, k = smooth(5, 19, r), n = noise2(x * 0.3, z * 0.3);
      o.position.set(x, heightAt(x, z) - 0.02, z); o.rotation.set((R() - 0.5) * 0.35, R() * 6.283, 0); const s = lerp(0.13, 0.62, k) * (0.55 + R() * 0.6) * (0.65 + n * 0.7);
      const w = 1 + r * 0.035; o.scale.set(w, s, s * 1.2 + 0.1); o.updateMatrix(); gr.setMatrixAt(i, o.matrix); gr.setColorAt(i, c.setHSL(0.13 + R() * 0.05 - n * 0.05, 0.35, 0.42 + R() * 0.32));
    }
    gr.receiveShadow = true; gr.frustumCulled = false; scene.add(gr);
    // lilies
    const L = 7600, lm = foliage({ bend: 0.24, dark: 0.35, trans: 0.55, snow: 0.06, vc: 1 }), li = this.lily = new THREE.InstancedMesh(lilyGeo(), lm, L); li.userData.n = L;
    let i = 0, guard = 0;
    while (i < L && guard++ < 200000) {
      const a = R() * 6.283, r = 3.5 + 50 * Math.pow(R(), 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r, n = noise2(x * 0.22 + 40, z * 0.22);
      const dens = r < 11 ? 0.05 : lerp(0.3, 1, smooth(11, 17, r)) * smooth(0.28, 0.58, n); if (R() > dens) continue;
      o.position.set(x, heightAt(x, z) - 0.03, z); o.rotation.set((R() - 0.5) * 0.3, R() * 6.283, (R() - 0.5) * 0.3); o.scale.setScalar((0.75 + R() * 0.6) * (r < 11 ? 0.72 : 1) * (1 + r * 0.006)); o.updateMatrix();
      li.setMatrixAt(i, o.matrix); li.setColorAt(i, c.setHSL(0, 0, 0.62 + R() * 0.38)); i++;
    }
    li.receiveShadow = true; li.frustumCulled = false; scene.add(li);
    // trees
    const bark = M('#2b1d19', 0.95, 0, { rim: 0.5 }), leafG = stripGeo([V(0, 0, 0), V(0, 0.05, 0.06), V(0, 0.03, 0.15), V(0, -0.03, 0.2)], [0.006, 0.055, 0.045, 0.003], '#fff'); leafG.deleteAttribute('color'); setH(leafG, () => 1);
    const all = [], spots = [[-21, 9, 9.5], [20.5, 13, 8], [24, -14, 8.5], [-22, -17, 10], [-33, 27, 9], [36, 31, 10], [3, -31, 9]];
    for (const [x, z, s] of spots) {
      const t = treeGeo(R, s), w = new THREE.Mesh(t.wood, bark), y = heightAt(x, z), ry = R() * 6; w.position.set(x, y, z); w.rotation.y = ry; w.castShadow = true; scene.add(w); w.updateMatrix();
      t.leaves.forEach((p) => all.push(p.applyMatrix4(w.matrix)));
    }
    const lf = this.leaves = new THREE.InstancedMesh(leafG, foliage({ bend: 0.16, dark: 0.5, trans: 2.4, snow: 0.25, leaf: 1 }), all.length); lf.userData.n = all.length;
    for (let j = all.length - 1; j > 0; j--) { const k = (R() * (j + 1)) | 0; [all[j], all[k]] = [all[k], all[j]]; }
    all.forEach((p, j) => { o.position.copy(p); o.rotation.set(R() * 6, R() * 6, R() * 6); o.scale.setScalar(1.1 + R() * 1.3); o.updateMatrix(); lf.setMatrixAt(j, o.matrix); lf.setColorAt(j, c.setHSL(0.0 + R() * 0.06, 0.5, 0.45 + R() * 0.35)); });
    lf.castShadow = true; lf.receiveShadow = false; lf.frustumCulled = false; scene.add(lf);
  }
  props(scene, R) {
    const red = M('#8e1c12', 0.6, 0, { rim: 0.6 }), blk = M('#16110f', 0.7, 0, { rim: 0.5 }), stone = M('#5f5a56', 0.95, 0, { rim: 0.4 }), steel = M('#8a8a92', 0.35, 0.9, { rim: 1, grain: 0.4 }), wrap = M('#2a1512', 0.9);
    const add = (g, m, x, y, z, ry = 0, s = 1) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.y = ry; q.scale.setScalar(s); q.castShadow = q.receiveShadow = true; scene.add(q); return q; };
    const t = toriiGeo();
    [[0, 25, 0, 1.05], [1.5, 40, 0.03, 1.05], [4, 57, 0.08, 1.1], [0, -24, 0, 0.92]].forEach(([x, z, r, s]) => { const y = heightAt(x, z) - 0.2; add(t.red, red, x, y, z, r, s); add(t.black, blk, x, y, z, r, s); });
    // rope with paper streamers across the first gate
    const rope = new THREE.CatmullRomCurve3([V(-3.7, 6.3, 24.7), V(-1.8, 5.65, 24.7), V(0, 5.45, 24.7), V(1.8, 5.65, 24.7), V(3.7, 6.3, 24.7)]);
    add(new THREE.TubeGeometry(rope, 40, 0.13, 8), M('#c9b184', 1), 0, 0, 0);
    const paper = M('#e9e2d6', 0.9, 0, { side: THREE.DoubleSide, rim: 0.7 });
    for (let i = 1; i < 6; i++) { const p = rope.getPoint(i / 6); const z = mergeGeometries([box(0.2, 0.3, 0.01, 0, -0.25, 0), box(0.2, 0.3, 0.01, 0.13, -0.5, 0), box(0.2, 0.3, 0.01, 0, -0.75, 0)]); add(z, paper, p.x, p.y, p.z); }
    // stone lanterns
    const lathe = (pts, s = 8) => new THREE.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts).map((p) => new THREE.Vector2(p[0], p[1])), s);
    const body = mergeGeometries([lathe([[0.42, 0], [0.42, 0.16], [0.3, 0.22], [0.16, 0.32], [0.14, 1.0], [0.3, 1.12], [0.34, 1.24], [0, 1.24]]), lathe([[0, 1.98], [0.05, 1.96], [0.1, 1.86], [0.2, 1.8], [0.52, 1.62], [0.5, 1.56], [0, 1.6]]), ...[0, 1, 2, 3].map((i) => box(0.07, 0.36, 0.07, (i & 1 ? 1 : -1) * 0.19, 1.4, (i & 2 ? 1 : -1) * 0.19))]);
    this.fire = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.6, 1.1) }); this.lamps = [];
    [[-4.2, 18.6], [4.2, 18.6], [-17.8, 3], [17.8, -2], [-7, -18], [8, -17.6]].forEach(([x, z], i) => {
      const y = heightAt(x, z) - 0.05; add(body, stone, x, y, z, R() * 0.4 - 0.2, 1.15); const f = add(new THREE.SphereGeometry(0.12, 10, 8), this.fire, x, y + 1.62, z); f.castShadow = false; f.receiveShadow = false;
      if (i < 4) { const l = new THREE.PointLight('#ff8a3c', 6, 13, 1.8); l.position.set(x, y + 1.7, z); scene.add(l); this.lamps.push(l); }
    });
    // swords left by those who came before
    const sw = mergeGeometries([box(0.045, 0.95, 0.012, 0, 0.2, 0), box(0.13, 0.02, 0.09, 0, 0.68, 0)]), hd = cyl(0.02, 0.022, 0.27, 0, 0.82, 0, 8), n = 95;
    const a = new THREE.InstancedMesh(sw, steel, n), b = new THREE.InstancedMesh(hd, wrap, n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const an = R() * 6.283, r = 13.5 + R() * 30, x = Math.cos(an) * r, z = Math.sin(an) * r; o.position.set(x, heightAt(x, z) + 0.1, z); o.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7); o.scale.setScalar(0.95 + R() * 0.4); o.updateMatrix(); a.setMatrixAt(i, o.matrix); b.setMatrixAt(i, o.matrix); }
    this.sw = { a, b, home: Float32Array.from(a.instanceMatrix.array), n }; a.castShadow = b.castShadow = true; a.frustumCulled = b.frustumCulled = false; scene.add(a, b);
    // rocks
    const rg = new THREE.IcosahedronGeometry(1, 3), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const v = V().fromBufferAttribute(rp, i), k = 0.72 + noise2(v.x * 2 + 5, v.y * 2 + v.z * 1.7) * 0.55; rp.setXYZ(i, v.x * k, v.y * k * 0.7, v.z * k); } rg.computeVertexNormals();
    for (let i = 0; i < 26; i++) { const an = R() * 6.283, r = 18.5 + R() * 30, x = Math.cos(an) * r, z = Math.sin(an) * r; if (Math.abs(x) < 6) continue; add(rg, stone, x, heightAt(x, z) - 0.1, z, R() * 6, 0.35 + R() * R() * 2.6); }
    // war banners
    const flagG = new THREE.PlaneGeometry(0.85, 3.6, 6, 22).translate(0.45, 0, 0);
    const mk = (hx) => { const m = new THREE.MeshStandardMaterial({ color: hx, side: THREE.DoubleSide, roughness: 0.95 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=position.xy;float fk=position.x*uWind;transformed.z+=sin(position.x*3.5-uTime*4.5+position.y*1.6)*.13*fk+sin(uTime*1.7+position.y)*.1*fk;transformed.y-=.06*fk;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\nfloat tear=vn(vF*vec2(9.,2.5));if(vF.y<-1.2+tear*1.1-.9*vF.x||vn(vF*6.)>.93)discard;float ring=abs(length((vF-vec2(.45,.95))*vec2(1.,1.))-.25);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.02,.02),smoothstep(.055,.045,ring));diffuseColor.rgb*=.6+.6*vn(vF*7.);'); }; return m; };
    const fm = [mk('#c9beab'), mk('#7c1712')];
    [[-9.5, 19], [9.8, 19.4], [-19, -4], [19, 5.5], [-14, 15.5], [14.5, -15.5], [-11, -17]].forEach(([x, z], i) => { const y = heightAt(x, z); const p = add(cyl(0.035, 0.05, 5.4, 0, 2.7, 0, 8), blk, x, y, z); p.rotation.z = (R() - 0.5) * 0.16; const f = add(flagG, fm[i % 2], 0, 3.4, 0, -0.9); p.add(f); const bar = new THREE.Mesh(cyl(0.02, 0.02, 0.95).rotateZ(1.57).translate(0.45, 5.2, 0), blk); bar.rotation.y = -0.9; p.add(bar); });
  }
  /* ---- other places the Vows can take you ---- */
  // Fade the whole field into one colour: lights, sky and haze together.
  setVoid(hex, k = 1, light = 0.1) { this.vT = k; if (hex) { this.vC = C(hex); this.vL = light; } }
  voidStep(dt) {
    this.vK = lerp(this.vK || 0, this.vT || 0, 1 - Math.exp(-dt * 9)); const k = this.vK < 0.004 ? 0 : this.vK, c = this.vC || C('#000'), L = lerp(1, this.vL ?? 1, k); this.sky.u.uVoid.value.set(c.r, c.g, c.b, k);
    this.sun.intensity *= L; this.hemi.intensity = this.theme.hemi[2] * L; this.scene.environmentIntensity = 0.75 * L; U.uSunCol.value.copy(this.theme.sunCol).multiplyScalar(lerp(1, Math.min(1, (this.vL ?? 1) + 0.05), k)); this.fogC = (this.fogC || new THREE.Color()).copy(this.theme.fog).lerp(c, k); this.fogK = k;
  }
  // Every blade in the field lifts, gathers above a point and falls. u: 0..1 rise, 1..2 fall
  swords(u, x, z) {
    const { a, b, home, n } = this.sw; if (u <= 0) { a.instanceMatrix.array.set(home); b.instanceMatrix.array.set(home); } else {
      const m = new THREE.Matrix4(), p = V(), q = new THREE.Quaternion(), s = V(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), t = V(); for (let i = 0; i < n; i++) {
        m.fromArray(home, i * 16).decompose(p, q, s); const an = i * 2.4, r = 0.5 + Math.sqrt(i / n) * 3.4, h = 7 + (i * 7 % 13) * 0.22, k = smooth(0, 1, clamp(u * 1.5 - (i % 17) / 34)), d = clamp((u - 1) * 3.2 - (i / n) * 2.2); t.set(x + Math.cos(an) * r, h, z + Math.sin(an) * r); p.lerp(t, k); p.y += Math.sin(k * Math.PI) * 2.2; e.set(Math.cos(an) * 0.12, an + (1 - k) * 9, Math.sin(an) * 0.12); q.slerp(q2.setFromEuler(e), k); p.y = lerp(p.y, 0.12, d * d); s.multiplyScalar(1); m.compose(p, q, s); m.toArray(a.instanceMatrix.array, i * 16); m.toArray(b.instanceMatrix.array, i * 16); }
    } a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
  }
  setTheme(i) {
    const t = this.theme = THEMES[i], s = this.sky.u; this.index = i; this.rage = this.rageT = 0; this.vT = this.vK = 0; this.swords(0);
    s.uSunDir.value.set(...t.sun).normalize(); s.uSunCol.value.copy(t.sunCol); s.uTop.value.copy(t.top); s.uMid.value.copy(t.mid); s.uHor.value.copy(t.hor); s.uDisc.value = t.disc; s.uEcl.value = t.eclipse; s.uCloud.value = t.cloud; s.uStars.value = t.stars;
    U.uSunDir.value.copy(s.uSunDir.value); U.uSunCol.value.copy(t.sunCol); U.uSnow.value = t.snow; U.uWet.value = t.wet; U.uTint.value.copy(t.tint); U.uLeaf.value.copy(t.leaf); U.uWind.value = t.wind;
    this.sun.color.copy(t.sunCol); this.sun.intensity = t.sunI; this.sun.position.set(...t.light).normalize().multiplyScalar(60);
    this.hemi.color.copy(t.hemi[0]); this.hemi.groundColor.copy(t.hemi[1]); this.hemi.intensity = t.hemi[2];
    this.weather.u.uType.value = t.weather; this.weather.mesh.geometry.instanceCount = t.weather === 0 ? 420 : t.weather === 1 ? this.weather.n : 1900;
    s.uEnv.value = 1; if (this.env) this.env.dispose(); this.env = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 100); s.uEnv.value = 0; this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.75;
  }
  quality(q) { // 0 low .. 2 high; instances were shuffled, so trimming the count thins evenly
    const k = [0.28, 0.6, 1][q]; for (const m of [this.grass, this.lily, this.leaves]) m.count = (m.userData.n * (m === this.leaves ? Math.max(k, 0.55) : k)) | 0;
    const s = [1024, 2048, 4096][q]; if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  bolt() { this.flash = 1; this.onThunder?.(); }
  update(dt, t) {
    U.uTime.value = t; this.rage = lerp(this.rage, this.rageT, 1 - Math.exp(-dt * 1.5)); this.sky.u.uRage.value = this.rage; this.weather.u.uRage.value = this.rage;
    U.uWind.value = this.theme.wind * (1 + this.rage * 0.7);
    if (this.index === 1) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = rnd(6, 15); this.bolt(); } }
    this.flash = Math.max(0, this.flash - dt * 1.8); const f = this.flash > 0 ? this.flash * (0.55 + 0.45 * Math.sin(t * 70)) : 0; this.sky.u.uFlash.value = f; this.sun.intensity = this.theme.sunI * (1 + f * 3);
    this.voidStep(this.rdt || dt);
    const fl = 0.8 + 0.12 * Math.sin(t * 9) + 0.08 * Math.sin(t * 23); this.lamps.forEach((l, i) => (l.intensity = this.theme.lamp * (fl + 0.1 * Math.sin(t * 13 + i * 2)))); this.fire.color.setRGB(9 * fl, 3.4 * fl, 1 * fl);
    const w = U.uWave.value; if (w.w > 0) { w.z += dt * 13; w.w = Math.max(0, w.w - dt * 0.8); }
  }
  wave(x, z, s = 1) { U.uWave.value.set(x, z, 0.3, s); }
}
