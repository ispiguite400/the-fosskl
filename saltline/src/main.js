/*
 * Boot: load the island and the forged models, fly the camera over the city
 * behind the title, then hand over to the game loop.
 */
import { Game } from './game/game.js';

const canvas = document.getElementById('view');
const bar = document.querySelector('#loading i'), label = document.querySelector('#loading span');
const game = window.SALTLINE = new Game(canvas);

let last = performance.now(), titleT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (game.world) {
    if (!game.started) {
      // the title flyover: a slow orbit round Downtown and the bay
      titleT += dt * 0.04;
      const r = 520, cx = -80, cz = 120;
      game.camera.position.set(cx + Math.cos(titleT) * r, 140 + Math.sin(titleT * 0.7) * 30, cz + Math.sin(titleT) * r);
      game.camera.lookAt(cx, 30, cz);
      game.hours = 17.6 + Math.sin(titleT * 0.5) * 0.4;
      game.sky.update(game.hours, dt, game.camera.position, game.camera, now / 1000, game.renderer);
      game.world.setNight(game.sky.night, now / 1000);
      const wu = game.world.waterUniforms; wu.uSky.value.copy(game.sky.skyColor); wu.uFog.value.copy(game.sky.fogColor); wu.uSun.value.copy(game.sky.sunDir); wu.uSunCol.value.copy(game.sky.sunColor);
    }
    try { game.update(dt); } catch (e) { console.error(e); }
    game.render();
  }
  requestAnimationFrame(frame);
}

async function boot() {
  try {
    await game.load((k, what) => { bar.style.width = (k * 100).toFixed(0) + '%'; label.textContent = what; });
  } catch (e) {
    label.textContent = 'Could not load: ' + e.message + ' — serve the folder over HTTP (see README).';
    console.error(e); return;
  }
  document.getElementById('loading').classList.add('done');
  requestAnimationFrame(frame);
  const title = document.getElementById('title');
  title.classList.add('show');
  const cont = title.querySelector('[data-a=continue]');
  if (!game.hasSave()) cont.disabled = true;
  const go = (fn) => { game.audio.start(); title.classList.remove('show'); fn(); };
  title.querySelector('[data-a=new]').onclick = () => go(() => game.newGame());
  cont.onclick = () => go(() => game.continueGame());
  title.querySelector('[data-a=settings]').onclick = () => { game.audio.start(); game.ui.settings(() => game.ui.close()); };
  title.querySelector('[data-a=controls]').onclick = () => game.ui.controls(() => game.ui.close());
  // a hook for automated checks: ?auto=new starts a game straight away
  const q = new URLSearchParams(location.search);
  if (q.get('auto') === 'new') go(() => game.newGame());
}
boot();
