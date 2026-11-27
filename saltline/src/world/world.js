/*
 * ISLA MAREVA — the whole island, generated from code at load.
 *
 *   Downtown towers, Old Town's painted terraces, the Industrial north, the
 *   East Side and Playa Larga beach strip, the Docks and their harbour basin,
 *   the Alto Hills with the observatory road, North Shore Drive, the airfield,
 *   and Isla Chica across the Puente Azul bridge.
 *
 * Exposes: the road graph (for traffic, GPS and the map), ground height,
 * colliders (a spatial hash of boxes and circles), sidewalks (for people),
 * named places, and the meshes.
 */
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, fbm2, noise2, segDist } from '../core/util.js';
import { makeTextures, TILE } from './textures.js';

export const SEA = -1.6;
const BX0 = -1700, BX1 = 2150, BZ0 = -1200, BZ1 = 1200, CELL = 4;
const GW = Math.floor((BX1 - BX0) / CELL) + 1, GH = Math.floor((BZ1 - BZ0) / CELL) + 1;

/* ------------------------------------------------------------------ land */
const MAIN = { cx: -80, cz: 40, rx: 1260, rz: 930 };
const shape = (th) => 1 + 0.07 * Math.sin(3 * th + 0.6) + 0.05 * Math.sin(5 * th + 2.1) + 0.03 * Math.sin(9 * th + 0.3);
const CHICA = { cx: 1720, cz: 380, r: 300 };
const BASIN = { x0: -790, x1: 210, z0: 772 };
function landDist(x, z) {
  const dx = (x - MAIN.cx) / MAIN.rx, dz = (z - MAIN.cz) / MAIN.rz;
  let d = (shape(Math.atan2(dz, dx)) - Math.hypot(dx, dz)) * 1050;
  if (x > BASIN.x0 && x < BASIN.x1 && z > BASIN.z0) d = Math.min(d, -Math.min(z - BASIN.z0, x - BASIN.x0, BASIN.x1 - x));
  else d = Math.min(d, Math.hypot(Math.max(BASIN.x0 - x, 0, x - BASIN.x1), Math.max(BASIN.z0 - z, 0)));
  const ta = Math.atan2(z - CHICA.cz, x - CHICA.cx);
  const dc = CHICA.r * (1 + 0.07 * Math.sin(4 * ta + 1) + 0.04 * Math.sin(7 * ta)) - Math.hypot(x - CHICA.cx, z - CHICA.cz);
  return Math.max(d, dc);
}
// where the ground is held flat (the city grid, the docks, the airfield)
const FLAT = [
  [-900, 400, -490, 560], [380, 925, -160, 560], [-820, 230, 560, 775], [-1150, -960, -420, 420], [200, 980, 600, 720], [1530, 1910, 200, 560]
];
function flatMask(x, z, m = 70) {
  let f = 0;
  for (const [x0, x1, z0, z1] of FLAT) {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
    f = Math.max(f, 1 - smooth(Math.hypot(dx, dz) / m));
  }
  return f;
}
const HILL = { x: 470, z: -560, r: 360, h: 112 };   // inland of the north-east coast, which runs from (500,-750) to (950,-400)
function baseHeight(x, z) {
  const d = landDist(x, z);
  if (d <= 0) return SEA - 1.2 - Math.min(16, -d * 0.07);
  let h = lerp(SEA - 0.9, 0, smooth(d / 55));
  const flat = flatMask(x, z);
  const hd = Math.hypot(x - HILL.x, z - HILL.z);
  const hill = Math.pow(smooth(1 - hd / HILL.r), 1.35) * HILL.h * (0.78 + 0.44 * fbm2(x / 170, z / 170));
  const roll = Math.max(0, fbm2(x / 260 + 7, z / 260 - 3) - 0.42) * 34;
  h += (hill + roll * smooth(d / 160)) * (1 - flat);
  return h;
}

/* ------------------------------------------------------------- the grid */
const GX = [], GZ = [];
for (let i = 0; i <= 16; i++) GX.push(-870 + i * 110);
for (let j = 0; j <= 9; j++) GZ.push(-460 + j * 110);
const gridHas = (i, j) => i >= 0 && j >= 0 && i <= 16 && j <= 9 && (i <= 11 || j >= 3);

export function districtAt(x, z) {
  if (landDist(x, z) < 0) return 'sea';
  if (Math.hypot(x - CHICA.cx, z - CHICA.cz) < 420) return 'chica';
  if (x < -950) return 'airfield';
  if (z > 560 && x < 230) return 'docks';
  if (x > 930 && z > -200) return 'beach';
  if (z < -480 || (x > 400 && z < -170)) return x > 300 || z > -700 ? (Math.hypot(x - HILL.x, z - HILL.z) < HILL.r ? 'hills' : 'north') : 'north';
  if (x > 400) return 'eastside';
  if (x > -430 && x < 120 && z > -240 && z < 200) return 'downtown';
  if (x < -430 && z > 200) return 'oldtown';
  if (z < -240 && x < 20) return 'industrial';
  return 'midtown';
}
export const DISTRICT_NAMES = {
  downtown: 'Downtown', oldtown: 'Old Town', industrial: 'Fábricas', midtown: 'Midtown', eastside: 'East Side',
  beach: 'Playa Larga', docks: 'The Docks', hills: 'Alto Hills', north: 'North Shore', airfield: 'Mareva Airfield', chica: 'Isla Chica', sea: 'Open Water'
};

export class World {
  constructor(scene) {
    this.scene = scene;
    this.rand = rng(20261127);
    this.tex = makeTextures();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.nodes = []; this.edges = [];
    this.blocks = []; this.sidewalks = []; this.decks = []; this.colliders = [];
    this.hash = new Map(); this.HC = 32;
    this.places = {};
    this.lamps = [];
    this.nightMats = [];
    this.buildRoads();
    this.buildTerrain();
    this.buildBlocks();
    this.buildSpecial();
    this.buildRoadMeshes();
    this.buildWater();
    this.buildProps();
    this.buildMapImage();
  }

  /* ---------------------------------------------------------- road graph */
  node(x, z, y = 0) {
    for (const n of this.nodes) if (Math.abs(n.x - x) < 0.5 && Math.abs(n.z - z) < 0.5) return n;
    const n = { id: this.nodes.length, x, z, y, edges: [] };
    this.nodes.push(n);
    return n;
  }
  edge(a, b, pts, kind, width, heights) {
    // pts: [[x, z], ...] from a to b inclusive
    const e = { id: this.edges.length, a, b, kind, width, pts: pts.map((p) => [p[0], p[1], 0]), len: 0 };
    for (let i = 1; i < pts.length; i++) e.len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    e.heights = heights || null;
    this.edges.push(e);
    a.edges.push(e); b.edges.push(e);
    return e;
  }
  path(points, kind, width, opts = {}) {
    // a road from a polyline: densify, then link its ends into the graph
    const dense = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (opts.step || 12)));
      for (let k = 0; k < n; k++) dense.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]);
    }
    dense.push(points[points.length - 1]);
    const sm = opts.smooth ? chaikin(dense, 2) : dense;
    const a = this.node(sm[0][0], sm[0][1]), b = this.node(sm[sm.length - 1][0], sm[sm.length - 1][1]);
    return this.edge(a, b, sm, kind, width, opts.heights);
  }
  buildRoads() {
    // the city grid
    const N = {};
    for (let i = 0; i <= 16; i++) for (let j = 0; j <= 9; j++) if (gridHas(i, j)) N[i + ',' + j] = this.node(GX[i], GZ[j]);
    for (let i = 0; i <= 16; i++) for (let j = 0; j <= 9; j++) {
      const n = N[i + ',' + j]; if (!n) continue;
      const r = N[(i + 1) + ',' + j], d = N[i + ',' + (j + 1)];
      if (r) this.edge(n, r, [[n.x, n.z], [r.x, r.z]], 'street', 12);
      if (d) this.edge(n, d, [[n.x, n.z], [d.x, d.z]], 'street', 12);
    }
    this.grid = N;
    // Playa Larga boulevard and its links into the East Side grid
    const bz = GZ.filter((z, j) => j >= 3);
    for (let k = 0; k < bz.length - 1; k++) this.path([[970, bz[k]], [970, bz[k + 1]]], 'street', 12);
    for (const z of bz) this.path([[890, z], [970, z]], 'street', 12);
    this.path([[970, GZ[9]], [970, 650]], 'street', 12);
    // the south coast road behind the docks, down to the boulevard
    this.path([[-870, GZ[9]], [-860, 640], [-760, 655]], 'highway', 14, { smooth: true });
    this.path([[-760, 655], [-430, 655]], 'highway', 14);
    this.path([[-430, 655], [-100, 655]], 'highway', 14);
    this.path([[-100, 655], [200, 655]], 'highway', 14);
    this.path([[200, 655], [420, 700], [700, 700], [970, 650]], 'highway', 14, { smooth: true });
    for (const x of [-760, -430, -100]) this.path([[x, GZ[9]], [x, 655]], 'street', 12);
    // the west coast road and the airfield spur
    this.path([[-870, GZ[0]], [-960, -560]], 'highway', 14);
    this.path([[-960, -560], [-1010, -320], [-1015, 40]], 'highway', 14, { smooth: true });
    this.path([[-1015, 40], [-1000, 340], [-870, GZ[9]]], 'highway', 14, { smooth: true });
    this.path([[-870, 40], [-1015, 40]], 'street', 12);
    // North Shore Drive, along the north coast to the hills
    this.path([[-960, -560], [-860, -720], [-640, -800], [-350, -845], [-50, -855], [250, -805], [430, -725], [500, -600]], 'highway', 14, { smooth: true, step: 16 });
    // the Alto Hills road from the grid's north-east corner over to the boulevard, and the observatory spur
    this.path([[GX[11], GZ[0]], [420, -520], [500, -600]], 'hill', 10, { smooth: true });
    this.path([[500, -600], [580, -590]], 'hill', 10, { smooth: true });
    this.path([[580, -590], [650, -500], [730, -420], [810, -345], [890, -265], [970, GZ[3]]], 'hill', 10, { smooth: true });
    this.path([[580, -590], [520, -575], [488, -562]], 'hill', 9, { smooth: true });
    // Puente Azul: out over the water to Isla Chica, then a ring road round the islet
    const bridgeH = (x) => (x < 1100 ? 0 : x < 1210 ? smooth((x - 1100) / 110) * 11 : x < 1400 ? 11 : x < 1500 ? (1 - smooth((x - 1400) / 100)) * 11 : 0);
    this.bridge = this.path([[970, GZ[7]], [1100, 310], [1300, 320], [1500, 340], [1520, 380]], 'bridge', 14, { smooth: false, step: 10 });
    this.bridge.heightFn = bridgeH;
    const ring = [];
    for (let k = 0; k <= 24; k++) { const a = Math.PI - k / 24 * Math.PI * 2; ring.push([CHICA.cx + Math.cos(a) * 200, CHICA.cz + Math.sin(a) * 175]); }
    for (let k = 0; k < 4; k++) this.path(ring.slice(k * 6, k * 6 + 7), 'street', 11, { step: 30 });
    this.path([[1520, 380], [CHICA.cx - 200, CHICA.cz]], 'street', 11);
    // heights along every road: flat in the city, the terrain elsewhere, smoothed along the road
    for (const e of this.edges) {
      if (e.heightFn) { for (const p of e.pts) p[2] = e.heightFn(p[0]); continue; }
      const raw = e.pts.map((p) => Math.max(0, baseHeight(p[0], p[1])));
      for (let i = 0; i < e.pts.length; i++) {
        let s = 0, n = 0;
        for (let k = -4; k <= 4; k++) { const q = raw[clamp(i + k, 0, raw.length - 1)]; s += q; n++; }
        e.pts[i][2] = flatMask(e.pts[i][0], e.pts[i][1], 30) > 0.99 ? 0 : s / n;
      }
      e.pts[0][2] = e.a.y = e.pts[0][2]; e.pts[e.pts.length - 1][2] = e.b.y = e.pts[e.pts.length - 1][2];
    }
  }

  /* ------------------------------------------------------------- terrain */
  buildTerrain() {
    const H = new Float32Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) H[j * GW + i] = baseHeight(BX0 + i * CELL, BZ0 + j * CELL);
    // carve the roads in: level the ground across each road and blend it out beyond the shoulder
    const W = new Float32Array(GW * GH);
    for (const e of this.edges) {
      if (e.kind === 'bridge') continue;
      const half = e.width / 2 + 2, blend = 14;
      for (let k = 0; k < e.pts.length - 1; k++) {
        const [ax, az, ay] = e.pts[k], [bx, bz, by] = e.pts[k + 1];
        const x0 = Math.min(ax, bx) - half - blend, x1 = Math.max(ax, bx) + half + blend, z0 = Math.min(az, bz) - half - blend, z1 = Math.max(az, bz) + half + blend;
        for (let j = Math.max(0, Math.floor((z0 - BZ0) / CELL)); j <= Math.min(GH - 1, Math.ceil((z1 - BZ0) / CELL)); j++)
          for (let i = Math.max(0, Math.floor((x0 - BX0) / CELL)); i <= Math.min(GW - 1, Math.ceil((x1 - BX0) / CELL)); i++) {
            const x = BX0 + i * CELL, z = BZ0 + j * CELL, s = segDist(x, z, ax, az, bx, bz);
            const w = s.d < half ? 1 : 1 - smooth((s.d - half) / blend);
            if (w > W[j * GW + i]) { const y = lerp(ay, by, s.t) - 0.05; const idx = j * GW + i; H[idx] = lerp(H[idx], y, w); W[idx] = w; }
          }
      }
    }
    this.H = H;
    // the mesh: every other sample, in chunks for culling; vertex colours by height, slope and place
    const STEP = 2, CH = 64, tex = this.tex;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.noise, roughness: 0.95, metalness: 0 });
    mat.map.repeat.set(1, 1);
    const sand = new THREE.Color('#d9c79a'), wet = new THREE.Color('#a89470'), grass = new THREE.Color('#6f8a45'), dry = new THREE.Color('#a39a5e'), rock = new THREE.Color('#857b6c'), dirt = new THREE.Color('#8a7a5e'), sea = new THREE.Color('#6b8a86');
    const c = new THREE.Color();
    const vw = Math.floor((GW - 1) / STEP) + 1, vh = Math.floor((GH - 1) / STEP) + 1;
    for (let cj = 0; cj < vh - 1; cj += CH) for (let ci = 0; ci < vw - 1; ci += CH) {
      const nw = Math.min(CH, vw - 1 - ci) + 1, nh = Math.min(CH, vh - 1 - cj) + 1;
      const pos = new Float32Array(nw * nh * 3), col = new Float32Array(nw * nh * 3), uv = new Float32Array(nw * nh * 2);
      let any = false;
      for (let b = 0; b < nh; b++) for (let a = 0; a < nw; a++) {
        const gi = (ci + a) * STEP, gj = (cj + b) * STEP, x = BX0 + gi * CELL, z = BZ0 + gj * CELL, y = H[gj * GW + gi];
        const k = b * nw + a;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 24; uv[k * 2 + 1] = z / 24;
        if (y > SEA - 4) any = true;
        const sl = Math.abs(this.hAt(x + 4, z) - this.hAt(x - 4, z)) + Math.abs(this.hAt(x, z + 4) - this.hAt(x, z - 4));
        const d = landDist(x, z), n = fbm2(x / 90, z / 90);
        if (y < SEA + 0.1) c.copy(sea).lerp(wet, clamp((y - SEA + 4) / 4, 0, 1));
        else if (d < 60 && y < 2.5) c.copy(wet).lerp(sand, clamp((y - SEA) / 1.2, 0, 1));
        else {
          c.copy(grass).lerp(dry, clamp(n * 1.6 - 0.4, 0, 1));
          if (flatMask(x, z, 20) > 0.5) c.lerp(dirt, 0.45);
          if (sl > 3.5) c.lerp(rock, clamp((sl - 3.5) / 4, 0, 1));
        }
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      }
      if (!any) continue;
      const idx = [];
      for (let b = 0; b < nh - 1; b++) for (let a = 0; a < nw - 1; a++) { const k = b * nw + a; idx.push(k, k + nw, k + 1, k + 1, k + nw, k + nw + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      this.group.add(m);
    }
  }
  // raw terrain height (carved), bilinear
  hAt(x, z) {
    const fx = clamp((x - BX0) / CELL, 0, GW - 1.001), fz = clamp((z - BZ0) / CELL, 0, GH - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = this.H;
    const a = H[j * GW + i], b = H[j * GW + i + 1], c = H[(j + 1) * GW + i], d = H[(j + 1) * GW + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // the height something standing at (x, z) rests on (terrain, sidewalks, decks, the bridge)
  groundAt(x, z, fromY = 1e9) {
    let y = this.hAt(x, z);
    const cell = this.cellList(x, z);
    if (cell) for (const s of cell) {
      if (s.type === 'slab' && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y <= fromY + 0.6) y = Math.max(y, s.y);
    }
    const b = this.bridge;
    if (b && x > 1080 && x < 1530 && Math.abs(z - (310 + (x - 1100) * 0.07)) < 30) {
      const s = this.onEdge(b, x, z);
      if (s && s.d < b.width / 2 + 0.5 && s.y <= fromY + 1.5) y = Math.max(y, s.y);
    }
    return y;
  }
  isWater(x, z) { return this.groundAt(x, z) < SEA - 0.3; }
  onEdge(e, x, z) {
    let best = null;
    for (let k = 0; k < e.pts.length - 1; k++) {
      const [ax, az, ay] = e.pts[k], [bx, bz, by] = e.pts[k + 1], s = segDist(x, z, ax, az, bx, bz);
      if (!best || s.d < best.d) best = { d: s.d, y: lerp(ay, by, s.t), k, t: s.t };
    }
    return best;
  }

  /* -------------------------------------------------- spatial hash */
  key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  cellList(x, z) { return this.hash.get(this.key(Math.floor(x / this.HC), Math.floor(z / this.HC))); }
  addCollider(c) {
    this.colliders.push(c);
    const x0 = c.type === 'circle' ? c.x - c.r : c.x0, x1 = c.type === 'circle' ? c.x + c.r : c.x1;
    const z0 = c.type === 'circle' ? c.z - c.r : c.z0, z1 = c.type === 'circle' ? c.z + c.r : c.z1;
    for (let ix = Math.floor(x0 / this.HC); ix <= Math.floor(x1 / this.HC); ix++)
      for (let iz = Math.floor(z0 / this.HC); iz <= Math.floor(z1 / this.HC); iz++) {
        const k = this.key(ix, iz); let l = this.hash.get(k); if (!l) this.hash.set(k, l = []); l.push(c);
      }
  }
  /* push a circle at (x, z) of radius r, standing at height y, out of every solid; returns {x, z, hit, nx, nz} */
  collide(x, z, r, y = 0) {
    let hit = false, nx = 0, nz = 0;
    for (let pass = 0; pass < 2; pass++) {
      const seen = new Set();
      for (let ix = Math.floor((x - r) / this.HC); ix <= Math.floor((x + r) / this.HC); ix++)
        for (let iz = Math.floor((z - r) / this.HC); iz <= Math.floor((z + r) / this.HC); iz++) {
          const l = this.hash.get(this.key(ix, iz)); if (!l) continue;
          for (const c of l) {
            if (seen.has(c) || c.type === 'slab') continue; seen.add(c);
            if (y > (c.top || 1e9) - 0.3 || y + 1.6 < (c.bottom || -1e9)) continue;
            if (c.type === 'box') {
              const px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
              if (d < r) {
                if (d > 1e-6) { x = px + dx / d * r; z = pz + dz / d * r; nx = dx / d; nz = dz / d; }
                else {   // centre inside: push out the nearest side
                  const o = [x - c.x0, c.x1 - x, z - c.z0, c.z1 - z], m = Math.min(...o), k = o.indexOf(m);
                  if (k === 0) { x = c.x0 - r; nx = -1; nz = 0; } else if (k === 1) { x = c.x1 + r; nx = 1; nz = 0; } else if (k === 2) { z = c.z0 - r; nx = 0; nz = -1; } else { z = c.z1 + r; nx = 0; nz = 1; }
                }
                hit = true;
              }
            } else if (c.type === 'circle') {
              const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
              if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
            }
          }
        }
    }
    return { x, z, hit, nx, nz };
  }
  // does the segment from a to b (at height y) pass through a building? (line of sight, bullets)
  blocked(ax, az, bx, bz, y) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 6);
    for (let i = 1; i < n; i++) {
      const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), l = this.cellList(x, z);
      if (l) for (const c of l) if (c.type === 'box' && c.tall && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y < c.top) return true;
    }
    return false;
  }

  /* ----------------------------------------------------- blocks and buildings */
  buildBlocks() {
    const R = this.rand, T = this.tex;
    this.bld = {};               // facade kind -> geometry builder
    this.roofs = new GeoBuilder(); this.tiles = new GeoBuilder(); this.slabs = new GeoBuilder(); this.parks = new GeoBuilder();
    const parks = new Set(['5,5', '2,8', '13,6', '8,1', '15,4', '1,3']), yards = new Set(['3,1']);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) {
      if (!(gridHas(i, j) && gridHas(i + 1, j) && gridHas(i, j + 1) && gridHas(i + 1, j + 1))) continue;
      const x0 = GX[i] + 6, x1 = GX[i + 1] - 6, z0 = GZ[j] + 6, z1 = GZ[j + 1] - 6;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dist = districtAt(cx, cz);
      const block = { x0, x1, z0, z1, district: dist, park: parks.has(i + ',' + j), i, j };
      this.blocks.push(block);
      this.slab(x0, x1, z0, z1, 0.16, block.park ? 'park' : 'walk');
      this.sidewalks.push({ x0: x0 + 1.8, x1: x1 - 1.8, z0: z0 + 1.8, z1: z1 - 1.8 });
      if (block.park) { this.park(block); continue; }
      if (yards.has(i + ',' + j)) { block.yard = true; this.places.lot = { x: cx, z: cz, name: 'Tiburones yard, Fábricas' }; continue; }
      const ix0 = x0 + 4.5, ix1 = x1 - 4.5, iz0 = z0 + 4.5, iz1 = z1 - 4.5;
      if (dist === 'downtown') {
        const n = R() < 0.5 ? 1 : 2;
        if (n === 1) this.tower(ix0 + 6, ix1 - 6, iz0 + 6, iz1 - 6, R.range(90, 175), R() < 0.6 ? 'glass' : 'office');
        else {
          const split = R.range(0.42, 0.58), xs = lerp(ix0, ix1, split);
          this.tower(ix0 + 3, xs - 4, iz0 + 4, iz1 - 4, R.range(55, 130), R() < 0.5 ? 'glass' : 'office');
          this.tower(xs + 4, ix1 - 3, iz0 + 4, iz1 - 4, R.range(40, 110), R() < 0.5 ? 'glass' : 'office');
        }
      } else if (dist === 'oldtown') this.terraces(ix0, ix1, iz0, iz1);
      else if (dist === 'industrial') {
        this.box(ix0 + 2, ix1 - 2, iz0 + 4, lerp(iz0, iz1, 0.55), 0.16, R.range(9, 14), 'warehouse', [0.75 + R() * 0.25, 0.78 + R() * 0.2, 0.8]);
        this.box(lerp(ix0, ix1, 0.4), ix1 - 4, lerp(iz0, iz1, 0.65), iz1 - 4, 0.16, R.range(7, 10), 'warehouse', [0.9, 0.82, 0.7]);
      } else if (dist === 'eastside' || dist === 'beach') {
        if (cx > 700) this.box(ix0 + 4, ix1 - 4, lerp(iz0, iz1, 0.3), lerp(iz0, iz1, 0.7), 0.16, R.range(24, 52), 'hotel', pastel(R));
        else this.lots(ix0, ix1, iz0, iz1, 2, [10, 30], ['stucco', 'hotel', 'office']);
      } else this.lots(ix0, ix1, iz0, iz1, 2, [12, 48], ['office', 'stucco', 'office', 'glass']);
    }
  }
  slab(x0, x1, z0, z1, y, kind) {
    const g = kind === 'park' ? this.parks : this.slabs;
    g.box(x0, x1, -0.4, y, z0, z1, kind === 'park' ? 1 / 12 : 1 / 4, [1, 1, 1]);
    const s = { type: 'slab', x0, x1, z0, z1, y };
    this.addCollider(s);
  }
  // a building: a box with a facade texture tiled by real metres, a flat roof, a collider
  box(x0, x1, z0, z1, y0, h, kind, tint = [1, 1, 1]) {
    const b = this.bld[kind] || (this.bld[kind] = new GeoBuilder());
    const [tw, th] = TILE[kind];
    b.walls(x0, x1, z0, z1, y0, y0 + h, tw, th, tint);
    this.roofs.quadUp(x0, x1, z0, z1, y0 + h, 1 / 8);
    this.addCollider({ type: 'box', x0, x1, z0, z1, top: y0 + h, tall: h > 3 });
    // rooftop clutter: a plant room and an AC unit or two, so the skyline is not all flat lids
    if (h > 10 && (x1 - x0) > 14 && (z1 - z0) > 14) {
      const R = this.rand, w = R.range(4, 8), d = R.range(4, 8), cx = R.range(x0 + w, x1 - w), cz = R.range(z0 + d, z1 - d);
      this.roofs.box(cx - w / 2, cx + w / 2, y0 + h, y0 + h + R.range(2, 4), cz - d / 2, cz + d / 2, 1 / 4, [0.8, 0.8, 0.8]);
    }
  }
  tower(x0, x1, z0, z1, h, kind) {
    const R = this.rand;
    this.box(x0 - 3, x1 + 3, z0 - 3, z1 + 3, 0.16, 8, 'office', [0.85, 0.82, 0.78]);             // a podium
    const tiers = h > 110 ? 3 : 2;
    let ax0 = x0, ax1 = x1, az0 = z0, az1 = z1, y = 8.16, left = h - 8;
    for (let t = 0; t < tiers; t++) {
      const seg = t === tiers - 1 ? left : left * R.range(0.45, 0.6);
      this.box(ax0, ax1, az0, az1, y, seg, kind, kind === 'glass' ? [0.85 + R() * 0.15, 0.95, 1] : [1, 0.96, 0.9]);
      y += seg; left -= seg;
      const sx = (ax1 - ax0) * R.range(0.08, 0.16), sz = (az1 - az0) * R.range(0.08, 0.16);
      ax0 += sx; ax1 -= sx; az0 += sz; az1 -= sz;
    }
    if (h > 120) this.roofs.box((ax0 + ax1) / 2 - 0.4, (ax0 + ax1) / 2 + 0.4, y, y + 18, (az0 + az1) / 2 - 0.4, (az0 + az1) / 2 + 0.4, 1, [0.7, 0.7, 0.72]);   // antenna
  }
  lots(x0, x1, z0, z1, n, [hmin, hmax], kinds) {
    const R = this.rand;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (R() < 0.12) continue;                                     // a parking lot
      const lx0 = lerp(x0, x1, a / n) + 2, lx1 = lerp(x0, x1, (a + 1) / n) - 2, lz0 = lerp(z0, z1, b / n) + 2, lz1 = lerp(z0, z1, (b + 1) / n) - 2;
      const w = (lx1 - lx0) * R.range(0.7, 1), d = (lz1 - lz0) * R.range(0.7, 1);
      const bx0 = a === 0 ? lx0 : lx1 - w, bz0 = b === 0 ? lz0 : lz1 - d;      // pushed to the street edge
      const kind = R.pick(kinds);
      this.box(bx0, bx0 + w, bz0, bz0 + d, 0.16, R.range(hmin, hmax), kind, kind === 'stucco' ? pastel(R) : [1, 0.97, 0.93]);
    }
  }
  // Old Town: a ring of narrow painted houses round the block edge, terracotta roofs, a courtyard inside
  terraces(x0, x1, z0, z1) {
    const R = this.rand, depth = 13;
    const run = (ax, az, bx, bz, nx, nz) => {
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      let t = 0;
      while (t < len - 6) {
        const w = Math.min(len - t, R.range(8, 15)), h = R.range(7, 15);
        const p0x = ax + dx * t, p0z = az + dz * t, p1x = ax + dx * (t + w), p1z = az + dz * (t + w);
        const qx0 = Math.min(p0x, p1x, p0x - nx * depth), qx1 = Math.max(p0x, p1x, p0x - nx * depth);
        const qz0 = Math.min(p0z, p1z, p0z - nz * depth), qz1 = Math.max(p0z, p1z, p0z - nz * depth);
        this.box(qx0, qx1, qz0, qz1, 0.16, h, 'stucco', pastel(R));
        this.pitched(qx0, qx1, qz0, qz1, 0.16 + h, Math.abs(dx) > 0.5 ? 'x' : 'z');
        t += w;
      }
    };
    run(x0, z0, x1, z0, 0, -1); run(x0, z1, x1, z1, 0, 1);
    run(x0, z0 + depth, x0, z1 - depth, -1, 0); run(x1, z0 + depth, x1, z1 - depth, 1, 0);
  }
  pitched(x0, x1, z0, z1, y, along) {
    const h = Math.min(x1 - x0, z1 - z0) * 0.32;
    this.tiles.gable(x0 - 0.4, x1 + 0.4, z0 - 0.4, z1 + 0.4, y, h, along);
  }
  park(b) {
    const R = this.rand, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    this.parkTrees = this.parkTrees || [];
    for (let k = 0; k < 26; k++) {
      const x = R.range(b.x0 + 6, b.x1 - 6), z = R.range(b.z0 + 6, b.z1 - 6);
      if (Math.hypot(x - cx, z - cz) < 14) continue;
      this.parkTrees.push([x, z, R.range(0.8, 1.3)]);
      this.addCollider({ type: 'circle', x, z, r: 0.45, top: 8 });
    }
    // a fountain in the middle (the forged model is placed by placeLandmarks)
    this.addCollider({ type: 'circle', x: cx, z: cz, r: 6.9, top: 1.0 });
    this.fountains = this.fountains || []; this.fountains.push([cx, cz]);
  }

  /* --------------------------------------- the docks, the hills, the airfield, Isla Chica */
  buildSpecial() {
    const R = this.rand;
    // the docks: an apron, warehouses, container yards, cranes, piers into the basin
    this.slab(-800, 210, 668, 772, 0.25, 'walk');
    for (let x = -780; x < 180; x += R.range(70, 110)) {
      if (R() < 0.45) { const w = R.range(40, 60); this.box(x, x + w, 680, 718, 0.25, R.range(10, 14), 'warehouse', [0.7 + R() * 0.3, 0.75, 0.8]); if (!this.places.warehouse) this.places.warehouse = { x: x + w / 2, z: 727, name: 'Warehouse 9' }; }
      else { this.containerYard = this.containerYard || []; this.containerYard.push([x + 4, x + 54, 682, 716]); }
    }
    this.cranes = [];
    for (const x of [-640, -400, -160, 60]) this.cranes.push([x, 760]);
    for (const [px, w] of [[-600, 24], [-260, 24], [40, 28]]) {
      this.slab(px - w / 2, px + w / 2, 772, 880, 0.25, 'walk');
      this.decks.push([px - w / 2, px + w / 2, 772, 880]);
    }
    this.places.docks = { x: -330, z: 700, name: 'The Docks' };
    if (!this.places.warehouse) this.places.warehouse = { x: -560, z: 727, name: 'Warehouse 9' };
    this.places.pier = { x: -260, z: 860, name: 'Pier 2' };
    // villas along the hill road
    for (const e of this.edges) if (e.kind === 'hill') for (let k = 3; k < e.pts.length - 3; k += 7) {
      if (R() < 0.45) continue;
      const [ax, az, ay] = e.pts[k], [bx, bz] = e.pts[k + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      const side = R() < 0.5 ? 1 : -1, ox = -dz / l * side * 22, oz = dx / l * side * 22;
      const x = ax + ox, z = az + oz, y = this.hAt(x, z);
      if (Math.abs(y - ay) > 6 || this.nearRoad(x, z, 14)) continue;
      const w = R.range(12, 18), d = R.range(10, 14);
      this.box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y - 1.5, R.range(6, 9), 'stucco', [1, 0.97, 0.92]);
      this.pitched(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y - 1.5 + 7.5, 'x');
    }
    // the observatory on the summit
    const sy = this.hAt(470, -560);
    this.observatory = [470, sy, -560];                                                            // the annex faces east, toward the spur road
    this.addCollider({ type: 'circle', x: 470, z: -560, r: 8.3, top: sy + 16 });
    this.addCollider({ type: 'box', x0: 475.8, x1: 482.4, z0: -565, z1: -555, top: sy + 5 });
    this.addCollider({ type: 'circle', x: 449, z: -560, r: 0.8, top: sy + 55 });                  // the mast
    this.places.observatory = { x: 490, z: -562, name: 'Alto Observatory' };
    // the airfield: runway, apron, hangars, tower
    this.runway = [-1125, -1075, -400, 400];
    for (let k = 0; k < 3; k++) this.box(-1040, -985, -260 + k * 90, -195 + k * 90, 0.0, 14, 'warehouse', [0.85, 0.88, 0.9]);
    this.box(-1000, -988, 120, 132, 0, 26, 'glass', [1, 1, 1]);
    this.places.airfield = { x: -1020, z: 40, name: 'Mareva Airfield' };
    // Isla Chica: a resort, a beach bar, the lighthouse on the far point
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4, x = CHICA.cx + Math.cos(a) * 70, z = CHICA.cz + Math.sin(a) * 60; this.box(x - 18, x + 18, z - 9, z + 9, this.hAt(x, z), R.range(14, 26), 'hotel', [1, 0.95, 0.9]); }
    this.lighthouse = [CHICA.cx + 262, CHICA.cz + 6];
    this.addCollider({ type: 'circle', x: this.lighthouse[0], z: this.lighthouse[1], r: 4.5, top: 40 });
    this.places.lighthouse = { x: CHICA.cx + 245, z: CHICA.cz + 6, name: 'Faro Chica' };
    // named places in town, each on the sidewalk outside its building: block (i, j), side n/e/s/w, t along it
    const curb = (i, j, side, t, name) => {
      const x0 = GX[i] + 7.8, x1 = GX[i + 1] - 7.8, z0 = GZ[j] + 7.8, z1 = GZ[j + 1] - 7.8;
      const p = side === 'n' ? [lerp(x0, x1, t), z0] : side === 's' ? [lerp(x0, x1, t), z1] : side === 'w' ? [x0, lerp(z0, z1, t)] : [x1, lerp(z0, z1, t)];
      return { x: p[0], z: p[1], name };
    };
    this.places.garage = curb(1, 8, 's', 0.35, "Dez's garage");
    this.places.cantina = curb(2, 7, 'e', 0.5, 'Cantina Vargas');
    this.places.solApt = curb(1, 6, 'n', 0.6, "Sol's apartment");
    this.places.teoBoat = { x: 40, z: 868, name: "Teo's boat, Pier 3" };
    this.places.bank = curb(6, 4, 'n', 0.5, 'Banco Mareva');
    this.places.bankBack = curb(6, 4, 's', 0.5, 'Banco Mareva, back door');
    this.places.casino = { x: 985, z: 205, name: 'Casino del Mar' };
    this.places.hospital = curb(4, 2, 's', 0.5, 'San Rafael Hospital');
    this.places.police = curb(9, 4, 'w', 0.5, 'Police HQ');
    this.places.beach = { x: 1060, z: 250, name: 'Playa Larga' };
  }
  nearRoad(x, z, r) {
    for (const e of this.edges) { const s = this.onEdge(e, x, z); if (s && s.d < r + e.width / 2) return true; }
    return false;
  }

  /* ----------------------------------------------------------- road meshes */
  buildRoadMeshes() {
    const T = this.tex, byKind = {};
    for (const e of this.edges) {
      const g = byKind[e.kind] || (byKind[e.kind] = new GeoBuilder());
      const trimA = e.a.edges.length > 2 ? e.width / 2 + 0.5 : 0, trimB = e.b.edges.length > 2 ? e.width / 2 + 0.5 : 0;
      g.ribbon(e.pts, e.width, trimA, trimB, 0.06);
      if (e.kind === 'bridge') this.bridgeParts(e);
    }
    for (const [kind, g] of Object.entries(byKind)) {
      const m = new THREE.Mesh(g.geometry(), new THREE.MeshStandardMaterial({ map: T.road[kind], roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.receiveShadow = true; this.group.add(m); this.roadMats = this.roadMats || []; this.roadMats.push(m.material);
    }
    // intersections: plain asphalt squares where three or more roads meet
    const ix = new GeoBuilder();
    for (const n of this.nodes) if (n.edges.length > 2) { const w = Math.max(...n.edges.map((e) => e.width)) / 2 + 0.6; ix.quadUp(n.x - w, n.x + w, n.z - w, n.z + w, n.y + 0.07, 1 / 8); }
    const im = new THREE.Mesh(ix.geometry(), new THREE.MeshStandardMaterial({ map: T.asphalt, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    im.receiveShadow = true; this.group.add(im); this.roadMats.push(im.material);
    // the runway
    const rw = new GeoBuilder(), [x0, x1, z0, z1] = this.runway;
    rw.quadUp(x0, x1, z0, z1, 0.05, 1 / 10);
    const rm = new THREE.Mesh(rw.geometry(), new THREE.MeshStandardMaterial({ map: T.road.highway, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    rm.receiveShadow = true; this.group.add(rm);
    // facades, roofs, slabs
    for (const [kind, g] of Object.entries(this.bld)) {
      const f = T.facade[kind];
      const mat = new THREE.MeshStandardMaterial({ map: f.map, vertexColors: true, roughness: kind === 'glass' ? 0.25 : 0.85, metalness: kind === 'glass' ? 0.5 : 0.02,
        emissive: new THREE.Color('#ffcf8a'), emissiveMap: f.night, emissiveIntensity: 0 });
      this.nightMats.push(mat);
      const m = new THREE.Mesh(g.geometry(), mat); m.castShadow = true; m.receiveShadow = true; this.group.add(m);
    }
    const add = (g, mat, cast) => { const m = new THREE.Mesh(g.geometry(), mat); m.castShadow = !!cast; m.receiveShadow = true; this.group.add(m); return m; };
    add(this.roofs, new THREE.MeshStandardMaterial({ map: T.roof, vertexColors: true, roughness: 0.95 }), true);
    add(this.tiles, new THREE.MeshStandardMaterial({ map: T.terracotta, roughness: 0.8 }), true);
    add(this.slabs, new THREE.MeshStandardMaterial({ map: T.sidewalk, vertexColors: true, roughness: 0.9 }), false);
    add(this.parks, new THREE.MeshStandardMaterial({ map: T.grass, roughness: 1 }), false);
  }
  bridgeParts(e) {
    const g = new GeoBuilder();
    for (let k = 0; k < e.pts.length - 1; k++) {
      const [ax, az, ay] = e.pts[k], [bx, bz, by] = e.pts[k + 1];
      if (ay < 1 && by < 1) continue;
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, w = e.width / 2;
      for (const s of [-1, 1]) {                         // railings
        g.wall(ax + nx * w * s, az + nz * w * s, bx + nx * w * s, bz + nz * w * s, ay + 0.06, by + 0.06, 1.1, [0.9, 0.9, 0.92]);
        this.addCollider({ type: 'circle', x: (ax + bx) / 2 + nx * (w + 0.4) * s, z: (az + bz) / 2 + nz * (w + 0.4) * s, r: 0.6, top: Math.max(ay, by) + 1.2, bottom: Math.min(ay, by) - 0.5 });
      }
      g.box(Math.min(ax, bx) - 1, Math.max(ax, bx) + 1, ay - 1.4, ay - 0.02, Math.min(az, bz) - w, Math.max(az, bz) + w, 1 / 4, [0.75, 0.78, 0.82]);   // deck slab
      if (k % 4 === 0 && ay > 3) g.box(ax - 2, ax + 2, SEA - 8, ay - 1.4, az - 3, az + 3, 1 / 4, [0.65, 0.7, 0.76]);       // piers into the sea
    }
    const m = new THREE.Mesh(g.geometry(), new THREE.MeshStandardMaterial({ map: this.tex.concrete, vertexColors: true, roughness: 0.85 }));
    m.castShadow = true; m.receiveShadow = true; this.group.add(m);
  }

  /* ----------------------------------------------------------------- water */
  buildWater() {
    const geo = new THREE.PlaneGeometry(9000, 9000, 1, 1); geo.rotateX(-Math.PI / 2);
    this.waterUniforms = { uTime: { value: 0 }, uSky: { value: new THREE.Color('#8fc3e0') }, uDeep: { value: new THREE.Color('#0d4a5e') }, uShallow: { value: new THREE.Color('#2f8f94') },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color('#bcd') }, uFogNear: { value: 300 }, uFogFar: { value: 1800 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uSky, uDeep, uShallow, uSun, uSunCol, uFog; uniform float uFogNear, uFogFar; varying vec3 vW;
        float h(vec2 p){ return sin(p.x*0.11+uTime*0.9)*0.5 + sin(p.y*0.13-uTime*1.1)*0.5 + sin((p.x+p.y)*0.37+uTime*1.7)*0.25 + sin((p.x-p.y)*0.83-uTime*2.3)*0.12; }
        void main(){
          vec2 p = vW.xz; float e = 0.6;
          vec3 n = normalize(vec3(h(p-vec2(e,0.))-h(p+vec2(e,0.)), 2.2, h(p-vec2(0.,e))-h(p+vec2(0.,e))));
          vec3 v = normalize(cameraPosition - vW);
          float fr = pow(1. - max(dot(n, v), 0.), 3.);
          vec3 col = mix(mix(uDeep, uShallow, 0.35), uSky, 0.15 + fr * 0.75);
          vec3 r = reflect(-v, n); float sp = pow(max(dot(r, normalize(uSun)), 0.), 180.) * 2.5;
          col += uSunCol * sp;
          float d = length(cameraPosition - vW), f = smoothstep(uFogNear, uFogFar, d);
          gl_FragColor = vec4(mix(col, uFog, f), 0.93);
          #include <colorspace_fragment>
        }`
    });
    const w = new THREE.Mesh(geo, mat); w.position.y = SEA; w.renderOrder = 1; this.group.add(w); this.water = w;
  }

  /* ------------------------------------------- props: lamps, palms, trees, containers, cranes, landmarks */
  buildProps() {
    const R = this.rand, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    // street lamps along the city streets, both sides
    const lampSpots = [];
    for (const e of this.edges) {
      if (e.kind !== 'street' && e.kind !== 'highway' && e.kind !== 'bridge') continue;
      const spacing = e.kind === 'bridge' ? 30 : 38;
      for (let d = 12; d < e.len - 12; d += spacing) {
        const p = pointAt(e, d), side = (Math.floor(d / spacing) % 2) ? 1 : -1, off = e.width / 2 + (e.kind === 'street' ? 1.2 : 1.6);
        lampSpots.push([p.x + p.nx * off * side, p.y, p.z + p.nz * off * side, Math.atan2(-p.nx * side, -p.nz * side)]);
      }
    }
    const pole = new THREE.CylinderGeometry(0.09, 0.13, 7, 6); pole.translate(0, 3.5, 0);
    const arm = new THREE.BoxGeometry(0.1, 0.1, 1.6); arm.translate(0, 6.9, 0.75);
    const head = new THREE.BoxGeometry(0.35, 0.14, 0.7); head.translate(0, 6.82, 1.45);
    const poleGeo = mergeGeos([pole, arm]);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#3d4247', roughness: 0.6, metalness: 0.4 }), lampSpots.length);
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: new THREE.Color('#ffd28a'), emissiveIntensity: 0 });
    const heads = new THREE.InstancedMesh(head, this.lampMat, lampSpots.length);
    lampSpots.forEach(([x, y, z, a], k) => {
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a); M.compose(P.set(x, Math.max(y, this.groundAt(x, z)), z), Q, S);
      poles.setMatrixAt(k, M); heads.setMatrixAt(k, M);
      this.addCollider({ type: 'circle', x, z, r: 0.18, top: 7 });
    });
    poles.castShadow = true;
    this.group.add(poles, heads);
    this.lampSpots = lampSpots;
    // palms: the boulevard, the beach, Isla Chica, Old Town plazas
    const palms = [];
    for (let z = -120; z < 640; z += 16) { palms.push([957, z]); palms.push([983, z + 8]); }
    for (let k = 0; k < 140; k++) { const x = R.range(1000, 1180), z = R.range(-150, 700); if (landDist(x, z) > 30) palms.push([x, z]); }
    for (let k = 0; k < 90; k++) { const a = R() * Math.PI * 2, r = R.range(60, 250), x = CHICA.cx + Math.cos(a) * r, z = CHICA.cz + Math.sin(a) * r; if (landDist(x, z) > 15 && !this.nearRoad(x, z, 4)) palms.push([x, z]); }
    for (const e of this.edges) if (e.kind === 'highway' && R() < 0.5) for (let d = 20; d < e.len; d += 45) { const p = pointAt(e, d), o = e.width / 2 + 6; palms.push([p.x + p.nx * o, p.z + p.nz * o]); }
    this.palms = palms.filter(([x, z]) => landDist(x, z) > 4);
    const trunk = new THREE.CylinderGeometry(0.16, 0.26, 9, 7, 4); trunk.translate(0, 4.5, 0);
    { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.pow(y / 9, 2) * 0.9); } trunk.computeVertexNormals(); }
    const fronds = [];
    for (let k = 0; k < 9; k++) {
      const f = new THREE.PlaneGeometry(0.9, 4.2, 1, 4); f.translate(0, 2.1, 0);
      const p = f.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -Math.pow(y / 4.2, 2) * 1.6); }
      f.rotateX(-1.05); f.rotateY(k / 9 * Math.PI * 2); f.translate(0.9, 8.9, 0); fronds.push(f);
    }
    const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#8a7358', roughness: 1 }), this.palms.length);
    const leaves = new THREE.InstancedMesh(mergeGeos(fronds), new THREE.MeshStandardMaterial({ color: '#4f7a36', roughness: 0.9, side: THREE.DoubleSide }), this.palms.length);
    this.palms.forEach(([x, z], k) => {
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28); S.setScalar(R.range(0.8, 1.25));
      M.compose(P.set(x, this.groundAt(x, z), z), Q, S); trunks.setMatrixAt(k, M); leaves.setMatrixAt(k, M);
      this.addCollider({ type: 'circle', x, z, r: 0.3, top: 9 });
    });
    S.setScalar(1);
    trunks.castShadow = leaves.castShadow = true;
    this.group.add(trunks, leaves);
    // round trees in the parks and on the hills
    const trees = (this.parkTrees || []).slice();
    for (let k = 0; k < 500; k++) {
      const x = R.range(150, 950), z = R.range(-900, -200);
      if (landDist(x, z) > 20 && !this.nearRoad(x, z, 6) && this.hAt(x, z) > 3) trees.push([x, z, R.range(0.8, 1.4)]);
    }
    for (let k = 0; k < 260; k++) {
      const x = R.range(-1100, 300), z = R.range(-950, -520);
      if (landDist(x, z) > 25 && !this.nearRoad(x, z, 6) && flatMask(x, z, 10) < 0.5) trees.push([x, z, R.range(0.8, 1.3)]);
    }
    const tTrunk = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6); tTrunk.translate(0, 1.6, 0);
    const crown = new THREE.IcosahedronGeometry(2.6, 1); crown.scale(1, 0.85, 1); crown.translate(0, 4.6, 0);
    const tt = new THREE.InstancedMesh(tTrunk, new THREE.MeshStandardMaterial({ color: '#6b5440' }), trees.length);
    const tc = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: '#557a3c', roughness: 0.95, flatShading: true }), trees.length);
    trees.forEach(([x, z, s], k) => {
      S.setScalar(s); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28); M.compose(P.set(x, this.groundAt(x, z), z), Q, S);
      tt.setMatrixAt(k, M); tc.setMatrixAt(k, M); tc.setColorAt(k, new THREE.Color().setHSL(0.24 + R() * 0.06, 0.4, 0.3 + R() * 0.1));
      if (!(this.parkTrees || []).includes(trees[k])) this.addCollider({ type: 'circle', x, z, r: 0.5, top: 6 });
    });
    S.setScalar(1);
    tt.castShadow = tc.castShadow = true; this.group.add(tt, tc);
    // containers, stacked in the dock yards
    const conts = [];
    for (const [x0, x1, z0, z1] of this.containerYard || []) for (let x = x0; x < x1 - 6; x += 6.6) for (let z = z0; z < z1 - 2.4; z += 2.8) {
      const stack = R.int(0, 3);
      for (let s = 0; s < stack; s++) conts.push([x + 3.1, 0.25 + 1.3 + s * 2.6, z + 1.2]);
      if (stack) this.addCollider({ type: 'box', x0: x, x1: x + 6.1, z0: z, z1: z + 2.45, top: 0.25 + stack * 2.6, tall: true });
    }
    const cg = new THREE.BoxGeometry(6.1, 2.6, 2.45);
    const cm = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ map: this.tex.concrete, roughness: 0.7, metalness: 0.3 }), Math.max(1, conts.length));
    const CC = ['#9a3b2a', '#2b5d8a', '#c08a2a', '#3d7a4a', '#7a7d82', '#a84a6a', '#e0e0d8'];
    conts.forEach(([x, y, z], k) => { M.compose(P.set(x, y, z), Q.identity(), S); cm.setMatrixAt(k, M); cm.setColorAt(k, new THREE.Color(R.pick(CC))); });
    cm.castShadow = true; cm.receiveShadow = true; this.group.add(cm);
    // gantry cranes on the quay
    // the cranes, the observatory, the lighthouse and the fountains are forged models (placeLandmarks);
    // here only what they need from the world: colliders, and the lighthouse's glow at night
    for (const [x, z] of this.cranes) for (const [ox, oz] of [[-8, -6], [8, -6], [-8, 6], [8, 6]]) this.addCollider({ type: 'circle', x: x + ox, z: z + oz, r: 1.0, top: 32 });
    const [lx, lz] = this.lighthouse, ly = this.hAt(lx, lz);
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 2.6, 12), new THREE.MeshStandardMaterial({ color: '#fff4c8', emissive: new THREE.Color('#ffe08a'), emissiveIntensity: 0, transparent: true, opacity: 0.55 }));
    this.beacon.position.set(lx, ly + 32, lz); this.group.add(this.beacon);
    // beach umbrellas
    const ub = [];
    for (let k = 0; k < 70; k++) { const x = R.range(1030, 1170), z = R.range(-100, 680); if (landDist(x, z) > 12 && this.hAt(x, z) < 1.5) ub.push([x, z]); }
    const ug = new THREE.ConeGeometry(1.9, 0.8, 8, 1, true); ug.translate(0, 2.4, 0);
    const um = new THREE.InstancedMesh(ug, new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide }), ub.length);
    ub.forEach(([x, z], k) => { M.compose(P.set(x, this.groundAt(x, z), z), Q.identity(), S); um.setMatrixAt(k, M); um.setColorAt(k, new THREE.Color(R.pick(['#e05a3a', '#2a8fb8', '#f0c23a', '#ffffff', '#3aa86a']))); });
    this.group.add(um);
  }

  /* -------------------------------------------- the map picture (minimap and full map) */
  buildMapImage() {
    const S = 0.5, w = Math.ceil((BX1 - BX0) * S), h = Math.ceil((BZ1 - BZ0) * S);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const x = BX0 + px / S, z = BZ0 + py / S, y = this.hAt(x, z), k = (py * w + px) * 4;
      let r, gg, b;
      if (y < SEA) { const t = clamp((y - SEA + 14) / 14, 0, 1); r = 22 + 30 * t; gg = 70 + 50 * t; b = 96 + 40 * t; }
      else if (y < 1.2 && landDist(x, z) < 70) { r = 214; gg = 197; b = 150; }
      else { const t = clamp(y / 110, 0, 1); r = 104 + 60 * t; gg = 128 + 30 * t; b = 82 + 40 * t; }
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const X = (x) => (x - BX0) * S, Z = (z) => (z - BZ0) * S;
    g.fillStyle = '#b9b4a8';
    for (const b of this.blocks) g.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * S, (b.z1 - b.z0) * S);
    g.fillStyle = '#7fa65a';
    for (const b of this.blocks) if (b.park) g.fillRect(X(b.x0) + 2, Z(b.z0) + 2, (b.x1 - b.x0) * S - 4, (b.z1 - b.z0) * S - 4);
    g.fillStyle = '#8d877c';
    for (const c2 of this.colliders) if (c2.type === 'box' && c2.tall) g.fillRect(X(c2.x0), Z(c2.z0), (c2.x1 - c2.x0) * S, (c2.z1 - c2.z0) * S);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const pass of [0, 1]) for (const e of this.edges) {
      g.strokeStyle = pass ? (e.kind === 'highway' || e.kind === 'bridge' ? '#f2d27a' : '#fafafa') : '#545454';
      g.lineWidth = (e.width + (pass ? 0 : 4)) * S;
      g.beginPath(); e.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])))); g.stroke();
    }
    const [rx0, rx1, rz0, rz1] = this.runway; g.fillStyle = '#5a5a5a'; g.fillRect(X(rx0), Z(rz0), (rx1 - rx0) * S, (rz1 - rz0) * S);
    this.mapCanvas = c; this.mapScale = S; this.mapOrigin = [BX0, BZ0];
  }

  // the forged landmarks: gantry cranes on the quay, the observatory, the lighthouse, the park fountains
  placeLandmarks(assets) {
    const add = (name, x, y, z, ry = 0) => { const m = assets.prop(name); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; this.group.add(m); return m; };
    for (const [x, z] of this.cranes) add('crane', x, 0.25, z);
    const [ox, oy, oz] = this.observatory; add('observatory', ox, oy - 0.3, oz, Math.PI / 2);
    const [lx, lz] = this.lighthouse; add('lighthouse', lx, this.hAt(lx, lz) - 0.4, lz);
    const fm = assets.tpl.fountain.mesh, fountains = this.fountains || [];
    const inst = new THREE.InstancedMesh(fm.geometry, fm.material, Math.max(1, fountains.length));
    const M = new THREE.Matrix4();
    fountains.forEach(([x, z], k) => { M.makeTranslation(x, 0.16, z); inst.setMatrixAt(k, M); });
    inst.castShadow = inst.receiveShadow = true; this.group.add(inst);
  }

  // day/night: lit windows, street lamps, the lighthouse
  setNight(k, t) {
    for (const m of this.nightMats) m.emissiveIntensity = k * 1.1;
    this.lampMat.emissiveIntensity = k * 2.2;
    this.beacon.emissiveIntensity = k * 3;
    this.waterUniforms.uTime.value = t;
  }

  /* ------------------------------------- queries used by AI */
  nearestEdge(x, z) {
    let best = null;
    for (const e of this.edges) {
      if (Math.abs(e.pts[0][0] - x) > 900 && Math.abs(e.pts[e.pts.length - 1][0] - x) > 900) continue;
      const s = this.onEdge(e, x, z);
      if (s && (!best || s.d < best.s.d)) best = { e, s };
    }
    return best;
  }
  // somewhere a parked car can stand near (x, z): the spot itself if it is clear of buildings, else
  // the kerbside lane of the nearest road, facing along it
  parkingSpot(x, z, h = 0) {
    const f = [Math.sin(h), Math.cos(h)], clear = (px, pz, ph) => {
      const fx = Math.sin(ph), fz = Math.cos(ph);
      return [-1.6, 0, 1.6].every((k) => !this.collide(px + fx * k, pz + fz * k, 1.05, 0.2).hit) && this.groundAt(px, pz) > -0.5;
    };
    void f;
    if (clear(x, z, h)) return { x, z, h };
    const n = this.nearestEdge(x, z);
    if (!n) return { x, z, h };
    const e = n.e, k = n.s.k, [ax, az] = e.pts[k], [bx, bz] = e.pts[Math.min(k + 1, e.pts.length - 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l;
    const px = ax + (bx - ax) * n.s.t, pz = az + (bz - az) * n.s.t, off = e.width / 2 - 1.4;
    return { x: px - dz * off, z: pz + dx * off, h: Math.atan2(dx, dz) };       // the right-hand kerb, facing with the traffic
  }

  // a random spot on a sidewalk near (x, z), at least minD away
  sidewalkNear(x, z, maxD, minD, R) {
    for (let tries = 0; tries < 20; tries++) {
      const s = this.sidewalks[Math.floor(R() * this.sidewalks.length)];
      const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
      if (Math.hypot(cx - x, cz - z) > maxD + 70) continue;
      const side = Math.floor(R() * 4), t = R();
      const p = side === 0 ? [lerp(s.x0, s.x1, t), s.z0] : side === 1 ? [s.x1, lerp(s.z0, s.z1, t)] : side === 2 ? [lerp(s.x1, s.x0, t), s.z1] : [s.x0, lerp(s.z1, s.z0, t)];
      const d = Math.hypot(p[0] - x, p[1] - z);
      if (d < maxD && d > minD) return { x: p[0], z: p[1], walk: s, side, t };
    }
    return null;
  }
}

/* ------------------------------------------------------------------ helpers */
export function pointAt(e, d) {
  let acc = 0;
  for (let k = 0; k < e.pts.length - 1; k++) {
    const [ax, az, ay] = e.pts[k], [bx, bz, by] = e.pts[k + 1], l = Math.hypot(bx - ax, bz - az);
    if (acc + l >= d || k === e.pts.length - 2) {
      const t = clamp((d - acc) / (l || 1), 0, 1), dx = (bx - ax) / (l || 1), dz = (bz - az) / (l || 1);
      return { x: lerp(ax, bx, t), z: lerp(az, bz, t), y: lerp(ay, by, t), dx, dz, nx: -dz, nz: dx };
    }
    acc += l;
  }
  const p = e.pts[0]; return { x: p[0], z: p[1], y: p[2], dx: 1, dz: 0, nx: 0, nz: 1 };
}
function chaikin(pts, it) {
  let p = pts;
  for (let n = 0; n < it; n++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1]; q.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}
function pastel(R) {
  const c = new THREE.Color().setHSL(R.pick([0.02, 0.07, 0.11, 0.13, 0.33, 0.47, 0.55, 0.95]), R.range(0.35, 0.6), R.range(0.62, 0.78));
  return [c.r, c.g, c.b];
}
export function mergeGeos(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  let o = 0;
  for (const g0 of geos) {
    const g = g0.index ? g0 : g0;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + o);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(idx); return out;
}

/* A merged-geometry builder: quads with normals, tiled UVs and vertex colours. */
export class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, nrm, uvs, col = [1, 1, 1]) {
    const o = this.p.length / 3;
    for (const v of [a, b, c, d]) this.p.push(v[0], v[1], v[2]);
    for (let k = 0; k < 4; k++) { this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
    for (const t of uvs) this.u.push(t[0], t[1]);
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, nrm, uvs, col = [1, 1, 1]) {
    const o = this.p.length / 3;
    for (const v of [a, b, c]) this.p.push(v[0], v[1], v[2]);
    for (let k = 0; k < 3; k++) { this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
    for (const t of uvs) this.u.push(t[0], t[1]);
    this.i.push(o, o + 1, o + 2);
  }
  // four walls, UVs in tiles of tw x th metres
  walls(x0, x1, z0, z1, y0, y1, tw, th, col) {
    const v0 = 0, v1 = (y1 - y0) / th;
    const W = (ax, az, bx, bz, n) => { const l = Math.hypot(bx - ax, bz - az) / tw; this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, [[0, v0], [l, v0], [l, v1], [0, v1]], col); };
    W(x0, z1, x1, z1, [0, 0, 1]); W(x1, z1, x1, z0, [1, 0, 0]); W(x1, z0, x0, z0, [0, 0, -1]); W(x0, z0, x0, z1, [-1, 0, 0]);
  }
  wall(ax, az, bx, bz, ay, by, h, col) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), n = [dz / l, 0, -dx / l];
    this.quad([ax, ay, az], [bx, by, bz], [bx, by + h, bz], [ax, ay + h, az], n, [[0, 0], [l / 4, 0], [l / 4, h / 4], [0, h / 4]], col);
    this.quad([bx, by, bz], [ax, ay, az], [ax, ay + h, az], [bx, by + h, bz], [-n[0], 0, -n[2]], [[0, 0], [l / 4, 0], [l / 4, h / 4], [0, h / 4]], col);
  }
  quadUp(x0, x1, z0, z1, y, s = 1, col) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0 * s, z1 * s], [x1 * s, z1 * s], [x1 * s, z0 * s], [x0 * s, z0 * s]], col); }
  box(x0, x1, y0, y1, z0, z1, s = 1, col) {
    const tw = 1 / s; this.walls(x0, x1, z0, z1, y0, y1, tw, tw, col); this.quadUp(x0, x1, z0, z1, y1, s, col);
  }
  gable(x0, x1, z0, z1, y, h, along) {
    const col = [1, 1, 1];
    if (along === 'x') {
      const zm = (z0 + z1) / 2, l = (x1 - x0) / 3, s = Math.hypot(zm - z0, h) / 3;
      this.quad([x0, y, z1], [x1, y, z1], [x1, y + h, zm], [x0, y + h, zm], norm3([0, zm - z0, h]), [[0, 0], [l, 0], [l, s], [0, s]], col);
      this.quad([x1, y, z0], [x0, y, z0], [x0, y + h, zm], [x1, y + h, zm], norm3([0, zm - z0, -h]), [[0, 0], [l, 0], [l, s], [0, s]], col);
      this.tri([x0, y, z0], [x0, y, z1], [x0, y + h, zm], [-1, 0, 0], [[0, 0], [1, 0], [0.5, 0.5]], col);
      this.tri([x1, y, z1], [x1, y, z0], [x1, y + h, zm], [1, 0, 0], [[0, 0], [1, 0], [0.5, 0.5]], col);
    } else {
      const xm = (x0 + x1) / 2, l = (z1 - z0) / 3, s = Math.hypot(xm - x0, h) / 3;
      this.quad([x1, y, z1], [x1, y, z0], [xm, y + h, z0], [xm, y + h, z1], norm3([xm - x0, h, 0]), [[0, 0], [l, 0], [l, s], [0, s]], col);
      this.quad([x0, y, z0], [x0, y, z1], [xm, y + h, z1], [xm, y + h, z0], norm3([-(xm - x0), h, 0]), [[0, 0], [l, 0], [l, s], [0, s]], col);
      this.tri([x0, y, z1], [x1, y, z1], [xm, y + h, z1], [0, 0, 1], [[0, 0], [1, 0], [0.5, 0.5]], col);
      this.tri([x1, y, z0], [x0, y, z0], [xm, y + h, z0], [0, 0, -1], [[0, 0], [1, 0], [0.5, 0.5]], col);
    }
  }
  // a road ribbon along a polyline of [x, z, y], trimmed at intersections
  ribbon(pts, width, trimA, trimB, lift) {
    const w = width / 2;
    let total = 0; const ds = [0];
    for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ds.push(total); }
    let prev = null;
    for (let i = 0; i < pts.length; i++) {
      const d = clamp(ds[i], trimA, total - trimB);
      const e = { pts }, p = pointAtD(pts, ds, d);
      const a = [p.x + p.nx * w, p.y + lift, p.z + p.nz * w], b = [p.x - p.nx * w, p.y + lift, p.z - p.nz * w];
      if (prev && d > prev.d + 0.01) this.quad(prev.a, a, b, prev.b, [0, 1, 0], [[0, prev.d / 10], [0, d / 10], [1, d / 10], [1, prev.d / 10]]);   // wound to face up
      prev = { a, b, d };
      void e;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
function pointAtD(pts, ds, d) {
  let k = 0; while (k < pts.length - 2 && ds[k + 1] < d) k++;
  const [ax, az, ay] = pts[k], [bx, bz, by] = pts[k + 1], l = ds[k + 1] - ds[k] || 1, t = clamp((d - ds[k]) / l, 0, 1);
  // a smoothed normal: average this segment's direction with its neighbours' at the joints
  let dx = bx - ax, dz = bz - az;
  if (t < 0.02 && k > 0) { dx += ax - pts[k - 1][0]; dz += az - pts[k - 1][1]; }
  if (t > 0.98 && k < pts.length - 2) { dx += pts[k + 2][0] - bx; dz += pts[k + 2][1] - bz; }
  const n = Math.hypot(dx, dz) || 1;
  return { x: lerp(ax, bx, t), z: lerp(az, bz, t), y: lerp(ay, by, t), nx: -dz / n, nz: dx / n };
}
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
