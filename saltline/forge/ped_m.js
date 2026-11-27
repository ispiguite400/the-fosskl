/*
 * PEDESTRIAN (MAN) — a local on a hot day.
 *
 * Subject:       crowd; dozens on the streets at once.
 * Reference:     a pale blue short-sleeve linen shirt, untucked; khaki shorts; leather sandals;
 *                sunglasses; short hair.
 * Silhouette:    loose shirt over shorts, bare calves, sunglasses.
 * Proportions:   1.76 m, 7.5 heads, average build with a little belly.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, sunglasses.
 * Palette:       pale blue, khaki, brown leather; ACCENT the dark lenses.
 * Triangles:     2,500 (crowd).
 */
human({ h: 1.76, sw: 0.19, g: 1.02, belly: 1.12, skin: '#c48e68', eyes: '#3c2a1a', brows: '#2a1d14', seed: 4242 });
const BLUE = HEX('#9cc1d9'), KHAKI = HEX('#b9a27a'), LEATHER = HEX('#6a4527');
PAINT.shirt = (x, y, z) => { const st = Math.abs(Math.sin(x * 140)) > 0.92 ? 0.9 : 1; return shade(cloth(BLUE, x, y, z, 0.3, 0.12), st); };   // faint stripe
PAINT.shorts = (x, y, z) => cloth(mix(KHAKI, HEX('#9a845e'), N(x, y, z, 20) * 0.4), x, y, z, 0.6);
PAINT.sandal = (x, y, z) => mix(LEATHER, HEX('#3e2814'), N(x, y, z, 60) * 0.5);
PAINT.sole = () => HEX('#2b1d12');
PAINT.button = () => HEX('#f2efe8');
PAINT.hair = (x, y, z) => mix(HEX('#3a2a1d'), HEX('#5a4330'), N(x, y, z, 380));
PAINT.lens = () => HEX('#0e1216');
PAINT.frame = () => HEX('#2a2420');

torso('shirt', 'shorts');
arms('short', 'shirt');
hands();
legs('shorts', 'shorts');
T('shirt', 0.05);
E([0, 0.98, 0.004], [0.172, 0.08, 0.12]);                                        // the shirt hanging loose over the shorts
band(0.915, 0.176, 0.122, 0.014, 'shirt');
foldsArms('shirt', 'short');
foldsLegs('shorts', 'shorts');
foldsTorso('shirt', { waist: 1.0 });
collar('shirt', { spread: 1.2 });
buttons(0.0, 1.34, 0.95, 5, 'button', 0.005);
chestPocket(0.085, 1.31, 'shirt', 0.036);
shoes('sandal', 'sandal', 'sole');
C.build(0.004, 1);

head({ jaw: 1.0, chin: 0.98, nose: 1.05, noseW: 1.0, lip: 0.95, lid: 0.6, brow: 1.0, cheek: 1.0 });
hair('buzz', 'hair');
{ // sunglasses, resting on the nose
  const G = C.newObject('Shades');
  T('lens', 0.002);
  for (const s of [-1, 1]) BX([0.032 * s, 1.645, 0.108], [0.022, 0.014, 0.004], 0.006);
  T('frame', 0.002);
  LB([-0.01, 1.652, 0.11], [0.01, 1.652, 0.11], 0.0025, 0.0025);
  for (const s of [-1, 1]) LB([0.054 * s, 1.65, 0.104], [0.076 * s, 1.648, 0.02], 0.0022, 0.002);
  C.build(0.0012, 1, G);
}
brushFace({ age: 0.5 });
finish();
