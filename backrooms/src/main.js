import { THREE, v3, clamp, damp, rand, pick, r2, store, RNG } from './util.js';
import { G } from './g.js';
import { net } from './net.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { LEVELS, MONSTERS, MATS, DEFAULT_LOOK, COLORS, HEADS, BACKS, VISORS } from './data.js';
import { Level } from './level.js';
import { Post, quality } from './look.js';
import { loadAll, makeGear } from './assets.js';
import { Avatar } from './avatar.js';
import { fx } from './fx.js';
import { freshState } from './weapons.js';
import { Monster, STATES } from './monsters.js';
import { PhotoCam, Research } from './photo.js';
import { Me } from './player.js';
import { Things } from './things.js';
import { UI, HUD } from './ui.js';

const $ = id => document.getElementById(id), GRACE = 32;
const opt = G.opt = { volume: 0.9, sens: 1, invert: false, fov: 78, hq: !/OculusBrowser|Android|iPhone|iPad/.test(navigator.userAgent), tape: true, arm: 1.15, smoothTurn: false, stick: false, ...store.get('opt', {}) };
G.look = { ...DEFAULT_LOOK, ...store.get('look', null) }; G.name = store.get('name', 'RECRUIT');

// ---------------------------------------------------------------- renderer
const canvas = $('view'), renderer = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.74; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.info.autoReset = false;
const scene = G.scene = new THREE.Scene(), rig = new THREE.Group(), camera = G.camera = new THREE.PerspectiveCamera(opt.fov, 1, 0.02, 90); rig.add(camera); scene.add(rig); scene.fog = new THREE.FogExp2(0, 0.03); scene.background = new THREE.Color(0);
const post = new Post(), ui = new UI($('ui')), hud = new HUD($('hud')); scene.add(ui.panel, ui.laser, ui.dot, hud.wrist.m, hud.note.m); G.uiObjs = [ui.panel, ui.laser, ui.dot, hud.wrist.m, hud.note.m]; G.toast = (s, t) => hud.toast(s, t); input.attach(canvas);
/** Full-view colour: flash blindness, hits and fades, in either mode. */
const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { c: { value: new THREE.Vector4(0, 0, 0, 1) }, e: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform vec4 c; uniform float e; void main(){ float r=smoothstep(.15,.75,length(v-.5)); gl_FragColor=vec4(c.rgb,c.a*mix(1.,r,e)); }' })); veil.frustumCulled = false; veil.renderOrder = 700; scene.add(veil); G.uiObjs.push(veil);
const lamp2 = new THREE.SpotLight(0xfff0d2, 0, 26, 0.5, 0.7, 1.3); scene.add(lamp2, lamp2.target);
let soundHint = 2, fade = 1, fadeTo = 0, lights = [1, 1, 1], power = 1, blackT = 60, sendT = 0, monT = 0, things = null, exitT = -1, stage = null, over = false, hurtV = 0, slow = 0, slowN = 0, res = 1;

function resize() {
  if (renderer.xr.isPresenting) return; const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, opt.hq ? 1.5 : 1) * res; renderer.setPixelRatio(d); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post.size(Math.round(w * d), Math.round(h * d), opt.hq ? 4 : 0); hud.size();
}
function applyQuality() {
  const hq = opt.hq && !G.xr; quality.hq = hq; quality.vr = G.xr; renderer.shadowMap.enabled = hq; if (me) { me.lamp.castShadow = hq; me.lamp.shadow.mapSize.set(1024, 1024); me.lamp.shadow.bias = -0.0015; me.lamp.shadow.normalBias = 0.03; me.lamp.shadow.camera.near = 0.15; me.lamp.shadow.radius = 3; } scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); resize();
}
addEventListener('resize', resize);
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => audio.start());      // browsers keep sound off until a click or a key, and a gamepad button does not always count

let me = null;
G.monsters = new Map(); G.players = new Map(); G.pickups = new Map(); G.fear = 0; G.calmUntil = 0; G.research = new Research();
G.makeLoose = (kind, type) => { const g = makeGear(kind === 'mag' ? type : kind), root = new THREE.Group(), o = kind === 'mag' ? g.parts.mag : g.root; if (kind === 'mag') { const c = new THREE.Box3().setFromObject(o).getCenter(v3()); o.removeFromParent(); o.updateMatrixWorld(true); const c2 = new THREE.Box3().setFromObject(o).getCenter(v3()); o.position.sub(c2); void c; } root.add(o); return { root, probe: g.probe }; };

// ---------------------------------------------------------------- players
function addPlayer(id, name, look) { if (id === net.id || G.players.has(id)) return; const av = new Avatar(look || DEFAULT_LOOK, name), p = { id, name, look, av, head: v3(0, 1, 0), headQ: new THREE.Quaternion(), light: false, low: false, loud: -9, blind: 0, down: false, to: null, hp: 100 }; av.root.visible = false; scene.add(av.root); G.players.set(id, p); }
function dropPlayer(id) { const p = G.players.get(id); if (!p || p === me.rec) return; p.av.dispose(); G.players.delete(id); }
function rekey() { for (const id of [...G.players.keys()]) { const p = G.players.get(id); if (p !== me.rec) p.av.dispose(); } G.players.clear(); me.rec.id = net.id; me.rec.name = me.name = G.name; me.rec.look = G.look; G.players.set(net.id, me.rec); }
const qa = new THREE.Quaternion();
function updateOther(p, dt) {
  const d = p.to, a = p.av; if (!d) return; const k = 1 - Math.exp(-15 * dt), jump = Math.hypot(d.h[0] - p.head.x, d.h[2] - p.head.z) > 4 || !a.root.visible; a.root.visible = true; const L = (v, s) => jump ? v.set(...s) : v.lerp(v3(...s), k), S = (q, s) => q.slerp(qa.set(...s), jump ? 1 : k);
  const was = p.head.clone(); L(p.head, d.h); S(p.headQ, d.q); a.head.copy(p.head); a.headQ.copy(p.headQ); L(a.hp[0], d.a); S(a.hq[0], d.aq); L(a.hp[1], d.b); S(a.hq[1], d.bq); a.palm = d.p; a.hold(0, d.i[0]); a.hold(1, d.i[1]); if (jump) a.yaw = new THREE.Euler().setFromQuaternion(p.headQ, 'YXZ').y; const fl = G.level.floorY[G.level.tileAt(p.head.x, p.head.z)]; a.update(dt, { eye: clamp(p.head.y - fl, 0.2, 1.1), down: p.down, melee: d.i.map(n => /crowbar|axe|machete|nailbat|sledge|baton/.test(n)) }); void was;
}

// ---------------------------------------------------------------- levels
function clearLevel() { for (const m of G.monsters.values()) m.dispose(); G.monsters.clear(); G.pickups.clear(); fx.clear(); if (G.level) { G.level.dispose(); G.level = null; } things = null; G.exit = null; }
function buildLevel(i, seed) { clearLevel(); const L = G.level = audio.level = new Level(i, seed); scene.add(L.group); L.group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { o.receiveShadow = true; o.castShadow = o.material === L.material; } }); things = new Things(L); G.exit = things.exit; scene.fog.color.set(L.def.fog); scene.fog.density = L.def.fogD; scene.background.set(L.def.fog); audio.room(L.def.id); power = 1; G.blackout = false; lights = [1, 1, 1]; return L; }
/** The direction with the most room to look. */
function openYaw(p) { let b = 0, y = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, t = G.level.ray(v3(p.x, 1, p.z), v3(-Math.sin(a), 0, -Math.cos(a)), 40).t; if (t > b) { b = t; y = a; } } return y; }
function castMonsters(i) {
  const L = G.level, out = []; let id = 0, s = Math.floor(rand(L.monsterSpots.length)); for (const [t, n] of Object.entries(LEVELS[i].monsters)) for (let k = 0; k < n; k++) { const p = L.monsterSpots[s++ % L.monsterSpots.length]; let look = null; if (t === 'hollow') { const o = [...G.players.values()].filter(q => q.look); look = net.mode !== 'solo' ? { ...pick(o).look } : { suit: Math.floor(rand(COLORS.length)), accent: Math.floor(rand(COLORS.length)), head: Math.floor(rand(HEADS.length)), back: Math.floor(rand(BACKS.length)), visor: Math.floor(rand(VISORS.length)) }; } out.push([id++, t, p.x, p.z, look]); } return out;
}
function startMsg(i, keep) { return { i, seed: Math.floor(Math.random() * 1e6), keep: keep ? 1 : 0 }; }
function begin(d, late) {
  over = false; const L = buildLevel(d.i, d.seed); G.research.reset(late?.found); me.reset(!!d.keep); if (!d.keep && d.i > 0) { me.cam.film = 7; } G.calmUntil = G.t + GRACE; exitT = -1; blackT = L.def.blackout ? L.def.blackout * rand(0.5, 0.9) : 0; for (const p of L.pickups) things.pick.add(p); if (late) { for (const id of late.taken) things.pick.take(id); for (const p of late.drops) things.pick.add({ id: p.id, type: 'weapon', pos: v3(p.x, 0, p.z), y: p.y, yaw: p.r }, p.st); for (const b of late.blocks) L.addBlock(b[0], b[1], b[2], b[3], b[4]); if (late.open) things.exit.unlock(true); if (late.black) setPower({ off: 1 }); }
  G.taken = new Set(late?.taken || []); G.drops = 10000; for (const p of G.players.values()) { p.down = false; if (p.to) p.to = null; if (p.av) p.av.root.visible = false; } G.playing = true; ui.close(); me.spawn(L.spawn, openYaw(L.spawn)); fade = 1; fadeTo = 0; hud.title('LEVEL ' + L.def.no, L.def.sub, 5.5); tips(d.i); stage = null; canvas.focus?.();
}
function addMonsters(list) { for (const [id, t, x, z, look, st, dis] of list) { const m = new Monster(id, t, v3(x, G.level.floorY[G.level.tileAt(x, z)], z), look); G.monsters.set(id, m); if (st) { if (!dis && m.disguised) m.unmask(); m.setState(STATES[st], true); } } }
/** Everything a late arrival needs to stand in the same room. */
function snapshot() { const L = G.level; return { i: L.index, seed: L.seed, keep: 0, late: { found: [...G.research.level], taken: [...G.taken], drops: [...G.pickups.values()].filter(p => p.id >= 10000).map(p => ({ id: p.id, st: p.st, x: r2(p.at.x), y: r2(p.obj.position.y), z: r2(p.at.z), r: p.yaw })), blocks: [...L.blocks.values()].map(b => [b.x, b.y, b.z, b.mat, b.hp]), open: things.exit.open, black: G.blackout }, mons: [...G.monsters.values()].map(m => [m.id, m.type, r2(m.pos.x), r2(m.pos.z), m.look, STATES.indexOf(m.state), m.disguised ? 1 : 0]) }; }
function hostStart(i, keep) { const m = startMsg(i, keep); begin(m); const mons = castMonsters(i); addMonsters(mons); net.cast('start', { ...m, mons }); }
function tips(i) { clearTimeout(tips.h); if (i || store.get('tipped', 0) > 1) return; store.set('tipped', store.get('tipped', 0) + 1); const g = a => input.glyph(a, G.xr), list = () => G.xr ? ['PUT YOUR HANDS ON THE FLOOR AND PUSH TO MOVE', 'PUSH HARD WITH BOTH HANDS TO LEAP', 'YOUR CAMERA HANGS ON YOUR CHEST. GRIP IT', 'PHOTOGRAPH WHAT SHOULD NOT BE HERE. THEN THE DOOR OPENS', 'BE GENTLE WITH THE FLOOR. SOME OF THEM LISTEN'] : [g('aim') + ' RAISES THE CAMERA. ' + g('fire') + ' TAKES THE PICTURE', 'PHOTOGRAPH WHAT SHOULD NOT BE HERE. THEN THE DOOR OPENS', g('flash') + ' FIRES THE FLASH ON ITS OWN', g('crouch') + ' STAYS LOW AND QUIET. SOME OF THEM LISTEN']; let k = 0; const go = () => { if (!G.playing) return; const l = list(); if (k < l.length) { G.toast(l[k++], 6); tips.h = setTimeout(go, 7500); } }; tips.h = setTimeout(go, 6500); }

// ---------------------------------------------------------------- menu backdrop
function backdrop() {
  G.playing = false; over = false; rekey(); buildLevel(0, 4); me.reset(); const L = G.level; me.spawn(L.spawn, openYaw(L.spawn)); me.head.y = 1.25; const f = v3(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), d = Math.min(15, L.ray(v3(me.head.x, 1, me.head.z), f, 30).t - 0.8), m = new Monster(0, 'longman', v3(me.head.x, 0, me.head.z).addScaledVector(f, d), null); m.yaw = me.yaw; m.setState('watch', true); G.monsters.set(0, m); m.base = d; fade = 1; fadeTo = 0; G.calmUntil = 1e9; stage = { m, t: 0, f, d, o: me.head.clone() }; me.rec.light = false; me.cam.root.visible = false; me.vm.visible = false; hud.toasts.length = 0; hud.card = null; clearTimeout(tips.h);
}
let preview = null;
ui.onOpen = name => {
  if (name === 'suit' || name === 'name') { if (!preview) { preview = new Avatar(G.look, null); scene.add(preview.root); preview.t = 0; preview.light = new THREE.PointLight(0xfff2d8, 5, 6, 1.4); scene.add(preview.light); } }
  else if (preview) { preview.dispose(); preview.light.removeFromParent(); preview = null; applyMats(); }
};
const applyMats = () => {};
function updatePreview(dt) {
  if (!preview) return; preview.t += dt; me.vm.visible = me.cam.root.visible = false; me.weapons.forEach(w => { if (w) w.root.visible = false; }); const y = G.xr ? ui.panelYaw ?? me.yaw : me.yaw, r = v3(Math.cos(y), 0, -Math.sin(y)), f = v3(-Math.sin(y), 0, -Math.cos(y)), h = me.head, c = v3(h.x, h.y - (G.xr ? 0.02 : -0.16), h.z).addScaledVector(f, G.xr ? 1.45 : 1.42).addScaledVector(r, G.xr ? 1.15 : 0.56 * Math.min(1.35, camera.aspect / 1.6)), sp = Math.sin(preview.t * 0.55) * 0.75, face = y + Math.PI + (G.xr ? 0.5 : -0.12) + sp; preview.head.copy(c); preview.head.y += 0.02 + Math.sin(preview.t * 1.7) * 0.008; preview.headQ.setFromEuler(new THREE.Euler(-0.04, face, 0, 'YXZ')); if (preview.t < 0.1) preview.yaw = face; preview.palm = [true, true]; const fr = v3(Math.cos(face), 0, -Math.sin(face)), ff = v3(-Math.sin(face), 0, -Math.cos(face));
  [-1, 1].forEach((s, i) => { preview.hp[i].copy(preview.head).addScaledVector(fr, s * 0.34).addScaledVector(ff, 0.14); preview.hp[i].y -= 0.86; preview.hq[i].setFromEuler(new THREE.Euler(0, face, 0)); }); preview.update(dt, { eye: 0.93 }); preview.body.probe.addScalar(0.10); preview.light.position.copy(c).addScaledVector(f, -0.9).addScaledVector(r, -0.7).add(v3(0, 0.6, 0));
}

// ---------------------------------------------------------------- messages: everyone
const H = (t, f) => net.on(t, f);
H('welcome', d => { rekey(); for (const p of d.players) addPlayer(p.id, p.name, p.look); if (d.game) startClient(d.game); else ui.open('lobby'); });
function startClient(d) { begin(d, d.late); addMonsters(d.mons); }
H('start', d => { if (net.isHost) return; startClient(d); });
H('joined', d => { addPlayer(d.id, d.name, d.look); G.toast(d.name + ' CLOCKED IN'); audio.play('note'); ui.dirty = true; });
H('gone', d => { const p = G.players.get(d.id); if (p) G.toast(p.name + ' IS GONE'); dropPlayer(d.id); ui.dirty = true; });
H('look', d => { const p = G.players.get(d.id); if (!p || p === me.rec) return; p.look = d.look; p.name = d.name; p.av.setLook(d.look); if (p.av.tag) { p.av.tag.removeFromParent(); p.av.tag = p.av.makeTag(d.name); } ui.dirty = true; });
H('p', (d, from) => { const p = G.players.get(from); if (!p || p === me.rec || !G.playing) return; p.to = d; p.light = !!(d.f & 1); p.low = !!(d.f & 4); p.loud = G.t - d.l; p.hp = d.hp; });
H('m', d => { if (net.isHost) return; for (const a of d) G.monsters.get(a[0])?.unpack(a); });
H('took', d => { const p = things?.pick.take(d.id); if (!p) return; if (d.id < 10000) G.taken.add(d.id); if (d.by !== net.id) { audio.play('pickup', p.at, 0.5); return; } if (p.type === 'weapon') me.gainWeapon(p.st || freshState(p.weapon), d.hand); else me.gain(p); });
H('dropped', d => { things?.pick.add({ id: d.id, type: 'weapon', pos: v3(d.x, 0, d.z), y: d.y, yaw: d.r }, d.st); audio.play('impact', v3(d.x, d.y, d.z), 0.6); });
H('block', d => { G.level.addBlock(d.x, d.y, d.z, d.m); audio.play('build_' + d.m, v3(d.x + 0.5, d.y + 0.5, d.z + 0.5)); });
H('refund', d => { me[d.m]++; audio.play('uibad'); });
H('unblock', d => { const b = G.level.removeBlock(d.x, d.y, d.z); if (!b) return; audio.play('build_' + b.mat, v3(d.x + 0.5, d.y + 0.5, d.z + 0.5), 0.6); if (d.by === net.id) me[b.mat]++; });
H('bang', d => { const L = G.level, b = L?.blocks.get(L.key(d.x, d.y, d.z)); if (!b) return; b.hp -= d.d; const p = v3(d.x + 0.5, d.y + 0.5, d.z + 0.5); fx.spark(p, 10, b.mat === 'metal' ? [1, 0.8, 0.4] : [0.5, 0.35, 0.2], 2.4); if (b.hp <= 0) { L.removeBlock(d.x, d.y, d.z); audio.play('break_' + b.mat, p); fx.spark(p, 26, b.mat === 'metal' ? [0.7, 0.7, 0.7] : [0.5, 0.35, 0.2], 3); } else { audio.play('hit_' + b.mat, p); L.drawBlocks(); } });
H('found', d => { const n = G.research.add(d.keys); n.forEach((s, i) => setTimeout(() => G.toast('NEW FINDING. ' + s, 4.5), i * 500)); if (n.length) audio.play('note'); if (G.research.points >= LEVELS[G.level.index].quota && !things.exit.open) { things.exit.unlock(); setTimeout(() => G.toast('SOMEWHERE A DOOR HAS OPENED. FIND IT.', 7), 1600); } });
H('hurt', d => { if (me.hurt(d.d)) { G.killer = d.by; me.down = me.rec.down = true; me.bleed = 40; net.ask('down', { by: d.by }); } hurtV = 1; });
H('isdown', d => { const p = G.players.get(d.id); if (!p) return; p.down = true; if (p !== me.rec) G.toast(p.name + ' IS DOWN', 5); });
H('revived', d => { const p = G.players.get(d.id); if (!p) return; p.down = false; if (p === me.rec) { me.down = false; me.hp = d.lost ? 60 : 45; me.invuln = 3; if (d.lost) { for (const h of me.hands) if (h.item) me.stow(h, true); me.weapons.forEach((w, i) => { if (w) { w.root.removeFromParent(); me.dropW(w, me.head); me.weapons[i] = null; } }); me.slot = 0; me.spawn(G.level.spawn, openYaw(G.level.spawn)); fade = 1; G.toast('YOU WAKE UP WHERE YOU STARTED. YOUR WEAPONS ARE WHERE YOU FELL.', 6); audio.play('noclip'); } } else G.toast(p.name + ' IS BACK UP'); });
H('wipe', () => { over = true; me.down = true; setTimeout(() => { if (!over) return; const n = MONSTERS[G.killer]?.name; G.deadArgs = { by: n ? n + ' was the last thing on the tape.' : 'The tape ends here.' }; ui.open('dead', G.deadArgs); }, 1500); fadeTo = 0.75; });
H('mrespawn', d => { const m = G.monsters.get(d.id); if (m && !net.isHost) { m.pos.set(d.x, 0, d.z); m.net.x = d.x; m.net.z = d.z; m.remask(); } });
H('mmask', d => { G.monsters.get(d.id)?.remask(); });
H('power', d => setPower(d));
H('leaving', d => { if (exitT < 0) { exitT = d.t; audio.play('door', things.exit.pos, 1); } });
H('ending', () => { store.set('unlocked', 4); fadeTo = 0; ui.open('end'); audio.play('noclip'); });
H('fx', (d, from) => { if (!G.playing) return; const p = v3(d.x, d.y, d.z); if (d.k === 'slap') audio.play(d.s, p, d.g); if (d.k === 'shutter') audio.play('shutter', p); if (d.k === 'flash') { fx.flash(p, 0.9); audio.play('flash', p); } if (d.k === 'shot') { const v = v3(d.dx, d.dy, d.dz); fx.shot(p, v, d.w === 'shotgun' ? 1.6 : 1); fx.tracer(p, p.clone().addScaledVector(v, G.level.ray(p, v, 40).t)); audio.play('shot_' + d.w, p); } if (d.k === 'blind') { const q = G.players.get(from); if (q) q.blind = G.t + 0.85; } });
function setPower(d) { if (d.off && !G.blackout) { G.blackout = true; audio.play('blackout'); } else if (!d.off && G.blackout) { G.blackout = false; audio.play('poweron'); } }

// ---------------------------------------------------------------- messages: only the host decides these
const HO = (t, f) => net.on(t, (d, from) => { if (net.isHost && (G.playing || t === 'hello' || t === 'setlook' || t === 'left')) f(d, from); });
HO('hello', (d, from) => { const name = String(d.name || 'RECRUIT').slice(0, 12), look = d.look; net.one(from, 'welcome', { you: from, players: [...G.players.values()].map(p => ({ id: p.id, name: p.name, look: p.look })), game: G.playing && !over ? snapshot() : null }); net.all('joined', { id: from, name, look }); });
HO('left', (d, from) => { void from; checkWipe(); });
HO('setlook', (d, from) => { net.all('look', { id: from, look: d.look, name: String(d.name).slice(0, 12) }); });
HO('pick', (d, from) => { const p = G.pickups.get(d.id); if (!p) return; const q = G.players.get(from); if (q && q.head.distanceTo(p.at) > 4.5) return; net.all('took', { id: d.id, by: from, hand: d.hand }); });
HO('drop', d => { net.all('dropped', { ...d, id: G.drops++, r: r2(rand(6.28)) }); });
HO('build', (d, from) => { if (MATS[d.m] && G.level.canBuild(d.x, d.y, d.z)) { net.all('block', d); hear(d.x + 0.5, d.z + 0.5, 7); } else net.one(from, 'refund', { m: d.m }); });
HO('unbuild', (d, from) => { if (G.level.blocks.has(G.level.key(d.x, d.y, d.z))) net.all('unblock', { x: d.x, y: d.y, z: d.z, by: from }); });
HO('blockhit', d => { net.all('bang', d); });
HO('hit', (d, from) => { G.monsters.get(d.id)?.hurt(clamp(+d.dmg || 0, 0, 400), clamp(+d.stun || 0, 0, 4), from); });
HO('noise', d => hear(d.x, d.z, Math.min(70, d.r)));
function hear(x, z, r) { for (const m of G.monsters.values()) m.hear(x, z, r); }
HO('blind', (d, from) => { const p = G.players.get(from); if (p) p.blind = G.t + 0.85; });
HO('flash', (d, from) => { const p = G.players.get(from), o = v3(d.x, d.y, d.z), f = v3(d.dx, d.dy, d.dz); if (!p) return; for (const m of G.monsters.values()) { const to = m.chest.sub(o), q = to.length(); if (q > 24 || (q > 1.2 && f.angleTo(to) > 0.95) || !(G.level.sees(o, m.chest) || G.level.sees(o, m.top))) continue; m.flashed(p, q); } });
HO('evidence', (d, from) => { const p = G.players.get(from); for (const e of d) if (e.k === 'm') { const m = G.monsters.get(e.id); if (m && p && G.t > G.calmUntil - 20) { const a = m.ai; if (m.type === 'hollow' && m.disguised) { a.target = from; a.last = p.head.clone(); m.setState('reveal'); } if (m.type === 'longman' && m.state === 'watch') a.stare += 1.3; } } const keys = G.research.fresh(d); if (keys.length) net.all('found', { keys, by: from }); });
HO('down', (d, from) => { net.all('isdown', { id: from }); checkWipe(); });
HO('revive', d => { net.all('revived', { id: d.id }); });
HO('bledout', (d, from) => { net.all('revived', { id: from, lost: 1 }); });
function checkWipe() { if (!G.playing || over) return; if ([...G.players.values()].every(p => p.down)) net.all('wipe', {}); }

// ---------------------------------------------------------------- menu actions
const A = ui.actions = {
  vrOK: false,
  start: i => { audio.start(); hostStart(i, false); },
  host: async () => { audio.start(); ui.open('connecting'); try { await net.openHost(); rekey(); ui.open('lobby'); } catch (e) { ui.open('title', { msg: e.message }); } },
  join: async code => { audio.start(); ui.open('connecting', { code }); try { await net.join(code, { name: G.name, look: G.look }); } catch (e) { ui.open('title', { msg: e.message }); } },
  leave: () => { net.reset(); backdrop(); ui.open('title'); },
  restart: () => { if (net.isHost) hostStart(G.level.index, false); },
  look: () => { store.set('look', G.look); me.setLook(G.look); preview?.setLook(G.look); net.ask('setlook', { look: G.look, name: G.name }); }, setName: n => { G.name = n; me.rec.name = me.name = n; store.set('name', n); net.ask('setlook', { look: G.look, name: n }); },
  opt: k => { store.set('opt', opt); audio.setVolume(opt.volume); input.sens = opt.sens; input.invert = opt.invert; if (k === 'hq') applyQuality(); if (k === 'fov') { camera.fov = opt.fov; camera.updateProjectionMatrix(); } },
  enterVR: async () => { let s = null; try { audio.start(); s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor', 'layers'] }); await renderer.xr.setSession(s); } catch (e) { console.error(e); s?.end().catch(() => {}); ui.msg = 'THE HEADSET SAID NO: ' + e.message; ui.dirty = true; } }, leaveVR: () => renderer.xr.getSession()?.end(),
};
net.onDrop = s => { backdrop(); ui.open('title', { msg: s }); };
renderer.xr.addEventListener('sessionstart', () => { G.xr = true; const s = renderer.xr.getSession(); renderer.xr.setFoveation?.(1); s.updateTargetFrameRate && s.supportedFrameRates?.includes(72) && s.updateTargetFrameRate(72).catch(() => {}); applyQuality(); me.lastLocal = null; me.hands.forEach(h => { h.fresh = true; }); me.rigYaw = me.yaw; me.swing = null; me.weapons.forEach(w => { if (w) { w.anim = null; } }); me.slot = 0; me.eye = me.ads = false; camera.fov = opt.fov; xrFirst = 3; const sc = ui.screen; if (sc) { ui.screen = null; ui.open(sc, ui.args); } });
renderer.xr.addEventListener('sessionend', () => { G.xr = false; me.hands.forEach(h => { if (h.item) me.stow(h, true); h.g.root.visible = false; }); me.build = false; me.pouch.visible = false; self_.root.visible = false; me.yaw = new THREE.Euler().setFromQuaternion(me.headQ, 'YXZ').y; me.pitch = 0; me.kw.first = true; applyQuality(); camera.position.set(0, 0, 0); if (G.playing) ui.open('pause'); else if (ui.screen) ui.open(ui.screen, ui.args); });
let xrFirst = 0, self_ = null;

// ---------------------------------------------------------------- the frame
function flicker(dt) {
  const L = G.level, t = G.t, n = (a, b) => { const s = Math.sin(t * a) * Math.sin(t * a * 2.7 + b) * Math.sin(t * 0.9 + b); return s > 0.28 ? rand(0.05, 0.5) : 1; }; power = damp(power, G.blackout ? 0 : 1, G.blackout ? 9 : 3, dt); let near = 0; for (const m of G.monsters.values()) if (!m.gone && !m.dead && !m.disguised) near = Math.max(near, clamp(1.15 - m.pos.distanceTo(me.head) / 11) * (m.hunting ? 1 : 0.55)); const jit = near > 0.2 && Math.random() < near * 0.22 ? rand(0.3, 0.8) : 1; lights[0] = damp(lights[0], jit, 30, dt); lights[1] = damp(lights[1], n(7.3, 1) * jit, 40, dt); lights[2] = damp(lights[2], n(11.1, 4) * jit, 40, dt); L.setPower(lights[0] * power, lights[1] * power, lights[2] * power); if (L.water) L.water.material.uniforms.uT.value = t % 1000; if (L.screens) L.screens.material.color.setHSL(0.6, 0.6, 0.62 + 0.08 * Math.sin(t * 9) * Math.sin(t * 2.3));
}
function fearOf() { let f = 0, h = 0; for (const m of G.monsters.values()) { if (m.gone || m.dead) continue; const d = m.pos.distanceTo(me.head), k = clamp(1 - d / 18); if (m.hunting && d < 28) h = Math.max(h, 0.35 + k * 0.65); if (!m.disguised) f = Math.max(f, k * (m.hunting ? 1 : 0.5)); } return [f, h]; }
function hostThink(dt) {
  const L = G.level; for (const m of G.monsters.values()) {
    m.think(dt); if (m.dead || m.gone) continue; const near = m.type === 'crawler' ? 0.85 : 0.75;      // close enough to grab, never close enough to stand inside
    for (const p of G.players.values()) { const dx = m.pos.x - p.head.x, dz = m.pos.z - p.head.z, d = Math.hypot(dx, dz); if (d < near && d > 0.01) { const x = p.head.x + dx / d * near, z = p.head.z + dz / d * near; if (!L.blocked[L.tileAt(x, z)] && L.los2d(m.pos.x, m.pos.z, x, z)) { m.pos.x = x; m.pos.z = z; } } }
  }
   if (L.def.blackout) { blackT -= dt; if (blackT <= 0) { const off = !G.blackout; blackT = off ? rand(16, 26) : L.def.blackout * rand(0.7, 1.3); net.all('power', { off: off ? 1 : 0 }); } }
  if (exitT < 0) for (const p of G.players.values()) if (!p.down && things.exit.inside(p.head)) { net.all('leaving', { t: net.mode === 'solo' ? 1.2 : 6 }); break; }
}
function frame(now, xf) {
  const dt = clamp((now - (frame.l ?? now)) / 1000, 0.001, 0.05); frame.l = now; G.dt = dt; renderer.info.reset(); input.poll(dt); if (G.xr) { if (!xf) return; input.pollXR(xf, renderer.xr.getReferenceSpace()); if (xrFirst && --xrFirst === 0 && ui.screen) ui.place(); }
  G.hint = null; const pausedSolo = net.mode === 'solo' && G.playing && G.menuOpen; ui.update(dt); if (!G.level) { finish(dt); return; }
  if (!pausedSolo) G.t += dt; const active = G.playing;
  if (active) {
    if (!G.menuOpen && (G.xr ? input.left.down('stick') : input.down('pause'))) ui.open('pause'); else if (!G.menuOpen && input.down('journal')) ui.open('journal', { quick: 1 });
    if (!G.menuOpen && G.xr === false && input.device === 'key' && document.pointerLockElement !== canvas && frame.locked) ui.open('pause'); frame.locked = document.pointerLockElement === canvas;
    if (pausedSolo) { if (G.xr) { me.moveXRonly(); } }
    else { me.update(dt); if (net.isHost && !over) hostThink(dt); for (const m of G.monsters.values()) m.update(dt); if (me.down && !over && net.mode !== 'solo') { me.bleed -= dt; if (me.bleed <= 0) { me.bleed = 99; net.ask('bledout', {}); } } hole(); }
    for (const p of G.players.values()) if (p !== me.rec) updateOther(p, dt); if (exitT >= 0) { exitT -= dt; G.hint = ['', exitT > 1 ? 'LEAVING IN ' + Math.ceil(exitT) : '']; if (exitT < 1.1) fadeTo = 1; if (exitT <= 0) { exitT = 1e9; if (net.isHost) nextLevel(); } } else if (!things.exit.open && Math.hypot(me.head.x - things.exit.pos.x, me.head.z - things.exit.pos.z) < 1.6) G.hint = ['', 'LOCKED. IT WANTS ' + (LEVELS[G.level.index].quota - G.research.points) + ' MORE EVIDENCE'];
    if (net.mode !== 'solo') { sendT -= dt; if (sendT <= 0) { sendT = 1 / 18; net.cast('p', me.pose()); } if (net.isHost && (monT -= dt) <= 0) { monT = 1 / 12; net.cast('m', [...G.monsters.values()].map(m => m.pack())); } }
    if (audio.ctx?.state === 'suspended' && (soundHint -= dt) < 0) { soundHint = 12; G.toast('CLICK THE WINDOW ONCE TO TURN THE SOUND ON', 5); }
  } else if (stage) backstage(dt);
  if (!pausedSolo) { flicker(dt); fx.update(dt); things?.update(dt); } updatePreview(dt); if (self_) ownBody(dt); if (G.xr) hud.placeVR(dt);
  const [f, h] = active && !over ? fearOf() : [0, 0]; G.fear = damp(G.fear, f, 4, dt); G.hunt = damp(G.hunt || 0, h, h > (G.hunt || 0) ? 6 : 0.6, dt); audio.listener(me.head, me.headQ); audio.update(dt, { id: G.level.def.id, fear: G.fear, hunt: G.hunt, light: G.level.brightness(me.head.x, me.head.z) * 1.2, hp: active ? me.hp / 100 : 1, menu: !active });
  let nl = null, nd = 24; for (const p of G.players.values()) if (p !== me.rec && p.light && !p.down && p.to) { const d = p.head.distanceTo(me.head); if (d < nd) { nd = d; nl = p; } } lamp2.intensity = nl ? 12 : 0; if (nl) { const q = v3(0, 0, -1).applyQuaternion(nl.headQ); lamp2.position.copy(nl.head).addScaledVector(q, 0.12); lamp2.target.position.copy(nl.head).addScaledVector(q, 6); }
  finish(dt);
}
/** The soft spot on some levels: a shortcut to somewhere worse. */
function hole() { const a = G.level.anomalies.find(q => q.kind === 'hole'); if (!a || me.down || !me.grounded && me.head.y > 1.1) return; if (Math.hypot(me.head.x - a.pos.x, me.head.z - a.pos.z) < 0.5) { const p = G.level.randomSpot(me.head, 14, 60); me.spawn(p, openYaw(p)); me.hp = Math.max(5, me.hp - 15); hurtV = 0.7; fade = 1; audio.play('noclip'); G.toast('YOU NO-CLIPPED. THIS IS SOMEWHERE ELSE.', 4); } }
function nextLevel() { const i = G.level.index + 1; if (i >= LEVELS.length) { net.all('ending', {}); return; } store.set('unlocked', Math.max(store.get('unlocked', 0), i)); hostStart(i, true); }
function backstage(dt) {
  const s = stage; s.t += dt; if (G.xr) { me.lampOn = false; me.moveXRonly(); } else { me.headQ.setFromEuler(new THREE.Euler(Math.sin(G.t * 0.31) * 0.015 - 0.02, me.yaw + 0.22 + Math.sin(G.t * 0.17) * 0.05, Math.sin(G.t * 0.23) * 0.01, 'YXZ')); if (ui.screen === 'suit' || ui.screen === 'name') me.headQ.setFromEuler(new THREE.Euler(-0.06, me.yaw, 0, 'YXZ')); rig.position.copy(me.head); camera.position.set(0, 0, 0); camera.quaternion.copy(me.headQ); if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); } } me.lamp.intensity = 0;
  // every so often the lights drop, and he is nearer
  const c = s.t % 26; G.blackout = c > 23.6 && c < 25; if (G.blackout && !s.moved) { s.moved = true; s.d = s.d < 5.5 ? s.m.base : s.d - 2.6; s.m.pos.copy(s.o).addScaledVector(s.f, s.d); s.m.pos.y = 0; } if (c < 20) s.moved = false; s.m.update(dt); me.light.setScalar(0.3); me.cam.root.visible = me.vm.visible = false; me.weapons.forEach(w => { if (w) w.root.visible = false; });
}
/** In the headset you can look down and see your own legless self. */
function ownBody(dt) { const on = G.xr && G.playing && !me.down; self_.root.visible = on; if (!on) return; self_.head.copy(me.head).add(v3(0, -0.05, 0.10).applyAxisAngle(v3(0, 1, 0), me.bodyYaw)); self_.headQ.setFromEuler(new THREE.Euler(0, me.bodyYaw, 0)); self_.yaw = me.bodyYaw; me.hands.forEach((h, i) => { self_.hp[i].copy(h.g.root.position); self_.hq[i].copy(h.g.root.quaternion); }); self_.palm = [true, true]; self_.update(dt, { eye: 0.9, showHead: false }); self_.hands.forEach(h => { h.root.visible = false; }); }

function finish(dt) {
  hud.update(dt, G.playing); fade = damp(fade, fadeTo, fadeTo > fade ? 5 : 1.6, dt); G.flashV = damp(G.flashV || 0, 0, 3.2, dt); hurtV = damp(hurtV, me.down ? 0.8 : me.hp < 30 && G.playing ? 0.35 : 0, 3, dt); const u = veil.material.uniforms, c = u.c.value; if (fade > 0.01) { c.set(0, 0, 0, fade); u.e.value = 0; } else if (G.flashV > 0.01) { c.set(1, 1, 0.96, G.flashV); u.e.value = 0; } else if (G.xr) { c.set(0.35, 0, 0, hurtV * 0.8); u.e.value = 1; } else c.w = 0; veil.visible = c.w > 0.008;
  // In VR three.js has already pointed the renderer at the headset's own screen. setRenderTarget(null) here would draw to the page instead and leave the wearer in the dark.
  if (G.xr || !G.level) renderer.render(scene, camera); else if (opt.tape) { const p = post.m.uniforms; p.uT.value = performance.now() / 1000 % 100; p.uFear.value = G.playing ? G.fear * 0.8 : 0.05; p.uHurt.value = hurtV; p.uCam.value = damp(p.uCam.value, me.eye && G.playing ? 1 : 0, 14, dt); post.render(renderer, scene, camera); } else renderer.render(scene, camera);
  // a slow computer gets fewer pixels rather than a slideshow
  if (!G.xr && G.playing && !document.hidden) { slow += dt; if (++slowN === 90) { const a = slow / 90; if (a > 1 / 34 && res > 0.55 && !window.__test) { res = Math.max(0.55, res * 0.82); resize(); } slow = slowN = 0; } } input.end();
}

// ---------------------------------------------------------------- start
(async () => {
  ui.open('load', { k: 0 }); ui.draw();
  try { await Promise.all([document.fonts.load('40px VT323'), document.fonts.load('40px "Special Elite"')]); await loadAll(renderer, k => { ui.args.k = k; ui.draw(); }); }
  catch (e) { ui.args.text = 'COULD NOT LOAD THE GAME FILES. IT HAS TO BE OPENED FROM A WEB ADDRESS, NOT AS A FILE.'; ui.draw(); console.error(e); return; }
  fx.init(scene); const cam = new PhotoCam(scene); me = G.me = new Me(scene, camera, rig, cam); me.name = G.name; me.setLook(G.look); self_ = new Avatar(G.look, null); self_.root.visible = false; scene.add(self_.root); const sl = me.setLook.bind(me); me.setLook = l => { sl(l); self_.setLook(l); }; A.opt(); if (navigator.xr) A.vrOK = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  applyQuality(); backdrop(); ui.open('title');
  // One bad frame must not blank the headset: say what went wrong and draw the scene anyway.
  let lastErr = '';
  renderer.setAnimationLoop((now, xf) => {
    const screen = renderer.getRenderTarget();
    try { frame(now, xf); } catch (e) {
      if (e.message !== lastErr) { lastErr = e.message; console.error(e); G.toast('GAME ERROR: ' + String(e.message).slice(0, 90), 12); }
      try { renderer.xr.enabled = true; renderer.setRenderTarget(screen); renderer.render(scene, camera); } catch { /* nothing more to draw */ }
    }
  });
  const room = new URLSearchParams(location.search).get('room'); if (room) ui.open('join', { text: room.slice(0, 4).toUpperCase() }); if (room?.length === 4) A.join(room.toUpperCase()); window.__game = { G, net, input, ui, hud, me, audio, get things() { return things; }, renderer, hostStart, frame, THREE };
})();
