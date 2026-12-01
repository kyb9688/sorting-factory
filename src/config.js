// 쓱싹 분류대 — data definitions for the top-down tabletop sorting game.
// Every tunable lives here: material feel, table themes, stage batches, tools, devices.

export const MATERIALS = {
  lentil: {
    id: 'lentil', name: { kr: '렌틸콩', en: 'Lentils' }, short: { kr: '렌틸콩', en: 'LENTILS' },
    r: 6.4, mass: 1.0, value: 12, friction: 0.20, restitution: 0.05, shape: 'disc',
    pal: { hi: '#f7c078', mid: '#d2803a', lo: '#8a4a17', rim: '#5c2c0d', shine: '#ffe7bd' }
  },
  rice: {
    id: 'rice', name: { kr: '백미', en: 'White Rice' }, short: { kr: '백미', en: 'RICE' },
    r: 4.2, mass: 0.38, value: 9, friction: 0.18, restitution: 0.04, shape: 'rice',
    pal: { hi: '#ffffff', mid: '#f4ecdb', lo: '#cfc2a8', rim: '#a3957c', shine: '#ffffff' }
  },
  coffee: {
    id: 'coffee', name: { kr: '커피 원두', en: 'Coffee Beans' }, short: { kr: '원두', en: 'BEAN' },
    r: 7.2, mass: 1.15, value: 32, friction: 0.26, restitution: 0.05, shape: 'bean',
    pal: { hi: '#a86c42', mid: '#63381d', lo: '#34190a', rim: '#1d0e05', shine: '#c08a5c' }
  },
  millet: {
    id: 'millet', name: { kr: '좁쌀', en: 'Millet' }, short: { kr: '좁쌀', en: 'MILLET' },
    r: 3.0, mass: 0.16, value: 15, friction: 0.16, restitution: 0.06, shape: 'dot',
    pal: { hi: '#ffe89b', mid: '#e3bb5c', lo: '#b5842f', rim: '#7d5a1e', shine: '#fff6cf' }
  },
  sand: {
    id: 'sand', name: { kr: '검은 모래', en: 'Black Sand' }, short: { kr: '흑사', en: 'SAND' },
    r: 2.6, mass: 0.10, value: 20, friction: 0.20, restitution: 0.05, shape: 'chunk',
    pal: { hi: '#6b7079', mid: '#3a3e45', lo: '#1b1e23', rim: '#0b0c0e', shine: '#8b919a' }
  },
  burnt: {
    id: 'burnt', name: { kr: '탄 알갱이', en: 'Burnt Grains' }, short: { kr: '탄 알갱이', en: 'BURNT' },
    r: 5.2, mass: 0.55, value: 0, friction: 0.26, restitution: 0.05, shape: 'chunk',
    defect: true,
    pal: { hi: '#6a5f57', mid: '#332c26', lo: '#17120e', rim: '#0a0806', shine: '#8a7b6c' }
  },
  stone: {
    id: 'stone', name: { kr: '돌멩이', en: 'Pebbles' }, short: { kr: '돌멩이', en: 'STONE' },
    r: 7.4, mass: 2.4, value: 0, friction: 0.34, restitution: 0.03, shape: 'chunk',
    defect: true,
    pal: { hi: '#a9a49b', mid: '#736e66', lo: '#454039', rim: '#26221d', shine: '#cfc9bf' }
  },
  steel: {
    id: 'steel', name: { kr: '쇠구슬', en: 'Steel Balls' }, short: { kr: '쇠구슬', en: 'STEEL' },
    r: 7.0, mass: 2.7, value: 58, friction: 0.10, restitution: 0.16, shape: 'ball',
    magnetic: true, metal: true,
    pal: { hi: '#ffffff', mid: '#bcc6d0', lo: '#6b7681', rim: '#39414a', shine: '#ffffff' }
  },
  gravel: {
    id: 'gravel', name: { kr: '자갈', en: 'Gravel' }, short: { kr: '자갈', en: 'GRAVEL' },
    r: 8.6, mass: 1.9, value: 28, friction: 0.30, restitution: 0.04, shape: 'chunk',
    pal: { hi: '#b0aaa0', mid: '#7f7a72', lo: '#514e49', rim: '#33312e', shine: '#d3cec4' }
  },
  diamond: {
    id: 'diamond', name: { kr: '원석', en: 'Raw Gems' }, short: { kr: '원석', en: 'GEM' },
    r: 6.8, mass: 1.0, value: 250, friction: 0.22, restitution: 0.12, shape: 'gem',
    fragile: true, gem: true,
    pal: { hi: '#ffffff', mid: '#cdf3f6', lo: '#7fbbc7', rim: '#4d7f8d', shine: '#ffffff' }
  },
  gold: {
    id: 'gold', name: { kr: '황금 알갱이', en: 'Gold Nuggets' }, short: { kr: '금', en: 'GOLD' },
    r: 6.2, mass: 2.1, value: 160, friction: 0.24, restitution: 0.10, shape: 'nugget',
    gem: true,
    pal: { hi: '#fff6c4', mid: '#efc455', lo: '#b8841f', rim: '#7f570f', shine: '#fffceb' }
  },
  beadB: {
    id: 'beadB', name: { kr: '파랑 비즈', en: 'Blue Beads' }, short: { kr: '파랑', en: 'BLUE' },
    r: 6.4, mass: 0.6, value: 80, friction: 0.22, restitution: 0.14, shape: 'bead',
    pal: { hi: '#a9c8ff', mid: '#3f7cf0', lo: '#1c4699', rim: '#10295c', shine: '#e6f0ff' }
  },
  beadY: {
    id: 'beadY', name: { kr: '노랑 비즈', en: 'Yellow Beads' }, short: { kr: '노랑', en: 'YELLOW' },
    r: 6.4, mass: 0.6, value: 80, friction: 0.22, restitution: 0.14, shape: 'bead',
    pal: { hi: '#fff3b0', mid: '#f6c73f', lo: '#b78a12', rim: '#7b5a06', shine: '#fffbe0' }
  },
  beadC: {
    id: 'beadC', name: { kr: '코랄 비즈', en: 'Coral Beads' }, short: { kr: '코랄', en: 'CORAL' },
    r: 6.4, mass: 0.6, value: 80, friction: 0.22, restitution: 0.14, shape: 'bead',
    pal: { hi: '#ffc3b4', mid: '#f2795c', lo: '#ad3d24', rim: '#6f2211', shine: '#ffe9e2' }
  },
  beadM: {
    id: 'beadM', name: { kr: '민트 비즈', en: 'Mint Beads' }, short: { kr: '민트', en: 'MINT' },
    r: 6.4, mass: 0.6, value: 80, friction: 0.22, restitution: 0.14, shape: 'bead',
    pal: { hi: '#bdfff0', mid: '#4fd3b3', lo: '#1f8d75', rim: '#0f5847', shine: '#e8fffa' }
  },
  // ─── v3.0 신규 재질 6종 (Stage 6~8) ───
  hibiscus: {
    id: 'hibiscus', name: { kr: '히비스커스 꽃잎', en: 'Hibiscus Petals' }, short: { kr: '꽃잎', en: 'PETAL' },
    r: 6.8, mass: 0.24, value: 85, friction: 0.19, restitution: 0.08, shape: 'disc',
    pal: { hi: '#ff9ebb', mid: '#d9386b', lo: '#8c173d', rim: '#520a21', shine: '#ffd1df' }
  },
  matcha: {
    id: 'matcha', name: { kr: '말차 찻잎', en: 'Matcha Leaves' }, short: { kr: '찻잎', en: 'MATCHA' },
    r: 4.6, mass: 0.35, value: 65, friction: 0.22, restitution: 0.04, shape: 'rice',
    pal: { hi: '#b8e994', mid: '#6ab04c', lo: '#3c7a26', rim: '#204a12', shine: '#dff9cc' }
  },
  sapphire: {
    id: 'sapphire', name: { kr: '사파이어', en: 'Sapphire' }, short: { kr: '사파이어', en: 'SAPPHIRE' },
    r: 6.6, mass: 1.3, value: 380, friction: 0.18, restitution: 0.14, shape: 'gem',
    fragile: true, gem: true,
    pal: { hi: '#d6e9ff', mid: '#3b82f6', lo: '#1d4ed8', rim: '#1e3a8a', shine: '#ffffff' }
  },
  ruby: {
    id: 'ruby', name: { kr: '루비', en: 'Ruby' }, short: { kr: '루비', en: 'RUBY' },
    r: 6.6, mass: 1.3, value: 420, friction: 0.18, restitution: 0.14, shape: 'gem',
    fragile: true, gem: true,
    pal: { hi: '#ffd6e0', mid: '#ef4444', lo: '#b91c1c', rim: '#7f1d1d', shine: '#ffffff' }
  },
  silicon: {
    id: 'silicon', name: { kr: '실리콘 소자', en: 'Silicon Die' }, short: { kr: '웨이퍼', en: 'SILICON' },
    r: 5.8, mass: 0.85, value: 920, friction: 0.14, restitution: 0.12, shape: 'gem',
    pal: { hi: '#e2e8f0', mid: '#64748b', lo: '#334155', rim: '#0f172a', shine: '#f8fafc' }
  },
  goldchip: {
    id: 'goldchip', name: { kr: '금도금 나노칩', en: 'Gold Nanochip' }, short: { kr: '나노칩', en: 'NANO' },
    r: 6.0, mass: 1.4, value: 1350, friction: 0.16, restitution: 0.15, shape: 'nugget',
    magnetic: true, gem: true,
    pal: { hi: '#fef08a', mid: '#eab308', lo: '#a16207', rim: '#713f12', shine: '#ffffff' }
  }
};

// v11: 분류 방식(자유 브러시·V자·회오리·튕기기…)은 통째로 걷어냈다.
// 조작은 좌클릭 집기 / 우클릭 쓸기 둘뿐이고, 장비 6단계와 장치 4종이
// 그 둘을 각자 다른 손맛으로 확장한다 (장비 탭은 진화 트리 하나만 보여 준다).

// Golden variant: a rare grain worth x6 that twinkles.
export const GOLD_VARIANT = { valueMult: 6, chance: 0.012 };

// Purity bands that colour a bay. Below `contaminated` a batch is scrap.
export const PURITY = {
  contaminated: 0.75,   // < 75% : 오염 — 정산 불가(또는 거의 0)
  clean: 0.92,          // >= 92% : A 등급, bay border turns warm gold
  pure: 0.96            // >= 96% : S 등급
};

// A defect grain left inside a bay counts this much heavier than a wrong grain.
export const DEFECT_WEIGHT = 2.4;
// Reward for flicking a defect grain into the disposal bin.
export const DEFECT_BONUS = 120;
// Stage 3: a grain that went *through* the sieve and landed in its own tray is
// pre-separated by the tool itself, so it pays a little more and counts as a
// quick-sort. This is what makes the sieve a real sorting method, not decor.
export const SIEVE_BONUS = 1.22;
// Grains carried in by pinch and set down in the right bay earn a premium.
export const PRECISE_BONUS = 1.12;

// 연속(콤보) 정산 — v10: 게이지가 영원히 붙어 있지 않게 '유지 시간'을 둔다.
// A등급 이상 정산으로 연속이 오르면 hold초의 유지 시간이 붙고, 그 안에 다시
// A등급 정산을 못 하면 시간이 다 되는 순간 콤보가 스스로 식어 0으로 돌아간다.
export const COMBO = {
  hold: 45,          // seconds a streak stays alive after a qualifying cash-in
  warnAt: 8,         // last seconds: the meter flashes
  minStreak: 2       // the multiplier (and the meter) only shows from 2 in a row
};

export const FEVER = {
  duration: 15,          // seconds of Golden Fever
  goldBoost: 7,          // golden grain chance multiplier during fever
  streakSteps: [         // consecutive A-or-better cash-ins -> payout multiplier
    { at: 6, mult: 2.0 },
    { at: 4, mult: 1.5 },
    { at: 2, mult: 1.2 }
  ],
  chargePerCash: 0.36,   // fever meter gain per A-or-better cash-in
  chargeDecay: 0.18      // meter loss per missed (B-or-worse) cash-in
};

export const STAGES = [
  {
    id: 1, key: 's1', theme: 'slate',
    name: { kr: '렌틸콩 · 백미', en: 'Lentils & Rice' },
    goal: { kr: '젓가락으로 쓱싹, 무게로 나누기', en: 'Sweep with chopsticks, split by weight' },
    zones: [
      { mat: 'lentil', side: 'left', label: { kr: '렌틸콩', en: 'LENTILS' } },
      { mat: 'rice', side: 'right', label: { kr: '백미', en: 'RICE' } }
    ],
    batch: [['lentil', 7], ['rice', 11]],
    defects: 0.015,
    cap: 1.0, unlockCost: 0,
    gimmick: null,
    hint: '좌클릭: 콕 집기 · 우클릭 드래그: 쓸기 · Space: 정렬 파동 · 1~6: 장비 교체'
  },
  {
    id: 2, key: 's2', theme: 'walnut',
    name: { kr: '커피 원두 · 좁쌀', en: 'Beans & Millet' },
    goal: { kr: '크기 차이 — 진동 분리 바', en: 'Size difference — vibrating bar' },
    zones: [
      { mat: 'coffee', side: 'left', label: { kr: '원두', en: 'BEANS' } },
      { mat: 'millet', side: 'right', label: { kr: '좁쌀', en: 'MILLET' } }
    ],
    batch: [['coffee', 10], ['millet', 20]],
    defects: 0.018,
    cap: 1.15, unlockCost: 2200,
    gimmick: null,
    hint: '좁쌀이 훨씬 가볍습니다. 진동 선별 레일을 켜면 작은 좁쌀부터 실려 나갑니다.'
  },
  {
    id: 3, key: 's3', theme: 'steel',
    name: { kr: '검은 모래 · 쇠구슬', en: 'Black Sand & Steel' },
    goal: { kr: '체로 모래만 걸러내기', en: 'Sieve the sand through' },
    zones: [
      { mat: 'sand', side: 'left', label: { kr: '흑사', en: 'SAND' } },
      { mat: 'steel', side: 'right', label: { kr: '쇠구슬', en: 'STEEL' } }
    ],
    batch: [['sand', 24], ['steel', 16]],
    defects: 0.02,
    cap: 1.3, unlockCost: 36000,
    gimmick: { type: 'sieve' },
    hint: '체 위에 무리를 올리고 Space — 작은 모래만 아래 베이로 빠집니다. 파동도 함께 터집니다.'
  },
  {
    id: 4, key: 's4', theme: 'velvet',
    name: { kr: '자갈 · 원석 · 금', en: 'Gravel · Gems · Gold' },
    goal: { kr: '좁은 슬롯 입구로 한 알씩', en: 'Slot the grains in one at a time' },
    zones: [
      { mat: 'gravel', side: 'left', label: { kr: '자갈', en: 'GRAVEL' } },
      { mat: 'diamond', side: 'rt', label: { kr: '원석', en: 'GEMS' } },
      { mat: 'gold', side: 'rb', label: { kr: '금', en: 'GOLD' } }
    ],
    batch: [['gravel', 20], ['diamond', 16], ['gold', 5]],
    defects: 0.022,
    cap: 1.2, unlockCost: 215000,
    gimmick: { type: 'slots' },
    hint: '베이 입구가 좁은 슬롯입니다. 정확히 밀어 넣거나 집어서 내려놓으세요.'
  },
  {
    id: 5, key: 's5', theme: 'craft',
    name: { kr: '4색 공예 비즈', en: 'Four-Colour Craft Beads' },
    goal: { kr: '경사 홈으로 네 모서리에 굴리기', en: 'Roll beads down the grooves' },
    zones: [
      { mat: 'beadB', side: 'tl', label: { kr: '파랑', en: 'BLUE' } },
      { mat: 'beadY', side: 'tr', label: { kr: '노랑', en: 'YELLOW' } },
      { mat: 'beadC', side: 'bl', label: { kr: '코랄', en: 'CORAL' } },
      { mat: 'beadM', side: 'br', label: { kr: '민트', en: 'MINT' } }
    ],
    batch: [['beadB', 12], ['beadY', 12], ['beadC', 12], ['beadM', 12]],
    defects: 0.02,
    cap: 1.1, unlockCost: 1080000,
    gimmick: { type: 'rails' },
    hint: '홈에 비즈를 올리면 경사를 따라 모서리 베이로 굴러갑니다. 색을 가려 넣으세요.'
  },
  {
    id: 6, key: 's6', theme: 'bamboo_tea',
    name: { kr: '꽃잎 · 말차 공방', en: 'Tea & Petal Atelier' },
    goal: { kr: '정전기로 가벼운 꽃잎 끌어모으기', en: 'Charge the plate to pull light petals' },
    zones: [
      { mat: 'hibiscus', side: 'left', label: { kr: '꽃잎', en: 'PETAL' } },
      { mat: 'matcha', side: 'rt', label: { kr: '찻잎', en: 'MATCHA' } },
      { mat: 'lentil', side: 'rb', label: { kr: '렌틸', en: 'LENTIL' } }
    ],
    batch: [['hibiscus', 18], ['matcha', 24], ['lentil', 14]],
    defects: 0.024,
    cap: 1.15, unlockCost: 1350000,
    gimmick: { type: 'static' },
    hint: '판 위에서 Space를 누르면 정전기가 충전되고, 가벼운 꽃잎·찻잎이 판 쪽으로 빨려 옵니다.'
  },
  {
    id: 7, key: 's7', theme: 'velvet_jewel',
    name: { kr: '로열 보석 감별실', en: 'Royal Gem Vault' },
    goal: { kr: '다중 칸막이로 보석 무결점 분류', en: 'Sort rare gems between the dividers' },
    zones: [
      { mat: 'diamond', side: 'tl', label: { kr: '원석', en: 'DIAMOND' } },
      { mat: 'sapphire', side: 'tr', label: { kr: '사파이어', en: 'SAPPHIRE' } },
      { mat: 'ruby', side: 'bl', label: { kr: '루비', en: 'RUBY' } },
      { mat: 'gold', side: 'br', label: { kr: '황금', en: 'GOLD' } }
    ],
    batch: [['diamond', 14], ['sapphire', 14], ['ruby', 14], ['gold', 10]],
    defects: 0.025,
    cap: 1.1, unlockCost: 1875000,
    gimmick: { type: 'dividers' },
    hint: '모서리 사이 칸막이가 보석이 반대편으로 흘러가는 걸 막습니다. 모두 충격에 약합니다. 정전기 선별기로 한 종류씩 모아 보세요.'
  },
  {
    id: 8, key: 's8', theme: 'cleanroom',
    name: { kr: '나노칩 클린룸', en: 'Nanochip Cleanroom' },
    goal: { kr: '자석 스윕 — 자성 소자 최종 공정', en: 'Magnet sweep — final cleanroom process' },
    zones: [
      { mat: 'silicon', side: 'tl', label: { kr: '웨이퍼', en: 'SILICON' } },
      { mat: 'goldchip', side: 'tr', label: { kr: '나노칩', en: 'NANO' } },
      { mat: 'steel', side: 'bl', label: { kr: '쇠구슬', en: 'STEEL' } },
      { mat: 'beadB', side: 'br', label: { kr: '코어', en: 'CORE' } }
    ],
    batch: [['silicon', 16], ['goldchip', 12], ['steel', 15], ['beadB', 16]],
    defects: 0.028,
    cap: 1.2, unlockCost: 10000000,
    gimmick: { type: 'magnet' },
    hint: '젓가락이 자성을 띱니다. 쓸면 나노칩·쇠구슬이 따라붙어요. 로봇 팔과 정전기 선별기가 함께 일합니다.'
  }
];

// ─── 분류 장비 진화 트리 (v11) ─────────────────────────────────────────
// 한 자루의 젓가락이 돈을 모을수록 상위 장비로 '진화'한다. v11의 원칙:
//   ① 매 단계가 '이전 단계의 완전한 상위 호환'이다 — 집기 개수(pickup)는 절대
//      줄지 않고, 쓸기 힘(push)·쓸기 폭(sweepW)·집게 사거리(grab)도 줄지 않는다.
//   ② 단계마다 새 동작(verb)이 하나씩 붙어 손맛이 달라진다.
//      fx.magnet : 같은 종류를 커서 쪽으로 끌어당기는 배율 (프리즘 — v12에서 핀셋→6단계로 이동)
//      fx.precision : 초정밀 조준(집기 스냅 확대) + 집은 불량 1타 분쇄 (핀셋)
//      fx.heavy  : 블레이드가 알갱이를 싣고 가는 시간 (스크래퍼)
//      fx.gather : 쓸 때 앞쪽 무리를 한데 모으는 반경(px) — 스크래퍼의 '모아 담기'
//      fx.vacuum : 커서 주변 동종 알갱이를 빨아들이는 반경(px)
//      fx.split  : 커서 주변을 제 베이 방향으로 갈라 밀어내는 반경(px)
//   ③ 처리량 = pickup × (0.6 + push) × sweepW 가 단계마다 반드시 커진다 (QA 검증).
export const GEAR = [
  {
    id: 'wood', tier: 1, cost: 0,
    name: { kr: '나무 젓가락', en: 'Wooden Chopsticks' },
    short: { kr: '나무', en: 'WOOD' },
    desc: { kr: '한 알씩 콕 집어 옮기는 기본 장비 — 손맛과 ASMR의 기준점', en: 'The baseline: one grain at a time, a light sweep' },
    trait: { kr: '집기 1알 · 기본 쓸기', en: '1 grain per pinch · basic sweep' },
    look: 'wood', sound: 'wood',
    len: 168, gap: 17, thick: 2.9, push: 1.0, grab: 16, pickup: 1, sweepW: 1.0, blade: 0,
    verbs: { kr: '집기 · 쓸기', en: 'pick · sweep' }
  },
  {
    id: 'bamboo', tier: 2, cost: 300,
    name: { kr: '옻칠 대나무 젓가락', en: 'Lacquered Bamboo Chopsticks' },
    short: { kr: '대나무', en: 'BAMBOO' },
    desc: { kr: '그립 홈이 파인 넓은 몸체 — 쓸기 폭이 넓어지고 두 알씩 집힌다', en: 'Grip grooves: a wider sweep and two grains per pinch' },
    trait: { kr: '집기 2알 · 쓸기 폭 +18%', en: '2 grains per pinch · +18% sweep width' },
    look: 'bamboo', sound: 'bamboo',
    len: 192, gap: 26, thick: 4.0, push: 1.24, grab: 18, pickup: 2, sweepW: 1.18, glide: 1.22, blade: 0,
    verbs: { kr: '2알 집기 · 넓은 쓸기', en: '2-grain pinch · wider sweep' }
  },
  {
    id: 'titanium', tier: 3, cost: 6500,
    name: { kr: '정밀 티타늄 핀셋', en: 'Precision Titanium Tweezers' },
    short: { kr: '핀셋', en: 'TWEEZERS' },
    desc: { kr: '날렵한 메탈 핀셋 — 세 알을 한 번에, 집는 순간이 가장 빠르고, 집은 불량은 그 자리에서 으깨진다', en: 'Sharp metal tweezers: three grains, the fastest pinch, and defects crushed on the spot' },
    trait: { kr: '집기 3알 · 집게 속도 최고 · 초정밀 조준 · 불량 1타 분쇄', en: '3 grains · fastest pinch · pinpoint aim · one-tap defect crush' },
    look: 'titanium', sound: 'metal',
    len: 196, gap: 10, thick: 1.9, push: 1.28, grab: 26, pickup: 3, sweepW: 1.20, pinchSpeed: 34, blade: 0,
    // v12: 예전 핀셋의 '같은 종류를 2배 반경에서 자동 흡착'(fx.magnet 1.45)은
    // 사실상 자동 수거라 초중반 밸런스를 무너뜨렸다 — 그 옵션은 6단계 프리즘으로
    // 옮기고, 핀셋 자리에는 '초정밀 조준 + 불량 1타 분쇄'를 넣었다.
    fx: { precision: 1 },
    verbs: { kr: '빠른 3알 집기 · 초정밀 조준 · 불량 분쇄', en: 'fast 3-grain pinch · pinpoint aim · defect crush' }
  },
  {
    id: 'scraper', tier: 4, cost: 24000,
    name: { kr: '실리콘 와이드 스크래퍼', en: 'Silicone Wide Scraper' },
    short: { kr: '스크래퍼', en: 'SCRAPER' },
    desc: { kr: '넓은 블레이드 — 무더기를 통째로 밀어 모으고, 모인 무리를 네 알씩 담는다', en: 'Wide blade: shove a whole heap together, then carry four grains at once' },
    trait: { kr: '집기 4알 · 무더기 쓸기 · 모아 담기', en: '4 grains · whole-pile sweep · gather' },
    look: 'silicone', sound: 'silicone',
    len: 200, gap: 62, thick: 5.2, push: 1.9, grab: 27, pickup: 4, sweepW: 1.34, blade: 1,
    fx: { heavy: 0.55, gather: 150 },
    verbs: { kr: '무더기 쓸기 · 모아 담기(4알)', en: 'pile sweep · gather(4)' }
  },
  {
    id: 'vacuum', tier: 5, cost: 110000,
    name: { kr: '공압 진공 노즐', en: 'Pneumatic Vacuum Nozzle' },
    short: { kr: '진공', en: 'VACUUM' },
    desc: { kr: '노즐 흡입 링 — 커서 주변 같은 종류를 빨아들여 여섯 알까지 한 번에 옮긴다', en: 'Intake ring: sucks nearby same-kind grains in and carries six at once' },
    trait: { kr: '집기 6알 · 동종 흡입 · 조준만으로 정렬', en: '6 grains · same-kind intake · aim to sort' },
    look: 'vacuum', sound: 'air',
    len: 204, gap: 24, thick: 3.2, push: 1.98, grab: 28, pickup: 6, sweepW: 1.42, blade: 0,
    fx: { vacuum: 150, gather: 90 },
    verbs: { kr: '동종 흡입 · 6알 집기', en: 'same-kind intake · 6-grain pinch' }
  },
  {
    id: 'prism', tier: 6, cost: 520000,
    name: { kr: '프리즘 음파 정렬기', en: 'Prism Sonic Aligner' },
    short: { kr: '프리즘', en: 'PRISM' },
    desc: { kr: '빛나는 프리즘 링 — 한 번 훑으면 종류가 각자의 베이로 갈라지고 여덟 알까지 담긴다', en: 'Prism ring: one pass fans every kind toward its bay, eight grains per pinch' },
    trait: { kr: '집기 8알 · 음파 분리 · 자동 정렬', en: '8 grains · sonic split · auto alignment' },
    look: 'prism', sound: 'prism',
    len: 210, gap: 32, thick: 3.8, push: 2.10, grab: 30, pickup: 8, sweepW: 1.50, blade: 0,
    // v12: 핀셋에서 걷어낸 '동종 흡착'은 여기(6단계, ₩520,000)에서 돌아온다 —
    // 후반 장비의 넓은 흡착은 밸런스를 깨지 않고 '판을 정리하는 손맛'이 된다.
    fx: { split: 168, splitPush: 540, magnet: 1.22 },
    verbs: { kr: '음파 분리 · 8알 집기', en: 'sonic split · 8-grain pinch' }
  }
];

// Backwards-compatible alias: older modules/saves still say TOOLS.
export const TOOLS = GEAR;

// ─── 테이블 위 장치 4종 (v11 전면 재설계) ────────────────────────────────
// 네 장치는 '자동 분류'를 실제로 나눠 맡는다. 하나도 손으로 옮기는 일을
// 대신하지 않으면 장치일 이유가 없기 때문에, 각 장치는 자기 몫의 알갱이를
// 확실히 제 접시 쪽으로 보낸다.
//   blower   : 가벼운 알갱이·불량을 조준한 방향으로 불어 '떼어낸다'
//   vibrator : 테이블을 가로지르는 진동 컨베이어 — 뭉침을 풀고 작은 알갱이를
//              빠르게, 큰 알갱이를 느리게 실어 보내 크기로 갈라 놓는다
//   magnet   : 정전기 — 한 종류를 골라 그 알갱이만 제 접시로 끌어당긴다
//   robot    : 알갱이를 실제로 집어 제 접시에 옮겨 담는 자동 일꾼
export const DEVICES = {
  blower: {
    id: 'blower', unlockStage: 1, hotkey: 'Shift+1', hotkeyCode: 'Digit1',
    name: { kr: '송풍 노즐', en: 'Air Nozzle' },
    desc: { kr: '가벼운 알갱이와 불량을 조준한 방향으로 확실히 불어 분리한다', en: 'Blows light grains and defects away in the direction it points' },
    role: { kr: '가벼운 것만 떼어내기', en: 'peel off the light stuff' },
    icon: 'breeze',
    costs: [500, 6000, 18000, 54000], maxLevel: 4, w: 56, h: 30   // R1: 첫 장치 1,800→500 (Stage 01 5~6배치)
  },
  vibrator: {
    id: 'vibrator', unlockStage: 2, hotkey: 'Shift+2', hotkeyCode: 'Digit2',
    name: { kr: '진동 선별 레일', en: 'Vibrating Sort Rail' },
    desc: { kr: '테이블을 가로지르는 진동 레일 — 올라온 무리의 뭉침을 풀고, 작은 알갱이일수록 빠르게 제 접시 쪽으로 실어 보낸다', en: 'A table-wide vibrating conveyor: loosens clumps and carries small grains to their tray faster than big ones' },
    role: { kr: '뭉침 풀기 · 크기별 이송', en: 'de-clump · size conveyor' },
    icon: 'wave',
    costs: [7000, 22000, 62000, 170000], maxLevel: 4, w: 0, h: 20
  },
  magnet: {
    id: 'magnet', unlockStage: 3, hotkey: 'Shift+3', hotkeyCode: 'Digit3',
    name: { kr: '정전기 선별기', en: 'Electrostatic Sorter' },
    desc: { kr: '한 종류를 골라 그 알갱이만 제 접시로 강하게 끌어당긴다 — 대상은 [장치] 탭에서 바꾼다', en: 'Picks one kind and pulls it into its own tray; pick the kind in the Devices tab' },
    role: { kr: '한 종류 자동 수거', en: 'collect one kind' },
    icon: 'magnet',
    costs: [24000, 70000, 180000, 460000], maxLevel: 4, w: 30, h: 130
  },
  robot: {
    id: 'robot', unlockStage: 3, hotkey: 'Shift+4', hotkeyCode: 'Digit4',
    name: { kr: '자동 로봇 팔', en: 'Sorting Robot Arm' },
    desc: { kr: '알갱이를 집어 제 접시에 옮겨 담는 자동 일꾼 — 레벨마다 팔 수·속도·정확도가 함께 는다', en: 'Picks grains up and drops them in their tray; each level adds arms, speed and accuracy' },
    role: { kr: '직접 집어 옮기기', en: 'carry and place' },
    icon: 'robot',
    costs: [40000, 110000, 280000, 700000], maxLevel: 4, w: 64, h: 64
  }
};

// ─── 송풍기 튜닝 (v11) ────────────────────────────────────────────────
// v9의 '아주 가벼운 것만'은 너무 약해서 장치를 놓을 이유가 없었다. v11은
// 질량 게이트를 조금씩 열어 준다 — Lv.1은 백미·좁쌀·불량까지, 강화하면
// 콩·비즈까지. 렌틸(1.0)·원두(1.15)는 끝까지 바람에 날아가지 않는다.
export const BLOWER = {
  basePower: 1500,      // 접근 가속도 계수 (Lv.1 / 강화 0)
  massGate: 0.50,       // Lv.1에서 이 질량 이상은 반응하지 않는다
  gatePerLevel: 0.15,   // 장치 레벨당 게이트 +0.15
  maxSpeed: 240,        // 바람이 밀어줄 수 있는 최대 속도(px/s)
  lengthBase: 0.40,     // 테이블 대각선 대비 기본 사거리
  widthBase: 15,        // 노즐 입구 폭(px)
  widthSlope: 0.075,    // 진행 1px당 퍼지는 폭
  levelPower: 0.34,     // 장치 레벨당 +34%
  levelLength: 0.14,
  levelWidth: 0.11,
  defectBoost: 1.9,     // 불량은 같은 질량이어도 더 세게 밀린다
  wobble: 0.12          // 흔들림(자연스러운 바람결)
};

// ─── 강화 목록 (v11) ──────────────────────────────────────────────────
// v11 가격 원칙 (QA 검증):
//   ① 같은 단계(tier) 안의 강화는 '시작 가격'이 서로 1.5배 안쪽이다 — 한 화면에
//      ₩1,100과 ₩130,000이 나란히 서서 뭘 사야 할지 헷갈리는 일이 없다.
//   ② 한 강화의 레벨 곡선은 ×2.4~2.8씩만 오른다 (최대/최소 ≤ 20배).
//   ③ 단계가 오르면 시작 가격이 ×2.5~3.5로 뛴다 — 지금 살 수 있는 것부터 산다.
//   ④ R1: tier 1의 첫 레벨만 900→300으로 내렸다. Stage 01 한 배치가 ₩80~112라
//      첫 강화가 3~4배치 안에 손에 들어온다. 두 번째 레벨부터는 그대로여서
//      중·후반 경제와 환생 밸런스는 변하지 않는다.
// 이름은 예외 없이 `@@@@ 강화` 형식 — 별칭 대신 무엇이 좋아지는지 그대로 쓴다.
// tier 1 → 7: 앞 단계를 하나라도 사면 다음 tier가 열리고, 그다음 tier는 티저로만 보인다.
export const UPGRADE_TIERS = 7;

export const TIER_LABEL = {
  1: { kr: '손맛의 기본', en: 'Hand Feel' },
  2: { kr: '손에 바로 와닿는 감각', en: 'Feel & Force' },
  3: { kr: '물량과 수익', en: 'Volume & Payout' },
  4: { kr: '테이블의 결', en: 'Table Craft' },
  5: { kr: '자동화의 시작', en: 'Automation' },
  6: { kr: '판을 바꾸는 특수 강화', en: 'Special' },
  7: { kr: '최종 설비', en: 'Endgame Works' }
};

export const UPGRADES = [
  // ── 1단계: 손맛의 기본 ───────────────────────────────────────────────
  // v12: 예전에는 같은 효과를 '1·2·3' 노드로 쪼개 놓아 타일만 늘고 선택은
  // 없었다(의미 없는 수치 강화). 이제 그룹마다 노드 하나에 레벨만 쌓는다 —
  // 총량은 그대로, 화면에는 '무엇이 달라지는가'만 남는다.
  {
    id: 'reach', group: 'reach', max: 6, costs: [300, 2600, 8000, 21000, 95000, 250000], tier: 1,
    cat: 'mech', icon: 'hand',
    name: { kr: '줍기 반경 강화', en: 'Pickup Reach' },
    desc: { kr: '도구 끝·집게가 닿는 반경이 넓어집니다 — 조준 원 안이면 종류와 관계없이 집힙니다', en: 'Wider tips and pinch reach — anything inside the aim ring gets picked' },
    values: [1, 1.08, 1.16, 1.24, 1.32, 1.40, 1.48]
  },
  {
    id: 'pinchCap', group: 'pinchCap', add: true, max: 6, costs: [300, 2700, 28000, 74000, 360000, 950000], tier: 1,
    cat: 'mech', icon: 'grab',
    name: { kr: '집기 개수 강화', en: 'Grains per Pinch' },
    desc: { kr: '한 번에 집는 알갱이가 +1알 늘어납니다 (장비 표시 개수에 그대로 더해집니다)', en: '+1 grain per pinch (added to the gear number you see)' },
    values: [0, 1, 2, 3, 4, 5, 6]
  },
  // v12 「쓸기 힘」은 이제 수치가 아니라 세 가지 물리로 체감된다:
  //   ① 무거운 고티어 알갱이(쇠구슬·원석·자갈)를 밀어내는 힘
  //   ② 빠른 쓸기가 뭉친 덩어리를 깨는 문턱
  //   ③ 2레벨부터 붙는 '쓸기 충격파' — 앞쪽 덩어리를 한 번에 깨고 불량을 탄성 튕겨낸다
  {
    id: 'sweepWidth', max: 4, costs: [1000, 3000, 8200, 19000], tier: 1,
    cat: 'mech', icon: 'sweep',
    name: { kr: '쓸기 힘 강화', en: 'Sweep Force' },
    desc: { kr: '무거운 알갱이를 더 세게 밀고, 빠른 쓸기가 덩어리를 부수며, 2단계부터는 쓸기 충격파가 불량을 튕겨냅니다', en: 'Shoves heavy grains, fast strokes crack clumps, and from Lv.2 a sweep shockwave flicks defects away' },
    values: [1, 1.18, 1.38, 1.62, 1.9]
  },

  // ── 2단계: 손에 바로 와닿는 감각 ─────────────────────────────────────
  {
    id: 'payout', max: 4, costs: [2400, 6400, 17000, 45000], tier: 2,
    cat: 'economy', icon: 'coin',
    name: { kr: '정산 단가 강화', en: 'Payout Rate' },
    desc: { kr: '모든 정산 금액이 한 단계마다 +6~9% 오릅니다', en: '+6~9% on every cash-in' },
    values: [0, 0.06, 0.13, 0.21, 0.30]
  },
  {
    id: 'pulse', max: 4, costs: [1600, 4300, 11500, 30000], tier: 2,
    cat: 'skill', icon: 'tap',
    name: { kr: '정렬 파동 강화', en: 'Sort Wave' },
    desc: { kr: 'Space 진공 정렬 파동의 반경·밀어내는 힘이 커지고 쿨타임이 짧아집니다', en: 'Wider, stronger Space sort wave with a shorter cooldown' },
    values: [1, 1.25, 1.55, 1.9, 2.4]
  },
  {
    id: 'blowerPower', max: 4, costs: [3200, 8500, 23000, 60000], tier: 2,
    cat: 'device', icon: 'breeze',
    name: { kr: '송풍기 바람 세기 강화', en: 'Blower Air Strength' },
    desc: { kr: '송풍 노즐의 바람이 세지고, 더 무거운 알갱이까지 반응합니다', en: 'A harder stream that reaches heavier grains' },
    values: [1, 1.5, 2.1, 2.9, 3.8]
  },
  {
    id: 'blowerMove', max: 1, costs: [3000], tier: 2,
    cat: 'device', icon: 'move',
    name: { kr: '송풍기 위치 이동 강화', en: 'Move the Blower' },
    desc: { kr: '테이블 위 송풍기를 마우스로 끌어 옮기고, 끄는 동안 마우스 휠로 각도를 돌립니다', en: 'Drag the nozzle anywhere on the table and turn it with the wheel' },
    values: [0, 1]
  },
  {
    id: 'tableWax', max: 4, costs: [2200, 5900, 15600, 41000], tier: 2,
    cat: 'physics', icon: 'wax',
    name: { kr: '미끄러짐 강화', en: 'Table Wax' },
    desc: { kr: '테이블 마찰이 줄어 알갱이가 더 매끄럽게 흐릅니다', en: 'Grains glide more smoothly' },
    values: [1, 0.84, 0.70, 0.58, 0.46]
  },
  // v12: 집기는 기본적으로 '가장 가까운 알갱이부터, 종류 무관'이다.
  // 동색만 골라 집는 것은 이 강화를 산 뒤의 선택지다 (버그 1번 수정).
  {
    id: 'colorPick', max: 1, costs: [2600], tier: 2,
    cat: 'mech', icon: 'pick',
    name: { kr: '동색 선별 집기 강화', en: 'Same-Colour Pinch' },
    desc: { kr: '집게가 첫 알갱이와 같은 종류만 골라 담습니다 — 섞인 무더기에서 한 종류만 빠르게 걷어낼 때', en: 'The pinch keeps only the first grain\'s kind — sweep one kind out of a mixed heap' },
    values: [0, 1]
  },

  // ── 3단계: 물량과 수익 ──────────────────────────────────────────────
  {
    id: 'blowerReach', max: 3, costs: [7500, 20000, 52000], tier: 3,
    cat: 'device', icon: 'xdist',
    name: { kr: '송풍기 X축 거리 강화', en: 'Blower Reach (X)' },
    desc: { kr: '바람이 테이블 앞쪽까지 더 멀리 뻗습니다', en: 'The stream reaches further along the table' },
    values: [1, 1.3, 1.65, 2.05]
  },
  {
    id: 'blowerWidth', max: 3, costs: [8500, 22000, 58000], tier: 3,
    cat: 'device', icon: 'ywidth',
    name: { kr: '송풍기 Y축 폭 강화', en: 'Blower Width (Y)' },
    desc: { kr: '바람 부채가 옆으로 넓게 퍼져 한 번에 더 많은 알갱이를 밀어냅니다', en: 'The air fan spreads wider across the table' },
    values: [1, 1.35, 1.75, 2.2]
  },
  // v12: 쓸기 힘의 3번째 효용을 강화로 키운다 — 빠른 쓸기가 앞쪽에 충격파를 터뜨린다.
  {
    id: 'shockWave', max: 2, costs: [14000, 38000], tier: 3,
    cat: 'mech', icon: 'shock',
    name: { kr: '쓸기 충격파 강화', en: 'Sweep Shockwave' },
    desc: { kr: '빠르게 쓸면 앞쪽에 충격파가 터져 덩어리를 한 번에 깨고 불량을 탄성으로 튕겨냅니다 (반경·위력 증가)', en: 'A fast stroke fires a shockwave: cracks whole clumps and flicks defects away' },
    values: [0, 1, 2]
  },
  {
    id: 'batch1', group: 'batch', max: 3, costs: [6500, 17000, 44000], tier: 3,
    cat: 'volume', icon: 'batch',
    name: { kr: '배치 물량 강화 1', en: 'Batch Size 1' },
    desc: { kr: '한 배치에 쏟아지는 알갱이 수가 늘어납니다 (1단계)', en: 'More grains per batch (tier 1)' },
    values: [1, 1.7, 2.6, 3.6]
  },
  {
    id: 'batch2', group: 'batch', max: 2, costs: [100000, 264000], tier: 5,
    cat: 'volume', icon: 'batch',
    name: { kr: '배치 물량 강화 2', en: 'Batch Size 2' },
    desc: { kr: '중반 이후에도 계속 커지는 배치 물량 (2단계)', en: 'Keep growing the batch later on (tier 2)' },
    values: [1, 1.5, 2.1]
  },
  {
    id: 'batch3', group: 'batch', max: 2, costs: [1400000, 3696000], tier: 7,
    cat: 'volume', icon: 'batch',
    name: { kr: '배치 물량 강화 3', en: 'Batch Size 3' },
    desc: { kr: '마지막 구간의 대량 배치 (3단계)', en: 'The big late-game batches (tier 3)' },
    values: [1, 1.4, 1.9]
  },
  {
    id: 'gold', max: 3, costs: [9000, 24000, 62000], tier: 3,
    cat: 'economy', icon: 'gold',
    name: { kr: '황금 알갱이 강화', en: 'Golden Grains' },
    desc: { kr: '값이 6배인 황금 알갱이가 더 자주 나옵니다', en: 'Golden grains (×6) show up more' },
    values: [1, 1.7, 2.6, 3.8]
  },
  {
    id: 'comboKeep', max: 3, costs: [10000, 27000, 70000], tier: 3,
    cat: 'economy', icon: 'combo',
    name: { kr: '콤보 보너스 강화', en: 'Combo Bonus' },
    desc: { kr: '연속 A등급 정산의 추가 배율이 +25%씩 커집니다', en: '+25% streak payout per level' },
    values: [1, 1.25, 1.55, 1.9]
  },

  // ── 4단계: 테이블의 결 ──────────────────────────────────────────────
  {
    id: 'zoneMagnet', max: 3, costs: [26000, 69000, 180000], tier: 4,
    cat: 'physics', icon: 'tray',
    name: { kr: '트레이 흡입 강화', en: 'Tray Edge Pull' },
    desc: { kr: '베이 가장자리에 닿은 알갱이를 안쪽으로 부드럽게 당깁니다', en: 'Pulls rim grains into their bay' },
    values: [0, 14, 26, 40]
  },
  {
    id: 'defectBounty', max: 3, costs: [28000, 74000, 195000], tier: 4,
    cat: 'economy', icon: 'bin',
    name: { kr: '불량 폐기 보너스 강화', en: 'Defect Bounty' },
    desc: { kr: '탄 알갱이·돌멩이를 버릴 때 받는 보너스가 2배씩 오릅니다', en: 'Doubles the defect disposal bonus' },
    values: [1, 2, 4, 8]
  },
  {
    id: 'feverCharge', max: 3, costs: [34000, 90000, 235000], tier: 4,
    cat: 'economy', icon: 'fever',
    name: { kr: '피버 충전 강화', en: 'Fever Charge' },
    desc: { kr: '골든 피버 게이지가 더 빨리 찹니다', en: 'Golden Fever charges faster' },
    values: [1, 1.35, 1.75, 2.2]
  },
  // v12 변이 알갱이 — 판에 변수를 주는 두 가지 이벤트를 강화로 키운다.
  {
    id: 'resonance', max: 2, costs: [26000, 68000], tier: 4,
    cat: 'special', icon: 'reson',
    name: { kr: '공명 코팅 강화', en: 'Resonance Coating' },
    desc: { kr: '공명 알갱이가 더 자주 나오고, 제 접시에 담는 순간 주변 같은 종류를 더 많이(3→5알) 끌어당깁니다', en: 'More resonance grains, and each one drags 3→5 same-kind neighbours into its tray' },
    values: [0, 1, 2]
  },
  {
    id: 'goldRush', max: 2, costs: [32000, 84000], tier: 4,
    cat: 'special', icon: 'rush',
    name: { kr: '황금 타임 강화', en: 'Gold Rush' },
    desc: { kr: '배치마다 황금 타임(9초)이 열릴 확률이 오르고, 그동안 황금·공명 알갱이가 쏟아집니다', en: 'More frequent 9-second Gold Rushes that rain golden and resonant grains' },
    values: [0, 1, 2]
  },

  // ── 5단계: 자동화의 시작 ────────────────────────────────────────────
  {
    id: 'trayCapacity', max: 2, costs: [120000, 316000], tier: 5,
    cat: 'volume', icon: 'basket',
    name: { kr: '트레이 수납 강화', en: 'Deep Trays' },
    desc: { kr: '베이에 담긴 알갱이의 정산 배율이 +12%씩 오릅니다', en: '+12% payout per tier' },
    values: [1, 1.12, 1.25]
  },
  {
    id: 'airDensity', max: 3, costs: [90000, 238000], tier: 5,
    cat: 'physics', icon: 'air',
    name: { kr: '가벼운 알갱이 강화', en: 'Light Grain Push' },
    desc: { kr: '가벼운 알갱이가 쓸기와 정렬 파동에 더 잘 반응합니다', en: 'Light grains react faster' },
    values: [1, 1.25, 1.5, 1.8]
  },
  {
    id: 'smartBin', max: 2, costs: [105000, 277000], tier: 5,
    cat: 'special', icon: 'bin',
    name: { kr: '불량 흡입 강화', en: 'Smart Bin Vacuum' },
    desc: { kr: '폐기 존 근처를 지나는 불량 알갱이를 자동으로 빨아들입니다', en: 'The bin vacuums nearby defects' },
    values: [0, 1, 2]
  },
  {
    id: 'autoSortEdge', max: 2, costs: [130000, 343000], tier: 5,
    cat: 'special', icon: 'gate',
    name: { kr: '자동 분류 강화', en: 'Smart Gate' },
    desc: { kr: '틀린 베이에 들어온 알갱이를 중앙으로 부드럽게 밀어냅니다', en: 'Nudges wrong grains back out' },
    values: [0, 1, 2]
  },

  // ── 6단계: 판을 바꾸는 특수 강화 ────────────────────────────────────
  {
    id: 'chainCleanse', max: 1, costs: [340000], tier: 6,
    cat: 'special', icon: 'spark',
    name: { kr: '연쇄 정화 강화', en: 'Chain Cleanse' },
    desc: { kr: '불량을 버리면 주변 80px의 불량도 50% 확률로 함께 소각됩니다', en: 'Binning a defect chains nearby ones' },
    values: [0, 1]
  },
  {
    id: 'doubleDrop', max: 2, costs: [400000, 1056000], tier: 6,
    cat: 'special', icon: 'pour',
    name: { kr: '보너스 물량 강화', en: 'Bonus Cascade' },
    desc: { kr: '배치를 부을 때 15%가 보너스 물량으로 더 쏟아집니다', en: '+15% bonus grains on pour' },
    values: [0, 1, 2]
  },
  {
    id: 'acousticWave', max: 2, costs: [420000, 1108000], tier: 6,
    cat: 'special', icon: 'wave',
    name: { kr: '공명 파동 강화', en: 'Resonance Pulse' },
    desc: { kr: '정렬 파동을 쓰면 같은 재질이 제 베이 쪽으로 더 세게 쏠립니다', en: 'The sort wave pulls each kind to its bay harder' },
    values: [0, 1, 2]
  },
  {
    id: 'goldenHour', max: 1, costs: [380000], tier: 6,
    cat: 'special', icon: 'sun',
    name: { kr: '골든 아워 강화', en: 'Golden Hour' },
    desc: { kr: '피버 중 정산이 1.5배가 되고 황금 알갱이가 2배 늘어납니다', en: '1.5x fever payout, more gold' },
    values: [0, 1]
  },
  {
    id: 'qualityInspector', max: 2, costs: [450000, 1188000], tier: 6,
    cat: 'special', icon: 'loupe',
    name: { kr: '감별 수당 강화', en: 'Inspector Bonus' },
    desc: { kr: 'S등급 이상 정산에 알갱이당 수당 +25%가 붙습니다', en: '+25% on S-or-better cash-ins' },
    values: [0, 1, 2]
  },

  // ── 7단계: 최종 설비 ────────────────────────────────────────────────
  {
    id: 'railGuide', max: 1, costs: [1300000], tier: 7,
    cat: 'special', icon: 'rail',
    name: { kr: '가이드 레일 강화', en: 'Guide Rails' },
    desc: { kr: '베이 입구 120px 안의 맞는 알갱이를 안쪽으로 안내합니다', en: 'Guides matching grains into bays' },
    values: [0, 1]
  },
  {
    id: 'timeSlowPinch', max: 1, costs: [1600000], tier: 7,
    cat: 'special', icon: 'gem',
    name: { kr: '무중력 집기 강화', en: 'Zero-G Pinch' },
    desc: { kr: '보석을 집어도 깨지지 않고 가치가 +30% 붙습니다', en: 'Gems never crack, +30% value' },
    values: [0, 1]
  },
  {
    id: 'masteryCore', max: 2, costs: [1800000, 4750000], tier: 7,
    cat: 'special', icon: 'core',
    name: { kr: '장치 효율 강화', en: 'Device Efficiency' },
    desc: { kr: '송풍·진동·정전기·로봇 장치 효율이 +60%씩 오릅니다', en: '+60% all device efficiency' },
    values: [0, 1, 2]
  },
  {
    id: 'seal', max: 3, costs: [1500000, 3960000, 10450000], tier: 7,
    cat: 'economy', icon: 'seal',
    name: { kr: '명인 인장 강화', en: "Master's Seal" },
    desc: { kr: '모든 정산 수익이 +18%씩 복리로 오릅니다', en: '+18% payout per level' },
    values: [0, 1, 2, 3]
  }
];

// Composite grade gates (v6 → v10.6): 정확도(accuracy) 게이트.
//   v10.6부터 등급은 '정확도 등급'과 '속도 등급(PACE)' 중 낮은 쪽으로 정해진다.
//   → 순도 100%로 완벽하게 분류해도, 기본 나무 젓가락으로 느릿느릿 옮기면 C~D.
//     집기 개수·줍기 반경·장비 진화·장치로 초당 처리량이 올라야 A → S,
//     중후반 장비에서 쾌속 + 무실수 + 무오입이면 SS~SSS가 열린다.
//   volume   : 배치 물량 중 베이에 넣은 비율
//   misplaced: 반대 베이에 들어간 알갱이 수
//   defectBin: 불량 폐기율
//   purity   : 순도 (불량 2.4배 가중)
//   clickMiss: 헛집기 횟수 (SSS 전용)
//   wrongBay : 반대 칸 오입 횟수 (SSS 전용)
export const GRADE_GATES = {
  SSS: { volume: 0.90, misplaced: 0, defectBin: 1.0, purity: 0.995, clickMiss: 0, wrongBay: 0 },
  SS: { volume: 0.90, misplaced: 1, defectBin: 1.0, purity: 0.99 },
  S: { volume: 0.88, misplaced: 1, defectBin: 0.95, purity: 0.97 },
  A: { volume: 0.90, misplaced: 0, defectBin: 1.0, purity: 0.96 },
  B: { volume: 0.80, misplaced: 2, defectBin: 0.80, purity: 0.90 },
  C: { volume: 0.55, misplaced: 4, defectBin: 0.50, purity: 0.85 },
  D: { volume: 0.30, misplaced: 99, defectBin: 0.0, purity: 0.72 }
};

// ─── 속도 컷 (v10.6) ──────────────────────────────────────────────────
// 등급별 '초당 처리한 알갱이 수(개/초)'. 배치 알갱이 수와 무관한 같은 기준이라
// 물량 강화로 배치가 커져도 목표 시간이 같은 비율로 늘어 불이익이 없다.
// (예전처럼 고정 여유 시간을 두면 알갱이가 적은 배치가 이득을 봤다)
//   S  1.55개/초 : 초중반(집기 3~4알·장비 진화)부터 현실적으로 닿는 선
//   SS 2.50개/초 : 중반 이후 장비·강화가 쌓여야
//   SSS 3.70개/초 : 중후반 + 무실수·무오입·순도 99.5%의 완벽한 정산
export const PACE = {
  SSS: 3.70,
  SS: 2.50,
  S: 1.55,
  A: 1.05,
  B: 0.82,
  C: 0.60
};

// 목표 시간(par) = 알갱이 수 / PACE.S — 초 단위로 환산한 한 줄 목표.
// comboAt은 연속 정산(콤보)이 시작되는 A등급 연속 횟수.
export const PAR = { comboAt: 2 };

export const GRADES = [
  { key: 'SSS', min: 0.995, mult: 4.8, rank: 7, color: '#a87a12', note: { kr: '완전 무결', en: 'Spotless' } },
  { key: 'SS', min: 0.99, mult: 3.6, rank: 6, color: '#b0811f', note: { kr: '흠 없음', en: 'Flawless' } },
  { key: 'S', min: 0.96, mult: 2.6, rank: 5, color: '#9b6f1c', note: { kr: '아주 깨끗', en: 'Very clean' } },
  { key: 'A', min: 0.92, mult: 1.7, rank: 4, color: '#5c7a37', note: { kr: '깨끗', en: 'Clean' } },
  { key: 'B', min: 0.85, mult: 1.15, rank: 3, color: '#7a6244', note: { kr: '흠 있음', en: 'Smudged' } },
  { key: 'C', min: 0.75, mult: 0.85, rank: 2, color: '#87694a', note: { kr: '느긋한 정리', en: 'Slow but tidy' } },
  { key: 'D', min: 0.60, mult: 0.55, rank: 1, color: '#8a7355', note: { kr: '느린 정리', en: 'Slow' } },
  { key: 'X', min: 0, mult: 0.06, rank: 0, color: '#b0522f', note: { kr: '혼합 폐기', en: 'Mixed scrap' } }
];

export const TALENT_CARDS = [
  { id: 'tc_wind', title: '강풍 노즐 특화', desc: '송풍기 바람 세기 +45%, 단 무거운 알갱이 쓸기 속도 -10%' },
  { id: 'tc_gold', title: '황금빛 광맥', desc: '황금 알갱이 등장 확률 2.5배, 불량 알갱이 +20%' },
  { id: 'tc_precision', title: '장인의 손길', desc: 'S등급 이상 정산 수익 +40%, B등급 이하 수익 절반' },
  { id: 'tc_rush', title: '고속 붓기 계약', desc: '배치 물량 +35%, 정산 시 피버 충전량 +30%' },
  { id: 'tc_magnet', title: '자석 공명 계약', desc: '동색 자석집기 최대 수량 +4알, 톡! 쿨타임 단축' },
  { id: 'tc_clean', title: '무결점 클린룸', desc: '불량 폐기 보너스 3배, 완정리 팁 +25%' }
];

// ─── 환생(명인 승급 · 공방 확장) v11 ──────────────────────────────────
// 인장 1개 = 모든 정산 +15% (영구) + 다음 회차의 '시작 자동화'. 등급이 오를수록
// 시작 자금·시작 장치·시작 장비가 붙어 2회차가 처음보다 눈에 띄게 빠르다.
export const PRESTIGE = {
  baseReq: 650000,        // 첫 인장까지 필요한 '이번 회차 수익'
  growth: 1.55,           // 인장마다 조건 ×1.55
  bonusPerToken: 0.15,    // 인장 1개당 정산 +
  startMoney: 2500        // 1회차 이상이면 시작 자금(등급에 비례해 늘어난다)
};

// 명인 등급 — 환생 횟수로 열린다. UI의 명인 탭/명인 창이 이 표를 그대로 보여 준다.
export const MASTER_RANKS = [
  {
    at: 1, name: { kr: '장인', en: 'Artisan' },
    perk: { kr: '시작 자금 ₩2,500 · 정산 +15%', en: 'Start with ₩2,500 · +15% payout' }
  },
  {
    at: 2, name: { kr: '명인', en: 'Master' },
    perk: { kr: '시작 시 송풍 노즐 Lv.1 자동 설치', en: 'Start with Air Nozzle Lv.1' }
  },
  {
    at: 3, name: { kr: '대명인', en: 'Grand Master' },
    perk: { kr: '시작 시 진동 선별 레일 Lv.1 자동 설치', en: 'Start with the Sort Rail Lv.1' }
  },
  {
    at: 5, name: { kr: '분류의 신', en: 'Sorting Saint' },
    perk: { kr: '시작 시 옻칠 대나무 젓가락 · 자동 로봇 팔 Lv.1', en: 'Start with Bamboo gear · Robot Arm Lv.1' }
  },
  {
    at: 8, name: { kr: '테이블의 주인', en: 'Table Sovereign' },
    perk: { kr: '배치 물량 +25% · 장치 효율 +25% · 시작 정전기 선별기 Lv.1', en: '+25% batch · +25% device power · Electrostatic Sorter Lv.1' }
  }
];

// ─── Space 액티브 스킬: 진공 정렬 파동 (v11) ──────────────────────────
// 몇 초마다 누르고 싶어지는 한 방. 커서를 중심으로 테이블의 알갱이를 각자의
// 접시 쪽으로 크게 밀어 주고, 피버 게이지를 크게 채운다. 구역 기믹(체·정전기)은
// 커서가 그 위에 있을 때 함께 발동한다.
export const SKILL = {
  name: { kr: '진공 정렬 파동', en: 'Sort Wave' },
  cooldown: 2.6,          // 초 (강화로 짧아진다)
  cooldownMin: 1.35,
  radius: 0.34,           // 테이블 폭 대비 반경
  impulse: 470,           // 알갱이에 주는 속도(px/s)
  swirl: 90,              // 소용돌이 성분
  homePull: 1.0,          // 제 베이 방향 성분 배율
  fever: 0.18,            // 시전 시 피버 게이지 충전
  clumpBreak: 520         // 덩어리를 깨는 문턱(충격량)
};

// ─── 뭉친 덩어리 (v11 변주) ────────────────────────────────────────────
// 가끔 단단한 덩어리가 함께 쏟아진다. 파동이나 빠른 쓸기로 깨면 안의 알갱이가
// 한꺼번에 풀리며 보너스가 붙는다 — 손으로 하나씩 집는 단조로움을 끊는 장치.
export const CLUMP = {
  minStage: 2,            // 2단계부터 등장
  chance: 0.5,            // 배치마다 덩어리가 생길 확률
  count: [3, 6],          // 덩어리 하나에 뭉친 알갱이 수
  bonus: 90,              // 깰 때 알갱이당 보너스
  breakSpeed: 320         // 쓸기로 깨는 도구 속도 문턱
};

// ─── v12 접시 테두리(rim) ──────────────────────────────────────────────
// 버그 2번: 접시는 그동안 '바닥에 그린 사각형'일 뿐이라, 한쪽만 손으로 채우고
// 나머지를 우클릭으로 밀어 넣으면 극초반에도 A가 나왔다. 이제 접시에는 실제
// 물리 턱이 있다 — 손으로 쓸어 온 알갱이는 테두리에서 튕겨 나오고, 집어서
// 내려놓은 알갱이(집게·로봇 팔)와 장치가 보낸 알갱이만 담긴다.
export const RIM = {
  sweepT: 0.6,        // 쓸기에 닿은 뒤 이 시간(초) 동안은 테두리를 넘지 못한다
  restitution: 0.30,  // 부딪힐 때 남는 속도 비율
  lift: 3.2,          // 테두리에서 밀려나는 거리(px)
  minSpeed: 12        // 이보다 느리면 그냥 굴러 들어간다 (손으로 굴린 알갱이)
};

// ─── v12 배치 콤보(체인) ───────────────────────────────────────────────
// 정산 사이의 '연속 A등급'과는 별개로, 한 배치 안에서 '제 접시에 정확히 담은'
// 알갱이가 이어지면 체인이 쌓인다. 체인은 정산 배율을 올리고 피버를 채운다.
// 틀린 접시·헛집기·불량이 접시에 들어가면 끊긴다 — 손이 곧 보상이 된다.
export const CHAIN = {
  window: 2.6,        // 다음 정확 분류까지 허용되는 시간(초)
  multPer: 0.025,     // 체인 1당 정산 +2.5%
  maxMult: 1.8,       // 체인 배율 상한
  charge: 0.014,      // 정확 분류 1알당 피버 충전
  feverAt: 0,         // (0 = 제한 없음) 체인만으로도 피버가 터진다
  milestone: [10, 20, 35, 50]
};

// ─── v12 변이 알갱이 · 황금 타임 ───────────────────────────────────────
// 단순 반복을 끊는 '판의 변수'. 모두 손으로 만질 수 있는 보상이다.
//   resonant : 제 접시에 담으면 주변 같은 종류를 줄줄이 끌어온다 (연쇄)
//   gemClump : 쓸기 힘/충격으로 깨면 값나가는 알갱이가 우르르 (원석 덩어리)
//   goldRush : 9초 동안 황금·공명이 쏟아지는 이벤트 웨이브
export const MUTATE = {
  resonantChance: 0.018,   // 배치 알갱이당 공명 알갱이 확률
  resonantR: 150,          // 연쇄 반경(px)
  resonantPull: 3,         // 기본 연쇄 수
  resonantSpeed: 620,
  gemStage: 4,             // 4단계부터 원석 덩어리
  gemChance: 0.34,
  gemCount: [4, 7],
  gemBonus: 220,           // 깰 때 알갱이당 보너스
  gemBreakSpeed: 620,      // 깨려면 쓸기 힘 × 도구 속도가 이 문턱을 넘어야 한다
  goldRushChance: 0.22,    // 배치마다 황금 타임이 열릴 확률 (강화로 증가)
  goldRushDur: 9,          // 지속(초)
  goldRushGold: 0.5,       // 황금 타임 동안 황금 발생률
  goldRushSpawn: 0.85,     // 황금 타임 동안 추가 알갱이 생성 간격(초)
  goldRushResonant: 0.30   // 황금 타임 동안 공명 알갱이 확률
};

// Prestige Perks: game-changing traits unlocked with Master Seals instead of flat % buffs.
export const PRESTIGE_PERKS = [
  {
    id: 'magnetPinch', icon: '⊕', cost: 1,
    name: { kr: '자력 집게', en: 'Same-Kind Magnet Pinch' },
    desc: { kr: '우클릭 집기 시 주변 같은 종류만 최대 6알 한 번에 흡착', en: 'Right-click pinch grabs up to 6 matching grains' }
  },
  {
    id: 'autoZapDefect', icon: '⚡', cost: 1,
    name: { kr: '불량 즉결 소각', en: 'Instant Defect Zap' },
    desc: { kr: '불량 알갱이를 젓가락으로 건드리면 즉시 소각 + 보너스', en: 'Touching a defect grain zaps it for instant bonus' }
  },
  {
    id: 'shockCohesion', icon: '◈', cost: 1,
    name: { kr: '응집 파동 톡', en: 'Sorting Pulse' },
    desc: { kr: 'Space 톡 시 같은 재질은 모이고 다른 재질은 밀어냄', en: 'Table tap nudges matching grains toward their trays' }
  },
  {
    id: 'alchemyGold', icon: '✦', cost: 2,
    name: { kr: '황금 연금술', en: 'Gold Alchemy' },
    desc: { kr: '정산 2회마다 다음 배치 황금 알갱이 +3알 확정', en: 'Guarantees +3 golden grains every 2nd batch' }
  },
  {
    id: 'dualBlower', icon: '≈', cost: 2,
    name: { kr: '오버드라이브 송풍', en: 'Overdrive Blower' },
    desc: { kr: '송풍기 바람 폭 1.6배 확장 · 가벼운 알갱이 가속 +40%', en: '1.6x wider air stream and +40% light-grain push' }
  },
  {
    id: 'cleanSweep', icon: '❖', cost: 2,
    name: { kr: '완벽 정리 팁', en: 'Clean Table Tip' },
    desc: { kr: '테이블 잔여물 5% 이하로 정산 시 추가 팁 +25%', en: '+25% tip when <=5% grains remain on the table' }
  }
];

export const ORDERS = [
  { id: 'pureS', tipMult: 0.35, bonus: 0, text: { kr: '의뢰: 순도 96%(S) 이상으로 정산', en: 'Order: Cash in at 96%+ (S)' } },
  { id: 'full90', tipMult: 0.40, bonus: 0, text: { kr: '의뢰: 배치의 90% 이상 한 번에 분류', en: 'Order: Sort 90%+ of batch at once' } },
  { id: 'noDefect', tipMult: 0.25, bonus: 1200, text: { kr: '의뢰: 불량 알갱이 전부 폐기 존에 버리기', en: 'Order: Bin all defect grains' } },
  { id: 'precise6', tipMult: 0.30, bonus: 800, text: { kr: '의뢰: 우클릭 집기로 6알 이상 옮겨 담기', en: 'Order: Pinch-place 6+ grains' } },
  { id: 'gold1', tipMult: 0.45, bonus: 0, text: { kr: '의뢰: 황금 알갱이 1개 이상 포함 정산', en: 'Order: Include 1+ golden grain' } }
];

// Master's Seal: no longer gates SSS, it simply lifts every payout.
export const SEAL_BONUS = 0.12;

// Steam-style achievements: 15 goals, tested against a lightweight snapshot.
export const ACHIEVEMENTS = [
  {
    id: 'first-cash', icon: '✦',
    name: { kr: '첫 정산', en: 'First Cash-In' },
    desc: { kr: '첫 배치를 정산했습니다', en: 'Cash in your first batch' },
    test: (s) => s.cashes >= 1
  },
  {
    id: 'grade-s', icon: 'S',
    name: { kr: 'S 등급', en: 'Grade S' },
    desc: { kr: '순도 96% 이상으로 정산했습니다', en: 'Cash in at 96% purity or better' },
    test: (s) => s.gradeRank >= 5
  },
  {
    id: 'grade-ss', icon: 'SS',
    name: { kr: '순도 SS 달성', en: 'Purity SS' },
    desc: { kr: '순도 99% 이상으로 정산했습니다', en: 'Cash in at 99% purity or better' },
    test: (s) => s.gradeRank >= 6
  },
  {
    id: 'grade-sss', icon: 'SSS',
    name: { kr: '순도 SSS 마스터', en: 'Purity SSS Master' },
    desc: { kr: '순도 99.5% 이상으로 정산했습니다', en: 'Reach 99.5% purity' },
    test: (s) => s.gradeRank >= 7
  },
  {
    id: 'fever', icon: '★',
    name: { kr: '골든 피버', en: 'Golden Fever' },
    desc: { kr: '연속 고순도로 피버를 터뜨렸습니다', en: 'Trigger a Golden Fever' },
    test: (s) => s.fevers >= 1
  },
  {
    id: 'defect-50', icon: '✕',
    name: { kr: '불량 청소 50개', en: 'Fifty Defects Cleared' },
    desc: { kr: '불량 알갱이를 50개 폐기 존에 버렸습니다', en: 'Bin fifty defect grains' },
    test: (s) => s.defects >= 50
  },
  {
    id: 'golden-20', icon: '◈',
    name: { kr: '황금 알갱이 20개', en: 'Twenty Golden Grains' },
    desc: { kr: '황금 알갱이를 20개 정산했습니다', en: 'Cash in 20 golden grains' },
    test: (s) => s.gold >= 20
  },
  {
    id: 'grains-10k', icon: '❋',
    name: { kr: '누적 10,000알 분류', en: '10,000 Grains Sorted' },
    desc: { kr: '누적 10,000알을 분류했습니다', en: 'Sort 10,000 grains in total' },
    test: (s) => s.sorted >= 10000
  },
  {
    id: 'blower', icon: '≈',
    name: { kr: '송풍기 바람꾼', en: 'Wind Wrangler' },
    desc: { kr: '송풍 노즐을 테이블에 놓았습니다', en: 'Place the air nozzle on the table' },
    test: (s) => s.blower >= 1
  },
  {
    id: 'stage-5', icon: '⑤',
    name: { kr: '5단계 해금', en: 'Stage 05 Unlocked' },
    desc: { kr: '네 모서리 공예 비즈 테이블을 열었습니다', en: 'Unlock the four-corner craft table' },
    test: (s) => s.stageMax >= 5
  },
  {
    id: 'zen-1m', icon: '☾',
    name: { kr: '젠 모드 1분', en: 'One Minute of Zen' },
    desc: { kr: 'HUD를 모두 끄고 1분을 보냈습니다', en: 'Spend one minute in Zen Mode' },
    test: (s) => s.zenMin >= 1
  },
  {
    id: 'cashes-10', icon: '✧',
    name: { kr: '열 번의 정산', en: 'Ten Cash-Ins' },
    desc: { kr: '10번 정산했습니다', en: 'Cash in ten times' },
    test: (s) => s.cashes >= 10
  },
  {
    id: 'perfect', icon: '❖',
    name: { kr: '완벽한 분류', en: 'Flawless Batch' },
    desc: { kr: '배치의 85% 이상을 한 번에 정산했습니다', en: 'Clear 85% of a batch in one cash-in' },
    test: (s) => s.perfect >= 1
  },
  {
    id: 'master', icon: '♛',
    name: { kr: '분류 명인', en: 'Sorting Master' },
    desc: { kr: '명인 인장을 받았습니다', en: "Take a Master's Seal" },
    test: (s) => s.prestige >= 1
  },
  {
    id: 'streak-5', icon: '»',
    name: { kr: '연속 정산 5', en: 'Five in a Row' },
    desc: { kr: 'A 등급 이상을 5번 연속 정산했습니다', en: 'Cash in five A-or-better batches in a row' },
    test: (s) => s.bestStreak >= 5
  }
];

export function gradeRank(key) {
  for (const g of GRADES) if (g.key === key) return g.rank;
  return -1;
}

// ------------------------------------------------------------------ strings
export const STR = {
  kr: {
    brand: '쓱싹 분류대',
    tagline: 'TOP-DOWN TABLE SORTING',
    money: '보유 자금',
    panelTitle: '업그레이드',
    panelEyebrow: 'TABLETOP',
    tools: '분류 장비 진화', toolsNote: '1~6 교체',
    devices: '분리 장치', devicesNote: '테이블 위로 끌어 놓기',
    upgrades: '설비 개선',
    cash: '정산', cashSub: '분류한 만큼',
    next: '새 배치',
    auto: '자동 정산',
    best: '최고 등급', total: '누적 정산', batch: '배치', left: '남은 알갱이',
    purity: '순도', sorted: '분류',
    start: '새 배치 붓기', cont: '이어서 하기',
    titleDesc: '밝은 원목 테이블 위에 쏟아진 곡물.\n젓가락으로 쓱싹 밀어 좌우로 나눠 보세요.',
    buy: '구매', use: '사용 중', equip: '사용', max: '완료', locked: '잠금',
    notEnough: '자금이 부족합니다',
    bought: '{name} 구매 완료',
    upgraded: '{name} Lv.{lv}',
    equipMe: '{name} 장착',
    stageLocked: 'STAGE {n} 해금',
    stageNeed: '누적 정산 {n} 이상에서 열립니다',
    unlockStage: '해금',
    stageNow: '현재',
    help: '조작', helpTitle: '조작 방법',
    helpBody: '좌클릭을 누르면 도구 끝이 가리킨 알갱이를 콕 집어 담습니다 — 표시된 집기 개수만큼, 가까운 알갱이부터 종류와 무관하게 집힙니다. 같은 종류만 골라 담고 싶으면 [강화] 탭의 동색 선별 집기 강화를 사면 됩니다.\n우클릭으로 드래그하면 무리를 쓸어 밀어냅니다. 접시에는 테두리 턱이 있어 쓸어 넣을 수 없습니다 — 담는 것은 언제나 집어서. 쓸기는 정리·몰기·불량 튕겨내기용입니다.\n제 접시에 정확히 담을 때마다 체인이 쌓여 정산 배율이 오르고 피버가 찹니다. 피버가 차면 골든 피버로 정산이 커집니다.\nSpace는 진공 정렬 파동 — 주변 알갱이를 각자의 접시로 밀어 넣고 피버를 채웁니다. 체·정전기 위에서 누르면 기믹도 발동합니다.\n변이 알갱이: 청록으로 빛나는 공명 알갱이는 담는 순간 주변 같은 종류를 끌어오고, 금테 원석 덩어리는 쓸기 힘으로 깨면 값나가는 파편이 터집니다. 황금 타임에는 황금·공명이 쏟아집니다.\n1~6 숫자키로 장비를 바꾸고, Shift+1~4로 테이블 위 장치(송풍기·진동 레일·정전기·로봇 팔)를 켜고 끕니다. 쓸기 힘은 무거운 알갱이 밀기·빠른 쓸기로 덩어리 깨기·쓸기 충격파(2단계부터)로 체감됩니다.\nTab은 업그레이드 창(장비·장치·강화·명인)을 엽니다. 명인 승급으로 인장을 모으면 다음 회차가 영구히 빨라집니다.',
    close: '닫기',
    reset: '초기화', resetConfirm: '모든 진행을 지우고 처음부터 시작할까요?',
    resetDone: '새 테이블을 차렸습니다',
    prestige: '분류 명인',
    prestigeBody: '테이블을 비우고 명인 인장을 받습니다. 자금과 설비는 초기화되지만, 인장마다 모든 정산이 영구히 +15% 오릅니다.',
    prestigeDo: '인장 받기', prestigeNeed: '누적 {n} 이상 필요',
    wave: '정렬 파동', pinch: '집기', wide: '쓸기',
    hintStrip: '좌클릭 집기 · 우클릭 쓸기 · 휠 각도',
    binLabel: '불량 폐기', binSub: '탄 알갱이 · 돌멩이를 여기로',
    contaminated: '오염됨 · 불순물 제거',
    cashContaminated: '혼합 폐기 정산 · 순도 {p}%',
    impurityLeft: '불순물 {n}개 남음',
    cleanup: '불량 정리 +{m}',
    feverCharged: '피버 충전 완료',
    feverOn: '골든 피버! {s}초',
    feverEnd: '피버 종료',
    streakUp: '연속 ×{m}',
    streakBroken: '연속 끊김 — 순도 92% 이상 유지',
    tinyTray: '소량 정산 — 연속 배율은 배치의 20% 이상부터',
    defectWeight: '불량 알갱이는 독 2.4배',
    wrongBay: '다른 베이',
    preciseDrop: '정밀 담기 +12%',
    perfect: '완벽한 분류!', gems: '원석이 깨졌습니다',
    goldFound: '황금 알갱이!',
    devicePlaced: '{name}을(를) 테이블에 놓았습니다',
    deviceMoved: '드래그해 옮길 수 있습니다',
    autoOn: '자동 정산 켜짐', autoOff: '자동 정산 꺼짐',
    pause: '일시정지', resume: '계속',
    cashToast: '{grade} 등급 · {n}개',
    hintEtch: '테이블 가장자리에 존이 표시됩니다',
    stats: '기록', statBatches: '정산 횟수', statBest: '최고 등급', statEarned: '누적 수익',
    // --- PC / Steam edition
    appEyebrow: 'PC EDITION',
    drawerTitle: '업그레이드 & 장치', drawerSub: 'TAB',
    settings: '설정', achievements: '도전과제', records: '도감 & 기록',
    zen: '젠 모드', fullscreen: '전체화면', resume: '계속하기',
    paused: '일시정지',
    settingsTitle: '설정', settingsSub: 'PAUSE / SETTINGS',
    secAudio: '오디오', secDisplay: '화면', secSave: '저장 데이터',
    volMaster: '마스터 음량', volAsmr: '곡물 마찰음 ASMR', volSfx: '효과음 · 정산음',
    particles: '파티클 밀도', shadows: '그림자 품질', fpsCounter: 'FPS 표시',
    qOff: '끔', qLow: '낮게', qMid: '보통', qHigh: '높게',
    exportSave: '세이브 내보내기', importSave: '세이브 가져오기', importDone: '세이브를 불러왔습니다', importFail: '세이브 파일을 읽을 수 없습니다',
    saveHint: 'Steam Cloud · 백업용 JSON',
    achTitle: '도전과제', achSub: 'ACHIEVEMENTS', achUnlocked: '{DONE} / {TOTAL} 달성',
    achToast: '도전과제 달성',
    recTitle: '기록', recPlayTime: '플레이 시간', recSorted: '분류한 알갱이',
    recGold: '황금 알갱이', recMoney: '누적 정산', recBest: '최고 등급',
    recStages: '스테이지 기록', recNoData: '아직 기록이 없습니다',
    colStage: '스테이지', colBest: '최고 등급', colPurity: '최고 순도', colCashes: '정산',
    zenHint: '젠 모드 · H 로 돌아오기', zenOn: '젠 모드 — 테이블만 남겼습니다',
    toolLocked: '{name} — 아직 보유하지 않았습니다 (Tab 업그레이드 창에서 구매)',
    mechLocked: '{name} — 장비 탭에서 해금해야 쓸 수 있습니다',
    toolLockedPrice: '{name} — {n} 에 Tab 업그레이드 창에서 살 수 있습니다',
    toolSwitched: '{name}(으)로 바꿈',
    fpsToggle: 'FPS 표시', saveSpeed: '세이브', keyHelp: '키 안내',
    tipsTitle: 'PC 조작', tipsSweep: '쓸기', tipsPinch: '집기', tipsPlow: 'V자', tipsSpread: '벌림',
    tipsCash: '정산', tipsDrawer: '설비', tipsZen: '젠', tipsPause: '설정', tipsTool: '도구',
    // --- v7 장비 진화 트리
    gearTitle: '분류 장비', gearSub: 'GEAR · TIER 1~6',
    gearTier: 'TIER {n}', gearEvolved: '{name} 진화 완료!', gearEquipped: '{name} 장착',
    gearLockedPrev: '{prev} 진화 후 해금', gearMaxTier: '최종 장비',
    gearTrait: '능ς', gearSwap: '1~6 즉시 교체', gearNow: '장착 중',
    gearEvolve: '진화', gearSelect: '장착',
    sieveDrop: '체 통과 +{n}', sieveBig: '큰 알갱이는 체에 남습니다', sieveName: '체',
    slotName: '슬롯 입구', railName: '경사 홈', staticName: '정전기판', dividerName: '칸막이',
    staticOn: '정전기 충전! {s}초', staticEnd: '정전기 방전', magnetSweepOn: '자석 스윕 — 젓가락에 자성이 붙었습니다',
    parLabel: '목표 {t}',
    condRush: '쾌속 목표', condMiss: '클릭 실수', condWrong: '반대 접시 오입',
    condParS: '목표 {t} 이내', condParRush: '쾌속 {t} 이내',
    cashGaps: 'SSS까지 — {items}', cashNoGap: 'SSS 조건 충족',
    condTitle: '정산 등급 조건', condSub: 'GRADE REQUIREMENTS',
    condVolume: '배치 물량', condMisplace: '오분류', condDefect: '불량 폐기',
    condPurity: '순도', condTime: '목표 시간', condCombo: '연속 정산',
    condSpeed: '처리 속도', condRateNow: '{n}알/초', condParBlitz: '최속 {t} 이내',
    condHelp: '등급은 정확도 등급과 속도 등급 중 낮은 쪽입니다. 정확도는 물량·순도·오분류·불량 폐기(SSS는 헛집기 0·오입 0)로, 속도는 초당 처리한 알갱이 수(개/초)로 정합니다. 목표 시간은 알갱이 수에 비례해서 늘어나므로 물량이 많아도 불이익이 없습니다. 초반 나무 젓가락은 아무리 깨끗해도 C~D, 집기 개수·줍기 반경·장비 진화·장치로 처리량이 오르면 A→S, 중후반 장비에서 무실수·무오입으로 밀어붙이면 SS~SSS입니다.',
    condLeft: '남은 조건', condDone: '등급 조건 충족',
    condNow: '현재 예상', condPar: '목표 {t} · 경과 {e}',
    condOk: '충족', condNo: '미달',
    // --- v8: 업그레이드 창 (3탭)
    winTitle: '업그레이드', winSub: 'UPGRADE TABLE',
    tabGear: '장비', tabDevice: '장치', tabUpgrade: '강화',
    gearSection: '분류 장비', gearSectionSub: '젓가락 → 핀셋 → 스크래퍼 → 진공 노즐 → 프리즘',
    modeSection: '분류 방식', modeSectionSub: '필요한 방식만 사서 쓰세요 · Q로 전환',
    modeBasic: '기본 조작', modeBasicDesc: '좌클릭으로 집고, 우클릭 드래그로 씁니다',
    modeBuy: '해금', modeLocked: '미해금', modeInUse: '사용 중', modeEquip: '사용',
    modeLockedToast: '장비 탭에서 분류 방식을 먼저 해금하세요',
    modeCycleHint: 'Q 로 해금한 방식 전환',
    deviceSection: '분리 장치', deviceSectionSub: '사면 테이블 위에 놓입니다 · 언제든 끄고 켤 수 있어요',
    deviceLockedStage: 'STAGE {n} 에서 열립니다',
    upSectionNow: '지금 살 수 있는 강화', upSectionTeaser: '다음 단계 미리보기',
    upTier: '{n}단계', upTeaserLock: '이전 단계 강화를 사면 열립니다',
    upProgress: '{done} / {total} 강화 완료',
    upAllSeen: '모든 강화를 확인했습니다',
    upEmpty: '지금은 살 수 있는 강화가 없습니다',
    upLeft: '다음 단계까지 {n}개 더 사면 새 강화가 열립니다',
    // --- v9: 아이콘 타일 · 호버 툴팁 · 송풍기
    tileHint: '아이콘에 마우스를 올리면 자세한 설명이 뜹니다',
    tipNow: '현재', tipNext: '다음', tipMaxed: '최대', tipLevel: 'Lv.{lv} / {max}',
    tipHotkey: '단축키', tipClickBuy: '클릭해서 구매', tipClickEquip: '클릭해서 장착',
    tipEquipped: '장착 중', tipOwned: '보유', tipLockedPrev: '{prev} 필요',
    tipMoveLocked: '송풍기 위치 이동 강화를 사면 끌어서 옮길 수 있습니다',
    tipMoveOn: '몸통을 끌어서 옮기고, 끄는 동안 휠로 각도를 돌립니다',
    tipDeviceOn: '켜짐 — 클릭하거나 {k} 로 끕니다',
    tipDeviceOff: '꺼짐 — 클릭하거나 {k} 로 켭니다',
    tipBuyStage: 'STAGE {n} 에서 구매할 수 있습니다',
    deviceOn: '{name} 켜짐', deviceOff: '{name} 꺼짐',
    deviceNotOwned: '{name} — 장치 탭에서 먼저 구매하세요',
    deviceMovedTip: '드래그로 옮기고 휠로 돌려 보세요',
    blowerTurned: '송풍기 각도 {n}°',
    // --- v10 (19개 수정)
    tileCanBuy: '지금 구매', tileShort: '자금 부족',
    needMoneyTitle: '돈이 부족합니다',
    newGame: '새 게임',
    newGameTitle: '새 게임을 시작할까요?',
    newGameBody: '지금 세이브와 인게임 상태를 모두 지우고 STAGE 01부터 새로 시작합니다.',
    newGameKeep: '되돌릴 수 없습니다 — 기록과 보유 자금도 함께 지워집니다.',
    newGameYes: '새로 시작',
    newGameOn: '새 게임 — STAGE 01부터 시작합니다',
    comboExpired: '연속 끊김 — 시간이 지나 콤보가 식었습니다',
    comboWarning: '연속 유지 {s}초 남음',
    sieveBonusText: '체 통과 {n}알 · 정산 +{p}%',
    spreadLabel: '벌림 {p}%', angleLabel: '각도 {d}°',
    // --- v10.3 조작 안내 팝업
    introTitle: '이렇게 하면 됩니다',
    introOk: '시작하기',
    introHint: '닫으면 바로 시작합니다 · Esc 로도 닫힙니다',
    // --- v11: Space 액티브 스킬 · 자동화 · 명인(환생) · 덩어리
    skillName: '진공 정렬 파동',
    skillReady: 'Space · 정렬 파동',
    skillCool: '충전 {s}s',
    skillCast: '정렬 파동!',
    skillNoMana: '아직 충전 중입니다',
    skillCharged: '파동이 피버 게이지를 채웠습니다 +{p}%',
    autoShare: '자동 처리',
    autoShareVal: '{p}%',
    autoNone: '장치를 놓으면 자동 처리가 시작됩니다',
    clumpBreak: '덩어리 분쇄! +{m}',
    clumpHint: '뭉친 덩어리는 Space 파동이나 빠른 쓸기로 깨집니다',
    tabMaster: '명인',
    masterTitle: '명인 승급 · 공방 확장',
    masterSub: 'PRESTIGE',
    masterRank: '명인 등급',
    masterNext: '다음 등급',
    masterSeals: '보유 인장 {n}개',
    masterStart: '시작 자동화',
    masterPerk: '명인 특성',
    masterDo: '명인 승급 (+인장 1)',
    masterNeed: '이번 회차 ₩{n} 더 벌면 승급',
    masterReady: '지금 승급할 수 있습니다',
    masterKeep: '장비·설비·자금은 초기화되지만 인장과 특성은 영구히 남습니다',
    gearPickup: '집기 한 번',
    gearPickupVal: '{n}알',
    gearSweepW: '쓸기 폭',
    gearVerbs: '이 단계가 더해 주는 것',
    gearChain: '장비 진화 순서',
    gearChainNote: '1~6 숫자키로 보유 장비를 바로 바꿉니다',
    pickupChip: '집기 {n}알',
    // --- v12: 체인·변이 알갱이·해금 창·접시 테두리
    chainChip: '체인 {n}',
    chainMult: '체인 ×{m}',
    chainStart: '체인 시작 — 정확히 담을수록 배율이 오릅니다',
    chainMilestone: '체인 {n}! 정산 배율 ×{m}',
    chainBroken: '체인 끊김 — {why}',
    chainWhyWrong: '틀린 접시', chainWhyMiss: '헛집기', chainWhyDefect: '불량이 접시에', chainWhyTime: '시간 초과',
    rimBlocked: '접시에는 쓸어 넣을 수 없습니다 — 집어서 담으세요',
    rimBounce: '턱!',
    resonanceOn: '공명 알갱이! 주변 같은 종류를 끌어옵니다',
    resonanceBurst: '공명 연쇄 +{n}알',
    gemBurst: '원석 덩어리 분쇄! +{m}',
    gemNeedForce: '원석 덩어리는 쓸기 힘이 더 세야 깨집니다',
    goldRushOn: '황금 타임! {s}초 — 황금·공명이 쏟아집니다',
    goldRushEnd: '황금 타임 종료',
    shockOn: '쓸기 충격파!',
    shockRail: '진동 레일 과충전! {s}초',
    unlockTitle: '새 스테이지 해금',
    unlockBody: '누적 정산 ₩{n} 달성 — STAGE {id} · {name}',
    unlockGoal: '목표 · {goal}',
    unlockKinds: '새 알갱이 · {kinds}',
    unlockGo: '지금 바로 이동',
    unlockStay: '나중에 (스테이지 창에서)',
    unlockMany: '한 번에 {n}개 스테이지가 열렸습니다',
    colorPickOn: '동색 선별 집기 — 이제 같은 종류만 담깁니다',
    colorPickOff: '동색 선별 집기 꺼짐 — 가장 가까운 알갱이부터 담습니다',
    sweepForceChip: '쓸기 힘 ×{m}',
  },
  en: {
    brand: 'Calm Grain Table',
    tagline: 'TOP-DOWN TABLE SORTING',
    money: 'BALANCE',
    panelTitle: 'Sorting Gear',
    panelEyebrow: 'TABLETOP',
    tools: 'Gear evolution', toolsNote: 'keys 1-6',
    devices: 'Separators', devicesNote: 'drag onto the table',
    upgrades: 'Upgrades',
    cash: 'Cash in', cashSub: 'what you sorted',
    next: 'New batch',
    auto: 'Auto cash',
    best: 'Best', total: 'Total', batch: 'BATCH', left: 'Grains left',
    purity: 'Purity', sorted: 'sorted',
    start: 'Pour first batch', cont: 'Continue',
    titleDesc: 'Grains poured on a pale wooden table.\nSweep them left and right with chopsticks.',
    buy: 'Buy', use: 'In use', equip: 'Use', max: 'MAX', locked: 'Locked',
    notEnough: 'Not enough money',
    bought: '{name} purchased',
    upgraded: '{name} Lv.{lv}',
    equipMe: '{name} equipped',
    stageLocked: 'Unlock at STAGE {n}',
    stageNeed: 'Opens at {n} earned',
    unlockStage: 'Unlock',
    stageNow: 'Current',
    help: 'Controls', helpTitle: 'How to play',
    helpBody: 'Left-click to pinch exactly what the tool tip points at and carry it over.\nRight-drag to sweep the pair (or the blade) across the stone and shove the pile along (Shift+right = wide V).\nKeys 1-6 swap the gear you own; Q cycles the styles you unlocked. Buy the next tier in [Tab] > Gear.\nShift+1~4 toggle the table devices (blower, vibrator, magnet, robot). With Move the Blower you can drag the nozzle around and wheel to turn it.\nSpace taps the table to loosen a clump; from stage 3 it also works the sieve, slots, grooves and plates.\nDefect grains poison a bay; drop them in the middle bin for a bonus.',
    close: 'Close',
    reset: 'Reset', resetConfirm: 'Erase all progress and start over?',
    resetDone: 'A fresh table is set',
    prestige: 'Mastery',
    prestigeBody: 'Clear the table and take a seal. Money and gear reset, but every seal raises all payouts by +15% permanently.',
    prestigeDo: 'Take seal', prestigeNeed: 'Needs {n} earned',
    wave: 'Tap', pinch: 'Pinch', wide: 'V-plow',
    hintStrip: 'L: pick · R-drag: sweep · wheel: angle',
    binLabel: 'DEFECT BIN', binSub: 'burnt grains & pebbles',
    contaminated: 'Contaminated · clear it out',
    cashContaminated: 'Mixed scrap · {p}%',
    impurityLeft: '{n} impurities left',
    cleanup: 'defects cleared +{m}',
    feverCharged: 'Fever charged',
    feverOn: 'GOLDEN FEVER! {s}s',
    feverEnd: 'Fever over',
    streakUp: 'Streak ×{m}',
    streakBroken: 'Streak lost — keep 92%+',
    tinyTray: 'Small tray — streaks need 20% of a batch',
    defectWeight: 'defect grains poison 2.4x',
    wrongBay: 'wrong bay',
    preciseDrop: 'precise drop +12%',
    perfect: 'Perfect sort!', gems: 'A gem cracked',
    goldFound: 'Golden grain!',
    devicePlaced: '{name} placed on the table',
    deviceMoved: 'drag to move it',
    autoOn: 'Auto cash on', autoOff: 'Auto cash off',
    pause: 'Paused', resume: 'Resume',
    cashToast: '{grade} · {n} grains',
    hintEtch: 'Zones are etched at the table edges',
    stats: 'Records', statBatches: 'Cash-ins', statBest: 'Best', statEarned: 'Total earned',
    // --- PC / Steam edition
    appEyebrow: 'PC EDITION',
    drawerTitle: 'Upgrades & Devices', drawerSub: 'TAB',
    settings: 'Settings', achievements: 'Achievements', records: 'Collection & Records',
    zen: 'Zen Mode', fullscreen: 'Fullscreen', resume: 'Resume',
    paused: 'Paused',
    settingsTitle: 'Settings', settingsSub: 'PAUSE / SETTINGS',
    secAudio: 'Audio', secDisplay: 'Display', secSave: 'Save data',
    volMaster: 'Master volume', volAsmr: 'Grain friction ASMR', volSfx: 'Effects & cash-in',
    particles: 'Particle density', shadows: 'Shadow quality', fpsCounter: 'FPS counter',
    qOff: 'Off', qLow: 'Low', qMid: 'Mid', qHigh: 'High',
    exportSave: 'Export save', importSave: 'Import save', importDone: 'Save loaded', importFail: 'Could not read that save file',
    saveHint: 'JSON for Steam Cloud / backup',
    achTitle: 'Achievements', achSub: 'ACHIEVEMENTS', achUnlocked: '{DONE} / {TOTAL} unlocked',
    achToast: 'Achievement unlocked',
    recTitle: 'Records', recPlayTime: 'Play time', recSorted: 'Grains sorted',
    recGold: 'Golden grains', recMoney: 'Total earned', recBest: 'Best grade',
    recStages: 'Stage records', recNoData: 'No records yet',
    colStage: 'Stage', colBest: 'Best', colPurity: 'Best purity', colCashes: 'Cash-ins',
    zenHint: 'Zen Mode · H to return', zenOn: 'Zen Mode — table only',
    toolLocked: '{name} — not owned yet (buy in the Tab upgrade window)',
    mechLocked: '{name} — unlock it in the Gear tab first',
    toolLockedPrice: '{name} — buy it for {n} in the Tab upgrade window',
    toolSwitched: 'Switched to {name}',
    fpsToggle: 'FPS counter', saveSpeed: 'Save', keyHelp: 'Keys',
    tipsTitle: 'PC controls', tipsSweep: 'sweep', tipsPinch: 'pinch', tipsPlow: 'V-plow', tipsSpread: 'spread',
    tipsCash: 'cash in', tipsDrawer: 'drawer', tipsZen: 'zen', tipsPause: 'settings', tipsTool: 'tools',
    // --- v7 gear evolution tree
    gearTitle: 'Gear evolution', gearSub: 'GEAR EVOLUTION · TIER 1-6',
    gearTier: 'TIER {n}', gearEvolved: '{name} evolved!', gearEquipped: '{name} equipped',
    gearLockedPrev: 'Evolve {prev} first', gearMaxTier: 'Final gear',
    gearTrait: 'Trait', gearSwap: 'swap with 1-6', gearNow: 'Equipped',
    gearEvolve: 'Evolve', gearSelect: 'Equip',
    sieveDrop: 'through the sieve +{n}', sieveBig: 'big grains stay on the sieve', sieveName: 'Sieve',
    slotName: 'Slot mouth', railName: 'Groove', staticName: 'Static plate', dividerName: 'Divider',
    staticOn: 'Static charge! {s}s', staticEnd: 'Static discharged', magnetSweepOn: 'Magnet sweep — the chopsticks are magnetised',
    parLabel: 'par {t}',
    condRush: 'Rush target', condMiss: 'Click misses', condWrong: 'Wrong-plate entries',
    condParS: 'within {t}', condParRush: 'rush {t}',
    cashGaps: 'to SSS — {items}', cashNoGap: 'SSS ready',
    condTitle: 'Grade requirements', condSub: 'GRADE REQUIREMENTS',
    condVolume: 'Batch volume', condMisplace: 'Misplaced', condDefect: 'Defects binned',
    condPurity: 'Purity', condTime: 'Par time', condCombo: 'Streak',
    condSpeed: 'Throughput', condRateNow: '{n}/s', condParBlitz: 'blitz {t}',
    condHelp: 'Your grade is the lower of your accuracy grade and your speed grade. Accuracy comes from volume, purity, misplacement and defects binned (SSS also needs zero click misses and zero wrong-plate entries); speed is grains sorted per second. The time target scales with the number of grains, so a bigger batch is never a penalty. Wooden chopsticks stay at C~D however clean you are; pinch count, pickup reach, gear tiers and devices lift you to A then S, and the late-game kit plus a flawless rush opens SS~SSS.',
    condLeft: 'Still needed', condDone: 'All conditions met',
    condNow: 'Projected', condPar: 'par {t} · elapsed {e}',
    condOk: 'OK', condNo: 'short',
    // --- v8: upgrade window (3 tabs)
    winTitle: 'Upgrades', winSub: 'UPGRADE TABLE',
    tabGear: 'Gear', tabDevice: 'Devices', tabUpgrade: 'Upgrades',
    gearSection: 'Sorting gear', gearSectionSub: 'chopsticks -> tweezers -> scraper -> nozzle -> prism',
    modeSection: 'Sorting styles', modeSectionSub: 'Buy the ones you like · cycle with Q',
    modeBasic: 'Basic controls', modeBasicDesc: 'Left click to pick, right drag to sweep',
    modeBuy: 'Unlock', modeLocked: 'Locked', modeInUse: 'In use', modeEquip: 'Use',
    modeLockedToast: 'Unlock the style in the Gear tab first',
    modeCycleHint: 'Q cycles unlocked styles',
    deviceSection: 'Separators', deviceSectionSub: 'Bought devices sit on the table — toggle anytime',
    deviceLockedStage: 'Opens at STAGE {n}',
    upSectionNow: 'Available now', upSectionTeaser: 'Next tier preview',
    upTier: 'Tier {n}', upTeaserLock: 'Buy an upgrade in the previous tier to open this',
    upProgress: '{done} / {total} upgrades',
    upAllSeen: 'Every upgrade is on the table',
    upEmpty: 'Nothing to buy right now',
    upLeft: '{n} more in this tier opens the next',
    // --- v9: icon tiles, hover tooltips, blower
    tileHint: 'Hover an icon for the full story',
    tipNow: 'Now', tipNext: 'Next', tipMaxed: 'MAX', tipLevel: 'Lv.{lv} / {max}',
    tipHotkey: 'Hotkey', tipClickBuy: 'Click to buy', tipClickEquip: 'Click to equip',
    tipEquipped: 'Equipped', tipOwned: 'Owned', tipLockedPrev: 'needs {prev}',
    tipMoveLocked: 'Buy Move the Blower to drag it around the table',
    tipMoveOn: 'Drag the body to move it, wheel while dragging to turn it',
    tipDeviceOn: 'On — click or press {k} to switch off',
    tipDeviceOff: 'Off — click or press {k} to switch on',
    tipBuyStage: 'Available at STAGE {n}',
    deviceOn: '{name} on', deviceOff: '{name} off',
    deviceNotOwned: '{name} — buy it in the Devices tab first',
    deviceMovedTip: 'Drag to move, wheel to turn',
    blowerTurned: 'Blower angle {n}°',
    // --- v10 (19 fixes)
    tileCanBuy: 'BUY NOW', tileShort: 'NEED CASH',
    needMoneyTitle: 'Not enough money',
    newGame: 'New game',
    newGameTitle: 'Start a new game?',
    newGameBody: 'This wipes the current save and in-game state and starts again from STAGE 01.',
    newGameKeep: 'This cannot be undone — records and money go with it.',
    newGameYes: 'Start over',
    newGameOn: 'New game — starting from STAGE 01',
    comboExpired: 'Combo expired — the streak cooled down',
    comboWarning: 'Combo {s}s left',
    sieveBonusText: 'Sieve x{n} · cash +{p}%',
    spreadLabel: 'Spread {p}%', angleLabel: 'Angle {d}°',
    // --- v10.3 control card popup
    introTitle: 'How to play',
    introOk: 'Start',
    introHint: 'Close to begin · Esc also closes',
    // --- v11
    skillName: 'Sort Wave',
    skillReady: 'Space · Sort Wave',
    skillCool: 'charging {s}s',
    skillCast: 'Sort Wave!',
    skillNoMana: 'Still charging',
    skillCharged: 'The wave charged the fever meter +{p}%',
    autoShare: 'Auto handled',
    autoShareVal: '{p}%',
    autoNone: 'Place a device to start automating',
    clumpBreak: 'Clump smashed! +{m}',
    clumpHint: 'Break clumps with the Space wave or a fast sweep',
    tabMaster: 'Master',
    masterTitle: 'Mastery · Workshop Expansion',
    masterSub: 'PRESTIGE',
    masterRank: 'Master rank',
    masterNext: 'Next rank',
    masterSeals: '{n} seals',
    masterStart: 'Starting automation',
    masterPerk: 'Master perks',
    masterDo: 'Ascend (+1 seal)',
    masterNeed: '₩{n} more this run to ascend',
    masterReady: 'You can ascend right now',
    masterKeep: 'Gear, works and money reset; seals and perks stay forever',
    gearPickup: 'per pinch',
    gearPickupVal: '{n} grains',
    gearSweepW: 'sweep width',
    gearVerbs: 'What this tier adds',
    gearChain: 'Evolution chain',
    gearChainNote: 'Press 1~6 to swap the gear you own',
    pickupChip: '{n} per pinch',
    // --- v12
    chainChip: 'Chain {n}',
    chainMult: 'Chain x{m}',
    chainStart: 'Chain started — keep placing into the right tray',
    chainMilestone: 'Chain {n}! Payout x{m}',
    chainBroken: 'Chain broken — {why}',
    chainWhyWrong: 'wrong tray', chainWhyMiss: 'empty click', chainWhyDefect: 'defect in a tray', chainWhyTime: 'too slow',
    rimBlocked: 'You cannot sweep grains into a tray — pinch and place them',
    rimBounce: 'clink',
    resonanceOn: 'Resonance grain! Drags same-kind neighbours in',
    resonanceBurst: 'Resonance chain +{n}',
    gemBurst: 'Gem cluster crushed! +{m}',
    gemNeedForce: 'Gem clusters need a stronger sweep force',
    goldRushOn: 'Gold Rush! {s}s — golden and resonant grains rain',
    goldRushEnd: 'Gold Rush over',
    shockOn: 'Sweep shockwave!',
    shockRail: 'Sort rail overcharged! {s}s',
    unlockTitle: 'New stage unlocked',
    unlockBody: 'Total earnings reached {n} — STAGE {id} · {name}',
    unlockGoal: 'Goal · {goal}',
    unlockKinds: 'New grains · {kinds}',
    unlockGo: 'Go there now',
    unlockStay: 'Later (Stage window)',
    unlockMany: '{n} stages opened at once',
    colorPickOn: 'Same-colour pinch — only the first kind is carried',
    colorPickOff: 'Same-colour pinch off — nearest grains first',
    sweepForceChip: 'Sweep force x{m}',
  }
};

export function t(lang, key, vars) {
  const a = STR[lang] || STR.kr;
  let s = a[key] != null ? a[key] : (STR.kr[key] != null ? STR.kr[key] : key);
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

export function gradeFor(purity) {
  for (let i = 0; i < GRADES.length; i++) {
    const g = GRADES[i];
    if (purity >= g.min) return g;
  }
  return GRADES[GRADES.length - 1];
}

export function fmt(n) {
  const v = Math.round(n);
  if (v >= 1e9) return (v / 1e9).toFixed(2).split('.00').join('') + 'B';
  return v.toLocaleString('ko-KR');
}

export function fmtMoney(n) { return '₩ ' + fmt(n); }
