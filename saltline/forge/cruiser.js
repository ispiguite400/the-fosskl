/*
 * MAREVA POLICE CRUISER — the patrol car that chases the player.
 *
 * Subject:       the main pursuer; often right behind the player at speed.
 * Reference:     a full-size saloon in a black-and-white island-police livery with a blue stripe,
 *                a light bar, a push bar, a spotlight. No real force's markings.
 * Silhouette:    the sedan's three boxes plus the light bar and the push bar.
 * Size:          4.8 m long, 1.86 m wide, 1.6 m tall with the bar.
 * Palette:       black, white, a sky-blue stripe; red and blue lenses.
 * Triangles:     4,200 (--static).
 */
SEED = 112;
const WHITE = HEX('#e9e9e6'), BLACK = HEX('#121314'), STRIPE = HEX('#4f9fd6'), GLASS = HEX('#14181c');
const WHEELS = [[0.8, 0.34, 1.48], [-0.8, 0.34, 1.48], [0.8, 0.34, -1.42], [-0.8, 0.34, -1.42]];
PAINT.body = (x, y, z, nx, ny) => {
  const pillar = (Math.abs(nx) > 0.5 && (Math.abs(z + 0.25) < 0.05 || z > 0.64 || z < -1.25)) || (Math.abs(nx) < 0.5 && Math.abs(x) > 0.64);
  if (y > 1.0 && y < 1.43 && Math.abs(ny) < 0.82 && !pillar) return mix(GLASS, HEX('#6a8296'), Math.max(0, Math.min(1, (y - 1.0) * 1.6 + Math.max(0, ny) * 0.6)));
  // white doors and roof, black hood, trunk and lower body, a blue stripe along the doors
  const door = Math.abs(z) < 1.05 && y > 0.5;
  if (door && Math.abs(y - 0.72) < 0.035 && Math.abs(x) > 0.6) return carPaint(STRIPE, x, y, z, ny);
  const white = (door && y < 1.0) || y > 1.4 || (y > 1.0 && Math.abs(nx) > 0.5);
  return carPaint(white ? WHITE : BLACK, x, y, z, ny);
};
PAINT.trim = (x, y, z) => mix(HEX('#1d1e20'), HEX('#33353a'), N(x, y, z, 40) * 0.4);
PAINT.bar = (x) => (x > 0.06 ? HEX('#1c4fd8') : x < -0.06 ? HEX('#d81c24') : HEX('#d9d9d9'));
PAINT.head = () => HEX('#f2f0e8');
PAINT.tail = () => HEX('#a3141b');
PAINT.chrome = () => HEX('#a9adb3');
PAINT.under = () => HEX('#121212');
PAINT.plate = () => HEX('#e9e6da');

T('body', 0.06);
BX([0, 1.19, -0.28], [0.77, 0.3, 1.25], 0.16);
T('body', 0.0);
BX([0, 1.46, 1.18], [1, 0.5, 0.6], 0, [-58, 0, 0], { mode: 'subtract' });
BX([0, 1.46, -1.7], [1, 0.5, 0.6], 0, [52, 0, 0], { mode: 'subtract' });
BX([0, 1.68, -0.28], [1, 0.2, 2], 0, null, { mode: 'subtract' });
T('body', 0.08);
BX([0, 0.67, 0.02], [0.91, 0.3, 2.38], 0.14);
E([0, 0.87, 1.78], [0.84, 0.14, 0.64]);
E([0, 0.89, -1.86], [0.82, 0.12, 0.47]);
T('body', 0.0);
for (const w of WHEELS) CY(w, 0.43, 0.3, 0.02, [0, 0, 90], { mode: 'subtract' });
T('under', 0.0);
BX([0, 0.3, 0.02], [0.82, 0.06, 2.1], 0.03);
T('body', 0.0);
BX([0, -0.48, 0], [2, 0.7, 4], 0, null, { mode: 'subtract' });
// the light bar on the roof, the push bar, bumpers, lights, spotlight
T('bar', 0.006);
BX([0, 1.53, -0.15], [0.6, 0.05, 0.14], 0.035);
T('trim', 0.006);
BX([0, 1.475, -0.15], [0.56, 0.02, 0.1], 0.01);                                     // its mount
T('trim', 0.012);
BX([0, 0.47, 2.37], [0.88, 0.11, 0.08], 0.06);
BX([0, 0.47, -2.4], [0.88, 0.11, 0.08], 0.06);
for (const s of [-1, 1]) LB([0.42 * s, 0.38, 2.5], [0.42 * s, 0.86, 2.5], 0.035, 0.035);   // push bar uprights
LB([-0.45, 0.82, 2.5], [0.45, 0.82, 2.5], 0.03, 0.03);
LB([-0.45, 0.5, 2.52], [0.45, 0.5, 2.52], 0.03, 0.03);
T('head', 0.006);
for (const s of [-1, 1]) BX([0.63 * s, 0.75, 2.37], [0.2, 0.06, 0.05], 0.035, [0, -14 * s, 0]);
T('tail', 0.006);
for (const s of [-1, 1]) BX([0.69 * s, 0.83, -2.37], [0.18, 0.07, 0.04], 0.03, [0, 12 * s, 0]);
T('chrome', 0.004);
CY([-0.86, 1.04, 0.78], 0.05, 0.05, 0.01, [90, 0, 0]);                             // the A-pillar spotlight
T('plate', 0.003);
BX([0, 0.62, -2.47], [0.2, 0.05, 0.008], 0.005);
T('body', 0.008);
for (const s of [-1, 1]) BX([0.88 * s, 1.03, 0.82], [0.08, 0.045, 0.06], 0.03, [0, 14 * s, 0]);
C.build(0.009, 1);
const EXTRA_STROKES = () => {
  for (const s of [-1, 1]) for (const z of [0.6, -0.4, -1.18]) groove([[0.92 * s, 0.38, z], [0.92 * s, 0.7, z + 0.02], [0.91 * s, 0.95, z + 0.03]], [s, 0, 0], 0.007, 0.5);
  groove([[-0.77, 0.94, 1.16], [0, 0.96, 1.18], [0.77, 0.94, 1.16]], [0, 1, 0.3], 0.006, 0.5);
};
finishProp({ light: 0.4, dark: 3 });
