/** Everything you might want to tweak: levels, monsters, weapons, colours, lore. */

export const LEVELS = [
  { id: 'lobby', no: '0', name: 'THE LOBBY', sub: 'Mono-yellow. Spotless carpet. The hum never stops.',
    C: 3, cells: 20, height: 3, wall: 0.44, doors: 0.34, rooms: 7, loops: 1, lights: 0.80, dead: 0.13, flicker: 0.22,
    tint: 0xffe7a0, ambient: 0x2b2410, fog: 0x1f1a0b, fogD: 0.036, power: 0.80,
    monsters: { longman: 1, still: 1 }, quota: 4, film: 9, wood: 9, metal: 3, almond: 3, ammo: 2, melee: 1, gun: 0.5, blackout: 0 },
  { id: 'garage', no: '1', name: 'THE GARAGE', sub: 'Swept concrete, fresh paint. Nobody parks here. The lights fail in shifts.',
    C: 4, cells: 17, height: 4, wall: 0.16, doors: 0.2, rooms: 5, loops: 1, lights: 0.40, dead: 0.30, flicker: 0.35,
    tint: 0xc9dcff, ambient: 0x0c1016, fog: 0x0b0e12, fogD: 0.048, power: 0.80,
    monsters: { crawler: 2, grin: 1 }, quota: 5, film: 8, wood: 9, metal: 7, almond: 3, ammo: 3, melee: 1, gun: 1, blackout: 100 },
  { id: 'pipes', no: '2', name: 'PIPE DREAMS', sub: 'Maintenance tunnels. Hot. Something else is using them.',
    C: 2, cells: 27, height: 3, wall: 1, doors: 0, rooms: 5, loops: 0.16, lights: 0.24, dead: 0.2, flicker: 0.4,
    tint: 0xff8a4a, ambient: 0x120805, fog: 0x100704, fogD: 0.075, power: 0.85,
    monsters: { crawler: 2, hollow: 1, longman: 1 }, quota: 7, film: 9, wood: 6, metal: 9, almond: 3, ammo: 3, melee: 1, gun: 0.7, blackout: 120 },
  { id: 'pools', no: '37', name: 'THE POOLS', sub: 'White tile, warm water, no echo of your own.',
    C: 4, cells: 16, height: 4, wall: 0.34, doors: 0.5, rooms: 6, loops: 1, lights: 0.78, dead: 0.10, flicker: 0.10,
    tint: 0xd8fff6, ambient: 0x16302e, fog: 0x1c3a38, fogD: 0.030, power: 0.95,
    monsters: { still: 3, hollow: 1 }, quota: 7, film: 9, wood: 6, metal: 6, almond: 3, ammo: 3, melee: 1, gun: 1, blackout: 0 },
  { id: 'office', no: '4', name: 'THE NIGHT SHIFT', sub: 'The power has been off for years. The screens have not.',
    C: 3, cells: 23, height: 3, wall: 0.27, doors: 0.45, rooms: 9, loops: 1, lights: 0.12, dead: 0.45, flicker: 0.8,
    tint: 0xbfd0ff, ambient: 0x05070b, fog: 0x030406, fogD: 0.062, power: 0.7,
    monsters: { longman: 1, crawler: 2, still: 1, hollow: 1, grin: 1 }, quota: 10, film: 12, wood: 9, metal: 9, almond: 5, ammo: 5, melee: 2, gun: 1, blackout: 0 },
];

/** Dossiers. Each creature has three observations; a photo earns the ones it can prove. `spot` is the clue on the photo list. */
export const POINTS = { thing: 2, monster: [1, 2, 3] };
export const MONSTERS = {
  longman: { name: 'THE LONG MAN', spot: 'Tall, thin and black. Stands still at the far end of a room.', hp: 320, height: 2.75, r: 0.32, walk: 1.05, run: 4.35, dmg: 34, reach: 1.9,
    notes: [
      ['SIGHTING', 'Roughly 2.8 metres. It was already looking at us when we found it. It keeps to the far end of rooms, and it does not mind being seen at first.'],
      ['CLOSE STUDY', 'The jaw is not broken. It is open. It can count how long you stare; about two seconds is too many. Look away and back up slowly.'],
      ['IN PURSUIT', 'Once it runs it does not stop for corners. A camera flash in its face inside a few metres sends it reeling. From further away the flash only tells it where you are.'] ] },
  crawler: { name: 'THE CRAWLER', spot: 'Pale, on all fours. It is blind but it hears you.', hp: 130, height: 1.0, r: 0.42, walk: 1.5, run: 5.1, dmg: 20, reach: 1.45,
    notes: [
      ['SIGHTING', 'Moves on hands and feet with the belly up off the floor. There are no eyes. It never had them.'],
      ['CLOSE STUDY', 'Three rings of teeth. It turns towards sound. Stop moving completely and it can pass close enough to smell.'],
      ['FEEDING RUN', 'The shutter click is enough to call it. The flash does nothing at all. Throw noise somewhere you are not, or put a wall between you.'] ] },
  still: { name: 'THE STILL', spot: 'A shop dummy. It moves when nobody is looking.', hp: 260, height: 1.8, r: 0.3, walk: 5.6, run: 5.6, dmg: 45, reach: 1.25,
    notes: [
      ['SIGHTING', 'A shop mannequin, plaster, one eye. We photographed it by the lift. There is no lift.'],
      ['CLOSE STUDY', 'It is in a different pose in every photograph. Nobody has ever seen it change. It only moves while no one is looking.'],
      ['CAUGHT REACHING', 'The flash blinds you too. For most of a second, nobody is watching it. It knows that.'] ] },
  grin: { name: 'THE GRIN', spot: 'A smile in the dark, and nothing else.', hp: 9999, height: 1.9, r: 0.35, walk: 1.5, run: 3.6, dmg: 30, reach: 1.5,
    notes: [
      ['SIGHTING', 'You see the teeth first. If the lights go out and there is a smile at the end of the corridor, it has already seen your torch.'],
      ['CLOSE STUDY', 'There is no head behind the face. Bullets go through. It drifts around lit ground as if light were a wall.'],
      ['LUNGING', 'Flash it. The flash is the only thing it is afraid of, and it will stay gone for half a minute.'] ] },
  hollow: { name: 'THE HOLLOW', spot: 'Dressed like one of you. It is not one of you.', hp: 230, height: 1.85, r: 0.34, walk: 1.35, run: 4.75, dmg: 38, reach: 1.6,
    notes: [
      ['SIGHTING', 'One of us was standing at the end of the hall. We did a head count. We were all here.'],
      ['CLOSE STUDY', 'It copies your suit, your helmet, your pack, even the way we walk on our hands. It cannot copy a name, and it never answers. In a photograph the disguise does not hold.'],
      ['OPENED', 'The hood is the mouth. Then the legs come out. We do not have legs. Being photographed makes it drop the act, so have a way out before you press the shutter.'] ] },
};

/** Things that should not be there: id, journal title, journal text, then the plain name and clue shown on the photo list. */
export const ANOMALIES = {
  lobby: [
    ['chairs', 'STACKED CHAIRS', 'Eleven office chairs, stacked to the ceiling and slightly beyond it. The top one is still warm.',
      'TOWER OF CHAIRS', 'Office chairs stacked up to the ceiling.'],
    ['writing', 'TALLY WALL', 'Somebody counted 4,112 days here. The handwriting changes three times.',
      'MARKS ON THE WALL', 'Somebody counted the days on the wallpaper.'],
    ['phone', 'RINGING PHONE', 'A telephone with no cable. It rings when nobody is in the room. We answered once. It was us, asking for help.',
      'RED PHONE', 'On a small table. It rings, so listen for it.'],
    ['hole', 'THE SOFT SPOT', 'A patch of floor that is not floor. Things dropped into it land, eventually. This is how people arrive.',
      'BLACK HOLE', 'A hole in the carpet. Do not step in it.'] ],
  garage: [
    ['camp', 'ABANDONED CAMP', 'Two bedrolls, one used. Rations for a week, unopened. Both name tags are missing.',
      'SLEEPING BAGS', 'Two of them, with a small lamp.'],
    ['door', 'DOOR IN THE FLOOR', 'A front door set flat in the concrete. It has a letterbox. Something pushes letters out of it.',
      'DOOR IN THE FLOOR', 'A green front door, lying flat.'],
    ['writing', 'WARNING PAINT', '"IF IT SMILES TURN THE TORCH OFF." The paint runs upwards.',
      'RED WRITING', 'A warning painted on a wall.'],
    ['tv', 'LIVE BROADCAST', 'A television showing this room from the corner of the ceiling. We are not in the picture.',
      'OLD TV', 'It is switched on. Look for the glow.'] ],
  pipes: [
    ['valve', 'BLEEDING VALVE', 'Pressure gauge reads a human pulse: 58 beats a minute. It speeds up when you touch it.',
      'RED WHEEL', 'A valve on a pipe, next to a dial.'],
    ['eyes', 'EYES BEHIND THE GRATE', 'A row of reflections behind the wall. They blink in order, left to right.',
      'EYES IN THE WALL', 'They blink behind a grate.'],
    ['writing', 'SCRATCHED MAP', 'A map of this level scratched into the brick with fingernails. It includes rooms we have not built yet.',
      'SCRATCHED MAP', 'A maze scratched into the bricks.'],
    ['camp', 'NEST', 'Suits. Eight of them, folded neatly, all the same name on the chest.',
      'FOLDED SUITS', 'A pile of yellow suits and a small lamp.'] ],
  pools: [
    ['chairs', 'DECKCHAIRS FOR NO ONE', 'Set out facing a blank wall. Wet footprints lead to them. None lead away.',
      'DECKCHAIRS', 'Three in a row, facing nothing.'],
    ['tv', 'UNDERWATER TELEVISION', 'Still running. Still dry inside. A swimming lesson, the same length, over and over.',
      'OLD TV', 'It is switched on. Look for the glow.'],
    ['hole', 'THE DEEP END', 'A black circle in the tile. The sounding line ran out at four hundred metres.',
      'BLACK HOLE', 'A hole in the tiles. Do not step in it.'],
    ['phone', 'POOLSIDE PHONE', 'It only repeats: "please shower before entering."',
      'RED PHONE', 'On a small table. It rings, so listen for it.'] ],
  office: [
    ['tv', 'YOUR DESKTOP', 'The monitor is logged in as you. The last email was sent tomorrow.',
      'GLOWING COMPUTER', 'On a desk by itself, showing a room.'],
    ['writing', 'THE ROTA', 'A shift rota with every name you have used on it. You are on nights. You are always on nights.',
      'STAFF ROTA', 'A sheet of paper on the wall, with your name on it.'],
    ['phone', 'EXTENSION 0', 'The internal line to Level 0. Listen for the hum.',
      'RED PHONE', 'On a small table. It rings, so listen for it.'],
    ['eyes', 'THE MEETING', 'They are all still sitting there in the dark. The minutes say you were late.',
      'EYES IN THE WALL', 'They blink behind a grate.'] ],
};

export const WEAPONS = {
  pistol:   { kind: 'gun', name: 'SERVICE PISTOL', cap: 12, ammo: '9mm', dmg: 27, rate: 0.13, spread: 0.010, kick: 0.055, muzzle: [0, 0.046, -0.158], loud: 45, node: 'pistol' },
  smg:      { kind: 'gun', name: 'SUBMACHINE GUN', cap: 28, ammo: '9mm', dmg: 17, rate: 0.085, auto: true, spread: 0.024, kick: 0.028, muzzle: [0, 0.050, -0.318], loud: 45, node: 'smg', two: [0, -0.06, -0.085] },
  revolver: { kind: 'gun', name: '.38 REVOLVER', cap: 6, ammo: '.38', dmg: 66, rate: 0.30, spread: 0.006, kick: 0.12, muzzle: [0, 0.050, -0.208], loud: 55, node: 'revolver' },
  shotgun:  { kind: 'gun', name: 'PUMP SHOTGUN', cap: 5, ammo: '12ga', dmg: 13, pellets: 9, rate: 0.35, spread: 0.055, kick: 0.17, muzzle: [0, 0.050, -0.623], loud: 60, node: 'shotgun', two: [0, 0.022, -0.34] },
  crowbar:  { kind: 'melee', name: 'CROWBAR', dmg: 34, rate: 0.55, len: 0.50, stun: 0.5, breaker: 1.4, node: 'crowbar' },
  axe:      { kind: 'melee', name: 'FIRE AXE', dmg: 62, rate: 0.85, len: 0.56, stun: 0.7, breaker: 2.2, node: 'axe' },
  machete:  { kind: 'melee', name: 'MACHETE', dmg: 42, rate: 0.42, len: 0.50, stun: 0.3, breaker: 0.6, node: 'machete' },
  nailbat:  { kind: 'melee', name: 'NAIL BAT', dmg: 48, rate: 0.62, len: 0.58, stun: 0.8, breaker: 0.8, node: 'nailbat' },
  sledge:   { kind: 'melee', name: 'SLEDGEHAMMER', dmg: 88, rate: 1.15, len: 0.58, stun: 1.5, breaker: 4, node: 'sledge' },
  baton:    { kind: 'melee', name: 'STUN BATON', dmg: 16, rate: 0.6, len: 0.38, stun: 3.2, breaker: 0.3, charge: 14, node: 'baton' },
};
export const GUNS = ['pistol', 'smg', 'revolver', 'shotgun'];
export const MELEE = ['crowbar', 'axe', 'machete', 'nailbat', 'sledge', 'baton'];
export const AMMO_BOX = { '9mm': 14, '.38': 7, '12ga': 5 };

export const MATS = { wood: { name: 'WOOD', hp: 100, per: 3 }, metal: { name: 'METAL', hp: 320, per: 2 } };

export const COLORS = [
  ['Hazard', 0xe0b62a], ['Rust', 0xb4532a], ['Blood', 0x9c2320], ['Rose', 0xd77f8f], ['Plum', 0x6d4a86], ['Navy', 0x31466f], ['Sky', 0x6fa7c8],
  ['Teal', 0x2f8078], ['Moss', 0x66743a], ['Lime', 0xa5c43c], ['Bone', 0xd9cfb6], ['White', 0xf0f0ee], ['Ash', 0x808488], ['Coal', 0x2c2e32],
];
export const HEADS = [['head_hazmat', 'Hazmat hood'], ['head_gasmask', 'Gas mask'], ['head_hardhat', 'Hard hat'], ['head_tv', 'Television'], ['head_bag', 'Paper bag']];
export const BACKS = [['back_pack', 'Field pack'], ['back_tanks', 'Air tanks'], ['back_radio', 'Radio set'], ['', 'Nothing']];
export const VISORS = [['Smoke', 0x3a4046], ['Amber', 0xffa030], ['Red', 0xe03020], ['Cyan', 0x40d8e8], ['Violet', 0x9a50e0], ['Mirror', 0xffffff]];
export const DEFAULT_LOOK = { suit: 0, accent: 13, head: 0, back: 0, visor: 1 };
