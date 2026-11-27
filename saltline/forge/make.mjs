#!/usr/bin/env node
/*
 * SALTLINE — build and ship every model through Advance Forge.
 *
 *   node make.mjs dez               build: sheet + close-ups + .sculpt + joints file
 *   node make.mjs dez --ship        build, then ship.mjs (2k-5k tris, baked texture, rig, clips)
 *   node make.mjs dez --ship-only   ship the existing .sculpt
 *   node make.mjs all --ship        everything in MODELS
 *
 * Characters are built from human.js + NAME.js; props from prop.js + NAME.js.
 * Outputs go to out/NAME/; the game file is copied to ../assets/models/NAME.glb.
 * Never hand the game any other file: ship.mjs is the only export (RULES.md §11).
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FORGE = path.resolve(HERE, '../../tools/advance-forge/skills/advance-forge/scripts');
const MODELS = {
  // characters: ship triangle counts from RULES.md §11
  dez:     { kind: 'char', tris: 4800, h: 1.8 },
  sol:     { kind: 'char', tris: 4800, h: 1.68 },
  teo:     { kind: 'char', tris: 4800, h: 1.85 },
  vargas:  { kind: 'char', tris: 4200, h: 1.75 },
  cop:     { kind: 'char', tris: 3500, h: 1.8 },
  thug:    { kind: 'char', tris: 3200, h: 1.78 },
  ped_m:   { kind: 'char', tris: 2500, h: 1.76 },
  ped_w:   { kind: 'char', tris: 2500, h: 1.65 },
  ped_old: { kind: 'char', tris: 2500, h: 1.72 },
  ped_t:   { kind: 'char', tris: 2500, h: 1.67 },
  worker:  { kind: 'char', tris: 2500, h: 1.79 },
  // props and vehicles: static
  pistol:  { kind: 'prop', tris: 2000 },
  smg:     { kind: 'prop', tris: 2200 },
  wheel:   { kind: 'prop', tris: 2000 },
  sedan:   { kind: 'prop', tris: 5000, reach: 0.05 },
  coupe:   { kind: 'prop', tris: 5000, reach: 0.05 },
  cruiser: { kind: 'prop', tris: 5000, reach: 0.05 },
  van:     { kind: 'prop', tris: 4500, reach: 0.06 },
  boat:    { kind: 'prop', tris: 4000, reach: 0.12 },
  // landmarks the camera frames (RULES.md §2: set pieces), one to a handful of each
  lighthouse:  { kind: 'prop', tris: 3000, reach: 0.2 },
  observatory: { kind: 'prop', tris: 4000, reach: 0.25 },
  fountain:    { kind: 'prop', tris: 2500, reach: 0.06 },
  crane:       { kind: 'prop', tris: 4000, reach: 0.35 }
};
// face, torso, legs close-ups, scaled to the character's height
const CHAR_CLOSE = (h) => [[0.4, 0.05, 1.6, 0.16], [0.5, 0.08, 1.2, 0.42], [0.6, 0.12, 0.45, 0.5]].map(([y, p, c, r]) => [y, p, (c * h / 1.8).toFixed(3), (r * h / 1.8).toFixed(3)].join(',')).join(';');

const args = process.argv.slice(2);
const which = args[0];
const flag = (f) => args.includes(f);
const names = which === 'all' ? Object.keys(MODELS) : which.split(',');

function run(script, argv) {
  const r = spawnSync('node', [path.join(FORGE, script), ...argv], { cwd: HERE, encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = (r.stdout || '') + (r.stderr || '');
  return { ok: r.status === 0, out };
}

for (const name of names) {
  const m = MODELS[name];
  if (!m) { console.log('unknown model ' + name); process.exitCode = 1; continue; }
  const dir = path.join(HERE, 'out', name);
  fs.mkdirSync(dir, { recursive: true });
  const base = m.kind === 'char' ? 'human.js' : 'prop.js';
  if (!flag('--ship-only')) {
    const close = m.kind === 'char' ? CHAR_CLOSE(m.h) : (m.close || '');
    const t0 = Date.now();
    const b = run('forge.mjs', ['build', base, name + '.js', '--out', dir, '--name', name, ...(close ? ['--close', close] : [])]);
    const lines = b.out.split('\n');
    const jl = lines.find((l) => l.startsWith('# JOINTS '));
    if (jl) fs.writeFileSync(path.join(HERE, name + '_joints.json'), JSON.stringify(JSON.parse(jl.slice(9)), null, 1));
    console.log(`== ${name}: build ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    console.log(lines.filter((l) => !l.startsWith('# JOINTS') && !l.startsWith('# clay')).join('\n'));
    if (!b.ok) { process.exitCode = 1; continue; }
  }
  if (flag('--ship') || flag('--ship-only')) {
    const sculpt = path.join(dir, name + '.sculpt');
    const sargv = [sculpt, '--out', dir, '--name', name, '--tris', String(m.tris)];
    if (m.kind === 'char') sargv.push('--joints', path.join(HERE, name + '_joints.json'), '--clips', path.join(HERE, 'clips.js'), '--texture', '1024');
    else sargv.push('--static', '--texture', String(m.texture || 1024), '--reach', String(m.reach || 0.03));
    const s = run('ship.mjs', sargv);
    console.log(s.out.trim());
    const glb = path.join(dir, name + '_game.glb');
    if (s.ok && fs.existsSync(glb)) {
      const dest = path.resolve(HERE, '../assets/models', name + '.glb');
      fs.copyFileSync(glb, dest);
      console.log('-> ' + path.relative(path.resolve(HERE, '..'), dest));
    } else process.exitCode = 1;
  }
}
