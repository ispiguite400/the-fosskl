import { THREE, clamp, lerp } from './util.js';

/** Everything visual that is not a model: generated textures, the baked-light shader, and the found-footage post effect. */
export const TEX = { floor: 0, wall: 1, ceil: 2, wood: 3, plate: 4, metal: 5, card: 6, dark: 7 };
export const quality = { hq: true, vr: false };

// ---------------------------------------------------------------- textures
const S = 512;
let F = null;                                   // one tileable noise field, reused at different scales
function field() {
  if (F) return F;
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  F = new Float32Array(S * S); let amp = 1, tot = 0;
  for (let c = 4; c <= 256; c *= 2) {
    const g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * c, v = y / S * c, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % c, j1 = (j + 1) % c;
      F[y * S + x] += amp * lerp(lerp(g[j * c + i], g[j * c + i1], a), lerp(g[j1 * c + i], g[j1 * c + i1], a), b);
    }
    tot += amp; amp *= 0.55;
  }
  let lo = 9, hi = -9; for (let i = 0; i < F.length; i++) { F[i] /= tot; lo = Math.min(lo, F[i]); hi = Math.max(hi, F[i]); }
  for (let i = 0; i < F.length; i++) F[i] = (F[i] - lo) / (hi - lo);
  return F;
}
const N = (x, y, s = 1, ox = 0, oy = 0) => F[(((y * s + oy) | 0) & 511) * S + (((x * s + ox) | 0) & 511)];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const line = (v, p, w) => { const m = ((v % p) + p) % p; return Math.min(m, p - m) < w ? 1 : 0; };
const near = (v, p) => { const m = ((v % p) + p) % p; return Math.min(m, p - m); };
/** Soft damp patches: broad shapes with a slightly ragged edge. */
const stain = (x, y, a, b, ox = 0) => { const t = clamp((N(x, y, 0.5, ox, ox * 2) * 0.62 + N(x, y, 1, ox + 91, ox) * 0.38 - a) / (b - a)); return t * t * (3 - 2 * t); };

const carpet = (base, dark) => (x, y) => { const f = 0.80 + 0.22 * N(x, y, 5, 3) + 0.20 * N(x, y, 11, 40, 9) + 0.12 * (((x * 7 + y * 13) % 5) - 2) / 2; let c = mul(base, f * (0.9 + 0.2 * N(x, y, 1, 77))); const w = stain(x, y, 0.55, 0.80, 60); c = mix3(c, mul(dark, f), w * 0.7); return [...c, 0.4 + 0.5 * N(x, y, 7, 3)]; };
const acoustic = base => (x, y) => { const g = Math.min(near(x, 128), near(y, 128)); if (g < 3) return [...mul(base, 0.62), 0.9]; const hole = N(x, y, 17, 11, 77) > 0.66 ? 0.80 : 1; let c = mul(base, (0.88 + 0.10 * N(x, y, 3) + 0.08 * (((x >> 7) * 5 + (y >> 7) * 3) % 4) / 3) * hole * (g < 6 ? 0.8 : 1)); const w = stain(x, y, 0.60, 0.72, 140), r = clamp(1 - Math.abs(w - 0.12) * 9); c = mix3(c, [128, 94, 50], w * 0.34 + r * 0.22); return [...c, hole * 0.6]; };
const concrete = (base, k = 1) => (x, y) => { let c = mul(base, 0.72 + 0.5 * N(x, y, 1, 30) * k + 0.18 * N(x, y, 6)); const cr = Math.abs(N(x, y, 1, 200, 90) - 0.5); if (cr < 0.006) c = mul(c, 0.45); const w = stain(x, y, 0.62, 0.8, 250); return [...mix3(c, mul(base, 0.36), w * 0.8), cr < 0.006 ? 0 : 0.5 + 0.2 * N(x, y, 6)]; };
const tiles = (p, base, grout, band) => (x, y) => { const g = Math.min(near(x, p), near(y, p)); if (g < 1.6) return [...mul(grout, 0.8 + 0.4 * N(x, y, 3)), 0]; const id = ((x / p | 0) * 37 + (y / p | 0) * 91) % 17 / 17; let c = mul(base, 0.90 + 0.10 * id + 0.05 * N(x, y, 2)); if (band && y > band[0] && y < band[1]) c = mul(band[2], 0.85 + 0.2 * id); const w = stain(x, y, 0.66, 0.86, 170); c = mix3(c, [70, 104, 82], w * 0.55); return [...c, g < 4 ? 0.5 : 0.8]; };

const COMMON = {
  [TEX.wood]: (x, y) => { const p = x / 128 | 0, g = near(x, 128), kn = Math.hypot((x % 128) - 64 - p * 9, (y - 110 - p * 97) * 0.4); let r = 0.5 + 0.5 * Math.sin((x + 26 * N(x, y >> 3, 1, p * 90)) * 0.22 + 8 * N(x, y, 0.5, p * 50, 7)); let c = mix3([142, 98, 56], [98, 62, 33], r * 0.55 + 0.35 * N(x, y >> 2, 3, p * 31)); c = mul(c, [1, 0.86, 1.08, 0.93][p % 4]); if (kn < 9) c = mul(c, 0.5); if (g < 3) c = [28, 17, 9]; const nx = near(x - 24, 128), ny = Math.min(Math.abs(y - 26), Math.abs(y - 486)); if (nx < 5 && ny < 5) c = [60, 58, 56]; if (Math.min(y, S - 1 - y) < 4) c = mul(c, 0.4); return [...c, g < 3 ? 0 : 0.7 - 0.2 * r]; },
  [TEX.plate]: (x, y) => { const e = Math.min(x, y, S - 1 - x, S - 1 - y); let c = mul([112, 118, 122], 0.75 + 0.35 * N(x, y >> 4, 2, 9) + 0.12 * N(x, y, 5)); const u = (x + y) % 64, v = (x - y + 1024) % 64, d = (u < 12 && v > 18 && v < 46) || (v < 12 && u > 18 && u < 46); if (d && e > 44) c = mul(c, 1.24); const rx = near(x - 26, 230), ry = Math.min(Math.abs(y - 26), Math.abs(y - 486)), rr = Math.hypot(rx, ry); if (rr < 10) c = mul([150, 152, 155], 1.1 - rr * 0.05); if (e < 6 || Math.abs(e - 42) < 2) c = mul(c, 0.42); const w = stain(x, y, 0.60, 0.80, 33); c = mix3(c, mul([124, 62, 28], 0.6 + 0.7 * N(x, y, 5)), w * 0.8); return [...c, rr < 10 ? 1 : d ? 0.85 : e < 6 ? 0 : 0.5]; },
  [TEX.metal]: (x, y) => { let c = mul([104, 88, 76], 0.7 + 0.5 * N(x, y >> 3, 2, 44)); const w = stain(x, y, 0.44, 0.66, 310); c = mix3(c, mul([128, 58, 24], 0.55 + 0.8 * N(x, y, 5)), w); if (near(y, 256) < 7) c = mul(c, near(y, 256) < 4 ? 1.25 : 0.55); return [...c, 0.5 + 0.3 * w * N(x, y, 5)]; },
  [TEX.card]: (x, y) => { let c = mul([164, 124, 78], 0.82 + 0.2 * N(x, y >> 4, 4) + 0.12 * N(x, y, 1)); if (Math.abs(x - 256) < 34) c = mix3(c, [190, 168, 120], 0.55); if (near(y, 512) < 5) c = mul(c, 0.5); if (x > 330 && x < 440 && y > 70 && y < 74 + 40 * ((x >> 3) % 3 ? 1 : 0.4)) c = mul(c, 0.35); const w = stain(x, y, 0.62, 0.78, 88); return [...mix3(c, [74, 50, 28], w * 0.7), 0.5]; },
  [TEX.dark]: (x, y) => { const c = mul([46, 46, 50], 0.7 + 0.6 * N(x, y, 6)); return [...c, N(x, y, 6)]; },
};
/** The first two levels are spotless: somebody still looks after them. No stains, cracks or rust, only the material itself. */
const cleanCarpet = base => (x, y) => { const f = 0.88 + 0.12 * N(x, y, 5, 3) + 0.12 * N(x, y, 11, 40, 9) + 0.10 * (((x * 7 + y * 13) % 5) - 2) / 2; return [...mul(base, f), 0.4 + 0.4 * N(x, y, 7, 3)]; };
const cleanTile = base => (x, y) => { const g = Math.min(near(x, 128), near(y, 128)); if (g < 3) return [...mul(base, 0.70), 0.9]; const hole = N(x, y, 17, 11, 77) > 0.70 ? 0.88 : 1; return [...mul(base, (0.95 + 0.05 * N(x, y, 3)) * hole * (g < 6 ? 0.88 : 1)), hole * 0.6]; };
const cleanConcrete = base => (x, y) => [...mul(base, 0.93 + 0.07 * N(x, y, 1, 30) + 0.05 * N(x, y, 6)), 0.5 + 0.08 * N(x, y, 6)];
const cleanCard = (x, y) => { let c = mul([176, 136, 88], 0.93 + 0.08 * N(x, y >> 4, 4)); if (Math.abs(x - 256) < 34) c = mix3(c, [206, 184, 136], 0.6); if (near(y, 512) < 5) c = mul(c, 0.6); if (x > 330 && x < 440 && y > 70 && y < 74 + 40 * ((x >> 3) % 3 ? 1 : 0.4)) c = mul(c, 0.4); return [...c, 0.5]; };
const cleanMetal = (x, y) => { let c = mul([138, 142, 146], 0.92 + 0.08 * N(x, y >> 3, 2, 44)); if (near(y, 256) < 7) c = mul(c, near(y, 256) < 4 ? 1.15 : 0.7); return [...c, 0.5]; };
const SETS = {
  lobby: {
    [TEX.floor]: cleanCarpet([168, 146, 82]), [TEX.ceil]: cleanTile([214, 204, 162]), [TEX.card]: cleanCard, [TEX.metal]: cleanMetal,
    [TEX.wall]: (x, y) => { if (y < 22) return [...mul(y > 18 ? [104, 82, 40] : [150, 122, 66], 0.94 + 0.08 * N(x, y, 4)), y > 18 ? 0 : 1]; let c = [206, 182, 94]; const s = x % 64, ch = near(s < 32 ? y + s : y - s + 64, 48) < 5 && s % 32 > 4 && s % 32 < 28; if (s < 2 || Math.abs(s - 32) < 1.2) c = mul(c, 0.90); if (ch) c = mul(c, 0.885); return [...mul(c, 0.96 + 0.05 * N(x, y, 6)), 0.5 + (ch ? 0.2 : 0)]; },
  },
  garage: {
    [TEX.card]: cleanCard, [TEX.metal]: cleanMetal, [TEX.ceil]: cleanConcrete([112, 113, 114]),
    [TEX.floor]: (x, y) => { const r = cleanConcrete([112, 114, 117])(x, y); if (x > 30 && x < 56) return [...mul([196, 164, 52], 0.95 + 0.06 * N(x, y, 5)), 0.6]; if (near(y, 512) < 2) return [...mul(r, 0.7), 0]; return r; },
    [TEX.wall]: (x, y) => { const r = cleanConcrete([158, 159, 158])(x, y); let c = r; if (y > 120 && y < 152) c = mul([184, 58, 42], 0.96 + 0.06 * N(x, y, 3)); if (near(y, 171) < 1.6 || near(x, 256) < 1.6) c = mul(c, 0.72); const h = Math.hypot(near(x - 60, 128), near(y - 85, 171)); if (h < 5) c = mul(c, 0.55); return [c[0], c[1], c[2], r[3]]; },
  },
  pipes: {
    [TEX.floor]: (x, y) => { const g = Math.min(near(x, 32), near(y + (x >> 5 & 1) * 16, 32)); let c = mul(g < 6 ? [92, 72, 58] : [22, 16, 13], 0.6 + 0.7 * N(x, y, 3)); const w = stain(x, y, 0.5, 0.7, 20); return [...mix3(c, mul([96, 42, 18], 0.8), w * (g < 6 ? 0.7 : 0.1)), g < 6 ? 1 : 0]; },
    [TEX.wall]: (x, y) => { const row = y / 32 | 0, g = Math.min(near(y, 32), near(x + (row & 1) * 32, 64)); if (g < 2.4) return [...mul([58, 50, 44], 0.7 + 0.5 * N(x, y, 4)), 0]; const id = ((((x + (row & 1) * 32) / 64 | 0) % 8) * 53 + row * 71) % 23 / 23; let c = mul(mix3([124, 68, 48], [88, 50, 40], id), 0.66 + 0.55 * N(x, y, 3)); const w = clamp(stain(x, y, 0.46, 0.72, 77) + (y > 440 ? 0.4 : 0)); return [...mix3(c, [24, 18, 15], w * 0.72), 0.7 + 0.2 * id]; },
    [TEX.ceil]: concrete([62, 54, 48]),
  },
  pools: {
    [TEX.floor]: tiles(32, [198, 214, 206], [104, 130, 122]), [TEX.wall]: tiles(32, [206, 220, 212], [112, 140, 132], [192, 224, [58, 138, 148]]), [TEX.ceil]: tiles(64, [186, 200, 192], [120, 140, 134]),
  },
  office: {
    [TEX.floor]: (x, y) => { const q = ((x >> 7) + (y >> 7)) & 1, r = carpet(q ? [70, 76, 90] : [62, 68, 82], [28, 28, 34])(x, y); if (Math.min(near(x, 128), near(y, 128)) < 1.4) return [...mul(r, 0.6), 0]; return r; },
    [TEX.wall]: (x, y) => { if (y < 20) return [36, 36, 40, 1]; let c = mul([148, 150, 146], 0.84 + 0.2 * N(x, y, 2) + 0.05 * N(x, y, 8)); if (near(x, 256) < 1.4) c = mul(c, 0.6); const w = stain(x, y >> 1, 0.60, 0.80, 230); c = mix3(c, [70, 62, 48], w * 0.7); return [...c, 0.5]; },
    [TEX.ceil]: acoustic([168, 168, 160]),
  },
};

const cache = {};
/** Eight 512px layers in one texture, so a whole level chunk draws in a single call. Alpha holds height for bump. */
export function levelTextures(id) {
  field();
  const data = new Uint8Array(S * S * 4 * 8), fns = { ...COMMON, ...SETS[id] };
  for (let l = 0; l < 8; l++) {
    const key = l > 2 && !SETS[id][l] ? 'c' + l : null, o = S * S * 4 * l; if (key && cache[key]) { data.set(cache[key], o); continue; }
    for (let y = 0, i = o; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const c = fns[l](x, y); data[i] = clamp(c[0], 0, 255); data[i + 1] = clamp(c[1], 0, 255); data[i + 2] = clamp(c[2], 0, 255); data[i + 3] = clamp(c[3], 0, 1) * 255; }
    if (key) cache[key] = data.slice(o, o + S * S * 4);
  }
  const t = new THREE.DataArrayTexture(data, S, S, 8);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = quality.vr ? 2 : 8; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- materials
/** Fog blended before tone mapping, so the headset and the monitor get the same picture. */
const FOG = `
  #ifdef USE_FOG
    float fogF = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); outgoingLight = mix( outgoingLight, fogColor, fogF );
  #endif
  #include <opaque_fragment>`;

export function levelMaterial(tex, def) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }), power = new THREE.Vector3(1, 1, 1);
  m.userData.power = power;
  m.onBeforeCompile = s => {
    const hq = quality.hq;
    s.uniforms.uTex = { value: tex }; s.uniforms.uPow = { value: power }; s.uniforms.uTint = { value: new THREE.Color(def.tint) }; s.uniforms.uAmb = { value: new THREE.Color(def.ambient) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute vec3 baked; varying float vLayer; varying vec3 vBaked; varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = layer; vBaked = baked; vT = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uTex; uniform vec3 uPow, uTint, uAmb; varying float vLayer; varying vec3 vBaked; varying vec2 vT;')
      .replace('#include <map_fragment>', 'vec4 tx = texture( uTex, vec3( vT, floor( vLayer + 0.5 ) ) ); diffuseColor.rgb *= tx.rgb;')
      .replace('#include <normal_fragment_maps>', hq ? `{ vec2 dH = vec2( dFdx( tx.a ), dFdy( tx.a ) ) * 0.010 * clamp( 1.0 - vViewPosition.z / 14.0, 0.0, 1.0 ); vec3 sx = dFdx( -vViewPosition ), sy = dFdy( -vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ); vec3 g = sign( det ) * ( dH.x * r1 + dH.y * r2 ); normal = normalize( abs( det ) * normal - g ); }` : '')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += ( dot( vBaked, uPow ) * uTint + uAmb ) * PI;')
      .replace('#include <opaque_fragment>', FOG).replace('#include <fog_fragment>', '');
  };
  m.customProgramCacheKey = () => 'level' + quality.hq;
  return m;
}

/** Gives any model the light of the spot it stands on. Returns { probe, mats }. */
export function dress(root, { envMap = null, clone = true, glow = 1 } = {}) {
  const probe = new THREE.Color(0.2, 0.2, 0.2), dim = { value: 1 }, mats = [], seen = new Map();   // dim: how much lamps count (things in your own hands are far too close to one)
  const patch = m => {
    if (seen.has(m)) return seen.get(m);
    const c = clone ? m.clone() : m; seen.set(m, c); mats.push(c); c.userData = { ...m.userData, name: m.name.split('.').pop() };
    if (envMap && c.isMeshStandardMaterial) c.envMap = envMap;
    if (c.emissiveMap) c.emissiveIntensity *= glow;
    c.onBeforeCompile = s => {
      s.uniforms.uProbe = { value: probe }; s.uniforms.uDim = dim;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uProbe; uniform float uDim;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= uDim; reflectedLight.directSpecular *= uDim;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += uProbe * PI * ( 0.72 + 0.38 * ( normal * mat3( viewMatrix ) ).y );')
        .replace('#include <opaque_fragment>', FOG).replace('#include <fog_fragment>', '');
    };
    c.customProgramCacheKey = () => 'probe'; return c;
  };
  root.traverse(o => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(patch) : patch(o.material); o.castShadow = true; } });
  return { probe, mats, dim };
}

const tmpC = new THREE.Color();
/** Sets a model's light from the level, smoothed so it does not pop between tiles. */
export function lightFrom(level, x, z, probe, dt = 1, boost = 0) {
  const k = level.brightness(x, z), d = level._tint ||= new THREE.Color(level.def.tint), a = level._amb ||= new THREE.Color(level.def.ambient);
  tmpC.copy(d).multiplyScalar(k * 0.9 + boost).add(a); probe.lerp(tmpC, dt >= 1 ? 1 : 1 - Math.exp(-7 * dt)); return k;
}

/** A small softly lit room to reflect in metal. */
export function gearEnv(renderer) {
  const s = new THREE.Scene(), add = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.96, k * 0.86), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0.10, 0.10, 0.095); add(3, 0.8, 0, 3, 0, 7); add(3, 0.8, 2, 3, 2.4, 4); add(2, 0.5, -3, 1, -2, 2); add(5, 2, 0, -3, 0, 0.05);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}

// ---------------------------------------------------------------- monitor post effect
export class Post {
  constructor() {
    this.rt = null; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, uFear: { value: 0 }, uHurt: { value: 0 }, uCam: { value: 0 }, uGain: { value: 1 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float uT,uFear,uHurt,uCam,uGain; uniform vec2 uRes;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
        void main(){
          vec2 c=v-.5; float r=dot(c,c); vec2 uv=v+c*r*(.045+uCam*.05);
          float tear=step(.9965,h(vec2(floor(uv.y*90.),floor(uT*9.))))*(.012+uFear*.05); uv.x+=tear*(h(vec2(uT,uv.y))-.5);
          uv.x+=uFear*.0035*sin(uv.y*60.+uT*19.);
          float a=.0010+r*.0042+uFear*.004+uCam*.0012; vec3 col=vec3(texture2D(t,uv+c*a*2.).r,texture2D(t,uv).g,texture2D(t,uv-c*a*2.).b);
          vec3 glow=vec3(0.); for(int i=0;i<6;i++){ float an=float(i)*1.0472; glow+=max(texture2D(t,uv+vec2(cos(an),sin(an)*uRes.x/uRes.y)*.007).rgb-.85,0.); } col+=glow*.085;
          col=aces(col*1.15*uGain); col=pow(col,vec3(1./2.2));
          float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,.90-.35*uHurt);
          col+=(h(v*uRes*.5+fract(uT*7.))-.5)*(.050+.05*uFear+.03*uCam)*(1.15-l);
          col*=1.-.035*sin(v.y*uRes.y*1.5708)*(.5+uCam); col*=1.-r*(1.05+uFear*1.1); col=mix(col,vec3(.42,.0,.0),uHurt*smoothstep(.12,.52,r)*.9);
          gl_FragColor=vec4(col,1.); }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m));
  }
  size(w, h, samples) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.m.uniforms.t.value = this.rt.texture; this.m.uniforms.uRes.value.set(w, h); }
  render(renderer, scene, camera) { renderer.setRenderTarget(this.rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(this.scene, this.cam); }
}
