/*
 * PEDESTRIAN (OLDER MAN) — a retired local who has seen every hurricane since 1970.
 *
 * Subject:       crowd; Old Town, the boulevard, the docks.
 * Reference:     a cream short-sleeve shirt with two chest pockets and pleats down the front,
 *                grey slacks, brown loafers, a straw hat with a dark band, a white moustache.
 * Silhouette:    the straw hat brim; a soft belly; a slight stoop is NOT sculpted (T-pose).
 * Proportions:   1.72 m, 7 heads, soft build.
 * Pose:          T-POSE.
 * Pieces:        body, head, hair, hat, moustache.
 * Palette:       cream, grey, tan straw; ACCENT the dark hat band.
 * Triangles:     2,500 (crowd).
 */
human({ h: 1.72, sw: 0.19, g: 1.05, belly: 1.2, arm: 0.95, skin: '#a8724e', eyes: '#2a1d12', brows: '#cfcac2', seed: 7070, folds: 0.6 });
const CREAM = HEX('#e6dcc4'), GREY = HEX('#6c6e72'), STRAW = HEX('#c9ab6a');
PAINT.shirt = (x, y, z) => {
  const pleat = z > 0.05 && Math.abs(Math.abs(x) - 0.06) < 0.004 && y > 0.95 && y < 1.36 ? 0.82 : 1;   // the stitched pleats down the front
  return shade(cloth(CREAM, x, y, z, 0.3, 0.1), pleat);
};
PAINT.slacks = (x, y, z) => cloth(mix(GREY, HEX('#55575b'), N(x, y, z, 20) * 0.4), x, y, z, 1.0);
PAINT.shoe = (x, y, z) => mix(HEX('#6a4527'), HEX('#3e2814'), N(x, y, z, 50) * 0.4 + Math.max(0, 0.03 - y) * 6);
PAINT.sole = () => HEX('#2b1d12');
PAINT.button = () => HEX('#f4efe4');
PAINT.hair = (x, y, z) => mix(HEX('#d8d4cc'), HEX('#9c978e'), N(x, y, z, 380));
PAINT.straw = (x, y, z) => { const w = Math.abs(Math.sin((x + z) * 300)) > 0.75 ? 0.86 : 1; return shade(mix(STRAW, HEX('#a88a4a'), N(x, y, z, 60) * 0.5), w); };
PAINT.band = () => HEX('#2a2420');

torso('shirt', 'slacks');
arms('short', 'shirt');
hands();
legs('slacks', 'slacks', { hem: 0.035 });
T('shirt', 0.05);
E([0, 0.985, 0.006], [0.18, 0.08, 0.13]);                                        // worn untucked
band(0.918, 0.183, 0.133, 0.014, 'shirt', 0.006);
foldsArms('shirt', 'short');
foldsLegs('slacks', 'slacks');
foldsTorso('shirt', { waist: 1.0 });
collar('shirt', { spread: 1.3 });
buttons(0.0, 1.38, 0.96, 5, 'button', 0.0055);
for (const s of [-1, 1]) chestPocket(0.085 * s, 1.31, 'shirt', 0.036);
shoes('loafer', 'shoe', 'sole');
C.build(0.004, 1);

head({ jaw: 1.04, chin: 0.98, nose: 1.15, noseW: 1.15, lip: 0.85, lid: 0.85, brow: 1.1, cheek: 0.95, ear: 1.1 });
hair('buzz', 'hair');
headwear('straw', 'straw', { band: 'band' });
moustache('hair');
brushFace({ age: 1 });
finish();
