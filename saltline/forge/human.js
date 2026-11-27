/*
 * SALTLINE — the shared human kit for Advance Forge.
 *
 * forge.mjs joins this file and one character file into a single script, so
 * every character is built the same way, in the ronin template's order:
 *   1 skeleton (T-pose)  2 anatomy  3 clothing  4 folds  5 kit
 *   6 head (own object)  7 join  8 brush pass  9 paint + baked shading
 *
 * Style brief (RULES.md §3, "a different game"):
 *   1. Stylised-realistic, the level of the soldier v2 the user accepted:
 *      real anatomy, cloth with folds and creases, baked shading.
 *   2. Adults 7-7.5 heads; protagonists pushed slightly heroic.
 *   3. Palette: a sun-bleached coastal city — sand, terracotta, faded denim,
 *      sea teal, charcoal — with one saturated accent per character.
 *   4. PBR in the game with a strong sun, so every surface carries tonal
 *      drift, weave and baked AO in its texture.
 *   5. The city itself is procedural primitives; the people are not.
 *
 * Everything below is authored in a canonical frame: a 1.8 m adult, metres,
 * feet at y = 0, facing +Z, the character's left at +X. human({ h }) sets
 * SC = h / 1.8 and every helper scales its coordinates, so the same numbers
 * build a 1.65 m woman or a 1.85 m heavy man.
 *
 * T-POSE, always: arms straight out at shoulder height, palms down, legs
 * straight, feet under the hips (RULES.md §9).
 */
M.app.newScene('sphere', 5, true);
const C = M.clay, V = C.v, PI = Math.PI;
const L3 = (a, b, t) => V.lerp(a, b, t), off = (p, d) => V.addv(p, d);
let SC = 1;
const T = (t, k) => { M.tag = t; M.k = (k === undefined ? 0.02 : k) * SC; };
let SEED = 1234567;
const rnd = () => (SEED = (SEED * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + (b - a) * rnd();

/* ---- canonical-frame helpers: every coordinate and size is scaled by SC ---- */
const sp = (p) => [p[0] * SC, p[1] * SC, p[2] * SC];
const sr = (r) => (Array.isArray(r) ? r.map((v) => v * SC) : r * SC);
const so = (o) => {
  if (!o) return o;
  const q = Object.assign({}, o);
  for (const k of ['k', 'grow', 'r', 'h', 'tilt', 'sag', 'reach']) if (q[k] !== undefined) q[k] *= SC;
  return q;
};
const E = (c, r, rot, o) => C.ell(sp(c), sr(r), rot || null, so(o));
const LB = (a, b, ra, rb, o) => C.limb(sp(a), sp(b), ra * SC, (rb === undefined ? ra : rb) * SC, so(o));
// box rounding larger than a half-size turns the box inside out into a blob: clamp it
const BX = (c, h, rnd, rot, o) => C.box(sp(c), sr(h), Math.min(rnd, Math.min(...h) * 0.9) * SC, rot || null, so(o));
const CY = (c, r, hh, rnd, rot, o) => C.cyl(sp(c), r * SC, hh * SC, rnd * SC, rot || null, so(o));
const TO = (c, Rr, r, rot, o) => C.torus(sp(c), Rr * SC, r * SC, rot || null, so(o));
const PLEAT = (a, b, th, o) => C.pleat(sp(a), sp(b), th, so(foldScale(Object.assign({ reach: 0.25, h: 0.005 }, o))));
// a fold with a little randomness, so a row of them reads as cloth and not as a pattern
const FOLD = (a, b, t, th0, th1, o) => C.fold(sp(a), sp(b), t, th0 + R(-0.2, 0.2), th1 + R(-0.2, 0.2),
  so(foldScale(Object.assign({ r: R(0.013, 0.02), h: R(0.003, 0.0055), sag: R(-0.01, 0.01), reach: 0.22 }, o))));
// light cloth shows every ridge: H.folds scales how far folds stand proud
const foldScale = (o) => { if (H && H.folds !== undefined && o.h !== undefined) o.h *= H.folds; return o; };
// the point on the surface of everything queued so far, from c outward along dir (canonical in, canonical out)
const onSurf = (c, dir, reach) => { const p = C.surfOut(sp(c), V.norm(dir), (reach || 0.3) * SC); return p ? [p[0] / SC, p[1] / SC, p[2] / SC] : c; };

// a cord or strap lying on the surface: points found outward from the axis, then joined by limbs
function onSurfLine(pts, dir, r, lift) {
  const q = pts.map((p) => off(onSurf(p, typeof dir === 'function' ? dir(p) : dir), [0, 0, 0]));
  for (let i = 0; i < q.length - 1; i++) {
    const a = q[i], b = q[i + 1], na = V.norm(typeof dir === 'function' ? dir(pts[i]) : dir), nb = V.norm(typeof dir === 'function' ? dir(pts[i + 1]) : dir);
    LB(V.addv(a, V.mul(na, lift || r * 0.5)), V.addv(b, V.mul(nb, lift || r * 0.5)), r, r);
  }
  return q;
}

// a flat elliptical band round the body at height y: belts, hems, waistbands
function band(y, rx, rz, h, tag, z0) { T(tag, 0.008); E([0, y, z0 === undefined ? -0.005 : z0], [rx, h, rz]); }
// buttons or studs down the front, sitting on the surface
function buttons(x, y0, y1, n, tag, r) {
  T(tag, 0.002);
  for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * i / Math.max(1, n - 1); const p = onSurf([x, y, 0], [0, 0, 1]); E(off(p, [0, 0, 0.001]), [r || 0.0055, r || 0.0055, 0.0032]); }
}
// a shirt collar: a stand round the neck and two points lying on the chest
function collar(tag, o = {}) {
  T(tag, 0.006);
  TO([0, 1.478, -0.004], 0.064, 0.012, [16, 0, 0]);
  for (const s of [-1, 1]) {
    const p = onSurf([0.045 * s, 1.44, 0], [0, 0.15, 1]);
    E(off(p, [0, 0, 0.004]), [0.034, 0.02, 0.0055], [-18, 0, -38 * s * (o.spread || 1)]);
  }
}
// a patch pocket with a flap on the chest (or anywhere roughly facing +Z)
function chestPocket(x, y, tag, w) {
  w = w || 0.042;
  const p = onSurf([x, y, 0], [0, 0, 1]);
  T(tag, 0.003);
  BX(off(p, [0, 0, 0.001]), [w, w * 1.1, 0.004], 0.003);
  BX(off(p, [0, w * 0.85, 0.0055]), [w * 1.04, w * 0.32, 0.0042], 0.0035);
}
// is (x, y, z) inside a V opening at the front of the chest? (paint helper)
const inV = (x, y, z, bottom, slope) => z > 0.03 && y > bottom && y < 1.5 && Math.abs(x) < (y - bottom) * slope;

/* ---- paint ---- */
const HEX = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, t)));
const shade = (c, f) => c.map((v) => Math.max(0, Math.min(1, v * f)));
const N = (x, y, z, f) => C.noise(x * f, y * f, z * f), F = (x, y, z, f, o) => C.fbm(x * f, y * f, z * f, o || 3);
const DUST = HEX('#a89a80');
// cloth: slow tonal drift, a fine weave, and street dust climbing from the ground
function cloth(c, x, y, z, dust, weave) {
  c = mix(c, shade(c, 0.76), F(x, y, z, 6) * 1.2 - 0.3);
  c = c.map((v) => v * (1 + (N(x, y, z, 650) - 0.5) * (weave === undefined ? 0.08 : weave)));
  return mix(c, DUST, (Math.max(0, 0.45 - y) * 0.45 + Math.max(0, F(x + 3, y, z, 12) - 0.64)) * (dust === undefined ? 0.8 : dust));
}
const PAINT = {};          // tag -> (x, y, z, nx, ny, nz) => [r, g, b], canonical coordinates
C.autoPaint = (tag, x, y, z, nx, ny, nz) => {
  const f = PAINT[tag];
  return f ? f(x / SC, y / SC, z / SC, nx, ny, nz) : [1, 0, 1];
};

/* ---- 1. skeleton ---- */
let J, SIDES, H;
function human(o) {
  H = Object.assign({ h: 1.8, sw: 0.192, hw: 0.095, g: 1, belly: 1, chest: 1, fem: false, arm: 1, leg: 1, neck: 1,
                      skin: '#b07a56', eyes: '#3a2a1c', brows: '#1c1612', lip: null, attach: [] }, o);
  SC = H.h / 1.8;
  SEED = H.seed || 1234567;
  const sw = H.sw, hw = H.hw;
  J = {
    hipR: [-hw, 0.94, 0], hipL: [hw, 0.94, 0],
    kneeR: [-(hw + 0.017), 0.52, 0.02], kneeL: [hw + 0.017, 0.52, 0.02],
    ankleR: [-(hw + 0.029), 0.09, -0.005], ankleL: [hw + 0.029, 0.09, -0.005],
    shR: [-sw, 1.43, -0.01], shL: [sw, 1.43, -0.01],
    elR: [-(sw + 0.27), 1.425, -0.012], elL: [sw + 0.27, 1.425, -0.012],       // T-pose: straight out,
    wrR: [-(sw + 0.505), 1.42, -0.008], wrL: [sw + 0.505, 1.42, -0.008]        // palms down
  };
  SIDES = [
    { s: -1, hip: J.hipR, knee: J.kneeR, ank: J.ankleR, sh: J.shR, el: J.elR, wr: J.wrR },
    { s: 1, hip: J.hipL, knee: J.kneeL, ank: J.ankleL, sh: J.shL, el: J.elL, wr: J.wrL }
  ];
  const skin = HEX(H.skin), lip = H.lip ? HEX(H.lip) : mix(skin, HEX('#7a3b34'), 0.35), brows = HEX(H.brows);
  PAINT.skin = (x, y, z) => {
    let c = mix(skin, shade(skin, 0.8), N(x, y, z, 110) * 0.45);
    c = mix(c, mix(skin, HEX('#b0574a'), 0.5), Math.max(0, 1 - Math.hypot(Math.abs(x) - 0.05, (y - 1.618) * 1.4) / 0.03) * (z > 0.04 ? 0.22 : 0));
    // eyebrows, painted on the brow ridge (a form edge)
    const ax = Math.abs(x), bt = (ax - 0.014) / 0.036, bc = 1.6665 + bt * 0.0025 - bt * bt * 0.004;
    if (z > 0.07 && bt > 0 && bt < 1 && Math.abs(y - bc) < 0.0042 * (1 - bt * 0.55)) c = mix(c, brows, 0.65 + N(x, y, z, 900) * 0.3);
    return c;
  };
  PAINT.lip = () => lip;
  PAINT.lash = () => shade(brows, 0.7);
  const iris = HEX(H.eyes);
  PAINT.eye = (x, y, z) => {
    const d = Math.hypot(Math.abs(x) - 0.031, y - 1.645);
    if (z > 0.088 && d < 0.0082) return d < 0.0036 ? [0.03, 0.025, 0.02] : mix(iris, shade(iris, 0.55), d / 0.0082);
    return HEX('#e8e2d8');
  };
}

/* ---- 2. anatomy: a torso under the clothes ---- */
function torso(tag, lowTag) {
  const g = H.g, b = H.belly, c = H.chest, low = lowTag || tag;
  T(tag, 0.07);
  if (!H.fem) {
    E([0, 1.31, 0], [0.148 * g, 0.168, 0.102 * g]);                          // ribcage
    E([0, 1.365, 0.028], [0.156 * g * c, 0.082, 0.086 * g * c]);              // chest
    E([0, 1.13, 0.01 + (b - 1) * 0.06], [0.13 * g * b, 0.11, 0.094 * g * b]);   // belly
    T(low, 0.07);
    E([0, 0.99, -0.004], [0.158 * g, 0.1, 0.104 * g]);                       // pelvis
  } else {
    E([0, 1.31, -0.004], [0.128 * g, 0.158, 0.09 * g]);                       // ribcage
    T(tag, 0.045);
    for (const s of [-1, 1]) E([0.06 * s, 1.315, 0.056], [0.06, 0.056, 0.052]);   // bust
    T(tag, 0.07);
    E([0, 1.13, 0.0], [0.11 * g, 0.11, 0.082 * g]);                           // waist
    T(low, 0.07);
    E([0, 0.985, -0.008], [0.168 * g, 0.105, 0.108 * g]);                     // pelvis, wider
  }
  T(low, 0.07);
  for (const s of [-1, 1]) E([0.068 * s, 0.925, -0.05], [0.08 * g, 0.09, 0.072 * g]);   // seat
  T(tag, 0.05);
  for (const s of [-1, 1]) LB([0, 1.47, -0.025], [(H.sw - 0.012) * s, 1.425, -0.012], 0.05 * g, 0.042);   // trapezius
  T('skin', 0.05);
  LB([0, 1.43, 0.0], [0, 1.55, 0.012], 0.054 * H.neck, 0.05 * H.neck);      // neck
}

/* ---- arms: 'long' | 'short' | 'rolled' | 'none' sleeves ---- */
function arms(sleeve, tag) {
  const a = H.arm;
  for (const L of SIDES) {
    const { s, sh, el, wr } = L;
    // the arm itself, always: deltoid, upper arm, biceps, forearm, wrist (in a T-pose the arm runs along X)
    const up = sleeve === 'none' || sleeve === 'short' ? 'skin' : tag, low = sleeve === 'long' ? tag : 'skin';
    T(sleeve === 'none' ? 'skin' : tag, 0.035);
    E(L3(sh, [0, 1.41, 0], -0.02), [0.062 * a, 0.07 * a, 0.066 * a]);
    T(up, 0.035);
    LB(sh, el, 0.05 * a, 0.044 * a);
    E(off(L3(sh, el, 0.5), [0, 0.004, 0.01]), [0.085, 0.042 * a, 0.046 * a]);
    T(low, 0.035);
    LB(el, L3(el, wr, 0.84), 0.045 * a, 0.036 * a);
    E(off(L3(el, wr, 0.27), [0, 0.006, 0]), [0.075, 0.043 * a, 0.041 * a]);
    T('skin', 0.02);
    LB(L3(el, wr, 0.8), wr, 0.033 * a, 0.03 * a);
    // the sleeve
    T(tag, 0.03);
    if (sleeve === 'long') {
      LB(sh, el, 0.06 * a, 0.054 * a);
      LB(el, L3(el, wr, 0.9), 0.056 * a, 0.047 * a);
      T(tag, 0.012);
      TO(L3(el, wr, 0.9), 0.045 * a, 0.01, [0, 0, 90]);                      // the cuff gathered at the wrist
    } else if (sleeve === 'short') {
      LB(L3(sh, [0, 1.42, 0], -0.05), L3(sh, el, 0.5), 0.066 * a, 0.062 * a);
      T(tag, 0.006);
      TO(L3(sh, el, 0.5), 0.06 * a, 0.006, [0, 0, 90]);                       // the hem
    } else if (sleeve === 'rolled') {
      LB(sh, el, 0.061 * a, 0.056 * a);
      T(tag, 0.008);
      for (const t of [0.0, 0.06]) TO(L3(el, wr, t), 0.056 * a, 0.014, [0, 0, 90]);   // rolled twice above the forearm
    }
  }
}

/* ---- hands: open, palms down, fingers out along the arm, thumb forward and down ---- */
function hands(tag) {
  for (const L of SIDES) {
    const { s, wr } = L;
    T(tag || 'skin', 0.012);
    E(off(wr, [0.05 * s, -0.004, 0.002]), [0.048, 0.019, 0.04]);                     // palm
    for (let i = 0; i < 4; i++) {
      const z = wr[2] + 0.026 - i * 0.0175, len = [0.07, 0.078, 0.074, 0.06][i];
      const k0 = [wr[0] + 0.092 * s, wr[1] - 0.002, z], k1 = [k0[0] + len * 0.55 * s, k0[1] - 0.006, z];
      LB(k0, k1, 0.0092, 0.0084);
      LB(k1, [k1[0] + len * 0.45 * s, k1[1] - 0.012, z], 0.0084, 0.0074);
    }
    LB(off(wr, [0.03 * s, -0.012, 0.034]), off(wr, [0.07 * s, -0.022, 0.058]), 0.011, 0.009);
  }
}

/* ---- legs: 'jeans' | 'joggers' | 'cargo' | 'track' | 'slacks' | 'shorts' | 'wide' ---- */
function legs(kind, tag, o = {}) {
  const l = H.leg;
  for (const L of SIDES) {
    const { s, hip, knee, ank } = L;
    const hem = off(ank, [0, o.hem === undefined ? 0.03 : o.hem, 0]);
    // the leg under the cloth, in the cloth's tag wherever cloth covers it
    T(kind === 'shorts' ? 'skin' : tag, 0.03);
    LB(hip, knee, 0.086 * l, 0.056 * l);
    E(off(L3(hip, knee, 0.42), [0.01 * s, 0, 0.022]), [0.066 * l, 0.15, 0.064 * l]);   // quads
    if (kind === 'shorts') T('skin', 0.03);
    LB(knee, ank, 0.054 * l, 0.036);
    E(off(L3(knee, ank, 0.28), [0, 0, -0.02]), [0.048 * l, 0.1, 0.05 * l]);           // calf
    T(tag, 0.035);
    const roomy = { jeans: 1, joggers: 1.06, cargo: 1.14, track: 1.18, slacks: 1.05, shorts: 1.12, wide: 1.12 }[kind] || 1;
    if (kind === 'shorts') {
      LB(hip, L3(hip, knee, 0.62), 0.1 * roomy * l, 0.082 * roomy * l);
      T(tag, 0.006);
      TO(L3(hip, knee, 0.62), 0.081 * roomy * l, 0.007, [0, 0, 0]);             // hem
      continue;
    }
    LB(hip, knee, 0.097 * roomy * l, 0.066 * roomy * l);
    E(off(L3(hip, knee, 0.4), [0.012 * s, 0, 0.016]), [0.078 * roomy * l, 0.15, 0.074 * roomy * l]);
    if (kind === 'wide') {
      LB(knee, hem, 0.075 * l, 0.1 * l);                                         // flared linen trousers
    } else if (kind === 'joggers') {
      LB(knee, L3(knee, hem, 0.85), 0.066 * l, 0.056);
      T(tag, 0.01);
      LB(L3(knee, hem, 0.82), hem, 0.05, 0.046);                                // ribbed cuff, gathered at the ankle
    } else {
      const k = { jeans: [0.065, 0.054], cargo: [0.078, 0.07], track: [0.082, 0.078], slacks: [0.068, 0.06] }[kind] || [0.066, 0.056];
      LB(knee, hem, k[0] * l, k[1]);
    }
  }
  T(tag, 0.012);
  if (kind === 'wide') BX([0, 0.015, 0], [0.4, 0.02, 0.4], 0.0, null, { mode: 'subtract' });
}

/* ---- shoes: 'sneaker' | 'hightop' | 'boot' | 'loafer' | 'sandal' ---- */
function shoes(kind, tag, soleTag) {
  for (const L of SIDES) {
    const { s, ank } = L;
    const a = (d) => off(ank, d);
    if (kind === 'sandal') {
      T('skin', 0.015);
      LB(a([0, -0.03, 0]), a([0, 0.06, 0]), 0.04, 0.038);
      BX(a([0.004 * s, -0.052, 0.058]), [0.04, 0.026, 0.1], 0.024);
      T(soleTag, 0.004);
      BX(a([0.004 * s, -0.083, 0.055]), [0.048, 0.008, 0.125], 0.006);
      T(tag, 0.004);
      LB(a([-0.04, -0.06, 0.09]), a([0.04, -0.06, 0.09]), 0.006, 0.006);       // straps over the foot
      LB(a([-0.042, -0.055, 0.02]), a([0.042, -0.055, 0.02]), 0.006, 0.006);
      continue;
    }
    // the shoe is a heel mass and a forefoot mass blended over a thin sole, so it tapers to a
    // rounded toe instead of reading as a box; the sole is only a little wider than the upper
    T(tag, 0.025);
    const heel = (r, y) => E(a([0.002 * s, y, -0.005]), [r * 0.92, r, r * 0.95]);
    const fore = (w, h) => E(a([0.005 * s, -0.048, 0.098]), [w, h, 0.088]);
    if (kind === 'boot') {
      CY(a([0, 0.06, 0]), 0.056, 0.1, 0.02);                                     // the shaft
      heel(0.054, -0.035); fore(0.052, 0.04);
      T(soleTag, 0.005);
      E(a([0.004 * s, -0.074, 0.05]), [0.057, 0.024, 0.146]);                     // heavy lug sole
      T(tag, 0.004);
      TO(a([0, 0.155, 0]), 0.055, 0.007, [0, 0, 0]);                              // the top band
    } else if (kind === 'hightop') {
      CY(a([0, 0.02, 0]), 0.051, 0.068, 0.025);
      heel(0.05, -0.035); fore(0.049, 0.036);
      T(tag, 0.004);
      TO(a([0, 0.086, 0]), 0.049, 0.0085, [0, 0, 0]);                              // padded collar
      T(soleTag, 0.006);
      E(a([0.004 * s, -0.074, 0.048]), [0.053, 0.022, 0.142]);                    // cup sole, cut flat at the ground below
      E(a([0.005 * s, -0.062, 0.158]), [0.04, 0.018, 0.03]);                      // the sole wraps up over the toe
    } else if (kind === 'loafer') {
      LB(a([0, -0.03, 0]), a([0, 0.025, 0]), 0.042, 0.04);
      heel(0.044, -0.045); fore(0.045, 0.03);
      T(soleTag, 0.004);
      E(a([0.004 * s, -0.08, 0.05]), [0.048, 0.014, 0.136]);
    } else {   // low sneaker
      LB(a([0, -0.03, 0]), a([0, 0.04, 0]), 0.049, 0.046);
      heel(0.049, -0.038); fore(0.048, 0.035);
      T(soleTag, 0.006);
      E(a([0.004 * s, -0.074, 0.048]), [0.053, 0.022, 0.142]);
      E(a([0.005 * s, -0.062, 0.158]), [0.04, 0.018, 0.03]);
    }
    if (kind === 'sneaker' || kind === 'hightop' || kind === 'boot') {
      T('lace', 0.002);
      for (let i = 0; i < 4; i++) {                                               // laces over the tongue
        const zz = 0.035 + i * 0.024, p = onSurf(a([0.005 * s, -0.04, zz]), [0, 1, 0.25], 0.15);
        LB(off(p, [-0.02, 0.001, 0]), off(p, [0.02, 0.001, 0]), 0.003, 0.003);
      }
    }
  }
  T(soleTag, 0.0);
  BX([0, -0.05, 0], [1, 0.05, 1], 0, null, { mode: 'subtract' });                  // soles flat on the ground
}

/* ---- 4. folds ---- */
function foldsArms(tag, sleeve) {
  if (sleeve === 'none') return;
  for (const L of SIDES) {
    const { s, sh, el, wr } = L;
    const inner = s * PI / 2, outer = -s * PI / 2;
    if (sleeve === 'long') {
      FOLD(sh, el, 0.3, inner, outer * 0.5 + 0.6, { tilt: 0.08, tag });
      FOLD(sh, el, 0.6, outer * 1.2, inner * 0.3, { tilt: -0.07, tag });
      FOLD(sh, el, 0.88, -0.9, 0.8, { tilt: R(-0.03, 0.03), h: 0.004, tag });
      FOLD(el, wr, 0.12, -1.0, 0.9, { tilt: R(-0.03, 0.03), h: 0.004, tag });
      FOLD(el, wr, 0.42, inner * 0.6, outer * 0.9, { tilt: 0.05, h: 0.0035, tag });
      FOLD(el, wr, 0.76, R(-2.2, -1.2), R(0.4, 1.6), { tilt: R(-0.03, 0.03), h: 0.0035, tag });
    } else if (sleeve === 'short') {
      FOLD(sh, el, 0.3, -2.2, 0.4, { tilt: 0.04, tag });
      FOLD(sh, el, 0.38, 0.2, 2.6, { tilt: -0.03, h: 0.004, tag });
    } else if (sleeve === 'rolled') {
      FOLD(sh, el, 0.35, inner, outer * 0.5, { tilt: 0.06, tag });
      FOLD(sh, el, 0.7, -1.2, 1.2, { tilt: R(-0.03, 0.03), tag });
    }
  }
}
function foldsLegs(tag, kind) {
  for (const L of SIDES) {
    const { s, hip, knee, ank } = L;
    const inner = s * PI / 2, outer = -s * PI / 2;
    const n = kind === 'shorts' ? 1 : kind === 'wide' ? 0 : 2;
    for (let i = 0; i < n; i++) FOLD(hip, knee, 0.22 + i * 0.22 + R(-0.04, 0.04), inner * R(0.6, 0.9), outer * R(0.2, 0.6), { tilt: R(0.07, 0.12), r: R(0.018, 0.024), h: R(0.0022, 0.0035), tag });   // crotch to outer knee pulls
    if (kind === 'shorts') { FOLD(hip, knee, 0.5, PI - 0.9, PI + 0.9, { tag }); continue; }
    FOLD(hip, knee, 0.1, inner * 1.1, inner * 0.1, { tilt: 0.06, n: 7, tag });
    FOLD(hip, knee, 0.88, PI - 1.0, PI + 0.8, { tilt: R(-0.04, 0.04), h: 0.006, tag });          // behind the knee
    FOLD(knee, ank, 0.08, PI - 0.8, PI + 1.0, { tilt: R(-0.04, 0.04), h: 0.006, tag });
    FOLD(knee, ank, 0.32, inner * 0.7, outer * 1.1, { tilt: -0.07, tag });
    if (kind === 'slacks') PLEAT(off(hip, [0, -0.05, 0]), off(ank, [0, 0.05, 0]), 0, { r: 0.006, h: 0.003, t0: 0.15, t1: 0.95, tag });   // pressed crease
    if (kind === 'joggers' || kind === 'cargo' || kind === 'track') {
      for (const t of [0.6, 0.7, 0.79]) FOLD(knee, ank, t + R(-0.015, 0.015), R(-2.6, -0.9), R(0.9, 2.6), { tilt: R(-0.03, 0.03), h: R(0.004, 0.0065), tag });   // stacking above the cuff
    } else if (kind === 'jeans') {
      for (const t of [0.78, 0.86]) FOLD(knee, ank, t, R(-2.2, -0.9), R(0.9, 2.2), { tilt: R(-0.03, 0.03), h: 0.0035, tag });       // a little stacking at the hem
    } else if (kind === 'wide') {
      for (const th of [-1.0, 0.2, 1.3, PI - 0.4]) PLEAT(L3(hip, knee, 0.5), off(ank, [0, 0.04, 0]), th + R(-0.1, 0.1), { r: 0.014, h: 0.006, t0: 0.05, t1: 0.95, tag });
    }
  }
}
function foldsTorso(tag, o = {}) {
  // cloth gathers above the waistband (o.waist: its height), and pulls across the chest from the armpits
  const w = o.waist || 1.1;
  for (const [t, th0, th1] of [[0.4, -2.2, 0.2], [0.55, -0.2, 2.2], [0.5, 2.4, 3.9]]) FOLD([0, w + 0.06, 0.01], [0, w - 0.04, 0], t, th0, th1, { tilt: R(-0.02, 0.02), reach: 0.3, tag });
  if (o.chest) for (const s of [-1, 1]) FOLD([0.0, 1.42, 0], [0.0, 1.2, 0], 0.45, s * 0.35, s * 1.25, { tilt: -0.05, reach: 0.3, h: 0.0035, tag });
}

/* ---- 6. head: facial forms, built as its own object ---- */
function head(o) {
  o = Object.assign({ jaw: 1, chin: 1, nose: 1, noseW: 1, lip: 1, lid: 0.6, brow: 1, cheek: 1, ear: 1, neck: true }, o);
  const fem = H.fem;
  const Hd = C.newObject('Head');
  T('skin', 0.03);
  E([0, 1.658, -0.012], [0.075, 0.082, 0.095]);                         // cranium
  E([0, 1.618, 0.034], [0.06 * o.jaw, 0.072, 0.072]);                   // face mass
  if (o.neck) LB([0, 1.5, -0.005], [0, 1.585, 0.0], 0.05 * H.neck, 0.048 * H.neck);
  T('skin', 0.02);
  for (const s of [-1, 1]) {
    LB([0.062 * s * o.jaw, 1.632, -0.012], [0.03 * s * o.chin, 1.566, 0.07], 0.017 * o.jaw, 0.013 * o.jaw);   // jaw line
    E([0.05 * s, 1.63, 0.066], [0.021 * o.cheek, 0.013, 0.019]);                                        // cheekbone
  }
  LB([-0.043, 1.667, 0.08], [0.043, 1.667, 0.08], 0.013 * o.brow, 0.013 * o.brow, { k: 0.015 });       // brow ridge
  E([0, 1.562, 0.08], [0.022 * o.chin, 0.017, 0.017]);                                                  // chin
  T('skin', 0.012);
  for (const s of [-1, 1]) E([0.031 * s, 1.645, 0.1], [0.022, 0.014, 0.019], null, { mode: 'subtract' });   // sockets
  T('eye', 0.004);
  for (const s of [-1, 1]) E([0.031 * s, 1.645, 0.083], [0.0128, 0.0128, 0.0128]);
  T('skin', 0.006);
  // lids wrap the front of the ball: the upper one's lower edge decides the look (lid 0 = wide awake, 1 = heavy)
  const uy = 1.6525 - o.lid * 0.0035, ur = 0.0052 + o.lid * 0.0012;
  for (const s of [-1, 1]) {
    LB([0.018 * s, uy, 0.0925], [0.045 * s, uy - 0.0015, 0.0855], ur, ur * 0.85);                            // upper lid
    LB([0.019 * s, 1.6372, 0.0925], [0.043 * s, 1.6378, 0.0862], 0.0036, 0.003);                              // lower lid
    E([0.079 * s, 1.638, -0.012], [0.009 * o.ear, 0.029 * o.ear, 0.018 * o.ear], [0, 22 * s, 0]);           // ears
    TO([0.086 * s, 1.64, -0.012], 0.014 * o.ear, 0.0035, [0, 0, 90 * s]);
  }
  T('lash', 0.002);
  for (const s of [-1, 1]) LB([0.018 * s, uy - ur * 0.55, 0.0925 + ur * 0.78], [0.047 * s, uy - 0.0015 - ur * 0.5, 0.0855 + ur * 0.7], fem ? 0.0024 : 0.0015, fem ? 0.002 : 0.0012);   // lash line on the lid's edge
  T('skin', 0.006);
  LB([0, 1.655, 0.093], [0, 1.614, 0.112 + 0.004 * o.nose], 0.008 * o.noseW, 0.011 * o.noseW);         // nose
  E([0, 1.61, 0.111 + 0.004 * o.nose], [0.012 * o.noseW, 0.011, 0.011]);
  for (const s of [-1, 1]) E([0.012 * s * o.noseW, 1.607, 0.103], [0.009 * o.noseW, 0.008, 0.008]);
  T('lip', 0.005);
  E([0, 1.593, 0.098], [0.019, 0.0055 * o.lip, 0.007 * o.lip]);
  E([0, 1.584, 0.096], [0.017, 0.006 * o.lip, 0.007 * o.lip]);
  C.box(sp([0, 1.5885, 0.107]), sr([0.022, 0.0012, 0.012]), 0, null, { mode: 'subtract', k: 0.003 * SC });
  C.build(0.0022, 2, Hd);
  return Hd;
}
// brush pass on the face, symmetry on: blend the forms, cut the nasolabial fold
function brushFace(o = {}) {
  const age = o.age === undefined ? 0.6 : o.age;
  M.opts({ dyntopo: false, symmetryX: true, strokeSmoothing: 0, pressureRadius: false, pressureStrength: false, falloff: 'smooth', autoSmooth: 0.3 });
  M.app.scene.selected = M.app.scene.objects.findIndex((o) => o.name === 'Head');
  const u = (p) => [p[0] * SC, p[1] * SC];
  M.at(sp([0, 1.62, 0.05]), [0, 0, 1], 0.1 * SC);
  M.stroke('smooth', [[0.0, 1.61], [0.05, 1.63], [0.06, 1.6], [0.02, 1.57]].map(u), 0.02 * SC, 0.3);
  M.stroke('pinch', [[0.018, 1.62], [0.026, 1.598]].map(u), 0.008 * SC, 0.25 * age);
  if (age > 0.3) M.stroke('crease', [[0.017, 1.619], [0.027, 1.598]].map(u), 0.006 * SC, 0.2 * age);
  M.opts({ symmetryX: false });
}

/* ---- hair and headwear: each its own object, so a cut never reaches the face ---- */
function hair(style, tag) {
  const HR = C.newObject('Hair');
  T(tag, 0.0);
  const crown = (g) => E([0, 1.66, -0.014], [0.078, 0.085, 0.098], null, { grow: g });
  if (style === 'fade') {                    // short twists on top, faded close at the sides
    crown(0.004);
    T(tag, 0.01);
    E([0, 1.705, -0.01], [0.074, 0.06, 0.09], null, { grow: 0.008 });
    BX([0, 1.72, -0.02], [0.2, 0.085, 0.2], 0, null, { mode: 'intersect' });
    BX([0, 1.665, 0.145], [0.2, 0.06, 0.06], 0.01, [-30, 0, 0], { mode: 'subtract' });
    for (const s of [-1, 1]) E([0.085 * s, 1.63, -0.005], [0.03, 0.05, 0.04], null, { mode: 'subtract' });
  } else if (style === 'buzz') {
    crown(0.0025);
    T(tag, 0.008);
    BX([0, 1.7, -0.02], [0.2, 0.1, 0.2], 0, null, { mode: 'intersect' });
    BX([0, 1.665, 0.145], [0.2, 0.06, 0.06], 0.01, [-30, 0, 0], { mode: 'subtract' });
    for (const s of [-1, 1]) E([0.085 * s, 1.63, -0.005], [0.03, 0.05, 0.04], null, { mode: 'subtract' });
  } else if (style === 'slick') {            // combed straight back, a little volume on top
    crown(0.005);
    T(tag, 0.012);
    E([0, 1.7, -0.03], [0.07, 0.06, 0.09], null, { grow: 0.007 });
    BX([0, 1.725, -0.02], [0.2, 0.09, 0.2], 0, null, { mode: 'intersect' });
    BX([0, 1.67, 0.15], [0.2, 0.06, 0.06], 0.01, [-38, 0, 0], { mode: 'subtract' });
    for (const s of [-1, 1]) E([0.085 * s, 1.63, -0.005], [0.03, 0.05, 0.04], null, { mode: 'subtract' });
  } else if (style === 'ponytail' || style === 'bun') {
    crown(0.0045);
    T(tag, 0.012);
    BX([0, 1.715, -0.02], [0.2, 0.1, 0.2], 0, null, { mode: 'intersect' });
    BX([0, 1.66, 0.15], [0.2, 0.06, 0.06], 0.012, [-30, 0, 0], { mode: 'subtract' });
    for (const s of [-1, 1]) E([0.088 * s, 1.625, 0.0], [0.028, 0.045, 0.035], null, { mode: 'subtract' });
    T(tag, 0.008);
    E([0, 1.64, -0.1], [0.07, 0.07, 0.03], null, {});                     // hair down the back of the skull
    if (style === 'bun') {
      E([0, 1.71, -0.098], [0.036, 0.034, 0.03]);
    } else {
      TO([0, 1.69, -0.112], 0.014, 0.006, [70, 0, 0], { tag: 'tie' });     // the tie
      LB([0, 1.69, -0.118], [0, 1.6, -0.15], 0.02, 0.026);                 // the tail, clear of the neck
      LB([0, 1.6, -0.15], [0, 1.5, -0.16], 0.026, 0.012);
    }
  }
  C.build(0.0018, 1, HR);
  return HR;
}
function headwear(kind, tag, o = {}) {
  const W = C.newObject('Hat');
  if (kind === 'beanie') {
    T(tag, 0.0);
    E([0, 1.665, -0.016], [0.078, 0.085, 0.098], null, { grow: 0.012 });
    E([0, 1.73, -0.02], [0.06, 0.05, 0.07], null, { grow: 0.01 });
    T(tag, 0.01);
    BX([0, 1.765, -0.02], [0.2, 0.105, 0.2], 0, null, { mode: 'intersect' });
    T(tag, 0.006);
    TO([0, 1.672, -0.016], 0.098, 0.013, [6, 0, 0]);                       // the folded cuff
  } else if (kind === 'cap') {             // a police peaked cap
    T(tag, 0.008);
    CY([0, 1.73, -0.01], 0.094, 0.032, 0.012, [8, 0, 0]);                  // band
    E([0, 1.775, -0.01], [0.11, 0.03, 0.118], [8, 0, 0]);                  // crown
    T(o.visor || tag, 0.004);
    E([0, 1.708, 0.095], [0.085, 0.006, 0.05], [22, 0, 0]);                // visor
    T(o.badge || tag, 0.002);
    E([0, 1.735, 0.093], [0.012, 0.014, 0.006], [8, 0, 0]);                // badge
  } else if (kind === 'straw') {          // a straw fedora with a dark band
    T(tag, 0.006);
    E([0, 1.745, -0.012], [0.088, 0.05, 0.1]);                              // crown
    BX([0, 1.79, -0.012], [0.03, 0.02, 0.07], 0.012, null, { mode: 'subtract' });   // the pinch in the top
    T(tag, 0.004);
    E([0, 1.712, -0.006], [0.16, 0.008, 0.165]);                           // brim
    T(o.band || tag, 0.003);
    E([0, 1.722, -0.012], [0.09, 0.012, 0.102]);                           // band
  } else if (kind === 'hardhat') {
    T(tag, 0.006);
    E([0, 1.738, -0.01], [0.098, 0.068, 0.112]);
    BX([0, 1.62, 0], [0.2, 0.08, 0.2], 0, null, { mode: 'subtract' });
    T(tag, 0.004);
    E([0, 1.69, 0.03], [0.108, 0.008, 0.14]);                              // the peak and rim
    LB([0, 1.79, -0.11], [0, 1.8, 0.09], 0.012, 0.012);                    // the ridge
  } else if (kind === 'sunhat') {         // a wide floppy sun hat
    T(tag, 0.006);
    E([0, 1.74, -0.01], [0.086, 0.055, 0.098]);
    T(tag, 0.004);
    E([0, 1.71, -0.005], [0.22, 0.01, 0.22]);
    T(o.band || tag, 0.003);
    E([0, 1.716, -0.01], [0.088, 0.012, 0.1]);
  } else if (kind === 'bandana') {
    T(tag, 0.0);
    E([0, 1.66, -0.014], [0.078, 0.085, 0.098], null, { grow: 0.006 });
    T(tag, 0.008);
    BX([0, 1.718, -0.02], [0.2, 0.072, 0.2], 0, null, { mode: 'intersect' });
    BX([0, 1.66, 0.15], [0.2, 0.06, 0.06], 0.01, [-26, 0, 0], { mode: 'subtract' });
    T(tag, 0.006);
    E([0, 1.665, -0.11], [0.02, 0.016, 0.016]);                           // the knot
    LB([0, 1.66, -0.115], [0.025, 1.6, -0.14], 0.012, 0.007);               // two tails, clear of the neck
    LB([0, 1.66, -0.115], [-0.02, 1.605, -0.135], 0.012, 0.007);
  }
  C.build(0.0018, 1, W);
  return W;
}
// a beard: the lower face grown a few mm, kept below the cheekbones, mouth cut out
function beard(tag, o = {}) {
  const B = C.newObject('Beard');
  T(tag, 0.012);
  E([0, 1.618, 0.034], [0.06, 0.072, 0.072], null, { grow: 0.008 });
  for (const s of [-1, 1]) LB([0.062 * s, 1.632, -0.012], [0.03 * s, 1.566, 0.07], 0.017, 0.013, { grow: 0.008 });
  E([0, 1.555, 0.078], [0.03, 0.03, 0.022], null, { grow: 0.006 });
  T(tag, 0.008);
  BX([0, 1.535, 0.05], [0.12, o.full ? 0.08 : 0.065, 0.12], 0.01, null, { mode: 'intersect' });
  E([0, 1.589, 0.11], [0.019, 0.012, 0.03], null, { mode: 'subtract' });                       // clear the lips
  if (o.full) for (const s of [-1, 1]) E([0.064 * s, 1.67, 0.05], [0.04, 0.05, 0.06], null, { mode: 'subtract' });
  C.build(0.0018, 1, B);
  return B;
}
function moustache(tag) {
  const B = C.newObject('Moustache');
  T(tag, 0.006);
  LB([-0.022, 1.597, 0.105], [0.0, 1.6, 0.111], 0.0045, 0.006);
  LB([0.022, 1.597, 0.105], [0.0, 1.6, 0.111], 0.0045, 0.006);
  C.build(0.0015, 1, B);
}

/* ---- 7-9: join, a crease in every fold valley, baked shading, the joints file ---- */
function finish() {
  M.joinAll();
  M.opts({ dyntopo: false, symmetryX: false, autoSmooth: 0.12 });
  for (const f of C.folds) {
    const mid = f.pts.length >> 1, vd = f.dirs[mid], pts = [];
    const side = f.along ? V.norm(V.cross(vd, V.sub(f.pts[f.pts.length - 1], f.pts[0]))) : f.ax;
    for (let i = 0; i < f.pts.length; i++) if (V.dot(f.dirs[i], vd) > 0.4) pts.push(V.addv(f.pts[i], V.mul(side, f.r * 1.05)));
    if (pts.length < 2) continue;
    M.at(pts[pts.length >> 1], vd, 0.2 * SC);
    M.wstroke('crease', pts, 0.0075 * SC, 0.4);
  }
  if (typeof EXTRA_STROKES === 'function') EXTRA_STROKES();
  C.bakeShading({ floor: 3, ao: 0.9 });
  M.app.set('cavity', 0.1); M.app.set('matcap', 'white');
  M.app.set('bgTop', '#8a8f98'); M.app.set('bgBottom', '#3a3e45');
  // the rig's joints, straight from J: the same numbers the body was built around
  const j = (p) => sp(p).map((v) => +v.toFixed(4));
  const joints = {
    Hips: j([0, 0.97, 0]), Spine: j([0, 1.1, 0.005]), Chest: j([0, 1.28, 0]), Neck: j([0, 1.47, -0.005]),
    Head: { head: j([0, 1.555, 0.005]), tail: j([0, 1.77, 0]) }
  };
  for (const [side, L] of [['L', SIDES[1]], ['R', SIDES[0]]]) {
    const s = L.s;
    joints['Shoulder.' + side] = j([0.045 * s, 1.43, -0.012]);
    joints['UpperArm.' + side] = j(L.sh);
    joints['LowerArm.' + side] = j(L.el);
    joints['Hand.' + side] = { head: j(L.wr), tail: j(off(L.wr, [0.133 * s, -0.015, 0])) };
    joints['UpperLeg.' + side] = j(L.hip);
    joints['LowerLeg.' + side] = j(L.knee);
    joints['Foot.' + side] = j(L.ank);
    joints['Toes.' + side] = { head: j([L.ank[0] + 0.002 * s, 0.02, 0.1]), tail: j([L.ank[0] + 0.003 * s, 0.02, 0.155]) };
  }
  if (H.attach.length) joints.$attach = H.attach.map((a) => ({ at: j(a.at), bone: a.bone }));
  console.log('# JOINTS ' + JSON.stringify(joints));
}
