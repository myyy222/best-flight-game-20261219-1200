# best-flight-game-20261219-1200

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/myyy222/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/myyy222/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**EMBER COAST PATROL** is an original browser flight game. You fly the Kestrel K-9 out of
Ember Field over one hand-built stretch of coast — valley, lake, Port Sable, Hallow Farm,
Cinder Beacon and the Ember Sea — rendered by a software-3D engine written for this entry.
No library, no assets, no network: terrain, aircraft, instruments and every sound are
generated in code.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is static files under `game/`.

## The sorties

1. **First Circuit** — take off, thread two training rings, land.
2. **Thread the Ember Rings** — eight rings from the valley to Port Sable and back along the coast.
3. **Coast Cargo** — three parachute crates for three drop zones; lead the drop, mind the wind.
4. **Beacon Rescue** — a low pass at Cinder Beacon at last light, then race the dark home.
5. **Storm Return** — airborne over the sea on a quarter tank, crosswind landing on a wet strip.
6. **Harbour Patrol** — sweep past the lighthouse and thread the channel rings over the ferry lane.
7. **Pier Airshow** — slalom the balloon gates in formation, smoke on for the low pass at Port Sable.
8. **Night Mail** — after dark, drop the mail on the dock lights and land by the runway lamps.

Two wingmen, EMBER 2 and EMBER 3, form up on you for every sortie; fishing boats and a ferry
work the harbour, balloons drift over the valley, cars run the coast road, turbines turn on
the ridge and the lighthouse sweeps its beam after dark. The tower and your wingmen keep up
a running radio commentary on the HUD.

Fuel burns, gear and flaps have speed limits, stalls drop the nose, hard arrivals bend the
airframe, and every landing is graded S–D on sink rate, alignment and where you put her down.

## Controls

| Input | Action |
|---|---|
| W / S | throttle up / down |
| ← → ↑ ↓ or mouse | fly (bank and pitch) |
| A / D | bank left / right |
| Q / E | rudder (steer on the ground) |
| G | landing gear |
| F | flaps (0 → 1 → 2) |
| B / Space | brakes |
| X | drop cargo crate |
| C | camera: chase → cockpit → orbit |
| P / M / R / Esc | pause / sound / restart sortie / mission board |

## Files

- `game/index.html` + `game/style.css` — the page and its panels
- `game/src/config.js` — aircraft card, airfield, the eight missions
- `game/src/world.js` — the analytic heightfield coast, town, harbour, road, river, trees, lights
- `game/src/physics.js` — flight model: lift, stall, fuel, damage, landing grades
- `game/src/render.js` — software-3D renderer: terrain, sea, harbour, lighthouse, runway, rings, aircraft
- `game/src/traffic.js` — wingmen in formation, boats, balloons, cars and radio chatter
- `game/src/hud.js` — HUD tapes, compass, horizon, radio line, G/AoA, minimap, lit cockpit gauges
- `game/src/audio.js` — synthesised engine, wind, chimes, radio squawks and stall horn (WebAudio)
- `game/src/input.js`, `game/src/shots.js`, `game/src/main.js` — controls, screenshot poses, game flow
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Screenshot poses are reproducible: open the game with `?shot=cover`, `?shot=cockpit`,
`?shot=coast` or `?shot=dusk`.

MIT licensed. Built for the make.fun bounty above.
