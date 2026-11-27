/*
 * The HUD and every screen: minimap with GPS, the full map (click to set a
 * waypoint), health/armour/ability, heat, money, clock, weapon, subtitles,
 * objectives, prompts, toasts, banners, the character wheel, the phone,
 * pause and settings (including the Microsoft voice picker), and the title.
 */
import { clamp, fmtMoney, fmtTime } from '../core/util.js';
import { CREW, ORDER } from '../game/swap.js';
import { ABILITIES } from '../game/player.js';
import { WEAPONS } from '../entities/character.js';
import { CAST } from '../core/voice.js';
import { STATIONS } from '../core/audio.js';
import { DISTRICT_NAMES, districtAt } from '../world/world.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

export class HUD {
  constructor(game) {
    this.game = game;
    const root = this.root = $('#hud');
    root.innerHTML = `
      <div class="tl"><div id="who"></div><div id="district"></div></div>
      <div class="tr">
        <div id="clock"></div><div id="money"></div>
        <div id="heat"></div>
        <div id="weapon"></div>
      </div>
      <div class="bl">
        <canvas id="minimap" width="220" height="220"></canvas>
        <div class="bars"><div class="bar hp"><i></i></div><div class="bar ar"><i></i></div><div class="bar ab"><i></i><span></span></div></div>
      </div>
      <div id="objective"></div>
      <div id="subs"></div>
      <div id="prompt"></div>
      <div id="toasts"></div>
      <div id="banner"><b></b><span></span></div>
      <div id="cross"></div><div id="hitmark"></div>
      <div id="radio"></div>
      <div id="progress"><i></i></div>
      <div id="hurt"></div>
      <div id="swapbanner"><b></b><span></span></div>
      <div id="speed"></div>`;
    this.mini = $('#minimap'); this.mctx = this.mini.getContext('2d');
    this.blips = []; this.route = null; this.routeT = 0; this.waypoint = null;
    this.subT = 0; this.promptT = 0;
    game.voice.onLine = (name, text, color, o) => this.subtitle(name, text, color, o);
    game.voice.onEnd = () => { this.subT = 0.6; };
  }
  /* ---------------- small widgets */
  subtitle(name, text, color, o = {}) {
    const s = $('#subs');
    s.innerHTML = (name ? `<b style="color:${color}">${name}</b> ` : '') + text;
    s.className = o.ambient ? 'ambient show' : 'show'; this.subT = 99;
  }
  objective(t) { const o = $('#objective'); o.textContent = t || ''; o.classList.toggle('show', !!t); }
  prompt(key, text) { const p = $('#prompt'); p.innerHTML = `<kbd>${key}</kbd> ${text}`; p.classList.add('show'); this.promptT = 0.15; }
  toast(text, kind = 'info') {
    const t = el('div', 'toast ' + kind, text); $('#toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), 3600); setTimeout(() => t.remove(), 4200);
  }
  banner(title, sub, color) {
    const b = $('#banner'); b.querySelector('b').textContent = title; b.querySelector('b').style.color = color || '#fff'; b.querySelector('span').textContent = sub || '';
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bt); this.bt = setTimeout(() => b.classList.remove('show'), 4200);
  }
  showSwapBanner(c, scene) { const b = $('#swapbanner'); b.querySelector('b').textContent = c.name; b.querySelector('b').style.color = c.color; b.querySelector('span').textContent = scene || c.blurb; b.classList.add('show'); }
  hideSwapBanner() { setTimeout(() => $('#swapbanner').classList.remove('show'), 1200); }
  hitMarker(kill) { const h = $('#hitmark'); h.className = kill ? 'kill' : 'hit'; void h.offsetWidth; h.classList.add('on'); }
  flashHurt() { const h = $('#hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }
  progress(k) { const p = $('#progress'); p.classList.toggle('show', k !== null); if (k !== null) p.querySelector('i').style.width = clamp(k, 0, 1) * 100 + '%'; }
  radio(name, tag) { const r = $('#radio'); r.innerHTML = name ? `<b>${name}</b><span>${tag}</span>` : '<b>Radio off</b>'; r.classList.remove('show'); void r.offsetWidth; r.classList.add('show'); }

  /* ---------------- blips and the route */
  blip(group, x, z, color, icon) { this.blips.push({ group, target: typeof x === 'object' ? x : null, x, z, color, icon }); }
  clearBlips(group) { this.blips = this.blips.filter((b) => b.group !== group); }
  setRoute(to) { this.routeTo = to; this.route = null; this.routeT = 0; }

  update(dt) {
    const g = this.game, p = g.player, b = p.body;
    if (!b) return;
    const ab = ABILITIES[p.id];
    $('#who').innerHTML = `<span style="color:${CREW[p.id].color}">${CREW[p.id].short}</span>`;
    const dn = DISTRICT_NAMES[districtAt(p.position.x, p.position.z)];
    if (dn !== this.lastDistrict) { this.lastDistrict = dn; const d = $('#district'); d.textContent = dn; d.classList.remove('show'); void d.offsetWidth; d.classList.add('show'); }
    $('#clock').textContent = fmtTime(g.hours) + (g.sky.rainK > 0.5 ? ' · rain' : '');
    $('#money').textContent = fmtMoney(p.money);
    const h = $('#heat'); h.innerHTML = g.police.level ? Array.from({ length: 5 }, (_, i) => `<i class="${i < g.police.level ? (g.police.seen ? 'on' : 'on dim') : ''}"></i>`).join('') : '';
    const W = WEAPONS[b.weapon];
    $('#weapon').innerHTML = W.melee ? 'Fists' : `${W.name} <b>${b.clip[b.weapon]}</b><span>/${b.ammo[b.weapon]}</span>`;
    $('.bar.hp i').style.width = clamp(b.health / b.maxHealth, 0, 1) * 100 + '%';
    $('.bar.ar i').style.width = clamp(b.armor / 100, 0, 1) * 100 + '%';
    $('.bar.ab i').style.width = (p.ability.active ? p.ability.t / ab.dur : p.ability.charge) * 100 + '%';
    $('.bar.ab span').textContent = ab.name + (p.ability.charge >= 1 && !p.ability.active ? ' · C' : '');
    $('.bar.ab').classList.toggle('ready', p.ability.charge >= 1 && !p.ability.active);
    $('#cross').classList.toggle('show', p.aiming && !g.ui.modal);
    const v = p.vehicle; const sp = $('#speed');
    if (v) { sp.innerHTML = `<b>${Math.round(Math.abs(v.speed) * 3.6)}</b> km/h${v.boost > 0 ? ' <em>SLIPSTREAM</em>' : ''}<div class="hpcar"><i style="width:${clamp(v.health / v.T.health, 0, 1) * 100}%"></i></div>`; sp.classList.add('show'); }
    else sp.classList.remove('show');
    this.subT -= dt; if (this.subT <= 0) $('#subs').classList.remove('show');
    this.promptT -= dt; if (this.promptT <= 0) $('#prompt').classList.remove('show');
    // the route, recomputed now and then
    this.routeT -= dt;
    const dest = this.routeTo || this.waypoint;
    if (dest && this.routeT <= 0) { this.route = g.gps.route(p.position.x, p.position.z, dest[0], dest[1], 6); this.routeT = 2; }
    if (!dest) this.route = null;
    if (this.waypoint && Math.hypot(p.position.x - this.waypoint[0], p.position.z - this.waypoint[1]) < 15) { this.waypoint = null; this.toast('Waypoint reached', 'info'); }
    this.drawMini();
    // the scanner: marks enemies and cops through walls
    this.drawMarkers();
  }
  drawMini() {
    const g = this.game, c = this.mctx, W = this.mini.width, w = g.world, P = g.player.position;
    const zoom = g.player.vehicle ? 0.55 + Math.min(0.25, Math.abs(g.player.vehicle.speed) / 120) : 0.85;   // canvas px per metre
    const S = w.mapScale, rot = Math.PI - g.player.yaw;
    c.save(); c.clearRect(0, 0, W, W);
    c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#1a3a48'; c.fillRect(0, 0, W, W);
    c.translate(W / 2, W / 2); c.rotate(rot); c.scale(zoom / S, zoom / S);
    c.translate(-(P.x - w.mapOrigin[0]) * S, -(P.z - w.mapOrigin[1]) * S);
    c.imageSmoothingEnabled = true;
    c.drawImage(w.mapCanvas, 0, 0);
    const X = (x) => (x - w.mapOrigin[0]) * S, Z = (z) => (z - w.mapOrigin[1]) * S;
    if (this.route) { c.strokeStyle = '#b06cff'; c.lineWidth = 5 / zoom * S; c.lineJoin = 'round'; c.beginPath(); this.route.forEach((q, i) => (i ? c.lineTo(X(q[0]), Z(q[1])) : c.moveTo(X(q[0]), Z(q[1])))); c.stroke(); }
    if (g.police.level) { c.strokeStyle = 'rgba(80,140,255,0.7)'; c.fillStyle = 'rgba(80,140,255,0.12)'; c.lineWidth = 2 / zoom * S; c.beginPath(); c.arc(X(g.police.lastSeen.x), Z(g.police.lastSeen.z), g.police.searchRadius * S, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.restore();
    // blips on top, upright, clamped to the edge
    const toScreen = (x, z) => {
      const dx = (x - P.x) * zoom, dz = (z - P.z) * zoom, cs = Math.cos(rot), sn = Math.sin(rot);
      let sx = dx * cs - dz * sn, sy = dx * sn + dz * cs; const l = Math.hypot(sx, sy), m = W / 2 - 10;
      const edge = l > m; if (edge) { sx *= m / l; sy *= m / l; }
      return [W / 2 + sx, W / 2 + sy, edge];
    };
    const dot = (x, z, col, r = 4, shape) => { const [sx, sy, edge] = toScreen(x, z); c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); if (shape === 'sq') c.rect(sx - r, sy - r, r * 2, r * 2); else c.arc(sx, sy, edge ? r * 0.8 : r, 0, Math.PI * 2); c.fill(); c.stroke(); return [sx, sy]; };
    for (const v of g.police.cruisers) if (!v.wrecked) dot(v.pos.x, v.pos.z, Math.floor(g.time * 4) % 2 ? '#ff4040' : '#4060ff', 4);
    for (const cop of g.police.cops) if (!cop.dead) dot(cop.pos.x, cop.pos.z, '#6aa0ff', 3);
    for (const b of this.blips) {
      const t = b.target, x = t ? (t.pos ? t.pos.x : t.x) : b.x, z = t ? (t.pos ? t.pos.z : t.z) : b.z;
      if (t && t.dead) continue;
      dot(x, z, b.color, b.icon === 'enemy' ? 3.5 : 6, b.icon === 'car' ? 'sq' : null);
    }
    if (this.waypoint) dot(this.waypoint[0], this.waypoint[1], '#b06cff', 6, 'sq');
    if (!g.missions.active) for (const d of g.missions.available()) { const p = w.places[d.at]; const [sx, sy] = dot(p.x, p.z, '#ffd166', 8); c.fillStyle = '#000'; c.font = 'bold 10px system-ui'; c.textAlign = 'center'; c.fillText(d.letter, sx, sy + 3.5); }
    // the other two crew members
    for (const id of ORDER) if (id !== g.player.id && g.swap.state[id].unlocked && g.swap.state[id].pos) dot(g.swap.state[id].pos.x, g.swap.state[id].pos.z, CREW[id].color, 4, 'sq');
    // the player arrow
    c.save(); c.translate(W / 2, W / 2); c.rotate(rot + Math.PI - (g.player.vehicle ? g.player.vehicle.heading : g.player.body.heading));
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.fillStyle = '#fff'; c.font = 'bold 12px system-ui'; c.textAlign = 'center';
    const [nx, ny] = [W / 2 + Math.sin(rot - Math.PI) * -(W / 2 - 12), W / 2 + Math.cos(rot - Math.PI) * -(W / 2 - 12)];
    c.fillText('N', nx, ny + 4);
  }
  drawMarkers() {
    const g = this.game, layer = this.markers || (this.markers = (() => { const d = el('div', 'markers'); this.root.appendChild(d); return d; })());
    const on = g.player.ability.active && g.player.id === 'sol';
    const list = on ? [...g.police.cops.filter((c) => !c.dead), ...g.characters.filter((c) => c.faction === 'gang' && !c.dead), ...g.police.cruisers.filter((v) => !v.wrecked)] : g.characters.filter((c) => c.faction === 'gang' && !c.dead && c.pos.distanceTo(g.player.position) < 80);
    let html = '';
    const v3 = this.v3 || (this.v3 = new g.THREE.Vector3());
    for (const t of list.slice(0, 30)) {
      v3.set(t.pos.x, t.pos.y + (t.height || 1.6) + 0.4, t.pos.z).project(g.camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) continue;
      html += `<i class="${t.faction === 'police' || t.T ? 'cop' : 'foe'}" style="left:${(v3.x * 0.5 + 0.5) * 100}%;top:${(-v3.y * 0.5 + 0.5) * 100}%"></i>`;
    }
    layer.innerHTML = html;
  }
}

/* ======================================================================= menus */
export class UI {
  constructor(game) {
    this.game = game; this.modal = null;
    this.layer = $('#ui');
  }
  open(name, html, cls = '') {
    this.close();
    const m = el('div', 'modal ' + cls, html); this.layer.appendChild(m); this.modal = { name, el: m };
    this.game.input.unlock();
    return m;
  }
  close() { if (this.modal) { this.modal.el.remove(); this.modal = null; } }
  confirm(text, yes) {
    if (this.modal) return;
    const m = this.open('confirm', `<div class="card small"><h2>${text}</h2><div class="row"><button data-a="yes">Yes</button><button data-a="no">No</button></div></div>`);
    m.querySelector('[data-a=yes]').onclick = () => { this.close(); this.game.resume(); yes(); };
    m.querySelector('[data-a=no]').onclick = () => { this.close(); this.game.resume(); };
  }

  /* ---- the character wheel (hold TAB) */
  wheel() {
    const g = this.game;
    const m = this.open('wheel', `<div class="wheel">${ORDER.map((id, i) => {
      const a = g.swap.availability(id), c = CREW[id], s = g.swap.state[id];
      return `<div class="slot s${i} ${a.ok ? 'ok' : ''} ${a.current ? 'cur' : ''}" data-id="${id}">
        <img src="${g.portraits[id] || ''}" alt="">
        <b style="color:${c.color}">${s.unlocked ? c.name : '???'}</b>
        <span>${a.reason}</span>
        ${s.unlocked ? `<em>${fmtMoney(a.current ? g.player.money : s.money)}</em>` : ''}
      </div>`;
    }).join('')}<div class="hub">SWITCH<br><small>release on a lit portrait</small></div></div>`, 'wheelmodal');
    this.wheelPick = null;
    m.querySelectorAll('.slot').forEach((s) => {
      s.onmouseenter = () => { this.wheelPick = s.dataset.id; m.querySelectorAll('.slot').forEach((x) => x.classList.toggle('hl', x === s)); };
      s.onclick = () => { this.wheelPick = s.dataset.id; this.wheelRelease(); };
    });
  }
  wheelMove(dx, dy) {
    if (!this.modal || this.modal.name !== 'wheel') return;
    if (Math.hypot(dx, dy) < 0.5) return;
    const a = Math.atan2(dx, -dy), idx = a < -0.6 ? 0 : a > 0.6 ? 2 : 1;
    this.wheelPick = ORDER[idx];
    this.modal.el.querySelectorAll('.slot').forEach((x) => x.classList.toggle('hl', x.dataset.id === this.wheelPick));
  }
  wheelRelease() {
    const g = this.game, id = this.wheelPick;
    this.close(); g.resume();
    if (!id) return;
    const a = g.swap.availability(id);
    if (a.ok) g.swap.switchTo(id); else if (!a.current) g.hud.toast(CREW[id].short + ': ' + a.reason, 'bad');
  }

  /* ---- the phone */
  phone() {
    const g = this.game;
    const jobs = g.missions.available();
    const m = this.open('phone', `<div class="phone">
      <div class="ph-top">${fmtTime(g.hours)} <span>Mareva Mobile</span></div>
      <h3>Jobs</h3>
      ${jobs.length ? jobs.map((d) => `<button data-job="${d.id}"><b>${d.title}</b><small>${d.blurb} · ${g.world.places[d.at].name}</small></button>`).join('') : '<p class="dim">Nothing for you right now. Try the others.</p>'}
      <button data-a="fare"><b>Pick up a fare</b><small>Drive people around the island for cash (needs a car)</small></button>
      <h3>Contacts</h3>
      <button data-call="vargas"><b>Vargas</b><small>Cantina Vargas</small></button>
      <button data-call="nico"><b>Nico</b><small>Knows things</small></button>
      <h3>Phone</h3>
      <button data-a="save"><b>Save the game</b></button>
      <button data-a="close"><b>Hang up</b></button></div>`, 'phonemodal');
    m.querySelectorAll('[data-job]').forEach((b) => b.onclick = () => { const d = jobs.find((j) => j.id === b.dataset.job); this.close(); g.resume(); this.game.hud.waypoint = [g.world.places[d.at].x, g.world.places[d.at].z]; g.hud.toast('Waypoint set: ' + g.world.places[d.at].name, 'info'); });
    m.querySelector('[data-a=fare]').onclick = () => { this.close(); g.resume(); g.missions.startFare(); };
    m.querySelector('[data-a=save]').onclick = () => { g.save(); g.hud.toast('Saved', 'good'); };
    m.querySelector('[data-a=close]').onclick = () => { this.close(); g.resume(); };
    m.querySelectorAll('[data-call]').forEach((b) => b.onclick = () => { this.close(); g.resume(); g.call(b.dataset.call); });
  }

  /* ---- the big map */
  map() {
    const g = this.game, w = g.world;
    const m = this.open('map', `<div class="mapwrap"><canvas id="bigmap"></canvas><div class="legend">
      <h3>Isla Mareva</h3><p>Click to set a waypoint · right-click to clear · M to close</p>
      <ul><li><i style="background:#ffd166"></i>Jobs</li><li><i style="background:#b06cff"></i>Waypoint</li><li><i style="background:#fff"></i>You</li>
      ${ORDER.filter((id) => g.swap.state[id].unlocked).map((id) => `<li><i style="background:${CREW[id].color}"></i>${CREW[id].short}</li>`).join('')}
      <li><i style="background:#ffe8a8"></i>Postcards ${g.missions.cards.size}/12</li></ul></div></div>`, 'mapmodal');
    const cv = m.querySelector('#bigmap'), ctx = cv.getContext('2d');
    const fit = () => { const r = m.querySelector('.mapwrap').getBoundingClientRect(); cv.width = Math.max(400, r.width - 260); cv.height = Math.max(300, r.height); draw(); };
    const S = w.mapScale, img = w.mapCanvas;
    let k = 1;
    const draw = () => {
      k = Math.min(cv.width / img.width, cv.height / img.height);
      ctx.fillStyle = '#163240'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, img.width * k, img.height * k);
      const X = (x) => (x - w.mapOrigin[0]) * S * k, Z = (z) => (z - w.mapOrigin[1]) * S * k;
      ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      const labels = { Downtown: [-150, -20], 'Old Town': [-700, 420], 'Fábricas': [-600, -360], Midtown: [100, 300], 'East Side': [650, 100], 'Playa Larga': [1080, 300], 'The Docks': [-300, 720], 'Alto Hills': [470, -640], 'North Shore': [-300, -800], 'Mareva Airfield': [-1100, -450], 'Isla Chica': [1720, 380] };
      for (const [n, [x, z]] of Object.entries(labels)) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(n, X(x) + 1, Z(z) + 1); ctx.fillStyle = '#fff'; ctx.fillText(n, X(x), Z(z)); }
      const dot = (x, z, c, r = 5) => { ctx.fillStyle = c; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(X(x), Z(z), r, 0, 7); ctx.fill(); ctx.stroke(); };
      if (g.hud.route) { ctx.strokeStyle = '#b06cff'; ctx.lineWidth = 3; ctx.beginPath(); g.hud.route.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Z(q[1])) : ctx.moveTo(X(q[0]), Z(q[1])))); ctx.stroke(); }
      for (const d of g.missions.available()) { const p = w.places[d.at]; dot(p.x, p.z, '#ffd166', 8); ctx.fillStyle = '#000'; ctx.fillText(d.letter, X(p.x), Z(p.z) + 4); }
      for (const c of g.missions.cardSpots || []) if (c.mesh) dot(c.x, c.z, '#ffe8a8', 3);
      for (const id of ORDER) if (id !== g.player.id && g.swap.state[id].unlocked && g.swap.state[id].pos) dot(g.swap.state[id].pos.x, g.swap.state[id].pos.z, CREW[id].color, 5);
      if (g.hud.waypoint) dot(g.hud.waypoint[0], g.hud.waypoint[1], '#b06cff', 7);
      dot(g.player.position.x, g.player.position.z, '#fff', 6);
    };
    cv.onclick = (e) => { const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) / k / S + w.mapOrigin[0], z = (e.clientY - r.top) / k / S + w.mapOrigin[1]; g.hud.waypoint = [x, z]; g.hud.routeT = 0; setTimeout(draw, 50); };
    cv.oncontextmenu = (e) => { e.preventDefault(); g.hud.waypoint = null; draw(); };
    requestAnimationFrame(fit);
  }

  /* ---- pause and settings */
  pause() {
    const g = this.game;
    const m = this.open('pause', `<div class="card"><h1>Paused</h1>
      <button data-a="resume">Resume</button><button data-a="settings">Settings</button><button data-a="controls">Controls</button>
      <button data-a="save">Save</button><button data-a="title">Quit to title</button></div>`);
    m.querySelector('[data-a=resume]').onclick = () => { this.close(); g.resume(); };
    m.querySelector('[data-a=settings]').onclick = () => this.settings(() => this.pause());
    m.querySelector('[data-a=controls]').onclick = () => this.controls(() => this.pause());
    m.querySelector('[data-a=save]').onclick = () => { g.save(); g.hud.toast('Saved', 'good'); };
    m.querySelector('[data-a=title]').onclick = () => { g.save(); location.reload(); };
  }
  controls(back) {
    const m = this.open('controls', `<div class="card wide"><h1>Controls</h1><table class="keys">
      <tr><th></th><th>Keyboard / mouse</th><th>Gamepad</th></tr>
      <tr><td>Move / steer</td><td>W A S D</td><td>Left stick</td></tr><tr><td>Look</td><td>Mouse</td><td>Right stick</td></tr>
      <tr><td>Sprint / jump</td><td>Shift / Space</td><td>A</td></tr><tr><td>Aim / shoot (punch)</td><td>Right / left mouse</td><td>LT / RT</td></tr>
      <tr><td>Enter, steal or leave a car</td><td>F</td><td>Y</td></tr><tr><td>Accelerate / brake-reverse</td><td>W / S</td><td>RT / LT</td></tr>
      <tr><td>Handbrake (drift)</td><td>Space</td><td>RB</td></tr><tr><td>Switch character (hold)</td><td>Tab</td><td>D-pad down</td></tr>
      <tr><td>Ability</td><td>C</td><td>Left stick click</td></tr><tr><td>Weapons / reload</td><td>Q E / wheel, R</td><td>RB, B</td></tr>
      <tr><td>Phone</td><td>T</td><td>D-pad up</td></tr><tr><td>Map</td><td>M</td><td>Back</td></tr>
      <tr><td>Radio next / off</td><td>N / ,</td><td>D-pad right / left</td></tr><tr><td>Horn</td><td>H</td><td>—</td></tr>
      <tr><td>Camera distance</td><td>V</td><td>Right stick click</td></tr><tr><td>Pause</td><td>Esc / P</td><td>Start</td></tr></table>
      <button data-a="back">Back</button></div>`);
    m.querySelector('[data-a=back]').onclick = () => back ? back() : this.close();
  }
  settings(back) {
    const g = this.game, s = g.settings, v = g.voice;
    const msv = v.microsoftVoices, all = v.voices;
    const opts = (cur) => `<option value="">Automatic (Microsoft first)</option>` + all.map((x) => `<option ${x.name === cur ? 'selected' : ''} value="${x.name}">${/microsoft/i.test(x.name) ? '★ ' : ''}${x.name} (${x.lang})</option>`).join('');
    const speakers = ['dez', 'sol', 'teo', 'vargas', 'nico', 'dispatch', 'dj', 'djtalk'];
    const m = this.open('settings', `<div class="card wide"><h1>Settings</h1>
      <h3>Voices — Microsoft text-to-speech</h3>
      <p class="dim">${msv.length ? `Found ${msv.length} Microsoft voice${msv.length > 1 ? 's' : ''} in this browser. ★ marks them; each character picks one automatically.` : 'No Microsoft voices in this browser. Open the game in Microsoft Edge (or Chrome on Windows) for Microsoft\'s voices, or add an Azure Speech key below to use Microsoft\'s neural voices anywhere.'}</p>
      <label><input type="checkbox" id="s-voice" ${s.voice.enabled ? 'checked' : ''}> Spoken dialogue</label>
      <label>Provider <select id="s-prov"><option value="browser" ${s.voice.provider === 'browser' ? 'selected' : ''}>Browser voices (Microsoft in Edge / Windows)</option><option value="azure" ${s.voice.provider === 'azure' ? 'selected' : ''}>Azure AI Speech (Microsoft neural voices, your key)</option></select></label>
      <div class="grid2"><label>Azure key <input id="s-key" type="password" value="${s.voice.azureKey || ''}" placeholder="optional"></label><label>Azure region <input id="s-reg" value="${s.voice.azureRegion || 'eastus'}"></label></div>
      <div class="voices">${speakers.map((id) => `<label>${CAST[id].name} <select data-sp="${id}">${opts(s.voice.picks[id])}</select> <button data-test="${id}">▶</button></label>`).join('')}</div>
      <h3>Sound</h3>
      <div class="grid2"><label>Master <input type="range" id="s-mv" min="0" max="1" step="0.05" value="${s.vol.master}"></label><label>Effects <input type="range" id="s-sv" min="0" max="1" step="0.05" value="${s.vol.sfx}"></label>
      <label>Radio <input type="range" id="s-rv" min="0" max="1" step="0.05" value="${s.vol.music}"></label><label>Voices <input type="range" id="s-vv" min="0" max="1" step="0.05" value="${s.voice.volume}"></label></div>
      <h3>Game</h3>
      <div class="grid2"><label>Mouse sensitivity <input type="range" id="s-sens" min="0.3" max="2.5" step="0.05" value="${s.sens}"></label><label><input type="checkbox" id="s-inv" ${s.invertY ? 'checked' : ''}> Invert look</label>
      <label>Graphics <select id="s-q"><option value="0" ${s.quality == 0 ? 'selected' : ''}>Low</option><option value="1" ${s.quality == 1 ? 'selected' : ''}>Medium</option><option value="2" ${s.quality == 2 ? 'selected' : ''}>High</option></select></label>
      <label>Traffic and crowds <input type="range" id="s-dens" min="0.3" max="1.4" step="0.1" value="${s.density}"></label>
      <label>Day length (minutes) <input type="range" id="s-day" min="8" max="60" step="2" value="${s.dayMinutes}"></label></div>
      <button data-a="back">Done</button></div>`);
    const $m = (q) => m.querySelector(q);
    $m('#s-voice').onchange = (e) => { s.voice.enabled = e.target.checked; };
    $m('#s-prov').onchange = (e) => { s.voice.provider = e.target.value; };
    $m('#s-key').onchange = (e) => { s.voice.azureKey = e.target.value.trim(); };
    $m('#s-reg').onchange = (e) => { s.voice.azureRegion = e.target.value.trim(); };
    m.querySelectorAll('[data-sp]').forEach((x) => x.onchange = () => { s.voice.picks[x.dataset.sp] = x.value || undefined; });
    m.querySelectorAll('[data-test]').forEach((x) => x.onclick = () => { g.audio.start(); v.stop(); v.say(x.dataset.test, { dez: 'Dez here. Need a ride?', sol: 'This is Sol. Talk fast.', teo: 'Teo. What do you want.', vargas: 'Vargas. Sit down, kid.', nico: 'Nico! Not on the phone!', dispatch: 'All units, respond.', dj: 'Salt ninety eight one.', djtalk: 'You are on KZEL Talk.' }[x.dataset.test]); });
    const vol = (id, k) => { $m(id).oninput = (e) => { s.vol[k] = +e.target.value; g.audio.setVolume(k, s.vol[k]); }; };
    vol('#s-mv', 'master'); vol('#s-sv', 'sfx'); vol('#s-rv', 'music');
    $m('#s-vv').oninput = (e) => { s.voice.volume = +e.target.value; };
    $m('#s-sens').oninput = (e) => { s.sens = +e.target.value; g.input.sens = s.sens; };
    $m('#s-inv').onchange = (e) => { s.invertY = e.target.checked; g.input.invertY = s.invertY; };
    $m('#s-q').onchange = (e) => { s.quality = +e.target.value; g.applyQuality(); };
    $m('#s-dens').oninput = (e) => { s.density = +e.target.value; g.traffic.density = g.peds.density = s.density; };
    $m('#s-day').oninput = (e) => { s.dayMinutes = +e.target.value; };
    $m('[data-a=back]').onclick = () => { g.saveSettings(); back ? back() : this.close(); };
  }
}
