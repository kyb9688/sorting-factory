// MONOLITH BREAKER — 데이터 · 밸런스 · 세이브 스키마 (v2)
//
// 이 파일은 DOM을 모른다. 게임 · 렌더러 · 시뮬레이터 · QA가 모두 여기서 수치를 가져간다.
// 밸런스의 단일 출처(single source of truth)이므로 수치를 바꾸면 반드시
// `node test/balance-sim.mjs` 로 3시간/4시간 목표를 다시 확인한다.
//
// v2 개편 요점
//   · 라운드마다 시간을 새로 주지 않는다. 한 판(런) 전체에 시계 하나. 12초로 시작해
//     업그레이드·환생·유물을 다 모아도 40초를 넘지 않는다(하드캡).
//   · 라운드를 깨도 보상 창을 띄우지 않는다. 코어가 팡 튀고 다음 보스가 바로 선다.
//   · 돈(골드)은 보스 체력을 깎은 비율만큼 실시간으로 들어온다. 그 골드로 별자리(기본 강화)를 켠다.
//   · 코어 정수는 보스를 부술 때마다 쌓인다. 유물 뽑기 · 환생에 쓴다.
//   · UI 문구는 전부 한글. 영문 표기는 내부 식별자로만 남긴다.

export const CACHE = '20261203v4p9';
export const SAVE_KEY = 'ssmonolith.steam.v2';
export const VERSION = '4.0.0';

// ───────────────────────────────────────────────────────────── 기본 상수
export const BASE = {
  power: 12,
  crit: 0.10,
  critMult: 2.2,
  speed: 1.0,

  // 한 판 전체 제한시간(초). 업그레이드로 늘지만 40초를 넘지 않는다.
  runTime: 12,
  runTimeCap: 40,
  timeNode: 1.5,        // 별자리 '여유' 1레벨당 +1.5초
  timeRebirth: 0.5,     // 환생 1회당 +0.5초 (최대 20회 반영)
  timeRelic: 2.0,       // 모래 유물 +2초

  // 보스를 부순 직후의 짧은 파괴 연출(초). 이 동안 시계는 멈춘다.
  breakHold: 0.34,

  // 약점 인장 (골드와 무관 · 피버 게이지)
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

  // 참격 판정
  swingCd: 0.16,        // 최소 스윙 간격
  minStroke: 64,        // 이보다 짧은 궤적은 '비비기'로 취급
  cutMin: 0.10,         // 짧은 궤적의 피해 배율
  cutMax: 1.75,         // 온전한 관통의 피해 배율
  penetrateBonus: 1.6,  // 경계를 완전히 관통했을 때
  rhythmWindow: 0.34,   // 리듬 스윙 보너스 기준 간격
  comboLife: 2.6,       // 이 시간 동안 새 획이 없으면 연격이 끊긴다
  comboStep: 0.035,     // 연격 1당 참격 피해
  comboMax: 10,         // 연격 보너스 상한

  // 벽 보스 페이즈 — 체력 60%·20%에서 표면이 깨지고 약점이 잦아진다
  wallPhaseAt: [0.6, 0.2],
  wallPhaseSeal: 0.72,  // 페이즈 2에서 약점 등장 간격 배율

  // 파괴 연출
  breakHoldWall: 0.5,   // 벽 보스는 파괴 연출이 조금 길다
  popupMinFrac: 0.012,  // 보스 최대 체력의 이 비율보다 작은 피해는 숫자를 띄우지 않는다
  popupScaleFrac: 0.085, // 이 비율의 피해를 1.0 기준 크기로 본다

  // 경제
  goldBase: 100,        // R1 보스의 총 가치(골드)
  goldGrowth: 1.06,     // 라운드당 보스 가치 성장
  coreBase: 1,
  corePerRound: 0.22,   // 라운드가 깊을수록 코어가 늘어난다
  relicDraw: 8,         // 유물 1회 뽑기 비용(코어)

  // 판이 끝났을 때 남은 골드를 코어로 바꿔 주는 비율 (골드를 버리지 않게)
  goldPerCore: 1600,

  // 환생
  rebirthUnlock: 10,
  rebirthMul: 0.012,    // 환생 1회당 영구 피해 +1.2% (복리)
  rebirthBase: 6,       // 환생 보너스 코어 = base * round^1.15

  // 벽 보스 칩셋
  wallRounds: [10, 20, 35, 50, 60],
};

// ───────────────────────────────────────────────────────────── 라운드 HP
export const HP = {
  base: 132,
  growth: 1.178,
  voidGrowth: 1.19,   // R51+ 무한 심연
};

// 벽은 그 라운드 하나에만 적용된다.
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
// 3D 입체로 그려지므로 색 · 광택 · 형태 파라미터를 함께 가진다.
export const TIERS = [
  {
    id: 'rubble', from: 1, to: 10, hpMul: 1.0,
    kr: '잔해 덩어리', tag: '잔해',
    accent: '#cfe0f2', accent2: '#7f93a8', ember: '#eef4fb',
    body: '#7b8998', body2: '#1c242d', spec: 0.45, shine: 16, ambient: 'rgba(150,175,205,0.11)',
    shape: 'rock', rough: 0.16,
  },
  {
    id: 'vault', from: 11, to: 20, hpMul: 1.35,
    kr: '증기 금고', tag: '금고',
    accent: '#ffc06a', accent2: '#ff8a3c', ember: '#ffe0a6',
    body: '#6b4a1c', body2: '#140b02', spec: 1.15, shine: 64, ambient: 'rgba(255,170,70,0.13)',
    shape: 'vault', rough: 0.05,
  },
  {
    id: 'fusor', from: 21, to: 35, hpMul: 1.95,
    kr: '티타늄 융합로', tag: '융합로',
    accent: '#6fe9ff', accent2: '#9d8bff', ember: '#c8f4ff',
    body: '#45677f', body2: '#070f16', spec: 1.25, shine: 82, ambient: 'rgba(70,200,255,0.14)',
    shape: 'sphere', rough: 0.02,
  },
  {
    id: 'obsidian', from: 36, to: 50, hpMul: 2.95,
    kr: '흑요석 거신', tag: '거신',
    accent: '#ff9a4d', accent2: '#ff4d6d', ember: '#ffc98a',
    body: '#6a3441', body2: '#0d070c', spec: 1.3, shine: 104, ambient: 'rgba(255,90,60,0.14)',
    shape: 'crystal', rough: 0.015,
  },
  {
    id: 'void', from: 51, to: 999999, hpMul: 3.6,
    kr: '공허 모노리스', tag: '공허',
    accent: '#e9e3ff', accent2: '#8f7bff', ember: '#ffffff',
    body: '#332a5e', body2: '#04020c', spec: 1.25, shine: 128, ambient: 'rgba(150,130,255,0.16)',
    shape: 'monolith', rough: 0.01,
  },
];

export function tierForRound(round) {
  const r = Math.max(1, round | 0);
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) { return TIERS.findIndex((t) => t.id === (tier && tier.id)); }

// ───────────────────────────────────────────────────────────── 무기
export const WEAPONS = {
  blade: {
    id: 'blade', key: '1', kr: '참격', glyph: '⚔',
    unlockRound: 1, cd: 0.16, mult: 1.0, uptime: 0.78,
    color: '#bfe9ff', hint: '길게 그어 관통',
  },
  hammer: {
    id: 'hammer', key: '2', kr: '타격', glyph: '⚒',
    unlockRound: 4, cd: 0.44, mult: 2.8, uptime: 0.82,
    color: '#ffbb6b', hint: '내리치기',
  },
  drill: {
    id: 'drill', key: '3', kr: '관통', glyph: '⌁',
    unlockRound: 8, cd: 0.085, mult: 0.30, heatMax: 2.2, heatRate: 0.95,
    uptime: 0.94, color: '#ff8a5c', hint: '홀드',
  },
};
export const WEAPON_ORDER = ['blade', 'hammer', 'drill'];

export const ORBITAL = {
  id: 'orbital', key: '—', kr: '위성', glyph: '◎',
  unlockRound: 12, baseBlades: 2, maxBlades: 9,
  cd: 0.4, mult: 0.5, radius: 1.42, speed: 1.25, uptime: 1.0,
};

export function weaponDps(id, power, st) {
  const w = WEAPONS[id];
  if (id === 'orbital') {
    const n = Math.max(0, st.orbitalBlades | 0);
    return (n * power * ORBITAL.mult * st.orbitalMul) / (ORBITAL.cd / st.speed);
  }
  if (!w) return 0;
  let mult = w.mult;
  if (id === 'blade') mult *= st.bladeMul;
  if (id === 'hammer') mult *= st.hammerMul;
  if (id === 'drill') mult *= st.drillMul * 1.6;
  return (power * mult * w.uptime) / (w.cd / st.speed);
}

export function totalDps(power, st) {
  let best = 0;
  for (const id of WEAPON_ORDER) best = Math.max(best, weaponDps(id, power, st));
  if (st.orbitalBlades > 0) best += weaponDps('orbital', power, st);
  return best * st.dmgMul;
}

// ───────────────────────────────────────────────────────────── HP · 시간
export function targetMaxHp(round) {
  const r = Math.max(1, round | 0);
  const tier = tierForRound(r);
  if (r <= 50) {
    return Math.round(HP.base * Math.pow(HP.growth, r - 1) * wallStep(r) * tier.hpMul);
  }
  // R51+ 무한 심연: R50의 실제 값에서 이어서 성장한다 (벽 배율까지 이어진다)
  const base50 = targetMaxHp(50);
  const tierStep = TIERS[4].hpMul / TIERS[3].hpMul;
  return Math.round(base50 * tierStep * Math.pow(HP.voidGrowth, r - 50));
}

// 보스 하나의 총 가치(골드). 체력을 깎은 비율만큼 즉시 들어온다.
export function bossValue(round) {
  const r = Math.max(1, round | 0);
  const raw = BASE.goldBase * Math.pow(BASE.goldGrowth, r - 1);
  return Math.max(10, Math.round(raw / 5) * 5);
}

// 보스 하나를 부술 때 얻는 코어 정수
export function coreGain(round, mul = 1) {
  const r = Math.max(1, round | 0);
  return Math.max(1, Math.round((BASE.coreBase + BASE.corePerRound * (r - 1)) * mul));
}

// 한 판 전체 제한시간 — 업그레이드·유물·환생을 다 합쳐도 40초를 넘지 않는다.
export function runTimeMax(stats = {}, save = {}) {
  const timeLv = (stats.timeLv || 0);
  const rebirths = Math.min(20, save.rebirths || 0);
  const relic = stats.timeRelic || 0;
  const t = BASE.runTime + BASE.timeNode * timeLv + BASE.timeRebirth * rebirths + relic;
  return Math.min(BASE.runTimeCap, Math.max(BASE.runTime, Math.round(t * 2) / 2));
}

export function rebirthCores(round, mul = 1) {
  const r = Math.max(1, round | 0);
  return Math.max(1, Math.floor(BASE.rebirthBase * Math.pow(r, 1.15) * mul));
}

// ───────────────────────────────────────────────────────────── 별자리 (인런 · 골드)
// 한 판 안에서만 유지된다. 골드로 하나씩 켜고, 런이 끝나면 별이 다시 꺼진다.
export const STARS = [
  { id: 'power', kr: '공명', glyph: '◈', max: 15, cost: 45, growth: 1.42, role: '모든 무기 피해를 함께 올린다', effect: (l) => `전체 피해 +${(l * 7)}%`, apply: (s, l) => { s.powerMul *= Math.pow(1.07, l); } },
  { id: 'edge', kr: '예리', glyph: '⚔', max: 10, cost: 40, growth: 1.45, role: '참격 피해를 올린다', effect: (l) => `참격 피해 +${l * 15}%`, apply: (s, l) => { s.bladeMul *= Math.pow(1.15, l); } },
  { id: 'weight', kr: '중량', glyph: '⚒', max: 10, cost: 40, growth: 1.45, role: '타격 피해를 올린다', effect: (l) => `타격 피해 +${l * 15}%`, apply: (s, l) => { s.hammerMul *= Math.pow(1.15, l); } },
  { id: 'heat', kr: '열선', glyph: '⌁', max: 10, cost: 40, growth: 1.45, role: '관통 피해를 올린다', effect: (l) => `관통 피해 +${l * 15}%`, apply: (s, l) => { s.drillMul *= Math.pow(1.15, l); } },
  { id: 'haste', kr: '가속', glyph: '»', max: 12, cost: 55, growth: 1.44, role: '모든 무기가 빨라진다', effect: (l) => `공격 속도 +${l * 4.5}%`, apply: (s, l) => { s.speed *= Math.pow(1.045, l); } },
  { id: 'crit', kr: '정밀', glyph: '✶', max: 10, cost: 65, growth: 1.44, role: '치명타 확률을 올린다', effect: (l) => `치명타 확률 +${(l * 3.5).toFixed(1)}%`, apply: (s, l) => { s.crit += 0.035 * l; } },
  { id: 'fury', kr: '격노', glyph: '✷', max: 10, cost: 65, growth: 1.44, role: '치명타 배율을 올린다', effect: (l) => `치명타 배율 +${(l * 0.22).toFixed(2)}배`, apply: (s, l) => { s.critMult += 0.22 * l; } },
  { id: 'time', kr: '여유', glyph: '⏣', max: 8, cost: 110, growth: 1.6, role: '한 판의 제한시간을 늘린다', effect: (l) => `제한시간 +${(l * BASE.timeNode).toFixed(1)}초`, apply: (s, l) => { s.timeLv += l; } },
  { id: 'greed', kr: '탐욕', glyph: '✦', max: 10, cost: 70, growth: 1.5, role: '골드가 더 많이 쌓인다', effect: (l) => `골드 +${l * 12}%`, apply: (s, l) => { s.goldMul *= 1 + 0.12 * l; } },
  { id: 'core', kr: '정수', glyph: '❖', max: 6, cost: 160, growth: 1.65, role: '코어 정수가 더 많이 나온다', effect: (l) => `코어 +${l * 8}%`, apply: (s, l) => { s.coreMul *= 1 + 0.08 * l; } },
  { id: 'orbit', kr: '궤도', glyph: '◎', max: 6, cost: 180, growth: 1.75, role: '주위를 도는 위성을 부른다', effect: (l) => `위성 +${l}기`, apply: (s, l) => { s.orbitalBlades += l; } },
  { id: 'fever', kr: '발화', glyph: '❂', max: 8, cost: 90, growth: 1.5, role: '약점을 찌를 때 피버가 빨리 찬다', effect: (l) => `피버 게이지 +${l * 12}%`, apply: (s, l) => { s.feverGain *= 1 + 0.12 * l; } },
  { id: 'head', kr: '선봉', glyph: '⇥', max: 5, cost: 320, growth: 2.1, role: '판을 더 깊은 라운드에서 시작한다', effect: (l) => `${1 + l}라운드에서 시작`, apply: (s, l) => { s.startRound += l; } },
  { id: 'mark', kr: '각인', glyph: '✜', max: 40, cost: 240, growth: 1.22, role: '가장 비싸고 가장 강한 전체 강화', effect: (l) => `전체 피해 +${l * 6}%`, apply: (s, l) => { s.dmgMul *= Math.pow(1.06, l); } },
];
export const STAR_BY_ID = Object.fromEntries(STARS.map((n) => [n.id, n]));

export function starCost(node, level) {
  return Math.round((node.cost * Math.pow(node.growth, level)) / 5) * 5;
}
export function starTotalCost(node) {
  let s = 0;
  for (let l = 0; l < node.max; l++) s += starCost(node, l);
  return s;
}

// ───────────────────────────────────────────────────────────── 유물 (코어)
export const RELICS = [
  { id: 'heart', kr: '균열의 심장', glyph: '❤', desc: '치명타 배율 +0.7', apply: (s) => { s.critMult += 0.7; } },
  { id: 'hourglass', kr: '잔혹한 모래', glyph: '⧖', desc: '제한시간 +2초', apply: (s) => { s.timeRelic += 2.0; } },
  { id: 'resonator', kr: '공명 결정', glyph: '✜', desc: '피버 게이지 +45%', apply: (s) => { s.feverGain *= 1.45; } },
  { id: 'smith', kr: '대장장이 손', glyph: '⚒', desc: '타격 피해 +38%', apply: (s) => { s.hammerMul *= 1.38; } },
  { id: 'frost', kr: '서리 칼날', glyph: '⚔', desc: '참격 피해 +38%', apply: (s) => { s.bladeMul *= 1.38; } },
  { id: 'coil', kr: '과열 코일', glyph: '⌁', desc: '관통 피해 +38%', apply: (s) => { s.drillMul *= 1.38; } },
  { id: 'eye', kr: '위성의 눈', glyph: '◎', desc: '위성 +1기 · 위성 피해 +22%', apply: (s) => { s.orbitalBlades += 1; s.orbitalMul *= 1.22; } },
  { id: 'raider', kr: '약탈자의 인장', glyph: '❖', desc: '코어 +30%', apply: (s) => { s.coreMul *= 1.3; } },
  { id: 'shard', kr: '흑요석 파편', glyph: '◆', desc: '전체 피해 +13%', apply: (s) => { s.dmgMul *= 1.13; } },
  { id: 'rune', kr: '재생의 룬', glyph: '⟁', desc: '시작 피버 +40', apply: (s) => { s.startFever += 40; } },
  { id: 'compass', kr: '심연의 나침반', glyph: '✧', desc: '공허에서 피해 +20%', apply: (s) => { s.voidMul *= 1.2; } },
  { id: 'last', kr: '최후의 망치', glyph: '⬢', desc: '벽 보스 피해 +25%', apply: (s) => { s.wallDmg *= 1.25; } },
  { id: 'tempo', kr: '빠른 손', glyph: '»', desc: '공격 속도 +12%', apply: (s) => { s.speed *= 1.12; } },
  { id: 'hoard', kr: '수집가의 금고', glyph: '✦', desc: '골드 +25%', apply: (s) => { s.goldMul *= 1.25; } },
  { id: 'scar', kr: '상흔', glyph: '✜', desc: '전체 피해 +10%', apply: (s) => { s.dmgMul *= 1.1; } },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

// ───────────────────────────────────────────────────────────── 키네틱 배선
export const GRID_NODES = [
  { id: 'blade', x: 50, y: 12, kr: '참격' },
  { id: 'hammer', x: 88, y: 38, kr: '타격' },
  { id: 'drill', x: 72, y: 86, kr: '관통' },
  { id: 'orbital', x: 28, y: 86, kr: '위성' },
  { id: 'core', x: 11, y: 38, kr: '심장' },
];
export const GRID_NODE_BY_ID = Object.fromEntries(GRID_NODES.map((n) => [n.id, n]));

export const LINKS = [
  { id: 'core-blade', a: 'core', b: 'blade', kr: '심장 박동', desc: '참격마다 심장이 울려 전체 피해 상승', boost: 0.1, all: true },
  { id: 'core-orbital', a: 'core', b: 'orbital', kr: '심장 위성', desc: '심장이 위성을 밀어 전체 피해 상승', boost: 0.1, all: true },
  { id: 'blade-hammer', a: 'blade', b: 'hammer', kr: '충격 참격', desc: '타격마다 참격 파동', boost: 0.22 },
  { id: 'hammer-drill', a: 'hammer', b: 'drill', kr: '과열 방전', desc: '타격마다 관통 방전', boost: 0.22 },
  { id: 'blade-drill', a: 'blade', b: 'drill', kr: '절단 열선', desc: '참격 8회마다 용해', boost: 0.22 },
  { id: 'blade-orbital', a: 'blade', b: 'orbital', kr: '위성 검기', desc: '참격마다 위성 사출', boost: 0.2 },
  { id: 'hammer-orbital', a: 'hammer', b: 'orbital', kr: '궤도 포격', desc: '타격마다 위성 폭격', boost: 0.2 },
  { id: 'drill-orbital', a: 'drill', b: 'orbital', kr: '용해 위성', desc: '관통 중 위성 가속', boost: 0.2 },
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

// 시련 해금 판정 — 탭 화면과 실제 토글이 같은 기준을 쓴다.
// (예전에는 탭은 '이번 판 라운드'까지 보고 토글은 '최고 기록'만 봐서,
//  깊게 들어간 판에서 탭이 열린 것처럼 보이지만 누를 수 없는 불일치가 있었다)
export function contractsUnlocked(save, round = 1) {
  const best = Math.max((save && save.best && save.best.round) || 0, round | 0);
  return best >= CONTRACTS_UNLOCK_ROUND;
}

// ───────────────────────────────────────────────────────────── 이정표 (스팀 도전과제)
// 판이 끝날 때마다 달성 여부를 검사한다. 도감에 전부 보이고, 처음 달성하면 배너로 알린다.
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

/** 새로 달성한 이정표만 돌려준다. save.milestones 에 기록해 한 번만 알린다. */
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

// 보스의 화면상 실루엣 배율 — 키 큰 형체는 화면 위쪽 HUD와 부딪히지 않게 줄인다.
export function bossSilhouette(tier) {
  const kind = tier && tier.shape;
  // 원근 투영(CAM 3.6)이 앞면을 최대 1.38배까지 키우므로, 형체별로 그만큼 되돌린다.
  // 이렇게 해야 다섯 보스가 '같은 크기'로 보이고 클릭 판정과도 어긋나지 않는다.
  if (kind === 'monolith') return { x: 0.82, y: 0.88 };
  if (kind === 'crystal') return { x: 0.9, y: 1.06 };
  if (kind === 'sphere') return { x: 0.9, y: 0.9 };
  if (kind === 'vault') return { x: 0.9, y: 0.8 };
  return { x: 1.0, y: 0.92 };
}

// 피해 숫자의 크기 — 보스 최대 체력 대비 비율로 정한다 (작은 피해가 화면을 덮지 않게)
export function popupScale(dmg, maxHp) {
  const rel = maxHp > 0 ? dmg / maxHp : 0;
  const k = Math.sqrt(Math.max(0, rel) / BASE.popupScaleFrac);
  return clamp(0.62 + k * 0.5, 0.62, 1.7);
}

// ───────────────────────────────────────────────────────────── 연구소 탭 해금
// 진행 가능한 수준이 되기 전에는 탭을 잠그고, 조건을 한 줄로 보여준다.
export const TABS = [
  { id: 'stars', kr: '별자리', glyph: '✦', sub: '기본 강화' },
  { id: 'relics', kr: '유물', glyph: '▣', sub: '코어로 뽑기' },
  { id: 'grid', kr: '배선도', glyph: '⌁', sub: '칩셋 연결' },
  { id: 'rebirth', kr: '환생', glyph: '❂', sub: '영구 강화' },
  { id: 'contracts', kr: '시련', glyph: '✧', sub: '위험한 계약' },
];

export function tabState(tab, save, round = 1) {
  const best = Math.max(save.best ? save.best.round : 0, round | 0);
  switch (tab) {
    case 'stars':
      return { open: true, need: '' };
    case 'relics':
      return best >= 5 || (save.cores || 0) > 0
        ? { open: true, need: '' }
        : { open: false, need: '5라운드에 닿으면 열린다' };
    case 'grid':
      return (save.chips || []).length > 0
        ? { open: true, need: '' }
        : { open: false, need: '10라운드 벽 보스를 처음 부수면 열린다' };
    case 'rebirth':
      return best >= BASE.rebirthUnlock
        ? { open: true, need: '' }
        : { open: false, need: `${BASE.rebirthUnlock}라운드에 닿으면 열린다` };
    case 'contracts':
      return contractsUnlocked(save, best)
        ? { open: true, need: '' }
        : { open: false, need: `${CONTRACTS_UNLOCK_ROUND}라운드에 닿으면 열린다` };
    default:
      return { open: false, need: '' };
  }
}

// ───────────────────────────────────────────────────────────── 영구 강화 (코어 · 환생 탭)
// 판이 끝나도 남는다. 환생 탭에서 코어로 산다.
export const PERMA = [
  { id: 'legacy', kr: '유산', glyph: '◈', max: 12, cost: 60, growth: 1.7, role: '판을 시작할 때 골드를 들고 시작한다', effect: (l) => `시작 골드 +${l * 80}`, apply: (s, l) => { s.startGold += l * 80; } },
  { id: 'heart', kr: '영구 심장', glyph: '❤', max: 20, cost: 90, growth: 1.45, role: '모든 피해를 영구히 올린다', effect: (l) => `전체 피해 +${l * 6}%`, apply: (s, l) => { s.dmgMul *= Math.pow(1.06, l); } },
  { id: 'vault', kr: '성물함', glyph: '▣', max: 2, cost: 700, growth: 3.2, role: '유물을 더 많이 장착한다', effect: (l) => `유물 칸 +${l}`, apply: () => {} },
  { id: 'core', kr: '정수 결정', glyph: '❖', max: 10, cost: 100, growth: 1.55, role: '코어를 더 많이 얻는다', effect: (l) => `코어 +${l * 10}%`, apply: (s, l) => { s.coreMul *= 1 + 0.1 * l; } },
];
export const PERMA_BY_ID = Object.fromEntries(PERMA.map((n) => [n.id, n]));

export function permaCost(node, level) {
  return Math.round(node.cost * Math.pow(node.growth, level));
}

export function relicSlots(save) {
  return 3 + ((save.perma && save.perma.vault) || 0) + Math.min(2, Math.floor((save.rebirths || 0) / 10));
}

// ───────────────────────────────────────────────────────────── 세이브
export function createSave() {
  return {
    v: 2,
    cores: 0,
    rebirths: 0,
    best: { round: 0, cores: 0, run: 0 },
    runs: 0,
    links: [],
    chips: [],
    relics: [],
    equipped: [],
    perma: {},
    contracts: [],
    seenTiers: {},
    seenContracts: {},
    muted: false,
    reduced: false,
    tutorial: true,
    since: 0,
    voidBest: 0,
    // 기록 · 도감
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
  if (Array.isArray(raw.relics)) s.relics = [...new Set(raw.relics.filter((id) => RELIC_BY_ID[id]))];
  if (Array.isArray(raw.equipped)) s.equipped = raw.equipped.filter((id) => s.relics.includes(id));
  s.equipped = [...new Set(s.equipped)].slice(0, relicSlots(s));
  if (Array.isArray(raw.contracts)) s.contracts = [...new Set(raw.contracts.filter((id) => CONTRACT_BY_ID[id]))].slice(0, 3);
  if (raw.seenTiers && typeof raw.seenTiers === 'object') s.seenTiers = { ...raw.seenTiers };
  if (raw.seenContracts && typeof raw.seenContracts === 'object') s.seenContracts = { ...raw.seenContracts };
  s.muted = !!raw.muted;
  s.reduced = !!raw.reduced;
  s.tutorial = raw.tutorial !== false;
  if (isNum(raw.since)) s.since = raw.since;
  if (isNum(raw.voidBest)) s.voidBest = Math.floor(raw.voidBest);
  if (isNum(+raw.totalDamage)) s.totalDamage = Math.floor(raw.totalDamage);
  if (isNum(+raw.totalCores)) s.totalCores = Math.floor(raw.totalCores);
  if (isNum(raw.bestTime)) s.bestTime = raw.bestTime;
  if (isNum(raw.tutorialStep)) s.tutorialStep = Math.min(9, Math.floor(raw.tutorialStep));
  if (raw.seenRelics && typeof raw.seenRelics === 'object') s.seenRelics = { ...raw.seenRelics };
  if (raw.milestones && typeof raw.milestones === 'object') s.milestones = { ...raw.milestones };
  return s;
}

export function serializableSave(s) {
  return JSON.stringify({
    v: 2,
    cores: Math.round(s.cores || 0),
    rebirths: s.rebirths || 0,
    best: s.best, runs: s.runs,
    links: s.links, chips: s.chips, relics: s.relics, equipped: s.equipped, perma: s.perma,
    contracts: s.contracts, seenTiers: s.seenTiers, seenContracts: s.seenContracts,
    muted: s.muted, reduced: s.reduced, tutorial: s.tutorial, since: s.since, voidBest: s.voidBest,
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
