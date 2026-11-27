/*
 * The crew, and switching between them.
 *
 * Three lives on one island: Dez, Sol and Teo each keep their own money,
 * health, guns and position. You can switch to someone only when they are
 * actually available — not before the story introduces them, not with the
 * police on you, not mid-fight or mid-job (unless the job asks for it), and
 * not while they are busy living their own lives (asleep, at sea, at the
 * records room). The camera lifts into the sky, crosses the island and drops
 * in on them, wherever they are and whatever they are doing.
 */
import * as THREE from 'three';
import { Character } from '../entities/character.js';
import { clamp, lerp, smooth, fmtTime } from '../core/util.js';

export const CREW = {
  dez: { name: 'Dez Okafor', short: 'Dez', model: 'dez', color: '#f08a3c', home: 'garage', blurb: 'Getaway driver. Harbor flats.',
    busy: [[3, 7, 'Asleep at the garage', 'garage']], scenes: ['Tuning a car at the garage', 'Cruising the south coast'] },
  sol: { name: 'Marisol Vega', short: 'Sol', model: 'sol', color: '#d0505a', home: 'solApt', blurb: 'Ex-detective. Fixer. Old Town.',
    busy: [[9, 11, 'At the precinct records room, calling in favours', 'police'], [1, 5, 'Asleep', 'solApt']], scenes: ['On her balcony in Old Town', 'Watching the beach from the boulevard'] },
  teo: { name: 'Teo Halvorsen', short: 'Teo', model: 'teo', color: '#c0583a', home: 'teoBoat', blurb: 'Fisherman. Smuggler. The Docks.',
    busy: [[2, 6, 'Out at sea with the nets', 'teoBoat']], scenes: ['Mending nets on Pier 3', 'Drinking alone at the docks'] }
};
export const ORDER = ['dez', 'sol', 'teo'];

export class Swap {
  constructor(game) {
    this.game = game;
    this.cooldown = 0; this.trans = null;
    this.state = {};
    for (const id of ORDER) this.state[id] = { unlocked: id === 'dez', money: { dez: 850, sol: 2400, teo: 1300 }[id], health: 100, armor: 0, ammo: { pistol: 45, smg: id === 'teo' ? 0 : 0 }, clip: { pistol: 15, smg: 0 }, pos: null, leftAt: -99, body: null };
  }
  busyNow(id) {
    const h = this.game.hours;
    for (const [a, b, why] of CREW[id].busy) if (a < b ? h >= a && h < b : h >= a || h < b) return { why, until: b };
    return null;
  }
  // can the player switch to id right now? { ok, reason }
  availability(id) {
    const g = this.game, s = this.state[id];
    if (!s.unlocked) return { ok: false, reason: 'Not met yet — keep playing the story' };
    if (id === g.player.id) return { ok: false, reason: 'You are playing as ' + CREW[id].short, current: true };
    if (this.trans) return { ok: false, reason: 'Switching…' };
    const m = g.missions.active;
    if (m) return m.swapTo === id ? { ok: true, reason: 'The job needs ' + CREW[id].short + ' now' } : { ok: false, reason: 'On a job' };
    if (g.police.level > 0) return { ok: false, reason: 'Lose the heat first' };
    if (g.time - (g.lastCombat || -99) < 8) return { ok: false, reason: 'Not in the middle of a fight' };
    if (g.player.dead) return { ok: false, reason: '—' };
    if (this.cooldown > 0) return { ok: false, reason: 'Ready in ' + Math.ceil(this.cooldown) + 's' };
    const busy = this.busyNow(id);
    if (busy) return { ok: false, reason: busy.why + ' — free at ' + fmtTime(busy.until) };
    return { ok: true, reason: 'Available' };
  }
  unlock(id) { if (!this.state[id].unlocked) { this.state[id].unlocked = true; this.game.hud.toast(CREW[id].name + ' joins the crew — hold TAB to switch', 'good'); } }

  // where someone is when you drop in: where you left them if it was recent, else their own scene
  spawnPoint(id) {
    const g = this.game, s = this.state[id];
    if (s.pos && g.time - s.leftAt < 240) return { x: s.pos.x, z: s.pos.z, scene: null };
    const p = g.world.places[CREW[id].home];
    return { x: p.x + (Math.random() - 0.5) * 4, z: p.z + (Math.random() - 0.5) * 4, scene: CREW[id].scenes[Math.floor(Math.random() * CREW[id].scenes.length)] };
  }
  saveCurrent() {
    const g = this.game, id = g.player.id, b = g.player.body, s = this.state[id];
    if (!id || !b) return;
    s.money = g.player.money; s.health = b.health; s.armor = b.armor; s.ammo = { ...b.ammo }; s.clip = { ...b.clip }; s.weapon = b.weapon;
    s.pos = { x: b.pos.x, z: b.pos.z }; s.leftAt = g.time;
  }
  makeBody(id, x, z) {
    const g = this.game, s = this.state[id];
    const b = new Character(g, CREW[id].model, x, z, { faction: 'player', name: CREW[id].short, health: 100 });
    b.health = Math.max(30, s.health); b.armor = s.armor; b.ammo = { ...s.ammo }; b.clip = { ...s.clip };
    b.equip(s.weapon && (s.ammo[s.weapon] + s.clip[s.weapon] > 0) ? s.weapon : 'fists');
    g.characters.push(b);
    return b;
  }
  // drop straight in (new game, load, respawn)
  place(id, x, z) {
    const g = this.game;
    const b = this.makeBody(id, x, z);
    g.player.possess(id, b); g.player.money = this.state[id].money;
    g.player.camPos.set(x - 4, b.pos.y + 3, z - 4);
    return b;
  }
  // the sky switch
  switchTo(id, forced) {
    const g = this.game;
    if (!forced && !this.availability(id).ok) return false;
    const from = g.player.position.clone(), oldBody = g.player.body, oldId = g.player.id;
    if (g.player.vehicle && !forced) g.player.exit();
    this.saveCurrent();
    const sp = this.spawnPoint(id);
    this.trans = { t: 0, id, oldBody, oldId, from, to: new THREE.Vector3(sp.x, g.world.groundAt(sp.x, sp.z), sp.z), scene: sp.scene, swapped: false, forced };
    g.audio.swoosh();
    g.hud.showSwapBanner(CREW[id], sp.scene);
    return true;
  }
  update(dt) {
    const g = this.game;
    if (this.cooldown > 0) this.cooldown -= dt;
    const T = this.trans; if (!T) return null;
    T.t += dt;
    const UP = 1.3, PAN = 1.2, DOWN = 1.5, H = 260;
    const cam = g.camera;
    if (T.t < UP) {
      const k = smooth(T.t / UP);
      cam.position.set(T.from.x, lerp(T.from.y + 6, T.from.y + H, k), T.from.z - lerp(6, 1, k));
      cam.lookAt(T.from.x, T.from.y, T.from.z);
    } else if (T.t < UP + PAN) {
      if (!T.swapped) this.doSwap(T);
      const k = smooth((T.t - UP) / PAN);
      const x = lerp(T.from.x, T.to.x, k), z = lerp(T.from.z, T.to.z, k);
      cam.position.set(x, H + Math.sin(k * Math.PI) * 60, z - 1); cam.lookAt(x, 0, z);
    } else if (T.t < UP + PAN + DOWN) {
      const k = smooth((T.t - UP - PAN) / DOWN), tgt = g.player.position;
      const end = g.player.camPos;
      cam.position.set(lerp(tgt.x, end.x, k), lerp(tgt.y + H, end.y, k), lerp(tgt.z - 1, end.z, k));
      cam.lookAt(tgt.x, tgt.y + 1.2 * k, tgt.z);
    } else { this.trans = null; this.cooldown = 20; g.hud.hideSwapBanner(); return null; }
    return true;   // the swap owns the camera this frame
  }
  doSwap(T) {
    const g = this.game;
    T.swapped = true;
    // the one you left carries on with their day as part of the city
    const old = T.oldBody;
    if (old) {
      old.isPlayer = false; old.faction = 'crew'; old.keep = false;
      if (old.vehicle) { const v = old.vehicle; v.unseat(); old.vehicle = null; old.setVisible(true); v.mode = 'parked'; v.driver = null; old.pos.set(v.pos.x + 2, v.pos.y, v.pos.z); }
      old.ai = { mode: 'walk', walk: g.world.sidewalkNear(old.pos.x, old.pos.z, 80, 0, Math.random)?.walk || g.world.sidewalks[0], u: 0, dir: 1, speed: 1.3, onHurt: () => {} };
      g.peds.list.push(old);
    }
    const b = this.place(T.id, T.to.x, T.to.z);
    b.heading = Math.random() * 6.28;
    if (T.scene && /Mending|balcony|Tuning/.test(T.scene)) { b.play(T.scene.startsWith('Tuning') ? 'cover' : 'drive'); b.sceneT = 2.2; }
    const end = new THREE.Vector3(b.pos.x - Math.sin(b.heading) * 4.2, b.pos.y + 2.2, b.pos.z - Math.cos(b.heading) * 4.2);
    g.player.camPos.copy(end); g.player.yaw = b.heading;
    g.onSwitched(T.id, T.oldId);
  }
}
