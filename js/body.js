import * as THREE from 'three';
import { V, lerp, smooth, noise2 } from './util.js';
import { Bag, shell, folds, pleats, lames, rope, fist, wrap, ell, smin, smax, cap, tint, mergeAll, headF, headPaint, FACE, eyeGeo, earsGeo, hairGeo, tuft, rgb } from './sculpt.js';
import { maskPieces, feather } from './masks.js';

/* Dresses a fighter. Armour pieces carry a layer number (0, 1, 2); breaking that layer in a duel strips them. */
const S1 = (s) => (s === 'R' ? -1 : 1), PI = Math.PI;
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i, i / Math.max(1, n - 1)));
const cache = {}; const once = (k, f) => (cache[k] ||= f()).clone();

const foot = () => { const f = (x, y, z) => { let d = ell(x, y, z, 0, -0.18, -0.2, 0.34, 0.42, 0.5); d = smin(d, ell(x, y, z, 0, -0.3, 0.85, 0.42, 0.24, 0.8), 0.35); d = smin(d, cap(x, y, z, 0, 0.45, -0.1, 0, 0, 0, 0.3, 0.32), 0.25); d = smax(d, -cap(x, y, z, 0.16, -0.3, 1.0, 0.16, -0.12, 1.8, 0.03), 0.05); return smax(d, -(y + 0.52), 0.06); }; return wrap(f, () => [1, 1, 1], { nu: 46, nv: 36, c: [0, -0.1, 0.5], r: 1.9 }).translate(0, -0.125 + 0.0, 0); };
const wraps = (r0, r1, y0, y1, n, w = 0.006) => { const p = []; for (let i = 0; i <= n * 10; i++) { const t = i / (n * 10), a = t * n * PI * 2, r = lerp(r0, r1, t); p.push(V(Math.sin(a) * r, lerp(y0, y1, t), Math.cos(a) * r)); } return rope(p, w, n * 12, 5, 0.5); };
const ring = (rx, rz, y, r, a0 = 0, a1 = PI * 2, z0 = 0, dy = 0) => { const p = []; for (let i = 0; i <= 28; i++) { const a = lerp(a0, a1, i / 28); p.push(V(Math.sin(a) * rx, y + dy * Math.cos(a), Math.cos(a) * rz + z0)); } return rope(p, r, 40, 7); };
const band = (pts, w, t = 0.35) => rope(pts, w, 22, 8, t);

export function dress(F, K) {
  const L = F.look, B = new Bag(), big = L === 'bell', bk = big ? 1.14 : 1, th = L === 'shrike' ? 0.88 : 1, sd = L.length * 3.1;
  const lac = { player: ['#1c1b22', '#8a1712', '#a07a34'], ferry: ['#4a3a26', '#6d6248', '#7a6236'], shrike: ['#7c0e18', '#e9e0d6', '#b98a34'], bell: ['#191619', '#7d1712', '#b0842f'] }[L];
  /* ---- torso ---- */
  B.add('chest', 'cloth', shell([[0.142 * bk * th, 0.112 * bk, -0.02], [0.155 * bk * th, 0.12 * bk, 0.08], [0.18 * bk * th, 0.132 * bk, 0.2], [0.196 * bk * th, 0.135 * bk, 0.31], [0.186 * bk * th, 0.12 * bk, 0.385], [0.125 * bk * th, 0.092, 0.44], [0.074, 0.07, 0.475], [0.066, 0.064, 0.5]], { nu: 72, nv: 44, fold: folds(0.0075, 2.2, 3.4, sd), amp: 0.01 }), K.robe);
  B.add('chest', 'skin', shell([[0.058, 0.06, 0.4], [0.05, 0.053, 0.5], [0.049, 0.052, 0.56], [0.055, 0.058, 0.6]], { nu: 30, nv: 10 }), rgb(FACE[L].skin).map((v, i) => v * [0.62, 0.5, 0.46][i]));
  const CR = [[-0.02, 0.142, 0.112], [0.08, 0.155, 0.12], [0.2, 0.18, 0.132], [0.31, 0.196, 0.135], [0.385, 0.186, 0.12], [0.44, 0.125 / bk, 0.092 / bk], [0.475, 0.074 / bk, 0.07 / bk], [0.51, 0.066 / bk, 0.064 / bk]], on = (x, y, o) => { let i = 0; while (i < 6 && CR[i + 1][0] < y) i++; const u = (y - CR[i][0]) / (CR[i + 1][0] - CR[i][0]), rx = lerp(CR[i][1], CR[i + 1][1], u) * bk * th, rz = lerp(CR[i][2], CR[i + 1][2], u) * bk; return V(x, y, rz * Math.sqrt(Math.max(0.05, 1 - (x / rx) * (x / rx))) + o); };
  for (const s of [1, -1]) for (const [c, o, l] of [[K.robe2, 0, 0.009], [K.trim, 0.012, 0.0125]]) { const u = l + (s > 0 ? 0 : 0.005); B.add('chest', 'cloth', band([V(s * 0.05, 0.512, -0.062), V(s * (0.074 - o * 0.4), 0.505, -0.01), on(s * (0.064 - o), 0.462, u), on(s * (0.056 - o), 0.4, u), on(s * (0.036 - o), 0.33, u), on(-s * (0.004 + o), 0.25, u), on(-s * (0.05 + o), 0.16, u), on(-s * (0.08 + o * 0.5), 0.08, u - 0.004)], (t) => 0.0175 * (1 - t * 0.2), 0.3), c); }
  B.add('pel', 'cloth', shell([[0.138 * th * bk, 0.112 * bk, 0.17], [0.152 * bk, 0.122 * bk, 0.08], [0.182 * bk, 0.142 * bk, -0.03], [0.2 * bk, 0.158 * bk, -0.15], [0.196 * bk, 0.155 * bk, -0.26], [0.13, 0.1, -0.29]], { nu: 84, nv: 30, fold: pleats(0.01, 16, sd), amp: 0.012 }), K.leg);
  B.add('pel', 'cloth', shell([[0.146 * th * bk, 0.117 * bk, 0.175], [0.157 * th * bk, 0.127 * bk, 0.16], [0.159 * th * bk, 0.129 * bk, 0.1], [0.163 * bk, 0.131 * bk, 0.045], [0.15 * bk, 0.12 * bk, 0.03]], { nu: 64, nv: 18, fold: (a, t) => 0.0022 * Math.sin(t * 34) + 0.002 * noise2(a * 3, t * 9) }), K.obi);
  B.add('pel', 'cloth', ring(0.162 * bk, 0.132 * bk, 0.105, 0.0055), K.trim); for (const s of [1, -1]) B.add('pel', 'cloth', rope([V(0.006 * s, 0.105, 0.134 * bk), V(0.028 * s, 0.122, 0.146 * bk), V(0.042 * s, 0.1, 0.148 * bk), V(0.012 * s, 0.098, 0.142 * bk), V(0.018 * s, 0.03, 0.15 * bk), V(0.026 * s, -0.045, 0.158 * bk)], 0.005, 26, 6), K.trim);
  B.add('pel', 'cloth', mergeAll([1, -1].map((s) => shell([[0.012, 0.014, 0.07], [0.045, 0.028, 0.03], [0.05, 0.03, -0.02], [0.012, 0.014, -0.05]], { nu: 24, nv: 12, fold: folds(0.004, 3, 6, s) }).rotateZ(s * 1.2).translate(s * 0.048, 0.1, -0.142 * bk))), K.obi);

  /* ---- limbs ---- */
  for (const s of ['R', 'L']) {
    const x = S1(s), wide = L === 'shrike' ? 0.045 : L === 'ferry' ? 0.02 : 0.004, bare = L === 'ferry';
    B.add('ua' + s, 'cloth', shell([[0.03, 0.03, 0.075], [0.07 * bk, 0.066 * bk, 0.045], [0.08 * bk, 0.075 * bk, -0.03], [0.074 * bk, 0.071 * bk, -0.14], [0.071 * bk + wide * 0.4, 0.069 * bk + wide * 0.4, -0.25], [0.066 * bk + wide, 0.064 * bk + wide, -0.325], [0.04, 0.04, -0.33]], { nu: 48, nv: 40, fold: folds(0.0095, 1.8, 6.5, sd + x), amp: 0.011 }), K.robe);
    B.add('fa' + s, 'cloth', shell([[0.05, 0.05, 0.045], [0.068 + wide, 0.066 + wide, 0.01], [0.072 + wide, 0.07 + wide, -0.05], [0.064 + wide * 1.6, 0.062 + wide * 1.6, -0.105], [0.05 + wide * 1.7, 0.048 + wide * 1.7, -0.125], [0.036, 0.036, -0.03]], { nu: 48, nv: 32, fold: folds(0.009, 2, 7, sd + x * 2), amp: 0.01 }), K.robe);
    B.add('fa' + s, bare ? 'skin' : 'cloth', shell([[0.038, 0.036, 0], [0.045, 0.041, -0.07], [0.041, 0.036, -0.14], [0.031, 0.027, -0.205], [0.028, 0.025, -0.235]], { nu: 30, nv: 20, fold: bare ? (a, t) => 0.0025 * Math.pow(Math.max(0, Math.cos(a * 2 + t * 3)), 2) : folds(0.002, 3, 9, x) }), bare ? K.skin : K.wrap);
    if (bare) { B.add('fa' + s, 'cloth', wraps(0.044, 0.031, -0.12, -0.225, 5), '#a59578'); if (s === 'L') { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; B.add('fa' + s, 'bone', new THREE.SphereGeometry(0.0085, 10, 8).translate(Math.sin(a) * 0.036, -0.2 + Math.cos(a) * 0.006, Math.cos(a) * 0.034), i % 6 ? '#2a1410' : '#8e6a3a'); } } }
    else if (L === 'player' || big) { // splinted sleeve: long plates laced over mail, and a hand guard
      const n = 7; for (let i = 0; i < n; i++) { const a = x * 1.57 + (i / (n - 1) - 0.5) * 3.3, y0 = -0.075, l = lames([{ rx: 0.0475 * bk, rz: 0.044 * bk, y: y0 - 0.06, tilt: 0.09 }], { a0: a - 0.2, a1: a + 0.2, h: 0.145, pw: 0.04, edge: 0 }); B.add('fa' + s, 'lacq', l.plates, lac[0]); }
      for (const y of [-0.075, -0.13, -0.19]) B.add('fa' + s, 'cloth', ring((0.052 - (y + 0.075) * -0.07) * bk, (0.049 - (y + 0.075) * -0.07) * bk, y, 0.0036), lac[1]); B.add('fa' + s, 'metal', ring(0.0405 * bk, 0.037 * bk, -0.212, 0.0042), lac[2]);
    } else B.add('fa' + s, 'cloth', wraps(0.046, 0.031, -0.09, -0.225, 7, 0.005), K.trim);
    const gl = L === 'player' ? '#241a18' : big ? '#1c1517' : L === 'shrike' ? '#1b1519' : K.skin; B.add('ha' + s, L === 'ferry' ? 'skin' : 'cloth', once('fist' + x + (big ? 'b' : ''), () => fist(x, big ? 0.021 : 0.018, big ? 0.0115 : 0.0096)), gl);
    if (L === 'player' || big) { const l = lames([{ rx: 0.034, rz: 0.05, y: 0.004, tilt: 0 }], { a0: x * 2.05 - 0.75, a1: x * 2.05 + 0.75, h: 0.055, pw: 0.03 }); B.lame('ha' + s, l, ...lac); }
    // legs
    B.add('th' + s, 'cloth', shell([[0.04, 0.04, 0.09], [0.104, 0.11, 0.05], [0.122, 0.128, -0.09], [0.126, 0.13, -0.24], [0.122, 0.126, -0.39], [0.1, 0.104, -0.48], [0.05, 0.05, -0.49]], { nu: 64, nv: 44, fold: L === 'player' || big ? folds(0.015, 1.7, 4.2, sd + x * 4) : pleats(0.013, 13, sd + x), amp: 0.017 }), K.leg);
    if (L === 'player' || big) B.add('sh' + s, 'cloth', shell([[0.06, 0.06, 0.1], [0.108, 0.112, 0.045], [0.12, 0.122, -0.03], [0.108, 0.108, -0.1], [0.062, 0.064, -0.15], [0.05, 0.052, -0.16]], { nu: 60, nv: 36, fold: folds(0.014, 2, 5, sd + x * 7), amp: 0.016 }), K.leg);
    else B.add('sh' + s, 'cloth', shell([[0.05, 0.05, 0.1], [0.11, 0.114, 0.04], [0.122, 0.126, -0.08], [0.134, 0.138, -0.23], [0.142, 0.146, -0.31], [0.12, 0.122, -0.3], [0.06, 0.06, -0.2]], { nu: 72, nv: 40, fold: pleats(0.014, 13, sd + x), amp: 0.016 }), K.leg);
    B.add('sh' + s, 'cloth', shell([[0.052, 0.056, -0.12], [0.056, 0.062, -0.2], [0.046, 0.05, -0.31], [0.037, 0.041, -0.4], [0.038, 0.042, -0.45]], { nu: 32, nv: 26, fold: (a, t) => 0.0028 * Math.sin(t * 60 + a) }), K.wrap);
    if (L === 'player' || big) { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5, l = lames([{ rx: 0.058 * bk, rz: 0.066 * bk, y: -0.255, tilt: 0.1 }], { a0: a - 0.26, a1: a + 0.26, h: 0.26, pw: 0.05, edge: 0 }); B.add('sh' + s, 'lacq', l.plates, i === 2 && big ? lac[2] : lac[0]); } for (const y of [-0.17, -0.34]) B.add('sh' + s, 'cloth', ring((0.069 + (y + 0.17) * 0.09) * bk, (0.077 + (y + 0.17) * 0.09) * bk, y, 0.0042), lac[1]); const kn = lames([{ rx: 0.07 * bk, rz: 0.088 * bk, y: -0.115, tilt: -0.12 }], { a0: -0.85, a1: 0.85, h: 0.075, pw: 0.036 }); B.lame('sh' + s, kn, ...lac); }
    B.add('ft' + s, 'cloth', once('foot', foot), L === 'shrike' ? '#d8d0c8' : L === 'ferry' ? '#6d5f4a' : '#1c1a20'); B.add('ft' + s, 'straw', shell([[0.05, 0.13, -0.05, 0.055], [0.056, 0.14, -0.056, 0.055], [0.056, 0.14, -0.066, 0.055], [0.05, 0.13, -0.068, 0.055]], { nu: 40, nv: 4 }), '#8a6f42'); for (const [z, y] of [[0.05, -0.002], [-0.02, 0.012]]) B.add('ft' + s, 'straw', rope([V(-0.046, -0.055, z), V(-0.032, y, z + 0.03), V(0, y + 0.012, z + 0.036), V(0.032, y, z + 0.03), V(0.046, -0.055, z)], 0.0045, 18, 6), '#a88850');
  }

  /* ---- armour by character ---- */
  const sode = (s, n, r, col, lay, y0 = 0.065, wd = 1.0, h = 0.05) => { const x = S1(s); B.lame('ua' + s, lames(rows(n, (i) => ({ rx: r + i * 0.0055, rz: r * 1.02 + i * 0.0045, y: y0 - i * h * 0.8, tilt: 0.1 })), { a0: x * 1.57 - wd, a1: x * 1.57 + wd, h, pw: 0.026, dense: 1 }), ...col, lay); B.add('ua' + s, 'metal', ring(r + 0.004, r + 0.004, y0 + h * 0.5, 0.0055, x * 1.57 - wd, x * 1.57 + wd), col[2], lay); };
  const tasset = (n, r, y0, col, lay, len, gaps, h = 0.05) => { for (const [a, w] of gaps) B.lame('pel', lames(rows(n, (i) => ({ rx: r + i * 0.013, rz: r * 0.8 + i * 0.013, y: y0 - i * h * 0.82, tilt: 0.24 })), { a0: a - w, a1: a + w, h, pw: 0.028, dense: 1 }), ...col, lay); };
  const cuirass = (n, y1, y0, rx, rz, col, lay, h = 0.056) => B.lame('chest', lames(rows(n, (i, t) => ({ rx: lerp(rx, rx * 0.83, t), rz: lerp(rz, rz * 0.9, t), y: lerp(y1, y0, t), tilt: -0.08 })), { h, pw: 0.027, dense: 1 }), ...col, lay);
  if (L === 'player') {
    cuirass(5, 0.262, 0.05, 0.198, 0.15, lac, -1); sode('L', 6, 0.098, lac, 0, 0.07, 1.05); sode('R', 5, 0.096, lac, 0, 0.066, 0.95); tasset(4, 0.186, 0.015, lac, 0, 0, [[0.38, 0.32], [-0.38, 0.32], [1.35, 0.38], [-1.35, 0.38], [2.65, 0.46], [-2.65, 0.46]]);
    for (const s of [1, -1]) { B.add('chest', 'lacq', band([V(s * 0.115, 0.31, 0.128), V(s * 0.125, 0.4, 0.09), V(s * 0.118, 0.448, 0.0), V(s * 0.12, 0.4, -0.085), V(s * 0.11, 0.3, -0.13)], 0.021, 0.3), '#2a1a16'); B.add('chest', 'metal', new THREE.SphereGeometry(0.0105, 14, 10).scale(1, 1, 0.5).translate(s * 0.118, 0.335, 0.135), lac[2]); }
    B.add('chest', 'lacq', shell([[0.172, 0.134, 0.335], [0.186, 0.146, 0.325], [0.194, 0.151, 0.295], [0.19, 0.147, 0.28]], { nu: 56, nv: 8 }), '#2a1a16'); B.add('chest', 'metal', ring(0.195, 0.152, 0.297, 0.004), lac[2]);
    B.add('pel', 'cloth', rope([V(-0.12, 0.09, -0.1), V(-0.02, 0.13, -0.16), V(0.13, 0.06, -0.11), V(0.17, 0.02, 0.02)], 0.009, 26, 7), '#a3140f');
    // scabbard with cord, mouth and end cap
    const sy = (g) => g.rotateX(1.05).rotateY(-0.12).translate(0.2, 0.05, -0.1); B.add('pel', 'lacq', sy(shell([[0.013, 0.021, 0.3], [0.0145, 0.023, 0.28], [0.014, 0.0225, -0.1, 0.01], [0.013, 0.021, -0.5, 0.045], [0.006, 0.01, -0.56, 0.05]], { nu: 20, nv: 24 })), '#4a0d0c'); B.add('pel', 'metal', sy(mergeAll([ring(0.0155, 0.0245, 0.285, 0.0045), ring(0.0155, 0.0245, 0.16, 0.004), ring(0.0135, 0.022, -0.49, 0.004, 0, 6.283, 0.044)])), lac[2]); B.add('pel', 'cloth', sy(wraps(0.021, 0.021, 0.2, 0.12, 6, 0.004).scale(0.8, 1, 1.15)), '#d8cfc0');
  }
  if (L === 'ferry') {
    const br = ['#5b4526', '#8a7a55', '#8f6c32']; for (const s of ['R', 'L']) { sode(s, 4, 0.1, br, 0, 0.07, 1.15, 0.054); const l = lames([{ rx: 0.05, rz: 0.047, y: -0.12, tilt: 0.08 }], { a0: S1(s) * 1.57 - 1.2, a1: S1(s) * 1.57 + 1.2, h: 0.12, pw: 0.034 }); B.lame('fa' + s, l, ...br, 0); }
    cuirass(4, 0.24, 0.07, 0.196, 0.15, br, 1, 0.06); tasset(3, 0.19, 0.0, br, 1, 0, [[0, 0.5], [1.5, 0.4], [-1.5, 0.4]]);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, z = Math.cos(a), fr = z > 0 ? z : 0; B.add('chest', 'bone', new THREE.SphereGeometry(i % 13 ? 0.013 : 0.019, 12, 10).translate(Math.sin(a) * 0.1, 0.45 - fr * 0.17, z * 0.085 + 0.01 + fr * 0.068), i % 13 ? '#3a1d13' : '#a07a3a'); }
    B.add('pel', 'cloth', wraps(0.17, 0.176, 0.12, 0.05, 3, 0.011).scale(1, 1, 0.82), '#a88850'); B.add('pel', 'metal', new THREE.TorusGeometry(0.03, 0.004, 8, 24).translate(0.17, -0.03, 0.06), '#8f6c32'); for (let i = 0; i < 6; i++) B.add('pel', 'metal', new THREE.TorusGeometry(0.0105, 0.004, 6, 14).rotateY(i).rotateX(1.2 + i * 0.2).translate(0.17 + (i - 2.5) * 0.004, -0.07 - i * 0.003, 0.07), '#a8812f');
  }
  if (L === 'shrike') {
    const w = ['#e4dcd2', '#a30f1a', '#b98a34']; sode('R', 4, 0.094, lac, 0, 0.06, 1.0, 0.046); cuirass(4, 0.225, 0.06, 0.17, 0.142, lac, 1, 0.052); tasset(3, 0.172, 0.0, w, 1, 0, [[0.55, 0.36], [-0.55, 0.36], [1.75, 0.4], [-1.75, 0.4]]);
    const fe = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + j * 0.12, z = Math.cos(a); if (z > 0.62) continue; fe.push(feather(0.15 - j * 0.02, 0.02).rotateX(PI - 0.62 + j * 0.16).rotateY(a).translate(Math.sin(a) * (0.115 - j * 0.02), 0.418 + j * 0.026, z * (0.092 - j * 0.012))); } B.add('chest', 'feather', mergeAll(fe), '#1d1820', 0);
    B.add('pel', 'cloth', ring(0.168, 0.138, 0.13, 0.009, 0, 6.283, 0, 0.01), '#a30f1a'); for (const s of [1, -1]) B.add('pel', 'cloth', rope([V(0, 0.12, -0.14), V(s * 0.05, 0.02, -0.17), V(s * 0.07, -0.2, -0.2), V(s * 0.06, -0.4, -0.2)], (t) => 0.007 + 0.006 * smooth(0.85, 1, t), 30, 7), '#a30f1a');
  }
  if (big) {
    const g2 = ['#6e1310', '#c09138', '#c09138']; for (const s of ['R', 'L']) sode(s, 7, 0.125, lac, 0, 0.095, 1.15, 0.056); cuirass(6, 0.31, 0.03, 0.225, 0.172, lac, 1, 0.062); tasset(5, 0.212, 0.01, lac, 1, 0, [[0, 0.42], [0.95, 0.42], [-0.95, 0.42], [1.95, 0.44], [-1.95, 0.44], [3.14, 0.6]], 0.056);
    for (const s of [1, -1]) B.lame('chest', lames(rows(2, (i) => ({ rx: 0.232, rz: 0.18, y: 0.35 - i * 0.05, tilt: -0.3 })), { a0: s * 0.62 - 0.34, a1: s * 0.62 + 0.34, h: 0.055, pw: 0.05 }), ...g2, 1);
    // sacred rope over the shoulder and the bell he cannot put down
    const r = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283; r.push(V(Math.sin(a) * 0.235, 0.2 + Math.sin(a) * 0.2, Math.cos(a) * 0.195)); } for (const o of [0, 1, 2]) B.add('chest', 'straw', rope(r.map((p, i) => p.clone().add(V(0, Math.sin(i * 1.5 + o * 2.09) * 0.014, Math.cos(i * 1.5 + o * 2.09) * 0.014))), 0.0155, 120, 6), '#b99c62');
    const bell = shell([[0.002, 0.002, 0.2], [0.05, 0.05, 0.19], [0.075, 0.075, 0.15], [0.083, 0.083, 0.06], [0.092, 0.092, -0.03], [0.106, 0.106, -0.075], [0.1, 0.1, -0.08], [0.07, 0.07, 0.0]], { nu: 48, nv: 36, fold: (a, t) => (t > 0.3 && t < 0.42 ? 0.005 * Math.pow(Math.max(0, Math.sin(a * 12) * Math.sin(t * 160)), 0.5) : 0.0025 * Math.max(0, Math.sin(t * 70) - 0.75) * 4) }); B.add('pel', 'metal', bell.rotateX(0.18).translate(0, -0.12, -0.29), '#7d6a36'); B.add('pel', 'metal', new THREE.TorusGeometry(0.03, 0.009, 8, 20).translate(0, 0.095, -0.255), '#7d6a36'); B.add('pel', 'straw', rope([V(-0.12, 0.13, -0.14), V(0, 0.11, -0.25), V(0.12, 0.13, -0.14)], 0.012, 20, 7), '#b99c62');
  }
  head(F, K, B);
  weapons(F, K, B, lac);
  B.emit((p) => F.group(p), (k) => F.mat(k), F.gear);
}

/* ---- heads ---- */
function head(F, K, B) {
  const L = F.look, P = FACE[L]; F.group('head'); const fg = (F.face = new THREE.Group()); F.parts.head.add(fg);
  const put = (k, g) => { const q = new THREE.Mesh(g, F.mat(k)); q.castShadow = q.receiveShadow = true; fg.add(q); return q; };
  put('skin', once('head' + L, () => mergeAll([wrap(headF(P), headPaint(P), { nu: 210, nv: 180 }), earsGeo(P.skin)]))); F.eyes = put(P.glow ? 'eyeglow' : 'eye', once('eye' + L, () => eyeGeo(P)));
  if (L === 'player') { B.add('head', 'hair', once('hairp', () => hairGeo({ top: 0.085, loose: 0 })), '#16121a'); F.loose = new THREE.Mesh(once('hairl', () => hairGeo({ n: 1, top: 0 })), F.mat('hairb')); F.loose.castShadow = true; F.parts.head.add(F.loose); B.add('head', 'cloth', ring(0.013, 0.013, 0.225, 0.0055, 0, 6.283, -0.075), '#c01812'); }
  if (L === 'ferry') {
    const bd = [], ms = []; for (let i = 0; i < 80; i++) { const a = (i / 79 - 0.5) * 2.1; bd.push([Math.sin(a) * 0.047, 0.012 + Math.abs(a) * 0.024, 0.03 + Math.cos(a) * 0.052]); } for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1, t = i / 24; ms.push([s * (0.004 + t * 0.026), 0.077 - t * 0.006, 0.092 - t * 0.016]); }
    B.add('head', 'hair', tuft(bd, [0, -1, 0.22], 0.17, 0.0036, 0.42), '#a49c90'); B.add('head', 'hair', tuft(ms, [0, -1, 0.25], 0.05, 0.0026, 0.6), '#a49c90'); B.add('head', 'hair', hairGeo({ loose: 1, knot: [0, 0.75, -0.95], top: 0.05 }), '#877f76');
    // woven kasa: ribs, rim and a chin cord
    const kasa = shell([[0.002, 0.002, 0.355], [0.05, 0.05, 0.335], [0.2, 0.2, 0.245], [0.41, 0.41, 0.108], [0.413, 0.413, 0.096], [0.2, 0.2, 0.222], [0.02, 0.02, 0.315]], { nu: 120, nv: 60, hard: 1, fold: (a, t) => 0.0035 * Math.abs(Math.sin(a * 30)) + 0.0022 * Math.sin(t * 190) }); B.add('head', 'straw', kasa, '#a88850', 2); for (const [r, y] of [[0.412, 0.104], [0.3, 0.182], [0.19, 0.254], [0.08, 0.322]]) B.add('head', 'straw', ring(r, r, y, 0.0062), '#6b4d28', 2); for (let i = 0; i < 9; i++) { const a = i * 0.698; B.add('head', 'straw', rope([V(Math.sin(a) * 0.04, 0.346, Math.cos(a) * 0.04), V(Math.sin(a) * 0.22, 0.236, Math.cos(a) * 0.22), V(Math.sin(a) * 0.412, 0.11, Math.cos(a) * 0.412)], 0.0038, 14, 5), '#6b4d28', 2); } for (const s of [1, -1]) B.add('head', 'cloth', rope([V(s * 0.11, 0.24, 0.0), V(s * 0.088, 0.13, 0.02), V(s * 0.05, 0.01, 0.05), V(0, -0.012, 0.06)], 0.005, 18, 6), '#7d1712', 2);
  }
  if (L === 'shrike') { B.add('head', 'hair', hairGeo({ loose: 1, knot: [0, 0.35, -1.1], top: 0, n: 170 }), '#120e14'); F.maskMeshes(maskPieces('bird'), 2); }
  if (L === 'bell') {
    F.under = new THREE.Mesh(tint(hairGeo({ knot: [0, 0.7, -0.98], top: 0.12, loose: 1 }), '#1a1516'), F.mat('hair')); F.under.castShadow = true; F.under.visible = false; F.parts.head.add(F.under); const bd = []; for (let i = 0; i < 90; i++) { const a = (i / 89 - 0.5) * 2.3; bd.push([Math.sin(a) * 0.056, 0.014 + Math.abs(a) * 0.024, 0.03 + Math.cos(a) * 0.056]); } B.add('head', 'hair', tuft(bd, [0, -1, 0.25], 0.07, 0.0036, 0.5), '#1a1516');
    F.maskMeshes(maskPieces('somen'), 2); const iron = '#1b181c', gd = '#b98a34';
    const bowl = shell([[0.004, 0.004, 0.292], [0.055, 0.058, 0.282], [0.1, 0.106, 0.245], [0.117, 0.124, 0.19], [0.12, 0.128, 0.155], [0.112, 0.12, 0.15]], { nu: 128, nv: 24, fold: (a, t) => 0.0035 * Math.pow(Math.abs(Math.cos(a * 16)), 12) * smooth(0.05, 0.3, t) }); B.add('head', 'metal', bowl.translate(0, 0, -0.012), iron, 2); B.add('head', 'metal', mergeAll([ring(0.0165, 0.0165, 0.29, 0.006, 0, 6.283, -0.012), ring(0.122, 0.13, 0.158, 0.005, 0, 6.283, -0.012)]), gd, 2);
    for (let i = 0; i < 16; i++) for (let j = 1; j < 6; j++) { const a = (i / 16) * 6.283, t = j / 6, r = 0.12 * Math.sin(t * 1.5); B.add('head', 'metal', new THREE.SphereGeometry(0.0032, 6, 5).translate(Math.sin(a) * r, 0.155 + 0.137 * Math.cos(t * 1.57), Math.cos(a) * r * 1.06 - 0.012), gd, 2); }
    B.lame('head', lames(rows(5, (i) => ({ rx: 0.134 + i * 0.021, rz: 0.142 + i * 0.019, y: 0.128 - i * 0.03, tilt: 0.48 })), { a0: 1.02, a1: 5.263, h: 0.047, pw: 0.024, z0: -0.012, dense: 1 }), iron, '#7d1712', gd, 2);
    B.add('head', 'lacq', shell([[0.108, 0.116, 0.176], [0.13, 0.17, 0.166], [0.135, 0.19, 0.155], [0.108, 0.12, 0.158]], { nu: 60, nv: 10 }).translate(0, 0, 0.004), iron, 2); for (const s of [1, -1]) { B.add('head', 'lacq', shell([[0.004, 0.03, 0.05], [0.006, 0.05, 0.02], [0.006, 0.05, -0.02], [0.004, 0.03, -0.045]], { nu: 24, nv: 8 }).rotateY(s * 0.5).translate(s * 0.142, 0.155, 0.035), '#6e1310', 2); B.add('head', 'metal', rope([V(s * 0.012, 0.19, 0.13), V(s * 0.09, 0.225, 0.125), V(s * 0.17, 0.32, 0.1), V(s * 0.19, 0.45, 0.07)], (t) => 0.019 * (1 - t * 0.9), 36, 8, 0.35), gd, 2); } B.add('head', 'metal', shell([[0.002, 0.002, 0.035], [0.03, 0.008, 0.02], [0.036, 0.01, 0], [0.03, 0.008, -0.02], [0.002, 0.002, -0.035]], { nu: 24, nv: 12 }).translate(0, 0.2, 0.138), gd, 2);
  }
}

/* ---- weapons ---- */
function hilt(B, part, k, len, r, y0, c1, c2, gd) { // ray skin, crossed wrap, collar and pommel
  B.add(part, 'bone', shell([[r * 0.82, r, y0], [r * 0.88, r * 1.06, y0 - len * 0.5], [r * 0.84, r, y0 - len]], { nu: 16, nv: 8 }), c1); const n = Math.round(len / 0.019); for (const s of [1, -1]) { const p = []; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8), a = s * t * n * PI; p.push(V(Math.sin(a) * r * 0.93, y0 - 0.006 - t * (len - 0.012), Math.cos(a) * r * 1.12)); } B.add(part, 'cloth', rope(p, 0.0042, n * 9, 5, 0.55), c2); }
  B.add(part, 'metal', shell([[r * 0.9, r * 1.1, y0 - len + 0.004], [r * 1.02, r * 1.22, y0 - len - 0.004], [r * 0.95, r * 1.12, y0 - len - 0.014], [r * 0.3, r * 0.4, y0 - len - 0.018]], { nu: 18, nv: 8 }), gd);
}
function weapons(F, K, B, lac) {
  const L = F.look, big = L === 'bell', tsuba = (p) => { const sc = big ? 1.55 : 1; B.add(p, 'metal', shell([[0.012, 0.012, 0.0985], [0.045, 0.049, 0.0985], [0.05, 0.054, 0.095], [0.05, 0.054, 0.09], [0.045, 0.049, 0.0865], [0.012, 0.012, 0.0865]], { nu: 48, nv: 16, hard: 1, fold: (a, t) => 0.0022 * Math.cos(a * 4) }).scale(sc, 1, sc), big ? lac[2] : '#3a332e'); B.add(p, 'metal', shell([[0.009, 0.0155, 0.128], [0.0095, 0.0165, 0.099]], { nu: 20, nv: 3 }).scale(sc, 1, sc), '#c09138'); };
  if (L === 'ferry') { B.add('wp', 'lacq', shell([[0.0165, 0.0165, 0.9], [0.018, 0.018, 0.2], [0.019, 0.019, -1.03]], { nu: 16, nv: 30, fold: (a, t) => 0.001 * noise2(t * 40, a) }), '#4a1f17'); B.add('wp', 'cloth', wraps(0.0195, 0.0195, 0.12, -0.12, 14, 0.005), '#8f8368'); B.add('wp', 'cloth', wraps(0.0195, 0.0195, 0.58, 0.36, 12, 0.005), '#8f8368'); B.add('wp', 'metal', mergeAll([ring(0.02, 0.02, 0.88, 0.006), ring(0.02, 0.02, 0.8, 0.005), ring(0.02, 0.02, 0.72, 0.005), shell([[0.04, 0.05, 0.918], [0.046, 0.057, 0.912], [0.046, 0.057, 0.906], [0.04, 0.05, 0.9]], { nu: 36, nv: 6 }), shell([[0.02, 0.02, -1.0], [0.024, 0.024, -1.03], [0.003, 0.003, -1.15]], { nu: 16, nv: 8, hard: 1 })]), '#9a7432'); return; }
  const len = big ? 0.5 : 0.27, r = big ? 0.019 : 0.0155; for (const p of L === 'shrike' ? ['wp', 'wp2'] : ['wp']) { tsuba(p); hilt(B, p, 0, len, r, 0.085, '#cfc6b6', { player: '#15161f', shrike: '#a30f1a', bell: '#7d1712' }[L], '#8f6f32'); }
}
