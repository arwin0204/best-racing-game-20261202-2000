// The race itself: menu, countdown lights, laps, positions and the results.
// The frame loop calls update() every fixed step; the renderer reads the
// state this file keeps. Audio cues go out as events the main loop picks up.
import { CARS, LAPS, RIVALS, STEP } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, placeOnGrid, playerCarDef } from './car.js';
import { stepCar } from './physics.js';
import { aiInput, trafficInput } from './ai.js';
import { createRandom, range } from './random.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3.6; // three red lights, then green

/** A whole new game: track, grid, effects and the menu selection. */
export function createGame(seed) {
  const rng = createRandom(seed);
  const track = buildTrack();
  const game = {
    seed,
    track,
    screen: SCREEN_MENU,
    cars: [],
    player: null,
    pick: 1, // Bison GT, the balanced one, selected at the menu
    countdown: 0,
    lights: 0,
    goFlash: 0,
    message: '',
    messageT: 0,
    raceClock: 0,
    positions: [],
    events: [], // {type: 'beep'|'lap'|'finish'|'go', ...} for the audio
    fx: { smoke: [], sparks: [], skids: [] },
    camera: { x: 0, y: 0, zoom: 0.62 },
    results: null,
    finishSimT: 0,
    pausedFrom: null,
  };
  buildGrid(game, rng);
  return game;
}

function buildGrid(game, rng) {
  const track = game.track;
  game.cars = [];
  const playerDef = playerCarDef(game.pick);
  const player = makeCar(playerDef, 'You', true, 0, track);
  player.lane = 0;
  game.cars.push(player);
  game.player = player;
  RIVALS.forEach((r, i) => {
    const def = CARS[r.car];
    const car = makeCar(def, r.name, false, i + 1, track);
    car.skill = r.skill;
    car.lane = range(rng, -24, 24);
    game.cars.push(car);
  });
  game.positions = game.cars.map((c) => c);
}

/** The menu pick changed: rebuild the grid with the new car. */
export function reselectCar(game) {
  const rng = createRandom(game.seed + 31);
  buildGrid(game, rng);
}

/** Lights out: the race starts from the grid. */
export function startRace(game) {
  for (const car of game.cars) placeOnGrid(car, game.track);
  game.screen = SCREEN_COUNTDOWN;
  game.countdown = COUNTDOWN_SECONDS;
  game.lights = 0;
  game.goFlash = 0;
  game.raceClock = 0;
  game.results = null;
  game.finishSimT = 0;
  game.fx.smoke.length = 0;
  game.fx.sparks.length = 0;
  game.fx.skids.length = 0;
  game.message = '';
  game.events.push({ type: 'beep', n: 0 });
}

/** Back to the menu from anywhere. */
export function toMenu(game) {
  game.screen = SCREEN_MENU;
  const rng = createRandom(game.seed + 31);
  buildGrid(game, rng);
}

export function pauseGame(game) {
  if (game.screen === SCREEN_RACING) {
    game.pausedFrom = SCREEN_RACING;
    game.screen = SCREEN_PAUSED;
  }
}

export function resumeGame(game) {
  if (game.screen === SCREEN_PAUSED) game.screen = game.pausedFrom || SCREEN_RACING;
}

/** Format a time as m:ss.mmm. */
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Positions, best first, by lap progress. */
export function computePositions(game) {
  return [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function crossStartLine(car, prevDist, trackLen) {
  return prevDist > trackLen * 0.85 && car.distAlong < trackLen * 0.15;
}

function stepRaceCar(game, car, input, dt) {
  const prevDist = car.distAlong;
  stepCar(car, input, game.track, dt, game.fx);
  // Lap counting: crossing the line only counts with all checkpoints done.
  if (!car.finished && crossStartLine(car, prevDist, game.track.length)) {
    if (car.nextCp === 3) {
      const lapTime = car.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap += 1;
      car.nextCp = 0;
      car.lapStart = car.raceTime;
      if (car.isPlayer) {
        game.events.push({ type: 'lap', lap: car.lap });
        game.message = car.lap > LAPS ? 'FINISH!' : `LAP ${Math.min(car.lap, LAPS)} / ${LAPS}`;
        game.messageT = 1.6;
      }
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = car.raceTime;
        if (car.isPlayer) {
          game.events.push({ type: 'finish' });
          finishRace(game);
        }
      }
    } else {
      // Crossed the line without the checkpoints: no lap, keep going.
      car.nextCp = 0;
    }
  }
  car.raceTime += dt;
}

function finishRace(game) {
  game.screen = SCREEN_FINISHED;
  game.finishSimT = 0;
  game.message = '';
  game.messageT = 0;
  game.results = computePositions(game).map((c) => ({
    name: c.name,
    isPlayer: c.isPlayer,
    color: c.def.color,
    time: c.finished ? c.finishTime : null,
    bestLap: c.bestLap,
    lap: c.lap,
  }));
}

/** One fixed step of the race. `input` is the player's controls. */
export function updateGame(game, input, dt) {
  if (game.screen === SCREEN_COUNTDOWN) {
    const prevLights = game.lights;
    game.countdown -= dt;
    game.lights = Math.max(0, Math.min(3, 3 - Math.floor(game.countdown / 1.2)));
    if (game.lights !== prevLights && game.lights > 0) {
      game.events.push({ type: 'beep', n: game.lights });
    }
    if (game.countdown <= 0) {
      game.screen = SCREEN_RACING;
      game.goFlash = 1.0;
      game.events.push({ type: 'go' });
    }
    return;
  }
  if (game.screen !== SCREEN_RACING && game.screen !== SCREEN_FINISHED) return;

  // After the player finishes, the rivals keep driving until they finish
  // or the results have simmered long enough to call it.
  if (game.screen === SCREEN_FINISHED) {
    game.finishSimT += dt;
    let allDone = true;
    for (const car of game.cars) {
      if (car.finished) continue;
      allDone = false;
      const ai = trafficInput(aiInput(car, game.track, game.player), car, game.cars, game.track);
      stepRaceCar(game, car, ai, dt);
    }
    if ((allDone || game.finishSimT > 25) && game.results) {
      game.results = computePositions(game).map((c) => ({
        name: c.name,
        isPlayer: c.isPlayer,
        color: c.def.color,
        time: c.finished ? c.finishTime : null,
        bestLap: c.bestLap,
        lap: c.lap,
      }));
    }
    updateFx(game, dt);
    return;
  }

  game.raceClock += dt;
  if (game.goFlash > 0) game.goFlash -= dt;
  if (game.messageT > 0) {
    game.messageT -= dt;
    if (game.messageT <= 0) game.message = '';
  }

  // The player drives; the rivals drive themselves.
  const playerInput = {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    drift: input.drift,
  };
  stepRaceCar(game, game.player, playerInput, dt);
  for (const car of game.cars) {
    if (car.isPlayer || car.finished) continue;
    const ai = trafficInput(aiInput(car, game.track, game.player), car, game.cars, game.track);
    stepRaceCar(game, car, ai, dt);
  }
  game.positions = computePositions(game);
  updateFx(game, dt);
}

function updateFx(game, dt) {
  for (const p of game.fx.smoke) {
    p.life -= dt;
    p.r += 26 * dt;
  }
  game.fx.smoke = game.fx.smoke.filter((p) => p.life > 0);
  for (const p of game.fx.sparks) p.life -= dt;
  game.fx.sparks = game.fx.sparks.filter((p) => p.life > 0);
  for (const p of game.fx.skids) p.life -= dt;
  game.fx.skids = game.fx.skids.filter((p) => p.life > 0);
}

/** The player's current position, 1-based. */
export function playerPosition(game) {
  return game.positions.indexOf(game.player) + 1;
}

export { LAPS, STEP };
