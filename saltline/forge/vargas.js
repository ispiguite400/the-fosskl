/*
 * HECTOR VARGAS — story NPC, the harbour boss who hands out the jobs.
 *
 * Subject:       mission giver; seen up close in every briefing.
 * Reference:     old money gone to seed: a cream linen suit, black shirt open at the collar,
 *                tan loafers, combed-back silver hair, a thick moustache, a gold watch.
 * Silhouette:    stocky and round, the suit jacket squared at the shoulders, open at the front.
 * Proportions:   1.75 m, 7 heads, heavy (girth 1.12, belly 1.25).
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, moustache.
 * Detail budget: face, lapels, the red pocket square, the watch.
 * Palette:       cream linen, black shirt, tan leather, silver hair; ACCENT red pocket square.
 * Triangles:     4,200 (named NPC).
 * Rig notes:     the jacket ends at the hips, so it does not web between the legs.
 */
human({ h: 1.75, sw: 0.2, g: 1.12, belly: 1.25, chest: 1.05, arm: 1.06, neck: 1.08, skin: '#a8714f', eyes: '#2e2014', brows: '#8f8b85', lip: '#7e4a3e', seed: 7711, folds: 0.5 });
const CREAM = HEX('#d9ceb2'), CREAM_D = HEX('#b4a585'), SHIRT = HEX('#1c1c1f'), TANL = HEX('#9a6a3e'), REDS = HEX('#b3262b'), GOLD = HEX('#d3a94b');
PAINT.suit = (x, y, z) => {
  if (inV(x, y, z, 1.06, 0.3)) return cloth(SHIRT, x, y, z, 0.05);                  // the black shirt in the open front
  return cloth(mix(CREAM, CREAM_D, N(x, y, z, 14) * 0.5), x, y, z, 0.5, 0.1);
};
PAINT.lapel = (x, y, z) => cloth(shade(CREAM, 0.92), x, y, z, 0.2);
PAINT.trousers = (x, y, z) => cloth(mix(CREAM, CREAM_D, N(x, y, z, 14) * 0.4), x, y, z, 1.0, 0.1);
PAINT.shirt = (x, y, z) => cloth(SHIRT, x, y, z, 0.05);
PAINT.square = () => REDS;
PAINT.shoe = (x, y, z) => mix(TANL, HEX('#5c3a1f'), N(x, y, z, 50) * 0.4 + Math.max(0, 0.03 - y) * 6);
PAINT.sole = () => HEX('#3a2416');
PAINT.gold = (x, y, z) => mix(GOLD, HEX('#8a6a24'), N(x, y, z, 300) * 0.6);
PAINT.button = () => HEX('#6b5a40');
PAINT.hair = (x, y, z) => mix(HEX('#b9b6b0'), HEX('#6d6a66'), N(x * 2, y * 0.3, z, 400) * 0.9);

/* 2-3. anatomy and clothing: an open suit jacket over a black shirt, pressed trousers */
torso('suit', 'trousers');
arms('long', 'suit');
hands();
legs('slacks', 'trousers', { hem: 0.035 });
T('suit', 0.05);
E([0, 1.0, 0.006], [0.188, 0.095, 0.138]);                                       // the jacket over the hips
T('suit', 0.008);
E([0, 0.915, 0.006], [0.192, 0.022, 0.14], null, { tag: 'suit' });               // the jacket's hem
/* 4. folds */
foldsArms('suit', 'long');
foldsLegs('trousers', 'slacks');
/* 5. kit: lapels, buttons, pocket square, watch, shirt collar */
T('lapel', 0.004);
for (const s of [-1, 1]) {
  onSurfLine([[0.008 * s, 1.1, 0], [0.03 * s, 1.2, 0], [0.058 * s, 1.31, 0], [0.078 * s, 1.41, 0], [0.068 * s, 1.47, 0]], [0, 0.1, 1], 0.013, 0.006);   // broad lapels
}
buttons(0.012, 1.08, 1.02, 2, 'button', 0.007);
{
  const p = onSurf([0.095, 1.315, 0], [0, 0, 1]);
  T('square', 0.003);
  E(off(p, [0, 0.016, 0.006]), [0.018, 0.012, 0.006], [0, 0, 12]);              // the pocket square, peaking
  T('suit', 0.003);
  BX(off(p, [0, 0, 0.002]), [0.038, 0.005, 0.005], 0.003);                       // the breast pocket welt
}
T('gold', 0.003);
TO(J.wrL, 0.036, 0.0065, [0, 0, 90]);                                             // the gold watch, on the left wrist
T('shirt', 0.006);
for (const s of [-1, 1]) { const p = onSurf([0.04 * s, 1.455, 0], [0, 0.3, 1]); E(off(p, [0, 0, 0.004]), [0.03, 0.02, 0.005], [-20, 0, -48 * s]); }   // open shirt collar
shoes('loafer', 'shoe', 'sole');
C.build(0.004, 1);

/* 6. head */
head({ jaw: 1.16, chin: 1.05, nose: 1.0, noseW: 1.15, lip: 0.95, lid: 0.8, brow: 1.15, cheek: 1.1 });
hair('slick', 'hair');
moustache('hair');
brushFace({ age: 0.9 });
finish();
