// MONOLITH BREAKER — 게임 코어 (DOM 없음)
//
// 렌더러 · 입력 · 시뮬레이터 · QA가 모두 이 클래스 하나를 본다.
// 모든 피해 공식은 config.js 의 함수와 일치해야 한다.

import {
  BASE, HP, WALLS, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL,
  tierForRound, tierIndex, targetMaxHp, roundLimit, isWallRound, wallStep,
  pickCards, CARD_BY_ID, LAB, LAB_BY_ID, labCost, RELICS, RELIC_BY_ID,
  LINK_BY_ID, CONTRACTS, CONTRACT_BY_ID, CONTRACTS_UNLOCK_ROUND,
  gridBoost, echoGain, relicSlots, relicChanceFor, weaponDps, totalDps,
  createSave, normalizeSave, loadSaveFrom, saveTo,
  clamp, hashSeed, mulberry32,
} from './config.js?v=20261202steam1b';

const TAU = Math.PI * 2;
const HITSTOP = 0.055;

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
    this.timeLeft = 0;
    this.timeMax = 0;
    this.score = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.holding = false;
    this.pointer = { x: 0, y: 0 };
    this.swipe = 0;
    this.heat = 0;
    this.orbital = [];
    this.orbitalT = [];
    this.breakT = 0;
    this.endT = 0;
    this.hitstop = 0;
    this.forge = null;
    this.owned = {};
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
    this.cardsTaken = 0;
    this.roundStart = 0;
    this.runtime = 0;
    this.bestAtStart = { ...this.save.best };
    this.resetStats();
    this.layout(1600, 900);
    this.spawnTarget(1);
  }

  // ─────────────────────────────────────────────────────────── 스탯
  resetStats() {
    const s = {
      powerMul: 1, bladeMul: 1, hammerMul: 1, drillMul: 1, orbitalMul: 1,
      orbitalBlades: 0, speed: BASE.speed, crit: BASE.crit, critMult: BASE.critMult,
      sealDmg: BASE.sealDamage, sealFever: BASE.sealFever, feverGain: 1, feverPower: BASE.feverDmg,
      timeMul: 1, echoMul: 1, relicChance: 0, dmgMul: 1, startFever: 0,
      voidKey: 0, wallDmg: 1, startRound: 1, links: [], noSeals: false,
      regen: 0, disableWeapon: null, hpMul: 1, relicMul: 1, crackFever: 0, voidMul: 1,
    };
    // 연구소(별자리)
    for (const node of LAB) {
      const lv = this.labLevel(node.id);
      if (lv > 0 && node.apply) node.apply(s, lv);
    }
    // 유물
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
    // 시련 계약
    for (const id of this.save.contracts || []) {
      const c = CONTRACT_BY_ID[id];
      if (!c) continue;
      if (c.dmgMul) s.dmgMul *= c.dmgMul;
      if (c.hpMul) s.hpMul *= c.hpMul;
      if (c.limitMul) s.timeMul *= c.limitMul;
      if (c.feverDmg) s.feverPower *= c.feverDmg;
      if (c.noSeals) s.noSeals = true;
      if (c.regen) s.regen += c.regen;
      if (c.relicMul) s.relicMul *= c.relicMul;
      if (c.startRound) s.startRound = Math.max(s.startRound, 1 + c.startRound);
      if (c.disable) {
        const pool = WEAPON_ORDER.filter((w) => w !== 'blade');
        s.disableWeapon = pool[Math.floor(this.rng() * pool.length)] || 'hammer';
      }
    }
    // 시작 라운드
    s.startRound = clamp(s.startRound, 1, 9);
    // 이번 런에서 고른 카드
    for (const card of Object.keys(this.owned)) {
      const c = CARD_BY_ID[card];
      if (!c) continue;
      for (let i = 0; i < this.owned[card]; i++) c.apply(s);
    }
    this.stats = s;
    this.syncOrbitals();
  }

  get power() { return BASE.power * this.stats.powerMul; }
  get dps() { return totalDps(this.power, this.stats); }
  get critAvg() { return 1 + this.stats.crit * (this.stats.critMult - 1); }
  get hpFrac() { return this.target ? clamp(this.target.hp / this.target.maxHp, 0, 1) : 0; }
  get feverOn() { return this.feverT > 0; }

  labLevel(id) { return (this.save.lab && this.save.lab[id]) || 0; }

  // ─────────────────────────────────────────────────────────── 레이아웃
  layout(w, h) {
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(260, h);
    this.cx = this.viewW * 0.5;
    this.cy = this.viewH * 0.47;
    this.baseR = Math.min(this.viewW * 0.178, this.viewH * 0.29);
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const R = this.baseR || Math.min(this.viewW * 0.178, this.viewH * 0.29);
    const id = tier && tier.id;
    if (id === 'vault') return { rx: R * 1.24, ry: R * 1.02 };
    if (id === 'fusor') return { rx: R * 1.1, ry: R * 1.1 };
    if (id === 'obsidian') return { rx: R * 1.0, ry: R * 1.22 };
    if (id === 'void') return { rx: R * 0.8, ry: R * 1.34 };
    return { rx: R * 1.05, ry: R * 0.94 };
  }

  hitTest(x, y, pad = 1) {
    if (!this.target) return false;
    const s = this.shape;
    const dx = (x - this.cx) / (s.rx * pad);
    const dy = (y - this.cy) / (s.ry * pad);
    return dx * dx + dy * dy <= 1;
  }

  segmentHits(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(len / 12));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (this.hitTest(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return true;
    }
    return false;
  }

  // ─────────────────────────────────────────────────────────── 타겟
  spawnTarget(round) {
    const tier = tierForRound(round);
    const wall = isWallRound(round);
    let maxHp = targetMaxHp(round) * this.stats.hpMul;
    if (wall) maxHp = Math.round(maxHp);
    this.round = round;
    this.target = {
      round, tier, tierIdx: tierIndex(tier), wall,
      hp: maxHp, maxHp, seed: hashSeed(round * 7919 + tierIndex(tier) * 104729 + 17),
      flash: 0, recoil: 0, spawnT: 0, rot: 0,
      cracks: [], crack: 0, broken: false, stage: 0, shed: 0,
    };
    this.shape = this.shapeFor(tier);
    // R12에 위성 2기가 처음 열린다 (런 시작이 R12 이후면 즉시)
    if (round >= ORBITAL.unlockRound && !this.orbGiven) {
      this.orbGiven = true;
      this.stats.orbitalBlades += ORBITAL.baseBlades;
      this.syncOrbitals();
    }
    this.seals = [];
    this.sealT = Math.min(2.4, BASE.sealEvery * 0.55);
    this.fever = Math.min(100, this.stats.startFever);
    this.feverT = 0;
    this.feverChain = 0;
    this.holding = false;
    this.heat = 0;
    this.roundStart = this.time;
    this.events.push({ type: 'spawn', round, tier, wall });
    if (this.mode === 'run') {
      if (!this.save.seenTiers[tier.id]) {
        this.save.seenTiers[tier.id] = true;
        this.events.push({ type: 'tier', tier });
      }
      if (wall) this.events.push({ type: 'wall', round, mul: WALLS[round] });
      for (const id of WEAPON_ORDER) {
        const w = WEAPONS[id];
        if (w.unlockRound === round && round > 1) this.events.push({ type: 'unlock', id });
      }
      if (ORBITAL.unlockRound === round) this.events.push({ type: 'unlock', id: 'orbital' });
    }
  }

  // ─────────────────────────────────────────────────────────── 런
  startRun() {
    this.owned = {};
    this.cardsTaken = 0;
    this.resetStats();
    this.mode = 'run';
    this.paused = false;
    this.round = this.stats.startRound;
    this.limit = roundLimit(this.round, this.stats.timeMul);
    this.timeMax = this.limit;
    this.timeLeft = this.limit;
    this.score = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = this.stats.disableWeapon ? (this.stats.disableWeapon === 'blade' ? 'hammer' : 'blade') : 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.fever = 0;
    this.feverT = 0;
    this.breakT = 0;
    this.endT = 0;
    this.hitstop = 0;
    this.forge = null;
    this.lastResult = null;
    this.timeScale = 1;
    this.runtime = 0;
    this.bladeCounter = 0;
    this.orbGiven = false;
    this.runContractMul = 1;
    for (const id of this.save.contracts) {
      const c = CONTRACT_BY_ID[id];
      if (c && c.reward) this.runContractMul *= c.reward;
    }
    this.bestAtStart = { ...this.save.best };
    this.events.push({ type: 'start', round: this.round });
    this.spawnTarget(this.round);
    this.events.push({ type: 'resume', round: this.round });
  }

  // ─────────────────────────────────────────────────────────── 무기
  isUnlocked(id) {
    if (id === 'orbital') return this.round >= ORBITAL.unlockRound && this.stats.orbitalBlades > 0;
    if (!WEAPONS[id]) return false;
    if (this.stats.disableWeapon === id) return false;
    return this.round >= WEAPONS[id].unlockRound;
  }

  unlockedWeapons() {
    return WEAPON_ORDER.filter((id) => this.isUnlocked(id));
  }

  switchWeapon(id) {
    if (!this.isUnlocked(id) || this.weapon === id) return this.weapon === id;
    this.weapon = id;
    this.swipe = 0;
    this.heat = 0;
    this.holding = false;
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

  // 참격: 지나간 궤적을 따라 벤다.
  slash(x1, y1, x2, y2) {
    if (this.mode !== 'run') return 0;
    const hit = this.segmentHits(x1, y1, x2, y2);
    this.events.push({ type: 'slash', x1, y1, x2, y2, hit });
    if (this.weapon !== 'blade') return 0;
    const len = Math.hypot(x2 - x1, y2 - y1);
    this.swipe += len;
    if (this.cd.blade > 0 || this.swipe < 24) return 0;
    const factor = clamp(this.swipe / 220, 0.85, WEAPONS.blade.swingMax);
    this.swipe = 0;
    this.cd.blade = WEAPONS.blade.cd / this.stats.speed;
    if (!hit) {
      this.events.push({ type: 'whiff', x: x2, y: y2 });
      return 0;
    }
    // 궤적 위의 약점 인장을 정확히 지나면 정타
    const seal = this.sealAlong(x1, y1, x2, y2);
    let dmg = this.power * WEAPONS.blade.mult * this.stats.bladeMul * factor;
    if (seal) {
      dmg = this.sealHit(seal, dmg);
    }
    const dealt = this.addDamage(dmg, { weapon: 'blade', x: x2, y: y2, seal: !!seal });
    this.bladeCounter++;
    if (this.bladeCounter % 10 === 0 && this.hasLink('blade-drill')) {
      this.addDamage(this.power * 2.2 * this.stats.drillMul, { weapon: 'drill', proc: true, x: this.cx, y: this.cy });
      this.events.push({ type: 'proc', kind: 'sear', x: this.cx, y: this.cy });
    }
    if (this.hasLink('blade-orbital') && this.orbital.length) {
      this.addDamage(this.power * 0.4 * this.stats.orbitalMul, { weapon: 'orbital', proc: true, x: this.cx, y: this.cy });
    }
    return dealt;
  }

  // 타격: 내리친다.
  strike(x, y) {
    if (this.mode !== 'run' || this.weapon !== 'hammer') return 0;
    if (this.cd.hammer > 0) return 0;
    this.cd.hammer = WEAPONS.hammer.cd / this.stats.speed;
    const hit = this.hitTest(x, y, 1.16);
    this.events.push({ type: 'slam', x, y, hit });
    if (!hit) return 0;
    const seal = this.sealNear(x, y, 52);
    let dmg = this.power * WEAPONS.hammer.mult * this.stats.hammerMul;
    if (seal) dmg = this.sealHit(seal, dmg);
    const dealt = this.addDamage(dmg, { weapon: 'hammer', heavy: true, x, y, seal: !!seal });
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
    if (!on) this.heat = 0;
  }

  hasLink(id) { return (this.stats.links || []).includes(id); }

  // ─────────────────────────────────────────────────────────── 약점 인장
  spawnSeal() {
    if (this.stats.noSeals || !this.target) return;
    const a = this.rng() * TAU;
    const r = 0.25 + this.rng() * 0.65;
    const seal = {
      nx: Math.cos(a) * r,
      ny: Math.sin(a) * r,
      t: 0,
      life: BASE.sealLife,
      id: Math.floor(this.rng() * 1e9),
    };
    this.seals.push(seal);
    if (this.seals.length > 4) this.seals.shift();
    this.events.push({ type: 'seal', seal });
  }

  sealWorld(seal) {
    const s = this.shape;
    return {
      x: this.cx + seal.nx * s.rx * 0.74,
      y: this.cy + seal.ny * s.ry * 0.74,
    };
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
    this.fever = Math.min(100, this.fever + BASE.sealFever * this.stats.feverGain);
    if (this.fever >= 100 && !this.feverOn) this.igniteFever();
    this.events.push({ type: 'sealHit', x: this.sealWorld(seal).x, y: this.sealWorld(seal).y });
    return baseDmg * this.stats.sealDmg;
  }

  igniteFever() {
    this.fever = 0;
    this.feverT = BASE.feverTime;
    this.feverChain = 0;
    this.hitstop = Math.max(this.hitstop, 0.09);
    this.events.push({ type: 'fever', on: true });
  }

  // ─────────────────────────────────────────────────────────── 피해
  addDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (!(raw > 0)) return 0;
    const t = this.target;
    const crit = !opts.noCrit && this.rng() < this.stats.crit;
    let dmg = raw * this.stats.dmgMul;
    if (t.wall) dmg *= this.stats.wallDmg;
    if (this.round > 50) dmg *= this.stats.voidMul;
    if (this.feverOn) dmg *= this.stats.feverPower;
    if (crit) dmg *= this.stats.critMult;
    if (opts.proc) dmg *= 0.9;
    dmg = Math.max(1, Math.round(dmg));
    t.hp = Math.max(0, t.hp - dmg);
    this.damage += dmg;
    this.score += dmg;
    this.hits += 1;
    if (crit) this.crits += 1;
    t.flash = Math.min(1, t.flash + (opts.heavy ? 1 : 0.4));
    t.recoil = Math.min(1.4, t.recoil + (opts.heavy ? 0.95 : 0.26));
    t.crack = clamp(1 - t.hp / t.maxHp, 0, 1);
    if (opts.heavy) this.hitstop = Math.max(this.hitstop, crit ? HITSTOP * 1.7 : HITSTOP);
    else if (crit) this.hitstop = Math.max(this.hitstop, HITSTOP * 0.7);
    this.events.push({
      type: 'hit', weapon: opts.weapon || 'blade', dmg, crit, heavy: !!opts.heavy,
      x: opts.x, y: opts.y, frac: t.hp / t.maxHp, seal: !!opts.seal, proc: !!opts.proc,
    });
    const stage = t.hp / t.maxHp <= 0.2 ? 4 : t.hp / t.maxHp <= 0.4 ? 3 : t.hp / t.maxHp <= 0.6 ? 2 : t.hp / t.maxHp <= 0.8 ? 1 : 0;
    if (stage > t.stage) {
      t.stage = stage;
      this.events.push({ type: 'stage', stage, x: this.cx, y: this.cy });
      if (this.stats.crackFever) this.fever = Math.min(100, this.fever + this.stats.crackFever);
    }
    if (t.hp <= 0) this.breakTarget();
    return dmg;
  }

  breakTarget() {
    if (!this.target || this.target.broken) return;
    const t = this.target;
    t.broken = true;
    t.stage = 4;
    this.mode = 'break';
    this.breakT = 0;
    this.timeScale = BASE.breakSlow;
    this.holding = false;
    this.score += Math.round(t.maxHp * 0.05);
    this.events.push({ type: 'break', round: this.round, tier: t.tier, x: this.cx, y: this.cy, wall: t.wall });
  }

  nextRound() {
    const cleared = this.round;
    const wall = isWallRound(cleared);
    this.round += 1;
    const limit = roundLimit(this.round, this.stats.timeMul);
    this.timeMax = limit;
    this.timeLeft = limit;
    this.spawnTarget(this.round);
    const reward = this.awardClear(cleared, wall);
    this.openForge(reward);
  }

  awardClear(round, wall) {
    const out = { relic: null, chip: null, echoes: 0 };
    if (wall) {
      // 벽 보스: 칩셋 확정, 유물 확률
      const chipPool = Object.keys(LINK_BY_ID).filter((id) => !this.save.links.includes(id));
      if (chipPool.length) {
        const id = chipPool[Math.floor(this.rng() * chipPool.length)];
        this.save.chips.push(id);
        out.chip = id;
        this.events.push({ type: 'chip', id });
      }
      if (this.save.relics.length < RELICS.length || this.rng() < 0.3) out.relic = this.grantRelic();
    } else if (this.rng() < relicChanceFor(round) * 0.12 * this.stats.relicMul) {
      out.relic = this.grantRelic();
    }
    return out;
  }

  grantRelic() {
    const pool = RELICS.filter((r) => !this.save.relics.includes(r.id));
    if (!pool.length) {
      this.save.echoes += 4;
      this.events.push({ type: 'echoBonus', amount: 4 });
      return null;
    }
    const r = pool[Math.floor(this.rng() * pool.length)];
    this.save.relics.push(r.id);
    if (this.save.equipped.length < relicSlots(this.save)) this.save.equipped.push(r.id);
    this.resetStats();
    this.events.push({ type: 'relic', relic: r });
    this.saveGame();
    return r;
  }

  openForge(reward = {}) {
    this.forge = {
      round: this.round,
      options: pickCards(this.round, this.stats, this.rng, BASE.cardsPerPick),
      picked: -1,
      reward,
    };
    this.mode = 'forge';
    this.timeScale = 1;
    this.events.push({ type: 'forge', round: this.round, options: this.forge.options.map((c) => c.id) });
  }

  pickCard(i) {
    if (this.mode !== 'forge' || !this.forge) return false;
    const card = this.forge.options[i];
    if (!card) return false;
    card.apply(this.stats);
    this.owned[card.id] = (this.owned[card.id] || 0) + 1;
    this.cardsTaken += 1;
    this.forge.picked = i;
    this.events.push({ type: 'card', id: card.id, kr: card.kr, idx: i });
    this.mode = 'run';
    this.events.push({ type: 'resume', round: this.round });
    return true;
  }

  skipForge() {
    if (this.mode !== 'forge') return false;
    this.mode = 'run';
    this.events.push({ type: 'skip' });
    return true;
  }

  // ─────────────────────────────────────────────────────────── 진행
  update(dt) {
    const d = Math.min(0.05, Math.max(0, dt));
    this.time += d;
    if (this.hitstop > 0) { this.hitstop = Math.max(0, this.hitstop - d); }
    if (this.target) {
      this.target.spawnT = Math.min(1, this.target.spawnT + d * 2.4);
      this.target.flash = Math.max(0, this.target.flash - d * 4.4);
      this.target.recoil = Math.max(0, this.target.recoil - d * 6);
      this.target.rot += d * (this.target.tier.id === 'fusor' ? 0.5 : this.target.tier.id === 'void' ? 0.18 : 0.05);
    }

    if (this.mode === 'run') {
      if (this.hitstop > 0) return;
      this.runtime += d;
      this.cd.blade = Math.max(0, this.cd.blade - d);
      this.cd.hammer = Math.max(0, this.cd.hammer - d);
      this.cd.drill = Math.max(0, this.cd.drill - d);
      this.timeLeft -= d;
      if (this.stats.regen) this.target.hp = Math.min(this.target.maxHp, this.target.hp + this.target.maxHp * this.stats.regen * d);
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endRun(); return; }

      // 약점 인장
      if (!this.stats.noSeals) {
        this.sealT -= d;
        const every = this.feverOn ? BASE.feverSealEvery : BASE.sealEvery;
        if (this.sealT <= 0) { this.sealT = every; this.spawnSeal(); }
      }
      for (let i = this.seals.length - 1; i >= 0; i--) {
        const s = this.seals[i];
        s.t += d;
        if (s.t >= s.life) {
          if (!s.hit && !s.dead) {
            this.fever = Math.max(0, this.fever - BASE.sealMissFever);
            this.events.push({ type: 'sealMiss', x: this.sealWorld(s).x, y: this.sealWorld(s).y });
          }
          this.seals.splice(i, 1);
        }
      }

      // 피버
      if (this.feverT > 0) {
        this.feverT -= d;
        this.feverChain -= d;
        if (this.feverChain <= 0) {
          this.feverChain = 0.42;
          this.addDamage(this.power * 0.85 * this.stats.dmgMul, { weapon: 'fever', noCrit: false, x: this.cx + (this.rng() - 0.5) * this.baseR, y: this.cy + (this.rng() - 0.5) * this.baseR, proc: true });
          this.events.push({ type: 'chain', x: this.cx, y: this.cy });
        }
        if (this.feverT <= 0) { this.feverT = 0; this.events.push({ type: 'fever', on: false }); }
      }

      // 관통
      if (this.weapon === 'drill' && this.holding && this.hitTest(this.pointer.x, this.pointer.y, 1.12)) {
        this.heat = Math.min(WEAPONS.drill.heatMax, this.heat + d * WEAPONS.drill.heatRate);
        if (this.cd.drill <= 0) {
          this.cd.drill = WEAPONS.drill.cd / this.stats.speed / (this.feverOn ? BASE.feverSpeed : 1);
          const ramp = 1 + (this.heat - 1) * 0.6;
          const seal = this.sealNear(this.pointer.x, this.pointer.y, 40);
          let dmg = this.power * WEAPONS.drill.mult * this.stats.drillMul * Math.max(0.6, ramp);
          if (seal) dmg = this.sealHit(seal, dmg);
          this.addDamage(dmg, { weapon: 'drill', x: this.pointer.x, y: this.pointer.y, seal: !!seal });
        }
      } else {
        this.heat = Math.max(0, this.heat - d * 3.4);
      }

      // 위성
      if (this.orbital.length) {
        const n = this.orbital.length;
        const spin = ORBITAL.speed * this.stats.speed * (this.feverOn ? 1.3 : 1);
        for (let i = 0; i < n; i++) {
          const o = this.orbital[i];
          o.angle = (this.time * spin + (i / n) * TAU) % TAU;
          const rr = (this.baseR || 300) * ORBITAL.radius;
          o.x = this.cx + Math.cos(o.angle) * rr;
          o.y = this.cy + Math.sin(o.angle) * rr * 0.74;
          this.orbitalT[i] -= d * (this.hasLink('drill-orbital') && this.weapon === 'drill' && this.holding ? 2.2 : 1);
          if (this.orbitalT[i] <= 0) {
            this.orbitalT[i] = ORBITAL.cd / this.stats.speed;
            this.addDamage(this.power * ORBITAL.mult * this.stats.orbitalMul, { weapon: 'orbital', x: o.x, y: o.y });
            if (this.hasLink('hammer-orbital')) this.fever = Math.min(100, this.fever + 0.5);
          }
        }
      }
    } else if (this.mode === 'break') {
      this.breakT += d;
      if (this.breakT >= 1.15) {
        this.events.push({ type: 'clear', round: this.round });
        this.nextRound();
      }
    } else if (this.mode === 'ending') {
      this.endT += d;
      if (this.endT >= 1.1) this.finalizeRun();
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

  // ─────────────────────────────────────────────────────────── 종료
  endRun() {
    if (this.mode === 'ending' || this.mode === 'results') return;
    this.mode = 'ending';
    this.endT = 0;
    this.holding = false;
    this.timeScale = 1;
    this.events.push({ type: 'end', round: this.round, score: this.score });
  }

  finalizeRun() {
    if (this.mode === 'results') return null;
    const rawEcho = echoGain(this.round, this.runContractMul);
    const gained = Math.max(1, Math.round(rawEcho * this.stats.echoMul));
    const prevBest = { ...this.save.best };
    this.save.echoes += gained;
    this.save.runs += 1;
    // 20라운드에 도달하면 시련 목록 전체를 알게 된다 (해금 = 목격)
    if (Math.max(this.round, this.save.best.round) >= CONTRACTS_UNLOCK_ROUND) {
      for (const c of CONTRACTS) this.save.seenContracts[c.id] = true;
    }
    const cleared = this.round - 1;
    const isBest = this.round > this.save.best.round;
    if (isBest) this.save.best = { round: this.round, total: Math.floor(this.score), run: this.save.runs };
    if (this.round >= 51) this.save.voidBest = Math.max(this.save.voidBest || 0, this.round);
    this.mode = 'results';
    this.timeScale = 1;
    this.lastResult = {
      round: this.round, cleared, score: Math.floor(this.score), gained,
      best: isBest, prevBest, echoes: this.save.echoes,
      damage: Math.floor(this.damage), crits: this.crits, hits: this.hits,
      time: this.runtime, echoesRaw: rawEcho, contractMul: this.runContractMul,
      win: cleared >= 50 && this.save.best.round <= 50,
    };
    this.events.push({ type: 'results', result: this.lastResult });
    this.saveGame();
    return this.lastResult;
  }

  abandon() {
    if (this.mode === 'run' || this.mode === 'forge' || this.mode === 'break') this.endRun();
    if (this.mode === 'ending') this.finalizeRun();
    return this.lastResult;
  }

  // ─────────────────────────────────────────────────────────── 연구소
  labNextCost(id) {
    const node = LAB_BY_ID[id];
    if (!node) return Infinity;
    const lv = this.labLevel(id);
    if (lv >= node.max) return Infinity;
    return labCost(node, lv);
  }

  canBuyLab(id) {
    const node = LAB_BY_ID[id];
    if (!node) return false;
    if (this.labLevel(id) >= node.max) return false;
    return this.save.echoes >= labCost(node, this.labLevel(id));
  }

  buyLab(id) {
    if (!this.canBuyLab(id)) return false;
    const node = LAB_BY_ID[id];
    const cost = labCost(node, this.labLevel(id));
    this.save.echoes = Math.round((this.save.echoes - cost) * 10) / 10;
    this.save.lab[id] = this.labLevel(id) + 1;
    this.resetStats();
    this.events.push({ type: 'labBuy', id, level: this.save.lab[id], cost });
    this.saveGame();
    return true;
  }

  labProgress() {
    let have = 0, total = 0;
    for (const n of LAB) { have += this.labLevel(n.id); total += n.max; }
    return { have, total, frac: total ? have / total : 0 };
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

  // ─────────────────────────────────────────────────────────── 유물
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

  // ─────────────────────────────────────────────────────────── 시련
  toggleContract(id) {
    const c = CONTRACT_BY_ID[id];
    if (!c) return false;
    if (!(this.save.best.round >= CONTRACTS_UNLOCK_ROUND || this.save.seenContracts[id])) return false;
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

  saveGame() {
    if (!this.storage) return false;
    return saveTo(this.storage, this.save);
  }

  setMuted(m) { this.save.muted = !!m; this.saveGame(); }
  setReduced(r) { this.save.reduced = !!r; this.saveGame(); }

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
      score: this.score, weapon: this.weapon, stats: this.stats, target: this.target,
      hpFrac: this.hpFrac, forge: this.forge, heat: this.heat, orbital: this.orbital,
      fever: this.fever, feverT: this.feverT, seals: this.seals,
    };
  }
}

export { TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, LAB, BASE };
