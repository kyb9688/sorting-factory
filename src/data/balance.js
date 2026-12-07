// MONOLITH BREAKER — 수학 · 경제 · 밸런스 단일 진실 공급원 (v8.3 · 2단계 1:1 재화 분리 + 24 방사형 회로 + 12 유물 + 7 환생)
//
// 모든 수치는 매직 넘버 대신 원본 수식과 파라미터 변수(BALANCE)로 선언한다.
// UI 툴팁 · 전투 연산 · 다중 구매 · 헤드리스 시뮬레이터가 모두 이 순수 함수를 공유한다.

export const SAVE_KEY = 'ssmonolith.steam.v2';
export const CACHE = '20261207v46';
export const VERSION = '9.2.1';

// ───────────────────────────────────────────────────────────── 핵심 밸런스 파라미터 테이블
export const BALANCE = {
  // 1) 섹터 내구도 곡선: HP(r) = HP_base * g_hp^(r-1) * M_boss(r)
  hpBase: 310,
  gHp: 1.40,                 // 권장 상한 1.40 (초·중반 2~3판당 섹터 돌파 + 첫 환생 10~15분 페이싱)
  bossMul5: 2.5,             // 5의 배수 소격벽 (2.0 ~ 3.0)
  bossMulFirst: 1.7,         // 첫 격벽(섹터 5)은 벽을 낮춰 두세 판 안에 넘게 한다
  barrierMinTime: 3.0,       // 격벽 진입 시 보장하는 최소 잔여 시간 (초)
  bossMul10: 3.0,            // 10의 배수 대격벽 (2.0 ~ 3.0)

  // 2) 섹터 보상 곡선: Reward(r) = R_base * g_r^(r-1) * M_bossReward(r)
  rewardBase: 36,
  gReward: 1.21,             // g_r < g_hp, 비율 1.21/1.40 = 86.4% (권장 85~92%)
  bossRewardMul5: 1.5,
  bossRewardMul10: 2.2,

  // 3) 에너지 코어 지급 (패턴 강화 & 유물 전용 1:1 재화)
  coreBasePerKill: 1,
  coreBarrier5Bonus: 4,
  coreBarrier10Bonus: 8,
  coreFirstPeakBonus: 2,
  coreOverkillThreshold: 2,
  coreOverkillBonus: 1,

  // 4) 기본 전투 스탯 & 독립 곱연산 버킷 (#13/#14 초반 치명/약점 하향 + 공통 GCD 삭제)
  basePower: 13,             // D_base 초기 절단력 (1판 직후 1~2노드 즉시 구매)
  slashMinInterval: 0.06,    // 무쿨 연속 베기 단일 하한 게이트 (초)
  slashMinTravelPx: 18,      // 지터 방지: 마지막 타격 이후 보스 안쪽 최소 이동 거리(px)
  slashInsideAutoCutPx: 68,  // 보스 내부 연속 지그재그 자동 확정 누적 거리(px)
  slashZigzagDot: -0.25,     // 보스 내부 급격한 방향 반전 판정 내적 임계값
  slashContactMul: 0.26,     // 참격 1타 접촉 피해 계수 (연타 7타/초 기준 v8.7 DPS 100~125% 유지)
  autoCutterContactMul: 0.24,// 자동 설비 1타 기준 계수 (수동 참격 대비 보조 화력)
  orbitalContactMul: 0.20,   // 궤도 절단 드론 1타 접촉 계수
  orbitalFireBase: 2.2,      // 궤도 드론 초기 발사 주기 (초)
  orbitalFireMin: 0.55,      // 궤도 드론 최소 발사 주기 (초)
  orbitalFireK: 0.28,        // 궤도 드론 주기 점근 계수
  thermalBeamContactMul: 0.16, // 자동 집속 열선 레이저 틱 계수
  thermalBeamShieldMul: 1.8, // 열선 레이저 보호막 추가 배율
  thermalBeamCooldown: 7.5,  // 열선 레이저 재가동 쿨타임 (초)
  thermalBeamDuration: 2.8,  // 열선 레이저 조사 시간 (초)
  slashComboWindow: 0.60,    // 연속 참격 콤보 유지 시간 (초)
  slashComboPerStack: 0.03,  // 콤보 스택당 +3% (최대 10스택)
  slashComboMaxStacks: 10,   // 최대 콤보 스택
  slashRateWindow: 0.12,     // 부가효과(스택/예열/약점/프록) rate-limit 창 (초)
  synergyCdReduceCapPerSec: 0.45, // 초당 패턴 쿨 감소 상한 (초)
  hoverSlashInterval: 0.18,  // 호버 오토슬래시 주기 (초, 손목 피로 완화)
  hoverSlashRatio: 0.80,     // 호버 오토슬래시 피해 비율 (수동 100% 우위 유지)
  orbitNodeDmgResist: 0.50,  // 10배수 격벽 보스 공전 보호 노드 잔존 시 피해 감소율
  guideLineDuration: 3.2,    // 5/10배수 보스 일섬 절단 가이드라인 유지 시간 (초)
  guideLineAngleDeg: 22,     // 일섬 절단 가이드라인 허용 각도 오차 (±도)
  guideLineMult: 3.0,        // 일섬 절단 가이드라인 적중 배율 (3.0x 확정 일섬)
  slashHitRateAssume: 7.0,   // computeEffectiveDps 기준 초당 참격 횟수
  runeGcdBase: 0,            // 공통 쿨타임 삭제 (개별 쿨타임 소폭 상향으로 대체)
  runeGcdMin: 0,
  runeCdK: 0.20,             // 패턴 개별 쿨타임 점근 감소 계수
  edgeMult: 0.45,            // M_precision 외곽 스침
  normalMult: 1.0,           // M_precision 일반 참격
  iaiMult: 1.55,             // M_precision 중심 일섬 기본
  iaiMultCap: 3.4,           // 중심 일섬 상한
  iaiCenterDistBase: 0.64,   // 중심 판정 폭 기본
  iaiCenterDistMax: 0.86,    // 중심 판정 폭 최대 확장
  weakChanceBase: 0.0,       // #14: 기본 약점 노출 확률 0% (회로 해금 시 6%부터 시작)
  weakChanceUnlock: 0.06,    // 약점 탐지 해금 시 초기 6% (권장 5~8%)
  weakChanceBaseCap: 0.35,   // 기본 약점 노출 확률 상한 (한계 돌파로 확장)
  weakMult: 1.85,            // 약점 적중 기본 배율
  critBase: 0.05,            // #13: 기본 치명타 확률 5%
  critMultBase: 1.50,        // #13: 기본 치명타 배율 1.5x
  critOverflowConv: 1.5,     // 100% 초과 치명 확률 → 치명 배율 전환 기본 계수
  stackKBase: 0.03,          // M_stack 기본 스택당 보너스
  stackSoftCap: 2.6,         // M_stack 소프트캡 임계값
  stackSoftAlpha: 0.50,      // M_stack 소프트캡 지수 감쇠
  maxStacksBase: 30,         // 참격 스택 기본 상한
  synergyMaxStacks: 10,      // 참격 -> 패턴 예열 최대 스택
  synergyDmgPerStack: 0.10,  // 예열 스택당 패턴 피해 +10%
  synergyCdReduceSlash: 0,   // 일반 참격은 쿨감 없음 (중심 일섬만 쿨감)
  synergyCdReduceIai: 0.18,  // 중심 일섬 시 패턴 개별 잔여 쿨 -0.18초
  scarMaxVisible: 8,         // 절단 흔적 공명: 모노리스 표면 최대 표시 균열선 (초과분은 scarIntensity로 흡수)
  scarResonanceK: 0.018,     // 절단 흔적 공명: 연타 대응 유효 흔적당 패턴 배율 계수
  scarResonanceCap: 1.45,    // 절단 흔적 공명 배율 소프트캡
  uiSliceHpMult: 0.45,       // 단일 타격 최대 내구도 대비 45% 이상 시 UI 체력바 물리 절단 트리거

  // 5) 제한 시간 통제 & 파괴 시 시간 연장 (+t_kill, 런당 상한으로 시간 원점 리셋 원천 차단)
  runTimeBase: 8.0,          // 기본 8.0초
  runTimeNodeStep: 0.8,      // 시간 노드 레벨당 +0.8초
  runTimeBaseCap: 14.0,      // 기본 시간 업그레이드 엄격 상한
  runTimeHardCap: 22.0,      // 유물·환생 포함 절대 상한
  killTimeSoftCap: 0.65,     // 1회 직접 처치당 연장 소프트캡
  killTimeSoftAlpha: 0.55,
  killTimeRunCap: 3.0,       // 런당 처치 시간 연장 누적 상한 (시간 원점 리셋 방지!)
  runeTimeRunCap: 2.5,       // 패턴 발동 시간 연장 유물 런당 상한
  bannerGrace: 0.75,         // 시작 배너 유예(첫 참격 즉시 해제)

  // 6) 오버킬 이월 감쇠: D_carry = (D_hit - HP_remain) * p_overkill * (d_decay ^ c)
  overkillRatioBase: 0.48,   // p_overkill 기본 48%
  overkillRatioSoftCap: 1.25,
  overkillRatioAlpha: 0.55,
  overkillDecayBase: 0.64,   // d_decay 기본 연쇄 감쇠율 (< 1)
  overkillDecayMax: 0.88,    // d_decay 절대 상한
  overkillMaxChain: 10,      // 안전 상한
  overkillCarryHpCap: 2.5,   // 다음 보스 최대 내구도 대비 이월 상한
  overkillFreezeMinKills: 2, // 2회 이상 연속 처치 시에만 타이머 일시 정지 발동!

  // 7) 환생 포인트(RP) 공식: RP = floor(max(0, (R_max - R_th) / S_div) ^ p)
  rebirthUnlockSector: 10,
  rpThreshold: 9,
  rpDivisor: 0.30,
  rpExponent: 1.65,

  // 8) 기타 엔진 상수
  startStacks: 2,
  relicDrawBase: 12,
  relicDrawGrowth: 1.32,
  relicSlotBase: 3,
  relicSlotMaxBuys: 3,
  relicSlotBaseCost: 40,
  relicSlotGrowth: 2.1,
  patternUpgradeBaseCost: 10,
  patternUpgradeGrowth: 1.95,
  patternUpgradeMax: 5,
  breakHold: 0.34,
  overkillHold: 0.10,
  overkillStepInterval: 0.10, // 80ms ~ 120ms 순차 연쇄 간격
  inputBufferTtl: 1.4,
  endHold: 0.65,
  sealLife: 4.0,
  minStroke: 36,
  popupMinFrac: 0.008,
  popupScaleFrac: 0.14,
  autoCutterBaseInterval: 2.5,
  autoCutterMinInterval: 0.55,
  autoCutterK: 0.52,
  dtClamp: 0.05,
};

// ───────────────────────────────────────────────────────────── NaN / Infinity 전염 가드
export function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(v, a, b) {
  const n = safeNum(v, a);
  return n < a ? a : n > b ? b : n;
}

export function lerp(a, b, t) {
  return safeNum(a) + (safeNum(b) - safeNum(a)) * clamp(t, 0, 1);
}

// ───────────────────────────────────────────────────────────── 점근선 · 소프트캡 · O(1) 등비수열 다중구매

/** 점근선 쿨타임 공식: T_cd(n) = T_min + (T_base - T_min) / (1 + k * n) */
export function asymptoticCooldown(level, tBase = 1.0, tMin = 0.22, k = 0.26) {
  const n = Math.max(0, safeNum(level, 0));
  const val = tMin + (tBase - tMin) / (1 + Math.max(0, k) * n);
  return clamp(val, tMin, Math.max(tBase, tMin));
}

/** 패턴 개별 쿨타임 (점근선 하한 4.5~9.0s 엄격 보장, 공통 GCD 삭제 반영) */
export function effectivePatternCooldown(cdBase, cdMin, cdLv = 0, cdMul = 1) {
  const minCap = Math.max(4.0, safeNum(cdMin, 4.5));
  const base = Math.max(minCap, safeNum(cdBase, 6.5));
  const asym = asymptoticCooldown(cdLv, base, minCap, BALANCE.runeCdK);
  return Math.max(minCap, safeNum(asym * safeNum(cdMul, 1), base));
}

/** 패턴 공통 GCD — 요청에 따라 완전 삭제(항상 0 반환) */
export function effectivePatternGcd() {
  return 0;
}

/** 소프트캡 감쇠 공식: v <= v_cap ? v : v_cap * (v / v_cap)^alpha */
export function softCap(value, cap, alpha) {
  const v = safeNum(value, 0);
  if (v <= 0 || cap <= 0) return Math.max(0, v);
  if (v <= cap) return v;
  const a = clamp(alpha, 0.05, 0.99);
  return safeNum(cap * Math.pow(v / cap, a), cap);
}

/** 절단 흔적 공명 배율: M_resonance = 1 + effectiveScars * k_scar (소프트캡 적용) */
export function scarResonanceMul(effectiveScars, k = BALANCE.scarResonanceK) {
  const raw = 1 + Math.max(0, safeNum(effectiveScars, 0)) * Math.max(0, safeNum(k, 0));
  return softCap(raw, BALANCE.scarResonanceCap, 0.55);
}

/** 단발 업그레이드 비용: Cost(n) = C_base * (g_c ^ n) */
export function levelCost(cBase, growth, level) {
  const n = Math.max(0, Math.floor(safeNum(level, 0)));
  const raw = safeNum(cBase, 1) * Math.pow(Math.max(1.0001, safeNum(growth, 1.5)), n);
  return Math.max(1, Math.ceil(safeNum(raw, 1)));
}

/** O(1) 등비수열 N개 다중 구매 총비용 */
export function bulkCost(cBase, growth, curLevel, count) {
  const n = Math.max(0, Math.floor(safeNum(count, 0)));
  if (n <= 0) return 0;
  const k = Math.max(0, Math.floor(safeNum(curLevel, 0)));
  const c0 = Math.max(1, safeNum(cBase, 1));
  const r = safeNum(growth, 1.5);
  if (r <= 1.000001) return Math.ceil(c0 * n);
  if (n === 1) return Math.max(1, Math.ceil(safeNum(c0 * Math.pow(r, k), 1)));
  const raw = c0 * Math.pow(r, k) * ((Math.pow(r, n) - 1) / (r - 1));
  if (!Number.isFinite(raw)) return Infinity;
  return Math.max(1, Math.ceil(raw));
}

/** O(1) 등비수열 최대 구매 가능 개수 */
export function maxAffordableCount(cBase, growth, curLevel, budget, maxRemain = Infinity) {
  const rem = Math.max(0, Number.isFinite(maxRemain) ? Math.floor(maxRemain) : 100000);
  if (rem <= 0) return 0;
  const M = Math.max(0, safeNum(budget, 0));
  const k = Math.max(0, Math.floor(safeNum(curLevel, 0)));
  const c0 = Math.max(1, safeNum(cBase, 1));
  const r = safeNum(growth, 1.5);
  const first = bulkCost(c0, r, k, 1);
  if (M < first) return 0;
  if (r <= 1.000001) return Math.min(rem, Math.floor(M / c0));

  const baseAtK = c0 * Math.pow(r, k);
  if (!Number.isFinite(baseAtK) || baseAtK <= 0) return 0;
  const inside = (M * (r - 1)) / baseAtK + 1;
  if (!Number.isFinite(inside) || inside <= 1) return 0;

  let n = Math.floor(Math.log(inside) / Math.log(r));
  n = Math.max(0, Math.min(rem, n));
  if (n < rem && bulkCost(c0, r, k, n + 1) <= M) n += 1;
  if (n > 0 && bulkCost(c0, r, k, n) > M) n -= 1;
  return Math.max(0, n);
}

// ───────────────────────────────────────────────────────────── 섹터 곡선 (내구도 · 자금 · 코어 · RP)

export function isSubBarrierSector(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  return r >= 5 && r % 5 === 0 && r % 10 !== 0;
}

export function isWallRound(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  return r >= 10 && r % 10 === 0;
}

export function isAnyBarrier(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  return r >= 5 && r % 5 === 0;
}

export function bossMultiplier(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  if (r === 5) return BALANCE.bossMulFirst;
  if (r % 10 === 0) return BALANCE.bossMul10;
  if (r % 5 === 0) return BALANCE.bossMul5;
  return 1.0;
}

/** 섹터 내구도 공식: HP(r) = HP_base * (g_hp ^ (r - 1)) * M_boss(r) */
export function targetMaxHp(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  const raw = BALANCE.hpBase * Math.pow(BALANCE.gHp, r - 1) * bossMultiplier(r);
  return Math.max(10, Math.round(safeNum(raw, BALANCE.hpBase)));
}

/** 섹터 보상 공식: Reward(r) = R_base * (g_r ^ (r - 1)) * M_bossReward(r) */
export function bossValue(sector) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  const bMul = r % 10 === 0 ? BALANCE.bossRewardMul10 : r % 5 === 0 ? BALANCE.bossRewardMul5 : 1.0;
  const raw = BALANCE.rewardBase * Math.pow(BALANCE.gReward, r - 1) * bMul;
  return Math.max(10, Math.round(safeNum(raw, BALANCE.rewardBase)));
}

/** 에너지 코어 획득량 (기본 + 5/10 격벽 + 첫 돌파 + 오버킬 연쇄) */
export function coreGain(sector, mul = 1, { firstPeak = false, overkillChain = 0 } = {}) {
  const r = Math.max(1, Math.floor(safeNum(sector, 1)));
  let base = BALANCE.coreBasePerKill;
  if (r % 10 === 0) base += BALANCE.coreBarrier10Bonus;
  else if (r % 5 === 0) base += BALANCE.coreBarrier5Bonus;
  if (firstPeak) base += BALANCE.coreFirstPeakBonus;
  if (overkillChain >= BALANCE.coreOverkillThreshold) {
    base += (overkillChain - BALANCE.coreOverkillThreshold + 1) * BALANCE.coreOverkillBonus;
  }
  return Math.max(1, Math.round(safeNum(base * safeNum(mul, 1), 1)));
}

/** 환생 포인트 공식: RP = floor(max(0, (R_max - R_th) / S_div) ^ p) */
export function prestigeGain(peakSector) {
  const r = Math.max(0, Math.floor(safeNum(peakSector, 0)));
  if (r < BALANCE.rebirthUnlockSector) return 0;
  const base = Math.max(0, (r - BALANCE.rpThreshold) / BALANCE.rpDivisor);
  const raw = Math.floor(Math.pow(base, BALANCE.rpExponent));
  return Math.max(0, safeNum(raw, 0));
}

/** 다음 RP 획득까지 남은 섹터 게이지 정보 (프로토콜 초기화 계측기용) */
export function nextRpSectorInfo(peakSector) {
  const r = Math.max(0, Math.floor(safeNum(peakSector, 0)));
  const curRp = prestigeGain(r);
  if (r < BALANCE.rebirthUnlockSector) {
    const target = BALANCE.rebirthUnlockSector;
    return {
      curRp: 0,
      nextRp: prestigeGain(target),
      nextSector: target,
      remainSectors: Math.max(1, target - r),
      progressFrac: clamp(r / target, 0, 1),
    };
  }
  const nextSector = r + 1;
  const nextRp = prestigeGain(nextSector);
  return {
    curRp,
    nextRp,
    nextSector,
    remainSectors: 1,
    progressFrac: clamp((r % 5) / 5 || 0.85, 0.15, 1),
  };
}

// ───────────────────────────────────────────────────────────── 독립 곱연산 버킷 계산 (전투/툴팁 공용)

/** 초과 치명 확률(100% 이상)을 치명타 배율로 전환한 유효 치명 스펙 반환 */
export function effectiveCritSpec(rawCrit, rawCritMult, overflowConv = BALANCE.critOverflowConv) {
  const pRaw = Math.max(0, safeNum(rawCrit, BALANCE.critBase));
  const mRaw = Math.max(1.1, safeNum(rawCritMult, BALANCE.critMultBase));
  const effChance = Math.min(1.0, pRaw);
  const overflow = Math.max(0, pRaw - 1.0);
  const effMult = mRaw + overflow * safeNum(overflowConv, BALANCE.critOverflowConv);
  const expectedMul = 1 + effChance * (effMult - 1);
  return { chance: effChance, overflow, mult: effMult, expectedMul };
}

/** 스택 배율 버킷 (소프트캡 적용): M_stack = softCap(1 + k * S_stack) */
export function effectiveStackMul(stacks, stackK = BALANCE.stackKBase) {
  const s = Math.max(0, safeNum(stacks, 0));
  const raw = 1 + Math.max(0, safeNum(stackK, BALANCE.stackKBase)) * s;
  return softCap(raw, BALANCE.stackSoftCap, BALANCE.stackSoftAlpha);
}

/** 오버킬 이월 피해 계산: D_carry = (D_hit - HP_remain) * p_overkill_eff * (d_decay ^ c) */
export function overkillCarryDamage(excessDmg, pOverkill, dDecay, chainIndex, nextMaxHp = Infinity) {
  const excess = Math.max(0, safeNum(excessDmg, 0));
  if (excess <= 0) return 0;
  const pEff = softCap(Math.max(0, safeNum(pOverkill, BALANCE.overkillRatioBase)), BALANCE.overkillRatioSoftCap, BALANCE.overkillRatioAlpha);
  const dEff = clamp(dDecay, 0.2, BALANCE.overkillDecayMax);
  const c = Math.max(0, Math.floor(safeNum(chainIndex, 0)));
  const raw = excess * pEff * Math.pow(dEff, c);
  const capped = Number.isFinite(nextMaxHp) ? Math.min(raw, nextMaxHp * BALANCE.overkillCarryHpCap) : raw;
  return Math.max(0, Math.floor(safeNum(capped, 0)));
}

/** 파괴 시 시간 연장 (소프트캡 적용) */
export function effectiveKillTimeBonus(rawBonus) {
  return softCap(Math.max(0, safeNum(rawBonus, 0)), BALANCE.killTimeSoftCap, BALANCE.killTimeSoftAlpha);
}

/** 제한 시간 계산 (기본 업그레이드 엄격 상한 + 전체 하드캡) */
export function runTimeMax(stats = {}) {
  const fromNodes = Math.min(
    BALANCE.runTimeBaseCap - BALANCE.runTimeBase,
    Math.max(0, safeNum(stats.timeLv, 0)) * BALANCE.runTimeNodeStep,
  );
  const bonus = safeNum(stats.timeBonus, 0) - safeNum(stats.timePenalty, 0);
  const total = BALANCE.runTimeBase + fromNodes + bonus;
  return clamp(Math.round(total * 10) / 10, 4.0, BALANCE.runTimeHardCap);
}

/** 유효 DPS 요약 (독립 곱연산 버킷 · 무쿨 연타 기준) */
export function computeEffectiveDps(stats = {}, avgStacks = 3) {
  const dBase = safeNum(BALANCE.basePower * safeNum(stats.powerMul, 1) * safeNum(stats.dmgMul, 1) * safeNum(stats.prestigeDmgMul, 1), BALANCE.basePower);
  const mPrecision = clamp(BALANCE.iaiMult + safeNum(stats.iaiBonus, 0), BALANCE.iaiMult, BALANCE.iaiMultCap);
  const crit = effectiveCritSpec(stats.crit, stats.critMult, stats.critOverflowConv || BALANCE.critOverflowConv);
  const mStack = effectiveStackMul(avgStacks, stats.stackK);
  const comboAvg = 1 + 0.15 + Math.min(0.35, Math.max(0, safeNum(stats.hasteLv, 0)) * 0.025);
  const hitRate = BALANCE.slashHitRateAssume;
  const nHit = Math.max(1, Math.floor(safeNum(stats.multiCut, 1)));
  const dps = safeNum(dBase * BALANCE.slashContactMul * mPrecision * crit.expectedMul * mStack * comboAvg * nHit * hitRate, 0);
  return {
    dBase, mPrecision, mCrit: crit.expectedMul, mStack, nHit, hitRate, comboAvg, dps,
  };
}

// ───────────────────────────────────────────────────────────── 일관된 단일 숫자 포매터 (K, M, B, T, Qa, Qi / 과학 표기)
const SUFFIXES = [
  [1e18, 'Qi'],
  [1e15, 'Qa'],
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];

export function fmt(n) {
  const v = safeNum(n, 0);
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs < 1000) return sign + Math.round(abs).toString();
  if (abs >= 1e21) return sign + abs.toExponential(2);
  for (const [div, suf] of SUFFIXES) {
    if (abs >= div) {
      const q = abs / div;
      const str = q >= 100 ? Math.round(q).toString()
        : q >= 10 ? q.toFixed(1).replace(/\.0$/, '')
          : q.toFixed(2).replace(/\.?0+$/, '');
      return sign + str + suf;
    }
  }
  return sign + Math.round(abs).toString();
}

export function fmtTime(sec) {
  return `${Math.max(0, safeNum(sec, 0)).toFixed(1)}초`;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
