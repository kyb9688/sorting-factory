// MONOLITH CRUSHER — 볼륨(플레이타임) 시뮬레이터
//
//   node test/balance-sim.mjs [--verbose]
//
// 사람 대신 '현실적인 손'으로 게임을 끝까지 돌린다:
//   · 검기 3.2회/초, 해머 1.9회/초, 드릴은 계속 누름, 궤도는 자동
//   · 단련 카드는 그럴듯한 우선순위로 고름 (실수 0.12 확률로 아무거나)
//   · 런이 끝나면 가장 싼 연구소 노드부터 산다
// 목표: 연구소 전부 만렙까지 약 100~120분.

import { Monolith } from '../src/game.js';
import { LAB, LAB_BY_ID, labCost, labMaxTotal } from '../src/config.js';

const VERBOSE = process.argv.includes('--verbose');

const CARD_VALUE = {
  power: 12, giant: 10, momentum: 10, fault: 9, rupture: 8,
  edge: 7, weight: 8, heat: 8, satellite: 8, spin: 7,
  surge: 7, reserve: 7, afterglow: 6, alchemy: 5, hoard: 4,
};

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function newGame(seed, lab) {
  const g = new Monolith({ rng: seeded(seed), storage: null });
  if (lab) for (const [id, lv] of Object.entries(lab)) g.save.lab[id] = lv;
  g.resetStats();
  g.layout(1600, 900);
  return g;
}

// ── 한 판을 실제 코드로 돌린다
function playRun(game, seed) {
  const rng = seeded(seed * 7919 + 13);
  game.startRun();
  let t = 0;
  const dt = 1 / 30;
  let swing = 0;
  let slam = 0;
  const rounds = [];
  let guard = 0;
  while (guard++ < 200000) {
    if (game.mode === 'run') {
      if (game.weapon === 'blade') {
        swing -= dt;
        if (swing <= 0) {
          swing = 1 / 3.2;
          const y = game.cy - 90 + rng() * 180;
          game.slash(game.cx - 280, y, game.cx + 280, y + (rng() - 0.5) * 60);
        }
      } else if (game.weapon === 'hammer') {
        slam -= dt;
        if (slam <= 0) {
          slam = 1 / 1.9;
          game.strike(game.cx + (rng() - 0.5) * 220, game.cy + (rng() - 0.5) * 220);
        }
      } else {
        game.setHolding(true);
        game.setPointer(game.cx + (rng() - 0.5) * 120, game.cy + (rng() - 0.5) * 120);
      }
    } else {
      game.setHolding(false);
    }
    game.update(dt);
    t += dt;
    game.drainEvents();
    if (game.mode === 'forge') {
      rounds.push(Number(t.toFixed(1)));
      let bi = 0;
      let best = -1;
      game.forge.options.forEach((c, i) => {
        const v = CARD_VALUE[c.id] || 1;
        const jitter = rng() < 0.12 ? rng() * 14 : 0;
        if (v + jitter > best) { best = v + jitter; bi = i; }
      });
      if (!game.pickCard(bi)) game.skipForge();
      if (game.isUnlocked('drill')) game.switchWeapon('drill');
      else if (game.isUnlocked('hammer')) game.switchWeapon('hammer');
    }
    if (game.mode === 'ending') continue;
    if (game.mode === 'results') break;
  }
  return { rounds, time: t, round: game.round, score: game.score, stardust: game.stardustGain() };
}

function buyCheapest(game) {
  let bought = 0;
  let guard = 0;
  while (guard++ < 200) {
    let best = null;
    let bestCost = Infinity;
    for (const node of LAB) {
      const lv = game.labLevel(node.id);
      if (lv >= node.max) continue;
      const cost = labCost(node, lv);
      if (cost < bestCost) { bestCost = cost; best = node; }
    }
    if (!best || game.save.stardust < bestCost) break;
    if (!game.buyLab(best.id)) break;
    bought++;
  }
  return bought;
}

// ── 전체 진행
function simulate(maxMinutes = 240) {
  const game = newGame(20261202, {});
  let minutes = 0;
  let runs = 0;
  let seed = 1;
  const history = [];
  while (minutes < maxMinutes) {
    const r = playRun(game, seed++);
    runs += 1;
    // 한 판 뒤 메뉴/단련/연구소 조작 시간 10초
    minutes += (r.time + 10) / 60;
    game.finalizeRun();
    const bought = buyCheapest(game);
    history.push({
      run: runs, round: r.round, score: Math.round(r.score),
      stardust: r.stardust, bought, minutes: +minutes.toFixed(1),
      lab: game.labProgress().have,
    });
    if (VERBOSE) {
      console.log(`run ${String(runs).padStart(2)} | R${String(r.round).padStart(2)} | ${minutes.toFixed(1)}분 | 별가루 +${r.stardust} | 노드 +${bought} | ${game.labProgress().have}/${game.labProgress().total}`);
    }
    const prog = game.labProgress();
    if (prog.have >= prog.total) break;
    if (runs > 200) break;
  }
  return { game, runs, minutes, history };
}

const res = simulate(400);
const prog = res.game.labProgress();
console.log('');
console.log(`총 플레이 볼륨   : ${res.minutes.toFixed(1)}분 (${Math.floor(res.minutes / 60)}시간 ${Math.round(res.minutes % 60)}분)`);
console.log(`런 수            : ${res.runs}회 (평균 ${(res.minutes / res.runs).toFixed(1)}분/런)`);
console.log(`연구소           : ${prog.have}/${prog.total} 노드`);
console.log(`연구소 총 비용   : ${labMaxTotal()} ✦`);
console.log(`마지막 런        : R${res.history[res.history.length - 1].round}`);
console.log('');
const milestones = [5, 10, 15, 20, 25];
for (const m of milestones) {
  const hit = res.history.find((h) => h.round >= m);
  if (hit) console.log(`  R${m} 도달        : ${hit.minutes}분 (${hit.run}번째 런)`);
}
console.log('');
const first = res.history[0];
console.log(`첫 런           : R${first.round}, ${(first.minutes * 60).toFixed(0)}초, 별가루 +${first.stardust}`);
const half = res.history[Math.floor(res.history.length / 2)];
console.log(`중반 런         : R${half.round}, 별가루 +${half.stardust}`);
