/*
 * Effects: smoke, fire, sparks, dust and blood puffs from one pooled particle
 * system; bullet tracers; muzzle flashes; explosions with a flash of light.
 */
import * as THREE from 'three';

const MAX = 1400;
export class FX {
  constructor(scene) {
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 4); this.size = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 600 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec4 vC; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC.rgb, vC.a * t.a); if (gl_FragColor.a < 0.01) discard; }`
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    this.p = []; for (let i = 0; i < MAX; i++) this.p.push({ life: 0 });
    this.next = 0;
    // tracers
    this.tracers = [];
    this.tracerMat = new THREE.LineBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0.9 });
    // one light for muzzle flashes and explosions
    this.flash = new THREE.PointLight('#ffb060', 0, 30, 2); scene.add(this.flash); this.flashT = 0;
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, drag = 1, rise = 0) {
    const p = this.p[this.next]; this.next = (this.next + 1) % MAX;
    Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, size, grow, r, g, b, a, drag, rise });
  }
  smoke(x, y, z, black) {
    const c = black ? 0.12 : 0.55;
    this.emit(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 1.2 + Math.random(), (Math.random() - 0.5) * 0.6, 2.4, 0.8, 1.6, c, c, c, 0.55, 0.6, 0.4);
  }
  fire(x, y, z) { this.emit(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), 0, 2 + Math.random() * 2, 0, 0.6, 1, -0.6, 1, 0.5 + Math.random() * 0.3, 0.15, 0.9, 1, 1); }
  puff(x, y, z, kind) {
    const blood = kind === 'blood', spark = kind === 'spark';
    for (let i = 0; i < (spark ? 8 : 6); i++) {
      const c = blood ? [0.45, 0.05, 0.04] : spark ? [1, 0.8, 0.4] : [0.6, 0.57, 0.52];
      this.emit(x, y, z, (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, spark ? 0.25 : 0.5, spark ? 0.08 : 0.25, spark ? 0 : 0.8, c[0], c[1], c[2], 0.9, 3, spark ? -9 : -3);
    }
  }
  muzzle(p) {
    this.emit(p.x, p.y, p.z, 0, 0, 0, 0.06, 0.45, 2, 1, 0.85, 0.5, 1);
    this.flash.position.copy(p); this.flash.intensity = 25; this.flashT = 0.05;
  }
  tracer(a, b) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, this.tracerMat); this.scene.add(l);
    this.tracers.push({ l, t: 0.06 });
  }
  explosion(x, y, z) {
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 9;
      this.emit(x, y, z, Math.cos(a) * s, 2 + Math.random() * 8, Math.sin(a) * s, 0.9 + Math.random() * 0.5, 1.6, 2, 1, 0.45 + Math.random() * 0.3, 0.1, 1, 2.2, 0);
    }
    for (let i = 0; i < 30; i++) this.emit(x + (Math.random() - 0.5) * 3, y + Math.random() * 2, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 3.5, 2.2, 2.4, 0.1, 0.1, 0.1, 0.7, 0.4, 0.5);
    this.flash.position.set(x, y + 2, z); this.flash.intensity = 300; this.flashT = 0.35;
  }
  update(dt) {
    let n = 0;
    for (const p of this.p) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.rise * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.life / p.max;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.col[n * 4] = p.r; this.col[n * 4 + 1] = p.g; this.col[n * 4 + 2] = p.b; this.col[n * 4 + 3] = p.a * Math.min(1, t * 2);
      this.size[n] = Math.max(0.02, p.size + p.grow * (1 - t));
      n++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true;
    for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.t -= dt; if (t.t <= 0) { this.scene.remove(t.l); t.l.geometry.dispose(); this.tracers.splice(i, 1); } }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.intensity = 0; else this.flash.intensity *= 0.8; }
  }
}
