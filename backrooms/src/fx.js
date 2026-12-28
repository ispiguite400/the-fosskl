import { THREE, v3, rand } from './util.js';
import { G } from './g.js';
import { makeGear } from './assets.js';

/** Muzzle flash, camera flash, sparks, dust, tracers, bullet marks and spent brass. All pooled. */
class FX {
  init(scene) {
    this.light = new THREE.PointLight(0xffffff, 0, 24, 1.7); this.light.position.set(0, 1, 0); scene.add(this.light); this.lv = 0; this.lk = 10;
    const N = this.N = 260, g = new THREE.BufferGeometry(); this.pp = new Float32Array(N * 3).fill(-99); this.pc = new Float32Array(N * 3); this.pv = Array.from({ length: N }, () => ({ v: v3(), life: 0, max: 1, g: 0, c: [1, 1, 1] })); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.pc, 3)); this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.points.frustumCulled = false; scene.add(this.points);
    const lg = new THREE.BufferGeometry(); this.tp = new Float32Array(16 * 6); lg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3)); this.tracers = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); this.tracers.frustumCulled = false; scene.add(this.tracers); this.tl = new Float32Array(16); this.ti = 0;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.3, 'rgba(10,8,6,.9)'); gr.addColorStop(0.5, 'rgba(60,50,40,.35)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.09), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 80); this.marks.count = 0; this.marks.frustumCulled = false; this.mi = 0; scene.add(this.marks);
    const fl = document.createElement('canvas'); fl.width = fl.height = 128; const f = fl.getContext('2d'); f.translate(64, 64); for (let i = 0; i < 9; i++) { f.rotate(rand(0.5, 0.9)); const q = f.createLinearGradient(0, 0, 60, 0); q.addColorStop(0, 'rgba(255,190,90,.75)'); q.addColorStop(0.4, 'rgba(255,130,30,.32)'); q.addColorStop(1, 'rgba(255,90,10,0)'); f.fillStyle = q; f.beginPath(); f.moveTo(0, -7); f.quadraticCurveTo(26, -4, rand(28, 62), 0); f.quadraticCurveTo(26, 4, 0, 7); f.fill(); } const core = f.createRadialGradient(0, 0, 0, 0, 0, 24); core.addColorStop(0, 'rgba(255,244,214,1)'); core.addColorStop(0.35, 'rgba(255,190,90,.6)'); core.addColorStop(1, 'rgba(255,110,20,0)'); f.fillStyle = core; f.beginPath(); f.arc(0, 0, 24, 0, 7); f.fill();
    this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fl), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.muzzle.visible = false; scene.add(this.muzzle); this.mt = 0;
    this.loose = []; this.scene = scene;
  }
  flash(pos, k = 1) { this.light.color.set(0xeaf2ff); this.light.position.copy(pos); this.lv = 95 * k; this.lk = 9; this.light.intensity = this.lv; }
  shot(pos, dir, size = 1) { if (this.lk !== 9 || this.lv < 5) { this.light.color.set(0xffb45a); this.light.position.copy(pos).addScaledVector(dir, 0.15); this.lv = 16 * size; this.lk = 26; } this.muzzle.position.copy(pos).addScaledVector(dir, 0.06); this.muzzle.scale.setScalar(0.16 + 0.12 * size * rand(0.8, 1.2)); this.muzzle.material.rotation = rand(6.28); this.muzzle.visible = true; this.mt = 0.045; }
  spark(pos, n, col, speed = 2, grav = 6, life = 0.5) { for (let k = 0; k < n; k++) { const i = this.pi = (this.pi + 1) % this.N, p = this.pv[i]; p.v.set(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.3, 1)); p.life = p.max = life * rand(0.5, 1); p.g = grav; p.c = col; this.pp.set([pos.x, pos.y, pos.z], i * 3); } }
  tracer(a, b) { const i = this.ti = (this.ti + 1) % 16; this.tp.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); this.tl[i] = 0.05; this.tracers.geometry.attributes.position.needsUpdate = true; }
  mark(pos, n) { const i = this.mi++ % 80, q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), v3(...n)); this.marks.setMatrixAt(i, new THREE.Matrix4().compose(v3(pos.x + n[0] * 0.004, pos.y + n[1] * 0.004, pos.z + n[2] * 0.004), q, v3(1, 1, 1).multiplyScalar(rand(0.7, 1.2)))); this.marks.count = Math.min(80, this.mi); this.marks.instanceMatrix.needsUpdate = true; }
  /** Drops a small physical thing: a magazine, a shell casing, spent brass. */
  drop(name, pos, quat, vel, life = 5, part = null, size = 1) {
    if (this.loose.length > 18) { const o = this.loose.shift(); o.g.removeFromParent(); } const m = makeGear(name), g = part ? m.parts[part] : m.root; g.removeFromParent(); g.scale.setScalar(size); g.position.copy(pos); g.quaternion.copy(quat); this.scene.add(g); G.level && m.probe.setScalar(0.10 + G.level.brightness(pos.x, pos.z) * 0.6); this.loose.push({ g, v: vel.clone(), w: v3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), life });
  }
  clear() { for (const o of this.loose) o.g.removeFromParent(); this.loose.length = 0; this.marks.count = this.mi = 0; }
  update(dt) {
    this.lv *= Math.exp(-this.lk * dt); if (this.lv < 0.05) this.lv = 0; this.light.intensity = this.lv; if ((this.mt -= dt) <= 0) this.muzzle.visible = false;
    for (let i = 0; i < this.N; i++) { const p = this.pv[i]; if (p.life <= 0) { if (this.pp[i * 3 + 1] > -90) this.pp[i * 3 + 1] = -99; continue; } p.life -= dt; p.v.y -= p.g * dt; this.pp[i * 3] += p.v.x * dt; this.pp[i * 3 + 1] += p.v.y * dt; this.pp[i * 3 + 2] += p.v.z * dt; const k = Math.max(0, p.life / p.max); this.pc[i * 3] = p.c[0] * k; this.pc[i * 3 + 1] = p.c[1] * k; this.pc[i * 3 + 2] = p.c[2] * k; } this.points.geometry.attributes.position.needsUpdate = this.points.geometry.attributes.color.needsUpdate = true;
    let any = false; for (let i = 0; i < 16; i++) if (this.tl[i] > 0 && (this.tl[i] -= dt) <= 0) { this.tp.fill(0, i * 6, i * 6 + 6); any = true; } if (any) this.tracers.geometry.attributes.position.needsUpdate = true;
    for (const o of this.loose) { o.life -= dt; o.v.y -= 9.8 * dt; o.g.position.addScaledVector(o.v, dt); o.g.rotateX(o.w.x * dt); o.g.rotateY(o.w.y * dt); const f = G.level ? G.level.floorY[G.level.tileAt(o.g.position.x, o.g.position.z)] + 0.012 : 0; if (o.g.position.y < f) { o.g.position.y = f; o.v.y = Math.abs(o.v.y) * 0.3; o.v.x *= 0.5; o.v.z *= 0.5; o.w.multiplyScalar(0.4); } }
    this.loose = this.loose.filter(o => { if (o.life > 0) return true; o.g.removeFromParent(); return false; });
  }
}
export const fx = new FX();
