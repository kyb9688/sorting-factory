// MONOLITH BREAKER — QA (v7 · 이슈 #3 10인 전문가 실플레이 점검 반영)
//
//   node test/qa.mjs

import {
  BASE, HP, CHAPTERS, TIERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound,
  STARS, STAR_BY_ID, starCost, starUnlocked, starReqText,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked, prestigeGain,
  TABS, tabState, SAVE_KEY, CACHE, VERSION,
  targetMaxHp, bossValue, coreGain, runTimeMax, isWallRound, tierForRound, chapterForRound, specialBossSpec,
  createSave, normalizeSave, serializableSave, loadSaveFrom, fmt, mulberry32,
} from '../src/config.js?v=20261203v7';
import { buildMesh } from '../src/solid.js?v=20261203v7';
import { MonolithBreaker, chordInfo, recognizeGesture } from '../src/game.js?v=20261203v7';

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
  // 보스 상단 외곽 모서리(centerDist > 0.64)만 스치는 획
  return g.slash(g.cx - s.rx * 1.4, g.cy - s.ry * 0.82, g.cx + s.rx * 1.4, g.cy - s.ry * 0.82);
}

// ══════════════════════════════════ 1. 세이브 스키마 & 8초 시작 · 캐시 버전 · v5→v7 마이그레이션
{
  const s = createSave();
  eq(s.v, 2, 'save: 버전 2 호환');
  eq(SAVE_KEY, 'ssmonolith.steam.v2', 'save: 저장 키 유지');
  eq(CACHE, '20261203v7', 'save: 캐시버스터 20261203v7');
  eq(VERSION, '7.0.0', 'save: 버전 7.0.0');
  eq(s.prestige, 0, 'save: 환생 포인트 별도 재화 0 시작');
  eq(s.cores, 0, 'save: 코어 0 시작');
  eq(s.cycleBestRound, 0, 'save: P0-4 cycleBestRound 0 시작');
  eq(BASE.runTime, 8.0, 'time: 초기 런 제한시간 8초');
  eq(BASE.slashCd, 1.0, 'slash: 초기 참격 내부 쿨타임 1.0초');
  eq(TABS.length, 5, 'tabs: 배선도 탭 삭제 → 5탭 구성');
  ok(!TABS.some((t) => t.id === 'grid'), 'tabs: 배선도(grid) 탭 제거 확인');

  const n = normalizeSave({ gold: -10, cores: 12, prestige: 34, relicCopies: { hourglass: 3, bogus: 5 }, equipped: ['hourglass', 'void_crown'] });
  eq(n.gold, 0, 'save: 음수 골드 차단');
  eq(n.cores, 12, 'save: 코어 유지');
  eq(n.prestige, 34, 'save: 환생 포인트 유지');
  eq(n.relicCopies.hourglass, 3, 'save: 유물 누적 장수 유지');
  eq(n.equipped.length, 1, 'save: 미보유 유물 장착 차단');

  // P2-10: v5 레거시 세이브(best.round=25, trialsCleared 미존재) 마이그레이션 백필
  const legacy = normalizeSave({ best: { round: 25, kills: 120 } });
  ok(legacy.trialsCleared.includes('trial10') && legacy.trialsCleared.includes('trial20'), 'save: P2-10 레거시 best.round=25 → trial10/20 자동 해금', JSON.stringify(legacy.trialsCleared));
  ok(!legacy.trialsCleared.includes('trial30'), 'save: P2-10 미도달 시련은 백필 금지');
  ok(legacy.totalKills >= 120, 'save: P2-10 totalKills 백필');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const g = mk({ storage: mem });
  g.save.prestige = 77;
  g.saveGame();
  eq(loadSaveFrom(mem).prestige, 77, 'save: localStorage 왕복');
  ok(serializableSave(s).includes('"cycleBestRound":0'), 'save: 직렬화에 cycleBestRound 포함');
}

// ══════════════════════════════════ 2. 비선형 보스 HP · 5챕터 배경 특수효과 · 10R 특수 보스
{
  let mono = true;
  for (let r = 2; r <= 55; r++) if (targetMaxHp(r) <= targetMaxHp(r - 1)) mono = false;
  ok(mono, 'hp: R1~55 단조 증가');
  const ratioEarly = targetMaxHp(5) / targetMaxHp(1);
  const ratioMid = targetMaxHp(20) / targetMaxHp(10);
  ok(ratioMid > ratioEarly * 1.4, 'hp: 선형이 아닌 비선형 가속 곡선', `mid=${ratioMid.toFixed(2)} vs early=${ratioEarly.toFixed(2)}`);
  ok(targetMaxHp(10) > targetMaxHp(9) * 1.5, 'hp: 10R 특수 보스 체력 급등');
  eq(isWallRound(10), true, 'boss: 10R 특수 보스');
  eq(isWallRound(20), true, 'boss: 20R 특수 보스');
  ok(!!specialBossSpec(10) && !!specialBossSpec(20), 'boss: 10R/20R 특수 스킬 정의');

  eq(CHAPTERS.length, 5, 'chapter: 5단계 배경(밝음→어두움)');
  eq(chapterForRound(1).kr, '백색 성소', 'chapter: P2-4 1챕터 백색 성소');
  eq(chapterForRound(1).bg, './assets/bg/bg_01_bright_lab.png', 'chapter: R1~10 백색 성소');
  eq(chapterForRound(15).bg, './assets/bg/bg_02_frost_peak.png', 'chapter: R11~20 설산 유적');
  ok(chapterForRound(15).slashCdMul > 1.1, 'chapter: 2챕터 빙결 한기 쿨타임 +15%');
  eq(chapterForRound(25).bg, './assets/bg/bg_03_twilight_ruins.png', 'chapter: R21~30 황혼 신전');
  ok(chapterForRound(25).edgeMul < 0.7 && chapterForRound(25).weakCap === 2, 'chapter: P1-10 3챕터 외곽 -35% + 약점 2제한');
  eq(chapterForRound(35).bg, './assets/bg/bg_04_abyss_forge.png', 'chapter: R31~40 심해 용광로');
  ok(chapterForRound(35).shieldFrac >= 0.18 && chapterForRound(35).shieldRegen > 0, 'chapter: P1-10 4챕터 18% 보호막 + 재생');
  eq(chapterForRound(45).bg, './assets/bg/bg_05_void_sanctum.png', 'chapter: R41+ 공허 성소');
  ok(chapterForRound(45).timeDrain > 1.1 && chapterForRound(45).sealDrift && chapterForRound(45).runeCostAdd >= 1, 'chapter: P1-10 5챕터 시간왜곡·약점이동·스택+1');
}

// ══════════════════════════════════ 3. 참격 단일화 · 내부 쿨타임 · 시작 스택 · 배너 유예(P1-8)
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  eq(g.timeMax, 8.0, 'run: 8초 타이머 시작');
  eq(g.slashStacks, BASE.startStacks, 'slash: P1-1 런 시작 시 기본 참격 스택 2개 지급');
  ok(g.bannerHold > 0.5, 'run: P1-8 시작 배너 유예(bannerHold) 활성화');
  near(g.effectiveSlashCd(), 1.0, 0.001, 'slash: 초기 내부 쿨타임 1.0초');

  // P1-8: 배너 유예 중에는 타이머가 깎이지 않고, 첫 참격 즉시 유예 해제!
  const tBeforeGrace = g.timeLeft;
  advance(g, 0.2);
  near(g.timeLeft, tBeforeGrace, 0.001, 'run: P1-8 배너 유예 중 8초 타이머 손실 0');

  g.target.hp = 10000; g.target.maxHp = 10000;
  const iaiDmg = centerSlash(g);
  eq(g.bannerHold, 0, 'run: P1-8 첫 참격 즉시 배너 유예 해제');
  ok(iaiDmg > 0, 'slash: 중심 관통 일섬 타격 성공', `dmg=${iaiDmg}`);
  eq(g.slashStacks, BASE.startStacks + 1, 'slash: 참격 성공 시 스택 +1');
  ok(g.slashCd > 0.9, 'slash: 내부 쿨타임 1.0초 즉시 발동');

  // 쿨타임 중엔 연속 난사 불가!
  const blocked = centerSlash(g);
  eq(blocked, 0, 'slash: 내부 쿨타임 중 추가 베기 차단');

  // 쿨타임 경과 후 외곽 스침 vs 중심 일섬 비교
  advance(g, 1.15);
  eq(g.slashCd, 0, 'slash: 1.15초 경과 후 쿨타임 해제');
  const edgeDmg = edgeSlash(g);
  ok(edgeDmg > 0 && edgeDmg < iaiDmg * 0.35, 'slash: 외곽 스침 피해는 중심 일섬보다 현저히 낮음', `edge=${edgeDmg} vs iai=${iaiDmg}`);

  // 약점 간파 업그레이드 → 약점 노출 & 관통 시 대폭 추가 피해
  g.gold = 99999; g.save.gold = 99999;
  g.buyStar('power');
  g.buyStar('weak_reveal');
  g.seals = [{ nx: 0, ny: 0, vx: 0, vy: 0, t: 0, life: 5, id: 1 }];
  advance(g, 1.1);
  const weakDmg = centerSlash(g);
  ok(weakDmg > iaiDmg * 2.0, 'slash: 약점 관통 시 대폭 추가 피해', `weak=${weakDmg} vs iai=${iaiDmg}`);
  eq(g.weakHits, 1, 'slash: 약점 적중 카운트 증가');

  // 쿨타임 업그레이드(쾌검 가속 I/II/무한 난사) → 연속 난사 수준으로 단축
  for (let i = 0; i < 6; i++) g.buyStar('haste1');
  for (let i = 0; i < 6; i++) g.buyStar('haste2');
  for (let i = 0; i < 5; i++) g.buyStar('haste3');
  ok(g.effectiveSlashCd() < 0.25, 'slash: 최종 쿨타임 강화 시 0.25초 미만 초고속 난사', `cd=${g.effectiveSlashCd().toFixed(3)}`);
}

// ══════════════════════════════════ 4. 드래그 문양 스킬 4종 (ADD-1 버튼 없이 좌클릭 직발동 포함!)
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

  eq(recognizeGesture(starPts, 'star').matched, true, 'gesture: 별(☆) 인식 성공');
  eq(recognizeGesture(boltPts, 'lightning').matched, true, 'gesture: 번개(⚡) 인식 성공');
  eq(recognizeGesture(crossPts, 'cross').matched, true, 'gesture: X자(✕) 인식 성공');
  eq(recognizeGesture(circlePts, 'circle').matched, true, 'gesture: 원형(○) 인식 성공');
  eq(recognizeGesture([{ x: 0, y: 0 }, { x: 10, y: 10 }], 'star').matched, false, 'gesture: 너무 짧은 획 거부');

  // ADD-1: 버튼 클릭(armSkill) 전혀 없이, armedSkill === null 상태에서 좌클릭 드래그로 4종 문양 자동 인식·즉발!
  const g = mk({ rng: NO_CRIT });
  g.save.trialsCleared = ['trial10', 'trial20', 'trial30'];
  g.startRun();
  g.target.hp = 500000; g.target.maxHp = 500000;
  eq(g.armedSkill, null, 'ADD-1: 스킬 버튼 미선택(armedSkill === null) 상태');
  g.slashStacks = 2; // star 비용(3) 부족
  g.beginGesture(starPts[0].x, starPts[0].y);
  for (let i = 1; i < starPts.length; i++) g.moveGesture(starPts[i].x, starPts[i].y);
  const noStack = g.finishGesture();
  eq(noStack.ok, false, 'ADD-1: 스택 부족 시 직발동 차단');

  // 스택 3개 → 별 문양 직발동!
  g.slashStacks = 3;
  g.beginGesture(starPts[0].x, starPts[0].y);
  for (let i = 1; i < starPts.length; i++) g.moveGesture(starPts[i].x, starPts[i].y);
  const directStar = g.finishGesture();
  eq(directStar.ok, true, 'ADD-1: 버튼 클릭 없이 ☆ 좌클릭 드래그 직발동 성공');
  eq(directStar.skillId, 'star', 'ADD-1: 별 문양 자동 판별');
  eq(g.slashStacks, 0, 'skill: P1-1 별 문양 비용 3스택 정확히 차감');
  eq(g.save.tutorial, false, 'P2-8: 첫 문양 스킬 시전 시 튜토리얼 자동 완료');
  ok(g.freezeT > 2.0, 'skill: 오각성 폭발 빙결(타이머 정지) 적용');

  // 스택 8개 → 원형 문양 직발동!
  g.slashStacks = 8;
  g.beginGesture(circlePts[0].x, circlePts[0].y);
  for (let i = 1; i < circlePts.length; i++) g.moveGesture(circlePts[i].x, circlePts[i].y);
  const directCircle = g.finishGesture();
  eq(directCircle.ok, true, 'ADD-1: 버튼 클릭 없이 ○ 좌클릭 드래그 직발동 성공');
  eq(directCircle.skillId, 'circle', 'ADD-1: 원형 문양 자동 판별');
  eq(g.slashStacks, 0, 'skill: P1-1 원형 문양 비용 8스택 정확히 차감');

  // 스택 4개 → 번개 문양 직발동!
  g.slashStacks = 4;
  g.beginGesture(boltPts[0].x, boltPts[0].y);
  for (let i = 1; i < boltPts.length; i++) g.moveGesture(boltPts[i].x, boltPts[i].y);
  const directBolt = g.finishGesture();
  eq(directBolt.ok, true, 'ADD-1: 버튼 클릭 없이 ⚡ 좌클릭 드래그 직발동 성공');
  eq(directBolt.skillId, 'lightning', 'ADD-1: 번개 문양 자동 판별');

  // 직선 드래그는 문양으로 오인식되지 않고 일반 참격 폴백 데이터(pts, !wasArmed) 반환
  g.slashStacks = 10;
  g.beginGesture(100, 200);
  g.moveGesture(250, 200);
  g.moveGesture(420, 200);
  const straight = g.finishGesture();
  eq(straight.ok, false, 'ADD-1: 직선 드래그는 문양 스킬로 오발동하지 않음');
  ok(!straight.wasArmed && straight.pts && straight.pts.length >= 2, 'ADD-1: 직선 드래그는 일반 참격 폴백용 궤적(pts) 반환');
}

// ══════════════════════════════════ 5. P0-1 오버킬 재증폭 차단 · P0-2 break 타이머 진행 · P1-2 연쇄/이월 상한
{
  const g = mk({ rng: NO_CRIT });
  // 고배율 업그레이드 상태(dmgMul >> 1)에서 오버킬 이월이 눈덩이 증폭되지 않는지 검증 (P0-1)
  g.gold = 1e12; g.save.gold = 1e12;
  for (let i = 0; i < 4; i++) g.buyStar('power');
  for (let i = 0; i < 4; i++) g.buyStar('iai');
  for (let i = 0; i < 3; i++) g.buyStar('overkill');
  for (let i = 0; i < 10; i++) g.buyStar('power2');
  g.startRun();
  g.bannerHold = 0;
  const dmgMulNow = g.stats.dmgMul;
  ok(dmgMulNow >= 3.0, 'overkill: 고배율 상태 준비', `dmgMul=${dmgMulNow.toFixed(2)}`);

  g.target.hp = 100; g.target.maxHp = 100;
  const tStart = g.timeLeft;
  const stacksBefore = g.slashStacks;
  // final: true로 정확히 700 피해를 넣으면 이월 잔여는 정확히 600이어야 하며, 다음 보스에 적용될 때도 재증폭 불가!
  g.applyDamage(700, { source: 'slash', heavy: true, noCrit: true, final: true });
  eq(g.mode, 'break', 'overkill: 1R 처치 직후 break 진입');
  eq(g.slashStacks, stacksBefore + 1, 'slash: P1-1 보스 처치 시 참격 스택 +1 보너스');
  const nextMax = targetMaxHp(2);
  const expectedCarry = Math.min(600, Math.round(nextMax * BASE.overkillCarryCap));
  near(g.overkill.rem, expectedCarry, 2, 'overkill: P1-2 다음 보스 최대체력 200% 이월 상한 적용');

  // P0-2: break 상태에서도(히트스톱 종료 직후) 런 타이머가 반드시 감소해야 함 (시간 동결 착취 차단)
  g.hitstop = 0;
  advance(g, 0.08);
  ok(g.timeLeft < tStart, 'time: P0-2 break 상태에서도 런 타이머 정상 감소', `${g.timeLeft.toFixed(3)} < ${tStart.toFixed(3)}`);

  // P0-1: 이월 데미지가 다음 보스(R2)에서 재증폭되어 20연쇄로 번지지 않는지 검증
  const remBefore = g.overkill ? g.overkill.rem : 0;
  advance(g, 0.8);
  ok(g.round <= 1 + BASE.overkillMaxChain + 1, 'overkill: P0-1/P1-2 무한 연쇄 원천 차단 (최대 5연쇄 이내)', `round=${g.round}`);

  // P1-2: 극단적 1e9 오버킬도 정확히 5연쇄에서 종료!
  const g2 = mk({ rng: NO_CRIT });
  g2.save.trialsCleared = ['trial10', 'trial20', 'trial30', 'trial40'];
  g2.startRun();
  g2.bannerHold = 0;
  g2.applyDamage(1e9, { source: 'slash', heavy: true, noCrit: true, final: true });
  advance(g2, 2.0);
  ok(g2.runMaxOverkill <= BASE.overkillMaxChain, 'overkill: P1-2 초대형 피해도 최대 5연쇄 상한 엄수', `maxOverkill=${g2.runMaxOverkill}`);
}

// ══════════════════════════════════ 6. 기본 강화 연결형 트리 (전 모드 즉시 구매)
{
  const g = mk();
  eq(g.mode, 'title', 'tree: 초기 모드 title');
  g.gold = 1000; g.save.gold = 1000;
  eq(g.starUnlocked('haste1'), false, 'tree: 선행 미달 노드 잠김');
  eq(g.buyStar('haste1'), false, 'tree: 잠긴 노드 구매 불가');
  eq(g.buyStar('power'), true, 'tree: 타이틀(런 외부)에서도 골드로 루트 노드 구매 가능');
  eq(g.starUnlocked('haste1'), true, 'tree: 루트 Lv.1 달성 시 자식 노드 즉시 해금');
  eq(g.buyStar('haste1'), true, 'tree: 해금된 자식 노드 구매 성공');
}

// ══════════════════════════════════ 7. 유물 (P1-5 첫 획득 leveledUp=false · 3택 · 중복 레벨업 & 디메리트)
{
  const g = mk();
  eq(g.ownedRelicIds().length, 0, 'relic: 초기 보유 유물 0개');
  const c0 = g.relicNextCost();
  g.save.cores = 5000;
  const d1 = g.startRelicDraft();
  eq(d1.ok, true, 'relic: 3택 드래프트 시작');
  eq(d1.choices.length, 3, 'relic: 3장 선택지 제시');
  const id = d1.choices[0].id;
  const p1 = g.pickRelicDraft(id);
  eq(g.relicCopies(id), 1, 'relic: 1장 보유');
  eq(g.relicLevel(id), 1, 'relic: 1장 = Lv.1');
  eq(p1.leveledUp, false, 'relic: P1-5 첫 획득(0→1)은 승급(leveledUp)으로 표시하지 않음');
  ok(g.relicNextCost() > c0, 'relic: 뽑기 비용 점진적 상승', `${c0} → ${g.relicNextCost()}`);

  // 2장→3장(Lv.1→Lv.2)일 때만 leveledUp === true!
  g.save.relicCopies[id] = 2;
  g.save.relicDraft = [id];
  const p3 = g.pickRelicDraft(id);
  eq(p3.leveledUp, true, 'relic: P1-5 중복 누적(Lv.1→Lv.2) 시 leveledUp=true');

  // 중복 누적 레벨업(3장 = Lv.2, 6장 = Lv.3) 및 디메리트 발동 검증!
  g.save.relicCopies.hourglass = 3;
  g.save.equipped = ['hourglass'];
  g.resetStats();
  eq(g.relicLevel('hourglass'), 2, 'relic: 누적 3장 = Lv.2 승급');
  ok(g.stats.timePenalty > 0, 'relic: Lv.2 승급 시 하이리스크 디메리트(초기 시간 감소) 실제 적용');
  ok(g.stats.relicFlags.weakTime > 0.7, 'relic: Lv.2 핵심 특수 효과 강화 확인');

  g.save.relicCopies.hourglass = 6;
  eq(g.relicLevel('hourglass'), 3, 'relic: 누적 6장 = Lv.3 승급');

  const slots0 = relicSlots(g.save);
  eq(g.expandRelicSlot().ok, true, 'relic: 슬롯 확장 성공');
  eq(relicSlots(g.save), slots0 + 1, 'relic: 장착 슬롯 +1');
}

// ══════════════════════════════════ 8. P0-4 무한 환생 파밍 차단 · P0-5 환생 상태 초기화 · 3갈래 패시브
{
  const g = mk();
  eq(g.canRebirth(), false, 'rebirth: 10R 미만 환생 불가');
  g.save.best.round = 10;
  g.save.cycleBestRound = 10;
  g.gold = 500; g.save.gold = 500;
  g.buyStar('power');
  eq(g.canRebirth(), true, 'rebirth: 현 환생 주기 10R 돌파 시 환생 가능');

  // P0-5: 시련 도중 환생 차단!
  g.startTrial('trial10');
  eq(g.canRebirth(), false, 'rebirth: P0-5 승급 시련 도중 환생 차단');
  eq(g.rebirth(), null, 'rebirth: P0-5 시련 중 rebirth() null 반환');

  // P0-5: 일반 런 중 환생 시 mode='title', timeLeft=timeMax, damage=0 완전 초기화!
  g.startRun();
  g.damage = 9999; g.timeLeft = 1.5;
  const p10 = prestigeGain(10);
  const p25 = prestigeGain(25);
  ok(p25 > p10 * 10, 'rebirth: 도달 라운드가 높을수록 환생 포인트 기하급수 증가', `R10=${p10}, R25=${p25}`);

  const coresBefore = g.save.cores = 42;
  const rb = g.rebirth();
  ok(!!rb && rb.gained === p10, 'rebirth: 환생 포인트 지급');
  eq(g.mode, 'title', 'rebirth: P0-5 환생 직후 mode=title 완전 초기화');
  eq(g.damage, 0, 'rebirth: P0-5 환생 직후 damage=0 초기화');
  near(g.timeLeft, g.timeMax, 0.01, 'rebirth: P0-5 환생 직후 timeLeft=timeMax 초기화');
  eq(g.save.cycleBestRound, 0, 'rebirth: P0-4 환생 직후 cycleBestRound=0 리셋');
  eq(g.canRebirth(), false, 'rebirth: P0-4 직후 연속 재환생 무한 파밍 완전 차단');
  eq(g.rebirth(), null, 'rebirth: P0-4 2연속 rebirth() 차단');
  eq(g.save.prestige, p10, 'rebirth: 별도 재화 save.prestige 적립');
  eq(g.save.cores, coresBefore, 'rebirth: 유물 코어와 완전 분리(보존)');
  eq(g.starLevel('power'), 0, 'rebirth: 기본 스킬 트리 초기화');
  eq(g.round, 1, 'rebirth: 현재 라운드 1R 초기화');

  // 1-B 3갈래 패시브 특성 트리 검증
  eq(PRESTIGE_BRANCHES.length, 3, 'rebirth: 3갈래(검성/광전사/탐욕)');
  g.save.prestige = 500;
  eq(g.buyPrestigeTrait('ss_weak'), false, 'rebirth: 선행 특성 미달 차단');
  eq(g.buyPrestigeTrait('ss_rune'), true, 'rebirth: [검성] 1단계 특성 습득');
  eq(g.buyPrestigeTrait('ss_weak'), true, 'rebirth: [검성] 2단계 특성 해금·습득');
  eq(g.buyPrestigeTrait('bz_cd'), true, 'rebirth: [광전사] 쿨타임 가속 습득');
  eq(g.buyPrestigeTrait('gr_gold'), true, 'rebirth: [탐욕] 골드·시작 골드 습득');
  ok(g.stats.runeMul > 1.2 && g.stats.slashCdMul < 0.95 && g.stats.goldMul > 1.2, 'rebirth: 3갈래 패시브 스탯 즉시 반영');
}

// ══════════════════════════════════ 9. P0-3 풀강 계정 시련 4종 전부 여유(60%+) 클리어 · P2-11 순차 강제 · P2-13 TRIALS.hp
{
  const g = mk({ rng: NO_CRIT });
  eq(TRIALS.length, 4, 'trial: 10R/20R/30R/40R 4개 승급 시련');
  eq(maxUnlockedRound(g.save), 10, 'trial: 초기 개방 상한 10R');
  eq(runeSkillUnlocked('star', g.save), true, 'trial: 별 문양 기본 해금');
  eq(runeSkillUnlocked('lightning', g.save), false, 'trial: 번개 문양은 10R 시련 전 잠김');

  // P2-11: best.round가 30이어도 trial10을 안 깨면 trial20 도전 불가!
  g.save.best.round = 30;
  eq(trialCanChallenge(TRIAL_BY_ID.trial20, g.save), false, 'trial: P2-11 trial10 미클리어 시 trial20 순차 도전 차단');
  eq(g.startTrial('trial20').ok, false, 'trial: P2-11 startTrial(trial20) 선행 시련 미완료 차단');

  // P2-13: 시련 보스 HP가 TRIALS[].hp 정의를 직접 사용하는지 검증
  const st10 = g.startTrial('trial10');
  eq(st10.ok, true, 'trial: 10R 승급 시련 도전 가능');
  eq(g.target.maxHp, TRIAL_BY_ID.trial10.hp, 'trial: P2-13 TRIALS.hp 직접 사용 확인');
  ok(g.target.shield > 0, 'trial: 승급 보스 보호막 전개');

  // 승급 보스 격파 → 2챕터(R20 상한) + 번개 문양 정식 해금!
  g.applyDamage(g.target.maxHp * 3, { source: 'slash', heavy: true, final: true });
  ok(g.save.trialsCleared.includes('trial10'), 'trial: 10R 승급 시련 1회성 클리어 기록');
  eq(maxUnlockedRound(g.save), 20, 'trial: 클리어 후 2챕터(R20) 개방');
  eq(runeSkillUnlocked('lightning', g.save), true, 'trial: 클리어 후 뇌전 연쇄참 문양 정식 해금');
  eq(g.startTrial('trial10').ok, false, 'trial: 1회성 시험이므로 재도전 차단');
  eq(trialCanChallenge(TRIAL_BY_ID.trial20, g.save), true, 'trial: P2-11 trial10 클리어 후 trial20 도전 해금');

  // P0-3 핵심 기준: 유물 미착용 풀강 계정(기본 트리 MAX + 환생 특성 MAX)이 10/20/30/40R 시련 모두 잔여시간 60%+로 여유 클리어!
  const gMax = mk({ rng: mulberry32(777) });
  for (const n of STARS) gMax.save.stars[n.id] = n.max;
  for (const t of PRESTIGE_TRAITS) gMax.save.prestigeTraits[t.id] = t.max;
  gMax.save.best.round = 45;
  gMax.save.equipped = []; // 유물 0개!
  gMax.resetStats();

  for (const tr of TRIALS) {
    const startRes = gMax.startTrial(tr.id);
    ok(startRes.ok, `P0-3: 풀강(유물0) ${tr.id} 진입`);
    gMax.bannerHold = 0;
    let simT = 0;
    while (simT < tr.timeLimit + 2 && gMax.mode !== 'results') {
      if (gMax.mode === 'run') {
        for (const sk of [...RUNE_SKILLS].reverse()) {
          if (gMax.canArmSkill(sk.id)) {
            gMax.castRuneSkill(sk.id, []);
            break;
          }
        }
        if (gMax.slashCd <= 0) centerSlash(gMax);
      }
      gMax.update(1 / 30);
      gMax.drainEvents();
      simT += 1 / 30;
    }
    const cleared = gMax.save.trialsCleared.includes(tr.id);
    const remainRatio = gMax.timeLeft / gMax.timeMax;
    ok(cleared, `P0-3: 풀강(유물0) ${tr.id} 클리어`, `hpLeft=${gMax.target.hp}, tLeft=${gMax.timeLeft.toFixed(2)}s`);
    ok(remainRatio >= 0.60, `P0-3: 풀강(유물0) ${tr.id} 잔여시간 60%+ 여유 클리어`, `remain=${(remainRatio * 100).toFixed(1)}% (${gMax.timeLeft.toFixed(1)}s/${gMax.timeMax.toFixed(1)}s)`);
  }

  // P0-3 역검증: 무강화 계정은 trial30/40 절대 통과 불가!
  const gWeak = mk({ rng: NO_CRIT });
  gWeak.save.best.round = 40;
  gWeak.save.trialsCleared = ['trial10', 'trial20'];
  gWeak.startTrial('trial30');
  gWeak.bannerHold = 0;
  for (let i = 0; i < 900 && gWeak.mode !== 'results'; i++) {
    if (gWeak.slashCd <= 0) centerSlash(gWeak);
    gWeak.update(1 / 30);
    gWeak.drainEvents();
  }
  eq(gWeak.save.trialsCleared.includes('trial30'), false, 'P0-3: 무강화 계정은 30R 승급 시련 통과 불가(변별력 유지)');

  // 3D 암석 시드 변형 보존 확인
  const m1 = buildMesh('rock', 111, mulberry32(11));
  const m2 = buildMesh('rock', 222, mulberry32(22));
  let diff = 0;
  for (let i = 0; i < m1.verts.length; i++) if (Math.abs(m1.verts[i][1] - m2.verts[i][1]) > 1e-6) diff++;
  ok(diff > m1.verts.length * 0.5, 'solid: 3D 시드 프로시저럴 조형 보존');
}

// ══════════════════════════════════ 결과
const total = pass + fails.length;
console.log('');
console.log('═══ MONOLITH BREAKER · QA (v7) ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
