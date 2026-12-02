// 쓱싹 분류대 v16 — CHAOS & SYNERGY 2시간 볼륨/밸런스 시뮬레이터
//
//   node test/balance-sim.mjs                # 1회(시드 고정) 전체 진행 시뮬레이션
//   node test/balance-sim.mjs --seeds 3      # 3개 시드 평균
//   node test/balance-sim.mjs --verbose      # 런마다 한 줄씩
//   node test/balance-sim.mjs --target 120   # 목표 누적 플레이 시간(분)
//
// 실제 src/game.js 시뮬레이션을 Node에서 그대로 돌린다(렌더러/오디오만 스텁).
// 사람 플레이어를 모델링한다:
//   · 초당 스치기 3~6회(구간별 3.6 → 4.4 → 5.2), 손놀림마다 오분류 5% 내외
//   · 한 런 = 제한 시간 + 웨이브 보너스 + 모래시계 연장, 정산/정비 약 10초
//   · 정산 때 마력이 쌓이면 '빌드 순서'대로 노드를 사고, 가장 높은 스테이지로 다시 뛴다
// 결과: 10/30/60/90/120분 시점의 런 수·누적 시간·장비·스테이지·노드 수.

import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const VER = process.env.SF_VER || '20261202v17c';
const modUrl = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${VER}`;

const CFG = await import(modUrl('src/config.js'));
const { Game } = await import(modUrl('src/game.js'));
const {
  NODES, NODE_BY_ID, RUN, STAGES, STAGE_BY_ID, SWIPE, computeEffects, gearFor,
  RELICS, RELIC_BY_ID, relicEffects, HYBRID, PINBALL, GATE, nodeCost
} = CFG;

// ──────────────────────────────────────────────────────────── 렌더러/오디오 스텁
const renderer = {
  addPop() {}, addRing() {}, addText() {}, addBolt() {}, addConfetti() {},
  banner() {}, fountain() {}, flash() {}, shake() {}, layout() {}, setSize() {},
  clearFX() {}, draw() {}, setHint() {}
};
const audio = new Proxy({}, { get: () => () => {} });

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────── 빌드 순서(플레이어 정책)
// 위에서부터 사고 싶어 하는 순서. 앞 노드가 안 열렸으면 뒤 노드는 못 산다(전제 조건).
// brief의 페이싱 표(0~10 / 10~30 / 30~60 / 60~95 / 95~120분)를 그대로 순서로 옮겼다.
const BUILD_ORDER = [
  // 0~10분 — 도입: 핀셋(1→3알) · 공급 · 가치 · 범퍼 3개 · 첫 게이트 · 모래시계 · 보석 공방
  'gear_tweezers', 'sup_rate1', 'val1', 'pinball_b', 'gate1', 'gim_hourglass1', 'sup_time1', 'stage2', 'gear_grip',
  // 10~30분 — 초중반: 범퍼 강화 · 자석 주걱 · 대량 공급 · 유물 4칸 · 충격파 · 분열/자석/황금 콩
  'pinball_power', 'shock1', 'gim_gold1', 'gim_magnet1', 'gear_spatula', 'sup_rate2', 'relic_slot1',
  'echo1', 'jackpot1', 'gim_bomb1',
  // 30~60분 — 중반: 손놀림 리듬 · 소용돌이 집게(자동 선별) · ×3 게이트 · 연금술 선반 · 정령 · 가치 II
  'gear_rhythm', 'gear_tongs', 'spirit1', 'sup_burst1', 'gim_hourglass2', 'stage3', 'gate2', 'val2',
  'gim_split1', 'echo2', 'spirit2', 'gim_gold2',
  // 60~95분 — 중후반: 피버 · 보텍스 스위퍼 · 수정 성운 · 범퍼 6개 · 유물 4장 제안 · 공급 폭포 준비
  'gear_precision', 'gear_tempo', 'spark1', 'spark2', 'fever1', 'gear_sweeper', 'stage4', 'pinball_c',
  'gim_magnet2', 'shock2', 'spirit3', 'sup_chute1', 'beacon1', 'gim_bomb2', 'jackpot2', 'relic_draw',
  // 95~120분 — 클라이맥스: 프리즘 · 은하수 · ×5 게이트 · 유물 5칸 · 무한 벨트 · 기믹 코어 · 타짜의 손
  'gear_prism', 'gear_sonic', 'stage5', 'fever2', 'sup_rate3', 'pinball_power2', 'gate3', 'val3',
  'sup_chute2', 'sup_time2', 'sup_time3', 'gim_split2', 'spirit4', 'beacon2', 'gim_stone1', 'gim_stone2',
  'sup_belt', 'gim_core', 'relic_slot2', 'taja', 'val4', 'gim_resonance'
];

// v16 — 정산에서 유물 3장 중 하나를 고른다. 경제에 크게 기여하는 순서.
const RELIC_PRIORITY = [
  'master', 'crit_spark', 'pinball_king', 'gatekeeper', 'flood', 'lucky_gate', 'combo_bank',
  'left_bias', 'perfect_rhythm', 'gold_split', 'tempo', 'chain_relic', 'fever_core', 'quiet_table',
  'stone_alchemy', 'hoard'
];

// 빌드 순서가 전제 조건을 지키는지(앞에서 먼저 산다) 검사
function checkBuildOrder() {
  const seen = new Set(['core_seed']);
  const missing = [];
  for (const id of BUILD_ORDER) {
    const n = NODE_BY_ID[id];
    if (!n) { missing.push('없는 노드:' + id); continue; }
    for (const r of n.req || []) if (!seen.has(r)) missing.push(id + '←' + r);
    seen.add(id);
  }
  const all = NODES.filter((n) => n.id !== 'core_seed').map((n) => n.id);
  const notListed = all.filter((id) => BUILD_ORDER.indexOf(id) < 0);
  return { missing, notListed, count: BUILD_ORDER.length };
}

function pickRelic(game) {
  const offer = game.relicOffer || [];
  const owned = new Set(game.state.relics || []);
  const pool = offer.filter((id) => !owned.has(id));
  for (const id of RELIC_PRIORITY) if (pool.indexOf(id) >= 0) return id;
  return pool[0] || null;
}

// ───────────────────────────────────────────────────────────────── 사람 플레이어
class Player {
  constructor(game, rng, opts = {}) {
    this.g = game;
    this.rng = rng;
    this.baseRate = opts.baseRate || 4.2;   // 초당 스치기
    this.missRate = opts.missRate == null ? 0.05 : opts.missRate;
    this.swipeTimer = 0;
    this.swipes = 0;
    this.wasted = 0;
    this.aimX = 640;
    this.aimY = 320;
    this.pointerSpeed = opts.pointerSpeed || 360; // 430 미만 → 엔진 자동 스치기와 겹치지 않는다
  }

  // 구간별 스치기 속도 — 초반엔 손이 느리고 후반엔 자동 선별에 익숙해진다
  rateForMinute(minute) {
    if (minute < 10) return this.baseRate * 0.84;
    if (minute < 40) return this.baseRate;
    if (minute < 80) return this.baseRate * 1.1;
    return this.baseRate * 1.22;
  }

  // 테이블 위에서 지금 노릴 콩알을 고른다(커서에서 가까운 순)
  pickTarget() {
    const c = this.g.cursor;
    let best = null, bestD = Infinity;
    let fallback = null, fallbackD = Infinity;
    for (const g of this.g.grains) {
      if (!g.alive || (g.cool || 0) > 0) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d < fallbackD) { fallbackD = d; fallback = g; }
      // 그릇이 좌·우 벽에 있으므로 방향 제한은 없다 — 가까운 알을 노린다
      const hop = this.g.hoppers[Math.min(g.color, this.g.hoppers.length - 1)];
      if (hop && d < bestD) { bestD = d; best = g; }
    }
    return best || fallback;
  }

  // 커서를 콩알 쪽으로 천천히 움직인다(회오리 흡입이 실제로 닿도록)
  driftCursor(dt) {
    const p = this.g.pointer;
    const tgt = this.pickTarget();
    if (tgt && this.rng() < 0.04) { this.aimX = tgt.x; this.aimY = tgt.y; }
    const dx = this.aimX - p.x, dy = this.aimY - p.y;
    const d = Math.hypot(dx, dy);
    const step = this.pointerSpeed * dt;
    if (d > 1) {
      const k = Math.min(1, step / d);
      this.g.setPointer(p.x + dx * k, p.y + dy * k);
    }
  }

  swipe() {
    const g = this.g;
    const grain = this.pickTarget();
    if (!grain) { this.wasted++; return; }
    const own = g.hoppers[Math.min(grain.color, g.hoppers.length - 1)];
    if (!own) { this.wasted++; return; }
    let hop = own;
    if (!g.autoSelect() && g.hoppers.length > 1 && this.rng() < this.missRate) {
      // 5% 오분류 — 다른 그릇 방향으로 긋는다
      const others = g.hoppers.filter((h) => h !== own);
      hop = others[Math.floor(this.rng() * others.length)] || own;
    }
    const dx = hop.mouthX - grain.x;
    const dy = hop.mouthY - grain.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const speed = 900 + this.rng() * 260;
    g.setPointer(grain.x, grain.y - 6);
    g.swipeAt(grain.x, grain.y, ux * speed, uy * speed, {
      fromX: grain.x - ux * 22, fromY: grain.y - uy * 22
    });
    this.swipes++;
  }
}

// ─────────────────────────────────────────────────────────────────── 1런 플레이
function playRun(game, rng, progress, opts) {
  const player = new Player(game, rng, opts);
  const dt = 1 / 60;
  let frames = 0;
  let swipeAcc = 0;
  const minute = progress.minute;
  const rate = player.rateForMinute(minute);
  game.startRun(game.state.stage);
  if (game.mode !== 'run') return null;
  const startMana = game.state.mana;
  while (game.mode === 'run' && frames < 60 * (RUN.maxRunTime + 5)) {
    // 스치기 타이머
    swipeAcc += dt * rate * (0.85 + rng() * 0.3);
    if (swipeAcc >= 1) { swipeAcc -= 1; swipeTimerDoSwipe(game, player); }
    player.driftCursor(dt);
    game.update(dt);
    frames++;
  }
  const summary = game.lastSummary || (game.mode === 'settle' ? game.finishRun() : null);
  return {
    seconds: frames / 60,
    score: summary ? summary.score : 0,
    mana: summary ? summary.mana : 0,
    collected: summary ? summary.collected : 0,
    misses: summary ? summary.misses : 0,
    waves: summary ? summary.waves : 1,
    rank: summary ? summary.rank : '-',
    gearLvl: summary ? summary.gearLvl : 1,
    gained: summary ? game.state.mana - startMana : 0
  };
}

function swipeTimerDoSwipe(game, player) {
  if (game.mode !== 'run' || game.ended) return;
  player.swipe();
}

// ─────────────────────────────────────────────────────────── 진행 시뮬레이션
function simulate(seed, opts = {}) {
  const rng = mulberry32(seed);
  const game = new Game(renderer, audio, { rng: () => rng(), storage: null });
  game.layout(1280, 720);
  game.state.owned = ['core_seed'];
  game.fx = computeEffects(game.state.owned);
  game.gear = gearFor(1);

  const SETTLE = opts.settleSeconds == null ? 10 : opts.settleSeconds;
  const targetMin = opts.targetMinutes || 120;
  const hardStopMin = opts.hardStopMinutes || targetMin + 20;

  let clock = 0;          // 누적 플레이 시간(초) — 런 + 정산
  let runIndex = 0;
  const runs = [];
  const buys = [];        // {at, id, cost}
  const checkpoints = {}; // 분 → 스냅샷
  const order = BUILD_ORDER.filter((id) => NODE_BY_ID[id]);
  // SPARK 등 순서 목록에 없는 노드도 뒤에 붙인다(전부 사도록)
  for (const n of NODES) if (n.id !== 'core_seed' && order.indexOf(n.id) < 0) order.push(n.id);

  let nextBuyIdx = 0;
  const MARK_MIN = [0, 5, 10, 20, 30, 45, 60, 75, 90, 105, 120, 150];
  for (const m of MARK_MIN) checkpoints[m] = null;

  const snapshot = () => ({
    minute: clock / 60,
    runs: runIndex,
    owned: game.state.owned.length,
    gear: game.fx.gearLevel,
    stage: game.stage().idx,
    mana: game.state.mana,
    totalScore: game.state.totalScore
  });
  checkpoints[0] = snapshot();

  while (clock / 60 < hardStopMin && game.state.owned.length < NODES.length) {
    // ── 다음 런: 지금 열린 가장 높은 스테이지
    let stageId = game.state.stage;
    for (const s of STAGES) if (s.idx <= game.fx.stageMax) stageId = s.id;
    game.state.stage = stageId;

    const r = playRun(game, rng, { minute: clock / 60 }, opts);
    if (!r || r.seconds <= 0) { console.error('run failed'); break; }
    runIndex++;
    clock += r.seconds + SETTLE;
    const s = game.lastSummary || {};
    runs.push({
      i: runIndex, at: clock - SETTLE, dur: r.seconds, score: s.score, mana: s.mana,
      collected: s.collected, misses: s.misses || 0, waves: s.waves, rank: s.rank,
      gear: s.gearLvl, stage: s.stageIdx, minute: clock / 60,
      perGrain: s.collected ? s.score / s.collected : 0, combo: s.maxCombo, crits: s.crits,
      gold: s.gold, jackpots: s.jackpots, jackpotMult: s.jackpotMult, gimmicks: s.gimmickSum,
      bossKills: s.bossKills, swipes: s.swipes, accuracy: s.accuracy, fever: s.feverCount,
      relics: (s.relics || []).length
    });
    if (opts.verbose) {
      console.log(`#${String(runIndex).padStart(3)} ${(clock / 60).toFixed(1).padStart(5)}분 ` +
        `${String(Math.round(r.seconds)).padStart(3)}s st${s.stageIdx} Lv${s.gearLvl} ` +
        `score ${String(s.score).padStart(9)} mana ${String(s.mana).padStart(8)} ` +
        `g ${String(s.collected).padStart(5)} (${(s.collected / r.seconds).toFixed(0)}/s) ` +
        `per ${(s.collected ? s.score / s.collected : 0).toFixed(0).padStart(6)} ` +
        `combo ${String(s.maxCombo).padStart(4)} jp ${String(s.jackpots).padStart(3)}×${s.jackpotMult} ` +
        `gim ${String(s.gimmickSum).padStart(4)} acc ${String(s.accuracy).padStart(3)}% n${game.state.owned.length} r${(s.relics || []).length}`);
    }

    // ── 정산: 증강 선택 → 노드 구매
    const relic = pickRelic(game);
    if (relic) game.chooseRelic(relic);
    // 룰렛은 절반만 도전한다(플레이어 성향) — 기대값이 1을 넘어도 리스크를 싫어할 수 있다.
    if (game.rouletteAvailable() && rng() < 0.5) game.spinRoulette();

    let guard = 0;
    while (guard++ < 200) {
      // 지금 살 수 있는 것 중 빌드 순서상 가장 앞선 것
      let bought = false;
      for (let k = 0; k < order.length; k++) {
        const id = order[k];
        if (game.state.owned.indexOf(id) >= 0) continue;
        const node = NODE_BY_ID[id];
        if (!node) continue;
        const res = game.purchase(id);
        if (res.ok) {
          buys.push({ at: clock, minute: clock / 60, id, cost: node.cost, run: runIndex });
          bought = true;
          break;
        }
      }
      if (!bought) break;
    }

    // ── 체크포인트
    for (const m of MARK_MIN) {
      if (checkpoints[m] == null && clock / 60 >= m) checkpoints[m] = snapshot();
    }
  }

  return { game, runs, buys, checkpoints, clock, runIndex, seed, order };
}

// ─────────────────────────────────────────────────────────── 파워 사다리 측정
// 빌드 순서 앞에서부터 K개를 보유한다고 가정하고, 열린 가장 높은 스테이지에서 1런을 돌려
// '그 시점의 런당 마력'을 잰다. 비용 곡선을 설계하는 기준값이다.
function ladder(opts = {}) {
  const order = BUILD_ORDER.filter((id) => NODE_BY_ID[id]);
  for (const n of NODES) if (n.id !== 'core_seed' && order.indexOf(n.id) < 0) order.push(n.id);
  const ks = opts.ks || [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 69];
  const rows = [];
  for (const k of ks) {
    const rng = mulberry32(4242 + k);
    const game = new Game(renderer, audio, { rng: () => rng(), storage: null });
    game.layout(1280, 720);
    game.state.owned = ['core_seed', ...order.slice(0, k)];
    game.fx = computeEffects(game.state.owned);
    game.gear = gearFor(game.fx.gearLevel);
    let stageId = 'wood';
    for (const s of STAGES) if (s.idx <= game.fx.stageMax) stageId = s.id;
    game.state.stage = stageId;
    const r = playRun(game, rng, { minute: (k / 69) * 120 }, opts);
    const s = game.lastSummary || {};
    rows.push({
      k, stage: s.stageIdx, gear: s.gearLvl, mana: s.mana, score: s.score,
      collected: s.collected, rate: s.collected / r.seconds, per: s.collected ? s.score / s.collected : 0,
      sec: r.seconds, waves: s.waves, combo: s.maxCombo, jp: s.jackpots, gim: s.gimmickSum,
      supplied: s.supplied || 0, launched: s.launched || 0, dropped: s.dropped || 0
    });
  }
  console.log('\n[파워 사다리] 보유노드  스테이지 장비  런초  알/초   알당점수   점수        마력     콤보  잭팟 기믹');
  for (const r of rows) {
    console.log(`${String(r.k).padStart(6)}개   st${r.stage}   Lv${r.gear}  ${r.sec.toFixed(0).padStart(3)}s ` +
      `${r.rate.toFixed(1).padStart(6)} ${r.per.toFixed(0).padStart(8)} ${String(r.score).padStart(10)} ${String(r.mana).padStart(9)} ` +
      `${String(r.combo).padStart(5)} ${String(r.jp).padStart(4)} ${String(r.gim).padStart(4)} 공급 ${String(r.supplied).padStart(5)} 발사 ${String(r.launched).padStart(5)}`);
  }
  // 스테이지별 평균 점수(등급 par 설계용)
  const byStage = {};
  for (const r of rows) { (byStage[r.stage] = byStage[r.stage] || []).push(r.score); }
  console.log('\n[스테이지별 평균 점수(사다리)]');
  for (const k of Object.keys(byStage).sort()) {
    const a = byStage[k];
    console.log(`  stage${k}: 평균 ${Math.round(a.reduce((x, y) => x + y, 0) / a.length).toLocaleString()} (${a.length}개)`);
  }
  // 성장 배수 확인
  const first = rows[0], last = rows[rows.length - 1];
  console.log(`\n수입 성장: ${first.mana} → ${last.mana} (×${(last.mana / Math.max(1, first.mana)).toFixed(1)}) · ` +
    `물량 ×${(last.rate / Math.max(0.01, first.rate)).toFixed(1)} · 알당 ×${(last.per / Math.max(0.01, first.per)).toFixed(1)}`);
  return rows;
}

// ───────────────────────────────────────────────────────── 비용 자동 캘리브레이션
// 1) 파워 레벨 k(0~54)마다 그 상태로 1런을 돌려 '런당 수입 I(k)'를 잰다(비용과 무관한 순수 측정).
// 2) 목표 타임라인(분 → 보유 노드 수)에서 노드별 목표 간격을 정한다.
// 3) 그 간격 동안 그 레벨로 벌 수입만큼이 곧 다음 노드의 값이다: cost(k+1) = n_k × I(k).
// 이렇게 하면 '노드 하나 = n_k런'이 정확히 성립한다.
const TARGET_NODES_AT = [[0.6, 3], [3, 4], [6, 6], [10, 9], [20, 15], [30, 21], [60, 38], [95, 55], [120, 69]];

function targetMinuteOf(i) {
  const pts = TARGET_NODES_AT;
  if (i <= 0) return 0;
  if (i >= pts[pts.length - 1][1]) return pts[pts.length - 1][0];
  for (let k = 1; k < pts.length; k++) {
    const [m0, n0] = pts[k - 1], [m1, n1] = pts[k];
    if (i <= n1) return m0 + (m1 - m0) * (i - n0) / Math.max(1, n1 - n0);
  }
  return pts[pts.length - 1][0];
}

function measureIncome(opts = {}) {
  const order = BUILD_ORDER.filter((id) => NODE_BY_ID[id]);
  for (const n of NODES) if (n.id !== 'core_seed' && order.indexOf(n.id) < 0) order.push(n.id);
  const out = [];
  for (let k = 0; k < order.length; k++) {
    const samples = [];
    for (let rep = 0; rep < (opts.reps || 2); rep++) {
      const rng = mulberry32(777 + k * 13 + rep * 101);
      const game = new Game(renderer, audio, { rng: () => rng(), storage: null });
      game.layout(1280, 720);
      game.state.owned = ['core_seed', ...order.slice(0, k)];
      game.fx = computeEffects(game.state.owned);
      game.gear = gearFor(game.fx.gearLevel);
      let stageId = 'wood';
      for (const s of STAGES) if (s.idx <= game.fx.stageMax) stageId = s.id;
      game.state.stage = stageId;
      const r = playRun(game, rng, { minute: (k / 69) * 120 }, opts);
      const sm = game.lastSummary || {};
      samples.push({ mana: sm.mana || 0, sec: r.seconds, stage: sm.stageIdx, gear: sm.gearLvl, rate: (sm.collected || 0) / r.seconds, per: sm.collected ? sm.score / sm.collected : 0 });
    }
    const avg = (f) => samples.reduce((s, x) => s + x[f], 0) / samples.length;
    out.push({ k, mana: avg('mana'), sec: avg('sec'), stage: Math.round(avg('stage')), gear: Math.round(avg('gear')), rate: avg('rate'), per: avg('per') });
  }
  return out;
}

function planCosts(income, opts = {}) {
  const order = BUILD_ORDER.filter((id) => NODE_BY_ID[id]);
  for (const n of NODES) if (n.id !== 'core_seed' && order.indexOf(n.id) < 0) order.push(n.id);
  const settle = opts.settleSeconds == null ? 10 : opts.settleSeconds;
  const rows = [];
  for (let k = 0; k < order.length; k++) {
    const I = income[k];
    const gapMin = targetMinuteOf(k + 1) - targetMinuteOf(k);
    const runMin = (I.sec + settle) / 60;
    let n = Math.max(1, Math.round(gapMin / Math.max(0.3, runMin) * (opts.paceMul || 1)));
    const cost = niceCost(I.mana * n);
    rows.push({ k, id: order[k], name: NODE_BY_ID[order[k]].name, gapMin, runMin, n, income: I.mana, cost, gear: I.gear, stage: I.stage });
  }
  // 비용은 반드시 단조 증가 — 그래야 플레이어가 빌드 순서대로 산다(건너뛰기 방지).
  for (let i = 1; i < rows.length; i++) {
    const min = niceCost(rows[i - 1].cost * 1.03);
    if (rows[i].cost < min) rows[i].cost = min;
  }
  return rows;
}

function printPlan(rows) {
  console.log('\n#  노드                 수입/런   런분  간격분  런수   비용');
  for (const r of rows) {
    console.log(`${String(r.k + 1).padStart(2)}. ${r.id.padEnd(18)} ${String(Math.round(r.income)).padStart(8)} ${r.runMin.toFixed(2).padStart(6)} ${r.gapMin.toFixed(1).padStart(6)} ${String(r.n).padStart(4)} ${String(r.cost).padStart(10)}`);
  }
  const total = rows.reduce((s, r) => s + r.cost, 0);
  const totalRuns = rows.reduce((s, r) => s + r.n, 0);
  console.log(`총비용 ${total.toLocaleString()} · 총 런 ${totalRuns}`);
  return { total, totalRuns };
}

function calibrate(seed, opts = {}) {
  const income = measureIncome(opts);
  const rows = planCosts(income, opts);
  printPlan(rows);
  for (const r of rows) NODE_BY_ID[r.id].cost = r.cost;
  if (opts.write) {
    const file = join(REPO, 'src/config.js');
    copyFileSync(file, join(REPO, 'src/config.js.bak'));
    const lines = readFileSync(file, 'utf8').split('\n');
    let hit = 0;
    for (const r of rows) {
      const i = lines.findIndex((ln) => ln.includes(`id: '${r.id}'`) && /cost: \d+/.test(ln));
      if (i < 0) { console.error('  ! 못 찾음', r.id); continue; }
      lines[i] = lines[i].replace(/cost: \d+/, `cost: ${r.cost}`);
      hit++;
    }
    writeFileSync(file, lines.join('\n'), 'utf8');
    console.log(`\nconfig.js에 비용 ${hit}개를 기록했습니다 (백업 src/config.js.bak)`);
  }
  return rows;
}

function niceCost(v) {
  const x = Math.max(10, v);
  const mag = Math.pow(10, Math.floor(Math.log10(x)) - 1);
  return Math.round(x / mag) * mag;
}


// ───────────────────────────────────────────────────────────── 노드 체감 분석
// 각 노드를 '그 노드가 열리는 시점의 상태'에서 켜고/끄고 1런씩 돌려 수입 변화를 잰다.
// 2% 미만이면 화면에서 체감하기 어려운 노드로 본다.
function nodeImpact(opts = {}) {
  const order = BUILD_ORDER.filter((id) => NODE_BY_ID[id]);
  for (const n of NODES) if (n.id !== 'core_seed' && order.indexOf(n.id) < 0) order.push(n.id);
  const rows = [];
  const withReqs = (id, acc) => {
    const n = NODE_BY_ID[id];
    if (!n || acc.indexOf(id) >= 0) return acc;
    for (const r of n.req || []) withReqs(r, acc);
    acc.push(id);
    return acc;
  };
  const only = (opts.only || '').split(',').filter(Boolean);
  for (let k = 0; k < order.length; k++) {
    const id = order[k];
    if (only.length && only.indexOf(id) < 0) continue;
    // 그 노드가 실제로 켜지려면 전제가 함께 있어야 한다
    const base = order.slice(0, k).filter((x) => x !== id);
    for (const r of (NODE_BY_ID[id].req || [])) withReqs(r, base);
    const run = (owned, rep) => {
      const rng = mulberry32((opts.seedOff || 0) + 9091 + k * 7 + rep * 313);
      const game = new Game(renderer, audio, { rng: () => rng(), storage: null });
      game.layout(1280, 720);
      game.state.owned = ['core_seed', ...owned];
      game.fx = computeEffects(game.state.owned);
      game.gear = gearFor(game.fx.gearLevel);
      let stageId = 'wood';
      for (const s of STAGES) if (s.idx <= game.fx.stageMax) stageId = s.id;
      game.state.stage = stageId;
      const r = playRun(game, rng, { minute: (k / 69) * 120 }, opts);
      const sm = game.lastSummary || {};
      return { mana: sm.mana || 0, sec: r.seconds, score: sm.score || 0 };
    };
    const reps = opts.reps || 3;
    let w = 0, t = 0;
    for (let rep = 0; rep < reps; rep++) { w += run(base, rep).mana; t += run([...base, id], rep).mana; }
    const without = { mana: w / reps }, withIt = { mana: t / reps };
    const gain = (withIt.mana - without.mana) / Math.max(1, without.mana);
    rows.push({ k: k + 1, id, name: NODE_BY_ID[id].name, cost: NODE_BY_ID[id].cost, without: without.mana, with: withIt.mana, gain });
  }
  rows.sort((a, b) => a.gain - b.gain);
  console.log('\n[노드 체감 — 수입 증가율 낮은 순]');
  for (const r of rows) {
    console.log(`${String(r.k).padStart(2)}. ${r.name.padEnd(14)} +${(r.gain * 100).toFixed(1)}%  (${Math.round(r.without).toLocaleString()} → ${Math.round(r.with).toLocaleString()})`);
  }
  const weak = rows.filter((r) => r.gain < 0.02);
  console.log(`\n2% 미만 노드 ${weak.length}개: ${weak.map((r) => r.name).join(', ') || '없음'}`);
  return rows;
}

// ─────────────────────────────────────── v17 첫 런 점검 — 3개를 살 수 있는가
function firstRunCheck(opts = {}) {
  const rng = mulberry32(20261202);
  const game = new Game(renderer, audio, { rng: () => rng(), storage: null });
  game.layout(1280, 720);
  const r = playRun(game, rng, { minute: 0 }, opts);
  const sm = game.lastSummary || {};
  const mana = game.state.mana;
  const can = NODES
    .filter((n) => n.id !== 'core_seed' && (n.req || []).every((x) => game.state.owned.indexOf(x) >= 0))
    .map((n) => ({ id: n.id, name: n.name, cost: nodeCost(n) }))
    .sort((a, b) => a.cost - b.cost);
  let left = mana;
  const bought = [];
  for (const n of can) {
    if (n.cost <= left) { left -= n.cost; bought.push(n); }
  }
  return { score: sm.score || 0, mana, seconds: r.seconds, bought, next: can.find((n) => bought.indexOf(n) < 0), left };
}

// ──────────────────────────────────────────────────────────────────── 리포트
function report(res, opts = {}) {
  const { checkpoints, runs, buys } = res;
  console.log('\n══════════ 쓱싹 분류대 v17 — PURE TABLE 2시간 볼륨 시뮬레이션 ══════════');
  console.log(`총 런 ${runs.length} · 누적 ${(res.clock / 60).toFixed(1)}분 · 노드 ${res.game.state.owned.length}/${NODES.length}`);
  const avgDur = runs.reduce((s, r) => s + r.dur, 0) / Math.max(1, runs.length);
  console.log(`평균 런 길이 ${avgDur.toFixed(1)}초 (첫 20런 ${(runs.slice(0, 20).reduce((s, r) => s + r.dur, 0) / Math.max(1, Math.min(20, runs.length))).toFixed(1)}초)`);
  console.log('\n시간   런수  누적분  장비  스테이지  노드   보유마력');
  for (const m of [10, 30, 60, 90, 120]) {
    const c = checkpoints[m];
    if (!c) { console.log(`${String(m).padStart(4)}분  —`); continue; }
    console.log(`${String(m).padStart(4)}분 ${String(c.runs).padStart(5)} ${c.minute.toFixed(0).padStart(7)} ` +
      `Lv${c.gear}   stage${c.stage}    ${String(c.owned).padStart(2)}/${NODES.length}  ${String(c.mana).padStart(9)}`);
  }
  if (opts.showBuys) {
    console.log('\n[구매 타임라인]');
    console.log(buys.map((b) => `${b.minute.toFixed(0)}분 ${NODE_BY_ID[b.id].name}(${b.cost})`).join('\n'));
  }
  // 스테이지별 평균 점수 · 등급 비율
  const byStage = {};
  for (const r of runs) { (byStage[r.stage] = byStage[r.stage] || []).push(r.score); }
  console.log('\n[스테이지별 런 점수]');
  for (const k of Object.keys(byStage).sort()) {
    const a = byStage[k].slice().sort((x, y) => x - y);
    const avg = a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`  stage${k}: ${a.length}런 평균 ${Math.round(avg).toLocaleString()} · 중간값 ${Math.round(a[Math.floor(a.length / 2)]).toLocaleString()} · 최고 ${Math.round(a[a.length - 1]).toLocaleString()} · 최저 ${Math.round(a[0]).toLocaleString()}`);
  }
  // 구간별 런 수 / 노드 해금
  console.log('\n[구간별 페이싱]');
  const marks = [0, 10, 30, 60, 90, 120];
  for (let i = 1; i < marks.length; i++) {
    const a = checkpoints[marks[i - 1]], b = checkpoints[marks[i]];
    if (!a || !b) continue;
    console.log(`${String(marks[i - 1]).padStart(3)}~${String(marks[i]).padStart(3)}분: 런 ${String(b.runs - a.runs).padStart(3)}회 · ` +
      `노드 +${b.owned - a.owned} (${a.owned}→${b.owned}) · 장비 Lv${a.gear}→Lv${b.gear} · 스테이지 ${a.stage}→${b.stage}`);
  }
  // 큰 벽 — 노드별 '다음 노드까지 걸린 런 수'
  console.log('\n[노드 해금 간격 — 4런 이상 걸린 곳 = 벽]');
  const walls = [];
  for (let i = 1; i < buys.length; i++) {
    const gap = buys[i].run - buys[i - 1].run;
    if (gap >= 3) walls.push({ id: buys[i].id, name: NODE_BY_ID[buys[i].id].name, gap, minute: buys[i].minute, cost: buys[i].cost });
  }
  if (walls.length === 0) console.log('  없음 (모든 노드 3런 이내)');
  else for (const w of walls) console.log(`  ${w.minute.toFixed(1)}분 ${w.name}(${w.cost}) — ${w.gap}런 소요`);
  // 남은 노드(2시간 안에 못 산 것)
  const left = NODES.filter((n) => res.game.state.owned.indexOf(n.id) < 0 && n.id !== 'core_seed');
  console.log('\n[2시간 시점 미해금]', left.length ? left.map((n) => `${n.name}(${n.cost})`).join(', ') : '없음 — ' + NODES.length + '/' + NODES.length + ' 완성');
  const rl = res.game.state.relics || [];
  console.log('[유물] ' + rl.length + '/' + res.game.relicSlots() + ' — ' + (rl.map((id) => (RELIC_BY_ID[id] || {}).name).join(', ') || '없음'));

  // v17 — 첫 판에서 바로 강화가 되는가
  const f = firstRunCheck(opts);
  console.log('\n[첫 런 — 25초 뒤 바로 강화]');
  console.log(`  점수 ${f.score.toLocaleString()} · ${f.seconds.toFixed(0)}초 · 마력 ${f.mana}`);
  console.log(`  산 노드 ${f.bought.length}개: ${f.bought.map((b) => b.name + '(' + b.cost + ')').join(', ') || '없음'}`);
  if (f.next) console.log(`  다음 노드 ${f.next.name}(${f.next.cost}) — 남은 마력 ${f.left}`);
  return { walls, left, first: f };
}

// ─────────────────────────────────────────────────────────────────────── CLI
const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d;
};
const seeds = Number(arg('seeds', 1)) || 1;
const verbose = !!arg('verbose', false);
const target = Number(arg('target', 120)) || 120;
const settle = arg('settle', null);
const rateArg = Number(arg('rate', 0)) || 0;

{
  const chk = checkBuildOrder();
  if (chk.missing.length || chk.notListed.length || chk.count !== NODES.length - 1) {
    console.error('BUILD_ORDER 문제:', chk.missing, '누락:', chk.notListed, '개수:', chk.count);
    process.exit(2);
  }
}

if (arg('ladder', false)) {
  const ks = String(arg('ks', '')).length ? String(arg('ks')).split(',').map(Number) : undefined;
  ladder({ ks });
  process.exit(0);
}

if (arg('nodes', false)) {
  nodeImpact({ reps: Number(arg('reps', 3)) || 3, only: String(arg('only', '')), seedOff: Number(arg('seedoff', 0)) || 0 });
  process.exit(0);
}

if (arg('calibrate', false)) {
  calibrate(1000, {
    reps: Number(arg('reps', 2)) || 2,
    write: !!arg('write', false),
    settleSeconds: settle == null ? 10 : Number(settle),
    paceMul: Number(arg('pace', 1)) || 1
  });
  process.exit(0);
}

const results = [];
for (let s = 0; s < seeds; s++) {
  const res = simulate(1000 + s * 37, {
    verbose, targetMinutes: target,
    baseRate: rateArg || 4.2,
    settleSeconds: settle == null ? 10 : Number(settle)
  });
  results.push(res);
}
report(results[0], { showBuys: !!arg('buys', false) });
if (seeds > 1) {
  console.log('\n[시드 평균]');
  const tot = results.map((r) => r.clock / 60);
  console.log('  총 시간: ' + tot.map((t) => t.toFixed(1)).join(' / ') + '분');
  const at = (m) => results.map((r) => r.checkpoints[m]).filter(Boolean);
  for (const m of [10, 30, 60, 90, 120]) {
    const cs = at(m);
    if (!cs.length) continue;
    const avg = cs.reduce((s, c) => s + c.owned, 0) / cs.length;
    const runsAvg = cs.reduce((s, c) => s + c.runs, 0) / cs.length;
    console.log(`  ${m}분: 노드 평균 ${avg.toFixed(1)} · 런 평균 ${runsAvg.toFixed(0)}`);
  }
}
