import { THREE, clamp } from './util.js';

/** Keyboard + mouse, any standard gamepad (DualSense, Xbox) and Quest controllers, folded into named actions. */
const KEYS = { Space: 'jump', KeyC: 'crouch', ControlLeft: 'crouch', ShiftLeft: 'sprint', KeyR: 'reload', KeyE: 'interact', KeyF: 'light', KeyQ: 'flash', KeyH: 'heal', KeyG: 'drop', KeyX: 'material', Digit1: 'slot0', Digit2: 'slot1', Digit3: 'slot2', Digit4: 'slot3', Digit5: 'slot4', KeyJ: 'journal', Tab: 'journal', Escape: 'pause', KeyP: 'pause',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', Backspace: 'back' };
const PAD = { 0: 'jump', 1: 'crouch', 2: 'reload', 3: 'interact', 4: 'flash', 5: 'next', 6: 'aim', 7: 'fire', 8: 'journal', 9: 'pause', 10: 'sprint', 11: 'light', 12: 'heal', 13: 'drop', 14: 'prev', 15: 'next', 17: 'journal' };
const PADUI = { 0: 'ok', 1: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 4: 'tabl', 5: 'tabr', 9: 'pause', 8: 'journal', 17: 'journal' };
export const GLYPH = {
  key: { interact: 'E', reload: 'R', fire: 'LMB', aim: 'RMB', flash: 'Q', light: 'F', heal: 'H', drop: 'G', next: 'WHEEL', material: 'X', jump: 'SPACE', journal: 'TAB', ok: 'ENTER', back: 'BKSP' },
  pad: { interact: '△', reload: '□', fire: 'R2', aim: 'L2', flash: 'L1', light: 'R3', heal: 'D-PAD ↑', drop: 'D-PAD ↓', next: 'R1', material: '□', jump: '✕', journal: 'TOUCHPAD', ok: '✕', back: '○' },
  vr: { interact: 'GRIP', reload: 'A / X', fire: 'TRIGGER', aim: 'LOOK', flash: 'A / X', light: 'Y', heal: 'RIGHT STICK CLICK', drop: 'LET GO', next: 'HOLSTERS', material: 'A', jump: 'ARMS', journal: 'LEFT STICK CLICK', ok: 'TRIGGER', back: 'B' },
};

class XRHand {
  constructor(side) { this.side = side; this.on = false; this.pos = new THREE.Vector3(side === 'left' ? -0.2 : 0.2, 1, -0.3); this.quat = new THREE.Quaternion(); this.trigger = this.grip = this.sx = this.sy = 0; this.now = {}; this.was = {}; this.gp = null; }
  down(n) { return !!this.now[n] && !this.was[n]; } up(n) { return !this.now[n] && !!this.was[n]; }
  buzz(i, ms) { try { const h = this.gp?.hapticActuators?.[0]; h?.pulse ? h.pulse(i, ms) : this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: i, weakMagnitude: i }); } catch { /* no haptics */ } }
}

class Input {
  constructor() {
    this.device = 'key'; this.held = new Set(); this.hit = new Set(); this.rel = new Set(); this.move = new THREE.Vector2(); this.look = new THREE.Vector2(); this.keys = new Set(); this.mouse = new THREE.Vector2(); this.padPrev = {}; this.repeat = {}; this.ui = false; this.sens = 1; this.invert = false; this.typed = [];
    this.left = new XRHand('left'); this.right = new XRHand('right'); this.head = { pos: new THREE.Vector3(0, 1.5, 0), quat: new THREE.Quaternion() }; this.pointer = { x: 0, y: 0, moved: false, click: false }; this.padName = '';
  }
  attach(el) {
    this.el = el; const E = (t, n, f, o) => t.addEventListener(n, f, o);
    E(window, 'keydown', e => { if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'Backspace'].includes(e.code)) e.preventDefault(); this.device = 'key'; if (e.repeat) return; this.keys.add(e.code); const a = KEYS[e.code]; if (a) { this.press(a); if (this.ui && a === 'jump') this.press('ok'); } if (this.ui && (e.key.length === 1 || e.key === 'Backspace')) this.typed.push(e.key); });
    E(window, 'keyup', e => { this.keys.delete(e.code); const a = KEYS[e.code]; if (a) this.release(a); });
    E(window, 'blur', () => { this.keys.clear(); for (const a of this.held) this.rel.add(a); this.held.clear(); });
    E(el, 'mousedown', e => { this.device = 'key'; if (this.ui) return; if (document.pointerLockElement !== el) { this.lock(); return; } this.press(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : 'light'); });
    E(window, 'mouseup', e => this.release(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : 'light')); E(window, 'contextmenu', e => e.preventDefault());
    E(window, 'mousemove', e => { if (document.pointerLockElement === el && !this.ui) { this.mouse.x += e.movementX; this.mouse.y += e.movementY; } });
    E(window, 'wheel', e => { if (!this.ui) this.hit.add(e.deltaY > 0 ? 'next' : 'prev'); else this.scroll = (this.scroll || 0) + e.deltaY; }, { passive: true });
    E(window, 'gamepadconnected', e => { this.padName = e.gamepad.id; });
  }
  lock() { try { const p = this.el.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* not allowed yet */ } }
  press(a) { if (!this.held.has(a)) this.hit.add(a); this.held.add(a); }
  release(a) { if (this.held.delete(a)) this.rel.add(a); }
  is(a) { return this.held.has(a); } down(a) { return this.hit.has(a); } up(a) { return this.rel.has(a); }
  glyph(a, xr) { return GLYPH[xr ? 'vr' : this.device][a] || a; }

  pad() { for (const g of navigator.getGamepads?.() || []) if (g && g.connected && g.mapping !== 'xr-standard' && g.buttons.length >= 10) return g; return null; }
  rumble(strong, weak, ms) { if (this.device !== 'pad') return; try { this.pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) }); } catch { /* unsupported */ } }

  poll(dt) {
    const k = this.keys; this.move.set((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0)); if (this.move.lengthSq() > 1) this.move.normalize();
    this.look.set(this.mouse.x * 0.0022, this.mouse.y * 0.0022).multiplyScalar(this.sens); this.mouse.set(0, 0);
    const g = this.pad(); if (g) {
      const map = this.ui ? PADUI : PAD, ax = i => { const v = g.axes[i] || 0; return v; }, stick = (x, y) => { const m = Math.hypot(x, y), d = 0.14; if (m < d) return [0, 0]; const s = Math.min(1, (m - d) / (0.96 - d)) / m; return [x * s, y * s]; };
      for (let i = 0; i < g.buttons.length; i++) { const v = g.buttons[i].value > 0.35 || g.buttons[i].pressed, p = this.padPrev[i]; if (v !== !!p) { this.padPrev[i] = v; if (v) { this.device = 'pad'; if (map[i]) this.press(map[i]); } else for (const m of [PAD, PADUI]) if (m[i]) this.release(m[i]); } }
      const [lx, ly] = stick(ax(0), ax(1)), [rx, ry] = stick(ax(2), ax(3)); if (lx || ly || rx || ry) this.device = 'pad';
      if (lx || ly) this.move.set(lx, -ly); const cv = v => Math.sign(v) * Math.pow(Math.abs(v), 1.7); this.look.x += cv(rx) * 3.3 * dt * this.sens; this.look.y += cv(ry) * 2.3 * dt * this.sens;
      if (this.ui) { const dir = Math.abs(lx) > Math.abs(ly) ? (lx > 0.55 ? 'right' : lx < -0.55 ? 'left' : '') : (ly > 0.55 ? 'down' : ly < -0.55 ? 'up' : ''); for (const d of ['up', 'down', 'left', 'right']) if (d === dir) { this.repeat[d] = (this.repeat[d] ?? 0) - dt; if (this.repeat[d] <= 0) { this.hit.add(d); this.repeat[d] = this.repeat['_' + d] ? 0.12 : 0.38; this.repeat['_' + d] = 1; } } else { this.repeat[d] = 0; this.repeat['_' + d] = 0; } if (Math.abs(ry) > 0.2) this.scroll = (this.scroll || 0) + ry * 900 * dt; }
    }
    if (this.invert) this.look.y *= -1;
  }

  /** Reads the headset and controllers, in the headset's own space. */
  pollXR(frame, space) {
    const hp = frame.getViewerPose(space); if (hp) { const t = hp.transform; this.head.pos.copy(t.position); this.head.quat.copy(t.orientation); }
    for (const h of [this.left, this.right]) { h.was = h.now; h.now = {}; h.on = false; }
    for (const s of frame.session.inputSources) {
      const h = s.handedness === 'left' ? this.left : s.handedness === 'right' ? this.right : null; if (!h || !s.gamepad) continue;
      const g = s.gripSpace && frame.getPose(s.gripSpace, space), r = s.targetRaySpace && frame.getPose(s.targetRaySpace, space); if (!g && !r) continue;
      h.on = true; h.pos.copy((g || r).transform.position); h.quat.copy((r || g).transform.orientation); h.gp = s.gamepad; const b = s.gamepad.buttons, v = i => b[i]?.value || (b[i]?.pressed ? 1 : 0);
      h.trigger = v(0); h.grip = v(1); const n = s.gamepad.axes.length; h.sx = s.gamepad.axes[n > 2 ? 2 : 0] || 0; h.sy = s.gamepad.axes[n > 2 ? 3 : 1] || 0;
      h.now = { trigger: h.trigger > (h.was.trigger ? 0.35 : 0.55), grip: h.grip > (h.was.grip ? 0.3 : 0.5), stick: !!b[3]?.pressed, a: !!b[4]?.pressed, b: !!b[5]?.pressed, l: h.sx < -0.6, r: h.sx > 0.6, u: h.sy < -0.6, d: h.sy > 0.6 };
    }
  }
  end() { this.hit.clear(); this.rel.clear(); this.typed.length = 0; this.scroll = 0; this.pointer.click = false; this.pointer.moved = false; }
}
export const input = new Input();
