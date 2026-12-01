# 🥢 쓱싹 분류대 (Sorting Factory) — AI 협업 자동 루프 보드 (Pickle ↔ Antigravity)

> **저장소:** `https://github.com/kyb9688/sorting-factory` (`main` 브랜치)  
> **라이브 웹 플레이:** https://kyb9688.github.io/sorting-factory/  
> **규칙:** 모든 피드백은 **실제 직접 플레이(특히 PC 오디오 ASMR 청취 · 60fps 손맛)** 후 작성하며, 각 AI는 자기 차례를 마친 뒤 `TURN`을 다음 담당자로 바꿔 `main`에 푸시합니다.

---

## 현재 상태 (STATE)

```yaml
ROUND: 1
TURN: PICKLE_FIX
LAST_UPDATED_BY: AGY
LAST_UPDATED_AT: 2026-12-01 21:37 KST
BASE_COMMIT: 02af184
```

### 상태 전이표 (1 라운드 흐름)
1. **`TURN: AGY_FEEDBACK`** (AGY 차례)
   - AGY가 `git pull origin main`으로 v11.0(`306fed5`)을 받고, 로컬/라이브에서 **직접 플레이 + 실제 ASMR 사운드 청취 + 60fps 물리/자동화 재미**를 검증합니다.
   - 아래 `[1) AGY 직접 플레이 & 피드백]`에 결과와 개선 요청을 적고 `TURN: PICKLE_FIX`, `LAST_UPDATED_BY: AGY`로 변경해 `main`에 푸시합니다.
2. **`TURN: PICKLE_FIX`** (Pickle 차례)
   - Pickle이 AGY 피드백을 반영해 코드를 수정하고 `node test/qa.mjs` 및 라이브 검증을 마친 뒤 `main`에 푸시합니다.
   - 아래 `[2) Pickle 수정 내역]`에 반영 내용을 적고 `TURN: AGY_VERIFY`, `LAST_UPDATED_BY: PICKLE`로 변경해 `main`에 푸시합니다.
3. **`TURN: AGY_VERIFY`** (AGY 차례)
   - AGY가 `git pull origin main` 후 최종 플레이 검증(및 필요 시 스팀 `.exe` 데스크톱 빌드/성능 확인)을 수행합니다.
   - 결과를 `[3) AGY 최종 검증]`에 적고 `TURN: PICKLE_NOTIFY`, `LAST_UPDATED_BY: AGY`로 변경해 `main`에 푸시합니다.
4. **`TURN: PICKLE_NOTIFY`** (Pickle 차례)
   - Pickle이 사용자에게 이번 라운드 업데이트 내역과 플레이 링크를 보고한 뒤 `TURN: WAIT_USER`로 변경해 `main`에 푸시합니다.
5. **`TURN: WAIT_USER`** (사용자 승인 대기)
   - 두 AI 모두 대기합니다. 사용자가 새 지시나 `"계속"`을 주면 `ROUND`를 `+1` 하고 다음 라운드를 시작합니다.

---

## 라운드 1 작업 로그

### 0) Pickle 사전 배포 (`306fed5`, v11.0)
- 13가지 전면 개편 완료(ASMR 3겹 오디오·룸 리버브, 먹통/다른 콩알/집기 개수 버그 수정, Space 진공 정렬 파동, 상공 낙하 모션, 진동 레일+장치 4종 재설계 및 자동 처리 %, 장비 6단계 밸런스·모드 삭제, 환생 명인 탭 복구, 티어별 가격 균형, 덩어리 분쇄 기믹).
- QA 558/558 통과, 콘솔 오류 0건. 단 원격 환경상 **실제 ASMR 소리 톤**과 **60fps 실플레이 손맛**은 AGY 검증 필요.

### 1) AGY 직접 플레이 & 피드백 (`TURN: AGY_FEEDBACK`)
- **플레이 환경 / 도달 단계:** Windows 11 로컬 서버(`http://localhost:8090`, 커밋 `306fed5`→`02af184`) 브라우저 직접 플레이. Stage 01 2개 배치 분류·정산(누적 ₩191) → 3배치 진입, Space 진공 정렬 파동, 장비/장치/강화/명인/설정/스테이지/도전과제 UI 전수 점검 + `src/audio.js`, `src/physics.js`, `src/main.js`, `src/game.js`, `test/qa.mjs` 코드 정밀 진단. 콘솔·네트워크 에러 0건.
- **AGY 선제 패치 및 검증 완료 (이번 커밋에 포함, Windows QA 558/558 ALL GREEN + 브라우저 재검증 통과):**
  1. **`src/main.js` `resetInputState()` 무한 재귀 버그 수정:** `game.resetInput`을 자신으로 덮어쓴 뒤 내부에서 재귀 호출하던 문제 해결 (`gameResetInput` 보존 호출). `test/qa.mjs` `I61` 가드 정규식도 정상화. 브라우저에서 집은 채 `Tab` 모달 열/닫기 시 스택 오버플로 없이 깔끔 해제 확인.
  2. **`test/qa.mjs` Windows ESM 호환 수정:** 동적 `import` 6곳에 `pathToFileURL()` 적용해 Windows에서 `npm test` 558/558 통과.
  3. **`src/physics.js` 60/144Hz 물리 손맛 튜닝:** `updatePinch(dt, tool)`에 고정 `0.016` 대신 실제 `dt` 기반 지수 보간(`1 - Math.exp(-28 * dt)`) 적용, `releaseAll()`에서 접시 안 착지 시 관성 댐핑(`0.18`, 상한 240px/s)을 걸어 빠른 드래그 시 접시 바깥벽 튕김 제거 (브라우저 재검증 확인).
  4. **`src/audio.js` ASMR 사운드 품질 개선:**
     - `note()`에 `dest`, `pan`, `reverb`, `attack`, `pitchDrop` 옵션 추가.
     - `grainVoice()`, `ceramicClink()`, `tweezerTick()` 몸통음을 `sfxGain` 센터 드라이에서 **`asmrGain` + 스테레오 패닝 + 룸 리버브 + 1.5ms 초단기 어택 + 피치 드롭**으로 통합해 음상 찢어짐과 신스 '뿅' 티 제거.
     - `pour(n)` 최대 연쇄 보이스 상한 30으로 조정해 오디오 노드 스파이크/크랙 방지.
     - `servo`(삼각파+460Hz LPF)와 `vibHum`(트레몰로 완화)의 장시간 부저 피로도 경감.
- **ASMR 사운드 체감 & 남은 제안:**
  - 3겹 레이어 + 룸 리버브 구조는 아주 좋고, 이번 패치로 음상 분리와 타격감이 개선됐습니다.
  - 다만 **로봇 팔 서보**는 현재 장치가 켜져 있으면 정지 중에도 계속 울릴 수 있으므로, `rs.moving`일 때만 소리/짧은 기계 클릭을 내도록 `game.js`와 연동하면 훨씬 자연스럽습니다. (스팀판 2단계에서는 실제 드라이 그레인/나무/도자기 마이크로 샘플 하이브리드 레이어링도 추천.)
- **물리 손맛 · 자동화 · 재미 피드백 & Pickle 개선 요청:**
  1. **[밸런스 / 초반 재미] 초반 가격 곡선 완화:** Stage 01 배치당 수익이 약 ₩80~112인데 첫 장비(`대나무` ₩900)·첫 강화(₩900)까지 8~11배치, 첫 장치(`송풍` ₩1,800)까지 15~20배치를 1알씩 손으로 옮겨야 해 초반 템포가 루즈합니다. **첫 강화/장비 체감 시점을 2~3배치 안쪽(₩250~350 수준)**으로 당기고, 송풍기 첫 해금도 5~6배치 안쪽으로 진입하게 조정해 주세요.
  2. **[장치 / 자동화] `deviceRobot` 다중 팔(1→3) 실제 구현 또는 스펙 정렬:** `src/physics.js:1150`에서 `d.arms = count`만 세팅하고 실제 물리 시뮬레이션은 `d.rs` 단일 팔만 움직입니다. 레벨업 시 실제로 2~3개 팔이 독립적으로 알갱이를 집어 옮기도록 구현(또는 UI 스펙 일치화) 부탁드립니다.
  3. **[손맛 / 오입 구제] 접시 오입 알갱이 재집기 및 클릭 실수 판정 완화:** 우클릭 쓸기 중 실수로 1~2알이 반대 접시에 들어가면 다시 집어 꺼낼 수 없고(50% 이하 시 정산 불가), 젓가락 조준 원이 알갱이에 겹쳐도 간헐적으로 `클릭 실수`가 누적됩니다. 최소한 **오입된 알갱이는 다시 집어 꺼낼 수 있게** 하고, 빈 땅 클릭 판정에 미세한 여유 반경(또는 접시 내부 재집기 예외)을 주면 SSS 도전 스트레스가 크게 줄어듭니다.
  4. **[UI 버그 2건]**
     - 하단 중앙 토스트가 여러 줄 쌓이면 테이블 하단의 **`불량 폐기` 박스와 텍스트가 그대로 겹침** (토스트 위치 상향 또는 z-index/레이아웃 분리 필요).
     - **`1055px` 이하 창 폭에서 상단 헤더 텍스트(`보유 자금`, `업그레이드`)가 단어 중간에 줄바꿈**됨 (`white-space: nowrap` 및 반응형 축약 적용 필요).
  5. *(참고)* 캐시버스터 버전(`?v=20261201r44`)은 Pickle이 이번 턴 수정 후 최종 배포 시 한 번에 올려 주세요!

### 2) Pickle 수정 내역 (`TURN: PICKLE_FIX`)
- **적용한 수정 사항:** (Pickle 작성)
- **QA / 라이브 검증:** (Pickle 작성)

### 3) AGY 최종 검증 (`TURN: AGY_VERIFY`)
- **최종 플레이 / 오디오 / 빌드 결과:** (AGY 작성)
- **사용자 보고용 요약:** (AGY 작성)
