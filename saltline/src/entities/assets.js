/*
 * Every model in the game comes from Advance Forge (assets/models/*.glb, made by
 * forge/make.mjs through ship.mjs). This loads each once and hands out clones:
 * characters with their own skeleton, mixer and clips; cars with a paint
 * material that re-tints the body's key blue to any colour.
 */
import * as THREE from 'three';
import { buildForgeCharacter } from './forge-loader.js';

export const CHARACTERS = ['dez', 'sol', 'teo', 'vargas', 'cop', 'thug', 'ped_m', 'ped_w', 'ped_old', 'ped_t', 'worker'];
export const PROPS = ['sedan', 'coupe', 'cruiser', 'van', 'wheel', 'pistol', 'smg', 'boat', 'lighthouse', 'observatory', 'fountain', 'crane'];

export class Assets {
  constructor() { this.tpl = {}; this.paint = []; }
  async load(onProgress) {
    const all = [...CHARACTERS, ...PROPS];
    let done = 0;
    await Promise.all(all.map(async (name) => {
      const buf = await (await fetch(`assets/models/${name}.glb`)).arrayBuffer();
      const ch = buildForgeCharacter(buf, THREE, { name, emissive: 0x151515 });
      await ch.ready;
      if (ch.mesh.material.map) { ch.mesh.material.map.anisotropy = 4; }
      const uuidToName = {};
      ch.root.traverse((o) => { uuidToName[o.uuid] = o.name; });
      this.tpl[name] = Object.assign(ch, { uuidToName });
      onProgress && onProgress(++done / all.length, name);
    }));
  }

  // a fresh, independently animated copy of a forged character
  character(name, opts = {}) {
    const t = this.tpl[name];
    const root = t.root.clone(true);
    let mesh = null;
    const bones = {};
    root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) bones[o.name] = o; });
    const skel = new THREE.Skeleton(t.mesh.skeleton.bones.map((b) => bones[b.name]), t.mesh.skeleton.boneInverses);
    mesh.bind(skel, t.mesh.bindMatrix);
    if (opts.tint) { mesh.material = t.mesh.material.clone(); mesh.material.color.copy(opts.tint); }
    mesh.castShadow = true; mesh.frustumCulled = false;
    // the template's clips point at its own bones by uuid: point them at ours
    const remap = (name) => { const [id, ...prop] = name.split('.'); const b = bones[t.uuidToName[id]]; return b ? b.uuid + '.' + prop.join('.') : null; };
    const clips = t.clips.map((c) => new THREE.AnimationClip(c.name, c.duration, c.tracks.map((tr) => {
      const n = remap(tr.name); if (!n) return null;
      const T = tr.constructor; return new T(n, tr.times, tr.values, tr.getInterpolation());
    }).filter(Boolean)));
    const mixer = new THREE.AnimationMixer(root);
    const B = (n) => bones[n] || null;
    const rig = { hips: B('Hips'), chest: B('Chest'), spine: B('Spine'), neck: B('Neck'), head: B('Head'), handR: B('Hand.R'), handL: B('Hand.L'), armR: B('UpperArm.R'), armL: B('UpperArm.L') };
    return { root, mesh, bones, rig, clips, mixer, height: t.height };
  }

  // a static prop (gun, wheel): shares geometry and material
  prop(name) {
    const t = this.tpl[name];
    const m = new THREE.Mesh(t.mesh.geometry, t.mesh.material);
    m.castShadow = true; m.receiveShadow = false;
    return m;
  }

  /*
   * A car body. Its texture uses two key colours, found here by hue:
   *   key blue  = the paint, re-tinted to `tint` = { h, s, v } (hue 0..1, saturation x, value x);
   *               no tint keeps the baked colours (the police cruiser's livery)
   *   key cyan  = the glass, drawn as tinted see-through glass (the body renders in the transparent
   *               pass after the sea; everything but the glass stays fully opaque and writes depth),
   *               its brightness giving the sky reflection, so the driver inside shows
   */
  carBody(name, tint) {
    const t = this.tpl[name];
    const mat = t.mesh.material.clone();
    mat.roughness = 0.38; mat.metalness = 0.35;
    mat.transparent = true; mat.depthWrite = true;
    mat.userData.tint = { value: tint ? new THREE.Vector3(tint.h, tint.s, tint.v) : new THREE.Vector3(-1, 1, 1) };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = mat.userData.tint;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uTint;
        vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
          vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10;
          return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
        vec3 hsv2rgb(vec3 c){ vec4 K = vec4(1., 2./3., 1./3., 3.); vec3 p = abs(fract(c.xxx + K.xyz) * 6. - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0., 1.), c.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        float glassMask = 0.;
        { vec3 hsv = rgb2hsv(diffuseColor.rgb);
          // the glass key: cyan, strongly saturated (checked on the texel as baked, before any tint)
          glassMask = step(abs(hsv.x - 0.5), 0.03) * step(0.8, hsv.y);     // the pure key only: blends at chart edges (mipmaps) stay opaque
          float refl = clamp((hsv.z - 0.06) / 0.65, 0., 1.);
          if (uTint.x >= 0.) {
            float dh = abs(hsv.x - 0.63); dh = min(dh, 1. - dh);
            float m = smoothstep(0.05, 0.025, dh) * smoothstep(0.09, 0.2, hsv.y) * (1. - glassMask);
            vec3 nc = hsv2rgb(vec3(uTint.x, clamp(hsv.y * uTint.y, 0., 1.), clamp(hsv.z * uTint.z, 0., 1.)));
            diffuseColor.rgb = mix(diffuseColor.rgb, nc, m);
          }
          if (glassMask > 0.5) { diffuseColor.rgb = mix(vec3(0.01, 0.014, 0.018), vec3(0.16, 0.21, 0.26), refl); diffuseColor.a = 0.42 + refl * 0.3; }
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.06, glassMask);`);
    };
    mat.customProgramCacheKey = () => 'carpaint2';
    const m = new THREE.Mesh(t.mesh.geometry, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.renderOrder = 2;                    // after the sea (1), so water shows through a car's windows
    return m;
  }
}

// paint jobs: hue, saturation multiplier, value multiplier (the key blue is fairly dark)
export const PAINTS = {
  red: { h: 0.0, s: 1.05, v: 1.5 }, white: { h: 0.6, s: 0.0, v: 2.1 }, black: { h: 0.6, s: 0.15, v: 0.25 },
  silver: { h: 0.6, s: 0.05, v: 1.35 }, blue: { h: 0.63, s: 1, v: 1 }, green: { h: 0.38, s: 0.9, v: 0.9 },
  yellow: { h: 0.14, s: 1.05, v: 2.0 }, orange: { h: 0.06, s: 1.1, v: 1.8 }, teal: { h: 0.5, s: 0.9, v: 1.1 },
  maroon: { h: 0.98, s: 0.9, v: 0.8 }, sand: { h: 0.1, s: 0.45, v: 1.6 }, purple: { h: 0.78, s: 0.8, v: 1.0 }
};
export const TRAFFIC_PAINTS = ['red', 'white', 'white', 'black', 'silver', 'silver', 'blue', 'green', 'maroon', 'sand', 'teal', 'yellow', 'orange'];
