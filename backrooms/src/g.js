/** Shared game state. Filled in by main.js; read by everything else. */
export const G = { t: 0, dt: 0.016, level: null, scene: null, camera: null, renderer: null, xr: false, me: null, players: new Map(), monsters: new Map(), research: null, playing: false, opt: null, toast: () => {}, hurtMe: () => {} };
