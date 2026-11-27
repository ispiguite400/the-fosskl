/*
 * Heat: how badly the Mareva Police want you, 0-5.
 *
 * Crimes only count when someone sees them (a cop, or a civilian close by
 * who calls it in a few seconds later). Cruisers spawn out of sight, route
 * to you along the roads, then ram and box you in; cops get out and shoot
 * when you are on foot. Break line of sight and leave the search circle to
 * cool off. Stand still next to a cop with the heat on and you get cuffed.
 */
import * as THREE from 'three';
import { Vehicle } from '../entities/vehicle.js';
import { Character } from '../entities/character.js';
import { pointAt } from '../world/world.js';
import { R, clamp, damp, wrapAngle } from '../core/util.js';

const CRUISERS = [0, 1, 2, 3, 4, 6], COPS_ON_FOOT = [0, 2, 3, 5, 7, 9];
const EVADE_TIME = [0, 8, 12, 16, 22, 28];

export class Police {
  constructor(game) {
    this.game = game; this.level = 0; this.points = 0;
    this.cruisers = []; this.cops = [];
    this.lastSeen = new THREE.Vector3(); this.seen = false; this.evade = 0; this.spawnT = 0;
    this.pending = [];           // crimes being called in
    this.cuff = 0;
  }
  get searchRadius() { return 90 + this.level * 35; }
  // a crime at (x, z): points, and who can see it
  crime(kind, pos, opts = {}) {
    const pts = { shoot: 1, hitPed: 1, killPed: 2, jack: 1, hitCop: 3, killCop: 4, ramCop: 1, explode: 2, aimCop: 1 }[kind] || 1;
    if (this.game.missions.noHeat) return;
    const copSees = this.cops.some((c) => !c.dead && c.pos.distanceTo(pos) < 70) || this.cruisers.some((v) => !v.wrecked && v.pos.distanceTo(pos) < 90);
    if (copSees || opts.direct) this.add(pts, pos);
    else if (this.game.peds.charactersNearList(pos.x, pos.z, 45).length) this.pending.push({ pts, pos: pos.clone(), t: 3 });
  }
  add(pts, pos) {
    this.points += pts;
    const lvl = clamp(this.points < 1 ? 0 : this.points < 3 ? 1 : this.points < 6 ? 2 : this.points < 11 ? 3 : this.points < 17 ? 4 : 5, this.level, 5);
    if (lvl > this.level) { this.game.hud.toast(lvl === 1 ? 'The police are looking for you' : 'Heat level ' + lvl, 'heat'); this.game.audio.blip(330); }
    this.level = lvl; this.seen = true; this.evade = 0;
    this.lastSeen.copy(pos);
  }
  setLevel(l, pos) { this.level = l; this.points = [0, 1, 3, 6, 11, 17][l]; this.evade = 0; this.seen = true; this.lastSeen.copy(pos || this.game.player.position); }
  clear() {
    this.level = 0; this.points = 0; this.pending = []; this.evade = 0;
    for (const v of this.cruisers) { v.sirenOn = false; v.mode = 'free'; v.keep = false; this.game.traffic.cars.push(v); }
    this.cruisers = [];
    for (const c of this.cops) if (!c.dead) { c.ai.mode = 'leave'; }
  }
  update(dt) {
    const g = this.game, P = g.player.position;
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.add(p.pts, p.pos); this.pending.splice(i, 1); } }
    // cops on foot and in cars
    this.updateCops(dt);
    for (let i = this.cruisers.length - 1; i >= 0; i--) {
      const v = this.cruisers[i];
      if (v.wrecked && v.wreckTime > 25 || v.pos.distanceTo(P) > 420) { g.removeVehicle(v); this.cruisers.splice(i, 1); continue; }
      if (!v.wrecked && v.mode === 'pursuit') this.pursue(v, dt);
    }
    if (this.level === 0) { this.cuff = 0; return; }
    // can any of them see the player?
    const range = this.level < 3 ? 70 : 110;
    this.seen = false;
    const eye = P.y + 1.4;
    for (const c of this.cops) if (!c.dead && c.pos.distanceTo(P) < range && !g.world.blocked(c.pos.x, c.pos.z, P.x, P.z, eye)) this.seen = true;
    for (const v of this.cruisers) if (!v.wrecked && v.pos.distanceTo(P) < range && !g.world.blocked(v.pos.x, v.pos.z, P.x, P.z, eye)) this.seen = true;
    if (this.seen) { this.lastSeen.copy(P); this.evade = 0; }
    else {
      const out = Math.hypot(P.x - this.lastSeen.x, P.z - this.lastSeen.z) > this.searchRadius;
      this.evade += dt * (out ? 1.6 : 0.5) * (g.player.ability.active && g.player.id === 'sol' ? 1.8 : 1);
      if (this.evade > EVADE_TIME[this.level]) { this.clear(); g.hud.toast('You lost them', 'good'); g.onHeatCleared(); return; }
    }
    // more units, up to the level's count, out of sight
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 2.5;
      if (this.cruisers.filter((v) => !v.wrecked).length < CRUISERS[this.level]) this.spawnCruiser();
    }
    // busted: standing still next to a cop
    const body = g.player.body;
    const near = this.cops.some((c) => !c.dead && c.pos.distanceTo(P) < 2.6);
    if (!g.player.vehicle && near && body.vel.length() < 0.6 && !g.player.aiming) { this.cuff += dt; if (this.cuff > 2.5) { this.cuff = 0; g.busted(); } }
    else this.cuff = Math.max(0, this.cuff - dt);
  }
  spawnCruiser() {
    const g = this.game, P = g.player.position, w = g.world;
    for (let tries = 0; tries < 16; tries++) {
      const e = w.edges[Math.floor(R() * w.edges.length)], d = R() * e.len, p = pointAt(e, d), dist = Math.hypot(p.x - P.x, p.z - P.z);
      if (dist < 110 || dist > 220 || g.cameraSees(p.x, p.z, 160) || g.vehiclesNear(p.x, p.z, 10).length) continue;
      const v = new Vehicle(g, 'cruiser', p.x, p.z, Math.atan2(P.x - p.x, P.z - p.z), { mode: 'pursuit' });
      v.sirenOn = true; v.keep = true; v.crew = 2; v.route = null; v.routeT = 0;
      v.seat(new Character(g, 'cop', p.x, p.z, { faction: 'police', health: 90, name: 'Officer' }));
      this.cruisers.push(v); g.vehicles.push(v);
      return;
    }
  }
  // drive toward the player: along a road route when far, straight at them when close
  pursue(v, dt) {
    const g = this.game, P = g.player.position;
    const dx = P.x - v.pos.x, dz = P.z - v.pos.z, dist = Math.hypot(dx, dz);
    let tx = P.x, tz = P.z;
    v.routeT -= dt;
    if (dist > 60) {
      if (!v.route || v.routeT <= 0) { v.route = g.gps.route(v.pos.x, v.pos.z, P.x, P.z, 9); v.routeT = 3; v.ri = 0; }
      if (v.route && v.route.length) {
        while (v.ri < v.route.length - 1 && Math.hypot(v.route[v.ri][0] - v.pos.x, v.route[v.ri][1] - v.pos.z) < 12) v.ri++;
        [tx, tz] = v.route[v.ri];
      }
    } else if (g.player.vehicle) {   // aim a little ahead of a moving target
      const pv = g.player.vehicle.vel; tx += pv.x * 0.6; tz += pv.y * 0.6;
    }
    const want = Math.atan2(tx - v.pos.x, tz - v.pos.z), err = wrapAngle(v.heading - want);
    const steer = clamp(err * 2.2, -1, 1);
    const onFoot = !g.player.vehicle;
    let throttle = 1, brake = 0;
    if (onFoot && dist < 18) { throttle = 0; brake = 1; }
    if (Math.abs(err) > 1.6 && v.speed > 8) { throttle = 0.2; brake = 0.6; }
    if (v.stuck > 2.5) { throttle = 0; brake = 1; if (v.stuck > 4.5) v.stuck = 0; }
    v.drive(dt, { throttle, brake, steer, handbrake: Math.abs(err) > 1.2 && v.speed > 14 });
    v.stuck = (v.stuck || 0) + (Math.abs(v.speed) < 1 && throttle > 0 ? dt : -dt * 0.5);
    if (v.stuck < 0) v.stuck = 0;
    // stopped near a player on foot: the crew gets out
    if (onFoot && dist < 26 && Math.abs(v.speed) < 2 && v.crew > 0 && this.cops.length < COPS_ON_FOOT[this.level]) {
      v.crew--; const r = v.right, side = v.crew % 2 ? 1 : -1;
      this.spawnCop(v.pos.x + r.x * side * 2, v.pos.z + r.y * side * 2);
    }
  }
  adoptCop(c, x, z) {
    c.pos.set(x, this.game.world.groundAt(x, z), z);
    c.equip('pistol'); c.ammo.pistol = 999; c.clip.pistol = 15;
    c.ai = { mode: 'fight', t: 1, strafe: 1, onHurt: () => {} };
    this.cops.push(c); this.game.characters.push(c);
  }
  spawnCop(x, z) {
    const g = this.game;
    const c = new Character(g, 'cop', x, z, { faction: 'police', health: 90, name: 'Officer' });
    c.equip('pistol'); c.ammo.pistol = 999; c.clip.pistol = 15;
    c.ai = { mode: 'fight', t: 1 + R() * 1.5, strafe: R() < 0.5 ? 1 : -1, onHurt: () => {} };
    this.cops.push(c); g.characters.push(c);
    return c;
  }
  updateCops(dt) {
    const g = this.game, P = g.player.position;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i];
      if ((c.dead && c.deadTime > 25) || c.pos.distanceTo(P) > 220) { g.removeCharacter(c); this.cops.splice(i, 1); continue; }
      if (!c.dead) {
        if (c.ai.mode === 'leave' || this.level === 0) { const dx = c.pos.x - P.x, dz = c.pos.z - P.z, l = Math.hypot(dx, dz) || 1; c.walk(dt, dx / l * 1.4, dz / l * 1.4); c.face(Math.atan2(dx, dz), dt); c.play('walk'); }
        else g.combat.fightAI(c, dt, g.player.target, { range: 45, accuracy: 0.24 + this.level * 0.04, keep: this.level >= 3 ? 12 : 4 });
      }
      c.update(dt);
    }
  }
}
