import { THREE } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { dress, gearEnv } from './look.js';
import { COLORS, HEADS, BACKS, VISORS } from './data.js';

export const A = { gltf: {}, env: null };
const FILES = ['longman', 'crawler', 'still', 'hollow', 'grin', 'player', 'hand', 'gear_guns', 'gear_melee', 'gear_camera', 'gear_small'];

export async function loadAll(renderer, onProgress) {
  const L = new GLTFLoader(); let n = 0;      // the one-file version (tools/onefile.mjs) carries its models inside the page
  await Promise.all(FILES.map(async f => { const packed = window.NOCLIP_MODELS?.[f]; A.gltf[f] = packed ? await L.parseAsync(Uint8Array.from(atob(packed), c => c.charCodeAt(0)).buffer, '') : await L.loadAsync(`assets/models/${f}.glb`); onProgress?.(++n / FILES.length, f); }));
  A.env = gearEnv(renderer);
  A.gear = {}; for (const f of FILES) if (f.startsWith('gear_')) for (const o of A.gltf[f].scene.children) A.gear[o.name] = o;
}

/** A pick-up, weapon or camera. Moving parts are listed by name (slide, mag, cylinder, pump, bolt). */
export function makeGear(name) {
  const src = A.gear[name], root = src.clone(true); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  const d = dress(root, { envMap: A.env }), parts = {}; root.traverse(o => { if (o !== root && o.name.startsWith(name + '_')) { parts[o.name.slice(name.length + 1)] = o; o.userData.rest = o.position.clone(); } });
  d.mats.forEach(m => { m.envMapIntensity = 0.5; });
  return { root, parts, probe: d.probe, mats: d.mats, dim: d.dim };
}

export function makeMonster(type) {
  const g = A.gltf[type], root = cloneSkinned(g.scene), d = dress(root, { envMap: null }), mixer = new THREE.AnimationMixer(root), acts = {};
  for (const c of g.animations) { const a = acts[c.name] = mixer.clipAction(c); if (['attack', 'die'].includes(c.name) || c.name.startsWith('pose')) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { root, mixer, acts, probe: d.probe, mats: d.mats };
}

export function applyLook(mats, look) {
  const tint = { suit: COLORS[look.suit]?.[1] ?? 0xffffff, accent: COLORS[look.accent]?.[1] ?? 0x333333, visor: VISORS[look.visor]?.[1] ?? 0xffa030 };
  for (const m of mats) if (tint[m.userData.name] !== undefined) m.color.set(tint[m.userData.name]);
}

export function makeBody(look) {
  const root = cloneSkinned(A.gltf.player.scene), d = dress(root, { envMap: A.env }); d.mats.forEach(m => { m.envMapIntensity = m.userData.name === 'visor' ? 1.4 : 0.12; });
  const meshes = {}, bones = {}; root.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh) o.frustumCulled = false; });
  for (const n of ['body', ...HEADS.map(h => h[0]), ...BACKS.map(b => b[0]).filter(Boolean)]) root.traverse(o => { if (o.name === n) meshes[n] = o; });
  const b = { root, bones, meshes, probe: d.probe, mats: d.mats };
  b.setLook = l => { b.look = { ...l }; HEADS.forEach((h, i) => { if (meshes[h[0]]) meshes[h[0]].visible = i === l.head; }); BACKS.forEach((h, i) => { if (meshes[h[0]]) meshes[h[0]].visible = i === l.back; }); applyLook(d.mats, l); };
  b.setLook(look); return b;
}

/** A sleeve for first-person arms, running from the wrist (origin) back along +z. */
export function makeSleeve(look) {
  const pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pts.push(new THREE.Vector2(0.040 + 0.026 * t + 0.0035 * Math.sin(i * 1.7) + (i < 2 ? 0.006 : 0), t * 0.62)); }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, name: 'suit' }), band = new THREE.MeshStandardMaterial({ roughness: 0.8, name: 'accent' }), root = new THREE.Group(), a = new THREE.Mesh(new THREE.LatheGeometry(pts, 18).rotateX(Math.PI / 2), m), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0485, 0.0475, 0.05, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.055), band); root.add(a, b);
  const d = dress(root, { clone: false }); d.mats.forEach(q => { q.side = THREE.DoubleSide; }); const h = { root, probe: d.probe, mats: d.mats, dim: d.dim, setLook: l => applyLook(d.mats, l) }; if (look) h.setLook(look); return h;
}

/** Glove with curling fingers. curl: 0 open .. 1 closed, per finger. side: -1 left, +1 right. */
export function makeHand(side, look) {
  const root = new THREE.Group(), inner = cloneSkinned(A.gltf.hand.scene), d = dress(inner, { envMap: A.env }); d.mats.forEach(m => { m.envMapIntensity = 0.12; });
  // model: wrist at origin, fingers +x, palm down (-y), left hand. In the hand's own frame -z is forward, so turn it.
  inner.rotation.set(0, Math.PI / 2, 0); root.add(inner);
  const bones = {}, rest = {}; inner.traverse(o => { if (o.isBone) { bones[o.name] = o; rest[o.name] = o.quaternion.clone(); } if (o.isMesh) o.frustumCulled = false; });
  // finger bend axis in each bone's own space = the model's z axis (sideways across the knuckles)
  inner.updateWorldMatrix(true, true); const axis = {}, q = new THREE.Quaternion(), iq = inner.getWorldQuaternion(new THREE.Quaternion()).invert();
  for (const n in bones) { bones[n].getWorldQuaternion(q).premultiply(iq); axis[n] = new THREE.Vector3(0, 0, 1).applyQuaternion(q.invert()); }
  if (side > 0) root.scale.x = -1;          // mirror last: a mirrored matrix has no honest rotation to read the axes from
  const cur = { i: 0, m: 0, r: 0, p: 0, t: 0 }, bend = new THREE.Quaternion(), wrap = new THREE.Group(); wrap.add(root);
  const h = { root: wrap, probe: d.probe, mats: d.mats, dim: d.dim, bones, target: { i: 0.1, m: 0.12, r: 0.14, p: 0.16, t: 0.1 },
    pose(i, rest_, t) { this.target.i = i; this.target.m = this.target.r = this.target.p = rest_; this.target.t = t; },
    update(dt) { for (const f in cur) { cur[f] += (this.target[f] - cur[f]) * (1 - Math.exp(-22 * dt)); for (const k of [1, 2]) { const b = bones[f + k]; if (!b) continue; const a = f === 't' ? -0.55 * cur[f] : -(k === 1 ? 1.35 : 1.6) * cur[f]; b.quaternion.copy(rest[f + k]).multiply(bend.setFromAxisAngle(axis[f + k], a)); } } },
    setLook(l) { applyLook(d.mats, l); } };
  if (look) h.setLook(look); h.update(1); return h;
}
