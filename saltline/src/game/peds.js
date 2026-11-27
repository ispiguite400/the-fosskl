/*
 * People on the pavements: they walk the sidewalk round their block, chat
 * now and then, and react to trouble — flee from gunfire and crashes, or
 * drop and cower. Each wears a slightly different shade of their outfit.
 */
import * as THREE from 'three';
import { Character } from '../entities/character.js';
import { R, clamp, lerp } from '../core/util.js';
import { districtAt } from '../world/world.js';

// who walks where: dock workers at the docks and in Fábricas, tourists by the sea, the old guard in Old Town
const MIX = {
  docks: [['worker', 5], ['ped_m', 2], ['ped_old', 1]], industrial: [['worker', 4], ['ped_m', 2], ['ped_w', 1]],
  beach: [['ped_t', 4], ['ped_w', 2], ['ped_m', 2], ['ped_old', 1]], chica: [['ped_t', 5], ['ped_w', 1], ['ped_m', 1]],
  oldtown: [['ped_old', 3], ['ped_w', 3], ['ped_m', 3], ['ped_t', 1]]
};
function pickType(d) {
  const m = MIX[d] || [['ped_m', 4], ['ped_w', 4], ['ped_old', 1], ['ped_t', 1], ['worker', 1]];
  let t = R() * m.reduce((s, x) => s + x[1], 0);
  for (const [k, w] of m) { if ((t -= w) <= 0) return k; }
  return 'ped_m';
}

const LINES = {
  flee: ['Are you crazy?', 'Somebody call the police!', 'Not again, not today!', 'Run!', 'This island, I swear.', 'Get away from me!'],
  bump: ['Hey, watch it!', 'Excuse you.', 'Eyes up, friend.', 'Rude.'],
  hello: ['Hot one today, huh?', 'Nice shoes.', 'You lost? Downtown is that way.', 'Morning.']
};

export class Peds {
  constructor(game) { this.game = game; this.list = []; this.spawnT = 0; this.density = 1; }
  spawn(cx, cz) {
    const w = this.game.world, s = w.sidewalkNear(cx, cz, 120, 45, R);
    if (!s || this.game.cameraSees(s.x, s.z, 60)) return null;
    const type = pickType(districtAt(s.x, s.z));
    const k = R.range(0.82, 1.08), tint = new THREE.Color(k * R.range(0.92, 1.05), k * R.range(0.92, 1.05), k * R.range(0.92, 1.05));
    const c = new Character(this.game, type, s.x, s.z, { tint, faction: 'civ', health: 60 });
    c.ai = { mode: 'walk', walk: s.walk, u: s.side + s.t, dir: R() < 0.5 ? 1 : -1, speed: R.range(1.15, 1.55), t: 0, onHurt: (from) => this.scare(c, from ? from.pos : c.pos, true) };
    c.play('walk');
    this.list.push(c); this.game.characters.push(c);
    return c;
  }
  // a point on a block's sidewalk ring, u in 0..4 (one unit per side)
  ring(s, u) {
    u = ((u % 4) + 4) % 4; const side = Math.floor(u), t = u - side;
    return side === 0 ? [lerp(s.x0, s.x1, t), s.z0] : side === 1 ? [s.x1, lerp(s.z0, s.z1, t)] : side === 2 ? [lerp(s.x1, s.x0, t), s.z1] : [s.x0, lerp(s.z1, s.z0, t)];
  }
  scare(c, from, hurt) {
    if (c.dead || c.faction !== 'civ') return;
    const a = c.ai;
    if (a.mode === 'flee' || a.mode === 'cower') { a.t = Math.max(a.t, 6); return; }
    a.mode = !hurt && R() < 0.3 ? 'cower' : 'flee'; a.t = R.range(8, 14); a.from = from.clone ? from.clone() : new THREE.Vector3(from.x, 0, from.z);
    if (R() < 0.35) this.game.voice.say(c.type === 'ped_w' || c.type === 'ped_t' ? 'pedf' : 'ped', R.pick(LINES.flee), { ambient: true, pos: c.pos });
  }
  update(dt) {
    const g = this.game, P = g.player.position;
    const want = Math.round((g.sky.night > 0.5 ? 14 : 28) * (g.sky.rainK > 0.5 ? 0.5 : 1) * this.density);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.list.filter((c) => !c.dead).length < want) { this.spawn(P.x, P.z); this.spawnT = 0.2; }
    // threats: gunfire, explosions, crashes near people
    for (const t of g.threats) for (const c of this.charactersNearList(t.x, t.z, t.r)) this.scare(c, t, false);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i], d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
      if ((c.dead && c.deadTime > 30) || (d > 160 && !c.keep)) { g.removeCharacter(c); this.list.splice(i, 1); continue; }
      if (c.dead || c.vehicle) { c.update(dt); continue; }
      const a = c.ai;
      if (a.mode === 'walk') {
        const s = a.walk, side = Math.floor(((a.u % 4) + 4) % 4), len = side % 2 === 0 ? s.x1 - s.x0 : s.z1 - s.z0;
        a.u += a.dir * a.speed * dt / Math.max(10, len);
        const [tx, tz] = this.ring(s, a.u + a.dir * 0.05);
        const dx = tx - c.pos.x, dz = tz - c.pos.z, l = Math.hypot(dx, dz) || 1;
        c.walk(dt, dx / l * a.speed, dz / l * a.speed);
        c.face(Math.atan2(dx, dz), dt, 6);
        c.play('walk'); c.setAnimSpeed(a.speed / 1.25);
        if (l > 6) { a.u = this.nearestU(s, c.pos.x, c.pos.z); }        // pushed off the ring: rejoin it
      } else if (a.mode === 'flee') {
        a.t -= dt;
        const dx = c.pos.x - a.from.x, dz = c.pos.z - a.from.z, l = Math.hypot(dx, dz) || 1;
        c.walk(dt, dx / l * 5.2, dz / l * 5.2); c.face(Math.atan2(dx, dz), dt, 8);
        c.play('run');
        if (a.t <= 0) { a.mode = 'walk'; a.u = this.nearestU(a.walk, c.pos.x, c.pos.z); }
      } else if (a.mode === 'cower') {
        a.t -= dt; c.walk(dt, 0, 0); c.play('cower');
        if (a.t <= 0) { a.mode = 'flee'; a.t = 6; }
      }
      c.update(dt);
    }
  }
  nearestU(s, x, z) {
    let best = 0, bd = 1e9;
    for (let k = 0; k < 40; k++) { const u = k / 10, [px, pz] = this.ring(s, u), d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = u; } }
    return best;
  }
  charactersNearList(x, z, r) { return this.list.filter((c) => !c.dead && Math.abs(c.pos.x - x) < r && Math.abs(c.pos.z - z) < r && Math.hypot(c.pos.x - x, c.pos.z - z) < r); }
  // someone stepped out of a car (a jacked driver): give them legs and fear
  ejected(type, x, z, from, existing) {
    const c = existing || new Character(this.game, type, x, z, { faction: 'civ', health: 60 });
    if (existing) { c.pos.set(x, this.game.world.groundAt(x, z), z); c.heading = Math.atan2(x - from.x, z - from.z); c.play('run'); }
    const s = this.game.world.sidewalkNear(x, z, 60, 0, R) || { walk: this.game.world.sidewalks[0], side: 0, t: 0 };
    c.ai = { mode: 'flee', t: 10, from: from.clone(), walk: s.walk, u: 0, dir: 1, speed: 1.4, onHurt: (f) => this.scare(c, f ? f.pos : c.pos, true) };
    this.list.push(c); this.game.characters.push(c);
    this.game.voice.say(type === 'ped_w' || type === 'ped_t' ? 'pedf' : 'ped', R.pick(['My car! Somebody stop him!', 'Take it, take it!', 'That is a rental!', 'Not the car, I just washed it!']), { ambient: true });
    return c;
  }
}
