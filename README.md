# 🥢 쓱싹 분류대 · Calm Grain Table — PC Edition

A top-down tabletop ASMR sorting game for **desktop 16:9 / Steam**. Grains are poured onto a
dark stone table; **one tool, driven by one mouse**, sorts them into the bays etched at the
table's edges. Cash the sorted pile in for a grade, spend it on upgrades and table-top
devices, and evolve that tool from a plain wooden chopstick into a prism sonic aligner.

**Play (browser):** https://kyb9688.github.io/sorting-factory/
**Steam build:** see [`desktop/README.md`](desktop/README.md) — `npm install && npm run dist` wraps this exact build into a Windows `.exe`.

## PC edition changes (v4)

- **16:9 workbench** — fixed top HUD bar, wide unobstructed table, collapsible right-side
  **업그레이드 & 장치 drawer**, bottom action bar. Designed for 1280×720 / 1920×1080 / 2560×1440.
- **Zen Mode `H`** — hides every piece of HUD, leaving only the table and the chopsticks.
- **Fullscreen `F11`** — plus the top-right button.
- **Steam-grade meta** — 15 achievements with bottom-right slide-in toasts, an achievements +
  records modal (per-stage best purity, grains sorted, gold, play time), pause/settings menu
  with three audio faders (master / grain ASMR / effects), particle density, shadow quality,
  FPS toggle (`F3`), JSON save export & import, and reset.
- **Save migration** — the old mobile-era save (`sssort.tabletop.v3`) is picked up
  automatically the first time the PC build loads.

## v7 — one hand, six gear tiers, graded real

### 1. The first batch is a handful, not a carpet

At **배치 물량 Lv.0** a stage pours **16–22 grains**, each about **1.85×** the old radius, so
the opening minutes are literally one grain at a time (and **다중 자석 집게 Lv.0 grabs exactly
one grain**). Every 물량 업그레이드 level adds grains and shrinks them (×19.5 grains, ×1.0 size
by Lv.8), so the table fills back up as you invest.

### 2. Left click picks up, right click sweeps

| | |
|---|---|
| **left click** | 콕 집기 — the tips close on the grain you point at and carry it |
| **right drag** | 쓸어 밀기 — the pair glides across the stone and shoves the pile |
| **Shift + right** | V자로 넓게 밀기 |

The browser context menu is blocked on the table and its frame, so a right-drag is never
interrupted. The title screen, the bottom hint strip, the in-game 조작 screen and the
settings key list all say the same thing.

**There is no second tool any more.** v7 removed the support chopsticks along with their
movement/pin keys, the auto-guard AI and their collider on the stone. One pointer, one tool —
everything you do on the table is the mouse.

### 3. One tool that evolves into six (장비 진화)

Money no longer buys a side-grade; it **evolves the tool you are holding**. Each tier changes
the silhouette, the physics and the ASMR voice together, and every tier you own stays
selectable with `1`–`6` (or the gear chips in the bottom bar / the drawer list).

| # | gear | cost | what actually changes |
|---|---|---|---|
| 1 | **나무 젓가락** Wooden Chopsticks | — | base pair: one grain per pinch, a light sweep |
| 2 | **옻칠 대나무 젓가락** Lacquered Bamboo | ₩1,200 | grip grooves, +45 % sweep radius, **2 grains per pinch**, longer glide, deeper wooden thud |
| 3 | **정밀 티타늄 핀셋** Titanium Tweezers | ₩8,000 | two steel needles: **same-kind magnet pull at 1.9× radius**, +2 carry, faster snap, bright metal tick |
| 4 | **실리콘 와이드 스크래퍼** Silicone Scraper | ₩26,000 | a wide blade that shoves a whole heap in one heavy stroke, soft silicone friction |
| 5 | **공압 진공 노즐** Pneumatic Vacuum Nozzle | ₩120,000 | intake ring: sweeping or holding sucks nearby **same-kind** grains to the mouth (and into the pinch), airy ASMR |
| 6 | **프리즘 음파 정렬기** Prism Sonic Aligner | ₩520,000 | glowing prism ring: one pass **fans each kind toward its own bay**, leaving two clean lanes — glassy hum |

Tiers unlock in order (you must own the previous one), the cost curve is tuned for the same
~2-hour run as the stage gates, and pinching still keeps to the single kind you point at.

### 4. Every stage sorts a different way

| stage | gimmick | what changes |
|---|---|---|
| 01–02 | 기본 테이블 | one grain at a time on the plain slab |
| 03 | **체 거르기 (sieve)** | shake the sieve (`Space` over it) — the sand falls through into its tray, the steel balls ride on top |
| 04 | **좁은 슬롯 트레이** | every bay mouth is a narrow slot framed by brass rails: precision alignment or carry it in by hand |
| 05 | **경사 홈 (grooves)** | beads dropped in a groove roll downhill into their corner bay |
| 06 | **정전기판 (static plate)** | `Space` charges the plate for 5 s and the light petals / tea leaves are pulled toward the matcha bay |
| 07 | **다중 칸막이 (dividers)** | brass dividers between the four corners keep gems from rolling to the wrong tray |
| 08 | **자석 스윕 (magnet sweep)** | the chopsticks are magnetised — sweeping drags nanochips and steel balls along |

Each gimmick has its own voice: sieve rattle, rolling beads, static crackle, brass slot
clinks, magnet hum.

### 5. S / SS / SSS are earned, not given

Purity alone no longer buys S or better.

| grade | requirement |
|---|---|
| **SSS** | 90 %+ of the sortable batch placed · **0 misplaced** · **100 % of defects binned** · *and* inside par time **or** on a 2+ streak |
| **SS** | 75 %+ placed · ≤ 2 misplaced · 80 %+ of defects binned |
| **S** | 60 %+ placed · 94 %+ purity |
| A · B · C · D · X | purity 92 % · 85 % · 75 % · 60 % · below (the old curve) |

Volume is measured against the batch's *sortable* grains, so a two-grain tray can never reach
a grade or keep a streak alive. The line under the cash button always says what is missing
("SSS까지 — 배치 물량 82%→90% · 오분류 1→0"), and clicking it opens the full requirement sheet.

Payout multiplier per grade: X ×0.06 · D ×0.22 · C ×0.55 · B ×1.0 · A ×1.7 · S ×2.6 · SS ×3.6 · SSS ×4.8.

## What is inside

- **Top-down granular physics** (`src/physics.js`) — zero gravity, spatial-hash broad phase,
  impulse solver with positional relaxation, per-material friction, swept tool collisions,
  a vacuum intake and a sonic splitter on the top tiers, static slot walls, sloped grooves,
  a sieve, electrostatics and a magnetised sweep. Only one collider follows the mouse.
- **The gear** (`GEAR` in `src/config.js`) — six evolution tiers, each with its own look,
  reach/push/pinch numbers, physical verb and audio profile; `src/render.js` draws a
  different silhouette per tier (wood, lacquer, needles, blade, ring, prism).
- **Sorting bays** — etched bays on the table edge with live purity and count.
  Two bays for stages 1–3, three for stages 4 and 6, four corners for stages 5, 7 and 8.
- **Table-top devices** (`src/game.js`) — air nozzle, vibrating bar, magnet bar,
  auto-chopstick arm. Drag them by the grip dot while the drawer is open.
- **Procedural art** (`src/render.js`) — slate, walnut, brushed-steel, velvet and craft-mat
  textures, baked grain sprites, gem facets, glowing gold, sieve mesh, groove chevrons. No
  image assets.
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

Pinching always keeps to the kind you point at; the **[특수] 자석 집게 확장** upgrade widens it
(+70 % reach, +4 grains).

## Stages

| | table | grains (Lv.0) | gimmick | opens at |
|---|---|---|---|---|
| 01 | dark slate | 렌틸콩 · 백미 (18) | — | — |
| 02 | roasted walnut | 커피 원두 · 좁쌀 (30) | 진동 분리 바 | ₩12,000 |
| 03 | brushed steel | 검은 모래 · 쇠구슬 (40) | 체 거르기 · 자석 바 · 로봇 | ₩77,000 |
| 04 | dark velvet | 자갈 · 원석 · 금 (41) | 좁은 슬롯 트레이 | ₩300,000 |
| 05 | craft mat | 4색 공예 비즈 (48) | 경사 홈 | ₩1,500,000 |
| 06 | bamboo tea | 히비스커스 꽃잎 · 말차 · 렌틸 (56) | 정전기판 | ₩1,800,000 |
| 07 | royal vault | 원석 · 사파이어 · 루비 · 황금 (52) | 다중 칸막이 · 무결점 집기 | ₩2,500,000 |
| 08 | cleanroom | 웨이퍼 · 나노칩 · 쇠구슬 · 코어 (59) | 자석 스윕 | ₩10,000,000 |

The Lv.0 column is the config base; the pour is that base ×0.85–1.2 depending on the window
size (stage 1: **21 grains**, each ~1.85× radius, i.e. one grain at a time), and ×1.8 … ×19.5
with the 물량 확장 upgrade.
Every gate is measured on **누적 정산** and is tuned so a stage takes roughly five batches at
the volume level you reach by then (a focused run is still about two hours).

## Controls

| | |
|---|---|
| mouse move | aim the tips (hovering never pushes) |
| **left click** | 콕 집기 — pick up the grain you point at |
| **right drag** | 쓸어 밀기 (sweep) |
| **Shift + right** | V자 (wide plow) |
| wheel | tool spread (on-cursor ruler) |
| `Q` | cycle the five sorting mechanisms |
| `1` … `6` | 장비 진화 단계 교체 — whichever tiers you own |
| `Space` | table tap · sieve shake · static charge |
| `Enter` | cash in sorted trays |
| `Tab` | open/close the upgrade & device drawer |
| `H` | Zen Mode (hide all HUD) |
| `Esc` | pause / settings |
| `F3` / `M` / `F11` | FPS counter / mute / fullscreen |

## Achievements (15)

첫 정산 · S 등급 · 순도 SS 달성 · 순도 SSS 마스터 · 골든 피버 · 불량 청소 50개 ·
황금 알갱이 20개 · 누적 10,000알 분류 · 송풍기 바람꾼 · 5단계 해금 · 젠 모드 1분 ·
열 번의 정산 · 완벽한 분류 · 분류 명인 · 연속 정산 5

## Mastery (분류 명인)

A seal resets money, gear and devices but lifts every payout by **+15 %** forever and
hands you one seal to spend on a perk. Each seal costs more than the last
(₩650,000 × 1.55ⁿ) and only money earned **since the previous seal** counts, so a big
lifetime total cannot be farmed for free seals.

## Dev

Static site, no build step. Serve the folder and open `index.html`:

```bash
python3 -m http.server 8080
# gear / stage / physics QA (real modules, Node 20+)
node test/qa.mjs
```

Every module is imported with a `?v=` query string so GitHub Pages never serves a stale
script; bump it (`src/*.js`, `index.html`, `styles.css`) when shipping. The current tag is
`20261201r7a`.

### Desktop / Steam packaging

```bash
cd desktop
npm install
npm start        # run the Electron wrapper
npm run dist     # build dist/SsSort-7.0.0-portable.exe + setup.exe
```

See [`desktop/README.md`](desktop/README.md) for the full SteamPipe guide and optional
`steamworks.js` achievement mirroring.
