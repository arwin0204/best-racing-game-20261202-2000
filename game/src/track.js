// The circuit: a closed Catmull-Rom spline through the control points in
// config.js, sampled into a dense polyline the physics and the AI share.
// Everything about "where is the road" comes from here.
import { TRACK } from './config.js';

const SAMPLES_PER_SPAN = 48;

/** Catmull-Rom interpolation between four control points. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline. Returns the track object the whole game uses. */
export function buildTrack() {
  const pts = TRACK.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
    }
  }
  // Cumulative distance and heading per sample.
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - raw[i][0];
    const dy = next[1] - raw[i][1];
    const seg = Math.hypot(dx, dy);
    samples.push({ x: raw[i][0], y: raw[i][1], angle: Math.atan2(dy, dx), cum: length, seg });
    length += seg;
  }
  const stepLen = length / samples.length;
  // Smoothed curvature per sample: how much the heading turns over the next
  // 60 px of road. The AI reads it to pick a corner speed.
  for (let i = 0; i < samples.length; i += 1) {
    const ahead = samples[(i + 12) % samples.length];
    const behind = samples[(i - 12 + samples.length) % samples.length];
    let turn = ahead.angle - behind.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples[i].curv = turn / (24 * stepLen);
  }
  return {
    width: TRACK.width,
    samples,
    length,
    stepLen,
    count: samples.length,
    // Lap gates: the start line plus three checkpoints, in track order.
    // A lap only counts when all three were crossed in order.
    checkpoints: [0.25, 0.5, 0.75].map((f) => f * length),
  };
}

/** The sample nearest (x, y), searching a window around a hint index. */
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  let best = hint;
  let bestD = Infinity;
  const window = 40;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (a teleport, a fresh start), fall back to a full scan.
  if (bestD > (track.width * 2.2) * (track.width * 2.2)) {
    for (let i = 0; i < n; i += 1) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** The centreline point `ahead` px along the road from sample `index`. */
export function pointAhead(track, index, ahead) {
  const steps = Math.round(ahead / track.stepLen);
  const s = track.samples[(((index + steps) % track.count) + track.count) % track.count];
  return s;
}

/** Signed lateral offset of (x, y) from the centreline at sample `index`. */
export function lateralOffset(track, index, x, y) {
  const s = track.samples[index];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return (x - s.x) * nx + (y - s.y) * ny;
}

/** The circuit's bounding box, for the minimap. */
export function trackBounds(track) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return { minX, minY, maxX, maxY };
}
