/*
 * Sound, all synthesised with Web Audio: the player's engine, gunshots,
 * punches, crashes, sirens, explosions, UI blips, and the car radio.
 *
 * The radio has three stations, each a small generative sequencer writing
 * original music in its own style, with DJs who talk between songs through
 * the voice system (Microsoft TTS):
 *   SALT 98.1  - warm synth-pop at sunset tempo
 *   TUMBA 104  - island percussion and bass
 *   KZEL TALK  - talk radio: Big Rudy, call-ins and adverts for things that do not exist
 */
import { R } from './util.js';

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
export const STATIONS = [
  { id: 'salt', name: 'SALT 98.1', tag: 'sunset synth-pop', dj: 'dj', bpm: 104, scale: 'major', root: 45, style: 'synth' },
  { id: 'tumba', name: 'TUMBA 104', tag: 'island rhythm', dj: 'dj', bpm: 96, scale: 'dorian', root: 43, style: 'tumba' },
  { id: 'talk', name: 'KZEL TALK', tag: 'talk radio', dj: 'djtalk', bpm: 0, style: 'talk' }
];
const DJ = {
  salt: [
    'Salt ninety eight point one. The sun is going down over Playa Larga and so is my blood pressure.',
    'That was a brand new one from a band that formed last Tuesday. They are already breaking up. Enjoy it while it lasts.',
    'If you are stuck on the Puente Azul right now, roll the windows down. This next one is for you.',
    'Traffic report: everyone on Isla Mareva is driving like they just robbed a bank. So, normal.',
    'Salt ninety eight one. Music for people who leave the house at night and regret it in the morning.'
  ],
  tumba: [
    'Tumba one oh four. Turn it up, the bass is the only thing on this island that pays on time.',
    'This one goes out to the fishermen at Pier Two. Your boats smell, but we love you.',
    'Tumba one oh four, live from a closet behind the fish market in Old Town.',
    'If your speakers are not rattling, you are listening wrong. Fix it. I will wait.'
  ],
  talk: [
    'You are on KZEL Talk with Big Rudy. Caller, go ahead. Caller? They hung up. Coward.',
    'Today on the show: why does every car on this island have its radio on full volume and no working brakes?',
    'This hour is brought to you by Coral Teeth. Our dentists are licensed in at least one country.',
    'A listener writes: Rudy, my neighbor parks on my lawn. Friend, on Isla Mareva, that is called a driveway.',
    'Breaking news: the mayor says crime is down. The mayor said this from inside a moving car with the doors locked.',
    'Feeling stressed? Try Tranquila, the energy drink with no energy in it. Just water. And a picture of a beach.',
    'The weather today: hot. Tomorrow: hot, with a chance of more hot. Back to you, me.',
    'Caller from Alto Hills says the observatory found a new star. Folks, that is a police helicopter. Lock your doors.'
  ]
};

export class Audio {
  constructor() {
    this.ctx = null; this.master = null; this.sfx = null; this.music = null;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.55 };
    this.station = -1; this.radioOn = false;
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.vol.master; this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
    // a short noise buffer used by drums, shots, crashes
    const len = ctx.sampleRate * 1.5, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    // the engine: two detuned saws through a low-pass, pitch follows the revs
    this.eng = ctx.createGain(); this.eng.gain.value = 0; this.eng.connect(this.sfx);
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 600; this.engF.connect(this.eng);
    this.engO = [ctx.createOscillator(), ctx.createOscillator()];
    this.engO[0].type = 'sawtooth'; this.engO[1].type = 'square';
    for (const o of this.engO) { o.frequency.value = 40; o.connect(this.engF); o.start(); }
    // tyre screech: band-passed noise
    this.skid = ctx.createGain(); this.skid.gain.value = 0; this.skid.connect(this.sfx);
    const sk = ctx.createBufferSource(); sk.buffer = this.noiseBuf; sk.loop = true;
    const skf = ctx.createBiquadFilter(); skf.type = 'bandpass'; skf.frequency.value = 1800; skf.Q.value = 6;
    sk.connect(skf); skf.connect(this.skid); sk.start();
    // siren
    this.sir = ctx.createGain(); this.sir.gain.value = 0; this.sir.connect(this.sfx);
    this.sirO = ctx.createOscillator(); this.sirO.type = 'triangle'; this.sirO.connect(this.sir); this.sirO.start();
    this.nextNote = 0; this.step = 0; this.bar = 0;
    this.scheduler = setInterval(() => this.schedule(), 60);
  }
  setVolume(k, v) { this.vol[k] = v; if (!this.ctx) return; ({ master: this.master, sfx: this.sfx, music: this.music })[k].gain.value = k === 'music' ? (this.radioOn ? v : 0) : v; }
  // a burst of filtered noise with an envelope
  noise(dur, freq, q, gain, type = 'lowpass', dest) {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, type = 'sine', gain = 0.2, slide = 0, dest, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  // distance falloff from the listener
  att(pos) { if (!pos || !this.listener) return 1; const d = Math.hypot(pos.x - this.listener.x, pos.z - this.listener.z); return 1 / (1 + d * d / 900); }
  shot(kind, pos) { const a = this.att(pos); this.noise(kind === 'smg' ? 0.12 : 0.22, kind === 'smg' ? 2600 : 1800, 0.7, 0.9 * a); this.tone(kind === 'smg' ? 160 : 110, 0.12, 'square', 0.25 * a, 0.4); }
  punch() { this.noise(0.09, 500, 1, 0.6); this.tone(90, 0.1, 'sine', 0.4, 0.5); }
  crash(k, pos) { const a = this.att(pos) * k; this.noise(0.5, 700, 0.8, 0.9 * a); this.noise(0.25, 3000, 2, 0.4 * a, 'highpass'); }
  boom(pos) { const a = this.att(pos); this.noise(1.4, 300, 0.5, 1.2 * a); this.tone(55, 1.2, 'sine', 0.8 * a, 0.4); }
  blip(f = 880) { this.tone(f, 0.08, 'square', 0.06); }
  cash() { this.tone(1320, 0.08, 'square', 0.07); this.tone(1760, 0.14, 'square', 0.07, 0, null, 0.08); }
  horn() { this.tone(392, 0.35, 'sawtooth', 0.12); this.tone(494, 0.35, 'sawtooth', 0.1); }
  swoosh() { this.noise(0.9, 900, 0.6, 0.35, 'bandpass'); }
  // per frame: engine revs, skid, siren loudness
  update(car, skid, siren, listener) {
    if (!this.ctx) return;
    skid = Number.isFinite(skid) ? skid : 0; siren = Number.isFinite(siren) ? siren : 0;   // Web Audio throws on NaN
    this.listener = listener;
    const t = this.ctx.currentTime;
    if (car) {
      const sp = Math.abs(car.speed), gear = Math.min(5, Math.floor(sp / 11)), rev = (sp - gear * 11) / 11;
      const f = 38 + gear * 6 + rev * 55 + (car.throttle || 0) * 10;
      this.engO[0].frequency.setTargetAtTime(f, t, 0.05); this.engO[1].frequency.setTargetAtTime(f * 0.501, t, 0.05);
      this.engF.frequency.setTargetAtTime(400 + rev * 900 + gear * 120, t, 0.05);
      this.eng.gain.setTargetAtTime(0.09 + (car.throttle || 0) * 0.05, t, 0.1);
    } else this.eng.gain.setTargetAtTime(0, t, 0.15);
    this.skid.gain.setTargetAtTime(Math.min(0.25, skid * 0.03), t, 0.06);
    this.sir.gain.setTargetAtTime(siren * 0.05, t, 0.2);
    if (siren > 0) this.sirO.frequency.setValueAtTime(700 + Math.sin(t * 2.4) * 260, t);
  }

  /* ------------------------------------------------------------ the radio */
  setRadio(on, idx) {
    if (!this.ctx) return;
    this.radioOn = on;
    if (idx !== undefined) { this.station = idx; this.step = 0; this.bar = 0; this.makeSong(); }
    this.music.gain.setTargetAtTime(on ? this.vol.music : 0, this.ctx.currentTime, 0.3);
    this.nextNote = this.ctx.currentTime + 0.1;
  }
  makeSong() {
    const st = STATIONS[this.station];
    if (!st || st.style === 'talk') return;
    const sc = SCALES[st.scale];
    // a four-chord progression on scale degrees, a bass pattern, a melody motif: new every song
    const prog = R.pick([[0, 5, 3, 4], [0, 3, 4, 3], [5, 3, 0, 4], [0, 4, 5, 3], [1, 4, 0, 0]]);
    const motif = Array.from({ length: 8 }, () => (R() < 0.3 ? null : R.int(0, 7)));
    this.song = { st, sc, prog, motif, root: st.root + R.int(-2, 2), bars: 24, bpm: st.bpm + R.int(-6, 6) };
  }
  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  deg(d, oct = 0) { const s = this.song.sc, o = Math.floor(d / 7); return this.song.root + s[((d % 7) + 7) % 7] + 12 * (o + oct); }
  schedule() {
    if (!this.ctx || !this.radioOn || this.station < 0) return;
    const st = STATIONS[this.station];
    if (st.style === 'talk') { this.talkTick(); return; }
    if (this.pauseTill) return;                       // the DJ is talking
    if (!this.song) this.makeSong();
    const spb = 60 / this.song.bpm / 4;            // sixteenth notes
    while (this.nextNote < this.ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextNote - this.ctx.currentTime);
      this.nextNote += spb; this.step++;
      if (this.step % 16 === 0) {
        this.bar++;
        if (this.bar >= this.song.bars) { this.bar = 0; this.betweenSongs(); return; }
      }
    }
  }
  playStep(s, when) {
    const S = this.song, st = S.st, b = s % 16, chord = S.prog[Math.floor(this.bar / 2) % 4], M = this.music;
    const kick = (w) => this.tone(110, 0.25, 'sine', 0.5, 0.3, M, w);
    const hat = (w, g = 0.08) => this.noiseAt(0.04, 8000, g, w, 'highpass');
    const snare = (w) => this.noiseAt(0.18, 1800, 0.25, w, 'bandpass');
    if (st.style === 'synth') {
      if (b % 4 === 0) kick(when);
      if (b === 4 || b === 12) snare(when);
      if (b % 2 === 1) hat(when);
      if (b % 2 === 0) this.tone(this.midi(this.deg(chord, -1)), 0.2, 'sawtooth', 0.12, 0, M, when);          // octave bass
      if (b === 0) for (const k of [0, 2, 4]) this.tone(this.midi(this.deg(chord + k, 1)), 1.6, 'triangle', 0.05, 0, M, when);   // pad
      const m = S.motif[b % 8];
      if (m !== null && this.bar % 4 >= 2 && b % 2 === 0) this.tone(this.midi(this.deg(chord + m, 2)), 0.18, 'square', 0.04, 0, M, when);
    } else {
      // tumba: syncopated kick, rim clicks, a bass that bounces, marimba-ish plucks
      if (b === 0 || b === 7 || b === 10) kick(when);
      if (b === 3 || b === 11) snare(when);
      if (b % 2 === 0 || b === 5) hat(when, 0.05);
      if ([0, 3, 6, 10, 12].includes(b)) this.tone(this.midi(this.deg(chord + (b === 10 ? 4 : 0), -1)), 0.22, 'sine', 0.3, 0, M, when);
      const m = S.motif[(b + this.bar) % 8];
      if (m !== null && b % 3 === 0) this.tone(this.midi(this.deg(chord + m, 1)), 0.25, 'sine', 0.08, 0, M, when);
    }
  }
  noiseAt(dur, freq, gain, when, type) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + when;
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // between songs the DJ talks (if a voice hook is set), then a new song starts
  betweenSongs() {
    const st = STATIONS[this.station];
    this.song = null;
    const resume = () => { if (STATIONS[this.station] === st) { this.makeSong(); this.nextNote = this.ctx.currentTime + 0.2; } };
    if (this.speak) { this.pauseTill = Infinity; this.speak(st.dj, R.pick(DJ[st.id])).then(() => { this.pauseTill = 0; resume(); }); }
    else setTimeout(resume, 1500);
  }
  talkTick() {
    if (this.talking || !this.speak) return;
    this.talking = true;
    this.speak('djtalk', R.pick(DJ.talk)).then(() => setTimeout(() => { this.talking = false; }, 2500));
  }
}
