import { THREE, v3, clamp, damp, angleDiff } from './util.js';
import { G } from './g.js';
import { makeBody, makeHand, makeGear } from './assets.js';
import { lightFrom } from './look.js';

/** Hand planting for anyone not driven by real arms: controller players, and the thing pretending to be one. */
export class KnuckleWalk {
  constructor() { this.h = [-1, 1].map(s => ({ s, pos: v3(), from: v3(), to: v3(), t: 1, dur: 0.2, n: 0 })); this.last = -1; this.first = true; }
  update(dt, base, yaw, vel, floorAt, onPlant) {
    const sp = Math.hypot(vel.x, vel.z), f = v3(-Math.sin(yaw), 0, -Math.cos(yaw)), r = v3(Math.cos(yaw), 0, -Math.sin(yaw)), stride = clamp(0.32 + sp * 0.12, 0.32, 0.85);
    for (const h of this.h) {
      const rest = v3().copy(base).addScaledVector(r, h.s * 0.29).addScaledVector(f, 0.16); rest.x += vel.x * 0.10; rest.z += vel.z * 0.10; rest.y = floorAt(rest.x, rest.z) + 0.045;
      if (this.first) { h.pos.copy(rest); }
      const o = this.h[h.s < 0 ? 1 : 0], d = Math.hypot(rest.x - h.pos.x, rest.z - h.pos.z), air = base.y - rest.y > 1.35;
      if (air) { h.pos.lerp(v3(rest.x, base.y - 0.62, rest.z), 1 - Math.exp(-14 * dt)); h.t = 1; continue; }
      if (h.t >= 1 && o.t >= 0.55 && (d > stride * 0.62 || Math.abs(rest.y - h.pos.y) > 0.2) && (this.last !== h.s || d > stride)) { h.t = 0; h.from.copy(h.pos); h.dur = clamp(0.30 - sp * 0.035, 0.11, 0.30); this.last = h.s; }
      if (h.t < 1) {
        h.t = Math.min(1, h.t + dt / h.dur); h.to.copy(rest); const n = sp > 0.05 ? stride * 0.42 / sp : 0; h.to.x += vel.x * n; h.to.z += vel.z * n; const e = h.t * h.t * (3 - 2 * h.t);
        h.pos.lerpVectors(h.from, h.to, e); h.pos.y += Math.sin(Math.PI * h.t) * (0.10 + sp * 0.02); if (h.t >= 1) { h.pos.y = h.to.y; onPlant?.(h.pos, sp, h.s); }
      }
    }
    this.first = false;
  }
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a1 = v3(), a2 = v3(), a3 = v3();
const EYE = 1.735, ROLL = [new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), Math.PI / 2), new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -Math.PI / 2)];
export const MELEE_TILT = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), -0.72);

/** Puts an item model where a hand is holding it. Hand -z is where it points. */
export function placeHeld(obj, kind, pos, quat) { obj.position.copy(pos); obj.quaternion.copy(quat); if (kind === 'melee') obj.quaternion.multiply(MELEE_TILT); }

/** A legless explorer: a torso hung from the head, with two long arms solved to the hands. */
export class Avatar {
  constructor(look, name) {
    this.body = makeBody(look); this.hands = [makeHand(-1, look), makeHand(1, look)]; this.hands.forEach(h => h.root.scale.setScalar(1.16)); this.root = new THREE.Group(); this.root.add(this.body.root, this.hands[0].root, this.hands[1].root);
    this.yaw = 0; this.lean = 0.3; this.head = v3(0, 1, 0); this.headQ = new THREE.Quaternion(); this.hp = [v3(-0.3, 0, 0), v3(0.3, 0, 0)]; this.hq = [new THREE.Quaternion(), new THREE.Quaternion()]; this.held = [null, null]; this.heldName = ['', ''];
    this.rest = {}; this.dir = {}; const r = this.body.root; r.updateWorldMatrix(true, true);
    for (const n of ['chest', 'head', 'upperarmL', 'forearmL', 'handL', 'upperarmR', 'forearmR', 'handR']) this.rest[n] = this.body.bones[n].getWorldQuaternion(new THREE.Quaternion());
    const wp = n => this.body.bones[n].getWorldPosition(v3()); this.len = [];
    ['L', 'R'].forEach(s => { const A = wp('upperarm' + s), B = wp('forearm' + s), C = wp('hand' + s); this.dir['upperarm' + s] = B.clone().sub(A).normalize(); this.dir['forearm' + s] = C.clone().sub(B).normalize(); this.len.push([A.distanceTo(B), B.distanceTo(C)]); });
    if (name) this.tag = this.makeTag(name);
  }
  makeTag(name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '40px VT323'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.8)'; x.fillStyle = '#f2e9c4'; x.strokeText(name, 128, 44); x.fillText(name, 128, 44);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(0.5, 0.125, 1); this.root.add(s); return s;
  }
  setLook(l) { this.body.setLook(l); this.hands.forEach(h => h.setLook(l)); }
  hold(i, name) {
    if (this.heldName[i] === name) return; this.heldName[i] = name; if (this.held[i]) { this.root.remove(this.held[i].root); this.held[i] = null; }
    if (name) { try { const g = makeGear(name); this.held[i] = g; this.root.add(g.root); } catch { this.held[i] = null; } }
  }
  /** World bone aim: turn a bone so its rest direction points along dir. */
  aim(bone, dir) {
    const b = this.body.bones[bone]; q2.copy(this.body.root.quaternion); a3.copy(this.dir[bone]).applyQuaternion(q2); q1.setFromUnitVectors(a3, dir).multiply(q2).multiply(this.rest[bone]);
    b.parent.getWorldQuaternion(q2).invert(); b.quaternion.copy(q2.multiply(q1)); b.updateWorldMatrix(false, true);
  }
  update(dt, { eye = 0.9, down = false, melee = [false, false], showHead = true } = {}) {
    const e = new THREE.Euler().setFromQuaternion(this.headQ, 'YXZ'); const d = angleDiff(this.yaw, e.y); this.yaw += Math.abs(d) > 0.9 ? d * (1 - Math.exp(-9 * dt)) : d * (1 - Math.exp(-2.5 * dt));
    const want = down ? 1.35 : clamp(Math.acos(clamp((eye + 0.02) / 0.96, 0.2, 1)) + 0.14, 0.14, 1.2); this.lean = damp(this.lean, want, 8, dt);
    const r = this.body.root; r.quaternion.setFromEuler(new THREE.Euler(this.lean, this.yaw + Math.PI, 0, 'YXZ')); a1.set(0, 1.60, 0.0).applyQuaternion(r.quaternion); a2.set(0, EYE - 1.60, 0.07).applyQuaternion(q1.setFromEuler(new THREE.Euler(e.x * 0.6, e.y + Math.PI, 0, 'YXZ'))); r.position.copy(this.head).sub(a1).sub(a2); r.updateWorldMatrix(false, true);
    // the model faces +z, the game's heads face -z
    const hb = this.body.bones.head; q1.copy(this.headQ).multiply(q2.setFromAxisAngle(a3.set(0, 1, 0), Math.PI)).multiply(this.rest.head); hb.parent.getWorldQuaternion(q2).invert(); hb.quaternion.copy(q2.multiply(q1)); hb.scale.setScalar(showHead ? 1 : 0.001); hb.updateWorldMatrix(false, true);
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1, S = i === 0 ? 'R' : 'L';     // facing -z the model's left arm is on our right... so our left hand drives its right arm bones after the turn
      const bone = s < 0 ? 'L' : 'R', H = this.hands[i], p = this.hp[i], q = this.hq[i], held = this.held[i];
      H.root.quaternion.copy(q); if (!this.palm?.[i]) H.root.quaternion.multiply(ROLL[i]); a1.set(0, 0, 0.085).applyQuaternion(H.root.quaternion); H.root.position.copy(p).add(a1); H.update(dt);
      this.arm(bone, i, s, H.root.position);
      if (held) placeHeld(held.root, melee[i] ? 'melee' : 'gun', p, q);
    }
    if (this.tag) { this.tag.position.copy(this.head); this.tag.position.y += 0.38; }
    if (G.level) { const L = G.level; lightFrom(L, this.head.x, this.head.z, this.body.probe, dt); for (const h of this.hands) h.probe.copy(this.body.probe); for (const h of this.held) if (h) { h.probe.copy(this.body.probe); h.mats.forEach(m => { m.envMapIntensity = 0.12 + this.body.probe.g * 0.8; }); } }
  }
  arm(S, i, s, wrist) {
    const up = this.body.bones['upperarm' + S], A = up.getWorldPosition(v3()), [l1, l2] = this.len[S === 'L' ? 0 : 1], to = v3().subVectors(wrist, A), D = clamp(to.length(), 0.08, (l1 + l2) * 0.998); to.normalize();
    const c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), pole = v3(cy * s * 0.9 + sy * 0.45, 0.10, -sy * s * 0.9 + cy * 0.45), side = pole.addScaledVector(to, -pole.dot(to)).normalize();
    const E = v3().copy(A).addScaledVector(to, l1 * c).addScaledVector(side, l1 * Math.sqrt(1 - c * c)); this.aim('upperarm' + S, v3().subVectors(E, A).normalize()); const E2 = this.body.bones['forearm' + S].getWorldPosition(v3()); this.aim('forearm' + S, v3().subVectors(wrist, E2).normalize());
  }
  dispose() { this.root.removeFromParent(); this.root.traverse(o => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); this.body.mats.forEach(m => m.dispose()); }
}
