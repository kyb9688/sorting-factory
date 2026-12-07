// MONOLITH BREAKER — v8.3 헤드리스 밸런스 시뮬레이터 (2단계 1:1 재화 분리 + 24 방사형 회로 + 12 유물 + 7 환생)
//
// 검증 기준:
//  1. 1라운드 첫 판 종료 직후 최소 1개 노드 즉시 구매 가능
//  2. 초·중반 일반 구간 2~3판 이내 다음 섹터 돌파
//  3. 5/10 섹터 격벽에서 직전 핵심 노드 해금 시 쾌적 돌파
//  4. 첫 프로토콜 초기화 도달 시점 약 10~15분 (현실적 플레이어 휴지/조작 시간 포함)
//
//   node test/balance-sim.mjs

import { MonolithBreaker } from '../src/game.js?v=20261207v28';
import {
  BALANCE, STARS,
  TRIALS, trialCanChallenge, PRESTIGE_TRAITS, prestigeTraitUnlocked,
  RUNE_SKILLS, relicSlotExpandCost,
  mulberry32, runTimeMax, fmt,
} from '../src/config.js?v=20261207v28';

const rng = mulberry32(20261203);
const g = new MonolithBreaker({ rng, storage: null });
const DT = 1 / 30;

let totalNodesBought = 0;
let totalPatternUpgrades = 0;

function greedyBuyCreditCircuit() {
  let boughtNow = 0;
  for (let guard = 0; guard < 120; guard++) {
    let picked = null;
    let bestCost = Infinity;
    for (const n of STARS) {
      const p = g.starBuyPreview(n.id, 'x1');
      if (p.canBuy && p.cost < bestCost) { bestCost = p.cost; picked = n; }
    }
    if (!picked || !g.buyStar(picked.id, 'x1')) break;
    boughtNow++;
    totalNodesBought++;
  }
  return boughtNow;
}

function spendCoresAndRp() {
  // RP (100% 프로토콜 초기화 전용)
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
  // 에너지 코어 (100% 패턴 강화 & 12종 오파츠 장비 전용)
  for (const sk of RUNE_SKILLS) {
    if (g.canUpgradePattern(sk.id)) {
      g.upgradePattern(sk.id);
      totalPatternUpgrades++;
    }
  }
  if (g.save.cores >= g.relicNextCost()) {
    const d = g.startRelicDraft();
    if (d.ok) g.pickRelicDraft(d.choices[0].id);
  }
  if (g.save.cores >= relicSlotExpandCost(g.save) * 1.3) {
    g.expandRelicSlot();
  }
}

// 현실적 인간 플레이어 기준 (평균 참격 반응 간격 + 일부 일반참격/일섬 혼합)
function playSession(trialId = null) {
  if (trialId) {
    if (!g.startTrial(trialId).ok) return null;
  } else {
    g.startRun();
  }
  g.bannerHold = 0;
  let t = 0;
  let humanCd = 0;
  while (t < 65 && g.mode !== 'results') {
    if (g.mode === 'run') {
      for (const sk of [...RUNE_SKILLS].reverse()) {
        if (g.canArmSkill(sk.id)) {
          g.castRuneSkill(sk.id, []);
          humanCd = 0.25;
          break;
        }
      }
      if (humanCd <= 0 && g.slashGateT <= 0) {
        const s = g.shape;
        // 75% 중심 일섬, 25% 일반 베기 (현실적 조작 편차 반영)
        const yOff = rng() < 0.75 ? 0 : s.ry * 0.42;
        g.slash(g.cx - s.rx * 2, g.cy + yOff, g.cx + s.rx * 2, g.cy + yOff);
        humanCd = 0.08;
      }
    }
    humanCd = Math.max(0, humanCd - DT);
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
let boughtPerRunSum = 0;
let runCount = 0;
let firstRebirthInfo = null;
let secondCycleReclearSec = null;
let secondCycleStartSec = null;
let firstRebirthPeak = 0;
const milestones = {};
const trialLog = [];
let nanIssues = 0;

for (let run = 1; run <= 260; run++) {
  greedyBuyCreditCircuit();
  spendCoresAndRp();

  // 승급 시련 도전
  for (const tr of TRIALS) {
    if (trialCanChallenge(tr, g.save)) {
      const trRes = playSession(tr.id);
      clockSec += (trRes ? trRes.time : 12) + 8.0;
      if (g.save.trialsCleared.includes(tr.id)) {
        trialLog.push(`${tr.id}@run${run}(${(clockSec / 60).toFixed(1)}m)`);
      }
      spendCoresAndRp();
    }
  }

  const res = playSession();
  runCount++;
  // 결산 확인 + 24노드 회로 탐색/강화 평균 조작 시간 14초 포함
  clockSec += (res ? res.time : 8) + 14.0;
  const bought = greedyBuyCreditCircuit();
  boughtPerRunSum += bought;
  if (run === 1) boughtAfterRun1 = bought;
  spendCoresAndRp();

  if (!Number.isFinite(g.gold) || !Number.isFinite(g.save.cores) || !Number.isFinite(g.save.prestige) || !Number.isFinite(g.effectiveDps().dps)) {
    nanIssues++;
  }

  const r = res ? res.round : g.round;
  for (const m of [2, 3, 5, 8, 10, 12, 15, 20, 30, 40, 50]) {
    if (!milestones[m] && (g.save.best.round || 0) >= m) {
      milestones[m] = { run, min: +(clockSec / 60).toFixed(2) };
    }
  }

  if (secondCycleStartSec !== null && secondCycleReclearSec === null && r >= firstRebirthPeak) {
    secondCycleReclearSec = +(clockSec - secondCycleStartSec).toFixed(1);
  }

  if (r > cycleBest) { cycleBest = r; stall = 0; } else stall++;

  // 첫 환생: 섹터 12+ 돌파 후 정체 3판 이상(충분한 RP 확보 시점)
  const wantFirstRebirth = g.save.rebirths === 0 && g.canRebirth() && (stall >= 4 || cycleBest >= 15);
  const wantNextRebirth = g.save.rebirths > 0 && g.canRebirth() && stall >= 5;
  if (wantFirstRebirth || wantNextRebirth) {
    if (!firstRebirthInfo) {
      firstRebirthPeak = g.cyclePeak();
      firstRebirthInfo = { run, min: +(clockSec / 60).toFixed(2), peak: firstRebirthPeak, rp: g.rebirthPrestigeBonus() };
      secondCycleStartSec = clockSec;
    }
    g.rebirth();
    spendCoresAndRp();
    greedyBuyCreditCircuit();
    cycleBest = 0;
    stall = 0;
  }

  if ((g.save.best.round || 0) >= 50 && g.save.trialsCleared.length === 4) break;
}

const dps = g.effectiveDps();
console.log('');
console.log('═══ MONOLITH BREAKER · v8.3 헤드리스 밸런스 시뮬레이션 ═══');
console.log(`1판 직후 구매 노드   : ${boughtAfterRun1}개 (${boughtAfterRun1 >= 1 ? 'PASS' : 'FAIL'}) · 판당 평균 ${(boughtPerRunSum / Math.max(1, runCount)).toFixed(2)}노드`);
console.log(`최고 도달 섹터       : ${g.save.best.round} · 환생 ${g.save.rebirths}회 · 승급 시련 ${g.save.trialsCleared.length}/4`);
console.log(`총 구매 노드         : ${totalNodesBought}회 (100% 자금) · 패턴 코어 강화 ${totalPatternUpgrades}회`);
console.log(`첫 환생 도달         : ${firstRebirthInfo ? `${firstRebirthInfo.min}분 (${firstRebirthInfo.run}판, 섹터 ${firstRebirthInfo.peak}, +${firstRebirthInfo.rp} RP)` : '미도달'}`);
console.log(`2회차 이전벽 재돌파  : ${secondCycleReclearSec !== null ? `${(secondCycleReclearSec / 60).toFixed(2)}분 (${secondCycleReclearSec}초)` : '측정 대기'}`);
console.log(`시련 클리어 기록     : ${trialLog.join(', ') || '없음'}`);
console.log(`유효 DPS 브레이크다운: ${fmt(dps.dps)}/s (D_base=${fmt(dps.dBase)} × M_prec=${dps.mPrecision.toFixed(2)} × M_crit=${dps.mCrit.toFixed(2)} × M_stack=${dps.mStack.toFixed(2)} × ${dps.nHit}×${dps.hitRate.toFixed(0)}/s)`);
console.log(`최대 오버킬 연쇄     : ${g.save.best.overkill}연쇄 · 제한시간 ${runTimeMax(g.stats).toFixed(1)}초 · NaN 오류 ${nanIssues}건`);
console.log(`보유 유물            : ${g.ownedRelicIds().length}/12종 · 장착 ${g.save.equipped.length}칸`);
console.log('── 섹터별 도달 리포트 ──');
for (const [m, info] of Object.entries(milestones)) {
  console.log(`  섹터 ${String(m).padStart(2)} 도달 : ${String(info.min.toFixed(2)).padStart(5)}분 (${info.run}판)`);
}
