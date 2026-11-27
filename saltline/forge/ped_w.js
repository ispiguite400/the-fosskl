/*
 * PEDESTRIAN (WOMAN) — a local heading somewhere.
 *
 * Subject:       crowd; dozens on the streets at once.
 * Reference:     a mustard sleeveless blouse, white wide-leg linen trousers (split legs, so the
 *                walk never webs), flat shoes, hair up in a bun, a small crossbody bag.
 * Silhouette:    the bun; flared trouser legs; the bag at the hip.
 * Proportions:   1.65 m, 7.5 heads, slim.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair.
 * Palette:       white linen, tan leather; ACCENT mustard.
 * Triangles:     2,500 (crowd).
 */
human({ h: 1.65, fem: true, sw: 0.172, hw: 0.092, g: 0.94, arm: 0.84, leg: 0.94, neck: 0.86, skin: '#d4a284', eyes: '#3b5a3a', brows: '#3a2618', lip: '#a35a55', seed: 8080, folds: 0.5 });
const MUST = HEX('#c99a2e'), LINEN = HEX('#e9e4d8'), TANL = HEX('#a4703f');
PAINT.blouse = (x, y, z) => {
  const ax = Math.abs(x);
  if (y > 1.4 && z > 0.02 && ax < 0.06 - (1.5 - y) * 0.15) return PAINT.skin(x, y, z);       // a small round neckline
  return cloth(mix(MUST, HEX('#a77d1e'), N(x, y, z, 22) * 0.4), x, y, z, 0.2);
};
PAINT.linen = (x, y, z) => cloth(LINEN, x, y, z, 1.1, 0.1);
PAINT.flat = (x, y, z) => mix(TANL, HEX('#6a4524'), N(x, y, z, 40) * 0.4);
PAINT.sole = () => HEX('#3a2a1e');
PAINT.bag = (x, y, z) => mix(TANL, HEX('#7a4f2a'), N(x, y, z, 70) * 0.5);
PAINT.metal = () => HEX('#c9b07a');
PAINT.hair = (x, y, z) => mix(HEX('#3b2618'), HEX('#6a4630'), N(x, y * 0.4, z, 320));
PAINT.tie = () => HEX('#3b2618');

torso('blouse', 'linen');
arms('none', 'blouse');
hands();
legs('wide', 'linen', { hem: 0.025 });
T('blouse', 0.04);
E([0, 1.04, 0.0], [0.142, 0.08, 0.104]);                                          // the blouse, tucked in
band(0.985, 0.17, 0.114, 0.018, 'linen');                                        // the trousers' waistband
foldsTorso('blouse', { waist: 1.07 });
foldsLegs('linen', 'wide');
// a crossbody bag: the strap from the right shoulder to the left hip, the bag resting on the hip
T('bag', 0.003);
onSurfLine([[-0.1, 1.43, 0], [-0.06, 1.32, 0], [0.0, 1.21, 0], [0.07, 1.1, 0], [0.13, 1.0, 0]], [0, 0, 1], 0.0055, 0.004);
onSurfLine([[-0.1, 1.43, 0], [-0.04, 1.36, 0], [0.04, 1.22, 0], [0.12, 1.1, 0], [0.155, 1.0, 0]], [0, 0, -1], 0.0055, 0.004);
{ const p = onSurf([0.17, 0.97, 0.0], [1, 0, 0.2]); BX(off(p, [0.022, -0.02, 0]), [0.018, 0.055, 0.075], 0.012); T('metal', 0.002); BX(off(p, [0.042, -0.0, 0]), [0.003, 0.008, 0.016], 0.002); }
shoes('loafer', 'flat', 'sole');
C.build(0.004, 1);

head({ jaw: 0.88, chin: 0.86, nose: 0.6, noseW: 0.85, lip: 1.25, lid: 0.5, brow: 0.7, cheek: 1.1, ear: 0.9 });
hair('bun', 'hair');
brushFace({ age: 0.1 });
finish();
