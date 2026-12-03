// MONOLITH BREAKER — 데이터 · 밸런스 · 세이브 스키마 (v5 · 이슈 #1 전면 개편)
//
// · 4종 검류 무기 통일: 발도 참격 / 연속 찌르기 / 차원 관통검 / 비검 위성
// · 기본 강화 18종 3단계 트리(초반/중반/후반 · 선행 조건 · 상시 구매 가능)
// · 로스트아크 방식 스킬 트라이포트(4무기 × 3티어 × 2~3특성)
// · 3택 유물 뽑기 · 점진적 가격 상승 · 특수 효과 15종 · 상단 장착란 + 슬롯 확장
// · 인크리멘탈 정석 수동 환생(일반 런 골드/강화 유지 · 환생 시 초기화 + 대량 코어/영구 배율)

export const CACHE = '20261203v5';
export const SAVE_KEY = 'ssmonolith.steam.v2';
export const VERSION = '5.0.0';

// ───────────────────────────────────────────────────────────── 기본 상수
export const BASE = {
  power: 12,
  crit: 0.10,
  critMult: 2.2,
  speed: 1.0,

  // 한 판 전체 제한시간(초). 업그레이드·환생·유물로 늘지만 40초 하드캡.
  runTime: 12,
  runTimeCap: 40,
  timeNode: 1.5,
  timeRebirth: 0.5,
  timeRelic: 2.0,

  // 보스 파괴 연출(초)
  breakHold: 0.34,
  breakHoldWall: 0.5,

  // 약점 인장
  sealEvery: 4.4,
  sealLife: 3.2,
  sealDamage: 1.7,
  sealFever: 15,
  sealMissFever: 3,

  // 공명 피버
  feverTime: 4.6,
  feverDmg: 1.9,
  feverSpeed: 1.6,
  feverSealEvery: 1.6,

  // 발도 참격 판정
  swingCd: 0.16,
  minStroke: 56,
  cutMin: 0.12,
  cutMax: 1.75,
  penetrateBonus: 1.6,
  rhythmWindow: 0.34,
  comboLife: 2.6,
  comboStep: 0.035,
  comboMax: 10,

  // 벽 보스 페이즈 (체력 60% · 20%)
  wallPhaseAt: [0.6, 0.2],
  wallPhaseSeal: 0.72,

  // 피해 숫자 정규화
  popupMinFrac: 0.008,
  popupScaleFrac: 0.085,

  // 경제
  goldBase: 100,
  goldGrowth: 1.06,
  coreBase: 1,
  corePerRound: 0.24,
  relicDraw: 8,           // 최초 3택 유물 뽑기 비용(코어)
  relicDrawGrowth: 1.28,  // 보유 유물 수에 따른 점진적 가격 상승 배율
  relicSlotBaseCost: 25,  // 장착 슬롯 확장 기본 코어 비용
  relicSlotGrowth: 2.3,   // 슬롯 확장 비용 배율
  relicSlotMaxBuys: 4,    // 코어로 최대 +4칸 확장 (기본 3칸 → 최대 7칸+)
  goldPerCore: 1600,

  // 수동 전략 환생 (Prestige)
  rebirthUnlock: 10,      // 10라운드 이상 도달 시 환생 가능
  rebirthMul: 0.15,       // 수동 환생 1회당 영구 피해 +15% (복리)
  rebirthBase: 12,        // 수동 환생 대량 코어 보상 기본 계수

  // 벽 보스 라운드
  wallRounds: [10, 20, 35, 50, 60],
};

// ───────────────────────────────────────────────────────────── 라운드 HP
export const HP = {
  base: 132,
  growth: 1.178,
  voidGrowth: 1.19,
};

export const WALLS = {
  10: 1.5,
  20: 1.55,
  35: 1.6,
  50: 1.6,
  60: 1.85,
};

export function wallStep(round) { return WALLS[round] || 1; }
export function isWallRound(round) { return !!WALLS[round]; }

// ───────────────────────────────────────────────────────────── 타겟 등급
export const TIERS = [
  {
    id: 'rubble', from: 1, to: 10, hpMul: 1.0,
    kr: '잔해 덩어리', tag: '잔해',
    accent: '#22f3ff', accent2: '#7ff7ff', ember: '#ffd166',
    body: '#4d6078', body2: '#131d2b', spec: 0.45, shine: 22, ambient: 'rgba(34,243,255,0.11)',
    shape: 'rock', rough: 0.16,
  },
  {
    id: 'vault', from: 11, to: 20, hpMul: 1.35,
    kr: '증기 금고', tag: '금고',
    accent: '#ffd166', accent2: '#ff8a3c', ember: '#ffe8a8',
    body: '#6b4a1c', body2: '#140b02', spec: 1.15, shine: 64, ambient: 'rgba(255,209,102,0.13)',
    shape: 'vault', rough: 0.05,
  },
  {
    id: 'fusor', from: 21, to: 35, hpMul: 1.95,
    kr: '티타늄 융합로', tag: '융합로',
    accent: '#22f3ff', accent2: '#8f9bff', ember: '#c8f8ff',
    body: '#45677f', body2: '#070f16', spec: 1.25, shine: 82, ambient: 'rgba(34,243,255,0.14)',
    shape: 'sphere', rough: 0.02,
  },
  {
    id: 'obsidian', from: 36, to: 50, hpMul: 2.95,
    kr: '흑요석 거신', tag: '거신',
    accent: '#ff9a4d', accent2: '#ff4d6d', ember: '#ffd166',
    body: '#6a3441', body2: '#0d070c', spec: 1.3, shine: 104, ambient: 'rgba(255,110,64,0.14)',
    shape: 'crystal', rough: 0.015,
  },
  {
    id: 'void', from: 51, to: 999999, hpMul: 3.6,
    kr: '공허 모노리스', tag: '공허',
    accent: '#22f3ff', accent2: '#a890ff', ember: '#ffffff',
    body: '#252e4f', body2: '#050814', spec: 1.25, shine: 128, ambient: 'rgba(34,243,255,0.16)',
    shape: 'monolith', rough: 0.01,
  },
];

export function tierForRound(round) {
  const r = Math.max(1, round | 0);
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

// ───────────────────────────────────────────────────────────── 검류 무기 4종 통일
export const WEAPONS = {
  blade: {
    id: 'blade', key: '1', kr: '발도 참격', glyph: '⚔',
    unlockRound: 1, cd: 0.16, mult: 1.0, uptime: 0.78,
    color: '#22f3ff', hint: '가로질러 일섬 절단',
  },
  hammer: {
    id: 'hammer', key: '2', kr: '연속 찌르기', glyph: '🗡',
    unlockRound: 4, cd: 0.28, mult: 1.85, uptime: 0.84,
    color: '#ffd166', hint: '쾌속 다단 찌르기',
  },
  drill: {
    id: 'drill', key: '3', kr: '차원 관통검', glyph: '⚡',
    unlockRound: 8, cd: 0.085, mult: 0.31, heatMax: 2.2, heatRate: 0.95,
    uptime: 0.94, color: '#7ff7ff', hint: '조준 직선 관통',
  },
};
export const WEAPON_ORDER = ['blade', 'hammer', 'drill'];

export const ORBITAL = {
  id: 'orbital', key: '4', kr: '비검 위성', glyph: '✦',
  unlockRound: 12, baseBlades: 2, maxBlades: 10,
  cd: 0.38, mult: 0.52, radius: 1.42, speed: 1.3, uptime: 1.0,
};

export function weaponDps(id, power, st) {
  const w = WEAPONS[id];
  if (id === 'orbital') {
    const n = Math.max(0, st.orbitalBlades | 0);
    return (n * power * ORBITAL.mult * st.orbitalMul) / (ORBITAL.cd / (st.speed * (st.orbitalSpeed || 1)));
  }
  if (!w) return 0;
  let mult = w.mult;
  if (id === 'blade') mult *= st.bladeMul;
  if (id === 'hammer') mult *= st.hammerMul * (1 + (st.thrustExtra || 0) * 0.55);
  if (id === 'drill') mult *= st.drillMul * 1.6;
  const cdMul = id === 'blade' ? (st.bladeCdMul || 1) : id === 'hammer' ? (st.hammerCdMul || 1) : 1;
  return (power * mult * w.uptime) / ((w.cd * cdMul) / st.speed);
}

export function totalDps(power, st) {
  let best = 0;
  for (const id of WEAPON_ORDER) best = Math.max(best, weaponDps(id, power, st));
  if (st.orbitalBlades > 0) best += weaponDps('orbital', power, st);
  return best * st.dmgMul;
}

// ───────────────────────────────────────────────────────────── HP · 경제 · 환생 공식
export function targetMaxHp(round) {
  const r = Math.max(1, round | 0);
  const tier = tierForRound(r);
  if (r <= 50) {
    return Math.round(HP.base * Math.pow(HP.growth, r - 1) * wallStep(r) * tier.hpMul);
  }
  const base50 = targetMaxHp(50);
  const tierStep = TIERS[4].hpMul / TIERS[3].hpMul;
  return Math.round(base50 * tierStep * Math.pow(HP.voidGrowth, r - 50));
}

export function bossValue(round) {
  const r = Math.max(1, round | 0);
  const raw = BASE.goldBase * Math.pow(BASE.goldGrowth, r - 1);
  return Math.max(10, Math.round(raw / 5) * 5);
}

export function coreGain(round, mul = 1) {
  const r = Math.max(1, round | 0);
  return Math.max(1, Math.round((BASE.coreBase + BASE.corePerRound * (r - 1)) * mul));
}

export function runTimeMax(stats = {}, save = {}) {
  const timeLv = (stats.timeLv || 0);
  const rebirths = Math.min(20, save.rebirths || 0);
  const relic = stats.timeRelic || 0;
  const t = BASE.runTime + BASE.timeNode * timeLv + BASE.timeRebirth * rebirths + relic;
  return Math.min(BASE.runTimeCap, Math.max(BASE.runTime, Math.round(t * 2) / 2));
}

// 수동 전략 환생 대량 코어 보상 (최고 도달 라운드 기반 지수 보상)
export function rebirthCores(round, mul = 1) {
  const r = Math.max(1, round | 0);
  return Math.max(10, Math.floor(BASE.rebirthBase * Math.pow(r, 1.38) * mul));
}

// 유물 3택 뽑기 점진적 가격 상승 (보유 수에 비례)
export function relicDrawCost(save) {
  const owned = (save && Array.isArray(save.relics)) ? save.relics.length : 0;
  return Math.round(BASE.relicDraw * Math.pow(BASE.relicDrawGrowth, owned));
}

// 유물 장착 슬롯 확장 비용(코어)
export function relicSlotExpandCost(save) {
  const buys = (save && save.relicSlotBuys) || 0;
  if (buys >= BASE.relicSlotMaxBuys) return Infinity;
  return Math.round(BASE.relicSlotBaseCost * Math.pow(BASE.relicSlotGrowth, buys));
}

// ───────────────────────────────────────────────────────────── 기본 강화 트리 18종 (3단계 · 골드 · 환생 전까지 유지)
export const STAR_TIERS = [
  { tier: 1, kr: '1단계 · 기본 검술', sub: '초반 성장의 핵심 기반' },
  { tier: 2, kr: '2단계 · 심화 검기', sub: '치명타 · 연타 · 관통 · 비검 해금' },
  { tier: 3, kr: '3단계 · 초월 각성', sub: '후반 폭발적 배율과 보너스' },
];

export const STARS = [
  // ── 1단계 (초반)
  { id: 'power', tier: 1, kr: '검기 증폭 I', glyph: '◈', max: 8, cost: 35, growth: 1.38, req: null, role: '모든 검류 무기 피해를 올린다', effect: (l) => `전체 피해 +${l * 8}%`, apply: (s, l) => { s.powerMul *= Math.pow(1.08, l); } },
  { id: 'edge', tier: 1, kr: '발도 참격 I', glyph: '⚔', max: 6, cost: 35, growth: 1.4, req: null, role: '발도 참격 피해를 올린다', effect: (l) => `참격 피해 +${l * 16}%`, apply: (s, l) => { s.bladeMul *= Math.pow(1.16, l); } },
  { id: 'greed', tier: 1, kr: '황금 검흔 I', glyph: '✦', max: 6, cost: 50, growth: 1.45, req: null, role: '보스에게서 얻는 골드가 늘어난다', effect: (l) => `골드 획득 +${l * 15}%`, apply: (s, l) => { s.goldMul *= 1 + 0.15 * l; } },
  { id: 'haste', tier: 1, kr: '쾌검 가속 I', glyph: '»', max: 6, cost: 45, growth: 1.42, req: null, role: '모든 검류 공격 속도가 빨라진다', effect: (l) => `공격 속도 +${l * 6}%`, apply: (s, l) => { s.speed *= Math.pow(1.06, l); } },
  { id: 'time', tier: 1, kr: '전투 지속', glyph: '⏣', max: 8, cost: 80, growth: 1.55, req: null, role: '한 판의 제한시간을 늘린다', effect: (l) => `제한시간 +${(l * BASE.timeNode).toFixed(1)}초`, apply: (s, l) => { s.timeLv += l; } },
  { id: 'range', tier: 1, kr: '공격 범위', glyph: '⤢', max: 5, cost: 70, growth: 1.5, req: { id: 'edge', lv: 2 }, role: '참격·찌르기 판정 범위를 넓힌다', effect: (l) => `판정 범위 +${l * 5}%`, apply: (s, l) => { s.rangeMul *= 1 + 0.05 * l; } },

  // ── 2단계 (중반)
  { id: 'weight', tier: 2, kr: '연속 찌르기 I', glyph: '🗡', max: 6, cost: 75, growth: 1.44, req: { id: 'power', lv: 2 }, role: '연속 찌르기 피해를 올린다', effect: (l) => `찌르기 피해 +${l * 18}%`, apply: (s, l) => { s.hammerMul *= Math.pow(1.18, l); } },
  { id: 'thrust_multi', tier: 2, kr: '찌르기 연타', glyph: '⇶', max: 5, cost: 110, growth: 1.52, req: { id: 'weight', lv: 2 }, role: '찌르기 시 확률적으로 추가 찌르기 발동', effect: (l) => `추가 찌르기 +${l * 14}%`, apply: (s, l) => { s.thrustExtra += 0.14 * l; } },
  { id: 'crit', tier: 2, kr: '급소 간파', glyph: '✶', max: 8, cost: 85, growth: 1.44, req: { id: 'edge', lv: 3 }, role: '치명타 확률을 올린다', effect: (l) => `치명타 확률 +${l * 4}%`, apply: (s, l) => { s.crit += 0.04 * l; } },
  { id: 'fury', tier: 2, kr: '치명 절단', glyph: '✷', max: 8, cost: 100, growth: 1.45, req: { id: 'crit', lv: 2 }, role: '치명타 배율을 크게 올린다', effect: (l) => `치명타 배율 +${(l * 0.25).toFixed(2)}배`, apply: (s, l) => { s.critMult += 0.25 * l; } },
  { id: 'heat', tier: 2, kr: '차원 관통 I', glyph: '⚡', max: 6, cost: 95, growth: 1.44, req: { id: 'power', lv: 3 }, role: '차원 관통검 피해를 올린다', effect: (l) => `관통검 피해 +${l * 18}%`, apply: (s, l) => { s.drillMul *= Math.pow(1.18, l); } },
  { id: 'orbit', tier: 2, kr: '비검 소환', glyph: '◎', max: 6, cost: 160, growth: 1.65, req: { id: 'haste', lv: 3 }, role: '주위를 회전하며 베는 비검 위성 소환', effect: (l) => `비검 위성 +${l}기`, apply: (s, l) => { s.orbitalBlades += l; } },

  // ── 3단계 (후반)
  { id: 'edge2', tier: 3, kr: '발도 참격 II', glyph: '⚔', max: 8, cost: 260, growth: 1.46, req: { id: 'edge', lv: 4 }, role: '고급 발도술로 참격 피해를 대폭 증폭', effect: (l) => `참격 피해 +${l * 22}%`, apply: (s, l) => { s.bladeMul *= Math.pow(1.22, l); } },
  { id: 'power2', tier: 3, kr: '검기 증폭 II', glyph: '◈', max: 10, cost: 280, growth: 1.45, req: { id: 'power', lv: 5 }, role: '모든 검류 무기 피해를 상위 배율로 강화', effect: (l) => `전체 피해 +${l * 12}%`, apply: (s, l) => { s.powerMul *= Math.pow(1.12, l); } },
  { id: 'greed2', tier: 3, kr: '보스 골드 보너스', glyph: '✦', max: 8, cost: 240, growth: 1.5, req: { id: 'greed', lv: 4 }, role: '보스 타격 및 처치 시 골드 대폭 증가', effect: (l) => `보스 골드 +${l * 22}%`, apply: (s, l) => { s.goldMul *= 1 + 0.22 * l; } },
  { id: 'fever', tier: 3, kr: '공명 가속', glyph: '❂', max: 6, cost: 180, growth: 1.48, req: { id: 'crit', lv: 3 }, role: '공명 게이지 충전 속도를 높인다', effect: (l) => `공명 게이지 +${l * 16}%`, apply: (s, l) => { s.feverGain *= 1 + 0.16 * l; } },
  { id: 'core', tier: 3, kr: '코어 추출', glyph: '❖', max: 6, cost: 300, growth: 1.62, req: { id: 'power2', lv: 2 }, role: '보스 파괴 및 환생 시 코어를 더 얻는다', effect: (l) => `코어 획득 +${l * 12}%`, apply: (s, l) => { s.coreMul *= 1 + 0.12 * l; } },
  { id: 'head', tier: 3, kr: '선봉 돌파', glyph: '⇥', max: 5, cost: 340, growth: 2.0, req: { id: 'power2', lv: 3 }, role: '판을 더 높은 라운드에서 즉시 시작한다', effect: (l) => `${1 + l}라운드에서 시작`, apply: (s, l) => { s.startRound += l; } },
  { id: 'mark', tier: 3, kr: '초월 검각', glyph: '✜', max: 30, cost: 420, growth: 1.24, req: { id: 'power2', lv: 4 }, role: '한계를 돌파하는 무한 복리 검기 각인', effect: (l) => `전체 피해 복리 ×${Math.pow(1.08, l).toFixed(2)}`, apply: (s, l) => { s.dmgMul *= Math.pow(1.08, l); } },
];
export const STAR_BY_ID = Object.fromEntries(STARS.map((n) => [n.id, n]));

export function starUnlocked(node, stars = {}) {
  if (!node || !node.req) return true;
  return ((stars && stars[node.req.id]) || 0) >= node.req.lv;
}

export function starReqText(node) {
  if (!node || !node.req) return '';
  const parent = STAR_BY_ID[node.req.id];
  const name = parent ? parent.kr : node.req.id;
  return `${name} Lv.${node.req.lv} 달성 시 해금`;
}

export function starCost(node, level) {
  return Math.round((node.cost * Math.pow(node.growth, level)) / 5) * 5;
}
export function starTotalCost(node) {
  let s = 0;
  for (let l = 0; l < node.max; l++) s += starCost(node, l);
  return s;
}

// ───────────────────────────────────────────────────────────── 신규 [스킬] 탭 — 로스트아크 트라이포트 방식
export const TRIPOD_TIERS = [
  { tier: 1, kr: '1티어 특성', needRound: 1, needText: '기본 해금' },
  { tier: 2, kr: '2티어 특성', needRound: 5, needText: '5라운드 도달 시 해금' },
  { tier: 3, kr: '3티어 궁극', needRound: 12, needText: '12라운드 도달 시 해금' },
];

export const TRIPODS = {
  blade: {
    kr: '발도 참격',
    sub: '넓은 궤적 베기 · 관통 시 일섬 절단',
    tiers: [
      [
        { id: 'afterimage', kr: '잔상 베기', desc: '관통 일섬 시 35% 피해의 잔상 검기 1회 추가 발동' },
        { id: 'keen_edge', kr: '예리한 검기', desc: '발도 참격 치명타 확률 +15%' },
        { id: 'wide_draw', kr: '넓은 발도', desc: '발도 참격 판정 범위 +18%' },
      ],
      [
        { id: 'bleed_cut', kr: '출혈 검흔', desc: '참격 명중 시 3초간 초당 45% 출혈 지속 피해 부여' },
        { id: 'combo_amp', kr: '연격 증폭', desc: '연격 1회당 참격 피해 보너스 2배 적용' },
        { id: 'seal_rend', kr: '약점 절단', desc: '약점 인장을 베면 추가 피해 +55%' },
      ],
      [
        { id: 'dim_cleave', kr: '차원 양단', desc: '일섬 절단 피해 +55% · 검기 폭발 충격파 추가' },
        { id: 'endless_draw', kr: '무한 발도', desc: '참격 쿨다운 -25% · 최대 연격 상한 +6' },
      ],
    ],
  },
  hammer: {
    kr: '연속 찌르기',
    sub: '고속 다단 찌르기 · 집중 연타',
    tiers: [
      [
        { id: 'triple_poke', kr: '쾌속 3연타', desc: '찌르기 1회당 3연속 다단 히트(총 120% 피해)' },
        { id: 'vital_poke', kr: '급소 찌르기', desc: '연속 찌르기 치명타 배율 +0.6배' },
        { id: 'heavy_thrust', kr: '강화 관통', desc: '연속 찌르기 기본 피해 +32%' },
      ],
      [
        { id: 'sword_wave', kr: '검압 파동', desc: '찌르기 명중 시 45% 피해의 검압 충격파 추가' },
        { id: 'pierce_bleed', kr: '출혈 천공', desc: '찌르기 명중 시 출혈 지속 피해 중첩 부여' },
        { id: 'res_siphon', kr: '공명 흡수', desc: '찌르기 명중마다 공명 게이지 +5 즉시 충전' },
      ],
      [
        { id: 'flurry_storm', kr: '천검 난무', desc: '찌르기 쿨다운 -30% · 25% 확률로 2배 연타' },
        { id: 'heart_pierce', kr: '심장 관통', desc: '체력 50% 이하 보스에게 찌르기 피해 +65%' },
      ],
    ],
  },
  drill: {
    kr: '차원 관통검',
    sub: '포인터 고정 직선 관통 · 과열 방출',
    tiers: [
      [
        { id: 'fast_heat', kr: '급속 과열', desc: '관통검 열기 상승 속도 2배' },
        { id: 'focus_beam', kr: '집중 검기', desc: '차원 관통검 기본 피해 +35%' },
        { id: 'wide_beam', kr: '열선 확장', desc: '차원 관통검 판정 범위 +22%' },
      ],
      [
        { id: 'pierce_nova', kr: '관통 폭발', desc: '최대 열기 유지 시 0.8초마다 280% 차원 폭발' },
        { id: 'melt_bleed', kr: '용해 출혈', desc: '관통검 명중 시 고열 출혈 피해 부여' },
        { id: 'heat_keep', kr: '잔열 보존', desc: '조준을 떼어도 열기가 절반 속도로 천천히 냉각' },
      ],
      [
        { id: 'dim_collapse', kr: '차원 붕괴', desc: '과열 최대 시 치명타 확률 +45% · 피해 +45%' },
        { id: 'beam_res', kr: '공명 과부하', desc: '관통검 타격마다 공명 게이지 고속 충전' },
      ],
    ],
  },
  orbital: {
    kr: '비검 위성',
    sub: '모노리스 주위를 회전하며 베는 부유 비검',
    tiers: [
      [
        { id: 'twin_spin', kr: '쾌속 회전', desc: '비검 위성 회전 및 공격 속도 +32%' },
        { id: 'razor_orb', kr: '예리한 비검', desc: '비검 위성 기본 피해 +40%' },
        { id: 'extra_orb', kr: '추가 비검', desc: '비검 위성 +1기 상시 추가 소환' },
      ],
      [
        { id: 'homing_burst', kr: '추적 검기', desc: '비검 타격 시 25% 확률로 140% 검기 폭발' },
        { id: 'seal_seeker', kr: '약점 추격', desc: '비검 위성이 활성 약점 인장을 자동 타격' },
        { id: 'bleed_orb', kr: '출혈 검날', desc: '비검 타격 시 출혈 지속 피해 부여' },
      ],
      [
        { id: 'myriad_swords', kr: '만검 귀종', desc: '소환된 비검 1기당 전체 무기 피해 +10%' },
        { id: 'fever_swords', kr: '공명 비검', desc: '공명 폭주 중 비검 공격 속도 2.2배' },
      ],
    ],
  },
};

export function tripodTierUnlocked(tierIdx, save, round = 1) {
  const def = TRIPOD_TIERS[tierIdx];
  if (!def) return false;
  const best = Math.max((save && save.best && save.best.round) || 0, round | 0);
  return best >= def.needRound;
}

// ───────────────────────────────────────────────────────────── 유물 15종 (플레이 스타일 변경 특수 효과 중심)
export const RELICS = [
  { id: 'heart', kr: '검기 폭발의 핵', glyph: '✸', desc: '베기·타격 5회마다 320% 검기 폭발 발동', apply: (s) => { s.relicFlags.burst5 = true; } },
  { id: 'hourglass', kr: '최후 3초의 각성', glyph: '⧖', desc: '남은 시간 3초 이하 시 치명타 100% · 피해 1.5배', apply: (s) => { s.relicFlags.last3s = true; } },
  { id: 'resonator', kr: '연쇄 공명핵', glyph: '✜', desc: '약점 인장 파괴 시 공명 +35% 및 추가 충격파', apply: (s) => { s.relicFlags.sealBurst = true; s.feverGain *= 1.25; } },
  { id: 'smith', kr: '선제 일격의 칼집', glyph: '⚔', desc: '보스 처치 후 다음 라운드 첫 타격 피해 3배', apply: (s) => { s.relicFlags.firstStrike3x = true; } },
  { id: 'frost', kr: '일섬의 메아리', glyph: '◈', desc: '관통 일섬 발동 시 50% 피해의 추가 잔상 참격', apply: (s) => { s.relicFlags.iaiEcho = true; } },
  { id: 'coil', kr: '과열 방전 코일', glyph: '⚡', desc: '차원 관통검 최대 과열 시 400% 광역 방전', apply: (s) => { s.relicFlags.overheatNova = true; } },
  { id: 'eye', kr: '비검 군단의 눈', glyph: '◎', desc: '비검 위성 +2기 · 비검 치명타 시 골드 추가 획득', apply: (s) => { s.orbitalBlades += 2; s.relicFlags.orbGold = true; } },
  { id: 'raider', kr: '처형자의 인장', glyph: '❖', desc: '체력 25% 이하 보스 처형 피해 +80% · 코어 +35%', apply: (s) => { s.relicFlags.execute25 = true; s.coreMul *= 1.35; } },
  { id: 'shard', kr: '혈흔 공명 파편', glyph: '◆', desc: '출혈 상태 보스에게 가하는 모든 피해 +45%', apply: (s) => { s.relicFlags.bleedBonus = true; } },
  { id: 'rune', kr: '개전 폭주의 룬', glyph: '⟁', desc: '라운드 시작 시 공명 게이지 50% 충전', apply: (s) => { s.startFever += 50; } },
  { id: 'compass', kr: '거신 사냥꾼의 나침반', glyph: '✧', desc: '벽 보스 및 20R 이상 대상 치명타 배율 +1.2배', apply: (s) => { s.relicFlags.bossCrit = true; } },
  { id: 'last', kr: '파갑의 모래시계', glyph: '⬢', desc: '벽 보스 페이즈 파괴 시 남은 시간 +3초 즉시 연장', apply: (s) => { s.relicFlags.phaseTime = true; s.timeRelic += 2.0; } },
  { id: 'tempo', kr: '쾌검 리듬', glyph: '»', desc: '5연격 이상 유지 시 공격 속도 +35%', apply: (s) => { s.relicFlags.comboHaste = true; } },
  { id: 'hoard', kr: '황금 사냥꾼', glyph: '✦', desc: '치명타 발동 시 보스 가치의 4% 추가 골드 획득', apply: (s) => { s.relicFlags.critGold = true; } },
  { id: 'scar', kr: '무한 궤적의 상흔', glyph: '∞', desc: '연격 유지 시간 +2.0초 · 최대 연격 상한 +8', apply: (s) => { s.comboLifeBonus += 2.0; s.comboMax += 8; } },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

// ───────────────────────────────────────────────────────────── 키네틱 배선
export const GRID_NODES = [
  { id: 'blade', x: 50, y: 12, kr: '발도 참격' },
  { id: 'hammer', x: 88, y: 38, kr: '연속 찌르기' },
  { id: 'drill', x: 72, y: 86, kr: '차원 관통검' },
  { id: 'orbital', x: 28, y: 86, kr: '비검 위성' },
  { id: 'core', x: 11, y: 38, kr: '심장' },
];
export const GRID_NODE_BY_ID = Object.fromEntries(GRID_NODES.map((n) => [n.id, n]));

export const LINKS = [
  { id: 'core-blade', a: 'core', b: 'blade', kr: '심장 발도', desc: '발도 참격마다 심장이 울려 전체 피해 상승', boost: 0.1, all: true },
  { id: 'core-orbital', a: 'core', b: 'orbital', kr: '심장 비검', desc: '심장이 비검을 밀어 전체 피해 상승', boost: 0.1, all: true },
  { id: 'blade-hammer', a: 'blade', b: 'hammer', kr: '충격 발도', desc: '연속 찌르기마다 참격 파동', boost: 0.22 },
  { id: 'hammer-drill', a: 'hammer', b: 'drill', kr: '과열 천공', desc: '연속 찌르기마다 관통 방전', boost: 0.22 },
  { id: 'blade-drill', a: 'blade', b: 'drill', kr: '절단 열선', desc: '발도 참격 8회마다 차원 용해', boost: 0.22 },
  { id: 'blade-orbital', a: 'blade', b: 'orbital', kr: '비검 검기', desc: '발도 참격마다 비검 사출', boost: 0.2 },
  { id: 'hammer-orbital', a: 'hammer', b: 'orbital', kr: '궤도 연타', desc: '연속 찌르기마다 비검 폭격', boost: 0.2 },
  { id: 'drill-orbital', a: 'drill', b: 'orbital', kr: '용해 비검', desc: '차원 관통 중 비검 가속', boost: 0.2 },
];
export const LINK_BY_ID = Object.fromEntries(LINKS.map((l) => [l.id, l]));

export function gridBoost(stats) {
  const b = { blade: 1, hammer: 1, drill: 1, orbital: 1, all: 1 };
  for (const id of stats.links || []) {
    const l = LINK_BY_ID[id];
    if (!l) continue;
    if (l.all) { b.all *= 1 + l.boost; continue; }
    if (b[l.a] != null) b[l.a] *= 1 + l.boost;
    if (b[l.b] != null) b[l.b] *= 1 + l.boost;
  }
  return b;
}

// ───────────────────────────────────────────────────────────── 시련 계약 (40라운드)
export const CONTRACTS = [
  { id: 'hurry', kr: '시간 압박', glyph: '⧗', timeCut: 3, coreMul: 1.6, desc: '제한시간 −3초 · 코어 +60%' },
  { id: 'regen', kr: '재생 장갑', glyph: '⟳', hpMul: 1.0, regen: 0.014, coreMul: 1.5, desc: '보스가 회복 · 코어 +50%' },
  { id: 'sealed', kr: '봉인', glyph: '⛓', disable: true, dmgMul: 1.7, coreMul: 1.45, desc: '무기 1종 봉인 · 전체 +70%' },
  { id: 'blind', kr: '무표식', glyph: '◌', noSeals: true, dmgMul: 1.45, coreMul: 1.4, desc: '약점 없음 · 전체 +45%' },
  { id: 'titan', kr: '거신', glyph: '⬣', hpMul: 1.7, coreMul: 1.8, desc: '보스 체력 +70% · 코어 +80%' },
  { id: 'frenzy', kr: '광란', glyph: '❂', feverDmg: 1.5, hpMul: 1.15, coreMul: 1.35, desc: '피버 1.5배 · 체력 +15%' },
  { id: 'hollow', kr: '공허 침식', glyph: '✧', startRound: 6, coreMul: 1.5, desc: '6라운드 뒤에서 시작 · 코어 +50%' },
  { id: 'gambit', kr: '도박', glyph: '✶', timeCut: 5, coreMul: 2.1, desc: '제한시간 −5초 · 코어 +110%' },
];
export const CONTRACT_BY_ID = Object.fromEntries(CONTRACTS.map((c) => [c.id, c]));
export const CONTRACTS_UNLOCK_ROUND = 40;

export function contractsUnlocked(save, round = 1) {
  const best = Math.max((save && save.best && save.best.round) || 0, round | 0);
  return best >= CONTRACTS_UNLOCK_ROUND;
}

// ───────────────────────────────────────────────────────────── 이정표
export const MILESTONES = [
  { id: 'wall10', kr: '첫 벽', need: '10라운드 벽 보스 돌파', test: (s) => (s.best.round || 0) >= 11 },
  { id: 'wall20', kr: '금고 사냥꾼', need: '20라운드 벽 보스 돌파', test: (s) => (s.best.round || 0) >= 21 },
  { id: 'wall35', kr: '거신 사냥꾼', need: '35라운드 벽 보스 돌파', test: (s) => (s.best.round || 0) >= 36 },
  { id: 'wall50', kr: '심연의 문', need: '50라운드 돌파', test: (s) => (s.best.round || 0) >= 51 },
  { id: 'wall60', kr: '공허 정복', need: '60라운드 돌파', test: (s) => (s.best.round || 0) >= 61 },
  { id: 'awaken', kr: '각성자', need: '55라운드 각성 코어 획득', test: (s) => (s.voidBest || 0) >= 55 },
  { id: 'rebirth10', kr: '열 번의 환생', need: '환생 10회', test: (s) => (s.rebirths || 0) >= 10 },
  { id: 'rebirth100', kr: '백 번의 환생', need: '환생 100회', test: (s) => (s.rebirths || 0) >= 100 },
  { id: 'relics', kr: '유물 수집가', need: '유물 15종 수집', test: (s) => (s.relics || []).length >= RELICS.length },
  { id: 'links', kr: '배선 완성', need: '배선 6개 연결', test: (s) => (s.links || []).length >= 6 },
  { id: 'contract', kr: '시련의 맹세', need: '시련 3개 동시 선택', test: (s) => (s.contracts || []).length >= 3 },
  { id: 'cores', kr: '코어 수집가', need: '누적 코어 1만', test: (s) => (s.totalCores || 0) >= 10000 },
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
  return clamp(0.68 + k * 0.52, 0.68, 1.75);
}

// ───────────────────────────────────────────────────────────── 강화소 탭 (신규 스킬 탭 포함)
export const TABS = [
  { id: 'stars', kr: '기본 강화', glyph: '✦', sub: '골드 트리' },
  { id: 'skills', kr: '스킬', glyph: '⚔', sub: '트라이포트' },
  { id: 'relics', kr: '유물', glyph: '▣', sub: '3택 뽑기' },
  { id: 'grid', kr: '배선도', glyph: '⚡', sub: '칩셋 연결' },
  { id: 'rebirth', kr: '환생', glyph: '❂', sub: '수동 초기화' },
  { id: 'contracts', kr: '시련', glyph: '✧', sub: '위험한 계약' },
];

export function tabState(tab, save, round = 1) {
  const best = Math.max(save.best ? save.best.round : 0, round | 0);
  switch (tab) {
    case 'stars':
      return { open: true, need: '' };
    case 'skills':
      return { open: true, need: '' };
    case 'relics':
      return best >= 3 || (save.cores || 0) > 0 || (save.relics || []).length > 0
        ? { open: true, need: '' }
        : { open: false, need: '3라운드 도달 또는 코어 획득 시 해금' };
    case 'grid':
      return (save.chips || []).length > 0
        ? { open: true, need: '' }
        : { open: false, need: '10라운드 벽 보스 최초 돌파 시 해금' };
    case 'rebirth':
      return best >= BASE.rebirthUnlock || (save.rebirths || 0) > 0
        ? { open: true, need: '' }
        : { open: false, need: `${BASE.rebirthUnlock}라운드 도달 시 해금` };
    case 'contracts':
      return contractsUnlocked(save, best)
        ? { open: true, need: '' }
        : { open: false, need: `${CONTRACTS_UNLOCK_ROUND}라운드 도달 시 해금` };
    default:
      return { open: false, need: '' };
  }
}

// ───────────────────────────────────────────────────────────── 영구 강화 (코어 · 환생 탭)
export const PERMA = [
  { id: 'legacy', kr: '유산', glyph: '◈', max: 12, cost: 60, growth: 1.7, role: '환생 후에도 시작 골드를 보유한다', effect: (l) => `환생 시작 골드 +${l * 120}`, apply: (s, l) => { s.startGold += l * 120; } },
  { id: 'heart', kr: '영구 심장', glyph: '❤', max: 20, cost: 90, growth: 1.45, role: '모든 검류 피해를 영구히 증폭', effect: (l) => `전체 피해 +${l * 8}%`, apply: (s, l) => { s.dmgMul *= Math.pow(1.08, l); } },
  { id: 'vault', kr: '성물함', glyph: '▣', max: 2, cost: 350, growth: 3.0, role: '유물 장착 칸을 영구히 확장', effect: (l) => `유물 장착 칸 +${l}`, apply: () => {} },
  { id: 'core', kr: '정수 결정', glyph: '❖', max: 10, cost: 100, growth: 1.55, role: '코어 획득량을 영구히 증폭', effect: (l) => `코어 획득 +${l * 12}%`, apply: (s, l) => { s.coreMul *= 1 + 0.12 * l; } },
];
export const PERMA_BY_ID = Object.fromEntries(PERMA.map((n) => [n.id, n]));

export function permaCost(node, level) {
  return Math.round(node.cost * Math.pow(node.growth, level));
}

export function relicSlots(save) {
  const buys = (save && save.relicSlotBuys) || 0;
  const permaVault = (save && save.perma && save.perma.vault) || 0;
  const rebirthBonus = Math.min(2, Math.floor(((save && save.rebirths) || 0) / 5));
  return 3 + buys + permaVault + rebirthBonus;
}

// ───────────────────────────────────────────────────────────── 세이브 (ssmonolith.steam.v2 호환 확장)
export function createSave() {
  return {
    v: 2,
    gold: 0,
    stars: {},
    tripods: {
      blade: ['afterimage', null, null],
      hammer: ['triple_poke', null, null],
      drill: ['fast_heat', null, null],
      orbital: ['twin_spin', null, null],
    },
    cores: 0,
    rebirths: 0,
    best: { round: 0, cores: 0, run: 0 },
    runs: 0,
    links: [],
    chips: [],
    relics: [],
    equipped: [],
    relicSlotBuys: 0,
    relicDraft: null,
    perma: {},
    contracts: [],
    seenTiers: {},
    seenContracts: {},
    muted: false,
    reduced: false,
    hoverAttack: true,   // 기본 조작: 무클릭 마우스 스와이프 ON
    tutorial: true,
    since: 0,
    voidBest: 0,
    totalDamage: 0,
    totalCores: 0,
    bestTime: 0,
    tutorialStep: 0,
    seenRelics: {},
    milestones: {},
  };
}

const isNum = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function normalizeSave(raw) {
  const s = createSave();
  if (!raw || typeof raw !== 'object') return s;
  if (isNum(+raw.gold)) s.gold = Math.floor(+raw.gold);
  if (raw.stars && typeof raw.stars === 'object') {
    for (const n of STARS) {
      const lv = raw.stars[n.id];
      if (isNum(+lv)) s.stars[n.id] = Math.min(n.max, Math.floor(+lv));
    }
  }
  if (raw.tripods && typeof raw.tripods === 'object') {
    for (const wid of Object.keys(TRIPODS)) {
      const arr = raw.tripods[wid];
      if (Array.isArray(arr)) {
        s.tripods[wid] = [0, 1, 2].map((ti) => {
          const val = arr[ti];
          const valid = TRIPODS[wid].tiers[ti].some((t) => t.id === val);
          return valid ? val : s.tripods[wid][ti];
        });
      }
    }
  }
  if (isNum(raw.cores)) s.cores = Math.floor(raw.cores);
  if (isNum(raw.rebirths)) s.rebirths = Math.floor(raw.rebirths);
  if (raw.best && typeof raw.best === 'object') {
    if (isNum(+raw.best.round)) s.best.round = Math.floor(+raw.best.round);
    if (isNum(+raw.best.cores)) s.best.cores = Math.floor(+raw.best.cores);
    if (isNum(+raw.best.run)) s.best.run = Math.floor(+raw.best.run);
  }
  if (isNum(raw.runs)) s.runs = Math.floor(raw.runs);
  if (Array.isArray(raw.links)) s.links = raw.links.filter((id) => LINK_BY_ID[id]).slice(0, 6);
  if (Array.isArray(raw.chips)) s.chips = [...new Set(raw.chips.filter((id) => LINK_BY_ID[id]))].slice(0, 30);
  if (raw.perma && typeof raw.perma === 'object') {
    for (const n of PERMA) {
      const lv = raw.perma[n.id];
      if (isNum(+lv)) s.perma[n.id] = Math.min(n.max, Math.floor(+lv));
    }
  }
  if (isNum(+raw.relicSlotBuys)) s.relicSlotBuys = Math.min(BASE.relicSlotMaxBuys, Math.floor(+raw.relicSlotBuys));
  if (Array.isArray(raw.relics)) s.relics = [...new Set(raw.relics.filter((id) => RELIC_BY_ID[id]))];
  if (Array.isArray(raw.equipped)) s.equipped = raw.equipped.filter((id) => s.relics.includes(id));
  s.equipped = [...new Set(s.equipped)].slice(0, relicSlots(s));
  if (Array.isArray(raw.relicDraft)) {
    const validDraft = raw.relicDraft.filter((id) => RELIC_BY_ID[id] && !s.relics.includes(id)).slice(0, 3);
    s.relicDraft = validDraft.length ? validDraft : null;
  }
  if (Array.isArray(raw.contracts)) s.contracts = [...new Set(raw.contracts.filter((id) => CONTRACT_BY_ID[id]))].slice(0, 3);
  if (raw.seenTiers && typeof raw.seenTiers === 'object') s.seenTiers = { ...raw.seenTiers };
  if (raw.seenContracts && typeof raw.seenContracts === 'object') s.seenContracts = { ...raw.seenContracts };
  s.muted = !!raw.muted;
  s.reduced = !!raw.reduced;
  s.hoverAttack = raw.hoverAttack !== false;
  s.tutorial = raw.tutorial !== false;
  if (isNum(raw.since)) s.since = raw.since;
  if (isNum(raw.voidBest)) s.voidBest = Math.floor(raw.voidBest);
  if (isNum(+raw.totalDamage)) s.totalDamage = Math.floor(+raw.totalDamage);
  if (isNum(+raw.totalCores)) s.totalCores = Math.floor(+raw.totalCores);
  if (isNum(raw.bestTime)) s.bestTime = raw.bestTime;
  if (isNum(raw.tutorialStep)) s.tutorialStep = Math.min(9, Math.floor(raw.tutorialStep));
  if (raw.seenRelics && typeof raw.seenRelics === 'object') s.seenRelics = { ...raw.seenRelics };
  if (raw.milestones && typeof raw.milestones === 'object') s.milestones = { ...raw.milestones };
  return s;
}

export function serializableSave(s) {
  return JSON.stringify({
    v: 2,
    gold: Math.round(s.gold || 0),
    stars: s.stars || {},
    tripods: s.tripods || {},
    cores: Math.round(s.cores || 0),
    rebirths: s.rebirths || 0,
    best: s.best, runs: s.runs,
    links: s.links, chips: s.chips, relics: s.relics, equipped: s.equipped,
    relicSlotBuys: s.relicSlotBuys || 0,
    relicDraft: s.relicDraft || null,
    perma: s.perma,
    contracts: s.contracts, seenTiers: s.seenTiers, seenContracts: s.seenContracts,
    muted: s.muted, reduced: s.reduced, hoverAttack: s.hoverAttack !== false,
    tutorial: s.tutorial, since: s.since, voidBest: s.voidBest,
    totalDamage: Math.round(s.totalDamage || 0), totalCores: Math.round(s.totalCores || 0),
    bestTime: s.bestTime || 0, tutorialStep: s.tutorialStep || 0, seenRelics: s.seenRelics || {},
    milestones: s.milestones || {},
  });
}

export function loadSaveFrom(storage, key = SAVE_KEY) {
  if (!storage || typeof storage.getItem !== 'function') return createSave();
  try {
    const txt = storage.getItem(key);
    if (!txt) return createSave();
    return normalizeSave(JSON.parse(txt));
  } catch (e) {
    return createSave();
  }
}

export function saveTo(storage, save, key = SAVE_KEY) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try { storage.setItem(key, serializableSave(save)); return true; }
  catch (e) { return false; }
}

// ───────────────────────────────────────────────────────────── 유틸
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashSeed(n) {
  let h = 2166136261 ^ (n | 0);
  h = Math.imul(h, 16777619);
  h ^= h >>> 13;
  return h >>> 0;
}
export function fmt(n) {
  const v = Math.max(0, Math.floor(n));
  const trim = (x) => x.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  if (v >= 1e16) return trim(v / 1e16) + '경';
  if (v >= 1e12) return trim(v / 1e12) + '조';
  if (v >= 1e8) return trim(v / 1e8) + '억';
  if (v >= 1e4) return trim(v / 1e4) + '만';
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
export function fmtTime(sec) {
  const s = Math.max(0, sec);
  return s.toFixed(1) + '초';
}
