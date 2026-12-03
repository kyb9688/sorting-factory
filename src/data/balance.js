// MONOLITH BREAKER — 수학 · 경제 · 밸런스 단일 진실 공급원 (Single Source of Truth)
//
// 모든 수치는 매직 넘버 대신 원본 수식과 파라미터 변수(BALANCE)로 선언한다.
// UI 툴팁 · 전투 연산 · 다중 구매 · 헤드리스 시뮬레이터가 모두 이 순수 함수를 공유한다.

export const SAVE_KEY = 'ssmonolith.steam.v2';
export const CACHE = '20261203v11';
export const VERSION = '8.2.0';

// ───────────────────────────────────────────────────────────── 핵심 밸런스 파라미터 테이블
export const BALANCE = {
  // 1) 섹터 내구도 곡선: HP(r) = HP_base * g_hp^(r-1) * M_boss(r)
  hpBase: 240,
  gHp: 1.40,                 // 권장 상한 1.40 (10섹터당 ~28.9배, 5/10 격벽 확실한 체감)
  bossMul5: 2.4,             // 5의 배수 소격벽 (2.0 ~ 3.0)
  bossMul10: 3.0,            // 10의 배수 대격벽 (2.0 ~ 3.0)

  // 2) 섹터 보상 곡선: Reward(r) = R_base * g_r^(r-1) * M_bossReward(r)
  rewardBase: 55,
  gReward: 1.24,             // g_r < g_hp, 비율 1.24/1.40 = 88.6% (권장 85~92%)
  bossRewardMul5: 1.5,
  bossRewardMul10: 2.2,

  // 3) 에너지 코어 지급 (격벽 돌파 / 첫 처치 / 고연쇄 오버킬)
  coreBasePerKill: 1,
  coreBarrier5Bonus: 3,
  coreBarrier10Bonus: 6,
  coreFirstPeakBonus: 2,
  coreOverkillThreshold: 2,
  coreOverkillBonus: 1,

  // 4) 기본 전투 스탯 & 독립 곱연산 버킷 파라미터
  basePower: 18,             // D_base 초기 절단력 (1판 3타에 섹터 1 해체)
  slashCdBase: 1.0,          // T_base (초)
  slashCdMin: 0.22,          // T_min 점근 하한선 (0.20s ~ 0.25s, 빠른 베기 손맛 유지)
  slashCdK: 0.28,            // 점근 감소 계수 k (T_cd = T_min + (T_base - T_min) / (1 + k*n))
  runeGcdBase: 2.0,          // 패턴 공통 글로벌 쿨다운(GCD) 기본 (초)
  runeGcdMin: 1.6,           // 패턴 공통 GCD 하한선 고정 (1.5s ~ 2.0s, 연속 패턴 도배 방지)
  runeGcdK: 0.18,            // 패턴 공통 GCD 점근 계수
  runeCdK: 0.22,             // 패턴 개별 쿨타임 점근 감소 계수 (개별 하한 4.0~8.0s)
  synergyMaxStacks: 10,      // 참격 -> 패턴 예열 최대 스택
  synergyDmgPerStack: 0.10,  // 예열 스택당 다음 패턴 피해 +10% (최대 +100%)
  synergyCdReduceSlash: 0.25,// 일반 참격 적중 시 패턴 잔여 쿨 -0.25초
  synergyCdReduceIai: 0.60,  // 중심 일섬 적중 시 패턴 잔여 쿨 -0.60초 (+예열 2스택)
  edgeMult: 0.45,            // M_precision 외곽 스침 (0.4 ~ 0.6)
  normalMult: 1.0,           // M_precision 일반 참격
  iaiMult: 1.60,             // M_precision 중심 일섬 기본 (1.5 ~ 3.0)
  iaiMultCap: 3.0,           // 중심 일섬 상한
  weakMult: 2.0,             // 약점 적중 기본 배율
  critBase: 0.10,            // P_crit 기본 10%
  critMultBase: 1.75,        // M_cdmg 기본 1.75배
  critOverflowConv: 1.5,     // 100% 초과 치명 확률 → 치명 배율 전환 계수
  stackKBase: 0.035,         // M_stack 기본 스택당 보너스 (1 + k * S_stack)
  stackSoftCap: 2.4,         // M_stack 소프트캡 임계값
  stackSoftAlpha: 0.48,      // M_stack 소프트캡 지수 감쇠 (0 < alpha < 1)

  // 5) 제한 시간 통제 & 파괴 시 시간 연장 (+t_kill)
  runTimeBase: 8.0,          // 기본 8.0초
  runTimeNodeStep: 1.0,      // 기본 시간 노드 레벨당 +1.0초
  runTimeBaseCap: 14.0,      // 기본 시간 업그레이드 엄격 상한
  runTimeHardCap: 22.0,      // 유물·환생 포함 절대 상한
  killTimeSoftCap: 1.6,      // 파괴 시 연장 시간 소프트캡 임계값 (초)
  killTimeSoftAlpha: 0.55,   // 파괴 시 연장 시간 감쇠 지수
  bannerGrace: 0.85,         // 시작 배너 유예(첫 참격 즉시 해제)

  // 6) 오버킬 이월 감쇠: D_carry = (D_hit - HP_remain) * p_overkill * (d_decay ^ c)
  overkillRatioBase: 0.50,   // p_overkill 기본 50%
  overkillRatioSoftCap: 1.2, // p_overkill 소프트캡
  overkillRatioAlpha: 0.55,
  overkillDecayBase: 0.66,   // d_decay 기본 연쇄 감쇠율 (< 1)
  overkillDecayMax: 0.88,    // d_decay 절대 상한 (< 1 보장)
  overkillMaxChain: 10,      // 무한 루프 안전 상한
  overkillCarryHpCap: 2.5,   // 다음 보스 최대 내구도 대비 이월 상한

  // 7) 환생 포인트(RP) 공식: RP = floor(max(0, (R_max - R_th) / S_div) ^ p)
  rebirthUnlockSector: 10,
  rpThreshold: 9,            // R_th: 섹터 10부터 RP 지급 개시
  rpDivisor: 0.30,           // S_div
  rpExponent: 1.65,          // p (1.5 ~ 2.0)

  // 8) 기타 엔진 상수
  startStacks: 2,
  relicDrawBase: 8,
  relicDrawGrowth: 1.28,
  relicSlotBase: 3,
  relicSlotMaxBuys: 3,
  relicSlotBaseCost: 35,
  relicSlotGrowth: 2.1,
  breakHold: 0.36,
  overkillHold: 0.10,        // 연쇄 파괴 큐 순차 간격 (80ms ~ 120ms)
  overkillStepInterval: 0.10,
  inputBufferTtl: 1.4,       // 섹터 전환/연쇄 중 패턴 입력 버퍼 유지 시간 (초)
  endHold: 0.65,
  sealLife: 3.6,
  minStroke: 36,
  popupMinFrac: 0.008,
  popupScaleFrac: 0.14,
  autoCutterBaseInterval: 2.4,
  autoCutterMinInterval: 0.55,
  autoCutterK: 0.55,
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

// ───────────────────────────────────────────────────────────── 3.3 점근선 · 소프트캡 · O(1) 등비수열 다중구매

/** 점근선 쿨타임 공식: T_cd(n) = T_min + (T_base - T_min) / (1 + k * n) */
export function asymptoticCooldown(level, tBase = BALANCE.slashCdBase, tMin = BALANCE.slashCdMin, k = BALANCE.slashCdK) {
  const n = Math.max(0, safeNum(level, 0));
  const val = tMin + (tBase - tMin) / (1 + Math.max(0, k) * n);
  return clamp(val, tMin, Math.max(tBase, tMin));
}

/** 패턴 개별 쿨타임 (점근선 하한 4.0~8.0s 엄격 보장) */
export function effectivePatternCooldown(cdBase, cdMin, cdLv = 0, cdMul = 1) {
  const base = Math.max(cdMin, safeNum(cdBase, 5.5));
  const minCap = Math.max(4.0, safeNum(cdMin, 4.0));
  const asym = asymptoticCooldown(cdLv, base, minCap, BALANCE.runeCdK);
  return Math.max(minCap, safeNum(asym * safeNum(cdMul, 1), base));
}

/** 패턴 공통 글로벌 쿨다운(GCD) (1.6s ~ 2.0s 엄격 고정) */
export function effectivePatternGcd(cdLv = 0) {
  return Math.max(
    BALANCE.runeGcdMin,
    asymptoticCooldown(cdLv, BALANCE.runeGcdBase, BALANCE.runeGcdMin, BALANCE.runeGcdK),
  );
}

/** 소프트캡 감쇠 공식: v <= v_cap ? v : v_cap * (v / v_cap)^alpha */
export function softCap(value, cap, alpha) {
  const v = safeNum(value, 0);
  if (v <= 0 || cap <= 0) return Math.max(0, v);
  if (v <= cap) return v;
  const a = clamp(alpha, 0.05, 0.99);
  return safeNum(cap * Math.pow(v / cap, a), cap);
}

/** 단발 업그레이드 비용: Cost(n) = C_base * (g_c ^ n) */
export function levelCost(cBase, growth, level) {
  const n = Math.max(0, Math.floor(safeNum(level, 0)));
  const raw = safeNum(cBase, 1) * Math.pow(Math.max(1.0001, safeNum(growth, 1.5)), n);
  return Math.max(1, Math.ceil(safeNum(raw, 1)));
}

/** O(1) 등비수열 N개 다중 구매 총비용 (반복문 금지):
 *  Cost(k, N) = C_0 * (r^k) * ((r^N - 1) / (r - 1)) */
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

/** O(1) 등비수열 최대 구매 가능 개수 (반복문 금지):
 *  N_max = floor(log_r((M * (r - 1)) / (C_0 * r^k) + 1)) */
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
  // IEEE-754 ceil 경계 1회 보정 (O(1))
  if (n < rem && bulkCost(c0, r, k, n + 1) <= M) n += 1;
  if (n > 0 && bulkCost(c0, r, k, n) > M) n -= 1;
  return Math.max(0, n);
}

// ───────────────────────────────────────────────────────────── 3.1 섹터 곡선 (내구도 · 자금 · 코어 · RP)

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

// ───────────────────────────────────────────────────────────── 3.2 독립 곱연산 버킷 계산 (전투/툴팁 공용)

/** 초과 치명 확률(100% 이상)을 치명타 배율로 전환한 유효 치명 스펙 반환 */
export function effectiveCritSpec(rawCrit, rawCritMult) {
  const pRaw = Math.max(0, safeNum(rawCrit, BALANCE.critBase));
  const mRaw = Math.max(1.1, safeNum(rawCritMult, BALANCE.critMultBase));
  const effChance = Math.min(1.0, pRaw);
  const overflow = Math.max(0, pRaw - 1.0);
  const effMult = mRaw + overflow * BALANCE.critOverflowConv;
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

/** 유효 DPS 요약 (독립 곱연산 6버킷):
 *  DPS_eff = D_base * M_precision * M_crit * M_stack * M_glyph_factor * (N_hit / T_cd) */
export function computeEffectiveDps(stats = {}, avgStacks = 3) {
  const dBase = safeNum(BALANCE.basePower * safeNum(stats.powerMul, 1) * safeNum(stats.dmgMul, 1) * safeNum(stats.prestigeDmgMul, 1), BALANCE.basePower);
  const mPrecision = clamp(BALANCE.iaiMult + safeNum(stats.iaiBonus, 0), BALANCE.iaiMult, BALANCE.iaiMultCap);
  const crit = effectiveCritSpec(stats.crit, stats.critMult);
  const mStack = effectiveStackMul(avgStacks, stats.stackK);
  const tCd = Math.max(
    BALANCE.slashCdMin,
    asymptoticCooldown(stats.hasteLv || 0) * safeNum(stats.slashCdMul, 1),
  );
  const nHit = Math.max(1, Math.floor(safeNum(stats.multiCut, 1)));
  const dps = safeNum(dBase * mPrecision * crit.expectedMul * mStack * (nHit / tCd), 0);
  return {
    dBase, mPrecision, mCrit: crit.expectedMul, mStack, nHit, tCd, dps,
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
