// MONOLITH BREAKER — v7 밸런스 시뮬레이터 (이슈 #3 재튜닝 · 8초 런 · 참격 쿨타임 · 문양 직발동 · 오버킬 상한 · 순차 승급 시련)
//
//   node test/balance-sim.mjs

import { MonolithBreaker } from '../src/game.js?v=20261203v7';
import {
  STARS, starCost, starUnlocked,
  TRIALS, trialCanChallenge, PRESTIGE_TRAITS, prestigeTraitCost, prestigeTraitUnlocked,
  RUNE_SKILLS, runeSkillUnlocked, relicSlots, relicSlotExpandCost,
  mulberry32, runTimeMax,
} from '../src/config.js?v=20261203v7';

const rng = mulberry32(20261203);
const g = new MonolithBreaker({ rng, storage: null });
const DT = 1 / 30;

function buyAllUpgrades() {
  for (let guard = 0; guard < 50; guard++) {
    let best = null, bestCost = Infinity;
    for (const n of STARS) {
      if (!starUnlocked(n, g.stars)) continue;
      const lv = g.starLevel(n.id);
      if (lv >= n.max) continue;
      const c = starCost(n, lv);
      if (g.gold >= c && c < bestCost) { bestCost = c; best = n; }
    }
    if (!best || !g.buyStar(best.id)) break;
  }
}

function spendMeta() {
  for (let i = 0; i < 4; i++) {
    const d = g.startRelicDraft();
    if (!d.ok) break;
    g.pickRelicDraft(d.choices[0].id);
  }
  while (g.save.cores >= relicSlotExpandCost(g.save)) {
    if (!g.expandRelicSlot().ok) break;
  }
  for (const tr of PRESTIGE_TRAITS) {
    while (prestigeTraitUnlocked(tr, g.save.prestigeTraits) && g.canBuyPrestigeTrait(tr.id)) {
      g.buyPrestigeTrait(tr.id);
    }
  }
}

function playLoop(isTrialId = null) {
  if (isTrialId) {
    if (!g.startTrial(isTrialId).ok) return false;
  } else {
    g.startRun();
  }
  let t = 0;
  while (t < 60 && g.mode !== 'results') {
    if (g.mode === 'run') {
      // 문양 스킬 사용 가능하면 즉시 발동
      for (const sk of [...RUNE_SKILLS].reverse()) {
        if (g.canArmSkill(sk.id)) {
          g.castRuneSkill(sk.id, []);
          break;
        }
      }
      if (g.slashCd <= 0) {
        const s = g.shape;
        g.slash(g.cx - s.rx * 2, g.cy, g.cx + s.rx * 2, g.cy);
      }
    }
    g.update(DT);
    g.drainEvents();
    t += DT;
  }
  return g.lastResult;
}

let clock = 0;
let stall = 0;
let cycleBest = 0;
const milestones = {};
const trialLog = [];

for (let run = 1; run <= 260; run++) {
  buyAllUpgrades();
  spendMeta();

  // 승급 시련 도전 가능하면 순차 도전 (P2-11)
  for (const tr of TRIALS) {
    if (trialCanChallenge(tr, g.save)) {
      const trRes = playLoop(tr.id);
      clock += trRes ? trRes.time : 10;
      if (g.save.trialsCleared.includes(tr.id)) {
        trialLog.push(`${tr.id}@run${run}(${(clock / 60).toFixed(1)}m)`);
      }
      spendMeta();
    }
  }

  const res = playLoop();
  clock += (res ? res.time : 8) + 2.5;
  buyAllUpgrades();
  spendMeta();

  const r = res ? res.round : g.round;
  for (const m of [5, 10, 15, 20, 30, 40, 50]) {
    if (!milestones[m] && (g.save.best.round || 0) >= m) milestones[m] = { run, min: +(clock / 60).toFixed(1) };
  }
  if (r > cycleBest) { cycleBest = r; stall = 0; } else stall++;
  if (g.canRebirth() && stall >= 3) {
    g.rebirth();
    spendMeta();
    cycleBest = 0;
    stall = 0;
  }
  if ((g.save.best.round || 0) >= 50 && g.save.trialsCleared.length === 4) break;
}

console.log('');
console.log('═══ MONOLITH BREAKER · v7 밸런스 시뮬레이션 ═══');
console.log(`최고 도달 라운드 : ${g.save.best.round}R · 환생 ${g.save.rebirths}회 · 승급 시련 ${g.save.trialsCleared.length}/4`);
console.log(`시련 클리어 기록 : ${trialLog.join(', ') || '없음'}`);
console.log(`최대 오버킬 연쇄 : ${g.save.best.overkill}연쇄 · 참격 쿨 ${g.effectiveSlashCd().toFixed(2)}초 · 제한시간 ${runTimeMax(g.stats).toFixed(1)}초`);
console.log(`보유 유물        : ${g.ownedRelicIds().length}종 · 장착 ${g.save.equipped.length}/${relicSlots(g.save)}칸`);
for (const [m, info] of Object.entries(milestones)) {
  console.log(`  ${String(m).padStart(2)}R 도달 : ${info.min}분 (${info.run}판)`);
}
