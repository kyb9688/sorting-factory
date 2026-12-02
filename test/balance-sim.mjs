// MONOLITH BREAKER — 플레이타임 시뮬레이터
//
//   node test/balance-sim.mjs [--verbose] [--seed=1]
//
// 실제 게임 코드(src/game.js)를 그대로 돌린다. 사람 대신 '능숙한 손'이 플레이한다:
//   · 가장 센 무기를 쓰고, 약점 인장이 뜨면 그쪽으로 조준한다 (15% 실수)
//   · 카드는 3장 중 DPS 증가가 가장 큰 것을 고른다 (12% 잡음)
//   · 런이 끝나면 잔향으로 연구소를 사고, 배선을 꽂고, 유물을 장착한다
//   · 메인 50R 클리어 후에는 시련을 켜서 심연 65R까지 간다
//
// 목표: R50 첫 클리어 170~190분 · 심연 완전 정복 230~250분

import {
  MonolithBreaker,
} from '../src/game.js';
import {
  LAB, LAB_BY_ID, labCost, LAB_BY_ID as _L, RELICS, RELIC_BY_ID, LINK_BY_ID,
  CONTRACTS, CONTRACT_BY_ID, WEAPON_ORDER, ORBITAL, WEAPONS, relicSlots,
  totalDps, weaponDps, roundLimit, targetMaxHp, tierForRound, echoGain, BASE,
} from '../src/config.js';

const VERBOSE = process.argv.includes('--verbose');
const SEED = Number((process.argv.find((a) => a.startsWith('--seed=')) || '').split('=')[1] || 20261202);

const CARD_UTIL = { time: 1.035, echo: 1.012, greed: 1.01, fever: 1.02, seal: 1.025 };

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DT = 1 / 30;

function scoreCard(game, card) {
  const st = game.stats;
  const before = totalDps(game.power, st);
  const clone = { ...st, links: [...st.links] };
  card.apply(clone);
  const after = totalDps(BASE.power * clone.powerMul, clone);
  let v = after / Math.max(1, before);
  if (CARD_UTIL[card.id]) v *= CARD_UTIL[card.id];
  return v;
}

function pickBestCard(game, rng, noise = 0.0) {
  const opts = game.forge.options;
  let best = 0, bestV = -1;
  opts.forEach((c, i) => {
    let v = scoreCard(game, c);
    v *= 1 + (rng() - 0.5) * noise;
    if (v > bestV) { bestV = v; best = i; }
  });
  return best;
}

function chooseWeapon(game) {
  let best = game.weapon, bestD = -1;
  for (const id of WEAPON_ORDER) {
    if (!game.isUnlocked(id)) continue;
    const d = weaponDps(id, game.power, game.stats);
    if (d > bestD) { bestD = d; best = id; }
  }
  return best;
}

// ─────────────────────────────────────────────── 한 판
function playRun(game, rng) {
  game.startRun();
  let t = 0, frames = 0, lastSwitch = -1, swing = 0, slam = 0;
  const weaponAtStart = game.weapon;
  const roundTimes = [];
  let roundStart = 0;
  let reached65 = null;
  let reached51 = null;
  game.switchWeapon(chooseWeapon(game));
  while (frames < 30 * 60 * 120) {
    frames++;
    if (game.mode === 'run') {
      const seal = game.seals.find((s) => !s.hit && !s.dead);
      const want = chooseWeapon(game);
      if (want !== game.weapon && t - lastSwitch > 0.14) {
        game.switchWeapon(want);
        lastSwitch = t;
      }
      if (game.weapon === 'blade') {
        swing -= DT;
        if (swing <= 0) {
          swing = WEAPONS.blade.cd / game.stats.speed;
          const aimAtSeal = seal && rng() > 0.15;
          let px, py;
          if (aimAtSeal) { const p = game.sealWorld(seal); px = p.x; py = p.y; }
          else { px = game.cx; py = game.cy + (rng() - 0.5) * game.shape.ry * 0.9; }
          const a = rng() * Math.PI;
          const len = game.baseR * 1.5;
          game.slash(px - Math.cos(a) * len, py - Math.sin(a) * len, px + Math.cos(a) * len, py + Math.sin(a) * len);
        }
      } else if (game.weapon === 'hammer') {
        slam -= DT;
        if (slam <= 0) {
          slam = WEAPONS.hammer.cd / game.stats.speed;
          let px = game.cx, py = game.cy;
          if (seal && rng() > 0.15) { const p = game.sealWorld(seal); px = p.x; py = p.y; }
          game.strike(px, py);
        }
      } else {
        game.setHolding(true);
        if (seal && rng() > 0.1) {
          const p = game.sealWorld(seal);
          game.setPointer(p.x, p.y);
        } else {
          game.setPointer(game.cx + (rng() - 0.5) * 24, game.cy + (rng() - 0.5) * 24);
        }
      }
    } else {
      game.setHolding(false);
      if (game.mode === 'forge') {
        roundTimes.push({ round: game.forge.round - 1, kill: +(t - roundStart).toFixed(1), limit: +game.timeMax.toFixed(1) });
        roundStart = t;
        const i = pickBestCard(game, rng);
        game.pickCard(i);
      }
    }
    game.update(DT);
    t += DT;
    if (!reached65 && game.round >= 65) reached65 = t;
    if (!reached51 && game.round >= 51) reached51 = t;
    game.drainEvents();
    if (game.mode === 'ending') continue;
    if (game.mode === 'results') break;
  }
  game.setHolding(false);
  const runtime = game.runtime;
  const round = game.round;
  const res = game.lastResult || game.finalizeRun();
  return { runtime, round, res, weaponAtStart, roundTimes, reached65, reached51 };
}

// ─────────────────────────────────────────────── 연구소 구매
// 무기 하나만 쓰지만, 연구소 구매 가치는 '쓸 수 있는 모든 무기'를 함께 본다.
function dpsOf(game, st = game.stats) {
  const power = BASE.power * st.powerMul;
  const crit = 1 + st.crit * (st.critMult - 1);
  let sum = 0;
  for (const id of WEAPON_ORDER) sum += weaponDps(id, power, st) * 0.45;
  sum += weaponDps('orbital', power, st);
  return sum * crit * st.dmgMul;
}

function labScore(game, node) {
  const before = dpsOf(game);
  const lv = game.labLevel(node.id);
  const n2 = { ...game.stats, links: [...game.stats.links] };
  if (node.apply) node.apply(n2, lv + 1);
  const after = dpsOf(game, n2);
  let gain = after / Math.max(1, before) - 1;
  if (node.id === 'time') gain = 0.05;
  if (node.id === 'echo') gain = 0.035;
  if (node.id === 'head') gain = 0.10;
  if (node.id === 'slots') gain = 0.06;
  if (node.id === 'void') gain = 1.5;
  if (node.id === 'fever') gain = 0.02;
  return gain;
}

function buyLab(game) {
  let bought = 0;
  for (let guard = 0; guard < 400; guard++) {
    let best = null, bestV = 0;
    for (const node of LAB) {
      const lv = game.labLevel(node.id);
      if (lv >= node.max) continue;
      if (node.id === 'void' && !(game.save.best.round >= 50)) continue;
      const cost = labCost(node, lv);
      if (game.save.echoes < cost) continue;
      const v = labScore(game, node) / Math.max(0.5, cost);
      if (v > bestV) { bestV = v; best = node; }
    }
    if (!best) break;
    if (!game.buyLab(best.id)) break;
    bought++;
  }
  return bought;
}

function socketAll(game) {
  for (const id of [...game.save.chips]) {
    if (!game.save.links.includes(id)) game.socketLink(id);
  }
}

function equipRelics(game) {
  // 남는 칸이 있으면 효과가 큰 유물부터
  const order = ['heart', 'smith', 'frost', 'coil', 'eye', 'shard', 'resonator', 'raider', 'hourglass', 'rune', 'compass', 'last'];
  for (const id of order) {
    if (!game.save.relics.includes(id)) continue;
    if (game.save.equipped.includes(id)) continue;
    if (game.save.equipped.length >= relicSlots(game.save)) break;
    game.toggleRelic(id);
  }
}

function setContracts(game, ids) {
  for (const id of [...game.save.contracts]) game.toggleContract(id);
  for (const id of ids) {
    if (game.save.best.round >= 20) game.toggleContract(id);
  }
}

// ─────────────────────────────────────────────── 메인
function simulate() {
  const rng = makeRng(SEED);
  const game = new MonolithBreaker({ rng: makeRng(SEED ^ 0x9e37), storage: null });
  const log = [];
  let clock = 0;           // 누적 플레이 시간(초)
  let run = 0;
  let firstClear = null;
  let master = null;
  let guards = 0;

  while (clock < 60 * 60 * 6 && guards++ < 400) {
    run++;
    const r = playRun(game, rng);
    const rounds = Math.max(1, r.round - 1);
    // 화면/조작 시간: 라운드당 카드 2.2초, 스폰 0.9초, 정산·연구소 12초
    const overhead = rounds * 3.1 + 12;
    clock += r.runtime + overhead;
    const gained = r.res ? r.res.gained : 0;

    log.push({
      run, round: r.round, cleared: r.round - 1, gained,
      runtime: r.runtime, overhead, clock,
      echoes: game.save.echoes, roundTimes: r.roundTimes, reached65: r.reached65, reached51: r.reached51,
    });

    if (!firstClear && r.reached51) firstClear = { ...log[log.length - 1], run, clock: clock - (r.runtime - r.reached51) };
    if (!master && r.reached65) {
      master = { ...log[log.length - 1], run, clock: clock - (r.runtime - r.reached65) - rounds * 0 };
    }
    if (VERBOSE) {
      console.log(`run ${String(run).padStart(2)} | R${String(r.round).padStart(2)} | ${(clock / 60).toFixed(1)}분 | +${gained} ✧ | 보유 ${Math.round(game.save.echoes)} | 유물 ${game.save.relics.length}/12 | 배선 ${game.save.links.length}/6`);
    }
    const bought = buyLab(game);
    socketAll(game);
    equipRelics(game);
    // 시련: 후반에는 위험을 감수해 잔향을 키운다. 미경험 계약을 우선.
    let nextContracts = [];
    if (game.save.best.round >= 51) {
      nextContracts = ['frenzy', 'hurry'];
    }
    setContracts(game, nextContracts);
    if (bought && VERBOSE) console.log(`   └ 연구소 +${bought} · 잔향 ${Math.round(game.save.echoes)}`);

    const allRelics = game.save.relics.length >= RELICS.length;
    const allLinks = game.save.links.length >= 6;
    const allContracts = Object.keys(game.save.seenContracts).length >= CONTRACTS.length;
    const voidDone = (game.save.voidBest || 0) >= 65;
    if (master && allRelics && allLinks && allContracts) break;
    if (master && !(allRelics && allLinks && allContracts)) master = null;
  }
  return { game, log, clock, firstClear, master, runs: run };
}

const res = simulate();
const g = res.game;
const first = res.firstClear;
const master = res.master;

console.log('');
console.log('═══ MONOLITH BREAKER · 밸런스 시뮬레이션 ═══');
console.log(`총 런 수        : ${res.runs}회`);
console.log(`R50 첫 클리어   : ${first ? `${(first.clock / 60).toFixed(1)}분 (${Math.floor(first.clock / 3600)}시간 ${Math.round((first.clock / 60) % 60)}분) · ${first.run}번째 런` : '미달'}`);
console.log(`심연 완전 정복  : ${master ? `${(master.clock / 60).toFixed(1)}분 (${Math.floor(master.clock / 3600)}시간 ${Math.round((master.clock / 60) % 60)}분) · ${master.run}번째 런 · R${master.round}` : '미달'}`);
console.log(`유물 ${g.save.relics.length}/${RELICS.length} · 배선 ${g.save.links.length}/6 · 시련 ${Object.keys(g.save.seenContracts).length}/${CONTRACTS.length} · 심연 R${g.save.voidBest || 0}`);
console.log(`연구소 ${g.labProgress().have}/${g.labProgress().total} · 잔향 ${Math.round(g.save.echoes)}`);
console.log('');
console.log('구간 타임라인');
const marks = [10, 11, 20, 21, 35, 36, 50, 51, 60, 65];
for (const m of marks) {
  const hit = res.log.find((h) => h.round >= m);
  if (hit) console.log(`  R${String(m).padEnd(2)} 도달 : ${(hit.clock / 60).toFixed(1)}분 (${hit.run}런)`);
}
console.log('');
if (process.argv.includes('--rounds')) {
  const last = res.log.find(h=>h.round>50) || res.log[0];
  console.log('라운드별 처치 시간(첫 클리어 런)');
  for (const rt of last.roundTimes) {
    console.log(`  R${String(rt.round).padStart(2)} ${String(rt.kill).padStart(6)}초 / 제한 ${rt.limit}초`);
  }
  console.log('');
}
console.log('런별');
for (const h of res.log) {
  console.log(`  ${String(h.run).padStart(2)}런 | R${String(h.round).padStart(2)} | ${(h.clock / 60).toFixed(1).padStart(6)}분 | 인런 ${(h.runtime / 60).toFixed(1).padStart(5)}분 | +${String(h.gained).padStart(5)} ✧ | 유물 ${h.echoes ? '' : ''}`);
}
