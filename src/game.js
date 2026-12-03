// MONOLITH BREAKER — 코어 게임 엔진 (v6 · 이슈 #2 2차 전면 개편)
//
// · 참격 단일화 + 내부 쿨타임(초기 1.0초 → 업그레이드로 단축) + 중심 일섬 / 외곽 스침 / 약점 적중 차등
// · 드래그 문양 스킬 4종(☆ 별 / ⚡ 번개 / ✕ 십자 / ○ 원형) — 참격 스택 차감 & 제스처 인식기
// · 오버킬 데미지 이월 & 초고속 연쇄 처치(0.08~0.12초 템포)
// · 8초 런 타이머 · 비선형 보스 HP · 5챕터 배경 특수효과 · 10R 단위 특수 스킬 보스
// · 1회성 승급 시련 보스(10R/20R/30R/40R) · 유물 중복 레벨업+디메리트 · 환생 3갈래 패시브 특성 트리

import {
  BASE, TIERS, CHAPTERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, maxUnlockedRound, nextPendingTrial,
  STARS, STAR_BY_ID, starCost, starUnlocked,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked, prestigeGain,
  TABS, tabState, targetMaxHp, bossValue, coreGain, runTimeMax,
  isWallRound, tierForRound, chapterForRound, specialBossSpec,
  createSave, loadSaveFrom, saveTo, clamp, mulberry32, freshMilestones, bossSilhouette,
} from './config.js?v=20261203v6';

const TAU = Math.PI * 2;
const HITSTOP = 0.042;

// ───────────────────────────────────────────────────────────── 선분-타원 교차 + 중심 거리(외곽 스침 판정)
export function chordInfo(cx, cy, rx, ry, x1, y1, x2, y2) {
  const ax = (x1 - cx) / rx, ay = (y1 - cy) / ry;
  const bx = (x2 - cx) / rx, by = (y2 - cy) / ry;
  const dx = bx - ax, dy = by - ay;
  const A = dx * dx + dy * dy;
  if (A < 1e-6) return { hit: false };
  const B = 2 * (ax * dx + ay * dy);
  const C = ax * ax + ay * ay - 1;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return { hit: false };
  const s = Math.sqrt(disc);
  const t1 = (-B - s) / (2 * A);
  const t2 = (-B + s) / (2 * A);
  const a = Math.max(0, Math.min(1, t1));
  const b = Math.max(0, Math.min(1, t2));
  if (b <= a) return { hit: false };
  const ix1 = x1 + (x2 - x1) * a, iy1 = y1 + (y2 - y1) * a;
  const ix2 = x1 + (x2 - x1) * b, iy2 = y1 + (y2 - y1) * b;
  const inside1 = ax * ax + ay * ay < 1;
  const inside2 = bx * bx + by * by < 1;
  const through = !inside1 && !inside2 && t1 > 0 && t2 < 1;
  const chord = Math.hypot(ix2 - ix1, iy2 - iy1);
  const mx = (ix1 + ix2) / 2, my = (iy1 + iy2) / 2;
  // 타원 중심으로부터 절단선 중점까지의 정규화 거리 (0 = 정중앙, 1 = 최외곽 모서리)
  const centerDist = Math.hypot((mx - cx) / rx, (my - cy) / ry);
  return {
    hit: true, through, inside1, inside2,
    ix1, iy1, ix2, iy2, mx, my, chord, centerDist,
    frac: clamp(chord / (2 * Math.min(rx, ry)), 0, 1.4),
  };
}

// ───────────────────────────────────────────────────────────── 드래그 문양 제스처 인식기 (관대하고 쾌적한 기하 판정)
// 별(☆): 방향 급전환(>=3회) 또는 충분한 다각 경로
// 번개(⚡): 지그재그 꺾임(>=2회) + 세로/대각 전개
// X자(✕): 2회 이상 교차/급반전 대각선 또는 V/X 궤적
// 원형(○): 누적 회전각 >= 210° 또는 시작점 근접 회귀
export function recognizeGesture(pts, targetSkillId = null) {
  if (!Array.isArray(pts) || pts.length < 4) return { matched: false, reason: 'short' };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let totalLen = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) totalLen += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
  }
  const bw = maxX - minX, bh = maxY - minY;
  const diag = Math.hypot(bw, bh);
  if (totalLen < 110 || diag < 45) return { matched: false, reason: 'too_small', totalLen, diag };

  // 방향 급전환(코너) 횟수 및 누적 회전각 계산 (다운샘플링 18px)
  const simp = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = simp[simp.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= 18) simp.push(pts[i]);
  }
  if (simp[simp.length - 1] !== pts[pts.length - 1]) simp.push(pts[pts.length - 1]);

  let turns = 0;
  let sharpTurns = 0;
  let totalAngle = 0;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  let sweep = 0;
  for (let i = 1; i < simp.length; i++) {
    const a0 = Math.atan2(simp[i - 1].y - cy, simp[i - 1].x - cx);
    const a1 = Math.atan2(simp[i].y - cy, simp[i].x - cx);
    let da = a1 - a0;
    while (da > Math.PI) da -= TAU;
    while (da < -Math.PI) da += TAU;
    sweep += da;
  }
  for (let i = 1; i < simp.length - 1; i++) {
    const v1x = simp[i].x - simp[i - 1].x, v1y = simp[i].y - simp[i - 1].y;
    const v2x = simp[i + 1].x - simp[i].x, v2y = simp[i + 1].y - simp[i].y;
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    if (l1 < 8 || l2 < 8) continue;
    const dot = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
    const ang = Math.acos(dot);
    totalAngle += ang;
    if (ang > 0.72) turns++;
    if (ang > 1.35) sharpTurns++;
  }

  // 자가 교차 횟수
  let intersections = 0;
  const segInter = (a, b, c, d) => {
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  };
  for (let i = 0; i < simp.length - 3; i++) {
    for (let j = i + 2; j < simp.length - 1; j++) {
      if (segInter(simp[i], simp[i + 1], simp[j], simp[j + 1])) intersections++;
    }
  }

  const endDist = Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
  const closedRatio = endDist / Math.max(1, diag);
  const absSweepDeg = Math.abs(sweep) * (180 / Math.PI);

  // 지정 스킬이 조준(armed)되어 있으면 해당 문양 판정을 직관적이고 관대하게 통과
  if (targetSkillId === 'star') {
    const ok = turns >= 3 || intersections >= 1 || (totalLen > diag * 1.9 && turns >= 2);
    return { matched: ok, skillId: 'star', turns, intersections, totalLen };
  }
  if (targetSkillId === 'lightning') {
    const ok = turns >= 2 || sharpTurns >= 1 || (totalLen > diag * 1.25 && turns >= 1);
    return { matched: ok, skillId: 'lightning', turns, sharpTurns, totalLen };
  }
  if (targetSkillId === 'cross') {
    const ok = intersections >= 1 || sharpTurns >= 1 || (turns >= 2 && totalLen > diag * 1.35);
    return { matched: ok, skillId: 'cross', intersections, sharpTurns, totalLen };
  }
  if (targetSkillId === 'circle') {
    const ok = absSweepDeg >= 200 || (closedRatio < 0.55 && totalLen > diag * 2.1);
    return { matched: ok, skillId: 'circle', absSweepDeg, closedRatio, totalLen };
  }

  // 자유 그리기 자동 판별 우선순위
  if (absSweepDeg >= 260 && intersections === 0 && closedRatio < 0.5) return { matched: true, skillId: 'circle' };
  if (intersections >= 2 || turns >= 4) return { matched: true, skillId: 'star' };
  if (intersections >= 1 && sharpTurns >= 1) return { matched: true, skillId: 'cross' };
  if (turns >= 2) return { matched: true, skillId: 'lightning' };
  return { matched: false, reason: 'no_match' };
}

// ───────────────────────────────────────────────────────────── 메인 게임 클래스
export class MonolithBreaker {
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.storage = opts.storage === undefined ? null : opts.storage;
    this.save = opts.save ? opts.save : loadSaveFrom(this.storage);
    this.devSession = false;

    this.mode = 'title';       // 'title' | 'run' | 'break' | 'ending' | 'results'
    this.paused = false;
    this.round = 1;
    this.activeTrial = null;   // 3-C 승급 시련 진행 중이면 해당 TRIAL 객체

    this.gold = this.save.gold || 0;
    this.stars = { ...(this.save.stars || {}) };
    this.timeLeft = BASE.runTime;
    this.timeMax = BASE.runTime;
    this.freezeT = 0;          // 오각성 폭발 빙결(타이머·보스 패턴 정지)
    this.runTime = 0;
    this.damage = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.kills = 0;
    this.hits = 0;
    this.crits = 0;
    this.weakHits = 0;
    this.runeCasts = 0;
    this.runMaxOverkill = 0;
    this.hitstop = 0;
    this.breakHold = 0;
    this.endHold = 0;

    // 참격 단일화 & 스택 & 문양 스킬
    this.slashCd = 0;          // 남은 참격 내부 쿨타임
    this.slashCdLast = BASE.slashCd;
    this.slashStacks = 0;      // 누적 참격 횟수 (문양 스킬 소모)
    this.slashHitCounter = 0;  // 흑요석 심장(4회 폭발) 카운터
    this.armedSkill = null;    // 현재 선택(그리기 대기) 중인 문양 스킬 id
    this.skillCd = { star: 0, lightning: 0, cross: 0, circle: 0 };
    this.gesturePts = [];      // 화면에 그려지는 드래그 궤적 잔상
    this.gestureActive = false;

    // 오버킬 이월 큐
    this.overkill = null;      // { rem, chain, x1, y1, x2, y2, skillId }
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;

    this.pointer = { x: 0, y: 0 };
    this.stroke = null;
    this.seals = [];
    this.sealCd = 1.6;
    this.bossSkillCd = 4.5;
    this.target = null;
    this.events = [];
    this.lastResult = null;
    this.seenTabs = new Set(['stars', 'skills']);

    this.w = 1280;
    this.h = 720;
    this.cx = 640;
    this.cy = 370;
    this.baseR = 160;
    this.shape = { rx: 160, ry: 150 };

    this.resetStats();
    this.spawnTarget(1);
    this.refreshTabs(true);
  }

  // ─────────────────────────────────────────────────────────── 스탯 합산 (기본 트리 + 유물(Lv.1~5 & 디메리트) + 환생 3갈래 특성)
  resetStats() {
    const s = {
      powerMul: 1,
      dmgMul: 1,
      slashCdMul: 1,
      iaiBonus: 0,
      edgeMul: 1,
      rangeMul: 1,
      weakMax: 0,
      weakMult: BASE.weakMult,
      crit: BASE.crit,
      critMult: BASE.critMult,
      runeMul: 1,
      runeCostReduce: 0,
      runeForceCrit: false,
      overkillMul: 1,
      overkillSpeed: 1,
      extraStackChance: 0,
      goldMul: 1,
      bossGoldMul: 1,
      coreMul: 1,
      startGold: 0,
      timeLv: 0,
      timeBonus: 0,
      timePenalty: 0,
      hpMul: 1,
      bossShieldMul: 1,
      afterFirstMul: 1,
      relicDiscount: 0,
      relicFlags: {},
    };

    // 1) 기본 강화 스킬트리
    for (const [id, lv] of Object.entries(this.stars)) {
      const node = STAR_BY_ID[id];
      if (node && lv > 0) node.apply(s, lv);
    }

    // 2) 장착 유물 (중복 레벨업 Lv.1~5 + 디메리트 동시 적용)
    for (const id of this.save.equipped || []) {
      const r = RELIC_BY_ID[id];
      const copies = (this.save.relicCopies && this.save.relicCopies[id]) || 0;
      const lv = relicLevelFromCopies(copies);
      if (r && lv > 0) r.apply(s, lv);
    }

    // 3) 1-B 환생 3갈래 패시브 특성 트리 (단순 배율 없음!)
    for (const [id, lv] of Object.entries(this.save.prestigeTraits || {})) {
      const tr = PRESTIGE_TRAIT_BY_ID[id];
      if (tr && lv > 0) tr.apply(s, lv);
    }

    this.stats = s;
    this.timeMax = runTimeMax(s);
    return s;
  }

  // 현재 챕터 / 배경 효과
  currentChapter() {
    if (this.activeTrial) {
      return CHAPTERS.find((c) => c.id === this.activeTrial.chapterId) || CHAPTERS[0];
    }
    return chapterForRound(this.round);
  }

  // 실제 참격 내부 쿨타임 (초기 1.0초 → 강화 시 최소 0.12초, 챕터/시련 빙결 효과 반영)
  effectiveSlashCd() {
    const ch = this.currentChapter();
    const bgMul = this.activeTrial && this.activeTrial.gimmick.slashCdMul
      ? this.activeTrial.gimmick.slashCdMul
      : (ch.slashCdMul || 1);
    return Math.max(BASE.slashCdMin, BASE.slashCd * this.stats.slashCdMul * bgMul);
  }

  // 문양 스킬 실제 스택 소모량 (공허의 왕관 유물 감소 적용, 최소 2회)
  skillStackCost(skillId) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk) return 99;
    return Math.max(2, sk.cost - (this.stats.runeCostReduce || 0));
  }

  get power() { return BASE.power * this.stats.powerMul; }
  get hpFrac() { return this.target ? clamp(this.target.hp / Math.max(1, this.target.maxHp), 0, 1) : 0; }
  get shieldFrac() { return this.target && this.target.maxShield > 0 ? clamp(this.target.shield / this.target.maxShield, 0, 1) : 0; }
  get timeFrac() { return clamp(this.timeLeft / Math.max(1, this.timeMax), 0, 1); }

  layout(w, h) {
    this.w = Math.max(320, w);
    this.h = Math.max(260, h);
    this.cx = this.w * 0.5;
    this.cy = this.h * 0.51;
    this.baseR = clamp(Math.min(this.w * 0.165, this.h * 0.235), 115, 220);
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const s = bossSilhouette(tier);
    return { rx: this.baseR * s.x, ry: this.baseR * s.y };
  }

  // ─────────────────────────────────────────────────────────── 런 시작 · 3-C 승급 시련 시작
  startRun() {
    this.activeTrial = null;
    this.stars = { ...(this.save.stars || {}) };
    this.gold = Math.max(0, this.save.gold || 0);
    this.resetStats();

    this.mode = 'run';
    this.paused = false;
    this.round = 1;
    this.timeMax = runTimeMax(this.stats);
    this.timeLeft = this.timeMax;
    this.freezeT = 0;
    this.runTime = 0;
    this.damage = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.kills = 0;
    this.hits = 0;
    this.crits = 0;
    this.weakHits = 0;
    this.runeCasts = 0;
    this.runMaxOverkill = 0;
    this.hitstop = 0;
    this.breakHold = 0;
    this.endHold = 0;

    this.slashCd = 0;
    this.slashStacks = 0;
    this.slashHitCounter = 0;
    this.armedSkill = null;
    this.skillCd = { star: 0, lightning: 0, cross: 0, circle: 0 };
    this.gesturePts = [];
    this.gestureActive = false;
    this.overkill = null;
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;
    this.stroke = null;
    this.seals = [];
    this.lastResult = null;
    this.events = [];

    this.spawnTarget(1);
    this.refreshTabs(true);
    this.events.push({ type: 'runStart', round: 1, chapter: this.currentChapter() });
  }

  // 3-C: 1회성 승급 시련 보스 도전
  startTrial(trialId) {
    const tr = TRIAL_BY_ID[trialId];
    if (!tr) return { ok: false, reason: 'invalid' };
    if ((this.save.trialsCleared || []).includes(trialId)) return { ok: false, reason: 'already_cleared' };
    const best = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    if (best < tr.round) return { ok: false, reason: 'locked' };

    this.activeTrial = tr;
    this.stars = { ...(this.save.stars || {}) };
    this.gold = Math.max(0, this.save.gold || 0);
    this.resetStats();

    this.mode = 'run';
    this.paused = false;
    this.round = tr.round;
    this.timeMax = tr.timeLimit;
    this.timeLeft = tr.timeLimit;
    this.freezeT = 0;
    this.runTime = 0;
    this.damage = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.kills = 0;
    this.hits = 0;
    this.crits = 0;
    this.weakHits = 0;
    this.runeCasts = 0;
    this.runMaxOverkill = 0;
    this.hitstop = 0;
    this.breakHold = 0;
    this.endHold = 0;

    this.slashCd = 0;
    this.slashStacks = 3; // 시련 진입 시 초기 참격 스택 3 지원
    this.slashHitCounter = 0;
    this.armedSkill = null;
    this.skillCd = { star: 0, lightning: 0, cross: 0, circle: 0 };
    this.gesturePts = [];
    this.gestureActive = false;
    this.overkill = null;
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;
    this.stroke = null;
    this.seals = [];
    this.lastResult = null;
    this.events = [];

    this.spawnTrialTarget(tr);
    this.events.push({ type: 'trialStart', trial: tr });
    return { ok: true, trial: tr };
  }

  spawnTrialTarget(tr) {
    const tier = TIERS[tr.tierIdx] || TIERS[1];
    const baseHp = Math.round(targetMaxHp(tr.round) * 1.15);
    const maxHp = Math.round(baseHp * (this.stats.hpMul || 1));
    const shieldPct = (tr.gimmick.shieldPct || 0.25) * (this.stats.bossShieldMul || 1);
    const maxShield = Math.round(maxHp * shieldPct);
    this.target = {
      round: tr.round,
      tier,
      wall: true,
      trial: tr,
      special: { name: tr.kr, desc: tr.gimmickDesc, ...tr.gimmick },
      maxHp, hp: maxHp,
      maxShield, shield: maxShield,
      value: bossValue(tr.round) * 2,
      seed: (tr.round * 7919 + 4242) >>> 0,
      stage: 0, phase: 0,
      flash: 0, recoil: 0, rot: 0, spawnT: 0, broken: false,
    };
    this.shape = this.shapeFor(tier);
    this.seals = [];
    this.sealCd = 0.8;
    this.bossSkillCd = tr.gimmick.drainEvery || 5.0;
    if (this.stats.weakMax > 0) this.spawnSeal();
  }

  spawnTarget(round) {
    const tier = tierForRound(round);
    const ch = chapterForRound(round);
    const wall = isWallRound(round);
    const special = specialBossSpec(round);
    const maxHp = Math.max(10, Math.round(targetMaxHp(round) * (this.stats.hpMul || 1)));
    const bgShield = ch.shieldFrac || 0;
    const bossShield = special ? (special.shieldPct || 0) * 0.5 : 0;
    const maxShield = Math.round(maxHp * (bgShield + bossShield) * (this.stats.bossShieldMul || 1));

    this.target = {
      round, tier, wall, trial: null, special,
      maxHp, hp: maxHp,
      maxShield, shield: maxShield,
      value: Math.round(bossValue(round) * (wall ? this.stats.bossGoldMul : 1)),
      seed: (round * 2654435761 + 1013904223) >>> 0,
      stage: 0, phase: 0,
      flash: 0, recoil: 0, rot: 0, spawnT: 0, broken: false,
    };
    this.shape = this.shapeFor(tier);
    this.seals = [];
    this.sealCd = 1.0;
    this.bossSkillCd = special && special.drainEvery ? special.drainEvery : 5.0;
    this.usedFirstStrikeOnBoss = false;
    if (this.stats.weakMax > 0) this.spawnSeal();
  }

  setPointer(x, y) { this.pointer.x = x; this.pointer.y = y; }

  // ─────────────────────────────────────────────────────────── 1. 참격 단일화 (내부 쿨타임 + 중심 일섬 / 외곽 스침 / 약점 적중)
  chord(x1, y1, x2, y2) {
    const r = this.stats.rangeMul || 1;
    return chordInfo(this.cx, this.cy, this.shape.rx * r, this.shape.ry * r, x1, y1, x2, y2);
  }

  slash(x1, y1, x2, y2) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (this.armedSkill) return 0; // 문양 스킬 그리기 대기 중엔 기본 참격 차단
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 3) return 0;
    this.events.push({ type: 'slash', x1, y1, x2, y2 });

    if (this.slashCd > 0) {
      this.stroke = null;
      return 0;
    }

    if (!this.stroke) this.stroke = { x1, y1, x2, y2, len };
    else { this.stroke.x2 = x2; this.stroke.y2 = y2; this.stroke.len += len; }

    const c = this.chord(this.stroke.x1, this.stroke.y1, this.stroke.x2, this.stroke.y2);
    if (!c.hit) return 0;

    // 보스 밖으로 빠져나간 순간 즉시 참격 실행
    const r = (this.stats.rangeMul || 1) * 1.08;
    const exited = Math.hypot((x2 - this.cx) / (this.shape.rx * r), (y2 - this.cy) / (this.shape.ry * r)) > 1;
    if (exited && this.stroke.len >= BASE.minStroke) {
      const st = this.stroke;
      this.stroke = null;
      return this.executeSlash(c, st);
    }
    return 0;
  }

  endStroke() {
    const st = this.stroke;
    this.stroke = null;
    if (!st || this.mode !== 'run' || this.armedSkill) return 0;
    if (st.len < BASE.minStroke || this.slashCd > 0) return 0;
    const c = this.chord(st.x1, st.y1, st.x2, st.y2);
    if (!c.hit) return 0;
    return this.executeSlash(c, st);
  }

  executeSlash(c, stroke) {
    // 내부 쿨타임 적용 (초기 1.0초 → 업그레이드로 단축)
    const cd = this.effectiveSlashCd();
    this.slashCd = cd;
    this.slashCdLast = cd;

    const ch = this.currentChapter();
    const chEdge = this.activeTrial && this.activeTrial.gimmick.edgeMul
      ? this.activeTrial.gimmick.edgeMul
      : (ch.edgeMul || 1);

    // 중심 관통(일섬) vs 중앙 베기 vs 외곽 모서리 스침 판정!
    const isOuterEdge = c.centerDist > 0.64;
    let kind = 'slash';
    let mult = 1.0;
    let forceCrit = false;

    if (isOuterEdge) {
      kind = 'edge';
      mult = BASE.edgeMult * this.stats.edgeMul * chEdge;
    } else if (c.through && c.frac >= 0.45) {
      kind = 'iai';
      mult = BASE.iaiMult + (this.stats.iaiBonus || 0);
      forceCrit = true;
    } else {
      kind = 'slash';
      mult = 0.85 + Math.min(0.45, c.frac * 0.4);
    }

    let dmg = this.power * mult;

    // 약점(빛나는 표식) 관통 시 대폭 추가 피해!
    const seal = this.sealNear(c.mx, c.my, 58) || this.sealAlong(stroke.x1, stroke.y1, stroke.x2, stroke.y2, 48);
    if (seal) {
      dmg = this.hitSeal(seal, dmg);
    }

    // 참격 스택 적립 (+1, 확률적 추가 스택)
    this.addSlashStack(1);
    if (this.stats.extraStackChance > 0 && this.rng() < this.stats.extraStackChance) {
      this.addSlashStack(1);
    }

    const dealt = this.applyDamage(dmg, {
      source: 'slash', kind, heavy: kind === 'iai', forceCrit,
      x: c.mx, y: c.my, x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
      seal: !!seal, edge: kind === 'edge',
    });

    this.events.push({
      type: 'cut', kind, x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
      mx: c.mx, my: c.my, frac: c.frac, dmg: dealt, seal: !!seal,
    });

    // 유물: 흑요석 심장 (4회 참격마다 검기 폭발)
    if (this.stats.relicFlags.burst4Mul && this.target && !this.target.broken) {
      this.slashHitCounter++;
      if (this.slashHitCounter % 4 === 0) {
        this.events.push({ type: 'proc', kind: 'aura', x: c.mx, y: c.my });
        this.applyDamage(this.power * this.stats.relicFlags.burst4Mul, {
          source: 'relic', proc: true, heavy: true, x: c.mx, y: c.my,
          x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
        });
      }
    }
    return dealt;
  }

  addSlashStack(n = 1) {
    this.slashStacks = Math.max(0, Math.min(99, (this.slashStacks | 0) + n));
  }

  // ─────────────────────────────────────────────────────────── 2. 드래그 문양 스킬 시스템
  canArmSkill(skillId) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk || this.mode !== 'run') return false;
    if (!runeSkillUnlocked(skillId, this.save)) return false;
    if ((this.skillCd[skillId] || 0) > 0) return false;
    if (this.slashStacks < this.skillStackCost(skillId)) return false;
    return true;
  }

  armSkill(skillId) {
    if (this.armedSkill === skillId) {
      this.armedSkill = null;
      this.gesturePts = [];
      this.gestureActive = false;
      return { ok: true, armed: null };
    }
    if (!this.canArmSkill(skillId)) return { ok: false };
    this.armedSkill = skillId;
    this.gesturePts = [];
    this.gestureActive = false;
    this.stroke = null;
    this.events.push({ type: 'skillArmed', skillId });
    return { ok: true, armed: skillId };
  }

  cancelArmedSkill() {
    this.armedSkill = null;
    this.gesturePts = [];
    this.gestureActive = false;
  }

  beginGesture(x, y) {
    if (this.mode !== 'run') return;
    this.gestureActive = true;
    this.gesturePts = [{ x, y }];
  }

  moveGesture(x, y) {
    if (!this.gestureActive) return;
    const prev = this.gesturePts[this.gesturePts.length - 1];
    if (!prev || Math.hypot(x - prev.x, y - prev.y) >= 6) {
      this.gesturePts.push({ x, y });
    }
  }

  finishGesture() {
    if (!this.gestureActive) return { ok: false, reason: 'inactive' };
    const pts = this.gesturePts.slice();
    this.gestureActive = false;
    this.gesturePts = [];

    const targetId = this.armedSkill;
    const rec = recognizeGesture(pts, targetId);
    if (!rec.matched) {
      this.events.push({ type: 'gestureFail', skillId: targetId, reason: rec.reason });
      return { ok: false, reason: rec.reason || 'mismatch' };
    }
    const skillId = targetId || rec.skillId;
    if (!this.canArmSkill(skillId)) {
      this.armedSkill = null;
      return { ok: false, reason: 'cannot_cast' };
    }
    this.armedSkill = null;
    return this.castRuneSkill(skillId, pts);
  }

  castRuneSkill(skillId, pts = []) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk || !this.target || this.target.broken) return { ok: false };
    const cost = this.skillStackCost(skillId);
    if (this.slashStacks < cost || (this.skillCd[skillId] || 0) > 0) return { ok: false };

    this.slashStacks -= cost;
    this.skillCd[skillId] = sk.cd;
    this.runeCasts++;
    this.hitstop = Math.max(this.hitstop, 0.085);

    const forceCrit = !!this.stats.runeForceCrit || skillId === 'cross';
    const baseDmg = this.power * sk.dmgMul * this.stats.runeMul;
    let totalDealt = 0;

    this.events.push({ type: 'runeSkill', skillId, pts, x: this.cx, y: this.cy, color: sk.color });

    if (skillId === 'star') {
      // 오각성 폭발: 460% 범위 폭발 + 2.2초 빙결(타이머·보스 패턴 정지)
      this.freezeT = Math.max(this.freezeT, 2.2);
      totalDealt = this.applyDamage(baseDmg, {
        source: 'rune', skillId, heavy: true, forceCrit, shieldMul: 1.5,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.6, y1: this.cy + this.shape.ry * 0.4,
        x2: this.cx + this.shape.rx * 1.6, y2: this.cy - this.shape.ry * 0.4,
      });
    } else if (skillId === 'lightning') {
      // 뇌전 연쇄참: 5연속 145% 참격 + 보호막 2.5배 파쇄
      const hits = sk.hits || 5;
      for (let i = 0; i < hits; i++) {
        if (!this.target || this.target.broken) break;
        const ox = this.cx + (this.rng() - 0.5) * this.shape.rx * 0.9;
        const oy = this.cy + (this.rng() - 0.5) * this.shape.ry * 0.9;
        totalDealt += this.applyDamage(baseDmg, {
          source: 'rune', skillId, heavy: i === hits - 1, forceCrit, shieldMul: 2.5,
          x: ox, y: oy,
          x1: ox - 120, y1: oy - 80, x2: ox + 120, y2: oy + 80,
        });
      }
    } else if (skillId === 'cross') {
      // 십자 대절단: 보호막 즉시 붕괴 + 980% 확정 치명타 대절단
      if (this.target.shield > 0) {
        this.target.shield = 0;
        this.events.push({ type: 'shieldBreak', x: this.cx, y: this.cy });
      }
      totalDealt = this.applyDamage(baseDmg, {
        source: 'rune', skillId, heavy: true, forceCrit: true,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.8, y1: this.cy - this.shape.ry * 1.2,
        x2: this.cx + this.shape.rx * 1.8, y2: this.cy + this.shape.ry * 1.2,
      });
    } else if (skillId === 'circle') {
      // 만월 광역참: 1,220% 광역 회전참 + 약점 3개 강제 노출
      totalDealt = this.applyDamage(baseDmg, {
        source: 'rune', skillId, heavy: true, forceCrit, shieldMul: 1.8,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.8, y1: this.cy,
        x2: this.cx + this.shape.rx * 1.8, y2: this.cy,
      });
      if (this.target && !this.target.broken) {
        for (let i = 0; i < 3; i++) this.spawnSeal(true);
      }
    }
    return { ok: true, skillId, dmg: totalDealt };
  }

  // ─────────────────────────────────────────────────────────── 약점 노출 시스템
  spawnSeal(force = false) {
    if (!this.target || this.target.broken) return;
    const cap = force ? Math.max(3, this.stats.weakMax) : this.stats.weakMax;
    if (cap <= 0 || this.seals.length >= cap) return;
    const a = this.rng() * TAU;
    const r = 0.22 + this.rng() * 0.45;
    const seal = {
      nx: Math.cos(a) * r, ny: Math.sin(a) * r,
      vx: (this.rng() - 0.5) * 0.65, vy: (this.rng() - 0.5) * 0.65,
      t: 0, life: BASE.sealLife, id: Math.floor(this.rng() * 1e9),
    };
    this.seals.push(seal);
    this.events.push({ type: 'seal', seal });
  }

  sealWorld(seal) {
    return { x: this.cx + seal.nx * this.shape.rx * 0.72, y: this.cy + seal.ny * this.shape.ry * 0.72 };
  }

  sealNear(x, y, rad) {
    for (const s of this.seals) {
      if (s.dead) continue;
      const w = this.sealWorld(s);
      if (Math.hypot(x - w.x, y - w.y) <= rad) return s;
    }
    return null;
  }

  sealAlong(x1, y1, x2, y2, rad) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    if (l2 < 1) return this.sealNear(x1, y1, rad);
    for (const s of this.seals) {
      if (s.dead) continue;
      const w = this.sealWorld(s);
      const t = clamp(((w.x - x1) * dx + (w.y - y1) * dy) / l2, 0, 1);
      if (Math.hypot(w.x - (x1 + dx * t), w.y - (y1 + dy * t)) <= rad) return s;
    }
    return null;
  }

  hitSeal(seal, baseDmg) {
    seal.dead = true;
    this.weakHits++;
    const w = this.sealWorld(seal);
    this.events.push({ type: 'sealHit', x: w.x, y: w.y });
    // 유물: 균열의 모래시계 (약점 적중 시 시간 연장)
    if (this.stats.relicFlags.weakTime) {
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + this.stats.relicFlags.weakTime);
    }
    return baseDmg * this.stats.weakMult;
  }

  // ─────────────────────────────────────────────────────────── 3. 피해 적용 + 오버킬 데미지 이월 큐
  applyDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (!(raw > 0)) return 0;

    const t = this.target;
    const flags = this.stats.relicFlags || {};
    let dmg = raw * this.stats.dmgMul;

    // 유물: 심연의 눈 (남은 시간 3초 이하 치명타 100% + 배율)
    const last3 = !!(flags.last3sMul && this.timeLeft <= 3.0);
    // 유물: 균열의 검집 (보스 처치 후 다음 라운드 첫 참격 증폭 / 이후 디메리트)
    if (!opts.proc && !opts.overkill) {
      if (this.nextFirstStrike && flags.firstStrikeMul) {
        this.nextFirstStrike = false;
        this.usedFirstStrikeOnBoss = true;
        dmg *= flags.firstStrikeMul;
      } else if (this.usedFirstStrikeOnBoss && this.stats.afterFirstMul < 1) {
        dmg *= this.stats.afterFirstMul;
      }
    }

    const critChance = clamp(this.stats.crit + (last3 ? 1 : 0), 0, 1);
    const crit = !!opts.forceCrit || (!opts.noCrit && this.rng() < critChance);
    if (crit) {
      dmg *= this.stats.critMult;
      this.crits++;
    }
    if (last3) dmg *= flags.last3sMul;
    dmg = Math.max(1, Math.round(dmg));

    // 보호막 선차감 (문양 스킬은 shieldMul로 1.5~2.5배 파쇄)
    let rem = dmg;
    let shieldDealt = 0;
    if (t.shield > 0) {
      const sm = opts.shieldMul || 1;
      const eff = Math.round(rem * sm);
      if (eff >= t.shield) {
        shieldDealt = t.shield;
        rem = Math.max(0, Math.round((eff - t.shield) / sm));
        t.shield = 0;
        this.events.push({ type: 'shieldBreak', x: opts.x || this.cx, y: opts.y || this.cy });
      } else {
        shieldDealt = eff;
        t.shield -= eff;
        rem = 0;
      }
    }

    const hpBefore = t.hp;
    const hpDealt = Math.min(hpBefore, rem);
    const excessRaw = Math.max(0, rem - hpBefore);
    t.hp = Math.max(0, hpBefore - hpDealt);

    const real = hpDealt + shieldDealt;
    this.damage += real;
    this.hits += 1;

    // 골드 지급 (보스 체력 감소 비율 + 오버킬 연쇄 황금 톱니바퀴 보너스)
    let gold = (hpDealt / Math.max(1, t.maxHp)) * t.value * this.stats.goldMul;
    if (opts.overkill && flags.overkillGold) gold *= 1 + flags.overkillGold;
    this.gold += gold;
    this.save.gold = Math.floor(this.gold);
    this.goldBank += gold;

    t.flash = Math.min(1, t.flash + (opts.heavy ? 1 : 0.55));
    t.recoil = Math.min(1.4, t.recoil + (opts.heavy ? 0.95 : 0.35));

    if (opts.heavy) this.hitstop = Math.max(this.hitstop, crit ? HITSTOP * 1.85 : HITSTOP * 1.15);
    else if (crit) this.hitstop = Math.max(this.hitstop, HITSTOP * 0.75);

    this.events.push({
      type: 'hit', dmg: real, crit, heavy: !!opts.heavy,
      x: opts.x || this.cx, y: opts.y || this.cy,
      frac: t.hp / Math.max(1, t.maxHp), seal: !!opts.seal, edge: !!opts.edge,
      overkill: !!opts.overkill, chain: opts.chain || 0, gold,
      x1: opts.x1, y1: opts.y1, x2: opts.x2, y2: opts.y2,
    });

    // 단계별 손상 & 10R 특수 보스 페이즈 보호막
    const stage = t.hp / t.maxHp <= 0.2 ? 4 : t.hp / t.maxHp <= 0.4 ? 3 : t.hp / t.maxHp <= 0.6 ? 2 : t.hp / t.maxHp <= 0.8 ? 1 : 0;
    if (stage > t.stage) {
      t.stage = stage;
      this.events.push({ type: 'stage', stage, x: this.cx, y: this.cy });
    }
    if (t.wall && t.special && t.hp > 0) {
      const f = t.hp / t.maxHp;
      if (t.phase === 0 && f <= 0.65) {
        t.phase = 1;
        this.triggerBossPhaseShield(t);
      } else if (t.phase === 1 && f <= 0.30) {
        t.phase = 2;
        this.triggerBossPhaseShield(t);
      }
    }

    // 보스 격파 & 오버킬 이월 큐 등록!
    if (t.hp <= 0) {
      this.onTargetBroken(excessRaw, opts);
    }
    return real;
  }

  triggerBossPhaseShield(t) {
    const pct = (t.special && t.special.shieldPct ? t.special.shieldPct : 0.22) * (this.stats.bossShieldMul || 1);
    const sh = Math.round(t.maxHp * pct);
    t.shield = Math.max(t.shield, sh);
    t.maxShield = Math.max(t.maxShield, t.shield);
    this.events.push({ type: 'bossSkill', kind: 'shield', phase: t.phase, name: t.special.name || '보호막 전개', shield: sh });
  }

  onTargetBroken(excessRaw, opts) {
    const t = this.target;
    t.broken = true;
    this.kills += 1;
    this.save.totalKills = (this.save.totalKills || 0) + 1;

    // 유물: 균열의 검집 다음 라운드 첫 타격 충전
    if (this.stats.relicFlags.firstStrikeMul) this.nextFirstStrike = true;
    // 광전사 특성 / 황금 톱니바퀴: 처치 시 추가 스택
    if (opts.overkill && this.stats.relicFlags.overkillStackChance && this.rng() < this.stats.relicFlags.overkillStackChance) {
      this.addSlashStack(1);
    }

    // 3-C 승급 시련 보스 격파!
    if (this.activeTrial) {
      const tr = this.activeTrial;
      if (!this.save.trialsCleared.includes(tr.id)) this.save.trialsCleared.push(tr.id);
      this.save.cores += tr.rewardCores;
      this.save.totalCores += tr.rewardCores;
      this.save.prestige += tr.rewardPrestige;
      this.save.totalPrestige += tr.rewardPrestige;
      this.coresBank += tr.rewardCores;
      this.overkill = null;
      this.mode = 'ending';
      this.endHold = 1.05;
      this.hitstop = Math.max(this.hitstop, 0.12);
      this.events.push({ type: 'break', round: t.round, tier: t.tier, wall: true, x: this.cx, y: this.cy, trial: tr });
      this.events.push({ type: 'trialClear', trial: tr });
      this.saveGame();
      return;
    }

    // 일반 보스 코어 지급
    const wallMul = t.wall ? 2.0 : 1.0;
    const cores = coreGain(t.round, this.stats.coreMul * wallMul);
    this.coresBank += cores;
    this.save.cores += cores;
    this.save.totalCores += cores;
    if (t.round > (this.save.best.round || 0)) this.save.best.round = t.round;
    this.events.push({ type: 'core', amount: cores, round: t.round, wall: t.wall });

    // 3-C: 미클리어 승급 시련 상한 라운드에 도달했으면 여기서 깔끔히 정지 + 알림
    const cap = maxUnlockedRound(this.save);
    if (t.round >= cap) {
      this.overkill = null;
      this.mode = 'ending';
      this.endHold = 0.9;
      this.hitstop = Math.max(this.hitstop, 0.1);
      this.events.push({ type: 'break', round: t.round, tier: t.tier, wall: t.wall, x: this.cx, y: this.cy });
      this.events.push({ type: 'trialReady', round: t.round });
      this.saveGame();
      return;
    }

    // 오버킬 잔여 데미지 계산 및 초고속 연쇄 큐 설정!
    const chain = (opts.chain || 0) + 1;
    if (excessRaw >= 1) {
      const carried = Math.round(excessRaw * (opts.overkill ? 1.0 : this.stats.overkillMul));
      this.overkill = {
        rem: carried,
        chain,
        x1: opts.x1 || (this.cx - this.shape.rx * 1.7),
        y1: opts.y1 || (this.cy + this.shape.ry * 0.35),
        x2: opts.x2 || (this.cx + this.shape.rx * 1.7),
        y2: opts.y2 || (this.cy - this.shape.ry * 0.35),
      };
      if (chain > this.runMaxOverkill) this.runMaxOverkill = chain;
      if (chain > (this.save.best.overkill || 0)) this.save.best.overkill = chain;
      // 첫 번째 처치는 묵직한 짧은 히트스톱, 이어지는 연쇄는 0.08~0.11초 초고속 템포!
      if (!opts.overkill) this.hitstop = Math.max(this.hitstop, 0.09);
      this.breakHold = clamp(BASE.overkillHold / (this.stats.overkillSpeed || 1), 0.075, 0.13);
    } else {
      this.overkill = null;
      this.breakHold = t.wall ? 0.62 : BASE.breakHold;
      this.hitstop = Math.max(this.hitstop, t.wall ? 0.09 : 0.055);
    }

    this.mode = 'break';
    this.events.push({ type: 'break', round: t.round, tier: t.tier, wall: t.wall, x: this.cx, y: this.cy, overkill: !!this.overkill });
    this.refreshTabs();
  }

  // 다음 라운드 진입 & 오버킬 잔여 데미지 자동 고속 연쇄 타격
  advanceToNextRound() {
    this.round += 1;
    if (this.round > (this.save.best.round || 0)) this.save.best.round = this.round;
    this.spawnTarget(this.round);
    this.mode = 'run';
    this.refreshTabs();
    this.events.push({ type: 'roundStart', round: this.round, chapter: this.currentChapter(), wall: this.target.wall });

    // 오버킬 이월 데미지가 남아 있으면 즉시 고속 연쇄 참격 자동 발동!
    if (this.overkill && this.overkill.rem > 0) {
      const ok = this.overkill;
      this.overkill = null;
      this.events.push({
        type: 'overkill', chain: ok.chain + 1, dmg: ok.rem,
        x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
      });
      this.events.push({
        type: 'cut', kind: 'iai',
        x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
        mx: this.cx, my: this.cy, frac: 1.0, dmg: ok.rem,
      });
      this.applyDamage(ok.rem, {
        source: 'overkill', overkill: true, heavy: true, noCrit: true,
        chain: ok.chain, x: this.cx, y: this.cy,
        x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
      });
    }
  }

  // ─────────────────────────────────────────────────────────── 매 프레임 업데이트
  update(rawDt) {
    const dt = clamp(rawDt || 0, 0, 0.05);
    if (this.paused || this.mode === 'title' || this.mode === 'results') return;

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    // 문양 스킬 쿨타임 & 참격 내부 쿨타임 감소
    this.slashCd = Math.max(0, this.slashCd - dt);
    for (const id of Object.keys(this.skillCd)) {
      if (this.skillCd[id] > 0) this.skillCd[id] = Math.max(0, this.skillCd[id] - dt);
    }

    if (this.mode === 'break') {
      this.breakHold -= dt;
      if (this.breakHold <= 0) this.advanceToNextRound();
      return;
    }

    if (this.mode === 'ending') {
      this.endHold -= dt;
      if (this.endHold <= 0) this.finalizeRun();
      return;
    }

    // 런 진행 중
    this.runTime += dt;
    const ch = this.currentChapter();
    const drainMul = this.activeTrial && this.activeTrial.gimmick.timeDrain
      ? this.activeTrial.gimmick.timeDrain
      : (ch.timeDrain || 1);

    if (this.freezeT > 0) {
      this.freezeT = Math.max(0, this.freezeT - dt);
    } else {
      this.timeLeft = Math.max(0, this.timeLeft - dt * drainMul);
    }

    if (this.target) {
      this.target.spawnT = Math.min(1, this.target.spawnT + dt * 4.2);
      this.target.flash = Math.max(0, this.target.flash - dt * 5.0);
      this.target.recoil = Math.max(0, this.target.recoil - dt * 6.0);
      this.target.rot += dt * 0.4;

      // 10R 특수 보스 주기적 스킬 (참격 스택 흡수 등)
      if (this.freezeT <= 0 && this.target.special && this.target.special.drainEvery > 0) {
        this.bossSkillCd -= dt;
        if (this.bossSkillCd <= 0) {
          this.bossSkillCd = this.target.special.drainEvery;
          const drain = this.target.special.drainAmt || 2;
          if (this.slashStacks > 0) {
            this.slashStacks = Math.max(0, this.slashStacks - drain);
            this.events.push({ type: 'bossSkill', kind: 'drain', name: '참격 스택 흡수', amount: drain });
          }
        }
      }
    }

    // 약점(빛나는 표식) 갱신 & 이동
    const drift = !!(ch.sealDrift || (this.target && this.target.special && this.target.special.drift));
    for (let i = this.seals.length - 1; i >= 0; i--) {
      const s = this.seals[i];
      s.t += dt;
      if (drift && this.freezeT <= 0) {
        s.nx += s.vx * dt;
        s.ny += s.vy * dt;
        if (Math.hypot(s.nx, s.ny) > 0.65) { s.vx *= -1; s.vy *= -1; }
      }
      if (s.dead || s.t >= s.life) this.seals.splice(i, 1);
    }
    if (this.stats.weakMax > 0 && this.seals.length < this.stats.weakMax) {
      this.sealCd -= dt;
      if (this.sealCd <= 0) {
        this.spawnSeal();
        this.sealCd = 1.6;
      }
    }

    if (this.timeLeft <= 0) {
      this.endRun();
    }
  }

  endRun() {
    if (this.mode !== 'run' && this.mode !== 'break') return;
    this.overkill = null;
    this.armedSkill = null;
    this.gesturePts = [];
    this.gestureActive = false;
    this.mode = 'ending';
    this.endHold = BASE.endHold;
  }

  abandon() {
    if (this.mode !== 'run' && this.mode !== 'break') return;
    this.paused = false;
    this.endRun();
  }

  finalizeRun() {
    this.mode = 'results';
    this.paused = false;
    this.save.runs = (this.save.runs || 0) + 1;
    this.save.totalDamage = (this.save.totalDamage || 0) + this.damage;
    this.save.gold = Math.floor(this.gold);
    this.save.stars = { ...this.stars };

    const trialClearedNow = !!(this.activeTrial && this.target && this.target.broken);
    const trialInfo = this.activeTrial;
    if (!trialInfo) {
      if (this.round > (this.save.best.round || 0)) this.save.best.round = this.round;
      if (this.damage > (this.save.best.damage || 0)) this.save.best.damage = this.damage;
    }

    const fresh = freshMilestones(this.save);
    for (const m of fresh) this.events.push({ type: 'milestone', milestone: m });

    this.lastResult = {
      round: this.round,
      bestRound: this.save.best.round || this.round,
      kills: this.kills,
      damage: this.damage,
      gold: Math.round(this.goldBank),
      cores: this.coresBank,
      prestigePreview: prestigeGain(this.save.best.round || this.round),
      maxOverkill: this.runMaxOverkill,
      runeCasts: this.runeCasts,
      crits: this.crits,
      weakHits: this.weakHits,
      time: this.runTime,
      trial: trialInfo,
      trialCleared: trialClearedNow,
    };
    this.activeTrial = null;
    this.saveGame();
    this.events.push({ type: 'results', result: this.lastResult });
    return this.lastResult;
  }

  // ─────────────────────────────────────────────────────────── 기본 강화 (연결형 스킬트리 · 모든 모드에서 즉시 구매)
  starLevel(id) { return (this.stars && this.stars[id]) || 0; }
  starNextCost(id) {
    const n = STAR_BY_ID[id];
    return n ? starCost(n, this.starLevel(id)) : Infinity;
  }
  starUnlocked(id) {
    const n = STAR_BY_ID[id];
    return !!n && starUnlocked(n, this.stars);
  }
  canBuyStar(id) {
    const n = STAR_BY_ID[id];
    if (!n) return false;
    if (!starUnlocked(n, this.stars)) return false;
    const lv = this.starLevel(id);
    if (lv >= n.max) return false;
    return this.gold >= starCost(n, lv);
  }
  buyStar(id) {
    if (!this.canBuyStar(id)) return false;
    const n = STAR_BY_ID[id];
    const lv = this.starLevel(id);
    const cost = starCost(n, lv);
    this.gold -= cost;
    this.stars[id] = lv + 1;
    this.save.gold = Math.floor(this.gold);
    this.save.stars = { ...this.stars };
    const prevMax = this.timeMax;
    this.resetStats();
    if (this.mode === 'run' && this.timeMax > prevMax) {
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + (this.timeMax - prevMax));
    }
    this.saveGame();
    this.events.push({ type: 'starBuy', id, lv: lv + 1 });
    return true;
  }

  // ─────────────────────────────────────────────────────────── 유물 (3택 뽑기 + 중복 레벨업 Lv.1~5 + 디메리트)
  relicCopies(id) { return (this.save.relicCopies && this.save.relicCopies[id]) || 0; }
  relicLevel(id) { return relicLevelFromCopies(this.relicCopies(id)); }
  ownedRelicIds() { return RELICS.map((r) => r.id).filter((id) => this.relicCopies(id) > 0); }

  relicNextCost() {
    return relicDrawCost(this.save, this.stats.relicDiscount || 0);
  }

  startRelicDraft() {
    if (Array.isArray(this.save.relicDraft) && this.save.relicDraft.length) {
      return { ok: true, choices: this.save.relicDraft.map((id) => RELIC_BY_ID[id]).filter(Boolean), resumed: true };
    }
    const maxCopies = RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1];
    const pool = RELICS.filter((r) => this.relicCopies(r.id) < maxCopies);
    if (!pool.length) return { ok: false, reason: '모두 최대' };
    const cost = this.relicNextCost();
    if (this.save.cores < cost) return { ok: false, reason: '코어 부족' };

    this.save.cores -= cost;
    this.save.relicDraws = (this.save.relicDraws || 0) + 1;
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picks = shuffled.slice(0, Math.min(3, shuffled.length));
    this.save.relicDraft = picks.map((r) => r.id);
    this.saveGame();
    return { ok: true, choices: picks, cost };
  }

  pickRelicDraft(id) {
    if (!Array.isArray(this.save.relicDraft) || !this.save.relicDraft.includes(id)) {
      return { ok: false, reason: '잘못된 선택' };
    }
    const r = RELIC_BY_ID[id];
    if (!r) return { ok: false };
    const beforeLv = this.relicLevel(id);
    const maxCopies = RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1];
    this.save.relicCopies[id] = Math.min(maxCopies, this.relicCopies(id) + 1);
    const afterLv = this.relicLevel(id);
    if (!this.save.equipped.includes(id) && this.save.equipped.length < relicSlots(this.save)) {
      this.save.equipped.push(id);
    }
    this.save.relicDraft = null;
    this.resetStats();
    this.saveGame();
    return { ok: true, relic: r, copies: this.save.relicCopies[id], beforeLv, afterLv, leveledUp: afterLv > beforeLv };
  }

  toggleRelic(id) {
    if (this.relicCopies(id) <= 0) return false;
    const idx = this.save.equipped.indexOf(id);
    if (idx >= 0) {
      this.save.equipped.splice(idx, 1);
    } else {
      if (this.save.equipped.length >= relicSlots(this.save)) return false;
      this.save.equipped.push(id);
    }
    this.resetStats();
    this.saveGame();
    return true;
  }

  expandRelicSlot() {
    const cost = relicSlotExpandCost(this.save);
    if (!Number.isFinite(cost)) return { ok: false, reason: '최대 슬롯' };
    if (this.save.cores < cost) return { ok: false, reason: '코어 부족' };
    this.save.cores -= cost;
    this.save.relicSlotBuys = (this.save.relicSlotBuys || 0) + 1;
    this.saveGame();
    return { ok: true, slots: relicSlots(this.save) };
  }

  // ─────────────────────────────────────────────────────────── 1-B / 2-A: 환생 & 3갈래 패시브 특성 트리
  canRebirth() {
    const peak = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    return peak >= BASE.rebirthUnlock;
  }

  rebirthPrestigeBonus() {
    const peak = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    return prestigeGain(peak);
  }

  rebirth() {
    if (!this.canRebirth()) return null;
    const gained = this.rebirthPrestigeBonus();
    this.save.prestige = (this.save.prestige || 0) + gained;
    this.save.totalPrestige = (this.save.totalPrestige || 0) + gained;
    this.save.rebirths = (this.save.rebirths || 0) + 1;

    // 골드 · 기본 강화 스킬트리 · 현재 라운드(1R) 초기화 (환생 시작 골드 반영)
    this.stars = {};
    this.save.stars = {};
    this.resetStats();
    this.gold = this.stats.startGold || 0;
    this.save.gold = Math.floor(this.gold);
    this.round = 1;
    this.activeTrial = null;
    this.overkill = null;
    this.slashStacks = 0;
    this.armedSkill = null;
    this.spawnTarget(1);

    const fresh = freshMilestones(this.save);
    for (const m of fresh) this.events.push({ type: 'milestone', milestone: m });
    this.saveGame();
    this.events.push({ type: 'rebirth', gained, rebirths: this.save.rebirths });
    return { gained, rebirths: this.save.rebirths };
  }

  prestigeTraitLevel(id) { return (this.save.prestigeTraits && this.save.prestigeTraits[id]) || 0; }
  canBuyPrestigeTrait(id) {
    const tr = PRESTIGE_TRAIT_BY_ID[id];
    if (!tr) return false;
    if (!prestigeTraitUnlocked(tr, this.save.prestigeTraits)) return false;
    const lv = this.prestigeTraitLevel(id);
    if (lv >= tr.max) return false;
    return (this.save.prestige || 0) >= prestigeTraitCost(tr, lv);
  }
  buyPrestigeTrait(id) {
    if (!this.canBuyPrestigeTrait(id)) return false;
    const tr = PRESTIGE_TRAIT_BY_ID[id];
    const lv = this.prestigeTraitLevel(id);
    const cost = prestigeTraitCost(tr, lv);
    this.save.prestige -= cost;
    this.save.prestigeTraits[id] = lv + 1;
    this.resetStats();
    this.saveGame();
    return true;
  }

  // ─────────────────────────────────────────────────────────── 탭 알림 · 설정 · 저장
  refreshTabs(silent = false) {
    const best = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    for (const t of TABS) {
      if (this.seenTabs.has(t.id)) continue;
      if (tabState(t.id, this.save, best).open) {
        this.seenTabs.add(t.id);
        if (!silent) this.events.push({ type: 'tabUnlock', id: t.id, kr: t.kr });
      }
    }
  }

  setHoverAttack(on) { this.save.hoverAttack = !!on; this.saveGame(); }
  setMuted(m) { this.save.muted = !!m; this.saveGame(); }
  setReduced(r) { this.save.reduced = !!r; this.saveGame(); }
  saveGame() { if (this.devSession) return false; return saveTo(this.storage, this.save); }
  drainEvents() { const out = this.events; this.events = []; return out; }
}
