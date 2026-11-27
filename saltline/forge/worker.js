/*
 * DOCK WORKER — the people who actually run the port.
 *
 * Subject:       crowd at the Docks and in Fábricas; the man who loads Dez's trunk.
 * Reference:     a grey work tee, a hi-vis orange vest with silver reflective bands, navy work
 *                trousers with knee pads, tan work boots, a white hard hat, work gloves.
 * Silhouette:    the hard hat; the vest's bright block; the boots.
 * Proportions:   1.79 m, 7.5 heads, sturdy.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, hard hat.
 * Palette:       grey, navy, tan; ACCENT hi-vis orange.
 * Triangles:     2,500 (crowd).
 */
human({ h: 1.79, sw: 0.2, g: 1.06, belly: 1.08, arm: 1.08, skin: '#8f5f3f', eyes: '#2a1c12', brows: '#18110c', seed: 4404 });
const GREY = HEX('#7b7d80'), VIS = HEX('#f07a1a'), SILVER = HEX('#d8dadc'), NAVY = HEX('#2a3346');
PAINT.tee = (x, y, z) => cloth(GREY, x, y, z, 0.6, 0.12);
PAINT.vest = (x, y, z) => {
  if (Math.abs(y - 1.12) < 0.016 || Math.abs(y - 1.05) < 0.016) return SILVER;                             // reflective bands
  if (z > 0.06 && Math.abs(x) < 0.01 && y > 0.98 && y < 1.4) return HEX('#7a3a0a');                          // the zip
  return cloth(VIS, x, y, z, 0.7, 0.06);
};
PAINT.work = (x, y, z) => cloth(mix(NAVY, HEX('#1f2636'), N(x, y, z, 24) * 0.5), x, y, z, 1.4, 0.12);
PAINT.pad = () => HEX('#1a1a1c');
PAINT.boot = (x, y, z) => mix(HEX('#9a6a3a'), HEX('#5a3a1e'), N(x, y, z, 40) * 0.5 + Math.max(0, 0.05 - y) * 4);
PAINT.sole = () => HEX('#2a2420');
PAINT.lace = () => HEX('#3a2a1c');
PAINT.glove = (x, y, z) => mix(HEX('#c9b07a'), HEX('#8a7040'), N(x, y, z, 120) * 0.5);
PAINT.hat = (x, y, z) => mix(HEX('#f2f0ea'), HEX('#c8c4ba'), N(x, y, z, 40) * 0.3);
PAINT.hair = () => HEX('#141010');

torso('tee', 'work');
arms('short', 'tee');
hands('glove');
legs('cargo', 'work', { hem: 0.12 });
T('tee', 0.05);
E([0, 1.03, 0.0], [0.16, 0.07, 0.11]);
band(0.985, 0.176, 0.122, 0.022, 'work');
// the vest: the torso grown over the tee, open armholes, a separate layer with a real edge
T('vest', 0.02);
E([0, 1.31, 0], [0.148 * H.g + 0.012, 0.168, 0.102 * H.g + 0.012]);
E([0, 1.365, 0.028], [0.156 * H.g + 0.012, 0.082, 0.086 * H.g + 0.012]);
E([0, 1.13, 0.016], [0.13 * H.g * H.belly + 0.012, 0.11, 0.094 * H.g * H.belly + 0.012]);
foldsArms('tee', 'short');
foldsLegs('work', 'cargo');
for (const L of SIDES) { const p = onSurf(L.knee, [0, 0, 1]); T('pad', 0.004); BX(off(p, [0, 0.01, 0.004]), [0.05, 0.06, 0.012], 0.012); }   // knee pads
shoes('boot', 'boot', 'sole');
C.build(0.004, 1);

head({ jaw: 1.1, chin: 1.05, nose: 1.0, noseW: 1.15, lip: 1.0, lid: 0.7, brow: 1.15, cheek: 1.0 });
hair('buzz', 'hair');
headwear('hardhat', 'hat');
brushFace({ age: 0.6 });
finish();
