/*
 * The player: whichever of the three is being played. On foot (walk, run,
 * sprint, jump, aim, shoot, punch), in cars (enter, steal, drive, drift, the
 * radio), the camera that follows, and each character's ability.
 */
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, wrapAngle, R } from '../core/util.js';
import { WEAPONS } from '../entities/character.js';

export const ABILITIES = {
  dez: { name: 'Slipstream', dur: 6, cool: 35, desc: 'Nitro on any car you drive: more power, higher top speed.' },
  sol: { name: 'Scanner', dur: 12, cool: 45, desc: 'Marks every cop and enemy through walls, and you shake the police almost twice as fast.' },
  teo: { name: 'Bulwark', dur: 12, cool: 50, desc: 'Shrugs off 70% of damage; every punch puts someone on the floor.' }
};

export class Player {
  constructor(game) {
    this.game = game; this.id = null; this.body = null; this.vehicle = null;
    this.yaw = 0; this.pitch = 0.18; this.dist = 4.4; this.aiming = false; this.lookT = 0; this.camPos = new THREE.Vector3();
    this.ability = { charge: 1, active: false, t: 0 };
    this.money = 0; this.dead = false;
    this.camMode = 0;
  }
  get position() { return this.vehicle ? this.vehicle.pos : this.body.pos; }
  get target() { const v = this.vehicle; return v ? { pos: v.pos, vel: v.vel, vehicle: v, character: this.body } : { pos: this.body.pos, vel: this.body.vel, character: this.body }; }
  possess(id, body) {
    this.id = id; this.body = body; body.isPlayer = true; body.faction = 'player'; body.ai = null;
    this.vehicle = body.vehicle || null; this.dead = false;
    this.yaw = body.heading; this.ability = { charge: 1, active: false, t: 0 };
  }

  update(dt, input) {
    const g = this.game, b = this.body;
    if (!b || this.dead) return;
    // the ability (C)
    const A = ABILITIES[this.id], ab = this.ability;
    if (ab.active) {
      ab.t -= dt;
      if (this.id === 'dez' && this.vehicle) this.vehicle.boost = Math.max(this.vehicle.boost, 0.2);
      if (ab.t <= 0) { ab.active = false; this.endAbility(); }
    } else ab.charge = Math.min(1, ab.charge + dt / A.cool);
    if (input.pressed('ability') && !ab.active && ab.charge >= 1) {
      if (this.id === 'dez' && !this.vehicle) g.hud.toast('Slipstream needs a car', 'info');
      else { ab.active = true; ab.t = A.dur; ab.charge = 0; this.startAbility(); g.hud.toast(A.name + '!', 'ability'); g.audio.swoosh(); }
    }
    if (this.vehicle) this.drive(dt, input); else this.onFoot(dt, input);
  }
  startAbility() { const b = this.body; if (this.id === 'teo') { b.damageScale = 0.3; b.heavyHands = true; } }
  endAbility() { const b = this.body; b.damageScale = 1; b.heavyHands = false; }

  onFoot(dt, input) {
    const g = this.game, b = this.body;
    this.yaw -= input.lookX; this.pitch = clamp(this.pitch + input.lookY, -0.65, 1.05);
    const m = input.move(), mag = Math.hypot(m.x, m.y);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    const hasGun = b.weapon !== 'fists';
    this.aiming = input.down('aim') && hasGun;
    let speed = 0;
    if (mag > 0.05) speed = (input.usingPad && mag < 0.6) ? 1.7 : input.down('sprint') && !this.aiming ? 6.8 : 4.2;
    if (b.inWater) speed = Math.min(speed, 1.6);
    if (this.aiming) speed = Math.min(speed, 1.8);
    if (b.punchTime > 0.15) speed *= 0.2;
    const dx = (fx * m.y + rx * m.x), dz = (fz * m.y + rz * m.x), dl = Math.hypot(dx, dz) || 1;
    b.walk(dt, dx / dl * speed * Math.min(1, mag * 1.4), dz / dl * speed * Math.min(1, mag * 1.4));
    if (this.aiming) b.face(this.yaw, dt, 18);
    else if (speed > 0) b.face(Math.atan2(dx, dz), dt, 10);
    if (input.pressed('jump')) b.jump();
    // animation
    if (b.punchTime > 0) { /* the punch plays out */ }
    else if (this.aiming) b.play('aim');
    else if (b.inWater) { b.play('walk'); b.setAnimSpeed(0.6); }
    else if (speed > 5) { b.play('run'); b.setAnimSpeed(1.45); }
    else if (speed > 3) { b.play('run'); b.setAnimSpeed(1.05); }
    else if (speed > 0.3) { b.play('walk'); b.setAnimSpeed(speed / 1.25); }
    else b.play('idle');
    // weapons
    if (input.pressed('nextWeapon') || input.wheelDelta > 0) this.cycleWeapon(1);
    if (input.pressed('prevWeapon') || input.wheelDelta < 0) this.cycleWeapon(-1);
    if (input.pressed('reload')) g.combat.reload(b);
    const W = WEAPONS[b.weapon];
    const wantFire = W.auto ? input.down('fire') : input.pressed('fire');
    if (wantFire && b.fireCooldown <= 0 && !g.ui.modal) {
      if (W.melee || (!this.aiming && !hasGun)) g.combat.punch(b);
      else {
        if (!this.aiming) b.face(this.yaw, 1, 1);
        // where the crosshair points: trace from the camera, then shoot from the gun at that point
        const cam = g.camera, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
        const hit = g.combat.trace(cam.position.clone(), dir, 200, b);
        const from = new THREE.Vector3(b.pos.x, b.pos.y + 1.45, b.pos.z);
        g.combat.fire(b, from, hit.point.clone().sub(from).normalize());
        b.play('aim'); this.lastShot = g.time;
        g.input.rumble(0.2, 0.4, 60);
      }
    }
    // aiming a gun at a cop is a crime too
    if (this.aiming && hasGun && R() < dt * 0.5) for (const c of g.police.cops) if (!c.dead && c.pos.distanceTo(b.pos) < 25) { g.police.crime('aimCop', b.pos, { direct: true }); break; }
    // cars: get in (or steal one)
    if (input.pressed('enter')) this.tryEnter();
  }
  cycleWeapon(d) {
    const b = this.body, have = ['fists', ...['pistol', 'smg'].filter((w) => b.ammo[w] + b.clip[w] > 0)];
    const i = have.indexOf(b.weapon);
    b.equip(have[(i + d + have.length) % have.length]);
    this.game.audio.blip(660);
  }
  tryEnter() {
    const g = this.game, b = this.body;
    const best = g.enterableCar(b);
    if (!best) return;
    if (best.mode === 'traffic' || (best.mode === 'free' && best.driverType)) {
      // a jacking: the driver is pulled out and runs
      g.traffic.release(best);
      const l = best.right.multiplyScalar(-1);
      g.peds.ejected(best.driverType || 'ped_m', best.pos.x + l.x * 2.2, best.pos.z + l.y * 2.2, b.pos, best.unseat());
      best.driverType = null;
      g.police.crime('jack', b.pos);
    } else if (best.mode === 'pursuit') {
      g.police.crime('jack', b.pos, { direct: true }); g.police.cruisers = g.police.cruisers.filter((v) => v !== best); best.sirenOn = false;
      const cop = best.unseat(); if (cop) { const l = best.right.multiplyScalar(-1); g.police.adoptCop(cop, best.pos.x + l.x * 2.2, best.pos.z + l.y * 2.2); }
    } else if (best.seated) { const d = best.unseat(); if (d) d.dispose(); }
    this.enter(best);
  }
  enter(v) {
    const b = this.body;
    this.vehicle = v; b.vehicle = v; v.mode = 'player'; v.driver = b; v.keep = true; v.driverType = null;
    v.seat(b);
    this.yaw = v.heading;
    this.game.audio.blip(520);
    this.game.onEnterVehicle(v);
  }
  exit() {
    const g = this.game, v = this.vehicle, b = this.body;
    if (!v) return;
    const l = new THREE.Vector2(Math.cos(v.heading), -Math.sin(v.heading));    // the car's left (driver's side)
    for (const s of [1, -1]) {
      const x = v.pos.x + l.x * 1.6 * s, z = v.pos.z + l.y * 1.6 * s, c = g.world.collide(x, z, 0.4, v.pos.y);
      if (!c.hit) { b.pos.set(x, g.world.groundAt(x, z, v.pos.y + 1), z); break; }
      b.pos.set(v.pos.x, v.pos.y + 1.8, v.pos.z);
    }
    b.heading = v.heading; b.vel.set(0, 0, 0);
    v.unseat();
    v.mode = 'parked'; v.driver = null; b.vehicle = null; this.vehicle = null;
    b.setVisible(true); b.play('idle', { fade: 0.15 });
    this.yaw = v.heading;
    g.onExitVehicle(v);
  }

  drive(dt, input) {
    const g = this.game, v = this.vehicle;
    const d = input.drive();
    v.throttle = d.throttle;
    v.drive(dt, { throttle: d.throttle, brake: d.brake, steer: d.steer, handbrake: input.down('handbrake') });
    if (Math.abs(input.lookX) + Math.abs(input.lookY) > 0.002) this.lookT = 1.6;
    this.lookT -= dt;
    this.yaw -= input.lookX; this.pitch = clamp(this.pitch + input.lookY, -0.3, 0.9);
    if (this.lookT <= 0) { this.yaw = dampAngle(this.yaw, v.speed < -2 ? v.heading + Math.PI : v.heading, 3.5, dt); this.pitch = damp(this.pitch, 0.16, 2, dt); }
    if (input.pressed('horn')) g.audio.horn();
    if (input.pressed('radio')) g.radioNext();
    if (input.pressed('radioOff')) g.radioOff();
    if (input.pressed('enter') && Math.abs(v.speed) < 9) this.exit();
    // drive-by: aim (right mouse) and fire to the side
    const b = this.body;
    if (input.down('aim') && b.weapon !== 'fists' && b.fireCooldown <= 0 && (WEAPONS[b.weapon].auto ? input.down('fire') : input.pressed('fire'))) {
      const dir = new THREE.Vector3(); g.camera.getWorldDirection(dir);
      const from = new THREE.Vector3(v.pos.x, v.pos.y + 1.3, v.pos.z);
      const hit = g.combat.trace(g.camera.position.clone(), dir, 150, b);
      b.pos.copy(from); g.combat.fire(b, from, hit.point.clone().sub(from).normalize());
    }
    b.pos.copy(v.pos);
  }

  // the camera: an orbit behind the character, over the shoulder when aiming, a chase cam in cars
  updateCamera(dt, cam) {
    const g = this.game;
    const v = this.vehicle;
    let target, dist, height, fov = 62, side = 0;
    if (v) {
      const sp = Math.abs(v.speed);
      target = new THREE.Vector3(v.pos.x, v.pos.y + 1.4, v.pos.z);
      dist = [7.4, 11, 4.8][this.camMode] + sp * 0.045; height = 1.2; fov = 62 + Math.min(14, sp * 0.3) + (v.boost > 0 ? 8 : 0);
    } else {
      const b = this.body;
      target = new THREE.Vector3(b.pos.x, b.pos.y + 1.55, b.pos.z);
      dist = this.aiming ? 1.9 : [4.2, 6.2, 2.9][this.camMode]; height = 0; side = this.aiming ? 0.62 : 0.35; fov = this.aiming ? 50 : 60;
    }
    this.dist = damp(this.dist, dist, 6, dt);
    const cp = Math.cos(this.pitch), dir = new THREE.Vector3(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const pivot = target.clone().addScaledVector(right, side); pivot.y += height * 0.5;
    // pull in so a wall or the ground never comes between camera and player
    let d = this.dist;
    for (let s = 0.6; s <= this.dist; s += 0.35) {
      const p = pivot.clone().addScaledVector(dir, -s);
      if (p.y < g.world.groundAt(p.x, p.z, p.y) + 0.3 || insideBox(g.world, p)) { d = Math.max(0.6, s - 0.4); break; }
    }
    const want = pivot.clone().addScaledVector(dir, -d);
    if (v) want.y += height;
    this.camPos.lerp(want, 1 - Math.exp(-(v ? 14 : 22) * dt));
    if (this.camPos.distanceTo(want) > 30) this.camPos.copy(want);
    cam.position.copy(this.camPos);
    cam.lookAt(pivot.clone().addScaledVector(dir, 10));
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); }
  }
}
function insideBox(w, p) {
  const l = w.cellList(p.x, p.z); if (!l) return false;
  for (const c of l) if (c.type === 'box' && c.tall && p.x > c.x0 - 0.2 && p.x < c.x1 + 0.2 && p.z > c.z0 - 0.2 && p.z < c.z1 + 0.2 && p.y < c.top) return true;
  return false;
}
export { lerp, wrapAngle };
