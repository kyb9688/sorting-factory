# 🥢 쓱싹 분류공장 · CalmSort Factory

A tactile 2D physics ASMR sorting game that runs in the browser. Sweep lentils and rice with chopsticks, then hook up blowers, sieves, magnets and shaker ramps to build a sorting factory that runs itself.

**Play:** https://kyb9688.github.io/sorting-factory/

## What is inside

- **Custom particle physics** (`src/physics.js`) — spatial-hash broad phase, impulse solver with positional relaxation, sleeping piles, swept collisions against thin surfaces, and hard container bounds. Designed to hold 2,000+ grains at 60 fps.
- **Procedural art** (`src/render.js`) — every sprite is baked at runtime (rotating grain sprites, faceted gems, brushed-steel bench textures). No image assets.
- **Procedural audio** (`src/audio.js`) — granular rustle from real collision energy, wooden scrape, tray plinks on a pentatonic scale, blower whoosh, magnet hum, and FM-bell cash chimes. No samples.
- **Game loop** (`src/game.js`) — 5 stages, purity-based cash-in grading (B → A → S → SS → SSS), physical separators that are really physical, device dragging, save/prestige, Korean/English UI.

## Controls

| | |
|---|---|
| Drag | sweep grains with the chopsticks |
| Click | pinch a grain, click again to drop |
| Space / right click | shockwave (cracks raw gems if too strong) |
| 1–4 | switch tools |

## Dev

Static site, no build step. Serve the folder and open `index.html`:

```bash
python3 -m http.server 8080
```

Headless physics benchmark:

```bash
node dev/bench.mjs 2500 14
```
