/*
 * A person in the world: the player's body, a pedestrian, a cop, a crew member.
 * Wraps a forged character (its clips: Idle, Walk, Run, Pistol, Punch, Drive,
 * Die, Cower) with movement, health, a weapon in the right hand, and a brain
 * slot (`ai`) the AI systems fill in.
 */
import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/util.js';

const CLIP = { idle: 'Idle', walk: 'Walk', run: 'Run', sprint: 'Run', aim: 'Pistol', punch: 'Punch', drive: 'Drive', die: 'Die', cower: 'Cower', cover: 'Take cover' };
export const WEAPONS = {
  fists: { name: 'Fists', dmg: 14, range: 1.6, rate: 0.5, melee: true },
  pistol: { name: 'P9 Compact', dmg: 34, range: 90, rate: 0.28, mag: 15, spread: 0.012, model: 'pistol', sound: 'pistol' },
  smg: { name: 'K-7 SMG', dmg: 19, range: 70, rate: 0.085, mag: 30, spread: 0.028, auto: true, model: 'smg', sound: 'smg' }
};

export class Character {
  constructor(game, type, x, z, opts = {}) {
    this.game = game; this.type = type;
    const inst = game.assets.character(type, { tint: opts.tint });
    Object.assign(this, { root: inst.root, mesh: inst.mesh, bones: inst.bones, rig: inst.rig, mixer: inst.mixer, height: inst.height });
    this.actions = {};
    for (const c of inst.clips) this.actions[c.name] = this.mixer.clipAction(c);
    this.group = new THREE.Group();
    this.group.add(this.root);
    game.scene.add(this.group);
    this.pos = new THREE.Vector3(x, game.world.groundAt(x, z), z);
    this.vel = new THREE.Vector3();
    this.heading = opts.heading || 0;
    this.radius = 0.35;
    this.maxHealth = opts.health || 100; this.health = this.maxHealth; this.armor = opts.armor || 0;
    this.dead = false; this.deadTime = 0;
    this.anim = null; this.animSpeed = 1;
    this.weapon = 'fists'; this.ammo = { pistol: 0, smg: 0 }; this.clip = { pistol: 0, smg: 0 };
    this.fireCooldown = 0; this.punchTime = 0;
    this.vehicle = null; this.ai = null;
    this.onGround = true; this.vy = 0;
    this.faction = opts.faction || 'civ';
    this.name = opts.name || type;
    this.damageScale = 1;
    this.inWater = 0;
    this.weaponMesh = null;
    this.play('idle');
    this.sync();
  }
  play(name, { fade = 0.2, speed = 1, once = false } = {}) {
    const clipName = CLIP[name] || name;
    const a = this.actions[clipName];
    if (!a) return;
    a.timeScale = speed;
    if (this.anim === name) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.enabled = true; a.setEffectiveWeight(1);
    a.play();
    const prev = this.current;
    if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
    this.current = a; this.anim = name;
  }
  setAnimSpeed(s) { if (this.current) this.current.timeScale = s; }

  equip(w) {
    this.weapon = w;
    if (this.weaponMesh) { this.weaponMesh.parent && this.weaponMesh.parent.remove(this.weaponMesh); this.weaponMesh = null; }
    const W = WEAPONS[w];
    if (W && W.model && this.rig.handR) {
      const m = this.game.assets.prop(W.model);
      // the hand bone points down the forearm at rest (local -Y); the gun's muzzle (+Z) goes that way, its top (+Y) to local +Z
      m.rotation.set(Math.PI / 2, 0, 0);
      m.position.set(0.0, -0.075, 0.012);
      this.rig.handR.add(m);
      this.weaponMesh = m;
    }
  }
  get muzzle() {
    if (this.weaponMesh) { const v = new THREE.Vector3(0, 0.04, W_LEN[this.weapon] || 0.15); return this.weaponMesh.localToWorld(v); }
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.4, this.pos.z);
  }
  get eye() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.92, this.pos.z); }
  get forward() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }

  // move with a desired velocity (m/s, world x/z); handles ground, walls and water
  walk(dt, vx, vz) {
    const w = this.game.world;
    const blend = this.onGround ? 12 : 2;
    this.vel.x = damp(this.vel.x, vx, blend, dt); this.vel.z = damp(this.vel.z, vz, blend, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const c = w.collide(nx, nz, this.radius, this.pos.y);
    nx = c.x; nz = c.z;
    // vehicles are solid too
    for (const v of this.game.vehiclesNear(nx, nz, 6)) {
      if (v === this.vehicle) continue;
      const r = v.pushOut(nx, nz, this.radius);
      if (r) { nx = r.x; nz = r.z; }
    }
    const g = w.groundAt(nx, nz, this.pos.y);
    if (g > this.pos.y + 0.55 && this.onGround) { nx = this.pos.x; nz = this.pos.z; }     // a step too high: stop
    this.pos.x = nx; this.pos.z = nz;
    const ground = w.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y > ground + 0.05 || this.vy > 0) {
      this.vy -= 22 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; this.onGround = true; } else this.onGround = false;
    } else { this.pos.y = damp(this.pos.y, ground, 20, dt); this.onGround = true; this.vy = 0; }
    // water: float at the surface and swim slowly
    const sea = -1.6;
    if (this.pos.y < sea - 0.9) { this.pos.y = sea - 0.9; this.inWater += dt; this.vy = 0; this.onGround = true; } else this.inWater = 0;
  }
  face(target, dt, rate = 10) { this.heading = dampAngle(this.heading, target, rate, dt); }
  jump() { if (this.onGround && !this.inWater) { this.vy = 6.2; this.onGround = false; } }

  damage(amount, from, kind = 'bullet') {
    if (this.dead) return;
    amount *= this.damageScale;
    if (this.armor > 0) { const a = Math.min(this.armor, amount * 0.7); this.armor -= a; amount -= a; }
    this.health -= amount;
    this.lastHit = { from, t: this.game.time, kind };
    if (this.ai && this.ai.onHurt) this.ai.onHurt(from, kind);
    if (this.health <= 0) this.die(from, kind);
    else if (this === this.game.player.body) this.game.hud.flashHurt();
  }
  die(from, kind) {
    if (this.dead) return;
    this.dead = true; this.health = 0; this.deadTime = 0;
    this.play('die', { once: true, fade: 0.1 });
    if (this.weaponMesh) this.weaponMesh.visible = false;
    this.game.onDeath(this, from, kind);
  }
  update(dt) {
    if (this.dead) this.deadTime += dt;
    this.fireCooldown -= dt; this.punchTime -= dt;
    this.mixer.update(dt);
    this.sync();
  }
  sync() {
    if (this.seatedIn) return;                  // riding in a car: the car carries the group
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
  }
  setVisible(v) { this.group.visible = v; }
  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    this.mixer.stopAllAction();
    if (this.mesh.material !== this.game.assets.tpl[this.type].mesh.material) this.mesh.material.dispose();
  }
}
const W_LEN = { pistol: 0.15, smg: 0.29 };
export { wrapAngle, clamp };
