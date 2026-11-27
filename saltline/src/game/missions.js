/*
 * The story and the side jobs.
 *
 * Missions are written as async scripts against a small toolkit (talk, mark
 * a place, spawn a car or enemies, wait for something, ask for a swap). A
 * failure (death, a wrecked key car, a target that got away) cancels the
 * script and offers a retry. Every line is spoken with the voice system.
 *
 *   1  Wheelman      (Dez)  a package from the docks, and the police who were tipped off
 *   2  Old Friends   (Sol)  an informant at Playa Larga, an ambush, a getaway car
 *   3  Low Tide      (Teo)  his stolen car, back from the Tiburones lot
 *   4  Three Kings   (all)  the Banco Mareva job — the crew switch mid-mission
 *   Side: Coastline Sprint (Dez's time trial), Fares (any car), Postcards (collectibles)
 */
import * as THREE from 'three';
import { Character } from '../entities/character.js';
import { Vehicle } from '../entities/vehicle.js';
import { R, fmtMoney } from '../core/util.js';
import { CREW } from './swap.js';

class Failed extends Error {}
class Cancelled extends Error {}

export const STORY = [
  { id: 'wheelman', title: 'Wheelman', who: 'dez', at: 'cantina', letter: 'V', needs: [], blurb: 'Vargas has a pickup at the docks.' },
  { id: 'oldfriends', title: 'Old Friends', who: 'sol', at: 'solApt', letter: 'S', needs: ['wheelman'], blurb: 'An informant says he knows who pays the Tiburones.' },
  { id: 'lowtide', title: 'Low Tide', who: 'teo', at: 'teoBoat', letter: 'T', needs: ['oldfriends'], blurb: 'Someone stole Teo\'s car. From his own pier.' },
  { id: 'threekings', title: 'Three Kings', who: 'any', at: 'cantina', letter: 'V', needs: ['lowtide'], blurb: 'The Banco Mareva job. All three of you.' }
];
export const SIDE = [
  { id: 'race', title: 'Coastline Sprint', who: 'dez', at: 'raceStart', letter: 'R', needs: ['wheelman'], repeat: true, blurb: 'A time trial along the coast in a Vela GT.' }
];

export class Missions {
  constructor(game) {
    this.game = game; this.active = null; this.done = new Set(); this.waiters = [];
    this.spawned = []; this.markers = []; this.fails = []; this.noHeat = false;
    this.fare = null; this.cards = new Set();
    game.world.places.raceStart = { x: 560, z: 255, name: 'Sprint start' };
    game.world.places.bar = { x: 1010, z: 140, name: 'Beach bar' };
    game.world.places.hangar = { x: -1012, z: -100, name: 'Hangar 2' };
    this.beacon = this.makeBeacon();
  }
  makeBeacon() {
    const g = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 1.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    cyl.position.y = 0.6; g.add(cyl);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 60, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.25, depthWrite: false }));
    col.position.y = 30; g.add(col);
    g.visible = false; this.game.scene.add(g);
    return g;
  }
  // story missions and side jobs whose start marker is live for the current character
  available() {
    const g = this.game, id = g.player.id;
    return [...STORY, ...SIDE].filter((d) => (d.repeat || !this.done.has(d.id)) && d.needs.every((n) => this.done.has(n)) && (d.who === 'any' || d.who === id) && (!d.after || this.done.has(d.after)));
  }
  start(def) {
    if (this.active) return;
    const g = this.game;
    this.active = { def, swapTo: null, t0: g.time };
    this.fails = []; this.waiters = [];
    g.hud.banner(def.title, def.blurb, '#ffd166');
    g.audio.cash();
    const script = SCRIPTS[def.id];
    script(this.toolkit()).then(() => this.complete(def), (e) => {
      if (e instanceof Failed) this.fail(e.message);
      else if (!(e instanceof Cancelled)) { console.error(e); this.fail('Something went wrong'); }
    });
  }
  complete(def) {
    const g = this.game;
    this.cleanup();
    this.active = null;
    if (!def.repeat) this.done.add(def.id);
    g.hud.objective('');
    g.save();
  }
  fail(why) {
    const g = this.game, def = this.active && this.active.def;
    this.cleanup(); this.active = null;
    g.hud.objective('');
    g.hud.banner('Job failed', why, '#ff5a5a');
    if (def) setTimeout(() => g.ui.confirm('Retry "' + def.title + '"?', () => this.start(def)), 2600);
  }
  cancel() { if (this.active) { this.rejectAll(new Cancelled()); this.cleanup(); this.active = null; this.game.hud.objective(''); } }
  rejectAll(err) { for (const w of this.waiters) w.reject(err); this.waiters = []; }
  cleanup() {
    const g = this.game;
    this.rejectAll(new Cancelled());
    this.beacon.visible = false; g.hud.setRoute(null); g.hud.clearBlips('mission');
    for (const o of this.spawned) {
      if (o instanceof Vehicle) { if (o !== g.player.vehicle) { o.keep = false; o.mode = o.mode === 'player' ? 'player' : 'free'; g.traffic.cars.push(o); } }
      else if (o instanceof Character && o !== g.player.body) { o.keep = false; if (!o.dead) o.ai = { mode: 'flee', t: 8, from: o.pos.clone(), walk: g.world.sidewalks[0], u: 0, dir: 1, speed: 1.3, onHurt: () => {} }; g.peds.list.push(o); }
    }
    this.spawned = []; this.noHeat = false;
    if (this.active) this.active.swapTo = null;
  }
  update(dt) {
    const g = this.game;
    // side gigs and collectibles run alongside everything
    this.updateFare(dt); this.updateCards();
    if (this.active) {
      for (const f of this.fails) if (f.fn()) { this.rejectAll(new Failed(f.why)); return; }
      for (const w of this.waiters.slice()) if (w.fn(dt)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.resolve(); }
      return;
    }
    // start markers: walk or drive into one and press F
    if (g.player.dead || g.swap.trans) return;
    const P = g.player.position;
    for (const d of this.available()) {
      const p = g.world.places[d.at];
      if (Math.hypot(P.x - p.x, P.z - p.z) < 5) {
        g.hud.prompt('F', 'Start "' + d.title + '"');
        if (g.input.pressed('enter') && !g.player.vehicle) this.start(d);
        else if (g.input.pressed('enter') && g.player.vehicle) { g.player.exit(); this.start(d); }
        return;
      }
    }
  }

  /* --------------------------------------------------------- the toolkit */
  toolkit() {
    const g = this.game, M = this;
    const waitFor = (fn) => new Promise((resolve, reject) => M.waiters.push({ fn, resolve, reject }));
    const P = () => g.player.position;
    const k = {
      g,
      say: async (who, text) => { if (!M.active) throw new Cancelled(); await g.voice.say(who, text); if (!M.active) throw new Cancelled(); },
      obj: (text) => g.hud.objective(text),
      wait: (s) => { let t = 0; return waitFor((dt) => (t += dt) >= s); },
      waitFor,
      failIf: (fn, why) => M.fails.push({ fn, why }),
      clearFails: () => { M.fails = []; },
      place: (name) => g.world.places[name],
      // go somewhere: a beacon, a blip and a GPS route; options: r, inCar, stop, onFoot
      goTo: (pl, o = {}) => {
        const p = typeof pl === 'string' ? g.world.places[pl] : pl, r = o.r || 6;
        M.beacon.visible = true; M.beacon.position.set(p.x, g.world.groundAt(p.x, p.z), p.z); M.beacon.scale.setScalar(r / 3);
        g.hud.clearBlips('mission'); g.hud.blip('mission', p.x, p.z, '#ffd166', 'target'); g.hud.setRoute([p.x, p.z]);
        return waitFor(() => {
          const d = Math.hypot(P().x - p.x, P().z - p.z);
          const ok = d < r && (!o.inCar || g.player.vehicle) && (!o.car || g.player.vehicle === o.car) && (!o.stop || !g.player.vehicle || Math.abs(g.player.vehicle.speed) < 3) && (!o.onFoot || !g.player.vehicle);
          if (ok) { M.beacon.visible = false; g.hud.clearBlips('mission'); g.hud.setRoute(null); }
          return ok;
        });
      },
      car: (kind, x, z, h, paint) => {
        const sp = g.world.parkingSpot(x, z, h);                         // never inside a building
        const v = new Vehicle(g, kind, sp.x, sp.z, sp.h, { paint, mode: 'parked' });
        v.keep = true; g.vehicles.push(v); M.spawned.push(v); return v;
      },
      person: (type, x, z, o = {}) => {
        const c = new Character(g, type, x, z, { faction: o.faction || 'civ', health: o.health || 100, name: o.name });
        c.keep = true; c.ai = o.ai || null; g.characters.push(c); M.spawned.push(c); return c;
      },
      enemies: (n, x, z, o = {}) => {
        const list = [];
        for (let i = 0; i < n; i++) {
          const a = i / n * Math.PI * 2 + R() * 0.5, d = (o.spread || 14) * (0.6 + R() * 0.6);
          const c = k.person('thug', x + Math.cos(a) * d, z + Math.sin(a) * d, { faction: 'gang', health: o.health || 80, name: 'Tiburón' });
          const w = o.smg && i % 2 === 0 ? 'smg' : 'pistol';
          c.ammo[w] = 999; c.clip[w] = w === 'smg' ? 30 : 15; c.equip(w);
          c.ai = { mode: 'fight', t: 1 + R() * 2, strafe: R() < 0.5 ? 1 : -1, aggro: o.aggro !== false, onHurt: () => { c.ai.aggro = true; } };
          c.heading = Math.atan2(P().x - c.pos.x, P().z - c.pos.z);
          list.push(c);
        }
        M.enemies = (M.enemies || []).concat(list);
        g.hud.clearBlips('enemy');
        for (const c of list) g.hud.blip('enemy', c, null, '#ff4d4d', 'enemy');
        return list;
      },
      allDead: (list) => waitFor(() => list.every((c) => c.dead)),
      heat: (l) => g.police.setLevel(l, P()),
      noHeat: () => waitFor(() => g.police.level === 0),
      // ask for a switch: the wheel lights that character up; the job waits until you take it
      swapTo: async (id, why) => {
        if (g.player.id === id) return;
        M.active.swapTo = id;
        k.obj('Switch to ' + CREW[id].short + ' — hold TAB' + (why ? ' · ' + why : ''));
        g.hud.toast(CREW[id].short + ' is ready — hold TAB to switch', 'ability');
        await waitFor(() => g.player.id === id && !g.swap.trans);
        M.active.swapTo = null;
      },
      reward: (amount, to) => {
        const ids = to || [g.player.id];
        for (const id of ids) { if (id === g.player.id) g.player.money += amount; else g.swap.state[id].money += amount; }
        g.hud.banner('Job done', fmtMoney(amount) + (ids.length > 1 ? ' each' : ''), '#7cff9a');
        g.audio.cash();
      },
      unlock: (id) => g.swap.unlock(id)
    };
    return k;
  }

  /* ------------------------------------------------------------ fares */
  startFare() {
    const g = this.game;
    if (this.fare || this.active) return g.hud.toast('Finish what you are doing first', 'info');
    if (!g.player.vehicle) return g.hud.toast('You need a car for fares', 'info');
    const P = g.player.position, s = g.world.sidewalkNear(P.x, P.z, 300, 90, R) || g.world.sidewalkNear(P.x, P.z, 900, 90, R);
    if (!s) return g.hud.toast('No fares out here — try nearer town', 'info');
    const c = new Character(g, R() < 0.5 ? 'ped_m' : 'ped_w', s.x, s.z, { faction: 'civ' });
    c.keep = true; c.ai = null; c.play('idle'); g.characters.push(c);
    this.fare = { stage: 'pickup', c, pos: { x: s.x, z: s.z } };
    g.hud.blip('fare', s.x, s.z, '#5bc8c8', 'target'); g.hud.setRoute([s.x, s.z]);
    g.hud.objective('Fare: pick up the passenger');
  }
  updateFare(dt) {
    const g = this.game, F = this.fare; if (!F) return;
    const P = g.player.position, v = g.player.vehicle;
    if (F.stage === 'pickup') {
      F.c.face(Math.atan2(P.x - F.c.pos.x, P.z - F.c.pos.z), dt, 3); F.c.update(dt);
      if (F.c.dead) return this.endFare('Your passenger is... not going anywhere.');
      if (v && Math.hypot(P.x - F.pos.x, P.z - F.pos.z) < 9 && Math.abs(v.speed) < 2) {
        g.removeCharacter(F.c);
        const places = Object.values(g.world.places).filter((p) => Math.hypot(p.x - P.x, p.z - P.z) > 400);
        const to = places[Math.floor(R() * places.length)];
        const dist = Math.hypot(to.x - P.x, to.z - P.z);
        Object.assign(F, { stage: 'drive', to, pay: Math.round(60 + dist * 0.35), t: 30 + dist / 11, v });
        g.hud.clearBlips('fare'); g.hud.blip('fare', to.x, to.z, '#5bc8c8', 'target'); g.hud.setRoute([to.x, to.z]);
        g.voice.say(R() < 0.5 ? 'ped' : 'pedf', R.pick(['Take me to ' + to.name + '. And step on it.', to.name + ', please. I am late.', 'Hi! ' + to.name + '. Your car smells like gunpowder.']), { ambient: true });
      }
    } else if (F.stage === 'drive') {
      F.t -= dt;
      g.hud.objective('Fare to ' + F.to.name + ' · ' + Math.max(0, Math.ceil(F.t)) + 's · ' + fmtMoney(F.pay));
      if (g.player.vehicle !== F.v) return this.endFare('You left your passenger.');
      if (Math.hypot(P.x - F.to.x, P.z - F.to.z) < 12 && Math.abs(F.v.speed) < 3) {
        const tip = F.t > 0 ? Math.round(F.pay * 0.4) : 0;
        g.player.money += F.pay + tip; g.audio.cash();
        g.hud.banner('Fare complete', fmtMoney(F.pay) + (tip ? ' + ' + fmtMoney(tip) + ' tip' : ''), '#5bc8c8');
        this.endFare();
      }
    }
  }
  endFare(why) { const g = this.game; if (why) g.hud.toast(why, 'bad'); if (this.fare && this.fare.c && !this.fare.c.dead && this.fare.stage === 'pickup') g.removeCharacter(this.fare.c); this.fare = null; g.hud.clearBlips('fare'); g.hud.setRoute(null); g.hud.objective(''); }

  /* ------------------------------------------------------------ postcards */
  setupCards() {
    const g = this.game, pl = g.world.places;
    this.cardSpots = [
      ['lighthouse', 0, 6], ['observatory', 6, 8], ['casino', -6, 4], ['bank', -26, -20], ['airfield', 10, 30], ['pier', 0, 10], ['beach', 30, -60], ['hospital', 10, 6],
      ['cantina', -10, 30], ['docks', 120, 0], ['warehouse', -60, -4], ['police', -30, 20]
    ].map(([n, dx, dz], i) => ({ id: i, x: pl[n].x + dx, z: pl[n].z + dz, name: pl[n].name }));
    const geo = new THREE.PlaneGeometry(0.9, 0.6), mat = new THREE.MeshBasicMaterial({ color: '#ffe8a8', side: THREE.DoubleSide });
    for (const c of this.cardSpots) {
      if (this.cards.has(c.id)) continue;
      const m = new THREE.Mesh(geo, mat); m.position.set(c.x, g.world.groundAt(c.x, c.z) + 1.2, c.z); g.scene.add(m); c.mesh = m;
    }
  }
  updateCards() {
    const g = this.game; if (!this.cardSpots) return;
    const P = g.player.position, t = g.time;
    for (const c of this.cardSpots) {
      if (!c.mesh) continue;
      c.mesh.rotation.y = t * 2; c.mesh.position.y = g.world.groundAt(c.x, c.z) + 1.2 + Math.sin(t * 3 + c.id) * 0.15;
      if (Math.hypot(P.x - c.x, P.z - c.z) < 2.2 && Math.abs(P.y + 1 - c.mesh.position.y) < 3) {
        g.scene.remove(c.mesh); c.mesh = null; this.cards.add(c.id);
        g.player.money += 250; g.audio.cash();
        g.hud.toast('Postcard from ' + c.name + ' (' + this.cards.size + '/12) +$250', 'good');
        if (this.cards.size === 12) { g.player.money += 5000; g.hud.banner('Every postcard', 'Greetings from Isla Mareva · +$5,000', '#ffd166'); }
        g.save();
      }
    }
  }
}

/* ===================================================================== scripts */
const SCRIPTS = {
  async wheelman(k) {
    const { g } = k;
    await k.say('vargas', 'Dez. Sit. No, do not sit, there is no time. You still drive like the island owes you money?');
    await k.say('dez', 'The island does owe me money. So do you, actually.');
    await k.say('vargas', 'Ha. A package came in at Warehouse Nine, down at the docks. Pick it up. Bring it here. Quietly.');
    await k.say('dez', 'Quietly. Sure. What is in it?');
    await k.say('vargas', 'Paperwork. Very heavy paperwork. Take my green sedan, it is outside.');
    const c = k.place('cantina');
    const car = k.car('sedan', c.x + 9, c.z + 14, 0, 'green');
    k.failIf(() => car.wrecked, 'Vargas\'s car was destroyed.');
    k.obj('Get in Vargas\'s green sedan');
    g.hud.blip('mission', car, null, '#7cff9a', 'car');
    await k.waitFor(() => g.player.vehicle === car);
    g.hud.clearBlips('mission');
    k.obj('Drive to Warehouse 9 at the Docks');
    await k.goTo('warehouse', { r: 7, car, stop: true });
    k.obj('Wait while the package is loaded');
    await k.say('dez', 'I am here. Anybody home?');
    await k.wait(2.5);
    g.hud.toast('A dock worker drops a heavy case in the trunk', 'info');
    await k.say('dispatch', 'All units, a suspicious green sedan leaving the docks. Respond and stop it.');
    k.heat(2);
    await k.say('dez', 'Paperwork. Right. Thanks, Vargas.');
    k.obj('Lose the police');
    await k.noHeat();
    k.obj('Bring the package to Cantina Vargas');
    await k.goTo('cantina', { r: 12, car, stop: true });
    await k.say('vargas', 'Not a scratch. Well. Some scratches. Good work, kid.');
    await k.say('vargas', 'A friend of mine could use a driver like you. An ex-detective. Sol Vega. She will find you. She finds everybody.');
    k.reward(3000);
    k.unlock('sol');
  },

  async oldfriends(k) {
    const { g } = k;
    await k.say('sol', 'Nico. It is Sol. You said you had something on the Tiburones.');
    await k.say('nico', 'Not on the phone, detective. The beach bar at Playa Larga. Come alone. Come now.');
    await k.say('sol', 'I am not a detective anymore, Nico.');
    await k.say('nico', 'Then why do you still talk like one?');
    k.obj('Get to the beach bar at Playa Larga');
    await k.goTo('bar', { r: 30 });
    const b = k.place('bar');
    const nico = k.person('ped_m', b.x, b.z, { name: 'Nico' });
    nico.ai = null; nico.play('idle');
    k.obj('Meet Nico at the bar');
    await k.goTo({ x: b.x, z: b.z, name: 'Nico' }, { r: 6, onFoot: true });
    await k.say('nico', 'Sol! They followed me, I swear I did not tell them, I swear—');
    nico.ai = { mode: 'flee', t: 30, from: g.player.position.clone(), walk: g.world.sidewalks[0], u: 0, dir: 1, speed: 1.4, onHurt: () => {} };
    g.peds.list.push(nico);
    const foes = k.enemies(4, b.x, b.z, { spread: 18 });
    g.lastCombat = g.time;
    k.obj('Take out the Tiburones');
    g.hud.toast('Tip: press C for Scanner — it marks every enemy through walls', 'ability');
    await k.allDead(foes);
    await k.say('sol', 'One of them is running for a car. Not today.');
    const s = g.world.sidewalkNear(b.x, b.z, 70, 30, R) || { x: b.x - 40, z: b.z };
    const run = k.car('coupe', s.x, s.z, 0, 'teal');
    run.mode = 'pursuit'; run.keep = true; run.fleeing = true; run.health = 70;
    run.seat(new Character(g, 'thug', run.pos.x, run.pos.z, { faction: 'gang' }));
    k.failIf(() => run.pos.distanceTo(g.player.position) > 480, 'The getaway car escaped.');
    g.hud.blip('mission', run, null, '#ff4d4d', 'car');
    k.obj('Stop the getaway car — ram it or shoot it until it is wrecked');
    await k.waitFor(() => run.wrecked || run.health < 15);
    k.clearFails(); g.hud.clearBlips('mission');
    await k.say('sol', 'Well. A Banco Mareva key card, in a Tiburones car. Interesting.');
    await k.say('nico', 'Sol, you alive? Listen. There is an old fisherman at the docks who knows the Tiburones better than anyone. Teo. He hates them. He hates everybody.');
    k.reward(4000);
    k.unlock('teo');
  },

  async lowtide(k) {
    const { g } = k;
    await k.say('teo', 'Forty years I fish this water. Forty. And some kid in a teal hat takes my car from my own pier.');
    await k.say('teo', 'The Tiburones keep a lot in Fábricas. They think I am old. I am. That is not the same as slow.');
    k.obj('Go to the Tiburones lot in Fábricas');
    await k.goTo('lot', { r: 40 });
    const lot = k.place('lot');
    const car = k.car('sedan', lot.x, lot.z, 0.4, 'maroon');
    car.health = 120;
    k.failIf(() => car.wrecked, 'Teo\'s car was destroyed.');
    const foes = k.enemies(5, lot.x, lot.z, { spread: 16 });
    g.lastCombat = g.time;
    k.obj('Clear out the Tiburones');
    g.hud.toast('Tip: press C for Bulwark — take less damage, flatten anyone with one punch', 'ability');
    await k.allDead(foes);
    k.obj('Take back your car');
    g.hud.blip('mission', car, null, '#7cff9a', 'car');
    await k.waitFor(() => g.player.vehicle === car);
    g.hud.clearBlips('mission');
    await k.say('dispatch', 'Reports of a disturbance in Fábricas. Units in the area, respond.');
    k.heat(1);
    k.obj('Drive it home to Pier 3');
    await k.goTo('teoBoat', { r: 14, car, stop: true });
    await k.say('teo', 'There. It smells of their cheap cologne now. I will burn the seats.');
    await k.say('vargas', 'Teo, my old friend. I hear you met my other friends. Come to the cantina. All three of you. I have a job for a driver, a detective, and a man with nothing to lose.');
    await k.say('teo', 'I have plenty to lose. I have a boat.');
    k.reward(3500);
  },

  async threekings(k) {
    const { g } = k;
    await k.say('vargas', 'Banco Mareva. The vault holds the Tiburones\' money. The money that pays half the police on this island.');
    await k.say('sol', 'So we rob the robbers, and the cops do not dare report it.');
    await k.say('dez', 'I like it. I do not love it. I like it.');
    await k.say('teo', 'When do I hit something?');
    await k.say('vargas', 'Soon. Sol looks first.');
    // Part one: Sol cases the bank
    await k.swapTo('sol', 'she cases the bank');
    k.obj('Case Banco Mareva in Downtown');
    await k.goTo('bank', { r: 10, onFoot: true });
    k.obj('Watch the guards — stay in the circle');
    const bank = k.place('bank');
    let watched = 0;
    await k.goTo(bank, { r: 10 });
    await k.waitFor((dt) => { const d = g.player.position.distanceTo(new THREE.Vector3(bank.x, g.player.position.y, bank.z)); watched = d < 12 ? watched + dt : 0; g.hud.progress(watched / 5); return watched >= 5; });
    g.hud.progress(null);
    await k.say('sol', 'Two guards out front. One camera, broken since the last hurricane. Back door on the alley. We go now.');
    // Part two: Teo brings the distraction
    await k.swapTo('teo', 'he brings the distraction');
    const hq = k.place('police');
    const cruiser = k.car('cruiser', hq.x - 9, hq.z + 6, 0, null);
    k.failIf(() => cruiser.wrecked && !g.missions.blownUp, 'The cruiser was wrecked too early.');
    k.obj('Steal a police cruiser from outside Police HQ');
    g.hud.blip('mission', cruiser, null, '#7fb4d8', 'car');
    await k.waitFor(() => g.player.vehicle === cruiser);
    g.hud.clearBlips('mission');
    k.heat(2);
    await k.say('teo', 'A police car. My mother would be proud. She hated police.');
    k.obj('Park the cruiser in front of Banco Mareva');
    await k.goTo({ x: bank.x + 12, z: bank.z - 9, name: 'In front of the bank' }, { r: 9, car: cruiser, stop: true });   // the street outside
    k.obj('Get out and get clear — it is rigged');
    await k.waitFor(() => !g.player.vehicle);
    await k.wait(4);
    g.missions.blownUp = true;
    g.explode(cruiser.pos.x, cruiser.pos.y + 0.8, cruiser.pos.z, cruiser, true);
    k.clearFails();
    k.heat(3);
    await k.say('dispatch', 'Explosion at Banco Mareva! All units, all units!');
    // Part three: Dez drives
    await k.swapTo('dez', 'he is the getaway driver');
    const getaway = g.player.vehicle && g.player.vehicle.kind === 'coupe' ? g.player.vehicle : k.car('coupe', g.player.position.x + 4, g.player.position.z + 4, g.player.body.heading, 'black');
    k.failIf(() => getaway.wrecked, 'The getaway car was wrecked.');
    if (g.player.vehicle !== getaway) {
      k.obj('Get in the getaway car');
      g.hud.blip('mission', getaway, null, '#7cff9a', 'car');
      await k.waitFor(() => g.player.vehicle === getaway);
      g.hud.clearBlips('mission');
    }
    k.obj('Pick up the crew at the bank\'s back door');
    await k.goTo('bankBack', { r: 9, car: getaway, stop: true });
    await k.say('sol', 'Drive.');
    await k.say('teo', 'Drive faster than that.');
    k.heat(4);
    await k.say('dispatch', 'Armed robbery, Banco Mareva. Suspects in a black sports car. Use force.');
    k.obj('Lose the police');
    await k.noHeat();
    k.obj('Get to Hangar 2 at Mareva Airfield');
    await k.goTo('hangar', { r: 14, car: getaway, stop: true });
    await k.say('vargas', 'My kings! Count it later. The plane leaves without you if you are late. It is always late.');
    await k.say('sol', 'Thirty thousand each, after Vargas takes his cut.');
    await k.say('dez', 'His cut is bigger than ours, is it not.');
    await k.say('vargas', 'It is a big plane.');
    k.reward(30000, ['dez', 'sol', 'teo']);
    g.hud.banner('Isla Mareva is yours', 'The story is done for now. The island keeps going — fares, races, postcards.', '#ffd166');
  },

  async race(k) {
    const { g } = k;
    const s = k.place('raceStart');
    const car = g.player.vehicle && g.player.vehicle.kind === 'coupe' ? g.player.vehicle : k.car('coupe', s.x, s.z + 8, Math.PI, 'red');
    k.failIf(() => car.wrecked, 'You wrecked the car.');
    if (g.player.vehicle !== car) { k.obj('Get in the Vela GT'); await k.waitFor(() => g.player.vehicle === car); }
    // checkpoints round the east side, the boulevard, the bridge and back
    const cps = [[670, 255], [890, 200], [970, 90], [970, -80], [890, -265], [730, -420], [580, -590], [420, -520], [340, -350], [340, 90], [560, 255]];
    await k.say('dez', 'Coastline Sprint. Two minutes forty. Let us see what this thing does.');
    k.obj('Ready…'); await k.wait(1); k.obj('Go!');
    let t = 0; const limit = 160;
    k.failIf(() => t > limit, 'Out of time.');
    const timer = setInterval(() => { t += 0.1; }, 100);
    try {
      for (let i = 0; i < cps.length; i++) {
        k.obj(`Checkpoint ${i + 1}/${cps.length} · ${Math.max(0, limit - t).toFixed(0)}s left`);
        await k.goTo({ x: cps[i][0], z: cps[i][1], name: 'Checkpoint' }, { r: 14, car });
        g.audio.blip(990);
      }
    } finally { clearInterval(timer); }
    const best = g.stats.bestRace;
    if (!best || t < best) { g.stats.bestRace = t; g.hud.toast('New best time: ' + t.toFixed(1) + 's', 'good'); }
    k.reward(t < 120 ? 3500 : 2000);
  }
};
