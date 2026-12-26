import * as THREE from 'three';
import { V, U, clamp, lerp, damp, smooth, rnd, pick, angDiff } from './util.js';
import { Fighter, combo, CLIPS } from './fighter.js';
import { ARENA } from './world.js';
import { FILMS, maskOf } from './masks.js';
import { VOWS, headPos } from './vows.js';

/* ---------- player moves ---------- */
const PM = () => ({
  light: [
    combo([{ a: 'HR', b: 'LL', w: 0.13, s: 0.15, r: 0.05, dash: 2.1 }], { reach: 2.9, rec: 0.32 }),
    combo([{ a: 'LL', b: 'HR', w: 0.11, s: 0.15, r: 0.05, dash: 0.9 }], { reach: 2.9, rec: 0.32 }),
    combo([{ a: 'R', b: 'L', w: 0.13, s: 0.15, r: 0.05, dash: 1.2 }], { reach: 3, rec: 0.34 }),
    combo([{ a: 'H', b: 'LO', w: 0.2, s: 0.16, r: 0.1, dash: 1.5, heavy: 1 }], { reach: 3.1, rec: 0.42 }),
  ],
  heavy: combo([{ a: 'R', b: 'LL', w: 0.42, s: 0.24, r: 0.12, dash: 2.6, spin: 1, heavy: 1 }], { reach: 3.4, rec: 0.42 }),
  cleave: combo([{ a: 'H', b: 'LO', w: 0.13, s: 0.16, r: 0.16, dash: 3.4, heavy: 1, arc: 1.2 }], { reach: 3.8, rec: 0.5 }),
  rip: combo([{ a: 'TB', b: 'TF', w: 0.12, s: 0.12, r: 0.16, dash: 4, heavy: 1, arc: 1.5 }], { reach: 4, rec: 0.4 }),
});

/* ---------- the three wardens ---------- */
export const BOSSES = [
  {
    look: 'ferry', name: 'Oboro, the Ferryman', kanji: '朧', line: 'He has rowed the dead across for nine hundred years. He does not row them back.', hp: 1200, post: 510, ar: 190, pips: 3, plate: ['#3a2c22', '#6b4a2c', '#8a7350'], speed: 2.5, col: [2.2, 1.1, 0.45], guard: 0.45, cd: [0.6, 1.25],
    moves: () => [
      combo([{ a: 'HR', b: 'LL', w: 0.62, s: 0.22, dash: 1.6 }, { a: 'L', b: 'R', w: 0.42, s: 0.2, dash: 1 }], { id: 'two', reach: 3.6, range: [0, 4.6], wt: 3 }),
      combo([{ a: 'R', b: 'L', w: 0.6, s: 0.2, dash: 1.2 }, { a: 'LL', b: 'HR', w: 0.38, s: 0.2, dash: 0.8 }, { a: 'H', b: 'LO', w: 0.62, s: 0.18, dash: 1.4, heavy: 1, dmg: 18, post: 18 }], { id: 'three', reach: 3.6, range: [0, 4.6], wt: 3, rec: 0.7 }),
      combo([{ a: 'TB', b: 'TF', w: 0.7, s: 0.16, dash: 4.6, dmg: 17, post: 17, r: 0.2 }], { id: 'thrust', reach: 3.7, range: [3.2, 8.5], wt: 4, rec: 0.55 }),
      combo([{ a: 'R', b: 'LL', w: 0.95, s: 0.26, dash: 2.6, red: 1, dmg: 26, spin: 1, heavy: 1 }], { id: 'sweep', reach: 3.8, range: [0, 5.5], wt: 1.6, rec: 0.8 }),
      combo([{ a: 'H', b: 'LO', w: 0.95, s: 0.16, dash: 5.5, jump: 1.35, heavy: 1, dmg: 22, post: 22, ring: 1, r: 0.25 }], { id: 'leap', reach: 3.4, range: [4, 11], wt: 4, phase: 2, rec: 0.8 }),
      combo([{ a: 'HR', b: 'LL', w: 0.55, s: 0.18, dash: 1.2 }, { a: 'L', b: 'R', w: 0.24, s: 0.17, dash: 0.8 }, { a: 'R', b: 'L', w: 0.24, s: 0.17, dash: 0.8 }, { a: 'LL', b: 'HR', w: 0.24, s: 0.17, dash: 0.8 }, { a: 'TB', b: 'TF', w: 0.5, s: 0.15, dash: 2.6, dmg: 18, post: 18, r: 0.2 }], { id: 'river', reach: 3.6, range: [0, 5], wt: 4, phase: 2, rec: 0.9 }),
      combo([{ a: 'H', b: 'LO', w: 1.4, s: 0.17, dash: 5.5, heavy: 1, crush: 1, dmg: 38, post: 40, r: 0.4 }], { id: 'anchor', reach: 3.9, range: [0.5, 7], wt: 2, rec: 1.1 }),
      combo([{ a: 'HR', b: 'LL', w: 0.6, s: 0.18, wave: 1, dash: 0.6 }, { a: 'LL', b: 'HR', w: 0.42, s: 0.18, wave: -1, dash: 0.6 }, { a: 'TB', b: 'TF', w: 0.55, s: 0.15, dash: 6.5, dmg: 18, post: 18, r: 0.2 }], { id: 'flood', reach: 3.7, range: [3, 13], wt: 4, phase: 3, rec: 0.7 }),
      combo([{ a: 'R', b: 'L', w: 0.6, s: 0.22, dash: 2, spin: 1, dmg: 15 }, { a: 'R', b: 'L', w: 0.42, s: 0.22, dash: 2, spin: 1, dmg: 15 }, { a: 'H', b: 'LO', w: 0.6, s: 0.16, dash: 3, jump: 1, heavy: 1, ring: 1, dmg: 20, post: 20 }], { id: 'undertow', reach: 3.7, range: [0, 6], wt: 4, phase: 3, rec: 0.9 }),
    ],
    counter: () => combo([{ a: 'LL', b: 'HR', w: 0.3, s: 0.18, dash: 1 }], { id: 'counter', reach: 3.6, rec: 0.4 }),
    answer: () => combo([{ a: 'R', b: 'L', w: 0.44, s: 0.2, dash: 1, dmg: 13 }, { a: 'TB', b: 'TF', w: 0.46, s: 0.15, dash: 3.6, dmg: 16, post: 16, r: 0.2 }], { id: 'answer', reach: 3.7, rec: 0.6 }), answerName: 'The oar hooks you',
  },
  {
    look: 'shrike', name: 'Itsuka, the Shrike', kanji: '百舌', line: 'She pins what she loves to the thorns, so that it can never leave.', hp: 1100, post: 440, ar: 190, pips: 3, plate: ['#15131b', '#7d1a24', '#d9d2c4'], speed: 3.6, col: [0.9, 1.6, 2.6], guard: 0.55, cd: [0.3, 0.85],
    moves: () => { const T = (s, o) => combo(s, { twin: true, reach: 2.9, ...o }); return [
      T([{ a: 'HR', b: 'LL', w: 0.42, s: 0.15, dash: 1.4 }, { a: 'HR', b: 'LL', side: 'L', w: 0.22, s: 0.15, dash: 0.9 }, { a: 'LL', b: 'HR', w: 0.24, s: 0.15, dash: 0.9 }], { id: 'flurry', range: [0, 4], wt: 3, rec: 0.5 }),
      T([{ a: 'R', b: 'L', w: 0.4, s: 0.14, dash: 1 }, { a: 'R', b: 'L', side: 'L', w: 0.2, s: 0.14, dash: 0.8 }, { a: 'HR', b: 'LL', w: 0.2, s: 0.14, dash: 0.8 }, { a: 'HR', b: 'LL', side: 'L', w: 0.2, s: 0.14, dash: 0.8 }, { a: 'H', b: 'LO', side: 'B', w: 0.5, s: 0.16, dash: 1.6, heavy: 1, dmg: 18, post: 18 }], { id: 'thorns', range: [0, 4], wt: 2.4, rec: 0.7 }),
      T([{ a: 'TB', b: 'TF', side: 'B', w: 0.52, s: 0.13, dash: 6, dmg: 16, post: 16, r: 0.15 }], { id: 'dart', range: [3.5, 10], wt: 4, rec: 0.45 }),
      T([{ a: 'R', b: 'LL', side: 'B', w: 0.8, s: 0.2, dash: 4, red: 1, dmg: 26, spin: 1, heavy: 1 }], { id: 'pin', range: [1, 7], wt: 1.7, reach: 3.1, rec: 0.75 }),
      T([{ a: 'HR', b: 'LL', w: 0.5, s: 0.16, wave: 1 }, { a: 'HR', b: 'LL', side: 'L', w: 0.34, s: 0.16, wave: -1 }, { a: 'R', b: 'L', side: 'B', w: 0.46, s: 0.16, wave: 2 }], { id: 'gale', range: [4.5, 13], wt: 4, phase: 2, rec: 0.6 }),
      T([{ a: 'H', b: 'LO', side: 'B', w: 0.62, s: 0.15, dash: 5, jump: 1.5, heavy: 1, dmg: 20, post: 20 }, { a: 'LL', b: 'HR', w: 0.3, s: 0.14, dash: 1 }, { a: 'LL', b: 'HR', side: 'L', w: 0.2, s: 0.14, dash: 1 }], { id: 'stoop', range: [2, 9], wt: 3, phase: 2, rec: 0.6 }),
      T([{ a: 'TB', b: 'TF', side: 'B', w: 1.25, s: 0.13, dash: 8, heavy: 1, crush: 1, dmg: 36, post: 38, r: 0.4 }], { id: 'impale', range: [1, 9], wt: 1.9, reach: 3.2, rec: 1.0 }),
      T([{ a: 'TB', b: 'TF', side: 'B', w: 0.45, s: 0.12, dash: 6, dmg: 14 }, { a: 'R', b: 'LL', side: 'B', w: 0.34, s: 0.16, dash: 1.6, spin: 1, dmg: 14 }, { a: 'H', b: 'LO', side: 'B', w: 0.5, s: 0.15, dash: 4, jump: 1.5, heavy: 1, ring: 1, dmg: 19, post: 19 }], { id: 'briar', range: [2, 9], wt: 4, phase: 3, rec: 0.7 }),
      T([{ a: 'HR', b: 'LL', w: 0.45, s: 0.14, wave: 1 }, { a: 'HR', b: 'LL', side: 'L', w: 0.22, s: 0.14, wave: -1 }, { a: 'HR', b: 'LL', w: 0.22, s: 0.14, wave: 1 }, { a: 'R', b: 'L', side: 'B', w: 0.5, s: 0.16, wave: 3 }], { id: 'black wind', range: [4, 13], wt: 3.5, phase: 3, rec: 0.7 }),
    ]; },
    counter: () => combo([{ a: 'LL', b: 'HR', w: 0.24, s: 0.14, dash: 0.8 }, { a: 'LL', b: 'HR', side: 'L', w: 0.2, s: 0.14, dash: 0.8 }], { id: 'counter', twin: true, reach: 2.9, rec: 0.35 }),
    answer: () => combo([{ a: 'HR', b: 'LL', w: 0.5, s: 0.15, dash: 1.4 }, { a: 'LL', b: 'HR', side: 'L', w: 0.26, s: 0.15, dash: 1, dmg: 14 }], { id: 'answer', twin: true, reach: 3, rec: 0.55 }), answerName: 'Behind you',
  },
  {
    look: 'bell', name: 'Goro, the Bell Warden', kanji: '鐘', line: 'When his bell rings the gate shuts. He is still holding the rope.', hp: 1850, post: 690, ar: 330, pips: 3, plate: ['#2a2628', '#7d1410', '#a98238'], speed: 2.3, col: [2.8, 0.8, 0.35], guard: 0.35, cd: [0.45, 1.05],
    moves: () => [
      combo([{ a: 'HR', b: 'LL', w: 0.75, s: 0.22, dash: 2, dmg: 17, post: 17 }, { a: 'L', b: 'R', w: 0.6, s: 0.22, dash: 1.6, dmg: 17, post: 17 }], { id: 'toll', reach: 4.2, range: [0, 5.4], wt: 3, rec: 0.7 }),
      combo([{ a: 'H', b: 'LO', w: 0.95, s: 0.18, dash: 2.4, heavy: 1, dmg: 26, post: 24, ring: 1, r: 0.35 }], { id: 'slam', reach: 4.2, range: [0, 6], wt: 2.4, rec: 0.9 }),
      combo([{ a: 'TB', b: 'TF', w: 0.8, s: 0.17, dash: 6, dmg: 22, post: 20, r: 0.25 }, { a: 'L', b: 'R', w: 0.5, s: 0.22, dash: 1.5, dmg: 17, post: 17 }], { id: 'ram', reach: 4.2, range: [4, 10], wt: 4, rec: 0.6 }),
      combo([{ a: 'R', b: 'L', w: 1.05, s: 0.28, dash: 3, red: 1, spin: 1, heavy: 1, dmg: 32 }], { id: 'reap', reach: 4.5, range: [0, 6.5], wt: 1.7, rec: 0.9 }),
      combo([{ a: 'HR', b: 'LL', w: 0.7, s: 0.2, wave: 1, dash: 0.6, dmg: 17 }, { a: 'LL', b: 'HR', w: 0.5, s: 0.2, wave: -1, dash: 0.6, dmg: 17 }, { a: 'H', b: 'LO', w: 0.7, s: 0.18, wave: 3, heavy: 1, dmg: 22, post: 20 }], { id: 'embers', reach: 4.1, range: [3, 13], wt: 4, phase: 2, rec: 0.7 }),
      combo([{ a: 'H', b: 'LO', w: 1.0, s: 0.17, dash: 7, jump: 1.5, heavy: 1, dmg: 28, post: 25, ring: 1, r: 0.2 }, { a: 'LL', b: 'HR', w: 0.45, s: 0.2, dash: 1.4, dmg: 17 }], { id: 'fall', reach: 4, range: [4, 12], wt: 3.5, phase: 2, rec: 0.7 }),
      combo([{ a: 'R', b: 'L', w: 0.6, s: 0.19, dash: 1.6 }, { a: 'L', b: 'R', w: 0.32, s: 0.19, dash: 1.3 }, { a: 'HR', b: 'LL', w: 0.32, s: 0.19, dash: 1.3 }, { a: 'LL', b: 'HR', w: 0.32, s: 0.19, dash: 1.3 }, { a: 'H', b: 'LO', w: 0.7, s: 0.17, dash: 2, heavy: 1, ring: 1, dmg: 26, post: 24, r: 0.3 }], { id: 'last bell', reach: 4.2, range: [0, 5.5], wt: 4, phase: 3, rec: 1.0 }),
      combo([{ a: 'H', b: 'LO', w: 1.5, s: 0.18, dash: 5, heavy: 1, crush: 1, dmg: 44, post: 44, r: 0.45 }], { id: 'dead weight', reach: 4.4, range: [0.5, 7], wt: 2, rec: 1.2 }),
    ],
    counter: () => combo([{ a: 'L', b: 'R', w: 0.38, s: 0.2, dash: 1, dmg: 15 }], { id: 'counter', reach: 4.2, rec: 0.5 }),
    answer: () => combo([{ a: 'H', b: 'LO', w: 0.62, s: 0.17, dash: 1.4, heavy: 1, ring: 1, dmg: 22, post: 22, r: 0.3 }], { id: 'answer', reach: 4.2, rec: 0.8 }), answerName: 'The bell answers',
  },
];

export const BOONS = [
  { id: 'thread', n: 'Red Thread', d: 'Each perfect parry mends 5 health.' }, { id: 'water', n: 'Still Water', d: 'Your parry window is 40% longer.' },
  { id: 'iron', n: 'Iron Petal', d: 'Your sword cuts 25% deeper.' }, { id: 'breath', n: 'Long Breath', d: 'Carry two more draughts, and each heals more.' },
  { id: 'crane', n: 'Crane Step', d: 'Dodge farther. Perfect dodges fill the Vow twice as fast.' }, { id: 'hollow', n: 'Hollow Bell', d: 'All your posture damage rises by 30%.' },
  { id: 'bloom', n: 'Second Bloom', d: 'Once per duel, rise again after a fatal blow.' },
];

export class Game {
  constructor({ scene, camera, world, fx, audio, post, ui, inp }) {
    Object.assign(this, { scene, camera, world, fx, audio, post, ui, inp }); this.mode = 'title'; this.t = 0; this.ts = 1; this.stop = 0; this.slow = 0; this.shake = 0; this.shakeK = 1; this.diff = 1; this.boons = []; this.camYaw = 0; this.camP = V(0, 2, -8); this.camL = V(0, 1.4, 4); this.fov = 50; this.ox = 0; this.oy = 0; this.cine = null; this.timers = []; this.ink = 0; this.desatT = 0; this.mask = 'menpo'; this.rank = 1; this.shot = null;
    this.p = { f: new Fighter(scene, 'player') }; this.pm = PM(); this.spawn(0); this.world.onThunder = () => this.audio.play('thunder');
  }
  has(b) { return this.boons.includes(b); }
  mk(id, n = 1) { return this.mask === id && this.rank >= n; } // is this mask's nth perk awake?
  st(k) { let n = 0; maskOf(this.mask).perks.forEach((q, i) => { if (i < this.rank && q[2]) n += q[2][k] || 0; }); return n; } // sum of one number over the awake perks
  wear(id, rank) { if (this.worn !== id) { this.p.f.setMask(id); this.worn = id; } this.mask = id; this.rank = rank; }
  after(t, fn) { this.timers.push({ t, fn }); }
  spawn(i) {
    this.stage = i; this.world.setTheme(i); this.fx.clear(); this.timers = []; this.cine = null; this.ts = 1; this.slow = 0; this.stop = 0; this.ink = 0; this.desatT = 0; this.shot = null; this.world.rageT = 0; this.post.setInk();
    if (this.b) this.b.f.dispose(); const d = (this.bd = BOSSES[i]), dm = [0.8, 1, 1.12][this.diff];
    this.b = { f: new Fighter(this.scene, d.look), hp: d.hp * dm, hpMax: d.hp * dm, post: 0, postMax: d.post * dm, pips: d.pips, state: 'free', st: 0, cd: 1.2, sd: 1, ar: d.ar * dm, arMax: d.ar * dm, moves: d.moves(), counter: d.counter(), answer: d.answer(), gc: 0, last: '', since: 9 };
    this.b.f.pos.set(0, 0, 5.2); this.b.f.yaw = Math.PI; this.reset();
  }
  reset() {
    const p = this.p; p.f.dressAgain(); const am = (this.mk('menpo') ? 85 : 50) + this.st('ar'); this.dealt = 0; this.deck = null; Object.assign(p, { ar: am, arMax: am, rip: 0, ripCd: 0, amb: 0, ck: 0, hp: 100, hpMax: 100, post: 0, postMax: 100, vow: Math.max(this.st('vs'), p.vow && this.stage ? Math.min(p.vow, 60) : 0), flasks: (this.has('breath') ? 6 : 4) + this.st('fl'), state: 'free', st: 0, chain: 0, guardT: 9, lastG: -9, since: 9, revived: false, mended: false, inv: 0 });
    p.f.pos.set(0, 0, -4.2); p.f.yaw = 0; p.f.vel.set(0, 0, 0); p.f.clip = null; p.f.cur.set(p.f.base); p.f.blend = 1; p.f.dis.value = 0; p.f.show(true); p.f.resetCloth(); this.stats = { t: 0, parry: 0, dodge: 0, hurt: 0, hits: 0 }; this.b.f.resetCloth(); this.camYaw = 0; this.ox = this.oy = 0;
  }
  dist() { return Math.hypot(this.b.f.pos.x - this.p.f.pos.x, this.b.f.pos.z - this.p.f.pos.z); }
  dirTo(a, b) { return Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); }
  hitstop(t) { this.stop = Math.max(this.stop, t); }
  quake(k) { this.shake = Math.max(this.shake, k); }

  /* ---------- flow ---------- */
  intro() {
    this.mode = 'intro'; this.audio.setStage(this.stage); this.audio.mode = 'calm'; const b = this.b.f, d = this.bd; this.ui.bars(false);
    const end = () => { if (this.mode !== 'intro') return; this.cine = null; this.mode = 'fight'; this.audio.mode = 'fight'; this.ui.card(null); this.ui.bars(true); this.camYaw = this.dirTo(this.p.f, b); this.b.cd = 1; };
    this.skip = end; const S = b.scale; this.cine = { t: 0, ts: 1, shots: [1.25, 2.9], ev: [[0.1, () => this.audio.play('bell', 1)], [1.3, () => { b.play(CLIPS.roar()); }], [1.75, () => { this.audio.play('roar'); this.quake(0.5); this.world.wave(b.pos.x, b.pos.z, 0.9); this.fx.dust(b.pos, 14, 1.4); this.ui.card(d); }], [3.3, () => b.stop(0.4)], [4.6, end]],
      cam: (t, P, L) => { const u = smooth(0, 4.2, t); if (t < 1.25) { const h = headPos(b), q = t / 1.25; P.copy(h).add(V(lerp(0.62, 0.4, q) * S, -0.1 * S, -lerp(1.15, 0.98, q) * S * (this.camera.aspect < 1 ? 1.4 : 1))); L.copy(h).add(V(0.05 * S, 0.02, 0)); this.key(V(h.x - 1.3, h.y + 0.7, h.z - 1.4), [2.6, 1.7, 1.1]); } else if (t < 2.9) { P.set(lerp(-2.2, -0.9, u) * S, lerp(0.35, 0.75, u) * S, b.pos.z - lerp(3.4, 2.9, u) * S); L.set(0, lerp(0.7, 1.35, u) * S, b.pos.z); } else { P.set(1.5, 1.55, -8.4); L.set(0, 1.3 * lerp(1, S, 0.5), 3); } } };
  }
  win() { const s = this.stats, rank = s.hurt === 0 ? 'Untouched' : s.hurt < 4 && s.parry > 7 ? 'Flawless form' : s.hurt < 7 ? 'Steady hand' : 'Survivor'; this.mode = 'won'; this.ui.won(this.stage, s, rank); }

  /* ---------- frame ---------- */
  update(rdt) {
    this.rt = (this.rt || 0) + rdt; this.lrd = rdt; let ts = 1; if (this.cine) ts = this.cine.ts; if (this.slow > 0) { this.slow -= rdt; ts *= 0.28; } if (this.shot) { const s = this.shot; s.t += rdt; ts *= s.t < s.hold ? 0.09 : lerp(0.09, 1, smooth(s.hold, s.len, s.t)); if (s.t > s.len) { this.shot = null; this.camYaw = this.dirTo(this.p.f, this.b.f); } } else if (this.stop > 0) { this.stop -= rdt; ts *= 0.03; }
    const dt = rdt * ts; this.t += dt; const p = this.p, b = this.b;
    for (const q of [...this.timers]) { q.t -= dt; if (q.t <= 0) { this.timers.splice(this.timers.indexOf(q), 1); q.fn(); } }
    if (this.cine) { const c = this.cine; c.t += rdt; while (c.ev.length && c.t >= c.ev[0][0]) c.ev.shift()[1](); }
    if (this.mode === 'fight') { this.stats.t += dt; this.player(dt, rdt); this.boss(dt); if (!this.cine) this.hazards(); } else { p.f.vel.set(0, 0, 0); b.f.vel.set(0, 0, 0); if (p.state === 'dead') p.st += dt; }
    this.bounds(); U.uP0.value.copy(p.f.pos).setY(p.f.out[1] > 0.3 ? 1 : 0); U.uP1.value.copy(b.f.pos).setY(b.f.out[1] > 0.3 ? 1 : 0); if (b.gone) U.uP1.value.set(0, 9, 0);
    this.world.rdt = rdt; p.f.update(this.cine?.pd ? rdt : dt, this.t); b.f.update(dt, this.t); this.trailOf(p, dt, [2.4, 2.1, 2.6], 'p'); this.trailOf(b, dt, this.bd.col, 'b');
    this.fx.update(dt, rdt); this.world.update(dt, this.t); this.cam(rdt);
    const low = this.mode === 'fight' && p.hp < 30 ? 0.35 + 0.12 * Math.sin(this.rt * 5) : 0; this.hurtV = damp(this.hurtV || 0, low, 5, rdt); this.post.hurt = Math.max(this.hurtV, this.hurtF = Math.max(0, (this.hurtF || 0) - rdt * 2.2)); this.post.desat = damp(this.post.desat, this.desatT, 3, rdt); this.post.ca = damp(this.post.ca, 0, 9, rdt); this.post.blur = damp(this.post.blur, 0, 7, rdt); this.post.flash = damp(this.post.flash, 0, 16, rdt); this.post.ink = damp(this.post.ink, this.ink, this.ink ? 60 : 9, rdt);
    this.ui.cine(!!this.cine); document.body.classList.toggle('shot', !!this.shot); this.ui.hud(this, rdt); if (p.state !== 'free' && p.state !== 'guard') p.stepP = 0; else { const ph = Math.floor(p.f.phase * 2); if (p.f.gait > 0.3 && ph !== p.stepP) { p.stepP = ph; this.audio.play('step'); } }
  }
  bounds() {
    const p = this.p.f, b = this.b.f; for (const f of [p, b]) { const r = Math.hypot(f.pos.x, f.pos.z); if (r > ARENA) { f.pos.x *= ARENA / r; f.pos.z *= ARENA / r; } }
    if (this.cine && this.cine.free) return; if (this.b.gone) return; const mn = 0.62 + 0.5 * b.scale, dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 0.01; if (d < mn) { const k = (mn - d) / d; p.pos.x += dx * k * 0.8; p.pos.z += dz * k * 0.8; b.pos.x -= dx * k * 0.2; b.pos.z -= dz * k * 0.2; }
  }
  trailOf(a, dt, c, id) {
    const f = a.f, cl = f.clip; if (!cl || !cl.sw.length) return; const s = cl.sw.find((w) => f.t >= w.t0 && f.t <= w.t1 + dt); if (!s) { a.tr = false; this.fx.trails[id + 0]?.cut(); return; }
    const A = V(), B = V(), col = s.red ? [7, 0.5, 0.25] : a.fire ? [6, 1.6, 0.4] : c, n = 6; for (const side of s.side === 'B' ? [0, 1] : s.side === 'L' ? [1] : [0]) for (let i = 1; i <= n; i++) { f.tipAt(f.t - dt + (dt * i) / n, side && cl.twin, A, B); this.fx.trail(id + side, A, B, col, s.heavy ? 1.3 : 0.85); }
    if (a.fire && Math.random() < 0.8) this.fx.sp.add(f.world('tip'), V(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), 0.014, 0.5, [7, 1.7, 0.4], -1, 1);
  }

  /* ---------- shared move runner ---------- */
  start(a, mv) { a.mv = mv; a.f.play(mv); a.hi = 0; a.wi = 0; a.st = 0; a.state = 'atk'; a.f.vel.set(0, 0, 0); mv.hits.forEach((h) => (h.gl = h.tele = false)); }
  runMove(a, o, dt, onHit) {
    const m = a.mv, f = a.f, t0 = a.st; a.st += dt; const next = m.hits[a.hi], yaw = this.dirTo(f, o.f), active = next && a.st > next.t - 0.1; if (next && !active) f.yaw += clamp(angDiff(f.yaw, yaw), -dt * (a === this.b ? 5.5 : 14), dt * (a === this.b ? 5.5 : 14));
    for (const s of m.segs) { const k = Math.max(0, Math.min(a.st, s.t1) - Math.max(t0, s.t0)); if (k <= 0) continue; if (s.d) { const room = this.dist() - (a === this.b ? 1.5 + 0.35 * f.scale : 1.55 + 0.3 * o.f.scale), v = Math.min((s.d / (s.t1 - s.t0)) * k, Math.max(0, room)); f.pos.x += Math.sin(f.yaw) * v; f.pos.z += Math.cos(f.yaw) * v; } if (s.spin) { const u = clamp((a.st - s.t0) / (s.t1 - s.t0)); f.spin = u * u * (3 - 2 * u) * 6.283; } }
    if (!m.segs.some((s) => s.spin && a.st >= s.t0 && a.st <= s.t1)) f.spin = 0;
    const w = m.sw[a.wi]; if (w && a.st >= w.t0) { a.wi++; this.audio.play('swing', w.heavy ? 1.35 : 1); }
    while (a.hi < m.hits.length && a.st >= m.hits[a.hi].t) { const h = m.hits[a.hi++]; onHit(h); if (a.mv !== m || a.state !== 'atk') return; }
    if (a.st >= m.len) { a.state = 'free'; a.st = 0; f.stop(0.18); return true; }
  }

  /* ---------- player ---------- */
  player(dt, rdt) {
    const p = this.p, b = this.b, f = p.f, I = this.inp; p.since += dt; p.inv -= dt; p.rip -= dt; p.ripCd -= dt; p.amb -= dt; const yaw = this.dirTo(f, b.f), broke = b.state === 'broken';
    if (p.since > 0.9) p.post = Math.max(0, p.post - dt * (p.state === 'guard' ? 26 : 15));
    const B = I.buf && this.rt - I.buf.t < 0.28 ? I.buf.a : null, use = () => (I.buf = null), gd = I.guard; if (gd && !p.wasG) { p.window = (this.rt - p.lastG < 0.32 ? 0.11 : 0.2) * [1.5, 1, 0.85][this.diff] * (this.has('water') ? 1.4 : 1) * (this.mk('omote') ? 1.35 : 1) * (1 + this.st('par')); p.lastG = this.rt; p.guardT = 0; } p.wasG = gd; p.guardT += dt;
    const busy = p.state === 'atk' && p.mv.hits[0] && p.st > p.mv.hits[0].t - 0.05 && p.st < p.mv.hits[0].t + 0.09, can = p.state === 'free' || p.state === 'guard', canX = can || p.state === 'charge' || (p.state === 'atk' && !busy) || (p.state === 'heal' && p.st < 0.3);
    // movement direction is relative to the camera
    const cy = this.camYaw, mx = I.x, mz = I.y, ml = Math.min(1, Math.hypot(mx, mz)), wx = Math.sin(cy) * mz - Math.cos(cy) * mx, wz = Math.cos(cy) * mz + Math.sin(cy) * mx;
    if (broke && canX && (B === 'light' || B === 'heavy' || B === 'art') && this.dist() < 5.5) { use(); return this.deathblow(); }
    if (canX && B === 'dodge') {
      use(); let dx = wx, dz = wz; if (ml < 0.2) { dx = -Math.sin(yaw); dz = -Math.cos(yaw); } const l = Math.hypot(dx, dz); p.dx = dx / l; p.dz = dz / l; const fw = p.dx * Math.sin(yaw) + p.dz * Math.cos(yaw), rt = -(p.dx * Math.cos(yaw) - p.dz * Math.sin(yaw)); f.yaw = yaw; f.spin = 0; f.play(CLIPS.dodge(rt, fw)); p.state = 'dodge'; p.st = 0; p.pd = false; this.audio.play('dash'); this.fx.dust(f.pos, 5, 0.7);
    } else if (canX && B === 'art' && p.vow >= 100 && this.dist() < 8) { use(); return this.art(); }
    else if (can && B === 'heal' && p.flasks > 0 && p.hp < p.hpMax) { use(); p.state = 'heal'; p.st = 0; p.healed = false; f.play(CLIPS.heal()); this.audio.play('heal'); }
    else if ((can || (p.state === 'atk' && p.st > p.mv.end + 0.02) || (p.state === 'dodge' && p.st > 0.27)) && (B === 'light' || B === 'heavy')) {
      use(); f.yaw = yaw; if (B === 'heavy') { p.chain = 0; if (p.rip > 0 && p.ripCd <= 0) { p.rip = 0; p.ripCd = 8; p.inv = 0.45; this.start(p, this.pm.rip); this.taughtRip = true; this.audio.play('slash'); this.fx.flare(f.world('tip'), 0.8, [1, 0.8, 0.6], 0.2); } else { p.state = 'charge'; p.st = 0; p.ck = 0; p.full = false; f.spin = 0; f.vel.set(0, 0, 0); f.play(CLIPS.charge()); this.audio.play('charge'); } } else { if (p.state !== 'atk' && this.rt - (p.lastA || 0) > 0.75) p.chain = 0; this.start(p, this.pm.light[p.chain]); p.chain = (p.chain + 1) % 4; } p.lastA = this.rt;
    } else if (gd && (p.state === 'free' || p.state === 'charge' || (p.state === 'atk' && !busy && p.st > 0.04) || (p.state === 'dodge' && p.st > 0.3))) { p.state = 'guard'; p.st = 0; f.spin = 0; f.play(CLIPS.guard()); }

    if (p.state === 'free' || p.state === 'guard') {
      if (p.state === 'guard' && !gd) { p.state = 'free'; f.stop(0.14); } f.yaw += clamp(angDiff(f.yaw, yaw), -dt * 12, dt * 12); const sp = p.state === 'guard' ? 1.7 : (I.run ? 5.6 : 4.3) * (this.mk('tengu', 2) ? 1.15 : 1) * (1 + this.st('spd')); f.vel.x = damp(f.vel.x, wx * sp * (ml > 0.1), 14, dt); f.vel.z = damp(f.vel.z, wz * sp * (ml > 0.1), 14, dt); f.pos.x += f.vel.x * dt; f.pos.z += f.vel.z * dt;
    } else if (p.state === 'atk') { this.runMove(p, b, dt, (h) => this.playerHit(h)); p.lastA = this.rt; }
    else if (p.state === 'charge') { // tap for the spin, hold for the Cleaver
      p.st += dt; f.yaw += clamp(angDiff(f.yaw, yaw), -dt * 10, dt * 10); f.vel.set(0, 0, 0); f.pos.x += wx * dt * 1.1; f.pos.z += wz * dt * 1.1; const need = this.mk('bare', 2) ? 0.6 : 0.9; p.ck = clamp((p.st - 0.2) / (need - 0.2)); if (p.st > 0.25) this.fx.flame(f.world('mid').lerp(f.world('tip'), rnd()), p.full ? [7, 2.6, 0.7] : [3, 1.2, 0.5], 0.5 + p.ck * 0.6);
      if (p.ck >= 1 && !p.full) { p.full = true; this.audio.play('full'); this.fx.flare(f.world('tip'), 1.3, [1, 0.7, 0.35], 0.35); this.quake(0.25); }
      if (!I.heavy && p.st < 0.2) { this.start(p, this.pm.heavy); this.audio.play('glint'); } else if ((!I.heavy && p.st > 0.42) || p.st > 1.7) { f.yaw = yaw; this.start(p, this.pm.cleave); if (p.full) this.taughtCl = true; this.audio.play('dash'); }
    }
    else if (p.state === 'dodge') { p.st += dt; const u = p.st / 0.4, v = (this.has('crane') ? 12.5 : 10) * (this.mk('kitsune') ? 1.2 : 1) * (1 + this.st('dg')) * Math.max(0, 1 - u * u) * (p.st < 0.4); f.pos.x += p.dx * v * dt; f.pos.z += p.dz * v * dt; f.vel.set(0, 0, 0); if (p.st > 0.4) { p.state = 'free'; f.stop(0.12); } }
    else if (p.state === 'heal') { p.st += dt; f.vel.set(0, 0, 0); if (p.st > 0.62 && !p.healed) { p.healed = true; p.flasks--; p.hp = Math.min(p.hpMax, p.hp + (this.has('breath') ? 60 : 45) * (this.mk('omote', 3) ? 1.4 : 1) * (1 + this.st('heal'))); this.fx.petals(f.world('neck'), 14, 1.6, null, [1.6, 0.5, 0.2]); } if (p.st > 1.1) { p.state = 'free'; f.stop(0.15); } }
    else if (p.state === 'knock') { p.st += dt; const v = Math.max(0, 1 - p.st / 0.45) * 9; f.pos.x -= Math.sin(p.ky) * v * dt; f.pos.z -= Math.cos(p.ky) * v * dt; if (p.st > 1.35 || (p.st > 0.8 && B === 'dodge')) { p.state = 'free'; f.stop(0.2); } }
    else if (p.state === 'hurt' || p.state === 'pbreak') { p.st += dt; const v = Math.max(0, 1 - p.st / 0.3) * (p.kb || 0); f.pos.x -= Math.sin(p.ky) * v * dt; f.pos.z -= Math.cos(p.ky) * v * dt; if (p.st > (p.state === 'hurt' ? 0.4 : 1.1)) { p.state = 'free'; f.stop(0.2); } }
  }
  gainVow(n) { const p = this.p; if (this.mk('bare')) n *= 1.25; n *= 0.6 * (1 + this.st('vow')); if (p.vow < 100 && p.vow + n >= 100) { this.audio.play('glint'); this.ui.vowFull(); } p.vow = Math.min(100, p.vow + n); }
  /* Wardens learn. Two heavies in a row land; the next is read, until strikes, a parry or a dodge break the rhythm.
     A heavy into an opening the player earned (b.open) always lands and is not counted. */
  readHeavy() {
    const b = this.b; b.rdT = 0; if (b.state === 'broken') return false; if (b.state === 'stun' && b.open) { b.open = false; return false; }
    if ((b.rd || 0) >= 2) return true; b.rd = (b.rd || 0) + 1; return false;
  }
  /* Each warden answers spam in their own way, and drops whatever they were doing to do it. */
  answerSpam() {
    const b = this.b, p = this.p, f = b.f; f.spin = 0; b.mob = 0; b.gc = 0; b.open = false;
    if (this.stage === 1) { // Itsuka is gone in a burst of petals, and then she is behind you
      const y = this.dirTo(p.f, f), c = f.world('piv'); this.fx.petals(c, 40, 5); this.fx.dust(f.pos, 8, 0.8); f.pos.set(p.f.pos.x - Math.sin(y) * 2.5, f.pos.y, p.f.pos.z - Math.cos(y) * 2.5); f.yaw = this.dirTo(f, p.f); f.vel.set(0, 0, 0); this.audio.play('dash'); this.fx.petals(f.pos.clone().setY(1.2), 24, 3);
    } else if (this.stage === 2) { this.audio.play('boom', 0.7); this.quake(0.6); this.fx.dust(f.pos, 14, 1.4); this.fx.flare(f.world('neck'), 1.4, [1, 0.6, 0.2], 0.5); }
    this.start(b, b.answer);
  }
  playerHit(h) {
    const p = this.p, b = this.b; if (this.mk('tengu') && p.mv === this.pm.light[3]) { this.fx.crescent(p.f.world('piv').setY(1), p.f.yaw, 15, { mine: 1, c: [1.8, 2.3, 3], s: 1.4, life: 0.9 }).my = 20; this.audio.play('slash'); }
    if (p.mv === this.pm.cleave) { this.fx.dust(p.f.world('tip'), 10, 1.2); if (this.mk('oni', 3) && p.ck >= 1) { const t = p.f.world('tip'); this.fx.ring(t, { max: 8, sp: 13 }); this.world.wave(t.x, t.z, 1.2); this.audio.play('boom', 0.9); this.quake(0.8); if (this.dist() > h.reach && this.dist() < 8 && !this.readHeavy()) { this.hurtBoss(30 * this.power(), { heavy: 1 }); this.addPost(12); } } }
    if (this.dist() > h.reach + (b.f.scale - 1) * 0.9 || Math.abs(angDiff(p.f.yaw, this.dirTo(p.f, b.f))) > h.arc) return; if (b.gone || b.state === 'roar') return;
    const cl = p.mv === this.pm.cleave, rp = p.mv === this.pm.rip, heavy = cl || rp || p.mv === this.pm.heavy; let dmg = (cl ? lerp(38, 66, p.ck) : rp ? 50 : heavy ? 34 : [12, 12, 13, 20][this.pm.light.indexOf(p.mv)]) * this.power() * (heavy && this.mk('oni', 2) ? 1.25 : 1) * (p.mv === this.pm.light[3] ? 1 + this.st('ch4') : 1) * (b.state === 'broken' || b.state === 'stun' ? 1 + this.st('stg') : 1); if (p.amb > 0) { p.amb = 0; dmg *= 2; this.ui.word('Ambush'); }
    const pd = (cl ? lerp(20, 34, p.ck) : rp ? 24 : heavy ? 17 : 4.5) * (this.has('hollow') ? 1.3 : 1) * (heavy ? 1 + this.st('hst') : 1), at = b.f.world('piv').lerp(p.f.world('tip'), 0.35).setY(1.1 * b.f.scale + rnd(-0.15, 0.25)); this.stats.hits++;
    if (b.state === 'free' && !heavy && (b.gc > 0 || Math.random() < this.bd.guard)) {
      b.gc++; b.since = 0; b.f.play(CLIPS.deflect(b.gc % 2 ? 1 : -1)); b.state = 'gh'; b.st = 0; this.fx.clash(at, 0.7); this.audio.play('block'); this.hitstop(0.035); this.addPost(pd * 1.1); this.gainVow(2);
      if (b.gc >= 3) { b.gc = 0; this.fx.flare(at, 0.8); this.audio.play('clang', 0.8); this.hurtDir(p, 3.5); p.state = 'hurt'; p.st = 0.12; p.f.play(CLIPS.hurt(1)); this.start(b, b.counter); } return;
    }
    if (heavy && !rp && this.readHeavy()) {
      this.fx.clash(at, 1); this.fx.flare(at, 0.8); this.audio.play('clang', 0.8); this.hitstop(0.05); this.ui.word(b.told ? this.bd.answerName : 'Heavy read. Mix your blows.'); b.told = true; b.since = 0;
      this.hurtDir(p, [-3.5, 1.5, 5][this.stage]); this.answerSpam(); p.state = 'hurt'; p.st = 0; p.f.play(CLIPS.hurt(1)); return;
    }
    if (!heavy) b.rd = Math.max(0, (b.rd || 0) - 0.5);
    const k = b.state === 'broken' ? 1.3 : b.state === 'atk' ? 0.85 : 1; const plate = b.ar > 0 && !rp; this.hurtBoss(dmg * k, { arm: cl ? lerp(1.6, 2.6, p.ck) : heavy ? 1.6 : 1, pierce: rp, heavy }); if (heavy && this.mk('hannya', 2)) p.hp = Math.min(p.hpMax, p.hp + 6); if (p.mv === this.pm.light[3]) p.hp = Math.min(p.hpMax, p.hp + this.st('h4')); b.since = 0; b.f.hit(rnd(-1, 1), heavy ? 1.6 : 0.85); this.addPost(b.state === 'atk' ? pd * 0.6 : pd); this.gainVow(heavy ? 9 : 5); this.audio.play('hit', heavy ? 1.2 : 0.8); this.fx.petals(at, heavy ? 34 : 15, heavy ? 6 : 4, V(Math.sin(p.f.yaw), 0.2, Math.cos(p.f.yaw))); if (plate) { this.audio.play('block'); this.fx.shards(at, heavy ? 9 : 2, this.bd.plate); } this.fx.clash(at, plate ? 0.8 : 0.3, plate ? [9, 5, 2] : [8, 1, 0.5]); this.hitstop(heavy ? 0.11 : 0.05); this.quake(heavy ? 0.45 : 0.16);
    if (!heavy && b.state === 'free' && (b.mob = (b.mob || 0) + 1) >= 5) { this.fx.flare(at, 0.6); this.answerSpam(); } else if (heavy || b.state === 'broken') b.mob = 0; // he will not stand and be mobbed
    if (b.state === 'free') b.cd = Math.min(b.cd, 0.35); if (heavy && b.state === 'free') { b.open = false; b.state = 'stun'; b.st = 0; b.sl = 0.55; b.f.play(CLIPS.hurt(-1)); } if (b.hp <= 0 && b.state !== 'broken') this.breakBoss();
    if ((cl && p.ck >= 1) || rp) { if (b.state !== 'broken') { if (rp) { b.open = true; b.rd = 0; } b.state = 'stun'; b.st = 0; b.sl = rp ? 0.8 : 1.15; b.f.spin = 0; b.f.play(CLIPS.stagger()); } this.impact(at, rp ? 'thrust' : 'cleave'); }
  }
  power() { const p = this.p; return (this.has('iron') ? 1.25 : 1) * (this.mk('bare', 3) && p.ar <= 0 ? 1.2 : 1) * (this.mk('hannya') ? 1 + 0.5 * (1 - clamp(p.hp / p.hpMax)) : 1) * (1 + (p.ar > 0 ? this.st('adm') : 0) + (p.hp < p.hpMax / 2 ? this.st('low') : 0) + (this.b.post > this.b.postMax / 2 ? this.st('hs') : 0)); }
  // Armour soaks half of every cut until it is broken off him, piece by piece.
  hurtBoss(d, o = {}) {
    const b = this.b; if (b.ar > 0) { b.ar -= d * 0.5 * (o.arm || 1) * (o.heavy ? (this.mk('oni') ? 2 : 1) + this.st('shr') : 1); if (!o.pierce) d *= o.soak || 0.5; if (b.ar <= 0) this.armourBreak(); }
    b.hp = Math.max(0, b.hp - d);
  }
  armourBreak() {
    const b = this.b, k = Math.min(2, b.phaseN || 0), c = b.f.world('piv'); b.ar = 0; for (let i = 0; i <= k; i++) b.f.strip(i); const dir = V(Math.sin(this.p.f.yaw), 0.3, Math.cos(this.p.f.yaw)); this.fx.shards(k === 2 ? b.f.world('neck').add(V(0, 0.2, 0)) : c, 46, this.bd.plate, dir, b.f.scale); this.fx.clash(c, 1.8, [9, 5, 2]); this.fx.flare(c, 2.2, [1, 0.8, 0.5], 0.4); this.audio.play('shatter'); this.quake(0.7); this.post.ca = 1.1;
    this.ui.word(k === 2 ? 'The mask falls' : 'Armour shattered'); if (this.cine) return; this.slow = 0.6; if (b.state !== 'broken') { b.open = true; b.state = 'stun'; b.st = 0; b.sl = 1.5; b.f.spin = 0; b.f.play(CLIPS.stagger()); this.addPost(18); }
  }
  /* A heavy blow lands: time all but stops and the camera cuts in beside the steel. */
  impact(at, kind) {
    const p = this.p.f, b = this.b.f, a = this.dirTo(p, b), d = V(Math.sin(a), 0, Math.cos(a)), s = V(d.z, 0, -d.x).multiplyScalar(kind === 'crush' ? -1 : 1), m = p.pos.clone().lerp(b.pos, 0.5), w = this.camera.aspect < 1 ? 1.5 : 1, S = b.scale, c = at.clone(); this.slow = 0; this.stop = 0; this.audio.play('impact'); this.audio.dip(0.55); this.quake(1); this.post.blur = 1; this.post.ca = 1.5; this.post.flash = 0.3;
    this.fx.flare(c, 1.5, [1, 0.6, 0.3], 0.3); this.fx.clash(c, 2.2); this.fx.dust(m, 22, 1.8); this.fx.petals(c, 60, 8, d.clone().multiplyScalar(kind === 'crush' ? -1 : 1)); if (kind === 'thrust') this.fx.cut(c.clone().addScaledVector(d, -2.2), c.clone().addScaledVector(d, 2.6), [8, 3, 1.2], 0.6, 0.07); else { this.fx.ring(m, { max: 7, sp: 16 }); this.world.wave(m.x, m.z, 1.1); this.fx.cut(c.clone().add(V(0, 1.9, 0)), c.clone().add(V(0, -1.3, 0)), [8, 3, 1.2], 0.6, 0.1); }
    this.shot = { t: 0, hold: kind === 'thrust' ? 0.38 : 0.62, len: kind === 'thrust' ? 0.68 : 1.0, cam: (t, P, L) => { const u = t; if (kind === 'thrust') { P.copy(m).addScaledVector(s, (1.9 + 0.5 * S) * w - u * 0.25).addScaledVector(d, -1.7).setY(1.55); L.copy(m).addScaledVector(d, 0.4).setY(1.25 * S); } else { P.copy(m).addScaledVector(s, (2.7 + 0.6 * S) * w - u * 0.35).addScaledVector(d, kind === 'crush' ? 0.9 : -0.7).setY(0.45 + u * 0.12); L.copy(m).setY(1.25 * lerp(1, S, 0.6)); } } };
  }
  addPost(n) { const b = this.b; if (b.state === 'broken' || b.state === 'roar') return; b.post = Math.min(b.postMax, b.post + n); b.since = 0; if (b.post >= b.postMax) this.breakBoss(); }
  breakBoss() { const b = this.b; b.post = b.postMax; b.state = 'broken'; b.st = 0; b.f.spin = 0; b.f.play(CLIPS.broken()); this.audio.play('brk'); this.slow = 0.55; this.quake(0.6); this.post.ca = 1.2; const c = b.f.world('piv'); this.fx.flare(c, 2.6, [1, 0.25, 0.12], 0.5); this.fx.clash(c, 1.6, [9, 2, 0.8]); this.fx.dust(b.f.pos, 12); }
  hurtDir(p, k) { p.kb = k; p.ky = this.dirTo(p.f, this.b.f); }
  strikePlayer(h, src) { // resolves dodge, parry, block or wound; returns 'parry' when deflected
    const p = this.p, f = p.f, at = f.world('neck').lerp(f.world('tip'), 0.4); if (p.inv > 0 || p.state === 'dead') return;
    if (p.state === 'dodge' && p.st < (this.mk('kitsune') ? 0.4 : 0.33)) { if (!p.pd) { p.pd = true; this.stats.dodge++; this.slow = 0.42; this.post.ca = 0.8; this.post.blur = 0.5; this.gainVow((this.has('crane') ? 30 : 15) * (1 + this.st('dv'))); this.audio.play('slash'); this.fx.petals(f.world('piv'), 18, 3); this.ui.word('Perfect dodge'); p.rip = 0.9; if (this.mk('kitsune', 3)) p.amb = 3; if (this.mk('kitsune', 2) && this.dist() < 7) { const c = this.b.f.world('piv'); for (let i = 0; i < 14; i++) this.fx.flame(c.clone().add(V(rnd(-0.5, 0.5), rnd(-0.8, 0.7), rnd(-0.5, 0.5))), [0.5, 1.7, 6.5], 2.2); this.fx.flare(c, 1.8, [0.3, 0.6, 1], 0.5); this.audio.play('fire'); this.hurtBoss(35); if (this.b.hp <= 0 && this.b.state !== 'broken') this.breakBoss(); } } return 'dodge'; }
    const facing = Math.abs(angDiff(f.yaw, this.dirTo(f, this.b.f))) < 1.7;
    if (!h.red && facing && (p.state === 'guard' || (this.inp.guard && p.state === 'free'))) {
      if (p.guardT < p.window) {
        this.stats.parry++; f.play(CLIPS.deflect(this.stats.parry % 2 ? 1 : -1)); p.state = 'guard'; this.after(0.25, () => { if (p.state === 'guard') f.play(CLIPS.guard()); }); this.fx.clash(at, 1.5); this.fx.flare(at, 0.95); this.audio.play('parry'); this.hitstop(0.075); this.quake(0.32); this.post.ca = 0.6; p.post = Math.max(0, p.post - 6); p.since = 0; this.gainVow(12); p.rip = 0.9; if (h.crush) { this.slow = 0.7; this.post.blur = 0.8; this.ui.word('Turned aside'); } if (this.mk('menpo', 3) && p.ar > 0) p.ar = Math.min(p.arMax, p.ar + 5); p.hp = Math.min(p.hpMax, p.hp + this.st('ph')); if (this.mk('omote', 2)) { this.slow = Math.max(this.slow, 0.45); p.hp = Math.min(p.hpMax, p.hp + 3); } if (this.has('thread')) p.hp = Math.min(p.hpMax, p.hp + 5); this.hurtDir(p, 0); f.pos.x -= Math.sin(p.ky) * 0.12; f.pos.z -= Math.cos(p.ky) * 0.12; return 'parry';
      }
      p.post += h.crush ? 200 : h.post * [0.8, 1.25, 1.5][this.diff] * (this.mk('menpo', 2) ? 0.65 : 1) * (1 + this.st('blk')); if (h.crush) this.wound(h.dmg * 0.35); p.since = 0; this.fx.clash(at, 0.7); this.audio.play('block'); this.hitstop(0.04); this.quake(0.2); this.hurtDir(p, 0); const kb = h.heavy ? 0.6 : 0.28; f.pos.x -= Math.sin(p.ky) * kb; f.pos.z -= Math.cos(p.ky) * kb; f.hit(1, 0.7);
      if (p.post >= p.postMax) { p.post = 40; p.state = 'pbreak'; p.st = 0; this.hurtDir(p, 5); f.play(CLIPS.stagger()); this.audio.play('brk'); this.quake(0.6); this.ui.word('Guard broken'); } if (p.hp <= 0) this.die(); return 'block';
    }
    this.wound(h.dmg);
    if (this.mk('oni') && p.hp > 0 && !h.crush && (p.state === 'charge' || (p.state === 'atk' && [this.pm.heavy, this.pm.cleave, this.pm.rip].includes(p.mv)))) { this.stats.hurt++; p.inv = 0.3; f.hit(1, 1); this.audio.play('hurt'); this.quake(0.5); this.hurtF = 0.6; return 'hit'; }
    p.since = 0; p.post = Math.min(p.postMax - 1, p.post + h.post * 0.5); this.stats.hurt++; p.state = 'hurt'; p.st = 0; p.inv = 0.45; this.hurtDir(p, h.heavy || h.red ? 9 : 5); f.spin = 0; f.play(CLIPS.hurt(rnd() < 0.5 ? 1 : -1)); this.audio.play('hurt'); this.hitstop(0.09); this.quake(0.75); this.hurtF = 0.9; this.post.ca = 1.4; this.fx.petals(f.world('piv'), 22, 5);
    if (h.crush && p.hp > 0) { p.state = 'knock'; p.inv = 1.9; f.play(CLIPS.knock()); this.impact(f.world('piv'), 'crush'); }
    if (p.hp <= 0) this.die(); return 'hit';
  }
  wound(d) { // armour takes the first sixty percent
    const p = this.p; d *= [0.55, 1, 1.45][this.diff]; if (p.ar > 0) { const q = Math.min(p.ar, d * 0.6); p.ar -= q; d -= q; this.fx.shards(p.f.world('neck'), 4, ['#5c1512', '#2a2226', '#a98238']); if (p.ar <= 0.01) { p.ar = 0; p.f.strip(0); this.fx.shards(p.f.world('neck'), 30, ['#5c1512', '#2a2226', '#a98238']); this.audio.play('shatter'); this.ui.word('Your armour breaks'); } } p.hp -= d;
  }
  die() {
    const p = this.p, sm = this.st('rev') && !p.mended; if (sm || (this.has('bloom') && !p.revived)) { if (sm) { p.mended = true; p.hp = 40; } else { p.revived = true; p.hp = 45; } p.inv = 1.6; this.slow = 0.8; this.fx.petals(p.f.world('piv'), 80, 7); this.fx.ring(p.f.pos, { max: 6 }); this.world.wave(p.f.pos.x, p.f.pos.z, 1); this.audio.play('bell', 1); this.ui.word(sm ? 'The gold holds' : 'Second Bloom'); return; }
    p.hp = 0; p.state = 'dead'; p.st = 0; p.f.play(CLIPS.dead()); this.mode = 'dead'; this.b.f.stop(0.4); this.b.state = 'free'; this.audio.mode = 'silent'; this.audio.muffle(true); this.desatT = 0.92; this.slow = 1.1; this.audio.play('bell', 0.8); this.after(1.6, () => this.mode === 'dead' && this.ui.dead());
  }

  /* ---------- finishers ---------- */
  iaiPass(onCut, after) {
    const p = this.p, b = this.b, f = p.f, a = this.dirTo(b.f, f), dx = Math.sin(a), dz = Math.cos(a), S = b.f.scale; f.spin = 0; f.vel.set(0, 0, 0); f.yaw = a + Math.PI; const s0 = V(b.f.pos.x + dx * 2.7, 0, b.f.pos.z + dz * 2.7), from = f.pos.clone(), s1 = V(b.f.pos.x - dx * 2.9, 0, b.f.pos.z - dz * 2.9); f.play(CLIPS.iai()); p.state = 'cine'; const side = V(dz, 0, -dx), mid = b.f.pos.clone(), c1 = () => this.camera.aspect; let cut = 0;
    this.audio.muffle(true); this.audio.play('glint'); this.ui.bars(false);
    this.audio.vow(0, 1.3); this.cine = { t: 0, ts: 1, free: true, shots: [1.36], ev: [
      [0.45, () => { this.audio.play('glint'); this.fx.flare(f.world('wR'), 0.9, [1, 0.9, 0.8], 0.25); }],
      [0.72, () => { cut = this.cine.t; this.ink = 1; this.cine.ts = 0.22; f.play(CLIPS.iaiEnd()); this.audio.play('slash'); this.post.flash = 0.5; const g = b.f.world('piv'); this.fx.flare(g, 3.2, [0.4, 0.34, 0.3], 0.3); }],
      [1.3, () => { this.ink = 0; this.cine.ts = 0.5; this.audio.drop(1.6); this.audio.play('boom', 1); this.audio.muffle(false); this.quake(0.9); this.fx.petals(b.f.world('piv'), 150, 8, V(-dx, 0.3, -dz)); this.world.wave(b.f.pos.x, b.f.pos.z, 1); b.f.hit(1, 2); onCut(); }], ...after],
      tick: () => { const t = this.cine.t; if (!cut) f.pos.lerpVectors(from, s0, smooth(0, 0.35, t)); else f.pos.lerpVectors(s0, s1, clamp((t - cut) / 0.1)); },
      cam: (t, P, L) => { if (t < 1.36) { const o = cut ? -1.2 : 1.1; P.copy(mid).addScaledVector(side, (5.6 + S) * (c1() < 1 ? 1.5 : 1)).addScaledVector(V(dx, 0, dz), o).setY(0.7); L.copy(mid).addScaledVector(V(dx, 0, dz), o).setY(1.15 * lerp(1, S, 0.6)); } else { const u = smooth(1.3, 4, t); P.copy(s1).addScaledVector(V(dx, 0, dz), -2.5 - u * 0.7).addScaledVector(side, 1.1).setY(0.95 + u * 0.3); L.copy(s1).addScaledVector(V(dx, 0, dz), 1).setY(1.2); } } };
  }
  endCine() { this.cine = null; this.ink = 0; this.p.state = 'free'; this.p.f.stop(0.3); this.p.inv = 0.6; this.camYaw = this.dirTo(this.p.f, this.b.f); this.ui.bars(true); }
  art() { // each mask swears a different Vow; all of them land about the same weight
    const b = this.b, p = this.p, hannya = (this.mk('hannya', 3) ? 1.35 : 1) * (1 + this.st('vd')), total = 120 * this.power() * hannya, hit = (k) => { this.hurtBoss(total * k, { soak: 0.7, arm: 1.1 }); this.quake(0.4); }; p.vow = 0; b.f.spin = 0; b.f.stop(0.1); b.state = 'cine'; b.mv = null; this.shot = null;
    const done = () => { this.endCine(); b.open = true; b.state = 'stun'; b.st = 0; b.sl = 1.0; b.f.pos.y = 0; if (b.hp <= 0) this.breakBoss(); else this.addPost(38 * (this.has('hollow') ? 1.3 : 1)); }; this.film(this.draw(), hit, done);
  }
  draw() { // no Vow repeats until all seven have been seen; a duel opens with The Crossing, then the one your mask favours
    if (!this.deck?.length) { const own = this.dealt ? null : maskOf(this.mask).film || this.mask, rest = FILMS.filter((f) => f !== 'bare' && f !== own); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } this.deck = this.dealt ? [...rest, 'bare'] : ['bare', ...(own && own !== 'bare' ? [own] : []), ...rest]; if (this.deck[0] === this.lastFilm) this.deck.push(this.deck.shift()); }
    this.dealt++; return (this.lastFilm = this.deck.shift());
  }
  film(id, hit, done) {
    this.b.state = 'cine'; this.ui.vow(maskOf(id)); (this.seen ||= []).push(id); if (!VOWS[id]) return this.iaiPass(() => { hit(1); if (!this.b.dead) this.b.f.play(CLIPS.stagger()); }, [[2.7, done]]);
    const p = this.p; p.state = 'cine'; p.f.vel.set(0, 0, 0); this.ui.bars(false); this.audio.play('glint'); const v = VOWS[id](this, hit); this.audio.vow(FILMS.indexOf(id), v.imp ?? v.shots[v.shots.length - 1] + 0.35);
    this.cine = { t: 0, ts: v.ts ?? 1, pd: v.pd, free: true, ev: [...v.ev], shots: v.shots, cam: v.cam, tick: () => this.cine && v.tick(this.cine.t) }; const big = v.shots[v.shots.length - 1]; this.cine.ev.push([(v.imp ?? big + 0.35), () => this.audio.drop(1.6)], [v.end, () => { v.done?.(); this.world.setVoid(null, 0); this.ink = 0; p.f.pos.y = 0; done(); }]); this.cine.ev.sort((a, c) => a[0] - c[0]);
  }
  deathblow() {
    const b = this.b, p = this.p, fin = b.pips === 1; this.ui.prompt(false); this.slow = 0; this.shot = null; const kill = () => { b.pips--; b.hp = 0; b.ar = 0; this.ui.pipFlash(); };
    let sum = 0; const id = this.draw(), once = (fn) => (n) => { sum += n; if (sum > 0.98 && !b.done) { b.done = true; fn(); } }; b.done = false;
    if (!fin) { const cut = once(kill); return this.film(id, cut, () => { cut(1); b.f.pos.y = 0; p.flasks++; const up = Math.round((p.hpMax - p.hp) / 2); p.hp += up; this.endCine(); this.enrage(); this.ui.seal(b.pips, up); }); }
    const last = [[0.4, () => p.f.play(CLIPS.noto())], [1.3, () => { this.audio.play('bell', 1); }], [1.4, () => { this.cine.dis = true; }], [5.0, () => { b.gone = true; b.f.show(false); this.cine = null; this.win(); }]], strip = () => { for (const k of [0, 1, 2]) b.f.strip(k); };
    const end = once(() => { b.dead = true; kill(); strip(); b.f.play(CLIPS.dead()); this.audio.win(); });
    this.film(id, end, () => { end(1);
      const f = p.f, a = this.dirTo(b.f, f), d = V(Math.sin(a), 0, Math.cos(a)), s = V(d.z, 0, -d.x), o = f.pos.clone(); b.f.pos.y = 0; f.yaw = a + Math.PI; f.play(CLIPS.stand()); this.cine = { t: 0, ts: 1, free: true, shots: [], ev: last, cam: (t, P, L) => { const u = smooth(0, 5, t), w = this.camera.aspect < 1 ? 1.4 : 1; P.copy(o).addScaledVector(d, (1.9 + u * 0.7) * w).addScaledVector(s, 1.0).setY(1.35 + u * 0.35); L.copy(b.f.pos).lerp(o, 0.35).setY(0.95); } };
    });
  }
  enrage() {
    const b = this.b, p = this.p; b.phaseN = (b.phaseN || 0) + 1; b.rd = 0; b.hp = b.hpMax; b.ar = b.arMax; for (let i = 0; i < b.phaseN; i++) b.f.strip(i); b.post = 0; b.state = 'roar'; b.st = 0; b.fire = this.stage !== 1 || true; b.f.play(CLIPS.roar()); b.f.steel.emissive.set(this.stage === 1 ? '#2a6cff' : '#ff3208'); b.f.steel.emissiveIntensity = this.stage === 1 ? 1.4 : 1.8; if (this.stage === 1) b.f.steel.emissive.set('#ff1f3a'); b.f.glow.emissiveIntensity = 16; this.world.rageT = Math.min(1, b.phaseN * 0.55);
    this.after(0.55, () => { this.audio.rage(); this.audio.play('roar'); this.audio.play('boom', 1); this.quake(1); this.world.wave(b.f.pos.x, b.f.pos.z, 1.3); this.fx.ring(b.f.pos, { max: 12, sp: 14 }); this.fx.dust(b.f.pos, 22, 1.7); this.post.blur = 1; if (this.stage === 1) this.world.bolt(); if (this.dist() < 6) { p.state = 'hurt'; p.st = 0; this.hurtDir(p, 13); p.f.play(CLIPS.hurt(1)); } });
  }

  /* ---------- boss ---------- */
  boss(dt) {
    const b = this.b, p = this.p, f = b.f, d = this.bd; if (b.gone) return; b.since += dt; const dist = this.dist(), yaw = this.dirTo(f, p.f), ph = 1 + (b.phaseN || 0); if (b.since > 1.6 && b.state !== 'broken') b.post = Math.max(0, b.post - dt * (3 + 13 * (b.hp / b.hpMax)));
    if (b.fire && Math.random() < dt * 26) this.fx.sp.add(f.world('mid').lerp(f.world('tip'), rnd()), V(rnd(-0.5, 0.5), rnd(0.4, 1.6), rnd(-0.5, 0.5)), 0.011, 0.6, [7, 1.5, 0.4], -1.5, 1);
    const S = b.state; if (S === 'free') {
      b.cd -= dt; if ((b.rdT = (b.rdT || 0) + dt) > 6) b.rd = 0; if (p.state === 'charge' && p.st > 0.25 && dist < 5) b.cd = Math.min(b.cd, 0.1); b.gcT = (b.gcT || 0) + dt; if (b.gcT > 2) { b.gc = 0; b.gcT = 0; } f.yaw += clamp(angDiff(f.yaw, yaw), -dt * 7, dt * 7); const want = 3.1 + (f.scale - 1) * 2; b.sw = (b.sw || 0) - dt; if (b.sw < 0) { b.sw = rnd(0.8, 2); b.sd = pick([-1, 1, 1, -1, 0]); }
      let fw = 0, rt = b.sd * 0.55; if (dist > want + 3.5) { fw = 1.7; rt *= 0.4; } else if (dist > want + 0.7) fw = 0.8; else if (dist < want - 0.9) fw = -0.7; const sp = d.speed * (ph > 1 ? 1.12 : 1), sx = Math.sin(yaw), cz = Math.cos(yaw), vx = (sx * fw - cz * rt) * sp, vz = (cz * fw + sx * rt) * sp; f.vel.x = damp(f.vel.x, vx, 6, dt); f.vel.z = damp(f.vel.z, vz, 6, dt); f.pos.x += f.vel.x * dt; f.pos.z += f.vel.z * dt;
      if (b.cd <= 0 && p.state !== 'dead') { const M = b.moves.filter((m) => m.phase <= ph && (this.stats.t > 14 || !m.hits[0].crush) && dist >= m.range[0] && dist <= m.range[1] && m.id !== b.last); if (M.length) { const punish = p.state === 'heal' && dist > 3; let r = rnd(M.reduce((s, m) => s + m.w * (punish && m.segs[0]?.d > 3 ? 4 : 1), 0)), mv = M[0]; for (const m of M) { r -= m.w * (punish && m.segs[0]?.d > 3 ? 4 : 1); if (r <= 0) { mv = m; break; } } b.last = mv.id; b.gc = 0; this.start(b, mv); } else b.cd = 0.15; if (!M.length) b.last = ''; }
    } else if (S === 'atk') {
      const h = b.mv.hits[b.hi]; if (h && !h.tele && b.st > h.wind + 0.02) { h.tele = true; if (h.crush) { this.audio.play('crush'); this.ui.danger(f.world('neck').add(V(0, 0.75, 0)), 1); this.fx.flare(f.world('tip'), 1.8, [1, 0.6, 0.2], 0.6); } if (h.red) { this.audio.play('danger'); this.ui.danger(f.world('neck').add(V(0, 0.75, 0))); this.fx.flare(f.world('tip'), 1.8, [1, 0.08, 0.05], 0.5); } }
      if (h && !h.gl && b.st > h.t - 0.26 && !h.red) { h.gl = true; this.fx.flare(f.world('mid'), h.heavy ? 0.7 : 0.42, [1, 0.85, 0.6], 0.16); if (h.heavy) this.audio.play('glint'); }
      if (h && h.crush && h.tele && b.st < h.t - 0.1) this.fx.flame(f.world('mid').lerp(f.world('tip'), rnd()), [8, 3.4, 0.8], 1.5);
      this.runMove(b, p, dt, (h2) => { h2.gl = false; this.bossHit(h2); }); if (b.state === 'free') b.cd = rnd(...d.cd) * [1.5, 1, 0.75][this.diff] * (ph > 1 ? 0.75 : 1);
    } else if (S === 'gh') { b.st += dt; if (b.st > 0.26) { b.state = 'free'; f.stop(0.15); b.cd = Math.min(b.cd, 0.5); } }
    else if (S === 'stun') { b.st += dt; if (b.st > b.sl) { b.state = 'free'; f.stop(0.2); b.cd = 0.35; } }
    else if (S === 'roar') { b.st += dt; f.yaw += clamp(angDiff(f.yaw, yaw), -dt * 9, dt * 9); if (b.st > 1.9) { b.state = 'free'; f.stop(0.2); b.cd = 0.3; } }
    else if (S === 'broken') { b.st += dt; if (b.st > 5) { b.state = 'free'; b.post = b.postMax * 0.45; b.hp = Math.max(b.hp, b.hpMax * 0.2); f.stop(0.3); b.cd = 0.6; } }
    this.ui.prompt(b.state === 'broken');
  }
  bossHit(h) {
    const b = this.b, f = b.f, p = this.p, S = f.scale, tip = f.world('tip');
    if (h.ring) { this.fx.ring(tip, { dmg: 13, max: 9 }); this.world.wave(tip.x, tip.z, 1.2); this.fx.dust(tip, 18, 1.5); this.audio.play('boom', 0.9); this.quake(0.8); this.fx.clash(tip.setY(0.2), 1.3); }
    if (h.wave) { const n = Math.abs(h.wave), from = f.world('piv').setY(1), c = [6.5, 1.1, 0.5]; for (let i = 0; i < n; i++) this.fx.crescent(from, f.yaw + (n > 1 ? (i - (n - 1) / 2) * 0.42 : 0), 12, { s: 1.25 * S, roll: h.wave > 0 ? 0.6 : -0.6, dmg: h.dmg, post: h.post, c }); this.audio.play('slash'); }
    const d = this.dist(); if (d > h.reach || Math.abs(angDiff(f.yaw, this.dirTo(f, p.f))) > h.arc) return; const r = this.strikePlayer(h, b);
    if (r === 'parry' || r === 'dodge') b.rd = 0; if (r === 'parry') { b.f.hit(rnd(-1, 1), 0.7); this.addPost(h.post * (1 + this.st('pst')) * (h.crush ? 1.1 : 0.92) * (this.has('hollow') ? 1.3 : 1)); if (h.crush) this.hurtBoss(24, { arm: 3 }); if (b.state === 'atk' && h.last) { b.open = true; b.state = 'stun'; b.st = 0; b.sl = h.crush ? 2.1 : 0.85; b.f.spin = 0; b.f.play(CLIPS.stagger()); } }
  }
  hazards() {
    const p = this.p.f.pos, bp = this.b.f.pos; for (const w of this.fx.waves) if (w.mine && !w.done && Math.hypot(w.p.x - bp.x, w.p.z - bp.z) < 1.15) { w.done = true; w.l = 0.08; const c = this.b.f.world('piv'); this.fx.clash(c, 0.9, [5, 6, 8]); this.fx.petals(c, 14, 5); this.audio.play('hit', 0.9); this.b.f.hit(1, 0.8); this.hurtBoss((w.my || 18) * this.power()); this.addPost(5); if (this.b.hp <= 0 && this.b.state !== 'broken') this.breakBoss(); }
    for (const w of this.fx.waves) if (!w.hit && Math.hypot(w.p.x - p.x, w.p.z - p.z) < 1.05) { w.hit = true; const r = this.strikePlayer(w, w); if (r === 'parry') { this.addPost(6); if (this.mk('tengu', 3)) { const y = this.dirTo(this.p.f, this.b.f); w.mine = true; w.my = 26; w.l = 1.2; w.v.set(Math.sin(y) * 18, 0, Math.cos(y) * 18); w.m.rotation.y = y; } else w.l = 0.05; } }
    for (const r of this.fx.rings) if (!r.hit && Math.abs(Math.hypot(r.p.x - p.x, r.p.z - p.z) - r.r) < 0.5) { r.hit = true; this.strikePlayer({ dmg: r.dmg, post: 16, heavy: 1 }, r); }
  }

  /* ---------- camera ---------- */
  cam(rdt) {
    const c = this.camera, p = this.p.f, b = this.b.f, P = V(), L = V(), asp = c.aspect; let k = 9, fov = asp < 0.8 ? 68 : asp < 1.3 ? 57 : 50; U.uKey.value.setRGB(0, 0, 0); if (this.cine?.tick) this.cine.tick();
    if (this.cine?.dis) { this.b.f.dis.value = Math.min(1.05, this.b.f.dis.value + rdt * 0.36); if (rnd() < 0.7) this.fx.petals(b.world(pick(['neck', 'piv', 'hip', 'kR', 'eL'])), 3, 1.6); }
    if (this.mode === 'title') { const t = this.rt * 0.1; P.set(Math.sin(t) * 0.5 + (asp > 1.1 ? 0.75 : 0), 0.95 + Math.sin(t * 1.3) * 0.1, -8.1); L.set(Math.sin(t) * 0.2 + (asp > 1.1 ? 2.0 : 0), asp > 1.1 ? 2.0 : 0.9, 4); k = 3; fov = asp < 0.8 ? 62 : 44; }
    else if (this.cine?.cam) { this.cine.cam(this.cine.t, P, L); k = 40; fov -= 6; }
    else if (this.shot) { this.shot.cam(this.shot.t, P, L); k = 40; fov -= 4; }
    else if (this.mode === 'mask') { const h = headPos(p), t = this.rt, wide = asp > 1, a = Math.sin(t * 0.33) * 0.42 + 0.12, r = wide ? 1.05 : 1.75; P.set(h.x + Math.sin(a) * r, h.y - 0.02 + Math.sin(t * 0.4) * 0.04, h.z + Math.cos(a) * r); L.copy(h).add(V(Math.cos(a) * (wide ? 0.34 : 0), wide ? -0.07 : -0.32, -Math.sin(a) * (wide ? 0.34 : 0))); k = 6; fov = 42; this.key(V(h.x - 1.1, h.y + 0.75, h.z + 1.25), [1.25, 1.2, 1.2]); }
    else if (this.mode === 'dead') { const t = this.p.st; P.set(p.pos.x + Math.sin(this.camYaw + 2.6) * 3.2, 1.3 + t * 0.35, p.pos.z + Math.cos(this.camYaw + 2.6) * 3.2); L.copy(p.pos).setY(0.6); k = 1.6; }
    else if (this.mode === 'won') { const t = this.rt * 0.12; P.set(p.pos.x + Math.sin(t) * 4, 1.2, p.pos.z + Math.cos(t) * -4.4); L.copy(p.pos).setY(1.5); k = 1.5; }
    else {
      const d = this.dist(), yaw = this.dirTo(p, b); this.camYaw += angDiff(this.camYaw, yaw) * (1 - Math.exp(-rdt * (d < 2 ? 3 : 6.5))); this.ox += this.inp.mx * 0.0024; this.oy = clamp(this.oy + this.inp.my * 0.0018, -0.35, 0.5); this.ox = clamp(this.ox, -2.6, 2.6); this.look = Math.abs(this.inp.mx) + Math.abs(this.inp.my) > 1 ? 0.9 : (this.look || 0) - rdt; if (this.look < 0) { this.ox = damp(this.ox, 0, 3, rdt); this.oy = damp(this.oy, 0, 3, rdt); }
      const y = this.camYaw - this.ox, S = b.scale, back = 4.1 + (S - 1) * 2.4 + clamp((d - 4) * 0.1, 0, 0.8), sd = asp < 0.8 ? 0.55 : 1.45; P.set(p.pos.x - Math.sin(y) * back - Math.cos(y) * sd, 1.72 + this.oy * 3 + (S - 1) * 0.6, p.pos.z - Math.cos(y) * back + Math.sin(y) * sd); L.copy(p.pos).lerp(b.pos, clamp(0.42 + d * 0.015, 0, 0.6)).setY(1.22 + (S - 1) * 0.9 + p.out[1] * 0.1); if (this.b.state === 'broken') fov -= 4;
    }
    this.inp.mx = this.inp.my = 0; const snap = this.snap !== this.camKey(); this.snap = this.camKey(); const q = snap ? 1 : 1 - Math.exp(-k * rdt); this.camP.lerp(P, q); this.camL.lerp(L, q); this.fov = damp(this.fov, fov, 6, rdt); this.camP.y = Math.max(0.3, this.camP.y); c.position.copy(this.camP);
    this.shake = Math.max(0, this.shake - rdt * 2.1); const s = this.shake * this.shake * 0.17 * this.shakeK, t = this.rt * 34; c.position.x += Math.sin(t * 1.1) * s; c.position.y += Math.sin(t * 1.37 + 2) * s; c.lookAt(this.camL); c.rotateZ(Math.sin(t * 0.9 + 1) * s * 0.35); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  key(p, c) { U.uKeyP.value.copy(p); U.uKey.value.setRGB(...c); }
  camKey() { const c = this.cine; return c ? this.mode + (c.id ||= ++this.cid || (this.cid = 1)) + '.' + (c.shots || []).filter((s) => c.t >= s).length : this.shot ? 's' : this.mode === 'fight' ? 'f' : this.mode === 'mask' ? 'm' : 'x'; }
}
