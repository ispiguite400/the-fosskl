/*
 * K-7 COMPACT SMG — the crew's automatic, and the player's upgrade.
 *
 * Subject:       held in the hand in gunfights, close to the camera.
 * Reference:     a generic boxy compact sub-machine gun with a folded stock, no brand.
 * Silhouette:    a long receiver, a stubby barrel, a magazine forward of the pistol grip.
 * Size:          0.42 m long. The origin is the middle of the pistol grip; muzzle +Z, top +Y.
 * Triangles:     2,200 (--static).
 */
SEED = 77;
PAINT.recv = (x, y, z) => mix(HEX('#25272a'), HEX('#3c4045'), N(x, y, z, 160) * 0.5);
PAINT.poly = (x, y, z) => (N(x, y, z, 1400) > 0.55 ? HEX('#161616') : HEX('#262626'));
PAINT.steel = () => HEX('#73787e');
T('recv', 0.003);
BX([0, 0.05, 0.06], [0.02, 0.028, 0.15], 0.006);                                     // receiver
BX([0, 0.085, 0.03], [0.006, 0.01, 0.09], 0.003);                                    // top rail
T('steel', 0.002);
CY([0, 0.05, 0.25], 0.011, 0.04, 0.002, [90, 0, 0]);                                // barrel
CY([0, 0.05, 0.215], 0.018, 0.015, 0.004, [90, 0, 0]);                              // barrel nut
T('poly', 0.004);
BX([0, -0.03, -0.02], [0.015, 0.05, 0.02], 0.007, [-12, 0, 0]);                       // pistol grip
BX([0, -0.04, 0.1], [0.012, 0.075, 0.016], 0.004, [8, 0, 0]);                         // magazine
BX([0, 0.02, 0.17], [0.017, 0.022, 0.04], 0.008);                                    // fore-grip block
T('recv', 0.002);
TO([0, 0.005, 0.03], 0.02, 0.0035, [0, 0, 90]);                                      // trigger guard
T('steel', 0.002);
for (const s of [-1, 1]) LB([0.016 * s, 0.035, -0.09], [0.016 * s, 0.035, 0.05], 0.004, 0.004);   // folded stock arms
BX([0, 0.035, -0.095], [0.02, 0.022, 0.006], 0.004);                                 // butt plate
C.build(0.0016, 1);
finishProp({ ao: 0.6 });
