import * as THREE from 'three';
import { V, clamp, damp } from './util.js';
import { World } from './world.js';
import { Post } from './post.js';
import { FX } from './fx.js';
import { Audio_ } from './audio.js';
import { Game, BOONS } from './game.js';
import { MASKS, maskOf } from './masks.js';
import { CLIPS } from './fighter.js';
import { LOD } from './sculpt.js';

const $ = (id) => document.getElementById(id), show = (id, v) => $(id).classList.toggle('on', !!v);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('redeq.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('redeq.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const opt = { vol: 80, shake: matchMedia('(prefers-reduced-motion: reduce)').matches ? 20 : 100, q: 'auto', fps: '0', diff: 1, ...store.get('opt', {}) };
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const coarse = matchMedia('(pointer: coarse)').matches; if (coarse) LOD.k = 0.62;

/* ---------- input ---------- */
const inp = { x: 0, y: 0, mx: 0, my: 0, guard: false, run: false, buf: null }, held = {}, touch = { x: 0, y: 0, guard: false, heavy: false };
let game, paused = false, last = 0, q = 2, pr = 1, slowF = 0, fastF = 0, frames = 0;
const act = (a) => { inp.buf = { a, t: game?.rt || 0 }; };
const KEY = { KeyJ: 'light', KeyF: 'heavy', KeyL: 'heavy', Space: 'dodge', KeyQ: 'art', KeyE: 'heal', KeyR: 'heal' };
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input,select')) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && game?.mode === 'fight' && !paused) e.preventDefault(); if (e.repeat) return; held[e.code] = true;
  if (game?.mode === 'mask' && $('masks').classList.contains('on')) { if (e.code === 'Enter') { e.preventDefault(); $('wear').click(); return; } const d = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1 }[e.code]; if (d) { e.preventDefault(); pickMask(MASKS[(MASKS.findIndex((m) => m.id === mask) + d + MASKS.length) % MASKS.length].id, true); } return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (game && ['fight', 'intro'].includes(game.mode)) pause(!paused); return; }
  if (game?.mode === 'intro' && ['Space', 'Enter'].includes(e.code)) return game.skip?.(); if (KEY[e.code]) act(KEY[e.code]);
});
addEventListener('keyup', (e) => { held[e.code] = false; }); addEventListener('blur', () => { for (const k in held) held[k] = false; if (game?.mode === 'fight' && !document.hidden) return; });
document.addEventListener('visibilitychange', () => { if (document.hidden && game?.mode === 'fight' && !window.__test) pause(true); });
const cv = $('c'); cv.addEventListener('contextmenu', (e) => e.preventDefault());
const lock = () => { if (coarse || !cv.requestPointerLock) return; try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* frame may refuse; the lock-on camera does not need it */ } };
cv.addEventListener('mousedown', (e) => { if (paused || coarse) return; if (game?.mode === 'intro') return game.skip?.(); if (game?.mode !== 'fight') return; if (!document.pointerLockElement) lock(); if (e.button === 0) act('light'); if (e.button === 2) held.mouse2 = true; if (e.button === 1) { e.preventDefault(); held.mouse1 = true; act('heavy'); } });
addEventListener('mouseup', (e) => { if (e.button === 2) held.mouse2 = false; if (e.button === 1) held.mouse1 = false; }); addEventListener('mousemove', (e) => { if (document.pointerLockElement) { inp.mx += e.movementX; inp.my += e.movementY; } });
let padWas = [];
function readInput() {
  const k = (a, b) => (held[a] || held[b] ? 1 : 0); let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + touch.x, y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + touch.y, g = held.mouse2 || held.KeyK || touch.guard, hv = held.KeyF || held.KeyL || held.mouse1 || touch.heavy, run = held.ShiftLeft || held.ShiftRight;
  const pad = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.buttons.length > 9); if (pad) { const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v); x += dz(pad.axes[0]); y -= dz(pad.axes[1]); inp.mx += dz(pad.axes[2] || 0) * 14; inp.my += dz(pad.axes[3] || 0) * 9; const b = pad.buttons.map((q) => q.pressed), hit = (i) => b[i] && !padWas[i]; if (hit(2) || hit(5)) act('light'); if (hit(7)) act('heavy'); if (hit(0) || hit(1)) act('dodge'); if (hit(3)) act('art'); if (hit(12)) act('heal'); if (hit(9) && game && ['fight', 'intro'].includes(game.mode)) pause(!paused); if (b[4] || b[6]) g = true; if (b[7]) hv = true; if (game?.mode === 'mask' && $('masks').classList.contains('on')) { if (hit(15) || hit(14)) pickMask(MASKS[(MASKS.findIndex((m) => m.id === mask) + (hit(15) ? 1 : MASKS.length - 1)) % MASKS.length].id); if (hit(0)) $('wear').click(); } padWas = b; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.x = x; inp.y = y; inp.guard = !!g; inp.heavy = !!hv; inp.run = !!run;
}
// touch: left thumb moves, right thumb buttons
if (coarse) {
  document.body.classList.add('touch'); const st = $('stick'), nub = st.firstElementChild; let id = null; const mv = (e) => { const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.max(1, Math.hypot(x, y)); touch.x = x / l; touch.y = -y / l; nub.style.transform = `translate(${touch.x * 34}px,${-touch.y * 34}px)`; };
  st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); mv(e); }); st.addEventListener('pointermove', (e) => e.pointerId === id && mv(e)); const up = () => { id = null; touch.x = touch.y = 0; nub.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  document.querySelectorAll('#pads button').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); const a = b.dataset.a; if (a === 'guard') touch.guard = true; else if (a === 'pause') pause(true); else { if (a === 'heavy') touch.heavy = true; act(a); } }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (b.dataset.a === 'guard') touch.guard = false; if (b.dataset.a === 'heavy') touch.heavy = false; }); });
}

/* ---------- interface ---------- */
let chipB = 1, chipP = 1, hint = 0, wordT;
const tch = coarse, HINTS = [
  { t: tch ? 'Tap Strike to attack. Four blows make a chain.' : 'Left click (or J) to strike. Four blows make a chain.', ok: (g) => g.stats.hits > 2 },
  { t: tch ? 'Tap Parry just as his blade lands to turn it aside.' : 'Tap right click (or K) just as his blade lands to parry. Hold it to block.', ok: (g) => g.stats.parry > 1 },
  { t: tch ? 'Right after a parry, tap Heavy for Retribution. It goes straight through armour.' : 'Right after a parry, press F for Retribution. It goes straight through armour.', ok: (g) => g.taughtRip || g.stats.t > 55 },
  { t: tch ? 'Hold Heavy until the blade flares, then let go. The Cleaver smashes armour.' : 'Hold F until the blade flares, then let go. The Cleaver smashes armour.', ok: (g) => g.taughtCl || g.stats.t > 80 },
  { t: tch ? 'A red mark cannot be parried. Dodge it.' : 'A red mark cannot be parried. Dodge it with Space.', ok: (g) => g.stats.dodge > 0 || g.stats.t > 100 },
  { t: 'Fill the amber bar under his health to break his stance, then strike to finish.', ok: (g) => g.b.phaseN > 0 || g.stats.t > 140 },
];
const ui = {
  bars: (v) => { show('hud', v); if (v) { chipB = chipP = 1; $('bname').textContent = game.bd.name; } }, card: (d) => { show('card', d); if (d) { $('ck').textContent = d.kanji; $('cn').textContent = d.name; $('cl').textContent = d.line; } },
  cine: (v) => { if (v !== ui.cv) { ui.cv = v; document.body.classList.toggle('cine', v); } },
  seal: (n, up) => { $('sb').textContent = n > 1 ? 'First seal broken' : 'Second seal broken'; $('sl').textContent = `${n > 1 ? 'Two seals remain' : 'One seal remains'}. +1 draught${up ? `, +${up} health` : ''}.`; const e = $('seal'); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); },
  prompt: (v) => show('prompt', v), word: (t) => { const w = $('word'); w.textContent = t; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }, vowFull: () => ui.word('The Vow is full'),
  vow: (m) => { $('vk').textContent = [...m.vow === 'The Crossing' ? '渡' : m.kanji][0]; $('vn').textContent = m.vow; const v = $('vname'); v.classList.remove('go'); void v.offsetWidth; v.classList.add('go'); },
  danger: (p, crush) => { const s = p.project(game.camera), d = $('danger'); d.textContent = crush ? '砕' : '危'; d.classList.toggle('cr', !!crush); d.style.left = clamp(s.x * 50 + 50, 8, 92) + '%'; d.style.top = clamp(-s.y * 50 + 50, 14, 80) + '%'; d.classList.remove('go'); void d.offsetWidth; d.classList.add('go'); }, pipFlash: () => {},
  hud: (g, dt) => {
    if (g.mode !== 'fight' && g.mode !== 'dead') return; const p = g.p, b = g.b, bh = clamp(b.hp / b.hpMax), ph = clamp(p.hp / p.hpMax); chipB = chipB > bh ? damp(chipB, bh, 3, dt) : bh; chipP = chipP > ph ? damp(chipP, ph, 3, dt) : ph; const S = (i, v) => ($(i).style.transform = `scaleX(${v.toFixed(4)})`); S('bh', bh); S('bc', chipB); S('ph', ph); S('pc', chipP); S('bp', b.post / b.postMax); S('pp', clamp(p.post / p.postMax)); S('pv', p.vow / 100); S('ba', clamp(b.ar / b.arMax)); S('pa', clamp(p.ar / p.arMax)); $('barm').classList.toggle('gone', b.ar <= 0); $('parm').classList.toggle('gone', p.ar <= 0); show('cue', g.mode === 'fight' && !g.cine && !g.shot && p.rip > 0 && p.ripCd <= 0 && b.state !== 'broken');
    $('bpost').classList.toggle('hot', b.post / b.postMax > 0.7); $('ppost').classList.toggle('hot', p.post / p.postMax > 0.65); $('ppost').style.opacity = p.post > 1 ? 1 : 0; $('vow').classList.toggle('full', p.vow >= 100); const pk = b.pips + '/' + g.bd.pips + '/' + p.flasks; if (ui.pk !== pk) { ui.pk = pk; $('pips').innerHTML = Array.from({ length: g.bd.pips }, (_, i) => `<i class="${i < b.pips ? 'on' : ''}"></i>`).join(''); $('fl').textContent = p.flasks; }
    if (g.stage === 0 && !store.get('taught', false)) { while (hint < HINTS.length && HINTS[hint].ok(g)) hint++; const h = HINTS[hint]; $('hint').textContent = h ? h.t : ''; show('hint', h && b.state !== 'broken' && g.mode === 'fight'); if (!h) store.set('taught', true); } else show('hint', false);
  },
  dead: () => { document.exitPointerLock?.(); show('hud', false); show('dead', true); $('again').focus(); },
  won: (i, s, rank) => {
    document.exitPointerLock?.(); show('hud', false); const ms = store.get('mastery', {}), had = rankOf(mask); ms[mask] = (ms[mask] || 0) + 1; store.set('mastery', ms); const up = rankOf(mask) > had ? maskOf(mask).perks[had][0] : ''; const best = store.get('best', {}), k = i + '.' + game.diff, old = best[k]; if (!old || s.t < old) { best[k] = s.t; store.set('best', best); } const tm = (x) => Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0');
    $('wt').textContent = i < 2 ? ['The river falls quiet', 'The thorns let go'][i] : 'The gate stands open'; $('wr').textContent = rank; $('wm').textContent = up ? `${maskOf(mask).name} remembers. ${up} awakens.` : ''; $('ws').innerHTML = [['Time', tm(s.t)], ['Best', tm(best[k])], ['Parries', s.parry], ['Wounds', s.hurt]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    if (i < 2) { const pool = BOONS.filter((b) => !game.has(b.id)).sort(() => Math.random() - 0.5).slice(0, 3); $('wp').textContent = 'Take one gift from the fallen.'; $('boons').innerHTML = pool.map((b) => `<button data-b="${b.id}"><b>${b.n}</b><span>${b.d}</span></button>`).join(''); $('boons').querySelectorAll('button').forEach((el) => (el.onclick = () => { game.boons.push(el.dataset.b); store.set('run', { stage: i + 1, boons: game.boons, diff: game.diff }); game.audio.play('pick'); show('won', false); choose(i + 1); })); }
    else { store.set('run', null); $('wp').textContent = 'Your sister is standing on the far bank. She looks back once, and then she comes home.'; $('boons').innerHTML = '<button id="fin"><b>Return to the field</b><span>Begin again, on a harder oath if you dare.</span></button>'; $('fin').onclick = () => { show('won', false); toTitle(); }; }
    show('won', true);
  },
};
/* ---------- masks ---------- */
let mask = maskOf(store.get('mask', 'menpo')).id, next = 0;
const rankOf = (id) => 1 + Math.min(2, store.get('mastery', {})[id] || 0);
function pickMask(id, focus) {
  mask = id; store.set('mask', id); const m = maskOf(id), r = rankOf(id); game.wear(id, r); if (game.audio.on) game.audio.play('mask'); $('mk').textContent = m.kanji; $('mn').textContent = m.name; $('ms').textContent = m.sub; const f = maskOf(m.film || id); $('mv').textContent = f.vow; $('md').textContent = f.vd;
  $('mp').innerHTML = m.perks.map(([n, d], i) => `<li class="${i < r ? '' : 'off'}"><b>${n}</b><span>${d}</span>${i < r ? '' : `<em>Win ${i - r + 1} ${i - r ? 'duels' : 'duel'} in this mask</em>`}</li>`).join('');
  document.querySelectorAll('#ml button').forEach((b) => { const on = b.dataset.m === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on) { b.scrollIntoView({ block: 'nearest', inline: 'center' }); if (focus) b.focus(); } });
}
function choose(i) { next = i; return fade(() => { game.audio.muffle(false); game.spawn(i); game.p.f.world('neck'); game.b.f.show(false); game.p.f.play(CLIPS.stand()); game.mode = 'mask'; game.audio.setStage(i); game.audio.mode = 'calm'; $('wear').textContent = `Wear it to duel ${i + 1} of 3`; pickMask(mask); show('masks', true); }); }
$('ml').innerHTML = MASKS.map((m) => `<button role="radio" data-m="${m.id}"><i>${m.kanji}</i>${m.id === 'bare' ? 'Bare face' : m.tag || m.name.split(' ').pop()}</button>`).join('');
const fade = async (fn) => { $('fade').classList.add('on'); await wait(520); fn(); await wait(60); $('fade').classList.remove('on'); };
const duel = (i) => fade(() => { game.audio.muffle(false); game.spawn(i); hint = 0; game.intro(); });
function toTitle() { fade(() => { paused = false; for (const k of ['pause', 'dead', 'won', 'hud', 'card', 'prompt', 'hint', 'masks', 'cue']) show(k, false); game.audio.muffle(false); game.boons = []; game.spawn(0); game.wear(mask, rankOf(mask)); game.mode = 'title'; game.audio.setStage(0); game.audio.mode = 'calm'; show('title', true); cont(); }); }
function pause(v) { if (v === paused) return; paused = v; show('pause', v); if (v) { document.exitPointerLock?.(); game.audio.muffle(true); $('resume').focus(); } else { game.audio.muffle(false); last = performance.now(); if (game.mode === 'fight') lock(); } }
const cont = () => { const r = store.get('run', null); $('cont').hidden = !r; if (r) $('cont').textContent = 'Continue, duel ' + (r.stage + 1) + ' of 3'; };
const setDiff = (d) => { opt.diff = d; store.set('opt', opt); document.querySelectorAll('#diff button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.d === d)); $('dt').textContent = ['Wide parry timing, gentle wounds.', 'The intended duel.', 'Short windows. Three mistakes end it.'][d]; };

/* ---------- rendering size and automatic quality ---------- */
let R, post, world, camera, scene;
function size() { const w = innerWidth || 800, h = innerHeight || 600; camera.aspect = w / h; camera.updateProjectionMatrix(); R.setPixelRatio(1); const mx = Math.min(devicePixelRatio || 1, 1.75), s = mx * pr; R.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s)), false); post.resize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))); }
function setQ(n, p) { q = n; pr = p; world.quality(n); post.shafts = n > 0; const s = n > 1 ? 4 : n; if (post.main.samples !== s) { post.main.dispose(); post.main.samples = s; } size(); }
function applyQ() { if (opt.q === 'auto') setQ(coarse ? 0 : 2, coarse ? 0.75 : 1); else setQ(+opt.q, [0.7, 0.9, 1][+opt.q]); }
const LAD = [[2, 1], [2, 0.7], [1, 0.7], [1, 0.62], [0, 0.6], [0, 0.45]]; let rung = coarse ? 4 : 0;
// Step quality down when frames are slow. If a step does not help, the display itself is capped, so put it back and stop.
let avg = 16, before = 0, settled = false;
function autoQ(ms) {
  if (opt.q !== 'auto' || settled || ++frames < 50) return; avg += (ms - avg) * 0.04;
  if (before && frames > 170) { if (avg > before * 0.9) { rung--; settled = true; setQ(...LAD[rung]); return; } before = 0; }
  if (before) return; slowF = ms > 24 ? slowF + 1 : Math.max(0, slowF - 1);
  if (slowF > 60 && rung < LAD.length - 1) { before = avg; rung++; slowF = 0; frames = 0; setQ(...LAD[rung]); }
}

/* ---------- frame rate readout: average over a second, and the slowest 1% of the last ten seconds ---------- */
let fT = [], fSum = 0, fAt = 0; const fpsUrl = new URLSearchParams(location.search).get('fps') === '1';
const fpsOn = () => { const v = opt.fps === '1'; $('fps').hidden = !v; fT = []; fSum = 0; };
function meter(ms) {
  if ($('fps').hidden || paused || ms <= 0 || ms > 2000) return; fT.push(ms); fSum += ms; while (fSum > 1e4 && fT.length > 1) fSum -= fT.shift(); if ((fAt += ms) < 500) return; fAt = 0;
  let n = 0, s = 0; for (let i = fT.length - 1; i >= 0 && s < 1000; i--) { s += fT[i]; n++; } const w = [...fT].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(fT.length / 100))), low = 1000 * w.length / w.reduce((a, b) => a + b, 0);
  $('fps').textContent = `${Math.round(1000 * n / s)} fps, low ${Math.round(low)} · ${['Low', 'Medium', 'High'][q]} · ${cv.width}×${cv.height}`;
}
function frame(now) { requestAnimationFrame(frame); if (window.__test?.manual) return; const ms = now - last; last = now; meter(ms); if (ms < 200) autoQ(ms); tick(Math.min(0.045, Math.max(0.001, ms / 1000))); }
function tick(dt) { readInput(); if (!paused) game.update(dt); post.render(scene, camera, world, game.t); }

async function boot() {
  const st = (t, k) => { $('lt').textContent = t; $('lb').style.transform = `scaleX(${k})`; return wait(20); };
  await st('Raising the gate', 0.15);
  R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.info.autoReset = true;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(50, 1, 0.1, 700); await st('Planting the lilies', 0.35);
  world = new World(scene, R); await st('Waking the wardens', 0.7); post = new Post(R); const fx = new FX(scene), audio = new Audio_(); game = new Game({ scene, camera, world, fx, audio, post, ui, inp }); game.wear(mask, rankOf(mask)); game.diff = opt.diff; game.shakeK = opt.shake / 100; applyQ();
  await st('Waiting for dusk', 0.9); tick(0.016); addEventListener('resize', size); new ResizeObserver(size).observe(document.documentElement); last = performance.now(); requestAnimationFrame(frame); $('load').classList.remove('on'); show('title', true); cont();
  window.__game = { game, tick, inp, setQ, R, post, duel, pause, act, opt, choose, pickMask };
}
const begin = (i, b = []) => { game.audio.start(); game.audio.setVol(opt.vol / 100); game.diff = opt.diff; game.boons = b; show('title', false); game.audio.play('pick'); choose(i); };
$('begin').onclick = () => { store.set('run', null); begin(0); }; $('cont').onclick = () => { const r = store.get('run', {}); setDiff(r.diff ?? 1); begin(clamp(r.stage | 0, 0, 2), r.boons || []); };
document.querySelectorAll('#diff button').forEach((b) => (b.onclick = () => { setDiff(+b.dataset.d); game?.audio.play('ui'); })); setDiff(opt.diff);
document.querySelectorAll('#ml button').forEach((b) => (b.onclick = () => pickMask(b.dataset.m))); $('wear').onclick = () => { if (!$('masks').classList.contains('on')) return; show('masks', false); game.audio.play('pick'); duel(next); }; $('mask2').onclick = () => { show('dead', false); choose(game.stage); };
$('again').onclick = () => { show('dead', false); game.audio.muffle(false); duel(game.stage); }; $('resume').onclick = () => pause(false); $('retry').onclick = () => { show('pause', false); paused = false; duel(game.stage); }; $('quit').onclick = toTitle; $('quit2').onclick = toTitle; $('opts').onclick = () => { show('help', !$('help').classList.contains('on')); };
for (const [id, fn] of [['vol', (v) => game?.audio.setVol(v / 100)], ['shake', (v) => game && (game.shakeK = v / 100)]]) { $(id).value = opt[id]; $(id).oninput = (e) => { opt[id] = +e.target.value; fn(opt[id]); store.set('opt', opt); }; }
$('q').value = opt.q; $('q').onchange = (e) => { opt.q = e.target.value; store.set('opt', opt); rung = coarse ? 4 : 0; settled = false; before = 0; applyQ(); };
if (fpsUrl) opt.fps = '1'; $('fr').value = opt.fps; $('fr').onchange = (e) => { opt.fps = e.target.value; store.set('opt', opt); fpsOn(); }; fpsOn();
// the way back to the family games page, shown only to players who came from there
$('back').hidden = !(new URLSearchParams(location.search).get('from') === 'games' || /^https:\/\/(www\.)?bilgehanerdem\.com\//.test(document.referrer));
boot().catch((e) => { console.error(e); $('lt').textContent = 'This game needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on.'; });
