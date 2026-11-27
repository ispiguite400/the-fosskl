/*
 * MARISOL "SOL" VEGA — playable protagonist #2, 34, an ex-detective who now fixes problems for money.
 *
 * Subject:       second playable character; unlocked after the first story mission.
 * Reference:     composed and hard to read. A cropped oxblood leather jacket, dark jeans, boots.
 * Silhouette:    high ponytail; short boxy jacket ending at the waist; slim legs into ankle boots.
 * Proportions:   1.68 m, 7.5 heads, athletic woman (shoulders ±0.178, hips as wide as shoulders).
 * Pose:          T-POSE.
 * Pieces:        body, head, hair (with the ponytail clear of the neck).
 * Detail budget: face, jacket (lapels, off-centre zip, seams), belt buckle.
 * Palette:       indigo denim, charcoal tank, black boots, warm tan skin; ACCENT oxblood leather.
 * Triangles:     4,800.
 * Rig notes:     the ponytail rides the head; the jacket ends above the hips so the legs move free.
 */
human({ h: 1.68, fem: true, sw: 0.178, hw: 0.094, g: 0.96, arm: 0.86, leg: 0.95, neck: 0.88, skin: '#b9825f', eyes: '#3a2414', brows: '#1a110c', lip: '#8e4a44', seed: 330719 });
const OX = HEX('#5e1c1f'), OX_HI = HEX('#8a3a36'), DENIM = HEX('#2b3a55'), TANK = HEX('#34353a'), BLACK = HEX('#1b1a1a'), STEEL = HEX('#b9bcc2');
// leather: darker in the creases, a soft sheen across the high points, fine grain
const leather = (c, x, y, z) => {
  c = mix(c, shade(c, 0.7), F(x, y, z, 7) * 1.1 - 0.3);
  c = mix(c, OX_HI, Math.max(0, N(x, y, z, 18) - 0.6) * 1.3);
  return c.map((v) => v * (1 + (N(x, y, z, 900) - 0.5) * 0.06));
};
PAINT.jacket = (x, y, z) => {
  if (inV(x, y, z, 1.25, 0.36)) return cloth(TANK, x, y, z, 0.1);                         // the tank top in the V
  if (z > 0.04 && Math.abs(x - 0.03 + (1.25 - y) * 0.08) < 0.0035 && y < 1.25 && y > 1.0) return STEEL;   // off-centre zip
  return leather(OX, x, y, z);
};
PAINT.lapel = (x, y, z) => leather(shade(OX, 0.9), x, y, z);
PAINT.jeans = (x, y, z) => {
  const seam = Math.abs(Math.abs(x) - 0.094 - 0.02 - (0.94 - y) * 0.03) < 0.003 && z < 0.0 ? 1.25 : 1;      // outer seam, lighter thread
  const fade = Math.max(0, N(x, y, z, 9) - 0.45) * 0.6 + (y > 0.6 && y < 0.85 && z > 0 ? 0.15 : 0);       // faded at the thigh fronts
  return cloth(shade(mix(DENIM, HEX('#4c6286'), fade), seam), x, y, z, 0.6, 0.12);
};
PAINT.belt = (x, y, z) => mix(HEX('#231a15'), HEX('#3a2b22'), N(x, y, z, 120));
PAINT.metal = () => STEEL;
PAINT.boot = (x, y, z) => mix(BLACK, HEX('#3a3634'), Math.max(0, N(x, y, z, 30) - 0.55) + Math.max(0, 0.04 - y) * 3);
PAINT.sole = () => HEX('#121212');
PAINT.lace = () => BLACK;
PAINT.hair = (x, y, z) => mix(HEX('#1c120d'), HEX('#3b2619'), N(x, y * 0.4, z, 300) * 0.9);
PAINT.tie = () => HEX('#111111');

/* 2. anatomy, 3. clothing */
torso('jacket', 'jeans');
arms('long', 'jacket');
hands();
legs('jeans', 'jeans', { hem: 0.1 });
T('jacket', 0.05);
E([0, 1.07, -0.004], [0.14, 0.085, 0.1]);                                         // the jacket's body down to the waist
band(1.0, 0.183, 0.127, 0.024, 'jacket');                                       // its hem, a welt over the hip bones
band(0.968, 0.178, 0.121, 0.016, 'belt');                                          // the belt, showing below
/* 4. folds: leather creases at the elbows; denim at knees and thighs */
foldsArms('jacket', 'long');
foldsLegs('jeans', 'jeans');
/* 5. kit */
T('lapel', 0.004);
for (const s of [-1, 1]) {                                                       // lapels along the edges of the V
  onSurfLine([[0.004 * s, 1.26, 0], [0.03 * s, 1.33, 0], [0.058 * s, 1.4, 0], [0.074 * s, 1.45, 0]], [0, 0.1, 1], 0.009, 0.004);
  const p = onSurf([0.085 * s, 1.43, 0], [0, 0.2, 1]);
  E(off(p, [0, 0, 0.004]), [0.032, 0.022, 0.006], [-15, 0, -40 * s]);           // the collar point
}
TO([0, 1.478, -0.006], 0.066, 0.013, [16, 0, 0], { tag: 'lapel' });              // collar stand
T('metal', 0.002);
for (const s of [-1, 1]) { const p = onSurf([0.07 * s, 1.415, 0], [0, 0, 1]); E(off(p, [0, 0, 0.004]), [0.004, 0.004, 0.003]); }   // lapel studs
{ const p = onSurf([0.03, 1.035, 0], [0, 0, 1]); BX(off(p, [0, 0, 0.004]), [0.006, 0.014, 0.003], 0.002); }                      // zip pull
{ const p = onSurf([0, 0.972, 0], [0, 0, 1]); BX(off(p, [0, 0, 0.003]), [0.022, 0.016, 0.004], 0.003); }                         // belt buckle
shoes('boot', 'boot', 'sole');
C.build(0.004, 1);

/* 6. head */
head({ jaw: 0.9, chin: 0.88, nose: 0.55, noseW: 0.85, lip: 1.3, lid: 0.55, brow: 0.7, cheek: 1.15, ear: 0.92 });
hair('ponytail', 'hair');
brushFace({ age: 0.1 });
finish();
