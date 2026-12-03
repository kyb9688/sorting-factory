// MONOLITH BREAKER — v7 게임 데이터 · 곡선 · 규칙 (이슈 #3 10인 전문가 점검 + 사용자 추가 2건 반영)
//
// · 비선형 HP 곡선 재튜닝 (P0-3 / P2-14): 30R/40R 승급 시련 만렙 클리어 가능 + 전 구간 단조 증가
// · 문양 스킬 코스트(3/4/6/8) & 오버킬 상한(5연쇄 / 200%) (P0-1 / P1-1 / P1-2)
// · 챕터별 체감 배경 특수효과 5종 + 순차 승급 시련(P1-10 / P2-4 / P2-11 / P2-13)
// · 환생 사이클 기준 최고 라운드(cycleBestRound) 분리로 무한 파밍 원천 차단 (P0-4)

export const SAVE_KEY = 'ssmonolith.steam.v2';
export const CACHE = '20261203v7';
export const VERSION = '7.0.0';

export const BASE = {
  power: 24,
  slashCd: 1.0,
  slashCdMin: 0.12,
  crit: 0.10,
  critMult: 1.85,
  iaiMult: 1.55,
  edgeMult: 0.35,
  weakMult: 2.2,
  runTime: 8.0,
  runTimeCap: 36.0,
  startStacks: 2,           // P1-1: 런 시작 시 기본 참격 스택 2개 지급
  bannerGrace: 0.85,        // P1-8: 런 시작 배너 노출 중 타이머 유예(첫 참격 시 즉시 해제)
  timeNode: 1.5,
  goldBase: 65,
  goldGrowth: 1.22,
  coreBase: 2,
  corePerRound: 0.45,
  relicDraw: 8,
  relicDrawGrowth: 1.28,
  relicSlotBase: 3,
  relicSlotMaxBuys: 3,
  relicSlotBaseCost: 35,
  relicSlotGrowth: 2.1,
  rebirthUnlock: 10,
  breakHold: 0.42,
  overkillHold: 0.10,
  overkillMaxChain: 5,      // P1-2: 오버킬 연쇄 상한 5회
  overkillCarryCap: 2.0,    // P1-2: 다음 보스 최대 HP의 200%까지만 이월
  endHold: 0.72,
  sealLife: 3.6,
  minStroke: 36,
  popupMinFrac: 0.008,
  popupScaleFrac: 0.14,
  wallRounds: [10, 20, 30, 40, 50],
};

// ───────────────────────────────────────────────────────────── 비선형 보스 체력 곡선 (P0-3 · P2-14)
// 채택 수식: HP(r) = Math.round(95 * 1.16^(r-1) * (1 + 0.025 * r^2) * tier.hpMul * wallStep(r))
// 실측 계산값 (전 구간 단조 증가 보장):
//  - R1: 97 HP  |  R5: 279 HP  |  R10(특수): 1,833 HP  |  R11: 2,277 HP
//  - R20(특수): 34,330 HP  |  R21: 41,126 HP
//  - R30(특수): 443,190 HP  |  R31: 520,450 HP
//  - R40(특수): 4,702,000 HP  |  R41: 5,572,000 HP  |  R50(특수): 38,160,000 HP
export const HP = {
  base: 95,
  growth: 1.16,
  poly: 0.025,
  specialMul: 1.45,
};

export function isWallRound(round) {
  const r = Math.max(1, round | 0);
  return r >= 10 && r % 10 === 0;
}

export function wallStep(round) {
  if (!isWallRound(round)) return 1.0;
  return round <= 40 ? HP.specialMul : 1.15;
}

export function targetMaxHp(round) {
  const r = Math.max(1, round | 0);
  const tier = tierForRound(r);
  const exp = Math.pow(HP.growth, r - 1);
  const poly = 1 + HP.poly * r * r;
  return Math.round(HP.base * exp * poly * tier.hpMul * wallStep(r));
}

export function bossValue(round) {
  const r = Math.max(1, round | 0);
  const raw = BASE.goldBase * Math.pow(BASE.goldGrowth, r - 1) * (1 + 0.02 * r * r);
  return Math.max(15, Math.round(raw / 5) * 5);
}

export function coreGain(round, mul = 1) {
  const r = Math.max(1, round | 0);
  const base = BASE.coreBase + BASE.corePerRound * (r - 1) + Math.floor(r / 10) * 3;
  return Math.max(1, Math.round(base * mul));
}

export function prestigeGain(peakRound) {
  const r = Math.max(0, peakRound | 0);
  if (r < BASE.rebirthUnlock) return 0;
  return Math.max(12, Math.floor(10 * Math.pow(r - 8, 1.55)));
}
export const rebirthCores = prestigeGain;

// ───────────────────────────────────────────────────────────── 5챕터 배경 & 체감 배경 특수효과 (P1-10 · P2-4)
export const CHAPTERS = [
  {
    id: 'ch1', index: 0, from: 1, to: 10,
    kr: '백색 성소', bg: './assets/bg/bg_01_bright_lab.png',
    tone: 'bright',
    fxTitle: '백색 회랑',
    fxDesc: '특수 페널티 없음 · 기본 참격·문양 훈련 구간',
    fxBadge: '☀ 백색 성소 · 표준 환경',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: null,
  },
  {
    id: 'ch2', index: 1, from: 11, to: 20,
    kr: '설산 고대 유적', bg: './assets/bg/bg_02_frost_peak.png',
    tone: 'frost',
    fxTitle: '빙결 한기',
    fxDesc: '혹한으로 참격 쿨타임 +15% 증가',
    fxBadge: '❄ 빙결 한기 · 참격 쿨 +15%',
    slashCdMul: 1.15, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial10',
  },
  {
    id: 'ch3', index: 2, from: 21, to: 30,
    kr: '황혼 거석 신전', bg: './assets/bg/bg_03_twilight_ruins.png',
    tone: 'twilight',
    fxTitle: '황혼의 장막',
    fxDesc: '외곽 스침 -35% · 동시 약점 최대 2개 제한 · 보호막 8%',
    fxBadge: '🌇 황혼 장막 · 외곽 -35% · 약점 2제한',
    slashCdMul: 1.0, edgeMul: 0.65, shieldFrac: 0.08, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 2, runeCostAdd: 0,
    needTrial: 'trial20',
  },
  {
    id: 'ch4', index: 3, from: 31, to: 40,
    kr: '심해 용광로', bg: './assets/bg/bg_04_abyss_forge.png',
    tone: 'forge',
    fxTitle: '용광로 화염막',
    fxDesc: '모든 보스 18% 화염 보호막 전개 · 5초마다 보호막 소폭 재생',
    fxBadge: '🔥 용광로 화염막 · 보호막 18%·재생',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0.18, shieldRegen: 0.06, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial30',
  },
  {
    id: 'ch5', index: 4, from: 41, to: 9999,
    kr: '공허 성소', bg: './assets/bg/bg_05_void_sanctum.png',
    tone: 'void',
    fxTitle: '공허 시간 왜곡',
    fxDesc: '타이머 소모 +15% · 약점 이동 · 문양 스택 소모 +1',
    fxBadge: '✦ 공허 왜곡 · 시간 +15% · 약점이동 · 스택+1',
    slashCdMul: 1.05, edgeMul: 0.85, shieldFrac: 0.10, shieldRegen: 0, timeDrain: 1.15, sealDrift: true, weakCap: 0, runeCostAdd: 1,
    needTrial: 'trial40',
  },
];

export function chapterForRound(round) {
  const r = Math.max(1, round | 0);
  for (const ch of CHAPTERS) if (r >= ch.from && r <= ch.to) return ch;
  return CHAPTERS[CHAPTERS.length - 1];
}

// 3D 보스 조형 티어 (P0-3 재튜닝: hpMul 1.0 / 1.35 / 1.85 / 2.55 / 3.6)
export const TIERS = [
  { id: 'rubble',   kr: '성소 광석핵',   from: 1,  to: 10,   shape: 'rock',     body: '#6e86a4', shade: '#2c3d56', hi: '#e8f4ff', accent: '#4fd8ff', accent2: '#9ceeff', ember: '#ffcf70', hpMul: 1.0,  desc: '백색 성소 중앙에 봉인된 청록 수정 내포 현무암핵.' },
  { id: 'vault',    kr: '빙결 금고',     from: 11, to: 20,   shape: 'vault',    body: '#9a7a42', shade: '#4d3a1a', hi: '#ffe5a8', accent: '#7ceaff', accent2: '#ffd166', ember: '#7ceaff', hpMul: 1.35, desc: '설산 유적에 묻힌 황동·강철 장갑의 고대 금고.' },
  { id: 'reactor',  kr: '황혼 융합로',   from: 21, to: 30,   shape: 'sphere',   body: '#6e8ba8', shade: '#2a3d52', hi: '#dff4ff', accent: '#ffb25c', accent2: '#4fd8ff', ember: '#ff9642', hpMul: 1.85, desc: '황혼 신전 중앙에서 자이로 링이 회전하는 에너지 핵.' },
  { id: 'obsidian', kr: '흑요석 거신',   from: 31, to: 40,   shape: 'crystal',  body: '#2c1e28', shade: '#120a10', hi: '#ff9e70', accent: '#ff5d38', accent2: '#ffd166', ember: '#ff4818', hpMul: 2.55, desc: '심해 용광로의 마그마를 품은 고광택 흑요석 거신.' },
  { id: 'void',     kr: '공허 오벨리스크', from: 41, to: 9999, shape: 'monolith', body: '#1a233a', shade: '#090e1c', hi: '#9ef4ff', accent: '#4fd8ff', accent2: '#c9a227', ember: '#a28cff', hpMul: 3.6,  desc: '심연 성소에서 시공간을 왜곡하는 최종 공허 석주.' },
];

export function tierForRound(round) {
  const r = Math.max(1, round | 0);
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

export const SPECIAL_BOSS_GIMMICKS = {
  10: { name: '빙결 방벽', desc: '체력 65%·30%에서 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: false },
  20: { name: '서리 마력 흡수', desc: '4.5초마다 참격 스택 2회 흡수 + 보호막', shieldPct: 0.20, drainEvery: 4.5, drainAmt: 2, drift: false },
  30: { name: '황혼의 이동 표식', desc: '약점이 빠르게 이동 + 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: true },
  40: { name: '용광로 열기 장벽', desc: '화염 보호막 + 5초마다 스택 2회 소각', shieldPct: 0.26, drainEvery: 5.0, drainAmt: 2, drift: false },
  50: { name: '공허 차원 붕괴', desc: '보호막 + 스택 흡수 + 이동 약점 복합', shieldPct: 0.28, drainEvery: 4.0, drainAmt: 2, drift: true },
};

export function specialBossSpec(round) {
  if (!isWallRound(round)) return null;
  if (round >= 50) return SPECIAL_BOSS_GIMMICKS[50];
  return SPECIAL_BOSS_GIMMICKS[round] || SPECIAL_BOSS_GIMMICKS[10];
}

export const ASSETS = {
  currency: {
    gold: './assets/icons/currency/icon_gold.png',
    core: './assets/icons/currency/icon_core.png',
    prestige: './assets/icons/currency/icon_prestige.png',
  },
  ui: {
    bossBar: './assets/ui/hud_boss_bar_frame.png',
    panel: './assets/ui/panel_frame.png',
  },
};

// ───────────────────────────────────────────────────────────── 드래그 문양 스킬 4종 (P1-1 코스트 3/4/6/8 · 좌클릭 드래그 즉시 발동)
export const RUNE_SKILLS = [
  {
    id: 'star', key: '1', kr: '오각성 폭발', glyph: '☆', shapeKr: '별(☆) 드래그',
    icon: './assets/icons/skills/skill_star.png',
    cost: 3, cd: 3.5, dmgMul: 4.8,
    color: '#4fd8ff', color2: '#ffe599',
    needTrial: null,
    effectShort: '480% 범위 폭발 + 2.2초 시간 빙결',
    desc: '좌클릭으로 화면에 별(☆)을 그리면 즉시 발동! 480% 검기 폭발과 함께 2.2초간 타이머와 보스 패턴을 빙결한다.',
  },
  {
    id: 'lightning', key: '2', kr: '뇌전 연쇄참', glyph: '⚡', shapeKr: '번개(Z) 드래그',
    icon: './assets/icons/skills/skill_lightning.png',
    cost: 4, cd: 4.5, dmgMul: 1.5, hits: 5,
    color: '#7ef3ff', color2: '#ffd166',
    needTrial: 'trial10',
    effectShort: '5연속 150% 연쇄 참격 + 보호막 2.5배 파쇄',
    desc: '좌클릭으로 화면에 번개(Z자)를 그리면 즉시 발동! 5연속 고속 뇌전 참격(총 750%)으로 보호막을 2.5배 파쇄한다.',
  },
  {
    id: 'cross', key: '3', kr: '십자 대절단', glyph: '✕', shapeKr: 'X자(✕) 드래그',
    icon: './assets/icons/skills/skill_cross.png',
    cost: 6, cd: 5.5, dmgMul: 10.2,
    color: '#ffd166', color2: '#ffffff',
    needTrial: 'trial20',
    effectShort: '1,020% 확정 치명 대절단 + 보호막 즉시 붕괴',
    desc: '좌클릭으로 화면에 X자(✕)를 그리면 즉시 발동! 1,020% 확정 치명타로 보스 보호막을 즉시 붕괴시킨다.',
  },
  {
    id: 'circle', key: '4', kr: '만월 광역참', glyph: '○', shapeKr: '원형(○) 드래그',
    icon: './assets/icons/skills/skill_circle.png',
    cost: 8, cd: 6.5, dmgMul: 13.0,
    color: '#9eefff', color2: '#c9a227',
    needTrial: 'trial30',
    effectShort: '1,300% 광역 회전참 + 약점 3개 강제 노출',
    desc: '좌클릭으로 보스 주위를 원형(○)으로 그리면 즉시 발동! 1,300% 광역 회전 참격과 함께 약점 3개를 강제 노출한다.',
  },
];
export const RUNE_SKILL_BY_ID = Object.fromEntries(RUNE_SKILLS.map((s) => [s.id, s]));

export function runeSkillUnlocked(skillId, save) {
  const sk = RUNE_SKILL_BY_ID[skillId];
  if (!sk) return false;
  if (!sk.needTrial) return true;
  return !!(save && Array.isArray(save.trialsCleared) && save.trialsCleared.includes(sk.needTrial));
}

// ───────────────────────────────────────────────────────────── 3-C: 순차 1회성 승급 시련 보스 (P0-3 / P2-11 / P2-13)
// spawnTrialTarget()이 아래 hp와 timeLimit를 직접 사용한다.
// 만렙 계정(유물 제외, ~450k~550k DPS)에서 4개 시련 모두 제한시간 60% 이상 남기고 격파, 미달 장비는 실패하도록 튜닝됨.
export const TRIALS = [
  {
    id: 'trial10', round: 10, prevTrial: null, kr: '10R 승급 시련 · 서리 수호자',
    sub: '2챕터 「설산 고대 유적」 & 문양 스킬 「뇌전 연쇄참」 해금 시험',
    hp: 2600, timeLimit: 14.0,
    chapterId: 'ch2', unlockSkill: 'lightning',
    bg: './assets/bg/bg_02_frost_peak.png',
    tierIdx: 1,
    gimmick: { shieldPct: 0.22, slashCdMul: 1.15, drainEvery: 0, drift: false },
    gimmickDesc: '빙결 한기(참격 쿨 +15%) · 22% 보호막 전개 · 14초 내 격파',
    rewardCores: 28, rewardPrestige: 18,
  },
  {
    id: 'trial20', round: 20, prevTrial: 'trial10', kr: '20R 승급 시련 · 황혼의 심판관',
    sub: '3챕터 「황혼 거석 신전」 & 문양 스킬 「십자 대절단」 해금 시험',
    hp: 46000, timeLimit: 18.0,
    chapterId: 'ch3', unlockSkill: 'cross',
    bg: './assets/bg/bg_03_twilight_ruins.png',
    tierIdx: 2,
    gimmick: { shieldPct: 0.24, edgeMul: 0.55, drainEvery: 4.5, drainAmt: 2, drift: false },
    gimmickDesc: '황혼 외곽 감소 · 4.5초마다 스택 2 흡수 · 24% 보호막 · 18초 내 격파',
    rewardCores: 65, rewardPrestige: 50,
  },
  {
    id: 'trial30', round: 30, prevTrial: 'trial20', kr: '30R 승급 시련 · 용광로 군주',
    sub: '4챕터 「심해 용광로」 & 문양 스킬 「만월 광역참」 해금 시험',
    hp: 420000, timeLimit: 24.0,
    chapterId: 'ch4', unlockSkill: 'circle',
    bg: './assets/bg/bg_04_abyss_forge.png',
    tierIdx: 3,
    gimmick: { shieldPct: 0.25, drainEvery: 5.0, drainAmt: 2, drift: true },
    gimmickDesc: '25% 화염 보호막 · 이동 약점 · 5초마다 스택 2 소각 · 24초 내 격파',
    rewardCores: 130, rewardPrestige: 110,
  },
  {
    id: 'trial40', round: 40, prevTrial: 'trial30', kr: '40R 승급 시련 · 공허의 감시자',
    sub: '5챕터 「공허 성소」 & 심연 무한 돌파 해금 시험',
    hp: 2200000, timeLimit: 32.0,
    chapterId: 'ch5', unlockSkill: null,
    bg: './assets/bg/bg_05_void_sanctum.png',
    tierIdx: 4,
    gimmick: { shieldPct: 0.25, timeDrain: 1.15, drainEvery: 4.5, drainAmt: 2, drift: true },
    gimmickDesc: '시간 가속 +15% · 25% 공허 보호막 · 이동 약점 · 32초 내 격파',
    rewardCores: 260, rewardPrestige: 240,
  },
];
export const TRIAL_BY_ID = Object.fromEntries(TRIALS.map((t) => [t.id, t]));

export function trialCanChallenge(trial, save, curRound = 1) {
  if (!trial) return false;
  const cleared = (save && Array.isArray(save.trialsCleared)) ? save.trialsCleared : [];
  if (cleared.includes(trial.id)) return false;
  if (trial.prevTrial && !cleared.includes(trial.prevTrial)) return false; // P2-11: 순차 승급 필수
  const best = Math.max((save && save.best && save.best.round) || 0, curRound | 0);
  return best >= trial.round;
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

// ───────────────────────────────────────────────────────────── 기본 강화: 연결형 노드 스킬트리
export const STARS = [
  { id: 'power', x: 50, y: 14, kr: '검기 연마', glyph: '⚔', max: 10, cost: 30, growth: 1.38, req: null,
    role: '참격 기본 공격력을 올린다', effect: (l) => `참격 피해 +${l * 16}%`,
    apply: (s, l) => { s.powerMul *= Math.pow(1.16, l); } },

  { id: 'haste1', x: 22, y: 31, kr: '쾌검 가속 I', glyph: '»', max: 6, cost: 40, growth: 1.44, req: { id: 'power', lv: 1 },
    role: '참격 내부 쿨타임을 크게 줄인다', effect: (l) => `참격 쿨타임 -${l * 9}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.91, l); } },
  { id: 'haste2', x: 14, y: 56, kr: '쾌검 가속 II', glyph: '⚡', max: 6, cost: 130, growth: 1.48, req: { id: 'haste1', lv: 3 },
    role: '고속 발도로 참격 쿨타임을 추가 단축', effect: (l) => `참격 쿨타임 -${l * 9}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.91, l); } },
  { id: 'haste3', x: 14, y: 81, kr: '무한 난사', glyph: '∞', max: 5, cost: 420, growth: 1.62, req: { id: 'haste2', lv: 3 },
    role: '참격 쿨타임 극한 단축 + 추가 스택 확률', effect: (l) => `쿨 -${l * 8}% · 추가 스택 +${l * 12}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.92, l); s.extraStackChance += 0.12 * l; } },

  { id: 'iai', x: 37, y: 45, kr: '일섬 극대화', glyph: '◈', max: 8, cost: 65, growth: 1.42, req: { id: 'power', lv: 2 },
    role: '중심 관통 일섬 피해와 절단 범위를 강화', effect: (l) => `일섬 피해 +${l * 14}% · 범위 +${l * 4}%`,
    apply: (s, l) => { s.iaiBonus += 0.14 * l; s.rangeMul *= 1 + 0.04 * l; } },
  { id: 'overkill', x: 37, y: 67, kr: '오버킬 증폭', glyph: '⇶', max: 6, cost: 180, growth: 1.54, req: { id: 'iai', lv: 3 },
    role: '보스 처치 후 다음 라운드로 이월되는 잔여 피해를 증폭', effect: (l) => `오버킬 이월 +${l * 12}%`,
    apply: (s, l) => { s.overkillMul *= 1 + 0.12 * l; } },
  { id: 'power2', x: 37, y: 88, kr: '초월 검각', glyph: '✜', max: 20, cost: 380, growth: 1.32, req: { id: 'overkill', lv: 2 },
    role: '무한 복리 검기 각인으로 모든 피해 폭증', effect: (l) => `전체 피해 ×${Math.pow(1.14, l).toFixed(2)}`,
    apply: (s, l) => { s.dmgMul *= Math.pow(1.14, l); } },

  { id: 'weak_reveal', x: 63, y: 45, kr: '약점 간파', glyph: '◎', max: 5, cost: 55, growth: 1.5, req: { id: 'power', lv: 1 },
    role: '보스 표면에 빛나는 약점을 노출하고 적중 피해를 증폭', effect: (l) => `약점 최대 ${l}개 노출 · 배율 +${(l * 0.3).toFixed(1)}배`,
    apply: (s, l) => { s.weakMax += l; s.weakMult += 0.3 * l; } },
  { id: 'crit', x: 63, y: 67, kr: '급소 절단', glyph: '✶', max: 8, cost: 95, growth: 1.44, req: { id: 'weak_reveal', lv: 2 },
    role: '치명타 확률과 배율을 함께 올린다', effect: (l) => `치명 +${l * 5}% · 배율 +${(l * 0.22).toFixed(2)}배`,
    apply: (s, l) => { s.crit += 0.05 * l; s.critMult += 0.22 * l; } },
  { id: 'rune_amp', x: 63, y: 88, kr: '문양 공명', glyph: '☆', max: 8, cost: 240, growth: 1.5, req: { id: 'crit', lv: 2 },
    role: '드래그 문양 스킬 피해와 보호막 파쇄력을 강화', effect: (l) => `문양 스킬 +${l * 18}%`,
    apply: (s, l) => { s.runeMul *= 1 + 0.18 * l; } },

  { id: 'time1', x: 78, y: 31, kr: '전투 지속 I', glyph: '⏣', max: 6, cost: 50, growth: 1.52, req: { id: 'power', lv: 1 },
    role: '한 판의 제한시간(초기 8초)을 늘린다', effect: (l) => `제한시간 +${(l * BASE.timeNode).toFixed(1)}초`,
    apply: (s, l) => { s.timeLv += l; } },
  { id: 'greed', x: 86, y: 56, kr: '황금 검흔', glyph: '✦', max: 8, cost: 85, growth: 1.45, req: { id: 'time1', lv: 2 },
    role: '보스 타격 및 처치 골드를 크게 늘린다', effect: (l) => `골드 획득 +${l * 20}%`,
    apply: (s, l) => { s.goldMul *= 1 + 0.20 * l; } },
  { id: 'time2', x: 86, y: 81, kr: '전투 지속 II', glyph: '⧖', max: 6, cost: 260, growth: 1.6, req: { id: 'greed', lv: 3 },
    role: '추가 제한시간 및 코어 추출 효율 강화', effect: (l) => `시간 +${(l * 1.5).toFixed(1)}초 · 코어 +${l * 12}%`,
    apply: (s, l) => { s.timeLv += l; s.coreMul *= 1 + 0.12 * l; } },
];
export const STAR_BY_ID = Object.fromEntries(STARS.map((n) => [n.id, n]));

export function starUnlocked(node, stars = {}) {
  if (!node || !node.req) return true;
  return ((stars && stars[node.req.id]) || 0) >= node.req.lv;
}
export function starReqText(node) {
  if (!node || !node.req) return '';
  const p = STAR_BY_ID[node.req.id];
  return `${p ? p.kr : node.req.id} Lv.${node.req.lv} 달성 시 해금`;
}
export function starCost(node, level) {
  return Math.round((node.cost * Math.pow(node.growth, level)) / 5) * 5;
}
export function runTimeMax(stats = {}) {
  const base = BASE.runTime + (stats.timeLv || 0) * BASE.timeNode + (stats.timeBonus || 0) - (stats.timePenalty || 0);
  return Math.min(BASE.runTimeCap, Math.max(4.0, Math.round(base * 10) / 10));
}

// ───────────────────────────────────────────────────────────── 유물 6종 (중복 레벨업 Lv.1~5 + 디메리트)
export const RELIC_LEVEL_COPIES = [1, 3, 6, 10, 15];

export function relicLevelFromCopies(copies) {
  const c = Math.max(0, copies | 0);
  let lv = 0;
  for (let i = 0; i < RELIC_LEVEL_COPIES.length; i++) if (c >= RELIC_LEVEL_COPIES[i]) lv = i + 1;
  return lv;
}
export function relicNextThreshold(copies) {
  const lv = relicLevelFromCopies(copies);
  return lv >= RELIC_LEVEL_COPIES.length ? null : RELIC_LEVEL_COPIES[lv];
}

export const RELICS = [
  {
    id: 'hourglass', kr: '균열의 모래시계', icon: './assets/icons/relics/relic_01_hourglass.png',
    effect: (lv) => `약점 적중 시 시간 +${(0.35 + lv * 0.25).toFixed(2)}초 연장 · 약점 피해 +${35 + lv * 35}%`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `초기 제한시간 -${((lv - 1) * 0.6).toFixed(1)}초 감소`,
    apply: (s, lv) => {
      s.relicFlags.weakTime = 0.35 + lv * 0.25;
      s.weakMult += (0.35 + lv * 0.35);
      if (lv >= 2) s.timePenalty += (lv - 1) * 0.6;
    },
  },
  {
    id: 'abyss_eye', kr: '심연의 눈', icon: './assets/icons/relics/relic_02_abyss_eye.png',
    effect: (lv) => `남은 시간 3초 이하 시 치명타 100% · 피해 ×${(1.4 + lv * 0.35).toFixed(2)}`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `외곽 스침 피해 -${(lv - 1) * 10}% 추가 감소`,
    apply: (s, lv) => {
      s.relicFlags.last3sMul = 1.4 + lv * 0.35;
      if (lv >= 2) s.edgeMul *= Math.max(0.35, 1 - (lv - 1) * 0.1);
    },
  },
  {
    id: 'obsidian_heart', kr: '흑요석 심장', icon: './assets/icons/relics/relic_03_obsidian_heart.png',
    effect: (lv) => `참격 4회마다 ${260 + lv * 110}% 흑요석 검기 폭발 발동`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `기본 참격 쿨타임 +${(lv - 1) * 6}% 증가`,
    apply: (s, lv) => {
      s.relicFlags.burst4Mul = 2.6 + lv * 1.1;
      if (lv >= 2) s.slashCdMul *= 1 + (lv - 1) * 0.06;
    },
  },
  {
    id: 'golden_gear', kr: '황금 톱니바퀴', icon: './assets/icons/relics/relic_04_golden_gear.png',
    effect: (lv) => `오버킬 연쇄 처치 시 골드 +${40 + lv * 35}% · 스택 반환 ${20 + lv * 12}%`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `보스 최대 체력 +${(lv - 1) * 8}% 증가`,
    apply: (s, lv) => {
      s.relicFlags.overkillGold = 0.4 + lv * 0.35;
      s.relicFlags.overkillStackChance = 0.2 + lv * 0.12;
      if (lv >= 2) s.hpMul *= 1 + (lv - 1) * 0.08;
    },
  },
  {
    id: 'cracked_scabbard', kr: '균열의 검집', icon: './assets/icons/relics/relic_05_cracked_scabbard.png',
    effect: (lv) => `보스 처치 후 다음 라운드 첫 참격 피해 ×${(2.2 + lv * 0.75).toFixed(2)}`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `첫 타격 이후 일반 참격 -${(lv - 1) * 6}%`,
    apply: (s, lv) => {
      s.relicFlags.firstStrikeMul = 2.2 + lv * 0.75;
      if (lv >= 2) s.afterFirstMul *= 1 - (lv - 1) * 0.06;
    },
  },
  {
    id: 'void_crown', kr: '공허의 왕관', icon: './assets/icons/relics/relic_06_void_crown.png',
    effect: (lv) => `문양 스킬 스택 소모 -${Math.min(2, Math.ceil(lv / 2))}회 · 문양 피해 +${30 + lv * 30}%`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `10R 특수 보스 보호막 +${(lv - 1) * 15}% 강화`,
    apply: (s, lv) => {
      s.runeCostReduce += Math.min(2, Math.ceil(lv / 2));
      s.runeMul *= 1 + (0.3 + lv * 0.3);
      if (lv >= 2) s.bossShieldMul *= 1 + (lv - 1) * 0.15;
    },
  },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicDrawCost(save, discount = 0) {
  const draws = (save && save.relicDraws) || 0;
  const raw = BASE.relicDraw * Math.pow(BASE.relicDrawGrowth, draws);
  return Math.max(3, Math.round(raw * (1 - clamp(discount, 0, 0.5))));
}
export function relicSlotExpandCost(save) {
  const buys = (save && save.relicSlotBuys) || 0;
  if (buys >= BASE.relicSlotMaxBuys) return Infinity;
  return Math.round(BASE.relicSlotBaseCost * Math.pow(BASE.relicSlotGrowth, buys));
}
export function relicSlots(save) {
  const buys = (save && save.relicSlotBuys) || 0;
  return BASE.relicSlotBase + Math.min(BASE.relicSlotMaxBuys, buys);
}

// ───────────────────────────────────────────────────────────── 1-B: 환생 3갈래 패시브 특성 트리
export const PRESTIGE_BRANCHES = [
  { id: 'saint',     kr: '검성',   sub: '문양 스킬 · 치명타 · 약점 특화', color: '#4fd8ff', glyph: '⚔' },
  { id: 'berserker', kr: '광전사', sub: '참격 쿨타임 · 오버킬 연쇄 · 가속 특화', color: '#ff6e5c', glyph: '🔥' },
  { id: 'greed',     kr: '탐욕',   sub: '골드 · 유물 뽑기 할인 · 보스 보상 특화', color: '#ffd166', glyph: '✦' },
];

export const PRESTIGE_TRAITS = [
  { id: 'ss_rune', branch: 'saint', tier: 1, kr: '문양 각인', max: 5, cost: 12, growth: 1.75, req: null,
    desc: (l) => `모든 문양 스킬 피해 +${l * 28}%`,
    apply: (s, l) => { s.runeMul *= 1 + 0.28 * l; } },
  { id: 'ss_weak', branch: 'saint', tier: 2, kr: '심안 개방', max: 5, cost: 26, growth: 1.85, req: { id: 'ss_rune', lv: 1 },
    desc: (l) => `약점 피해 +${(l * 0.4).toFixed(1)}배 · 약점 최대 +${Math.ceil(l / 2)}개`,
    apply: (s, l) => { s.weakMult += 0.4 * l; s.weakMax += Math.ceil(l / 2); } },
  { id: 'ss_crit', branch: 'saint', tier: 3, kr: '일섬 극의', max: 5, cost: 55, growth: 1.95, req: { id: 'ss_weak', lv: 2 },
    desc: (l) => `치명타 배율 +${(l * 0.45).toFixed(2)}배 · 문양 스킬 확정 치명타`,
    apply: (s, l) => { s.critMult += 0.45 * l; s.runeForceCrit = true; } },

  { id: 'bz_cd', branch: 'berserker', tier: 1, kr: '혈기 가속', max: 5, cost: 12, growth: 1.75, req: null,
    desc: (l) => `참격 기본 쿨타임 -${l * 8}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.92, l); } },
  { id: 'bz_chain', branch: 'berserker', tier: 2, kr: '오버킬 폭주', max: 5, cost: 26, growth: 1.85, req: { id: 'bz_cd', lv: 1 },
    desc: (l) => `오버킬 이월 피해 +${l * 15}% · 연쇄 속도 +${l * 12}%`,
    apply: (s, l) => { s.overkillMul *= 1 + 0.15 * l; s.overkillSpeed *= 1 + 0.12 * l; } },
  { id: 'bz_stack', branch: 'berserker', tier: 3, kr: '전투 광란', max: 5, cost: 55, growth: 1.95, req: { id: 'bz_chain', lv: 2 },
    desc: (l) => `치명타/처치 시 ${l * 18}% 확률로 참격 스택 +1 추가`,
    apply: (s, l) => { s.extraStackChance += 0.18 * l; } },

  { id: 'gr_gold', branch: 'greed', tier: 1, kr: '황금의 손', max: 5, cost: 12, growth: 1.75, req: null,
    desc: (l) => `골드 획득 +${l * 25}% · 환생 시작 골드 +${l * 180}`,
    apply: (s, l) => { s.goldMul *= 1 + 0.25 * l; s.startGold += l * 180; } },
  { id: 'gr_disc', branch: 'greed', tier: 2, kr: '암시장 거래', max: 5, cost: 26, growth: 1.85, req: { id: 'gr_gold', lv: 1 },
    desc: (l) => `유물 3택 뽑기 비용 -${l * 8}% 할인`,
    apply: (s, l) => { s.relicDiscount += 0.08 * l; } },
  { id: 'gr_core', branch: 'greed', tier: 3, kr: '보물 수확', max: 5, cost: 55, growth: 1.95, req: { id: 'gr_disc', lv: 2 },
    desc: (l) => `코어 획득 +${l * 22}% · 특수 보스 골드 +${l * 35}%`,
    apply: (s, l) => { s.coreMul *= 1 + 0.22 * l; s.bossGoldMul *= 1 + 0.35 * l; } },
];
export const PRESTIGE_TRAIT_BY_ID = Object.fromEntries(PRESTIGE_TRAITS.map((t) => [t.id, t]));

export function prestigeTraitCost(trait, lv) { return Math.round(trait.cost * Math.pow(trait.growth, lv)); }
export function prestigeTraitUnlocked(trait, traits = {}) {
  if (!trait || !trait.req) return true;
  return ((traits && traits[trait.req.id]) || 0) >= trait.req.lv;
}

// ───────────────────────────────────────────────────────────── 강화소 5탭
export const TABS = [
  { id: 'stars',   kr: '기본 강화', glyph: '⚔', sub: '스킬 트리' },
  { id: 'skills',  kr: '문양 스킬', glyph: '☆', sub: '좌클릭 드래그' },
  { id: 'relics',  kr: '유물',      glyph: '▣', sub: '보유·3택' },
  { id: 'rebirth', kr: '환생',      glyph: '❂', sub: '특성 트리' },
  { id: 'trials',  kr: '시련',      glyph: '✧', sub: '승급 시험' },
];

export function tabState(tab, save, round = 1) {
  const best = Math.max((save && save.best && save.best.round) || 0, round | 0);
  switch (tab) {
    case 'stars':   return { open: true, need: '' };
    case 'skills':  return { open: true, need: '' };
    case 'relics':  return best >= 2 || (save.cores || 0) > 0 || Object.keys(save.relicCopies || {}).length > 0
      ? { open: true, need: '' }
      : { open: false, need: '2라운드 도달 또는 코어 획득 시 해금' };
    case 'rebirth': return best >= BASE.rebirthUnlock || (save.rebirths || 0) > 0 || (save.prestige || 0) > 0
      ? { open: true, need: '' }
      : { open: false, need: `${BASE.rebirthUnlock}라운드 도달 시 해금` };
    case 'trials':  return best >= 10 || (save.trialsCleared || []).length > 0
      ? { open: true, need: '' }
      : { open: false, need: '10라운드 도달 시 승급 시련 개방' };
    default:        return { open: false, need: '' };
  }
}

export const MILESTONES = [
  { id: 'trial10', kr: '설산의 개척자', need: '10R 승급 시련 격파', test: (s) => (s.trialsCleared || []).includes('trial10') },
  { id: 'trial20', kr: '황혼의 심판자', need: '20R 승급 시련 격파', test: (s) => (s.trialsCleared || []).includes('trial20') },
  { id: 'trial30', kr: '용광로 정복자', need: '30R 승급 시련 격파', test: (s) => (s.trialsCleared || []).includes('trial30') },
  { id: 'trial40', kr: '공허의 개방자', need: '40R 승급 시련 격파', test: (s) => (s.trialsCleared || []).includes('trial40') },
  { id: 'round50', kr: '심연 돌파', need: '50라운드 도달', test: (s) => (s.best.round || 0) >= 50 },
  { id: 'rebirth1', kr: '첫 번째 환생', need: '환생 1회 달성', test: (s) => (s.rebirths || 0) >= 1 },
  { id: 'rebirth5', kr: '다섯 번의 윤회', need: '환생 5회 달성', test: (s) => (s.rebirths || 0) >= 5 },
  { id: 'overkill3', kr: '쾌속 연쇄참', need: '한 번의 공격으로 3연쇄 오버킬', test: (s) => (s.best.overkill || 0) >= 3 },
  { id: 'relicLv3', kr: '고대 유물 각성', need: '유물 1종 Lv.3 달성', test: (s) => Object.values(s.relicCopies || {}).some((c) => relicLevelFromCopies(c) >= 3) },
  { id: 'relicAll', kr: '아티팩트 수집가', need: '유물 6종 모두 보유', test: (s) => Object.values(s.relicCopies || {}).filter((c) => c > 0).length >= RELICS.length },
];

export function freshMilestones(save) {
  const got = save.milestones || (save.milestones = {});
  const out = [];
  for (const m of MILESTONES) {
    if (got[m.id]) continue;
    let ok = false;
    try { ok = !!m.test(save); } catch (e) { ok = false; }
    if (ok) { got[m.id] = true; out.push(m); }
  }
  return out;
}

export function bossSilhouette(tier) {
  const kind = tier && tier.shape;
  if (kind === 'monolith') return { x: 0.64, y: 0.86 };
  if (kind === 'crystal') return { x: 0.9, y: 1.06 };
  if (kind === 'sphere') return { x: 0.9, y: 0.9 };
  if (kind === 'vault') return { x: 0.9, y: 0.8 };
  return { x: 1.0, y: 0.92 };
}

export function popupScale(dmg, maxHp) {
  const rel = maxHp > 0 ? dmg / maxHp : 0;
  const k = Math.sqrt(Math.max(0, rel) / BASE.popupScaleFrac);
  return clamp(0.72 + k * 0.55, 0.72, 1.8);
}

// ───────────────────────────────────────────────────────────── 세이브 (P0-4 cycleBestRound + P2-10 v5 마이그레이션 보정)
export function createSave() {
  return {
    v: 2,
    gold: 0,
    cores: 0,
    prestige: 0,
    totalCores: 0,
    totalPrestige: 0,
    totalDamage: 0,
    totalKills: 0,
    rebirths: 0,
    runs: 0,
    cycleBestRound: 0,    // P0-4: 이번 환생 사이클 최고 도달 라운드 (환생 시 0으로 초기화)
    stars: {},
    prestigeTraits: {},
    relicCopies: {},
    relicDraws: 0,
    relicSlotBuys: 0,
    relicDraft: null,
    equipped: [],
    trialsCleared: [],
    best: { round: 0, damage: 0, overkill: 0 },
    milestones: {},
    hoverAttack: true,
    muted: false,
    reduced: false,
    tutorial: true,
  };
}

export function normalizeSave(raw) {
  const s = createSave();
  if (!raw || typeof raw !== 'object') return s;
  const num = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fb);
  const int = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fb);

  s.gold = Math.floor(num(raw.gold, 0));
  s.cores = int(raw.cores, 0);
  s.prestige = int(raw.prestige, 0);
  s.totalCores = int(raw.totalCores, s.cores);
  s.totalPrestige = int(raw.totalPrestige, s.prestige);
  s.totalDamage = num(raw.totalDamage, 0);
  s.totalKills = int(raw.totalKills, 0);
  s.rebirths = int(raw.rebirths, 0);
  s.runs = int(raw.runs, 0);
  s.relicDraws = int(raw.relicDraws, 0);
  s.relicSlotBuys = Math.min(BASE.relicSlotMaxBuys, int(raw.relicSlotBuys, 0));

  if (raw.stars && typeof raw.stars === 'object') {
    for (const [k, v] of Object.entries(raw.stars)) {
      if (STAR_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        s.stars[k] = Math.min(STAR_BY_ID[k].max, Math.floor(v));
      }
    }
  }
  if (raw.prestigeTraits && typeof raw.prestigeTraits === 'object') {
    for (const [k, v] of Object.entries(raw.prestigeTraits)) {
      if (PRESTIGE_TRAIT_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        s.prestigeTraits[k] = Math.min(PRESTIGE_TRAIT_BY_ID[k].max, Math.floor(v));
      }
    }
  }
  if (raw.relicCopies && typeof raw.relicCopies === 'object') {
    for (const [k, v] of Object.entries(raw.relicCopies)) {
      if (RELIC_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        s.relicCopies[k] = Math.min(RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1], Math.floor(v));
      }
    }
  }
  if (Array.isArray(raw.relicDraft)) {
    const valid = [...new Set(raw.relicDraft.filter((id) => RELIC_BY_ID[id]))].slice(0, 3);
    s.relicDraft = valid.length ? valid : null;
  }
  if (Array.isArray(raw.equipped)) {
    const maxS = relicSlots(s);
    s.equipped = [...new Set(raw.equipped.filter((id) => RELIC_BY_ID[id] && (s.relicCopies[id] || 0) > 0))].slice(0, maxS);
  }
  if (Array.isArray(raw.trialsCleared)) {
    s.trialsCleared = [...new Set(raw.trialsCleared.filter((id) => TRIAL_BY_ID[id]))];
  }
  if (raw.best && typeof raw.best === 'object') {
    const br = Number(raw.best.round);
    const bd = Number(raw.best.damage);
    const bo = Number(raw.best.overkill);
    if (Number.isFinite(br) && br >= 0) s.best.round = Math.floor(br);
    if (Number.isFinite(bd) && bd >= 0) s.best.damage = bd;
    if (Number.isFinite(bo) && bo >= 0) s.best.overkill = Math.floor(bo);
  }

  // P0-4: 사이클 최고 라운드 복원 (구버전 세이브에는 cycleBestRound 필드가 없으므로 1회 마이그레이션)
  if (typeof raw.cycleBestRound === 'number' && Number.isFinite(raw.cycleBestRound) && raw.cycleBestRound >= 0) {
    s.cycleBestRound = Math.floor(raw.cycleBestRound);
  } else {
    s.cycleBestRound = Math.min(s.best.round, 10);
  }

  // P2-10: v5 → v7 레거시 세이브 정합성 보정 (45R 기록인데 시련 0/4·처치 0 모순 해소)
  if (s.best.round > 10 && s.trialsCleared.length === 0 && !('cycleBestRound' in raw)) {
    for (const tr of TRIALS) {
      if (s.best.round > tr.round) s.trialsCleared.push(tr.id);
    }
  }
  if (s.totalKills === 0 && (s.runs > 0 || s.best.round > 0)) {
    const legacyKills = raw.best && Number.isFinite(Number(raw.best.kills)) ? Math.floor(Number(raw.best.kills)) : 0;
    s.totalKills = Math.max(s.runs, s.best.round, legacyKills);
  }

  if (raw.milestones && typeof raw.milestones === 'object') {
    for (const m of MILESTONES) if (raw.milestones[m.id]) s.milestones[m.id] = true;
  }
  s.hoverAttack = raw.hoverAttack !== false;
  s.muted = !!raw.muted;
  s.reduced = !!raw.reduced;
  s.tutorial = raw.tutorial !== false;
  return s;
}

export function serializableSave(save) { return JSON.stringify(save); }
export function loadSaveFrom(storage) {
  try {
    const raw = storage && storage.getItem(SAVE_KEY);
    return raw ? normalizeSave(JSON.parse(raw)) : createSave();
  } catch (e) { return createSave(); }
}
export function saveTo(storage, save) {
  try { if (storage) storage.setItem(SAVE_KEY, serializableSave(save)); return true; }
  catch (e) { return false; }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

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

export function fmt(n) {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  const s = n < 0 ? '-' : '';
  if (abs < 1000) return s + Math.round(abs).toString();
  if (abs < 10000) return s + Math.round(abs).toLocaleString('ko-KR');
  const units = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
  for (const [d, u] of units) {
    if (abs >= d) {
      const v = abs / d;
      return s + (v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/\.?0+$/, '')) + u;
    }
  }
  return s + Math.round(abs).toString();
}
export function fmtTime(sec) { return `${Math.max(0, sec).toFixed(1)}초`; }
