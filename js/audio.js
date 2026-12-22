import { rnd } from './util.js';
import { Score } from './music.js';

// Blades, drums and weather are synthesised here. The score is recorded music in /audio, played by music.js.
export class Audio_ {
  constructor() { this.on = false; this.vol = 0.8; this._m = 'calm'; this.stage = 0; }
  start() {
    if (this.on) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = (this.c = new C()); this.on = true;
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.master = c.createGain(); this.master.gain.value = this.vol; this.out.connect(this.master).connect(c.destination);
    const n = (this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate), sr = c.sampleRate; for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / sr, u = i / q.length; lp += (Math.random() * 2 - 1 - lp) * (0.8 - 0.68 * Math.sqrt(u)); q[i] = t < 0.018 ? 0 : lp * Math.exp(-t * 2.1) * (1 - u) * Math.min(1, (t - 0.018) * 40); } for (const [e, v] of [[0.013, 0.5], [0.021, 0.42], [0.034, 0.36], [0.047, 0.3], [0.071, 0.24]]) q[((e + k * 0.0023) * sr) | 0] += v; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg).connect(this.out);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.out); this.mus = c.createGain(); this.mus.gain.value = 0.8; this.muf = c.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.frequency.value = 18000; this.mus.connect(this.muf).connect(this.out);
    // wind and rain beds
    const bed = (type, f, q, g) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = g; s.connect(b).connect(v).connect(this.out); s.start(0, Math.random()); return { b, v }; };
    this.wind = bed('bandpass', 380, 0.9, 0.09); this.rain = bed('highpass', 2600, 0.3, 0);
    this.score = new Score(c, this.mus, this.out); this.setStage(this.stage); this.score.play('calm', 1.5); this.timer = setInterval(() => this.tick(), 250);
  }
  setVol(v) { this.vol = v; if (this.on) this.master.gain.value = v; }
  setStage(i) { this.stage = i; if (!this.on) return; const t = this.c.currentTime; this.rain.v.gain.setTargetAtTime(i === 1 ? 0.1 : 0, t, 0.6); this.wind.v.gain.setTargetAtTime([0.08, 0.14, 0.12][i], t, 0.6); this.score.stage(i); }
  // The score follows the duel. Modes: calm, fight, silent.
  get mode() { return this._m; }
  set mode(m) { if (m === this._m) return; this._m = m; if (!this.on) return; if (m === 'silent') this.score.stop(0.6); else if (m === 'fight') this.score.play(this.score.fight, 0.25); else this.score.play('calm', 1.2); }
  rage() { if (this.on && this._m === 'fight') this.score.play(this.score.rage, 0.5); } // the second and third seals
  vow(k, hit) { if (this.on) this.score.cue(k, hit); } // hit = seconds until the blow lands
  drop(sec) { if (this.on) this.score.back(sec); }
  win() { this._m = 'won'; if (this.on) this.score.win(); }
  dip(d) { if (!this.on) return; const t = this.c.currentTime, f = this.muf.frequency; f.cancelScheduledValues(t); f.setTargetAtTime(260, t, 0.02); f.setTargetAtTime(18000, t + d, 0.12); }
  muffle(on) { if (this.on) this.muf.frequency.setTargetAtTime(on ? 420 : 18000, this.c.currentTime, on ? 0.03 : 0.35); }
  // building blocks
  env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(f, d, v, o = {}) { const c = this.c, t = o.t ?? c.currentTime, s = c.createOscillator(), g = c.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.td || d)); this.env(g, t, o.a || 0.002, d, v); s.connect(g); g.connect(o.bus || this.sfx); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; g.connect(r).connect(this.rev); } s.start(t); s.stop(t + d + 0.1); }
  noise(d, v, o = {}) { const c = this.c, t = o.t ?? c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q ?? 1; this.env(g, t, o.a || 0.002, d, v); s.connect(f).connect(g); g.connect(o.bus || this.sfx); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; g.connect(r).connect(this.rev); } s.start(t, Math.random() * 1.2, d + 0.1); }
  play(n, k = 1) { if (this.on && this.S[n]) this.S[n](k); }
  S = {
    swing: (k) => { this.noise(0.2 * k, 0.24 * k, { f: 700 / k, to: 2600 / k, q: 1.6, a: 0.05 }); },
    clang: (k) => { const b = rnd(0.94, 1.06); [1180, 1873, 2741, 3890, 5230, 6890].forEach((f, i) => this.tone(f * b, 0.75 / (1 + i * 0.35), 0.13 * k / (1 + i * 0.45), { rev: 0.5, type: i > 3 ? 'triangle' : 'sine' })); this.noise(0.05, 0.6 * k, { f: 5200, q: 0.6 }); this.tone(190, 0.12, 0.45 * k, { to: 70 }); },
    parry: (k) => { const b = rnd(0.97, 1.04); [1568, 2349, 3520, 4790, 6310, 8130].forEach((f, i) => this.tone(f * b, 1.5 / (1 + i * 0.3), 0.17 * k / (1 + i * 0.4), { rev: 0.9 })); this.noise(0.07, 0.9, { f: 6500, q: 0.5 }); this.tone(140, 0.22, 0.75, { to: 45 }); },
    block: () => { [620, 910, 1430].forEach((f, i) => this.tone(f * rnd(0.95, 1.05), 0.2, 0.13 / (1 + i * 0.4), { type: 'triangle', rev: 0.25 })); this.noise(0.08, 0.4, { f: 1500, q: 0.7 }); this.tone(120, 0.13, 0.5, { to: 50 }); },
    hit: (k) => { this.noise(0.13, 0.7 * k, { f: 900, to: 220, q: 0.7 }); this.tone(130, 0.2, 0.7 * k, { to: 40 }); this.noise(0.24, 0.25, { f: 3800, to: 900, q: 0.8, a: 0.01 }); },
    hurt: () => { this.noise(0.2, 0.8, { f: 500, to: 120, q: 0.6 }); this.tone(95, 0.35, 0.9, { to: 32, rev: 0.4 }); },
    dash: () => this.noise(0.26, 0.24, { f: 500, to: 1500, q: 0.8, a: 0.04 }),
    step: () => this.noise(0.07, 0.07, { f: rnd(500, 900), q: 0.6 }),
    danger: () => { [440, 466, 660].forEach((f) => this.tone(f, 0.75, 0.13, { type: 'sawtooth', rev: 0.8, a: 0.01 })); this.tone(1760, 0.6, 0.12, { rev: 0.9 }); },
    glint: () => this.tone(3300, 0.32, 0.07, { rev: 0.7 }),
    brk: () => { [220, 331, 557, 1109, 2217].forEach((f, i) => this.tone(f, 2.2 / (1 + i * 0.3), 0.2 / (1 + i * 0.3), { rev: 1 })); this.noise(0.5, 0.7, { f: 3000, to: 300, q: 0.4 }); this.tone(70, 0.9, 1, { to: 28 }); },
    boom: (k) => { this.tone(75, 1.1, 1.1 * k, { to: 24, rev: 0.5 }); this.noise(0.7, 0.6 * k, { type: 'lowpass', f: 700, to: 60, q: 0.4, rev: 0.4 }); },
    slash: () => { this.noise(0.5, 0.75, { f: 9000, to: 800, q: 0.7, rev: 1 }); [2093, 3136, 4186].forEach((f) => this.tone(f, 1.8, 0.07, { rev: 1 })); },
    heal: () => [0, 4, 7, 12].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), 0.9, 0.1, { t: this.c.currentTime + 0.35 + i * 0.07, rev: 0.8 })),
    bell: (k) => [1, 2.01, 2.76, 4.07, 5.42].forEach((m, i) => this.tone(98 * m, 5.5 / (1 + i * 0.6), 0.34 * k / (1 + i * 0.6), { rev: 0.9 })),
    roar: () => { const c = this.c; for (let i = 0; i < 3; i++) this.tone(rnd(62, 90), 1.4, 0.3, { type: 'sawtooth', to: rnd(38, 50), a: 0.18, rev: 0.6 }); this.noise(1.4, 0.55, { f: 320, to: 180, q: 1.2, a: 0.15, rev: 0.7 }); },
    thunder: () => { const t = this.c.currentTime + rnd(0.2, 0.9); this.noise(0.3, 0.5, { t, type: 'lowpass', f: 2400, to: 300, q: 0.3, rev: 0.6 }); this.noise(2.8, 0.7, { t: t + 0.1, type: 'lowpass', f: 260, to: 50, q: 0.4, a: 0.1, rev: 0.6 }); },
    crush: () => { const c = this.c; [55, 82.4, 110].forEach((f) => this.tone(f, 1.25, 0.22, { type: 'sawtooth', to: f * 1.9, a: 0.9, rev: 0.6 })); this.noise(1.2, 0.25, { f: 200, to: 2600, q: 1.4, a: 1.0 }); [740, 1109].forEach((f) => this.tone(f, 0.9, 0.1, { rev: 0.9 })); },
    charge: () => { this.tone(110, 0.7, 0.16, { type: 'triangle', to: 440, a: 0.5, rev: 0.4 }); this.noise(0.7, 0.12, { f: 400, to: 3200, q: 2, a: 0.55 }); },
    full: () => [1318, 1976, 2637].forEach((f) => this.tone(f, 0.7, 0.1, { rev: 0.8 })),
    shatter: () => { for (let i = 0; i < 9; i++) this.tone(rnd(900, 4200), rnd(0.1, 0.5), 0.09, { type: 'triangle', t: this.c.currentTime + i * 0.028 + rnd(0.02), rev: 0.5 }); this.noise(0.4, 0.7, { f: 2600, to: 500, q: 0.5 }); this.tone(95, 0.5, 0.9, { to: 34 }); },
    impact: () => { this.tone(62, 1.9, 1.3, { to: 21, rev: 0.7 }); this.noise(0.16, 1, { f: 1400, to: 200, q: 0.5 }); this.noise(1.6, 0.35, { type: 'lowpass', f: 500, to: 70, q: 0.6, a: 0.05, rev: 0.8 }); },
    gale: () => { this.noise(2.2, 0.55, { f: 240, to: 1500, q: 1.1, a: 0.9, rev: 0.6 }); this.noise(1.6, 0.25, { f: 900, to: 3200, q: 3, a: 0.7 }); },
    fire: () => { this.noise(0.9, 0.4, { f: 380, to: 1300, q: 0.7, a: 0.08, rev: 0.5 }); this.tone(196, 0.9, 0.12, { type: 'sawtooth', to: 392, a: 0.1, rev: 0.7 }); },
    wail: () => { for (const d of [0, 6, 13]) this.tone(311 * Math.pow(2, d / 12), 2.1, 0.11, { type: 'sawtooth', to: 220 * Math.pow(2, d / 12), a: 0.35, rev: 1 }); this.noise(1.8, 0.2, { f: 900, to: 400, q: 6, a: 0.4, rev: 1 }); },
    still: () => { [523, 784, 1175, 1568].forEach((f, i) => this.tone(f, 3.2, 0.06, { a: 0.5, t: this.c.currentTime + i * 0.18, rev: 1 })); },
    click: () => { this.tone(2400, 0.06, 0.5, { type: 'triangle' }); this.tone(620, 0.12, 0.5, { to: 300, rev: 0.6 }); this.noise(0.03, 0.7, { f: 4200, q: 0.8 }); },
    mask: () => { this.noise(0.05, 0.35, { f: 1500, q: 0.9 }); this.tone(520, 0.09, 0.28, { type: 'triangle', to: 300, rev: 0.7 }); this.tone(131, 0.9, 0.14, { rev: 0.9 }); },
    ui: () => this.tone(880, 0.25, 0.06, { rev: 0.6 }), pick: () => { this.S.bell(0.5); this.S.slash(); },
  };
  tick() {
    const c = this.c; if (c.state !== 'running') return; const now = c.currentTime; this.wind.b.frequency.setTargetAtTime(330 + 260 * Math.sin(now * 0.4) * Math.sin(now * 0.17), now, 0.4);
  }
}
