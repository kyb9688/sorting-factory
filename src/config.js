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

export const MECH_MODES = [
  { id: 'brush', key: '1', name: { kr: '자유 브러시', en: 'Free Brush' }, desc: { kr: '마우스 이동 방향으로 각도가 자동 회전하며 부드럽게 쓸기', en: 'Auto-aligns angle to mouse direction' } },
  { id: 'color_magnet', key: '2', name: { kr: '동색 자석집기', en: 'Color Magnet' }, desc: { kr: '집게 사거리를 2배로 늘려 같은 종류 알갱이를 멀리서도 한 번에 흡착', en: 'Doubles pinch reach for matching grains' } },
  { id: 'wedge', key: '3', name: { kr: 'V자 가르기', en: 'V-Wedge Split' }, desc: { kr: '커서 중앙을 기준으로 알갱이를 양옆으로 시원하게 가름', en: 'Splits piles left and right' } },
  { id: 'vortex', key: '4', name: { kr: '회오리 집결', en: 'Vortex Gather' }, need: 'vortexMode', desc: { kr: '주변 알갱이를 커서 소용돌이로 모아 한 번에 이동', en: 'Swirls nearby grains together' } },
  { id: 'flick', key: '5', name: { kr: '톡! 스냅튕기기', en: 'Snap Flick' }, desc: { kr: '드래그 스냅 방향으로 알갱이 무리를 경쾌하게 튕겨 보냄', en: 'Flicks clusters along swipe vector' } }
];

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
// Grains carried in by pinch and set down in the right bay earn a premium.
export const PRECISE_BONUS = 1.12;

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
    hint: '좌클릭: 콕 집기 · 우클릭 드래그: 쓸기 · 1~6: 장비 진화/교체'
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
    cap: 1.15, unlockCost: 12000,
    gimmick: null,
    hint: '좁쌀이 훨씬 가볍습니다. 진동 분리 바를 세워 보세요.'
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
    cap: 1.3, unlockCost: 77000,
    gimmick: { type: 'sieve' },
    hint: '체 위에 무리를 올리고 Space — 작은 모래만 아래 베이로 빠집니다.'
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
    cap: 1.2, unlockCost: 300000,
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
    cap: 1.1, unlockCost: 1500000,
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
    cap: 1.15, unlockCost: 1800000,
    gimmick: { type: 'static' },
    hint: '판 위에 Space로 정전기를 충전하면 가벼운 꽃잎·찻잎이 판 쪽으로 빨려 옵니다.'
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
    cap: 1.1, unlockCost: 2500000,
    gimmick: { type: 'dividers' },
    hint: '모서리 사이 칸막이가 보석이 반대편으로 흘러가는 걸 막습니다. 모두 충격에 약합니다.'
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
    hint: '젓가락이 자성을 띱니다. 쓸면 나노칩·쇠구슬이 따라붙어요. 2시간 여정의 대미!'
  }
];

// ─── 분류 장비 진화 트리 (v7) ─────────────────────────────────────────
// 한 자루의 젓가락이 돈을 모을수록 상위 장비로 '진화'한다. 각 단계는 단순
// 스탯만이 아니라 외형(look)·물리/조작 능력(fx)·ASMR 음색(sound)이 함께 바뀐다.
//   fx.magnet  : 동색 자석 흡착 반경 배율 (핀셋)
//   fx.heavy   : 블레이드가 알갱이를 싣고 가는 정도 (스크래퍼)
//   fx.vacuum  : 커서 주변 동색 알갱이를 빨아들이는 반경(px, scale 전)
//   fx.split   : 커서 주변 알갱이를 제 베이 방향으로 갈라 밀어내는 반경(px)
// 비용은 기존 2시간 경제(스테이지 해금 1.2만~1,000만)에 맞춰 단계적으로 오른다.
export const GEAR = [
  {
    id: 'wood', tier: 1, cost: 0,
    name: { kr: '나무 젓가락', en: 'Wooden Chopsticks' },
    short: { kr: '나무', en: 'WOOD' },
    desc: { kr: '1알씩 콕 집고 가볍게 쓸어내는 기본 장비', en: 'Basic: one grain at a time, a light sweep' },
    trait: { kr: '정밀 집기 1알 · 기본 쓸기', en: 'Precision pick x1 · basic sweep' },
    look: 'wood', sound: 'wood',
    len: 168, gap: 17, thick: 2.9, push: 1.0, grab: 15, extraCap: 0, blade: 0
  },
  {
    id: 'bamboo', tier: 2, cost: 1200,
    name: { kr: '옻칠 대나무 젓가락', en: 'Lacquered Bamboo Chopsticks' },
    short: { kr: '대나무', en: 'BAMBOO' },
    desc: { kr: '그립 홈이 파인 넓은 몸체 — 쓸기 반경이 넓어지고 2알까지 집힌다', en: 'Grip grooves: wider sweep, two grains per pinch' },
    trait: { kr: '쓸기 반경 +45% · 연속 2알 집기', en: 'Wider sweep · 2-grain pinch' },
    look: 'bamboo', sound: 'bamboo',
    len: 192, gap: 26, thick: 4.0, push: 1.32, grab: 17, extraCap: 1, blade: 0, glide: 1.25
  },
  {
    id: 'titanium', tier: 3, cost: 8000,
    name: { kr: '정밀 티타늄 핀셋', en: 'Precision Titanium Tweezers' },
    short: { kr: '핀셋', en: 'TWEEZERS' },
    desc: { kr: '날렵한 메탈 핀셋 — 동색 자석 흡착과 빠른 픽업, 맑은 메탈 틱', en: 'Sharp metal tweezers: same-kind magnet pull, fast pickup, bright tick' },
    trait: { kr: '동색 자석 흡착 1.9배 · 빠른 픽업', en: 'Same-kind magnet x1.9 · fast pickup' },
    look: 'titanium', sound: 'metal',
    len: 152, gap: 9, thick: 1.9, push: 0.88, grab: 24, extraCap: 2, blade: 0,
    pinchSpeed: 30, fx: { magnet: 1.9, magnetCap: 2 }
  },
  {
    id: 'scraper', tier: 4, cost: 26000,
    name: { kr: '실리콘 와이드 스크래퍼', en: 'Silicone Wide Scraper' },
    short: { kr: '스크래퍼', en: 'SCRAPER' },
    desc: { kr: '넓은 블레이드 — 무더기를 묵직하게 통째로 쓱 밀어내는 쓸기 쾌감', en: 'Wide blade: shove a whole heap with one heavy stroke' },
    trait: { kr: '한 번에 무더기 쓸기 · 부드러운 실리콘 마찰음', en: 'Whole-pile push · soft silicone friction' },
    look: 'silicone', sound: 'silicone',
    len: 150, gap: 58, thick: 5.0, push: 1.78, grab: 20, extraCap: 2, blade: 1,
    fx: { heavy: 0.4 }
  },
  {
    id: 'vacuum', tier: 5, cost: 120000,
    name: { kr: '공압 진공 노즐', en: 'Pneumatic Vacuum Nozzle' },
    short: { kr: '진공', en: 'VACUUM' },
    desc: { kr: '노즐 흡입 링 — 좌클릭 홀드나 쓸기로 주변 동색 알갱이를 쏙쏙 빨아들여 커서로 모은다', en: 'Intake ring: hold or sweep to suck nearby same-kind grains to the cursor' },
    trait: { kr: '동색 흡입 · 바람/흡입 ASMR', en: 'Same-kind intake · air ASMR' },
    look: 'vacuum', sound: 'air',
    len: 156, gap: 22, thick: 3.2, push: 1.12, grab: 20, extraCap: 3, blade: 0,
    fx: { vacuum: 132 }
  },
  {
    id: 'prism', tier: 6, cost: 520000,
    name: { kr: '프리즘 음파 정렬기', en: 'Prism Sonic Aligner' },
    short: { kr: '프리즘', en: 'PRISM' },
    desc: { kr: '빛나는 프리즘 링 — 커서 주변을 훑으면 다른 종류가 좌우 베이로 갈라져 밀려나는 최종 분류 장비', en: 'Prism ring: one pass fans different grains apart toward their bays' },
    trait: { kr: '음파 분리 · 좌우 베이 자동 정렬', en: 'Sonic split · auto left/right alignment' },
    look: 'prism', sound: 'prism',
    len: 164, gap: 30, thick: 3.6, push: 1.4, grab: 22, extraCap: 3, blade: 0,
    fx: { split: 152, splitPush: 420 }
  }
];

// Backwards-compatible alias: older modules/saves still say TOOLS.
export const TOOLS = GEAR;

export const DEVICES = {
  blower: {
    id: 'blower', unlockStage: 1,
    name: { kr: '송풍 노즐', en: 'Air Nozzle' },
    desc: { kr: '가벼운 알갱이만 밀어낸다', en: 'A stream that moves light grains' },
    icon: 'wind',
    costs: [2400, 7500, 22000, 65000], maxLevel: 4, w: 56, h: 30
  },
  vibrator: {
    id: 'vibrator', unlockStage: 2,
    name: { kr: '진동 분리 바', en: 'Vibrating Bar' },
    desc: { kr: '작은 알갱이만 틈으로 빠져나간다', en: 'Small grains slip through the gap' },
    icon: 'wave',
    costs: [8500, 24000, 68000, 180000], maxLevel: 4, w: 210, h: 16
  },
  magnet: {
    id: 'magnet', unlockStage: 3,
    name: { kr: '자석 바', en: 'Magnet Bar' },
    desc: { kr: '쇠붙이만 끌어모은다', en: 'Pulls only metal in' },
    icon: 'magnet',
    costs: [28000, 75000, 190000, 480000], maxLevel: 4, w: 26, h: 150
  },
  robot: {
    id: 'robot', unlockStage: 3,
    name: { kr: '보조 로봇 젓가락', en: 'Auto-Chopstick Arm' },
    desc: { kr: '헤매는 알갱이를 알아서 밀어준다', en: 'Wanders the table fixing strays' },
    icon: 'robot',
    costs: [45000, 120000, 300000, 750000], maxLevel: 4, w: 64, h: 64
  }
};

export const UPGRADES = [
  // ─── 기본 & 물량/조작 수치 강화 (14종) ───
  {
    id: 'batch', max: 8, costs: [750, 2800, 9500, 32000, 110000, 380000, 1400000, 5500000],
    cat: 'volume',
    name: { kr: '배치 물량 확장', en: 'Batch Size' },
    desc: { kr: '알갱이가 많아지고 점점 작아진다', en: 'More grains, finer each time' },
    values: [1, 1.8, 3.0, 4.6, 6.6, 9.0, 12, 15.5, 19.5]
  },
  {
    id: 'pulse', max: 5, costs: [1100, 4200, 15000, 52000, 190000],
    cat: 'physics',
    name: { kr: '공명 톡 파동', en: 'Tap Power' },
    desc: { kr: 'Space 톡 파동 반경과 밀어내는 힘 증가', en: 'Wider, stronger table tap' },
    values: [1, 1.2, 1.45, 1.75, 2.1, 2.5]
  },
  {
    id: 'pinchCap', max: 5, costs: [1400, 6200, 24000, 95000, 380000],
    cat: 'mech',
    name: { kr: '다중 자석 집게', en: 'Multi-Pinch' },
    desc: { kr: '집기 한 번에 흡착하는 알갱이 수 증가 (Lv.0은 한 알씩)', en: 'Pinch more grains at once (Lv.0 = one by one)' },
    values: [1, 3, 5, 8, 12, 16]
  },
  {
    id: 'sweepWidth', max: 4, costs: [1600, 7200, 28000, 120000],
    cat: 'mech',
    name: { kr: '와이드 브러시 폭', en: 'Wide Brush Blade' },
    desc: { kr: '자유 브러시 쓸기 접촉 폭과 추력 강화', en: 'Wider brush sweep reach' },
    values: [1, 1.18, 1.38, 1.62, 1.9]
  },
  {
    id: 'tableWax', max: 4, costs: [2200, 9500, 38000, 160000],
    cat: 'physics',
    name: { kr: '나노 왁스 코팅', en: 'Nano Wax Coat' },
    desc: { kr: '테이블 마찰이 줄어 알갱이가 매끄럽게 미끄러짐', en: 'Smoother glide across the table' },
    values: [1, 0.84, 0.70, 0.58, 0.46]
  },
  {
    id: 'zoneMagnet', max: 4, costs: [4800, 19000, 72000, 280000],
    cat: 'physics',
    name: { kr: '트레이 가장자리 흡입', en: 'Tray Edge Pull' },
    desc: { kr: '존 경계에 닿은 알갱이를 안쪽으로 부드럽게 당김', en: 'Gently pulls rim grains into trays' },
    values: [0, 14, 26, 40, 58]
  },
  {
    id: 'gold', max: 5, costs: [3600, 16000, 64000, 260000, 1100000],
    cat: 'economy',
    name: { kr: '황금 손 연금', en: 'Golden Touch' },
    desc: { kr: '황금 알갱이(x6 가치) 등장 확률 상승', en: 'More golden grains' },
    values: [1, 1.7, 2.6, 3.8, 5.2, 7.0]
  },
  {
    id: 'reach', max: 4, costs: [2800, 13000, 48000, 180000],
    cat: 'mech',
    name: { kr: '초장거리 암', en: 'Long Reach' },
    desc: { kr: '도구와 커서 사거리가 넓어짐', en: 'Reach further across the table' },
    values: [1, 1.1, 1.2, 1.32, 1.45]
  },
  {
    id: 'airDensity', max: 3, costs: [8500, 34000, 140000],
    cat: 'physics',
    name: { kr: '공기역학 추진', en: 'Aero Push' },
    desc: { kr: '가벼운 알갱이 쓸기/회오리 반응 속도 +25%씩 상승', en: 'Faster light-grain sweep' },
    values: [1, 1.25, 1.5, 1.8]
  },
  {
    id: 'feverCharge', max: 3, costs: [12000, 48000, 210000],
    cat: 'economy',
    name: { kr: '피버 급속 충전', en: 'Fever Accelerator' },
    desc: { kr: '고순도 정산 시 골든 피버 게이지 충전량 대폭 증가', en: 'Faster Golden Fever charge' },
    values: [1, 1.35, 1.75, 2.2]
  },
  {
    id: 'comboKeep', max: 3, costs: [15000, 62000, 250000],
    cat: 'economy',
    name: { kr: '연속 정산 배율', en: 'Streak Amplifier' },
    desc: { kr: '연속 A등급 이상 정산 시 추가 배율 +25%씩 상승', en: 'Higher streak payout bonus' },
    values: [1, 1.25, 1.55, 1.9]
  },
  {
    id: 'defectBounty', max: 3, costs: [6500, 28000, 115000],
    cat: 'economy',
    name: { kr: '불량 폐기 현상금', en: 'Defect Bounty' },
    desc: { kr: '탄 알갱이·돌멩이 폐기 보너스 x2 / x4 / x8 증가', en: 'Multiplies defect disposal bonus' },
    values: [1, 2, 4, 8]
  },
  {
    id: 'trayCapacity', max: 3, costs: [22000, 92000, 420000],
    cat: 'volume',
    name: { kr: '깊은 수납 트레이', en: 'Deep Bay Trays' },
    desc: { kr: '트레이 내부 정산 배율 보너스 +12%씩 증가', en: '+12% payout per tier' },
    values: [1, 1.12, 1.25, 1.4]
  },
  {
    id: 'seal', max: 3, costs: [550000, 4200000, 28000000],
    cat: 'economy',
    name: { kr: '명인 인장 각인', en: "Master's Seal" },
    desc: { kr: '모든 정산 수익을 영구적으로 +18%씩 복리 증폭', en: '+18% payout per level' },
    values: [0, 1, 2, 3]
  },

  // ─── v3.0 색다른 규칙 변형 특수 강화 (12종 -> 총 26종!) ───
  {
    id: 'colorMagnetMode', max: 1, costs: [3200],
    cat: 'special',
    name: { kr: '[특수] 자석 집게 확장', en: '[Special] Magnet Grip' },
    desc: { kr: '집게 흡착 반경 +70%, 한 번에 집는 알갱이 +6알', en: '+70% pinch radius, +6 grains per grab' },
    values: [0, 1]
  },
  {
    id: 'vortexMode', max: 1, costs: [14000],
    cat: 'special',
    name: { kr: '[특수] 회오리 소용돌이', en: '[Special] Vortex Swirl' },
    desc: { kr: '모드 4 해금! 흩어진 알갱이를 커서 주변 소용돌이로 순식간에 결집', en: 'Unlocks Mode 4 vortex gather' },
    values: [0, 1]
  },
  {
    id: 'smartBin', max: 2, costs: [18000, 88000],
    cat: 'special',
    name: { kr: '[특수] 스마트 불량 흡입기', en: '[Special] Smart Bin Vacuum' },
    desc: { kr: '폐기 존 근처를 지나는 탄 알갱이·돌멩이를 자동으로 빨아들임', en: 'Bin vacuums nearby defect grains' },
    values: [0, 1, 2]
  },
  {
    id: 'autoSortEdge', max: 2, costs: [45000, 240000],
    cat: 'special',
    name: { kr: '[특수] 자동 분류 게이트', en: '[Special] Smart Gate' },
    desc: { kr: '틀린 트레이에 들어온 알갱이를 부드럽게 중앙으로 밀어내 오염 방지!', en: 'Nudges wrong grains out of bays' },
    values: [0, 1, 2]
  },
  {
    id: 'chainCleanse', max: 1, costs: [75000],
    cat: 'special',
    name: { kr: '[특수] 불량 연쇄 정화', en: '[Special] Chain Cleanse' },
    desc: { kr: '불량 알갱이 1개 폐기 시 주변 80px 내 불량도 50% 확률로 동시 소각', en: 'Binning a defect chains nearby defects' },
    values: [0, 1]
  },
  {
    id: 'doubleDrop', max: 2, costs: [120000, 650000],
    cat: 'special',
    name: { kr: '[특수] 2단 폭포 붓기', en: '[Special] Double Cascade' },
    desc: { kr: '배치 붓기 시 알갱이 15%가 황금빛 보너스 물량으로 추가 낙하', en: '+15% bonus cascade grains on pour' },
    values: [0, 1, 2]
  },
  {
    id: 'acousticWave', max: 2, costs: [185000, 920000],
    cat: 'special',
    name: { kr: '[특수] ASMR 공명 파동', en: '[Special] Resonance Pulse' },
    desc: { kr: 'Space 톡 시 같은 재질끼리 자연스럽게 자기 트레이 방향으로 쏠림', en: 'Tap nudges grains toward right bays' },
    values: [0, 1, 2]
  },
  {
    id: 'goldenHour', max: 1, costs: [350000],
    cat: 'special',
    name: { kr: '[특수] 골든 아워 오버드라이브', en: '[Special] Golden Hour' },
    desc: { kr: '골든 피버 중 모든 정산 수익 1.5배 & 황금 알갱이 2배 추가', en: '1.5x fever payout + extra gold' },
    values: [0, 1]
  },
  {
    id: 'qualityInspector', max: 2, costs: [850000, 4800000],
    cat: 'special',
    name: { kr: '[특수] 수석 감별사 눈', en: '[Special] Master Inspector' },
    desc: { kr: 'S등급 이상 정산 시 트레이 내 알갱이당 추가 감별 수당 +25%', en: '+25% inspection bonus on S+' },
    values: [0, 1, 2]
  },
  {
    id: 'railGuide', max: 1, costs: [2200000],
    cat: 'special',
    name: { kr: '[특수] 자석 가이드 레일', en: '[Special] Guide Rails' },
    desc: { kr: '트레이 입구 120px 이내의 맞는 알갱이를 자동으로 안쪽으로 안내', en: 'Guides matching grains into bays' },
    values: [0, 1]
  },
  {
    id: 'timeSlowPinch', max: 1, costs: [5800000],
    cat: 'special',
    name: { kr: '[특수] 초정밀 무중력 집기', en: '[Special] Zero-G Precision' },
    desc: { kr: '원석/보석 집기 시 충격 균열이 절대 발생하지 않고 보너스 +30%', en: 'Zero shatter & +30% gem value' },
    values: [0, 1]
  },
  {
    id: 'masteryCore', max: 2, costs: [15000000, 68000000],
    cat: 'special',
    name: { kr: '[특수] 클린룸 마스터리 코어', en: '[Special] Mastery Core' },
    desc: { kr: '배치 장치(송풍/진동/자석/로봇) 효율 +60%씩 극대화', en: '+60% all device efficiency' },
    values: [0, 1, 2]
  }
];

// Composite grade gates (v6): purity alone no longer earns S or better.
//   S   : volume >= 60% sorted, purity >= 94%
//   SS  : volume >= 75%, misplaced <= 2, defects binned >= 80%
//   SSS : volume >= 90%, misplaced == 0, defects binned == 100%, and either
//         inside par time or on a live streak.
// Volume is measured against the batch's *sortable* grains (defects excluded),
// so two grains dropped in a tray can never buy a streak or a grade again.
export const GRADE_GATES = {
  SSS: { volume: 0.90, misplaced: 0, defectBin: 1.0, purity: 0, needTime: true },
  SS: { volume: 0.75, misplaced: 2, defectBin: 0.80, purity: 0, needTime: false },
  S: { volume: 0.60, misplaced: 1e9, defectBin: 0, purity: 0.94, needTime: false }
};

// Par time: the SSS speed clause. Generous for a handful of big grains, longer
// for a dense late-game batch.
export const PAR = { base: 45, perGrain: 0.5, min: 52, max: 240, comboAt: 2 };

export const GRADES = [
  { key: 'SSS', min: 0.995, mult: 4.8, rank: 7, color: '#ffeaa8', note: { kr: '완전 무결', en: 'Spotless' } },
  { key: 'SS', min: 0.99, mult: 3.6, rank: 6, color: '#f5d78f', note: { kr: '흠 없음', en: 'Flawless' } },
  { key: 'S', min: 0.96, mult: 2.6, rank: 5, color: '#eccb7f', note: { kr: '아주 깨끗', en: 'Very clean' } },
  { key: 'A', min: 0.92, mult: 1.7, rank: 4, color: '#cbd7a4', note: { kr: '깨끗', en: 'Clean' } },
  { key: 'B', min: 0.85, mult: 1.0, rank: 3, color: '#a08f77', note: { kr: '흠 있음', en: 'Smudged' } },
  { key: 'C', min: 0.75, mult: 0.55, rank: 2, color: '#8d7f6d', note: { kr: '지저분', en: 'Dirty' } },
  { key: 'D', min: 0.60, mult: 0.22, rank: 1, color: '#9d8b76', note: { kr: '저순도 소액', en: 'Low purity' } },
  { key: 'X', min: 0, mult: 0.06, rank: 0, color: '#cf7f66', note: { kr: '혼합 폐기', en: 'Mixed scrap' } }
];

export const TALENT_CARDS = [
  { id: 'tc_wind', title: '강풍 노즐 특화', desc: '송풍기 바람 세기 +45%, 단 무거운 알갱이 쓸기 속도 -10%' },
  { id: 'tc_gold', title: '황금빛 광맥', desc: '황금 알갱이 등장 확률 2.5배, 불량 알갱이 +20%' },
  { id: 'tc_precision', title: '장인의 손길', desc: 'S등급 이상 정산 수익 +40%, B등급 이하 수익 절반' },
  { id: 'tc_rush', title: '고속 붓기 계약', desc: '배치 물량 +35%, 정산 시 피버 충전량 +30%' },
  { id: 'tc_magnet', title: '자석 공명 계약', desc: '동색 자석집기 최대 수량 +4알, 톡! 쿨타임 단축' },
  { id: 'tc_clean', title: '무결점 클린룸', desc: '불량 폐기 보너스 3배, 완정리 팁 +25%' }
];

export const PRESTIGE = {
  baseReq: 650000,
  bonusPerToken: 0.15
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
    panelTitle: '분류 장비',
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
    titleDesc: '어두운 석재 테이블 위에 쏟아진 곡물.\n젓가락으로 쓱싹 밀어 좌우로 나눠 보세요.',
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
    helpBody: '좌클릭을 누르면 도구 끝이 가리킨 알갱이를 콕 집어 손으로 옮기듯 담습니다.\n우클릭으로 드래그하면 두 짝(또는 날)이 미끄러지며 무리를 쓸어 밀어냅니다 (Shift+우클릭 = V자).\n1~6 숫자키나 하단 장비 칩으로 보유한 장비를 즉시 바꿉니다. 장비는 [Tab] 설비의 장비 진화에서 순서대로 사서 진화시키고, 단계마다 외형·물리·소리가 달라집니다.\n테이블 톡(Space)은 엉킨 무리를 풀고, 3단계부터는 체·슬롯·경사 홈 같은 기믹을 작동시킵니다.\n불량(탄 알갱이·돌멩이)은 베이에 두면 순도를 깎고, 가운데 폐기 존에 넣으면 보너스.',
    close: '닫기',
    reset: '초기화', resetConfirm: '모든 진행을 지우고 처음부터 시작할까요?',
    resetDone: '새 테이블을 차렸습니다',
    prestige: '분류 명인',
    prestigeBody: '테이블을 비우고 명인 인장을 받습니다. 자금과 설비는 초기화되지만, 인장마다 모든 정산이 영구히 +15% 오릅니다.',
    prestigeDo: '인장 받기', prestigeNeed: '누적 {n} 이상 필요',
    wave: '톡', pinch: '집기', wide: 'V자',
    hintStrip: '좌클릭: 콕 집기   ·   우클릭 드래그: 쓸기   ·   1~6: 장비 교체   ·   Space: 톡',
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
    toolLocked: '{name} — 아직 보유하지 않았습니다 ([Tab] 설비에서 구매)',
    mechLocked: '{name} — 특수 강화에서 해금해야 쓸 수 있습니다',
    toolLockedPrice: '{name} — {n} 에 [Tab] 설비에서 살 수 있습니다',
    toolSwitched: '{name}(으)로 바꿈',
    fpsToggle: 'FPS 표시', saveSpeed: '세이브', keyHelp: '키 안내',
    tipsTitle: 'PC 조작', tipsSweep: '쓸기', tipsPinch: '집기', tipsPlow: 'V자', tipsSpread: '벌림',
    tipsCash: '정산', tipsDrawer: '설비', tipsZen: '젠', tipsPause: '설정', tipsTool: '도구',
    // --- v7 장비 진화 트리
    gearTitle: '분류 장비 진화', gearSub: 'GEAR EVOLUTION · TIER 1~6',
    gearTier: 'TIER {n}', gearEvolved: '{name} 진화 완료!', gearEquipped: '{name} 장착',
    gearLockedPrev: '{prev} 진화 후 해금', gearMaxTier: '최종 장비',
    gearTrait: '능ς', gearSwap: '1~6 즉시 교체', gearNow: '장착 중',
    gearEvolve: '진화', gearSelect: '장착',
    sieveDrop: '체 통과 +{n}', sieveBig: '큰 알갱이는 체에 남습니다', sieveName: '체',
    slotName: '슬롯 입구', railName: '경사 홈', staticName: '정전기판', dividerName: '칸막이',
    staticOn: '정전기 충전! {s}초', staticEnd: '정전기 방전', magnetSweepOn: '자석 스윕 — 젓가락에 자성이 붙었습니다',
    parLabel: '목표 {t}',
    cashGaps: 'SSS까지 — {items}', cashNoGap: 'SSS 조건 충족',
    condTitle: '정산 등급 조건', condSub: 'GRADE REQUIREMENTS',
    condVolume: '배치 물량', condMisplace: '오분류', condDefect: '불량 폐기',
    condPurity: '순도', condTime: '목표 시간', condCombo: '연속 정산',
    condLeft: '남은 조건', condDone: '등급 조건 충족',
    condNow: '현재 예상', condPar: '목표 {t} · 경과 {e}',
    condOk: '충족', condNo: '미달',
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
    titleDesc: 'Grains poured on a dark slate table.\nSweep them left and right with chopsticks.',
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
    helpBody: 'Left-click to pinch exactly what the tool tip points at and carry it over.\nRight-drag to sweep the pair (or the blade) across the stone and shove the pile along (Shift+right = wide V).\nKeys 1-6 or the gear chips swap between the gear you own. Buy the next tier in [Tab] drawer > Gear evolution; every tier changes the look, the physics and the sound.\nSpace taps the table to loosen a clump; from stage 3 it also works the sieve, slots, grooves and plates.\nDefect grains poison a bay; drop them in the middle bin for a bonus.',
    close: 'Close',
    reset: 'Reset', resetConfirm: 'Erase all progress and start over?',
    resetDone: 'A fresh table is set',
    prestige: 'Mastery',
    prestigeBody: 'Clear the table and take a seal. Money and gear reset, but every seal raises all payouts by +15% permanently.',
    prestigeDo: 'Take seal', prestigeNeed: 'Needs {n} earned',
    wave: 'Tap', pinch: 'Pinch', wide: 'V-plow',
    hintStrip: 'Left-click: pinch   ·   Right-drag: sweep   ·   1-6: gear   ·   Space: tap',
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
    toolLocked: '{name} — not owned yet (buy in [Tab] drawer)',
    mechLocked: '{name} — unlock it in Special upgrades first',
    toolLockedPrice: '{name} — buy it for {n} in the [Tab] drawer',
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
    cashGaps: 'to SSS — {items}', cashNoGap: 'SSS ready',
    condTitle: 'Grade requirements', condSub: 'GRADE REQUIREMENTS',
    condVolume: 'Batch volume', condMisplace: 'Misplaced', condDefect: 'Defects binned',
    condPurity: 'Purity', condTime: 'Par time', condCombo: 'Streak',
    condLeft: 'Still needed', condDone: 'All conditions met',
    condNow: 'Projected', condPar: 'par {t} · elapsed {e}',
    condOk: 'OK', condNo: 'short'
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
