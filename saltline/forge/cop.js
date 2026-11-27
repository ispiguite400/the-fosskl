/*
 * MAREVA POLICE OFFICER — enemy when the heat is on; also patrols the streets.
 *
 * Subject:       the most common hostile; many on screen in a chase.
 * Reference:     a coastal-city patrol uniform: navy short-sleeve shirt with light-blue shoulder
 *                patches and a badge, navy trousers with a pressed crease, a black duty belt with a
 *                holster and radio, a peaked cap, polished black shoes.
 * Silhouette:    the peaked cap; the duty belt's bulk at the hips; short sleeves.
 * Proportions:   1.80 m, 7.5 heads, fit.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, cap.
 * Detail budget: cap, badge, duty belt.
 * Palette:       navy, black, silver; ACCENT the light-blue shoulder patches.
 * Triangles:     3,500 (common enemy).
 * Rig notes:     the holster sits on the right hip, clear of the hanging hand.
 */
human({ h: 1.8, sw: 0.2, g: 1.02, arm: 1.04, skin: '#9c6a48', eyes: '#2a1c12', brows: '#18110c', seed: 99101 });
const NAVY = HEX('#1f2a40'), NAVY_D = HEX('#151c2c'), PATCH = HEX('#7fb4d8'), SILVER = HEX('#c8ccd2'), BLK = HEX('#151515');
PAINT.shirt = (x, y, z) => {
  const ax = Math.abs(x);
  if (ax > 0.25 && ax < 0.3 && z > -0.02 && Math.abs(y - 1.43) < 0.03) return PATCH;            // shoulder patches
  if (z > 0.06 && Math.abs(x + 0.085) < 0.022 && Math.abs(y - 1.275) < 0.007) return SILVER;    // name tag
  return cloth(mix(NAVY, NAVY_D, N(x, y, z, 20) * 0.4), x, y, z, 0.25);
};
PAINT.trousers = (x, y, z) => cloth(mix(NAVY_D, NAVY, N(x, y, z, 18) * 0.3), x, y, z, 1.0);
PAINT.belt = (x, y, z) => mix(BLK, HEX('#2b2b2b'), N(x, y, z, 160) * 0.6);
PAINT.metal = () => SILVER;
PAINT.badge = (x, y, z) => mix(HEX('#d9b65a'), HEX('#8a6a24'), N(x, y, z, 400) * 0.6);
PAINT.shoe = (x, y, z) => mix(BLK, HEX('#4a4a4a'), Math.max(0, N(x, y, z, 30) - 0.6) * 1.5);
PAINT.sole = () => HEX('#0d0d0d');
PAINT.cap = (x, y, z) => (y > 1.72 && y < 1.745 && z < 0.08 ? BLK : cloth(NAVY, x, y, z, 0));
PAINT.visor = () => HEX('#0b0b0c');
PAINT.button = () => HEX('#1a1a1a');
PAINT.radio = () => HEX('#202020');
PAINT.hair = (x, y, z) => mix(HEX('#16110d'), HEX('#2b221b'), N(x, y, z, 380));

torso('shirt', 'trousers');
arms('short', 'shirt');
hands();
legs('slacks', 'trousers', { hem: 0.035 });
T('shirt', 0.05);
E([0, 1.05, 0.0], [0.15, 0.07, 0.106]);                                          // the shirt, tucked in
band(0.99, 0.18, 0.124, 0.03, 'belt');                                         // the duty belt
foldsArms('shirt', 'short');
foldsLegs('trousers', 'slacks');
foldsTorso('shirt', { waist: 1.06 });
collar('shirt');
buttons(0.0, 1.38, 1.05, 5, 'button', 0.005);
for (const s of [-1, 1]) chestPocket(0.085 * s, 1.31, 'shirt', 0.038);
{ const p = onSurf([0.085, 1.355, 0], [0, 0, 1]); T('badge', 0.002); E(off(p, [0, 0, 0.007]), [0.017, 0.02, 0.005]); }   // badge over the left pocket
{ const p = onSurf([-0.13, 1.4, 0], [0, 0.2, 1]); T('radio', 0.003); BX(off(p, [0, 0, 0.012]), [0.022, 0.032, 0.012], 0.006); }   // shoulder radio
// duty belt kit: the holster on the right hip, pouches, a buckle
{
  const h = onSurf([-0.17, 0.95, 0.0], [-1, 0, 0.1]);
  T('belt', 0.004);
  BX(off(h, [-0.016, -0.04, 0.0]), [0.018, 0.075, 0.034], 0.01);                  // holster
  BX(off(h, [-0.03, 0.02, 0.0]), [0.014, 0.022, 0.03], 0.008);                    // the pistol grip, in the holster
  for (const [x, z] of [[0.12, 0.08], [0.16, 0.03], [-0.12, 0.08]]) { const p = onSurf([x, 0.99, 0], [x, 0, z]); BX(off(p, V.mul(V.norm([x, 0, z]), 0.012)), [0.022, 0.026, 0.014], 0.006, [0, Math.atan2(x, z) * 180 / PI, 0]); }   // pouches
  const b = onSurf([0, 0.99, 0], [0, 0, 1]);
  T('metal', 0.002); BX(off(b, [0, 0, 0.004]), [0.026, 0.02, 0.004], 0.003);
}
shoes('loafer', 'shoe', 'sole');
C.build(0.004, 1);

head({ jaw: 1.06, chin: 1.05, nose: 0.9, noseW: 1.05, lip: 1.0, lid: 0.72, brow: 1.1, cheek: 1.0 });
hair('buzz', 'hair');
headwear('cap', 'cap', { visor: 'visor', badge: 'badge' });
brushFace({ age: 0.5 });
finish();
