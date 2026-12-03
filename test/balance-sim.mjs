// MONOLITH BREAKER — v8 헤드리스 밸런스 시뮬레이터 (브라우저 없이 Node.js 단독 실행)
//
// 검증 항목 (Section 3.6 & 5.8):
//  1. 1판 종료 직후 최소 1개 노드 즉시 구매 가능 (도파민 루프)
//  2. 탐욕(Greedy) 자동 플레이 기반 섹터 도달 시간 · 구매 노드 수 · 3중 재화 소비
//  3. 첫 환생 도달 시점 (목표 10~15분) & 2회차 가속 돌파 비율 (이전 구간 1~2분 내 돌파)
//  4. 독립 곱연산 6버킷 유효 DPS 브레이크다운 및 NaN/Infinity 0건 검증
//
//   node test/balance-sim.mjs

import { MonolithBreaker } from '../src/game.js?v=20261203v10';
import {
  BALANCE, STARS, starUnlocked,
  TRIALS, trialCanChallenge, PRESTIGE_TRAITS, prestigeTraitUnlocked,
  RUNE_SKILLS, relicSlots, relicSlotExpandCost,
  mulberry32, runTimeMax, fmt,
} from '../src/config.js?v=20261203v10';

const rng = mulberry32(20261203);
const g = new MonolithBreaker({ rng, storage: null });
const DT = 1 / 30;

let totalNodesBought = 0;
let totalCoreNodesBought = 0;

function greedyBuyAll() {
  let boughtNow = 0;
  for (let guard = 0; guard < 80; guard++) {
    // 우선 1) 에너지 코어 규칙변경 노드 탐욕 구매
    let picked = null;
    let bestCost = Infinity;
    for (const n of STARS) {
      if (n.currency !== 'cores') continue;
      const p = g.starBuyPreview(n.id, 'x1');
      if (p.canBuy && p.cost < bestCost) { bestCost = p.cost; picked = n; }
    }
    if (picked && g.buyStar(picked.id, 'x1')) {
      boughtNow++; totalNodesBought++; totalCoreNodesBought++;
      continue;
    }
    // 우선 2) 가공 자금 기본 수치 노드 탐욕 구매 (가장 저렴한 해금 노드)
    picked = null; bestCost = Infinity;
    for (const n of STARS) {
      if (n.currency === 'cores') continue;
      const p = g.starBuyPreview(n.id, 'x1');
      if (p.canBuy && p.cost < bestCost) { bestCost = p.cost; picked = n; }
    }
    if (!picked || !g.buyStar(picked.id, 'x1')) break;
    boughtNow++; totalNodesBought++;
  }
  return boughtNow;
}

function spendMeta() {
  // 환생 특성 트리 우선 투자 (전역 배수 → 섹터 도약 → 코어 배율)
  for (let pass = 0; pass < 6; pass++) {
    let any = false;
    for (const tr of PRESTIGE_TRAITS) {
      while (prestigeTraitUnlocked(tr, g.save.prestigeTraits) && g.canBuyPrestigeTrait(tr.id)) {
        g.buyPrestigeTrait(tr.id);
        any = true;
      }
    }
    if (!any) break;
  }
  // 코어 규칙변경 노드 먼저 투자한 뒤 남는 코어로 유물 드래프트
  if (g.save.cores >= g.relicNextCost() * 1.4) {
    const d = g.startRelicDraft();
    if (d.ok) g.pickRelicDraft(d.choices[0].id);
  }
  if (g.save.cores >= relicSlotExpandCost(g.save) * 1.3) {
    g.expandRelicSlot();
  }
}

function playSession(trialId = null) {
  if (trialId) {
    if (!g.startTrial(trialId).ok) return null;
  } else {
    g.startRun();
  }
  g.bannerHold = 0;
  let t = 0;
  while (t < 65 && g.mode !== 'results') {
    if (g.mode === 'run') {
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

let clockSec = 0;
let stall = 0;
let cycleBest = 0;
let boughtAfterRun1 = 0;
let firstRebirthInfo = null;
let secondCycleReclearSec = null;
let secondCycleStartSec = null;
let firstRebirthPeak = 0;
const milestones = {};
const trialLog = [];
let nanIssues = 0;

for (let run = 1; run <= 240; run++) {
  greedyBuyAll();
  spendMeta();

  // 승급 시련 순차 도전
  for (const tr of TRIALS) {
    if (trialCanChallenge(tr, g.save)) {
      const trRes = playSession(tr.id);
      clockSec += (trRes ? trRes.time : 10) + 3.0;
      if (g.save.trialsCleared.includes(tr.id)) {
        trialLog.push(`${tr.id}@run${run}(${(clockSec / 60).toFixed(1)}m)`);
      }
      spendMeta();
    }
  }

  const res = playSession();
  clockSec += (res ? res.time : 8) + 3.0; // 결산·업그레이드 조작 시간 3초 포함
  const bought = greedyBuyAll();
  if (run === 1) boughtAfterRun1 = bought;
  spendMeta();

  // NaN / Infinity 전염 검증
  if (!Number.isFinite(g.gold) || !Number.isFinite(g.save.cores) || !Number.isFinite(g.save.prestige) || !Number.isFinite(g.effectiveDps().dps)) {
    nanIssues++;
  }

  const r = res ? res.round : g.round;
  for (const m of [5, 10, 15, 20, 30, 40, 50]) {
    if (!milestones[m] && (g.save.best.round || 0) >= m) {
      milestones[m] = { run, min: +(clockSec / 60).toFixed(2) };
    }
  }

  // 2회차 가속 돌파 측정
  if (secondCycleStartSec !== null && secondCycleReclearSec === null && r >= firstRebirthPeak) {
    secondCycleReclearSec = +(clockSec - secondCycleStartSec).toFixed(1);
  }

  if (r > cycleBest) { cycleBest = r; stall = 0; } else stall++;

  // 환생 판단: 첫 환생은 최소 섹터 12+ 또는 정체 4판 후 수행, 이후 정체 4판마다 환생
  const wantFirstRebirth = g.save.rebirths === 0 && g.canRebirth() && (stall >= 4 || cycleBest >= 14);
  const wantNextRebirth = g.save.rebirths > 0 && g.canRebirth() && stall >= 5;
  if (wantFirstRebirth || wantNextRebirth) {
    if (!firstRebirthInfo) {
      firstRebirthPeak = g.cyclePeak();
      firstRebirthInfo = { run, min: +(clockSec / 60).toFixed(2), peak: firstRebirthPeak, rp: g.rebirthPrestigeBonus() };
      secondCycleStartSec = clockSec;
    }
    g.rebirth();
    spendMeta();
    greedyBuyAll();
    cycleBest = 0;
    stall = 0;
  }

  if ((g.save.best.round || 0) >= 50 && g.save.trialsCleared.length === 4) break;
}

const dps = g.effectiveDps();
console.log('');
console.log('═══ MONOLITH BREAKER · v8 헤드리스 밸런스 시뮬레이션 ═══');
console.log(`1판 직후 구매 노드   : ${boughtAfterRun1}개 (${boughtAfterRun1 >= 1 ? 'PASS' : 'FAIL'})`);
console.log(`최고 도달 섹터       : ${g.save.best.round} · 환생 ${g.save.rebirths}회 · 승급 시련 ${g.save.trialsCleared.length}/4`);
console.log(`총 구매 노드         : ${totalNodesBought}회 (에너지 코어 규칙변경 ${totalCoreNodesBought}회)`);
console.log(`첫 환생 도달         : ${firstRebirthInfo ? `${firstRebirthInfo.min}분 (${firstRebirthInfo.run}판, 섹터 ${firstRebirthInfo.peak}, +${firstRebirthInfo.rp} RP)` : '미도달'}`);
console.log(`2회차 이전벽 재돌파  : ${secondCycleReclearSec !== null ? `${(secondCycleReclearSec / 60).toFixed(2)}분 (${secondCycleReclearSec}초)` : '측정 대기'}`);
console.log(`시련 클리어 기록     : ${trialLog.join(', ') || '없음'}`);
console.log(`유효 DPS 브레이크다운: ${fmt(dps.dps)}/s (D_base=${fmt(dps.dBase)} × M_prec=${dps.mPrecision.toFixed(2)} × M_crit=${dps.mCrit.toFixed(2)} × M_stack=${dps.mStack.toFixed(2)} × ${dps.nHit}/${dps.tCd.toFixed(2)}s)`);
console.log(`최대 오버킬 연쇄     : ${g.save.best.overkill}연쇄 · 제한시간 ${runTimeMax(g.stats).toFixed(1)}초 · NaN 오류 ${nanIssues}건`);
console.log(`보유 유물            : ${g.ownedRelicIds().length}종 · 장착 ${g.save.equipped.length}/${relicSlots(g.save)}칸`);
for (const [m, info] of Object.entries(milestones)) {
  console.log(`  섹터 ${String(m).padStart(2)} 도달 : ${info.min.toFixed(2)}분 (${info.run}판)`);
}
