import { AudioEngine } from './audio.js';
import { Game, GAME_STATES } from './game.js';
import { CanvasRenderer } from './hud.js';
import { UIController } from './ui.js';
import { InputHandler } from './input.js';

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const audio = new AudioEngine();
  const game = new Game({ audio });
  const renderer = new CanvasRenderer(canvas);
  const ui = new UIController(game, renderer);
  const input = new InputHandler(canvas, game, ui);

  game.onStateChange = (state) => {
    ui.syncScreens(state);
  };

  input.attach();
  window.addEventListener('resize', () => renderer.resizeForDPR());

  let lastTime = performance.now();
  let hudSyncTimer = 0;

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    game.update(dt);
    renderer.render(game);

    hudSyncTimer += dt;
    if (game.state === GAME_STATES.PLAYING && hudSyncTimer >= 0.08) {
      hudSyncTimer = 0;
      ui.syncHUD(game);
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

bootstrap();
