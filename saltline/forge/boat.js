/*
 * THE MARISOL ANNE — Teo's fishing boat, moored at Pier 3.
 *
 * Subject:       a hero prop: Teo's missions start beside it and his swap-in scene is on it.
 * Reference:     a small wooden-and-fibreglass inshore fishing boat: a white hull with a red
 *                boot stripe, a teal wheelhouse with windows, a mast, nets and floats on the
 *                aft deck, tyres hung as fenders.
 * Silhouette:    a sheer hull rising to the bow, the wheelhouse forward, the mast.
 * Size:          9 m long, 3 m wide; waterline at y = 0 (the game sets it on the sea).
 * Palette:       white, red, teal, weathered wood; ACCENT the orange floats.
 * Triangles:     4,000 (--static).
 */
SEED = 1952;
PAINT.hull = (x, y, z) => {
  const t = y < 0.25 ? HEX('#9a1f1f') : y < 0.35 ? HEX('#1a1a1a') : HEX('#ece8de');                // antifouling, a boot stripe, white topsides
  const name = Math.abs(Math.abs(x) - 1.45) < 0.05 && y > 0.85 && y < 1.0 && z > 2.2 && z < 3.2 && N(x, y, z, 200) > 0.45;
  return mix(name ? HEX('#26304a') : t, HEX('#6a5a40'), Math.max(0, F(x, y, z, 3) - 0.6) * 0.8 + Math.max(0, 0.6 - y) * 0.15);
};
PAINT.deck = (x, y, z) => { const plank = Math.abs(Math.sin(x * 34)) > 0.93 ? 0.7 : 1; return shade(mix(HEX('#a07a52'), HEX('#7a5a3a'), N(x, y, z, 12) * 0.6), plank); };
PAINT.house = (x, y, z, nx, ny) => {
  if (y > 2.15 && y < 2.55 && Math.abs(ny) < 0.5) return mix(HEX('#14181c'), HEX('#6a8296'), (y - 2.15) * 2);   // windows
  return mix(HEX('#2a8a8a'), HEX('#1a5a5a'), N(x, y, z, 6) * 0.5);
};
PAINT.mast = () => HEX('#d8d4ca');
PAINT.net = (x, y, z) => ((Math.abs(Math.sin(x * 120)) > 0.85 || Math.abs(Math.sin(z * 120)) > 0.85) ? HEX('#2a3a2a') : HEX('#4a6a4a'));
PAINT.float = () => HEX('#f08a1a');
PAINT.tyre = () => HEX('#1a1a1a');

// the hull: an ellipsoid cut flat on deck, with a sheer that rises to the bow
T('hull', 0.1);
E([0, 0.75, 0.2], [1.5, 1.0, 4.6]);
E([0, 1.0, 3.0], [1.2, 0.9, 1.6]);                                                  // the flared bow
T('hull', 0.0);
BX([0, 3.0, 0], [3, 1.8, 6], 0, [-3, 0, 0], { mode: 'subtract' });                   // the deck line, higher at the bow
BX([0, -1.5, 0], [3, 1.5, 6], 0, null, { mode: 'subtract' });                        // nothing below the keel line
T('deck', 0.0);
E([0, 1.15, 0.2], [1.38, 0.1, 4.4], null, {});                                      // the deck
T('hull', 0.006);
TO([0, 1.2, 0.2], 1.0, 0.04, [0, 0, 0]);
// the wheelhouse forward, the mast, the aft deck gear
T('house', 0.02);
BX([0, 1.85, 1.3], [0.85, 0.72, 0.9], 0.08);
T('house', 0.01);
BX([0, 2.62, 1.3], [0.95, 0.06, 1.0], 0.04);                                         // its roof
T('mast', 0.004);
LB([0, 2.6, 1.0], [0, 6.0, 1.0], 0.07, 0.05);
LB([0, 4.6, 1.0], [0, 4.3, -2.6], 0.035, 0.03);                                      // the derrick boom
T('net', 0.02);
E([0.4, 1.32, -2.2], [0.7, 0.25, 0.9]);                                              // nets piled on the aft deck
T('float', 0.004);
for (let i = 0; i < 9; i++) E([R(-0.4, 1.0), 1.5 + R(0, 0.15), R(-3, -1.5)], [0.09, 0.09, 0.09]);
T('tyre', 0.004);
for (const z of [-2, 0, 2]) TO([1.52, 0.8, z], 0.2, 0.07, [0, 0, 90]);               // fenders on the pier side
C.build(0.012, 1);
finishProp({ ao: 0.9 });
