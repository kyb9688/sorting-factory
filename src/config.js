// 쓱싹 분류대 v16.1 — ATELIER UNIFIED 설정 (시스템은 v16 CHAOS & SYNERGY 그대로)
//
// v16에서 바뀐 것(사용자가 고른 4대 하이브리드):
//   0) 극단적 낙차 — 1런차 Lv.1은 공급 2.8알/초 · 1스치기 1알 · 반경 46px · 쿨다운 0.22초.
//      별자리·장비·유물이 쌓이면 공급 80~120알/초 · 1스치기 14알 · 점수 수억까지 폭발한다.
//   1) 덱빌딩 유물 16종 — 런이 끝나면 3장 중 1장을 골라 슬롯(기본 3 → 최대 5)에 장착.
//   2) 물리 핀볼 범퍼 — 날아가는 콩알이 범퍼에 튕길 때마다 핀볼 타격음 + 배율 누적.
//      튕겨도 원래 정/오분류 판정은 그대로다(억울한 MISS 없음).
//   3) 배율 게이트(×2/×3/×5) — 그릇 줄 위를 왕복하며 통과한 알에 배율을 곱한다.
//   4) 정산 더블 룰렛 — 잭팟 ×2.5 / 더블 ×1.8 / 본전 ×1.0 / 꽝 ×0.4.
//
// v15에서 물려받은 것:
//   1) 장비 진화 — 입력은 v15.1에서 방향 스치기로 통일, 장비는 손모양/반경/자동 선별
//      → 소용돌이 집게 → 보텍스 스위퍼 → 프리즘 음파 정렬기.
//      장비마다 '조작 방식'과 손맛이 완전히 달라진다.
//   2) 지속 공급 — 제한 시간이 남아 있는 한 상단 슈트에서 콩알이 계속 쏟아진다.
//   3) 기믹 콩알 — 모래시계·자석·폭탄·분열·황금·반동석.
//   4) 별자리 재편 — 장비 진화 · 공급/시간 · 기믹 콩알 · 마법/잭팟 네 갈래.
//
// 이 파일은 게임의 모든 '숫자와 데이터'를 담는다. game.js(시뮬레이션),
// render.js(그리기), ui.js(화면), tree.js(노드 별자리)가 여기서만 값을 읽는다.

export const VERSION = '20261202v17g';
export const VERSION_LABEL = 'v17 · PURE TABLE';
export const SAVE_KEY = 'sssort.v17';
export const SAVE_VERSION = 17;

// ────────────────────────────────────────────────────────────────── 런 규칙
export const RUN = {
  baseTime: 25,          // 기본 제한 시간(초)
  hitstop: 0.03,         // 착지 순간 미세 히트스톱(초)
  warnTime: 5,           // '남은 5초!' 연출 시작
  waveBonus: 4,          // 웨이브 목표 달성 시 추가 시간(초)
  waveBonusMax: 3,       // 런 하나에서 받을 수 있는 웨이브 보너스 횟수
  overspillGrace: 1.2,   // 시간이 0이 된 뒤 마지막 비행 알갱이를 기다려 주는 시간
  settleHold: 0.55,      // 정산 화면이 뜨기 전 짧은 여운
  minTable: 2,           // 테이블에 최소한 이만큼은 항상 깔려 있게(초반 1알 손맛)
  landingBase: 3,        // 웨이브 기본 목표(알)
  landingPerWave: 9,
  manaDivisor: 25,       // 점수 → 마력 환산(정산에서 마력으로 바뀐다). v17 초반 노드가 15~40이 되도록 올렸다.
  maxRunTime: 180,
  maxGrains: 1400
};

// ────────────────────────────────────────────────────────── 지속 공급(슈트)
// 제한 시간이 남아 있는 동안 상단 슈트가 콩알을 계속 토해 낸다.
// '공급량' 노드를 열수록 초당 공급이 늘고, 슈트가 늘고, 테이블 최소량이 올라간다.
export const SUPPLY = {
  // v17 — 위에서 계속 쏟아지는 슈트를 버린다. 런 시작과 '다음 무더기'마다
  // 테이블 전체에 콩알 무더기를 흩뿌리고, 플레이어가 돌아다니며 치운다.
  // 슈트(자동 공급)는 후반 별자리에서 보조로만 열린다.
  baseRate: 12,          // 무더기 재공급 속도(알/초) — 다 치우면 이 속도로 다시 깔린다
  ratePerStage: 0.12,    // 스테이지가 오르면 공급도 늘어난다
  batchDelay: 0.55,      // 테이블이 비면 새 무더기까지의 숨 고르기(초)
  batchRatio: 0.75,      // 무더기 크기 = 스테이지 물량 × 이 비율
  burst: 4,
  burstEvery: 1.6,
  floorRatio: 0.32,      // 이만큼으로 줄면 새 무더기를 뿌린다
  maxTable: 600,
  dropSpeed: 210,
  chuteGap: 0.5,
  spawnSpread: 26
};

// ─────────────────────────────────────────────────────────────── 장비 진화
// mode는 장비의 '손모양'이다. 분류 입력은 모든 단계가 방향 스치기(swipe)로 통일된다.
//   flick(젓가락·핀셋) → sweep(자석 주걱) → vortex(집게·스위퍼) → sonic(프리즘)
// swipeCount: 한 번 스칠 때 보내는 알 수, auto: Lv.4부터 자동 선별 해금
// radius: 기준 해상도(1280×720) 스치기 반경, rate: 초당 툴 액션 수
export const EQUIPMENT = [
  {
    lvl: 1, id: 'chopsticks', name: '나무 젓가락', en: 'WOODEN CHOPSTICKS', icon: '〃',
    mode: 'flick', radius: 46, rate: 5.2, flickCount: 1, swipeCount: 1, auto: false,
    color: '#c9a06a', glow: 'rgba(201,160,106,.55)',
    tagline: '한 알씩, 손으로',
    desc: '반경 46px, 한 번 스치면 딱 한 알. 손이 아프고 답답하다 — 빨리 업그레이드하고 싶어지는 시작점.',
    tip: '한 번 스치면 딱 1알 — 맞는 색 그릇 방향으로'
  },
  {
    lvl: 2, id: 'tweezers', name: '정밀 핀셋', en: 'PRECISION TWEEZERS', icon: '✂',
    mode: 'flick', radius: 62, rate: 7.4, flickCount: 1, swipeCount: 3, auto: false,
    color: '#b8c2c2', glow: 'rgba(184,194,194,.5)',
    tagline: '더 넓게, 한 번에 세 알',
    desc: '스치는 범위가 넓어져 멀리 있는 알갱이까지 걸린다. 한 번 스칠 때 세 알을 보낸다.',
    tip: '넓게 스치면 한 번에 3알'
  },
  {
    lvl: 3, id: 'spatula', name: '자석 주걱', en: 'MAGNET SPATULA', icon: '⌒',
    mode: 'sweep', radius: 104, rate: 12, flickCount: 0, swipeCount: 6, auto: false,
    color: '#a9bcc4', glow: 'rgba(169,188,196,.5)',
    tagline: '주걱이 알갱이를 끌어당긴다',
    desc: '주걱이 지나간 부채꼴이 자석이 되어 알갱이를 끌어당긴다. 스친 방향의 그릇으로 한 번에 여섯 알.',
    tip: '끌어당겨 스치면 한 번에 6알'
  },
  {
    lvl: 4, id: 'tongs', name: '소용돌이 집게', en: 'VORTEX TONGS', icon: '⋈',
    mode: 'vortex', radius: 132, rate: 16, flickCount: 0, swipeCount: 9, auto: true,
    color: '#c68f60', glow: 'rgba(198,143,96,.5)',
    tagline: '이 단계부터 자동 선별 해금!',
    desc: '스치기만 하면 알갱이들이 각자 자기 색 그릇을 알아서 찾아간다. 틀린 방향으로 쳐도 튕기지 않는다.',
    tip: '자동 선별 · 스치기만 하면 알아서 분류'
  },
  {
    lvl: 5, id: 'sweeper', name: '보텍스 스위퍼', en: 'VORTEX SWEEPER', icon: '✺',
    mode: 'vortex', radius: 160, rate: 21, flickCount: 0, swipeCount: 12, auto: true,
    color: '#e3bd74', glow: 'rgba(227,189,116,.55)',
    tagline: '자동 선별 · 회오리가 테이블을 쓸어 담는다',
    desc: '거대한 회오리가 지나간 자리를 통째로 삼키고, 스친 알갱이는 각자 자기 그릇으로 날아간다.',
    tip: '자동 선별 · 거대 회오리로 쓸어 담으세요'
  },
  {
    lvl: 6, id: 'prism', name: '프리즘 음파 정렬기', en: 'PRISM SONIC ALIGNER', icon: '◭',
    mode: 'sonic', radius: 190, rate: 26, flickCount: 0, swipeCount: 14, auto: true,
    color: '#e6d7b2', glow: 'rgba(230,215,178,.55)',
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
  // v16 — 1런차 쿨다운은 정확히 0.22초. "손이 아프다"는 초반 템포.
  cooldownMax: 0.22,
  maxOffAxis: 65,        // 아래로 향하는 스치기만 인정(수직에서 ±65° 이내)
  ambiguousPx: 26,       // (구) 픽셀 기준 애매값
  ambiguousDeg: 17,      // 두 그릇 사이에서 이 각도 안쪽이면 콩알 색 그릇으로(플레이어 편)
  fanDeg: 55,            // 좌우 그릇을 가르는 관대한 판정 폭(보고서/툴팁용)
  autoLevel: 4,          // 이 장비 레벨부터 자동 선별
  beanCool: 0.3,         // 튕겨 돌아온 콩알이 다시 스치이지 않을 때까지(초)
  bounce: { dur: 0.2, up: 330, side: 190 },
  maxPerSwipe: 20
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
  // v16 — 후반 "수억"을 받치려면 콤보 배율도 한 단계 더 올라가야 한다.
  // (공급 100알/초면 콤보는 금방 네 자리가 된다. 초반에는 1.0에서 시작한다.)
  tiers: [
    { at: 0, mult: 1.0, name: '정돈' },
    { at: 20, mult: 1.1, name: '쓱싹' },
    { at: 50, mult: 1.25, name: '술술' },
    { at: 120, mult: 1.45, name: '파파팍' },
    { at: 260, mult: 1.7, name: '폭풍' },
    { at: 520, mult: 2.0, name: '소용돌이' },
    { at: 1000, mult: 2.4, name: '특이점' },
    { at: 1800, mult: 3.4, name: '카오스' }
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
  // v16 — 초반 공급 2.8알/초에 맞춰 그릇 목표를 작게 깎았다(첫 잭팟이 2~3분 안에).
  baseGoal: 20,
  goalPerWave: 4,
  goalPerLevel: 8,
  maxGoal: 160,
  jackpotMult: 0.1,
  jackpotMax: 3.6,
  chainRadius: 1400,
  chainCap: 12,
  burst: 14,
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
  magnet: { radius: 130, radiusMax: 200, cap: 12, valueMul: 1.2, color: '#a9c3cc' },
  bomb: { radius: 120, radiusMax: 170, cap: 16, bossDamage: 8, valueMul: 1.3, color: '#ff8a5c' },
  split: { count: 2, countMax: 4, jackpotFill: 0.18, valueMul: 1.1, color: '#ffd75e' },
  gold: { valueMul: 3, color: '#ffd45e' },
  stone: { yield: 2, yieldMax: 4, radius: 11, valueMul: 0.8, color: '#9aa6b4' }
};

// ──────────────────────────────────────────────────────── 런 증강 카드
export const AUGMENTS = [
  { id: 'greed', name: '탐욕의 손', icon: '✦', tone: '#e6c074', desc: '모든 알갱이 가치 +45%', effects: { valueMul: 0.6 } },
  { id: 'wide', name: '넓은 손아귀', icon: '◎', tone: '#a8c3cc', desc: '장비 반경 +35%', effects: { gearRadiusMul: 0.35 } },
  { id: 'rapid', name: '연사 폭주', icon: '⇉', tone: '#d9985f', desc: '초당 액션 +6회', effects: { rateAdd: 6 } },
  { id: 'jackpot', name: '잭팟 세공', icon: '◈', tone: '#bcabce', desc: '그릇 목표 −30% · 잭팟이 더 자주', effects: { bowlGoalMul: 0.7 } },
  { id: 'shock', name: '충격 전하', icon: 'ϟ', tone: '#f2dba2', desc: '충격파 쿨다운 −45% · 반경 +20%', effects: { shockCdMul: 0.55, shockRadiusMul: 1.2 } },
  { id: 'breaker', name: '결정 파괴자', icon: '⬢', tone: '#93b4bd', desc: '대왕 결정체 HP −35%', effects: { bossHpMul: 0.65 } },
  { id: 'gold', name: '금가루 폭풍', icon: '✧', tone: '#e8c078', desc: '황금 콩 +8% · 황금 가치 ×10', effects: { goldChance: 0.08, goldMult: 10 } },
  { id: 'clock', name: '시간 도둑', icon: '⌛', tone: '#b3a1c6', desc: '런 제한 시간 +7초 · 가치 −10%', effects: { timeAdd: 7, valueMul: -0.1 } },
  { id: 'spirit', name: '정령 계약', icon: '❋', tone: '#96c0a4', desc: '자율 정령 +1기', effects: { spirits: 1 } },
  { id: 'combo', name: '콤보 연금', icon: '∞', tone: '#dda765', desc: '콤보 유지 시간 +60%', effects: { comboWindowMul: 0.6 } },
  { id: 'flick', name: '손맛 폭주', icon: '〃', tone: '#dcbb86', desc: '한 번 스치는 알 +2 · 결정타 +6%', effects: { flickCount: 2, gearCrit: 0.06 } },
  { id: 'supply', name: '공급 과부하', icon: '⇊', tone: '#a8c3cc', desc: '콩알 공급 +45%', effects: { supplyRateMul: 0.45 } },
  { id: 'gimmick', name: '기믹 수확', icon: '✹', tone: '#d7a2b4', desc: '기믹 콩알 등장 +60% · 효과 +20%', effects: { gimmickMul: 0.6 } }
];
export const AUGMENT_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));

// ════════════════════════════════════════════════ v16 · 덱빌딩 유물(16종)
// 발라트로식 '곱연산 시너지'. 런이 끝나면 3장 중 1장을 골라 슬롯(기본 3 → 최대 5)에 넣는다.
// kind는 발동 조건이고, game.js가 그 조건이 터질 때마다 슬롯 카드를 번쩍이게 한다.
// 수치는 모두 '곱'으로 누적된다 — 유물이 쌓일수록 판이 뒤집히는 게 v16의 맛이다.
export const RELICS = [
  {
    id: 'pinball_king', name: '분열의 왕', icon: '◇', tone: '#a8c3cc', kind: 'bumper', rarity: 'RARE',
    desc: '범퍼에 부딪힌 콩알도 한 번 더 쪼개진다',
    fx: { splitAdd: 1 }
  },
  {
    id: 'perfect_rhythm', name: '무결점 리듬', icon: '∞', tone: '#96c0a4', kind: 'combo', rarity: 'RARE',
    desc: 'MISS 0인 동안 콤보 10당 +0.08× (최대 +1.6×)',
    fx: { comboPer: 0.08, comboCap: 1.6 }
  },
  {
    id: 'left_bias', name: '왼쪽 그릇 선도', icon: '◀', tone: '#dcbb86', kind: 'bowl', rarity: 'COMMON',
    desc: '왼쪽 그릇 비중이 40%를 넘으면 그 색 점수 ×1.8',
    fx: { leftShare: 0.4, leftMul: 1.8 }
  },
  {
    id: 'crit_spark', name: '별빛 결정', icon: '✸', tone: '#e8c078', kind: 'crit', rarity: 'RARE',
    desc: '매 알 15% 확률로 ×4 결정타',
    fx: { critChance: 0.15, critMult: 4 }
  },
  {
    id: 'flood', name: '홍수', icon: '≈', tone: '#93b4bd', kind: 'table', rarity: 'UNCOMMON',
    desc: '테이블에 35알 이상이면 공급·점수 ×1.6',
    fx: { tableAt: 35, floodMul: 1.6 }
  },
  {
    id: 'gold_split', name: '황금 분열', icon: '✦', tone: '#e6c074', kind: 'gold', rarity: 'UNCOMMON',
    desc: '황금 콩이 떨어질 때 3알로 분열 (각 60% 가치)',
    fx: { goldSplit: 3, goldSplitValue: 0.6 }
  },
  {
    id: 'combo_bank', name: '콤보 금고', icon: '▣', tone: '#b3a1c6', kind: 'combo', rarity: 'COMMON',
    desc: '콤보 100마다 그릇 잭팟 게이지 +8%',
    fx: { comboStep: 100, jackpotFill: 0.08 }
  },
  {
    id: 'gatekeeper', name: '게이트 수호자', icon: '▤', tone: '#d7a2b4', kind: 'gate', rarity: 'RARE',
    desc: '배율 게이트를 통과하면 ×1.5를 더 곱한다',
    fx: { gateMul: 1.5 }
  },
  {
    id: 'chain_relic', name: '연쇄 유물', icon: '⛓', tone: '#dda765', kind: 'jackpot', rarity: 'UNCOMMON',
    desc: '잭팟 연쇄 +6알 · 잭팟 배율 +0.15',
    fx: { chainAdd: 6, jackpotAdd: 0.15 }
  },
  {
    id: 'tempo', name: '박자 장인', icon: '⇉', tone: '#d9985f', kind: 'swipe', rarity: 'COMMON',
    desc: '스치기 쿨다운 −18% · 한 번 스칠 때 +2알',
    fx: { cdMul: 0.82, swipeAdd: 2 }
  },
  {
    id: 'stone_alchemy', name: '돌의 연금술', icon: '⬢', tone: '#9ba1a6', kind: 'stone', rarity: 'COMMON',
    desc: '반동석이 깨질 때 황금 +2알',
    fx: { stoneAdd: 2 }
  },
  {
    id: 'fever_core', name: '피버 심장', icon: '♨', tone: '#d47b5f', kind: 'fever', rarity: 'UNCOMMON',
    desc: '피버 지속 +2초 · 피버 배율 +0.6',
    fx: { feverTime: 2, feverMul: 0.6 }
  },
  {
    id: 'hoard', name: '수집가의 손', icon: '▦', tone: '#bcabce', kind: 'meta', rarity: 'COMMON',
    desc: '다른 유물의 모든 수치 +10%',
    fx: { hoard: 0.1 }
  },
  {
    id: 'lucky_gate', name: '행운의 문', icon: '☘', tone: '#96c0a4', kind: 'gate', rarity: 'UNCOMMON',
    desc: '게이트 배율 +1 · 25% 확률로 통과가 한 번 더',
    fx: { gateAdd: 1, doubleChance: 0.25 }
  },
  {
    id: 'quiet_table', name: '고요한 작업대', icon: '○', tone: '#c4d2d2', kind: 'single', rarity: 'COMMON',
    desc: '한 번에 1알만 보냈을 때 그 알 ×2.2 (초반형)',
    fx: { singleMul: 2.2 }
  },
  {
    id: 'master', name: '달인의 경지', icon: '◎', tone: '#f2dba2', kind: 'time', rarity: 'LEGEND',
    desc: '런 60초마다 점수 ×1.1 누적 (최대 ×2.6)',
    fx: { masterStep: 1.1, masterCap: 2.6 }
  }
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

// v17 — 유물 카드 설명은 한 줄 10자 이내. 긴 문장은 도감에서도 쓰지 않는다.
const RELIC_TAG = {
  pinball_king: '분열 +1', perfect_rhythm: '무결점 +0.08×', left_bias: '왼쪽 ×1.8',
  crit_spark: '15% ×4', flood: '만원 ×1.6', gold_split: '황금 3분열',
  combo_bank: '콤보→잭팟', gatekeeper: '게이트 ×1.5', chain_relic: '연쇄 +6',
  tempo: '쿨다운 −18%', stone_alchemy: '반동석 +2', fever_core: '피버 +2초',
  hoard: '유물 +10%', lucky_gate: '게이트 +1', quiet_table: '1알 ×2.2', master: '60초 ×1.1'
};
for (const r of RELICS) r.tag = RELIC_TAG[r.id] || r.name;
export const RELIC_UNLOCK_RUNS = 2;   // 이만큼 런을 돌면 유물이 열린다
export const RELIC_SLOTS_BASE = 3;
export const RELIC_SLOTS_MAX = 5;
export const RELIC_OFFER_BASE = 3;

// 유물 목록 → 실제 플레이 수치. hoard는 '다른 유물'의 수치를 +10% 키운다.
export function relicEffects(relics) {
  const list = (relics || []).map((id) => RELIC_BY_ID[id]).filter(Boolean);
  const hoard = list.reduce((s, r) => s + (r.fx.hoard || 0), 0);
  const k = 1 + hoard;
  const out = {
    list,
    count: list.length,
    bumpMul: 1, bumpCap: 4,
    comboPer: 0, comboCap: 0,
    leftShare: 1, leftMul: 1,
    critChance: 0, critMult: 0,
    tableAt: Infinity, floodMul: 1,
    goldSplit: 0, goldSplitValue: 1,
    comboStep: 0, jackpotFill: 0,
    gateMul: 1, gateAdd: 0, doubleChance: 0,
    chainAdd: 0, jackpotAdd: 0,
    cdMul: 1, swipeAdd: 0,
    stoneAdd: 0,
    splitAdd: 0,
    feverTime: 0, feverMul: 0,
    singleMul: 1,
    masterStep: 1, masterCap: 1
  };
  for (const r of list) {
    const f = r.fx || {};
    if (f.bumpMul) { out.bumpMul *= Math.pow(f.bumpMul, k); out.bumpCap = Math.max(out.bumpCap, f.bumpCap || 4); }
    if (f.splitAdd) out.splitAdd += Math.round(f.splitAdd * k);
    if (f.comboPer) { out.comboPer += f.comboPer * k; out.comboCap = Math.max(out.comboCap, (f.comboCap || 0) * k); }
    if (f.leftMul) { out.leftShare = Math.min(out.leftShare, f.leftShare || 0.4); out.leftMul = Math.max(out.leftMul, f.leftMul * k); }
    if (f.critChance) { out.critChance += f.critChance * k; out.critMult = Math.max(out.critMult, (f.critMult || 4) * k); }
    if (f.floodMul) { out.tableAt = Math.min(out.tableAt, f.tableAt || 35); out.floodMul = Math.max(out.floodMul, f.floodMul * k); }
    if (f.goldSplit) { out.goldSplit = Math.max(out.goldSplit, f.goldSplit); out.goldSplitValue = Math.min(out.goldSplitValue, f.goldSplitValue || 0.6); }
    if (f.comboStep) { out.comboStep = Math.max(out.comboStep, f.comboStep); out.jackpotFill += f.jackpotFill * k; }
    if (f.gateMul) out.gateMul *= Math.pow(f.gateMul, k);
    if (f.gateAdd) out.gateAdd += f.gateAdd;
    if (f.doubleChance) out.doubleChance = Math.max(out.doubleChance, f.doubleChance);
    if (f.chainAdd) out.chainAdd += Math.round(f.chainAdd * k);
    if (f.jackpotAdd) out.jackpotAdd += f.jackpotAdd * k;
    if (f.cdMul) out.cdMul *= Math.pow(f.cdMul, k);
    if (f.swipeAdd) out.swipeAdd += Math.round(f.swipeAdd * k);
    if (f.stoneAdd) out.stoneAdd += Math.round(f.stoneAdd * k);
    if (f.feverTime) out.feverTime += f.feverTime * k;
    if (f.feverMul) out.feverMul += f.feverMul * k;
    if (f.singleMul) out.singleMul = Math.max(out.singleMul, 1 + (f.singleMul - 1) * k);
    if (f.masterStep) { out.masterStep = Math.max(out.masterStep, 1 + (f.masterStep - 1) * k); out.masterCap = Math.max(out.masterCap, f.masterCap || 2); }
  }
  return out;
}

// ══════════════════════════════════════════════ v16 · 물리 핀볼 범퍼
// v17 — '의미 없는 1.25배 원'을 버리고 분열 범퍼로 바꾼다.
// 별자리로 해금되는 범퍼는 맞은 콩알을 2~3개로 쪼개거나 주변 콩을 튕겨낸다.
// 1런차에는 범퍼가 아예 없다(점진 해금).
export const PINBALL = {
  baseCount: 0,
  maxCount: 6,
  radius: 26,          // 기준 해상도 반경(px)
  splitBase: 2,        // 맞으면 콩알이 몇 개로 갈라지는가
  splitValue: 0.52,    // 갈라진 콩알 하나의 가치 비율
  shockRadius: 74,     // 주변 콩을 튕겨내는 반경(px)
  shockPush: 420,
  rowY: 0.52,          // 테이블 높이 비율(플레이 영역 가운데)
  hitRadius: 5,        // 판정 여유(px)
  ringLife: 0.34
};

// ════════════════════════════════════════ v16 · 확률 배율 게이트(×2/×3/×5)
export const GATE = {
  mults: [2, 3, 5],
  rowGap: 30,          // 그릇 입구 위로 띄우는 거리(px)
  width: 84,           // 게이트 폭(px)
  speed: 0.55,         // 왕복 속도(라디안/초)
  maxCount: 3
};

// ═════════════════════════════════════════════ v16 · 정산 더블 룰렛
// 기본 기대값 1.038(살짝 이득). '타짜의 손' 노드를 열면 1.25로 올라간다.
export const ROULETTE = {
  outcomes: [
    { id: 'jackpot', label: '잭팟', mult: 2.5, color: '#e0b25f', ink: '#241703', p: 0.06, luckP: 0.12 },
    { id: 'double', label: '더블', mult: 1.8, color: '#f0e4c8', ink: '#2a2011', p: 0.16, luckP: 0.24 },
    { id: 'even', label: '본전', mult: 1.0, color: '#c08a56', ink: '#1e1305', p: 0.48, luckP: 0.44 },
    { id: 'bust', label: '꽝', mult: 0.4, color: '#7e3f3b', ink: '#f6e6cd', p: 0.30, luckP: 0.20 }
  ]
};

// ═══════════════════════════════════════ v17 · 테이블 배치
// 그릇은 바닥에 나란히 붙어 있지 않다. 좌·우 벽면(색이 늘면 위/아래 코너)에
// 멀리 떨어져 매달려 있어, 스친 방향이 곧 '어느 벽의 그릇'인지 확실히 갈린다.
export const TABLE = {
  pad: 10,             // 캔버스 가장자리 여백(px, 1280 기준)
  wall: 96,            // 좌우 벽 그릇이 차지하는 폭(px, 1280 기준)
  topWall: 74,         // 위쪽 그릇(5색)이 차지하는 높이(px)
  bowlW: 88,           // 그릇 통 폭
  bowlH: 132,          // 그릇 통 높이
  mouth: 0.56          // 그릇 입구가 놓이는 높이 비율(통 안)
};

// 색 수에 따른 그릇 자리 — side: left/right/top, at: 벽 위 위치(0~1)
export const BOWL_SLOTS = {
  2: [{ side: 'left', at: 0.5 }, { side: 'right', at: 0.5 }],
  3: [{ side: 'left', at: 0.34 }, { side: 'right', at: 0.34 }, { side: 'top', at: 0.5 }],
  4: [{ side: 'left', at: 0.26 }, { side: 'left', at: 0.74 }, { side: 'right', at: 0.26 }, { side: 'right', at: 0.74 }],
  5: [{ side: 'left', at: 0.2 }, { side: 'left', at: 0.64 }, { side: 'right', at: 0.2 }, { side: 'right', at: 0.64 }, { side: 'top', at: 0.5 }]
};

// ═══════════════════════════════════════ v16 · 초반 손맛 계약(문서/툴팁 공용)
export const HYBRID = {
  earlySupply: 2.8,
  earlySwipeCount: 1,
  earlyRadius: 46,
  earlyCooldown: 0.22,
  earlyGrainScore: 10,
  lateSupplyMin: 80,
  lateSupplyMax: 120,
  lateSwipeCount: 14
};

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
    drop: 24, valueMul: 1.0, timeAdd: 0, par: 6200, mix: [0.58, 0.42],
    palette: {
      table: '#4e3927', table2: '#3a2a1d', grain1: '#5c4632', grain2: '#2a1c12',
      rim: '#221812', ink: '#f0e2c8', glow: 'rgba(226,183,112,.32)', sky: '#15100c'
    },
    special: { gold: 0.025, giant: 0, resonance: 0 }
  },
  {
    id: 'jewel', idx: 2, name: '보석 공방', en: 'JEWEL ATELIER',
    tagline: '청보리가 섞이고 원석이 굴러다닌다',
    drop: 26, valueMul: 1.35, timeAdd: 0, par: 35000, mix: [0.42, 0.3, 0.28],
    palette: {
      table: '#24383c', table2: '#1b2b2f', grain1: '#2f474c', grain2: '#122024',
      rim: '#182526', ink: '#e6efec', glow: 'rgba(150,196,186,.32)', sky: '#0d1618'
    },
    special: { gold: 0.028, giant: 0.012, resonance: 0 }
  },
  {
    id: 'alchemy', idx: 3, name: '연금술 선반', en: 'ALCHEMY SHELF',
    tagline: '보라밀이 피어오르는 마법의 선반',
    drop: 40, valueMul: 1.75, timeAdd: 0, par: 470000, mix: [0.3, 0.26, 0.24, 0.2],
    palette: {
      table: '#33283f', table2: '#281f33', grain1: '#413350', grain2: '#1e1727',
      rim: '#1e1726', ink: '#f1e7f6', glow: 'rgba(180,150,200,.32)', sky: '#120e17'
    },
    special: { gold: 0.03, giant: 0.016, resonance: 0.006 }
  },
  {
    id: 'nebula', idx: 4, name: '수정 성운', en: 'CRYSTAL NEBULA',
    tagline: '별가루가 흐르는 결정 성운',
    drop: 52, valueMul: 2.25, timeAdd: 0, par: 3100000, mix: [0.22, 0.2, 0.2, 0.2, 0.18],
    palette: {
      table: '#1e2a42', table2: '#172034', grain1: '#293752', grain2: '#101827',
      rim: '#141b28', ink: '#eaf1fa', glow: 'rgba(150,180,215,.32)', sky: '#0a0f17'
    },
    special: { gold: 0.032, giant: 0.02, resonance: 0.009 }
  },
  {
    id: 'galaxy', idx: 5, name: '은하수 대혼돈', en: 'GALACTIC CHAOS',
    tagline: '다섯 빛이 뒤섞인 은하수의 대혼돈',
    drop: 66, valueMul: 3.4, timeAdd: 0, par: 168000000, mix: [0.18, 0.18, 0.2, 0.22, 0.22],
    palette: {
      table: '#181c26', table2: '#11141c', grain1: '#242a38', grain2: '#0a0c12',
      rim: '#111318', ink: '#f2f4f8', glow: 'rgba(190,190,200,.3)', sky: '#08090d'
    },
    special: { gold: 0.034, giant: 0.024, resonance: 0.012 }
  }
];
export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const STAGE_BY_INDEX = Object.fromEntries(STAGES.map((s) => [s.idx, s]));

// ─────────────────────────────────────────────────────────────────── 등급
export const GRADE_RANKS = [
  { rank: 'C', at: 0.0, label: '정돈', color: '#9aa6b4' },
  { rank: 'B', at: 0.3, label: '쓱싹', color: '#8fb79c' },
  { rank: 'A', at: 0.55, label: '파파팍', color: '#e0a73f' },
  { rank: 'S', at: 0.8, label: '소용돌이', color: '#d97a55' },
  { rank: 'SS', at: 1.2, label: '특이점', color: '#efd9a6' }
];

// ─────────────────────────────────────────────────────────────── 별자리(노드)
export const BRANCHES = {
  gear: { name: '장비', label: '장비 진화', color: '#e3bd74', icon: '〃' },
  supply: { name: '공급', label: '공급 · 시간', color: '#9fb8bd', icon: '⇊' },
  gimmick: { name: '기믹', label: '기믹 콩알', color: '#cf9f89', icon: '✹' },
  magic: { name: '마법', label: '마법 · 잭팟', color: '#ab93a3', icon: '✧' },
  relic: { name: '유물', label: '유물 덱', color: '#dda765', icon: '▣' },
  hybrid: { name: '핀볼', label: '핀볼 · 게이트', color: '#9dbfa6', icon: '◇' }
};

// 노드 배치 — 6개 레인. (col, row)을 픽셀 보드 좌표로 바꾼다.
const LANE_Y = {
  relic: [0.02],
  gear: [0.21],
  supply: [0.39],
  hybrid: [0.57],
  gimmick: [0.75],
  magic: [0.93]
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
  { id: 'gear_tweezers', name: '정밀 핀셋', tier: 1, cost: 84, req: ['core_seed'], icon: '✂', c: 0, r: 0, cols: 10, effects: { gearLevel: 2 },
    desc: '나무 젓가락을 정밀 핀셋으로 바꾼다. 사거리 +28%, 한 번에 4알, 연사가 빨라진다.', flavor: 'equipment evolves' },
  { id: 'gear_grip', name: '손아귀 강화', tier: 2, cost: 1000, req: ['gear_tweezers'], icon: '⌇', c: 1, r: 0, cols: 10, effects: { gearRadiusMul: 0.14, flickPower: 0.15 },
    desc: '장비 반경 +14%, 스치는 힘 +15%. 손끝이 닿는 범위가 눈에 띄게 넓어진다.' },
  { id: 'gear_spatula', name: '자석 주걱', tier: 3, cost: 1000, req: ['gear_grip'], icon: '⌒', c: 2, r: 0, cols: 10, effects: { gearLevel: 3 },
    desc: '자석 주걱으로 진화. 끌어당겨 스치면 한 번에 6알. 방향은 아직 직접 맞혀야 한다.' },
  { id: 'gear_rhythm', name: '손놀림 리듬', tier: 4, cost: 5800, req: ['gear_spatula'], icon: '⇉', c: 3, r: 0, cols: 10, effects: { gearRateAdd: 3, flickCount: 1 },
    desc: '초당 스치기 +3회, 보내는 알 +1. 같은 손놀림에 더 많은 알이 날아간다.' },
  { id: 'gear_tongs', name: '소용돌이 집게', tier: 5, cost: 6000, req: ['gear_rhythm'], icon: '⋈', c: 4, r: 0, cols: 10, effects: { gearLevel: 4 },
    desc: '소용돌이 집게로 진화. 이 단계부터 자동 선별 해금 — 스치기만 하면 각자 자기 그릇으로. 집게 회오리도 그대로.' },
  { id: 'gear_precision', name: '결정타 손끝', tier: 6, cost: 60000, req: ['gear_tongs'], icon: '✸', c: 5, r: 0, cols: 10, effects: { gearCrit: 0.08, gearCritMult: 0.9 },
    desc: '결정타 확률 +8%, 결정타 배율 +0.9. 손끝이 닿는 순간 숫자가 터진다.' },
  { id: 'gear_tempo', name: '폭주 손놀림', tier: 7, cost: 62000, req: ['gear_precision'], icon: '⇶', c: 6, r: 0, cols: 10, effects: { gearRateAdd: 5, gearRadiusMul: 0.1 },
    desc: '초당 액션 +5회, 반경 +10%. 장비가 손을 앞질러 나간다.' },
  { id: 'gear_sweeper', name: '보텍스 스위퍼', tier: 8, cost: 70000, req: ['gear_tempo'], icon: '✺', c: 7, r: 0, cols: 10, effects: { gearLevel: 5 },
    desc: '보텍스 스위퍼로 진화. 자동 선별 유지 — 거대 회오리와 잔상이 테이블을 통째로 쓸어 담는다.' },
  { id: 'gear_prism', name: '프리즘 음파 정렬기', tier: 9, cost: 700000, req: ['gear_sweeper'], icon: '◭', c: 8, r: 0, cols: 10, effects: { gearLevel: 6, sonicCd: -0.6 },
    desc: '최종 진화. 자동 선별 유지 — 프리즘 음파가 한 색을 통째로 정렬한다. 음파 주기 −0.6초.' },
  { id: 'gear_sonic', name: '음파 공명', tier: 10, cost: 720000, req: ['gear_prism'], icon: '≋', c: 9, r: 0, cols: 10, effects: { sonicCd: -0.9, sonicPower: 26, gearRateAdd: 4 },
    desc: '음파 주기 −0.9초, 음파가 한 번에 26알 더 정렬한다. 테이블이 파도처럼 물든다.' }
], 'gear');

const SUPPLY_NODES = lane([
  { id: 'sup_rate1', name: '공급 슈트 가동', tier: 1, cost: 720, req: ['core_seed'], icon: '⇊', c: 0, r: 0, cols: 7, effects: { supplyRate: 1.2 },
    desc: '상단 슈트가 초당 1.2알을 더 토해 낸다. 2.8 → 4.0알/초.' },
  { id: 'sup_rate2', name: '대량 공급', tier: 2, cost: 2900, req: ['sup_rate1'], icon: '⇊', c: 1, r: 0, cols: 7, effects: { supplyRate: 2.4, supplyBurst: 2 },
    desc: '공급 +2.4알/초, 슈트 버스트 +2알. 빠르게 치울수록 더 쏟아진다.' },
  { id: 'sup_chute1', name: '두 번째 슈트', tier: 3, cost: 350000, req: ['sup_rate2'], icon: '⌄', c: 2, r: 0, cols: 7, effects: { supplyChutes: 1, supplyMul: 0.5 },
    desc: '상단에 슈트가 하나 더 생기고 공급이 ×1.5. 두 방향에서 콩알이 쏟아진다.' },
  { id: 'sup_time1', name: '시간 연장 I', tier: 2, cost: 1000, req: ['sup_rate1'], icon: '⌛', c: 3, r: 0, cols: 7, effects: { timeAdd: 4 },
    desc: '런 제한 시간 +4초. 29초 런이 시작된다.' },
  { id: 'stage2', name: '보석 공방 개방', tier: 2, cost: 1000, req: ['sup_rate1'], icon: '♦', c: 4, r: 0, cols: 7, effects: { stageMax: 2 },
    desc: '청보리와 원석이 굴러다니는 두 번째 테이블을 연다.' },
  { id: 'stage3', name: '연금술 선반 개방', tier: 4, cost: 19000, req: ['stage2'], icon: '⚗', c: 5, r: 0, cols: 7, effects: { stageMax: 3 },
    desc: '보라밀과 공명 크리스탈의 세 번째 테이블을 연다.' },
  { id: 'sup_rate3', name: '공급 가속', tier: 6, cost: 890000, req: ['sup_chute1'], icon: '⇊', c: 6, r: 0, cols: 7, effects: { supplyMul: 0.7, supplyBurst: 3 },
    desc: '공급 ×1.7, 버스트 +3알. 손이 바빠질수록 테이블이 끓는다.' },

  { id: 'stage4', name: '수정 성운 개방', tier: 7, cost: 72000, req: ['stage3'], icon: '❄', c: 0, r: 1, cols: 7, effects: { stageMax: 4 },
    desc: '별가루가 흐르는 네 번째 테이블을 연다.' },
  { id: 'sup_burst1', name: '슈트 과부하', tier: 5, cost: 17000, req: ['sup_rate2'], icon: '⇊', c: 1, r: 1, cols: 7, effects: { supplyBurst: 3, supplyRate: 0.8 },
    desc: '슈트 버스트 +3알, 공급 +0.8알/초. 한 번에 우르르 쏟아진다.' },
  { id: 'sup_time2', name: '시간 연장 II', tier: 6, cost: 4900000, req: ['sup_time1'], icon: '⧗', c: 2, r: 1, cols: 7, effects: { timeAdd: 5 },
    desc: '런 제한 시간 +5초. 34초 런.' },
  { id: 'stage5', name: '은하수 대혼돈 개방', tier: 9, cost: 740000, req: ['stage4'], icon: '🌌', c: 3, r: 1, cols: 7, effects: { stageMax: 5 },
    desc: '다섯 빛이 뒤섞인 마지막 테이블. 물량과 가치가 폭발한다.' },
  { id: 'sup_chute2', name: '세 번째 슈트', tier: 8, cost: 4800000, req: ['sup_rate3'], icon: '⌄', c: 4, r: 1, cols: 7, effects: { supplyChutes: 1, supplyMul: 0.7 },
    desc: '세 번째 슈트와 공급 ×1.7. 세 방향에서 콩알이 쏟아져 테이블이 비지 않는다.' },
  { id: 'sup_time3', name: '시간 연장 III', tier: 9, cost: 5000000, req: ['sup_time2'], icon: '⌛', c: 5, r: 1, cols: 7, effects: { timeAdd: 6 },
    desc: '런 제한 시간 +6초. 40초 런.' },
  { id: 'sup_belt', name: '무한 벨트', tier: 10, cost: 7200000, req: ['sup_chute2'], icon: '∞', c: 6, r: 1, cols: 7, effects: { supplyMul: 1.0, supplyBurst: 4, supplyFloor: 0.3 },
    desc: '공급 ×2.0, 버스트 +4알, 테이블 최소량 +30%. 슈트가 멈추지 않는다 — 폭포 완성.' }
], 'supply');

const GIMMICK_NODES = lane([
  { id: 'gim_hourglass1', name: '시간 모래시계 콩', tier: 1, cost: 1000, req: ['core_seed'], icon: '⌛', c: 0, r: 0, cols: 7, effects: { hourglass: 0.008, hourglassTime: 1.2 },
    desc: '분류하면 남은 시간 +1.2초. 기믹 콩알이 테이블에 섞여 나오기 시작한다.' },
  { id: 'gim_hourglass2', name: '모래시계 강화', tier: 3, cost: 18000, req: ['gim_hourglass1'], icon: '⏳', c: 1, r: 0, cols: 7, effects: { hourglass: 0.005, hourglassTime: 1.3 },
    desc: '모래시계 출현 +0.5%, 연장 +1.3초. 시간이 남아 도는 런이 된다.' },
  { id: 'gim_split1', name: '분열 콩', tier: 4, cost: 52000, req: ['gim_hourglass2'], icon: '❉', c: 2, r: 0, cols: 7, effects: { split: 0.005, splitCount: 2 },
    desc: '그릇에 들어가면 작은 콩 2알로 쪼개져 줄줄이 잭팟 게이지를 채운다.' },
  { id: 'gim_split2', name: '분열 증식', tier: 6, cost: 5200000, req: ['gim_split1'], icon: '✺', c: 3, r: 0, cols: 7, effects: { split: 0.004, splitCount: 2, jackpotFill: 0.12 },
    desc: '분열 4알, 잭팟 게이지 +12%. 한 알이 그릇을 넘치게 만든다.' },
  { id: 'gim_gold1', name: '황금 콩', tier: 1, cost: 1000, req: ['core_seed'], icon: '✦', c: 4, r: 0, cols: 7, effects: { gold: 0.008 },
    desc: '황금 콩이 섞여 나온다. 가치는 3배, 콤보도 더 쌓인다.' },
  { id: 'gim_gold2', name: '황금비', tier: 3, cost: 58000, req: ['gim_gold1'], icon: '✧', c: 5, r: 0, cols: 7, effects: { gold: 0.006, goldMult: 2 },
    desc: '황금 출현 +0.6%, 가치 ×5. 테이블에 금빛이 흐른다.' },
  { id: 'gim_resonance', name: '기믹 공명', tier: 8, cost: 14000000, req: ['gim_split2'], icon: '❖', c: 6, r: 0, cols: 7, effects: { gimmickMul: 0.5, hourglassTime: 0.4, splitCount: 1 },
    desc: '모든 기믹 콩알 출현 +50%, 모래시계 +0.4초, 분열 +1알. 기믹이 런을 지배한다.' },

  { id: 'gim_magnet1', name: '자석 동색 콩', tier: 2, cost: 1000, req: ['core_seed'], icon: '⊹', c: 0, r: 1, cols: 7, effects: { magnet: 0.005, magnetRadius: 150 },
    desc: '분류되면 주변 같은 색 콩을 한꺼번에 빨아들여 줄줄이 그릇으로 보낸다.' },
  { id: 'gim_magnet2', name: '자석 공명', tier: 4, cost: 210000, req: ['gim_magnet1'], icon: '⊗', c: 1, r: 1, cols: 7, effects: { magnet: 0.004, magnetRadius: 70 },
    desc: '자석 반경 +70, 출현 +0.4%. 화면 절반이 같은 색으로 빨려 든다.' },
  { id: 'gim_bomb1', name: '연쇄 폭탄 콩', tier: 3, cost: 3600, req: ['gim_magnet1'], icon: '✹', c: 2, r: 1, cols: 7, effects: { bomb: 0.004, bombRadius: 130 },
    desc: '터지면서 주변 콩을 색깔별 그릇으로 튕겨 보내고 원석을 부순다.' },
  { id: 'gim_bomb2', name: '폭탄 증폭', tier: 5, cost: 370000, req: ['gim_bomb1'], icon: '☄', c: 3, r: 1, cols: 7, effects: { bomb: 0.003, bombRadius: 40, bombBoss: 1 },
    desc: '폭발 반경 +40, 출현 +0.3%, 대왕 결정체 피해 +8. 폭탄이 판을 뒤집는다.' },
  { id: 'gim_stone1', name: '반동석', tier: 4, cost: 6800000, req: ['gim_bomb1'], icon: '⬢', c: 4, r: 1, cols: 7, effects: { stone: 0.003 },
    desc: '그릇에 안 들어가는 돌멩이가 섞여 나온다. 때리거나 폭발에 휘말리면 황금으로 갈라진다.' },
  { id: 'gim_stone2', name: '반동석 역이용', tier: 6, cost: 7000000, req: ['gim_stone1'], icon: '⬣', c: 5, r: 1, cols: 7, effects: { stone: 0.002, stoneYield: 2 },
    desc: '반동석 출현 +0.2%, 갈라질 때 황금 콩 +2알. 훼방꾼이 보물이 된다.' },
  { id: 'gim_core', name: '기믹 코어', tier: 9, cost: 9400000, req: ['gim_stone2'], icon: '🎲', c: 6, r: 1, cols: 7, effects: { gimmickMul: 0.3, magnetRadius: 60, bombRadius: 40, stoneYield: 1 },
    desc: '모든 기믹 +30%, 자석·폭탄 반경 +, 반동석 황금 +1. 콩알 하나하나가 사건이 된다.' }
], 'gimmick');

const MAGIC_NODES = lane([
  { id: 'shock1', name: '충격파', tier: 1, cost: 1000, req: ['core_seed'], icon: '◎', c: 0, r: 0, cols: 8, effects: { shockUnlock: true, shockRadius: 0.3, shockCd: -1.0 },
    desc: '클릭·Space로 충격파를 쏜다. 반경 안 알갱이를 쓸어 보내고 원석을 부순다.' },
  { id: 'shock2', name: '충격파 증폭', tier: 3, cost: 240000, req: ['shock1'], icon: '◉', c: 1, r: 0, cols: 8, effects: { shockRadius: 0.5, shockCd: -1.6 },
    desc: '충격파 반경 +50%, 쿨다운 −1.6초. 파편이 사방으로 튄다.' },
  { id: 'echo1', name: '잔상 회오리', tier: 2, cost: 3400, req: ['shock1'], icon: '⌁', c: 2, r: 0, cols: 8, effects: { echo: 1 },
    desc: '지나간 자리에 2초간 미니 회오리가 남아 잔챙이를 빨아들인다.' },
  { id: 'echo2', name: '잔상 강화', tier: 4, cost: 54000, req: ['echo1'], icon: '⌇', c: 3, r: 0, cols: 8, effects: { echo: 2, echoDur: 1, echoStrength: 0.3 },
    desc: '잔상이 3초로 늘고 2개까지 겹친다. 쓸고 간 길이 스스로 분류한다.' },
  { id: 'spark1', name: '연쇄 스파크', tier: 5, cost: 64000, req: ['echo2'], icon: 'ϟ', c: 4, r: 0, cols: 8, effects: { spark: 0.18, sparkChain: 3 },
    desc: '착지할 때 18% 확률로 같은 색 근처 알갱이에 스파크가 튄다.' },
  { id: 'spark2', name: '스파크 증폭', tier: 6, cost: 66000, req: ['spark1'], icon: 'ϟ', c: 5, r: 0, cols: 8, effects: { spark: 0.12, sparkChain: 4, sparkDepth: 1 },
    desc: '발동 30%, 연쇄 4알까지. 스파크가 스파크를 부른다.' },
  { id: 'fever1', name: '피버 오버드라이브', tier: 7, cost: 68000, req: ['spark2'], icon: '♨', c: 6, r: 0, cols: 8, effects: { fever: 1 },
    desc: '콤보 게이지가 차면 피버: 시간 정지 + 전 범위 흡입 + ×3 배율.' },
  { id: 'fever2', name: '피버 연장', tier: 8, cost: 810000, req: ['fever1'], icon: '☄', c: 7, r: 0, cols: 8, effects: { feverDur: 2.6, feverMult: 1 },
    desc: '피버 3.4→6초, 배율 ×2→×3. 시간이 멈춘 채 테이블이 쓸린다.' },

  { id: 'jackpot1', name: '그릇 세공', tier: 2, cost: 3500, req: ['core_seed'], icon: '◈', c: 0, r: 1, cols: 8, effects: { bowlGoalMul: 0.88 },
    desc: '그릇 목표 −12%. 잭팟이 더 자주 터진다.' },
  { id: 'jackpot2', name: '잭팟 공명', tier: 6, cost: 400000, req: ['jackpot1'], icon: '✹', c: 1, r: 1, cols: 8, effects: { jackpotMax: 0.6, jackpotChain: 10, jackpotMult: 0.1 },
    desc: '잭팟 배율 상한 +0.6, 연쇄 +10알. 그릇이 넘칠 때마다 판이 뒤집힌다.' },
  { id: 'spirit1', name: '자율 정령', tier: 1, cost: 14000, req: ['core_seed'], icon: '❋', c: 2, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '테이블을 떠도는 미니 회오리 정령 1기를 부른다.' },
  { id: 'spirit2', name: '정령 소환 II', tier: 3, cost: 56000, req: ['spirit1'], icon: '❊', c: 3, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '정령이 한 마리 더. 둘이서 반씩 나눠 쓸어 담는다.' },
  { id: 'spirit3', name: '정령 소환 III', tier: 5, cost: 340000, req: ['spirit2'], icon: '✽', c: 4, r: 1, cols: 8, effects: { spirits: 1 },
    desc: '정령 3기. 테이블 곳곳이 동시에 쓸린다.' },
  { id: 'spirit4', name: '정령 소환 IV', tier: 7, cost: 6400000, req: ['spirit3'], icon: '✺', c: 5, r: 1, cols: 8, effects: { spirits: 2 },
    desc: '정령 5기. 손이 닿지 않는 구석까지 알아서 정리된다.' },
  { id: 'beacon1', name: '중력 비콘', tier: 4, cost: 360000, req: ['spirit2'], icon: '⊙', c: 6, r: 1, cols: 8, effects: { beacon: 8 },
    desc: '8초마다 비콘이 솟아 주변 알갱이를 대량 흡수해 나눠 보낸다.' },
  { id: 'beacon2', name: '비콘 강화', tier: 6, cost: 6600000, req: ['beacon1'], icon: '◉', c: 7, r: 1, cols: 8, effects: { beaconMul: 0.69, beaconRadius: 0.25 },
    desc: '비콘 주기 8→5.5초, 반경 +25%. 테이블이 스스로 출렁인다.' }
], 'magic');

export const RELIC_NODES = lane([
  { id: 'val1', name: '결정의 눈', tier: 1, cost: 740, req: ['core_seed'], icon: '◈', c: 0, r: 0, cols: 8, effects: { valueMul: 0.4 },
    desc: '모든 알갱이 가치 +40%. 십 단위 점수가 처음으로 세 자리가 된다.' },
  { id: 'val2', name: '값진 손길', tier: 3, cost: 31000, req: ['val1'], icon: '◆', c: 1, r: 0, cols: 8, effects: { valueMul: 0.6 },
    desc: '모든 알갱이 가치 +45%. 유물 배율과 곱해진다.' },
  { id: 'relic_slot1', name: '유물 진열장', tier: 2, cost: 3000, req: ['core_seed'], icon: '▣', c: 2, r: 0, cols: 8, effects: { relicSlots: 4 },
    desc: '유물 슬롯 3 → 4칸. 유물이 하나 더 곱해진다.' },
  { id: 'val3', name: '황금 눈금', tier: 6, cost: 4700000, req: ['val2'], icon: '❖', c: 3, r: 0, cols: 8, effects: { valueMul: 0.6 },
    desc: '모든 알갱이 가치 +60%. 알 하나가 만 단위가 된다.' },
  { id: 'relic_draw', name: '넓은 초대', tier: 5, cost: 510000, req: ['relic_slot1'], icon: '❑', c: 4, r: 0, cols: 8, effects: { relicDraw: 1 },
    desc: '런이 끝나면 유물을 3장이 아니라 4장 중에서 고른다.' },
  { id: 'relic_slot2', name: '유물 보고', tier: 8, cost: 14000000, req: ['relic_draw'], icon: '▥', c: 5, r: 0, cols: 8, effects: { relicSlots: 5 },
    desc: '유물 슬롯 4 → 5칸. 최대 다섯 장의 시너지가 곱해진다.' },
  { id: 'taja', name: '타짜의 손', tier: 9, cost: 14000000, req: ['relic_slot2'], icon: '☘', c: 6, r: 0, cols: 8, effects: { rouletteLuck: true },
    desc: '정산 룰렛 확률 상향 — 잭팟 6→12%, 더블 16→24%, 꽝 30→20%.' },
  { id: 'val4', name: '카오스 원석', tier: 10, cost: 14000000, req: ['val3'], icon: '✵', c: 7, r: 0, cols: 8, effects: { valueMul: 1.2 },
    desc: '모든 알갱이 가치 +120%. 후반 점수 폭포의 마지막 곱셈.' }
], 'relic');

export const HYBRID_NODES = lane([
  { id: 'pinball_b', name: '분열 범퍼', tier: 2, cost: 960, req: ['core_seed'], icon: '◇', c: 0, r: 0, cols: 7, effects: { pinballCount: 2 },
    desc: '테이블에 분열 범퍼 2개. 맞은 콩알이 두 갈래로 쪼개진다.' },
  { id: 'pinball_power', name: '분열 강화', tier: 3, cost: 1000, req: ['pinball_b'], icon: '◈', c: 1, r: 0, cols: 7, effects: { pinballSplit: 1 },
    desc: '범퍼에 맞은 콩알이 3개로 갈라진다.' },
  { id: 'gate1', name: '배율 게이트 ×2', tier: 3, cost: 990, req: ['core_seed'], icon: '▤', c: 2, r: 0, cols: 7, effects: { gateCount: 1 },
    desc: '그릇 줄 위를 왕복하는 ×2 게이트가 열린다. 통과한 알은 ×2.' },
  { id: 'pinball_c', name: '범퍼 군단', tier: 5, cost: 190000, req: ['pinball_power'], icon: '❖', c: 3, r: 0, cols: 7, effects: { pinballCount: 4 },
    desc: '분열 범퍼 4개. 테이블 곳곳에서 콩알이 쪼개진다.' },
  { id: 'gate2', name: '배율 게이트 ×3', tier: 5, cost: 23000, req: ['gate1'], icon: '▥', c: 4, r: 0, cols: 7, effects: { gateCount: 2 },
    desc: '×3 게이트가 추가된다. 두 줄이 교차하며 배율이 겹친다.' },
  { id: 'pinball_power2', name: '초전도 분열', tier: 8, cost: 2100000, req: ['pinball_c'], icon: '✺', c: 5, r: 0, cols: 7, effects: { pinballSplit: 2 },
    desc: '범퍼에 맞은 콩알이 4개로 갈라진다. 한 알이 무더기가 된다.' },
  { id: 'gate3', name: '배율 게이트 ×5', tier: 9, cost: 3100000, req: ['gate2'], icon: '▦', c: 6, r: 0, cols: 7, effects: { gateCount: 3 },
    desc: '×5 게이트까지. 세 줄이 겹치면 알 하나가 ×30이 된다.' }
], 'hybrid');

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
  ...MAGIC_NODES,
  ...RELIC_NODES,
  ...HYBRID_NODES
];

export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));

// ═══════════════════════ v17 · 노드 한 줄 키워드
// 별자리 화면은 설명문을 지운다. 아이콘 + 이 키워드(10자 이내)만 남긴다.
const NODE_KEY = {
  core_seed: '시작',
  gear_tweezers: '핀셋 진화', gear_grip: '사거리 +14%', gear_spatula: '자석 주걱',
  gear_rhythm: '연사 +3', gear_tongs: '자동 분류', gear_precision: '결정타 +8%',
  gear_tempo: '연사 +5', gear_sweeper: '회오리 확대', gear_prism: '음파 정렬', gear_sonic: '음파 강화',
  sup_rate1: '무더기 +1.2', sup_rate2: '무더기 +2.4', sup_chute1: '자동 슈트',
  sup_time1: '시간 +4초', stage2: '테이블 2', stage3: '테이블 3', sup_rate3: '무더기 ×1.7',
  stage4: '테이블 4', sup_burst1: '무더기 +3', sup_time2: '시간 +5초', stage5: '테이블 5',
  sup_chute2: '슈트 +1', sup_time3: '시간 +6초', sup_belt: '무더기 ×2',
  gim_hourglass1: '시간 콩', gim_hourglass2: '시간 +1.3초', gim_split1: '분열 콩',
  gim_split2: '분열 +2', gim_gold1: '황금 콩', gim_gold2: '황금 ×5', gim_resonance: '기믹 +50%',
  gim_magnet1: '자석 콩', gim_magnet2: '자석 +70', gim_bomb1: '폭탄 콩', gim_bomb2: '폭탄 +40',
  gim_stone1: '반동석', gim_stone2: '반동석 +2', gim_core: '기믹 +30%',
  shock1: '충격파', shock2: '충격파 +50%', echo1: '잔상 회오리', echo2: '잔상 +1',
  spark1: '스파크 18%', spark2: '스파크 30%', fever1: '피버', fever2: '피버 +2.6초',
  jackpot1: '그릇 −12%', jackpot2: '잭팟 +0.6', spirit1: '정령 +1', spirit2: '정령 +1',
  spirit3: '정령 +1', spirit4: '정령 +2', beacon1: '비콘 8초', beacon2: '비콘 5.5초',
  val1: '가치 +40%', val2: '가치 +45%', relic_slot1: '유물 +1칠', val3: '가치 +60%',
  relic_draw: '유물 4장', relic_slot2: '유물 +1칠', taja: '룰렛 확률↑', val4: '가치 +120%',
  pinball_b: '분열 범퍼 2', pinball_power: '분열 +1', gate1: '×2 게이트',
  pinball_c: '분열 범퍼 4', gate2: '×3 게이트', pinball_power2: '분열 +2', gate3: '×5 게이트'
};
for (const n of NODES) n.key = NODE_KEY[n.id] || n.name;

// ═══════════════════════ v17 · 초반 가격
// 첫 판(25초)을 끝내면 바로 2~3개를 찍을 수 있게 초반 새싹 노드는 15 / 25 / 40.
// 후반 노드는 기존 곡선을 그대로 쓴다(전체 2시간 분량 유지).
export const COST_SCALE = 1.0;
const COST_OVERRIDE = { gear_tweezers: 15, sup_rate1: 25, val1: 40 };

export function nodeCost(node) {
  if (!node) return 0;
  const o = COST_OVERRIDE[node.id];
  if (o != null) return o;
  if (!node.cost) return 0;
  return Math.max(5, Math.round(node.cost * COST_SCALE));
}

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
    flickCount: 1,
    flickPower: 1,
    gearCrit: 0.03,
    gearCritMult: 1.9,
    sonicCd: 4.6,
    sonicPower: 24,
    // 공급
    supplyRate: SUPPLY.baseRate,
    supplyMul: 1,
    supplyBurst: 0,
    supplyChutes: 0,
    supplyFloor: 0,
    // v16 하이브리드(유물 · 핀볼 · 게이트 · 룰렛)
    relicSlots: RELIC_SLOTS_BASE,
    relicDraw: 0,
    pinballCount: PINBALL.baseCount,
    pinballSplit: PINBALL.splitBase,
    gateCount: 0,
    gateMultAdd: 0,
    rouletteLuck: false,
    goldSplit: 0,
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
    comboCap: COMBO.tiers.length - 1,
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
    if (e.supplyMul) fx.supplyMul *= (1 + e.supplyMul);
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
    // v16 하이브리드
    if (e.relicSlots) fx.relicSlots = Math.max(fx.relicSlots, e.relicSlots);
    if (e.relicDraw) fx.relicDraw += e.relicDraw;
    if (e.pinballCount) fx.pinballCount = Math.max(fx.pinballCount, e.pinballCount);
    if (e.pinballSplit) fx.pinballSplit += e.pinballSplit;
    if (e.gateCount) fx.gateCount = Math.max(fx.gateCount, e.gateCount);
    if (e.gateMultAdd) fx.gateMultAdd += e.gateMultAdd;
    if (e.rouletteLuck) fx.rouletteLuck = true;
    if (e.goldSplit) fx.goldSplit += e.goldSplit;
  }
  // 공급은 (기본 + 절대 노드) × 배율 노드로 마무리한다 — 후반 '폭포'의 식.
  fx.supplyRate = Math.max(0.2, fx.supplyRate * (fx.supplyMul || 1));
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
  if ((mana || 0) < nodeCost(node)) return { ok: false, reason: 'mana' };
  return { ok: true, reason: '' };
}

export function availableNodes(owned) {
  const set = ownedSet(owned);
  return NODES.filter((n) => !set.has(n.id) && isUnlocked(n, set));
}

export function totalTreeCost() {
  return NODES.reduce((s, n) => s + nodeCost(n), 0);
}

// ─────────────────────────────────────────────────────────────── 등급/포맷
// v15.2 — 등급 기준점(par)은 스테이지별 상수다.
// 2시간 시뮬레이션에서 그 스테이지를 도는 동안의 '평균 런 점수 ÷ 0.62'로 잡았다
// (평균적인 런 = A, 잘 풀린 런 = S, 최고 기록 = SS). 자동화 성장률이 식으로 잡히지 않기 때문.
export function stagePar(stage) {
  const st = stage || STAGES[0];
  if (st.par) return st.par;
  const avg = st.mix.reduce((s, w, i) => s + w * COLORS[i % COLORS.length].value, 0) / (st.mix.reduce((a, b) => a + b, 0) || 1);
  return st.drop * avg * st.valueMul * 16;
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

// 웨이브 목표(알). v17 — 무더기로 깔리는 양에 맞춰 "한 웨이브 = 무더기 하나"로 잡는다.
export function waveGoal(wave, stage, supplyRate) {
  const st = stage || STAGES[0];
  void supplyRate;
  const base = Math.max(10, st.drop * 0.9);
  return Math.round(base * (1 + Math.pow(1.18, Math.max(0, wave - 1)) * 0.45));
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
