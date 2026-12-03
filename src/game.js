// MONOLITH BREAKER — 게임 코어 (DOM 없음)
//
// 렌더러 · 입력 · 시뮬레이터 · QA가 모두 이 클래스 하나를 본다.
// 모든 피해 공식은 config.js 의 함수와 일치해야 한다.
//
// v2 코어 루프
//   1) 판이 시작되면 시계 하나(12초)가 돈다.
//   2) 칼날로 보스를 가로질러 베면 골드가 체력 비율만큼 즉시 쌓인다.
//   3) 보스를 부수면 코어가 팡 튀고, 창 없이 다음 보스가 바로 선다.
//   4) 시계가 0이 되면 결산. 골드는 사라지고 코어·유물·환생만 남는다.

import {
  BASE, HP, WALLS, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL,
  tierForRound, tierIndex, targetMaxHp, bossValue, coreGain, runTimeMax, rebirthCores,
  isWallRound, wallStep, STARS, STAR_BY_ID, starCost,
  RELICS, RELIC_BY_ID, LINK_BY_ID, CONTRACTS, CONTRACT_BY_ID, CONTRACTS_UNLOCK_ROUND,
  contractsUnlocked, freshMilestones, MILESTONES, bossSilhouette,
  PERMA, PERMA_BY_ID, permaCost,
  TABS, tabState, gridBoost, relicSlots, weaponDps, totalDps,
  createSave, normalizeSave, loadSaveFrom, saveTo,
  clamp, hashSeed, mulberry32,
} from './config.js?v=20261203v4';

const TAU = Math.PI * 2;
const HITSTOP = 0.045;

// 타원(보스 몸통)과 선분의 교차 정보
// 반환: { hit, frac(정규화 현 길이 0~2), through(양끝이 밖), inside1, inside2, mx, my }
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
  let t0 = (-b - sq) / (2 * a);
  let t1 = (-b + sq) / (2 * a);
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

    this.gold = 0;
    this.goldBank = 0;      // 이번 판에서 번 골드 총량
    this.coresRun = 0;      // 이번 판에서 번 코어 총량
    this.stars = {};        // 인런 별자리 레벨

    this.weapon = 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.holding = false;
    this.pointer = { x: 0, y: 0 };
    this.stroke = null;
    this.lastCutAt = -9;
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
    this.runtime = 0;
    this.bestAtStart = { ...this.save.best };
    this.tabsSeen = {};
    this.cutLog = [];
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
      echoMul: 1, dmgMul: 1, startFever: 0, voidMul: 1, wallDmg: 1, startRound: 1,
      links: [], noSeals: false, regen: 0, disableWeapon: null, hpMul: 1,
      timeLv: 0, timeRelic: 0, goldMul: 1, coreMul: 1,
      comboMax: 10, blades: 0, startGold: 0,
    };
    // 환생 — 영구 피해
    s.dmgMul *= Math.pow(1 + BASE.rebirthMul, this.save.rebirths || 0);
    // 영구 강화 (코어)
    for (const node of PERMA) {
      const lv = (this.save.perma && this.save.perma[node.id]) || 0;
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
    // 인런 별자리
    for (const node of STARS) {
      const lv = this.stars[node.id] || 0;
      if (lv > 0 && node.apply) node.apply(s, lv);
    }
    s.startRound = clamp(s.startRound, 1, 9);
    this.stats = s;
    this.syncOrbitals();
  }

  // 시련 '봉인'은 시드 고정으로 같은 무기를 봉인한다 (런마다 흔들리지 않게).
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

  // ─────────────────────────────────────────────────────────── 레이아웃
  layout(w, h) {
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(260, h);
    this.cx = this.viewW * 0.5;
    // 작은 창(720p)에서도 키 큰 보스가 상단 HUD를 뚫지 않게 높이 예산을 함께 본다
    this.cy = this.viewH * 0.455 + (this.viewH < 800 ? 12 : 0);
    this.baseR = Math.min(this.viewW * 0.17, this.viewH * 0.26, Math.max(132, (this.viewH - 330) * 0.44));
    this.shape = this.shapeFor(this.target ? this.target.tier : tierForRound(this.round));
  }

  shapeFor(tier) {
    const R = this.baseR || Math.min(this.viewW * 0.2, this.viewH * 0.31);
    // 형체별 실루엣 배율 — 키 큰 비석·결정이 위쪽 HUD를 뚫지 않게 한다
    const s = bossSilhouette(tier);
    return { rx: R * s.x, ry: R * s.y };
  }

  // 원근 때문에 몸통 가장자리가 판정보다 조금 크게 보인다. 판정을 살짝 넓혀
  // '보이는 곳을 눌렀는데 빗나가는' 느낌을 없앤다.
  hitTest(x, y, pad = 1.08) {
    if (!this.target) return false;
    const s = this.shape;
    const dx = (x - this.cx) / (s.rx * pad);
    const dy = (y - this.cy) / (s.ry * pad);
    return dx * dx + dy * dy <= 1;
  }

  segmentHits(x1, y1, x2, y2) { return this.chord(x1, y1, x2, y2).hit; }

  chord(x1, y1, x2, y2) {
    // 판정용 타원은 몸통보다 6% 넓다 (가장자리 스치는 획도 베이게)
    return chordInfo(this.cx, this.cy, this.shape.rx * 1.06, this.shape.ry * 1.06, x1, y1, x2, y2);
  }

  // ─────────────────────────────────────────────────────────── 타겟
  spawnTarget(round) {
    const tier = tierForRound(round);
    const wall = isWallRound(round);
    const mul = this.stats ? this.stats.hpMul : 1;
    let maxHp = Math.round(targetMaxHp(round) * mul);
    this.round = round;
    this.target = {
      round, tier, tierIdx: tierIndex(tier), wall,
      hp: maxHp, maxHp, value: bossValue(round),
      seed: hashSeed(round * 7919 + tierIndex(tier) * 104729 + 17),
      flash: 0, recoil: 0, spawnT: 0, rot: 0,
      cracks: [], stage: 0, broken: false, shakeSeed: 0, phase: 0,
    };
    this.shape = this.shapeFor(tier);
    if (round >= ORBITAL.unlockRound && !this.orbGiven) {
      this.orbGiven = true;
    }
    this.seals = [];
    this.sealT = Math.min(2.2, BASE.sealEvery * 0.5);
    this.fever = Math.min(100, this.stats.startFever);
    this.feverT = 0;
    this.feverChain = 0;
    this.holding = false;
    this.heat = 0;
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

  // ─────────────────────────────────────────────────────────── 런
  startRun() {
    this.stars = {};
    this.resetStats();
    this.mode = 'run';
    this.paused = false;
    this.round = this.stats.startRound;
    this.timeMax = runTimeMax(this.stats, this.save);
    this.timeLeft = this.timeMax;
    this.gold = this.stats.startGold || 0;
    this.goldBank = 0;
    this.coresRun = 0;
    this.damage = 0;
    this.hits = 0;
    this.crits = 0;
    this.weapon = this.stats.disableWeapon ? 'blade' : 'blade';
    this.cd = { blade: 0, hammer: 0, drill: 0 };
    this.fever = 0;
    this.feverT = 0;
    this.breakT = 0;
    this.endT = 0;
    this.hitstop = 0;
    this.lastResult = null;
    this.timeScale = 1;
    this.runtime = 0;
    this.bladeCounter = 0;
    this.combo = 0;
    this.comboT = 0;
    this.stroke = null;
    this.orbGiven = false;
    this._sealWeapon = null;
    this.rebornThisRun = false;
    this.runContractMul = 1;
    for (const id of this.save.contracts) {
      const c = CONTRACT_BY_ID[id];
      if (c && c.coreMul) this.runContractMul *= c.coreMul;
    }
    this.bestAtStart = { ...this.save.best };
    this.tabsSeen = { stars: true };
    // 이미 열려 있는 탭(저장된 최고 기록으로 열린 탭)은 시작할 때마다 다시 알리지 않는다
    for (const t of TABS) {
      if (tabState(t.id, this.save, Math.max(this.round, this.save.best.round)).open) this.tabsSeen[t.id] = true;
    }
    this.refreshTabs();
    this.events.push({ type: 'start', round: this.round });
    this.spawnTarget(this.round);
    this.events.push({ type: 'resume', round: this.round });
  }

  // 탭 해금 상태를 갱신하고, 새로 열린 탭을 알린다.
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

  // ─────────────────────────────────────────────────────────── 무기
  isUnlocked(id) {
    if (id === 'orbital') return this.round >= ORBITAL.unlockRound && this.stats.orbitalBlades > 0;
    if (!WEAPONS[id]) return false;
    if (this.stats.disableWeapon === id) return false;
    return this.round >= WEAPONS[id].unlockRound;
  }

  unlockedWeapons() { return WEAPON_ORDER.filter((id) => this.isUnlocked(id)); }

  switchWeapon(id) {
    if (!this.isUnlocked(id) || this.weapon === id) return this.weapon === id;
    this.weapon = id;
    this.stroke = null;
    this.heat = 0;
    // 관통에서 다른 무기로 바꿈 때 열선 소리가 계속 울리지 않도록 끈다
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

  // ─────────────────────────────────────────────────────────── 참격 (일섬)
  // 입력은 작은 선분으로 계속 들어온다. 그 선분들을 하나의 '획'으로 모아
  // 몸통을 가로지른 순간 한 번 벤다.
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
    // 몸통을 완전히 가로질러 반대편으로 나간 순간에만 벤다.
    // chord()가 1.06 타원을 쓰므로 exited도 1.08 기준으로 맞춰 진입 직후 스침으로 끊기지 않게 한다.
    const exited = !this.hitTest(x2, y2, 1.08);
    if (!exited && !c.through) return 0;
    return this.cut(c);
  }

  cut(c, strokeArg) {
    const stroke = strokeArg || this.stroke;
    if (!stroke) return 0;
    const s = this.shape;
    this.stroke = null;
    this.cd.blade = BASE.swingCd / this.stats.speed;

    const bothInside = c.inside1 && c.inside2;
    const shallow = stroke.len < s.rx * 0.55;
    let factor;
    let kind;
    if (bothInside) {
      // 몸통 안에서 작게 비비는 것 — 손만 아프고 힘은 안 실린다
      factor = BASE.cutMin + 0.12 * Math.min(1, c.frac);
      kind = 'scratch';
    } else if (c.through) {
      factor = BASE.cutMax;
      kind = 'iai';
    } else {
      factor = clamp(0.28 + 0.82 * c.frac, 0.28, 1.42);
      kind = 'cut';
    }
    if (shallow && !c.through) factor *= 0.55;
    if (kind === 'scratch') { this.combo = 0; this.comboT = 0; }

    // 리듬 — 같은 간격으로 계속 그으면 연격이 붙는다
    const rhythm = kind === 'scratch' ? 1 : 1 + Math.min(this.combo, BASE.comboMax) * BASE.comboStep;
    let dmg = this.power * WEAPONS.blade.mult * this.stats.bladeMul * factor * rhythm;

    // 관통 일섬은 확정 치명타
    const forceCrit = kind === 'iai';
    const seal = this.sealNear(c.mx, c.my, 56) || this.sealAlong(stroke.x1, stroke.y1, stroke.x2, stroke.y2, 44);
    if (seal) dmg = this.sealHit(seal, dmg);

    const dealt = this.addDamage(dmg, {
      weapon: 'blade', x: c.mx, y: c.my, heavy: kind === 'iai',
      forceCrit, kind, frac: c.frac, through: c.through,
      x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
    });
    if (kind !== 'scratch') { this.combo += 1; this.comboT = BASE.comboLife; }
    this.events.push({
      type: 'cut', kind, x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2,
      mx: c.mx, my: c.my, frac: c.frac, combo: this.combo, dmg: dealt,
    });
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

  // 손을 뗀 순간 — 몸통 안에서 멈춘 획도 마무리한다 (얕은 상처)
  endStroke() {
    const st = this.stroke;
    this.stroke = null;
    if (!st || this.mode !== 'run' || this.weapon !== 'blade') return 0;
    if (st.len < BASE.minStroke || this.cd.blade > 0) return 0;
    const c = this.chord(st.x1, st.y1, st.x2, st.y2);
    if (!c.hit) return 0;
    return this.cut(c, st);
  }

  // 타격: 내리친다.
  strike(x, y) {
    if (this.mode !== 'run' || this.weapon !== 'hammer') return 0;
    if (this.cd.hammer > 0) return 0;
    this.cd.hammer = WEAPONS.hammer.cd / this.stats.speed;
    const hit = this.hitTest(x, y, 1.2);
    this.events.push({ type: 'slam', x, y, hit });
    if (!hit) return 0;
    const seal = this.sealNear(x, y, 62);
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
    this.fever = Math.min(100, this.fever + BASE.sealFever * this.stats.feverGain);
    if (this.fever >= 100 && !this.feverOn) this.igniteFever();
    const w = this.sealWorld(seal);
    this.events.push({ type: 'sealHit', x: w.x, y: w.y });
    return baseDmg * this.stats.sealDmg;
  }

  igniteFever() {
    this.fever = 0;
    this.feverT = BASE.feverTime;
    this.feverChain = 0;
    this.hitstop = Math.max(this.hitstop, 0.08);
    this.events.push({ type: 'fever', on: true });
  }

  // ─────────────────────────────────────────────────────────── 피해
  addDamage(raw, opts = {}) {
    if (this.mode !== 'run' || !this.target || this.target.broken) return 0;
    if (!(raw > 0)) return 0;
    const t = this.target;
    const crit = opts.forceCrit || (!opts.noCrit && this.rng() < this.stats.crit);
    let dmg = raw * this.stats.dmgMul;
    if (t.wall) dmg *= this.stats.wallDmg;
    if (this.round > 50) dmg *= this.stats.voidMul;
    if (this.feverOn) dmg *= this.stats.feverPower;
    if (crit) dmg *= this.stats.critMult;
    if (opts.proc) dmg *= 0.9;
    dmg = Math.max(1, Math.round(dmg));

    const before = t.hp;
    t.hp = Math.max(0, t.hp - dmg);
    const real = before - t.hp;
    this.damage += real;
    this.hits += 1;
    if (crit) this.crits += 1;

    // 골드 — 보스 체력을 깎은 비율만큼 즉시
    const gold = (real / t.maxHp) * t.value * this.stats.goldMul;
    this.gold += gold;
    this.goldBank += gold;

    t.flash = Math.min(1, t.flash + (opts.heavy ? 1 : opts.weapon === 'drill' ? 0.35 : 0.55));
    t.recoil = Math.min(1.4, t.recoil + (opts.heavy ? 0.95 : 0.3));
    if (opts.heavy) this.hitstop = Math.max(this.hitstop, crit ? HITSTOP * 1.8 : HITSTOP);
    else if (crit) this.hitstop = Math.max(this.hitstop, HITSTOP * 0.8);

    this.events.push({
      type: 'hit', weapon: opts.weapon || 'blade', dmg: real, crit, heavy: !!opts.heavy,
      x: opts.x, y: opts.y, frac: t.hp / t.maxHp, seal: !!opts.seal, proc: !!opts.proc,
      kind: opts.kind, gold,
    });
    const stage = t.hp / t.maxHp <= 0.2 ? 4 : t.hp / t.maxHp <= 0.4 ? 3 : t.hp / t.maxHp <= 0.6 ? 2 : t.hp / t.maxHp <= 0.8 ? 1 : 0;
    if (stage > t.stage) {
      t.stage = stage;
      this.events.push({ type: 'stage', stage, x: this.cx, y: this.cy });
    }
    // 벽 보스 페이즈 — 몸이 깨질 때마다 격노해 약점이 잦아진다
    if (t.wall) {
      const fr = t.hp / t.maxHp;
      if (fr <= BASE.wallPhaseAt[0] && t.phase < 1) {
        t.phase = 1;
        this.sealT = Math.min(this.sealT, 0.9);
        this.hitstop = Math.max(this.hitstop, 0.05);
        this.events.push({ type: 'phase', round: this.round, phase: 1 });
      } else if (fr <= BASE.wallPhaseAt[1] && t.phase < 2) {
        t.phase = 2;
        this.sealT = Math.min(this.sealT, 0.55);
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

    // 코어 정수 — 부순 즉시 튀어오른다. 벽 보스는 추가로 크게 준다.
    const wallMul = t.wall ? 1.5 : 1;
    const gain = Math.max(1, Math.round(coreGain(this.round, this.stats.coreMul * this.runContractMul) * wallMul));
    this.save.cores += gain;
    this.save.totalCores = (this.save.totalCores || 0) + gain;
    this.coresRun += gain;
    this.events.push({ type: 'core', amount: gain, x: this.cx, y: this.cy - this.baseR * 0.2, round: this.round, wall: t.wall });
    // 심연에 들어선 뒤 5라운드마다 '각성' — 더 깊이 갈 이유
    if (this.round >= 55 && this.round % 5 === 0) {
      this.awaken = (this.awaken || 0) + 1;
      const bonus = Math.max(5, Math.round(coreGain(this.round, this.stats.coreMul) * 1.5));
      this.save.cores += bonus;
      this.save.totalCores = (this.save.totalCores || 0) + bonus;
      this.coresRun += bonus;
      this.events.push({ type: 'awaken', round: this.round, amount: bonus, level: this.awaken });
    }

    // 벽 보스 칩셋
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
    this.refreshTabs();
    this.spawnTarget(this.round);
    this.mode = 'run';
    this.timeScale = 1;
    this.events.push({ type: 'ready', round: this.round });
  }

  // ─────────────────────────────────────────────────────────── 별자리 (골드)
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
    if (this.starLevel(id) >= node.max) return false;
    return this.gold >= starCost(node, this.starLevel(id));
  }

  buyStar(id) {
    if (!this.canBuyStar(id)) return false;
    const node = STAR_BY_ID[id];
    const cost = starCost(node, this.starLevel(id));
    this.gold -= cost;
    this.stars[id] = this.starLevel(id) + 1;
    this.resetStats();
    if (id === 'time') {
      const next = runTimeMax(this.stats, this.save);
      const add = Math.max(0, next - this.timeMax);
      this.timeMax = next;
      this.timeLeft = Math.min(this.timeMax, this.timeLeft + add);
    }
    this.events.push({ type: 'starBuy', id, level: this.stars[id], cost });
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

  // ─────────────────────────────────────────────────────────── 유물 (코어)
  drawRelic() {
    if (this.save.cores < BASE.relicDraw) return { ok: false, reason: '코어 부족' };
    const pool = RELICS.filter((r) => !this.save.relics.includes(r.id));
    if (!pool.length) return { ok: false, reason: '모두 모았다' };
    this.save.cores -= BASE.relicDraw;
    const r = pool[Math.floor(this.rng() * pool.length)];
    this.save.relics.push(r.id);
    if (this.save.equipped.length < relicSlots(this.save)) this.save.equipped.push(r.id);
    this.resetStats();
    this.events.push({ type: 'relic', relic: r });
    this.saveGame();
    return { ok: true, relic: r };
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
    // 탭 화면과 같은 기준 — 이번 판에서 40라운드에 닿았어도 계약을 맺을 수 있다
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

  // ─────────────────────────────────────────────────────────── 환생
  canRebirth() {
    if (this.mode !== 'run' && this.mode !== 'break') return false;
    return Math.max(this.round, this.save.best.round) >= BASE.rebirthUnlock;
  }

  rebirthBonus() {
    if (!this.canRebirth()) return 0;
    return rebirthCores(this.round, this.stats.coreMul || 1);
  }

  rebirth() {
    if (!this.canRebirth()) return null;
    const bonus = this.rebirthBonus();
    this.save.cores += bonus;
    this.coresRun += bonus;
    this.save.rebirths = (this.save.rebirths || 0) + 1;
    this.rebornThisRun = true;
    this.events.push({ type: 'rebirth', amount: bonus, rebirths: this.save.rebirths });
    this.endRun(true);
    return { bonus, rebirths: this.save.rebirths };
  }

  saveGame() {
    if (!this.storage) return false;
    // 개발용 파라미터(?dev=1)로 띄운 화면은 실제 세이브를 덮어쓰지 않는다.
    // 그렇지 않으면 공유된 검증 링크를 여는 것만으로 최고 기록이 깎인다.
    if (this.devSession) return false;
    return saveTo(this.storage, this.save);
  }

  setMuted(m) { this.save.muted = !!m; this.saveGame(); }
  setReduced(r) { this.save.reduced = !!r; this.saveGame(); }

  // ─────────────────────────────────────────────────────────── 진행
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
      // 연격은 시간이 지나면 끊긴다 — 계속 베고 있어야 리듬이 유지된다
      if (this.combo > 0) {
        this.comboT -= d;
        if (this.comboT <= 0) { this.combo = 0; this.comboT = 0; }
      }
      this.timeLeft -= d;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endRun(false); return; }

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

      if (this.weapon === 'drill' && this.holding && this.hitTest(this.pointer.x, this.pointer.y, 1.16)) {
        this.heat = Math.min(WEAPONS.drill.heatMax, this.heat + d * WEAPONS.drill.heatRate);
        if (this.cd.drill <= 0) {
          this.cd.drill = WEAPONS.drill.cd / this.stats.speed / (this.feverOn ? BASE.feverSpeed : 1);
          const ramp = 1 + (this.heat - 1) * 0.6;
          const seal = this.sealNear(this.pointer.x, this.pointer.y, 44);
          let dmg = this.power * WEAPONS.drill.mult * this.stats.drillMul * Math.max(0.6, ramp);
          if (seal) dmg = this.sealHit(seal, dmg);
          this.addDamage(dmg, { weapon: 'drill', x: this.pointer.x, y: this.pointer.y, seal: !!seal });
        }
      } else {
        this.heat = Math.max(0, this.heat - d * 3.4);
      }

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
      if (this.endT >= 0.85) this.finalizeRun();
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
  endRun(reborn = false) {
    if (this.mode === 'ending' || this.mode === 'results') return;
    this.mode = 'ending';
    this.endT = 0;
    this.setHolding(false);
    this.timeScale = 1;
    this.events.push({ type: 'end', round: this.round, reborn });
  }

  finalizeRun() {
    if (this.mode === 'results') return null;
    const prevBest = { ...this.save.best };
    this.save.runs += 1;
    // 남은 골드 → 코어. 판이 끝나도 버려지는 돈이 없게 한다.
    const spareGold = Math.floor(this.gold / BASE.goldPerCore);
    const spareCores = Math.max(0, spareGold);
    if (spareCores > 0) {
      this.save.cores += spareCores;
      this.save.totalCores = (this.save.totalCores || 0) + spareCores;
      this.coresRun += spareCores;
    }
    this.save.totalDamage = (this.save.totalDamage || 0) + Math.floor(this.damage);
    if (this.runtime > (this.save.bestTime || 0)) this.save.bestTime = this.runtime;
    const reached = this.round;
    const isBest = reached > this.save.best.round;
    if (isBest) this.save.best = { round: reached, cores: Math.floor(this.coresRun), run: this.save.runs };
    // 판이 끝나면 자동으로 환생한다 — 코어와 영구 배율을 남기고 다시 태어난다.
    let autoBonus = 0;
    if (!this.rebornThisRun) {
      autoBonus = rebirthCores(reached, this.stats.coreMul || 1);
      this.save.cores += autoBonus;
      this.coresRun += autoBonus;
      this.save.rebirths = (this.save.rebirths || 0) + 1;
      this.rebornThisRun = true;
    }
    if (reached >= 51) this.save.voidBest = Math.max(this.save.voidBest || 0, reached);
    // 이정표 — 처음 달성한 것만 알린다
    const fresh = freshMilestones(this.save);
    this.mode = 'results';
    this.timeScale = 1;
    this.lastResult = {
      round: reached,
      cleared: Math.max(0, reached - 1),
      cores: Math.floor(this.coresRun),
      autoRebirth: autoBonus,
      gold: Math.floor(this.goldBank),
      best: isBest,
      prevBest,
      totalCores: this.save.cores,
      rebirths: this.save.rebirths || 0,
      damage: Math.floor(this.damage),
      crits: this.crits,
      hits: this.hits,
      time: this.runtime,
      timeMax: this.timeMax,
      spareGold: Math.floor(this.gold),
      spareCores,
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
    if (this.mode === 'run' || this.mode === 'break') this.endRun(false);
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
