# SALTLINE — Isla Mareva

An open-world crime game set on **Isla Mareva**, an invented island city: three playable
characters you switch between when they're available, a big drivable island, police heat and
pursuits, gunfights, a story, side jobs, a generated car radio, and spoken dialogue using
**Microsoft text-to-speech voices**. It's built in **Three.js** with plain ES modules and needs no
build step.

Every character, car and gun was sculpted, rigged and animated with **Advance Forge**
(`../tools/advance-forge`) and exported through `ship.mjs` at 2,000–5,000 triangles. The city
itself (terrain, roads, buildings, trees, street furniture) is generated from code at load.

## Running it

Serve the **repository root** over HTTP, because the game imports `../vendor/three.module.js`:

```bash
cd the-fosskl
python3 -m http.server 8080      # or: npx http-server -p 8080 .
```

Then open <http://localhost:8080/saltline/>. **Microsoft Edge** (any OS) or **Chrome on Windows**
give you Microsoft's voices out of the box (see [Voices](#voices)).

## The island

| Place | What's there |
|---|---|
| **Downtown** | Glass and concrete towers, Banco Mareva |
| **Old Town** | Painted terraces with terracotta roofs round courtyards, Cantina Vargas, Sol's apartment |
| **Midtown / East Side** | Offices, flats and hotels, parks with fountains, the Coastline Sprint start |
| **Fábricas** | Warehouses and the Tiburones yard |
| **The Docks** | Gantry cranes, container yards, Warehouse 9, three piers into the harbour basin (Teo's boat is on Pier 3) |
| **Playa Larga** | The palm boulevard, the beach bar, umbrellas on the sand, Casino del Mar |
| **Alto Hills** | A winding road over the hills to the observatory and its radio mast, with villas along the way |
| **North Shore Drive** | A coastal highway round the north of the island |
| **Mareva Airfield** | A runway, hangars and a control tower |
| **Isla Chica** | Across the **Puente Azul** bridge: a ring road, a resort, and the lighthouse |

The island is about 3.8 × 2.4 km, with day and night (24 real minutes per day by default),
passing rain that makes the roads slick, lit windows and street lamps after dark, and a
reflective sea.

## The crew, and switching between them

| | Who | Ability (C) | Busy when |
|---|---|---|---|
| **Dez Okafor** | 24, getaway driver from the Harbor flats | **Slipstream**: nitro on any car | asleep at the garage, 03:00–07:00 |
| **Marisol "Sol" Vega** | 34, ex-detective turned fixer | **Scanner**: marks cops and enemies through walls, and you shake the police almost twice as fast | at the precinct records room 09:00–11:00, asleep 01:00–05:00 |
| **Teo Halvorsen** | 52, fisherman and smuggler | **Bulwark**: takes 70% less damage, and every punch floors someone | out at sea 02:00–06:00 |

Hold **Tab** (D-pad down) for the character wheel. Each of the three keeps their own money,
health, guns and position. You can switch to someone **only when they're available**. The wheel
shows why someone isn't:

- they haven't joined yet (the story introduces Sol, then Teo);
- the police are after you (lose the heat first);
- you're mid-fight, or on a job (jobs tell you when it's someone else's turn);
- the 20-second cooldown since the last switch;
- or they're busy living their own lives at that hour.

Switching lifts the camera into the sky, crosses the island and drops in on the other character,
wherever you left them or in the middle of their own day. The one you left carries on as part of
the city.

## Story and side jobs

1. **Wheelman** (Dez): a pickup at the docks for Vargas, and the police who were tipped off.
2. **Old Friends** (Sol): an informant at Playa Larga, an ambush, a getaway car to stop.
3. **Low Tide** (Teo): take his stolen car back from the Tiburones yard.
4. **Three Kings** (all three): the Banco Mareva job. The job hands control from Sol (casing the
   bank) to Teo (the distraction) to Dez (the getaway).

Also: **Coastline Sprint** (Dez's time trial in a Vela GT), **Fares** (phone → *Pick up a fare*,
in any car), and **12 postcards** hidden at landmarks.

Yellow letters on the map and minimap mark jobs for whoever you're playing. Walk into one and
press **F**.

## Systems

- **Driving**: arcade physics with weight, grip, handbrake drifts, slick roads in rain, damage,
  smoke, fire, and explosions. Cars sink in the sea. Steal any car with **F**; the driver runs.
- **Traffic**: cars ride right-hand lanes on the road graph. They slow for junctions, wait for a
  clear crossing, follow the car ahead, stop for people and honk.
- **People**: pedestrians walk the sidewalks around their blocks. They flee or cower when
  shooting, crashes or explosions start, and shout about it.
- **Heat (0–5)**: crimes count only when seen by a cop, or by a civilian who calls it in. Cruisers
  route to you along the roads, then ram. Cops get out and shoot when you're on foot. Break line
  of sight and leave the blue search circle to cool off. Stand still next to a cop with heat on
  and you get cuffed.
- **Combat**: pistol and SMG (hitscan, headshots, reloads), punches, drive-bys (aim and fire from
  the car). Enemies strafe and fire in bursts. Health comes back once you've been out of trouble
  for a while.
- **GPS**: click the map to set a waypoint. Jobs draw their route on the minimap.
- **Radio** (in cars, **N** for next, **,** for off): SALT 98.1 (sunset synth-pop) and TUMBA 104
  (island rhythm) play original music generated live, new every song. KZEL Talk is Big Rudy's talk
  show. The DJs talk between songs with Microsoft voices.
- **Saving**: autosave every minute, on every job and switch, and from the phone.

## Voices

All dialogue is spoken with text-to-speech and also shown as subtitles.

- **Browser voices (default).** Each character asks for **Microsoft** voices first, in order:
  - Edge offers "Microsoft Andrew / Guy / Aria / Jenny / Christopher / Emma… Online (Natural)".
  - Windows offers "Microsoft David / Zira / Mark".
  - It falls back to any English voice the system has.
- **Azure AI Speech (optional).** Microsoft's neural voices in any browser, using your own key and
  region. Settings → Voices → Provider. The key is kept in this browser's local storage and sent
  only to Microsoft's speech endpoint.

Settings → Voices lists every Microsoft voice the browser has (marked ★). You can pick a voice per
character and preview each one.

## Controls

| Action | Keyboard / mouse | Gamepad |
|---|---|---|
| Move / steer | W A S D | Left stick |
| Look | Mouse | Right stick |
| Sprint / jump | Shift / Space | A |
| Aim / shoot (punch with fists) | Right / left mouse | LT / RT |
| Enter, steal or leave a car | F | Y |
| Accelerate / brake and reverse | W / S | RT / LT |
| Handbrake | Space | RB |
| Switch character (hold) | Tab | D-pad down |
| Ability | C | Left stick click |
| Weapons / reload | Q, E or mouse wheel / R | RB / B |
| Phone / map | T / M | D-pad up / Back |
| Radio next / off | N / , | D-pad right / left |
| Horn, camera distance, pause | H, V, Esc | —, right stick click, Start |

## Models (Advance Forge)

Everything is in `forge/`, made with the plugin's method (RULES.md):

- `human.js`: the shared character kit (T-pose skeleton, anatomy, garments, folds, faces, hair).
  `prop.js` is the same for vehicles and weapons.
- One build script per model, each opening with its written plan: `dez.js`, `sol.js`, `teo.js`,
  `vargas.js`, `cop.js`, `thug.js`, `ped_m.js`, `ped_w.js`, `sedan.js`, `coupe.js`, `cruiser.js`,
  `wheel.js`, `pistol.js`, `smg.js`.
- `clips.js`: the game's own animations, baked into every character alongside the built-in Idle
  and Walk: Run, Pistol (two-handed aim), Punch, Drive (seated), Die, Cower.
- `make.mjs`: builds and ships everything.

```bash
node forge/make.mjs dez               # build: renders + .sculpt + joints file
node forge/make.mjs dez --ship        # ...then ship.mjs: 2k-5k tris, baked texture, rig, clips
node forge/make.mjs all --ship        # every model
```

Review renders are kept in `forge/out/NAME/`. The game files are in `assets/models/`.

**23 models are forged**, every one of them shipped through `ship.mjs`:

| Characters (rigged, animated) | Triangles | Vehicles, guns, props (static) | Triangles |
|---|---|---|---|
| Dez, Sol, Teo | 4,800 each | Sedan, Vela GT coupé, police cruiser | 5,000 each |
| Vargas | 4,200 | Delivery van | 4,500 |
| Police officer | 3,500 | Wheel (shared by every car) | 2,000 |
| Tiburones crew | 3,200 | P9 pistol, K-7 SMG | 2,000 / 2,200 |
| Pedestrians: man, woman, older local, tourist, dock worker | 2,500 each | Teo's boat | 4,000 |
| | | Landmarks: lighthouse, observatory, park fountain, gantry crane | 3,000 / 4,000 / 2,500 / 4,000 |

The other kinds of object are generated from code: street lamps, palm trees, round trees, shipping
containers and beach umbrellas. Each is placed by the hundred, which the Forge rules keep
procedural, and forging them would multiply the triangle count. That makes **23 of the game's 28
kinds of model forged: 82%**, and 100% of everything that moves, talks or is carried. Buildings,
roads and terrain are the city generator, not models.

## Code

```text
src/main.js              boot, loading, the title flyover
src/game/game.js         the scene, the loop, collisions, death/arrest, saving, portraits
src/game/player.js       on foot, driving, camera, abilities
src/game/swap.js         the crew and switching (availability, schedules, the sky switch)
src/game/missions.js     story scripts, the race, fares, postcards
src/game/traffic.js      lane-following traffic
src/game/peds.js         pedestrians
src/game/police.js       heat, cruisers, cops
src/game/combat.js       guns, punches, fighting AI
src/game/gps.js          A* routes on the road graph
src/game/fx.js           particles, tracers, explosions
src/world/world.js       the island: terrain, roads, blocks, buildings, docks, hills, props, map image
src/world/textures.js    every surface texture, painted at load
src/world/sky.js         sky, sun and moon, fog, rain, the environment map
src/entities/assets.js   loads the forged models; clones characters; re-tints car paint
src/entities/character.js, vehicle.js
src/core/voice.js        Microsoft TTS (browser voices or Azure), subtitles
src/core/audio.js        engine, guns, sirens, and the generative radio
src/core/input.js        keyboard, mouse, gamepad
src/ui/hud.js            HUD, minimap, map, phone, wheel, menus, settings
```

SALTLINE, Isla Mareva and everyone in it are original to this project.
