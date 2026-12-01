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
  `H` zen, `Esc` pause/settings, `F` FPS counter, `M` mute, `Q` cycle sorting mechanism,
  `E`/`W` spread the tips.
- **Precision mouse** — **LMB drag** sweeps the tips across the stone, **RMB hold** pinches
  and carries (only the kind you point at), **Shift+LMB** spreads a wide V-plow, wheel for
  fine spread with an on-cursor ruler. An in-game **조작 안내** screen (설정 → 조작) lists
  the same bindings.
- **Steam-grade meta** — 15 achievements with bottom-right slide-in toasts, an
  achievements + records modal (per-stage best purity, grains sorted, gold, play time),
  pause/settings menu with three audio faders (master / grain ASMR / effects),
  particle density, shadow quality, FPS toggle, JSON save export & import, and reset.
- **Save migration** — the old mobile-era save (`sssort.tabletop.v3`) is picked up
  automatically the first time the PC build loads.

## v5 — the sorting-depth pass

- **Sweep vs pinch is now unmistakable.** Move the mouse to herd grains; hold **LMB** and the
tips snap shut on 2–3 grains, lift them (1.22× scale + deeper contact shadow + a closing
bracket on the tips) so you can carry a stray grain out of a bay or snipe a golden one.
A one-time hint strip on the first stage-1 table spells out the three verbs.
- **Purity pays exponentially.** Grade × payout multiplier:

  | purity | <60 % | 60 % | 75 % | 85 % | 92 % | 96 % | 99 % | 99.5 %+ |
  |---|---|---|---|---|---|---|---|---|
  | grade | X (혼합 폐기) | D | C | B | A | S | SS | SSS |
  | payout | ×0.06 | ×0.22 | ×0.55 | ×1.0 | ×1.7 | ×2.6 | ×3.6 | ×4.8 |

  Dumping a mixed pile into one bay lands around 25–50 % purity and pays **₩0**; bay borders
turn warm red below 75 % (“오염 · 정산 불가”) and gold/emerald from 92 % up.
- **Devices behave physically.** The air nozzle uses a `(1 − mass/0.8)³` drag cutoff, so rice,
millet and sand glide while lentils, beans, gravel, steel and gold receive **zero** direct
force. The vibrating bar is a sieve: only grains with radius ≤ 4.6 pass the slot; everything
bigger hits a solid rail and slides along it (leak rate measured at 0 %).
- **Defect grains (탄 알갱이 · 돌멩이)** ride along in every batch. Inside a bay they poison
purity at **2.4× weight** and pulse red; flick them into the centre-bottom **불량 폐기** bin
for ₩120 each (×2/×4/×8 with the 불량 폐기 현상금 upgrade).
- **Streak & Golden Fever.** Consecutive A-or-better cash-ins stack ×1.2 → ×1.5 → ×2.0 and
charge a meter; a full meter ignites 15 s of Golden Fever (×7 golden grains, ×1.15 payout,
golden rim glow).
- **Precise drops.** A grain carried by pinch and set down in its own bay is worth +12 %,
so the pinch verb has its own money lane next to sweeping.
- **Table tap (`Space`)** applies a Brazil-nut style jolt — the biggest grains hop and roll
furthest, so a tap loosens a clumped pile instead of exploding it.

## What is inside

- **Top-down granular physics** (`src/physics.js`) — zero gravity, spatial-hash broad phase,
  impulse solver with positional relaxation, per-material friction, swept chopstick
  collisions, pinch carrying, table-tap shockwaves.
- **The tool** — two chopstick capsules from the bottom of the screen: move to sweep, hold
  left to pinch, hold right for a V-plow, wheel to change the spread.
- **Sorting bays** — etched bays on the table edge with live purity and count.
  Two bays for stages 1–3, three for stage 4, four corners for stage 5. Cash in for a
  grade (X → C → B → A → S → SS → SSS), then a fresh batch spreads over the table.
- **Table-top devices** (`src/game.js`) — air nozzle, vibrating bar, magnet bar,
  auto-chopstick arm. Drag them by the grip dot while the drawer is open.
- **Procedural art** (`src/render.js`) — slate, walnut, brushed-steel, velvet and craft-mat
  textures, baked grain sprites, gem facets, glowing gold. No image assets.
- **Procedural audio** (`src/audio.js`) — dry granular ASMR noise rustles that follow real
  collision energy, wooden scrape, pour, air stream, magnet hum, FM-bell cash chimes.

## The five sorting mechanisms (`Q`)

| | name | what it does |
|---|---|---|
| 1 | 자유 브러시 | the tips turn with your drag — a smooth continuous sweep |
| 2 | 동색 자석집기 | 1.6× pinch reach, +1 grain per grab, still same-kind only |
| 3 | V자 가르기 | pushes grains left and right of the cursor apart |
| 4 | 회오리 집결 | swirls nearby grains into one clump you can carry off (unlocked by the 회오리 소용돌이 upgrade) |
| 5 | 톡! 스냅튕기기 | flicks a cluster along the swipe vector |

The pinch itself always keeps to the kind you point at; the **[특수] 자석 집게 확장**
upgrade widens it (+70 % reach, +4 grains).

## Stages

| | table | grains | new toy |
|---|---|---|---|
| 01 | dark slate | 렌틸콩 · 백미 | — |
| 02 | roasted walnut | 커피 원두 · 좁쌀 | 진동 분리 바 |
| 03 | brushed steel | 검은 모래 · 쇠구슬 | 자석 바 · 보조 로봇 |
| 04 | dark velvet | 자갈 · 원석 · 금 | fragile gems (a hard tap cracks them) |
| 05 | craft mat | 4색 공예 비즈 | four-corner sorting |
| 06 | bamboo tea | 히비스커스 꽃잎 · 말차 · 렌틸 | air nozzle shines |
| 07 | royal vault | 원석 · 사파이어 · 루비 · 황금 | zero-damage pinching |
| 08 | cleanroom | 웨이퍼 · 나노칩 · 쇠구슬 · 코어 | magnet + precision finale |

Each new table opens once **누적 정산** passes its price (₩4,800 → ₩95,000,000), so a
focused run reaches the cleanroom in roughly two hours.

## Controls

| | |
|---|---|
| mouse move | aim the tips (hovering never pushes) |
| left drag | sweep — the tips turn with your drag |
| right hold | pinch and carry (same kind only) |
| Shift + left | V-plow (wide push) |
| wheel / E / W | chopstick spread (on-cursor ruler) |
| `Q` | cycle the five sorting mechanisms |
| `1` `2` `3` `4` | 나무젓가락 / 대나무 / 스크레이퍼 / 정전기 브러시 |
| `Space` | table tap (loosens clumps; too hard cracks gems) |
| `Enter` | cash in sorted trays |
| `Tab` | open/close the upgrade & device drawer |
| `H` | Zen Mode (hide all HUD) |
| `Esc` | pause / settings |
| `F` / `M` / `F11` | FPS counter / mute / fullscreen |

## Achievements (15)

첫 정산 · S 등급 · 순도 SS 달성 · 순도 SSS 마스터 · 골든 피버 · 불량 청소 50개 ·
황금 알갱이 20개 · 누적 10,000알 분류 · 송풍기 바람꾼 · 5단계 해금 · 젠 모드 1분 ·
열 번의 정산 · 완벽한 분류 · 분류 명인 · 연속 정산 5

## Mastery (분류 명인)

A seal resets money, tools and devices but lifts every payout by **+15 %** forever and
hands you one seal to spend on a perk. Each seal costs more than the last
(₩650,000 × 1.55ⁿ) and only money earned **since the previous seal** counts, so a big
lifetime total cannot be farmed for free seals.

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
npm run dist     # build dist/SsSort-4.1.0-portable.exe + setup.exe
```

See [`desktop/README.md`](desktop/README.md) for the full SteamPipe guide and optional
`steamworks.js` achievement mirroring.
