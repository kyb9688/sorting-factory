// 쓱싹 분류대 v15 — 융합 리부트 설정
//
// v15에서 바뀐 것:
//   1) 장비 진화 — 입력은 v15.1에서 방향 스치기로 통일, 장비는 손모양/반경/자동 선별
//      → 소용돌이 집게 → 보텍스 스위퍼 → 프리즘 음파 정렬기.
//      장비마다 '조작 방식'과 손맛이 완전히 달라진다.
//   2) 지속 공급 — 제한 시간이 남아 있는 한 상단 슈트에서 콩알이 계속 쏟아진다.
//   3) 기믹 콩알 — 모래시계·자석·폭탄·분열·황금·반동석.
//   4) 별자리 재편 — 장비 진화 · 공급/시간 · 기믹 콩알 · 마법/잭팟 네 갈래.
//
// 이 파일은 게임의 모든 '숫자와 데이터'를 담는다. game.js(시뮬레이션),
// render.js(그리기), ui.js(화면), tree.js(노드 별자리)가 여기서만 값을 읽는다.

export const VERSION = '20261202v15.2b';
export const VERSION_LABEL = 'v15.2 · 2H BALANCE';

// ────────────────────────────────────────────────────────────────── 런 규칙
export const RUN = {
  baseTime: 25,          // 기본 제한 시간(초)
  warnTime: 5,           // '남은 5초!' 연출 시작
  waveBonus: 4,          // 웨이브 목표 달성 시 추가 시간(초)
  waveBonusMax: 3,       // 런 하나에서 받을 수 있는 웨이브 보너스 횟수
  overspillGrace: 1.2,   // 시간이 0이 된 뒤 마지막 비행 알갱이를 기다려 주는 시간
  settleHold: 0.55,      // 정산 화면이 뜨기 전 짧은 여운
  minTable: 44,          // 테이블에 최소한 이만큼은 항상 깔려 있게
  landingBase: 3,        // 웨이브 기본 목표(알)
  landingPerWave: 9,
  manaDivisor: 10,       // 점수 → 마력 환산(정산에서 마력으로 바뀐다)
  maxRunTime: 180,
  maxGrains: 1400
};

// ────────────────────────────────────────────────────────── 지속 공급(슈트)
// 제한 시간이 남아 있는 동안 상단 슈트가 콩알을 계속 토해 낸다.
// '공급량' 노드를 열수록 초당 공급이 늘고, 슈트가 늘고, 테이블 최소량이 올라간다.
export const SUPPLY = {
  baseRate: 10,          // 초당 공급(알)
  ratePerStage: 0.08,    // 스테이지가 오르면 공급도 늘어난다
  burst: 10,             // 슈트가 한 번 '푸웅' 하고 쏟는 최대량
  burstEvery: 1.3,       // 버스트 주기(초)
  floorRatio: 0.5,       // 테이블 최소량 = 스테이지 물량 × 이 비율
  maxTable: 800,         // 테이블에 이 이상 쌓이면 공급을 잠시 멈춘다
  dropSpeed: 210,        // 슈트에서 떨어지는 속도(px/s)
  chuteGap: 0.5,         // 슈트 간 최소 간격(테이블 폭 비율)
  spawnSpread: 26        // 슈트 입구 좌우 흔들림(px)
};

// ─────────────────────────────────────────────────────────────── 장비 진화
// mode는 장비의 '손모양'이다. 분류 입력은 모든 단계가 방향 스치기(swipe)로 통일된다.
//   flick(젓가락·핀셋) → sweep(자석 주걱) → vortex(집게·스위퍼) → sonic(프리즘)
// swipeCount: 한 번 스칠 때 보내는 알 수, auto: Lv.4부터 자동 선별 해금
// radius: 기준 해상도(1280×720) 스치기 반경, rate: 초당 툴 액션 수
export const EQUIPMENT = [
  {
    lvl: 1, id: 'chopsticks', name: '나무 젓가락', en: 'WOODEN CHOPSTICKS', icon: '〃',
    mode: 'flick', radius: 58, rate: 5.2, flickCount: 3, swipeCount: 3, auto: false,
    color: '#e8c48a', glow: 'rgba(232,196,138,.55)',
    tagline: '맞는 그릇 방향으로 쓱',
    desc: '알갱이를 맞는 색 그릇 방향으로 스치면 그쪽으로 휙 날아간다. 틀린 그릇으로 보내면 튕겨 돌아온다.',
    tip: '맞는 색 그릇 방향으로 쓱 스치세요'
  },
  {
    lvl: 2, id: 'tweezers', name: '정밀 핀셋', en: 'PRECISION TWEEZERS', icon: '✂',
    mode: 'flick', radius: 74, rate: 7.4, flickCount: 4, swipeCount: 4, auto: false,
    color: '#bfe6ee', glow: 'rgba(191,230,238,.55)',
    tagline: '더 넓게, 한 번에 네 알',
    desc: '스치는 범위가 넓어져 멀리 있는 알갱이까지 걸린다. 한 번 스칠 때 네 알을 보낸다.',
    tip: '넓게 스치면 한 번에 4알'
  },
  {
    lvl: 3, id: 'spatula', name: '자석 주걱', en: 'MAGNET SPATULA', icon: '⌒',
    mode: 'sweep', radius: 126, rate: 12, flickCount: 0, swipeCount: 6, auto: false,
    color: '#8fe3ff', glow: 'rgba(143,227,255,.5)',
    tagline: '주걱이 알갱이를 끌어당긴다',
    desc: '주걱이 지나간 부채꼴이 자석이 되어 알갱이를 끌어당긴다. 스친 방향의 그릇으로 한 번에 여섯 알.',
    tip: '끌어당겨 스치면 한 번에 6알'
  },
  {
    lvl: 4, id: 'tongs', name: '소용돌이 집게', en: 'VORTEX TONGS', icon: '⋈',
    mode: 'vortex', radius: 150, rate: 16, flickCount: 0, swipeCount: 8, auto: true,
    color: '#b48bff', glow: 'rgba(180,139,255,.55)',
    tagline: '이 단계부터 자동 선별 해금!',
    desc: '스치기만 하면 알갱이들이 각자 자기 색 그릇을 알아서 찾아간다. 틀린 방향으로 쳐도 튕기지 않는다.',
    tip: '자동 선별 · 스치기만 하면 알아서 분류'
  },
  {
    lvl: 5, id: 'sweeper', name: '보텍스 스위퍼', en: 'VORTEX SWEEPER', icon: '✺',
    mode: 'vortex', radius: 176, rate: 21, flickCount: 0, swipeCount: 10, auto: true,
    color: '#ffd75e', glow: 'rgba(255,215,94,.55)',
    tagline: '자동 선별 · 회오리가 테이블을 쓸어 담는다',
    desc: '거대한 회오리가 지나간 자리를 통째로 삼키고, 스친 알갱이는 각자 자기 그릇으로 날아간다.',
    tip: '자동 선별 · 거대 회오리로 쓸어 담으세요'
  },
  {
    lvl: 6, id: 'prism', name: '프리즘 음파 정렬기', en: 'PRISM SONIC ALIGNER', icon: '◭',
    mode: 'sonic', radius: 205, rate: 26, flickCount: 0, swipeCount: 12, auto: true,
    color: '#ff9ddb', glow: 'rgba(255,157,219,.55)',
    tagline: '자동 선별 · 빛과 음파가 색을 가른다',
    desc: '프리즘이 색파를 뿜어 한 색을 통째로 정렬한다. 스친 알갱이는 자동 선별로 각자 자기 그릇으로.',
    tip: '자동 선별 · 음파가 한 색을 통째로 정렬'
  }
];
export const EQUIPMENT_BY_LEVEL = Object.fromEntries(EQUIPMENT.map((e) => [e.lvl, e]));
export const GEAR_MAX = EQUIPMENT.length;

export function gearFor(level) {
  const l = Math.max(1, Math.min(GEAR_MAX, Math.round(level || 1)));
  return EQUIPMENT_BY_LEVEL[l] || EQUIPMENT[0];
}

// ──────────────────────────────────────────────────────────── 소용돌이 코어
export const VORTEX = {
  baseRadius: 104,
  coreRatio: 0.30,
  orbitRatio: 0.46,
  suction: 2050,
  spin: 4.2,
  drag: 2.6,
  orbitSpeed: 5.4,
  baseRate: 11,
  radiusGrow: 0.3,
  radiusSpeedRef: 900,
  idleRadius: 0.86,
  launchMin: 0.06,
  orbitCap: 90
};

// ───────────────────────────────────────────────────── 방향 스치기(스와이프)
// 커서를 minSpeed 이상으로 움직여 콩알을 스치면, 커서의 이동 벡터(vx,vy)에
// 가장 가까운 방향의 그릇으로 콩알이 날아간다. 그릇 색이 콩알 색과 다르면 튕겨 돌아온다.
// Lv.4(소용돌이 집게)부터는 autoSelect가 켜져 방향과 무관하게 자기 그릇으로 간다.
export const SWIPE = {
  minSpeed: 430,         // 이 속도(px/s, 1280 기준) 이상 움직여야 '스치기'로 인정
  showSpeed: 130,        // 이 이상이면 방향 조준 표시가 뜬다
  minTravel: 16,         // 스치기 사이 최소 이동 거리(px)
  cooldownMul: 1.85,     // 초당 스치기 횟수 = 장비 rate × 이 배율
  cooldownMin: 0.055,
  cooldownMax: 0.18,
  maxOffAxis: 65,        // 아래로 향하는 스치기만 인정(수직에서 ±65° 이내)
  ambiguousPx: 26,       // 두 그릇 사이에서 이만큼 애매하면 콩알 색 그릇으로
  fanDeg: 55,            // 좌우 그릇을 가르는 관대한 판정 폭(보고서/툴팁용)
  autoLevel: 4,          // 이 장비 레벨부터 자동 선별
  beanCool: 0.3,         // 튕겨 돌아온 콩알이 다시 스치이지 않을 때까지(초)
  bounce: { dur: 0.2, up: 330, side: 190 },
  maxPerSwipe: 24
};

// ───────────────────────────────────────────────────────────── 손맛(튕기기)
export const FLICK = {
  cooldownPad: 0.985,    // 초당 액션 수 → 쿨다운 환산 여유
  holdRateMul: 1.0,      // 드래그 중 연사 배율
  swipeLife: 0.22,       // 손맛 궤적이 남는 시간
  critMult: 1.9,         // 결정타 배율(장비 효과로 올라간다)
  arcHeight: 0.34,       // 튕길 때 포물선 높이
  stoneCrack: 1          // 젓가락으로 반동석을 때리면 갈라진다
};

// ───────────────────────────────────────────────────────────────── 콤보 배율
export const COMBO = {
  window: 2.6,
  shrink: 0.55,
  // v15.2 — 2시간 볼륨: 콤보 배율 상한을 ×2.4로 낮춰 '자동화만으로 점수가 폭주'하는 것을 막는다.
  tiers: [
    { at: 0, mult: 1.0, name: '정돈' },
    { at: 20, mult: 1.1, name: '쓱싹' },
    { at: 50, mult: 1.25, name: '술술' },
    { at: 100, mult: 1.45, name: '파파팍' },
    { at: 180, mult: 1.7, name: '폭풍' },
    { at: 300, mult: 2.0, name: '소용돌이' },
    { at: 460, mult: 2.4, name: '특이점' }
  ],
  critCombo: 2,
  goldCombo: 1
};

// ───────────────────────────────────────────────────────────────── 피버 타임
export const FEVER = {
  gain: 0.005,
  critGain: 0.014,
  goldGain: 0.008,
  maxPerRun: 2,
  drain: 0.016,
  mult: 2.0,
  radiusMul: 1.55,
  rateMul: 2.6,
  globalPull: 0.34,
  shockFree: true
};

// ──────────────────────────────────────────────────────── 그릇 잭팟(분출)
export const BOWL = {
  baseGoal: 84,
  goalPerWave: 10,
  goalPerLevel: 26,
  maxGoal: 400,
  jackpotMult: 0.12,
  jackpotMax: 1.6,
  chainRadius: 1400,
  chainCap: 12,
  burst: 30,
  timeAdd: 0
};

// ────────────────────────────────────────────────────── 대왕 결정체(보스)
export const BOSS = {
  everyWaves: 4,
  maxPerRun: 2,
  hpBase: 90,
  hpPerWave: 38,
  shockDamage: 10,
  jackpotDamage: 10,
  life: 16,
  radius: 54,
  shards: 14,
  golds: 6,
  timeAdd: 4,
  bonus: 900,
  absorbRate: 5
};

// ───────────────────────────────────────────────────────────── 기믹 콩알
// chance는 기본 0 — 별자리 '기믹 콩알' 가지에서 해금해야 등장한다.
export const GIMMICKS = {
  hourglass: { time: 1.2, timeMax: 2.5, valueMul: 1.4, color: '#b48bff' },
  magnet: { radius: 130, radiusMax: 200, cap: 12, valueMul: 1.2, color: '#8fe3ff' },
  bomb: { radius: 120, radiusMax: 170, cap: 16, bossDamage: 8, valueMul: 1.3, color: '#ff8a5c' },
  split: { count: 2, countMax: 4, jackpotFill: 0.18, valueMul: 1.1, color: '#ffd75e' },
  gold: { valueMul: 3, color: '#ffd45e' },
  stone: { yield: 2, yieldMax: 4, radius: 11, valueMul: 0.8, color: '#9aa6b4' }
};

// ──────────────────────────────────────────────────────── 런 증강 카드
export const AUGMENTS = [
  { id: 'greed', name: '탐욕의 손', icon: '✦', tone: '#ffd45e', desc: '모든 알갱이 가치 +45%', effects: { valueMul: 0.45 } },
  { id: 'wide', name: '넓은 손아귀', icon: '◎', tone: '#8fe3ff', desc: '장비 반경 +35%', effects: { gearRadiusMul: 0.35 } },
  { id: 'rapid', name: '연사 폭주', icon: '⇉', tone: '#ff9d5c', desc: '초당 액션 +6회', effects: { rateAdd: 6 } },
  { id: 'jackpot', name: '잭팟 세공', icon: '◈', tone: '#c6a6ff', desc: '그릇 목표 −30% · 잭팟이 더 자주', effects: { bowlGoalMul: 0.7 } },
  { id: 'shock', name: '충격 전하', icon: 'ϟ', tone: '#ffe27a', desc: '충격파 쿨다운 −45% · 반경 +20%', effects: { shockCdMul: 0.55, shockRadiusMul: 1.2 } },
  { id: 'breaker', name: '결정 파괴자', icon: '⬢', tone: '#7cd4ea', desc: '대왕 결정체 HP −35%', effects: { bossHpMul: 0.65 } },
  { id: 'gold', name: '금가루 폭풍', icon: '✧', tone: '#ffd75e', desc: '황금 콩 +8% · 황금 가치 ×10', effects: { goldChance: 0.08, goldMult: 10 } },
  { id: 'clock', name: '시간 도둑', icon: '⌛', tone: '#b48bff', desc: '런 제한 시간 +7초 · 가치 −10%', effects: { timeAdd: 7, valueMul: -0.1 } },
  { id: 'spirit', name: '정령 계약', icon: '❋', tone: '#6fd6a4', desc: '자율 정령 +1기', effects: { spirits: 1 } },
  { id: 'combo', name: '콤보 연금', icon: '∞', tone: '#ffb85c', desc: '콤보 유지 시간 +60%', effects: { comboWindowMul: 0.6 } },
  { id: 'flick', name: '손맛 폭주', icon: '〃', tone: '#e8c48a', desc: '한 번 스치는 알 +2 · 결정타 +6%', effects: { flickCount: 2, gearCrit: 0.06 } },
  { id: 'supply', name: '공급 과부하', icon: '⇊', tone: '#8fe3ff', desc: '콩알 공급 +45%', effects: { supplyRateMul: 0.45 } },
  { id: 'gimmick', name: '기믹 수확', icon: '✹', tone: '#ff9ddb', desc: '기믹 콩알 등장 +60% · 효과 +20%', effects: { gimmickMul: 0.6 } }
];
export const AUGMENT_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));

export function applyAugment(fx, id) {
  const a = AUGMENT_BY_ID[id];
  if (!a || !fx) return fx;
  const e = a.effects || {};
  if (e.valueMul) fx.valueMul *= 1 + e.valueMul;
  if (e.radiusMul) fx.radiusMul *= 1 + e.radiusMul;
  if (e.gearRadiusMul) fx.gearRadiusMul *= 1 + e.gearRadiusMul;
  if (e.rateAdd) fx.gearRateAdd += e.rateAdd;
  if (e.timeAdd) fx.time += e.timeAdd;
  if (e.bowlGoalMul) fx.bowlGoalMul *= e.bowlGoalMul;
  if (e.shockCdMul) fx.shockCd *= e.shockCdMul;
  if (e.shockRadiusMul) fx.shockRadius *= e.shockRadiusMul;
  if (e.bossHpMul) fx.bossHpMul *= e.bossHpMul;
  if (e.goldChance) fx.goldChance += e.goldChance;
  if (e.goldMult) fx.goldMult = Math.max(fx.goldMult, e.goldMult);
  if (e.spirits) fx.spirits += e.spirits;
  if (e.comboWindowMul) fx.comboWindow *= 1 + e.comboWindowMul;
  if (e.flickCount) fx.flickCount += e.flickCount;
  if (e.gearCrit) fx.gearCrit += e.gearCrit;
  if (e.supplyRateMul) fx.supplyRate *= 1 + e.supplyRateMul;
  if (e.gimmickMul) {
    fx.gimmickMul *= 1 + e.gimmickMul;
    fx.hourglassChance *= 1 + e.gimmickMul;
    fx.magnetChance *= 1 + e.gimmickMul;
    fx.bombChance *= 1 + e.gimmickMul;
    fx.splitChance *= 1 + e.gimmickMul;
    fx.stoneChance *= 1 + e.gimmickMul;
  }
  fx.augment = a;
  return fx;
}

// ───────────────────────────────────────────────────────────── 충격파(클릭)
export const SHOCK = {
  radius: 190,
  duration: 0.42,
  cooldown: 4.2,
  collectPush: 1.0,
  giantDamage: 999,
  push: 620,
  ringWidth: 26
};

// ───────────────────────────────────────────────────────────────── 연쇄 스파크
export const SPARK = {
  radius: 190,
  duration: 0.19,
  chainDelay: 0.055,
  burst: 1.0
};

// ───────────────────────────────────────────────────────────────── 잔상 회오리
export const ECHO = {
  strength: 0.5,
  radiusRatio: 0.58,
  interval: 0.5,
  minSpeed: 220,
  max: 6
};

// ───────────────────────────────────────────────────────────────── 자율 정령
export const SPIRIT = {
  radius: 44,
  strength: 1500,
  rate: 2.6,
  speed: 178,
  turn: 2.4,
  wander: 1.2,
  catch: 0.36,
  bob: 0.9
};

// ───────────────────────────────────────────────────────────────── 중력 비콘
export const BEACON = {
  radius: 232,
  duration: 1.15,
  pull: 2600,
  burst: 26,
  firstDelay: 5
};

// ───────────────────────────────────────────────────────────── 특수 오브젝트
export const SPECIAL = {
  goldChance: 0.035,
  goldMult: 3,
  giantChance: 0.02,
  giantRadius: 24,
  giantCharge: 1.5,
  giantFragments: 6,
  resonanceChance: 0.012,
  resonanceTime: 6,
  resonanceMult: 2,
  shardValueMul: 0.55,
  shardRadius: 4.4,
  crystalSpawn: 26
};

// ────────────────────────────────────────────────────────────────── 색/알갱이
export const COLORS = [
  {
    id: 'amber', name: '렌틸콩', en: 'LENTIL', value: 10, radius: 7.8,
    fill: '#e9a447', dark: '#b96f22', light: '#ffd79a', glow: 'rgba(233,164,71,.55)', shape: 'lentil'
  },
  {
    id: 'ivory', name: '백미', en: 'RICE', value: 12, radius: 8.4,
    fill: '#f6efdf', dark: '#c9bda2', light: '#fffdf6', glow: 'rgba(246,239,223,.6)', shape: 'rice'
  },
  {
    id: 'jade', name: '청보리', en: 'BARLEY', value: 15, radius: 8.2,
    fill: '#79c08c', dark: '#3f8256', light: '#c6f0cd', glow: 'rgba(121,192,140,.55)', shape: 'barley'
  },
  {
    id: 'amethyst', name: '보라밀', en: 'VIOLET WHEAT', value: 18, radius: 8.6,
    fill: '#a98be6', dark: '#6a4cb0', light: '#e2d4ff', glow: 'rgba(169,139,230,.6)', shape: 'wheat'
  },
  {
    id: 'cosmic', name: '별가루', en: 'STARDUST', value: 22, radius: 8.8,
    fill: '#7cd4ea', dark: '#2f8ba6', light: '#d6f8ff', glow: 'rgba(124,212,234,.65)', shape: 'star'
  }
];
export const COLOR_BY_ID = Object.fromEntries(COLORS.map((c) => [c.id, c]));

// ───────────────────────────────────────────────────────────────────── 스테이지
export const STAGES = [
  {
    id: 'wood', idx: 1, name: '원목 작업대', en: 'WOODEN BENCH',
    tagline: '처음 쏟아진 렌틸콩과 쌀알',
    drop: 200, valueMul: 1.0, timeAdd: 0, par: 14300, mix: [0.58, 0.42],
    palette: {
      table: '#b98b58', table2: '#a67a49', grain1: '#c79a67', grain2: '#8f6539',
      rim: '#e7cfa8', ink: '#4b3220', glow: 'rgba(255,205,130,.5)', sky: '#f7ecd9'
    },
    special: { gold: 0.025, giant: 0, resonance: 0 }
  },
  {
    id: 'jewel', idx: 2, name: '보석 공방', en: 'JEWEL ATELIER',
    tagline: '청보리가 섞이고 원석이 굴러다닌다',
    drop: 260, valueMul: 1.3, timeAdd: 0, par: 52000, mix: [0.42, 0.3, 0.28],
    palette: {
      table: '#4d6a74', table2: '#3d5860', grain1: '#5f7f89', grain2: '#2f464e',
      rim: '#bfe6ee', ink: '#10262c', glow: 'rgba(140,235,255,.5)', sky: '#dfeef2'
    },
    special: { gold: 0.028, giant: 0.012, resonance: 0 }
  },
  {
    id: 'alchemy', idx: 3, name: '연금술 선반', en: 'ALCHEMY SHELF',
    tagline: '보라밀이 피어오르는 마법의 선반',
    drop: 320, valueMul: 1.65, timeAdd: 0, par: 447000, mix: [0.3, 0.26, 0.24, 0.2],
    palette: {
      table: '#5b4a78', table2: '#463862', grain1: '#6f5c8e', grain2: '#382b52',
      rim: '#d9c6ff', ink: '#1d1430', glow: 'rgba(196,150,255,.55)', sky: '#ece4fa'
    },
    special: { gold: 0.03, giant: 0.016, resonance: 0.006 }
  },
  {
    id: 'nebula', idx: 4, name: '수정 성운', en: 'CRYSTAL NEBULA',
    tagline: '별가루가 흐르는 결정 성운',
    drop: 380, valueMul: 2.05, timeAdd: 0, par: 1830000, mix: [0.22, 0.2, 0.2, 0.2, 0.18],
    palette: {
      table: '#243357', table2: '#1a2744', grain1: '#33467a', grain2: '#131d35',
      rim: '#9fd7ff', ink: '#e8f3ff', glow: 'rgba(130,200,255,.6)', sky: '#dce9fb'
    },
    special: { gold: 0.032, giant: 0.02, resonance: 0.009 }
  },
  {
    id: 'galaxy', idx: 5, name: '은하수 대혼돈', en: 'GALACTIC CHAOS',
    tagline: '다섯 빛이 뒤섞인 은하수의 대혼돈',
    drop: 440, valueMul: 2.5, timeAdd: 0, par: 5580000, mix: [0.18, 0.18, 0.2, 0.22, 0.22],
    palette: {
      table: '#0f1330', table2: '#080b1e', grain1: '#1c2450', grain2: '#05070f',
      rim: '#8ee6ff', ink: '#f2f8ff', glow: 'rgba(160,220,255,.7)', sky: '#cfe6ff'
    },
    special: { gold: 0.034, giant: 0.024, resonance: 0.012 }
  }
];
export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const STAGE_BY_INDEX = Object.fromEntries(STAGES.map((s) => [s.idx, s]));

// ─────────────────────────────────────────────────────────────────── 등급
export const GRADE_RANKS = [
  { rank: 'C', at: 0.0, label: '정돈', color: '#9aa6b4' },
  { rank: 'B', at: 0.3, label: '쓱싹', color: '#6bb38a' },
  { rank: 'A', at: 0.55, label: '파파팍', color: '#e0a73f' },
  { rank: 'S', at: 0.8, label: '소용돌이', color: '#ff7a5c' },
  { rank: 'SS', at: 1.2, label: '특이점', color: '#b07cff' }
];

// ─────────────────────────────────────────────────────────────── 별자리(노드)
export const BRANCHES = {
  gear: { name: '장비', label: '장비 진화', color: '#ffd75e', icon: '〃' },
  supply: { name: '공급', label: '공급 · 시간', color: '#8fe3ff', icon: '⇊' },
  gimmick: { name: '기믹', label: '기믹 콩알', color: '#ff9ddb', icon: '✹' },
  magic: { name: '마법', label: '마법 · 잭팟', color: '#b48bff', icon: '✧' }
};

// 노드 배치 — 4개 레인, 2줄. (col, row)을 픽셀 보드 좌표로 바꾼다.
const LANE_Y = {
  gear: [0.14],
  supply: [0.40],
  gimmick: [0.65],
  magic: [0.90]
};
const colX = (c, n) => {
  if (n <= 1) return 0.5;
  return 0.085 + c * (0.865 / (n - 1));
};

function lane(list, branch) {
  const rows = LANE_Y[branch];
  // 레인 안의 노드를 왼쪽→오른쪽으로 고르게 편다. 라벨은 위/아래 번갈아.
  list.forEach((n, i) => {
    n.branch = branch;
    n.x = colX(i, list.length);
    n.y = rows[0];
    n.row = i % 2;
    delete n.c; delete n.r; delete n.cols;
  });
  return list;
}

const GEAR_NODES = lane([
  { id: 'gear_tweezers', name: '정밀 핀셋', tier: 1, cost: 890, req: ['core_seed'], icon: '✂', c: 0, r: 0, cols: 10, effects: { gearLevel: 2 },
    desc: '나무 젓가락을 정밀 핀셋으로 바꾼다. 사거리 +28%, 한 번에 4알, 연사가 빨라진다.', flavor: 'equipment evolves' },
  { id: 'gear_grip', name: '손아귀 강화', tier: 2, cost: 4000, req: ['gear_tweezers'], icon: '⌇', c: 1, r: 0, cols: 10, effects: { gearRadiusMul: 0.14, flickPower: 0.15 },
    desc: '장비 반경 +14%, 스치는 힘 +15%. 손끝이 닿는 범위가 눈에 띄게 넓어진다.' },
  { id: 'gear_spatula', name: '자석 주걱', tier: 3, cost: 4600, req: ['gear_grip'], icon: '⌒', c: 2, r: 0, cols: 10, effects: { gearLevel: 3 },
    desc: '자석 주걱으로 진화. 끌어당겨 스치면 한 번에 6알. 방향은 아직 직접 맞혀야 한다.' },
  { id: 'gear_rhythm', name: '손놀림 리듬', tier: 4, cost: 8000, req: ['gear_spatula'], icon: '⇉', c: 3, r: 0, cols: 10, effects: { gearRateAdd: 3, flickCount: 1 },
    desc: '초당 스치기 +3회, 보내는 알 +1. 같은 손놀림에 더 많은 알이 날아간다.' },
  { id: 'gear_tongs', name: '소용돌이 집게', tier: 5, cost: 18000, req: ['gear_rhythm'], icon: '⋈', c: 4, r: 0, cols: 10, effects: { gearLevel: 4 },
    desc: '소용돌이 집게로 진화. 이 단계부터 자동 선별 해금 — 스치기만 하면 각자 자기 그릇으로. 집게 회오리도 그대로.' },
  { id: 'gear_precision', name: '결정타 손끝', tier: 6, cost: 47000, req: ['gear_tongs'], icon: '✸', c: 5, r: 0, cols: 10, effects: { gearCrit: 0.08, gearCritMult: 0.9 },
    desc: '결정타 확률 +8%, 결정타 배율 +0.9. 손끝이 닿는 순간 숫자가 터진다.' },
  { id: 'gear_tempo', name: '폭주 손놀림', tier: 7, cost: 93000, req: ['gear_precision'], icon: '⇶', c: 6, r: 0, cols: 10, effects: { gearRateAdd: 5, gearRadiusMul: 0.1 },
    desc: '초당 액션 +5회, 반경 +10%. 장비가 손을 앞질러 나간다.' },
  { id: 'gear_sweeper', name: '보텍스 스위퍼', tier: 8, cost: 96000, req: ['gear_tempo'], icon: '✺', c: 7, r: 0, cols: 10, effects: { gearLevel: 5 },
    desc: '보텍스 스위퍼로 진화. 자동 선별 유지 — 거대 회오리와 잔상이 테이블을 통째로 쓸어 담는다.' },
  { id: 'gear_prism', name: '프리즘 음파 정렬기', tier: 9, cost: 350000, req: ['gear_sweeper'], icon: '◭', c: 8, r: 0, cols: 10, effects: { gearLevel: 6, sonicCd: -0.6 },
    desc: '최종 진화. 자동 선별 유지 — 프리즘 음파가 한 색을 통째로 정렬한다. 음파 주기 −0.6초.' },
  { id: 'gear_sonic', name: '음파 공명', tier: 10, cost: 450000, req: ['gear_prism'], icon: '≋', c: 9, r: 0, cols: 10, effects: { sonicCd: -0.9, sonicPower: 26, gearRateAdd: 4 },
    desc: '음파 주기 −0.9초, 음파가 한 번에 26알 더 정렬한다. 테이블이 파도처럼 물든다.' }
], 'gear');

const SUPPLY_NODES = lane([
  { id: 'sup_rate1', name: '공급 슈트 가동', tier: 1, cost: 1400, req: ['core_seed'], icon: '⇊', c: 0, r: 0, cols: 7, effects: { supplyRate: 2 },
    desc: '상단 슈트가 초당 2알을 더 토해 낸다. 테이블이 마르지 않는다.' },
  { id: 'sup_rate2', name: '대량 공급', tier: 2, cost: 4400, req: ['sup_rate1'], icon: '⇊', c: 1, r: 0, cols: 7, effects: { supplyRate: 3, supplyBurst: 2 },
    desc: '공급 +3알/초, 슈트 버스트 +2알. 빠르게 치울수록 더 쏟아진다.' },
  { id: 'sup_chute1', name: '두 번째 슈트', tier: 3, cost: 160000, req: ['sup_rate2'], icon: '⌄', c: 2, r: 0, cols: 7, effects: { supplyChutes: 1, supplyRate: 4 },
    desc: '상단에 슈트가 하나 더 생긴다. 두 방향에서 콩알이 쏟아진다.' },
  { id: 'sup_time1', name: '시간 연장 I', tier: 2, cost: 2200, req: ['sup_rate1'], icon: '⌛', c: 3, r: 0, cols: 7, effects: { timeAdd: 4 },
    desc: '런 제한 시간 +4초. 29초 런이 시작된다.' },
  { id: 'stage2', name: '보석 공방 개방', tier: 2, cost: 2600, req: ['sup_rate1'], icon: '♦', c: 4, r: 0, cols: 7, effects: { stageMax: 2 },
    desc: '청보리와 원석이 굴러다니는 두 번째 테이블을 연다.' },
  { id: 'stage3', name: '연금술 선반 개방', tier: 4, cost: 6500, req: ['stage2'], icon: '⚗', c: 5, r: 0, cols: 7, effects: { stageMax: 3 },
    desc: '보라밀과 공명 크리스탈의 세 번째 테이블을 연다.' },
  { id: 'sup_rate3', name: '공급 가속', tier: 6, cost: 180000, req: ['sup_chute1'], icon: '⇊', c: 6, r: 0, cols: 7, effects: { supplyRate: 5, supplyBurst: 3 },
    desc: '공급 +5알/초, 버스트 +3알. 손이 바빠질수록 테이블이 끓는다.' },

  { id: 'stage4', name: '수정 성운 개방', tier: 7, cost: 99000, req: ['stage3'], icon: '❄', c: 0, r: 1, cols: 7, effects: { stageMax: 4 },
    desc: '별가루가 흐르는 네 번째 테이블을 연다.' },
  { id: 'sup_burst1', name: '슈트 과부하', tier: 5, cost: 36000, req: ['sup_rate2'], icon: '⇊', c: 1, r: 1, cols: 7, effects: { supplyBurst: 2, supplyRate: 2 },
    desc: '슈트 버스트 +2알, 공급 +2알/초. 한 번에 우르르 쏟아진다.' },
  { id: 'sup_time2', name: '시간 연장 II', tier: 6, cost: 39000, req: ['sup_time1'], icon: '⧗', c: 2, r: 1, cols: 7, effects: { timeAdd: 5 },
    desc: '런 제한 시간 +5초. 34초 런.' },
  { id: 'stage5', name: '은하수 대혼돈 개방', tier: 9, cost: 360000, req: ['stage4'], icon: '🌌', c: 3, r: 1, cols: 7, effects: { stageMax: 5 },
    desc: '다섯 빛이 뒤섞인 마지막 테이블. 물량과 가치가 폭발한다.' },
  { id: 'sup_chute2', name: '세 번째 슈트', tier: 8, cost: 460000, req: ['sup_rate3'], icon: '⌄', c: 4, r: 1, cols: 7, effects: { supplyChutes: 1, supplyRate: 4 },
    desc: '세 번째 슈트가 열린다. 세 방향에서 콩알이 쏟아져 테이블이 비지 않는다.' },
  { id: 'sup_time3', name: '시간 연장 III', tier: 9, cost: 510000, req: ['sup_time2'], icon: '⌛', c: 5, r: 1, cols: 7, effects: { timeAdd: 6 },
    desc: '런 제한 시간 +6초. 40초 런.' },
  { id: 'sup_belt', name: '무한 벨트', tier: 10, cost: 570000, req: ['sup_chute2'], icon: '∞', c: 6, r: 1, cols: 7, effects: { supplyRate: 4, supplyBurst: 4, supplyFloor: 0.3 },
    desc: '공급 +4알/초, 버스트 +4알, 테이블 최소량 +30%. 슈트가 멈추지 않는다.' }
], 'supply');

const GIMMICK_NODES = lane([
  { id: 'gim_hourglass1', name: '시간 모래시계 콩', tier: 1, cost: 1500, req: ['core_seed'], icon: '⌛', c: 0, r: 0, cols: 7, effects: { hourglass: 0.008, hourglassTime: 1.2 },
    desc: '분류하면 남은 시간 +1.2초. 기믹 콩알이 테이블에 섞여 나오기 시작한다.' },
  { id: 'gim_hourglass2', name: '모래시계 강화', tier: 3, cost: 34000, req: ['gim_hourglass1'], icon: '⏳', c: 1, r: 0, cols: 7, effects: { hourglass: 0.005, hourglassTime: 1.3 },
    desc: '모래시계 출현 +0.5%, 연장 +1.3초. 시간이 남아 도는 런이 된다.' },
  { id: 'gim_split1', name: '분열 콩', tier: 4, cost: 43000, req: ['gim_hourglass2'], icon: '❉', c: 2, r: 0, cols: 7, effects: { split: 0.005, splitCount: 2 },
    desc: '그릇에 들어가면 작은 콩 2알로 쪼개져 줄줄이 잭팟 게이지를 채운다.' },
  { id: 'gim_split2', name: '분열 증식', tier: 6, cost: 130000, req: ['gim_split1'], icon: '✺', c: 3, r: 0, cols: 7, effects: { split: 0.004, splitCount: 2, jackpotFill: 0.12 },
    desc: '분열 4알, 잭팟 게이지 +12%. 한 알이 그릇을 넘치게 만든다.' },
  { id: 'gim_gold1', name: '황금 콩', tier: 1, cost: 4200, req: ['core_seed'], icon: '✦', c: 4, r: 0, cols: 7, effects: { gold: 0.008 },
    desc: '황금 콩이 섞여 나온다. 가치는 3배, 콤보도 더 쌓인다.' },
  { id: 'gim_gold2', name: '황금비', tier: 3, cost: 5500, req: ['gim_gold1'], icon: '✧', c: 5, r: 0, cols: 7, effects: { gold: 0.006, goldMult: 2 },
    desc: '황금 출현 +0.6%, 가치 ×5. 테이블에 금빛이 흐른다.' },
  { id: 'gim_resonance', name: '기믹 공명', tier: 8, cost: 710000, req: ['gim_split2'], icon: '❖', c: 6, r: 0, cols: 7, effects: { gimmickMul: 0.5, hourglassTime: 0.4, splitCount: 1 },
    desc: '모든 기믹 콩알 출현 +50%, 모래시계 +0.4초, 분열 +1알. 기믹이 런을 지배한다.' },

  { id: 'gim_magnet1', name: '자석 동색 콩', tier: 2, cost: 4300, req: ['core_seed'], icon: '⊹', c: 0, r: 1, cols: 7, effects: { magnet: 0.005, magnetRadius: 150 },
    desc: '분류되면 주변 같은 색 콩을 한꺼번에 빨아들여 줄줄이 그릇으로 보낸다.' },
  { id: 'gim_magnet2', name: '자석 공명', tier: 4, cost: 44000, req: ['gim_magnet1'], icon: '⊗', c: 1, r: 1, cols: 7, effects: { magnet: 0.004, magnetRadius: 70 },
    desc: '자석 반경 +70, 출현 +0.4%. 화면 절반이 같은 색으로 빨려 든다.' },
  { id: 'gim_bomb1', name: '연쇄 폭탄 콩', tier: 3, cost: 4500, req: ['gim_magnet1'], icon: '✹', c: 2, r: 1, cols: 7, effects: { bomb: 0.004, bombRadius: 130 },
    desc: '터지면서 주변 콩을 색깔별 그릇으로 튕겨 보내고 원석을 부순다.' },
  { id: 'gim_bomb2', name: '폭탄 증폭', tier: 5, cost: 130000, req: ['gim_bomb1'], icon: '☄', c: 3, r: 1, cols: 7, effects: { bomb: 0.003, bombRadius: 40, bombBoss: 1 },
    desc: '폭발 반경 +40, 출현 +0.3%, 대왕 결정체 피해 +8. 폭탄이 판을 뒤집는다.' },
  { id: 'gim_stone1', name: '반동석', tier: 4, cost: 130000, req: ['gim_bomb1'], icon: '⬢', c: 4, r: 1, cols: 7, effects: { stone: 0.003 },
    desc: '그릇에 안 들어가는 돌멩이가 섞여 나온다. 때리거나 폭발에 휘말리면 황금으로 갈라진다.' },
  { id: 'gim_stone2', name: '반동석 역이용', tier: 6, cost: 130000, req: ['gim_stone1'], icon: '⬣', c: 5, r: 1, cols: 7, effects: { stone: 0.002, stoneYield: 2 },
    desc: '반동석 출현 +0.2%, 갈라질 때 황금 콩 +2알. 훼방꾼이 보물이 된다.' },
  { id: 'gim_core', name: '기믹 코어', tier: 9, cost: 660000, req: ['gim_stone2'], icon: '🎲', c: 6, r: 1, cols: 7, effects: { gimmickMul: 0.3, magnetRadius: 60, bombRadius: 40, stoneYield: 1 },
    desc: '모든 기믹 +30%, 자석·폭탄 반경 +, 반동석 황금 +1. 콩알 하나하나가 사건이 된다.' }
], 'gimmick');

const MAGIC_NODES = lane([
  { id: 'shock1', name: '충격파', tier: 1, cost: 4100, req: ['core_seed'], icon: '◎', c: 0, r: 0, cols: 8, effects: { shockUnlock: true, shockRadius: 0.3, shockCd: -1.0 },
    desc: '클릭·Space로 충격파를 쏜다. 반경 안 알갱이를 쓸어 보내고 원석을 부순다.' },
  { id: 'shock2', name: '충격파 증폭', tier: 3, cost: 46000, req: ['shock1'], icon: '◉', c: 1, r: 0, cols: 8, effects: { shockRadius: 0.5, shockCd: -1.6 },
    desc: '충격파 반경 +50%, 쿨다운 −1.6초. 파편이 사방으로 튄다.' },
  { id: 'echo1', name: '잔상 회오리', tier: 2, cost: 4900, req: ['shock1'], icon: '⌁', c: 2, r: 0, cols: 8, effects: { echo: 1 },
    desc: '지나간 자리에 2초간 미니 회오리가 남아 잔챙이를 빨아들인다.' },
  { id: 'echo2', name: '잔상 강화', tier: 4, cost: 45000, req: ['echo1'], icon: '⌇', c: 3, r: 0, cols: 8, effects: { echo: 2, echoDur: 1, echoStrength: 0.3 },
    desc: '잔상이 3초로 늘고 2개까지 겹친다. 쓸고 간 길이 스스로 분류한다.' },
  { id: 'spark1', name: '연쇄 스파크', tier: 5, cost: 49000, req: ['echo2'], icon: 'ϟ', c: 4, r: 0, cols: 8, effects: { spark: 0.18, sparkChain: 3 },
    desc: '착지할 때 18% 확률로 같은 색 근처 알갱이에 스파크가 튄다.' },
  { id: 'spark2', name: '스파크 증폭', tier: 6, cost: 50000, req: ['spark1'], icon: 'ϟ', c: 5, r: 0, cols: 8, effects: { spark: 0.12, sparkChain: 4, sparkDepth: 1 },
    desc: '발동 30%, 연쇄 4알까지. 스파크가 스파크를 부른다.' },
  { id: 'fever1', name: '피버 오버드라이브', tier: 7, cost: 52000, req: ['spark2'], icon: '♨', c: 6, r: 0, cols: 8, effects: { fever: 1 },
    desc: '콤보 게이지가 차면 피버: 시간 정지 + 전 범위 흡입 + ×3 배율.' },
  { id: 'fever2', name: '피버 연장', tier: 8, cost: 70000, req: ['fever1'], icon: '☄', c: 7, r: 0, cols: 8, effects: { feverDur: 2.6, feverMult: 1 },
    desc: '피버 3.4→6초, 배율 ×2→×3. 시간이 멈춘 채 테이블이 쓸린다.' },

  { id: 'jackpot1', name: '그릇 세공', tier: 2, cost: 5000, req: ['core_seed'], icon: '◈', c: 0, r: 1, cols: 8, effects: { bowlGoalMul: 0.88 },
    desc: '그릇 목표 −12%. 잭팟이 더 자주 터진다.' },
  { id: 'jackpot2', name: '잭팟 공명', tier: 6, cost: 220000, req: ['jackpot1'], icon: '✹', c: 1, r: 1, cols: 8, effects: { jackpotMax: 1, jackpotChain: 10, jackpotMult: 0.1 },
    desc: '잭팟 배율 상한 +1, 연쇄 +10알. 그릇이 넘칠 때마다 판이 뒤집힌다.' },
  { id: 'spirit1', name: '자율 정령', tier: 1, cost: 5200, req: ['core_seed'], icon: '❋', c: 2, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '테이블을 떠도는 미니 회오리 정령 1기를 부른다.' },
  { id: 'spirit2', name: '정령 소환 II', tier: 3, cost: 35000, req: ['spirit1'], icon: '❊', c: 3, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '정령이 한 마리 더. 둘이서 반씩 나눠 쓸어 담는다.' },
  { id: 'spirit3', name: '정령 소환 III', tier: 5, cost: 130000, req: ['spirit2'], icon: '✽', c: 4, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '정령 3기. 테이블 곳곳이 동시에 쓸린다.' },
  { id: 'spirit4', name: '정령 소환 IV', tier: 7, cost: 550000, req: ['spirit3'], icon: '✺', c: 5, r: 1, cols: 8, effects: { spirits: 2 },
    desc: '정령 5기. 손이 닿지 않는 구석까지 알아서 정리된다.' },
  { id: 'beacon1', name: '중력 비콘', tier: 4, cost: 130000, req: ['spirit2'], icon: '⊙', c: 6, r: 1, cols: 8, effects: { beacon: 8 },
    desc: '8초마다 비콘이 솟아 주변 알갱이를 대량 흡수해 나눠 보낸다.' },
  { id: 'beacon2', name: '비콘 강화', tier: 6, cost: 340000, req: ['beacon1'], icon: '◉', c: 7, r: 1, cols: 8, effects: { beaconMul: 0.69, beaconRadius: 0.25 },
    desc: '비콘 주기 8→5.5초, 반경 +25%. 테이블이 스스로 출렁인다.' }
], 'magic');

export const NODES = [
  {
    id: 'core_seed', name: '장인의 손', branch: 'gear', tier: 0, cost: 0, req: [], icon: '◉',
    x: 0.05, y: 0.52, effects: { gearLevel: 1 },
    desc: '모든 장비 진화의 뿌리. 나무 젓가락 한 쌍과 함께 첫 런이 시작된다.',
    flavor: 'all runs start here'
  },
  ...GEAR_NODES,
  ...SUPPLY_NODES,
  ...GIMMICK_NODES,
  ...MAGIC_NODES
];

export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));

// 노드 사이 연결선(전제 조건). 자기 자신을 가리키는 중복은 걸러 낸다.
export const LINKS = NODES.flatMap((n) => (n.req || []).map((r) => ({ from: r, to: n.id })));

export function nodeById(id) { return NODE_BY_ID[id] || null; }

// ─────────────────────────────────────────────────────── 효과 집계(순수 함수)
export function baseEffects() {
  return {
    // 장비
    gearLevel: 1,
    gearRadiusMul: 1,
    gearRateAdd: 0,
    flickCount: 3,
    flickPower: 1,
    gearCrit: 0.03,
    gearCritMult: 1.9,
    sonicCd: 4.6,
    sonicPower: 24,
    // 공급
    supplyRate: SUPPLY.baseRate,
    supplyBurst: 0,
    supplyChutes: 1,
    supplyFloor: 0,
    // 기믹
    hourglassChance: 0,
    hourglassTime: GIMMICKS.hourglass.time,
    magnetChance: 0,
    magnetRadius: GIMMICKS.magnet.radius,
    magnetCap: GIMMICKS.magnet.cap,
    bombChance: 0,
    bombRadius: GIMMICKS.bomb.radius,
    bombBoss: 0,
    splitChance: 0,
    splitCount: GIMMICKS.split.count,
    jackpotFill: GIMMICKS.split.jackpotFill * 0.6,
    stoneChance: 0,
    stoneYield: GIMMICKS.stone.yield,
    gimmickMul: 1,
    // 기존 코어/마법
    radiusMul: 1,
    spinMul: 1,
    suctionMul: 1,
    rate: VORTEX.baseRate,
    time: RUN.baseTime,
    valueMul: 1,
    comboWindow: COMBO.window,
    comboCap: 5,
    critChance: 0.03,
    critMult: 2.2,
    bowlGoalMul: 1,
    bossHpMul: 1,
    echoCount: 0,
    echoDur: 0,
    echoStrength: 0,
    magnet: 0,
    shockUnlock: false,
    shockRadius: SHOCK.radius,
    shockCd: SHOCK.cooldown,
    sparkChance: 0,
    sparkChain: 0,
    sparkDepth: 0,
    feverUnlock: false,
    feverDur: 3.4,
    feverMult: FEVER.mult,
    spirits: 0,
    spiritSpeed: 1,
    spiritRate: 0,
    beaconInterval: 0,
    beaconRadius: 1,
    goldChance: 0,
    goldMult: SPECIAL.goldMult,
    giantChance: 0,
    giantFragments: SPECIAL.giantFragments,
    resonance: false,
    stageMax: 1,
    jackpotMax: BOWL.jackpotMax,
    jackpotChain: 0,
    jackpotMultAdd: 0
  };
}

// 보유 노드 id 배열(또는 Set)을 받아 실제 플레이 수치를 돌려준다.
export function computeEffects(owned) {
  const set = owned instanceof Set ? owned : new Set(owned || []);
  const fx = baseEffects();
  const active = new Set();
  let changed = true;
  for (const id of set) { if (id === 'core_seed') active.add(id); }
  while (changed) {
    changed = false;
    for (const id of set) {
      if (active.has(id)) continue;
      const n = NODE_BY_ID[id];
      if (!n) continue;
      if ((n.req || []).every((r) => active.has(r))) { active.add(id); changed = true; }
    }
  }
  for (const id of active) {
    const n = NODE_BY_ID[id];
    if (!n || !n.effects) continue;
    const e = n.effects;
    // 장비
    if (e.gearLevel) fx.gearLevel = Math.max(fx.gearLevel, e.gearLevel);
    if (e.gearRadiusMul) fx.gearRadiusMul *= 1 + e.gearRadiusMul;
    if (e.gearRateAdd) fx.gearRateAdd += e.gearRateAdd;
    if (e.flickCount) fx.flickCount += e.flickCount;
    if (e.flickPower) fx.flickPower *= 1 + e.flickPower;
    if (e.gearCrit) fx.gearCrit += e.gearCrit;
    if (e.gearCritMult) fx.gearCritMult += e.gearCritMult;
    if (e.sonicCd) fx.sonicCd = Math.max(1.4, fx.sonicCd + e.sonicCd);
    if (e.sonicPower) fx.sonicPower += e.sonicPower;
    // 공급
    if (e.supplyRate) fx.supplyRate += e.supplyRate;
    if (e.supplyBurst) fx.supplyBurst += e.supplyBurst;
    if (e.supplyChutes) fx.supplyChutes += e.supplyChutes;
    if (e.supplyFloor) fx.supplyFloor += e.supplyFloor;
    // 기믹
    if (e.hourglass) fx.hourglassChance += e.hourglass;
    if (e.hourglassTime) fx.hourglassTime += e.hourglassTime;
    if (e.magnet) fx.magnetChance += e.magnet;
    if (e.magnetRadius) fx.magnetRadius += e.magnetRadius;
    if (e.bomb) fx.bombChance += e.bomb;
    if (e.bombRadius) fx.bombRadius += e.bombRadius;
    if (e.bombBoss) fx.bombBoss += e.bombBoss;
    if (e.split) fx.splitChance += e.split;
    if (e.splitCount) fx.splitCount += e.splitCount;
    if (e.jackpotFill) fx.jackpotFill += e.jackpotFill;
    if (e.stone) fx.stoneChance += e.stone;
    if (e.stoneYield) fx.stoneYield += e.stoneYield;
    if (e.gimmickMul) fx.gimmickMul *= 1 + e.gimmickMul;
    // 기존 효과들
    if (e.radiusMul) fx.radiusMul *= 1 + e.radiusMul;
    if (e.spin) fx.spinMul *= 1 + e.spin;
    if (e.suctionMul) fx.suctionMul *= 1 + e.suctionMul;
    if (e.rateAdd) fx.rate += e.rateAdd;
    if (e.timeAdd) fx.time += e.timeAdd;
    if (e.valueMul) fx.valueMul *= 1 + e.valueMul;
    if (e.comboWindowMul) fx.comboWindow *= 1 + e.comboWindowMul;
    if (e.comboCap != null) fx.comboCap = Math.max(fx.comboCap, e.comboCap);
    if (e.crit) fx.critChance += e.crit;
    if (e.critMult) fx.critMult = Math.max(fx.critMult, e.critMult);
    if (e.echo) {
      fx.echoCount += e.echo;
      fx.echoDur = Math.max(fx.echoDur, 2);
      fx.echoStrength = Math.min(1, fx.echoStrength + 0.5);
    }
    if (e.echoDur) fx.echoDur = Math.max(fx.echoDur, 2 + e.echoDur);
    if (e.echoStrength) fx.echoStrength = Math.min(1, fx.echoStrength + e.echoStrength);
    if (e.magnet2) fx.magnet = Math.max(fx.magnet, e.magnet2);
    if (e.shockUnlock) fx.shockUnlock = true;
    if (e.shockRadius) fx.shockRadius *= 1 + e.shockRadius;
    if (e.shockCd) fx.shockCd = Math.max(1.2, fx.shockCd + e.shockCd);
    if (e.spark) fx.sparkChance += e.spark;
    if (e.sparkChain) fx.sparkChain = Math.max(fx.sparkChain, e.sparkChain);
    if (e.sparkDepth) fx.sparkDepth = Math.max(fx.sparkDepth, e.sparkDepth);
    if (e.fever) fx.feverUnlock = true;
    if (e.feverDur) fx.feverDur += e.feverDur;
    if (e.feverMult) fx.feverMult = Math.max(fx.feverMult, FEVER.mult + e.feverMult);
    if (e.spirits) fx.spirits += e.spirits;
    if (e.spiritSpd) fx.spiritSpeed *= 1 + e.spiritSpd;
    if (e.spiritRate) fx.spiritRate += e.spiritRate;
    if (e.beacon) fx.beaconInterval = e.beacon;
    if (e.beaconMul) fx.beaconInterval *= e.beaconMul;
    if (e.beaconRadius) fx.beaconRadius *= 1 + e.beaconRadius;
    if (e.gold) fx.goldChance += e.gold;
    if (e.goldMult) fx.goldMult = Math.max(fx.goldMult, 5 + e.goldMult);
    if (e.giant) fx.giantChance += e.giant;
    if (e.giantFrag) fx.giantFragments += e.giantFrag;
    if (e.resonance) fx.resonance = true;
    if (e.stageMax) fx.stageMax = Math.max(fx.stageMax, e.stageMax);
    if (e.bowlGoalMul) fx.bowlGoalMul *= e.bowlGoalMul;
    if (e.jackpotMax) fx.jackpotMax += e.jackpotMax;
    if (e.jackpotChain) fx.jackpotChain += e.jackpotChain;
    if (e.jackpotMult) fx.jackpotMultAdd += e.jackpotMult;
  }
  fx.activeNodes = [...active];
  return fx;
}

export function isUnlocked(node, owned) {
  const set = owned instanceof Set ? owned : new Set(owned || []);
  return (node.req || []).every((r) => set.has(r));
}

export function ownedSet(owned) { return owned instanceof Set ? owned : new Set(owned || []); }

export function canBuy(node, owned, mana) {
  const set = ownedSet(owned);
  if (!node) return { ok: false, reason: 'unknown' };
  if (set.has(node.id)) return { ok: false, reason: 'owned' };
  if (!isUnlocked(node, set)) return { ok: false, reason: 'locked' };
  if ((mana || 0) < node.cost) return { ok: false, reason: 'mana' };
  return { ok: true, reason: '' };
}

export function availableNodes(owned) {
  const set = ownedSet(owned);
  return NODES.filter((n) => !set.has(n.id) && isUnlocked(n, set));
}

export function totalTreeCost() {
  return NODES.reduce((s, n) => s + n.cost, 0);
}

// ─────────────────────────────────────────────────────────────── 등급/포맷
// v15.2 — 등급 기준점(par)은 스테이지별 상수다.
// 2시간 시뮬레이션에서 그 스테이지를 도는 동안의 '평균 런 점수 ÷ 0.62'로 잡았다
// (평균적인 런 = A, 잘 풀린 런 = S, 최고 기록 = SS). 자동화 성장률이 식으로 잡히지 않기 때문.
export function stagePar(stage) {
  const st = stage || STAGES[0];
  if (st.par) return st.par;
  const avg = st.mix.reduce((s, w, i) => s + w * COLORS[i % COLORS.length].value, 0) / (st.mix.reduce((a, b) => a + b, 0) || 1);
  const supplyBonus = 1 + SUPPLY.baseRate * 8 / 100;
  return st.drop * avg * st.valueMul * 16 * supplyBonus;
}

export function gradeFor(score, stage) {
  const par = stagePar(stage || STAGES[0]);
  const ratio = par > 0 ? score / par : 0;
  let best = GRADE_RANKS[0];
  for (const g of GRADE_RANKS) if (ratio >= g.at) best = g;
  return { ...best, ratio, par };
}

export function fmt(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-US');
}

export function fmtCompact(n) {
  const v = Math.round(Number(n) || 0);
  const a = Math.abs(v);
  if (a < 10000) return String(v);
  if (a < 1e8) {
    const m = v / 1e4;
    return (Math.abs(m) >= 100 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, '')) + '만';
  }
  const e = v / 1e8;
  return (Math.abs(e) >= 100 ? Math.round(e) : e.toFixed(1).replace(/\.0$/, '')) + '억';
}

export function fmtTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  if (m <= 0) return r.toFixed(1);
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
}

// 콤보 배율(콤보 수 → 배율/등급 이름). cap은 tiers 인덱스 상한.
export function comboTier(combo, cap) {
  const top = Math.min(cap == null ? COMBO.tiers.length - 1 : cap, COMBO.tiers.length - 1);
  let idx = 0;
  for (let i = 0; i <= top; i++) if (combo >= COMBO.tiers[i].at) idx = i;
  const tier = COMBO.tiers[idx];
  return { idx, mult: tier.mult, name: tier.name, nextAt: idx < top ? COMBO.tiers[idx + 1].at : null };
}

// 웨이브 목표(알). 같은 런 안에서 웨이브가 오를수록 늘어난다.
// v15.2 — 스테이지 물량에 비례시켜 '한 웨이브 ≈ 10~15초'가 되게 맞춘다(2시간 볼륨).
export function waveGoal(wave, stage) {
  const st = stage || STAGES[0];
  const base = st.drop * 0.55;
  return Math.round(base * (1 + Math.pow(1.28, Math.max(0, wave - 1)) * 0.55));
}

// 스테이지 드롭 구성(색 인덱스 배열) — 순수 함수, QA 가능
export function stageMix(stage, rng) {
  const r = rng || Math.random;
  const total = stage.mix.reduce((a, b) => a + b, 0) || 1;
  let x = r() * total;
  for (let i = 0; i < stage.mix.length; i++) {
    x -= stage.mix[i];
    if (x <= 0) return i;
  }
  return stage.mix.length - 1;
}

// 노드 트리 카메라 초기 위치 계산(보드 0~1을 화면에 맞추는 데 쓴다)
export function treeBounds() {
  const xs = NODES.map((n) => n.x), ys = NODES.map((n) => n.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
