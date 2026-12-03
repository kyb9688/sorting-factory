// MONOLITH BREAKER — 게임 코어 (DOM 없음 · v5 이슈 #1 전면 개편)
//
// · 기본 강화 & 골드: 일반 런 종료 시 유지, 어떤 화면에서든 즉시 구매 가능
// · 수동 전략 환생: 플레이어가 직접 실행 → 골드/기본강화/라운드 초기화 + 대량 코어/영구 배율 지급
// · 검류 4종 + 로스트아크 트라이포트 특성 + 출혈/잔상/폭발 실시간 반영
// · 유물 3택 뽑기 + 점진적 가격 상승 + 슬롯 확장 + 플레이 스타일 변경 특수 효과 15종

import {
  BASE, HP, WALLS, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL,
  tierForRound, tierIndex, targetMaxHp, bossValue, coreGain, runTimeMax, rebirthCores,
  isWallRound, wallStep, STARS, STAR_BY_ID, starCost, starUnlocked,
  TRIPODS, TRIPOD_TIERS, tripodTierUnlocked,
  RELICS, RELIC_BY_ID, relicDrawCost, relicSlotExpandCost,
  LINK_BY_ID, CONTRACTS, CONTRACT_BY_ID, CONTRACTS_UNLOCK_ROUND,
  contractsUnlocked, freshMilestones, MILESTONES, bossSilhouette,
  PERMA, PERMA_BY_ID, permaCost,
  TABS, tabState, gridBoost, relicSlots, weaponDps, totalDps,
  createSave, normalizeSave, loadSaveFrom, saveTo,
  clamp, hashSeed, mulberry32,
} from './config.js?v=20261203v5';

const TAU = Math.PI * 2;
const HITSTOP = 0.042;

export function chordInfo(cx, cy, rx, ry, x1, y1, x2, y2) {
  const ax = (x1 - cx) / rx, ay = (y1 - cy) / ry;
  const bx = (x2 - cx) / rx, by = (y2 - cy) / ry;
  const dx = bx - ax, dy = by - ay;
  const a = dx * dx + dy * dy;
  const inside1 = ax * ax + ay * ay <= 1;
  const inside2 = bx * bx + by * by <= 1;
  if (a < 1e-9) {
    return { hit: inside1, frac: 0, through: false, inside1, inside2, mx: x1, my: y1 };
  }
  const b = 2 * (ax * dx + ay * dy);
  const c = ax * ax + ay * ay - 1;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return { hit: false, frac: 0, through: false, inside1, inside2, mx: x1, my: y1 };
  const sq = Math.sqrt(disc);
  const t0 = (-b - sq) / (2 * a);
  const t1 = (-b + sq) / (2 * a);
  const tA = Math.max(0, Math.min(1, t0));
  const tB = Math.max(0, Math.min(1, t1));
  if (tB <= tA) return { hit: false, frac: 0, through: false, inside1, inside2, mx: x1, my: y1 };
  const frac = (tB - tA) * Math.sqrt(a);
  const mid = (tA + tB) / 2;
  return {
    hit: true, frac,
    through: !inside1 && !inside2,
    inside1, inside2,
    mx: cx + (ax + dx * mid) * rx,
    my: cy + (ay + dy * mid) * ry,
  };
}

export class MonolithBreaker {
  constructor(opts = {}) {
    this.storage = opts.storage || null;
    this.save = normalizeSave(opts.save || (this.storage ? loadSaveFrom(this.storage) : createSave()));
    this.rng = opts.rng || Math.random;
    this.mode = 'title';
    this.time = 0;
    this.timeScale = 1;
    this.paused = false;
    this.events = [];
    this.viewW = 1600;
    this.viewH = 900;

    this.round = 1;
    this.timeLeft = BASE.runTime;
    this.timeMax = BASE.runTime;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;

    // 영구 유지 골드 & 기본 강화 (수동 환생 시에만 초기화)
    this.gold = this.save.gold || 0;
    this.goldBank = 0;
    this.coresRun = 0;
    this.stars = { ...(this.save.stars || {}) };

    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.holding = false;
    this.heat = 0;
    this.overheatTick = 0;
    this.overheatFired = false;
    this.pointer = { x: 0, y: 0 };
    this.stroke = null;
    this.combo = 0;
    this.comboT = 0;
    this.orbital = [];
    this.orbitalT = [];
    this.breakT = 0;
    this.endT = 0;
    this.hitstop = 0;
    this.seals = [];
    this.sealT = 0;
    this.fever = 0;
    this.feverT = 0;
    this.feverChain = 0;
    this.stats = null;
    this.target = null;
    this.runContractMul = 1;
    this.lastResult = null;
    this.bladeCounter = 0;
    this.hitCounter = 0;
    this.nextFirstStrike = false;
    this.bleedTick = 0;
    this.runtime = 0;
    this.bestAtStart = { ...this.save.best };
    this.tabsSeen = {};
    this.resetStats();
    this.layout(1600, 900);
    this.spawnTarget(1);
  }

  // ─────────────────────────────────────────────────────────── 트라이포트 헬퍼
  getTripod(weaponId, tierIdx) {
    const arr = this.save.tripods && this.save.tripods[weaponId];
    if (!Array.isArray(arr)) return null;
    if (!tripodTierUnlocked(tierIdx, this.save, this.round)) return null;
    return arr[tierIdx] || null;
  }

  hasTripod(weaponId, tripodId) {
    const arr = this.save.tripods && this.save.tripods[weaponId];
    if (!Array.isArray(arr)) return false;
    const ti = arr.indexOf(tripodId);
    if (ti < 0) return false;
    return tripodTierUnlocked(ti, this.save, this.round);
  }

  selectTripod(weaponId, tierIdx, tripodId) {
    const def = TRIPODS[weaponId];
    if (!def || !def.tiers[tierIdx]) return false;
    if (!tripodTierUnlocked(tierIdx, this.save, this.round)) return false;
    if (!def.tiers[tierIdx].some((t) => t.id === tripodId)) return false;
    if (!this.save.tripods) this.save.tripods = {};
    if (!Array.isArray(this.save.tripods[weaponId])) this.save.tripods[weaponId] = [null, null, null];
    this.save.tripods[weaponId][tierIdx] = tripodId;
    this.resetStats();
    this.events.push({ type: 'tripod', weaponId, tierIdx, tripodId });
    this.saveGame();
    return true;
  }

  // ─────────────────────────────────────────────────────────── 스탯 계산
  resetStats() {
    const s = {
      powerMul: 1, bladeMul: 1, hammerMul: 1, drillMul: 1, orbitalMul: 1,
      orbitalBlades: 0, orbitalSpeed: 1,
      speed: BASE.speed, crit: BASE.crit, critMult: BASE.critMult,
      sealDmg: BASE.sealDamage, sealFever: BASE.sealFever, feverGain: 1, feverPower: BASE.feverDmg,
      dmgMul: 1, startFever: 0, voidMul: 1, wallDmg: 1, startRound: 1,
      links: [], noSeals: false, regen: 0, disableWeapon: null, hpMul: 1,
      timeLv: 0, timeRelic: 0, goldMul: 1, coreMul: 1,
      comboMax: BASE.comboMax, comboLifeBonus: 0, startGold: 0,
      rangeMul: 1, thrustExtra: 0, bladeCdMul: 1, hammerCdMul: 1,
      relicFlags: {},
    };

    // 수동 환생 영구 배율 (+15% 복리)
    s.dmgMul *= Math.pow(1 + BASE.rebirthMul, this.save.rebirths || 0);

    // 영구 강화 (코어)
    for (const node of PERMA) {
      const lv = (this.save.perma && this.save.perma[node.id]) || 0;
      if (lv > 0 && node.apply) node.apply(s, lv);
    }

    // 장착 유물
    for (const id of this.save.equipped || []) {
      const r = RELIC_BY_ID[id];
      if (r && r.apply) r.apply(s);
    }

    // 키네틱 배선
    s.links = [...(this.save.links || [])];
    const boost = gridBoost(s);
    s.bladeMul *= boost.blade;
    s.hammerMul *= boost.hammer;
    s.drillMul *= boost.drill;
    s.orbitalMul *= boost.orbital;
    s.dmgMul *= boost.all || 1;

    // 시련 계약
    for (const id of this.save.contracts || []) {
      const c = CONTRACT_BY_ID[id];
      if (!c) continue;
      if (c.dmgMul) s.dmgMul *= c.dmgMul;
      if (c.hpMul) s.hpMul *= c.hpMul;
      if (c.feverDmg) s.feverPower *= c.feverDmg;
      if (c.noSeals) s.noSeals = true;
      if (c.regen) s.regen += c.regen;
      if (c.startRound) s.startRound = Math.max(s.startRound, 1 + c.startRound);
      if (c.disable) s.disableWeapon = this.wrapByTag();
    }

    // 기본 강화 트리 (골드 · 환생 전까지 유지)
    for (const node of STARS) {
      const lv = this.stars[node.id] || 0;
      if (lv > 0 && node.apply) node.apply(s, lv);
    }

    // 스킬 트라이포트 패시브 반영
    if (this.hasTripod('blade', 'wide_draw')) s.rangeMul *= 1.18;
    if (this.hasTripod('blade', 'endless_draw')) { s.bladeCdMul *= 0.75; s.comboMax += 6; }
    if (this.hasTripod('hammer', 'heavy_thrust')) s.hammerMul *= 1.32;
    if (this.hasTripod('hammer', 'flurry_storm')) s.hammerCdMul *= 0.70;
    if (this.hasTripod('drill', 'focus_beam')) s.drillMul *= 1.35;
    if (this.hasTripod('orbital', 'twin_spin')) s.orbitalSpeed *= 1.32;
    if (this.hasTripod('orbital', 'razor_orb')) s.orbitalMul *= 1.40;
    if (this.hasTripod('orbital', 'extra_orb')) s.orbitalBlades += 1;
    if (this.hasTripod('orbital', 'myriad_swords') && s.orbitalBlades > 0) {
      s.dmgMul *= 1 + s.orbitalBlades * 0.1;
    }

    s.startRound = clamp(s.startRound, 1, 12);
    this.stats = s;
    this.syncOrbitals();
  }

  wrapByTag() {
    if (!this._sealWeapon) {
      const pool = WEAPON_ORDER.filter((w) => w !== 'blade');
      this._sealWeapon = pool[hashSeed(this.save.runs * 31 + 7) % pool.length] || 'hammer';
    }
    return this._sealWeapon;
  }

  get power() { return BASE.power * this.stats.powerMul; }
  get dps() { return totalDps(this.power, this.stats); }
  get critAvg() { return 1 + this.stats.crit * (this.stats.critMult - 1); }
  get hpFrac() { return this.target ? clamp(this.target.hp / this.target.maxHp, 0, 1) : 0; }
  get feverOn() { return this.feverT > 0; }
  get timeFrac() { return clamp(this.timeLeft / Math.max(0.001, this.timeMax), 0, 1); }

  starLevel(id) { return this.stars[id] || 0; }

  // ─────────────────────────────────────────────────────────── 레이아웃 · 판정
  layout(w, h) {
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(260, h);
    this.cx = this.viewW * 0.5;
    this.cy = this.viewH * 0.455 + (this.viewH < 800 ? 12 : 0);
    this.baseR = Math.min(this.viewW * 0.17, this.viewH * 0.26, Math.max(132, (this.viewH - 330) * 0.44));
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const R = this.baseR || Math.min(this.viewW * 0.2, this.viewH * 0.31);
    const s = bossSilhouette(tier);
    return { rx: R * s.x, ry: R * s.y };
  }

  hitTest(x, y, pad = 1.08) {
    if (!this.target) return false;
    const s = this.shape;
    const rMul = (this.stats && this.stats.rangeMul) || 1;
    const dx = (x - this.cx) / (s.rx * pad * rMul);
    const dy = (y - this.cy) / (s.ry * pad * rMul);
    return dx * dx + dy * dy <= 1;
  }

  segmentHits(x1, y1, x2, y2) { return this.chord(x1, y1, x2, y2).hit; }

  chord(x1, y1, x2, y2) {
    const rMul = (this.stats && this.stats.rangeMul) || 1;
    return chordInfo(this.cx, this.cy, this.shape.rx * 1.06 * rMul, this.shape.ry * 1.06 * rMul, x1, y1, x2, y2);
  }

  // ─────────────────────────────────────────────────────────── 타겟
  spawnTarget(round) {
    const tier = tierForRound(round);
    const wall = isWallRound(round);
    const mul = this.stats ? this.stats.hpMul : 1;
    const maxHp = Math.round(targetMaxHp(round) * mul);
    this.round = round;
    this.target = {
      round, tier, tierIdx: tierIndex(tier), wall,
      hp: maxHp, maxHp, value: bossValue(round),
      seed: hashSeed(round * 7919 + tierIndex(tier) * 104729 + 17),
      flash: 0, recoil: 0, spawnT: 0, rot: 0,
      cracks: [], stage: 0, broken: false, shakeSeed: 0, phase: 0,
      bleedDps: 0, bleedT: 0,
    };
    this.shape = this.shapeFor(tier);
    if (round >= ORBITAL.unlockRound && !this.orbGiven) this.orbGiven = true;
    this.seals = [];
    this.sealT = Math.min(2.2, BASE.sealEvery * 0.5);
    this.fever = Math.min(100, this.stats ? this.stats.startFever : 0);
    this.feverT = 0;
    this.feverChain = 0;
    this.holding = false;
    this.heat = 0;
    this.overheatTick = 0;
    this.overheatFired = false;
    this.events.push({ type: 'spawn', round, tier, wall });
    if (this.mode === 'run') {
      if (!this.save.seenTiers[tier.id]) {
        this.save.seenTiers[tier.id] = true;
        this.events.push({ type: 'tier', tier });
      }
      if (wall) this.events.push({ type: 'wall', round, mul: WALLS[round] });
      for (const id of WEAPON_ORDER) {
        if (WEAPONS[id].unlockRound === round && round > 1) this.events.push({ type: 'unlock', id });
      }
      if (ORBITAL.unlockRound === round) this.events.push({ type: 'unlock', id: 'orbital' });
    }
  }

  // ─────────────────────────────────────────────────────────── 런 시작 (골드·기본강화 유지!)
  startRun() {
    // 일반 런에서는 골드와 기본 강화(stars)를 초기화하지 않고 세이브에서 유지한다!
    this.stars = { ...(this.save.stars || {}) };
    this.gold = this.save.gold || 0;
    this.resetStats();
    this.mode = 'run';
    this.paused = false;
    this.round = this.stats.startRound;
    this.timeMax = runTimeMax(this.stats, this.save);
    // 시련 시간 압박 적용
    for (const id of this.save.contracts || []) {
      const c = CONTRACT_BY_ID[id];
      if (c && c.timeCut) this.timeMax = Math.max(5, this.timeMax - c.timeCut);
    }
    this.timeLeft = this.timeMax;
    this.goldBank = 0;
    this.coresRun = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.fever = Math.min(100, this.stats.startFever || 0);
    this.feverT = 0;
    this.breakT = 0;
    this.endT = 0;
    this.hitstop = 0;
    this.lastResult = null;
    this.timeScale = 1;
    this.runtime = 0;
    this.bladeCounter = 0;
    this.hitCounter = 0;
    this.nextFirstStrike = false;
    this.combo = 0;
    this.comboT = 0;
    this.stroke = null;
    this.orbGiven = false;
    this._sealWeapon = null;
    this.runContractMul = 1;
    for (const id of this.save.contracts || []) {
      const c = CONTRACT_BY_ID[id];
      if (c && c.coreMul) this.runContractMul *= c.coreMul;
    }
    this.bestAtStart = { ...this.save.best };
    this.tabsSeen = { stars: true, skills: true };
    for (const t of TABS) {
      if (tabState(t.id, this.save, Math.max(this.round, this.save.best.round)).open) this.tabsSeen[t.id] = true;
    }
    this.refreshTabs();
    this.events.push({ type: 'start', round: this.round });
    this.spawnTarget(this.round);
    this.events.push({ type: 'resume', round: this.round });
  }

  refreshTabs() {
    const r = Math.max(this.round, this.save.best.round);
    for (const t of TABS) {
      const st = tabState(t.id, this.save, r);
      if (st.open && !this.tabsSeen[t.id]) {
        this.tabsSeen[t.id] = true;
        if (this.mode === 'run' || this.mode === 'break') this.events.push({ type: 'tabUnlock', id: t.id, kr: t.kr });
      }
    }
  }

  // ─────────────────────────────────────────────────────────── 검류 무기
  isUnlocked(id) {
    const best = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    if (id === 'orbital') return (best >= ORBITAL.unlockRound || this.stats.orbitalBlades > 0) && this.stats.orbitalBlades > 0;
    if (!WEAPONS[id]) return false;
    if (this.stats.disableWeapon === id) return false;
    return best >= WEAPONS[id].unlockRound;
  }

  unlockedWeapons() { return WEAPON_ORDER.filter((id) => this.isUnlocked(id)); }

  switchWeapon(id) {
    if (!this.isUnlocked(id) || this.weapon === id) return this.weapon === id;
    this.weapon = id;
    this.stroke = null;
    this.heat = 0;
    this.setHolding(false);
    this.events.push({ type: 'switch', id });
    return true;
  }

  cycleWeapon(dir = 1) {
    const list = this.unlockedWeapons();
    if (!list.length) return this.weapon;
    const i = Math.max(0, list.indexOf(this.weapon));
    return this.switchWeapon(list[(i + dir + list.length) % list.length]) ? this.weapon : this.weapon;
  }

  setPointer(x, y) { this.pointer.x = x; this.pointer.y = y; }

  effectiveSpeed() {
    const comboBoost = (this.stats.relicFlags.comboHaste && this.combo >= 5) ? 1.35 : 1;
    return this.stats.speed * comboBoost;
  }

  // ─────────────────────────────────────────────────────────── 1. 발도 참격 (무클릭/드래그 공용)
  slash(x1, y1, x2, y2) {
    if (this.mode !== 'run') return 0;
    const seg = Math.hypot(x2 - x1, y2 - y1);
    if (!this.stroke) this.stroke = { x1, y1, x2, y2, len: 0 };
    this.stroke.x2 = x2;
    this.stroke.y2 = y2;
    this.stroke.len += seg;
    const c = this.chord(this.stroke.x1, this.stroke.y1, this.stroke.x2, this.stroke.y2);
    this.events.push({ type: 'slash', x1, y1, x2, y2, hit: c.hit, through: c.through });
    if (this.weapon !== 'blade') {
      this.stroke = null;
      return 0;
    }
    if (this.cd.blade > 0) return 0;
    if (this.stroke.len < BASE.minStroke) return 0;
    if (!c.hit) {
      if (this.stroke.len > BASE.minStroke * 2.4) this.stroke = null;
      return 0;
    }
    // chord(1.06)와 정합되도록 1.08 기준 탈출 확인 → 진입 직후 스침 방지 + 100% 관통 일섬!
    const exited = !this.hitTest(x2, y2, 1.08);
    if (!exited && !c.through) return 0;
    return this.cut(c);
  }

  cut(c, strokeArg) {
    const stroke = strokeArg || this.stroke;
    if (!stroke) return 0;
    const s = this.shape;
    this.stroke = null;
    this.cd.blade = (BASE.swingCd * (this.stats.bladeCdMul || 1)) / this.effectiveSpeed();

    const bothInside = c.inside1 && c.inside2;
    const shallow = stroke.len < s.rx * 0.52;
    let factor;
    let kind;
    if (bothInside) {
      factor = BASE.cutMin + 0.12 * Math.min(1, c.frac);
      kind = 'scratch';
    } else if (c.through) {
      factor = BASE.cutMax;
      kind = 'iai';
    } else {
      factor = clamp(0.32 + 0.82 * c.frac, 0.32, 1.45);
      kind = 'cut';
    }
    if (shallow && !c.through) factor *= 0.6;
    if (kind === 'scratch') { this.combo = 0; this.comboT = 0; }

    // 트라이포트: 연격 증폭 & 차원 양단
    const stepMul = this.hasTripod('blade', 'combo_amp') ? 2 : 1;
    const rhythm = kind === 'scratch' ? 1 : 1 + Math.min(this.combo, this.stats.comboMax) * BASE.comboStep * stepMul;
    let dmg = this.power * WEAPONS.blade.mult * this.stats.bladeMul * factor * rhythm;
    if (kind === 'iai' && this.hasTripod('blade', 'dim_cleave')) dmg *= 1.55;

    const forceCrit = kind === 'iai';
    const extraCrit = this.hasTripod('blade', 'keen_edge') ? 0.15 : 0;
    const seal = this.sealNear(c.mx, c.my, 58) || this.sealAlong(stroke.x1, stroke.y1, stroke.x2, stroke.y2, 46);
    if (seal) {
      dmg = this.sealHit(seal, dmg);
      if (this.hasTripod('blade', 'seal_rend')) dmg *= 1.55;
    }

    const dealt = this.addDamage(dmg, {
      weapon: 'blade', x: c.mx, y: c.my, heavy: kind === 'iai',
      forceCrit, extraCrit, kind, frac: c.frac, through: c.through,
      x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
    });
    if (kind !== 'scratch') {
      this.combo += 1;
      this.comboT = BASE.comboLife + (this.stats.comboLifeBonus || 0);
    }
    this.events.push({
      type: 'cut', kind, x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
      mx: c.mx, my: c.my, frac: c.frac, combo: this.combo, dmg: dealt,
    });

    // 트라이포트: 출혈 검흔
    if (this.hasTripod('blade', 'bleed_cut')) this.applyBleed(dmg * 0.45, 3.0);

    // 트라이포트(잔상 베기) & 유물(일섬의 메아리)
    if (kind === 'iai' && this.target && !this.target.broken) {
      let echoFrac = 0;
      if (this.hasTripod('blade', 'afterimage')) echoFrac += 0.35;
      if (this.stats.relicFlags.iaiEcho) echoFrac += 0.50;
      if (echoFrac > 0) {
        this.addDamage(dmg * echoFrac, { weapon: 'blade', proc: true, x: c.mx, y: c.my });
        this.events.push({ type: 'proc', kind: 'afterimage', x: c.mx, y: c.my });
      }
    }

    this.bladeCounter++;
    if (this.bladeCounter % 8 === 0 && this.hasLink('blade-drill')) {
      this.addDamage(this.power * 2.2 * this.stats.drillMul, { weapon: 'drill', proc: true, x: this.cx, y: this.cy });
      this.events.push({ type: 'proc', kind: 'sear', x: this.cx, y: this.cy });
    }
    if (this.hasLink('blade-orbital') && this.orbital.length) {
      this.addDamage(this.power * 0.4 * this.stats.orbitalMul, { weapon: 'orbital', proc: true, x: this.cx, y: this.cy });
    }
    return dealt;
  }

  endStroke() {
    const st = this.stroke;
    this.stroke = null;
    if (!st || this.mode !== 'run' || this.weapon !== 'blade') return 0;
    if (st.len < BASE.minStroke || this.cd.blade > 0) return 0;
    const c = this.chord(st.x1, st.y1, st.x2, st.y2);
    if (!c.hit) return 0;
    return this.cut(c, st);
  }

  // ─────────────────────────────────────────────────────────── 2. 연속 찌르기 (클릭/무클릭 스와이프)
  strike(x, y) {
    if (this.mode !== 'run' || this.weapon !== 'hammer') return 0;
    if (this.cd.hammer > 0) return 0;
    this.cd.hammer = (WEAPONS.hammer.cd * (this.stats.hammerCdMul || 1)) / this.effectiveSpeed();
    const hit = this.hitTest(x, y, 1.2);
    this.events.push({ type: 'slam', x, y, hit });
    if (!hit) return 0;

    const seal = this.sealNear(x, y, 64);
    let dmg = this.power * WEAPONS.hammer.mult * this.stats.hammerMul;
    if (this.hasTripod('hammer', 'heart_pierce') && this.hpFrac <= 0.5) dmg *= 1.65;
    if (seal) dmg = this.sealHit(seal, dmg);

    const extraCritMult = this.hasTripod('hammer', 'vital_poke') ? 0.6 : 0;
    let dealt = 0;

    // 트라이포트: 쾌속 3연타
    if (this.hasTripod('hammer', 'triple_poke')) {
      for (let i = 0; i < 3; i++) {
        if (!this.target || this.target.broken) break;
        dealt += this.addDamage(dmg * 0.4, {
          weapon: 'hammer', heavy: i === 2, extraCritMult,
          x: x + (this.rng() - 0.5) * 28, y: y + (this.rng() - 0.5) * 28, seal: i === 0 && !!seal,
        });
      }
    } else {
      dealt = this.addDamage(dmg, { weapon: 'hammer', heavy: true, extraCritMult, x, y, seal: !!seal });
    }

    // 기본 강화: 찌르기 연타 & 트라이포트: 천검 난무 추가 연타
    const extraChance = (this.stats.thrustExtra || 0) + (this.hasTripod('hammer', 'flurry_storm') ? 0.25 : 0);
    if (extraChance > 0 && this.rng() < extraChance && this.target && !this.target.broken) {
      const mul = this.hasTripod('hammer', 'flurry_storm') ? 1.0 : 0.65;
      dealt += this.addDamage(dmg * mul, { weapon: 'hammer', proc: true, extraCritMult, x: x + 16, y: y - 12 });
    }

    if (this.hasTripod('hammer', 'sword_wave') && this.target && !this.target.broken) {
      this.addDamage(dmg * 0.45, { weapon: 'hammer', proc: true, x, y });
      this.events.push({ type: 'proc', kind: 'wave', x, y });
    }
    if (this.hasTripod('hammer', 'pierce_bleed')) this.applyBleed(dmg * 0.35, 3.0);
    if (this.hasTripod('hammer', 'res_siphon')) this.addFever(5);

    if (this.hasLink('blade-hammer')) {
      this.addDamage(this.power * 0.5 * this.stats.bladeMul, { weapon: 'blade', proc: true, x, y });
      this.events.push({ type: 'proc', kind: 'wave', x, y });
    }
    if (this.hasLink('hammer-drill')) {
      this.addDamage(this.power * 0.75 * this.stats.drillMul, { weapon: 'drill', proc: true, x, y });
      this.events.push({ type: 'proc', kind: 'vent', x, y });
    }
    if (this.hasLink('hammer-orbital') && this.orbital.length) {
      this.addDamage(this.orbital.length * this.power * 0.28 * this.stats.orbitalMul, { weapon: 'orbital', proc: true, x, y });
    }
    return dealt;
  }

  setHolding(on) {
    if (this.holding !== on) this.events.push({ type: on ? 'beamOn' : 'beamOff', x: this.pointer.x, y: this.pointer.y });
    this.holding = !!on;
    if (!on && !this.hasTripod('drill', 'heat_keep')) this.heat = 0;
  }

  hasLink(id) { return (this.stats.links || []).includes(id); }

  applyBleed(dps, dur = 3.0) {
    if (!this.target || this.target.broken) return;
    this.target.bleedDps = Math.max(this.target.bleedDps || 0, dps);
    this.target.bleedT = Math.max(this.target.bleedT || 0, dur);
  }

  addFever(amount) {
    if (this.feverOn) return;
    this.fever = Math.min(100, this.fever + amount * this.stats.feverGain);
    if (this.fever >= 100) this.igniteFever();
  }

  // ─────────────────────────────────────────────────────────── 약점 인장
  spawnSeal() {
    if (this.stats.noSeals || !this.target) return;
    const a = this.rng() * TAU;
    const r = 0.35 + this.rng() * 0.55;
    const seal = { nx: Math.cos(a) * r, ny: Math.sin(a) * r, t: 0, life: BASE.sealLife, id: Math.floor(this.rng() * 1e9) };
    this.seals.push(seal);
    if (this.seals.length > 4) this.seals.shift();
    this.events.push({ type: 'seal', seal });
  }

  sealWorld(seal) {
    const s = this.shape;
    return { x: this.cx + seal.nx * s.rx * 0.74, y: this.cy + seal.ny * s.ry * 0.74 };
  }

  sealNear(x, y, rad = 40) {
    for (let i = this.seals.length - 1; i >= 0; i--) {
      const s = this.seals[i];
      if (s.hit) continue;
      const p = this.sealWorld(s);
      if (Math.hypot(p.x - x, p.y - y) <= rad) return s;
    }
    return null;
  }

  sealAlong(x1, y1, x2, y2, rad = 34) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(len / 16));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = this.sealNear(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, rad);
      if (s) return s;
    }
    return null;
  }

  sealHit(seal, baseDmg) {
    seal.hit = true;
    seal.dead = true;
    const extraFever = this.stats.relicFlags.sealBurst ? 35 : 0;
    this.addFever(BASE.sealFever + extraFever);
    const w = this.sealWorld(seal);
    this.events.push({ type: 'sealHit', x: w.x, y: w.y });
    if (this.stats.relicFlags.sealBurst) {
      this.events.push({ type: 'proc', kind: 'wave', x: w.x, y: w.y });
    }
    return baseDmg * this.stats.sealDmg;
  }

  igniteFever() {
    this.fever = 0;
    this.feverT = BASE.feverTime;
    this.feverChain = 0;
    this.hitstop = Math.max(this.hitstop, 0.08);
    this.events.push({ type: 'fever', on: true });
  }

  // ─────────────────────────────────────────────────────────── 피해 계산 (유물·트라이포트 특수효과 통합)
  addDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (!(raw > 0)) return 0;
    const t = this.target;
    const flags = this.stats.relicFlags || {};

    // 유물: 최후 3초의 각성 (남은 시간 3초 이하 치명타 100% + 피해 1.5배)
    const last3 = !!(flags.last3s && this.timeLeft <= 3.0);
    const critChance = clamp(this.stats.crit + (opts.extraCrit || 0) + (last3 ? 1 : 0), 0, 1);
    const crit = opts.forceCrit || (!opts.noCrit && this.rng() < critChance);

    let dmg = raw * this.stats.dmgMul;
    if (t.wall) dmg *= this.stats.wallDmg;
    if (this.round > 50) dmg *= this.stats.voidMul;
    if (this.feverOn) dmg *= this.stats.feverPower;
    if (last3) dmg *= 1.5;
    if (flags.execute25 && (t.hp / t.maxHp) <= 0.25) dmg *= 1.8;
    if (flags.bleedBonus && (t.bleedT || 0) > 0) dmg *= 1.45;
    if (this.nextFirstStrike && !opts.proc) {
      this.nextFirstStrike = false;
      dmg *= 3.0;
    }

    if (crit) {
      let cm = this.stats.critMult + (opts.extraCritMult || 0);
      if (flags.bossCrit && (t.wall || this.round >= 20)) cm += 1.2;
      dmg *= cm;
    }
    if (opts.proc) dmg *= 0.9;
    dmg = Math.max(1, Math.round(dmg));

    const before = t.hp;
    t.hp = Math.max(0, t.hp - dmg);
    const real = before - t.hp;
    this.damage += real;
    this.hits += 1;
    if (crit) this.crits += 1;

    // 골드 — 보스 체력 감소 비율만큼 즉시 + 세이브 동기화
    let gold = (real / t.maxHp) * t.value * this.stats.goldMul;
    if (crit && flags.critGold && !opts.proc) gold += t.value * 0.04 * this.stats.goldMul;
    if (crit && flags.orbGold && opts.weapon === 'orbital') gold += t.value * 0.025 * this.stats.goldMul;
    this.gold += gold;
    this.save.gold = Math.floor(this.gold);
    this.goldBank += gold;

    t.flash = Math.min(1, t.flash + (opts.heavy ? 1 : opts.weapon === 'drill' ? 0.35 : 0.55));
    t.recoil = Math.min(1.4, t.recoil + (opts.heavy ? 0.95 : 0.3));
    if (opts.heavy) this.hitstop = Math.max(this.hitstop, crit ? HITSTOP * 1.7 : HITSTOP);
    else if (crit) this.hitstop = Math.max(this.hitstop, HITSTOP * 0.75);

    this.events.push({
      type: 'hit', weapon: opts.weapon || 'blade', dmg: real, crit, heavy: !!opts.heavy,
      x: opts.x, y: opts.y, frac: t.hp / t.maxHp, seal: !!opts.seal, proc: !!opts.proc,
      kind: opts.kind, gold,
    });

    // 유물: 검기 폭발의 핵 (베기/타격 5회마다 320% 검기 폭발)
    if (!opts.proc && flags.burst5 && t.hp > 0) {
      this.hitCounter = (this.hitCounter || 0) + 1;
      if (this.hitCounter % 5 === 0) {
        this.events.push({ type: 'proc', kind: 'aura', x: opts.x || this.cx, y: opts.y || this.cy });
        this.addDamage(this.power * 3.2, { weapon: 'blade', proc: true, heavy: true, x: opts.x || this.cx, y: opts.y || this.cy });
      }
    }

    const stage = t.hp / t.maxHp <= 0.2 ? 4 : t.hp / t.maxHp <= 0.4 ? 3 : t.hp / t.maxHp <= 0.6 ? 2 : t.hp / t.maxHp <= 0.8 ? 1 : 0;
    if (stage > t.stage) {
      t.stage = stage;
      this.events.push({ type: 'stage', stage, x: this.cx, y: this.cy });
    }
    if (t.wall) {
      const fr = t.hp / t.maxHp;
      if (fr <= BASE.wallPhaseAt[0] && t.phase < 1) {
        t.phase = 1;
        this.sealT = Math.min(this.sealT, 0.9);
        this.hitstop = Math.max(this.hitstop, 0.05);
        if (flags.phaseTime) this.timeLeft = Math.min(this.timeMax, this.timeLeft + 3.0);
        this.events.push({ type: 'phase', round: this.round, phase: 1 });
      } else if (fr <= BASE.wallPhaseAt[1] && t.phase < 2) {
        t.phase = 2;
        this.sealT = Math.min(this.sealT, 0.55);
        if (flags.phaseTime) this.timeLeft = Math.min(this.timeMax, this.timeLeft + 3.0);
        this.events.push({ type: 'phase', round: this.round, phase: 2 });
      }
    }
    if (t.hp <= 0) this.breakTarget();
    return real;
  }

  breakTarget() {
    if (!this.target || this.target.broken) return;
    const t = this.target;
    t.broken = true;
    t.stage = 4;
    this.mode = 'break';
    this.breakT = 0;
    this.breakHold = t.wall ? BASE.breakHoldWall : BASE.breakHold;
    this.timeScale = this.breakHold > 0 ? 0.22 : 1;
    this.setHolding(false);
    this.stroke = null;

    if (this.stats.relicFlags.firstStrike3x) this.nextFirstStrike = true;

    const wallMul = t.wall ? 1.5 : 1;
    const gain = Math.max(1, Math.round(coreGain(this.round, this.stats.coreMul * this.runContractMul) * wallMul));
    this.save.cores += gain;
    this.save.totalCores = (this.save.totalCores || 0) + gain;
    this.coresRun += gain;
    this.events.push({ type: 'core', amount: gain, x: this.cx, y: this.cy - this.baseR * 0.2, round: this.round, wall: t.wall });

    if (this.round >= 55 && this.round % 5 === 0) {
      this.awaken = (this.awaken || 0) + 1;
      const bonus = Math.max(5, Math.round(coreGain(this.round, this.stats.coreMul) * 1.5));
      this.save.cores += bonus;
      this.save.totalCores = (this.save.totalCores || 0) + bonus;
      this.coresRun += bonus;
      this.events.push({ type: 'awaken', round: this.round, amount: bonus, level: this.awaken });
    }

    if (t.wall) {
      const pool = Object.keys(LINK_BY_ID).filter((id) => !this.save.chips.includes(id));
      if (pool.length) {
        const id = pool[Math.floor(this.rng() * pool.length)];
        this.save.chips.push(id);
        this.events.push({ type: 'chip', id });
      }
    }
    this.events.push({ type: 'break', round: this.round, tier: t.tier, x: this.cx, y: this.cy, wall: t.wall });
    this.saveGame();
  }

  nextRound() {
    this.round += 1;
    if (this.round > this.save.best.round) {
      this.save.best.round = this.round;
    }
    this.refreshTabs();
    this.spawnTarget(this.round);
    this.mode = 'run';
    this.timeScale = 1;
    this.events.push({ type: 'ready', round: this.round });
  }

  // ─────────────────────────────────────────────────────────── 기본 강화 트리 (골드 · 모드 무관 상시 구매)
  starUnlocked(id) {
    const node = STAR_BY_ID[id];
    return starUnlocked(node, this.stars);
  }

  starNextCost(id) {
    const node = STAR_BY_ID[id];
    if (!node) return Infinity;
    const lv = this.starLevel(id);
    if (lv >= node.max) return Infinity;
    return starCost(node, lv);
  }

  canBuyStar(id) {
    const node = STAR_BY_ID[id];
    if (!node) return false;
    if (!starUnlocked(node, this.stars)) return false;
    if (this.starLevel(id) >= node.max) return false;
    return this.gold >= starCost(node, this.starLevel(id));
  }

  buyStar(id) {
    if (!this.canBuyStar(id)) return false;
    const node = STAR_BY_ID[id];
    const cost = starCost(node, this.starLevel(id));
    this.gold = Math.max(0, this.gold - cost);
    this.stars[id] = this.starLevel(id) + 1;
    this.save.gold = Math.floor(this.gold);
    this.save.stars = { ...this.stars };
    this.resetStats();
    if (id === 'time') {
      const next = runTimeMax(this.stats, this.save);
      const add = Math.max(0, next - this.timeMax);
      this.timeMax = next;
      if (this.mode === 'run' || this.mode === 'break') {
        this.timeLeft = Math.min(this.timeMax, this.timeLeft + add);
      }
    }
    this.events.push({ type: 'starBuy', id, level: this.stars[id], cost });
    this.saveGame();
    return true;
  }

  // 영구 강화 (코어)
  permaLevel(id) { return (this.save.perma && this.save.perma[id]) || 0; }

  permaNextCost(id) {
    const node = PERMA_BY_ID[id];
    if (!node) return Infinity;
    const lv = this.permaLevel(id);
    if (lv >= node.max) return Infinity;
    return permaCost(node, lv);
  }

  buyPerma(id) {
    const node = PERMA_BY_ID[id];
    if (!node) return false;
    const lv = this.permaLevel(id);
    if (lv >= node.max) return false;
    const cost = permaCost(node, lv);
    if ((this.save.cores || 0) < cost) return false;
    this.save.cores -= cost;
    this.save.perma[id] = lv + 1;
    this.resetStats();
    this.events.push({ type: 'permaBuy', id, level: this.save.perma[id], cost });
    this.saveGame();
    return true;
  }

  starProgress() {
    let have = 0, total = 0;
    for (const n of STARS) { have += this.starLevel(n.id); total += n.max; }
    return { have, total, frac: total ? have / total : 0 };
  }

  // ─────────────────────────────────────────────────────────── 유물 (3택 뽑기 · 점진 가격 · 슬롯 확장)
  relicCost() { return relicDrawCost(this.save); }

  startRelicDraft() {
    if (this.save.relicDraft && this.save.relicDraft.length) {
      return { ok: true, choices: this.save.relicDraft.map((id) => RELIC_BY_ID[id]).filter(Boolean) };
    }
    const cost = this.relicCost();
    if (this.save.cores < cost) return { ok: false, reason: '코어 부족' };
    const pool = RELICS.filter((r) => !this.save.relics.includes(r.id));
    if (!pool.length) return { ok: false, reason: '모두 모았다' };

    this.save.cores -= cost;
    const copy = [...pool];
    const picked = [];
    while (picked.length < 3 && copy.length > 0) {
      const idx = Math.floor(this.rng() * copy.length);
      picked.push(copy.splice(idx, 1)[0]);
    }
    this.save.relicDraft = picked.map((r) => r.id);
    this.events.push({ type: 'relicDraft', choices: picked });
    this.saveGame();
    return { ok: true, choices: picked, cost };
  }

  pickRelicDraft(id) {
    const draft = this.save.relicDraft;
    if (!Array.isArray(draft) || !draft.includes(id)) return { ok: false, reason: '잘못된 선택' };
    const r = RELIC_BY_ID[id];
    if (!r) return { ok: false, reason: '유물 없음' };
    if (!this.save.relics.includes(id)) this.save.relics.push(id);
    if (this.save.equipped.length < relicSlots(this.save) && !this.save.equipped.includes(id)) {
      this.save.equipped.push(id);
    }
    this.save.relicDraft = null;
    this.resetStats();
    this.events.push({ type: 'relic', relic: r });
    this.saveGame();
    return { ok: true, relic: r };
  }

  // 호환용 단일 호출 (시뮬레이터/테스트에서 3택 후 첫 후보 즉시 선택)
  drawRelic() {
    const d = this.startRelicDraft();
    if (!d.ok) return d;
    return this.pickRelicDraft(d.choices[0].id);
  }

  expandRelicSlot() {
    const cost = relicSlotExpandCost(this.save);
    if (!Number.isFinite(cost)) return { ok: false, reason: '최대 슬롯' };
    if (this.save.cores < cost) return { ok: false, reason: '코어 부족' };
    this.save.cores -= cost;
    this.save.relicSlotBuys = (this.save.relicSlotBuys || 0) + 1;
    this.events.push({ type: 'slotExpand', slots: relicSlots(this.save), cost });
    this.saveGame();
    return { ok: true, slots: relicSlots(this.save) };
  }

  toggleRelic(id) {
    if (!this.save.relics.includes(id)) return false;
    const i = this.save.equipped.indexOf(id);
    if (i >= 0) this.save.equipped.splice(i, 1);
    else {
      if (this.save.equipped.length >= relicSlots(this.save)) return false;
      this.save.equipped.push(id);
    }
    this.resetStats();
    this.events.push({ type: 'equip', id });
    this.saveGame();
    return true;
  }

  // ─────────────────────────────────────────────────────────── 배선
  socketLink(id) {
    if (!LINK_BY_ID[id]) return false;
    if (this.save.links.includes(id)) return false;
    if (!this.save.chips.includes(id)) return false;
    if (this.save.links.length >= 6) return false;
    this.save.links.push(id);
    this.resetStats();
    this.events.push({ type: 'socket', id });
    this.saveGame();
    return true;
  }

  unsocketLink(id) {
    const i = this.save.links.indexOf(id);
    if (i < 0) return false;
    this.save.links.splice(i, 1);
    this.resetStats();
    this.saveGame();
    return true;
  }

  // ─────────────────────────────────────────────────────────── 시련
  toggleContract(id) {
    const c = CONTRACT_BY_ID[id];
    if (!c) return false;
    if (!contractsUnlocked(this.save, this.round)) return false;
    const i = this.save.contracts.indexOf(id);
    if (i >= 0) this.save.contracts.splice(i, 1);
    else {
      if (this.save.contracts.length >= 3) return false;
      this.save.contracts.push(id);
      this.save.seenContracts[id] = true;
    }
    this.resetStats();
    this.events.push({ type: 'contract', id, on: i < 0 });
    this.saveGame();
    return true;
  }

  // ─────────────────────────────────────────────────────────── 수동 전략 환생 (Prestige)
  canRebirth() {
    const peak = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    return peak >= BASE.rebirthUnlock;
  }

  rebirthBonus() {
    if (!this.canRebirth()) return 0;
    const peak = Math.max(this.round, (this.save.best && this.save.best.round) || 0);
    return rebirthCores(peak, (this.stats && this.stats.coreMul) || 1);
  }

  rebirth() {
    if (!this.canRebirth()) return null;
    const bonus = this.rebirthBonus();
    this.save.cores += bonus;
    this.save.totalCores = (this.save.totalCores || 0) + bonus;
    this.coresRun += bonus;
    this.save.rebirths = (this.save.rebirths || 0) + 1;

    // 수동 환생 초기화: 골드 · 기본 강화(stars) · 현재 라운드 → 1R부터 영구 배율과 함께 재시작!
    this.stars = {};
    this.save.stars = {};
    this.resetStats();
    const startGold = this.stats.startGold || 0;
    this.gold = startGold;
    this.save.gold = startGold;
    this.round = 1;
    this.timeMax = runTimeMax(this.stats, this.save);
    this.timeLeft = this.timeMax;
    this.setHolding(false);
    this.stroke = null;
    this.combo = 0;
    this.comboT = 0;

    this.events.push({ type: 'rebirth', amount: bonus, rebirths: this.save.rebirths });
    this.saveGame();
    // 환생 즉시 1라운드 새 보스 준비
    if (this.mode === 'run' || this.mode === 'break') {
      this.startRun();
    } else {
      this.spawnTarget(1);
    }
    return { bonus, rebirths: this.save.rebirths };
  }

  saveGame() {
    if (!this.storage) return false;
    if (this.devSession) return false;
    this.save.gold = Math.floor(this.gold);
    this.save.stars = { ...this.stars };
    return saveTo(this.storage, this.save);
  }

  setMuted(m) { this.save.muted = !!m; this.saveGame(); }
  setReduced(r) { this.save.reduced = !!r; this.saveGame(); }
  setHoverAttack(h) { this.save.hoverAttack = !!h; this.saveGame(); }

  // ─────────────────────────────────────────────────────────── 프레임 진행
  update(dt) {
    const d = Math.min(0.05, Math.max(0, dt));
    this.time += d;
    if (this.hitstop > 0) this.hitstop = Math.max(0, this.hitstop - d);
    if (this.target) {
      this.target.spawnT = Math.min(1, this.target.spawnT + d * 3.2);
      this.target.flash = Math.max(0, this.target.flash - d * 5.2);
      this.target.recoil = Math.max(0, this.target.recoil - d * 7);
      this.target.rot += d * (this.target.tier.shape === 'sphere' ? 0.5 : this.target.tier.shape === 'monolith' ? 0.16 : 0.04);
    }

    if (this.mode === 'run') {
      if (this.hitstop > 0) return;
      this.runtime += d;
      this.cd.blade = Math.max(0, this.cd.blade - d);
      this.cd.hammer = Math.max(0, this.cd.hammer - d);
      this.cd.drill = Math.max(0, this.cd.drill - d);

      // 시련 재생 장갑
      if (this.stats.regen > 0 && this.target && !this.target.broken && this.target.hp < this.target.maxHp) {
        this.target.hp = Math.min(this.target.maxHp, this.target.hp + this.target.maxHp * this.stats.regen * d);
      }

      // 트라이포트 출혈 DoT
      if (this.target && !this.target.broken && this.target.bleedT > 0) {
        this.target.bleedT = Math.max(0, this.target.bleedT - d);
        this.bleedTick -= d;
        if (this.bleedTick <= 0) {
          this.bleedTick = 0.35;
          this.addDamage(this.target.bleedDps * 0.35, {
            weapon: 'blade', proc: true, noCrit: true,
            x: this.cx + (this.rng() - 0.5) * this.shape.rx * 0.6,
            y: this.cy + (this.rng() - 0.5) * this.shape.ry * 0.6,
          });
        }
      }

      if (this.combo > 0) {
        this.comboT -= d;
        if (this.comboT <= 0) { this.combo = 0; this.comboT = 0; }
      }
      this.timeLeft -= d;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endRun(); return; }

      if (!this.stats.noSeals) {
        this.sealT -= d;
        const every = this.feverOn ? BASE.feverSealEvery
          : BASE.sealEvery * (this.target && this.target.wall && this.target.phase > 0 ? BASE.wallPhaseSeal : 1);
        if (this.sealT <= 0) { this.sealT = every; this.spawnSeal(); }
      }
      for (let i = this.seals.length - 1; i >= 0; i--) {
        const s = this.seals[i];
        s.t += d;
        if (s.t >= s.life) {
          if (!s.hit && !s.dead) {
            this.fever = Math.max(0, this.fever - BASE.sealMissFever);
            const w = this.sealWorld(s);
            this.events.push({ type: 'sealMiss', x: w.x, y: w.y });
          }
          this.seals.splice(i, 1);
        }
      }

      if (this.feverT > 0) {
        this.feverT -= d;
        this.feverChain -= d;
        if (this.feverChain <= 0) {
          this.feverChain = 0.42;
          this.addDamage(this.power * 0.85 * this.stats.dmgMul, {
            weapon: 'fever', noCrit: false, proc: true,
            x: this.cx + (this.rng() - 0.5) * this.baseR, y: this.cy + (this.rng() - 0.5) * this.baseR,
          });
          this.events.push({ type: 'chain', x: this.cx, y: this.cy });
        }
        if (this.feverT <= 0) { this.feverT = 0; this.events.push({ type: 'fever', on: false }); }
      }

      // 3. 차원 관통검
      const drillPad = this.hasTripod('drill', 'wide_beam') ? 1.42 : 1.18;
      if (this.weapon === 'drill' && this.holding && this.hitTest(this.pointer.x, this.pointer.y, drillPad)) {
        const hRate = WEAPONS.drill.heatRate * (this.hasTripod('drill', 'fast_heat') ? 2.0 : 1.0);
        this.heat = Math.min(WEAPONS.drill.heatMax, this.heat + d * hRate);
        const atMax = this.heat >= WEAPONS.drill.heatMax * 0.96;

        // 유물: 과열 방전 코일 (최대 과열 최초 도달 시 400% 방전)
        if (atMax && !this.overheatFired && this.stats.relicFlags.overheatNova) {
          this.overheatFired = true;
          this.addDamage(this.power * 4.0 * this.stats.drillMul, { weapon: 'drill', heavy: true, proc: true, x: this.pointer.x, y: this.pointer.y });
          this.events.push({ type: 'proc', kind: 'vent', x: this.pointer.x, y: this.pointer.y });
        }
        // 트라이포트: 관통 폭발 (최대 열기 유지 시 0.8초마다 280% 폭발)
        if (atMax && this.hasTripod('drill', 'pierce_nova')) {
          this.overheatTick -= d;
          if (this.overheatTick <= 0) {
            this.overheatTick = 0.8;
            this.addDamage(this.power * 2.8 * this.stats.drillMul, { weapon: 'drill', heavy: true, proc: true, x: this.pointer.x, y: this.pointer.y });
            this.events.push({ type: 'proc', kind: 'sear', x: this.pointer.x, y: this.pointer.y });
          }
        }

        if (this.cd.drill <= 0) {
          this.cd.drill = WEAPONS.drill.cd / this.effectiveSpeed() / (this.feverOn ? BASE.feverSpeed : 1);
          const ramp = 1 + (this.heat - 1) * 0.6;
          const seal = this.sealNear(this.pointer.x, this.pointer.y, 48);
          let dmg = this.power * WEAPONS.drill.mult * this.stats.drillMul * Math.max(0.6, ramp);
          const collapse = atMax && this.hasTripod('drill', 'dim_collapse');
          if (collapse) dmg *= 1.45;
          if (seal) dmg = this.sealHit(seal, dmg);
          this.addDamage(dmg, { weapon: 'drill', extraCrit: collapse ? 0.45 : 0, x: this.pointer.x, y: this.pointer.y, seal: !!seal });
          if (this.hasTripod('drill', 'melt_bleed')) this.applyBleed(dmg * 1.4, 2.5);
          if (this.hasTripod('drill', 'beam_res')) this.addFever(1.8);
        }
      } else {
        const coolRate = this.hasTripod('drill', 'heat_keep') ? 1.5 : 3.4;
        this.heat = Math.max(0, this.heat - d * coolRate);
        if (this.heat < WEAPONS.drill.heatMax * 0.5) this.overheatFired = false;
      }

      // 4. 비검 위성
      if (this.orbital.length) {
        const n = this.orbital.length;
        const feverOrb = (this.feverOn && this.hasTripod('orbital', 'fever_swords')) ? 2.2 : (this.feverOn ? 1.3 : 1);
        const spin = ORBITAL.speed * this.effectiveSpeed() * (this.stats.orbitalSpeed || 1) * feverOrb;
        for (let i = 0; i < n; i++) {
          const o = this.orbital[i];
          o.angle = (this.time * spin + (i / n) * TAU) % TAU;
          const rr = (this.baseR || 300) * ORBITAL.radius;
          o.x = this.cx + Math.cos(o.angle) * rr;
          o.y = this.cy + Math.sin(o.angle) * rr * 0.74;
          const drillBoost = (this.hasLink('drill-orbital') && this.weapon === 'drill' && this.holding) ? 2.2 : 1;
          this.orbitalT[i] -= d * drillBoost * feverOrb * (this.stats.orbitalSpeed || 1);
          if (this.orbitalT[i] <= 0) {
            this.orbitalT[i] = ORBITAL.cd / this.effectiveSpeed();
            let dmg = this.power * ORBITAL.mult * this.stats.orbitalMul;
            let seal = null;
            if (this.hasTripod('orbital', 'seal_seeker') && this.seals.length) {
              seal = this.seals.find((s) => !s.hit && !s.dead) || null;
              if (seal) dmg = this.sealHit(seal, dmg);
            }
            this.addDamage(dmg, { weapon: 'orbital', x: o.x, y: o.y, seal: !!seal });
            if (this.hasTripod('orbital', 'bleed_orb')) this.applyBleed(dmg * 0.8, 2.5);
            if (this.hasTripod('orbital', 'homing_burst') && this.rng() < 0.25) {
              this.addDamage(dmg * 1.4, { weapon: 'orbital', proc: true, x: this.cx, y: this.cy });
              this.events.push({ type: 'proc', kind: 'wave', x: o.x, y: o.y });
            }
          }
        }
      }
    } else if (this.mode === 'break') {
      this.breakT += d;
      if (this.breakT >= (this.breakHold || BASE.breakHold)) {
        this.events.push({ type: 'clear', round: this.round });
        this.nextRound();
      }
    } else if (this.mode === 'ending') {
      this.endT += d;
      if (this.endT >= 0.65) this.finalizeRun();
    }
  }

  syncOrbitals() {
    const n = clamp(this.stats ? this.stats.orbitalBlades : 0, 0, ORBITAL.maxBlades);
    if (!this.orbital) this.orbital = [];
    if (!this.orbitalT) this.orbitalT = [];
    if (n === this.orbital.length) return;
    this.orbital = [];
    this.orbitalT = [];
    for (let i = 0; i < n; i++) {
      this.orbital.push({ x: this.cx, y: this.cy, angle: (i / Math.max(1, n)) * TAU, i });
      this.orbitalT.push(i * 0.06);
    }
  }

  // ─────────────────────────────────────────────────────────── 일반 런 종료 (자동 환생 없음! 골드·강화 유지!)
  endRun() {
    if (this.mode === 'ending' || this.mode === 'results') return;
    this.mode = 'ending';
    this.endT = 0;
    this.setHolding(false);
    this.timeScale = 1;
    this.events.push({ type: 'end', round: this.round });
  }

  finalizeRun() {
    if (this.mode === 'results') return null;
    const prevBest = { ...this.save.best };
    this.save.runs += 1;
    this.save.gold = Math.floor(this.gold);
    this.save.stars = { ...this.stars };
    this.save.totalDamage = (this.save.totalDamage || 0) + Math.floor(this.damage);
    if (this.runtime > (this.save.bestTime || 0)) this.save.bestTime = this.runtime;

    const reached = this.round;
    const isBest = reached > this.save.best.round;
    if (isBest) this.save.best = { round: reached, cores: Math.floor(this.coresRun), run: this.save.runs };
    if (reached >= 51) this.save.voidBest = Math.max(this.save.voidBest || 0, reached);

    const fresh = freshMilestones(this.save);
    this.mode = 'results';
    this.timeScale = 1;
    this.lastResult = {
      round: reached,
      bestRound: this.save.best.round,
      cleared: Math.max(0, reached - 1),
      cores: Math.floor(this.coresRun),
      gold: Math.floor(this.goldBank),
      totalGold: Math.floor(this.gold),
      best: isBest,
      prevBest,
      totalCores: this.save.cores,
      rebirths: this.save.rebirths || 0,
      damage: Math.floor(this.damage),
      crits: this.crits,
      hits: this.hits,
      time: this.runtime,
      timeMax: this.timeMax,
      win: reached >= 50,
      milestones: fresh.map((m) => m.kr),
      freshMilestones: fresh,
    };
    for (const m of fresh) this.events.push({ type: 'milestone', id: m.id, kr: m.kr, need: m.need });
    this.events.push({ type: 'results', result: this.lastResult });
    this.saveGame();
    return this.lastResult;
  }

  abandon() {
    if (this.mode === 'run' || this.mode === 'break') this.endRun();
    if (this.mode === 'ending') this.finalizeRun();
    return this.lastResult;
  }

  drainEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  step(dt) { this.update(dt); return this.drainEvents(); }

  snapshot() {
    return {
      mode: this.mode, round: this.round, timeLeft: this.timeLeft, timeMax: this.timeMax,
      gold: this.gold, cores: this.save.cores, weapon: this.weapon, stats: this.stats,
      target: this.target, hpFrac: this.hpFrac, heat: this.heat, orbital: this.orbital,
      fever: this.fever, feverT: this.feverT, seals: this.seals, combo: this.combo,
    };
  }
}

export { TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, STARS, BASE };
