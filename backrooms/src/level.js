import { THREE, RNG, clamp, v3 } from './util.js';
import { LEVELS, ANOMALIES, GUNS, MELEE, MATS } from './data.js';
import { levelTextures, TEX, levelMaterial } from './look.js';

/**
 * A level is a grid of 1 m tiles. Walls stand on the lines between tiles. Built blocks fill whole tiles.
 * The same grid answers collision, bullets, line of sight, lighting and monster path-finding.
 */
const T = 0.1;            // half wall thickness
const DOOR = 2.2;         // door opening height
export const CHUNK = 12;

export class Level {
  constructor(index, seed) {
    this.index = index; this.seed = seed; this.def = LEVELS[index];
    const d = this.def, C = d.C;
    this.N = d.cells * C; this.H = d.height;
    const N = this.N, rng = this.rng = new RNG(seed * 7919 + index * 104729 + 17);
    this.ex = new Uint8Array((N + 1) * N); this.ez = new Uint8Array(N * (N + 1));
    this.floorY = new Float32Array(N * N); this.opaque = new Uint8Array(N * N); this.blocked = new Uint8Array(N * N);
    this.boxes = Array.from({ length: N * N }, () => []);
    this.blocks = new Map(); this.lights = []; this.pickups = []; this.anomalies = []; this.props = [];
    this.group = new THREE.Group();
    this.layout(rng); this.furnish(rng); this.placeLights(rng); this.populate(rng);
    this.buildMesh();
  }

  // ---------------------------------------------------------------- layout
  tile(x, z) { return z * this.N + x; }
  inside(x, z) { return x >= 0 && z >= 0 && x < this.N && z < this.N; }

  /** Wall value between two neighbouring tiles: 0 open, 1 wall, 2 doorway. */
  edge(x0, z0, x1, z1) {
    if (x1 !== x0) return this.ex[z0 * (this.N + 1) + Math.max(x0, x1)];
    return this.ez[Math.max(z0, z1) * this.N + x0];
  }

  layout(rng) {
    const { def: d, N } = this, C = d.C, M = d.cells;
    // macro walls: vx[i][j] = wall on the line x=i beside cell (i-1|i, j)
    const vx = Array.from({ length: M + 1 }, () => new Uint8Array(M)), vz = Array.from({ length: M + 1 }, () => new Uint8Array(M));
    for (let i = 0; i <= M; i++) for (let j = 0; j < M; j++) {
      const rim = i === 0 || i === M;
      vx[i][j] = rim || rng.chance(d.wall) ? 1 : 0; vz[i][j] = rim || rng.chance(d.wall) ? 1 : 0;
    }
    // open rooms
    this.rooms = [];
    for (let r = 0; r < d.rooms; r++) {
      const w = 2 + rng.int(4), h = 2 + rng.int(4), x = 1 + rng.int(M - w - 1), z = 1 + rng.int(M - h - 1);
      this.rooms.push({ x: x * C, z: z * C, w: w * C, h: h * C });
      for (let i = x; i < x + w; i++) for (let j = z; j < z + h; j++) { if (i > x) vx[i][j] = 0; if (j > z) vz[j][i] = 0; }
    }
    // make sure everything connects: knock a wall through between any two separate areas
    const par = Array.from({ length: M * M }, (_, i) => i), find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    const id = (x, z) => z * M + x, E = [];
    for (let i = 1; i < M; i++) for (let j = 0; j < M; j++) {
      if (!vx[i][j]) par[find(id(i - 1, j))] = find(id(i, j)); else E.push([0, i, j]);
      if (!vz[i][j]) par[find(id(j, i - 1))] = find(id(j, i)); else E.push([1, i, j]);
    }
    for (const [k, i, j] of rng.shuffle(E)) {
      const a = k ? id(j, i - 1) : id(i - 1, j), b = k ? id(j, i) : id(i, j);
      const joins = find(a) !== find(b), g = k ? vz : vx;
      if (joins) { par[find(a)] = find(b); g[i][j] = C >= 3 && rng.chance(0.6) ? 2 : 0; }
      else if (d.loops < 1 && rng.chance(d.loops)) g[i][j] = 0;
      else if (d.doors && rng.chance(d.doors)) g[i][j] = 2;
      else if (d.wall < 1 && C >= 3 && rng.chance(0.22)) g[i][j] = 3;       // a wall that stops halfway
    }
    // down to tiles
    const put = (k, line, along, v) => { if (k) this.ez[line * N + along] = v; else this.ex[along * (N + 1) + line] = v; };
    for (let k = 0; k < 2; k++) for (let i = 0; i <= M; i++) for (let j = 0; j < M; j++) {
      const v = (k ? vz : vx)[i][j]; if (!v) continue;
      const gap = v === 2 ? 1 + rng.int(C - 2) : -1, cutL = v === 3 && rng.chance(0.5), len = v === 3 ? 1 + rng.int(C - 1) : C;
      for (let t = 0; t < C; t++) {
        if (v === 3 && (cutL ? t >= len : t < C - len)) continue;
        put(k, i * C, j * C + t, t === gap ? 2 : 1);
      }
    }
    // pools: sunken water in the open rooms
    if (d.id === 'pools') for (const r of this.rooms) {
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) for (let z = r.z + 1; z < r.z + r.h - 1; z++) this.floorY[this.tile(x, z)] = -1;
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (this.floorY[this.tile(x, z)] < 0) {     // no walls standing in the water
      for (const [a, b] of [[x, z], [x + 1, z]]) if (a > 0 && a < N) this.ex[b * (N + 1) + a] = 0;
      for (const [a, b] of [[x, z], [x, z + 1]]) if (b > 0 && b < N) this.ez[b * N + a] = 0;
    }
    // the way in, and the way out as far from it as walking allows
    const c = Math.floor(C / 2) + 0.5;
    let best = null, tries = 0;
    do {
      const sx = 1 + rng.int(M - 2), sz = 1 + rng.int(M - 2);
      this.spawn = v3(sx * C + c, 0, sz * C + c);
    } while (this.floorY[this.tileAt(this.spawn.x, this.spawn.z)] < 0 && ++tries < 60);
    const dist = this.flood(Math.floor(this.spawn.x), Math.floor(this.spawn.z));
    this.spawnDist = dist;
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
      const x = i * C + Math.floor(C / 2), z = j * C + Math.floor(C / 2), t = this.tile(x, z);
      if (dist[t] < 0 || this.floorY[t] < 0) continue;
      const s = dist[t] + rng.next() * 6; if (!best || s > best.s) best = { s, x, z };
    }
    this.exit = v3(best.x + 0.5, 0, best.z + 0.5);
  }

  tileAt(x, z) { return this.tile(clamp(Math.floor(x), 0, this.N - 1), clamp(Math.floor(z), 0, this.N - 1)); }

  flood(sx, sz) {
    const { N } = this, dist = new Int16Array(N * N).fill(-1), q = [this.tile(sx, sz)]; dist[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const t = q[i], x = t % N, z = (t / N) | 0;
      for (const [dx, dz] of DIR4) {
        const a = x + dx, b = z + dz; if (!this.inside(a, b)) continue;
        const n = this.tile(a, b); if (dist[n] >= 0 || this.blocked[n] || this.edge(x, z, a, b) === 1) continue;
        dist[n] = dist[t] + 1; q.push(n);
      }
    }
    return dist;
  }

  // ---------------------------------------------------------------- furniture
  /** Solid box. Any tile it covers above knee height stops monsters walking through. */
  solid(x0, y0, z0, x1, y1, z1, kind = 'prop') {
    const b = { x0, y0, z0, x1, y1, z1, kind };
    for (let z = Math.floor(z0 + 1e-4); z <= Math.floor(z1 - 1e-4); z++) for (let x = Math.floor(x0 + 1e-4); x <= Math.floor(x1 - 1e-4); x++) if (this.inside(x, z)) {
      this.boxes[this.tile(x, z)].push(b);
      if (kind !== 'wall' && kind !== 'lintel' && y0 < 1.2 && y1 > 0.35) this.blocked[this.tile(x, z)] = 1;
      if (y0 < 0.2 && y1 >= this.H - 0.1 && kind === 'pillar') this.opaque[this.tile(x, z)] = 1;
    }
    return b;
  }

  prop(p) { this.props.push(p); return p; }
  crate(x, y, z, sx, sy, sz, tex, ry = 0) {
    this.prop({ type: 'box', x, y, z, sx, sy, sz, tex, ry });
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx = (sx * c + sz * s) / 2, hz = (sx * s + sz * c) / 2;
    if (sy > 0.12) this.solid(x - hx, y, z - hz, x + hx, y + sy, z + hz);
  }

  free(x, z, pad = 3) {
    return this.inside(x, z) && !this.blocked[this.tile(x, z)] && this.floorY[this.tile(x, z)] === 0 &&
      Math.hypot(x + 0.5 - this.spawn.x, z + 0.5 - this.spawn.z) > pad && Math.hypot(x + 0.5 - this.exit.x, z + 0.5 - this.exit.z) > 2.2;
  }
  /** Placing furniture must never cut the level in two. */
  tryProp(x, z, fn) {
    if (!this.free(x, z)) return false;
    // needs an open neighbour on opposite sides or a wall behind it: keep doorways clear
    for (const [dx, dz] of DIR4) if (this.inside(x + dx, z + dz) && this.edge(x, z, x + dx, z + dz) === 2) return false;
    const save = this.blocked[this.tile(x, z)];
    this.blocked[this.tile(x, z)] = 1;
    const nb = DIR8.map(([dx, dz]) => this.inside(x + dx, z + dz) && !this.blocked[this.tile(x + dx, z + dz)]);
    let changes = 0; for (let i = 0; i < 8; i++) if (nb[i] !== nb[(i + 1) % 8]) changes++;
    this.blocked[this.tile(x, z)] = save;
    if (changes > 2) return false;
    const walls = DIR4.filter(([dx, dz]) => !this.inside(x + dx, z + dz) || this.edge(x, z, x + dx, z + dz) === 1).length;
    if (walls === 2) return false;
    fn(); return true;
  }

  furnish(rng) {
    const { def: d, N, H } = this, C = d.C, id = d.id;
    // pillars on some of the grid crossings
    const pillarP = { lobby: 0.10, garage: 0.62, pipes: 0, pools: 0.40, office: 0.05 }[id], ph = { garage: 0.32, pools: 0.30 }[id] || 0.2;
    for (let i = 1; i < d.cells; i++) for (let j = 1; j < d.cells; j++) {
      const x = i * C, z = j * C; if (!rng.chance(pillarP) || Math.hypot(x - this.spawn.x, z - this.spawn.z) < 1.5 || Math.hypot(x - this.exit.x, z - this.exit.z) < 2.6) continue;
      const y = Math.min(this.floorY[this.tile(x, z)], this.floorY[this.tile(x - 1, z)], this.floorY[this.tile(x, z - 1)], this.floorY[this.tile(x - 1, z - 1)]);
      const b = { x0: x - ph, y0: y, z0: z - ph, x1: x + ph, y1: H, z1: z + ph, kind: 'wall' };
      for (const [a, c] of [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]]) this.boxes[this.tile(a, c)].push(b);
      this.prop({ type: 'box', x, y, z, sx: ph * 2, sy: H - y, sz: ph * 2, tex: id === 'pools' ? TEX.floor : TEX.wall, wall: true });
    }
    const n = Math.round(N * N / 100), spot = () => [rng.int(N), rng.int(N)];
    if (id === 'lobby') for (let i = 0; i < n * 0.5; i++) {
      const [x, z] = spot(), a = rng.range(0, 6); this.tryProp(x, z, () => rng.chance(0.4) ? this.crate(x + 0.5, 0, z + 0.5, 0.6, 0.5, 0.45, TEX.card, a) : this.chair(x + 0.5, z + 0.5, a, rng.chance(0.4)));
    }
    if (id === 'garage') for (let i = 0; i < n * 1.6; i++) {
      const [x, z] = spot(), a = rng.range(-0.3, 0.3), k = rng.next();
      this.tryProp(x, z, () => {
        if (k < 0.5) { this.crate(x + 0.5, 0, z + 0.5, 0.92, 0.9, 0.92, TEX.wood, 0); if (rng.chance(0.35)) this.crate(x + 0.5, 0.9, z + 0.5, 0.7, 0.6, 0.7, TEX.card, a); }
        else if (k < 0.8) { this.prop({ type: 'cyl', x: x + 0.5, y: 0, z: z + 0.5, r: 0.3, h: 0.9, tex: TEX.metal }); this.solid(x + 0.2, 0, z + 0.2, x + 0.8, 0.9, z + 0.8); }
        else this.crate(x + 0.5, 0, z + 0.5, 0.98, 0.75, 0.35, TEX.ceil, 0);
      });
    }
    if (id === 'pipes') {
      for (let i = 0; i < n * 0.6; i++) { const [x, z] = spot(); this.tryProp(x, z, () => { this.prop({ type: 'cyl', x: x + 0.5, y: 0, z: z + 0.5, r: 0.36, h: 2.1, tex: TEX.metal }); this.solid(x + 0.16, 0, z + 0.16, x + 0.84, 2.1, z + 0.84); }); }
      // pipes hug the walls and ceiling
      for (let z = 0; z < N; z++) for (let x = 0; x <= N; x++) if (this.ex[z * (N + 1) + x] === 1) for (const s of [-1, 1]) if (this.inside(x + (s > 0 ? 0 : -1), z)) {
        const h = ((x * 7 + (z >> 3) * 13) % 5); this.prop({ type: 'pipe', axis: 'z', x: x + s * 0.24, y: 2.62, z: z + 0.5, r: 0.10, tex: TEX.metal }); if (h < 3) this.prop({ type: 'pipe', axis: 'z', x: x + s * 0.17, y: 2.36 - h * 0.12, z: z + 0.5, r: 0.045, tex: TEX.wood });
      }
      for (let z = 0; z <= N; z++) for (let x = 0; x < N; x++) if (this.ez[z * N + x] === 1) for (const s of [-1, 1]) if (this.inside(x, z + (s > 0 ? 0 : -1))) {
        const h = ((z * 7 + (x >> 3) * 11) % 5); this.prop({ type: 'pipe', axis: 'x', x: x + 0.5, y: 2.80, z: z + s * 0.24, r: 0.09, tex: TEX.metal }); if (h < 2) this.prop({ type: 'pipe', axis: 'x', x: x + 0.5, y: 0.35 + h * 0.2, z: z + s * 0.17, r: 0.05, tex: TEX.wood });
      }
    }
    if (id === 'pools') for (let i = 0; i < n * 0.4; i++) { const [x, z] = spot(); this.tryProp(x, z, () => this.crate(x + 0.5, 0, z + 0.5, 0.98, 0.45, 0.5, TEX.floor, 0)); }
    if (id === 'office') for (let i = 0; i < n * 3; i++) {
      const [x, z] = spot(), k = rng.next(), q = rng.int(4) * Math.PI / 2;
      this.tryProp(x, z, () => {
        if (k < 0.62) this.desk(x + 0.5, z + 0.5, q, rng.chance(0.5));
        else if (k < 0.8) this.crate(x + 0.5, 0, z + 0.5, 0.5, 1.35, 0.6, TEX.metal, q);
        else this.chair(x + 0.5, z + 0.5, q + rng.range(-0.6, 0.6), rng.chance(0.3));
      });
    }
  }

  chair(x, z, a, fallen) {
    const y = fallen ? 0.1 : 0.42, c = Math.cos(a), s = Math.sin(a), P = (dx, dy, dz, sx, sy, sz, tex = TEX.dark) => this.prop({ type: 'box', x: x + dx * c + dz * s, y: dy, z: z - dx * s + dz * c, sx, sy, sz, tex, ry: a });
    if (fallen) { P(0, 0.02, 0, 0.46, 0.44, 0.07); P(0, 0.02, 0.26, 0.42, 0.06, 0.5); } else { P(0, y, 0, 0.46, 0.07, 0.46); P(0, y + 0.1, -0.23, 0.42, 0.5, 0.06); P(0, 0.06, 0, 0.06, 0.38, 0.06, TEX.metal); P(0, 0.03, 0, 0.5, 0.04, 0.07, TEX.metal); P(0, 0.03, 0, 0.07, 0.04, 0.5, TEX.metal); }
    this.solid(x - 0.24, 0, z - 0.24, x + 0.24, 0.5, z + 0.24);
  }
  desk(x, z, a, screen) {
    const c = Math.cos(a), s = Math.sin(a), P = (dx, dy, dz, sx, sy, sz, tex) => this.prop({ type: 'box', x: x + dx * c + dz * s, y: dy, z: z - dx * s + dz * c, sx, sy, sz, tex, ry: a });
    P(0, 0.70, 0, 0.98, 0.05, 0.7, TEX.wood); P(-0.44, 0, 0, 0.06, 0.7, 0.62, TEX.metal); P(0.44, 0, 0, 0.06, 0.7, 0.62, TEX.metal); P(0, 0, -0.42, 0.98, 1.35, 0.05, TEX.wall);
    this.solid(x - 0.49, 0, z - 0.49, x + 0.49, 0.75, z + 0.49);
    if (screen) { P(0, 0.75, -0.12, 0.4, 0.34, 0.34, TEX.ceil); this.prop({ type: 'screen', x: x + 0.055 * s, y: 0.92, z: z + 0.055 * c, w: 0.32, h: 0.25, ry: a }); this.lights.push({ x: x + 0.5 * s, y: 1.0, z: z + 0.5 * c, i: 0.30, g: 1, r: 3.2, screen: true }); }
  }

  placeLights(rng) {
    const { def: d, H } = this, C = d.C;
    for (let j = 0; j < d.cells; j++) for (let i = 0; i < d.cells; i++) {
      const x = i * C + C / 2, z = j * C + C / 2, near = Math.hypot(x - this.spawn.x, z - this.spawn.z) < C * 1.6;
      if (!near && !rng.chance(d.lights)) continue;
      const dead = !near && rng.chance(d.dead), g = near ? 0 : rng.chance(d.flicker) ? 1 + rng.int(2) : 0;
      this.lights.push({ x, y: H - 0.04, z, i: dead ? 0 : d.id === 'pipes' ? 1.5 : 1.15, g, r: C >= 4 ? 10 : 8, fixture: true, dead, turn: rng.chance(0.5) });
    }
  }

  // ---------------------------------------------------------------- pickups
  populate(rng) {
    const { def: d, N } = this; let id = 0;
    const used = new Set(), dist = this.flood(Math.floor(this.spawn.x), Math.floor(this.spawn.z));
    this.reach = dist;
    const spot = min => {
      for (let k = 0; k < 400; k++) {
        const x = rng.int(N), z = rng.int(N), t = this.tile(x, z);
        if (dist[t] >= min && !used.has(t) && this.free(x, z, 0)) { used.add(t); return v3(x + 0.5, 0, z + 0.5); }
      }
      return this.spawn.clone();
    };
    const add = (type, min, extra) => this.pickups.push({ id: id++, type, pos: spot(min), yaw: rng.range(0, 6.28), ...extra });
    for (let i = 0; i < d.film; i++) add('film', i < 2 ? 4 : 9);
    for (let i = 0; i < d.wood; i++) add('wood', i < 2 ? 4 : 7);
    for (let i = 0; i < d.metal; i++) add('metal', 9);
    for (let i = 0; i < d.almond; i++) add('almond', 10);
    for (let i = 0; i < d.ammo; i++) add('ammobox', 12);
    // weapons are rare, and never close to the way in
    for (let i = 0; i < d.melee; i++) add('weapon', 18, { weapon: rng.pick(MELEE) });
    if (rng.chance(d.gun)) add('weapon', 24, { weapon: rng.pick(GUNS) });
    for (const [kind, title, text, label, hint] of ANOMALIES[d.id]) {
      // against a wall if it hangs on one
      let p = spot(10), face = 0;
      const wantsWall = kind === 'writing' || kind === 'eyes' || kind === 'valve';
      for (let k = 0; wantsWall && k < 200; k++) {
        const x = Math.floor(p.x), z = Math.floor(p.z), w = DIR4.findIndex(([dx, dz]) => [-1, 0, 1].every(o => { const a = x + dz * o, b = z + dx * o; return this.inside(a, b) && this.inside(a + dx, b + dz) && this.edge(a, b, a + dx, b + dz) === 1 && !this.blocked[this.tile(a, b)] && (!o || (this.edge(x, z, a, b) === 0 && !this.boxes[this.tile(a, b)].some(q => q.kind === 'pillar'))); }));
        if (w >= 0) { face = w; break; } p = spot(10);
      }
      const [dx, dz] = DIR4[face];
      this.anomalies.push({ id: d.id + ':' + kind, kind, title, text, label, hint, pos: p, wall: wantsWall, dx, dz, yaw: wantsWall ? Math.atan2(-dx, -dz) : rng.range(0, 6.28) });
    }
    // where monsters may start: far from the way in
    this.monsterSpots = []; for (let i = 0; i < 14; i++) { const p = spot(Math.round(N * 0.42)); used.delete(this.tileAt(p.x, p.z)); this.monsterSpots.push(p); }
  }

  // ---------------------------------------------------------------- light
  los2d(x0, z0, x1, z1) {
    let x = Math.floor(x0), z = Math.floor(z0); const ex = Math.floor(x1), ez = Math.floor(z1), dx = x1 - x0, dz = z1 - z0, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx ? Math.abs(1 / dx) : 1e9, tdz = dz ? Math.abs(1 / dz) : 1e9; let tx = dx ? ((sx > 0 ? x + 1 - x0 : x0 - x) * tdx) : 1e9, tz = dz ? ((sz > 0 ? z + 1 - z0 : z0 - z) * tdz) : 1e9;
    for (let i = 0; i < 90 && (x !== ex || z !== ez); i++) {
      if (tx < tz) { if (this.ex[z * (this.N + 1) + (sx > 0 ? x + 1 : x)] === 1) return false; x += sx; tx += tdx; }
      else { if (this.ez[(sz > 0 ? z + 1 : z) * this.N + x] === 1) return false; z += sz; tz += tdz; }
      if (!this.inside(x, z)) return false;
    }
    return true;
  }

  bakeAt(x, y, z, nx, ny, nz, out) {
    out[0] = out[1] = out[2] = 0;
    const bx = Math.floor(x / 6), bz = Math.floor(z / 6), B = this.bucketN;
    for (let j = Math.max(0, bz - 2); j <= Math.min(B - 1, bz + 2); j++) for (let i = Math.max(0, bx - 2); i <= Math.min(B - 1, bx + 2); i++) for (const l of this.buckets[j * B + i]) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 1e-4, nl = nx === 0 && ny === 0 && nz === 0 ? 0.7 : (dx * nx + dy * ny + dz * nz) / d;
      const f = 1 - d / l.r, e = l.i * f * f * (0.20 + 0.80 * Math.max(0, nl) + (ny < -0.5 ? 0.22 : 0)) * 1.25;
      if (e < 0.004 || !this.los2d(l.x, l.z, x, z)) continue;
      out[l.g] += e;
    }
  }

  /** Baked light standing at a spot, as steady / flicker A / flicker B amounts. */
  probe(x, z) {
    const t = this.tileAt(x, z) * 3, g = this.probes; return [g[t], g[t + 1], g[t + 2]];
  }
  /** Brightness 0..1+ right now at a spot, counting flicker and blackouts. */
  brightness(x, z) { const p = this.probe(x, z), u = this.power; return p[0] * u.x + p[1] * u.y + p[2] * u.z; }

  // ---------------------------------------------------------------- mesh
  buildMesh() {
    const { N, H, def: d } = this, B = this.bucketN = Math.ceil(N / 6);
    this.buckets = Array.from({ length: B * B }, () => []);
    for (const l of this.lights) if (l.i > 0) this.buckets[Math.floor(l.z / 6) * B + Math.floor(l.x / 6)]?.push(l);
    const cn = Math.ceil(N / CHUNK), chunks = Array.from({ length: cn * cn }, () => ({ p: [], n: [], u: [], l: [], b: [], i: [] })), out = [0, 0, 0];
    const chunkAt = (x, z) => chunks[clamp(Math.floor(z / CHUNK), 0, cn - 1) * cn + clamp(Math.floor(x / CHUNK), 0, cn - 1)];
    const quad = (k, a, b, c, e, n, uv, tex, ao = 1) => {
      const base = k.p.length / 3, mx = (a[0] + b[0] + c[0] + e[0]) / 4, my = (a[1] + b[1] + c[1] + e[1]) / 4, mz = (a[2] + b[2] + c[2] + e[2]) / 4;
      [a, b, c, e].forEach((v, i) => {
        k.p.push(v[0], v[1], v[2]); k.n.push(n[0], n[1], n[2]); k.u.push(uv[i][0], uv[i][1]); k.l.push(tex);
        this.bakeAt(v[0] + (mx - v[0]) * 0.16 + n[0] * 0.04, v[1] + (my - v[1]) * 0.1, v[2] + (mz - v[2]) * 0.16 + n[2] * 0.04, n[0], n[1], n[2], out);
        k.b.push(out[0] * ao, out[1] * ao, out[2] * ao);
      });
      k.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const pool = d.id === 'pools';
    // floors, ceilings, pool sides
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const k = chunkAt(x, z), y = this.floorY[this.tile(x, z)], s = 0.5, U = (a, b) => [a * s, b * s];
      quad(k, [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z], [0, 1, 0], [U(x, z + 1), U(x + 1, z + 1), U(x + 1, z), U(x, z)], TEX.floor, y < 0 ? 0.75 : 1);
      quad(k, [x, H, z], [x + 1, H, z], [x + 1, H, z + 1], [x, H, z + 1], [0, -1, 0], [U(x, z), U(x + 1, z), U(x + 1, z + 1), U(x, z + 1)], TEX.ceil);
      if (y < 0) for (const [dx, dz] of DIR4) if (this.floorY[this.tileAt(x + dx + 0.5, z + dz + 0.5)] === 0) {
        const cx = x + 0.5 + dx * 0.5, cz = z + 0.5 + dz * 0.5, rx = dz * 0.5, rz = -dx * 0.5;
        quad(k, [cx - rx, -1, cz - rz], [cx + rx, -1, cz + rz], [cx + rx, 0, cz + rz], [cx - rx, 0, cz - rz], [-dx, 0, -dz], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]], TEX.floor, 0.8);
      }
    }
    // walls
    const ROWS = 2, side = (k, ax, az, bx, bz, n, y0, y1, u0, u1, tex = TEX.wall) => {
      const rows = Math.max(1, Math.round((y1 - y0) / H * ROWS * 1.01));
      for (let r = 0; r < rows; r++) {
        const p = y0 + (y1 - y0) * r / rows, q = y0 + (y1 - y0) * (r + 1) / rows;
        quad(k, [ax, p, az], [bx, p, bz], [bx, q, bz], [ax, q, az], n, [[u0, p / H], [u1, p / H], [u1, q / H], [u0, q / H]], tex, 1);
      }
    };
    const wall = (axis, line, t, v) => {     // axis 0: wall on x=line, runs along z
      const y0 = v === 2 ? DOOR : 0;
      if (axis === 0) { const x = line, z = t, k = chunkAt(x - 0.01, z); if (x < N) side(k, x + T, z + 1, x + T, z, [1, 0, 0], y0, H, (z + 1) / 2, z / 2); if (x > 0) side(k, x - T, z, x - T, z + 1, [-1, 0, 0], y0, H, z / 2, (z + 1) / 2); if (v === 2) quad(k, [x - T, DOOR, z], [x + T, DOOR, z], [x + T, DOOR, z + 1], [x - T, DOOR, z + 1], [0, -1, 0], [[0, 0.9], [0.1, 0.9], [0.1, 1], [0, 1]], TEX.wall); }
      else { const z = line, x = t, k = chunkAt(x, z - 0.01); if (z < N) side(k, x, z + T, x + 1, z + T, [0, 0, 1], y0, H, x / 2, (x + 1) / 2); if (z > 0) side(k, x + 1, z - T, x, z - T, [0, 0, -1], y0, H, (x + 1) / 2, x / 2); if (v === 2) quad(k, [x, DOOR, z - T], [x + 1, DOOR, z - T], [x + 1, DOOR, z + T], [x, DOOR, z + T], [0, -1, 0], [[0, 0.9], [0.1, 0.9], [0.1, 1], [0, 1]], TEX.wall); }
      // collision
      const b = axis === 0 ? { x0: line - T, y0, z0: t - T, x1: line + T, y1: H, z1: t + 1 + T } : { x0: t - T, y0, z0: line - T, x1: t + 1 + T, y1: H, z1: line + T };
      b.kind = v === 2 ? 'lintel' : 'wall';
      for (let z = Math.floor(b.z0); z <= Math.floor(b.z1); z++) for (let x = Math.floor(b.x0); x <= Math.floor(b.x1); x++) if (this.inside(x, z)) this.boxes[this.tile(x, z)].push(b);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i <= N; i++) { const a = this.ex[j * (N + 1) + i]; if (a) wall(0, i, j, a); const b = this.ez[i * N + j]; if (b) wall(1, i, j, b); }
    // posts close the corners and the free ends
    for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) {
      const w = [z > 0 && this.ex[(z - 1) * (N + 1) + x], z < N && this.ex[z * (N + 1) + x], x > 0 && this.ez[z * N + x - 1], x < N && this.ez[z * N + x]].map(v => v || 0);
      if (!w.some(v => v)) continue;
      if ((w[0] === 1 && w[1] === 1 && !w[2] && !w[3]) || (w[2] === 1 && w[3] === 1 && !w[0] && !w[1])) continue;
      const y0 = w.some(v => v === 1) ? 0 : DOOR, k = chunkAt(x - 0.01, z - 0.01), e = 0.004;
      if (w[1] !== 1 && z < N) side(k, x - T, z + T + e, x + T, z + T + e, [0, 0, 1], y0, H, 0, 0.1);
      if (w[0] !== 1 && z > 0) side(k, x + T, z - T - e, x - T, z - T - e, [0, 0, -1], y0, H, 0, 0.1);
      if (w[3] !== 1 && x < N) side(k, x + T + e, z + T, x + T + e, z - T, [1, 0, 0], y0, H, 0, 0.1);
      if (w[2] !== 1 && x > 0) side(k, x - T - e, z - T, x - T - e, z + T, [-1, 0, 0], y0, H, 0, 0.1);
    }
    // props
    const screens = [];
    for (const p of this.props) {
      const k = chunkAt(p.x, p.z);
      if (p.type === 'box') {
        const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0), hx = p.sx / 2, hz = p.sz / 2, R = (x, y, z) => [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c], Nn = (x, z) => [x * c + z * s, 0, -x * s + z * c], S = p.wall ? 0.5 : 1;
        const face = (a, b, n, w) => {
          const rows = p.wall ? 2 : 1;
          for (let r = 0; r < rows; r++) { const y0 = p.sy * r / rows, y1 = p.sy * (r + 1) / rows, v0 = p.wall ? (p.y + y0) / H : 0, v1 = p.wall ? (p.y + y1) / H : Math.min(1, p.sy * S); quad(k, R(a[0], y0, a[1]), R(b[0], y0, b[1]), R(b[0], y1, b[1]), R(a[0], y1, a[1]), n, [[0, v0], [w * S, v0], [w * S, v1], [0, v1]], p.tex, 0.95); }
        };
        face([-hx, hz], [hx, hz], Nn(0, 1), p.sx); face([hx, -hz], [-hx, -hz], Nn(0, -1), p.sx); face([hx, hz], [hx, -hz], Nn(1, 0), p.sz); face([-hx, -hz], [-hx, hz], Nn(-1, 0), p.sz);
        if (!p.wall) { quad(k, R(-hx, p.sy, hz), R(hx, p.sy, hz), R(hx, p.sy, -hz), R(-hx, p.sy, -hz), [0, 1, 0], [[0, 0], [p.sx, 0], [p.sx, p.sz], [0, p.sz]], p.tex); if (p.y > 0.02) quad(k, R(-hx, 0, -hz), R(hx, 0, -hz), R(hx, 0, hz), R(-hx, 0, hz), [0, -1, 0], [[0, 0], [p.sx, 0], [p.sx, p.sz], [0, p.sz]], p.tex, 0.6); }
      } else if (p.type === 'cyl' || p.type === 'pipe') {
        const seg = p.type === 'cyl' ? 12 : 7, L = p.type === 'cyl' ? p.h : 1;
        for (let i = 0; i < seg; i++) {
          const a = i / seg * 6.28318, b = (i + 1) / seg * 6.28318, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), m = (a + b) / 2, cm = Math.cos(m), sm = Math.sin(m), r = p.r, uv = [[i / seg, 0], [(i + 1) / seg, 0], [(i + 1) / seg, L], [i / seg, L]];
          if (p.type === 'cyl') quad(k, [p.x + sa * r, p.y, p.z + ca * r], [p.x + sb * r, p.y, p.z + cb * r], [p.x + sb * r, p.y + L, p.z + cb * r], [p.x + sa * r, p.y + L, p.z + ca * r], [sm, 0, cm], uv, p.tex);
          else if (p.axis === 'z') quad(k, [p.x + ca * r, p.y + sa * r, p.z + 0.5], [p.x + ca * r, p.y + sa * r, p.z - 0.5], [p.x + cb * r, p.y + sb * r, p.z - 0.5], [p.x + cb * r, p.y + sb * r, p.z + 0.5], [cm, sm, 0], uv, p.tex);
          else quad(k, [p.x - 0.5, p.y + sa * r, p.z + ca * r], [p.x + 0.5, p.y + sa * r, p.z + ca * r], [p.x + 0.5, p.y + sb * r, p.z + cb * r], [p.x - 0.5, p.y + sb * r, p.z + cb * r], [0, sm, cm], uv, p.tex);
          if (p.type === 'cyl') { const n0 = k.p.length / 3; for (const v of [[p.x, p.y + L, p.z], [p.x + sa * r, p.y + L, p.z + ca * r], [p.x + sb * r, p.y + L, p.z + cb * r]]) { k.p.push(...v); k.n.push(0, 1, 0); k.u.push(v[0], v[2]); k.l.push(p.tex); this.bakeAt(p.x, p.y + L, p.z, 0, 1, 0, out); k.b.push(...out); } k.i.push(n0, n0 + 1, n0 + 2); }
        }
      } else if (p.type === 'screen') screens.push(p);
    }
    this.textures = levelTextures(d.id); this.material = levelMaterial(this.textures, d); this.power = this.material.userData.power;
    for (const k of chunks) {
      if (!k.i.length) continue;
      const g = new THREE.BufferGeometry(), A = (n, a, s, C = Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(new C(a), s));
      A('position', k.p, 3); A('normal', k.n, 3); A('uv', k.u, 2); A('layer', k.l, 1); A('baked', k.b, 3);
      g.setIndex(k.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(k.i), 1) : new THREE.BufferAttribute(new Uint16Array(k.i), 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.material); m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; this.group.add(m);
    }
    // per-tile light for everything that moves
    this.probes = new Float32Array(N * N * 3);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { this.bakeAt(x + 0.5, 1.1, z + 0.5, 0, 0, 0, out); this.probes.set(out, this.tile(x, z) * 3); }
    // light fittings, one mesh per flicker group (and one for the dead ones)
    this.fittings = [];
    const fg = d.id === 'pipes' ? new THREE.SphereGeometry(0.11, 10, 6) : new THREE.BoxGeometry(d.id === 'office' || d.id === 'lobby' ? 1.18 : 0.34, 0.05, d.id === 'office' || d.id === 'lobby' ? 0.58 : 1.6), M4 = new THREE.Matrix4();
    for (let g = 0; g < 4; g++) {
      const L = this.lights.filter(l => l.fixture && (g === 3 ? l.dead : !l.dead && l.g === g)); if (!L.length) { this.fittings.push(null); continue; }
      const im = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff }), L.length);
      L.forEach((l, i) => im.setMatrixAt(i, M4.makeRotationY(l.turn ? Math.PI / 2 : 0).setPosition(l.x, l.y + (d.id === 'pipes' ? -0.12 : 0.02), l.z)));
      im.computeBoundingSphere(); im.userData.tint = new THREE.Color(d.tint); if (g === 3) im.material.color.set(0x15140f); this.fittings.push(im); this.group.add(im);
    }
    if (screens.length) {
      const im = this.screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x9fc4ff }), screens.length), q = new THREE.Quaternion(), e = new THREE.Euler();
      screens.forEach((p, i) => im.setMatrixAt(i, M4.compose(v3(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.ry, 0)), v3(p.w, p.h, 1)))); im.computeBoundingSphere(); this.group.add(im);
    }
    if (pool) {
      const g = new THREE.PlaneGeometry(N, N).rotateX(-Math.PI / 2).translate(N / 2, -0.18, N / 2);
      this.water = new THREE.Mesh(g, waterMaterial(d)); this.water.renderOrder = 2; this.group.add(this.water);
    }
    // built blocks
    this.blockMesh = {};
    for (const m of ['wood', 'metal']) {
      const g = new THREE.BoxGeometry(1, 1, 1), n = 512; g.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(24).fill(m === 'wood' ? TEX.wood : TEX.plate), 1));
      g.setAttribute('baked', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      const im = new THREE.InstancedMesh(g, this.material, n); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; this.blockMesh[m] = im; this.group.add(im);
    }
    this.setPower(1, 1, 1);
  }

  setPower(a, b, c) {
    const k = this.def.power; this.power.set(a * k, b * k, c * k);
    [a, b, c].forEach((v, i) => { const f = this.fittings[i]; if (f) f.material.color.copy(f.userData.tint).multiplyScalar(0.06 + v * 1.5); });
    if (this.water) this.water.material.uniforms.uLight.value = a;
  }

  // ---------------------------------------------------------------- building
  key(x, y, z) { return x + ',' + y + ',' + z; }
  canBuild(x, y, z) {
    if (!this.inside(x, z) || y < 0 || y >= Math.floor(this.H) || this.floorY[this.tile(x, z)] < 0 || this.blocks.has(this.key(x, y, z))) return false;
    if (Math.hypot(x + 0.5 - this.exit.x, z + 0.5 - this.exit.z) < 1.8) return false;
    for (const b of this.boxes[this.tile(x, z)]) if (b.kind !== 'wall' && b.x0 < x + 0.95 && b.x1 > x + 0.05 && b.z0 < z + 0.95 && b.z1 > z + 0.05 && b.y0 < y + 0.95 && b.y1 > y + 0.05) return false;
    return y === 0 || this.blocks.has(this.key(x, y - 1, z)) || DIR4.some(([a, c]) => this.blocks.has(this.key(x + a, y, z + c)) || (this.inside(x + a, z + c) && this.edge(x, z, x + a, z + c) === 1));
  }
  addBlock(x, y, z, mat, hp) {
    const e = 0.0; this.blocks.set(this.key(x, y, z), { x, y, z, mat, hp: hp ?? MATS[mat].hp, x0: x + e, y0: y, z0: z + e, x1: x + 1 - e, y1: y + 1, z1: z + 1 - e, kind: 'block' }); this.drawBlocks();
  }
  removeBlock(x, y, z) { const k = this.key(x, y, z), b = this.blocks.get(k); this.blocks.delete(k); this.drawBlocks(); return b; }
  drawBlocks() {
    const M = new THREE.Matrix4(), c = { wood: 0, metal: 0 };
    for (const b of this.blocks.values()) {
      const im = this.blockMesh[b.mat], i = c[b.mat]++, p = this.probe(b.x + 0.5, b.z + 0.5), k = 0.45 + 0.55 * b.hp / MATS[b.mat].hp;
      im.setMatrixAt(i, M.makeScale(0.998, 0.998, 0.998).setPosition(b.x + 0.5, b.y + 0.5, b.z + 0.5)); im.geometry.attributes.baked.setXYZ(i, p[0] * k, p[1] * k, p[2] * k);
    }
    for (const m in c) { const im = this.blockMesh[m]; im.count = c[m]; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.baked.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- collision
  /** Pushes a sphere out of everything solid. Returns true if it touched; `hit` gets the last normal and what it touched. */
  resolve(p, r, hit) {
    let touched = false; const N = this.N;
    for (let it = 0; it < 4; it++) {
      let best = 0, bx = 0, by = 0, bz = 0, bk = null;
      const test = (x0, y0, z0, x1, y1, z1, kind) => {
        const cx = clamp(p.x, x0, x1), cy = clamp(p.y, y0, y1), cz = clamp(p.z, z0, z1); let dx = p.x - cx, dy = p.y - cy, dz = p.z - cz; const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r * r) return;
        if (d2 > 1e-10) { const d = Math.sqrt(d2), pen = r - d; if (pen > best) { best = pen; bx = dx / d; by = dy / d; bz = dz / d; bk = kind; } return; }
        // centre is inside: leave by the nearest face
        const f = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z]; let m = 0; for (let i = 1; i < 6; i++) if (f[i] < f[m]) m = i;
        const pen = f[m] + r; if (pen > best) { best = pen; bx = m === 0 ? -1 : m === 1 ? 1 : 0; by = m === 2 ? -1 : m === 3 ? 1 : 0; bz = m === 4 ? -1 : m === 5 ? 1 : 0; bk = kind; }
      };
      const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r), z0 = Math.floor(p.z - r), z1 = Math.floor(p.z + r);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        if (!this.inside(x, z)) { test(x, -9, z, x + 1, 9, z + 1, 'wall'); continue; }
        const t = this.tile(x, z); test(x, -9, z, x + 1, this.floorY[t], z + 1, 'floor'); test(x, this.H, z, x + 1, 99, z + 1, 'ceil');
        for (const b of this.boxes[t]) test(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.kind);
        if (this.blocks.size) for (let y = 0; y < this.H; y++) { const b = this.blocks.get(this.key(x, y, z)); if (b) test(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.mat); }
      }
      if (best <= 1e-5) break;
      p.x += bx * best; p.y += by * best; p.z += bz * best; touched = true; if (hit) { hit.x = bx; hit.y = by; hit.z = bz; hit.kind = bk; }
    }
    return touched;
  }

  /** Moves a sphere along a path in small steps so it can never tunnel. */
  sweep(from, to, r, hit) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, L = Math.hypot(dx, dy, dz), n = Math.min(40, Math.ceil(L / (r * 0.6)) || 1), p = from.clone(); let any = false;
    for (let i = 0; i < n; i++) { p.x += dx / n; p.y += dy / n; p.z += dz / n; if (this.resolve(p, r, hit)) any = true; }
    return { p, any };
  }

  /** Ray against walls, furniture, floor, ceiling and blocks. */
  ray(o, d, max = 50) {
    let best = max, n = null, kind = null, ref = null; const N = this.N;
    if (d.y > 1e-6) { const t = (this.H - o.y) / d.y; if (t > 0 && t < best) { best = t; n = [0, -1, 0]; kind = 'ceil'; } }
    const slab = (b, k) => {
      let t0 = 0, t1 = best, ax = -1, sg = 0;
      for (let i = 0; i < 3; i++) {
        const O = i === 0 ? o.x : i === 1 ? o.y : o.z, D = i === 0 ? d.x : i === 1 ? d.y : d.z, lo = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, hi = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1;
        if (Math.abs(D) < 1e-9) { if (O < lo || O > hi) return; continue; }
        let a = (lo - O) / D, c = (hi - O) / D, s = -1; if (a > c) { [a, c] = [c, a]; s = 1; }
        if (a > t0) { t0 = a; ax = i; sg = s; } if (c < t1) t1 = c; if (t0 > t1) return;
      }
      if (ax >= 0 && t0 < best) { best = t0; n = [0, 0, 0]; n[ax] = sg; kind = k; ref = b; }
    };
    let x = Math.floor(o.x), z = Math.floor(o.z); const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, tdx = Math.abs(1 / (d.x || 1e-9)), tdz = Math.abs(1 / (d.z || 1e-9));
    let tx = (sx > 0 ? x + 1 - o.x : o.x - x) * tdx, tz = (sz > 0 ? z + 1 - o.z : o.z - z) * tdz, tt = 0;
    for (let i = 0; i < 200 && tt < best; i++) {
      if (this.inside(x, z)) {
        const t = this.tile(x, z), f = this.floorY[t];
        if (d.y < -1e-6) { const q = (f - o.y) / d.y; if (q > 0 && q < best) { const hx = o.x + d.x * q, hz = o.z + d.z * q; if (hx >= x - 1e-6 && hx <= x + 1 + 1e-6 && hz >= z - 1e-6 && hz <= z + 1 + 1e-6) { best = q; n = [0, 1, 0]; kind = 'floor'; ref = null; } } }
        for (const b of this.boxes[t]) slab(b, b.kind);
        if (this.blocks.size) for (let y = 0; y < this.H; y++) { const b = this.blocks.get(this.key(x, y, z)); if (b) slab(b, 'block'); }
      } else if (i > 0) break;
      if (tx < tz) { tt = tx; tx += tdx; x += sx; } else { tt = tz; tz += tdz; z += sz; }
    }
    return { t: best, hit: kind !== null, n, kind, ref };
  }
  /** Can this thing be seen from here? Its own solid shape does not count as being in the way. */
  seesThing(from, a) { const f = a.focus || a.pos, d = v3().subVectors(f, from), l = d.length(); if (l < 0.05) return true; const r = this.ray(from, d.divideScalar(l), l), b = r.ref; return r.t >= l - 0.06 || (r.kind === 'anom' && !!b && f.x > b.x0 - 0.05 && f.x < b.x1 + 0.05 && f.z > b.z0 - 0.05 && f.z < b.z1 + 0.05); }
  sees(a, b) { const d = v3().subVectors(b, a), L = d.length(); if (L < 0.05) return true; d.divideScalar(L); return this.ray(a, d, L).t >= L - 0.06; }

  // ---------------------------------------------------------------- path-finding
  /** A* over tiles. Built blocks can be crossed at a price: the monster will have to break them. */
  path(ax, az, bx, bz, extra) {
    const { N } = this; ax = Math.floor(ax); az = Math.floor(az); bx = Math.floor(bx); bz = Math.floor(bz);
    if (!this.inside(ax, az) || !this.inside(bx, bz)) return null;
    const S = this.tile(ax, az), G = this.tile(bx, bz); if (S === G) return [];
    const n = N * N, g = (this._g ||= new Float32Array(n)).fill(1e9), from = (this._f ||= new Int32Array(n)).fill(-1), done = (this._d ||= new Uint8Array(n)).fill(0);
    const heap = [], push = (t, f) => { let i = heap.length; heap.push([f, t]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r[1]; };
    const h = t => { const dx = Math.abs(t % N - bx), dz = Math.abs(((t / N) | 0) - bz); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
    g[S] = 0; push(S, h(S)); let end = -1, near = S, nh = h(S);
    for (let it = 0; it < 5000 && heap.length; it++) {
      const t = pop(); if (done[t]) continue; done[t] = 1; if (t === G) { end = t; break; }
      const q = h(t); if (q < nh) { nh = q; near = t; }
      const x = t % N, z = (t / N) | 0;
      for (const [dx, dz] of DIR8) {
        const a = x + dx, b = z + dz; if (!this.inside(a, b)) continue; const u = this.tile(a, b); if (done[u] || (this.blocked[u] && u !== G)) continue;
        let c = dx && dz ? 1.41 : 1;
        if (dx && dz) { if (this.blocked[this.tile(a, z)] || this.blocked[this.tile(x, b)] || this.edge(x, z, a, z) || this.edge(x, z, x, b) || this.edge(a, z, a, b) || this.edge(x, b, a, b) || this.tall(a, z) || this.tall(x, b) || this.tall(a, b)) continue; }
        else { if (this.edge(x, z, a, b) === 1) continue; const w = this.tall(a, b); if (w) c += w.mat === 'wood' ? 7 : 22; }
        if (extra) c += extra(u); const ng = g[t] + c; if (ng < g[u]) { g[u] = ng; from[u] = t; push(u, ng + h(u)); }
      }
    }
    let t = end >= 0 ? end : near; const out = []; while (t !== S && t >= 0) { out.push(v3(t % N + 0.5, 0, ((t / N) | 0) + 0.5)); t = from[t]; }
    return out.reverse();
  }
  tall(x, z) { return this.blocks.size ? this.blocks.get(this.key(x, 0, z)) || this.blocks.get(this.key(x, 1, z)) : undefined; }
  randomSpot(from, min, max) {
    for (let i = 0; i < 60; i++) { const x = Math.floor(Math.random() * this.N), z = Math.floor(Math.random() * this.N), t = this.tile(x, z); if (this.reach[t] < 0 || this.blocked[t]) continue; const d = Math.hypot(x - from.x, z - from.z); if (d >= min && d <= max) return v3(x + 0.5, 0, z + 0.5); }
    return this.monsterSpots[0].clone();
  }

  dispose() {
    this.group.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== this.material) o.material.dispose?.(); });
    this.material.dispose(); this.textures.dispose(); this.group.removeFromParent();
  }
}

export const DIR4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const DIR8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function waterMaterial(d) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uLight: { value: 1 }, uFog: { value: new THREE.Color(d.fog) }, uD: { value: d.fogD } },
    vertexShader: 'varying vec3 w; varying float z; void main(){ vec4 p = modelMatrix*vec4(position,1.); w=p.xyz; p=viewMatrix*p; z=-p.z; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec3 w; varying float z; uniform float uT,uLight,uD; uniform vec3 uFog;
      float n(vec2 p){ return sin(p.x*1.7+uT*.6+sin(p.y*1.3+uT*.4)*1.4)*sin(p.y*1.9-uT*.5+sin(p.x*1.1-uT*.3)*1.6); }
      void main(){ float a=n(w.xz*2.2), b=n(w.xz*4.7+3.); vec2 g=vec2(a+.4*b, n(w.zx*2.4+7.)+.4*b); vec3 v=normalize(cameraPosition-w); vec3 nn=normalize(vec3(g.x*.10,1.,g.y*.10));
        float f=pow(1.-max(dot(v,nn),0.),3.); float s=pow(max(0.,1.-abs(a*.6+b*.4)),14.);
        vec3 c=mix(vec3(.03,.20,.20),vec3(.55,.92,.86),f*.75+s*.18)*(.12+.88*uLight); float fo=1.-exp(-uD*uD*z*z); gl_FragColor=vec4(mix(c,uFog,fo),mix(.50+.4*f,1.,fo));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
