// MONOLITH BREAKER — QA (v6 · 이슈 #2 2차 전면 개편)
//
//   node test/qa.mjs

import {
  BASE, HP, CHAPTERS, TIERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, maxUnlockedRound,
  STARS, STAR_BY_ID, starCost, starUnlocked, starReqText,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked, prestigeGain,
  TABS, tabState, SAVE_KEY, CACHE, VERSION,
  targetMaxHp, bossValue, coreGain, runTimeMax, isWallRound, tierForRound, chapterForRound, specialBossSpec,
  createSave, normalizeSave, serializableSave, loadSaveFrom, fmt, mulberry32,
} from '../src/config.js?v=20261203v6';
import { buildMesh } from '../src/solid.js?v=20261203v6';
import { MonolithBreaker, chordInfo, recognizeGesture } from '../src/game.js?v=20261203v6';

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

// ══════════════════════════════════ 1. 세이브 스키마 & 8초 시작 · 캐시 버전
{
  const s = createSave();
  eq(s.v, 2, 'save: 버전 2 호환');
  eq(SAVE_KEY, 'ssmonolith.steam.v2', 'save: 저장 키 유지');
  eq(CACHE, '20261203v6', 'save: 캐시버스터 20261203v6');
  eq(VERSION, '6.0.0', 'save: 버전 6.0.0');
  eq(s.prestige, 0, 'save: 환생 포인트 별도 재화 0 시작');
  eq(s.cores, 0, 'save: 코어 0 시작');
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

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const g = mk({ storage: mem });
  g.save.prestige = 77;
  g.saveGame();
  eq(loadSaveFrom(mem).prestige, 77, 'save: localStorage 왕복');
  ok(serializableSave(s).includes('"prestige":0'), 'save: 직렬화에 prestige 포함');
}

// ══════════════════════════════════ 2. 비선형 보스 HP · 5챕터 배경 특수효과 · 10R 특수 보스
{
  let mono = true;
  for (let r = 2; r <= 55; r++) if (targetMaxHp(r) <= targetMaxHp(r - 1)) mono = false;
  ok(mono, 'hp: R1~55 단조 증가');
  const ratioEarly = targetMaxHp(5) / targetMaxHp(1);
  const ratioMid = targetMaxHp(20) / targetMaxHp(10);
  ok(ratioMid > ratioEarly * 3, 'hp: 선형이 아닌 비선형 가속 곡선', `mid=${ratioMid.toFixed(1)} vs early=${ratioEarly.toFixed(1)}`);
  ok(targetMaxHp(10) > targetMaxHp(9) * 1.8, 'hp: 10R 특수 보스 체력 급등');
  eq(isWallRound(10), true, 'boss: 10R 특수 보스');
  eq(isWallRound(20), true, 'boss: 20R 특수 보스');
  ok(!!specialBossSpec(10) && !!specialBossSpec(20), 'boss: 10R/20R 특수 스킬 정의');

  eq(CHAPTERS.length, 5, 'chapter: 5단계 배경(밝음→어두움)');
  eq(chapterForRound(1).bg, './assets/bg/bg_01_bright_lab.png', 'chapter: R1~10 밝은 연구소');
  eq(chapterForRound(15).bg, './assets/bg/bg_02_frost_peak.png', 'chapter: R11~20 설산 유적');
  ok(chapterForRound(15).slashCdMul > 1.1, 'chapter: 2챕터 빙결 한기 쿨타임 +15%');
  eq(chapterForRound(25).bg, './assets/bg/bg_03_twilight_ruins.png', 'chapter: R21~30 황혼 신전');
  ok(chapterForRound(25).edgeMul < 0.8, 'chapter: 3챕터 황혼 외곽 피해 추가 감소');
  eq(chapterForRound(35).bg, './assets/bg/bg_04_abyss_forge.png', 'chapter: R31~40 심해 용광로');
  ok(chapterForRound(35).shieldFrac > 0.1, 'chapter: 4챕터 용광로 보스 화염 보호막');
  eq(chapterForRound(45).bg, './assets/bg/bg_05_void_sanctum.png', 'chapter: R41+ 공허 성소');
  ok(chapterForRound(45).timeDrain > 1.1 && chapterForRound(45).sealDrift, 'chapter: 5챕터 시간 왜곡 & 이동 약점');
}

// ══════════════════════════════════ 3. 참격 단일화 · 내부 쿨타임 · 중심 일섬 vs 외곽 스침 vs 약점
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  eq(g.timeMax, 8.0, 'run: 8초 타이머 시작');
  near(g.effectiveSlashCd(), 1.0, 0.001, 'slash: 초기 내부 쿨타임 1.0초');

  g.target.hp = 10000; g.target.maxHp = 10000;
  const iaiDmg = centerSlash(g);
  ok(iaiDmg > 0, 'slash: 중심 관통 일섬 타격 성공', `dmg=${iaiDmg}`);
  eq(g.slashStacks, 1, 'slash: 참격 성공 시 스택 +1');
  ok(g.slashCd > 0.9, 'slash: 내부 쿨타임 1.0초 즉시 발동');

  // 쿨타임 중엔 연속 난사 불가!
  const blocked = centerSlash(g);
  eq(blocked, 0, 'slash: 내부 쿨타임 중 추가 베기 차단');

  // 쿨타임 경과 후 외곽 스침 vs 중심 일섬 비교 (히트스톱 0.08초 포함 1.15초 경과)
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

// ══════════════════════════════════ 4. 드래그 문양 스킬 4종 (제스처 인식기 + 참격 스택 차감)
{
  // 기하 인식기 테스트 (별/번개/X자/원형)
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

  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.target.hp = 50000; g.target.maxHp = 50000;
  eq(g.armSkill('star').ok, false, 'skill: 참격 스택 부족 시 오각성 스킬 활성화 불가');
  g.slashStacks = 5;
  eq(g.armSkill('star').ok, true, 'skill: 참격 스택 5회로 오각성 스킬 조준 성공');
  g.beginGesture(starPts[0].x, starPts[0].y);
  for (let i = 1; i < starPts.length; i++) g.moveGesture(starPts[i].x, starPts[i].y);
  const cast = g.finishGesture();
  eq(cast.ok, true, 'skill: 별 문양 드래그 발동 성공');
  eq(g.slashStacks, 0, 'skill: 발동 시 참격 스택 5회 정확히 차감');
  ok(g.freezeT > 2.0, 'skill: 오각성 폭발 빙결(타이머 정지) 적용');
  ok(cast.dmg > g.power * 4, 'skill: 문양 스킬 고배율 피해 확인', `dmg=${cast.dmg}`);
}

// ══════════════════════════════════ 5. 오버킬 데미지 이월 & 초고속 연쇄 처치
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  // R1 HP=99, R2 HP~141, R3 HP~212 → 총 452. 한 번에 600 데미지를 넣으면 R1, R2, R3까지 3연쇄!
  g.target.hp = 100; g.target.maxHp = 100;
  g.applyDamage(600, { source: 'slash', heavy: true, noCrit: true });
  eq(g.mode, 'break', 'overkill: 1R 처치 직후 break 진입');
  ok(g.overkill && g.overkill.rem >= 500, 'overkill: 잔여 500 데미지 이월 큐 저장', `rem=${g.overkill && g.overkill.rem}`);
  ok(g.breakHold <= 0.13, 'overkill: 고속 연쇄 템포(0.08~0.13초) 적용', `hold=${g.breakHold}`);

  // 0.6초만 진행해도 R1 → R2 → R3 연속으로 썰려 넘어감!
  advance(g, 0.6);
  ok(g.round >= 3, 'overkill: 잔여 데미지로 2R 이상 연속 격파', `round=${g.round}`);
  ok(g.kills >= 2, 'overkill: 연쇄 처치 수 누적', `kills=${g.kills}`);
  ok(g.runMaxOverkill >= 2, 'overkill: 최대 연쇄 기록 저장', `max=${g.runMaxOverkill}`);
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

// ══════════════════════════════════ 7. 유물 (보유 전용 · 3택 · 점진적 가격 · 중복 레벨업 & 디메리트)
{
  const g = mk();
  eq(g.ownedRelicIds().length, 0, 'relic: 초기 보유 유물 0개');
  const c0 = g.relicNextCost();
  g.save.cores = 5000;
  const d1 = g.startRelicDraft();
  eq(d1.ok, true, 'relic: 3택 드래프트 시작');
  eq(d1.choices.length, 3, 'relic: 3장 선택지 제시');
  const id = d1.choices[0].id;
  g.pickRelicDraft(id);
  eq(g.relicCopies(id), 1, 'relic: 1장 보유');
  eq(g.relicLevel(id), 1, 'relic: 1장 = Lv.1');
  ok(g.relicNextCost() > c0, 'relic: 뽑기 비용 점진적 상승', `${c0} → ${g.relicNextCost()}`);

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

// ══════════════════════════════════ 8. 환생 (1-B 3갈래 패시브 특성 트리 + 2-A 10R 자유 환생 + 별도 재화)
{
  const g = mk();
  eq(g.canRebirth(), false, 'rebirth: 10R 미만 환생 불가');
  g.save.best.round = 10;
  g.gold = 500; g.save.gold = 500;
  g.buyStar('power');
  eq(g.canRebirth(), true, 'rebirth: 2-A 10R 돌파 시 자유 환생 가능');

  const p10 = prestigeGain(10);
  const p25 = prestigeGain(25);
  ok(p25 > p10 * 10, 'rebirth: 도달 라운드가 높을수록 환생 포인트 기하급수 증가', `R10=${p10}, R25=${p25}`);

  const coresBefore = g.save.cores = 42;
  const rb = g.rebirth();
  ok(!!rb && rb.gained === p10, 'rebirth: 환생 포인트 지급');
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

// ══════════════════════════════════ 9. 시련 (3-C 1회성 10R/20R/30R/40R 승급 시험)
{
  const g = mk({ rng: NO_CRIT });
  eq(TRIALS.length, 4, 'trial: 10R/20R/30R/40R 4개 승급 시련');
  eq(maxUnlockedRound(g.save), 10, 'trial: 초기 개방 상한 10R');
  eq(runeSkillUnlocked('star', g.save), true, 'trial: 별 문양 기본 해금');
  eq(runeSkillUnlocked('lightning', g.save), false, 'trial: 번개 문양은 10R 시련 전 잠김');

  eq(g.startTrial('trial10').ok, false, 'trial: 10R 미도달 시 도전 불가');
  g.save.best.round = 10;
  const st = g.startTrial('trial10');
  eq(st.ok, true, 'trial: 10R 도달 후 승급 시련 도전 가능');
  ok(g.target.shield > 0, 'trial: 승급 보스 보호막 전개');

  // 승급 보스 격파 → 2챕터(R20 상한) + 번개 문양 정식 해금!
  g.applyDamage(g.target.maxHp * 3, { source: 'slash', heavy: true });
  ok(g.save.trialsCleared.includes('trial10'), 'trial: 10R 승급 시련 1회성 클리어 기록');
  eq(maxUnlockedRound(g.save), 20, 'trial: 클리어 후 2챕터(R20) 개방');
  eq(runeSkillUnlocked('lightning', g.save), true, 'trial: 클리어 후 뇌전 연쇄참 문양 정식 해금');
  eq(g.startTrial('trial10').ok, false, 'trial: 1회성 시험이므로 재도전 차단');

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
console.log('═══ MONOLITH BREAKER · QA (v6) ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
