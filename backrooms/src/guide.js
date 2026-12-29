import { THREE, v3, clamp, angleDiff } from './util.js';
import { G } from './g.js';
import { fx } from './fx.js';
import { MONSTERS, LEVELS, POINTS } from './data.js';
import { makeMonster } from './assets.js';
import { Avatar } from './avatar.js';

/**
 * Answers "what am I supposed to photograph, and where is it?"
 *   items      the things on this level, each with a reference picture taken from the real object when the level starts
 *   monsters   the creatures on this level, with a silhouette until you have your own photo
 *   markers    a yellow tag over the nearest thing you still need (through walls), over others you can see, and over the exit once it opens
 */
const PW = 256, PH = 192, VCR = 'VT323', HOT = '#f2c230', INK = '#f4ecd0', OK = '#86f08a';
const FAR = { chairs: 3.4, writing: 2.1, phone: 1.5, hole: 2.5, camp: 2.5, door: 2.9, tv: 1.8, valve: 2.2, eyes: 2.0 }, LOW = new Set(['hole', 'camp', 'door']), TOP = { chairs: 0.85, writing: 0.75, eyes: 0.42, valve: 0.35, tv: 0.45, phone: 0.12 };

export class Guide {
  constructor(scene) {
    this.items = []; this.monsters = []; this.pics = {}; this.faces = {}; this.queue = []; this.main = null; this.version = 0;
    const geo = new THREE.PlaneGeometry(1, 0.5).translate(0, 0.1875, 0); this.tags = Array.from({ length: 4 }, (_, i) => { const c = document.createElement('canvas'); c.width = 384; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.renderOrder = 600 + (i ? 0 : 1); m.visible = false; scene.add(m); return { m, t, x: c.getContext('2d'), sig: '', key: null }; });
    this.meshes = this.tags.map(t => t.m);
  }
  get quota() { return LEVELS[G.level.index].quota; }

  /** Pictures of the creatures for the list, made once from their own models. */
  portraits(renderer) {
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 0.75, 0.05, 30), rt = new THREE.WebGLRenderTarget(192, 256, { samples: 4 }), black = new THREE.MeshBasicMaterial({ color: 0x0b0906 }), xr = renderer.xr.enabled, tm = renderer.toneMapping; renderer.xr.enabled = false; renderer.toneMapping = THREE.NoToneMapping; s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.6));
    for (const [type, d] of Object.entries(MONSTERS)) {
      const own = type === 'grin', v = type === 'hollow' ? copycat() : makeMonster(type); s.background = new THREE.Color(own ? 0x050506 : 0xb9ab7c); v.probe?.setScalar(own ? 0.02 : 0.5); if (v.mixer) { const a = v.acts[type === 'still' ? 'pose3' : type === 'crawler' ? 'walk' : 'idle'] || Object.values(v.acts)[0]; a?.play(); v.mixer.update(0.4); }
      s.add(v.root); v.root.updateMatrixWorld(true); const flat = type === 'longman' || type === 'crawler' || type === 'still'; if (flat) v.root.traverse(o => { if (o.isMesh) { o.userData.m = o.material; o.material = black; } });
      const b = new THREE.Box3(); v.root.traverse(o => { if (!o.isMesh || !o.visible) return; if (o.isSkinnedMesh) { o.computeBoundingBox(); b.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } else b.expandByObject(o); }); const c = b.getCenter(v3()), z = b.getSize(v3()), a = type === 'crawler' ? 0.9 : type === 'hollow' ? 0.4 : 0.15, r = Math.max(z.y, Math.hypot(z.x, z.z) / 0.75 * (type === 'crawler' ? 0.9 : 0.75)) / 2 / Math.tan(15 * Math.PI / 180) * 1.12 + 0.2; if (own) c.y = b.max.y - z.y * 0.22; const e = own ? r * 0.55 : r; cam.position.set(c.x + Math.sin(a) * e, c.y + 0.05 * e, c.z + Math.cos(a) * e); cam.lookAt(c); cam.updateMatrixWorld();
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam); const px = new Uint8Array(192 * 256 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 192, 256, px); this.faces[type] = paint(px, 192, 256, null); s.remove(v.root); v.mats?.forEach(m => m.dispose()); void d;
    }
    renderer.setRenderTarget(null); renderer.xr.enabled = xr; renderer.toneMapping = tm; rt.dispose(); black.dispose();
  }

  begin(L) {
    this.items = L.anomalies.map(a => ({ key: 'a:' + a.id, label: a.label, hint: a.hint, a, pos: a.focus })); this.monsters = Object.keys(LEVELS[L.index].monsters); this.pics = {}; this.queue = [...this.items]; this.main = null; this.wait = 2; for (const t of this.tags) t.key = null; this.version++;
  }
  has(k) { return G.research.level.has(k); }
  left() { return this.items.filter(i => !this.has(i.key)); }

  /** Takes the reference picture of one object: stand in front of it, light it, press the shutter. */
  snap(it) {
    const { a } = it, L = G.level, cam = G.me.cam, f = a.focus.clone(); if (a.kind === 'chairs' && f.y > 1) f.y = 1.45; let best = null;
    for (let i = 0; i < 16; i++) { const y = (a.wall ? Math.atan2(-a.dx, -a.dz) : a.yaw) + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 8; if (a.wall && Math.abs(angleDiff(y, Math.atan2(-a.dx, -a.dz))) > 0.6) continue; const d = v3(Math.sin(y), 0, Math.cos(y)), o = v3(a.pos.x, Math.max(1.3, f.y), a.pos.z), r = L.ray(o.clone().addScaledVector(d, 0.62), d, 6).t + 0.62, R = Math.max(0.9, Math.min(r - 0.25, FAR[a.kind])), c = v3(f.x + d.x * R, LOW.has(a.kind) ? 1.75 : Math.max(f.y + 0.2, 0.9), f.z + d.z * R), hid = a.wall ? 0 : [-0.6, -0.3, 0, 0.3, 0.6].filter(k => { const t = v3(f.x + d.z * k - c.x, f.y - c.y, f.z - d.x * k - c.z), n = t.length(), h = L.ray(c, t.divideScalar(n), n); return h.t < n - 0.1 && h.kind !== 'anom'; }).length, s = R - i * 0.06 - hid * 0.8; if (!best || s > best.s + 0.05) best = { s, d, r: R }; }
    const p = f.clone().addScaledVector(best.d, best.r); p.y = LOW.has(a.kind) ? 1.75 : Math.max(f.y + 0.2, 0.9); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, f, v3(0, 1, 0))), l = fx.light, lp = l.position.clone(), li = l.intensity, lc = l.color.clone(), z = cam.zoom; l.color.set(0xfff4e0); l.position.copy(p); l.intensity = 9 + 5 * best.r; cam.setZoom(1); it.vis = []; L.group.traverse(o => { if (o.isGroup && !o.visible) { it.vis.push(o); o.visible = true; } });
    cam.render(cam.shot, { p, q }); it.vis.forEach(o => { o.visible = false; }); delete it.vis; cam.setZoom(z); l.position.copy(lp); l.intensity = li; l.color.copy(lc); const r = G.renderer, W = cam.shot.width, H = cam.shot.height, px = new Uint8Array(W * H * 4), v = this.version, done = () => { if (v !== this.version) return; this.pics[it.key] = paint(px, W, H, cam.lut, PW, PH); this.onPic?.(); };
    if (r.readRenderTargetPixelsAsync) r.readRenderTargetPixelsAsync(cam.shot, 0, 0, W, H, px).then(done).catch(() => {}); else { r.readRenderTargetPixels(cam.shot, 0, 0, W, H, px); done(); }
  }

  /** Where a tag should hang: on the thing if it is in view, otherwise at the edge of view with an arrow. */
  place(tag, o, dt, main) {
    const h = G.me.head, to = v3().subVectors(o.at, h), d = to.length(), flat = Math.hypot(to.x, to.z), yaw = Math.atan2(-to.x, -to.z), q = new THREE.Euler().setFromQuaternion(G.me.headQ, 'YXZ'), off = angleDiff(q.y, yaw), lim = G.xr ? 0.46 : Math.min(0.75, Math.atan(Math.tan(G.camera.fov * Math.PI / 360) * G.camera.aspect) * 0.78); let p, arrow = 0, show = d;
    if (main && Math.abs(off) > lim && flat > 0.8) { arrow = off > 0 ? -1 : 1; const y = q.y + Math.sign(off) * lim * 0.94, x = clamp(q.x, -0.5, 0.5); p = v3(-Math.sin(y) * Math.cos(x), Math.sin(x) + 0.02, -Math.cos(y) * Math.cos(x)).multiplyScalar(2.2).add(h); show = 2.2; } else { const near = o.seen ? d : Math.min(d, 6); p = h.clone().addScaledVector(to, near / Math.max(d, 0.01)); show = Math.max(near, 0.8); }
    const m = tag.m; if (tag.key !== o.key || m.position.distanceTo(p) > 9) m.position.copy(p); else m.position.lerp(p, 1 - Math.exp(-(arrow || tag.arrow ? 12 : 40) * dt)); tag.key = o.key; tag.arrow = arrow; show = Math.max(0.5, m.position.distanceTo(h)); m.quaternion.copy(G.xr ? m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(h, m.position, v3(0, 1, 0))) : G.me.headQ); m.scale.setScalar(show * (main ? 0.33 : 0.25) * (G.xr ? 1 : G.camera.fov / 62)); m.visible = true;
    const sig = [o.label, Math.round(d), arrow, o.kind].join(); if (sig === tag.sig) return; tag.sig = sig; const x = tag.x, col = o.kind === 'door' ? OK : HOT; x.clearRect(0, 0, 384, 192); x.textAlign = 'center'; let z = 52; do x.font = `${z}px ${VCR}`; while (x.measureText(o.label).width > (arrow ? 270 : 340) && (z -= 2) > 24); const w = Math.max(150, x.measureText(o.label).width + 36 + (arrow ? 70 : 0)), X = 192 - w / 2; x.fillStyle = 'rgba(8,8,4,.84)'; x.fillRect(X, 34, w, 104); x.fillStyle = col; x.fillRect(X, 34, w, 6);
    const cx = 192 + arrow * -26; x.fillStyle = INK; x.fillText(o.label, cx, 90); x.fillStyle = col; x.font = `40px ${VCR}`; x.fillText((o.verb ? o.verb + '  ' : '') + Math.round(d) + ' M', cx, 126); if (arrow) { const ax = arrow > 0 ? X + w - 20 : X + 20; x.beginPath(); x.moveTo(ax, 86); x.lineTo(ax - arrow * 32, 58); x.lineTo(ax - arrow * 32, 114); x.fill(); } else { x.beginPath(); x.moveTo(192, 168); x.lineTo(172, 138); x.lineTo(212, 138); x.fill(); } tag.t.needsUpdate = true;
  }

  update(dt) {
    if (this.queue.length && G.playing && !(this.wait-- > 0)) this.snap(this.queue.shift());
    for (const m of this.meshes) m.visible = false; const me = G.me; if (!G.playing || G.menuOpen || me.down || !G.level) return; const list = [], sees = p => G.level.sees(me.head, p);
    if (!G.opt.guide || me.eye) return;
    if (G.exit?.open) list.push({ key: 'exit', kind: 'door', label: 'EXIT DOOR', at: v3(G.exit.pos.x, 2.5, G.exit.pos.z), seen: sees(v3(G.exit.pos.x, 2.1, G.exit.pos.z)) }); const it = this.left().map(i => ({ key: i.key, label: i.label, verb: 'PHOTO', d: i.pos.distanceTo(me.head), at: v3(i.pos.x, Math.min(i.pos.y + (TOP[i.a.kind] || 0.3), G.level.H - 0.7), i.pos.z), seen: G.level.seesThing(me.head, i.a) })).sort((a, b) => a.d - b.d); let m = null;
    if (!list.length && it.length) { m = it.find(i => i.key === this.main); if (!m || it[0].d < m.d - 4) m = it[0]; this.main = m.key; list.push(m); } for (const i of it) if (i !== m && i.seen && i.d < 14) list.push(i);
    list.slice(0, 4).forEach((o, i) => this.place(this.tags[i], o, dt, !i));
  }

  /** The photo list for the wrist: what to look for, how far, what is done. */
  sheet(x, w, h) {
    const R = G.research, T = (s, X, Y, z, c, a = 'left', max = 999) => { do x.font = `${z}px ${VCR}`; while (x.measureText(s).width > max && (z -= 1) > 16); x.textAlign = a; x.fillStyle = c; x.fillText(s, X, Y); }; x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(10,10,6,.95)'; x.fillRect(0, 0, w, h); x.fillStyle = HOT; x.fillRect(0, 0, w, 62); T('TAKE PHOTOS OF', 18, 46, 50, '#14110a'); T(R.points + '/' + this.quota, w - 18, 46, 50, '#14110a', 'right'); let y = 76;
    for (const i of this.items) { const ok = this.has(i.key), p = this.pics[i.key]; x.globalAlpha = ok ? 0.45 : 1; if (p) x.drawImage(p, 16, y, 112, 84); else { x.fillStyle = '#322d1c'; x.fillRect(16, y, 112, 84); } T(i.label, 144, y + 38, 42, INK, 'left', w - 160); x.globalAlpha = 1; T(ok ? '✓ GOT IT' : Math.round(i.pos.distanceTo(G.me.head)) + ' M AWAY   +' + POINTS.thing, 144, y + 74, 34, ok ? OK : HOT); y += 94; }
    if (this.monsters.length) { T('MONSTERS: SEEN +1  CLOSE +2  CHASING +3', 16, y + 24, 30, '#a89f80', 'left', w - 32); y += 34; for (const m of this.monsters) { T(MONSTERS[m].name, 16, y + 28, 34, INK); [0, 1, 2].forEach(n => { const ok = this.has(`m:${m}:${n}`), X = w - 150 + n * 48; x.fillStyle = ok ? OK : '#322d1c'; x.fillRect(X, y + 4, 40, 28); T(ok ? '✓' : '+' + POINTS.monster[n], X + 20, y + 28, 28, ok ? '#14110a' : '#a89f80', 'center'); }); y += 36; } }
    T(G.exit?.open ? 'THE EXIT DOOR IS OPEN' : this.quota - R.points + ' MORE TO OPEN THE EXIT', w / 2, h - 16, 36, G.exit?.open ? OK : HOT, 'center', w - 24);
  }
}

/** The Hollow is shown the way you will meet it: as one of the team. */
function copycat() { const a = new Avatar(G.look, null); a.head.set(0, 0.95, 0); a.headQ.setFromEuler(new THREE.Euler(0.1, Math.PI - 0.3, 0.16)); a.yaw = Math.PI - 0.3; a.palm = [true, true]; [-1, 1].forEach((s, i) => { a.hp[i].set(-s * 0.32, 0.05, 0.16); a.hq[i].setFromEuler(new THREE.Euler(0, Math.PI, 0)); }); for (let i = 0; i < 3; i++) a.update(0.05, { eye: 0.9 }); return { root: a.root, mats: a.body.mats, probe: a.body.probe }; }

/** Pixels from the graphics card, turned the right way up and onto a canvas. */
function paint(px, w, h, lut, ow = w, oh = h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h), g = i => lut ? lut[i] : Math.pow(i / 255, 1 / 2.2) * 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((h - 1 - j) * w + i) * 4, o = (j * w + i) * 4; d.data[o] = g(px[s]); d.data[o + 1] = g(px[s + 1]); d.data[o + 2] = g(px[s + 2]); d.data[o + 3] = 255; } x.putImageData(d, 0, 0); if (ow === w) return c; const o = document.createElement('canvas'); o.width = ow; o.height = oh; o.getContext('2d').drawImage(c, 0, 0, ow, oh); return o;
}
