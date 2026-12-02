# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/arwin0204/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/arwin0204/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Duskline Grand Prix — a complete, original top-down racing game that runs offline in a desktop browser from its own files: three laps of the Duskline Loop against five rivals, with a countdown start, lap counter, speed readout, drift and wall scrapes, and a results table at the chequered flag. No network request, no library, no build step.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `game/index.html` directly. The game needs no network: every file it loads lives under `game/`.

- **Pick a car** (Kestrel S, Bison GT or Marmot 4x4 — each with its own top speed, grip and handling), then **START RACE**.
- **Drive:** W A S D or arrow keys. **Space** is the handbrake — drift the hairpin. **P** pauses, **M** mutes, **R** restarts, **Esc** goes back to the menu. The menu also works with the mouse.
- **Race:** 3 laps against 5 AI rivals. Brake early for the corners, stay on the asphalt (the dirt slows you down), watch the lap counter, the speed readout, your position and the minimap. Cross the chequered line after lap 3 for the results table.

## What is inside

- `game/index.html` + `game/style.css` — the page shell.
- `game/src/config.js` — cars, rivals, tuning numbers and the circuit's control points.
- `game/src/track.js` — the circuit: a smoothed centreline, curvature, lap gates, road lookup.
- `game/src/car.js` — car state and grid placement.
- `game/src/physics.js` — car dynamics, drifting, wall scrapes, off-track drag.
- `game/src/ai.js` — the rival drivers, the rubber band and the autopilot.
- `game/src/race.js` — menu, countdown lights, laps, positions, timing, results.
- `game/src/render.js` — all canvas drawing: track, cars, HUD, minimap, menu, results.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesized WebAudio sounds (engine, skid, countdown, lap, finish). No audio files.
- `game/src/shots.js` + `game/src/main.js` — boot, frame loop, and the `?shot=` scenes used for the screenshots (grid / race / finish), which fast-forward the real race deterministically.

Screenshots live in `screenshots/` (the first by name is the cover): `1-start.jpg` is the grid under the start lights, `2-play.jpg` is mid-race in a corner at speed, `3-end.jpg` is the results table at the finish. Each is a real render of the game's own code, staged by the `?shot=` scenes in `game/src/shots.js`, which fast-forward the real race with the autopilot — the same code a player drives.

## Testing

- Play-test in a browser: `node serve.ts`, open http://localhost:8080.
- Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` (run twice; both runs must write identical bytes).

`main.ts` is the entry program: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=arwin0204&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
