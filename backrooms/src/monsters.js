import { THREE, v3, clamp, damp, rand, pick, angleDiff, r2 } from './util.js';
import { G } from './g.js';
import { net } from './net.js';
import { fx } from './fx.js';
import { audio } from './audio.js';
import { MONSTERS, DEFAULT_LOOK } from './data.js';
import { makeMonster } from './assets.js';
import { lightFrom } from './look.js';
import { Avatar, KnuckleWalk } from './avatar.js';

/**
 * The host thinks for every creature; everyone else is told where they are and what they are doing.
 *   Long Man  watches from far away; staring, crowding or a distant flash sets it off. A close flash stops it.
 *   Crawler   blind. Hunts sound: hand slaps, gunshots, the shutter.
 *   Still     only moves while nobody is looking. The flash blinds you, which counts as not looking.
 *   Grin      lives in the dark, drawn to torches, banished by a flash. Bullets do nothing.
 *   Hollow    pretends to be one of you until it is close, photographed or hurt.
 */
export const STATES = ['idle', 'wander', 'watch', 'hunt', 'attack', 'stun', 'flee', 'search', 'freeze', 'breach', 'reveal', 'dead', 'gone'];
const HUNTING = new Set(['hunt', 'attack', 'breach', 'reveal']);

export class Monster {
  constructor(id, type, pos, look) {
    this.id = id; this.type = type; this.def = MONSTERS[type]; this.pos = pos.clone(); this.yaw = rand(6.28); this.state = 'idle'; this.hp = this.def.hp; this.t = 0; this.net = { x: pos.x, z: pos.z, yaw: this.yaw }; this.speed = 0; this.stepD = 0; this.voice = rand(4, 10); this.pose = 0; this.duck = 1;
    this.view = makeMonster(type); this.root = this.view.root; G.scene.add(this.root); this.clip = null; this.disguised = type === 'hollow'; this.look = look || DEFAULT_LOOK;
    if (type === 'hollow') { this.mask = new Avatar(this.look, null); this.kw = new KnuckleWalk(); G.scene.add(this.mask.root); for (const m of this.view.mats) if (m.userData.name === 'suit') m.color.copy(this.mask.body.mats.find(x => x.userData.name === 'suit').color); this.showMask(true); }
    this.ai = { path: null, pt: 0, goal: null, target: null, seen: 0, last: null, stare: 0, cd: 0, think: rand(0.2), wait: rand(2), mem: 0, heard: null };
    this.play(type === 'still' ? 'pose0' : 'idle');
  }
  get dead() { return this.state === 'dead'; } get gone() { return this.state === 'gone'; } get hunting() { return HUNTING.has(this.state); }
  showMask(v) { this.masked = v; this.root.visible = !v; if (this.mask) this.mask.root.visible = v; }
  /** In a photograph the disguise does not hold. */
  trueForm(on) { if (this.mask && this.disguised) { this.root.visible = on; this.mask.root.visible = !on; if (on) { this.placeRoot(); this.view.mixer.update(0.01); } } }
  get chest() { return v3(this.pos.x, this.pos.y + (this.type === 'crawler' ? 0.6 : this.disguised ? 0.65 : this.def.height * 0.62), this.pos.z); }
  get top() { return v3(this.pos.x, this.pos.y + (this.type === 'crawler' ? 0.85 : this.disguised ? 0.98 : this.def.height * 0.92), this.pos.z); }

  play(n, fade = 0.18, rate = 1) { const a = this.view.acts[n]; if (!a) return; a.timeScale = rate; if (this.clip === n && a.loop !== THREE.LoopOnce) return; if (this.clip === n && a.isRunning()) return; const o = this.view.acts[this.clip]; a.reset().setEffectiveWeight(1).play(); if (o && o !== a) { if (fade) o.crossFadeTo(a, fade, false); else o.stop(); } this.clip = n; }

  setState(s, quiet) {
    if (s === this.state) return; const was = this.state; this.state = s; this.t = 0; const p = this.top, near = G.me ? p.distanceTo(G.me.head) : 99;
    if (s === 'attack') { this.play('attack', 0.06); audio.play('mon_attack', p); } if (s === 'dead') { this.play('die', 0.1); if (!quiet) audio.play(this.type === 'grin' ? 'grin_die' : 'mon_die', p); }
    if (s === 'gone') { if (this.type === 'grin' && !quiet) audio.play('grin_die', p); this.root.visible = false; if (this.mask) this.mask.root.visible = false; } else if (was === 'gone') { this.root.visible = !this.disguised; if (this.mask) this.mask.root.visible = this.disguised; }
    if (s === 'stun') { this.play('stun', 0.08); audio.play('mon_pain', p); }
    if (s === 'watch' && !quiet && near < 24) audio.play(this.type + '_see', p);
    if (s === 'reveal') { this.unmask(); audio.play('hollow_hunt', p, 1.2); if (near < 12) audio.play('stinger', null, 0.7); }
    if (s === 'hunt' && was !== 'attack' && was !== 'breach' && was !== 'reveal' && !quiet) { audio.play(this.type + '_hunt', p); if (near < 14) audio.play('stinger', null, clamp(1.1 - near / 16, 0.2, 0.9)); }
  }
  unmask() { if (!this.disguised) return; this.disguised = false; this.showMask(false); fx.spark(this.top, 26, [0.4, 0.02, 0.02], 2.6, 6, 0.7); }
  remask() { if (this.type !== 'hollow' || this.disguised) return; this.disguised = true; this.kw.first = true; this.showMask(true); }

  placeRoot() { this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); }

  /** Runs for everyone: animation, sound, light. */
  update(dt) {
    this.t += dt; const px = this.pos.x, pz = this.pos.z;
    if (!net.isHost) { const k = 1 - Math.exp(-11 * dt); if (Math.hypot(this.net.x - px, this.net.z - pz) > 5) { this.pos.x = this.net.x; this.pos.z = this.net.z; } this.pos.x += (this.net.x - this.pos.x) * k; this.pos.z += (this.net.z - this.pos.z) * k; this.yaw += angleDiff(this.yaw, this.net.yaw) * k; }
    if (this.gone) return; const f = G.level.floorY[G.level.tileAt(this.pos.x, this.pos.z)]; this.pos.y = damp(this.pos.y, f, 10, dt);
    const moved = Math.hypot(this.pos.x - (this.lx ?? px), this.pos.z - (this.lz ?? pz)); this.lx = this.pos.x; this.lz = this.pos.z; this.speed = damp(this.speed, moved / Math.max(dt, 0.001), 12, dt); this.stepD += moved;
    if (this.stepD > (this.type === 'crawler' ? 0.55 : this.type === 'still' ? 0.8 : this.type === 'longman' ? 1.25 : 0.7)) { this.stepD = 0; audio.play(this.type + '_step', this.pos, this.hunting ? 1 : 0.55); }
    this.voice -= dt; if (this.voice < 0 && !this.dead) { this.voice = this.hunting ? rand(1.8, 3.6) : rand(6, 15); if (this.type !== 'still' && this.state !== 'stun') audio.play(this.hunting && Math.random() < 0.5 ? this.type + '_see' : this.type + '_idle', this.top, this.hunting ? 1 : 0.7); }
    if (this.disguised) { const vel = v3((this.pos.x - px) / Math.max(dt, 1e-3), 0, (this.pos.z - pz) / Math.max(dt, 1e-3)), m = this.mask, hd = v3(this.pos.x, this.pos.y + 0.92 + 0.02 * Math.sin(G.t * 3), this.pos.z), yaw = this.yaw + Math.PI; m.head.copy(hd); m.headQ.setFromEuler(new THREE.Euler(-0.05 + 0.1 * Math.sin(G.t * 0.7 + this.id), yaw + 0.3 * Math.sin(G.t * 0.43 + this.id), 0.16 * Math.sin(G.t * 0.31), 'YXZ')); this.kw.update(dt, hd, yaw, vel, (x, z) => G.level.floorY[G.level.tileAt(x, z)]); m.palm = [true, true]; for (const i of [0, 1]) { m.hp[i].copy(this.kw.h[i].pos); m.hq[i].setFromEuler(new THREE.Euler(0, yaw, 0)); } m.update(dt, { eye: 0.92 }); return; }
    this.placeRoot();
    const s = this.state, sp = this.speed;
    if (this.type === 'still') { if (s !== 'attack' && s !== 'dead') { if (moved > 0.02 && this.t > 0.05) { this.flip = (this.flip || 0) + moved; if (this.flip > 0.7) { this.flip = 0; this.pose = 1 + (this.pose + (Math.random() * 4 | 0)) % 6; this.play('pose' + this.pose, 0); } } } }
    else if (s === 'attack' || s === 'dead' || s === 'stun') { /* one-off clips */ }
    else if (sp > this.def.run * 0.5) this.play('run', 0.15, clamp(sp / this.def.run, 0.6, 1.4) * (this.type === 'grin' ? 1 : 1.05)); else if (sp > 0.25) this.play('walk', 0.25, clamp(sp / this.def.walk, 0.6, 1.8)); else this.play('idle', 0.3, s === 'watch' ? 0.35 : 1);
    if (this.type === 'longman') { let low = false; const L = G.level, x = Math.floor(this.pos.x), z = Math.floor(this.pos.z); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (L.inside(x + a, z + b) && L.edge(x, z, x + a, z + b) === 2) low = true; this.duck = damp(this.duck, low ? 0.77 : 1, 9, dt); this.root.scale.set(1, this.duck, 1); }
    this.view.mixer.update(dt); const l = lightFrom(G.level, this.pos.x, this.pos.z, this.view.probe, dt); if (this.type === 'grin') { this.view.probe.multiplyScalar(0.12); const k = clamp(1.2 - l * 1.6, 0.05, 1); for (const m of this.view.mats) if (m.userData.name === 'glow') m.emissiveIntensity = k * (0.9 + 0.1 * Math.sin(G.t * 13)); }
  }
  dispose() { this.root.removeFromParent(); this.view.mats.forEach(m => m.dispose()); this.mask?.dispose(); }

  // ================================================================ host only
  think(dt) {
    const a = this.ai, L = G.level; a.cd -= dt; a.think -= dt; if (this.dead) { if (this.t > 80) this.respawn(); return; } if (this.gone) { if (this.t > (this.type === 'grin' ? 34 : 6)) this.respawn(); return; }
    if (this.state === 'stun') { if (this.t > (a.stunFor || 2)) { a.stunFor = 0; this.type === 'longman' && a.scared ? (a.scared = false, this.flee(7)) : this.setState('hunt', true); } return; }
    if (this.state === 'attack') { if (!a.struck && this.t > 0.32) { a.struck = true; const p = a.target && G.players.get(a.target); if (p && !p.down && this.dist(p) < this.def.reach * 1.3 && Math.abs(p.head.y - this.pos.y) < this.def.height + 0.9 && L.sees(this.chest, p.head)) net.one(p.id, 'hurt', { d: this.def.dmg, by: this.type, x: r2(this.pos.x), z: r2(this.pos.z) }); } if (this.t > 0.85) { a.struck = false; a.cd = this.type === 'crawler' ? 0.55 : 1.1; this.setState('hunt', true); } return; }
    if (this.state === 'reveal') { if (this.t > 0.95) { this.setState('hunt', true); a.mem = 14; } return; }
    this['ai_' + this.type](dt, a);
    if (this.ai.breach) this.breach(dt); else if (this.state === 'breach') this.setState('hunt', true);
  }
  dist(p) { return Math.hypot(p.head.x - this.pos.x, p.head.z - this.pos.z); }
  prey() { let b = null, d = 1e9; for (const p of G.players.values()) if (!p.down) { const q = this.dist(p); if (q < d) { d = q; b = p; } } return b; }
  sees(p, range) { const d = this.dist(p), r = range * (p.light ? 1.25 : 0.75) * (p.low ? 0.6 : 1) * (G.level.brightness(p.head.x, p.head.z) > 0.12 ? 1 : p.light ? 1 : 0.55); if (d > r) return false; const to = Math.atan2(p.head.x - this.pos.x, p.head.z - this.pos.z); if (d > 2.6 && !this.hunting && this.type !== 'hollow' && Math.abs(angleDiff(this.yaw, to)) > 1.35) return false; return this.view_(p.head); }
  /** Eyes or chest: a tall thing still sees you through a doorway lower than its head. */
  view_(h) { return G.level.sees(this.top, h) || G.level.sees(this.chest, h); }
  /** Is anyone looking at this creature right now? cone in radians. */
  watched(cone = 0.80) {
    for (const p of G.players.values()) { if (p.down || p.blind > G.t) continue; const to = this.chest.sub(p.head), d = to.length(); if (d > 30) continue; const f = v3(0, 0, -1).applyQuaternion(p.headQ), a = f.angleTo(to); if (a > cone) continue; const lit = G.level.brightness(this.pos.x, this.pos.z) > 0.07 || (p.light && d < 15 && a < 0.55) || d < 2.2; if (lit && (G.level.sees(p.head, this.chest) || G.level.sees(p.head, this.top))) return p; }
    return null;
  }
  face(x, z, dt, k = 7) { this.yaw += angleDiff(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z)) * (1 - Math.exp(-k * dt)); }
  clear(x, z) { const L = G.level, dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz); if (d > 7 || !L.los2d(this.pos.x, this.pos.z, x, z)) return false; const n = Math.ceil(d / 0.3), px = -dz / d * 0.32, pz = dx / d * 0.32; for (let i = 1; i <= n; i++) for (const s of [-1, 1]) { const a = Math.floor(this.pos.x + dx * i / n + px * s), b = Math.floor(this.pos.z + dz * i / n + pz * s); if (!L.inside(a, b) || L.blocked[L.tile(a, b)] || L.tall(a, b)) return false; if (!L.los2d(this.pos.x, this.pos.z, this.pos.x + dx * i / n + px * s, this.pos.z + dz * i / n + pz * s)) return false; } return true; }

  /** Walk towards a point. Returns true on arrival. */
  go(x, z, speed, dt, extra) {
    const a = this.ai, L = G.level, D = Math.hypot(x - this.pos.x, z - this.pos.z); a.breach = null; if (D < 0.35) return true; let tx = x, tz = z; a.pt -= dt;
    if (!(!extra && this.clear(x, z))) {
      if (!a.path || a.pt <= 0 || !a.goal || Math.hypot(a.goal.x - x, a.goal.z - z) > 1.2) { a.path = L.path(this.pos.x, this.pos.z, x, z, extra); a.goal = { x, z }; a.pt = rand(0.6, 1.1); if (a.path && a.path.length && Math.hypot(a.path[0].x - this.pos.x, a.path[0].z - this.pos.z) < 0.4) a.path.shift(); }
      while (a.path?.length && Math.hypot(a.path[0].x - this.pos.x, a.path[0].z - this.pos.z) < 0.28) a.path.shift(); if (!a.path || !a.path.length) return D < 1.5; tx = a.path[0].x; tz = a.path[0].z; const w = L.tall(Math.floor(tx), Math.floor(tz)); if (w) { a.breach = w; this.face(tx, tz, dt, 10); return false; }
    }
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz), st = Math.min(d, speed * dt); this.pos.x += dx / d * st; this.pos.z += dz / d * st; if (this.type !== 'still' || speed) this.face(this.pos.x + dx, this.pos.z + dz, dt, 9); return false;
  }
  breach(dt) { const b = this.ai.breach; if (this.state !== 'breach') { this.setState('breach', true); this.ai.bt = 0.35; } this.ai.bt -= dt; if (this.ai.bt <= 0) { this.ai.bt = 0.95; this.play('attack', 0.05); net.all('bang', { x: b.x, y: b.y, z: b.z, d: this.type === 'crawler' ? 22 : 34 }); const top = G.level.blocks.get(G.level.key(b.x, 1, b.z)); if (top && top !== b && Math.random() < 0.5) net.all('bang', { x: b.x, y: 1, z: b.z, d: 34 }); } }
  roam(dt, sp, near = 0.55) { const a = this.ai; if (!a.spot) { const p = this.prey(); a.spot = p && Math.random() < near ? G.level.randomSpot(p.head, 7, 17) : G.level.randomSpot(this.pos, 6, 26); a.wait = rand(1.2, 4.5); } if (this.go(a.spot.x, a.spot.z, sp, dt)) { this.setState('idle', true); a.wait -= dt; if (a.wait < 0) a.spot = null; } else if (this.state !== 'breach') this.setState('wander', true); }
  strikeAt(p, dt) { const a = this.ai; if (this.dist(p) < this.def.reach && a.cd <= 0 && G.level.sees(this.chest, p.head)) { a.target = p.id; a.struck = false; this.face(p.head.x, p.head.z, dt, 60); this.setState('attack'); return true; } return false; }
  /** Chase by sight, then to where the target was last seen, then give up. */
  chase(dt, sight, giveUp) { const a = this.ai; let p = G.players.get(a.target); if (!p || p.down) { p = this.prey(); a.target = p?.id; } if (!p) { a.mem = 0; return false; } if (a.think <= 0) { a.think = 0.2; if (this.sees(p, sight)) { a.last = p.head.clone(); a.mem = giveUp; } else { const o = [...G.players.values()].find(q => !q.down && this.sees(q, sight)); if (o) { a.target = o.id; a.last = o.head.clone(); a.mem = giveUp; } } } a.mem -= dt; if (a.mem <= 0) return false; if (this.strikeAt(p, dt)) return true; const g = a.last || p.head, d = this.dist(p); if (d < this.def.reach * 0.62) { this.face(p.head.x, p.head.z, dt); return true; } if (this.go(g.x, g.z, this.def.run, dt)) a.mem -= dt * 3; return true; }
  flee(s) { const p = this.prey(); this.ai.spot = null; let b = null, bd = -1; for (let i = 0; i < 6; i++) { const q = G.level.randomSpot(this.pos, 10, 26), d = p ? Math.hypot(q.x - p.head.x, q.z - p.head.z) : 1; if (d > bd) { bd = d; b = q; } } this.ai.run = b; this.ai.fleeT = s; this.setState('flee'); }
  respawn() { const a = this.ai; let b = null, bd = -1; for (const s of G.level.monsterSpots) { let d = 99; for (const p of G.players.values()) d = Math.min(d, Math.hypot(p.head.x - s.x, p.head.z - s.z)); if (d > bd + rand(-4, 4)) { bd = d; b = s; } } this.pos.copy(b); this.hp = this.def.hp; a.path = a.spot = a.last = null; a.stare = 0; this.remask(); this.setState('idle', true); this.play(this.type === 'still' ? 'pose0' : 'idle', 0); net.all('mrespawn', { id: this.id, x: b.x, z: b.z }); }

  ai_longman(dt, a) {
    const calm = G.t < G.calmUntil; if (this.state === 'flee') { a.fleeT -= dt; if (a.fleeT <= 0 || this.go(a.run.x, a.run.z, this.def.run * 1.1, dt)) { this.setState('idle'); a.spot = null; a.stare = 0; } return; }
    if (this.hunting) { if (!this.chase(dt, 26, 5.5)) { a.stare = 0; a.spot = null; this.setState('idle'); } return; }
    const p = this.prey(); if (p && a.think <= 0) { a.think = 0.2; a.vis = this.sees(p, 24) ? p : null; } const q = a.vis;
    if (q && !q.down) {
      const d = this.dist(q), w = this.watched(0.42); this.face(q.head.x, q.head.z, dt, 5); if (this.state !== 'watch') { this.setState('watch'); a.wt = 0; } a.wt += dt; a.stare = Math.max(0, a.stare + (w ? dt * (d < 9 ? 1.5 : 1) : -dt * 0.6));
      if (!calm && (a.stare > 2.3 || d < 4.6)) { a.target = q.id; a.mem = 6; a.last = q.head.clone(); this.setState('hunt'); return; }
      if (!this.watched(0.85) && d > 8 && a.wt > 1.5) this.go(q.head.x, q.head.z, this.def.walk * 1.5, dt); if (a.wt > 26) { a.vis = null; a.spot = null; a.think = 5; this.setState('idle'); }
      return;
    }
    a.stare = Math.max(0, a.stare - dt); this.roam(dt, this.def.walk, 0.7);
  }
  ai_crawler(dt, a) {
    const near = this.prey(); if (near && this.dist(near) < 1.25 && (near.loud > G.t - 0.35 || (a.heard && Math.hypot(a.heard.x - near.head.x, a.heard.z - near.head.z) < 1.6)) && a.cd <= 0) { if (this.state !== 'hunt') this.setState('hunt'); this.strikeAt(near, dt); return; }
    if (a.heard) { const h = a.heard; if (this.state !== 'hunt' && this.state !== 'breach') this.setState(h.r > 10 || h.close ? 'hunt' : 'search'); if (this.go(h.x, h.z, this.state === 'search' ? this.def.walk * 1.5 : this.def.run, dt) || Math.hypot(h.x - this.pos.x, h.z - this.pos.z) < 0.5 || (near && this.dist(near) < 0.9)) { a.heard = null; a.sniff = rand(2, 3.6); this.setState('search', true); } if (h.t < G.t - 14) a.heard = null; return; }
    if (a.sniff > 0) { a.sniff -= dt; this.yaw += Math.sin(G.t * 2.2) * dt * 1.6; if (near && this.dist(near) < 1.2 && a.cd <= 0) this.strikeAt(near, dt); return; } if (this.state === 'hunt' || this.state === 'search') this.setState('idle'); this.roam(dt, this.def.walk, 0.6);
  }
  ai_still(dt, a) {
    const p = this.prey(); if (!p) return; const d = this.dist(p); if (a.think <= 0) { a.think = 0.06; a.eyes = this.watched(); } if (a.eyes) { if (this.state !== 'freeze') this.setState('freeze', true); return; }
    if (d > 17 || G.t < G.calmUntil) { if (this.state !== 'idle') this.setState('idle', true); return; } if (this.state !== 'hunt' && this.state !== 'breach') { this.setState('hunt', true); if (d < 6) audio.play('still_see', this.pos); }
    if (this.strikeAt(p, dt)) return; if (d > 0.95) this.go(p.head.x, p.head.z, this.def.run * (d < 5 ? 0.8 : 0.55), dt); else this.face(p.head.x, p.head.z, dt, 20);
  }
  ai_grin(dt, a) {
    const L = G.level, dark = t => { const g = L.probes, u = L.power, b = g[t * 3] * u.x + g[t * 3 + 1] * u.y + g[t * 3 + 2] * u.z; return b > 0.16 ? 9 : 0; }, p = this.prey(); if (!p) return; const d = this.dist(p), sp = G.blackout ? 1.35 : 1;
    if (this.state === 'hunt' || this.state === 'breach') { if (!this.chase(dt, 20, 4)) { this.setState('idle'); a.spot = null; } else if (!G.blackout && L.brightness(this.pos.x, this.pos.z) > 0.42) { a.mem = 0; } return; }
    if (a.think <= 0) { a.think = 0.25; a.vis = G.t > G.calmUntil && d < 26 && (p.light || d < 8 || G.blackout) && this.view_(p.head); }
    if (a.vis) { if (this.state !== 'watch') { this.setState('watch'); a.wt = 0; } a.wt += dt; this.face(p.head.x, p.head.z, dt, 6); const lit = L.brightness(p.head.x, p.head.z) > 0.42; if ((a.wt > 3.2 / sp && d < 9 && !lit) || d < 3) { a.target = p.id; a.last = p.head.clone(); a.mem = 4; this.setState('hunt'); return; } if (!lit || d > 7) this.go(p.head.x, p.head.z, this.def.walk * sp, dt, dark); return; }
    if (!a.spot) { for (let i = 0; i < 14; i++) { const s = L.randomSpot(Math.random() < 0.7 ? p.head : this.pos, 6, 20); a.spot = s; if (L.brightness(s.x, s.z) < 0.14) break; } } if (this.go(a.spot.x, a.spot.z, this.def.walk * sp, dt, dark)) a.spot = null; if (this.state !== 'breach') this.setState('wander', true);
  }
  ai_hollow(dt, a) {
    const p = this.prey(); if (!p) return; const d = this.dist(p); if (!this.disguised) { if (!this.chase(dt, 22, 7)) { if (a.calm === undefined) a.calm = 0; a.calm += dt; this.roam(dt, this.def.walk, 0.2); if (a.calm > 16 && d > 12 && !this.watched()) { a.calm = 0; this.remask(); this.setState('idle'); net.all('mmask', { id: this.id }); } } else { a.calm = 0; if (this.state === 'idle' || this.state === 'wander') this.setState('hunt'); } return; }
    if (a.think <= 0) { a.think = 0.25; a.vis = this.sees(p, 20); } if (a.vis) { if (this.state !== 'watch') { this.setState('watch'); a.wt = 0; } a.wt += dt; if (d < 3.1 && G.t > G.calmUntil) { a.target = p.id; a.last = p.head.clone(); this.setState('reveal'); return; } const gap = Math.max(2.4, 8 - a.wt * 0.35); if (d > gap) this.go(p.head.x, p.head.z, this.def.walk, dt); else this.face(p.head.x, p.head.z, dt, 4); return; } this.roam(dt, this.def.walk, 0.75);
  }

  // ---- things done to it (host)
  hurt(d, stun, from) {
    if (this.dead || this.gone || this.type === 'grin') return; this.hp -= d; const a = this.ai; if (from && G.players.get(from)) { a.target = from; a.last = G.players.get(from).head.clone(); a.mem = 7; }
    if (this.hp <= 0) { if (this.disguised) this.setState('reveal'); this.setState('dead'); return; } if (this.disguised) { this.setState('reveal'); return; }
    if (stun > 0.6 || (stun && d > 40)) { a.stunFor = Math.min(stun, 3.2); if (this.state !== 'stun') this.setState('stun'); return; } if (this.type === 'crawler' && a.last) a.heard = { x: a.last.x, z: a.last.z, r: 30, t: G.t }; if (!this.hunting && this.state !== 'stun' && this.type !== 'still') this.setState('hunt');
  }
  flashed(p, dist) {
    const a = this.ai; if (this.dead || this.gone) return; if (this.type === 'longman') { if (dist < 7.5) { a.stunFor = 2.3; a.scared = true; this.setState('stun'); } else if (!this.hunting) { a.target = p.id; a.last = p.head.clone(); a.mem = 7; this.setState('hunt'); } }
    if (this.type === 'grin' && dist < 13) this.setState('gone'); if (this.type === 'hollow') { if (this.disguised) { a.target = p.id; a.last = p.head.clone(); this.setState('reveal'); } else if (dist < 6.5 && this.state !== 'stun') { a.stunFor = 1.5; this.setState('stun'); } }
  }
  hear(x, z, r) {
    if (this.dead || this.gone || this.state === 'stun') return; let d = Math.hypot(x - this.pos.x, z - this.pos.z); if (!G.level.los2d(this.pos.x, this.pos.z, x, z)) d *= 1.35; if (d > r) return; const a = this.ai;
    if (this.type === 'crawler') { if (G.t < G.calmUntil && r < 20) return; const h = a.heard; if (!h || r >= h.r * 0.7 || h.t < G.t - 3) { const e = Math.min(1.2, d * 0.06); a.heard = { x: x + rand(-e, e), z: z + rand(-e, e), r, t: G.t, close: d < 4 }; a.sniff = 0; a.path = null; const T = G.level.tileAt(a.heard.x, a.heard.z); if (G.level.blocked[T]) { a.heard.x = x; a.heard.z = z; } } }
    else if (r > 20 && !this.hunting && this.type !== 'still' && this.type !== 'grin') { a.spot = G.level.randomSpot(v3(x, 0, z), 2, 8); a.wait = 1; }
  }
  pack() { return [this.id, r2(this.pos.x), r2(this.pos.z), r2(this.yaw), STATES.indexOf(this.state), this.disguised ? 1 : 0]; }
  unpack(a) { this.net.x = a[1]; this.net.z = a[2]; this.net.yaw = a[3]; const s = STATES[a[4]]; if (this.disguised && !a[5] && s !== 'reveal') this.unmask(); if (!this.disguised && a[5]) this.remask(); this.setState(s, false); }
}
