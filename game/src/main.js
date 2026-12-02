// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// menu, countdown, racing, paused and finished.
//
// ?seed=N fixes the rivals and the decoration. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP, VIEW_H, VIEW_W } from './config.js';
import { createGame, pauseGame, reselectCar, resumeGame, startRace, toMenu, updateGame, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_MENU, SCREEN_PAUSED, SCREEN_RACING } from './race.js';
import { createRenderer, menuHit, resultsHit } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const status = document.getElementById('status');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

function announce(text) {
  status.textContent = text;
}

/** Drain the race's sound events into the synth. */
function drainEvents() {
  for (const event of game.events) {
    if (event.type === 'beep') audio.beep(event.n);
    else if (event.type === 'go') audio.go();
    else if (event.type === 'lap') audio.lap();
    else if (event.type === 'finish') audio.finish();
  }
  game.events.length = 0;
}

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot === 'start' || shot === 'play' || shot === 'end') {
  runShot(shot);
} else {
  // ---- the live game loop ----
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    acc += elapsed;

    audio.unlock();
    handleKeys();
    handleClicks();

    while (acc >= STEP) {
      if (game.screen === SCREEN_RACING || game.screen === SCREEN_COUNTDOWN || game.screen === SCREEN_FINISHED) {
        updateGame(game, input.state, STEP);
      }
      acc -= STEP;
    }
    drainEvents();
    const racing = game.screen === SCREEN_RACING || game.screen === SCREEN_COUNTDOWN;
    const speed01 = Math.min(1, Math.abs(game.player.speed) / 620);
    audio.engine(speed01, input.state.up, game.player.drifting, racing);
    renderer.draw(game);
    input.endFrame();
  }

  function handleKeys() {
    if (input.wasPressed('Enter')) {
      if (game.screen === SCREEN_MENU) startRace(game);
      else if (game.screen === SCREEN_FINISHED) startRace(game);
    }
    if (input.wasPressed('KeyP')) {
      if (game.screen === SCREEN_RACING) pauseGame(game);
      else if (game.screen === SCREEN_PAUSED) resumeGame(game);
    }
    if (input.wasPressed('KeyM')) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off' : 'Sound on');
    }
    if (input.wasPressed('KeyR')) {
      if (game.screen === SCREEN_RACING || game.screen === SCREEN_PAUSED || game.screen === SCREEN_FINISHED) startRace(game);
    }
    if (input.wasPressed('Escape')) {
      if (game.screen !== SCREEN_MENU) toMenu(game);
    }
    if (game.screen === SCREEN_MENU) {
      if (input.wasPressed('ArrowLeft') || input.wasPressed('KeyA')) {
        game.pick = (game.pick + 2) % 3;
        reselectCar(game);
      }
      if (input.wasPressed('ArrowRight') || input.wasPressed('KeyD')) {
        game.pick = (game.pick + 1) % 3;
        reselectCar(game);
      }
    }
  }

  function handleClicks() {
    let click;
    while ((click = input.consumeClick())) {
      audio.unlock();
      if (game.screen === SCREEN_MENU) {
        const hit = menuHit(click.x, click.y);
        if (hit === 'start') startRace(game);
        else if (hit && hit.startsWith('car')) {
          game.pick = Number(hit.slice(3));
          reselectCar(game);
        }
      } else if (game.screen === SCREEN_FINISHED) {
        const hit = resultsHit(click.x, click.y);
        if (hit === 'again') startRace(game);
        else if (hit === 'menu') toMenu(game);
      }
    }
  }

  requestAnimationFrame(frame);
}
