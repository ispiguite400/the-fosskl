/*
 * PEDESTRIAN (TOURIST) — off the cruise ship, sunburnt, delighted with everything.
 *
 * Subject:       crowd; Playa Larga, Isla Chica, Downtown.
 * Reference:     a coral tank top, denim shorts, white sandals, a wide sun hat with a blue band,
 *                a camera on a strap across the body, sunglasses pushed up on the hat? no: on the face.
 * Silhouette:    the wide floppy hat brim; bare legs; the camera at the hip.
 * Proportions:   1.67 m, 7.5 heads, slim.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, hat.
 * Palette:       coral, light denim, white; ACCENT the blue hat band.
 * Triangles:     2,500 (crowd).
 */
human({ h: 1.67, fem: true, sw: 0.172, hw: 0.092, g: 0.95, arm: 0.84, leg: 0.95, neck: 0.86, skin: '#e3a58a', eyes: '#4a6a8a', brows: '#8a6a4a', lip: '#c06a64', seed: 2121, folds: 0.7 });
const CORAL = HEX('#e8735a'), DENIM = HEX('#7f9cc4'), WHITE = HEX('#efece4');
const skinBase = PAINT.skin;
PAINT.skin = (x, y, z, nx, ny, nz) => mix(skinBase(x, y, z, nx, ny, nz), HEX('#e0705a'), (Math.abs(x) > 0.25 || (y > 1.4 && z > 0.05)) ? 0.18 : 0);   // a sunburn on the arms and shoulders
PAINT.tank = (x, y, z) => {
  const ax = Math.abs(x);
  if (y > 1.38 && z > 0.02 && ax < 0.07 - (1.5 - y) * 0.15) return PAINT.skin(x, y, z);
  if (y > 1.32 && ax > 0.105 + (y - 1.32) * 0.25 && ax < 0.23) return PAINT.skin(x, y, z);
  return cloth(CORAL, x, y, z, 0.15);
};
PAINT.shorts = (x, y, z) => cloth(mix(DENIM, HEX('#5f7ca4'), N(x, y, z, 12) * 0.5), x, y, z, 0.4, 0.14);
PAINT.sandal = () => WHITE;
PAINT.sole = () => HEX('#d8d2c4');
PAINT.hair = (x, y, z) => mix(HEX('#c9a56a'), HEX('#8a6a3a'), N(x, y * 0.4, z, 320));
PAINT.tie = () => HEX('#8a6a3a');
PAINT.hat = (x, y, z) => { const w = Math.abs(Math.sin((x - z) * 280)) > 0.78 ? 0.88 : 1; return shade(mix(HEX('#f0e6c8'), HEX('#d8c8a0'), N(x, y, z, 60) * 0.5), w); };
PAINT.band = () => HEX('#2a6fb8');
PAINT.cam = (x, y, z) => (Math.hypot(y - 1.0, z - 0.06) < 0.012 && x > 0.17 ? HEX('#1a2a3a') : HEX('#202022'));
PAINT.strap = () => HEX('#2a2a2a');

torso('tank', 'shorts');
arms('none', 'tank');
hands();
legs('shorts', 'shorts');
band(0.985, 0.172, 0.114, 0.016, 'shorts');
foldsTorso('tank', { waist: 1.06 });
foldsLegs('shorts', 'shorts');
// the camera on its strap, from the left shoulder to the right hip... the camera rides the hip
T('strap', 0.002);
onSurfLine([[0.1, 1.43, 0], [0.04, 1.32, 0], [-0.04, 1.2, 0], [-0.1, 1.1, 0], [-0.15, 1.02, 0]], [0, 0, 1], 0.005, 0.004);
{ const p = onSurf([-0.17, 0.99, 0.02], [-1, 0, 0.3]); T('cam', 0.004); BX(off(p, [-0.03, -0.01, 0.0]), [0.025, 0.04, 0.055], 0.01); }
shoes('sandal', 'sandal', 'sole');
C.build(0.004, 1);

head({ jaw: 0.86, chin: 0.88, nose: 0.6, noseW: 0.82, lip: 1.2, lid: 0.45, brow: 0.7, cheek: 1.1, ear: 0.9 });
hair('ponytail', 'hair');
headwear('sunhat', 'hat', { band: 'band' });
brushFace({ age: 0.1 });
finish();
