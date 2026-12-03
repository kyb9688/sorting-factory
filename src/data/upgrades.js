// MONOLITH BREAKER — 데이터 주도 업그레이드 · 유물 · 환생 특성 · 승급 시련 테이블
//
// 노드 1개 추가 시 엔진/UI 수정 없이 데이터 객체만 추가하면 자동 동작한다.
// 모든 노드는 속한 곱연산 버킷(bucket), 사용 재화(currency), 해금 조건(req), 상한(max)을 명시한다.

import {
  BALANCE, levelCost, bulkCost, maxAffordableCount,
  asymptoticCooldown, effectiveKillTimeBonus, effectiveCritSpec, softCap,
  safeNum, fmt,
} from './balance.js?v=20261203v11';

// ───────────────────────────────────────────────────────────── 해체 기술 회로 (14노드 · 4축 · 통일 SVG 아이콘 ID)
// currency: 'gold' (가공 자금 — 기본 수치) | 'cores' (에너지 코어 — 규칙 변경 · 질적 변화 전용)
export const STARS = [
  // 루트 (중앙 상단) — 1판 직후 즉시 구매 가능 (C_base=50 <= R1~2 보상)
  {
    id: 'power', x: 50, y: 12, kr: '절단 출력', icon: 'blade',
    currency: 'gold', bucket: 'D_base', max: 25, cost: 50, growth: 1.62, req: null,
    role: '기본 절단력(D_base) 강화 (5레벨마다 구간 증폭 ×1.22)',
    effect: (l) => {
      const tiers = Math.floor(l / 5);
      const mul = (1 + 0.16 * l) * Math.pow(1.22, tiers);
      return `절단력 ×${mul.toFixed(2)}`;
    },
    apply: (s, l) => {
      const tiers = Math.floor(l / 5);
      s.powerMul *= (1 + 0.16 * l) * Math.pow(1.22, tiers);
    },
  },

  // ── 1축 (좌측): 속도 · 점근 쿨타임 · 다중 절단 (N_hit / T_cd + M_stack)
  {
    id: 'haste1', x: 16, y: 28, kr: '위상 가속', icon: 'accel',
    currency: 'gold', bucket: 'T_cd', max: 12, cost: 65, growth: 1.58, req: { id: 'power', lv: 1 },
    role: '점근선 공식으로 참격 쿨타임 단축 (하한 0.22초 고정)',
    effect: (l) => `기본 쿨 ${asymptoticCooldown(l).toFixed(2)}초`,
    apply: (s, l) => { s.hasteLv += l; },
  },
  {
    id: 'stack_amp', x: 16, y: 52, kr: '리듬 공명', icon: 'wave',
    currency: 'gold', bucket: 'M_stack', max: 10, cost: 160, growth: 1.62, req: { id: 'haste1', lv: 2 },
    role: '누적 참격 스택당 추가 피해 배율 강화 (소프트캡 2.4배)',
    effect: (l) => `스택당 +${((BALANCE.stackKBase + l * 0.02) * 100).toFixed(1)}%`,
    apply: (s, l) => { s.stackK += l * 0.02; },
  },
  {
    id: 'multicut', x: 16, y: 78, kr: '다중 위상 절단', icon: 'multicut',
    currency: 'cores', bucket: 'N_hit', max: 3, cost: 16, growth: 2.7, req: { id: 'haste1', lv: 4 },
    role: '[코어 · 질적 변화] 1회 참격 시 다중 위상 타격(N_hit) 발동',
    effect: (l) => `회당 타격 ${1 + l}회 (×${1 + l})`,
    apply: (s, l) => { s.multiCut += l; },
  },

  // ── 2축 (중앙 좌): 일섬 · 오버킬 감쇠 해방 · 자동 보조 절단
  {
    id: 'iai', x: 38, y: 34, kr: '중심 일섬 보정', icon: 'crosshair',
    currency: 'gold', bucket: 'M_precision', max: 10, cost: 90, growth: 1.58, req: { id: 'power', lv: 2 },
    role: '중심 관통 일섬 배율 및 절단 범위 강화 (상한 3.0배)',
    effect: (l) => `일섬 ×${Math.min(BALANCE.iaiMultCap, BALANCE.iaiMult + l * 0.14).toFixed(2)} · 범위 +${l * 4}%`,
    apply: (s, l) => { s.iaiBonus += 0.14 * l; s.rangeMul *= 1 + 0.04 * l; },
  },
  {
    id: 'overkill', x: 38, y: 58, kr: '오버킬 이월 회로', icon: 'chain',
    currency: 'cores', bucket: 'Overkill', max: 6, cost: 8, growth: 2.25, req: { id: 'iai', lv: 2 },
    role: '[코어 · 규칙 변경] 초과 피해 이월률(p)과 연쇄 유지율(d) 해방',
    effect: (l) => {
      const p = softCap(BALANCE.overkillRatioBase + l * 0.14, BALANCE.overkillRatioSoftCap, BALANCE.overkillRatioAlpha);
      const d = Math.min(BALANCE.overkillDecayMax, BALANCE.overkillDecayBase + l * 0.035);
      return `이월 ${Math.round(p * 100)}% · 유지율 ${Math.round(d * 100)}%`;
    },
    apply: (s, l) => { s.overkillRatio += l * 0.14; s.overkillDecay += l * 0.035; },
  },
  {
    id: 'auto_cutter', x: 38, y: 84, kr: '자동 보조 절단기', icon: 'cog',
    currency: 'cores', bucket: 'Automation', max: 5, cost: 18, growth: 2.5, req: { id: 'overkill', lv: 2 },
    role: '[코어 · 자동화] 일정 주기마다 모노리스 중심을 자동 정밀 절단',
    effect: (l) => l <= 0 ? '비활성' : `${asymptoticCooldown(l - 1, BALANCE.autoCutterBaseInterval, BALANCE.autoCutterMinInterval, BALANCE.autoCutterK).toFixed(2)}초마다 자동 일섬`,
    apply: (s, l) => { s.autoCutterLv += l; },
  },

  // ── 3축 (중앙 우): 약점 · 치명타(초과 전환) · 패턴 공명
  {
    id: 'weak_reveal', x: 62, y: 34, kr: '약점 좌표 탐지', icon: 'crosshair',
    currency: 'cores', bucket: 'M_precision', max: 5, cost: 6, growth: 2.2, req: { id: 'power', lv: 1 },
    role: '[코어 · 규칙 변경] 모노리스 표면에 약점을 생성하고 관통 피해 증폭',
    effect: (l) => `약점 최대 ${l}개 · 약점 ×${(BALANCE.weakMult + l * 0.35).toFixed(2)}`,
    apply: (s, l) => { s.weakMax += l; s.weakMult += 0.35 * l; },
  },
  {
    id: 'crit', x: 62, y: 58, kr: '급소 치명 연산', icon: 'crit',
    currency: 'gold', bucket: 'M_crit', max: 15, cost: 130, growth: 1.60, req: { id: 'weak_reveal', lv: 1 },
    role: '치명 확률·배율 증가 (100% 초과 확률은 치명 배율로 자동 전환)',
    effect: (l) => {
      const c = effectiveCritSpec(BALANCE.critBase + l * 0.07, BALANCE.critMultBase + l * 0.20);
      return `치명 ${Math.round(c.chance * 100)}% · ×${c.mult.toFixed(2)}`;
    },
    apply: (s, l) => { s.crit += 0.07 * l; s.critMult += 0.20 * l; },
  },
  {
    id: 'rune_amp', x: 62, y: 84, kr: '패턴 알고리즘 공명', icon: 'star',
    currency: 'cores', bucket: 'M_glyph', max: 8, cost: 12, growth: 2.2, req: { id: 'crit', lv: 2 },
    role: '[코어 · 시너지/위력] 패턴 위력·예열 효율 증폭 + 점근 쿨감(하한 4~8초)',
    effect: (l) => `패턴 ×${(1 + l * 0.30).toFixed(2)} · 예열 +${l * 2}%/스택`,
    apply: (s, l) => { s.runeMul *= 1 + 0.30 * l; s.runeCdLv += l; s.synergyBonus += 0.02 * l; },
  },

  // ── 4축 (우측): 제한 시간(상한) · 파괴 시간 연장 · 가공 자금 · 초월 출력
  {
    id: 'time1', x: 84, y: 28, kr: '격리 시간 연장', icon: 'clock',
    currency: 'gold', bucket: 'Time', max: 6, cost: 80, growth: 1.65, req: { id: 'power', lv: 1 },
    role: '기본 제한시간(8초)을 연장 (기본 상한 14.0초)',
    effect: (l) => `기본 시간 +${(l * BALANCE.runTimeNodeStep).toFixed(1)}초`,
    apply: (s, l) => { s.timeLv += l; },
  },
  {
    id: 'greed', x: 84, y: 50, kr: '가공 자금 회수', icon: 'credit',
    currency: 'gold', bucket: 'Economy', max: 12, cost: 110, growth: 1.58, req: { id: 'time1', lv: 1 },
    role: '섹터 돌파 가공 자금(Credit) 획득 배율 강화',
    effect: (l) => `가공 자금 ×${(1 + l * 0.22).toFixed(2)}`,
    apply: (s, l) => { s.goldMul *= 1 + 0.22 * l; },
  },
  {
    id: 'kill_time', x: 84, y: 72, kr: '파괴 시간 환원', icon: 'hourglass',
    currency: 'cores', bucket: 'Time_Kill', max: 6, cost: 10, growth: 2.3, req: { id: 'time1', lv: 2 },
    role: '[코어 · 생존 확장] 모노리스 해체 시 잔여 시간 연장 (소프트캡 적용)',
    effect: (l) => `해체당 +${effectiveKillTimeBonus(l * 0.36).toFixed(2)}초`,
    apply: (s, l) => { s.killTimeBonus += l * 0.36; },
  },
  {
    id: 'power2', x: 50, y: 90, kr: '초월 출력 코어', icon: 'core',
    currency: 'gold', bucket: 'D_base', max: 25, cost: 620, growth: 1.65, req: { id: 'crit', lv: 3 },
    role: '고섹터 격벽 돌파용 독립 출력 증폭 배수',
    effect: (l) => `출력 ×${Math.pow(1.22, l).toFixed(2)}`,
    apply: (s, l) => { s.dmgMul *= Math.pow(1.22, l); },
  },
];
export const STAR_BY_ID = Object.fromEntries(STARS.map((n) => [n.id, n]));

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

/** O(1) 다중 구매 계산 (단일 진실 공급원: UI 툴팁과 실제 구매가 동일 함수 호출) */
export function starBulkPlan(node, curLevel, budget, mode = 'x1') {
  if (!node) return { count: 0, cost: 0, nextLevel: curLevel };
  const remain = Math.max(0, node.max - curLevel);
  if (remain <= 0) return { count: 0, cost: 0, nextLevel: curLevel };

  let count = 0;
  if (mode === 'max') {
    count = maxAffordableCount(node.cost, node.growth, curLevel, budget, remain);
    if (count === 0) {
      // 살 수 없으면 다음 1레벨 비용을 미리 보여주기 위해 count=1의 비용은 별도 previewCost로 제공
      return { count: 0, cost: bulkCost(node.cost, node.growth, curLevel, 1), previewCount: 1, nextLevel: curLevel + 1 };
    }
  } else {
    const want = mode === 'x10' ? 10 : 1;
    count = Math.min(remain, want);
  }
  const cost = bulkCost(node.cost, node.growth, curLevel, count);
  return { count, cost, previewCount: count, nextLevel: curLevel + count };
}

// ───────────────────────────────────────────────────────────── 환생 3갈래 패시브 특성 트리 (메타 가속 전용)
export const PRESTIGE_BRANCHES = [
  { id: 'sword_saint', kr: '출력 가속', sub: '전역 배수 · 알고리즘 · 약점 증폭', color: '#00e5ff', icon: 'blade' },
  { id: 'berserker',   kr: '섹터 도약', sub: '시작 섹터 스킵 · 가속 · 자동화', color: '#ff6b00', icon: 'accel' },
  { id: 'greed_lord',  kr: '자원 증폭', sub: '코어 배율 · 자금 · 시작 자금', color: '#ffb020', icon: 'core' },
];

export const PRESTIGE_TRAITS = [
  // 출력 가속 (전역 배수)
  { id: 'ss_rune', branch: 'sword_saint', tier: 1, kr: '전역 출력 동기화', max: 10, cost: 8, growth: 1.75, req: null,
    desc: (l) => `전역 피해 ×${Math.pow(1.42, l).toFixed(2)} · 문양 +${l * 22}%`,
    apply: (s, l) => { s.prestigeDmgMul *= Math.pow(1.42, l); s.runeMul *= 1 + 0.22 * l; } },
  { id: 'ss_weak', branch: 'sword_saint', tier: 2, kr: '심안 좌표 개방', max: 5, cost: 26, growth: 2.0, req: { id: 'ss_rune', lv: 1 },
    desc: (l) => `약점 배율 +${(l * 0.55).toFixed(2)}배 · 치명 +${l * 8}%`,
    apply: (s, l) => { s.weakMult += 0.55 * l; s.crit += 0.08 * l; } },
  { id: 'ss_apex', branch: 'sword_saint', tier: 3, kr: '일섬 극의 각인', max: 5, cost: 85, growth: 2.35, req: { id: 'ss_weak', lv: 2 },
    desc: (l) => `문양 확정 치명 · 일섬 배율 +${l * 24}%`,
    apply: (s, l) => { if (l > 0) s.runeForceCrit = true; s.iaiBonus += 0.24 * l; } },

  // 섹터 도약 (황금률: 이전 회차 10분 구간을 1~2분에 돌파! 쿨감은 점근 하한 준수 + 초과분 패턴위력·연쇄 전환)
  { id: 'bz_cd', branch: 'berserker', tier: 1, kr: '초기 섹터 도약', max: 8, cost: 10, growth: 1.95, req: null,
    desc: (l) => `시작 섹터 +${l * 2} (섹터 ${1 + l * 2} 출격) · 가속 +${l} · 패턴 +${l * 12}%`,
    apply: (s, l) => { s.startSectorSkip += l * 2; s.hasteLv += l; s.runeMul *= 1 + 0.12 * l; s.overkillDecay += 0.01 * l; } },
  { id: 'bz_overkill', branch: 'berserker', tier: 2, kr: '오버킬 폭주 회로', max: 5, cost: 30, growth: 2.1, req: { id: 'bz_cd', lv: 1 },
    desc: (l) => `이월률 +${l * 15}% · 처치 시간 +${(l * 0.22).toFixed(2)}초`,
    apply: (s, l) => { s.overkillRatio += l * 0.15; s.killTimeBonus += l * 0.22; } },
  { id: 'bz_frenzy', branch: 'berserker', tier: 3, kr: '자동 절단 오버클럭', max: 5, cost: 90, growth: 2.4, req: { id: 'bz_overkill', lv: 2 },
    desc: (l) => `자동 절단 +${l}단계 · 최후 3초 피해 ×${(1 + l * 0.45).toFixed(2)}`,
    apply: (s, l) => { s.autoCutterLv += l; s.last3sMul *= 1 + 0.45 * l; } },

  // 자원 증폭 (코어 배율 + 시작 자금)
  { id: 'gr_gold', branch: 'greed_lord', tier: 1, kr: '에너지 코어 증폭', max: 8, cost: 9, growth: 1.85, req: null,
    desc: (l) => `코어 획득 ×${(1 + l * 0.35).toFixed(2)} · 자금 +${l * 30}%`,
    apply: (s, l) => { s.coreMul *= 1 + 0.35 * l; s.goldMul *= 1 + 0.30 * l; } },
  { id: 'gr_relic', branch: 'greed_lord', tier: 2, kr: '초기 자금 투하', max: 5, cost: 28, growth: 2.05, req: { id: 'gr_gold', lv: 1 },
    desc: (l) => `환생 시작 자금 +${fmt(l * 320)} · 유물 뽑기 -${l * 8}%`,
    apply: (s, l) => { s.rebirthStartGold += l * 320; s.relicDiscount += 0.08 * l; } },
  { id: 'gr_core', branch: 'greed_lord', tier: 3, kr: '격벽 보물 수확', max: 5, cost: 80, growth: 2.35, req: { id: 'gr_relic', lv: 2 },
    desc: (l) => `격벽 보스 자금 ×${(1 + l * 0.5).toFixed(2)} · 코어 +${l * 30}%`,
    apply: (s, l) => { s.bossGoldMul *= 1 + 0.5 * l; s.coreMul *= 1 + 0.30 * l; } },
];
export const PRESTIGE_TRAIT_BY_ID = Object.fromEntries(PRESTIGE_TRAITS.map((t) => [t.id, t]));

export function prestigeTraitCost(trait, level) {
  return levelCost(trait.cost, trait.growth, level);
}

export function prestigeTraitUnlocked(trait, owned = {}) {
  if (!trait || !trait.req) return true;
  return ((owned && owned[trait.req.id]) || 0) >= trait.req.lv;
}

// ───────────────────────────────────────────────────────────── 유물 6종 (보유 전용 · 3택 · 중복 누적 레벨업 + 디메리트)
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
    id: 'hourglass', kr: '균열의 모래시계', icon: './assets/icons/relics/relic_01_hourglass.png',
    tag: '약점 · 시간',
    effect: (lv) => `약점 관통 시 남은 시간 +${(0.55 + lv * 0.25).toFixed(2)}초 연장`,
    demerit: (lv) => lv >= 2 ? `디메리트: 초기 제한시간 -${((lv - 1) * 0.6).toFixed(1)}초` : 'Lv.2부터 초기 제한시간 소폭 감소',
    apply: (s, lv) => {
      s.relicFlags.weakTime = (s.relicFlags.weakTime || 0) + (0.55 + lv * 0.25);
      if (lv >= 2) s.timePenalty += (lv - 1) * 0.6;
    },
  },
  {
    id: 'abyss_eye', kr: '심연의 눈', icon: './assets/icons/relics/relic_02_abyss_eye.png',
    tag: '일섬 · 극딜',
    effect: (lv) => `중심 관통 일섬 피해 +${35 + lv * 22}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 외곽 스침 피해 -${(lv - 1) * 20}%` : 'Lv.2부터 외곽 스침 피해 감소',
    apply: (s, lv) => {
      s.iaiBonus += 0.35 + lv * 0.22;
      if (lv >= 2) s.edgeMul *= Math.max(0.25, 1 - (lv - 1) * 0.20);
    },
  },
  {
    id: 'obsidian_heart', kr: '흑요석 심장', icon: './assets/icons/relics/relic_03_obsidian_heart.png',
    tag: '스택 · 문양',
    effect: (lv) => `문양 스킬 피해 +${45 + lv * 28}% · 스택 획득 +${lv * 14}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 참격 기본 쿨타임 +${(lv - 1) * 6}%` : 'Lv.2부터 참격 쿨타임 소폭 증가',
    apply: (s, lv) => {
      s.runeMul *= 1 + 0.45 + lv * 0.28;
      s.extraStackChance += lv * 0.14;
      if (lv >= 2) s.slashCdMul *= 1 + (lv - 1) * 0.06;
    },
  },
  {
    id: 'golden_gear', kr: '황금 톱니바퀴', icon: './assets/icons/relics/relic_04_golden_gear.png',
    tag: '자금 · 코어',
    effect: (lv) => `가공 자금 +${40 + lv * 24}% · 에너지 코어 +${15 + lv * 12}%`,
    demerit: (lv) => lv >= 2 ? `디메리트: 보스 내구도 +${(lv - 1) * 10}%` : 'Lv.2부터 보스 내구도 소폭 증가',
    apply: (s, lv) => {
      s.goldMul *= 1 + 0.40 + lv * 0.24;
      s.coreMul *= 1 + 0.15 + lv * 0.12;
      if (lv >= 2) s.hpMul *= 1 + (lv - 1) * 0.10;
    },
  },
  {
    id: 'cracked_scabbard', kr: '균열의 검집', icon: './assets/icons/relics/relic_05_cracked_scabbard.png',
    tag: '발도 · 연타',
    effect: (lv) => `4번째 참격마다 ${140 + lv * 50}% 발도 파동 폭발`,
    demerit: (lv) => lv >= 2 ? `디메리트: 문양 스킬 쿨타임 +${(lv - 1) * 10}%` : 'Lv.2부터 문양 스킬 쿨 소폭 증가',
    apply: (s, lv) => {
      s.relicFlags.burst4Mul = (s.relicFlags.burst4Mul || 0) + (1.4 + lv * 0.5);
      if (lv >= 2) s.runeCdMul *= 1 + (lv - 1) * 0.10;
    },
  },
  {
    id: 'void_crown', kr: '공허의 왕관', icon: './assets/icons/relics/relic_06_void_crown.png',
    tag: '오버킬 · 최후',
    effect: (lv) => `이월률 +${20 + lv * 14}% · 최후 3초 피해 ×${(1.5 + lv * 0.35).toFixed(2)}`,
    demerit: (lv) => lv >= 2 ? `디메리트: 보스 보호막 +${(lv - 1) * 18}%` : 'Lv.2부터 보스 보호막 소폭 증가',
    apply: (s, lv) => {
      s.overkillRatio += 0.20 + lv * 0.14;
      s.last3sMul *= 1.5 + lv * 0.35;
      if (lv >= 2) s.bossShieldMul *= 1 + (lv - 1) * 0.18;
    },
  },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicDrawCost(save, discount = 0) {
  const draws = Math.max(0, Math.floor(safeNum(save && save.relicDraws, 0)));
  const raw = BALANCE.relicDrawBase * Math.pow(BALANCE.relicDrawGrowth, draws) * Math.max(0.45, 1 - safeNum(discount, 0));
  return Math.max(4, Math.round(safeNum(raw, BALANCE.relicDrawBase)));
}

export function relicSlots(save) {
  return BALANCE.relicSlotBase + Math.min(BALANCE.relicSlotMaxBuys, Math.max(0, Math.floor(safeNum(save && save.relicSlotBuys, 0))));
}

export function relicSlotExpandCost(save) {
  const buys = Math.max(0, Math.floor(safeNum(save && save.relicSlotBuys, 0)));
  if (buys >= BALANCE.relicSlotMaxBuys) return Infinity;
  return Math.round(BALANCE.relicSlotBaseCost * Math.pow(BALANCE.relicSlotGrowth, buys));
}

// ───────────────────────────────────────────────────────────── 순차 1회성 승급 시련 보스 (섹터 10 / 20 / 30 / 40)
// HP는 원본 HP(r) 수식 기반 + 시련 전용 계수로 산출 (하드코딩 매직 넘버 제거!)
import { targetMaxHp } from './balance.js?v=20261203v11';

export const TRIALS = [
  {
    id: 'trial10', round: 10, prevTrial: null,
    kr: '섹터 10 격벽 시련 · 빙결 프리즘',
    sub: '격파 시 격리실 02(극저온 격리실) 개방 + [삼각 위상 연쇄 △] 해금',
    gimmickDesc: '빙결 보호막 22% 전개 · 제한시간 14초 내 해체',
    tierIdx: 1, bg: './assets/bg/bg_02_frost_peak.png',
    hpMul: 1.15, timeLimit: 14,
    get hp() { return Math.round(targetMaxHp(10) * this.hpMul); },
    unlockChapter: '극저온 격리실 (섹터 11~20)', unlockSkill: 'triangle',
    rewardCores: 15, rewardPrestige: 12,
    gimmick: { shieldPct: 0.22, drainEvery: 0, slashCdMul: 1.08 },
  },
  {
    id: 'trial20', round: 20, prevTrial: 'trial10',
    kr: '섹터 20 격벽 시련 · 가압 금고 코어',
    sub: '격파 시 격리실 03(고열 레이저 해체실) 개방 + [모래시계 대절단 ⧖] 해금',
    gimmickDesc: '보호막 22% · 5초마다 참격 스택 2회 흡수 · 제한시간 18초',
    tierIdx: 2, bg: './assets/bg/bg_03_twilight_ruins.png',
    hpMul: 1.10, timeLimit: 18,
    get hp() { return Math.round(targetMaxHp(20) * this.hpMul); },
    unlockChapter: '고열 레이저 해체실 (섹터 21~30)', unlockSkill: 'hourglass',
    rewardCores: 35, rewardPrestige: 40,
    gimmick: { shieldPct: 0.22, drainEvery: 5.0, drainAmt: 2, edgeMul: 0.65 },
  },
  {
    id: 'trial30', round: 30, prevTrial: 'trial20',
    kr: '섹터 30 격벽 시련 · 자기장 오벨리스크',
    sub: '격파 시 격리실 04(심층 자기장 격납고) 개방 + [오각성 초신성 ★] 해금',
    gimmickDesc: '자기장 보호막 24% · 이동 약점 · 제한시간 22초',
    tierIdx: 3, bg: './assets/bg/bg_04_abyss_forge.png',
    hpMul: 0.95, timeLimit: 22,
    get hp() { return Math.round(targetMaxHp(30) * this.hpMul); },
    unlockChapter: '심층 자기장 격납고 (섹터 31~40)', unlockSkill: 'star',
    rewardCores: 75, rewardPrestige: 120,
    gimmick: { shieldPct: 0.24, drainEvery: 0, sealDrift: true },
  },
  {
    id: 'trial40', round: 40, prevTrial: 'trial30',
    kr: '섹터 40 격벽 시련 · 공허 모노리스',
    sub: '격파 시 격리실 05(최심부 공허 격리구 · 무한 섹터) 완전 해방',
    gimmickDesc: '보호막 26% · 시간 왜곡 +10% · 스택 흡수 · 제한시간 26초',
    tierIdx: 4, bg: './assets/bg/bg_05_void_sanctum.png',
    hpMul: 0.85, timeLimit: 26,
    get hp() { return Math.round(targetMaxHp(40) * this.hpMul); },
    unlockChapter: '최심부 공허 격리구 (섹터 41+ 무한 해체)', unlockSkill: null,
    rewardCores: 150, rewardPrestige: 320,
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

export function maxUnlockedRound(save) {
  const cleared = (save && Array.isArray(save.trialsCleared)) ? save.trialsCleared : [];
  if (!cleared.includes('trial10')) return 10;
  if (!cleared.includes('trial20')) return 20;
  if (!cleared.includes('trial30')) return 30;
  if (!cleared.includes('trial40')) return 40;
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
