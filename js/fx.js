import * as THREE from 'three';
import { V, rnd, clamp, U, NOISE } from './util.js';

// CPU particle pool drawn as one instanced quad batch. mode: 0 spark streak, 1 soft smoke, 2 petal
class Pool {
  constructor(scene, n, mode) {
    this.n = n; this.i = 0; this.d = []; for (let i = 0; i < n; i++) this.d.push({ l: 0, m: 1, p: V(), v: V(), s: 0, c: [1, 1, 1], g: 0, dr: 0 });
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; }; this.P = at('iP', 4); this.Vv = at('iV', 4); this.C = at('iC', 4);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: mode === 0 ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTime: U.uTime },
      vertexShader: `attribute vec4 iP,iV,iC;varying vec2 vU;varying vec4 vC;uniform float uTime;void main(){vU=position.xy;vC=iC;vec4 mv=viewMatrix*vec4(iP.xyz,1.);vec2 q=position.xy;
        ${mode === 0 ? 'vec3 v=(viewMatrix*vec4(iV.xyz,0.)).xyz;float l=length(v.xy)+1e-4;vec2 d=v.xy/l;mv.xy+=d*q.y*(iP.w+min(l*.022,.35))+vec2(-d.y,d.x)*q.x*iP.w;' : mode === 1 ? 'float a=iV.w;mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q*iP.w;' : 'float t=iV.w+uTime*7.*(.5+fract(iV.w));vec3 a=vec3(cos(t),sin(t)*.7,sin(t)*.7),b=normalize(cross(a,vec3(.4,1.,.2)));mv.xyz+=(a*q.x*.6+b*q.y)*iP.w;'}
        gl_Position=projectionMatrix*mv;}`,
      fragmentShader: NOISE + `varying vec2 vU;varying vec4 vC;void main(){float a=vC.a;${mode === 0 ? 'float r=max(0.,1.-dot(vU,vU));a*=r*r*1.3;' : mode === 1 ? 'float r=length(vU);a*=smoothstep(1.,.1,r)*(.45+.75*vn(vU*2.2+vC.a*3.));' : 'if(abs(vU.x)>sqrt(max(0.,1.-vU.y*vU.y))*(1.-.35*vU.y))discard;'}gl_FragColor=vec4(vC.rgb,a);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6 - mode; scene.add(this.mesh); this.mode = mode;
  }
  add(p, v, s, life, c, g = 0, dr = 0, grow = 0) { const d = this.d[this.i++ % this.n]; d.p.copy(p); d.v.copy(v); d.s = s; d.l = d.m = life; d.c = c; d.g = g; d.dr = dr; d.gr = grow; d.r = rnd(6.28); }
  update(dt) {
    let k = 0; for (const d of this.d) {
      if (d.l <= 0) continue; d.l -= dt; const q = Math.exp(-d.dr * dt); d.v.multiplyScalar(q); d.v.y -= d.g * dt; if (this.mode === 2) { d.v.x += Math.sin(d.r + d.l * 5) * dt * 3; d.v.z += U.uWind.value * dt; } d.p.addScaledVector(d.v, dt); if (d.p.y < 0.03) { d.p.y = 0.03; d.v.y *= this.mode === 0 ? -0.45 : 0; if (this.mode === 2) d.v.multiplyScalar(0.8); } d.s += d.gr * dt;
      const u = clamp(d.l / d.m), a = this.mode === 1 ? Math.min(1, (1 - u) * 8) * u : Math.min(1, u * 3); const i = k * 4; this.P[i] = d.p.x; this.P[i + 1] = d.p.y; this.P[i + 2] = d.p.z; this.P[i + 3] = d.s; this.Vv[i] = d.v.x; this.Vv[i + 1] = d.v.y; this.Vv[i + 2] = d.v.z; this.Vv[i + 3] = d.r; this.C[i] = d.c[0]; this.C[i + 1] = d.c[1]; this.C[i + 2] = d.c[2]; this.C[i + 3] = a * (d.c[3] ?? 1); k++;
    }
    this.g.instanceCount = k; this.mesh.visible = k > 0; for (const n of ['iP', 'iV', 'iC']) this.g.attributes[n].needsUpdate = true;
  }
}

class Trail {
  constructor(scene) {
    const N = (this.N = 64); this.pts = []; const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N * 4), 2)); const ix = []; for (let i = 1; i < N; i++) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(1, 1, 1) }, k: { value: 1 } }, vertexShader: 'attribute vec2 aA;varying vec2 v;void main(){v=aA;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 c;uniform float k;void main(){float a=v.x*v.x;float e=smoothstep(0.,1.,v.y);float core=smoothstep(.8,1.,v.y)*2.2;gl_FragColor=vec4(c*(e*e*.55+core)*k,a);}' });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  push(a, b) { this.pts.push({ a: a.clone(), b: b.clone(), l: 1 }); if (this.pts.length > this.N) this.pts.shift(); }
  cut() { const p = this.pts[this.pts.length - 1]; if (p) p.l = Math.min(p.l, 0.001); }
  update(dt) {
    for (const p of this.pts) p.l -= dt * 5.2; while (this.pts.length && this.pts[0].l <= 0) this.pts.shift(); const n = this.pts.length, P = this.g.attributes.position.array, A = this.g.attributes.aA.array;
    this.pts.forEach((p, i) => { P.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); const l = Math.max(0, p.l); A.set([l, 0, l, 1], i * 4); }); this.mesh.visible = n > 2; this.g.setDrawRange(0, Math.max(0, (n - 1) * 6)); this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene; this.sp = new Pool(scene, 700, 0); this.sm = new Pool(scene, 260, 1); this.pe = new Pool(scene, 700, 2); this.trails = {}; this.waves = []; this.rings = []; this.cuts = []; this.shi = 0; this.sho = new THREE.Object3D(); this.sh = Array.from({ length: 90 }, () => ({ l: 0, p: V(), v: V(), r: V(), w: V(), s: 1 }));
    this.shm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.065, 0.009), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.3 }), 90); this.shm.frustumCulled = false; this.shm.visible = false; this.shm.castShadow = true; this.shm.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(this.shm);
    this.light = new THREE.PointLight('#ffb060', 0, 14, 1.6); scene.add(this.light); this.lk = 0;
    this.crescentG = new THREE.RingGeometry(0.72, 1, 40, 1, 0.25, Math.PI - 0.5);
    this.flareM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, c: { value: new THREE.Color(1, 1, 1) }, s: { value: 1 } }, vertexShader: 'uniform float s;varying vec2 v;void main(){v=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*s;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float a;uniform vec3 c;varying vec2 v;void main(){float r=length(v);float st=max(0.,1.-abs(v.x)*22.)*max(0.,1.-abs(v.y))+max(0.,1.-abs(v.y)*30.)*max(0.,1.-abs(v.x));vec2 d=vec2(v.x+v.y,v.x-v.y)*.7;st+=.5*(max(0.,1.-abs(d.x)*30.)*max(0.,1.-abs(d.y)*1.7)+max(0.,1.-abs(d.y)*30.)*max(0.,1.-abs(d.x)*1.7));float ring=exp(-pow((r-(1.-a)*.75)*16.,2.))*.8;gl_FragColor=vec4(c*(st*3.+exp(-r*r*30.)*5.+ring)*a,1.);}' });
    this.flares = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flareM.clone()); m.frustumCulled = false; m.visible = false; m.renderOrder = 9; m.l = 0; scene.add(m); return m; }); this.fi = 0;
  }
  flare(p, size, c = [1, 0.8, 0.5], life = 0.22) { const f = this.flares[this.fi++ % 3]; f.position.copy(p); f.l = f.m = life; f.visible = true; f.material.uniforms.c.value.setRGB(...c); f.material.uniforms.s.value = size; }
  clash(p, k = 1, c = [9, 4.2, 1.1]) { const n = (26 * k) | 0; for (let i = 0; i < n; i++) { const v = V(rnd(-1, 1), rnd(-0.5, 1.1), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 11) * (0.6 + k * 0.4)); this.sp.add(p, v, rnd(0.004, 0.012), rnd(0.18, 0.6), c, 12, 1.6); } this.light.position.copy(p); this.light.color.setRGB(c[0] / 9, c[1] / 9, c[2] / 9); this.lk = 24 * k; }
  petals(p, n = 24, sp = 5, dir = null, c = [1.1, 0.03, 0.02]) { for (let i = 0; i < n; i++) { const v = V(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.4, 1) * sp); if (dir) v.addScaledVector(dir, rnd(1, sp)); const b = rnd(0.5, 1.4); this.pe.add(p, v, rnd(0.025, 0.06), rnd(0.8, 2.6), [c[0] * b, c[1] * b, c[2] * b], 2.6, 2.2); } }
  dust(p, n = 8, k = 1, c = [0.32, 0.22, 0.17, 0.3]) { for (let i = 0; i < n; i++) { const a = rnd(6.28); this.sm.add(V(p.x, 0.12, p.z), V(Math.cos(a) * rnd(0.5, 2.5) * k, rnd(0.2, 0.9), Math.sin(a) * rnd(0.5, 2.5) * k), rnd(0.15, 0.4) * k, rnd(0.6, 1.3), c, -0.2, 2, 0.7 * k); } }
  trail(id, a, b, c, k = 1) { const t = (this.trails[id] ||= new Trail(this.scene)); t.m.uniforms.c.value.setRGB(...c); t.m.uniforms.k.value = k; t.push(a, b); }
  crescent(p, yaw, speed, o = {}) { const m = new THREE.Mesh(this.crescentG, new THREE.MeshBasicMaterial({ color: new THREE.Color(...(o.c || [6, 1.2, 0.5])), side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.copy(p); m.rotation.set(0, yaw, 0); m.rotateX(o.flat ? 1.35 : 0.25); m.rotateZ(o.roll || 0); m.scale.setScalar(o.s || 1.3); this.scene.add(m); const w = { m, p: V(p.x, 0, p.z), v: V(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed), l: o.life || 1.6, dmg: o.dmg || 14, post: o.post || 14, hit: !!o.mine, mine: !!o.mine }; this.waves.push(w); return w; }
  ring(p, o = {}) { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 80), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 1 }, t: U.uTime }, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + `varying vec3 v;uniform float a,t;void main(){float r=length(v.xy);float n=vn(vec2(atan(v.y,v.x)*14.,t*7.));gl_FragColor=vec4(${o.pale ? 'vec3(1.6,1.7,2.)' : 'vec3(6.,1.3,.35)'}*smoothstep(.86,1.,r)*(.4+n),a);}` })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.16, p.z); this.scene.add(m); const r = { m, p: V(p.x, 0, p.z), r: 0.4, sp: o.sp || 10, max: o.max || 11, dmg: o.dmg || 0, hit: !o.dmg }; this.rings.push(r); return r; }
  // One clean cut hanging in the air between two points.
  cut(a, b, c = [5, 1.2, 0.6], life = 0.35, w = 0.05, dark = false) {
    const g = new THREE.PlaneGeometry(1, 1, 24, 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { a: { value: a.clone() }, b: { value: b.clone() }, c: { value: new THREE.Color(...c) }, k: { value: 1 }, g: { value: 0 }, w: { value: w } }, vertexShader: 'uniform vec3 a,b;uniform float w,g,k;varying vec2 v;void main(){v=vec2(uv.x,position.y*2.);vec3 q=mix(a,b,uv.x*g);vec4 m=viewMatrix*vec4(q,1.);vec3 d=(viewMatrix*vec4(b-a,0.)).xyz;vec2 n=normalize(vec2(-d.y,d.x)+1e-5);m.xy+=n*position.y*w*2.*sin(uv.x*3.14)*(.3+.7*k);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;uniform float k;varying vec2 v;void main(){float e=1.-abs(v.y);gl_FragColor=vec4(c*(e*e+smoothstep(.6,1.,e)*1.6),' + (dark ? 'smoothstep(.1,.5,e)' : 'e') + '*k);}' })); m.frustumCulled = false; m.renderOrder = 10; this.scene.add(m); this.cuts.push({ m, t: 0, life });
  }
  // Broken armour: laced plates that tumble, bounce and settle.
  shards(p, n, cols, dir = null, k = 1) { for (let i = 0; i < n; i++) { const s = this.sh[this.shi++ % this.sh.length]; s.l = rnd(1.6, 3.4); s.p.copy(p).add(V(rnd(-0.25, 0.25) * k, rnd(-0.35, 0.35) * k, rnd(-0.25, 0.25) * k)); s.v.set(rnd(-1, 1), rnd(0.2, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 6.5)); if (dir) s.v.addScaledVector(dir, rnd(1, 4)); s.r.set(rnd(6), rnd(6), rnd(6)); s.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)); s.s = rnd(0.7, 1.5) * k; this.shm.setColorAt(this.sh.indexOf(s), new THREE.Color(cols[i % cols.length])); } if (this.shm.instanceColor) this.shm.instanceColor.needsUpdate = true; this.shOn = true; }
  // Slow burning lanterns that circle a point
  flame(p, c = [0.5, 1.6, 6], s = 1) { for (let i = 0; i < 3; i++) this.sp.add(V(p.x + rnd(-0.07, 0.07) * s, p.y + rnd(-0.05, 0.08) * s, p.z + rnd(-0.07, 0.07) * s), V(rnd(-0.3, 0.3), rnd(0.6, 1.8), rnd(-0.3, 0.3)), rnd(0.02, 0.05) * s, rnd(0.2, 0.5), c, -2, 1); }
  update(dt, rdt) {
    this.cuts = this.cuts.filter((c) => { c.t += rdt; const u = c.m.material.uniforms; u.g.value = clamp(c.t / 0.05); u.k.value = clamp(1 - (c.t - 0.05) / c.life); if (c.t > c.life + 0.05) { this.scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); return false; } return true; });
    if (this.shOn) { this.shOn = false; const e = new THREE.Euler(), o = this.sho; this.sh.forEach((s, i) => { if (s.l > 0) { this.shOn = true; s.l -= dt; s.v.y -= 15 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < 0.04) { s.p.y = 0.04; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.5); } s.r.addScaledVector(s.w, dt); e.set(s.r.x, s.r.y, s.r.z); o.position.copy(s.p); o.rotation.copy(e); o.scale.setScalar(s.s * clamp(s.l * 2)); } else o.scale.setScalar(0); o.updateMatrix(); this.shm.setMatrixAt(i, o.matrix); }); this.shm.instanceMatrix.needsUpdate = true; this.shm.visible = this.shOn; }
    this.sp.update(dt); this.sm.update(dt); this.pe.update(dt); for (const k in this.trails) this.trails[k].update(dt);
    this.lk *= Math.exp(-rdt * 16); this.light.intensity = this.lk; for (const f of this.flares) if (f.visible) { f.l -= rdt; f.material.uniforms.a.value = Math.max(0, f.l / f.m); if (f.l <= 0) f.visible = false; }
    this.waves = this.waves.filter((w) => { w.l -= dt; w.p.addScaledVector(w.v, dt); w.m.position.x = w.p.x; w.m.position.z = w.p.z; w.m.material.opacity = clamp(w.l * 3); if (Math.random() < 0.6) this.sp.add(V(w.p.x + rnd(-0.8, 0.8), rnd(0.1, 1.4), w.p.z + rnd(-0.8, 0.8)), V(0, rnd(0.5, 2), 0), 0.012, 0.4, [6, 1.4, 0.4], -1, 1); if (w.l <= 0) { this.scene.remove(w.m); w.m.material.dispose(); return false; } return true; });
    this.rings = this.rings.filter((r) => { r.r += r.sp * dt; r.m.scale.setScalar(r.r); r.m.material.uniforms.a.value = clamp((r.max - r.r) / r.max * 1.6); if (r.r > r.max) { this.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); return false; } return true; });
  }
  clear() { this.waves.forEach((w) => (w.l = 0)); this.rings.forEach((r) => (r.r = r.max + 1)); }
}
