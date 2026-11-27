/*
 * PLAZA FOUNTAIN — the tiered stone fountain at the centre of every park.
 *
 * Subject:       a set piece the player walks right up to in the parks.
 * Reference:     a carved limestone fountain: a wide round basin with a moulded rim, a fluted
 *                pedestal, a scalloped upper bowl, a small top bowl and a pineapple finial,
 *                water standing in the basin.
 * Silhouette:    stacked bowls narrowing upward.
 * Size:          14 m across the basin (matching the park's plaza), 4.2 m tall.
 * Palette:       warm limestone, weathered grey, teal water.
 * Triangles:     2,500 (--static).
 */
SEED = 404;
PAINT.stone = (x, y, z) => mix(HEX('#d8cdb4'), HEX('#8f8676'), F(x, y, z, 1.2) * 0.7 + Math.max(0, 0.4 - y) * 0.6);
PAINT.water = (x, y, z) => mix(HEX('#2f7f86'), HEX('#7fc0c4'), N(x, y, z, 2) * 0.6);
T('stone', 0.08);
CY([0, 0.35, 0], 6.8, 0.35, 0.12);                                                 // basin floor
TO([0, 0.75, 0], 6.6, 0.32, [0, 0, 0]);                                            // moulded rim
T('water', 0.05);
CY([0, 0.55, 0], 6.3, 0.08, 0.04);                                                 // standing water
T('stone', 0.1);
LB([0, 0.5, 0], [0, 2.4, 0], 0.75, 0.5);                                           // pedestal
for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; LB([Math.cos(a) * 0.62, 0.7, Math.sin(a) * 0.62], [Math.cos(a) * 0.42, 2.3, Math.sin(a) * 0.42], 0.12, 0.08); }   // fluting
E([0, 2.55, 0], [2.4, 0.38, 2.4]);                                                 // upper bowl
T('stone', 0.0);
E([0, 2.75, 0], [2.15, 0.3, 2.15], null, { mode: 'subtract' });
T('stone', 0.04);
for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; E([Math.cos(a) * 2.35, 2.7, Math.sin(a) * 2.35], [0.35, 0.16, 0.35]); }   // scalloped lip
T('water', 0.03);
CY([0, 2.62, 0], 2.05, 0.04, 0.02);
T('stone', 0.06);
LB([0, 2.6, 0], [0, 3.5, 0], 0.32, 0.22);
E([0, 3.55, 0], [0.8, 0.16, 0.8]);                                                 // top bowl
E([0, 3.95, 0], [0.22, 0.32, 0.22]);                                               // the finial
C.build(0.02, 1);
finishProp({ ao: 0.9, light: 1.5 });
