/*
 * Input: keyboard, mouse (pointer lock) and a standard gamepad, as actions.
 *
 * Everything asks about actions ("enter", "fire") rather than keys, so the
 * game runs the same on a pad. Pressed() is true for one frame; down() while
 * held. Sticks come back as axes in -1..1.
 */
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const BIND = {
  jump:     { keys: ['Space'], pad: [PAD.A] },
  sprint:   { keys: ['ShiftLeft', 'ShiftRight'], pad: [PAD.A] },
  enter:    { keys: ['KeyF'], pad: [PAD.Y] },
  fire:     { mouse: [0], pad: [PAD.RT] },
  aim:      { mouse: [2], pad: [PAD.LT] },
  reload:   { keys: ['KeyR'], pad: [PAD.B] },
  nextWeapon: { keys: ['KeyE'], pad: [PAD.RB] },
  prevWeapon: { keys: ['KeyQ'], pad: [] },
  swap:     { keys: ['Tab'], pad: [PAD.DOWN] },               // hold for the character wheel
  phone:    { keys: ['KeyT'], pad: [PAD.UP] },                  // not ArrowUp: that drives forward
  map:      { keys: ['KeyM'], pad: [PAD.BACK] },
  pause:    { keys: ['Escape', 'KeyP'], pad: [PAD.START] },
  ability:  { keys: ['KeyC'], pad: [PAD.LS] },
  camera:   { keys: ['KeyV'], pad: [PAD.RS] },
  handbrake:{ keys: ['Space'], pad: [PAD.RB] },
  horn:     { keys: ['KeyH'], pad: [PAD.LS] },
  radio:    { keys: ['Period', 'KeyN'], pad: [PAD.RIGHT] },
  radioOff: { keys: ['Comma'], pad: [PAD.LEFT] },
  confirm:  { keys: ['Enter', 'Space'], pad: [PAD.A] },
  back:     { keys: ['Escape', 'Backspace'], pad: [PAD.B] },
  up:       { keys: ['ArrowUp', 'KeyW'], pad: [PAD.UP] },
  down:     { keys: ['ArrowDown', 'KeyS'], pad: [PAD.DOWN] },
  left:     { keys: ['ArrowLeft', 'KeyA'], pad: [PAD.LEFT] },
  right:    { keys: ['ArrowRight', 'KeyD'], pad: [PAD.RIGHT] },
  skip:     { keys: ['Enter'], pad: [PAD.X] },
  mute:     { keys: ['KeyU'] }
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = new Set();
    // taps: a key or click that went down since the last frame counts for that frame even if it is
    // already up again, so a quick tap is never lost between two frames on a slow machine
    this.tapKeys = new Set(); this.tapMouse = new Set();
    this.prev = new Set();
    this.now = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.pad = null;
    this.usingPad = false;
    this.sens = 1;
    this.invertY = false;
    this.locked = false;
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code); this.tapKeys.add(e.code); this.usingPad = false;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.clear(); });
    canvas.addEventListener('mousedown', (e) => { this.mouse.add(e.button); this.tapMouse.add(e.button); this.usingPad = false; if (this.wantLock && !this.locked) this.lock(); });
    addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { this.mdx += e.movementX; this.mdy += e.movementY; } });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    // browsers swallow the Esc that releases the mouse, so losing the lock is how we hear "pause"
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked && this.onUnlock) this.onUnlock();
    });
    this.wantLock = false;
  }
  lock() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed yet */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  // call once per frame, before the game reads input
  poll() {
    this.prev = this.now;
    this.now = new Set();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    if (this.pad && this.pad.buttons.some((b) => b.pressed)) this.usingPad = true;
    for (const [name, b] of Object.entries(BIND)) {
      let on = false;
      if (b.keys) for (const k of b.keys) if (this.keys.has(k) || this.tapKeys.has(k)) on = true;
      if (b.mouse) for (const m of b.mouse) if (this.mouse.has(m) || this.tapMouse.has(m)) on = true;
      if (this.pad && b.pad) for (const i of b.pad) { const bt = this.pad.buttons[i]; if (bt && (bt.pressed || bt.value > 0.4)) on = true; }
      if (on) this.now.add(name);
    }
    // a tap held over from a frame where the key was both pressed and released counts once, now;
    // keep a tap for one more frame if this frame already shows it down, so released() still fires next frame
    this.tapKeys.clear(); this.tapMouse.clear();
    // the look delta for this frame
    this.lookX = this.mdx * 0.0022 * this.sens; this.lookY = this.mdy * 0.0022 * this.sens * (this.invertY ? -1 : 1);
    this.mdx = 0; this.mdy = 0;
    if (this.pad) {
      const rx = dz(this.pad.axes[2] || 0), ry = dz(this.pad.axes[3] || 0);
      this.lookX += rx * 0.045 * this.sens; this.lookY += ry * 0.035 * this.sens * (this.invertY ? -1 : 1);
    }
    this.wheelDelta = this.wheel; this.wheel = 0;
  }
  down(a) { return this.now.has(a); }
  pressed(a) { return this.now.has(a) && !this.prev.has(a); }
  released(a) { return !this.now.has(a) && this.prev.has(a); }
  // movement: x right, y forward (-1..1)
  move() {
    let x = 0, y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.pad) { x += dz(this.pad.axes[0] || 0); y -= dz(this.pad.axes[1] || 0); }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  // driving: throttle 0..1, brake 0..1, steer -1..1 (right +)
  drive() {
    let t = 0, b = 0, s = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) t = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) b = 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) s += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) s -= 1;
    if (this.pad) {
      t = Math.max(t, this.pad.buttons[PAD.RT] ? this.pad.buttons[PAD.RT].value : 0);
      b = Math.max(b, this.pad.buttons[PAD.LT] ? this.pad.buttons[PAD.LT].value : 0);
      s += dz(this.pad.axes[0] || 0);
    }
    return { throttle: t, brake: b, steer: Math.max(-1, Math.min(1, s)) };
  }
  rumble(strong, weak, ms) {
    const a = this.pad && this.pad.vibrationActuator;
    if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms || 120, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
function dz(v) { const d = 0.16; return Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d); }
