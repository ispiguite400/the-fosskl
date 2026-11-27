/*
 * MAREVA DELIVERY VAN — boxy panel vans that clog the island's streets.
 *
 * Subject:       traffic variety; slow, tall, heavy; great for blocking police in a chase.
 * Reference:     a generic short-nose panel van, no brand: a tall box body, a sloped bonnet,
 *                sliding side door, two rear doors, a roof rack.
 * Silhouette:    a tall box with a short nose; the roof rack.
 * Size:          5.0 m long, 2.0 m wide, 2.2 m tall; wheels separate (r 0.34, scaled 1.05).
 * Palette:       body KEY BLUE (re-tinted per van), dark glass, black trim, grey rack.
 * Triangles:     4,500 (--static).
 */
SEED = 5150;
const BODY = HEX('#2a5cae'), GLASS = HEX('#14181c'), TRIM = HEX('#1c1d1f');
const WHEELS = [[0.86, 0.36, 1.6], [-0.86, 0.36, 1.6], [0.86, 0.36, -1.55], [-0.86, 0.36, -1.55]];
PAINT.body = (x, y, z, nx, ny) => {
  // the windscreen and the cab's side windows; the cargo box is blind
  const cabSide = Math.abs(nx) > 0.5 && z > 1.0 && z < 1.75 && y > 1.25 && y < 1.85;
  const screen = nx * nx < 0.25 && ny < 0.8 && z > 1.6 && y > 1.25 && y < 1.95;
  if (cabSide || screen) return mix(GLASS, HEX('#6a8296'), Math.max(0, Math.min(1, (y - 1.25) * 1.2 + Math.max(0, ny) * 0.6)));
  if (Math.abs(nx) > 0.6 && Math.abs(z - 0.2) < 0.006 && y > 0.5 && y < 1.9) return HEX('#1a1a1a');     // the sliding door's seam
  return carPaint(BODY, x, y, z, ny);
};
PAINT.trim = (x, y, z) => mix(TRIM, HEX('#34363a'), N(x, y, z, 40) * 0.4);
PAINT.rack = () => HEX('#8a8d92');
PAINT.head = () => HEX('#f2f0e8');
PAINT.tail = () => HEX('#a3141b');
PAINT.under = () => HEX('#121212');
PAINT.plate = () => HEX('#e9e6da');

T('body', 0.07);
BX([0, 1.25, -0.4], [0.98, 0.78, 2.05], 0.12);                                      // the cargo box and cab
BX([0, 0.82, 2.0], [0.94, 0.36, 0.55], 0.14);                                       // the short nose
T('body', 0.0);
BX([0, 2.25, 2.25], [1.2, 0.7, 0.6], 0, [-40, 0, 0], { mode: 'subtract' });          // the sloped windscreen
BX([0, 1.62, 2.75], [1.2, 0.4, 0.3], 0, [-30, 0, 0], { mode: 'subtract' });          // the bonnet slope
for (const w of WHEELS) CY(w, 0.45, 0.3, 0.02, [0, 0, 90], { mode: 'subtract' });
T('under', 0.0);
BX([0, 0.34, 0.0], [0.86, 0.06, 2.2], 0.03);
T('body', 0.0);
BX([0, -0.46, 0], [2, 0.7, 4], 0, null, { mode: 'subtract' });
T('trim', 0.012);
BX([0, 0.48, 2.5], [0.95, 0.12, 0.09], 0.06);
BX([0, 0.48, -2.47], [0.95, 0.12, 0.08], 0.06);
for (const s of [-1, 1]) BX([0.99 * s, 0.6, 0.1], [0.02, 0.04, 1.6], 0.015);
T('head', 0.006);
for (const s of [-1, 1]) BX([0.68 * s, 0.9, 2.52], [0.18, 0.09, 0.04], 0.03);
T('tail', 0.006);
for (const s of [-1, 1]) BX([0.9 * s, 0.95, -2.46], [0.06, 0.2, 0.03], 0.02);
T('trim', 0.006);
BX([0, 0.98, 2.53], [0.42, 0.1, 0.03], 0.02);                                       // grille
T('plate', 0.003);
BX([0, 0.55, -2.56], [0.2, 0.05, 0.008], 0.005);
T('rack', 0.004);
for (const s of [-1, 1]) LB([0.8 * s, 2.1, -2.2], [0.8 * s, 2.1, 0.9], 0.02, 0.02);   // roof rack rails
for (let z = -2.1; z <= 0.9; z += 0.6) LB([-0.8, 2.1, z], [0.8, 2.1, z], 0.015, 0.015);
for (const s of [-1, 1]) for (const z of [-2.2, 0.9]) LB([0.8 * s, 2.03, z], [0.8 * s, 2.1, z], 0.02, 0.02);
T('body', 0.008);
for (const s of [-1, 1]) BX([1.03 * s, 1.55, 1.55], [0.06, 0.1, 0.05], 0.03, [0, 10 * s, 0]);   // mirrors
C.build(0.01, 1);
const EXTRA_STROKES = () => {
  for (const s of [-1, 1]) {
    groove([[0.99 * s, 0.45, 1.05], [0.99 * s, 1.2, 1.06], [0.99 * s, 1.9, 1.05]], [s, 0, 0], 0.008, 0.5);   // the cab door
    groove([[0.99 * s, 0.45, -0.7], [0.99 * s, 1.2, -0.7], [0.99 * s, 1.95, -0.7]], [s, 0, 0], 0.008, 0.5);
  }
  groove([[0, 0.45, -2.46], [0, 1.2, -2.47], [0, 1.95, -2.46]], [0, 0, -1], 0.008, 0.5);                    // the rear doors
};
finishProp({ light: 0.4, dark: 3 });
