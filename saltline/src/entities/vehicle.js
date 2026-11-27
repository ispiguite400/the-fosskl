/*
 * Cars: a forged body and four forged wheels, with arcade physics that drift.
 * The same class drives the player's car (input), police pursuit (steering
 * toward a target) and traffic (a kinematic rail along a lane, until something
 * knocks it off, when it becomes a physical car).
 */
import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/util.js';
import { PAINTS } from './assets.js';

export const CAR_TYPES = {
  sedan: { model: 'sedan', label: 'Mareva Sedan', maxSpeed: 44, accel: 10, brake: 22, grip: 7.5, steer: 0.62, wb: 2.78, wx: 0.79, wf: 1.42, wr: -1.36, wheel: 1, len: 4.7, wid: 1.9, mass: 1400, health: 100, tail: [[0.68, 0.82, -2.33], [-0.68, 0.82, -2.33]], seat: [0.4, 0.16, -0.22] },
  coupe: { model: 'coupe', label: 'Vela GT', maxSpeed: 66, accel: 16, brake: 28, grip: 9.5, steer: 0.6, wb: 2.7, wx: 0.83, wf: 1.38, wr: -1.32, wheel: 1.03, len: 4.6, wid: 1.95, mass: 1300, health: 90, tail: [[0.5, 0.8, -2.26], [-0.5, 0.8, -2.26]], seat: [0.42, 0.0, -0.42] },
  van: { model: 'van', label: 'Delivery Van', maxSpeed: 34, accel: 7.5, brake: 18, grip: 6.5, steer: 0.55, wb: 3.15, wx: 0.86, wf: 1.6, wr: -1.55, wheel: 1.05, len: 5.1, wid: 2.0, mass: 2300, health: 170, tail: [[0.9, 0.95, -2.5], [-0.9, 0.95, -2.5]], seat: [0.48, 0.55, 1.15] },
  cruiser: { model: 'cruiser', label: 'Police Cruiser', maxSpeed: 56, accel: 13.5, brake: 26, grip: 9, steer: 0.6, wb: 2.9, wx: 0.8, wf: 1.48, wr: -1.42, wheel: 1, len: 5.0, wid: 1.93, mass: 1700, health: 140, police: true, tail: [[0.69, 0.83, -2.43], [-0.69, 0.83, -2.43]], seat: [0.42, 0.17, -0.24] }
};

export class Vehicle {
  constructor(game, kind, x, z, heading = 0, opts = {}) {
    this.game = game; this.kind = kind; this.T = CAR_TYPES[kind];
    this.paint = opts.paint || (kind === 'cruiser' ? null : 'silver');
    this.group = new THREE.Group();
    this.body = game.assets.carBody(this.T.model, this.paint ? PAINTS[this.paint] : null);
    this.group.add(this.body);
    this.wheels = [];
    const T = this.T;
    for (const [wx, wz] of [[T.wx, T.wf], [-T.wx, T.wf], [T.wx, T.wr], [-T.wx, T.wr]]) {
      const pivot = new THREE.Group(); pivot.position.set(wx, 0.34 * T.wheel, wz);
      const w = game.assets.prop('wheel'); w.scale.setScalar(T.wheel);
      if (wx < 0) w.rotation.y = Math.PI;          // the rim's face points outward on both sides
      const spin = new THREE.Group(); spin.add(w); pivot.add(spin);
      this.group.add(pivot); this.wheels.push({ pivot, spin, front: wz > 0, side: Math.sign(wx) });
    }
    // brake lights and (for police) the light bar, as glowing quads
    this.tailMat = new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0 });
    for (const [tx, ty, tz] of T.tail) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.1), this.tailMat); q.position.set(tx, ty, tz); q.rotation.y = Math.PI; this.group.add(q); }
    this.headMat = new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 0 });
    for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.12), this.headMat); q.position.set(0.62 * s, 0.74, T.len / 2 + 0.02); this.group.add(q); }
    if (T.police) {
      this.sirenR = new THREE.MeshBasicMaterial({ color: '#ff2020' }); this.sirenB = new THREE.MeshBasicMaterial({ color: '#2050ff' });
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.26), this.sirenR); r.position.set(-0.3, 1.59, -0.15);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.26), this.sirenB); b.position.set(0.3, 1.59, -0.15);
      this.group.add(r, b); this.sirenOn = false;
    }
    game.scene.add(this.group);
    this.pos = new THREE.Vector3(x, game.world.groundAt(x, z), z);
    this.heading = heading; this.vel = new THREE.Vector2(); this.yawRate = 0; this.vy = 0;
    this.speed = 0; this.slip = 0; this.throttle = 0; this.steer = 0; this.health = T.health; this.wrecked = false; this.wreckTime = 0;
    this.driver = null; this.mode = opts.mode || 'parked';      // 'parked' | 'player' | 'traffic' | 'pursuit' | 'free'
    this.pitch = 0; this.roll = 0; this.wheelSpin = 0; this.braking = 0;
    this.boost = 0; this.sinking = 0;
    this.lane = null;     // traffic rail state
    this.radius = T.wid / 2;
    this.id = Vehicle.next = (Vehicle.next || 0) + 1;
    this.sync();
  }
  // someone at the wheel: parented to the car, playing the forged Drive clip
  seat(ch) {
    if (this.seated && this.seated !== ch) this.unseat();
    this.seated = ch; ch.seatedIn = this;
    this.group.add(ch.group);
    ch.group.position.fromArray(this.T.seat); ch.group.rotation.set(0, 0, 0);
    ch.setVisible(true); ch.play('drive', { fade: 0.05 });
    if (ch.weaponMesh) ch.weaponMesh.visible = false;
  }
  unseat() {
    const ch = this.seated; if (!ch) return null;
    this.seated = null; ch.seatedIn = null;
    this.game.scene.add(ch.group);
    if (ch.weaponMesh) ch.weaponMesh.visible = !ch.dead;
    return ch;
  }
  get forward() { return new THREE.Vector2(Math.sin(this.heading), Math.cos(this.heading)); }
  get right() { return new THREE.Vector2(-Math.cos(this.heading), Math.sin(this.heading)); }
  // three circles along the car's length stand in for its box
  circles() {
    const f = this.forward, l = this.T.len / 2 - this.radius * 0.8;
    return [[this.pos.x + f.x * l, this.pos.z + f.y * l], [this.pos.x, this.pos.z], [this.pos.x - f.x * l, this.pos.z - f.y * l]];
  }
  pushOut(x, z, r) {
    for (const [cx, cz] of this.circles()) {
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), m = r + this.radius;
      if (d < m && d > 1e-4) return { x: cx + dx / d * m, z: cz + dz / d * m, nx: dx / d, nz: dz / d };
    }
    return null;
  }

  // physical driving: input = { throttle 0..1, brake 0..1, steer -1..1 (+ right), handbrake bool }
  drive(dt, input) {
    const T = this.T, w = this.game.world;
    if (this.wrecked) input = { throttle: 0, brake: 0.6, steer: 0, handbrake: true };
    const f = this.forward, r = this.right;
    let vf = this.vel.x * f.x + this.vel.y * f.y, vr = this.vel.x * r.x + this.vel.y * r.y;
    const boostK = this.boost > 0 ? 1.6 : 1;
    const top = T.maxSpeed * boostK * (this.health < 30 ? 0.6 : 1);
    const onGround = this.pos.y <= w.groundAt(this.pos.x, this.pos.z, this.pos.y) + 0.25;
    if (onGround && !this.sinking) {
      if (input.throttle > 0) vf += T.accel * boostK * input.throttle * dt * Math.max(0.05, 1 - Math.max(0, vf) / top);
      if (input.brake > 0) {
        if (vf > 0.8) vf -= T.brake * input.brake * dt;
        else vf = Math.max(-13, vf - T.accel * 0.7 * input.brake * dt);
      }
      vf -= vf * (0.08 + (input.throttle ? 0 : 0.25)) * dt + Math.sign(vf) * Math.min(Math.abs(vf), 0.6 * dt);
      // steering: less lock at speed; the handbrake lets the tail step out
      this.steer = damp(this.steer, input.steer, 7, dt);
      const lock = T.steer / (1 + Math.abs(vf) / 22);
      let yaw = vf / T.wb * Math.tan(this.steer * lock);
      const grip = input.handbrake ? 1.4 : T.grip * (1 - this.game.sky.wet * 0.25);
      if (input.handbrake) { yaw *= 1.45; vf -= vf * 0.6 * dt; }
      this.yawRate = damp(this.yawRate, yaw, input.handbrake ? 4 : 10, dt);
      vr *= Math.exp(-grip * dt);
      this.braking = input.brake > 0 && vf > 0.5 ? 1 : 0;
    } else { this.yawRate *= 0.99; }
    this.heading = wrapAngle(this.heading - this.yawRate * dt);
    const f2 = this.forward, r2 = this.right;
    this.vel.set(f2.x * vf + r2.x * vr, f2.y * vf + r2.y * vr);
    this.speed = vf; this.slip = Math.abs(vr);
    this.integrate(dt);
  }

  integrate(dt) {
    const w = this.game.world;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.y * dt;
    // buildings, lamp posts, trees
    let impact = 0;
    for (const [cx, cz] of this.circles()) {
      const c = w.collide(cx, cz, this.radius, this.pos.y);
      if (c.hit) {
        const dx = c.x - cx, dz = c.z - cz;
        this.pos.x += dx; this.pos.z += dz;
        const vn = this.vel.x * c.nx + this.vel.y * c.nz;
        if (vn < 0) { this.vel.x -= 1.25 * vn * c.nx; this.vel.y -= 1.25 * vn * c.nz; impact = Math.max(impact, -vn); this.yawRate *= 0.5; }
      }
    }
    if (impact > 5) this.hurt(impact * 1.6, null, 'crash');
    // the ground: follow it, fly off crests, sink in the sea
    const g = w.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y > g + 0.3) { this.vy -= 22 * dt; this.pos.y += this.vy * dt; if (this.pos.y < g) { if (this.vy < -9) this.hurt(-this.vy * 1.5, null, 'crash'); this.pos.y = g; this.vy = 0; } }
    else { const ny = damp(this.pos.y, g, 18, dt); this.vy = (ny - this.pos.y) / Math.max(dt, 1e-3) * 0.7; this.pos.y = ny; }
    if (g < -2.4 && this.pos.y < -1.2) {
      this.sinking += dt; this.vel.multiplyScalar(Math.exp(-2 * dt)); this.pos.y = Math.max(g, -1.6 - this.sinking * 0.6);
      if (this.sinking > 1.5 && !this.wrecked) this.wreck(true);
    }
    // pitch and roll from the ground under the wheels
    const f = this.forward, r = this.right, L = this.T.len * 0.4, Wd = this.T.wid * 0.4;
    const hf = w.groundAt(this.pos.x + f.x * L, this.pos.z + f.y * L, this.pos.y), hb = w.groundAt(this.pos.x - f.x * L, this.pos.z - f.y * L, this.pos.y);
    const hr = w.groundAt(this.pos.x + r.x * Wd, this.pos.z + r.y * Wd, this.pos.y), hl = w.groundAt(this.pos.x - r.x * Wd, this.pos.z - r.y * Wd, this.pos.y);
    const lean = clamp(this.yawRate * this.speed * 0.006, -0.06, 0.06);
    this.pitch = damp(this.pitch, Math.atan2(hf - hb, L * 2) - this.braking * 0.02, 10, dt);
    this.roll = damp(this.roll, Math.atan2(hr - hl, Wd * 2) + lean, 10, dt);
  }

  hurt(amount, from, kind) {
    if (this.wrecked) return;
    this.health -= amount;
    this.lastHit = { from, kind, t: this.game.time };
    if (kind === 'crash') this.game.audio && this.game.audio.crash(Math.min(1, amount / 40), this.pos);
    if (this.health <= 0) this.wreck();
  }
  wreck(drowned) {
    if (this.wrecked) return;
    this.wrecked = true; this.health = 0; this.wreckTime = 0; this.drowned = !!drowned;
    this.body.material = this.body.material.clone(); this.body.material.color.setScalar(0.28);
    this.game.onVehicleWrecked(this);
  }

  // traffic: the car rides its lane (set by the traffic system), wheels turning
  rail(dt, x, z, heading, speed) {
    this.vel.set((x - this.pos.x) / Math.max(dt, 1e-3), (z - this.pos.z) / Math.max(dt, 1e-3));
    this.pos.x = x; this.pos.z = z; this.heading = heading; this.speed = speed;
    this.pos.y = this.game.world.groundAt(x, z, this.pos.y + 1);
    this.yawRate = 0; this.pitch = damp(this.pitch, 0, 6, dt); this.roll = damp(this.roll, 0, 6, dt);
  }

  update(dt, night) {
    if (this.boost > 0) this.boost -= dt;
    if (this.wrecked) {
      this.wreckTime += dt;
      if (this.wreckTime < 6 && !this.drowned && Math.random() < dt * 20) this.game.fx.smoke(this.pos.x, this.pos.y + 1.2, this.pos.z, true);
      if (!this.exploded && this.wreckTime > 4 && !this.drowned) { this.exploded = true; this.game.explode(this.pos.x, this.pos.y + 0.8, this.pos.z, this); }
    } else if (this.health < 35 && Math.random() < dt * 8) this.game.fx.smoke(this.pos.x + this.forward.x * this.T.len * 0.35, this.pos.y + 1.1, this.pos.z + this.forward.y * this.T.len * 0.35, false);
    // a driver who is not the player animates here, and only near the camera
    const d = this.seated;
    if (d && !d.isPlayer) {
      d.group.visible = !this.exploded;
      if (this.game.camera.position.distanceTo(this.pos) < 90) d.mixer.update(dt);
    }
    this.wheelSpin += this.speed * dt / (0.34 * this.T.wheel);
    for (const w of this.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      w.pivot.rotation.y = w.front ? -this.steer * this.T.steer * 0.8 : 0;
    }
    this.tailMat.opacity = Math.max(this.braking ? 0.95 : 0, night ? 0.45 : 0);
    this.headMat.opacity = night && !this.wrecked && this.mode !== 'parked' ? 0.95 : 0;
    if (this.T.police) {
      const on = this.sirenOn && !this.wrecked, ph = Math.floor(this.game.time * 6) % 2;
      this.sirenR.color.set(on && ph ? '#ff3030' : '#401010'); this.sirenB.color.set(on && !ph ? '#3060ff' : '#101840');
    }
    this.sync();
  }
  sync() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, 0, 0);
    this.group.rotateY(this.heading); this.group.rotateX(-this.pitch); this.group.rotateZ(-this.roll);   // roll > 0: the right side (-X) up
  }
  dispose() {
    if (this.seated && !this.seated.isPlayer) { const d = this.seated; this.seated = null; d.dispose(); }
    this.game.scene.remove(this.group);
    this.body.material.dispose();
    this.tailMat.dispose(); this.headMat.dispose();
  }
}
