# 🥢 쓱싹 분류대 · Calm Grain Table — PC Edition

A top-down tabletop ASMR sorting game for **desktop 16:9 / Steam**. Grains are poured onto a
**pale wooden table**; **one tool, driven by one mouse**, sorts them into the bays etched at the
table's edges. Cash the sorted pile in for a grade, spend it on upgrades and table-top
devices, and evolve that tool from a plain wooden chopstick into a prism sonic aligner.

**Play (browser):** https://kyb9688.github.io/sorting-factory/
**Steam build:** see [`desktop/README.md`](desktop/README.md) — `npm install && npm run dist` wraps this exact build into a Windows `.exe`.

## v8 — 밝은 테이블, 세 탭, 점진 공개 (UI 전면 개편)

The whole interface was rebuilt around one idea: **the table is the game**. Nothing floats
over the slab except a compact top HUD and the cash-in bar.

1. **업그레이드 전용 창** — `Tab` opens one clean window with exactly three tabs:
   **장비**(gear + sorting styles) · **장치**(table devices) · **강화**(stat upgrades).
   The old right-side drawer is gone.
2. **하단 메커니즘 바 제거** — no more unexplained `자유 브러시 / 동색 자석집기 / 쐐기 /
   소용돌이 / 튕기기` strip. A fresh save starts with **기본 조작**(집기 + 쓸기) only, and
   every sorting style is bought in the **장비** tab. Once bought, the style appears as a
   small, quiet chip on the bottom bar (the default chip is always there).
3. **점진 공개 (Progressive Reveal)** — the upgrade list shows only what you can buy now plus
   **one tier of teaser**. Buying anything in a tier opens the next one: 26 upgrades arrive
   three or four at a time instead of all at once.
4. **`@@@@ 강화` 명칭** — every stat upgrade is named for what it improves:
   줍기 반경 강화 · 집기 개수 강화 · 쓸기 힘 강화 · 정산 단가 강화 · 콤보 보너스 강화 …
   `[특수]` 별칭은 사라졌다.
5. **밝고 산뜻한 톤** — cream cards, soft shadows, high-contrast ink, and light oak / walnut /
   brushed steel / blush felt / craft paper / bamboo / lilac / cleanroom tables. Grain
   palettes and bay purity colours keep their contrast, so sorting stays readable.
6. **미니멀 HUD** — stage · progress · balance · 업그레이드 · 설정, and a bottom bar with
   자동 정산, the cash button and the grade-gate line. 기록·도전과제·젠 모드·전체화면·분류 명인·
   초기화 live inside 설정.

## v9 — 아이콘 타일 · 송풍기 개편 · AI 그래픽

1. **업그레이드 창이 아이콘 타일 그리드로** — 장비 · 분류 방식 · 장치 · 강화가 모두
   정사각 아이콘 타일이 되었습니다. 타일에는 **아이콘 + 레벨/장착 상태 + 가격**만 남기고,
   이름 · 설명 · 현재/다음 수치는 **타일에 마우스를 올리면 뜨는 전용 툴팁**이 맡습니다.
   점진 해금(Progressive Reveal)과 `@@@@ 강화` 명칭 규칙은 그대로입니다.
2. **송풍기가 약해지고 세밀해졌습니다** — 예전에는 질량 0.8까지 밀어내 테이블을 통째로
   비웠지만, 이제 질량 게이트는 0.46, 최대 속도는 100px/s. 렌틸콩 · 원두 · 쇠구슬은
   **전혀** 움직이지 않고, 좁쌀 · 모래 · 꽃잎만 부드럽게 밀립니다. 백미는 강화를 끝까지
   올려야 겨우 밀리기 시작합니다.
3. **장치 단축키** — `Shift+1`~`Shift+4`로 송풍기 · 진동 · 자석 · 로봇을 바로 켜고 끕니다
   (1~6 장비 교체와 겹치지 않게 Shift). 장치 타일과 툴팁, 조작 안내, 인게임 장치 위
   배지에 단축키가 표시됩니다.
4. **송풍기 강화 4종** — 송풍기 바람 세기 강화 · 송풍기 X축 거리 강화 · 송풍기 Y축 폭
   강화 · 송풍기 위치 이동 강화. 세기/거리/폭은 물리 상수에 바로 반영되고, 위치 이동을
   사면 테이블 위 송풍기를 **마우스로 끌어 옮기고 끄는 동안 휠로 각도**를 돌릴 수 있습니다.
   바람 부채는 실제 물리 콘과 같은 기하로 그려집니다.
5. **AI 그래픽** — Google AI Studio(Gemini 이미지 모델)로 만든 코지 수채/구아슈 톤 에셋
   50개: 강화·장치 아이콘 33종, 장비 스프라이트 6종, 장치 스프라이트 4종, 곡물 스프라이트 5종,
   원목 테이블 질감, HUD 명판. 모두 흰 배경을 지우고 알파로 잘라 `assets/generated/`에
   정적 파일로 넣었습니다. 이미지가 없거나 깨지면 기존 캔버스 드로잉이 그대로 동작합니다.

## PC edition changes (v4)

- **16:9 workbench** — compact top HUD bar, wide unobstructed table, the **업그레이드 창**
  (장비 · 장치 · 강화), and a slim bottom action bar. 1280×720 / 1920×1080 / 2560×1440.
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
  auto-chopstick arm. Hover a device to see its grip dots, then drag it anywhere.
- **Procedural art** (`src/render.js`) — a light palette of oak, walnut, brushed-steel, felt,
  craft paper, bamboo, lilac stone and cleanroom textures; baked grain sprites, gem facets,
  glowing gold, sieve mesh, groove chevrons. No image assets.
- **Procedural audio** (`src/audio.js`) — dry granular ASMR noise rustles that follow real
  collision energy, wooden scrape, pour, air stream, magnet hum, FM-bell cash chimes.

## Sorting styles (bought in 장비 → 분류 방식)

A new table runs on **기본 조작** — left click picks, right drag sweeps, and the tips turn
partly with your stroke. The five special styles are purchased, not given:

| style | unlock | what it does |
|---|---|---|
| 자유 브러시 | ₩1,800 | the tips turn fully with your drag, +15 % contact width |
| 동색 자석집기 | ₩5,200 | 1.6× pinch reach, +1 grain per grab, still same-kind only |
| V자 가르기 | ₩16,000 | pushes grains left and right of the cursor apart |
| 회오리 집결 | ₩46,000 | swirls nearby grains into one clump you can carry off |
| 스냅 튕기기 | ₩120,000 | flicks a cluster along the swipe vector |

Only unlocked styles appear as chips on the bottom bar; `Q` cycles between 기본 조작 and the
styles you own. Pinching always keeps to the kind you point at, and the **동색 자석집기**
unlock also widens the pinch (+50 % reach, +4 grains).

## Stages

| | table | grains (Lv.0) | gimmick | opens at |
|---|---|---|---|---|
| 01 | light oak | 렌틸콩 · 백미 (18) | — | — |
| 02 | honey walnut | 커피 원두 · 좁쌀 (30) | 진동 분리 바 | ₩12,000 |
| 03 | brushed steel | 검은 모래 · 쇠구슬 (40) | 체 거르기 · 자석 바 · 로봇 | ₩77,000 |
| 04 | blush felt | 자갈 · 원석 · 금 (41) | 좁은 슬롯 트레이 | ₩300,000 |
| 05 | craft paper | 4색 공예 비즈 (48) | 경사 홈 | ₩1,500,000 |
| 06 | pale bamboo | 히비스커스 꽃잎 · 말차 · 렌틸 (56) | 정전기판 | ₩1,800,000 |
| 07 | lilac stone | 원석 · 사파이어 · 루비 · 황금 (52) | 다중 칸막이 · 무결점 집기 | ₩2,500,000 |
| 08 | bright cleanroom | 웨이퍼 · 나노칩 · 쇠구슬 · 코어 (59) | 자석 스윕 | ₩10,000,000 |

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
| `Q` | cycle 기본 조작 + the styles you unlocked |
| `1` … `6` | 장비 진화 단계 교체 — whichever tiers you own |
| `Shift` + `1` … `4` | 장치 ON/OFF — 송풍기 · 진동 · 자석 · 로봇 |
| wheel while dragging the blower | 송풍기 각도 (송풍기 위치 이동 강화 후) |
| `Space` | table tap · sieve shake · static charge |
| `Enter` | cash in sorted trays |
| `Tab` | open/close the 업그레이드 창 (장비 · 장치 · 강화) |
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
# gear / stage / physics / UI QA (real modules, Node 20+)
node test/qa.mjs   # 243 checks
```

Every module is imported with a `?v=` query string so GitHub Pages never serves a stale
script; bump it (`src/*.js`, `index.html`, `styles.css`) when shipping. The current tag is
`20261201r12`.

### Desktop / Steam packaging

```bash
cd desktop
npm install
npm start        # run the Electron wrapper
npm run dist     # build dist/SsSort-7.0.0-portable.exe + setup.exe
```

See [`desktop/README.md`](desktop/README.md) for the full SteamPipe guide and optional
`steamworks.js` achievement mirroring.
