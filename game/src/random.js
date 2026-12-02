// A tiny seeded random generator (mulberry32) so the trackside decoration,
// the rival grid and every screenshot scene are the same on every run
// for a given seed. Nothing here touches Math.random.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}

export function pick(rng, list) {
  if (list.length === 0) return undefined;
  return list[Math.floor(rng() * list.length)];
}

/** An integer in [min, max], inclusive, from the seeded generator. */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
