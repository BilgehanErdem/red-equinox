// The score: recorded loops, streamed in per warden, cross-faded as a duel turns, and ducked under each Vow.
const LOOP = { calm: [25.1186, 62.1134], ferry1: [31.5086, 91.4982], ferry2: [33.5061, 78.5067], shrike1: [26.3641, 98.3597], shrike2: [25.4341, 89.9541], bell1: [13.7584, 83.2784], bell2: [30.941, 90.941] };
const CUE = [['vow1', 4.33], ['vow2', 3.55]]; // where each cue's great drum falls
const PIECE = ['ferry', 'shrike', 'bell'];

export class Score {
  constructor(c, bus, out) { this.c = c; this.buf = {}; this.duck = c.createGain(); this.duck.connect(bus); this.cues = c.createGain(); this.cues.gain.value = 0.6; this.cues.connect(out); this.now = null; this.want = null; this.load('calm'); for (const [n] of CUE) this.load(n); }
  load(n) { return (this.buf[n] ||= fetch(new URL(`../audio/${n}.mp3`, import.meta.url)).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then((d) => this.c.decodeAudioData(d)).catch(() => { delete this.buf[n]; return null; })); } // no track is ever worth stopping a duel for
  stage(i) { const p = PIECE[i]; this.fight = p + '1'; this.rage = p + '2'; for (const q of PIECE) if (q !== p) for (const k of '12') delete this.buf[q + k]; this.load(this.fight).then(() => this.load(this.rage)); this.load('win'); }
  async play(n, fade = 0.5) {
    if (this.want === n) return; this.want = n; const b = await this.load(n); if (this.want !== n) return; this.fade(fade); if (!b) return;
    const c = this.c, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), L = LOOP[n]; s.buffer = b; if (L) { s.loop = true; s.loopStart = L[0]; s.loopEnd = Math.min(L[1], b.duration); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + Math.max(0.03, fade)); s.connect(g).connect(this.duck); s.start(t); this.now = { s, g, n };
    if (!L) s.onended = () => { if (this.want === n) this.play('calm', 2.5); };
  }
  fade(sec) { const q = this.now; if (!q) return; this.now = null; const t = this.c.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, sec / 3 + 0.02); q.s.onended = null; q.s.stop(t + sec * 2 + 0.3); }
  stop(sec) { this.want = null; this.fade(sec); }
  level(v, at, tau) { const g = this.duck.gain, t = this.c.currentTime + at; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tau); }
  async cue(k, hit) { this.level(0.05, 0, 0.09); const t0 = this.c.currentTime, [n, at] = CUE[k % 2], b = await this.load(n); if (!b) return; const c = this.c, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, off = at - hit + (t - t0); s.buffer = b; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.08); s.connect(g).connect(this.cues); s.start(t + Math.max(0, -off), Math.max(0, off)); this.level(1, hit + 6, 0.5); } // the last line is a safety net
  back(sec) { this.level(1, sec, 0.35); }
  win() { this.level(1, 0.5, 0.3); this.play('win', 1.2); }
}
