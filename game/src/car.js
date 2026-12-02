// One racing car: its state on the road and its lap bookkeeping.
// The physics step lives in physics.js; this file only builds and resets cars.
import { CARS } from './config.js';

/** A fresh car on the grid. `slot` is 0 for pole, counting back. */
export function makeCar(def, name, isPlayer, slot, track) {
  const car = {
    def,
    name,
    isPlayer,
    slot,
    // Pose and motion.
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    speed: 0, // px/s along the heading
    steerVis: 0, // smoothed steering, for the drawn wheels
    drifting: false,
    offTrack: false,
    scraping: false,
    // Road position.
    sample: 0,
    distAlong: 0, // px along the centreline this lap, 0..length
    lap: 1,
    nextCp: 0, // next checkpoint index to cross
    progress: 0, // lap * length + distAlong, for positions
    // Timing.
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    // AI only: where this driver likes to sit on the road.
    lane: 0,
    // Visuals.
    smoke: 0,
  };
  placeOnGrid(car, track);
  return car;
}

/** Put a car on its grid slot, just behind the start line. */
export function placeOnGrid(car, track) {
  const row = Math.floor(car.slot / 2);
  const side = car.slot % 2 === 0 ? -1 : 1;
  const back = 26 + row * 46;
  const index = Math.round((track.length - back) / track.stepLen) % track.count;
  const s = track.samples[index];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  const lat = side * 22;
  car.x = s.x + nx * lat;
  car.y = s.y + ny * lat;
  car.angle = s.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sample = index;
  car._prevSample = index;
  car.distAlong = track.length - back;
  car.lap = 1;
  car.nextCp = 0;
  car.progress = car.distAlong;
  car.raceTime = 0;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
  car.drifting = false;
  car.offTrack = false;
  car.scraping = false;
}

/** The player car definition for a menu pick (0, 1 or 2). */
export function playerCarDef(pick) {
  return CARS[pick % CARS.length];
}
