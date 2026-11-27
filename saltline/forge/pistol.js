/*
 * P9 COMPACT — the sidearm every protagonist starts with; the police carry it too.
 *
 * Subject:       held in the hand in every gunfight, close to the third-person camera.
 * Reference:     a generic polymer-frame compact pistol, no brand.
 * Silhouette:    a slab slide over a frame, a raked grip, a trigger guard.
 * Size:          0.19 m long. The origin is the middle of the grip, where the hand closes;
 *                the muzzle points +Z, the sights +Y.
 * Detail budget: slide serrations, sights, trigger, the grip texture.
 * Triangles:     2,000 (--static).
 */
SEED = 9;
PAINT.slide = (x, y, z) => {
  const serr = z < -0.0 && z > -0.035 && Math.abs(Math.sin(z * 900)) > 0.7 && Math.abs(x) > 0.011 ? 0.55 : 1;
  return shade(mix(HEX('#2c2e31'), HEX('#4a4e54'), N(x, y, z, 300) * 0.4), serr);
};
PAINT.frame = (x, y, z) => mix(HEX('#1d1e1f'), HEX('#2a2b2c'), N(x, y, z, 200));
PAINT.grip = (x, y, z) => (N(x, y, z, 1600) > 0.55 ? HEX('#141414') : HEX('#2a2a2a'));
PAINT.steel = () => HEX('#80848a');
PAINT.dot = () => HEX('#e8f0d8');
T('slide', 0.002);
BX([0, 0.035, 0.05], [0.0135, 0.0155, 0.095], 0.004);                               // slide
T('steel', 0.001);
CY([0, 0.035, 0.146], 0.0068, 0.004, 0.001, [90, 0, 0]);                            // muzzle
T('frame', 0.003);
BX([0, 0.012, 0.06], [0.0125, 0.01, 0.075], 0.004);                                 // frame / dust cover
T('grip', 0.004);
BX([0, -0.035, -0.012], [0.0145, 0.05, 0.022], 0.007, [-14, 0, 0]);                  // raked grip
T('frame', 0.002);
TO([0, -0.008, 0.035], 0.019, 0.0035, [0, 0, 90]);                                   // trigger guard
T('steel', 0.002);
BX([0, -0.004, 0.028], [0.003, 0.012, 0.003], 0.002, [-10, 0, 0]);                   // trigger
T('slide', 0.001);
BX([0, 0.053, 0.135], [0.0025, 0.0035, 0.004], 0.001);                              // front sight
BX([0, 0.053, -0.035], [0.009, 0.0035, 0.004], 0.001);                              // rear sight
T('dot', 0.0005);
E([0, 0.056, 0.137], [0.0012, 0.0012, 0.0012]);
C.build(0.0012, 1);
finishProp({ ao: 0.6 });
