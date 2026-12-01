// 쓱싹 분류대 v13 — 스위퍼 코어 리부트 설정
//
// v13에서 바뀐 것: 기존의 '한 알씩 집어 옮기기'를 버리고, 커서 자체가 자석
// 소용돌이가 되어 알갱이를 빨아들여 색깔 그릇으로 파파팍 발사하는
// 「쾌감 스위퍼 + 25초 타임어택 런 + 거대 별자리 노드 트리」 구조로 전면 교체.
//
// 이 파일은 게임의 모든 '숫자와 데이터'를 담는다. game.js(시뮬레이션),
// render.js(그리기), ui.js(화면), tree.js(노드 별자리)가 여기서만 값을 읽는다.

export const VERSION = '20261202v14.3';
export const VERSION_LABEL = 'v14 · DOPAMINE OVERDRIVE';

// ────────────────────────────────────────────────────────────────── 런 규칙
export const RUN = {
  baseTime: 25,          // 기본 제한 시간(초)
  warnTime: 5,           // '남은 5초!' 연출 시작
  waveBonus: 4,          // 웨이브 목표 달성 시 추가 시간(초)
  waveBonusMax: 3,       // 런 하나에서 받을 수 있는 웨이브 보너스 횟수
  overspillGrace: 1.2,   // 시간이 0이 된 뒤 마지막 비행 알갱이를 기다려 주는 시간
  settleHold: 0.55,      // 정산 화면이 뜨기 전 짧은 여운
  pourFloor: 0.62,       // 테이블 위 알갱이가 이 비율 밑으로 떨어지면 보충
  minTable: 36,          // 테이블에 최소한 이만큼은 항상 깔려 있게
  landingBase: 3,        // 웨이브 기본 목표(알)
  landingPerWave: 9,
  manaDivisor: 10        // 점수 → 마력 환산(정산에서 마력으로 바뀐다)
};

// ──────────────────────────────────────────────────────────── 소용돌이 코어
export const VORTEX = {
  baseRadius: 104,        // 기준 해상도(1280×720)에서의 흡입 반경(px)
  coreRatio: 0.30,       // 반경 대비 '빨려 들어가는 중심' 비율
  orbitRatio: 0.46,      // 중심에 잡힌 알갱이가 도는 궤도 반경 비율
  suction: 2050,         // 중심으로 당기는 가속(px/s²)
  spin: 4.2,             // 회전(소용돌이) 가속
  drag: 2.6,             // 알갱이 감쇠
  orbitSpeed: 5.4,       // 궤도 회전 속도(rad/s)
  baseRate: 11,          // 초당 발사 수(기본)
  radiusGrow: 0.3,      // 빠르게 휘두를 때 반경이 커지는 비율
  radiusSpeedRef: 900,   // 위 성장이 최대가 되는 커서 속도(px/s)
  idleRadius: 0.86,      // 멈춰 있을 때 반경 배율
  launchMin: 0.06,       // 발사 간격 하한(초)
  orbitCap: 90            // 궤도에 동시에 붙잡아 둘 수 있는 최대 알갱이
};

// ───────────────────────────────────────────────────────────────── 콤보 배율
export const COMBO = {
  window: 2.6,           // 마지막 착지 후 이 시간 동안 콤보 유지(초)
  shrink: 0.55,          // 콤보가 끊길 때 1로 돌아가는 시간(초)
  tiers: [
    { at: 0, mult: 1.0, name: '정돈' },
    { at: 20, mult: 1.2, name: '쓱싹' },
    { at: 45, mult: 1.6, name: '술술' },
    { at: 85, mult: 2.2, name: '파파팍' },
    { at: 150, mult: 3.2, name: '폭풍' },
    { at: 260, mult: 5.0, name: '소용돌이' },
    { at: 420, mult: 7.0, name: '특이점' }
  ],
  critCombo: 2,          // 크리티컬이 콤보를 더 쌓는 양
  goldCombo: 1
};

// ───────────────────────────────────────────────────────────────── 피버 타임
export const FEVER = {
  gain: 0.005,           // 착지 1회당 게이지
  critGain: 0.014,       // 크리티컬 보너스
  goldGain: 0.008,
  maxPerRun: 2,          // 런 하나에서 터질 수 있는 피버 횟수(시간 정지 남용 방지)
  drain: 0.016,          // 콤보가 끊겨 있을 때 게이지가 줄어드는 양(/s)
  mult: 3.0,             // 피버 중 추가 배율
  radiusMul: 1.55,
  rateMul: 2.6,
  globalPull: 0.34,      // 화면 전체 알갱이가 커서 쪽으로 흐르는 세기
  shockFree: true        // 피버 중 충격파 쿨다운 무시
};

// ──────────────────────────────────────────────────────── 그릇 잭팟(분출)
// 그릇마다 '목표량'이 있고, 채우면 그 색이 테이블에서 연쇄 분출된다.
// 잭팟이 터질 때마다 전역 배율이 올라가 런 후반이 '폭주'가 된다.
export const BOWL = {
  baseGoal: 46,
  goalPerWave: 8,
  goalPerLevel: 18,
  maxGoal: 220,
  jackpotMult: 0.25,     // 잭팟 1회당 전역 배율 +0.25
  jackpotMax: 3,         // 전역 배율 상한(콤보 배율과 곱해진다)
  chainRadius: 1400,     // 분출 시 같은 색을 끌어오는 반경(테이블 전체급)
  chainCap: 30,
  burst: 30,
  timeAdd: 0
};

// ────────────────────────────────────────────────────── 대왕 결정체(보스)
// 웨이브를 3번 넘길 때마다 강림한다. 시간 안에 부수면 파편 폭우 + 시간 보너스.
export const BOSS = {
  everyWaves: 4,
  maxPerRun: 2,
  hpBase: 26,
  hpPerWave: 14,
  shockDamage: 10,
  jackpotDamage: 10,
  life: 16,
  radius: 54,
  shards: 26,
  golds: 10,
  timeAdd: 4,
  bonus: 900,            // 부수면 즉시 보너스 점수(×웨이브×스테이지 가치)
  absorbRate: 5
};

// ──────────────────────────────────────────────────────── 런 증강 카드
// 정산 화면에서 3장 중 1장을 골라 '다음 런'에만 적용된다. 매 런이 달라진다.
export const AUGMENTS = [
  { id: 'greed', name: '탐욕의 손', icon: '✦', tone: '#ffd45e', desc: '모든 알갱이 가치 +45%', effects: { valueMul: 0.45 } },
  { id: 'wide', name: '넓은 손아귀', icon: '◎', tone: '#8fe3ff', desc: '흡입 반경 +35%', effects: { radiusMul: 0.35 } },
  { id: 'rapid', name: '연사 폭주', icon: '⇉', tone: '#ff9d5c', desc: '초당 발사 +6알', effects: { rateAdd: 6 } },
  { id: 'jackpot', name: '잭팟 세공', icon: '◈', tone: '#c6a6ff', desc: '그릇 목표 −30% · 잭팟이 더 자주', effects: { bowlGoalMul: 0.7 } },
  { id: 'shock', name: '충격 전하', icon: 'ϟ', tone: '#ffe27a', desc: '충격파 쿨다운 −45% · 반경 +20%', effects: { shockCdMul: 0.55, shockRadiusMul: 1.2 } },
  { id: 'breaker', name: '결정 파괴자', icon: '⬢', tone: '#7cd4ea', desc: '대왕 결정체 HP −35%', effects: { bossHpMul: 0.65 } },
  { id: 'gold', name: '금가루 폭풍', icon: '✧', tone: '#ffd75e', desc: '황금 알갱이 +8% · 황금 가치 ×10', effects: { goldChance: 0.08, goldMult: 10 } },
  { id: 'clock', name: '시간 도둑', icon: '⌛', tone: '#b48bff', desc: '런 제한 시간 +7초 · 가치 −10%', effects: { timeAdd: 7, valueMul: -0.1 } },
  { id: 'spirit', name: '정령 계약', icon: '❋', tone: '#6fd6a4', desc: '자율 정령 +1기', effects: { spirits: 1 } },
  { id: 'combo', name: '콤보 연금', icon: '∞', tone: '#ffb85c', desc: '콤보 유지 시간 +60%', effects: { comboWindowMul: 0.6 } }
];
export const AUGMENT_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));

export function applyAugment(fx, id) {
  const a = AUGMENT_BY_ID[id];
  if (!a || !fx) return fx;
  const e = a.effects || {};
  if (e.valueMul) fx.valueMul *= 1 + e.valueMul;
  if (e.radiusMul) fx.radiusMul *= 1 + e.radiusMul;
  if (e.rateAdd) fx.rate += e.rateAdd;
  if (e.timeAdd) fx.time += e.timeAdd;
  if (e.bowlGoalMul) fx.bowlGoalMul *= e.bowlGoalMul;
  if (e.shockCdMul) fx.shockCd *= e.shockCdMul;
  if (e.shockRadiusMul) fx.shockRadius *= e.shockRadiusMul;
  if (e.bossHpMul) fx.bossHpMul *= e.bossHpMul;
  if (e.goldChance) fx.goldChance += e.goldChance;
  if (e.goldMult) fx.goldMult = Math.max(fx.goldMult, e.goldMult);
  if (e.spirits) fx.spirits += e.spirits;
  if (e.comboWindowMul) fx.comboWindow *= 1 + e.comboWindowMul;
  fx.augment = a;
  return fx;
}

// ───────────────────────────────────────────────────────────── 충격파(클릭)
export const SHOCK = {
  radius: 190,
  duration: 0.42,
  cooldown: 4.2,
  collectPush: 1.0,      // 충격파에 휩쓸린 알갱이가 그 자리에서 발사되는 비율
  giantDamage: 999,      // 대형 원석을 한 방에 부순다
  push: 620,             // 부서진 파편이 사방으로 튀는 속도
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
  interval: 0.5,         // 이동 중 잔상을 남기는 간격(초)
  minSpeed: 220,
  max: 6
};

// ───────────────────────────────────────────────────────────────── 자율 정령
export const SPIRIT = {
  radius: 44,
  strength: 1500,
  rate: 2.6,             // 정령 1기당 초당 발사 수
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
  burst: 26,             // 비콘이 터질 때 한꺼번에 쏘는 최대 알갱이
  firstDelay: 5
};

// ───────────────────────────────────────────────────────────── 특수 오브젝트
export const SPECIAL = {
  goldChance: 0.035,
  goldMult: 5,
  giantChance: 0.02,
  giantRadius: 24,
  giantCharge: 1.5,      // 소용돌이에 이만큼 붙잡혀 있으면 스스로 깨진다(초)
  giantFragments: 10,
  resonanceChance: 0.012,
  resonanceTime: 6,
  resonanceMult: 2,
  shardValueMul: 0.55,
  shardRadius: 4.4,
  crystalSpawn: 26       // 원석류가 섞여 나오기 시작하는 최소 스테이지
};

// ────────────────────────────────────────────────────────────────── 색/알갱이
// value는 스테이지 배율과 곱해진다. shape는 render.js가 쓰는 그림 종류.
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
    id: 'jade', name: '청보리', en: 'BARLEY', value: 17, radius: 8.2,
    fill: '#79c08c', dark: '#3f8256', light: '#c6f0cd', glow: 'rgba(121,192,140,.55)', shape: 'barley'
  },
  {
    id: 'amethyst', name: '보라밀', en: 'VIOLET WHEAT', value: 24, radius: 8.6,
    fill: '#a98be6', dark: '#6a4cb0', light: '#e2d4ff', glow: 'rgba(169,139,230,.6)', shape: 'wheat'
  },
  {
    id: 'cosmic', name: '별가루', en: 'STARDUST', value: 34, radius: 8.8,
    fill: '#7cd4ea', dark: '#2f8ba6', light: '#d6f8ff', glow: 'rgba(124,212,234,.65)', shape: 'star'
  }
];
export const COLOR_BY_ID = Object.fromEntries(COLORS.map((c) => [c.id, c]));

// ───────────────────────────────────────────────────────────────────── 스테이지
// drop: 한 번 붓는 알갱이 수, mix: 색 인덱스 가중치, valueMul: 스테이지 가치 배율
export const STAGES = [
  {
    id: 'wood', idx: 1, name: '원목 작업대', en: 'WOODEN BENCH',
    tagline: '처음 쏟아진 렌틸콩과 쌀알',
    drop: 200, valueMul: 1.0, timeAdd: 0, mix: [0.58, 0.42],
    palette: {
      table: '#b98b58', table2: '#a67a49', grain1: '#c79a67', grain2: '#8f6539',
      rim: '#e7cfa8', ink: '#4b3220', glow: 'rgba(255,205,130,.5)', sky: '#f7ecd9'
    },
    special: { gold: 0.02, giant: 0, resonance: 0 }
  },
  {
    id: 'jewel', idx: 2, name: '보석 공방', en: 'JEWEL ATELIER',
    tagline: '청보리가 섞이고 원석이 굴러다닌다',
    drop: 260, valueMul: 1.7, timeAdd: 0, mix: [0.42, 0.3, 0.28],
    palette: {
      table: '#4d6a74', table2: '#3d5860', grain1: '#5f7f89', grain2: '#2f464e',
      rim: '#bfe6ee', ink: '#10262c', glow: 'rgba(140,235,255,.5)', sky: '#dfeef2'
    },
    special: { gold: 0.03, giant: 0.02, resonance: 0 }
  },
  {
    id: 'alchemy', idx: 3, name: '연금술 선반', en: 'ALCHEMY SHELF',
    tagline: '보라밀이 피어오르는 마법의 선반',
    drop: 330, valueMul: 2.7, timeAdd: 0, mix: [0.3, 0.26, 0.24, 0.2],
    palette: {
      table: '#5b4a78', table2: '#463862', grain1: '#6f5c8e', grain2: '#382b52',
      rim: '#d9c6ff', ink: '#1d1430', glow: 'rgba(196,150,255,.55)', sky: '#ece4fa'
    },
    special: { gold: 0.04, giant: 0.035, resonance: 0.012 }
  },
  {
    id: 'nebula', idx: 4, name: '수정 성운', en: 'CRYSTAL NEBULA',
    tagline: '별가루가 흐르는 결정 성운',
    drop: 410, valueMul: 4.6, timeAdd: 0, mix: [0.22, 0.2, 0.2, 0.2, 0.18],
    palette: {
      table: '#243357', table2: '#1a2744', grain1: '#33467a', grain2: '#131d35',
      rim: '#9fd7ff', ink: '#e8f3ff', glow: 'rgba(130,200,255,.6)', sky: '#dce9fb'
    },
    special: { gold: 0.05, giant: 0.05, resonance: 0.02 }
  },
  {
    id: 'galaxy', idx: 5, name: '은하수 대혼돈', en: 'GALACTIC CHAOS',
    tagline: '다섯 빛이 뒤섞인 은하수의 대혼돈',
    drop: 520, valueMul: 8.0, timeAdd: 0, mix: [0.18, 0.18, 0.2, 0.22, 0.22],
    palette: {
      table: '#0f1330', table2: '#080b1e', grain1: '#1c2450', grain2: '#05070f',
      rim: '#8ee6ff', ink: '#f2f8ff', glow: 'rgba(160,220,255,.7)', sky: '#cfe6ff'
    },
    special: { gold: 0.06, giant: 0.06, resonance: 0.03 }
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
// x/y는 노드 보드(0~1, y는 아래로) 좌표. tier는 표시용 진행 단계.
export const BRANCHES = {
  core: { name: '코어', label: '소용돌이 코어', color: '#ffb85c', icon: '◍' },
  magic: { name: '마법', label: '마법 · 액티브', color: '#b48bff', icon: '✧' },
  spirit: { name: '정령', label: '자동화 · 정령', color: '#6fd6a4', icon: '❋' },
  treasure: { name: '보물', label: '변이 · 보물', color: '#ffd45e', icon: '✦' }
};

export const NODES = [
  // ── 코어(중심 줄기) ───────────────────────────────────────────────
  {
    id: 'core_seed', name: '씨앗', branch: 'core', tier: 0, cost: 0, req: [], icon: '◉',
    x: 0.055, y: 0.58,
    desc: '소용돌이의 씨앗. 첫 런부터 손끝이 곧 자석이 된다.',
    flavor: 'all runs start here'
  },
  {
    id: 'radius1', name: '소용돌이 반경 I', branch: 'core', tier: 1, cost: 45, req: ['core_seed'], icon: '◎',
    x: 0.16, y: 0.58, effects: { radiusMul: 0.18 },
    desc: '흡입 반경 +18%. 한 번 훑을 때 더 넓게 빨아들인다.'
  },
  {
    id: 'suction1', name: '흡입력 I', branch: 'core', tier: 2, cost: 80, req: ['radius1'], icon: '⇲',
    x: 0.27, y: 0.58, effects: { suctionMul: 0.28 },
    desc: '끌어당기는 힘 +28%. 멀리 있는 알갱이도 휘감긴다.'
  },
  {
    id: 'fire1', name: '연사 I', branch: 'core', tier: 3, cost: 140, req: ['suction1'], icon: '⇉',
    x: 0.38, y: 0.52, effects: { rateAdd: 3 },
    desc: '초당 발사 +3알. 잡아 둔 알갱이가 더 빠르게 날아간다.'
  },
  {
    id: 'time1', name: '시간 연장 I', branch: 'core', tier: 3, cost: 180, req: ['suction1'], icon: '⌛',
    x: 0.38, y: 0.64, effects: { timeAdd: 5 },
    desc: '런 제한 시간 +5초. 30초 런이 시작된다.'
  },
  {
    id: 'radius2', name: '소용돌이 반경 II', branch: 'core', tier: 4, cost: 900, req: ['fire1', 'time1'], icon: '◍',
    x: 0.49, y: 0.58, effects: { radiusMul: 0.22, spin: 0.2 },
    desc: '반경 +22%, 회전 +20%. 쓸어 지나간 자리가 통째로 빨려 든다.'
  },
  {
    id: 'fire2', name: '연사 II', branch: 'core', tier: 5, cost: 1600, req: ['fire1'], icon: '⇶',
    x: 0.6, y: 0.52, effects: { rateAdd: 4 },
    desc: '초당 발사 +4알. 궤도에 잡힌 알갱이가 줄을 서서 날아간다.'
  },
  {
    id: 'time2', name: '시간 연장 II', branch: 'core', tier: 5, cost: 1800, req: ['time1'], icon: '⧗',
    x: 0.6, y: 0.64, effects: { timeAdd: 6 },
    desc: '런 제한 시간 +6초. 36초 런.'
  },
  {
    id: 'fire3', name: '연사 III', branch: 'core', tier: 6, cost: 9000, req: ['fire2'], icon: '⤳',
    x: 0.71, y: 0.46, effects: { rateAdd: 6 },
    desc: '초당 발사 +6알. 소용돌이가 기관총이 된다.'
  },
  {
    id: 'value1', name: '감정안 I', branch: 'core', tier: 6, cost: 3500, req: ['radius2'], icon: '◈',
    x: 0.71, y: 0.58, effects: { valueMul: 0.2 },
    desc: '모든 알갱이 가치 +20%. 같은 손놀림에 더 큰 숫자.'
  },
  {
    id: 'combo1', name: '콤보 유지', branch: 'core', tier: 7, cost: 9000, req: ['value1'], icon: '∞',
    x: 0.82, y: 0.58, effects: { comboWindowMul: 0.45 },
    desc: '콤보 유지 시간 +45%. 끊길 틈을 주지 않는다.'
  },
  {
    id: 'combo2', name: '콤보 상한 해방', branch: 'core', tier: 8, cost: 60000, req: ['combo1'], icon: '✹',
    x: 0.93, y: 0.52, effects: { comboCap: 6 },
    desc: '콤보 배율 상한을 ×5.0에서 ×7.0으로 연다.'
  },
  {
    id: 'value2', name: '감정안 II', branch: 'core', tier: 8, cost: 55000, req: ['value1'], icon: '◈',
    x: 0.93, y: 0.64, effects: { valueMul: 0.3 },
    desc: '모든 알갱이 가치 +30%. 황금빛 숫자가 커진다.'
  },
  {
    id: 'singularity', name: '특이점', branch: 'core', tier: 9, cost: 800000, req: ['combo2', 'value2'], icon: '⬤',
    x: 0.93, y: 0.72, effects: { radiusMul: 0.3, rateAdd: 6, valueMul: 0.25, spin: 0.3 },
    desc: '반경 +30%, 연사 +6, 가치 +25%. 손끝에 작은 블랙홀이 열린다.'
  },

  // ── 스테이지 해금(코어 위쪽 사슬) ───────────────────────────────
  {
    id: 'stage2', name: '보석 공방 개방', branch: 'core', tier: 2, cost: 170, req: ['radius1'], icon: '♦',
    x: 0.16, y: 0.70, effects: { stageMax: 2 },
    desc: '청보리와 원석이 굴러다니는 두 번째 테이블을 연다.'
  },
  {
    id: 'stage3', name: '연금술 선반 개방', branch: 'core', tier: 3, cost: 9000, req: ['stage2'], icon: '⚗',
    x: 0.27, y: 0.70, effects: { stageMax: 3 },
    desc: '보라밀과 공명 크리스탈의 세 번째 테이블을 연다.'
  },
  {
    id: 'stage4', name: '수정 성운 개방', branch: 'core', tier: 5, cost: 90000, req: ['stage3'], icon: '❄',
    x: 0.38, y: 0.70, effects: { stageMax: 4 },
    desc: '별가루가 흐르는 네 번째 테이블을 연다.'
  },
  {
    id: 'stage5', name: '은하수 대혼돈 개방', branch: 'core', tier: 7, cost: 600000, req: ['stage4'], icon: '🌌',
    x: 0.49, y: 0.70, effects: { stageMax: 5 },
    desc: '다섯 빛이 뒤섞인 마지막 테이블. 물량과 가치가 폭발한다.'
  },

  // ── 마법(액티브) ────────────────────────────────────────────────
  {
    id: 'shock1', name: '충격파 강화 I', branch: 'magic', tier: 1, cost: 200, req: ['core_seed'], icon: '◎',
    x: 0.16, y: 0.86, effects: { shockRadius: 0.45, shockCd: -1.3 },
    desc: '반경 +45%, 쿨다운 4.2→2.9초. 처음부터 쓸 수 있는 충격파가 더 넓고 잦아진다.'
  },
  {
    id: 'shock2', name: '충격파 강화', branch: 'magic', tier: 2, cost: 2200, req: ['shock1'], icon: '◉',
    x: 0.27, y: 0.86, effects: { shockRadius: 0.5, shockCd: -1.6 },
    desc: '충격파 반경 +50%, 쿨다운 4.2→2.6초. 파편이 더 사방으로 튄다.'
  },
  {
    id: 'echo1', name: '잔상 회오리', branch: 'magic', tier: 1, cost: 190, req: ['core_seed'], icon: '⌁',
    x: 0.16, y: 0.94, effects: { echo: 1 },
    desc: '지나간 자리에 2초간 미니 소용돌이가 남아 잔챙이를 빨아들인다.'
  },
  {
    id: 'echo2', name: '잔상 강화', branch: 'magic', tier: 2, cost: 1800, req: ['echo1'], icon: '⌇',
    x: 0.27, y: 0.94, effects: { echo: 2, echoDur: 1, echoStrength: 0.3 },
    desc: '잔상이 3초로 늘고 2개까지 겹친다. 쓸고 간 길이 스스로 분류한다.'
  },
  {
    id: 'magnet1', name: '손끝 자석', branch: 'magic', tier: 2, cost: 260, req: ['echo1'], icon: '⊹',
    x: 0.38, y: 0.94, effects: { magnet: 1.6 },
    desc: '반경 밖 1.6배 거리까지 알갱이가 손끝으로 흘러든다.'
  },
  {
    id: 'spark1', name: '연쇄 스파크', branch: 'magic', tier: 3, cost: 1500, req: ['shock1'], icon: 'ϟ',
    x: 0.38, y: 0.86, effects: { spark: 0.18, sparkChain: 3 },
    desc: '착지할 때 18% 확률로 같은 색 근처 알갱이에 스파크가 튄다.'
  },
  {
    id: 'spark2', name: '스파크 증폭', branch: 'magic', tier: 4, cost: 5000, req: ['spark1'], icon: 'ϟ',
    x: 0.49, y: 0.86, effects: { spark: 0.12, sparkChain: 4, sparkDepth: 1 },
    desc: '발동 30%, 연쇄 4알까지. 스파크가 스파크를 부른다.'
  },
  {
    id: 'fever1', name: '피버 오버드라이브', branch: 'magic', tier: 5, cost: 4000, req: ['spark1'], icon: '♨',
    x: 0.6, y: 0.86, effects: { fever: 1 },
    desc: '콤보 게이지가 차면 피버: 시간 정지 + 전 범위 흡입 + ×3 배율.'
  },
  {
    id: 'fever2', name: '피버 연장', branch: 'magic', tier: 6, cost: 20000, req: ['fever1'], icon: '☄',
    x: 0.71, y: 0.86, effects: { feverDur: 2.6, feverMult: 1 },
    desc: '피버 4→6.6초, 배율 ×3→×4. 시간이 멈춘 채 테이블이 쓸린다.'
  },

  // ── 정령 · 자동화 ───────────────────────────────────────────────
  {
    id: 'spirit1', name: '자율 정령', branch: 'spirit', tier: 1, cost: 380, req: ['core_seed'], icon: '❋',
    x: 0.16, y: 0.38, effects: { spirits: 1 },
    desc: '테이블을 떠도는 미니 소용돌이 정령 1기를 부른다.'
  },
  {
    id: 'spirit2', name: '정령 소환 II', branch: 'spirit', tier: 2, cost: 3000, req: ['spirit1'], icon: '❊',
    x: 0.27, y: 0.38, effects: { spirits: 1 },
    desc: '정령이 한 마리 더. 둘이서 반씩 나눠 쓸어 담는다.'
  },
  {
    id: 'spiritSpeed', name: '정령 가속', branch: 'spirit', tier: 2, cost: 1500, req: ['spirit1'], icon: '➤',
    x: 0.27, y: 0.30, effects: { spiritSpd: 0.35, spiritRate: 0.6 },
    desc: '정령 이동 +35%, 발사 +0.6알/초. 부지런해진다.'
  },
  {
    id: 'spirit3', name: '정령 소환 III', branch: 'spirit', tier: 3, cost: 8000, req: ['spirit2'], icon: '✽',
    x: 0.38, y: 0.38, effects: { spirits: 1 },
    desc: '정령 3기. 테이블 곳곳이 동시에 쓸린다.'
  },
  {
    id: 'beacon1', name: '중력 비콘', branch: 'spirit', tier: 3, cost: 4500, req: ['spirit2'], icon: '⊙',
    x: 0.38, y: 0.30, effects: { beacon: 8 },
    desc: '8초마다 비콘이 솟아 주변 알갱이를 대량 흡수해 나눠 보낸다.'
  },
  {
    id: 'spirit4', name: '정령 소환 IV', branch: 'spirit', tier: 4, cost: 35000, req: ['spirit3'], icon: '✺',
    x: 0.49, y: 0.38, effects: { spirits: 2 },
    desc: '정령 5기. 손이 닿지 않는 구석까지 알아서 정리된다.'
  },
  {
    id: 'beacon2', name: '비콘 강화', branch: 'spirit', tier: 4, cost: 14000, req: ['beacon1'], icon: '◉',
    x: 0.49, y: 0.30, effects: { beaconMul: 0.69, beaconRadius: 0.25 },
    desc: '비콘 주기 8→5.5초, 반경 +25%. 테이블이 스스로 출렁인다.'
  },

  // ── 보물 · 변이 ────────────────────────────────────────────────
  {
    id: 'gold1', name: '황금 알갱이', branch: 'treasure', tier: 1, cost: 320, req: ['core_seed'], icon: '✦',
    x: 0.16, y: 0.14, effects: { gold: 0.04 },
    desc: '황금 알갱이가 섞여 나온다. 가치는 5배, 콤보도 더 쌓인다.'
  },
  {
    id: 'gold2', name: '황금비', branch: 'treasure', tier: 2, cost: 3500, req: ['gold1'], icon: '✧',
    x: 0.27, y: 0.14, effects: { gold: 0.05, goldMult: 3 },
    desc: '황금 알갱이 출현 +5%, 가치 ×5→×8.'
  },
  {
    id: 'crit1', name: '결정타', branch: 'treasure', tier: 3, cost: 1200, req: ['gold1'], icon: '✸',
    x: 0.38, y: 0.14, effects: { crit: 0.09, critMult: 2.6 },
    desc: '9% 확률로 결정타. 가치 ×2.6, 화면에 CRIT!이 터진다.'
  },
  {
    id: 'crit2', name: '결정타 강화', branch: 'treasure', tier: 4, cost: 6000, req: ['crit1'], icon: '✷',
    x: 0.49, y: 0.14, effects: { crit: 0.08, critMult: 4 },
    desc: '결정타 17%, ×4.0. 황금 알갱이에 터지면 화면이 하얘진다.'
  },
  {
    id: 'giant1', name: '거대 원석 덩어리', branch: 'treasure', tier: 3, cost: 1500, req: ['gold1'], icon: '⬢',
    x: 0.6, y: 0.14, effects: { giant: 0.025 },
    desc: '깨면 파편이 폭발하는 거대 원석이 등장한다. 충격파로 한 방.'
  },
  {
    id: 'giant2', name: '원석 폭발', branch: 'treasure', tier: 4, cost: 7000, req: ['giant1'], icon: '⬣',
    x: 0.71, y: 0.14, effects: { giant: 0.02, giantFrag: 6 },
    desc: '원석 출현 +2%, 깨질 때 파편 +6개가 사방으로 튄다.'
  },
  {
    id: 'resonance1', name: '공명 크리스탈', branch: 'treasure', tier: 5, cost: 25000, req: ['giant2'], icon: '❖',
    x: 0.82, y: 0.14, effects: { resonance: 1 },
    desc: '공명 크리스탈을 먹으면 6초간 모든 가치 ×2. 테이블이 울린다.'
  }
];

export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));

// 노드 사이 연결선(전제 조건). 자기 자신을 가리키는 중복은 걸러 낸다.
export const LINKS = NODES.flatMap((n) => (n.req || []).map((r) => ({ from: r, to: n.id })));

export function nodeById(id) { return NODE_BY_ID[id] || null; }

// ─────────────────────────────────────────────────────── 효과 집계(순수 함수)
export function baseEffects() {
  return {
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
    shockUnlock: true,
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
    stageMax: 1
  };
}

// 보유 노드 id 배열(또는 Set)을 받아 실제 플레이 수치를 돌려준다.
export function computeEffects(owned) {
  const set = owned instanceof Set ? owned : new Set(owned || []);
  const fx = baseEffects();
  // 전제가 깨진 노드는 효력이 없다(저장 파일이 오염돼도 안전하게).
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
    if (e.magnet) fx.magnet = Math.max(fx.magnet, e.magnet);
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
  }
  // 피버는 잠금 해제 전에는 게이지가 의미 없다.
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

// 구매 가능한(전제는 열렸지만 아직 안 산) 노드 목록
export function availableNodes(owned) {
  const set = ownedSet(owned);
  return NODES.filter((n) => !set.has(n.id) && isUnlocked(n, set));
}

export function totalTreeCost() {
  return NODES.reduce((s, n) => s + n.cost, 0);
}

// ─────────────────────────────────────────────────────────────── 등급/포맷
export function stagePar(stage) {
  const avg = stage.mix.reduce((s, w, i) => s + w * COLORS[i % COLORS.length].value, 0) / (stage.mix.reduce((a, b) => a + b, 0) || 1);
  return stage.drop * avg * stage.valueMul * 16;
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

// 폭주하는 숫자를 화면에서 읽히게 — 1만/1억 단위로 줄인다.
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
export function waveGoal(wave, stage) {
  const scale = 1 + ((stage ? stage.idx : 1) - 1) * 0.22;
  // 지수 성장 — 후반으로 갈수록 웨이브가 '사건'이 되고, 런이 무한히 늘어나지 않는다.
  return Math.round(34 * Math.pow(1.34, Math.max(0, wave - 1)) * scale);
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
