/*
 * ALTO OBSERVATORY — the white dome on the summit of the Alto Hills, with its radio mast.
 *
 * Subject:       a landmark; the hill road climbs to it, and it is on the skyline from the city.
 * Reference:     a round drum building with a metal dome split by a shutter slot, a low annex with
 *                a door and windows, steps; beside it a tall red-and-white radio mast with guy lines.
 * Silhouette:    the dome against the sky; the mast like a needle.
 * Size:          the drum 16 m across, the dome 15 m high; the mast 55 m.
 * Palette:       white render, silver dome, dark slot, red-and-white mast.
 * Triangles:     4,000 (--static).
 */
SEED = 1215;
PAINT.drum = (x, y, z) => mix(HEX('#ebe6da'), HEX('#a39d90'), Math.max(0, F(x, y * 0.4, z, 0.6) - 0.5) + Math.max(0, 1.5 - y) * 0.15);
PAINT.dome = (x, y, z, nx, ny) => mix(HEX('#d8dadc'), HEX('#8f9398'), (1 - Math.max(0, ny)) * 0.5 + N(x, y, z, 3) * 0.2);
PAINT.slot = () => HEX('#16181b');
PAINT.window = (x, y, z) => mix(HEX('#1d2730'), HEX('#6a8296'), (y - 2) * 0.5);
PAINT.door = () => HEX('#3a4a5a');
PAINT.mast = (x, y) => (Math.floor(y / 5.5) % 2 ? HEX('#e8e6e0') : HEX('#c0282b'));
PAINT.light = () => HEX('#ff3a2a');
// the observatory. Order matters: a cut acts on everything built so far, so the dome is made and cut
// first (halved, then the shutter slot cut into it), and only then the drum and annex are added
T('dome', 0.2);
E([0, 8, 0], [7.8, 7.2, 7.8]);
T('dome', 0.0);
BX([0, 3, 0], [9, 5, 9], 0, null, { mode: 'subtract' });                            // keep the upper half
T('slot', 0.06);
BX([0, 12.5, 3.6], [0.95, 4.2, 3.2], 0.15, [38, 0, 0], { mode: 'subtract' });       // the shutter slot, cut in (its walls take the dark paint)
T('drum', 0.15);
CY([0, 4, 0], 8, 4.05, 0.4);
TO([0, 8.05, 0], 7.95, 0.22, [0, 0, 0]);                                           // the ring the dome turns on
T('drum', 0.12);
BX([0, 2.5, 9], [5, 2.5, 3.2], 0.3);                                               // the annex
BX([0, 0.3, 12.6], [3, 0.3, 1.2], 0.1);                                            // steps
T('door', 0.03);
BX([0, 1.6, 12.25], [0.9, 1.5, 0.08], 0.05);
T('window', 0.03);
for (const x of [-3, 3]) BX([x, 2.8, 12.25], [1.0, 0.7, 0.08], 0.05);
for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; if (Math.abs(a - PI / 2) < 0.6) continue; BX([Math.cos(a) * 8.02, 4.5, Math.sin(a) * 8.02], [0.08, 0.9, 0.7], 0.05, [0, -a * 180 / PI, 0]); }
C.build(0.07, 1);
// the mast: its own piece, with its own (coarser) grid
{
  const Mo = C.newObject('Mast');
  T('mast', 0.02);
  LB([0, 0, -21], [0, 55, -21], 0.55, 0.3);
  for (let y = 6; y < 54; y += 6) TO([0, y, -21], 0.6 - y * 0.005, 0.08, [0, 0, 0]);       // lattice rings
  T('light', 0.02);
  E([0, 55.4, -21], [0.4, 0.4, 0.4]);
  T('mast', 0.01);
  for (const [gx, gz] of [[14, -14], [-14, -14], [0, -35]]) LB([0, 40, -21], [gx, 0.3, gz], 0.05, 0.05);   // guy lines
  C.build(0.09, 1, Mo);
}
finishProp({ ao: 0.8, light: 1.2, dark: 3 });
