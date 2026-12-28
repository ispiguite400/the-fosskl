import * as THREE from 'three';
export { THREE };

/** Seeded random numbers: every player builds the same level from the same seed. */
export class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n) { return Math.floor(this.next() * n); }
  range(a, b) { return a + (b - a) * this.next(); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[this.int(a.length)]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const r2 = v => Math.round(v * 100) / 100;
export const r3 = v => Math.round(v * 1000) / 1000;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FWD = Object.freeze(v3(0, 0, -1)), UP = Object.freeze(v3(0, 1, 0)), RIGHT = Object.freeze(v3(1, 0, 0));

/** Distance from point p to segment ab. */
export function segDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / Math.max(abx * abx + aby * aby + abz * abz, 1e-9));
  return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t);
}

/** Ray against a capsule, by stepping the closest distance. Returns distance along the ray or -1. */
export function rayCapsule(o, d, a, b, r, max) {
  let t = 0; const p = v3();
  for (let i = 0; i < 48 && t < max; i++) { p.copy(o).addScaledVector(d, t); const s = segDist(p, a, b) - r; if (s < 0.01) return t; t += Math.max(s, 0.01); }
  return -1;
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem('noclip.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('noclip.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
