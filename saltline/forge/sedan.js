/*
 * MAREVA SEDAN — the most common car on the island's roads (traffic, taxis, the player's first ride).
 *
 * Subject:       a mid-size four-door saloon; the player drives it for hours, camera 5 m behind.
 * Reference:     a generic 2000s family saloon, no brand: soft wedge, upright cabin, wraparound lights.
 * Silhouette:    three boxes (hood, cabin, trunk) with a raked windscreen and a short trunk.
 * Size:          4.6 m long, 1.8 m wide, 1.45 m tall; wheels separate (wheel.js), r 0.34.
 * Detail budget: lights, grille, door shut-lines, mirrors, bumpers, plates.
 * Palette:       body KEY BLUE (the game re-tints this hue per car), dark glass, black trim,
 *                chrome, red tails, amber indicators.
 * Triangles:     4,000 (--static).
 */
SEED = 4601;
const BODY = HEX('#2a5cae'), GLASS = HEX('#15191d'), TRIM = HEX('#1e1f21'), CHROME = HEX('#b8bcc2');
const WHEELS = [[0.79, 0.34, 1.42], [-0.79, 0.34, 1.42], [0.79, 0.34, -1.36], [-0.79, 0.34, -1.36]];
PAINT.body = (x, y, z, nx, ny) => {
  // the glasshouse, leaving the A, B and C pillars and the roof in body colour
  const pillar = (Math.abs(nx) > 0.5 && (Math.abs(z + 0.22) < 0.05 || z > 0.62 || z < -1.2)) || (Math.abs(nx) < 0.5 && Math.abs(x) > 0.64);
  if (y > 1.0 && y < 1.42 && Math.abs(ny) < 0.82 && !pillar) return glassKey(clamp01((y - 1.0) * 1.6 + Math.max(0, ny) * 0.6));
  if (y > 0.97 && y < 1.0 && Math.abs(nx) > 0.5 && z > -1.4 && z < 0.95) return CHROME;                  // window trim, on the cabin's sides only (not round the hood bulge)
  return carPaint(BODY, x, y, z, ny);
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
PAINT.trim = (x, y, z) => mix(TRIM, HEX('#34363a'), N(x, y, z, 40) * 0.4);
PAINT.chrome = () => CHROME;
PAINT.head = (x, y, z) => (Math.abs(x) > 0.66 ? HEX('#e0a43a') : mix(HEX('#f4f1e6'), HEX('#c9d2d8'), N(x, y, z, 60)));
PAINT.tail = (x, y, z) => (Math.abs(x) < 0.5 ? HEX('#e8e4dc') : HEX('#a3141b'));
PAINT.grille = (x, y, z) => (Math.abs(Math.sin(y * 260)) > 0.6 ? HEX('#0e0f10') : HEX('#3a3c40'));
PAINT.plate = (x, y) => (Math.abs(y - 0.52) < 0.012 ? HEX('#22314a') : HEX('#e9e6da'));
PAINT.under = () => HEX('#121212');

// 1. the cabin first, so the windscreen and rear-window cuts only shape the cabin
T('body', 0.06);
BX([0, 1.18, -0.25], [0.76, 0.3, 1.2], 0.16);
T('body', 0.0);
BX([0, 1.45, 1.15], [1, 0.5, 0.6], 0, [-58, 0, 0], { mode: 'subtract' });          // raked windscreen
BX([0, 1.45, -1.62], [1, 0.5, 0.6], 0, [52, 0, 0], { mode: 'subtract' });          // rear window
BX([0, 1.67, -0.25], [1, 0.2, 2], 0, null, { mode: 'subtract' });                   // the roof line
// 2. the lower body: hood, flanks, trunk, with a soft shoulder line
T('body', 0.08);
BX([0, 0.66, 0.02], [0.89, 0.3, 2.28], 0.14);
E([0, 0.86, 1.7], [0.82, 0.14, 0.62]);                                             // hood crown
E([0, 0.88, -1.78], [0.8, 0.12, 0.45]);                                            // trunk lid
T('body', 0.02);
for (const s of [-1, 1]) LB([0.885 * s, 0.86, 2.0], [0.885 * s, 0.88, -2.05], 0.03, 0.03);   // the shoulder crease
// 3. wheel arches cut out, with lips
T('body', 0.0);
for (const w of WHEELS) CY(w, 0.43, 0.3, 0.02, [0, 0, 90], { mode: 'subtract' });
T('under', 0.0);
BX([0, 0.3, 0.02], [0.8, 0.06, 2.0], 0.03);                                         // floor pan
T('body', 0.0);
BX([0, -0.48, 0], [2, 0.7, 4], 0, null, { mode: 'subtract' });                     // nothing below the sills
// 4. bumpers, grille, lights, mirrors, handles, plates
T('trim', 0.01);
BX([0, 0.47, 2.27], [0.86, 0.11, 0.08], 0.06);                                     // front bumper
BX([0, 0.47, -2.29], [0.86, 0.11, 0.08], 0.06);                                    // rear bumper
for (const s of [-1, 1]) BX([0.9 * s, 0.55, 0.05], [0.02, 0.035, 1.2], 0.015);      // side rubbing strips
T('grille', 0.006);
BX([0, 0.68, 2.3], [0.42, 0.075, 0.03], 0.02);
T('head', 0.006);
for (const s of [-1, 1]) BX([0.62 * s, 0.74, 2.27], [0.2, 0.06, 0.05], 0.035, [0, -14 * s, 0]);
T('tail', 0.006);
for (const s of [-1, 1]) BX([0.68 * s, 0.82, -2.27], [0.18, 0.07, 0.04], 0.03, [0, 12 * s, 0]);
BX([0, 0.82, -2.29], [0.42, 0.03, 0.02], 0.012);                                    // reflector strip between the tails
T('plate', 0.003);
BX([0, 0.52, 2.355], [0.2, 0.05, 0.008], 0.005);
BX([0, 0.62, -2.37], [0.2, 0.05, 0.008], 0.005);
T('body', 0.008);
for (const s of [-1, 1]) {
  BX([0.86 * s, 1.02, 0.78], [0.08, 0.045, 0.06], 0.03, [0, 14 * s, 0]);           // mirrors
  T('chrome', 0.003);
  for (const z of [0.25, -0.75]) BX([0.895 * s, 0.86, z], [0.012, 0.012, 0.06], 0.008);   // door handles
  T('body', 0.008);
}
C.build(0.009, 1);

// door shut-lines, the hood and trunk seams
const EXTRA_STROKES = () => {
  for (const s of [-1, 1]) {
    const d = [s, 0, 0];
    for (const z of [0.58, -0.38, -1.12]) groove([[0.9 * s, 0.38, z], [0.9 * s, 0.7, z + 0.02], [0.89 * s, 0.94, z + 0.03]], d, 0.007, 0.5);
    groove([[0.88 * s, 0.94, 0.58], [0.89 * s, 0.94, -1.12]], d, 0.006, 0.35);
  }
  groove([[-0.75, 0.93, 1.12], [0, 0.95, 1.14], [0.75, 0.93, 1.12]], [0, 1, 0.3], 0.006, 0.5);       // hood seam
  groove([[-0.72, 0.93, -1.45], [0, 0.95, -1.46], [0.72, 0.93, -1.45]], [0, 1, -0.3], 0.006, 0.5);    // trunk seam
};
finishProp({ light: 0.4, dark: 3 });
