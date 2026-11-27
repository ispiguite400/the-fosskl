/*
 * Shooting and fighting: hitscan bullets against people, cars and buildings;
 * punches; and the AI that gunfights (cops, crew, mission targets).
 */
import * as THREE from 'three';
import { WEAPONS } from '../entities/character.js';
import { R, clamp, wrapAngle } from '../core/util.js';

export class Combat {
  constructor(game) { this.game = game; this.ray = new THREE.Ray(); }

  // fire `shooter`'s weapon from `from` along `dir` (a unit Vector3); returns what it hit
  fire(shooter, from, dir) {
    const g = this.game, W = WEAPONS[shooter.weapon];
    if (!W || W.melee) return null;
    if (shooter.clip[shooter.weapon] <= 0) { this.reload(shooter); return null; }
    shooter.clip[shooter.weapon]--;
    shooter.fireCooldown = W.rate;
    const spread = W.spread * (shooter === g.player.body ? (g.player.aiming ? 1 : 2.5) : 1);
    const d = dir.clone().add(new THREE.Vector3((R() - 0.5) * spread * 2, (R() - 0.5) * spread * 2, (R() - 0.5) * spread * 2)).normalize();
    const hit = this.trace(from, d, W.range, shooter);
    const muzzle = shooter.muzzle;
    g.fx.muzzle(muzzle);
    g.fx.tracer(muzzle, hit.point);
    g.audio.shot(W.sound, shooter.pos);
    g.threat(shooter.pos, 45);
    if (hit.character) {
      const c = hit.character, head = hit.point.y > c.pos.y + c.height * 0.86;
      // NPC bullets hurt the player less than the player's hurt them: the player is one against many
      const vsPlayer = c === g.player.body && shooter !== g.player.body;
      c.damage(W.dmg * (head && !vsPlayer ? 2.2 : 1) * (vsPlayer ? 0.42 : 1), shooter, 'bullet');
      g.fx.puff(hit.point.x, hit.point.y, hit.point.z, 'blood');
      if (shooter === g.player.body) { g.hud.hitMarker(c.dead); if (c.faction === 'police') g.police.crime(c.dead ? 'killCop' : 'hitCop', shooter.pos, { direct: true }); else if (c.faction === 'civ') g.police.crime(c.dead ? 'killPed' : 'hitPed', shooter.pos); }
    } else if (hit.vehicle) {
      hit.vehicle.hurt(W.dmg * 0.35, shooter, 'bullet');
      if (hit.vehicle.mode === 'traffic') g.traffic.release(hit.vehicle);
      g.fx.puff(hit.point.x, hit.point.y, hit.point.z, 'spark');
      if (shooter === g.player.body) { g.hud.hitMarker(false); if (hit.vehicle.T.police) g.police.crime('hitCop', shooter.pos, { direct: true }); }
    } else if (hit.dist < W.range) g.fx.puff(hit.point.x, hit.point.y, hit.point.z, 'dust');
    if (shooter === g.player.body) g.police.crime('shoot', shooter.pos);
    return hit;
  }
  reload(c) {
    const w = c.weapon, W = WEAPONS[w];
    if (!W || W.melee || c.ammo[w] <= 0 || c.clip[w] >= W.mag) return false;
    const n = Math.min(W.mag - c.clip[w], c.ammo[w]); c.clip[w] += n; c.ammo[w] -= n; c.fireCooldown = 1.1;
    return true;
  }
  // the nearest thing along a ray: characters (capsules), cars (spheres), buildings, the ground
  trace(from, dir, range, ignore) {
    const g = this.game;
    let best = { dist: range, point: from.clone().addScaledVector(dir, range) };
    for (const c of g.characters) {
      if (c === ignore || c.dead || c.vehicle || !c.group.visible) continue;
      const toC = new THREE.Vector3(c.pos.x - from.x, 0, c.pos.z - from.z);
      const t = toC.x * dir.x + toC.z * dir.z;
      if (t < 0 || t > best.dist) continue;
      const p = from.clone().addScaledVector(dir, t);
      const dxz = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (dxz < 0.42 && p.y > c.pos.y && p.y < c.pos.y + c.height) best = { dist: t, point: p, character: c };
    }
    for (const v of g.vehicles) {
      if (ignore && v === ignore.vehicle) continue;
      for (const [cx, cz] of v.circles()) {
        const oc = new THREE.Vector3(cx - from.x, v.pos.y + 0.8 - from.y, cz - from.z), t = oc.dot(dir);
        if (t < 0 || t > best.dist) continue;
        const p = from.clone().addScaledVector(dir, t);
        if (p.distanceTo(new THREE.Vector3(cx, v.pos.y + 0.8, cz)) < v.radius * 1.05) { best = { dist: t, point: p, vehicle: v, character: null }; break; }
      }
    }
    // buildings and the ground, marched
    const step = 1.5;
    for (let t = 0; t < best.dist; t += step) {
      const p = from.clone().addScaledVector(dir, t);
      if (p.y < g.world.groundAt(p.x, p.z, p.y) - 0.05) { best = { dist: t, point: p }; break; }
      const l = g.world.cellList(p.x, p.z);
      if (l) { let hitB = false; for (const c of l) if (c.type === 'box' && p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && p.y < c.top) { hitB = true; break; } if (hitB) { best = { dist: t, point: p }; break; } }
    }
    return best;
  }
  punch(attacker) {
    const g = this.game, f = attacker.forward;
    attacker.play('punch', { once: true, fade: 0.08 }); attacker.punchTime = 0.5; attacker.fireCooldown = 0.5;
    setTimeout(() => {
      for (const c of g.charactersNear(attacker.pos.x, attacker.pos.z, 2.2)) {
        if (c === attacker || c.dead) continue;
        const dx = c.pos.x - attacker.pos.x, dz = c.pos.z - attacker.pos.z, d = Math.hypot(dx, dz);
        if (d > 1.9 || (dx * f.x + dz * f.z) / (d || 1) < 0.4) continue;
        const heavy = attacker.heavyHands;
        c.damage(heavy ? 60 : WEAPONS.fists.dmg, attacker, 'punch');
        c.vel.x += dx / d * (heavy ? 9 : 4); c.vel.z += dz / d * (heavy ? 9 : 4);
        g.audio.punch(); g.fx.puff(c.pos.x, c.pos.y + 1.4, c.pos.z, 'dust');
        if (attacker === g.player.body) { g.hud.hitMarker(c.dead); if (c.faction === 'civ') g.police.crime(c.dead ? 'killPed' : 'hitPed', attacker.pos); if (c.faction === 'police') g.police.crime('hitCop', attacker.pos, { direct: true }); }
        if (c.ai && c.faction === 'civ') g.peds.scare(c, attacker.pos, true);
        break;
      }
    }, 140);
  }
  /*
   * A gunfighter's brain: close to `keep` metres, face the target, shoot in
   * bursts with an accuracy that falls off with range and the target's speed.
   * target: { pos, vel, character, vehicle }
   */
  fightAI(c, dt, target, o) {
    const g = this.game, a = c.ai;
    if (!target) return;
    const tp = target.pos, dx = tp.x - c.pos.x, dz = tp.z - c.pos.z, dist = Math.hypot(dx, dz);
    const sees = dist < o.range && !g.world.blocked(c.pos.x, c.pos.z, tp.x, tp.z, c.pos.y + 1.4);
    a.t -= dt;
    if (dist > o.keep + 3 || !sees) {
      const sp = dist > 25 ? 4.6 : 3.2, l = dist || 1;
      c.walk(dt, dx / l * sp, dz / l * sp); c.face(Math.atan2(dx, dz), dt, 8); c.play('run');
      return;
    }
    // in range: strafe a little and shoot
    const l = dist || 1, sx = -dz / l * a.strafe, sz = dx / l * a.strafe;
    if (R() < dt * 0.4) a.strafe *= -1;
    c.walk(dt, sx * 1.2, sz * 1.2);
    c.face(Math.atan2(dx, dz), dt, 12); c.play('aim');
    if (c.fireCooldown <= 0 && a.t <= 0 && !g.player.dead) {
      if (c.clip[c.weapon] <= 0) { c.clip[c.weapon] = WEAPONS[c.weapon].mag; c.fireCooldown = 1.2; return; }
      const tv = target.vel ? Math.hypot(target.vel.x, target.vel.y !== undefined && target.vehicle ? target.vel.y : target.vel.z) : 0;
      const acc = clamp(o.accuracy - dist / 140 - tv / 30, 0.04, 0.7);
      const from = new THREE.Vector3(c.pos.x, c.pos.y + 1.45, c.pos.z);
      const aimAt = new THREE.Vector3(tp.x, (tp.y || 0) + (target.vehicle ? 0.9 : 1.2), tp.z);
      const miss = R() > acc ? 1.6 + R() * 2 : 0;
      aimAt.x += (R() - 0.5) * miss * 2; aimAt.y += (R() - 0.3) * miss; aimAt.z += (R() - 0.5) * miss * 2;
      this.fire(c, from, aimAt.sub(from).normalize());
      if (c.weapon === 'smg') { if (R() < 0.3) a.t = R.range(0.9, 1.8); } else a.t = R.range(0.8, 1.7);
    }
  }
}
export { wrapAngle };
