// MONOLITH BREAKER — v8.1 설정 파사드 (초자연 격리소: 오파츠 해체 공장 · 용어 통일 · 설정/Base64 세이브)
//
// 단일 진실 공급원(Single Source of Truth):
// · 수학 공식·곡선·상수: src/data/balance.js
// · 업그레이드·코어 노드·유물·프로토콜 초기화·시련: src/data/upgrades.js
// · 통일 SVG 아이콘: src/icons.js (시스템 이모지 전면 금지)

export {
  SAVE_KEY, CACHE, VERSION, BALANCE,
  safeNum, clamp, lerp,
  asymptoticCooldown, effectivePatternCooldown, effectivePatternGcd,
  softCap, levelCost, bulkCost, maxAffordableCount,
  isSubBarrierSector, isWallRound, isAnyBarrier, bossMultiplier,
  targetMaxHp, bossValue, coreGain, prestigeGain, nextRpSectorInfo,
  effectiveCritSpec, effectiveStackMul, overkillCarryDamage,
  effectiveKillTimeBonus, runTimeMax, computeEffectiveDps, scarResonanceMul,
  fmt, fmtTime, mulberry32,
} from './data/balance.js?v=20261207v45';

export {
  CIRCUIT_AXES, STARS, STAR_BY_ID, LEGACY_STAR_MAP, starUnlocked, starReqText, starCost, starBulkPlan,
  patternUpgradeCost, PATTERN_SPECS, patternSpecCost,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, LEGACY_PRESTIGE_MAP, prestigeTraitCost, prestigeTraitUnlocked,
  RELIC_LEVEL_COPIES, relicLevelFromCopies, relicNextThreshold,
  RELICS, RELIC_BY_ID, relicDrawCost, relicSlots, relicSlotExpandCost,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound, nextPendingTrial,
} from './data/upgrades.js?v=20261207v45';

import {
  SAVE_KEY, BALANCE, safeNum, clamp, prestigeGain,
} from './data/balance.js?v=20261207v45';
import {
  STARS, LEGACY_STAR_MAP, PATTERN_SPECS, PRESTIGE_TRAITS, LEGACY_PRESTIGE_MAP, RELIC_BY_ID, RELIC_LEVEL_COPIES, TRIALS, TRIAL_BY_ID, relicSlots,
} from './data/upgrades.js?v=20261207v45';

export const rebirthCores = prestigeGain;

export const BASE = {
  power: BALANCE.basePower,
  slashMinInterval: BALANCE.slashMinInterval,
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

// ───────────────────────────────────────────────────────────── 5개 격리실(챕터) · 산업용 오파츠 연구소 에셋 v3 매칭
// light: 보스 조명·바닥빛·먼지(accent), 상부·반대편 림(soft), 보호막(shield) — 배경 그림의 광원색에 맞춘다
export const CHAPTERS = [
  {
    id: 'ch1', index: 0, from: 1, to: 10, icon: 'lab',
    kr: '격리 홀 01', bg: './assets/bg/bg_01_bright_lab.png',
    tone: 'lab',
    light: { accent: '#9cc4d6', soft: '#c8dde6', shield: '#7fd0e6' },
    fxTitle: '표준 격리 환경',
    fxDesc: '특수 페널티 없음 · 기본 참격·패턴 해체 훈련 구역',
    fxBadge: '격리 홀 01 · 표준 환경',
    slashDmgMul: 1.0, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: null,
  },
  {
    id: 'ch2', index: 1, from: 11, to: 20, icon: 'frost',
    kr: '극저온 격리실', bg: './assets/bg/bg_02_frost_peak.png',
    tone: 'cryo',
    light: { accent: '#58bccb', soft: '#a9dde4', shield: '#6fe6f2' },
    fxTitle: '극저온 냉각 간섭',
    fxDesc: '극저온 냉각으로 참격 피해 -12% 감소',
    fxBadge: '극저온 간섭 · 참격 -12%',
    slashDmgMul: 0.88, edgeMul: 1.0, shieldFrac: 0, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial10',
  },
  {
    id: 'ch3', index: 2, from: 21, to: 30, icon: 'flame',
    kr: '고열 레이저 해체실', bg: './assets/bg/bg_03_twilight_ruins.png',
    tone: 'twilight',
    light: { accent: '#ff6a1a', soft: '#d6c2b4', shield: '#ff8a3c' },
    fxTitle: '고열 복사 장막',
    fxDesc: '외곽 스침 -35% · 동시 약점 최대 2개 제한 · 보호막 8%',
    fxBadge: '고열 장막 · 외곽 -35% · 약점 2제한',
    slashDmgMul: 1.0, edgeMul: 0.65, shieldFrac: 0.08, shieldRegen: 0, timeDrain: 1.0, sealDrift: false, weakCap: 2, runeCostAdd: 0,
    needTrial: 'trial20',
  },
  {
    id: 'ch4', index: 3, from: 31, to: 40, icon: 'magnet',
    kr: '심층 자기장 격납고', bg: './assets/bg/bg_04_abyss_forge.png',
    tone: 'forge',
    light: { accent: '#5f97d8', soft: '#b0c6e0', shield: '#58a6ff' },
    fxTitle: '전자기 방어막',
    fxDesc: '모든 모노리스 18% 자기장 보호막 전개 · 5초마다 보호막 재생',
    fxBadge: '전자기 방어막 · 보호막 18%·재생',
    slashDmgMul: 1.0, edgeMul: 1.0, shieldFrac: 0.18, shieldRegen: 0.06, timeDrain: 1.0, sealDrift: false, weakCap: 0, runeCostAdd: 0,
    needTrial: 'trial30',
  },
  {
    id: 'ch5', index: 4, from: 41, to: 9999, icon: 'void',
    kr: '최심부 공허 격리구', bg: './assets/bg/bg_05_void_sanctum.png',
    tone: 'void',
    light: { accent: '#9488cc', soft: '#c3bbe6', shield: '#a996f5' },
    fxTitle: '공허 시공간 왜곡',
    fxDesc: '타이머 소모 +15% · 약점 이동 · 패턴 알고리즘 스택 소모 +1',
    fxBadge: '공허 왜곡 · 시간 +15% · 약점이동 · 스택+1',
    slashDmgMul: 0.95, edgeMul: 0.85, shieldFrac: 0.10, shieldRegen: 0, timeDrain: 1.15, sealDrift: true, weakCap: 0, runeCostAdd: 1,
    needTrial: 'trial40',
  },
];

export function chapterForRound(round) {
  const r = Math.max(1, Math.floor(safeNum(round, 1)));
  for (const ch of CHAPTERS) if (r >= ch.from && r <= ch.to) return ch;
  return CHAPTERS[CHAPTERS.length - 1];
}

// 3D 보스 조형 티어 (assets/models 5챕터 명칭 통일)
export const TIERS = [
  { id: 'rubble',   kr: '잔해 덩어리',      from: 1,  to: 10,   shape: 'rock',     body: '#5c7088', shade: '#1e2b3c', hi: '#d6e6f5', accent: '#00e5ff', accent2: '#7ceaff', ember: '#ff6b00', desc: '격리 홀 01 중앙에 봉인된 고밀도 광석 잔해 모노리스.' },
  { id: 'vault',    kr: '빙결 프리즘',      from: 11, to: 20,   shape: 'vault',    body: '#6e88a2', shade: '#243548', hi: '#e2f4ff', accent: '#00e5ff', accent2: '#ff6b00', ember: '#7ceaff', desc: '극저온 격리실의 냉각 장갑과 강철 클램프로 감싼 프리즘.' },
  { id: 'reactor',  kr: '가압 금고 코어',   from: 21, to: 30,   shape: 'sphere',   body: '#60748a', shade: '#202d3c', hi: '#dcebf8', accent: '#ff6b00', accent2: '#00e5ff', ember: '#ff6b00', desc: '고열 레이저 해체실 중앙에서 자이로 링이 회전하는 가압 코어.' },
  { id: 'obsidian', kr: '자기장 오벨리스크', from: 31, to: 40,  shape: 'crystal',  body: '#222b38', shade: '#0e141c', hi: '#ff965a', accent: '#ff6b00', accent2: '#00e5ff', ember: '#ff2a4b', desc: '심층 자기장 격납고의 고전압 코일에 묶인 흑요석 오벨리스크.' },
  { id: 'void',     kr: '공허 모노리스',    from: 41, to: 9999, shape: 'monolith', body: '#151e2c', shade: '#090d14', hi: '#7ceaff', accent: '#00e5ff', accent2: '#ff6b00', ember: '#ff6b00', desc: '최심부 공허 격리구에서 시공간을 왜곡하는 최종 오파츠 석주.' },
];

export function tierForRound(round) {
  const r = Math.max(1, Math.floor(safeNum(round, 1)));
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

// ───────────────────────────────────────────────────────────── 20종 보스 3D GLB 매핑 (assets/models/README.md 1:1 매칭)
export const BOSS_MODELS = [
  // 1챕터 · 잔해 (1~10R)
  { id: 'boss_01_debris',        from: 1,  to: 2,    kr: '잔해 덩어리',      glb: './assets/models/boss_01_debris.glb' },
  { id: 'boss_01b_scrap_cluster',from: 3,  to: 5,    kr: '폐철 덩어리',      glb: './assets/models/boss_01b_scrap_cluster.glb' },
  { id: 'boss_02b_lab_sentinel', from: 6,  to: 9,    kr: '연구소 파수 포탑', glb: './assets/models/boss_02b_lab_sentinel.glb' },
  { id: 'boss_02_lab_warden',    from: 10, to: 10,   kr: '연구소 감시체',    glb: './assets/models/boss_02_lab_warden.glb', trialId: 'trial10' },
  // 2챕터 · 빙결 (11~20R)
  { id: 'boss_03_frost_shard',   from: 11, to: 11,   kr: '빙결 파편체',      glb: './assets/models/boss_03_frost_shard.glb' },
  { id: 'boss_03b_glacier_spike',from: 12, to: 15,   kr: '빙결 쌍둥이 첨탑', glb: './assets/models/boss_03b_glacier_spike.glb' },
  { id: 'boss_04b_cryo_core',    from: 16, to: 19,   kr: '냉동 코어',        glb: './assets/models/boss_04b_cryo_core.glb' },
  { id: 'boss_04_frost_prism',   from: 20, to: 20,   kr: '빙결 프리즘',      glb: './assets/models/boss_04_frost_prism.glb', trialId: 'trial20' },
  // 3챕터 · 고열 (21~30R)
  { id: 'boss_05_thermal_slab',  from: 21, to: 21,   kr: '고열 장갑 석주',   glb: './assets/models/boss_05_thermal_slab.glb' },
  { id: 'boss_05b_slag_monolith',from: 22, to: 25,   kr: '용암 현무암주',    glb: './assets/models/boss_05b_slag_monolith.glb' },
  { id: 'boss_06b_furnace_ring', from: 26, to: 29,   kr: '용광로 링 코어',   glb: './assets/models/boss_06b_furnace_ring.glb' },
  { id: 'boss_06_vault_core',    from: 30, to: 30,   kr: '가압 금고 코어',   glb: './assets/models/boss_06_vault_core.glb', trialId: 'trial30' },
  // 4챕터 · 자기장 (31~40R)
  { id: 'boss_07_mag_pillar',    from: 31, to: 31,   kr: '자기장 석주',      glb: './assets/models/boss_07_mag_pillar.glb' },
  { id: 'boss_07b_coil_totem',   from: 32, to: 35,   kr: '전자기 코일 토템', glb: './assets/models/boss_07b_coil_totem.glb' },
  { id: 'boss_08b_arc_prisma',   from: 36, to: 39,   kr: '아크 프리즘',      glb: './assets/models/boss_08b_arc_prisma.glb' },
  { id: 'boss_08_mag_obelisk',   from: 40, to: 40,   kr: '자기장 오벨리스크', glb: './assets/models/boss_08_mag_obelisk.glb', trialId: 'trial40' },
  // 5챕터 · 공허 (41~50R+)
  { id: 'boss_09_void_shard',    from: 41, to: 41,   kr: '공허 파편체',      glb: './assets/models/boss_09_void_shard.glb' },
  { id: 'boss_09b_rift_crown',   from: 42, to: 45,   kr: '균열 왕관체',      glb: './assets/models/boss_09b_rift_crown.glb' },
  { id: 'boss_10b_singularity',  from: 46, to: 49,   kr: '특이점 모노리스',  glb: './assets/models/boss_10b_singularity.glb' },
  { id: 'boss_10_void_monolith', from: 50, to: 9999, kr: '공허 모노리스',    glb: './assets/models/boss_10_void_monolith.glb' },
];

export function bossModelSpec(round, trial = null) {
  if (trial && trial.id) {
    const m = BOSS_MODELS.find((x) => x.trialId === trial.id);
    if (m) return m;
  }
  let r = Math.max(1, Math.floor(safeNum(round, 1)));
  // 같은 보스가 연달아 나오지 않게 챕터 안에서 번갈아 세운다
  if (r < 10) r = [1, 3, 1, 3, 6, 1, 6, 3, 6][r - 1];
  else if (r < 50 && r % 10 > 1) r = r - (r % 10) + (r % 2 ? 6 : 2);
  for (const m of BOSS_MODELS) {
    if (r >= m.from && r <= m.to) return m;
  }
  return BOSS_MODELS[BOSS_MODELS.length - 1];
}

export const SPECIAL_BOSS_GIMMICKS = {
  5:  { name: '강화 외피', desc: '5배수 소격벽 · 보호막 12% 전개', shieldPct: 0.12, drainEvery: 0, drift: false },
  10: { name: '빙결 방벽', desc: '내구도 65%·30%에서 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: false },
  20: { name: '출력 흡수', desc: '4.5초마다 참격 스택 2회 흡수 + 보호막', shieldPct: 0.20, drainEvery: 4.5, drainAmt: 2, drift: false },
  30: { name: '이동 표식', desc: '약점이 빠르게 이동 + 보호막 전개', shieldPct: 0.22, drainEvery: 0, drift: true },
  40: { name: '자기장 장벽', desc: '보호막 26% + 5초마다 스택 2회 소각', shieldPct: 0.26, drainEvery: 5.0, drainAmt: 2, drift: false },
  50: { name: '공허 붕괴', desc: '보호막 + 스택 흡수 + 이동 약점 복합', shieldPct: 0.28, drainEvery: 4.0, drainAmt: 2, drift: true },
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
  bg: {
    title: './assets/bg/bg_title.png',
    resultCctv: './assets/bg/bg_result_cctv.png',
  },
  currency: {
    gold: './assets/icons/currency/icon_gold.svg',
    core: './assets/icons/currency/icon_core.svg',
    prestige: './assets/icons/currency/icon_prestige.svg',
  },
  ui: {
    // 시안 대응 고휘도(흰-시안 코어) 노드 아이콘 24종 — PIL 선 두께/발광 보정본 (실제 트리에서 사용)
    nodeIconsHi: Array.from({ length: 24 }, (_, i) => i + 1)
      .map((i) => `./assets/ui/nodes/hi/icon_${String(i).padStart(2, '0')}.png`),
  },
  vfx: {
    impactFlash: './assets/vfx/vfx_impact_flash.png',
    shockwave: './assets/vfx/vfx_shockwave_ring.png',
    sparks: './assets/vfx/vfx_sparks_additive.png',
    wpReticle: './assets/vfx/vfx_weakpoint_reticle.png',
    wpCrack: './assets/vfx/vfx_weakpoint_crack.png',
    wpCore: './assets/vfx/vfx_weakpoint_core.png',
  },
  vfxAlpha: {
    wpReticle: './assets/vfx/alpha/vfx_weakpoint_reticle.png',
    wpCrack: './assets/vfx/alpha/vfx_weakpoint_crack.png',
    wpCore: './assets/vfx/alpha/vfx_weakpoint_core.png',
  },
};

export const LEGACY_SKILL_MAP = {
  circle: 'vcut',
  triangle: 'zslash',
  hourglass: 'tristrike',
  star: 'timecross',
};

// ───────────────────────────────────────────────────────────── 패턴 해체 알고리즘 (직선 각진 검기 4단계 · 코어 강화 전용)
export const RUNE_SKILLS = [
  {
    id: 'vcut', key: '1', tierIdx: 0, kr: 'V 꺾기 절단', iconId: 'vcut', shapeKr: 'V자(∨) 한 붓 드래그',
    tierLabel: '1단계 · 최저 난이도',
    icon: './assets/icons/skills/skill_v.png',
    cost: 3, cd: 6.5, cdMin: 4.5, dmgMul: 4.2,
    color: '#ff6a00', color2: '#ff9a3c',
    needTrial: null,
    effectShort: '420% 광역 절단 + 1.5초 격리 시간 동결',
    desc: '좌클릭 한 붓으로 V자(∨)를 그리면 즉시 발동. 420% 위상 절단과 함께 1.5초간 타이머와 모노리스 패턴을 동결한다.',
  },
  {
    id: 'zslash', key: '2', tierIdx: 1, kr: 'Z 위상 연쇄', iconId: 'zslash', shapeKr: 'Z자(Z) 한 붓 드래그',
    tierLabel: '2단계 · 중하 난이도',
    icon: './assets/icons/skills/skill_z.png',
    cost: 4, cd: 8.0, cdMin: 5.5, dmgMul: 2.5, hits: 3,
    color: '#0099b8', color2: '#ff5500',
    needTrial: 'trial10',
    effectShort: '3연속 250% 지그재그 절단(총 750%) + 보호막 2.5배 파쇄',
    desc: '좌클릭 한 붓으로 Z자를 그리면 즉시 발동. 3연속 고속 지그재그 절단으로 보호막을 2.5배 파쇄한다.',
  },
  {
    id: 'tristrike', key: '3', tierIdx: 2, kr: '삼각 대절단', iconId: 'tristrike', shapeKr: '삼각/마름모(△) 한 붓 드래그',
    tierLabel: '3단계 · 중상 난이도',
    icon: './assets/icons/skills/skill_triangle.png',
    cost: 6, cd: 9.5, cdMin: 7.0, dmgMul: 11.0,
    color: '#4f46e5', color2: '#ff5500',
    needTrial: 'trial20',
    effectShort: '1,100% 확정 치명 대절단 + 보호막 즉시 붕괴 + 약점 2개 탐지',
    desc: '좌클릭 한 붓으로 삼각/마름모(△)를 그리면 즉시 발동. 보호막을 즉시 붕괴시키고 약점 2개를 노출한다.',
  },
  {
    id: 'timecross', key: '4', tierIdx: 3, kr: '크로스 초신성', iconId: 'timecross', shapeKr: '모래시계 교차(▷◁) 한 붓 드래그',
    tierLabel: '4단계 · 최종 필살기',
    icon: './assets/icons/skills/skill_hourglass.png',
    cost: 8, cd: 12.0, cdMin: 9.0, dmgMul: 16.5, rewardBonus: 0.5,
    color: '#d97706', color2: '#ff5500',
    needTrial: 'trial30',
    effectShort: '1,650% 최종 필살 붕괴 + 2.0초 동결 + 약점 3개 + 처치 보상 +50%',
    desc: '좌클릭 한 붓으로 모래시계 교차(▷◁)를 그리면 최종 필살기 발동. 압도적 1,650% 확정 치명 피해와 2.0초 동결, 약점 3개 탐지 및 처치 시 보상 +50%를 부여한다.',
  },
];
export const RUNE_SKILL_BY_ID = Object.fromEntries([
  ...RUNE_SKILLS.map((s) => [s.id, s]),
  ...Object.entries(LEGACY_SKILL_MAP).map(([oldId, newId]) => [oldId, RUNE_SKILLS.find((s) => s.id === newId)]),
]);

export function runeSkillUnlocked(skillId, save) {
  const sk = RUNE_SKILL_BY_ID[skillId];
  if (!sk) return false;
  if (!sk.needTrial) return true;
  return !!(save && Array.isArray(save.trialsCleared) && save.trialsCleared.includes(sk.needTrial));
}

// ───────────────────────────────────────────────────────────── 연구소 5탭 (SVG 아이콘 ID 통일 · 1단어 슬림 표기)
export const TABS = [
  { id: 'stars',   kr: '해체 회로', sub: '자금 전용', icon: 'blade', check: () => true, need: '' },
  { id: 'skills',  kr: '패턴',      sub: '코어 강화', icon: 'star',  check: () => true, need: '' },
  { id: 'relics',  kr: '유물',      sub: '코어·12종', icon: 'relic', check: (s) => (s.cores || 0) > 0 || (s.relicDraws || 0) > 0 || (s.best && s.best.round >= 2), need: '에너지 코어 획득 시 개방' },
  { id: 'rebirth', kr: '초기화',    sub: 'RP·7특성', icon: 'reset', check: (s) => (s.rebirths || 0) > 0 || (s.best && s.best.round >= 10), need: '섹터 10 도달 시 개방' },
  { id: 'trials',  kr: '시련',      sub: '승급 시험', icon: 'trial', check: (s) => (s.trialsCleared && s.trialsCleared.length > 0) || (s.best && s.best.round >= 8), need: '섹터 8 도달 시 개방' },
];

export function tabState(id, save) {
  const t = TABS.find((x) => x.id === id);
  if (!t) return { open: false, need: '' };
  return { open: !!t.check(save), need: t.need };
}

export const MILESTONES = [
  { id: 'r5',   kr: '첫 소격벽 해체',    desc: '섹터 5 격벽 돌파',         check: (s) => s.best.round >= 5 },
  { id: 'r10',  kr: '대격벽 돌파',       desc: '섹터 10 격벽 돌파',        check: (s) => s.best.round >= 10 },
  { id: 't10',  kr: '극저온실 개방',     desc: '섹터 10 격벽 시련 격파',   check: (s) => (s.trialsCleared || []).includes('trial10') },
  { id: 'r20',  kr: '고열 해체실 개방',  desc: '섹터 20 격벽 시련 격파',   check: (s) => (s.trialsCleared || []).includes('trial20') },
  { id: 'r30',  kr: '자기장 격납고 개방', desc: '섹터 30 격벽 시련 격파',  check: (s) => (s.trialsCleared || []).includes('trial30') },
  { id: 'r40',  kr: '공허 격리구 해방',  desc: '섹터 40 격벽 시련 격파',   check: (s) => (s.trialsCleared || []).includes('trial40') },
  { id: 'ok4',  kr: '초고속 연쇄 절단',  desc: '단일 일격 오버킬 4연쇄',   check: (s) => (s.best.overkill || 0) >= 4 },
  { id: 'rl2',  kr: '오파츠 오버클럭',   desc: '아무 장비 Lv.2 이상 승급', check: (s) => Object.values(s.relicCopies || {}).some((c) => c >= 3) },
  { id: 'rb1',  kr: '첫 프로토콜 초기화', desc: '프로토콜 초기화 1회 달성', check: (s) => (s.rebirths || 0) >= 1 },
  { id: 'rb3',  kr: '수석 해체 엔지니어', desc: '프로토콜 초기화 3회 달성', check: (s) => (s.rebirths || 0) >= 3 },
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

// ───────────────────────────────────────────────────────────── 세이브 스키마 · 설정 · Base64 Export/Import
export const DEFAULT_SETTINGS = {
  shake: true,
  lowFx: false,
  showDmgNums: true,
  sfxVol: 80,
  bgmVol: 25,
};

export function createSave() {
  return {
    v: 2,
    saveVersion: 9,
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
    patternLevels: {},
    patternSpecs: {},
    prestigeTraits: {},
    relicCopies: {},
    equipped: [],
    relicDraws: 0,
    relicSlotBuys: 0,
    relicDraft: null,
    trialsCleared: [],
    best: { round: 0, damage: 0, overkill: 0 },
    milestones: {},
    settings: { ...DEFAULT_SETTINGS },
    hoverAttack: true,
    muted: false,
    reduced: false,
    tutorial: true,
    slashGuideDone: false,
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
    for (const [oldId, rawLv] of Object.entries(raw.stars)) {
      const mapped = LEGACY_STAR_MAP[oldId] || oldId;
      const node = STARS.find((x) => x.id === mapped);
      if (!node) continue;
      const lv = Math.floor(num(rawLv, 0));
      if (lv > 0) s.stars[node.id] = Math.min(node.max, Math.max(s.stars[node.id] || 0, lv));
    }
  }
  if (raw.patternLevels && typeof raw.patternLevels === 'object') {
    for (const [rawId, rawLv] of Object.entries(raw.patternLevels)) {
      const mapped = LEGACY_SKILL_MAP[rawId] || rawId;
      if (!RUNE_SKILL_BY_ID[mapped]) continue;
      const lv = Math.floor(num(rawLv, 0));
      if (lv > 0) s.patternLevels[mapped] = Math.min(BALANCE.patternUpgradeMax, Math.max(s.patternLevels[mapped] || 0, lv));
    }
  }
  for (const sk of RUNE_SKILLS) {
    const specs = PATTERN_SPECS[sk.id] || [];
    const legacyKey = Object.keys(LEGACY_SKILL_MAP).find((k) => LEGACY_SKILL_MAP[k] === sk.id);
    const src = (raw.patternSpecs && (raw.patternSpecs[sk.id] || (legacyKey && raw.patternSpecs[legacyKey]))) || {};
    s.patternSpecs[sk.id] = {};
    for (const sp of specs) {
      let lv = Math.floor(num(src[sp.key], 0));
      if (lv === 0 && sp.key === 'power' && s.patternLevels[sk.id] > 0) lv = s.patternLevels[sk.id];
      s.patternSpecs[sk.id][sp.key] = Math.min(sp.max, lv);
    }
  }
  if (raw.prestigeTraits && typeof raw.prestigeTraits === 'object') {
    for (const [oldId, rawLv] of Object.entries(raw.prestigeTraits)) {
      const mapped = LEGACY_PRESTIGE_MAP[oldId] || oldId;
      const tr = PRESTIGE_TRAITS.find((x) => x.id === mapped);
      if (!tr) continue;
      const lv = Math.floor(num(rawLv, 0));
      if (lv > 0) s.prestigeTraits[tr.id] = Math.min(tr.max, Math.max(s.prestigeTraits[tr.id] || 0, lv));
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

  // Deep Merge settings
  const rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  s.settings = {
    shake: rs.shake !== false && !raw.reduced,
    lowFx: typeof rs.lowFx === 'boolean' ? rs.lowFx : !!raw.reduced,
    showDmgNums: rs.showDmgNums !== false,
    sfxVol: Math.round(clamp(rs.sfxVol != null ? rs.sfxVol : (raw.muted ? 0 : DEFAULT_SETTINGS.sfxVol), 0, 100)),
    bgmVol: Math.round(clamp(rs.bgmVol != null ? rs.bgmVol : DEFAULT_SETTINGS.bgmVol, 0, 100)),
  };

  s.hoverAttack = raw.hoverAttack !== false;
  s.muted = !!raw.muted;
  s.reduced = !!s.settings.lowFx;
  s.tutorial = raw.tutorial !== false;
  s.slashGuideDone = !!raw.slashGuideDone;
  return s;
}

export function serializableSave(save) { return JSON.stringify(save); }

/** UTF-8 안전 Base64 세이브 내보내기 (브라우저 + Node 공용) */
export function exportSaveBase64(save) {
  const json = serializableSave(normalizeSave(save));
  if (typeof Buffer !== 'undefined') return Buffer.from(json, 'utf8').toString('base64');
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/** UTF-8 안전 Base64 세이브 불러오기 (유효성 검증 + Deep Merge) */
export function importSaveBase64(b64) {
  try {
    if (typeof b64 !== 'string' || !b64.trim()) return { ok: false, reason: 'empty' };
    const clean = b64.trim().replace(/\s+/g, '');
    let json = '';
    if (typeof Buffer !== 'undefined') {
      json = Buffer.from(clean, 'base64').toString('utf8');
    } else {
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      json = new TextDecoder().decode(bytes);
    }
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'format' };
    if (!('v' in parsed) && !('gold' in parsed) && !('best' in parsed)) return { ok: false, reason: 'schema' };
    return { ok: true, save: normalizeSave(parsed) };
  } catch (e) {
    return { ok: false, reason: 'decode_error' };
  }
}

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
