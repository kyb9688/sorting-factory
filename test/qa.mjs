// MONOLITH BREAKER — QA (v8 · 수학·경제 엔진 분리 + O(1) 다중구매 + 독립 곱연산 버킷 + 감쇠 오버킬)
//
//   node test/qa.mjs

import {
  BASE, BALANCE, HP, CHAPTERS, TIERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound,
  STARS, STAR_BY_ID, starCost, starUnlocked, starReqText, starBulkPlan,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked, prestigeGain,
  TABS, tabState, SAVE_KEY, CACHE, VERSION,
  targetMaxHp, bossValue, coreGain, runTimeMax, isWallRound, isSubBarrierSector, tierForRound, chapterForRound, specialBossSpec,
  asymptoticCooldown, softCap, levelCost, bulkCost, maxAffordableCount,
  effectiveCritSpec, effectiveStackMul, overkillCarryDamage, effectiveKillTimeBonus, computeEffectiveDps, safeNum,
  createSave, normalizeSave, serializableSave, loadSaveFrom, exportSaveBase64, importSaveBase64, fmt, mulberry32,
} from '../src/config.js?v=20261203v10';
import { buildMesh } from '../src/solid.js?v=20261203v10';
import { MonolithBreaker, chordInfo, recognizeGesture } from '../src/game.js?v=20261203v10';
import { svgIcon } from '../src/icons.js?v=20261203v10';

let pass = 0;
const fails = [];
function ok(cond, name, extra = '') {
  if (cond) { pass++; return true; }
  fails.push(name + (extra ? ` :: ${extra}` : ''));
  return false;
}
function eq(a, b, name) { return ok(a === b, name, `${a} !== ${b}`); }
function near(a, b, eps, name) { return ok(Math.abs(a - b) <= eps, name, `${a} vs ${b}`); }

const NO_CRIT = () => 0.999;
function mk(opts = {}) {
  return new MonolithBreaker({ rng: opts.rng || mulberry32(12345), storage: opts.storage || null, save: opts.save });
}
function advance(g, sec) {
  const steps = Math.ceil(sec * 60);
  for (let i = 0; i < steps; i++) { g.update(1 / 60); g.drainEvents(); }
}
function centerSlash(g) {
  const s = g.shape;
  return g.slash(g.cx - s.rx * 2, g.cy, g.cx + s.rx * 2, g.cy);
}
function edgeSlash(g) {
  const s = g.shape;
  return g.slash(g.cx - s.rx * 1.4, g.cy - s.ry * 0.82, g.cx + s.rx * 1.4, g.cy - s.ry * 0.82);
}

// ══════════════════════════════════ 1. 수학·경제 공식 (3.1 ~ 3.5 단일 진실 공급원 검증)
{
  eq(CACHE, '20261203v10', 'version: 캐시버스터 20261203v10');
  eq(VERSION, '8.1.0', 'version: 버전 8.1.0');
  eq(SAVE_KEY, 'ssmonolith.steam.v2', 'save: 저장 키 호환');
  ok(svgIcon('blade', 16).includes('<svg') && svgIcon('lock', 16).includes('stroke-width="1.75"'), 'icons: 통일 1.75px SVG 아이콘 모듈 동작');

  // 3.1 g_hp / g_r 비율 규칙 검증 (g_r < g_hp, 85%~92%)
  ok(BALANCE.gHp >= 1.28 && BALANCE.gHp <= 1.40, 'math: g_hp 권장 구간(1.28~1.40)', `${BALANCE.gHp}`);
  const ratioG = BALANCE.gReward / BALANCE.gHp;
  ok(BALANCE.gReward < BALANCE.gHp && ratioG >= 0.85 && ratioG <= 0.92, 'math: g_r은 g_hp의 85~92% 범위', `${(ratioG * 100).toFixed(1)}%`);

  // 5/10의 배수 격벽 M_boss 적용 확인
  ok(targetMaxHp(5) > targetMaxHp(4) * 2.2, 'math: 섹터 5 소격벽 M_boss=2.0 스파이크');
  ok(targetMaxHp(10) > targetMaxHp(9) * 3.0, 'math: 섹터 10 대격벽 M_boss=2.6 스파이크');
  eq(isSubBarrierSector(5), true, 'barrier: 섹터 5 소격벽 판정');
  eq(isWallRound(10), true, 'barrier: 섹터 10 대격벽 판정');

  // 3.3 점근선 쿨타임: 음수/0 절대 불가 + 단조 감소 + 하한 수렴
  const cd0 = asymptoticCooldown(0);
  const cd5 = asymptoticCooldown(5);
  const cd1000 = asymptoticCooldown(1000);
  near(cd0, BALANCE.slashCdBase, 0.001, 'math: 점근 쿨타임 n=0 -> T_base');
  ok(cd5 < cd0 && cd1000 > BALANCE.slashCdMin && cd1000 < BALANCE.slashCdMin + 0.01, 'math: 점근 쿨타임 하한 T_min 수렴', `${cd0} -> ${cd5} -> ${cd1000}`);

  // 3.3 소프트캡 감쇠 검증
  near(softCap(2.0, 3.0, 0.5), 2.0, 1e-6, 'math: 소프트캡 이하 구간 선형 유지');
  near(softCap(12.0, 3.0, 0.5), 6.0, 1e-6, 'math: 소프트캡 초과 시 지수 감쇠 (3 * (12/3)^0.5 = 6)');

  // 3.3 O(1) 등비수열 다중구매 공식 검증 (반복 합계와 정확히 일치)
  const c0 = 40, r = 1.44, k = 3, N = 7;
  let loopSum = 0;
  for (let i = 0; i < N; i++) loopSum += c0 * Math.pow(r, k + i);
  near(bulkCost(c0, r, k, N), Math.ceil(loopSum), 2, 'math: O(1) bulkCost가 등비수열 합과 일치');
  const budget = bulkCost(c0, r, k, 5);
  eq(maxAffordableCount(c0, r, k, budget, 20), 5, 'math: O(1) maxAffordableCount 정확도');
  eq(maxAffordableCount(c0, r, k, budget - 1, 20), 4, 'math: O(1) 경계값 1원 부족 시 4개 반환');

  // 3.2 초과 치명타 확률(>100%) → 치명 배율 자동 전환
  const cSpec = effectiveCritSpec(1.40, 2.0);
  near(cSpec.chance, 1.0, 1e-6, 'math: 치명 확률 100% 상한 캡');
  near(cSpec.mult, 2.0 + 0.40 * BALANCE.critOverflowConv, 1e-6, 'math: 초과 치명 40% → 치명 배율 전환');

  // 3.5 감쇠형 오버킬: 연쇄 횟수 c가 커질수록 감쇠(d_decay^c)
  const d0 = overkillCarryDamage(1000, 0.8, 0.7, 0);
  const d1 = overkillCarryDamage(1000, 0.8, 0.7, 1);
  const d2 = overkillCarryDamage(1000, 0.8, 0.7, 2);
  ok(d0 > d1 && d1 > d2 && d2 > 0, 'math: 오버킬 감쇠 공식 단조 감소', `${d0} > ${d1} > ${d2}`);

  // 5.6 NaN / Infinity 가드 & 단일 숫자 포매터 (K, M, B, T)
  eq(safeNum(NaN, 7), 7, 'guard: NaN 차단');
  eq(safeNum(Infinity, 7), 7, 'guard: Infinity 차단');
  eq(fmt(1500), '1.5K', 'fmt: K 표기 통일');
  eq(fmt(2350000), '2.35M', 'fmt: M 표기 통일');
  eq(fmt(1470000000), '1.47B', 'fmt: B 표기 통일');
  eq(fmt(5200000000000), '5.2T', 'fmt: T 표기 통일');
}

// ══════════════════════════════════ 2. 세이브 스키마 & v5→v8 마이그레이션
{
  const s = createSave();
  eq(s.v, 2, 'save: 버전 2 호환');
  eq(s.saveVersion, 9, 'save: saveVersion 9');
  eq(s.buyMode, 'x1', 'save: 기본 구매 모드 x1');
  eq(s.cycleBestRound, 0, 'save: cycleBestRound 0 시작');
  eq(s.settings.shake, true, 'settings: 기본 화면 흔들림 ON');
  eq(s.settings.sfxVol, 80, 'settings: 기본 SFX 볼륨 80');

  // Base64 Export / Import 왕복 + 잘못된 코드 거부 + 2중 확인용 hardReset + DEV API
  const mem2 = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
  const gB64 = mk({ storage: mem2 });
  gB64.devGrant({ gold: 12345, cores: 88, prestige: 55 });
  gB64.setSetting('shake', false);
  gB64.setSetting('showDmgNums', false);
  gB64.setSetting('sfxVol', 42);
  const b64 = gB64.exportSaveString();
  ok(typeof b64 === 'string' && b64.length > 20, 'save: Base64 Export 생성');
  eq(gB64.importSaveString('!!!invalid-base64!!!').ok, false, 'save: 잘못된 Base64 Import 차단');

  gB64.hardReset();
  eq(gB64.gold, 0, 'save: Hard Reset 시 가공 자금 0 초기화');
  eq(gB64.save.cores, 0, 'save: Hard Reset 시 코어 0 초기화');

  const imp = gB64.importSaveString(b64);
  eq(imp.ok, true, 'save: Base64 Import 복원 성공');
  eq(gB64.gold, 12345, 'save: Base64 Import 가공 자금 복원');
  eq(gB64.save.cores, 88, 'save: Base64 Import 코어 복원');
  eq(gB64.getSettings().shake, false, 'settings: Base64 Import 설정(shake=false) 복원');
  eq(gB64.getSettings().sfxVol, 42, 'settings: Base64 Import 설정(sfxVol=42) 복원');

  // DEV_MODE 점프 & 배속 검증
  eq(gB64.devJumpSector(20), 20, 'dev: 섹터 20 점프');
  eq(gB64.round, 20, 'dev: 현재 섹터 20 반영');
  eq(gB64.setDevSpeed(5), 5, 'dev: 5x 배속 전환');

  const legacy = normalizeSave({ best: { round: 25, kills: 120 }, gold: NaN });
  eq(legacy.gold, 0, 'save: NaN 골드 0 복구');
  ok(legacy.trialsCleared.includes('trial10') && legacy.trialsCleared.includes('trial20'), 'save: 레거시 세이브 시련 자동 백필');
  ok(legacy.totalKills >= 120, 'save: 레거시 totalKills 백필');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const g = mk({ storage: mem });
  g.setBuyMode('max');
  g.save.prestige = 77;
  g.saveGame();
  const loaded = loadSaveFrom(mem);
  eq(loaded.prestige, 77, 'save: localStorage 왕복');
  eq(loaded.buyMode, 'max', 'save: buyMode 저장·복원');
}

// ══════════════════════════════════ 3. 도파민 루프(1판 직후 즉시 구매) · 3중 재화 분리 · O(1) 다중 구매
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.bannerHold = 0;
  // 1판(8초) 플레이 시뮬레이션
  for (let i = 0; i < 600 && g.mode !== 'results'; i++) {
    if (g.mode === 'run' && g.slashCd <= 0) centerSlash(g);
    g.update(1 / 30);
    g.drainEvents();
  }
  ok(g.gold >= starCost(STAR_BY_ID.power, 0), 'pacing: 1판 직후 첫 노드(절단 출력) 즉시 구매 가능!', `gold=${Math.floor(g.gold)}, cost=${starCost(STAR_BY_ID.power, 0)}`);

  // O(1) 다중 구매 x10 / MAX 테스트
  g.gold = 100000; g.save.gold = 100000;
  const prev10 = g.starBuyPreview('power', 'x10');
  eq(prev10.count, 10, 'bulk: x10 미리보기 10레벨');
  const goldBefore = g.gold;
  eq(g.buyStar('power', 'x10'), true, 'bulk: x10 즉시 구매 성공');
  eq(g.starLevel('power'), 10, 'bulk: 레벨 정확히 +10');
  near(goldBefore - g.gold, prev10.cost, 1, 'bulk: 단일 진실 공급원 — 미리보기 비용과 실제 차감액 100% 일치');

  // 3중 재화 역할 분리: 에너지 코어 노드는 골드가 많아도 코어 부족 시 구매 불가!
  g.save.cores = 0;
  eq(g.canBuyStar('weak_reveal', 'x1'), false, 'currency: 에너지 코어 노드는 코어 0일 때 구매 차단');
  g.save.cores = 50;
  eq(g.buyStar('weak_reveal', 'x1'), true, 'currency: 에너지 코어로 약점 탐지 규칙변경 노드 해금 성공');
  ok(g.save.cores < 50, 'currency: 코어 정확히 차감 (골드 미차감)');

  // MAX 구매
  eq(g.buyStar('haste1', 'max'), true, 'bulk: MAX 다중 구매 성공');
  ok(g.starLevel('haste1') >= 5, 'bulk: MAX 구매 시 복수 레벨 일괄 상승', `lv=${g.starLevel('haste1')}`);
  ok(g.effectiveSlashCd() < 0.45 && g.effectiveSlashCd() >= BALANCE.slashCdMin, 'slash: 점근 쿨타임 정상 단축', `cd=${g.effectiveSlashCd().toFixed(3)}`);
}

// ══════════════════════════════════ 4. 질적 변화: 다중 위상 절단(N_hit) · 파괴 시간 연장(+t_kill) · 자동 보조 절단기
{
  const g = mk({ rng: NO_CRIT });
  g.save.cores = 500;
  g.gold = 1e6; g.save.gold = 1e6;
  g.buyStar('power', 'x10');
  g.buyStar('haste1', 'max');
  g.buyStar('time1', 'max');
  g.buyStar('iai', 'max');
  g.buyStar('overkill', 'max');

  // N_hit 다중 절단: 1회 참격으로 다중 히트 발생
  g.startRun();
  g.bannerHold = 0;
  g.target.hp = 1e6; g.target.maxHp = 1e6;
  const dmg1 = centerSlash(g);
  g.buyStar('multicut', 'x1'); // N_hit = 2
  advance(g, 1.0);
  const dmg2 = centerSlash(g);
  ok(dmg2 > dmg1 * 1.7, 'multicut: 다중 위상 절단 Lv.1 시 회당 피해 약 2배 증가', `${dmg1} -> ${dmg2}`);

  // 파괴 시간 환원 (+t_kill)
  g.buyStar('kill_time', 'x1');
  g.timeLeft = 4.0;
  g.target.hp = 10;
  g.applyDamage(100, { source: 'slash', heavy: true, final: true });
  ok(g.timeLeft > 4.2, 'killTime: 모노리스 파괴 시 잔여 시간 연장(+t_kill) 적용', `t=${g.timeLeft.toFixed(2)}`);

  // 자동 보조 절단기 (Automation)
  g.buyStar('auto_cutter', 'x1');
  g.startRun();
  g.bannerHold = 0;
  g.target.hp = 1e6; g.target.maxHp = 1e6;
  const hitsBefore = g.hits;
  advance(g, 2.5);
  ok(g.hits > hitsBefore, 'automation: 마우스 입력 없이도 자동 보조 절단기가 보스를 자동 타격', `hits=${hitsBefore}->${g.hits}`);
}

// ══════════════════════════════════ 5. 드래그 문양 스킬 4종 (ADD-1 버튼 없이 좌클릭 직발동)
{
  const starPts = [
    { x: 300, y: 100 }, { x: 360, y: 300 }, { x: 200, y: 180 },
    { x: 400, y: 180 }, { x: 240, y: 300 }, { x: 300, y: 100 },
  ];
  const boltPts = [
    { x: 340, y: 100 }, { x: 240, y: 210 }, { x: 350, y: 220 }, { x: 250, y: 340 },
  ];
  const crossPts = [
    { x: 200, y: 120 }, { x: 400, y: 320 }, { x: 400, y: 120 }, { x: 200, y: 320 },
  ];
  const circlePts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 23) * Math.PI * 2;
    return { x: 300 + Math.cos(a) * 110, y: 220 + Math.sin(a) * 110 };
  });

  eq(recognizeGesture(starPts, 'star').matched, true, 'gesture: 별(☆) 인식');
  eq(recognizeGesture(boltPts, 'lightning').matched, true, 'gesture: 번개(⚡) 인식');
  eq(recognizeGesture(crossPts, 'cross').matched, true, 'gesture: X자(✕) 인식');
  eq(recognizeGesture(circlePts, 'circle').matched, true, 'gesture: 원형(○) 인식');

  const g = mk({ rng: NO_CRIT });
  g.save.trialsCleared = ['trial10', 'trial20', 'trial30'];
  g.startRun();
  g.target.hp = 500000; g.target.maxHp = 500000;
  g.slashStacks = 3;
  g.beginGesture(starPts[0].x, starPts[0].y);
  for (let i = 1; i < starPts.length; i++) g.moveGesture(starPts[i].x, starPts[i].y);
  const directStar = g.finishGesture();
  eq(directStar.ok, true, 'ADD-1: 버튼 없이 ☆ 좌클릭 드래그 직발동');
  eq(directStar.skillId, 'star', 'ADD-1: 별 문양 자동 판별');
  eq(g.slashStacks, 0, 'skill: 스택 3 차감');
  ok(g.freezeT >= 1.5, 'skill: 오각성 빙결 적용');
}

// ══════════════════════════════════ 6. 오버킬 감쇠 · break 타이머 · 무한 환생 차단 · 시작 섹터 도약
{
  const g = mk({ rng: NO_CRIT });
  g.save.trialsCleared = ['trial10', 'trial20', 'trial30', 'trial40'];
  g.startRun();
  g.bannerHold = 0;
  const t0 = g.timeLeft;
  g.applyDamage(1e9, { source: 'slash', heavy: true, noCrit: true, final: true });
  eq(g.mode, 'break', 'overkill: 처치 후 break 진입');
  g.hitstop = 0;
  advance(g, 0.08);
  ok(g.timeLeft < t0, 'time: break 상태에서도 런 타이머 정상 감소');
  advance(g, 2.0);
  ok(g.runMaxOverkill <= BALANCE.overkillMaxChain, 'overkill: 감쇠 및 안전 상한 내 종료', `chain=${g.runMaxOverkill}`);

  // 환생: 코어 규칙변경 노드 보존 + 가공 자금 노드 초기화 + 시작 섹터 도약
  const g2 = mk();
  g2.gold = 5000; g2.save.gold = 5000; g2.save.cores = 50;
  g2.buyStar('power', 'x1');
  g2.buyStar('weak_reveal', 'x1'); // 에너지 코어 노드
  g2.save.best.round = 15;
  g2.save.cycleBestRound = 15;
  const rb = g2.rebirth();
  ok(!!rb && rb.gained > 0, 'rebirth: 환생 포인트 지급');
  eq(g2.starLevel('power'), 0, 'rebirth: 가공 자금 노드 초기화');
  eq(g2.starLevel('weak_reveal'), 1, 'rebirth: 에너지 코어 규칙변경 노드는 영구 보존');
  eq(g2.canRebirth(), false, 'rebirth: cycleBestRound 리셋으로 무한 파밍 차단');
  eq(g2.mode, 'title', 'rebirth: mode=title 완전 초기화');

  // 시작 섹터 도약 메타 특성 검증
  g2.save.prestige = 500;
  eq(g2.buyPrestigeTrait('bz_cd'), true, 'prestige: 시작 섹터 도약 특성 습득');
  g2.startRun();
  eq(g2.round, 3, 'prestige: 시작 섹터 +2 도약 적용 (섹터 3 출격)');
}

// ══════════════════════════════════ 7. 승급 시련 4종 만렙(유물0) 클리어 + 순차 강제 + 3D 시드 조형
{
  const g = mk({ rng: NO_CRIT });
  g.save.best.round = 30;
  eq(trialCanChallenge(TRIAL_BY_ID.trial20, g.save), false, 'trial: 순차 시련 강제 (trial10 미클리어 시 trial20 차단)');

  const gMax = mk({ rng: mulberry32(777) });
  for (const n of STARS) gMax.save.stars[n.id] = n.max;
  for (const t of PRESTIGE_TRAITS) gMax.save.prestigeTraits[t.id] = t.max;
  gMax.save.best.round = 45;
  gMax.save.equipped = []; // 유물 0개!
  gMax.resetStats();

  for (const tr of TRIALS) {
    ok(gMax.startTrial(tr.id).ok, `trial: 풀강(유물0) ${tr.id} 진입`);
    gMax.bannerHold = 0;
    let simT = 0;
    while (simT < tr.timeLimit + 2 && gMax.mode !== 'results') {
      if (gMax.mode === 'run') {
        for (const sk of [...RUNE_SKILLS].reverse()) {
          if (gMax.canArmSkill(sk.id)) { gMax.castRuneSkill(sk.id, []); break; }
        }
        if (gMax.slashCd <= 0) centerSlash(gMax);
      }
      gMax.update(1 / 30);
      gMax.drainEvents();
      simT += 1 / 30;
    }
    const cleared = gMax.save.trialsCleared.includes(tr.id);
    const remain = gMax.timeLeft / gMax.timeMax;
    ok(cleared && remain >= 0.60, `trial: 풀강(유물0) ${tr.id} 잔여시간 60%+ 클리어`, `cleared=${cleared}, remain=${(remain * 100).toFixed(1)}%`);
  }

  // 무강화 계정 역검증
  const gWeak = mk({ rng: NO_CRIT });
  gWeak.save.best.round = 40;
  gWeak.save.trialsCleared = ['trial10', 'trial20'];
  gWeak.startTrial('trial30');
  gWeak.bannerHold = 0;
  for (let i = 0; i < 900 && gWeak.mode !== 'results'; i++) {
    if (gWeak.slashCd <= 0) centerSlash(gWeak);
    gWeak.update(1 / 30); gWeak.drainEvents();
  }
  eq(gWeak.save.trialsCleared.includes('trial30'), false, 'trial: 무강화 계정 trial30 통과 불가');

  const m1 = buildMesh('rock', 111, mulberry32(11));
  const m2 = buildMesh('rock', 222, mulberry32(22));
  let diff = 0;
  for (let i = 0; i < m1.verts.length; i++) if (Math.abs(m1.verts[i][1] - m2.verts[i][1]) > 1e-6) diff++;
  ok(diff > m1.verts.length * 0.5, 'solid: 3D 시드 프로시저럴 조형 보존');
}

// ══════════════════════════════════ 결과
const total = pass + fails.length;
console.log('');
console.log('═══ MONOLITH BREAKER · QA (v8) ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
