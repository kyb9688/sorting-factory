// MONOLITH CRUSHER — 데이터 · 밸런스 · 세이브 스키마
// 라운드마다 거대한 하나가 온다. 시간이 끝날 때까지 부순다.
//
// 이 파일은 DOM을 모른다. game.js / render.js / test 가 전부 여기서 수치를 가져간다.

export const CACHE = '20261202monolith1';
export const SAVE_KEY = 'ssmonolith.v1';
export const GAME_VERSION = '1.0.0';

export const RUN = {
  startTime: 90,
  timeBonusBase: 7,
  timeBonusPerRound: 0.9,
  timeBonusCap: 26,
  hpBase: 210,
  hpGrowth: 1.55,
  manaPerDamage: 0.135,
  cardCostRate: 0.12,
  roundScore: 240,
  manaScore: 90,
  critBase: 0.08,
  critMult: 2.0,
  breakTime: 1.35,
  slowmo: 0.16,
  endTime: 1.1,
  basePower: 10,
  startRoundMax: 6,
};

// ─────────────────────────────────────────────────────────────── 타겟 등급
// 라운드 구간이 바뀌면 '더 거대하고 단단한' 것이 온다. hpMul 이 그 체감이다.
export const TIERS = [
  {
    id: 'crystal', from: 1, to: 5, hpMul: 1.0,
    kr: '태초의 원석', en: 'PRIMORDIAL MONOLITH', tag: 'CRYSTAL',
    accent: '#ffd27a', accent2: '#8fd8ff', ember: '#ffe9b0',
    body: '#243349', body2: '#0d1522', rim: 'rgba(180,225,255,0.55)',
    ambient: 'rgba(255,204,122,0.16)', shard: '#bfe9ff',
  },
  {
    id: 'vault', from: 6, to: 10, hpMul: 1.15,
    kr: '기계 봉인 금고', en: 'SEALED VAULT', tag: 'VAULT',
    accent: '#ffbe5c', accent2: '#ff8a3c', ember: '#ffd98a',
    body: '#4a3418', body2: '#1b1208', rim: 'rgba(255,190,92,0.55)',
    ambient: 'rgba(255,170,70,0.18)', shard: '#ffc766',
  },
  {
    id: 'reactor', from: 11, to: 15, hpMul: 1.3,
    kr: '플라즈마 반응로', en: 'PLASMA CORE', tag: 'REACTOR',
    accent: '#ff8a4c', accent2: '#ffd0a0', ember: '#ffb070',
    body: '#3a2320', body2: '#160b0a', rim: 'rgba(255,138,76,0.6)',
    ambient: 'rgba(255,110,60,0.2)', shard: '#ffb27a',
  },
  {
    id: 'relic', from: 16, to: 999999, hpMul: 1.5,
    kr: '고대 유적 성물', en: 'ANCIENT RELIC', tag: 'RELIC',
    accent: '#8ef0d0', accent2: '#d8c8ff', ember: '#a8ffe0',
    body: '#2b3a36', body2: '#0c1412', rim: 'rgba(142,240,208,0.55)',
    ambient: 'rgba(120,240,208,0.16)', shard: '#9ff0d8',
  },
];

export function tierForRound(round) {
  for (const t of TIERS) if (round >= t.from && round <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) {
  return TIERS.findIndex((t) => t.id === (tier && tier.id));
}

// ─────────────────────────────────────────────────────────────── 무기
export const WEAPONS = {
  blade: {
    id: 'blade', slot: 1, tier: 1, kr: '월하 검기', en: 'EDGE',
    unlockRound: 1, hitCd: 0.16, mult: 0.95, glyph: '⚔',
    color: '#a9e8ff', hint: '드래그로 베기',
  },
  hammer: {
    id: 'hammer', slot: 2, tier: 2, kr: '공성 해머', en: 'SIEGE',
    unlockRound: 3, hitCd: 0.5, mult: 3.0, glyph: '⚒',
    color: '#ffb35c', hint: '클릭으로 타격',
  },
  drill: {
    id: 'drill', slot: 3, tier: 3, kr: '플라즈마 드릴', en: 'PLASMA',
    unlockRound: 6, hitCd: 0.075, mult: 0.72, glyph: '⌁',
    color: '#ff8a5c', hint: '누르고 지지기',
  },
};
export const WEAPON_ORDER = ['blade', 'hammer', 'drill'];

export const ORBITAL = {
  unlockRound: 9,
  baseBlades: 2,
  maxBlades: 6,
  cd: 0.42,
  mult: 0.85,
  radius: 1.5,
  speed: 1.35,
};

// ───────────────────────────────────────────────────────────────── 수치 함수
export function targetMaxHp(round) {
  const r = Math.max(1, round | 0);
  const tier = tierForRound(r);
  return Math.round(RUN.hpBase * Math.pow(RUN.hpGrowth, r - 1) * tier.hpMul);
}

export function timeBonusForRound(round, extra = 0) {
  const r = Math.max(1, round | 0);
  const raw = RUN.timeBonusBase + RUN.timeBonusPerRound * r + extra;
  return Math.min(RUN.timeBonusCap + extra, Math.round(raw * 10) / 10);
}

export function cardCost(round) {
  const r = Math.max(1, round | 0);
  return Math.max(10, Math.round(RUN.cardCostRate * targetMaxHp(r)));
}

// ─────────────────────────────────────────────────────────────── 강화 카드
// 라운드 클리어마다 3장 중 1장. '누르면 바로 세지는' 것만 넣는다.
export const CARDS = [
  {
    id: 'power', name: '공명', en: 'RESONANCE', glyph: '◈', rarity: 1,
    desc: () => '모든 무기 위력 +18%',
    apply: (s) => { s.powerMul *= 1.18; },
  },
  {
    id: 'edge', name: '월하', en: 'MOONCUT', glyph: '⚔', rarity: 1,
    desc: () => '검기 위력 +38%',
    apply: (s) => { s.bladeMult *= 1.38; },
  },
  {
    id: 'weight', name: '중압', en: 'WEIGHT', glyph: '⚒', rarity: 1,
    desc: () => '해머 위력 +38%',
    apply: (s) => { s.hammerMult *= 1.38; },
  },
  {
    id: 'heat', name: '과열', en: 'OVERHEAT', glyph: '⌁', rarity: 1,
    desc: () => '드릴 위력 +38%',
    apply: (s) => { s.drillMult *= 1.38; },
  },
  {
    id: 'fault', name: '급소', en: 'FAULT LINE', glyph: '✶', rarity: 2,
    desc: () => '치명타 확률 +6%',
    apply: (s) => { s.crit += 0.06; },
  },
  {
    id: 'rupture', name: '파쇄', en: 'RUPTURE', glyph: '✷', rarity: 2,
    desc: () => '치명타 피해 +40%',
    apply: (s) => { s.critMult += 0.40; },
  },
  {
    id: 'momentum', name: '가속', en: 'MOMENTUM', glyph: '»', rarity: 2,
    desc: () => '공격 속도 +13%',
    apply: (s) => { s.speed *= 1.13; },
  },
  {
    id: 'satellite', name: '위성', en: 'SATELLITE', glyph: '◎', rarity: 2,
    desc: () => '궤도 칼날 +1 (최대 6개)',
    apply: (s) => { s.orbitalBlades += 1; },
    limit: (s) => s.orbitalBlades < ORBITAL.maxBlades,
  },
  {
    id: 'spin', name: '자전', en: 'SPIN', glyph: '✳', rarity: 2,
    desc: () => '궤도 위력 +45%',
    apply: (s) => { s.orbitalMult *= 1.45; },
  },
  {
    id: 'reserve', name: '여유', en: 'RESERVE', glyph: '⏣', rarity: 2,
    desc: () => '남은 시간 +8초',
    apply: (s) => { s.bonusTime += 8; },
  },
  {
    id: 'afterglow', name: '잔향', en: 'AFTERGLOW', glyph: '≈', rarity: 1,
    desc: () => '라운드 클리어 시간 보너스 +2초',
    apply: (s) => { s.roundBonus += 2; },
  },
  {
    id: 'alchemy', name: '연금', en: 'ALCHEMY', glyph: '❖', rarity: 1,
    desc: () => '마나 획득 +28%',
    apply: (s) => { s.manaMult *= 1.28; },
  },
  {
    id: 'hoard', name: '축적', en: 'HOARD', glyph: '▤', rarity: 2,
    desc: () => '남은 마나의 점수 전환 +60%',
    apply: (s) => { s.bankMult *= 1.6; },
  },
  {
    id: 'giant', name: '거인의 일격', en: 'GIANT', glyph: '⬢', rarity: 2,
    desc: () => '모든 피해 +14%',
    apply: (s) => { s.dmgMult *= 1.14; },
  },
  {
    id: 'surge', name: '맥동', en: 'SURGE', glyph: '⌇', rarity: 2,
    desc: () => '궤도 속도 +25% · 위력 +20%',
    apply: (s) => { s.orbitalSpeed *= 1.25; s.orbitalMult *= 1.20; },
  },
];
export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// 무기 해금 전에는 그 무기 카드가 덜 나온다(잠금 상태에서도 쌓이지만 체감상 손해).
export function cardWeight(card, round, stats) {
  if (card.limit && !card.limit(stats)) return 0;
  const w = WEAPONS[card.id];
  if (w && round < w.unlockRound) return 0.35;
  if (card.id === 'satellite') return round >= ORBITAL.unlockRound ? 1.0 : 0.3;
  return 1;
}

export function pickCards(round, stats, rng, count = 3) {
  const pool = CARDS.map((c) => ({ c, w: cardWeight(c, round, stats) }))
    .filter((x) => x.w > 0);
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    let total = pool.reduce((a, x) => a + x.w, 0);
    let roll = rng() * total;
    let idx = 0;
    for (let j = 0; j < pool.length; j++) {
      roll -= pool[j].w;
      if (roll <= 0) { idx = j; break; }
      idx = j;
    }
    out.push(pool[idx].c);
    pool.splice(idx, 1);
  }
  return out;
}

// ────────────────────────────────────────────────────────────── 영구 연구소
// 별가루(STARDUST)로 사는 영구 강화. 런이 끝나면 여기서만 자란다.
export const LAB = [
  { id: 'resonance', name: '공명 회로', en: 'RESONANCE', glyph: '◈', max: 10, cost: 5, growth: 1.5, desc: '+8% 시작 위력', effect: (l) => `시작 위력 +${l * 8}%` },
  { id: 'edge', name: '예리함', en: 'EDGE', glyph: '⚔', max: 10, cost: 4, growth: 1.5, desc: '+12% 검기', effect: (l) => `검기 위력 +${l * 12}%` },
  { id: 'weight', name: '중량', en: 'WEIGHT', glyph: '⚒', max: 10, cost: 4, growth: 1.5, desc: '+12% 해머', effect: (l) => `해머 위력 +${l * 12}%` },
  { id: 'heat', name: '열선', en: 'HEAT', glyph: '⌁', max: 10, cost: 4, growth: 1.5, desc: '+12% 드릴', effect: (l) => `드릴 위력 +${l * 12}%` },
  { id: 'precision', name: '정밀', en: 'PRECISION', glyph: '✶', max: 6, cost: 8, growth: 1.55, desc: '+3% 치명타', effect: (l) => `치명타 +${l * 3}%` },
  { id: 'fury', name: '분노', en: 'FURY', glyph: '✷', max: 5, cost: 10, growth: 1.6, desc: '+0.3 치명 피해', effect: (l) => `치명타 피해 ×${(2 + l * 0.3).toFixed(1)}` },
  { id: 'surge', name: '맥동', en: 'SURGE', glyph: '»', max: 6, cost: 8, growth: 1.55, desc: '+6% 공격 속도', effect: (l) => `공격 속도 +${l * 6}%` },
  { id: 'orbit', name: '위성 궤도', en: 'ORBIT', glyph: '◎', max: 4, cost: 12, growth: 1.7, desc: '궤도 칼날 +1', effect: (l) => `궤도 칼날 +${l}` },
  { id: 'reserve', name: '비축', en: 'RESERVE', glyph: '⏣', max: 8, cost: 6, growth: 1.5, desc: '+5초 시작 시간', effect: (l) => `시작 시간 +${l * 5}초` },
  { id: 'flow', name: '흐름', en: 'FLOW', glyph: '≈', max: 6, cost: 7, growth: 1.5, desc: '+1.2초 라운드 보너스', effect: (l) => `라운드 보너스 +${(l * 1.2).toFixed(1)}초` },
  { id: 'alchemy', name: '연금술', en: 'ALCHEMY', glyph: '❖', max: 8, cost: 5, growth: 1.5, desc: '+12% 마나', effect: (l) => `마나 획득 +${l * 12}%` },
  { id: 'headstart', name: '선봉', en: 'HEADSTART', glyph: '⇥', max: 5, cost: 14, growth: 1.75, desc: '라운드 +1에서 시작 · 시작 위력 +15%', effect: (l) => `${1 + l} 라운드부터 · 시작 위력 +${l * 15}%` },
  { id: 'fortune', name: '행운', en: 'FORTUNE', glyph: '✦', max: 6, cost: 8, growth: 1.55, desc: '+12% 별가루', effect: (l) => `별가루 +${l * 12}%` },
];
export const LAB_BY_ID = Object.fromEntries(LAB.map((n) => [n.id, n]));

export function labCost(node, level) {
  return Math.round(node.cost * Math.pow(node.growth, level));
}
export function labTotalCost(node) {
  let sum = 0;
  for (let l = 0; l < node.max; l++) sum += labCost(node, l);
  return sum;
}
export function labMaxTotal() {
  return LAB.reduce((a, n) => a + labTotalCost(n), 0);
}

// ─────────────────────────────────────────────────────────────── 세이브
export function createSave() {
  return {
    v: 1,
    stardust: 0,
    best: { round: 0, score: 0 },
    runs: 0,
    totalScore: 0,
    lab: {},
    muted: false,
    seenTiers: {},
    tutorial: true,
    since: 0,
  };
}

const isNum = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function normalizeSave(raw) {
  const s = createSave();
  if (!raw || typeof raw !== 'object') return s;
  if (isNum(raw.stardust)) s.stardust = Math.floor(raw.stardust);
  if (raw.best && isNum(raw.best.round) && isNum(raw.best.score)) {
    s.best.round = Math.floor(raw.best.round);
    s.best.score = Math.floor(raw.best.score);
  }
  if (isNum(raw.runs)) s.runs = Math.floor(raw.runs);
  if (isNum(raw.totalScore)) s.totalScore = Math.floor(raw.totalScore);
  if (raw.lab && typeof raw.lab === 'object') {
    for (const node of LAB) {
      const lv = raw.lab[node.id];
      if (isNum(lv)) s.lab[node.id] = Math.min(node.max, Math.floor(lv));
    }
  }
  s.muted = !!raw.muted;
  if (raw.seenTiers && typeof raw.seenTiers === 'object') s.seenTiers = { ...raw.seenTiers };
  s.tutorial = raw.tutorial !== false;
  if (isNum(raw.since)) s.since = raw.since;
  return s;
}

export function serializableSave(s) {
  return JSON.stringify({
    v: 1,
    stardust: s.stardust,
    best: s.best,
    runs: s.runs,
    totalScore: s.totalScore,
    lab: s.lab,
    muted: s.muted,
    seenTiers: s.seenTiers,
    tutorial: s.tutorial,
    since: s.since,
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
  try {
    storage.setItem(key, serializableSave(save));
    return true;
  } catch (e) {
    return false;
  }
}

// ───────────────────────────────────────────────────────────────── 유틸
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rand(rng, lo, hi) { return lo + (rng() - 0) * (hi - lo); }
export function hashSeed(n) {
  let h = 2166136261 ^ (n | 0);
  h = Math.imul(h, 16777619);
  h ^= h >>> 13;
  return h >>> 0;
}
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
export function formatNum(n) {
  const v = Math.max(0, Math.floor(n));
  if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
export function formatTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
