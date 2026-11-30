// 쓱싹 분류공장 — data definitions
// All tunables live here so balance and material feel can be adjusted in one place.

export const MATERIALS = {
  lentil: {
    id: 'lentil', name: { kr: '렌틸콩', en: 'Lentils' }, short: { kr: '렌틸', en: 'LENTIL' },
    r: 6.2, mass: 1.0, value: 12, restitution: 0.16, friction: 0.52, roll: 0.72,
    shape: 'lentil',
    pal: { hi: '#f0bd77', mid: '#c97a2e', lo: '#8a4a17', rim: '#5e2f0e', shine: '#ffe3b0' }
  },
  rice: {
    id: 'rice', name: { kr: '쌀', en: 'Rice' }, short: { kr: '쌀', en: 'RICE' },
    r: 4.4, mass: 0.42, value: 9, restitution: 0.12, friction: 0.44, roll: 0.9,
    shape: 'rice',
    pal: { hi: '#ffffff', mid: '#f2ead9', lo: '#cfc3ab', rim: '#a89b83', shine: '#ffffff' }
  },
  coffee: {
    id: 'coffee', name: { kr: '커피콩', en: 'Coffee Beans' }, short: { kr: '커피', en: 'BEAN' },
    r: 7.4, mass: 1.15, value: 30, restitution: 0.1, friction: 0.66, roll: 0.5,
    shape: 'coffee',
    pal: { hi: '#9a6038', mid: '#5c3319', lo: '#33190a', rim: '#1e0e05', shine: '#c08a5c' }
  },
  millet: {
    id: 'millet', name: { kr: '좁쌀', en: 'Millet' }, short: { kr: '좁쌀', en: 'MILLET' },
    r: 3.1, mass: 0.2, value: 16, restitution: 0.2, friction: 0.38, roll: 1.0,
    shape: 'millet',
    pal: { hi: '#ffe08a', mid: '#e0b354', lo: '#b3822f', rim: '#7e5a1e', shine: '#fff3c4' }
  },
  sand: {
    id: 'sand', name: { kr: '모래', en: 'Sand' }, short: { kr: '모래', en: 'SAND' },
    r: 2.5, mass: 0.12, value: 22, restitution: 0.08, friction: 0.55, roll: 0.95,
    shape: 'millet',
    pal: { hi: '#f3e0b4', mid: '#d3bb8a', lo: '#a68d5e', rim: '#6f5c3a', shine: '#fff3d6' }
  },
  steel: {
    id: 'steel', name: { kr: '강구', en: 'Steel Balls' }, short: { kr: '강구', en: 'STEEL' },
    r: 7.2, mass: 2.6, value: 60, restitution: 0.34, friction: 0.24, roll: 1.0,
    shape: 'steel', magnetic: true, metal: true,
    pal: { hi: '#ffffff', mid: '#b9c2cb', lo: '#6d7883', rim: '#3a424b', shine: '#ffffff' }
  },
  gravel: {
    id: 'gravel', name: { kr: '자갈', en: 'Gravel' }, short: { kr: '자갈', en: 'GRAVEL' },
    r: 8.4, mass: 1.8, value: 30, restitution: 0.1, friction: 0.78, roll: 0.18,
    shape: 'gravel',
    pal: { hi: '#a9a49c', mid: '#7c7871', lo: '#514e49', rim: '#33312e', shine: '#cfcac1' }
  },
  diamond: {
    id: 'diamond', name: { kr: '원석 다이아', en: 'Raw Diamonds' }, short: { kr: '원석', en: 'GEM' },
    r: 7.0, mass: 1.1, value: 260, restitution: 0.22, friction: 0.42, roll: 0.5,
    shape: 'diamond', fragile: true, gem: true,
    pal: { hi: '#ffffff', mid: '#c9f2f4', lo: '#7fb9c4', rim: '#4e7f8c', shine: '#ffffff' }
  },
  gold: {
    id: 'gold', name: { kr: '금괴', en: 'Gold Nuggets' }, short: { kr: '금', en: 'GOLD' },
    r: 6.4, mass: 2.2, value: 150, restitution: 0.18, friction: 0.5, roll: 0.4,
    shape: 'gold', gem: true,
    pal: { hi: '#fff3bd', mid: '#e9bb4b', lo: '#b3801f', rim: '#7d5510', shine: '#fffbe0' }
  },
  plastic: {
    id: 'plastic', name: { kr: '플라스틱', en: 'Plastic' }, short: { kr: '플라', en: 'PLASTIC' },
    r: 8.0, mass: 0.5, value: 24, restitution: 0.2, friction: 0.42, roll: 0.6,
    shape: 'plastic',
    pal: { hi: '#8fd8f0', mid: '#3b93bd', lo: '#1f5f83', rim: '#123c56', shine: '#d6f4ff' }
  },
  can: {
    id: 'can', name: { kr: '알루미늄 캔', en: 'Aluminum Cans' }, short: { kr: '캔', en: 'CAN' },
    r: 10.4, mass: 0.75, value: 42, restitution: 0.2, friction: 0.4, roll: 0.7,
    shape: 'can', magnetic: true, metal: true,
    pal: { hi: '#ffffff', mid: '#c3ccd3', lo: '#7e8992', rim: '#454e57', shine: '#ffffff' }
  },
  glass: {
    id: 'glass', name: { kr: '유리 조각', en: 'Glass Shards' }, short: { kr: '유리', en: 'GLASS' },
    r: 7.6, mass: 0.9, value: 34, restitution: 0.24, friction: 0.55, roll: 0.35,
    shape: 'glass',
    pal: { hi: '#d6ffe9', mid: '#7fd0a8', lo: '#3e8f6b', rim: '#245a44', shine: '#effff7' }
  }
};

// Chance a golden variant replaces a normal grain (worth x6, glows, chime on cash)
export const GOLD_VARIANT = { valueMult: 6, scale: 1.0 };

export const STAGES = [
  {
    id: 1, key: 's1',
    name: { kr: '렌틸콩 · 쌀', en: 'Lentils & Rice' },
    goal: { kr: '무게로 나누기', en: 'Sort by weight' },
    bench: 'slate', light: '#ffcf94', lightStrength: 1.0,
    trays: [
      { mat: 'lentil', label: { kr: '렌틸콩', en: 'LENTILS' }, short: { kr: '렌틸', en: 'LENTIL' } },
      { mat: 'rice', label: { kr: '쌀', en: 'RICE' }, short: { kr: '쌀', en: 'RICE' } }
    ],
    batch: [['lentil', 210], ['rice', 210]],
    pourRate: 72,
    cap: 90,
    goldChance: 0.010,
    unlockCost: 0,
    hint: { kr: '젓가락으로 쓱싹 밀어 알맞은 트레이로 보내세요.', en: 'Drag the chopsticks to sweep grains into the right tray.' }
  },
  {
    id: 2, key: 's2',
    name: { kr: '커피콩 · 좁쌀', en: 'Beans & Millet' },
    goal: { kr: '크기 차이 → 진동 체', en: 'Size difference → sieve' },
    bench: 'wood', light: '#ffc07a', lightStrength: 0.96,
    trays: [
      { mat: 'coffee', label: { kr: '커피콩', en: 'COFFEE' }, short: { kr: '커피', en: 'BEAN' } },
      { mat: 'millet', label: { kr: '좁쌀', en: 'MILLET' }, short: { kr: '좁쌀', en: 'MILLET' } }
    ],
    batch: [['coffee', 180], ['millet', 330]],
    pourRate: 86,
    cap: 104,
    goldChance: 0.010,
    unlockCost: 8000,
    hint: { kr: '진동 체를 걸면 좁쌀만 아래로 떨어집니다.', en: 'Mount the sieve: only millet falls through.' }
  },
  {
    id: 3, key: 's3',
    name: { kr: '모래 · 강구', en: 'Sand & Steel' },
    goal: { kr: '자성 → 전자석', en: 'Magnetism → electromagnet' },
    bench: 'steel', light: '#e8f0ff', lightStrength: 0.9,
    trays: [
      { mat: 'sand', label: { kr: '모래', en: 'SAND' }, short: { kr: '모래', en: 'SAND' } },
      { mat: 'steel', label: { kr: '강구', en: 'STEEL' }, short: { kr: '강구', en: 'STEEL' } }
    ],
    batch: [['sand', 720], ['steel', 330]],
    pourRate: 150,
    cap: 124,
    goldChance: 0.006,
    unlockCost: 34000,
    hint: { kr: '전자석 레일이 쇠구슬만 끌어당깁니다.', en: 'The magnetic rail pulls only steel balls.' }
  },
  {
    id: 4, key: 's4',
    name: { kr: '자갈 · 원석 · 금', en: 'Gravel · Gems · Gold' },
    goal: { kr: '깨지기 쉬운 원석', en: 'Fragile gems' },
    bench: 'mine', light: '#ffd9a8', lightStrength: 0.88,
    trays: [
      { mat: 'gravel', label: { kr: '자갈', en: 'GRAVEL' }, short: { kr: '자갈', en: 'GRAVEL' } },
      { mat: 'diamond', label: { kr: '원석', en: 'GEMS' }, short: { kr: '원석', en: 'GEM' } },
      { mat: 'gold', label: { kr: '금괴', en: 'GOLD' }, short: { kr: '금', en: 'GOLD' } }
    ],
    batch: [['gravel', 360], ['diamond', 76], ['gold', 134]],
    pourRate: 100,
    cap: 74,
    goldChance: 0.014,
    unlockCost: 110000,
    hint: { kr: '충격파를 너무 세게 쓰면 원석이 깨집니다.', en: 'A too-strong shockwave cracks raw gems.' }
  },
  {
    id: 5, key: 's5',
    name: { kr: '재활용 공장', en: 'Recycling Plant' },
    goal: { kr: '4종 완전 분리', en: 'Four-way separation' },
    bench: 'plant', light: '#bfe7ff', lightStrength: 0.82,
    trays: [
      { mat: 'plastic', label: { kr: '플라스틱', en: 'PLASTIC' }, short: { kr: '플라', en: 'PLASTIC' } },
      { mat: 'can', label: { kr: '알루미늄', en: 'ALUMINUM' }, short: { kr: '캔', en: 'CAN' } },
      { mat: 'glass', label: { kr: '유리', en: 'GLASS' }, short: { kr: '유리', en: 'GLASS' } },
      { mat: 'gold', label: { kr: '금괴', en: 'GOLD' }, short: { kr: '금', en: 'GOLD' } }
    ],
    batch: [['plastic', 350], ['can', 240], ['glass', 266], ['gold', 126]],
    pourRate: 165,
    cap: 72,
    goldChance: 0.012,
    unlockCost: 320000,
    hint: { kr: '네 트레이를 모두 99% 이상으로 맞추면 SSS.', en: 'Four trays at 99%+ earns SSS.' }
  }
];

export const TOOLS = [
  {
    id: 'wood', name: { kr: '나무젓가락', en: 'Wooden Chopsticks' },
    desc: { kr: '가볍고 얇은 기본 도구', en: 'Thin and light' },
    cost: 0, len: 132, gap: 13, thick: 2.6, push: 1.0, reach: 58, wave: 1.0, grabR: 12
  },
  {
    id: 'bamboo', name: { kr: '대나무 젓가락', en: 'Heavy Bamboo' },
    desc: { kr: '길고 묵직하게 밀어낸다', en: 'Longer, heavier sweep' },
    cost: 1200, len: 158, gap: 16, thick: 3.6, push: 1.5, reach: 74, wave: 1.1, grabR: 13
  },
  {
    id: 'spatula', name: { kr: '실리콘 주걱', en: 'Silicone Spatula' },
    desc: { kr: '넓게 쓸어 담는다', en: 'Wide sweeping blade' },
    cost: 7500, len: 120, gap: 10, thick: 4, push: 1.25, reach: 96, wave: 1.2, grabR: 16
  },
  {
    id: 'paddle', name: { kr: '음향 패들', en: 'Acoustic Paddle' },
    desc: { kr: '누르면 파동이 퍼진다', en: 'Pulses on hold' },
    cost: 32000, len: 112, gap: 8, thick: 5, push: 1.35, reach: 88, wave: 1.6, grabR: 18
  }
];

export const DEVICES = {
  blower: {
    id: 'blower', unlockStage: 1,
    name: { kr: '송풍기', en: 'Blower' },
    desc: { kr: '가벼운 입자만 옆으로 날린다', en: 'Blows light grains sideways' },
    levels: [2400, 6800, 16000, 38000], maxLevel: 4
  },
  sieve: {
    id: 'sieve', unlockStage: 2,
    name: { kr: '진동 체', en: 'Vibrating Sieve' },
    desc: { kr: '작은 입자만 아래로 통과', en: 'Small grains fall through' },
    levels: [9000, 22000, 48000, 90000], maxLevel: 4
  },
  magnet: {
    id: 'magnet', unlockStage: 3,
    name: { kr: '전자석 레일', en: 'Electromagnet Rail' },
    desc: { kr: '쇠붙이만 끌어 모은다', en: 'Pulls metal only' },
    levels: [26000, 58000, 110000, 190000], maxLevel: 4
  },
  ramp: {
    id: 'ramp', unlockStage: 4,
    name: { kr: '경사 진동판', en: 'Shaker Ramp' },
    desc: { kr: '둥근 것만 굴러 내려간다', en: 'Round grains roll down' },
    levels: [60000, 130000, 240000, 400000], maxLevel: 4
  }
};

export const UPGRADES = [
  {
    id: 'trayCap', max: 4, costs: [1500, 6000, 18000, 42000],
    name: { kr: '트레이 확장', en: 'Tray Extension' },
    desc: { kr: '한 번에 더 많이 담는다', en: 'Hold more per cash-in' },
    values: [1, 1.15, 1.3, 1.45, 1.6]
  },
  {
    id: 'batch', max: 3, costs: [2200, 9000, 26000],
    name: { kr: '호퍼 증설', en: 'Bigger Hopper' },
    desc: { kr: '배치 물량이 늘어난다', en: 'Larger batches' },
    values: [1, 1.35, 1.75, 2.2]
  },
  {
    id: 'wave', max: 4, costs: [900, 3600, 9000, 22000],
    name: { kr: '파동 강화', en: 'Shockwave' },
    desc: { kr: '더 넓게, 더 자주', en: 'Wider, faster pulses' },
    values: [1, 1.18, 1.38, 1.6, 1.85]
  },
  {
    id: 'gold', max: 3, costs: [3000, 12000, 30000],
    name: { kr: '황금 손', en: 'Golden Touch' },
    desc: { kr: '황금 알갱이가 더 자주 섞인다', en: 'More golden grains' },
    values: [1, 1.9, 3.0, 4.4]
  },
  {
    id: 'seal', max: 1, costs: [260000],
    name: { kr: '명인 인장', en: "Master's Seal" },
    desc: { kr: 'SSS 등급 해금 (99.5% 이상)', en: 'Unlocks SSS (99.5%+)' },
    values: [0, 1]
  }
];

export const GRADES = [
  { key: 'SSS', min: 0.995, mult: 3.8, color: '#ffe9a8' },
  { key: 'SS', min: 0.99, mult: 3.0, color: '#f3d38a' },
  { key: 'S', min: 0.96, mult: 2.2, color: '#e9c877' },
  { key: 'A', min: 0.90, mult: 1.5, color: '#c9d6a2' },
  { key: 'B', min: 0, mult: 1.0, color: '#9a8d78' }
];

export const GRADE_PREVIEW = GRADES.map(g => ({
  key: g.key,
  min: g.key === 'B' ? '<90%' : (g.min * 100).toFixed(1).replace('.0', '') + '%+',
  mult: g.mult
}));

export const PRESTIGE = {
  baseReq: 550000, // stage 5 lifetime earnings needed for first expansion
  gainPer: 1,
  bonusPerToken: 0.12
};

// ---------------------------------------------------------------- strings
export const STR = {
  kr: {
    brand: '쓱싹 분류공장',
    moneyLabel: '보유 자금',
    panelEyebrow: 'WORKBENCH', panelTitle: '작업대',
    tools: '도구', toolsNote: '드래그로 쓱싹',
    devices: '분리 장치', devicesNote: '작업대에 배치',
    upgrades: '설비 개선',
    autoPour: '자동 붓기', autoCash: '자동 정산',
    cashIn: '정산', nextBatch: '다음 배치', dump: '빨리 붓기', pouring: '붓는 중',
    bestGrade: '최고 등급', totalEarned: '누적 정산', batch: '배치',
    panelBtn: '설비',
    newFactory: '새 공장 열기', continue: '이어서 하기',
    startStage: 'STAGE 01',
    titleDesc: '젓가락으로 쓱싹 밀어 곡물을 나누고,\n송풍기와 자석을 걸어 공장을 세우세요.',
    buy: '구매', upgrade: '업그레이드', on: '켜짐', off: '꺼짐', max: '완료',
    locked: '잠금', lockedStage: 'STAGE {n} 해금',
    empty: '비어 있음', full: '가득',
    stageClear: '공장 확장', stageList: '공장 라인',
    unlockStage: '해금', currentStage: '현재',
    prestigeTitle: '공장 확장', prestigeBody: '공장을 새로 세우고 명성 인장을 받습니다. 설비와 자금은 초기화되지만, 인장 하나마다 모든 정산 수익이 영구히 +12% 오릅니다.',
    prestigeDo: '확장하고 인장 받기', prestigeNeed: 'STAGE 5 누적 정산 {n} 이상 필요',
    prestigeHave: '보유 인장',
    helpTitle: '조작과 규칙',
    helpDrag: '드래그', helpClick: '클릭', helpSpace: 'Space',
    helpBody: '왼쪽 버튼을 누른 채 움직이면 젓가락이 입자를 밀어냅니다. 짧게 클릭하면 집어 올리고, 다시 클릭하면 놓습니다. 오른쪽 클릭이나 Space는 충격파를 터뜨립니다.',
    resetConfirm: '모든 진행을 지우고 처음부터 시작할까요?',
    resetDone: '공장을 새로 지었습니다',
    yes: '네', no: '취소',
    saveOk: '저장됨',
    tray: '트레이', purity: '순도',
    grade: '등급',
    notEnough: '자금이 부족합니다',
    bought: '{name} 구매 완료',
    upgradedTo: '{name} Lv.{lv}',
    stageUnlocked: '{name} 라인 해금',
    cashToast: '{grade} · {n}개 정산',
    perfect: '완벽한 분류!',
    autoCashOn: '자동 정산 켜짐', autoCashOff: '자동 정산 꺼짐',
    devicePlaced: '{name} 배치 — 드래그로 옮길 수 있습니다',
    deviceOn: '{name} 작동', deviceOff: '{name} 정지',
    goldGrain: '황금 알갱이!',
    diamondCrack: '원석이 깨졌습니다',
    waveReady: '파동 준비',
    nextStageHint: '다음 라인을 열 수 있습니다',
    stats: '공장 기록',
    statBatches: '정산 횟수', statBest: '최고 등급', statEarned: '누적 수익', statPrestige: '명성 인장',
    close: '닫기', ok: '확인',
    paused: '일시정지',
    fingerHint: '손가락으로 쓱싹',
    trayFull: '{name} 트레이가 가득 찼습니다',
    hint1: '젓가락을 드래그해 렌틸콩을 왼쪽, 쌀을 오른쪽으로',
    hintGold: '황금 알갱이는 값이 6배입니다',
    hintDevice: '설비 패널에서 장치를 구매하세요',
    hintGrade: '순도 90%부터 A등급 — 정산 배율이 오릅니다'
  },
  en: {
    brand: 'CalmSort Factory',
    moneyLabel: 'BALANCE',
    panelEyebrow: 'WORKBENCH', panelTitle: 'Workbench',
    tools: 'Tools', toolsNote: 'drag to sweep',
    devices: 'Separators', devicesNote: 'place on the bench',
    upgrades: 'Upgrades',
    autoPour: 'Auto pour', autoCash: 'Auto cash',
    cashIn: 'Cash in', nextBatch: 'Next batch', dump: 'Dump now', pouring: 'Pouring',
    bestGrade: 'Best grade', totalEarned: 'Total', batch: 'BATCH',
    panelBtn: 'Gear',
    newFactory: 'Open new factory', continue: 'Continue',
    startStage: 'STAGE 01',
    titleDesc: 'Sweep with chopsticks, split the grains,\nand build a factory of blowers and magnets.',
    buy: 'Buy', upgrade: 'Upgrade', on: 'ON', off: 'OFF', max: 'MAX',
    locked: 'Locked', lockedStage: 'Unlock at STAGE {n}',
    empty: 'empty', full: 'full',
    stageClear: 'Expand', stageList: 'Factory lines',
    unlockStage: 'Unlock', currentStage: 'Current',
    prestigeTitle: 'Factory Expansion', prestigeBody: 'Rebuild the factory and earn a prestige seal. Equipment and money reset, but each seal permanently raises all payouts by +12%.',
    prestigeDo: 'Expand & take seal', prestigeNeed: 'Needs {n} earned in STAGE 5',
    prestigeHave: 'Seals owned',
    helpTitle: 'Controls & rules',
    helpDrag: 'Drag', helpClick: 'Click', helpSpace: 'Space',
    helpBody: 'Hold the left button and move to sweep grains with the chopsticks. A short click pinches and lifts a grain; click again to drop. Right click or Space fires a shockwave.',
    resetConfirm: 'Erase all progress and start over?',
    resetDone: 'A new factory is built',
    yes: 'Yes', no: 'Cancel',
    saveOk: 'Saved',
    tray: 'Tray', purity: 'Purity',
    grade: 'Grade',
    notEnough: 'Not enough money',
    bought: '{name} purchased',
    upgradedTo: '{name} Lv.{lv}',
    stageUnlocked: '{name} line unlocked',
    cashToast: '{grade} · {n} sorted',
    perfect: 'Perfect sort!',
    autoCashOn: 'Auto cash on', autoCashOff: 'Auto cash off',
    devicePlaced: '{name} placed — drag to move',
    deviceOn: '{name} running', deviceOff: '{name} stopped',
    goldGrain: 'Golden grain!',
    diamondCrack: 'The gem cracked',
    waveReady: 'Wave ready',
    nextStageHint: 'A new line can be opened',
    stats: 'Records',
    statBatches: 'Cash-ins', statBest: 'Best grade', statEarned: 'Total earned', statPrestige: 'Seals',
    close: 'Close', ok: 'OK',
    paused: 'Paused',
    fingerHint: 'Sweep with your finger',
    trayFull: '{name} tray is full',
    hint1: 'Drag the chopsticks: lentils left, rice right',
    hintGold: 'Golden grains are worth 6×',
    hintDevice: 'Buy separators in the gear panel',
    hintGrade: 'From 90% purity you earn an A — payouts multiply'
  }
};

export function t(lang, key, vars) {
  const table = STR[lang] || STR.kr;
  let s = table[key] != null ? table[key] : (STR.kr[key] != null ? STR.kr[key] : key);
  if (vars) for (const k in vars) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
  return s;
}

export function gradeFor(purity, hasSeal) {
  for (const g of GRADES) {
    if (g.key === 'SSS' && !hasSeal) continue;
    if (purity >= g.min) return g;
  }
  return GRADES[GRADES.length - 1];
}

export function fmt(n) {
  const v = Math.round(n);
  if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  return v.toLocaleString('ko-KR');
}

export function fmtMoney(n) {
  return '₩ ' + fmt(n);
}
