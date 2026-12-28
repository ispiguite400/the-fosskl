import { THREE, clamp, rand, pick } from './util.js';

/** Every sound is synthesised; there are no audio files. Positional sounds are muffled when a wall is in the way. */
class Audio {
  constructor() { this.ctx = null; this.vol = 0.9; this.level = null; this.ear = new THREE.Vector3(); }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.18; this.master.connect(comp).connect(c.destination);
    this.white = this.buf(2, () => Math.random() * 2 - 1); let b = 0; this.brown = this.buf(4, () => (b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02) * 3.5);
    this.crackle = this.buf(3, () => Math.random() > 0.9994 ? rand(-1, 1) : 0);
    this.verb = c.createConvolver(); this.verbGain = c.createGain(); this.verbGain.gain.value = 0.5; this.verb.connect(this.verbGain).connect(this.master); this.room('lobby');
    const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; k[i] = Math.tanh(x * 5); } this.curve = k;
    this.startBeds();
  }
  buf(s, f) { const c = this.ctx, b = c.createBuffer(1, s * c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / c.sampleRate); return b; }
  setVolume(v) { this.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  room(id) {
    if (!this.ctx) return; const [len, dec, wet] = { lobby: [0.8, 3.5, 0.22], garage: [3.2, 2.2, 0.55], pipes: [1.6, 2.6, 0.45], pools: [4.5, 1.8, 0.75], office: [0.9, 3, 0.25] }[id] || [1, 3, 0.3];
    const c = this.ctx, b = c.createBuffer(2, len * c.sampleRate, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, dec); }
    this.verb.buffer = b; this.verbGain.gain.value = wet;
  }

  listener(pos, q) {
    this.ear.copy(pos); if (!this.ctx) return; const l = this.ctx.listener, f = new THREE.Vector3(0, 0, -1).applyQuaternion(q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(q), t = this.ctx.currentTime + 0.03;
    if (l.positionX) { const s = (p, v) => p.linearRampToValueAtTime(v, t); s(l.positionX, pos.x); s(l.positionY, pos.y); s(l.positionZ, pos.z); s(l.forwardX, f.x); s(l.forwardY, f.y); s(l.forwardZ, f.z); s(l.upX, u.x); s(l.upY, u.y); s(l.upZ, u.z); } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }

  /** Output node for a sound: positional if pos is given. */
  out(pos, gain = 1, ref = 1.6) {
    const c = this.ctx, g = c.createGain(); g.gain.value = gain; let last = g;
    if (pos) {
      const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.25; p.maxDistance = 80;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      if (this.level && !this.level.los2d(pos.x, pos.z, this.ear.x, this.ear.z)) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; g.connect(f); last = f; }
      last.connect(p); last = p;
    }
    last.connect(this.master); last.connect(this.verb); return g;
  }
  noise(o, t, dur, { type = 'bandpass', f = 1000, f2 = f, q = 1, g = 1, a = 0.002, src = this.white, rate = 1, pow = 0.0008 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), e = c.createGain(); s.buffer = src; s.playbackRate.value = rate; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2 !== f) b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(Math.max(pow, 1e-4), t + dur); s.connect(b).connect(e).connect(o); s.start(t, Math.random() * (src.duration - 0.1)); s.stop(t + dur + 0.05); if (dur > src.duration - 0.2) s.loop = true;
  }
  tone(o, t, dur, { type = 'sine', f = 200, f2 = f, g = 0.5, a = 0.004, vib = 0, vr = 6 } = {}) {
    const c = this.ctx, s = c.createOscillator(), e = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2 !== f) s.frequency.exponentialRampToValueAtTime(Math.max(10, f2), t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vr; lg.gain.value = vib; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur); }
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(e).connect(o); s.start(t); s.stop(t + dur + 0.05);
  }
  /** A throat: rough saws through moving formants, distorted. */
  throat(o, t, dur, { f = 90, f2 = 60, form = [[500, 900], [1100, 1500], [2500, 2300]], rough = 28, breath = 0.5, g = 0.8, a = 0.05 } = {}) {
    const c = this.ctx, mix = c.createGain(), ws = c.createWaveShaper(), e = c.createGain(); ws.curve = this.curve;
    for (const d of [1, 1.013, 0.503]) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f * d, t); s.frequency.linearRampToValueAtTime(f2 * d, t + dur); const l = c.createOscillator(), lg = c.createGain(); l.type = 'square'; l.frequency.value = rough * rand(0.8, 1.2); lg.gain.value = f * 0.22; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur); s.connect(mix); s.start(t); s.stop(t + dur + 0.05); }
    const n = c.createBufferSource(), ng = c.createGain(); n.buffer = this.white; n.loop = true; ng.gain.value = breath; n.connect(ng).connect(mix); n.start(t); n.stop(t + dur + 0.05); mix.gain.value = 0.5; mix.connect(ws);
    for (const [p, q] of form) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 7; b.frequency.setValueAtTime(p, t); b.frequency.linearRampToValueAtTime(q, t + dur); ws.connect(b).connect(e); }
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + dur * 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); e.connect(o);
  }

  play(name, pos = null, gain = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return; if (pos && pos.distanceTo && pos.distanceTo(this.ear) > 60) return;
    const f = SOUNDS[name]; if (!f) { console.warn('no sound', name); return; } f(this, this.ctx.currentTime + 0.004, pos, gain);
  }

  // ---- continuous beds
  startBeds() {
    const c = this.ctx, bed = this.bed = {};
    const g = (n, v = 0) => { const x = c.createGain(); x.gain.value = v; x.connect(this.master); bed[n] = x; return x; };
    const hum = g('hum'); for (const [f, a] of [[60, .20], [120, .5], [180, .12], [240, .22], [360, .10], [480, .05], [1920, .010]]) { const o = c.createOscillator(), x = c.createGain(); o.type = f > 300 ? 'sawtooth' : 'sine'; o.frequency.value = f * 1.0021; x.gain.value = a; o.connect(x).connect(hum); o.start(); }
    const loop = (n, src, type, f, q, rate = 1) => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = src; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g(n)); s.start(); return b; };
    loop('air', this.brown, 'lowpass', 220, 0.5); loop('steam', this.white, 'highpass', 3800, 0.4); loop('water', this.brown, 'bandpass', 520, 0.8, 1.6); loop('buzz', this.crackle, 'highpass', 1500, 0.5);
    const dr = g('drone'); for (const f of [36.7, 38.9, 55.4]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rand(0.05, 0.13); lg.gain.value = 0.9; l.connect(lg).connect(o.frequency); l.start(); o.connect(dr); o.start(); }
    // tension strings: close dissonant saws that open up as something hunts you
    const te = g('tension'); this.tf = c.createBiquadFilter(); this.tf.type = 'lowpass'; this.tf.frequency.value = 300; this.tf.connect(te); for (const f of [233.1, 246.9, 261.6, 277.2, 466.2, 493.9]) { const o = c.createOscillator(), x = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rand(4, 8); lg.gain.value = f * 0.012; l.connect(lg).connect(o.frequency); l.start(); x.gain.value = 0.09; o.connect(x).connect(this.tf); o.start(); }
    this.beat = 0; this.next = 4;
  }
  /** Called every frame. fear 0..1, hunt 0..1, light 0..1 near the listener. */
  update(dt, { id, fear = 0, hunt = 0, light = 1, hp = 1, menu = false }) {
    if (!this.ctx || !this.bed) return; const t = this.ctx.currentTime, s = (n, v, k = 0.4) => this.bed[n].gain.setTargetAtTime(v, t, k);
    const L = { lobby: [.055, .30, 0, 0, .04], garage: [.022, .55, 0, .02, .12], pipes: [.016, .5, .012, 0, .14], pools: [.014, .22, 0, .22, .05], office: [.004, .42, 0, 0, .15] }[id] || [.04, .3, 0, 0, .05];
    s('hum', L[0] * light, 0.05); s('air', L[1] * 0.5); s('steam', L[2]); s('water', L[3]); s('drone', L[4] * (0.5 + fear)); s('buzz', light > 0.02 ? 0.05 : 0); s('tension', menu ? 0 : hunt * 0.34, hunt > 0.3 ? 0.25 : 1.2); this.tf.frequency.setTargetAtTime(250 + hunt * 3600, t, 0.5);
    if (menu) return;
    const need = Math.max(fear, hunt, 1 - hp * 1.6); if (need > 0.22) { this.beat -= dt; if (this.beat <= 0) { this.beat = 1.05 - need * 0.58; this.play('heart', null, 0.25 + need * 0.6); } }
    this.next -= dt; if (this.next <= 0) { this.next = rand(7, 22); const a = rand(6.28), d = rand(12, 26), p = new THREE.Vector3(this.ear.x + Math.cos(a) * d, 1, this.ear.z + Math.sin(a) * d); this.play(pick(AMBIENT[id] || AMBIENT.lobby), p, rand(0.5, 1)); }
  }
}

const AMBIENT = { lobby: ['thump', 'steps', 'buzzout', 'creak'], garage: ['drip', 'drip', 'thump', 'clang', 'steps'], pipes: ['clang', 'hiss', 'knock', 'thump'], pools: ['drip', 'drip', 'splash', 'hum'], office: ['creak', 'phone', 'steps', 'thump', 'keys'] };
const R = rand;
const SOUNDS = {
  slap: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.09, { type: 'lowpass', f: 900, f2: 180, g: 0.7 }); a.tone(o, t, 0.08, { f: R(120, 150), f2: 60, g: 0.5 }); },
  slapHard: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.08, { type: 'bandpass', f: 1700, f2: 500, q: 0.7, g: 0.7 }); a.tone(o, t, 0.06, { f: 190, f2: 80, g: 0.5 }); },
  slapWet: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.22, { type: 'bandpass', f: 1500, f2: 420, q: 0.9, g: 0.6 }); a.noise(o, t + 0.03, 0.3, { type: 'highpass', f: 3500, g: 0.10 }); },
  slapMetal: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.05, { f: 2100, g: 0.5 }); for (const f of [310, 523, 871]) a.tone(o, t, 0.28, { f: f * R(.97, 1.03), g: 0.09 }); },
  cloth: (a, t, p, g) => a.noise(a.out(p, g), t, 0.12, { f: 2400, f2: 1200, q: 0.6, g: 0.18, a: 0.03 }),
  shutter: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.025, { f: 3200, g: 0.9 }); a.noise(o, t + 0.07, 0.035, { f: 2100, g: 0.8 }); a.tone(o, t + 0.12, 0.55, { type: 'sawtooth', f: 95, f2: 140, g: 0.10 }); a.noise(o, t + 0.12, 0.6, { f: 900, q: 3, g: 0.10, a: 0.05 }); },
  flash: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.16, { type: 'highpass', f: 2500, g: 0.9 }); a.tone(o, t, 0.12, { f: 140, f2: 50, g: 0.6 }); },
  charge: (a, t, p, g) => a.tone(a.out(p, g), t, 2.0, { f: 2600, f2: 9500, g: 0.022, a: 0.3 }),
  ready: (a, t, p, g) => a.tone(a.out(p, g), t, 0.07, { type: 'square', f: 2093, g: 0.05 }),
  empty: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.02, { f: 3800, q: 2, g: 0.5 }); a.tone(o, t, 0.02, { f: 900, g: 0.15 }); },
  shot_pistol: (a, t, p, g) => shot(a, t, p, g, 1, 190), shot_smg: (a, t, p, g) => shot(a, t, p, g * 0.75, 0.7, 230), shot_revolver: (a, t, p, g) => shot(a, t, p, g * 1.1, 1.5, 140), shot_shotgun: (a, t, p, g) => shot(a, t, p, g * 1.25, 1.9, 95),
  magout: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.03, { f: 2600, g: 0.5 }); a.noise(o, t + 0.05, 0.10, { f: 1300, f2: 700, g: 0.35 }); },
  magin: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.06, { f: 1100, g: 0.4 }); a.noise(o, t + 0.07, 0.03, { f: 2400, g: 0.9 }); a.tone(o, t + 0.07, 0.05, { f: 260, g: 0.4 }); },
  rackback: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.05, { f: 1900, g: 0.6 }); a.noise(o, t + 0.03, 0.05, { f: 3000, g: 0.4 }); },
  rackfwd: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.035, { f: 2300, g: 0.95 }); a.tone(o, t, 0.05, { f: 330, g: 0.35 }); },
  pumpback: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.09, { f: 900, f2: 1500, g: 0.9 }); a.tone(o, t, 0.06, { f: 170, g: 0.4 }); },
  pumpfwd: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.08, { f: 1500, f2: 800, g: 1 }); a.tone(o, t + 0.03, 0.06, { f: 130, g: 0.5 }); },
  shellin: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.05, { f: 1500, g: 0.5 }); a.noise(o, t + 0.06, 0.025, { f: 2600, g: 0.7 }); },
  cylopen: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.03, { f: 3000, g: 0.6 }); a.tone(o, t, 0.12, { f: 780, g: 0.08 }); },
  cylspin: (a, t, p, g) => { const o = a.out(p, g); for (let i = 0; i < 7; i++) a.noise(o, t + i * (0.03 + i * 0.006), 0.015, { f: 3600, q: 3, g: 0.3 }); },
  brass: (a, t, p, g) => { const o = a.out(p, g); for (let i = 0; i < 3; i++) a.tone(o, t + 0.3 + i * R(.07, .12), 0.07, { f: R(3800, 5200), g: 0.05 / (i + 1) }); },
  swing: (a, t, p, g) => a.noise(a.out(p, g), t, 0.22, { f: 500, f2: 1700, q: 1.4, g: 0.45, a: 0.08 }),
  flesh: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.10, { type: 'lowpass', f: 1300, f2: 220, g: 1 }); a.tone(o, t, 0.12, { f: 110, f2: 45, g: 0.8 }); a.noise(o, t + 0.02, 0.16, { f: 700, q: 2, g: 0.3 }); },
  plaster: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.07, { f: 2800, f2: 900, g: 0.9 }); a.tone(o, t, 0.06, { f: 620, f2: 300, g: 0.3 }); for (let i = 0; i < 4; i++) a.noise(o, t + R(.08, .4), 0.02, { f: 4000, g: 0.2 }); },
  impact: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.07, { f: 1500, f2: 400, g: 0.7 }); },
  zap: (a, t, p, g) => { const o = a.out(p, g); for (let i = 0; i < 9; i++) a.noise(o, t + i * 0.035 + R(.01), 0.02, { type: 'highpass', f: 3000, g: 0.7 }); a.tone(o, t, 0.35, { type: 'square', f: 100, g: 0.12 }); },
  build_wood: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.06, { f: 800, g: 0.9 }); a.tone(o, t, 0.09, { f: 210, f2: 120, g: 0.6 }); }, build_metal: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.05, { f: 2400, g: 0.7 }); for (const f of [240, 412, 655, 1030]) a.tone(o, t, 0.5, { f, g: 0.10 }); },
  hit_wood: (a, t, p, g) => { const o = a.out(p, g * 1.3); a.noise(o, t, 0.12, { f: 600, f2: 200, g: 1 }); a.tone(o, t, 0.16, { f: 130, f2: 60, g: 0.9 }); a.noise(o, t + 0.03, 0.05, { f: 2600, g: 0.4 }); }, hit_metal: (a, t, p, g) => { const o = a.out(p, g * 1.3); a.noise(o, t, 0.08, { f: 1400, g: 0.9 }); for (const f of [142, 233, 391, 610]) a.tone(o, t, 0.9, { f: f * R(.98, 1.02), g: 0.18 }); },
  break_wood: (a, t, p, g) => { const o = a.out(p, g * 1.3); for (let i = 0; i < 6; i++) a.noise(o, t + i * 0.03, 0.08, { f: R(500, 2200), g: 0.7 }); a.tone(o, t, 0.2, { f: 120, f2: 40, g: 0.9 }); }, break_metal: (a, t, p, g) => { const o = a.out(p, g * 1.2); a.noise(o, t, 0.3, { f: 1800, f2: 300, g: 1 }); for (let i = 0; i < 6; i++) a.tone(o, t + i * 0.04, 0.6, { f: R(150, 900), g: 0.14 }); },
  pickup: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.08, { f: 1800, q: 0.7, g: 0.3 }); a.tone(o, t + 0.03, 0.09, { type: 'triangle', f: 520, g: 0.12 }); a.tone(o, t + 0.09, 0.12, { type: 'triangle', f: 780, g: 0.12 }); },
  weaponpick: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.05, { f: 1500, g: 0.7 }); a.noise(o, t + 0.12, 0.04, { f: 2600, g: 0.7 }); a.tone(o, t + 0.02, 0.5, { type: 'triangle', f: 196, g: 0.2 }); a.tone(o, t + 0.02, 0.6, { type: 'triangle', f: 294, g: 0.12 }); },
  drink: (a, t, p, g) => { const o = a.out(p, g); for (let i = 0; i < 3; i++) a.tone(o, t + i * 0.22, 0.12, { f: 260, f2: 420, g: 0.25 }); },
  note: (a, t, p, g) => { const o = a.out(p, g); a.noise(o, t, 0.16, { f: 3200, f2: 5000, q: 0.5, g: 0.18, a: 0.04 }); a.tone(o, t + 0.08, 0.5, { type: 'triangle', f: 440, g: 0.10 }); a.tone(o, t + 0.2, 0.7, { type: 'triangle', f: 659, g: 0.10 }); },
  ui: (a, t, p, g) => a.tone(a.out(null, g), t, 0.045, { type: 'square', f: 740, g: 0.045 }), uiok: (a, t, p, g) => { const o = a.out(null, g); a.tone(o, t, 0.05, { type: 'square', f: 740, g: 0.05 }); a.tone(o, t + 0.05, 0.08, { type: 'square', f: 1110, g: 0.05 }); }, uibad: (a, t, p, g) => a.tone(a.out(null, g), t, 0.16, { type: 'square', f: 150, g: 0.07 }),
  heart: (a, t, p, g) => { const o = a.out(null, g); a.tone(o, t, 0.13, { f: 62, f2: 38, g: 0.9 }); a.tone(o, t + 0.19, 0.12, { f: 54, f2: 34, g: 0.65 }); },
  hurt: (a, t, p, g) => { const o = a.out(null, g); a.noise(o, t, 0.2, { type: 'lowpass', f: 900, f2: 120, g: 1 }); a.tone(o, t, 0.3, { f: 90, f2: 30, g: 0.9 }); a.throat(o, t + 0.03, 0.32, { f: 190, f2: 120, breath: 0.9, g: 0.22, form: [[700, 500], [1300, 1000]] }); },
  stinger: (a, t, p, g) => { const o = a.out(null, g); for (const f of [185, 196, 208, 370, 392, 741]) a.tone(o, t, 1.6, { type: 'sawtooth', f, f2: f * 1.03, g: 0.085, a: 0.012, vib: 6, vr: 9 }); a.tone(o, t, 0.9, { f: 58, f2: 26, g: 0.95 }); a.noise(o, t, 0.5, { f: 1500, f2: 300, g: 0.4 }); },
  door: (a, t, p, g) => { const o = a.out(p, g, 3); a.tone(o, t, 0.5, { f: 70, f2: 40, g: 1 }); a.noise(o, t + 0.1, 1.5, { f: 260, f2: 620, q: 6, g: 0.4, a: 0.3 }); for (const f of [523, 659, 784]) a.tone(o, t + 0.5, 2.4, { type: 'triangle', f, g: 0.07, a: 0.5 }); },
  noclip: (a, t, p, g) => { const o = a.out(null, g); a.noise(o, t, 1.9, { f: 200, f2: 6000, q: 2, g: 0.6, a: 1.2 }); a.tone(o, t, 2, { type: 'sawtooth', f: 60, f2: 20, g: 0.3 }); },
  // places
  thump: (a, t, p, g) => { const o = a.out(p, g * 1.6, 5); a.tone(o, t, 0.5, { f: 48, f2: 28, g: 1 }); a.noise(o, t, 0.2, { type: 'lowpass', f: 160, g: 0.8 }); }, steps: (a, t, p, g) => { const n = 3 + (R(4) | 0); for (let i = 0; i < n; i++) { const o = a.out(p, g * 1.5, 4); a.noise(o, t + i * 0.52 + R(.03), 0.1, { type: 'lowpass', f: 420, g: 0.8 }); } },
  creak: (a, t, p, g) => a.tone(a.out(p, g, 3), t, R(.6, 1.2), { type: 'sawtooth', f: R(90, 160), f2: R(170, 260), g: 0.09, a: 0.1, vib: 12, vr: 23 }), drip: (a, t, p, g) => { const o = a.out(p, g, 3); a.tone(o, t, 0.09, { f: R(900, 1500), f2: 2400, g: 0.35 }); }, clang: (a, t, p, g) => { const o = a.out(p, g * 1.4, 4); for (const f of [171, 283, 455, 702]) a.tone(o, t, R(1, 2), { f: f * R(.95, 1.05), g: 0.2 }); }, knock: (a, t, p, g) => { for (let i = 0; i < 3; i++) { const o = a.out(p, g * 1.3, 4); a.tone(o, t + i * 0.4, 0.25, { f: 210, f2: 180, g: 0.6 }); a.noise(o, t + i * 0.4, 0.04, { f: 900, g: 0.5 }); } }, hiss: (a, t, p, g) => a.noise(a.out(p, g, 3), t, R(1, 2.4), { type: 'highpass', f: 3000, g: 0.35, a: 0.3 }), splash: (a, t, p, g) => { const o = a.out(p, g * 1.3, 4); a.noise(o, t, 0.6, { f: 900, f2: 300, q: 0.6, g: 0.7, a: 0.03 }); }, hum: (a, t, p, g) => { const o = a.out(p, g, 4); [392, 440, 349, 392].forEach((f, i) => a.tone(o, t + i * 0.7, 0.8, { f, g: 0.10, a: 0.15, vib: 4 })); }, phone: (a, t, p, g) => { const o = a.out(p, g, 3); for (const s of [0, 0.6]) for (let i = 0; i < 10; i++) a.tone(o, t + s + i * 0.04, 0.04, { type: 'square', f: i % 2 ? 1320 : 1050, g: 0.10 }); }, keys: (a, t, p, g) => { const o = a.out(p, g, 3); for (let i = 0; i < 14; i++) a.noise(o, t + i * R(.09, .16), 0.02, { f: 2800, g: 0.35 }); }, buzzout: (a, t, p, g) => { const o = a.out(p, g, 3); for (let i = 0; i < 8; i++) a.noise(o, t + R(.7), 0.03, { type: 'highpass', f: 2500, g: 0.3 }); },
  blackout: (a, t, p, g) => { const o = a.out(null, g); a.tone(o, t, 1.6, { type: 'sawtooth', f: 120, f2: 18, g: 0.22 }); a.noise(o, t, 0.08, { f: 1400, g: 0.8 }); a.tone(o, t + 0.1, 1.2, { f: 45, f2: 25, g: 0.8 }); }, poweron: (a, t, p, g) => { const o = a.out(null, g); a.noise(o, t, 0.05, { f: 2000, g: 0.5 }); a.tone(o, t, 0.8, { type: 'sawtooth', f: 60, f2: 120, g: 0.10 }); },
  // creatures
  longman_see: (a, t, p, g) => a.throat(a.out(p, g, 3), t, 1.5, { f: 58, f2: 46, rough: 11, breath: 0.9, g: 0.5, form: [[300, 420], [800, 700]], a: 0.4 }), longman_hunt: (a, t, p, g) => a.throat(a.out(p, g * 1.4, 5), t, 1.7, { f: 420, f2: 150, rough: 47, breath: 0.7, g: 1, form: [[900, 500], [1700, 1100], [3100, 2400]], a: 0.03 }), longman_idle: (a, t, p, g) => { const o = a.out(p, g, 2); for (let i = 0; i < 7; i++) a.noise(o, t + i * R(.05, .11), 0.02, { f: R(600, 1100), q: 5, g: 0.6 }); }, longman_step: (a, t, p, g) => { const o = a.out(p, g, 2.4); a.noise(o, t, 0.1, { type: 'lowpass', f: 500, g: 0.9 }); a.noise(o, t + 0.04, 0.05, { f: 2300, g: 0.15 }); },
  crawler_see: (a, t, p, g) => a.throat(a.out(p, g, 3), t, 0.7, { f: 170, f2: 300, rough: 60, breath: 1, g: 0.6, form: [[1200, 1900], [2600, 3300]], a: 0.05 }), crawler_hunt: (a, t, p, g) => { const o = a.out(p, g * 1.3, 4); a.throat(o, t, 1.0, { f: 260, f2: 520, rough: 83, breath: 1.2, g: 0.9, form: [[1400, 2300], [2800, 3600]], a: 0.02 }); }, crawler_idle: (a, t, p, g) => { const o = a.out(p, g, 2.2); for (let i = 0; i < 5; i++) a.noise(o, t + i * 0.075, 0.018, { f: 2600 + i * 130, q: 9, g: 1 }); a.noise(o, t + 0.5, 0.6, { f: 700, f2: 1400, q: 2, g: 0.25, a: 0.25 }); }, crawler_step: (a, t, p, g) => { const o = a.out(p, g, 2); a.noise(o, t, 0.05, { type: 'lowpass', f: 1400, g: 0.7 }); a.noise(o, t + 0.02, 0.03, { f: 3800, g: 0.14 }); },
  still_step: (a, t, p, g) => { const o = a.out(p, g, 2.2); a.noise(o, t, 0.12, { f: 1100, f2: 700, q: 4, g: 0.7 }); a.tone(o, t, 0.05, { f: 480, g: 0.25 }); }, still_see: (a, t, p, g) => { const o = a.out(p, g, 3); a.tone(o, t, 0.9, { type: 'sawtooth', f: 310, f2: 270, g: 0.10, vib: 22, vr: 41 }); }, still_hunt: (a, t, p, g) => SOUNDS.stinger(a, t, null, g * 0.5), still_idle: (a, t, p, g) => SOUNDS.still_step(a, t, p, g * 0.6),
  grin_see: (a, t, p, g) => { const o = a.out(p, g, 3); for (let i = 0; i < 6; i++) a.throat(o, t + i * 0.17, 0.13, { f: 130 - i * 6, f2: 100, rough: 19, breath: 1.5, g: 0.35, form: [[700, 600], [1900, 1700]], a: 0.02 }); }, grin_hunt: (a, t, p, g) => { const o = a.out(p, g * 1.2, 4); a.noise(o, t, 1.4, { f: 400, f2: 3200, q: 3, g: 0.8, a: 0.8 }); SOUNDS.grin_see(a, t, p, g); }, grin_idle: (a, t, p, g) => a.noise(a.out(p, g, 2.4), t, 1.5, { f: 2400, f2: 1400, q: 3, g: 0.25, a: 0.5 }), grin_step: () => {}, grin_die: (a, t, p, g) => a.noise(a.out(p, g, 4), t, 0.8, { f: 3800, f2: 300, q: 1.5, g: 0.8 }),
  hollow_see: (a, t, p, g) => { const o = a.out(p, g, 2); a.throat(o, t, 0.5, { f: 118, f2: 98, rough: 4, breath: 0.2, g: 0.28, form: [[600, 420], [1100, 900]], a: 0.08 }); a.throat(o, t + 0.6, 0.4, { f: 108, f2: 122, rough: 4, breath: 0.2, g: 0.24, form: [[420, 700], [900, 1200]], a: 0.08 }); }, hollow_hunt: (a, t, p, g) => { const o = a.out(p, g * 1.4, 5); a.noise(o, t, 0.35, { f: 900, f2: 260, q: 1, g: 1 }); a.throat(o, t + 0.1, 1.5, { f: 230, f2: 380, rough: 71, breath: 1, g: 1, form: [[800, 1300], [1500, 2400], [2900, 3600]], a: 0.05 }); }, hollow_idle: (a, t, p, g) => SOUNDS.hollow_see(a, t, p, g * 0.6), hollow_step: (a, t, p, g) => SOUNDS.slap(a, t, p, g),
  mon_attack: (a, t, p, g) => a.throat(a.out(p, g * 1.3, 4), t, 0.55, { f: 200, f2: 90, rough: 55, breath: 1, g: 1, form: [[900, 500], [1800, 1100]], a: 0.01 }), mon_pain: (a, t, p, g) => a.throat(a.out(p, g, 3), t, 0.4, { f: 330, f2: 180, rough: 38, breath: 0.8, g: 0.7, form: [[1000, 600], [2000, 1500]], a: 0.01 }), mon_die: (a, t, p, g) => a.throat(a.out(p, g * 1.2, 4), t, 1.8, { f: 260, f2: 38, rough: 24, breath: 1, g: 0.9, form: [[1000, 260], [2100, 600]], a: 0.02 }),
};
function shot(a, t, p, g, size, low) {
  const o = a.out(p, g * 1.5, 6); a.noise(o, t, 0.05 * size, { type: 'highpass', f: 1200, g: 1, a: 0.0006 }); a.noise(o, t, 0.17 * size, { type: 'lowpass', f: 3800, f2: 260, g: 1.1, a: 0.0008 }); a.tone(o, t, 0.14 * size, { f: low, f2: 34, g: 1.1, a: 0.001 }); a.noise(o, t + 0.05, 0.6 * size, { type: 'lowpass', f: 900, f2: 120, g: 0.25, a: 0.02 });
}
export const audio = new Audio();
