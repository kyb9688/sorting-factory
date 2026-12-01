# 🥢 쓱싹 분류대 · Calm Grain Table — PC Edition

A top-down tabletop ASMR sorting game for **desktop 16:9 / Steam**. Grains are poured onto a
**pale wooden table**; **one tool, driven by one mouse**, sorts them into the bays etched at the
table's edges. Cash the sorted pile in for a grade, spend it on upgrades and table-top
devices, and evolve that tool from a plain wooden chopstick into a prism sonic aligner.

**Play (browser):** https://kyb9688.github.io/sorting-factory/
**Steam build:** see [`desktop/README.md`](desktop/README.md) — `npm install && npm run dist` wraps this exact build into a Windows `.exe`.

## v12 — 실플레이 7건 수정 + 스팀 인크리멘탈식 재미 재설계

실플레이에서 나온 지적 7건을 원인부터 고치고, '왜 뒤로 갈수록 재미없는가'에 대한
답으로 반복을 끊는 시스템을 넣었다. (`node test/qa.mjs` → **653 PASS / FAIL 0**)

### 1~6. 사용자 지적 수정
1. **기본 젓가락이 같은 것만 집던 버그** — 집기 채우기 루프가 남는 자리를 '같은 종류'로만
   채우고 있었다(집기 개수가 2알 이상이 되는 순간 다른 종류는 영원히 안 집힘). 이제 기본은
   **조준점에서 가까운 알갱이부터 종류 무관**으로 담고, 같은 종류만 고르는 것은 새 강화
   **「동색 선별 집기 강화」**(2단계, ₩2,600)를 산 뒤의 선택이다.
2. **우클릭 밀기 치즈 차단** — 접시가 그동안 '바닥의 사각형'일 뿐이라 한쪽만 손으로 채우고
   나머지를 쓸어 밀어 넣어 극초반 A를 받았다. 이제 접시마다 **물리적 테두리 턱(RIM)**이 있어
   *쓸어 온 알갱이는 튕겨 나오고*, 집어 내려놓은 알갱이·로봇 팔·정전기·진동 레일·정렬 파동만
   담긴다. 접시 그림에도 턱을 그려 규칙이 보이게 하고, 처음 막힐 때 안내 토스트를 띄운다.
3. **스테이지 해금 알림** — 조건을 처음 채우는 순간 **해금 창**(새 테이블 이름·목표·새 알갱이·
   「지금 바로 이동」 버튼)이 자동으로 뜬다. 한 번에 여러 단계가 열리면 그 수도 알려 준다.
4. **핀셋 사기 너프·재설계** — 핀셋의 '같은 종류를 2배 반경에서 자동 흡착'(사실상 자동 수거)을
   제거하고 **6단계 프리즘(₩520,000)으로 이동**. 핀셋 자리에는 **초정밀 조준(조준 스냅 1.55배) +
   집은 불량 1타 분쇄**를 넣어 '정밀 도구'의 정체성을 만들었다.
5. **쓸기 힘(sweepForce) 효용 복구** — 세 가지 물리로 체감된다. ① 무거운 알갱이(쇠구슬·원석·자갈)를
   질량 비례로 더 세게 밀기 ② 같은 손놀림으로도 덩어리가 깨지는 문턱 낮추기 ③ **쓸기 충격파**
   (쓸기 힘 2단계부터, 「쓸기 충격파 강화」로 강화) — 앞쪽 덩어리를 한 번에 깨고 불량을 탄성으로
   튕겨내며, 진동 레일 위에서 터지면 레일이 4초 과충전된다(장치 시너지).
6. **강화 클릭 시 스크롤 초기화** — 창을 다시 그릴 때 `.win-body`의 `scrollTop`을 기억했다가
   되돌리고, 레이아웃 확정 뒤 한 프레임 더 맞춘다.

### 7. 재미 전면 재설계 — 반복을 끊는 네 가지
- **배치 체인 콤보** — 제 접시에 정확히 담을 때마다 체인이 쌓여 정산 배율(최대 ×2.0)과
  피버 게이지가 오른다. 틀린 접시·헛집기·시간 초과로 끊긴다. 게이지가 차면 **골든 피버**가
  그 자리에서 터진다(HUD 체인 칩 + 테이블 상단 게이지).
- **공명 알갱이** — 청록으로 빛나는 변이 알갱이. 제 접시에 담는 순간 주변 같은 종류 3알(강화 시 5알)을
  줄줄이 끌어온다. 집고 있는 동안에도 주변을 당긴다 — '한 알이 여러 알이 되는' 연쇄 손맛.
- **원석 덩어리** — 금테가 감긴 큰 결정 덩어리(4단계부터). 쓸기 힘/충격파/Space 파동으로 깨면
  값나가는 파편이 우르르 터지고 파편당 보너스가 붙는다. 쓸기 힘을 올릴 이유를 보상으로 만든다.
- **황금 타임** — 배치마다 확률로 9초 이벤트가 열려 황금·공명 알갱이가 계속 쏟아진다.
  배너·HUD 카운트다운·테이블 금빛으로 '지금 훑어야 한다'는 목표를 만든다.
- **의미 없는 수치 강화 정리** — 같은 효과를 1·2·3으로 쪼개 놓았던 `reach`/`pinchCap` 6개 타일을
  노드 2개(각 6레벨)로 합치고(총량 보존·옛 세이브 자동 이관), 그 자리에 **규칙을 바꾸는 강화 4종**
  (동색 선별 집기·쓸기 충격파·공명 코팅·황금 타임)을 넣었다.

## v11 — 13개 지시 전면 개편 (ASMR · 입력 · 자동화 · 환생)

실플레이 지적 13가지를 같은 빌드에서 전부 다시 만들었다.

1. **진짜 ASMR 사운드** — 모든 소리를 `낮은 몸통 + 마찰 노이즈 + 공기 상단` 3겹으로
   합성하고(`grainVoice`), 재질별 공명표·룸 리버브·피치/볼륨/좌우 랜덤을 넣었다.
   도자기 접시 착지음은 비화성 배음(2.71f·5.13f), 핀셋은 맑은 틱, 쏟아짐은 0.5~1.7초
   연쇄 충돌('차르르륵')이다.
2. **젓가락 먹통 근본 수정** — ①설정 창을 Esc로 닫으면 `paused`가 풀리지 않아 전 입력이
   죽던 버그 ②pointerup을 놓쳤을 때(`pinching`/`dragDev`가 굳음) → 포인터 캡처 +
   캡처 단계 리스너 + `e.buttons` 워치독 + pointerdown 청소.
3. **다른 종류 콩알이 안 집히던 문제** — '집게 조각에 가장 가까운 알갱이'의 종류만 집던
   판정을 '조준점 중심 거리'로 바꿔, 조준한 알갱이는 종류와 무관하게 반드시 집힌다.
4. **Space 진공 정렬 파동** — 쿨타임 2.6초(강화로 1.35초), 반경 안의 알갱이를 각자의
   접시 쪽으로 크게 밀고 피버를 충전한다. 체·정전기 위에서는 기믹도 함께 발동.
5. **묵직한 쏟아짐** — 화면 위 280~560px에서 시차를 두고 쏟아져 착지 때 튀어 퍼진다.
6. **집기 개수 표시 = 실제** — `pickupCap()` 하나로 툴팁·타일·HUD·물리가 같은 값을 쓴다.
7. **진동 선별 레일** — 쇠구슬 막대를 없애고 테이블을 가로지르는 컨베이어 레일로:
   뭉침을 풀고, 작은 알갱이일수록 빠르게 제 접시로 실어 보낸다.
8. **장비 6단계 밸런스** — 집기·힘·폭·사거리가 단계마다 줄지 않고, 처리량 지표가
   1.6 → 32.4로 단조 증가. 스크래퍼는 '모아 담기(gather)'로 핀셋의 상위 호환.
9. **환생(명인) 복구** — 업그레이드 창 [명인] 탭 + 상단 HUD 칩. 인장마다 +15%,
   등급(장인→명인→대명인→분류의 신→테이블의 주인)마다 시작 자동화가 붙는다.
10. **장치 4종 재설계** — 송풍(질량 게이트·불량 부스트), 진동 레일(컨베이어),
    정전기 선별기(고른 종류를 제 접시로), 로봇 팔(실제로 집어 옮김, 레벨마다 팔·속도).
11. **강화 가격 곡선** — 같은 단계 안 시작 가격은 1.3~2.0배, 한 강화의 레벨 곡선은 ≤19배.
12. **장비탭 구조 개편** — 의미 없는 분류 방식 5종(자유 브러시·V자·회오리·튕기기·동색
    자석집기) 해금을 삭제. 조작은 좌클릭 집기 / 우클릭 쓸기 둘, 성장은 6단계 진화뿐.
13. **반복 지루함** — 자동 처리 비율 HUD, 뭉친 덩어리(파동·빠른 쓸기로 분쇄 + 보너스),
    배치 의뢰·황금 알갱이·골든 피버.

QA: `node test/qa.mjs` — 586 검사(기존 + v11 13항목 + R1 28항목 회귀) 전부 통과.

## R1 — AGY 직접 플레이 피드백 (서보음 · 초반 가격 · 다중 팔 · 오입 구제 · UI)

`AI_LOOP.md` 라운드 1의 `TURN: PICKLE_FIX` 작업.

1. **로봇 서보음 = 실제 움직임** — 장치가 켜져 있으면 계속 울리던 험을 없애고, 팔이
   움직이는 동안(`d.movingArms`)만 켠다. 움직임이 시작될 때와 팔이 알갱이를 집을 때
   `servoTick()`(관절 '딸깍')이 90ms 간격으로 울린다.
2. **초반 가격 곡선 완화** — Stage 01 한 배치가 ₩80~112라 첫 장비(₩900)·첫 강화(₩900)가
   8~11배치 걸렸다. 옻칠 대나무 **₩300**, tier 1 첫 레벨 **₩300**, 송풍 노즐 **₩500**으로
   내려 첫 강화 3배치·첫 장치 6배치 안에 손에 들어온다. 두 번째 레벨부터 가격은 그대로
   (중·후반·환생 밸런스 보존, `sweepWidth` 첫 단계만 1,200→1,000).
3. **로봇 다중 팔 1→3 실제 구현** — `d.armsList`(레벨만큼 1·2·3개)를 두고 팔마다
   따로 조준·집기·운반·내려놓기 한다. 같은 알갱이를 두 팔이 노리지 않게 예약표를 쓰고,
   `d.rs`는 첫 팔의 별칭으로 남겨 기존 코드·렌더·QA와 호환. 스프라이트 몸통은 하나,
   렌더는 팔마다 관절·집게를 따로 그린다(스프라이트가 없을 때는 팔마다 작은 유닛).
   Lv1 1알 → Lv2 팔2 → Lv3 팔3 → Lv4 팔3×2알.
4. **오입 구제·클락 여유** — 접시에 잘못 들어간 알갱이도 다시 집어 꺼내 제 접시에
   넣으면 정산된다(오입 기록은 그대로라 SSS는 여전히 막힌다). 들고 지나가기만 한
   알갱이는 오입으로 세지 않는다. 집기 판정에 조준 원만한 스냅 여유(`snapR`)를 줘
   알갱이에 원이 걸친 클릭이 '헛집기'로 누적되지 않게 했고, 접시 안 빈 클릭도 세지 않는다.
5. **UI 버그 2건** — 하단 토스트를 `--bottom-h + 14vh + 50px`로 올려 "불량 폐기" 박스와
   겹치지 않게 하고 폭/줄바꿈을 제한. 상단 헤더 라벨(`보유 자금`·`업그레이드`)에
   `white-space: nowrap`을 걸고 1240px·1100px 구간에서 부제·진행률 라벨·명인 글자를
   차례로 접어 1055px에서는 단어 중간에서 끊기지 않는다.
6. **캐시버스터** `?v=20261201r48` 일괄 갱신.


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

## v10 — 실플레이 피드백 19개 수정

1. **집기는 가리킨 알갱이만** — 예전에는 커서 주변 2.1배 반경에서 '가장 가까운
   종류'를 골라 그 종류를 몽땅 끌어와, 기본 조작에서도 다른 색이 딸려 왔습니다.
   이제 집게가 가리킨 폭 안의 한 종류만 집고, 자동 동색 수집은 **동색 자석집기**
   해금이나 자석 계열 장비(티타늄·진공 노즐)에서만 일어납니다.
2. **연속(콤보) 게이지가 식습니다** — A등급 정산마다 45초 유지 시간이 붙고, 그 안에
   다시 정산하지 못하면 게이지가 줄다가 0에서 콤보가 끊깁니다(상단에 남은 초 표시,
   마지막 8초는 붉게 점멸).
3. **`Tab` 토글** — 열려 있으면 반드시 닫히고, 포커스가 모달 내부 버튼에 있어도
   동작합니다.
4. **창 헤더에 보유 자금** — 업그레이드 창 오른쪽 위에 항상 현재 자금이 보입니다.
5. **타일 3상태** — ①지금 구매 가능(초록 테두리) ②돈 부족(금액 붉게) ③단계 미도달
   (자물쇠·점선)이 한눈에 구분됩니다.
6. (사용자 요청에서 제외된 항목)
7. **집히는 범위 링** — 커서에 집게 폭만큼의 점선 타원이 항상 떠 있고, 집는 동안
   금색 실선으로 커지며 맥동합니다.
8. **쓸어밀기 접지 · 기본 수직 · 휠 각도** — 쓸 때는 그림자 대신 테이블에 붙은 접촉면과
   먼지가 생기고, 자루 기본 각도는 수직(아래)이며 **휠**로 ±80°까지 부드럽게 꺾입니다.
   송풍기를 끌고 있을 때의 휠은 각도 대신 송풍기를 돌립니다.
9. **벌림 %가 실제 물리** — `Shift+휠`로 조절하는 벌림(0~100%)이 집게 폭·집히는 범위·
   쓸기 폭에 그대로 반영됩니다(가운데 = 50%).
10. **배경-알갱이 대비** — 8개 테이블 톤을 한 단계 깊게 조정하고, 모든 알갱이에 접촉
    그림자 + 밝기 대비에 맞춘 윤곽선(밝은 테이블엔 진한 선, 어두운 테이블엔 밝은 선)을
    넣어 어떤 스테이지에서도 알갱이가 묻히지 않습니다.
11. **창 크기 고정** — 장비·장치·강화 탭을 오가도 창 높이가 고정되고 본문만 스크롤합니다.
12. **원형 도트** — `0/4` 대신 ●●○○으로 현재/최대 강화 횟수를 표시합니다.
13. **`@/25 강화 완료` 배너 삭제.**
14. **돈 부족 팝업** — 모자란 타일을 누르면 가운데 팝업이 필요 금액 / 보유 자금 /
    부족 금액을 보여 줍니다(업그레이드 창은 닫히지 않음).
15. **손맛 강화** — 집을 때 스냅 팝 + ♪, 내려놓을 때 착지 링 + 둔탁한 소리, 쓸 때
    먼지·스크래치 자국, 정산 때 색종이·확대 링·등급별 팡파르.
16. **진행률은 내려놓을 때** — 집어 든 알갱이는 아직 '남은 일'이라, 해당 트레이에
    내려놓는 순간 진행률이 오릅니다.
17. **체(Stage 3)의 보상** — 체를 통과해 이미 걸러진 알갱이는 정산에서 **+22%** 가산점을
    받고, 통과 수가 정산 화면에 표시됩니다.
18. **입력 상태 머신** — `pointerup`·`blur`·`pointercancel`·모달 열림/닫힘·툴 전환·
    창 이탈 어느 경로로 빠져나가도 집기/쓸기/벌림 상태가 안전하게 초기화되어 젓가락이
    멈춰 붙는 일이 없습니다.
19. **다단 강화** — 줍기 반경 · 집기 개수 · 배치 물량이 각각 1·2·3단계 노드로 나뉘어
    (예: `배치 물량 강화 1`, `배치 물량 강화 2`) 게임 후반까지 계속 강화할 수 있습니다.
    옛 세이브의 단일 강화 레벨은 자동으로 옮겨 싣습니다.
20. **새 게임** — 타이틀의 **새 게임** 버튼이 세이브와 인게임 상태를 완전히 지우고
    Stage 1부터 새로 시작합니다(기존 진행이 있으면 확인 팝업).

## v10.5 — 라운드별 접시 · 낙하 연출 · 정산 서빙 · 깐깐해진 등급

1. **접시·그릇으로 바뀐 분류 베이** — 네모 트레이 대신 스테이지 테마마다 다른 그릇이
   놓입니다. 크림 도자기 손잡이 접시(s1) · 자작나무 림 오벌 우드 트레이(s2) · 육각 브러시드
   스틸 접시(s3) · 팔각 다크 슬레이트 + 황동 테(s4) · 물결 림 에나멜 접시(s5) · 꽃잎 림
   청자 다기 접시(s6) · 금테 크리스탈 스퀘어 트레이(s7) · 크롬 클램프 백자 웨이퍼 접시(s8).
   바닥 그림자 · 도톰한 림 · 오목한 내부 음영 · 재질별 질감(나이테·브러시드·빙렬·패싯)과
   유약 광택을 넣고, 순도는 접시 안쪽 테두리 색(금빛/붉은 김)으로 읽힙니다. 접시는
   스테이지·크기별로 한 번만 베이크해 캐시하고 매 프레임은 blit만 합니다.
2. **바닥색 대비 계산** — 8개 테마의 접시 바닥색은 그 스테이지 알갱이 팔레트와의 명도
   대비(최소 1.3:1)를 계산해 골랐습니다. 백미·쇠구슬처럼 밝은 알갱이도 접시에 묻히지
   않고, 이름표는 접시 위 작은 도자기 패(plate tag)로 얹혀 어두운 접시에서도 읽힙니다.
3. **낙하 연출** — 라운드 시작·새 배치 때 알갱이가 공중에서 우르르 떨어져 살짝 튕기며
   안착합니다. 알갱이마다 시차(`delay` 0~0.30s + 낙하 0.30~0.42s, 전체 0.9s 이내)를 두고,
   공중에서는 조금 크게 + 그림자가 아래로 떨어지며, 착지 순간 링·먼지·가벼운 착지음이
   남습니다. **좌표와 물리는 그대로** — 높이는 그림에만 적용되고(`fallLift`), 낙하 중에도
   판정·정산·물리 상태가 바뀌지 않습니다(시드 물리 QA 동일).
4. **정산 연출 (0.82초)** — 완료를 누르면 ①담긴 접시가 바깥으로 스르륵 서빙되며 접시 위
   알갱이가 함께 흘러가고 반짝이가 우측 상단 보유 자금으로 빨려 올라갑니다(자금 카운트업)
   ②화면 중앙에 등급 도장(`SSS`~)이 쾅 찍히고 동전·링·색종이가 튑니다 ③곧 빈 새 접시가
   세팅되고 다음 배치가 위에서 떨어집니다.
5. **깐깐해진 등급** — A는 예전 SSS급 완성도(물량 90% · 오분류 0 · 불량 100% 폐기 ·
   순도 96%). S는 목표 시간(par) 안, SS는 **쾌속 목표(par × 0.62)** 안 + 순도 99%,
   SSS는 쾌속 목표 + 순도 99.5% + **클릭 실수 0회** + **반대 접시 오입 0회**입니다.
   헛집기(빈 땅 클릭)와 반대 칸에 한 번이라도 들어간 횟수를 배치마다 세고, 하단 정산 바에
   `경과 시간 ⚡/⌛ · ✕실수`가, 등급 조건 팝업에 A/S/SS/SSS 네 줄이 표시됩니다.
6. **인트로 안내 데모** — 1~2페이지의 좌우 트레이도 같은 미니 접시로 그려 본편과 톤을
   맞췄습니다.

## v10.6 — 업그레이드 전수검사 · 속도 등급(처리량) · 등급 성장 곡선

1. **업그레이드 100% 전수검사** — 장비 6단계 · 장치 4종 · 분류 방식 5종 · 강화 40개를
   하나씩 `사기 전 → 산 뒤`로 실제 숫자와 물리 결과를 비교했습니다. 이름만 바뀌고 아무도
   읽지 않던 강화 12개(`송풍기 위치 이동 · 트레이 수납 · 불량 흡입 · 자동 분류 · 연쇄 정화 ·
   보너스 물량 · 공명 파동 · 골든 아워 · 감별 수당 · 가이드 레일 · 무중력 집기 · 명인 인장`)에
   실제 효과를 붙였고, **줍기 반경**(자루만 길어지고 집기 판정은 그대로),
   **미끄러짐·트레이 흡입**(값만 넘기고 물리가 안 읽음), **쓸기 힘**(표시 1.9배 vs 실제 1.72배),
   **트레이 수납**(표시 1.4배 vs 실제 1.36배), **장치 효율**(송풍·자석만 적용) 같은
   '표시와 실제가 다른' 버그를 고쳤습니다. QA에 `N0~N29` 항목별 검증이 들어갔습니다.
2. **집기 개수가 진짜로 여러 알을 집는다** — 예전에는 집게 끝 반경이 고정이라 14알까지
   사도 한두 알만 집혔습니다. 이제 집기 개수에 비례해 집게 반경(화면의 집기 링)도 넓어져,
   제대로 모아 놓은 무더기에서 한 번에 20알까지 집힙니다. 회오리·V자·튕기기 모드도
   정지한 알갱이에 힘이 닿도록 손봤습니다.
3. **등급 = 정확도 등급 × 속도 등급** — 등급은 이제 **순도·물량·오분류·불량 폐기**로 정해지는
   정확도 등급과, **초당 처리한 알갱이 수(개/초)** 로 정해지는 속도 등급 중 **낮은 쪽**입니다.
   초반 나무 젓가락(≈0.7~0.8알/초)은 100% 순도로 옮겨도 **C~D**, 집기 개수·줍기 반경·
   장비 진화·장치로 처리량이 오르면 **A(1.05알/초) → S(1.55알/초)**, 중후반 장비에서
   **SS(2.5알/초)**, 무실수·무오입까지 갖춘 **SSS(3.7알/초)** 가 열립니다.
4. **물량 역설 제거** — 목표 시간이 `알갱이 수 ÷ 1.55` 로 **배치 알갱이 수에 정비례**합니다.
   배치 물량 강화로 알갱이가 늘어도 목표 시간이 같은 비율로 늘어 등급에서 불이익이 없고,
   알갱이가 적은 배치가 이득을 보던 고정 여유(45초)도 사라졌습니다.
5. **왜 C/D인지 화면에서 알 수 있게** — 하단 정산 바에 `경과 · 알/초 · ⚡` 를 표시하고,
   등급 조건 팝업의 A/S/SS/SSS 네 줄에 **지금 처리량 → 필요한 처리량(알/초)** 을 함께
   보여 줍니다. 한 줄 요약도 "SSS까지 — 처리 속도 1.20→3.70알/초 · 순도 98%→99.5%"처럼
   무엇이 모자란지 그대로 말합니다.
6. **경제 재정박** — 등급이 엄격해져 초반 정산이 SSS(×4.8)에서 C(×0.85)로 내려가므로,
   스테이지 해금 비용을 '기대 등급 배율 비율'만큼 낮춰(Stage 2 12,000→2,200 …
   Stage 7 2,500,000→1,875,000) 스테이지당 진행 페이스를 그대로 유지했습니다.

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
| **Space** | 진공 정렬 파동 — 제 접시로 몰아 주기 (쿨타임) |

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
| 2 | **옻칠 대나무 젓가락** Lacquered Bamboo | ₩300 | grip grooves, +45 % sweep radius, **2 grains per pinch**, longer glide, deeper wooden thud |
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

### 5. S / SS / SSS are earned, not given (v10.6: 등급 = 정확도 × 속도)

A grade is the **lower of an accuracy grade and a speed grade**. Accuracy is the old purity /
volume / misplacement / defect gate; speed is measured as **grains sorted per second**, so it
means the same thing for a 20-grain starter batch and a 900-grain late batch.

| grade | accuracy gate | speed gate |
|---|---|---|
| **SSS** | 90 %+ volume · **0 misplaced** · 100 % defects binned · purity 99.5 % · **0 click misses** · **0 wrong-plate entries** | **3.70 grains/s** |
| **SS** | 90 %+ volume · ≤ 1 misplaced · 100 % binned · purity 99 % | 2.50 grains/s |
| **S** | 88 %+ volume · ≤ 1 misplaced · 95 % binned · purity 97 % | 1.55 grains/s |
| **A** | 90 %+ volume · 0 misplaced · 100 % binned · purity 96 % | 1.05 grains/s |
| **B** | 80 %+ · ≤ 2 misplaced · 80 % binned · purity 90 % | 0.82 grains/s |
| **C** | 55 %+ · purity 85 % | 0.60 grains/s |
| **D** | 30 %+ · purity 72 % | below |

The par time shown in the UI is just `batch grains ÷ 1.55` — proportional to the pile, so a
bigger batch is never a penalty. Stage 1 with plain wooden chopsticks is roughly 0.7 grains/s:
a perfect batch is **C~D**. Pinch count / pickup reach / gear tiers / devices lift you to
**A → S**; the late-game kit plus a flawless rush opens **SS ~ SSS**.

Volume is measured against the batch's *sortable* grains, so a two-grain tray can never reach
a grade or keep a streak alive. The line under the cash button always says what is missing
("SSS까지 — 처리 속도 1.20→3.70알/초 · 순도 98%→99.5%"), and clicking it opens the full
requirement sheet.

Payout multiplier per grade: X ×0.06 · D ×0.55 · C ×0.85 · B ×1.15 · A ×1.7 · S ×2.6 · SS ×3.6 · SSS ×4.8.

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

## Gear evolution (장비 → 6단계 진화)

v11부터 '분류 방식' 해금은 없다. 조작은 좌클릭 집기 / 우클릭 쓸기 둘뿐이고, 장비
6단계가 그 둘을 각자 다른 손맛으로 확장한다. 모든 단계는 이전 단계의 상위 호환이다.

| 단계 | 이름 | 집기 | 더해 주는 것 | 가격 |
|---|---|---|---|---|
| 1 | 나무 젓가락 | 1알 | 기준 손맛 (집기·쓸기) | 무료 |
| 2 | 옻칠 대나무 | 2알 | 넓은 쓸기 (+18%) | ₩300 |
| 3 | 정밀 티타늄 핀셋 | 3알 | 가장 빠른 집게 · 동종 흡착 | ₩6,500 |
| 4 | 실리콘 스크래퍼 | 4알 | 무더기 쓸기 · 모아 담기 | ₩24,000 |
| 5 | 공압 진공 노즐 | 6알 | 동종 흡입 · 흡입 반경 | ₩110,000 |
| 6 | 프리즘 정렬기 | 8알 | 음파 분리(제 접시로) · 최대 사거리 | ₩520,000 |

집기 개수는 **[장비 탭]에 표시된 숫자 = 실제 집히는 숫자**다 (집기 개수 강화 합산 포함).

## Stages

| | table | grains (Lv.0) | gimmick | opens at |
|---|---|---|---|---|
| 01 | light oak | 렌틸콩 · 백미 (18) | — | — |
| 02 | honey walnut | 커피 원두 · 좁쌀 (30) | 진동 선별 레일 | ₩12,000 |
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
| **Space** | sort wave — push grains to their trays (cooldown) |
| wheel | shaft angle (smooth, ±80°) |
| `Shift` + wheel | 벌림 — spreads the tips (0-100%, changes reach & sweep width) |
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
node test/qa.mjs   # 586 checks
```

Every module is imported with a `?v=` query string so GitHub Pages never serves a stale
script; bump it (`src/*.js`, `index.html`, `styles.css`) when shipping. The current tag is
`20261201r48` (v11 R1).

### Desktop / Steam packaging

```bash
cd desktop
npm install
npm start        # run the Electron wrapper
npm run dist     # build dist/SsSort-7.0.0-portable.exe + setup.exe
```

See [`desktop/README.md`](desktop/README.md) for the full SteamPipe guide and optional
`steamworks.js` achievement mirroring.
