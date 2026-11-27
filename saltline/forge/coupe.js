/*
 * VELA GT — a low two-door sports coupé: the fast car the island's racers chase.
 *
 * Subject:       a prize car; the player stares at its back at 200 km/h.
 * Reference:     a generic modern GT, no brand: long hood, cab set back, fastback, ducktail spoiler.
 * Silhouette:    a wedge with big haunches over the rear wheels.
 * Size:          4.5 m long, 1.92 m wide, 1.2 m tall; wheels separate (r 0.34, scaled 1.05).
 * Detail budget: intakes, lights, haunches, the spoiler.
 * Palette:       body KEY BLUE (re-tinted by the game), dark glass, carbon trim, red tails.
 * Triangles:     4,000 (--static).
 */
SEED = 911;
const BODY = HEX('#2a5cae'), GLASS = HEX('#121518'), CARBON = HEX('#17181a');
const WHEELS = [[0.82, 0.34, 1.38], [-0.82, 0.34, 1.38], [0.84, 0.35, -1.32], [-0.84, 0.35, -1.32]];
PAINT.body = (x, y, z, nx, ny) => {
  const pillar = Math.abs(nx) > 0.5 && (z > 0.55 || z < -1.0);
  if (y > 0.86 && y < 1.2 && Math.abs(ny) < 0.85 && z < 0.95 && z > -1.35 && !pillar) return mix(GLASS, HEX('#6a8296'), Math.max(0, Math.min(1, (y - 0.86) * 2 + Math.max(0, ny) * 0.6)));
  return carPaint(BODY, x, y, z, ny);
};
PAINT.carbon = (x, y, z) => (((Math.floor(x * 120) + Math.floor(z * 120)) & 1) ? CARBON : HEX('#24262a'));
PAINT.head = (x, y, z) => mix(HEX('#f2f0ea'), HEX('#bfcad2'), N(x, y, z, 80));
PAINT.tail = () => HEX('#b3121c');
PAINT.intake = () => HEX('#0b0b0c');
PAINT.under = () => HEX('#111111');

T('body', 0.07);
BX([0, 1.0, -0.35], [0.74, 0.2, 0.95], 0.18);                                       // the canopy
T('body', 0.0);
BX([0, 1.3, 0.86], [1, 0.4, 0.6], 0, [-64, 0, 0], { mode: 'subtract' });            // very raked windscreen
BX([0, 1.36, -1.85], [1, 0.45, 0.9], 0, [68, 0, 0], { mode: 'subtract' });          // fastback
BX([0, 1.38, -0.3], [1, 0.2, 2], 0, null, { mode: 'subtract' });
T('body', 0.09);
BX([0, 0.6, 0.0], [0.9, 0.22, 2.22], 0.15);
E([0, 0.72, 1.45], [0.8, 0.13, 0.85]);                                              // long low hood
for (const s of [-1, 1]) E([0.78 * s, 0.72, -1.25], [0.2, 0.2, 0.7]);               // rear haunches
E([0, 0.8, -1.8], [0.78, 0.12, 0.45]);                                              // the tail
T('body', 0.0);
for (const w of WHEELS) CY(w, 0.42, 0.3, 0.02, [0, 0, 90], { mode: 'subtract' });
T('under', 0.0);
BX([0, 0.3, 0.0], [0.82, 0.05, 2.0], 0.03);
T('body', 0.0);
BX([0, -0.47, 0], [2, 0.7, 4], 0, null, { mode: 'subtract' });
// splitter, intakes, side scoops, lights, spoiler, mirrors, exhausts
T('carbon', 0.008);
BX([0, 0.36, 2.2], [0.86, 0.025, 0.12], 0.02);
BX([0, 0.38, -2.2], [0.7, 0.05, 0.07], 0.03);                                       // diffuser
T('intake', 0.006);
BX([0, 0.5, 2.24], [0.5, 0.07, 0.04], 0.03);
for (const s of [-1, 1]) BX([0.62 * s, 0.48, 2.2], [0.14, 0.06, 0.05], 0.03);
for (const s of [-1, 1]) BX([0.92 * s, 0.6, -0.55], [0.03, 0.08, 0.25], 0.03, [0, 0, 0]);   // side scoops
T('head', 0.006);
for (const s of [-1, 1]) BX([0.58 * s, 0.68, 2.14], [0.24, 0.035, 0.08], 0.02, [8, -18 * s, 0]);
T('tail', 0.005);
BX([0, 0.8, -2.22], [0.76, 0.025, 0.03], 0.012);                                    // full-width light bar
T('body', 0.01);
BX([0, 0.93, -2.0], [0.72, 0.015, 0.14], 0.01, [-8, 0, 0]);                         // ducktail spoiler
for (const s of [-1, 1]) BX([0.84 * s, 0.92, 0.58], [0.08, 0.04, 0.06], 0.03, [0, 16 * s, 0]);
T('carbon', 0.004);
for (const s of [-1, 1]) CY([0.35 * s, 0.4, -2.25], 0.045, 0.05, 0.01, [90, 0, 0]);
C.build(0.009, 1);
const EXTRA_STROKES = () => {
  for (const s of [-1, 1]) {
    groove([[0.91 * s, 0.4, 0.45], [0.92 * s, 0.68, 0.48], [0.9 * s, 0.86, 0.5]], [s, 0, 0], 0.007, 0.5);
    groove([[0.91 * s, 0.4, -0.75], [0.92 * s, 0.68, -0.78], [0.88 * s, 0.86, -0.8]], [s, 0, 0], 0.007, 0.5);
  }
  groove([[-0.7, 0.83, 0.92], [0, 0.86, 0.95], [0.7, 0.83, 0.92]], [0, 1, 0.3], 0.006, 0.5);
};
finishProp({ light: 0.4, dark: 3 });
