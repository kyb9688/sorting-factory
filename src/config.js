// MONOLITH BREAKER — v6 게임 데이터 · 곡선 · 규칙 (이슈 #2 2차 전면 개편)
//
// · 5챕터 2D 배경(밝음 → 어두움) + 챕터별 배경 특수효과
// · 참격 단일화 + 내부 쿨타임(초기 1.0초 → 업그레이드로 단축) + 드래그 문양 스킬 4종(참격 스택 소모)
// · 오버킬 데미지 이월 & 고속 연쇄 처치
// · 초기 런 시간 8초 · 비선형 보스 HP 곡선 · 10R 단위 특수 스킬 보스 · 약점 노출 & 외곽 타격 차등
// · 연결형 기본 강화 스킬트리 · 보유 유물 전용 + 중복 레벨업(Lv.1~5) & 디메리트
// · 환생 포인트 분리 + 1-B 3갈래 패시브 특성 트리(검성/광전사/탐욕) + 2-A 10R 자유 환생
// · 시련 3-C: 10R/20R/30R/40R 1회성 승급 시련 보스(다음 챕터 배경 + 문양 스킬 해금)

export const SAVE_KEY = 'ssmonolith.steam.v2';
export const CACHE = '20261203v6';
export const VERSION = '6.0.0';

// ───────────────────────────────────────────────────────────── 기본 상수
export const BASE = {
  power: 24,            // 기본 참격 공격력 (R1 보스 HP ~99 → 약 3~4회 참격 또는 2회 일섬으로 격파)
  slashCd: 1.0,         // 초기 참격 내부 쿨타임 (1.0초 → 강화 시 최소 0.12초까지 단축)
  slashCdMin: 0.12,
  crit: 0.10,
  critMult: 1.85,
  iaiMult: 1.55,        // 중심 관통 일섬 배율
  edgeMult: 0.35,       // 외곽 모서리 스침 피해 배율 (중심 대비 대폭 감소)
  weakMult: 2.2,        // 약점 관통 추가 배율
  runTime: 8.0,         // 런 시작 기본 제한시간: 8초!
  runTimeCap: 36.0,
  timeNode: 1.5,
  goldBase: 65,
  goldGrowth: 1.24,
  coreBase: 2,
  corePerRound: 0.45,
  relicDraw: 8,         // 1회차 유물 3택 뽑기 코어 비용
  relicDrawGrowth: 1.28, // 뽑기 횟수마다 점진 상승
  relicSlotBase: 3,
  relicSlotMaxBuys: 3,
  relicSlotBaseCost: 35,
  relicSlotGrowth: 2.1,
  rebirthUnlock: 10,    // 2-A: 최소 10R 돌파 시 자유 환생
  breakHold: 0.44,
  overkillHold: 0.10,   // 오버킬 고속 연쇄 처치 간격 (0.08~0.14초)
  endHold: 0.72,
  sealLife: 3.6,
  minStroke: 36,
  popupMinFrac: 0.008,
  popupScaleFrac: 0.14,
  wallRounds: [10, 20, 30, 40, 50],
};

// ───────────────────────────────────────────────────────────── 비선형 보스 체력 곡선
// 채택 수식: HP(r) = Math.round(95 * 1.26^(r-1) * (1 + 0.045 * r^2) * specialMul)
// 근거:
//  - R1: 99 HP (초기 8초·1.0초 쿨타임으로 첫 판에 1~2R 돌파, 초반 손맛 확보)
//  - R5: 509 HP, R10(특수): 7,733 HP (기본 트리 1~2단계 강화 후 돌파)
//  - R20(특수): 269,500 HP, R30(특수): 5.9M HP, R50(특수): 2.4B HP
//  - 지수(1.26^r)와 다항(1+0.045r^2) 혼합으로 선형 지루함 제거 & 환생·유물·문양 스킬 시너지 체감 극대화
export const HP = {
  base: 95,
  growth: 1.26,
  poly: 0.045,
  specialMul: 1.85,
};

export function isWallRound(round) {
  const r = Math.max(1, round | 0);
  return r >= 10 && r % 10 === 0;
}

export function wallStep(round) {
  if (!isWallRound(round)) return 1.0;
  return round <= 40 ? HP.specialMul : 1.28;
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

// 2-A: 도달 라운드가 높을수록 환생 포인트 기하급수적 증가
export function prestigeGain(peakRound) {
  const r = Math.max(0, peakRound | 0);
  if (r < BASE.rebirthUnlock) return 0;
  return Math.max(12, Math.floor(10 * Math.pow(r - 8, 1.58)));
}

// 하위 호환 별칭
export const rebirthCores = prestigeGain;

// ───────────────────────────────────────────────────────────── 5챕터 배경 (밝음 → 어두움) & 배경 특수효과
export const CHAPTERS = [
  {
    id: 'ch1', index: 0, from: 1, to: 10,
    kr: '오파츠 연구소', bg: './assets/bg/bg_01_bright_lab.png',
    tone: 'bright',
    fxTitle: '청명한 연구실',
    fxDesc: '특수 페널티 없음 · 기본 참격 훈련 구간',
    fxBadge: '☀ 연구소 · 표준 환경',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0, timeDrain: 1.0, sealDrift: false,
    needTrial: null,
  },
  {
    id: 'ch2', index: 1, from: 11, to: 20,
    kr: '설산 고대 유적', bg: './assets/bg/bg_02_frost_peak.png',
    tone: 'frost',
    fxTitle: '빙결 한기',
    fxDesc: '혹한으로 인해 참격 쿨타임 +15%',
    fxBadge: '❄ 빙결 한기 · 참격 쿨 +15%',
    slashCdMul: 1.15, edgeMul: 1.0, shieldFrac: 0, timeDrain: 1.0, sealDrift: false,
    needTrial: 'trial10',
  },
  {
    id: 'ch3', index: 2, from: 21, to: 30,
    kr: '황혼 거석 신전', bg: './assets/bg/bg_03_twilight_ruins.png',
    tone: 'twilight',
    fxTitle: '황혼의 장막',
    fxDesc: '외곽 모서리 스침 피해 추가 -30% 감소',
    fxBadge: '🌇 황혼 장막 · 외곽 피해 -30%',
    slashCdMul: 1.0, edgeMul: 0.70, shieldFrac: 0, timeDrain: 1.0, sealDrift: false,
    needTrial: 'trial20',
  },
  {
    id: 'ch4', index: 3, from: 31, to: 40,
    kr: '심해 용광로', bg: './assets/bg/bg_04_abyss_forge.png',
    tone: 'forge',
    fxTitle: '용광로 화염막',
    fxDesc: '모든 보스가 최대 체력 14% 화염 보호막을 전개',
    fxBadge: '🔥 화염막 · 보스 보호막 14%',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0.14, timeDrain: 1.0, sealDrift: false,
    needTrial: 'trial30',
  },
  {
    id: 'ch5', index: 4, from: 41, to: 9999,
    kr: '공허 성소', bg: './assets/bg/bg_05_void_sanctum.png',
    tone: 'void',
    fxTitle: '공허 시간 왜곡',
    fxDesc: '타이머 소모 속도 +15% · 보스 약점이 끊임없이 이동',
    fxBadge: '✦ 공허 왜곡 · 시간 +15% · 약점 이동',
    slashCdMul: 1.05, edgeMul: 0.85, shieldFrac: 0.08, timeDrain: 1.15, sealDrift: true,
    needTrial: 'trial40',
  },
];

export function chapterForRound(round) {
  const r = Math.max(1, round | 0);
  for (const ch of CHAPTERS) if (r >= ch.from && r <= ch.to) return ch;
  return CHAPTERS[CHAPTERS.length - 1];
}

// 3D 보스 조형 티어 (5챕터와 1:1 매칭 · 챕터 진입 시 체력 단조 증가 보장)
export const TIERS = [
  { id: 'rubble',   kr: '잔해 덩어리',   from: 1,  to: 10,   shape: 'rock',     body: '#8b95a4', shade: '#4c5666', hi: '#e8f0fa', accent: '#4fd8ff', accent2: '#7ceaff', ember: '#ffbc6b', hpMul: 1.0, desc: '고대 연구소에 봉인된 거친 현무암 오파츠 파편.' },
  { id: 'vault',    kr: '빙결 금고',     from: 11, to: 20,   shape: 'vault',    body: '#9a7a42', shade: '#4d3a1a', hi: '#ffe5a8', accent: '#7ceaff', accent2: '#ffd166', ember: '#7ceaff', hpMul: 1.6, desc: '설산 유적에 묻힌 황동·강철 장갑의 고대 금고.' },
  { id: 'reactor',  kr: '황혼 융합로',   from: 21, to: 30,   shape: 'sphere',   body: '#6e8ba8', shade: '#2a3d52', hi: '#dff4ff', accent: '#ffb25c', accent2: '#4fd8ff', ember: '#ff9642', hpMul: 2.6, desc: '황혼 신전 중앙에서 자이로 링이 회전하는 에너지 핵.' },
  { id: 'obsidian', kr: '흑요석 거신',   from: 31, to: 40,   shape: 'crystal',  body: '#2c1e28', shade: '#120a10', hi: '#ff9e70', accent: '#ff5d38', accent2: '#ffd166', ember: '#ff4818', hpMul: 4.3, desc: '심해 용광로의 마그마를 품은 고광택 흑요석 거신.' },
  { id: 'void',     kr: '공허 오벨리스크', from: 41, to: 9999, shape: 'monolith', body: '#1a233a', shade: '#090e1c', hi: '#9ef4ff', accent: '#4fd8ff', accent2: '#c9a227', ember: '#a28cff', hpMul: 7.2, desc: '심연 성소에서 시공간을 왜곡하는 최종 공허 석주.' },
];

export function tierForRound(round) {
  const r = Math.max(1, round | 0);
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

// 10R 단위 특수 스킬 보스 기믹 정의
export const SPECIAL_BOSS_GIMMICKS = {
  10: { name: '빙결 방벽', desc: '체력 65%·30%에서 최대 HP 25% 보호막 전개', shieldPct: 0.25, drainEvery: 0, drift: false },
  20: { name: '서리 마력 흡수', desc: '4.5초마다 참격 스택 2회 흡수 + 보호막 22%', shieldPct: 0.22, drainEvery: 4.5, drainAmt: 2, drift: false },
  30: { name: '황혼의 이동 표식', desc: '약점이 빠르게 이동하며 외곽 반사 + 보호막 25%', shieldPct: 0.25, drainEvery: 0, drift: true },
  40: { name: '용광로 열기 장벽', desc: '두꺼운 화염 보호막 32% + 5초마다 스택 2회 소각', shieldPct: 0.32, drainEvery: 5.0, drainAmt: 2, drift: false },
  50: { name: '공허 차원 붕괴', desc: '보호막 35% + 스택 흡수 + 고속 이동 약점 복합', shieldPct: 0.35, drainEvery: 4.0, drainAmt: 2, drift: true },
};

export function specialBossSpec(round) {
  if (!isWallRound(round)) return null;
  if (round >= 50) return SPECIAL_BOSS_GIMMICKS[50];
  return SPECIAL_BOSS_GIMMICKS[round] || SPECIAL_BOSS_GIMMICKS[10];
}

// ───────────────────────────────────────────────────────────── 2D 에셋 경로 상수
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

// ───────────────────────────────────────────────────────────── 드래그 문양 스킬 4종 (참격 횟수 스택 차감)
export const RUNE_SKILLS = [
  {
    id: 'star', key: '1', kr: '오각성 폭발', shapeKr: '별(☆) 그리기',
    icon: './assets/icons/skills/skill_star.png',
    cost: 5, cd: 3.5, dmgMul: 4.6,
    color: '#4fd8ff', color2: '#ffe599',
    needTrial: null,
    effectShort: '460% 범위 폭발 + 2.2초 시간 빙결',
    desc: '화면에 별 모양(또는 지그재그 3회 이상 꺾임)을 드래그하면 검기 별이 폭발하며 보스에게 460% 피해를 입히고 2.2초간 타이머와 보스 패턴을 빙결한다.',
  },
  {
    id: 'lightning', key: '2', kr: '뇌전 연쇄참', shapeKr: '번개(⚡) 그리기',
    icon: './assets/icons/skills/skill_lightning.png',
    cost: 6, cd: 4.5, dmgMul: 1.45, hits: 5,
    color: '#7ef3ff', color2: '#ffd166',
    needTrial: 'trial10',
    effectShort: '5연속 145% 연쇄 참격 + 보호막 2.5배 파쇄',
    desc: '화면에 번개 모양(Z자 꺾임)을 드래그하면 5연속 고속 뇌전 참격(총 725%)을 꽂아 넣고 보스 보호막에 2.5배 피해를 준다.',
  },
  {
    id: 'cross', key: '3', kr: '십자 대절단', shapeKr: 'X자(✕) 그리기',
    icon: './assets/icons/skills/skill_cross.png',
    cost: 8, cd: 5.5, dmgMul: 9.8,
    color: '#ffd166', color2: '#ffffff',
    needTrial: 'trial20',
    effectShort: '980% 확정 치명 대절단 + 보호막 즉시 붕괴',
    desc: '화면에 X자(교차 또는 왕복 대각선)를 드래그하면 보스를 양단하는 980% 확정 치명타를 가하고 전개된 보호막을 즉시 붕괴시킨다.',
  },
  {
    id: 'circle', key: '4', kr: '만월 광역참', shapeKr: '원형(○) 그리기',
    icon: './assets/icons/skills/skill_circle.png',
    cost: 10, cd: 6.5, dmgMul: 12.2,
    color: '#9eefff', color2: '#c9a227',
    needTrial: 'trial30',
    effectShort: '1,220% 광역 회전참 + 약점 3개 강제 노출',
    desc: '보스 주위를 원형으로 크게 휘감아 그리면 1,220% 광역 회전 참격을 터뜨리고 보스 표면에 빛나는 약점 3개를 즉시 노출한다.',
  },
];
export const RUNE_SKILL_BY_ID = Object.fromEntries(RUNE_SKILLS.map((s) => [s.id, s]));

export function runeSkillUnlocked(skillId, save) {
  const sk = RUNE_SKILL_BY_ID[skillId];
  if (!sk) return false;
  if (!sk.needTrial) return true;
  return !!(save && Array.isArray(save.trialsCleared) && save.trialsCleared.includes(sk.needTrial));
}

// ───────────────────────────────────────────────────────────── 3-C: 1회성 승급 시련 보스 (10R / 20R / 30R / 40R)
export const TRIALS = [
  {
    id: 'trial10', round: 10, kr: '10R 승급 시련 · 서리 수호자',
    sub: '2챕터 「설산 고대 유적」 & 문양 스킬 「뇌전 연쇄참」 해금 시험',
    hp: 9200, timeLimit: 12.0,
    chapterId: 'ch2', unlockSkill: 'lightning',
    bg: './assets/bg/bg_02_frost_peak.png',
    tierIdx: 1,
    gimmick: { shieldPct: 0.25, slashCdMul: 1.15, drainEvery: 0, drift: false },
    gimmickDesc: '빙결 한기(참격 쿨 +15%) · 25% 보호막 전개 · 12초 내 격파',
    rewardCores: 28, rewardPrestige: 18,
  },
  {
    id: 'trial20', round: 20, kr: '20R 승급 시련 · 황혼의 심판관',
    sub: '3챕터 「황혼 거석 신전」 & 문양 스킬 「십자 대절단」 해금 시험',
    hp: 310000, timeLimit: 14.0,
    chapterId: 'ch3', unlockSkill: 'cross',
    bg: './assets/bg/bg_03_twilight_ruins.png',
    tierIdx: 2,
    gimmick: { shieldPct: 0.28, edgeMul: 0.55, drainEvery: 4.5, drainAmt: 2, drift: false },
    gimmickDesc: '황혼 외곽 감소 · 4.5초마다 참격 스택 2 흡수 · 28% 보호막',
    rewardCores: 65, rewardPrestige: 50,
  },
  {
    id: 'trial30', round: 30, kr: '30R 승급 시련 · 용광로 군주',
    sub: '4챕터 「심해 용광로」 & 문양 스킬 「만월 광역참」 해금 시험',
    hp: 6800000, timeLimit: 16.0,
    chapterId: 'ch4', unlockSkill: 'circle',
    bg: './assets/bg/bg_04_abyss_forge.png',
    tierIdx: 3,
    gimmick: { shieldPct: 0.35, drainEvery: 5.0, drainAmt: 2, drift: true },
    gimmickDesc: '35% 화염 보호막 · 이동 약점 · 5초마다 스택 2 소각',
    rewardCores: 130, rewardPrestige: 110,
  },
  {
    id: 'trial40', round: 40, kr: '40R 승급 시련 · 공허의 감시자',
    sub: '5챕터 「공허 성소」 & 심연 무한 돌파 해금 시험',
    hp: 120000000, timeLimit: 18.0,
    chapterId: 'ch5', unlockSkill: null,
    bg: './assets/bg/bg_05_void_sanctum.png',
    tierIdx: 4,
    gimmick: { shieldPct: 0.38, timeDrain: 1.15, drainEvery: 4.0, drainAmt: 2, drift: true },
    gimmickDesc: '시간 가속 +15% · 38% 공허 보호막 · 이동 약점 + 스택 흡수',
    rewardCores: 260, rewardPrestige: 240,
  },
];
export const TRIAL_BY_ID = Object.fromEntries(TRIALS.map((t) => [t.id, t]));

// 현재 도달 가능한 최대 일반 라운드 (미통과 승급 시련 구간에서 잠금)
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
  const best = Math.max((save && save.best && save.best.round) || 0, curRound | 0);
  for (const t of TRIALS) {
    if (!cleared.includes(t.id)) {
      return { trial: t, ready: best >= t.round };
    }
  }
  return null;
}

// ───────────────────────────────────────────────────────────── 기본 강화: 연결형 노드 스킬트리 (골드 · 환생 전 유지)
// x, y 는 트리 캔버스(0~100%) 좌표, req는 부모 연결선 + 선행 조건
export const STARS = [
  // ── 중심 루트
  { id: 'power', x: 50, y: 12, kr: '검기 연마', glyph: '⚔', max: 10, cost: 30, growth: 1.38, req: null,
    role: '참격 기본 공격력을 올린다', effect: (l) => `참격 피해 +${l * 16}%`,
    apply: (s, l) => { s.powerMul *= Math.pow(1.16, l); } },

  // ── 좌상~좌하: 속도 · 쿨타임 축 (초기 1.0초 → 최종 0.14초대 난사!)
  { id: 'haste1', x: 24, y: 27, kr: '쾌검 가속 I', glyph: '»', max: 6, cost: 40, growth: 1.44, req: { id: 'power', lv: 1 },
    role: '참격 내부 쿨타임을 크게 줄인다', effect: (l) => `참격 쿨타임 -${l * 9}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.91, l); } },
  { id: 'haste2', x: 14, y: 50, kr: '쾌검 가속 II', glyph: '⚡', max: 6, cost: 130, growth: 1.48, req: { id: 'haste1', lv: 3 },
    role: '고속 발도로 참격 쿨타임을 추가 단축', effect: (l) => `참격 쿨타임 -${l * 9}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.91, l); } },
  { id: 'haste3', x: 14, y: 74, kr: '무한 난사', glyph: '∞', max: 5, cost: 420, growth: 1.62, req: { id: 'haste2', lv: 3 },
    role: '참격 쿨타임 극한 단축 + 20% 확률 스택 2배 획득', effect: (l) => `쿨 -${l * 8}% · 추가 스택 +${l * 12}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.92, l); s.extraStackChance += 0.12 * l; } },

  // ── 중좌: 위력 · 오버킬 축
  { id: 'iai', x: 37, y: 44, kr: '일섬 극대화', glyph: '◈', max: 8, cost: 65, growth: 1.42, req: { id: 'power', lv: 2 },
    role: '중심 관통 일섬 피해와 절단 범위를 강화', effect: (l) => `일섬 피해 +${l * 14}% · 범위 +${l * 4}%`,
    apply: (s, l) => { s.iaiBonus += 0.14 * l; s.rangeMul *= 1 + 0.04 * l; } },
  { id: 'overkill', x: 34, y: 67, kr: '오버킬 증폭', glyph: '⇶', max: 6, cost: 180, growth: 1.54, req: { id: 'iai', lv: 3 },
    role: '보스 처치 후 다음 라운드로 이월되는 잔여 피해를 증폭', effect: (l) => `오버킬 이월 +${l * 12}%`,
    apply: (s, l) => { s.overkillMul *= 1 + 0.12 * l; } },
  { id: 'power2', x: 34, y: 88, kr: '초월 검각', glyph: '✜', max: 20, cost: 380, growth: 1.32, req: { id: 'overkill', lv: 2 },
    role: '무한 복리 검기 각인으로 모든 피해 폭증', effect: (l) => `전체 피해 ×${Math.pow(1.14, l).toFixed(2)}`,
    apply: (s, l) => { s.dmgMul *= Math.pow(1.14, l); } },

  // ── 중우: 약점 · 치명타 · 문양 축
  { id: 'weak_reveal', x: 63, y: 44, kr: '약점 간파', glyph: '◎', max: 5, cost: 55, growth: 1.5, req: { id: 'power', lv: 1 },
    role: '보스 표면에 빛나는 약점을 노출하고 적중 피해를 증폭', effect: (l) => `약점 최대 ${l}개 노출 · 배율 +${(l * 0.3).toFixed(1)}배`,
    apply: (s, l) => { s.weakMax += l; s.weakMult += 0.3 * l; } },
  { id: 'crit', x: 66, y: 67, kr: '급소 절단', glyph: '✶', max: 8, cost: 95, growth: 1.44, req: { id: 'weak_reveal', lv: 2 },
    role: '치명타 확률과 배율을 함께 올린다', effect: (l) => `치명 +${l * 5}% · 배율 +${(l * 0.22).toFixed(2)}배`,
    apply: (s, l) => { s.crit += 0.05 * l; s.critMult += 0.22 * l; } },
  { id: 'rune_amp', x: 66, y: 88, kr: '문양 공명', glyph: '☆', max: 8, cost: 240, growth: 1.5, req: { id: 'crit', lv: 2 },
    role: '드래그 문양 스킬 피해와 보호막 파쇄력을 강화', effect: (l) => `문양 스킬 +${l * 18}%`,
    apply: (s, l) => { s.runeMul *= 1 + 0.18 * l; } },

  // ── 우상~우하: 시간 · 재화 축
  { id: 'time1', x: 76, y: 27, kr: '전투 지속 I', glyph: '⏣', max: 6, cost: 50, growth: 1.52, req: { id: 'power', lv: 1 },
    role: '한 판의 제한시간(초기 8초)을 늘린다', effect: (l) => `제한시간 +${(l * BASE.timeNode).toFixed(1)}초`,
    apply: (s, l) => { s.timeLv += l; } },
  { id: 'greed', x: 86, y: 50, kr: '황금 검흔', glyph: '✦', max: 8, cost: 85, growth: 1.45, req: { id: 'time1', lv: 2 },
    role: '보스 타격 및 처치 골드를 크게 늘린다', effect: (l) => `골드 획득 +${l * 20}%`,
    apply: (s, l) => { s.goldMul *= 1 + 0.20 * l; } },
  { id: 'time2', x: 86, y: 74, kr: '전투 지속 II', glyph: '⧖', max: 6, cost: 260, growth: 1.6, req: { id: 'greed', lv: 3 },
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

// ───────────────────────────────────────────────────────────── 유물 6종 (RPG 아티팩트 · 메커니즘 변화 + 중복 레벨업 & 디메리트)
// 누적 획득 수: Lv.1(1장) → Lv.2(3장) → Lv.3(6장) → Lv.4(10장) → Lv.5 MAX(15장)
export const RELIC_LEVEL_COPIES = [1, 3, 6, 10, 15];

export function relicLevelFromCopies(copies) {
  const c = Math.max(0, copies | 0);
  let lv = 0;
  for (let i = 0; i < RELIC_LEVEL_COPIES.length; i++) {
    if (c >= RELIC_LEVEL_COPIES[i]) lv = i + 1;
  }
  return lv;
}

export function relicNextThreshold(copies) {
  const lv = relicLevelFromCopies(copies);
  if (lv >= RELIC_LEVEL_COPIES.length) return null;
  return RELIC_LEVEL_COPIES[lv];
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
    effect: (lv) => `문양 스킬 스택 소모 -${Math.min(3, Math.ceil(lv / 2))}회 · 문양 피해 +${30 + lv * 30}%`,
    demerit: (lv) => lv <= 1 ? '디메리트 없음 (Lv.2부터 적용)' : `10R 특수 보스 보호막 +${(lv - 1) * 15}% 강화`,
    apply: (s, lv) => {
      s.runeCostReduce += Math.min(3, Math.ceil(lv / 2));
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

// ───────────────────────────────────────────────────────────── 1-B: 환생 3갈래 패시브 특성 트리 (환생 포인트 전용)
export const PRESTIGE_BRANCHES = [
  { id: 'saint',     kr: '검성',   sub: '문양 스킬 · 치명타 · 약점 특화', color: '#4fd8ff', glyph: '⚔' },
  { id: 'berserker', kr: '광전사', sub: '참격 쿨타임 · 오버킬 연쇄 · 가속 특화', color: '#ff6e5c', glyph: '🔥' },
  { id: 'greed',     kr: '탐욕',   sub: '골드 · 유물 뽑기 할인 · 보스 보상 특화', color: '#ffd166', glyph: '✦' },
];

export const PRESTIGE_TRAITS = [
  // ── [검성]
  { id: 'ss_rune', branch: 'saint', tier: 1, kr: '문양 각인', max: 5, cost: 12, growth: 1.75, req: null,
    desc: (l) => `모든 문양 스킬 피해 +${l * 28}%`,
    apply: (s, l) => { s.runeMul *= 1 + 0.28 * l; } },
  { id: 'ss_weak', branch: 'saint', tier: 2, kr: '심안 개방', max: 5, cost: 26, growth: 1.85, req: { id: 'ss_rune', lv: 1 },
    desc: (l) => `약점 피해 +${(l * 0.4).toFixed(1)}배 · 약점 최대 +${Math.ceil(l / 2)}개`,
    apply: (s, l) => { s.weakMult += 0.4 * l; s.weakMax += Math.ceil(l / 2); } },
  { id: 'ss_crit', branch: 'saint', tier: 3, kr: '일섬 극의', max: 5, cost: 55, growth: 1.95, req: { id: 'ss_weak', lv: 2 },
    desc: (l) => `치명타 배율 +${(l * 0.45).toFixed(2)}배 · 문양 스킬 확정 치명타`,
    apply: (s, l) => { s.critMult += 0.45 * l; s.runeForceCrit = true; } },

  // ── [광전사]
  { id: 'bz_cd', branch: 'berserker', tier: 1, kr: '혈기 가속', max: 5, cost: 12, growth: 1.75, req: null,
    desc: (l) => `참격 기본 쿨타임 -${l * 8}%`,
    apply: (s, l) => { s.slashCdMul *= Math.pow(0.92, l); } },
  { id: 'bz_chain', branch: 'berserker', tier: 2, kr: '오버킬 폭주', max: 5, cost: 26, growth: 1.85, req: { id: 'bz_cd', lv: 1 },
    desc: (l) => `오버킬 이월 피해 +${l * 15}% · 연쇄 속도 +${l * 12}%`,
    apply: (s, l) => { s.overkillMul *= 1 + 0.15 * l; s.overkillSpeed *= 1 + 0.12 * l; } },
  { id: 'bz_stack', branch: 'berserker', tier: 3, kr: '전투 광란', max: 5, cost: 55, growth: 1.95, req: { id: 'bz_chain', lv: 2 },
    desc: (l) => `치명타/처치 시 ${l * 18}% 확률로 참격 스택 +1 추가`,
    apply: (s, l) => { s.extraStackChance += 0.18 * l; } },

  // ── [탐욕]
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

export function prestigeTraitCost(trait, lv) {
  return Math.round(trait.cost * Math.pow(trait.growth, lv));
}

export function prestigeTraitUnlocked(trait, traits = {}) {
  if (!trait || !trait.req) return true;
  return ((traits && traits[trait.req.id]) || 0) >= trait.req.lv;
}

// ───────────────────────────────────────────────────────────── 강화소 5탭 (배선도 탭 완전 삭제!)
export const TABS = [
  { id: 'stars',   kr: '기본 강화', glyph: '⚔', sub: '스킬 트리' },
  { id: 'skills',  kr: '문양 스킬', glyph: '☆', sub: '드래그 4종' },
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

// ───────────────────────────────────────────────────────────── 이정표 · 실루엣 · 팝업 스케일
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

// ───────────────────────────────────────────────────────────── 세이브 (v2 키 호환 + v6 확장)
export function createSave() {
  return {
    v: 2,
    gold: 0,
    cores: 0,
    prestige: 0,          // 환생 포인트 (유물 코어와 완전 분리)
    totalCores: 0,
    totalPrestige: 0,
    totalDamage: 0,
    totalKills: 0,
    rebirths: 0,
    runs: 0,
    stars: {},            // 기본 강화 스킬트리 (일반 도전 후 유지, 환생 시 초기화)
    prestigeTraits: {},   // 1-B 환생 3갈래 패시브 특성 트리
    relicCopies: {},      // { hourglass: 3, ... } 중복 누적 장수 → Lv.1~5
    relicDraws: 0,        // 총 유물 뽑기 횟수 (점진적 가격 상승 기준)
    relicSlotBuys: 0,
    relicDraft: null,     // 진행 중인 3택 후보 id 배열
    equipped: [],         // 장착 중인 유물 id 배열
    trialsCleared: [],    // 3-C 클리어한 승급 시련 id ['trial10', ...]
    best: { round: 0, damage: 0, overkill: 0 },
    milestones: {},
    hoverAttack: true,    // 무클릭 마우스 스와이프 기본 활성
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

// ───────────────────────────────────────────────────────────── 유틸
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
  const units = [
    [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만'],
  ];
  for (const [d, u] of units) {
    if (abs >= d) {
      const v = abs / d;
      return s + (v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/\.?0+$/, '')) + u;
    }
  }
  return s + Math.round(abs).toString();
}

export function fmtTime(sec) { return `${Math.max(0, sec).toFixed(1)}초`; }
