// Duskline Grand Prix — tuning numbers, cars and the circuit.
// One file, one job: every number the rest of the game balances on lives here,
// so a tweak never means hunting through the physics or the renderer.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const CAMERA_ZOOM = 0.62; // how much of the circuit one frame shows
export const KMH_PER_PXS = 0.38; // pixels-per-second to displayed km/h

// The Duskline Loop: a keyhole circuit, about 10.5 km of road in world units.
// Long main straight, a tight hairpin at the far right, a fast downhill
// sweeper, an S through the trees up top, and a late chicane that punishes
// anyone who brakes late.
export const TRACK = {
  width: 96,
  points: [
    [600, 2600], [1800, 2700], [3000, 2640], [3960, 2480],
    [4480, 2000], [4320, 1400], [3600, 1120], [2800, 860],
    [2000, 920], [1320, 1220], [1000, 1720], [700, 2120],
  ],
};

// The three cars the player can pick. Same engine, three silhouettes:
// a wedge that is quick but slides, a coupe in the middle, a boxy 4x4
// that grips and forgives. top is km/h, accel is px/s^2, grip is how fast
// the car stops sliding sideways, steer is radians per second at full lock.
export const CARS = [
  { id: 'kestrel', name: 'Kestrel S', color: '#ffcf3f', dark: '#c79a12', top: 238, accel: 430, grip: 2.4, steer: 2.45, shape: 'wedge' },
  { id: 'bison', name: 'Bison GT', color: '#e8443a', dark: '#a52a22', top: 216, accel: 470, grip: 3.4, steer: 2.8, shape: 'coupe' },
  { id: 'marmot', name: 'Marmot 4x4', color: '#3f9e4d', dark: '#276b31', top: 196, accel: 510, grip: 4.6, steer: 3.1, shape: 'truck' },
];

// The five rivals. Skill 1.0 is a clean club driver; lower is slower through
// the corners and later on the brakes, so the field stays close all race.
export const RIVALS = [
  { name: 'Vera', color: '#4aa8ff', dark: '#2a6cb0', shape: 'coupe', car: 1, skill: 0.99 },
  { name: 'Odo', color: '#ff7ad9', dark: '#b04a8f', shape: 'wedge', car: 0, skill: 0.97 },
  { name: 'Mika', color: '#ff8c2e', dark: '#b25c12', shape: 'truck', car: 2, skill: 0.95 },
  { name: 'Rook', color: '#9b6bff', dark: '#6440b0', shape: 'coupe', car: 1, skill: 0.93 },
  { name: 'Pip', color: '#2ee6c8', dark: '#159a86', shape: 'wedge', car: 0, skill: 0.91 },
];

export const PLAYER_COLORS = ['#ffcf3f', '#e8443a', '#3f9e4d'];
