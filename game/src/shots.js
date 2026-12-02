// The screenshot scenes behind ?shot=start|play|end. Each one runs the
// real race forward from a fresh game for a fixed number of steps, with the
// autopilot at the wheel of the player's car, so the frame is what a short
// game really looks like — and the same seed always gives the same frame.
import { CAMERA_ZOOM, STEP } from './config.js';
import { autopilotInput } from './ai.js';
import { startRace, updateGame, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING } from './race.js';

const PLAY_SECONDS = 16; // lap 1, the field still bunched through the first bends
const END_LIMIT_SECONDS = 420;
const END_SETTLE_SECONDS = 20; // let the rivals cross the line for real times

/** Run `seconds` of race with every car on autopilot, in fixed steps. */
function simulate(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.screen === SCREEN_FINISHED) break;
    // Drive the player's car with the autopilot through the same update
    // the live game uses: fake the input object the loop reads.
    const input = autopilotInput(game.player, game.track);
    const keys = {
      up: input.throttle > 0,
      down: input.brake > 0,
      left: input.steer < -0.05,
      right: input.steer > 0.05,
      drift: input.drift,
    };
    updateGame(game, keys, STEP);
  }
}

/** Snap the camera onto the player so the staged frame is framed at once. */
function snapCamera(game) {
  const zoom = CAMERA_ZOOM;
  game.camera.x = game.player.x - 1280 / 2 / zoom;
  game.camera.y = game.player.y - 720 / 2 / zoom;
  game.camera.zoom = zoom;
}

export function stageShot(name, game) {
  if (name === 'start') {
    startRace(game);
    // Two red lights on, the grid set, the HUD already up.
    game.screen = SCREEN_COUNTDOWN;
    game.countdown = 1.55;
    game.lights = 2;
    snapCamera(game);
    return;
  }
  if (name === 'play') {
    startRace(game);
    game.countdown = 0;
    game.screen = SCREEN_RACING;
    simulate(game, PLAY_SECONDS);
    snapCamera(game);
    return;
  }
  // end: race the whole distance, then let the field settle for the table.
  startRace(game);
  game.countdown = 0;
  game.screen = SCREEN_RACING;
  simulate(game, END_LIMIT_SECONDS);
  // The player has finished; keep the clock running so the rivals cross
  // the line too and the table shows real times, not just lap numbers.
  for (let i = 0; i < Math.round(END_SETTLE_SECONDS / STEP); i += 1) {
    updateGame(game, {}, STEP);
  }
  if (game.screen !== SCREEN_FINISHED) {
    // Safety net: if the autopilot somehow never finished, call it done
    // with the positions as they stand rather than hanging the shot.
    game.screen = SCREEN_FINISHED;
    game.results = game.positions.map((c) => ({
      name: c.name,
      isPlayer: c.isPlayer,
      color: c.def.color,
      time: c.finished ? c.finishTime : null,
      bestLap: c.bestLap,
      lap: c.lap,
    }));
  }
  snapCamera(game);
}
