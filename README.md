# 🥢 쓱싹 분류대 · Calm Grain Table

A top-down tabletop ASMR sorting game that runs in the browser. A dense carpet of
grains is poured onto a dark slate table; two wooden chopsticks sweep across it,
parting lentils to the left bay and rice to the right, then you cash the sorted
pile in and set devices on the table so the next batch sorts itself.

**Play:** https://kyb9688.github.io/sorting-factory/

## What is inside

- **Top-down granular physics** (`src/physics.js`) — zero gravity, so grains lie
  flat and slide on the table. Spatial-hash broad phase, impulse solver with
  positional relaxation, per-material friction with a natural stop, swept
  chopstick collisions (a fast stroke cannot slip between grains), pinch carrying,
  and table-tap shockwaves.
- **The tool** — two chopstick capsules from the bottom-right of the screen:
  move to sweep, hold left to pinch and carry a few grains, right click / Shift to
  open them into a V-plow, wheel or Q/E to change the spread, Space to tap the table.
- **Sorting bays** — etched bays on the table edge with live purity and count.
  Two bays for stages 1–3, three for stage 4, four corners for stage 5. Cash in
  for a grade (B → A → S → SS → SSS), then a fresh batch spreads over the table.
- **Table-top devices** (`src/game.js`) — air nozzle (blows light grains across the
  table), vibrating bar (small grains slip through its gap), magnet bar (pulls only
  metal), auto-chopstick arm (goes after strays). Drag them by the grip dot.
- **Procedural art** (`src/render.js`) — slate, walnut, brushed-steel, velvet and
  craft-mat table textures, baked grain sprites, wood-grain chopsticks with contact
  shadows, gem facets and glowing gold. No image assets.
- **Procedural audio** (`src/audio.js`) — dry granular ASMR: band-limited noise
  rustles that follow real collision energy, wooden scrape on slate, soft pour,
  air stream, magnet hum, and FM-bell cash chimes. No samples.

## Stages

| | table | grains |
|---|---|---|
| 01 | dark slate | 렌틸콩 · 백미 |
| 02 | roasted walnut | 커피 원두 · 좁쌀 |
| 03 | brushed steel | 검은 모래 · 쇠구슬 |
| 04 | dark velvet | 자갈 · 원석 · 금 |
| 05 | craft mat | 4색 공예 비즈 (네 모서리) |

## Controls

| | |
|---|---|
| move | sweep with the chopsticks |
| left hold | pinch and carry grains |
| right click / Shift | V-plow (wide push) |
| wheel / Q E | chopstick spread |
| Space | table tap (loosens clumps; too hard cracks gems) |
| touch | drag to sweep, tap for a tap |

## Dev

Static site, no build step. Serve the folder and open `index.html`:

```bash
python3 -m http.server 8080
```

Every module is imported with a `?v=` query string so GitHub Pages never serves a
stale script; bump it when shipping.
