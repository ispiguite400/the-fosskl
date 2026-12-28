import { THREE, v3, clamp, damp, store } from './util.js';
import { G } from './g.js';
import { net } from './net.js';
import { fx } from './fx.js';
import { audio } from './audio.js';
import { makeGear } from './assets.js';
import { MONSTERS, ANOMALIES, LEVELS } from './data.js';
import { quality } from './look.js';

/** The instant camera. Film gets you research; the flash is a weapon against some of them and a dinner bell for others. */
const W = 512, H = 384, LW = 256, LH = 192;
export class PhotoCam {
  constructor(scene) {
    this.gear = makeGear('camera'); this.root = this.gear.root; this.cam = new THREE.PerspectiveCamera(50, W / H, 0.05, 60); this.live = new THREE.WebGLRenderTarget(LW, LH, { type: THREE.UnsignedByteType }); this.shot = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); this.zoom = 1; this.charge = 1; this.flashOn = true; this.lt = 0; this.cool = 0; this.film = 6;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.081), new THREE.ShaderMaterial({ uniforms: { t: { value: this.live.texture }, uT: { value: 0 }, uOn: { value: 1 }, uCh: { value: 1 }, uF: { value: 1 } }, toneMapped: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float uT,uOn,uCh,uF; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
        void main(){ vec3 c=texture2D(t,v).rgb*1.7; c=c/(1.+c*.35); c+=(h(floor(v*vec2(256.,192.))+fract(uT))-.5)*.035; vec2 q=abs(v-.5); float b=step(.40,max(q.x*.92,q.y))*step(max(q.x*.92,q.y),.408)*step(.26,min(q.x,q.y)+.04); c=mix(c,vec3(.9),b*.8);
          if(v.y<.045&&v.x<uCh) c=mix(c,uCh>=1.?vec3(.4,.9,.4):vec3(.9,.5,.1),.85*uF); if(distance(v*vec2(1.33,1.),vec2(.08,.93))<.02&&fract(uT)<.5) c=vec3(.8,.05,.03); gl_FragColor=vec4(c*uOn,1.);
          #include <colorspace_fragment>
        }` }));
    this.screen.position.set(0, 0.004, 0.0495); this.root.add(this.screen); this.prints = []; scene.add(this.root); this.root.visible = false; this.buf = new Uint8Array(W * H * 4); this.lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { const x = i / 255 * 1.9, y = x / (1 + x * 0.4); this.lut[i] = clamp(Math.pow(y, 1 / 2.2) * 1.06 - 0.02) * 255; }
  }
  lens() { this.root.updateWorldMatrix(true, false); const p = this.root.localToWorld(v3(0, 0.004, -0.095)), q = this.root.getWorldQuaternion(new THREE.Quaternion()); return { p, q }; }
  setZoom(z) { this.zoom = clamp(z, 1, 3); this.cam.fov = 50 / this.zoom; this.cam.updateProjectionMatrix(); }

  update(dt, active, eye) {
    this.cool -= dt; const was = this.charge; this.charge = Math.min(1, this.charge + dt / 2.7); if (was < 1 && this.charge >= 1 && active) audio.play('ready', null, 0.8);
    const u = this.screen.material.uniforms; u.uT.value = G.t % 60; u.uCh.value = this.charge; u.uF.value = this.flashOn ? 1 : 0.15; this.gear.probe.copy(G.me.light); this.gear.mats.forEach(m => { m.envMapIntensity = 0.1 + G.me.light.g * 0.5; });
    if (active && !eye) { this.lt -= dt; if (this.lt <= 0) { this.lt = quality.vr ? 1 / 14 : 1 / 24; this.render(this.live); } }
    for (const p of this.prints) { p.t += dt; const k = Math.min(1, p.t * 1.4); p.m.material.color.setScalar(clamp((p.t - 0.7) / 2.2, 0.02, 1)); if (p.t < 0.75) { p.m.position.set(0, -0.047 - 0.055 * k, -0.066 - 0.02 * k); } else if (!p.free) { p.free = true; this.root.updateWorldMatrix(true, true); G.scene.attach(p.m); p.v = v3(0, 0.25, 0).add(G.me.vel.clone().multiplyScalar(0.9)); } if (p.free) { p.v.y -= 1.5 * dt; p.v.multiplyScalar(1 - 1.3 * dt); p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 0.7; p.m.rotation.z += dt * 0.5; const f = G.level.floorY[G.level.tileAt(p.m.position.x, p.m.position.z)] + 0.01; if (p.m.position.y < f) { p.m.position.y = f; p.m.rotation.set(-Math.PI / 2, 0, p.m.rotation.z); p.v.set(0, 0, 0); } } }
    this.prints = this.prints.filter(p => { if (p.t < 14) return true; p.m.removeFromParent(); p.m.material.map?.dispose(); p.m.material.dispose(); return false; });
  }

  /** Draws what the lens sees. The body of the camera and the holder's hands are hidden while it does. */
  render(rt, pose) {
    const r = G.renderer, { p, q } = pose || this.lens(); this.cam.position.copy(p); this.cam.quaternion.copy(q); this.cam.updateMatrixWorld();
    const hide = G.me.hideForPhoto(), xr = r.xr.enabled, sh = r.shadowMap.autoUpdate, old = r.getRenderTarget(); hide.forEach(o => { o.userData.v = o.visible; o.visible = false; }); for (const m of G.monsters.values()) if (!m.gone) m.trueForm(rt === this.shot);
    r.xr.enabled = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.clear(); r.render(G.scene, this.cam); r.setRenderTarget(old); r.xr.enabled = xr; r.shadowMap.autoUpdate = sh; hide.forEach(o => { o.visible = o.userData.v; }); for (const m of G.monsters.values()) if (!m.gone) m.trueForm(false);
  }

  /** Just the flash, no film: pushes back what fears light, at the cost of being noticed. */
  burst(pose) {
    if (this.charge < 1) { audio.play('empty', null, 0.5); return false; } this.charge = 0; const { p, q } = pose || this.lens(), f = v3(0, 0, -1).applyQuaternion(q); fx.flash(p.clone().addScaledVector(f, 0.25), 1); audio.play('flash', p); audio.play('charge', null, 0.8); G.me.flashed(0.55);
    net.ask('flash', { x: p.x, y: p.y, z: p.z, dx: f.x, dy: f.y, dz: f.z }); net.cast('fx', { k: 'flash', x: p.x, y: p.y, z: p.z }); return true;
  }

  take(pose) {
    if (this.cool > 0) return; const P = pose || this.lens(); if (this.film <= 0) { this.cool = 0.4; audio.play('empty', P.p); G.toast('OUT OF FILM'); return; } if (this.flashOn && this.charge < 1) { this.cool = 0.25; audio.play('empty', P.p, 0.6); return; }
    this.film--; this.cool = 0.75; const lit = this.flashOn; if (lit) this.burst(P); audio.play('shutter', P.p); net.cast('fx', { k: 'shutter', x: P.p.x, y: P.p.y, z: P.p.z }); net.ask('noise', { x: P.p.x, z: P.p.z, r: lit ? 15 : 9 });
    fx.light.intensity = lit ? 70 : 0; this.render(this.shot, P); fx.light.intensity = fx.lv; const found = this.judge(P, lit); this.develop(found); return found;
  }

  /** What did the photo prove? */
  judge(P, lit) {
    const out = [], cam = this.cam, L = G.level, tan = Math.tan(cam.fov * Math.PI / 360), ndc = v3(), f = v3(0, 0, -1).applyQuaternion(P.q);
    const look = (pts, h, tag) => { let seen = 0, best = 9, d = 0; for (const p of pts) { ndc.copy(p).project(cam); const to = v3().subVectors(p, P.p); if (to.dot(f) <= 0 || Math.abs(ndc.x) > 0.96 || Math.abs(ndc.y) > 0.96) continue; if (!L.sees(P.p, p)) continue; seen++; best = Math.min(best, Math.hypot(ndc.x, ndc.y)); d = to.length(); } if (!seen || d > 26) return null; const bright = L.brightness(pts[0].x, pts[0].z) + (lit ? clamp(1.5 - d / 13) : 0) + (G.me.lampOn && d < 12 ? 0.25 : 0); if (bright < 0.10 && tag !== 'grin') return { dark: true }; const size = h / (2 * d * tan); return { size, score: clamp(size * 1.25, 0, 0.6) + (1 - best) * 0.25 + seen / pts.length * 0.15, d }; };
    for (const m of G.monsters.values()) { if (m.gone || m.dead) continue; const s = look([m.top, m.chest, v3(m.pos.x, m.pos.y + 0.25, m.pos.z)], m.type === 'crawler' ? 1.1 : m.def.height, m.type); if (!s) continue; if (s.dark) { out.push({ dark: true, name: 'SOMETHING' }); continue; } const n = [0]; if (s.size > 0.42) n.push(1); if (m.hunting || (m.type === 'still' && s.size > 0.25 && m.pose > 1)) n.push(2); out.push({ kind: 'm', type: m.type, name: m.def.name, notes: n, grade: s.score > 0.8 ? 'S' : s.score > 0.6 ? 'A' : s.score > 0.4 ? 'B' : 'C', id: m.id }); }
    for (const a of L.anomalies) { const s = look([a.focus || a.pos], 1.1, 'a'); if (!s) continue; if (s.dark) { out.push({ dark: true, name: 'SOMETHING' }); continue; } if (s.d < 9) out.push({ kind: 'a', id: a.id, name: a.title, notes: [0], grade: s.score > 0.6 ? 'S' : s.score > 0.42 ? 'A' : 'B' }); }
    return out;
  }

  develop(found) {
    const r = G.renderer, good = found.filter(x => !x.dark), c = document.createElement('canvas'); c.width = W; c.height = H + 86; const x = c.getContext('2d'); x.fillStyle = '#ece7d6'; x.fillRect(0, 0, W, H + 86); const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0x050505 }); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex;
    const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.088 * (H + 86) / W), mat); pr.position.set(0, -0.047, -0.066); pr.rotation.y = Math.PI; pr.rotation.x = 0.0; this.root.add(pr); this.prints.push({ m: pr, t: 0 });
    const done = px => {
      const d = x.createImageData(W - 36, H - 36), lut = this.lut; for (let j = 0; j < H - 36; j++) for (let i = 0; i < W - 36; i++) { const s = ((H - 19 - j) * W + i + 18) * 4, o = (j * (W - 36) + i) * 4, n = (Math.random() - 0.5) * 16; d.data[o] = lut[px[s]] * 1.02 + n + 6; d.data[o + 1] = lut[px[s + 1]] * 0.99 + n + 3; d.data[o + 2] = lut[px[s + 2]] * 0.90 + n + 8; d.data[o + 3] = 255; } x.putImageData(d, 18, 18);
      x.fillStyle = '#3a3126'; x.font = '27px "Special Elite", serif'; x.fillText(good[0]?.name || (found.length ? 'TOO DARK' : 'nothing. good.'), 22, H + 34); x.font = '18px "Special Elite", serif'; x.fillText('LEVEL ' + LEVELS[G.level.index].no + (good[0] ? '   GRADE ' + good[0].grade : ''), 22, H + 62); tex.needsUpdate = true;
      if (good.length) { const t = document.createElement('canvas'); t.width = 256; t.height = 235; t.getContext('2d').drawImage(c, 0, 0, 256, 235); const url = t.toDataURL('image/jpeg', 0.72); G.research.album(good, url); }
    };
    if (r.readRenderTargetPixelsAsync) r.readRenderTargetPixelsAsync(this.shot, 0, 0, W, H, this.buf).then(done).catch(() => {}); else { r.readRenderTargetPixels(this.shot, 0, 0, W, H, this.buf); done(this.buf); }
    if (!found.length) return; const dark = found.find(q => q.dark); if (!good.length && dark) { G.toast('TOO DARK TO PROVE ANYTHING. USE THE FLASH.'); return; } net.ask('evidence', good.map(q => ({ k: q.kind, t: q.type || q.id, n: q.notes, id: q.id })));
  }
}

/** Research: this level's quota (shared by the team) and the permanent journal (kept in this browser). */
const POINTS = [1, 2, 3];
export class Research {
  constructor() { this.book = store.get('book', {}); this.pics = store.get('pics', {}); this.level = new Set(); this.points = 0; }
  reset(list = []) { this.level = new Set(list); this.recount(); }
  recount() { this.points = 0; for (const k of this.level) this.points += k.startsWith('m:') ? POINTS[+k.split(':')[2]] : 2; }
  /** Host: which of these are new this level? */
  fresh(ev) { const out = []; for (const e of ev) for (const n of e.k === 'm' ? e.n : [0]) { const k = e.k === 'm' ? `m:${e.t}:${n}` : `a:${e.t}`; if (!this.level.has(k)) out.push(k); } return out; }
  add(keys) { const lines = []; for (const k of keys) { if (this.level.has(k)) continue; this.level.add(k); if (!this.book[k]) { this.book[k] = 1; } lines.push(this.title(k)); } this.recount(); store.set('book', this.book); return lines; }
  title(k) { const [t, a, b] = k.split(':'); if (t === 'm') return MONSTERS[a].name + ': ' + MONSTERS[a].notes[+b][0]; const an = ANOMALIES[a].find(x => x[0] === b); return an ? an[1] : k; }
  album(good, url) { const rank = 'CBAS'; for (const g of good) { const k = g.kind === 'm' ? 'm:' + g.type : 'a:' + g.id, o = this.pics[k]; if (!o || rank.indexOf(g.grade) >= rank.indexOf(o.g)) this.pics[k] = { g: g.grade, u: url }; } store.set('pics', this.pics); this.imgs = null; }
}
