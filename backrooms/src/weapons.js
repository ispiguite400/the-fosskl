import { THREE, v3, clamp, damp, rand, rayCapsule } from './util.js';
import { G } from './g.js';
import { net } from './net.js';
import { fx } from './fx.js';
import { audio } from './audio.js';
import { WEAPONS } from './data.js';
import { makeGear } from './assets.js';

/** A weapon as a mechanical object. Nothing here reloads itself: each step is a separate action by a hand or a button press. */
export function freshState(type) {
  const d = WEAPONS[type]; if (d.kind === 'melee') return { type, charge: d.charge || 0 };
  if (type === 'revolver') return { type, cyl: [1, 1, 1, 1, 1, 1], at: 0, open: 0 }; if (type === 'shotgun') return { type, tube: 4, ch: 0, back: 0 };
  return { type, mag: Math.ceil(d.cap * 0.7), ch: 0, lock: 0, back: 0 };
}

export class Weapon {
  constructor(st) {
    this.st = st; this.type = st.type; this.def = WEAPONS[st.type]; this.gear = makeGear(this.def.node); this.root = this.gear.root; this.parts = this.gear.parts; this.cool = 0; this.anim = null; this.kick = 0; this.slide = 0; this.openV = st.open ? 1 : 0; this.spin = 0; this.spinV = 0; this.hold = null; this.swing = 0; this.magY = 0; this.sync(1);
  }
  get gun() { return this.def.kind === 'gun'; }
  /** Rounds ready / in the weapon, for the display. */
  count() { const s = this.st; if (s.cyl) return s.cyl.filter(c => c === 1).length; if (this.type === 'shotgun') return s.tube + (s.ch === 1 ? 1 : 0); return Math.max(0, s.mag) + s.ch; }
  muzzle(out = v3()) { return out.set(...this.def.muzzle).applyMatrix4(this.root.matrixWorld); }
  dir(out = v3()) { return out.set(0, 0, -1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())); }
  snd(n, g = 1) { audio.play(n, this.root.getWorldPosition(v3()), g); }

  // ---- mechanical steps
  fire() {
    const s = this.st; if (this.cool > 0) return null; if (s.open || s.back || this.hold) return null;
    if (s.cyl) { this.cool = this.def.rate; s.at = (s.at + 1) % 6; this.spinV = 0; this.spin += Math.PI / 3; if (s.cyl[s.at] === 1) { s.cyl[s.at] = 2; return this.bang(); } return this.dry(); }
    if (this.type === 'shotgun') { if (s.ch === 1) { s.ch = 2; return this.bang(); } return this.dry(); }
    if (s.lock || s.ch !== 1) return this.dry(); s.ch = 0; if (s.mag > 0) { s.mag--; s.ch = 1; } else if (this.type === 'pistol') s.lock = 1; this.slide = 1; return this.bang();
  }
  bang() { this.cool = this.def.rate; this.kick = Math.min(1.6, this.kick + 1); return 'shot'; }
  dry() { this.cool = 0.18; this.snd('empty'); return 'dry'; }
  ejectMag() { const s = this.st; if (s.mag === undefined || s.mag < 0) return -1; const n = s.mag; s.mag = -1; this.snd('magout'); return n; }
  insertMag(n) { const s = this.st; if (s.mag >= 0) return false; s.mag = n; this.magY = 0.04; this.snd('magin'); return true; }
  /** Pull the slide, bolt or pump back. Returns what came out of the chamber: 0 nothing, 1 a live round, 2 an empty case. */
  back() { const s = this.st; if (s.back) return 0; s.back = 1; s.lock = 0; const c = s.ch; s.ch = 0; this.snd(this.type === 'shotgun' ? 'pumpback' : 'rackback'); return c; }
  forward() { const s = this.st; if (!s.back) return; s.back = 0; if (s.tube > 0) { s.tube--; s.ch = 1; } else if (s.mag > 0) { s.mag--; s.ch = 1; } this.snd(this.type === 'shotgun' ? 'pumpfwd' : 'rackfwd'); }
  shell() { const s = this.st; if (s.tube === undefined || s.tube >= this.def.cap - 1 + (s.ch ? 0 : 1)) return false; s.tube++; this.snd('shellin'); return true; }
  open() { const s = this.st; if (!s.cyl || s.open) return; s.open = 1; this.snd('cylopen'); }
  close() { const s = this.st; if (!s.open) return; s.open = 0; this.spinV = 22; this.snd('cylopen'); this.snd('cylspin', 0.8); }
  dump() { const s = this.st; let n = 0; s.cyl = s.cyl.map(c => { if (c === 2) { n++; return 0; } return c; }); if (n) this.snd('brass'); return n; }
  round() { const s = this.st, i = s.cyl.indexOf(0); if (i < 0) return false; s.cyl[i] = 1; this.snd('shellin'); return true; }

  /** What a controller or keyboard player's next reload press will do. */
  next(ammo) {
    const s = this.st, r = ammo[this.def.ammo] || 0, c = this.def.cap; if (!this.gun) return null;
    if (s.cyl) { const live = s.cyl.filter(x => x === 1).length, spent = s.cyl.some(x => x === 2); if (!s.open) return live < 6 && (r > 0 || spent) ? ['OPEN CYLINDER', 'open', 0.34] : null; if (spent) return ['TIP OUT BRASS', 'dump', 0.42]; if (live < 6 && r > 0) return ['LOAD ROUND', 'round', 0.32]; return ['CLOSE CYLINDER', 'close', 0.30]; }
    if (this.type === 'shotgun') { if (s.ch === 2 || (!s.ch && s.tube > 0)) return ['PUMP', 'pump', 0.40]; if (s.tube < c - 1 && r > 0) return ['LOAD SHELL', 'shell', 0.42]; return null; }
    if (s.mag < 0) return r > 0 ? ['INSERT MAGAZINE', 'magin', 0.52] : null; if ((!s.ch || s.lock) && s.mag > 0) return ['RACK ' + (this.type === 'pistol' ? 'SLIDE' : 'BOLT'), 'rack', 0.36]; if (s.mag < c && r > 0) return ['EJECT MAGAZINE', 'magout', 0.34]; return null;
  }
  /** Runs that step for flat-screen play, with its hand movement. */
  step(ammo) {
    if (this.anim || !this.gun) return false; const n = this.next(ammo); if (!n) return false; const k = this.def.ammo, [, id, dur] = n; let mid = null, end = null;
    if (id === 'magout') mid = () => { const m = this.ejectMag(); if (m > 0) ammo[k] += m; this.dropPart('mag'); }; if (id === 'magin') mid = () => { const m = Math.min(this.def.cap, ammo[k]); if (m > 0 && this.insertMag(m)) ammo[k] -= m; };
    if (id === 'rack' || id === 'pump') { mid = () => { const c = this.back(); if (c === 1) ammo[k]++; if (c === 2) this.casing(); }; end = () => this.forward(); }
    if (id === 'open') mid = () => this.open(); if (id === 'close') mid = () => this.close(); if (id === 'dump') mid = () => { const n2 = this.dump(); for (let i = 0; i < n2; i++) this.casing(); }; if (id === 'round') mid = () => { if (ammo[k] > 0 && this.round()) ammo[k]--; }; if (id === 'shell') mid = () => { if (ammo[k] > 0 && this.shell()) ammo[k]--; };
    this.anim = { id, t: 0, dur, mid, end }; return true;
  }
  casing() { const p = this.root.localToWorld(v3(0.02, 0.05, -0.04)), q = this.root.getWorldQuaternion(new THREE.Quaternion()), v = v3(rand(0.9, 1.5), rand(1.2, 1.9), rand(-0.2, 0.3)).applyQuaternion(q); fx.drop(this.type === 'shotgun' ? 'shell' : 'round', p, q, v, 4, null, G.xr ? 1 : 0.5); if (Math.random() < 0.7) this.snd('brass', 0.6); }
  dropPart(n) { const p = this.parts[n]; if (!p) return; const w = p.getWorldPosition(v3()), q = p.getWorldQuaternion(new THREE.Quaternion()); fx.drop(this.def.node, w, q, v3(0, -0.4, 0), 6, n, G.xr ? 1 : 0.6); }

  sync(dt) {
    const s = this.st, P = this.parts, rest = n => P[n].userData.rest;
    const sl = this.hold === 'slide' ? this.slide : s.back || s.lock ? 1 : 0; if (this.hold !== 'slide') this.slide = damp(this.slide, sl, s.back || s.lock ? 60 : 30, dt);
    if (P.slide) P.slide.position.z = rest('slide').z + this.slide * 0.040; if (P.bolt) P.bolt.position.z = rest('bolt').z + this.slide * 0.075; if (P.pump) P.pump.position.z = rest('pump').z + this.slide * 0.105;
    this.magY = damp(this.magY, 0, 25, dt); if (P.mag) { P.mag.visible = s.mag >= 0; P.mag.position.y = rest('mag').y - this.magY; }
    if (P.cylinder) { this.openV = damp(this.openV, s.open ? 1 : 0, 18, dt); this.spin += this.spinV * dt; this.spinV *= Math.exp(-3 * dt); const r = rest('cylinder'), a = this.openV * 1.35; P.cylinder.position.set(r.x - Math.sin(a) * 0.040, r.y - (1 - Math.cos(a)) * 0.030, r.z); P.cylinder.rotation.set(0, 0, this.spin); }
  }
  update(dt) {
    this.cool -= dt; this.kick = damp(this.kick, 0, 11, dt); if (this.anim) { const a = this.anim; a.t += dt / a.dur; if (a.t >= 0.5 && a.mid) { a.mid(); a.mid = null; } if (a.t >= 1) { a.end?.(); this.anim = null; } } this.sync(dt);
  }
  light(c) { this.gear.probe.copy(c); this.gear.mats.forEach(m => { m.envMapIntensity = 0.12 + c.g * 0.9; }); }
}

// ---------------------------------------------------------------- hitting things
const up = v3();
/** Body volumes for hit tests: a list of capsules, the first being the head. */
export function hitShape(m) {
  const { x, y, z } = m.pos, f = v3(Math.sin(m.yaw), 0, Math.cos(m.yaw)); if (m.type === 'crawler') return [{ a: v3(x + f.x * 0.5, y + 0.78, z + f.z * 0.5), b: v3(x + f.x * 0.55, y + 0.85, z + f.z * 0.55), r: 0.19, head: 1 }, { a: v3(x - f.x * 0.45, y + 0.55, z - f.z * 0.45), b: v3(x + f.x * 0.35, y + 0.62, z + f.z * 0.35), r: 0.27 }];
  const H = m.def.height; if (m.type === 'hollow' && m.disguised) return [{ a: v3(x, y + 0.92, z), b: v3(x, y + 1.02, z), r: 0.17, head: 1 }, { a: v3(x, y + 0.3, z), b: v3(x, y + 0.7, z), r: 0.24 }];
  return [{ a: v3(x + f.x * 0.1, y + H - 0.28, z + f.z * 0.1), b: v3(x + f.x * 0.1, y + H - 0.12, z + f.z * 0.1), r: 0.17, head: 1 }, { a: v3(x, y + 0.3, z), b: v3(x, y + H - 0.55, z), r: 0.24 }];
}
export function rayMonsters(o, d, max) { let best = null; for (const m of G.monsters.values()) { if (m.dead || m.gone) continue; for (const c of hitShape(m)) { const t = rayCapsule(o, d, c.a, c.b, c.r, max); if (t >= 0 && (!best || t < best.t)) best = { t, m, head: !!c.head }; } } return best; }

export function shoot(o, d, def, muzzle) {
  const hits = new Map(), n = def.pellets || 1; up.set(0, 1, 0); const r = v3().crossVectors(d, up).normalize(), u = v3().crossVectors(r, d);
  for (let i = 0; i < n; i++) {
    const a = rand(6.28), k = Math.sqrt(Math.random()) * def.spread, dir = v3().copy(d).addScaledVector(r, Math.cos(a) * k).addScaledVector(u, Math.sin(a) * k).normalize(), w = G.level.ray(o, dir, 60), h = rayMonsters(o, dir, w.t), end = v3().copy(o).addScaledVector(dir, h ? h.t : w.t); if (i < 4) fx.tracer(muzzle, end);
    if (h && h.m.type !== 'grin') { const e = hits.get(h.m.id) || { dmg: 0, p: end, m: h.m }; e.dmg += def.dmg * (h.head ? 2 : 1); hits.set(h.m.id, e); bleed(h.m, end, 5); }
    else if (w.hit) { fx.mark(end, w.n); fx.spark(end, 4, w.kind === 'metal' ? [1, 0.8, 0.4] : [0.5, 0.45, 0.35], 1.8); if (i === 0) audio.play('impact', end, 0.7); if (w.kind === 'block') net.ask('blockhit', { x: w.ref.x, y: w.ref.y, z: w.ref.z, d: def.dmg * 0.4 }); }
  }
  for (const [id, e] of hits) { net.ask('hit', { id, dmg: Math.round(e.dmg), stun: 0 }); audio.play(e.m.type === 'still' ? 'plaster' : 'flesh', e.p, 0.9); } net.ask('noise', { x: o.x, z: o.z, r: def.loud });
  return hits.size;
}
export function bleed(m, p, n) { fx.spark(p, n, m.type === 'still' ? [0.8, 0.75, 0.6] : m.type === 'grin' ? [0.1, 0.1, 0.12] : [0.45, 0.02, 0.02], 1.9, 7, 0.6); }

/** A blow that landed on a monster or a block. power scales with swing speed in VR. */
export function strike(w, m, p, power = 1) {
  const d = w.def; if (m.type === 'grin') { audio.play('swing', p, 0.6); return; } let stun = d.stun, dmg = d.dmg * power; if (w.type === 'baton') { if (w.st.charge > 0) { w.st.charge--; audio.play('zap', p); fx.spark(p, 16, [0.5, 0.7, 1], 3, 3, 0.35); fx.shot(p, up.set(0, 1, 0), 0.4); } else { stun = 0.3; } }
  bleed(m, p, 9); audio.play(m.type === 'still' ? 'plaster' : 'flesh', p); net.ask('hit', { id: m.id, dmg: Math.round(dmg), stun });
}
export function strikeBlock(w, b, p, power = 1) { audio.play('hit_' + b.mat, p); fx.spark(p, 8, b.mat === 'metal' ? [1, 0.8, 0.4] : [0.5, 0.35, 0.2], 2.2); net.ask('blockhit', { x: b.x, y: b.y, z: b.z, d: Math.round(26 * (w ? w.def.breaker : 0.5) * power) }); }
