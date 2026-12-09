// MONOLITH BREAKER — 코어 게임 엔진 (v8.2 · 입력 분리/버퍼링 · $1 4패턴 · GCD/시너지 · 오버킬 큐 · 시련 논블로킹)
//
// · #22: 전투 전환/히트스톱/스폰 중에도 드로잉 상태 분리 유지 + 완료 패턴 입력 버퍼링
// · #19: $1 Unistroke Recognizer 기반 한 붓 4단계 패턴 (○ → △ → ⧖ → ★)
// · #20: 참격 하한 0.22s · 패턴 개별 하한 4.0~8.0s · 공통 GCD 1.6~2.0s · 참격→패턴 예열 시너지
// · #21: 오버킬 연쇄 파괴 큐(100ms 순차 연출) + 연쇄 재생 중 격리 타이머 일시 정지(Freeze)
// · #18: 시련 해금 섹터 도달 시 전투 중단 제거 + 논블로킹 상단 토스트만 발행

import {
  BASE, BALANCE, TIERS, CHAPTERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound,
  STARS, STAR_BY_ID, starCost, starUnlocked, starBulkPlan, patternUpgradeCost, PATTERN_SPECS, patternSpecCost,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked, prestigeGain,
  TABS, tabState, targetMaxHp, bossValue, coreGain, runTimeMax,
  isWallRound, isAnyBarrier, tierForRound, chapterForRound, specialBossSpec, bossModelSpec,
  createSave, loadSaveFrom, saveTo, exportSaveBase64, importSaveBase64, DEFAULT_SETTINGS, SAVE_KEY,
  clamp, safeNum, freshMilestones, bossSilhouette,
  asymptoticCooldown, effectivePatternCooldown, effectivePatternGcd,
  effectiveCritSpec, effectiveStackMul, overkillCarryDamage,
  effectiveKillTimeBonus, computeEffectiveDps, scarResonanceMul,
} from './config.js?v=20261210v47';
import { recognizeGesture } from './recognizer.js?v=20261210v47';

export { recognizeGesture };

const TAU = Math.PI * 2;
const HITSTOP = 0.042;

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
  const centerDist = Math.hypot((mx - cx) / rx, (my - cy) / ry);
  return {
    hit: true, through, inside1, inside2,
    ix1, iy1, ix2, iy2, mx, my, chord, centerDist,
    frac: clamp(chord / (2 * Math.min(rx, ry)), 0, 1.4),
  };
}

export class MonolithBreaker {
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.storage = opts.storage === undefined ? null : opts.storage;
    this.save = opts.save ? opts.save : loadSaveFrom(this.storage);
    this.devSession = false;
    this.devSpeed = 1;

    this.mode = 'title';
    this.paused = false;
    this.round = 1;
    this.activeTrial = null;

    this.gold = this.save.gold || 0;
    this.stars = { ...(this.save.stars || {}) };
    this.timeLeft = BASE.runTime;
    this.timeMax = BASE.runTime;
    this.bannerHold = 0;       // P1-8: 출격 배너 표시 중 타이머 유예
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
    this.pendingTrialReadyId = null;
    this.hitstop = 0;
    this.hitstopCooldown = 0;
    this.breakHold = 0;
    this.endHold = 0;

    this.slashGateT = 0;
    this.pendingSlash = null;
    this.lastHitInsidePt = null;
    this.comboStacks = 0;
    this.comboTimer = 0;
    this.weakComboT = 0;
    this.weakCritLeft = 0;
    this.slashProcWindowT = 0;
    this.synergyCdReducedThisSec = 0;
    this.synergyCdSecT = 0;
    this.trail = [];
    this._lastTrailAt = 0;
    this.slashStacks = 0;
    this.synergyStacks = 0;      // #20: 참격→패턴 예열 스택 (최대 10)
    this.slashHitCounter = 0;
    this.hoverSlashCd = 0;
    this.armedSkill = null;
    this.skillCd = { vcut: 0, zslash: 0, tristrike: 0, timecross: 0 };
    this.runeGcd = 0;            // 공통 쿨타임 삭제 (항상 0 유지)
    this.runeGcdLast = 0;
    this.runeCritWindowT = 0;    // 프리즘 축전기: 패턴 후 확정 치명 창
    this.runKillTimeEarned = 0;  // 런당 처치 시간 연장 누적 상한 추적 (시간 리셋 버그 차단)
    this.runRuneTimeEarned = 0;  // 런당 패턴 시간 연장 누적 상한 추적
    this.runWeakTimeEarned = 0;  // 런당 약점 시간 연장 누적 상한 추적
    this.gesturePts = [];
    this.gestureActive = false;
    this.bufferedPattern = null; // #22: 전환/연쇄 중 패턴 입력 버퍼

    this.overkill = null;
    this.overkillQueue = [];       // #21: 오버킬 순차 연쇄 파괴 큐 (100ms 간격)
    this.overkillTimer = 0;
    this.overkillChainActive = false;
    this.overkillChainKills = 0;   // 2회 이상 연속 처치 카운터 (2+ 처치 시에만 타이머 Freeze!)
    this.overkillTimerFreeze = false;
    this._notifiedTrials = new Set(); // #18: 논블로킹 시련 개방 토스트 중복 방지
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;

    this.pointer = { x: 0, y: 0 };
    this.stroke = null;
    this.seals = [];
    this.sealCd = 1.4;
    this.bossSkillCd = 4.5;
    this.shieldRegenCd = 5.0;
    this.autoCutterCd = 0;
    this.orbital = [];
    this.orbitalCd = 0;
    this.orbitalIdx = 0;
    this.thermalBeam = { active: false, cd: 3.0, timer: 0, heat: 0, tickCd: 0, tx: 0, ty: 0 };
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

  resetStats() {
    const s = {
      powerMul: 1, dmgMul: 1, prestigeDmgMul: 1,
      hasteLv: 0, comboBonus: 0, slashDmgMul: 1, multiCut: 1,
      iaiBonus: 0, iaiCenterBonus: 0, edgeMul: 1, rangeMul: 1,
      weakMax: 0, weakChance: BALANCE.weakChanceBase, weakCapBonus: 0, weakMult: BALANCE.weakMult,
      weakChainChance: 0, weakSynergyAdd: 0,
      crit: BALANCE.critBase, critMult: BALANCE.critMultBase, critOverflowConv: BALANCE.critOverflowConv,
      critBurstMul: 0,
      stackK: BALANCE.stackKBase, maxStacksBonus: 0, startStackBonus: 0,
      runeMul: 1, runeCdLv: 0, runeCdMul: 1, runeCostReduce: 0, runeForceCrit: false,
      synergyBonus: 0, synergyCdMul: 1,
      overkillRatio: BALANCE.overkillRatioBase,
      overkillDecay: BALANCE.overkillDecayBase,
      overkillSpeed: 1, extraStackChance: 0,
      firstHitBonus: 0,
      goldMul: 1, bossGoldMul: 1, coreMul: 1,
      rebirthStartGold: 0, rebirthPresetLv: 0,
      startSectorSkip: 0, startSectorRatio: 0,
      instantBreakRatio: 0, prestigeRelicSlots: 0,
      timeLv: 0, timeBonus: 0, timePenalty: 0, killTimeBonus: 0,
      autoCutterLv: 0, orbitalLv: 0, thermalBeamLv: 0, last3sMul: 1,
      hpMul: 1, bossShieldMul: 1, afterFirstMul: 1, relicDiscount: 0,
      relicFlags: {},
    };
    for (const [id, lv] of Object.entries(this.stars)) {
      const node = STAR_BY_ID[id];
      if (node && lv > 0) node.apply(s, lv);
    }
    for (const id of this.save.equipped || []) {
      const r = RELIC_BY_ID[id];
      const copies = (this.save.relicCopies && this.save.relicCopies[id]) || 0;
      const lv = relicLevelFromCopies(copies);
      if (r && lv > 0) r.apply(s, lv);
    }
    for (const [id, lv] of Object.entries(this.save.prestigeTraits || {})) {
      const tr = PRESTIGE_TRAIT_BY_ID[id];
      if (tr && lv > 0) tr.apply(s, lv);
    }
    this.stats = s;
    this.timeMax = runTimeMax(s);
    return s;
  }

  currentChapter() {
    if (this.activeTrial) {
      return CHAPTERS.find((c) => c.id === this.activeTrial.chapterId) || CHAPTERS[0];
    }
    return chapterForRound(this.round);
  }

  // 연속 참격 콤보 배율 (0.6초 이내 연타 시 최대 10스택 + n_haste + 영점 조준경 보너스)
  comboMul() {
    const per = BALANCE.slashComboPerStack + (this.stats.comboBonus || 0) / 10;
    const base = 1 + Math.max(0, this.comboStacks || 0) * per;
    const weakBoost = this.weakComboT > 0 ? (this.stats.relicFlags.weakComboBoost || 0) : 0;
    return base + weakBoost;
  }

  addTrailPoint(x, y) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - (this._lastTrailAt || 0) < 8) return;
    this._lastTrailAt = now;
    if (this.trail.length >= 36) this.trail.shift();
    this.trail.push({ x, y, life: 0.2, maxLife: 0.2 });
  }

  effectiveAutoCutterInterval() {
    const lv = this.stats.orbitalLv || this.stats.autoCutterLv || 0;
    if (lv <= 0) return Infinity;
    return asymptoticCooldown(lv - 1, BALANCE.orbitalFireBase, BALANCE.orbitalFireMin, BALANCE.orbitalFireK);
  }

  updateOrbitals(dt) {
    const lv = this.stats.orbitalLv || this.stats.autoCutterLv || 0;
    if (lv <= 0 || !this.target || this.target.broken) {
      if (this.orbital.length) this.orbital = [];
      return;
    }
    const desired = [0, 1, 2, 4, 6, 9][Math.min(5, lv)] || 9;
    if (this.orbital.length !== desired) {
      this.orbital = Array.from({ length: desired }, (_, i) => ({
        angle: (i / desired) * TAU,
        x: this.cx,
        y: this.cy,
        diveT: 0,
      }));
    }
    const rx = (this.shape.rx || 150) * 1.28;
    const ry = (this.shape.ry || 150) * 1.22;
    for (let i = 0; i < this.orbital.length; i++) {
      const o = this.orbital[i];
      o.angle = (o.angle + dt * 1.85) % TAU;
      if (o.diveT > 0) o.diveT = Math.max(0, o.diveT - dt * 5.0);
      const rScale = o.diveT > 0 ? 1 - Math.sin(o.diveT * Math.PI) * 0.85 : 1;
      o.x = this.cx + Math.cos(o.angle) * rx * rScale;
      o.y = this.cy + Math.sin(o.angle) * ry * rScale;
    }
    this.orbitalCd -= dt;
    if (this.orbitalCd <= 0) {
      this.orbitalCd = this.effectiveAutoCutterInterval();
      const idx = (this.orbitalIdx++) % this.orbital.length;
      const d = this.orbital[idx];
      if (d) d.diveT = 1.0;
      const ang = d ? d.angle : (this.rng() - 0.5) * 1.4;
      const rad = Math.max(this.shape.rx, this.shape.ry) * 1.25;
      const x1 = this.cx - Math.cos(ang) * rad, y1 = this.cy - Math.sin(ang) * rad;
      const x2 = this.cx + Math.cos(ang) * rad, y2 = this.cy + Math.sin(ang) * rad;
      const dmg = this.power * BALANCE.slashContactMul * BALANCE.orbitalContactMul * (1 + lv * 0.15);
      const dealt = this.applyDamage(dmg, {
        source: 'orbital', kind: 'slash', heavy: false, forceCrit: false,
        x: this.cx, y: this.cy, x1, y1, x2, y2,
      });
      if (this.rng() < 0.25) {
        this.addSlashStack(1);
        const scars = this.target.scars || (this.target.scars = []);
        const sc = { dx1: x1 - this.cx, dy1: y1 - this.cy, dx2: x2 - this.cx, dy2: y2 - this.cy, kind: 'slash', glow: 0.55 };
        scars.push(sc);
        if (scars.length > BALANCE.scarMaxVisible) {
          scars.shift();
          this.target.scarIntensity = (this.target.scarIntensity || 0) + 0.8;
        }
      }
      this.events.push({ type: 'cut', kind: 'slash', x1, y1, x2, y2, mx: this.cx, my: this.cy, frac: 0.85, dmg: dealt });
    }
  }

  updateThermalBeam(dt) {
    const lv = this.stats.thermalBeamLv || 0;
    const tb = this.thermalBeam;
    if (lv <= 0 || !this.target || this.target.broken) {
      tb.active = false;
      tb.heat = 0;
      return;
    }
    if (!tb.active) {
      tb.cd -= dt;
      if (tb.cd <= 0) {
        tb.active = true;
        tb.timer = BALANCE.thermalBeamDuration;
        tb.heat = 0;
        tb.tickCd = 0;
      }
      return;
    }
    tb.timer -= dt;
    tb.heat = Math.min(1, tb.heat + dt / Math.max(0.5, BALANCE.thermalBeamDuration * 0.75));
    const seal = this.seals && this.seals[0];
    const targetPt = seal ? this.sealWorld(seal) : { x: this.cx, y: this.cy };
    tb.tx = targetPt.x;
    tb.ty = targetPt.y;
    tb.tickCd -= dt;
    if (tb.tickCd <= 0) {
      tb.tickCd = 0.16;
      const dmg = this.power * BALANCE.slashContactMul * BALANCE.thermalBeamContactMul * (1 + (lv - 1) * 0.45) * (0.65 + tb.heat * 0.75);
      this.applyDamage(dmg, {
        source: 'beam', kind: 'beam', heavy: false, forceCrit: false,
        shieldMul: BALANCE.thermalBeamShieldMul,
        x: tb.tx, y: tb.ty,
      });
    }
    if (tb.timer <= 0) {
      tb.active = false;
      tb.heat = 0;
      tb.cd = BALANCE.thermalBeamCooldown;
    }
  }

  patternLevel(skillId) {
    return (this.save.patternLevels && this.save.patternLevels[skillId]) || 0;
  }

  patternNextCost(skillId) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    const lv = this.patternLevel(skillId);
    if (!sk || lv >= BALANCE.patternUpgradeMax) return Infinity;
    return patternUpgradeCost(sk.tierIdx || 0, lv);
  }

  canUpgradePattern(skillId) {
    if (!runeSkillUnlocked(skillId, this.save)) return false;
    const cost = this.patternNextCost(skillId);
    return Number.isFinite(cost) && (this.save.cores || 0) >= cost;
  }

  upgradePattern(skillId) {
    if (!this.canUpgradePattern(skillId)) return false;
    const cost = this.patternNextCost(skillId);
    this.save.cores = Math.max(0, safeNum(this.save.cores - cost, 0));
    if (!this.save.patternLevels) this.save.patternLevels = {};
    this.save.patternLevels[skillId] = this.patternLevel(skillId) + 1;
    this.saveGame();
    this.events.push({ type: 'starBuy', id: skillId, lv: this.save.patternLevels[skillId], currency: 'cores' });
    return true;
  }

  patternSpecLevel(skillId, specKey) {
    return (this.save.patternSpecs && this.save.patternSpecs[skillId] && this.save.patternSpecs[skillId][specKey]) || 0;
  }

  patternSpecNextCost(skillId, specKey) {
    return patternSpecCost(skillId, specKey, this.patternSpecLevel(skillId, specKey));
  }

  canUpgradePatternSpec(skillId, specKey) {
    if (!runeSkillUnlocked(skillId, this.save)) return false;
    const cost = this.patternSpecNextCost(skillId, specKey);
    return Number.isFinite(cost) && (this.save.cores || 0) >= cost;
  }

  upgradePatternSpec(skillId, specKey) {
    if (!this.canUpgradePatternSpec(skillId, specKey)) return false;
    const cost = this.patternSpecNextCost(skillId, specKey);
    this.save.cores = Math.max(0, safeNum(this.save.cores - cost, 0));
    if (!this.save.patternSpecs) this.save.patternSpecs = {};
    if (!this.save.patternSpecs[skillId]) this.save.patternSpecs[skillId] = { power: 0, cd: 0, special: 0 };
    this.save.patternSpecs[skillId][specKey] = this.patternSpecLevel(skillId, specKey) + 1;
    if (specKey === 'power') {
      if (!this.save.patternLevels) this.save.patternLevels = {};
      this.save.patternLevels[skillId] = this.save.patternSpecs[skillId].power;
    }
    this.saveGame();
    this.events.push({ type: 'starBuy', id: `${skillId}:${specKey}`, lv: this.save.patternSpecs[skillId][specKey], currency: 'cores' });
    return true;
  }

  countBuyableStars() {
    let n = 0;
    for (const node of STARS) {
      if (this.starBuyPreview(node.id, 'x1').canBuy) n++;
    }
    return n;
  }

  effectiveRuneCd(skillId) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk) return 6.5;
    const cdLv = (this.stats.runeCdLv || 0) + this.patternLevel(skillId) + this.patternSpecLevel(skillId, 'cd') * 2;
    return effectivePatternCooldown(sk.cd, sk.cdMin || 4.5, cdLv, this.stats.runeCdMul || 1);
  }

  effectiveRuneGcd() {
    return effectivePatternGcd();
  }

  effectiveWeakChance() {
    const cap = clamp(BALANCE.weakChanceBaseCap + (this.stats.weakCapBonus || 0), 0.1, 0.85);
    return clamp(this.stats.weakChance || 0, 0, cap);
  }

  maxSlashStacks() {
    return Math.max(20, BALANCE.maxStacksBase + (this.stats.maxStacksBonus || 0));
  }

  synergyDamageMul() {
    const per = BALANCE.synergyDmgPerStack + (this.stats.synergyBonus || 0);
    return 1 + Math.max(0, this.synergyStacks || 0) * per;
  }

  isCombatActive() {
    return this.mode === 'run' || this.mode === 'break';
  }

  isTargetHittable() {
    return this.mode === 'run' && !!this.target && !this.target.broken
      && !this.overkillChainActive && this.overkillQueue.length === 0;
  }

  effectiveDps() {
    return computeEffectiveDps(this.stats, Math.max(2, this.slashStacks));
  }

  skillStackCost(skillId) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk) return 99;
    const chAdd = this.currentChapter().runeCostAdd || 0;
    return Math.max(2, sk.cost + chAdd - (this.stats.runeCostReduce || 0));
  }

  get power() { return safeNum(BALANCE.basePower * this.stats.powerMul * this.stats.prestigeDmgMul, BALANCE.basePower); }
  get hpFrac() { return this.target ? clamp(this.target.hp / Math.max(1, this.target.maxHp), 0, 1) : 0; }
  get shieldFrac() { return this.target && this.target.maxShield > 0 ? clamp(this.target.shield / this.target.maxShield, 0, 1) : 0; }
  get timeFrac() { return clamp(this.timeLeft / Math.max(1, this.timeMax), 0, 1); }

  layout(w, h) {
    this.w = Math.max(320, w);
    this.h = Math.max(260, h);
    this.cx = this.w * 0.5;
    this.cy = this.h * 0.53;
    this.baseR = clamp(Math.min(this.h * 0.40, this.w * 0.44), 150, 620);
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const s = bossSilhouette(tier);
    // 어떤 모양이든 긴 쪽이 화면을 꽉 채우도록 맞춘다
    const k = (this.baseR * 1.14) / Math.max(s.x, s.y);
    return { rx: k * s.x, ry: k * s.y };
  }

  // ─────────────────────────────────────────────────────────── 런 & 순차 3-C 승급 시련 시작
  startRun() {
    this.activeTrial = null;
    this.stars = { ...(this.save.stars || {}) };
    this.gold = Math.max(0, this.save.gold || 0);
    this.resetStats();

    this.mode = 'run';
    this.paused = false;
    // 환생 메타 가속: 초기 침투 섹터 (이전 최고 섹터 비례 + 최소 스킵)
    const ratioSkip = Math.floor(((this.save.best && this.save.best.round) || 0) * (this.stats.startSectorRatio || 0));
    const skipAmt = Math.max(Math.floor(this.stats.startSectorSkip || 0), ratioSkip);
    const startSec = Math.max(1, 1 + skipAmt);
    this.round = startSec;
    this.timeMax = runTimeMax(this.stats);
    this.timeLeft = this.timeMax;
    this.bannerHold = BASE.bannerGrace;
    this._bestAtRunStart = (this.save.best && this.save.best.round) || 0;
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
    this.pendingTrialReadyId = null;
    this.hitstop = 0;
    this.breakHold = 0;
    this.endHold = 0;

    this.slashGateT = 0;
    this.pendingSlash = null;
    this.lastHitInsidePt = null;
    this.comboStacks = 0;
    this.comboTimer = 0;
    this.weakComboT = 0;
    this.weakCritLeft = 0;
    this.slashProcWindowT = 0;
    this.synergyCdReducedThisSec = 0;
    this.synergyCdSecT = 0;
    this.trail = [];
    this.hitstopCooldown = 0;
    this.orbital = [];
    this.orbitalCd = this.stats.orbitalLv > 0 ? 0.6 : 0;
    this.orbitalIdx = 0;
    this.thermalBeam = { active: false, cd: 2.5, timer: 0, heat: 0, tickCd: 0, tx: this.cx, ty: this.cy };
    this.slashStacks = BALANCE.startStacks + Math.max(0, this.stats.startStackBonus || 0);
    this.synergyStacks = 0;
    this.slashHitCounter = 0;
    this.autoCutterCd = this.stats.autoCutterLv > 0 ? this.effectiveAutoCutterInterval() * 0.5 : 0;
    this.armedSkill = null;
    this.skillCd = { vcut: 0, zslash: 0, tristrike: 0, timecross: 0 };
    this.runeGcd = 0;
    this.runeGcdLast = 0;
    this.runeCritWindowT = 0;
    this.runKillTimeEarned = 0;
    this.runRuneTimeEarned = 0;
    this.runWeakTimeEarned = 0;
    this.gesturePts = [];
    this.gestureActive = false;
    this.bufferedPattern = null;
    this.overkill = null;
    this.overkillQueue = [];
    this.overkillTimer = 0;
    this.overkillChainActive = false;
    this.overkillChainKills = 0;
    this.overkillTimerFreeze = false;
    this._notifiedTrials = new Set();
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;
    this.tutorialFreeze = (!this.activeTrial && startSec === 1 && !this.save.slashGuideDone);
    this.orbitNodes = [];
    this.guideLine = null;
    this.guideLineCd = 1.6;
    this.stroke = null;
    this.seals = [];
    this.lastResult = null;
    this.events = [];

    this.spawnTarget(startSec);
    this.refreshTabs(true);
    this.events.push({ type: 'runStart', round: startSec, chapter: this.currentChapter() });
    this.notifyTrialReadyIfNeeded(startSec);
  }

  // P2-11: 순차 승급 시련 검증 (prevTrial 클리어 필수) + P0-3 / P2-13: TRIALS[].hp 직접 사용
  startTrial(trialId) {
    const tr = TRIAL_BY_ID[trialId];
    if (!tr) return { ok: false, reason: 'invalid' };
    if ((this.save.trialsCleared || []).includes(trialId)) return { ok: false, reason: 'already_cleared' };
    if (!trialCanChallenge(tr, this.save, this.round)) return { ok: false, reason: 'locked' };

    this.activeTrial = tr;
    this.stars = { ...(this.save.stars || {}) };
    this.gold = Math.max(0, this.save.gold || 0);
    this.resetStats();

    this.mode = 'run';
    this.paused = false;
    this.round = tr.round;
    this.timeMax = tr.timeLimit;
    this.timeLeft = tr.timeLimit;
    this.bannerHold = BASE.bannerGrace;
    this._bestAtRunStart = (this.save.best && this.save.best.round) || 0;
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
    this.pendingTrialReadyId = null;
    this.hitstop = 0;
    this.breakHold = 0;
    this.endHold = 0;

    this.slashGateT = 0;
    this.pendingSlash = null;
    this.lastHitInsidePt = null;
    this.comboStacks = 0;
    this.comboTimer = 0;
    this.weakComboT = 0;
    this.weakCritLeft = 0;
    this.slashProcWindowT = 0;
    this.synergyCdReducedThisSec = 0;
    this.synergyCdSecT = 0;
    this.trail = [];
    this.hitstopCooldown = 0;
    this.slashStacks = 3 + Math.max(0, this.stats.startStackBonus || 0);
    this.synergyStacks = 0;
    this.slashHitCounter = 0;
    this.hoverSlashCd = 0;
    this.armedSkill = null;
    this.skillCd = { vcut: 0, zslash: 0, tristrike: 0, timecross: 0 };
    this.runeGcd = 0;
    this.runeGcdLast = 0;
    this.runeCritWindowT = 0;
    this.runKillTimeEarned = 0;
    this.runRuneTimeEarned = 0;
    this.runWeakTimeEarned = 0;
    this.gesturePts = [];
    this.gestureActive = false;
    this.bufferedPattern = null;
    this.overkill = null;
    this.overkillQueue = [];
    this.overkillTimer = 0;
    this.overkillChainActive = false;
    this.overkillChainKills = 0;
    this.overkillTimerFreeze = false;
    this._notifiedTrials = new Set();
    this.nextFirstStrike = false;
    this.usedFirstStrikeOnBoss = false;
    this.tutorialFreeze = false;
    this.orbitNodes = [];
    this.guideLine = null;
    this.guideLineCd = 1.6;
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
    // P0-3 / P2-13: TRIALS[].hp를 실제 체력으로 직접 사용!
    const maxHp = Math.max(100, Math.round(tr.hp * (this.stats.hpMul || 1)));
    const shieldPct = (tr.gimmick.shieldPct || 0.22) * (this.stats.bossShieldMul || 1);
    const maxShield = Math.round(maxHp * shieldPct);
    this.target = {
      round: tr.round, tier, wall: true, trial: tr,
      model: bossModelSpec(tr.round, tr),
      special: { name: tr.kr, desc: tr.gimmickDesc, ...tr.gimmick },
      maxHp, hp: maxHp, maxShield, shield: maxShield,
      value: bossValue(tr.round) * 2,
      seed: (tr.round * 7919 + 4242) >>> 0,
      stage: 0, phase: 0, flash: 0, recoil: 0, rot: 0, spawnT: 0, broken: false, hitOnce: false,
      scars: [], scarIntensity: 0, lastCutCoords: null,
    };
    this.shape = this.shapeFor(tier);
    this.seals = [];
    this.sealCd = 1.2;
    this.bossSkillCd = tr.gimmick.drainEvery || 5.0;
    this.shieldRegenCd = 5.0;
    if (this.effectiveWeakChance() > 0 && this.rng() < this.effectiveWeakChance()) this.spawnSeal();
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
      model: bossModelSpec(round, null),
      maxHp, hp: maxHp, maxShield, shield: maxShield,
      value: Math.round(bossValue(round) * (wall ? this.stats.bossGoldMul : 1)),
      seed: (round * 2654435761 + 1013904223) >>> 0,
      stage: 0, phase: 0, flash: 0, recoil: 0, rot: 0, spawnT: 0, broken: false, hitOnce: false,
      scars: [], scarIntensity: 0, lastCutCoords: null,
    };
    this.shape = this.shapeFor(tier);
    this.seals = [];
    this.sealCd = 1.4;
    this.bossSkillCd = special && special.drainEvery ? special.drainEvery : 5.0;
    this.shieldRegenCd = 5.0;
    this.usedFirstStrikeOnBoss = false;
    this.orbitNodes = [];
    if (round % 10 === 0) {
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        this.orbitNodes.push({
          angle: ang,
          dist: 1.18,
          x: this.cx + Math.cos(ang) * this.shape.rx * 1.18,
          y: this.cy + Math.sin(ang) * this.shape.ry * 1.18,
        });
      }
    }
    this.guideLine = null;
    this.guideLineCd = (round % 5 === 0) ? 1.4 : 99;
    // 회로를 사기 전에도 약점을 겪어 보도록 3·6·9섹터에서 하나씩 반드시 드러난다
    if (round <= 9 && round % 3 === 0) {
      this.spawnSeal(true);
      this.seals[0].life = 8;
      this.events.push({ type: 'weakIntro' });
    }
    // #14: 기본 약점 노출 확률 0%, 해금(6%+) 후 확률에 따라 노출
    if (this.effectiveWeakChance() > 0 && this.rng() < this.effectiveWeakChance()) this.spawnSeal();
  }

  setPointer(x, y) { this.pointer.x = x; this.pointer.y = y; }

  // ─────────────────────────────────────────────────────────── 1. 참격 단일화
  chord(x1, y1, x2, y2) {
    const r = this.stats.rangeMul || 1;
    return chordInfo(this.cx, this.cy, this.shape.rx * r, this.shape.ry * r, x1, y1, x2, y2);
  }

  slash(x1, y1, x2, y2) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (this.armedSkill) return 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return 0;
    const ux = dx / len;
    const uy = dy / len;

    let zigzagTriggered = false;
    if (!this.stroke) {
      this.stroke = { x1, y1, x2, y2, len, insideTravel: 0, prevUx: ux, prevUy: uy };
    } else {
      const dot = this.stroke.prevUx * ux + this.stroke.prevUy * uy;
      this.stroke.x2 = x2;
      this.stroke.y2 = y2;
      this.stroke.len += len;
      this.stroke.prevUx = ux;
      this.stroke.prevUy = uy;
      if (dot < BALANCE.slashZigzagDot && this.stroke.len >= BASE.minStroke) {
        zigzagTriggered = true;
      }
    }

    const c = this.chord(this.stroke.x1, this.stroke.y1, this.stroke.x2, this.stroke.y2);
    if (!c.hit) return 0;

    const r = (this.stats.rangeMul || 1) * 1.08;
    const inside = Math.hypot((x2 - this.cx) / (this.shape.rx * r), (y2 - this.cy) / (this.shape.ry * r)) <= 1;
    if (inside) this.stroke.insideTravel += len;

    const exited = !inside;
    const insideAuto = inside && (zigzagTriggered || this.stroke.insideTravel >= BALANCE.slashInsideAutoCutPx) && this.stroke.len >= BASE.minStroke;
    if ((exited && this.stroke.len >= BASE.minStroke) || insideAuto) {
      const st = this.stroke;
      this.stroke = null;
      // 지터 방지 가드: 정직한 40px 이상 스와이프는 항상 통과, 짧은 지터는 18px 이상 이동 시만 성립
      if (st.len < 40 && !insideAuto && this.lastHitInsidePt) {
        const moved = Math.hypot(c.mx - this.lastHitInsidePt.x, c.my - this.lastHitInsidePt.y);
        if (moved < BALANCE.slashMinTravelPx) return 0;
      }
      if (this.slashGateT > 0) {
        this.pendingSlash = { c, stroke: st };
        return 0;
      }
      return this.executeSlash(c, st);
    }
    return 0;
  }

  endStroke() {
    const st = this.stroke;
    this.stroke = null;
    if (!st || this.mode !== 'run' || this.armedSkill) return 0;
    if (st.len < BASE.minStroke) return 0;
    const c = this.chord(st.x1, st.y1, st.x2, st.y2);
    if (!c.hit) return 0;
    if (this.slashGateT > 0) {
      this.pendingSlash = { c, stroke: st };
      return 0;
    }
    return this.executeSlash(c, st);
  }

  executeSlash(c, stroke) {
    this.bannerHold = 0; // 첫 참격 시 배너 유예 즉시 해제하고 전투 돌입
    if (this.tutorialFreeze) {
      this.tutorialFreeze = false;
      this.save.slashGuideDone = true;
      this.saveGame();
      this.events.push({ type: 'tutorialUnfreeze' });
    }
    this.slashGateT = BALANCE.slashMinInterval;
    this.lastHitInsidePt = { x: c.mx, y: c.my };

    this.comboStacks = this.comboTimer > 0
      ? Math.min(BALANCE.slashComboMaxStacks, (this.comboStacks || 0) + 1)
      : 1;
    this.comboTimer = BALANCE.slashComboWindow;

    const ch = this.currentChapter();
    const chEdge = this.activeTrial && this.activeTrial.gimmick.edgeMul
      ? this.activeTrial.gimmick.edgeMul
      : (ch.edgeMul || 1);
    const chSlashDmg = this.activeTrial && this.activeTrial.gimmick.slashDmgMul
      ? this.activeTrial.gimmick.slashDmgMul
      : (ch.slashDmgMul || 1);

    const centerThresh = Math.min(BALANCE.iaiCenterDistMax, BALANCE.iaiCenterDistBase + (this.stats.iaiCenterBonus || 0));
    const isOuterEdge = c.centerDist > centerThresh;
    let kind = 'slash';
    let mult = 1.0;
    let forceCrit = this.runeCritWindowT > 0 || (this.weakCritLeft > 0);
    if (this.weakCritLeft > 0) this.weakCritLeft--;

    if (isOuterEdge) {
      kind = 'edge';
      // 심연의 눈 유물: 외곽 스침 피해 0 대신 중심 일섬 극대화
      mult = this.stats.relicFlags.zeroEdge ? 0 : BALANCE.edgeMult * this.stats.edgeMul * chEdge;
    } else if (c.through && c.frac >= 0.45) {
      kind = 'iai';
      mult = Math.min(BALANCE.iaiMultCap, BALANCE.iaiMult + (this.stats.iaiBonus || 0));
    } else {
      kind = 'slash';
      mult = BALANCE.normalMult + Math.min(0.35, c.frac * 0.3);
    }

    let dmg = this.power * mult * BALANCE.slashContactMul * this.comboMul() * (this.stats.slashDmgMul || 1) * chSlashDmg;
    if (stroke && stroke.isHover) dmg *= BALANCE.hoverSlashRatio;

    // Phase 4: 5/10배수 보스 일섬 가이드라인 (±22° 정렬 시 3.0x 확정 일섬)
    if (this.guideLine && this.guideLine.life > 0 && stroke && !stroke.isHover) {
      const sAng = Math.atan2(stroke.y2 - stroke.y1, stroke.x2 - stroke.x1);
      let diff = Math.abs(((sAng - this.guideLine.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > Math.PI * 0.5) diff = Math.PI - diff;
      const tol = (BALANCE.guideLineAngleDeg * Math.PI) / 180;
      if (diff <= tol) {
        kind = 'iai';
        dmg *= BALANCE.guideLineMult;
        forceCrit = true;
        this.guideLine = null;
        this.guideLineCd = 2.8;
        this.events.push({ type: 'guideCut', x: c.mx, y: c.my });
      }
    }

    // Phase 4: 10배수 격벽 보스 공전 보호 노드 파괴 시 스킬 충전 +2
    if (this.orbitNodes && this.orbitNodes.length && stroke) {
      const sx1 = stroke.x1, sy1 = stroke.y1, sx2 = stroke.x2, sy2 = stroke.y2;
      const sdx = sx2 - sx1, sdy = sy2 - sy1;
      const sl2 = Math.max(1, sdx * sdx + sdy * sdy);
      for (let i = this.orbitNodes.length - 1; i >= 0; i--) {
        const nd = this.orbitNodes[i];
        const t = Math.max(0, Math.min(1, ((nd.x - sx1) * sdx + (nd.y - sy1) * sdy) / sl2));
        const px = sx1 + sdx * t, py = sy1 + sdy * t;
        if (Math.hypot(nd.x - px, nd.y - py) <= 28) {
          this.orbitNodes.splice(i, 1);
          this.synergyStacks = Math.min(BALANCE.synergyMaxStacks, (this.synergyStacks || 0) + 2);
          this.events.push({ type: 'orbitBreak', x: nd.x, y: nd.y });
          if (this.target && this.target.shield > 0) {
            this.target.shield = Math.max(0, this.target.shield - Math.round(this.target.maxShield * 0.18));
          }
        }
      }
    }
    // 환생 4번 고속 해체 임계치: 기본 절단력 대비 임계 비율 이하 하위 모노리스 즉시 파쇄!
    if (this.target && !this.activeTrial && this.stats.instantBreakRatio > 0 && mult > 0) {
      const threshHp = this.power * this.stats.instantBreakRatio;
      if (this.target.maxHp <= threshHp) dmg = Math.max(dmg, this.target.hp + this.target.shield + this.power);
    }
    const seal = this.sealNear(c.mx, c.my, 58) || this.sealAlong(stroke.x1, stroke.y1, stroke.x2, stroke.y2, 48);
    if (seal) dmg = this.hitSeal(seal, dmg);

    // #8 연쇄 영향 rate-limit: 0.12초 창당 1회만 부가 효과(스택/약점/예열/발도) 인정
    const allowRateProc = this.slashProcWindowT <= 0;
    if (allowRateProc) {
      this.slashProcWindowT = BALANCE.slashRateWindow;
      this.addSlashStack(1);
      if (this.stats.extraStackChance > 0 && this.rng() < this.stats.extraStackChance) this.addSlashStack(1);

      // #14: 참격 적중 시 약점 노출 확률(해금 시 6%+) 판정으로 약점 생성
      const wChance = this.effectiveWeakChance();
      if (!seal && wChance > 0 && this.seals.length < this.effectiveWeakMax() && this.rng() < wChance) {
        this.spawnSeal();
      }

      // #20: 참격 → 패턴 예열 시너지 (오버드라이브 코일 시 2배 충전)
      const synBase = kind === 'iai' ? 2 : 1;
      const synAdd = this.stats.relicFlags.doubleSynergy ? synBase * 2 : synBase;
      this.synergyStacks = Math.min(BALANCE.synergyMaxStacks, (this.synergyStacks || 0) + synAdd);
      const rawCdRed = (kind === 'iai' ? BALANCE.synergyCdReduceIai : BALANCE.synergyCdReduceSlash) * (this.stats.synergyCdMul || 1);
      const availRed = Math.max(0, BALANCE.synergyCdReduceCapPerSec - (this.synergyCdReducedThisSec || 0));
      const cdRed = Math.min(rawCdRed, availRed);
      if (cdRed > 0) {
        this.synergyCdReducedThisSec = (this.synergyCdReducedThisSec || 0) + cdRed;
        for (const id of Object.keys(this.skillCd)) {
          if (this.skillCd[id] > 0) this.skillCd[id] = Math.max(0, this.skillCd[id] - cdRed);
        }
      }
    }

    // P2-8: 첫 판 튜토리얼 — 스택이 1번 패턴 조건에 처음 도달하면 안내 이벤트 발송
    if (this.save.tutorial && !this._tutShown && this.slashStacks >= this.skillStackCost('vcut')) {
      this._tutShown = true;
      this.events.push({ type: 'tutorialRune' });
    }

    // #7 Module A: 모노리스 중심 기준 로컬 좌표(dx, dy)에 절단 흔적 각인
    if (this.target) {
      this.target.lastCutCoords = { x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2 };
      const scars = this.target.scars || (this.target.scars = []);
      const scar = {
        dx1: stroke.x1 - this.cx,
        dy1: stroke.y1 - this.cy,
        dx2: stroke.x2 - this.cx,
        dy2: stroke.y2 - this.cy,
        kind,
        glow: kind === 'iai' ? 1.0 : kind === 'slash' ? 0.65 : 0.35,
      };
      scars.push(scar);
      if (scars.length > BALANCE.scarMaxVisible) {
        const old = scars.shift();
        this.target.scarIntensity = (this.target.scarIntensity || 0) + (old.kind === 'iai' ? 1.5 : 1.0);
        scar.glow = Math.min(1.8, scar.glow + 0.25);
      }
    }

    // 3.2 N_hit 다중 위상 절단 버킷: 코어 노드로 1회 참격당 2~4타격 발동!
    const nHits = Math.max(1, Math.floor(this.stats.multiCut || 1));
    let dealt = 0;
    for (let h = 0; h < nHits; h++) {
      if (!this.target || this.target.broken) break;
      dealt += this.applyDamage(dmg, {
        source: 'slash', kind, heavy: kind === 'iai' && h === 0, forceCrit,
        x: c.mx + (h > 0 ? (this.rng() - 0.5) * 44 : 0),
        y: c.my + (h > 0 ? (this.rng() - 0.5) * 44 : 0),
        x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
        seal: !!seal && h === 0, edge: kind === 'edge',
      });
    }

    this.events.push({
      type: 'cut', kind, x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
      mx: c.mx, my: c.my, frac: c.frac, dmg: dealt, seal: !!seal, combo: this.comboStacks,
    });

    // 히트스톱 (중첩 금지, 최소 0.16초 간격)
    if (this.hitstopCooldown <= 0 && this.hitstop <= 0 && this.target && !this.target.broken) {
      this.hitstop = kind === 'iai' ? HITSTOP : 0.036;
      this.hitstopCooldown = 0.14;
    }

    if (allowRateProc && this.stats.relicFlags.burst4Mul && this.target && !this.target.broken) {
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
    this.slashStacks = Math.max(0, Math.min(this.maxSlashStacks(), (this.slashStacks | 0) + n));
  }

  // ─────────────────────────────────────────────────────────── 2. 좌클릭 직접 드래그 패턴 스킬 (#22 입력 분리+버퍼링 · 공통 GCD 삭제)
  canArmSkill(skillId, { allowDuringTransition = false } = {}) {
    const sk = RUNE_SKILL_BY_ID[skillId];
    if (!sk) return false;
    if (allowDuringTransition ? !this.isCombatActive() : this.mode !== 'run') return false;
    if (!runeSkillUnlocked(skillId, this.save)) return false;
    if ((this.skillCd[skillId] || 0) > 0) return false;
    if (this.slashStacks < this.skillStackCost(skillId)) return false;
    return true;
  }

  armSkill(skillId) {
    if (this.armedSkill === skillId) {
      this.armedSkill = null;
      return { ok: true, armed: null };
    }
    if (!this.canArmSkill(skillId, { allowDuringTransition: true })) return { ok: false };
    this.armedSkill = skillId;
    this.stroke = null;
    this.events.push({ type: 'skillArmed', skillId });
    return { ok: true, armed: skillId };
  }

  cancelArmedSkill() {
    this.armedSkill = null;
    this.bufferedPattern = null;
  }

  // #22: 보스 연속 처치 / break / 히트스톱 / 스폰 전환 중에도 드로잉 수집 절대 차단·초기화 금지!
  beginGesture(x, y) {
    if (!this.isCombatActive()) return;
    this.gestureActive = true;
    this.gesturePts = [{ x, y }];
  }

  moveGesture(x, y) {
    if (!this.gestureActive) return;
    const prev = this.gesturePts[this.gesturePts.length - 1];
    if (!prev || Math.hypot(x - prev.x, y - prev.y) >= 5) {
      this.gesturePts.push({ x, y });
    }
  }

  // #22 + #19: $1 Unistroke 판별 + 전환/연쇄/히트스톱 중이면 입력 버퍼(bufferedPattern)에 예약 후 즉시 발동!
  finishGesture() {
    if (!this.gestureActive) return { ok: false, reason: 'inactive' };
    const pts = this.gesturePts.slice();
    this.gestureActive = false;
    this.gesturePts = [];

    const targetId = this.armedSkill;
    const rec = recognizeGesture(pts, targetId);
    if (!rec.matched) {
      if (targetId) this.events.push({ type: 'gestureFail', skillId: targetId, reason: rec.reason });
      return { ok: false, reason: rec.reason || 'mismatch', pts, wasArmed: !!targetId };
    }

    const skillId = targetId || rec.skillId;
    const unlocked = runeSkillUnlocked(skillId, this.save);
    if (!unlocked) {
      if (targetId) this.armedSkill = null;
      return { ok: false, reason: 'locked', skillId, pts, wasArmed: !!targetId };
    }

    // #22 입력 버퍼링: 섹터 전환(break)·오버킬 연쇄 도중 패턴 완성 시 버리지 않고 예약!
    if (!this.isTargetHittable()) {
      const cost = this.skillStackCost(skillId);
      const cdRemain = this.skillCd[skillId] || 0;
      if (this.slashStacks >= cost && cdRemain <= BALANCE.inputBufferTtl) {
        this.armedSkill = null;
        this.bufferedPattern = { skillId, pts, ttl: BALANCE.inputBufferTtl };
        this.events.push({ type: 'patternBuffered', skillId });
        return { ok: true, buffered: true, skillId };
      }
      if (targetId) this.armedSkill = null;
      const reason = (this.skillCd[skillId] || 0) > 0 ? 'cooldown' : 'no_stack_or_cd';
      return { ok: false, reason, skillId, pts, wasArmed: !!targetId };
    }

    if (!this.canArmSkill(skillId)) {
      if (targetId) this.armedSkill = null;
      const reason = (this.skillCd[skillId] || 0) > 0 ? 'cooldown' : 'no_stack_or_cd';
      return { ok: false, reason, skillId, pts, wasArmed: !!targetId };
    }
    this.armedSkill = null;
    return this.castRuneSkill(skillId, pts);
  }

  tryFlushBufferedPattern() {
    if (!this.bufferedPattern) return false;
    if (!this.isTargetHittable()) return false;
    const bp = this.bufferedPattern;
    if (!this.canArmSkill(bp.skillId)) return false;
    this.bufferedPattern = null;
    this.castRuneSkill(bp.skillId, bp.pts);
    return true;
  }

  castRuneSkill(rawSkillId, pts = []) {
    const sk = RUNE_SKILL_BY_ID[rawSkillId];
    const skillId = sk ? sk.id : rawSkillId;
    if (!sk || !this.target || this.target.broken) return { ok: false };
    const cost = this.skillStackCost(skillId);
    if (this.slashStacks < cost || (this.skillCd[skillId] || 0) > 0) {
      return { ok: false };
    }

    this.bannerHold = 0;
    this.slashStacks -= cost;

    // 공통 쿨타임 삭제 · 개별 쿨타임만 적용 (점근 하한 4.5~9.0s)
    this.skillCd[skillId] = this.effectiveRuneCd(skillId);
    this.runeGcd = 0;

    // 프리즘 축전기 유물: 패턴 발동 후 확정 치명 창
    if (this.stats.relicFlags.runeCritWindow > 0) {
      this.runeCritWindowT = Math.max(this.runeCritWindowT, this.stats.relicFlags.runeCritWindow);
    }
    // 크로노 공명기 유물: 패턴 발동 시 잔여 시간 연장 (런당 상한 엄격 준수 — 원점 리셋 방지!)
    if (this.stats.relicFlags.runeTimeAdd > 0 && this.runRuneTimeEarned < BALANCE.runeTimeRunCap) {
      const add = Math.min(this.stats.relicFlags.runeTimeAdd, BALANCE.runeTimeRunCap - this.runRuneTimeEarned);
      this.runRuneTimeEarned += add;
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + add);
    }

    // #20 + Module A: 참격 예열 시너지 소비 + 절단 흔적 공명 배율 통합
    const synStacks = this.synergyStacks || 0;
    const synMul = this.synergyDamageMul();
    this.synergyStacks = 0;
    const scarsNow = this.target && Array.isArray(this.target.scars) ? this.target.scars : [];
    const effectiveScars = scarsNow.length + (this.target ? (this.target.scarIntensity || 0) : 0);
    const scarMul = scarResonanceMul(effectiveScars);
    const scarsSnapshot = scarsNow.slice();
    if (this.target) {
      this.target.scars = [];
      this.target.scarIntensity = 0;
    }
    const pwrLv = Math.max(this.patternLevel(skillId), this.patternSpecLevel(skillId, 'power'));
    const spLv = this.patternSpecLevel(skillId, 'special');
    const patLvMul = 1 + pwrLv * (skillId === 'timecross' ? 0.30 : 0.25);

    this.runeCasts++;
    // Part 2/3: 스킬 1단계 히트스톱은 50~75ms로 제한
    this.hitstop = Math.max(this.hitstop, scarsSnapshot.length > 0 ? 0.075 : 0.065);

    if (this.save.tutorial) {
      this.save.tutorial = false;
      this.saveGame();
    }

    const forceCrit = !!this.stats.runeForceCrit || skillId === 'tristrike' || skillId === 'timecross';
    const baseDmg = this.power * sk.dmgMul * this.stats.runeMul * patLvMul * synMul * scarMul;
    let totalDealt = 0;

    this.events.push({
      type: 'runeSkill', skillId, pts, x: this.cx, y: this.cy,
      color: sk.color, synergyStacks: synStacks, synergyMul: synMul, scarMul,
    });
    if (scarsSnapshot.length > 0) {
      this.events.push({ type: 'scarResonance', scars: scarsSnapshot, mul: scarMul, x: this.cx, y: this.cy });
    }

    if (skillId === 'vcut') {
      // 패턴 1 (V): 420% 광역 절단 + 동결 (특화 강화 시 +0.35초/lv)
      this.freezeT = Math.max(this.freezeT, 1.5 + spLv * 0.35);
      totalDealt = this.applyDamage(baseDmg, {
        source: 'rune', skillId, heavy: true, forceCrit, shieldMul: 1.5,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.7, y1: this.cy + this.shape.ry * 0.25,
        x2: this.cx + this.shape.rx * 1.7, y2: this.cy - this.shape.ry * 0.25,
      });
    } else if (skillId === 'zslash') {
      // 패턴 2 (Z): 고속 지그재그 연쇄 (특화 강화 시 +1타 & 보호막 배율 +0.5x/lv)
      const hits = (sk.hits || 3) + spLv;
      const triAngles = [-0.55, 0.55, 0.0];
      for (let i = 0; i < hits; i++) {
        if (!this.target || this.target.broken) break;
        const a = triAngles[i % triAngles.length];
        const ox = this.cx + (this.rng() - 0.5) * this.shape.rx * 0.65;
        const oy = this.cy + (this.rng() - 0.5) * this.shape.ry * 0.65;
        const rad = this.shape.rx * 1.5;
        totalDealt += this.applyDamage(baseDmg, {
          source: 'rune', skillId, heavy: i === hits - 1, forceCrit, shieldMul: 2.5 + spLv * 0.5,
          x: ox, y: oy,
          x1: ox - Math.cos(a) * rad, y1: oy - Math.sin(a) * rad,
          x2: ox + Math.cos(a) * rad, y2: oy + Math.sin(a) * rad,
        });
      }
    } else if (skillId === 'tristrike') {
      // 패턴 3 (△): 확정 치명 대절단 + 보호막 즉시 붕괴 + 약점 탐지 (특화 시 +1개 & 피해 +15%/lv)
      if (this.target.shield > 0) {
        this.target.shield = 0;
        this.events.push({ type: 'shieldBreak', x: this.cx, y: this.cy });
      }
      totalDealt = this.applyDamage(baseDmg * (1 + spLv * 0.15), {
        source: 'rune', skillId, heavy: true, forceCrit: true,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.8, y1: this.cy - this.shape.ry * 1.15,
        x2: this.cx + this.shape.rx * 1.8, y2: this.cy + this.shape.ry * 1.15,
      });
      if (this.target && !this.target.broken) {
        for (let i = 0; i < 2 + spLv; i++) this.spawnSeal(true);
      }
    } else if (skillId === 'timecross') {
      // 패턴 4 (⋈ 최종 필살기): 초신성 붕괴 + 동결 + 약점 3개 + 처치 보상 (특화 시 보상 +25%/lv & 동결 +0.35초/lv)
      this.freezeT = Math.max(this.freezeT, 2.0 + spLv * 0.35);
      totalDealt = this.applyDamage(baseDmg, {
        source: 'rune', skillId, heavy: true, forceCrit: true, shieldMul: 2.0,
        rewardBonus: (sk.rewardBonus || 0.5) + spLv * 0.25,
        x: this.cx, y: this.cy,
        x1: this.cx - this.shape.rx * 1.9, y1: this.cy + this.shape.ry * 0.45,
        x2: this.cx + this.shape.rx * 1.9, y2: this.cy - this.shape.ry * 0.45,
      });
      if (this.target && !this.target.broken) {
        for (let i = 0; i < 3; i++) this.spawnSeal(true);
      }
    }
    return { ok: true, skillId, dmg: totalDealt, synergyMul: synMul };
  }

  // ─────────────────────────────────────────────────────────── 약점 노출 (Ch3 상한 반영)
  effectiveWeakMax() {
    const ch = this.currentChapter();
    const raw = this.stats.weakMax || 0;
    return ch.weakCap > 0 ? Math.min(raw, ch.weakCap) : raw;
  }

  spawnSeal(force = false) {
    if (!this.target || this.target.broken) return;
    const cap = force ? Math.max(3, this.effectiveWeakMax()) : this.effectiveWeakMax();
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
    // 영점 조준경 유물: 약점 관통 시 3초간 콤보 +40% & 다음 3타 확정 치명!
    if (this.stats.relicFlags.weakComboBoost > 0) {
      this.weakComboT = 3.0;
      this.weakCritLeft = Math.max(this.weakCritLeft || 0, this.stats.relicFlags.weakCritCharges || 3);
    }
    // 약점 연쇄 공명 회로: 약점 관통 시 예열 스택 추가 + 즉시 새 약점 생성 확률
    if (this.stats.weakSynergyAdd > 0) {
      this.synergyStacks = Math.min(BALANCE.synergyMaxStacks, (this.synergyStacks || 0) + this.stats.weakSynergyAdd);
    }
    if (this.stats.weakChainChance > 0 && this.rng() < this.stats.weakChainChance) {
      this.spawnSeal(true);
    }
    // 균열의 모래시계 유물: 런당 상한 2.5초 내 약점 관통 시 시간 연장
    if (this.stats.relicFlags.weakTime && this.runWeakTimeEarned < 2.5) {
      const add = Math.min(this.stats.relicFlags.weakTime, 2.5 - this.runWeakTimeEarned);
      this.runWeakTimeEarned += add;
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + add);
    }
    return baseDmg * this.stats.weakMult;
  }

  // ─────────────────────────────────────────────────────────── 3. 피해 적용 (독립 곱연산 버킷 + NaN 가드)
  applyDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    const rawSafe = safeNum(raw, 0);
    if (!(rawSafe > 0)) return 0;

    const t = this.target;
    const flags = this.stats.relicFlags || {};
    let dmg = opts.final ? rawSafe : rawSafe * safeNum(this.stats.dmgMul, 1);
    let crit = false;

    if (!opts.final) {
      // M_stack 독립 곱연산 버킷
      dmg *= effectiveStackMul(this.slashStacks, this.stats.stackK);

      // 선제 일격 회로 (남쪽 분기): 새 모노리스 첫 타격 피해 증폭
      if (!t.hitOnce && !opts.overkill) {
        t.hitOnce = true;
        if (this.stats.firstHitBonus > 0) dmg *= 1 + this.stats.firstHitBonus;
      }

      if (!opts.overkill && this.orbitNodes && this.orbitNodes.length > 0) {
        dmg *= (1 - BALANCE.orbitNodeDmgResist);
      }

      // 공허의 왕관: 남은 시간 2.0초 이하일 때 절단력·치명타 급증
      const last2On = this.timeLeft <= 2.0 && (flags.last2sMul > 1 || flags.last2sCrit > 0);
      const last3On = this.timeLeft <= 3.0 && this.stats.last3sMul > 1;
      const rawCrit = this.stats.crit + (last2On ? (flags.last2sCrit || 0) : 0);
      const critSpec = effectiveCritSpec(rawCrit, this.stats.critMult, this.stats.critOverflowConv || BALANCE.critOverflowConv);
      crit = !!opts.forceCrit || (!opts.noCrit && this.rng() < critSpec.chance);
      if (crit) {
        dmg *= critSpec.mult;
        if (this.stats.critBurstMul > 0 && !opts.proc) dmg *= 1 + this.stats.critBurstMul;
        this.crits++;
      }
      if (last2On && flags.last2sMul > 1) dmg *= flags.last2sMul;
      if (last3On) dmg *= safeNum(this.stats.last3sMul, 1);
    }
    dmg = Math.max(1, Math.round(safeNum(dmg, 1)));

    let rem = dmg;
    let shieldDealt = 0;
    let brokeShield = false;
    if (t.shield > 0) {
      const sm = (opts.shieldMul || 1) * (flags.shieldDmgMul || 1);
      const eff = Math.round(rem * sm);
      if (eff >= t.shield) {
        shieldDealt = t.shield;
        rem = Math.max(0, Math.round((eff - t.shield) / sm));
        t.shield = 0;
        brokeShield = true;
        this.events.push({ type: 'shieldBreak', x: opts.x || this.cx, y: opts.y || this.cy });
      } else {
        shieldDealt = eff;
        t.shield -= eff;
        rem = 0;
      }
    }
    // 방벽 분쇄기 유물: 보호막 붕괴 시 치명 폭발 추가 피해!
    if (brokeShield && flags.shieldBreakBurst > 0) {
      rem += Math.round(this.power * flags.shieldBreakBurst * this.stats.dmgMul);
    }

    const hpBefore = t.hp;
    const hpDealt = Math.min(hpBefore, rem);
    const excessRaw = Math.max(0, rem - hpBefore);
    t.hp = Math.max(0, hpBefore - hpDealt);

    const real = hpDealt + shieldDealt;
    this.damage += real;
    this.hits += 1;
    if (this.hits === 1 && !this.save.slashGuideDone) {
      this.save.slashGuideDone = true;
      this.saveGame();
    }

    let gold = safeNum((hpDealt / Math.max(1, t.maxHp)) * t.value * this.stats.goldMul, 0);
    // 연쇄 주조기 유물: 오버킬 연쇄 1회당 해당 섹터 가공 자금 보너스 누적!
    if (opts.overkill && flags.overkillGoldPerChain > 0) {
      gold *= 1 + Math.max(1, opts.chain || 1) * flags.overkillGoldPerChain;
    }
    if (opts.rewardBonus > 0) gold *= 1 + opts.rewardBonus;
    this.gold = safeNum(this.gold + gold, this.gold);
    this.save.gold = Math.floor(this.gold);
    this.goldBank = safeNum(this.goldBank + gold, this.goldBank);

    t.flash = Math.min(1, t.flash + (opts.heavy ? 1 : 0.55));
    t.recoil = Math.min(1.5, t.recoil + (opts.heavy ? 1.1 : 0.45));

    if (opts.source === 'rune') {
      this.hitstop = Math.max(this.hitstop, HITSTOP * 1.6);
    } else if (!opts.overkill && !opts.proc && this.hitstopCooldown <= 0 && (opts.heavy || crit)) {
      this.hitstop = Math.max(this.hitstop, crit ? HITSTOP * 1.15 : HITSTOP * 0.95);
      this.hitstopCooldown = 0.16;
    }

    this.events.push({
      type: 'hit', dmg: real, crit, heavy: !!opts.heavy,
      source: opts.source || 'slash', kind: opts.kind || 'slash',
      x: opts.x || this.cx, y: opts.y || this.cy,
      frac: t.hp / Math.max(1, t.maxHp), seal: !!opts.seal, edge: !!opts.edge,
      overkill: !!opts.overkill, chain: opts.chain || 0, gold,
      x1: opts.x1, y1: opts.y1, x2: opts.x2, y2: opts.y2,
    });

    const stage = t.hp / t.maxHp <= 0.2 ? 4 : t.hp / t.maxHp <= 0.4 ? 3 : t.hp / t.maxHp <= 0.6 ? 2 : t.hp / t.maxHp <= 0.8 ? 1 : 0;
    if (stage > t.stage) {
      t.stage = stage;
      this.events.push({ type: 'stage', stage, x: this.cx, y: this.cy });
    }
    if (t.wall && t.special && t.hp > 0) {
      const f = t.hp / t.maxHp;
      if (t.phase === 0 && f <= 0.65) { t.phase = 1; this.triggerBossPhaseShield(t); }
      else if (t.phase === 1 && f <= 0.30) { t.phase = 2; this.triggerBossPhaseShield(t); }
    }

    if (t.hp <= 0) this.onTargetBroken(excessRaw, opts);
    return real;
  }

  triggerBossPhaseShield(t) {
    const pct = (t.special && t.special.shieldPct ? t.special.shieldPct : 0.22) * (this.stats.bossShieldMul || 1);
    const sh = Math.round(t.maxHp * pct);
    t.shield = Math.max(t.shield, sh);
    t.maxShield = Math.max(t.maxShield, t.shield);
    this.events.push({ type: 'bossSkill', kind: 'shield', phase: t.phase, name: t.special.name || '보호막 전개', shield: sh });
  }

  recordRoundPeak(round) {
    if (round > (this.save.best.round || 0)) this.save.best.round = round;
    if (round > (this.save.cycleBestRound || 0)) this.save.cycleBestRound = round;
  }

  // #18: 시련 해금 섹터 도달 시 전투 중단 없이 상단 논블로킹 1.5초 토스트만 1회 발행 (10→11→12 정상 진행!)
  notifyTrialReadyIfNeeded(round) {
    if (this.activeTrial) return;
    for (const tr of TRIALS) {
      if (round >= tr.round && trialCanChallenge(tr, this.save, round)) {
        this.pendingTrialReadyId = tr.id;
        if (!this._notifiedTrials.has(tr.id)) {
          this._notifiedTrials.add(tr.id);
          this.events.push({ type: 'trialReady', round: tr.round, trialId: tr.id });
        }
        break;
      }
    }
  }

  onTargetBroken(excessRaw, opts) {
    const t = this.target;
    t.broken = true;
    this.kills += 1;
    this.save.totalKills = (this.save.totalKills || 0) + 1;

    this.addSlashStack(1);
    if (this.stats.relicFlags.firstStrikeMul) this.nextFirstStrike = true;

    const fallbackCut = {
      x1: this.cx - this.shape.rx * 1.7,
      y1: this.cy + this.shape.ry * 0.35,
      x2: this.cx + this.shape.rx * 1.7,
      y2: this.cy - this.shape.ry * 0.35,
    };
    const cutCoords = (opts.x1 != null && opts.y1 != null && opts.x2 != null && opts.y2 != null)
      ? { x1: opts.x1, y1: opts.y1, x2: opts.x2, y2: opts.y2 }
      : (t.lastCutCoords || fallbackCut);

    if (this.activeTrial) {
      const tr = this.activeTrial;
      if (!this.save.trialsCleared.includes(tr.id)) this.save.trialsCleared.push(tr.id);
      this.save.cores += tr.rewardCores;
      this.save.totalCores += tr.rewardCores;
      this.save.prestige += tr.rewardPrestige;
      this.save.totalPrestige += tr.rewardPrestige;
      this.coresBank += tr.rewardCores;
      this.overkill = null;
      this.overkillQueue = [];
      this.overkillChainActive = false;
      this.overkillTimerFreeze = false;
      this.overkillChainKills = 0;
      this.mode = 'ending';
      this.endHold = 1.05;
      this.hitstop = Math.max(this.hitstop, 0.11);
      this.events.push({ type: 'break', round: t.round, tier: t.tier, wall: true, overkill: !!opts.overkill, x: this.cx, y: this.cy, trial: tr, ...cutCoords });
      this.events.push({ type: 'trialClear', trial: tr });
      this.saveGame();
      return;
    }

    // 파괴 시 잔여 시간 연장 (+t_kill): 직접 처치 시만 + 런당 상한(3.0초) 준수 (초기 시간 리셋 버그 원천 차단!)
    if (!opts.overkill) {
      const rawAdd = effectiveKillTimeBonus(this.stats.killTimeBonus || 0);
      if (rawAdd > 0 && this.runKillTimeEarned < BALANCE.killTimeRunCap) {
        const add = Math.min(rawAdd, BALANCE.killTimeRunCap - this.runKillTimeEarned);
        this.runKillTimeEarned += add;
        this.timeLeft = Math.min(this.timeMax, safeNum(this.timeLeft + add, this.timeLeft));
      }
    }

    const firstPeak = t.round > (this.save.best.round || 0);
    const chainNow = (opts.chain || 0) + 1;
    const coreMul = this.stats.coreMul * (opts.rewardBonus > 0 ? 1 + opts.rewardBonus : 1);
    const cores = coreGain(t.round, coreMul, {
      firstPeak,
      overkillChain: opts.overkill ? chainNow : 0,
    });
    this.coresBank = safeNum(this.coresBank + cores, this.coresBank);
    this.save.cores = safeNum((this.save.cores || 0) + cores, this.save.cores || 0);
    this.save.totalCores = safeNum((this.save.totalCores || 0) + cores, this.save.totalCores || 0);
    this.recordRoundPeak(t.round);
    this.events.push({ type: 'core', amount: cores, round: t.round, wall: isAnyBarrier(t.round) });

    // #18: 시련 해금 섹터 도달/돌파 시 전투를 끊지 않고 다음 섹터(11, 12...)로 자연스럽게 진행!
    this.notifyTrialReadyIfNeeded(t.round);

    // 연속 처치 카운터 업데이트: 2회 이상 연속 처치(overkillChainKills >= 2) 시에만 타이머 일시 정지 발동!
    this.overkillChainKills = opts.overkill ? (this.overkillChainKills + 1) : 1;

    // #21: 감쇠형 오버킬 이월 → 순차 연쇄 파괴 큐 (다음 섹터로 정상 진행, 10R 클램프 완전 제거!)
    const nextRound = t.round + 1;
    const chain = (opts.chain || 0) + 1;
    const nextMaxHp = Math.round(targetMaxHp(nextRound) * (this.stats.hpMul || 1));
    const carried = chain <= BALANCE.overkillMaxChain
      ? overkillCarryDamage(excessRaw, this.stats.overkillRatio, this.stats.overkillDecay, chain - 1, nextMaxHp)
      : 0;

    if (carried >= 1) {
      const step = { rem: carried, chain, nextRound, ...cutCoords };
      this.overkill = step;
      this.overkillQueue.push(step);
      this.overkillChainActive = true;
      // 2회 이상 연속 처치 시에만 타이머 일시 정지(Freeze) 발동 (현재 잔여 시간 그대로 유지, 원점 복귀 절대 없음!)
      this.overkillTimerFreeze = this.overkillChainKills >= BALANCE.overkillFreezeMinKills;
      // 첫 처치는 두 동강 나는 순간이 보일 만큼 쉰다 (다음 보스까지 한 번에 부수면 바로 몰아친다)
      this.overkillTimer = !opts.overkill && carried < nextMaxHp ? 0.24 : clamp(BALANCE.overkillStepInterval / (this.stats.overkillSpeed || 1), 0.08, 0.12);
      if (chain > this.runMaxOverkill) this.runMaxOverkill = chain;
      if (chain > (this.save.best.overkill || 0)) this.save.best.overkill = chain;
      if (!opts.overkill) this.hitstop = Math.max(this.hitstop, 0.075);
      this.breakHold = this.overkillTimer;
    } else {
      this.overkill = null;
      this.overkillChainActive = false;
      this.overkillTimerFreeze = false;
      this.overkillChainKills = 0;
      this.breakHold = t.wall ? 0.50 : BASE.breakHold;
      this.hitstop = Math.max(this.hitstop, t.wall ? 0.085 : 0.05);
    }

    this.mode = 'break';
    this.events.push({ type: 'break', round: t.round, tier: t.tier, wall: t.wall, x: this.cx, y: this.cy, overkill: carried >= 1, ...cutCoords });
    this.refreshTabs();
  }

  // #21: 오버킬 연쇄 큐 1스텝 처리 (다음 라운드 정상 진행 · 슬라이드 인 · 즉시 관통 절단선 · OVERKILL xN)
  processNextOverkillStep() {
    const ok = this.overkillQueue.shift();
    if (!ok) {
      this.overkill = null;
      this.overkillChainActive = false;
      this.overkillTimerFreeze = false;
      this.overkillChainKills = 0;
      this.advanceToNextRound();
      return;
    }
    this.overkill = null;
    this.round = ok.nextRound || (this.round + 1);
    this.recordRoundPeak(this.round);
    this.spawnTarget(this.round);
    if (this.target) this.target.overkillSlideIn = 1.0;
    this.grantBarrierTime();
    this.mode = 'run';
    this.refreshTabs();
    this.notifyTrialReadyIfNeeded(this.round);
    this.events.push({ type: 'roundStart', round: this.round, chapter: this.currentChapter(), wall: this.target.wall, overkillSlide: true });
    this.events.push({
      type: 'overkill', chain: ok.chain + 1, dmg: ok.rem,
      x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
    });
    this.events.push({
      type: 'cut', kind: 'iai',
      x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
      mx: this.cx, my: this.cy, frac: 1.0, dmg: ok.rem, carry: true,
    });

    this.applyDamage(ok.rem, {
      source: 'overkill', overkill: true, final: true, heavy: true, noCrit: true,
      chain: ok.chain, x: this.cx, y: this.cy,
      x1: ok.x1, y1: ok.y1, x2: ok.x2, y2: ok.y2,
    });

    // 연쇄 대상이 생존했거나 큐가 비었으면 연쇄 종료 → 타이머 재개 + 버퍼링된 패턴 즉시 발동!
    if (this.overkillQueue.length === 0 && this.target && !this.target.broken) {
      this.overkillChainActive = false;
      this.overkillTimerFreeze = false;
      this.overkillChainKills = 0;
      this.tryFlushBufferedPattern();
    }
  }

  /** 격벽에 0.4초 남기고 도착해 바로 끝나는 일을 막는다 */
  grantBarrierTime() {
    if (this.activeTrial || !isAnyBarrier(this.round) || this.timeLeft >= BALANCE.barrierMinTime) return;
    const add = BALANCE.barrierMinTime - this.timeLeft;
    this.timeLeft = BALANCE.barrierMinTime;
    this.events.push({ type: 'barrierTime', add });
  }

  advanceToNextRound() {
    this.round += 1;
    this.recordRoundPeak(this.round);
    this.spawnTarget(this.round);
    this.grantBarrierTime();
    this.mode = 'run';
    this.overkillChainActive = false;
    this.overkillTimerFreeze = false;
    this.overkillChainKills = 0;
    this.refreshTabs();
    this.notifyTrialReadyIfNeeded(this.round);
    this.events.push({ type: 'roundStart', round: this.round, chapter: this.currentChapter(), wall: this.target.wall });
    this.tryFlushBufferedPattern();
  }

  // ─────────────────────────────────────────────────────────── 매 프레임 업데이트 (dt 클램핑 · 2+연속처치 Freeze · 입력 버퍼 실행)
  update(rawDt) {
    const dt = clamp(rawDt || 0, 0, 0.05);
    if (this.paused || this.mode === 'title' || this.mode === 'results') return;

    if (this.bufferedPattern) {
      this.bufferedPattern.ttl -= dt;
      if (this.bufferedPattern.ttl <= 0) this.bufferedPattern = null;
    }

    this.slashGateT = Math.max(0, (this.slashGateT || 0) - dt);
    this.hitstopCooldown = Math.max(0, (this.hitstopCooldown || 0) - dt);
    this.slashProcWindowT = Math.max(0, (this.slashProcWindowT || 0) - dt);
    this.weakComboT = Math.max(0, (this.weakComboT || 0) - dt);
    this.synergyCdSecT = (this.synergyCdSecT || 0) + dt;
    if (this.synergyCdSecT >= 1.0) {
      this.synergyCdSecT = 0;
      this.synergyCdReducedThisSec = 0;
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboStacks = 0;
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    if (this.slashGateT <= 0 && this.pendingSlash && this.mode === 'run' && this.target && !this.target.broken) {
      const ps = this.pendingSlash;
      this.pendingSlash = null;
      this.executeSlash(ps.c, ps.stroke);
    }

    // 호버 오토슬래시 (손목 피로 완화 · 보스 타원 내부 커서 유지 시 0.18초마다 80% 위력 자동 참격)
    this.hoverSlashCd = Math.max(0, (this.hoverSlashCd || 0) - dt);
    if (
      this.mode === 'run' && this.hoverAttack && !this.gestureActive && !this.armedSkill
      && this.isTargetHittable() && this.hoverSlashCd <= 0 && this.slashGateT <= 0
      && this.pointInShape(this.pointer.x, this.pointer.y)
    ) {
      this.hoverSlashCd = BALANCE.hoverSlashInterval;
      const ang = ((this.slashHitCounter || 0) * 0.85) % Math.PI - Math.PI * 0.5;
      const rad = Math.max(this.shape.rx, this.shape.ry) * 1.15;
      const px = this.pointer.x, py = this.pointer.y;
      const c = this.chord(px - Math.cos(ang) * rad, py - Math.sin(ang) * rad, px + Math.cos(ang) * rad, py + Math.sin(ang) * rad);
      if (c.hit) {
        this.executeSlash(c, { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, isHover: true });
      }
    }

    const ch = this.currentChapter();
    const drainMul = this.activeTrial && this.activeTrial.gimmick.timeDrain
      ? this.activeTrial.gimmick.timeDrain
      : (ch.timeDrain || 1);

    // #9 Part 1.3: 히트스톱 중에는 timeLeft를 차감하지 않음 (짧은 0.03~0.085s + 0.16s 쿨다운)
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.runeGcd = 0;
    this.runeCritWindowT = Math.max(0, (this.runeCritWindowT || 0) - dt);
    for (const id of Object.keys(this.skillCd)) {
      if (this.skillCd[id] > 0) this.skillCd[id] = Math.max(0, this.skillCd[id] - dt);
    }

    if (this.mode === 'ending') {
      this.endHold -= dt;
      if (this.endHold <= 0) this.finalizeRun();
      return;
    }

    this.runTime += dt;
    // 2회 이상 연속 처치(overkillTimerFreeze) 또는 1R 첫 절단 전(tutorialFreeze)에는 시간 정지
    if (this.tutorialFreeze || this.overkillTimerFreeze) {
      // 현재 timeLeft 그대로 유지 (Freeze)
    } else if (this.bannerHold > 0) {
      this.bannerHold = Math.max(0, this.bannerHold - dt);
    } else if (this.freezeT > 0) {
      this.freezeT = Math.max(0, this.freezeT - dt);
    } else {
      this.timeLeft = Math.max(0, this.timeLeft - dt * drainMul);
    }

    if (this.timeLeft <= 0) {
      this.events.push({ type: 'timeUp' });
      this.endRun();
      return;
    }

    if (this.mode === 'break') {
      if (this.overkillChainActive && this.overkillQueue.length > 0) {
        this.overkillTimer -= dt;
        if (this.overkillTimer <= 0) this.processNextOverkillStep();
        return;
      }
      this.overkillChainActive = false;
      this.overkillTimerFreeze = false;
      this.breakHold -= dt;
      if (this.breakHold <= 0) this.advanceToNextRound();
      return;
    }

    // #22: 보스가 피격 가능해지는 즉시 버퍼링된 패턴 발동!
    this.tryFlushBufferedPattern();

    if (this.target) {
      this.target.spawnT = Math.min(1, this.target.spawnT + dt * 4.2);
      if (this.target.overkillSlideIn > 0) {
        this.target.overkillSlideIn = Math.max(0, this.target.overkillSlideIn - dt * 11.0);
      }
      this.target.flash = Math.max(0, this.target.flash - dt * 5.0);
      this.target.recoil = Math.max(0, this.target.recoil - dt * 6.0);
      this.target.rot += dt * 0.4;

      // P1-10: 4챕터 심해 용광로 보호막 주기 재생
      if (this.freezeT <= 0 && !this.activeTrial && ch.shieldRegen > 0 && this.target.hp > 0) {
        this.shieldRegenCd -= dt;
        if (this.shieldRegenCd <= 0) {
          this.shieldRegenCd = 5.0;
          const add = Math.round(this.target.maxHp * ch.shieldRegen);
          this.target.shield = Math.min(Math.round(this.target.maxHp * 0.25), this.target.shield + add);
          this.target.maxShield = Math.max(this.target.maxShield, this.target.shield);
        }
      }

      // #9 Part 3.1: 3D 궤도 절단 드론 (1~9기 공전 + 주기적 급강하 관통)
      this.updateOrbitals(dt);

      // #9 Part 3.2: 자동 집속 열선 레이저 (3D beamGroup 연동)
      this.updateThermalBeam(dt);

      // Phase 4: 10배수 공전 보호 노드 회전 & 5/10배수 일섬 가이드라인
      if (this.orbitNodes && this.orbitNodes.length && this.freezeT <= 0) {
        for (const nd of this.orbitNodes) {
          nd.angle += dt * 1.45;
          nd.x = this.cx + Math.cos(nd.angle) * this.shape.rx * nd.dist;
          nd.y = this.cy + Math.sin(nd.angle) * this.shape.ry * nd.dist;
        }
      }
      if (this.round % 5 === 0 && !this.tutorialFreeze && this.freezeT <= 0) {
        if (this.guideLine) {
          this.guideLine.life -= dt;
          if (this.guideLine.life <= 0) {
            this.guideLine = null;
            this.guideLineCd = 2.6;
          }
        } else {
          this.guideLineCd -= dt;
          if (this.guideLineCd <= 0) {
            const ang = (this.rng() - 0.5) * Math.PI * 0.85;
            this.guideLine = { angle: ang, life: BALANCE.guideLineDuration, maxLife: BALANCE.guideLineDuration };
          }
        }
      }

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
    const wMax = this.effectiveWeakMax();
    const wChance = this.effectiveWeakChance();
    if (wMax > 0 && wChance > 0 && this.seals.length < wMax) {
      this.sealCd -= dt;
      if (this.sealCd <= 0) {
        // #14: 주기적 약점 탐지도 확률(weakChance)에 따라 발동!
        if (this.rng() < wChance) this.spawnSeal();
        this.sealCd = 1.6;
      }
    }
  }

  endRun() {
    if (this.mode !== 'run' && this.mode !== 'break') return;
    this.overkill = null;
    this.overkillQueue = [];
    this.overkillChainActive = false;
    this.overkillTimerFreeze = false;
    this.overkillChainKills = 0;
    this.bufferedPattern = null;
    this.armedSkill = null;
    this.gesturePts = [];
    this.gestureActive = false;
    this.mode = 'ending';
    this.endHold = BASE.endHold;
  }

  abandon() {
    if (this.mode !== 'run' && this.mode !== 'break') return;
    this.quitRun = true;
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
      this.recordRoundPeak(this.round);
      if (this.damage > (this.save.best.damage || 0)) this.save.best.damage = this.damage;
    }

    const fresh = freshMilestones(this.save);
    for (const m of fresh) this.events.push({ type: 'milestone', milestone: m });

    // P1-7: 현재 도전 가능한 승급 시련이 열려 있으면 결산 화면에 영구 표시!
    let trialReadyId = this.pendingTrialReadyId;
    if (!trialReadyId && !trialInfo) {
      const nextTr = TRIALS.find((t) => trialCanChallenge(t, this.save, this.round));
      if (nextTr) trialReadyId = nextTr.id;
    }

    const left = this.target && !this.target.broken ? this.target.hp + this.target.shield : 0;
    this.lastResult = {
      quit: !!this.quitRun,
      bossName: this.target && this.target.model ? this.target.model.kr : '',
      leftFrac: left / Math.max(1, this.target ? this.target.maxHp + this.target.maxShield : 1),
      shortSec: this.damage > 0 && this.runTime > 0 ? left / (this.damage / this.runTime) : 0,
      round: this.round,
      bestRound: this.save.best.round || this.round,
      isNewBest: !trialInfo && this.round > (this._bestAtRunStart || 0),
      isFirstRun: this.save.runs === 1,
      kills: this.kills,
      damage: this.damage,
      gold: Math.round(this.goldBank),
      cores: this.coresBank,
      prestigePreview: prestigeGain(this.cyclePeak()),
      maxOverkill: this.runMaxOverkill,
      runeCasts: this.runeCasts,
      crits: this.crits,
      weakHits: this.weakHits,
      time: this.runTime,
      trial: trialInfo,
      trialCleared: trialClearedNow,
      trialReadyId,
    };
    this.quitRun = false;
    this.activeTrial = null;
    this.pendingTrialReadyId = null;
    this.saveGame();
    this.events.push({ type: 'results', result: this.lastResult });
    return this.lastResult;
  }

  // ─────────────────────────────────────────────────────────── 기본 강화 + 코어 규칙변경 (3중 재화 + O(1) 다중 구매)
  starLevel(id) { return (this.stars && this.stars[id]) || 0; }
  starNextCost(id) { const n = STAR_BY_ID[id]; return n ? starCost(n, this.starLevel(id)) : Infinity; }
  starUnlocked(id) { const n = STAR_BY_ID[id]; return !!n && starUnlocked(n, this.stars); }
  starBudget(node) {
    if (!node) return 0;
    return node.currency === 'cores' ? safeNum(this.save.cores, 0) : safeNum(this.gold, 0);
  }
  getBuyMode() { return ['x1', 'x10', 'max'].includes(this.save.buyMode) ? this.save.buyMode : 'x1'; }
  setBuyMode(mode) {
    if (!['x1', 'x10', 'max'].includes(mode)) return;
    this.save.buyMode = mode;
    this.saveGame();
  }
  /** 단일 진실 공급원: UI 툴팁과 실제 구매가 동일한 O(1) starBulkPlan 사용 */
  starBuyPreview(id, mode = null) {
    const n = STAR_BY_ID[id];
    const lv = this.starLevel(id);
    if (!n) return { count: 0, cost: 0, nextLevel: lv, canBuy: false, currency: 'gold' };
    const m = mode || this.getBuyMode();
    const budget = this.starBudget(n);
    const plan = starBulkPlan(n, lv, budget, m);
    const unlocked = starUnlocked(n, this.stars);
    const canBuy = unlocked && lv < n.max && plan.count > 0 && budget >= plan.cost;
    return {
      ...plan,
      currency: n.currency || 'gold',
      unlocked,
      isMax: lv >= n.max,
      canBuy,
      curEffect: n.effect(lv),
      nextEffect: n.effect(Math.min(n.max, plan.nextLevel)),
    };
  }
  canBuyStar(id, mode = 'x1') {
    return this.starBuyPreview(id, mode).canBuy;
  }
  buyStar(id, mode = 'x1') {
    const n = STAR_BY_ID[id];
    if (!n) return false;
    const prev = this.starBuyPreview(id, mode);
    if (!prev.canBuy || prev.count <= 0) return false;
    const lv = this.starLevel(id);
    if (n.currency === 'cores') {
      this.save.cores = Math.max(0, safeNum(this.save.cores - prev.cost, 0));
    } else {
      this.gold = Math.max(0, safeNum(this.gold - prev.cost, 0));
      this.save.gold = Math.floor(this.gold);
    }
    this.stars[id] = Math.min(n.max, lv + prev.count);
    this.save.stars = { ...this.stars };
    const prevMax = this.timeMax;
    this.resetStats();
    if (this.mode === 'run' && this.timeMax > prevMax) {
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + (this.timeMax - prevMax));
    }
    this.saveGame();
    this.events.push({ type: 'starBuy', id, lv: this.stars[id], bought: prev.count, currency: n.currency || 'gold' });
    return true;
  }

  // ─────────────────────────────────────────────────────────── 유물 (P1-5: 첫 획득은 승급 아님)
  relicCopies(id) { return (this.save.relicCopies && this.save.relicCopies[id]) || 0; }
  relicLevel(id) { return relicLevelFromCopies(this.relicCopies(id)); }
  ownedRelicIds() { return RELICS.map((r) => r.id).filter((id) => this.relicCopies(id) > 0); }
  relicNextCost() { return relicDrawCost(this.save, this.stats.relicDiscount || 0); }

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
    // P1-5: 0 → 1 첫 획득은 '신규 획득'이며, Lv.1 이상에서 올라갈 때만 leveledUp: true!
    return { ok: true, relic: r, copies: this.save.relicCopies[id], beforeLv, afterLv, leveledUp: beforeLv >= 1 && afterLv > beforeLv };
  }

  toggleRelic(id) {
    if (this.relicCopies(id) <= 0) return false;
    const idx = this.save.equipped.indexOf(id);
    if (idx >= 0) this.save.equipped.splice(idx, 1);
    else {
      if (this.save.equipped.length >= relicSlots(this.save)) return false;
      this.save.equipped.push(id);
    }
    this.resetStats();
    this.saveGame();
    return true;
  }

  /** 지정한 장착 포트로 장착(교체) — 격납고 인스펙터 '교체' 경로 */
  equipRelicAt(id, slotIdx) {
    if (this.relicCopies(id) <= 0) return false;
    if (!RELIC_BY_ID[id]) return false;
    const slots = relicSlots(this.save);
    const target = Math.max(0, Math.min(slots - 1, Math.floor(Number(slotIdx) || 0)));
    const eq = Array.isArray(this.save.equipped) ? this.save.equipped.slice() : [];
    const cur = eq.indexOf(id);
    if (cur >= 0) eq.splice(cur, 1);
    let dest = target;
    if (cur >= 0 && cur < target) dest = target - 1;
    if (dest < eq.length) eq[dest] = id;
    else eq.push(id);
    this.save.equipped = eq.filter((x) => !!x).slice(0, slots);
    this.resetStats();
    this.saveGame();
    return this.save.equipped.includes(id);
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

  // ─────────────────────────────────────────────────────────── P0-4 / P0-5: 환생 (무한 파밍 차단 + 상태 완벽 리셋)
  cyclePeak() {
    const inRun = this.mode === 'run' || this.mode === 'break';
    return Math.max(this.save.cycleBestRound || 0, inRun && !this.activeTrial ? this.round : 0);
  }

  canRebirth() {
    if (this.activeTrial) return false; // P0-5: 승급 시련 도중 환생 차단
    return this.cyclePeak() >= BASE.rebirthUnlock;
  }

  rebirthPrestigeBonus() {
    if (!this.canRebirth()) return 0;
    return prestigeGain(this.cyclePeak());
  }

  rebirth() {
    if (!this.canRebirth()) return null;
    const gained = this.rebirthPrestigeBonus();
    this.save.prestige = (this.save.prestige || 0) + gained;
    this.save.totalPrestige = (this.save.totalPrestige || 0) + gained;
    this.save.rebirths = (this.save.rebirths || 0) + 1;

    // P0-4 핵심: 이번 사이클 최고 라운드를 0으로 리셋 → 중복 환생 파밍 원천 차단!
    this.save.cycleBestRound = 0;

    // 1:1 재화 분리: 가공 자금 전용 해체 회로 초기화 (단, 환생 7번 '초기 자금 & 프리셋 유지' 레벨만큼 기본 프리셋 유지!)
    this.resetStats();
    const presetLv = Math.max(0, Math.floor(this.stats.rebirthPresetLv || 0));
    const initStars = {};
    if (presetLv > 0) {
      for (const pid of ['power', 'n_power1', 'n_haste', 's_greed']) {
        const node = STAR_BY_ID[pid];
        if (node) initStars[pid] = Math.min(node.max, presetLv);
      }
    }
    this.stars = initStars;
    this.save.stars = { ...initStars };
    this.resetStats();
    this.gold = safeNum(this.stats.rebirthStartGold, 0);
    this.save.gold = Math.floor(this.gold);
    this.mode = 'title';
    this.paused = false;
    this.round = 1;
    this.activeTrial = null;
    this.overkill = null;
    this.overkillQueue = [];
    this.overkillChainActive = false;
    this.overkillTimerFreeze = false;
    this.overkillChainKills = 0;
    this.bufferedPattern = null;
    this.timeLeft = this.timeMax;
    this.damage = 0;
    this.kills = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.slashStacks = 0;
    this.synergyStacks = 0;
    this.runeGcd = 0;
    this.armedSkill = null;
    this.gesturePts = [];
    this.gestureActive = false;
    this.lastResult = null;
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
    if (!tr || !prestigeTraitUnlocked(tr, this.save.prestigeTraits)) return false;
    const lv = this.prestigeTraitLevel(id);
    return lv < tr.max && (this.save.prestige || 0) >= prestigeTraitCost(tr, lv);
  }
  buyPrestigeTrait(id) {
    if (!this.canBuyPrestigeTrait(id)) return false;
    const tr = PRESTIGE_TRAIT_BY_ID[id];
    const lv = this.prestigeTraitLevel(id);
    this.save.prestige -= prestigeTraitCost(tr, lv);
    this.save.prestigeTraits[id] = lv + 1;
    this.resetStats();
    this.saveGame();
    return true;
  }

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
  setReduced(r) {
    this.save.reduced = !!r;
    if (!this.save.settings) this.save.settings = { ...DEFAULT_SETTINGS };
    this.save.settings.lowFx = !!r;
    this.saveGame();
  }
  getSettings() {
    if (!this.save.settings) this.save.settings = { ...DEFAULT_SETTINGS };
    return this.save.settings;
  }
  setSetting(key, val) {
    const s = this.getSettings();
    if (key === 'shake' || key === 'lowFx' || key === 'showDmgNums') {
      s[key] = !!val;
      if (key === 'lowFx') this.save.reduced = !!val;
    } else if (key === 'sfxVol' || key === 'bgmVol') {
      s[key] = Math.round(clamp(val, 0, 100));
    } else {
      return false;
    }
    this.saveGame();
    return true;
  }

  // ── Base64 세이브 Export / Import / Hard Reset
  exportSaveString() {
    this.save.gold = Math.floor(safeNum(this.gold, 0));
    this.save.stars = { ...this.stars };
    return exportSaveBase64(this.save);
  }
  importSaveString(b64) {
    const r = importSaveBase64(b64);
    if (!r.ok) return r;
    this.save = r.save;
    this.gold = this.save.gold || 0;
    this.stars = { ...(this.save.stars || {}) };
    this.activeTrial = null;
    this.overkill = null;
    this.mode = 'title';
    this.paused = false;
    this.round = 1;
    this.resetStats();
    this.spawnTarget(1);
    this.seenTabs = new Set(['stars', 'skills']);
    this.refreshTabs(true);
    this.saveGame();
    return { ok: true, save: this.save };
  }
  hardReset() {
    try { if (this.storage && this.storage.removeItem) this.storage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
    this.save = createSave();
    this.gold = 0;
    this.stars = {};
    this.activeTrial = null;
    this.overkill = null;
    this.mode = 'title';
    this.paused = false;
    this.round = 1;
    this.damage = 0;
    this.kills = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.slashStacks = 0;
    this.lastResult = null;
    this.resetStats();
    this.spawnTarget(1);
    this.seenTabs = new Set(['stars', 'skills']);
    this.refreshTabs(true);
    this.saveGame();
    return true;
  }

  /** 데이터 영구 초기화 — localStorage 전체 삭제 + 메모리 상태 리셋 (재저장하지 않음) */
  hardEraseAll() {
    try {
      if (this.storage) {
        if (typeof this.storage.clear === 'function') this.storage.clear();
        else if (this.storage.removeItem) this.storage.removeItem(SAVE_KEY);
      }
    } catch (e) { /* noop */ }
    this.save = createSave();
    this.gold = 0;
    this.stars = {};
    this.activeTrial = null;
    this.overkill = null;
    this.mode = 'title';
    this.paused = false;
    this.round = 1;
    this.damage = 0;
    this.kills = 0;
    this.goldBank = 0;
    this.coresBank = 0;
    this.slashStacks = 0;
    this.lastResult = null;
    this.devSpeed = 1;
    this.resetStats();
    this.spawnTarget(1);
    this.seenTabs = new Set(['stars', 'skills']);
    this.refreshTabs(true);
    return true;
  }

  // ── DEV_MODE 디버그 패널 API
  setDevSpeed(mult) {
    this.devSpeed = [1, 2, 5].includes(mult) ? mult : 1;
    return this.devSpeed;
  }
  devGrant({ gold = 0, cores = 0, prestige = 0 } = {}) {
    if (gold > 0) { this.gold = safeNum(this.gold + gold, this.gold); this.save.gold = Math.floor(this.gold); }
    if (cores > 0) { this.save.cores = safeNum((this.save.cores || 0) + cores, this.save.cores || 0); }
    if (prestige > 0) { this.save.prestige = safeNum((this.save.prestige || 0) + prestige, this.save.prestige || 0); }
    this.refreshTabs(true);
    this.saveGame();
  }
  devJumpSector(targetSector) {
    const sec = Math.max(1, Math.floor(safeNum(targetSector, 1)));
    this.activeTrial = null;
    this.round = sec;
    this.recordRoundPeak(sec);
    for (const tr of TRIALS) {
      if (sec > tr.round && !this.save.trialsCleared.includes(tr.id)) {
        this.save.trialsCleared.push(tr.id);
      }
    }
    this.spawnTarget(sec);
    if (this.mode !== 'run') {
      this.mode = 'run';
      this.paused = false;
      this.timeLeft = this.timeMax;
      this.bannerHold = 0;
    }
    this.refreshTabs(true);
    this.saveGame();
    return sec;
  }
  devForceReset() {
    this.activeTrial = null;
    this.save.cycleBestRound = Math.max(this.save.cycleBestRound || 0, 15);
    this.save.best.round = Math.max(this.save.best.round || 0, 15);
    return this.rebirth();
  }

  saveGame() { if (this.devSession) return false; return saveTo(this.storage, this.save); }
  drainEvents() { const out = this.events; this.events = []; return out; }
}
