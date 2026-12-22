import * as THREE from 'three';
import { V, M, clamp, lerp, damp, U, noise2 } from './util.js';
import { dress } from './body.js';
import { maskPieces } from './masks.js';
import { rope, tint, mergeAll, LOD } from './sculpt.js';

/* A pose is a flat array. Authoring space is [right, up, forward] in metres; model space is +Z forward, so right = -X.
   Arms and legs are solved with two-bone IK, which lets every attack be written as the path of the blade. */
const F = { hip: 0, torso: 3, pel: 6, head: 7, h: 9, b: 12, h2: 15, b2: 18, fL: 21, fR: 24, grip: 27 }, LEN = 28;
const SIZE = { hip: 3, torso: 3, pel: 1, head: 2, h: 3, b: 3, h2: 3, b2: 3, fL: 3, fR: 3, grip: 1 };
const D = Math.PI / 180;

const STANCE = { hip: [0, -0.07, 0], torso: [6, -14, 0], pel: [-10], head: [0, 0], h: [0.1, 1.03, 0.34], b: [-0.12, 0.72, 0.68], h2: [-0.32, 0.95, 0.22], b2: [0.15, 0.35, 0.9], fL: [-0.17, 0, -0.24], fR: [0.15, 0, 0.24], grip: [1] };
export function pose(base, p) { const a = base ? Float32Array.from(base) : new Float32Array(LEN); for (const k in p) if (k in F) for (let i = 0; i < SIZE[k]; i++) a[F[k] + i] = p[k][i]; return a; }

// Named points a swing can start from or end at.
export const P = {
  H: { h: [0.04, 1.86, 0.02], b: [0.02, 0.35, -0.94], y: 0, p: -14 }, HR: { h: [0.32, 1.62, -0.03], b: [0.42, 0.55, -0.72], y: -40, p: -6 },
  R: { h: [0.46, 1.18, -0.03], b: [0.68, 0.06, -0.73], y: -52, p: 2 }, LR: { h: [0.42, 0.86, 0.02], b: [0.62, -0.48, -0.62], y: -44, p: 12 },
  HL: { h: [-0.27, 1.62, 0.06], b: [-0.5, 0.6, -0.62], y: 40, p: -4 }, L: { h: [-0.42, 1.15, 0.12], b: [-0.87, 0.05, -0.48], y: 50, p: 6 },
  LL: { h: [-0.38, 0.82, 0.16], b: [-0.74, -0.46, -0.48], y: 44, p: 16 }, LO: { h: [0.0, 0.74, 0.52], b: [0, -0.42, 0.91], y: 0, p: 30 },
  TB: { h: [0.3, 1.14, -0.16], b: [-0.06, 0.03, 1], y: -50, p: 2 }, TF: { h: [0.05, 1.22, 0.78], b: [0, 0, 1], y: 12, p: 18 },
};
const mir = (a) => [-a[0], a[1], a[2]], nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
function swingPose(nm, side, big = 1) { // side R main hand, L off hand, B both
  const q = P[nm], s = side === 'L' ? -1 : 1, o = { torso: [q.p * big, side === 'B' ? 0 : q.y * s * big, 0], pel: [side === 'B' ? 0 : q.y * 0.45 * s] };
  if (side !== 'L') { o.h = q.h; o.b = q.b; } if (side !== 'R') { o.h2 = mir(q.h); o.b2 = mir(q.b); } return o;
}
const REST2 = { h2: [-0.36, 0.98, 0.16], b2: [-0.1, 0.45, 0.88] }, REST1 = { h: [0.36, 0.98, 0.16], b: [0.1, 0.45, 0.88] };

/* Chain of swings > animation keys + hit moments + lunges. One step:
   {a,b: points, w: wind-up, s: swing, r: rest, dash, reach, dmg, post, red, side, jump, spin, ring, wave} */
export function combo(steps, o = {}) {
  const keys = [], hits = [], segs = [], sw = [], T = { t: 0 }; let foot = 1;
  steps.forEach((k, i) => {
    const t = T.t, w = k.w ?? 0.3, s = k.s ?? 0.18, r = k.r ?? 0.08, side = k.side || 'R', twin = o.twin, A = swingPose(k.a, side, 1.1), B = swingPose(k.b, side, 1.1), last = i === steps.length - 1;
    if (twin && side === 'R') Object.assign(A, REST2), Object.assign(B, REST2); if (twin && side === 'L') Object.assign(A, REST1), Object.assign(B, REST1);
    A.grip = B.grip = [twin ? 0 : 1];
    const mid = (x, y, sg) => ({ h: [(x.h[0] + y.h[0]) * 0.2 * sg, (x.h[1] + y.h[1]) / 2, 0.6], b: nrm([(x.b[0] + y.b[0]) * 0.1 * sg, (x.b[1] + y.b[1]) * 0.25 + (k.a === 'H' ? 0.35 : 0), 1]) });
    const m = mid(P[k.a], P[k.b], 1), MI = { torso: [(A.torso[0] + B.torso[0]) / 2 + 6, (A.torso[1] + B.torso[1]) / 2, 0], pel: [0], grip: twin ? [0] : [1] };
    if (side !== 'L') Object.assign(MI, m); else Object.assign(MI, REST1); if (side !== 'R') { MI.h2 = mir(m.h); MI.b2 = mir(m.b); } else if (twin) Object.assign(MI, REST2);
    foot = -foot; const step = k.a === 'TB' ? 0.62 : 0.46, fF = foot > 0 ? { fR: [0.16, 0, step], fL: [-0.17, 0, -0.42] } : { fL: [-0.16, 0, step], fR: [0.18, 0, -0.42] };
    const fB = foot > 0 ? { fR: [0.17, 0, 0.08], fL: [-0.18, 0, -0.3] } : { fL: [-0.17, 0, 0.08], fR: [0.18, 0, -0.3] };
    const low = k.a === 'TB' || k.b === 'LO' || k.b === 'LL' ? -0.2 : -0.12, jy = k.jump || 0;
    if (jy) {
      keys.push({ t: t + w * 0.35, p: { ...A, ...fB, hip: [0, -0.3, -0.05] }, e: 'o' }, { t: t + w * 0.75, p: { ...A, hip: [0, jy, 0], fR: [0.15, jy * 0.85, -0.1], fL: [-0.2, jy * 0.95, 0.25] }, e: 'o' }, { t: t + w, p: { ...A, hip: [0, jy * 0.9, 0], fR: [0.15, jy * 0.8, -0.15], fL: [-0.2, jy * 0.9, 0.2] }, e: 'l' });
    } else keys.push({ t: t + w * 0.55, p: { ...A, ...fB, hip: [0, -0.06, -0.08] }, e: 'o' }, { t: t + w, p: { ...A, ...fB, hip: [0, -0.1, -0.1] }, e: 'l' });
    keys.push({ t: t + w + s * 0.45, p: { ...MI, ...fF, hip: [0, low * 0.7, 0.08] }, e: 'i', spin: k.spin }, { t: t + w + s, p: { ...B, ...fF, hip: [0, low, 0.12] }, e: 'o' });
    if (r > 0) keys.push({ t: t + w + s + r, p: { ...B, ...fF, hip: [0, low, 0.12] }, e: 'l' });
    const ht = t + w + s * 0.45;
    hits.push({ t: ht, wind: t, reach: k.reach ?? o.reach ?? 3, arc: k.arc ?? (k.spin ? 3.2 : 1.3), dmg: k.dmg ?? 12, post: k.post ?? 14, red: !!k.red, last, ring: k.ring, wave: k.wave, heavy: k.heavy, crush: k.crush, thrust: k.a === 'TB' });
    if (k.dash) segs.push({ t0: t + w - Math.min(0.14, w * 0.4), t1: t + w + s * 0.8, d: k.dash });
    if (k.spin) segs.push({ t0: t + w - 0.1, t1: t + w + s, spin: k.spin });
    sw.push({ t0: t + w - 0.02, t1: t + w + s + 0.05, red: k.red, side, heavy: k.heavy }); T.t = t + w + s + r;
  });
  const end = T.t, rec = o.rec ?? 0.45;
  return { len: end + rec, end, keys, hits, segs, sw, id: o.id, range: o.range || [0, 4], w: o.wt ?? 1, phase: o.phase || 1, cancel: o.cancel, twin: o.twin };
}

/* ---------- helpers ---------- */
const ease = { l: (t) => t, i: (t) => t * t, o: (t) => 1 - (1 - t) * (1 - t), s: (t) => t * t * (3 - 2 * t) };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _E = new THREE.Euler();
function slerpDir(a, b, i, u, out, cy = 0) { // direction and length are interpolated separately so hands travel in arcs
  _a.set(a[i], a[i + 1] - cy, a[i + 2]); _b.set(b[i], b[i + 1] - cy, b[i + 2]); const la = _a.length() || 1e-4, lb = _b.length() || 1e-4; _a.divideScalar(la); _b.divideScalar(lb);
  const d = clamp(_a.dot(_b), -0.9995, 0.9995), th = Math.acos(d), s = Math.sin(th), l = lerp(la, lb, u); _a.multiplyScalar(Math.sin((1 - u) * th) / s).addScaledVector(_b, Math.sin(u * th) / s).normalize().multiplyScalar(l); out[i] = _a.x; out[i + 1] = _a.y + cy; out[i + 2] = _a.z;
}
function mix(a, b, u, out) {
  for (let i = 0; i < 9; i++) out[i] = lerp(a[i], b[i], u); for (let i = 21; i < LEN; i++) out[i] = lerp(a[i], b[i], u);
  slerpDir(a, b, 9, u, out, 1.2); slerpDir(a, b, 12, u, out); slerpDir(a, b, 15, u, out, 1.2); slerpDir(a, b, 18, u, out);
  for (const k of [21, 24]) { const d = Math.hypot(b[k] - a[k], b[k + 2] - a[k + 2]); if (d > 0.06) out[k + 1] += Math.sin(Math.PI * u) * Math.min(0.16, d * 0.28); }
}
function ik(a, t, l1, l2, pole, mid, end) {
  _c.subVectors(t, a); const dist = clamp(_c.length(), Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.003); _c.normalize(); end.copy(a).addScaledVector(_c, dist);
  const co = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), si = Math.sqrt(1 - co * co); _d.copy(pole).addScaledVector(_c, -pole.dot(_c)).normalize(); mid.copy(a).addScaledVector(_c, l1 * co).addScaledVector(_d, l1 * si);
}
function aim(o, from, to) { o.position.copy(from); _a.subVectors(from, to).normalize(); _b.set(1, 0, 0).addScaledVector(_a, -_a.x).normalize(); _c.crossVectors(_b, _a); _m.makeBasis(_b, _a, _c); o.quaternion.setFromRotationMatrix(_m); }

/* ---------- cloth ---------- */
export class Cloth {
  constructor(scene, o) {
    Object.assign(this, { w: 5, h: 7, wind: 1, drag: 0.985, ...o }); const { w, h } = this, n = w * h; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.rest = []; this.fresh = true;
    // the simulation grid is coarse; what you see is a bicubic surface through it, three times finer
    const K = (this.K = o.fine || (LOD.k < 1 ? 2 : 3)), W = (this.W = (w - 1) * K + 1), H = (this.H = (h - 1) * K + 1), tab = (n, N) => Array.from({ length: N }, (_, i) => { const x = i / K, c = Math.min(n - 2, x | 0), u = x - c, q = [-0.5 * u * u * u + u * u - 0.5 * u, 1.5 * u * u * u - 2.5 * u * u + 1, -1.5 * u * u * u + 2 * u * u + 0.5 * u, 0.5 * u * u * u - 0.5 * u * u]; return { i: [Math.max(0, c - 1), c, c + 1, Math.min(n - 1, c + 2)], q }; }); this.tu = tab(w, W); this.tv = tab(h, H); this.tmp = new Float32Array(W * h * 3);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W * H * 3), 3)); const uv = [], idx = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { uv.push(i / (W - 1), j / (H - 1)); if (i && j) { const a = j * W + i; if (!(o.rag && j / (H - 1) > 0.76 + 0.3 * noise2(i * 0.42 + w, h) - (noise2(i * 1.3, j * 0.8) > 0.8 ? 0.12 : 0))) idx.push(a - W - 1, a - W, a - 1, a - W, a, a - 1); } }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, o.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh); this.acc = 0;
    this.rw = (j) => lerp(this.top, this.bot, j / (h - 1)) / Math.max(1, w - 1); this.rh = this.len / (h - 1);
  }
  anchor(i, out) { const u = this.w > 1 ? i / (this.w - 1) - 0.5 : 0; return this.pin(u, out).applyMatrix4(this.bone.matrixWorld); }
  step(dt, cols, scale, t) {
    const { p, q, w, h } = this;
    if (this.fresh) { this.fresh = false; this.o = null; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 3; this.anchor(i, _a); p[k] = q[k] = _a.x; p[k + 1] = q[k + 1] = _a.y - j * this.rh * scale; p[k + 2] = q[k + 2] = _a.z; } }
    this.anchor(0, _a); const o = (this.o ||= _a.clone()), dx = (_a.x - o.x) * 0.72, dy = (_a.y - o.y) * 0.4, dz = (_a.z - o.z) * 0.72; o.copy(_a); for (let k = w * 3; k < p.length; k += 3) { p[k] += dx; q[k] += dx; p[k + 1] += dy; q[k + 1] += dy; p[k + 2] += dz; q[k + 2] += dz; } // carry most of the body motion so dashes do not fling the cloth
    this.acc = Math.min(this.acc + dt, 0.05); const H = 1 / 90;
    while (this.acc >= H) {
      this.acc -= H; const ww = U.uWind.value * this.wind;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 3; if (!j) { this.anchor(i, _a); p[k] = q[k] = _a.x; p[k + 1] = q[k + 1] = _a.y; p[k + 2] = q[k + 2] = _a.z; continue; }
        const n = noise2(p[k] * 1.4 + t * 1.6 + j * 0.3, p[k + 2] * 1.4 - t * 1.2 + i * 0.25), g = ww * (n * 9 - 1.2), f = this.drag;
        const ax = 0.5 * g, ay = -10 + ww * (noise2(t * 2 + i, j * 0.5 + p[k]) - 0.35) * 7, az = 0.85 * g; const cl = (v) => (v > 0.07 ? 0.07 : v < -0.07 ? -0.07 : v), vx = cl(p[k] - q[k]) * f, vy = cl(p[k + 1] - q[k + 1]) * f, vz = cl(p[k + 2] - q[k + 2]) * f; q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2]; p[k] += vx + ax * H * H; p[k + 1] += vy + ay * H * H; p[k + 2] += vz + az * H * H;
      }
      for (let it = 0; it < 4; it++) {
        for (let j = 1; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 3; this.link(k - w * 3, k, this.rh * scale, j === 1); if (i) this.link(k - 3, k, this.rw(j) * scale, false); }
        if (it === 3) for (let k = w * 3; k < p.length; k += 3) { for (const c of cols) { const dx = p[k] - c.x, dy = p[k + 1] - c.y, dz = p[k + 2] - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < c.r && d > 1e-4) { const s = c.r / d; p[k] = c.x + dx * s; p[k + 1] = c.y + dy * s; p[k + 2] = c.z + dz * s; } } if (p[k + 1] < 0.03) p[k + 1] = 0.03; }
      }
    }
    this.refine();
  }
  refine() {
    const { p, W, H, w, h, tu, tv, tmp } = this, out = this.g.attributes.position.array;
    for (let j = 0; j < h; j++) for (let i = 0; i < W; i++) { const t = tu[i], o = (j * W + i) * 3; for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 4; k++) s += p[(j * w + t.i[k]) * 3 + c] * t.q[k]; tmp[o + c] = s; } }
    for (let j = 0; j < H; j++) { const t = tv[j]; for (let i = 0; i < W; i++) { const o = (j * W + i) * 3; for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 4; k++) s += tmp[(t.i[k] * W + i) * 3 + c] * t.q[k]; out[o + c] = s; } } }
    this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
  link(a, b, r, pinned) { const p = this.p, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, s = (d - r) / d; if (pinned) { p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s; } else { const h = s * 0.5; p[a] += dx * h; p[a + 1] += dy * h; p[a + 2] += dz * h; p[b] -= dx * h; p[b + 1] -= dy * h; p[b + 2] -= dz * h; if (a < this.w * 3) { p[a] -= dx * h; p[a + 1] -= dy * h; p[a + 2] -= dz * h; } } }
}

/* ---------- body building ---------- */
const lathe = (pts, sz = 1, seg = 18, sx = 1) => new THREE.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts).map((p) => new THREE.Vector2(p[0], p[1])), seg).scale(sx, 1, sz);
const bx = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const sph = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z);
const tube = (pts, r, s = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), s, r, 7);

function bladeGeo(L, W, curve, th = 0.011) { // curved single edge, edge towards +Z
  const n = 26, pos = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, y = 0.1 + t * L, c = -curve * t * t, tip = t > 0.93 ? (1 - t) / 0.07 : 1, w = W * (1 - 0.28 * t); pos.push(0, y, c + w * 0.5 * (tip * 2 - 1), th * 0.5 * Math.max(tip, 0.05), y, c - w * 0.12, 0, y, c - w * 0.5, -th * 0.5 * Math.max(tip, 0.05), y, c - w * 0.12); if (i) { const a = (i - 1) * 4, b = i * 4; for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; idx.push(a + k, a + k2, b + k, a + k2, b + k2, b + k); } } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}

const scarfGeo = () => { const l = []; for (const [r, y, w, k] of [[0.083, 0.468, 0.034, 0], [0.076, 0.505, 0.029, 2], [0.092, 0.44, 0.027, 4]]) l.push(tint(rope(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.283 + k; return V(Math.sin(a) * r, y + 0.016 * Math.sin(a + k) + 0.012 * Math.cos(a) * -1, Math.cos(a) * r * 0.98); }), (t) => w * (0.86 + 0.22 * Math.sin(t * 38 + k) * Math.sin(t * 11 + k)), 70, 12), '#a8140f')); return mergeAll(l); };
const LOOKS = {
  player: { skin: '#c99a7c', robe: '#1d2233', robe2: '#11141f', trim: '#e9e2d4', obi: '#8a1a16', leg: '#161925', wrap: '#2c2a30' },
  ferry: { skin: '#a88868', robe: '#3a4038', robe2: '#2a2d27', trim: '#8f8368', obi: '#6b5a34', leg: '#23261f', wrap: '#5a4c36' },
  shrike: { skin: '#e6d8cf', robe: '#d9d2cb', robe2: '#8d1420', trim: '#c81824', obi: '#1c1420', leg: '#7a101a', wrap: '#19151c' },
  bell: { skin: '#3a2420', robe: '#17141a', robe2: '#241216', trim: '#a8802e', obi: '#7a1a14', leg: '#131015', wrap: '#2a2024' },
};

export class Fighter {
  constructor(scene, look) {
    this.scene = scene; this.look = look; const K = LOOKS[look]; this.root = new THREE.Group(); scene.add(this.root); this.pos = this.root.position; this.yaw = 0; this.spin = 0; this.dis = { value: 0 }; this.cloths = [];
    this.scale = look === 'bell' ? 1.42 : look === 'ferry' ? 1.1 : look === 'shrike' ? 1.02 : 1; this.root.scale.setScalar(this.scale);
    const dis = this.dis, m = (c, r = 0.85, mt = 0, o = {}) => M(c, r, mt, { dis, ...o }); this.m = m;
    this.steel = m('#c9ccd4', 0.2, 1, { rim: 1.6, grain: 0.3, kind: 'metal', side: THREE.DoubleSide }); this.glow = m('#120605', 0.5, 0, { emissive: '#ff2a12', ei: 6, grain: 0 }); this.glow2 = m('#050a12', 0.5, 0, { emissive: '#3a9cff', ei: 5, grain: 0 });
    this.parts = {}; this.mats = {}; this.gear = []; this.maskId = 'bare'; this.L = { ua: 0.29, fa: 0.27, th: 0.45, sh: 0.45 };
    dress(this, K); this.weapon(look); this.outfit(look, K, m);
    // state
    this.base = pose(pose(null, STANCE), STANCES[look] || {}); this.cur = Float32Array.from(this.base); this.from = Float32Array.from(this.base); this.out = Float32Array.from(this.base); this.clip = null; this.t = 0; this.phase = 0; this.vel = V(); this.lean = V(); this.flinch = 0; this.flinchV = 0; this.fDir = 0; this.time = Math.random() * 9; this.blend = 0; this.blendT = 0.2; this.gait = 0;
    this.j = {}; for (const k of ['hip', 'piv', 'neck', 'sR', 'sL', 'eR', 'eL', 'wR', 'wL', 'hR', 'hL', 'kR', 'kL', 'aR', 'aL', 'tip', 'mid', 'tip2', 'mid2']) this.j[k] = V(); this.edge = V(0, 0, 1); this.edge2 = V(0, 0, 1); this.lastB = V(0, 1, 0); this.lastB2 = V(0, 1, 0); this.cols = [0, 1, 2, 3, 4, 5, 6].map(() => ({ x: 0, y: 0, z: 0, r: 0.1 })); this.pelQ = new THREE.Quaternion(); this.chQ = new THREE.Quaternion(); this.trails = [];
  }
  group(n) { if (!this.parts[n]) { this.parts[n] = new THREE.Group(); this.root.add(this.parts[n]); } return this.parts[n]; }
  mat(k) {
    const R = { cloth: 0.92, lacq: 0.34, metal: 0.34, skin: 0.56, hair: 0.48, hairb: 0.48, straw: 0.95, bone: 0.42, feather: 0.5, eye: 0.08, eyeglow: 0.2 }; if (k === 'glow') return this.glow; if (k === 'glow2') return this.glow2;
    if (k.startsWith('mask')) { const i = +k[4]; return (this.mats[k] ||= this.m('#ffffff', [0, 0.46, 0.3, 0.32, 0.3, 0.24, 0.42, 0.26, 0.28, 0.42][i], i === 1 ? 0.55 : 0, { kind: 'mask', mk: i, vc: 1, cut: 1, rim: 0.7, side: THREE.DoubleSide })); }
    return (this.mats[k] ||= this.m(k === 'hairb' ? '#16121a' : '#ffffff', R[k] ?? 0.8, k === 'metal' ? 0.95 : 0, { kind: k === 'hairb' ? 'hair' : k.startsWith('eye') ? 'metal' : k, vc: 1, cut: k === 'lacq', rim: { skin: 0.55, hair: 0.45, hairb: 0.45, metal: 1.2, eye: 0.2, bone: 0.7 }[k] ?? 0.85, side: k === 'cloth' || k === 'lacq' || k === 'straw' ? THREE.DoubleSide : THREE.FrontSide, ...(k === 'eyeglow' ? { emissive: '#ff5a1a', ei: 0.5 } : {}) }));
  }
  maskMeshes(list, layer = -1) { const g = new THREE.Group(); for (const [k, q] of list) { const o = new THREE.Mesh(q.index ? q : q.clone(), this.mat(k)); o.castShadow = o.receiveShadow = !k.startsWith('glow'); o.userData.shared = true; g.add(o); } this.group('head').add(g); if (layer >= 0) (this.gear[layer] ||= []).push(g); this.mask = g; if (list.length) this.face.scale.set(0.94, 0.95, 0.86); return g; }
  setMask(id) { // a worn mask sits over the real face; full masks pull the face in so nothing pokes through
    if (this.mask) this.parts.head.remove(this.mask); this.mask = null; this.maskId = id; this.face.scale.set(1, 1, 1); this.face.position.set(0, 0, 0); if (id !== 'bare') { this.maskMeshes(maskPieces(id)); const half = ['menpo', 'tetsu', 'kintsugi'].includes(id); if (half) this.face.scale.set(1, 1, 1); else { this.face.scale.set(0.96, 0.97, id === 'tengu' ? 0.84 : 0.9); this.face.position.y = 0.004; } } if (this.loose) this.loose.visible = ['bare', 'menpo', 'tetsu', 'kintsugi'].includes(id);
  }
  strip(k) { const out = []; for (const o of this.gear[k] || []) if (o.visible) { o.visible = false; out.push(o); } if (k === 2 && this.look !== 'player') { this.face.scale.set(1, 1, 1); if (this.under) this.under.visible = true; } return out.length > 0; }
  dressAgain() { for (const l of this.gear) for (const o of l || []) o.visible = true; }
  weapon(look) {
    const k = { player: { L: 0.98, W: 0.044, c: 0.07 }, ferry: { L: 0.62, W: 0.085, c: 0.12 }, shrike: { L: 0.78, W: 0.05, c: 0.1 }, bell: { L: 1.42, W: 0.18, c: 0.12 } }[look], mk = (p, y = 0) => { const q = new THREE.Mesh(bladeGeo(k.L, k.W, k.c, look === 'bell' ? 0.024 : 0.011).translate(0, y, 0), this.steel); q.castShadow = q.receiveShadow = true; this.group(p).add(q); };
    this.reach = look === 'ferry' ? 1.5 : k.L + 0.1; mk('wp', look === 'ferry' ? 0.82 : 0); if (look === 'shrike') mk('wp2');
  }
  outfit(look, K, m) {
    const ds = { side: THREE.DoubleSide }, add = (o) => this.cloths.push(new Cloth(this.scene, o)), P_ = this.parts, S = (x, r = 0.95, o = {}) => m(x, r, 0, { ...ds, rim: 0.9, uvw: [0.6, 1], kind: 'cloth', ...o });
    const skirt = (mat, len, bot, wd = 0.3) => { const f = (z, ry) => (u, o) => { const a = ry + u * wd * 6; return o.set(Math.sin(a) * 0.196, 0.03, Math.cos(a) * 0.158); }; add({ w: 6, h: 7, top: 0.3, bot, len, mat, bone: P_.pel, pin: f(1, Math.PI), wind: 0.8 }); add({ w: 4, h: 7, top: 0.17, bot: bot * 0.5, len, mat, bone: P_.pel, pin: (u, o) => { const a = 1.25 + u * 1.1; return o.set(Math.sin(a) * 0.196, 0.03, Math.cos(a) * 0.158); }, wind: 0.6 }); add({ w: 4, h: 7, top: 0.17, bot: bot * 0.5, len, mat, bone: P_.pel, pin: (u, o) => { const a = -1.25 + u * 1.1; return o.set(Math.sin(a) * 0.196, 0.03, Math.cos(a) * 0.158); }, wind: 0.6 }); };
    const cape = (mat, top, bot, len, w, h, rag, y = 0.42, z = -0.1, wind = 1) => add({ w, h, top, bot, len, mat, rag, bone: P_.chest, pin: (u, o) => o.set(u * top, y - Math.abs(u) * 0.05, z - (0.5 - Math.abs(u)) * 0.06), wind });
    const hairM = m('#0d0b10', 0.4, 0, { ...ds, rim: 0.5, kind: 'hair', uvw: [0.2, 1] });
    if (look === 'player') { skirt(S(K.robe), 0.5, 0.5); add({ w: 3, h: 14, top: 0.12, bot: 0.17, len: 1.35, mat: S('#d01a14', 0.8, { rim: 1.2 }), bone: P_.chest, pin: (u, o) => o.set(0.05 + u * 0.1, 0.46, -0.1), wind: 1.7 }); add({ w: 3, h: 11, top: 0.1, bot: 0.14, len: 1.0, mat: S('#a8120f', 0.8, { rim: 1.2 }), bone: P_.chest, pin: (u, o) => o.set(-0.05 + u * 0.1, 0.46, -0.1), wind: 1.9 }); const sc = new THREE.Mesh(scarfGeo(), this.mat('cloth')); sc.castShadow = sc.receiveShadow = true; P_.chest.add(sc); add({ w: 3, h: 8, top: 0.05, bot: 0.03, len: 0.5, mat: hairM, bone: P_.head, pin: (u, o) => o.set(u * 0.05, 0.22, -0.13), wind: 1.2 }); }
    if (look === 'ferry') { skirt(S(K.robe2), 0.6, 0.55); cape(S('#6e6040', 1), 0.5, 1.05, 1.02, 9, 9, true, 0.44, -0.1, 0.9); cape(S('#857448', 1), 0.46, 0.72, 0.5, 8, 5, true, 0.46, -0.13, 0.7); }
    if (look === 'shrike') { skirt(S(K.robe), 0.78, 0.75); add({ w: 5, h: 11, top: 0.14, bot: 0.24, len: 0.95, mat: hairM, bone: P_.head, pin: (u, o) => o.set(u * 0.14, 0.13, -0.115), wind: 1.3 }); for (const s of ['R', 'L']) add({ w: 4, h: 6, top: 0.22, bot: 0.3, len: 0.46, mat: S(K.robe), bone: P_['fa' + s], pin: (u, o) => o.set(0, -0.09 + u * 0.18, -0.06), wind: 1 }); add({ w: 3, h: 10, top: 0.14, bot: 0.18, len: 0.95, mat: S('#a30f1a'), bone: P_.pel, pin: (u, o) => o.set(u * 0.14, 0.1, -0.17), wind: 1.5 }); }
    if (look === 'bell') { cape(S('#3d0c0e', 1), 0.5, 1.15, 1.18, 10, 10, true, 0.43, -0.17, 1); }
  }
  play(clip, fade = 0) { this.from.set(this.cur); this.clip = clip; this.t = 0; this.spinBase = 0; this.spin = 0; }
  stop(fade = 0.22) { if (!this.clip) return; this.from.set(this.cur); this.clip = null; this.blend = 0; this.blendT = fade; this.spin = 0; }
  evalClip(t, out) {
    const ks = this.clip.keys; let a = this.from, t0 = 0; this.spinNow = 0;
    for (const k of ks) { k.a ||= pose(this.base, k.p); if (t < k.t) { mix(a, k.a, ease[k.e || 's'](clamp((t - t0) / (k.t - t0 || 1e-3))), out); return out; } a = k.a; t0 = k.t; }
    out.set(a); if (this.clip.end && t > this.clip.end) { const u = ease.s(clamp((t - this.clip.end - 0.08) / Math.max(0.1, this.clip.len - this.clip.end - 0.08))); if (u > 0) mix(a, this.base, u, out); } return out;
  }
  loco(dt, out) {
    out.set(this.base); const sp = Math.hypot(this.vel.x, this.vel.z), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), vf = this.vel.x * sn + this.vel.z * cs, vr = -(this.vel.x * cs - this.vel.z * sn), k = clamp(sp / 1.2);
    const br = Math.sin(this.time * 1.9); out[1] += br * 0.008; out[10] += br * 0.012; out[3] += br * 0.8;
    this.gait = damp(this.gait, k, 10, dt); if (this.gait > 0.02) {
      const f = (1.25 + sp * 0.21) / Math.sqrt(this.scale), A = Math.min(0.62, (sp * 0.25) / f / this.scale), dx = vr / (sp || 1), dz = vf / (sp || 1), run = clamp((sp - 2.6) / 3); this.phase += f * dt; const g = this.gait;
      for (const [o, ph] of [[21, 0], [24, 0.5]]) { const p = (this.phase + ph) % 1; let s, y; if (p < 0.5) { s = 1 - p * 4; y = 0; } else { const u = (p - 0.5) * 2; s = -1 + 2 * ease.s(u); y = Math.sin(u * Math.PI) * (0.1 + run * 0.15); } const bx = (o === 21 ? -0.12 : 0.12); out[o] = lerp(out[o], bx + dx * s * A, g); out[o + 2] = lerp(out[o + 2], dz * s * A, g); out[o + 1] = lerp(0, y, g); }
      out[1] += g * (Math.cos(this.phase * 12.566) * 0.022 - 0.03 * run - 0.02); out[3] += g * vf * 2.6; out[5] += g * vr * -1.8; out[4] += Math.sin(this.phase * 6.283) * 5 * g; out[9] += g * run * 0.14; out[10] += Math.sin(this.phase * 12.566) * 0.015 * g - run * g * 0.12;
      if (run > 0) { out[12] = lerp(out[12], 0.35, run * g * 0.8); out[13] = lerp(out[13], -0.1, run * g * 0.8); out[14] = lerp(out[14], -0.7, run * g * 0.8); out[11] = lerp(out[11], 0.02, run * g * 0.8); out[9] = lerp(out[9], 0.36, run * g * 0.8); }
    }
    this.vr = vr; return out;
  }
  update(dt, t) {
    this.time += dt; const o = this.out;
    if (this.clip) { this.t += dt; this.evalClip(this.t, o); } else { this.loco(dt, o); if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendT); mix(this.from, o, ease.s(this.blend), this.tmp ||= new Float32Array(LEN)); o.set(this.tmp); } }
    this.cur.set(o);
    this.flinchV += (-this.flinch * 260 - this.flinchV * 19) * dt; this.flinch += this.flinchV * dt; const fl = clamp(this.flinch, -0.6, 0.6); o[3] -= fl * 26; o[4] += fl * 26 * this.fDir; o[2] -= fl * 0.12; o[10] -= fl * 0.05;
    if (this.hold) this.hold(o, dt);
    this.root.rotation.y = this.yaw + this.spin; this.solve(o, dt); this.root.updateMatrixWorld(true);
    const { hip, neck, kR, kL, sR, sL } = this.j, S = this.scale; [[hip, 0.19], [this.j.piv, 0.17], [_e.copy(neck).lerp(hip, 0.3), 0.19], [_e.clone().copy(neck), 0.1], [kR, 0.165], [kL, 0.165], [V().copy(neck).setY(neck.y + 0.1), 0.115]].forEach(([p, r], i) => { _d.copy(p).applyMatrix4(this.root.matrixWorld); const c = this.cols[i]; c.x = _d.x; c.y = _d.y; c.z = _d.z; c.r = r * S; });
    if (dt > 0) for (const c of this.cloths) c.step(dt, this.cols, S, t);
  }
  hand(o, i, out) { return out.set(-(o[i] + o[0]), o[i + 1] + o[1] * 0.75, o[i + 2] + o[2]); }
  tipAt(t, side, a, b) { // blade position at any moment of the current clip, for smooth trails between frames
    const o = (this.tmp2 ||= new Float32Array(LEN)); this.evalClip(t, o); const i = side ? 15 : 9; this.hand(o, i, a); _d.set(-o[i + 3], o[i + 4], o[i + 5]).normalize(); b.copy(a).addScaledVector(_d, this.reach + (this.look === 'ferry' ? 0.0 : 0)); a.addScaledVector(_d, this.look === 'ferry' ? 0.85 : 0.3); a.applyMatrix4(this.root.matrixWorld); b.applyMatrix4(this.root.matrixWorld);
  }
  solve(o, dt) {
    const j = this.j, p = this.parts, L = this.L; j.hip.set(-o[0], 0.93 + o[1], o[2]);
    this.pelQ.setFromEuler(_E.set(o[3] * 0.3 * D, o[6] * D, o[5] * 0.4 * D, 'YXZ')); this.chQ.setFromEuler(_E.set(o[3] * D, o[4] * D, o[5] * D, 'YXZ'));
    p.pel.position.copy(j.hip); p.pel.quaternion.copy(this.pelQ); j.piv.set(0, 0.11, 0).applyQuaternion(this.pelQ).add(j.hip); p.chest.position.copy(j.piv); p.chest.quaternion.copy(this.chQ);
    const ch = (v, x, y, z) => v.set(x, y, z).applyQuaternion(this.chQ).add(j.piv), wd = this.look === 'bell' ? 0.225 : 0.18; ch(j.neck, 0, this.look === 'bell' ? 0.475 : 0.487, 0.012); ch(j.sR, -wd, 0.395, 0); ch(j.sL, wd, 0.395, 0);
    p.head.position.copy(j.neck); p.head.quaternion.setFromEuler(_E.set((o[7] + o[3] * 0.25) * D, (o[8] + o[4] * 0.18) * D, 0, 'YXZ'));
    // weapon hand
    const B = _e.set(-o[12], o[13], o[14]).normalize().clone(), hR = this.hand(o, 9, j.hR), pole = V(-0.75, -0.75, -0.55);
    ik(j.sR, hR, L.ua, L.fa, pole, j.eR, j.wR); aim(p.uaR, j.sR, j.eR, _d.set(0, 0, 1).clone()); aim(p.faR, j.eR, j.wR, V(0, 0, 1)); 
    const ed = (e, B, last) => { if (dt > 0) { const v = _a.subVectors(B, last).divideScalar(dt); if (v.length() > 3.5) { v.addScaledVector(B, -v.dot(B)).normalize(); e.lerp(v, 0.45); } else e.lerp(_b.set(0, -0.4, 1), 0.06); last.copy(B); } e.addScaledVector(B, -e.dot(B)); if (e.lengthSq() < 1e-3) e.set(1, 0, 0); e.normalize(); };
    const place = (w, pos, B, e) => { w.position.copy(pos); _a.crossVectors(B, e).normalize(); _m.makeBasis(_a, B, e); w.quaternion.setFromRotationMatrix(_m); };
    ed(this.edge, B, this.lastB); place(p.wp, j.wR, B, this.edge); j.tip.copy(j.wR).addScaledVector(B, this.reach); j.mid.copy(j.wR).addScaledVector(B, this.reach * 0.6);
    // off hand: on the grip, or free, or holding a second blade
    const g = p.wp2 ? 0 : o[27], hL = this.hand(o, 15, j.hL); if (g > 0) { const off = this.look === 'ferry' ? 0.42 : this.look === 'bell' ? -0.3 : -0.115; hL.lerp(_d.copy(j.wR).addScaledVector(B, off), g); }
    ik(j.sL, hL, L.ua, L.fa, V(0.75, -0.75, -0.55), j.eL, j.wL); aim(p.uaL, j.sL, j.eL, V(0, 0, 1)); aim(p.faL, j.eL, j.wL, V(0, 0, 1)); 
    if (p.wp2) { const B2 = _e.set(-o[18], o[19], o[20]).normalize().clone(); ed(this.edge2, B2, this.lastB2); place(p.wp2, j.wL, B2, this.edge2); j.tip2.copy(j.wL).addScaledVector(B2, this.reach); }
    // fists: hilt axis along the blade, knuckles in line with the forearm
    const fst = (h, e, w, ax) => { const z = _a.subVectors(w, e).normalize(), y = _b.copy(ax).normalize(); z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 0.02) z.copy(this.edge); z.normalize(); _c.crossVectors(y, z); _m.makeBasis(_c, y, z); h.quaternion.setFromRotationMatrix(_m); h.position.copy(w); };
    fst(p.haR, j.eR, j.wR, B); if (p.wp2) fst(p.haL, j.eL, j.wL, this.lastB2); else { const fa = V().subVectors(j.wL, j.eL).normalize(), up = V(0.15, 1, 0.1).addScaledVector(fa, -fa.y).normalize(); fst(p.haL, j.eL, j.wL, up.lerp(B, clamp(g))); }
    // legs
    for (const [s, x, i] of [['R', -1, 24], ['L', 1, 21]]) { const hp = V(x * 0.095, -0.05, 0).applyQuaternion(this.pelQ).add(j.hip), a = j['a' + s], k = j['k' + s]; const tg = V(-o[i], o[i + 1] + 0.085, o[i + 2]); ik(hp, tg, L.th, L.sh, V(x * 0.28, 0, 1), k, a); aim(p['th' + s], hp, k, V(0, 0, 1)); aim(p['sh' + s], k, a, V(0, 0, 1)); p['ft' + s].position.copy(a); p['ft' + s].rotation.set(clamp(o[i + 1] * 2.2 + (o[i + 2] < -0.25 ? 0.25 : 0), 0, 0.9), x * 0.22, 0); }
  }
  world(k, out = V()) { return out.copy(this.j[k]).applyMatrix4(this.root.matrixWorld); }
  resetCloth() { this.cloths.forEach((c) => (c.fresh = true)); }
  show(v) { this.root.visible = v; this.cloths.forEach((c) => (c.mesh.visible = v)); }
  hit(dir, k = 1) { this.flinchV += 7 * k; this.fDir = dir; }
  dispose() { this.scene.remove(this.root); this.cloths.forEach((c) => { this.scene.remove(c.mesh); c.g.dispose(); }); this.root.traverse((o) => { o.geometry?.dispose(); }); }
}
const m0 = (m) => m('#3a1712', 0.6);
const STANCES = {
  ferry: { h: [0.2, 1.0, 0.18], b: [-0.3, 0.42, 0.86], torso: [8, -24, 0], pel: [-20], fL: [-0.16, 0, 0.26], fR: [0.2, 0, -0.26], hip: [0, -0.06, 0] },
  shrike: { h: [0.4, 1.0, 0.2], b: [0.25, 0.25, 0.94], h2: [-0.3, 1.18, 0.34], b2: [0.45, 0.72, 0.5], grip: [0], torso: [9, 10, 0], hip: [0, -0.12, 0], fL: [-0.18, 0, 0.28], fR: [0.18, 0, -0.26] },
  bell: { h: [0.28, 0.98, 0.1], b: [0.45, -0.35, 0.82], h2: [-0.36, 0.86, 0.08], grip: [0], torso: [4, -8, 0], hip: [0, -0.04, 0], fL: [-0.21, 0, 0.16], fR: [0.23, 0, -0.18] },
};

const hi = (k) => ({ h: [0.1, 1.72 + k * 0.12, -0.02 - k * 0.08], b: [0.1, 0.5 - k * 0.5, -0.86], torso: [-8 - k * 12, -12 - k * 10, 0], fL: [-0.2, 0, -0.34], fR: [0.2, 0, 0.26], grip: [1] });
const hiL = (n) => (n % 2 ? { h: [-0.32, 1.5, 0.3], b: [-0.6, 0.6, 0.3] } : { h: [0.36, 1.5, 0.3], b: [0.6, 0.6, 0.3] }), loR = (n) => (n % 2 ? { h: [0.42, 0.95, 0.3], b: [0.85, -0.3, 0.2] } : { h: [-0.36, 0.92, 0.3], b: [-0.85, -0.3, 0.2] });
const clip = (len, keys, o = {}) => ({ len, keys: keys.map(([t, p, e]) => ({ t, p, e: e || 's' })), hits: [], segs: [], sw: [], ...o });
export const CLIPS = {
  guard: () => clip(1e9, [[0.07, { h: [0.17, 1.32, 0.4], b: [-0.72, 0.62, 0.22], h2: [-0.17, 1.32, 0.4], b2: [0.72, 0.62, 0.22], torso: [4, -10, 0], hip: [0, -0.12, -0.03] }, 'o']]),
  deflect: (s) => clip(0.24, [[0.04, { h: [s * 0.12, 1.4, 0.52], b: [-0.7 * s, 0.6, 0.35], h2: [-0.12, 1.38, 0.5], b2: [0.7, 0.6, 0.3], torso: [0, -26 * s, 0], hip: [0, -0.1, 0.03] }, 'o'], [0.24, { h: [0.17, 1.32, 0.42], b: [-0.72, 0.62, 0.22], h2: [-0.17, 1.32, 0.4], b2: [0.72, 0.62, 0.22], torso: [4, -10, 0], hip: [0, -0.12, 0] }]]),
  dodge: (r, f) => clip(0.42, [[0.07, { hip: [r * 0.05, -0.26, f * 0.05], torso: [f * 20 + 10, -10, r * -20], fL: [-0.2 - r * 0.25, 0, -f * 0.35 - 0.05], fR: [0.2 - r * 0.25, 0, -f * 0.35 + 0.1], h: [0.34, 0.95, 0.05], b: [0.4, -0.25, -0.85] }, 'o'], [0.24, { hip: [0, -0.3, 0], torso: [f * 14 + 12, -14, r * -14], fL: [-0.2 + r * 0.12, 0, f * 0.3 - 0.1], fR: [0.2 + r * 0.12, 0, f * 0.3 + 0.1], h: [0.34, 0.95, 0.05], b: [0.4, -0.25, -0.85] }], [0.42, { hip: [0, -0.12, 0] }]]),
  hurt: (s) => clip(0.42, [[0.07, { torso: [-20, 30 * s, 8 * s], hip: [0, -0.1, -0.16], h: [0.4, 1.0, 0.1], b: [0.6, 0.4, 0.5], head: [-14, 0], fR: [0.2, 0, -0.1], fL: [-0.2, 0, -0.42] }, 'o'], [0.42, {}]]),
  stagger: () => clip(1.15, [[0.1, { torso: [-26, 20, 0], hip: [0, -0.08, -0.2], h: [0.5, 1.5, -0.1], b: [0.5, 0.7, -0.5], h2: [-0.5, 1.3, 0], b2: [-0.5, 0.7, -0.4], grip: [0], head: [-16, 0], fL: [-0.2, 0, -0.45], fR: [0.22, 0, 0.05] }, 'o'], [0.6, { torso: [22, -12, 0], hip: [0, -0.26, -0.12], h: [0.36, 0.8, 0.2], b: [0.3, -0.5, 0.7], h2: [-0.3, 0.7, 0.2], b2: [-0.3, -0.5, 0.7], grip: [0], head: [10, 0] }], [1.15, {}]]),
  broken: () => clip(1e9, [[0.12, { torso: [-28, 16, 0], hip: [0, -0.1, -0.2], h: [0.5, 1.4, 0], b: [0.4, 0.8, -0.4], h2: [-0.5, 1.2, 0], grip: [0], head: [-18, 0] }, 'o'], [0.6, { torso: [34, -8, 4], hip: [0, -0.42, -0.02], h: [0.26, 0.82, 0.42], b: [0.05, -0.93, 0.22], h2: [-0.22, 0.55, 0.3], b2: [-0.3, -0.7, 0.4], grip: [0], head: [22, 0], fR: [0.17, 0, 0.26], fL: [-0.17, 0.02, -0.42] }], [1.6, { torso: [37, -8, 4], hip: [0, -0.44, -0.02], h: [0.26, 0.8, 0.42], b: [0.05, -0.93, 0.22], h2: [-0.22, 0.52, 0.3], b2: [-0.3, -0.7, 0.4], grip: [0], head: [28, 0], fR: [0.17, 0, 0.26], fL: [-0.17, 0.02, -0.42] }]]),
  charge: () => clip(1e9, [[0.16, { ...hi(0), hip: [0, -0.12, -0.06] }, 'o'], [0.8, { ...hi(1), hip: [0, -0.24, -0.12] }, 'o']]),
  knock: () => clip(1.5, [[0.12, { torso: [-38, 24, 10], hip: [0, -0.02, -0.25], h: [0.6, 1.5, -0.1], b: [0.6, 0.7, 0.1], h2: [-0.6, 1.4, 0], grip: [0], head: [-26, 0], fR: [0.2, 0.12, 0.3], fL: [-0.2, 0.05, -0.1] }, 'o'], [0.42, { torso: [-16, 0, 0], hip: [0, -0.5, -0.3], h: [0.5, 0.75, 0], b: [0.6, 0.1, 0.6], h2: [-0.45, 0.4, -0.3], grip: [0], head: [8, 0], fR: [0.2, 0.02, 0.35], fL: [-0.2, 0, 0.1] }, 'i'], [0.85, { torso: [28, 0, 0], hip: [0, -0.5, -0.1], h: [0.36, 0.7, 0.35], b: [0.3, -0.7, 0.4], h2: [-0.2, 0.5, 0.25], grip: [0], head: [10, 0], fR: [0.18, 0, 0.3], fL: [-0.17, 0.02, -0.4] }], [1.5, {}]]),
  stand: () => clip(1e9, [[0.3, { torso: [1, 4, 0], pel: [0], hip: [0, 0.0, 0], head: [0, 0], h: [0.33, 0.86, 0.1], b: [0.22, -0.8, 0.5], h2: [-0.28, 0.86, 0.06], grip: [0], fL: [-0.13, 0, -0.04], fR: [0.13, 0, 0.05] }]]),
  raise: () => clip(1e9, [[0.35, { torso: [12, 0, 0], hip: [0, -0.2, 0], h: [0.18, 0.95, 0.42], b: [0, -0.96, 0.1], h2: [-0.1, 1.1, 0.4], head: [16, 0], grip: [1], fL: [-0.2, 0, -0.3], fR: [0.2, 0, 0.25] }], [0.95, { torso: [-14, 0, 0], hip: [0, -0.02, 0], h: [0.3, 1.86, 0.1], b: [0.05, 0.99, 0.08], h2: [-0.34, 1.05, 0.15], grip: [0], head: [-20, 0], fL: [-0.2, 0, -0.2], fR: [0.2, 0, 0.15] }, 'o']]),
  command: () => clip(1e9, [[0.12, { torso: [22, -10, 0], hip: [0, -0.22, 0.08], h: [0.16, 0.86, 0.66], b: [0, -0.35, 0.94], h2: [-0.4, 1.0, -0.1], grip: [0], head: [6, 0], fL: [-0.2, 0, -0.42], fR: [0.2, 0, 0.36] }, 'o']]),
  leap: () => clip(1e9, [[0.28, { hip: [0, -0.38, 0], torso: [32, 0, 0], h: [0.3, 0.8, -0.1], b: [0.3, -0.3, -0.9], h2: [0.2, 0.8, -0.05], fL: [-0.24, 0, 0], fR: [0.24, 0, 0] }, 'o'], [0.5, { ...hi(1), torso: [-26, 0, 0], hip: [0, 0.05, 0], fL: [-0.2, 0.5, -0.35], fR: [0.2, 0.55, 0.12], head: [14, 0] }, 'o']]),
  smash: () => clip(1e9, [[0.09, { torso: [44, 0, 0], hip: [0, -0.44, 0.1], h: [0.02, 0.6, 0.62], b: [0, -0.32, 0.95], head: [6, 0], fL: [-0.26, 0, -0.42], fR: [0.24, 0, 0.42] }, 'i'], [0.9, { torso: [46, 0, 0], hip: [0, -0.46, 0.1], h: [0.02, 0.58, 0.6], b: [0, -0.34, 0.94], head: [2, 0], fL: [-0.26, 0, -0.42], fR: [0.24, 0, 0.42] }]]),
  slash: (n) => clip(1e9, [[0.045, { ...hiL(n), torso: [10, n % 2 ? 40 : -40, 0], hip: [0, -0.2, 0.05], fL: [-0.2, 0, -0.45], fR: [0.2, 0, 0.42] }, 'i'], [0.12, { ...loR(n), torso: [16, n % 2 ? -48 : 48, 0], hip: [0, -0.26, 0.1], fL: [-0.2, 0, -0.5], fR: [0.2, 0, 0.5] }, 'o']]),
  air: () => clip(1e9, [[0.1, { torso: [-38, 30, 0], hip: [0, 0, 0], h: [0.7, 1.2, -0.2], b: [0.8, 0.3, -0.4], h2: [-0.7, 1.3, -0.1], grip: [0], head: [-34, 0], fL: [-0.35, 0.25, 0.3], fR: [0.3, 0.1, -0.3] }, 'o']]),
  heal: () => clip(1.15, [[0.25, { h2: [-0.04, 1.5, 0.2], grip: [0], h: [0.36, 0.9, 0.05], b: [0.3, -0.7, 0.4], torso: [-8, 6, 0], head: [-18, 0] }], [0.8, { h2: [-0.03, 1.53, 0.18], grip: [0], h: [0.36, 0.9, 0.05], b: [0.3, -0.7, 0.4], torso: [-12, 6, 0], head: [-24, 0] }], [1.15, {}]]),
  iai: () => clip(1e9, [[0.3, { hip: [0, -0.3, -0.05], torso: [28, 38, 0], pel: [20], h: [-0.2, 0.92, 0.12], b: [-0.42, -0.12, -0.9], h2: [-0.24, 0.92, 0.02], grip: [0], fR: [0.18, 0, 0.42], fL: [-0.18, 0, -0.42] }]]),
  iaiEnd: () => clip(1e9, [[0.05, { hip: [0, -0.26, 0.1], torso: [18, -20, 0], h: [0.1, 1.2, 0.62], b: [0, 0.1, 1], h2: [-0.4, 0.9, -0.1], grip: [0], fR: [0.16, 0, 0.6], fL: [-0.17, 0, -0.55] }, 'l'], [0.1, { hip: [0, -0.3, 0.12], torso: [16, -56, 0], h: [0.52, 1.28, 0.1], b: [0.9, 0.2, -0.3], h2: [-0.45, 0.9, -0.1], grip: [0], fR: [0.16, 0, 0.6], fL: [-0.17, 0, -0.55] }, 'o'], [0.9, { hip: [0, -0.28, 0.12], torso: [14, -58, 0], h: [0.54, 1.24, 0.08], b: [0.92, 0.1, -0.3], h2: [-0.45, 0.9, -0.1], grip: [0], fR: [0.16, 0, 0.6], fL: [-0.17, 0, -0.55] }]]),
  noto: () => clip(1.4, [[0.5, { h: [0.3, 1.0, 0.25], b: [0.5, 0.0, 0.8], h2: [-0.24, 0.92, 0.05], grip: [0] }], [1.0, { h: [-0.12, 0.98, 0.25], b: [-0.3, -0.12, -0.92], h2: [-0.26, 0.92, 0.05], grip: [0], torso: [6, 14, 0] }], [1.4, { h: [-0.12, 0.98, 0.25], b: [-0.3, -0.12, -0.92], h2: [-0.26, 0.92, 0.05], grip: [0], torso: [2, 6, 0], hip: [0, 0, 0] }]]),
  dead: () => clip(1e9, [[0.15, { torso: [-24, 14, 0], hip: [0, -0.1, -0.18], h: [0.5, 1.3, 0.1], b: [0.5, 0.6, 0.3], h2: [-0.45, 1.1, 0], grip: [0], head: [-20, 0] }, 'o'], [0.9, { torso: [24, 0, 0], hip: [0, -0.5, -0.1], h: [0.34, 0.62, 0.3], b: [0.3, -0.5, 0.8], h2: [-0.3, 0.5, 0.25], b2: [-0.3, -0.5, 0.8], grip: [0], head: [26, 0], fR: [0.17, 0.02, -0.4], fL: [-0.17, 0.02, -0.42] }, 's'], [1.7, { torso: [66, 8, 6], hip: [0, -0.6, 0.02], h: [0.42, 0.2, 0.55], b: [0.6, -0.12, 0.8], h2: [-0.3, 0.12, 0.6], b2: [-0.6, -0.1, 0.8], grip: [0], head: [34, 0], fR: [0.17, 0.02, -0.5], fL: [-0.17, 0.02, -0.52] }, 'i']]),
  roar: () => clip(1.9, [[0.4, { torso: [30, 0, 0], hip: [0, -0.28, 0], h: [0.3, 0.8, 0.25], b: [0.2, -0.4, 0.8], h2: [-0.3, 0.8, 0.25], b2: [-0.2, -0.4, 0.8], grip: [0], head: [16, 0] }], [0.62, { torso: [-24, 0, 0], hip: [0, 0.0, -0.02], h: [0.62, 1.32, 0.0], b: [0.75, 0.62, 0.1], h2: [-0.62, 1.3, 0.0], b2: [-0.75, 0.62, 0.1], grip: [0], head: [-26, 0], fL: [-0.28, 0, 0.1], fR: [0.28, 0, -0.1] }, 'o'], [1.5, { torso: [-27, 0, 0], hip: [0, 0.0, -0.02], h: [0.64, 1.36, 0.0], b: [0.75, 0.66, 0.1], h2: [-0.64, 1.34, 0.0], b2: [-0.75, 0.66, 0.1], grip: [0], head: [-28, 0], fL: [-0.28, 0, 0.1], fR: [0.28, 0, -0.1] }], [1.9, {}]]),
};
