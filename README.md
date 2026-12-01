# 🌪️ 쓱싹 분류대 · Vortex Sweeper — PC Edition

A top-down tabletop **sweeper** game for **desktop 16:9 / Steam**. Your cursor *is* a magnetic
vortex: sweep it across the table and the grains spiral in, then fire out along glowing parabolic
trails into their color-coded bowls — *papapapak*. Every run is a **25-second time attack**; the
score becomes **마력 (mana)**, which you spend on a **41-node constellation skill tree**, and the
next run plays visibly differently. One run ≈ one minute.

**Play (browser):** https://kyb9688.github.io/sorting-factory/
**Steam build:** see [`desktop/README.md`](desktop/README.md) — `npm install && npm run dist` wraps this exact build into a Windows `.exe`.

```bash
node test/qa.mjs      # PASS 210 / FAIL 0
npm run serve         # http://localhost:8080
```

---

## v13 — 코어 리부트 (젓가락 → 소용돌이)

v12까지는 젓가락으로 한 알씩 집어 옮기는 정적 분류 게임이었다. "10분 전이나 20분 전이나
똑같다"는 문제를 근본부터 고치기 위해 **코어 메커니즘을 폐기하고** 세 기둥으로 다시 지었다.

### 1. 쾌감 스위퍼 (Vortex Sweeper)
- 마우스 커서가 반경 104px(노드로 확장)의 **자석 소용돌이**. 반경 안 알갱이는 나선으로 휘감겨
  궤도에 붙고, **초당 발사 수**만큼 베지어 **포물선 궤적**을 그리며 자기 색 그릇으로 날아간다.
- 빠르게 휘두르면 반경이 최대 +30% 커지고, 지나간 자리에 빛의 잔상이 남는다.
- 착지할 때마다 **콤보 배율**(×1.0 → ×1.2 → ×1.6 → ×2.2 → ×3.2 → ×5.0 → ×7.0),
  플로팅 숫자(`+120`, `CRIT +840`), 색 파티클, **펜타토닉 착지 아르페지오**.
- 콤보가 2.6초 끊기면 음계가 처음으로 돌아간다. 콤보 게이지가 차면 **피버 오버드라이브**
  (시간 정지 · 전 범위 흡입 · ×3, 런당 3회).

### 2. 25초 타임어택 런 (Run Loop)
- 기본 25초, 노드로 **36초+**. 남은 5초에는 심장 박동과 붉은 맥동.
- **웨이브**: 38알부터 시작하는 목표를 채우면 **+4초 + 물량 리필 + 배너**(최대 5회).
- 시간이 0이 되면 마지막 비행 알갱이를 1.2초 기다린 뒤 **정산 화면**:
  점수 · 분류 수 · 최고 콤보 · 웨이브 · 결정타 · 황금 · 원석 파쇄 → **점수/10 = 마력**.
- 정산 → **소용돌이 별자리** → 노드 해금 → 다시 런. 1분 루프.

### 3. 거대 별자리 노드 트리 (41 nodes)
리스트형 상점이 아니라 **드래그 팬 · 휠 줌 · 클릭 해금**되는 별자리 판. 노드를 이을 때마다
다음 런의 규칙이 바뀐다.

| 갈래 | 대표 노드 | 규칙 변화 |
|---|---|---|
| **코어** | 소용돌이 반경 I/II, 흡입력, 연사 I~III, 시간 연장, 콤보 유지·상한, 감정안, **특이점** | 반경·발사량·시간·가치·콤보 상한(×7) |
| **스테이지** | 보석 공방 → 연금술 선반 → 수정 성운 → 은하수 대혼돈 | 물량 200→520, 색 2→5, 가치 ×1→×8 |
| **마법** | 충격파(클릭/Space), 잔상 회오리, 손끝 자석, 연쇄 스파크, 피버 오버드라이브 | 대형 원석 파쇄·연쇄 발사·시간 정지 |
| **정령** | 자율 정령 1→3→5기, 정령 가속, 중력 비콘 | 테이블 자동 정리 |
| **보물** | 황금 알갱이(×5~×8), 거대 원석 덩어리, 공명 크리스탈(×2), 결정타(×2.6~×4) | 변이 오브젝트·가치 폭증 |

### 스테이지
1. **원목 작업대** — 렌틸콩·백미 200알
2. **보석 공방** — 청보리·원석 260알
3. **연금술 선반** — 보라밀·공명 330알
4. **수정 성운** — 별가루 410알
5. **은하수 대혼돈** — 다섯 빛 520알

---

## 조작
| 입력 | 동작 |
|---|---|
| 마우스 이동 | 소용돌이 쓸기 |
| 좌클릭 · `Space` | 충격파 (대형 원석 파쇄) — 마법 노드 해금 후 |
| `Tab` | 소용돌이 별자리 열기/닫기 |
| `Esc` | 설정 / 닫기 |
| `M` | 소리 |
| `F3` | FPS 표시 |

터치: 드래그로 쓸기, 탭으로 충격파.

---

## 구조
```
index.html          HUD · 정산 · 별자리 · 설정 화면
styles.css          다크 코스믹 + 따뜻한 테이블 UI
src/config.js       모든 수치·색·스테이지·41노드 데이터, 효과 집계(순수 함수)
src/game.js         소용돌이 흡입/발사/착지, 런·웨이브·콤보·피버, 정령·비콘, 저장
src/render.js       테이블·그릇·알갱이·소용돌이·궤적·파티클·숫자·배너 (캔버스)
src/audio.js        WebAudio 합성: 착지 아르페지오·바람·충격파·피버·정산
src/tree.js         별자리 팬/줌/히트테스트/그리기
src/ui.js           HUD·정산·별자리 패널·설정, DOM 스텁으로 테스트 가능
src/main.js         부트·입력·메인 루프
test/qa.mjs         210 checks (Node에서 실제 모듈 실행, 캔버스/DOM만 스텁)
```

## 배포
`main`에 푸시하면 GitHub Pages가 그대로 서빙한다. 캐시버스터는 `?v=20261202v13.12`을
`index.html`·`src/*.js`·`test/qa.mjs`에서 일괄 갱신한다.

## AI 루프
`AI_LOOP.md` 참고 — Pickle ↔ Antigravity가 라운드마다 실플레이 검증·수정을 주고받는다.
이번 라운드는 **ROUND 3 / TURN: AGY_FEEDBACK**.
