/*
 * WHEEL — shared by every car (scaled per car in the game), spun and steered by the game.
 *
 * Subject:       road wheel; four on every car, always on screen while driving.
 * Reference:     a 16-inch alloy with five spokes on a chunky tyre.
 * Size:          radius 0.34 m, width 0.22 m; centred on the origin, axle along X.
 * Detail budget: tread grooves, sidewall, spokes, lug nuts.
 * Triangles:     2,000 (--static).
 */
SEED = 7;
PAINT.tyre = (x, y, z) => {
  const r = Math.hypot(y, z);
  const tread = r > 0.325 && Math.abs(Math.sin(Math.atan2(y, z) * 36)) > 0.75 ? 0.6 : 1;
  return shade(mix(HEX('#1b1b1c'), HEX('#2e2d2b'), N(x, y, z, 50) * 0.6), tread);
};
PAINT.rim = (x, y, z) => mix(HEX('#c3c6ca'), HEX('#7c8088'), Math.max(0, 0.6 - Math.hypot(y, z) * 3) + N(x, y, z, 80) * 0.2);
PAINT.hub = () => HEX('#4a4d52');
T('tyre', 0.02);
CY([0, 0, 0], 0.34, 0.11, 0.05, [0, 0, 90]);
T('tyre', 0.0);
CY([0, 0, 0], 0.235, 0.2, 0.0, [0, 0, 90], { mode: 'subtract' });                   // the tyre's inner bore
// the rim: a dished barrel, five spokes, a hub with lug nuts (on the +X, outer face)
T('rim', 0.01);
CY([0.0, 0, 0], 0.238, 0.095, 0.015, [0, 0, 90]);
T('rim', 0.0);
CY([0.05, 0, 0], 0.215, 0.07, 0.01, [0, 0, 90], { mode: 'subtract' });              // dish the face
T('rim', 0.012);
for (let i = 0; i < 5; i++) {
  const a = i / 5 * PI * 2;
  LB([0.07, 0, 0], [0.065, Math.sin(a) * 0.21, Math.cos(a) * 0.21], 0.028, 0.02);
}
T('hub', 0.006);
CY([0.075, 0, 0], 0.055, 0.018, 0.01, [0, 0, 90]);
for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * PI * 2; E([0.092, Math.sin(a) * 0.035, Math.cos(a) * 0.035], [0.006, 0.007, 0.007]); }
C.build(0.004, 1);
const EXTRA_STROKES = () => {
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; groove([[0, Math.sin(a) * 0.345, Math.cos(a) * 0.345], [0, Math.sin(a + 0.3) * 0.345, Math.cos(a + 0.3) * 0.345]], [0, Math.sin(a), Math.cos(a)], 0.004, 0.3); }
};
finishProp();
