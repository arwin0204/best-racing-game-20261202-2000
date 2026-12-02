// Arcade car dynamics: throttle, braking, steering, drift and the walls.
// The car has a heading and a velocity; grip blends the velocity toward the
// heading each step, so a car slides when grip is low and bites when it is
// high. The handbrake cuts grip and adds steering, which is how the hairpin
// is taken fast — at the price of speed and tyre smoke.
import { KMH_PER_PXS, STEP } from './config.js';
import { lateralOffset, nearestSample } from './track.js';

/** Advance one car by `dt` seconds. `input` is {throttle, brake, steer, drift}. */
export function stepCar(car, input, track, dt, fx) {
  const def = car.def;
  const topSpeed = (def.top / KMH_PER_PXS); // km/h -> px/s

  // Steering: full lock only at low speed, easing off as the car gets quick.
  const speed01 = Math.min(1, Math.abs(car.speed) / topSpeed);
  const steerAuthority = def.steer * (1 - 0.55 * speed01) * (input.drift ? 1.45 : 1);
  car.angle += input.steer * steerAuthority * dt * (car.speed >= 0 ? 1 : -1);
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Throttle and braking along the heading.
  const fx0 = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (input.throttle > 0 && car.speed < topSpeed) {
    car.speed += def.accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    car.speed -= (input.brake > 0.5 ? 620 : 300) * dt;
    if (car.speed < -90) car.speed = -90; // a short reverse, no more
  }
  // Rolling drag and (off the asphalt) heavy dirt drag.
  car.speed -= car.speed * (car.offTrack ? 0.9 : 0.12) * dt;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // Velocity follows the heading, blended by grip. Drifting cuts the blend
  // so the tail steps out; the car keeps its old direction for a moment.
  const grip = input.drift ? def.grip * 0.32 : def.grip;
  const blend = Math.min(1, grip * dt);
  const wantVx = fx0 * car.speed;
  const wantVy = fy * car.speed;
  const oldVx = car.vx;
  const oldVy = car.vy;
  car.vx += (wantVx - car.vx) * blend;
  car.vy += (wantVy - car.vy) * blend;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // How sideways is the car travelling? That is the drift, and it costs speed.
  const forward = car.vx * fx0 + car.vy * fy;
  const side = Math.abs(car.vx * -fy + car.vy * fx0);
  car.drifting = input.drift && Math.abs(car.speed) > 120 && side > 40;
  if (car.drifting) {
    car.speed -= Math.abs(car.speed) * 0.25 * dt;
    if (fx && Math.abs(car.speed) > 60) {
      fx.smoke.push({ x: car.x - fx0 * 14, y: car.y - fy * 14, life: 0.7, max: 0.7, r: 7 });
    }
  }

  // Where is the road? Nearest sample, then the wall.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const s = track.samples[near.index];
  const lat = lateralOffset(track, near.index, car.x, car.y);
  const half = track.width / 2 - 13; // car half-width from the white line
  car.offTrack = Math.abs(lat) > track.width / 2;
  car.scraping = false;
  if (Math.abs(lat) > half) {
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const over = Math.abs(lat) - half;
    const sign = lat > 0 ? 1 : -1;
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    // Kill the velocity into the wall, keep the rest: a scrape, not a stop.
    const intoWall = car.vx * nx * sign + car.vy * ny * sign;
    if (intoWall > 0) {
      car.vx -= nx * sign * intoWall * 1.4;
      car.vy -= ny * sign * intoWall * 1.4;
      car.speed *= 0.86;
    }
    car.scraping = true;
    if (fx && Math.abs(car.speed) > 80) {
      fx.sparks.push({ x: car.x + nx * sign * 14, y: car.y + ny * sign * 14, life: 0.35, max: 0.35 });
    }
  }

  // Skid marks while the car is really sliding.
  if (fx && car.drifting && Math.abs(car.speed) > 90) {
    fx.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 2.4, max: 2.4 });
    if (fx.skids.length > 420) fx.skids.splice(0, fx.skids.length - 420);
  }

  // Lap bookkeeping: how far along the centreline, with wrap handling.
  if (car._prevSample === undefined) car._prevSample = near.index;
  let dIndex = near.index - car._prevSample;
  const n = track.count;
  if (dIndex > n / 2) dIndex -= n;
  if (dIndex < -n / 2) dIndex += n;
  car._prevSample = near.index;
  car.distAlong += dIndex * track.stepLen;
  if (car.distAlong >= track.length) car.distAlong -= track.length;
  if (car.distAlong < 0) car.distAlong += track.length;

  // Checkpoints in order, then the line: only then does a lap count.
  const cps = track.checkpoints;
  if (car.nextCp < 3 && car.distAlong >= cps[car.nextCp] && car.distAlong < cps[car.nextCp] + 220) {
    car.nextCp += 1;
  }
  car.progress = (car.lap - 1) * track.length + car.distAlong;
  return car;
}

/** The speed the HUD shows, in km/h. */
export function kmh(car) {
  return Math.round(Math.abs(car.speed) * KMH_PER_PXS);
}

export { STEP };
