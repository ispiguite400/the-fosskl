/*
 * TEO HALVORSEN — playable protagonist #3, 52, a fisherman who never stopped smuggling.
 *
 * Subject:       third playable character; unlocked after the second story mission.
 * Reference:     a big, weathered man of the docks. Check flannel with the sleeves rolled, cargo
 *                work trousers, lace-up work boots, knit beanie, a full beard going grey.
 * Silhouette:    barrel chest and belly; beanie; thick bare forearms; heavy boots.
 * Proportions:   1.85 m, 7 heads, heavy (girth 1.14, belly 1.32), broad shoulders (±0.205).
 * Pose:          T-POSE.
 * Pieces:        body, head, beard, beanie.
 * Detail budget: face and beard, the flannel (check pattern, pockets, buttons), boots.
 * Palette:       olive cargo, tan boots, navy beanie, grey tee at the collar; ACCENT red check.
 * Triangles:     4,800.
 * Rig notes:     the belly is wide; the shirt tail ends above the crotch.
 */
human({ h: 1.85, sw: 0.205, hw: 0.1, g: 1.14, belly: 1.32, chest: 1.08, arm: 1.14, leg: 1.08, neck: 1.12, skin: '#c4927a', eyes: '#56778a', brows: '#6e6257', lip: '#93605a', seed: 52261 });
const RED = HEX('#8e2621'), RED_D = HEX('#4a1513'), BLK = HEX('#1d1a19'), OLIVE = HEX('#4d5236'), TAN = HEX('#8a6440'), NAVY = HEX('#26304a'), GREY = HEX('#7d7f82');
// a red-and-black buffalo check: bands in two directions, darker where they cross
function check(x, y, z) {
  // measured round the body (arc length), so the bands wrap the torso and the arms like real cloth
  const arm = Math.abs(x) > 0.25;
  const u = arm ? Math.atan2(z, y - 1.42) * 0.065 : Math.atan2(x, z) * 0.17;
  const v = arm ? Math.abs(x) : y;
  const a = (Math.floor(u / 0.034) & 1), b = (Math.floor(v / 0.034) & 1);
  const base = a && b ? BLK : (a || b ? mix(RED, BLK, 0.42) : RED);
  return cloth(base, x, y, z, 0.25, 0.14);
}
PAINT.flannel = (x, y, z) => (inV(x, y, z, 1.33, 0.4) ? cloth(GREY, x, y, z, 0.1) : check(x, y, z));
PAINT.collar = (x, y, z) => check(x, y, z);
PAINT.cargo = (x, y, z) => cloth(mix(OLIVE, HEX('#3b402a'), N(x, y, z, 26) * 0.5), x, y, z, 1.3, 0.12);
PAINT.boot = (x, y, z) => mix(TAN, HEX('#5a3f26'), N(x, y, z, 40) * 0.5 + Math.max(0, 0.05 - y) * 4);
PAINT.sole = () => HEX('#2a2420');
PAINT.lace = () => HEX('#3a2a1c');
PAINT.beanie = (x, y, z) => { const rib = Math.abs(Math.sin(Math.atan2(x, z) * 40)) > 0.55 ? 0.82 : 1; return shade(cloth(NAVY, x, y, z, 0, 0.2), rib); };
PAINT.beard = (x, y, z) => mix(HEX('#8b8178'), HEX('#4d3b2e'), N(x * 3, y, z * 3, 260) * 0.9);
PAINT.button = () => HEX('#2a2422');
PAINT.belt = (x, y, z) => mix(HEX('#3b2a1e'), HEX('#24180f'), N(x, y, z, 90));
PAINT.metal = () => HEX('#9a9488');

/* 2-3. anatomy and clothing: an untucked flannel over the belly, cargo trousers */
torso('flannel', 'cargo');
arms('rolled', 'flannel');
hands();
legs('cargo', 'cargo', { hem: 0.12 });
T('flannel', 0.05);
E([0, 0.995, 0.0], [0.202, 0.085, 0.152]);                                       // the shirt tail over the belly and hips
band(0.918, 0.206, 0.155, 0.02, 'flannel', 0.0);                                  // its hem
/* 4. folds */
foldsArms('flannel', 'rolled');
foldsLegs('cargo', 'cargo');
foldsTorso('flannel', { waist: 1.0 });
/* 5. kit: collar, buttons, chest pockets, cargo pockets, boots */
collar('collar', { spread: 1.15 });
buttons(0.0, 1.31, 0.96, 6, 'button', 0.0055);
for (const s of [-1, 1]) chestPocket(0.085 * s, 1.31, 'flannel', 0.04);
for (const L of SIDES) {                                                         // the cargo pockets on the outer thigh
  const p = onSurf(L3(L.hip, L.knee, 0.55), [L.s, 0, 0.15]);
  T('cargo', 0.004);
  BX(off(p, [0.004 * L.s, 0, 0]), [0.012, 0.07, 0.055], 0.006);
  BX(off(p, [0.01 * L.s, 0.058, 0]), [0.01, 0.018, 0.058], 0.005);
}
shoes('boot', 'boot', 'sole');
C.build(0.004, 1);

/* 6. head: broad, weathered, heavy-lidded; beard and beanie are their own pieces */
head({ jaw: 1.14, chin: 1.08, nose: 1.15, noseW: 1.2, lip: 0.9, lid: 0.85, brow: 1.25, cheek: 1.1, ear: 1.08 });
beard('beard', { full: true });
headwear('beanie', 'beanie');
brushFace({ age: 1 });
finish();
