# 🥢 쓱싹 분류대 · Calm Grain Table — PC Edition

A top-down tabletop ASMR sorting game for **desktop 16:9 / Steam**. A dense carpet of
grains is poured onto a dark slate table; two wooden chopsticks sweep across it, parting
lentils to the left bay and rice to the right, then you cash the sorted pile in and set
devices on the table so the next batch sorts itself.

**Play (browser):** https://kyb9688.github.io/sorting-factory/
**Steam build:** see [`desktop/README.md`](desktop/README.md) — `npm install && npm run dist` wraps this exact build into a Windows `.exe`.

## PC edition changes (v4)

- **16:9 workbench** — fixed top HUD bar, wide unobstructed table, collapsible right-side
  **업그레이드 & 장치 drawer**, bottom action bar. Designed for 1280×720 / 1920×1080 / 2560×1440.
- **Zen Mode `H`** — hides every piece of HUD, leaving only the table and the chopsticks.
- **Fullscreen `F11`** — plus the top-right button.
- **Keyboard-first** — `1`~`4` tools, `Space` table tap, `Enter` cash-in, `Tab` drawer,
  `H` zen, `Esc` pause/settings, `F` FPS counter, `M` mute, `Q`/`E` spread.
- **Precision mouse** — move to sweep, hold **LMB** to pinch, hold **RMB** for a wide
  V-plow, wheel for fine spread with an on-cursor spread ruler.
- **Steam-grade meta** — 12 achievements with bottom-right slide-in toasts, an
  achievements + records modal (per-stage best purity, grains sorted, gold, play time),
  pause/settings menu with three audio faders (master / grain ASMR / effects),
  particle density, shadow quality, FPS toggle, JSON save export & import, and reset.
- **Save migration** — the old mobile-era save (`sssort.tabletop.v3`) is picked up
  automatically the first time the PC build loads.

## What is inside

- **Top-down granular physics** (`src/physics.js`) — zero gravity, spatial-hash broad phase,
  impulse solver with positional relaxation, per-material friction, swept chopstick
  collisions, pinch carrying, table-tap shockwaves.
- **The tool** — two chopstick capsules from the bottom of the screen: move to sweep, hold
  left to pinch, hold right for a V-plow, wheel to change the spread.
- **Sorting bays** — etched bays on the table edge with live purity and count.
  Two bays for stages 1–3, three for stage 4, four corners for stage 5. Cash in for a
  grade (B → A → S → SS → SSS), then a fresh batch spreads over the table.
- **Table-top devices** (`src/game.js`) — air nozzle, vibrating bar, magnet bar,
  auto-chopstick arm. Drag them by the grip dot while the drawer is open.
- **Procedural art** (`src/render.js`) — slate, walnut, brushed-steel, velvet and craft-mat
  textures, baked grain sprites, gem facets, glowing gold. No image assets.
- **Procedural audio** (`src/audio.js`) — dry granular ASMR noise rustles that follow real
  collision energy, wooden scrape, pour, air stream, magnet hum, FM-bell cash chimes.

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
| mouse move | sweep with the chopsticks |
| left hold | precision pinch and carry grains |
| right hold / Shift | V-plow (wide push) |
| wheel / Q E | chopstick spread (on-cursor ruler) |
| `1` `2` `3` `4` | 나무젓가락 / 대나무 / 스크레이퍼 / 정전기 브러시 |
| `Space` | table tap (loosens clumps; too hard cracks gems) |
| `Enter` | cash in sorted trays |
| `Tab` | open/close the upgrade & device drawer |
| `H` | Zen Mode (hide all HUD) |
| `Esc` | pause / settings |
| `F` / `M` / `F11` | FPS counter / mute / fullscreen |

## Achievements (12)

첫 정산 · S 등급 · 순도 SS 달성 · 순도 SSS 마스터 · 황금 알갱이 20개 ·
누적 10,000알 분류 · 송풍기 바람꾼 · 5단계 해금 · 젠 모드 1분 · 열 번의 정산 ·
완벽한 분류 · 분류 명인

## Dev

Static site, no build step. Serve the folder and open `index.html`:

```bash
python3 -m http.server 8080
```

Every module is imported with a `?v=` query string so GitHub Pages never serves a stale
script; bump it (`src/*.js`, `index.html`) when shipping.

### Desktop / Steam packaging

```bash
cd desktop
npm install
npm start        # run the Electron wrapper
npm run dist     # build dist/SsSort-4.0.0-portable.exe + setup.exe
```

See [`desktop/README.md`](desktop/README.md) for the full SteamPipe guide and optional
`steamworks.js` achievement mirroring.
