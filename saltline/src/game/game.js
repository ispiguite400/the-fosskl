/*
 * SALTLINE — the game: one scene, one loop, every system.
 */
import * as THREE from 'three';
import { World, SEA } from '../world/world.js';
import { Sky } from '../world/sky.js';
import { Assets } from '../entities/assets.js';
import { Character } from '../entities/character.js';
import { Vehicle } from '../entities/vehicle.js';
import { Input } from '../core/input.js';
import { Audio, STATIONS } from '../core/audio.js';
import { Voice } from '../core/voice.js';
import { FX } from './fx.js';
import { Traffic } from './traffic.js';
import { Peds } from './peds.js';
import { Police } from './police.js';
import { Combat } from './combat.js';
import { Player } from './player.js';
import { Swap, CREW, ORDER } from './swap.js';
import { Missions } from './missions.js';
import { GPS } from './gps.js';
import { HUD, UI } from '../ui/hud.js';
import { R, clamp, wrapAngle, fmtMoney } from '../core/util.js';

const SAVE_KEY = 'saltline.save.v1', SETTINGS_KEY = 'saltline.settings.v1';
const DEFAULT_SETTINGS = { voice: { enabled: true, provider: 'browser', azureKey: '', azureRegion: 'eastus', volume: 1, picks: {} }, vol: { master: 0.8, sfx: 0.9, music: 0.55 }, sens: 1, invertY: false, quality: 1, density: 1, dayMinutes: 24 };

export class Game {
  constructor(canvas) {
    this.THREE = THREE;
    this.canvas = canvas;
    this.settings = this.loadSettings();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 5000);
    this.input = new Input(canvas); this.input.sens = this.settings.sens; this.input.invertY = this.settings.invertY;
    this.input.onUnlock = () => { if (this.started && !this.paused && !this.ui.modal) this.pause(); };
    this.audio = new Audio(); this.audio.vol = { ...this.settings.vol };
    this.voice = new Voice(this.settings.voice);
    this.audio.speak = (who, text) => (this.player && this.player.vehicle && this.audio.radioOn ? this.voice.say(who, text, { ambient: true }) : Promise.resolve());
    this.characters = []; this.vehicles = []; this.threats = [];
    this.time = 0; this.hours = 9.5; this.paused = true; this.started = false;
    this.stats = { bestRace: 0 };
    this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4();
    this.applyQuality();
    addEventListener('resize', () => this.resize()); this.resize();
  }
  async load(onProgress) {
    onProgress(0.02, 'Raising the island');
    await tick();
    this.world = new World(this.scene);
    onProgress(0.3, 'Lighting the sky');
    await tick();
    this.sky = new Sky(this.scene);
    this.assets = new Assets();
    await this.assets.load((k, name) => onProgress(0.32 + k * 0.6, 'Forged models: ' + name));
    this.fx = new FX(this.scene);
    this.gps = new GPS(this.world);
    this.combat = new Combat(this);
    this.traffic = new Traffic(this); this.peds = new Peds(this); this.police = new Police(this);
    this.traffic.density = this.peds.density = this.settings.density;
    this.player = new Player(this);
    this.swap = new Swap(this);
    this.hud = new HUD(this); this.ui = new UI(this);
    this.missions = new Missions(this);
    this.world.placeLandmarks(this.assets);
    // Teo's boat, moored beside Pier 3
    this.boat = this.assets.prop('boat'); this.boat.position.set(58.5, SEA - 0.05, 826); this.scene.add(this.boat);
    this.world.addCollider({ type: 'box', x0: 57, x1: 60, z0: 821.5, z1: 830.5, top: 3 });
    onProgress(0.95, 'Painting portraits');
    this.portraits = this.makePortraits();
    onProgress(1, 'Ready');
  }

  /* ------------------------------------------------------------ start / save */
  newGame() {
    localStorage.removeItem(SAVE_KEY);
    const p = this.world.places.garage;
    this.swap.place('dez', p.x, p.z);
    this.hours = 9.5;
    this.missions.setupCards();
    // a car to start with, parked outside the garage
    const sp = this.world.parkingSpot(p.x + 6, p.z + 9, Math.PI / 2);
    const v = new Vehicle(this, 'sedan', sp.x, sp.z, sp.h, { paint: 'orange' }); v.keep = true; this.vehicles.push(v);
    this.begin();
    setTimeout(() => { if (this.player.id === 'dez' && !this.missions.active) this.intro(); }, 1500);
  }
  async intro() {
    this.hud.banner('SALTLINE', 'Isla Mareva', '#f08a3c');
    await this.voice.say('dez', 'Isla Mareva. Sun, sea, and everybody owes somebody.');
    await this.voice.say('dez', 'Vargas wants to see me at the cantina in Old Town. Probably about money. It is always about money.');
    this.hud.toast('Find the yellow V on the map (M) — Vargas has a job', 'info');
    this.hud.toast('Steal a car: walk up to one and press F', 'info');
  }
  continueGame() {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!d) return this.newGame();
    this.hours = d.hours ?? 10;
    for (const id of ORDER) Object.assign(this.swap.state[id], d.crew[id] || {}, { body: null });
    this.missions.done = new Set(d.done || []); this.missions.cards = new Set(d.cards || []);
    this.stats = d.stats || this.stats;
    const id = d.current || 'dez', s = this.swap.state[id], p = s.pos || this.world.places[CREW[id].home];
    this.swap.place(id, p.x, p.z);
    this.player.money = s.money;
    this.missions.setupCards();
    this.begin();
    this.hud.toast('Welcome back to Isla Mareva', 'info');
  }
  save() {
    if (!this.started) return;
    this.swap.saveCurrent();
    const crew = {};
    for (const id of ORDER) { const { body, ...rest } = this.swap.state[id]; crew[id] = rest; }
    const d = { v: 1, hours: this.hours, current: this.player.id, crew, done: [...this.missions.done], cards: [...this.missions.cards], stats: this.stats };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) { /* storage full or blocked */ }
  }
  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  loadSettings() { try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); return s ? deepMerge(structuredClone(DEFAULT_SETTINGS), s) : structuredClone(DEFAULT_SETTINGS); } catch (e) { return structuredClone(DEFAULT_SETTINGS); } }
  saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* blocked */ } }
  applyQuality() {
    const q = this.settings.quality;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 2][q]));
    this.renderer.shadowMap.enabled = q > 0;
    if (this.sky) { this.sky.sun.shadow.mapSize.set(q === 2 ? 4096 : 2048, q === 2 ? 4096 : 2048); if (this.sky.sun.shadow.map) { this.sky.sun.shadow.map.dispose(); this.sky.sun.shadow.map = null; } }
    this.camera.far = [1200, 2200, 4000][q]; this.camera.updateProjectionMatrix();
    this.resize();
  }
  resize() { this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  begin() {
    this.started = true; this.paused = false;
    this.input.wantLock = true; this.input.lock();
    document.body.classList.add('playing');
    this.audio.start();
  }
  pause() { if (this.paused || !this.started) return; this.paused = true; this.ui.pause(); }
  resume() { this.paused = false; this.input.lock(); }

  /* ------------------------------------------------------------ queries */
  vehiclesNear(x, z, r) { const o = []; for (const v of this.vehicles) if (Math.abs(v.pos.x - x) < r + 3 && Math.abs(v.pos.z - z) < r + 3) o.push(v); return o; }
  charactersNear(x, z, r) { const o = []; for (const c of this.characters) if (Math.abs(c.pos.x - x) < r && Math.abs(c.pos.z - z) < r) o.push(c); return o; }
  cameraSees(x, z, maxD) {
    const c = this.camera.position; if (Math.hypot(x - c.x, z - c.z) > maxD) return false;
    return this.frustum.containsPoint(new THREE.Vector3(x, this.world.groundAt(x, z) + 1, z));
  }
  threat(pos, r) { this.threats.push({ x: pos.x, z: pos.z, r, t: 0.2 }); if (pos.distanceTo && this.player.body && pos.distanceTo(this.player.position) < 60) this.lastCombat = this.time; }
  // the car a person standing at b could get into: the nearest whose body (not centre) is within reach
  enterableCar(b) {
    let best = null, bd = 3.4;
    for (const v of this.vehiclesNear(b.pos.x, b.pos.z, 7)) {
      if (v.wrecked || v.sinking || Math.abs(v.pos.y - b.pos.y) > 2.5) continue;
      for (const [cx, cz] of v.circles()) { const d = Math.hypot(cx - b.pos.x, cz - b.pos.z) - v.radius; if (d < bd) { bd = d; best = v; } }
    }
    return best;
  }
  removeVehicle(v) { const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1); v.dispose(); }
  removeCharacter(c) { const i = this.characters.indexOf(c); if (i >= 0) this.characters.splice(i, 1); c.dispose(); }

  /* ------------------------------------------------------------ events */
  onDeath(c, from, kind) {
    this.threat(c.pos, 30);
    if (c === this.player.body) { this.wasted(); return; }
    if (from === this.player.body) {
      this.lastCombat = this.time;
      // the dead sometimes leave something useful
      if (c.faction !== 'civ' && R() < 0.8) { const w = c.weapon === 'smg' ? 'smg' : 'pistol'; this.player.body.ammo[w] += w === 'smg' ? 30 : 12; if (this.player.body.weapon === 'fists') this.player.body.equip(w); this.hud.toast('+' + (w === 'smg' ? 30 : 12) + ' ' + (w === 'smg' ? 'SMG' : 'pistol') + ' rounds', 'info'); }
      if (c.faction === 'civ' && R() < 0.5) { const cash = 10 + Math.floor(R() * 60); this.player.money += cash; }
    }
  }
  onVehicleWrecked(v) { if (v === this.player.vehicle) this.hud.toast(v.drowned ? 'Your car is sinking — get out (F)' : 'The car is on fire — get out (F)!', 'bad'); }
  explode(x, y, z, src, scripted) {
    this.fx.explosion(x, y, z); this.audio.boom({ x, z });
    this.threat(new THREE.Vector3(x, y, z), 70);
    for (const c of this.charactersNear(x, z, 9)) { const d = Math.hypot(c.pos.x - x, c.pos.z - z); if (d < 8 && !c.vehicle) c.damage((8 - d) * 25, src, 'explosion'); }
    for (const v of this.vehiclesNear(x, z, 9)) if (v !== src) { const d = v.pos.distanceTo(new THREE.Vector3(x, v.pos.y, z)); if (d < 8) { v.hurt((8 - d) * 12, null, 'explosion'); if (v.mode === 'traffic') this.traffic.release(v); } }
    if (this.player.vehicle && this.player.vehicle.pos.distanceTo(new THREE.Vector3(x, y, z)) < 5 && this.player.vehicle === src) this.player.body.damage(80, null, 'explosion');
    if (!scripted && src && src.lastHit && src.lastHit.from === this.player.body) this.police.crime('explode', this.player.position);
    this.input.rumble(1, 1, 400);
    if (src && src.mode === 'player' && src === this.player.vehicle) { this.player.exit(); this.player.body.damage(60, null, 'explosion'); }
  }
  onEnterVehicle(v) {
    if (this.audio.station < 0) this.audio.station = Math.floor(R() * 2);
    this.audio.setRadio(true, this.audio.station);
    const st = STATIONS[this.audio.station]; this.hud.radio(st.name, st.tag);
  }
  onExitVehicle() { this.audio.setRadio(false); }
  radioNext() { const n = (this.audio.station + 1) % STATIONS.length; this.audio.setRadio(true, n); this.hud.radio(STATIONS[n].name, STATIONS[n].tag); this.quietDJ(); }
  radioOff() { this.audio.setRadio(false); this.hud.radio(null); this.quietDJ(); }
  // a station change cuts the DJ mid-sentence, never the story
  quietDJ() { const c = this.voice.current; if (c && c.opts.ambient) this.voice.cutAmbient(); }
  onHeatCleared() {}
  onSwitched(id) { this.hud.toast('Now playing as ' + CREW[id].name, 'info'); this.save(); }
  async call(who) {
    const lines = {
      vargas: ['Kid. You call me, I hear money. Come to the cantina when you are ready.', 'Not now. I am eating. Call me when something is on fire.'],
      nico: ['I do not know anything. Who is this? How did you get this number?', 'The Tiburones run out of the docks and Fábricas. Teal everything. Very fashionable. Very stupid.']
    };
    await this.voice.say(this.player.id, R.pick(['Hey. It is me.', 'You got a minute?', 'Talk to me.']));
    await this.voice.say(who, R.pick(lines[who]));
  }
  wasted() {
    if (this.player.dead) return;
    this.player.dead = true;
    this.hud.banner('FLATLINED', 'San Rafael Hospital patches you up · -$' + Math.min(500, Math.floor(this.player.money * 0.1)), '#ff5a5a');
    this.respawnAt('hospital', Math.min(500, Math.floor(this.player.money * 0.1)));
  }
  busted() {
    if (this.player.dead) return;
    this.player.dead = true;
    this.hud.banner('CUFFED', 'Released from Police HQ · guns confiscated · -$' + Math.min(800, Math.floor(this.player.money * 0.1)), '#7fb4d8');
    const b = this.player.body; b.ammo = { pistol: 0, smg: 0 }; b.clip = { pistol: 0, smg: 0 };
    this.respawnAt('police', Math.min(800, Math.floor(this.player.money * 0.1)));
  }
  respawnAt(place, cost) {
    if (this.missions.active) this.missions.fail(place === 'hospital' ? 'You were taken down.' : 'You were arrested.');
    setTimeout(() => {
      const p = this.world.places[place], id = this.player.id, old = this.player.body;
      if (this.player.vehicle) this.player.exit();
      this.police.clear();
      this.player.money = Math.max(0, this.player.money - cost);
      this.swap.saveCurrent();
      const st = this.swap.state[id]; st.health = 100; st.pos = null;
      if (place === 'police') { st.ammo = { pistol: 0, smg: 0 }; st.clip = { pistol: 0, smg: 0 }; st.weapon = 'fists'; }
      this.removeCharacter(old);
      this.swap.place(id, p.x, p.z);
      this.player.money = st.money; this.hours = (this.hours + 6) % 24;
    }, 3200);
  }

  /* ------------------------------------------------------------ the loop */
  update(dt) {
    const input = this.input;
    input.poll();
    this.pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    if (!this.started) return;
    // menus
    if (this.ui.modal && this.ui.modal.name === 'wheel') {
      this.ui.wheelMove(input.pad ? input.pad.axes[2] || 0 : 0, input.pad ? input.pad.axes[3] || 0 : 0);
      if (input.released('swap')) this.ui.wheelRelease();
      return;
    }
    if (input.pressed('pause')) { if (this.ui.modal) { this.ui.close(); this.resume(); this.saveSettings(); } else this.pause(); return; }
    if (input.pressed('map') && (!this.ui.modal || this.ui.modal.name === 'map')) { if (this.ui.modal) { this.ui.close(); this.resume(); } else { this.paused = true; this.ui.map(); } return; }
    if (input.pressed('phone') && !this.ui.modal && !this.player.dead) { this.paused = true; this.ui.phone(); return; }
    if (input.pressed('swap') && !this.ui.modal && !this.player.dead) { this.paused = true; this.ui.wheel(); return; }
    if (input.pressed('camera')) this.player.camMode = (this.player.camMode + 1) % 3;
    if (input.pressed('mute')) { this.settings.vol.master = this.settings.vol.master > 0 ? 0 : 0.8; this.audio.setVolume('master', this.settings.vol.master); }
    if (this.paused) return;
    this.time += dt;
    this.hours = (this.hours + dt * 24 / (this.settings.dayMinutes * 60)) % 24;
    // the player and the world around them
    const swapping = this.swap.update(dt);
    if (!swapping && !this.player.dead) this.player.update(dt, input);
    if (this.player.body && this.player.body.sceneT > 0) this.player.body.sceneT -= dt;
    this.updateVehicles(dt);
    this.player.body && this.player.body.update(dt);
    this.traffic.update(dt); this.peds.update(dt); this.police.update(dt);
    this.updateMissionActors(dt);
    this.missions.update(dt);
    this.collideCars(dt); this.carsHitPeople(dt);
    // drowning; and health comes back slowly once you have been out of trouble for a while
    const b = this.player.body;
    if (b && !this.player.dead && b.health < b.maxHealth && (!b.lastHit || this.time - b.lastHit.t > 8)) b.health = Math.min(b.maxHealth, b.health + dt * 5);
    if (b && b.inWater > 25 && !this.player.dead) b.damage(dt * 20, null, 'drown');
    if (b && b.inWater > 0 && !this.player.vehicle) this.hud.prompt('', 'Swim to shore');
    this.threats = this.threats.filter((t) => (t.t -= dt) > 0);
    // the sky, the city at night, sound
    const focus = this.player.position;
    this.sky.update(this.hours, dt, focus, this.camera, this.time, this.renderer);
    this.world.setNight(this.sky.night, this.time);
    const wu = this.world.waterUniforms; wu.uSky.value.copy(this.sky.skyColor); wu.uFog.value.copy(this.sky.fogColor); wu.uSun.value.copy(this.sky.sunDir); wu.uSunCol.value.copy(this.sky.sunColor).multiplyScalar(1 - this.sky.night);
    wu.uFogNear.value = this.scene.fog.near; wu.uFogFar.value = this.scene.fog.far;
    for (const m of this.world.roadMats || []) m.roughness = 0.9 - this.sky.wet * 0.55;
    this.fx.update(dt);
    if (this.boat) { this.boat.position.y = SEA - 0.05 + Math.sin(this.time * 1.1) * 0.06; this.boat.rotation.z = Math.sin(this.time * 0.8) * 0.025; this.boat.rotation.x = Math.sin(this.time * 0.6 + 1) * 0.012; }
    const v = this.player.vehicle;
    const sirens = this.police.cruisers.reduce((s, c) => Math.max(s, c.sirenOn && !c.wrecked ? 1 / (1 + c.pos.distanceTo(focus) / 40) : 0), 0);
    this.audio.update(v, v ? v.slip + (v.braking && Math.abs(v.speed) > 8 ? 3 : 0) : 0, sirens, focus);
    if (!swapping) this.player.updateCamera(dt, this.camera);
    this.hud.update(dt);
    // a prompt for the nearest car
    if (!this.player.vehicle && !this.missions.active && b && !this.player.dead) {
      const near = this.enterableCar(b);
      if (near) this.hud.prompt('F', near.mode === 'traffic' ? 'Steal the ' + near.T.label : 'Get in the ' + near.T.label);
    }
    // autosave now and then
    if ((this.saveT = (this.saveT || 0) + dt) > 60) { this.saveT = 0; this.save(); }
  }
  updateVehicles(dt) {
    const night = this.sky.night > 0.5;
    for (const v of this.vehicles) {
      if (v.mode === 'free' || v.mode === 'parked') {
        if (v.fleeing && !v.wrecked) this.flee(v, dt);
        else if (v.speed !== 0 || v.vel.lengthSq() > 0.01 || v.pos.y > this.world.groundAt(v.pos.x, v.pos.z, v.pos.y) + 0.3) v.drive(dt, { throttle: 0, brake: v.mode === 'parked' ? 1 : 0.25, steer: 0 });
      } else if (v.mode === 'pursuit' && v.fleeing && !v.wrecked) this.flee(v, dt);
      else if (v.mode === 'pursuit' && !this.police.cruisers.includes(v)) v.drive(dt, { throttle: 0, brake: 1, steer: 0 });
      v.update(dt, night);
    }
  }
  // a car running from the player: route to somewhere far and floor it
  flee(v, dt) {
    const P = this.player.position;
    if (!v.route || (v.routeT -= dt) <= 0) {
      const far = Object.values(this.world.places).sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z))[R.int(0, 2)];
      v.route = this.gps.route(v.pos.x, v.pos.z, far.x, far.z, 10); v.ri = 0; v.routeT = 8;
    }
    while (v.ri < v.route.length - 1 && Math.hypot(v.route[v.ri][0] - v.pos.x, v.route[v.ri][1] - v.pos.z) < 12) v.ri++;
    const [tx, tz] = v.route[v.ri], want = Math.atan2(tx - v.pos.x, tz - v.pos.z), err = wrapAngle(v.heading - want);
    v.drive(dt, { throttle: Math.abs(err) > 1.4 ? 0.3 : 0.92, brake: Math.abs(err) > 1.4 && v.speed > 12 ? 0.6 : 0, steer: clamp(err * 2.2, -1, 1), handbrake: false });
  }
  updateMissionActors(dt) {
    // gang members in a mission fight the player; everyone else spawned by a mission just updates
    for (const c of this.characters) {
      if (c === this.player.body || c.faction === 'police' || this.peds.list.includes(c)) continue;
      if (c.faction === 'gang' && !c.dead && c.ai && c.ai.aggro !== false && !this.player.dead) this.combat.fightAI(c, dt, this.player.target, { range: 50, accuracy: 0.3, keep: 10 });
      else if (!c.dead && c.ai && c.ai.mode === 'flee') { const a = c.ai, dx = c.pos.x - a.from.x, dz = c.pos.z - a.from.z, l = Math.hypot(dx, dz) || 1; c.walk(dt, dx / l * 5, dz / l * 5); c.face(Math.atan2(dx, dz), dt); c.play('run'); }
      else if (!c.dead && !c.ai) c.walk(dt, 0, 0);
      if (c.faction === 'gang' && c.dead && c.deadTime > 40 && !c.keep) { this.removeCharacter(c); continue; }
      c.update(dt);
    }
    // the crew member left behind after a swap walks with the crowd (handled by peds)
  }
  // cars against cars: separate them and trade momentum; a hit knocks traffic loose
  collideCars() {
    const V = this.vehicles;
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      const a = V[i], b = V[j];
      if (Math.abs(a.pos.x - b.pos.x) > 7 || Math.abs(a.pos.z - b.pos.z) > 7 || Math.abs(a.pos.y - b.pos.y) > 2.5) continue;
      let best = null;
      for (const [ax, az] of a.circles()) for (const [bx, bz] of b.circles()) {
        const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), m = a.radius + b.radius;
        if (d < m && (!best || d < best.d)) best = { d, nx: dx / (d || 1), nz: dz / (d || 1), m };
      }
      if (!best) continue;
      const pen = best.m - best.d, ma = a.T.mass, mb = b.T.mass, ka = mb / (ma + mb), kb = ma / (ma + mb);
      a.pos.x -= best.nx * pen * ka; a.pos.z -= best.nz * pen * ka; b.pos.x += best.nx * pen * kb; b.pos.z += best.nz * pen * kb;
      const rv = (b.vel.x - a.vel.x) * best.nx + (b.vel.y - a.vel.y) * best.nz;
      if (rv < 0) {
        const j2 = -1.3 * rv;
        a.vel.x -= best.nx * j2 * ka; a.vel.y -= best.nz * j2 * ka; b.vel.x += best.nx * j2 * kb; b.vel.y += best.nz * j2 * kb;
        const hit = -rv;
        if (hit > 3) {
          for (const v of [a, b]) { if (v.mode === 'traffic') this.traffic.release(v); }
          if (hit > 5) { a.hurt(hit * 1.4, null, 'crash'); b.hurt(hit * 1.4, null, 'crash'); this.threat(a.pos, 25); }
          const pv = this.player.vehicle;
          if (pv && (a === pv || b === pv)) { const other = a === pv ? b : a; if (other.T.police && hit > 4) this.police.crime('ramCop', pv.pos, { direct: true }); this.input.rumble(Math.min(1, hit / 15), 0.5, 160); }
        }
      }
    }
  }
  // cars against people: a hit at speed knocks them down
  carsHitPeople() {
    for (const v of this.vehicles) {
      const sp = Math.hypot(v.vel.x, v.vel.y);
      if (sp < 3) continue;
      for (const c of this.charactersNear(v.pos.x, v.pos.z, 4)) {
        if (c.dead || c.vehicle || c === v.driver) continue;
        if (!v.pushOut(c.pos.x, c.pos.z, c.radius)) continue;
        const from = v === this.player.vehicle ? this.player.body : null;
        c.damage(sp * 5.5, from, 'car');
        c.vel.x += v.vel.x * 0.8; c.vel.z += v.vel.y * 0.8; c.vy = 3; c.onGround = false;
        this.fx.puff(c.pos.x, c.pos.y + 1, c.pos.z, 'blood'); this.audio.punch();
        if (from) { if (c.faction === 'civ') this.police.crime(c.dead ? 'killPed' : 'hitPed', v.pos); if (c.faction === 'police') this.police.crime('killCop', v.pos, { direct: true }); }
        if (c.ai && c.faction === 'civ') this.peds.scare(c, v.pos, true);
      }
    }
  }
  render() { this.renderer.render(this.scene, this.camera); }

  /* ------------------------------------------------------------ portraits for the wheel */
  makePortraits() {
    const out = {}, rt = new THREE.WebGLRenderTarget(256, 256), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#ffffff', '#554433', 1.6)); const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(1, 2, 2); scene.add(key);
    scene.background = new THREE.Color('#1c2430');
    const buf = new Uint8Array(256 * 256 * 4), cv = document.createElement('canvas'); cv.width = cv.height = 256; const ctx = cv.getContext('2d');
    for (const id of ORDER) {
      const ch = this.assets.character(CREW[id].model);
      scene.add(ch.root);
      const h = ch.height;
      cam.position.set(0.35, h * 0.92, 1.25); cam.lookAt(0, h * 0.9, 0);
      ch.root.rotation.y = 0.25;
      this.renderer.setRenderTarget(rt); this.renderer.render(scene, cam); this.renderer.readRenderTargetPixels(rt, 0, 0, 256, 256, buf); this.renderer.setRenderTarget(null);
      const img = ctx.createImageData(256, 256);
      for (let y = 0; y < 256; y++) img.data.set(buf.subarray((255 - y) * 1024, (256 - y) * 1024), y * 1024);
      ctx.putImageData(img, 0, 0); out[id] = cv.toDataURL('image/png');
      scene.remove(ch.root);
    }
    rt.dispose();
    return out;
  }
}
function tick() { return new Promise((r) => setTimeout(r, 0)); }
function deepMerge(a, b) { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }
export { SEA, Character, fmtMoney };
