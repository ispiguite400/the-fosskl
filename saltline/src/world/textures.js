/*
 * Every surface texture in the city, painted at load time on canvases:
 * asphalt and lane markings, sidewalks, five facade types (each with a
 * night "lit windows" twin for the emissive map), roofs, terracotta, grass.
 */
import * as THREE from 'three';
import { rng } from '../core/util.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
function speckle(g, w, h, n, a, r, rand) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rand() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${a * rand()})`;
    g.fillRect(rand() * w, rand() * h, r * rand() + 0.5, r * rand() + 0.5);
  }
}

// asphalt with markings: u runs across the road (0..1), v along it (one tile = 10 m)
function roadTex(kind) {
  const [c, g] = canvas(256, 512), rand = rng(kind.length * 77 + 3);
  g.fillStyle = '#3b3d40'; g.fillRect(0, 0, 256, 512);
  speckle(g, 256, 512, 9000, 0.18, 2, rand);
  for (let i = 0; i < 18; i++) {                         // tar patches and tyre wear
    g.fillStyle = `rgba(20,20,22,${0.08 + rand() * 0.1})`;
    g.fillRect(rand() * 256, rand() * 512, 10 + rand() * 50, 20 + rand() * 120);
  }
  g.fillStyle = 'rgba(25,25,27,0.25)';
  for (const u of [0.3, 0.7]) g.fillRect(u * 256 - 16, 0, 32, 512);   // darker wheel tracks
  if (kind === 'street' || kind === 'hill') {
    g.fillStyle = '#d8b13a';                              // double yellow centre line
    g.fillRect(122, 0, 4, 512); g.fillRect(130, 0, 4, 512);
    g.fillStyle = 'rgba(230,230,225,0.85)';
    g.fillRect(10, 0, 4, 512); g.fillRect(242, 0, 4, 512);
  } else if (kind === 'highway' || kind === 'bridge') {
    g.fillStyle = 'rgba(235,235,230,0.9)';
    for (let v = 0; v < 512; v += 128) { g.fillRect(64, v, 4, 64); g.fillRect(188, v, 4, 64); }
    g.fillStyle = '#d8b13a'; g.fillRect(126, 0, 5, 512);
    g.fillStyle = 'rgba(230,230,225,0.85)'; g.fillRect(8, 0, 5, 512); g.fillRect(243, 0, 5, 512);
  }
  return tex(c);
}
function plainAsphalt() {
  const [c, g] = canvas(256, 256), rand = rng(9);
  g.fillStyle = '#3a3c3f'; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 6000, 0.18, 2, rand);
  return tex(c);
}
function sidewalkTex() {
  const [c, g] = canvas(256, 256), rand = rng(21);
  g.fillStyle = '#a9a49a'; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 5000, 0.12, 2, rand);
  g.strokeStyle = 'rgba(60,58,54,0.45)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(80,74,64,${0.05 + rand() * 0.08})`; g.beginPath(); g.arc(rand() * 256, rand() * 256, 6 + rand() * 20, 0, 7); g.fill(); }
  return tex(c);
}
function grassTex() {
  const [c, g] = canvas(256, 256), rand = rng(5);
  g.fillStyle = '#5d7a3a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = rand(); g.fillStyle = `rgba(${60 + v * 60},${90 + v * 70},${30 + v * 30},0.5)`; g.fillRect(rand() * 256, rand() * 256, 1, 2 + rand() * 3); }
  return tex(c);
}
function noiseTex() {   // a soft grey detail map for the terrain (multiplied over vertex colours)
  const [c, g] = canvas(256, 256), rand = rng(11);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 14000, 0.22, 3, rand);
  return tex(c);
}

/*
 * Facades. Each tile covers a fixed size of wall (TILE[kind] metres) and holds
 * a grid of windows. The night twin paints only the lit windows, randomly,
 * for the emissive map. Tints come from vertex colours, so the stucco can be
 * pink, ochre or sea-green from one texture.
 */
export const TILE = {
  glass: [24, 28, 8, 8],        // metres wide, metres tall, windows across, floors
  office: [24, 28, 6, 8],
  stucco: [16, 14, 4, 4],
  warehouse: [24, 12, 3, 1],
  hotel: [20, 24, 5, 8]
};
function facade(kind) {
  const W = 512, Hh = 512, [c, g] = canvas(W, Hh), [n, ng] = canvas(W, Hh), rand = rng(kind.charCodeAt(0) * 131);
  const [, , cols, rows] = TILE[kind], cw = W / cols, rh = Hh / rows;
  ng.fillStyle = '#000'; ng.fillRect(0, 0, W, Hh);
  const lit = (x, y, w, h) => { if (rand() < 0.38) { const k = rand(); ng.fillStyle = k < 0.6 ? '#ffd9a0' : k < 0.85 ? '#fff1d6' : '#a8d4ff'; ng.globalAlpha = 0.55 + rand() * 0.45; ng.fillRect(x, y, w, h); ng.globalAlpha = 1; } };
  if (kind === 'glass') {
    g.fillStyle = '#8fa9b8'; g.fillRect(0, 0, W, Hh);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = q * cw, y = r * rh, grad = g.createLinearGradient(x, y, x + cw, y + rh);
      const t = 0.55 + rand() * 0.25;
      grad.addColorStop(0, `rgb(${70 * t + 40},${110 * t + 40},${140 * t + 50})`); grad.addColorStop(1, `rgb(${30 * t + 20},${60 * t + 25},${85 * t + 30})`);
      g.fillStyle = grad; g.fillRect(x + 2, y + 2, cw - 4, rh - 6);
      lit(x + 2, y + 2, cw - 4, rh - 6);
    }
    g.fillStyle = 'rgba(210,220,225,0.9)';
    for (let r = 0; r <= rows; r++) g.fillRect(0, r * rh - 3, W, 5);
  } else if (kind === 'office') {
    g.fillStyle = '#c9c1b2'; g.fillRect(0, 0, W, Hh);
    speckle(g, W, Hh, 4000, 0.1, 2, rand);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = q * cw + cw * 0.14, y = r * rh + rh * 0.22, w = cw * 0.72, h = rh * 0.56;
      g.fillStyle = '#2d3a44'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(150,180,200,0.35)'; g.fillRect(x, y, w, h * 0.4);
      lit(x, y, w, h);
    }
    g.fillStyle = 'rgba(90,84,74,0.35)';
    for (let r = 0; r < rows; r++) g.fillRect(0, r * rh + rh - 5, W, 5);
  } else if (kind === 'stucco') {
    g.fillStyle = '#f2ece2'; g.fillRect(0, 0, W, Hh);
    speckle(g, W, Hh, 6000, 0.12, 3, rand);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(120,100,80,${0.04 + rand() * 0.06})`; g.fillRect(rand() * W, rand() * Hh, 20 + rand() * 120, 10 + rand() * 80); }
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = q * cw + cw * 0.3, y = r * rh + rh * (r === rows - 1 ? 0.3 : 0.22), w = cw * 0.4, h = rh * 0.55;
      g.fillStyle = '#3a3430'; g.fillRect(x, y, w, h);
      if (rand() < 0.7) {                                  // painted shutters
        g.fillStyle = rand() < 0.5 ? '#2f6b6a' : '#7a4a2a';
        g.fillRect(x - w * 0.42, y, w * 0.4, h); g.fillRect(x + w * 1.02, y, w * 0.4, h);
      }
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x - 4, y + h, w + 8, 5);   // sill
      if (r < rows - 1 && rand() < 0.3) { g.fillStyle = '#2a2a2a'; g.fillRect(x - 8, y + h + 4, w + 16, 4); }   // a balcony rail
      lit(x, y, w, h);
    }
  } else if (kind === 'warehouse') {
    g.fillStyle = '#8b8f90'; g.fillRect(0, 0, W, Hh);
    for (let x = 0; x < W; x += 8) { g.fillStyle = x % 16 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 4, Hh); }
    for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(110,70,40,${0.05 + rand() * 0.1})`; g.fillRect(rand() * W, rand() * Hh * 0.5 + Hh * 0.5, 4 + rand() * 30, 30 + rand() * 120); }
    g.fillStyle = '#4b4f52'; g.fillRect(W * 0.38, Hh * 0.42, W * 0.24, Hh * 0.58);       // roller door
    for (let y = Hh * 0.42; y < Hh; y += 10) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(W * 0.38, y, W * 0.24, 2); }
    g.fillStyle = '#5b6a70'; for (let q = 0; q < 6; q++) g.fillRect(q * W / 6 + 20, 30, W / 6 - 40, 40);   // high clerestory windows
    for (let q = 0; q < 6; q++) lit(q * W / 6 + 20, 30, W / 6 - 40, 40);
  } else if (kind === 'hotel') {
    g.fillStyle = '#efe8dc'; g.fillRect(0, 0, W, Hh);
    speckle(g, W, Hh, 3000, 0.1, 2, rand);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = q * cw + cw * 0.1, y = r * rh + rh * 0.15, w = cw * 0.8, h = rh * 0.62;
      g.fillStyle = '#4b6f80'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x, y, w, h * 0.3);
      lit(x, y, w, h);
      g.fillStyle = '#f7f4ee'; g.fillRect(q * cw + 2, r * rh + rh * 0.8, cw - 4, rh * 0.12);     // balcony slab
      g.fillStyle = 'rgba(40,40,40,0.6)'; g.fillRect(q * cw + 4, r * rh + rh * 0.72, cw - 8, 3);
    }
  }
  return { map: tex(c), night: tex(n) };
}
function roofTex() {
  const [c, g] = canvas(256, 256), rand = rng(31);
  g.fillStyle = '#6f6c66'; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 12000, 0.25, 2, rand);
  return tex(c);
}
function terracottaTex() {
  const [c, g] = canvas(256, 256), rand = rng(41);
  g.fillStyle = '#a4553a'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 256; x += 16) {
    const v = 0.8 + rand() * 0.35;
    g.fillStyle = `rgb(${164 * v},${85 * v},${58 * v})`; g.fillRect(x + 1, y + 1, 14, 13);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + 13, 16, 3);
  }
  return tex(c);
}
function concreteTex() {
  const [c, g] = canvas(256, 256), rand = rng(51);
  g.fillStyle = '#9d9a93'; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 8000, 0.14, 2, rand);
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(60,55,50,${0.04 + rand() * 0.06})`; g.fillRect(rand() * 256, rand() * 256, 30 + rand() * 90, 30 + rand() * 90); }
  g.strokeStyle = 'rgba(50,50,50,0.3)'; g.strokeRect(0, 0, 256, 256);
  return tex(c);
}
function woodTex() {
  const [c, g] = canvas(256, 256), rand = rng(61);
  for (let y = 0; y < 256; y += 16) { const v = 0.75 + rand() * 0.3; g.fillStyle = `rgb(${120 * v},${92 * v},${64 * v})`; g.fillRect(0, y, 256, 15); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 15, 256, 1); }
  speckle(g, 256, 256, 3000, 0.1, 3, rand);
  return tex(c);
}

export function makeTextures() {
  return {
    road: { street: roadTex('street'), highway: roadTex('highway'), hill: roadTex('hill'), bridge: roadTex('bridge') },
    asphalt: plainAsphalt(), sidewalk: sidewalkTex(), grass: grassTex(), noise: noiseTex(),
    facade: Object.fromEntries(Object.keys(TILE).map((k) => [k, facade(k)])),
    roof: roofTex(), terracotta: terracottaTex(), concrete: concreteTex(), wood: woodTex()
  };
}
