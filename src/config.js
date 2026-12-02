// MONOLITH BREAKER — 데이터 · 밸런스 · 세이브 스키마
//
// 이 파일은 DOM을 모른다. 게임 · 렌더러 · 시뮬레이터 · QA가 모두 여기서 수치를 가져간다.
// 밸런스의 단일 출처(single source of truth)이므로 수치를 바꾸면 반드시
// `node test/balance-sim.mjs` 로 3시간/4시간 목표를 다시 확인한다.

export const CACHE = '20261202steam1';
export const SAVE_KEY = 'ssmonolith.steam.v1';
export const VERSION = '2.0.0';

// ───────────────────────────────────────────────────────────── 기본 상수
export const BASE = {
  power: 10,
  crit: 0.08,
  critMult: 2.0,
  speed: 1.0,
  // 라운드 제한시간(초). 라운드가 깊어질수록 조금씩 늘어난다.
  limitBase: 104,
  limitPerRound: 0.85,
  limitOpening: 24,
  limitWallBonus: 1.0,
  // 약점 인장
  sealEvery: 5.2,
  sealLife: 3.4,
  sealDamage: 2.2,
  sealFever: 13,
  sealMissFever: 2,
  // 공명 피버
  feverTime: 5.0,
  feverDmg: 2.0,
  feverSpeed: 1.5,
  feverSealEvery: 1.15,
  // 처치 보상
  echoBase: 1,
  echoRoundPow: 1.45,
  labCostScale: 0.5,
  // 라운드 클리어 카드
  cardsPerPick: 3,
  breakSlow: 0.18,
};

// ───────────────────────────────────────────────────────────── 라운드 HP
// 구간마다 '벽(wall)'이 있고, 벽을 넘으면 HP 기준선이 영구히 올라간다.
// 환생(Overhaul)으로 얻은 영구 배율이 그 벽을 넘는 열쇠다.
export const HP = {
  base: 2000,
  growth: 1.24,
  tiers: 1.0,          // (참고용)
  voidGrowth: 1.21,    // R51+ 무한 심연
};

export const WALLS = {
  10: 1.4,
  20: 1.45,
  35: 1.5,
  50: 1.55,
  60: 1.7,
};

// 벽은 그 라운드 하나에만 적용된다. 통과하면 다음 라운드는 원래 곡선으로 돌아간다.
// (누적시키면 벽 하나가 이후 전체를 영구히 무겁게 만들어 실패 비용이 통제 불능이 된다.)
export function wallStep(round) {
  return WALLS[round] || 1;
}

export function isWallRound(round) {
  return !!WALLS[round];
}

// ───────────────────────────────────────────────────────────── 타겟 등급
// 초반의 소박한 잡석 → 후반의 흉악한 거신. 같은 게임인데 손맛과 색이 바뀐다.
export const TIERS = [
  {
    id: 'rubble', from: 1, to: 10, hpMul: 1.0,
    kr: '잔해 더미', en: 'RUBBLE', tag: 'RUBBLE',
    accent: '#c9d2dc', accent2: '#8b98a6', ember: '#e8eef5',
    body: '#59616c', body2: '#20252c', rim: 'rgba(200,214,228,0.45)',
    ambient: 'rgba(180,196,214,0.10)', shard: '#c3cedb',
    shape: 'rock',
  },
  {
    id: 'vault', from: 11, to: 20, hpMul: 1.35,
    kr: '증기 금고', en: 'BRASS VAULT', tag: 'VAULT',
    accent: '#ffbe5c', accent2: '#ff8a3c', ember: '#ffd98a',
    body: '#4a3418', body2: '#1b1208', rim: 'rgba(255,190,92,0.5)',
    ambient: 'rgba(255,170,70,0.14)', shard: '#ffc766',
    shape: 'vault',
  },
  {
    id: 'fusor', from: 21, to: 35, hpMul: 1.7,
    kr: '티타늄 융합로', en: 'TITANIUM FUSOR', tag: 'FUSOR',
    accent: '#5fe6ff', accent2: '#9d8bff', ember: '#bfefff',
    body: '#2b3038', body2: '#0b0f14', rim: 'rgba(95,230,255,0.55)',
    ambient: 'rgba(70,200,255,0.14)', shard: '#9fe9ff',
    shape: 'sphere',
  },
  {
    id: 'obsidian', from: 36, to: 50, hpMul: 2.1,
    kr: '흑요석 거신', en: 'OBSIDIAN COLOSSUS', tag: 'OBSIDIAN',
    accent: '#ff9a4d', accent2: '#ff4d6d', ember: '#ffca8a',
    body: '#1a1418', body2: '#070507', rim: 'rgba(255,120,80,0.5)',
    ambient: 'rgba(255,90,60,0.14)', shard: '#ffb37a',
    shape: 'heart',
  },
  {
    id: 'void', from: 51, to: 999999, hpMul: 2.6,
    kr: '공허 모노리스', en: 'VOID MONOLITH', tag: 'VOID',
    accent: '#e9e3ff', accent2: '#8f7bff', ember: '#ffffff',
    body: '#12101c', body2: '#030206', rim: 'rgba(200,190,255,0.55)',
    ambient: 'rgba(150,130,255,0.16)', shard: '#d9d0ff',
    shape: 'monolith',
  },
];

export function tierForRound(round) {
  const r = Math.max(1, round | 0);
  for (const t of TIERS) if (r >= t.from && r <= t.to) return t;
  return TIERS[TIERS.length - 1];
}
export function tierIndex(tier) {
  return TIERS.findIndex((t) => t.id === (tier && tier.id));
}

// ───────────────────────────────────────────────────────────── 무기
// 세 계열의 손맛을 끝까지 다르게 유지한다. 수치는 초당 피해량(DPS) 기준으로 맞춘다.
export const WEAPONS = {
  blade: {
    id: 'blade', key: '1', slot: 1, kr: '참격', en: 'EDGE', glyph: '⚔',
    unlockRound: 1, cd: 0.15, mult: 1.0, swingMin: 0.85, swingMax: 1.35, swingAvg: 1.15,
    uptime: 0.74, color: '#bfe9ff', hint: '드래그',
  },
  hammer: {
    id: 'hammer', key: '2', slot: 2, kr: '타격', en: 'SIEGE', glyph: '⚒',
    unlockRound: 4, cd: 0.46, mult: 3.4, uptime: 0.8,
    color: '#ffbb6b', hint: '클릭',
  },
  drill: {
    id: 'drill', key: '3', slot: 3, kr: '관통', en: 'PLASMA', glyph: '⌁',
    unlockRound: 8, cd: 0.09, mult: 0.40, heatMax: 2.2, heatRate: 0.95,
    uptime: 0.93, color: '#ff8a5c', hint: '홀드',
  },
};
export const WEAPON_ORDER = ['blade', 'hammer', 'drill'];

export const ORBITAL = {
  id: 'orbital', key: '—', kr: '위성', en: 'ORBITALS', glyph: '◎',
  unlockRound: 12, baseBlades: 2, maxBlades: 9,
  cd: 0.4, mult: 0.5, radius: 1.42, speed: 1.25, uptime: 1.0,
};

// 기본 공격력 → 각 무기의 초당 피해(업타임 포함). UI 툴팁·시뮬·QA 공용.
export function weaponDps(id, power, st) {
  const w = WEAPONS[id];
  if (id === 'orbital') {
    const n = Math.max(0, st.orbitalBlades | 0);
    return (n * power * ORBITAL.mult * st.orbitalMul) / (ORBITAL.cd / st.speed);
  }
  if (!w) return 0;
  let mult = w.mult;
  if (id === 'blade') mult *= st.bladeMul * (w.swingAvg || 1);
  if (id === 'hammer') mult *= st.hammerMul;
  if (id === 'drill') mult *= st.drillMul * 1.6; // 과열 평균
  return (power * mult * w.uptime) / (w.cd / st.speed);
}

// 한 번에 무기 하나만 쓴다. 표시용 DPS는 '가장 센 무기 + 위성'이다.
export function totalDps(power, st) {
  let best = 0;
  for (const id of WEAPON_ORDER) best = Math.max(best, weaponDps(id, power, st));
  if (st.orbitalBlades > 0) best += weaponDps('orbital', power, st);
  return best * st.dmgMul;
}

// ───────────────────────────────────────────────────────────── HP 공식
export function targetMaxHp(round) {
  const r = Math.max(1, round | 0);
  const tier = tierForRound(r);
  if (r <= 50) {
    return Math.round(HP.base * Math.pow(HP.growth, r - 1) * wallStep(r) * tier.hpMul);
  }
  // R51+ 무한 심연: R50 기준에서 매 라운드 크게 성장
  const base50 = HP.base * Math.pow(HP.growth, 49) * TIERS[3].hpMul;
  return Math.round(base50 * (TIERS[4].hpMul / TIERS[3].hpMul) * Math.pow(HP.voidGrowth, r - 50));
}

export function roundLimit(round, timeMul = 1) {
  const r = Math.max(1, round | 0);
  const wall = isWallRound(r) ? BASE.limitWallBonus : 1;
  // 첫 구간은 손에 익히는 시간. R10부터는 보너스가 사라진다.
  const opening = BASE.limitOpening * clamp01((10 - r) / 9);
  return (BASE.limitBase + opening + BASE.limitPerRound * (r - 1)) * wall * timeMul;
}
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// ───────────────────────────────────────────────────────────── 인런 카드
// 아이콘 + 두 글자 + 숫자. 설명문 벽을 만들지 않는다.
export const CARDS = [
  { id: 'power', kr: '공명', en: 'RESONANCE', glyph: '◈', w: 1.5, desc: 'ALL +17%', apply: (s) => { s.powerMul *= 1.17; } },
  { id: 'edge', kr: '예리', en: 'EDGE', glyph: '⚔', w: 1.3, desc: 'EDGE +30%', apply: (s) => { s.bladeMul *= 1.30; } },
  { id: 'weight', kr: '중량', en: 'WEIGHT', glyph: '⚒', w: 1.3, desc: 'SIEGE +30%', apply: (s) => { s.hammerMul *= 1.30; } },
  { id: 'heat', kr: '과열', en: 'OVERHEAT', glyph: '⌁', w: 1.3, desc: 'PLASMA +30%', apply: (s) => { s.drillMul *= 1.30; } },
  { id: 'orbit', kr: '위성', en: 'SATELLITE', glyph: '◎', w: 1.1, desc: 'ORBITAL +1', apply: (s) => { s.orbitalBlades += 1; }, limit: (s) => s.orbitalBlades < ORBITAL.maxBlades },
  { id: 'spin', kr: '자전', en: 'SPIN', glyph: '✳', w: 1.1, desc: 'ORBITAL +35%', apply: (s) => { s.orbitalMul *= 1.35; } },
  { id: 'crit', kr: '급소', en: 'FAULT', glyph: '✶', w: 1.2, desc: 'CRIT +7%', apply: (s) => { s.crit += 0.07; } },
  { id: 'rupture', kr: '파쇄', en: 'RUPTURE', glyph: '✷', w: 1.2, desc: 'CRIT ×+0.45', apply: (s) => { s.critMult += 0.45; } },
  { id: 'speed', kr: '가속', en: 'HASTE', glyph: '»', w: 1.2, desc: 'SPEED +11%', apply: (s) => { s.speed *= 1.11; } },
  { id: 'giant', kr: '거인', en: 'GIANT', glyph: '⬢', w: 1.0, desc: 'ALL +11%', apply: (s) => { s.dmgMul *= 1.11; } },
  { id: 'seal', kr: '각인', en: 'SEAL', glyph: '✜', w: 1.1, desc: 'SEAL ×+0.5 · +3', apply: (s) => { s.sealDmg += 0.5; s.sealFever += 3; } },
  { id: 'fever', kr: '발화', en: 'IGNITE', glyph: '❂', w: 1.0, desc: 'FEVER +25%', apply: (s) => { s.feverGain *= 1.25; s.feverPower *= 1.12; } },
  { id: 'time', kr: '여유', en: 'RESERVE', glyph: '⏣', w: 1.0, desc: 'TIME +7%', apply: (s) => { s.timeMul *= 1.07; } },
  { id: 'echo', kr: '잔향', en: 'AFTERGLOW', glyph: '❖', w: 0.8, desc: 'ECHO +18%', apply: (s) => { s.echoMul *= 1.18; } },
  { id: 'link', kr: '연쇄', en: 'CHAIN', glyph: '⟡', w: 0.9, desc: 'ALL +8% · SEAL +2', apply: (s) => { s.dmgMul *= 1.08; s.sealFever += 2; } },
  { id: 'greed', kr: '탐욕', en: 'GREED', glyph: '✦', w: 0.7, desc: 'RELIC +6%', apply: (s) => { s.relicChance += 0.06; } },
];
export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

export function cardWeight(card, round, stats) {
  if (card.limit && !card.limit(stats)) return 0;
  let w = card.w || 1;
  if (card.id === 'orbit' || card.id === 'spin') w *= round >= ORBITAL.unlockRound ? 1 : 0.35;
  if (card.id === 'weight' && round < WEAPONS.hammer.unlockRound) w *= 0.4;
  if (card.id === 'heat' && round < WEAPONS.drill.unlockRound) w *= 0.4;
  if (card.id === 'time' && round > 44) w *= 1.3;
  return w;
}

export function pickCards(round, stats, rng, count = 3) {
  const pool = CARDS.map((c) => ({ c, w: cardWeight(c, round, stats) })).filter((x) => x.w > 0);
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const total = pool.reduce((a, x) => a + x.w, 0);
    let roll = rng() * total;
    let idx = pool.length - 1;
    for (let j = 0; j < pool.length; j++) {
      roll -= pool[j].w;
      if (roll <= 0) { idx = j; break; }
    }
    out.push(pool[idx].c);
    pool.splice(idx, 1);
  }
  return out;
}

// ───────────────────────────────────────────────────────────── 유물
// 벽을 넘을 때마다 하나. 12종. 3칸 장착(연구소로 4칸).
export const RELICS = [
  { id: 'heart', kr: '균열의 심장', en: 'CRACKED HEART', glyph: '❤', desc: 'CRIT ×+0.7', apply: (s) => { s.critMult += 0.7; } },
  { id: 'hourglass', kr: '잔혹한 모래', en: 'CRUEL HOURGLASS', glyph: '⧖', desc: 'TIME +14%', apply: (s) => { s.timeMul *= 1.14; } },
  { id: 'resonator', kr: '공명 결정', en: 'RESONATOR', glyph: '✜', desc: 'FEVER +45%', apply: (s) => { s.feverGain *= 1.45; } },
  { id: 'smith', kr: '대장장이 손', en: 'SMITH HAND', glyph: '⚒', desc: 'SIEGE +38%', apply: (s) => { s.hammerMul *= 1.38; } },
  { id: 'frost', kr: '서리 칼날', en: 'FROST EDGE', glyph: '⚔', desc: 'EDGE +38%', apply: (s) => { s.bladeMul *= 1.38; } },
  { id: 'coil', kr: '과열 코일', en: 'OVERCOIL', glyph: '⌁', desc: 'PLASMA +38%', apply: (s) => { s.drillMul *= 1.38; } },
  { id: 'eye', kr: '위성의 눈', en: 'ORBIT EYE', glyph: '◎', desc: 'ORBITAL +1 · +22%', apply: (s) => { s.orbitalBlades += 1; s.orbitalMul *= 1.22; } },
  { id: 'raider', kr: '약탈자의 인장', en: 'RAIDER SEAL', glyph: '❖', desc: 'ECHO +26%', apply: (s) => { s.echoMul *= 1.26; } },
  { id: 'shard', kr: '흑요석 파편', en: 'OBSIDIAN SHARD', glyph: '◆', desc: 'ALL +13%', apply: (s) => { s.dmgMul *= 1.13; } },
  { id: 'rune', kr: '재생의 룬', en: 'RUNE', glyph: '⟁', desc: 'START FEVER 40', apply: (s) => { s.startFever += 40; } },
  { id: 'compass', kr: '심연의 나침반', en: 'VOID COMPASS', glyph: '✧', desc: 'VOID +1', apply: (s) => { s.voidKey += 1; } },
  { id: 'last', kr: '최후의 망치', en: 'LAST HAMMER', glyph: '⬢', desc: 'WALL +25%', apply: (s) => { s.wallDmg *= 1.25; } },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

// ───────────────────────────────────────────────────────────── 키네틱 배선
// 벽 보스가 떨어뜨리는 칩셋을 노드 사이에 꽂는다. 연결된 두 무기가 서로를 강화한다.
export const GRID_NODES = [
  { id: 'blade', x: 50, y: 12, kr: '참격' },
  { id: 'hammer', x: 88, y: 38, kr: '타격' },
  { id: 'drill', x: 72, y: 86, kr: '관통' },
  { id: 'orbital', x: 28, y: 86, kr: '위성' },
  { id: 'core', x: 11, y: 38, kr: '심장' },
];
export const GRID_NODE_BY_ID = Object.fromEntries(GRID_NODES.map((n) => [n.id, n]));

export const LINKS = [
  {
    id: 'blade-hammer', a: 'blade', b: 'hammer', kr: '충격 참격',
    desc: '타격마다 참격 파동', boost: 0.22,
  },
  {
    id: 'hammer-drill', a: 'hammer', b: 'drill', kr: '과열 방전',
    desc: '타격마다 관통 방전', boost: 0.22,
  },
  {
    id: 'blade-drill', a: 'blade', b: 'drill', kr: '절단 열선',
    desc: '참격 10회마다 용해', boost: 0.22,
  },
  {
    id: 'blade-orbital', a: 'blade', b: 'orbital', kr: '위성 검기',
    desc: '참격마다 위성 사출', boost: 0.2,
  },
  {
    id: 'hammer-orbital', a: 'hammer', b: 'orbital', kr: '궤도 포격',
    desc: '타격마다 위성 폭격', boost: 0.2,
  },
  {
    id: 'drill-orbital', a: 'drill', b: 'orbital', kr: '용해 위성',
    desc: '관통 중 위성 가속', boost: 0.2,
  },
];
export const LINK_BY_ID = Object.fromEntries(LINKS.map((l) => [l.id, l]));

// 배선이 걸린 무기의 위력 배율 (겹칠수록 더 세다)
export function gridBoost(stats) {
  const b = { blade: 1, hammer: 1, drill: 1, orbital: 1 };
  for (const id of stats.links || []) {
    const l = LINK_BY_ID[id];
    if (!l) continue;
    b[l.a] *= 1 + l.boost;
    b[l.b] *= 1 + l.boost;
  }
  return b;
}

// ───────────────────────────────────────────────────────────── 시련 계약
// 출격 전에 고르는 위험. 보상(잔향)을 크게 올린다. 20라운드 이후 해금.
export const CONTRACTS = [
  { id: 'hurry', kr: '시간 압박', en: 'HURRY', glyph: '⧗', limitMul: 0.75, reward: 2.2, desc: 'TIME −25%' },
  { id: 'regen', kr: '재생 장갑', en: 'REGEN', glyph: '⟳', hpMul: 1.0, regen: 0.012, reward: 2.0, relicMul: 2.0, desc: 'HP 재생 · 유물 2×' },
  { id: 'sealed', kr: '봉인', en: 'SEALED', glyph: '⛓', disable: true, dmgMul: 1.7, reward: 1.9, desc: '무기 1 봉인 · ALL +70%' },
  { id: 'blind', kr: '무표식', en: 'BLIND', glyph: '◌', noSeals: true, dmgMul: 1.45, reward: 1.8, desc: '약점 없음 · ALL +45%' },
  { id: 'titan', kr: '거신', en: 'TITAN', glyph: '⬣', hpMul: 1.6, reward: 2.3, desc: 'HP +60%' },
  { id: 'frenzy', kr: '광란', en: 'FRENZY', glyph: '❂', feverDmg: 1.5, hpMul: 1.15, reward: 1.7, desc: '피버 2배 · HP +15%' },
  { id: 'hollow', kr: '공허 침식', en: 'HOLLOW', glyph: '✧', startRound: 6, reward: 1.8, desc: 'R+6 시작' },
  { id: 'gambit', kr: '도박', en: 'GAMBIT', glyph: '✶', limitMul: 0.62, reward: 2.8, desc: 'TIME −38% · 보상 ↑' },
];
export const CONTRACT_BY_ID = Object.fromEntries(CONTRACTS.map((c) => [c.id, c]));
export const CONTRACTS_UNLOCK_ROUND = 20;

// ───────────────────────────────────────────────────────────── 연구소(별자리)
// 환생으로 얻는 잔향(ECHO)으로 영구 강화. 런이 끝나도 남는다.
export const LAB = [
  { id: 'power', kr: '공명', en: 'RESONANCE', glyph: '◈', max: 12, cost: 3, growth: 1.5, effect: (l) => `ALL +${l * 9}%`, apply: (s, l) => { s.powerMul *= 1 + 0.09 * l; } },
  { id: 'edge', kr: '예리', en: 'EDGE', glyph: '⚔', max: 10, cost: 2.6, growth: 1.52, effect: (l) => `EDGE +${l * 16}%`, apply: (s, l) => { s.bladeMul *= 1 + 0.16 * l; } },
  { id: 'weight', kr: '중량', en: 'WEIGHT', glyph: '⚒', max: 10, cost: 2.6, growth: 1.52, effect: (l) => `SIEGE +${l * 16}%`, apply: (s, l) => { s.hammerMul *= 1 + 0.16 * l; } },
  { id: 'heat', kr: '열선', en: 'HEAT', glyph: '⌁', max: 10, cost: 2.6, growth: 1.52, effect: (l) => `PLASMA +${l * 16}%`, apply: (s, l) => { s.drillMul *= 1 + 0.16 * l; } },
  { id: 'orbit', kr: '궤도', en: 'ORBIT', glyph: '◎', max: 5, cost: 6, growth: 1.7, effect: (l) => `ORBITAL +${l}`, apply: (s, l) => { s.orbitalBlades += l; } },
  { id: 'crit', kr: '정밀', en: 'PRECISION', glyph: '✶', max: 8, cost: 4, growth: 1.55, effect: (l) => `CRIT +${(l * 3.5).toFixed(1)}%`, apply: (s, l) => { s.crit += 0.035 * l; } },
  { id: 'fury', kr: '격노', en: 'FURY', glyph: '✷', max: 8, cost: 4.5, growth: 1.55, effect: (l) => `CRIT ×+${(l * 0.22).toFixed(2)}`, apply: (s, l) => { s.critMult += 0.22 * l; } },
  { id: 'haste', kr: '가속', en: 'HASTE', glyph: '»', max: 10, cost: 4, growth: 1.55, effect: (l) => `SPEED +${l * 4.5}%`, apply: (s, l) => { s.speed *= 1 + 0.045 * l; } },
  { id: 'time', kr: '여유', en: 'RESERVE', glyph: '⏣', max: 8, cost: 5, growth: 1.6, effect: (l) => `TIME +${l * 5}%`, apply: (s, l) => { s.timeMul *= 1 + 0.05 * l; } },
  { id: 'fever', kr: '발화', en: 'IGNITE', glyph: '❂', max: 8, cost: 5, growth: 1.58, effect: (l) => `FEVER +${l * 12}%`, apply: (s, l) => { s.feverGain *= 1 + 0.12 * l; } },
  { id: 'echo', kr: '잔향', en: 'ECHO', glyph: '❖', max: 10, cost: 6, growth: 1.62, effect: (l) => `ECHO +${l * 12}%`, apply: (s, l) => { s.echoMul *= 1 + 0.12 * l; } },
  { id: 'head', kr: '선봉', en: 'HEADSTART', glyph: '⇥', max: 8, cost: 10, growth: 1.8, effect: (l) => `R${1 + l} 시작`, apply: (s, l) => { s.startRound += l; } },
  { id: 'slots', kr: '성물함', en: 'RELIQUARY', glyph: '▣', max: 2, cost: 30, growth: 2.4, effect: (l) => `유물칸 +${l}`, apply: () => {} },
  { id: 'abyss', kr: '심연', en: 'ABYSS', glyph: '✧', max: 4, cost: 28, growth: 1.9, effect: (l) => `VOID +${l * 12}%`, apply: (s, l) => { s.voidMul *= 1 + 0.12 * l; } },
  { id: 'mark', kr: '잔향 각인', en: 'ECHO MARK', glyph: '❖', max: 60, cost: 24, growth: 1.26, effect: (l) => `ALL +${l * 6}%`, apply: (s, l) => { s.dmgMul *= 1 + 0.06 * l; } },
];
export const LAB_BY_ID = Object.fromEntries(LAB.map((n) => [n.id, n]));

export function labCost(node, level) {
  return Math.round(node.cost * BASE.labCostScale * Math.pow(node.growth, level) * 10) / 10;
}
export function labTotalCost(node) {
  let s = 0;
  for (let l = 0; l < node.max; l++) s += labCost(node, l);
  return Math.round(s * 10) / 10;
}
export function labMaxTotal() {
  return Math.round(LAB.reduce((a, n) => a + labTotalCost(n), 0) * 10) / 10;
}

// 잔향 획득: 라운드가 깊을수록 급격히 늘어난다. 계약이 보상을 곱한다.
export function echoGain(round, contractMul = 1) {
  const r = Math.max(1, round | 0);
  return Math.max(1, Math.floor(Math.pow(r, BASE.echoRoundPow) * 1.05 * contractMul));
}

export function relicSlots(save) {
  return 3 + Math.min(2, (save.lab && save.lab.slots) || 0);
}
export function relicChanceFor(round) {
  if (round < 10) return 0;
  return 0.16 + Math.min(0.18, (round - 10) * 0.005);
}

// ───────────────────────────────────────────────────────────── 세이브
export function createSave() {
  return {
    v: 2,
    echoes: 0,
    best: { round: 0, total: 0, run: 0 },
    runs: 0,
    wins: 0,
    lab: {},
    links: [],
    chips: [],
    relics: [],
    equipped: [],
    contracts: [],      // 다음 런에 켤 시련
    seenTiers: {},
    seenContracts: {},
    muted: false,
    reduced: false,
    tutorial: true,
    since: 0,
    voidBest: 0,
  };
}

const isNum = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function normalizeSave(raw) {
  const s = createSave();
  if (!raw || typeof raw !== 'object') return s;
  if (isNum(raw.echoes)) s.echoes = raw.echoes;
  if (raw.best && typeof raw.best === 'object') {
    if (isNum(+raw.best.round)) s.best.round = Math.floor(+raw.best.round);
    if (isNum(+raw.best.total)) s.best.total = Math.floor(+raw.best.total);
    if (isNum(+raw.best.run)) s.best.run = Math.floor(+raw.best.run);
  }
  if (isNum(raw.runs)) s.runs = Math.floor(raw.runs);
  if (isNum(raw.wins)) s.wins = Math.floor(raw.wins);
  if (raw.lab && typeof raw.lab === 'object') {
    for (const n of LAB) {
      const lv = raw.lab[n.id];
      if (isNum(+lv)) s.lab[n.id] = Math.min(n.max, Math.floor(+lv));
    }
  }
  if (Array.isArray(raw.links)) s.links = raw.links.filter((id) => LINK_BY_ID[id]).slice(0, 6);
  if (Array.isArray(raw.chips)) s.chips = raw.chips.filter((id) => LINK_BY_ID[id]).slice(0, 30);
  if (Array.isArray(raw.relics)) s.relics = [...new Set(raw.relics.filter((id) => RELIC_BY_ID[id]))];
  if (Array.isArray(raw.equipped)) s.equipped = raw.equipped.filter((id) => s.relics.includes(id));
  s.equipped = s.equipped.slice(0, relicSlots(s));
  if (Array.isArray(raw.contracts)) s.contracts = [...new Set(raw.contracts.filter((id) => CONTRACT_BY_ID[id]))].slice(0, 3);
  if (raw.seenTiers && typeof raw.seenTiers === 'object') s.seenTiers = { ...raw.seenTiers };
  if (raw.seenContracts && typeof raw.seenContracts === 'object') s.seenContracts = { ...raw.seenContracts };
  s.muted = !!raw.muted;
  s.reduced = !!raw.reduced;
  s.tutorial = raw.tutorial !== false;
  if (isNum(raw.since)) s.since = raw.since;
  if (isNum(raw.voidBest)) s.voidBest = Math.floor(raw.voidBest);
  return s;
}

export function serializableSave(s) {
  return JSON.stringify({
    v: 2,
    echoes: Math.round(s.echoes * 10) / 10,
    best: s.best, runs: s.runs, wins: s.wins, lab: s.lab,
    links: s.links, chips: s.chips, relics: s.relics, equipped: s.equipped,
    contracts: s.contracts, seenTiers: s.seenTiers, seenContracts: s.seenContracts,
    muted: s.muted, reduced: s.reduced, tutorial: s.tutorial, since: s.since, voidBest: s.voidBest,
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
  if (v >= 1e12) return (v / 1e12).toFixed(2).replace(/\.00$/, '') + 'T';
  if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
export function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
