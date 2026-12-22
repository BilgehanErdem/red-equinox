import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, lerp, smooth, noise2 } from './util.js';

/* Geometry kit. Faces and masks are signed distance fields that a dense grid of vertices is shrink-wrapped onto,
   so eyelids, lips and wrinkles are real geometry with exact normals. Armour is built plate by plate. Colour and
   ambient occlusion are baked into vertex colours, so one material per surface kind draws a whole limb. */

const C = new THREE.Color();
export const rgb = (h) => { C.set(h); return [C.r, C.g, C.b]; };
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const TAU = Math.PI * 2;

/* ---------- distance field pieces ---------- */
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), d = a / rx, e = b / ry, f = c / rz, k1 = Math.sqrt(d * d + e * e + f * f); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const cap = (x, y, z, ax, ay, az, bx, by, bz, r0, r1 = r0) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); const a = px - dx * h, b = py - dy * h, c = pz - dz * h; return Math.sqrt(a * a + b * b + c * c) - lerp(r0, r1, h); };
export const seg2 = (x, y, ax, ay, bx, by) => { const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay, h = clamp((px * dx + py * dy) / (dx * dx + dy * dy)); return Math.hypot(px - dx * h, py - dy * h); };
const ink = (d, w, soft = 0.012) => 1 - smooth(w - soft, w + soft, d);

/* ---------- shrink-wrap ---------- */
// Directions are spread unevenly so most vertices land on the face.
function spread(n, dens) { const a = [0]; for (let i = 1; i <= 400; i++) a.push(a[i - 1] + dens((i - 0.5) / 400)); const out = []; let k = 0; for (let i = 0; i <= n; i++) { const t = (a[400] * i) / n; while (k < 399 && a[k + 1] < t) k++; out.push((k + (t - a[k]) / (a[k + 1] - a[k])) / 400); } return out; }
const S = 0.1, CY = 0.125; // sculpt units to metres, head centre height
export const LOD = { k: 1 }; // phones build lighter meshes
export function wrap(f, paint, o = {}) {
  const nu = Math.round((o.nu || 200) * LOD.k), nv = Math.round((o.nv || 170) * LOD.k), o0 = o.c || [0, -0.12, 0.1], pos = [], nor = [], col = [], idx = [];
  const us = spread(nu, (t) => 0.28 + 1.5 * Math.exp(-Math.pow((t - 0.5) * 6.2, 2))), vs = spread(nv, (t) => 0.5 + Math.exp(-Math.pow((t - 0.55) * 4.4, 2)));
  const lim = o.lim, e = 0.007, k4 = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], row = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    let az = (us[i] - 0.5) * TAU, el = vs[j] * Math.PI; if (lim) { const L = lim(us[i] * 2 - 1, vs[j]); az = L[0]; el = L[1]; }
    const dx = Math.sin(el) * Math.sin(az), dy = Math.cos(el), dz = Math.sin(el) * Math.cos(az); let t = o.r || 1.75, d = 1;
    for (let s = 0; s < 34 && Math.abs(d) > 0.0012; s++) { d = f(o0[0] + dx * t, o0[1] + dy * t, o0[2] + dz * t); t -= d * 0.8; if (t < 0.05) { t = 0.05; break; } }
    const x = o0[0] + dx * t, y = o0[1] + dy * t, z = o0[2] + dz * t; let nx = 0, ny = 0, nz = 0; for (const q of k4) { const v = f(x + q[0] * e, y + q[1] * e, z + q[2] * e); nx += q[0] * v; ny += q[1] * v; nz += q[2] * v; } const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ao = clamp(0.32 + 0.68 * f(x + nx * 0.09, y + ny * 0.09, z + nz * 0.09) / 0.09) * clamp(0.5 + 0.5 * f(x + nx * 0.22, y + ny * 0.22, z + nz * 0.22) / 0.22);
    const c = paint(x, y, z, nx, ny, nz); pos.push(x * S, y * S + CY, z * S); nor.push(nx, ny, nz); col.push(c[0] * ao, c[1] * ao, c[2] * ao, c[3] ?? 1);
    if (i && j) { const a = j * row + i; idx.push(a - row - 1, a - 1, a - row, a - row, a - 1, a); }
  }
  if (lim && o.rim !== 0) { // turn the edge inwards so a mask reads as a carved shell with thickness
    const edge = []; for (let i = 0; i <= nu; i++) edge.push(i); for (let j = 1; j <= nv; j++) edge.push(j * row + nu); for (let i = nu - 1; i >= 0; i--) edge.push(nv * row + i); for (let j = nv - 1; j > 0; j--) edge.push(j * row);
    const b0 = pos.length / 3, q = 1 - (o.rim || 0.1); edge.forEach((a) => { for (const m of [1, q]) { pos.push(pos[a * 3] * m, (pos[a * 3 + 1] - CY) * m + CY, pos[a * 3 + 2] * m - (m < 1 ? 0.002 : 0)); const l = Math.hypot(pos[a * 3], pos[a * 3 + 1] - CY) || 1; nor.push(pos[a * 3] / l, (pos[a * 3 + 1] - CY) / l, 0); const k = m < 1 ? 0.25 : 0.8; col.push(col[a * 4] * k, col[a * 4 + 1] * k, col[a * 4 + 2] * k, 1); } });
    for (let i = 0; i < edge.length; i++) { const a = b0 + i * 2, b = b0 + ((i + 1) % edge.length) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b); }
  }
  return geo(pos, nor, col, idx);
}
function geo(pos, nor, col, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; }

/* ---------- human faces ---------- */
export const FACE = { // proportions per character
  player: { jaw: 0.6, cheek: 1, nose: 1, age: 0.12, brow: 1, lid: 0.9, lip: 1, skin: '#c08a68', scar: 1, stub: 0.55, iris: '#4a2c17', browC: '#120d0c' },
  ferry: { jaw: 0.52, cheek: 1.35, nose: 1.25, age: 1, brow: 1.35, lid: 0.7, lip: 0.65, skin: '#97765a', scar: 0, stub: 0.3, iris: '#ff7a2a', browC: '#b9b2a6', glow: 1 },
  shrike: { jaw: 0.52, cheek: 0.75, nose: 0.82, age: 0, brow: 0.45, lid: 0.95, lip: 1.25, skin: '#dcc0b0', scar: 0, stub: 0, iris: '#a01c22', browC: '#1b1214', lipC: '#8e1420', paint: 1 },
  bell: { jaw: 0.7, cheek: 1.15, nose: 1.2, age: 0.75, brow: 1.45, lid: 0.8, lip: 0.9, skin: '#8a5a44', scar: 2, stub: 0.8, iris: '#ffb03a', browC: '#0f0b0b', glow: 1 },
};
const EX = 0.315, EY = 0.0, EZ = 0.665, ER = 0.172;
export function headF(P) {
  const { jaw, cheek, nose, age, brow, lid, lip } = P;
  return (X, y, z) => {
    const x = Math.sqrt(X * X + 0.0004); let d = ell(x, y, z, 0, 0.34, -0.16, 0.745, 0.87, 0.96);
    d = smin(d, ell(x, y, z, 0, -0.32, 0.2, jaw - 0.02, 0.86, 0.67), 0.3); d = smin(d, ell(x, y, z, jaw * 0.72, -0.62, 0.12, 0.16, 0.26, 0.3), 0.25);
    d = smin(d, ell(x, y, z, 0, -1.0, 0.66, 0.2 + jaw * 0.08, 0.17, 0.17), 0.26);
    d = smin(d, ell(x, y, z, 0.43, -0.2, 0.54, 0.22, 0.13, 0.22 * cheek), 0.2);
    d = smin(d, cap(x, y, z, 0.1, 0.19, 0.8, 0.52, 0.25, 0.55, 0.07 + 0.03 * brow), 0.16);
    d = smax(d, -ell(x, y, z, EX - 0.02, EY + 0.01, 0.93, 0.21, 0.135, 0.17), 0.13);
    if (age > 0.3) d = smax(d, -ell(x, y, z, 0.47, -0.55, 0.72, 0.13, 0.24, 0.1 * age), 0.25);
    // nose
    d = smin(d, cap(x, y, z, 0, 0.12, 0.8, 0, -0.27, 0.99 + 0.05 * nose, 0.062, 0.085 * nose), 0.11); d = smin(d, ell(x, y, z, 0, -0.335, 1.0 + 0.045 * nose, 0.1 * nose, 0.085, 0.1), 0.06); d = smin(d, ell(x, y, z, 0.105 * nose, -0.365, 0.945, 0.062, 0.062, 0.09), 0.05); d = smax(d, -ell(x, y, z, 0.055, -0.435, 1.0, 0.032, 0.03, 0.06), 0.03);
    // mouth
    d = smin(d, ell(x, y, z, 0, -0.63, 0.7, 0.3, 0.22, 0.2), 0.16); d = smax(d, -cap(x, y, z, 0, -0.44, 0.99, 0, -0.54, 0.965, 0.018), 0.04);
    d = smin(d, ell(x, y, z, 0.075, -0.588, 0.875, 0.15, 0.036 * lip + 0.008, 0.062), 0.035); d = smin(d, ell(x, y, z, 0, -0.69, 0.865, 0.17, 0.046 * lip + 0.008, 0.066), 0.04);
    d = smax(d, -cap(x, y, z, 0, -0.638, 0.97, 0.25, -0.645, 0.8, 0.011), 0.022); d = smax(d, -cap(x, y, z, 0, -0.79, 0.93, 0.1, -0.79, 0.9, 0.03), 0.09);
    // lids with an almond opening, then the folds around them
    const q = x - EX; d = smin(d, Math.sqrt(q * q + (y - EY) * (y - EY) + (z - EZ) * (z - EZ)) - ER * 1.13, 0.035);
    const u = q / 0.158, up = 0.066 * lid * (1 - u * u) + q * 0.1, dn = -0.042 * (1 - u * u) + q * 0.1; if (z > 0.6 && Math.abs(q) < 0.24) { const s = Math.max(y - EY - up, dn - (y - EY)); d = smax(d, -Math.max(s * 0.9, 0.66 - z), 0.014); }
    d = smax(d, -cap(x, y, z, EX - 0.13, EY + 0.075 * lid + 0.02, 0.845, EX + 0.17, EY + 0.075, 0.75, 0.007), 0.022);
    d = smax(d, -cap(x, y, z, 0.17, -0.33, 0.96, 0.31, -0.64, 0.79, 0.006 + 0.014 * age), 0.07);
    if (age > 0.05) { // forehead, crow's feet and under-eye creases
      const w = age * 0.011; if (y > 0.3 && y < 0.85 && z > 0.3) d += w * Math.sin(y * 42 + Math.sin(X * 5) * 0.8) * smooth(0.3, 0.42, y) * smooth(0.85, 0.7, y); if (x > 0.5 && z > 0.2 && Math.abs(y) < 0.2) d += w * 0.45 * Math.sin(Math.atan2(y - 0.02, x - 0.38) * 19) * smooth(0.5, 0.56, x) * smooth(0.72, 0.62, x) * smooth(0.2, 0.12, Math.abs(y)); d = smax(d, -cap(x, y, z, 0.2, -0.13, 0.86, 0.42, -0.14, 0.75, 0.004 + 0.008 * age), 0.05);
      if (brow > 1) d = smax(d, -cap(x, y, z, 0.05, 0.17, 0.98, 0.065, 0.32, 0.93, 0.01), 0.05);
    }
    return d;
  };
}
export function headPaint(P) {
  const sk = rgb(P.skin), red = [sk[0] * 1.02, sk[1] * 0.58, sk[2] * 0.5], lp = P.lipC ? rgb(P.lipC) : [sk[0] * 0.72, sk[1] * 0.4, sk[2] * 0.38], bc = rgb(P.browC), dk = [0.02, 0.012, 0.012], { stub, scar, age } = P;
  return (X, y, z) => {
    const x = Math.abs(X); let c = sk; const n = noise2(X * 7 + 3, y * 7 + z * 5), n2 = noise2(X * 38, y * 38 + z * 21); c = mixc(c, red, 0.16 + 0.28 * Math.exp(-(Math.pow((x - 0.44) / 0.2, 2) + Math.pow((y + 0.26) / 0.18, 2))) + 0.3 * Math.exp(-(X * X * 60 + (y + 0.34) * (y + 0.34) * 50)) * (z > 0.9 ? 1 : 0)); const m = 0.84 + 0.2 * n + 0.12 * n2; c = [c[0] * m, c[1] * m, c[2] * m];
    if (age > 0.5) c = mixc(c, [sk[0] * 0.5, sk[1] * 0.42, sk[2] * 0.36], smooth(0.72, 0.8, noise2(X * 15 + 9, y * 15 + 2)) * 0.6);
    if (stub && z > 0.1) c = mixc(c, [0.05, 0.045, 0.05], stub * smooth(-0.42, -0.62, y - x * 0.28) * (0.35 + 0.5 * n2) * (1 - ink(Math.hypot(X * 0.55, (y + 0.64) * 1.6), 0.1, 0.03)));
    if (z > 0.6) {
      const lb = Math.max(Math.abs(X) / 0.235, Math.abs(y + 0.645) / (0.085 * (0.55 + 0.45 * P.lip) * Math.sqrt(Math.max(0.02, 1 - Math.pow(X / 0.25, 2))))); c = mixc(c, lp, 0.88 * (1 - smooth(0.82, 1.08, lb))); c = mixc(c, dk, ink(Math.abs(y + 0.64), 0.009, 0.008) * (x < 0.23 ? 0.9 : 0));
      const q = x - EX, u = q / 0.165, ey = y - EY - q * 0.1; if (Math.abs(u) < 1.2) { const up = 0.07 * P.lid * (1 - u * u); c = mixc(c, dk, 0.95 * ink(Math.abs(ey - up), 0.013, 0.011)); c = mixc(c, [sk[0] * 0.55, sk[1] * 0.25, sk[2] * 0.22], 0.7 * ink(Math.abs(ey + 0.045 * (1 - u * u)), 0.012, 0.012)); if (P.paint) c = mixc(c, [0.42, 0.012, 0.02], 0.9 * ink(seg2(x, y, 0.36, 0.06, 0.62, 0.17), 0.035, 0.02)); }
      c = mixc(c, [sk[0] * 0.5, sk[1] * 0.36, sk[2] * 0.36], 0.4 * Math.exp(-(Math.pow((x - 0.3) / 0.17, 2) + Math.pow((y + 0.1) / 0.06, 2))));
    }
    const by = 0.215 + (x - 0.1) * 0.12 - Math.max(0, x - 0.42) * 0.5, bw = 0.042 * (0.6 + 0.4 * P.brow) * (1 - 0.55 * smooth(0.3, 0.56, x)); if (z > 0.35 && x > 0.085 && x < 0.58) c = mixc(c, bc, 0.95 * ink(Math.abs(y - by), bw, 0.02) * (0.55 + 0.45 * noise2(X * 60 + y * 50, y * 14)));
    if (scar === 1 && z > 0.3) { const s = seg2(X, y, 0.4, 0.42, 0.5, -0.42); c = mixc(c, [0.46, 0.17, 0.14], 0.75 * ink(s, 0.016, 0.014)); } if (scar === 2) { const s = Math.min(seg2(X, y, -0.5, 0.35, 0.18, -0.2), seg2(X, y, -0.15, -0.5, -0.5, -0.9)); c = mixc(c, [0.32, 0.12, 0.09], 0.8 * ink(s, 0.022, 0.016)); }
    return c;
  };
}
export function eyeGeo(P, look = 0) { // concentric rings give a crisp iris; the front pole looks along +Z
  const ir = rgb(P.iris), A = [0, 0.15, 0.17, 0.3, 0.4, 0.43, 0.5, 0.8, 1.2, 1.7], col = [[0.004, 0.004, 0.004], [0.004, 0.004, 0.004], ir.map((v) => v * 1.5), ir, ir.map((v) => v * 0.35), ir.map((v) => v * 0.1), [0.62, 0.56, 0.52], [0.6, 0.5, 0.46], [0.42, 0.24, 0.2], [0.2, 0.08, 0.07]], pos = [], nor = [], cc = [], idx = [], n = 28;
  A.forEach((a, j) => { for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, x = Math.sin(a) * Math.cos(t), y = Math.sin(a) * Math.sin(t), z = Math.cos(a), b = 1 + (a < 0.43 ? 0.045 * (1 - a / 0.43) : 0); pos.push(x * b, y * b, z * b); nor.push(x, y, z); const s = (j > 1 && j < 5 ? 0.75 + 0.5 * noise2(i * 1.7, j) : 1) * (y > 0.1 ? 0.6 : 1); cc.push(...col[j].map((v) => v * s), 1); if (i && j) { const q = j * (n + 1) + i; idx.push(q - n - 2, q - 1, q - n - 1, q - n - 1, q - 1, q); } } });
  const one = geo(pos, nor, cc, idx).scale(ER * S, ER * S, ER * S), g = mergeGeometries([one.clone().rotateY(look).translate(EX * S, EY * S + CY, EZ * S), one.rotateY(look).translate(-EX * S, EY * S + CY, EZ * S)]); return g;
}
export function earsGeo(skin) { const f = (x, y, z) => { let d = ell(x, y, z, 0, 0, 0, 0.09, 0.27, 0.17); d = smax(d, -ell(x, y, z, 0.08, 0.02, 0.03, 0.07, 0.19, 0.1), 0.05); return smin(d, ell(x, y, z, 0.02, -0.02, 0.09, 0.04, 0.05, 0.04), 0.05); }, s = rgb(skin), g = wrap(f, () => [s[0], s[1] * 0.8, s[2] * 0.75], { nu: 30, nv: 26, c: [-0.01, 0, 0], r: 0.4 }).translate(0, -CY, 0).rotateY(-0.35).rotateX(-0.12), h = g.clone().scale(-1, 1, 1); flip(h); return mergeGeometries([g.translate(0.077, CY - 0.008, -0.008), h.translate(-0.077, CY - 0.008, -0.008)]); }
export function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } return g; }

/* ---------- tubes, cloth shells and plates ---------- */
export function rope(pts, r, seg = 12, sides = 7, flat = 1) { // tapered, capped tube. r: number or t => radius
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p)))), R = typeof r === 'function' ? r : () => r, fr = cv.computeFrenetFrames(seg, false), pos = [], idx = [], row = sides;
  for (let j = 0; j <= seg; j++) { const p = cv.getPointAt(j / seg), q = Math.max(1e-4, R(j / seg)); for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU, n = fr.normals[j], b = fr.binormals[j], c = Math.cos(a) * q, s = Math.sin(a) * q * flat; pos.push(p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s); if (j) { const k = j * row + i, k2 = j * row + ((i + 1) % sides); idx.push(k - row, k, k2 - row, k2 - row, k, k2); } } }
  const e0 = pos.length / 3, a = cv.getPointAt(0), b = cv.getPointAt(1); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; idx.push(e0, i, j, e0 + 1, seg * row + j, seg * row + i); } const g = geo(pos, null, null, idx); return g;
}
// A closed shell of elliptical rings [rx, rz, y, zoff]; fold(theta, t) pushes the surface to make drapery.
export function shell(rings, o = {}) {
  const nu = Math.round((o.nu || 56) * LOD.k), nv = Math.round((o.nv || 36) * LOD.k), f = o.fold, cv = (k, t) => { const n = rings.length - 1, x = t * n, i = Math.min(n - 1, x | 0), u = x - i, a = rings[Math.max(0, i - 1)][k] || 0, b = rings[i][k] || 0, c = rings[i + 1][k] || 0, d = rings[Math.min(n, i + 2)][k] || 0; return o.hard ? lerp(b, c, u) : 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); };
  const pos = [], col = [], idx = []; for (let j = 0; j <= nv; j++) { const t = j / nv, rx = cv(0, t), rz = cv(1, t), y = cv(2, t), z0 = cv(3, t); for (let i = 0; i <= nu; i++) { const a = (i / nu) * TAU, s = Math.sin(a), c = Math.cos(a), q = f ? f(a, t, s, c) : 0, sq = o.sq ? 1 + o.sq * Math.pow(Math.abs(Math.sin(2 * a)), 2) : 1; pos.push(s * (rx * sq + q), y, c * (rz * sq + q) + z0); const k = 1 + clamp(q / (o.amp || 0.012), -1, 1) * 0.38; col.push(k, k, k, 1); if (i && j) { const m = j * (nu + 1) + i, w = nu + 1; if (rings[0][2] > rings[rings.length - 1][2]) idx.push(m - w - 1, m - 1, m - w, m - w, m - 1, m); else idx.push(m - w - 1, m - w, m - 1, m - w, m, m - 1); } } }
  const g = geo(pos, null, col, idx), n = g.attributes.normal, w = nu + 1; for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } return g;
}
const ridge = (n) => { const v = 1 - Math.abs(2 * n - 1); return v * v; };
export const folds = (amp, fr = 3, tw = 5, sd = 0) => (a, t, s, c) => amp * (ridge(noise2(s * fr + t * tw + sd, c * fr - t * tw * 0.6 + sd * 1.7)) * 1.5 - 0.55 + (noise2(s * fr * 2.6 + t * tw * 2 + sd, c * fr * 2.6 + t * 3) - 0.5) * 0.7);
export const pleats = (amp, n = 12, sd = 0) => (a, t, s, c) => amp * (Math.pow(Math.abs(Math.sin(a * n * 0.5 + noise2(s * 2 + sd, c * 2 + t * 2) * 1.6)), 0.7) * 1.7 - 1.05) * smooth(0, 0.35, t) + amp * 0.6 * (noise2(s * 3 + sd, t * 5 + c * 3) - 0.5);

function plate(w, h, d, dome = 0.25) { // bevelled, slightly domed plate facing +Z
  if (!dome) { const a = w / 2, b = h / 2, i = a * 0.6, j = b * 0.75; return geo([-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0, -i, -j, d, i, -j, d, i, j, d, -i, j, d], null, null, [4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]); }
  const X = [-0.5, -0.4, 0, 0.4, 0.5], Y = [-0.5, -0.42, 0, 0.42, 0.5], pos = [], idx = []; for (const y of Y) for (const x of X) { const e = Math.abs(x) === 0.5 || Math.abs(y) === 0.5; pos.push(x * w * (Math.abs(y) === 0.5 ? 0.9 : 1), y * h, e ? 0 : d * (1 - dome * (Math.abs(x) === 0.4 ? 1 : 0))); } for (let j = 1; j < 5; j++) for (let i = 1; i < 5; i++) { const a = j * 5 + i; idx.push(a - 6, a - 5, a - 1, a - 5, a, a - 1); } return geo(pos, null, null, idx);
}
/* Laced lamellar armour wrapped round an ellipse. rows: [{rx, rz, y, tilt}] top to bottom. Returns {plates, lace, edge}. */
export function lames(rows, o) {
  const a0 = o.a0 ?? -Math.PI, a1 = o.a1 ?? Math.PI, pl = [], lc = [], ed = [], ph = o.h || 0.05, off = o.z0 || 0; rows.forEach((r, j) => {
    const arc = Math.abs(a1 - a0) * (r.rx + r.rz) / 2, n = Math.max(2, Math.round(arc / (o.pw || 0.03))), pw = arc / n; for (let i = 0; i < n; i++) {
      const a = lerp(a0, a1, (i + 0.5) / n), put = (g, x, y, z) => g.translate(x, y, z).rotateX(-(r.tilt || 0)).rotateY(Math.atan2(Math.sin(a) * r.rz, Math.cos(a) * r.rx) || a).translate(Math.sin(a) * r.rx, r.y, Math.cos(a) * r.rz + off);
      pl.push(put(plate(pw * 1.13, ph, 0.007), 0, 0, 0.001 * (i % 2))); for (const s of o.dense ? [-0.26, 0.26] : [0]) { lc.push(put(plate(pw * (o.dense ? 0.26 : 0.4), ph * 0.42, 0.005, 0), pw * s, ph * 0.26, 0.0055)); } if (o.studs) ed.push(put(new THREE.SphereGeometry(0.0042, 6, 5), 0, -ph * 0.27, 0.007));
    }
    if (o.edge !== 0) { const pts = []; const m = 18; for (let i = 0; i <= m; i++) { const a = lerp(a0, a1, i / m); pts.push(V(Math.sin(a) * (r.rx + 0.004), r.y - ph * 0.5, Math.cos(a) * (r.rz + 0.004) + off)); } if (j === rows.length - 1 || o.edges) ed.push(rope(pts, 0.0042, 26, 5)); }
  }); return { plates: mergeAll(pl), lace: mergeAll(lc), edge: ed.length ? mergeAll(ed) : null };
}

/* Fist around a hilt. The hilt runs along Y, knuckles point along +Z, side s is +1 for the left hand. */
export function fist(s, gr = 0.018, fr = 0.0095) {
  const out = [], R = gr + fr * 0.75; for (let i = 0; i < 4; i++) { const y = 0.031 - i * 0.0205, r = fr * [0.98, 1.05, 1, 0.86][i], pts = []; for (let k = 0; k <= 7; k++) { const a = lerp(-2.5, 1.75, k / 7) * -s, q = R * (1 + (k === 2 || k === 4 ? 0.2 : 0)); pts.push(V(Math.sin(a) * q * 1.05, y - k * 0.0011, Math.cos(a) * q)); } out.push(rope(pts, (t) => r * (1 + 0.16 * Math.pow(Math.abs(Math.cos(t * 9.4)), 6)) * (t > 0.94 ? 0.75 : 1), 16, 8)); }
  out.push(rope([V(s * 0.022, -0.012, -0.03), V(s * 0.006 - s * 0.018, 0.018, -0.032), V(-s * 0.031, 0.036, -0.004), V(-s * 0.02, 0.041, 0.022)], (t) => fr * lerp(1.45, 0.92, t), 12, 8));
  const f = (x, y, z) => { let d = ell(x, y, z, s * 0.24, 0.02, -0.2, 0.15, 0.4, 0.27); d = smin(d, ell(x, y, z, s * 0.14, -0.05, -0.42, 0.2, 0.28, 0.2), 0.15); return smin(d, cap(x, y, z, s * 0.12, -0.05, -0.5, s * 0.05, -0.05, -0.85, 0.2, 0.22), 0.12); }; out.push(wrap(f, () => [1, 1, 1], { nu: 28, nv: 24, c: [s * 0.18, 0, -0.35], r: 0.8 }).translate(0, -CY, 0));
  return mergeAll(out);
}

/* ---------- colour bags and merging ---------- */
const prep = (g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); if (!g.attributes.normal) g.computeVertexNormals(); if (g.attributes.color?.itemSize !== 4) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4)); g.morphAttributes = {}; return g; };
export const mergeAll = (l) => mergeGeometries(l.map(prep));
export function tint(g, c) { prep(g); const q = Array.isArray(c) ? c : rgb(c), a = g.attributes.color.array; for (let i = 0; i < a.length; i += 4) { a[i] *= q[0]; a[i + 1] *= q[1]; a[i + 2] *= q[2]; } return g; }
export class Bag { // collects coloured pieces per part, surface kind and armour layer, then emits few meshes
  constructor() { this.m = new Map(); }
  add(part, kind, g, c, layer = -1) { if (!g) return this; const k = part + '|' + kind + '|' + layer; if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(tint(g, c)); return this; }
  lame(part, l, cp, cl, ce, layer = -1, kind = 'lacq') { this.add(part, kind, l.plates, cp, layer).add(part, 'cloth', l.lace, cl, layer); if (l.edge) this.add(part, 'metal', l.edge, ce, layer); return this; }
  emit(group, mat, gear) { for (const [k, l] of this.m) { const [part, kind, layer] = k.split('|'), q = new THREE.Mesh(mergeGeometries(l), mat(kind)); q.castShadow = kind !== 'glow'; q.receiveShadow = true; q.userData.kind = kind; group(part).add(q); if (+layer >= 0) (gear[+layer] ||= []).push(q); } this.m.clear(); }
}

/* Hair laid lock by lock over the skull, from the hairline back to a knot. */
export function hairGeo(o = {}) {
  const kn = o.knot || [0, 0.95, -0.72], n = o.n || 150, out = [], R = (i) => { const s = Math.sin(i * 91.7) * 4375.5; return s - Math.floor(s); };
  const base = wrap((x, y, z) => ell(x, y, z, 0, 0.34, -0.16, 0.8, 0.885, 0.985), () => [0.6, 0.6, 0.6], { nu: 60, nv: 40, c: [0, 0.34, -0.16], lim: (u, v) => { const az = u * Math.PI, f = Math.abs(u); return [az, v * lerp(0.86, 2.15, smooth(0.28, 0.62, f))]; }, rim: 0.04 }); out.push(base);
  for (let i = 0; i < n; i++) {
    const u = (i / n) * 2 - 1, az = u * Math.PI, el = lerp(0.88, 2.15, smooth(0.28, 0.62, Math.abs(u))) + (R(i) - 0.5) * 0.1, P = []; const e = (x, y, z, k) => V(x * 0.8 * k * S, (0.34 + y * 0.885 * k) * S + CY, (-0.16 + z * 0.985 * k) * S), d0 = V(Math.sin(el) * Math.sin(az), Math.cos(el), Math.sin(el) * Math.cos(az)), d1 = V(kn[0] / 0.8, (kn[1] - 0.34) / 0.885, (kn[2] + 0.16) / 0.985).normalize();
    for (let k = 0; k <= 5; k++) { const t = k / 5, d = d0.clone().lerp(d1, t).normalize(); P.push(e(d.x, d.y, d.z, 1 + 0.03 * Math.sin(t * 3.1) + R(i + 7) * 0.035)); } const w = lerp(0.0058, 0.0082, R(i + 3)); out.push(tint(rope(P, (t) => w * (0.35 + 0.65 * Math.sin(Math.min(1, t * 2 + 0.2) * 1.57)) * (1 - 0.4 * t), 12, 5), [0.75 + R(i) * 0.5, 0.75 + R(i) * 0.5, 0.75 + R(i) * 0.5]));
  }
  const K = V(kn[0] * S, kn[1] * S + CY, kn[2] * S); if (o.top !== 0) for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 0.013 * (0.5 + R(i) * 0.6), l = o.top || 0.075; out.push(rope([K.clone(), K.clone().add(V(Math.cos(a) * r, l * 0.45, -0.012 + Math.sin(a) * r)), K.clone().add(V(Math.cos(a) * r * 2.4, l * (0.85 + R(i) * 0.4), -l * 0.55 + Math.sin(a) * r * 2))], (t) => 0.0056 * (1 - t * 0.85), 8, 5)); }
  if (o.loose !== 0) for (const [s, x, len, w] of [[1, 0.03, 0.1, 0.0052], [1, 0.045, 0.125, 0.0046], [1, 0.02, 0.055, 0.0036], [-1, 0.036, 0.115, 0.005], [-1, 0.05, 0.085, 0.004], [-1, 0.022, 0.045, 0.0034], [1, 0.057, 0.1, 0.0036]]) for (let k = 0; k < 3; k++) { const X = x + k * 0.0026, L = len * (1 - k * 0.13); out.push(rope([V(s * X * 0.55, 0.219, 0.045), V(s * X * 0.95, 0.205, 0.079 - X * 0.35), V(s * (X * 1.22 + 0.004), 0.2 - L * 0.5, 0.089 - X * 0.62), V(s * (X * 1.26 + 0.002 + k * 0.002), 0.2 - L, 0.09 - X * 0.68)], (t) => w * Math.sin(Math.pow(1 - t, 0.7) * 2.4 + 0.12) * 0.8 + 0.0003, 14, 5, 0.45)); }
  return mergeAll(out);
}
/* Beard or brow tuft: strands from points on the skin, falling along dir. */
export function tuft(roots, dir, len, r = 0.003, jit = 0.3, sd = 1) { const out = []; roots.forEach((p, i) => { const q = (k) => { const s = Math.sin((i * 13.7 + k * 7.1 + sd) * 12.99) * 4375.5; return (s - Math.floor(s) - 0.5) * jit; }, d = V(dir[0] + q(1), dir[1] + q(2), dir[2] + q(3)).normalize(), L = len * (1 + q(4)), a = V(...p); out.push(rope([a, a.clone().addScaledVector(d, L * 0.4).add(V(q(5) * 0.02, 0, 0.008)), a.clone().addScaledVector(d, L).add(V(q(6) * 0.05, -0.01, q(7) * 0.04))], (t) => r * (1 - t * 0.88), 7, 4)); }); return mergeAll(out); }
export { S as HS, CY as HY, EX, EY, EZ, ER, ink, ridge };
