/*
 * SALTLINE — the game's own clips, baked into every character by ship.mjs (--clips).
 * The built-ins (Idle, Walk, Aim & scan, Take cover) come too.
 *
 * abs: swing from straight down in degrees, + = forward; feet 90 = flat on the floor.
 * rel: extra [x, y, z] degrees on top of rest (x pitch, y twist, z roll).
 *      The z roll is NOT mirrored: inward is -z for the left arm (.L, +X) and +z for the right (.R).
 * offset: hips, metres for a 1.8 m figure.
 */
const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

addClip({ id: 'run', name: 'Run', duration: 0.7, loop: true, travel: 2.8, pose(t) {
  const p = t / 0.7 * Math.PI * 2;
  const leg = (q) => {
    const thigh = 36 * Math.sin(q) + 8;
    const knee = 12 + 88 * Math.pow(Math.max(0, Math.cos(q + 0.3)), 2) + 22 * Math.max(0, -Math.sin(q + 1.1));
    const foot = 90 + 22 * Math.max(0, -Math.sin(q - 0.6)) - 10 * Math.max(0, Math.sin(q + 0.8));
    return [thigh, thigh - knee, foot];
  };
  const [tR, sR, fR] = leg(p), [tL, sL, fL] = leg(p + Math.PI);
  const sw = Math.sin(p);
  return {
    abs: { 'UpperLeg.R': tR, 'LowerLeg.R': sR, 'Foot.R': fR, 'UpperLeg.L': tL, 'LowerLeg.L': sL, 'Foot.L': fL,
           'UpperArm.L': 34 * sw + 8, 'LowerArm.L': 34 * sw + 92, 'UpperArm.R': -34 * sw + 8, 'LowerArm.R': -34 * sw + 92 },
    rel: { 'Hips': [6, 9 * sw, 0], 'Spine': [6, -4 * sw, 0], 'Chest': [5, -9 * sw, 0], 'Head': [-9, 3 * sw, 0],
           'UpperArm.L': [0, 0, -8], 'UpperArm.R': [0, 0, 8] },
    offset: [0, -0.035 + 0.045 * Math.abs(Math.cos(p)), 0]
  };
} });

// two-handed pistol aim: the gun is in the right hand (the -X side), the left hand cups it
addClip({ id: 'pistol', name: 'Pistol', duration: 3, loop: true, pose(t) {
  const b = Math.sin(t / 3 * Math.PI * 2) * 1.2;
  return {
    abs: { 'UpperLeg.L': -4, 'LowerLeg.L': -9, 'Foot.L': 90, 'UpperLeg.R': 9, 'LowerLeg.R': 3, 'Foot.R': 90,
           'UpperArm.R': 82 + b, 'LowerArm.R': 88 + b, 'UpperArm.L': 76 + b, 'LowerArm.L': 92 + b },
    rel: { 'UpperArm.R': [0, 0, 17], 'UpperArm.L': [0, 0, -38], 'LowerArm.L': [0, 0, -14],
           'Spine': [2, 4, 0], 'Chest': [2, 8, 0], 'Head': [-2, -10, 0] },
    offset: [0, -0.012, 0]
  };
} });

// a right cross, from a guard (one-shot)
addClip({ id: 'punch', name: 'Punch', duration: 0.5, loop: false, pose(t) {
  const k = t < 0.13 ? sm(t / 0.13) : t < 0.22 ? 1 : 1 - sm((t - 0.22) / 0.28);
  return {
    abs: { 'UpperLeg.L': 14, 'LowerLeg.L': 2, 'Foot.L': 90, 'UpperLeg.R': -10, 'LowerLeg.R': -16, 'Foot.R': 90,
           'UpperArm.R': 38 + 50 * k, 'LowerArm.R': 140 - 50 * k, 'UpperArm.L': 42, 'LowerArm.L': 138 },
    rel: { 'UpperArm.R': [0, 0, 16], 'UpperArm.L': [0, 0, -22], 'Chest': [4, -12 + 30 * k, 0], 'Spine': [3, 10 * k, 0],
           'Hips': [0, 8 * k, 0], 'Head': [4, 12 - 24 * k, 0] },
    offset: [0, -0.03, 0.02 * k]
  };
} });

// seated at the wheel: the game puts the character's root on the car floor
addClip({ id: 'drive', name: 'Drive', duration: 4, loop: true, pose(t) {
  const b = Math.sin(t / 4 * Math.PI * 2);
  return {
    abs: { 'UpperLeg.L': 84, 'LowerLeg.L': 28, 'Foot.L': 80, 'UpperLeg.R': 82, 'LowerLeg.R': 24, 'Foot.R': 76,
           'UpperArm.L': 42 + b * 2, 'LowerArm.L': 80 + b * 2, 'UpperArm.R': 42 - b * 2, 'LowerArm.R': 80 - b * 2 },
    rel: { 'UpperArm.L': [0, 0, -12], 'UpperArm.R': [0, 0, 12], 'Spine': [-8, 0, 0], 'Chest': [-4, b * 2, 0], 'Head': [8, b * 6, 0] },
    offset: [0, -0.44, -0.04]
  };
} });

// shot or run over: falls onto the back and stays down (one-shot)
addClip({ id: 'die', name: 'Die', duration: 1.1, loop: false, pose(t) {
  const k = sm(t / 0.85), knee = Math.sin(Math.min(1, t / 0.6) * Math.PI);
  return {
    abs: { 'UpperLeg.L': 10 * knee, 'LowerLeg.L': -30 * knee, 'Foot.L': 90, 'UpperLeg.R': 18 * knee, 'LowerLeg.R': -22 * knee, 'Foot.R': 90,
           'UpperArm.L': 10 + 30 * knee - 4 * k, 'LowerArm.L': 20 + 40 * knee, 'UpperArm.R': 8 + 26 * knee - 4 * k, 'LowerArm.R': 16 + 34 * knee },
    rel: { 'Hips': [-86 * k, 0, 0], 'Head': [-10 * k, 20 * k, 0], 'UpperArm.L': [0, 0, 38 * k], 'UpperArm.R': [0, 0, -30 * k] },
    offset: [0, -0.84 * k, -0.25 * k]
  };
} });

// a pedestrian under fire: crouched, arms over the head
addClip({ id: 'cower', name: 'Cower', duration: 1.6, loop: true, pose(t) {
  const s = Math.sin(t / 1.6 * Math.PI * 2 * 3) * 1.5;
  return {
    abs: { 'UpperLeg.L': 78, 'LowerLeg.L': -40, 'Foot.L': 86, 'UpperLeg.R': 74, 'LowerLeg.R': -44, 'Foot.R': 86,
           'UpperArm.L': 150 + s, 'LowerArm.L': 210 + s, 'UpperArm.R': 150 - s, 'LowerArm.R': 210 - s },
    rel: { 'UpperArm.L': [0, 0, -20], 'UpperArm.R': [0, 0, 20], 'Spine': [28, 0, 0], 'Chest': [16, 0, 0], 'Head': [22, 0, 0] },
    offset: [0, -0.4, -0.06]
  };
} });
