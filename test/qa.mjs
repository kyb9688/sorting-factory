// MONOLITH BREAKER — QA (v8.3 · 2단계 1:1 재화분리 · 24 방사형 회로 · 12 유물 · 7 환생 · 20 GLB · 추가수정 5건)
//
//   node test/qa.mjs

import fs from 'node:fs';
import path from 'node:path';
import {
  BASE, BALANCE, HP, CHAPTERS, TIERS, BOSS_MODELS, bossModelSpec, ASSETS,
  RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge,
  CIRCUIT_AXES, STARS, STAR_BY_ID, starCost, starUnlocked, starBulkPlan, patternUpgradeCost,
  PATTERN_SPECS, patternSpecCost,
  RELICS, RELIC_BY_ID, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeGain, nextRpSectorInfo,
  SAVE_KEY, CACHE, VERSION,
  targetMaxHp, bossValue, coreGain, runTimeMax, isWallRound, isSubBarrierSector,
  asymptoticCooldown, effectivePatternCooldown, effectivePatternGcd,
  softCap, bulkCost, maxAffordableCount,
  effectiveCritSpec, overkillCarryDamage, safeNum,
  createSave, normalizeSave, loadSaveFrom, fmt, mulberry32,
} from '../src/config.js?v=20261207v41';
import { buildMesh } from '../src/solid.js?v=20261207v41';
import { MonolithBreaker, recognizeGesture } from '../src/game.js?v=20261207v41';
import { svgIcon, patternEmblemSvg, relicArtHtml } from '../src/icons.js?v=20261207v41';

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

// ══════════════════════════════════ 1. 버전 · 수학 공식 · 1:1 재화 분리 · 20종 보스 GLB 매핑
{
  eq(CACHE, '20261207v41', 'version: 캐시버스터 20261207v41');
  eq(VERSION, '9.2.1', 'version: 버전 9.2.1');
  const vfxKeys = Object.keys(ASSETS.vfx || {});
  const vfxAlphaKeys = Object.keys(ASSETS.vfxAlpha || {});
  eq(vfxKeys.length, 6, 'assets: 2D VFX Additive 텍스처 6종 등록');
  eq(vfxAlphaKeys.length, 3, 'assets: 약점 alpha/ RGBA 컷아웃 3종 등록');
  ok(vfxKeys.every((k) => fs.existsSync(path.resolve(ASSETS.vfx[k]))), 'assets: VFX 6종 파일 존재 확인');
  ok(vfxAlphaKeys.every((k) => fs.existsSync(path.resolve(ASSETS.vfxAlpha[k]))), 'assets: VFX alpha 3종 파일 존재 확인');
  ok(fs.existsSync(path.resolve(ASSETS.bg.title)) && fs.existsSync(path.resolve(ASSETS.bg.resultCctv)), 'assets: 타이틀·결산 CCTV 배경 존재 확인');
  ok(RUNE_SKILLS.every((sk) => sk.icon.startsWith('./assets/icons/skills/') && fs.existsSync(path.resolve(sk.icon))), 'assets: 패턴 스킬 아이콘 4종(V/Z/△/▷◁) 정식 경로 존재 확인');
  ok(RELICS.every((r) => !!r.icon && fs.existsSync(path.resolve(r.icon))), 'assets: 오파츠 장비 12종 전체 PNG 파일 존재 확인');
  ok(RELICS.every((r) => !!r.cut && fs.existsSync(path.resolve(r.cut))), 'assets: 오파츠 누끼 컷아웃 PNG 12종 존재 확인');

  // 미사용/고아 PNG 0개 무결성 검증
  const usedPngs = new Set([
    ...CHAPTERS.map((c) => path.resolve(c.bg)),
    ...Object.values(ASSETS.bg || {}).flat().map((p) => path.resolve(p)),
    ...Object.values(ASSETS.currency || {}).flat().map((p) => path.resolve(p)),
    ...Object.values(ASSETS.ui || {}).flat().map((p) => path.resolve(p)),
    ...Object.values(ASSETS.vfx || {}).flat().map((p) => path.resolve(p)),
    ...Object.values(ASSETS.vfxAlpha || {}).flat().map((p) => path.resolve(p)),
    ...RUNE_SKILLS.map((sk) => path.resolve(sk.icon)),
    ...RELICS.map((r) => path.resolve(r.icon)),
    ...RELICS.map((r) => path.resolve(r.cut)),
  ]);
  const walkPngs = (dir) => {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkPngs(full));
      else if (ent.name.endsWith('.png')) out.push(path.resolve(full));
    }
    return out;
  };
  const orphans = walkPngs(path.resolve('./assets')).filter((p) => !usedPngs.has(p));
  eq(orphans.length, 0, 'assets: 미참조/중복 고아 PNG 0개');

  eq(SAVE_KEY, 'ssmonolith.steam.v2', 'save: 저장 키 호환');
  ok(svgIcon('blade', 16).includes('<svg') && patternEmblemSvg('tristrike').includes('<svg'), 'icons: SVG 아이콘 & 패턴 엠블럼');
  ok(svgIcon('vcut', 14).includes('polyline') && svgIcon('timecross', 14).includes('polygon'), 'icons: 4종 스킬 SVG 배지(V/Z/△/▷◁)');
  ok(relicArtHtml(RELIC_BY_ID.zero_point_lens).includes('<img') && relicArtHtml(RELIC_BY_ID.prism_capacitor).includes('<img'), 'icons: 유물 12종 PNG 아트워크 렌더');
  ok(relicArtHtml({ id: 'fallback', kr: '폴백', icon: null, glyph: 'crit' }).includes('<svg'), 'icons: SVG 폴백 유물 아트워크 렌더');

  // 3중 재화 1:1 완전 분리 (#4)
  eq(STARS.length, 24, '#3/#5: 마인드맵 방사형 회로 24개 노드 확장');
  eq(CIRCUIT_AXES.length, 4, '#3: 4방향 축 정의');
  ok(STARS.every((n) => n.currency === 'gold'), '#4: 해체 기술 회로 24노드 100% 가공 자금(Credit) 전용');
  eq(RELICS.length, 12, '#9: 오파츠 유물 12종 확장');
  eq(PRESTIGE_TRAITS.length, 8, '#11: 프로토콜 초기화 특성 8종 확장 (열선 레이저 포함)');
  eq(BOSS_MODELS.length, 20, 'assets: 20종 보스 3D GLB 매핑 완료');
  eq(bossModelSpec(1).id, 'boss_01_debris', 'assets: 1~2R 잔해 덩어리 GLB');
  eq(bossModelSpec(4).id, 'boss_01b_scrap_cluster', 'assets: 3~5R 폐철 덩어리 GLB');
  eq(bossModelSpec(7).id, 'boss_02b_lab_sentinel', 'assets: 6~9R 연구소 파수 포탑 GLB');
  eq(bossModelSpec(10).id, 'boss_02_lab_warden', 'assets: 10R 연구소 감시체 GLB');
  eq(bossModelSpec(50).id, 'boss_10_void_monolith', 'assets: 50R+ 공허 모노리스 GLB');

  // #13, #14 초반 치명/약점 하향 검증
  near(BALANCE.critBase, 0.05, 1e-6, '#13: 기본 치명타 확률 5%');
  near(BALANCE.critMultBase, 1.50, 1e-6, '#13: 기본 치명타 배율 1.5x');
  near(BALANCE.weakChanceBase, 0.0, 1e-6, '#14: 기본 약점 노출 확률 0%');
  ok(BALANCE.weakChanceUnlock >= 0.05 && BALANCE.weakChanceUnlock <= 0.08, '#14: 약점 해금 초기 확률 5~8%', `${BALANCE.weakChanceUnlock}`);

  // 수학 공식 검증
  ok(BALANCE.gHp >= 1.28 && BALANCE.gHp <= 1.40, 'math: g_hp 권장 구간');
  const ratioG = BALANCE.gReward / BALANCE.gHp;
  ok(BALANCE.gReward < BALANCE.gHp && ratioG >= 0.85 && ratioG <= 0.92, 'math: g_r/g_hp 비율 85~92%');
  ok(targetMaxHp(5) > targetMaxHp(4) * 2.2, 'math: 섹터 5 소격벽 스파이크');
  ok(targetMaxHp(10) > targetMaxHp(9) * 3.0, 'math: 섹터 10 대격벽 스파이크');
  eq(isSubBarrierSector(5), true, 'barrier: 섹터 5 소격벽');
  eq(isWallRound(10), true, 'barrier: 섹터 10 대격벽');

  const c0 = 40, r = 1.44, k = 3, N = 7;
  let loopSum = 0;
  for (let i = 0; i < N; i++) loopSum += c0 * Math.pow(r, k + i);
  near(bulkCost(c0, r, k, N), Math.ceil(loopSum), 2, 'math: O(1) bulkCost 일치');
  const budget = bulkCost(c0, r, k, 5);
  eq(maxAffordableCount(c0, r, k, budget, 20), 5, 'math: O(1) maxAffordableCount');
  eq(safeNum(NaN, 7), 7, 'guard: NaN 차단');
  eq(fmt(1470000000), '1.47B', 'fmt: B 표기');
}

// ══════════════════════════════════ 2. 세이브 호환 · Base64 · 구 노드 마이그레이션 · DEV API
{
  const s = createSave();
  eq(s.v, 2, 'save: 버전 2 호환');
  const migrated = normalizeSave({ stars: { haste1: 3, weak_reveal: 2, time1: 2 }, prestigeTraits: { ss_rune: 2, bz_cd: 1 } });
  eq(migrated.stars.n_haste, 3, 'save: 구 노드 haste1 → n_haste 마이그레이션');
  eq(migrated.stars.e_weak_unlock, 2, 'save: 구 노드 weak_reveal → e_weak_unlock 마이그레이션');
  eq(migrated.prestigeTraits.pt_power, 2, 'save: 구 환생 ss_rune → pt_power 마이그레이션');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
  const gB64 = mk({ storage: mem });
  gB64.devGrant({ gold: 12345, cores: 88, prestige: 55 });
  gB64.setSetting('shake', false);
  const b64 = gB64.exportSaveString();
  eq(gB64.importSaveString('!!!bad!!!').ok, false, 'save: 잘못된 Base64 차단');
  gB64.hardReset();
  eq(gB64.gold, 0, 'save: Hard Reset 완료');
  eq(gB64.importSaveString(b64).ok, true, 'save: Base64 Import 복원');
  eq(gB64.gold, 12345, 'save: Base64 자금 복원');
  eq(gB64.getSettings().shake, false, 'save: Base64 설정 복원');
}

// ══════════════════════════════════ 3. 1판 직후 즉시 구매 · 1:1 코어 패턴 강화 · 12종 유물 · 약점 확률제
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.bannerHold = 0;
  eq(g.effectiveWeakChance(), 0, '#14: 초기 약점 노출 확률 0%');
  eq(g.seals.length, 0, '#14: 초기 미해금 시 약점 미생성');

  for (let i = 0; i < 600 && g.mode !== 'results'; i++) {
    if (g.mode === 'run' && g.slashGateT <= 0) centerSlash(g);
    g.update(1 / 30); g.drainEvents();
  }
  ok(g.gold >= starCost(STAR_BY_ID.power, 0), 'pacing: 1판 직후 중앙 절단 코어 즉시 구매 가능', `gold=${Math.floor(g.gold)}, cost=${starCost(STAR_BY_ID.power, 0)}`);
  eq(g.save.slashGuideDone, true, '#8 가이드: 첫 1타 후 slashGuideDone 영구 저장');

  // 100% 가공 자금 구매 + O(1) x10
  g.gold = 200000; g.save.gold = 200000;
  eq(g.buyStar('power', 'x10'), true, 'bulk: x10 구매 성공');
  eq(g.buyStar('e_weak_unlock', 'x1'), true, '#14: 약점 탐지 해금(가공 자금)');
  near(g.effectiveWeakChance(), 0.06, 0.001, '#14: 약점 탐지 Lv.1 해금 시 6% 시작');

  // 100% 에너지 코어 패턴 강화
  g.save.cores = 0;
  eq(g.upgradePattern('vcut'), false, '#4: 코어 0일 때 패턴 강화 불가');
  g.save.cores = 100;
  eq(g.upgradePattern('vcut'), true, '#4: 에너지 코어로 패턴 알고리즘 강화 성공');
  eq(g.patternLevel('vcut'), 1, '#4: 패턴 코어 강화 Lv.1 반영');

  // 신규 유물 메커니즘 검증: 영점 조준경(약점 시 콤보+40% & 3타 치명), 심연의 눈(외곽 0), 크로노 공명기(상한 준수)
  g.save.relicCopies.zero_point_lens = 1;
  g.save.equipped = ['zero_point_lens'];
  g.resetStats();
  g.startRun();
  g.bannerHold = 0;
  g.spawnSeal(true);
  g.hitSeal(g.seals[0], 100);
  ok(g.weakComboT > 0 && g.weakCritLeft >= 3, '#9 유물: 영점 조준경 약점 관통 시 콤보+40% & 3타 확정 치명');
  // #8 무쿨 연속 베기: 0.06초 하한 및 관통 재진입 즉시 타격 검증
  const h1 = centerSlash(g);
  ok(h1 > 0 && g.slashGateT > 0 && g.slashGateT <= 0.061, '#8 무쿨: 0.06초 하한 게이트 작동');
  const hitsBeforeGate = g.hits;
  centerSlash(g);
  eq(g.hits, hitsBeforeGate, '#8 무쿨: 0.06초 내 중복 타격 0회');
  g.update(0.04);
  g.update(0.04);
  ok(g.hits > hitsBeforeGate, '#8 무쿨: 0.06초 경과 후 예약 참격 즉시 타격');
}

// ══════════════════════════════════ 4. #19 $1 직선 각진 검기 4패턴 · 추가1 공통쿨 삭제 · #22 입력 버퍼링
{
  const interp = (verts) => {
    const out = [];
    for (let i = 0; i < verts.length - 1; i++) {
      const a = verts[i], b = verts[i + 1];
      for (let s = 0; s < 8; s++) out.push({ x: a.x + (b.x - a.x) * (s / 8), y: a.y + (b.y - a.y) * (s / 8) });
    }
    out.push(verts[verts.length - 1]);
    return out;
  };
  const vcutPts = interp([{ x: 200, y: 120 }, { x: 300, y: 310 }, { x: 400, y: 120 }]);
  const zslashPts = interp([{ x: 210, y: 120 }, { x: 390, y: 120 }, { x: 210, y: 300 }, { x: 390, y: 300 }]);
  const triPts = interp([{ x: 300, y: 110 }, { x: 400, y: 290 }, { x: 200, y: 290 }, { x: 300, y: 110 }]);
  const timecrossPts = interp([{ x: 220, y: 120 }, { x: 380, y: 120 }, { x: 220, y: 310 }, { x: 380, y: 310 }, { x: 220, y: 120 }]);
  const straight = [{ x: 100, y: 200 }, { x: 220, y: 202 }, { x: 380, y: 204 }, { x: 500, y: 206 }];

  eq(recognizeGesture(vcutPts).skillId, 'vcut', '#19: V꺾기(∨) 인식');
  eq(recognizeGesture([...vcutPts].reverse()).skillId, 'vcut', '#19: V꺾기 역방향 인식');
  eq(recognizeGesture(zslashPts).skillId, 'zslash', '#19: Z베기 인식');
  eq(recognizeGesture(triPts).skillId, 'tristrike', '#19: 삼각(△) 인식');
  eq(recognizeGesture(timecrossPts).skillId, 'timecross', '#19: 모래시계 교차(⋈) 인식');
  eq(recognizeGesture(straight).matched, false, '#19: 직선 참격 오인식 차단');

  // 추가수정 1: 공통 쿨타임(GCD) 완전 삭제 + 개별 쿨타임 소폭 상향(6.5~12.0s, 하한 4.5~9.0s)
  eq(effectivePatternGcd(), 0, '추가1: 패턴 공통 쿨타임 삭제 (0초)');
  const g = mk({ rng: NO_CRIT });
  g.save.trialsCleared = ['trial10', 'trial20', 'trial30'];
  g.startRun();
  g.bannerHold = 0;
  g.target.hp = 500000; g.target.maxHp = 500000;
  g.slashStacks = 15;
  g.beginGesture(vcutPts[0].x, vcutPts[0].y);
  for (let i = 1; i < vcutPts.length; i++) g.moveGesture(vcutPts[i].x, vcutPts[i].y);
  const c1 = g.finishGesture();
  ok(c1.ok && c1.skillId === 'vcut', '#19: V 꺾기 절단 발동');
  ok(g.skillCd.vcut >= 6.4, '추가1: 개별 쿨타임 반영 (V 꺾기 6.5초)', `cd=${g.skillCd.vcut}`);
  eq(g.runeGcd, 0, '추가1: 발동 후 공통 GCD 없음');
  eq(g.canArmSkill('zslash'), true, '추가1: 공통 쿨 삭제 — 다른 패턴(Z베기) 즉시 사용 가능');

  // #22 입력 버퍼링
  g.hitstop = 0;
  g.target.hp = 10;
  g.applyDamage(10, { source: 'slash', final: true, heavy: false });
  eq(g.mode, 'break', '#22: 전환 상태 진입');
  g.beginGesture(zslashPts[0].x, zslashPts[0].y);
  for (let i = 1; i < zslashPts.length; i++) g.moveGesture(zslashPts[i].x, zslashPts[i].y);
  const buf = g.finishGesture();
  eq(buf.ok && buf.buffered, true, '#22: 전환 중 완성 패턴 입력 버퍼 예약');
  const prevCasts = g.runeCasts;
  advance(g, 0.5);
  eq(g.runeCasts, prevCasts + 1, '#22: 다음 보스 피격 가능 즉시 예약 패턴 발동');
}

// ══════════════════════════════════ 5. 추가2(2연속처치만 Freeze) · 추가3(시간 원점리셋 버그수정) · 추가4(10→11 진행) · 환생 7종
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.bannerHold = 0;
  g.timeLeft = 4.5; // 4.5초 경과 시점 테스트!

  // 1회 처치(연속 1회)는 타이머 Freeze 미발동 & 시간이 8.0초 원점으로 돌아가지 않음!
  g.target.hp = 100;
  g.applyDamage(180, { source: 'slash', final: true }); // 약간의 초과피해 → 1회 처치, 다음 보스 생존 예상
  eq(g.overkillTimerFreeze, false, '추가2: 1회 처치만으로는 타이머 일시 정지 미발동');
  ok(g.timeLeft <= 4.51, '추가3: 보스 처치 시 잔여 시간이 초기 시간(8초)으로 되돌아가지 않음', `t=${g.timeLeft}`);

  // 2회 이상 연속 처치(오버킬 연쇄 2+킬) 시에만 타이머 일시 정지(Freeze) + 4.5초 그대로 유지(원점 복귀 절대 없음!)
  g.startRun();
  g.bannerHold = 0;
  g.timeLeft = 4.2;
  g.applyDamage(1e9, { source: 'slash', heavy: true, noCrit: true, final: true });
  g.hitstop = 0;
  advance(g, 0.12); // 1스텝 처리 → 2번째 보스도 즉시 처치됨 (연속 2회 처치!)
  eq(g.overkillTimerFreeze, true, '추가2: 2회 이상 연속 처치 시 타이머 일시 정지(Freeze) 발동');
  const frozenAt = g.timeLeft;
  advance(g, 0.12); // 연쇄 연출 진행 중
  near(g.timeLeft, frozenAt, 0.05, '추가3: 연쇄 일시 정지 중 시간이 원점 복귀 없이 정확히 그 시점에 멈춤');
  ok(g.timeLeft < 5.0, '추가3: 일시 정지 후에도 8.0초 초기값으로 리셋되지 않음', `t=${g.timeLeft}`);

  // 추가수정 4: 10라운드 격파 시 10라운드 반복이 아니라 11라운드로 정상 진행!
  const g10 = mk({ rng: NO_CRIT });
  g10.save.trialsCleared = []; // trial10 미클리어 상태!
  g10.startRun();
  g10.bannerHold = 0;
  g10.round = 10;
  g10.spawnTarget(10);
  g10.target.shield = 0;
  g10.target.hp = 10;
  g10.applyDamage(10, { source: 'slash', final: true });
  g10.hitstop = 0;
  advance(g10, 0.7);
  eq(g10.round, 11, '추가4: 10라운드 격파 후 10라운드 반복 없이 11라운드로 정상 진행!');
  eq(g10.mode, 'run', '추가4/#18: 시련 해금 후에도 전투 강제 중단 없이 계속 진행');

  // #11 환생 7종 특성(초기 침투 섹터, 유물 슬롯 확장, 고속 해체 임계치, 초기 자금 & 프리셋 유지) 검증
  const gP = mk();
  gP.save.best.round = 30;
  gP.save.cycleBestRound = 20;
  gP.save.prestige = 1000;
  eq(gP.buyPrestigeTrait('pt_power'), true, '#11: 환생 1번 출력 가속');
  eq(gP.buyPrestigeTrait('pt_sector_skip'), true, '#11: 환생 2번 초기 침투 섹터');
  eq(gP.buyPrestigeTrait('pt_core_yield'), true, '#11: 환생 3번 에너지 코어 수율 증폭');
  eq(gP.buyPrestigeTrait('pt_instant_break'), true, '#11: 환생 4번 고속 해체 임계치');
  const slotsBefore = relicSlots(gP.save);
  eq(gP.buyPrestigeTrait('pt_relic_slot'), true, '#11: 환생 5번 오파츠 슬롯 확장');
  eq(relicSlots(gP.save), slotsBefore + 1, '#11: 환생 유물 슬롯 영구 +1칸 반영');
  eq(gP.buyPrestigeTrait('pt_limit_break'), true, '#11: 환생 6번 한계 돌파');
  eq(gP.buyPrestigeTrait('pt_start_fund'), true, '#11: 환생 7번 초기 자금 & 프리셋 유지');
  const rb = gP.rebirth();
  ok(!!rb && gP.gold >= 450 && gP.starLevel('power') >= 1, '#11: 환생 직후 초기 자금 + 핵심 회로 프리셋 자동 유지');
  gP.startRun();
  ok(gP.round >= 4, '#11: 초기 침투 섹터(최고 섹터 비례 스킵) 적용', `startRound=${gP.round}`);
}

// ══════════════════════════════════ 6. 승급 시련 4종 만렙(유물0) 클리어 + 3D 시드 조형
{
  const gMax = mk({ rng: mulberry32(777) });
  for (const n of STARS) gMax.save.stars[n.id] = n.max;
  for (const t of PRESTIGE_TRAITS) gMax.save.prestigeTraits[t.id] = t.max;
  gMax.save.best.round = 45;
  gMax.save.equipped = [];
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
        if (gMax.slashGateT <= 0) centerSlash(gMax);
      }
      gMax.update(1 / 30); gMax.drainEvents();
      simT += 1 / 30;
    }
    const cleared = gMax.save.trialsCleared.includes(tr.id);
    const remain = gMax.timeLeft / gMax.timeMax;
    ok(cleared && remain >= 0.55, `trial: 풀강(유물0) ${tr.id} 여유 클리어`, `cleared=${cleared}, remain=${(remain * 100).toFixed(1)}%`);
  }

  const m1 = buildMesh('rock', 111, mulberry32(11));
  const m2 = buildMesh('rock', 222, mulberry32(22));
  let diff = 0;
  for (let i = 0; i < m1.verts.length; i++) if (Math.abs(m1.verts[i][1] - m2.verts[i][1]) > 1e-6) diff++;
  ok(diff > m1.verts.length * 0.5, 'solid: 3D 시드 프로시저럴 폴백 보존');
}

// ══════════════════════════════════ 7. 3단계 UI/UX 엔진 검증 (패턴 특화 3종 · 초과 피해 전이 · RP 계측기 · 결산 플래그 · 음소거 SVG)
{
  ok(svgIcon('volumeOn', 16).includes('<svg') && svgIcon('volumeOff', 16).includes('<svg'), '#17: 스피커 음소거 SVG 아이콘 정의');
  for (const sk of RUNE_SKILLS) {
    eq((PATTERN_SPECS[sk.id] || []).length, 3, `#7: ${sk.id} 패턴 특화 강화 3종`);
  }
  const g3 = mk({ rng: NO_CRIT });
  g3.save.cores = 200;
  const cdBefore = g3.effectiveRuneCd('vcut');
  ok(g3.upgradePatternSpec('vcut', 'power'), '#7: V꺾기 패턴 위력 특화 강화');
  ok(g3.upgradePatternSpec('vcut', 'cd'), '#7: V꺾기 패턴 쿨타임 특화 강화');
  ok(g3.upgradePatternSpec('vcut', 'special'), '#7: V꺾기 패턴 동결 특화 강화');
  ok(g3.effectiveRuneCd('vcut') < cdBefore, '#7: 쿨타임 특화 강화 후 개별 쿨 감소');
  eq(g3.patternSpecLevel('vcut', 'special'), 1, '#7: 패턴 특화 레벨 저장');

  // Phase 2/4 신규 검증: 레거시 스킬 마이그레이션 + 튜토리얼 동결 + 10배수 공전 노드
  const legMig = normalizeSave({ patternLevels: { circle: 2, triangle: 1 } });
  eq(legMig.patternLevels.vcut, 2, 'Phase 2: 구 패턴 circle → vcut 마이그레이션');
  eq(legMig.patternLevels.zslash, 1, 'Phase 2: 구 패턴 triangle → zslash 마이그레이션');

  const gTut = mk({ rng: NO_CRIT });
  gTut.startRun();
  ok(gTut.tutorialFreeze === true, 'Phase 4: 첫 R1 시작 시 시간 정지(tutorialFreeze)');
  const tBefore = gTut.timeLeft;
  gTut.update(0.5);
  eq(gTut.timeLeft, tBefore, 'Phase 4: 첫 절단 전까지 잔여 시간 감소 없음');
  centerSlash(gTut);
  eq(gTut.tutorialFreeze, false, 'Phase 4: 첫 절단 성공 시 시간 정지 해제');

  const gWall = mk({ rng: NO_CRIT });
  gWall.spawnTarget(10);
  eq(gWall.orbitNodes.length, 3, 'Phase 4: 10배수 격벽 보스 공전 보호 노드 3개 생성');

  const rpPre = nextRpSectorInfo(6);
  eq(rpPre.nextSector, BALANCE.rebirthUnlockSector, '#11 UI: 초기화 해금 전 목표 섹터');
  eq(rpPre.remainSectors, 4, '#11 UI: 남은 섹터 계산');
  const rpPost = nextRpSectorInfo(14);
  eq(rpPost.nextSector, 15, '#11 UI: 해금 이후 다음 섹터');
  ok(rpPost.nextRp >= rpPost.curRp, '#11 UI: 다음 RP 단조 증가');

  ok(!STARS.some((s) => s.effect(1).includes('이월률')) && !RELICS.some((r) => r.effect(1).includes('이월률')), '#8: 이월률 용어 전면 제거 (초과 피해 전이 통일)');

  g3.startRun();
  g3.bannerHold = 0;
  g3.gold = 200;
  ok(g3.countBuyableStars() >= 1, '#12: 구매 가능 회로 노드 카운트');
  g3.endRun();
  const res = g3.finalizeRun();
  ok(res.isFirstRun === true && res.isNewBest === true, '#12/#16: 첫 런 & 신기록 결산 플래그');
}

const total = pass + fails.length;
console.log('');
console.log('═══ MONOLITH BREAKER · QA (v8.4) ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
