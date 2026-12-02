// Every pixel the game draws: the circuit, the cars, the particles and
// the whole interface (menu, HUD, minimap, results). The camera follows
// the player's car; the menu and the results are drawn on a still frame.
import { CARS, CAMERA_ZOOM, KMH_PER_PXS, LAPS, VIEW_H, VIEW_W } from './config.js';
import { createRandom, range } from './random.js';
import { trackBounds } from './track.js';
import { kmh } from './physics.js';
import { formatTime, playerPosition, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_MENU, SCREEN_PAUSED, SCREEN_RACING } from './race.js';

const GRASS_A = '#4a8a42';
const GRASS_B = '#43803c';
const ASPHALT = '#3d4048';
const EDGE = '#e8e8e8';

// Menu hit areas, shared with main.js so clicks land where the paint is.
export const MENU = {
  start: { x: 490, y: 600, w: 300, h: 64 },
  cars: [
    { x: 250, y: 420, w: 240, h: 150 },
    { x: 520, y: 420, w: 240, h: 150 },
    { x: 790, y: 420, w: 240, h: 150 },
  ],
};
export const RESULTS = {
  again: { x: 440, y: 600, w: 180, h: 56 },
  menu: { x: 660, y: 600, w: 180, h: 56 },
};

function inRect(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function menuHit(x, y) {
  if (inRect(MENU.start, x, y)) return 'start';
  for (let i = 0; i < MENU.cars.length; i += 1) {
    if (inRect(MENU.cars[i], x, y)) return `car${i}`;
  }
  return null;
}

export function resultsHit(x, y) {
  if (inRect(RESULTS.again, x, y)) return 'again';
  if (inRect(RESULTS.menu, x, y)) return 'menu';
  return null;
}

/** Build the renderer: precompute the trackside decoration once. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const decor = { trees: [], bushes: [], stacks: [] };
  let trackRef = null;

  function seedDecor(track, seed) {
    trackRef = track;
    const rng = createRandom(seed * 7 + 5);
    const b = trackBounds(track);
    // Trees and bushes on a jittered grid, kept clear of the asphalt.
    for (let gx = b.minX - 120; gx < b.maxX + 120; gx += 110) {
      for (let gy = b.minY - 120; gy < b.maxY + 120; gy += 110) {
        const x = gx + range(rng, -34, 34);
        const y = gy + range(rng, -34, 34);
        let clear = true;
        for (let i = 0; i < track.count; i += 6) {
          const s = track.samples[i];
          if ((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < (track.width / 2 + 46) ** 2) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        if (rng() < 0.55) decor.trees.push({ x, y, r: range(rng, 13, 22) });
        else if (rng() < 0.5) decor.bushes.push({ x, y, r: range(rng, 6, 11) });
      }
    }
    // Tyre stacks guard the outside of the hairpin (samples near the bend).
    let worst = 0;
    let worstI = 0;
    for (let i = 0; i < track.count; i += 1) {
      if (Math.abs(track.samples[i].curv) > worst) {
        worst = Math.abs(track.samples[i].curv);
        worstI = i;
      }
    }
    for (let k = -4; k <= 4; k += 1) {
      const s = track.samples[(worstI + k * 3 + track.count) % track.count];
      const side = s.curv > 0 ? 1 : -1;
      const nx = -Math.sin(s.angle) * side;
      const ny = Math.cos(s.angle) * side;
      decor.stacks.push({ x: s.x + nx * (track.width / 2 + 16), y: s.y + ny * (track.width / 2 + 16) });
    }
  }

  function drawTrackPath() {
    const t = trackRef;
    ctx.beginPath();
    ctx.moveTo(t.samples[0].x, t.samples[0].y);
    for (let i = 1; i < t.count; i += 1) ctx.lineTo(t.samples[i].x, t.samples[i].y);
    ctx.closePath();
  }

  function drawWorld(game) {
    const t = game.track;
    if (trackRef !== t) seedDecor(t, game.seed);
    const b = trackBounds(t);
    // Grass with mow stripes: the base covers the whole visible frame in
    // world units, so no bare page colour ever shows past the grass.
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(game.camera.x - 50, game.camera.y - 50, VIEW_W / game.camera.zoom + 100, VIEW_H / game.camera.zoom + 100);
    ctx.fillStyle = GRASS_B;
    for (let y = b.minY - 200; y < b.maxY + 200; y += 160) {
      ctx.fillRect(b.minX - 200, y, b.maxX - b.minX + 400, 80);
    }
    // Bushes, then the asphalt ribbon with its white edges.
    ctx.fillStyle = '#3a7a33';
    for (const b of decor.bushes) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawTrackPath();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = t.width + 6;
    ctx.stroke();
    drawTrackPath();
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = t.width;
    ctx.stroke();
    // Centre dashes.
    drawTrackPath();
    ctx.strokeStyle = 'rgba(255,214,90,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-and-white curbs where the road bends hard.
    for (let i = 0; i < t.count; i += 2) {
      const s = t.samples[i];
      if (Math.abs(s.curv) < 0.00085) continue;
      const side = s.curv > 0 ? 1 : -1;
      const nx = -Math.sin(s.angle) * side;
      const ny = Math.cos(s.angle) * side;
      const cx = s.x + nx * (t.width / 2 - 3);
      const cy = s.y + ny * (t.width / 2 - 3);
      ctx.strokeStyle = (Math.floor(i / 2) % 2 === 0) ? '#e8443a' : '#f2f2f2';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(s.angle) * 7, cy - Math.sin(s.angle) * 7);
      ctx.lineTo(cx + Math.cos(s.angle) * 7, cy + Math.sin(s.angle) * 7);
      ctx.stroke();
    }
    // Chequered start line at sample 0.
    const s0 = t.samples[0];
    const fx = Math.cos(s0.angle);
    const fy = Math.sin(s0.angle);
    const nx0 = -Math.sin(s0.angle);
    const ny0 = Math.cos(s0.angle);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
        const px = s0.x + fx * (row * 7 - 7) + nx0 * (col * 12 - 48);
        const py = s0.y + fy * (row * 7 - 7) + ny0 * (col * 12 - 48);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(s0.angle);
        ctx.fillRect(0, 0, 7, 12);
        ctx.restore();
      }
    }
    // Tyre stacks at the hairpin.
    for (const st of decor.stacks) {
      ctx.fillStyle = '#22242a';
      ctx.beginPath();
      ctx.arc(st.x, st.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d44';
      ctx.beginPath();
      ctx.arc(st.x, st.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees last, so they stand over the grass.
    for (const tr of decor.trees) {
      ctx.fillStyle = '#2c5e28';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7d36';
      ctx.beginPath();
      ctx.arc(tr.x - 3, tr.y - 3, tr.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** One car body, drawn pointing along +x, scaled to its silhouette. */
  function drawCarShape(car) {
    const def = car.def;
    const shape = def.shape;
    ctx.fillStyle = def.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (shape === 'wedge') {
      ctx.moveTo(20, 0);
      ctx.lineTo(8, -9);
      ctx.lineTo(-16, -10);
      ctx.lineTo(-19, -5);
      ctx.lineTo(-19, 5);
      ctx.lineTo(-16, 10);
      ctx.lineTo(8, 9);
    } else if (shape === 'truck') {
      ctx.moveTo(17, -8);
      ctx.lineTo(17, 8);
      ctx.lineTo(-18, 8);
      ctx.lineTo(-18, -8);
    } else {
      ctx.moveTo(18, -4);
      ctx.lineTo(14, -9);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-18, -8);
      ctx.lineTo(-18, 8);
      ctx.lineTo(-10, 10);
      ctx.lineTo(14, 9);
      ctx.lineTo(18, 4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cockpit / cab.
    ctx.fillStyle = '#1c2430';
    ctx.beginPath();
    if (shape === 'truck') ctx.rect(-4, -6, 10, 12);
    else ctx.ellipse(-1, 0, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Spoiler for the coupe, bed rails for the truck, stripe for the wedge.
    ctx.fillStyle = def.dark;
    if (shape === 'coupe') ctx.fillRect(-19, -11, 4, 22);
    if (shape === 'truck') {
      ctx.fillRect(-18, -9, 8, 3);
      ctx.fillRect(-18, 6, 8, 3);
    }
    if (shape === 'wedge') {
      ctx.fillRect(2, -2, 12, 4);
    }
    // Front wheels show the steering.
    ctx.fillStyle = '#14161a';
    ctx.save();
    ctx.translate(11, -9);
    ctx.rotate(car.steerVis * 0.45);
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
    ctx.save();
    ctx.translate(11, 9);
    ctx.rotate(car.steerVis * 0.45);
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
    ctx.fillRect(-13, -11, 8, 4);
    ctx.fillRect(-13, 7, 8, 4);
  }

  function drawCars(game) {
    // Skid marks under the cars.
    for (const sk of game.fx.skids) {
      ctx.save();
      ctx.translate(sk.x, sk.y);
      ctx.rotate(sk.angle);
      ctx.globalAlpha = Math.max(0, (sk.life / sk.max) * 0.5);
      ctx.fillStyle = '#141414';
      ctx.fillRect(-8, -11, 16, 3);
      ctx.fillRect(-8, 8, 16, 3);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    const ordered = [...game.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of ordered) {
      ctx.save();
      ctx.translate(car.x, car.y);
      // Soft shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(2, 4, 20, 11, car.angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(car.angle);
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 23, 13, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawCarShape(car);
      ctx.restore();
      // Player tag, always readable above the field.
      if (car.isPlayer && game.screen !== SCREEN_MENU) {
        ctx.save();
        ctx.translate(car.x, car.y - 30);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('YOU', 0, 0);
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.lineTo(-5, 12);
        ctx.lineTo(5, 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    // Smoke puffs and wall sparks.
    for (const p of game.fx.smoke) {
      ctx.globalAlpha = Math.max(0, (p.life / p.max) * 0.45);
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of game.fx.sparks) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawMinimap(game, x, y, w, h) {
    const t = game.track;
    const { minX, minY, maxX, maxY } = trackBounds(t);
    const scale = Math.min(w / (maxX - minX), h / (maxY - minY)) * 0.9;
    const ox = x + (w - (maxX - minX) * scale) / 2;
    const oy = y + (h - (maxY - minY) * scale) / 2;
    const px = (vx) => ox + (vx - minX) * scale;
    const py = (vy) => oy + (vy - minY) * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(t.samples[0].x), py(t.samples[0].y));
    for (let i = 1; i < t.count; i += 1) ctx.lineTo(px(t.samples[i].x), py(t.samples[i].y));
    ctx.closePath();
    ctx.stroke();
    for (const car of game.cars) {
      ctx.fillStyle = car.isPlayer ? '#fff' : car.def.color;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHud(game) {
    const p = game.player;
    // Top-left: lap, position, time, best lap.
    panel(16, 14, 250, 108);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`LAP ${Math.min(p.lap, LAPS)} / ${LAPS}`, 30, 46);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(`P${playerPosition(game)} / ${game.cars.length}`, 30, 76);
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '16px sans-serif';
    ctx.fillText(`TIME ${formatTime(game.raceClock)}`, 30, 100);
    ctx.fillText(`BEST ${formatTime(p.bestLap)}`, 150, 100);
    // Top-right: the speed readout.
    panel(VIEW_W - 226, 14, 210, 108);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(String(kmh(p)), VIEW_W - 40, 66);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText('km/h', VIEW_W - 40, 92);
    ctx.fillStyle = p.offTrack ? '#ff5a4e' : '#7ee787';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(p.offTrack ? 'OFF TRACK — SLOW' : p.drifting ? 'DRIFT!' : p.scraping ? 'WALL SCRAPE' : 'ON THE ROAD', VIEW_W - 40, 112);
    // Speed bar under the number.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(VIEW_W - 210, 128, 178, 6);
    ctx.fillStyle = '#ffd23f';
    const topKmh = p.def.top;
    ctx.fillRect(VIEW_W - 210, 128, 178 * Math.min(1, kmh(p) / topKmh), 6);
    // Bottom-left: minimap.
    panel(16, VIEW_H - 158, 220, 142);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DUSKLINE LOOP', 28, VIEW_H - 134);
    drawMinimap(game, 26, VIEW_H - 128, 200, 108);
    // Bottom-centre: the controls, out of the road's way.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '13px sans-serif';
    ctx.fillText('W / ↑ throttle · S / ↓ brake · A D steer · SPACE drift · P pause · M mute', VIEW_W / 2, VIEW_H - 12);
    // Countdown lights, top centre.
    if (game.screen === SCREEN_COUNTDOWN) {
      const cx = VIEW_W / 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx - 44 + i * 44, 62, 17, 0, Math.PI * 2);
        ctx.fillStyle = i < game.lights ? '#ff2e2e' : 'rgba(255,255,255,0.25)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (game.goFlash > 0) {
      ctx.globalAlpha = Math.min(1, game.goFlash);
      ctx.fillStyle = '#7ee787';
      ctx.font = 'bold 64px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GO!', VIEW_W / 2, 180);
      ctx.globalAlpha = 1;
    }
    if (game.message) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, game.messageT);
      ctx.fillText(game.message, VIEW_W / 2, 180);
      ctx.globalAlpha = 1;
    }
  }

  function drawMenu(game) {
    // A still of the whole circuit behind the menu, framed by dusk.
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const bounds = trackBounds(game.track);
    const pad = 320;
    const s = Math.min(VIEW_W / (bounds.maxX - bounds.minX + pad * 2), VIEW_H / (bounds.maxY - bounds.minY + pad * 2));
    const ox = (VIEW_W - (bounds.maxX - bounds.minX) * s) / 2 - bounds.minX * s;
    const oy = (VIEW_H - (bounds.maxY - bounds.minY) * s) / 2 - bounds.minY * s;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    drawWorld(game);
    drawCars(game);
    ctx.restore();
    ctx.fillStyle = 'rgba(10,14,24,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('DUSKLINE GRAND PRIX', VIEW_W / 2, 92);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText('Three laps of the Duskline Loop against five rivals. Brake early, drift the hairpin.', VIEW_W / 2, 132);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText('PICK YOUR CAR', VIEW_W / 2, 395);
    CARS.forEach((car, i) => {
      const r = MENU.cars[i];
      const picked = game.pick === i;
      ctx.fillStyle = picked ? 'rgba(255,210,63,0.22)' : 'rgba(12,16,22,0.72)';
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 12);
      ctx.fill();
      ctx.strokeStyle = picked ? '#ffd23f' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = picked ? 3 : 1;
      ctx.stroke();
      // The car, drawn big.
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + 52);
      ctx.scale(2.2, 2.2);
      drawCarShape({ def: car, steerVis: 0 });
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(car.name, r.x + r.w / 2, r.y + 108);
      ctx.fillStyle = '#cfe3ff';
      ctx.font = '15px sans-serif';
      ctx.fillText(`Top ${car.top} km/h · Grip ${car.grip.toFixed(1)}`, r.x + r.w / 2, r.y + 132);
    });
    // Start button.
    const b = MENU.start;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('START RACE', VIEW_W / 2, b.y + 42);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '15px sans-serif';
    ctx.fillText('or press Enter — arrows / WASD to drive, SPACE to drift', VIEW_W / 2, b.y + 92);
  }

  function drawFinished(game) {
    ctx.fillStyle = 'rgba(8,12,20,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 52px sans-serif';
    const pos = playerPosition(game);
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED P${pos}`, VIEW_W / 2, 96);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText('Duskline Loop · 3 laps', VIEW_W / 2, 130);
    const rows = game.results || [];
    const top = 180;
    ctx.textAlign = 'left';
    rows.forEach((r, i) => {
      const y = top + i * 52;
      ctx.fillStyle = r.isPlayer ? 'rgba(255,210,63,0.18)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(340, y - 30, 600, 44);
      ctx.fillStyle = r.isPlayer ? '#ffd23f' : '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`P${i + 1}`, 360, y);
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(430, y - 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.fillText(r.name + (r.isPlayer ? ' (you)' : ''), 450, y);
      ctx.textAlign = 'right';
      ctx.fillText(r.time === null ? `Lap ${r.lap}` : formatTime(r.time), 920, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '16px sans-serif';
    const best = game.player.bestLap;
    ctx.fillText(`Your best lap ${formatTime(best)} · Press R to race again`, VIEW_W / 2, top + rows.length * 52 + 30);
    // Buttons.
    for (const [key, r, label] of [['again', RESULTS.again, 'RACE AGAIN'], ['menu', RESULTS.menu, 'MENU']]) {
      ctx.fillStyle = key === 'again' ? '#ffd23f' : 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 10);
      ctx.fill();
      ctx.fillStyle = key === 'again' ? '#14161a' : '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(label, r.x + r.w / 2, r.y + 36);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,20,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText('Press P to keep racing · R to restart · Esc for the menu', VIEW_W / 2, VIEW_H / 2 + 28);
  }

  /** Follow the player smoothly; called before each race frame. */
  function updateCamera(game) {
    const p = game.player;
    const zoom = CAMERA_ZOOM;
    const tx = p.x - VIEW_W / 2 / zoom;
    const ty = p.y - VIEW_H / 2 / zoom;
    const cam = game.camera;
    cam.x += (tx - cam.x) * 0.12;
    cam.y += (ty - cam.y) * 0.12;
    cam.zoom = zoom;
  }

  return {
    /** Paint one frame of whatever screen the game is on. */
    draw(game) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (game.screen === SCREEN_MENU) {
        drawMenu(game);
        return;
      }
      updateCamera(game);
      const cam = game.camera;
      ctx.setTransform(cam.zoom, 0, 0, cam.zoom, -cam.x * cam.zoom, -cam.y * cam.zoom);
      drawWorld(game);
      drawCars(game);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawHud(game);
      if (game.screen === SCREEN_FINISHED) drawFinished(game);
      if (game.screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
