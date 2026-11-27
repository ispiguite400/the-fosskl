/*
 * DEZ OKAFOR — playable protagonist #1, a 24-year-old getaway driver from the Harbor flats.
 *
 * Subject:       the player's first character; on screen all game, close behind the camera.
 * Reference:     street-smart, lean, quick. A burnt-orange zip hoodie he never takes off.
 * Silhouette:    hood bunched at the back of the neck; slim tapered joggers; chunky high-tops.
 * Proportions:   1.80 m, 7.5 heads, lean athletic (slightly narrow waist, long limbs).
 * Pose:          T-POSE: feet under hips, arms straight out at shoulder height, palms down.
 * Pieces:        body (one clay build), head, hair: separate objects.
 * Detail budget: face, hoodie (folds, pocket, zip, drawstrings), high-tops.
 * Palette:       charcoal joggers, white tee, white high-tops, deep brown skin; ACCENT burnt orange.
 * Triangles:     4,800 (player class).
 * Rig notes:     the hood sits on the upper back; nothing wide.
 */
// the pocket's outline gets a crease, so it reads as a layer of cloth sewn on
const EXTRA_STROKES = () => {
  M.at(sp([0, 1.03, 0.12]), [0, 0, 1], 0.12 * SC);
  for (const s of [-1, 1]) M.stroke('crease', [[0.1 * s, 1.093], [0.11 * s, 0.97]].map((p) => [p[0] * SC, p[1] * SC]), 0.004 * SC, 0.35);
  M.stroke('crease', [[-0.1, 1.094], [0.1, 1.094]].map((p) => [p[0] * SC, p[1] * SC]), 0.004 * SC, 0.3);
};
human({ h: 1.8, sw: 0.195, g: 0.97, arm: 0.96, skin: '#5a3826', eyes: '#2a1a10', brows: '#120d0a', lip: '#4a2a22', seed: 240117 });
const ORANGE = HEX('#c45f26'), ORANGE_D = HEX('#8e3f17'), CHAR = HEX('#2f3136'), WHITE = HEX('#e6e2da');
PAINT.hoodie = (x, y, z) => {
  // a shoulder seam (raglan) and a small white print on the chest, both painted
  return cloth(mix(ORANGE, ORANGE_D, N(x, y, z, 22) * 0.3), x, y, z, 0.4);
};
PAINT.hood = (x, y, z) => { const seam = Math.abs(x) < 0.003 ? 0.75 : 1; return shade(cloth(mix(ORANGE_D, ORANGE, 0.5), x, y, z, 0.2), seam); };
PAINT.hoodin = () => mix(ORANGE_D, [0.1, 0.06, 0.04], 0.45);
PAINT.rib = (x, y, z) => { const r = Math.abs(Math.sin(Math.atan2(x, z) * 60)) > 0.6 ? 0.88 : 1; return shade(cloth(ORANGE_D, x, y, z, 0.3), r); };
PAINT.tee = (x, y, z) => cloth(WHITE, x, y, z, 0.1, 0.04);
PAINT.jogger = (x, y, z) => cloth(mix(CHAR, HEX('#24262a'), N(x, y, z, 30) * 0.5), x, y, z, 1.0);
PAINT.cuff = (x, y, z) => { const r = Math.abs(Math.sin(Math.atan2(x - Math.sign(x) * 0.124, z) * 18)) > 0.6 ? 0.85 : 1; return shade(cloth(CHAR, x, y, z, 1.2), r); };
PAINT.shoe = (x, y, z) => {
  const ax = Math.abs(x) - 0.124;
  if (ax * Math.sign(x) > 0.035 && y > 0.03 && y < 0.07 && z > -0.02 && z < 0.12) return mix(ORANGE, DUST, 0.15);   // an orange side panel
  if (z < -0.04 && y > 0.09) return mix(ORANGE, DUST, 0.1);                            // and an orange heel tab
  return cloth(WHITE, x, y, z, 1.2, 0.03);
};
PAINT.pocket = (x, y, z) => {
  const edge = Math.abs(x) > 0.09 + (1.09 - y) * 0.3 || y > 1.087 ? 0.6 : 1;            // the stitched top and the slanted openings, in shadow
  return shade(cloth(mix(ORANGE, ORANGE_D, N(x, y, z, 22) * 0.3), x, y, z, 0.4), edge);
};
PAINT.sole = (x, y, z) => mix(HEX('#d8d2c4'), DUST, 0.3 + N(x, y, z, 80) * 0.3);
PAINT.lace = () => HEX('#f0ede6');
PAINT.hair = (x, y, z) => mix(HEX('#141010'), HEX('#2a2420'), N(x, y, z, 380) * 0.8);
PAINT.chain = (x, y, z) => mix(HEX('#d9b45a'), HEX('#8a6a28'), N(x, y, z, 200));
PAINT.string = () => HEX('#e8e2d6');

/* 2. anatomy */
torso('hoodie', 'jogger');
T('hoodie', 0.05);
E([0, 1.0, -0.004], [0.172, 0.1, 0.118]);                                             // the hoodie over the hips, ending at the hem
/* 3. clothing: the hoodie, the tee at the collar, joggers */
arms('long', 'hoodie');
hands();
legs('joggers', 'jogger', { hem: 0.095 });
T('rib', 0.012);
E([0, 0.918, -0.004], [0.179, 0.03, 0.125]);                                            // the ribbed hem: a flat elliptical band over the hips
T('rib', 0.008);
TO([0, 1.488, 0.0], 0.068, 0.022, [18, 0, 0]);                                          // the hoodie's ribbed neck, a roll where the colour changes
/* 4. folds */
foldsArms('hoodie', 'long');
foldsLegs('jogger', 'joggers');
foldsTorso('hoodie', { waist: 0.985 });
/* 5. kit: hood, pocket, drawstrings, chain, high-tops */
T('hood', 0.025);
for (const s of [-1, 1]) LB([0.07 * s, 1.475, 0.03], [0.06 * s, 1.5, -0.06], 0.026, 0.03);   // the hood down: a cowl round the neck
LB([-0.06, 1.5, -0.06], [0.06, 1.5, -0.06], 0.03, 0.03);
T('hood', 0.03);
E([0, 1.415, -0.104], [0.1, 0.065, 0.03], [-10, 0, 0]);                              // its shell lying on the upper back,
E([0, 1.345, -0.108], [0.06, 0.05, 0.024], [-10, 0, 0]);                             // tapering to the point
T('string', 0.002);
for (const s of [-1, 1]) {                                                              // drawstrings, lying on the chest
  const pts = [0, 1, 2, 3, 4].map((i) => [0.026 * s + i * 0.002 * s, 1.45 - i * 0.034, 0]);
  const q = onSurfLine(pts, [0, 0, 1], 0.0034, 0.0028);
  E(off(q[4], [0, -0.008, 0.004]), [0.0048, 0.01, 0.0048]);                              // the aglet
}
T('chain', 0.002);
TO([0, 1.452, 0.012], 0.066, 0.0035, [22, 0, 0]);                                       // a thin gold chain over the tee
shoes('hightop', 'shoe', 'sole');
C.build(0.004, 1);
// the kangaroo pocket: its own piece, the belly grown 7 mm and cut to a patch, so it follows the curve
{
  const PK = C.newObject('Pocket');
  T('pocket', 0.0);
  E([0, 1.13, 0.01], [0.13 * H.g, 0.11, 0.094 * H.g], null, { grow: 0.007 });
  E([0, 1.0, -0.004], [0.172, 0.1, 0.118], null, { grow: 0.007 });
  T('pocket', 0.004);
  BX([0, 1.03, 0.16], [0.11, 0.065, 0.08], 0.008, null, { mode: 'intersect' });
  C.build(0.0025, 1, PK);
}

/* 6. head */
head({ jaw: 1.04, chin: 1.0, nose: 0.8, noseW: 1.15, lip: 1.25, lid: 0.62, brow: 1.0, cheek: 1.05 });
hair('fade', 'hair');
brushFace({ age: 0.2 });
finish();
