// MONOLITH BREAKER — 플레이타임 시뮬레이터 (v2 · 12~40초 런)
//
//   node test/balance-sim.mjs [--verbose] [--seed=1]
//
// 실제 게임 코드(src/game.js)를 그대로 돌린다. 사람 대신 '능숙한 손'이 플레이한다:
//   · 몸통을 가로지르는 일섬을 쿨마다 긋는다 (10%는 빗나간 획)
//   · 골드가 모이면 별자리에서 피해 효율이 가장 좋은 별을 바로 켠다
//   · 판이 끝나기 직전에 환생해 코어와 영구 배율을 챙긴다
//   · 코어가 모이면 유물을 뽑고, 칩셋은 바로 꽂는다
//
// 목표: 50라운드 첫 돌파 ~3시간 · 심연(60라운드) 완전 정복 ~4시간

import { pathToFileURL } from 'node:url';
import { MonolithBreaker } from '../src/game.js';
import {
  BASE, STARS, STAR_BY_ID, starCost, RELICS, RELIC_BY_ID, LINK_BY_ID,
  CONTRACTS, CONTRACT_BY_ID, WEAPON_ORDER, ORBITAL, WEAPONS,
  weaponDps, totalDps, runTimeMax, targetMaxHp, bossValue, tierForRound,
  coreGain, relicSlots, rebirthCores, CONTRACTS_UNLOCK_ROUND,
} from '../src/config.js?v=20261203v3g';

const ARGS = typeof process !== 'undefined' ? process.argv : [];
const VERBOSE = ARGS.includes('--verbose');
const SEED = Number((ARGS.find((a) => a.startsWith('--seed=')) || '').split('=')[1] || 20261203);

export function makeRng(seed) {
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
const OVERHEAD_RUN = 2.6;   // 결산 → 다시 도전 클릭
const OVERHEAD_START = 6;   // 첫 실행 · 타이틀 읽기

function starScore(game, node) {
  const st = game.stats;
  const before = totalDps(BASE.power * st.powerMul, st);
  const clone = { ...st, links: [...st.links] };
  const lv = game.starLevel(node.id) + 1;
  node.apply(clone, lv);
  let after = totalDps(BASE.power * clone.powerMul, clone);
  if (node.id === 'time') after = before * 1.12;
  if (node.id === 'greed') after = before * 1.1;
  if (node.id === 'core') after = before * 1.06;
  if (node.id === 'head') after = before * 1.18;
  if (node.id === 'fever') after = before * 1.03;
  const gain = after / Math.max(1, before) - 1;
  const cost = starCost(node, game.starLevel(node.id));
  return gain / Math.max(1, cost);
}

function buyStars(game) {
  let bought = 0;
  for (let guard = 0; guard < 60; guard++) {
    let best = null, bestV = 0;
    for (const node of STARS) {
      const lv = game.starLevel(node.id);
      if (lv >= node.max) continue;
      const cost = starCost(node, lv);
      if (game.gold < cost) continue;
      const v = starScore(game, node);
      if (v > bestV) { bestV = v; best = node; }
    }
    if (!best) break;
    if (!game.buyStar(best.id)) break;
    bought++;
  }
  return bought;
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

function playRun(game, rng) {
  game.startRun();
  let t = 0;
  let swing = 0;
  let slam = 0;
  let lastSwitch = -1;
  let buyTimer = 0;
  let reached50 = null;
  let reached60 = null;
  game.switchWeapon(chooseWeapon(game));
  const roundTimes = [];
  let roundStart = 0;
  let wasBreak = false;

  while (t < 90) {
    if (game.mode === 'run') {
      wasBreak = false;
      const want = chooseWeapon(game);
      if (want !== game.weapon && t - lastSwitch > 0.2) { game.switchWeapon(want); lastSwitch = t; }
      if (game.weapon === 'blade') {
        swing -= DT;
        if (swing <= 0) {
          swing = 0.3;
          const s = game.shape;
          const a = rng() * Math.PI;
          const R = s.rx * 2.2;
          const off = rng() < 0.1 ? (rng() - 0.5) * s.ry * 1.4 : 0;
          game.slash(game.cx - Math.cos(a) * R, game.cy - Math.sin(a) * R + off, game.cx + Math.cos(a) * R, game.cy + Math.sin(a) * R + off);
        }
      } else if (game.weapon === 'hammer') {
        slam -= DT;
        if (slam <= 0) { slam = WEAPONS.hammer.cd / game.stats.speed; game.strike(game.cx + (rng() - 0.5) * 40, game.cy + (rng() - 0.5) * 40); }
      } else {
        game.setHolding(true);
        game.setPointer(game.cx + (rng() - 0.5) * 30, game.cy + (rng() - 0.5) * 30);
      }
      buyTimer -= DT;
      if (buyTimer <= 0) { buyTimer = 0.25; buyStars(game); }
      if (game.timeLeft < 0.5 && game.canRebirth()) game.rebirth();
    } else if (game.mode === 'break') {
      if (!wasBreak) {
        wasBreak = true;
        roundTimes.push({ round: game.round, kill: +(t - roundStart).toFixed(2) });
        roundStart = t;
      }
    } else if (game.mode === 'results' || game.mode === 'ending') {
      break;
    }
    game.update(DT);
    t += DT;
    if (!reached50 && game.round >= 50) reached50 = t;
    if (!reached60 && game.round >= 60) reached60 = t;
    game.drainEvents();
    if (game.mode === 'results') break;
  }
  game.setHolding(false);
  const res = game.lastResult || game.finalizeRun();
  return { runtime: res ? res.time : t, res, roundTimes, reached50, reached60 };
}

function equipRelics(game) {
  const order = ['heart', 'frost', 'smith', 'coil', 'eye', 'shard', 'raider', 'resonator', 'hourglass', 'rune', 'compass', 'last'];
  for (const id of order) {
    if (!game.save.relics.includes(id)) continue;
    if (game.save.equipped.includes(id)) continue;
    if (game.save.equipped.length >= relicSlots(game.save)) break;
    game.toggleRelic(id);
  }
}

function socketAll(game) {
  for (const id of [...game.save.chips]) if (!game.save.links.includes(id)) game.socketLink(id);
}

export function simulate(opts = {}) {
  const seed = opts.seed == null ? SEED : opts.seed;
  const verbose = opts.verbose == null ? VERBOSE : opts.verbose;
  const maxMinutes = opts.maxMinutes == null ? 300 : opts.maxMinutes;
  const capRound = opts.capRound == null ? 66 : opts.capRound;
  const rng = makeRng(seed);
  const game = new MonolithBreaker({ rng: makeRng(seed ^ 0x9e37), storage: null });
  let clock = OVERHEAD_START;
  let run = 0;
  let first50 = null;
  let first60 = null;
  const log = [];

  while (clock < 60 * maxMinutes && run < 6000) {
    run++;
    const r = playRun(game, rng);
    clock += r.runtime + OVERHEAD_RUN;
    let draws = 0;
    while (game.save.cores >= BASE.relicDraw && game.save.relics.length < RELICS.length && draws < 8) {
      if (!game.drawRelic().ok) break;
      draws++;
      clock += 0.6;
    }
    equipRelics(game);
    socketAll(game);
    const row = {
      run, round: r.res ? r.res.round : game.round, runtime: r.runtime,
      cores: game.save.cores, rebirths: game.save.rebirths, relics: game.save.relics.length,
      links: game.save.links.length, clock, roundTimes: r.roundTimes,
    };
    log.push(row);
    if (!first50 && row.round >= 50) first50 = { ...row, clock: clock - r.runtime };
    if (!first60 && row.round >= 60) first60 = { ...row, clock: clock - r.runtime };
    if (verbose) {
      console.log(`run ${String(run).padStart(3)} | R${String(row.round).padStart(2)} | ${(clock / 60).toFixed(1).padStart(6)}분 | 런 ${r.runtime.toFixed(1)}초 | 코어 ${row.cores} | 환생 ${row.rebirths} | 유물 ${row.relics}/${RELICS.length} | 배선 ${row.links}/6`);
    }
    if (row.round >= capRound) break;
  }
  return { game, log, run, clock, first50, first60 };
}

function report(res) {
  const g = res.game;
  const avg = res.log.reduce((a, b) => a + (b.runtime || 0), 0) / Math.max(1, res.run);
  console.log('');
  console.log('═══ MONOLITH BREAKER · 밸런스 시뮬레이션 ═══');
  console.log(`총 런 수        : ${res.run}회 (평균 ${avg.toFixed(1)}초)`);
  console.log(`R50 첫 돌파     : ${res.first50 ? `${(res.first50.clock / 60).toFixed(1)}분 (${Math.floor(res.first50.clock / 3600)}시간 ${Math.round((res.first50.clock / 60) % 60)}분) · ${res.first50.run}번째 판` : '미달'}`);
  console.log(`R60 첫 돌파     : ${res.first60 ? `${(res.first60.clock / 60).toFixed(1)}분 (${Math.floor(res.first60.clock / 3600)}시간 ${Math.round((res.first60.clock / 60) % 60)}분) · ${res.first60.run}번째 판` : '미달'}`);
  console.log(`최종            : R${g.round} · 환생 ${g.save.rebirths}회 · 유물 ${g.save.relics.length}/${RELICS.length} · 배선 ${g.save.links.length}/6 · 코어 ${g.save.cores}`);
  console.log(`한 판 제한시간  : ${runTimeMax(g.stats, g.save).toFixed(1)}초 (최대 40초)`);
  console.log('');
  console.log('구간 타임라인');
  for (const m of [5, 10, 15, 20, 30, 40, 50, 60]) {
    const hit = res.log.find((h) => h.round >= m);
    if (hit) console.log(`  ${String(m).padStart(2)}라운드 : ${(hit.clock / 60).toFixed(1)}분 (${hit.run}판)`);
  }
  console.log('');
  const deep = [...res.log].reverse().find((h) => h.round >= 40) || res.log[res.log.length - 1];
  if (deep && deep.roundTimes.length) {
    console.log(`깊은 판(${deep.run}판 · R${deep.round})의 라운드별 처치 시간`);
    console.log('  ' + deep.roundTimes.map((r) => `R${r.round}:${r.kill}s`).join(' · '));
    console.log('');
  }
  console.log('런별(마지막 30판)');
  for (const h of res.log.slice(-30)) {
    console.log(`  ${String(h.run).padStart(3)}판 | R${String(h.round).padStart(2)} | ${(h.clock / 60).toFixed(1).padStart(6)}분 | 런 ${(h.runtime).toFixed(1).padStart(5)}초 | 코어 ${String(h.cores).padStart(5)} | 환생 ${String(h.rebirths).padStart(3)}`);
  }
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  report(simulate());
}
