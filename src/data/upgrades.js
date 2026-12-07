// MONOLITH BREAKER — v8.3 데이터 주도 테이블 (3중 재화 1:1 분리 · 24 방사형 회로 · 12 유물 · 7 환생 특성 · 4 시련)
//
// 1:1 재화 분리 (#4):
//  · 해체 기술 회로 (STARS 24노드)      = 100% 가공 자금(gold) 전용
//  · 패턴 강화 + 오파츠 장비(RELICS 12종) = 100% 에너지 코어(cores) 전용
//  · 프로토콜 초기화(PRESTIGE_TRAITS 7종) = 100% 환생 포인트(RP) 전용

import {
  BALANCE, levelCost, bulkCost, maxAffordableCount,
  asymptoticCooldown, effectiveKillTimeBonus, effectiveCritSpec, softCap,
  targetMaxHp, safeNum, fmt,
} from './balance.js?v=20261207v40';

// ───────────────────────────────────────────────────────────── 1) 마인드맵 방사형 해체 기술 회로 (24노드 · 100% 가공 자금)
// 중앙 코어(50, 50)에서 4방향으로 뻗어나가는 Nodebuster 스타일 방사형 배치 (스탯:질적 ≈ 3:1)
export const CIRCUIT_AXES = [
  { id: 'north', kr: '북 · 절단·정밀',   x: 50, y: 3,  color: '#00e5ff' },
  { id: 'east',  kr: '동 · 치명·약점',   x: 97, y: 16, color: '#ff6b00' },
  { id: 'west',  kr: '서 · 패턴·오버킬', x: 3,  y: 16, color: '#7ceaff' },
  { id: 'south', kr: '남 · 자금·시간',   x: 50, y: 97, color: '#ffb020' },
];

export const STARS = [
  // ── 중앙 코어 (1노드): 1판 직후 즉시 구매 가능 (cost=35)
  {
    id: 'power', axis: 'core', kind: 'stat', x: 50, y: 50, kr: '중앙 절단 코어', icon: 'core',
    currency: 'gold', bucket: 'D_base', max: 20, cost: 22, growth: 1.56, req: null,
    role: '모든 해체 회로의 기점 · 기본 절단력 강화',
    effect: (l) => `기본 절단력 ×${(1 + 0.16 * l).toFixed(2)}`,
    apply: (s, l) => { s.powerMul *= 1 + 0.16 * l; },
  },

  // ══════════════════ 북쪽 (절단 · 정밀 — 6노드: 스탯 4 / 질적 2) ══════════════════
  {
    id: 'n_power1', axis: 'north', kind: 'stat', x: 50, y: 33, kr: '고출력 칼날', icon: 'blade',
    currency: 'gold', bucket: 'D_base', max: 18, cost: 55, growth: 1.58, req: { id: 'power', lv: 1 },
    role: '기본 절단력 증폭 (5레벨마다 구간 ×1.20)',
    effect: (l) => `칼날 출력 ×${((1 + 0.15 * l) * Math.pow(1.20, Math.floor(l / 5))).toFixed(2)}`,
    apply: (s, l) => { s.powerMul *= (1 + 0.15 * l) * Math.pow(1.20, Math.floor(l / 5)); },
  },
  {
    id: 'n_haste', axis: 'north', kind: 'stat', x: 37, y: 26, kr: '연속 참격 콤보', icon: 'accel',
    currency: 'gold', bucket: 'M_combo', max: 14, cost: 75, growth: 1.56, req: { id: 'n_power1', lv: 1 },
    role: '연속 참격 콤보 배율 강화 (레벨당 +2.5%, 최대 +35%)',
    effect: (l) => `연속 콤보 +${(l * 2.5).toFixed(1)}%`,
    apply: (s, l) => { s.hasteLv += l; s.comboBonus = (s.comboBonus || 0) + l * 0.025; },
  },
  {
    id: 'n_iai', axis: 'north', kind: 'stat', x: 63, y: 26, kr: '중심 일섬 보정', icon: 'crosshair',
    currency: 'gold', bucket: 'M_precision', max: 12, cost: 85, growth: 1.56, req: { id: 'n_power1', lv: 1 },
    role: '중심 관통 일섬 배율 강화 (상한 3.4배)',
    effect: (l) => `일섬 ×${Math.min(BALANCE.iaiMultCap, BALANCE.iaiMult + l * 0.15).toFixed(2)}`,
    apply: (s, l) => { s.iaiBonus += 0.15 * l; },
  },
  {
    id: 'n_iai_width', axis: 'north', kind: 'qual', x: 67, y: 14, kr: '중심 판정 확장 · 일섬 (보스 중심 관통)', icon: 'wave',
    currency: 'gold', bucket: 'M_precision', max: 5, cost: 280, growth: 2.15, req: { id: 'n_iai', lv: 2 },
    role: '[특수] 보스 중심을 관통하는 일섬 판정 폭과 절단 범위 대폭 확장',
    effect: (l) => `일섬 판정폭 +${l * 4}% · 절단 범위 +${l * 6}%`,
    apply: (s, l) => { s.iaiCenterBonus += 0.04 * l; s.rangeMul *= 1 + 0.06 * l; },
  },
  {
    id: 'n_multicut', axis: 'north', kind: 'qual', x: 33, y: 14, kr: '다중 위상 절단', icon: 'multicut',
    currency: 'gold', bucket: 'N_hit', max: 3, cost: 950, growth: 3.4, req: { id: 'n_haste', lv: 3 },
    role: '[특수] 1회 참격 시 다중 위상 타격 발동',
    effect: (l) => `회당 타격 ${1 + l}회 (×${1 + l})`,
    apply: (s, l) => { s.multiCut += l; },
  },
  {
    id: 'n_power2', axis: 'north', kind: 'stat', x: 50, y: 14, kr: '초월 절단 출력', icon: 'blade',
    currency: 'gold', bucket: 'D_base', max: 20, cost: 720, growth: 1.66, req: { id: 'n_power1', lv: 4 },
    role: '고섹터 격벽 돌파용 독립 출력 곱연산 증폭',
    effect: (l) => `초월 출력 ×${Math.pow(1.22, l).toFixed(2)}`,
    apply: (s, l) => { s.dmgMul *= Math.pow(1.22, l); },
  },

  // ══════════════════ 동쪽 (치명 · 약점 — 6노드: 스탯 3 / 질적 3) ══════════════════
  {
    id: 'e_weak_unlock', axis: 'east', kind: 'qual', x: 64, y: 50, kr: '약점 탐지 해금', icon: 'crosshair',
    currency: 'gold', bucket: 'M_precision', max: 6, cost: 65, growth: 1.85, req: { id: 'power', lv: 1 },
    role: '[특수] 약점 노출 해금 (0% → 6% 시작) 및 동시 약점 수 확장',
    effect: (l) => l <= 0 ? '미해금 (0%)' : `약점 확률 ${Math.round((BALANCE.weakChanceUnlock + (l - 1) * 0.025) * 100)}% · 최대 ${Math.min(4, 1 + Math.floor(l / 2))}개`,
    apply: (s, l) => {
      if (l > 0) {
        s.weakChance += BALANCE.weakChanceUnlock + (l - 1) * 0.025;
        s.weakMax += Math.min(4, 1 + Math.floor(l / 2));
      }
    },
  },
  {
    id: 'e_crit_chance', axis: 'east', kind: 'stat', x: 75, y: 40, kr: '급소 정밀 조준', icon: 'crit',
    currency: 'gold', bucket: 'M_crit', max: 15, cost: 110, growth: 1.60, req: { id: 'e_weak_unlock', lv: 1 },
    role: '기본 치명타 확률(5%)을 단계적으로 상승',
    effect: (l) => `치명 확률 +${l * 4}% (기본 ${5 + l * 4}%)`,
    apply: (s, l) => { s.crit += 0.04 * l; },
  },
  {
    id: 'e_weak_mult', axis: 'east', kind: 'stat', x: 75, y: 60, kr: '약점 관통 증폭', icon: 'crosshair',
    currency: 'gold', bucket: 'M_precision', max: 10, cost: 135, growth: 1.62, req: { id: 'e_weak_unlock', lv: 1 },
    role: '약점 관통 시 피해 배율 및 추가 노출 확률 상승',
    effect: (l) => `약점 ×${(BALANCE.weakMult + l * 0.35).toFixed(2)} · 확률 +${l * 1.5}%`,
    apply: (s, l) => { s.weakMult += 0.35 * l; s.weakChance += 0.015 * l; },
  },
  {
    id: 'e_crit_mult', axis: 'east', kind: 'stat', x: 87, y: 36, kr: '치명 증폭 코어', icon: 'crit',
    currency: 'gold', bucket: 'M_crit', max: 12, cost: 240, growth: 1.64, req: { id: 'e_crit_chance', lv: 2 },
    role: '치명타 피해 배율(기본 1.5x) 대폭 강화',
    effect: (l) => `치명 배율 +${(l * 0.22).toFixed(2)}x`,
    apply: (s, l) => { s.critMult += 0.22 * l; },
  },
  {
    id: 'e_crit_burst', axis: 'east', kind: 'qual', x: 88, y: 50, kr: '치명 연쇄 파동', icon: 'lightning',
    currency: 'gold', bucket: 'M_crit', max: 5, cost: 680, growth: 2.35, req: { id: 'e_crit_chance', lv: 3 },
    role: '[특수] 치명타 적중 시 충격파 추가 피해 + 확률적 추가 스택',
    effect: (l) => `치명 충격파 +${l * 18}% · 추가스택 ${l * 12}%`,
    apply: (s, l) => { s.critBurstMul += 0.18 * l; s.extraStackChance += 0.12 * l; },
  },
  {
    id: 'e_weak_chain', axis: 'east', kind: 'qual', x: 87, y: 64, kr: '약점 연쇄 공명', icon: 'chain',
    currency: 'gold', bucket: 'M_precision', max: 5, cost: 620, growth: 2.3, req: { id: 'e_weak_mult', lv: 2 },
    role: '[특수] 약점 관통 시 즉시 새 약점 생성 확률 & 스킬 충전 +1',
    effect: (l) => `연쇄 약점 ${Math.min(100, l * 20)}% · 약점 충전 +${l}`,
    apply: (s, l) => { s.weakChainChance += 0.20 * l; s.weakSynergyAdd += l; },
  },

  // ══════════════════ 서쪽 (패턴 · 오버킬 — 6노드: 스탯 4 / 질적 2) ══════════════════
  {
    id: 'w_overkill_ratio', axis: 'west', kind: 'stat', x: 36, y: 50, kr: '초과 피해 전이', icon: 'chain',
    currency: 'gold', bucket: 'Overkill', max: 10, cost: 70, growth: 1.62, req: { id: 'power', lv: 1 },
    role: '처치 후 남는 초과 피해를 다음 섹터로 전달',
    effect: (l) => {
      const pct = Math.round(softCap(BALANCE.overkillRatioBase + l * 0.10, BALANCE.overkillRatioSoftCap, BALANCE.overkillRatioAlpha) * 100);
      return `초과 피해 전이 ${pct}%`;
    },
    apply: (s, l) => { s.overkillRatio += l * 0.10; },
  },
  {
    id: 'w_synergy', axis: 'west', kind: 'qual', x: 25, y: 40, kr: '스킬 충전 시너지', icon: 'wave',
    currency: 'gold', bucket: 'M_glyph', max: 8, cost: 120, growth: 1.68, req: { id: 'w_overkill_ratio', lv: 1 },
    role: '[특수] 참격→패턴 스킬 충전 피해 증폭 & 일섬 쿨감 효율 강화',
    effect: (l) => `스킬 충전 +${(10 + l * 3)}%/스택 · 쿨감 +${l * 10}%`,
    apply: (s, l) => { s.synergyBonus += 0.03 * l; s.synergyCdMul *= 1 + 0.10 * l; },
  },
  {
    id: 'w_overkill_decay', axis: 'west', kind: 'stat', x: 25, y: 60, kr: '연쇄 감쇠 완화', icon: 'accel',
    currency: 'gold', bucket: 'Overkill', max: 8, cost: 145, growth: 1.68, req: { id: 'w_overkill_ratio', lv: 1 },
    role: '오버킬 다중 연쇄 시 단계별 감쇠율 완화',
    effect: (l) => `연쇄 유지율 ${Math.round(Math.min(BALANCE.overkillDecayMax, BALANCE.overkillDecayBase + l * 0.03) * 100)}%`,
    apply: (s, l) => { s.overkillDecay += l * 0.03; },
  },
  {
    id: 'w_rune_amp', axis: 'west', kind: 'stat', x: 13, y: 36, kr: '패턴 출력 공명', icon: 'star',
    currency: 'gold', bucket: 'M_glyph', max: 12, cost: 220, growth: 1.65, req: { id: 'w_synergy', lv: 2 },
    role: '패턴 해체 알고리즘 4종 위력 증폭 + 점근 쿨감',
    effect: (l) => `패턴 ×${(1 + l * 0.24).toFixed(2)}`,
    apply: (s, l) => { s.runeMul *= 1 + 0.24 * l; s.runeCdLv += l * 0.5; },
  },
  {
    id: 'w_stack_amp', axis: 'west', kind: 'stat', x: 12, y: 50, kr: '리듬 공명 가속', icon: 'wave',
    currency: 'gold', bucket: 'M_stack', max: 10, cost: 260, growth: 1.64, req: { id: 'w_synergy', lv: 2 },
    role: '누적 참격 스택당 추가 피해 배율 강화',
    effect: (l) => `스택당 +${((BALANCE.stackKBase + l * 0.018) * 100).toFixed(1)}%`,
    apply: (s, l) => { s.stackK += l * 0.018; },
  },
  {
    id: 'w_auto_cutter', axis: 'west', kind: 'qual', x: 13, y: 64, kr: '궤도 절단 드론', icon: 'cog',
    currency: 'gold', bucket: 'Automation', max: 5, cost: 160, growth: 2.2, req: { id: 'w_overkill_ratio', lv: 1 },
    role: '[특수] 3D 위성 칼날(1~9기)이 공전하며 자동 절단 · 손목 피로 대폭 완화',
    effect: (l) => {
      if (l <= 0) return '비활성';
      const cnt = [0, 1, 2, 4, 6, 9][Math.min(5, l)] || 9;
      return `${cnt}기 공전 · ${asymptoticCooldown(l - 1, BALANCE.orbitalFireBase, BALANCE.orbitalFireMin, BALANCE.orbitalFireK).toFixed(2)}초마다 급강하`;
    },
    apply: (s, l) => { s.autoCutterLv += l; s.orbitalLv += l; },
  },

  // ══════════════════ 남쪽 (자금 · 시간 · 편의 — 5노드: 스탯 3 / 질적 2) ══════════════════
  {
    id: 's_greed', axis: 'south', kind: 'stat', x: 50, y: 67, kr: '가공 자금 회수', icon: 'credit',
    currency: 'gold', bucket: 'Economy', max: 14, cost: 48, growth: 1.56, req: { id: 'power', lv: 1 },
    role: '섹터 돌파 가공 자금(Credit) 획득 배율 강화',
    effect: (l) => `가공 자금 ×${(1 + l * 0.22).toFixed(2)}`,
    apply: (s, l) => { s.goldMul *= 1 + 0.22 * l; },
  },
  {
    id: 's_time', axis: 'south', kind: 'stat', x: 37, y: 74, kr: '격리 시간 연장', icon: 'clock',
    currency: 'gold', bucket: 'Time', max: 7, cost: 75, growth: 1.66, req: { id: 's_greed', lv: 1 },
    role: '기본 제한시간(8초) 연장 (기본 상한 14.0초)',
    effect: (l) => `기본 시간 +${Math.min(6, l * BALANCE.runTimeNodeStep).toFixed(1)}초`,
    apply: (s, l) => { s.timeLv += l; },
  },
  {
    id: 's_first_strike', axis: 'south', kind: 'qual', x: 63, y: 74, kr: '선제 일격 보정', icon: 'blade',
    currency: 'gold', bucket: 'M_precision', max: 6, cost: 130, growth: 1.75, req: { id: 's_greed', lv: 1 },
    role: '[특수] 새 모노리스 출현 첫 타격 피해 대폭 증폭',
    effect: (l) => `첫 타격 ×${(1 + l * 0.25).toFixed(2)}`,
    apply: (s, l) => { s.firstHitBonus += l * 0.25; },
  },
  {
    id: 's_kill_time', axis: 'south', kind: 'qual', x: 35, y: 86, kr: '파괴 시간 환원', icon: 'hourglass',
    currency: 'gold', bucket: 'Time_Kill', max: 6, cost: 340, growth: 2.15, req: { id: 's_time', lv: 2 },
    role: '[특수] 직접 처치 시 잔여 시간 소폭 연장 (런당 최대 +3.0초)',
    effect: (l) => `직접 처치 +${effectiveKillTimeBonus(l * 0.14).toFixed(2)}초`,
    apply: (s, l) => { s.killTimeBonus += l * 0.14; },
  },
  {
    id: 's_boss_bounty', axis: 'south', kind: 'stat', x: 65, y: 86, kr: '격벽 현상금 회수', icon: 'credit',
    currency: 'gold', bucket: 'Economy', max: 8, cost: 260, growth: 1.72, req: { id: 's_first_strike', lv: 1 },
    role: '5/10 격벽 자금 배율 강화 + 시작 참격 스택 증가',
    effect: (l) => `격벽 자금 ×${(1 + l * 0.28).toFixed(2)} · 시작 스택 +${Math.floor(l / 2)}`,
    apply: (s, l) => { s.bossGoldMul *= 1 + 0.28 * l; s.startStackBonus += Math.floor(l / 2); },
  },
];
export const STAR_BY_ID = Object.fromEntries(STARS.map((n) => [n.id, n]));

// 구 세이브 호환 매핑 (v8.1/v8.2 → v8.3 24방사형 회로)
export const LEGACY_STAR_MAP = {
  power: 'power',
  haste1: 'n_haste',
  stack_amp: 'w_stack_amp',
  multicut: 'n_multicut',
  iai: 'n_iai',
  overkill: 'w_overkill_ratio',
  auto_cutter: 'w_auto_cutter',
  weak_reveal: 'e_weak_unlock',
  crit: 'e_crit_chance',
  rune_amp: 'w_rune_amp',
  time1: 's_time',
  greed: 's_greed',
  kill_time: 's_kill_time',
  power2: 'n_power2',
};

export function starUnlocked(node, stars = {}) {
  if (!node || !node.req) return true;
  if (((stars && stars[node.id]) || 0) > 0) return true;
  return ((stars && stars[node.req.id]) || 0) >= node.req.lv;
}

export function starReqText(node) {
  if (!node || !node.req) return '';
  const p = STAR_BY_ID[node.req.id];
  return `${p ? p.kr : node.req.id} Lv.${node.req.lv} 달성 시 해금`;
}

export function starCost(node, level) {
  return levelCost(node.cost, node.growth, level);
}

/** O(1) 다중 구매 계산 */
export function starBulkPlan(node, curLevel, budget, mode = 'x1') {
  if (!node) return { count: 0, cost: 0, nextLevel: curLevel };
  const remain = Math.max(0, node.max - curLevel);
  if (remain <= 0) return { count: 0, cost: 0, nextLevel: curLevel };

  let count = 0;
  if (mode === 'max') {
    count = maxAffordableCount(node.cost, node.growth, curLevel, budget, remain);
    if (count === 0) {
      return { count: 0, cost: bulkCost(node.cost, node.growth, curLevel, 1), previewCount: 1, nextLevel: curLevel + 1 };
    }
  } else {
    const want = mode === 'x10' ? 10 : 1;
    count = Math.min(remain, want);
  }
  const cost = bulkCost(node.cost, node.growth, curLevel, count);
  return { count, cost, previewCount: count, nextLevel: curLevel + count };
}

/** 패턴 알고리즘 코어 강화 비용 (100% 에너지 코어 전용) */
export function patternUpgradeCost(tierIdx = 0, curLevel = 0) {
  const base = BALANCE.patternUpgradeBaseCost * (1 + tierIdx * 0.55);
  return levelCost(base, BALANCE.patternUpgradeGrowth, curLevel);
}

// 패턴별 특화 강화 3종 (#7: 위력 / 쿨타임 / 특화 부가효과 — 100% 에너지 코어 전용)
export const PATTERN_SPECS = {
  vcut: [
    { key: 'power',   kr: '위상 출력 증폭', max: 5, baseCost: 10, growth: 1.85, desc: (l) => `피해 +${l * 25}%` },
    { key: 'cd',      kr: '냉각 회로 가속', max: 5, baseCost: 12, growth: 1.90, desc: (l) => `개별 쿨 Lv.${l} 단축` },
    { key: 'special', kr: '격리 동결 연장', max: 4, baseCost: 14, growth: 2.05, desc: (l) => `동결 ${(1.5 + l * 0.35).toFixed(2)}초` },
  ],
  zslash: [
    { key: 'power',   kr: '위상 출력 증폭', max: 5, baseCost: 15, growth: 1.85, desc: (l) => `피해 +${l * 25}%` },
    { key: 'cd',      kr: '냉각 회로 가속', max: 5, baseCost: 18, growth: 1.90, desc: (l) => `개별 쿨 Lv.${l} 단축` },
    { key: 'special', kr: '지그재그 연쇄 확장', max: 4, baseCost: 22, growth: 2.10, desc: (l) => `${3 + l}연타 · 보호막 ×${(2.5 + l * 0.5).toFixed(1)}` },
  ],
  tristrike: [
    { key: 'power',   kr: '위상 출력 증폭', max: 5, baseCost: 22, growth: 1.85, desc: (l) => `피해 +${l * 25}%` },
    { key: 'cd',      kr: '냉각 회로 가속', max: 5, baseCost: 26, growth: 1.90, desc: (l) => `개별 쿨 Lv.${l} 단축` },
    { key: 'special', kr: '약점 강제 개방', max: 4, baseCost: 30, growth: 2.10, desc: (l) => `약점 ${2 + l}개 탐지 · 피해 +${l * 15}%` },
  ],
  timecross: [
    { key: 'power',   kr: '초신성 출력 증폭', max: 5, baseCost: 32, growth: 1.90, desc: (l) => `피해 +${l * 30}%` },
    { key: 'cd',      kr: '냉각 회로 가속',   max: 5, baseCost: 36, growth: 1.95, desc: (l) => `개별 쿨 Lv.${l} 단축` },
    { key: 'special', kr: '초신성 수확 증폭', max: 4, baseCost: 42, growth: 2.15, desc: (l) => `보상 +${50 + l * 25}% · 동결 ${(2.0 + l * 0.35).toFixed(2)}초` },
  ],
};

export function patternSpecCost(skillId, specKey, curLevel = 0) {
  const list = PATTERN_SPECS[skillId] || [];
  const item = list.find((x) => x.key === specKey);
  if (!item || curLevel >= item.max) return Infinity;
  return levelCost(item.baseCost, item.growth, curLevel);
}

// ───────────────────────────────────────────────────────────── 2) 프로토콜 초기화(환생) 7종 (100% RP 전용 · #11)
export const PRESTIGE_BRANCHES = [
  { id: 'accel', kr: '출력 · 돌파',   sub: '전역 배수 · 침투 스킵 · 고속 즉사', color: '#00e5ff', icon: 'blade' },
  { id: 'yield', kr: '수율 · 장비',   sub: '코어 수율 · 유물 슬롯 확장',       color: '#ff6b00', icon: 'core' },
  { id: 'limit', kr: '한계 · 템포',   sub: '치명/약점 한계 돌파 · 초기 프리셋', color: '#ffb020', icon: 'reset' },
];

export const PRESTIGE_TRAITS = [
  // 1. 출력 가속 (유지)
  {
    id: 'pt_power', branch: 'accel', tier: 1, kr: '출력 가속', max: 12, cost: 8, growth: 1.75, req: null,
    desc: (l) => `전역 절단력 ×${Math.pow(1.45, l).toFixed(2)}`,
    apply: (s, l) => { s.prestigeDmgMul *= Math.pow(1.45, l); },
  },
  // 2. 초기 침투 섹터 (2번 교체 — 이전 최고 섹터 비례 초반 섹터 스킵)
  {
    id: 'pt_sector_skip', branch: 'accel', tier: 2, kr: '초기 침투 섹터', max: 6, cost: 16, growth: 1.95, req: { id: 'pt_power', lv: 1 },
    desc: (l) => `이전 최고 섹터의 ${l * 10}% (최소 +${l * 2}) 스킵 출격`,
    apply: (s, l) => { s.startSectorRatio += l * 0.10; s.startSectorSkip += l * 2; },
  },
  // 4. 고속 해체 임계치 (신규 — 기본 절단력 대비 일정 비율 이하 내구도 즉시 파쇄)
  {
    id: 'pt_instant_break', branch: 'accel', tier: 3, kr: '고속 해체 임계치', max: 5, cost: 48, growth: 2.25, req: { id: 'pt_sector_skip', lv: 1 },
    desc: (l) => `내구도가 절단력 ×${(l * 2.5).toFixed(1)} 이하인 하위 모노리스 즉시 파쇄`,
    apply: (s, l) => { s.instantBreakRatio += l * 2.5; },
  },

  // 3. 에너지 코어 수율 증폭 (3번 교체 — 격벽·오버킬 코어 획득 배율 증가)
  {
    id: 'pt_core_yield', branch: 'yield', tier: 1, kr: '에너지 코어 수율 증폭', max: 10, cost: 10, growth: 1.85, req: null,
    desc: (l) => `격벽·오버킬 포함 에너지 코어 획득 ×${(1 + l * 0.45).toFixed(2)}`,
    apply: (s, l) => { s.coreMul *= 1 + 0.45 * l; },
  },
  // 5. 오파츠 슬롯 확장 (신규 — 동시 장착 가능한 유물 슬롯 영구 증가)
  {
    id: 'pt_relic_slot', branch: 'yield', tier: 2, kr: '오파츠 슬롯 확장', max: 3, cost: 35, growth: 2.55, req: { id: 'pt_core_yield', lv: 1 },
    desc: (l) => `오파츠 장비 동시 장착 슬롯 영구 +${l}칸`,
    apply: (s, l) => { s.prestigeRelicSlots += l; },
  },

  // 6. 한계 돌파 (신규 — 치명타 100% 초과 전환 계수 증가 & 약점 노출 상한 확장)
  {
    id: 'pt_limit_break', branch: 'limit', tier: 1, kr: '한계 돌파', max: 6, cost: 22, growth: 2.1, req: null,
    desc: (l) => `초과 치명 전환 ×${(BALANCE.critOverflowConv + l * 0.45).toFixed(2)} · 약점 상한 +${l * 8}%`,
    apply: (s, l) => { s.critOverflowConv += l * 0.45; s.weakCapBonus += l * 0.08; },
  },
  // 7. 회로 초기 자금 & 프리셋 유지 (신규 — 환생 직후 템포 가속)
  {
    id: 'pt_start_fund', branch: 'limit', tier: 2, kr: '초기 자금 & 프리셋 유지', max: 6, cost: 28, growth: 2.1, req: { id: 'pt_limit_break', lv: 1 },
    desc: (l) => `환생 시 자금 +${fmt(l * 450)} · 핵심 회로 Lv.${l} 프리셋 자동 유지`,
    apply: (s, l) => { s.rebirthStartGold += l * 450; s.rebirthPresetLv += l; },
  },
  // 8. 자동 집속 열선 레이저 (3D 설비 부활)
  {
    id: 'pt_thermal_beam', branch: 'limit', tier: 3, kr: '자동 집속 열선 레이저', max: 3, cost: 36, growth: 2.2, req: { id: 'pt_power', lv: 1 },
    desc: (l) => `주기적 고열 플라즈마 빔 조사 (보호막 1.8x · 열선 피해 ×${(1 + (l - 1) * 0.45).toFixed(2)})`,
    apply: (s, l) => { s.thermalBeamLv += l; },
  },
];
export const PRESTIGE_TRAIT_BY_ID = Object.fromEntries(PRESTIGE_TRAITS.map((t) => [t.id, t]));

export const LEGACY_PRESTIGE_MAP = {
  ss_rune: 'pt_power',
  ss_weak: 'pt_limit_break',
  ss_apex: 'pt_instant_break',
  bz_cd: 'pt_sector_skip',
  bz_overkill: 'pt_instant_break',
  bz_frenzy: 'pt_power',
  gr_gold: 'pt_core_yield',
  gr_relic: 'pt_start_fund',
  gr_core: 'pt_relic_slot',
};

export function prestigeTraitCost(trait, level) {
  return levelCost(trait.cost, trait.growth, level);
}

export function prestigeTraitUnlocked(trait, owned = {}) {
  if (!trait || !trait.req) return true;
  return ((owned && owned[trait.req.id]) || 0) >= trait.req.lv;
}

// ───────────────────────────────────────────────────────────── 3) 오파츠 유물(장비) 12종 (100% 에너지 코어 전용 · #9)
export const RELIC_LEVEL_COPIES = [0, 1, 3, 6, 10, 15];
export function relicLevelFromCopies(copies) {
  const c = Math.max(0, Math.floor(safeNum(copies, 0)));
  let lv = 0;
  for (let i = 1; i < RELIC_LEVEL_COPIES.length; i++) if (c >= RELIC_LEVEL_COPIES[i]) lv = i;
  return lv;
}
export function relicNextThreshold(copies) {
  const c = Math.max(0, Math.floor(safeNum(copies, 0)));
  for (let i = 1; i < RELIC_LEVEL_COPIES.length; i++) if (c < RELIC_LEVEL_COPIES[i]) return RELIC_LEVEL_COPIES[i];
  return null;
}

export const RELICS = [
  {
    id: 'hourglass', kr: '균열의 모래시계', icon: './assets/icons/relics/relic_fracture_hourglass.png', cut: './assets/icons/relics/cut/relic_fracture_hourglass.png', glyph: 'hourglass',
    tag: '약점 · 시간',
    effect: (lv) => `약점 관통 시 남은 시간 +${(0.35 + lv * 0.15).toFixed(2)}초 (런당 상한 2.5초)`,
    demerit: (lv) => lv >= 2 ? `디메리트: 초기 제한시간 -${((lv - 1) * 0.5).toFixed(1)}초` : 'Lv.2부터 초기 제한시간 소폭 감소',
    apply: (s, lv) => {
      s.relicFlags.weakTime = (s.relicFlags.weakTime || 0) + (0.35 + lv * 0.15);
      if (lv >= 2) s.timePenalty += (lv - 1) * 0.5;
    },
  },
  {
    id: 'abyss_eye', kr: '심연의 눈', icon: './assets/icons/relics/relic_abyssal_eye.png', cut: './assets/icons/relics/cut/relic_abyssal_eye.png', glyph: 'crosshair',
    tag: '일섬 · 극딜',
    effect: (lv) => `외곽 스침 피해 0 대신 중심 일섬 피해 +${60 + lv * 32}%`,
    demerit: () => '특수 제약: 외곽 스침 피해 0 (중심 관통 필수)',
    apply: (s, lv) => {
      s.iaiBonus += 0.60 + lv * 0.32;
      s.relicFlags.zeroEdge = true;
    },
  },
  {
    id: 'obsidian_heart', kr: '흑요석 심장', icon: './assets/icons/relics/relic_obsidian_heart.png', cut: './assets/icons/relics/cut/relic_obsidian_heart.png', glyph: 'star',
    tag: '패턴 · 스택',
    effect: (lv) => `패턴 피해 +${45 + lv * 28}% · 스택 획득 +${lv * 15}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 참격 피해 -${(lv - 1) * 5}%` : 'Lv.2부터 참격 피해 소폭 감소',
    apply: (s, lv) => {
      s.runeMul *= 1 + 0.45 + lv * 0.28;
      s.extraStackChance += lv * 0.15;
      if (lv >= 2) s.slashDmgMul *= Math.max(0.65, 1 - (lv - 1) * 0.05);
    },
  },
  {
    id: 'golden_gear', kr: '황금 톱니바퀴', icon: './assets/icons/relics/relic_04_golden_gear.png', cut: './assets/icons/relics/cut/relic_04_golden_gear.png', glyph: 'cog',
    tag: '자금 · 코어',
    effect: (lv) => `가공 자금 +${40 + lv * 24}% · 에너지 코어 +${20 + lv * 14}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 보스 내구도 +${(lv - 1) * 9}%` : 'Lv.2부터 보스 내구도 소폭 증가',
    apply: (s, lv) => {
      s.goldMul *= 1 + 0.40 + lv * 0.24;
      s.coreMul *= 1 + 0.20 + lv * 0.14;
      if (lv >= 2) s.hpMul *= 1 + (lv - 1) * 0.09;
    },
  },
  {
    id: 'cracked_scabbard', kr: '균열의 검집', icon: './assets/icons/relics/relic_05_cracked_scabbard.png', cut: './assets/icons/relics/cut/relic_05_cracked_scabbard.png', glyph: 'blade',
    tag: '발도 · 연타',
    effect: (lv) => `4번째 참격마다 ${150 + lv * 55}% 발도 파동 폭발`,
    demerit: (lv) => lv >= 2 ? `디메리트: 패턴 쿨타임 +${(lv - 1) * 8}%` : 'Lv.2부터 패턴 쿨 소폭 증가',
    apply: (s, lv) => {
      s.relicFlags.burst4Mul = (s.relicFlags.burst4Mul || 0) + (1.5 + lv * 0.55);
      if (lv >= 2) s.runeCdMul *= 1 + (lv - 1) * 0.08;
    },
  },
  {
    id: 'void_crown', kr: '공허의 왕관', icon: './assets/icons/relics/relic_06_void_crown.png', cut: './assets/icons/relics/cut/relic_06_void_crown.png', glyph: 'void',
    tag: '최후 2초 · 극딜',
    effect: (lv) => `남은 시간 2.0초 이하일 때 절단력 ×${(1.55 + lv * 0.35).toFixed(2)} · 치명 +${25 + lv * 12}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 보스 보호막 +${(lv - 1) * 16}%` : 'Lv.2부터 보스 보호막 소폭 증가',
    apply: (s, lv) => {
      s.relicFlags.last2sMul = (s.relicFlags.last2sMul || 1) * (1.55 + lv * 0.35);
      s.relicFlags.last2sCrit = (s.relicFlags.last2sCrit || 0) + (0.25 + lv * 0.12);
      if (lv >= 2) s.bossShieldMul *= 1 + (lv - 1) * 0.16;
    },
  },
  {
    id: 'zero_point_lens', kr: '영점 조준경', icon: './assets/icons/relics/relic_zero_point_lens.png', cut: './assets/icons/relics/cut/relic_zero_point_lens.png', glyph: 'crosshair',
    tag: '약점 · 콤보폭주',
    effect: (lv) => `약점 관통 시 3초간 콤보 +40% & 다음 3타 확정 치명 + 약점 배율 +${(0.30 * lv).toFixed(2)}x`,
    demerit: (lv) => lv >= 2 ? `디메리트: 외곽 스침 -${(lv - 1) * 18}%` : 'Lv.2부터 외곽 스침 피해 감소',
    apply: (s, lv) => {
      s.relicFlags.weakComboBoost = 0.40;
      s.relicFlags.weakCritCharges = 3;
      s.weakMult += 0.30 * lv;
      if (lv >= 2) s.edgeMul *= Math.max(0.25, 1 - (lv - 1) * 0.18);
    },
  },
  {
    id: 'chrono_resonator', kr: '크로노 공명기', icon: './assets/icons/relics/relic_chrono_resonator.png', cut: './assets/icons/relics/cut/relic_chrono_resonator.png', glyph: 'clock',
    tag: '패턴 · 시간',
    effect: (lv) => `패턴 발동 시 잔여 시간 +${(0.4 + lv * 0.15).toFixed(2)}초 (런당 상한 2.5초)`,
    demerit: (lv) => lv >= 2 ? `디메리트: 패턴 스택 소모 +1` : 'Lv.2부터 패턴 스택 소모 +1',
    apply: (s, lv) => {
      s.relicFlags.runeTimeAdd = (s.relicFlags.runeTimeAdd || 0) + (0.4 + lv * 0.15);
      if (lv >= 2) s.runeCostReduce -= 1;
    },
  },
  {
    id: 'chain_mint', kr: '연쇄 주조기', icon: './assets/icons/relics/relic_chain_mint.png', cut: './assets/icons/relics/cut/relic_chain_mint.png', glyph: 'chain',
    tag: '오버킬 · 자금',
    effect: (lv) => `초과 피해 전이 연쇄 1회당 해당 섹터 자금 +${28 + lv * 14}% (처치 후 남는 초과 피해의 전이 연쇄마다 적용)`,
    demerit: (lv) => lv >= 2 ? `디메리트: 비연쇄 자금 -${(lv - 1) * 8}%` : 'Lv.2부터 일반 처치 자금 소폭 감소',
    apply: (s, lv) => {
      s.relicFlags.overkillGoldPerChain = (s.relicFlags.overkillGoldPerChain || 0) + (0.28 + lv * 0.14);
      if (lv >= 2) s.goldMul *= Math.max(0.65, 1 - (lv - 1) * 0.08);
    },
  },
  {
    id: 'overdrive_coil', kr: '오버드라이브 코일', icon: './assets/icons/relics/relic_overdrive_coil.png', cut: './assets/icons/relics/cut/relic_overdrive_coil.png', glyph: 'magnet',
    tag: '스택 · 스킬 충전',
    effect: (lv) => `참격 스택 상한 +${lv * 15} · 스킬 충전 2배 · 충전 효율 +${lv * 4}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 보스 내구도 +${(lv - 1) * 7}%` : 'Lv.2부터 보스 내구도 소폭 증가',
    apply: (s, lv) => {
      s.maxStacksBonus += lv * 15;
      s.relicFlags.doubleSynergy = true;
      s.synergyBonus += lv * 0.04;
      if (lv >= 2) s.hpMul *= 1 + (lv - 1) * 0.07;
    },
  },
  {
    id: 'aegis_breaker', kr: '방벽 분쇄기', icon: './assets/icons/relics/relic_aegis_breaker.png', cut: './assets/icons/relics/cut/relic_aegis_breaker.png', glyph: 'shield',
    tag: '보호막 · 파쇄',
    effect: (lv) => `보호막 피해 ×${(2.0 + lv * 0.4).toFixed(1)} · 보호막 붕괴 시 ${180 + lv * 60}% 치명 폭발`,
    demerit: (lv) => lv >= 2 ? `디메리트: 비보호막 피해 -${(lv - 1) * 6}%` : 'Lv.2부터 일반 대상 피해 소폭 감소',
    apply: (s, lv) => {
      s.relicFlags.shieldDmgMul = (s.relicFlags.shieldDmgMul || 1) * (2.0 + lv * 0.4);
      s.relicFlags.shieldBreakBurst = (s.relicFlags.shieldBreakBurst || 0) + (1.8 + lv * 0.6);
      if (lv >= 2) s.dmgMul *= Math.max(0.72, 1 - (lv - 1) * 0.06);
    },
  },
  {
    id: 'prism_capacitor', kr: '프리즘 축전기', icon: './assets/icons/relics/relic_prism_capacitor.png', cut: './assets/icons/relics/cut/relic_prism_capacitor.png', glyph: 'crit',
    tag: '패턴 · 확정치명',
    effect: (lv) => `패턴 발동 후 ${(2.0 + lv * 0.5).toFixed(1)}초간 모든 참격 확정 치명타`,
    demerit: (lv) => lv >= 2 ? `디메리트: 패턴 쿨타임 +${(lv - 1) * 7}%` : 'Lv.2부터 패턴 쿨 소폭 증가',
    apply: (s, lv) => {
      s.relicFlags.runeCritWindow = Math.max(s.relicFlags.runeCritWindow || 0, 2.0 + lv * 0.5);
      if (lv >= 2) s.runeCdMul *= 1 + (lv - 1) * 0.07;
    },
  },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicDrawCost(save, discount = 0) {
  const draws = Math.max(0, Math.floor(safeNum(save && save.relicDraws, 0)));
  const raw = BALANCE.relicDrawBase * Math.pow(BALANCE.relicDrawGrowth, draws) * Math.max(0.45, 1 - safeNum(discount, 0));
  return Math.max(6, Math.round(safeNum(raw, BALANCE.relicDrawBase)));
}

export function relicSlots(save) {
  const buys = Math.min(BALANCE.relicSlotMaxBuys, Math.max(0, Math.floor(safeNum(save && save.relicSlotBuys, 0))));
  const ptSlots = Math.max(0, Math.floor(safeNum(save && save.prestigeTraits && save.prestigeTraits.pt_relic_slot, 0)));
  return BALANCE.relicSlotBase + buys + ptSlots;
}

export function relicSlotExpandCost(save) {
  const buys = Math.max(0, Math.floor(safeNum(save && save.relicSlotBuys, 0)));
  if (buys >= BALANCE.relicSlotMaxBuys) return Infinity;
  return Math.round(BALANCE.relicSlotBaseCost * Math.pow(BALANCE.relicSlotGrowth, buys));
}

// ───────────────────────────────────────────────────────────── 4) 순차 1회성 승급 시련 보스 (섹터 10 / 20 / 30 / 40)
export const TRIALS = [
  {
    id: 'trial10', round: 10, prevTrial: null,
    kr: '섹터 10 격벽 시련 · 연구소 감시체',
    sub: '격파 시 [Z 위상 연쇄 Z] 해금 + 에너지 코어·RP 대량 지급',
    gimmickDesc: '빙결 보호막 22% 전개 · 제한시간 14초 내 해체',
    tierIdx: 0, bg: './assets/bg/bg_02_frost_peak.png',
    hpMul: 1.10, timeLimit: 14,
    get hp() { return Math.round(targetMaxHp(10) * this.hpMul); },
    unlockChapter: '극저온 격리실 마스터리', unlockSkill: 'zslash',
    rewardCores: 18, rewardPrestige: 12,
    gimmick: { shieldPct: 0.22, drainEvery: 0, slashDmgMul: 0.92 },
  },
  {
    id: 'trial20', round: 20, prevTrial: 'trial10',
    kr: '섹터 20 격벽 시련 · 빙결 프리즘',
    sub: '격파 시 [삼각 대절단 △] 해금 + 에너지 코어·RP 대량 지급',
    gimmickDesc: '보호막 22% · 5초마다 참격 스택 2회 흡수 · 제한시간 18초',
    tierIdx: 1, bg: './assets/bg/bg_03_twilight_ruins.png',
    hpMul: 1.05, timeLimit: 18,
    get hp() { return Math.round(targetMaxHp(20) * this.hpMul); },
    unlockChapter: '고열 레이저 해체실 마스터리', unlockSkill: 'tristrike',
    rewardCores: 40, rewardPrestige: 40,
    gimmick: { shieldPct: 0.22, drainEvery: 5.0, drainAmt: 2, edgeMul: 0.65 },
  },
  {
    id: 'trial30', round: 30, prevTrial: 'trial20',
    kr: '섹터 30 격벽 시련 · 가압 금고 코어',
    sub: '격파 시 [크로스 초신성 ⋈] 해금 + 에너지 코어·RP 대량 지급',
    gimmickDesc: '자기장 보호막 24% · 이동 약점 · 제한시간 22초',
    tierIdx: 2, bg: './assets/bg/bg_04_abyss_forge.png',
    hpMul: 0.92, timeLimit: 22,
    get hp() { return Math.round(targetMaxHp(30) * this.hpMul); },
    unlockChapter: '심층 자기장 격납고 마스터리', unlockSkill: 'timecross',
    rewardCores: 85, rewardPrestige: 120,
    gimmick: { shieldPct: 0.24, drainEvery: 0, sealDrift: true },
  },
  {
    id: 'trial40', round: 40, prevTrial: 'trial30',
    kr: '섹터 40 격벽 시련 · 자기장 오벨리스크',
    sub: '격파 시 최심부 공허 격리구 마스터리 달성 + 대량 보상',
    gimmickDesc: '보호막 26% · 시간 왜곡 +10% · 스택 흡수 · 제한시간 26초',
    tierIdx: 3, bg: './assets/bg/bg_05_void_sanctum.png',
    hpMul: 0.84, timeLimit: 26,
    get hp() { return Math.round(targetMaxHp(40) * this.hpMul); },
    unlockChapter: '최심부 공허 격리구 마스터리', unlockSkill: null,
    rewardCores: 180, rewardPrestige: 320,
    gimmick: { shieldPct: 0.26, drainEvery: 5.5, drainAmt: 2, timeDrain: 1.10, sealDrift: true },
  },
];
export const TRIAL_BY_ID = Object.fromEntries(TRIALS.map((t) => [t.id, t]));

export function trialCanChallenge(trial, save, curRound = 1) {
  if (!trial || !save) return false;
  const cleared = Array.isArray(save.trialsCleared) ? save.trialsCleared : [];
  if (cleared.includes(trial.id)) return false;
  if (trial.prevTrial && !cleared.includes(trial.prevTrial)) return false;
  const bestR = Math.max((save.best && save.best.round) || 0, curRound || 0);
  return bestR >= trial.round;
}

/** 시련 통과와 무관하게 일반 런은 계속 다음 섹터로 진행 가능! (무제한 개방) */
export function maxUnlockedRound() {
  return 9999;
}

export function nextPendingTrial(save, curRound = 1) {
  const cleared = (save && Array.isArray(save.trialsCleared)) ? save.trialsCleared : [];
  for (const t of TRIALS) {
    if (!cleared.includes(t.id)) {
      return { trial: t, ready: trialCanChallenge(t, save, curRound) };
    }
  }
  return null;
}
