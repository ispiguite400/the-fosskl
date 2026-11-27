/*
 * Traffic: cars that ride their lane on the road graph (right-hand traffic),
 * slow for junctions and for the car ahead, wait for a clear junction, and
 * pick a new road at every node. A knock turns one into a free physical car.
 */
import { Vehicle } from '../entities/vehicle.js';
import { Character } from '../entities/character.js';
import { pointAt } from '../world/world.js';
import { R, clamp, damp, dampAngle } from '../core/util.js';
import { TRAFFIC_PAINTS } from '../entities/assets.js';

const SPEED = { street: 13, highway: 21, hill: 11, bridge: 20 };
const LANE = 2.3;

export class Traffic {
  constructor(game) { this.game = game; this.cars = []; this.spawnT = 0; this.density = 1; }
  lanePos(e, d, dir) {
    const p = pointAt(e, clamp(d, 0, e.len)), tx = p.dx * dir, tz = p.dz * dir;
    return { x: p.x - tz * LANE, z: p.z + tx * LANE, h: Math.atan2(tx, tz) };
  }
  spawn(cx, cz) {
    const w = this.game.world, edges = w.edges;
    for (let tries = 0; tries < 12; tries++) {
      const e = edges[Math.floor(R() * edges.length)];
      const d = R() * e.len, p = pointAt(e, d), dist = Math.hypot(p.x - cx, p.z - cz);
      if (dist < 120 || dist > 250) continue;
      const dir = R() < 0.5 ? 1 : -1, lp = this.lanePos(e, d, dir);
      if (this.game.vehiclesNear(lp.x, lp.z, 12).length) continue;
      if (this.game.cameraSees(lp.x, lp.z, 140)) continue;           // never pop in where the player is looking
      const r = R(), kind = r < 0.1 ? 'coupe' : r < 0.24 ? 'van' : 'sedan';
      const v = new Vehicle(this.game, kind, lp.x, lp.z, lp.h, { paint: R.pick(TRAFFIC_PAINTS), mode: 'traffic' });
      v.lane = { e, d, dir, v: SPEED[e.kind] * 0.8, cruise: SPEED[e.kind] * R.range(0.85, 1.05), wait: 0 };
      v.driverType = R.pick(['ped_m', 'ped_m', 'ped_w', 'ped_w', 'ped_old', 'ped_t', 'worker']);
      v.seat(new Character(this.game, v.driverType, lp.x, lp.z, { faction: 'civ', health: 60 }));
      this.cars.push(v); this.game.vehicles.push(v);
      return v;
    }
    return null;
  }
  update(dt) {
    const g = this.game, P = g.player.position;
    const want = Math.round((g.sky.night > 0.5 ? 14 : 24) * (g.sky.rainK > 0.5 ? 0.7 : 1) * this.density);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.cars.filter((c) => c.mode === 'traffic').length < want) { this.spawn(P.x, P.z); this.spawnT = 0.25; }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i];
      const far = Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > 330;
      if (v.mode !== 'traffic') {             // knocked loose, stolen or wrecked: no longer ours to drive
        if (v.mode === 'free' && (far || (v.wrecked && v.wreckTime > 30))) { g.removeVehicle(v); this.cars.splice(i, 1); }
        else if (v.mode !== 'free') this.cars.splice(i, 1);
        continue;
      }
      if (far && !v.keep) { g.removeVehicle(v); this.cars.splice(i, 1); continue; }
      this.drive(v, dt);
    }
  }
  drive(v, dt) {
    const g = this.game, L = v.lane, e = L.e;
    const remain = L.dir > 0 ? e.len - L.d : L.d, end = L.dir > 0 ? e.b : e.a;
    let target = L.cruise * (g.sky.rainK > 0.5 ? 0.8 : 1);
    if (end.edges.length > 2 && remain < 26) target = Math.min(target, 5.5 + remain * 0.35);
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    // the car ahead, people in the road
    for (const o of g.vehiclesNear(v.pos.x, v.pos.z, 30)) {
      if (o === v) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ahead = dx * fx + dz * fz, lat = Math.abs(-dx * fz + dz * fx);
      if (ahead > 0 && ahead < 30 && lat < 2.6) target = Math.min(target, Math.max(0, (ahead - 6.5) * 0.9));
    }
    for (const c of g.charactersNear(v.pos.x, v.pos.z, 12)) {
      if (c.dead || c.vehicle) continue;
      const dx = c.pos.x - v.pos.x, dz = c.pos.z - v.pos.z, ahead = dx * fx + dz * fz, lat = Math.abs(-dx * fz + dz * fx);
      if (ahead > 0 && ahead < 11 && lat < 2) { target = 0; if (c === g.player.body && R() < dt * 0.5) g.audio.horn(); }
    }
    // a junction: wait while another car is crossing it
    if (end.edges.length > 2 && remain < 14) {
      let busy = false;
      for (const o of this.cars) if (o !== v && o.mode === 'traffic' && Math.hypot(o.pos.x - end.x, o.pos.z - end.z) < 9 && o.lane.e !== e) { busy = true; break; }
      if (busy && L.wait < 5) { target = Math.min(target, Math.max(0, remain - 9)); L.wait += dt; } else if (!busy) L.wait = 0;
    }
    L.v = damp(L.v, target, target < L.v ? 5 : 1.4, dt);
    L.d += L.dir * L.v * dt;
    // onto the next road
    if (L.d > e.len || L.d < 0) {
      const over = L.d > e.len ? L.d - e.len : -L.d;
      let opts = end.edges.filter((x) => x !== e && x.kind !== 'bridge' || (x !== e && R() < 0.4));
      if (!opts.length) opts = [e];
      const ne = opts[Math.floor(R() * opts.length)];
      L.dir = ne.a === end ? 1 : -1; L.e = ne; L.d = L.dir > 0 ? over : ne.len - over;
      L.cruise = SPEED[ne.kind] * R.range(0.85, 1.05);
    }
    const lp = this.lanePos(L.e, L.d, L.dir);
    const x = damp(v.pos.x, lp.x, 7, dt), z = damp(v.pos.z, lp.z, 7, dt);
    v.rail(dt, x, z, dampAngle(v.heading, lp.h, 7, dt), L.v);
    v.braking = L.v > target + 0.5 ? 1 : 0;
  }
  // a car the player hit or that got shot: leave the rail and keep its momentum
  release(v) {
    if (v.mode !== 'traffic') return;
    v.mode = 'free';
    const s = v.lane ? v.lane.v : 0;
    v.vel.set(Math.sin(v.heading) * s, Math.cos(v.heading) * s);
  }
}
