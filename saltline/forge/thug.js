/*
 * LOS TIBURONES CREW MEMBER — the harbour gang; street enemy.
 *
 * Subject:       common enemy, several on screen in a fight.
 * Reference:     a white sleeveless undershirt, inked arms, baggy teal track pants with white
 *                stripes, chunky white sneakers, a teal bandana, a gold chain.
 * Silhouette:    bare muscular arms; bandana knot; wide trouser legs.
 * Proportions:   1.78 m, 7.5 heads, muscular arms and shoulders.
 * Pose:          T-POSE.
 * Pieces:        body, head, bandana.
 * Detail budget: tattoos (painted), the chain, the bandana knot.
 * Palette:       white, teal, gold, medium-brown skin; ACCENT teal (the gang's colour).
 * Triangles:     3,200 (common enemy).
 */
human({ h: 1.78, sw: 0.205, g: 1.02, chest: 1.08, arm: 1.16, skin: '#8a5a3b', eyes: '#24170e', brows: '#140e0a', seed: 31337 });
const TEAL = HEX('#1f7a7a'), TEAL_D = HEX('#145656'), WHITE = HEX('#e8e6e0'), INK = HEX('#1d2a33');
const skinBase = PAINT.skin;
// tattoos: dark bands and blocky shapes on the forearms and upper arms
PAINT.skin = (x, y, z, nx, ny, nz) => {
  const c = skinBase(x, y, z, nx, ny, nz), ax = Math.abs(x);
  if (ax > 0.24 && ax < 0.62) {
    const band = Math.abs(ax - 0.33) < 0.012 || Math.abs(ax - 0.52) < 0.008;
    const tribal = F(x * 1.5, y, z, 30) > 0.58 && ax > 0.36 && ax < 0.6;
    if (band || tribal) return mix(c, INK, 0.75);
  }
  return c;
};
PAINT.tank = (x, y, z) => {
  const ax = Math.abs(x);
  if (y > 1.38 && z > 0.02 && ax < 0.085 - (1.5 - y) * 0.2) return PAINT.skin(x, y, z);                 // scoop neck
  if (y > 1.3 && ax > 0.115 + (y - 1.3) * 0.2 && ax < 0.24) return PAINT.skin(x, y, z);                   // deep armholes
  return cloth(WHITE, x, y, z, 0.4, 0.1);
};
PAINT.track = (x, y, z) => {
  const ax = Math.abs(x), side = Math.abs(Math.atan2(z, ax - 0.12)) < 0.18;                                // white stripes down the outside
  return cloth(side ? WHITE : mix(TEAL, TEAL_D, N(x, y, z, 20) * 0.4), x, y, z, 0.9);
};
PAINT.shoe = (x, y, z) => cloth(WHITE, x, y, z, 1.0, 0.03);
PAINT.sole = (x, y, z) => mix(HEX('#e0dccf'), DUST, 0.2 + N(x, y, z, 60) * 0.2);
PAINT.lace = () => WHITE;
PAINT.bandana = (x, y, z) => { const dot = N(x, y, z, 160) > 0.7 ? 0.65 : 1; return shade(cloth(TEAL, x, y, z, 0), dot); };
PAINT.chain = (x, y, z) => mix(HEX('#e0b955'), HEX('#8a6a28'), N(x, y, z, 260));
PAINT.hair = () => HEX('#120e0b');
PAINT.beard = (x, y, z) => mix(HEX('#18120e'), HEX('#3b2c22'), N(x, y, z, 300));

torso('tank', 'track');
arms('none', 'tank');
hands();
legs('track', 'track', { hem: 0.06 });
T('track', 0.012);
band(0.985, 0.168, 0.112, 0.022, 'track');                                       // elastic waistband
foldsLegs('track', 'track');
foldsTorso('tank', { waist: 1.06 });
T('chain', 0.002);
TO([0, 1.44, 0.016], 0.085, 0.0055, [28, 0, 0]);                                  // a heavy gold chain
{ const p = onSurf([0, 1.34, 0], [0, 0, 1]); E(off(p, [0, 0, 0.006]), [0.014, 0.018, 0.005]); }   // its pendant
shoes('sneaker', 'shoe', 'sole');
C.build(0.004, 1);

head({ jaw: 1.12, chin: 1.0, nose: 0.9, noseW: 1.15, lip: 1.1, lid: 0.85, brow: 1.2, cheek: 1.05 });
headwear('bandana', 'bandana');
{ // a goatee
  const B = C.newObject('Goatee');
  T('beard', 0.008);
  E([0, 1.565, 0.083], [0.022, 0.02, 0.016], null, { grow: 0.004 });
  LB([-0.02, 1.598, 0.103], [0.02, 1.598, 0.103], 0.004, 0.004);
  C.build(0.0016, 1, B);
}
brushFace({ age: 0.5 });
finish();
