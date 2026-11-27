/*
 * SALTLINE — the shared kit for static props (vehicles, weapons), loaded before each prop file.
 *
 * Same method as the characters (RULES.md §5): forms in one clay build, a brush pass for panel
 * lines and edges, paint by part with tonal drift and wear, then baked shading. Shipped with
 * ship.mjs --static at 2,000-5,000 triangles; the detail lives in the baked texture.
 *
 * Units are metres; the prop faces +Z (a car's nose, a gun's muzzle), up is +Y.
 */
M.app.newScene('sphere', 5, true);
const C = M.clay, V = C.v, PI = Math.PI;
const off = (p, d) => V.addv(p, d);
const T = (t, k) => { M.tag = t; M.k = k === undefined ? 0.01 : k; };
let SEED = 99;
const rnd = () => (SEED = (SEED * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + (b - a) * rnd();
const E = (c, r, rot, o) => C.ell(c, r, rot || null, o);
const LB = (a, b, ra, rb, o) => C.limb(a, b, ra, rb === undefined ? ra : rb, o);
const BX = (c, h, rnd, rot, o) => C.box(c, h, Math.min(rnd, Math.min(...h) * 0.9), rot || null, o);
const CY = (c, r, hh, rnd, rot, o) => C.cyl(c, r, hh, rnd, rot || null, o);
const TO = (c, Rr, r, rot, o) => C.torus(c, Rr, r, rot || null, o);
const HEX = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, t)));
const shade = (c, f) => c.map((v) => Math.max(0, Math.min(1, v * f)));
const N = (x, y, z, f) => C.noise(x * f, y * f, z * f), F = (x, y, z, f, o) => C.fbm(x * f, y * f, z * f, o || 3);
const PAINT = {};
C.autoPaint = (tag, x, y, z, nx, ny, nz) => { const f = PAINT[tag]; return f ? f(x, y, z, nx, ny, nz) : [1, 0, 1]; };
// painted metal: a clear-coat sheen from above, slight orange-peel, road grime low down
function carPaint(c, x, y, z, ny) {
  c = mix(c, shade(c, 0.82), F(x, y, z, 3) * 0.6);
  c = mix(c, mix(c, [1, 1, 1], 0.5), Math.max(0, ny) * 0.12);
  c = c.map((v) => v * (1 + (N(x, y, z, 400) - 0.5) * 0.03));
  return mix(c, HEX('#5a5048'), Math.max(0, 0.5 - y) * 0.5 * (0.6 + F(x + 9, y, z, 10) * 0.8));
}
// car glass is painted in a KEY CYAN (equal green and blue, almost no red) that nothing else uses: the
// game finds it in the texture and renders it as see-through tinted glass, so drivers show. The key's
// brightness carries the sky reflection (t = 0 dark glass, 1 bright reflection)
const glassKey = (t) => { const v = 0.3 + 0.55 * Math.max(0, Math.min(1, t)); return [v * 0.06, v, v]; };
// strokes along a world polyline, from a view looking back along dir
function groove(pts, dir, r, s) { M.at(pts[pts.length >> 1], dir, 0.6); M.wstroke('crease', pts, r || 0.006, s || 0.45); }
function finishProp(o = {}) {
  M.joinAll();
  M.opts({ dyntopo: false, symmetryX: false, strokeSmoothing: 0, pressureRadius: false, pressureStrength: false, falloff: 'smooth', autoSmooth: 0.1 });
  if (typeof EXTRA_STROKES === 'function') EXTRA_STROKES();
  // painted metal is smooth: keep the crease darkening but do not lift ridges into pale rings
  C.bakeShading({ floor: o.floor === undefined ? 0 : o.floor, ao: o.ao || 0.8, light: o.light === undefined ? 2.5 : o.light, dark: o.dark === undefined ? 5 : o.dark });
  M.app.set('cavity', 0.1); M.app.set('matcap', 'white');
  M.app.set('bgTop', '#8a8f98'); M.app.set('bgBottom', '#3a3e45');
}
