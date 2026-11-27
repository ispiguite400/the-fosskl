/*
 * FARO CHICA — the lighthouse on Isla Chica's eastern point.
 *
 * Subject:       a landmark the camera frames: seen from the bridge, the beach and the whole east.
 * Reference:     a tapered white masonry tower with three red bands, a balcony gallery, a glazed
 *                lantern room under a red dome, a door at the foot, on a rough stone plinth.
 * Silhouette:    the taper, the gallery's flare, the dome and its finial.
 * Size:          36 m tall, 9 m across the plinth.
 * Palette:       white, signal red, iron black, grey stone.
 * Triangles:     3,000 (--static).
 */
SEED = 36;
PAINT.tower = (x, y, z) => {
  const red = (y > 7 && y < 10) || (y > 16.5 && y < 19.5) || (y > 26 && y < 28.5);
  const win = Math.abs(Math.atan2(x, z) - 0.3) < 0.05 && (Math.abs(y - 13) < 0.7 || Math.abs(y - 22.5) < 0.7);
  if (win) return HEX('#1a2228');
  const c = red ? HEX('#b3262b') : HEX('#efebe2');
  return mix(c, HEX('#8a8378'), Math.max(0, F(x, y * 0.3, z, 0.4) - 0.55) * 0.9 + Math.max(0, 2 - y) * 0.2);
};
PAINT.stone = (x, y, z) => mix(HEX('#8d877c'), HEX('#5e5a52'), F(x, y, z, 1.5) * 0.9);
PAINT.iron = () => HEX('#1d1e20');
PAINT.glass = (x, y, z) => mix(HEX('#e8d9a0'), HEX('#9fb5c2'), (Math.sin(Math.atan2(x, z) * 8) * 0.5 + 0.5) * 0.6);
PAINT.dome = (x, y, z) => mix(HEX('#a3262b'), HEX('#6a1a1d'), N(x, y, z, 2) * 0.5);
PAINT.door = () => HEX('#3a2a1e');
T('stone', 0.4);
CY([0, 1.0, 0], 4.6, 1.1, 0.6);                                                    // the plinth
for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; E([Math.cos(a) * 4.4, 0.6, Math.sin(a) * 4.4], [R(0.8, 1.4), R(0.6, 1.1), R(0.8, 1.4)]); }   // rough boulders round it
T('tower', 0.3);
LB([0, 1.8, 0], [0, 30, 0], 3.8, 2.5);                                             // the tapered tower
T('door', 0.05);
BX([0, 3.2, 3.6], [0.7, 1.3, 0.3], 0.1, [-4, 0, 0]);
T('iron', 0.1);
CY([0, 30.2, 0], 3.4, 0.25, 0.1);                                                  // the gallery floor, flaring out
TO([0, 31.3, 0], 3.3, 0.06, [0, 0, 0]);                                            // its railing
for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; LB([Math.cos(a) * 3.3, 30.4, Math.sin(a) * 3.3], [Math.cos(a) * 3.3, 31.3, Math.sin(a) * 3.3], 0.05, 0.05); }
T('glass', 0.05);
CY([0, 32, 0], 1.9, 1.4, 0.1);                                                     // the lantern room
T('iron', 0.04);
for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; LB([Math.cos(a) * 1.95, 30.6, Math.sin(a) * 1.95], [Math.cos(a) * 1.95, 33.4, Math.sin(a) * 1.95], 0.07, 0.07); }   // glazing bars
T('dome', 0.15);
E([0, 33.5, 0], [2.2, 1.6, 2.2]);
T('dome', 0.0);
BX([0, 32.6, 0], [3, 0.8, 3], 0, null, { mode: 'subtract' });                      // the dome is a cap: cut it at the lantern top
T('iron', 0.05);
LB([0, 34.8, 0], [0, 36.2, 0], 0.12, 0.05);                                        // finial
E([0, 35.3, 0], [0.25, 0.25, 0.25]);
C.build(0.05, 1);
finishProp({ ao: 0.8, light: 1.2, dark: 3 });
