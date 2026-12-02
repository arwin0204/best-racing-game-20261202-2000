// The rival drivers and the autopilot that stages the screenshots.
// An AI driver aims at a point up the road, on its own racing line, and
// picks a target speed from how much the road bends ahead of it. The
// rubber band keeps the field close: a rival far behind the player gets a
// little extra pace, one far ahead loses a little, so a race is never
// decided on lap one.
import { KMH_PER_PXS } from './config.js';
import { lateralOffset, pointAhead } from './track.js';

/** Steering and pedals for one AI car this step. */
export function aiInput(car, track, player) {
  const def = car.def;
  const topSpeed = def.top / KMH_PER_PXS;
  // Look ahead further the faster the car goes.
  const look = 90 + Math.abs(car.speed) * 0.55;
  const target = pointAhead(track, car.sample, look);
  // The car's own line: its lane, eased toward the inside of the next bend.
  const bendAhead = pointAhead(track, car.sample, look + 160);
  const bend = bendAhead.curv;
  const inside = Math.max(-1, Math.min(1, bend * 900));
  const lane = car.lane * 0.55 - inside * 26;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Target speed from the bend ahead: flat out on the straight, lift early
  // for a corner. The corner speed comes from a lateral-grip limit,
  // v = sqrt(a / curvature), so a tight bend costs real speed but a
  // sweeper does not. Skill scales how late the driver brakes.
  const skill = car.skill ?? 0.92;
  const cornerSpeed = Math.sqrt(900 / Math.max(Math.abs(bend), 0.0002));
  let targetSpeed = Math.min(topSpeed, Math.max(200, cornerSpeed));
  targetSpeed *= 0.86 + 0.14 * skill;
  // Rubber band against the player, gentle enough not to feel rigged.
  if (player && !car.isPlayer && !player.finished) {
    const gap = player.progress - car.progress;
    if (gap > 500) targetSpeed *= 1.07;
    else if (gap < -500) targetSpeed *= 0.94;
  }
  const speed = Math.abs(car.speed);
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 25 ? 1 : 0;
  // Drift the hairpin when the bend is tight and the car is quick.
  const drift = Math.abs(bend) > 0.0016 && speed > 300 && Math.abs(diff) > 0.35;
  return { throttle, brake, steer, drift: drift ? true : false };
}

/** The same driver, at the wheel of the player's car: used by ?shot=. */
export function autopilotInput(car, track) {
  return aiInput(car, track, null);
}

/** Avoid piling into the car ahead: lift off when a car is just in front
 * of us on the road (higher progress, close ahead, same line). Cars
 * behind us never make us lift — that used to freeze the whole pack. */
export function trafficInput(base, car, others, track) {
  let gap = Infinity;
  for (const other of others) {
    if (other === car || other.finished) continue;
    const ahead = other.progress - car.progress;
    if (ahead <= 0 || ahead > 70) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const forward = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    if (forward <= 0) continue;
    const side = Math.abs(dx * -Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (side > 26) continue;
    if (ahead < gap) gap = ahead;
  }
  if (gap < 70 && base.throttle > 0) {
    return { ...base, throttle: 0, brake: gap < 34 ? 1 : base.brake };
  }
  return base;
}
