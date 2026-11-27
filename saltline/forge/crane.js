/*
 * QUAYSIDE GANTRY CRANE — the four giants along the docks' quay.
 *
 * Subject:       the Docks' landmark; the player drives between its legs.
 * Reference:     a ship-to-shore container crane: four splayed legs on rail bogies joined by sill
 *                beams, a portal frame, a long boom reaching out over the water, a machinery
 *                house and an operator's cab under the boom, ladders, warning stripes.
 * Silhouette:    an A-frame of legs carrying a long horizontal boom with an apex frame on top.
 * Size:          18 m wide (x), 37 m tall, 52 m long (z, the boom over the water at +z).
 * Palette:       safety orange, grey machinery, black-and-yellow hazard stripes.
 * Triangles:     4,000 (--static).
 */
SEED = 2026;
PAINT.steel = (x, y, z) => {
  const stripe = y < 2.2 && Math.floor((y + x * 0.6 + z * 0.6) * 1.6) % 2 === 0;                   // hazard stripes at the feet
  if (stripe) return HEX('#1a1a1a');
  return mix(HEX('#e08a1a'), HEX('#8a4a12'), Math.max(0, F(x, y, z, 0.5) - 0.45) * 1.2 + (y < 3 ? 0.15 : 0));
};
PAINT.grey = (x, y, z) => mix(HEX('#a7aaae'), HEX('#6e7176'), N(x, y, z, 1.5) * 0.6);
PAINT.yellow = () => HEX('#e8c020');
PAINT.cab = (x, y, z, nx, ny) => (Math.abs(ny) < 0.5 ? mix(HEX('#1d2730'), HEX('#6a8296'), 0.4) : HEX('#d8d4ca'));
PAINT.cable = () => HEX('#2a2a2a');
const LEG = [[-8, -6], [8, -6], [-8, 6], [8, 6]];
T('steel', 0.15);
for (const [x, z] of LEG) LB([x, 0.6, z], [x * 0.92, 30, z * 0.92], 0.75, 0.62);             // the four legs
for (const z of [-6, 6]) LB([-8, 1.2, z], [8, 1.2, z], 0.5, 0.5);                             // sill beams
for (const x of [-8, 8]) { LB([x, 14, -6], [x, 14, 6], 0.4, 0.4); LB([x, 1.5, -6], [x * 0.95, 14, 6], 0.25, 0.25); }   // portal ties and braces
T('grey', 0.08);
for (const [x, z] of LEG) BX([x, 0.4, z], [1.0, 0.4, 1.6], 0.15);                            // rail bogies
// the boom: two box girders out over the water, the back-reach over the yard, an apex frame with stays
T('steel', 0.12);
for (const x of [-4.5, 4.5]) BX([x, 31, 4], [0.55, 1.1, 26], 0.2);
for (let z = -20; z <= 28; z += 6) LB([-4.5, 30.2, z], [4.5, 30.2, z], 0.18, 0.18);
for (const x of [-4.5, 4.5]) LB([x * 0.6, 31.5, -2], [0, 40, -2], 0.35, 0.3);               // the apex
for (const z of [26, -18]) for (const x of [-4.5, 4.5]) LB([0, 40, -2], [x, 32, z], 0.09, 0.09);   // forestays and backstays
T('grey', 0.12);
BX([0, 33.6, -14], [4.2, 2.2, 5], 0.3);                                            // the machinery house
T('cab', 0.06);
BX([0, 28.6, 8], [1.3, 1.1, 1.3], 0.15);                                           // the operator's cab under the boom
T('yellow', 0.03);
BX([0, 29.9, 8], [1.6, 0.1, 1.6], 0.05);                                           // the trolley it hangs from
T('cable', 0.01);
for (const x of [-0.8, 0.8]) LB([x, 29.4, 12], [x, 18, 12], 0.04, 0.04);           // hoist ropes
T('yellow', 0.05);
BX([0, 17.6, 12], [2.6, 0.35, 1.3], 0.1);                                          // the spreader
C.build(0.11, 1);
finishProp({ ao: 0.8, light: 1, dark: 3 });
