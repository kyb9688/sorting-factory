# 🌾 쓱싹 분류대 · PURE TABLE — PC Edition (v17)

A top-down **tabletop sorting** game for desktop 16:9 / Steam. A whole table of grains is scattered
in front of you; bowls hang on the **left and right walls**. Swipe toward a bowl and the grain under
your cursor flies into it — with a ring on the grain, a small arrow toward its bowl, a hit-stop, a pop
and a ripple when it lands.

Every run is a **time attack**. The score becomes **마력 (mana)**, spent in a **70-node constellation**,
and the next run plays differently.

**Play:** https://kyb9688.github.io/sorting-factory/  (`?v=20261202v17`)
**Steam build:** see [`desktop/README.md`](desktop/README.md).

---

## v17 — 무엇을 갈아엎었나

사용자가 Google Drive 「게임 수정안」에 남긴 10가지 피드백을 전부 반영했다.

| 피드백 | v17 |
|---|---|
| ① 집게가 불편, 뭘 집는지 모름, 옆 통에 잘못 들어감 | 그릇을 **좌·우 벽**으로 멀리 옮겼다. 커서 아래 콩알에 **링 하이라이트 + 목표 그릇 화살표**. 방향이 곧 그릇이라 오분류는 "반대쪽으로 그은" 경우뿐이다. |
| ② 위에서 계속 쏟아져 그것만 넣음 | 상단 슈트 폐기. **런 시작·테이블이 비면 무더기**가 테이블 전체에 흩뿌려진다. 자동 슈트는 후반 별자리에서 **보조**로만. |
| ③ 1.25배 원이 의미 없음 | 배율 원 삭제. 별자리로 열리는 범퍼는 맞은 콩알을 **2~4개로 쪼개고 주변을 튕겨내는 분열 범퍼**. |
| ④ 정신 없음 (처음부터 다 열려 있음) | 1런차 화면 = **콩알 + 좌우 그릇 2개 + 타이머·점수**. 범퍼·게이트·유물·충격파·정령·웨이브는 전부 잠김. |
| ⑤ 업그레이드가 너무 비쌈 | 첫 세 노드 **15 / 25 / 40**. 첫 판(≈38초)을 끝내면 **정확히 3개**를 찍는다. (시뮬레이터 실측: 첫 판 마력 87) |
| ⑥ 웹페이지 같은 느낌 | 상단 헤더·하단 바·선반 카드·9칸 표 전부 제거. **캔버스가 화면의 100%**, 떠 있는 건 둥근 캡슐 3개 + 아이콘 4개. |
| ⑦ 손맛이 없음 | 착지 순간 **히트스톱(0.03s) · 그릇 출렁임 · 빛 파동 · 카메라 미세 흔들림 · WebAudio 타격음**, 발사 시 궤적 꼬리. |
| ⑧ 유물이 뭔지 모르겠고 모으는 재미가 없음 | 유물은 **2런째부터** 열린다. 카드는 아이콘 + **10자 이내 한 줄**(`분열 +1`, `15% ×4`), 모은 유물은 **진열장(도감)** 에서 한눈에. |
| ⑨ 글이 너무 많음 | 화면의 한국어 글자 **250자 이하**(QA가 강제). 튜토리얼 문단·서브타이틀·긴 툴팁 삭제. |
| ⑩ HUD가 난잡함 | 웨이브 바·공급 바·콤보 바·힌트 바·장비 카드 전부 삭제. **캡슐 타이머 · 점수 · 마력**만. |

### 숫자 (실측)
| | 1런차 | 후반 (Lv.6 · 별자리 · 유물) |
|---|---|---|
| 테이블 | 콩알 16~18알 · 그릇 2개 | 60~600알 · 그릇 5개(좌·우·위) |
| 한 번 스치기 | 1알 | 14알 · 자동 선별 |
| 첫 판 점수 / 마력 | **2,177점 / 마력 87** | — |
| 첫 판 뒤 구매 | **3개** (15·25·40) | — |
| 2시간 볼륨 | — | **106분에 70/70 완성** |

## 검증

```bash
node test/qa.mjs           # PASS 153 / FAIL 0
node test/balance-sim.mjs  # 2시간 볼륨 (106.5분 · 91런 · 70/70 · 첫 런 3개 구매)
npx serve .                # 또는 npm run serve → http://localhost:8080
```

- `test/qa.mjs` — 벽 그릇 배치 · 무더기 공급 · 타겟팅/스와이프 · 분열 범퍼 · 초반 15/25/40 ·
  유물 도감 · 저장 키 분리 · 미니멀 HUD(글자 수 포함) 153개 검사.
- `test/balance-sim.mjs` — 사람 스치기 4.2회/초 모델로 2시간 진행을 돌려 비용 곡선을 역산했다
  (`--calibrate --write`가 `src/config.js`의 `cost:`를 다시 계산한다).
- `test/dom-smoke.mjs` — 브라우저 없이 main.js/UI를 실행해 런타임 오류를 잡는다.
- 라이브 스크린샷 4장: `verification/sorting-factory-v17/`

## 구조

```
index.html      캔버스 + 캡슐 HUD + 오버레이 5개 (타이틀·정산·별자리·도감·설정)
styles.css      PURE TABLE 스타일 (띠/카드/표 없음)
src/config.js   모든 숫자 · 노드 70개 · 유물 16종 · 가격 곡선(native)
src/game.js     시뮬레이션 (DOM을 전혀 모른다 — QA가 Node에서 그대로 돌린다)
src/render.js   캔버스 드로잉 (벽 그릇 · 타겟 링/화살표 · 궤적 · 파동)
src/ui.js       캡슐 HUD · 정산 카운트업 · 별자리 패널 · 도감
src/tree.js     별자리 캔버스 (아이콘 + 키워드)
src/audio.js    WebAudio (타격 · 스와이프 · 잭팟 · 정산)
```

이전 버전(v16.1 ATELIER UNIFIED)은 `backup/before-v17-steam-redesign` 브랜치에 있다.
