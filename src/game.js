// MONOLITH CRUSHER — 게임 코어 (DOM 없음)
// 렌더러·입력·테스트가 모두 이 클래스 하나를 본다.

import {
  RUN, WEAPONS, WEAPON_ORDER, ORBITAL, TIERS,
  tierForRound, tierIndex, targetMaxHp, timeBonusForRound, cardCost,
  pickCards, CARD_BY_ID, LAB, LAB_BY_ID, labCost,
  createSave, normalizeSave, loadSaveFrom, saveTo,
  clamp, hashSeed, mulberry32,
} from './config.js?v=20261202monolith1b';

const TAU = Math.PI * 2;

export class Monolith {
  constructor(opts = {}) {
    this.storage = opts.storage || null;
    this.save = normalizeSave(opts.save || (this.storage ? loadSaveFrom(this.storage) : createSave()));
    this.rng = opts.rng || Math.random;
    this.mode = 'title';            // title | run | break | forge | ending | results | lab
    this.time = 0;                  // 시각 시계(초)
    this.timeScale = 1;
    this.events = [];
    this.viewW = 1600;
    this.viewH = 900;
    this.round = 1;
    this.timeLeft = RUN.startTime;
    this.timeMax = RUN.startTime;
    this.score = 0;
    this.mana = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.holding = false;
    this.pointer = { x: 0, y: 0 };
    this.swipeDist = 0;
    this.heat = 0;
    this.orbital = [];
    this.orbitalT = [];
    this.breakT = 0;
    this.endT = 0;
    this.pendingBonus = 0;
    this.forge = null;
    this.owned = {};
    this.lastResult = null;
    this.bestAtStart = { ...this.save.best };
    this.resetStats();
    this.spawnTarget(1);
  }

  // ─────────────────────────────────────────────────────── 스탯
  resetStats() {
    const L = (id) => (this.save.lab[id] || 0);
    this.stats = {
      powerMul: (1 + 0.08 * L('resonance')) * (1 + 0.15 * L('headstart')),
      bladeMult: 1 + 0.12 * L('edge'),
      hammerMult: 1 + 0.12 * L('weight'),
      drillMult: 1 + 0.12 * L('heat'),
      crit: RUN.critBase + 0.03 * L('precision'),
      critMult: RUN.critMult + 0.3 * L('fury'),
      speed: 1 + 0.06 * L('surge'),
      orbitalBlades: ORBITAL.baseBlades + L('orbit'),
      orbitalMult: 1,
      orbitalSpeed: 1,
      manaMult: 1 + 0.12 * L('alchemy'),
      roundBonus: 1.2 * L('flow'),
      bonusTime: 0,
      bankMult: 1,
      dmgMult: 1,
    };
  }

  get power() {
    return RUN.basePower * this.stats.powerMul;
  }

  startRound() {
    return clamp(1 + (this.save.lab.headstart || 0), 1, RUN.startRoundMax);
  }

  // ─────────────────────────────────────────────────────── 레이아웃
  layout(w, h) {
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(260, h);
    this.cx = this.viewW * 0.5;
    this.cy = this.viewH * 0.455;
    this.baseR = Math.min(this.viewW * 0.235, this.viewH * 0.335);
    this.radius = this.baseR;
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const r = this.baseR || Math.min(this.viewW * 0.27, this.viewH * 0.4);
    const id = tier && tier.id;
    if (id === 'vault') return { rx: r * 1.18, ry: r * 0.98 };
    if (id === 'reactor') return { rx: r * 1.02, ry: r * 1.02 };
    if (id === 'relic') return { rx: r * 0.82, ry: r * 1.12 };
    return { rx: r * 1.0, ry: r * 1.05 };
  }

  get hpFrac() {
    return this.target ? clamp(this.target.hp / this.target.maxHp, 0, 1) : 0;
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
    const steps = Math.max(2, Math.ceil(len / 14));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (this.hitTest(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return true;
    }
    return false;
  }

  // ─────────────────────────────────────────────────────── 타겟 생성
  spawnTarget(round) {
    const tier = tierForRound(round);
    const maxHp = targetMaxHp(round);
    const seed = hashSeed(round * 7919 + tierIndex(tier) * 104729 + 17);
    this.round = round;
    this.target = {
      round, tier, tierIdx: tierIndex(tier),
      hp: maxHp, maxHp, seed,
      flash: 0, recoil: 0, spawnT: 0,
      rot: 0, cuts: [],
      crack: 0, broken: false,
    };
    this.shape = this.shapeFor(tier);
    const unlock = [];
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      if (w.unlockRound === round && round > 1) unlock.push(id);
    }
    if (ORBITAL.unlockRound === round) unlock.push('orbital');
    if (unlock.length) this.events.push({ type: 'unlock', list: unlock });
    if (this.mode === 'run' && !this.save.seenTiers[tier.id]) {
      this.save.seenTiers[tier.id] = true;
      this.events.push({ type: 'tier', tier });
    }
  }

  // ─────────────────────────────────────────────────────── 런 시작
  startRun() {
    this.resetStats();
    this.mode = 'run';
    this.round = this.startRound();
    this.timeMax = RUN.startTime + 5 * (this.save.lab.reserve || 0);
    this.timeLeft = this.timeMax + this.stats.bonusTime;
    this.score = 0;
    this.mana = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.holding = false;
    this.swipeDist = 0;
    this.heat = 0;
    this.owned = {};
    this.breakT = 0;
    this.endT = 0;
    this.forge = null;
    this.lastResult = null;
    this.timeScale = 1;
    this.bestAtStart = { ...this.save.best };
    this.orbital = [];
    this.orbitalT = [];
    this.events.push({ type: 'start', round: this.round });
    this.spawnTarget(this.round);
    this.setupOrbitals();
  }

  setupOrbitals() {
    if (!this.orbitalActive()) {
      this.orbital = [];
      this.orbitalT = [];
      return;
    }
    const n = clamp(this.stats.orbitalBlades, 0, ORBITAL.maxBlades);
    this.orbital = [];
    this.orbitalT = [];
    for (let i = 0; i < n; i++) {
      this.orbital.push({ x: this.cx, y: this.cy, angle: (i / n) * TAU, i });
      this.orbitalT.push(0);
    }
  }

  orbitalActive() {
    return this.round >= ORBITAL.unlockRound;
  }

  // ─────────────────────────────────────────────────────── 무기
  unlockedWeapons() {
    return WEAPON_ORDER.filter((id) => this.round >= WEAPONS[id].unlockRound);
  }

  isUnlocked(id) {
    if (id === 'orbital') return this.orbitalActive();
    return !!WEAPONS[id] && this.round >= WEAPONS[id].unlockRound;
  }

  switchWeapon(id) {
    if (!WEAPONS[id] || !this.isUnlocked(id)) return false;
    if (this.weapon === id) return true;
    this.weapon = id;
    this.swipeDist = 0;
    this.heat = 0;
    this.events.push({ type: 'switch', weapon: id });
    return true;
  }

  cycleWeapon(dir = 1) {
    const list = this.unlockedWeapons();
    if (!list.length) return this.weapon;
    const i = Math.max(0, list.indexOf(this.weapon));
    const next = list[(i + dir + list.length) % list.length];
    this.switchWeapon(next);
    return next;
  }

  // 검기 — 지나간 자국을 따라 벤다. 한 번에 한 베기(쿨다운).
  slash(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const hit = this.segmentHits(x1, y1, x2, y2);
    this.events.push({ type: 'slash', x1, y1, x2, y2, hit, weapon: this.weapon });
    if (this.mode !== 'run' || this.weapon !== 'blade') return 0;
    this.swipeDist += len;
    if (this.cd.blade > 0 || this.swipeDist < 30) return 0;
    const factor = clamp(this.swipeDist / 200, 0.55, 1.9);
    this.swipeDist = 0;
    this.cd.blade = WEAPONS.blade.hitCd / this.stats.speed;
    if (!hit) {
      this.events.push({ type: 'whiff', x: x2, y: y2 });
      return 0;
    }
    const dmg = this.power * WEAPONS.blade.mult * this.stats.bladeMult * factor;
    return this.addDamage(dmg, { weapon: 'blade', x: x2, y: y2 });
  }

  // 해머 — 내리친다. 화면이 흔들린다.
  strike(x, y) {
    if (this.mode !== 'run' || this.weapon !== 'hammer') return 0;
    if (this.cd.hammer > 0) return 0;
    this.cd.hammer = WEAPONS.hammer.hitCd / this.stats.speed;
    const hit = this.hitTest(x, y, 1.14);
    this.events.push({ type: 'slam', x, y, hit });
    if (!hit) return 0;
    const dmg = this.power * WEAPONS.hammer.mult * this.stats.hammerMult;
    return this.addDamage(dmg, { weapon: 'hammer', heavy: true, x, y });
  }

  // 드릴 — 누르고 있는 동안 계속.
  setHolding(on) {
    if (this.holding !== on) this.events.push({ type: on ? 'beamOn' : 'beamOff', x: this.pointer.x, y: this.pointer.y });
    this.holding = !!on;
    if (!on) this.heat = 0;
  }

  setPointer(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  // ─────────────────────────────────────────────────────── 피해
  addDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    const t = this.target;
    const crit = !opts.noCrit && this.rng() < this.stats.crit;
    let dmg = raw * this.stats.dmgMult * (crit ? this.stats.critMult : 1);
    dmg = Math.max(1, Math.round(dmg));
    t.hp = Math.max(0, t.hp - dmg);
    this.damage += dmg;
    this.score += dmg;
    this.mana += dmg * RUN.manaPerDamage * this.stats.manaMult;
    this.hits += 1;
    if (crit) this.crits += 1;
    t.flash = Math.min(1, t.flash + (opts.heavy ? 0.9 : 0.35));
    t.recoil = Math.min(1.2, t.recoil + (opts.heavy ? 0.85 : 0.22));
    t.crack = clamp(1 - t.hp / t.maxHp, 0, 1);
    const frac = t.hp / t.maxHp;
    this.events.push({
      type: 'hit', weapon: opts.weapon || 'blade', dmg, crit,
      x: opts.x, y: opts.y, frac, heavy: !!opts.heavy,
    });
    if (frac <= 0.66 && t.crackMark !== 1) { t.crackMark = 1; this.events.push({ type: 'stage', stage: 1, x: this.cx, y: this.cy }); }
    if (frac <= 0.33 && t.crackMark !== 2) { t.crackMark = 2; this.events.push({ type: 'stage', stage: 2, x: this.cx, y: this.cy }); }
    if (t.hp <= 0) this.breakTarget();
    return dmg;
  }

  breakTarget() {
    if (!this.target || this.target.broken) return;
    this.target.broken = true;
    this.pendingBonus = timeBonusForRound(this.round, this.stats.roundBonus);
    this.score += RUN.roundScore * this.round;
    this.mode = 'break';
    this.breakT = 0;
    this.timeScale = RUN.slowmo;
    this.holding = false;
    this.events.push({
      type: 'break', round: this.round, tier: this.target.tier,
      bonus: this.pendingBonus, x: this.cx, y: this.cy,
    });
  }

  nextRound() {
    this.round += 1;
    this.timeLeft = Math.min(this.timeLeft + this.pendingBonus, Math.max(this.timeMax, 120));
    this.timeMax = Math.max(this.timeMax, this.timeLeft);
    this.spawnTarget(this.round);
    this.setupOrbitals();
    this.openForge();
  }

  openForge() {
    this.forge = {
      cost: cardCost(Math.max(1, this.round - 1)),
      options: pickCards(this.round, this.stats, this.rng, 3),
      picked: -1,
      round: this.round,
      bonus: this.pendingBonus,
    };
    this.mode = 'forge';
    this.timeScale = 1;
    this.events.push({ type: 'forge', cost: this.forge.cost, options: this.forge.options.map((c) => c.id) });
  }

  canAffordCard() {
    return !!this.forge && this.mana >= this.forge.cost;
  }

  pickCard(i) {
    if (this.mode !== 'forge' || !this.forge) return false;
    const card = this.forge.options[i];
    if (!card) return false;
    if (this.mana < this.forge.cost) return false;
    this.mana -= this.forge.cost;
    card.apply(this.stats);
    this.owned[card.id] = (this.owned[card.id] || 0) + 1;
    if (card.id === 'reserve') this.timeLeft = Math.min(this.timeLeft + 8, Math.max(this.timeMax + 8, 120));
    if (card.id === 'satellite') this.setupOrbitals();
    this.forge.picked = i;
    this.events.push({ type: 'card', id: card.id, name: card.name, idx: i });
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

  // ─────────────────────────────────────────────────────── 진행
  update(dt) {
    const d = Math.min(0.05, Math.max(0, dt));
    this.time += d;
    if (this.target) {
      this.target.spawnT = Math.min(1, this.target.spawnT + d * 2.2);
      this.target.flash = Math.max(0, this.target.flash - d * 4.2);
      this.target.recoil = Math.max(0, this.target.recoil - d * 5.5);
      this.target.rot += d * (this.target.tier.id === 'reactor' ? 0.55 : 0.06);
    }

    if (this.mode === 'run') {
      this.cd.blade = Math.max(0, this.cd.blade - d);
      this.cd.hammer = Math.max(0, this.cd.hammer - d);
      this.cd.drill = Math.max(0, this.cd.drill - d);
      this.timeLeft -= d;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endRun(); return; }

      // 드릴
      if (this.weapon === 'drill' && this.holding && this.hitTest(this.pointer.x, this.pointer.y, 1.1)) {
        this.heat = Math.min(2.6, this.heat + d);
        if (this.cd.drill <= 0) {
          this.cd.drill = WEAPONS.drill.hitCd / this.stats.speed;
          const ramp = 1 + Math.min(0.9, this.heat * 0.42);
          this.addDamage(this.power * WEAPONS.drill.mult * this.stats.drillMult * ramp,
            { weapon: 'drill', x: this.pointer.x, y: this.pointer.y });
        }
      } else {
        this.heat = Math.max(0, this.heat - d * 3.2);
      }

      // 궤도
      if (this.orbitalActive() && this.orbital.length) {
        const n = this.orbital.length;
        const spin = ORBITAL.speed * this.stats.orbitalSpeed;
        for (let i = 0; i < n; i++) {
          const o = this.orbital[i];
          o.angle = (this.time * spin + (i / n) * TAU) % TAU;
          const rr = (this.baseR || 300) * ORBITAL.radius;
          o.x = this.cx + Math.cos(o.angle) * rr;
          o.y = this.cy + Math.sin(o.angle) * rr * 0.72;
          this.orbitalT[i] -= d;
          if (this.orbitalT[i] <= 0) {
            this.orbitalT[i] = ORBITAL.cd / this.stats.speed;
            this.addDamage(this.power * ORBITAL.mult * this.stats.orbitalMult,
              { weapon: 'orbital', x: o.x, y: o.y });
          }
        }
      }
    } else if (this.mode === 'break') {
      this.breakT += d;
      if (this.breakT >= RUN.breakTime) {
        this.mode = 'run';
        this.events.push({ type: 'clear', round: this.round, bonus: this.pendingBonus });
        this.nextRound();
      }
    } else if (this.mode === 'ending') {
      this.endT += d;
      if (this.endT >= RUN.endTime) this.finalizeRun();
    }
  }

  endRun() {
    if (this.mode === 'ending' || this.mode === 'results') return;
    this.mode = 'ending';
    this.endT = 0;
    this.holding = false;
    this.bank = Math.round(this.mana * RUN.manaScore * this.stats.bankMult);
    this.score += this.bank;
    this.events.push({ type: 'end', round: this.round, score: this.score, bank: this.bank });
  }

  stardustGain() {
    const base = Math.floor(Math.sqrt(Math.max(0, this.score)) / 48) + this.round * 2.5;
    return Math.floor(base * (1 + 0.12 * (this.save.lab.fortune || 0)));
  }

  finalizeRun() {
    if (this.mode === 'results') return null;
    const gained = this.stardustGain();
    const prevBest = { ...this.save.best };
    this.save.stardust += gained;
    this.save.runs += 1;
    this.save.totalScore += Math.floor(this.score);
    const isBest = this.score > this.save.best.score;
    if (isBest) this.save.best = { round: this.round, score: Math.floor(this.score) };
    else if (this.round > this.save.best.round) this.save.best.round = this.round;
    this.mode = 'results';
    this.timeScale = 1;
    this.lastResult = {
      round: this.round, score: Math.floor(this.score), gained,
      best: isBest, prevBest, stardust: this.save.stardust,
      damage: Math.floor(this.damage), crits: this.crits, hits: this.hits,
      bank: this.bank || 0,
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

  // ─────────────────────────────────────────────────────── 연구소
  labLevel(id) {
    return this.save.lab[id] || 0;
  }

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
    const lv = this.labLevel(id);
    if (lv >= node.max) return false;
    return this.save.stardust >= labCost(node, lv);
  }

  buyLab(id) {
    const node = LAB_BY_ID[id];
    if (!node || !this.canBuyLab(id)) return false;
    const cost = labCost(node, this.labLevel(id));
    this.save.stardust -= cost;
    this.save.lab[id] = this.labLevel(id) + 1;
    this.resetStats();
    this.events.push({ type: 'labBuy', id, level: this.save.lab[id], cost });
    this.saveGame();
    return true;
  }

  labProgress() {
    let have = 0;
    let total = 0;
    for (const node of LAB) {
      const lv = this.labLevel(node.id);
      total += node.max;
      have += lv;
    }
    return { have, total, frac: total ? have / total : 0 };
  }

  saveGame() {
    if (!this.storage) return false;
    return saveTo(this.storage, this.save);
  }

  setMuted(m) {
    this.save.muted = !!m;
    this.saveGame();
  }

  // ─────────────────────────────────────────────────────── 이벤트
  drainEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  // 테스트/시뮬용: 화면 없이 한 프레임 진행
  step(dt) {
    this.update(dt);
    return this.drainEvents();
  }

  // 렌더러가 읽는 스냅샷
  snapshot() {
    return {
      mode: this.mode, round: this.round, timeLeft: this.timeLeft, timeMax: this.timeMax,
      score: this.score, mana: this.mana, weapon: this.weapon, stats: this.stats,
      target: this.target, hpFrac: this.hpFrac, forge: this.forge, heat: this.heat,
      orbital: this.orbital, cd: this.cd,
    };
  }
}

export { TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, LAB, RUN };
