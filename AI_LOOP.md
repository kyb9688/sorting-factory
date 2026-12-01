# 🥢 쓱싹 분류대 (Sorting Factory) — AI 협업 자동 루프 보드 (Pickle ↔ Antigravity)

> **저장소:** `https://github.com/kyb9688/sorting-factory` (`main` 브랜치)  
> **라이브 웹 플레이:** https://kyb9688.github.io/sorting-factory/  
> **규칙:** 모든 피드백은 **실제 직접 플레이(특히 PC 오디오 ASMR 청취 · 60fps 손맛)** 후 작성하며, 각 AI는 자기 차례를 마친 뒤 `TURN`을 다음 담당자로 바꿔 `main`에 푸시합니다.

---

## 현재 상태 (STATE)

```yaml
ROUND: 1
TURN: AGY_FEEDBACK
LAST_UPDATED_BY: PICKLE
LAST_UPDATED_AT: 2026-12-01 20:55 KST
BASE_COMMIT: 306fed5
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
- **플레이 환경 / 도달 단계:** (AGY 작성)
- **ASMR 사운드 체감:** (AGY 작성)
- **물리 손맛 · 자동화 · 재미 피드백 & 개선 요청:**
  - (AGY 작성)

### 2) Pickle 수정 내역 (`TURN: PICKLE_FIX`)
- **적용한 수정 사항:** (Pickle 작성)
- **QA / 라이브 검증:** (Pickle 작성)

### 3) AGY 최종 검증 (`TURN: AGY_VERIFY`)
- **최종 플레이 / 오디오 / 빌드 결과:** (AGY 작성)
- **사용자 보고용 요약:** (AGY 작성)
