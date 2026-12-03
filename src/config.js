// MONOLITH BREAKER — v8 설정 파사드 (data/balance.js + data/upgrades.js 통합 내보내기)
//
// 단일 진실 공급원(Single Source of Truth):
// · 모든 수학 공식·곡선·상수는 src/data/balance.js 에서 선언
// · 모든 업그레이드·코어 노드·유물·환생·시련은 src/data/upgrades.js 에서 선언
// · 이 파일은 챕터·티어·문양 스킬·세이브 마이그레이션(Deep Merge + NaN 가드)을 관리한다.

export {
  SAVE_KEY, CACHE, VERSION, BALANCE,
  safeNum, clamp, lerp,
  asymptoticCooldown, softCap, levelCost, bulkCost, maxAffordableCount,
  isSubBarrierSector, isWallRound, isAnyBarrier, bossMultiplier,
  targetMaxHp, bossValue, coreGain, prestigeGain,
  effectiveCritSpec, effectiveStackMul, overkillCarryDamage,
  effectiveKillTimeBonus, runTimeMax, computeEffectiveDps,
  fmt, fmtTime, mulberry32,
} from './data/balance.js?v=20261203v9';

export {
  STARS, STAR_BY_ID, starUnlocked, starReqText, starCost, starBulkPlan,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked,
  RELIC_LEVEL_COPIES, relicLevelFromCopies, relicNextThreshold,
  RELICS, RELIC_BY_ID, relicDrawCost, relicSlots, relicSlotExpandCost,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound, nextPendingTrial,
} from './data/upgrades.js?v=20261203v9';

import {
  SAVE_KEY, BALANCE, safeNum, prestigeGain,
} from './data/balance.js?v=20261203v9';
import {
  STARS, PRESTIGE_TRAITS, RELIC_BY_ID, RELIC_LEVEL_COPIES, TRIALS, TRIAL_BY_ID, relicSlots,
} from './data/upgrades.js?v=20261203v9';

export const rebirthCores = prestigeGain;

// 기존 참조 호환용 BASE 뷰 (원본 값은 BALANCE에서 단일 관리)
export const BASE = {
  power: BALANCE.basePower,
  slashCd: BALANCE.slashCdBase,
  slashCdMin: BALANCE.slashCdMin,
  crit: BALANCE.critBase,
  critMult: BALANCE.critMultBase,
  iaiMult: BALANCE.iaiMult,
  edgeMult: BALANCE.edgeMult,
  weakMult: BALANCE.weakMult,
  runTime: BALANCE.runTimeBase,
  runTimeCap: BALANCE.runTimeHardCap,
  startStacks: BALANCE.startStacks,
  bannerGrace: BALANCE.bannerGrace,
  timeNode: BALANCE.runTimeNodeStep,
  goldBase: BALANCE.rewardBase,
  goldGrowth: BALANCE.gReward,
  coreBase: BALANCE.coreBasePerKill,
  relicDraw: BALANCE.relicDrawBase,
  relicDrawGrowth: BALANCE.relicDrawGrowth,
  relicSlotBase: BALANCE.relicSlotBase,
  relicSlotMaxBuys: BALANCE.relicSlotMaxBuys,
  relicSlotBaseCost: BALANCE.relicSlotBaseCost,
  relicSlotGrowth: BALANCE.relicSlotGrowth,
  rebirthUnlock: BALANCE.rebirthUnlockSector,
  breakHold: BALANCE.breakHold,
  overkillHold: BALANCE.overkillHold,
  overkillMaxChain: BALANCE.overkillMaxChain,
  overkillCarryCap: BALANCE.overkillCarryHpCap,
  endHold: BALANCE.endHold,
  sealLife: BALANCE.sealLife,
  minStroke: BALANCE.minStroke,
  popupMinFrac: BALANCE.popupMinFrac,
  popupScaleFrac: BALANCE.popupScaleFrac,
  wallRounds: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50],
};

export const HP = {
  base: BALANCE.hpBase,
  growth: BALANCE.gHp,
  bossMul5: BALANCE.bossMul5,
  bossMul10: BALANCE.bossMul10,
};

// ───────────────────────────────────────────────────────────── 5챕터 배경 & 체감 배경 특수효과
export const CHAPTERS = [
  {
    id: 'ch1', index: 0, from: 1, to: 10,
    kr: '백색 성소', bg: './assets/bg/bg_01_bright_lab.png',
    tone: 'bright',
    fxTitle: '백색 회랑',
    fxDesc: '특수 페널티 없음 · 기본 참격·문양 훈련 구간',
    fxBadge: '백색 성소 · 표준 환경',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: null,
  },
  {
    id: 'ch2', index: 1, from: 11, to: 20,
    kr: '설산 고대 유적', bg: './assets/bg/bg_02_frost_peak.png',
    tone: 'frost',
    fxTitle: '빙결 한기',
    fxDesc: '혹한으로 참격 쿨타임 +15% 증가',
    fxBadge: '빙결 한기 · 참격 쿨 +15%',
    slashCdMul: 1.15, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial10',
  },
  {
    id: 'ch3', index: 2, from: 21, to: 30,
    kr: '황혼 거석 신전', bg: './assets/bg/bg_03_twilight_ruins.png',
    tone: 'twilight',
    fxTitle: '황혼의 장막',
    fxDesc: '외곽 스침 -35% · 동시 약점 최대 2개 제한 · 보호막 8%',
    fxBadge: '황혼 장막 · 외곽 -35% · 약점 2제한',
    slashCdMul: 1.0, edgeMul: 0.65, shieldFrac: 0.08, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 2, runeCostAdd: 0,
    needTrial: 'trial20',
  },
  {
    id: 'ch4', index: 3, from: 31, to: 40,
    kr: '심해 용광로', bg: './assets/bg/bg_04_abyss_forge.png',
    tone: 'forge',
    fxTitle: '용광로 화염막',
    fxDesc: '모든 보스 18% 화염 보호막 전개 · 5초마다 보호막 소폭 재생',
    fxBadge: '용광로 화염막 · 보호막 18%·재생',
    slashCdMul: 1.0, edgeMul: 1.0, shieldFrac: 0.18, shieldRegen: 0.06, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial30',
  },
  {
    id: 'ch5', index: 4, from: 41, to: 9999,
    kr: '공허 성소', bg: './assets/bg/bg_05_void_sanctum.png',
    tone: 'void',
    fxTitle: '공허 시간 왜곡',
    fxDesc: '타이머 소모 +15% · 약점 이동 · 문양 스택 소모 +1',
    fxBadge: '공허 왜곡 · 시간 +15% · 약점이동 · 스택+1',
    slashCdMul: 1.05, edgeMul: 0.85, shieldFrac: 0.10, shieldRegen: 0, timeDrain: 1.15, sealDrift: true, weakCap: 0, runeCostAdd: 1,
    needTrial: 'trial40',
  },
];

export function chapterForRound(round) {
  const r = Math.max(1, Math.floor(safeNum(round, 1)));
  for (const ch of CHAPTERS) if (r >= ch.from && r <= ch.to) return ch;
  return CHAPTERS[CHAPTERS.length - 1];
}

// 3D 보스 조형 티어 (HP는 data/balance.js의 단일 수식 HP(r)로 통일)
export const TIERS = [
  { id: 'rubble',   kr: '성소 광석핵',   from: 1,  to: 10,   shape: 'rock',     body: '#6e86a4', shade: '#2c3d56', hi: '#e8f4ff', accent: '#5ce1e6', accent2: '#a8f3f6', ember: '#dec694', desc: '백색 성소 중앙에 봉인된 청록 수정 내포 현무암핵.' },
  { id: 'vault',    kr: '빙결 금고',     from: 11, to: 20,   shape: 'vault',    body: '#9a7a42', shade: '#4d3a1a', hi: '#ffe5a8', accent: '#5ce1e6', accent2: '#dec694', ember: '#7ceaff', desc: '설산 유적에 묻힌 황동·강철 장갑의 고대 금고.' },
  { id: 'reactor',  kr: '황혼 융합로',   from: 21, to: 30,   shape: 'sphere',   body: '#6e8ba8', shade: '#2a3d52', hi: '#dff4ff', accent: '#ff8a4c', accent2: '#5ce1e6', ember: '#ff9642', desc: '황혼 신전 중앙에서 자이로 링이 회전하는 에너지 핵.' },
  { id: 'obsidian', kr: '흑요석 거신',   from: 31, to: 40,   shape: 'crystal',  body: '#2c1e28', shade: '#120a10', hi: '#ff9e70', accent: '#f07167', accent2: '#dec694', ember: '#ff4818', desc: '심해 용광로의 마그마를 품은 고광택 흑요석 거신.' },
  { id: 'void',     kr: '공허 오벨리스크', from: 41, to: 9999, shape: 'monolith', body: '#1a233a', shade: '#090e1c', hi: '#a8f3f6', accent: '#5ce1e6', accent2: '#a98cff', ember: '#a98cff', desc: '심연 성소에서 시공간을 왜곡하는 최종 공허 석주.' },
];

export function tierForRound(round) {
  const r = Math.max(1, Math.floor(safeNum(round, 1)));
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

export const SPECIAL_BOSS_GIMMICKS = {
  5:  { name: '강화 외피', desc: '5의 배수 소격벽 · 보호막 12% 전개', shieldPct: 0.12, drainEvery: 0, drift: false },
  10: { name: '빙결 방벽', desc: '내구도 65%·30%에서 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: false },
  20: { name: '서리 마력 흡수', desc: '4.5초마다 참격 스택 2회 흡수 + 보호막', shieldPct: 0.20, drainEvery: 4.5, drainAmt: 2, drift: false },
  30: { name: '황혼의 이동 표식', desc: '약점이 빠르게 이동 + 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: true },
  40: { name: '용광로 열기 장벽', desc: '화염 보호막 + 5초마다 스택 2회 소각', shieldPct: 0.26, drainEvery: 5.0, drainAmt: 2, drift: false },
  50: { name: '공허 차원 붕괴', desc: '보호막 + 스택 흡수 + 이동 약점 복합', shieldPct: 0.28, drainEvery: 4.0, drainAmt: 2, drift: true },
};

export function specialBossSpec(round) {
  const r = Math.max(1, Math.floor(safeNum(round, 1)));
  if (r % 10 === 0) {
    if (r >= 50) return SPECIAL_BOSS_GIMMICKS[50];
    return SPECIAL_BOSS_GIMMICKS[r] || SPECIAL_BOSS_GIMMICKS[10];
  }
  if (r % 5 === 0) return SPECIAL_BOSS_GIMMICKS[5];
  return null;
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

// ───────────────────────────────────────────────────────────── 드래그 문양 스킬 4종 (패턴 해체 알고리즘 1~4)
export const RUNE_SKILLS = [
  {
    id: 'star', key: '1', kr: '오각성 폭발', glyph: '☆', shapeKr: '별(☆) 드래그',
    icon: './assets/icons/skills/skill_star.png',
    cost: 3, cd: 4.5, dmgMul: 4.0,
    color: '#5ce1e6', color2: '#dec694',
    needTrial: null,
    effectShort: '400% 범위 폭발 + 1.6초 시간 빙결',
    desc: '좌클릭으로 화면에 별(☆)을 그리면 즉시 발동! 400% 검기 폭발과 함께 1.6초간 타이머와 보스 패턴을 빙결한다.',
  },
  {
    id: 'lightning', key: '2', kr: '뇌전 연쇄참', glyph: '⚡', shapeKr: '번개(Z) 드래그',
    icon: './assets/icons/skills/skill_lightning.png',
    cost: 4, cd: 4.5, dmgMul: 1.55, hits: 5,
    color: '#7ef3ff', color2: '#dec694',
    needTrial: 'trial10',
    effectShort: '5연속 155% 연쇄 참격 + 보호막 2.5배 파쇄',
    desc: '좌클릭으로 화면에 번개(Z자)를 그리면 즉시 발동! 5연속 고속 뇌전 참격(총 775%)으로 보호막을 2.5배 파쇄한다.',
  },
  {
    id: 'cross', key: '3', kr: '십자 대절단', glyph: '✕', shapeKr: 'X자(✕) 드래그',
    icon: './assets/icons/skills/skill_cross.png',
    cost: 6, cd: 5.5, dmgMul: 10.5,
    color: '#dec694', color2: '#e2e8f0',
    needTrial: 'trial20',
    effectShort: '1,050% 확정 치명 대절단 + 보호막 즉시 붕괴',
    desc: '좌클릭으로 화면에 X자(✕)를 그리면 즉시 발동! 1,050% 확정 치명타로 보스 보호막을 즉시 붕괴시킨다.',
  },
  {
    id: 'circle', key: '4', kr: '만월 광역참', glyph: '○', shapeKr: '원형(○) 드래그',
    icon: './assets/icons/skills/skill_circle.png',
    cost: 8, cd: 6.5, dmgMul: 13.5,
    color: '#a8f3f6', color2: '#a98cff',
    needTrial: 'trial30',
    effectShort: '1,350% 광역 회전참 + 약점 3개 강제 노출',
    desc: '좌클릭으로 보스 주위를 원형(○)으로 그리면 즉시 발동! 1,350% 광역 회전 참격과 함께 약점 3개를 강제 노출한다.',
  },
];
export const RUNE_SKILL_BY_ID = Object.fromEntries(RUNE_SKILLS.map((s) => [s.id, s]));

export function runeSkillUnlocked(skillId, save) {
  const sk = RUNE_SKILL_BY_ID[skillId];
  if (!sk) return false;
  if (!sk.needTrial) return true;
  return !!(save && Array.isArray(save.trialsCleared) && save.trialsCleared.includes(sk.needTrial));
}

// ───────────────────────────────────────────────────────────── 강화소 5탭
export const TABS = [
  { id: 'stars',   kr: '해체 회로',  sub: '자금·코어',   glyph: '⚔', check: () => true, need: '' },
  { id: 'skills',  kr: '문양 스킬',  sub: '좌클릭 드래그', glyph: '☆', check: () => true, need: '' },
  { id: 'relics',  kr: '유물',       sub: '보유·3택',    glyph: '▣', check: (s) => (s.cores || 0) > 0 || (s.relicDraws || 0) > 0 || (s.best && s.best.round >= 2), need: '코어 획득 시 개방' },
  { id: 'rebirth', kr: '환생',       sub: '메타 가속',   glyph: '◎', check: (s) => (s.rebirths || 0) > 0 || (s.best && s.best.round >= 10), need: '섹터 10 도달 시 개방' },
  { id: 'trials',  kr: '시련',       sub: '승급 시험',   glyph: '✦', check: (s) => (s.trialsCleared && s.trialsCleared.length > 0) || (s.best && s.best.round >= 8), need: '섹터 8 도달 시 개방' },
];

export function tabState(id, save) {
  const t = TABS.find((x) => x.id === id);
  if (!t) return { open: false, need: '' };
  return { open: !!t.check(save), need: t.need };
}

export const MILESTONES = [
  { id: 'r5',   kr: '첫 소격벽 해체',    desc: '섹터 5 격벽 돌파',        check: (s) => s.best.round >= 5 },
  { id: 'r10',  kr: '대격벽 돌파',       desc: '섹터 10 격벽 돌파',       check: (s) => s.best.round >= 10 },
  { id: 't10',  kr: '설산 유적 개방',    desc: '섹터 10 승급 시련 격파',  check: (s) => (s.trialsCleared || []).includes('trial10') },
  { id: 'r20',  kr: '황혼 신전 입장',    desc: '섹터 20 승급 시련 격파',  check: (s) => (s.trialsCleared || []).includes('trial20') },
  { id: 'r30',  kr: '심해 용광로 입장',  desc: '섹터 30 승급 시련 격파',  check: (s) => (s.trialsCleared || []).includes('trial30') },
  { id: 'r40',  kr: '공허 성소 해방',    desc: '섹터 40 승급 시련 격파',  check: (s) => (s.trialsCleared || []).includes('trial40') },
  { id: 'ok4',  kr: '초고속 연쇄 절단',  desc: '단일 일격 오버킬 4연쇄',  check: (s) => (s.best.overkill || 0) >= 4 },
  { id: 'rl2',  kr: '유물 각성',         desc: '아무 유물 Lv.2 이상 승급', check: (s) => Object.values(s.relicCopies || {}).some((c) => c >= 3) },
  { id: 'rb1',  kr: '첫 프로토콜 초기화', desc: '환생 1회 달성',           check: (s) => (s.rebirths || 0) >= 1 },
  { id: 'rb3',  kr: '초월 해체자',       desc: '환생 3회 달성',           check: (s) => (s.rebirths || 0) >= 3 },
];

export function freshMilestones(save) {
  const out = [];
  if (!save) return out;
  if (!save.milestones || typeof save.milestones !== 'object') save.milestones = {};
  for (const m of MILESTONES) {
    if (!save.milestones[m.id] && m.check(save)) {
      save.milestones[m.id] = true;
      out.push(m);
    }
  }
  return out;
}

export function popupScale(dmg, maxHp) {
  const frac = Math.max(0, safeNum(dmg, 0)) / Math.max(1, safeNum(maxHp, 1));
  const t = Math.min(1, frac / BALANCE.popupScaleFrac);
  return 0.78 + t * 0.65;
}

export function bossSilhouette(tier) {
  const shape = tier && tier.shape ? tier.shape : 'rock';
  if (shape === 'monolith') return { x: 0.78, y: 1.28 };
  if (shape === 'crystal') return { x: 0.92, y: 1.18 };
  if (shape === 'vault') return { x: 1.06, y: 0.96 };
  if (shape === 'sphere') return { x: 0.98, y: 0.98 };
  return { x: 1.04, y: 0.92 };
}

// ───────────────────────────────────────────────────────────── 세이브 스키마 & Deep Merge 마이그레이션
export function createSave() {
  return {
    v: 2,
    saveVersion: 8,
    gold: 0,
    cores: 0,
    totalCores: 0,
    prestige: 0,
    totalPrestige: 0,
    totalDamage: 0,
    rebirths: 0,
    runs: 0,
    totalKills: 0,
    cycleBestRound: 0,
    buyMode: 'x1',
    stars: {},
    prestigeTraits: {},
    relicCopies: {},
    equipped: [],
    relicDraws: 0,
    relicSlotBuys: 0,
    relicDraft: null,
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

  const num = (v, fb = 0) => { const n = safeNum(v, fb); return n >= 0 ? n : fb; };
  s.gold = Math.floor(num(raw.gold, 0));
  s.cores = Math.floor(num(raw.cores, 0));
  s.totalCores = Math.floor(num(raw.totalCores, s.cores));
  s.prestige = Math.floor(num(raw.prestige, 0));
  s.totalPrestige = Math.floor(num(raw.totalPrestige, s.prestige));
  s.totalDamage = num(raw.totalDamage, 0);
  s.rebirths = Math.floor(num(raw.rebirths, 0));
  s.runs = Math.floor(num(raw.runs, 0));
  s.totalKills = Math.floor(num(raw.totalKills, 0));
  s.relicDraws = Math.floor(num(raw.relicDraws, 0));
  s.relicSlotBuys = Math.min(BALANCE.relicSlotMaxBuys, Math.floor(num(raw.relicSlotBuys, 0)));
  s.buyMode = ['x1', 'x10', 'max'].includes(raw.buyMode) ? raw.buyMode : 'x1';

  if (raw.stars && typeof raw.stars === 'object') {
    for (const n of STARS) {
      const lv = Math.floor(num(raw.stars[n.id], 0));
      if (lv > 0) s.stars[n.id] = Math.min(n.max, lv);
    }
  }
  if (raw.prestigeTraits && typeof raw.prestigeTraits === 'object') {
    for (const tr of PRESTIGE_TRAITS) {
      const lv = Math.floor(num(raw.prestigeTraits[tr.id], 0));
      if (lv > 0) s.prestigeTraits[tr.id] = Math.min(tr.max, lv);
    }
  }
  if (raw.relicCopies && typeof raw.relicCopies === 'object') {
    const maxCopy = RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1];
    for (const [id, cnt] of Object.entries(raw.relicCopies)) {
      if (!RELIC_BY_ID[id]) continue;
      const c = Math.min(maxCopy, Math.floor(num(cnt, 0)));
      if (c > 0) s.relicCopies[id] = c;
    }
  } else if (Array.isArray(raw.relics)) {
    for (const id of raw.relics) {
      if (RELIC_BY_ID[id]) s.relicCopies[id] = Math.max(1, s.relicCopies[id] || 0);
    }
  }
  const slotCap = relicSlots(s);
  if (Array.isArray(raw.equipped)) {
    for (const id of raw.equipped) {
      if (RELIC_BY_ID[id] && (s.relicCopies[id] || 0) > 0 && !s.equipped.includes(id) && s.equipped.length < slotCap) {
        s.equipped.push(id);
      }
    }
  }
  if (Array.isArray(raw.relicDraft)) {
    const valid = raw.relicDraft.filter((id) => RELIC_BY_ID[id]);
    if (valid.length) s.relicDraft = valid.slice(0, 3);
  }
  if (Array.isArray(raw.trialsCleared)) {
    for (const id of raw.trialsCleared) {
      if (TRIAL_BY_ID[id] && !s.trialsCleared.includes(id)) s.trialsCleared.push(id);
    }
  }
  if (raw.best && typeof raw.best === 'object') {
    s.best.round = Math.floor(num(raw.best.round, 0));
    s.best.damage = num(raw.best.damage, 0);
    s.best.overkill = Math.floor(num(raw.best.overkill, 0));
  }

  if (typeof raw.cycleBestRound === 'number' && Number.isFinite(raw.cycleBestRound) && raw.cycleBestRound >= 0) {
    s.cycleBestRound = Math.floor(raw.cycleBestRound);
  } else {
    s.cycleBestRound = Math.min(s.best.round, 10);
  }

  // 레거시 세이브 정합성 보정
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
